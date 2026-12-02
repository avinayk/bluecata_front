# Live walkthrough of v26.96.0, 27 November 2026

Read-only walkthrough of the live site, https://capavate.com, after the install of v26.96.0. It follows the Post-Install Walkthrough shipped with v26.96.0 (commit 58b84a1f), called "the script" below. Sections 0, 1, 2, 3, 4.1, 4.2 and 10 were done, plus four extra reads: one asked by Avinay, three added by the lead. Section 5 (the reads after the owner's click order) was not done, by the lead's instruction. Times are UTC.

Evidence in this folder:

- The request record: one line per request, with the time, path and status. Lines 1 to 125 are the direct reads. Lines 126 to 1043 are the browser's requests, added as one block, so their times come before lines 120 to 125.
- The readings file: the values read. Ids and the test names are kept. Email addresses and other personal data are taken out.
- The pictures folder: JPEG pictures.

No password, cookie or token is in any file here.

## For you, Ozan

Where your click order stands, as read at 14:25 to 14:28 UTC:

| Step | State |
| --- | --- |
| 1. Withdraw the referral | Not done |
| 2. Remove the four portfolio profiles | Not done |
| 3. Remove the seven cards (not NOVA Robotics Inc.) | One of seven done: Kestrel Holdings Ltd, at 12:43:56. That was out of the given order, and it is harmless |
| 4. Withdraw the eight subscriptions | Not done |
| 5. The six unlinks | On hold, pending your answer to question Q4 |

Your next click is step 1: withdraw the referral.

The six Founder onboarding cards (question Q4):

- None of the six cards shows any founder or co-founder, so Test Kumar j is on none of them.
- What that does not prove, in the words of question Q4: the reads can show that a company is not clear, but they can never show that it is clear. An empty card does not show that nobody else is a member of the company.
- So the decision on step 5 stays yours: A, go ahead; B, keep the six links; or C, unlink only the companies whose membership you know.

The Dashboard greets you with your sign-in address. That is because the firm's display name holds that address. You can change it in Settings, Profile, Display Name.

One team invitation is pending. It was created at 12:45:41 with the managing partner access level. Its address is not printed here.

Avinay asked about the partner notification job. Its line "paused, waiting for environment" is expected. It stays that way until you confirm the environment once, when you create the first integration for Narro Ventures. That is step 6 of your Narro steps, and it comes after the agreement and "Make active".

## Summary

The install is in place and works as designed on everything that could be read without a write.

What passed:

- Gate and version. The site serves v26.96.0 (build cce7e3ce, built 06:22:24 on 27 November) after a restart. The ledger reads 324 of 324, the database answers, and the email backlog is 0.
- The served page names the two new files, `index-RCV9sOnp.js` and `index-DspGemj-.css`. The served script holds the three corrected apply-page sentences and both card-payment sentences, and none of the five old card-form strings.
- Settings and jobs. The renewal worker is off. 18 jobs are listed, 9 are scheduled, and all of them are ok.
- All 14 signed-out doors answer 401.
- The guidance seeds of 0322, 0323 and 0324 are all approved: 38, 78 and 87 lines. The 87 texts match the owner's reading copy. All fifteen older guidance lines are approved and can be served to the partner session.
- Fees, payments, subscriptions, the Neou charge, the protected rows and the audit chains are unchanged.
- The vehicle reads are unchanged: 19 vehicles, all wound down, with the USD line at USD 20,210,000.00.
- 17 of the 18 closing checks of 25 November read the same.
- Section 10: all twelve partner screens and the vehicle page drew the new wording at 1280 and 390 wide. 0 page errors, 0 dialogs, 0 requests other than reads.
- The heading weight is 500, against 400 for the sentence under it, with the Montserrat web font loaded.
- The Remove window fits a 1280 by 800 screen: the title and both buttons are in view without scrolling. Opening and closing it sent no request.
- Nothing new was logged as missing text.

Two readings differ from the script's expectations, and both are explained.

- T2: 12 earlier entries are still on the missing-text list. By the lead's ruling, the script's expectation was wrong and the reading is how the code works. It is not a product failure. The owner may overrule this ruling.
- T3: the pipeline has 7 cards, not 8. The owner removed the Kestrel Holdings Ltd card with the new Remove button at 12:43:56, after the install. This is the first live use of that button.

What could not be checked, and why:

- Messages and Posts: opening them can store something.
- The founder screens (S6, S7, S9): the session has no founder company.
- P2: seen only when the owner applies.
- P6, the cache headers: Avinay has not yet said that the nginx change is made.
- Every new button's effect: each one is a write, and section 5 comes after the owner's click order.
- The phone Team table: Access, Status and the edit column are cut off at the right edge of a 390 wide screen. Scrolling cannot reach them. This is older than this release, as the script says.

## Section 0: trigger and gate

| Check | Expected | Read | Verdict |
| --- | --- | --- | --- |
| Version and build | 26.96.0, build cce7e3ce | 26.96.0, buildSha cce7e3ce87f12d47..., buildTime 2026-11-27T06:22:24Z, uptime 28,627 s at 14:19:32 (`requests.jsonl:1`) | Pass |
| Ledger | 324 of 324 | 324 of 324, the two counts agree, 0 pending | Pass |
| Database, email backlog, vault key | Connected, 0, present | Connected, 0, present | Pass |
| Degraded list | The same three bridge entries as before | The same three bridge entries; bridge outbox 1,192 | Pass (as before) |
| Launcher | Source | Source, from Avinay's deployment report of 27 November 2026 | Pass |

## Section 1: settings and jobs

| Check | Expected | Read | Verdict |
| --- | --- | --- | --- |
| Renewal worker | Off | enabled false, running false, no environment value (request record, line 17) | Pass |
| Schedulers | Not off; the Collective and partner jobs ok | 18 listed, 9 scheduled (2 Collective, 7 partner), all ok. Webhook delivery reads "paused, waiting for environment" (request record, line 18) | Pass |
| Environment read (extra a) | Answers | live, no lock, key usable (version 1), mail smtp, authority capavate.com (request record, line 19). A plain read: `server/lib/partnerIntake/admin/partnerAdminRoutes.ts:137`, `server/lib/partnerIntake/environment.ts:41-47` | Pass |
| Partner integrations control (extra a) | Found, not pressed | "New integration" on the Narro Ventures partner page opens "Confirm the environment of this database". Confirming would send a write (`client/src/pages/admin/partnerIntegrations/NewIntegration.tsx:57-58`). Not pressed. 1 intake partner (Draft), 0 integrations (request record, lines 20-21) | Recorded |

## Section 2: signed-out doors

| Check | Expected | Read | Verdict |
| --- | --- | --- | --- |
| 14 signed-out reads | 401 each | 14 of 14 answered 401 (request record, lines 2-15) | Pass |
| The other 8 of the 22 doors | Rehearsal evidence only | Not read on live, as the script says | Rehearsal evidence only |

## Section 3: carried reads

| Check | Expected | Read | Verdict |
| --- | --- | --- | --- |
| P1 | 38 records of 0322, approved | 38 of 38, approved, the same as the seed (request record, lines 24-28) | Pass |
| P2 | Still open | Not seen; it shows when the owner applies | Still open |
| P3, P4, P5, P7, P8 | Closed | Not repeated | Closed on 25 November, not repeated |
| P6 | Still open | Avinay reports that the nginx cache blocks are being added. He has not yet said that the change is made | Still open |
| P9 | Count noted with the time | At 14:24:19: 1,634 refused for a bad signature, 0 unconfigured, 0 reconcile; 0 webhook events; gateway live (request record, lines 31-33) | Still open (no real payment yet), as before |
| P10 | Neou charge as left | Application accepted. Charge cafc_0b4a558161e81151, USD 440.00, still pending, attempt 2, reason INTENT_MINT_FAILED. 6 applications, 0 hidden (request record, line 35) | Pass (as left) |
| P11 | Application USD 340.00, administrative USD 440.00 | 34,000 and 44,000 minor units, from the database, mirror agrees (request record, line 34) | Pass |
| P12 and S11 (T14) | Both fingerprints identical | Before (14:22) and after (14:36): companies 13, fingerprint 564e3fee... both times; members 2, fingerprint 7cf9b93e... both times (request record, lines 22-23, 121-122) | Pass |
| S1 | Both sentences, no old strings | In T8: "How card payment works" 3 times, "No card is stored on Capavate." 3 times; 0 of the five old card-form strings | Pass |
| S2 | Same count as the administrator list | 11 and 11 (request record, lines 36-37) | Pass |
| S3, S4, S8, S10 | Closed | Not repeated | Closed on 25 November, not repeated |
| S5 | No card digits | 13 rows. Card digits and expiry on 0 rows. Latest change 5 November (request record, line 38) | Pass |
| S6, S7, S9 | Founder screens | Not opened | Still not checked on live |

The P12 print over 30 fields reads b33b434a... both before and after today. It differs from the value of 25 November only in the 30-day fields, which change with the date. The 22-field fingerprint that the method compares is unchanged.

## Section 4.1: T1 to T14

| Check | Expected | Read (time) | Verdict |
| --- | --- | --- | --- |
| T1 | 0323: 78 approved; 0324: 87 approved, with the approval reason; 165 in all | 78 of 78 (admin notice 11, help 12, refusal 2; partner notice 52, refusal 1), stored 25 November. 87 of 87, partner notice, English, no country limit, every name begins `partner.workspace.`, stored 26 November, with the exact approval reason. The 87 texts match the owner's reading copy of the 87 lines. No name had an older record. The 3 drafts of 6 November are still drafts (14:22) | Pass |
| T2 | No partner.workspace entry still missing | The 12 earlier entries are still on the list and none is resolved (14:23). By the lead's ruling, which the owner may overrule, the script's expectation was wrong and the reading is how the code works: the list keeps an entry until a read with that same audience is served (`server/lib/guidanceStore.ts:777-781`). These are the 12 entries already disclosed to the owner. 8 of their 11 names now have approved lines that the reader serves. 3 names were never seeded (`partner.workspace.remove.dialog.cannot_undo`, `partner.workspace.dashboard.wound_down_excluded`, `partner.workspace.wound_down.toggle`), and no screen asks for them: they are in neither `client/src` nor the served script. Nothing new has been logged missing since the install | Recorded as the lead ruled; not a product failure |
| T3 | 8 cards; the three removed on 25 November absent | 7 cards (14:25:22, request record, line 57). The three removed on 25 November are absent. The missing eighth card is ppl_5f44e3a385278b68 (Kestrel Holdings Ltd). See "The Kestrel card" below | 7 cards: 8 less one removal by the owner at 12:43:56 |
| T4 | 19 vehicles wound down; live totals zero; CAD 1, HKD 1, USD 17; USD 20,210,000.00 | Live rows empty; CAD 1 / 0.00; HKD 1 / 0.00; USD 17 / 2,021,000,000 minor units; not "not available"; 1 attributed company (14:25:22, request record, line 58) | Pass; reads as before the click order |
| T5 | The same 19 vehicles, each wound down with its date; the page reads "All your vehicles are wound down" and "Show wound-down vehicles (19)" | 19, the same ids, each wound down with a date (14:27:55, request record, line 67). The page drew both sentences, with 0 vehicle rows shown (14:32, picture `spv_engine_hidden_1280.jpg`) | Pass; reads as before the click order |
| T6 | 16 of 18 the same; the version and restart new | From 14:27:53 to 14:28:11 (request record, lines 62-115). Version 26.96.0 and the restart read as new. The same as 25 November: the 19 vehicles and their names, sponsor, target, currency, status and dates; the 8 subscriptions (7 committed, 1 in review) and their stamps; no deployments, distributions or transfers; the older capital call of 1,000.00; the 9 vehicle marks; the 3 removed notes; the partner record (active, Nexus); the empty vehicle chooser; the seat (held, nominated 24 November, count 7); the task; the one active managing partner; the removed file still gone; the five ended sourcing records; NOVA Robotics Inc.'s sourcing record and its card in the lists; the promotions; the moderation queue. Different: the cards, 7 instead of 8, which is the owner's removal (T3). The bridge outbox went from 1,191 to 1,192; the added entry is a partner application submitted at 04:30 on 26 November, before the install, and not a test record | Pass, with the one removal by the owner |
| T7 | All six linked to Trendwell Ventures | All six linked, with the dates of 25 November (14:24, request record, lines 39-44) | Pass |
| T8 | The page names the two new files; the script holds the three apply sentences and S1 | The page names `/assets/index-RCV9sOnp.js` and `/assets/index-DspGemj-.css` (14:28:50, request record, line 118). The script (7,405,814 bytes, request record, line 119) holds each of the three apply sentences once, and both S1 sentences | Pass |
| T9 | Count 7, seat held | Count 7, held, "seat already held" (14:27:53, request record, line 63) | Pass; reads as before the click order |
| T10 | One client, NOVA Robotics Inc. | One: NOVA Robotics Inc., patr_88c82be5e86964ea (14:28:11, request record, line 116) | Pass; reads as before the click order |
| T11 | TWV-VIP active | Active, version 1, limit 100, 1 accepted, window open; one referral bound, ACME TWV Inc. (14:24:56, request record, line 51) | Pass |
| T12 | Chains with no break | audit_log 4,285 rows, 4,284 verified, no break. Subscriptions 8 of 8, no break. Bridge: no verifiable start, break at 0, self-consistent, 1,192 links (14:24:57, request record, lines 52-54) | Pass (the audit_log read is qualified, see below) |
| T13 | NOVA Robotics Inc., ACME Portfolio Co - TRENDWELL, Live Audit Client Ltd, Kestrel Holdings Ltd | Exactly those four (14:28:12, request record, line 117). Kestrel is still listed: its vehicle and its link still tie it to the firm | Pass; reads as before the click order |
| T14 | Fingerprints identical | Identical (see P12) | Pass |

### The Kestrel card

The administrator's audit record holds one removal on 27 November (request record, lines 59-61; the readings file, "T3_audit_record"):

| Item | Value |
| --- | --- |
| Event | partner.pipeline.archived, record al_0mwyz3bjw00000539790 |
| Card | ppl_5f44e3a385278b68 (Kestrel Holdings Ltd, co_e60238e18fd2) |
| Actor | u_redeemed_1783181835779, the Trendwell Ventures managing partner |
| Time | 2026-11-27T12:43:56.348Z, 6 hours 21 minutes after the build time |

That event is written only by the card removal route: `DELETE /api/partner/me/pipeline/:id` (`server/partnerRoutes.ts:2226-2245`) calls the archive, which soft-deletes the card and writes this one audit line (`server/partnerWorkspaceStore.ts:2575-2587`). That route is the new Remove button. This is the first live use of it.

What the stored result shows:

- The card is gone from the pipeline list.
- The pipeline reply and the reads open to these sessions do not carry removed cards. So the removal stamp and the version of the removed card could not be read, and are recorded as "not readable".
- Nothing else changed on the card's company. Kestrel Holdings Ltd is still linked to Trendwell Ventures with its date of 27 August (T7). It is still on Portfolio (T13). Its onboarding card reads as before (E6). Its vehicles, and its sourcing record ended on 25 November, read as on 25 November (T6).

The same account made one other change that day, which is not part of the click order. At 12:45:41 it created a team invitation with the managing partner access level, with the authority tick recorded at 12:45:41.710. The Team page shows "1 pending". The invitation names an email address, which is not copied here.

No other audit line by that account, or by the administrator account, is dated 27 November. The same reads at 14:37 show no new line (request record, lines 123-125), so nothing in this walkthrough wrote to the audit record.

Where the click order stands at 14:28:

| Step | Reads | State |
| --- | --- | --- |
| 1. Withdraw the referral | Promotion ppromo_a01bfdadbbe9cccf still live, version 2; its card shows "Withdraw referral" | Not done |
| 2. Remove four profiles | Portfolio as before (T13) | Not done |
| 3. Remove seven cards (not NOVA) | 1 of 7 done (Kestrel). The other six test cards are still there | Partly done, out of the given order |
| 4. Withdraw eight subscriptions | 7 committed and 1 in review, as before (T6); the USD line still USD 20,210,000.00 (T4 and the Dashboard picture) | Not done |
| 5. Unlink | On hold | Not done |

## Section 4.2: the six onboarding cards (owner question Q4)

Each card was read once as the administrator, at 14:24:46 to 14:24:48 (request record, lines 45-50).

| Card | Company | Founders and co-founders listed | State and reason |
| --- | --- | --- | --- |
| E1 | SD-TEST Wave X Co (co_261cb9e192f7) | None (0) | Pending: owner invitation pending |
| E2 | Test f (co_d294747574f5) | None (0) | Indeterminate: owner identity not verified (invitation accepted 29 July) |
| E3 | SD-TEST-PortCo Alpha (co_565574d281cd) | None (0) | Indeterminate: legacy origin ambiguous |
| E4 | ACME Portfolio Co - TRENDWELL (co_fcd01b41dfd3) | None (0) | Indeterminate: legacy origin ambiguous |
| E5 | Live Audit Client Ltd (co_ee3d29423f3a) | None (0) | Pending: owner invitation pending |
| E6 | Kestrel Holdings Ltd (co_e60238e18fd2) | None (0) | Pending: owner invitation pending |

The answer to Q4: none of the six cards lists a registered founder or co-founder, so the test user "Test Kumar j" is not among them on any card. An empty list here does not clear any company of a founder account elsewhere. It only says what these six cards show.

## Section 10: the partner screens

Session: the Trendwell Ventures managing partner. The pages were drawn from 14:30:52 to 14:34:10, at 1280 by 800 and at 390 by 844, in a browser that let only reads through.

- The browser refused 4 requests: `/api/comms/channels` and `/api/comms/posts` on the Dashboard, at each size (14:30:54 and 14:32:48; request record, lines 157-158 and the same paths at the phone size).
- 0 requests other than reads were made.
- 0 requests named the protected company, NOVA Robotics Inc. or Test Kumar j.
- 2 requests answered 403: the venture-markets feed on the Dashboard. The rehearsal saw the same.
- No other request answered 4xx or 5xx.
- Every address the browser asked for is on the browser logs of the usability study of 25 November.
- The web font came from Google Fonts, as reads.

10.1 gate: `GET /api/partner/me/referral-notice-settings` answered ok true, initialized true, enabled false at 14:25:17 (request record, line 56), before any page was drawn. Settings and the Onboarding checklist were opened. All fifteen older guidance lines were approved and served, so no guidance request was refused.

| Check | Expected | Read | Verdict |
| --- | --- | --- | --- |
| U1 | 87 records approved, as listed; the fifteen older lines approved | 87 of 87 as listed (see T1). The fifteen older lines are all approved, partner or all audiences, English, no country limit (migrations 0302 and 0319) | Pass |
| U2 | None of the 87 names missing after the pages | 236 entries before and after, none new and none changed. The 8 `partner.workspace.` entries on the list are among the 12 of T2: last seen on 25 November, none from 0324. Latest entry on the list: 25 November 18:22 (14:36:40, request record, line 120) | Pass |
| U3 | Greeting first; the start line and link under it; no "Getting started" | "Consortium Partner workspace", "Welcome," and the sentence, above "Company referrals". Directly under it: "Setting up your firm? The Onboarding checklist lists the steps." and "Open the Onboarding checklist". No "Getting started". The Messages card reads "We couldn’t load your messages just now. ...", and Network posts reads "Couldn’t load posts." with "Retry": the browser's own refusal, as the script expects. The greeting prints the firm's name field, which on live holds the managing partner's sign-in address; the header prints the same field | Pass |
| U4 | Checklist sentence, two links, "Add your first client", tick names "Completion: ..." | All present. 8 tick buttons, each named "Completion:" and its step, for example "Completion: Add your first client". None pressed | Pass |
| U5 | "Your team", the four steps on their own lines, the title and access line; phone tables cut | All present, the steps numbered 1 to 4 on their own lines. "1 active seat · seat limit: Unlimited · 1 pending". At 390 the members table is cut off (extra d below) | Pass; the phone finding is recorded |
| U6 | Second tab "Country and currency"; Save Changes under the open tab; "About your firm"; no "You can read these settings"; stamp recorded | All present. Not pressed. Stamp of the settings row as read: version 7, updatedBy u_redeemed_1783181835779, updatedAt 2026-08-22T13:04:40.740Z. Reported as read; it does not show who created the row | Pass |
| U7 | "Your portfolio", the ending sentence, "What Registration means" | All present | Pass |
| U8 | "Your clients", the stage sentence, the ending sentence, "What Registration means" | All present | Pass |
| U9 | The opening box, the Private Portfolio sentence, one note per card | Both sentences present. Notes as drawn: NOVA Robotics Inc. "Linked to a company on Capavate. The company is also on your Portfolio or Clients list." SD-TEST Wave X Co, Test f and the Funded card "SD-TEST Wave X Deal" (company SD-TEST Wave X Co): "... is not on your Portfolio or Clients list." SD-TEST-PortCo Alpha: the same note, and "Choose Make Private, or withdraw the referral, first. Then you can remove this card." in place of Remove (an open referral). ACME Portfolio Co - TRENDWELL and Live Audit Client Ltd: "... is also on your Portfolio or Clients list." "What Registration means" is under the board. Remove shows on 6 cards, NOVA's included; none was pressed. At 390 the board is one column | Pass |
| U10 | "Your companies at a glance", the Reconcile line, "On these lists", "What Registration means" | All present (the column heading drawn in capitals by the style). Reconcile not pressed | Pass |
| U11 | "Managed founders" and its sentence | Present. No engagement opened | Pass |
| U12 | Notes headings, labels, choices, "Save note" | All present. Nothing typed | Pass |
| U13 | Tasks words; at 390 "Add task" reachable | All present; "What needs to be done?" is the box's placeholder. At 390 "Add task" sits at 24 to 122 pixels, in view | Pass |
| U14 | Files words and the add row; no "You can read this page" | All present; "File name (you can change it)" is the box's placeholder. No read-only note | Pass |
| U15 | Messages and Posts not opened | Not opened; their lists were refused by the browser. Confirmed through the stored records (U1), the rehearsal walkthrough and the builders' pictures | Not checked on live |
| U16 and extra c | Heading 500, sentence 400, web font loaded | "Your team" 500 / 400; "What Notes is for" 500 / 400; "What Registration means" 500 / 400; the same at both sizes. Font Montserrat; the document reports fonts "loaded", with Montserrat at 400, 500, 600 and 700 | Pass |

At the phone size, the firm name and the badges run off the right edge of the page header. That is known (owner question Q5) and is not reported again for each page.

### Extra reads b, c and d

Pictures (b), in the pictures folder:

- At 1280: dashboard, onboarding, team, settings, portfolio, clients, pipeline, relationships, managed-founders, notes, tasks and files, each `<page>_1280.jpg`, plus `spv-engine_1280.jpg`.
- At 390: dashboard, team, portfolio, pipeline and tasks.
- `dashboard_wound_down_lines.jpg`: the Dashboard's capital card, with "No live US-dollar vehicles" and the three wound-down lines. The USD line reads "vehicles wound down: 17 · committed capital still recorded: USD 20,210,000.00".
- `spv_engine_hidden_1280.jpg`: the vehicle page with wound-down vehicles hidden ("All your vehicles are wound down", "Show wound-down vehicles (19)").
- `pipeline_remove_window_1280.jpg`: the Remove window.

The pictures show the managing partner's sign-in address where the page prints it.

The Remove window (b), last and once only:

- Card ppl_83bc946f6a410fe1 (SD-TEST Wave X Co). It is a test card that is still there, not NOVA.
- Opened at 14:34:15 at 1280 by 800, and closed with Escape. The confirm button was not pressed.
- The window: 384 to 896 pixels across, 56 to 744 pixels down. It shows its whole content, with no inner scrolling (686 of 686 pixels).
- Title "Remove this card from your pipeline?" at y 81 (height 28), in view.
- "Keep it" at x 687, y 681, and "Remove" at x 779, y 681, both 38 pixels high and both in view.
- Opening and closing the window sent no request at all. It opens by page state only (`client/src/pages/partner/PartnerPipeline.tsx:800-809`; the window is `client/src/components/RemoveRecordDialog.tsx:234`).

The heading weight (c) is in the U16 row above.

The Team members table at phone size (d), in the pictures folder, team_members_table_390.jpg:

- The table is 498 pixels wide, inside a box 340 pixels wide that clips it (overflow hidden), from 24 to 366 pixels.
- Member (26 to 221), Contact and Title are inside the box. Access (324 to 412) is half cut. Status (412 to 471) and the edit column (471 to 523) are outside it.
- The box itself cannot be scrolled. Scrolling the page sideways moves the box with the table, and the three columns stay clipped.
- Answer: on a phone the Access, Status and edit part is cut, not reachable by scrolling. This is older than this release (U5).
- Not tested: whether moving the keyboard focus to the edit button would bring it into view.

## Avinay's environment answer

From Avinay's deployment report of 27 November 2026:

- Launcher: source (`node_modules/.bin/tsx server/index.ts`, fork mode, one process).
- Before the install: 26.95.0 (6f523f56), ledger 322 of 322.
- Bundle check 8 failed on a date parse in the checking script, which is a version issue of the checker, not of the package. The package was compared file by file (11,894 files) and BUNDLE_OK was not printed. INSTALL_TREE_OK and SACRED 48 of 48 were printed. The backup is in `/root/backups/2026-11-27/v26.96.0/`.
- COLLECTIVE_JOBS is not set. Assets `index-RCV9sOnp.js` and `index-DspGemj-.css`.
- Migrations 0323 and 0324 applied (2), then 0 on the second run.
- At start: data operations applied 0, already 5, failed 0. 18 jobs registered, 9 armed, 7 partner jobs. No mail warning.
- The two "__dirname is not defined" lines were seen. "FAILED to resolve version" was not.
- One proxy hop. APP_URL https://capavate.com. Upload limit 200M. Clock synchronised.
- Outbound HTTPS was not stated.
- The nginx cache blocks are being added. The Collective webhook secret is not yet added.

Still open on his side:

- The 22 doors from the server.
- Whether the v26.95.0 start logged the same two lines.

On live, the served page names the two new asset files (T8), and the environment read answers live, with no lock and the key usable (section 1).

## Sign-ins and qualified reads, for the disclosure

Sign-ins, one each:

- Administrator: at 2026-11-27T14:19:58.536Z, answered 200, account u_admin_fce60faadc691901, no code asked (request record, line 16).
- Trendwell Ventures managing partner: at 2026-11-27T14:25:13.558Z, answered 200, account u_redeemed_1783181835779, no code asked (request record, line 55).

Neither session was signed out.

Qualified reads, each one a read, disclosed because of the note on it in the script:

- The audit_log chain check in T12 (request record, line 52).
- `GET /api/partner/me/workspace-settings`, requested by Settings and the Onboarding checklist at both sizes, after the gate answered initialized true (four requests, for example request record, line 186). The row read back at version 7, unchanged between the four reads.
- `GET /api/partner/me/benchmarking-sharing`, requested by Settings at both sizes (request record, line 228, line 603).
- The dashboard read: once directly for T4 (request record, line 58) and again by the Dashboard page at each size.
- The audit record reads for T3 and the closing check (request record, lines 59-61, lines 123-125). They are newest-first database reads under the administrator check, with no write in the handler (`server/adminPlatformStore.ts:3541`).

Not requested at any point:

- `/api/partner/me/checkout/status`, `/api/founder/subscription`, `/api/partner/me/spv-wizard/defaults`, `/api/admin/partner-pl` and the admin search.
- Any address holding the protected company's reference.
- NOVA Robotics Inc.'s own record by its reference.
- Anything about Test Kumar j by that user's reference.

Only the fingerprints of P12 touch those two rows.

## What was not done

- Section 5 (F1 to F13, the reads after the owner's click order): not done now, by the lead's instruction.
- Messages and Posts: not opened. Their two lists were refused in the browser.
- Founder screens S6, S7 and S9; P2: not opened.
- P6, the cache headers: not read, because the nginx change is not yet reported as made.
- No button was pressed and nothing was typed. This covers the Remove confirm button, Save Changes, Invite, Reconcile and the checklist ticks.
- No stage menu was used. No engagement was opened. No SQL. No product code changed.
- The removed Kestrel card's own stamp and version: no read open to these sessions returns removed cards.
- Section 10.3 as a whole stays as the script gives it: the "done" messages, the empty states, the read-only access levels and the failed-list sentences need writes or other sessions.
