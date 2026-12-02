# Release stage, the engineer's records (26.98.0)

Made on 1 December 2026 by the release engineer, on the checkout at ba81bab7 (product head f2fa01ce, dist/index.cjs built from it, sha256 1c0dea62dd539517e5f9040d4f00140c66e9eb4e11088c1508738c447a2e4daf, built again before the rehearsals and equal to the wave 6 build). Nothing here was sent to any outside address. Scratch folders were under /tmp and are removed.

## a. Upgrade rehearsals (section 7.6, both shapes)

upgrade_rehearsal_console.txt: the whole upgrade rehearsal through the slot, `bash mspv/tools/upgrade_rehearsal.sh . /tmp/rl_upg`. Last line UPGRADE_REHEARSAL_OK, exit 0, 2393 PASS lines, 0 FAIL lines. It includes the shape of a 26.97.0 host (325 to 326, applied exactly 1) and the shape of a 26.96.0 host (324 to 326, applied exactly 2), each with a production boot. Free disk at the start: 942 MB (df_upgrade_start.txt). After the run, with the scratch folder still in place, 589 MB were free; the scratch folder was then removed.

## b. The way back (section 7.6, section 7.10 rows 6 and 7; ruling L-81)

New tool, commit e31befc7: mspv/tools/wx/wx_rollback_rehearsal.sh, a copy of the ww one that reads the route from the sealed installer it is given, and that moves the upgraded file set aside before the restored backup is used (the main file and each side file that exists, hashed after the move and again at the end; the database path the old build was started with is recorded). No run goes old, new, old on one file: the old build is started on a copy of the upgraded database and on the restored backup.

- rollback_26.96.0_console.txt, installer capavate_v26.96.0_FULL_INSTALL.zip (read only): last line WX_ROLLBACK_REHEARSAL_OK, exit 0, 19 PASS lines, no failed check. This tree applied 0325 then 0326 in that order, a second run applied none, 26.98.0 booted at 326/326; the sealed 26.96.0 build refused a copy of the upgraded database (exit code 1, highest_migration_mismatch, nothing listening, copy ledger still 0326) and started on the restored backup at 324/324 with no data_op_failed and no error line; the set moved aside and the backup set were unchanged at the end.
- rollback_26.97.0_console.txt, installer capavate_v26.97.0_FULL_INSTALL.zip: the same, with 0326 applied alone, and the old build at 325/325.
- The folders rollback_26.96.0/ and rollback_26.97.0/ hold the logs and health readings of each step (database files not kept).

What this does not show: that anything written after the backup survives a way back. Nothing written after the backup does (section 8.3).

## c0. The data step of wave 2 (section 7.10 rows 8 to 10), both start forms

wx_wave2_install_step.sh, through the slot, on the same bundle, output folders under /tmp (removed by the tool after a clean run).

- wave2_install_step_compiled_console.txt: started as the tool does it (node dist/index.cjs). Exit 0, last line WX_INSTALL_STEP_OK, 48 checks passed, 0 failed.
- wave2_install_step_source_console.txt: WX_SERVER_CMD="node_modules/.bin/tsx server/index.ts" and APP_VERSION=26.98.0 in the environment. Exit 0, last line WX_INSTALL_STEP_OK, 48 checks passed, 0 failed. The 62 lines are the same as the compiled run's lines (a diff with the long hash strings replaced shows no difference).
- Main case, first start: "data-ops: applied=1 already=5 failed=0"; second start: "data-ops: applied=0 already=6 failed=0". The step's line at the first start: "r98-01_withdraw_listing_requests_closed_vehicles: 3 row(s) touched, 0 skipped"; audit rows 3, all by data-op:r98-01.
- Not proven by these lines: that the source run's server was the source launcher. The console does not print the launcher. The tool starts whatever WX_SERVER_CMD holds and the command was set; the boot log of each start is not kept by the tool after a clean run.
- The wave 6 source-form second half (the release tree's first start from source on the database written by 26.96.0, mspv/evidence/wx/wave_6/engineer/source_form_second_half/): server_s1.log line 154 "data-ops: applied=1 already=5 failed=0" with line 153 "r98-01_withdraw_listing_requests_closed_vehicles: 0 row(s) touched, 0 skipped"; server_s2.log line 153 and server_s3.log line 153 "data-ops: applied=0 already=6 failed=0". The walkthrough server of that folder, started on a different database, logs "applied=6 already=0 failed=0".
