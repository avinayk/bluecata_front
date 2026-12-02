# Regression sweep for release 26.96.0

Result: no new failure and no fixed failure, over 628 test files (598 existing files, the same list as the v26.95.0 sweep, plus the 30 new test files of this release). Every red file fails in exactly the same tests, with the same counts, as in the v26.95.0 sweep.

## How it ran

- Run by the release engineer on 26 November 2026 in /home/user/workspace/build/capavate, branch pricing-l-int, each file alone through the slot (one thread, one file per slot hold).
- The files are listed in FILES.txt. RESULTS.tsv gives, for each file, the commit it ran on, its pass, fail and skip counts at this release, the counts in the v26.95.0 sweep, and the class.
- The comparison is made against the v26.95.0 sweep (its record is `mspv/evidence/ws/regression_sweep/`). The product source under client, server, shared and migrations is identical between v26.95.0 and aa9fbcce, the base of part one of this release.
- 1,690 of the 2,318 test files in the repository were not run, as in the v26.95.0 sweep.
- The sweep ran across 33 commits. Product source changed during it only at 7fc3ef8c and f8e7d65c (the removal window fix). 100 files ran before 7fc3ef8c.

## Counts

| Item | Value |
| --- | --- |
| Files run | 628 (598 existing, 30 new) |
| Tests | 9,692: 9,094 passed, 446 failed, 152 skipped |
| Existing files | 8,496 passed, 446 failed, 152 skipped (v26.95.0 sweep: 8,491 passed, 446 failed, 152 skipped) |
| New files | 598 of 598 cases passed |
| Clean existing files | 438 |
| Red files | 160: 136 with failing tests (446 failing tests), 15 that do not load, 9 with exit code 1 and no failing counted test |
| Red files with the same failing tests and the same counts as in the v26.95.0 sweep | 160 |
| New reds | 0 |
| Fixed reds | 0 |
| Files whose counts differ from the v26.95.0 sweep | 1: cp2775_w3_loops_close.test.ts, 17 cases then, 22 now, all pass (the test file was changed after v26.95.0) |

## Run again at the final head (after the window fix)

TARGETED_RERUN.tsv: the 10 test files that import or name RemoveRecordDialog or the pages that use it and ran before the window fix, or that were changed by the fix. All 10 passed (ss96_remove_record_dialog 77 of 77, ss96_portfolio_remove 12, ss96_subscription_withdraw 32, w197_no_internal_detail_rendered 37, w146_company_details_gated_absence_copy 3, wave209_signer_address_rendered 13, ss96_admin_unlink_card 29, api_w1_c_company_profile_notice_dom 8, s3_profile_save_safety 6, ss96_pipeline_card_remove 39).

## Cases that depend on timing

The two known cases are not in the list of files that ran. Run on their own afterwards: cp2775_w2_client passed 17 of 17; wave165_itemF_checklist_support_dom failed T165F.C2 once (6 passed, 1 failed) and then passed 7 of 7 twice. This is the same timing dependence as in earlier releases. The other two wave165 files passed (13 of 13 each).
