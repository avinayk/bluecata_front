# Wave 2: the state before the first edit

Release 26.98.0, wave 2 (vehicles). Made by the builder of wave 2 under the lead's ruling B2-1, on 30 November 2026, before any file of the product was changed by wave 2.

## What this folder holds

One result, case by case, for each test file that is red before wave 2, that calls the vehicle close, mounts the vehicle tabs or reads a file wave 2 changes, and for which no result case by case was on record. Two of them are the files the wave file calls green that the record of the last release lists as red (`mspv/preflight/wx/WX_PREFLIGHT_WAVE_2.md`, section 4.1; `mspv/evidence/ww/release/notes/REGRESSION_RED_LIST.md:343`, `:366`). One further file is green and is held here as well: the test of the recorded answers, which guards every wave (`mspv/preflight/wx/WX_PREFLIGHT_BUILD.md`, section 7.3).

After the wave each file is run again alone and compared with its file here, case by case: the same cases, the same failed cases, the same first line of each failure.

## The tree

- Head at the start and at the end of the runs: `6ccedcf8`.
- The product files are those wave 1 left: `git diff --stat fb4ba2db 6ccedcf8 -- client server scripts shared migrations package.json vitest.config.ts` prints nothing, and no file under those folders was modified in the working tree. `fb4ba2db` is the last commit of wave 1 that changed a product file or a test.
- The working tree held changes that are not part of this run and were left as they were: the built files under `dist/` and `server/public/`, and six files not yet committed under `mspv/preflight/wx/floors/allowed/`. None of the test files below reads them (searched, not run).
- `git status` showed the same list before the first run and after the last. The runs wrote no file into the tree.

## How each file was run

Alone, one after the other, each through the shared slot, between 12:06 and 12:12 UTC:

`ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run <file> --reporter=json --outputFile=/tmp/r98_wave_2_before/<name>.json`

The two script tests are outside the folders the ordinary configuration reads. Each was run alone with its own configuration, through the slot:

`bash mspv/tools/slot.sh npx vitest run --config <its configuration> <file> --reporter=json --outputFile=/tmp/r98_wave_2_before/<name>.json`

Each log holds, for every case in the order of the file, `PASSED`, `FAILED` or `SKIPPED`, the full name of the case and, for a failed case, the first line of the failure. The third line of each log holds the totals and the exit code of the run. The raw result files are not kept.

## The results

The last column is the figure of the red list of release 26.97.0 for the same file (`mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt`; for the two script tests `REGRESSION_RED_LIST.md:101-102`). Every file agrees with it.

| Test file | Log | Cases | Passed | Failed | Red list of 26.97.0 |
|---|---|---|---|---|---|
| `server/__tests__/wave46_one_price_one_source.test.ts` | `before_wave46_one_price_one_source.log` | 12 | 10 | 2 | 12 cases, 2 failed |
| `server/__tests__/wave_c_spv_ui_unblock.test.ts` | `before_wave_c_spv_ui_unblock.log` | 54 | 53 | 1 | 54 cases, 1 failed |
| `server/__tests__/w182_itemA_closed_vehicle_refuses_new_capital.test.ts` | `before_w182_itemA_closed_vehicle_refuses_new_capital.log` | 9 | 1 | 8 | 9 cases, 8 failed |
| `server/__tests__/w186_audit_write_end_to_end.test.ts` | `before_w186_audit_write_end_to_end.log` | 11 | 8 | 3 | 11 cases, 3 failed |
| `client/src/components/partner/__tests__/w274b_fee_row_dom.test.tsx` | `before_w274b_fee_row_dom.log` | 9 | 8 | 1 | 9 cases, 1 failed |
| `client/src/components/partner/__tests__/w82_spv_tab_visibility.test.tsx` | `before_w82_spv_tab_visibility.log` | 5 | 2 | 3 | 5 cases, 3 failed |
| `client/src/styles/__tests__/we_group1_colour_contrast.test.tsx` | `before_we_group1_colour_contrast.log` | 14 | 13 | 1 | 14 cases, 1 failed |
| `client/src/pages/partner/__tests__/w115_partner_surfaces.test.ts` | `before_w115_partner_surfaces.log` | 26 | 25 | 1 | 26 cases, 1 failed |
| `server/__tests__/w120_spv_committed_tile.test.ts` | `before_w120_spv_committed_tile.log` | 14 | 13 | 1 | 14 cases, 1 failed |
| `server/__tests__/w276_funding_fee_accrual_http.test.ts` | `before_w276_funding_fee_accrual_http.log` | 18 | 17 | 1 | 18 cases, 1 failed |
| `server/__tests__/w95_audit_chain_reanchor_and_partner_artefacts.test.ts` | `before_w95_audit_chain_reanchor_and_partner_artefacts.log` | 38 | 36 | 2 | 38 cases, 2 failed |
| `server/__tests__/wave4a_rs_restorations.test.ts` | `before_wave4a_rs_restorations.log` | 20 | 18 | 2 | 20 cases, 2 failed |
| `client/src/pages/partner/__tests__/wave196_rendered_failure_surfaces.test.tsx` | `before_wave196_rendered_failure_surfaces.log` | 21 | 19 | 2 | 21 cases, 2 failed |
| `client/src/lib/__tests__/wave55_r6_honest_refusal_sites.test.ts` | `before_wave55_r6_honest_refusal_sites.log` | 24 | 22 | 2 | 24 cases, 2 failed |
| `server/__tests__/mspv_w2_lead_integration.test.ts` | `before_mspv_w2_lead_integration.log` | 8 | 7 | 1 | 8 cases, 1 failed |
| `server/__tests__/r98_w3_recorded_answers.test.ts` | `before_r98_w3_recorded_answers.log` | 2 | 2 | 0 | not on the list; green |
| `scripts/restyle-drop-detector/__tests__/w119_gate_catches_fresh_drops.test.ts` (configuration `scripts/restyle-drop-detector/vitest.restyle.config.ts`) | `before_w119_gate_catches_fresh_drops.log` | 14 | 13 | 1 | 1 of 14 fail |
| `scripts/silent-drop-guard/__tests__/w118_round_detail_panel_shape.test.ts` (configuration `scripts/silent-drop-guard/vitest.guard.config.ts`) | `before_w118_round_detail_panel_shape.log` | 4 | 3 | 1 | 1 of 4 fail |

## Notes for the comparison after the wave

1. `wave46_one_price_one_source`: the two failed cases are W46-P3 and W46-P12. Case W46-P4, which winds a vehicle down in one step with three arguments (`:305`), passes and must still pass. Case W46-P3 makes the same call at `:281`; its first failure line is `Error: SPV_STATUS_TRANSITION_REFUSED` and must stay that line.
2. `w186_audit_write_end_to_end` calls the real close address (`:163`). Eight of its cases pass, and they must still pass; the three failed cases keep their first lines.
3. `w182_itemA_closed_vehicle_refuses_new_capital`: all eight failed cases stop on the same first line, `expected 400 to be 201`, at `:83` of the test file, where the vehicle is created (read from the raw result before it was removed). None of them reaches the close of `:93`. The one case that passes, W182 A4, makes a fund through its own address and closes it through the close address (`:230-246`); it must still pass.
4. `w274b_fee_row_dom` and `w82_spv_tab_visibility` count the tabs of the vehicle page and read 18. Wave 2 adds no tab, so the 18 must stay in each first failure line.
5. `wave196_rendered_failure_surfaces` holds a least number of calls of the failure reader in `SpvDetailTabs.tsx` (`:403`, at least 9). That case passes; wave 2 removes no such call.
6. `mspv_w2_lead_integration` reads three entries of `adminPanelSlots.ts` (`:135-136`) in a case that passes; wave 2 adds one property to a type of that file and edits none of the three.
7. No failed case of these files failed on a time limit.
8. The two script tests ran with their own configurations without trouble. Each fails in the one case the record names: W119-T-F3 and W118-F2-01.

## Files of the wave file's own list not run again, because a result case by case is on record

Section 4.1.1 of the wave file names eighteen test files that are red on the base. By ruling B2-1 the results of wave 1 after its last commit stand as the state before wave 2 for the files they cover:

- `mspv/evidence/wx/wave_1/after/`: `loggerMigration`, `w84_internal_language_fence`, `w135_partner_copy_and_seats`, `w80_no_internal_process_copy`, `w343_border_contrast_waiver9`, `wave36_row9_dead_promise_and_orphan`, `wave7b_partner_surface_wiring`, `w306_wave1_spv_currency_vocabulary_http`, `w282_stage_read_honesty`, `notification_persona_2026_09_19_source_fence`, `w285_collective_push_disclosure_http`, `wave17_orp031_handover_listing_and_admin_capability`, `mfcrm_gates`, `mfcrm_persona`, `mfcrm_isolation`, `referral_r3_http`, `api_w1_a_operations`, `mspv_w1_g5_guidance_seed_tool`.

Other red files that import the vehicle store and call neither a close nor a wind-down stay with the release engineer's comparison against the base (ruling B2-1).
