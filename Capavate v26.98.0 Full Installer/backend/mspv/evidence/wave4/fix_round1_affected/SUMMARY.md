# Wave 4 fix round 1 affected run (changed-module closure vs the Wave 3 final `6ee6c4a`, candidate `ad4cc57a`)

563 test files (71 changed modules), 47 batches of 12, 6,538 passing tests. Failing files: 96, every one on the Wave 0, Wave 2 or Wave 3 known-failing list, every one reproduced at the base `6ee6c4a` with the same passed and failed counts (`../release_affected/base_6ee6c4a_results.json`, 97 files: the 95 of the release run plus `w274b_fee_row_dom` (8/1) and `w82_spv_tab_visibility` (2/3), re-run at the base in a clean worktree together with `w221_partner_benchmarking_sharing_dom` (6/6 at the base)). 0 failing files not on a known list; 0 files whose failure shape differs from the base.

`w221_partner_benchmarking_sharing_dom`, the release run's one real regression (fixed under LD-W4-B24), passes 6/6 in this closure.
