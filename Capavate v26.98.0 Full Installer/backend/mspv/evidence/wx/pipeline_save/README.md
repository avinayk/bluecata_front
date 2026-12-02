# The Pipeline save part: evidence

Release 26.98.0, the Pipeline save part. Made by the builder of the part on 1 December 2026. The order is `mspv/preflight/wx/WX_PREFLIGHT_ADDENDUM_PIPELINE_SAVE.md` (version 3); the rulings are B4B-6, BPS-1 and BPS-2 in `mspv/preflight/wx/WX_LEAD_DECISIONS.md`; the hand-over note is `mspv/preflight/wx/build/HANDOVER_pipeline_save.md`.

The commit of the part is `79f033ce`. It changes one product file, `server/partnerWorkspaceStore.ts`, at three places (deal create, plain update, activity add), adds three test files, rewrites one older case and corrects three notes in older tests.

## What is here

| Path | What it holds |
|---|---|
| `store_a63b0695_to_79f033ce.diff` | the whole difference of the product file against `a63b0695`: nine lines, three at each place |
| `lookup_counts.txt` | the late lookups of the storing module in that file, before and after, counted as text and as calls |
| `sets/` | the test files that were run: the five sets of the addendum's section 3 as the searches give them at the head of the build, three files run besides, and the union of 72 |
| `before/` | 72 results, case by case, each file run alone through the slot before the first edit |
| `after/` | 75 results: the same 72 after the edit, and the three new files |
| `compare_before_after.md` | one line for each of the 75 files: the totals before and after, and the comparison case by case |
| `red_before_and_after.md` | the 18 files that are red before and after, each with the line that lists it as red at the base |
| `second_form_smtp_dry_run/` | the two files whose cases do not run in the ordered form, run a second time before and after with `SMTP_MODE=dry_run` (ruling BPS-2) |
| `swallowed_error/` | the error that the three places swallowed under the test runner, as observed |
| `proofs/` | the new tests seen failing on changed copies of the store, with their controls; the older case in its old and new form; `INDEX.md` has one line for each run |
| `type_check/` | the type check of the whole project on the tree with the commit |
| `method/` | the scripts that made the runs, as text |

## The product file

`git diff --numstat a63b0695 79f033ce -- server/partnerWorkspaceStore.ts`: 9 added, 9 removed; 4,810 lines before and after. At each of `:2449-2451`, `:2507-2509` and `:2619-2621` the lint comment and the late lookup became two comment lines, and the call uses `persistEntryShim`, which the file imports at `:88`. The `try` and the `catch` around each call are as they were. Late lookups of `./lib/storePersistenceShim` in the file: six calls before (`:2293`, `:2347`, `:2450`, `:2508`, `:2620`, `:3219`), three after (`:2293`, `:2347`, `:3219`); as plain text seven and four, the one more being the note at `:92`.

## The sets

The searches of section 3, made at the head of the build, give one file more than the addendum counted in three of the sets. The one more is the same file each time, `r98_access_level_rules_pin.test.ts`, which was committed after the addendum was written.

| Set | Addendum | At the head | File |
|---|---|---|---|
| A, files that make a card through the store or the address | 28 | 29 | `sets/set_A.txt` |
| B, files that post to Add Portfolio Company | 20 | 21 | `sets/set_B.txt` |
| C, the files of the engine's move | 3 | 3 | `sets/set_C.txt` |
| D, files that use the fixture `wc_b_fixture.ts` | 12 | 12 | `sets/set_D.txt` |
| E, files that name the store's source file | 19 | 20, three of them under `client/` | `sets/set_E.txt` |

Three files were run besides (`sets/also_run.txt`): `api_w1_b_non_reach` and `wc_b_waitlist_ground`, which name the stored table `kv_partnerPipeline`, and `wave36_lazy_require_class`, which reads every server source file for late lookups. The union is 72 files, 69 under `server/` and 3 under `client/` (`sets/all_72.txt`). Ruling BPS-1 put these counts into the evidence.

## The runs before and after

Every file was run alone, through the slot, in the ordered form: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run <file>`. The second line of each log gives the head of the repository at the time of the run and the exit code.

- Before: the product file was the one of `a63b0695`. The head moved from `b6751d28` to `baff2646` during the runs, by commits of documents only.
- After: the working tree held the seven files of the commit, not yet committed; the head was `cedb8edd` for 65 files and `6a643802` for 10. The commit `79f033ce` holds exactly those seven files.
- Between `b6751d28` and `79f033ce` no commit but `79f033ce` touches `server/`, `client/`, `shared/` or `scripts/`. When the runs before ended and when the runs after ended, another builder had uncommitted changes in the working tree, under `client/src/pages/partner/` (the vehicle engine page and tests of it). None of the 75 files is among them, and none of the three client files run here names that page.

Result (`compare_before_after.md`):

| | Before | After |
|---|---|---|
| Files run | 72 | 75 |
| Without a failed case | 54 | 57 (the 54, and the three new files) |
| Red | 18 | 18, the same files |

All 72 older files are equal case by case, before and after. In three red files (`preflight_slide13b_log_claimurl_positive`, `slide13c_b1_partner_behaviors`, `w186_audit_write_end_to_end`) the first line of a failure differs only by an identifier or a time that the test makes at random. No file moved, so nothing was reported for a ruling under point 2 of the addendum's section 7.

The older case that the repair moves, in `cp2775_w3_loops_close.test.ts`: 22 of 22 before (the old form on the old store) and 22 of 22 after (the new form on the repaired store). That the old form fails on the repaired store, at its statement that no row is stored, is shown under `proofs/` (21 of 22).

The three new files after: `r98_pipeline_save_store` 5 of 5, `r98_pipeline_save_routes` 5 of 5, `r98_pipeline_save_second_process` 1 of 1.

### The 18 red files

`red_before_and_after.md` lists them. All are listed as red at the base in `mspv/packaging/docs/REGRESSION_CLASSIFICATION.md`, with the same counts. None is red because of the three places and none is edited by this part.

Two of them, `slide13b_a1_strong_authority` (22 cases) and `slide13b_bc_durable_portfolio_projection` (2 cases), fail in their set-up in the ordered form, so that their cases do not run, before or after. The addendum names both among the files that could move (set A, point 2). By ruling BPS-2 they were run a second time with `SMTP_MODE=dry_run` in front of the ordered form and nothing else changed; that value means that no mail leaves. The logs are in `second_form_smtp_dry_run/`:

| File | Before | After |
|---|---|---|
| `slide13b_a1_strong_authority` | 22 of 22 pass | 22 of 22 pass |
| `slide13b_bc_durable_portfolio_projection` | 2 of 2 pass | 2 of 2 pass |

The run before in this form was made after the edit, on a tree of links under the scratch folder with the store read from its text at `a63b0695`; the working tree was not changed for it (`before_smtp_dry_run_store_at_a63b0695_*.log`). The run after was made in the working tree (`after_smtp_dry_run_*.log`) and once more on the tree of links with nothing read from a copy (`after_smtp_dry_run_tree_of_links_*.log`), so that before and after can also be compared in the same set-up. The value was set in the environment of the run, in front of the ordered command. Neither file moved.

### A file that a run writes

`server/__tests__/wave33_mfc20_crosspillar.test.ts` (set E) writes `server/__tests__/__artifacts__/wave33_mfc20_eventBus.cjs` on every run (`:569`). That file is tracked, so each of the two runs left it changed in the working tree. It was put back after each with `git checkout HEAD -- server/__tests__/__artifacts__/wave33_mfc20_eventBus.cjs`, as the lead wrote, and it is in no commit of this part.

## The swallowed error, as observed

The addendum's section 8, point 8, left the cause under the test runner as a hypothesis unless the builder observed the error. It was observed, on scratch, with Node v20.20.2, before the first edit (`swallowed_error/`):

- `probe.test.ts.txt` makes a card, moves it and adds a line, and reads the two stored tables after each step.
- On the store as it stood (`output_store_unchanged.json`): after the three steps neither `kv_partnerPipeline` nor `kv_partnerPipelineActivities` exists. The same lookup made from the test resolves the name to `server/lib/storePersistenceShim.ts` and then throws.
- On a scratch copy of the store whose three catches record what they catch (`copy_that_records_the_error.diff`, `output_copy_that_records_the_error.json`): each of the three places, at `:2452`, `:2510` and `:2622`, caught `SyntaxError: Unexpected token ')'`. It is thrown where Node's own loader compiles the file that was found (`compileSourceTextModule`, reached from `Module._compile`). The place at `:2622` caught it twice, once for the line that the move makes by itself and once for the line that was added.

So the name is found and the file cannot be read as JavaScript, which is the reading given in the reviews. The token in the message is `)` here; the review that gave this reading quoted `:`. The repair is the same either way.

## The new tests seen failing

`proofs/INDEX.md` has one line for each run. All were made on a tree of links under the scratch folder; the working tree was not changed for any of them. The changed copies are shown as differences against the committed file (`proofs/changed_copy_*.diff`).

| Changed copy of the store | `r98_pipeline_save_store` | `r98_pipeline_save_routes` |
|---|---|---|
| the state at `a63b0695` (all three places as they were) | 0 of 5 pass | 0 of 5 pass |
| place 1 put back alone (deal create) | 2 of 5 pass | 2 of 5 pass |
| place 2 put back alone (plain update) | 4 of 5 pass | 4 of 5 pass |
| place 3 put back alone (activity add) | 3 of 5 pass | 3 of 5 pass |
| control: the store as committed | 5 of 5 pass | 5 of 5 pass |

So each of the three places is held by at least one case of each file. The same two files were also run before the first edit, on the store as it then stood in the working tree (`unchanged_store_*.log`, 0 of 5 each) and on a scratch copy with the three edits (`store_with_the_three_edits_*.log`, 5 of 5 each). This is the "fail before, pass after" of the addendum's section 7, point 2, for the store-level cases.

`r98_pipeline_save_second_process` starts two child processes that run the source files outside the test runner. There the old late lookup works, so this test passes on the old store as well (`unchanged_store_r98_pipeline_save_second_process.log`, 1 of 1); the addendum foresaw this. Its failing run therefore uses a copy of the store with the three stored writes taken out, placed as a real file in a tree of links of its own: 0 of 1 pass, the second process lists no card (`failing_two_processes_stored_writes_taken_out_*.log`). The control on the same tree with the store as committed: 1 of 1. A run of this test made before the edit under the label of the three edits is not kept: the child processes do not read the scratch copy, so it was a second run on the unchanged store.

What the test of two processes does not show: the behaviour of the installed bundle. Both processes run the source files. The restart proof on the built bundle is the release engineer's.

The older case, `cp2775_w3_loops_close.test.ts` (`proofs/older_case_*.log`, and the change itself in `older_case_cp2775_old_form_to_new_form.diff`):

| Form of the test | Store | Result |
|---|---|---|
| old | with the three edits | 21 of 22; the one failed case is the predicted one, at its statement that no row is stored |
| new | with the three edits | 22 of 22 |
| new | as it stood before the edit | 22 of 22 |

## The type check

`type_check/type_check_delta.txt`: the type check of the whole project, through the slot, on the working tree holding the seven files of the commit: 699 lines against 699 at the base (`mspv/preflight/wx/floors/gates_base/tsc.log`). No line is in a file of this part. The six lines counted as added and the six as removed are the same six messages, in three files that this part does not touch, which the type checker prints shortened in another way from run to run.

## What is not here

- The restart proof on the built bundle, the answers of the four addresses on the bundle, the gates of the release and the picture tool (the addendum's section 7, points 3 to 6). They are the release engineer's; this part did not build the bundle and did not run the gates.
- A run of the whole suite. Only the files named above were run, one at a time.
