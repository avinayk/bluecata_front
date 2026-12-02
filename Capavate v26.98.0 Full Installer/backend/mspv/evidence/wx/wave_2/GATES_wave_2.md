# Wave 2 (vehicles, listing requests, wound-down notes): the section 6.4 run

Release 26.98.0, branch pricing-l-int. Made on 30 November 2026 by the release engineer, on head 58d04abe. The last product commit of the wave is 72661287; the commits after it hold evidence and documents only. When the walkthrough ran the head read 39ad76d9; the commits between 58d04abe and 39ad76d9 are the builder's evidence (8f6db315) and the lead's commit of the three reviews and the corrected hand-over note, so no product file and no test moved, and the sha256 of dist/index.cjs read the same before and after the walkthrough. Every command ran in the foreground; the gate script was called directly and the others through the slot. No request was sent to capavate.com, no credential was written, nothing was written to a live system. The seed was not changed in any role.

## Verdicts

| # | Check | Result |
|---|---|---|
| 1 | Production build, `slot.sh npm run build` | exit 0, 38 seconds. dist/index.cjs sha256 f6bcd4d66326951c5e917c295989a6114a8f0220616fb5f50cd3e44662cd5838 |
| 2 | Gate script, compare mode, label wave_2 | last line WX_RELEASE_GATES_OK, exit 0, 2 minutes 8 seconds. Type check 699 errors against 699 on the base (4 added and 4 removed, none in a changed file); protected files 48 of 48 twice, nothing else seen there (B0-42); migration chain 298 files, base 297 plus one; seed checks of waves D to H pass (wave H 152 rows). Gates 02, 03, 04, 10, 11 and 12 each read that the difference equals the declared one (26, 105, 1, 18, 32 and 0 lines). Output: gates_wave_2_SUMMARY.txt, gates_wave_2_console.txt |
| 3 | Start-up check, `smoke_boot.sh` | last line SMOKE_BOOT_OK, exit 0. Version 26.98.0; ledger 326 applied and 326 on disk, nothing pending; first start data-ops: the new step applied with 0 rows touched, applied=6 already=0 failed=0. Output: smoke_boot_console.txt |
| 4 | Upgrade rehearsal | last line UPGRADE_REHEARSAL_OK, exit 0, 2378 PASS lines, 0 FAIL. Shape K now reads applied=3 already=3 failed=0 and the new step recorded with 0 requests read (see the tool change below). Output: upgrade_rehearsal_console.txt |
| 5 | Install step on rows R1 to R5 (acceptance 6, 13, 14), `wx_wave2_install_step.sh` | last line WX_INSTALL_STEP_OK, exit 0, 48 checks passed, 0 failed. First start: the step touched 3 rows, skipped 0, applied=1 already=5 failed=0, 3 audit rows with actor data-op:r98-01; second start: no line, applied=0 already=6 failed=0; the administrator's list holds only the control request after both starts; the audit-log page far past the end answers total 3, count 0. Output: install_step_console.txt |
| 6 | One line in cp2775Schema (B2-3), `wx_cp2775_check.mts` | last line WX_CP2775_OK, exit 0, 7 checks. On an installed database the check changes no byte, no table, no index and no row; inside a transaction that is taken back the table is gone afterwards and the next call outside a transaction makes it again. Output: cp2775_one_line_check.txt |
| 7 | Wave tests, each file alone | 49 files, 778 cases, 698 pass, 57 fail, 23 skipped (tests_wave_2_summary.txt). 19 files are red or exit non-zero; every one equals the builder's log (or wave 1's log) case by case and by first failure line, 0 differences. The two files declared red are equal: wave191_round_and_vehicle_currency 5 of 7 and wave193_spv_totals_and_patch_refusal 9 of 14. The six new test files pass in full |
| 8 | Walkthrough, label wave_2, both widths, managed seed | last line WX_WALKTHROUGH_OK, exit 0, about 35 minutes. Both passes WX_PAGES_OK, 0 failures; 0 outside requests; 0 changes sent; both engagements equal before and after each pass; server log 0 error lines. Pictures: mspv/evidence/wx/pictures/wave_2 (index in mspv/evidence/wx/pictures/README.md). Output: walkthrough_wave_2_console.txt |

## What the pictures of the wave show

- V1 (wound down, not managed): the Transfers tab draws the note that a transfer can no longer be recorded and no add control; the LPs tab, the Distributions tab and the older vehicle page (commit, capital call and distribution forms) each draw the money note.
- V2 (wound down, second waterfall): after one press on the Distributions rail of the Administration tab the distribution form draws the money note. The record is pressed_v2_rail_distributions at both widths.
- V3 (open, the control): the add control is drawn and none of the new notes is drawn on any of the four screens. The tool now reads that as a failure if one is drawn.
- At 360 pixels the notes sit inside the window (right edge 323) and the records show no sideways overflow.

## Not shown by the seed

- The message after a close with a withdrawn request (acceptance 7 and 8 name it). The seed has no open vehicle with a waiting request, and the button that closes a vehicle writes data; the listing-request table is empty on the seed. It is proven by the test r98_close_wind_down_message (6 of 6), not by a picture. The lead said not to change the seed's roles for it and I did not.
- A wound-down managed (Delaware LP) vehicle. The seed makes the managed vehicle open only; V1 and V2 are wound down and not managed. The money notes and the Transfers note of a managed vehicle are therefore covered by the tests, not by a picture.
- The three elements listed since wave 1 stay listed as not shown, each with its reason, in this label (B1-18): audience-pending-owner-decision on partner_messages (the server gives the list of undecided rules only to an account whose role is partner; the seeded managing partner's role is founder), founder-handover-authority- on company 2's dashboard and mf-sob-blocker on company 2's engagement (not drawn for that company's state). The second Messages block has no picture; r98_messages_notice_words proves its words.

## Declared differences

The seven lines of the restyle guard (gate 03), all read as "paired ADDED in same file and tag, CHANGED", are mapped in final/guard_restyle_expressions_changed.txt and accepted by the lead: SpvDetailTabs.tsx (the transfer form replaced by the note on a wound-down vehicle), AdministrationTabShell.tsx, DistributionPanel.tsx, PartnerSpvDetail.tsx (the LP commit form), and PartnerShell.tsx (the capital call form and the distribution form, two lines). No other line differs. Gate 10 moved by counts and one baselined line pair in spvEngineStore.ts (6112 and 6223 to 6196 and 6307); gate 11 moved four lines of DistributionPanel.tsx by one or two lines. The files are mspv/preflight/wx/floors/allowed/gate02, 03, 04, 10, 11 and 12 with the ending .wave_2.txt (each holds the wave 1 lines and the wave 2 lines; the first run found empty lines in three of them, which I removed).

## Tool changes (named for the record)

- mspv/tools/upgrade_rehearsal.sh (accepted by the lead): shape K expects applied=3 already=3 failed=0 instead of 2 and 3, plus one line that asserts the record of the new step with 0 requests read; the comment of shape L reads applied=2 already=4.
- mspv/tools/wx/wx_wave2_install_step.sh and mspv/tools/wx/wx_cp2775_check.mts: new, for acceptance 6, 13, 14 and for B2-3.
- mspv/tools/wx/wx_walkthrough_pages.mjs: (1) the rule of B1-18 holds for every label from wave_1 on (the check was for wave_1 only); (2) the wave 2 vehicle screens were corrected, see the first attempt below, and the tool can now state that an element must be absent.

## How the evidence was made

- First walkthrough attempt (walkthrough_wave_2_first_attempt_console.txt): the unpressed pass ended with 20 failures, WX_WALKTHROUGH_FAIL, exit 1, with 0 outside requests and the engagements equal. The failures were in the expectations of the picture tool, not in the product: the tool asked for the add control on V1 and for the wound-down notes on V3, the wrong way round against the seed and the wave file (V1 is wound down, V3 is the open control); it asked for the Administration panel on V2 before the press; and it named the money note of the distribution form with the id of the tab note instead of distribution-wound-down-money-note. I corrected only the tool (the vehicle lines and the press step; a syntax check passed) and ran the whole walkthrough again from the beginning; the second run is the one in the table. No product file and no seed role was changed.
- Unpressed pass: 26 screens or steps are listed as not shown, each with its reason (later waves or the three elements above); the pressed pass lists 1.
- The walkthrough of wave 2 is not position-compared with an earlier run, as asked.

## Not proven here

- The pictures show where named elements stand on one scratch run, not that a screen reads well. The reviewers and the lead read them. I read the Transfers picture at 1280 and cropped the notes of the older page and the form at 360.
- The tests of step 7 are the 49 files named, not the whole suite. The two files declared red were not made to pass. The file mspv_w1_g5_fee_notice_gate has no earlier log to compare with; it passes in every case.
- Known difference B2-5: the Transfers note uses one definition of wound down that includes the wind-down date, while the server's transfer check reads the status alone.
- The cp2775 check ran on a small scratch database holding spv_document and the objects of migration 0248, not on a full installed database; the full path is covered by the start-up check and the rehearsal starts.
- The build and the gates were made on head 58d04abe; the walkthrough on 39ad76d9 with the same product files and the same bundle hash.

## After the run

The built files under dist/ and server/public/ are put back to the committed ones with git checkout HEAD -- dist server/public. Scratch folders of this run under /tmp are removed.
