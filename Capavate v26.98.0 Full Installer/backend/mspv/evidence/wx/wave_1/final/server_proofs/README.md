# Wave 1: each new server test seen failing on one broken input

Release 26.98.0, wave 1 (Managed Founders). Made by the builder of wave 1 on 30 November 2026, for ruling B1-15.

## What was asked

Wave 1 added seven server test files. Their passing runs are in the folder above (`final_r98_*.log`). A passing run does not show that a test would notice a fault. Ruling B1-15 asks that each of the seven is seen to fail once on a broken input of its own subject, on a scratch copy and never in the shared tree.

## The tree

The head was `b3930bda`. Between `fb4ba2db` (the last commit of the wave that changes a product or test file) and `b3930bda` only evidence and documents changed, so the product files and the test files are those of `fb4ba2db`.

The shared tree was not changed for any proof. After the runs `git diff --stat` of the four product files named below was empty.

## The method

For each proof one product file was copied to `/tmp`, one change was made in the copy, and the test file was run alone through the shared slot with a scratch configuration that also lives under `/tmp`:

`ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run --config /tmp/r98_w1/mut_s/vitest.scratch.config.ts <test file> --reporter=json --outputFile=<a file under /tmp>`

The configuration is the repository's own, with two additions:

- a loader step that, when a test or the server asks for the product file under proof, gives the broken copy in its place (proofs 1, 1b, 2, 4, 5, 6 and 7);
- a set-up file that does the same for a test that reads source text from disk (proofs 3 and 3b; that test file reads the source of the server and loads none of it).

No copy of the repository was made; `node_modules` is reached through a link. The four files of the method are kept here with `.txt` added to their names: `method_vitest.scratch.config.ts.txt`, `method_read_scratch_copy.setup.ts.txt`, `method_proof.sh.txt`, `method_to_log.mjs.txt`.

Each test file was first run through the same configuration with nothing broken (the control), and passed in full. The third line of each broken log names the file that was in fact read from the copy during the run.

## The results

| Proof | Test file | The one change in the copy | Unbroken | Broken | A case that fails, and why |
|---|---|---|---|---|---|
| 1 | `r98_founder_confirms_mode_a` | `server/managedFounderRoutes.ts`: the create request no longer refuses Mode A | 12 of 12 pass | 2 of 12 fail | "creating an engagement with Mode A answers 409 FOUNDER_CONFIRMATION_REQUIRED ...": the request was answered with a new engagement instead of the refusal |
| 1b | `r98_founder_confirms_mode_a` | `server/managedFounderStore.ts`: the confirmation of a request into Mode A no longer asks that the founder side confirms | (as proof 1) | 1 of 12 fail | "a request into Mode A stored in the older shape ...: the partner's confirm is refused ...": the partner's confirm was accepted and the engagement reached Mode A |
| 2 | `r98_admin_cannot_confirm_mode_a` | `server/managedFounderStore.ts`: the administrator's override confirms a request into Mode A again | 8 of 8 pass | 3 of 8 fail | "the administrator's override of a request into Mode A answers 409 FOUNDER_CONFIRMATION_REQUIRED ...": the override was accepted and the engagement reached Mode A |
| 3 | `r98_mode_a_callers_scan` | `server/managedFounderRoutes.ts`: the mode request calls the store with Mode A written out | 11 of 11 pass | 1 of 11 fail | "`managedFounderStore.setMode(` is called only in the mode route, after the refusal of Mode A, and with Mode B written out": `server/managedFounderRoutes.ts:362: expected 'A' to be 'B'` |
| 3b | `r98_mode_a_callers_scan` | `server/commsStore.ts`: a second file calls the store's mode change | (as proof 3) | 1 of 11 fail | the same case; the failure names the new caller, `server/commsStore.ts:5678` |
| 4 | `r98_trial_removed` | `server/managedFounderRoutes.ts`: one of the two removed administrator addresses is put back | 10 of 10 pass | 1 of 10 fail | "both addresses answer 404 to an administrator ...": `expected 200 to be 404` |
| 5 | `r98_engagement_create_one_step` | `server/managedFounderStore.ts`: the engagement row is written before the step that holds the other three writes, so the create is made in two steps | 20 of 20 pass | 12 of 20 fail | "the history write throws: ... nothing is stored and nothing is held in memory ...": one engagement was left stored. All twelve cases of a failed write fail the same way |
| 6 | `r98_founder_stops_partner` | `server/managedFounderStore.ts`: the read behind the stop no longer asks whether the engagement is this company's | 19 of 19 pass | 1 of 19 fail | "answers 401 to a person who is not signed in, and 404 ENGAGEMENT_NOT_FOUND ... for an engagement of another company; nothing changes": the stop of another company's engagement was answered 200 and ended it |
| 7 | `r98_acting_for_company_checks` | `server/lib/partnerDelegatedContext.ts`: the read used by Messages ignores the end date of the letter | 17 of 17 pass | 2 of 17 fail | "with a letter whose end date has passed, all four are refused and nothing is written": a request was accepted (the reply was `ok: true` with a conversation). Also "with a letter whose end date cannot be read, the two marks are refused" |

In proof 1 the engagement that was made is Advising (Mode B), because the create passes no level to the store; what the test catches is that a request for Mode A was accepted and not refused. Proof 1b is the broken input that lets an engagement reach Mode A without the founder.

## The files

- `server_proof_<n>_<test file>_unbroken.log` (seven): the control.
- `server_proof_<n>_<test file>_broken.log` (nine): the run on the broken copy.
- `server_proof_<n>_broken_input.diff` (nine): the change, as a comparison of the file in the shared tree with its copy.
- The four files of the method.

Each log has, for every case, `PASSED` or `FAILED`, the full name of the case and, for a failed case, the first line of the failure. The third line says what was read from a copy; the fourth holds the totals and the exit code of the run.

## What this does not prove

- One broken input per test file, two for the first and the third. It is not shown that every case of the seven files fails on a broken input of its own.
- The broken copy takes the place of the product file as the test run loads it. It was not started as a server and no request left the test run.
- Nothing here was run on a database other than the test's own.
