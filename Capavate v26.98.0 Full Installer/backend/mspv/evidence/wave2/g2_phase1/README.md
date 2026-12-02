# G2 Phase 1 evidence

The source head is `7d22915` on `mspv-w2-g2`, originally cut from `40eecab`. The authorized merge `023b9c7` incorporates lead `01772a2`; the final report commit adds this evidence without changing source.

## Test ledger

- **Latest results**: `test_results_latest.tsv` lists all 146 distinct files, including all 141 direct importers in `direct_importer_inventory.txt`. Every nonzero result is classified against the Wave 0 list or an untouched-base reproduction.
- **Attempt history**: `test_attempts.tsv` preserves 179 attempts, including fixture repairs and the clean reruns after the merge window. `executed_queue.txt` records the single-file queue.
- **Focused proofs**: the `mspv_*.log` files and `p0_lapse_audit_publication.log` contain the final green item/contract runs. Legacy logs are retained separately rather than represented as passing.
- **Untouched-base proofs**: `base40_securities.log` and `base40_spvEngine.log` reproduce the same named failures and counts as their candidate logs. The two detached worktrees were removed after testing.

## Gates and source review

- **Type-check**: `tsc.log` and `tsc_delta.txt` are the one observed run, before the two annotation corrections in `cb06be6`. They do not claim a second successful run; integration confirms the corrections and the subsequently added source-identity test.
- **Other gates**: `gate_results.tsv` records raw exits. `guard_delta.txt` proves no new removal, and the report identifies the unchanged migration, parity and prohibition failures.
- **Change inventory**: `own_changed_files.txt` and `own_commit_numstat.txt` identify G2-owned source commits. `merged_numstat_for_g2_touched_files.tsv` is the net diff at the source head and can also include lead-authorized G1/G3 additions in shared files; it is not misrepresented as purely G2 line counts.
- **Anchor review**: `valuation_event_id_audit.txt` lists every non-test server occurrence inspected for pending placeholder safety. The report explains the scope and effective-figure checks.
