# The comparison tool for the stored lines (rulings L-85 and L-86): what was run

The tool is `mspv/tools/wx/wx_guidance_compare.py` with its self-test `mspv/tools/wx/wx_guidance_compare_selftest.py`. It was first committed as `79957d4e` and corrected in `f4022195` on the lead's order, after the final reading of reviewer A (`mspv/preflight/wx/docs_review/FINAL_REVIEW_A_v26.98.0.md`, findings 1 and 7). Every file in this folder is from the corrected tool, `f4022195`; the files of the first version are in git under `f7e5e41f`. No product file was changed. Nothing here was run on a server, and no request was sent to any host. Each statement below is marked: read in the code, taken from a log in this folder, or inferred.

## What the correction changed (read in the code)

1. The forms after the install, `post` and `post-direct`, are not run without `--before`. Without it the command line is refused: nothing is compared, the exit code is 2, the last line begins `WX_GUIDANCE_NO_RUN`, and no OK word is printed anywhere in the output. There is no seed-only mode. With it, three things must all hold: (a) the capture after the install against the seed files, as before; (b) the capture before is another directory and another capture, of the same route, named by the capture after, and passes the form before the install on its own rows (`pre-325` for `post`, `pre-324` for `post-direct`; `--rehearsal` applies to it); (c) every row of the capture before is unchanged in the capture after, and the new rows are exactly the seeded rows of the route by id, none more and none fewer.
2. Every capture holds `request_index.json`, written by whoever saves the answers. It ties each saved answer to its prefix, the exact request (`GET`, `key` and `limit=2000` and nothing else), the HTTP status, and the size and SHA-256 of the file, and it names the stage, the route, the ledger and, after the install, the capture before. A capture without it is refused. A status that is not the integer 200 is a stop wherever it is stored, in the index or inside a saved answer; before the correction a status written as text passed.
3. A wrong command line prints the usage lines only, not the whole header, so no OK word stands in its output.

Unchanged: the stops at 2,000 rows and at exactly 500 rows, `--rehearsal`, the four OK words, `WX_GUIDANCE_FAIL`, `WX_GUIDANCE_STOP`.

## The files

| File | What it is |
|---|---|
| `selftest.log` | the self-test run on the files of `f4022195`: 116 cases, last line `WX_GUIDANCE_SELFTEST_OK 116 of 116 cases met`, exit 0. A second run was byte-equal (not kept) |
| `changed_copies.txt` | the self-test run against 69 changed copies of the tool and 2 changed copies of the self-test, each changed in one place (one in two). On every copy at least one case was no longer met, and every one of the 116 cases was shown not met on at least one copy. The copies were made under `/tmp` and are removed |
| `own_states_output.txt` | the tool's own output for the cases in which a form is run on its own state or on the rehearsal database, and for the cases without a capture before, taken from a run of the self-test with `--show` |
| `prefixes.txt` | the form `prefixes`: the nine requests to save, with a file name for each |
| `live_readings_pre324.txt` | the form `pre-324` on the two readings of the live site on record: both refused, `WX_GUIDANCE_STOP`, one reason each, exit 3 |

## What the self-test shows (log: `selftest.log`)

A case is met when the tool ends as the case expects. The 116 cases met their expected results. Not every case is a failing one: 8 cases expect an OK word; 40 are changed inputs for which the expected end is `WX_GUIDANCE_FAIL`, 61 expect `WX_GUIDANCE_STOP` and 5 expect `WX_GUIDANCE_NO_RUN`; 2 are checks of the self-test's own states (the list of prefixes, and the same rows on both routes). That each case can be not met is shown separately, in `changed_copies.txt`.

- Each form ends with its own word on its own state: `pre-324` on the rows of a server at 26.96.0, `pre-325` on those of 26.97.0, `post` and `post-direct` on the capture after the install with the capture before it. A second capture after the install (after the second start) passes against the same capture before. The rows after the install are the same on both routes.
- The cases the lead ordered: `post` and `post-direct` without `--before` are refused with no OK word; the capture after the install given as its own capture before is refused, as the same directory, under a link, as a plain copy, and as a copy whose index is rewritten to say "before" (that one ends with `WX_GUIDANCE_FAIL`, because it already holds the rows the route installs); the wrong starting route is refused by the index, and where both indexes are written to agree with the form, by the rows; one seeded row missing and one extra row each end with `WX_GUIDANCE_FAIL`.
- Each form ends with `WX_GUIDANCE_FAIL` on rows that are not its own, where the index says what the form asks for, so the rows decide.
- One line stored by hand, one missing row, one changed body, title, status or author, and one row changed since the capture before are each named.
- The index: a missing index, an index that is not JSON, each field in a wrong form, a status of 403 or 500, a status written as text, as 200.0 or as true, a request filtered by status or by audience, with another limit or with none, for another prefix, a file outside the capture, a size or SHA-256 that is not the file's, two requests for one prefix and a request for an unknown prefix each end with `WX_GUIDANCE_STOP`.
- The saved answers: 2,000 rows, exactly 500 rows, a missing answer, an answer without one of its fields, the rows of another prefix, a refusal, a wrapped answer whose status is 403 or is not an integer, an answer with neither `ok` nor a status, and a seed file that is not its manifest's each end with `WX_GUIDANCE_STOP`.

## The readings of the live site on record (log: `live_readings_pre324.txt`)

Neither is accepted by the corrected tool, and the rule was not weakened for them.

- `mspv/evidence/wx/live/` (30 November 2026): summaries the reader wrote, no index.
- `mspv/evidence/wx/live/pre_install_guidance_20261201/` (1 December 2026): nine whole answers, no index. The first version of the tool ended with `WX_GUIDANCE_PRE_324_OK` on it (the output kept in that folder is the lead's, not this builder's). The corrected tool stops on it, because nothing in the capture says which request each file answers. The reviewer did not find those answers wrong; the reading has to be repeated with an index before the clearance.

## Two things the self-test brought out (unchanged from the first version)

1. The two hand-over archive lines. Read in the code: migration 0290 holds version 1 of `handover.export.ledger_unavailable` and of `handover.export.tax_unavailable` as drafts. Taken from a log on record: the live site holds both approved (`mspv/evidence/wx/live/r05_guidance_handover_export.json`). So on a rehearsal database made from the migration files alone the forms end with `WX_GUIDANCE_FAIL` and name these two rows unless `--rehearsal` is given; with it each is named in a line that begins `NOTE`. After the correction this holds for `post` and `post-direct` too, through the capture before. The switch is not for a reading of the live site.
2. The count of rows. The state the self-test builds for 26.96.0 holds 140 rows under `partner.workspace.` and 7 under `handover.export.`, the counts the live readings of 30 November 2026 gave.

## What was not checked

- No form of the corrected tool was run on answers saved from a real server. The release engineer runs all forms in the install rehearsal with his tool, which writes the index.
- The tool cannot check that the request written in an index is the request that was sent. It checks that the index is whole and agrees with the files and with the form; the rest is the word of whoever wrote the index.
- Whether a real server changes a seeded row after the runner has inserted it was not looked for; the forms after the install compare every column, so the rehearsal will show it.
- The effective words a reader is given for a line are not worked out by the tool.
- A prefix that has to be split after an answer of 2,000 rows cannot be read by the tool.
- After the install an earlier version is allowed and not required by (a); through (c) it must be what it was in the capture before.
