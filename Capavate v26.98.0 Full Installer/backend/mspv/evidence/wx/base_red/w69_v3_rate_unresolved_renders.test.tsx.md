# Base result: client/src/pages/partner/__tests__/w69_v3_rate_unresolved_renders.test.tsx

Run alone on the present tree (commit 84acf76d; `git diff --stat 5a2f0367 HEAD -- client server scripts shared package.json vitest.config.ts` prints nothing, so the product files are those of the base 5a2f0367). Run on 29 November 2026 by the author of wave 5 under ruling L-46.

Command: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run client/src/pages/partner/__tests__/w69_v3_rate_unresolved_renders.test.tsx --reporter=json`

Result: 4 cases, 3 failed, 1 passed. The red list of release 26.97.0 gives the same figures for this file (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt).

| # | group | case | result | first failure line | where in the test file |
|---|---|---|---|---|---|
| 1 | WAVE 69 · V-3 — a missing tier commission rate says so, and stops saying "refresh" | POLE A — the 409 renders the server's own sentence, and the impossible advice is NOT on screen | fail | Error: Unable to find an element by: [data-testid="partner-billing-rate-unresolved"] | w69_v3_rate_unresolved_renders.test.tsx:132 |
| 2 | WAVE 69 · V-3 — a missing tier commission rate says so, and stops saying "refresh" | POLE B — a 500 still renders the ORIGINAL copy, unedited (R44: true for a transient failure) | fail | Error: Unable to find an element by: [data-testid="partner-billing-error"] | w69_v3_rate_unresolved_renders.test.tsx:151 |
| 3 | WAVE 69 · V-3 — a missing tier commission rate says so, and stops saying "refresh" | POLE C — a 403 still renders the untouched forbidden branch | fail | Error: Unable to find an element by: [data-testid="partner-billing-forbidden"] | w69_v3_rate_unresolved_renders.test.tsx:159 |
| 4 | WAVE 69 · V-3 — a missing tier commission rate says so, and stops saying "refresh" | POLE D — a 200 renders the ledger and neither refusal (nothing was dropped) | pass |  |  |
