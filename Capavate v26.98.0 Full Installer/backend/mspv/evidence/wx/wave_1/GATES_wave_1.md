# Wave 1 (Managed Founders): the section 6.4 run

Release 26.98.0, branch pricing-l-int. Made on 30 November 2026 by the release engineer, on the last product commit of the wave. The product files are those of fb4ba2db and are the same in every commit since; the checks of steps 1 to 5 were made when the head read 9e9a3ae6. The repository was then restored (record: mspv/evidence/wx/repository_restore/), the same tree is 3cd4f76a, and no file of the product changed. The walkthrough ran after the restore, at head 70f93d13 (the files changed since 3cd4f76a are the six declared-difference files and the picture tool, commit 306bd205, and documents). Every command ran in the foreground; the gate script was called directly and the others through the slot. No request was sent to capavate.com, no credential was written, nothing was written to a live system.

## Verdicts

| # | Check | Result |
|---|---|---|
| 1 | Production build, `slot.sh npm run build` | exit 0. Entry files index-BDYCRbTc.js and index-CZTFHXf6.css. dist/index.cjs sha256 c60a4e7fd53245c8fbb636dcfa1ace3f5d432c5b1b1f411357b321995a24170f |
| 2 | Gate script, compare mode, label wave_1 | last line WX_RELEASE_GATES_OK, exit 0, 2 minutes 21 seconds. Type check 699 errors against 699 on the base, none added in a changed file; protected files 48 of 48 twice; migration chain 298 files, base plus one; the five seed checks of waves D to G equal their logs, wave H passes (152 rows); gates 02, 03, 04, 10, 11 and 12 each read that the difference equals the declared one (26, 98, 1, 12, 24 and 0 lines). Output: gates_wave_1_SUMMARY.txt |
| 3 | Start-up check, `smoke_boot.sh` | last line SMOKE_BOOT_OK, exit 0. Version 26.98.0; ledger 326 applied and 326 on disk, nothing pending, the two agree; migration 0326 made 152 rows, 152 approved, 0 draft |
| 4 | Upgrade rehearsal | last line UPGRADE_REHEARSAL_OK, exit 0. 325 to 326 applied exactly 1, 324 to 326 exactly 2, 322 to 326 exactly 4, each with a production boot, 0 error lines |
| 5 | Wave tests, each file alone | 40 files, 692 cases, 673 pass, 17 fail, 2 skipped (tests_wave_1_summary.txt). The 17 are the two files declared red: mfcrm_gates 3 pass and 14 fail, mfcrm_moneypath 2 pass and 3 fail; each of the 22 cases has the same result and the same first failure line as the builder's record in after/ (0 differences). The 2 skipped are the two waiting cases of r98_guidance_rows_consumed. Counts of every other file equal the hand-over note |
| 6 | Walkthrough, label wave_1, both widths | last line WX_WALKTHROUGH_OK, exit 0, 34 minutes 49 seconds. Both passes WX_PAGES_OK, 0 failures; 0 outside requests; 0 changes sent; both engagements equal before and after each pass; server log 0 error lines. Pictures: mspv/evidence/wx/pictures/wave_1 (see its index in mspv/evidence/wx/pictures/README.md) |
| 7 | Positions, equal mode, run before against wave 1, five comparison screens | WX_POSITIONS_EQUAL_OK, exit 0, 10 records, 0 differences |

## How the evidence was made

- Declared differences. The first gate run was made with placeholder declared-difference files and found exactly what the builder's list in HANDOVER_wave_1.md names: 26 gone lines (gate 02), 92 disappearances and 6 decreases (gate 03), 1 line more (gate 04). Gate 11 found the moved lines of the firm's page, one line gone with the letter box, and the count 105 to 104; gate 10 found the counts: four new client test files, two new components in the founder's dashboard (FounderPartnersCard and FounderPartnerStopWindow), one line moved in partnerDelegatedContext.ts, and the counts of step 0. The six files for wave_1 were then written from the found lines, grouped by the order or ruling each rests on, and the second run read them. The hash-named lines of gate 03 are tied by the builder's table; I did not identify them again.
- Walkthrough list of presses. The create form opened by its button; the founder's window opened by the stop button of a partner and closed with Keep it, at both widths, nothing confirmed. The first, the firm's page, the administrator's panel, the founder's card and the Messages page are pictured in the unpressed pass.
- First walkthrough attempt. The first pass of the first complete attempt ended with 6 failures, not as designed: three elements that the table of 6.4 names from wave 1 are not drawn on this seed, in the run before as well. The lead looked into the first and ruled (option a): in the label wave_1 the three are listed as not shown with a reason and are not required, and no set-up step or account role is changed. Reasons are in the pictures index. The tool change is 7 lines in wx_walkthrough_pages.mjs, commit 306bd205. The run above is the whole run again from the beginning.

## Not proven here

- The second block of the Messages notice has no picture in this walkthrough (reason and proof in the pictures index). The authority line on company 2's dashboard and the blocker list on company 2's engagement have no picture.
- The pictures show where named elements stand on one scratch run, not that a screen reads well. The three reviewers and the lead read them.
- The tests of step 5 are the 40 files named, not the whole suite and not the 83 files of the builder's wide run. The two files declared red were not made to pass.
- The build and the gates were made before the repository restore, as stated at the top. The product and the build are unchanged by it (the sha256 of dist/index.cjs read the same before the walkthrough).
- The clock value of the Billing window does not occur in this run; the lines of the font stylesheet are the same one refused message as in the run before (the pass records count them).

## After the run

The built files under dist/ and server/public/ are put back to the committed ones with git checkout HEAD -- dist server/public; the build of a wave is not committed. Scratch folders of this run under /tmp are removed.
