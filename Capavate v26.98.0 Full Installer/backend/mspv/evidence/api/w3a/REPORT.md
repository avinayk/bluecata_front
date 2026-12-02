# Wave 3 Group A report: access profile resolver, write doors, access routes, override audit job (Partner Integration API hub, v26.88.0)

Branch `api/w3a`, worktree `/home/user/workspace/build/api_w3a`, checked out from `api/lead` at `e42722b5`. Head of the product code: `dac04305`. Head with this report and the evidence: the commit that adds this file, which is the tip of `api/w3a` (a commit cannot name its own hash; `git log -1 --format=%H -- mspv/evidence/api/w3a/REPORT.md` prints it, and it is in the final message to the lead) (the commits after `dac04305` change files under `mspv/evidence/api/w3a/` only).

Brief: `mspv/preflight/api/briefs/W3_GROUP_A.md`. Contract: `mspv/preflight/api/W3_INTERFACES.md`, `API_PREFLIGHT_R2_ADDENDUM.md` (AM-API-42 to AM-API-46 and 47 to 54), migration `0309_mspv_api_w3_access_profile.sql` (not edited).

How to read the figures in this report. Every test count, gate result and line number below was produced in this worktree and is in a file under `mspv/evidence/api/w3a/` or can be reproduced with the command given beside it. Where something was not run, or was run on an earlier commit than the head, the report says so in the same place.

## 1. What was built, file by file

### New production files

| File | What it is |
|---|---|
| `server/lib/partnerIntake/access/profileStore.ts` (338 lines) | The store of `company_access_profile` and `company_access_profile_history`. `writeProfileAtTransfer(handle, link, plan or null, actor, now)` writes the first row and its history row (version 1) inside the Wave 1 transfer transaction: a network plan gives `network` with source `partner_plan`, a funded plan gives `full` with source `partner_plan`, no plan gives `full` with source `intake_default` (AM-API-42). `setProfileByAdmin(handle, { companyId, baseProfile, reason, actorId })` changes the base profile: version plus one, one history row and one activity row in one transaction, one retry on the version trigger, then 409 `PROFILE_WRITE_REFUSED`. `readProfile`, `listProfileHistory`. The protected company `co_a2e5ca95c358` is refused before any statement by both writers. `installAccessProfileTablesForRead(handle)` installs the tables under test only and does not turn a failed installation into a failed read (see decision 9). |
| `server/lib/partnerIntake/access/profileResolver.ts` (245 lines) | The one reader of a company's access profile. `resolveAccessProfile(handle, companyId)` returns `{ baseProfile, effectiveProfile, source, overrideSource, partnerName, version }` or throws `AccessProfileUnavailable` (503 `ACCESS_PROFILE_UNAVAILABLE`). `assertAccessProfileAllows(handle, companyId, action)` throws `AccessProfileRefusal` (403 `ACCESS_PROFILE_NETWORK`, with the sentence naming the partner) or `AccessProfileUnavailable`. `readDirectPaidStanding(companyId, nowMs)` is the direct-paid override of AM-API-44: `resolveCompanyStanding` with `standingHasAccess` and source `canonical` only, after the grace setting `membership.grace_days` has been read as a whole number from 0 to 90. Nothing is inferred: a link with no row, a row with no link, a row naming a link of another company, a `partner_plan` row whose plan is missing or names another profile, a row that is not understood, any failed read, and an unreadable grace setting on a network base are all unavailable. |
| `server/lib/partnerIntake/access/writeDoors.ts` (253 lines) | The door helpers. `requireAccessProfileForCompany` and `requireAccessProfileForRound` (the two route helpers of W3_INTERFACES section 2), `accessProfileWriteClosed` (for a helper that also serves reads: answers nothing on GET, HEAD and OPTIONS), `accessProfileRoundWriteClosed` (reads the round's company through the canonical `readRoundControlTargetOn`), `accessProfileRoundOrCompanyWriteClosed` (checks the stored round's company and the company the request names), `assertAccessProfileAllowsOr(handle, companyId, action, toError)` (inside a writer's transaction, for a writer with an error class of its own), `accessProfileRefusalBody`, `accessProfilePreGate` and `registerAccessProfilePreGates(app)` (exact-path gate ahead of the three sacred funded handlers), `ACCESS_PROFILE_PRE_GATE_PATHS`, `ACCESS_PROFILE_PRE_GATE_NAME` and the three path constants. Nothing in this file writes. |
| `server/lib/partnerIntake/access/overrideAuditJob.ts` (215 lines) | The job `partner_access_override_audit`, 60 minutes. `runOverrideAuditSweep({ handle?, now? })`, `partnerAccessOverrideAuditJob(now)` (returns the count string), `partnerAccessOverrideAuditScheduler { job, run, defaultIntervalMinutes }` for the lead to register. |
| `server/lib/partnerIntake/api/accessProfileRoutes.ts` (99 lines) | `registerAccessProfileRoute(app)`: `GET /api/companies/:id/access-profile` for a signed-in live member of the company. |
| `server/lib/partnerIntake/admin/accessProfileAdminRoutes.ts` (246 lines) | `registerAccessProfileAdminRoutes(app, { handle?, now? })`: `GET` and `POST /api/admin/partner-integrations/:integrationId/companies/:linkId/access-profile`. |

### New test files

| File | Tests | What it proves |
|---|---|---|
| `server/__tests__/api_w3_a_profile.test.ts` | 31 | The store, the resolver matrix, the override, the transfer hook, the visibility classification and the two guidance constants. |
| `server/__tests__/api_w3_a_doors.test.ts` | 129 | Every door through the mounted production router with the four cases and a digest of the whole database before and after; the gate ahead of the funded handlers and its registration order; the writers; the delegated partner; the two-company cross cases; the helpers; the static inventory (51 markers in 21 files, each once, each on a line that calls a door). |
| `server/__tests__/api_w3_a_override_job.test.ts` | 11 | The audit job. |
| `server/__tests__/api_w3_a_access_routes.test.ts` | 23 | The founder route and the two administrator routes. |
| `server/__tests__/api_w3_a_admin_request_id.test.ts` | 4 | An administrator call without a correlation id still writes its activity row (AM-API-64). |
| `server/__tests__/api_w3_a_partner_door.test.ts` | 3 | The managed-founder graduation door with the four cases. |

### Edited existing files (every edit is listed old to new in section 7)

`server/lib/partnerIntake/intakeCommand.ts`, `intakePayload.ts`, `reasonMessages.ts`, `companyVisibility.ts`, `admin/companyAdminRoutes.ts` (one line, AM-API-64), `shared/partnerIntakeGuidance.ts`, and one inserted import plus the inserted door calls in 21 files: `server/routes.ts`, `roundCarryForwardRoutes.ts`, `roundsStore.ts`, `roundConversionRoutes.ts`, `lib/rl2780/conversionService.ts`, `rl2780CommitAttestationRoutes.ts`, `lib/captableCommitV2548.ts`, `v2665FundedAmountReviewRoutes.ts`, `founderOpsRoutes.ts`, `lib/roundVerification/routes.ts`, `lib/bulkInvitationsRoutes.ts`, `lib/investmentSignalsV2548.ts`, `track1Routes.ts`, `shareholderRegisterRoutes.ts`, `roundMathRoutes.ts`, `termSheetStore.ts`, `lib/roundInitialShareholdersStore.ts`, `historicalRoundTermsRoutes.ts`, `adminPlatformStore.ts`, `managedFounderRoutes.ts`, `partnerConsortiumRoutes.ts`.

Not edited, as the contract expected: `redeemIntake.ts` (W3_INTERFACES section 2 says "none expected; say so": none), `wire.ts`, `openapi.ts`, `operations.ts`, migration 0309, every sacred file, every existing test.

`git diff --stat e42722b5 dac04305`: 40 files changed, 4452 insertions, 8 deletions. The 8 deleted lines are the 8 replaced lines listed in section 7.

## 2. Tables, stored words, reason codes, activity actions, guidance keys

**Tables** (created by migration 0309, which I did not edit): `company_access_profile` and `company_access_profile_history`. The store is their only writer. For the lead's pin at `api_w1_b_non_reach.test.ts:54-61`, the two table names to add are `company_access_profile` and `company_access_profile_history`.

**Stored words.** Base profile: `full`, `network`. Source kind: `partner_plan`, `intake_default`, `admin`. The resolver adds `legacy` as a source it answers and never stores. Override source (answered, never stored): `canonical_paid`. Transfer reasons stored on the row: "set at transfer from the plan the partner named" and "set at transfer: the partner named no plan".

**Reason codes** (all in `reasonMessages.ts`, the one reason map):

| Code | Status | Sentence | Where it is answered |
|---|---|---|---|
| `ACCESS_PROFILE_NETWORK` | 403 | "This company is on a network plan through {partner}. Rounds, cap table and exit waterfall changes open with a Capavate membership, bought directly or arranged through {partner}." (`{partner}` filled by `accessProfileNetworkSentence`; "its partner" when the name cannot be read) | Founder and administrator write doors; `CollectiveListingRefusal` |
| `ACCESS_PROFILE_UNAVAILABLE` | 503 | "The company's access profile could not be read. Nothing was changed. Try again shortly." | Write doors; the founder route; the administrator routes |
| `PROFILE_WRITE_REFUSED` | 409 | "The access profile was not changed. This company's profile is protected from changes, or it was changed by someone else at the same moment. Reload and check the current profile before trying again." | Administrator POST |
| `PROFILE_NOT_LINKED` | 404 | "This record has no company yet, so it has no access profile. The profile is set when the company is created." | Administrator GET and POST |

None of the four is an answer of the machine API, so `PARTNER_API_REASON_CODES` in `openapi.ts` stays at 41 and `api_w1_c_openapi` does not move (lead ruling C). `STORED_RESPONSE_FIELDS` in `operations.ts` does not move: `accessProfile` is on the response of a read, which is not stored.

**Activity actions** (rows of the Wave 1 activity table, through `writeActivity`):

| Action | Writer | Actor kind | Target | `safe_detail_json` |
|---|---|---|---|---|
| `access_profile.set` | Administrator POST | `admin` | the company | `{ from, to, version }` when allowed; the refused and failed rows hold no reason text |
| `access_profile.override_started` | Audit job | `system`, actor id `partner_access_override_audit`, request id `job_partner_access_override_audit` (the job name with `job_` in front, `overrideAuditJob.ts:49`) | kind `subscription`, id the canonical subscription id | `{ companyId, periodEnd }` |
| `access_profile.override_ended` | Audit job | the same | the same | `{ companyId, periodEnd: null }` |

No founder name, email address or reason text is written to any activity row. The transfer writes the profile row and its history row and no separate activity row (decision 2).

**Events.** None. Wave 3 adds no partner event and no webhook payload.

**Configuration keys.** None added. The resolver reads the existing `membership.grace_days`.

**Guidance constants** (`shared/partnerIntakeGuidance.ts`, wording approved by the lead before the commit; Group C seeds them in 0310 from these constants):

| Constant | Key | Title | Body |
|---|---|---|---|
| `PARTNER_INTAKE_NETWORK_NOTICE` | `partner_intake.network.notice` | "Your company is on a network plan" | "Your company is on a network plan through {partner}. It is not yet visible to investors or the Collective. Your Dashboard, your Company page, the guidance and Messages are open, and your Rounds, Cap Table and Exit Waterfall stay readable. Registering a round, changing the cap table and being seen by investors and the Collective are available with a Capavate membership, bought directly or arranged through {partner}." |
| `PARTNER_INTAKE_LOCK_ROUNDS` | `partner_intake.lock.rounds` | "This opens with a Capavate membership" | "Your company is on a network plan through {partner}. On this plan you can read your rounds, cap table and exit waterfall, but registering a round, and changing a round, the cap table or the exit waterfall, are locked. They open with a Capavate membership, bought directly or arranged through {partner}. Everything already recorded stays readable." |

Also exported: `PARTNER_INTAKE_ACCESS_GUIDANCE_SEEDS`, `PARTNER_INTAKE_NETWORK_PARTNER_FALLBACK` ("its partner"), `partnerIntakeNetworkNoticeSlots`, `partnerIntakeLockRoundsSlots`. By lead ruling C nothing is seeded for `state.hold_access_profile_unavailable`; `refusal.profile_write_refused`, `refusal.profile_not_linked` and the three `state.action_*` records are seeded by Group C in 0310.

## 3. Routes

| Route | Guard | Answers |
|---|---|---|
| `GET /api/companies/:id/access-profile` | signed in; a live member of a live company | 200 `{ ok: true, baseProfile, effectiveProfile, source, overrideSource, partnerName, version, actions: [{ kind: "subscribe", href: "/founder/subscribe" }, { kind: "partner", partnerName }] }`; 401 not signed in; 404 `{ ok: false, error: "NOT_FOUND" }` for a non-member, a removed company and an unknown id (one body, as the Wave 1 notice route); 503 `{ ok: false, error: "ACCESS_PROFILE_UNAVAILABLE", message }`. Never cached. A read: writes nothing. Answers a company no partner set up as well (source `legacy`, both profiles `full`), with both actions (decision 13). |
| `GET /api/admin/partner-integrations/:integrationId/companies/:linkId/access-profile` | administrator | 200 `{ ok: true, companyId, baseProfile, effectiveProfile, source, overrideSource, version, reason, setAt, setBy, history: [{ id, fromProfile, toProfile, fromVersion, toVersion, sourceKind, planVersionId, reason, actorId, createdAt }] }`, history newest first; 404 `NOT_FOUND` (integration not known); 404 `PROFILE_NOT_LINKED`; 503 `ACCESS_PROFILE_UNAVAILABLE`; 503 `PARTNER_API_UNAVAILABLE`. Writes no activity row. |
| `POST` the same path, body `{ baseProfile, reason }` | administrator | The same shape, read after the write. 400 `VALIDATION_FAILED` with `field` (a value that is not `full` or `network`; a reason shorter than 3 or longer than 500 characters, or containing an email address); 409 `PROFILE_WRITE_REFUSED` (the protected company, or the version step failed twice); 404 and 503 as the GET. Exactly one activity row per call. The write is rolled back when the result cannot be read back (decision 14). |
| `GET /companies/{id}` on the partner API (Wave 1 `intakeRoutes.ts`, served by `intakeCommand.ts`) | unchanged | gains `accessProfile: { base, effective } | null`: null while the founder has not claimed, the same rule as `membershipState`; a claimed company whose profile cannot be established answers 503 `PARTNER_API_UNAVAILABLE` (decision 1). The response schema in `intakePayload.ts` carries the field, so the OpenAPI document, which is built from the route array, shows it without an edit to `openapi.ts`. |

No partner route writes a profile (D-API-26).

## 4. The write-door inventory

### 4.1 How a door answers

Founder authority is settled first, by the door's own existing check. Then:

- A company no partner set up, and a company whose effective profile is `full` (a funded plan, an administrator's set, or a network company that pays for its own membership): the helper answers nothing and the door goes on exactly as before. No permission is added or removed.
- A company whose effective profile is `network`: a founder, a co-founder and a platform administrator get 403 `{ ok: false, error: "ACCESS_PROFILE_NETWORK", message }` with the sentence naming the partner. A person who may not control the company's rounds gets the answer `requireRoundControl` already gives and learns nothing about the plan.
- A profile that cannot be established: 503 `{ ok: false, error: "ACCESS_PROFILE_UNAVAILABLE", message }`.
- Reads stay open (AM-API-46).

A refusal is answered before the door's first statement. The door test takes a digest of the whole database before and after each refused request and requires them equal.

### 4.2 The 51 door calls

Each inserted call ends with the comment `/* access-profile door: <name> */`. `rg -n "access-profile door: " server -g '!__tests__'` returns 51 lines in 21 files; the last test of `api_w3_a_doors.test.ts` requires that set to equal the set the tests cover. "After old line N" is the line of `e42722b5` the call was inserted after; "new line" is the line in `dac04305`. Each door is one inserted line; no existing line of a door file was changed or removed.

| Door | Route or writer | File and line (base e42722b5 to head) | Protection | Test | Mutation case |
|---|---|---|---|---|---|
| `admin-force-commit` | POST /api/admin/reconciliation/force-commit | `server/adminPlatformStore.ts`: after old line 3900, new line 3902 | `requireAccessProfileForCompany`, `cap_table_write` | "door admin-force-commit · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_admin-force-commit |
| `seed-founder-shares` | POST /api/founder/captable/seed-founder-shares | `server/founderOpsRoutes.ts`: after old line 82, new line 84 | `accessProfileRoundOrCompanyWriteClosed`, `cap_table_write` | "door seed-founder-shares · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_seed-founder-shares |
| `backfill-investor` | POST /api/founder/captable/backfill-investor | `server/founderOpsRoutes.ts`: after old line 195, new line 198 | `accessProfileRoundOrCompanyWriteClosed`, `cap_table_write` | "door backfill-investor · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_backfill-investor |
| `round-archive` | POST /api/founder/rounds/:id/archive | `server/founderOpsRoutes.ts`: after old line 303, new line 307 | `requireAccessProfileForCompany`, `round_write` | "door round-archive · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_round-archive |
| `round-unarchive` | POST /api/founder/rounds/:id/unarchive | `server/founderOpsRoutes.ts`: after old line 346, new line 351 | `requireAccessProfileForCompany`, `round_write` | "door round-unarchive · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_round-unarchive |
| `admin-historical-terms` | PATCH /api/admin/rounds/:id/historical-terms | `server/historicalRoundTermsRoutes.ts`: after old line 66, new line 68 | `accessProfileRoundWriteClosed`, `round_write` | "door admin-historical-terms · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_admin-historical-terms |
| `invitations-bulk` | POST /api/rounds/:id/invitations/bulk | `server/lib/bulkInvitationsRoutes.ts`: after old line 82, new line 84 | `requireAccessProfileForCompany`, `round_write` | "door invitations-bulk · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_invitations-bulk |
| `compat-commit-route` | POST /api/founder/captable/commit-funded-batch-v2 | `server/lib/captableCommitV2548.ts`: after old line 175, new line 177 | `requireAccessProfileForCompany`, `cap_table_write` | "door compat-commit-route · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_compat-commit-route |
| `compat-commit-writer` | The compatibility commit writer inside withinTx (second line behind compat-commit-route; not exported) | `server/lib/captableCommitV2548.ts`: after old line 270, new line 273 | `assertAccessProfileAllowsOr`, `cap_table_write` | no test of its own; mutation cases 9 and 52: with the route door removed the batch answer reports the commitment failed with ACCESS_PROFILE_NETWORK (this call), with both removed it reports the route's next check | single_compat-commit-route, pair_compat_commit |
| `docs-sent` | POST /api/founder/rounds/:roundId/docs-sent | `server/lib/investmentSignalsV2548.ts`: after old line 168, new line 170 | `accessProfileRoundOrCompanyWriteClosed`, `round_write` | "door docs-sent · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_docs-sent |
| `price-lock-writer` | lockRoundPrice inside its transaction | `server/lib/rl2780/conversionService.ts`: after old line 280, new line 282 | `assertAccessProfileAllowsOr`, `round_write` | "door price-lock-writer · the price lock refuses a network company with the sentence and an unreadable profile with 503" | single_price-lock-writer |
| `founder-election-writer` | recordConversionElection inside its transaction, only when the founder records the evidence (as === "founder_evidence"); the holder's own decision is not stopped | `server/lib/rl2780/conversionService.ts`: after old line 427, new line 430 | `assertAccessProfileAllowsOr`, `round_write` | "door founder-election-writer · a founder recording a holder's decision is refused; the holder's own decision is not stopped by the profile" | single_founder-election-writer |
| `initial-shareholders` | PATCH /api/founder/rounds/:roundId/initial-shareholders | `server/lib/roundInitialShareholdersStore.ts`: after old line 344, new line 346 | `requireAccessProfileForCompany`, `cap_table_write` | "door initial-shareholders · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_initial-shareholders |
| `verification-optin` | PUT /api/founder/me/rounds/:roundId/verification-optin | `server/lib/roundVerification/routes.ts`: after old line 111, new line 113 | `requireAccessProfileForCompany`, `round_write` | "door verification-optin · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_verification-optin |
| `managed-graduate` | POST /api/partner/me/mfcrm/graduate (a partner committing a cap table on the founder's behalf) | `server/managedFounderRoutes.ts`: after old line 431, new line 434 | `assertAccessProfileAllowsOr`, `cap_table_write` | api_w3_a_partner_door.test.ts: "door managed-graduate · POST /api/partner/me/mfcrm/graduate · ..." (3 tests) | single_managed-graduate |
| `admin-soft-circle-source` | POST /api/partner/me/soft-circles/source (administrators only) | `server/partnerConsortiumRoutes.ts`: after old line 910, new line 912 | `requireAccessProfileForCompany`, `round_write` | "door admin-soft-circle-source · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_admin-soft-circle-source |
| `commit-caller` | resolveCommitCaller, the caller check of commit-funded, commit-funded-batch and commit-preview; checks the stored round's company, or the company the body names when the round is not stored | `server/rl2780CommitAttestationRoutes.ts`: after old line 98, new line 100 | `requireAccessProfileForCompany`, `cap_table_write` | "door commit-caller · POST /api/founder/captable/commit-preview for a round that is not stored · the company the body names is checked" | single_commit-caller |
| `commit-control-writer` | assertCommitControl inside the commit transaction (writer) | `server/rl2780CommitAttestationRoutes.ts`: after old line 116, new line 119 | `assertAccessProfileAllowsOr`, `cap_table_write` | "door commit-control-writer · the check inside the commit transaction refuses a network company and an unreadable profile" | single_commit-control-writer |
| `commit-owner-gate` | The owner gate registered on POST /api/founder/captable/commit-funded, /commit-funded-batch and /commit-preview (second line behind the pre-gate on the two funded paths) | `server/rl2780CommitAttestationRoutes.ts`: after old line 394, new line 398 | `requireAccessProfileForRound`, `cap_table_write` | "door commit-owner-gate · <path> · a network company is refused with the sentence, an unreadable profile with 503; the others go on to the handler" (two funded paths) and "door commit-owner-gate · POST /api/founder/captable/commit-preview · ..." | single_commit-owner-gate |
| `wire-funded-compat-gate` | The compatibility gate on POST /api/founder/rounds/:roundId/soft-circle/:scId/wire-funded (second line behind the pre-gate) | `server/rl2780CommitAttestationRoutes.ts`: after old line 408, new line 413 | `requireAccessProfileForRound`, `cap_table_write` | "door wire-funded-compat-gate · POST /api/founder/rounds/:roundId/soft-circle/:scId/wire-funded · ..." | single_wire-funded-compat-gate |
| `commit-preview-writer` | The commit preview body after the caller check (second line; not exported) | `server/rl2780CommitAttestationRoutes.ts`: after old line 441, new line 447 | `assertAccessProfileAllowsOr`, `cap_table_write` | no test of its own; mutation cases 57 and 58: with the two outer doors removed the preview of a stored round is still refused (this call), with all three removed it is not | preview_outer_two, preview_all_three |
| `funds-received-route` | POST /api/founder/rounds/:roundId/soft-circle/:scId/funds-received | `server/rl2780CommitAttestationRoutes.ts`: after old line 615, new line 622 | `requireAccessProfileForRound`, `cap_table_write` | "door funds-received-route · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_funds-received-route |
| `funds-received-writer` | The funds-received review writer inside its transaction (second line behind funds-received-route; not exported) | `server/rl2780CommitAttestationRoutes.ts`: after old line 653, new line 661 | `assertAccessProfileAllowsOr`, `cap_table_write` | no test of its own; mutation cases 73 and 74 at the final head: with the route door and `received-amount-writer` removed this call is the only one standing and the request is still refused with the code, with all three removed the receipt is written | head_funds_received_writer_alone_standing, head_funds_received_all_three |
| `carry-forward-accept` | POST /api/founder/rounds/:roundId/carry-forward/accept | `server/roundCarryForwardRoutes.ts`: after old line 756, new line 758 | `requireAccessProfileForCompany`, `round_write` | "door carry-forward-accept · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_carry-forward-accept |
| `founder-round-patch` | PATCH /api/founder/rounds/:id | `server/roundCarryForwardRoutes.ts`: after old line 1010, new line 1013 | `requireAccessProfileForCompany`, `round_write` | "door founder-round-patch · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_founder-round-patch |
| `founder-strict-close` | POST /api/founder/rounds/:id/close | `server/roundCarryForwardRoutes.ts`: after old line 1340, new line 1344 | `requireAccessProfileForCompany`, `round_write` | "door founder-strict-close · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_founder-strict-close |
| `conversion-route-write` | POST /api/founder/rounds/:id/price-lock; POST /api/founder/rounds/:id/conversion/elections; PATCH /api/founder/rounds/:id/conversion-terms | `server/roundConversionRoutes.ts`: after old line 74, new line 76 | `assertAccessProfileAllowsOr`, `round_write` | "door conversion-route-write · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." (3 routes, 6 tests) | single_conversion-route-write |
| `conversion-terms-write` | PATCH /api/founder/rounds/:id/conversion-terms, the term write inside its transaction (second line behind conversion-route-write; not exported) | `server/roundConversionRoutes.ts`: after old line 294, new line 297 | `assertAccessProfileAllowsOr`, `round_write` | no test of its own; mutation cases 10 and 48: with the route door removed the network test of this route still passes (this call refuses with the sentence), with both removed the terms are saved | single_conversion-route-write, pair_conversion_terms |
| `residual-disposition` | POST /api/founder/rounds/:id/residual-disposition | `server/roundMathRoutes.ts`: after old line 876, new line 878 | `requireAccessProfileForCompany`, `round_write` | "door residual-disposition · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_residual-disposition |
| `strict-close-writer` | closeRoundStrict authorisation inside the writer (answers the writer's own fail-closed CLOSE_UNAVAILABLE; the route door founder-strict-close ahead of it gives the sentence) | `server/roundsStore.ts`: after old line 1986, new line 1988 | `assertAccessProfileAllowsOr`, `round_write` | "door strict-close-writer · the strict close refuses a network company and an unreadable profile with its own fail-closed answer" | single_strict-close-writer |
| `terms` | PATCH /api/rounds/:id/terms (a round that is not a draft) | `server/routes.ts`: after old line 3949, new line 3951 | `requireAccessProfileForCompany`, `round_write` | "door terms · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_terms |
| `helper-round-param` | POST /api/founder/rounds/:roundId/wire-instructions | `server/routes.ts`: after old line 4962, new line 4965 | `accessProfileWriteClosed`, `round_write` | "door helper-round-param · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_helper-round-param |
| `invitations-issue` | POST /api/rounds/:id/invitations/issue | `server/routes.ts`: after old line 5653, new line 5657 | `requireAccessProfileForCompany`, `round_write` | "door invitations-issue · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_invitations-issue |
| `termsheet-upload` | POST /api/rounds/:id/termsheet/upload | `server/routes.ts`: after old line 6088, new line 6093 | `accessProfileRoundWriteClosed`, `round_write` | "door termsheet-upload · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_termsheet-upload |
| `helper-round` | 11 routes through the helper, listed in 4.2 | `server/routes.ts`: after old line 6154, new line 6160 | `accessProfileWriteClosed`, `round_write` | "door helper-round · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." (11 routes, 22 tests) | single_helper-round |
| `invitations-delegated` | POST /api/rounds/:id/invitations, the branch of a consortium partner sending with the founder's delegated authority | `server/routes.ts`: after old line 6327, new line 6334 | `requireAccessProfileForCompany`, `round_write` | "door invitations-delegated · POST /api/rounds/:id/invitations (a partner with the founder's authority) · refused on a network company and on an unreadable profile, never told the plan; nothing is written" | single_invitations-delegated |
| `term-sheet-send` | POST /api/rounds/:id/term-sheet/send | `server/routes.ts`: after old line 7323, new line 7331 | `accessProfileRoundWriteClosed`, `round_write` | "door term-sheet-send · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_term-sheet-send |
| `securities` | POST /api/companies/:id/securities | `server/routes.ts`: after old line 7552, new line 7561 | `requireAccessProfileForCompany`, `cap_table_write` | "door securities · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_securities |
| `warrant-exercise` | POST /api/companies/:id/warrants/exercise | `server/routes.ts`: after old line 7618, new line 7628 | `accessProfileRoundOrCompanyWriteClosed`, `cap_table_write` | "door warrant-exercise · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_warrant-exercise |
| `register-round` | POST /api/rounds | `server/routes.ts`: after old line 9785, new line 9796 | `requireAccessProfileForCompany`, `register_round` | "door register-round · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_register-round |
| `legacy-close` | POST /api/rounds/:id/close | `server/routes.ts`: after old line 10167, new line 10179 | `requireAccessProfileForCompany`, `round_write` | "door legacy-close · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_legacy-close |
| `shareholder-add` | POST /api/founder/captable/shareholders | `server/shareholderRegisterRoutes.ts`: after old line 330, new line 332 | `requireAccessProfileForCompany`, `cap_table_write` | "door shareholder-add · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_shareholder-add |
| `shareholder-revise` | POST /api/founder/captable/shareholders/:id/revise | `server/shareholderRegisterRoutes.ts`: after old line 456, new line 459 | `requireAccessProfileForCompany`, `cap_table_write` | "door shareholder-revise · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_shareholder-revise |
| `captable-first-run` | POST /api/founder/captable/first-run | `server/shareholderRegisterRoutes.ts`: after old line 619, new line 623 | `requireAccessProfileForCompany`, `cap_table_write` | "door captable-first-run · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_captable-first-run |
| `visibility-grant-create` | POST /api/founder/captable/visibility/grants | `server/shareholderRegisterRoutes.ts`: after old line 819, new line 824 | `requireAccessProfileForCompany`, `cap_table_write` | "door visibility-grant-create · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_visibility-grant-create |
| `term-sheet-save` | POST /api/founder/term-sheets | `server/termSheetStore.ts`: after old line 383, new line 385 | `accessProfileRoundWriteClosed`, `round_write` | "door term-sheet-save · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_term-sheet-save |
| `term-sheet-generate` | POST /api/founder/term-sheets/generate | `server/track1Routes.ts`: after old line 3573, new line 3575 | `requireAccessProfileForCompany`, `round_write` | "door term-sheet-generate · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_term-sheet-generate |
| `soft-circle-reject` | POST /api/rounds/:id/soft-circle/:scId/reject | `server/track1Routes.ts`: after old line 4516, new line 4519 | `accessProfileRoundWriteClosed`, `round_write` | "door soft-circle-reject · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_soft-circle-reject |
| `round-update` | POST /api/rounds/:id/updates | `server/track1Routes.ts`: after old line 4666, new line 4670 | `requireAccessProfileForCompany`, `round_write` | "door round-update · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_round-update |
| `received-amount-writer` | The received amount review writer inside its transaction | `server/v2665FundedAmountReviewRoutes.ts`: after old line 165, new line 167 | `assertAccessProfileAllowsOr`, `cap_table_write` | "door received-amount-writer · the received amount review refuses a network company with the sentence and an unreadable profile with 503" | single_received-amount-writer |
| `received-amount-route` | POST /api/founder/rounds/:roundId/funded/:invitationId/received-amount | `server/v2665FundedAmountReviewRoutes.ts`: after old line 283, new line 286 | `accessProfileRoundWriteClosed`, `cap_table_write` | "door received-amount-route · <route> · a network company is refused ..." and "... · a company no partner set up and a network company that pays directly get the same answer ..." | single_received-amount-route |

The mutation cases are in `mspv/evidence/api/w3a/mutation_check.txt`: 74 cases (5.2). Four doors have no single-door case and no test of their own, because each is a second call behind a route door in the same request and is not exported: `commit-preview-writer`, `funds-received-writer`, `compat-commit-writer`, `conversion-terms-write`. Each is shown by comparing two mutation cases, named in its row (decision 19).

### 4.3 The two helpers in `server/routes.ts` and every route that funnels through each

By lead ruling E, one inserted call inside each helper, for non-GET methods only, exactly where the archive gate already sits.

`requireFounderOwnsRoundParam` (defined at line 4950; door `helper-round-param` at line 4965):

| Method and path | Route line | Call line | Result |
|---|---|---|---|
| POST `/api/founder/rounds/:roundId/wire-instructions` | 4970 | 4971 | closed for a network company |
| GET `/api/founder/rounds/:roundId/wire-instructions` | 5005 | 5006 | stays open (a read) |

`requireFounderOwnsRound` (defined at line 6148; door `helper-round` at line 6160), and `requireFounderOwnsRoundOr404` (defined at line 7132), which delegates to it at line 7147:

| Method and path | Route line | Call line | Result |
|---|---|---|---|
| PATCH `/api/rounds/:id/terms` (a draft round; a round that is not a draft takes the `terms` door at 3951) | 3940 | 3949 | closed |
| POST `/api/rounds/:id/invitations/preview` | 6197 | 6198 | closed (decision 10) |
| POST `/api/rounds/:id/invitations` (the founder branch; the delegated partner branch takes `invitations-delegated` at 6334) | 6222 | 6337 | closed |
| POST `/api/rounds/:id/invitations/:invId/resend` | 6517 | 6518 | closed |
| PATCH `/api/rounds/:id/invitations/:invId` | 6573 | 6574 | closed |
| DELETE `/api/rounds/:id/invitations/:invId` | 6617 | 6618 | closed |
| POST `/api/rounds/:id/soft-circle/:scId/validate` | 7013 | 7015 | closed |
| POST `/api/founder/rounds/:id/investor-lifecycle/reconcile` | 7073 | 7074 | closed |
| POST `/api/rounds/:id/reopen` (through `Or404`) | 7172 | 7173 | closed |
| POST `/api/rounds/:id/late-acceptance` (through `Or404`) | 7245 | 7246 | closed |
| POST `/api/rounds/:id/late-acceptance/:grantId/revoke` (through `Or404`) | 7313 | 7314 | closed |
| GET `/api/rounds/:id/invitations` | 4885 | 4887 | stays open |
| GET `/api/rounds/:id/soft-circles` | 4901 | 4903 | stays open |
| GET `/api/founder/rounds/:id/investor-lifecycle` | 7059 | 7060 | stays open |
| GET `/api/rounds/:id/close-status` (through `Or404`) | 7151 | 7152 | stays open |
| GET `/api/rounds/:id/close` | 10160 | 10161 | stays open |

These are every call of the three helpers in the file (`rg -n "requireFounderOwnsRound(Param|Or404)?\(" server/routes.ts`: 19 calls and 3 definitions). Each non-GET row has its own pair of tests in the door table.

### 4.4 Layered paths

| Path | Order of the doors a request meets |
|---|---|
| POST `/api/founder/captable/commit-funded` and `/commit-funded-batch` | the pre-gate, then `commit-owner-gate`, then `commit-caller`, then `commit-control-writer` inside the transaction |
| POST `/api/founder/rounds/:roundId/soft-circle/:scId/wire-funded` | the pre-gate, then `wire-funded-compat-gate` |
| POST `/api/founder/captable/commit-preview` | `commit-owner-gate`, `commit-caller`, `commit-preview-writer` |
| POST `.../soft-circle/:scId/funds-received` | `funds-received-route`, then inside the transaction `funds-received-writer`, then `received-amount-writer` inside `reviewReceivedAmountInTx`, which the route calls in the same transaction (`server/rl2780CommitAttestationRoutes.ts:676`). Three calls, found by the mutation cases at the final head (5.2). A refusal from either inner call answers the code without the sentence (decision 11 d). |
| POST `/api/founder/captable/commit-funded-batch-v2` | `compat-commit-route`, `compat-commit-writer` |
| POST `.../funded/:invitationId/received-amount` | `received-amount-route`, `received-amount-writer` |
| POST `/api/founder/rounds/:id/close` | `founder-strict-close`, `strict-close-writer` |
| price lock, conversion elections, conversion terms | `conversion-route-write`, then `price-lock-writer`, `founder-election-writer` or `conversion-terms-write` |
| PATCH `/api/rounds/:id/terms` on a draft | `helper-round`, then `terms` |

By lead ruling (d), a writer that answers its own fail-closed code (`strict-close-writer` answers `CLOSE_UNAVAILABLE`; `commit-control-writer` and `compat-commit-writer` answer through `CommitBindingRefusal` or `FinancialStateUnavailable`) has a route door ahead of it that gives the sentence; the route door for each is the one named before it in the row above.

The three sacred funded handlers in `server/captableCommitStore.ts` are not edited. `registerAccessProfilePreGates(app)` puts the gate on their exact paths, ahead of `registerRoutes`, the same rule the existing gates on those paths follow (`server/roundMathRoutes.ts:406-410`, `server/wave230dCaptableAttestationGate.ts:217-224`). The gate reads the company from the stored round, and also checks the company the body names and the company of the soft circle (through `getSoftCircle`). The test "gate · registration order: on each funded path the gate is the first handler of the production router and appears once" reads `app._router.stack`.

### 4.5 Doors of the starting inventory (W3_INTERFACES section 5) and what became of each

| Starting row | Disposition |
|---|---|
| Round registration entitlement, `server/routes.ts:9786` | `register-round`, new line 9796, immediately before `enforceCompanyEntitlement`; a network refusal returns before the entitlement flag and the admin bypass intent |
| Terms, draft and non-draft | `terms` (3951) and `helper-round` (6160) |
| Legacy round close | `legacy-close` (10179), after the round-control call |
| Founder strict close | `founder-strict-close` (`roundCarryForwardRoutes.ts:1344`) |
| Strict close authorisation in the writer | `strict-close-writer` (`roundsStore.ts:1988`) |
| Conversion route and term write | `conversion-route-write` (76) and `conversion-terms-write` (297) |
| Price lock and founder conversion evidence | `price-lock-writer` (282) and `founder-election-writer` (430); the investor's own evidence path is not blocked, proven by the test of that door |
| Sacred funded handlers | the pre-gate; sacred bytes unchanged (`npm run sacred`, section 8) |
| Wire-funded compatibility gate | `wire-funded-compat-gate` (413) |
| Commit preview and commit transaction assertion | `commit-caller` (100), `commit-control-writer` (119), `commit-preview-writer` (447), `funds-received-writer` (661), with `commit-owner-gate` (398) and `funds-received-route` (622) |
| Compatibility cap-table commit | `compat-commit-route` (177), `compat-commit-writer` (273) |
| Funded amount review | `received-amount-writer` (167), `received-amount-route` (286) |
| Math and attestation middleware order | preserved; the new gate registers ahead of them on the three funded paths; order test |
| Exit waterfall writes | No server write door exists; the read stays open under AM-API-46. `rg -n "app\.(post|put|patch|delete)\(" server -g '!__tests__' | rg -i waterfall` returns one line, `server/lib/distributions/routes.ts:69` (`${base}/waterfall/ratify`), which is the distribution waterfall of an investment vehicle, addressed by the vehicle's own id behind `requireManagedActor("spvId", ...)`, not a company's exit waterfall. The company's exit waterfall is `GET /api/founder/captable/waterfall` (`server/track1Routes.ts:4845`), a read. |
| Background and admin writers | section 4.6 |

### 4.6 Doors found beyond the starting inventory, and paths left open, each with its disposition

Added (all ruled by the lead):

| Door | Why it was not in the starting inventory |
|---|---|
| Term sheets (`termsheet-upload`, `term-sheet-send`, `term-sheet-generate`, `term-sheet-save`), round invitations (`invitations-issue`, `invitations-bulk`, and create, resend, patch, delete, preview through `helper-round`), soft circles (`soft-circle-reject`, validate through `helper-round`), late acceptance and reopen (through `helper-round`), wire instructions (`helper-round-param`), `docs-sent`, `carry-forward-accept`, `funds-received-route`, `round-update`, `round-archive`, `round-unarchive`, `verification-optin`, `residual-disposition`, `founder-round-patch` | Lead ruling E (iii): these are round writes. The starting inventory listed the registration, terms, close, conversion and funded paths only. |
| `securities`, `seed-founder-shares`, `backfill-investor`, `shareholder-add`, `shareholder-revise`, `captable-first-run`, `visibility-grant-create`, `initial-shareholders` | Cap table writes outside the funded commit paths, which are the only cap table rows of the starting inventory. Lead ruling E: protect every founder round and cap table write. |
| `warrant-exercise` (`server/routes.ts:7628`) | Not in the starting inventory and not in the first list I sent the lead. The route is registered under `/api/companies/:id/warrants/exercise`, so a search by round path or cap table path does not return it, and its preview sibling is a read. It writes to the cap table, so it is a door. Lead ruling (a) confirmed it. |
| `invitations-delegated` (`server/routes.ts:6334`) | Not in the starting inventory and not in the first list I sent the lead. The branch of POST `/api/rounds/:id/invitations` taken by a partner with the founder's delegated authority does not call `requireFounderOwnsRound` (only the founder branch does, at line 6337), so the helper door does not cover it. The inserted call sits directly after that branch's own archive gate. Lead ruling (a) confirmed it. |
| `admin-historical-terms`, `admin-force-commit` | Lead ruling E (ii): administrator writers are blocked for a network company with the same 403 sentence; legacy companies byte-identical, with the test. |
| `managed-graduate` (`server/managedFounderRoutes.ts:434`) | Lead ruling 1 of the last set: a cap table write on the founder's behalf is a door, whoever presses it. One inserted call after `requireRegisteredCompany`, the route's own error shape `{ error, message }`. |
| `admin-soft-circle-source` (`server/partnerConsortiumRoutes.ts:912`) | Lead ruling 3: one inserted call after the company lookup. The legacy case proves the route's 409 `LOCK1_ATTRIBUTION_MISSING` unchanged. |

Left open, on purpose:

| Path | Disposition |
|---|---|
| The investor's own paths: POST `/api/rounds/:id/soft-circle` (`server/routes.ts:6675`), the investor's accept and decline, the investor's own decision store, the holder's own conversion election | Open, as W3_INTERFACES section 5 says ("the investor's own evidence path is not blocked"). |
| `server/spvEngineRoutes.ts:1931` deployment commit | Lead ruling 2: left open, the investor's own path. `spvEngineRoutes.ts:2866` (lp-commit) is addressed by the vehicle's own id. |
| Preview POSTs that do not write (`write=false` in the conversion route; the warrant preview) | Open: reads. POST `/api/rounds/:id/invitations/preview` is closed because it shares the helper (decision 10). |
| Visibility grant revoke | Lead ruling (c): stays open. A founder may always withdraw another party's sight of the cap table; no figure changes. |
| Migration commit (the third administrator writer of ruling E (ii)) | Lead ruling (b): it cannot carry a network company. The route (`server/lib/migrationRunner.ts:131`) calls `commit()` with no argument, so it commits only the sample export the runner builds itself (`buildExport`, one `buildSample` row per entity, line 42); no company id from a request reaches it. The production guard at `server/routes.ts:1765` stands ahead of it as well. |
| Tenant deletion (`server/adminV25Store.ts:839` and `:865`) | Lead ruling 4: left open. Removing a whole company or a whole user is not one of the three changes AM-API-45 names. |
| The round sweeper | Lead ruling 5: no running job calls it; nothing added. `rg -n "roundSweeper|startRoundSweeper|runRoundSweepOnce" server scripts -g '!__tests__'` returns the definition file `server/jobs/roundSweeper.ts` and four comment lines in `server/lib/roundCloseCascade.ts` (35, 36, 385, 536); `server/index.ts` does not name it. |

The writers traced for this inventory (the funded commit, the non-cash event writer, the writers of `roundsStore.ts`, the soft circle writers, the shareholder register writers, the callers of the invitation writer, and every administrator non-GET route that names a round) all sit behind a door of 4.2 or a disposition of this section.

### 4.7 What every door answered to a legacy company and to a network company that pays directly

`mspv/evidence/api/w3a/door_answers_legacy_and_paid.txt`: one line per door and route with the two answers. In every line the two answers are the route's own answer and equal; no line holds a profile code.

"Byte for byte" for a legacy company is proven in this sense: the door test sends the same request to a company no partner set up and to a network company that pays directly and requires the same status and body, never a profile code, and the existing test files that exercise these routes on legacy companies were run on base and on this branch and compared by name (section 5). I did not capture each route's full response on the base commit and diff it against the branch.

## 5. Tests

Every run went through the slot wrapper, one file per vitest process: `mspv/tools/slot.sh env NODE_OPTIONS=--max-old-space-size=6144 npx vitest run --pool=threads --poolOptions.threads.singleThread=true <file>`.

### 5.1 The tests of this group, at the head of the product code `dac04305`

| File | Tests | Passed | Failed |
|---|---|---|---|
| `server/__tests__/api_w3_a_admin_request_id.test.ts` | 4 | 4 | 0 |
| `server/__tests__/api_w3_a_profile.test.ts` | 31 | 31 | 0 |
| `server/__tests__/api_w3_a_access_routes.test.ts` | 23 | 23 | 0 |
| `server/__tests__/api_w3_a_override_job.test.ts` | 11 | 11 | 0 |
| `server/__tests__/api_w3_a_doors.test.ts` | 129 | 129 | 0 |
| `server/__tests__/api_w3_a_partner_door.test.ts` | 3 | 3 | 0 |

201 tests, all passing.

What the brief's item 9 asks for and where it is:

| Asked | Where |
|---|---|
| Resolver matrix: legacy, intake_default, partner_plan network, partner_plan full, admin set, link without row, conflicting rows, read error, grace unreadable | `api_w3_a_profile.test.ts` |
| Override: active annual, cancel at period end, grace day, test charge excluded, admin grant does not override, period ended | `api_w3_a_profile.test.ts` |
| Every door with the four cases and the table hashes before and after | `api_w3_a_doors.test.ts`, `api_w3_a_partner_door.test.ts` |
| Registration order over `app._router.stack` | `api_w3_a_doors.test.ts`, "gate · registration order: on each funded path the gate is the first handler of the production router and appears once" |
| Mutation check | `mspv/evidence/api/w3a/mutation_check.txt` (74 cases) |
| Admin routes: shapes, reason rule, activity row, protected company refusal, 404 not linked | `api_w3_a_access_routes.test.ts` |
| Audit job: started once per period, ended once, idempotent | `api_w3_a_override_job.test.ts` |
| Transfer hook: row written in the same transaction, rolled back with it | `api_w3_a_profile.test.ts` |

Notes on how the tests are built, so a reader does not take a test device for product behaviour:

- The digest of the whole database leaves out the request counter `rate_limit_hit`, which every request moves.
- A legacy warm-up company opens every door once before the cases, so first-use table creation does not show as a write.
- Under test a request with no session falls back to the demonstration persona, so the 401 of a door is proven on the helper directly and the 401 of the founder route over HTTP with `DISABLE_DEV_BYPASS=1`.
- The delegated partner test patches `Module._load` for `./sprint21PortfolioRoutes`.
- The protected company test builds a record pointing at `co_a2e5ca95c358` only inside a savepoint of the in-memory test database (with `defer_foreign_keys`) and rolls it back. No real database is touched anywhere.
- The partner door test attributes its companies with source `partner_portfolio` (finding F1 in section 9).

### 5.2 Mutation check

`mspv/evidence/api/w3a/mutation_check.txt`. For each case the inserted door call or calls were deleted from the production file, the matching door tests were run through the slot wrapper, and the file was restored with `git checkout`. Every file was restored (74 of 74), and the tree was checked clean before every case.

| Cases | Commit | What | Result |
|---|---|---|---|
| 1 to 45, 61, 62 | 1 to 24 on `3272d6fe`, 25 to 45 on `51d3231c`, 61 and 62 on `3b24b6c1` | 47 single-door cases, one per door marker that has a test of its own | 47 caught |
| 46 to 60 | `51d3231c` | 15 layered cases | 12 caught; 3 held, and the 3 are the cases that remove only an inner call while the route door ahead of it still refuses (49, 51, 53) |
| 63 to 74 | `dac04305`, the final head | the two funds-received cases again with the whole answer kept; a sample of eight single-door cases (`terms`, `helper-round`, `helper-round-param`, `register-round`, `securities`, `admin-historical-terms`, `admin-force-commit`, `managed-graduate`); two more funds-received cases | 12 caught |

What the layered cases show for the four inner calls that have no test of their own:

- `compat-commit-writer`: with the route door removed (case 9) the batch answer lists the commitment as failed with `ACCESS_PROFILE_NETWORK`; with both removed (case 52) it lists `COMMIT_NOT_BOUND:not_funded`, the route's next check.
- `conversion-terms-write`: with the route door removed (case 10) the conversion-terms test of a network company still passes; with both removed (case 48) the terms are saved.
- `commit-preview-writer`: with the two doors ahead of it removed (case 57) the preview of a stored round is still refused; with all three removed (case 58) it answers 200.
- `funds-received-writer`: the first run did not prove it. Cases 15 and 50 recorded the same shortened message, and the whole answers at the final head showed why: three calls stand on that path, and with the route door and this call removed (case 64) the request is still refused by `received-amount-writer` inside `reviewReceivedAmountInTx`. Case 73 removes the route door and `received-amount-writer`, leaving this call alone, and the request is still refused with the code and nothing is written; case 74 removes all three and the receipt is written. Case 73 against case 74 is the proof.

Honest limits. Cases 1 to 62 were not run again on `dac04305`; that commit changes `profileStore.ts` and `profileResolver.ts` only and no door line, the 51 markers were counted before every case at the final head, and the door tests pass on it (5.1). The sample at the final head is 8 of the 47 single doors. An earlier draft of the evidence file said the pair cases proved the four inner calls; that was wrong for the reason above and the file now says what each record shows.

### 5.3 Existing tests

Lead ruling 7 (2): not all files; the direct importers of the smaller door files and every file that names a door route or writer, the named subset of those that reach the edits only through `server/routes.ts`, and every `api_w1_*` and `api_w2_*` file.

Run at `dac04305` on 15 November from 08:20 UTC. One line per file, with every failing test named, is in `mspv/evidence/api/w3a/existing_tests_at_head.txt`.

| Set | Files |
|---|---|
| The six test files of this group (5.1) | 6 |
| Direct importers of the smaller door files, and files that name a door route or a door writer | 197 |
| The named subset of the files that reach the edits only through `server/routes.ts` | 168 |
| `api_w1_*` and `api_w2_*` files not in the sets above | 20 |
| Files naming the two doors added later (`managed-graduate`, `admin-soft-circle-source`), not in the sets above | 20 |
| The rest of the first run of 65 (5.4), not in the sets above | 57 |
| Total run | 468 |

Result: 360 files pass, 108 files have a failing test. Tests: 6466 passed, 373 failed, 97 skipped.

The 108 failing files, by cause:

1. 8 files are the pins of section 6, which the lead moves. Failing tests: `rl2779_w8_historical_terms.test.ts` 17 of 19; `api_w1_c_copy_static.test.ts` 2 of 20; `api_w2_c_stored_words_static.test.ts` 1 of 15; `api_w1_b_intake_command.test.ts` 1 of 28; `api_w1_b_intake_routes.test.ts` 1 of 5; `api_w1_b_non_reach.test.ts` 3 of 5; `api_w1_b_visibility.test.ts` 1 of 16; `api_w2_a_transfer.test.ts` 1 of 11.
2. 91 files fail the same tests, by full name, on the base worktree at `2763bf6a` with the same command. They are older than this work and I did not touch them: `patch5_collective_hardening.test.ts` (3), `roundPersistenceProof.test.ts` (3), `slide13c_c1c_securities_provenance_http.test.ts` (2), `slide13c_s4e_decision_concurrency.test.ts` (28), `slide13c_s4e_money_writes.test.ts` (7), `slide13c_s4e_nonmoney_cas.test.ts` (31), `slide13c_s6_lifecycle_end_to_end.test.ts` (2), `slide13c_s6_lifecycle_reconcile_db.test.ts` (1), `sprint12.test.ts` (1), `sprint19_routes.test.ts` (1), `sprint20_investor.test.ts` (1), `sprint22_wave2.test.ts` (1), `sprint26_termSheet.test.ts` (8), `sprint28_region_extensions.test.ts` (1), `spvEngine.test.ts` (4), `v15_soft_circle_persistence.test.ts` (2), `v2348_phase3_softcircle_mirror.test.ts` (3), `v23_9_1_fixes.test.ts` (1), `v23_9_2_fixes.test.ts` (3), `v23_9_fixes.test.ts` (5), `v2413_groupC_fixes.test.ts` (2), `v24_1_fixes.test.ts` (1), `v24_4_fixes.test.ts` (2), `v24_group_c_mock_purge.test.ts` (1), `v25_45_4_regression.test.ts` (2), `v25_51_shadie_rounds.test.ts` (6), `v25_53_round_mgmt_fixes.test.ts` (17), `v25_54_fixes.test.ts` (5), `w100_conservation_truth_and_precision_ceiling.test.ts` (1), `w114_round_terms_round_trip.test.ts` (3), `w186_audit_write_end_to_end.test.ts` (3), `w277_subscription_currency_mismatch_http.test.ts` (1), `w55b_captable_family_refusal_http.test.ts` (1), `w58cd_regressions_reachability.test.ts` (1), `w58f_discount_domain_and_third_writer.test.ts` (5), `w58g_waiver7_single_conversion_authority.test.ts` (2), `w59_shadie_walkthrough_reachability.test.ts` (1), `w61b_r50_numeric_term_bounds.test.ts` (1), `w70_round_math_correctness.test.ts` (2), `w71_remaining_math_defects.test.ts` (1), `w75_terms_persistence_and_exact_money.test.ts` (1), `w77_maturity_convergence_and_exact_money.test.ts` (2), `w79_waterfall_split_seniority_and_clock.test.ts` (1), `w81_rounding_authority.test.ts` (1), `w91_pari_passu_and_zero_rows.test.ts` (1), `wave17_milestone_auto_triggers.test.ts` (1), `wave191_round_and_vehicle_currency.test.ts` (2), `wave193_spv_totals_and_patch_refusal.test.ts` (5), `wave1_repro_evidence.test.ts` (1), `wave33_oq332_money_exponent.test.ts` (4), `wave43_r7_round_close_enforcement.test.ts` (7), `wct_captable_snapshots.test.ts` (1), `harmonyE2E.test.ts` (4), `partnerWorkspaceMigration.test.ts` (2), `patch2_avi_fixes.test.ts` (1), `platformPagesRegression.test.ts` (1), `s4a_preview_http.test.ts` (8), `sprint21_invitations.test.ts` (2), `sprint28_email_campaigns.test.ts` (1), `v16_collective_feature_flag.test.ts` (3), `v16_collective_ownership.test.ts` (1), `v24_2_round_validation.test.ts` (5), `v25_47_blocker3_active_rounds.test.ts` (3), `w213_publish_disclosure_http.test.ts` (12), `w240_recon_fabricated_durable_write_stopped.test.ts` (2), `w276_funding_fee_accrual_http.test.ts` (1), `w306_blocking_predicate_agrees_with_the_gate.test.ts` (1), `w3_accreditation_capture.test.ts` (3), `w90_version_single_source.test.ts` (1), `w97b_stripe_gone_and_seam.test.ts` (1), `w_avi43_round_dates_payload.test.ts` (2), `wave32_lp_positions_falsification.test.ts` (18), `waveC3_invite_preview_and_round_name.test.ts` (1), `wave_c1_c2_data_authoring.test.ts` (18), `wave_c_c1a_fd_pre_money.test.ts` (10), `sprint29_kl_closures.test.ts` (5), `w306_fee_obligation_audit_http.test.ts` (1), `w95_audit_chain_reanchor_and_partner_artefacts.test.ts` (2), `wave34_money_exponent_pricing_surfaces.test.ts` (4), `wave34_money_exponent_sweep_sinks.test.ts` (6), `wave36_row9_dead_promise_and_orphan.test.ts` (4), `w69_v3_rate_unresolved_renders.test.tsx` (3), `w73_invoices_tab_refusal_renders.test.tsx` (3), `mfcrm_isolation.test.ts` (3), `preflight_slide13b_bc_late_identity_review.test.ts` (1), `preflight_slide13b_bc_registration_gate_review.test.ts` (2), `v25_52_p1_portfolio_route_shadow.test.ts` (1), `w2_consortium.test.ts` (4), `wave17_orp031_handover_listing_and_admin_capability.test.ts` (8), `wave33_pipe10_lock1.test.ts` (1), `wave7b_partner_surface_wiring.test.ts` (3).
3. 8 files fail in their setup before any test runs, with the same error at the same line at the head and on base (each was run once more in both trees to read the error): `v2664_financial_integrity_http.test.ts`, `w52c_round_math_reachability.test.ts`, `wave194_capture_route_golden.test.ts`, `wave194_production_path_currency.test.ts`, `cross_tenant_probe.test.ts`, `v25_48_3_qj1_team_invite_redeem.test.ts`, `w285_collective_push_disclosure_http.test.ts`, `waveSEC_collective_gating.test.ts`. No test of these files ran in either tree, so they show nothing about this work.
4. 1 file, `api_w2_b_event_queue.test.ts`, had one test pass the 5000 ms limit of the test runner ("has exactly the keys of the contract, in a fixed order, for each of the six events") while the base run shared the machine. Run again alone at 10:27 and 10:32 UTC it passes 14 of 14 both times, and it passed 14 of 14 in the first run (5.4). That test took 4706 ms alone, close to its limit, and it is the first test of the file, so it carries the cost of building the test database. I changed no file under the events code and did not edit the test. Finding F4 in section 9.
5. No other file fails. Apart from the pins and the one timeout, no test fails here that passes on base.

A test that fails on base cannot show whether this work changed it. The files of causes 2 and 3 are counted so that the total is complete, not as proof.

Base here is the worktree `/home/user/workspace/build/api_base` at `2763bf6a`, the commit of the tsc baseline, which is older than Wave 1. It was run only for the files that fail at the head.

Not run: 92 files, listed in `mspv/evidence/api/w3a/existing_tests_not_run.txt`. They reach a door-edited file only through `server/routes.ts` and name no door route and no door writer. The `server/routes.ts` inserts they would exercise are cited line by line in 4.2 and 4.3. The lead's integration sweep covers them (ruling of 15 November).

### 5.4 The first run of 65 files

`mspv/evidence/api/w3a/first_run_65_files.txt`: the 65 Wave 1 and Wave 2 files that import a file edited by items 1, 2, 7 and 8, run at `39484bc9` on 14 November: 58 passed, 7 failed, and the 7 are the pins of section 6. The same files were run again at the head in 5.3.

## 6. Pins the lead moves at integration

None of these was edited by me. Lines are those of `e42722b5`.

| File | Line | What moves | Why |
|---|---|---|---|
| `server/__tests__/api_w1_b_intake_command.test.ts` | 371-378 | the expected body of GET /companies/{id} gains `accessProfile` | the field is always present (W3_INTERFACES section 3) |
| `server/__tests__/api_w1_b_intake_routes.test.ts` | 78-83 | the same | the same |
| `server/__tests__/api_w2_a_transfer.test.ts` | 119 | the expected body gains `accessProfile: null` | the same; null before the claim |
| `server/__tests__/api_w1_b_non_reach.test.ts` | 54-61 | the table list gains `company_access_profile` and `company_access_profile_history` | two new tables (the same kind of move as the Wave 2 event table line) |
| `server/__tests__/api_w1_b_visibility.test.ts` | 247 | the stub's `.get()` answers the full profile row | lead ruling: the reader keeps AM-API-42 (a claimed link with no profile row is unavailable, never inferred full) |
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts` | 278 | the list of codes of `reasonMessages.ts` with a 5xx status (`expect(unavailable.sort()).toEqual([...])`, four codes today) gains `ACCESS_PROFILE_UNAVAILABLE` | the new 503 code of the access reasons block |
| the same | 294 | `expect(codes).toHaveLength(27)` becomes 29 | `PROFILE_WRITE_REFUSED` and `PROFILE_NOT_LINKED` in the administrator block. The next line (295) requires a seeded record for every administrator code, so this test passes only once Group C's 0310 seeds `refusal.profile_write_refused` and `refusal.profile_not_linked` |
| `client/src/components/__tests__/api_w2_c_stored_words_static.test.ts` | 219 | `expect(missing).toEqual([])` in "the refusals only an administrator can receive: every code of the admin reason list has a record" | the two new administrator codes have no seeded record until Group C's 0310; the lead decides whether the line moves or waits for 0310 |
| `server/__tests__/rl2779_w8_historical_terms.test.ts` | 30-37 (`beforeEach`) | the hand-built database gains `CREATE TABLE companies (id TEXT PRIMARY KEY, deleted_at TEXT);` and `INSERT INTO companies VALUES ('co', NULL);` | lead ruling A of 15 November: a fixture gap. The `admin-historical-terms` door reads the round's company through the canonical `readRoundControlTargetOn` (`server/lib/roundControl.ts:33-40`), which joins `companies`; the test's database has no such table, so the read throws and the door answers 503. Production always has the table. On base 19 of 19 pass; on this branch 17 of 19 fail, for example "corrects closed with atomic scoped audit and unchanged ledger/freeze hashes": `expected 503 to be 200`. I have not run the test with the two statements added, so that all 19 pass with them is my expectation from the code, not a result. |

Not moving: `PARTNER_API_REASON_CODES` stays 41 (`api_w1_c_openapi` does not move); `STORED_RESPONSE_FIELDS` and the Wave 1 pins on it (`apiW1BFixture STORED_RESPONSE_KEYS`, `api_w1_a_operations`, `api_w1_b_intake_command`'s stored keys, `api_w1_b_intake_routes`'s stored keys) do not move, because `accessProfile` is on a read that is not stored.

## 7. Every edit to an existing file, old to new

"Old" is `e42722b5`, "new" is `dac04305`. Generated from `git diff -U0 e42722b5 dac04305`.

### 7.1 Replaced lines (the 8 deletions)

| File | Old line | Old | New |
|---|---|---|---|
| `server/lib/partnerIntake/admin/companyAdminRoutes.ts` | 110 | ``return getCorrelationId() ?? `admin_${randomUUID()}`;`` | `return getCorrelationId() ?? randomUUID();` (line 110). AM-API-64, a Wave 1 defect found by my route test: the 42 characters of `admin_<uuid>` are read by the activity writer's guard as a base64 run, so the activity row of an administrator call with no correlation id was refused under test. `planAdminRoutes.ts` already falls back to a bare `randomUUID()`. Test: `api_w3_a_admin_request_id.test.ts`. |
| `server/lib/partnerIntake/companyVisibility.ts` | 20 | `export type CompanyVisibility = "standard" \| "hidden_unclaimed";` | the same with `\| "network_private"` (line 29). Lead seam decision with Group B. |
| the same | 93 | `return classifyFacts(linkFacts(handle, companyId));` | `return classifyWithProfile(handle, companyId, linkFacts(handle, companyId));` (line 121), followed by the new functions (lines 122-160) |
| the same | 103 | `if (classifyFacts(facts) === "standard") return;` | `const visibility = classifyWithProfile(handle, companyId, facts);` and `if (visibility === "standard") return;` (lines 170-171) |
| the same | 106 | `throw new CompanyNotVisible("hidden_unclaimed");` | `throw new CompanyNotVisible(visibility);` (line 174) |
| the same | 160 | `export type CollectiveListingRefusal = { status: 404; code: "COMPANY_NOT_VISIBLE" } \| { status: 503; code: "VISIBILITY_UNAVAILABLE" };` | the same union on four lines with `\| { status: 403; code: "ACCESS_PROFILE_NETWORK" }` added (lines 239-242) |
| `server/lib/partnerIntake/intakeCommand.ts` | 62 | `import { ensurePartnerIntakeSchema } from "./schema";` | `import { ensurePartnerAccessProfileSchema, ensurePartnerIntakeSchema } from "./schema";` and two new import lines for the resolver and the store (lines 62-65) |
| `server/lib/partnerIntake/reasonMessages.ts` | 99 | `export type PartnerReasonCode = PartnerApiReasonCode \| PartnerAdminReasonCode;` | `export type PartnerAccessReasonCode = keyof typeof PARTNER_ACCESS_REASONS;` and `export type PartnerReasonCode = PartnerApiReasonCode \| PartnerAdminReasonCode \| PartnerAccessReasonCode;` (lines 112-113) |

No user-facing sentence that existed before was changed. Every sentence in section 2 is new.

### 7.2 Insertions in the partner intake files

| File | Inserted | New lines | What |
|---|---|---|---|
| `intakeCommand.ts` | after old line 217 | 221-234 | `accessProfileOf(handle, link, nowMs)`: null under the rule of `membershipState`, otherwise `{ base, effective }` from the resolver |
| `intakeCommand.ts` | after old line 300 | 318-319 | `ensurePartnerAccessProfileSchema(handle);` before the transfer transaction opens (a no-op outside tests) |
| `intakeCommand.ts` | after old line 427 | 447-449 | ``writeProfileAtTransfer(raw, link, plan, { actorId: `integration:${integration.id}` }, now);`` inside the transfer transaction, after the link row and the plan block |
| `intakeCommand.ts` | after old line 799 | 822-823 | `body.accessProfile = accessProfileOf(handle, link, clock().getTime());` |
| `intakePayload.ts` | after old line 239 | 240-241 | `accessProfileSchema = z.enum(["full", "network"])` |
| `intakePayload.ts` | after old line 278 | 281-289 | `accessProfile` on the response schema of GET /companies/{id}: a nullable object `{ base, effective }` |
| `reasonMessages.ts` | after old line 64 | 65-74 | the `PARTNER_ACCESS_REASONS` block (inserted after the Wave 2 blocks, as instructed) |
| `reasonMessages.ts` | after old line 94 | 105-107 | `PROFILE_WRITE_REFUSED` and `PROFILE_NOT_LINKED` in the administrator block |
| `reasonMessages.ts` | after old line 104 | 119 | `...PARTNER_ACCESS_REASONS,` in the one map |
| `reasonMessages.ts` | after old line 106 | 122-130 | `ACCESS_PROFILE_PARTNER_FALLBACK` and `accessProfileNetworkSentence` |
| `companyVisibility.ts` | after old line 7 | 8-15 | header comment for Wave 3 |
| `companyVisibility.ts` | after old line 18 | 27 | the resolver import |
| `companyVisibility.ts` | after old line 89 | 99-117 | `classifyWithProfile`: a claimed company whose effective profile is `network` is `network_private`; a profile that cannot be established fails closed |
| `companyVisibility.ts` | with old line 93 | 122-160 | `networkPrivateCompanyIdSet`, `nonPublicCompanyIdSet`, `nonPublicCompanyIdSetOrNull` |
| `companyVisibility.ts` | after old lines 145, 155, 165 | 214-222, 233-234, 248 | the Collective listing refusal answers 403 `ACCESS_PROFILE_NETWORK` for a network company |
| `shared/partnerIntakeGuidance.ts` | after old line 314 | 315-356 | the two constants, the seeds list, the fallback and the two slot helpers (section 2) |

`hiddenCompanyIdSet` is unchanged in body and signature; `assertVisibleTo` is unchanged in signature and now throws with the real visibility.

### 7.3 Imports in the door files (one inserted line each; two in `managedFounderRoutes.ts`)

| File | Inserted | New line | Import |
|---|---|---|---|
| `server/adminPlatformStore.ts` | after old line 95 | 96 | `import { requireAccessProfileForCompany } from "./lib/partnerIntake/access/writeDoors";` |
| `server/founderOpsRoutes.ts` | after old line 25 | 26 | `import { accessProfileRoundOrCompanyWriteClosed, requireAccessProfileForCompany } from "./lib/partnerIntake/access/writeDoors";` |
| `server/historicalRoundTermsRoutes.ts` | after old line 8 | 9 | `import { accessProfileRoundWriteClosed } from "./lib/partnerIntake/access/writeDoors";` |
| `server/lib/bulkInvitationsRoutes.ts` | after old line 32 | 33 | `import { requireAccessProfileForCompany } from "./partnerIntake/access/writeDoors";` |
| `server/lib/captableCommitV2548.ts` | after old line 40 | 41 | `import { assertAccessProfileAllowsOr, requireAccessProfileForCompany } from "./partnerIntake/access/writeDoors";` |
| `server/lib/investmentSignalsV2548.ts` | after old line 33 | 34 | `import { accessProfileRoundOrCompanyWriteClosed } from "./partnerIntake/access/writeDoors";` |
| `server/lib/partnerIntake/companyVisibility.ts` | after old line 18 | 27 | `import { AccessProfileUnavailable, resolveAccessProfile } from "./access/profileResolver";` |
| `server/lib/rl2780/conversionService.ts` | after old line 55 | 56 | `import { assertAccessProfileAllowsOr } from "../partnerIntake/access/writeDoors";` |
| `server/lib/roundInitialShareholdersStore.ts` | after old line 42 | 43 | `import { requireAccessProfileForCompany } from "./partnerIntake/access/writeDoors";` |
| `server/lib/roundVerification/routes.ts` | after old line 18 | 19 | `import { requireAccessProfileForCompany } from "../partnerIntake/access/writeDoors";` |
| `server/managedFounderRoutes.ts` | after old line 40 | 41-42 | `import { rawDb } from "./db/connection";` and `import { assertAccessProfileAllowsOr } from "./lib/partnerIntake/access/writeDoors";` |
| `server/partnerConsortiumRoutes.ts` | after old line 54 | 55 | `import { requireAccessProfileForCompany } from "./lib/partnerIntake/access/writeDoors";` |
| `server/rl2780CommitAttestationRoutes.ts` | after old line 28 | 29 | `import { assertAccessProfileAllowsOr, requireAccessProfileForCompany, requireAccessProfileForRound } from "./lib/partnerIntake/access/writeDoors";` |
| `server/roundCarryForwardRoutes.ts` | after old line 35 | 36 | `import { requireAccessProfileForCompany } from "./lib/partnerIntake/access/writeDoors";` |
| `server/roundConversionRoutes.ts` | after old line 12 | 13 | `import { assertAccessProfileAllowsOr } from "./lib/partnerIntake/access/writeDoors";` |
| `server/roundMathRoutes.ts` | after old line 61 | 62 | `import { requireAccessProfileForCompany } from "./lib/partnerIntake/access/writeDoors";` |
| `server/roundsStore.ts` | after old line 32 | 33 | `import { assertAccessProfileAllowsOr } from "./lib/partnerIntake/access/writeDoors";` |
| `server/routes.ts` | after old line 804 | 805 | `import { accessProfileRoundOrCompanyWriteClosed, accessProfileRoundWriteClosed, accessProfileWriteClosed, requireAccessProfileForCompany } from "./lib/partnerIntake/access/writeDoors";` |
| `server/shareholderRegisterRoutes.ts` | after old line 52 | 53 | `import { requireAccessProfileForCompany } from "./lib/partnerIntake/access/writeDoors";` |
| `server/termSheetStore.ts` | after old line 38 | 39 | `import { accessProfileRoundWriteClosed } from "./lib/partnerIntake/access/writeDoors";` |
| `server/track1Routes.ts` | after old line 32 | 33 | `import { accessProfileRoundWriteClosed, requireAccessProfileForCompany } from "./lib/partnerIntake/access/writeDoors";` |
| `server/v2665FundedAmountReviewRoutes.ts` | after old line 47 | 48 | `import { accessProfileRoundWriteClosed, assertAccessProfileAllowsOr } from "./lib/partnerIntake/access/writeDoors";` |

### 7.4 The door calls

The 51 inserted lines of section 4.2. No other line of those 21 files changed.

## 8. Gates

Logs: `mspv/evidence/api/w3a/gates/`; exit codes in `GATES_EXIT.txt`; the comparison in `COMPARISON.txt`; the 40 changed files in `changed_files.txt`. All gates ran at `dac04305` on 15 November between 08:20 and 08:32 UTC, one at a time through the slot wrapper. `npm run build` was not run.

Three references are used and named in `COMPARISON.txt`: the release base logs (`mspv/evidence/wave6/lead/gates_final/base_<gate>.log`), the Wave 2 Group A logs, and the lead's Wave 2 integration run at `45605ba9`. I did not run the gates on `e42722b5` itself, so a count compared with the lead's run is compared with `45605ba9`.

No gate has a finding that names a file of this group: a search of the seven lint logs and the reachability log for the paths of my files returns no line. Every non-zero exit below is the exit the same gate has on the reference, for the same findings.

| Gate | Exit | Result | Compared with the reference |
|---|---|---|---|
| tsc (`tsc.log`, `tsc_delta.txt`) | 2, delta clean | `baseline=705 candidate=705 added=20 removed=20 added_in_changed_files=0 added_in_unchanged_files=20`, by `mspv/tools/tsc_delta.py` against `mspv/evidence/api/base/tsc_base_2763bf6a.txt` with `--changed changed_files.txt`. | The 20 and 20 are the same errors in unchanged files whose message text is cut at a different place. No error in any changed file. |
| Silent-drop guard (`guard_floor.log`) | 1 | `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)`. Exit 1 comes from the historical baseline diff. | Against Wave 2 Group A: the server route ids outside the baseline go from 1123 to 1142. Seven of the new ids name my files: the founder route (GET, two ids), the administrator route (GET and POST, two ids each) and the pre-gate (POST, one id); the other twelve are another group's Wave 2 delivery routes. The remaining differing lines are client counts. No id is gone. |
| Insertion register (in `guard_floor.log`) | | 4 records: `admin/Dashboard.tsx` (`stat-kpi-1`, AdminIntakeCounts), `auth/Redeem.tsx` (`form-redeem`, `form-redeem-team-accept`), `founder/Settings.tsx` (`value=billing`, SponsorshipEndDateBlock). | None is mine: this group changed no client file (`git diff --name-only e42722b5 dac04305 -- client` is empty). They are Wave 1 and Wave 2 client insertions already at `e42722b5`. |
| `drop:restyle:wave` (`drop_restyle_wave.log`) | 2 | Refused: "the capture is of a DIFFERENT TREE" (the capture belongs to the main checkout). | The same answer Wave 2 Group A recorded from a builder worktree. I changed no client file and made no capture of my own tree. The lead runs this gate as written from the main checkout. |
| Reachability | 1 | Same findings. | The counts are exactly those of the lead's Wave 2 integration run (1102 files, 1205 declarations, 162 tab panels, 148 triggers, 2102 ancestors). |
| Prohibition fence | 1 | Same findings. | Identical to Wave 2 Group A; the release number line is the only difference from base. |
| Internal-language fence | 1 | Same findings, none in a file of this group. | The same. |
| Date-only-render fence | 1 | Same findings, none in a file of this group. | The same. |
| Money-exponent fence | 1 | Same findings. | The same. |
| Tenant-scope fence | 1 | 311 violations, the number in base and in Wave 2 Group A; the list is the same as Wave 2 Group A's (the only differing lines are counts). | Against the lead's integration run: server files scanned 1131 to 1137 (my six new server files); SELECTs on scoped tables 842 to 845 and those with a tenant predicate 71 to 74. I attribute the three to my two statements that read a tenant-scoped table (`accessProfileRoutes.ts:59-60`, `accessProfileAdminRoutes.ts:101`), both carrying `tenant_id`; the fence does not list predicate-carrying reads by file, so this is by count. |
| Schema-path parity | 1 | Same FAIL list; 574 divergences, 459 covered by an installer, 117 baselined. | Against the lead's integration run (571, 456, 117): three more divergences, all covered, and one new installer line, `0309_mspv_api_w3_access_profile.sql ← server/lib/partnerIntake/schema.ts`. Both files are the lead's (`e42722b5`); I edited neither. |
| Destructive-store fence | 0 | OK. | The count of files scanned is the only difference from base. |
| Sacred files (`sacred.log`) | 0 | `SACRED OK: 48/48`. | I edited no file of the sacred manifest. |
| Migration chain | 1 | `RESULT: FAIL` on the same older failures (a statement of 0040, a postcondition of 0000, one index warning); 281 files. | Two timestamps and the file count (0309 is the lead's). This group added no migration. |

## 9. Decisions, assumptions, findings

Each decision or assumption with the passage it rests on. The lead accepted the six marked D in ruling D and confirmed findings a to d.

| # | Decision or assumption | Passage |
|---|---|---|
| 1 (D) | On GET /companies/{id}, a claimed company whose profile cannot be established answers 503 `PARTNER_API_UNAVAILABLE`; `accessProfile` is null under exactly the rule of `membershipState`. | W3_INTERFACES section 3 ("null while the founder has not claimed, same rule as `membershipState`"); AM-API-42 (never inferred) |
| 2 (D) | The transfer writes the profile row and its history row (version 1) and no separate activity action. | Brief item 1; W3_INTERFACES section 4 names an activity action for the administrator's set only |
| 3 (D) | The administrator's set changes `base_profile`, the source to `admin`, the version, the reason, `set_at` and `set_by` only. A linked company with a missing row gets its first row by the set. | AM-API-43; W3_INTERFACES section 4 |
| 4 (D) | "Conflicting rows" are: a row without a link; a row naming a link of another company; a `partner_plan` row whose plan is missing or names another profile. All are unavailable. | Brief item 2 and item 9 ("conflicting rows"); AM-API-42 |
| 5 (D) | The standing is read only for a network base. `membership.grace_days` must read as a whole number from 0 to 90, otherwise unavailable. | AM-API-44; Revision 1 "unreadable grace policy"; brief item 2 |
| 6 (D) | `networkPrivateCompanyIdSet` throws on a failed read; a claimed company with an unavailable profile is in the set. | Addendum section 6.1 (fail closed); brief item 7 |
| 7 | The partner named in the sentence is the display name of the partner of the link the row names; if the row names none, the company's only link; otherwise null, and the sentence says "its partner". | Brief item 2 ("read from intake_partner through the link") |
| 8 | The administrator routes answer 404 `NOT_FOUND` when the integration is not known and 404 `PROFILE_NOT_LINKED` when the record is not one of this integration's or has no live company. | W3_INTERFACES section 4 |
| 9 | `ensurePartnerAccessProfileSchema` is a no-op outside tests. Under test it installs migrations 0305, 0307 and 0309 on the handle; the backfill statement of 0309 needs the `companies` table, so on a database a test built by hand the installer cannot finish. A failed test-harness installation is not a failed read: `installAccessProfileTablesForRead` catches it and the reads that follow decide, and still fail closed when a table they need is absent (`dac04305`). Production is unchanged. | BUILDER_COMMON (existing tests must not fail because of the change); AM-API-42 (fail closed on a failed read is kept) |
| 10 | The door helpers add no authority for a legacy or full company. Administrators get the profile sentence. POST `/api/rounds/:id/invitations/preview` is refused for a network company because it shares the helper with the invitation writes. | Brief "rules specific to you" (no admin or partner bypass); lead ruling E (one inserted call inside each helper for non-GET methods) |
| 11 | Findings a to d, confirmed by the lead: (a) the two extra doors; (b) the migration commit cannot carry a network company; (c) the visibility grant revoke stays open; (d) a writer answers its own fail-closed code and the route door ahead of it gives the sentence. | Lead message 5 |
| 12 | Audit job: the canonical subscription id is the source id and the target; "started" is unique per subscription; "ended" is written only when that subscription stops giving paid access; no reason code; no batch limit. | AM-API-44; brief item 5 ("idempotent by source id; counts in the job string") |
| 13 | The founder route answers a legacy company too (source `legacy`, both profiles `full`), with both actions; its 503 body is `ACCESS_PROFILE_UNAVAILABLE`. | W3_INTERFACES section 2 (Group A column, the route's shape) |
| 14 | The administrator POST rolls back when the result cannot be read back, so "Nothing was changed" is true; the refused and failed activity rows hold no reason text. | W3_INTERFACES section 4 ("the same shape after the write"; "no reason text, no names") |
| 15 | The pre-gate finds the soft circle's company through `getSoftCircle`. | Brief item 3 ("resolves the real target company from the durable round or commit the same way the existing pre-registered gates do") |
| 16 | The founder route file is `api/accessProfileRoutes.ts`. | Brief item 6; W3_INTERFACES section 2 |
| 17 | Four doors (`seed-founder-shares`, `backfill-investor`, `docs-sent`, `warrant-exercise`) check both the stored round's company and the company named in the request. | W3_INTERFACES section 5; AM-API-45 |
| 18 | The `termsheet-upload`, `term-sheet-send` and `admin-historical-terms` doors sit at the top of their routes; the helper they use settles founder authority first. | Brief item 3 ("founder authority first, then the profile") |
| 19 | Four inner calls that are not exported (`commit-preview-writer`, `funds-received-writer`, `compat-commit-writer`, `conversion-terms-write`) have no test of their own. Each is shown by comparing two mutation cases (5.2); a later change that removed one of them would not fail a test while the route door ahead of it stands. | Brief item 9 (mutation check); lead ruling E (per helper and per direct door) |
| 20 (flag) | A delegated consortium partner on a network company or an unreadable profile gets the round-control refusal (403 with the round-control message), not the plan sentence. The door is closed either way; the partner is not told the plan. If the owner wants the partner to see the plan sentence, that is a change to `requireAccessProfileForCompany`, not to the door. | Brief item 3 ("founder authority first"); the helper header in `writeDoors.ts` |
| 21 | The test devices listed in 5.1. | BUILDER_COMMON (no live data; in-memory test database only) |
| 22 | Audit job behaviour proven by test: a second purchase ends the first and starts the second on one tick; a later test-charge mark ends the open start once; moving the base to `full` does not end the open start; an administrator's grant, a test charge and a full-base company are never started; an unreadable grace setting counts every company as unreadable and writes nothing. | AM-API-44 |
| 23 | The `admin-historical-terms` door keeps the canonical round reader and its place at the top of the route; the existing test's fixture gains the `companies` table at integration. | Lead ruling A of 15 November (section 6) |
| 24 | "Byte-identical for a legacy company" is proven as described at the end of 4.7, not by a response-by-response diff against base. | Lead ruling E (ii) ("Legacy companies byte-identical, with the test") |

### Findings outside my items

**F1, sent to the lead and fixed by the lead on `api/lead` (`15dc407c`, AM-API-66).** `server/lib/companyOnboardingState.ts` read a claimed integration company as state "indeterminate", reason "legacy_origin_ambiguous": after the claim `company_members` still holds the active placeholder founder row beside the real founder, and the reader accepted the accepted owner invitation only when the audit origin was "partner_portfolio" (lines 139-144), while the intake writes origin "partner_intake". Effect: `requireRegisteredCompany` answered 403 `COMPANY_NOT_REGISTERED` at `managedFounderRoutes.ts:181`, `:433` (ahead of my door) and `:507` and at `companyReferralEngagementAdapter.ts:213`. I did not change it. My branch does not contain the lead's fix (the lead integrates on top), so `api_w3_a_partner_door.test.ts` attributes its network and direct-paid companies with source `partner_portfolio` and keeps a stored-state case for the other state. By the lead's instruction nothing is added for this.

**F2, AM-API-64.** `companyAdminRoutes.ts:110`, fixed in this branch on the lead's ruling (section 7.1).

**F3, not mine and not touched.** 91 existing test files fail the same tests, by full name, on base `2763bf6a` and on this branch, and 8 more fail in their setup with the same error in both trees (5.3, causes 2 and 3; every file and test is named in `existing_tests_at_head.txt`). Together they hold 345 failing tests. They are older than this work. `patch5_collective_hardening.test.ts` (3 of 15), which the lead has noted by name, is one of them.

**F4, a test close to its time limit.** `server/__tests__/api_w2_b_event_queue.test.ts`, first test: 4706 ms alone against the 5000 ms limit of the test runner, and one timeout while two runs shared the machine (5.3, cause 4). It will fail now and then on a busy machine. The fix is the test's own (a longer limit for the first test, or the database built in a setup hook), and the test is Wave 2 Group B's, so I left it.

**F5, a correction to my own earlier evidence.** The funds-received path carries three profile calls, not two: the route door (`rl2780CommitAttestationRoutes.ts:622`), `funds-received-writer` (`:661`) and `received-amount-writer` (`v2665FundedAmountReviewRoutes.ts:167`, inside `reviewReceivedAmountInTx`, called at `rl2780CommitAttestationRoutes.ts:676` in the same transaction). The earlier pair case did not prove the second call. Cases 73 and 74 of the mutation check do (5.2). No product code changed for this.

## 10. Not done, and why

- `wire.ts` and `server/index.ts` are not edited. The calls for the lead are in section 12.
- No pin was moved (section 6).
- No guidance record was seeded. Group C seeds 0310 from the constants of section 2.
- Mutation cases 1 to 62 were not run again on the final head; 12 cases were (5.2).
- The four inner calls of decision 19 have no test of their own.
- 92 existing test files that reach the edits only through `server/routes.ts` were not run, on the lead's ruling (5.3).
- `npm run build` was never run (instruction). No server was started.
- The exit waterfall has no server write door to protect (4.5). The page's read-only mode is Group B's.
- The `drop:restyle:wave` gate cannot be run as written from a worktree (section 8).

## 11. Commits on `api/w3a` after `e42722b5`

| Commit | What |
|---|---|
| `06483192` | Item 8: the four reason codes and the two guidance constants |
| `ffd8f80a` | Items 1, 2 and 6 (partner status field): profile store, resolver, transfer hook, `accessProfile` on GET /companies/{id} |
| `39484bc9` | Item 7: `network_private` visibility through the resolver, with the profile tests |
| `215b9858` | Items 3 and 4: `writeDoors.ts`, 49 door calls in 19 files, the door test |
| `4d5524da` | Item 5: the audit job and its test |
| `022646f9` | Item 6: the founder and administrator routes and their test |
| `3272d6fe` | AM-API-64: `companyAdminRoutes.ts:110` |
| `51d3231c` | Two more doors: `managed-graduate`, `admin-soft-circle-source` |
| `e79a1dbc` | The administrator soft circle door in the door table (129 tests); the request id test |
| `3b24b6c1` | The managed-founder graduation door test |
| `dac04305` | The profile reader on a test database built by hand (decision 9) |
| `ff69bc0b` | Evidence only: the gate logs and comparison, the mutation check with the 12 cases run at the head, the door answers for the two added doors |
| The tip of `api/w3a` | Evidence only: this report, the existing-test records at the head, the first run of 65 files, the list of files not run |

Every commit carries the identity `MSPV W3A <w3a@capavate.local>` and ends with the trailer `Co-authored-by: Perplexity <noreply@perplexity.ai>`.

## 12. What the lead must call, and where (W3_INTERFACES section 10)

1. `registerAccessProfilePreGates(app)` from `server/lib/partnerIntake/access/writeDoors.ts`, in `server/index.ts` before `await registerRoutes(httpServer, app)` (line 397 of `e42722b5`) and after `applyRouteGuards(app)` (line 392), so the gate is the first handler on the three funded paths. The body parser and the session must already be in place, because the gate reads the body and the signed-in person. The order test in `api_w3_a_doors.test.ts` mounts it this way.
2. `registerAccessProfileRoute(app)` from `server/lib/partnerIntake/api/accessProfileRoutes.ts`, inside `registerPartnerIntakeBrowserRoutes` in `wire.ts` (after the session middleware).
3. `registerAccessProfileAdminRoutes(app)` from `server/lib/partnerIntake/admin/accessProfileAdminRoutes.ts`, in the same function, with the other administrator routers.
4. `registerMspvScheduler(partnerAccessOverrideAuditScheduler)` from `server/lib/partnerIntake/access/overrideAuditJob.ts`, in `startPartnerIntakeRuntime` beside the Wave 2 jobs (60 minutes).

Until call 1 is made, the three sacred funded paths are protected by the second-line doors only (`commit-owner-gate`, `wire-funded-compat-gate`, `commit-caller`, `commit-control-writer`), which is what the mutation case `funded_gate_alone` in the evidence shows.
