# Gate judgement at the final code commit (a0781e48)

Run by `mspv/tools/wave6/run_integration_gates.sh` with the base worktree at `35ba09d8`; `SUMMARY.txt` has every exit code, and every `diff_*.txt` is the normalised line diff against the same command at base. Reading of each difference:

| Gate | Result | Against base |
|---|---|---|
| tsc | 705 diagnostics, 0 added in changed files, 7 "added" in unchanged files are message-elision noise (`tsc_delta.txt`) | baseline 713 |
| guard floor | 26 findings, the same set as the integration run at 3e8391ce (21 GONE copy records, 3 route records where a page grew, 2 per-file copy decreases from title and description expressions; insertion register 8; 0 tab, button, event or panel lost). The post-build copy edits replaced sentences this release had itself introduced, so no new base string is GONE | floor at 35ba09d8 |
| restyle wave | 152 disappearances, 0 bare, 0 per-file decreases, 314 additions, 4 dead controls (all at base) | pre-wave capture at 35ba09d8 |
| sacred, guidance lint and self-test, percent-denominator, destructive-store, raise-literal, schema-path-parity self-test, tenant-fence self-test | exit 0 | |
| reachability | same findings; the two differing lines are the file and declaration counts (new files) and two line shifts in one file | identical findings |
| migration chain | same output; the differing lines are two log timestamps | identical |
| prohibition fence, formula bytes, raise-literal, schema-path parity, snapshot verify | byte-identical after normalisation | identical |
| internal-language fence | 63 violations in 28 files at both; differing lines are line numbers | identical findings |
| date-only fence | 9 violations in 8 files at both; one line number | identical findings |
| money-exponent fence | same two `CapitalizationJourney.tsx` lines, shifted | identical findings |
| destructive-store fence | OK at both; the file count differs (new files) | identical |
| tenant scope fence | 311 un-baselined at both; every finding line matches after removing line numbers (`diff_lint_tenant_scope_fence.txt` is line shifts and the one re-hash recorded in AM-W6-14) | identical findings |
| guard:test | 134 passed, 1 failed (`w118_round_detail_panel_shape`) at both | identical |
| drop:restyle:test | 13 passed, 1 failed (`W119-T-F3`) at both | identical |
| drop:restyle (ordinary mode) | 131 bare, 12 per-file decreases, 4 dead controls at both; the extra paired disappearances are this release's own replaced sentences and expressions ("paired ADDED in same file+tag") | identical bare set |
| docs:verify | exit 2 at both: the external `spec/` tree this gate reads is not present in the sandbox (the base worktree has no sibling `spec/` at all, so its message differs) | environment, identical |
| coverage:ci | exit 2 at both: `INPUT INVALID`, the sibling `spec/` register this gate reads is not present in the sandbox | environment, identical |
