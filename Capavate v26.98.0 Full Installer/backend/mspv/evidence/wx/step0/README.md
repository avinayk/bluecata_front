# Step 0 of release 26.98.0: what was run, and on which commit

Kept by the builder of step 0. Every run was made alone, through `mspv/tools/slot.sh`, on 30 November 2026 (UTC). The product files of every commit named here are those of release 26.97.0 (commit 5a2f0367) except where a line says otherwise.

## The seed tool builds each earlier set once (commit b069d9df)

Before this commit one build of a set built every earlier set again, and each of those did the same, so the number of builds doubled with every new set. The commit keeps the rows of an earlier set for the length of one build. These files show that no output changed.

| File | What it shows | Tree at the run |
|---|---|---|
| `memory_rows_wave_e.log` | One build of Wave E by the tool without the memory and one by the tool with it: 78 rows each, equal row for row, the same SHA-256 of the rows; 166.2 seconds without, 0.32 seconds with. | commit 5c79b2c4; the seed tool in the tree was the tool of 26.97.0, and the tool with the memory was a copy outside the tree with the content later committed as b069d9df |
| `memory_rows_wave_e.mjs.txt` | The script of that run. It reads only and writes nothing into the tree. | as above |
| `memory_rows_three_sets_and_times.log` | The same comparison for three smaller sets (apiW3 53 rows, pricingL 35, partnerBilling 77), each equal row for row; then the build time of each of the 16 sets with the memory (under 0.3 seconds each); then a trial build of this release's 146 new lines by a copy of the tool outside the tree (146 rows; the last five lines of the log). | commit a97a36e2; tools as above |
| `memory_rows_three_sets_and_times.mjs.txt` | The script of that run. | as above |
| `memory_verify_seed_wave_d.log`, `_e.log`, `_f.log`, `_g.log` | `npx tsx scripts/guidance/verify_seed.mjs --wave waveD` (and waveE, waveF, waveG) with the memory in the tree: every line `pass`, exit 0. Each file is byte for byte the release engineer's log of the same check on the base, `mspv/preflight/wx/floors/gates_base/verify_seed_wave_d.log` (and `_e`, `_f`, `_g`), so the rows and their hashes are the base's. Times: about 3 seconds each (the check of Wave E took about 155 seconds on the base). `git status --short` after the four runs showed no generated file changed. | commit d3e75210 with `scripts/guidance/build_seed.mjs` changed in the working copy to the content committed next as b069d9df; no other tracked file differed |
| `memory_seed_tool_test.md`, `memory_seed_tool_test.json` | `server/__tests__/mspv_w1_g5_guidance_seed_tool.test.ts`, not edited: 9 cases, 8 passed, 1 failed. The second file is the whole report of the run; the first is its table. The table is line for line the table of the base result, `mspv/evidence/wx/base_red/mspv_w1_g5_guidance_seed_tool.test.ts.md`: the same case fails with the same first line at the same place. | as the row above |

Not run: the rebuild command itself (`build_seed.mjs --wave waveG`, `waveF`, `waveE`) at the time of commit b069d9df, because it writes the migration files again and the pictures "before" were being taken from them. `verify_seed.mjs` builds the same rows and compares them with the files in the tree without writing.

## The companion test of the recorded answers (commits f22acc0d and 56b4d41f)

The three logs are under `mspv/evidence/wx/base_red/`.

| File | Run | Tree at the run |
|---|---|---|
| `base_r98_w3_recorded_answers_first_capture_ten_keys.log` | The first capture, with `R98_W3_CAPTURE=1`: case 1 passed, case 2 failed with ten keys and wrote a file of ten entries. That file was removed on the lead's ruling and is not kept. | commit 5c79b2c4, no tracked file changed; the test file and the saved-values file were new and not yet committed |
| `base_r98_w3_recorded_answers.log` | The second capture, after the step for the four receipts answers was written: case 1 passed, case 2 wrote the six entries now committed and failed with those six keys, because the list in the test was still empty, as the method requires. | the same |
| `base_r98_w3_recorded_answers_pass.log` | The run without the capture setting: 2 of 2 passed. It started at 05:57:18 and the commit 56b4d41f was made straight after it. | commit d3e75210; one tracked file differed from that commit, the test itself, `server/__tests__/r98_w3_recorded_answers.test.ts`, and its content at the run is the content committed as 56b4d41f (it was not edited between the run and the commit). The log was new and not yet committed. `scripts/guidance/build_seed.mjs` had been set back to its committed content before the run. |

## The entry of this release in the seed tool, with the check of phrases (commit 0d5020e4)

| File | What it shows | Tree at the run |
|---|---|---|
| `entry_verify_seed_wave_d.log`, `_e.log`, `_f.log`, `_g.log` | `verify_seed.mjs --wave waveD` (and waveE, waveF, waveG) with the new entry and the check of phrases in the seed tool: every line `pass`, exit 0, and each file byte for byte the release engineer's base log of the same check. So the four earlier sets build the rows they built on the base. | commit b069d9df with `scripts/guidance/build_seed.mjs` changed and `server/__tests__/r98_guidance_phrase_check.test.ts` new in the working copy, both with the content of this commit |

| `entry_phrase_check_test.json` | The whole report of `server/__tests__/r98_guidance_phrase_check.test.ts` at that commit: 13 of 13 passed. | the same |
| `entry_seed_tool_test.json` | The whole report of `server/__tests__/mspv_w1_g5_guidance_seed_tool.test.ts`, not edited: 8 of 9, the same failing case as on the base, at the same line. | the same |

No item file of this release and no migration 0326 exists at this commit.

## The check of phrases corrected after its reviews (the commit that adds this section)

What changed: a word now ends where no letter, accent mark or digit follows, in any alphabet; thirty-five rules that end in a noun also match the regular plural of their last word, by one table in the tool; and the test of allowances holds each allowance to a table of key, phrase and the number of the lead's ruling.

| File | What it shows | Tree at the run |
|---|---|---|
| `phrases_corrected_phrase_check_test.json` | The whole report of `server/__tests__/r98_guidance_phrase_check.test.ts`: 13 of 13 passed. | commit af712f93 (the last runs) or b7a1aff6 (the first), which differ from 0d5020e4 only in documents and the picture tool under `mspv/`; `scripts/guidance/build_seed.mjs` and the test were changed in the working copy to the content of this commit, and the release engineer's gate script was being edited by him at the time |
| `phrases_corrected_seed_tool_test.json` | The whole report of `server/__tests__/mspv_w1_g5_guidance_seed_tool.test.ts`, not edited: 8 of 9, the same failing case as on the base, at the same line. | the same |
| `phrases_corrected_verify_seed_wave_d.log`, `_e.log`, `_f.log`, `_g.log` | `verify_seed.mjs` for waveD, waveE, waveF and waveG: every line `pass`, exit 0, each file byte for byte the base log of the same check. | the same |
| `phrases_corrected_all_176_lines.log` | The corrected list run over the 176 lines of the release: the 146 new lines by title and body, and the 30 later versions by the words of their rows in `WX_SCREEN_TEXT.md`, read from the builder's copies outside the tree. 170 lines are tested; the six administrator's lines are exempt and are shown for the record. | the same |
| `phrases_corrected_all_176_lines.mjs.txt` | The script of that run. It reads only. | the same |

## The rebuild of the three earlier sets (run on commit c4756e30)

The proof the chapter names for the edit of the seed tool (section 3.2). It waited for the lead's word, because the rebuild writes the migration files again and the pictures "before" were taken from a bundle that reads them. The word came after the repeated pictures (commit af712f93).

| File | What it shows | Tree at the run |
|---|---|---|
| `rebuild_wave_g_f_e.log` | `build_seed.mjs --wave waveG`, then `waveF`, then `waveE`, each exit 0 (227, 87 and 78 rows), with `git status --short` before the first and after each. No generated file is listed after any of the three: the tool wrote each file again with the bytes it had. | commit c4756e30. Two tracked files not of this builder show as changed in the listings: the release engineer's gate script, which he was editing, and, from the second listing on, the build chapter `WX_PREFLIGHT_BUILD.md`, which the lead was editing during the run. The seed tool writes neither. The log itself is the one new file. |

## The item files and the first generation of migration 0326 (the commit that adds this section)

Eighteen item files with the 146 new lines of the release, each at version 1; the later versions of thirty earlier lines are typed by the waves that own them. The words were lifted from the tables of the six wave files by a script and compared with those tables again, as they stand at commit f9fe2b56, just before this commit: equal.

| File | What it shows | Tree at the run |
|---|---|---|
| `first_generation_wave_h.log` | `build_seed.mjs --wave waveH`: 146 rows, two equal copies of the migration, the list of files it made; then the second generation and the SHA-256 of each generated file before and after it, all equal. | commit c4756e30 at the first generation; the release engineer's commit f9fe2b56, which changes his gate tool and its outputs under `mspv/` and nothing else, came in before the second. The eighteen item files were new in the working copy, and the two tracked files of others named above showed as changed |
| `first_generation_verify_seed_wave_h.log` | `verify_seed.mjs --wave waveH`: every line `pass`, exit 0. 146 rows read back unchanged (29 approved refusals, 117 approved operational records, no draft); 5177 earlier rows untouched; a second application changes nothing. | commit c4756e30 or f9fe2b56, with the item files and the generated files new in the working copy |
| `first_generation_verify_seed_wave_d.log`, `_e.log`, `_f.log`, `_g.log` | `verify_seed.mjs` for the four earlier sets with migration 0326 in the tree: every line `pass`, each file byte for byte the base log of the same check. | commit f9fe2b56 with the files of this commit in the working copy |
| `first_generation_phrase_check_test.json` | The whole report of `server/__tests__/r98_guidance_phrase_check.test.ts`: 13 of 13 passed. Case 13 now reads the eighteen real item files and fails on an empty folder. | the same |
| `first_generation_seed_tool_test.json` | The whole report of `server/__tests__/mspv_w1_g5_guidance_seed_tool.test.ts`, not edited: 8 of 9, the same failing case as on the base, at the same line. | the same |

The identity of the release (version 26.98.0, ledger head 326) is not in this commit; it is the release engineer's. Until it is in, the pinned list of migrations (`server/__tests__/helpers/mspvReleasePin.ts`) ends at 0325 while the folder ends at 0326.

## The readers widened to the new fallback files (the commit that adds this section)

`client/src/lib/partnerWorkspaceText.ts` takes one import more, the new key type in its union, and the new partner file last in its merge. `client/src/components/RemoveRecordDialog.tsx` takes two imports more and the new administrator and partner files last in its two merges. Nothing else in either file changes.

| File | What it shows | Tree at the run |
|---|---|---|
| `readers_r97_partner_text_test.json` | The whole report of `client/src/lib/__tests__/r97_partner_text.test.tsx`, not edited: 15 of 15 passed. No key of 26.97.0 has a later version in the new file yet, so every fallback that test compares is still the wording of 26.97.0. | commit 64979eaf, and 6c7e9a89 from the third run on, each with the two readers changed in the working copy to the content of commit c4cde504. Against 842a9774 these two commits and the one between change documents and the picture tool under `mspv/` and nothing else |
| `readers_ux96_partner_text_test.json` | The whole report of `client/src/lib/__tests__/ux96_partner_text.test.tsx`, not edited: 17 of 17 passed. | the same |
| `readers_ss96_remove_record_dialog_test.json` | The whole report of `client/src/components/__tests__/ss96_remove_record_dialog.test.tsx`, not edited: 115 of 115 passed. | the same |

## The tests of the stored lines (the commit that adds this section)

Three new test files, two earlier test files told about migration 0326, and the corrections ruled under B0-16: two fixtures in case 4 of the phrase test, an empty list of allowances refused in case 13, and the comment above the merge in the confirmation window made true again.

Every run was made alone through the slot between 07:30 and 07:35 (UTC), on commits c4cde504 to 63beabdd with the files of this commit in the working copy. The commits of others in that span are documents and, last, the release identity (version 26.98.0, ledger head 326), which no test file below reads.

| File | What it shows |
|---|---|
| `stored_lines_r98_guidance_rows_test.json` | `server/__tests__/r98_guidance_rows.test.ts`, new: 6 of 6. Run again after one type in the file was corrected (see the type check below). |
| `stored_lines_r98_guidance_upgrade_test.json` | `server/__tests__/r98_guidance_upgrade.test.ts`, new: 3 of 3. |
| `stored_lines_r98_partner_text_test.json` | `client/src/lib/__tests__/r98_partner_text.test.tsx`, new: 16 of 16. Three of its cases hold a line stored without a title: the module holds it so, and the reader draws it as its body, from the fallback and from an approved record. |
| `stored_lines_r97_guidance_rows_consumed_test.json` | `server/__tests__/r97_guidance_rows_consumed.test.ts`, with 0326 added to its list of seeds: 19 of 19. |
| `stored_lines_ux96_guidance_rows_consumed_test.json` | `server/__tests__/ux96_guidance_rows_consumed.test.ts`, with the keys of 0326 added to its later keys: 17 of 17. |
| `stored_lines_phrase_check_test.json` | `server/__tests__/r98_guidance_phrase_check.test.ts` with the corrections of B0-16: 13 of 13. Both new fixtures of case 4 passed without a change to the tool. |
| `stored_lines_ux96_guidance_rows_test.json` | `server/__tests__/ux96_guidance_rows.test.ts`, not edited: 7 of 7. |
| `stored_lines_r97_guidance_rows_test.json` | `server/__tests__/r97_guidance_rows.test.ts`, not edited: 11 of 11. |
| `stored_lines_r97_guidance_upgrade_test.json` | `server/__tests__/r97_guidance_upgrade.test.ts`, not edited: 7 of 7. |
| `stored_lines_ss96_remove_record_dialog_test.json` | `client/src/components/__tests__/ss96_remove_record_dialog.test.tsx`, not edited, after the comment in the window was changed: 115 of 115. |
| `stored_lines_type_check_delta.txt` | The type check of the whole project and its comparison with the base log: 699 errors, the base has 699; no error is new, in a changed file or elsewhere. The first run of this check showed five new errors, all in the new file `r98_guidance_rows.test.ts` (one helper took a parameter type its rows did not fit). The type was corrected, the check and the test were run again, and this file is the second run. |

## The three new tests seen failing, and the companion test run with the identity in (the commit that adds this section)

Rulings B0-20 and B0-24. Before the failing runs three test files were corrected as the review asked: `r98_guidance_upgrade.test.ts` now reads what it expects of the host (key, version, audience, kind, words, reason, each line approved) from the item files and not from the migration it applies, and makes its scratch folder under the system's temporary folder, removed in every case; `r98_guidance_rows.test.ts` names a line the migration has lost by its key before it compares counts; `r98_partner_text.test.tsx` names the line in the three assertions on the line stored without a title.

Then each new test was seen failing once for its own reason. One script, run under the slot, saved one file, changed one stored line in it, ran one test file and put the file back before it gave up the slot, so no other run could read the changed file. After the three runs `git diff` shows the migration and the fallback file as committed.

| File | What it shows |
|---|---|
| `seen_failing_runs.txt` | The output of the three runs (the change, the test's exit code 1, the file restored), the change of each in words, and `git status --short` at the end: no product file is listed. |
| `seen_failing_r98_guidance_rows_test.json` | One word of the body of `partner.workspace.crm.intro` changed in the migration: 4 of 6. Two cases fail, each naming the key: the words of the migration against the item file, and the fallback file against the migration. |
| `seen_failing_r98_guidance_upgrade_test.json` | The statement of `partner.workspace.crm.intro` left out of the migration: 0 of 3. The first case and the plain upgrade fail naming `partner.workspace.crm.intro|1` as a line of the item files that the file does not hold and the upgrade did not add; the third case fails on its count. |
| `seen_failing_r98_partner_text_test.json` | `partner.workspace.vehicle.reports.download` given a title in the fallback file: 14 of 16. Two cases fail, each naming the key: the title is not absent, and the line is drawn with that title and not as its body. |
| `passing_again_r98_guidance_rows_test.json`, `passing_again_r98_guidance_upgrade_test.json`, `passing_again_r98_partner_text_test.json` | The same three files after the change was taken back: 6 of 6, 3 of 3, 16 of 16. |
| `seen_failing_type_check_delta.txt` | The type check after the three test files were corrected: 699 errors, the base has 699, no new error. |
| `identity_in_r98_w3_recorded_answers_test.json` | `server/__tests__/r98_w3_recorded_answers.test.ts`, not edited, run without the capture setting with migration 0326 and the release identity in the tree: 2 of 2. The run started at 07:39:22 (UTC). |

Tree at the runs: commits 8e8d77c8 to 81dd082d, with the three corrected test files in the working copy as committed here (the companion test ran before they were corrected; it reads none of them). Against 85c7e55e those commits change documents and the release engineer's tools and outputs under `mspv/`, and no other file.

A first trial of the three failures was made a few minutes earlier, before the review named the change to make for each (a key changed to one an earlier seed holds, for the upgrade test; a line left out of the fallback file, for the reader test). Each failed naming its line. Its reports were replaced by the ones above and are not kept.

## The two earlier test files that were edited: the run of each before the edit

Commit 85c7e55e edited `server/__tests__/r97_guidance_rows_consumed.test.ts` and `server/__tests__/ux96_guidance_rows_consumed.test.ts`. Neither was run alone by this builder before the edit, and the kept record of this release's base holds no run of either: they are not among the red files under `mspv/evidence/wx/base_red/`, and the gates of the base do not run them. The nearest records are these.

| File | Nearest record | What it is |
|---|---|---|
| `r97_guidance_rows_consumed.test.ts` | `mspv/evidence/ww/release/notes/RELEASE_TESTS_SUMMARY.md`, line 5 | The regression sweep of 26.97.0 by its release engineer, on head c4b03fa6, 29 November 2026: this file 19 tests, all passed. It is a sweep of 909 files, not a run of the file alone, and its raw logs were removed. The file was not changed between that head and the edit. After the edit: 19 of 19 (`stored_lines_r97_guidance_rows_consumed_test.json`). |
| `ux96_guidance_rows_consumed.test.ts` | `mspv/evidence/wv/regression_sweep/RESULTS.tsv`, line 389 | The regression sweep of 26.96.0, on head b91e2555: 17 passed, none failed, none skipped. That is the file before 26.97.0 changed it for migration 0325 (commit 7960d4ec). The sweep of 26.97.0 on head c4b03fa6 ran the file as 26.97.0 left it, and the file is not in that sweep's red list (`mspv/evidence/ww/release/notes/REGRESSION_RED_LIST.md`), but no record holds its count there: the summary lists the green files of that release by name only for the files named r97_. After the edit: 17 of 17 (`stored_lines_ux96_guidance_rows_consumed_test.json`). |

## The protected-file check, kept for the hand-over note

| File | What it shows |
|---|---|
| `handover_protected_files_check.log` | `bash scripts/sacred_check.sh` on tree 4991889c, which holds every commit of this builder up to 88e25984: 48 of 48 files match, exit 0. Asked for by ruling B0-26. |

## The test that every stored line is read by a page (commit 1dd22164, changed by bf7845c3 for ruling B0-30 and by the commit of ruling B0-39)

Rulings B0-28, B0-29, B0-30 and B0-39. `server/__tests__/r98_guidance_rows_consumed.test.ts` holds a list of built parts and a table that are empty in step 0, so in the tree it holds two cases that pass over nothing and two that are skipped until all seven parts are built. What the file can do was therefore shown on a scratch folder under the system's temporary folder: one copy of the test file with a list and rows written in, links to the folders of the tree, and made-up pages. No file of the tree was changed.

Ruling B0-30 changed two things in the file. The last waiting case no longer starts from the table: it reads every source file of the product by itself (`client/src`, `server`, `shared`; tests and generated files left out) and requires a row for every key of migration 0326 a file holds, so a file with no row is seen. The rule of the names in braces now finds both ways a page reads a line (the reader of `usePartnerText`, and `interpolate(guidanceBody(...), { ... })` or `guidanceTitle` on a page that calls `useGuidance`), and requires each name as a property of that name in the values the call passes. The ten runs of commit 1dd22164 were made again on the changed file and ten were added.

Ruling B0-39 changed two smaller things. A call that reads a line is found also when space or a line break stands between a name and its bracket and when its key is in single quotes, so a correct call written that way is not held and a wrong call beside a right one is not missed. The last waiting case also reads the plain script files of the product (`.js`, `.jsx`, `.mjs`, `.cjs`) and finds a key written inside the brackets of a text template; it leaves out `server/public`, where the build writes the built pages. The twenty runs of commit bf7845c3 were made again on the changed file, with the same made-up files and the same results, and seven were added. The files below are those of the twenty-seven runs; the reports as they stood before are in the history of commits 1dd22164 and bf7845c3.

| File | What it shows |
|---|---|
| `consumed_r98_guidance_rows_consumed_test.json` | The file as committed, run alone in the tree: 2 passed, 2 skipped, none failed. |
| `consumed_scratch_runs.txt` | The twenty-seven runs on the scratch folder in one table, then for each run its exit code, the difference between the copy and the committed file, and the made-up files. |
| `consumed_scratch_A_test.json` | One part built and one row, the real page `PartnerManagedFounders.tsx` with a key it does not read: fails, and both failing cases name the key. |
| `consumed_scratch_B_test.json` | One row of each of the three kinds, every key read: 5 passed, 2 skipped. |
| `consumed_scratch_C_test.json` | The same three rows, each with one key its file does not read: each case names its key and the last case names all three. |
| `consumed_scratch_R1_test.json`, `consumed_scratch_R2_test.json`, `consumed_scratch_R3_test.json` | The three rules of a page's case, each failing alone: a key passed and never drawn, a key no seed holds, a name in braces for which the call passes no values. |
| `consumed_scratch_R4_test.json` | New. The reader of `usePartnerText` with `{ other: type }` for a line with `{type}`: fails, because the word is there and the property is not. |
| `consumed_scratch_S1_test.json` | A row that names a key migration 0326 does not hold: the first case names the row and the key. |
| `consumed_scratch_G1_test.json` | New. Two made-up pages that call `useGuidance` and read their lines with the helpers, as the Billing and the referral pages are planned to: the key by a constant, the key as written, a call over several lines, `interpolate` and `interpolateGuidance`. 4 passed, 2 skipped. |
| `consumed_scratch_G2_test.json`, `consumed_scratch_G3_test.json`, `consumed_scratch_G4_test.json` | New. The same pages failing, each alone: `{ other: cycle }` for `{cycle}`; the helper call not inside `interpolate`; one of the three counts left out. Each failure names the page, the key and the name. |
| `consumed_scratch_T1_test.json`, `consumed_scratch_T2_test.json` | New. A line stored without a title and with three names in its body, read by a call for its title in both ways (`t.title(...)` and `interpolate(guidanceTitle(...), ...)`): passes with the three names, and fails on both pages with one name left out. |
| `consumed_scratch_D_test.json` | All seven parts built and one made-up page that reads all 146 keys with the helpers: 5 passed, none skipped. The two waiting cases run and pass; the second reads the source of the whole product through the links, so it also shows that no file of the product at that commit holds a key of 0326 as written. |
| `consumed_scratch_all_keys_page.txt` | New. The made-up page of run D, whole (446 lines). |
| `consumed_scratch_E1_test.json` | The first waiting case failing alone: a key that stands in no row. |
| `consumed_scratch_E2_test.json` | The second waiting case failing alone: a second page with a row, which passes a key its row does not give it. |
| `consumed_scratch_E3_test.json`, `consumed_scratch_E4_test.json`, `consumed_scratch_E5_test.json` | New. The second waiting case failing alone on what it could not see before: a second page with no row at all that passes a key another page's row covers; a file of the server with no row that holds a key in single quotes and passes it to no reader; a page with a row for one reader that passes another key to a second reader. Each failure names the file and the key. |
| `consumed_scratch_W1_test.json` | New with B0-39. Two made-up pages whose calls are all written with space or a line break before the bracket and with the key in single quotes, in both ways a page reads a line: 4 passed, 2 skipped. |
| `consumed_scratch_W2_test.json`, `consumed_scratch_W3_test.json`, `consumed_scratch_W4_test.json` | New with B0-39. The same pages, each with a good call beside a wrong one: a wrong call with space on the first page; a wrong call with space after `interpolate` and after `guidanceBody` on the second; a wrong call with its key in single quotes on both. Each failure names the page, the key and the name. |
| `consumed_scratch_J1_test.json` | New with B0-39. All seven parts built, and two plain script files with no row (`.jsx`, `.mjs`) that hold a key: only the second waiting case fails, naming both files. |
| `consumed_scratch_J2_test.json` | New with B0-39. Two files with no row whose key stands only inside the brackets of a text template, one of them inside a template inside a template: only the second waiting case fails, naming both files. |
| `consumed_scratch_J3_test.json` | New with B0-39. Five plain script files that hold a key and are not source of the product, or hold it only in comments (a built page under `server/public`, a test, a generated file, a file in a folder of tests, a file that names the key in comments only): 5 passed, none skipped. |
| `consumed_scratch_W1_before_test.json`, `consumed_scratch_J1_before_test.json`, `consumed_scratch_J2_before_test.json` | New with B0-39. The runs W1, J1 and J2 on the test file as commit bf7845c3 holds it: W1 fails (the correct pages are held), J1 and J2 pass (the files are not seen). They show that the three runs tell the two forms of the file apart. |
| `consumed_type_check_delta.txt` | The type check of the project with the changed file: 699 errors, the base has 699, no error added in a changed file and none in the test file. Seven messages in three files nobody changed are worded differently from the base log; the file says what is known about them and about the exit code. |
| `consumed_protected_files_check.log` | `bash scripts/sacred_check.sh` with the files of the commit of ruling B0-39 in the working copy: 48 of 48 files match, exit 0. |

Tree at the scratch runs: the product as commit dbc3fee6 holds it, with the test file as committed with this section. The builder of wave 1 was at work in the tree, so the scratch folder held a link to each file of `client/src`, `server`, `shared` and `migrations` and, for each file the working copy held differently from that commit, the file as the commit holds it; `consumed_scratch_runs.txt` lists those files. Commit dbc3fee6 differs from bf7845c3 in documents, reviews and tools only. Tree at the run in the tree and at the type check: commit ca6ac781 with the working copy as it then stood, wave 1's unfinished work included; the run in the tree reads no page while the table is empty.

## Four names in braces renamed (the commit that adds this section)

Ruling B0-31. The first gate run of step 0 was red on one gate: the check against internal wording on screens (`scripts/lint/internalLanguageFence.ts`) read four names in braces of the line `partner.workspace.add_company.recipient_warning` as internal words, because each had an underscore inside it, and its count rose from 105 to 109. The four names are now two words joined with a capital: `{reviewedEmail}`, `{reviewedName}`, `{recordedEmail}`, `{recordedName}`. The sentence around them is unchanged. Nothing was added to the check's list of exceptions. The item file `WH-w5_workspace_pages.json` was changed in that one line, migration 0326 was generated again (both copies, the manifest and the partner fallback file each change in one line; the other four generated files keep their bytes), and `client/src/lib/__tests__/r98_partner_text.test.tsx` was changed where it names the four.

| File | What it shows |
|---|---|
| `names_fence_on_one_file.txt`, `names_fence_on_one_file.ts.txt` | Before anything was changed: the check's own function (`scanFile`, with its own catalogue) run on two copies of the generated partner fallback file made under the system's temporary folder. As generated then: 4 flagged, the four names, on the line of this key. With the four names renamed: none flagged. The second file is the small program that made the run. |
| `names_generation_wave_h.log` | `build_seed.mjs --wave waveH` with the changed item file: 146 rows, two equal copies. The SHA-256 of each generated file before and after: the two copies of the migration, the manifest and the partner fallback file change, the other four do not. Then the generation once more: every file keeps its bytes. |
| `names_verify_seed_wave_h.log` | `verify_seed.mjs --wave waveH`: every line `pass`, exit 0; 146 rows read back unchanged, 5177 earlier rows untouched, a second application changes nothing. |
| `names_verify_seed_wave_d.log`, `_e.log`, `_f.log`, `_g.log` | The same check for the four earlier sets: every line `pass`, exit 0, each file byte for byte the base log of the same check. |
| `names_lint_internal_language_fence.log`, `names_lint_internal_language_fence.exit` | `npm run lint:internal-language-fence`, the command the gate runs, on the regenerated files: 105 lines in 32 files, exit 1, as on the base. Apart from the three heading lines that `npm` prints and the time in the last line, the log is the base log `mspv/preflight/wx/floors/gates_base/lint_internal_language_fence.log` line for line. The gate itself (the release engineer's tool) was not run by this builder. |
| `names_first_run_r98_partner_text_test.json` | The first run of `r98_partner_text.test.tsx` after the names were changed in it: 15 of 16. The case "are filled in the bundled wording of this release" failed, and the fault was in the test: the page had filled the four names, and the test's own small function that fills a sentence for the comparison read lower-case names only. That function now reads names with the pattern of the reader itself (`shared/guidanceKeys.ts:78`). |
| `names_r98_partner_text_test.json` | The same file after that correction: 16 of 16. The case "are filled in the bundled wording of this release" draws the line through the real reader with the four new names passed and requires that no brace is left, so the reader fills the new form. The case of an approved record uses another line and does not show these four names. |
| `names_r98_guidance_phrase_check_test.json` | `server/__tests__/r98_guidance_phrase_check.test.ts`: 13 of 13. |
| `names_mspv_w1_g5_guidance_seed_tool_test.json` | `server/__tests__/mspv_w1_g5_guidance_seed_tool.test.ts`, not edited: 8 of 9, the same failing case as on the base, with the same message. |
| `names_r98_guidance_rows_test.json`, `names_r98_guidance_upgrade_test.json` | The migration, its copy, the item files, the manifest and the fallback files held to one another: 6 of 6. The upgrade from a database of 26.97.0: 3 of 3. |
| `names_r97_guidance_rows_test.json`, `names_r97_guidance_upgrade_test.json`, `names_r97_guidance_rows_consumed_test.json` | The three tests of the stored lines of 26.97.0: 11 of 11, 7 of 7, 19 of 19. |
| `names_ux96_guidance_rows_test.json`, `names_ux96_guidance_rows_consumed_test.json` | The two of 26.96.0: 7 of 7, 17 of 17. |
| `names_ss96_remove_record_dialog_test.json`, `names_r97_partner_text_test.json`, `names_ux96_partner_text_test.json` | The three older tests of the readers: 115 of 115, 15 of 15, 17 of 17. |
| `names_compare_items_with_wave_tables.txt`, `names_compare_items_with_wave_tables.py.txt` | The words of all 146 lines of the item files compared with the tables of the six wave files, after the lead changed the wave file for this ruling: 146 equal, none different. The second file is the script. It is not a test in the tree. |
| `names_type_check_delta.txt` | The type check of the project: 699 errors, the base has 699, no new error. |
| `names_protected_files_check.log` | `bash scripts/sacred_check.sh`: 48 of 48 files match, exit 0. |

Each test file was run alone under the slot, one after the other. Tree at the runs: commits ceae5472 to 6895d17f, which differ from one another in documents and review files under `mspv/` only, with the files of this commit in the working copy. The working copy also held this builder's change to `server/__tests__/r98_guidance_rows_consumed.test.ts` for ruling B0-30, which is not part of this commit; that file was not run here and is reported with its own commit.

Not shown here: the gate of the release engineer run again; the page that passes the four names (wave 5 builds it); the names in the documents, which their authors changed.
