# Pre-flight review A: fact-check against the code

Document reviewed: `api_hub/preflight/PARTNER_API_HUB_PREFLIGHT.md` (769 lines)
Source checked: `/home/user/workspace/build/capavate`, branch `managed-spv`, HEAD `4e08b3c26f7e0a59c73435f2fa2c05f430c686bb` (v26.86.0), highest migration on disk `0304`
Reviewer lens: code and data truth. Every cited file and line range was opened with `nl -ba` / `sed -n`; nothing was accepted on the strength of the citation alone.
Date: 12 November 2026

## Verdict

GO WITH CHANGES.

The great majority of the pre-flight's claims about existing behaviour are accurate, and its line references mostly land on the code they describe. The design is additive, keeps the human path intact and is careful about pricing and renewal promises. It is not yet a complete build contract, though. Six must-fix items need correcting first. Two are integration seams the document does not name: the global API route guard, and the known round and cap table write doors, including three in a sacred file. Three are about the DDL sketch, which runs as valid SQLite but leaves out constraints and triggers the prose depends on. The last is an existing log-and-succeed path in the creation command the API would reuse.

Count: 6 must-fix, 13 should-fix, 9 notes.

## How the check was done

- Opened every cited range in the reuse map, the feasibility corrections, live findings, the design, the DDL, the write-path register, endpoints, the auth and security section, migrations and guidance, gates and pins, and the waves. Re-ran the three recorded local searches and the git identity commands.
- Pulled the three SQL fenced blocks out of the pre-flight (lines 217-354, 360-424, 438-449) and ran them in an in-memory SQLite database through the repository's `better-sqlite3`, with `PRAGMA foreign_keys=ON` and one-column stub parents (`contacts`, `companies`, `guidance_record`, `partner_company_relationship`, `founder_team_invitations`, `comped_membership_grant`, `partner_billing_entries`, `partner_invoice_line`). I then inserted happy-path and adversarial rows. The harness lived in `/tmp` and was not added to the repository.
- Made one live call, as the brief allows: an unauthenticated GET of `https://capavate.com/api/healthz`. Nothing else was fetched, no logins, no SQL on live, and no file was written outside `api_hub/reviews/`.

## Citation tally

| Area | Result |
|---|---|
| Partner company creation and founder invitation (`partnerPortfolioCompanyRoutes.ts`, `portfolioFounderInvitationService.ts`, `founderInviteAuthority.ts`) | Confirmed. Omissions are in A-06 and S-01. |
| Founder acceptance (`teamInviteRedeem.ts:211-259,320-321,379-443,468-485`) | Confirmed. Transaction mode is corrected in S-03. |
| Relationship spine (`0136:93-115`, `partnerWorkspaceStore.ts:31-39,2043-2045`, `partnerCompanyRelationshipStore.ts:153-185`) | Confirmed. |
| Standing and comped grants (`capavateCompanyStanding.ts`, `0206`, `compedMembershipStore.ts`) | Confirmed. The grant range is quoted as both 223-304 and 268-304; the grant body is 223-305. |
| Round registration gate (`companyEntitlement.ts:60-66,103-125,194-197,199-273,284-296`) | Confirmed. The only call site, `server/routes.ts:9747` (POST /api/rounds), is never cited (A-02). |
| Round control (`roundControl.ts:16-29,33-56`, cited call sites) | Confirmed, but the call-site list is incomplete (A-02). |
| Referral pricing (`companyReferralPricing.ts`, `companyReferralCharge.ts:492-567`, `0237`, `0244`) | Confirmed. |
| Feature flags (`pricingModelStore.ts:48-74`, `membershipNotice.ts:89-100`) and the recorded search | Confirmed. The search reproduces exactly: `pricingModelStore.ts:56,60,61,71,72`; `membershipNotice.ts:18,95`. |
| Membership notices (`membershipNotice.ts:44-75,122-160`; `renewalRunner.ts:75-81,119-124,140-178,185-201`) | Confirmed. |
| Founder renewal today (`founderBillingExtensions.ts:109-145,299-300`; `subscriptionStore.ts:4-18`) | Confirmed. `MEMBERSHIP_END_STATEMENT` at line 300 says the membership "does not renew automatically". |
| Current founder price (`publicPricingRoutes.ts:306-350`) | Confirmed. The USD fallback at line 347 is in S-08. |
| Partner fee kinds and obligation ledger (`partnerFeeResolver.ts:19-25`, `connection.ts:1978-1993,2094-2101,5582-5595`, `job.ts:308-340`) | Confirmed. Readers are in S-07. |
| Invoice kinds (`partnerBillingStore.ts:1070-1106,1108-1179`; `0153:393-440`) | Confirmed. The USD default is in S-08. |
| Migrations 0273 and 0303 | 0273 confirmed (tables at lines 4, 35, 59; triggers at 28, 32, 52, 56). For 0303 the citation `1-31` misses the `partner_billing_entries.currency` ALTER, which is at line 33 (N-01). |
| Collective bridge (`bridgeStore.ts:598-616,798-826,855-906,916-934`; `bridgeWorker.ts:13-28,37-61,83-85`) | Confirmed. Hazards are in S-09. |
| Partner auth (`requirePartnerAuth.ts:47-81,87-140,143-156`) and agreement gate (`requireSignedAgreement.ts:27-71`) | Confirmed. Terminology is in S-05; the contact lookup is in S-13. |
| Rate limiting (`rateLimit.ts:21-31,35-39,63-74,500-510,527-555`; `rateLimitStore.ts:182-213`) and the `status(429)` search | Confirmed. The search reproduces all 13 locations exactly. |
| Admin navigation (`AppShell.tsx:140,158,164,300,342-344,348-369,430-449`; `adminSections.ts:87-92`) | Confirmed. |
| Guidance (`0304:1-15`, `build_seed.mjs:562-571,724-728`, `0258:11-40`) | Confirmed. |
| Release pins and installer (`mspvReleasePin.ts:4-7,58-63`; `mspv_release_pin.test.ts:15-55`; `verify-install.mjs:48,70-74,123`; `upgrade_rehearsal.sh:232-245`; `smoke_boot.sh:33-34,59`; `package.json` script lines; `run_gates.sh:13-21`) | Confirmed. The `continue` on a missing file at `verify-install.mjs:73`, which only the `_mspv_` regex on line 72 stops, is described correctly. |
| Nav and tab pins (`ux_w5_a_nav_routes.test.ts:89-131`; `pp2666…dom.test.tsx:293,310-314,366,376`; `wave188…dom.test.tsx:527`) | Confirmed: 67 / partners 7 / pricing 5; 23 / 8 groups / 31 / 23 / 22; 23. |
| Schema-path parity (`schema-path-parity.mjs:15-54`) | Confirmed for `connection.ts`. The `shared/schema.ts` claim is not supported (S-11). |
| Third-party authority envelope (`wave214ThirdPartyAuthorityStore.ts:78-93`) | Confirmed: `method: "typed_name" | "tick"`. |
| Sandbox gateway (`paymentGatewayResolver.ts:74-110`; `server/index.ts:533-551`) | Confirmed. |
| Historical gates (`mspv/evidence/wave5/final/gates/SUMMARY.txt:1-16`) | Confirmed: tsc 2, migration_chain 1, guard 1, guard_delta 1, schema_parity 1, prohibition_fence 1; sacred 0, release_pins 0. |
| Process precedents (`WAVE5_PREFLIGHT.md:21-49,114-141,125-131`; `WAVE5_REPORT.md:25-34`) | Confirmed as section headings and content. |
| Owner request and feasibility report line references | Confirmed against the 22-line verbatim file (Narro request 5-12, tiers 9-10, 12 November 16-18, standing rules 20-22) and against `FEASIBILITY_REPORT_2026-11-10.md:3,134` and the sampled rows. |
| Git identity and migration tail | Reproduced exactly. |

## Must-fix findings

### A-01 The global API route guard is not named, and the obvious fix is unsafe

- Pre-flight: Endpoints, line 479 ("The common prefix is `/api/v1/partner-integrations/`"); lead ownership, line 659 (lists `server/index.ts` and route registration order but no route guard).
- Code: `server/index.ts:388` mounts `applyRouteGuards(app)` before `registerRoutes` (line 393). `server/lib/applyRouteGuards.ts:122-161` sends every `/api/*` path that is not on its public lists to `requireAuth` (line 160-161, `Any other /api/* — require auth by default`). Its `PUBLIC_API_PREFIXES` list (line 53 onward) matches with `req.originalUrl.startsWith(pub)` (line 136). The file's own header (lines 25-29) warns that prefix matching admits look-alike paths, and it keeps `PUBLIC_API_EXACT_PATHS` (line 33) for that reason. `server/index.ts:374` also mounts `originAllowlistForWrites` on `/api`, which passes requests that carry no Origin header.
- Effect: as written, every key-authenticated API call would get the browser 401. That fails closed, but the build cannot work until someone edits a security guard the pre-flight never mentions. Adding `/api/v1/partner-integrations` to the prefix list would also admit `/api/v1/partner-integrationsX`.
- Correction: add the seam to the auth and security section and to lead ownership. Name the mechanism: either a dedicated mount that runs before `applyRouteGuards` and requires a verified key, or a segment-exact exemption. Name the tests: a session cookie alone cannot reach any API route; an API key cannot reach any browser route; the look-alike prefix is refused; `/api/*` coverage is otherwise unchanged. `applyRouteGuards.ts` is not in the sacred manifest, so this is a normal lead-owned edit. State what happens when a partner client sends an Origin header (`originAllowlistForWrites` would refuse a write from an origin that is not on the allowlist).

### A-02 The round and cap table write doors are partly knowable now and should be in the pre-flight

- Pre-flight: Shared write authority row, line 67; Company access profiles, write seams and coverage, lines 200-202; Wave 3 lead ownership, line 681 ("If a discovered writer cannot be protected without a sacred-file exception, stop that feature path and seek an explicit owner ruling").
- Code:
  - Registration: the only call site of the entitlement gate is `server/routes.ts:9747` (POST /api/rounds), after the ownership check. The pre-flight never cites it, but its "registration seam" sits there.
  - `requireRoundControl` / `assertRoundControl` call sites the pre-flight leaves out: `server/roundConversionRoutes.ts:74,294`, `server/roundCarryForwardRoutes.ts:1339`, `server/routes.ts:3941,10127`, `server/rl2780CommitAttestationRoutes.ts:408`.
  - Sacred writers: `server/captableCommitStore.ts`, a sacred file listed in `sacred_baseline/SACRED_SHA256.txt`, registers POST `/api/founder/rounds/:roundId/soft-circle/:scId/wire-funded` (line 1214, comment at 1213: "admin bypasses"), `/api/founder/captable/commit-funded-batch` (1339) and `/api/founder/captable/commit-funded` (1633).
  - Precedent that already protects those sacred routes without editing them: `server/roundMathRoutes.ts:409-411` ("MUST be registered before `registerCaptableCommitRoutes(app)`… the sacred handler ends the request"), `server/wave230dCaptableAttestationGate.ts:95,217`, and the same pattern in `founderBillingExtensions.ts:117-121`.
  - Scale: a keyword search for `app.post|put|patch|delete` on `/api/` paths containing round, captable, cap-table, share-class, soft-circle, conversion, safe or note (server, tests excluded) found 69 registrations in 23 files. Some are false positives (for example in `commsTiersStore.ts`), so the true inventory is still to be signed off, but its size is clear.
- Effect: the owner's central Student and Standard requirement (no round or cap table management) rests on an inventory the pre-flight leaves to the builders. As written, the stop-and-seek-a-ruling path could block Wave 3 where the house already has an approved pattern.
- Correction: add the confirmed doors above as a starting inventory. Name the pre-registration hook pattern as the approved way to put the profile check in front of the three sacred routes, and require that the profile check applies to admin callers too (the sacred handler bypasses for admin). Keep the requirement for a signed full inventory, and add the omitted call sites to the citation row.

### A-03 The DDL does not enforce that linked rows belong to the same integration

- Pre-flight: DDL conventions, line 211 ("All identifiers, modes and references are validated in transaction-aware services as well as with SQL constraints"); data boundary, line 175; lines 354 and 424-428.
- Execution results (in-memory SQLite, foreign keys on). Every one of these was accepted:
  - `partner_integration_company.create_operation_id` pointing at an operation of a different integration.
  - `partner_integration_company.plan_version_id` (Wave 2 ALTER) pointing at another integration's plan.
  - `company_sponsorship.company_id` differing from its `integration_company_id`'s company.
  - `company_sponsorship.partner_id` differing from the integration's partner.
  - `company_sponsorship.plan_version_id` pointing at another integration's plan.
  - `company_access_profile.plan_version_id` pointing at another integration's plan, and `source_kind='partner_plan'` with both `integration_company_id` and `plan_version_id` null.
  - `partner_integration_key.rotated_from_id` pointing at another integration's key.
  - `company_sponsorship.wholesale_minor` and `currency` that do not match the referenced plan version.
- By contrast, the composite foreign keys the sketch does include worked. These were correctly refused: an operation whose partner/mode disagrees with its integration, an operation using another integration's key, and a delivery to another integration's endpoint.
- Correction: apply the same composite-key technique the sketch already uses for operations and deliveries. Add `UNIQUE (id, integration_id)` to `partner_sponsorship_plan` and `partner_integration_company`, carry `integration_id` on `company_sponsorship` and `company_access_profile`, and add composite foreign keys. Add a CHECK that `source_kind='partner_plan'` requires both references. Copy the wholesale amount and currency from the plan in the same statement, or check them with a trigger. If any of this is deliberately left to services, say so. The sentence "as well as with SQL constraints" should not be read as covering it.

### A-04 Integer and money columns accept text because the tables are not STRICT

- Pre-flight: line 211 ("monetary fields are integer minor units"); DDL Wave 1 and 2.
- Execution results: `partner_integration.read_limit = 'abc'` passed `CHECK (read_limit > 0)`, and `company_sponsorship.wholesale_minor = 'lots'` passed `CHECK (wholesale_minor >= 0)`. Under SQLite type affinity, any text value compares greater than any number, so these CHECKs do not hold the type.
- Code precedent: the invoice tables in `0153:393-438` and `guidance_record` in `0258:11-40` are `STRICT`. `0186` adds money type-floor triggers to `partner_billing_entries` because that table is not STRICT. 0153 also guards timestamps with `GLOB` CHECKs (lines 409-411, 432); the sketch has none.
- Correction: declare every new table `STRICT` (the parents' `TEXT` IDs are compatible), or add `typeof(x)='integer'` CHECKs on every integer, money, limit, version and attempt column. Add the 0153-style timestamp CHECKs. The fail-closed rule "absent/invalid limit/window refuses with 503" (line 525) depends on this.

### A-05 The immutability and append-only triggers the prose relies on are not sketched, and the tables allow deletes

- Pre-flight: line 426 ("Proposed triggers prevent deletes and changes to immutable fields after activation; integration activity and event rows are append-only"); line 211 ("a complete column-level sketch"); the standing rule against silent removal.
- Execution results: `UPDATE partner_integration_activity SET outcome='rewritten'` changed 1 row, and `DELETE FROM partner_integration_activity` deleted 1 row. Deleting an active `company_sponsorship` worked. Changing `wholesale_minor` on an active plan worked. A second active plan version for the same integration and tier was accepted, and so was `effective_to` earlier than `effective_from`. There is no CHECK on `actor_kind` or `outcome` in the activity table ("anything" and "whatever" were accepted).
- Code precedent: `0273_mspv_w1_managed_fees.sql:28,32,52,56` shows the house pattern for "acknowledged immutable" and "no delete" triggers on fee tables.
- Correction: add the triggers to the sketch with the 0273 pattern: no delete on plans, sponsorships, events, activity and operations; no update of activity and event rows; no update of financial or consent fields on an active or accepted plan or sponsorship; no update of `request_sha256`, `idempotency_key` or `key_id` on an operation. Add `CHECK (effective_to IS NULL OR effective_to > effective_from)`. Add a partial unique index or trigger that refuses two active versions for the same `(integration_id, partner_tier_code)` if that is the rule (line 424 says to "refuse overlapping active versions"). Add CHECK lists for `actor_kind` and `outcome`. Until then the sketch is not complete, and nothing in SQL backs the no-silent-removal promise.

### A-06 The reused creation command logs and succeeds when it cannot write the provenance it later needs, and it does not stop a duplicate when the ledger is unreadable

- Pre-flight: Creation side effects row, line 46 ("does not make every audit-write failure roll back creation. Preserve these distinctions and provide an explicit hold/recovery path"); write-path register, line 459 and the paragraph after the table ("inability to write required operation/audit/outbox state refuses or rolls back… it does not log-and-succeed"); Invitation authority row, line 49.
- Code: `partnerPortfolioCompanyRoutes.ts:718-751` catches a failed `company.created` audit and only logs it, then the route still answers success. `founderInviteAuthority.ts:34-67` grants reissue only on exactly one valid `company.created` row with `origin='partner_portfolio'`. So a company created through that branch can never have its invitation resent; reissue is denied for missing provenance. Separately, `findCompanyCreatedFromDeal` (`partnerPortfolioCompanyRoutes.ts:303-322`) returns null when the ledger is unreadable (line 314), so the create goes ahead, which is fail-open on the duplicate check.
- Effect: the pre-flight's general rule and the reused command disagree. Without an explicit adapter rule, the API could store and replay a 201 for a company it cannot resend for. The duplicate check depends entirely on the new operation table.
- Correction: state that the shared command must return a typed outcome for "company created, provenance audit not written", and that the API adapter records the operation and link as `held` with a named reason instead of `complete`. Tests must cover the audit-failure branch and the later resend refusal. State that the API path must not rely on `findCompanyCreatedFromDeal` for duplicate safety: an unreadable ledger on that path is a 503 before creation, or the operation table plus `UNIQUE(integration_id, external_ref)` is the only duplicate authority. The browser path can keep today's behaviour.

## Should-fix findings

### S-01 The reused create and reissue paths return the raw claim URL

- Pre-flight: lines 50, 179, 523 state the requirement (no claim URL in API projections, replay data or logs) but describe the existing path as safe ("exposes safe invitation status", line 50).
- Code: `portfolioFounderInvitationService.ts:39-50` builds `/auth/redeem?token=<raw token>` and returns it as `claimUrl` (return type line 96, returned at 146). The routes include it in responses: `partnerPortfolioCompanyRoutes.ts:86-92` (unconfirmed-invitation projection), 633 (the comment says it is "returned ONCE so the partner can send the claim link"), 759, 766, and 373 for reissue.
- Correction: say that the shared command keeps `claimUrl` for the browser contract. The API adapter must strip it before it builds the response, before the stored-response write and before the activity write, with a test that the stored `response_json` and activity rows never contain `/auth/redeem` or `token=`.

### S-02 The invitation foreign key points at a table no migration creates, and reissue owns its own transaction

- Pre-flight: DDL `partner_integration_company.founder_invitation_id TEXT NOT NULL REFERENCES founder_team_invitations(id)` and the same column on `company_sponsorship`; invitation resend row, line 460 ("update link/pending sponsorship to the replacement invite ID in transaction").
- Code: no migration in `migrations/` or `server/db/migrations/` creates `founder_team_invitations`. It is created lazily by `server/lib/founderTeamStore.ts:61` and `server/partnerPortfolioCompanyRoutes.ts:104`, and the frozen `connection.ts` bootstrap does not have it either. Reissue (`portfolioFounderInvitationService.ts:149-223`) replaces the invitation inside its own `.immediate()` transaction, and refuses if the audit write fails.
- Correction: name the lazy creation and require the ensure step to run before any insert into the new tables on fresh, harness and upgrade paths. The schema-parity fence (`schema-path-parity.mjs`) will not see it. Name how the link update joins the reissue transaction: call the reissue body inside an outer transaction, so better-sqlite3 nests it as a savepoint, or add a hook argument to the service. Do not run a second transaction that can leave the link pointing at a superseded invitation.

### S-03 The existing claim transaction is deferred, not immediate

- Pre-flight: line 181 ("in the same immediate transaction record acceptance evidence…"); line 52 ("atomically guards").
- Code: `teamInviteRedeem.ts:379-443` runs as `db.transaction(...)()`, which is deferred. A new-identity signup is a separate, earlier transaction (lines 265-289). The owner invitation becomes `company_members.role = 'co_founder'` (line 368).
- Correction: say that Wave 2 changes this call to `.immediate()` (the file is not sacred) or proves that the first statement is a guarded write. State that sponsorship activation joins only the claim transaction, not the earlier signup one, so a signup that succeeds and a claim that is rolled back leave a valid account with a pending invitation. Note the `co_founder` role mapping so tests check for it.

### S-04 A lapsed partner agreement at acceptance would roll back the founder's own claim

- Pre-flight: line 180 rechecks "partner agreement in the founder acceptance transaction" and "failure must roll back claim and sponsorship effects together".
- Code basis: `partnerAgreementAccessState.ts:156-180` can return `expired` or `unavailable` at any time after intake.
- Effect: the founder could not claim their own company because of a partner-side state they cannot see or fix. That is a product decision, not a code fact.
- Correction: list it as an owner decision. A safer default would be: the claim completes, the sponsorship moves to `held` with a named reason, no grant and no wholesale obligation, and the founder sees approved copy. Either way, state it explicitly.

### S-05 What "expired agreement" means, and what still works for that partner, is not stated

- Pre-flight: Agreement gate row, line 66; caller failures, line 497 (403 for "unsigned/expired agreement"); revalidation, line 517 ("writes also run the shared agreement decision").
- Code: in `requireSignedAgreement.ts:57-66`, `expired` means a newer agreement version was published and the re-sign grace deadline has passed. It is not the end of a calendar term. `unconfigured` (signed an earlier version, no publication metadata) allows writes (`partnerAgreementAccessState.ts:170,180`). The existing invitation-status GET (`partnerPortfolioCompanyRoutes.ts:327-...`) runs under `requirePartnerAuth` only, with no agreement gate.
- Correction: use the code's meaning, and state the rule for each surface when the agreement is expired: API reads (allowed, as the browser status GET is today, or refused), webhook delivery of founder-acceptance and ended events (continue or hold), and plan/tier PATCH (refused). Line 497 currently implies a 403 on every call.

### S-06 The operation state machine has no definitive non-success state

- Pre-flight: DDL `partner_integration_operation.state IN ('reserved','running','complete','held')`; status rules, lines 496-498.
- Execution result: `state='failed'` was refused by the CHECK.
- Gap: a request can be reserved and then refused deterministically, for example an external-reference conflict or a profile refusal found after reservation. The sketch does not say whether that becomes `complete` with a stored 4xx or is deleted. Deleting it would release the key; storing a 4xx as `complete` should be said outright.
- Correction: add a `refused` terminal state, or state that a deterministic 4xx is stored as `complete` with `response_status` and replayed. Either way the row is never deleted, and the same key with the same body replays the refusal.

### S-07 The reporting readers for the new billing kind are not listed

- Pre-flight: line 428 ("all reporting readers must classify the new kind explicitly and preserve old `NOT IN`/kind filters").
- Code:
  - `server/lib/partnerFeeAdminRoutes.ts:474` filters with `COALESCE(pbe.entry_kind,'') NOT IN ('company_referral_fee','company_referral_adjustment')`, so `sponsored_membership` would show up in the admin partner-fee ledger and its totals automatically.
  - `server/lib/partnerSelfServiceRoutes.ts:336-340` uses an `IN` list, so the new kind would be left out of the partner's own fee view.
  - `server/partnerConsortiumRoutes.ts:315-320` and `:484-500` keep only `referral_commission` (safe).
  - Other readers: `partnerFeeAdminRoutes.ts:631`, `partnerRevShare.ts:148,186,217`, `companyReferralEarnings.ts:435,441`, `partnerDeploymentFeeObligations.ts:186`.
  - In `commission_minor` the existing rows mix money owed to the partner (referral commission) with money owed by the partner (vehicle fees).
  - The proposed `computed_via='sponsorship_plan'` is outside the TypeScript union `ComputedVia = "partner_override" | "tier_default" | "platform_default"` (`partnerFeeResolver.ts:28`).
- Correction: list these readers with the intended treatment of each. Decide the direction label for `sponsored_membership` (owed by the partner). Widen `ComputedVia`, or use a separate type for sponsorship entries.

### S-08 Three existing money helpers fall back to USD

- Pre-flight: A-API-13 and the money rules ("explicit supported currency", "no default USD").
- Code: `partnerBillingStore.ts:1129` `(input.currency ?? "USD")` in `createInvoice`; `0153:398` `partner_invoice.currency … DEFAULT 'USD'`; `publicPricingRoutes.ts:347` `founderModel.currency || "USD"`.
- Correction: say that the sponsorship invoice adapter always passes the obligation's currency and refuses when it is missing. Name these three defaults as existing behaviour the new code must not lean on. FX stays out of scope.

### S-09 Bridge details that must not be copied

- Pre-flight: Signed event pattern row, line 64 ("Reuse envelope/signing/retry design"); line 88.
- Code:
  - The signing secret is a single process-wide value with a hard-coded fallback, `"capavate-collective-bridge-shared-secret"`, and only a warning in production (`bridgeStore.ts:307-314`).
  - Retry limits are constants: 5 attempts, a 60-second cap and exponential backoff (`:880-896`).
  - The primary queue is an in-memory array (`:824`), with best-effort persistence (`:826`, `:906`).
  - `replayDeadLetter` sets `nextRetryAt` to an ISO string (`:932`), but `drainOutbox` compares it to a number (`:864`), so the comparison never holds the replay back. It also sets `lastError = undefined` (`:931`).
- Correction: name these explicitly as not to be reused. The partner signer has no fallback secret and refuses dispatch when the secret reference does not resolve. Retry policy comes from `webhook_retry_policy_json`. Delivery rows are durable first. Replay uses typed timestamps. Line 541 already requires a separate secret per endpoint; also add "no fallback".

### S-10 The pre-auth limiter has no configuration source

- Pre-flight: line 526 ("apply bounded trusted-client-IP abuse protection before costly credential verification").
- Code: the per-integration limits (`partner_integration.read_limit`, `write_limit`, `rate_window_seconds`) cannot apply before a key is verified. The existing auth limits are constants in the sacred `rateLimit.ts:35-39`. The existing `/api/partner` limiter mount (`server/routes.ts:1273`) does not cover `/api/v1/...`. Existing limiters set `X-RateLimit-*` headers but no `Retry-After` (`rateLimit.ts:535-555`).
- Correction: name the database-backed configuration keys for the pre-auth limiter (through `platformConfigWriter`). State that a missing key refuses with 503, and that `resolveRateLimitClientIp` (`rateLimit.ts:382`) is the only IP source. Add a test that a forged `X-Forwarded-For` does not mint new buckets.

### S-11 `shared/schema.ts` is called frozen without support

- Pre-flight: line 564 ("Do not edit frozen `server/db/connection.ts` or `shared/schema.ts`").
- Code: `connection.ts` is frozen (`schema-path-parity.mjs:16`, and listed in the sacred manifest). `shared/schema.ts` does not appear in `sacred_baseline/SACRED_SHA256.txt` (0 matches), and no fence I found freezes it.
- Correction: cite the rule that freezes it, or describe it as a convention ("not edited by this programme") rather than a frozen file.

### S-12 Pin details for the navigation and pricing tests

- Pre-flight: pin table line 617.
- Code: `ux_w5_a_nav_routes.test.ts:89-95` builds 67 from `SHIPPED` (53) + `HIDDEN` (5) + `OVERVIEWS` (6) + `DEEP` (3), and the count appears in the test title. Lines 123-124 and 131 pin the exact member order. The pricing deep links are Redirect routes in `App.tsx` and are "deliberately NOT in PRICING_URLS (wave131 test)" (`AppShell.tsx` comment above line 437).
- Correction: name which composition list each new href joins (`/admin/partner-integrations` in `SHIPPED`, the sponsorship-plan link in `DEEP`), the title string to update, the exact order arrays at 123-124 and 131, the `App.tsx` Redirect, and the wave131 exclusion.

### S-13 The browser partner principal reads an in-memory contact map and defaults the tier

- Pre-flight: line 65 and A-API-12 ("Reuse contact/agreement checks").
- Code: `requirePartnerAuth.ts:67` calls `getContactById`, which reads an in-memory map (`adminContactsStoreShim.ts:24-25`, `_testContacts.getContacts()`), while the `contacts` table is defined in `connection.ts:3415`. Line 78 defaults a missing tier to `"catalyst"`.
- Correction: the machine principal should read the active partner and tier from the durable table, with a read error giving 503 and a missing or unknown tier refusing. It should not reuse the in-memory lookup or the `catalyst` default.

## Notes

- N-01 Citation drift (none of it changes a conclusion):
  - 0303 is cited `1-31`; the currency ALTER is at line 33.
  - `partnerFeeResolver.ts` is cited as both `19-35` and `19-25`; the six kinds are 19-25.
  - `compedMembershipStore.ts` is cited as both `223-304` and `268-304`.
  - `package.json` `guard` is at line 10 and is not cited.
  - The release-pin vitest command and `NODE_OPTIONS=--max-old-space-size=6144` are in `run_gates.sh:21`; the pre-flight's tsc command leaves out the memory setting.
  - The referral `completeBinding` step can answer 503 `REFERRAL_FINALIZATION_PENDING` (`partnerPortfolioCompanyRoutes.ts:645-653`); the pre-flight does not mention it.
- N-02 The recorded absence search (`openapi|swagger|client.credentials|…`) reproduces with 2 matches, both in the gitignored built bundle `server/public/assets/index-DJu4b_ae.js`, where long minified lines produce false hits. The "no matches" claim holds for source files. Excluding `server/public` in the corpus statement would make it reproducible.
- N-03 Live health, re-read at `2026-11-12T13:45:00.782Z`: version `26.86.0`, build SHA `a38f2fd3d1d9b6b19819f6c4661567d50211960f`, migrations 304/304, pending 0, agree true, applied 285, files 276, the same three degraded entries, email backlog 0, overflow 0. The bridge backlog is now 1152, up from the 1135 recorded at 13:17. It is growing, which supports keeping partner delivery isolated (A-API-22). The pre-flight's numbers matched at their own timestamp.
- N-04 The release helper's names (`MSPV_VERSION`, `MSPV_MIGRATIONS`) are programme-specific. Reusing them for the partner API is workable, but the pre-flight should say on purpose that the registry becomes the global release registry.
- N-05 The global JSON parser already keeps raw bytes (`server/lib/kycUploadTransport.ts:20-22`, `verify` sets `req.rawBody`; registered at `server/index.ts:110`). That supports the byte-exact signing rule on line 514. The API routes must not be reached through the wish or KYC special parsers.
- N-06 The DDL is valid SQLite. All three blocks executed, `foreign_key_check` was empty, and `integrity_check` returned ok. The Wave 2 `ALTER TABLE … ADD COLUMN plan_version_id TEXT REFERENCES …` is legal because its default is NULL. Every composite foreign key target has a matching UNIQUE. The partial unique index `uq_company_sponsorship_live` correctly refused a second live sponsorship for the same company. The active-sponsorship CHECK refused an incomplete activation, and `CHECK (sponsored_term_months=0 OR access_profile='full')` refused a network plan with a term. A funded plan with null wholesale amount, currency and invoice policy was accepted at SQL level. The pre-flight assigns that check to activation validation (line 424), which is consistent, but the sketch could add `CHECK (status <> 'active' OR sponsored_term_months = 0 OR (wholesale_minor IS NOT NULL AND currency IS NOT NULL AND invoice_policy IS NOT NULL))`.
- N-07 Partner identity: `partner_integration.partner_id` references `contacts(id)`, while the relationship spine references `partner_organizations(id)` (`connection.ts:4797-4799`). The pre-flight already requires proving that both records are the same partner (line 213). Adding the organisation ID as a column on `partner_integration` would let SQL hold that proof.
- N-08 Membership notices will reach the accepted founder. `FOUNDER_CLASS_ROLES` includes `co_founder` (`server/lib/founderAuthority.ts:14`), which is the role the owner invitation maps to.
- N-09 No pricing figure or renewal promise in the pre-flight is presented as code-backed when it is not. The only figure (84000 USD minor) is labelled a point-in-time public observation. The renewal copy matches `MEMBERSHIP_END_STATEMENT` (`founderBillingExtensions.ts:300`).

## Fail-closed checklist (brief items)

| Condition | Pre-flight rule | Backed by code or DDL | Gap |
|---|---|---|---|
| Read error (database, auth, agreement, rate store, profile, authority) | 503 with reason code (line 498) | Existing pieces do fail closed: agreement read gives 503 (`requireSignedAgreement.ts:41-48`); partner membership gives 503 (`requirePartnerAuth.ts:59-61`); rate store with `failClosed` refuses (`rateLimitStore.ts:190-193,210-214`); invite authority throws an "unavailable" error | Two existing fail-open reads sit on the reused path: the unreadable deal ledger lets creation go ahead (A-06), and an unreadable `membershipGraceDays` reads as 0 days (`capavateCompanyStanding.ts:50-68`). Both need explicit API treatment. |
| Missing key | 401 (line 497) | Not yet built; today `applyRouteGuards` would return a browser 401 | A-01 |
| Duplicate idempotency key | Same request replays; changed request 409; retired body 410 (lines 520-524) | `UNIQUE (partner_id, mode, operation, idempotency_key)` refused the duplicate in the test | No terminal refusal state (S-06). Operation columns are not protected from update (A-05). |
| Revoked credential | 401 on the next request, including replay (line 517) | `partner_integration_key.status` CHECK | Fine as written. Add that a revoked key's in-flight `reserved` operation can be finished only by a later valid key of the same integration, and that replay never runs under the revoked key. |
| Partner whose agreement is expired | Writes 403; acceptance rechecks it (lines 180, 517) | `requireSignedAgreement.ts:57-66` | The meaning of "expired" in code, read and delivery policy (S-05), and the effect on the founder's claim (S-04) |

## Standing-rule check

- No silent removal: the design keeps the human path, navigation and labels. The SQL sketch allows deletes of sponsorship, plan and activity rows (A-05).
- DB-driven: plans, limits, retry policy and consent are rows. The pre-auth limiter has no named configuration source (S-10). The existing USD defaults are named in S-08.
- No dead variables or promises: no renewal or price promise found (N-09). The "proposed triggers" sentence is a promise the sketch does not yet carry (A-05).
- Fail-closed: mostly specified. See A-01, A-06, S-04 to S-06 and S-10.
- No credentials written: none in the document. The bridge's hard-coded fallback secret is existing code and must not be reused (S-09).
- FX out of scope: respected.
- Do not over-scope: respected. Wave 4 is described only, with no reservations.

## Claims I could not verify

- Public pricing (`price_minor=84000`, `USD`, `as_of=2026-11-12T13:17:34.663Z`): the brief allows only the health GET, so I did not fetch the pricing endpoint.
- The live health values at the pre-flight's own timestamp (13:17:15Z). My 13:45Z read matches every field except the growing bridge backlog (N-03).
- The "upgrade arithmetic computed with a local Node command" counts (pre-flight lines around 626-636): no command line is recorded, so I could not reproduce them exactly. They agree with the existing rehearsal's pattern (`upgrade_rehearsal.sh:237-245`).
- Vendor, Narro and Airwallex claims, including stored-consent capability: these are outside the code, and the pre-flight already marks them as not relied on.
- The full round and cap table write-door inventory: my keyword search gives a size (69 registrations, 23 files) but is not a signed inventory (A-02).
- Whether better-sqlite3 nests an `.immediate()` transaction as a savepoint when it is called inside an outer transaction (S-02). This is documented library behaviour but was not exercised here.
- Whether the `u_pending_founder_*` placeholder member, created at intake, is picked up by the renewal sweep before acceptance. Not traced.
- Independent sign-off of the cryptographic design (separate signing secret by reference, five-minute window). That belongs to the security reviewer.

## Re-check, 12 November 2026

### Re-check verdict

READY WITH NOTES. No must-fix items remain.

This verdict covers the code-truth lens only: every claim about existing behaviour that I re-opened is accurate, and every one of my 28 findings is either fixed in the document or carried as a real owner decision with a proposed answer. It is not a build authorisation. The pre-flight itself still says build is blocked on owner decisions O-API-01 to O-API-20, the signed Wave 3 write-door inventory and the other two rechecks, and I agree with that.

Five new should-fix gaps (R-01 to R-05) came out of re-running the adversarial tests against the revised DDL. They are the same kind of gap as A-05, where the prose promises a state rule that the trigger sketch does not carry, but each one is narrow and needs one trigger or CHECK. None contradicts existing code, and none blocks owner review.

### How the re-check was done

- I re-read the revised `api_hub/preflight/PARTNER_API_HUB_PREFLIGHT.md` (1194 lines) in full, including the Review disposition table (lines 1084-1163).
- For each of my findings I opened the revised text and re-opened the cited code at HEAD `4e08b3c26f7e0a59c73435f2fa2c05f430c686bb`. I also checked every new citation added in the areas I reviewed, including `server/index.ts:108-110,367-394,405-429`, `kycUploadTransport.ts:19-29`, `routes.ts:3934-3944,9747,10126-10129`, `roundConversionRoutes.ts:69-75,294-295`, `roundCarryForwardRoutes.ts:1335-1341`, `captableCommitStore.ts:1211-1217,1339-1340,1633-1634`, `roundMathRoutes.ts:406-410`, `wave230dCaptableAttestationGate.ts:95-101,217-221`, `partnerPortfolioCompanyRoutes.ts:101-119`, `teamInviteRedeem.ts:339-343,366-382,440-445`, `partnerFeeAdminRoutes.ts:563-587,629-639`, `PartnerPL.tsx:81-88`, `partnerRevShare.ts:101-150,178-201`, `partnerDeploymentFeeObligations.ts:186-189`, `capavateCompanyStanding.ts:448-465`, `partnerFeeResolver.ts:27-28`, `founderAuthority.ts:12-14`, `authMiddleware.ts:77-101`, `rateLimit.ts:63-74,382`, `requirePartnerAuth.ts:64-80`, `partnerRoutes.ts:1511-1546`, `partnerCompanyRelationshipStore.ts:153-185`, `ux_w5_a_nav_routes.test.ts:75-131`, `pp2666_w1_admin_fees_navigation_dom.test.tsx:293,310-314,366,376`, `wave188_admin_fees_readable_dom.test.tsx:527` and `AppShell.tsx:430-449`. All of them land on the code they describe.
- I confirmed the real parent tables the new foreign keys point at (`contacts`, `partner_organizations`, `companies`, `guidance_record`, `partner_company_relationship`, `comped_membership_grant`, `partner_billing_entries`, `partner_invoice_line`). All exist and all have `id TEXT PRIMARY KEY`, so the author's TEXT stubs are faithful.
- I re-ran the author's recorded verification command unchanged, apart from the module path. It printed `{"sqlBlocks":5,"newStrictTables":13,"foreignKeyViolations":0,"integrity":"ok"}`, which matches the document.
- I wrote my own harness (`/tmp/recheck/run.cjs`, outside the repository). It loads all five SQL blocks into an in-memory database with foreign keys on and runs about 110 inserts, updates and deletes: every original A-03, A-04, A-05, S-06 and N-06 case, plus new state-transition cases.
- I re-ran the upgrade-arithmetic Node command. It reproduces the pin table exactly.
- I re-ran the source-only absence search with `server/public`, tests and migrations excluded. It returns no matches, as the document now states.
- The only live call was a GET of `https://capavate.com/api/healthz` at `2026-11-12T14:18:33.674Z`: version `26.86.0`, build SHA `a38f2fd3d1d9b6b19819f6c4661567d50211960f`, migrations 304/304, pending 0, the same three degraded entries, bridge backlog and queue 1153, email backlog 0, overflow 0. This matches the revision's own 14:07Z recheck.
- `git diff --name-only -- server client shared migrations scripts` is empty, and `git status` shows only the untracked `api_hub/` and `live_walkthrough_2026-11-12/`.

### Disposition check, finding by finding

| Finding | Author's disposition | Re-check result |
|---|---|---|
| A-01 route guard seam | adopted | Fixed. The authentication section (line 798) names `applyRouteGuards`, a segment-exact key-only branch with a terminal 404, no loose public prefix, and tests for look-alike, encoded-slash and duplicate-slash paths. The parser-before-guard order and the Origin rule match `server/index.ts:108-110,374,388`. Lead ownership lists `applyRouteGuards.ts`. |
| A-02 write doors | adopted | Fixed. The new "Verified write-door starting inventory" names the entitlement call at `routes.ts:9747`, the terms and close guards, conversion and carry-forward, and the three sacred funded routes with the admin-bypass comment. It names the pre-registration precedent and requires the gate for admin callers too. All citations verified. The note that terms guards only the non-draft branch is correct (`routes.ts:3934-3944`). `rl2780CommitAttestationRoutes.ts:408` is covered by the cited range 394-441. |
| A-03 cross-integration consistency | adopted | Fixed. Every A-03 case is now refused: the operation, plan, sponsorship company, partner, plan, amount and currency, profile plan, partner_plan with null references, and the rotated key. Plan-link consistency uses insert and update triggers, which are also refused. |
| A-04 STRICT | adopted | Fixed. All 13 new tables are STRICT. Text in `read_limit`, `wholesale_minor` and `attempts` is refused. Timestamp GLOB checks are present, and calendar validity is stated as service-owned. |
| A-05 triggers | adopted | Fixed for every case I raised: activity update and delete, sponsorship delete, active-plan money change, a second active tier version, a reversed window, the actor_kind and outcome enums, operation identity fields, and plan delete and reversal. Gaps in transitions not covered by A-05 are listed as R-01 to R-05. |
| A-06 provenance and duplicate | adopted | Fixed. The universal command section (line 174) records `held/CREATION_PROVENANCE_MISSING` with no stored 201, makes an unreadable duplicate authority a 503 before creation, and names the new operation and external-reference uniqueness as the duplicate authority. |
| A-07 (S-01) claim URL | adopted | Fixed. The reuse map, founder lifecycle and stored-response rules strip the claim URL before projection, persistence and activity. |
| A-08 (S-02) invitation table | adopted | Fixed. There is no foreign key to `founder_team_invitations`. The lazy ensure is cited correctly (`partnerPortfolioCompanyRoutes.ts:101-119`), the ensure is required on fresh, harness and upgrade paths, and link replacement joins reissue through a hook inside its transaction. That removes my open question about savepoint nesting. |
| A-09 (S-03) claim transaction | adopted | Fixed. The document states the deferred claim, the separate earlier signup and `co_founder`, and moves the claim to `.immediate()` in Wave 1. `teamInviteRedeem.ts` is not in the sacred manifest (0 matches). |
| A-10 (S-04) lapse at acceptance | converted | Real owner decision. O-API-17 proposes: the claim and linkage receipt complete, funding is held, there is no grant or obligation, and the founder gets an explanation. |
| A-11 (S-05) meaning of expired | converted, with the definition adopted | Real owner decision. Line 806 uses the code's meaning (`requireSignedAgreement.ts:33-71`) and proposes per-surface policy: reads continue, writes refuse, and essential delivery continues. O-API-17 confirms it. |
| A-12 (S-06) terminal refusal | adopted | Fixed. `refused` is in the CHECK, needs `response_status`, and cannot move to another state (tested). |
| A-13 (S-07) billing readers | adopted | Fixed. The money-reader table names each reader with its treatment. A dedicated provenance type replaces `ComputedVia`. All citations verified. |
| A-14 (S-08) USD defaults | adopted | Fixed. All three are named, and an explicit currency is required. |
| A-15 (S-09) bridge hazards | adopted | Fixed. Bridge exclusions cover the fallback secret, in-memory queue, fixed retries, replay comparison and re-serialisation. |
| A-16 (S-10) pre-auth config | adopted | Fixed. Six `platformConfigWriter` keys are named, missing, invalid or above-ceiling values give 503, and `resolveRateLimitClientIp` is the only IP source. |
| A-17 (S-11) shared/schema.ts | adopted | Fixed. It is described as a scope convention, not a sacred file. |
| A-18 (S-12) pin composition | adopted | Fixed and exact. SHIPPED 53 to 54, DEEP 3 to 4, the title string, the partners and pricing orders, and the fee-tab pins 23/31/22/8 and wave188 23 all match the tests. |
| A-19 (S-13) in-memory contact and tier | adopted | Fixed. A durable active contact and tier are required, a missing or unknown tier refuses, and `isAdmin=false`. |
| A-20 (N-01) citation drift | adopted | Fixed. 0303 is now cited to line 33, the guard and memory settings are cited, and the referral 503 is named. |
| A-21 (N-02) search corpus | adopted | Fixed and reproduced. |
| A-22 (N-03) live timestamps | adopted | Fixed. Each observation keeps its own timestamp, and a dated revision recheck was added. |
| A-23 (N-04) release registry | adopted | Fixed. The helper is deliberately generalised into a global registry, and compatibility exports are kept. |
| A-24 (N-05) raw body | adopted | Fixed. There is a dedicated partner transport before the global parsers with `inflate=false`. |
| A-25 (N-06) funded-plan CHECK | adopted | Fixed. An active funded plan with null money, zero amount and no reason, or unconfigured share is refused. Intentional zero with a reason, and a zero-term network plan, are accepted. |
| A-26 (N-07) partner organisation | adopted | Fixed, and the code supports the same-ID rule. `partner_organization_id` with `CHECK (partner_organization_id=partner_id)` refuses a mismatch. The owner-entered organisation action keys `partner_organizations.id` by the contact ID (`partnerRoutes.ts:1534-1538`), and the spine checks that parent (`partnerCompanyRelationshipStore.ts:169-177`). |
| A-27 (N-08) co_founder notices | adopted | Fixed and verified (`founderAuthority.ts:14`). |
| A-28 (N-09) pricing and renewal | adopted | Fixed. No price seed or renewal promise is added, and the live price is dated. |

The disposition table counts and aliases are consistent with my original file: A-07 to A-19 map to S-01 to S-13, and A-20 to A-28 map to N-01 to N-09.

### New should-fix items from the re-run DDL tests

Each of these was accepted by the revised sketch in my harness.

- R-01 Key revocation is not terminal in SQL, and there is no state for a provisioned key that is not yet active.
  - Test: an update from `revoked` back to `active` was accepted. Rewriting `secret_hash` on a key was accepted.
  - The document says revocation "immediately den[ies] every later request" and that "provisioned-but-not-activated keys stay unusable" (line 802). But `partner_integration_key.status` allows only `active` and `revoked`, so a provisioned key would have to be inserted as `active`.
  - Correction: add a `pending` status, or say which other field holds a key unusable. Add a trigger that makes `revoked` terminal and keeps `integration_id`, `secret_hash`, `hash_scheme`, `signing_secret_ref` and `created_*` unchanged. Scope edits can stay mutable under the reasoned admin route. This is the revoked-credential fail-closed item from the brief.
- R-02 Sponsorship status can move backwards, and `revoked` needs no revocation fields.
  - Test: `active` to `ended`, then `ended` back to `active`, were both accepted. `active` to `revoked` with null `revoked_at`, `revoked_by` and `revoke_reason` was accepted.
  - Correction: add `CHECK (status <> 'revoked' OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND revoke_reason IS NOT NULL))` and a forward-only status trigger like the plan one, with `ended` and `revoked` terminal.
- R-03 The pending sponsorship snapshot can be rewritten before acceptance.
  - Line 182 says the pending sponsorship carries "an immutable plan snapshot". But `sponsorship_terms_immutable` only fires once `accepted_at` is set. In my test, `terms_snapshot_json`, `terms_sha256` and `plan_version_id` were all changed on a pending row.
  - Correction: either make the snapshot, hash and plan immutable from insert (a tier change before acceptance then supersedes the pending row through an explicit transition), or reword line 182. In the second case, also require acceptance to compare the hash the founder was shown with the stored hash in the same transaction.
- R-04 A declined link is not terminal.
  - Line 229 says decline "records a terminal link state". But `partner_integration_company.state` moved from `declined` to `invited`, and from `accepted` to `invited`, in my test.
  - Correction: add a state trigger with `declined` and `revoked` terminal, and no return to `invited` from `accepted`.
- R-05 A completed operation's stored response can be rewritten.
  - Test: after `complete`, updates to `response_status` (201 to 500), `response_json` and `company_id` were accepted. The document says "Complete/reconcile exactly once" (line 812), and replay returns the stored status and body.
  - Correction: once `state` is `complete` or `refused`, keep `response_status`, `response_headers_json` and `company_id` fixed, and allow `response_json` to change only to NULL (the retention path that returns 410).

### Notes (no change required)

- Webhook `url` can be changed after activation in SQL. The document is consistent with this, because delivery signs and sends to the immutable `verified_url` of the secret version and a destination change returns the endpoint to pending under service control. A trigger that resets `status` to `pending` when `url` changes would make it self-enforcing.
- Delivery rows can be deleted. The document lists deliveries as deliberately mutable, but a no-delete trigger would keep dead-letter evidence, consistent with the no-silent-removal rule.
- `partner_integration_activity.key_id` and `operation_id` have no composite link to the activity's integration. An activity row for one integration can name another integration's key. These are log fields, so a service check is enough, but the document could say so.
- Within one integration, a sponsorship's `plan_version_id` and a profile's `plan_version_id` may differ from the link's `plan_version_id`. That may be intended during an approved tier transition. The document should state which of the three is authoritative.
- An operation can move from `held` to `complete`. This is consistent with supervised reconciliation (line 806), and the trigger keeps the original `key_id`.

### Claims still not verified

- Public pricing (`price_minor=84000`, `USD`) at both of the document's timestamps. The brief allows only the health GET.
- Whether the `u_pending_founder_*` placeholder member is picked up by the renewal sweep before acceptance. This is still not traced, and the revised document does not rely on it.
- The author's "checksPassed:90" adversarial run is not recorded as a command, so I could not reproduce it exactly. My own harness covers the same categories and agrees with it, except for R-01 to R-05, which it apparently did not test.
- The full write-door inventory. This is still correctly left as a signed Wave 3 gate.
