# Token Launch Radar — radar-4 model

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/aguz86/sugdev-token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/aguz86/sugdev-token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Which protocol is worth farming next? Every protocol in the snapshot that
records no token is ranked by an implied value fitted from the snapshot's
own figures: its TVL, its seven-day growth, how long it has run with no
token, how many chains it spans and what it does. No hand-kept list of
names, no network, no model calls.

## What this entry does

- `lib/model.ts` fits the model on the sealed snapshot and scores the board:
  a log size curve (market cap on TVL) over the 128 priced peers, then
  growth, maturity, chain and category terms, each kept only when it lowers
  the held-out miss on both halves of the peers, and token odds from the
  peers' own record (business line and age band, shrunk toward the global
  rate). Every row prints a P25–P75 range from the size curve's
  leave-one-out residuals.
- `dashboard/` is a static page, no framework and no network. It shows the
  board, the out-of-sample evidence tables, the size curve over the priced
  peers, a detail view per protocol and a live-token tab.
- `screenshots/` holds three real renders of the dashboard at 1440×900: the
  board, one protocol's detail view, and the watchlist filter.
- `main.ts` writes `board.json`, `data.js`, `evidence.json`, copies the
  dashboard and the screenshots, and writes `dossier.json` with the vendored
  make.fun library (`vendor/makefun-board.ts`, copied byte for byte from the
  kit). The output directory itself is never removed, only its entries.

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22, standard library only. Running it twice writes the same bytes.

## The farm scenario

The airdrop pool is 10% of the implied value, shared among an assumed
10,000 farmers at a $1,000 median plan; the costs are 7 transactions of gas
plus 1.75 hours at $10 an hour. Farm beats $25 an hour, Worth a look beats
$10 an hour. A farmer never receives the whole implied value.

## What this board does not do

It never says a token will be issued, or when. It never claims a protocol
has no token: the snapshot records no token, which is DefiLlama's record,
not proof. It never ranks by TVL alone.
