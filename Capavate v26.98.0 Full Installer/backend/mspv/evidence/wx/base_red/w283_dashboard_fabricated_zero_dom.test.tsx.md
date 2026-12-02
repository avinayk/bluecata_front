# Base result: client/src/pages/partner/__tests__/w283_dashboard_fabricated_zero_dom.test.tsx

Run alone on the present tree (commit 84acf76d; `git diff --stat 5a2f0367 HEAD -- client server scripts shared package.json vitest.config.ts` prints nothing, so the product files are those of the base 5a2f0367). Run on 29 November 2026 by the author of wave 5 under ruling L-46.

Command: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run client/src/pages/partner/__tests__/w283_dashboard_fabricated_zero_dom.test.tsx --reporter=json`

Result: 6 cases, 5 failed, 1 passed. The red list of release 26.97.0 gives the same figures for this file (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt).

| # | group | case | result | first failure line | where in the test file |
|---|---|---|---|---|---|
| 1 | WAVE 283 — a committed-capital tile never prints a zero it could not read | POLE 0 — PENDING is a third state: while the dashboard query is in flight the tiles are NOT MOUNTED, so the failure sentence cannot be false there | pass |  |  |
| 2 | WAVE 283 — a committed-capital tile never prints a zero it could not read | POLE 1P — POSITIVE CONTROL: with a readable rollup and a US-dollar row, both tiles still print their figures (so POLE 1 and 2 are capable of failing) | fail | Error: Unable to find an element by: [data-testid="kpi-spv"] | w283_dashboard_fabricated_zero_dom.test.tsx:231 |
| 3 | WAVE 283 — a committed-capital tile never prints a zero it could not read | POLE 1 — THE DEFECT, SPV TILE: rollup unavailable while the totals read fine — the tile states the failure and prints NO $0.00 | fail | Error: Unable to find an element by: [data-testid="kpi-spv"] | w283_dashboard_fabricated_zero_dom.test.tsx:231 |
| 4 | WAVE 283 — a committed-capital tile never prints a zero it could not read | POLE 2 — THE DEFECT, FUND TILE: the second tile is pinned independently of the first | fail | Error: Unable to find an element by: [data-testid="kpi-fund"] | w283_dashboard_fabricated_zero_dom.test.tsx:231 |
| 5 | WAVE 283 — a committed-capital tile never prints a zero it could not read | POLE 3 — THE TRUTHFUL ZERO IS PRESERVED: a readable rollup with no US-dollar vehicle still prints $0.00, and still explains why | fail | Error: Unable to find an element by: [data-testid="kpi-spv"] | w283_dashboard_fabricated_zero_dom.test.tsx:231 |
| 6 | WAVE 283 — a committed-capital tile never prints a zero it could not read | POLE 4 — DEPLOY SKEW: a payload with no capitalByCurrency at all states the failure, does not crash, and keeps the scope sentence | fail | Error: Unable to find an element by: [data-testid="kpi-spv"] | w283_dashboard_fabricated_zero_dom.test.tsx:231 |
