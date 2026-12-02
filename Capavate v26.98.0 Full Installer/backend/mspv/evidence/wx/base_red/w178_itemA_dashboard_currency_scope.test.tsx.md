# Base result: client/src/pages/partner/__tests__/w178_itemA_dashboard_currency_scope.test.tsx

Run alone on the present tree (commit 84acf76d; `git diff --stat 5a2f0367 HEAD -- client server scripts shared package.json vitest.config.ts` prints nothing, so the product files are those of the base 5a2f0367). Run on 29 November 2026 by the author of wave 5 under ruling L-46.

Command: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run client/src/pages/partner/__tests__/w178_itemA_dashboard_currency_scope.test.tsx --reporter=json`

Result: 8 cases, 8 failed, 0 passed. The red list of release 26.97.0 gives the same figures for this file (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt).

| # | group | case | result | first failure line | where in the test file |
|---|---|---|---|---|---|
| 1 | WAVE 178 · ITEM A — partner dashboard capital figures are per-currency and scoped on screen | POLE A — mixed USD+CAD+HKD: the headline is the USD bucket alone and the cross-currency sum appears NOWHERE | fail | Error: Unable to find an element by: [data-testid="kpi-spv"] | w178_itemA_dashboard_currency_scope.test.tsx:226 |
| 2 | WAVE 178 · ITEM A — partner dashboard capital figures are per-currency and scoped on screen | POLE B — each currency is listed separately, in its own currency, with committed and target distinctly labelled | fail | Error: Unable to find an element by: [data-testid="kpi-by-currency"] | w178_itemA_dashboard_currency_scope.test.tsx:242 |
| 3 | WAVE 178 · ITEM A — partner dashboard capital figures are per-currency and scoped on screen | POLE C — the scope statement is on screen and says what is counted and what is excluded | fail | Error: Unable to find an element by: [data-testid="kpi-currency-scope"] | w178_itemA_dashboard_currency_scope.test.tsx:270 |
| 4 | WAVE 178 · ITEM A — partner dashboard capital figures are per-currency and scoped on screen | POLE D — NEGATIVE CONTROL: a single-currency firm still renders a correct total | fail | Error: Unable to find an element by: [data-testid="kpi-spv"] | w178_itemA_dashboard_currency_scope.test.tsx:281 |
| 5 | WAVE 178 · ITEM A — partner dashboard capital figures are per-currency and scoped on screen | POLE E — an unrecorded target raise is a STATED absence, never a fabricated 0.00 | fail | Error: Unable to find an element by: [data-testid="kpi-by-currency"] | w178_itemA_dashboard_currency_scope.test.tsx:297 |
| 6 | WAVE 178 · ITEM A — partner dashboard capital figures are per-currency and scoped on screen | POLE F — a vehicle with no currency on record is excluded, and the exclusion is counted on screen | fail | Error: Unable to find an element by: [data-testid="kpi-no-currency"] | w178_itemA_dashboard_currency_scope.test.tsx:308 |
| 7 | WAVE 178 · ITEM A — partner dashboard capital figures are per-currency and scoped on screen | POLE G — unavailable prints a stated failure, not a zero | fail | Error: Unable to find an element by: [data-testid="kpi-by-currency-unavailable"] | w178_itemA_dashboard_currency_scope.test.tsx:323 |
| 8 | WAVE 178 · ITEM A — partner dashboard capital figures are per-currency and scoped on screen | POLE H — DEPLOY SKEW: a payload with no capitalByCurrency at all does not crash the page | fail | Error: Unable to find an element by: [data-testid="card-portfolio"] | w178_itemA_dashboard_currency_scope.test.tsx:343 |
