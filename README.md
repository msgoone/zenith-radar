# ZENITH RADAR — value if launched x 12-month token odds

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/c/token-radar-01?utm_source=badge&utm_medium=readme)
[![rank](https://make.fun/badge/token-radar-01/msgoone/zenith-radar/rank.svg)](https://make.fun/c/token-radar-01/leaderboard?utm_source=badge&utm_medium=readme)
[![reward](https://make.fun/badge/token-radar-01/msgoone/zenith-radar/reward.svg)](https://make.fun/c/token-radar-01/leaderboard?utm_source=badge&utm_medium=readme)

A token launch radar over the sealed 758-protocol snapshot. It ranks 198
protocols that record no token and pass the watchlist's scope rules
(40/40 watchlist covered, 138 below the $50M floor, 20 above-floor
verify-parent rows flagged and odds-discounted) by expected value:
value if launched multiplied by 12-month token odds.

## Models, validated honestly

- Value if launched: Huber-ridge on log10 market cap of 94 clean
  token-live peers (of 128 with a market cap), features size, chain count
  and category, guardrailed to 5%–300% of TVL. Held-out median error
  x3.02, walk-forward (oldest 70% to newest 30%) x2.76.
- 12-month odds: logistic model of token-recorded status over 442
  in-scope protocols (age, growth, category), annualised as a hazard.
  Held-out AUC 0.795 / Brier 0.183; walk-forward AUC 0.708 / Brier 0.196.
- Every candidate term is tested twice (5-fold held-out and
  walk-forward) in the program itself; the dashboard prints the table
  and drops terms that fail either test.
- Bootstrap rank ranges (24 seeded refits) and costed farm plans with a
  stated pro-rata scenario (5% user pool, $500 deposit, gas plus 4%
  opportunity cost, net dollars per hour, FARM/WATCH/SKIP verdicts).

The 758 accounting is printed on the cover: 416 token-live excluded +
342 recording no token = 198 ranked + 144 scope-excluded, with reasons.
A protocol here records no token in the snapshot; that is not proof it
has none.

## Run

Node 22.18 or later, standard library only.

    mkdir -p out
    MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit/input/snapshot.json

Writes `out/board.json`, `out/dashboard/` (static, no network),
`out/screenshots/` and `out/dossier.json` via `vendor/makefun-board.ts`.

## License

MIT, see LICENSE.
