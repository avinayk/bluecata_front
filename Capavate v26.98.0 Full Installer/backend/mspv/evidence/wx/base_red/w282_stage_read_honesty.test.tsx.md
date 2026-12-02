# Base result: client/src/pages/partner/__tests__/w282_stage_read_honesty.test.tsx

Run alone on the present tree (commit 84acf76d; `git diff --stat 5a2f0367 HEAD -- client server scripts shared package.json vitest.config.ts` prints nothing, so the product files are those of the base 5a2f0367). Run on 29 November 2026 by the author of wave 5 under ruling L-46.

Command: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run client/src/pages/partner/__tests__/w282_stage_read_honesty.test.tsx --reporter=json`

Result: 7 cases, 4 failed, 3 passed. The red list of release 26.97.0 gives the same figures for this file (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt).

| # | group | case | result | first failure line | where in the test file |
|---|---|---|---|---|---|
| 1 | WAVE 282 · SURFACE 1 — the Clients list | PRECONDITION / HEALTHY PATH — a real stage still renders exactly as before | fail | Error: Unable to find an element with the text: W282 Test Company. | w282_stage_read_honesty.test.tsx:189 |
| 2 | WAVE 282 · SURFACE 1 — the Clients list | SERVER SAYS THE PROJECTION WAS NOT READ — no stage is printed, and the page says why | fail | Error: Unable to find an element with the text: W282 Test Company. | w282_stage_read_honesty.test.tsx:203 |
| 3 | WAVE 282 · SURFACE 1 — the Clients list | THE HTTP READ FAILS OUTRIGHT — same honest state, reached by the other route | fail | Error: Unable to find an element with the text: W282 Test Company. | w282_stage_read_honesty.test.tsx:226 |
| 4 | WAVE 282 · SURFACE 1 — the Clients list | EVERYTHING ELSE ON THE PAGE IS UNAFFECTED — the failure is scoped to the stage column | fail | Error: Unable to find an element with the text: W282 Test Company. | w282_stage_read_honesty.test.tsx:239 |
| 5 | WAVE 282 · SURFACE 2 — the Client detail stage control | PRECONDITION / HEALTHY PATH — the select carries the READ stage and is usable | pass |  |  |
| 6 | WAVE 282 · SURFACE 2 — the Client detail stage control | SERVER SAYS THE PROJECTION WAS NOT READ — the select holds no stage and says so | pass |  |  |
| 7 | WAVE 282 · SURFACE 2 — the Client detail stage control | THE HTTP READ FAILS OUTRIGHT — same honest state on the detail page | pass |  |  |
