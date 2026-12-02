# Base result: client/src/pages/partner/__tests__/w69_v4_plan_error_visible.test.tsx

Run alone on the present tree (commit 84acf76d; `git diff --stat 5a2f0367 HEAD -- client server scripts shared package.json vitest.config.ts` prints nothing, so the product files are those of the base 5a2f0367). Run on 29 November 2026 by the author of wave 5 under ruling L-46.

Command: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run client/src/pages/partner/__tests__/w69_v4_plan_error_visible.test.tsx --reporter=json`

Result: 4 cases, 4 failed, 0 passed. The red list of release 26.97.0 gives the same figures for this file (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt).

| # | group | case | result | first failure line | where in the test file |
|---|---|---|---|---|---|
| 1 | WAVE 69 · V-4 — a vanished plan card now explains itself | POLE A — with effectivePlan null, the server's reason is on screen and the tier is named | fail | Error: Unable to find an element by: [data-testid="plan-unavailable-reason"] | w69_v4_plan_error_visible.test.tsx:156 |
| 2 | WAVE 69 · V-4 — a vanished plan card now explains itself | POLE B — the normal case is UNCHANGED: card-plan renders, the new card does not | fail | Error: Unable to find an element by: [data-testid="card-plan"] | w69_v4_plan_error_visible.test.tsx:172 |
| 3 | WAVE 69 · V-4 — a vanished plan card now explains itself | POLE C — NO percentage figure is printed while the plan is unresolved | fail | Error: Unable to find an element by: [data-testid="card-plan-unavailable"] | w69_v4_plan_error_visible.test.tsx:189 |
| 4 | WAVE 69 · V-4 — a vanished plan card now explains itself | POLE D — an older server that omits the field renders neither card (no deploy-skew break) | fail | Error: Unable to find an element by: [data-testid="card-recent"] | w69_v4_plan_error_visible.test.tsx:198 |
