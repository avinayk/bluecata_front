# Wave 1: the last run of its tests, checks and guards

Release 26.98.0, wave 1 (Managed Founders). Made by the builder of wave 1 on 30 November 2026.

## The tree

The head was `fd8d0d74` and the working copy held the test file of the last commit, `server/__tests__/r98_guidance_rows_consumed.test.ts`, as it was then committed in `fb4ba2db`. So the files are those of `fb4ba2db`: `git diff --stat fd8d0d74 fb4ba2db` names that one test file and nothing else. Nothing in this folder was run again on `fb4ba2db` itself.

## The test files

83 files, each run alone through the shared slot:

`ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run <file> --reporter=json --outputFile=<a file under /tmp>`

The list is: every test file this wave added or changed, except `mfcrm_gates` and `mfcrm_moneypath`, whose last run is in `../after/`; and the test files that read a file this wave changed (the founder's dashboard, the firm's page, the administrator's panel, the Messages notice, the shared confirmation window, the stored lines), found by search while the wave was built. It is not the whole suite, which is never run by rule.

Each result is in `final_<name>.log`: for every case `PASSED`, `FAILED` or `SKIPPED`, the full name of the case and, for a failed case, the first line of the failure; the third line holds the totals and the exit code.

65 files pass in full. 18 are red, and each of the 18 is red on the base:

- Nine are files of section 4.3 of the wave file and are compared case by case in `../after/`: `loggerMigration`, `wave165_target_cap_wording_fence`, `slide13c_s4d_ten_reader_matrix`, `w108_activity_action_description` (the file does not load), `w80_investor_grade_copy_and_honest_controls`, `w80_no_internal_process_copy`, `w84_internal_language_fence`, `w135_partner_copy_and_seats`, `w343_border_contrast_waiver9`.
- Nine are not in section 4.3 and have no result case by case on the base. Each has the same number of cases and of failed cases as the red list of 26.97.0 gives for the base (`mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt`), and each has the same result, case by case, as in this builder's run for the fifth commit: `w101_status_colour_semantics` (4 of 38 fail), `w99_small_caps_and_status_semantics` (1 of 39), `w96_navy_and_rail` (2 of 23), `w2d3d_ledger_scope` (2 of 27), `w115_partner_surfaces` (1 of 26), `wave0_date_shape` (6 of 22), `wave143_platform_surfaces_tab` (1 of 3), `w83_copy_and_controls` (1 of 68), `wave193_rendered_pages_currency` (1 of 16). For these nine the comparison with the base is by the counts only.

| Test file | In this wave | Passed | Failed |
|---|---|---|---|
| `client/src/__tests__/w124_no_raw_identifiers_rendered.test.ts` | not changed; reads a file this wave changes | 7 of 7 | 0 |
| `client/src/__tests__/wave165_target_cap_wording_fence.test.ts` | not changed; reads a file this wave changes | 24 of 25 | 1 |
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts` | not changed; reads a file this wave changes | 20 of 20 | 0 |
| `client/src/components/__tests__/api_w2_c_copy_static.test.ts` | not changed; reads a file this wave changes | 30 of 30 | 0 |
| `client/src/components/__tests__/api_w2_c_stored_words_static.test.ts` | not changed; reads a file this wave changes | 15 of 15 | 0 |
| `client/src/components/__tests__/api_w3_c_copy_static.test.ts` | not changed; reads a file this wave changes | 17 of 17 | 0 |
| `client/src/components/__tests__/ss96_remove_record_dialog.test.tsx` | changed by this wave | 131 of 131 | 0 |
| `client/src/components/admin/__tests__/r97_admin_engagement_panel.test.tsx` | changed by this wave | 11 of 11 | 0 |
| `client/src/components/admin/__tests__/r98_admin_panel_founder_rule.test.tsx` | new in this wave | 9 of 9 | 0 |
| `client/src/components/admin/__tests__/wave143_audience_rules_panel.test.tsx` | not changed; reads a file this wave changes | 13 of 13 | 0 |
| `client/src/components/admin/__tests__/wave177_itemC_held_off_badge_consistency.test.tsx` | not changed; reads a file this wave changes | 7 of 7 | 0 |
| `client/src/components/comms/__tests__/r98_messages_notice_words.test.tsx` | new in this wave | 13 of 13 | 0 |
| `client/src/components/comms/__tests__/wave189_itemB_lp_firm_visibility_dom.test.tsx` | not changed; reads a file this wave changes | 10 of 10 | 0 |
| `client/src/components/comms/__tests__/wave33_msg01_audience_notice.test.tsx` | changed by this wave | 10 of 10 | 0 |
| `client/src/components/partner/__tests__/r97_profile_window_read_gate.test.tsx` | not changed; reads a file this wave changes | 9 of 9 | 0 |
| `client/src/components/partner/__tests__/ss96_portfolio_remove.test.tsx` | not changed; reads a file this wave changes | 12 of 12 | 0 |
| `client/src/components/partner/__tests__/ss96_subscription_withdraw.test.tsx` | not changed; reads a file this wave changes | 32 of 32 | 0 |
| `client/src/lib/__tests__/mspv_w3_guidance_audience.test.ts` | not changed; reads a file this wave changes | 2 of 2 | 0 |
| `client/src/lib/__tests__/r98_partner_text.test.tsx` | not changed; reads the stored lines | 16 of 16 | 0 |
| `client/src/lib/__tests__/slide13c_s4d_ten_reader_matrix.test.ts` | not changed; reads a file this wave changes | 10 of 11 | 1 |
| `client/src/lib/__tests__/w104_hooks_are_unconditional.test.ts` | not changed; reads a file this wave changes | 4 of 4 | 0 |
| `client/src/lib/__tests__/w203_honest_read_failure.test.ts` | not changed; reads a file this wave changes | 23 of 23 | 0 |
| `client/src/lib/__tests__/w80_no_internal_process_copy.test.ts` | not changed; reads a file this wave changes | 2 of 3 | 1 |
| `client/src/lib/__tests__/w84_internal_language_fence.test.ts` | not changed; reads a file this wave changes | 37 of 40 | 3 |
| `client/src/lib/activity/__tests__/w108_activity_action_description.test.ts` | not changed; reads a file this wave changes | 0 of 0 | 0 |
| `client/src/pages/admin/__tests__/ss96_admin_unlink_card.test.tsx` | not changed; reads a file this wave changes | 29 of 29 | 0 |
| `client/src/pages/admin/__tests__/wave143_platform_surfaces_tab.test.tsx` | not changed; reads a file this wave changes | 2 of 3 | 1 |
| `client/src/pages/founder/__tests__/api_w2_c_settings_dashboard_sponsorship_dom.test.tsx` | not changed; reads a file this wave changes | 7 of 7 | 0 |
| `client/src/pages/founder/__tests__/r97_founder_request_card.test.tsx` | changed by this wave | 11 of 11 | 0 |
| `client/src/pages/founder/__tests__/r98_founder_partners_card.test.tsx` | new in this wave | 12 of 12 | 0 |
| `client/src/pages/founder/__tests__/residuals_item4_founder_activity.test.tsx` | not changed; reads a file this wave changes | 6 of 6 | 0 |
| `client/src/pages/founder/__tests__/slide13c_s4d_target_wording.test.tsx` | not changed; reads a file this wave changes | 8 of 8 | 0 |
| `client/src/pages/founder/__tests__/slide13c_s5_partner_recipient_picker.test.tsx` | not changed; reads a file this wave changes | 18 of 18 | 0 |
| `client/src/pages/founder/__tests__/w116_founder_dashboard_money_truth.test.tsx` | not changed; reads a file this wave changes | 12 of 12 | 0 |
| `client/src/pages/founder/__tests__/w60_company_scope_enabled.test.tsx` | not changed; reads a file this wave changes | 9 of 9 | 0 |
| `client/src/pages/founder/__tests__/w61a_ownership_precision.test.tsx` | not changed; reads a file this wave changes | 7 of 7 | 0 |
| `client/src/pages/founder/__tests__/w6_ga_founder_dashboard.test.tsx` | not changed; reads a file this wave changes | 7 of 7 | 0 |
| `client/src/pages/founder/__tests__/w73_dashboard_ownership_honest.test.tsx` | not changed; reads a file this wave changes | 5 of 5 | 0 |
| `client/src/pages/founder/__tests__/w80_investor_grade_copy_and_honest_controls.test.tsx` | not changed; reads a file this wave changes | 89 of 95 | 6 |
| `client/src/pages/founder/__tests__/w83_copy_and_controls.test.ts` | not changed; reads a file this wave changes | 67 of 68 | 1 |
| `client/src/pages/founder/__tests__/wave193_rendered_pages_currency.test.tsx` | not changed; reads a file this wave changes | 15 of 16 | 1 |
| `client/src/pages/investor/__tests__/wave185_itemA_investor_messaging_dom.test.tsx` | not changed; reads a file this wave changes | 10 of 10 | 0 |
| `client/src/pages/partner/__tests__/PartnerManagedFounders.createEngagement.test.tsx` | changed by this wave | 19 of 19 | 0 |
| `client/src/pages/partner/__tests__/cp2775_w3_client.test.tsx` | not changed; reads a file this wave changes | 4 of 4 | 0 |
| `client/src/pages/partner/__tests__/r97_managed_founders_actions.test.tsx` | changed by this wave | 33 of 33 | 0 |
| `client/src/pages/partner/__tests__/r97_managed_founders_text.test.tsx` | changed by this wave | 9 of 9 | 0 |
| `client/src/pages/partner/__tests__/r98_managed_founders_founder_confirms.test.tsx` | new in this wave | 20 of 20 | 0 |
| `client/src/pages/partner/__tests__/s1_company_identity.test.tsx` | changed by this wave | 5 of 5 | 0 |
| `client/src/pages/partner/__tests__/ss96_pipeline_card_remove.test.tsx` | not changed; reads a file this wave changes | 40 of 40 | 0 |
| `client/src/pages/partner/__tests__/ux96_messages_posts_intro.test.tsx` | not changed; reads a file this wave changes | 26 of 26 | 0 |
| `client/src/pages/partner/__tests__/w115_partner_surfaces.test.ts` | not changed; reads a file this wave changes | 25 of 26 | 1 |
| `client/src/pages/partner/__tests__/w135_partner_copy_and_seats.test.ts` | not changed; reads a file this wave changes | 23 of 26 | 3 |
| `client/src/pages/partner/__tests__/w234_authority_sentence_placement_dom.test.tsx` | changed by this wave | 14 of 14 | 0 |
| `client/src/pages/partner/__tests__/wave19_fe11_fe12_fe13_partner_surfaces.test.tsx` | not changed; reads a file this wave changes | 34 of 34 | 0 |
| `client/src/styles/__tests__/w101_status_colour_semantics.test.ts` | not changed; reads a file this wave changes | 34 of 38 | 4 |
| `client/src/styles/__tests__/w2d3d_ledger_scope.test.ts` | not changed; reads a file this wave changes | 25 of 27 | 2 |
| `client/src/styles/__tests__/w343_border_contrast_waiver9.test.ts` | not changed; reads a file this wave changes | 8 of 9 | 1 |
| `client/src/styles/__tests__/w96_navy_and_rail.test.ts` | not changed; reads a file this wave changes | 21 of 23 | 2 |
| `client/src/styles/__tests__/w99_small_caps_and_status_semantics.test.ts` | not changed; reads a file this wave changes | 38 of 39 | 1 |
| `server/__tests__/api_w3_a_partner_door.test.ts` | changed by this wave | 5 of 5 | 0 |
| `server/__tests__/cp2775_w3_loops_close.test.ts` | changed by this wave | 22 of 22 | 0 |
| `server/__tests__/loggerMigration.test.ts` | not changed; reads a file this wave changes | 3 of 5 | 2 |
| `server/__tests__/r97_engagement_create_scope_and_trial.test.ts` | changed by this wave | 7 of 7 | 0 |
| `server/__tests__/r97_engagement_end_on_unlink.test.ts` | changed by this wave | 13 of 13 | 0 |
| `server/__tests__/r97_engagement_end_reopen.test.ts` | changed by this wave | 26 of 26 | 0 |
| `server/__tests__/r97_engagement_end_strict.test.ts` | changed by this wave | 27 of 27 | 0 |
| `server/__tests__/r97_guidance_rows.test.ts` | changed by this wave | 11 of 11 | 0 |
| `server/__tests__/r97_guidance_rows_consumed.test.ts` | changed by this wave | 20 of 20 | 0 |
| `server/__tests__/r97_mode_request_withdraw_decline.test.ts` | changed by this wave | 26 of 26 | 0 |
| `server/__tests__/r98_acting_for_company_checks.test.ts` | new in this wave | 17 of 17 | 0 |
| `server/__tests__/r98_admin_cannot_confirm_mode_a.test.ts` | new in this wave | 8 of 8 | 0 |
| `server/__tests__/r98_engagement_create_one_step.test.ts` | new in this wave | 20 of 20 | 0 |
| `server/__tests__/r98_founder_confirms_mode_a.test.ts` | new in this wave | 12 of 12 | 0 |
| `server/__tests__/r98_founder_stops_partner.test.ts` | new in this wave | 19 of 19 | 0 |
| `server/__tests__/r98_guidance_rows.test.ts` | changed by this wave (written in step 0) | 6 of 6 | 0 |
| `server/__tests__/r98_guidance_rows_consumed.test.ts` | changed by this wave (written in step 0) | 9 of 11, 2 skipped | 0 |
| `server/__tests__/r98_mode_a_callers_scan.test.ts` | new in this wave | 11 of 11 | 0 |
| `server/__tests__/r98_trial_removed.test.ts` | new in this wave | 10 of 10 | 0 |
| `server/__tests__/ux96_guidance_rows.test.ts` | changed by this wave | 7 of 7 | 0 |
| `server/__tests__/wave0_date_shape.test.ts` | not changed; reads a file this wave changes | 16 of 22 | 6 |
| `server/__tests__/wave0_three_place_content.test.ts` | not changed; reads a file this wave changes | 8 of 8 | 0 |
| `server/__tests__/wave207_capital_basis_copy_sweep.test.ts` | not changed; reads a file this wave changes | 5 of 5 | 0 |
| `server/__tests__/wave33_msg01_delegated_messaging.test.ts` | changed by this wave | 44 of 44 | 0 |

`w108_activity_action_description` shows no case and no failed case because the file stops while it loads, as on the base; it is a red file.

In `r98_guidance_rows_consumed` the two skipped cases are the two that wait until all seven parts of the release are built.

## The type check

`bash mspv/tools/slot.sh node --max-old-space-size=6144 ./node_modules/typescript/bin/tsc --noEmit`, then `python3 mspv/tools/tsc_delta.py mspv/preflight/wx/floors/gates_base/tsc.log <the new log> --changed type_check_changed_files.txt`.

`type_check_delta.txt`: 699 errors against 699 on the base; none added in a changed file; the comparing tool ends with 0. Nine messages in four files nobody changed are worded differently from the base log (the type checker shortens long lists of types differently from run to run); the tool counts them as the same errors. The type checker itself ended with 2; the lead's ruling B0-36 treats 1 and 2 alike. `type_check_changed_files.txt` is the list of every file under `client`, `server`, `shared` and `scripts` that differs from the base `5a2f0367`, step 0 and wave 1 together. The raw log of the type check is not kept.

## The protected files

`bash scripts/sacred_check.sh`: `protected_files_check.log`, first line `SACRED OK: 48/48`, exit 0.

## The seed tool

`bash mspv/tools/slot.sh npx tsx scripts/guidance/build_seed.mjs --wave waveH` (`seed_build_again.log`): 152 rows written; `git status` showed no generated file changed, so the files in the tree are what the item files give. `verify_seed.mjs --wave waveH` (`seed_verify.log`): every line `pass`, exit 0.

## The two guards and the two small checks

| File | Command | Result |
|---|---|---|
| `guard_silent_drop_against_floor.log` | `bash mspv/tools/slot.sh npm run guard -- --floor mspv/preflight/wx/floors/silentdrop_pre_wx.json` | 26 lines `GONE`, 3 decreases by class, 7 by file; exit 1 (the base's exit is 1 as well, for the historical comparison) |
| `guard_restyle_against_floor_part_a.log` | `bash mspv/tools/slot.sh node scripts/restyle-drop-detector/wave_floor.mjs verify mspv/preflight/wx/floors/restyle_pre_wx.json` | part (a) whole: 92 disappearances (41 alone, 51 paired with an addition in the same file and element), 6 decreases of a count, 73 additions, no suppression, the same 4 dead controls as on the base; part (b) only as its exit code, 1, as on the base |
| `guard_full_list.log`, `guard_full_removed_list.txt` | `bash mspv/tools/slot.sh env GUARD_FULL_LIST=1 npm run guard` | the removed list, read out of the log as the gate script reads it, has one line more than the base's `guard_removed.txt`: "Trial expires" on the firm's page; exit 1 as on the base |
| `lint_internal_language_fence.log` | `bash mspv/tools/slot.sh npm run lint:internal-language-fence` | 104 lines, where the base has 105, as the wave file declares; exit 1 as on the base |
| `lint_guidance_structural_fallback.log` | `bash mspv/tools/slot.sh npm run lint:guidance-structural-fallback` | passes, exit 0 |

Every line the two guards report as gone is listed, with the row of the wave file that declares it and the owner's words, in the hand-over note `mspv/preflight/wx/build/HANDOVER_wave_1.md`. The guard record files were not edited; that is the release engineer's step.

## Added after this folder was first committed: the seven new server tests on broken inputs

Ruling B1-15 asked that each of the seven new server test files is seen to fail once on a broken input of its own subject. Those runs, made on scratch copies under `/tmp` with the head at `b3930bda` (the product and test files are still those of `fb4ba2db`), are in `server_proofs/`, with their own `README.md`: seven controls that pass in full, nine broken inputs, and each of the nine makes its test file fail on a case that names the broken subject. Nothing above this section was run again.
