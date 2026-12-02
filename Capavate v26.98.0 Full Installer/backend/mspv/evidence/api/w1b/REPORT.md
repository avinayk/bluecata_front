# Partner Integration API hub, Wave 1, Group B (intake and founder): build report

Branch `api/w1b`, worktree `/home/user/workspace/build/api_w1b`, base `2f63a772` (`api/lead`).
Code head: `4dccb63e`. The commit that carries this report and the gate logs follows it and is named in the message to the lead.

This is the second issue of the report. After the first issue (code head `de2150a5`) the lead asked for three fixes; they are commits `e856090c`, `d89fb976` and `50514fe7`, and every section below describes the branch as it stands after them. Where the first issue said something that is no longer true, the new text says so (section 10, assumptions 5 and 7; section 11, item 3). One count in the first issue was wrong and is corrected in section 1.

Third issue. After the second issue (head `a198390f`, which the lead merged) the lead asked for one more fix: the notice route must drop a pending choice once the founder has made it. That is commit `4dccb63e`. It changes one route file and its test; the sections it touches say so (section 3, the company page notice; section 5; section 6; section 10, assumptions 19 and 24 to 26; section 11, items 3, 11 and 12). The lead's decisions on the open points of the second issue are recorded where the points are listed.

Everything below is measured in this worktree unless it says otherwise. Where a statement rests on a reading of the contract, it is listed in section 10.

---

## 1. What was built, item by item

| Item | Commit | Summary |
|---|---|---|
| Migration amendment AM-API-03 | `63ca8fae` | Two columns on the co-founder table of migration 0305 (both copies): `invitation_send_attempts`, `invitation_sent_at`. |
| 1 | `f384cbeb` | Claim invitations for intake companies (`claimInvitation.ts`). |
| 2 | `e6b51680` | Profile pre-population (`profilePrepopulate.ts`). |
| 3 | `e3a479d1` | Link, co-founder and consent rows (`linkStore.ts`). |
| 4 | `fb3fb53a` | Soft delete and minimisation (`softDeleteIntakeCompany.ts`, `minimise.ts`). |
| 5 | `bdbc899a` | The intake command (`intakeCommand.ts`, `intakePayload.ts`, `batchAdapter.ts`, `runtime.ts`, `intakeGuidance.ts`). |
| 6 | `a2d2b5d5` | The five partner routes (`api/intakeRoutes.ts`). |
| 7 | `1e868722` | Founder decline route and page (`api/declineRoutes.ts`, `PartnerInvitationDecline.tsx`). |
| 8 | `50eb8fe3` | Redeem page intake branch (`IntakeRedeemBlocks.tsx`, insert-only edits to `Redeem.tsx`). |
| 9 | `da3f9670` | Redeem flow intake branch (`redeemIntake.ts`, edits to `teamInviteRedeem.ts`). |
| 10 | `a08faf85` (code), `fec345cf` (tests) | `partner_intake` branch of the founder invite authority. |
| 11 | `aa7e8538` | Invitation sender (`invitationSender.ts`). |
| 12 | `8277d01b` | Expiry job (`expiryJob.ts`). |
| 13 | `224c7d88` | Company visibility and its five surfaces. |
| 14 | `a33a657c` | Admin list of intake companies and retry of failed sends. |
| 15 | `a02b2411` | Non-reach tests. |
| 16 | every item commit, plus `05e1b365` | Tests; the last commit adds the claim by a founder who already has an account. |
| Copy | `8c22e5f9` | Seeded wording (`shared/partnerIntakeGuidance.ts`). |
| AM-API-08 | `1f7ee33d` | Resend on an accepted, revoked or held company answers 409 `NOT_RESENDABLE`. |
| Fence fix | `de2150a5` | Tenant predicate on the two new company reads (found by the tenant scope fence, see section 6). |
| Lead fix 1 | `e856090c` | The admin list of companies writes no activity row. A retry writes exactly one row, also when it is refused or fails. |
| Lead fix 2 | `d89fb976` | Edited wording reaches the decline page and the claim page of a founder with no account, carried by the token-bound answers those pages already fetch. No new route. |
| Lead fix 3 | `50514fe7` | The facts of the company page notice: `GET /api/companies/:id/partner-intake-notice` (`profileNoticeRoutes.ts`). |
| Lead fix 4 | `4dccb63e` | The notice drops a form choice once the founder has made it on the profile form, so the list empties by itself. |

48 files differ from the base: 40 new, 6 existing files edited, and the two copies of migration 0305 (11,355 insertions, 16 deleted lines, all 16 listed in section 8). Measured with `git diff 2f63a772..HEAD` outside `mspv/`. The first issue of this report said "41 new, 5 existing files edited" for its 46 files; the right split then was 38 new and 6 edited, and section 2 already listed the six.

---

## 2. File by file

### New server files (`server/lib/partnerIntake/`)

- `claimInvitation.ts` (item 1). `createClaimInvitation(handle, { companyId, invitedEmail, invitedName, invitedByUserId, role, expiresAt })` returns `{ invitationId, token }`. The token is 32 random bytes in hex; only its sha256 is stored, in the same `founder_team_invitations` columns and with the same `pending` status as the browser flow. Also `readClaimInvitation`, `revokeClaimInvitation`, `reissueClaimInvitation` (new token, old one stops working), `listPendingClaimInvitationIds`, `ensureClaimInvitationSchema`.
- `profilePrepopulate.ts` (item 2). `prepopulateIntakeProfile` writes the supplied fields only: the company columns, the client-shaped profile in `profilestore_company_profile`, and the overview settings. It reports each field it could not apply and why. No `company_profile_extended` row is written. `companyNameFitsProfileForm` is the name check used before anything is created.
- `linkStore.ts` (item 3). Link rows (insert, reads scoped to the integration, read by external reference, read by company, guarded transitions to accepted, expired and declined, resend count, send state, counts by state), co-founder rows (insert held, release to invited, expire, decline, send state), consent rows (insert with the sha256 of the text shown and the guidance record it points to), and the counting reads behind the per-founder cap, the declined-founder refusal and the invitations-per-day limit.
- `softDeleteIntakeCompany.ts` (item 4). The three database effects of the founder company rollback on the caller's handle. It throws on failure and returns a post-commit function that evicts the in-memory maps and removes nominations; the caller runs it after commit.
- `minimise.ts` (item 4). The table of addendum 4.6, store by store, with tombstone values (`NOT_RETAINED_NAME`, `notRetainedEmail`). Safe to run twice.
- `intakePayload.ts` (item 5, extra file). The payload schema (unknown fields, financial fields, co-founder bounds), the refusal class `IntakeRefusal`, the status and sentence of every reason code, and the response schemas used by `routeSchemas`.
- `intakeGuidance.ts` (item 5, extra file). Renders the two letters from the guidance key with the seeded wording as fallback, and produces the consent evidence (sha256 of the text shown and the guidance record id) under AM-API-04. Since fix 2 also `servedIntakeWording(seeds)` and `servedIntakeWordingOrNull(seeds)`: for each key the approved record with its version, else the seeded wording with version null (section 3, "Wording carried by token-bound answers").
- `runtime.ts` (item 5, extra file). `setPartnerIntakeRuntime(deps)`, `getPartnerIntakeRuntime()`, `hasPartnerIntakeRuntime()`: where the redeem branch, the decline route and the two jobs find the wired dependencies. Until it is set every reader answers 503 `PARTNER_API_UNAVAILABLE`.
- `batchAdapter.ts` (item 5, extra file). The one place that names Group A's batch executor: `setBatchExecutor({ runInline, runBatch })`, `hasBatchExecutor`, `runBatchInline`, `kickBatchWorker`. The assumed signatures are stated in its header and in section 10.
- `intakeCommand.ts` (item 5). `createIntakeCommand(deps, { kick?, now? })` returns `runIntakeItem`, `runItem` (the batch item function for Group A's executor), `executeSingle`, `executeBatch`, `readBatchStatus`, `readCompanyStatus`, `executeResend`.
- `api/intakeRoutes.ts` (item 6). `registerIntakeRoutes(router, deps, { command?, kick?, handle? })` and `routeSchemas`. No terminal 404 and no error handler, as instructed.
- `invitationSender.ts` (item 11). `PARTNER_INTAKE_MAIL_JOB`, `partnerIntakeMailJob()`, `runInvitationSender(options)`, `kickInvitationSender()`, `letterHtml`, `PARTNER_INVITATION_DECLINE_PATH`. Two immediate transactions around the awaited send (AM-API-02).
- `redeemIntake.ts` (item 9, extra file). `openIntakeRedeem`, `prepareIntakeClaim`, `applyIntakeClaim`, `afterIntakeClaim`, `IntakeRedeemRefusal`, `readIntakeRedeemContext`, `looksLikeIntakeInvitation`.
- `expiryJob.ts` (item 12). `PARTNER_INTAKE_EXPIRY_JOB`, `partnerIntakeExpiryJob(now?)`, `runExpirySweep({ handle?, deps?, now? })`, `endUnclaimedCompany` (shared with the decline route).
- `companyVisibility.ts` (item 13). `hiddenCompanyIdSet(handle)` (throws `VisibilityUnavailable`), `classify`, `assertVisibleTo`, `withoutHiddenCompanies`, `visibilityFlag`, `hiddenCompanyIdSetOrNull`, `CompanyNotVisible`.
- `profileVisibilityGate.ts` (item 13). `registerProfileVisibilityGate(app)` and the handler `profileVisibilityGate`.
- `api/declineRoutes.ts` (item 7). `PARTNER_INVITATION_DECLINE_API_PATH`, `registerDeclineRoutes(app, { handle?, now? })`.
- `admin/companyAdminRoutes.ts` (item 14). `PARTNER_INTEGRATION_COMPANIES_ADMIN_PATH`, `registerCompanyAdminRoutes(app, { handle?, now? })`.
- `profileNoticeRoutes.ts` (fix 3, extra file). `PARTNER_INTAKE_NOTICE_PATH`, `registerPartnerIntakeNoticeRoute(app, { handle? })`, the type `PartnerIntakeNotice`. It reads through one new reader in `linkStore.ts`, `readClaimedLinkForMember(handle, companyId, userId)`, which joins the link to the company and to the caller's membership with the tenant predicate on both. Since fix 4 it also calls the existing reader `getCompanyProfileSnapshot` of `server/profileStore.ts` to see which choices the founder has made; that file is called, not edited.

### New shared and client files

- `shared/partnerIntakeGuidance.ts`. The eleven seeded guidance records, the two label maps and the list and date helpers. Every sentence is quoted in section 9. Since fix 2 also the shape of wording carried by an answer (`PartnerIntakeWording`, `PartnerIntakeWordingMap`) and its reader `partnerIntakeServedWording(map, key)`; no sentence was added or changed.
- `client/src/components/partnerIntake/IntakeRedeemBlocks.tsx` (item 8, extra file). `IntakeConsentBlock`, `IntakeInvitationEnded`, `declinePageHref`, `PARTNER_INVITATION_DECLINE_PAGE`, and since fix 2 `intakeWordingOnScreen` and `intakeEndedTitle`.
- `client/src/pages/auth/PartnerInvitationDecline.tsx` (item 7). The decline confirmation page (default export).

Neither client file contains a hard-coded sentence. Every rendered word comes, in this order, from the wording the token-bound answer carried, from the guidance read, or from the seeded records.

### Existing files edited

- `server/lib/founderInviteAuthority.ts` (item 10): 54 lines added, none removed or changed.
- `server/lib/teamInviteRedeem.ts` (item 9): additions plus three changed lines.
- `server/pulseStream.ts`, `server/collectiveInterestStore.ts`, `server/collectiveRoutes.ts` (item 13): additions plus ten changed lines.
- `client/src/pages/auth/Redeem.tsx` (item 8, fix 2): 94 lines added, three non-JSX lines changed, no JSX of the base removed or reordered. Fix 2 changed only lines this group had itself inserted.
- `migrations/0305_mspv_api_w1_partner_integration.sql` and `server/db/migrations/0305_mspv_api_w1_partner_integration.sql`: two columns added to the co-founder table (AM-API-03).

No sacred file was edited (`companyProfileStore.ts`, `profileStore.ts` are called only). Nothing was mounted in `server/index.ts`, `applyRouteGuards.ts`, `routes.ts` or `App.tsx`.

### Test files

Fifteen server test files, two client DOM test files and one fixture (`server/__tests__/helpers/apiW1BFixture.ts`). They are listed with their results in section 5.

---

## 3. Tables, routes, scopes, events and guidance keys

### Tables

No new table. Two columns added to `partner_intake_cofounder` in migration 0305:

- `invitation_send_attempts INTEGER NOT NULL DEFAULT 0 CHECK (invitation_send_attempts >= 0)`
- `invitation_sent_at TEXT CHECK (invitation_sent_at IS NULL OR invitation_sent_at GLOB '????-??-??T??:??:??.???Z')`

Tables this group writes: `partner_integration_company`, `partner_intake_cofounder`, `partner_integration_founder_consent`, `partner_integration_activity`, `partner_integration_operation` (through Group A's operations interface only), `founder_team_invitations`, `founder_team_members`, `companies`, `tenants`, `company_members`, `company_settings_overview`, `profilestore_company_profile`, `user_prefs`, `audit_log`.

### Partner routes (under `/api/v1/partner-integrations`)

| Route | Scope | Signed |
|---|---|---|
| `POST /companies` | `companies:write` | yes |
| `POST /company-batches` | `companies:write` | yes |
| `GET /company-batches/{id}` | `companies:read` | no |
| `GET /companies/{id}` | `companies:read` | no |
| `POST /companies/{id}/resend-invitation` | `invitations:resend` | yes |

### Browser and admin routes

| Route | Guard | Notes |
|---|---|---|
| `GET /api/partner-invitation/decline?token=` | token-bound, public | Answers the partner name, the state and the wording of the page (below). Never declines. |
| `POST /api/partner-invitation/decline` | token-bound, public | Body `{ token, shownVersion? }`. One immediate transaction. The answer carries the wording too. |
| `GET /api/admin/partner-integrations/:integrationId/companies?state=` | admin | `{ items, total }`. A read: writes no activity row (fix 1). |
| `POST /api/admin/partner-integrations/:integrationId/companies/:linkId/retry-send` | admin | Body `{ reason }`, 3 to 500 characters, refused when it contains an email address. Writes exactly one activity row whatever the outcome (below). |
| `GET /api/companies/:id/partner-intake-notice` | signed in, live member of the company | The facts of the company page notice (below). A read: writes nothing. `Cache-Control: no-store`. |
| `GET /api/companies/:id/profile` (pre-gate only) | existing | The gate runs ahead of the existing, unedited route. |
| `/api/auth/redeem` preview and claim (existing) | existing | Intake branch added; other invitations unchanged. The `intake` object of the preview carries the wording of the consent block (below). |

Client page route for the lead to mount: `/auth/partner-invitation/decline`.

### The company page notice (fix 3)

`GET /api/companies/:id/partner-intake-notice`, where `:id` is the company id. Signed in (the existing `requireAuth`), no token, no query, no body.

| Status | Body | When |
|---|---|---|
| 200 | `{ "ok": true, "partnerName": "Northbank Accelerator", "setUpAt": "2026-11-14T15:02:11.482Z", "pendingChoices": ["company.sector", "company.foundedYear"] }` (example values) | The company was set up by a partner, its founder has taken it over, and the caller is a live member of it. |
| 401 | `{ "ok": false, "error": "UNAUTHORIZED", "message": ... }` (the existing guard's answer) | Not signed in. |
| 404 | `{ "ok": false, "error": "NOT_FOUND" }` | A company no partner set up, a company its founder has not taken over yet, a company the caller is not a live member of, and an unknown id. One body for all four. |
| 503 | `{ "ok": false, "error": "PARTNER_API_UNAVAILABLE" }` | The facts cannot be read: the link, the partner's name, or (when a choice was recorded) the saved profile form. Nothing is guessed. |

- `partnerName` is the display name of the integration's partner.
- `setUpAt` is the instant the partner's request created the company (`transfer_at` of the link), in ISO form with milliseconds and `Z`. `partnerIntakeDate(setUpAt)` gives the `{date}` of the notice.
- `pendingChoices` holds request field names, in the fixed order `company.sector`, `company.employees`, `company.foundedYear`, `company.description`, and is `[]` when no choice is left. An empty list is still a 200. It is the input of `partnerIntakeFormChoices`, which gives the `{list}` of the notice.
- What is in `pendingChoices`: the facts the partner sent that the profile form asks as a different question (industry from a list, a head-count range, a date of incorporation, problem and solution statements). Intake keeps the partner's value on the company row, cannot write it into the form, and reports it as not applied with reason `form_choice_remaining` (addendum 4.3, line 162). A fact the partner did not send is not listed. So a partner that sent a sector gets `["company.sector"]`, and a partner that sent none of the four gets `[]`.
- Since fix 4 a choice leaves the list once the founder has made it. The route reads the company's saved profile form and leaves out:

  | Field name | Left out once this field of the saved form is set |
  |---|---|
  | `company.sector` | `contact.industry` |
  | `company.employees` | `contact.numberOfEmployees` |
  | `company.foundedYear` | `contact.dateOfIncorporation` |
  | `company.description` | `contact.problemStatement` or `contact.solutionStatement` (either one) |

  These are the names the profile form stores (`CompanyContactInfo` in `client/src/lib/profile/types.ts`, lines 55 to 80). "Set" means a text value that is not empty and not only spaces; `null` and `""` are not set. A choice the founder takes back (the field cleared again) returns to the list. When every recorded choice is made the answer is `pendingChoices: []`, Group C renders nothing, and the notice goes away by itself.
- The saved form is read through `getCompanyProfileSnapshot(companyId)`, the reader `server/routes.ts:98` imports. A saved form that is missing, cannot be read, is not valid JSON or has no `contact` object answers 503: no choice is guessed made or unmade. The form is not read at all when no choice was recorded at set-up, because there is nothing to drop.
- Every answer carries `Cache-Control: no-store`. The route writes nothing to the database: no activity row, no audit row, no profile row. The existing profile reader keeps the form it read in the process's memory, as it does for every other caller.
- The answer carries no person's name or address, no integration id, no link id and no external reference.

Limits of this route are in section 10 (assumptions 18 to 20 and 24 to 26).

### Wording carried by token-bound answers (fix 2)

A founder on the decline page or on the claim page with no account is not signed in and cannot read `/api/guidance`. The answers those pages already fetch therefore carry the wording they show, read on the server from the guidance store. No route was added.

The shape, for each key: `"wording": { "<key>": { "title": string, "body": string, "version": number | null } }`. `version` is the version of the approved record for the key; it is `null` when there is no approved record with a body, and then `title` and `body` are the seeded constant. A blank title on an approved record falls back to the seeded title. Slots such as `{partner}` are not filled on the server; the page fills them.

| Answer | Keys carried |
|---|---|
| Decline `GET` and `POST`: 200 (invited or declined), 409 `ALREADY_CLAIMED`, 410 `INVITATION_ENDED`, 400 `VALIDATION_FAILED` on `shownVersion` | `partner_intake.decline.confirm`, `.decline.done`, `.decline.failed`, `.decline.not_open`, `partner_intake.claim.ended` |
| Redeem preview of an intake invitation, inside `intake` | `partner_intake.consent.shared`, `.consent.linkage_status`, `.consent.required`, `partner_intake.decline.confirm` |
| Redeem 410 `INVITATION_ENDED` (preview and claim) | `partner_intake.claim.ended`, when the guidance store can be read |

- The page shows the carried text and sends its version back: `shownVersion` on the decline, `intakeConsent.shownVersion` on the claim. The consent row then records the hash of the text that was shown and the record and version it came from.
- If the wording changed while the page was open, the server refuses the stale version (400 `VALIDATION_FAILED` on decline, 400 `CONSENT_REQUIRED` on claim). The decline refusal carries the new wording; on the claim the page fetches the preview again. Either way the founder sees the current text and the next press states the current version.
- When the guidance store cannot be read, the decline answers 503 and writes nothing, and the redeem preview of an intake invitation answers 503 `PARTNER_API_UNAVAILABLE`: no consent is asked on text the server could not read. A 410 on redeem stays a 410 and simply carries no wording.
- Answers that are not bound to a known token carry no wording: the decline 404 `INVITATION_NOT_FOUND` and every 503. On those the page shows the seeded wording. This is the one place edited wording still does not reach (section 10, assumption 21).
- A page that received wording makes no `/api/guidance` request for those keys.

### Activity actions (`partner_integration_activity`)

`company.create`, `company_batch.reserve`, `invitation.resend`, `invitation.send`, `company.claim`, `cofounder.claim`, `company.expire`, `company.decline`, `admin.company.retry_send`.

The action `admin.companies.list` of the first issue is gone: reads write no row (lead rule 17, fix 1). This holds for every GET of this group: the admin list, the decline lookup, the notice, the two partner status reads.

`admin.company.retry_send` writes exactly one row per call:

| Answer | Outcome on the row | Target and detail |
|---|---|---|
| 200 | `allowed` | The company; its external reference, the reason the administrator typed and what was queued again (`founderSend`, `coFounderSends`). Written in the same immediate transaction as the retry. |
| 409 `NOTHING_TO_RETRY` | `refused` | The company; its external reference and the reason typed. Written in the same immediate transaction. |
| 404 `NOT_FOUND` | `refused` | The integration, not a company; empty detail. The integration id on the row is null when the integration itself is unknown. The row never names a company or reference of another integration. |
| 400 `VALIDATION_FAILED` | `refused` | The company; detail holds only its external reference. The rejected reason is not stored, because it is refused for being too short, too long or for carrying an email address. |
| 503 `PARTNER_API_UNAVAILABLE` | `failed` | The company and its external reference when the failure came after the company was read, otherwise the integration; nothing else. |

The rows for 404, 400 and 503 are written after the answer is decided and never change it: if such a row cannot be written, the answer is the same and the failure is logged without any person's data. A 503 raised before the intake runtime is set (wiring step 1 of section 4 not yet done) writes no row, because the activity writer is part of that runtime.

Audit event: `company.created` with origin `partner_intake` and `createdByIntegrationId`. No founder name or email is written to any audit row, activity row, log line or stored response. This is checked in the intake command, sender, redeem, decline, expiry and admin route tests.

### Scheduler jobs (exported for the lead to register)

`PARTNER_INTAKE_MAIL_JOB` with `partnerIntakeMailJob`, and `PARTNER_INTAKE_EXPIRY_JOB` with `partnerIntakeExpiryJob`.

### Guidance keys

`partner_intake.email.claim_invitation`, `partner_intake.email.cofounder_invitation`, `partner_intake.consent.shared`, `partner_intake.consent.linkage_status`, `partner_intake.consent.required`, `partner_intake.decline.confirm`, `partner_intake.decline.done`, `partner_intake.decline.failed`, `partner_intake.decline.not_open`, `partner_intake.claim.ended`, `partner_intake.profile.notice`.

Five of these are beyond the list in addendum 4.7 and need to be in Group C's seed: `.consent.shared`, `.consent.required`, `.decline.done`, `.decline.failed` and `.decline.not_open`. The lead has accepted all five, with the copy of section 9.

### Refusal codes

Partner API, all from W1_INTERFACES section 2 plus AM-API-08: `UNKNOWN_FIELD`, `UNSUPPORTED_FIELD`, `VALIDATION_FAILED`, `PLAN_NOT_ENABLED`, `TOO_MANY_COFOUNDERS`, `INVITATION_DECLINED`, `FOUNDER_INVITATION_CAP`, `INVITATIONS_PER_DAY`, `DUPLICATE_IN_BATCH`, `DUPLICATE_FOUNDER_IN_BATCH`, `EXTERNAL_REF_EXISTS`, `NOT_FOUND`, `RESEND_LIMIT`, `NOT_RESENDABLE` (409), `EXPIRED`, `OPERATION_IN_PROGRESS`, `OPERATION_RETIRED`, `INTEGRATION_INACTIVE`, `UNAUTHORIZED`, `SCOPE_MISSING`, `IDEMPOTENCY_KEY_REQUIRED`, `PARTNER_API_UNAVAILABLE`, `PARTNER_API_MAIL_MODE`, `PARTNER_API_CONFIG_MISSING`.

Browser and admin paths use codes that are not in section 2 (it lists the machine API only). They are stable and tested, and the lead has accepted them: `INVITATION_ENDED` (410), `CONSENT_REQUIRED` (400), `INVITATION_NOT_FOUND` (404), `ALREADY_CLAIMED` (409), `NOTHING_TO_RETRY` (409), `VISIBILITY_UNAVAILABLE` (503), and the existing `ADMIN_REQUIRED`, `SIGN_IN_REQUIRED_TO_ACCEPT` and `SESSION_IDENTITY_MISMATCH`.

---

## 4. What the lead must call, and where

1. `server/lib/partnerIntake/wire.ts` (lead file), once at start, with the `IntakeDeps` object it builds:
   - `setPartnerIntakeRuntime(deps)` from `./runtime`
   - `setBatchExecutor({ runInline, runBatch })` from `./batchAdapter`, passing Group A's two functions
2. Partner router, in this order: `createPartnerApiRouter(auth)`, then `registerIntakeRoutes(router, deps, { kick: kickInvitationSender })`, then `registerOpenApiRoute(router)`, then `finishPartnerApiRouter(router)`.
3. If Group A's batch job needs the item function outside a request: `createIntakeCommand(deps, { kick: kickInvitationSender }).runItem`. It has the shape `runItem(handle, childRow, payload)` of AM-API-07.
4. `registerMspvScheduler({ job: PARTNER_INTAKE_MAIL_JOB, run: partnerIntakeMailJob, defaultIntervalMinutes: 1 })`
5. `registerMspvScheduler({ job: PARTNER_INTAKE_EXPIRY_JOB, run: partnerIntakeExpiryJob, defaultIntervalMinutes: 60 })`
6. `registerDeclineRoutes(app)` after the JSON body parser, plus a public guard exemption for `/api/partner-invitation/decline` (GET and POST; the route is bound to the token).
7. `registerCompanyAdminRoutes(app)` alongside the other admin routers.
8. `registerProfileVisibilityGate(app)` immediately ahead of `registerProfileRoutes(app)` at `server/routes.ts:1441`.
9. `client/src/App.tsx`: `<Route path="/auth/partner-invitation/decline" component={PartnerInvitationDecline} />` with the import of `@/pages/auth/PartnerInvitationDecline`. Until this is mounted the reachability gate reports that page as unreachable (section 6).
10. Nothing to do for the redeem branch: `registerTeamInviteRedeemRoutes` is already mounted at `server/routes.ts:2722`.
11. Migration 0305 changed (two columns), so the chain pin and any hash the lead keeps for 0305 must be moved at integration.
12. `registerPartnerIntakeNoticeRoute(app)` from `server/lib/partnerIntake/profileNoticeRoutes`, anywhere after the session middleware, for example next to `registerProfileVisibilityGate(app)`. It applies `requireAuth` itself, needs no public exemption, and its path `/api/companies/:id/partner-intake-notice` shadows no existing route. It reads the partner name through the runtime of step 1, so until `setPartnerIntakeRuntime` has run an intake company answers 503 and every other company still answers 404.

---

## 5. Tests

Each file was run on its own through `mspv/tools/slot.sh` with one thread and `SMTP_MODE=dry_run`. The log is `gates/tests_w1b_own.txt`. All 17 files were run again at code head `50514fe7`, after the three fixes; the table shows that run, except the row of `api_w1_b_profile_notice`, which is its run at `4dccb63e` (fix 4). No other test file imports the route file fix 4 changed, so the other 16 were not run again after it.

| Test file | Result |
|---|---|
| `client/src/pages/auth/__tests__/api_w1_b_decline_page_dom.test.tsx` | 18 of 18 passed |
| `client/src/pages/auth/__tests__/api_w1_b_redeem_intake_dom.test.tsx` | 15 of 15 passed |
| `server/__tests__/api_w1_b_claim_invitation.test.ts` | 5 of 5 passed |
| `server/__tests__/api_w1_b_company_admin_routes.test.ts` | 9 of 9 passed |
| `server/__tests__/api_w1_b_decline.test.ts` | 13 of 13 passed |
| `server/__tests__/api_w1_b_expiry_job.test.ts` | 8 of 8 passed |
| `server/__tests__/api_w1_b_intake_authority.test.ts` | 8 of 8 passed |
| `server/__tests__/api_w1_b_intake_command.test.ts` | 28 of 28 passed |
| `server/__tests__/api_w1_b_intake_routes.test.ts` | 5 of 5 passed |
| `server/__tests__/api_w1_b_invitation_sender.test.ts` | 10 of 10 passed |
| `server/__tests__/api_w1_b_link_store.test.ts` | 7 of 7 passed |
| `server/__tests__/api_w1_b_non_reach.test.ts` | 5 of 5 passed |
| `server/__tests__/api_w1_b_profile_notice.test.ts` | 11 of 11 passed |
| `server/__tests__/api_w1_b_redeem_intake.test.ts` | 14 of 14 passed |
| `server/__tests__/api_w1_b_redeem_intake_existing_account.test.ts` | 5 of 5 passed |
| `server/__tests__/api_w1_b_soft_delete_minimise.test.ts` | 5 of 5 passed |
| `server/__tests__/api_w1_b_visibility.test.ts` | 16 of 16 passed |

17 files, 182 tests, all passing (the first issue: 16 files, 158 tests; the second: 17 files, 178 tests). The changes in count:

- `api_w1_b_company_admin_routes` went from 10 to 9. Fix 1 replaced the two tests that asserted an activity row on every list read (and a 503 when that row could not be written) with one test that the list writes no row, and widened the retry tests to assert one row for each of 200, 409, 404, 400 and 503. These were this group's own tests, written in this wave; no test that existed at the base was edited.
- `api_w1_b_decline` 10 to 13, `api_w1_b_redeem_intake` 13 to 14, `api_w1_b_decline_page_dom` 12 to 18 and `api_w1_b_redeem_intake_dom` 11 to 15: fix 2. They prove that the answers carry the approved wording with its version, that the pages show it and send that version back, that a stale version is refused and the new text is shown, that unreadable guidance answers 503 and writes nothing, that the unknown-token 404 carries no wording, and that no `/api/guidance` request is made when wording was carried.
- `api_w1_b_profile_notice`, new, 7: fix 3. The 200 body and its header, the fixed order of `pendingChoices`, the one 404 body for a company no partner set up, an unclaimed intake company, a person who is not a member and an unknown id, the 401, the 503, and that the route writes no activity row and names no person.

- `api_w1_b_profile_notice` 7 to 11: fix 4. Four tests were added and none of the seven was changed in what it asserts. The new ones: each choice leaves the list once the founder saves it through the profile form's own save (`PATCH /api/companies/:id/profile`, the unedited handler), a save of another field changes nothing, spaces alone do not count, the answer is the same after the in-memory copy is dropped, the fully answered form gives 200 with `[]` and writes nothing, and a choice taken back returns; the problem statement alone answers the description; a saved form that cannot be read, is not valid JSON, has no `contact` object or is gone answers 503 and the answer returns once it reads again; and the form is not read when no choice was recorded. Both new behaviours were checked against a deliberately broken copy of the route (a choice never dropped; an unreadable form treated as empty): the two tests that should fail did, and the route was put back.

The logs `gates/tests_after_fence_fix_*.log` are from the first issue (after `de2150a5`) and are kept as they were.

Existing tests:

**Redeem, authority and client auth tests (47 existing files, `gates/existing_47_files.txt`).** Each was run on its own with the same runner; results in `gates/tests_existing_redeem_authority.txt`.

- 23 files pass: `slide13b_a1_strong_authority` (22), `preflight_slide13b_a1_f1_authority_postfix` (11), `slide13b_a1_f1_authority_adversarial_REPAIRED` (2), `slide13b_a1_invitations` (17), `preflight_slide13b_a1_invitation_recovery_review` (17), `preflight_slide13b_a0_auth_independent_sol` (7), `preflight_slide13b_existing_account_redeem_bypass` (7), `w214_redeem_consent_and_notice` (16), `waveA_invite_issuers` (69), `waveB1_add_portfolio_company` (3), `rl2781_existing_holder` (21), `slide13b_api_logging_adversarial` (5), `slide13b_api_request_log` (7), `notification_persona_2026_09_19_source_fence` (20), `v2346_landing_investor_cta` (3), `v2413_L009_bridge` (5), `v24_group_a_auth` (7), and the client files `slide13b_a0_team_redeem_dom` (28), `s4a_redeem_legal_links` (5), `waveA_redeem_mismatch` (4), `waveA_redirect_continuation` (20), `w246_forgot_expiry_copy` (3), `w274a_auth_tagline_no_verified_claim` (4).
- 24 files fail. All 24 were run again with the eight edited existing files put back to their base content (`2f63a772`) and then restored: every one fails at base with the same count and the same failing test names (`gates/tests_existing_24_red_at_base.txt`; compared name by name, 24 of 24 the same). The 24: `preflight_slide13b_bc_late_identity_review` (1 failed), `slide13b_a0_team_identity_http` (5), `s4a_preview_http` (8), `sprint15EdgeCases` (1), `v2347_partner_approval_email` (1), `v23_9_fixes` (5), `v24_1_fixes` (1), `v25_49_3_partner_persona` (1), `v25_53_round_mgmt_fixes` (17), `wave44_approval_invoice_and_email_verdicts` (3), `wave47_invoice_on_approval_and_email_observability` (5), `wave49_c1_outbox_token_persistence` (3), `waveC3_invite_preview_and_round_name` (1), the client file `w279_partner_invite_password_guidance_dom` (2, both source pins on `server/partnerRoutes.ts`, which this branch does not change), three files whose setup step runs past its 10 second limit when the file is run alone (`preflight_slide13b_invite_identity_contract_GH`, `v25_48_3_qj1_team_invite_redeem`, `v24_2_password_persistence`), and seven files that fail to load (`v2664_financial_integrity_http`, `v2664_founder_qa_scope_http`, `v2665_carry_canonical_http`, `v2665_founder_amount_review_http`, `v2665_founder_close_strict_http`, `v2665_founder_qa_durability_http`, `waveA_two_process_http`).
- The three files that only run out of setup time were run again on this branch with the runner's hook limit raised to 60 seconds on the command line (no test file edited): 7 of 7, 3 of 3 and 4 of 4 pass (`gates/tests_existing_3_with_longer_hook_timeout.txt`). So the two redeem files among them do exercise the edited redeem flow and pass.
- The seven files that fail to load ran no test at either commit, so they say nothing about this branch either way.
- These runs set `SMTP_MODE=dry_run`, which this group's tests need. Some of the failures in the mail and approval files may come from that setting; they are the same at base under the same setting.
- An earlier run of the same files in one process, before the commits, gave the same list of failing names with and without this group's edits (`gates/combined_run_fail_names_w1b.txt`, `gates/combined_run_fail_names_base.txt`, identical files).

**Surface tests (50 existing files that touch pulse, Collective and profile reads, `gates/surface_50_files.txt`).** Run before the commits: 33 passed and 17 failed. The per-file log of the 33 was not kept. The 17 were then run one at a time with and without the three visibility edits; the failing test names are identical (`gates/surface_17_failing_names_base.txt`, `gates/surface_17_failing_names_w1b.txt`, identical files). The 17: `collectiveStoresMigration`, `harmonyE2E`, `notificationMatrix`, `patch5_collective_hardening`, `slide13c_s5_partner_recipients`, `unauthRouteHardening`, `v16_collective_feature_flag`, `v16_collective_ownership`, `v25_45_4_regression`, `v25_C009_admin_collective_bridge`, `v26_group_b_server`, `w139_application_fee_seed_correction`, `w213_publish_disclosure_http`, `w285_collective_push_disclosure_http`, `wave34_money_exponent_sweep_sinks`, `waveSEC_collective_gating`, `wave_c3_c4_collective`.

Both existing-test runs above were made before the fence fix `de2150a5`. That commit changes two new files (`profileVisibilityGate.ts`, `admin/companyAdminRoutes.ts`) that no existing file imports, so it cannot change an existing test.

**After the three fixes.** Fix 2 changed code that existing tests reach: `redeemIntake.ts` (imported by `teamInviteRedeem.ts`) and `Redeem.tsx`. The same 47 files were therefore run again at code head `50514fe7`, each on its own with the same runner (`gates/tests_existing_redeem_authority_after_fixes.txt`), and compared with the first run:

- The list of failing test names is identical, name for name.
- The pass and fail counts per file are identical for 46 of the 47 files. The one difference is `preflight_slide13b_invite_identity_contract_GH`: 7 of 7 passed this time, where the first run skipped all 7 because its setup ran out of time. It is one of the three files already shown to pass with a longer setup limit, so this is timing, not a change in behaviour. This run therefore reads 24 files passing and 23 failing; the 23 are among the 24 that fail identically at the base.
- The 50 surface files were not run again. They were chosen because they exercise the visibility edits, and the fixes changed none of those files (`companyVisibility.ts`, `profileVisibilityGate.ts`, `pulseStream.ts`, `collectiveInterestStore.ts`, `collectiveRoutes.ts`). This is a reasoned omission, not a measurement.

No existing test assertion was edited. The full server and client suites were not run; only the files named here.

Adversarial cases required by item 16 and where each is proven:

| Case | Test file |
|---|---|
| Failure injected in the last intake write leaves no company, tenant, membership, invitation, link, co-founder or cached founder company, before and after a simulated restart | `api_w1_b_intake_command` |
| Profile read-back before and after restart with every applied field and no `company_profile_extended` row | `api_w1_b_intake_command` |
| Invitation `expires_at` equals `claim_deadline_at` after create and after each resend | `api_w1_b_intake_command` |
| Resend limit, `EXPIRED`, and `NOT_RESENDABLE` by state | `api_w1_b_intake_command` |
| Declined founder refused by the keyed hash of the email; per-founder cap | `api_w1_b_intake_command`, `api_w1_b_decline` |
| Claim after the deadline refused before account creation | `api_w1_b_redeem_intake`, `api_w1_b_redeem_intake_existing_account` |
| Concurrent claim and expiry: one wins, the other writes nothing | `api_w1_b_redeem_intake`, `api_w1_b_expiry_job` |
| Decline through GET does nothing | `api_w1_b_decline` |
| Co-founders released only after the owner claims; expired with the company | `api_w1_b_redeem_intake`, `api_w1_b_expiry_job` |
| Sender: restart between commit and send, rate-limit retry with a working token, no double send, no send after ineligibility | `api_w1_b_invitation_sender` |
| Expiry minimisation verified store by store | `api_w1_b_soft_delete_minimise`, `api_w1_b_expiry_job` |
| Visibility fail-closed on every surface, with the intake table read failure injected | `api_w1_b_visibility` |
| Non-intake redeem unchanged | `api_w1_b_redeem_intake`, `api_w1_b_redeem_intake_dom`, the existing redeem tests |
| Old authority branch byte for byte | `api_w1_b_intake_authority`: removing the one added import line, the first 68 lines of `founderInviteAuthority.ts` hash to sha256 `2152eb0001e2a479d95f79d47ba2350637c440750f1971ae140af85733958329`, the hash of the same lines at the base |
| Non-reach of addendum 2.1 | `api_w1_b_non_reach` |
| Admin list writes no activity row and answers while the activity store cannot be written; a retry writes exactly one row for each of 200, 409, 404, 400 and 503, and a row for another integration's company never names it (fix 1) | `api_w1_b_company_admin_routes` |
| Approved wording and its version reach the two signed-out pages; the consent row records that text and version; a stale version is refused and the new text shown; unreadable guidance writes nothing; an unknown token is given no wording (fix 2) | `api_w1_b_decline`, `api_w1_b_redeem_intake`, `api_w1_b_decline_page_dom`, `api_w1_b_redeem_intake_dom` |
| Notice facts only for a live member of a claimed intake company; one 404 body for the four other cases; a person whose membership ended gets the 404; no write, no person's data in the answer (fix 3) | `api_w1_b_profile_notice` |
| A choice made on the profile form leaves the notice; an unreadable or malformed saved form answers 503 and nothing is guessed (fix 4) | `api_w1_b_profile_notice` |

---

## 6. Gates

Logs are in `mspv/evidence/api/w1b/gates/`. Every gate in the table except the restyle wave gate was run again at code head `50514fe7`, after the three fixes, and the logs were replaced with that run. Each result is the same as in the first issue except where the table says otherwise. After fix 4 (`4dccb63e`, one server route file and its test) these were run again: TypeScript, the silent-drop guard with the wave floor, the tenant scope fence, the internal-language fence, the prohibition fence and the sacred check. All six gave the same result as at `50514fe7`; apart from the TypeScript noise pairs noted in the table, their output is identical line for line, so only the TypeScript logs were replaced. The other gates read client files, migrations or schema paths, none of which fix 4 touched, and were not run again. Base logs are the lead's, under `mspv/evidence/wave6/lead/gates_final/base_*.log`. Those base logs were taken on an earlier tree than `2f63a772`, so line numbers and file counts differ in files this group did not touch; the comparison below is on the findings.

| Gate | Result here | Compared with base |
|---|---|---|
| TypeScript delta (`tsc.log`, `tsc_delta.txt`) | `baseline=705 candidate=705 added=22 removed=22 added_in_changed_files=0 added_in_unchanged_files=22` (run at `4dccb63e`) | Clean. No error in any file this group touched (48 files in `changed_files.txt`). The 22 added and 22 removed are the same errors in unchanged files with differently shortened messages; the tool marks all 22 as noise. The number of such pairs moves from run to run (17 in the first issue, 20 in the second, 22 now); the extra ones are in `server/__tests__/v12_crmStore_persistence.test.ts` and `server/__tests__/waveW10_en1_cashflow_ledger.test.ts`, which this group did not touch. |
| Silent-drop guard (`guard.log`) | exit 1; `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)` | The wave floor is green. The exit code comes from the stored-baseline section, which is red at base. Insertion register in section 7, the same two lines as in the first issue. The only change since the first issue is the new server route `GET <PARTNER_INTAKE_NOTICE_PATH>` in the informational list of routes added since the baseline. |
| Restyle wave (`restyle_wave.log`) | exit 2, did not run | See below. |
| Reachability (`reachability.log`) | exit 1, 100 findings | Base 99. One new finding, expected: `client/src/pages/auth/PartnerInvitationDecline.tsx` is not reachable until the lead mounts its route in `App.tsx` (lead-owned). Every other finding is at base. |
| Prohibition fence | exit 1 | Identical to base. |
| Internal-language fence | exit 1, 63 findings in 28 files | Same 63 findings as base; only line numbers moved, in files this group did not touch. None in a file of this group. |
| Date-only render fence | exit 1, 9 findings in 8 files | Same findings as base; only a line number moved, in an untouched file. |
| Money-exponent fence | exit 1 | Same findings as base; only line numbers moved, in an untouched file. |
| Tenant scope fence (`tenant_scope_fence.log`) | exit 1, 311 new violations | Base 311. The first run printed 313: two reads in this group's files. Both were fixed in `de2150a5` and the gate was run again. The key set now differs from base only by two keys in `server/lib/partnerFeeAdminRoutes.ts`, which this group did not touch. The stale-baseline list is identical. Run again after fix 3, which adds a read of `companies` and `company_members`: still 311, the same list, nothing in a file of this group (the new reader carries the tenant predicate on both tables). |
| Schema path parity | exit 1 | The failing section is identical to base. One added line in the list of migrations covered by an installer: `0305_mspv_api_w1_partner_integration.sql ← server/lib/partnerIntake/schema.ts` (the lead's file). |
| Sacred (`sacred.log`) | exit 0 | Green. |
| Migration chain (`migration_chain.log`) | exit 1, `RESULT: FAIL` | Same output as base apart from timestamps and `files=277` (base 276): statement failure in 0040 (pinned), postcondition failure in 0000 (pinned), one index warning. Nothing is printed about 0305. The lead moves the pin for 0305 at integration. |

### The restyle wave gate could not run as specified

`npm run drop:restyle:wave -- mspv/evidence/api/floor/restyle_wave_pre_2763bf6a.json` refuses in a builder worktree:

```
restyle-wave-floor: FAILED — the capture is of a DIFFERENT TREE.
    capture root    : /home/user/workspace/build/capavate
    tree under test : /home/user/workspace/build/api_w1b
```

The floor file records the lead's worktree as its root and the tool refuses any other root. The floor file was not edited. Substitute evidence, which is not the gate itself:

- `gates/restyle_compare_direct.log`: the detector's own comparison against the same floor file (`detect.mjs --root <this worktree> --compare <floor>`), which is the first half of what the wrapper runs. Result: `2 disappearance(s) (0 bare, 2 paired), 0 per-file count decrease(s), 43 addition(s), 0 suppression(s), 4 dead control(s)`. No file lost a styled element. The two paired changes are both in `Redeem.tsx` and are the footprint of insertion: the element count of `AuthShell` rose from 5 to 6 (the ended page), and the source text of one expression that wraps the sign-up form changed because the consent block was inserted inside it. The comparison still exits 1 because of the four dead controls, which the detector reports from the current tree; they are in `IfHeader.tsx` (three) and `AdminPartnerBillingOps.tsx` (one), untouched by this group and present at base.
- `gates/restyle_verify.log`: `npm run drop:restyle` (the second half). 131 bare disappearances, 12 per-file count decreases, 4 dead controls: the same three lists as `base_drop_restyle.log`, line for line.

The lead may want to run the wave gate once on the integrated tree in the lead worktree.

---

## 7. Insertion register lines caused

From `gates/guard.log`, both in `client/src/pages/auth/Redeem.tsx`:

```
INSERTED  panels  client/src/pages/auth/Redeem.tsx  |  form  |  data-testid=form-redeem  |  div|div|div|label|div|{expr}|Button  ->  div|div|div|{expr}|label|div|{expr}|Button
INSERTED  panels  client/src/pages/auth/Redeem.tsx  |  form  |  data-testid=form-redeem-team-accept  |  label|div|Button  ->  {expr}|label|div|Button
```

Both are the consent block, rendered only when the preview carries `intake`.

---

## 8. Every changed line in an existing file, old → new

All other changes to existing files are pure additions.

`client/src/pages/auth/Redeem.tsx` (three lines, none of them JSX):

- `{ status: res.status, error: body.error, kind: body.kind }` → `{ status: res.status, error: body.error, kind: body.kind, partnerDisplayName: (body as { partnerDisplayName?: string }).partnerDisplayName, wording: (body as { wording?: unknown }).wording }` (the `wording` property was added by fix 2; both added properties are undefined for an invitation that is not an intake invitation)
- `{ token, password, agreedToTerms: agreed }` → `{ token, password, agreedToTerms: agreed, ...intakeConsentFields() }`
- `{ token, agreedToTerms: true }` → `{ token, agreedToTerms: true, ...intakeConsentFields() }`

`intakeConsentFields()` returns `{}` for every invitation that is not an intake invitation, so the request body is unchanged for them.

`server/lib/teamInviteRedeem.ts` (three lines):

- `as { token?: string; password?: string; agreedToTerms?: boolean }` → `as { token?: string; password?: string; agreedToTerms?: boolean; intakeConsent?: IntakeConsentBody }`
- `claimed = db.transaction(() => {` → `const claimTx = db.transaction(() => {`
- `})();` → `});` followed by `claimed = intake ? claimTx.immediate() : claimTx();`

For an invitation that is not an intake invitation `intake` is null, so the transaction runs exactly as before.

`server/collectiveInterestStore.ts` (two lines):

- `return out;` → `return withoutHiddenCompanies(() => rawDb(), out);` in `getListedCompanyIds`
- `return out;` → `return withoutHiddenCompanies(() => rawDb(), out);` in `getListedCompanyIdsForChapters`

`server/collectiveRoutes.ts` (six lines):

- `res.json({ companies: result, total: result.length });` → `res.json({ companies: result, total: result.length, ...visibilityFlag(listedIds) });` (twice)
- `return res.json({ companies: [], total: 0 });` → `return res.json({ companies: [], total: 0, ...visibilityFlag(listedIds) });`
- `return res.json({ companies: fallback, total: fallback.length });` → `return res.json({ companies: fallback, total: fallback.length, ...visibilityFlag(listedIds) });`
- `if (kind === "company") return !!aggId && accessible.has(aggId);` → `if (kind === "company") return !!aggId && accessibleVisible.has(aggId);`
- `return !!aggId && accessible.has(aggId);` → `return !!aggId && accessibleVisible.has(aggId);`

`server/pulseStream.ts` (two lines):

- `const events = derivePulseEvents(viewerUserId, { since });` → `const report: { visibilityUnavailable?: boolean } = {};` and `const events = derivePulseEvents(viewerUserId, { since }, report);`
- `return res.json({ ok: true, events, serverTime: now });` → the same object with `...(report.visibilityUnavailable ? { visibilityUnavailable: true } : {})`

`visibilityFlag` adds nothing when visibility was read, so these responses are unchanged in the normal case. The additive key `visibilityUnavailable: true` appears only when the intake table could not be read.

Copy changes to existing wording: none. All new wording is in section 9.

---

## 9. Copy, quoted in full

Source: `shared/partnerIntakeGuidance.ts`. Words in braces are filled from stored facts.

**`partner_intake.email.claim_invitation`** (constant `PARTNER_INTAKE_EMAIL_CLAIM_INVITATION`)

- Subject: "{partner} has set up {company} on Capavate"
- "{partner} has set up a Capavate account for {company} and named you as its founder."
- "What {partner} shared with Capavate: your name, your email address and these company details: {sharedFacts}. This was shared under agreement version {agreementVersion} between {partner} and Capavate."
- "To take over the account, open this link and choose your own Capavate password. The login is yours alone and {partner} never sees your password." followed by {claimLink} on its own line
- "This invitation is open until {deadlineDate}. After that date the link stops working, and you can ask {partner} to send it again."
- "If you do not want this account, open this link and confirm. Declining creates no account and removes your details." followed by {declineLink} on its own line

**`partner_intake.email.cofounder_invitation`** (`PARTNER_INTAKE_EMAIL_COFOUNDER_INVITATION`)

- Subject: "{founder} has invited you to {company} on Capavate"
- "{founder} has taken over the Capavate account for {company} and invited you to join as a co-founder. {partner} gave Capavate your name and email address when it set up the company."
- "To join, open this link and choose your own Capavate password. The login is yours alone." followed by {claimLink} on its own line
- "This invitation is open until {deadlineDate}. After that date the link stops working, and you can ask {founder} to invite you again."

**`partner_intake.consent.shared`** (`PARTNER_INTAKE_CONSENT_SHARED`)

- Title: "What {partner} shared with Capavate"
- "{partner} gave Capavate your name, your email address and these company details: {sharedFacts}. This was shared under agreement version {agreementVersion}, signed on {agreementDate}."

**`partner_intake.consent.linkage_status`** (`PARTNER_INTAKE_CONSENT_LINKAGE_STATUS`)

- Title: "What {partner} can see"
- "I agree that {partner} can see that {company} is on Capavate and whether its membership is active. {partner} cannot see anything about rounds, the cap table, investors or documents."

**`partner_intake.consent.required`** (`PARTNER_INTAKE_CONSENT_REQUIRED`)

- Title: "Your agreement is needed"
- "This account cannot be taken over without your agreement above. Tick the box to continue, or decline the invitation if you do not want the account."

**`partner_intake.decline.confirm`** (`PARTNER_INTAKE_DECLINE_CONFIRM`)

- Button: "I do not want this account"
- "Declining creates no account and removes your details from Capavate. {partner} can see that you declined. If you change your mind later, you can still create your own Capavate account."

**`partner_intake.decline.done`** (`PARTNER_INTAKE_DECLINE_DONE`)

- Title: "The invitation is declined"
- "No account was created and your details have been removed. You can close this page."

**`partner_intake.decline.failed`** (`PARTNER_INTAKE_DECLINE_FAILED`)

- Title: "Your decision was not recorded"
- "Capavate could not record your decision just now, so nothing has changed. Try again in a few minutes."

**`partner_intake.decline.not_open`** (`PARTNER_INTAKE_DECLINE_NOT_OPEN`, new, not yet reviewed)

- Title: "This link does not open an invitation"
- "There is no open invitation behind this link, so there is nothing to decline. If you received a newer email from Capavate, use the link in that one. If you have already taken over the account, sign in to manage it."

**`partner_intake.claim.ended`** (`PARTNER_INTAKE_CLAIM_ENDED`)

- Title: "This invitation has ended"
- "This invitation from {partner} has ended, so the link no longer opens an account. Ask {partner} to send it again."

**`partner_intake.profile.notice`** (`PARTNER_INTAKE_PROFILE_NOTICE`)

- Title: "Set up by {partner}"
- "{partner} set up this company on Capavate on {date}. Review the details below and change anything that is not right. These form choices are still to make: {list}."

**Labels a founder reads inside {sharedFacts}** (`PARTNER_INTAKE_FIELD_LABELS`): "company name", "legal name", "sector", "stage", "headquarters", "headquarters country", "headquarters region", "headquarters city", "country of incorporation", "website", "tagline", "description", "logo", "year founded", "number of employees", "your job title", "your email address as the company contact".

**Labels inside {list}** (`PARTNER_INTAKE_FORM_CHOICE_LABELS`): "industry", "number of employees", "date of incorporation", "problem and solution statements".

Lists read "a", "a and b", "a, b and c". Dates read like "14 January 2027" (UTC).

**Sentences a partner's developer reads** (`server/lib/partnerIntake/intakePayload.ts`, `api/intakeRoutes.ts`, `intakeCommand.ts`):

- `UNKNOWN_FIELD`: "This field is not part of the request. Remove it and send the request again."
- `UNSUPPORTED_FIELD`: "This field cannot be sent through this API. Rounds, the cap table, valuation, amounts raised, investors, documents and team details are entered by the founder."
- `VALIDATION_FAILED`: "This field is missing or not valid. Correct it and send the request again."
- `VALIDATION_FAILED` (body): "The request body is not valid JSON. Correct it and send the request again."
- `VALIDATION_FAILED` (batch size): "This batch has more items than one batch may carry. Split it and send the parts separately."
- `PLAN_NOT_ENABLED`: "Plans are not available yet. Remove planCode and send the request again."
- `TOO_MANY_COFOUNDERS`: "A company can be sent with at most five co-founders. Remove the extra entries and send the request again."
- `INVITATION_DECLINED`: "This founder declined an earlier invitation from this integration, so no new invitation is sent."
- `FOUNDER_INVITATION_CAP`: "This founder already has the largest allowed number of open invitations from this integration. Wait until one is accepted or ends."
- `INVITATIONS_PER_DAY`: "This integration has reached its invitations for the last 24 hours. Send this company again later."
- `DUPLICATE_IN_BATCH`: "An earlier item in this batch has the same externalRef. Only the first is processed."
- `DUPLICATE_FOUNDER_IN_BATCH`: "An earlier item in this batch names the same founder email address. Only the first is processed."
- `EXTERNAL_REF_EXISTS`: "A company with this externalRef already exists for this integration. It was not created again."
- `NOT_FOUND`: "Nothing with this id exists for this integration."
- `RESEND_LIMIT`: "This invitation has already been sent again three times. It cannot be sent again."
- `NOT_RESENDABLE`: "This company has already been claimed" / "This transfer was revoked" / "This transfer is held for review" (by state, the wording given in AM-API-08)
- `EXPIRED`: "This invitation is no longer open. Send the company again as a new transfer."
- `OPERATION_IN_PROGRESS`: "A request with this Idempotency-Key is still being processed. Try again shortly."
- `OPERATION_RETIRED`: "The answer stored for this Idempotency-Key is no longer kept. Use a new key for a new request."
- `INTEGRATION_INACTIVE`: "This integration is not active."
- `UNAUTHORIZED`: "This request is not authorised."
- `SCOPE_MISSING`: "This key does not have the permission this request needs."
- `IDEMPOTENCY_KEY_REQUIRED`: "Send an Idempotency-Key header of 1 to 200 characters with this request."
- `PARTNER_API_UNAVAILABLE`: "The request could not be completed right now. Try again later."
- `PARTNER_API_MAIL_MODE`: "Invitations cannot be sent from this environment right now, so nothing was created. Try again later."
- `PARTNER_API_CONFIG_MISSING`: "The service is not fully configured, so nothing was created. Try again later."

---

## 10. Assumptions, each with the line it rests on

1. The membership role written for the claiming founder is `founder`, the value the browser flow writes, not the word `owner` used in the contract (addendum 4.4, line 164). Accepted by the lead.
2. Batch executor signatures: `runInline(parentId, runItem, maxItems)`, `runBatch(parentId, runItem)`, `runItem(handle, childRow, payload)` returning `{ status, body, companyId? }` or throwing (W1_INTERFACES section 1; AM-API-07). Stated once, in the header of `batchAdapter.ts`. Group A's `batchExecutor.ts` is not on this branch, so it is injected, not imported.
3. Sender: two immediate transactions around the awaited send (AM-API-02; addendum 4.8, line 222). A double send is possible only if the process stops between the mail call returning and the handoff being recorded.
4. Consent evidence: the approved guidance record first, else the newest draft; 503 and nothing written when there is none; the stored hash is the sha256 of the text shown (AM-API-04; addendum 4.4).
5. Superseded by fix 2. `/api/guidance` still requires sign-in (`server/guidanceRoutes.ts:134`), but the decline page and the claim page of a founder with no account now receive the approved wording and its version in the token-bound answers they already fetch, and send that version back (section 3). They send `shownVersion: null` only when no approved record exists for the key, and then the text shown is the seeded constant.
6. An unknown `shownVersion` on the claim answers 400 `CONSENT_REQUIRED` (the page then shows the current text and asks again). On decline it answers 400 `VALIDATION_FAILED` on field `shownVersion`.
7. Superseded by fix 1. The admin list writes no activity row and no longer depends on the activity store (lead rule 17: a GET writes none, every state-changing call writes one, a refused one with outcome `refused`).
8. The admin retry reason is stored in the safe detail of the activity row and is refused when it contains an email address, so no founder address can enter the activity table that way.
9. The agreement date in the consent block is read directly from `intake_partner.agreement_signed_at`. When no date is recorded the claim answers 503 and nothing is written.
10. A token that has been replaced answers the existing 404 on redeem and 404 `INVITATION_NOT_FOUND` on decline. An accepted company answers 409 `ALREADY_CLAIMED` on decline; expired, revoked and held answer 410 `INVITATION_ENDED`.
11. The decline GET returns the partner name and the state only, never a founder or company detail.
12. Collective lists leave hidden companies out for administrators too; the Collective detail and the profile gate let an administrator read. The profile gate answers 503 to an administrator as well when the intake table cannot be read (addendum 6.1, line 244; 6.2, line 250).
13. Responses gain the additive key `visibilityUnavailable: true` only when visibility could not be read (item 13 of the brief: "set the unavailable flag on the response where the response shape allows").
14. Stored refusal bodies may carry `externalRef` (the partner's own reference, not founder data), within Group A's stored response allowlist.
15. `invitations_per_day` and the per-founder cap are checked per item before reservation, as the lead confirmed.
16. The sender's immediate kick is skipped under the test runner; the scheduled job covers it.
17. The redeem page keeps its existing heading and "Team role" row for an intake founder, because JSX is insert-only.
18. Notice route, who may read (lead message for fix 3: "signed-in, owner-scoped"; addendum 4.7, line 210). "Owner-scoped" is implemented as any live member of the company: an active, not deleted `company_members` row in the company's own tenant. A co-founder who has joined therefore gets the notice too, and an administrator who is not a member gets 404. The reason is assumption 1: the claiming founder's membership role is `founder`, the same value the browser flow writes for every founder, so the role column does not single out the person who took the company over. Narrowing to one role or to the claiming account is a one-predicate change in `readClaimedLinkForMember` if the lead wants it. Accepted by the lead as built.
19. Notice route, `pendingChoices` (addendum 4.7, line 210: "the form choices still to make"; addendum 4.3, line 162, reason `form_choice_remaining`). The list starts from the facts the partner sent that the form asks as a choice, as recorded when the partner set the company up; it is not a list of every empty field of the form. The second issue went on to say that the route does not read the profile form, so a choice already made stayed listed. That part is superseded by fix 4: the route now reads the saved form and drops each choice the founder has made (section 3).
20. Notice route, before the claim. A company whose founder has not yet taken it over answers the same 404 as a company no partner set up, so nothing about an unclaimed intake company can be learned from this route.
21. Wording on answers that are not bound to a token (lead message for fix 2: "the token-bound responses those pages already fetch"). An unknown or replaced token (decline 404) and a failed read (503) carry no wording, and the page shows the seeded sentence. Carrying wording there would make it readable without any token, which is the public guidance read the lead ruled out.
22. The stored consent hash covers the body sentence that was shown, with its slots filled, as before fix 2. The title is not part of the hash.
23. Retry rows for 404, 400 and 503 are written outside the retry transaction and never change the answer (lead rule 17 asks for the row, not for the row to gate the refusal). A refusal is still answered if the activity store cannot be written at that moment; the failure is logged.
24. Notice route, a missing saved form (lead message for fix 4: "snapshot unreadable → 503, nothing guessed"). `getCompanyProfileSnapshot` answers `null` both when the company has no saved form and when the read fails (`server/profileStore.ts:88-99` catches the error and returns `null`), so the route cannot tell the two apart. It treats `null` as unreadable and answers 503. This is safe for intake companies because intake always writes the saved form in the same transaction that creates the company (`profilePrepopulate.ts`, the insert into `profilestore_company_profile`), so a live intake company without one is a fault, not a normal state. The cost: if such a row were ever lost, that company's notice would answer 503 until the founder next saves the form, which writes the row again.
25. Notice route, no recorded choice. When the partner sent none of the four facts the route answers `[]` without reading the saved form, so an unreadable form does not turn a notice that has nothing to list into a 503.
26. Notice route, what counts as made. A field counts as set when it holds text that is not empty and not only spaces. The route does not check that the stored value is still one of the form's options; the form's own save validates that before it stores anything.

---

## 11. Not done, and why

1. **Restyle wave gate**: could not run in this worktree (section 6). Substitute evidence supplied.
2. **Route mounting and the client route**: lead-owned files. Until mounted, the decline page is unreachable and the partner routes, the two jobs, the decline route, the admin routes and the profile gate are not live.
3. **Profile notice**: the seed `partner_intake.profile.notice` and, since fix 3, the route that supplies its facts exist (section 3). No component of this group renders it; Group C renders it on the company page. Dismissal is not stored by this group: the route has no notion of a dismissed notice. Since fix 4 the notice does not depend on dismissal to go away: it stops once every listed choice is made.
4. **Lapsed co-founder invitations after the claim**: the expiry job ends unclaimed companies and their co-founders. A co-founder invitation that lapses after the founder has claimed is not swept by it.
5. **A company that keeps failing in the expiry job** stays at the head of the batch and is tried again on each tick; there is no skip-ahead.
6. **Tenant row after expiry**: the tenant row of an expired company remains (soft delete leaves it, as the existing rollback does).
7. **Cached profile contact**: blanked after commit, not inside the transaction, because the cache is in memory.
8. **Two-process race on claim**: may leave an account with no company (addendum 4.4 permits this).
9. **Mail log**: the mail call writes no database mail log; the activity row `invitation.send` is the record.
10. **Group A's real modules**: not on this branch. Every test that needs them uses `IntakeDeps` doubles, so the join with Group A's operations store, verifier and executor is untested until integration.
11. **Rows for refused founder calls**: a decline that is refused (409, 410, 400) and a claim that is refused (410, 400 `CONSENT_REQUIRED`, 503) write no activity row. Only the decline and the claim that go through write one (`company.decline`, `company.claim`, `cofounder.claim`). Fix 1 named the admin routes, and that is what was changed. If the lead's rule 17 is meant to cover these two founder calls as well, it is a contained change in `api/declineRoutes.ts` and `redeemIntake.ts`; this group has not made it without being asked. Decided by the lead after the second issue: no change. The activity table is the audit trail of the partner integration, not a log of browser calls; a refused founder call writes no row.
12. **Notice with no pending choice**: `partnerIntakeFormChoices([])` gives an empty string, so the seeded notice body would end "These form choices are still to make: ." The route answers `pendingChoices: []` truthfully; leaving the last sentence out in that case is for the component that renders the notice (Group C), or the lead may prefer the seed split into two records. Decided by the lead: Group C renders nothing at all on an empty list. Since fix 4 the list also empties as the founder makes the choices, so this is how the notice ends.

---

## 12. Evidence index

`mspv/evidence/api/w1b/gates/`: `tsc.log`, `tsc_delta.txt`, `changed_files.txt`, `guard.log`, `restyle_wave.log`, `restyle_compare_direct.log`, `restyle_verify.log`, `reachability.log`, `prohibition_fence.log`, `internal_language_fence.log`, `date_only_render_fence.log`, `money_exponent_fence.log`, `tenant_scope_fence.log`, `schema_path_parity.log`, `sacred.log`, `migration_chain.log`, `SUMMARY.txt` (exit codes of the first run; the run after the fixes gave the same codes), `tests_w1b_own.txt` (the run at `50514fe7`), `tests_after_fence_fix_company_admin.log`, `tests_after_fence_fix_visibility.log`, `tests_existing_redeem_authority.txt`, `tests_existing_redeem_authority_after_fixes.txt`, `tests_existing_24_red_at_base.txt`, `tests_existing_3_with_longer_hook_timeout.txt`, `combined_run_fail_names_w1b.txt`, `combined_run_fail_names_base.txt`, `existing_47_files.txt`, `surface_50_files.txt`, `surface_17_failing_names_base.txt`, `surface_17_failing_names_w1b.txt`.
