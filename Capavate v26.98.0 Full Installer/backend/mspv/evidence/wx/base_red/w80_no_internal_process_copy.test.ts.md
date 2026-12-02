# Base result: client/src/lib/__tests__/w80_no_internal_process_copy.test.ts

Run alone on the present tree (commit 84acf76d; `git diff --stat 5a2f0367 HEAD -- client server scripts shared package.json vitest.config.ts` prints nothing, so the product files are those of the base 5a2f0367). Run on 29 November 2026 by the author of wave 5 under ruling L-46.

Command: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run client/src/lib/__tests__/w80_no_internal_process_copy.test.ts --reporter=json`

Result: 3 cases, 1 failed, 2 passed. The red list of release 26.97.0 gives the same figures for this file (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt).

| # | group | case | result | first failure line | where in the test file |
|---|---|---|---|---|---|
| 1 | WAVE 80 · ITEM 1 — no internal process in rendered client copy | the sweep actually looks at the tree it claims to (not a vacuous pass) | pass |  |  |
| 2 | WAVE 80 · ITEM 1 — no internal process in rendered client copy | every exemption still refers to a file that exists, so the list cannot rot | pass |  |  |
| 3 | WAVE 80 · ITEM 1 — no internal process in rendered client copy | ZERO internal-process strings render anywhere in client/src | fail | AssertionError: internal-process copy found: | w80_no_internal_process_copy.test.ts:174 |
