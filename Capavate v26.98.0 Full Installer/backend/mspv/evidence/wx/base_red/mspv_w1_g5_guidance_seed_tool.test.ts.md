# Base result: server/__tests__/mspv_w1_g5_guidance_seed_tool.test.ts

Run alone on the present tree (commit 84acf76d; `git diff --stat 5a2f0367 HEAD -- client server scripts shared package.json vitest.config.ts` prints nothing, so the product files are those of the base 5a2f0367). Run on 29 November 2026 by the author of wave 5 under ruling L-46.

Command: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run server/__tests__/mspv_w1_g5_guidance_seed_tool.test.ts --reporter=json`

Result: 9 cases, 1 failed, 8 passed. The red list of release 26.97.0 gives the same figures for this file (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt).

| # | group | case | result | first failure line | where in the test file |
|---|---|---|---|---|---|
| 1 | the default invocation builds Wave 0 unchanged | rebuilds 0259, its manifest and the client key index byte for byte | pass |  |  |
| 2 | the default invocation builds Wave 0 unchanged | reads no --wave as wave0 and refuses an unknown wave or a stray argument | fail | AssertionError: expected [Function] to throw an error | mspv_w1_g5_guidance_seed_tool.test.ts:70 |
| 3 | --wave wave1 builds 0278 | seeds drafts, approves refusals, records glossary links and rule references, and is stable | pass |  |  |
| 4 | --wave wave1 builds 0278 | accepts version 2 revisions of a Wave 0 key and of a key in the same inputs | pass |  |  |
| 5 | --wave wave1 builds 0278 | stops, naming each problem, and writes nothing | pass |  |  |
| 6 | verify_seed.mjs --wave wave1 | proves the inputs, the application and the preservation of later edits, and is not vacuous about the committed files | pass |  |  |
| 7 | verify_seed.mjs --wave wave1 | fails the inputs check and runs nothing after it when an item file is invalid | pass |  |  |
| 8 | verify_seed.mjs --wave wave1 | refuses to call the preservation check proven when there are fewer than three drafts | pass |  |  |
| 9 | the approved projection carries the fourth and fifth parts of the shape (W1-18) | returns the rule reference and the glossary keys when stored, and null when not | pass |  |  |
