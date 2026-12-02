# Wave 2 Group A report: sponsorship plans and money (Partner Integration API hub, v26.88.0)

Branch `api/w2a`, worktree `/home/user/workspace/build/api_w2a`. Base: `api/lead` at `32782dab`, then `git merge api/lead` at `a574f5b9` as the lead asked (PATCH admitted as a signed write, AM-API-47). Final head: see section 11.

Nothing is mounted by this group. Nothing in the client, in `wire.ts`, `index.ts`, `transport.ts`, `openapi.ts`, the release pins, `server/db/connection.ts`, `shared/schema.ts`, migration 0307 or any sacred file was edited. `compedMembershipStore.ts` and `capavateCompanyStanding.ts` are called, not edited.

## 1. What was built, file by file

New production files (all under `server/lib/partnerIntake/` unless a path is given):

| File | Lines | What it is |
|---|---|---|
| `sponsorship/termClock.ts` | 66 | The calendar-month clock in UTC with end-of-month clamping: `addCalendarMonthsUtc`, `sponsorshipEndsAt`, `utcDateOf`, `isUtcInstant`, `SPONSORED_TERM_MONTHS_MAX` (36). A term outside 1 to 36 whole months or a start that is not a UTC instant throws `TermClockError`. |
| `sponsorship/planStore.ts` | 607 | Plans. `draftPlan` (version is the highest of the code plus 1, `post_term_share_mode` 'none'), `activatePlan` (price rule as a service check, the approved founder record of `partner_intake.consent.sponsorship` with its id and body SHA-256 stored, `effective_from` the activation instant, the superseded version retired in the same transaction), `retirePlan`, `listPlansForAdmin`, `readPlanById`, `readPlanForIntegration`, `readActivePlanByCode`, `listPartnerPlans` (the projection of `GET /plans`), `meetsPriceRule`, `parsePlanDraft`, `reasonForStoreError` and `refusalForStoreError` (a trigger or CHECK failure answered as a reason code), `ensureSponsorshipTables` (the test-harness installer; a no-op where the migration runner has run). Every write takes a reason and writes one activity row in the same transaction. |
| `sponsorship/sponsorshipStore.ts` | 518 | Sponsorships. `insertPendingSponsorship` (funded plans only, with the terms snapshot and its hash), `termsSnapshotOf`, `setLinkPlan` and `readLinkPlanId` (the link's `plan_version_id`), `readCurrentSponsorshipForLink`, `readPendingSponsorshipForLink`, `sponsorshipVersionForLink`, `sponsorshipProjection` (the block of `GET /companies/{id}`), `movePendingSponsorshipInvitation` (resend), `revokePendingSponsorshipForLink` (expiry and decline), `holdSponsorship`, `activateSponsorshipRow`, `endSponsorship`, `parseSponsorshipChange` and `changePendingSponsorship` (the PATCH), `listSponsorshipsForAdmin`, `sponsorshipAdminItem`, `adminRevokeSponsorship`, `companyHasEndedSponsorship`, and the fixed word lists of section 2. |
| `sponsorship/obligationStore.ts` | 359 | What a partner owes. `recordObligation` (only when the snapshot's amount is above zero; amount and currency from the snapshot; service dates are the sponsorship's start and end; state pending; first history row), `markObligationInvoiced` (reference), `markObligationPaid` (reference), `writeOffObligation` (reason), `listReceivables` (grouped by currency, per-currency counts and totals, no figure across currencies), `receivablesCsv` and `receivablesCsvRows`, `RECEIVABLES_CSV_COLUMNS`. Each move writes one history row and one activity row in one transaction. |
| `sponsorship/eventSeam.ts` | 111 | The seam to Group B's queue. `setSponsorshipEventQueue(fn)` is the lead's wiring call; `queueSponsorshipEvent(handle, input, actor)` answers `queued`, `already` or `not_queued`. With no queue handed in, one activity row `event_not_queued` is written per event and the business change still happens. |
| `sponsorship/activation.ts` | 252 | The founder's side. `pendingSponsorshipView` (the sponsorship block of the claim page), `prepareSponsorshipConsent` (the checks before the claim transaction), `activateSponsorshipOnClaim(handle, ctx)` (inside the claim transaction: nothing, held, or active with the grant, the consent row, the obligation and the event). |
| `sponsorship/sponsorshipExpiryJob.ts` | 197 | `runSponsorshipExpirySweep`, `partnerSponsorshipExpiryJob`, and `partnerSponsorshipExpiryScheduler` (name `partner_sponsorship_expiry`, 60 minutes) for the lead to register. |
| `api/planRoutes.ts` | 298 | `registerPlanRoutes(router, deps, options?)`: `GET /plans` and `PATCH /companies/{id}/sponsorship`; `routeSchemas` for the OpenAPI document; `OPERATION_SPONSORSHIP_CHANGE`. |
| `admin/planAdminRoutes.ts` | 289 | `registerPlanAdminRoutes(app)`: the eleven admin routes of section 3. |
| `sponsorshipNoticeRoutes.ts` | 77 | `registerSponsorshipNoticeRoute(app, options?)`: `GET /api/companies/:id/sponsorship-notice` for a signed-in live member. |

Edited files (every edit is listed old to new in section 7; the exact diff is `mspv/evidence/api/w2a/wave1_file_edits.diff`):

| File | Change |
|---|---|
| `shared/partnerIntakeGuidance.ts` | +63 lines appended: the three founder constants and their slot helpers (item 8). |
| `reasonMessages.ts` | +9 reason codes, one sentence changed (`PLAN_NOT_ENABLED`). |
| `redeemIntake.ts` | +44 lines, insert-only: the sponsorship block of the claim page, the consent check, the activation call. |
| `expiryJob.ts` | +3 lines, insert-only: one import and one call in `endUnclaimedCompany`. |
| `operations.ts` | +2 lines, insert-only: four names in `STORED_RESPONSE_FIELDS`. |
| `intakePayload.ts` | +22 lines inserted, one line replaced (the Wave 1 refusal of every `planCode`). |
| `intakeCommand.ts` | +75 lines inserted, two lines changed (the claim window, the activity detail of a transfer). |

New test files: eight under `server/__tests__/api_w2_a_*.test.ts` and two helpers under `server/__tests__/helpers/` (section 5).

## 2. Tables, stored words, scopes, configuration keys, events, guidance keys

Tables written (all created by migration 0307, which this group did not edit):

| Table | Written by |
|---|---|
| `partner_sponsorship_plan` | `planStore.ts` (draft, activate, retire) |
| `company_sponsorship` | `sponsorshipStore.ts` (pending at transfer, tier change, cancel, revoke, hold, activate, end) |
| `partner_sponsorship_obligation`, `partner_sponsorship_obligation_history` | `obligationStore.ts` |
| `partner_integration_company.plan_version_id` | `sponsorshipStore.setLinkPlan` |
| `partner_integration_founder_consent` (scope `sponsorship`) | `activation.ts`, through Wave 1's `insertConsent` |
| `comped_membership_grant` | only through `grantCompedMembership` of `compedMembershipStore.ts` |
| `partner_integration_activity` | through Wave 1's `writeActivity` |
| `partner_integration_event`, `partner_integration_delivery` | never directly; only the queue handed in by the lead writes them |

Never written: `partner_invoices`, `partner_billing_entries`, `partner_invoice_line` (asserted by count and checksum in three test files).

Stored words (the client and the guide may rely on them):

- Sponsorship state: `pending_acceptance`, `active`, `ended`, `revoked`, `held` (`SPONSORSHIP_STATES`).
- Hold reason: `existing_paid_standing`, `existing_grant`, `another_sponsorship`, `plan_inactive`, `configuration_unreadable` (`SPONSORSHIP_HOLD_REASONS`).
- Revoke reason written by the platform: `superseded_by_partner`, `unclaimed_expired`, `founder_declined`. A partner's cancel and an admin's revoke store the person's own reason, with an email address replaced by `[redacted]`.
- Plan status: `draft`, `active`, `retired`. Access profile: `full`, `network`.
- Receivable state: `pending`, `invoiced`, `paid`, `written_off`. Reason of the first history row: `sponsorship accepted by the founder`.
- Activity actions: `admin.plan.draft`, `admin.plan.activate`, `admin.plan.retire`, `admin.sponsorship.revoke`, `admin.receivable.invoiced`, `admin.receivable.paid`, `admin.receivable.written_off`, `sponsorship.change`, `sponsorship.cancel`, `sponsorship.activate`, `sponsorship.hold`, `sponsorship.end`, `event_not_queued`. Reason code written by the sweep: `term_elapsed`.
- Activity target kinds: `sponsorship_plan`, `sponsorship`, `sponsorship_obligation`, `company`.
- Operation name in the ledger: `PATCH /companies/{id}/sponsorship`.

Scopes used (both exist in Wave 1's `contracts.ts`): `companies:read` for `GET /plans`, `sponsorships:write` for the PATCH.

Configuration keys read (none added): `partner_api.expiry.batch_size` (rows per sweep) and `membership.notice_days` (the platform's existing notice setting; the first value of its annual list is the threshold of `membership.ending`).

Events handed to the queue (source kind `sponsorship`, source id the sponsorship id):

| Event | Transition | Data |
|---|---|---|
| `sponsorship.activated` | `activated` | `companyId`, `externalRef`, `onboardingState` (`accepted`), `planCode`, `periodStart`, `periodEnd` |
| `membership.ending` | `ending:<days>` | `companyId`, `externalRef`, `membershipState` (`active`), `periodEnd` |
| `membership.ended` | `ended` | `companyId`, `externalRef`, `membershipState` (`active` or `ended`), `periodEnd` |

Guidance keys (constants in `shared/partnerIntakeGuidance.ts`, wording approved by the lead as written; Group C seeds them): `partner_intake.consent.sponsorship` (`PARTNER_INTAKE_CONSENT_SPONSORSHIP`, slots partner, months, endDate), `partner_intake.sponsorship.end_date` (`PARTNER_INTAKE_SPONSORSHIP_END_DATE`, slots partner, endDate), `partner_intake.sponsorship.held` (`PARTNER_INTAKE_SPONSORSHIP_HELD`, slot partner). Helpers: `partnerIntakeSponsorshipMonths`, `partnerIntakeSponsorshipConsentSlots`, `partnerIntakeSponsorshipEndDateSlots`, `partnerIntakeSponsorshipHeldSlots`, the list `PARTNER_INTAKE_SPONSORSHIP_GUIDANCE_SEEDS`, and the two month phrases `PARTNER_INTAKE_SPONSORSHIP_MONTHS_ONE` and `PARTNER_INTAKE_SPONSORSHIP_MONTHS_MANY`.

Reason codes added to `reasonMessages.ts` (sentences approved by the lead as written):

| Code | Status | Map |
|---|---|---|
| `SPONSORSHIP_NOT_PENDING` | 409 | partner |
| `VERSION_CONFLICT` | 409 | partner |
| `PLAN_PRICE_RULE` | 400 | admin |
| `PLAN_CONSENT_REQUIRED` | 400 | admin |
| `PLAN_NOT_DRAFT` | 409 | admin |
| `PLAN_NOT_ACTIVE` | 409 | admin |
| `SPONSORSHIP_NOT_REVOCABLE` | 409 | admin |
| `OBLIGATION_STATE` | 409 | admin |
| `REFERENCE_REQUIRED` | 400 | admin |

`PLAN_NOT_ENABLED` (400, partner) keeps its code and status; its sentence changed (section 7).

## 3. Routes

Partner API, under `/api/v1/partner-integrations`, registered on the partner router by `registerPlanRoutes`:

| Route | Scope | Answer |
|---|---|---|
| `GET /plans` | `companies:read` | 200 `{ items: [{ planCode, displayName, accessProfile, sponsoredTermMonths, consentVersion, claimWindowDays }], total }`. Active plans of the calling integration only. Never an amount, a currency, share terms or notes. |
| `PATCH /companies/{id}/sponsorship` | `sponsorships:write`, signed, `Idempotency-Key` | Body `{ expectedVersion, planCode?, cancel?: true, reason }`, exactly one of `planCode` and `cancel`. 200 `{ sponsorshipId, state, planCode, version }`. Refusals: 404 `NOT_FOUND`, 400 `VALIDATION_FAILED` or `UNKNOWN_FIELD`, 400 `PLAN_NOT_ENABLED`, 409 `SPONSORSHIP_NOT_PENDING`, 409 `VERSION_CONFLICT`, and the transport's and the ledger's own. The answer and every refusal below 500 are stored against the key and replayed. |

Changed answers of Wave 1 partner routes: `POST /companies` accepts `planCode` and its 201 always carries `sponsorship` (`{ planCode, state: "pending_acceptance" }` or null); batch items accept `planCode`; `GET /companies/{id}` always carries `sponsorship` (`{ planCode, state, startsAt, endsAt, version }` or null) and `membershipState` (`none`, `active`, `ended`, or null before the founder has claimed and agreed to share the status).

Admin, registered by `registerPlanAdminRoutes(app)`; base `/api/admin/partner-integrations/:integrationId`; every route behind the existing admin guard; every POST needs `reason` (3 to 500 characters) and writes one activity row; no GET writes a row; every answer is `no-store`:

| Route | Answer |
|---|---|
| `GET /plans` | `{ items, total }`, every version with its state and the count of sponsorships by state |
| `POST /plans` | 201, the drafted plan |
| `POST /plans/:id/activate` | 200, the plan |
| `POST /plans/:id/retire` | 200, the plan |
| `GET /sponsorships?state=` | `{ items, total }` with the company's name and the partner's reference |
| `POST /sponsorships/:id/revoke` | 200, the sponsorship (only one that waits or is held) |
| `GET /receivables` | `{ currencies: [...] }`, one group per currency with its own counts and totals |
| `GET /receivables.csv` | the same rows as a file, one line per obligation, no totals line |
| `POST /receivables/:id/invoiced` | 200, the receivable (needs `reference`) |
| `POST /receivables/:id/paid` | 200, the receivable (needs `reference`) |
| `POST /receivables/:id/write-off` | 200, the receivable |

Founder: `GET /api/companies/:id/sponsorship-notice`, registered by `registerSponsorshipNoticeRoute(app)`: 200 `{ ok: true, partnerName, state, startsAt, endsAt }` for a signed-in live member of a company that has a sponsorship; 404 for everything a person may not see or that does not exist; 503 when the facts cannot be read; `no-store`; no activity row.

The founder claim routes of Wave 1 (`redeemIntake.ts`) gain: the preview carries `sponsorship` (`{ planCode, displayName, sponsoredTermMonths, endsAtIfAcceptedToday, wording }`) only while a funded sponsorship waits; the claim then needs `intakeConsent.sponsorship === true`, `sponsorshipShownVersion` and `sponsorshipShownEndsAt` (AM-API-51), else 400 `CONSENT_REQUIRED` with nothing written.

## 4. What the lead must call, and where

1. `registerPlanRoutes(router, deps)` from `server/lib/partnerIntake/api/planRoutes.ts`, on the partner router beside `registerIntakeRoutes`, before the OpenAPI route and the router's terminal 404.
2. Add `routeSchemas` of `api/planRoutes.ts` to what `collectRouteSchemas` gathers for the OpenAPI document.
3. `registerPlanAdminRoutes(app)` from `admin/planAdminRoutes.ts`, beside `registerPartnerAdminRoutes(app)`.
4. `registerSponsorshipNoticeRoute(app)` from `sponsorshipNoticeRoutes.ts`, after the session middleware, beside the Wave 1 profile notice route.
5. `registerMspvScheduler(partnerSponsorshipExpiryScheduler)` from `sponsorship/sponsorshipExpiryJob.ts` (60 minutes).
6. `setSponsorshipEventQueue(queueEvent)` from `sponsorship/eventSeam.ts`, with Group B's `queueEvent` of `delivery/eventQueue.ts`, at start-up before any request is served.
7. Group C: add `SPONSORSHIP_NOT_PENDING` and `VERSION_CONFLICT` to `PARTNER_API_REASON_CODES` in `openapi.ts` with the `STATUS_OF` pin (the lead's instruction; this group did not edit `openapi.ts`).
8. Reconcile with Group B: the one inserted call in `endUnclaimedCompany` (`expiryJob.ts`), the inserts in `redeemIntake.ts`, and `STORED_RESPONSE_FIELDS` in `operations.ts`.
9. Move the pins and the fixture of section 6.
10. Decide the open point on `batchExecutor.responseFromLink` (section 9).

## 5. Tests

Every file ran alone, one process per file, through the slot wrapper (`mspv/tools/slot.sh env NODE_OPTIONS=--max-old-space-size=6144 npx vitest run --pool=threads --poolOptions.threads.singleThread=true <file>`). Logs: `mspv/evidence/api/w2a/gates/tests/<name>.log`; one line per file in `SUMMARY_w2_and_redeem.txt`, `SUMMARY_rerun.txt`, `SUMMARY_rerun2.txt`.

New tests of this group (eight files, 115 tests, all pass at `ed237df7`):

| File | Tests | What it proves |
|---|---|---|
| `api_w2_a_plan_store.test.ts` | 56 pass | Consent record needed for a draft and the approved one for activation, with the record and the hash of its body stored; the price rule at draft, at activation and from the database constraint, always as `PLAN_PRICE_RULE`; reason of 3 to 500 characters; version numbering per code and integration; one active version per code; replacement in one transaction; draft-only activation and active-only retirement; the common 404; an address kept out of a stored reason; the triggers of 0307 read as reason codes; the admin and partner lists; the term clock. |
| `api_w2_a_transfer.test.ts` | 11 pass | A transfer with a funded plan writes the waiting sponsorship, the terms snapshot and the link's plan in the transfer; the plan's claim window; a network plan writes no sponsorship; no plan gives both keys present and null; amount zero; unknown code refused with nothing written; plan retired between check and write refuses the whole transfer; a batch answers every item at its ordinal; resend moves the invitation id; expiry and decline revoke the waiting sponsorship. |
| `api_w2_a_activation.test.ts` | 13 pass | The claim page block (plan, term, end date, approved wording, never an amount); no block for a network plan or no plan; refusal with nothing written without the agreement, on a stale version or a differing end date; activation (grant, obligation, consent on the text shown, the event once); zero price; seeded wording; an existing account; the event-not-queued row; the five hold reasons, each with no grant, nothing owed and no event. |
| `api_w2_a_receivables.test.ts` | 8 pass | One pending obligation per funded sponsorship and none at zero; no consortium invoice table written; grouping by currency with no figure across currencies; the file; the moves invoiced, paid and written off with history and activity rows; refusals; the database triggers read as codes. |
| `api_w2_a_expiry_job.test.ts` | 7 pass | The scheduler's name, interval and summary line; `membership.ending` once at the notice threshold and `membership.ended` at the end of the term; `membershipState` active when the company has standing of its own; unreadable notice setting; no queue handed in; a queue that throws; the per-tick limit. |
| `api_w2_a_partner_routes.test.ts` | 6 pass | `GET /plans` (own active plans, never an amount or currency, scope); the signed PATCH through the real transport: change once and replay, refusals, the unsigned request, the scope, another caller's company, cancel, and `SPONSORSHIP_NOT_PENDING` afterwards. |
| `api_w2_a_admin_routes.test.ts` | 8 pass | 401 and 403; 404 for an unknown integration on every route; draft, activate, replace, retire; the sponsorship list and revoke; receivables by currency and as a file; the three receivable moves; no consortium invoice table and no address, amount or plan code in the activity log. |
| `api_w2_a_sponsorship_notice.test.ts` | 6 pass | The address; what a member is told; 401 and the one 404; held, revoked and ended; 503 when the facts cannot be read. |

After the tsc run two of these files were corrected (commit `ed237df7`): type errors in `api_w2_a_receivables.test.ts`, and in `api_w2_a_admin_routes.test.ts` an assertion that could never fail (it read a property the link row does not have). It now reads `partner_integration_company.plan_version_id` before the revoke (the plan of the transfer) and after it (null). Both files were run again after the correction: 8 and 8.

Older tests of the claim path (`redeemIntake.ts` is called from `server/routes/auth.ts`), run because the claim gained inserted calls:

| File | Result | Note |
|---|---|---|
| `preflight_slide13b_existing_account_redeem_bypass.test.ts` | 7 pass | |
| `slide13b_a1_invitations.test.ts` | 17 pass | |
| `w214_redeem_consent_and_notice.test.ts` | 16 pass | |
| `preflight_slide13b_a1_invitation_recovery_review.test.ts` | 17 pass | |
| `slide13b_a1_f1_authority_adversarial_REPAIRED.test.ts` | 2 pass | |
| `preflight_slide13b_invite_identity_contract_GH.test.ts` | 7 pass | |
| `preflight_slide13b_a0_auth_independent_sol.test.ts` | 7 pass with `SMTP_MODE=dry_run` | Without that setting the file's own precondition stops it (7 skipped, exit 1); the first summary shows that run, `SUMMARY_rerun2.txt` the second. |
| `preflight_slide13b_bc_late_identity_review.test.ts` | 1 failed, 5 pass | Red at base with the same count and the same test name, `mspv/evidence/api/w1b/gates/tests_existing_24_red_at_base.txt:1-3`: "REGRESSION (was the confirmed gap): a self-service email change must NOT de-register a claimed company", `expected 403 to be 201` at test line 180. Nothing this group wrote is on that path. |
| `slide13b_a0_team_identity_http.test.ts` | 5 failed, 46 pass with `SMTP_MODE=dry_run` | Red at base with the same five test names (compared line by line with `tests_existing_24_red_at_base.txt`: identical). Without the setting the precondition stops it (51 skipped). |

## 6. Wave 1 tests that import an edited file, and the pins for the lead

All 51 Wave 1 test files were run (every `api_w1_*` file under `server/__tests__` and `client/src`), which covers every test that imports a file this group edited. One process per file through the slot. Logs `gates/tests/<name>.log`, summary `gates/tests/SUMMARY_w1.txt`. The production code under test is that of `a7a4e19d`; `ed237df7` changes two test files of this group and nothing else.

Result as committed: 27 files pass, 24 are red. Every red traces to one of six places in Wave 1 test code that state the old shape. None was edited. They are quoted below, old to new, for the lead to move.

To show that nothing else is red, the 24 red files were run again in a separate checkout of `ed237df7` (`/tmp/api-w2a-base`, removed afterwards) in which one line was added to the test fixture and nothing else (`gates/tests/fixture_patch/fixture_change.diff`). Result: 20 of the 24 pass in full; the other four fail only on the pins quoted below (`gates/tests/fixture_patch/SUMMARY_fixture_patch.txt`, one log per file beside it).

### The six places, old to new

1. `server/__tests__/helpers/apiW1BFixture.ts:23-27`, `STORED_RESPONSE_KEYS` (the fixture's own copy of the stored-answer allowlist; the fixture's `complete` refuses a 201 that carries `sponsorship`, so every test that creates a company through the fixture reads `expected 503 to be 201`). This alone accounts for 20 files.
   - Old: `"error", "message", "field",` then `]);`
   - New: `"error", "message", "field",` then `"sponsorshipId", "planCode", "version", "sponsorship",` then `]);`

2. `server/__tests__/api_w1_a_operations.test.ts:178-181`, test "stores only an allowlisted answer with nothing that looks like a credential or an address". `AssertionError: expected [ 'companyId', 'externalRef', …(21) ] to deeply equal [ 'companyId', 'externalRef', …(17) ]`.
   - Old: `expect(w.M.operations.STORED_RESPONSE_FIELDS).toEqual([ "companyId", "externalRef", "onboardingState", "claimDeadlineAt", "invitationDelivery", "profile", "coFounders", "warnings", "resendCount", "batchId", "state", "counts", "accepted", "claimedAt", "expiredAt", "declinedAt", "error", "message", "field", ]);`
   - New: the same list followed by `"sponsorshipId", "planCode", "version", "sponsorship",`.

3. `server/__tests__/api_w1_b_intake_command.test.ts:61-63` (AM-API-50), test "creates the company, profile, invitation, link, held co-founders, audit and activity in one transaction". `AssertionError: expected [ 'claimDeadlineAt', …(8) ] to deeply equal [ 'claimDeadlineAt', …(7) ]`; the one added key is `"sponsorship"`.
   - Old: `expect(Object.keys(body).sort()).toEqual(["claimDeadlineAt", "coFounders", "companyId", "externalRef", "invitationDelivery", "onboardingState", "profile", "warnings"]);`
   - New: `expect(Object.keys(body).sort()).toEqual(["claimDeadlineAt", "coFounders", "companyId", "externalRef", "invitationDelivery", "onboardingState", "profile", "sponsorship", "warnings"]);`

4. `server/__tests__/api_w1_b_intake_command.test.ts:370-376` (AM-API-50), test "answers onboarding state only, and the common 404 for another integration's company". `AssertionError: expected { status: 200, body: { …(7) } } to deeply equal { status: 200, body: { …(5) } }`; the two added lines are `"membershipState": null` and `"sponsorship": null`.
   - Old: `body: { companyId: body.companyId, externalRef: body.externalRef, onboardingState: "invited", claimDeadlineAt: body.claimDeadlineAt, invitationDelivery: "owed", },`
   - New: `body: { companyId: body.companyId, externalRef: body.externalRef, onboardingState: "invited", claimDeadlineAt: body.claimDeadlineAt, invitationDelivery: "owed", sponsorship: null, membershipState: null, },`

5. `server/__tests__/api_w1_b_intake_routes.test.ts:78-81` (AM-API-50), test "creates a company, reads its status, resends, and replays a repeated request". `AssertionError: expected { companyId: 'co_…', …(6) } to deeply equal { companyId: 'co_…', …(4) }`; the two added lines are `"membershipState": null` and `"sponsorship": null`.
   - Old: `expect(status.body).toEqual({ companyId: created.body.companyId, externalRef: payload.externalRef, onboardingState: "invited", claimDeadlineAt: created.body.claimDeadlineAt, invitationDelivery: "owed", });`
   - New: the same object with `sponsorship: null, membershipState: null,` added.

6. `client/src/components/__tests__/api_w1_c_copy_static.test.ts`, two tests of "every stored word the pages show by name has a seeded record" (Group C's file; both need seeded records as well as the pin):
   - `:273`, test "every refusal the admin routes answer". `AssertionError: expected [ 'REASON_REQUIRED', …(23) ] to have a length of 17 but got 24`. Old: `expect(codes).toHaveLength(17);` New: `expect(codes).toHaveLength(24);`. The next line (`:274`) then needs a seeded `refusal.<code>` for each of the seven: `plan_price_rule`, `plan_consent_required`, `plan_not_draft`, `plan_not_active`, `sponsorship_not_revocable`, `obligation_state`, `reference_required`.
   - `:234-239`, test "every action the server writes to Activity". `AssertionError: expected [ 'admin.company.retry_send', …(31) ] to deeply equal [ 'admin.company.retry_send', …(22) ]`. This one was not on the list I gave the lead earlier; it is the same kind of pin (a count of stored words in Group C's copy test) and I report it here rather than touch it. Old: the list of 23 actions at `:235-238`. New: that list plus the nine the test's scan finds: `"admin.plan.activate", "admin.plan.draft", "admin.plan.retire", "admin.receivable.invoiced", "admin.receivable.paid", "admin.receivable.written_off", "admin.sponsorship.revoke"` (after `"admin.company.retry_send"`) and `"sponsorship.change", "sponsorship.end"` (at the end). Line `:239` then needs a seeded `state.action_<name>` for each.
   - The scan of that test does not see four more actions this group writes, because they are passed as the first argument of a local helper or are a constant: `sponsorship.cancel` (`sponsorshipStore.ts:400`), `sponsorship.hold` (`activation.ts:204`), `sponsorship.activate` (`activation.ts:237`) and `event_not_queued` (`eventSeam.ts:52`, no dot). They are stored in the Activity log all the same and need a seeded record each; Group C may want the scan to see them.

Wave 1 pins I had named as possible and that did not move: `api_w1_b_intake_command.test.ts:282` (an unknown plan code is still `PLAN_NOT_ENABLED`; passes), `api_w1_b_fold_reasons.test.ts` (12 pass), `api_w1_c_openapi.test.ts` (46 pass).

### Every Wave 1 file

| Wave 1 file | As committed | With the fixture line added (separate checkout) |
|---|---|---|
| `api_w1_a_activity.test.ts` | 5 passed (5) | |
| `api_w1_a_admin.test.ts` | 10 passed (10) | |
| `api_w1_a_batch.test.ts` | 9 passed (9) | |
| `api_w1_a_batch_seam.test.ts` | 4 passed (4) | |
| `api_w1_a_config.test.ts` | 4 passed (4) | |
| `api_w1_a_envelope.test.ts` | 9 passed (9) | |
| `api_w1_a_environment.test.ts` | 7 passed (7) | |
| `api_w1_a_operations.test.ts` | 1 failed, 13 passed (14) | 1 failed, 13 passed (14) (pins below) |
| `api_w1_a_signature.test.ts` | 6 passed (6) | |
| `api_w1_a_stores.test.ts` | 10 passed (10) | |
| `api_w1_a_transport.test.ts` | 15 passed (15) | |
| `api_w1_a_transport_mount.test.ts` | 7 passed (7) | |
| `api_w1_a_verifier.test.ts` | 6 passed (6) | |
| `api_w1_b_claim_invitation.test.ts` | 5 passed (5) | |
| `api_w1_b_company_admin_routes.test.ts` | 8 failed, 1 passed (9) | 9 passed (9) |
| `api_w1_b_decline.test.ts` | 14 failed (14) | 14 passed (14) |
| `api_w1_b_expiry_job.test.ts` | 8 failed (8) | 8 passed (8) |
| `api_w1_b_fold_activity.test.ts` | 7 failed (7) | 7 passed (7) |
| `api_w1_b_fold_admin_sends.test.ts` | 4 failed, 2 passed (6) | 6 passed (6) |
| `api_w1_b_fold_cofounder_expiry.test.ts` | 6 failed (6) | 6 passed (6) |
| `api_w1_b_fold_cofounder_role.test.ts` | 1 failed, 5 passed (6) | 6 passed (6) |
| `api_w1_b_fold_cofounders_shared.test.ts` | 4 failed, 2 passed (6) | 6 passed (6) |
| `api_w1_b_fold_copy.test.ts` | 4 passed (4) | |
| `api_w1_b_fold_reasons.test.ts` | 12 passed (12) | |
| `api_w1_b_fold_sender.test.ts` | 18 failed (18) | 18 passed (18) |
| `api_w1_b_fold_visibility_application.test.ts` | 5 failed, 6 passed (11) | 11 passed (11) |
| `api_w1_b_fold_visibility_promotion.test.ts` | 13 skipped (13) | 13 passed (13) |
| `api_w1_b_intake_authority.test.ts` | 8 failed (8) | 8 passed (8) |
| `api_w1_b_intake_command.test.ts` | 12 failed, 16 passed (28) | 2 failed, 26 passed (28) (pins below) |
| `api_w1_b_intake_routes.test.ts` | 1 failed, 4 passed (5) | 1 failed, 4 passed (5) (pins below) |
| `api_w1_b_invitation_sender.test.ts` | 8 failed, 2 passed (10) | 10 passed (10) |
| `api_w1_b_link_store.test.ts` | 7 failed (7) | 7 passed (7) |
| `api_w1_b_non_reach.test.ts` | 3 failed, 2 passed (5) | 5 passed (5) |
| `api_w1_b_profile_notice.test.ts` | 13 failed (13) | 13 passed (13) |
| `api_w1_b_redeem_intake.test.ts` | 10 failed, 4 passed (14) | 14 passed (14) |
| `api_w1_b_redeem_intake_existing_account.test.ts` | 5 failed (5) | 5 passed (5) |
| `api_w1_b_soft_delete_minimise.test.ts` | 5 failed (5) | 5 passed (5) |
| `api_w1_b_visibility.test.ts` | 16 skipped (16) | 16 passed (16) |
| `api_w1_c_admin_surfaces.test.ts` | 22 passed (22) | |
| `api_w1_c_openapi.test.ts` | 46 passed (46) | |
| `api_w1_c_partner_guide.test.ts` | 6 passed (6) | |
| `api_w1_c_copy_static.test.ts` | 2 failed, 18 passed (20) | 2 failed, 18 passed (20) (pins below) |
| `api_w1_c_profile_notice_dom.test.tsx` | 49 passed (49) | |
| `api_w1_b_decline_page_dom.test.tsx` | 18 passed (18) | |
| `api_w1_b_redeem_intake_dom.test.tsx` | 18 passed (18) | |
| `api_w1_c_redeem_labels_dom.test.tsx` | 28 passed (28) | |
| `api_w1_c_integration_tabs_dom.test.tsx` | 31 passed (31) | |
| `api_w1_c_partner_pages_dom.test.tsx` | 26 passed (26) | |
| `api_w1_c_reasons_and_guidance_dom.test.tsx` | 24 passed (24) | |
| `api_w1_c_keys_secret_panel_dom.test.tsx` | 10 passed (10) | |
| `api_w1_c_company_profile_notice_dom.test.tsx` | 8 passed (8) | |

## 7. Every edit to an existing file, old to new

The complete diff against `a574f5b9` is `mspv/evidence/api/w2a/wave1_file_edits.diff` (284 lines). Four lines of Wave 1 code were changed or replaced; everything else is an insertion.

Changed lines (old → new):

1. `reasonMessages.ts:34`, the sentence of `PLAN_NOT_ENABLED`. Old: "Plans are not enabled for this integration yet. Send the request without a plan code." New: "This plan code is not an active plan of this integration. Use a code from your plans list, or send the request without a plan code." Reason: AM-API-10 makes the code mean that a named plan is not an active plan of the integration. The partner guide still carries the old sentence at `mspv/packaging/docs/PARTNER_API_GUIDE.md:259` and `:434` (Group C's file).
2. `intakePayload.ts:203`. Old: `if (raw.planCode !== undefined) throw new IntakeRefusal("PLAN_NOT_ENABLED", { field: "planCode", externalRef });` New: a two-line comment saying that a plan code is now a value of the request and that the command answers 400 `PLAN_NOT_ENABLED` when it is not an active plan. Reason: AM-API-10; the refusal moved to `intakeCommand.requirePlan`, where the database can be read.
3. `intakeCommand.ts:296`. Old: `const claimDeadlineAt = new Date(nowDate.getTime() + integration.claimWindowDays * DAY_MS).toISOString();` New: `const claimWindowDays = plan?.claimWindowDays ?? integration.claimWindowDays;` then `const claimDeadlineAt = new Date(nowDate.getTime() + claimWindowDays * DAY_MS).toISOString();` Reason: addendum 4.5, the plan's own claim window when it has one.
4. `intakeCommand.ts:380`. Old: `safeDetail: { linkId: link.id, companyId, coFounders: coFounders.length, fields },` New: the same with `...(plan ? { planId: plan.id, sponsorship: sponsorship !== null } : {})` appended. A transfer without a plan writes exactly the Wave 1 detail.

Insertions:

- `shared/partnerIntakeGuidance.ts`: 63 lines appended after `partnerIntakeDate` (the three constants, the seeds list, the month phrases, four helpers).
- `reasonMessages.ts`: two lines after `:55` in the partner map (`SPONSORSHIP_NOT_PENDING`, `VERSION_CONFLICT`); seven lines after `:76` in the admin map (`PLAN_PRICE_RULE`, `PLAN_CONSENT_REQUIRED`, `PLAN_NOT_DRAFT`, `PLAN_NOT_ACTIVE`, `SPONSORSHIP_NOT_REVOCABLE`, `OBLIGATION_STATE`, `REFERENCE_REQUIRED`).
- `operations.ts`: two lines after `:42` inside `STORED_RESPONSE_FIELDS`: a comment and `"sponsorshipId", "planCode", "version", "sponsorship",`.
- `expiryJob.ts`: one import after `:44`; after `:84` (`input.also?.(handle, link);` in `endUnclaimedCompany`) a comment and the call `revokePendingSponsorshipForLink(handle, link, input.end === "expired" ? REVOKE_REASON_UNCLAIMED_EXPIRED : REVOKE_REASON_FOUNDER_DECLINED, input.now);`. It writes nothing when the link has no sponsorship that waits.
- `redeemIntake.ts`: the import after `:53`; `sponsorship?: IntakeSponsorshipView` on `IntakeRedeemView` after `:83`; in `readIntakeRedeemContext` the read `pendingSponsorshipView(handle, link.id, nowIso)` after `:139` and the spread `...(sponsorship ? { sponsorship } : {})` after `:154`; three optional fields on `IntakeConsentBody` after `:197`; `sponsorship?` on `PreparedIntakeClaim` after `:201`; in `prepareIntakeClaim` the block that calls `prepareSponsorshipConsent` after `:212` (400 `CONSENT_REQUIRED`, or 503 `PARTNER_API_UNAVAILABLE` when the sponsorship cannot be read at all) and `if (sponsorship) return { evidence, sponsorship };` after `:217`; in `applyIntakeClaim` the block that calls `activateSponsorshipOnClaim` after `:264`.
- `intakePayload.ts`: `planCode: z.string().min(1).max(64).optional()` in `intakeRequestSchema` after `:136`; `sponsorshipStateSchema` and `membershipStateSchema` after `:233`; `sponsorship` on `intakeCreatedResponseSchema` after `:246`; `sponsorship` and `membershipState` on `companyStatusResponseSchema` after `:257`.
- `intakeCommand.ts`: imports after `:62`; `sponsorship` on `IntakeCreatedBody` after `:95`; the helpers `requirePlan`, `createdSponsorship`, `membershipStateOf` after `:172`; `sponsorship: createdSponsorship(handle, link.id)` in the answer rebuilt from a link after `:185`; `const plan = requirePlan(...)` after `:267`; the plan block inside the create transaction after `:362`; `sponsorship,` on the 201 after `:390`; `requirePlan(...)` in the batch item check after `:497`; `body.sponsorship` and `body.membershipState` on the status answer after `:728`; `movePendingSponsorshipInvitation(...)` on resend after `:762`.

No JSX was touched. No test assertion of an existing test was edited.

## 8. Gates

Logs: `mspv/evidence/api/w2a/gates/`; exit codes in `GATES_EXIT.txt`; the comparison with the lead's Wave 1 fold logs in `COMPARISON.txt` (both sides normalised the same way: colour removed, timings and line numbers replaced). The gates ran at `a7a4e19d`; `ed237df7` after it changes two test files only, and tsc was run again on that state.

No gate has a finding that names a file of this group. Every non-zero exit below is the exit the same gate has on the lead's Wave 1 fold head, for the same findings.

| Gate | Exit | Result | Compared with the lead's fold log |
|---|---|---|---|
| tsc (`tsc.log`, `tsc_delta.txt`) | delta clean | `baseline=705 candidate=705 added=23 removed=23 added_in_changed_files=0`. The 23 and 23 are the same errors in unchanged client files whose message text is cut at a different place. | The first run found 21 errors, all in two of my test files; corrected in `ed237df7` and run again. |
| Silent-drop guard (`guard_floor.log`) | 1 | `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)`. Exit 1 comes from the historical baseline diff. | `diff_guard_floor_vs_base_a574f5b9.txt`: a run on a clean checkout of `a574f5b9` differs only by 24 added server route ids (11 admin routes and the notice route, two ids each; 1099 to 1123). |
| Insertion register (in `guard_floor.log`) | | 3 records, none caused by this group: `admin/Dashboard.tsx` (`stat-kpi-1`, AdminIntakeCounts) and `auth/Redeem.tsx` (`form-redeem`, `form-redeem-team-accept`), all Wave 1 Group C client insertions already in the lead's fold log. This group changed no client file (`git diff --name-only 32782dab HEAD -- client` is empty). | Same three. |
| `drop:restyle:wave` with the lead's capture (`drop_restyle_wave.log`) | 2 | Refused: "the capture is of a DIFFERENT TREE". The capture belongs to the main checkout. Wave 1 Group A met the same. | |
| The same on a capture of my own tree (`drop_restyle_wave_own_tree.log`) | 1 | 0 disappearances, 0 per-file decreases, 0 additions; 4 dead controls, all in `IfHeader.tsx`, older than this work; exit 1 from the historical baseline diff. A capture of the tree compared with itself proves little; it is here so the gate is not simply missing. The lead can run the gate as written from the main checkout. | |
| Reachability (`reachability.log`) | 1 | Same findings. | 218 lines each, no difference. |
| Prohibition fence | 1 | Same findings. | 25 lines each, no difference. |
| Internal-language fence | 1 | 63 violations in 28 files, none in a file of this group. | 138 lines each, no difference. |
| Date-only-render fence | 1 | 9 in 8 files, none in a file of this group. | 41 lines each, no difference. |
| Money-exponent fence | 1 | Same findings. | 20 lines each, no difference. |
| Tenant-scope fence | 1 | 311 violations, the same list. | Differences: the root path; server files scanned 1114 to 1124 (ten new production files); SELECTs on scoped tables 841 to 842 and those with a tenant predicate 70 to 71 (my one read of `companies`, `sponsorshipStore.ts:453`, carries `tenant_id`). |
| Schema-path parity | 1 | Same FAIL list; 571 divergences, 117 baselined. | Differences: covered by an installer 455 to 456 and one new installer line, `0206_wave155_comped_membership_grant.sql ← server/lib/partnerIntake/sponsorship/planStore.ts` (the store applies that migration through `applyHarnessMigrations` where the grant table is missing, as test databases are). |
| Sacred files (`sacred.log`) | 0 | `SACRED OK: 48/48`. | |
| Migration chain | 1 | `RESULT: FAIL` on the same older failures (a statement of 0040, a postcondition of 0000, one index warning); 279 files. This group added no migration. | Differences: two timestamps only. |

## 9. Decisions, assumptions and open points

Decisions taken with the lead (recorded by the lead as AM-API-47, AM-API-50 and AM-API-51 in the addendum on `api/lead`):

| Ref | Decision |
|---|---|
| AM-API-47 | PATCH is a signed write on the partner transport. The PATCH route is tested through the real transport. |
| AM-API-50 (my question D1, refused) | `POST /companies` and `GET /companies/{id}` always carry `sponsorship` (null when none) and `GET` always carries `membershipState` (null before the claim). Three Wave 1 pins move at integration. |
| AM-API-50 (D2) | The sponsorship block carries `version`: the position of the row among the link's sponsorship rows, so a tier change moves it from 1 to 2. |
| AM-API-50 (D3) | The pending sponsorship is revoked in the expiry and decline transactions (`unclaimed_expired`, `founder_declined`) through one exported function called once from `endUnclaimedCompany`. |
| AM-API-50 (D4, D5, D7) | A resend moves the pending row's invitation id with the reissued invitation. A draft plan stores the standing consent record and its hash and activation overwrites them with the approved record. Plan codes are 1 to 64 letters, digits, dots, hyphens or underscores and never 64 hexadecimal characters. A tier change accepts only a different active funded plan. |
| AM-API-51 (D6) | The claim carries `intakeConsent.sponsorshipShownEndsAt`; 400 `CONSENT_REQUIRED` when its UTC date differs from the end date computed at acceptance. |
| Wording | Every constant and sentence approved by the lead as written; export names `PARTNER_INTAKE_CONSENT_SPONSORSHIP`, `PARTNER_INTAKE_SPONSORSHIP_END_DATE`, `PARTNER_INTAKE_SPONSORSHIP_HELD`. |

Assumptions I made, each with the passage it rests on. The lead has not ruled on these one by one.

Plans (addendum 5.1, W2_INTERFACES section 4):

1. The price rule is checked when a plan is drafted and again when it is activated, both before the database constraint, so an admin reads the sentence of `PLAN_PRICE_RULE` and never a constraint name. A row that reaches the constraint anyway is answered with the same code; the mapping recognises the failed CHECK by a fragment of its expression (`sponsored_term_months`, `access_profile`, the currency expression), because that is how the database names it.
2. A plan with access `full` needs a term of 1 to 36 months. A `network` plan needs term 0, no amount, no currency and no zero reason (AM-API-12).
3. A draft needs some record of the consent key to exist (any state); activation needs the approved one. Without any record a draft answers `PLAN_CONSENT_REQUIRED`.
4. A draft may name the version it replaces only when that version has the same code and the same integration.
5. An activation that replaces a version writes two activity rows in the one transaction: `admin.plan.retire` for the old version (detail names the new one) and `admin.plan.activate` for the new one (detail names the old one). The brief says every write has an activity row; I read the replacement as two writes.
6. Activity rows never carry a plan code, a hash, the partner's or admin's free text, an amount or a reference. They carry ids, states and counts. Reasons are stored on the business row, with an email address replaced by `[redacted]` (Wave 1's rule for stored free text, AM-API-28 area).
7. `GET /plans` gives `consentVersion` null for a network plan (it has no consent), and does not check the integration's status again: the transport has already refused an inactive integration.

Transfer (addendum 4.1 and 4.5, AM-API-10, AM-API-12):

8. The terms snapshot holds, besides the fields the brief lists, the plan's version and the claim window in days that was actually used. The grant reason needs the version ("plan <code> v<n>"), and the claim window used is a term the partner agreed.
9. The plan's own claim window replaces the integration's for that transfer. A tier change keeps the link's deadline: the invitation is already out with that date.
10. The plan is read once before the transaction (the pre-check the brief asks for) and again inside it. A plan retired between the two refuses the whole transfer with 400 `PLAN_NOT_ENABLED` and writes nothing.
11. In a batch the plan is checked when the item runs, not when the batch is accepted. A refused item stores `error`, `message` and `externalRef`, without `field`, as Wave 1 stores every refused item.

The founder's claim (addendum 4.4, AM-API-13):

12. The sponsorship block on the claim page, and the third agreement, exist exactly while a pending sponsorship row exists for the link. A network plan and no plan ask for nothing more than Wave 1.
13. A version the page states that no approved record has is 400 `CONSENT_REQUIRED` (the agreement must be given on the current text). Wording that cannot be read at all does not stop the claim: the sponsorship is held as `configuration_unreadable`.
14. The grant is written by `grantCompedMembership`, which works on the process database handle. When the claim runs on another handle the grant is not written and the sponsorship is held as `configuration_unreadable`. In production the claim always runs on the process handle; this branch exists so that no grant can be written outside the claim's transaction.
15. A standing whose source is an admin grant counts as `existing_grant`. `another_sponsorship` can be reached only if the unique index of 0307 were absent; the check is kept as a second line.
16. With no queue handed in, the event is not written; one activity row `event_not_queued` with outcome `failed` says so, and the sponsorship still starts. This is the state before the lead's wiring call, not a production state.
17. `prepareIntakeClaim` answers 503 `PARTNER_API_UNAVAILABLE` only when the pending sponsorship itself cannot be read from the database (the same answer Wave 1 gives when its own reads fail). That is a failure of the platform, not of the partner.

PATCH (W2_INTERFACES section 3):

18. `version` counts the sponsorship rows of the link. `expectedVersion` must equal it, else 409 `VERSION_CONFLICT`. A sponsorship that is not waiting answers 409 `SPONSORSHIP_NOT_PENDING` before the version is compared.
19. A tier change to the plan the sponsorship already has, to a network plan, to a retired plan or to an unknown code is 400 `PLAN_NOT_ENABLED`. The sentence used for a network plan is `TIER_CHANGE_PLAN_SENTENCE` in `sponsorshipStore.ts`, covered by the lead's approval of the wording.
20. Bytes that are not JSON are refused by the transport (400 `VALIDATION_FAILED`) before the route runs; no operation is reserved.

Expiry sweep (addendum 4.5, brief item 5):

21. The threshold of `membership.ending` is the first value of the annual list of the platform's existing `membership.notice_days` setting. It is sent once per sponsorship (transition `ending:<days>` with the days in force at the time); a later change of the setting does not send a second one, because the sweep first looks for any `ending:` event of the sponsorship.
22. When the setting cannot be read, no ending notice is sent, the summary line says `notice_days=unavailable`, and terms that are over still end.
23. `membershipState` of `membership.ended` is read from the standing reader after the sponsorship row has moved to ended, inside the same transaction.
24. The standing reader decides whether a complimentary grant is live at the wall clock (`getLiveGrant` takes no instant). The sweep's `now` option therefore governs only the paid-subscription part of the standing. In production both are the same instant. The tests move the process clock to the sweep instant so the two agree.
25. A queue that throws leaves the sponsorship active, counts one failure in the summary, writes nothing, and the next tick takes it up again.

Admin and founder reads (W2_INTERFACES sections 4 and 6):

26. An unknown integration on an admin route is 404; a POST still writes one refused activity row with a null integration, as the Wave 1 admin routes do.
27. The sponsorship notice answers the latest sponsorship of the company in any state, 404 when the company never had one. The 401 of a visitor without a session is the existing guard's answer and carries no `no-store` header, the same as the Wave 1 profile notice.
28. `membershipState` on `GET /companies/{id}` is null until the founder has claimed and has agreed to share the status (Wave 1's status consent); then `active` when the standing reader gives access, `ended` when it does not and a paid period or a sponsored term lies behind the company, else `none`.

Open points for the lead:

A. `batchExecutor.ts:112` `responseFromLink` (a Wave 1 Group A file I did not edit) rebuilds the create answer of a batch child from its link row during crash recovery and in `reconcileHeldOperation`. That rebuilt answer has no `sponsorship` key, while the first answer has one (AM-API-50 says always present). Either one inserted line there, or the lead passes `responseFromLinkRow` at wiring. `sponsorshipProjection(handle, link.id)` gives the value.

B. Group B's `queueEvent` throws when an input breaks one of its rules. At activation my call is inside the claim transaction, so a throw rolls the founder's claim back. I read `delivery/eventQueue.ts` in Group B's worktree without changing it: the keys, the instant form (milliseconds, Z), the source parts and the states of my three inputs satisfy its rules. I did not run my code against the real queue, which is not on this branch. The lead has said the fold gets one integration test with `setSponsorshipEventQueue(queueEvent)`.

C. The partner guide still has the Wave 1 sentence of `PLAN_NOT_ENABLED` (`mspv/packaging/docs/PARTNER_API_GUIDE.md:259`, `:434`), Group C's file.

D. The client copy test counts the admin reason codes (17) and expects a seeded `refusal.<code>` for each; seven codes were added (section 6).

## 10. Not done, and why

1. Nothing is mounted. The routes, the scheduler and the event queue are handed to the lead as the calls of section 4, as the brief says.
2. The event queue is Group B's. `eventSeam.ts` takes whatever function the lead hands in. The tests use a recording function with the same call shape. My code was not run against the real `queueEvent`, which is not on this branch (open point B).
3. `openapi.ts` and `transport.ts` were not edited (the lead's instruction). The two partner codes `SPONSORSHIP_NOT_PENDING` and `VERSION_CONFLICT` are in `reasonMessages.ts`; Group C adds them to `PARTNER_API_REASON_CODES` with the `STATUS_OF` pin. `api_w1_c_openapi.test.ts` passes as it stands (46).
4. No client file, no copy seed record and no admin page. The seven new admin refusal codes and the new Activity actions have no seeded record yet; the client copy test says so (section 6). The founder page does not yet show the sponsorship block or send `agreedSponsorship` and `sponsorshipShownEndsAt`; the server already requires them when a funded sponsorship waits. Until the page sends them, a founder of a company with a funded plan is refused with `CONSENT_REQUIRED` (400), which is the correct refusal and writes nothing.
5. The partner guide was not edited (Group C's file); it still has the Wave 1 sentence of `PLAN_NOT_ENABLED` at `:259` and `:434`.
6. `batchExecutor.responseFromLink` was not edited (open point A).
7. The Wave 1 pins and the test fixture were not edited (section 6). The Wave 1 files that are red are red for those reasons only, shown by the separate checkout with the one-line fixture change.
8. `drop:restyle:wave` could not run as written from this worktree (section 8).
9. No migration. Everything is on the tables of 0307. The store creates nothing of its own; where a test database lacks the grant table of 0206, the store applies that migration file through the existing `applyHarnessMigrations`.
10. Nothing was run against capavate.com or any live data, and no credential was written or printed.

## 11. Commits on `api/w2a` after the merge of `a574f5b9`

The branch was moved forward to the lead's `a574f5b9` (PATCH as a signed write, AM-API-47) before any work; no merge commit. The lead's later `ff223cee` was not merged, on the lead's word that it touches nothing of this group.

| Commit | What |
|---|---|
| `a058bee8` | API hub Wave 2 Group A item 8: the three founder constants of the sponsored membership and their slot helpers |
| `316154ab` | API hub Wave 2 Group A item 7 (reason codes): ten reason codes of the sponsorship routes with their approved sentences |
| `88a45b90` | API hub Wave 2 Group A item 1: the sponsorship plan store (draft, activate with the price rule and the approved consent record, retire, supersede, admin list, partner projection) |
| `1848abcb` | API hub Wave 2 Group A item 2: the sponsorship store (pending row with terms snapshot and hash, state moves, partner change, admin list and revoke) and the calendar-month term clock |
| `a34606be` | API hub Wave 2 Group A item 4: the obligation store (record, invoiced, paid, write off, history, receivables by currency, CSV rows) |
| `32603b1a` | API hub Wave 2 Group A item 3: sponsorship activation in the claim transaction (consent, grant, obligation, held on conflict), the event seam, and the insert-only edits of redeemIntake.ts |
| `0484f30c` | API hub Wave 2 Group A item 5: the partner_sponsorship_expiry job (ended with membership.ended, membership.ending once at the platform notice threshold) |
| `de316c39` | API hub Wave 2 Group A item 6: partner routes (GET /plans, PATCH /companies/{id}/sponsorship), planCode on create and batch items, sponsorship and membershipState on the answers, the stored-response fields, the pending sponsorship ended with an unclaimed company |
| `58a3b6c5` | API hub Wave 2 Group A item 7: admin routes for plans, sponsorships and receivables, and the signed-in sponsorship notice read |
| `dc195055` | API W2 A: name a failed price CHECK of the plan table as PLAN_PRICE_RULE |
| `a7a4e19d` | API W2 A item 9: tests for plans, sponsorships, the expiry job, receivables and the admin routes |
| `ed237df7` | API W2 A item 9 follow-up: type errors in two test files, and an assertion that could not fail |

Code head: `ed237df7` (27 files changed against `a574f5b9`: 20 added, 7 edited; 6099 lines added, 4 removed). This report and the gate evidence are committed on top of it; that commit changes only files under `mspv/evidence/api/w2a/` and its hash is the final head named in the message to the lead.
