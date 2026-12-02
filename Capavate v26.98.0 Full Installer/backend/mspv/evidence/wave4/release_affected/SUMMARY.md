# Wave 4 release affected run (changed-module closure vs the Wave 3 final `6ee6c4a`)

## First run (release commit `f0f17b39` working tree)

534 test files in the closure (70 changed modules; `shared/schema.ts`, `server/routes.ts` and `server/index.ts` fan out to most of the server suites), 44 batches of 12, 6,271 passing tests. Failing files: 95.

- 94 are on the Wave 0, Wave 2 or Wave 3 known-failing lists and were re-run at the Wave 3 base in the main checkout (`base_6ee6c4a_results.json`, `base_6ee6c4a_run.log`): every one fails at the base with the same passed and failed counts and the same collect-error state (94 identical, 0 differing). Causes are the recorded ones (createSpv without currency in the K-1 fixtures, the `.env` ENOENT of the consent address render, the missing Playwright chromium binary, the 18-versus-16/17 tab counts, and the rest of the Wave 0 list).
- 1 is a real regression and was fixed: `client/src/pages/partner/__tests__/w221_partner_benchmarking_sharing_dom.test.tsx` (6/6 at the base, 5/6 at the candidate). The real Partner settings page is mounted over a one-route harness; the new `VerificationProviderCard` received `{}` for its read and threw inside `providers.some`, unmounting the page so the W221 sharing toggle never persisted. Fix: the card treats a payload without a `providers` array as unavailable (LD-W4-B24), with a DOM case in `mspv_w4_02_provider_cards_dom`. 6/6 after.

## Fix run (`1e08eefc`: LD-W4-B23 D-W3-FR3-1 and LD-W4-B24)

The three changed modules (`SpvDetailTabs`, `PartnerSpvEngine`, `VerificationProviderCard`) close over 204 test files (`fix_list.json`, `fix_run/`). Failing files: 36. 34 were already failing identically in the first run (same counts). The 2 others were not in the first closure and are on the Wave 2 known list: `w274b_fee_row_dom` (1 failure, "expected 18 to be 16") and `w82_spv_tab_visibility` (3 failures, "expected 18 to be 17"), the pre-programme tab-count pins that have failed since the Wave 1 Administration tab; both reproduced at the base with the same 1 and 3 failures. `w221_partner_benchmarking_sharing_dom` passes in this run.

Union of the two closures: 561 files; every failing file is on a known list with a base reproduction at `6ee6c4a`.
