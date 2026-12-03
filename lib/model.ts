// radar-4: every value term is fitted from the snapshot's own priced
// peers, and every term is kept only if it beats a flat baseline on two
// held-out halves. On top of that, the value model is also scored
// leave-one-out and walk-forward (by listing date), and bucket terms are
// shrunk toward 1.00 so a term that helps a little survives damped
// instead of dropping to exactly 1.00. Nothing is asserted: the base is
// a log-log size curve fitted on protocols that already trade, each
// multiplier is a median residual over those peers, and the token odds
// come from the peers' own record of who did and did not launch.
//
// implied = round(size_curve(TVL) x growth x maturity x chain
//                 x category x odds)
//
//   size curve  log(market cap) regressed on log(TVL) over the priced
//               peers; the market value a launch would have if the
//               protocol's size alone decided it.
//   growth      the residual log value regressed on the seven-day TVL
//               change, rises and falls fitted apart, winsorized to
//               -30%..+100% so one spike cannot set the slope.
//   maturity    the residual log value by age band, shrunk toward 1.00.
//   chain       the residual log value by chain count, shrunk toward 1.00.
//   category    the residual log value by business line, shrunk toward 1.00.
//   odds        the share of peer protocols that record a token, in the
//               same business line and age band, shrunk toward the
//               overall rate when the cell is small. The implied value
//               is the expected value: what a launch would be worth
//               times how likely one is.
//
// A term that does not beat the flat baseline out of sample on both
// halves is dropped to 1.00 and the evidence says so. Every row also
// carries a P25-P75 range for its implied value, from the size curve's
// leave-one-out residuals: the range is the curve's own honest miss,
// not a confidence trick. The board is the same honest maximum as
// before: the whole watchlist plus the early finds below the floor,
// never exchanges, never versioned renames.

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
  odds: number;
  size_value_usd: number;
  if_launches_usd: number;
  implied_value_usd: number;
  range_lo_usd: number;
  range_hi_usd: number;
  expected_take_usd: number;
  gas_total_usd: number;
  farm_hours: number;
  net_per_hour_usd: number;
  verdict: string;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
}

export interface FitTerm {
  name: string;
  detail: string;
  half_a_err: number;
  half_b_err: number;
  base_a_err: number;
  base_b_err: number;
  loo_err: number;
  loo_base_err: number;
  walk_err: number;
  walk_base_err: number;
  kept: boolean;
  up?: number;
  down?: number;
  buckets?: Record<string, number>;
}

export interface OddsFit {
  global_rate: number;
  cells: number;
  small_cells: number;
  half_a_brier: number;
  half_b_brier: number;
  base_a_brier: number;
  base_b_brier: number;
  kept: boolean;
  odds_cells?: Record<string, number>;
}

export interface AblationRow {
  term: string;
  top10_changed: number;
  median_abs_log_change: number;
}

export interface ValidationEvidence {
  loo_err: number;
  loo_miss: number;
  loo_base_err: number;
  loo_base_miss: number;
  walk_err: number;
  walk_miss: number;
  walk_base_err: number;
  walk_base_miss: number;
  range_q10: number;
  range_q25: number;
  range_q75: number;
  range_q90: number;
  coverage_p25_p75: number;
  coverage_p10_p90: number;
  full_loo_err: number;
  full_loo_miss: number;
  full_walk_err: number;
  full_walk_miss: number;
}

export interface IntegrityCounts {
  total: number;
  with_token: number;
  no_token: number;
  cex_excluded: number;
  versioned_excluded: number;
  above_floor_excluded: number;
  watchlist: number;
  early: number;
  live_set_aside: number;
  missing_change: number;
  missing_age: number;
  comps: number;
}

export interface FitEvidence {
  comps: number;
  size_slope: number;
  size_intercept: number;
  size_r2: number;
  median_multiple: number;
  size_half_a_err: number;
  size_half_b_err: number;
  size_base_a_err: number;
  size_base_b_err: number;
  size_kept: boolean;
  terms: FitTerm[];
  odds: OddsFit;
  validation: ValidationEvidence;
  overall_in_sample_err: number;
  overall_heldout_err: number;
  overall_baseline_err: number;
  ablation: AblationRow[];
  integrity: IntegrityCounts;
}

export interface BoardResult {
  rows: BoardRow[];
  live: LiveRow[];
  total_protocols: number;
  watchlist_count: number;
  early_count: number;
  live_count: number;
  fit: FitEvidence;
}

// ------------------------------------------------------------------ helpers

const VERSION_MARKER = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return s[lo]!;
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

// Median absolute log error between predicted and actual market caps.
export function medianLogErr(predicted: number[], actual: number[]): number {
  const errs: number[] = [];
  for (let i = 0; i < predicted.length; i++) {
    const p = predicted[i]!;
    const a = actual[i]!;
    if (p > 0 && a > 0) errs.push(Math.abs(Math.log(p / a)));
  }
  return median(errs);
}

// Ordinary least squares of y on x. Returns slope, intercept and R squared.
// A flat x (no variance) gives slope 0 and the mean of y as intercept.
export function ols(xs: number[], ys: number[]): { slope: number; intercept: number; r2: number } {
  const n = xs.length;
  if (n === 0) return { slope: 0, intercept: 0, r2: 0 };
  const mx = mean(xs);
  const my = mean(ys);
  let sxx = 0;
  let sxy = 0;
  let sst = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i]! - mx) * (xs[i]! - mx);
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sst += (ys[i]! - my) * (ys[i]! - my);
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = my - slope * mx;
  let ssr = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * xs[i]!;
    ssr += (ys[i]! - pred) * (ys[i]! - pred);
  }
  const r2 = sst === 0 ? 0 : 1 - ssr / sst;
  return { slope, intercept, r2 };
}

// Slope through the origin: y = slope * x.
export function olsOrigin(xs: number[], ys: number[]): number {
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < xs.length; i++) {
    sxx += xs[i]! * xs[i]!;
    sxy += xs[i]! * ys[i]!;
  }
  return sxx === 0 ? 0 : sxy / sxx;
}

// ------------------------------------------------------------------ selection

export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

export function isVersionedName(name: string): boolean {
  return VERSION_MARKER.test(name);
}

export function ageDays(listedAt: string | null, asOf: string): number | null {
  if (!listedAt) return null;
  const start = Date.parse(listedAt + "T00:00:00Z");
  const end = Date.parse(asOf + "T00:00:00Z");
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  const days = Math.floor((end - start) / 86400000);
  return days < 0 ? 0 : days;
}

// Business lines grouped by how close the token is to the product.
const TOKEN_NATIVE = new Set([
  "Dexs", "Lending", "Yield", "Yield Aggregator", "Derivatives",
  "Liquid Staking", "Liquid Restaking", "CDP", "Farm", "Staking Pool",
  "Options", "Perps", "Synthetics", "Algo-Stables", "Dex Aggregator",
  "Leveraged Farming",
]);

const CURATOR = new Set([
  "Risk Curators", "RWA", "Basis Trading", "Prediction",
  "Prediction Market", "Onchain Capital Allocator",
]);

const BRIDGE_CHAIN = new Set([
  "Bridge", "Canonical Bridge", "Chain", "Cross Chain", "Bridge Aggregator",
]);

export function categoryGroup(category: string | null): string {
  if (category === null) return "other";
  if (TOKEN_NATIVE.has(category)) return "token-native";
  if (CURATOR.has(category)) return "curator";
  if (BRIDGE_CHAIN.has(category)) return "bridge-chain";
  return "other";
}

export function ageBand(age: number | null): string {
  if (age === null) return "unknown";
  if (age < 90) return "under-90d";
  if (age < 730) return "90d-2y";
  if (age < 1460) return "2y-4y";
  return "over-4y";
}

export function chainBucket(chains: string[]): string {
  const n = Array.isArray(chains) ? chains.length : 0;
  if (n <= 1) return "1";
  if (n === 2) return "2";
  if (n === 3) return "3";
  if (n === 4) return "4";
  return "5+";
}

// Seven-day TVL change as a fraction, winsorized to -30%..+100% so one
// spike cannot set the slope.
export function clampedChange(change7d: number | null): number {
  const c = change7d === null ? 0 : Math.max(-30, Math.min(100, change7d));
  return c / 100;
}

// ------------------------------------------------------------------ fitting

interface Comp {
  p: SnapshotProtocol;
  logTvl: number;
  logMcap: number;
  mcap: number;
  tvl: number;
}

function toComps(protocols: SnapshotProtocol[]): Comp[] {
  const out: Comp[] = [];
  for (const p of protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0) continue;
    if (p.tvl_usd <= 0) continue;
    if (recordsNoToken(p)) continue;
    out.push({
      p,
      logTvl: Math.log(p.tvl_usd),
      logMcap: Math.log(p.mcap_usd),
      mcap: p.mcap_usd,
      tvl: p.tvl_usd,
    });
  }
  out.sort((a, b) => (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return out;
}

// Deterministic halves: even positions by slug order go to A, odd to B.
function splitHalves<T>(items: T[]): [T[], T[]] {
  const a: T[] = [];
  const b: T[] = [];
  items.forEach((item, i) => {
    if (i % 2 === 0) a.push(item);
    else b.push(item);
  });
  return [a, b];
}

// Walk-forward split: the earlier-listed half trains, the later half is
// predicted. Protocols with no listing date go to the later half.
function splitWalkForward(comps: Comp[], asOf: string): [Comp[], Comp[]] {
  const dated = comps.filter((c) => c.p.listed_at !== null);
  const undated = comps.filter((c) => c.p.listed_at === null);
  dated.sort((a, b) => {
    const da = ageDays(a.p.listed_at, asOf) ?? 0;
    const db = ageDays(b.p.listed_at, asOf) ?? 0;
    return db - da; // oldest first
  });
  const cut = Math.floor(dated.length / 2);
  return [dated.slice(0, cut), [...dated.slice(cut), ...undated]];
}

interface CurveFit {
  slope: number;
  intercept: number;
  r2: number;
}

function fitCurve(comps: Comp[]): CurveFit {
  const xs = comps.map((c) => c.logTvl);
  const ys = comps.map((c) => c.logMcap);
  return ols(xs, ys);
}

function predictCurve(fit: CurveFit, tvl: number): number {
  if (tvl <= 0) return 0;
  return Math.exp(fit.intercept + fit.slope * Math.log(tvl));
}

function flatMultiple(comps: Comp[]): number {
  return median(comps.map((c) => c.mcap / c.tvl));
}

// A bucketed term: one multiplier per bucket, fitted as the median
// residual in that bucket, levelled so the mean log multiplier over the
// fit set is zero, then shrunk toward 1.00 by n/(n+8) so a small bucket
// cannot swing the board on a handful of protocols.
interface BucketTerm {
  buckets: Map<string, number>;
  detail: string;
}

function fitBuckets(
  comps: Comp[],
  residual: (c: Comp) => number,
  bucket: (c: Comp) => string,
): BucketTerm {
  const groups = new Map<string, number[]>();
  for (const c of comps) {
    const key = bucket(c);
    const arr = groups.get(key);
    if (arr) arr.push(residual(c));
    else groups.set(key, [residual(c)]);
  }
  const logMult = new Map<string, number>();
  let total = 0;
  let count = 0;
  for (const [key, rs] of groups) {
    const m = median(rs);
    logMult.set(key, m);
    total += m * rs.length;
    count += rs.length;
  }
  const level = count === 0 ? 0 : total / count;
  const buckets = new Map<string, number>();
  for (const [key, m] of logMult) {
    const n = groups.get(key)!.length;
    const shrunk = (m - level) * (n / (n + 8));
    buckets.set(key, Math.exp(shrunk));
  }
  const detail = [...buckets.entries()]
    .map(([k, v]) => `${k} ${v.toFixed(3)}`)
    .join(", ");
  return { buckets, detail };
}

function bucketMult(term: BucketTerm, key: string): number {
  return term.buckets.get(key) ?? 1;
}

// The growth slopes: one for rises, one for falls, fitted through the
// origin on the winsorized residuals, then shrunk toward 0 by n/(n+20).
interface GrowthFit {
  up: number;
  down: number;
}

function fitGrowth(comps: Comp[], residual: (c: Comp) => number): GrowthFit {
  const upX: number[] = [];
  const upY: number[] = [];
  const downX: number[] = [];
  const downY: number[] = [];
  for (const c of comps) {
    const ch = clampedChange(c.p.change_7d);
    if (c.p.change_7d === null) continue;
    if (ch >= 0) {
      upX.push(ch);
      upY.push(residual(c));
    } else {
      downX.push(ch);
      downY.push(residual(c));
    }
  }
  const upRaw = olsOrigin(upX, upY);
  const downRaw = olsOrigin(downX, downY);
  return {
    up: upRaw * (upX.length / (upX.length + 20)),
    down: downRaw * (downX.length / (downX.length + 20)),
  };
}

function growthMult(fit: GrowthFit, change7d: number | null): number {
  const ch = clampedChange(change7d);
  if (change7d === null || ch === 0) return 1;
  const slope = ch >= 0 ? fit.up : fit.down;
  return Math.exp(slope * ch);
}

// ------------------------------------------------------------------ odds

interface OddsTable {
  global: number;
  cells: Map<string, number>;
  cellCounts: Map<string, number>;
}

function oddsKey(p: SnapshotProtocol, asOf: string): string {
  return `${categoryGroup(p.category)}|${ageBand(ageDays(p.listed_at, asOf))}`;
}

function fitOdds(protocols: SnapshotProtocol[], asOf: string): OddsTable {
  const total = protocols.length;
  const withToken = protocols.filter((p) => !recordsNoToken(p)).length;
  const global = total === 0 ? 0 : withToken / total;
  const cells = new Map<string, { k: number; n: number }>();
  for (const p of protocols) {
    const key = oddsKey(p, asOf);
    const cell = cells.get(key) ?? { k: 0, n: 0 };
    cell.n += 1;
    if (!recordsNoToken(p)) cell.k += 1;
    cells.set(key, cell);
  }
  // Ten phantom protocols at the global rate in every cell: small cells
  // are pulled toward the overall rate instead of trusting a handful.
  const out = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const [key, cell] of cells) {
    out.set(key, (cell.k + 10 * global) / (cell.n + 10));
    counts.set(key, cell.n);
  }
  return { global, cells: out, cellCounts: counts };
}

function brier(protocols: SnapshotProtocol[], asOf: string, predict: (p: SnapshotProtocol) => number): number {
  if (protocols.length === 0) return 0;
  let sum = 0;
  for (const p of protocols) {
    const actual = recordsNoToken(p) ? 0 : 1;
    const diff = predict(p) - actual;
    sum += diff * diff;
  }
  return sum / protocols.length;
}

// ------------------------------------------------------------------ the fit

export interface FittedModel {
  curve: CurveFit;
  curveKept: boolean;
  medianMult: number;
  growth: GrowthFit;
  growthKept: boolean;
  maturity: BucketTerm;
  maturityKept: boolean;
  chain: BucketTerm;
  chainKept: boolean;
  category: BucketTerm;
  categoryKept: boolean;
  odds: OddsTable;
  oddsKept: boolean;
  rangeQ25: number;
  rangeQ75: number;
}

interface StageSet {
  growth: GrowthFit;
  maturity: BucketTerm;
  chain: BucketTerm;
  category: BucketTerm;
}

type UseMap = Record<string, boolean>;

function runStages(train: Comp[], curve: CurveFit, asOf: string): StageSet {
  const emptyBuckets: BucketTerm = { buckets: new Map(), detail: "" };
  const state: StageSet = {
    growth: { up: 0, down: 0 },
    maturity: emptyBuckets,
    chain: emptyBuckets,
    category: emptyBuckets,
  };
  const on: UseMap = { growth: false, maturity: false, chain: false, category: false };
  const residualAfter = (c: Comp, upto: number): number => {
    let pred = predictCurve(curve, c.tvl);
    const age = ageDays(c.p.listed_at, asOf);
    if (upto >= 1 && on["growth"]) pred *= growthMult(state.growth, c.p.change_7d);
    if (upto >= 2 && on["maturity"]) pred *= bucketMult(state.maturity, ageBand(age));
    if (upto >= 3 && on["chain"]) pred *= bucketMult(state.chain, chainBucket(c.p.chains));
    if (upto >= 4 && on["category"]) pred *= bucketMult(state.category, categoryGroup(c.p.category));
    return Math.log(c.mcap) - Math.log(Math.max(pred, 1));
  };
  state.growth = fitGrowth(train, (c) => residualAfter(c, 0));
  on["growth"] = true;
  state.maturity = fitBuckets(train, (c) => residualAfter(c, 1), (c) => ageBand(ageDays(c.p.listed_at, asOf)));
  on["maturity"] = true;
  state.chain = fitBuckets(train, (c) => residualAfter(c, 2), (c) => chainBucket(c.p.chains));
  on["chain"] = true;
  state.category = fitBuckets(train, (c) => residualAfter(c, 3), (c) => categoryGroup(c.p.category));
  on["category"] = true;
  return state;
}

function stagedPredict(
  stages: StageSet,
  use: UseMap,
  p: SnapshotProtocol,
  base: { curve: CurveFit; median: number },
  useCurve: boolean,
  asOf: string,
): number {
  const b = useCurve ? predictCurve(base.curve, p.tvl_usd) : base.median * p.tvl_usd;
  if (b <= 0) return 0;
  let value = b;
  const age = ageDays(p.listed_at, asOf);
  if (use["growth"]) value *= growthMult(stages.growth, p.change_7d);
  if (use["maturity"]) value *= bucketMult(stages.maturity, ageBand(age));
  if (use["chain"]) value *= bucketMult(stages.chain, chainBucket(p.chains));
  if (use["category"]) value *= bucketMult(stages.category, categoryGroup(p.category));
  return value;
}

function stagedErr(
  stages: StageSet,
  use: UseMap,
  evalSet: Comp[],
  base: { curve: CurveFit; median: number },
  useCurve: boolean,
  asOf: string,
): number {
  const predicted = evalSet.map((c) => stagedPredict(stages, use, c.p, base, useCurve, asOf));
  return medianLogErr(predicted, evalSet.map((c) => c.mcap));
}

export function fitModel(snapshot: Snapshot): { model: FittedModel; evidence: FitEvidence } {
  const asOf = snapshot.as_of;
  const comps = toComps(snapshot.protocols);
  const [halfA, halfB] = splitHalves(comps);
  const [walkTrain, walkEval] = splitWalkForward(comps, asOf);
  const medMult = flatMultiple(comps);
  const enough = comps.length >= 20 && halfA.length >= 5 && halfB.length >= 5;

  // Stage 0: the size curve against the flat median multiple.
  const curveFull = fitCurve(comps);
  const curveA = enough ? fitCurve(halfA) : curveFull;
  const curveB = enough ? fitCurve(halfB) : curveFull;
  const baseFull = { curve: curveFull, median: medMult };
  const baseA = { curve: curveA, median: enough ? flatMultiple(halfA) : medMult };
  const baseB = { curve: curveB, median: enough ? flatMultiple(halfB) : medMult };
  const sizeHalfAErr = enough ? stagedErr({ growth: { up: 0, down: 0 }, maturity: { buckets: new Map(), detail: "" }, chain: { buckets: new Map(), detail: "" }, category: { buckets: new Map(), detail: "" } }, {}, halfB, baseA, true, asOf) : 0;
  const sizeHalfBErr = enough ? stagedErr({ growth: { up: 0, down: 0 }, maturity: { buckets: new Map(), detail: "" }, chain: { buckets: new Map(), detail: "" }, category: { buckets: new Map(), detail: "" } }, {}, halfA, baseB, true, asOf) : 0;
  const sizeBaseAErr = enough ? stagedErr({ growth: { up: 0, down: 0 }, maturity: { buckets: new Map(), detail: "" }, chain: { buckets: new Map(), detail: "" }, category: { buckets: new Map(), detail: "" } }, {}, halfB, baseA, false, asOf) : 0;
  const sizeBaseBErr = enough ? stagedErr({ growth: { up: 0, down: 0 }, maturity: { buckets: new Map(), detail: "" }, chain: { buckets: new Map(), detail: "" }, category: { buckets: new Map(), detail: "" } }, {}, halfA, baseB, false, asOf) : 0;
  const sizeKept = enough && sizeHalfAErr < sizeBaseAErr && sizeHalfBErr < sizeBaseBErr;

  // Stages 1-4: one term at a time, each fitted on the residuals of the
  // stages before it, kept only when it beats going without on both halves.
  const stagesFull = runStages(comps, curveFull, asOf);
  const stagesA = enough ? runStages(halfA, curveA, asOf) : stagesFull;
  const stagesB = enough ? runStages(halfB, curveB, asOf) : stagesFull;
  const termNames = ["growth", "maturity", "chain", "category"];
  const kept: UseMap = {};
  const termEvidence: FitTerm[] = [];
  const useSoFar: UseMap = {};
  for (const name of termNames) {
    const useWith = { ...useSoFar, [name]: true };
    let keptTerm = false;
    let aErr = 0;
    let bErr = 0;
    let aBase = 0;
    let bBase = 0;
    if (enough) {
      aErr = stagedErr(stagesA, useWith, halfB, baseA, sizeKept, asOf);
      bErr = stagedErr(stagesB, useWith, halfA, baseB, sizeKept, asOf);
      aBase = stagedErr(stagesA, useSoFar, halfB, baseA, sizeKept, asOf);
      bBase = stagedErr(stagesB, useSoFar, halfA, baseB, sizeKept, asOf);
      keptTerm = aErr < aBase && bErr < bBase;
    }
    kept[name] = keptTerm;
    useSoFar[name] = keptTerm;
    const fitted = name === "growth" ? stagesFull.growth : stagesFull[name as "maturity" | "chain" | "category"];
    const detail =
      name === "growth"
        ? `up slope ${(fitted as GrowthFit).up.toFixed(3)}, down slope ${(fitted as GrowthFit).down.toFixed(3)}`
        : (fitted as BucketTerm).detail;
    const extra =
      name === "growth"
        ? { up: (fitted as GrowthFit).up, down: (fitted as GrowthFit).down }
        : { buckets: Object.fromEntries((fitted as BucketTerm).buckets) };
    termEvidence.push({
      name,
      detail,
      half_a_err: aErr,
      half_b_err: bErr,
      base_a_err: aBase,
      base_b_err: bBase,
      loo_err: 0,
      loo_base_err: 0,
      walk_err: 0,
      walk_base_err: 0,
      kept: keptTerm,
      ...extra,
    });
  }

  // Leave-one-out and walk-forward for the size curve, with the flat
  // median multiple as the baseline, and the residuals that set the
  // P25-P75 range printed on every row.
  let looErr = 0;
  let looBaseErr = 0;
  let walkErr = 0;
  let walkBaseErr = 0;
  let rangeQ10 = 0;
  let rangeQ25 = 0;
  let rangeQ75 = 0;
  let rangeQ90 = 0;
  if (enough) {
    const looPred: number[] = [];
    const looBase: number[] = [];
    const looResid: number[] = [];
    for (let i = 0; i < comps.length; i++) {
      const train = comps.filter((_, j) => j !== i);
      const c = fitCurve(train);
      const p = predictCurve(c, comps[i]!.tvl);
      looPred.push(p);
      looBase.push(flatMultiple(train) * comps[i]!.tvl);
      if (p > 0) looResid.push(Math.log(comps[i]!.mcap / p));
    }
    looErr = medianLogErr(looPred, comps.map((c) => c.mcap));
    looBaseErr = medianLogErr(looBase, comps.map((c) => c.mcap));
    rangeQ10 = quantile(looResid, 0.1);
    rangeQ25 = quantile(looResid, 0.25);
    rangeQ75 = quantile(looResid, 0.75);
    rangeQ90 = quantile(looResid, 0.9);
    const walkCurve = fitCurve(walkTrain);
    walkErr = medianLogErr(
      walkEval.map((c) => predictCurve(walkCurve, c.tvl)),
      walkEval.map((c) => c.mcap),
    );
    const walkMed = flatMultiple(walkTrain);
    walkBaseErr = medianLogErr(
      walkEval.map((c) => walkMed * c.tvl),
      walkEval.map((c) => c.mcap),
    );
  }

  // Per-term leave-one-out and walk-forward: the full kept model against
  // the same model with that one term switched off, each refitted on the
  // training fold. This is the marginal out-of-sample value of the term.
  const fullUse: UseMap = {
    growth: kept["growth"] ?? false,
    maturity: kept["maturity"] ?? false,
    chain: kept["chain"] ?? false,
    category: kept["category"] ?? false,
  };
  if (enough) {
    for (const t of termEvidence) {
      const name = t.name;
      const useWith = { ...fullUse, [name]: true };
      const useWithout = { ...fullUse, [name]: false };
      const looWith: number[] = [];
      const looWithout: number[] = [];
      for (let i = 0; i < comps.length; i++) {
        const train = comps.filter((_, j) => j !== i);
        const c = fitCurve(train);
        const s = runStages(train, c, asOf);
        const base = { curve: c, median: flatMultiple(train) };
        looWith.push(stagedPredict(s, useWith, comps[i]!.p, base, sizeKept, asOf));
        looWithout.push(stagedPredict(s, useWithout, comps[i]!.p, base, sizeKept, asOf));
      }
      t.loo_err = medianLogErr(looWith, comps.map((c) => c.mcap));
      t.loo_base_err = medianLogErr(looWithout, comps.map((c) => c.mcap));
      const wCurve = fitCurve(walkTrain);
      const wStages = runStages(walkTrain, wCurve, asOf);
      const wBase = { curve: wCurve, median: flatMultiple(walkTrain) };
      t.walk_err = stagedErr(wStages, useWith, walkEval, wBase, sizeKept, asOf);
      t.walk_base_err = stagedErr(wStages, useWithout, walkEval, wBase, sizeKept, asOf);
    }
  }

  // Full kept model, leave-one-out and walk-forward.
  let fullLooErr = 0;
  let fullWalkErr = 0;
  let coverageP25P75 = 0;
  let coverageP10P90 = 0;
  if (enough) {
    const looPred: number[] = [];
    for (let i = 0; i < comps.length; i++) {
      const train = comps.filter((_, j) => j !== i);
      const c = fitCurve(train);
      const s = runStages(train, c, asOf);
      const base = { curve: c, median: flatMultiple(train) };
      looPred.push(stagedPredict(s, fullUse, comps[i]!.p, base, sizeKept, asOf));
    }
    fullLooErr = medianLogErr(looPred, comps.map((c) => c.mcap));
    // Coverage: how often the actual market cap lands inside the printed
    // P25-P75 and P10-P90 ranges, on the same leave-one-out predictions.
    let in2575 = 0;
    let in1090 = 0;
    for (let i = 0; i < comps.length; i++) {
      const actual = comps[i]!.mcap;
      const pred = looPred[i]!;
      if (pred > 0) {
        if (actual >= pred * Math.exp(rangeQ25) && actual <= pred * Math.exp(rangeQ75)) in2575++;
        if (actual >= pred * Math.exp(rangeQ10) && actual <= pred * Math.exp(rangeQ90)) in1090++;
      }
    }
    coverageP25P75 = comps.length === 0 ? 0 : in2575 / comps.length;
    coverageP10P90 = comps.length === 0 ? 0 : in1090 / comps.length;
    const wCurve = fitCurve(walkTrain);
    const wStages = runStages(walkTrain, wCurve, asOf);
    const wBase = { curve: wCurve, median: flatMultiple(walkTrain) };
    fullWalkErr = stagedErr(wStages, fullUse, walkEval, wBase, sizeKept, asOf);
  }

  // Token odds, with a Brier-score held-out test against the global rate.
  const oddsFull = fitOdds(snapshot.protocols, asOf);
  const sortedProtos = [...snapshot.protocols].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const [protoA, protoB] = splitHalves(sortedProtos);
  const oddsA = enough ? fitOdds(protoA, asOf) : oddsFull;
  const oddsB = enough ? fitOdds(protoB, asOf) : oddsFull;
  const oddsPredict = (table: OddsTable) => (p: SnapshotProtocol): number =>
    table.cells.get(oddsKey(p, asOf)) ?? table.global;
  const oddsHalfABrier = enough ? brier(protoB, asOf, oddsPredict(oddsA)) : 0;
  const oddsHalfBBrier = enough ? brier(protoA, asOf, oddsPredict(oddsB)) : 0;
  const oddsBaseABrier = enough ? brier(protoB, asOf, () => oddsA.global) : 0;
  const oddsBaseBBrier = enough ? brier(protoA, asOf, () => oddsB.global) : 0;
  const oddsKept = enough && oddsHalfABrier < oddsBaseABrier && oddsHalfBBrier < oddsBaseBBrier;
  let smallCells = 0;
  for (const n of oddsFull.cellCounts.values()) if (n < 10) smallCells += 1;

  const model: FittedModel = {
    curve: curveFull,
    curveKept: sizeKept,
    medianMult: medMult,
    growth: stagesFull.growth,
    growthKept: kept["growth"] ?? false,
    maturity: stagesFull.maturity,
    maturityKept: kept["maturity"] ?? false,
    chain: stagesFull.chain,
    chainKept: kept["chain"] ?? false,
    category: stagesFull.category,
    categoryKept: kept["category"] ?? false,
    odds: oddsFull,
    oddsKept,
    rangeQ25,
    rangeQ75,
  };

  // Overall out-of-sample error of the full kept model, both halves.
  const heldA = enough ? stagedErr(stagesA, fullUse, halfB, baseA, sizeKept, asOf) : 0;
  const heldB = enough ? stagedErr(stagesB, fullUse, halfA, baseB, sizeKept, asOf) : 0;
  const baseHeldA = enough ? stagedErr(stagesA, {}, halfB, baseA, false, asOf) : 0;
  const baseHeldB = enough ? stagedErr(stagesB, {}, halfA, baseB, false, asOf) : 0;
  const inSample = stagedErr(stagesFull, fullUse, comps, baseFull, sizeKept, asOf);

  const evidence: FitEvidence = {
    comps: comps.length,
    size_slope: curveFull.slope,
    size_intercept: curveFull.intercept,
    size_r2: curveFull.r2,
    median_multiple: medMult,
    size_half_a_err: sizeHalfAErr,
    size_half_b_err: sizeHalfBErr,
    size_base_a_err: sizeBaseAErr,
    size_base_b_err: sizeBaseBErr,
    size_kept: sizeKept,
    terms: termEvidence,
    odds: {
      global_rate: oddsFull.global,
      cells: oddsFull.cells.size,
      small_cells: smallCells,
      half_a_brier: oddsHalfABrier,
      half_b_brier: oddsHalfBBrier,
      base_a_brier: oddsBaseABrier,
      base_b_brier: oddsBaseBBrier,
      kept: oddsKept,
      odds_cells: Object.fromEntries(oddsFull.cells),
    },
    validation: {
      loo_err: looErr,
      loo_miss: Math.exp(looErr),
      loo_base_err: looBaseErr,
      loo_base_miss: Math.exp(looBaseErr),
      walk_err: walkErr,
      walk_miss: Math.exp(walkErr),
      walk_base_err: walkBaseErr,
      walk_base_miss: Math.exp(walkBaseErr),
      range_q10: rangeQ10,
      range_q25: rangeQ25,
      range_q75: rangeQ75,
      range_q90: rangeQ90,
      coverage_p25_p75: coverageP25P75,
      coverage_p10_p90: coverageP10P90,
      full_loo_err: fullLooErr,
      full_loo_miss: Math.exp(fullLooErr),
      full_walk_err: fullWalkErr,
      full_walk_miss: Math.exp(fullWalkErr),
    },
    overall_in_sample_err: inSample,
    overall_heldout_err: enough ? (heldA + heldB) / 2 : 0,
    overall_baseline_err: enough ? (baseHeldA + baseHeldB) / 2 : 0,
    ablation: [],
    integrity: {
      total: 0, with_token: 0, no_token: 0,
      cex_excluded: 0, versioned_excluded: 0, above_floor_excluded: 0,
      watchlist: 0, early: 0, live_set_aside: 0,
      missing_change: 0, missing_age: 0, comps: comps.length,
    },
  };
  return { model, evidence };
}

// ------------------------------------------------------------------ scoring

// Gas for one ordinary transaction on each chain, in US dollars, from
// the chain's usual fee at the snapshot's date. A farm plan spends about
// seven transactions: one to set up, one test, one first action, four
// weekly touches and one claim.
const GAS_USD: Record<string, number> = {
  Ethereum: 8,
  Arbitrum: 0.4,
  Base: 0.2,
  Optimism: 0.3,
  Solana: 0.05,
  BSC: 0.3,
  Polygon: 0.1,
  Avalanche: 0.5,
  "zkSync Era": 0.3,
  Linea: 0.2,
  Scroll: 0.25,
  Mantle: 0.2,
  Blast: 0.2,
  Berachain: 0.1,
  Sui: 0.05,
  Aptos: 0.05,
};

const GAS_TOKEN: Record<string, string> = {
  Ethereum: "ETH",
  Arbitrum: "ETH",
  Base: "ETH",
  Optimism: "ETH",
  Solana: "SOL",
  BSC: "BNB",
  Polygon: "POL",
  Avalanche: "AVAX",
  "zkSync Era": "ETH",
  Linea: "ETH",
  Scroll: "ETH",
  Mantle: "MNT",
  Blast: "ETH",
  Berachain: "BERA",
  Sui: "SUI",
  Aptos: "APT",
};

function gasUsd(chain: string): number {
  return GAS_USD[chain] ?? 1;
}

function gasText(chain: string): string {
  const usd = gasUsd(chain);
  const token = GAS_TOKEN[chain] ?? "the chain's gas token";
  return `$${usd} in ${token}`;
}

const FARM_TXS = 7;
const FARM_HOURS = 1.75;

// The farm scenario, stated in the dashboard and the evidence: the
// airdrop pool is 10% of the implied value, shared among an assumed
// 10,000 farmers at a $1,000 median plan size, so one farmer's share of
// the pool is plan / $10,000,000. The farmer's expected take is the
// pool share of the implied value (the implied value already carries
// the token odds, so the odds are not applied twice); the costs are
// the gas for seven transactions plus 1.75 hours at $10 an hour. A
// farmer never receives the whole implied value, so the verdict is on
// the take, not the protocol's value: Farm beats $25 an hour, Worth a
// look beats $10, Watch is any positive net, Skip is a loss.
const DROP_SHARE = 0.1;
const POOL_FARMERS = 10000;
const MEDIAN_PLAN_USD = 1000;
const PLAN_SIZE_USD = 1000;
const TIME_USD_PER_HOUR = 10;

export function farmEconomics(implied: number, gasTotal: number): {
  expectedTake: number;
  net: number;
  netPerHour: number;
} {
  const share = PLAN_SIZE_USD / (POOL_FARMERS * MEDIAN_PLAN_USD);
  const expectedTake = DROP_SHARE * implied * share;
  const net = expectedTake - gasTotal - FARM_HOURS * TIME_USD_PER_HOUR;
  return { expectedTake, net, netPerHour: net / FARM_HOURS };
}

function farmVerdict(netPerHour: number, netUsd: number): string {
  if (netPerHour >= 25) return "Farm";
  if (netPerHour >= 10) return "Worth a look";
  if (netUsd > 0) return "Watch";
  return "Skip";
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
        detail: "Swap a small amount in the most active pool, then add liquidity to that pair",
      };
    case "Lending":
      return {
        verb: "supply and borrow",
        detail: "Supply collateral, then borrow a small amount against it and repay it a week later",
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
        detail: "Open a small perpetual position with low leverage and close it after a few days",
      };
    case "Liquid Staking":
    case "Liquid Restaking":
      return {
        verb: "stake and hold the receipt token",
        detail: "Stake a small amount and hold the receipt token instead of selling it at once",
      };
    case "CDP":
      return {
        verb: "mint against collateral",
        detail: "Lock collateral and mint a small amount of stablecoins, then repay the mint later",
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
  const chain = p.chains && p.chains.length > 0 ? p.chains[0]! : "its home chain";
  const gas = gasText(chain);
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
    const trimmed = step.trim();
    if (trimmed.length > 600) return trimmed.slice(0, 597) + "...";
    return trimmed;
  });
}

export function scoreProtocol(
  p: SnapshotProtocol,
  asOf: string,
  watchlist: boolean,
  model: FittedModel,
  off?: Record<string, boolean>,
): BoardRow {
  const age = ageDays(p.listed_at, asOf);
  const sizeValue = model.curveKept && !off?.["curve"]
    ? predictCurve(model.curve, p.tvl_usd)
    : model.medianMult * p.tvl_usd;
  const growth = model.growthKept && !off?.["growth"] ? growthMult(model.growth, p.change_7d) : 1;
  const maturity = model.maturityKept && !off?.["maturity"]
    ? bucketMult(model.maturity, ageBand(age))
    : 1;
  const chain = model.chainKept && !off?.["chain"] ? bucketMult(model.chain, chainBucket(p.chains)) : 1;
  const category = model.categoryKept && !off?.["category"]
    ? bucketMult(model.category, categoryGroup(p.category))
    : 1;
  const odds = off?.["odds"]
    ? 1
    : model.oddsKept
      ? (model.odds.cells.get(oddsKey(p, asOf)) ?? model.odds.global)
      : model.odds.global;
  const ifLaunches = Math.max(sizeValue, 0) * growth * maturity * chain * category;
  const implied = Math.round(ifLaunches * odds);
  const rangeLo = Math.max(1, Math.round(implied * Math.exp(model.rangeQ25)));
  const rangeHi = Math.max(rangeLo + 1, Math.round(implied * Math.exp(model.rangeQ75)));
  const chain0 = p.chains && p.chains.length > 0 ? p.chains[0]! : "its home chain";
  const gasTotal = FARM_TXS * gasUsd(chain0);
  const econ = farmEconomics(implied, gasTotal);
  const netPerHour = econ.netPerHour;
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
    odds,
    size_value_usd: Math.round(Math.max(sizeValue, 0)),
    if_launches_usd: Math.round(ifLaunches),
    implied_value_usd: implied,
    range_lo_usd: rangeLo,
    range_hi_usd: rangeHi,
    expected_take_usd: Math.round(econ.expectedTake),
    gas_total_usd: gasTotal,
    farm_hours: FARM_HOURS,
    net_per_hour_usd: Math.round(netPerHour),
    verdict: farmVerdict(netPerHour, econ.net),
    farm_steps: buildFarmSteps(p, age),
  };
}

// ------------------------------------------------------------------ board

export function buildBoard(snapshot: Snapshot): BoardResult {
  const asOf = snapshot.as_of;
  const { model, evidence } = fitModel(snapshot);
  const watch = new Set(snapshot.watchlist);
  const floor = snapshot.floor_usd;
  const pre = snapshot.protocols.filter(recordsNoToken);
  const watchlistRows = pre.filter((p) => watch.has(p.slug));
  const nonWatch = pre.filter((p) => !watch.has(p.slug));
  const cex = nonWatch.filter((p) => p.category === "CEX");
  const notCex = nonWatch.filter((p) => p.category !== "CEX");
  const versioned = notCex.filter((p) => isVersionedName(p.name));
  const notVersioned = notCex.filter((p) => !isVersionedName(p.name));
  const aboveFloor = notVersioned.filter((p) => p.tvl_usd >= floor);
  const early = notVersioned.filter((p) => p.tvl_usd < floor);

  const scored = [...watchlistRows, ...early].map((p) =>
    scoreProtocol(p, asOf, watch.has(p.slug), model),
  );
  scored.sort(
    (a, b) =>
      b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug),
  );
  scored.forEach((row, i) => {
    row.rank = i + 1;
  });

  // Ablation: one term at a time switched off, against the same fit.
  const ablationTerms = ["curve", "growth", "maturity", "chain", "category", "odds"];
  const top10 = scored.slice(0, 10).map((r) => r.slug);
  const ablation: AblationRow[] = ablationTerms.map((term) => {
    const off: Record<string, boolean> = { [term]: true };
    const alt = [...watchlistRows, ...early].map((p) =>
      scoreProtocol(p, asOf, watch.has(p.slug), model, off),
    );
    alt.sort(
      (a, b) =>
        b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug),
    );
    const altTop10 = alt.slice(0, 10).map((r) => r.slug);
    const changed = top10.filter((s) => !altTop10.includes(s)).length;
    const bySlug = new Map(alt.map((r) => [r.slug, r.implied_value_usd]));
    const diffs = scored.map((r) => {
      const other = bySlug.get(r.slug) ?? 0;
      if (r.implied_value_usd <= 0 || other <= 0) return 0;
      return Math.abs(Math.log(r.implied_value_usd / other));
    });
    return { term, top10_changed: changed, median_abs_log_change: median(diffs) };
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

  evidence.ablation = ablation;
  evidence.integrity = {
    total: snapshot.protocols.length,
    with_token: snapshot.protocols.length - pre.length,
    no_token: pre.length,
    cex_excluded: cex.length,
    versioned_excluded: versioned.length,
    above_floor_excluded: aboveFloor.length,
    watchlist: watchlistRows.length,
    early: early.length,
    live_set_aside: live.length,
    missing_change: scored.filter((r) => r.change_7d === null).length,
    missing_age: scored.filter((r) => r.age_days === null).length,
    comps: evidence.comps,
  };

  return {
    rows: scored,
    live,
    total_protocols: snapshot.protocols.length,
    watchlist_count: watchlistRows.length,
    early_count: early.length,
    live_count: live.length,
    fit: evidence,
  };
}

// ------------------------------------------------------------------ exports for figures

export interface PeerPoint {
  tvl: number;
  mcap: number;
}

// The priced peers the size curve is fitted on, for the figure.
export function pricedPeers(snapshot: Snapshot): PeerPoint[] {
  return toComps(snapshot.protocols).map((c) => ({ tvl: c.tvl, mcap: c.mcap }));
}

export interface OddsGroupBar {
  group: string;
  rate: number;
  n: number;
}

// The token rate per business line, for the figure.
export function oddsByGroup(snapshot: Snapshot): OddsGroupBar[] {
  const groups = new Map<string, { k: number; n: number }>();
  for (const p of snapshot.protocols) {
    const g = categoryGroup(p.category);
    const cell = groups.get(g) ?? { k: 0, n: 0 };
    cell.n += 1;
    if (!recordsNoToken(p)) cell.k += 1;
    groups.set(g, cell);
  }
  const order = ["token-native", "curator", "bridge-chain", "other"];
  return order
    .filter((g) => groups.has(g))
    .map((g) => {
      const cell = groups.get(g)!;
      return { group: g, rate: cell.n === 0 ? 0 : cell.k / cell.n, n: cell.n };
    });
}

// ------------------------------------------------------------------ snapshot / gate / data.js

/** Why a snapshot file is not one this model can score. */
export class SnapshotError extends Error {}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError("snapshot.json is not JSON");
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new SnapshotError("snapshot.json is not a JSON object");
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) {
    throw new SnapshotError("snapshot.json has no as_of date");
  }
  if (typeof o.source !== "string") {
    throw new SnapshotError("snapshot.json has no source");
  }
  if (typeof o.floor_usd !== "number" || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) {
    throw new SnapshotError("snapshot.json has no floor_usd");
  }
  if (!Array.isArray(o.protocols)) {
    throw new SnapshotError("snapshot.json has no protocols array");
  }
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== "string")) {
    throw new SnapshotError("snapshot.json has no watchlist of slugs");
  }
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    }
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== "string" || typeof p.name !== "string" || typeof p.tvl_usd !== "number" || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === "string" ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === "string") : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === "number" && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === "number" && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === "string" ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === "string" ? p.gecko_id : null,
      symbol: typeof p.symbol === "string" ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: watchlist coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) {
    return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? "" : "s"}: ${missing.slice(0, 5).join(", ")}`;
  }
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) {
    if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  }
  for (let i = 1; i < board.length; i++) {
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) {
      return `row ${i + 1} outranks row ${i} on implied value`;
    }
  }
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) {
      if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
  }
  return null;
}

/** The dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(result: BoardResult, snapshot: Snapshot): string {
  const data = {
    asOf: snapshot.as_of,
    floorUsd: snapshot.floor_usd,
    totalProtocols: snapshot.protocols.length,
    watchlistCount: result.watchlist_count,
    earlyCount: result.early_count,
    rows: result.rows,
    live: result.live,
    fit: result.fit,
    peers: pricedPeers(snapshot),
    scenario: {
      dropShare: DROP_SHARE,
      poolFarmers: POOL_FARMERS,
      medianPlan: MEDIAN_PLAN_USD,
      planSize: PLAN_SIZE_USD,
      timePerHour: TIME_USD_PER_HOUR,
      farmHours: FARM_HOURS,
    },
  };
  return `window.RADAR_DATA=${JSON.stringify(data)};\n`;
}
