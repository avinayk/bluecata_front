# Final test run at the post-fold commit: judgement

Run: 102 test files, one vitest process per file (`/tmp/w6/run_tests_final.sh`, list in `files.txt`), at `a0781e48` (HEAD.txt), 18:44 to 18:57 UTC on 13 November 2026. Per-file logs sit beside this file; `SUMMARY.txt` has one line per file (`exit code | file | vitest Tests line`). Re-runs are under `reruns/` with their own `SUMMARY.txt`.

## Totals

| | Files | Tests |
|---|---|---|
| First pass (SUMMARY.txt) | 102 | 901 passed, 13 failed, 2 skipped (916) |
| After the re-runs below | 102 | 911 passed, 12 failed, 2 skipped (925) |

The 9 tests added by the re-runs are the e2e file that the first pass did not execute (see 3).

## Classification of every non-green file

1. Baseline failures, 11 tests in 6 files, identical at the base commit `35ba09d8` and recorded in REGRESSION_CLASSIFICATION section 4: `wave55_r6_honest_refusal_sites` (2), `w61a_admin_label_honesty` (1), `wave7_handler_expression_stability` (4), `wave131_one_pricing_console` (2), `wave129_price_period_and_literal_fence` (1), `mspv_w2_lead_integration` (1). Not touched by this release.

2. One pin the fold did not move, fixed. `w6_gb_adm01_comped_ledger.test.tsx` asserted "Not on record" for the error branch of the comped ledger's `emptyText`; AM-W6-19 changed the sentence in `CompedMemberships.tsx` to "The ledger could not be read. Refresh the page to try again." but the pin was left behind. The pin was moved in commit `492989b4` (test file only; a `w6_*` file, so inside the AM-W6-19 rule that only `w6_*` pins move). Re-run: 3 passed (3) (`reruns/SUMMARY.txt`). `tsc` at `492989b4` has the same 705 lines as at `a0781e48` (`../gates_final/tsc_at_492989b4.log`).

3. One file the first pass could not execute. `v25_45_r2_archive_bypass_all_routes_e2e.mjs` is a `.mjs` suite; the root vitest config only includes `*.test.ts(x)`, so the first pass reported "No test files found" (NO RESULT LINE). Re-run through the repository's e2e config `vitest.e2e.v2534.config.ts`: 9 passed (9), including the activate case GA added (LD-W6-12).

4. Two timing failures that also fail at the base commit on this machine, 1 failed plus 2 skipped. `waveB_fixes.test.ts` ("defaults to founder_free … Test timed out in 5000ms") and `v25_48_2_applications_mine_dbdriven.test.ts` ("Hook timed out in 10000ms", both tests skipped). Both build the full Express app (`registerRoutes`) inside a 5 s test or a 10 s hook; on this 2-CPU sandbox that step took longer than the budget during this run. Evidence: both pass at HEAD with `--testTimeout=30000 --hookTimeout=30000` (13 passed (13) and 2 passed (2)); both fail the same way at the base worktree `35ba09d8` with the default timeouts (`reruns/base_35ba09d8_*.log`); both passed in the earlier integration run at `3e8391ce` (`../tests/SUMMARY.txt`) when the machine was faster. No product or test code of this release is involved. Not a regression; the budgets in those two older tests are not widened by this release (that would be an unrequested change to pre-existing tests).

Note on the run itself: a vitest process left over from an aborted whole-suite run was found consuming most of the machine's memory and one CPU for the whole first pass; it was stopped at 18:59 UTC. The re-runs in 4 were repeated on the quiet machine ("quiet machine" lines in `reruns/SUMMARY.txt`) with the same result, so the load was not the cause.

## Result

Every executable test file this release added or changed is green at `492989b4`, with one exception that pre-dates the release: the 50 new files pass in full; of the 15 existing files it changed (the e2e `.mjs` among them), 14 pass in full and `wave55_r6_honest_refusal_sites` keeps its 2 pre-existing failures (`founder/CapTable.tsx`, identical at base; the pin this release moved in that file passes). The 37 unchanged named pins pass except the five baseline files in 1 (`w61a`, `wave7`, `wave131`, `wave129`, `mspv_w2_lead_integration`) and the two timing cases in 4, all shown to fail identically at the base commit.
