# Wave 1: the state before the first edit

Release 26.98.0, wave 1 (Managed Founders). Made by the builder of wave 1 under the lead's ruling B1-1, on 30 November 2026, before any file of the product was changed by wave 1.

## What this folder holds

One result, case by case, for each test file that is red before wave 1, that the wave file says must show no change of result (`mspv/preflight/wx/WX_PREFLIGHT_WAVE_1.md`, section 4.3), and for which no result case by case was on record. After the wave each file is run again alone and compared with its file here, case by case.

## The tree

- Head at the start of the run: `1dd22164` (step 0 with the test that every stored line is read). The second run of one file was made at head `685d3f10`.
- The product files are the same at both heads: `git diff --stat 1dd22164 685d3f10 -- client server scripts shared migrations package.json vitest.config.ts` prints nothing, and no file under those folders was modified in the working tree.
- This is the tree of step 0, not the base of the release (`5a2f0367`). Step 0 added the stored lines of the release, the widened readers and their tests.

## How each file was run

Alone, one after the other, each through the shared slot:

`ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run <file> --reporter=json --outputFile=/tmp/r98_wave_1_before_<name>.json`

Each log holds, for every case, `PASSED` or `FAILED`, the full name of the case and, for a failed case, the first line of the failure. The third line of each log holds the totals and the exit code of the run.

## The results

The last column is the figure of the red list of release 26.97.0 for the same file (`mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt`). Every file agrees with it.

| Test file | Log | Cases | Passed | Failed | Red list of 26.97.0 |
|---|---|---|---|---|---|
| `server/__tests__/loggerMigration.test.ts` | `before_loggerMigration.log` | 5 | 3 | 2 | 5 cases, 2 failed |
| `server/__tests__/wave36_row9_dead_promise_and_orphan.test.ts` | `before_wave36_row9_dead_promise_and_orphan.log` | 15 | 11 | 4 | 15 cases, 4 failed |
| `server/__tests__/notification_persona_2026_09_19_source_fence.test.ts` | `before_notification_persona_2026_09_19_source_fence.log` | 20 | 19 | 1 | 20 cases, 1 failed |
| `server/__tests__/w9_migration_mirror_drift.test.ts` | `before_w9_migration_mirror_drift.log` | 4 | 2 | 2 | 4 cases, 2 failed |
| `server/__tests__/wave38_row4_event_ledger_primitives_schema.test.ts` | `before_wave38_row4_event_ledger_primitives_schema.log` | 55 | 54 | 1 | 55 cases, 1 failed |
| `server/__tests__/preflight_slide13b_bc_registration_gate_review.test.ts` | `before_preflight_slide13b_bc_registration_gate_review.log` | 18 | 16 | 2 | 18 cases, 2 failed |
| `server/__tests__/preflight_slide13b_bc_late_identity_review.test.ts` | `before_preflight_slide13b_bc_late_identity_review.log` | 6 | 5 | 1 | 6 cases, 1 failed |
| `server/__tests__/slide13c_s5_partner_recipients.test.ts` | `before_slide13c_s5_partner_recipients.log` | 46 | 44 | 2 | 46 cases, 2 failed |
| `server/__tests__/w306_wave1_spv_currency_vocabulary_http.test.ts` | `before_w306_wave1_spv_currency_vocabulary_http.log` | 24 | 23 | 1 | 24 cases, 1 failed |
| `server/__tests__/w306_blocking_predicate_agrees_with_the_gate.test.ts` | `before_w306_blocking_predicate_agrees_with_the_gate.log` | 10 | 9 | 1 | 10 cases, 1 failed |
| `server/__tests__/w306_fee_obligation_audit_http.test.ts` | `before_w306_fee_obligation_audit_http.log` | 11 | 10 | 1 | 11 cases, 1 failed |
| `server/__tests__/w306_waive_reason_http.test.ts` | `before_w306_waive_reason_http.log` | 11 | 10 | 1 | 11 cases, 1 failed |
| `server/__tests__/api_w1_a_operations.test.ts` | `before_api_w1_a_operations.log`, `before_api_w1_a_operations_second_run.log` | 14 | 12 | 2 | 14 cases, 2 failed |
| `client/src/pages/founder/__tests__/w80_investor_grade_copy_and_honest_controls.test.tsx` | `before_w80_investor_grade_copy_and_honest_controls.log` | 95 | 89 | 6 | 95 cases, 6 failed |
| `client/src/__tests__/wave165_target_cap_wording_fence.test.ts` | `before_wave165_target_cap_wording_fence.log` | 25 | 24 | 1 | 25 cases, 1 failed |
| `client/src/lib/__tests__/slide13c_s4d_ten_reader_matrix.test.ts` | `before_slide13c_s4d_ten_reader_matrix.log` | 11 | 10 | 1 | 11 cases, 1 failed |
| `client/src/lib/activity/__tests__/w108_activity_action_description.test.ts` | `before_w108_activity_action_description.log` | 0 | 0 | 0 | no case, the file does not load |
| `client/src/styles/__tests__/w343_border_contrast_waiver9.test.ts` | `before_w343_border_contrast_waiver9.log` | 9 | 8 | 1 | 9 cases, 1 failed |

## Notes for the comparison after the wave

1. `api_w1_a_operations`: one of its two failed cases fails on the time limit of a case ("Test timed out in 5000ms"), so it depends on how fast the machine is. It was run twice; both runs gave the same result for all 14 cases. If that case changes after the wave, the file is run again before anything is concluded.
2. `w108_activity_action_description` gives no case: the file stops while it loads, because `build_log/wave108/w108_event_codes.json` is not in the tree. The same is expected after the wave.
3. `w343_border_contrast_waiver9` is in this folder although its count is expected to move, from 111 uses to 110 (wave file, section 4.3, the table of counts): its one failed case carries the count in its first failure line ("expected 111 to be 95"), and the other eight cases must stay as they are.
4. The wave file names "w306" and "w282" without the full file names. For "w306" all four files of that name on the red list of 26.97.0 were run; the one that reads a file of wave 1 is `w306_wave1_spv_currency_vocabulary_http`. For "w282" the red file is `client/src/pages/partner/__tests__/w282_stage_read_honesty.test.tsx`, whose result case by case is already on record in `mspv/evidence/wx/base_red/`.
5. `loggerMigration` carries the count of the wave file in its first failure line ("expected 44 to be less than or equal to 15"); the count must stay 44.

## Files of section 4.3 not run again, because a result case by case is on record

- `mspv/evidence/wx/base_red/`: `mfcrm_gates`, `mfcrm_moneypath`, `wave17_orp031_handover_listing_and_admin_capability`, `wave28_item1_prefix_middleware_ordering`, `w135_partner_copy_and_seats`, `w80_no_internal_process_copy`, `w84_internal_language_fence`, `w282_stage_read_honesty`, `mspv_w1_g5_guidance_seed_tool`.
- `mspv/evidence/ww/build/brief_6/`: `mfcrm_isolation`, `referral_r3_http`, `wave7b_partner_surface_wiring`, `w285_collective_push_disclosure_http`.
- `mspv/evidence/ww/build/brief_5/`: `mfcrm_persona`.

Those records were made on the product files of the base `5a2f0367`, before step 0.
