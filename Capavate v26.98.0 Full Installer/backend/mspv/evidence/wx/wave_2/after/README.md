# Wave 2: the test runs made for each commit

Release 26.98.0, wave 2 (vehicles). Made by the builder of wave 2 on 30 November 2026.

## What this folder holds

One folder for each of the six commits of the wave that change a product file or a test. Each holds the result, case by case, of every test file that was run for that commit, each run alone. The state before the wave is in `../before/` (committed in `3cd4f76a`); the last run of the checks and guards on the finished wave is in `../final/`; the runs of the two new server tests on broken inputs are in `../server_proofs/`.

| Folder | Commit | What it holds |
|---|---|---|
| `commit_1/` | `66dffa46` | 22 logs `c1_*.log`, made after the one line of ruling B2-3 was in place. Three folders below it, described under "Commit 1: three more folders" |
| `commit_2/` | `1e192630` | 8 logs `c2_*.log`, and 4 logs `before_*.log` of the four older test files of the install steps, run on the tree before anything of commit 2 was written |
| `commit_3/` | `1357d0d5` | 24 logs `c3_*.log`, and `b24_r98_listing_request_withdrawn_with_vehicle.log`, the run of the server test after the test-only correction of ruling B2-4 (commit `e99d06fa`): 24 of 24 |
| `commit_4/` | `edd7961b` | 25 logs `c4_*.log` |
| `commit_5/` | `1728f6dd` | 94 logs `c5_*.log`, `compared_with_before.txt` (one line for each of the 94, with its totals and the comparison), and two logs `prew2_*.log`, described under "Commit 5: two files with no result before" |
| `commit_6/` | `72661287` | 7 logs `c6_*.log` |

Added after the review of the finished wave: `acceptance_9/` holds two older tests that the wave file names and that had not been run for any commit, `mspv_w2_12_parity` (98 of 99, the same failed case as on the base) and `r97_board_listing_controls` (18 of 18), with its own README. In `commit_5/compared_with_before.txt` the two lines for `wave162_itemB_transition_legality` and `wave164_itemC_cap_split_and_target` were corrected at the same time: they said that no result before existed, where the two logs `prew2_*.log` in the same folder are that result and are equal case by case.

## The tree

Every run was made in the shared working tree, with the product and test files of the commit in place: for commits 1 to 4 as they were then committed, for commits 5 and 6 directly before the commit, with nothing changed between the last run and the commit. The second line of each log names the head of the branch at the moment of the run. That head is often a commit of documents or evidence made by another member of the build, which is why it differs from the commit of the folder; no such commit changed a product file or a test.

No product file and no test file was edited while a test ran.

## How each file was run

Alone, one after the other, each through the shared slot, in the same form as the runs before the wave:

`ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run <file> --reporter=json --outputFile=<a file under /tmp>`

One file needs its own configuration and was run with it: `server/__tests__/wave11-child-membership.test.ts` (20 of 20, in `commit_5/`). The whole suite was never run.

Each log holds, for every case, `PASSED`, `FAILED` or `SKIPPED`, the full name of the case and, for a failed case, the first line of the failure. The first line names the test file, the second the tree, the third the totals and the exit code of the run.

## How the results were compared

For each file the lines that begin with `PASSED`, `FAILED` or `SKIPPED` were compared with those of its state before: the same cases, the same result for each, and for a failed case the same first line of the failure. One thing is left out of the comparison of the failure line: an identifier of a vehicle made new on each run (`spv_` and sixteen characters), which one failed case of `w186_audit_write_end_to_end` prints.

The state before of a file is the first of these that exists: a run made for this commit before its first edit (`commit_1/before_b2_2/`, `commit_2/before_*.log`, `commit_5/prew2_*.log`); `../before/before_<name>.log`; wave 1's last run of the file (`../../wave_1/final/` or `../../wave_1/after/`, which ruling B2-1 lets stand as the state before); a run on a scratch copy with the server files of this wave as they were before it (`commit_1/options/head_*.log`); the run of the same file for an earlier commit of this wave.

Where the last column reads "no result before; passes in full", the file was not run before the wave because nothing named it as red, and it passes in every case after.

## The results in short

| Commit | Test files run | Pass in every case | Red | Of the red files |
|---|---|---|---|---|
| 1 | 22 | 14 | 8 | each equal, case by case, to its state before |
| 2 | 8 | 6 | 2 | each equal, case by case, to its state before |
| 3 | 24 | 13 | 11 | each equal, case by case, to its state before |
| 4 | 25 | 14 | 11 | each equal, case by case, to its state before |
| 5 | 94 | 73 | 21 | each equal, case by case, to its state before |
| 6 | 7 | 7 | 0 | |

No test file has a case that passed before the wave and fails after it. The tests this wave adds pass in every case: `r98_listing_request_withdrawn_with_vehicle` 24 of 24, `r98_data_op_listing_requests` 16 of 16, `r98_close_wind_down_message` 6 of 6, `r98_transfer_wound_down` 7 of 7, `r98_wound_down_money_note` 9 of 9, `r98_older_page_money_note` 4 of 4.

## Commit 1: three more folders

`commit_1/first_run/` holds the first run of the commit's test files, made before the one line of ruling B2-3 existed, and `order_of_runs.txt`, the order of the runs with their totals. Two files that pass in every case before the wave did not: `ss96_wind_down_one_step_strict` passed 1 of 6 and `mspv_w3_phase0_contracts` 24 of 25. The builder stopped and reported. The cause: the close now asks the listing table's own check to run, and when that check ran inside a transaction that was then taken back, it remembered the table as present although the table had gone with the transaction. This shows only on a test database that starts without the table; an installed database has the table from its migration. The first three lines for `r98_listing_request_withdrawn_with_vehicle` in `order_of_runs.txt` are runs made while the new test and the code were still being written; only the last of them is kept as a log.

`commit_1/options/` holds what was tried on scratch copies, never in the shared tree, to settle the finding:

- `head_*.log` (9): the files concerned, run with the server files of this wave read from copies as they were before the wave. They show the state before: `ss96_wind_down_one_step_strict` 6 of 6, `mspv_w3_phase0_contracts` 25 of 25, `w237_create_spv_money_validation` 29 of 38, and the other six in full.
- `optA_input.diff` and `optA_*.log` (3): the check called at the start of the two store functions. All three files pass. Not chosen.
- `optB_input.diff` and `optB_*.log` (3): one line in `server/lib/cp2775Schema.ts`, so that the check does not remember a table it made inside a transaction. All three files pass. Chosen by ruling B2-3 and part of commit 1.

`commit_1/before_b2_2/` holds the two older tests that pin the signature line of `updateSpv` (ruling B2-2), run before the first edit of the wave: `wave191_round_and_vehicle_currency` 5 of 7 and `wave193_spv_totals_and_patch_refusal` 9 of 14. After the commit each has the same failed cases (`commit_1/c1_wave191_*.log`, `c1_wave193_*.log`).

## Commit 5: two files with no result before

Two server files are red in `commit_5/` and had no result before the wave on record: `wave162_itemB_transition_legality` (10 of 24 pass) and `wave164_itemC_cap_split_and_target` (4 of 17 pass, 5 skipped). Each was run once more on a scratch copy with the six server files of this wave read as they were at `3cd4f76a`, before the wave: `prew2_*.log`. The results are equal case by case, with the same first failure lines. `mspv/packaging/docs/REGRESSION_CLASSIFICATION.md:461` and `:463` record the same counts on the base.

## The results, file by file

### Commit 1 of 6, `66dffa46` (server: a waiting listing request is withdrawn with its vehicle)

Folder `commit_1/`.

| Test file | Passed | Failed | Against the state before |
|---|---|---|---|
| `server/__tests__/cp2775_w1_exposure_and_truth.test.ts` | 37 of 37 | 0 | equal case by case to `after/commit_1/options/head_cp2775_w1_exposure_and_truth.log` |
| `server/__tests__/cp2775_w3_loops_close.test.ts` | 22 of 22 | 0 | equal case by case to `../wave_1/final/final_cp2775_w3_loops_close.log` |
| `server/__tests__/cp2775_w4_consistency.test.ts` | 7 of 7 | 0 | equal case by case to `after/commit_1/options/head_cp2775_w4_consistency.log` |
| `server/__tests__/cp2775_w4_governance.test.ts` | 13 of 13 | 0 | equal case by case to `after/commit_1/options/head_cp2775_w4_governance.log` |
| `server/__tests__/loggerMigration.test.ts` | 3 of 5 | 2 | equal case by case to `../wave_1/final/final_loggerMigration.log` |
| `server/__tests__/mspv_w3_07_completion.test.ts` | 3 of 3 | 0 | no result before; passes in full |
| `server/__tests__/mspv_w3_07_documents.test.ts` | 5 of 5 | 0 | no result before; passes in full |
| `server/__tests__/mspv_w3_07_routes.test.ts` | 7 of 7 | 0 | no result before; passes in full |
| `server/__tests__/mspv_w3_phase0_contracts.test.ts` | 25 of 25 | 0 | equal case by case to `after/commit_1/options/head_mspv_w3_phase0_contracts.log` |
| `server/__tests__/r97_spv_listing_rule.test.ts` | 7 of 7 | 0 | equal case by case to `after/commit_1/options/head_r97_spv_listing_rule.log` |
| `server/__tests__/r98_listing_request_withdrawn_with_vehicle.test.ts` | 24 of 24 | 0 | no result before; passes in full |
| `server/__tests__/r98_w3_recorded_answers.test.ts` | 2 of 2 | 0 | equal case by case to `before/before_r98_w3_recorded_answers.log` |
| `server/__tests__/spvLpVisibility.test.ts` | 10 of 10 | 0 | equal case by case to `after/commit_1/options/head_spvLpVisibility.log` |
| `server/__tests__/ss96_wind_down_one_step_strict.test.ts` | 6 of 6 | 0 | equal case by case to `after/commit_1/options/head_ss96_wind_down_one_step_strict.log` |
| `server/__tests__/w181_audit_log_read_and_bridge_chain_display.test.ts` | 29 of 29 | 0 | no result before; passes in full |
| `server/__tests__/w182_itemA_closed_vehicle_refuses_new_capital.test.ts` | 1 of 9 | 8 | equal case by case to `before/before_w182_itemA_closed_vehicle_refuses_new_capital.log` |
| `server/__tests__/w186_audit_write_end_to_end.test.ts` | 8 of 11 | 3 | equal case by case to `before/before_w186_audit_write_end_to_end.log` |
| `server/__tests__/w237_create_spv_money_validation.test.ts` | 29 of 38 | 9 | equal case by case to `after/commit_1/options/head_w237_create_spv_money_validation.log` |
| `server/__tests__/wave191_round_and_vehicle_currency.test.ts` | 5 of 7 | 2 | equal case by case to `after/commit_1/before_b2_2/pre_wave191_round_and_vehicle_currency.log` |
| `server/__tests__/wave193_spv_totals_and_patch_refusal.test.ts` | 9 of 14 | 5 | equal case by case to `after/commit_1/before_b2_2/pre_wave193_spv_totals_and_patch_refusal.log` |
| `server/__tests__/wave46_one_price_one_source.test.ts` | 10 of 12 | 2 | equal case by case to `before/before_wave46_one_price_one_source.log` |
| `server/__tests__/wave7b_partner_surface_wiring.test.ts` | 20 of 28, 5 skipped | 3 | equal case by case to `../wave_1/after/after_wave7b_partner_surface_wiring.log` |

### Commit 2 of 6, `1e192630` (the install step)

Folder `commit_2/`.

| Test file | Passed | Failed | Against the state before |
|---|---|---|---|
| `server/__tests__/loggerMigration.test.ts` | 3 of 5 | 2 | equal case by case to `../wave_1/final/final_loggerMigration.log` |
| `server/__tests__/pl_lead_data_op_alignment.test.ts` | 3 of 3 | 0 | equal case by case to `after/commit_2/before_pl_lead_data_op_alignment.log` |
| `server/__tests__/pn_a_data_op.test.ts` | 6 of 6 | 0 | no result before; passes in full |
| `server/__tests__/pn_lead_wiring.test.ts` | 6 of 6 | 0 | equal case by case to `after/commit_2/before_pn_lead_wiring.log` |
| `server/__tests__/pp2669_b11_pricing_readiness.test.ts` | 13 of 13 | 0 | equal case by case to `after/commit_2/before_pp2669_b11_pricing_readiness.log` |
| `server/__tests__/pp2669_b3c_exemption_grant_sync.test.ts` | 8 of 8 | 0 | equal case by case to `after/commit_2/before_pp2669_b3c_exemption_grant_sync.log` |
| `server/__tests__/r98_data_op_listing_requests.test.ts` | 16 of 16 | 0 | no result before; passes in full |
| `server/__tests__/wave7b_partner_surface_wiring.test.ts` | 20 of 28, 5 skipped | 3 | equal case by case to `../wave_1/after/after_wave7b_partner_surface_wiring.log` |

### Commit 3 of 6, `1357d0d5` (the messages after a close and a one-step wind-down)

Folder `commit_3/`.

| Test file | Passed | Failed | Against the state before |
|---|---|---|---|
| `client/src/components/partner/__tests__/mspv_w2_g1_detail_mounts.test.tsx` | 5 of 5 | 0 | no result before; passes in full |
| `server/__tests__/r97_guidance_rows.test.ts` | 11 of 11 | 0 | equal case by case to `../wave_1/final/final_r97_guidance_rows.log` |
| `server/__tests__/r97_guidance_rows_consumed.test.ts` | 20 of 20 | 0 | equal case by case to `../wave_1/final/final_r97_guidance_rows_consumed.log` |
| `client/src/components/partner/__tests__/r98_close_wind_down_message.test.tsx` | 6 of 6 | 0 | no result before; passes in full |
| `server/__tests__/r98_guidance_rows.test.ts` | 6 of 6 | 0 | equal case by case to `../wave_1/final/final_r98_guidance_rows.log` |
| `server/__tests__/r98_guidance_rows_consumed.test.ts` | 9 of 11, 2 skipped | 0 | equal case by case to `../wave_1/final/final_r98_guidance_rows_consumed.log` |
| `client/src/lib/__tests__/r98_partner_text.test.tsx` | 16 of 16 | 0 | equal case by case to `../wave_1/final/final_r98_partner_text.log` |
| `client/src/components/partner/__tests__/ss96_subscription_withdraw.test.tsx` | 32 of 32 | 0 | equal case by case to `../wave_1/final/final_ss96_subscription_withdraw.log` |
| `client/src/components/partner/__tests__/ux_w5_c_vehicle_console.test.tsx` | 34 of 34 | 0 | no result before; passes in full |
| `client/src/lib/__tests__/w104_hooks_are_unconditional.test.ts` | 4 of 4 | 0 | equal case by case to `../wave_1/final/final_w104_hooks_are_unconditional.log` |
| `client/src/lib/__tests__/w106_partner_facing_copy.test.ts` | 13 of 13 | 0 | no result before; passes in full |
| `client/src/pages/partner/__tests__/w115_partner_surfaces.test.ts` | 25 of 26 | 1 | equal case by case to `before/before_w115_partner_surfaces.log` |
| `client/src/pages/partner/__tests__/w135_partner_copy_and_seats.test.ts` | 23 of 26 | 3 | equal case by case to `../wave_1/final/final_w135_partner_copy_and_seats.log` |
| `server/__tests__/w182_itemA_closed_vehicle_refuses_new_capital.test.ts` | 1 of 9 | 8 | equal case by case to `before/before_w182_itemA_closed_vehicle_refuses_new_capital.log` |
| `client/src/lib/__tests__/w197_no_internal_detail_rendered.test.tsx` | 37 of 37 | 0 | no result before; passes in full |
| `client/src/styles/__tests__/w343_border_contrast_waiver9.test.ts` | 8 of 9 | 1 | equal case by case to `../wave_1/final/final_w343_border_contrast_waiver9.log` |
| `client/src/components/partner/__tests__/w82_spv_tab_visibility.test.tsx` | 2 of 5 | 3 | equal case by case to `before/before_w82_spv_tab_visibility.log` |
| `client/src/lib/__tests__/w84_internal_language_fence.test.ts` | 37 of 40 | 3 | equal case by case to `../wave_1/final/final_w84_internal_language_fence.log` |
| `client/src/pages/partner/__tests__/wave196_rendered_failure_surfaces.test.tsx` | 19 of 21 | 2 | equal case by case to `before/before_wave196_rendered_failure_surfaces.log` |
| `server/__tests__/wave36_row9_dead_promise_and_orphan.test.ts` | 11 of 15 | 4 | equal case by case to `../wave_1/after/after_wave36_row9_dead_promise_and_orphan.log` |
| `client/src/lib/__tests__/wave55_r6_honest_refusal_sites.test.ts` | 22 of 24 | 2 | equal case by case to `before/before_wave55_r6_honest_refusal_sites.log` |
| `server/__tests__/wave8_orphan_restoration.test.ts` | 25 of 25 | 0 | no result before; passes in full |
| `server/__tests__/wave_c_spv_ui_unblock.test.ts` | 53 of 54 | 1 | equal case by case to `before/before_wave_c_spv_ui_unblock.log` |
| `client/src/styles/__tests__/we_group1_colour_contrast.test.tsx` | 13 of 14 | 1 | equal case by case to `before/before_we_group1_colour_contrast.log` |

### Commit 4 of 6, `edd7961b` (the Transfers tab)

Folder `commit_4/`.

| Test file | Passed | Failed | Against the state before |
|---|---|---|---|
| `client/src/components/partner/__tests__/mspv_w2_g1_detail_mounts.test.tsx` | 5 of 5 | 0 | equal case by case to `after/commit_3/c3_mspv_w2_g1_detail_mounts.log` |
| `server/__tests__/r97_guidance_rows.test.ts` | 11 of 11 | 0 | equal case by case to `../wave_1/final/final_r97_guidance_rows.log` |
| `server/__tests__/r97_guidance_rows_consumed.test.ts` | 20 of 20 | 0 | equal case by case to `../wave_1/final/final_r97_guidance_rows_consumed.log` |
| `client/src/components/partner/__tests__/r98_close_wind_down_message.test.tsx` | 6 of 6 | 0 | equal case by case to `after/commit_3/c3_r98_close_wind_down_message.log` |
| `server/__tests__/r98_guidance_rows.test.ts` | 6 of 6 | 0 | equal case by case to `../wave_1/final/final_r98_guidance_rows.log` |
| `server/__tests__/r98_guidance_rows_consumed.test.ts` | 9 of 11, 2 skipped | 0 | equal case by case to `../wave_1/final/final_r98_guidance_rows_consumed.log` |
| `client/src/lib/__tests__/r98_partner_text.test.tsx` | 16 of 16 | 0 | equal case by case to `../wave_1/final/final_r98_partner_text.log` |
| `client/src/components/partner/__tests__/r98_transfer_wound_down.test.tsx` | 7 of 7 | 0 | no result before; passes in full |
| `client/src/components/partner/__tests__/ss96_subscription_withdraw.test.tsx` | 32 of 32 | 0 | equal case by case to `../wave_1/final/final_ss96_subscription_withdraw.log` |
| `client/src/components/partner/__tests__/ux_w5_c_vehicle_console.test.tsx` | 34 of 34 | 0 | equal case by case to `after/commit_3/c3_ux_w5_c_vehicle_console.log` |
| `client/src/lib/__tests__/w104_hooks_are_unconditional.test.ts` | 4 of 4 | 0 | equal case by case to `../wave_1/final/final_w104_hooks_are_unconditional.log` |
| `client/src/lib/__tests__/w106_partner_facing_copy.test.ts` | 13 of 13 | 0 | equal case by case to `after/commit_3/c3_w106_partner_facing_copy.log` |
| `client/src/pages/partner/__tests__/w115_partner_surfaces.test.ts` | 25 of 26 | 1 | equal case by case to `before/before_w115_partner_surfaces.log` |
| `client/src/pages/partner/__tests__/w135_partner_copy_and_seats.test.ts` | 23 of 26 | 3 | equal case by case to `../wave_1/final/final_w135_partner_copy_and_seats.log` |
| `server/__tests__/w182_itemA_closed_vehicle_refuses_new_capital.test.ts` | 1 of 9 | 8 | equal case by case to `before/before_w182_itemA_closed_vehicle_refuses_new_capital.log` |
| `client/src/lib/__tests__/w197_no_internal_detail_rendered.test.tsx` | 37 of 37 | 0 | equal case by case to `after/commit_3/c3_w197_no_internal_detail_rendered.log` |
| `client/src/styles/__tests__/w343_border_contrast_waiver9.test.ts` | 8 of 9 | 1 | equal case by case to `../wave_1/final/final_w343_border_contrast_waiver9.log` |
| `client/src/components/partner/__tests__/w82_spv_tab_visibility.test.tsx` | 2 of 5 | 3 | equal case by case to `before/before_w82_spv_tab_visibility.log` |
| `client/src/lib/__tests__/w84_internal_language_fence.test.ts` | 37 of 40 | 3 | equal case by case to `../wave_1/final/final_w84_internal_language_fence.log` |
| `client/src/pages/partner/__tests__/wave196_rendered_failure_surfaces.test.tsx` | 19 of 21 | 2 | equal case by case to `before/before_wave196_rendered_failure_surfaces.log` |
| `server/__tests__/wave36_row9_dead_promise_and_orphan.test.ts` | 11 of 15 | 4 | equal case by case to `../wave_1/after/after_wave36_row9_dead_promise_and_orphan.log` |
| `client/src/lib/__tests__/wave55_r6_honest_refusal_sites.test.ts` | 22 of 24 | 2 | equal case by case to `before/before_wave55_r6_honest_refusal_sites.log` |
| `server/__tests__/wave8_orphan_restoration.test.ts` | 25 of 25 | 0 | equal case by case to `after/commit_3/c3_wave8_orphan_restoration.log` |
| `server/__tests__/wave_c_spv_ui_unblock.test.ts` | 53 of 54 | 1 | equal case by case to `before/before_wave_c_spv_ui_unblock.log` |
| `client/src/styles/__tests__/we_group1_colour_contrast.test.tsx` | 13 of 14 | 1 | equal case by case to `before/before_we_group1_colour_contrast.log` |

### Commit 5 of 6, `1728f6dd` (the note where money is recorded)

Folder `commit_5/`.

| Test file | Passed | Failed | Against the state before |
|---|---|---|---|
| `client/src/components/partner/managed/__tests__/AdministrationTabShell.test.tsx` | 13 of 13 | 0 | no result before; passes in full |
| `./client/src/pages/partner/__tests__/cp2775_w3_client.test.tsx` | 4 of 4 | 0 | equal case by case to `../wave_1/final/final_cp2775_w3_client.log` |
| `./client/src/pages/partner/__tests__/ld2776_w1_client.test.tsx` | 18 of 18 | 0 | no result before; passes in full |
| `client/src/components/partner/__tests__/mspv_w2_g1_detail_mounts.test.tsx` | 5 of 5 | 0 | equal case by case to `after/commit_4/c4_mspv_w2_g1_detail_mounts.log` |
| `server/__tests__/mspv_w2_lead_integration.test.ts` | 7 of 8 | 1 | equal case by case to `before/before_mspv_w2_lead_integration.log` |
| `client/src/components/partner/managed/__tests__/mspv_w3_02_controls.test.tsx` | 5 of 5 | 0 | no result before; passes in full |
| `client/src/components/partner/managed/__tests__/mspv_w3_02_legacy_mounts.test.tsx` | 4 of 4 | 0 | no result before; passes in full |
| `client/src/components/partner/managed/__tests__/mspv_w3_07_panel.test.tsx` | 8 of 8 | 0 | no result before; passes in full |
| `server/__tests__/mspv_w3_lead_integration.test.ts` | 7 of 7 | 0 | no result before; passes in full |
| `./client/src/components/partner/__tests__/mspv_w3_look_through_control_dom.test.tsx` | 5 of 5 | 0 | no result before; passes in full |
| `client/src/components/partner/__tests__/nb_c_spv_status_attestation_qualifier.test.tsx` | 20 of 20 | 0 | no result before; passes in full |
| `server/__tests__/r97_guidance_rows.test.ts` | 11 of 11 | 0 | equal case by case to `../wave_1/final/final_r97_guidance_rows.log` |
| `server/__tests__/r97_guidance_rows_consumed.test.ts` | 20 of 20 | 0 | equal case by case to `../wave_1/final/final_r97_guidance_rows_consumed.log` |
| `./client/src/pages/partner/__tests__/r97_vehicle_list_listing_controls.test.tsx` | 18 of 18 | 0 | no result before; passes in full |
| `client/src/components/partner/__tests__/r98_close_wind_down_message.test.tsx` | 6 of 6 | 0 | equal case by case to `after/commit_4/c4_r98_close_wind_down_message.log` |
| `server/__tests__/r98_guidance_rows.test.ts` | 6 of 6 | 0 | equal case by case to `../wave_1/final/final_r98_guidance_rows.log` |
| `server/__tests__/r98_guidance_rows_consumed.test.ts` | 9 of 11, 2 skipped | 0 | equal case by case to `../wave_1/final/final_r98_guidance_rows_consumed.log` |
| `client/src/pages/partner/__tests__/r98_older_page_money_note.test.tsx` | 4 of 4 | 0 | no result before; passes in full |
| `client/src/lib/__tests__/r98_partner_text.test.tsx` | 16 of 16 | 0 | equal case by case to `../wave_1/final/final_r98_partner_text.log` |
| `client/src/components/partner/__tests__/r98_transfer_wound_down.test.tsx` | 7 of 7 | 0 | equal case by case to `after/commit_4/c4_r98_transfer_wound_down.log` |
| `client/src/components/partner/__tests__/r98_wound_down_money_note.test.tsx` | 9 of 9 | 0 | no result before; passes in full |
| `./client/src/components/partner/__tests__/rem_w6c_spv_tab_copy.test.tsx` | 43 of 43 | 0 | no result before; passes in full |
| `./client/src/components/partner/__tests__/residuals_item2_signing_summary.test.tsx` | 6 of 6 | 0 | no result before; passes in full |
| `./client/src/pages/partner/__tests__/residuals_item3_target_raise_currency.test.tsx` | 4 of 4 | 0 | no result before; passes in full |
| `./client/src/components/partner/__tests__/spvw2777_w3_config_tab.test.tsx` | 18 of 18 | 0 | no result before; passes in full |
| `client/src/components/partner/__tests__/ss96_subscription_withdraw.test.tsx` | 32 of 32 | 0 | equal case by case to `../wave_1/final/final_ss96_subscription_withdraw.log` |
| `./client/src/pages/partner/__tests__/ss96_wound_down_filter.test.tsx` | 15 of 15 | 0 | no result before; passes in full |
| `client/src/components/partner/__tests__/ux_w5_c_vehicle_console.test.tsx` | 34 of 34 | 0 | equal case by case to `after/commit_4/c4_ux_w5_c_vehicle_console.log` |
| `./client/src/lib/__tests__/w0_g2_engine_guidance.test.tsx` | 20 of 20 | 0 | no result before; passes in full |
| `./client/src/components/partner/__tests__/w0_g4_esign_attestation_dom.test.tsx` | 5 of 5 | 0 | no result before; passes in full |
| `./client/src/components/partner/__tests__/w0_g4_gp_confirmation_mounted.test.tsx` | 2 of 2 | 0 | no result before; passes in full |
| `client/src/lib/__tests__/w104_hooks_are_unconditional.test.ts` | 4 of 4 | 0 | equal case by case to `../wave_1/final/final_w104_hooks_are_unconditional.log` |
| `client/src/lib/__tests__/w106_partner_facing_copy.test.ts` | 13 of 13 | 0 | equal case by case to `after/commit_4/c4_w106_partner_facing_copy.log` |
| `client/src/pages/partner/__tests__/w115_partner_surfaces.test.ts` | 25 of 26 | 1 | equal case by case to `before/before_w115_partner_surfaces.log` |
| `./server/__tests__/w120_spv_committed_tile.test.ts` | 13 of 14 | 1 | equal case by case to `before/before_w120_spv_committed_tile.log` |
| `./client/src/pages/partner/__tests__/w126_partner_client_facing_surface.test.ts` | 24 of 24 | 0 | no result before; passes in full |
| `./client/src/pages/partner/__tests__/w126_referred_items.test.ts` | 12 of 12 | 0 | no result before; passes in full |
| `./client/src/components/partner/__tests__/w127_esignature_panel_survives_read_failure.test.tsx` | 4 of 4 | 0 | no result before; passes in full |
| `./client/src/components/partner/__tests__/w127_fee_panel_empty_input.test.tsx` | 5 of 5 | 0 | no result before; passes in full |
| `./client/src/components/partner/__tests__/w127_register_labels_and_currency.test.tsx` | 8 of 8 | 0 | no result before; passes in full |
| `client/src/pages/partner/__tests__/w128_finding3_finding4.test.ts` | 23 of 23 | 0 | no result before; passes in full |
| `client/src/pages/partner/__tests__/w128_partner_cents_fields.test.ts` | 31 of 31 | 0 | no result before; passes in full |
| `client/src/pages/partner/__tests__/w135_money_units_and_bounds.test.ts` | 41 of 41 | 0 | no result before; passes in full |
| `client/src/pages/partner/__tests__/w135_partner_copy_and_seats.test.ts` | 23 of 26 | 3 | equal case by case to `../wave_1/final/final_w135_partner_copy_and_seats.log` |
| `./client/src/components/partner/__tests__/w148_esign_incident_reference_render.test.tsx` | 5 of 5 | 0 | no result before; passes in full |
| `client/src/pages/partner/__tests__/w151_cap_warning_ui.test.tsx` | 9 of 9 | 0 | no result before; passes in full |
| `client/src/pages/partner/__tests__/w176_commit_units_and_target_warning_ui.test.tsx` | 9 of 9 | 0 | no result before; passes in full |
| `./server/__tests__/w179_itemA_client_spv_attribution.test.ts` | 7 of 7 | 0 | no result before; passes in full |
| `client/src/pages/partner/__tests__/w182_itemAB_closed_notice_and_funds_column_dom.test.tsx` | 6 of 6 | 0 | no result before; passes in full |
| `server/__tests__/w182_itemA_closed_vehicle_refuses_new_capital.test.ts` | 1 of 9 | 8 | equal case by case to `before/before_w182_itemA_closed_vehicle_refuses_new_capital.log` |
| `./server/__tests__/w197_item_c_target_and_currency.test.ts` | 21 of 21 | 0 | no result before; passes in full |
| `client/src/lib/__tests__/w197_no_internal_detail_rendered.test.tsx` | 37 of 37 | 0 | equal case by case to `after/commit_4/c4_w197_no_internal_detail_rendered.log` |
| `client/src/components/partner/__tests__/w216_amount_line_agrees.test.tsx` | 7 of 7 | 0 | no result before; passes in full |
| `./client/src/components/partner/__tests__/w216_esign_rendered_bytes_are_signed_bytes.test.tsx` | 8 of 8 | 0 | no result before; passes in full |
| `./client/src/components/__tests__/w220_class_a_copy.test.tsx` | 50 of 50 | 0 | no result before; passes in full |
| `client/src/lib/__tests__/w226_attestation_rendered.test.tsx` | 8 of 8 | 0 | no result before; passes in full |
| `server/__tests__/w226_attestation_stored_bytes.test.ts` | 5 of 5 | 0 | no result before; passes in full |
| `client/src/components/partner/__tests__/w274b_fee_row_dom.test.tsx` | 8 of 9 | 1 | equal case by case to `before/before_w274b_fee_row_dom.log` |
| `client/src/components/partner/__tests__/w274b_legal_panel_markdown_dom.test.tsx` | 29 of 29 | 0 | no result before; passes in full |
| `server/__tests__/w275_confirm_funds_zero_fabrication_http.test.ts` | 12 of 12 | 0 | no result before; passes in full |
| `./server/__tests__/w276_funding_fee_accrual_http.test.ts` | 17 of 18 | 1 | equal case by case to `before/before_w276_funding_fee_accrual_http.log` |
| `./client/src/components/partner/__tests__/w306_blocking_obligation_notice_dom.test.tsx` | 7 of 7 | 0 | no result before; passes in full |
| `./client/src/components/partner/__tests__/w342_w296_amount_refusal_render.test.tsx` | 7 of 7 | 0 | no result before; passes in full |
| `client/src/styles/__tests__/w343_border_contrast_waiver9.test.ts` | 8 of 9 | 1 | equal case by case to `../wave_1/final/final_w343_border_contrast_waiver9.log` |
| `./client/src/pages/founder/__tests__/w80_investor_grade_copy_and_honest_controls.test.tsx` | 89 of 95 | 6 | equal case by case to `../wave_1/final/final_w80_investor_grade_copy_and_honest_controls.log` |
| `client/src/components/partner/__tests__/w82_spv_tab_visibility.test.tsx` | 2 of 5 | 3 | equal case by case to `before/before_w82_spv_tab_visibility.log` |
| `client/src/pages/partner/__tests__/w83_partner_controls.test.ts` | 10 of 10 | 0 | no result before; passes in full |
| `client/src/lib/__tests__/w84_internal_language_fence.test.ts` | 37 of 40 | 3 | equal case by case to `../wave_1/final/final_w84_internal_language_fence.log` |
| `server/__tests__/w95_audit_chain_reanchor_and_partner_artefacts.test.ts` | 36 of 38 | 2 | equal case by case to `before/before_w95_audit_chain_reanchor_and_partner_artefacts.log` |
| `scripts/silent-drop-guard/__tests__/wave11-child-membership.test.ts` | 20 of 20 | 0 | no result before; passes in full |
| `./server/__tests__/wave15_migration_0171.test.ts` | 20 of 20 | 0 | no result before; passes in full |
| `server/__tests__/wave162_itemB_transition_legality.test.ts` | 10 of 24 | 14 | equal case by case to `after/commit_5/prew2_wave162_itemB_transition_legality.log` |
| `server/__tests__/wave164_itemC_cap_split_and_target.test.ts` | 4 of 17, 5 skipped | 8 | equal case by case to `after/commit_5/prew2_wave164_itemC_cap_split_and_target.log` |
| `client/src/pages/partner/__tests__/wave164_itemC_cap_split_dom.test.tsx` | 12 of 12 | 0 | no result before; passes in full |
| `client/src/__tests__/wave165_target_cap_wording_fence.test.ts` | 24 of 25 | 1 | equal case by case to `../wave_1/final/final_wave165_target_cap_wording_fence.log` |
| `client/src/lib/__tests__/wave170_partner_action_refusal_text.test.ts` | 14 of 14 | 0 | no result before; passes in full |
| `client/src/pages/partner/__tests__/wave170_raw_error_dom.test.tsx` | 8 of 8 | 0 | no result before; passes in full |
| `server/__tests__/wave170_unmapped_refusal_reference.test.ts` | 11 of 11 | 0 | no result before; passes in full |
| `./client/src/components/partner/__tests__/wave189_itemC_unattested_draft_label_dom.test.tsx` | 9 of 9 | 0 | no result before; passes in full |
| `client/src/pages/partner/__tests__/wave196_rendered_failure_surfaces.test.tsx` | 19 of 21 | 2 | equal case by case to `before/before_wave196_rendered_failure_surfaces.log` |
| `./client/src/pages/partner/__tests__/wave20_partner_surface.test.tsx` | 29 of 29 | 0 | no result before; passes in full |
| `server/__tests__/wave2b_blocker1_legacy_distribution_closed.test.ts` | 8 of 8 | 0 | no result before; passes in full |
| `./server/__tests__/wave32_spv34_honest_503.test.ts` | 7 of 7 | 0 | no result before; passes in full |
| `server/__tests__/wave36_row9_dead_promise_and_orphan.test.ts` | 11 of 15 | 4 | equal case by case to `../wave_1/after/after_wave36_row9_dead_promise_and_orphan.log` |
| `./server/__tests__/wave4a_c1_jurisdiction_write_paths.test.ts` | 29 of 29 | 0 | no result before; passes in full |
| `./server/__tests__/wave4a_rs_restorations.test.ts` | 18 of 20 | 2 | equal case by case to `before/before_wave4a_rs_restorations.log` |
| `client/src/lib/__tests__/wave55_r6_honest_refusal_sites.test.ts` | 22 of 24 | 2 | equal case by case to `before/before_wave55_r6_honest_refusal_sites.log` |
| `server/__tests__/wave8_orphan_restoration.test.ts` | 25 of 25 | 0 | equal case by case to `after/commit_4/c4_wave8_orphan_restoration.log` |
| `./server/__tests__/waveW10_en5_percent_parser_retirement.test.ts` | 16 of 16 | 0 | no result before; passes in full |
| `./server/__tests__/waveW11_en9_esignature.test.ts` | 47 of 47 | 0 | no result before; passes in full |
| `server/__tests__/wave_c_spv_ui_unblock.test.ts` | 53 of 54 | 1 | equal case by case to `before/before_wave_c_spv_ui_unblock.log` |
| `client/src/styles/__tests__/we_group1_colour_contrast.test.tsx` | 13 of 14 | 1 | equal case by case to `before/before_we_group1_colour_contrast.log` |
| `./client/src/pages/partner/__tests__/wfix2c_spvbug3_click.test.ts` | 8 of 8 | 0 | no result before; passes in full |
| `./client/src/pages/partner/__tests__/wfix2d_spv_optional.test.ts` | 8 of 8 | 0 | no result before; passes in full |

### Commit 6 of 6, `72661287` (the test that every stored line is read)

Folder `commit_6/`.

| Test file | Passed | Failed | Against the state before |
|---|---|---|---|
| `server/__tests__/r97_guidance_rows.test.ts` | 11 of 11 | 0 | equal case by case to `../wave_1/final/final_r97_guidance_rows.log` |
| `server/__tests__/r97_guidance_rows_consumed.test.ts` | 20 of 20 | 0 | equal case by case to `../wave_1/final/final_r97_guidance_rows_consumed.log` |
| `server/__tests__/r98_guidance_phrase_check.test.ts` | 13 of 13 | 0 | no result before; passes in full |
| `server/__tests__/r98_guidance_rows.test.ts` | 6 of 6 | 0 | equal case by case to `../wave_1/final/final_r98_guidance_rows.log` |
| `server/__tests__/r98_guidance_rows_consumed.test.ts` | 11 of 13, 2 skipped | 0 | two cases more than `../wave_1/final/final_r98_guidance_rows_consumed.log` (11 cases, 9 passed, 2 skipped): the two reader rows this commit adds, `SpvDetailTabs.tsx` and `WoundDownMoneyNote.tsx`, both pass; the other eleven the same |
| `server/__tests__/r98_guidance_upgrade.test.ts` | 3 of 3 | 0 | no result before; passes in full |
| `client/src/lib/__tests__/r98_partner_text.test.tsx` | 16 of 16 | 0 | equal case by case to `../wave_1/final/final_r98_partner_text.log` |

## What this does not prove

- Each file was run alone. Nothing here says how the files behave when run together.
- The comparison holds the first line of each failure, not the whole failure text.
- A file with no result before the wave and a full pass after is not shown to have passed before; nothing named it as red.
- No picture of a screen is in this folder, and nothing here was run on a server or on a database other than the tests' own.
