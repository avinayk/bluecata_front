# Whole-suite sweep of the 26.98.0 head (step e)

Head: product files of f2fa01ce (the checkout was at 08192d97 and later, which differ from f2fa01ce in no product file; the 89 changed and 32 added product files were checked against HEAD after each swap). Base: 5a2f0367 (v26.97.0). Run on 1 December 2026 by the release engineer, every vitest command through mspv/tools/slot.sh, one at a time, the default root configuration (threads pool).

## The list and how it was built

lists/list_all.txt holds 1,376 test files (lists/build_list.py made it; the sources are lists/src_A.txt to src_F.txt, reasons for the F part in lists/F_reasons.json, the changed files in lists/changed_status.txt). The union of:

- A (617 files): the 26.96.0 sweep list (mspv/evidence/wv/regression_sweep/FILES.txt, 628 files, 617 still exist).
- B (369 files): the files red at the 26.97.0 sweep (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt) that still exist.
- C (29 files): every r97_ test file.
- D (70 files): every r98_ test file.
- E (136 files): the test files changed in 5a2f0367..f2fa01ce.
- F (867 files): every test file that names a changed product file by path or by import name (the largest groups: partnerWorkspaceStore.ts 287 files, partnerRoutes.ts 173, spvEngineStore.ts 173, routes.ts 125, PartnerShell.tsx 121).

The list was not narrowed. It is not the whole suite: the list of the last release (909 files) was not recorded, only its red files; this list is a superset of the earlier 628 and of every file that refers to a changed product file. It was cut into 23 parts of 60 files (lists/part_01.txt to part_23.txt; the last has 56). Two test folders have their own configurations and are run on their own: scripts/restyle-drop-detector (vitest.restyle.config.ts) and scripts/silent-drop-guard (vitest.guard.config.ts).

Each part: npx vitest run --reporter=json --outputFile=<json> <the 60 files>; the summary of each part is head/part_NN.tsv (one line per file: cases, passed, failed, skipped, file status, failed case names, first failure line), made by tools/summ.py. A file counts as red when a case failed or the file status is failed (a failed set-up counts, with no failed case).

## Result of the head, per part

| part | files | cases | passed | failed | skipped | red files | of those red at 26.97.0 | not in the 26.97.0 list |
|---|---|---|---|---|---|---|---|---|
| 01 | 60 | 819 | 802 | 17 | 0 | 7 | 7 | 0 |
| 02 | 60 | 763 | 742 | 21 | 0 | 6 | 6 | 0 |
| 03 | 60 | 799 | 760 | 39 | 0 | 21 | 21 | 0 |
| 04 | 60 | 698 | 673 | 25 | 0 | 8 | 8 | 0 |
| 05 | 60 | 846 | 812 | 34 | 0 | 13 | 12 | 1 |
| 06 | 60 | 901 | 874 | 27 | 0 | 7 | 7 | 0 |
| 07 | 60 | 766 | 710 | 56 | 0 | 20 | 20 | 0 |
| 08 | 60 | 753 | 712 | 40 | 1 | 13 | 13 | 0 |
| 09 | 60 | 795 | 725 | 64 | 6 | 15 | 15 | 0 |
| 10 | 60 | 746 | 741 | 5 | 0 | 4 | 4 | 0 |
| 11 | 60 | 875 | 855 | 20 | 0 | 12 | 12 | 0 |
| 12 | 60 | 691 | 679 | 5 | 7 | 4 | 4 | 0 |
| 13 | 60 | 637 | 627 | 10 | 0 | 5 | 5 | 0 |
| 14 | 60 | 1150 | 941 | 124 | 85 | 29 | 29 | 0 |
| 15 | 60 | 982 | 932 | 50 | 0 | 22 | 22 | 0 |
| 16 | 60 | 508 | 401 | 92 | 15 | 35 | 35 | 0 |
| 17 | 60 | 757 | 694 | 58 | 5 | 18 | 17 | 1 |
| 18 | 60 | 1031 | 959 | 61 | 11 | 24 | 24 | 0 |
| 19 | 60 | 829 | 781 | 26 | 22 | 17 | 17 | 0 |
| 20 | 60 | 1016 | 876 | 130 | 10 | 30 | 29 | 1 |
| 21 | 60 | 1090 | 980 | 64 | 46 | 21 | 19 | 2 |
| 22 | 60 | 1031 | 903 | 107 | 21 | 31 | 30 | 1 |
| 23 | 56 | 1012 | 953 | 59 | 0 | 11 | 11 | 0 |

The scripts folders: restyle-drop-detector 1 file, 14 cases, 13 passed, 1 failed (w119_gate_catches_fresh_drops); silent-drop-guard 9 files, 140 cases, 139 passed, 1 failed (w118_round_detail_panel_shape). Both are red at 26.96.0 and 26.97.0 (REGRESSION_RED_LIST.md) with the same counts. The run ended with exit code 1 in every part and in both script folders because red files exist; no part stopped early and all 1,376 files of the list have a result.

Every r97_ file (29) and every r98_ file (70 files, 874 cases, 874 passed) passes in full; none is skipped.

## Red files against 26.97.0 and against the base

373 files of the list are red on the head, and the two script files make 375. RESULTS_red_files.tsv has one line per red file: red at 26.97.0 or not, the head and base cases, failed and skipped, the comparison, both first failure lines, a note. Of the 371 files named in the 26.97.0 file, 369 are red here (the two script files included); slide13c_c1c_source_parity (red on the base only) and wave129_price_period_and_literal_fence are green on the head. The 6 files named in the next paragraph and these 369 make the 375 lines of RESULTS_red_files.tsv.

Six red files are not in the 26.97.0 list: cp2775_w2_client (unsteady, see below), w127_five_money_surfaces_agree, wave141_k1_year_truth, wave32_k1_falsification, wave32_side_letter_routes and waveSEC_collective_gating. The last five fail in their set-up with no failed case (a vehicle is created without a currency and the route answers 400 where 201 is expected; or cases are skipped after a set-up step) and the same result stands on the base: the 26.97.0 list most likely counted failed cases only. They are red on the base too, not new.

## The base run

Every red file of the head was run again on the base the way section 7.3 says (there is no second tree): the 89 changed product files were put back with git checkout 5a2f0367 -- <paths> (tools/swap_M.txt; checksums of all 89 equal to the base), the 32 added product files (two copies of 0326, the generated copy files, new store and spreadsheet files; tools/swap_A.txt) were moved aside, the files were run in 7 batches plus the two script folders (base/), and everything was put back with git checkout HEAD -- <paths> (121 paths checked against HEAD, 0 differences). The scripts are tools/swap_in.sh, swap_out.sh and base_run.sh. The test files stay at the head. The files run on the base are base/base_run_list.txt (374 files: the 373 red and wave129).

Comparison (tools/basecmp.py): 352 files same cases, same failed cases, same first failure line; 11 same cases with a different first line (a generated id, a time stamp, a migration number or count, a timing case, and the one in the next paragraph); 12 differ. No file is red on the head and green on the base. No red file lacks a base result.

The 12 that differ, each with its reason (also in the note column):
- mfcrm_gates: declared, three cases pass to fail by name (L-39, L-41, L-51; section 7.1 row 1). Alone on the head three times: 3 passed, 14 failed each time; on the base alone 6 passed, 11 failed (alone/).
- wave17_orp031_handover_listing_and_admin_capability: declared, one case pass to fail (L-39).
- mspv_w2_12_parity: declared update, 4 more cases on the head (base_red/base_mspv_w2_12_parity_difference.md).
- w135_partner_copy_and_seats and w82_spv_launch_and_review: the base run of this sweep has no cases because the head test file imports a generated file that the base does not have; compared with the saved base_red records instead: same cases, same first line.
- api_w1_a_operations: timing, 2 of 14 fail at the 5 second default on both sides, in different cases.
- w208_fee_schedule_refusal_dom, w69_v3_rate_unresolved_renders, w73_invoices_tab_refusal_renders, wave131_one_pricing_console: fewer failures on the head. Their test files are unchanged; cases that fail on the base pass on the head (T208.D3; POLE B and POLE C of w69_v3 and of w73; the storage-slug case of wave131). This is not in the list of allowed differences, so it is put to the lead.
- wave191_round_and_vehicle_currency and wave193_spv_totals_and_patch_refusal: the test file was edited in this release (the updateSpv signature string), so with the head test file one more case fails on the base.

The one first-line move that is not an id, a number or a timing case is wave196_rendered_failure_surfaces: the same two cases fail on both sides, but on the base they stop at the empty-state text (lines 318 and 383) and on the head that text is found and they stop one step later at the missing download button (lines 321 and 384). The test file is unchanged. Put to the lead.

The four declared updates of the allowed list: w84 and w87 are same on both sides; w135 see above; w343 moves 111 to 110 (RE-2).

## Unsteady files

cp2775_w2_client (client/src/pages/partner/__tests__): in part 5 one case (TX-01 tax forms, 500 renders the error branch) failed with a missing partner-taxform-error element after 1,384 ms; alone it passed 17 of 17 three times (alone/rr_cp2775.tsv and two more runs); it fails the same case in the base batch. It refers to PartnerTaxForm.tsx and PartnerShell.tsx, which this release changes; the changed lines are a date function and class names, none is read on the path of that case. The lead ruled it unsteady.
w221_partner_benchmarking_sharing_dom and wave36_lazy_require_class passed in this sweep; w243_invite_modal_scroll fails 2 of 4 because the browser it needs is not installed here (it fails the same way on the base). wave165_itemF_checklist_support_dom is not in lists/list_all.txt and has no per-file line in this sweep, so the sentence that it passed in the sweep was wrong. It was run alone on 1 December 2026 (client/src/pages/partner/__tests__/wave165_itemF_checklist_support_dom.test.tsx, through the slot): 1 file and 7 tests passed, exit 0 (run_alone_wave165_itemF_checklist_support_dom.txt; last line before the exit line: the Duration line; last line exit=0).

## Not proven here

This is one run on one machine, with threads and 4 workers; it does not prove the 1,376 files are steady, only what they did in this run. The repository holds 2,403 test files that the root configuration reads; the list holds 1,376 of them, so 1,027 were not run. Two clean-up notes: the test slide13c_c1c_source_parity writes about 70 folders of 6 MB each in /tmp and does not remove them (removed by hand after part 14), and a test run rewrote the tracked file server/__tests__/__artifacts__/wave33_mfc20_eventBus.cjs, which was put back with git checkout HEAD --.

## Added at the cut (1 December 2026)

server/__tests__/wd_c3_packaging_shell_stamp.test.ts is outside the sweep list and build_package.py and build_side_zips.py were changed at the cut, so it was run alone through the slot before the package was built: 1 file and 14 tests passed, exit 0 (run_alone_wd_c3_packaging_shell_stamp.txt, last line exit=0). The two run-alone records above each end with the line exit=0 that the runner added after the test command ended; the line before it in each is the vitest Duration line. The commands of the sweep itself are those named at the head of this file; their last lines and exit codes are in the console files of this folder.

The packaging test was run alone a second time on 1 December 2026 after the corrections to the packaging tools that the final readings asked for (the pin of the baseline installer, the check of the four route records, the draft folders). The first of these runs failed 8 of 14 tests (run_alone_wd_c3_packaging_shell_stamp_first_after_pin_failed.txt, last line exit=1): the test makes a small baseline archive of its own and the new pin refused it, because it is not the sealed 26.96.0 installer. The pin and the list of placeholder names now apply to a release that has a pin (26.98.0 only); the test's own release 9.9.9 has none, so for it the baseline archive need only exist and no placeholder table is read. The run after that change passed 1 file and 14 tests, exit 0 (run_alone_wd_c3_packaging_shell_stamp.txt, last line exit=0, vitest finished at 22:40 UTC; the line before it is the Duration line). The test file and all product files are unchanged. This record replaces the one made at 22:09 UTC, which stays in the history of this folder.

The packaging test was run alone a third time on 1 December 2026, started 23:00 UTC, after the last change to the packaging tools (the archive of the sources is now streamed into tar with the files that never ship left out, because the tar file alone filled the disk at the first seal attempt; the check that the side archives are the checked outputs of the run and that the four route records inside the evidence archive equal the validated ones byte for byte, the source-form and bundle-proof notes checked against their records, and the shorter note in the install receipt): 1 file and 14 tests passed, exit 0 (run_alone_wd_c3_packaging_shell_stamp_after_outer_checks.txt, last line exit=0).
