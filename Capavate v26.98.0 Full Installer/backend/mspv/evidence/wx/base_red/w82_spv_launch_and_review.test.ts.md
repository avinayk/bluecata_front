# Base result: client/src/pages/partner/__tests__/w82_spv_launch_and_review.test.ts

Run alone on the present tree (commit 84acf76d; `git diff --stat 5a2f0367 HEAD -- client server scripts shared package.json vitest.config.ts` prints nothing, so the product files are those of the base 5a2f0367). Run on 29 November 2026 by the author of wave 5 under ruling L-46.

Command: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run client/src/pages/partner/__tests__/w82_spv_launch_and_review.test.ts --reporter=json`

Result: 23 cases, 1 failed, 22 passed. The red list of release 26.97.0 gives the same figures for this file (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt).

| # | group | case | result | first failure line | where in the test file |
|---|---|---|---|---|---|
| 1 | W82 ITEM 2 · the launch refuses before it creates anything | the refusal is the FIRST statement in create.mutationFn, above every apiRequest | pass |  |  |
| 2 | W82 ITEM 2 · the launch refuses before it creates anything | the step-2 Next gate and the launch use the SAME predicate | pass |  |  |
| 3 | W82 ITEM 2 · the launch refuses before it creates anything | carry is bounded 0..100 AS WRITTEN, and the refusal names the field, bound and unit | pass |  |  |
| 4 | W82 ITEM 2 · the launch refuses before it creates anything | the hurdle is bounded 0..100 AS WRITTEN — at entry, not months later at a distribution | pass |  |  |
| 5 | W82 ITEM 2 · the launch refuses before it creates anything | the numeric controls carry min/max/step, and the labels state the unit | pass |  |  |
| 6 | W82 ITEM 2 · the launch refuses before it creates anything | the inline reason exists in this wizard's own idiom and is APPENDED, not inserted | pass |  |  |
| 7 | W82 ITEM 2 · the launch refuses before it creates anything | NOTHING is clamped and the banned magnitude heuristic is absent | pass |  |  |
| 8 | W82 ITEM 2 · the legitimate path is untouched | decimals are still accepted — nothing rounds or integer-coerces the carry | pass |  |  |
| 9 | W82 ITEM 2 · the legitimate path is untouched | 0 carry is still legal and a blank hurdle / GP commitment still launches | pass |  |  |
| 10 | W82 ITEM 2 · the legitimate path is untouched | fee-type switching still resets dependent fields (SPV-BUG-2, untouched) | pass |  |  |
| 11 | W82 ITEM 2 · the legitimate path is untouched | the launch button gate is still carryBasis + legal name + attestation | pass |  |  |
| 12 | W82 ITEM 2 · server — an out-of-domain percent is a 400, not a 500 | the hurdle normaliser is wired at BOTH terms-blob boundaries (pre-existing) | pass |  |  |
| 13 | W82 ITEM 2 · server — an out-of-domain percent is a 400, not a 500 | PERCENT_FIELD_OUT_OF_DOMAIN is prefix-matched to 400 and names the field | fail | AssertionError: expected '/**\n * v25.49 Phase-4 — CANONICAL SP…' to contain 'return res.status(400).json({ error: …' | w82_spv_launch_and_review.test.ts:169 |
| 14 | W82 ITEM 2 · server — an out-of-domain percent is a 400, not a 500 | a negative GP commitment is refused by name at create AND patch | pass |  |  |
| 15 | W82 ITEM 2 · server — an out-of-domain percent is a 400, not a 500 | addFee's [0,1] carry domain is NOT widened | pass |  |  |
| 16 | W82 ITEM 3 · Review & Launch shows every field the wizard collects | the seven previously-absent rows are present | pass |  |  |
| 17 | W82 ITEM 3 · Review & Launch shows every field the wizard collects | money on the new rows goes through the ONE partner money module — the SAME formatter and currency as the existing rows (R98 / wave 128) | pass |  |  |
| 18 | W82 ITEM 3 · Review & Launch shows every field the wizard collects | a blank optional renders an explicit em-dash and stays optional | pass |  |  |
| 19 | W82 ITEM 3 · Review & Launch shows every field the wizard collects | each new row's Edit returns to the step that OWNS the field | pass |  |  |
| 20 | W82 ITEM 3 · Review & Launch shows every field the wizard collects | the currency is NAMED, so no amount on the screen is unit-ambiguous | pass |  |  |
| 21 | W82 ITEM 3 · Review & Launch shows every field the wizard collects | the one DERIVED key is disclosed as derived rather than shown as entered | pass |  |  |
| 22 | W82 ITEM 3 · Review & Launch shows every field the wizard collects | EVERY collected WizardState key is on Review, or named as excluded — no field is unaccounted for | pass |  |  |
| 23 | W82 ITEM 3 · Review & Launch shows every field the wizard collects | no existing row was re-ordered, re-labelled or re-valued — the new rows are APPENDED | pass |  |  |
