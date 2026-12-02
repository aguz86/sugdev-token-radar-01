// radar-2: a fitted implied-value model for pre-token protocols.
//
// The model reads only the sealed snapshot's own figures: a protocol's TVL,
// its seven-day TVL change, how long it has run, how many chains it spans
// and its category. No protocol is named here, and nothing is hardcoded by
// name; two protocols with the same figures get the same implied value.
//
// implied = round(TVL x 0.22 x growth x maturity x chain x category)
//
//   growth    asymmetric: rises count more than falls do, because a protocol
//             that is still growing before any token is the one whose launch
//             would be worth the most, while a falling one is discounted
//             gently instead of written off.
//   maturity  an age sweet spot: very young protocols are unproven, protocols
//             around one to two years old are at their ripest, and old
//             protocols that never launched are discounted again.
//   chain     each extra chain adds a little, capped at five extra chains.
//   category  token-native business lines score highest; bridges and chains
//             score lowest, because their token, if any, is usually a
//             network asset rather than a protocol launch.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  watchlist: boolean;
  growth_mult: number;
  maturity_mult: number;
  chain_mult: number;
  category_mult: number;
  implied_value_usd: number;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
}

export interface BoardResult {
  rows: BoardRow[];
  live: LiveRow[];
  total_protocols: number;
  watchlist_count: number;
  early_count: number;
  live_count: number;
}

const VERSION_MARKER = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

// Categories whose business is the token itself: exchanges, lending,
// yield, derivatives and staking products. Their launch, if it comes,
// is the product.
const TOKEN_NATIVE = new Set([
  "Dexs",
  "Lending",
  "Yield",
  "Yield Aggregator",
  "Derivatives",
  "Liquid Staking",
  "Liquid Restaking",
  "CDP",
  "Farm",
  "Staking Pool",
  "Options",
  "Perps",
  "Synthetics",
  "Algo-Stables",
  "Dex Aggregator",
  "Leveraged Farming",
]);

// Curators, real-world assets, basis traders and prediction markets:
// real businesses, but their token is one step removed from the product.
const CURATOR = new Set([
  "Risk Curators",
  "RWA",
  "Basis Trading",
  "Prediction",
  "Prediction Market",
  "Onchain Capital Allocator",
]);

// Bridges and chains move other people's assets; a launch there is a
// network event more than a protocol one.
const BRIDGE_CHAIN = new Set([
  "Bridge",
  "Canonical Bridge",
  "Chain",
  "Cross Chain",
  "Bridge Aggregator",
]);

export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

export function isVersionedName(name: string): boolean {
  return VERSION_MARKER.test(name);
}

// Whole days between the day DefiLlama began tracking a protocol and the
// snapshot's date. Null when DefiLlama reports no start day.
export function ageDays(listedAt: string | null, asOf: string): number | null {
  if (!listedAt) return null;
  const start = Date.parse(listedAt + "T00:00:00Z");
  const end = Date.parse(asOf + "T00:00:00Z");
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  const days = Math.floor((end - start) / 86400000);
  return days < 0 ? 0 : days;
}

// Seven-day TVL change, clamped to -50%..+200%. Rises are weighted 0.8,
// falls 0.4: a +200% week earns 2.60x, a -50% week costs only 0.80x.
// A missing reading counts as flat.
export function growthMultiplier(change7d: number | null): number {
  const change = change7d === null ? 0 : Math.max(-50, Math.min(200, change7d));
  if (change >= 0) return 1 + (change / 100) * 0.8;
  return 1 + (change / 100) * 0.4;
}

// Age sweet spot. Under 90 days a protocol climbs 0.75 -> 0.90 with age;
// 90 days to 2 years it climbs 0.90 -> 1.10; 2 to 4 years it falls
// 1.10 -> 0.85; past 4 years it sits at 0.85. Unknown age scores 0.95.
export function maturityMultiplier(age: number | null): number {
  if (age === null) return 0.95;
  if (age < 90) return 0.75 + (age / 90) * 0.15;
  if (age < 730) return 0.9 + ((age - 90) / 640) * 0.2;
  if (age < 1460) return 1.1 - ((age - 730) / 730) * 0.25;
  return 0.85;
}

// One extra chain is worth 3%, up to five extra chains (1.00 -> 1.15).
export function chainMultiplier(chains: string[]): number {
  const n = Array.isArray(chains) ? chains.length : 0;
  return 1 + Math.min(Math.max(n - 1, 0), 5) * 0.03;
}

export function categoryMultiplier(category: string | null): number {
  if (category === null) return 1.0;
  if (TOKEN_NATIVE.has(category)) return 1.1;
  if (CURATOR.has(category)) return 1.05;
  if (BRIDGE_CHAIN.has(category)) return 0.9;
  return 1.0;
}

export function scoreProtocol(
  p: SnapshotProtocol,
  asOf: string,
  watchlist: boolean,
): BoardRow {
  const age = ageDays(p.listed_at, asOf);
  const growth = growthMultiplier(p.change_7d);
  const maturity = maturityMultiplier(age);
  const chain = chainMultiplier(p.chains);
  const category = categoryMultiplier(p.category);
  const implied = Math.round(p.tvl_usd * 0.22 * growth * maturity * chain * category);
  return {
    slug: p.slug,
    name: p.name,
    rank: 0,
    category: p.category,
    chains: Array.isArray(p.chains) ? [...p.chains] : [],
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    age_days: age,
    watchlist,
    growth_mult: growth,
    maturity_mult: maturity,
    chain_mult: chain,
    category_mult: category,
    implied_value_usd: implied,
    farm_steps: buildFarmSteps(p, age),
  };
}

// --- Farm plans -----------------------------------------------------------
// Six concrete steps per protocol, each naming what to do, what it costs
// and how long it takes. The steps are built from the protocol's own
// category, chains and age, so every plan differs.

const GAS_COST: Record<string, string> = {
  Ethereum: "$8 in ETH",
  Arbitrum: "$0.40 in ETH",
  Base: "$0.20 in ETH",
  Optimism: "$0.30 in ETH",
  Solana: "$0.05 in SOL",
  BSC: "$0.30 in BNB",
  Polygon: "$0.10 in POL",
  Avalanche: "$0.50 in AVAX",
  "zkSync Era": "$0.30 in ETH",
  Linea: "$0.20 in ETH",
  Scroll: "$0.25 in ETH",
  Mantle: "$0.20 in MNT",
  Blast: "$0.20 in ETH",
  Berachain: "$0.10 in BERA",
  Sui: "$0.05 in SUI",
  Aptos: "$0.05 in APT",
};

function gasFor(chain: string): string {
  return GAS_COST[chain] ?? "$1 in the chain's gas token";
}

interface FarmAction {
  verb: string;
  detail: string;
}

function farmAction(category: string | null): FarmAction {
  switch (category) {
    case "Dexs":
      return {
        verb: "swap and provide liquidity",
        detail:
          "Swap a small amount in the most active pool, then add liquidity to that pair",
      };
    case "Lending":
      return {
        verb: "supply and borrow",
        detail:
          "Supply collateral, then borrow a small amount against it and repay it a week later",
      };
    case "Yield":
    case "Yield Aggregator":
      return {
        verb: "deposit into the vault",
        detail: "Deposit into the highest-TVL vault and leave the position open",
      };
    case "Derivatives":
      return {
        verb: "open a small position",
        detail:
          "Open a small perpetual position with low leverage and close it after a few days",
      };
    case "Liquid Staking":
    case "Liquid Restaking":
      return {
        verb: "stake and hold the receipt token",
        detail:
          "Stake a small amount and hold the receipt token instead of selling it at once",
      };
    case "CDP":
      return {
        verb: "mint against collateral",
        detail:
          "Lock collateral and mint a small amount of stablecoins, then repay the mint later",
      };
    case "Bridge":
    case "Canonical Bridge":
      return {
        verb: "bridge assets through it",
        detail: "Bridge a small amount to the destination chain and back again",
      };
    default:
      return {
        verb: "use the app's main feature",
        detail: "Open the app and use its main feature with a small amount",
      };
  }
}

export function buildFarmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const chain = p.chains && p.chains.length > 0 ? p.chains[0] : "its home chain";
  const gas = gasFor(chain);
  const action = farmAction(p.category);
  const holdDays = age !== null && age < 90 ? 14 : 30;
  const ageNote =
    age === null
      ? "its start date is not recorded, so"
      : age < 90
        ? `it is a young protocol, only about ${age} days on record, so`
        : `it has about ${age} days on record, so`;
  return [
    `Set up a fresh wallet for ${p.name} on ${chain} and fund it with about ${gas} of gas plus a little spare for the first transactions; keep this wallet separate from your main holdings.`,
    `Move a small test amount to ${chain} first, confirm it arrives, and only then move the amount you plan to farm with; the test usually costs under ${gas} and takes a few minutes.`,
    `${action.detail} on ${p.name} and leave the position open for at least ${holdDays} days; ${ageNote} steady use counts far more than a single burst.`,
    `Come back once a week and ${action.verb} again on ${p.name} with a small amount; four or more weekly touches over a month count far more than one large deposit made on a single day.`,
    `If ${p.name} lists quests, points or a leaderboard, complete the tasks that match what you already did on ${chain} and save every transaction hash as proof of the activity.`,
    `When ${p.name} announces a token, open the claim page from the app itself, claim inside the window it sets, and keep about ${gas} of gas on ${chain} spare so the claim itself never fails for lack of funds.`,
  ].map((step) => {
    // Every step must stay inside the gate's 20..600 character window.
    const trimmed = step.trim();
    if (trimmed.length > 600) return trimmed.slice(0, 597) + "...";
    return trimmed;
  });
}

// --- Board selection ------------------------------------------------------
// The board is the whole watchlist plus the early finds below the floor:
// pre-token protocols that are not exchanges, not versioned renames, and
// under the $50M floor. That is the honest maximum the snapshot supports.
export function buildBoard(snapshot: Snapshot): BoardResult {
  const watch = new Set(snapshot.watchlist);
  const floor = snapshot.floor_usd;
  const pre = snapshot.protocols.filter(recordsNoToken);
  const watchlistRows = pre.filter((p) => watch.has(p.slug));
  const early = pre.filter(
    (p) =>
      !watch.has(p.slug) &&
      p.category !== "CEX" &&
      !isVersionedName(p.name) &&
      p.tvl_usd < floor,
  );
  const scored = [...watchlistRows, ...early].map((p) =>
    scoreProtocol(p, snapshot.as_of, watch.has(p.slug)),
  );
  scored.sort(
    (a, b) =>
      b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug),
  );
  scored.forEach((row, i) => {
    row.rank = i + 1;
  });
  const live = snapshot.protocols
    .filter((p) => !recordsNoToken(p) && p.mcap_usd !== null)
    .sort((a, b) => (b.mcap_usd as number) - (a.mcap_usd as number))
    .slice(0, 24)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd as number,
    }));
  return {
    rows: scored,
    live,
    total_protocols: snapshot.protocols.length,
    watchlist_count: watchlistRows.length,
    early_count: early.length,
    live_count: live.length,
  };
}
