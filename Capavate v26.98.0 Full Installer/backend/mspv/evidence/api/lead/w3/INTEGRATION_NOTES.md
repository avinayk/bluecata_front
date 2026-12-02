# Partner Integration API hub, Wave 3: lead integration notes

Contract: `mspv/preflight/api/W3_INTERFACES.md` (AM-API-42 to AM-API-46, sections 2 to 11), addendum 6.2 and 6.3, amendments AM-API-64 to AM-API-69. Pre-fold Wave 2 head `370ffdfd`. Wave 3 integration code head: `a61e04f0` (the merges and wiring below; the only product change after the Group C merge `ff0149bb` is the removal of one dead export).

## 1. What was merged, in order

| Step | Commit | What |
|---|---|---|
| Group A | `750d9a9a` merges `api/w3a` `fe60a53f` (code `dac04305`) | `server/lib/partnerIntake/access/{profileStore,profileResolver,writeDoors,overrideAuditJob}.ts`, `api/accessProfileRoutes.ts`, `admin/accessProfileAdminRoutes.ts`, the transfer hook in `intakeCommand.ts`, `accessProfile` on `GET /companies/{id}`, `network_private` in `companyVisibility.ts`, 51 door calls in 21 files, 4 reason codes, 2 guidance constants; 6 test files, 201 tests. |
| Group B | `beca6af7` merges `api/w3b` `45d7c806` (code `4479a385`) | `client/src/components/founder/RequireAccessProfile.tsx`, `client/src/lib/accessProfile.ts`, read-only forms of CapTable, ExitWaterfall, RoundDetail, Rounds, ApplyToCollective, the lock glyph in `AppShell.tsx`, the network notice on the founder Dashboard, `server/lib/networkAudience.ts`, the nine Collective listing decisions, `shared/partnerIntakeAccessCopy.ts`; 10 test files, 186 tests. |
| Group C | `ff0149bb` merges `api/w3c` `0090230b` (code `b222c9bd`) | `AccessProfilePanel.tsx` on the Companies tab, Network count (dashboard, overview card), Network badge and filter, `network_private` export column, guide section 16, `scripts/demo/api_w3_tier_fixtures.mjs`, `mspv/tools/api/w3_tier_walkthrough.{sh,mjs}`, migration 0310 (53 records, sha256 `8560d36b…1e07`, mirror byte-identical); 12 test files. |

No merge conflicted. Before merging Group C the lead checked that the two constants Group C seeded from (`PARTNER_INTAKE_NETWORK_NOTICE`, `PARTNER_INTAKE_LOCK_ROUNDS` in `shared/partnerIntakeGuidance.ts`) are byte-identical between `api/w3a` and the merged tree (the file's sha differs only because the Wave 2 fold added 25 lines above them), and `shared/partnerIntakeAccessCopy.ts` is byte-identical (sha256 `9155e284…4b6`). Group C's walkthrough passed (exit 0, 56 steps) on its own rehearsal merge of earlier heads; the lead's run on the integration head is in section 8.

## 2. Lead wiring (`8a41b7fa`)

- `server/index.ts`: `registerAccessProfilePreGates(app)` after `applyRouteGuards(app)` and before `await registerRoutes(httpServer, app)`, with a comment saying why (Express answers in registration order; the funded handlers end the request). The import comes from `wire.ts`, which re-exports it so index.ts wires the hub from one module. The runtime comment now says six jobs.
- `server/lib/partnerIntake/wire.ts`: `registerAccessProfileRoute(app)` and `registerAccessProfileAdminRoutes(app)` inside `registerPartnerIntakeBrowserRoutes`; `registerMspvScheduler(partnerAccessOverrideAuditScheduler)` in `startPartnerIntakeRuntime` (60 minutes) and the job name in the returned list; header comment extended with the Wave 3 mount order (item 5).
- `client/src/App.tsx`: the import and the eight route lines exactly as `w3b/REPORT.md` section 4 (dashboard; captable `readOnly`; waterfall `readOnly`; rounds/new wrapped in `RoundWizardEntryGate` inside `RequireCompanyForWizard`; rounds/:id `readOnly`; rounds `readOnly`; messages; apply-to-collective `readOnly`); the wrapper sits inside `RequireAuth` and outside `RequireActiveSubscription`; `/founder/rounds/:id/termsheet` unchanged (a paid module, D-API-27).
- Release identity: `server/__tests__/helpers/mspvReleasePin.ts` lists 0310 (highest 310); `scripts/verify-install.mjs` lists 0310, regex `030[0-9]|0310`, ledger sentence "the highest migration is 0310, an upgrade from 304 applies exactly 6 (0305 to 0310)".

## 3. Pin moves (lead; none edited by a builder)

| File | Move | Why | Result |
|---|---|---|---|
| `server/__tests__/api_w1_b_intake_command.test.ts` :371-378 | expected status body gains `accessProfile: null` | field always present, null under the `membershipState` rule (W3_INTERFACES section 3) | 28/28 |
| `server/__tests__/api_w1_b_intake_routes.test.ts` :78-83 | the same | the same | 5/5 |
| `server/__tests__/api_w2_a_transfer.test.ts` :119 | `accessProfile: null` | null before the claim | 11/11 |
| `server/__tests__/api_w1_b_non_reach.test.ts` :54-61 | table list gains `company_access_profile`, `company_access_profile_history` | two new tables name the company (same move as the Wave 2 event table) | 5/5 |
| `server/__tests__/api_w1_b_visibility.test.ts` :235 | the stub handle's `.get()` answers a full profile row | the reader now also reads the profile; a claimed link with no row is unavailable, never inferred full (AM-API-42 kept) | 16/16 |
| `server/__tests__/rl2779_w8_historical_terms.test.ts` beforeEach | `CREATE TABLE companies (id TEXT PRIMARY KEY, deleted_at TEXT); INSERT INTO companies VALUES ('co', NULL);` | the `admin-historical-terms` door reads the round's company through the canonical `readRoundControlTargetOn`, which joins `companies`; production always has the table; the hand-built fixture did not | 19/19 |
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts` :280 and :298 | 5xx list gains `ACCESS_PROFILE_UNAVAILABLE`, excluded from the `state.hold_` record check (a founder-facing refusal, never a hold of a partner request); admin codes 27 to 29 | new codes; `refusal.profile_write_refused` and `refusal.profile_not_linked` seeded by 0310 | section 8 |
| `client/src/pages/founder/__tests__/wshadie_5a_action_labels.test.ts` :70, :73, :75 | three expected `disabled` expressions gain ` \|\| readOnly` | terminal-state logic kept word for word, lock added after it; without the prop the page renders as before (B's 14 renderings) | 17/17 |
| `server/__tests__/api_w2_b_event_queue.test.ts` :55 | the first test's limit becomes 30 s (lead fold, `67c70776`) | the first test of the file carries the first load of the module graph and ran at 4.7 s against the 5 s limit on a busy machine (Group A's F4); assertions unchanged | 9/9 in the fold re-run |
| `server/__tests__/v13_auth_route_guard.test.ts` :39 | dashboard pattern becomes `<RequireAuth><RequireAccessProfile network={<FounderDashboard />}><RequireActiveSubscription><FounderDashboard` | both gates still on the line; the access gate sits between them | 5/5 |
| `client/src/components/__tests__/api_w2_c_stored_words_static.test.ts` :219 | moved in the fold (review A-MF-01): the test imports `PARTNER_INTAKE_ADMIN_SEED_W3` and counts its keys among the seeded admin records | the first version of this row said "not moved"; that was wrong, the test failed at the code head because the two admin codes are seeded by 0310 but the test only read the Wave 1 and Wave 2 lists | 15/15 |

Not moved, as Group A ruled: `PARTNER_API_REASON_CODES` stays 41 (`accessProfile` is a field on a read, not a code); `STORED_RESPONSE_FIELDS` and its Wave 1 pins (`accessProfile` is on a read that is not stored). Group C moved its own Wave 1 and 2 client tests with the lead's agreement (`w3c/REPORT.md` section 4). Group B's one moved assertion and the App.tsx pattern are the two lead rows above.

## 4. Reconciliations and rulings (lead decisions during the wave)

- Door scope: the brief's starting inventory of 22 doors grew to 51 door calls in 21 files plus the managed-founder graduation door, because the rule "every round, cap table and exit waterfall write is locked" (AM-API-45, AM-API-46) is only true with the writes Group A found beyond the starting list. The lead ruled complete coverage and reported the growth to the owner as the one scope expansion of the programme, offering the 22-door alternative with a deferral; the owner answered "move forward". Admin writers are blocked at the same doors except the migration commit, which "cannot carry a network company" (it exists only for companies that have no link); the visibility grant revoke stays open; the round sweeper is a dead job recorded as such; vehicle commit and tenant deletion stay open with their reasons in `w3a/REPORT.md` section 4.6.
- `hiddenCompanyIdSet` stays unclaimed-only. Group A added `networkPrivateCompanyIdSet`, `nonPublicCompanyIdSet` and `nonPublicCompanyIdSetOrNull`; Group B's `networkAudience.ts withoutNonPublicCompanies` is used at `collectiveInterestStore.ts` and `pulseStream.ts`. The Wave 1 export `hiddenCompanyIdSetOrNull` lost its one caller and was removed by the lead (`a61e04f0`), rather than left dead.
- A 403 `ACCESS_PROFILE_NETWORK` member joins `CollectiveListingRefusal`; `NETWORK_PRIVATE` joins `PARTNER_ACCESS_REASONS`; one lock key (`partner_intake.lock.rounds`) for rounds, cap table and waterfall; the Collective application page uses the network notice; "Ask {partner}" opens the inline explanation and sends nothing (D-API-26); a 404 from the founder access route means "not this person's company".
- Group C: the admin list row's `network` is true, false or null; the Network count comes from the dashboard KPIs (database count); the fixture creates network plans only through `draftPlan`; the walkthrough takes the test price on its command line and refuses the live database path; `scripts/demo/` is new; `INTEGRATION_TABS` stays eleven (the panel lives inside the Companies tab).
- Findings during the wave: AM-API-64 (admin request id fallback, fixed by Group A), AM-API-65 (renewal runner and the placeholder founder row, fixed by the lead), AM-API-66 (`companyOnboardingState` and the `partner_intake` origin, fixed by the lead). The builders' decisions are accepted as built in AM-API-67 (A), AM-API-68 (B), AM-API-69 (C), each naming the items the owner may want to confirm.
- Group A's F4: `api_w2_b_event_queue.test.ts` first test runs at 4.7 s against the 5 s limit and timed out once on a busy machine. Changed in the fold (`67c70776`): the first test's limit is 30 s with a comment; the assertions are the same (pin row in section 3).

## 4a. Fold of the post-build reviews (lead; commits `d672c1d6`, `4f8e66fb` and the copy commit after it)

Review A (code conformance, Claude Opus) and review B (business and UX, GPT) answered GO with must-fixes. Every finding was folded; nothing was deferred.

| Finding | What was done | Proof |
|---|---|---|
| A-MF-01 | the stored-words static test reads the Wave 3 admin seed too (row above) | `api_w2_c_stored_words_static` 15/15 |
| A-MF-02 | the graduation door test expects engagement 201 then door 403 `ACCESS_PROFILE_NETWORK`, the order AM-API-67 decision 20 chose | `api_w3_a_partner_door` 3/3 |
| A-SF-01 | two more doors: the founder's acceptance of a partner's vehicle deployment (`cap_table_write`, before the acceptance is recorded) and the founder's vehicle disclosure choice (`round_write`) | `api_w3_lead_fold_doors` 4/4 |
| A-SF-02 | two more doors: the founder's Collective nomination and application (`round_write`), placed after ownership and before the membership gate so the founder is told why; the listing refusal of AM-API-68 stays | the same; `api_w3_a_doors` inventory 60 doors in 25 files after review C's five (129/129) |
| A-SF-03 | `listNetworkBaseCompanyIds` in the profile store; the audit job uses it instead of its own query | `api_w3_a_override_job` 11/11 |
| A-SF-04 | `wire.ts` comment corrected | read |
| A-SF-05 | the boot smoke calls the admin access-profile route with POST, the method of the contract; the smoke still shows only that the server starts and that the guards answer 401, not that the routes are mounted (section 7) | `boot/smoke_dev_boot.sh` |
| A-SF-06 | three resolver refusals now have a test each: `row_unreadable` (a row with a source kind or version the store does not understand, handed through a read seam because 0309's checks keep such a row out of the database), `row_link_mismatch` (a row naming a link that is not this company's) and `standing_unreadable` (the standing reader throws); a legacy company never reads the standing | `api_w3_a_profile` 32/32 |
| A-SF-07 | the tier fixture test compares the root `data.db` before and after instead of asserting it absent | `api_w3_c_tier_fixtures` 22/22 |
| B-MF-01 | `RequireRoundAccessProfile` locks the round detail page from the round's own company, not the first company of the member | `api_w3_lead_gate_fixes` 7/7 |
| B-MF-02 | the Subscribe and billing-return pages invalidate the access-profile cache after a successful payment | the same |
| B-SF-01 | admin help: full access "closes nothing, what the company can use is decided by its membership"; "Access now" says a complimentary grant does not lift a network profile and how to lift it; "Set access profile" says setting a profile creates, extends or ends no membership | 0310 rebuilt, `verify_seed` pass, `api_w3_c_access_profile_dom` 27/27 |
| B-SF-02 | the network notice, the admin help and the guide say the company is not shown to investors looking for companies or to the Collective, and that an investor who already holds a position or has a round invitation keeps what they were given (the audience rule of W3_INTERFACES section 74 as built) | `api_w3_c_seed_verify` founder-wording pin moved (bd9a0b5d → 54e70fa4), `api_w3_c_partner_guide` 9/9, `api_w3_b_lock_notice_gate` 43/43 |
| B-SF-03 | the ask-partner explanation names the step: contact the partner, and if a higher plan is agreed the partner asks Capavate to apply it; Capavate sends no request | the same pin move; `api_w3_c_copy_static` 17/17 |

The copy changes of B-SF-01 to B-SF-03 are wording changes to approved admin records and to founder drafts, made for accuracy; they are listed for the owner in section 5.

Review C (security and regression, Gemini) answered GO with must-fixes: 4 must-fix, 6 should-fix. Folded in commit `0de43381` (code head for the re-check), every finding, nothing deferred.

| Finding | What was done | Proof |
|---|---|---|
| C-MF-01 | the founder's and the administrator's book-entry soft circle (`POST /api/rounds/:id/soft-circle` when the caller owns the company or is an administrator) is a round write and is refused for a network company; the invited investor's own path is not touched | `api_w3_lead_fold_doors` (soft-circle-book-entry) |
| C-MF-02 | three more doors: the partner's delegated acceptance of a deployment (after the engagement is found, so only a partner that holds the company is told the plan), the partner's vehicle on behalf of a managed company (the graduation's shape), and the founder's vehicle formation request (`purpose = vehicle_formation`, before the membership check a complimentary grant would pass). The founder's own acceptance was already a door from A-SF-01 | `api_w3_lead_fold_doors`, `api_w3_a_partner_door` 5/5 |
| C-MF-03 | the term-sheet save checks the company named in the body as well as the round's company (`accessProfileRoundOrCompanyWriteClosed`). The pre-existing fact that the revision is stamped with the body's `companyId` rather than the round's is outside the hub and is recorded for the owner in section 5, not changed | `api_w3_lead_fold_doors` (term-sheet-save) |
| C-MF-04 | the same two tests as A-MF-01 and A-MF-02; already fixed | above |
| C-SF-01 | the vehicle disclosure choice was made a door in A-SF-01. The consent request and its withdrawal stay open by ruling: a consent request asks holders a question and withdrawing it reduces what is asked; neither writes a round, the cap table or the waterfall, and the page's lock on them is the stricter side as AM-API-68 already records | ruling AM-API-72 |
| C-SF-02 | the promote-to-collective answer names the plan and the intake partner only to a consortium partner that holds the company (attribution or consortium link); any other partner gets the answer for an id that is not a company, byte for byte. The promotion store's own second door inside the race window still answers the sentence to the partner whose promotion it is; recorded | `api_w3_b_network_refusals_promotion` 13/13 (pin: the test partner is attributed to the network company) |
| C-SF-03 | the funded pre-gate refuses a `companyId` or `roundId` that is present and not text with 400 `INVALID_BODY` before the funded handler; absent or null fields pass on as before | `api_w3_lead_fold_doors` (pre-gate) |
| C-SF-04 | the pitch-deck upload is a door after ownership (the file is held in memory and nothing is stored when refused) | `api_w3_lead_fold_doors` (collective-pitch-deck) |
| C-SF-05 | the two live-member reads exclude a deleted company (`AND c.deleted_at IS NULL`), as the access route's already did. The 0309 backfill writes profile rows with no history row; the drawer shows "no history yet" for them until the first administrator change; the live database has no such rows today. Recorded, migration not edited | `api_w3_b_network_audience`, `api_w3_a_access_routes` |
| C-SF-06 | the tier fixture test was fixed under A-SF-07; the two Wave 1 unit files guard their `afterEach` and give their first test 30 s | `api_w1_a_batch` 9/9, `api_w1_a_config` 4/4 |
| C questions 1 to 4 | 1: the two-lookup fail-closed read is intended (AM-API-42, AM-API-67). 2: 282 migration files is the expected count with 0305 to 0310. 3: done (A-SF-05). 4: yes, the release pass rewrites START_HERE | this section |

Door inventory after the fold: 60 door calls in 25 files (51 + 4 from review A + 5 from review C).

Review D (re-check, Grok) at `1baa364c`: GO, 0 must-fix, 6 should-fix, 22 of 24 rows FIXED (C-SF-01 RULED; C-SF-05 FIXED UNTESTED plus RULED). The six folded:

| Finding | What was done |
|---|---|
| D-SF-01 | section 4 and section 3 now record the event-queue limit move |
| D-SF-02 | the A-SF-02 proof cell says 60 doors in 25 files |
| D-SF-03 | the boot log recaptured with the corrected script (same answers, POST on the administrator route) |
| D-SF-04 | `RoundDetail.tsx` hands the round's own company to `CloseRoundPanel` and to the backfill body, as the lock blocks already did; the active company remains only in the event emitter; static test in `api_w3_lead_gate_fixes` (8/8) |
| D-SF-05 | a test that a member of a soft-deleted company has no live-member pass at the audience and at the profile gate (`api_w3_b_network_audience` 35/35) |
| D-SF-06 | the delegated-acceptance test title says what the test does |

## 5. Items for the owner to confirm (collected here; the final message carries them)

- AM-API-67 decision 20: a delegated consortium partner acting on a network company is refused with the round-control sentence, not the plan sentence.
- AM-API-68: the page disables some controls whose server doors are open (stricter than the server); `button-add-security` relies on the server door; the two founder Collective POSTs were, at Group B's hand-over, refused at listing and not at submission; the review A fold (A-SF-02, section 4a) added the server door to both submissions.
- AM-API-69: the dashboard answers 503 when one company's profile cannot be classified (fail closed for the whole page); the fixture labels Student, Standard, Pro, Pro Plus and codes `student`, `standard`, `pro`, `pro-plus` are for the demo only.
- The door inventory growth (22 to 51 calls), ruled complete coverage.
- D-API-26 (no partner-initiated upgrade after claim) and D-API-27 (paid modules stay gated for network companies).
- C-MF-03's observation outside the hub: `POST /api/founder/term-sheets` stores a revision with the `companyId` the body names rather than the round's company; the ownership check accepts a founder who owns either. The fold checks both companies' profiles; binding the revision to the round's company is a term-sheet change for the owner to approve separately.
- The copy changes of the fold (B-SF-01 to B-SF-03): the network notice now says who still sees a network company (holders and invitees), the admin help says a complimentary grant does not lift a network profile, and the ask-partner explanation names the partner's step. Nine more doors (60 in all): the founder's acceptance of a partner's vehicle deployment and the partner's delegated acceptance, the vehicle disclosure choice, the Collective nomination, application and pitch-deck upload, the founder's and administrator's book-entry soft circle, the partner's vehicle on behalf of a managed company, and the vehicle formation request are refused for a network company with the same sentence.

## 6. Tests

`tests/SUMMARY.txt`, one process per file through `slot.sh`: 415 files (`tests/files.txt`): the 96 files of the Wave 2 fold re-sweep, every `api_w3_*` file (25 in the main configuration plus the three of Group C that live under `client/src/pages`), the 11 pinned or release-pin files, every test file that reads `App.tsx` (62) and every test file that imports a product file Wave 3 changed, except files that reach the change only through `server/routes.ts`, `server/lib/roundVerification/routes.ts`, `server/partnerRoutes.ts`, `server/roundsStore.ts`, `server/adminPlatformStore.ts` or `server/index.ts` (Group A's ruling for its own run: those stems match most of the repository; the release step's full run is the check for them). Results in section 8.

## 7. Gates, boot

`gates/SUMMARY.txt` and `gates/diff_*.txt` (same rule: same failures as base `2763bf6a`, none new) at `ff0149bb`; `boot/smoke_dev_boot.log` (recaptured at the fold head after review D-SF-03, with POST on the administrator access-profile route; fresh database; expected: 0305 to 0310 applied, 316 + 232 + 53 = 601 partner guidance rows, six jobs, 401 one body on the machine API without a key, 401 on the access routes and the funded pre-gates without a session). Results in section 8.

## 8. Results

**Sweep at the integration head** (`tests/SUMMARY.txt`, 415 files, one process each, run while the fold commits landed on the same tree, so the later files saw the fold): 47 files red and 4 without a result line (the silent-drop and restyle guard tests, run by the gate set instead; correction at the release step, final review C-MF-01: the first count of 51 included four green files whose names contain the word failed). Classified one by one:

- Fixed by the fold (5): `api_w3_a_partner_door.test.ts`, `api_w3_c_tier_fixtures.test.ts`, `api_w2_c_stored_words_static.test.ts`, `api_w1_a_batch.test.ts`, `api_w1_a_config.test.ts` (A-MF-01, A-MF-02, A-SF-07, C-SF-06).
- Identical at base `2763bf6a` (42): every other red file was run at base with the same command and failed the same number of tests (`fold/tests/BASE_CLASSIFICATION_client.txt`, `fold/tests/BASE_CLASSIFICATION_server.txt`; the six that were first run at base outside the repository were run again at the release step with their failed test names kept, `fold/tests/BASE_RUNS_SIX.txt`). None of them imports a file this wave changed in a way the diff touches; they are the platform's known reds (hand-built fixtures, `Coming soon` placeholder checks, dead-router exclusion, the two `w9` mirror checks, and the rest).

**Re-run at the fold code head `0de43381`** (`fold/tests/SUMMARY.txt`, 164 files: every sweep red, every test that imports a file the fold touched, every `api_w3_*` file): 60 red (corrected from 65 at the release step, same counting error), every one identical at base (same failed count per file, `BASE_CLASSIFICATION_*.txt`), 0 red that is new to this branch. The files changed after `0de43381` (review D fold `3462b9d3`, AM-API-73 `fa6df52a` and the console `off` meaning) were run again by hand: `api_w3_lead_gate_fixes` 8/8, `api_w3_b_network_audience` 35/35, `api_w3_lead_fold_doors` 10/10, `mspv_w1_g5_schedulers_seed_schema` 14/14, `mspv_w1_phase0_contracts` 13/13, `mspv_w3_08_scheduler` 17/17, `mspv_w3_08_console` 31/31, `mspv_w3_08_routes` 15/15, `mspv_w3_08_admin_pages` 18/18.

**Gates** (`gates/`, at `ff0149bb`; repeated at the release commit): same failures as base, none new; sacred 48/48; floor 0 gone. **Boot** (`boot/smoke_dev_boot.log`, recaptured at `d1c0de05`): 0305 to 0310 applied, 601 partner guidance rows, 17 tables, six jobs registered, every unauthenticated door 401. The release step repeats gates, boot and the walkthrough at the release commit and records them under `mspv/evidence/api/lead/release/`.

**AM-API-73 (release step):** the hub's six jobs follow `PARTNER_API_JOBS`, not `MSPV_SCHEDULERS`; see the addendum row and `CAPAVATE_LIVE_ENVIRONMENT.md`.
