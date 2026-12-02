# Wave 1: the state after the last commit

Release 26.98.0, wave 1 (Managed Founders). Made by the builder of wave 1 on 30 November 2026, after the last change of wave 1 to the product.

## What this folder holds

One result, case by case, for each test file that section 4.3 of the wave file (`mspv/preflight/wx/WX_PREFLIGHT_WAVE_1.md`) names as red on the base, each run alone after the wave, and the comparison of each with its result before the wave.

The folder `../final/` holds the last run of every test file this wave added or changed and of the files that read a file this wave changed, with the type check, the check of protected files, the two guards and the seed tool. Its own README names them.

## The tree

The head was `fd8d0d74` and the working copy held the test file of the last commit, `server/__tests__/r98_guidance_rows_consumed.test.ts`, as it was then committed in `fb4ba2db`. So the files are those of `fb4ba2db`: `git diff --stat fd8d0d74 fb4ba2db` names that one test file and nothing else. None of the files in the table reads it.

## How each file was run

Alone, one after the other, each through the shared slot, in the same form as the runs before the wave:

`ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run <file> --reporter=json --outputFile=<a file under /tmp>`

Each log holds, for every case, `PASSED`, `FAILED` or `SKIPPED`, the full name of the case and, for a failed case, the first line of the failure. The third line of each log holds the totals and the exit code of the run.

## How the two results were compared

The lines of the two logs that begin with `PASSED`, `FAILED` or `SKIPPED` were sorted and compared with `diff`, each line cut at 320 characters, so a case that changes its result, its name or the first line of its failure shows. For the five files whose record before the wave is a table and not a log (`mspv/evidence/wx/base_red/*.md`), the failed cases and their first failure lines were read against the table, and the count of passed cases compared.

## The results

| Test file | Log | Cases | Passed | Failed | Before the wave; its record | Compared |
|---|---|---|---|---|---|---|
| `server/__tests__/mfcrm_gates.test.ts` | `after_mfcrm_gates.log` | 17 | 3 | 14 | 17 cases, 11 failed; `mspv/evidence/wx/base_red/base_mfcrm_gates.log` | three cases pass before and fail after, as section 4.3 of the wave file declares by name (`:53`, `:115`, `:130`); every other case the same, with the same first failure line |
| `server/__tests__/mfcrm_moneypath.test.ts` | `after_mfcrm_moneypath.log` | 5 | 2 | 3 | 5 cases, 3 failed; `mspv/evidence/wx/base_red/base_mfcrm_moneypath.log` | the same, case by case, with the same first failure line |
| `server/__tests__/wave17_orp031_handover_listing_and_admin_capability.test.ts` | `after_wave17_orp031_handover_listing_and_admin_capability.log` | 19 | 10 | 9 | 19 cases, 8 failed; `mspv/evidence/wx/base_red/base_wave17_orp031_handover_listing_and_admin_capability.log` | one case passes before and fails after, as declared (`:318`, the removed address answers 404); every other case the same |
| `server/__tests__/wave28_item1_prefix_middleware_ordering.test.ts` | `after_wave28_item1_prefix_middleware_ordering.log` | 17 | 12 | 5 | 17 cases, 5 failed; `mspv/evidence/wx/base_red/base_wave28_item1_prefix_middleware_ordering.log` | the same, case by case, with the same first failure line |
| `server/__tests__/mfcrm_isolation.test.ts` | `after_mfcrm_isolation.log` | 11 | 8 | 3 | 11 cases, 3 failed; `mspv/evidence/ww/build/brief_6/base_mfcrm_isolation.log` | the same, case by case, with the same first failure line |
| `server/__tests__/mfcrm_persona.test.ts` | `after_mfcrm_persona.log` | 8 | 4 | 4 | 8 cases, 4 failed; `mspv/evidence/ww/build/brief_5/base_mfcrm_persona.log` | the same, case by case, with the same first failure line |
| `server/__tests__/referral_r3_http.test.ts` | `after_referral_r3_http.log` | 8 | 7 | 1 | 8 cases, 1 failed; `mspv/evidence/ww/build/brief_6/base_referral_r3_http.log` | the same, case by case, with the same first failure line |
| `server/__tests__/wave7b_partner_surface_wiring.test.ts` | `after_wave7b_partner_surface_wiring.log` | 28 | 20 | 3 | 28 cases, 3 failed; `mspv/evidence/ww/build/brief_6/base_wave7b_partner_surface_wiring.log` | the same, case by case, with the same first failure line |
| `server/__tests__/w285_collective_push_disclosure_http.test.ts` | `after_w285_collective_push_disclosure_http.log` | 11 | 0 | 0 | 11 cases, 0 failed; `mspv/evidence/ww/build/brief_6/base_w285_collective_push_disclosure_http.log` | the same, case by case, with the same first failure line |
| `server/__tests__/wave36_row9_dead_promise_and_orphan.test.ts` | `after_wave36_row9_dead_promise_and_orphan.log` | 15 | 11 | 4 | 15 cases, 4 failed; `mspv/evidence/wx/wave_1/before/before_wave36_row9_dead_promise_and_orphan.log` | the same, case by case, with the same first failure line |
| `server/__tests__/w306_wave1_spv_currency_vocabulary_http.test.ts` | `after_w306_wave1_spv_currency_vocabulary_http.log` | 24 | 23 | 1 | 24 cases, 1 failed; `mspv/evidence/wx/wave_1/before/before_w306_wave1_spv_currency_vocabulary_http.log` | the same, case by case, with the same first failure line |
| `server/__tests__/w306_blocking_predicate_agrees_with_the_gate.test.ts` | `after_w306_blocking_predicate_agrees_with_the_gate.log` | 10 | 9 | 1 | 10 cases, 1 failed; `mspv/evidence/wx/wave_1/before/before_w306_blocking_predicate_agrees_with_the_gate.log` | the same, case by case, with the same first failure line |
| `server/__tests__/w306_fee_obligation_audit_http.test.ts` | `after_w306_fee_obligation_audit_http.log` | 11 | 10 | 1 | 11 cases, 1 failed; `mspv/evidence/wx/wave_1/before/before_w306_fee_obligation_audit_http.log` | the same, case by case, with the same first failure line |
| `server/__tests__/w306_waive_reason_http.test.ts` | `after_w306_waive_reason_http.log` | 11 | 10 | 1 | 11 cases, 1 failed; `mspv/evidence/wx/wave_1/before/before_w306_waive_reason_http.log` | the same, case by case, with the same first failure line |
| `server/__tests__/mspv_w1_g5_guidance_seed_tool.test.ts` | `after_mspv_w1_g5_guidance_seed_tool.log` | 9 | 8 | 1 | 9 cases, 1 failed; `mspv/evidence/wx/base_red/mspv_w1_g5_guidance_seed_tool.test.ts.md` | the same case fails with the same first line |
| `server/__tests__/api_w1_a_operations.test.ts` | `after_api_w1_a_operations.log` | 14 | 12 | 2 | 14 cases, 2 failed; `mspv/evidence/wx/wave_1/before/before_api_w1_a_operations.log` | the same, both failed cases with the same first line, the one on the time limit included |
| `server/__tests__/notification_persona_2026_09_19_source_fence.test.ts` | `after_notification_persona_2026_09_19_source_fence.log` | 20 | 19 | 1 | 20 cases, 1 failed; `mspv/evidence/wx/wave_1/before/before_notification_persona_2026_09_19_source_fence.log` | the same, case by case, with the same first failure line |
| `server/__tests__/loggerMigration.test.ts` | `after_loggerMigration.log` | 5 | 3 | 2 | 5 cases, 2 failed; `mspv/evidence/wx/wave_1/before/before_loggerMigration.log` | the same, case by case, with the same first failure line |
| `server/__tests__/preflight_slide13b_bc_registration_gate_review.test.ts` | `after_preflight_slide13b_bc_registration_gate_review.log` | 18 | 16 | 2 | 18 cases, 2 failed; `mspv/evidence/wx/wave_1/before/before_preflight_slide13b_bc_registration_gate_review.log` | the same, case by case, with the same first failure line |
| `server/__tests__/preflight_slide13b_bc_late_identity_review.test.ts` | `after_preflight_slide13b_bc_late_identity_review.log` | 6 | 5 | 1 | 6 cases, 1 failed; `mspv/evidence/wx/wave_1/before/before_preflight_slide13b_bc_late_identity_review.log` | the same, case by case, with the same first failure line |
| `server/__tests__/slide13c_s5_partner_recipients.test.ts` | `after_slide13c_s5_partner_recipients.log` | 46 | 44 | 2 | 46 cases, 2 failed; `mspv/evidence/wx/wave_1/before/before_slide13c_s5_partner_recipients.log` | the same, case by case, with the same first failure line |
| `server/__tests__/w9_migration_mirror_drift.test.ts` | `after_w9_migration_mirror_drift.log` | 4 | 2 | 2 | 4 cases, 2 failed; `mspv/evidence/wx/wave_1/before/before_w9_migration_mirror_drift.log` | the same, case by case, with the same first failure line |
| `server/__tests__/wave38_row4_event_ledger_primitives_schema.test.ts` | `after_wave38_row4_event_ledger_primitives_schema.log` | 55 | 54 | 1 | 55 cases, 1 failed; `mspv/evidence/wx/wave_1/before/before_wave38_row4_event_ledger_primitives_schema.log` | the same, case by case, with the same first failure line |
| `server/__tests__/ip2771_a2_identity_gate.test.ts` | `after_ip2771_a2_identity_gate.log` | 10 | 9 | 1 | 10 cases, 1 failed; `ip2771_a2_identity_gate_at_third_commit.log` in this folder | the same case fails with the same first line (ruling B1-7) |
| `client/src/pages/partner/__tests__/w282_stage_read_honesty.test.tsx` | `after_w282_stage_read_honesty.log` | 7 | 3 | 4 | 7 cases, 4 failed; `mspv/evidence/wx/base_red/w282_stage_read_honesty.test.tsx.md` | the same four cases fail with the same first line |
| `client/src/pages/founder/__tests__/w80_investor_grade_copy_and_honest_controls.test.tsx` | `after_w80_investor_grade_copy_and_honest_controls.log` | 95 | 89 | 6 | 95 cases, 6 failed; `mspv/evidence/wx/wave_1/before/before_w80_investor_grade_copy_and_honest_controls.log` | the same, case by case, with the same first failure line |
| `client/src/__tests__/wave165_target_cap_wording_fence.test.ts` | `after_wave165_target_cap_wording_fence.log` | 25 | 24 | 1 | 25 cases, 1 failed; `mspv/evidence/wx/wave_1/before/before_wave165_target_cap_wording_fence.log` | the same, case by case, with the same first failure line |
| `client/src/lib/__tests__/slide13c_s4d_ten_reader_matrix.test.ts` | `after_slide13c_s4d_ten_reader_matrix.log` | 11 | 10 | 1 | 11 cases, 1 failed; `mspv/evidence/wx/wave_1/before/before_slide13c_s4d_ten_reader_matrix.log` | the same, case by case, with the same first failure line |
| `client/src/lib/activity/__tests__/w108_activity_action_description.test.ts` | `after_w108_activity_action_description.log` | 0 | 0 | 0 | 0 cases, 0 failed; `mspv/evidence/wx/wave_1/before/before_w108_activity_action_description.log` | the file does not load, as before |
| `client/src/styles/__tests__/w343_border_contrast_waiver9.test.ts` | `after_w343_border_contrast_waiver9.log` | 9 | 8 | 1 | 9 cases, 1 failed; `mspv/evidence/wx/wave_1/before/before_w343_border_contrast_waiver9.log` | the same case fails; its count moves from 111 to 110, as declared |
| `client/src/pages/partner/__tests__/w135_partner_copy_and_seats.test.ts` | `after_w135_partner_copy_and_seats.log` | 26 | 23 | 3 | 26 cases, 3 failed; `mspv/evidence/wx/base_red/w135_partner_copy_and_seats.test.ts.md` | the same three cases fail; the count in the second moves from 86 to 91, as declared |
| `client/src/lib/__tests__/w80_no_internal_process_copy.test.ts` | `after_w80_no_internal_process_copy.log` | 3 | 2 | 1 | 3 cases, 1 failed; `mspv/evidence/wx/base_red/w80_no_internal_process_copy.test.ts.md` | the same case fails with the same first line |
| `client/src/lib/__tests__/w84_internal_language_fence.test.ts` | `after_w84_internal_language_fence.log` | 40 | 37 | 3 | 40 cases, 3 failed; `mspv/evidence/wx/base_red/w84_internal_language_fence.test.ts.md` | the same three cases fail; the count in the second moves from 105 to 104, as declared |

## What differs, and where the wave file declares it

Five files differ from their result before the wave. Each difference is declared in section 4.3 of the wave file. No other file shows any difference.

1. `mfcrm_gates`: 6 passed and 11 failed before; 3 passed and 14 failed after. The three cases that pass before and fail after are the three the wave file names: "POSITIVE: Mode A with delegated_agency + valid artifact is allowed" (it asserts a stored trial date), "POSITIVE: collective_fronting + ACTIVE passes" and "POSITIVE: ACTIVE + capital passes the gate assertion" (both now need Acting for the founder). The other fourteen cases have the same result and the same first failure line.
2. `wave17_orp031_handover_listing_and_admin_capability`: 8 failed before, 9 after. The one case is "expire-stale-trials answers with a count the panel can report": the address is removed and answers 404. Every other case is the same.
3. `w343_border_contrast_waiver9`: the same case fails; its first line reads "expected 110 to be 95" where it read "expected 111 to be 95".
4. `w135_partner_copy_and_seats`: the same three cases fail; the second reads 91 where it read 86.
5. `w84_internal_language_fence`: the same three cases fail; the second reads 104 where it read 105.

`loggerMigration` keeps its count of 44. `mfcrm_moneypath` and `wave28_item1_prefix_middleware_ordering` are the same, case by case.

## One file with no record case by case on the base

`server/__tests__/ip2771_a2_identity_gate.test.ts` fails one of ten cases. It is not in section 4.3; the lead added it to the files compared (ruling B1-7). No result case by case on the base is on record; the red list of 26.97.0 gives one of ten failed at base and at head. The file was run alone at the third commit of this wave, when it was found, and that log is kept here as `ip2771_a2_identity_gate_at_third_commit.log`. The run after the wave equals it, case by case.
