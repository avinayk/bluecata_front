# Phase 2 affected run (commit 1f3376e working tree, 289 files from base e427829, 25 batches of 12)

Failing files: 41. Not on the Wave 0, Wave 2 or Wave 3 known-failing lists: 9, dispositioned below.

| File | Cause | Resolution |
|---|---|---|
| mspv_release_pin.test.ts, rl2781_release_pin.test.ts | verify-install still says 0290 / 26.83.0 | by design until the 26.84.0 release step (LD-W3-B19); pass after it |
| mspv_w0_08_wizard_guidance_keys.test.ts | the shared guidance fixture read only the Wave 1 and Wave 2 item files, so the ten G3 wizard parts (lp_pass_through, look_through) resolved to nothing | fixture extended to the Wave 3 item files (the rows 0298 inserts); 9/9 after |
| mspv_w2_08_guidance.test.ts | real defect: the Ontario filing seed gained t2054 and nr4 (LD-W3-B38) with only a `.what` record each, while the prepare checklist renders `.what`, `.why` and `.when` for every filing key (ontarioFilings.ts:48, FilingsPanel.tsx:78); the two missing pairs would have shown the unavailable text on the live checklist | four draft records added to W3-04 (partner audience, no deadline, no rate), 0298 regenerated (621 rows, 159 approved, 462 draft), test extended to the Wave 3 filing rows; 1/1 after |
| rl2781_currency_labels.test.tsx | one test timed out at 5000 ms inside a 12-file batch under load | passes alone (17/17); load-dependent, not a regression |
| w243_invite_modal_scroll.test.tsx | Playwright chromium binary is not installed in this sandbox | environmental, added to the Wave 3 known list; the two DOM tests pass |
| rl2781_release_switches.test.tsx, w82_spv_tab_visibility.test.tsx, spvEngine.test.ts | on the Wave 2 known list under their build-time names | identical failure shapes to the recorded base logs (w82: expected 18 to be 17 at e677f4e and now) |

Every other failing file is on a known list and fails identically at the Wave 2 base.
