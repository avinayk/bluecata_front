# Avinay: Capavate v26.98.0 installation

> This runbook ships inside the installer, so it never states the installer's own SHA-256. Take that value from `SHA256SUMS.txt` in the outer package. The rehearsal results are in `FINAL_RELEASE_RECEIPT.md`. The runbook ships twice, at the top level of the installer and in the outer package. The copy inside the installer has one more section at its end, "About this copy", and differs from the other in nothing else.

## For Ozan: this release in plain words

This block is written to Ozan. Everything from the next heading on is written to Avinay.

**What the release is.** v26.98.0 is the release of your message and your answers of 29 November 2026, and of your words of 1 December 2026. It installs straight onto v26.96.0, which the live site runs. v26.97.0 was packaged and never installed; everything it held is inside v26.98.0, and nobody needs its documents. From your answers: on Managed Founders the founder always confirms before a firm acts for the company, the founder can stop working with a partner, the 90-day trial is removed, and three abilities need "Acting for the founder" and its letter. On vehicles a waiting listing request is withdrawn when its vehicle is closed or wound down, and a wound-down vehicle shows one sentence in place of the transfer form. Vehicle reporting has spreadsheet downloads. On a phone the partner pages wrap. Three more actions ask first. Dates read as "25 Nov 2026". The Team page says what each access level can do. Many sentences are in plainer words. From your words of 1 December: the Pipeline's save steps are repaired, so that cards are kept when the service restarts (on the live site as reported they are kept already; the repair matters for a server started from the compiled file), and eight repairs are made among the further weak spots, one of them the check of the company a Pipeline card names. "Your steps (v26.98.0)" gives the whole list, and "Assumptions and Delta", part 1, section 6, gives what was built, what was left with its reason, what was seen and not built, and what is written down for the next release.

**Nothing in this release deletes, archives or shortens the keeping of any workspace data.**

**What you do, and in what order.** Each step is set out in "Your steps (v26.98.0)"; the item is named in brackets.

1. Read "Screen Text", which the lead sends you on its own before the install: the 403 lines this install brings, each beside what the screen says before. Where a line of part 1 replaces a line of part 2, part 2 gives what the live site says today. Nothing waits on it (item D1).
2. Send Avinay three things: the package, the "Message for Avinay" and the install clearance (item C1). The clearance is written only after the exact installer has passed its rehearsal.
3. Avinay checks the package and unpacks it. Before he stops the server he tells you that he is ready, and he waits. With that message he says how the running server is started, and whether its start log holds the two reports named below. Tell the lead. Read-only checks are then made on the running v26.96.0. When the lead tells you that they are done, give Avinay your word to go on (item C1).
4. Avinay installs. He stops the server, takes the backup, runs the two database steps with the server stopped, and starts v26.98.0 twice. Between the stop and the first start nothing serves a request. The steps are under "Install sequence".
5. On the day of the install, once the new release is up, Avinay runs two read-only queries on a second copy of the backup and sends you what they list. They are the second and the third of the three described below.
6. After Avinay reports back, the lead has the check before payment made, then the check of the stored wording, then the read-only readings. You are sent the result of each. The list is under "Acceptance after the install (Ozan and the lead, signed in, read-only)".
7. Your first look: eighteen pages, nothing pressed that stores (item C2). Only when the lead tells you that the check of the stored wording has passed.
8. The yearly payment of Trendwell Ventures, USD 840 (item C3). Only when the lead tells you that the check before payment has passed and that the install is accepted. Any message other than the payment form is a stop.
9. The rest of the clean-up of Trendwell's test data (item C4). Only after the install is accepted. Each unlink stays your own decision, for that company, on the day.

During the install and the checks nobody presses a button that removes, withdraws, unlinks, ends or reopens anything, and nobody pays. Avinay's list of those buttons is under "Before you start".

The questions for you are in "Your steps", part A: 39 numbered questions and the ten questions of the assessment in A1, each as a multiple choice with the recommendation first, and the questions carried from earlier releases in A2 and A3. None blocks the install. If you say nothing, the built behaviour stays.

**What can be lost when the server is stopped for the install.** It depends on how the running v26.96.0 was started. Avinay confirms it before he stops the server.

- Started from source, as Avinay reported for the live server on 27 November 2026: the loss described below was not seen. A run on 1 December 2026 on the v26.96.0 program, with made-up data and not on the live server, showed that new Pipeline cards and their changes are then stored. The same day v26.98.0 was run started from source on the database that run had written: the older cards were listed, and a new card was there after a restart.
- Started from the compiled file: Pipeline cards and stage changes made since the last start are held in memory only and are lost at the stop. How many there are cannot be read beforehand, and no backup holds them. The running v26.96.0 was last started on 27 November 2026 at 06:22 UTC.

From v26.98.0 on, a new card, a change to a card and a line of a card's activity log are stored when they are made, and what was stored is there after a restart. If such a write fails on the server, the person still reads that it worked and the card is then held in memory only; that limit is as before. Item C1 says the same at the step.

**Three read-only queries for Avinay, on a second copy of the backup.** None is run between the stop of the server and the second start, so the install does not wait for any of them. None is run on the backup itself or on the database the server opens. Each is an inventory. None is a reason to remove, archive or change anything; what is done about a row is your decision.

- The first lists stored Pipeline cards that a person should look at before anyone goes back to v26.96.0. Avinay runs it when you ask for it, and in any case before a restore is decided. After a stop on a named line of a start the server stays stopped. The first query can then be run on the second copy, which needs no server. No server is started for it, the backup itself is not opened, and it is no part of the three questions the lead answers for you before a restore. Its result comes to you and to the lead.
- The second lists saved requests to delete a workspace. Avinay runs it on the day of the install, once the new release is up, and its result comes to you. The reason: v26.96.0 started from source stores such a request, no release sends a notice of one, and no page shows one. So requests may be waiting in storage on the live site today with nobody told. Nothing in this release acts on a request.
- The third lists the places in the database where the server's storing part keeps its entries, and for each the number of entries. It prints nothing that an entry holds: no name, no address, no text and no date. Avinay runs it on the same copy and at the same moment as the second. The reason: several places that this release leaves as they are were described to you as keeping nothing today. That describes a server started from the compiled file; on the live site as reported some of them may already keep entries. For each of those places the list shows whether it is there and how many entries it holds; the place that belongs to the limit on the public application form is among them. It does not show which part of the product stored an entry, what was stored, by whom, when or under which version, and it neither reads nor prints an address. It is where the look starts, not proof. Avinay passes it on only when five checks have found it whole, and after he has read it. It comes to you and to the lead.

The queries, their procedure and their limits are under "The three read-only queries on the backup copy". All three were tried on made-up data only.

**Two reports in the start log, older than this release.** At every start from source, two checks that the server makes at the start report a failure. Avinay saw both at the start of v26.96.0 on 27 November 2026. Each is a second assurance of a rule on stored figures that a numbered install step also sets, so the live database most likely carries both rules; that is inferred and not checked. Nothing is repaired for it in this release. Avinay is asked, by reading only, whether the start log of the server that runs now holds them. The item is put to you for the next release ("Your steps", item D4).

**One reading after the install.** Among the read-only readings after the install, the lead has the archive status of the test company SD-TEST Wave X Co read (`co_261cb9e192f7`). It must answer as it did on 1 December 2026 at 12:24 UTC: active, with no archive date and no keeping date.

**The way back to v26.96.0.** There is one way back: stop, restore the backup taken before the install, start v26.96.0. Release v26.96.0 does not start on the upgraded database. If the live server unexpectedly reads v26.97.0 before the install, Avinay stops, tells you, and waits for the install clearance for that case, which the lead writes and you pass on; the way back is then to v26.97.0, on the backup taken of that state before the install, and never to v26.96.0. Everything stored after the backup is lost by the restore, the Pipeline cards and the deletion requests that v26.98.0 stored included. A restore is your decision alone, at any time; the lead orders none and Avinay makes none on his own. Before you decide, the lead gives you three answers and a recommendation, and you ask for the first of the three queries. If you decide to restore, the upgraded database is first moved aside and kept. The steps are under "Rollback", "Back to v26.96.0 with the pre-install backup"; what it means for you is in item C1.

**What was proven, and what was not.** Before the package was cut, the release was proven by tests and on a rehearsal copy of the database. On 1 December 2026 the upgrade from v26.96.0 and the way back to it were rehearsed on test copies, and the one-time step at the first start was run in both ways of starting the server; each passed. The pages of the whole release were walked through and pictured on a test copy with made-up data, and no part of that run failed. The tests were run once for the release. That run is not a run of every test of the product; of the test files that were run, none fails on this release and passes on the release before it. The wording this install brings was compared once with what the live site holds, and none of the new lines was there. The check was then made stricter, and the comparison was made again under the stricter check on 1 December 2026 at 22:43 UTC, with the same result. It is made once more directly before Avinay stops the server. The exact installer is rehearsed before the install clearance is written. The figures are in "Engineering and Verification", "Regression Classification" and the release receipt, filled from the saved runs; none is quoted here. Not proven, and not claimed:

- That a payment will succeed after the install. Whether the payment form opens is seen by you, at your first attempt.
- That the new buttons work on the live site. Each of them stores something, so none is pressed in a check. The first use of each on the live site is yours.
- That the new screens were looked at on the live site before the install. They do not exist there until then. The pictures are of a test copy with made-up data.
- That every state has a picture. Three Billing states have none in this release and are shown by tests of the page only: "grace-period setting missing", "no price for the chosen cycle" and "fee line with no source". The other states with no picture are listed in "Assumptions and Delta", part 1, section 8.1.
- That any partner other than Trendwell Ventures was read on the live site.
- That the three read-only queries answer on a copy of the real database as they did on made-up data.
- What a server started from source does at the places this release leaves as they are. They were not tried in that form.

The full list is in "Assumptions and Delta", part 1, section 8.

**Two gaps that the lead owns.** They are the reason your clean-up of 28 November stopped half way. Both are the lead's, not yours. Item C7 says what they were and what this install does about each.

**Where each document is.**

| Document | Where | What it is for |
|---|---|---|
| Your steps (v26.98.0) | `OWNER_STEPS_v26.98.0.md`, inside the installer, in its go-live folder; the package README gives the path | Everything only you can do, in order, with the questions, the title options for "Firm Tools", your three answers of 1 December with what was built from each, and everything still outstanding from earlier releases. |
| Screen Text | `SCREEN_TEXT.md`, at the top level of the package; sent to you on its own before the install | The 403 lines, by screen. |
| Assumptions and Delta | `ASSUMPTIONS_AND_DELTA.md`, at the top level of the package | Every assumption and decision with its delta, grouped by part of the build; the lead's own corrections; the four lists; what is not proven; what was read on the live site; the install and the way back. |
| User Guide | `USER_GUIDE.md`, at the top level of the package | The new and changed screens as a person uses them. |
| Message for Avinay | `MESSAGE_FOR_AVINAY.md`, at the top level of the package | The short message you send with the files. |
| Install clearance | `INSTALL_CLEARANCE_v26.98.0.md`, its own file beside the package | The lead's clearance of the exact installer, and the check before anyone pays. You send it to Avinay. |
| This document | `START_HERE.md` | What Avinay does, in order; the three read-only queries; what he sends back; the acceptance list; the way back. |
| Post-Install Walkthrough | `POST_INSTALL_WALKTHROUGH.md`, at the top level of the package | The read-only checks before the install, after it, and after your clean-up. |
| Engineering and Verification, Regression Classification, the release receipt, the package README | At the top level of the package | For the developer: what was built, the tests, the gates, the rehearsals and the package figures. |

Every live reading named in these documents is made for the lead by a read-only reader. Every change on the live site is your own click.

## Read this first: one route, one go-ahead before the stop, two starts, and one check before anyone pays

v26.98.0 is a full installer. It installs on v26.96.0, which you installed on 27 November 2026 and which the live server still runs. v26.97.0 was packaged and never installed. What v26.97.0 held is carried forward in v26.98.0, with the changes this document lists, and every step, check and note of the v26.97.0 documents is in these documents. You do not need the v26.97.0 documents and you do not install v26.97.0 first.

The install applies two migrations, `0325_wave_g_guidance_seed.sql` and then `0326_wave_h_guidance_seed.sql`. The ledger moves from 324 to 326.

**The first step is the healthz read.** Read `curl -s "$APP_URL/api/healthz"` and take `version` and `migrationLedgerHighestApplied`.

| What healthz shows | What you do |
|---|---|
| `version` 26.96.0, ledger 324 | Install v26.98.0. The migration runner applies exactly two migrations, 0325 and then 0326. This is the route these documents are written for. |
| `version` 26.97.0, ledger 325 | Not expected, because v26.97.0 was never installed. If you see it, stop at this row, tell Ozan, and wait for the install clearance for that case, which the lead writes and Ozan passes on. A go-ahead that Ozan gave for the install on v26.96.0 is not that clearance. The install then differs in four things. The runner applies exactly one migration, 0326. The lead's comparison of the wording records is made for this case, before that clearance: the names and versions of 0326 against the wording that v26.97.0 already installed, not against the state of v26.96.0. The check before payment carried from v26.97.0 is not made, in neither of its steps, because it belongs to the install that changed the payment reference, which on such a server was the install of v26.97.0; the reading of the referral-price attempts is not made either. The backup for this route is the one you take at step 4 on that server, at ledger 325, and the way back is to v26.97.0 on that backup, never to v26.96.0. Each step below says where this shorter case differs. |
| Anything else | Stop. Send Ozan the healthz output. Do not go on. |

The last reads of live showed v26.96.0. On 28 November 2026 at 13:59 UTC: v26.96.0, build `cce7e3ce`, ledger 324 of 324, the two counts in agreement (`mspv/evidence/wv/live_2026-11-28_after_clicks/readings_trimmed.json`, key `health`). On 1 December 2026 at 03:28 UTC: v26.96.0, up for 335,163 seconds, which is about 3.9 days (`mspv/evidence/wx/live/r07_pipeline_deals.json`, key `healthz`). Read it again when you start; the read at that moment decides.

**Five things about order and about what is lost. Please read all five before you start.**

1. **A go-ahead before you stop the server.** You can verify and stage the package (steps 1 and 2) at any time; they do not touch the running release. Before step 4, tell Ozan that you are ready and wait for his word. Directly before the install the lead makes read-only checks on the running v26.96.0, signed in as the administrator. One of them compares the wording records on live with the records this install adds. An unexpected record for the exact name and version, or another mismatch in the comparison, stops the install for a wording decision; nothing is seeded again to get past it. The text is under "Before you start", "New in v26.98.0".
2. **Whether Pipeline cards are lost at the stop depends on how the running v26.96.0 was started. Confirm the launcher before you stop it.** Before step 4, read how the running process was started and send it with your ready message ("Before you start", "New in v26.98.0"). There are two cases. Started from source (`node_modules/.bin/tsx server/index.ts`, as you reported on 27 November 2026): no such loss was seen. A run of 1 December 2026 on the v26.96.0 tree, with made-up data and not on the live server, showed that v26.96.0 started from source stored a new card, a change of its stage, its notes and its removal, and that they were there after a restart (`mspv/evidence/wx/source_form/README.md`). That is a rehearsal and not a reading of your server. What was stored survives the stop; a save that failed, which the server does not report, is not in the backup. Started from the compiled file (`node dist/index.cjs`): a Pipeline card made since the last start, and a change of a card's stage since then, are held in memory only and are gone at the stop of step 4, like at any restart of v26.96.0 in that form. No backup holds them, and no read-only step can save them or list them beforehand. v26.98.0 tries to store a new card, a change to a card and a line of a card's activity log when they are made, and what was stored is there after a restart; a save that fails is not reported to the person. That is shown on the compiled file, and what is shown from source is in `FINAL_RELEASE_RECEIPT.md`, "Rehearsals". Ozan knows both cases and has decided the install goes ahead. Nothing is asked of you except the confirmation, and not to add restarts before the install that are not needed.
3. **Two starts, not one.** At its first start v26.98.0 runs one install step once: it withdraws Collective listing requests that are still waiting on a vehicle that is already closed to new investors or wound down. It deletes nothing. After a complete first start you stop the server and start it once more, at once, and send the lines of both starts. Only the second start shows that the step is recorded. Steps 7 and 8 give the exact lines and say which lines are a stop.
4. **A check before anyone pays.** Carried from v26.97.0 in whole, because the change it guards arrives with this install. The check is made in two steps and reads only (`GET /api/admin/partner-billing/roster-reconcile`). Step 1, before the install, is for information and is made only if the start log of the running 26.96.0 is held. Step 2 is the gate: after the second start has shown its sign and before anyone is told to pay, the lead reads the list of partner subscriptions. Any attempt still pending is a stop: nobody is told to pay until it is resolved with the payment provider's own record. If the evidence the check needs from the server's start log is not held, the check is not made and nobody is told to pay. In the shorter case, from v26.97.0 at ledger 325, the check is not repeated: it belongs to the install that changed the payment reference. You make neither step. What you send for it is four things that need no request to the server: they are listed under "What to send back to Ozan", "For the check before payment".
5. **You restore nothing on your own.** The backup of step 4 is the only way back. Whether it is restored is Ozan's decision at every time, never yours and never the lead's. On a line that this runbook names as a stop you change nothing and send the lines. Where the runbook says "stop the server at once", you stop the server and change nothing else.

Nothing in v26.98.0 deletes, archives or shortens the retention of workspace data.

The install itself, in one paragraph: Avinay checks the package, unpacks it beside the running release, waits for Ozan's word, stops the server, takes the backup, runs the migration runner twice with the server stopped (two migrations, then none), starts 26.98.0, reads the lines of that start, stops it, starts it a second time, reads the lines of that start, and then checks health, the served files and the doors. Between the stop and the first start nothing serves a request. From the first start on the server answers requests, as in every install so far: no step closes the site. Until the lead says that the install is accepted, nobody is told that the site is up, and nobody pays or presses the buttons listed under "Before you start".

Every step in this document is marked in one of two ways:

| Mark | Meaning |
|---|---|
| Carried, still to do | The step came with an earlier release and is not yet done on the live server, or has to be repeated at every install. The release it came from is named. Steps that came with v26.97.0 are carried in this way, because v26.97.0 was never installed. |
| New in v26.98.0 | The step or the expected value exists only because of v26.98.0. |

| Part of the install | Carried, still to do | New in v26.98.0 |
|---|---|---|
| Launcher | Start the release the way v26.96.0 is started. You reported the source launcher on 27 November 2026 | New: confirm the launcher of the running process before the stop and send it with your ready message. This release was not built to change the launcher |
| Go-ahead | Ozan's word before the stop (from v26.97.0) | The comparison of the wording records covers both migrations |
| Migration | 0325 (from v26.97.0) | 0326. Both in one runner run, 0325 first |
| Environment | `AIRWALLEX_WEBHOOK_SECRET_COLLECTIVE` after Ozan registers the second address (from v26.94.0) | Only the values of `APP_VERSION` and `BUILD_SHA` |
| Starts | One | Two: the first start runs one install step once; a second start, made at once, shows that it is recorded |
| The three read-only queries | None | Three read-only queries on a second copy of the backup. Query 2 and Query 3 are run on the day of the install, after step 9. The output of Query 2 goes to Ozan. The output of Query 3, table names and counts only, goes to Ozan and the lead. Query 1 is run when Ozan asks for it. None holds up the install |
| nginx | The two cache blocks, after the seven checks, if they are not yet in place (from v26.94.0) | None |
| Payment provider | The second notification address and its secret (from v26.94.0) | None. No Airwallex setting changes |
| Doors (step 9) | Twenty-two, the same as for v26.96.0 | None added to the list |
| Protected files | None differs from v26.96.0 | None |
| Readings to send back | Seven items still owed from earlier releases, and the four items for the check before payment (from v26.97.0) | The lines of both starts |
| Rollback | The rules of the earlier releases; two questions before anything is touched (from v26.97.0) | Three questions; Ozan decides every restore; the upgraded database is moved aside, named and never deleted |

## What this release is

**New in v26.98.0.** The owner's order of 29 November 2026 (`mspv/preflight/wx/WX_ORDER.md`), built to the design `mspv/preflight/wx/WX_PREFLIGHT_BUILD.md` and its part files, with the lead's rulings (`mspv/preflight/wx/WX_LEAD_DECISIONS.md`). In eight groups:

1. Managed Founders. A new engagement starts as Advising and asks for no level, letter or date. Only the company's founder confirms the move into Acting for the founder. The trial and its administrator controls are removed. A founder sees the partners working with the company and can stop one. Acting or speaking in a company's name needs Acting for the founder with a signed letter that has not ended.
2. Vehicles after a close or a wind-down. A Collective listing request that still waits is withdrawn when its vehicle is closed to new investors or wound down, and the message after the action says so. On a wound-down vehicle the Transfers tab shows one sentence in place of the transfer form, and a short note stands where money can still be recorded. The install step of point 3 above belongs to this group.
3. Vehicle outputs as spreadsheet files. Nine outputs can be downloaded as a spreadsheet file (CSV) from the screen that shows them. A Delaware vehicle can produce a cash statement. The hand-over archive holds the K-1 allocation and the tax slip data, or says that it holds none. The fee statement can be drawn by the fiscal year of the vehicle.
4. The partner workspace, first part. An associate sees "Delete" on Files, as the server already allowed. The page header and the post composer wrap on a phone. Contacts reads its lines from stored text and its table moves sideways on a phone. "Remove" on Team, "Delete note" on Notes and "Cancel at period end" on Billing each open a window that asks first.
5. The partner workspace, second part. A date is written as day, month, year ("25 Nov 2026"). A press of Reconcile on the Relationship Map reads the four lists, adds what the table lacks and says how many companies could not be added and which list could not be read. The invitation form on Team says what each access level can do.
6. Wording. Thirty stored lines have a second version in plainer words, and fifteen screens that held typed sentences now draw stored lines in their place.
7. Pipeline save. A new Pipeline card, a change to a card and a new line of a card's activity log are stored when they are made (`server/partnerWorkspaceStore.ts`, nine lines in three places). The save is tried once: if it fails, the step still answers and nothing tells the person. What was stored is there after a restart.
8. Eight small repairs: promoted deals of a firm that is not active are left out of the two lists that show promoted deals and of the waiting queue, with no promotion deleted or changed, and a read of one promotion by its id still returns it; a new Pipeline card, or a card whose company is changed, can name only a company the firm already works with, or none, and cards already stored are not touched; one card that names a company without a record no longer stops a firm's Pipeline page, while any other failure of that read still does; a Membership page that is open and connected attempts a refresh when the server changes a payment status in the chapter at one of three places, with a message that carries no name, plan or status, and other changes to a membership's payment send none; a founder's past broadcasts are read at the start; a short signal after an investor promotes a deal; four testing tools; and the server tries to save a founder's request to delete a workspace. Saving that request deletes nothing, archives nothing and changes no retention period.

   What the eight change depends on how the server is started. Each was tried in both forms on rehearsal copies, before and after the change where a "before" exists (`mspv/evidence/wx/wave_6/source_form/TABLE.md`). On a server started from source, as yours is reported to be, four things already worked before the repair, and this release changes nothing there that a person can see: the save of the deletion request and the three Pipeline saves of point 7, both tried with v26.96.0 itself; and the reading of past broadcasts at the start and the four testing tools, both tried with the code as it stood before the repair; of the four tools one was tried switched on, and the other three were not called. Started from the compiled file, none of the four worked before, and this release repairs them. The testing tools answer only when a setting is made that no part of the product makes, and there is no sign that it is made on your server. Where it is not made they answer as an unknown address, before and after. The promoted deals of a firm that is not active and the two signals were faults in both forms and are repaired in both. The two rules for Pipeline cards are new in both.

**Carried from v26.97.0, arriving with this install.** The owner's order of 28 November 2026 (`mspv/preflight/ww/WW_ORDER.md`). In five groups, as the v26.97.0 documents gave them:

1. The pages and buttons that the clean-up of test data needs can be reached. The administrator's company page opens for a company that is marked as test data, so its partner can be unlinked. The partner's Portfolio page lists such companies in a group of their own. The profile window lets nothing be saved or removed when it could not read the company. The Team tables scroll sideways on a phone.
2. The partner's yearly payment sends a shorter order reference to the payment provider (45 characters, where v26.96.0 sent 70 for the owner's attempt of 27 November 2026), and so does the payment at the referral price (44 characters). Capavate refuses a reference over 64 characters before anything is sent, and writes a log line when it does. The sentence a partner reads when a payment is refused is reworded.
3. A closed vehicle that is not listed, and a wound-down vehicle that is not listed or that carries its wind-down date, show one sentence where "Request Collective listing" was. Either the status Wound-down or a recorded wind-down date prevents a new listing and takes the stage menu off the card on the Pipeline board. "Make private" is hidden only on a wound-down vehicle that carries its wind-down date. One exception follows from that: an older record that is listed, has the status Wound-down and carries no wind-down date keeps "Make private" and its earlier Reach wording, and shows no new sentence while it is listed.
4. The page "Persona Tools" is "Firm Tools". A chapter can be renamed and, when no founder is filed under it, removed.
5. Managed Founders. An engagement can be ended and reopened. When a partner is unlinked from a company, or a sourcing record is withdrawn, Capavate also tries to end the engagement between the two and reports whether it did. A partner can withdraw a waiting request and a founder can decline one.

One more carried change is for you: the bundle verifier reads the release time with its own parser, so check 8 no longer depends on the Python version. On 27 November 2026 that check failed on your server on a date parse and `BUNDLE_OK` was not printed (`mspv/evidence/wv/live_2026-11-27_walkthrough/LIVE_WALKTHROUGH_v26.96.0_2026-11-27.md`, "Avinay's environment answer"). It should print now. If it does not, stop and send Ozan the output and the line of `python3 --version`.

What the two releases together change for the install, against v26.96.0:

- **Prices.** None changes.
- **The payment integration.** Three places only, all from v26.97.0: the two order references above and the length check before sending (`server/lib/airwallexGateway.ts`). No notification handler and no return page changes.
- **Schema.** No migration of this install adds a table, a column or an index. Both are guidance seeds.
- **Migrations.** Two, each identical in `migrations/` and `server/db/migrations/`: `0325_wave_g_guidance_seed.sql` (sha256 `7876962c3c0e42f40c7b820e3a6536ba28783d5007007b28838f2ec49adfcae9`, 227 records; `scripts/guidance/manifest_wave_g.json`) and `0326_wave_h_guidance_seed.sql` (sha256 7cb8b74a4bf20d2a97d88cde04056276e96d48b9f9c27b2f2784df5a0a2ebb91, 176 records; `scripts/guidance/manifest_wave_h.json`). Each is `INSERT OR IGNORE` statements only.
- **One install step at the first start.** New in v26.98.0. It is not a migration. It is the sixth entry in the list of steps the server runs once at its first start (`server/lib/dataOps/index.ts`). Steps 7 and 8 describe it.
- **Up to two rows at the first start, by the start-up seed of the tax lists.** New in v26.98.0. For each of the two Delaware forms the seed adds one draft list that names the K-1 allocation and the ledger statement, one version above the highest of the form. It adds it only where the current list of the form, the highest version that is not retired, is still a draft and does not yet name the ledger statement. On 28 November 2026 both live lists were in that state at version 1, so two new drafts at version 2 are expected; one is added if only one list still qualifies, and none if neither does. The earlier version stays as the record. The start log has a line for it (step 7).
- **Scheduled jobs.** None added and none changed: eighteen registered, as before.
- **Environment.** No new name. No changed server file reads an environment value that v26.96.0 did not read.
- **Server files that the install checks rest on.** `git diff cce7e3ce..fad18d24`, from the release commit of v26.96.0, is empty for `server/index.ts`, `server/lib/mspvSchedulers.ts`, `server/lib/applyRouteGuards.ts`, `server/lib/authMiddleware.ts`, `server/db/migrate.ts` and `server/db/connection.ts`. Under `server/lib/dataOps/` it shows the one new step and its entry in the list, and nothing else. server/routes.ts differs between cce7e3ce and the release commit by one line added and two removed, all from the repair that saves a founder's deletion request (the import of the save function at line 852, and the late lookup with its lint line removed near line 8287), and the two places that write the lines ending __dirname is not defined are not among the changes (they stand at lines 1130 and 1180, one line lower than at the base) (`mspv/evidence/wx/release/notes/ROUTES_TS_SENTENCE.md`).
- **Addresses.** v26.97.0 added eight, all for its new buttons. v26.98.0 adds ten read or founder addresses (two for the founder's list of partners and the stop, eight read-only downloads of the spreadsheet files) and removes two administrator addresses of the trial, which now answer 404. All sit behind the existing sign-in guard (`ENGINEERING_AND_VERIFICATION.md`, part 1, section 1).

The install writes no price, no payment, no membership, no seat, no engagement, no chapter and no row of BluePrint Catalyst Limited. It removes nothing. What the first start writes is four things and no other: the records of the two migrations (through the runner, before the start); the record of the install step, with what it withdrew and one audit row for each withdrawal (nothing, if no request is waiting on a closed or wound-down vehicle); the draft Delaware lists that the seed adds, two, one or none; and what every start writes today. Every other change to a record happens later, when a person presses a button. The owner's steps are in `OWNER_STEPS_v26.98.0.md`.

## Before you start

### Step 0. The healthz read

Do the healthz read of "Read this first" now, before anything else. Write down `version`, `migrationLedgerHighestApplied`, `uptimeSec` and the `degraded` list, and send them back ("What to send back", first items). If it is 26.96.0 with ledger 324, this is the expected route. If it is 26.97.0 with ledger 325, stop at this row, tell Ozan, and wait for the install clearance for that case. If it is anything else, stop and send Ozan the healthz output.

### New in v26.98.0

- **Wait for Ozan's word before step 4.** Steps 1 and 2 can be done before it. Directly before the install the lead makes read-only checks on the running v26.96.0, all signed in as the administrator, none of which you make:
  - the health read, again;
  - the list of wording records on live under the names the two migrations add (176 names and versions of 0326, and the 227 of 0325). For a new record: no record of that name is on live. For a second version of an existing record: live holds exactly the earlier version, approved, and not the new one. If a record of the same name and version already exists, the runner would keep it and skip its own, so the install stops there for a wording decision by the lead and the owner;
  - the two engagements and the two waiting requests of one partner's firm, so that the reading after the install has its "before";
  - one reading of promoted deals with the list of firms, to see that no firm that is not active has a live promoted deal naming a company;
  - carried from v26.97.0: the first step of the check before payment, only if you have sent the start log of the running v26.96.0 process (see below). It is for information and the install does not wait for it; and a reading of the referral-price attempts of one partner's program.

  In the shorter case, a server at v26.97.0 and ledger 325, Ozan's word for the install on v26.96.0 does not count, and you wait for the install clearance for that case. The lead makes these checks before that clearance, with two differences. The comparison of the wording records is made for the 176 names and versions of 0326 only, against the wording that v26.97.0 already installed: the 227 records of 0325 are expected to be there; a name that 0325 seeded and 0326 replaces must hold its first version, approved, and not the second; a new name of 0326 must have no record. The two checks carried from v26.97.0, the first step of the check before payment and the reading of the referral-price attempts, are not made on that route.
- **How many listing requests the install step will withdraw is not known before the stop.** One reading is on record: on 30 November 2026 at 00:16 UTC live held no waiting listing request at all (`mspv/evidence/wx/live/r02_spv_listing_requests.json`). That address is not read again, before the stop or after the install, because reading it is not proven to store nothing. If a request has been made since and its vehicle closed, the step withdraws it. What the step did is read from the start log (step 7).
- **The two values that change** are `APP_VERSION=26.98.0` and `BUILD_SHA` (the full 40-character value of `sourceCommit` in `backend/INSTALL_RECEIPT.json`; the check in step 9 compares the first eight characters).
- **No other environment line changes.**
- **More buttons nobody presses on live during the install and the checks.** "Create engagement", "Ask the founder to confirm the change", "Stop working with this partner", "Remove" on Team, "Cancel at period end", "Delete note", "Delete" on Files, "Add" on Contacts, "Reconcile", "Produce" on the Tax screen, and any "Download spreadsheet (CSV)". Opening a form and closing it again stores nothing.
- **Two more addresses not to read, signed in:** `GET /api/admin/pricing-models` and `GET /api/admin/bridge/delivery-config`. Each can write when it is read.
- **After the lead has said that the install is accepted, read the start log at every later start, made for any reason.** The start is in order only if it shows the sign of step 8: no line that begins `[data-ops] applied r98-01_withdraw_listing_requests_closed_vehicles:`, and the line `data-ops: applied=0 already=6 failed=0`. If it does not show the sign, change nothing, start nothing again, restore nothing, do not stop the server, and send Ozan every line that begins `[data-ops]` or holds `data-ops:`, or the words "no such line".
- **Confirm the launcher before the stop, and say whether the start log holds two lines.** Both are read-only. Both go to Ozan with your ready message, before his word for step 4.
  - The launcher: the command the running v26.96.0 process was started with, and the number and mode of its processes. With pm2: `pm2 describe <application name>`, the lines for the script, its arguments and the interpreter, and `pm2 list`. Do not print the environment. Expected, as you reported on 27 November 2026: source, `node_modules/.bin/tsx server/index.ts`, one process, fork mode. The other form is the compiled file, `node dist/index.cjs`. What your answer decides is in "Read this first", point 2. If it is neither form, or more than one process, change nothing and tell Ozan.
  - The two lines: whether the start log of the running process holds a line that begins `[wave58f] discount_pct domain heal FAILED` and a line that begins `[wave68] term domain fence install FAILED`. Both end `__dirname is not defined`. One read-only command finds them: `grep -n "__dirname is not defined" <start log file>`. Send the lines as they are, or the words "no such line", or the words "the start log of the running process is no longer held". You reported both at the start of v26.96.0 on 27 November 2026. Nothing is changed because of them in this install ("Part two of the release", point 2).
- **The three read-only queries.** They are in the next section. None is run between the stop of step 4 and the second start. Query 2 and Query 3 are run on the day of the install, after step 9 and after your report of the two starts, on a second copy of the backup. The output of Query 2 goes to Ozan; the output of Query 3 goes to Ozan and the lead.

### Carried from v26.97.0, still to do

- **Send the start log of the running v26.96.0, if you hold it, before the install.** Together with it: the number and mode of the application processes, and the working directory the process is started in. With pm2: `pm2 list` (the `mode` column and the number of rows for the application) and `pm2 describe <application name>` (read only the lines for the script path, the script arguments, the interpreter, the exec mode, the working directory and the paths of the log files). Do not print the environment. If you no longer hold that start log, say so; the first step of the check before payment is then left out and nothing else changes.
- **After the second start, send the same for v26.98.0.** This is what the check before payment rests on ("What to send back", "For the check before payment"). Until the lead has read it and made the check, nobody is told to pay.
- **Test writes not to make on live.** During the install and the checks nobody presses Remove, Withdraw referral, Remove from portfolio, Withdraw, Wind down, Unlink partner, End engagement, Reopen engagement, Withdraw request, Decline, or Rename or Remove on a chapter, and nobody pays ("Proceed to checkout"). Do not send a `DELETE`, `POST` or `PATCH` to a partner, founder or administrator address while signed in. The signed-out door checks in step 9 are safe: the sign-in guard answers before any handler runs.
- **Do not open the partner's Billing page, and do not read these addresses, signed in:** `GET /api/partner/me/subscription`, `GET /api/partner/me/billing`, `GET /api/partner/me/checkout/status`, `GET /api/founder/subscription`. Each can write when it is read. The Billing page is opened by the owner only, signed in as himself: once after the install, for his payment, after the check before payment has passed and the install is accepted.
- **Nothing for you to read or wait for at the migrations themselves.** Migration 0325 inserts 227 records and migration 0326 inserts 176. If a record of the same name, audience, language and version exists when the runner applies a seed, the runner keeps the existing record and skips its own. That is why the lead compares the names before the install and again after it (`POST_INSTALL_WALKTHROUGH.md`, sections 11 and 4.2).

### Carried, still to do or still in force

- **The launcher.** (From v26.96.0; answered.) On 27 November 2026 you reported the source launcher: `node_modules/.bin/tsx server/index.ts`, fork mode, one process. Start v26.98.0 the same way. New in v26.98.0: confirm it before the stop ("New in v26.98.0" above). If the launcher has changed since, or the application now runs as more than one process, change nothing and tell Ozan before you stop anything. This release was not built to change the launcher.
- **Write down the shell's current `ETag` now.** (From v26.94.0; repeated at every install.) `curl -sI "$APP_URL/index.html"` and note the `etag` line and whether a `cache-control` line is shown. The nginx checks after the install compare against it.
- **No new environment setting is required for the install.** (From v26.94.0.) The server reads one optional name, `AIRWALLEX_WEBHOOK_SECRET_COLLECTIVE`, which you add after Ozan sends you its value, in the separate step "Payment provider notifications" below. `AIRWALLEX_WEBHOOK_SECRET` keeps its current value. `COLLECTIVE_JOBS` stays unset, so the two hourly Collective jobs keep running; `MSPV_SCHEDULERS=off` stays as it is. Every other variable keeps its current value, including `MSPV_VAULT_KEY_V1`, `MSPV_SCHEDULERS`, `PARTNER_API_JOBS`, `PARTNER_API_ENVIRONMENT`, `PARTNER_API_KEK_V1`, `SMTP_MODE`, `AIRWALLEX_MODE`, `AIRWALLEX_API_KEY`, `AIRWALLEX_CLIENT_ID`, `COLLECTIVE_ENABLED`, `DEFAULT_CHAPTER_ID`, `APP_URL`, `PUBLIC_APP_URL` and `NODE_ENV=production`.
- **The scheduled jobs of the managed vehicle feature stay off.** (Carried; the state of the live server.) With `MSPV_SCHEDULERS=off` nine of the eighteen registered jobs are not scheduled on live; the other nine run (your report of 27 November 2026: 18 registered, 9 armed). The owner is told of this state. Nothing is asked of you.
- **`COLLECTIVE_LEGAL_COPY_JSON` is no longer read.** (From v26.94.0.) If it is ever set, the server ignores it and says so on the Guidance page and in the start-up log. Do not set it.
- **Partner API settings: done, leave as they are.** (From v26.94.0.) The two lines `PARTNER_API_ENVIRONMENT=live` and `PARTNER_API_KEK_V1` were set on 24 November 2026 (`mspv/golive/OWNER_NEXT_STEPS_2026-11-25.md`). This install neither sets nor removes them. Never change or remove `PARTNER_API_KEK_V1`; to rotate later, add `PARTNER_API_KEK_V2` beside it (`mspv/golive/PARTNER_API_SWITCH_ON_FOR_AVINAY.md`).
- **No SQL during this install, and no SQL on the live database at any time.** (From v26.94.0.) Nothing to run by hand, no ledger to edit, no row to change. If a step seems to need SQL, stop and ask Ozan. The three read-only queries of the next section are run on a copy of the backup, never on the database the server opens.
- **Never apply a migration by hand.** (From v26.94.0.) The runner applies each file once inside one transaction.
- **No test writes on live.** (From v26.94.0 and v26.95.0.) Do not make a payment, press Pay, Replace or "Check payment again", decide an application, upload or remove a document, sign a declaration, approve or retire a guidance record, send a test event from the payment provider, create a company, invite or remove a teammate, start a merger-and-acquisition initiative, or call `PATCH /api/founder/subscription/payment-method` while signed in. The owner's steps are after acceptance, through the screens (`OWNER_STEPS_v26.98.0.md`).
- **The readings still owed from earlier releases.** Read-only; change nothing. They are listed under "What to send back", "Carried, still to send".
- **The payment provider's event list** (from v26.94.0) is Ozan's step, in `OWNER_STEPS_v26.98.0.md`. It is not a condition of this install.

## The three read-only queries on the backup copy

New in v26.98.0. Three read-only queries belong to this release. They are for you, Avinay. None is run between the stop of step 4 and the second start, so the install does not wait for any of them. Query 2 and Query 3 are run on the day of the install, after step 9 and after you have sent the lines of both starts and the four items for the check before payment. They are run at the same moment and on the same copy, and nothing waits for their results. The output of Query 2 goes to Ozan. The output of Query 3 goes to Ozan and the lead, after its guard. Query 1 is run when Ozan asks for it, and in any case before a restore is decided. After a stop on a named line the server stays stopped. Query 1 can then be run on the second copy, which needs no server. No server is started for it, the backup itself is not opened, and it is no part of the three questions. Nobody runs them on the database the server opens.

What each is: an inventory. None is grounds for removing, archiving or changing anything. A person looks at what it lists, and what is done about a row is Ozan's decision.

- **Query 1** lists stored Pipeline cards that a person should look at before anyone goes back to an older version. On v26.96.0 and v26.97.0, a card that names a company of which Capavate has no live record makes the Pipeline page of that firm fail to load (answer 503), where the older list would otherwise show the card. That was shown on the compiled file of v26.96.0 and on the compiled file as it stood before the repair. For v26.97.0, and for a server started from source, it is inferred from the code and was not run. The backup is the database that a restore puts back, so the query is run on a copy of it.
- **Query 2** lists stored requests to delete a workspace. No release up to and including this one sends a notice of such a request or shows it on a page; the stored requests can be read in the database only. Whether the backup holds any depends on how v26.96.0 was started ("Read this first", point 2). Started from source, v26.96.0 stores a founder's request: in the run of 1 December 2026 one request left one row with the status `pending_admin_review`, and a second send left one row. So requests may be waiting in the live database today, with nobody told. Started from the compiled file, v26.96.0 answers the request with the success sentence and stores nothing, and the table of these requests is normally not there. Because of the first case the query is not held for later: you run it on the day of the install, after step 9, and its output goes to Ozan.
- **Query 3** is an inventory of the tables in the copy whose name begins with `kv_`, the form of the server's storage helper: which are there, and how many rows each holds. It shows presence and counts under a name in the backup copy. It does not show who wrote a row, when, under which version or in which form of start, and it prints table names and counts and no row. It bears on the places that this release leaves as they are, and it settles nothing about them by itself.

### The procedure

1. **What you read.** A second copy of the backup of step 4, placed in a folder of its own that you can write to. The backup of step 4 is taken with the server stopped, as one set with its `-wal` and `-shm` files; copy the whole set. Do not open the backup set itself: it is the only way back and it must stay exactly as it was taken, and a read can leave side files beside the file it opens (point 3). For a later copy of a running server's database, the copy must be one made by SQLite itself (the `.backup` command of the `sqlite3` tool, or `VACUUM INTO`) or one taken with the server stopped. The server keeps its database in the journal mode WAL, so recent writes can stand in the `-wal` file; a plain copy of the main file alone, taken while the server runs, can lack them and is not always a consistent state.
2. **How you open it.** Read-only, with this form first: `sqlite3 -readonly <file>`.
3. **One thing to know about that form.** In the trial run it read the copy correctly and did not change it, but SQLite put two side files beside it, ending in `-shm` and `-wal`, and left them there. In a folder that could not be written the same command stopped with "attempt to write a readonly database" and read nothing.
4. **The second form, for that case only:** `sqlite3 -readonly "file:<path>?immutable=1"`. It opens the copy as a file that nobody changes and, in the trial run, made no side file. Use it only on a stand-alone copy that is known to be complete, consistent and unchanging: one made by SQLite itself or taken with the server stopped, with every committed change in the main file. Do not use it on a raw copy of a database that is in use, not to get past a missing `-wal` file, and never on the database the server opens.
5. **Run the presence step first** (below), then the query or queries it allows. Query 3 needs none of the three tables; run it when the presence step shows `companies`, and stop as the presence step says when it does not.
6. **If the tool answers that `json_valid` is not a known function, stop and report.** Do not fall back to a simpler query.
7. **What you send.** For Query 1: the output goes to Ozan and the lead. It names firms, deal names and companies. For Query 2: the output goes to Ozan, by the channel he names, and to nobody else. It names accounts and companies and can hold free text, and it is not put with the release evidence. In your report of the install you write one sentence only: that the query was run and how many rows it listed, or which answer of the presence step stopped it. For Query 3: the output goes to Ozan and the lead, only when its guard has found it whole and after you have read it ("What you send" under Query 3).

### The presence step: which of the three tables are there

```sql
SELECT name AS table_present
FROM sqlite_master
WHERE type = 'table'
  AND name IN ('companies', 'kv_partnerPipeline', 'kv_workspaceDeletionRequests')
ORDER BY name;
```

- If `companies` is not in the answer, the file is not a whole copy of the server's database. Stop and report "incomplete input". Do not run Query 1 and do not report an empty inventory.
- If `companies` is in the answer and `kv_partnerPipeline` is not, no stored card can be read from that copy, and Query 1 is not run. Report this case too: it points to a copy that is not whole, because a database on which the server has started holds that table even when it holds no card, unless that step of the start failed. It is not an empty inventory.
- If `kv_workspaceDeletionRequests` is not in the answer, no stored request can be read there, and Query 2 is not run. That is all it means. It does not mean that nobody ever asked: v26.96.0 started from the compiled file answers a request with the success sentence and does not keep it, and a save that fails leaves no row either. Report the answer to Ozan in these words: "the table of deletion requests is not in the copy".

### Query 1: stored Pipeline cards to look at before a way back

It reads the table `kv_partnerPipeline` and, for each card whose stored company is text, looks up one company in `companies`. It leaves out removed cards and cards that name no company. It lists three kinds, told apart in the column `finding`:

| Kind | What it is | What it means |
|---|---|---|
| A, a text company with no live record | The stored company is text, not empty, and no record of `companies` with that id is without a removal mark | For a card that the older list would otherwise show, this is the kind that makes the Pipeline page of the firm fail to load on v26.96.0 and v26.97.0. The comparison is exact, so a company that is only spaces, or a live company's id with a space beside it, is listed here too. The query does not check that a card names a firm; the column `firm` shows it |
| B, the company is not text | A number, true or false, a list or an object stands in the field | Looked at by hand. A stored 0 or false does not stop the older Pipeline; the other values may. The query does not decide that |
| C, unreadable | The stored copy is not text, is not JSON, or is JSON and not an object | Listed so that somebody sees it, not because it is known to stop a page |

```sql
SELECT k.id AS card,
       CASE
         WHEN typeof(k.payload_json) <> 'text' THEN 'C unreadable: not stored as text'
         WHEN json_valid(k.payload_json) IS NOT 1 THEN 'C unreadable: not JSON'
         WHEN json_type(k.payload_json) <> 'object' THEN 'C unreadable: not an object'
         WHEN json_type(k.payload_json, '$.companyId') = 'text' THEN 'A text company with no live record'
         ELSE 'B company is not text'
       END AS finding,
       CASE WHEN typeof(k.payload_json) = 'text' AND json_valid(k.payload_json) IS 1
                 AND json_type(k.payload_json) = 'object'
            THEN json_type(k.payload_json, '$.companyId') END AS company_type,
       CASE WHEN typeof(k.payload_json) = 'text' AND json_valid(k.payload_json) IS 1
                 AND json_type(k.payload_json) = 'object'
            THEN json_extract(k.payload_json, '$.companyId') END AS company,
       CASE WHEN typeof(k.payload_json) = 'text' AND json_valid(k.payload_json) IS 1
                 AND json_type(k.payload_json) = 'object'
            THEN json_extract(k.payload_json, '$.partnerId') END AS firm,
       CASE WHEN typeof(k.payload_json) = 'text' AND json_valid(k.payload_json) IS 1
                 AND json_type(k.payload_json) = 'object'
            THEN json_extract(k.payload_json, '$.dealName') END AS deal_name,
       k.updated_at AS last_stored
FROM kv_partnerPipeline AS k
WHERE k.deleted_at IS NULL
  AND CASE
        WHEN typeof(k.payload_json) <> 'text' THEN 1
        WHEN json_valid(k.payload_json) IS NOT 1 THEN 1
        WHEN json_type(k.payload_json) <> 'object' THEN 1
        WHEN json_type(k.payload_json, '$.companyId') IS NULL THEN 0
        WHEN json_type(k.payload_json, '$.companyId') = 'null' THEN 0
        WHEN json_type(k.payload_json, '$.companyId') = 'text' THEN
             json_extract(k.payload_json, '$.companyId') <> ''
             AND NOT EXISTS (SELECT 1 FROM companies AS c
                             WHERE c.id = json_extract(k.payload_json, '$.companyId')
                               AND c.deleted_at IS NULL)
        ELSE 1
      END
ORDER BY finding, firm, card;
```

### Query 2: stored requests to delete a workspace

It reads the table `kv_workspaceDeletionRequests`. It leaves out a row that carries a removal mark. The column `finding` reads "as the request writes it" where five fields of the row are text (who asked, the company, the status, the time and the reason); "unexpected: a field is missing or not text" otherwise; and "unreadable" with its reason where the stored copy is not text, not JSON or not an object.

```sql
SELECT r.id AS request,
       CASE
         WHEN typeof(r.payload_json) <> 'text' THEN 'unreadable: not stored as text'
         WHEN json_valid(r.payload_json) IS NOT 1 THEN 'unreadable: not JSON'
         WHEN json_type(r.payload_json) <> 'object' THEN 'unreadable: not an object'
         WHEN json_type(r.payload_json, '$.userId') = 'text'
              AND json_type(r.payload_json, '$.companyId') = 'text'
              AND json_type(r.payload_json, '$.status') = 'text'
              AND json_type(r.payload_json, '$.requestedAt') = 'text'
              AND json_type(r.payload_json, '$.reason') = 'text'
           THEN 'as the request writes it'
         ELSE 'unexpected: a field is missing or not text'
       END AS finding,
       CASE WHEN typeof(r.payload_json) = 'text' AND json_valid(r.payload_json) IS 1
                 AND json_type(r.payload_json) = 'object'
            THEN json_extract(r.payload_json, '$.requestedAt') END AS requested_at,
       CASE WHEN typeof(r.payload_json) = 'text' AND json_valid(r.payload_json) IS 1
                 AND json_type(r.payload_json) = 'object'
            THEN json_extract(r.payload_json, '$.status') END AS status,
       CASE WHEN typeof(r.payload_json) = 'text' AND json_valid(r.payload_json) IS 1
                 AND json_type(r.payload_json) = 'object'
            THEN json_extract(r.payload_json, '$.userId') END AS account,
       CASE WHEN typeof(r.payload_json) = 'text' AND json_valid(r.payload_json) IS 1
                 AND json_type(r.payload_json) = 'object'
            THEN json_extract(r.payload_json, '$.companyId') END AS company,
       CASE WHEN typeof(r.payload_json) = 'text' AND json_valid(r.payload_json) IS 1
                 AND json_type(r.payload_json) = 'object'
            THEN json_extract(r.payload_json, '$.reason') END AS reason,
       r.updated_at AS last_stored
FROM kv_workspaceDeletionRequests AS r
WHERE r.deleted_at IS NULL
ORDER BY finding, requested_at, request;
```

How to read what Query 2 lists:

- The label "as the request writes it" means only that those five fields are text. It does not show who wrote the row or that its contents are right.
- The reason is empty for a request sent from the page, which has no field for it.
- A row does not say that the sender belongs to the company, and it does not say that the company exists. The address that receives the request does not check either. Whoever reads a row must check both before anything is done about it.
- A missing row does not say that nobody asked.
- Nothing is archived or removed on the strength of a row alone.

### Query 3: which tables of the storage helper are there, and how many rows each holds

Why it is there. Some parts of the server keep their records through one storage helper, which makes one table for each kind of record. Each such table has a name that begins with `kv_`. At seven places this release leaves a step as it is, and the documents describe each as the compiled file behaves: nothing is kept. On a server started from source the helper most likely loads at those places, and what stands behind each may already store. That is inferred from the code and was not run. The backup copy shows which tables in the helper's form exist and how many rows each holds. It does not show which code wrote them.

What it is. Which of these tables a file holds is not known beforehand, and a fixed statement that names a table the file does not hold stops with "no such table". So Query 3 is one statement that reads only the list of tables and the names of their columns, and writes one output line for each table whose name begins with `kv_`: a counting statement for a name in the helper's form, and a line noted "not counted" for any other name. So every such table has one line, but not every table is counted. What it writes is then run on the same file. Each pass opens the file read-only.

The two passes are two steps with a file between. Each step writes its output to one file and its errors to another, and prints its own exit code:

`sqlite3 -readonly -list -noheader <file> ".read query_3_helper_tables.sql" > q3_statements.sql 2> q3_errors_1.txt; echo "first pass: exit code $?"`

`sqlite3 -readonly -csv -noheader <file> < q3_statements.sql > q3_output.csv 2> q3_errors_2.txt; echo "second pass: exit code $?"`

Run both steps in a working folder of your own that holds the statement file; `<file>` is the path of the backup copy. The four files the steps write stay in that working folder. The steps are written for a shell of the sh family and were tried in bash. The four flags of form are part of the steps. If you use the second form of opening (point 4 of the procedure), use it in both passes.

```sql
SELECT statement_to_run
FROM (
  SELECT 0 AS part, '' AS helper_table,
         'SELECT ''helper_table'', ''rows_without_removal_date'', ''rows_in_all'', ''note'';' AS statement_to_run
  UNION ALL
  SELECT 1, m.name,
         CASE
           WHEN ltrim(m.name, 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_') <> ''
             THEN 'SELECT ' || quote(m.name) || ', '''', '''', ''not counted: the name is not in the helper''''s form'';'
           WHEN NOT EXISTS (SELECT 1 FROM pragma_table_info(m.name) AS c WHERE c.name = 'deleted_at')
             THEN 'SELECT ' || quote(m.name) || ', '''', count(1), ''no removal date column: all rows counted'' FROM "' || m.name || '";'
           WHEN (SELECT group_concat(c.name, ',')
                 FROM (SELECT name FROM pragma_table_info(m.name) ORDER BY name) AS c)
                = 'deleted_at,id,payload_json,updated_at'
             THEN 'SELECT ' || quote(m.name) || ', coalesce(sum(deleted_at IS NULL), 0), count(1), ''counted'' FROM "' || m.name || '";'
           ELSE 'SELECT ' || quote(m.name) || ', coalesce(sum(deleted_at IS NULL), 0), count(1), ''counted: the columns are not the helper''''s four'' FROM "' || m.name || '";'
         END
  FROM sqlite_master AS m
  WHERE m.type = 'table'
    AND substr(m.name, 1, 3) = 'kv_'
  UNION ALL
  SELECT 2, '',
         'SELECT ''end of list'', '''', '''', (SELECT count(1) FROM sqlite_master WHERE type = ''table'' AND substr(name, 1, 3) = ''kv_'') || '' tables whose name begins with kv_'';'
)
ORDER BY part, helper_table;
```

What it prints. A first line with the four column names: `helper_table`, `rows_without_removal_date`, `rows_in_all`, `note`. Then one line for each table whose name begins with `kv_`: its name, the count of its rows that carry no removal date, the count of all its rows, and a note. A line noted "not counted" carries the name and the note and no count; that is a different outcome from a count of 0. Then a last line, "end of list", with the number of such tables. On a file that holds none of them it prints the first line and the last, with the number 0, and does not fail.

- The note reads "counted" for a table with the helper's four columns. It reads "counted: the columns are not the helper's four" where the removal date column is there and the columns differ. It reads "no removal date column: all rows counted" where that column is not there; the first count is then empty. It reads "not counted: the name is not in the helper's form" for a name that holds a character the helper never writes; such a name is printed and is not put into a counting statement.
- A whole output begins with the line of column names and ends with the line "end of list". Whether an output is whole is decided by the guard below and by nothing else.

The guard. It is five checks, in this order. Each is a stop by itself.

1. Each pass ended with exit code 0. Each step prints its own.
2. Both error files are empty: `wc -c q3_errors_1.txt q3_errors_2.txt` gives 0 for each. Any line in either file is a stop, whatever it says.
3. The first line of `q3_output.csv` is the line of column names, and the last line is `"end of list","","","<number> tables whose name begins with kv_"`. The commands are `head -n 1 q3_output.csv` and `tail -n 1 q3_output.csv`.
4. Every line between the first and the last is four fields with commas between them, of which the first is a table name that begins with `kv_`, with or without a quotation mark before it. Any other line is a stop. This command counts the lines that are not of that form, and must give 0: `sed '1d;$d' q3_output.csv | grep -c -v -E '^"?kv_[^,]+,[^,]+,[^,]+,[^,]+$'`
5. The number of lines that are of that form is the number in the last line. The command of check 4 without `-v` counts them.

At a stop you report which check stopped you, and pass on no list, neither an empty one nor a shorter one. A table name that holds a comma makes its line a stop at check 4. That is intended; report it.

What it shows: which tables in the helper's form that copy holds, and how many rows each holds.

- Rows. A table with rows shows that rows are present under that name in the copy, so something was stored under it at some time. It is not proof of who wrote them. The helper is not the only writer of such tables: other code writes two of them with statements of its own (`server/emailStore.ts:180`, `server/lib/founderQaDurableStore.ts:204`), and for `kv_partnerAttributions` and `kv_partnerSpvs` the table below names the other paths.
- No row. A table that is there with no row shows that no row is present. It does not show that the helper was asked for that name. Migrations 0125 and 0126 make four tables in the helper's form whatever the helper does: `kv_partnerSpvs`, `kv_partnerFunds`, `kv_partnerSpvPositions` and `kv_partnerFundCommitments` (`server/db/migrations/0125_wave_b_backups.sql:67-90`, `server/db/migrations/0126_wave_b_backups_repair.sql:52-75`). The code that runs at a start makes the same four (`server/db/connection.ts:1615-1633`). Two more are made by modules of their own: `kv_emailStoreOutbox` (`server/emailStore.ts:147-157`) and `kv_provisionalPartnerAttributions` (`server/lib/companyReferralClaims.ts:64`, `:99-108`). For any other name no other creator was found in the searched tree of this release (`server/`, `shared/` and `scripts/`, the tests left out; older trees were not searched). There an empty table is consistent with the helper having been asked for the name, by a read or by a write, and does not prove it; a read makes the table too (`server/lib/storePersistenceShim.ts:284-285`, `:60-73`).
- Not counted. A line whose note begins "not counted" carries no count. It is reported as a table that was not counted, and not as a table with no row.

What it does not show: the contents of any row. It prints no id, no stored copy and no date of a row. It tests whether a row's removal date is empty and returns no date. It does not identify what made a table. So it does not show who wrote a row, when, under which version or in which form of start, or whether a row is right. A table is taken for one of the helper's by its name and its columns only. A table that is absent does not show that nobody ever asked: in the compiled form the request is answered and nothing is stored.

The tables of the places this query is for:

| Table | What its rows are | Was another creator found in the tree of this release |
|---|---|---|
| `kv_partnerAttributions` | Second copies of the records that link a firm to a company | Yes. The server reads it at a start where the typed table gives no row, so the table can be there on any host; nothing else writes it |
| `kv_partnerSpvs` | Vehicles of a firm | Yes. It is read at a start and written by three other paths, and migrations 0125 and 0126 make it. Neither the table nor its rows say anything about the place this query is for |
| `kv_publicApplyRateBuckets` | The counts of the limit on the public application form. The id of each row is an internet address. The query prints the count of rows and no address | No |
| `kv_dscVoteStoreChapter` | Votes with their chapter | No |
| `kv_mutedAuthors`, `kv_reportedPosts` | Mutes and reports of posts | No |
| `kv_investorTaxRequestStore` | Investors' requests for tax documents | No |
| `kv_maDiscussStore` | Records of merger discussions | No |
| `kv_financialRequestTokens` | Links for an accountant. The id of each row is the link's token. The query prints no token | No |
| `kv_workspaceDeletionRequests` | Requests to delete a workspace. Query 2 lists them | No |

Where the last column reads "No", no other creator was found in the searched tree of this release. Older trees were not searched, and the query does not identify a creator. So such a table in the backup is consistent with a late lookup of the helper having worked at least once on that database, and does not prove it.

What you send. The output holds table names and numbers and nothing of a row. It goes to Ozan and the lead only when the guard has found it whole, and after you have read it. Three things are not passed on unread: a name whose line is noted "not counted", which is not in the helper's form; any other name that does not read like the name of a store of the product; and any text in an error file, which can quote what it failed on. Say that there is such a line and of what kind, and the lead decides whether the text itself goes further.

### The limits of the queries

- All three were tried on made-up rows only, in scratch files opened read-only, with the `sqlite3` command line 3.46.1 and again through a second SQLite, 3.53.1 (`mspv/evidence/wx/wave_6/preflight_queries/README.md`, `RESULT.txt`, `RESULT_query_3.txt` and `RESULT_query_3_guard.txt`). They were never run on the live server or on a copy of its database.
- In those runs a write through the read-only connection was refused, and the scratch files had the same checksum after each run as before.
- The second form of opening was tried on one checkpointed copy standing alone, and on no other. A copy whose newest changes were still in its `-wal` file was not tried.
- A file that holds the card table and no `companies` table was not tried. The instruction to stop there and report "incomplete input" is an instruction, not a result of the run.
- Query 3 on made-up tables: on a file with seven tables whose name begins with `kv_` it listed the seven, and a marker text that stood in every id of those tables was not in the output. On a file with three empty tables it listed three lines of 0 and 0. On a file with none it printed the first line and the last, with 0, and ended without an error. A file with 600 empty tables gave 602 lines.
- The guard of Query 3 was tried on the same made-up files with bash 5.3.9 and GNU grep 3.12. A counting statement made to fail was stopped three ways: the second pass ended with exit code 1, its error file held the error, and 6 lines of the form stood against 7 in the last line. A first pass on a file name that does not exist, and one that could not read the statement file, each ended with exit code 1 and an empty output. A table whose name holds a comma was stopped by checks 4 and 5. Not tried: another shell than bash, another grep than GNU grep, a settings file of the tool together with the guard, and a copy with changes still in its `-wal` file.
- One settings file of the `sqlite3` tool, which turns the column names on and draws boxes, changed nothing where the four flags were given. Nothing else that a settings file can hold was tried.
- The four statements printed here are, character for character, the files `presence.sql`, `query_1_cards.sql`, `query_2_requests.sql` and `query_3_helper_tables.sql` in `mspv/evidence/wx/wave_6/preflight_queries/`, which travel inside the installer under `backend/`.

## Install sequence

Work in a fresh release directory, for example `/opt/capavate/releases/v26.98.0`. Keep the release directory that is live now as it is.

There are nine steps, after the healthz read of step 0. Steps 1 and 2 are those of the v26.97.0 runbook with new values. The earlier step 3 is now two steps, 3 (wait) and 4 (stop and back up); steps 5 and 6 are the earlier steps 4 and 5. Steps 7 and 8 are two starts where earlier installs made one. Step 9 holds the three checks that the earlier runbooks numbered 7, 8 and 9.

1. **Verify the bundle.** (After the healthz read of step 0.) In the outer package folder: `sha256sum --check SHA256SUMS.txt`, then `python3 verify-bundle.py capavate_v26.98.0_FULL_INSTALL.zip "$expected"` with the 64-character value from `SHA256SUMS.txt`. It prints `8 shell stamp ok: ...` before the last line (check 8, the page-shell time). Its migration check (check 6) compares every migration file present in both folders byte for byte, requires exactly one file for each number from 0257 to 0326 in both, and refuses any migration above 0326 (`mspv/packaging/verify-bundle.py`). The last line must be `BUNDLE_OK`. Stop on any other result. New in v26.98.0: the file name, the version the verifier expects (26.98.0) and the highest migration (0326). Carried from v26.97.0: the parser of check 8 ("What this release is").
2. **Stage.** Unzip the installer into the new release directory. Use `unzip`, which keeps the file times; the page-shell time is what gives nginx a new validator. In `backend/`:
   - `node scripts/verify-install.mjs` must print `INSTALL_TREE_OK mode=integrity version=26.98.0 checked=<n> cwd=<path>`; it checks every file against the manifest, the version 26.98.0 in the receipt and package files, and that the release migrations it names, now including 0325 and 0326, are present in both migration folders and byte-identical (`scripts/verify-install.mjs`). Keep this line. The path after `cwd=` is part of the evidence for the check before payment. The application must later be started from this same `backend/` folder;
   - `npm ci --include=dev --no-audit --no-fund`;
   - `node scripts/verify-install.mjs --runtime` must print a `RUNTIME node=...` line and `INSTALL_TREE_OK mode=runtime version=26.98.0 ...`; it needs Node 20 or newer;
   - `SPEC_ROOT="$PWD/spec" npm run sacred` must print a line starting `SACRED OK: 48/48 files match enforced identities` (`scripts/sacred_check.sh`). No protected file differs from v26.96.0.
3. **Wait for Ozan's word.** Do not go on until Ozan has told you that the checks before the install are done ("Before you start"). Steps 1 and 2 do not touch the running release and can be done before it.
4. **Note the database and uploads the service uses, then stop and back up.** (Carried, unchanged.) Before stopping, note the absolute path of the database file the running service opened (its start-up log line `[db] Opening SQLite at: <path>`; `server/db/connection.ts`) and the path of its uploads, and note the release directory that the process manager and nginx point to now. If you cannot confirm the database path, stop and ask Ozan. Then stop every worker and the application server first. Only then copy that database file **together with its `-wal` and `-shm` files** as one set, and back up the uploads, the environment and the process-manager configuration. Never delete a `-wal` file on its own: it holds committed data. This copy is the database at ledger 324 as the stopped v26.96.0 left it; in the shorter case it is the database at ledger 325 as the stopped v26.97.0 left it. It is the only way back ("Rollback"). New in v26.98.0, three things at this step. First, what the stop loses depends on the launcher you confirmed: if the server was started from the compiled file, a Pipeline card or a stage change made since its last start is lost at this stop and is in no backup; if it was started from source, no such loss was seen in the rehearsal ("Read this first", point 2). Second, take a second copy of the database set now, into a folder of its own that you can write to; the read-only queries are run on that second copy and never on the backup itself. Third, the window of the install opens here and stays open until the lead's word that the install is accepted. From this moment until step 7 no process serves a request.
5. **Set the values.** `APP_VERSION=26.98.0` and `BUILD_SHA` from `INSTALL_RECEIPT.json`. Change nothing else now.
6. **Run the migration runner with the server stopped, against that same database file.** The server finds its database from `DATABASE_URL` (`file:` or `sqlite:`), then `SQLITE_PATH`, then `./data.db` in its working directory (`server/db/connection.ts`); the runner reads only `DATABASE_URL`, or else `./data.db` in the directory it is run from, and never `SQLITE_PATH` (`server/db/migrate.ts`). So always give it the absolute path: in the new `backend/`, with `db_path` set to the absolute path of the live database you confirmed in step 4, run `NODE_ENV=production DATABASE_URL="file:$db_path" npm run db:migrate` for every run. `npm run db:migrate` runs `tsx server/db/migrate.ts` (`package.json`). Its output starts `[migrate] Connecting to sqlite at <path>`: that path must be the one you noted.
   - **First run** (new in v26.98.0: the file names and the counts). Read the last lines, not only the `Applying` lines. Expected: the run records exactly two migrations, `0325_wave_g_guidance_seed` and then `0326_wave_h_guidance_seed`, in that order, and its summary line, which has the form `Driver=sqlite total=<n> applied=<n> skipped=<n> deferred=<n>`, shows `applied=2` and `deferred=1`. In the shorter case, from 26.97.0 at ledger 325: exactly one migration, `0326_wave_h_guidance_seed`, and `applied=1`. The runner may list `0040_perf_indexes` beside them and warn about individual optional indexes in it; it then reports that file as left pending for retry and ends with `Exit 0`. Judge the run by the recorded migration names and the final counts, not by the number of warning lines. `0040_perf_indexes.sql` is an existing optional index migration that the runner keeps pending on purpose, not part of this release, and is not counted as pending by healthz (`server/lib/migrationIntegrity.ts`, `KNOWN_DEFERRED`). The output may also contain a `warn` line `[db] v25.33 fee seed failed (continuing)`; earlier builds print the same line at start.
   - **Second run.** Then run it a second time. Expected: `applied=0` and `deferred=1`. The runner may list `0040_perf_indexes` again and warn about it again; that file stays pending.
   - This is the behaviour you saw on 27 November 2026 with two migrations (2 applied, then 0). The runner is unchanged in this release. The exact lines of both runs, as rehearsed on the built release from ledger 324, are in `FINAL_RELEASE_RECEIPT.md`, "Rehearsals"; if a line there differs from the form given here, the receipt is right.
   - Keep both outputs for Ozan. Stop and send Ozan the output before starting the server if the first run records anything other than 0325 and 0326 in that order, if anything other than `0040_perf_indexes.sql` is left pending, or if the counts are not `applied=2` and then `applied=0`. In the shorter case the checks stand beside these: stop if the first run records anything other than 0326 alone, or if the counts are not `applied=1` and then `applied=0`. The rule on what may be left pending is the same.
   - What the two migrations do. 0325 seeds 227 guidance records, every one approved, stamped 28 November 2026, actor `migration:0325`: 191 for partners, 28 for administrators and 8 for founders; four of them are a second version of a line that an earlier release seeded. 0326 seeds 176 guidance records, every one approved, actor `migration:0326`: 131 for partners, 35 for founders, 6 for administrators and 4 for every audience; 146 are new names and 30 are a second version of an existing line. Where a second version is added, the earlier version stays stored and the screens read the newer one. Each record is added only where none stands for its exact name and version; a record already there is kept and the seed's own is skipped, which is why the comparison before the stop is made. Neither migration changes the schema, rewrites a row or touches an earlier guidance record or its history (`scripts/guidance/manifest_wave_g.json`, `scripts/guidance/manifest_wave_h.json`; `SCREEN_TEXT.md`).
7. **The first start.** Start the new release on the same database, every worker on the same release, with the same launcher as before, as one process in fork mode, from the `backend/` folder of step 2. Before starting, confirm that the service will open the same database file the runner used and the original uploads path you noted in step 4. Keep the whole start log, from the first line, and do not shorten it. The log lines are JSON with the text in the field `message`, so a line is found by its message, not by its first characters.

   New in v26.98.0. Read these lines and send them, each as it is printed:
   - every line that begins `[data-ops]` or holds `data-ops:`;
   - the line that begins `[mspv-w3-seed] w4:g4`;
   - any line that begins `[ip2772 one-shot] schema:`, or the words "no such line";
   - the scheduler summary line (below).

   **The first start is complete only when the log holds these two lines, in this order:**

   ```
   [data-ops] applied r98-01_withdraw_listing_requests_closed_vehicles: <n> row(s) touched, 0 skipped
   data-ops: applied=1 already=5 failed=0
   ```

   `<n>` is the number of listing requests the step withdrew. It can be 0. Send it; it is the only thing reported about the step on an install that goes as planned.

   | What the first start shows | What you do |
   |---|---|
   | Both lines above, in that order | Go on to step 8 at once |
   | Only one of the two lines, or neither, also where no line says "failed" | Stop. Change nothing and start nothing again. Send every line that begins `[data-ops]` or holds `data-ops:`, or the words "no such line", and wait for the lead |
   | `[data-ops] FAILED r98-01_withdraw_listing_requests_closed_vehicles: <message>. Remaining ops not run; will retry on next boot.` with `data-ops: applied=0 already=5 failed=1` | Stop the server at once. Make no health read first. Change nothing else. Send the two lines and wait |
   | `data-ops: applied=0 already=0 failed=0 skipped=bridge_not_hydrated` | Stop the server at once. Make no health read first. Change nothing else. Send the lines and wait. No step was run |
   | `data-ops runner failed (non-fatal): <message>` and no summary line | Stop the server at once. Make no health read first. Change nothing else. Send the lines and wait |
   | `[mspv-w3-seed] w4:g4 failed: <reason>`, followed by a warning line `[mspv-w3-seed] 1 seed slot(s) failed: w4:g4` | Stop, even when the two lines of the install step are clean. Change nothing and start nothing again. Send the lines and wait |
   | A line that begins `[ip2772 one-shot] schema:` | Send it. No signed-in reading is made until the lead has answered |

   The seed line of the tax lists on an install that goes as planned begins `[mspv-w3-seed] w4:g4: ` and ends `and 2 draft tax manifests added`. Between them it names five other counts, each expected to be 0. A number other than 0 in the middle, or a last count other than 2, is reported to the lead and is not a stop. The last count is 2 if both Delaware lists still qualify, 1 if only one qualifies, and 0 if neither does. A list qualifies while its highest version that is not retired is a draft that does not name the ledger statement; on 28 November 2026 both did. The seed checks this at every start. On the second start the last count is 0 if the lists have not changed since the first start, and the same holds for a later start against the successful start before it.

   You do not restart the server to clear a line that is a stop.

   Carried, unchanged: the boot log must also contain the usual readiness lines and no new error line. Two lines that a start from source can log are not new with this release; they are quoted at the end of this runbook, point 2. It must contain:
   - the scheduler summary line `mspv schedulers disabled, partner api jobs started (N job(s)), collective jobs started [collective_presentation_payment_expiry, collective_membership_lapse]`, with N = **18**. N is the number of jobs in the registry, armed or not, not the number running (`server/index.ts`, `server/lib/mspvSchedulers.ts`). If it reads `collective jobs disabled`, `COLLECTIVE_JOBS=off` is set somewhere: tell Ozan; it is removed after the install is accepted, not between the two starts;
   - the line `[mspv-scheduler] started 9 job(s): collective_presentation_payment_expiry, collective_membership_lapse, partner_intake_batch, partner_intake_mail, partner_intake_expiry, partner_sponsorship_expiry, partner_webhook_delivery, partner_access_override_audit, partner_weekly_statement`;
   - a separate line `partner api runtime ready (... jobs: ...)` naming the **seven** partner API jobs, as before;
   - if `COLLECTIVE_LEGAL_COPY_JSON` were set, one line saying it is ignored. On live it is not set, so this line should not appear.
8. **The second start, at once.** New in v26.98.0. After a complete first start, and before the health read and every other check: stop the server, start it once more in the same way, and send the same lines as in step 7. This start must show the sign that the install step is recorded:

   - no line that begins `[data-ops] applied r98-01_withdraw_listing_requests_closed_vehicles:`, and
   - the line `data-ops: applied=0 already=6 failed=0`.

   | What the second start shows | What you do |
   |---|---|
   | The sign: no line for the step, and `data-ops: applied=0 already=6 failed=0` | Go on to step 9 |
   | The step's line again, with `0 row(s) touched, 0 skipped`, and `data-ops: applied=1 already=5 failed=0` | Stop. Change nothing and start nothing again. Send the lines. One more start is made only on the lead's word. If that start prints the step's line again, stop the server at once. Make no health read first. Change nothing else |
   | Anything else | Stop. Send the lines and wait. Where the line is one of the three of step 7 that say "stop the server at once", do that |

   Why two starts: the server prints both lines of a complete first start without checking that its own record of the step was stored. Only a start that finds the record, and so prints no line for the step, shows that it is there.

   This is one more start than the install of v26.96.0 made. The check before anyone pays comes after this step, not between the two starts, because the second start stops the process the check would have read. The start log of this second start is the one the check rests on.
9. **Check health, the served files and the doors.**
   - **Health.** `curl -s "$APP_URL/api/healthz"` must show `version` **26.98.0**, `buildSha` starting `fad18d24`, `migrationLedgerHighestApplied` **326**, `migrationLedgerHighestOnDisk` **326**, `migrationLedgerPendingCount` **0**, `migrationLedgerAgree true`, `vaultKeyPresent true`. If the service reports ledger 324 or 325, stop and send Ozan both runner outputs; confirm which database the runner and the service opened before doing anything else. The `degraded` list must show nothing that was not there in the read you took before the install, and no `data_op_failed`.
   - **The served bundle.** `curl -s "$APP_URL/"` must reference the installer's entry assets `index-DQI2da-w.js` and `index-D7PBsirY.css`. On live nginx serves these files itself, so if it still shows the previous release's assets (v26.96.0: `index-RCV9sOnp.js` and `index-DspGemj-.css`), look first at what nginx serves (its `root` or the release link it points to), not at the application process. If the cause is not clear, stop and ask Ozan. Do not change nginx in this step.
   - **The doors.** (Carried; all twenty-two, the same as for v26.96.0.) Send these with no session. Every one must answer **401**, never 200 and never 500. The global route guard (`server/lib/applyRouteGuards.ts`) requires an administrator on every `/api/admin/` path and a signed-in user on every other `/api/` path before any route runs, so the placeholder id `x` is fine.
     - `POST /api/admin/partners/x/collective-seat/release`;
     - `PUT /api/admin/partners/x/test-designation`;
     - `POST /api/admin/collective/members/x/allow-renewal`;
     - `GET /api/admin/collective/members`;
     - `POST /api/admin/partner-integrations/x/webhooks/x/test`;
     - `GET /api/admin/investor-email`;
     - `GET /api/admin/collective/renewal-worker-config`;
     - `GET /api/partner/me/collective-seat`;
     - `GET /api/investor/companies/x/promotion-eligibility`;
     - `GET /api/collective/me/payment-entries`;
     - `GET /api/collective/gate-state`;
     - `POST /api/partner/me/checkout/reconcile`;
     - `GET /api/collective/kyc-documents/mine`;
     - `DELETE /api/collective/kyc-document/x`;
     - `GET /api/admin/legal/consents`;
     - `GET /api/investors/x/profile`;
     - `GET /api/dev/profile-outbox`;
     - `GET /api/dev/profile-audit`;
     - `POST /api/admin/collective/applications/x/fee/check-cancellation`;
     - `GET /api/payments`;
     - `GET /api/investor/ma/initiatives`;
     - `PATCH /api/founder/subscription/payment-method`.

   No door is added to the list. The addresses that v26.97.0 and v26.98.0 add sit behind the same guard, and neither `server/lib/applyRouteGuards.ts` nor `server/lib/authMiddleware.ts` is changed by either release.

   Who does what: this is your install check, on the server you install, and you send all twenty-two with no session. The door results from the server were not sent with v26.96.0 and are still owed; this run settles them. The lead does not repeat them on live after this install (`POST_INSTALL_WALKTHROUGH.md`, section 2). Door results from the rehearsal: `FINAL_RELEASE_RECEIPT.md`, "Rehearsals".

**After step 9: the report first, then Query 2 and Query 3 on the same day.** New in v26.98.0. First send Ozan the lines of both starts and the four items for the check before payment, and then the other items of "What to send back to Ozan" that you hold by then: the healthz reply, the served-bundle line, the door results and anything that did not match. Do not hold any of them for the queries: the check before payment rests on the first of them. Then, with the release up and the doors answered, run the presence step, then Query 2 and then Query 3 of "The three read-only queries on the backup copy", on the second copy of the backup that you made at step 4. The running server and its database are not touched, and the backup itself is not opened. Send the output of Query 2 to Ozan and to nobody else; requests may be waiting in it that nobody has been told of. If the presence step does not allow the query, send Ozan that answer instead. Send the output of Query 3 to Ozan and the lead, after its five checks and after you have read it; at a stop, report which check stopped you and send no list. Nothing is archived, removed or changed on the strength of a row, by you or by anyone; what is done about a request is Ozan's decision.

The results of the two queries follow separately on the same day, and nothing else waits for them. The nginx check and the nginx change do not wait for either query. Make the nginx change in the next section, once, after its seven checks, if it is not yet in place, and run its read-only checks. Do "Payment provider notifications" when Ozan sends you the secret.

**After a stop, what the lead does.** A further start is made only where the design of this install permits it (`mspv/preflight/wx/WX_PREFLIGHT_BUILD.md`, section 8.2), and only on the lead's word. There are two such cases. A first start that printed no summary line and no line marked "stop the server at once": he allows one further start. A start that prints the step's line where the sign was expected, as that further start can, or as the second start of step 8 does when it prints the line with 0 rows after a complete first start: exactly one more start is made, to see the sign of step 8. No further start is made in a state that is already known not to be accepted: a `FAILED` line or `failed=1`, `skipped=bridge_not_hydrated`, `data-ops runner failed`, the step's line printed again on that one more start, or a reading of the audit rows that does not count. In such a state the server is stopped, at once where a line of the start log shows the state and on the lead's word where it follows from the reading; it stays stopped, nothing else is changed, and Ozan decides ("Rollback"). After the lead's word that the install is accepted the rule is another: you do not stop the server on the lines of a later start, you keep the state and tell the lead ("Rollback"). He accepts the install only after a start that shows the sign, and after one reading of his own that counts the audit rows of the install step. He makes that reading once, signed in, only after the start that shows the sign and before he accepts, and only on a stop. On an install that goes as planned it is never made, and only the number printed at the first start is reported. Whether the state is one that can be accepted is settled by the lead on the lines you send, never by you alone. Whether the backup is restored is settled by Ozan ("Rollback").

## Keeping browsers from holding an old page shell (nginx, once, after step 9)

Carried from v26.94.0, still to do. No change in this release: nothing in this section is new in v26.98.0, and this release needs no nginx change of its own. Your report of 27 November 2026 says that the two cache blocks are being added; it does not yet say that the change is made, and the result of `nginx -t` and of the header checks is still owed.

- **If it is not yet in place:** do it, once.
- **If it may already be in place:** how to tell: the read you took before the install (`curl -sI "$APP_URL/index.html"`) shows `cache-control: no-cache`, and `nginx -T` shows the two blocks below in the server block for the Capavate host. If both are true, the change is in place: do not add the blocks again, skip to "Read-only checks after the install and the reload" and run those checks. If only one is true, stop and send Ozan the current server block.

**Why.** On the live server as last read, `GET /` and the files under `/assets/` are served by nginx with no `Cache-Control` line. A browser can then keep an old page shell after an install and keep asking for assets the new release no longer has. The application itself cannot set the header on live, because nginx answers these requests before the application sees them. Two things are done about it:

1. **The installer already helps.** The three page-shell files (`frontend/index.html`, `backend/dist/public/index.html`, `backend/server/public/index.html`) carry the release commit's time instead of the fixed date, so a file served by nginx gets a new validator (`ETag`, built from the file's time and size) after every install. `verify-bundle.py` check 8 confirms it, and the packager refuses to seal a release whose shell time equals the previous release's. This works only if the files are installed with their times kept (unzip does this; a plain copy that sets the time to now also changes it, but then every install looks new).
2. **The header needs two small nginx blocks (your part).** The application also sends the right header when it serves the files itself (`no-cache` for the shell, a one-year `immutable` line for hashed files), but on live nginx serves them. Please add the two blocks below, once, after the checks that follow.

### Before you change nginx: read the current configuration

Run `nginx -T` and read the server block for the Capavate host. Check each of the seven points. **If any point fails, stop and send Ozan the current server block; do not add the blocks.**

1. `/` and the fallback for application paths (for example `/founder/dashboard`) must reach the shell by an internal redirect to `/index.html`, as the last element of `try_files` (`try_files $uri $uri/ /index.html;`). Then the exact block below applies to all three.
2. No block of the form `location ^~ /assets/ { ... }` exists. If one does, it stops the asset rule below from being used.
3. Find the location that serves `/` today and the location that serves `/assets/` today. If either uses `proxy_pass`, stop (adding `location = /index.html` without `proxy_pass` would stop proxying that address). If `root` or `alias` is set in either of them (or in a regex location that serves `*.js` or `*.css`) and is not also set at server level, repeat that same `root` line in both new blocks. A new location does not inherit `root` or `alias` from a sibling; without it, hashed scripts or the shell itself answer 404. Do not copy an `alias` into the regex block unchanged: `alias` strips the location prefix, and the regex address still starts with `/assets/`. If you cannot tell which `root` applies, stop. If `root` is set at server level only, nothing to repeat.
4. If the server block sets any `add_header` lines, copy them into both new blocks. A location that has its own `add_header` stops inheriting the server's. (The read of `GET /` before v26.94.0 showed none; that is what was seen, not a rule.)
5. Validators stay on: there must be no `etag off;` and no `if_modified_since off;`.
6. The new hashed-file rule must be the first regex location that matches a hashed file under `/assets/`. If an earlier `location ~` or `location ~*` (for example one matching files by extension such as `.js`, `.css` or images) already matches such a file, stop: it either keeps serving those files without the new header, or, if the new block were placed before it, would take them over without its `root`.
7. Keep the lines exactly as shown below: the one-year line has no `always` (a missing hashed name must not be cached for a year, and `add_header` without `always` is not sent on error answers).

### The two blocks

Put these inside the server block for the Capavate host, next to the existing `location /` block, and after any regex location that you checked under point 6 is not an earlier match:

```
location = /index.html {
    add_header Cache-Control "no-cache";
}

location ~ "^/assets/.+-[A-Za-z0-9_-]{8}\.[A-Za-z0-9]+$" {
    add_header Cache-Control "public, max-age=31536000, immutable";
}
```

Notes: the second pattern is quoted on purpose, because nginx reads an unquoted `{` as the start of a block. It matches only files whose name carries the build's eight-character hash (for example `index-` followed by eight characters and an extension); the three fixed-name logos under `/assets/` do not match and keep their present behaviour. If the existing configuration needs a `root` (point 3) or other `add_header` lines (point 4), add them inside both blocks. Then run `nginx -t`. Reload only if it prints `syntax is ok` and `test is successful`.

### Read-only checks after the install and the reload

Before the install, read and write down the shell's current `ETag` (`curl -sI "$APP_URL/index.html"`; it is the v26.96.0 shell's value). After the install:

- `curl -sI "$APP_URL/"`, `curl -sI "$APP_URL/index.html"` and `curl -sI "$APP_URL/founder/dashboard"` each show `cache-control: no-cache` and an `etag` different from the one you wrote down.
- The same three requests with `-H 'If-None-Match: "<the old etag>"'` answer **200**, not 304.
- Read the script the newly served shell names (the first `assets/index-` script in `curl -s "$APP_URL/"`, which is the entry script of this release, not the previous release's), and run `curl -sI` on that address: it must answer 200 and show `cache-control: public, max-age=31536000, immutable`. Do not request the previous release's file (`index-RCV9sOnp.js` for v26.96.0): it can answer 404, or it can pass against a leftover file and prove nothing about this release.
- `curl -sI "$APP_URL/assets/capavate-logo-dark.png"` does not show `immutable`.

If `/` or `/founder/dashboard` shows no `cache-control` line while `/index.html` does, point 1 does not hold on this server: send Ozan the output. No other request is needed; these are reads only.

### Rollback of this part

Remove the two blocks, run `nginx -t`, reload. The installer's shell time is harmless on its own.

## Payment provider notifications (after the install)

Carried from v26.94.0, still to do. No change in this release, apart from the rule for the restart in point 3: v26.98.0 touches no notification handler and no Airwallex setting. Your report of 27 November 2026 says that the second secret is not yet added. This step does not hold up the install; it is done when Ozan sends you the secret.

On 27 November 2026 at 14:24 UTC live showed 1,634 notifications refused for their signature and no accepted notification (`mspv/evidence/wv/live_2026-11-27_walkthrough/LIVE_WALKTHROUGH_v26.96.0_2026-11-27.md`, section 3, P9). Payments still confirm through the return page and the "Check payment again" controls; notifications are the second path for a person who closes the page early. The order of steps:

1. Ozan, in the provider's web app: the event list of the address already registered is reduced to `payment_intent.succeeded` and `payment_intent.cancelled`. (His step; `OWNER_STEPS_v26.98.0.md`.)
2. Ozan registers `https://capavate.com/api/airwallex/webhook/collective` in the provider's web app with the same two events. The provider gives that address its own secret.
3. Ozan passes that secret to you by a secure channel, never by chat, email or ticket. Add it to the service environment as `AIRWALLEX_WEBHOOK_SECRET_COLLECTIVE`, in the same place as `APP_VERSION`, and restart the application with the same launcher. Do not change `AIRWALLEX_WEBHOOK_SECRET`. Carried from v26.97.0, for this restart: tell Ozan before you restart and send the new start log afterwards. New in v26.98.0: this restart is made after the lead's word that the install is accepted, not between the two starts of the install and not before that word. It is a later start, so its log is read by the rule under "Before you start": it must show the sign of step 8. If it does not, change nothing, start nothing again, restore nothing, do not stop the server, and send the lines.
4. Read-only confirmation: healthz shows the same values as in step 9 and the boot log shows no new error line. Send Ozan the health JSON. Do not ask the provider to send a test event: a test event is signed with a different key and shows as refused, so it proves nothing. The first real notification after a real payment is the proof.

The older address `/api/webhooks/payment-gateway` must never be registered in the provider's web app. The two addresses that are registered are shown on both administrator payment cards under "Webhook endpoints": "Subscriptions: /api/webhooks/payment-gateway/airwallex" and "Collective: /api/airwallex/webhook/collective".

How the server reads the two secrets, as built (`server/lib/airwallexGateway.ts`, `server/lib/airwallexCollective.ts`, `server/collectiveBillingStore.ts`, `server/paymentGatewayAdapter.ts`): `AIRWALLEX_WEBHOOK_SECRET_COLLECTIVE` is optional and the existing `AIRWALLEX_WEBHOOK_SECRET` is not changed; either secret is accepted on either address, because the check does not know which address was called. A secret that is empty or only spaces counts as not set. Of these four files v26.97.0 changed only `server/lib/airwallexGateway.ts`, and in it only the length check of the order reference; v26.98.0 changes none of the four. The reading of the secrets is as it was.

## What to send back to Ozan

New in v26.98.0:

- The `version`, `migrationLedgerHighestApplied` and `uptimeSec` from the healthz read before the install.
- With your ready message, before the stop: the launcher of the running process with the number and mode of its processes, and the two start-log lines that end `__dirname is not defined`, or the words "no such line", or the words "the start log of the running process is no longer held".
- Where the pre-install backup of step 4 is kept (the folder, not its contents).
- The `BUNDLE_OK` line, the `8 shell stamp ok` line and the `verify-install.mjs` success lines (version 26.98.0), the integrity line with its `cwd=` path in full.
- The `SACRED OK: 48/48` line.
- The `db:migrate` output of both runs (`applied=2`, then `applied=0`; in the shorter case `applied=1`, then `applied=0`).
- From the first start (step 7): every line that begins `[data-ops]` or holds `data-ops:`; the line that begins `[mspv-w3-seed] w4:g4`; any line that begins `[ip2772 one-shot] schema:`, or the words "no such line"; the `mspv schedulers ...` summary line with its job count and the collective jobs part; the `[mspv-scheduler] started` line; and the `partner api runtime ready` line with the seven job names.
- From the second start (step 8): the same lines.
- The healthz JSON after the second start.
- The served-bundle line showing the entry assets.
- The twenty-two door results.
- Query 2, run after step 9: one sentence that it was run and how many rows it listed, or the answer of the presence step that stopped it. Nothing of the output is in this report; the output goes to Ozan only. This sentence, and the output of Query 3 after its five checks, follow separately on the same day; no other item of this list is held for them.
- Query 1, if Ozan asked for it: the answer of the presence step and the output.
- Anything at all that did not match. A mismatch is not a failure on your side; it is information Ozan needs before anyone signs in.

For the check before payment (carried from v26.97.0). Four things, none of which needs a request to the server. Send them as soon as healthz shows 26.98.0 after the second start. In the shorter case the check before payment is not made; send the four all the same, because the lead's other readings rest on the same logs:

| # | What | How |
|---|---|---|
| 1 | The number and mode of the application processes. Expected: one process, fork mode | With pm2: `pm2 list`, the `mode` column and the number of rows for the application |
| 2 | The working directory the application process is started in. Expected: the `backend/` folder that `verify-install.mjs` printed after `cwd=` in step 2 | With pm2: `pm2 describe <application name>`, the line for the working directory. Do not print the environment |
| 3 | The start log of v26.98.0, whole, from the first line of the second start. The log of the first start as well, as it is | The log file of the process manager, as it is |
| 4 | The application log from the second start up to the moment you send it | The same file or files, as they are |

What the lead reads in items 3 and 4, so that you know what a gap would mean. Each line is found by the text in its `message` field:

| Line | Expected |
|---|---|
| `[db] Opening SQLite at: <path>` | Present, with the path you noted in step 4 |
| A warning holding `[collectiveSchemaSelfHeal] 0243/0318/0320 incomplete` and `WAVE5_SCHEMA:` | Absent |
| `[managedFounderStore] hydrated <n> profile(s), <m> engagement(s)`, or `[managedFounderStore] hydrate failed (non-fatal):` | One of the two present |
| Any line holding the tag `[wave38EventLedgerSchema]` | Absent, up to the moment of the check |
| `investor email worker started` | Present |
| `[mspv-scheduler] started 9 job(s): ...` | Present |
| `[hydrate] adminContactsStore: loaded N contacts, M revisions` | Present, with N above 0. This one is not needed for the check before payment; two readings of a company page are made only with it |

You do not have to judge these lines. Send the logs as they are; if a line is missing or an unexpected one is there, the lead decides. If the logs cannot be sent, say so at once: the check is then not made and nobody is told to pay. For the first step of the check, before the install, the same four items for the running v26.96.0 process are asked for under "Before you start"; that step is left out if you do not hold that start log.

Carried, still to send:

| # | Reading | From |
|---|---|---|
| 1 | The `nginx -T` reading of the seven points (or the current server block, if a point did not hold), the `nginx -t` result, and the read-only header checks of the nginx section. If the blocks were already in place: one sentence saying so, and the header checks. | v26.94.0 |
| 2 | After the notification step: one sentence confirming `AIRWALLEX_WEBHOOK_SECRET_COLLECTIVE` is set (never its value) and the healthz JSON after the restart. | v26.94.0 |
| 3 | One sentence confirming `COLLECTIVE_JOBS` is not set in the service environment. | v26.94.0; repeated at every install |
| 4 | That the server can make outbound secure connections. Your report of 27 November 2026 did not state it. | Follow-up of 25 November 2026 |
| 5 | The line printed by `python3 --version` on the server. | v26.96.0, after check 8 of the bundle verifier failed on a date parse |
| 6 | Whether the application was restarted between 28 November 2026, 14:29:48 UTC, and the stop of step 4, and if so when. The `uptimeSec` of the healthz read before the install answers it; one sentence is enough. | The lead's readings of 28 November 2026 |
| 7 | Whether the start log of v26.95.0 holds the two lines quoted at the end of this runbook, point 2. Only if that log is still kept. | v26.96.0 |

Answered with v26.96.0 and asked again before the stop of this install: the launcher (source, by your report of 27 November 2026; "Before you start"). Answered with v26.96.0 and not asked again: the number of proxies (one), the site address setting, the upload size limit, the synchronised clock, and the absence of the mail warning (your report of 27 November 2026); and the line about partner jobs waiting for the key, which the lead's read of the administrator's environment page settled on 27 November 2026 (`mspv/evidence/wv/live_2026-11-27_walkthrough/LIVE_WALKTHROUGH_v26.96.0_2026-11-27.md`, section 1). If any of these has changed since, say so.

## Acceptance after the install (Ozan and the lead, signed in, read-only)

Nothing here writes data, with one stated exception: every reading of a partner address stores one row in the request limiter's own table, as every partner page view does. The full list is `POST_INSTALL_WALKTHROUGH.md`.

In this order:

1. **The evidence of the day.** The lead reads the lines of both starts and the four items you sent for the check before payment. No signed-in request is made after the install before this. This is the order of an install that goes as planned. The one signed-in reading that counts the audit rows of the install step is made only after a stop, after a start that shows the sign ("After a stop, what the lead does"); it is not a condition of an install that goes as planned.
2. **The check before payment, step 2.** (Carried from v26.97.0.) On an install that goes as planned from v26.96.0 it is the first signed-in reading after the install. On an install accepted after a stop, the lead's one count of the audit rows comes before it, once, after the start that shows the sign. In the shorter case, from v26.97.0 at ledger 325, this check is not made. Any attempt still pending is a stop: nobody is told to pay until it is resolved with the payment provider's own record. The check has three stated limits. It cannot tell one kind of pending attempt from another. One link of its evidence is accepted by the lead with a stated limit, for this check only. The referral price is read for Trendwell Ventures' program only. (`POST_INSTALL_WALKTHROUGH.md`, section 4.1; `INSTALL_CLEARANCE_v26.98.0.md`.)
3. **The wording records.** The lead lists the records under the names of 0325 and of 0326 and compares them with the two seed files: 227 records created by `migration:0325` and 176 created by `migration:0326`, all approved, none missing and none differing. Beside the answers he saved before the stop, the same comparison shows whether any record that was there before the install has changed; none may have. No page of this release is opened before this comparison has passed (`POST_INSTALL_WALKTHROUGH.md`, section 4.2).
4. **The readings.** Read-only readings of single addresses, as the administrator and as the Trendwell Ventures managing partner: the readings carried from v26.97.0 and the readings new in v26.98.0. Each list says which readings are left out on purpose (`POST_INSTALL_WALKTHROUGH.md`, section 4.3). One of the new ones reads the archive status of one test company, which must answer as it did on 1 December 2026: active, with no archive date and no retention date. It checks that one company only.
5. **The owner's own first look.** Pages opened by the owner signed in as himself, with nothing pressed that stores: the eight pages carried from v26.97.0 and the pages of v26.98.0. No page of NOVA Robotics Inc. is opened, for reading or for pressing (`POST_INSTALL_WALKTHROUGH.md`, section 4.4).
6. **The lead's word.** The install is accepted by the lead's word, after the readings. Only then are the owner and others told that the site is up.

The Billing page is opened by nobody but the owner. His steps open it once after the install, for his payment, after the check before payment has passed and the install is accepted. What he may see on it before he presses anything is in `POST_INSTALL_WALKTHROUGH.md`, section 4.4, "Billing".

Carried, still open from the earlier acceptances:

7. **Page cache header** (from v26.94.0): open until the nginx change is made; then the lead reads the headers of the home page and of one script.
8. **The label on the three legal notices** (from v26.94.0): the stored notices and the served script were read and are correct; the label itself was not seen on a screen, because it is shown inside the application form. It is seen when Ozan applies for his Collective seat (`OWNER_STEPS_v26.98.0.md`).
9. **Billing "Payment method" card and Settings billing section as a founder sees them** (from v26.95.0): not looked at on live, for the reason given with v26.95.0; confirmed then by a read of the served script.

If any of these does not look as described, note the item number and what you saw; nothing needs to be undone.

## Owner steps after acceptance (no code)

These are in `OWNER_STEPS_v26.98.0.md` (inside the installer at `backend/mspv/golive/OWNER_STEPS_v26.98.0.md`). It carries every outstanding step and decision from the earlier owner steps, those written for v26.97.0 among them, and adds this release's. The files `OWNER_STEPS_v26.97.0.md`, `OWNER_STEPS_v26.96.0.md`, `OWNER_STEPS_v26.95.0.md` and `OWNER_STEPS_v26.94.0.md` stay in the same folder.

Three points matter for you.

- The owner does not start his steps until acceptance is given, because a rollback loses everything written after the install. His first step is the payment, and after a payment a rollback is no longer a plain step ("Rollback", the first question).
- If the owner's payment is refused outright at a first checkout, he reads one sentence that begins "We could not start your payment, and nothing was charged.", and the server log then holds one warning line whose message begins `partner checkout refused: attempt` and carries the word `source`. Ozan may ask you for that line. If the log holds a line that begins `partner checkout held: attempt`, or one that begins `order reference refused before sending`, send it to Ozan as soon as you see it. Each line names the attempt or the first characters of its reference, and the length of the reference.
- Please do not press any of the new buttons yourself, and do not press "Unlink partner".

## Rollback

There is one way back: stop, restore the backup taken before the install, start 26.96.0. Release 26.96.0 does not start on the upgraded database. In the shorter case, a server that ran 26.97.0 at ledger 325 before the install, the release to start is 26.97.0, on its own backup; it does not start on the upgraded database either, and 26.96.0 is never started on that backup. Everything written after the backup is lost by the restore: every record made on 26.98.0, what the install step withdrew, and every draft Delaware list that the first start added. A payment made at the provider in between still exists at the provider.

**Who decides.** Ozan decides every restore of the install backup, before the lead's word that the install is accepted and after it. The lead orders none and you make none on your own. The lead prepares three answers and a recommendation, and Ozan decides on them.

These rules hold, as before: never edit the migration ledger, never delete migration rows, never re-apply a migration by hand, never restore `dist/` alone and never mix release trees. The migration runner is not run on the way back. To undo the nginx change, remove its two blocks, run `nginx -t` and reload.

Between the install and a rollback decision, nobody should pay, press Replace or "Check payment again", decide an application, sign a declaration, upload or remove a document, approve a record, create a company, invite a teammate or start an initiative. During the install and the checks nobody presses the buttons listed under "Before you start", and nobody pays ("Proceed to checkout").

### Back to v26.96.0 with the pre-install backup

New in v26.98.0: who decides, the third question, and the rule that the upgraded database is set aside and kept at every restore. The two first questions are carried from v26.97.0, and the rest from v26.94.0.

The v26.96.0 build refuses a database at ledger 326 at start: its start-up check finds that the highest applied migration is newer than its highest migration file (`server/lib/migrationIntegrity.ts`, the check named `highest_migration_mismatch`). The refusal begins "[boot] Database schema is out of date. Run 'npm run db:migrate' then restart." and ends "Run npm run db:migrate. Aborting boot." On a rollback that advice must not be followed: the old runner cannot fix a database that is ahead of its code. **Do not run `db:migrate`. The rollback is the backup: restore it.** The refusal is not free of side effects. In the rehearsals of v26.94.0 and v26.96.0 the old build ran its start-up seeds and started a worker before the check, and the upgraded database file changed during the refused boot. So never start the v26.96.0 build on the upgraded database, not even as a test.

**What you do first, and what you do not do.** On a line that this runbook names "stop the server at once", or when the lead raises the question of going back on his readings and tells you so, you stop every worker and the application server, change nothing else, and send the lines the lead asks for. On such a line you make no health read first. Nothing is moved, nothing is restored and the old release is not started. Query 1 changes nothing and can be run in this state, on the second copy of the backup, when Ozan asks for it ("The three read-only queries on the backup copy"). After the lead's word that the install is accepted you do not stop the server on the lines of a later start: you keep the present state and tell the lead.

**The three questions.** The lead answers them for Ozan from the server's log from the first start of 26.98.0 on, which is the log you already send the start lines from, and by asking. No address of the live site is read for them, and no copy of the database is opened.

1. Has anyone paid, or tried to pay, since the backup was taken? This includes an attempt whose outcome is not known. If so, the payment or the attempt is first reconciled with the provider's own record, and Ozan decides how it is honoured.
2. Has a partner key been issued since the backup was taken? In the log the issue of a key is a request line with `POST /api/admin/partner-integrations/:integrationId/keys`. If so, the key is not in the restored database. Do not remove or replace `PARTNER_API_KEK_V1`.
3. Has the server done anything else since its first start that reaches outside Capavate or that a person did: mail handed over, a sign-in, any press?

What the lead may ask you for, and its limits. The request lines of the log from the first start on, and the number of lines that hold `[email] sent` and of lines that hold `[email] send FAILED`. Send the numbers of the mail lines only, never the lines themselves. The log is evidence in part and never the whole: a request that a partner's own system makes with its key to an address under `/api/v1/partner-integrations` prints no request line, and a job that ran prints a line only when it failed. So a line is a sign that something was done, and the absence of a line is not a sign that nothing was. That is why the third question never has a plain no, and why Ozan decides.

**If Ozan decides not to restore,** the upgraded state is kept as it is and nothing is restored.

**If Ozan decides to restore,** the lead passes his word on, and you do this, in this order:

1. Stop every worker and the application server, if they still run.
2. Move the upgraded database and its `-wal` and `-shm` files, where they exist, as one set, to a place outside the path the server opens, under a name that says what it is, for example the release, the word "upgraded" and the date. Report that place to the lead. The set is never deleted, never overwritten by the restore, and never opened by the old release.
3. Restore the pre-install database together with the `-wal` and `-shm` files that came with the backup, at the same path, so that no `-wal` or `-shm` file of the upgraded database is left beside it.
4. Restore the uploads, the environment and the process-manager configuration from the same backup. Switch the application and the nginx paths back to the v26.96.0 release directory (in the shorter case, the v26.97.0 release directory).
5. Start it with the same launcher as before and confirm healthz (`26.96.0` / `cce7e3ce`, ledger 324 of 324, pending 0) and the served assets `index-RCV9sOnp.js` and `index-DspGemj-.css`. In the shorter case confirm healthz `26.97.0` / `5a2f0367`, ledger 325 of 325, pending 0, and the served assets `index-DUqCFwjF.js` and `index-CZTFHXf6.css`, as the production build record of v26.97.0 names them (`mspv/evidence/ww/release/PRODUCTION_BUILD_RECORD.md`).

What the restored copy does not hold:

- Nothing that was written after the backup: an engagement created, confirmed, stopped, ended or reopened, a request withdrawn or declined, a chapter renamed or removed, a profile removed, a partner unlinked, a sourcing record withdrawn, a note, file or contact, an entry that a press of Reconcile added, a Pipeline card, a payment attempt and its history, and every audit and history row of these.
- What the install step withdrew. With the restore those listing requests are waiting again and the record of the step is gone.
- Every draft Delaware list that the first start added: two, one or none (step 7).
- None of the 227 records of migration 0325 and none of the 176 of migration 0326. The restored database is at ledger 324 and holds the wording of v26.96.0 only. In the shorter case the restored database is at ledger 325: it holds the 227 records of 0325 with the wording of v26.97.0, and none of the 176 of 0326.
- A payment made at the provider after the install. It still exists at the provider; the restored database does not show it, and no code brings it back. That is why the first question is asked before anything is moved.
- A file uploaded since the backup. The set-aside database does not hold the file, and the uploads folder is put back from the backup. The lead names to Ozan the uploads he knows of; an upload nobody saw is not covered.
- A Pipeline card or a stage change that the stopped v26.96.0 held only in memory, if it was started from the compiled file. It was lost at the stop of step 4 and is in no backup. If it was started from source, no such loss was seen in the rehearsal; a card whose save failed is in no backup in either case ("Read this first", point 2).

One thing to look at before a restore: Query 1 of "The three read-only queries on the backup copy". It is run on the second copy of the backup and needs no server; no server is started for it, and neither the backup itself nor the upgraded database is opened. The backup is the database the restored v26.96.0 opens. A stored card of kind A in it makes the Pipeline page of its firm fail to load on v26.96.0, where the older list would otherwise show that card. That was shown on the compiled file of v26.96.0; for a server started from source, as yours is reported to be, it is inferred from the code and was not run. Under v26.96.0 the page cannot be used to remove such a card, because the page does not load. The inventory is for Ozan to read before he decides; nobody removes a card on the strength of it.

Decide quickly: the longer the new release runs, the more is written that the backup does not carry.

In the shorter case, a server that ran v26.97.0 before the install: the same way back, to v26.97.0 and its backup at ledger 325 (build `5a2f0367`), which refuses a database at ledger 326 in the same way. The steps above are the same, with the release directory, the health values and the served assets of v26.97.0 that steps 4 and 5 name. v26.96.0 is never started on a backup at ledger 325.

Both ways back were rehearsed on 1 December 2026, before the release was cut, with the sealed installers of v26.96.0 and of v26.97.0 and the tree of this release at its last product commit, `f2fa01ce`. In each, the older build was started on a copy of the upgraded database and refused it, with exit code 1 and the check `highest_migration_mismatch`; nothing was listening afterwards and the copy was still at ledger 326. The older build then started on the restored backup, at 324 of 324 and at 325 of 325, with no line at error level. The set moved aside and the backup set were unchanged at the end (`mspv/evidence/wx/release/engineer/README.md`, part b). The rehearsal does not show that anything written after the backup survives; nothing does.

The rehearsal for the release as cut, with the refusal as it was printed: The way back is the restore of the backup: no run of an older build on a database that this release wrote to is part of it. The rehearsal, mspv/tools/wx/wx_rollback_rehearsal.sh, was run by the release engineer on 1 December 2026 on f2fa01ce with the sealed installers of v26.96.0 and of v26.97.0, each read only, and ended WX_ROLLBACK_REHEARSAL_OK, exit code 0, in both routes. From v26.96.0 the release applied 0325 then 0326 and a second run applied none; the sealed v26.96.0 build refused a copy of the upgraded database (exit code 1, highest migration mismatch, nothing listening, the copy still at ledger 0326) and started on the restored backup at 324 of 324 with no failed data step and no error line; the upgraded file set that was moved aside and the backup set were unchanged at the end, by their SHA-256. From v26.97.0 the same held with 0326 applied alone and the older build at 325 of 325. It was not run again on the release build commit because nothing it uses differs between the two (mspv/evidence/wx/release/engineer/CUT_1_NO_CHANGE_SINCE_f2fa01ce.txt; consoles rollback_26.96.0_console.txt and rollback_26.97.0_console.txt in the same folder). It does not show that anything written after the backup survives a way back; nothing written after the backup does (`mspv/evidence/wx/release/notes/ROLLBACK_REHEARSAL.md`).

### Turning notifications off without a rollback

Carried from v26.94.0. No change in this release.

If notifications cause trouble, remove both `AIRWALLEX_WEBHOOK_SECRET` and `AIRWALLEX_WEBHOOK_SECRET_COLLECTIVE` and restart. Both addresses then refuse every notification (401 on the general address, 503 on the Collective one) and the return page and the "Check payment again" controls keep confirming payments. Nothing that a notification already recorded is undone this way; only a restore of the backup does that. The restart is a later start: read its log by the rule under "Before you start".

## Part two of the release: what it adds to the install

No change in this release: v26.98.0 has one part, and everything it adds to the install is in the sections above. The heading is kept so that the order of the runbook is the order of v26.96.0. In short, against v26.96.0:

| Matter | With this install |
|---|---|
| Migrations | Two: `0325_wave_g_guidance_seed.sql`, 227 approved guidance records (from v26.97.0), and `0326_wave_h_guidance_seed.sql`, 176 approved guidance records (step 6) |
| Schema | No table, no column, no index by a migration |
| Environment | No new name and no changed value, apart from `APP_VERSION` and `BUILD_SHA` |
| Install step at the first start | One, new in v26.98.0: it withdraws listing requests left waiting on closed or wound-down vehicles (steps 7 and 8) |
| Starts | Two |
| Jobs, doors, nginx, payment provider settings | Nothing |
| Protected files | None differs |

Four things to know:

1. **The server does not start if the two migrations have not run.** In production mode the start-up check stops the boot with "Database schema is out of date. Run 'npm run db:migrate' then restart." and "Migration integrity FAILED: [highest_migration_mismatch]" (`server/lib/migrationIntegrity.ts`). If you see it after step 6, the runner did not record the migrations on the database the service opens: stop and send Ozan both runner outputs. Do not set `SKIP_DB_DOCTOR`.
2. **Two log lines that are not from this release.** A server started from source logs two lines that end `__dirname is not defined`, one beginning `[wave58f] discount_pct domain heal FAILED` and one beginning `[wave68] term domain fence install FAILED`. A server started from the compiled file does not log them. You saw both at the start of v26.96.0 on 27 November 2026, so the two steps are known to fail on the live server at every start; a third line named with v26.96.0, "FAILED to resolve version", was not seen. That third line is written only when `APP_VERSION` is not set; the server then reports its version as "unknown". Step 5 sets `APP_VERSION=26.98.0`, so it is not expected. In the rehearsal from source it appeared without the setting and did not appear with it (`mspv/evidence/wx/wave_6/GATES_wave_6.md`, "Source-form rehearsal, second half"). If you see it, the setting did not reach the process: stop and tell Ozan. Each of the two lines reports a start-up step that did not run; the start goes on. Each step is a second assurance of a rule that a numbered migration also installs, so the live database most likely holds both rules by its migrations. That is inferred from the code and was not checked on live. The two steps are in `server/lib/applyWave58fDiscountDomain.ts` and `server/lib/applyWave68TermFences.ts`, which neither v26.97.0 nor v26.98.0 changes, so the lines are expected again at both starts from source. They are not repaired in this release: a repair would let a step that changes a stored rule run for the first time at the first start of an install, and that needs its own rehearsal and Ozan's word. Before the stop you are asked whether the log of the running process holds them ("Before you start"). After the install, send them back with the log as they are. One line at warning level belongs here too: `[db] v25.33 fee seed failed (continuing)`, followed by its reason. In the rehearsals it was written at every start from source, by v26.96.0 and by this release alike, and not by the compiled file. Its cause was not traced, and it was not read on live. The start goes on. If your log holds it, send it as it is.
3. **One start-log line you may not have seen before.** At a start, where the database holds at least one stored broadcast of a founder, the log holds one line at information level with `hydrate.milestoneBroadcastStore` and a `count`, the number of stored broadcasts that were read (`server/lib/hydrateStores.ts:369`). The line is written only when the count is above zero. The code that writes it is the same in v26.96.0, so on a server started from source it is not new; it is new only against a server started from the compiled file, where that reading failed. It is information; send it with the log.
4. **No screen of this release was looked at on live before this install.** The pages were checked on a local copy with made-up data. The first look on live is the owner's, after the check before payment and the comparison of the wording records have passed (`POST_INSTALL_WALKTHROUGH.md`, section 4.4).

Release commit `fad18d24d54bf1589e9e31a1ae3afe8224a6bad3`, 2026-12-01.


## About this copy

This copy of the document is inside the installer. The installer is sealed first, and the rehearsals, the bundle proof and the final reviews are made on that exact file afterwards, so their results cannot be written into it. Where this copy would carry such a result it says where the result is. The results are in the copy of this document in the outer package and in the Rehearsals and Reviews sections of FINAL_RELEASE_RECEIPT.md. The installer that is delivered is the very file that was sealed and rehearsed; its SHA-256 stands in DELIVERY_SHA256SUMS.txt beside the outer package.
