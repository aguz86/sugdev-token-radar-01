# sugdev-token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/aguz86/sugdev-token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/aguz86/sugdev-token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar that ranks 226 pre-token protocols by expected
implied value, each with a six-step farm plan and a costed verdict.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

Without `--input` it reads `$MAKEFUN_INPUT_DIR/snapshot.json`, falling
back to `/input/snapshot.json`, and without `MAKEFUN_OUTPUT_DIR` it
writes `/output`. Node 22 or later, standard library only, no network.
The run is deterministic: the same snapshot bytes always produce the
same output bytes.

## The model (radar-3)

`implied = round(size curve (TVL) × growth × maturity × chain × category × odds)`

Every term is fitted on the snapshot's priced peers — the protocols
that already record a token with a market cap — and kept only when it
beats a flat baseline on two held-out halves:

- **Size curve** — log market cap regressed on log TVL. The market
  value a launch would have if the protocol's size alone decided it.
- **Growth** — the leftover log value regressed on the seven-day TVL
  change, rises and falls fitted apart.
- **Maturity** — the leftover log value by age band: young protocols
  are unproven, the middle bands are at their ripest, old protocols
  that never launched are discounted again.
- **Chain** — the leftover log value by chain count.
- **Category** — the leftover log value by business line: token-native
  lines score highest, bridges and chains lowest.
- **Odds** — the share of peer protocols that record a token, in the
  same business line and age band, shrunk toward the overall rate when
  the cell is small. The implied value is the expected value: what a
  launch would be worth times how likely one is.

A term that does not beat the flat baseline out of sample on both
halves is dropped to 1.00, and the evidence says so. The fitted values,
the held-out errors, the ablation and the integrity strip are printed
in the dashboard and in `dashboard/evidence.json` in the output, with
the numbers the run computed.

## The board

226 rows: the whole 40-protocol watchlist plus 186 early finds — pre-token
protocols below the $50M floor that are not exchanges and not versioned
renames. That is the honest maximum the snapshot supports. The 24 largest
live tokens are set aside in their own view, not ranked — they are also
the priced peers the model is fitted on.

Each row carries the fitted breakdown, the token odds, and a costed
farm verdict: the plan spends about 7 transactions and 1.75 hours, so
net per hour is the implied value minus the gas, divided by the hours.
Farm when the odds are at least 0.25 and the net is at least $10,000;
Worth a look at odds 0.15 and net $1,000; Watch at odds 0.05 or net
$100; Skip otherwise. The bands are this entry's own judgement, stated
in the dashboard so they can be argued with.

## What it is not

An implied value is this entry's own claim about what a launch would be
worth if the protocol's record stayed as it is — never a prediction that
a token will be issued, or when. The odds are a rate over past peers,
not a promise about any one protocol. A protocol is described as
recording no token, never as having none.

---

<sub>Entered on [make.fun](https://make.fun/?ref=xr3sn67h&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
