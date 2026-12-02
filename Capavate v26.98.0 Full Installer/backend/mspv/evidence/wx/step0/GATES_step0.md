# Release gates at the end of step 0 (26.98.0)

The gate script is mspv/tools/wx/run_release_gates.sh, run directly in the foreground as `bash mspv/tools/wx/run_release_gates.sh . <folder> --wave step0`. Every run below went into a new empty folder outside the checkout. The base is 5a2f0367 (26.97.0).

## The runs

| Run | Head | Gate tool | Folder | Verdict |
| --- | --- | --- | --- | --- |
| first | 42f0aef7 | as committed at 4a643d15 | /tmp/wx_gates_step0 | failed gates 10 and 11 (before the builder renamed four names; ruled B0-31) |
| b | 83537604 | as committed at 4a643d15 | /tmp/wx_gates_step0b | WX_RELEASE_GATES_FAIL, exit 1: gate 1 only, tsc ended with 2 where the base kept 1 |
| c | 83537604 | as committed at 4a643d15 | /tmp/wx_gates_step0c | the same single failure, confirmed |
| d | 4653b1fc | as committed at 4653b1fc (B0-34 gate part and B0-36) | /tmp/wx_gates_step0d | WX_RELEASE_GATES_OK, exit 0 |

Runs b and c were made on the tree of the builder's commit 83537604 with the tool exactly as committed at 4a643d15, as the lead asked. In both, the working copy held one uncommitted test change by the builder (server/__tests__/r98_guidance_rows_consumed.test.ts, B0-30) and my uncommitted picture-tool edits and review documents. Run d was made on 4653b1fc, which holds the one commit that changes the gate tool; the working copy then held the same builder test change and the same uncommitted documents and picture-tool files. Another documents-only commit landed during run d and does not touch any product path.

Run d's summary is kept in this folder as gates_step0_run_d_SUMMARY.txt. The full folders are in /tmp and are about 1.4 MB each.

## Why runs b and c failed, and what changed

The type check found the same 699 errors as the base, none added and none removed, in both runs. It failed only on the exit code of tsc: 2, where the base kept 1. The tsconfig has incremental builds on with the build file in node_modules/typescript/tsbuildinfo. A tsc run with errors ends with 1, or with 2 when it also wrote that file. Run d ended with 1 again. I did not establish what decides between the two. Ruling B0-36 reads 1 and 2 alike as errors present, and the count and the none-added comparison decide; any other code, now or at the capture, fails. That is the only change to gate 1, and it is in 4653b1fc. It was tried on doubles for tsc exit 1, 2, 3, 0, not a number, and a base exit of 3, and then by run d.

## Run d, gate by gate

| Gate | Result |
| --- | --- |
| 1 type check | 699 errors, base 699, added 0, removed 0; exit 1; passed |
| 2 silent-drop guard | no GONE line; equal to the declared (empty) difference |
| 3 restyle detector | 0 disappearances, 0 decreases, 0 suppressions; the 4 dead controls equal to the base |
| 4 full guard, removed list | 0 differing lines |
| 5, 6 and 7 sacred, structural-fallback lint, seed checks of waves D to H | SACRED OK 48/48 twice, exit 0; FENCE OK, exit 0; every seed check exit 0, D to G identical to the base |
| 8 migration chain | files 297 to 298 (base plus one); exit 1 as at the base; identical apart from the number |
| 10 counts only | the difference equals the ten declared lines |
| 11 internal-language fence | the difference equals the declared one, 0 lines; the fence shows 105 violations in 32 files, equal to the base |
| 12 date check | equal to the declared (empty) difference |

Last line and exit code of each tool in run d (equal to the base for every tool that fails at the base):

| Tool | Exit | Last line |
| --- | --- | --- |
| tsc | 1 | server/yourDecisionStore.ts(1671,35): error TS2339: Property 'source' does not exist on type 'never'. |
| guard_floor_pre_wx | 1 | REMOVED WITHIN THE SAME WAVE. Only a test that reads the rendered page can. |
| restyle_wave_pre_wx | 1 | counts and identifies nodes, it does not check what they say. |
| guard_full | 1 | npm run guard:floor -- /tmp/wave-floor.json |
| guard_snapshot_verify | 1 | cat: .g0-snapshot/G0_MANIFEST.sha256.hash: No such file or directory |
| sacred and sacred_check | 0 and 0 | SACRED OK: 48/48 |
| lint_guidance_structural_fallback | 0 | FENCE OK: every in-scope structural guidance site has a fallback |
| lint_internal_language_fence | 1 | 105 violation(s) in 32 file(s) |
| lint_date_only_render_fence | 1 | 9 violation(s) in 8 file(s) |
| lint_prohibition_fence, lint_formula_bytes, lint_money_exponent_fence | 1 each | as at the base (identical logs) |
| lint_percent_denominator_fence, lint_destructive_store_fence, lint_raise_literal_fence | 0 each | OK lines (the counts of the last two are among the ten declared lines) |
| lint_tenant_scope_fence, lint_schema_path_parity, reachability | 1 each | as at the base apart from the declared counts |
| migration_chain | 1 | RESULT: FAIL (as at the base; files 297 to 298) |
| verify_seed_wave_d to h | 0 each | pass lines; the row counts of D to G equal the base |

## The ten declared lines (gate 10)

reachability: client .tsx files 1210 to 1211 (the new test file r98_partner_text.test.tsx). destructive-store fence: production source files 2246 to 2251 (the five generated copy files). raise-literal fence: files 531 to 533, and tenant-scope fence: migration files 531 to 533 (the two files of migration 0326). schema parity: migrations scanned 297 to 298 (one migration). The declared files are mspv/preflight/wx/floors/allowed/gate02.step0.txt, gate03.step0.txt, gate04.step0.txt, gate10.step0.txt, gate11.step0.txt and gate12.step0.txt; all hold one remark line and no finding except gate 10, which holds its remark and the ten lines above.

## What is proven and what is not

Proven: against the base, the product at 83537604 and later adds no type error, loses no guarded line, drops no control, leaves the sacred check and the five seed checks as they were, adds one migration file, and changes the fence counts only as declared. The internal-language fence is equal to the base.

Not proven: the gates compare logs against the base; they do not show that any tool that fails at the base is right to fail, and they do not run the tests of the product. The start-up check, the two rehearsals and the picture tool were not run here. Run d proves the gate tool as committed at 4653b1fc on this tree; runs b and c prove the tool as committed at 4a643d15 on the same product files, with the one exit-code failure described above.
