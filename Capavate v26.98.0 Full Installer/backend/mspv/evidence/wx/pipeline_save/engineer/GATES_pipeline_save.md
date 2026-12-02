# Pipeline save part: engineer report, label pipeline_save

Product and tests of the part: commit 79f033ce (server/partnerWorkspaceStore.ts, nine lines in three places, three new tests, older tests adjusted). Picture tool change: commit 6865f60c. Nothing under server/, client/, shared/ or migrations/ was changed by me.

## What was built and from what

The restart proof, the start-up check and the upgrade rehearsal ran on a freshly built bundle from a clean export of commit 79f033ce, made with git archive of the committed head into /tmp/psb. It holds none of the uncommitted client files of part 5B. The export leaves out the test folders and links node_modules to the checkout. The build command was `npm run build` through the slot script, exit 0, version stamp 79f033ce. The bundle dist/index.cjs has sha256 52a35bcc8cd886a0364322aed4f4e43a7d95f6741a77b2d43b2f40ef8633d199, and server/partnerWorkspaceStore.ts in the export equals the file in 79f033ce.

## Restart proof (addendum section 7, answers 1 to 4)

Files: restart_proof_bundle_26.98.0_console.txt, restart_proof_bundle_26.97.0_console.txt, restart_proof_run.sh, restart_proof_checks.py. Setting: closed network, scratch database, the walkthrough seed, one process, port 5391, three starts with a stop by SIGTERM between them.

- New bundle: last line PIPE_PROOF_new_OK, 31 PASS and 0 FAIL, run twice with the same result.
- A card made through the address (201, the answer holds the deal) is stored as a row without a removal mark.
- A stage change (200, version 2, same row) and a manual activity entry (201, stored under its own id, apart from the automatic stage change row) are both read back after the stop and start. The version, prevRevisionHash and revisionHash of the card are the same after the restart and equal to the hashes in the answer.
- A removal (200, ok true) leaves a removal mark on the row, the list no longer shows the card, its activities answer 404, and after a second restart it is still gone while the second card is still listed.
- The three server logs hold 0 lines with "persist failed", 0 with "CREATE TABLE failed", 0 naming storePersistenceShim and 0 error lines.
- Count of late lookups of the store persistence module in the bundle text: `grep -o '("./lib/storePersistenceShim")' dist/index.cjs | wc -l`. It gives 21 on the 26.97.0 bundle (taken with `git show v26.97.0:dist/index.cjs`, sha256 begins b0a22760) and 18 on the new bundle. A plain count of the word storePersistenceShim goes from 32 to 29.
- The same steps on the 26.97.0 bundle: last line PIPE_PROOF_old_OK. The answers are 201, 200, 201 and 200 with the same key sets as on the new bundle, no row is stored, and both cards are lost after the restart. So the four answers are equal on both bundles, and only the restart differs. The earlier proof is in mspv/evidence/wx/pipeline_restart_proof/RESULT.md.

What this proves: the save works across a stop and start on a bundle from the committed head, with a scratch database. What it does not prove: a run on a real host, a run under two processes at once (the second process test of the part is a unit test), or a run of the 26.98.0 picture tool.

## Start-up check

`slot.sh bash mspv/tools/smoke_boot.sh /tmp/psb /tmp/psb_smoke 5381`, exit 0, last line SMOKE_BOOT_OK. Console: smoke_boot_console.txt.

## Upgrade rehearsal

First attempt, console upgrade_rehearsal_stopped_console.txt: I stopped it by hand in the last shape (R) because free disk fell from 814 MB to 486 MB, under the 500 MB floor. Shapes A to Q had 2250 PASS and 0 FAIL.

Second attempt, whole, after the lead raised the start threshold to 900 MB: free disk was 913 MB at start. The lowest figure I read was 561 MB, at the end of shape R (readings were taken by hand every minute or so while it ran, so the true lowest may be a little lower, but not below the 500 MB floor, which would have stopped me). Command `slot.sh bash mspv/tools/upgrade_rehearsal.sh /tmp/psb /tmp/psb_rehearse`, exit 0, 2393 PASS and 0 FAIL, last line begins `UPGRADE_REHEARSAL_OK (325->326 applied exactly 1, a v26.97.0 host, with a production boot; 324->326 applied exactly 2, a v26.96.0 host, ...`. Console: upgrade_rehearsal_console.txt. The scratch was removed afterwards and free disk returned to 912 MB.

A note on one wasted start: an early try with part of the export's client folder removed failed at step 1 with a migration error, because the migration tool imports files from client/. That was my set-up error, not a product fault. I restored the folder from the committed head and the rerun was clean.

What this proves: the migration chain upgrades every listed starting shape to 326 with the committed head's migrations, and the production boot on the upgraded databases runs without error lines. What it does not prove: the rollback rehearsal to 26.96.0 and 26.97.0, or the rehearsal on the final package. Those stay for the release stage.

## Picture tool change (commit 6865f60c)

Only mspv/tools/wx/wx_walkthrough_pages.mjs, section 4 of the addendum word for word. `node --check` passed. It has not been run in a walkthrough: the Reconcile step runs only on the labels wave_4b and release, so no run of mine so far has used it. I can run it on request.

## Gates in compare mode, label pipeline_save

Command, run directly and in the foreground: `bash mspv/tools/wx/run_release_gates.sh . /tmp/psb_gates --wave pipeline_save`, exit 1, last line WX_RELEASE_GATES_FAIL. The run saw the working tree on top of head 0991a29c, base commit 5a2f0367. Saved under gates/: SUMMARY.txt, the mismatch and declared files of each gate, the exit code of each tool (tool_exit_codes.txt), and the console is gates_console.txt. The floor files for the label (mspv/preflight/wx/floors/allowed/gate02, 03, 04, 10, 11 and 12 with the suffix .pipeline_save.txt) are copies of the ones of wave_5a: the part declares no new line, because it changes no client text and no guarded line.

Exit codes of the tools (from tool_exit_codes.txt): tsc 2 (judged by the error count, which is the same as the base), guard_floor_pre_wx 1, restyle_wave_pre_wx 1, guard_full 1, sacred 0, sacred_check 0, reachability 1, migration_chain 1, lint_prohibition_fence 1, lint_internal_language_fence 1, lint_date_only_render_fence 1, guard_snapshot_verify 1, lint_formula_bytes 1, lint_money_exponent_fence 1, lint_percent_denominator_fence 0, lint_destructive_store_fence 0, lint_raise_literal_fence 0, lint_tenant_scope_fence 1, lint_schema_path_parity 1, lint_guidance_structural_fallback 0, verify_seed waves d to h all 0. The gate compares each tool's output with the base, and the non-zero exits are judged by that comparison, not by the exit code alone.

Results:

- Gate 1, type check: 699 errors against a baseline of 699, PASS. The delta line says six added and six removed, none in a changed file.
- Gate 12 (date check): equals the declared difference, 8 lines.
- Sacred check: 48 of 48. Seed verifications d to h: identical to the base. Migration chain: 298 files, base plus one, PASS. Lines of the lint tools for the tenant scope, the destructive store, the raise literal and the schema path: they differ from the base by lines that gates 10 judges, and gate 10 names only the count line below.
- Gates 2, 3, 4, 10 and 11 FAIL, because the difference from the base holds lines that no floor file declares:
  - Gate 2: 22 lines not declared. Gate 3: 55 lines. Gate 4: 14 lines. Gate 11: 4 lines (the same event name shown moved from line 469 and 470 to 476 and 477 in PartnerClientDetail.tsx). Gate 10: 2 lines, the reachability totals of client .tsx files (1239 declared, 1242 found).
  - Every one of these lines is in a client page or test of part 5B. The files are PartnerDashboard.tsx and PartnerSpvEngine.tsx (changed by committed commits 2 and 1 of part 5B, a11c316c and 543ad024), and PartnerAddPortfolioCompany.tsx, PartnerClientDetail.tsx, PartnerClients.tsx, PartnerPipeline.tsx, PartnerPortfolio.tsx, PartnerSpvTemplates.tsx and PartnerTeam.tsx, which were uncommitted work of part 5B in the tree when the gate ran (commit 3 of part 5B, 23afb661, has since committed them). The three added .tsx files that move the gate 10 count are part 5B's three wording tests (r98_wording_dashboard, r98_wording_vehicle_list, r98_wording_workspace_pages).
  - No mismatch line is in server/, shared/ or migrations/, and none is in a file of the Pipeline save part. The part's only product change is nine lines in server/partnerWorkspaceStore.ts, which no client-text guard reads.

I did not declare any of part 5B's lines, since they are not my work. I did not repeat the run on a clean export: the gate script needs the whole history and the tracked tree is 861 MB, which does not fit on this disk, and an export of the committed head would still hold part 5B's committed commits, so the same lines would appear. So the verdict stands as it is: the gates on the shared tree fail on part 5B's lines only, and nothing in them is from the Pipeline save part. Gate 1 and the server side are clean.

## Not shown or not done

The restart proof used one host-like process on a scratch database. The rollback rehearsal and the install rehearsal belong to the release stage.
