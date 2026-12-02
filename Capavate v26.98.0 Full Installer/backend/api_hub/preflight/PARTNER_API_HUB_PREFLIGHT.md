# Partner Integration API hub pre-flight

Prepared 12 November 2026 for owner review, not for build authorisation. The inspected checkout is branch `managed-spv`, HEAD `4e08b3c26f7e0a59c73435f2fa2c05f430c686bb`; `git rev-parse HEAD`, `git branch --show-current` and `git log -1 --oneline` returned those values during this investigation. The installed application reports version `26.86.0`, with a different build SHA appropriate to the release build, recorded under Live read-only findings.

This document deliberately distinguishes current code findings from proposed decisions. The proposed design, data model, security contract and wave briefs are an acceptance contract, not features already implemented, prices agreed with Narro Ventures, or permission to change production. The owner explicitly said not to build yet because additional requirements may arrive (`api_hub/preflight/OWNER_REQUEST_VERBATIM.md:14-20`).

## Owner request and standing rules

The complete owner request remains in `api_hub/preflight/OWNER_REQUEST_VERBATIM.md`. Its operative requirements are:

- **Partner intake:** Narro Ventures needs to send its companies onto Capavate through an API; the owner asked whether the engine could be universal rather than one custom integration (`api_hub/preflight/OWNER_REQUEST_VERBATIM.md:5-12`).
- **Embedded membership:** Narro Pro and Pro Plus include discounted Capavate pricing; the owner asked about an included first year followed by renewal at the regular rate (`api_hub/preflight/OWNER_REQUEST_VERBATIM.md:9-10`).
- **Network access:** Student and Standard applicants must also be captured, but without round or cap table management (`api_hub/preflight/OWNER_REQUEST_VERBATIM.md:10`).
- **Readiness, not implementation:** live companies are expected soon, but the owner requested a proper pre-flight and expressly withheld build permission (`api_hub/preflight/OWNER_REQUEST_VERBATIM.md:16-18`).
- **Safety and retention:** do not touch capavate.com data or BluePrint Catalyst Limited (`co_a2e5ca95c358`), run live SQL, write credentials, add FX, silently remove functions, or make unsupported numerical claims; keep configuration database-driven, list assumptions and deltas, and require code plus live read-only checks and three independent reviewers on different top models (`api_hub/preflight/OWNER_REQUEST_VERBATIM.md:20-22`).

The house process is the section discipline of `mspv/preflight/wave5/WAVE5_PREFLIGHT.md:21-49,114-141` and the group, integration, review and release process in `mspv/reports/wave5/WAVE5_REPORT.md:25-34`. Those are precedents, not evidence that this new programme has passed reviews or gates.

## Scope boundary

### Included in the proposed programme

- **Universal API:** versioned routes under `/api/v1/partner-integrations/`, an authenticated partner principal, scoped credentials, signed writes, durable idempotency, per-key throttling, minimal partner-owned projections, generated OpenAPI 3.1 documentation and a changelog.
- **Partner configuration:** integration enablement and environment, credentials, authority delegation, webhook endpoints and subscriptions, activity history, and immutable versions of sponsorship plans mapping a partner tier code to `full | network`, sponsored calendar months, wholesale amount and currency, invoice policy and post-term referral-share terms.
- **Sponsorship:** pending on intake, activation only on rightful founder acceptance of approved terms, a finite company-kind comped grant, one obligation only for positive wholesale, no fake zero obligation, founder disclosure and ending/ended events.
- **Access profiles:** a database-backed company profile enforced at round registration and all relevant round/cap table write doors, with locked, never hidden, founder navigation. A valid direct paid subscription is proposed to override `network` to effective `full`, subject to the explicit ruling listed under Open owner decisions.
- **Non-engineering intake:** retain the existing single-company Partner Workspace. CSV import is not in Waves 1 to 3; O-API-16 asks whether a later importer is wanted.

### Excluded from this authoring task and from the first three build waves

- **No implementation now:** this task writes only this pre-flight under `api_hub/preflight/`. It does not modify `server/`, `client/`, `shared/`, `migrations/` or `scripts/`, commit, deploy, log in, run live SQL, contact founders or partners, send mail, or create credentials.
- **Stored-consent renewal:** no payment-method collection, mandate, silent day-after-term charge or renewal charging scheduler. Optional stored-consent renewal describes what a separately authorised fourth wave would require.
- **No financial engine replacement:** no new checkout gateway, split payments, FX, round mathematics, cap table ledger, partner subscription engine, general feature-entitlement system or public developer marketplace.
- **No unrestricted data export:** partner access is limited to the minimum approved onboarding and membership facts. `round.registered` is not enabled without a separate owner decision; no round amounts, documents, cap table holdings, investor identities or personal authentication material are implied by company attribution.

### Release and rollout discipline

These are bounded waves, not a simultaneous rewrite. Narro live intake across all four tiers is blocked until Wave 3 has proved network enforcement, because a Wave 1 API or Wave 2 comped grant does not itself restrict round management; current standing grants product access and the current entitlement action is only `register_round` (`server/lib/capavateCompanyStanding.ts:394-396`; `server/lib/companyEntitlement.ts:60,199-205`).

## Code findings and feasibility corrections

### Verified reuse map

| Reuse point | Current code evidence and consequence |
|---|---|
| Portfolio-company create | `server/partnerPortfolioCompanyRoutes.ts:381-395` mounts `POST /api/partner/me/portfolio-companies` and reads company name, founder email/name, legal name, sector, stage and HQ. `:422-453` validates name/email and requires third-party authority before creation. `:529-553` creates an independent founder-owned company through `addCompanyForFounder`, not a partner-owned tenant. Extract a command service beneath authentication, not an HTTP self-call. |
| Creation side effects | `partnerPortfolioCompanyRoutes.ts:560-608` attempts legacy free-subscription provisioning non-fatally, then persists required consortium link plus attribution; `:610-643` writes the pending owner invitation with hashed token and rollback on invitation failure. `:655-690` reports optional pipeline-link failure and treats private profile seeding as non-fatal. `:718-750` records company-created provenance but does not make every audit-write failure roll back creation. Preserve these distinctions and provide an explicit hold/recovery path for API operations. |
| Existing recovery | `partnerPortfolioCompanyRoutes.ts:303-322,398-418` recovers a company created from the same pipeline card. `:455-504` and `:137-299` cover referral-operation replay and verified completion. These are not a universal partner idempotency ledger. |
| Invitation authority | `server/lib/founderInviteAuthority.ts:20-31,34-67` requires the real company tenant, exactly one valid `company.created` audit row with `origin='partner_portfolio'` and the matching originating partner, plus live attribution. Missing/conflicting provenance denies; infrastructure failure throws `FOUNDER_INVITE_AUTHORITY_UNAVAILABLE`. A CRM link or relationship row alone cannot authorise invitation reissue. |
| Reissue and delivery | `partnerPortfolioCompanyRoutes.ts:327-378` exposes invitation status and guarded reissue, but its browser response can contain a raw-token claim URL, as can create (`:756-766`). `server/lib/portfolioFounderInvitationService.ts:149-222` replaces an invitation in its own immediate transaction. Preserve that browser contract; strip claim URLs/tokens in the API adapter before projection, response persistence or logging. Join integration-link replacement through a transaction-aware hook inside reissue, not a later transaction. |
| Founder acceptance | `server/lib/teamInviteRedeem.ts:211-259,320-321` enforces token and matching established identity, login/account state and terms. `:379-443` atomically guards the pending-to-accepted claim and writes founder team/company membership on one database handle. Existing generic terms evidence is recorded after that transaction and is deliberately non-fatal (`:468-485`); do not mistake it for atomic sponsorship consent. This is the required sponsorship activation seam, not the unrelated investor redeem branch in `authRoutes.ts`. |
| Relationship spine | `server/db/migrations/0136_wave_c2_partner_company_relationship_spine.sql:93-115` has one `(partner_id,company_id)` row and tracked surface presence. `server/partnerWorkspaceStore.ts:31-39,2043-2045` connects attribution forward writes to the spine. `server/partnerCompanyRelationshipStore.ts:153-185` checks real `partner_organizations` and company parents and may return null after logging an orphan. Verify the spine exists rather than assuming attribution proves it. |
| Canonical standing | `server/lib/capavateCompanyStanding.ts:223-261,289-391` resolves paid annual/cancelling, then live company comped grant, else unsubscribed; excludes test-charge, inactive and invalid/ended canonical rows. `:50-68,289-290,323-326` supports configured paid grace days. `:394-396` treats paid, cancelling and comped standing as access. Reuse standing, not the legacy free-subscription label. |
| Comped ledger | `server/db/migrations/0206_wave155_comped_membership_grant.sql:58-73` defines subject, reason, grantor/time, expiry and revocation. `server/lib/compedMembershipStore.ts:157-179` checks readable expiry/liveness; `:223-305` grants and rejects `COMPED_ALREADY_GRANTED`; `:311-346` revokes without deleting. The table has no money column; sponsorship money belongs in the partner ledger, not founder subscription revenue (`0206:15-50`). |
| Round registration | `server/lib/companyEntitlement.ts:60-66,103-124,199-237,240-291` contains the single action, default-on flag, 402 membership refusal, 503 on standing error and reasoned admin bypass. `:194-197` requires caller ownership first. New access-profile checks must not be disabled by the older membership flag or bypassed merely because a caller is admin. |
| Referral pricing | `server/lib/companyReferralPricing.ts:84-98,185-242,245-258` uses accepted terms, annual cadence, tier/currency/window checks, integer minor units and a positive net checkout. It checks already-consumed benefit and open attempts; it is not an unlimited recurring renewal commission engine. `server/db/migrations/0237_company_referral_program.sql:6-67,113-137` supplies codes, bound referrals and programme audit. |
| Discount/redemption closure | `server/db/migrations/0244_pp2669_discount_redemptions_and_referral_closure.sql:14-46` supplies discount redemption and referral earning closure records. It does not itself add an ongoing sponsorship or post-year-one sharing policy. |
| Feature flags | `server/pricingModelStore.ts:48-74` stores `included`, quotas and optional `requiresMembership`; `server/lib/membership/membershipNotice.ts:89-100` reads membership-dependent services. A non-test search for `requiresMembership|featureRequiresMembership` found only those pricing/notice uses. These flags do not establish a general route-level access profile. |
| Membership notices | `server/lib/membership/membershipNotice.ts:44-75,122-160` reads configured days, standing and live pricing features. `server/lib/membership/renewalRunner.ts:75-81,119-124,140-178` targets active owner-class founders, persists per-period/channel deduplication and refuses to send unapproved guidance. `:185-201` reports skip counts through the scheduler. Extend this reader/runner for sponsored expiry; do not create competing notice thresholds. |
| Founder renewal today | `server/lib/founderBillingExtensions.ts:109-145` retires the old local card-on-file charge; `:299-300` states membership does not renew automatically. `server/subscriptionStore.ts:4-18` records hosted-checkout pending and gateway-confirmed active purchases. This proves no existing automatic renewal path here, not a claim about every provider capability. |
| Current founder price | `server/publicPricingRoutes.ts:306-350` resolves the live founder model by marketing identity, then the admin-editable platform fee, else unavailable. Neither a Narro wholesale rate nor a future regular renewal price is a code constant in this proposal. |
| Partner invoice ledger | `server/lib/partnerBillingStore.ts:1070-1106` defines invoice-line kinds `subscription`, `commission`, `spv_fee`, `adjustment`, `refund`; `:1108-1179` creates invoices/lines, with total conservation owned by database triggers. `server/db/migrations/0153_wave5_money_captable.sql:393-440` enforces those invoice kind/sign constraints. These are different from fee-schedule kinds and billing-obligation kinds. |
| Partner fee/obligation ledger | `server/lib/partnerFeeResolver.ts:19-25` lists `subscription_monthly`, `subscription_annual`, `spv_deployment`, `spv_management_per_lp_quarter`, `spv_closing_bonus`, `spv_annual_vehicle`. `server/db/connection.ts:1978-1993,2094-2101,5582-5595` defines schedules and the obligation ledger's unique `deal_ref`. `server/lib/partnerAnnualVehicleFee/job.ts:308-340` shows a full, currency-bearing, immediate-transaction obligation write. Migration 0273 is managed fees, not the origin of all partner billing. |
| Signed event pattern | `server/bridgeStore.ts:598-616` implements HMAC-SHA256 and constant-time verification. `:798-826` constructs the envelope and attempts persistence; `:855-906` handles ack, backoff and terminal failure; `:916-934` supplies replay. `server/bridgeWorker.ts:13-28,37-61,83-85` gates the Collective runtime. Reuse only the stable-event/retry concepts, not its envelope fields, default secret, one-recipient config, timing comparisons or best-effort persistence; the new minimal durable contract is below. |
| Partner browser auth | `server/lib/requirePartnerAuth.ts:47-81` resolves session identity to active team membership and active consortium-partner contact, but its contact shim reads an in-memory map and the browser context defaults missing tier to `catalyst` (`server/adminContactsStoreShim.ts:24-27`; `requirePartnerAuth.ts:67-79`). A machine principal must read active contact/tier durably, refuse missing/unknown tier, return 503 on read error and have `isAdmin=false`; never fabricate a session/user subrole. |
| Agreement gate | `server/lib/requireSignedAgreement.ts:27-71` reads the shared agreement access decision: unsigned/expired 403, unavailable 503, current/grace/unconfigured with a real prior signature allowed. Reuse this decision with the authenticated key's partner, without changing existing browser gates. |
| Shared write authority | `server/lib/roundControl.ts:16-29` implements `assertRoundControl` with durable active founder/co-founder authority on the write handle and no admin exception; `:33-55` resolves the round's real company and fails closed. Calls are present in `server/rl2780CommitAttestationRoutes.ts:97-116,394-441,615-653`, `server/lib/captableCommitV2548.ts:174,265`, `server/v2665FundedAmountReviewRoutes.ts:161`, `server/roundsStore.ts:1982`, and `server/lib/rl2780/conversionService.ts:280,427`. This is a reuse seam, not proof that every round/cap table writer already passes it. |
| Rate limiting | `server/lib/rateLimit.ts:21-31,35-39,500-510,527-555` uses durable buckets and separates quota exhaustion from store outage on auth surfaces. `server/lib/rateLimitStore.ts:182-213` exposes `durableTick(...,failClosed)`. Reuse that store in a new non-sacred adapter keyed by credential ID, with 429 plus `Retry-After`; do not change legacy limits. |
| Admin placement | `client/src/components/AppShell.tsx:300,348-369` is the exported admin registry, including Consortium Partners; `:430-449` holds Pricing & Fees deep links. `client/src/lib/adminSections.ts:87-92` supplies partner overview relationships. The existing `/admin/integrations` is a market-data provider page under Collective (`AppShell.tsx:342-344`), not this hub. |
| Founder navigation | `client/src/components/AppShell.tsx:140,158,164` exposes Cap Table, Exit Waterfall and Rounds. Keep labels/routes mounted and append lock state and explanation. Profile restrictions must not silently remove the Exit Waterfall or any other existing entry. |
| Guidance seed | `server/db/migrations/0304_mspv_w5_guidance_seed.sql:1-15` is generated, idempotent `INSERT OR IGNORE` guidance. `scripts/guidance/build_seed.mjs:562-571` allows operational approval reasons only for admin audience; `:724-728` writes mirrored SQL, manifest and client key index. New founder/partner help is draft until owner approval, not hardcoded substitute education. |
| Release/install/floor | `server/__tests__/helpers/mspvReleasePin.ts:4-7,58-63`; `server/__tests__/mspv_release_pin.test.ts:15-55`; `scripts/verify-install.mjs:48,70-74,123`; `package.json:10,14-15,24,38-41,65,71-74`; `mspv/tools/run_gates.sh:13-21`. Gates, release pins and evidence plan specifies the exact future pin treatment. |

### Corrections to the 10 November feasibility report

This register verifies the report by claim group. “Retained” means the direction is supported within the cited limits, not that a new capability is built.

| Feasibility location | Verification or correction |
|---|---|
| `FEASIBILITY_REPORT_2026-11-10.md:3,134` | Retain the report's source baseline at `26.86.0`/HEAD `4e08b3c2`, but correct its separate live-host statement: the public host now reports `26.86.0` and build SHA `a38f2fd3...`, not the report's former `26.79.0`; Live read-only findings records the direct public observation. |
| `:7,15-16` | Retain creation/invitation/attribution/relationship reuse, but qualify recovery. Existing card/referral recovery is not general API idempotency, required writes are not one overall atomic command, and optional pipeline/profile/audit outcomes can be non-fatal (`partnerPortfolioCompanyRoutes.ts:398-418,455-504,547-608,655-750`). “Only three things are the build” understates auth, authority delegation, durability, safe projection, events, documentation, sandbox and expiry work. |
| `:17,117` | Correct “nothing is created until acceptance.” The company, pending-founder membership, attribution and pending invitation precede acceptance; free-subscription provisioning is also attempted before acceptance but can fail non-fatally (`partnerPortfolioCompanyRoutes.ts:505-643`). What acceptance establishes is the real founder's claim and membership (`teamInviteRedeem.ts:379-443`); sponsorship access and wholesale billing will newly wait for it. Creation provenance is partner invitation authority, not founder consent, and existing generic terms evidence is post-commit/non-fatal (`teamInviteRedeem.ts:468-485`). |
| `:18-20` | Retain canonical standing, finite comped grants and the default-on registration paywall, with exceptions named: paid grace can be configured; an explicit flag can disable the old membership gate; admin registration bypass requires reason; the canonical standing reader excludes test charges (`capavateCompanyStanding.ts:50-68,302-326`; `companyEntitlement.ts:103-124,240-291`). None is an access-profile enforcement layer. |
| `:21-23,45` | Retain annual, positive-net referral discount and informational membership flags. Qualify the referral fallback as existing for eligible founder checkout, not a substitute for partner-paid membership; one discounted benefit/open-attempt occupancy is enforced (`companyReferralPricing.ts:185-258`). |
| `:24,41-43,51` | Correct “nothing about notices changes.” Before expiry a finite comped grant supplies its end, but after expiry `getLiveGrant` returns null; `lastPeriodEnd` is populated only from ended canonical paid rows (`compedMembershipStore.ts:364-381`; `capavateCompanyStanding.ts:291,323-326,362-391`). Thus sponsored ending notices can reuse the reader, but ended history/population and `membership.ended` need a sponsorship-backed extension; missing notice settings or unapproved guidance already suppress sends (`membershipNotice.ts:44-75`; `renewalRunner.ts:140-155`). |
| `:25,49-55,113` | Retain “no automatic renewal built.” Remove any assurance of a charge on a particular numbered day, “two clicks,” or unverified provider support; those were not proven by this code investigation. Subscription after expiry requires founder action and the live checkout price/availability, and standing can remain paid or otherwise comped instead of inevitably becoming unsubscribed (`founderBillingExtensions.ts:299-300`; `capavateCompanyStanding.ts:347-391`). |
| `:26` | Correct the taxonomy and origin. Fee-schedule kinds, invoice-line kinds and `partner_billing_entries.entry_kind` are different. The invoice core is migration 0153; 0273 adds managed fee ledgers; 0303 adds annual-vehicle configuration/currency (`0153:393-440`; `0273_mspv_w1_managed_fees.sql:1-75`; `0303_mspv_w5_annual_vehicle_fee.sql:1-33`). |
| `:27,96` | Retain signed envelope, retries and dead letters; qualify direct reuse. The current bridge is Collective-specific, signs the body containing `occurredAt` rather than a separate delivery-time replay contract, treats any 409 as ack, and writes its outbox best-effort (`bridgeStore.ts:598-616,798-826,855-906`; `bridgeWorker.ts:21-28`). A partner outbox must commit with the business change, isolate recipients, refresh delivery timestamp/signature per attempt and not treat arbitrary 409 as receipt. |
| `:28,98` | Retain absence of a general partner API-key/client-credentials path in the searched routes, but correct “every partner route” and blanket agreement claims: `requirePartnerSelf` deliberately allows some read/self-service access for inactive contacts (`requirePartnerAuth.ts:87-140`); the signed-agreement gate is specifically a write decision allowing existing-signature grace/unconfigured states (`requireSignedAgreement.ts:33-71`). |
| `:29,100` | Retain “new API docs/sandbox needed,” qualified by the recorded local searches. `AIRWALLEX_MODE=test` selects the gateway test path; it is not a partner demo tenant or email/data isolation guarantee (`paymentGatewayResolver.ts:74-110`; `server/index.ts:533-551`). |
| `:31,37,47,79,85,92,96` | External descriptions and cited vendor/blog best-practice claims are not code facts and are not relied on as authority for this build. Narro's four tier names come from the owner, while wire codes and commercial terms are unconfirmed (`api_hub/preflight/OWNER_REQUEST_VERBATIM.md:9-10`). This pre-flight does not claim to have verified Narro's public catalogue or a payment provider's stored-consent facilities. |
| `:41-43` | Correct “only one new record.” Durable plan versions, sponsorship/acceptance evidence, partner billing source linkage, expiry events and recovery are required in addition to the grant. Existing live comped grants cause `COMPED_ALREADY_GRANTED`; they must not be silently overwritten or revoked (`compedMembershipStore.ts:269-274`). |
| `:55,114` | Correct the suggestion that either ongoing referral-share choice already works unchanged. Current referral checkout is a bounded annual benefit and consumption path; a post-term recurring share needs approved basis, duration, refund and source rules plus an explicitly tested extension, or must remain unconfigured/off (`companyReferralPricing.ts:155-173,245-258`; `server/lib/companyReferralCharge.ts:492-567`). |
| `:61,65-73,133` | Retain the proposed separate profile and locked navigation. Do not equate unsubscribed with network-only; current standing is financial status, not a functional profile. The shared helper covers important write routes but requires a complete write-door inventory. Keeping documents, Collective and collaboration surfaces means retaining their existing permissions/fees, not granting all of them unconditionally (`roundControl.ts:16-55`; `AppShell.tsx:140-174`). The claimed locally saved draft is not used as proof of server enforcement or data preservation. |
| `:83-108,118,122-126` | Retain universal configuration, proposed prefix, admin placement direction, scopes, CSV and bounded waves as proposals. Add method/path and raw-body binding to signed writes; scope idempotency by partner/operation/key with a separate request digest, not body in the unique key; a changed body with the same key must conflict. Admin placement and rollout remain decisions, not shipped pages. |
| `:112` | Qualify monthly-arrears/annual-advance invoicing as an owner choice. Invoice periods exist (`partnerBillingStore.ts:1108-1135`), but that does not prove a ready sponsorship invoice aggregation/scheduling path. Wave 2 records a ledger obligation; any selected batching policy must be explicitly implemented and tested before invoicing is represented as automatic. |
| `:128-134` | Retain four tiers, embedded commercial interpretation, future live regular price and preservation of non-round functions as listed assumptions, not facts discovered in the database. Update the live version and avoid inferring Narro configuration, notice approval or agreed money from a public health check. |

## Live read-only findings and command record

### Public observations

Only unauthenticated HTTPS GETs of public health/pricing were made, initially and again during revision. No cookies, login, credentials, private endpoints, SQL, write requests or BluePrint data were used; requests were `fetch_url(url="https://capavate.com/api/healthz", cache_enabled=false)` and `fetch_url(url="https://capavate.com/api/pricing-public", cache_enabled=false)`.

| Public observation | Returned result |
|---|---|
| Health timestamp | `2026-11-12T13:17:15.928Z` ([public health response](https://capavate.com/api/healthz)). |
| Release | `version="26.86.0"`, `buildSha="a38f2fd3d1d9b6b19819f6c4661567d50211960f"`, `buildTime="2026-11-12T04:54:40.868Z"`, SHA source `BUILD_SHA_env` ([public health response](https://capavate.com/api/healthz)). |
| Process/database | `ok=true`, `dbConnected=true`, `okBasis="process_is_serving_and_getDb_succeeded"`; this is not an assertion that every subsystem is healthy ([public health response](https://capavate.com/api/healthz)). |
| Migrations | Highest applied/on disk `304/304`, pending `0`, agreement true, applied count `285`, file count `276`; do not mistake differing historical counts for new API migrations ([public health response](https://capavate.com/api/healthz)). |
| Degraded entries | Exactly `bridge_env_not_ok`, `bridge_outbound_not_configured`, `bridge_outbox_backlog`; bridge queued/backlog `1135`, email backlog `0`, overflow `0` ([public health response](https://capavate.com/api/healthz)). |
| Safety indicators | Development identity bypass inactive, disabling flag set, no bypass alarm, vault key present; none discloses or authorises reading a key ([public health response](https://capavate.com/api/healthz)). |
| Public pricing | Response `as_of="2026-11-12T13:17:34.663Z"` exposed founder annual `price_minor=84000`, currency `USD`, with monthly-equivalent display enabled; this is a point-in-time public observation, not a Narro wholesale amount, promise of a future renewal rate or inspection of private pricing rows ([public pricing response](https://capavate.com/api/pricing-public)). |
| Revision health recheck | At `2026-11-12T14:07:24.430Z`, version `26.86.0`, build SHA `a38f2fd3d1d9b6b19819f6c4661567d50211960f`, highest `304/304`, pending `0`, and the same three named degraded entries; bridge backlog/queued `1153`, email `0`, overflow `0` ([public health response](https://capavate.com/api/healthz)). |
| Revision pricing recheck | At `2026-11-12T14:08:38.267Z`, founder annual `price_minor=84000`, currency `USD`; still only a dated public observation, not a wholesale or future-price promise ([public pricing response](https://capavate.com/api/pricing-public)). |

Current founder pricing is admin-configured through the live model/platform-fee resolver, so no amount is copied into plan defaults or renewal code (`server/publicPricingRoutes.ts:306-350`). The degraded Collective bridge must not be drained, cleared, reconfigured or treated as a working partner webhook destination by this programme; its public status is a rollout warning, not permission to repair production ([public health response](https://capavate.com/api/healthz)).

### Reproducible local investigation record

The following read commands were run in `/home/user/workspace/build/capavate`. Line-numbered excerpts used throughout this document were obtained with `nl -ba <named file>` and bounded `sed -n` reads; shell output, not existing prose comments alone, established release identity and migration floor.

```text
git rev-parse HEAD
4e08b3c26f7e0a59c73435f2fa2c05f430c686bb
git branch --show-current
managed-spv
git log -1 --oneline
4e08b3c2 MSPV v26.86.0: documents as shipped (release commit a38f2fd3, tag v26.86.0 at 2274ea6b, installer 85fff9da), package record and extracted-install rehearsal logs
git status --short (initial observation)
?? api_hub/

rg --files server/db/migrations | sort | tail -8
0297_mspv_w3_operations.sql
0298_mspv_w3_guidance_seed.sql
0299_mspv_w4_filing_anchors.sql
0300_mspv_w4_partner_verification.sql
0301_mspv_w4_bank_feed.sql
0302_mspv_w4_guidance_seed.sql
0303_mspv_w5_annual_vehicle_fee.sql
0304_mspv_w5_guidance_seed.sql
```

The filenames above are the basename portion of the command's returned paths. The next available proposed number is `0305`; the proposed migration reservations are conditional on no intervening release consuming those numbers.

```text
Search: rg -n -i 'openapi|swagger|client.credentials|partner.*api.key|partner.*api_key|partner_integrations'
Corpus: authored server/client/shared source, with test, migration and generated server/public bundle paths excluded.
No matches.

Search: rg -n 'requiresMembership|featureRequiresMembership'
Corpus: server, with test paths excluded.
server/pricingModelStore.ts:56,60,61,71,72
server/lib/membership/membershipNotice.ts:18,95

Search: rg -n 'status\(429\)'
Corpus: server, with test paths excluded.
consortiumApplyStore.ts:2166; adminV25Store.ts:965; commsTiersStore.ts:1002
routes.ts:5669,5717; lib/authRoutes.ts:704
lib/rateLimit.ts:465,550,581,707; lib/mfaRoutes.ts:175,296,343
```

These searches bound absence claims to the searched source at the inspected HEAD. They do not prove that no other authentication, API specification or sandbox concept exists outside this repository, nor that existing rate-limit headers satisfy the new key contract.

No build tests or release gates were run as part of this document-only task. Historical gate output was read, not presented as a new successful run: `mspv/evidence/wave5/final/gates/SUMMARY.txt:1-16` has nonzero tsc, migration-chain, guard/guard-delta, schema-parity and prohibition-fence exits, while sacred and release pins pass; any new wave must capture and compare the actual selected base rather than claim an entirely green baseline.

A document-only check of the first revision extracted its three SQL sketches into `:memory:` with minimal referenced-parent stubs. That syntax-only result did not establish row isolation, immutable history or correct transaction behaviour; review A subsequently demonstrated weaknesses, and the revised sketches below replace that evidence rather than claim the old check proved them safe.

## Proposed design and lead decisions

### Universal configuration and company command

- **One engine:** partner names, tier codes, term, amount, currency, consent version, share terms and delivery settings are database rows. There is no `if Narro` pricing or access branch. The owner-supplied names Student, Standard, Pro and Pro Plus are draft plan labels, not verified uppercase wire codes (`api_hub/preflight/OWNER_REQUEST_VERBATIM.md:9-10`).
- **Safe extraction:** factor the existing portfolio composition into a shared command with typed outcomes and a verified actor. Preserve existing human contracts. The current command logs and succeeds after missing `company.created` provenance, and its card-recovery helper treats an unreadable audit ledger as no previous attempt (`server/partnerPortfolioCompanyRoutes.ts:303-322,718-751`). The API must not record 201 in either case: unreadable duplicate authority is 503 before creation; already-created missing provenance becomes `held/CREATION_PROVENANCE_MISSING`, retaining its known company ID. New operation/external-reference uniqueness, not that legacy helper, is API duplicate authority. Referral finalisation can also return 503 after records exist (`:645-653`); retain that hold rather than retrying creation.
- **Delegated authority:** a managing partner must authorise machine intake and attest the approved third-party-data statement before key activation. The signed API command identifies the delegated authority version/digest and external reference; its audit states machine delegation rather than falsely recording a human typed name for every call. Legal approval is a launch gate because the existing human envelope supports only typed-name/tick methods (`server/lib/wave214ThirdPartyAuthorityStore.ts:78-93`).
- **External company reference:** unique per integration environment and partner, not permission to claim an existing company. Public API v1 remains net-new intake only. O-API-15 separately considers a narrow owner-authorised Week-1 admin linker; it is not a partner linking endpoint or general backfill.
- **Referral finalisation:** the existing referral branch can return 503 `REFERRAL_FINALIZATION_PENDING` after records exist and before sending the invitation (`server/partnerPortfolioCompanyRoutes.ts:645-653`). Preserve that typed held/reconciliation outcome; no fresh company or successful API replay until the original operation is resolved.
- **Data boundary:** key supplies integration ID, mode and contact ID. The requested company must have a non-revoked/non-declined matching link, actual `companies.tenant_id` equal to the stored company tenant, and live attribution for that same contact/company. The verified spine must match the same partner/company; original invitation authority is additionally required for reissue. Unknown, foreign and revoked IDs return the same 404 body; unreadable authority returns 503. Never authorise from `tenant_boundary_id`, a body partner ID or a null spine (`server/db/connection.ts:3108-3111`; `server/lib/founderInviteAuthority.ts:49-67`; `server/partnerCompanyRelationshipStore.ts:169-185`).

### Founder lifecycle and sponsored term

- **Before acceptance:** create the company/invitation and attribution using the existing path, plus integration link and pending sponsorship with an immutable plan snapshot. Do not activate a comped grant or bill wholesale merely because an API request succeeded. No raw invitation token, claim URL, password, cookie or signing material appears in API projections, replay data or logs.
- **Consent before identity creation:** validate the exact owner-invite disclosure and requested consent choices before creating a new identity. Existing signup is an earlier separate transaction, the claim transaction is currently deferred, and owner maps to durable `co_founder` (`server/lib/teamInviteRedeem.ts:265-289,339-343,368-382,443-444`). Wave 1 changes the non-sacred claim seam to explicit `.immediate()` and writes all-tier linkage consent; Wave 2 joins the funding hook. Technical claim failure may still leave a company-less signup shell, never falsely described as access.
- **Acceptance and partner lapse:** only the rightful owner invitation can activate funding. O-API-17 recommends allowing the founder's company claim and linkage-consent receipt to complete when the partner's agreement has lapsed or is unreadable, while holding sponsorship with no grant/obligation and approved founder explanation. This is an owner decision, not an authorised fallback; technical failure within an attempted grant/obligation activation rolls back that activation transaction. Never let a partner-side problem silently block the founder's own claim.
- **Exactly one activation:** eligible activation records sponsorship consent, the existing company comped grant, its returned ID, a positive wholesale obligation, state, audit and Wave 2 event/outbox in one immediate transaction. Intentional-zero funded plans record a zero-price decision and no fake zero obligation. Confirm the grant helper shares the raw handle (`compedMembershipStore.ts:268-305`); new-identity signup is not part of this atomicity claim.
- **Clock and term:** proposed start is the server acceptance instant, end is that instant plus the plan's calendar-month term using UTC and end-of-month clamping. Narro's included year is represented as twelve calendar months, not a hardcoded number of days; this rule needs owner confirmation and leap-year/end-of-month tests. No backdating, automatic second sponsored year or overwrite of previous accepted terms.
- **Conflicts:** existing paid standing, an unrelated live comped grant, another live sponsorship, missing provenance, revoked attribution or unreadable configuration creates a named hold/refusal before activation or wholesale billing. Do not revoke, replace, shorten, back-bill or refund an existing entitlement to make a new sponsorship fit. An operator resolution needs an audited reason and a separately authorised action.
- **At term end:** expiry of the finite grant stops that grant conferring access by read time; the persisted sponsorship end remains available to notices even when standing no longer returns a live grant. An idempotent sweep records `ended` and queues `membership.ended` once; scheduler downtime cannot extend the grant or erase the end fact. Direct paid standing or an unrelated valid grant can continue access, so the notice must distinguish “partner-funded period ended” from “all access ended.”
- **Founder copy and sacred billing:** propose sponsor dates/manual-renewal explanation on non-sacred Settings, Subscribe and membership-notice surfaces, subject to O-API-13. Untouched sacred Billing renders `Free`, `Renews on` and a Cancel button for the comped projection; the backend rejects that cancellation (`client/src/pages/founder/Billing.tsx:490-527`; `server/lib/founderBillingExtensions.ts:346-347`; `sacred_baseline/SACRED_SHA256.txt:20`). Do not promise those labels/buttons are fixed without a specific owner waiver. Record the residual contradiction as a launch blocker until the owner accepts a clear non-sacred explanation or authorises the narrow sacred change.
- **Early renewal and currencies:** existing payment finalisation starts a fixed-day paid period at payment time, potentially overlapping the funded term (`server/paymentGatewayAdapter.ts:1633-1652`). O-API-12 proposes preserving unused sponsored time, but no advance-renewal CTA or checkout for an active sponsorship launches until the owner chooses and a safe implementation is reviewed. A post-commit billing-event listener is not atomic with payment finalisation and can be lost (`:537-539,1219-1221`; `server/lib/billingEvents.ts:10-16,42-54`); do not claim the review's suggested listener alone fixes this. A later approved extension needs idempotent durable provenance/reconciliation and cannot rewrite settled payment history. Wholesale and direct-retail currency are independent, with no conversion or cross-currency arithmetic.

- **Reminder destination while checkout is blocked:** the current membership notice renders a renew link (`client/src/components/founder/MembershipNoticeBanner.tsx:79,96-99`). If O-API-12 chooses the interim no-active-term-checkout rule, Wave 2 notice guidance and Subscribe must both show the exact stored included-period end date and explain that direct self-serve checkout opens when that period ends. The notice leads to an explanatory state, not a payment invitation followed by a dead-end refusal; at expiry it changes to the then-available direct-checkout action, without promising a future catalogue price. Test before, at and after the end instant, including a founder with independent paid standing.

### Company access profiles

The proposed resolver returns `baseProfile`, `effectiveProfile`, `source`, reason and upgrade actions; it does not rewrite the company's canonical standing. `full` is permission to use product functions subject to existing membership, ownership and all other gates, not a comped or paid status.

| Situation | Proposed result |
|---|---|
| Existing non-integrated company, no profile row | Legacy-compatible base `full`; existing membership/ownership rules unchanged. No bulk backfill or downgrade. |
| New integration company, selected network plan | Base `network`, including before acceptance; no management writes. Exact non-round workspace availability is O-API-14, not permission to unlock CRM, Dataroom, Reports or Messages for free. Existing unrelated company permissions remain unchanged. |
| New integration company, selected full sponsored plan | Base `full`; registered product access still requires accepted active comped grant or valid paid standing. A pending sponsorship is not membership. |
| Network base plus valid direct paid standing | Effective `full` while canonical standing is paid active/cancelling, including its configured paid grace; exclude test-charge/inactive/invalid rows. Keep base `network` so paid expiry returns to the correct partner profile. |
| Full-profile sponsorship ends | Base remains `full`, membership standing determines registration; existing information stays readable. No silent deletion or forced network conversion merely because the funded term ended. |
| Profile row missing for an integration-linked company | 503 `ACCESS_PROFILE_UNAVAILABLE` for management/registration; no inference of full from missing mapping. |
| Unknown profile, missing plan, conflicting rows or read failure | 503 for reads that need the decision and relevant writes; no permissive fallback. A known `network` write refusal is 403 `ACCESS_PROFILE_NETWORK`. |

- **Registration seam:** run ownership/tenant checks first, then access profile, then existing company entitlement. A network denial is before the membership flag or admin-bypass branch, so switching off `entitlement.roundRegistration` cannot open network access.
- **Write seams:** introduce a separate transaction-aware profile assertion composed with `assertRoundControl`, preserving its durable founder-only check and `AuthorityReadError` handling. Cover registration, price lock, funded-batch/single commits, funded amount review, funds received, close, conversions and every independently authorised round/cap table mutation discovered by the mandatory inventory. Do not grant partners or API keys a round-control scope.
- **Coverage, not one helper:** the builder must inventory relevant `app.post/put/patch/delete` routes, raw writer exports and background/admin writers before editing. Tests hit both browser routes and direct services; a shared helper being called in several files does not close other doors.
- **Client routing:** current `RequireActiveSubscription` redirects unsubscribed companies, while the new-round wizard deliberately bypasses it (`client/src/App.tsx:381-396,477-510,800-821,832-855`). Add an ownership-checked founder access-profile read contract and a profile-aware route policy in the non-sacred app, without spoofing `subscription.status='comped'`. Render network locked/read-only round/cap-table/waterfall views and an entry gate before the wizard, not just a submit refusal. Paid modules remain gated unless O-API-14 explicitly changes the boundary.
- **Unreadable grace policy:** standing currently logs and substitutes zero for unreadable/invalid grace configuration (`server/lib/capavateCompanyStanding.ts:50-68`). The new machine/profile decision must validate that policy's readable configured state before using standing and return 503 on uncertainty, without changing legacy browser fallback semantics.
- **Locked navigation:** retain Rounds and Cap Table entries, labels and routes, plus dependent management actions such as Exit Waterfall. Lock indicators and keyboard-accessible explanations lead to a read-only/upgrade state rather than removing navigation. Preserve already existing round/cap table information as read-only and preserve all non-management surfaces under their existing rules.
- **Override audit:** an effective direct-paid override is derived, not a permanent base-profile mutation. Record the paid-start/paid-end source transition once for internal audit, keyed to canonical subscription/payment intent, without changing accepted Narro terms or double-billing the partner. External `subscription.started_direct` subscriptions, event creation and dispatch are withheld until O-API-04 explicitly approves disclosure and its per-event schema/current specific consent; internal reconciliation is not permission to queue a partner event.

### Verified write-door starting inventory

This is a known starting inventory, not a signed exhaustive count. Wave 3 must add all other route/service/background mutations and prove refusals before writes.

| Door | Verified source and proposed protection |
|---|---|
| Registration, terms and close | `server/routes.ts:9747` is the registration entitlement call; insert profile enforcement before it. Terms and close use round control at `:3934-3944,10126-10129`; guard draft mutations too, not only their non-draft branch. |
| Conversion and carry-forward | `server/roundConversionRoutes.ts:69-75,294-295` and `server/roundCarryForwardRoutes.ts:1335-1341`; compose profile assertion at the actual write boundary. |
| Sacred funded writes | `server/captableCommitStore.ts:1214-1217,1339-1340,1633-1634` mounts wire-funded, funded-batch and funded-single; its wire-funded comment explicitly permits admin bypass (`:1211-1213`). Pre-register an exact-path profile gate for all callers, including admin, before these handlers; do not edit the sacred store. |
| Existing pre-registration precedent | `server/roundMathRoutes.ts:406-410` and `server/wave230dCaptableAttestationGate.ts:95-101,217-221` already require earlier registration on the same paths. The lead must prove registration order, real target resolution and no alternate direct-service bypass, not assume a later hook runs. |
| Existing important service seams | Retain all previously cited `roundControl`, commitment, funded-review, rounds-store and conversion-service assertions; add the omitted call sites above. Failure to protect an additional sacred writer still stops that path pending an owner ruling. |

### Privacy, disclosure and interim cohorts

- **DPA and applicant transfer:** O-API-18 requires approved DPA/legal-basis/notice metadata before integration activation and a per-submission notice ID, consent/evidence reference and timestamp before processing PII or sending invitation mail. The current code-derived adopted policy retains the paragraph saying third-party-controller processing is “subject to a written data processing agreement” (`client/src/lib/legalDocs.ts:43`): the default Privacy route delegates to the adopted component (`client/src/pages/Privacy.tsx:33-38`), which looks up and renders its body (`client/src/components/AdoptedLegalDocumentPage.tsx:25-29,80`). The deterministic name/date transform and body append preserve that paragraph verbatim in `LEGAL_DOCS.map(adoptDoc)` (`client/src/lib/legalDocsV2.ts:49,203-208,243-252,261,269-271`). This completes the earlier incomplete legacy-to-adopted trace and supports the business re-check RN-02 on the served-code text, not a new observation of the live rendered policy or a PIPEDA/CASL conclusion. Counsel/owner still confirms the DPA's execution, lawful basis, message classification and consent/retention requirements for all cohorts before launch.
- **All-tier disclosure consent:** the new append-only consent table records owner linkage/status-sharing consent independently of a funded sponsorship, including zero-term network plans. Token-bound decline records a terminal link state, revokes the pending invite without creating a user, suppresses resend with 409 `INVITATION_DECLINED` and starts approved PII minimisation; it is not deferred bulk deletion. Authenticated founder Settings supports later withdrawal of non-essential sharing. Dispatch rechecks current consent so queued but no-longer-permitted payloads are suppressed and audited, not sent merely because they were once queued.
- **Browser disclosure gap:** current attributed-client reads return valuation/raise, and CRM connections may return holdings (`server/partnerRoutes.ts:1799-1828`; `server/partnerWorkspaceV19Store.ts:607-624`). Those are existing gaps, not evidence of the proposed minimal boundary. Wave 1 must redact integration-originated company financial fields through a shared consent-aware projection in these and audited sibling readers. Preserve legacy-company behaviour; an owner-approved future financial-sharing choice is O-API-05. Persist the API origin marker/operation company ID before attribution becomes visible, so partial creation is protected even before the final link exists.
- **Legacy revenue-share exclusion:** integrated companies, including held/pending origin markers, must be excluded both from candidate discovery and the final legacy rev-share write transaction unless an approved integration share policy explicitly authorises a separate source. Current discovery joins portfolio companies to active paid rows and the final writer has no integration-policy exclusion (`server/lib/partnerRevShare.ts:101-150,178-201`); testing only the newer referral programme is insufficient.
- **Week-1 interim proposal, not action:** O-API-15 asks whether urgent funded companies may use the existing human Partner Workspace and an explicitly owner-authorised finite admin grant only after founder acceptance, with no implicit wholesale invoice. Recommend holding Student/Standard managed-product intake for Wave 3. A later separately approved admin linker could attach verified Week-1 provenance, existing consent/grant and actual dates without creating another company, grant or retroactive bill; no automatic live sweep, fabricated acceptance or partner-asserted ownership. Its schema/acceptance changes and review must be frozen before implementation, otherwise those cohorts remain manual.

## Proposed data model and write paths

### DDL conventions and limits

The following is the revised column/constraint/trigger sketch, not implementation or current schema. New tables are STRICT; composite foreign keys enforce the ownership links shown. Invitation existence, real tenant, active attribution, approved guidance, supported currency, exact UTC calendar validity, JSON schemas and secret-manager binding additionally require transaction-aware service validation; they are not all asserted to be SQL-enforced. Secret columns contain hashes/references only, never raw credentials.

Existing `contacts` is the partner identity, whereas the spine references `partner_organizations` (`requirePartnerAuth.ts:67-78`; migration `0136:93-99`). Setup must prove a real same-ID organisation and matching tenant/legal registration before activation, then verify the spine write succeeded. Show this prerequisite with the existing owner-entered organisation-name action, not an automatic invented organisation (`server/partnerRoutes.ts:1511-1546`; `partnerCompanyRelationshipStore.ts:169-185`). Retaining a required spine reference is conditional on that proven activation gate.

`founder_team_invitations` is lazily created, not supplied by a numbered migration (`server/partnerPortfolioCompanyRoutes.ts:101-119`). Consequently invitation identifiers below are checked by the service rather than new foreign keys to an absent fresh-install parent. Fresh, upgrade and harness paths must run the existing authoritative invitation ensure before any invitation operation and test its real columns/hash-only token storage; schema-parity's text scan alone cannot prove that.

### Wave 1: foundation

```sql
CREATE TABLE partner_integration (
  id TEXT PRIMARY KEY NOT NULL,
  partner_id TEXT NOT NULL REFERENCES contacts(id),
  partner_organization_id TEXT NOT NULL REFERENCES partner_organizations(id),
  mode TEXT NOT NULL CHECK (mode IN ('test','live')),
  tenant_boundary_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('disabled','active','suspended')),
  read_limit INTEGER NOT NULL CHECK (read_limit > 0),
  write_limit INTEGER NOT NULL CHECK (write_limit > 0),
  rate_window_seconds INTEGER NOT NULL CHECK (rate_window_seconds > 0),
  authority_guidance_id TEXT NOT NULL REFERENCES guidance_record(id),
  authority_sha256 TEXT NOT NULL CHECK (length(authority_sha256)=64),
  authority_approved_by TEXT NOT NULL,
  authority_approved_at TEXT NOT NULL,
  dpa_reference TEXT,
  dpa_sha256 TEXT CHECK (dpa_sha256 IS NULL OR length(dpa_sha256)=64),
  dpa_executed_at TEXT,
  created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  updated_at TEXT NOT NULL, updated_by TEXT NOT NULL,
  UNIQUE (partner_id, mode), UNIQUE (id, partner_id, mode),
  UNIQUE (id,partner_id),
  CHECK (partner_organization_id=partner_id),
  CHECK (status <> 'active' OR
    (dpa_reference IS NOT NULL AND dpa_sha256 IS NOT NULL AND dpa_executed_at IS NOT NULL)),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z'
    AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND authority_approved_at GLOB '????-??-??T??:??:??.???Z'
    AND (dpa_executed_at IS NULL OR dpa_executed_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE TABLE partner_integration_key (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  label TEXT NOT NULL,
  secret_hash TEXT NOT NULL,
  hash_scheme TEXT NOT NULL,
  signing_secret_ref TEXT NOT NULL UNIQUE,
  scopes_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','revoked')),
  not_before TEXT NOT NULL, expires_at TEXT,
  last_used_at TEXT,
  rotated_from_id TEXT REFERENCES partner_integration_key(id),
  revoked_at TEXT, revoked_by TEXT, revoke_reason TEXT,
  created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  UNIQUE (id,integration_id),
  FOREIGN KEY (rotated_from_id,integration_id)
    REFERENCES partner_integration_key(id,integration_id),
  CHECK (status <> 'revoked' OR
    (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND length(trim(revoked_by))>0
     AND revoke_reason IS NOT NULL AND length(trim(revoke_reason))>0)),
  CHECK (status='revoked' OR
    (revoked_at IS NULL AND revoked_by IS NULL AND revoke_reason IS NULL)),
  CHECK (not_before GLOB '????-??-??T??:??:??.???Z'
    AND created_at GLOB '????-??-??T??:??:??.???Z'
    AND (expires_at IS NULL OR expires_at GLOB '????-??-??T??:??:??.???Z')
    AND (last_used_at IS NULL OR last_used_at GLOB '????-??-??T??:??:??.???Z')
    AND (revoked_at IS NULL OR revoked_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE TABLE partner_integration_operation (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  partner_id TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('test','live')),
  operation TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_sha256 TEXT NOT NULL CHECK (length(request_sha256)=64),
  key_id TEXT NOT NULL REFERENCES partner_integration_key(id),
  state TEXT NOT NULL CHECK (state IN ('reserved','running','complete','refused','held')),
  company_id TEXT,
  response_status INTEGER,
  response_json TEXT,
  response_headers_json TEXT,
  hold_reason TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  completed_at TEXT,
  FOREIGN KEY (integration_id,partner_id,mode)
    REFERENCES partner_integration(id,partner_id,mode),
  FOREIGN KEY (key_id,integration_id)
    REFERENCES partner_integration_key(id,integration_id),
  UNIQUE (partner_id, mode, operation, idempotency_key),
  UNIQUE (id,integration_id),
  CHECK (state NOT IN ('complete','refused') OR response_status IS NOT NULL),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z'
    AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND (completed_at IS NULL OR completed_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE TABLE partner_integration_company (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  external_ref TEXT NOT NULL,
  company_id TEXT NOT NULL REFERENCES companies(id),
  company_tenant_id TEXT NOT NULL,
  relationship_id TEXT NOT NULL REFERENCES partner_company_relationship(id),
  founder_invitation_id TEXT NOT NULL,
  create_operation_id TEXT NOT NULL UNIQUE REFERENCES partner_integration_operation(id),
  state TEXT NOT NULL CHECK (state IN ('invited','accepted','declined','revoked','held')),
  transfer_notice_id TEXT NOT NULL,
  transfer_consent_at TEXT NOT NULL,
  transfer_evidence_ref TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE (integration_id, external_ref), UNIQUE (integration_id, company_id),
  UNIQUE (id,integration_id,company_id),
  FOREIGN KEY (create_operation_id,integration_id)
    REFERENCES partner_integration_operation(id,integration_id),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z'
    AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND transfer_consent_at GLOB '????-??-??T??:??:??.???Z')
) STRICT;
CREATE TABLE partner_integration_founder_consent (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  integration_company_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('linkage','status','financial','sponsorship')),
  action TEXT NOT NULL CHECK (action IN ('accepted','withdrawn','declined')),
  guidance_id TEXT NOT NULL REFERENCES guidance_record(id),
  guidance_sha256 TEXT NOT NULL CHECK (length(guidance_sha256)=64),
  actor_id TEXT,
  founder_invitation_id TEXT NOT NULL,
  supersedes_id TEXT REFERENCES partner_integration_founder_consent(id),
  created_at TEXT NOT NULL CHECK (created_at GLOB '????-??-??T??:??:??.???Z'),
  FOREIGN KEY (integration_company_id,integration_id,company_id)
    REFERENCES partner_integration_company(id,integration_id,company_id),
  FOREIGN KEY (supersedes_id,integration_id,company_id)
    REFERENCES partner_integration_founder_consent(id,integration_id,company_id),
  UNIQUE (id,integration_id,company_id)
) STRICT;
CREATE TABLE partner_integration_activity (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT REFERENCES partner_integration(id),
  key_id TEXT,
  operation_id TEXT,
  request_id TEXT NOT NULL,
  actor_kind TEXT NOT NULL CHECK
    (actor_kind IN ('integration_key','human_partner','admin','founder','invited_founder','system')),
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_kind TEXT,
  target_id TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('allowed','refused','held','replayed','failed')),
  http_status INTEGER,
  reason_code TEXT,
  request_sha256 TEXT,
  safe_detail_json TEXT NOT NULL,
  created_at TEXT NOT NULL CHECK (created_at GLOB '????-??-??T??:??:??.???Z')
) STRICT;
CREATE INDEX idx_partner_activity_recent
  ON partner_integration_activity(integration_id,created_at);
```

### Wave 2: durable partner delivery

Wave 1 uses authenticated GET for onboarding state. O-API-19 asks whether Day-1 push is essential; absent that decision, endpoint management and delivery start in Wave 2, so Wave 1 does not ship unused delivery tables or promise a webhook walkthrough. The following endpoint, endpoint-secret-version, event and delivery DDL, its integration retry-policy ALTER and all owning delivery/history triggers belong to `0307_partner_api_sponsorship.sql`, not `0305_partner_api_foundation.sql`.

```sql
ALTER TABLE partner_integration ADD COLUMN webhook_retry_policy_json TEXT;
CREATE TABLE partner_integration_webhook (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  url TEXT NOT NULL,
  active_signing_version INTEGER,
  subscribed_events_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','active','disabled')),
  verified_at TEXT,
  created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  updated_at TEXT NOT NULL, updated_by TEXT NOT NULL,
  UNIQUE (id,integration_id),
  FOREIGN KEY (id,active_signing_version)
    REFERENCES partner_integration_webhook_secret(endpoint_id,version),
  CHECK (status <> 'active' OR
    (verified_at IS NOT NULL AND active_signing_version IS NOT NULL)),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z'
    AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND (verified_at IS NULL OR verified_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE TABLE partner_integration_webhook_secret (
  endpoint_id TEXT NOT NULL,
  integration_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  secret_ref TEXT NOT NULL UNIQUE,
  verified_url TEXT NOT NULL,
  approved_by TEXT NOT NULL,
  approved_at TEXT NOT NULL CHECK (approved_at GLOB '????-??-??T??:??:??.???Z'),
  created_at TEXT NOT NULL CHECK (created_at GLOB '????-??-??T??:??:??.???Z'),
  retired_at TEXT CHECK (retired_at IS NULL OR retired_at GLOB '????-??-??T??:??:??.???Z'),
  PRIMARY KEY (endpoint_id,version),
  FOREIGN KEY (endpoint_id,integration_id)
    REFERENCES partner_integration_webhook(id,integration_id)
) STRICT;
CREATE TABLE partner_integration_event (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  event_type TEXT NOT NULL,
  source_kind TEXT NOT NULL, source_id TEXT NOT NULL,
  source_transition TEXT NOT NULL,
  envelope_json TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (integration_id,event_type,source_kind,source_id,source_transition),
  UNIQUE (id,integration_id),
  CHECK (occurred_at GLOB '????-??-??T??:??:??.???Z'
    AND created_at GLOB '????-??-??T??:??:??.???Z')
) STRICT;
CREATE TABLE partner_integration_delivery (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  event_id TEXT NOT NULL,
  endpoint_id TEXT NOT NULL REFERENCES partner_integration_webhook(id),
  signing_version INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued','delivering','delivered','dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_retry_at TEXT NOT NULL,
  lease_owner TEXT, lease_until TEXT,
  last_http_status INTEGER, last_error_code TEXT,
  delivered_at TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  FOREIGN KEY (event_id,integration_id)
    REFERENCES partner_integration_event(id,integration_id),
  FOREIGN KEY (endpoint_id,integration_id)
    REFERENCES partner_integration_webhook(id,integration_id),
  FOREIGN KEY (endpoint_id,signing_version)
    REFERENCES partner_integration_webhook_secret(endpoint_id,version),
  UNIQUE (event_id,endpoint_id),
  CHECK (next_retry_at GLOB '????-??-??T??:??:??.???Z'
    AND created_at GLOB '????-??-??T??:??:??.???Z'
    AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND (lease_until IS NULL OR lease_until GLOB '????-??-??T??:??:??.???Z')
    AND (delivered_at IS NULL OR delivered_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE INDEX idx_partner_delivery_due
  ON partner_integration_delivery(status,next_retry_at);
```

The integration's tenant boundary identifies an approved environment, not a grant of read access to every company in that tenant. Company writes/readbacks still resolve each company ID's actual tenant and partner link; service checks also prove an endpoint and delivery belong to the same integration before inserting or sending.

### Wave 2: sponsorship

```sql
CREATE TABLE partner_sponsorship_plan (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  partner_tier_code TEXT NOT NULL,
  display_name TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  status TEXT NOT NULL CHECK (status IN ('draft','active','retired')),
  access_profile TEXT NOT NULL CHECK (access_profile IN ('full','network')),
  sponsored_term_months INTEGER NOT NULL CHECK (sponsored_term_months >= 0),
  wholesale_minor INTEGER CHECK (wholesale_minor IS NULL OR wholesale_minor >= 0),
  currency TEXT,
  intentional_zero_reason TEXT,
  invoice_policy TEXT CHECK (invoice_policy IN ('monthly_arrears','annual_advance')),
  post_term_share_mode TEXT NOT NULL
    CHECK (post_term_share_mode IN ('unconfigured','none','referral')),
  post_term_share_bps INTEGER
    CHECK (post_term_share_bps IS NULL OR post_term_share_bps BETWEEN 0 AND 10000),
  post_term_share_terms_json TEXT,
  consent_guidance_id TEXT NOT NULL REFERENCES guidance_record(id),
  effective_from TEXT NOT NULL, effective_to TEXT,
  created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  UNIQUE (integration_id,partner_tier_code,version),
  UNIQUE (id,integration_id),
  UNIQUE (id,integration_id,wholesale_minor,currency),
  CHECK (currency IS NULL OR (length(currency)=3 AND currency=upper(currency))),
  CHECK (sponsored_term_months=0 OR access_profile='full'),
  CHECK (effective_to IS NULL OR effective_to > effective_from),
  CHECK (status <> 'active' OR sponsored_term_months=0 OR
    (wholesale_minor IS NOT NULL AND currency IS NOT NULL AND invoice_policy IS NOT NULL
     AND post_term_share_mode <> 'unconfigured'
     AND (wholesale_minor > 0 OR intentional_zero_reason IS NOT NULL))),
  CHECK (effective_from GLOB '????-??-??T??:??:??.???Z'
    AND created_at GLOB '????-??-??T??:??:??.???Z'
    AND (effective_to IS NULL OR effective_to GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE UNIQUE INDEX uq_partner_plan_active
  ON partner_sponsorship_plan(integration_id,partner_tier_code) WHERE status='active';
ALTER TABLE partner_integration_company
  ADD COLUMN plan_version_id TEXT REFERENCES partner_sponsorship_plan(id);
CREATE TABLE company_sponsorship (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL,
  integration_company_id TEXT NOT NULL REFERENCES partner_integration_company(id),
  company_id TEXT NOT NULL REFERENCES companies(id),
  partner_id TEXT NOT NULL REFERENCES contacts(id),
  plan_version_id TEXT NOT NULL REFERENCES partner_sponsorship_plan(id),
  terms_snapshot_json TEXT NOT NULL,
  terms_sha256 TEXT NOT NULL CHECK (length(terms_sha256)=64),
  status TEXT NOT NULL
    CHECK (status IN ('pending_acceptance','active','ended','revoked','held')),
  founder_invitation_id TEXT NOT NULL,
  founder_consent_id TEXT,
  accepted_by TEXT, accepted_at TEXT,
  accepted_consent_guidance_id TEXT REFERENCES guidance_record(id),
  accepted_consent_sha256 TEXT,
  starts_at TEXT, ends_at TEXT,
  wholesale_minor INTEGER NOT NULL CHECK (wholesale_minor >= 0),
  currency TEXT NOT NULL CHECK (length(currency)=3 AND currency=upper(currency)),
  comped_grant_id TEXT UNIQUE REFERENCES comped_membership_grant(id),
  billing_entry_id TEXT UNIQUE REFERENCES partner_billing_entries(id),
  invoice_line_id TEXT UNIQUE REFERENCES partner_invoice_line(id),
  activation_operation_id TEXT UNIQUE,
  revoked_at TEXT, revoked_by TEXT, revoke_reason TEXT,
  hold_reason TEXT,
  created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (integration_id,partner_id)
    REFERENCES partner_integration(id,partner_id),
  FOREIGN KEY (integration_company_id,integration_id,company_id)
    REFERENCES partner_integration_company(id,integration_id,company_id),
  FOREIGN KEY (plan_version_id,integration_id,wholesale_minor,currency)
    REFERENCES partner_sponsorship_plan(id,integration_id,wholesale_minor,currency),
  FOREIGN KEY (founder_consent_id,integration_id,company_id)
    REFERENCES partner_integration_founder_consent(id,integration_id,company_id),
  CHECK (status NOT IN ('active','ended') OR
    (accepted_by IS NOT NULL AND accepted_at IS NOT NULL
     AND accepted_consent_guidance_id IS NOT NULL
     AND accepted_consent_sha256 IS NOT NULL
     AND starts_at IS NOT NULL AND ends_at IS NOT NULL
     AND ends_at > starts_at AND comped_grant_id IS NOT NULL AND founder_consent_id IS NOT NULL
     AND ((wholesale_minor > 0 AND billing_entry_id IS NOT NULL)
       OR (wholesale_minor=0 AND billing_entry_id IS NULL)))),
  CHECK (status <> 'revoked' OR
    (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND length(trim(revoked_by))>0
     AND revoke_reason IS NOT NULL AND length(trim(revoke_reason))>0)),
  CHECK (status='revoked' OR
    (revoked_at IS NULL AND revoked_by IS NULL AND revoke_reason IS NULL)),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z'
    AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND (starts_at IS NULL OR starts_at GLOB '????-??-??T??:??:??.???Z')
    AND (ends_at IS NULL OR ends_at GLOB '????-??-??T??:??:??.???Z')
    AND (accepted_at IS NULL OR accepted_at GLOB '????-??-??T??:??:??.???Z')
    AND (revoked_at IS NULL OR revoked_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE UNIQUE INDEX uq_company_sponsorship_live
  ON company_sponsorship(company_id)
  WHERE status IN ('pending_acceptance','active','held');
```

Plan activation validation additionally requires a readable supported currency, complete wholesale amount and invoice policy for a funded term, approved exact consent version, an intentional-zero reason for zero, and either a fully approved share policy or explicit `none`. Validate effective dates and refuse overlapping active versions for the same integration/tier; an ambiguous plan never falls back to a guessed newest row. Null/unconfigured is not zero/free/no share. A zero-term network enrolment uses the integration-company plan link and profile, not a fake zero-length comped grant or wholesale invoice.

Active/accepted plan versions are immutable; a sponsorship's plan, snapshot/hash, amount, currency and creation identity are immutable from insertion, including while pending. Pending tier changes must atomically revoke the old pending row with actor/time and an explicit supersession reason, insert a new pending row and update the current plan link with audit correlation to both sponsorship IDs. The one-live-sponsorship index remains enforced throughout, and acceptance compares the displayed sponsorship ID/hash with the current stored row in the same transaction; stale or revoked terms refuse. Pending invitation reissue may replace only the invitation ID and its operational metadata, not that snapshot. Accepted changes still require a separately approved transition; no deletion of historical versions, grants, obligations, events or consent evidence is allowed. The trigger sketch below supplies these SQL rules, while delivery status/key usage stay deliberately mutable. Pending plan-link changes need same-integration validation in the triggers as well as service checks because SQLite cannot add a composite foreign key through this single-column ALTER.

The new positive billing obligation kind is `sponsored_membership`, with `deal_ref='sponsorship:<id>:activation'`, `amount_funded_minor=0`, actual partner tier in `tier_at_funding`, `commission_pct=0`, wholesale amount in existing `commission_minor`, `status='pending'`, `paid_at=NULL`, `spv_fund_id=NULL`, `fee_schedule_id=NULL`, `computed_via='sponsorship_plan'`, explicit currency/time. This is owed by the partner, not founder MRR or partner earnings. Do not preserve the current broad admin filter unchanged: exclude sponsorship from legacy commission totals and add separately labelled receivables by currency. The `computed_via` string is only a stored sponsorship provenance label on rows excluded by the named legacy readers below; never pass it into `partnerFeeResolver` or widen its three-value `ComputedVia` union (`server/lib/partnerFeeResolver.ts:27-28`). The sponsorship adapter uses its own provenance type and already-approved plan money, not that resolver.

Do not add a seventh partner fee-schedule kind as a second source of sponsorship price. Wholesale price is the immutable plan version, while the existing six schedule kinds remain unchanged (`server/lib/partnerFeeResolver.ts:19-25`); invoice lines retain kind `subscription` for the sponsored membership with an explicit sponsorship description/source reference, preserving the existing five-kind invoice constraint (`partnerBillingStore.ts:1070-1106`; migration `0153:420-436`). Wave 2 must add a guarded adapter that links exactly one currency-matched obligation to one invoice line and tests repeated aggregation; automatic invoice scheduling remains blocked until the owner chooses cadence.

`invoice_line_id` is initially null and is set only after the linked line is durable. Creating an obligation is not collecting money, issuing an invoice, marking paid or automatically debiting a partner; settlement stays in the existing authorised billing workflow, with corrections through existing adjustment/refund paths rather than deleting an obligation.

### Wave 3: access profile

```sql
CREATE TABLE company_access_profile (
  company_id TEXT PRIMARY KEY NOT NULL REFERENCES companies(id),
  base_profile TEXT NOT NULL CHECK (base_profile IN ('full','network')),
  source_kind TEXT NOT NULL CHECK (source_kind IN ('partner_plan','admin')),
  integration_id TEXT REFERENCES partner_integration(id),
  integration_company_id TEXT REFERENCES partner_integration_company(id),
  plan_version_id TEXT REFERENCES partner_sponsorship_plan(id),
  version INTEGER NOT NULL CHECK (version > 0),
  reason TEXT NOT NULL,
  set_at TEXT NOT NULL CHECK (set_at GLOB '????-??-??T??:??:??.???Z'),
  set_by TEXT NOT NULL,
  CHECK (source_kind <> 'partner_plan' OR
    (integration_id IS NOT NULL AND integration_company_id IS NOT NULL AND plan_version_id IS NOT NULL)),
  CHECK ((integration_id IS NULL AND integration_company_id IS NULL AND plan_version_id IS NULL)
    OR (integration_id IS NOT NULL AND integration_company_id IS NOT NULL AND plan_version_id IS NOT NULL)),
  FOREIGN KEY (integration_company_id,integration_id,company_id)
    REFERENCES partner_integration_company(id,integration_id,company_id),
  FOREIGN KEY (plan_version_id,integration_id)
    REFERENCES partner_sponsorship_plan(id,integration_id)
) STRICT;
```

There is no stored `effective_full` boolean to become stale. Every base-profile transition writes an immutable activity row containing old/new versions, reason, plan and actor in the same transaction; direct-paid override transitions are audited against the canonical paid source and deduplicated through event source keys. New integration create plus its initial profile must commit together in Wave 3; a partially created integration company is held, never given default full.

### Constraint and history trigger sketch

Each trigger ships with its owning table/wave: foundation/key/operation/link/consent/activity triggers in `0305_partner_api_foundation.sql`; endpoint/secret/event/delivery, plan and sponsorship triggers plus plan-link triggers after the ALTER in `0307_partner_api_sponsorship.sql`; profile triggers in `0309_partner_api_access_profiles.sql`. This combined reading sketch is split at those ownership boundaries for actual migrations, not copied wholesale into Wave 1. There is no delete/retention shortcut through these tables: approved PII minimisation affects referenced source PII or explicitly redactable response bodies, not accepted financial/consent history.

```sql
CREATE TRIGGER partner_activity_no_update BEFORE UPDATE ON partner_integration_activity
BEGIN SELECT RAISE(ABORT,'PARTNER_ACTIVITY_IMMUTABLE'); END;
CREATE TRIGGER partner_activity_no_delete BEFORE DELETE ON partner_integration_activity
BEGIN SELECT RAISE(ABORT,'PARTNER_ACTIVITY_NO_DELETE'); END;
CREATE TRIGGER partner_event_no_update BEFORE UPDATE ON partner_integration_event
BEGIN SELECT RAISE(ABORT,'PARTNER_EVENT_IMMUTABLE'); END;
CREATE TRIGGER partner_event_no_delete BEFORE DELETE ON partner_integration_event
BEGIN SELECT RAISE(ABORT,'PARTNER_EVENT_NO_DELETE'); END;
CREATE TRIGGER partner_consent_no_update BEFORE UPDATE ON partner_integration_founder_consent
BEGIN SELECT RAISE(ABORT,'PARTNER_CONSENT_IMMUTABLE'); END;
CREATE TRIGGER partner_consent_no_delete BEFORE DELETE ON partner_integration_founder_consent
BEGIN SELECT RAISE(ABORT,'PARTNER_CONSENT_NO_DELETE'); END;
CREATE TRIGGER partner_operation_no_delete BEFORE DELETE ON partner_integration_operation
BEGIN SELECT RAISE(ABORT,'PARTNER_OPERATION_NO_DELETE'); END;
CREATE TRIGGER partner_operation_identity_immutable BEFORE UPDATE ON partner_integration_operation
WHEN NEW.id IS NOT OLD.id OR NEW.integration_id IS NOT OLD.integration_id
 OR NEW.partner_id IS NOT OLD.partner_id OR NEW.mode IS NOT OLD.mode
 OR NEW.operation IS NOT OLD.operation OR NEW.idempotency_key IS NOT OLD.idempotency_key
 OR NEW.request_sha256 IS NOT OLD.request_sha256 OR NEW.key_id IS NOT OLD.key_id
 OR NEW.created_at IS NOT OLD.created_at
 OR (OLD.state IN ('complete','refused') AND NEW.state IS NOT OLD.state)
BEGIN SELECT RAISE(ABORT,'PARTNER_OPERATION_IDENTITY_IMMUTABLE'); END;
CREATE TRIGGER partner_operation_response_immutable BEFORE UPDATE ON partner_integration_operation
WHEN OLD.state IN ('complete','refused')
 AND (NEW.response_status IS NOT OLD.response_status
 OR NEW.response_headers_json IS NOT OLD.response_headers_json
 OR NEW.company_id IS NOT OLD.company_id OR NEW.completed_at IS NOT OLD.completed_at
 OR (NEW.response_json IS NOT OLD.response_json AND NEW.response_json IS NOT NULL))
BEGIN SELECT RAISE(ABORT,'PARTNER_OPERATION_RESPONSE_IMMUTABLE'); END;
CREATE TRIGGER partner_key_identity_immutable BEFORE UPDATE ON partner_integration_key
WHEN NEW.id IS NOT OLD.id OR NEW.integration_id IS NOT OLD.integration_id
 OR NEW.secret_hash IS NOT OLD.secret_hash OR NEW.hash_scheme IS NOT OLD.hash_scheme
 OR NEW.signing_secret_ref IS NOT OLD.signing_secret_ref
 OR NEW.rotated_from_id IS NOT OLD.rotated_from_id
 OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
 OR (OLD.status='revoked' AND
   (NEW.revoked_at IS NOT OLD.revoked_at OR NEW.revoked_by IS NOT OLD.revoked_by
    OR NEW.revoke_reason IS NOT OLD.revoke_reason))
BEGIN SELECT RAISE(ABORT,'PARTNER_KEY_IDENTITY_IMMUTABLE'); END;
CREATE TRIGGER partner_key_status_forward BEFORE UPDATE OF status ON partner_integration_key
WHEN (OLD.status='active' AND NEW.status NOT IN ('active','revoked'))
 OR (OLD.status='revoked' AND NEW.status <> 'revoked')
BEGIN SELECT RAISE(ABORT,'PARTNER_KEY_STATUS_REVERSED'); END;
CREATE TRIGGER partner_plan_no_delete BEFORE DELETE ON partner_sponsorship_plan
BEGIN SELECT RAISE(ABORT,'PARTNER_PLAN_NO_DELETE'); END;
CREATE TRIGGER partner_plan_status_forward BEFORE UPDATE OF status ON partner_sponsorship_plan
WHEN (OLD.status='active' AND NEW.status NOT IN ('active','retired'))
 OR (OLD.status='retired' AND NEW.status <> 'retired')
BEGIN SELECT RAISE(ABORT,'PARTNER_PLAN_STATUS_REVERSED'); END;
CREATE TRIGGER partner_plan_terms_immutable BEFORE UPDATE ON partner_sponsorship_plan
WHEN (OLD.status IN ('active','retired')
 OR EXISTS(SELECT 1 FROM company_sponsorship WHERE plan_version_id=OLD.id))
 AND (NEW.id IS NOT OLD.id OR NEW.integration_id IS NOT OLD.integration_id
 OR NEW.partner_tier_code IS NOT OLD.partner_tier_code OR NEW.version IS NOT OLD.version
 OR NEW.display_name IS NOT OLD.display_name OR NEW.access_profile IS NOT OLD.access_profile
 OR NEW.sponsored_term_months IS NOT OLD.sponsored_term_months
 OR NEW.wholesale_minor IS NOT OLD.wholesale_minor OR NEW.currency IS NOT OLD.currency
 OR NEW.intentional_zero_reason IS NOT OLD.intentional_zero_reason
 OR NEW.invoice_policy IS NOT OLD.invoice_policy
 OR NEW.post_term_share_mode IS NOT OLD.post_term_share_mode
 OR NEW.post_term_share_bps IS NOT OLD.post_term_share_bps
 OR NEW.post_term_share_terms_json IS NOT OLD.post_term_share_terms_json
 OR NEW.consent_guidance_id IS NOT OLD.consent_guidance_id
 OR NEW.effective_from IS NOT OLD.effective_from OR NEW.effective_to IS NOT OLD.effective_to
 OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by)
BEGIN SELECT RAISE(ABORT,'PARTNER_PLAN_TERMS_IMMUTABLE'); END;
CREATE TRIGGER partner_link_no_delete BEFORE DELETE ON partner_integration_company
BEGIN SELECT RAISE(ABORT,'PARTNER_LINK_NO_DELETE'); END;
CREATE TRIGGER partner_link_state_forward BEFORE UPDATE OF state ON partner_integration_company
WHEN (OLD.state IN ('declined','revoked') AND NEW.state IS NOT OLD.state)
 OR (OLD.state='accepted' AND NEW.state NOT IN ('accepted','revoked'))
BEGIN SELECT RAISE(ABORT,'PARTNER_LINK_STATE_REVERSED'); END;
CREATE TRIGGER partner_link_identity_immutable BEFORE UPDATE ON partner_integration_company
WHEN NEW.id IS NOT OLD.id OR NEW.integration_id IS NOT OLD.integration_id
 OR NEW.external_ref IS NOT OLD.external_ref OR NEW.company_id IS NOT OLD.company_id
 OR NEW.company_tenant_id IS NOT OLD.company_tenant_id
 OR NEW.relationship_id IS NOT OLD.relationship_id
 OR NEW.create_operation_id IS NOT OLD.create_operation_id
 OR NEW.transfer_notice_id IS NOT OLD.transfer_notice_id
 OR NEW.transfer_consent_at IS NOT OLD.transfer_consent_at
 OR NEW.transfer_evidence_ref IS NOT OLD.transfer_evidence_ref
BEGIN SELECT RAISE(ABORT,'PARTNER_LINK_IDENTITY_IMMUTABLE'); END;
CREATE TRIGGER partner_link_plan_insert BEFORE INSERT ON partner_integration_company
WHEN NEW.plan_version_id IS NOT NULL AND NOT EXISTS
 (SELECT 1 FROM partner_sponsorship_plan
   WHERE id=NEW.plan_version_id AND integration_id=NEW.integration_id)
BEGIN SELECT RAISE(ABORT,'PARTNER_LINK_PLAN_MISMATCH'); END;
CREATE TRIGGER partner_link_plan_update BEFORE UPDATE OF plan_version_id ON partner_integration_company
WHEN NEW.plan_version_id IS NOT NULL AND NOT EXISTS
 (SELECT 1 FROM partner_sponsorship_plan
   WHERE id=NEW.plan_version_id AND integration_id=NEW.integration_id)
BEGIN SELECT RAISE(ABORT,'PARTNER_LINK_PLAN_MISMATCH'); END;
CREATE TRIGGER sponsorship_no_delete BEFORE DELETE ON company_sponsorship
BEGIN SELECT RAISE(ABORT,'SPONSORSHIP_NO_DELETE'); END;
CREATE TRIGGER sponsorship_status_forward BEFORE UPDATE OF status ON company_sponsorship
WHEN (OLD.status IN ('ended','revoked') AND NEW.status IS NOT OLD.status)
 OR (OLD.status='active' AND NEW.status NOT IN ('active','ended','revoked'))
 OR (OLD.status IN ('pending_acceptance','held') AND NEW.status='ended')
BEGIN SELECT RAISE(ABORT,'SPONSORSHIP_STATUS_REVERSED'); END;
CREATE TRIGGER sponsorship_snapshot_immutable BEFORE UPDATE ON company_sponsorship
WHEN NEW.id IS NOT OLD.id OR NEW.integration_id IS NOT OLD.integration_id
 OR NEW.integration_company_id IS NOT OLD.integration_company_id
 OR NEW.company_id IS NOT OLD.company_id OR NEW.partner_id IS NOT OLD.partner_id
 OR NEW.plan_version_id IS NOT OLD.plan_version_id
 OR NEW.terms_snapshot_json IS NOT OLD.terms_snapshot_json
 OR NEW.terms_sha256 IS NOT OLD.terms_sha256
 OR NEW.wholesale_minor IS NOT OLD.wholesale_minor OR NEW.currency IS NOT OLD.currency
 OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
 OR (OLD.status='revoked' AND
   (NEW.revoked_at IS NOT OLD.revoked_at OR NEW.revoked_by IS NOT OLD.revoked_by
    OR NEW.revoke_reason IS NOT OLD.revoke_reason))
BEGIN SELECT RAISE(ABORT,'SPONSORSHIP_SNAPSHOT_IMMUTABLE'); END;
CREATE TRIGGER sponsorship_terms_immutable BEFORE UPDATE ON company_sponsorship
WHEN OLD.accepted_at IS NOT NULL AND
 (NEW.id IS NOT OLD.id OR NEW.integration_id IS NOT OLD.integration_id
 OR NEW.integration_company_id IS NOT OLD.integration_company_id
 OR NEW.company_id IS NOT OLD.company_id OR NEW.partner_id IS NOT OLD.partner_id
 OR NEW.plan_version_id IS NOT OLD.plan_version_id
 OR NEW.terms_snapshot_json IS NOT OLD.terms_snapshot_json
 OR NEW.terms_sha256 IS NOT OLD.terms_sha256
 OR NEW.founder_invitation_id IS NOT OLD.founder_invitation_id
 OR NEW.founder_consent_id IS NOT OLD.founder_consent_id
 OR NEW.accepted_by IS NOT OLD.accepted_by OR NEW.accepted_at IS NOT OLD.accepted_at
 OR NEW.accepted_consent_guidance_id IS NOT OLD.accepted_consent_guidance_id
 OR NEW.accepted_consent_sha256 IS NOT OLD.accepted_consent_sha256
 OR NEW.starts_at IS NOT OLD.starts_at OR NEW.ends_at IS NOT OLD.ends_at
 OR NEW.wholesale_minor IS NOT OLD.wholesale_minor OR NEW.currency IS NOT OLD.currency
 OR NEW.comped_grant_id IS NOT OLD.comped_grant_id
 OR NEW.billing_entry_id IS NOT OLD.billing_entry_id
 OR NEW.activation_operation_id IS NOT OLD.activation_operation_id
 OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
 OR (OLD.invoice_line_id IS NOT NULL AND NEW.invoice_line_id IS NOT OLD.invoice_line_id))
BEGIN SELECT RAISE(ABORT,'SPONSORSHIP_TERMS_IMMUTABLE'); END;
CREATE TRIGGER partner_webhook_secret_no_delete BEFORE DELETE ON partner_integration_webhook_secret
BEGIN SELECT RAISE(ABORT,'PARTNER_WEBHOOK_SECRET_NO_DELETE'); END;
CREATE TRIGGER partner_webhook_secret_identity_immutable BEFORE UPDATE ON partner_integration_webhook_secret
WHEN NEW.endpoint_id IS NOT OLD.endpoint_id OR NEW.integration_id IS NOT OLD.integration_id
 OR NEW.version IS NOT OLD.version OR NEW.secret_ref IS NOT OLD.secret_ref
 OR NEW.verified_url IS NOT OLD.verified_url OR NEW.approved_by IS NOT OLD.approved_by
 OR NEW.approved_at IS NOT OLD.approved_at
 OR NEW.created_at IS NOT OLD.created_at
BEGIN SELECT RAISE(ABORT,'PARTNER_WEBHOOK_SECRET_IMMUTABLE'); END;
CREATE TRIGGER partner_profile_no_delete BEFORE DELETE ON company_access_profile
BEGIN SELECT RAISE(ABORT,'PARTNER_PROFILE_NO_DELETE'); END;
CREATE TRIGGER partner_profile_version BEFORE UPDATE ON company_access_profile
WHEN NEW.company_id IS NOT OLD.company_id OR NEW.version <> OLD.version+1
 OR length(trim(NEW.reason))=0
BEGIN SELECT RAISE(ABORT,'PARTNER_PROFILE_VERSION_REQUIRED'); END;
```

The one-active-version index deliberately chooses the simpler rule “retire the previous active version before activating its successor”, rather than permitting multiple future-active rows with overlapping intervals. Service validation proves actual calendar dates, active-version effective window, receipt ownership/scope and the entire immutable snapshot hash; no SQL sketch is claimed to prove approved legal wording or a cryptographic digest.

### Money-reader and service-period contract

| Existing reader/writer | Wave 2 required treatment |
|---|---|
| Admin P&L and mark-paid | `server/lib/partnerFeeAdminRoutes.ts:474,563-587,629-639` currently admits the new kind and sums the generic money column. Exclude it from legacy totals, show separately labelled receivables/payables by currency without netting, and route its settlement through invoice/receipt reconciliation rather than a generic unchecked mark-paid action. Preserve all old rows and explain their existing direction. |
| Partner billing and labels | `server/lib/partnerSelfServiceRoutes.ts:336-340` omits the new kind; add a separate authenticated own-partner sponsorship-obligation read and a read-only section on existing partner Billing, with pending/invoiced/paid state, service dates, amount/currency and invoice reference. Add the admin label where absent (`client/src/pages/admin/PartnerPL.tsx:81-88`), never substitute an earnings label. |
| Referral payouts and program closure | Keep the referral-only filters in `server/partnerConsortiumRoutes.ts:315-319,483-504` and deployment-only count in `server/lib/partnerDeploymentFeeObligations.ts:186-189`. Preserve the program/legacy no-double-earning checks (`server/lib/companyReferralEarnings.ts:430-443`); sponsorship must not enter either payout stream. |
| Legacy rev-share | Retain the Wave 1 integration exclusion at discovery and final locked write (`server/lib/partnerRevShare.ts:101-150,178-201`), including held markers/direct upgrades before or after sponsorship. Only a separately approved integration share source may add eligibility; `none`/`unconfigured` never fall through to contact-level rev-share. |
| Currency and standing rollup | Always pass verified obligation currency to invoices; do not rely on `partnerBillingStore.ts:1129`, migration `0153:398` or `publicPricingRoutes.ts:347` USD defaults. Standing's paid ARR excludes comps (`server/lib/capavateCompanyStanding.ts:448-465`); leave that definition intact and add a separately named sponsored contract/service-period schedule joined to recorded starts/ends. |

No generic “wholesale ARR” or ratably earned accounting revenue is asserted from a finite one-year obligation. O-API-20 asks for the accountant-approved service-period allocation, recognition and reporting definitions; until then show recorded contracted/billed/collected amounts and dates by currency, not a fabricated recurring-revenue measure or financial recognition journal.

### Complete write-path register

| Write path | Allowed writes and failure policy |
|---|---|
| Admin setup | Insert/update integration configuration after active-partner, environment and authority checks; key provision/rotation/revoke writes only hash/reference/scopes/state and audit. Secret issuance is runtime-only and never appears in repository files. Missing required config keeps integration disabled. |
| Human intake / deferred CSV | Existing single-company subrole, agreement and typed-name authority remain unchanged. No CSV build is commissioned; O-API-16 and its safety contract apply only after a separate approval. |
| API intake | Authenticate key and scope, validate signature, agreement and request, reserve operation, then persist/reconcile canonical creation plus integration link and safe stored response. Existing optional pipeline failure is returned as an explicit warning. Unknown partial durable state becomes `held`; never release a key so it can create a second company. |
| Invitation resend | Validate original creation authority and current pending invite, explicitly reissue via existing service, update link/pending sponsorship to the replacement invite ID in transaction and audit; do not activate or bill. Delivery occurs after durable command commit. |
| Founder acceptance | Validate disclosures before new signup, record all-tier linkage receipt with rightful-owner claim, then eligible funded activation atomically writes grant, positive obligation, audit/outbox. O-API-17 determines the explicit claim-complete/funding-held branch for partner lapse; unrelated team invites are unchanged. |
| Tier update | Resolve an effective plan version for that same partner and compare expected company/profile version. Supersede pending sponsorship terms only by reasoned revoke plus a new pending row and current-link update in one immediate transaction, retaining old ID/hash and live uniqueness; never edit the pending snapshot. Network-to-full funded upgrade requires founder confirmation of current displayed ID/hash and a new eligible sponsorship; an existing accepted term is not restarted on every PATCH. Downgrade/cancellation has no automatic refund or deletion and cannot defeat a direct-paid override. |
| Cancellation or funded-tier replacement | Until the owner approves timing and commercial effects, refuse the change without mutating the existing term/grant. Under an approved rule, verify the stored grant ID belongs to this sponsorship, revoke only that grant through the existing store, and atomically record revoked status, reason, approved profile transition, operation/audit and safe event. Never revoke an unrelated grant or direct paid subscription. A still-active term cannot be replaced by inserting around the live-sponsorship unique index; finish an explicitly approved transition first, and do not infer a credit or restart the clock. |
| Expiry sweep | Reads recorded term and current canonical standing; records terminal sponsorship transition, deduplicated ended event and audit. It does not extend grants, charge money or rewrite historical acceptance. |
| Direct founder checkout | Existing hosted checkout remains the paid writer. A post-commit observer plus durable canonical-source reconciliation records direct-start internally once in Wave 2; no external direct-start event/subscription/emission until O-API-04 approves it. Effective-profile/override audit starts only in Wave 3. Active-sponsored advance purchase stays blocked until O-API-12 is resolved and implemented safely, with the explanatory notice/Subscribe state above; never infer success from redirect, intent or partner claim. |
| Invoice grouping/settlement | Existing authorised billing service plus sponsorship adapter; currency match, unique source, exact money and audit are mandatory. Missing commercial policy leaves obligations pending and visibly uninvoiced, not silently waived. |
| Webhook setup/replay | Verify allowed HTTPS endpoint, environment and subscriptions before activation; rotate secret version by reference, audit replays. Admin replay resets a delivery attempt state, never creates a second business event. |
| Delivery worker | Atomically claim due delivery lease, validate endpoint ownership/address again, sign/send, persist result/backoff/DLQ and attempt audit. Failed storage or unavailable secret cannot be represented as delivered. |
| Access-profile changes | Authorised plan transition/admin reason plus optimistic version check; write profile and audit together. Permission refusal or read error changes neither business record nor cap table ledger. |

For durable business mutations, inability to write required operation/audit/outbox state refuses or rolls back the transaction; it does not log-and-succeed. Pre-authentication failures use a bounded redacted security log when no verified integration can be attributed, rather than trust a caller-supplied partner ID or raw Authorization value.

Every authenticated API call, including denied requests, replay and reads, records redacted request ID, key, action, outcome, target and operation/idempotency correlation in activity before responding. Read failure to persist required activity returns a visible 503 rather than silently promising a complete log; financial/business mutations retain the stronger same-transaction audit rule above.

## Proposed endpoints and contract

### Partner-facing API

The common prefix is `/api/v1/partner-integrations/`. New routes derive partner/mode from the verified key and do not accept a partner ID as authority.

| Method and suffix | Scope | Wave and response boundary |
|---|---|---|
| `GET /plans` | `companies:read` | Wave 2: effective public tier codes, access profile and funded term/consent version only; no wholesale price, internal share terms or admin notes. |
| `POST /companies` | `companies:write` | Wave 1: validated company/founder details plus required `externalRef`, idempotency key and delegated-authority reference; safe company ID/invitation delivery status and warnings. Wave 2 adds `partnerTierCode` and pending sponsorship; Wave 3 enforces its profile. Reject commercial fields before that wave rather than ignore them. |
| `GET /companies/{id}` | `companies:read` | Wave 1 onboarding; approved membership projection in Wave 2/profile in Wave 3. `declined` requires the new persisted decline, not an invented existing state. No raw invite/token/email lists. |
| `POST /companies/{id}/invitation/resend` | `invitations:resend` | Wave 1: separate sensitive scope, original authority, founder-decline suppression and new key per requested resend; same key replays safely. |
| `PATCH /companies/{id}/sponsorship` | `sponsorships:write` | Wave 2/3: tier change or cancellation request with expected version, immutable plan reference and reason. Returns applied/pending-founder-confirmation/held status, never rewrites active term economics in place. |
| `GET /webhook-endpoints` | `webhooks:manage` | Wave 2 unless O-API-19 changes sequencing: own endpoint metadata only, no secrets. |
| `POST /webhook-endpoints` | `webhooks:manage` | Wave 2: request a pending destination; only authenticated admin verification may activate it. Mandatory idempotency key. |
| `PATCH /webhook-endpoints/{id}` | `webhooks:manage` | Wave 2: pending destination/subscription changes or disable, never partner activation. Mandatory idempotency key; foreign endpoint IDs return 404. |

Every POST/PATCH and any future PUT/DELETE in this table requires `Idempotency-Key`, not just company creation. Admin-session proposals under `/api/admin/partner-integrations/:integrationId` are POST `/keys`, POST `/keys/:keyId/rotate`, POST `/keys/:keyId/revoke`, PATCH `/keys/:keyId/scopes`, POST `/webhook-endpoints/:endpointId/activate` and POST `/deliveries/:deliveryId/replay`; each requires `requireAdmin`, a reason, exact integration ownership and same-transaction audit (`server/lib/authMiddleware.ts:77-87`). Partner keys cannot reach them or expand their own scopes.

Founder-only proposed surfaces are GET `/api/founder/company-access-profile` and POST `/api/founder/partner-consents/:linkId/withdraw`; each requires actual founder ownership without an admin-shaped machine bypass. GET `/api/partner/me/sponsored-memberships` is instead a browser-partner-only read of its own obligations. All are excluded from partner OpenAPI. Separate exact-method token-bound POST `/api/partner-invitation/decline` accepts no company/partner authority from a body and reveals no invitation details; it is not a public-prefix exemption or key call.

### Status and schema rules

- **Success:** a new create normally returns 201; `complete` and terminal `refused` retry return stored allowlisted status/body/headers. Allowed stored headers are `Content-Type`, `X-Request-Id` and the documented non-sensitive replay marker only; no `Location` or `Set-Cookie`.
- **Caller failures:** 400 invalid schema/missing idempotency key; 401 missing/invalid/revoked/expired credential or write signature; 403 insufficient scope, inactive integration/partner, known network profile or unsigned/expired agreement, except only the exact lapsed-read exception if O-API-17 approves it; 404 foreign/unowned resource; 409 same idempotency key with changed request, external-ref conflict or stale version; 429 exhausted quota with `Retry-After`.
- **Operation states:** `reserved/running` returns 409 `OPERATION_IN_PROGRESS` plus configured Retry-After without executing again; `held` returns 503 `OPERATION_HELD` and never auto-reexecutes; deterministically refused operations persist `refused` with their safe 4xx response. A retired response body returns 410 `IDEMPOTENCY_RESPONSE_RETIRED`; tombstone/uniqueness remains.
- **Unavailable state:** 503 for database/auth/agreement/rate-store/profile/authority/secret uncertainty, stable reason/request ID, no SQL/error message/signature input/PII. Signature/parser/store errors are caught locally before the global handler that logs an error and returns its message (`server/index.ts:405-429`).
- **Documentation:** route request/response/error schemas are the single input for validation and generated OpenAPI 3.1. Describe API-key auth and HMAC headers/canonical bytes, five-minute clock rule, scopes, quota headers, idempotency conflicts, all response states and webhook schemas; HMAC uses documented security/header extensions rather than pretending to be a built-in OAuth grant. Schema generation/check, unknown-field rejection, response allowlist and changelog/deprecation-date tests gate merge.

### Admin placement and deferred CSV

- **Partner integrations:** propose `/admin/partner-integrations`, appended under Consortium Partners, with partner selection, mode/status, credential metadata, endpoint subscriptions, delivery status and redacted activity. This is not a rename or replacement of `/admin/integrations` (`AppShell.tsx:342-344,348-369`).
- **Sponsorship plans:** propose `/admin/fees/sponsorship-plans` as a deep link into a new tab of the existing `/admin/fees` console, with source/provenance, version, effective dates, zero/unpriced distinction, approval and commercial fields. Add links from the partner hub and overview; do not build a second pricing console (`AppShell.tsx:441-449`; `client/src/lib/adminSections.ts:87-92`).
- **CSV decision:** no importer, new button or CSV test build in the planned waves. If O-API-16 later approves it, append rather than replace the single-company form, with preview, stable per-row operations, explicit row/file limits and results.
- **Conditional CSV safety contract:** reject partner ID, tenant ID and existing company ID columns; use only the authenticated session partner and persist per-new-company third-party authority plus applicant notice/evidence, not a batch tick. Reject formula-leading values at intake and escape result exports; do not silently alter company legal names. Preview reveals no cross-partner email/account existence. Unsupported tier/price columns are refused, not discarded. Preview writes/sends nothing; approved per-row retry cannot create a second company.

## Authentication, security and event delivery

### Key authentication and signed writes

- **Mount and transport seam:** `applyRouteGuards` currently browser-authenticates the new prefix and its existing public-prefix matcher is `startsWith` (`server/lib/applyRouteGuards.ts:122-161`). Lead adds a dedicated segment-exact key-auth branch matching only `/api/v1/partner-integrations` plus `/`, with a terminal key-only 404 for unmatched suffixes; do not add a loose public prefix. A session cookie alone is insufficient, a key never authenticates browser/admin routes, and look-alike, encoded-slash, duplicate-slash and non-canonical paths are refused.
- **Parser and origin order:** lead mounts a partner-only size-bounded JSON transport before the global parsers, with `inflate=false`, exact raw Buffer capture, JSON/UTF-8 only, no compression and locally sanitised parse errors. Exclude those exact paths from subsequent global parsing without changing Wish/KYC routes; current global parser captures bytes but inflates by default (`server/lib/kycUploadTransport.ts:19-29`; `server/index.ts:108-110`). Preserve security headers and existing Origin-write policy: no Origin is allowed for machine clients, but a supplied Origin must be explicitly allowlisted and must not be reflected/expanded for Narro (`server/index.ts:367-388`).
- **Credential form:** `Authorization: PartnerKey <key-id>.<secret>` over HTTPS, parsed once; key ID is public lookup metadata and secret is shown once at runtime. Store a salted one-way verifier plus scheme/version, never the raw API secret. Verify known/unknown credentials without different user-facing existence signals and use constant-time comparisons where comparing cryptographic values.
- **HMAC policy and named store:** O-API-10 asks whether to retain signed inbound writes or approve a simpler key-plus-TLS contract; signed writes remain the proposed acceptance design, not a silently optional bypass. Proposed store is AWS Secrets Manager with a separate partner-only test/live namespace and least-privilege runtime identity, contingent on owner approval/provisioning; no existing deployment/access is claimed. Both API-auth secret and distinct HMAC secret are issued once at runtime, never to files/logs/stored responses. References are unique and bound to the exact integration/key; no ancestor lookup through `rotated_from_id`, no fallback secret and no use of `tax_identity`, `sealTaxIdentifier` or `MSPV_VAULT_KEY_V1`, whose code is tax-specific and not a general fail-closed store (`server/lib/vault/crypto.ts:1-18,64-92`; `0266_mspv_w1_tax_vault.sql:1-20`).
- **Revocation across systems:** key status plus audit commit atomically in SQLite and immediately deny every later request; a durable post-commit cleanup then disables/destroys secret-manager material. External secret deletion and SQLite commit cannot honestly be described as one atomic transaction. Provisioning inserts `pending`, unusable for authentication, and only successful partner-only secret-store binding plus the reasoned admin activation transaction changes it to `active`; uncertainty stays pending/denied. Revoked is terminal with required actor/time/reason, and credential identity/hash/store reference never changes in place; a new credential means a new key row. Reasoned admin scope edits and last-used metadata remain mutable with audit. Unknown key uses a dummy verifier; unknown ID, bad secret and bad signature have the same public 401.
- **Write canonical bytes:** proposed ASCII metadata prefix is `CAPAVATE-PARTNER-V1\n<key-id>\n<epoch-seconds>\n<METHOD>\nhttps\n<configured-authority>\n<canonical-path>\n<canonical-query>\n<Idempotency-Key>\n`, followed by the exact raw body Buffer. Authority is the configured process endpoint, never untrusted forwarded Host. Paths are case-sensitive endpoint paths with canonical percent-encoding, no dot/empty segments or encoded slashes; identifiers are unreserved ASCII. All v1 write endpoints prohibit query strings, so canonical-query is empty. Key IDs/idempotency values are length-bounded unreserved ASCII with no CR/LF or PII. Reject duplicate signing/idempotency headers, non-canonical bytes, compression and missing Buffer; never JSON-stringify a parsed body for verification. Publish vectors covering cross-key, cross-host, key rotation, sandbox/live and body/header changes.
- **Canonical method and key binding:** METHOD in the canonical string is the uppercase ASCII HTTP method; lowercase/mixed-case canonical-method inputs refuse rather than creating another signed representation. The signed key ID must equal the single parsed Authorization key ID. Published vectors must cover method case and Authorization/signed-key-ID mismatch alongside the cases above.
- **Replay window:** epoch timestamp is canonical unsigned decimal integer seconds, with no sign, fraction, exponent, whitespace, leading zero except `0`, or unsafe overflow. Maximum absolute skew is 300 seconds inclusive; 301 refuses. These are proposed protocol constants, not a business term or provider capability. Length-check decoded MAC before constant-time comparison; resolve only the authenticated key's explicit secret, never bridge helpers with a default secret.
- **Scope boundary:** allowlist `companies:read`, `companies:write`, `invitations:resend`, `sponsorships:write`, `webhooks:manage`; any unknown/malformed scope rejects the credential rather than being ignored. Machine principal has `isAdmin=false`, no session subrole, and is never passed to browser `requireFounder` or company entitlement; those helpers have admin exceptions (`server/lib/authMiddleware.ts:96-101`). Partner endpoint management cannot activate a destination or enable `round.registered`.
- **Revalidation and agreement surfaces:** validate key/integration/environment and durable active contact/tier on every call, including replay. Agreement `expired` means the published replacement's re-sign grace elapsed, not a calendar membership expiry (`server/lib/requireSignedAgreement.ts:33-71`). Until O-API-17 approves the exact policy below, all otherwise-authorised partner reads/writes for a lapsed agreement return redacted 403 `PARTNER_AGREEMENT_REQUIRED`; unreadable agreement authority is 503, never an allow. Do not reuse the browser response's agreement deadline/version/redirect (`server/lib/requireSignedAgreement.ts:57-63`). Revoked keys cannot finish/replay an in-flight operation.
- **Proposed lapsed-agreement allowlist, O-API-17:** the only exception proposed for approval is scoped `GET /api/v1/partner-integrations/companies/{id}` on a still-owned, non-revoked/non-declined link with current approved status-sharing authority, returning exactly `companyId`, `externalRef`, `onboardingState`. No other body fields, expansion, list/export, plans/endpoint reads, profile, financial state, dates, agreement metadata or writes are allowed by this exception. Unknown/foreign/declined/revoked company IDs retain the same 404 and unreadable ownership stays 503. Without the approved policy row this exception does not operate; all other lapsed-agreement routes remain 403. After approval, only already-consented `founder.invitation_accepted` and `membership.ended` deliveries may continue through lapse: unchanged envelope keys under Webhook contract, acceptance data exactly `companyId`, `externalRef`, `onboardingState`, and ended data exactly `companyId`, `externalRef`, `periodEnd`, referring only to the ended sponsored period and never the founder's direct-paid state. Hold/audit all other deliveries and, until approval, these too; do not send on unreadable agreement/consent authority.
- **Supervised reconciliation:** a later valid key of the same integration cannot itself complete an incomplete operation; it may request review, but the reasoned admin-session reconciliation action must approve the repair and record admin identity/reason, original operation ID/key/digest and later key ID in immutable activity. Revalidate that later key, integration, ownership and original creation provenance at repair time; preserve original `key_id`, target company ID and external-reference reservation. Reconcile that already-known company only, never execute a second create; absent/ambiguous provenance remains held. A revoked key cannot initiate or resume this repair, and an incomplete operation is never released for a fresh create.

### Idempotency and rate limits

- **Unique operation:** use `(partner_id, mode, operation, idempotency_key)`, where operation is a server-selected fixed uppercase method plus route template, such as `POST /companies` or `POST /companies/{id}/invitation/resend`, never a body/external-reference value or actual resource path. The SQL column is free text, so service tests must submit different external references/company IDs under the same route/idempotency key, prove the stored operation template is identical and the changed digest conflicts before any second row/create/send; client-supplied operation strings are rejected. Store a separate SHA-256 over version, method, canonical actual path/query and exact client body bytes; target IDs are in the digest, not the uniqueness key. Do not digest newly resolved server plan/authority state: an exact retry after config changes replays its original stored snapshot/result instead of conflicting or recomputing. Current auth/scope/ownership is still required.
- **Concurrency:** reserve under a unique constraint/immediate transaction; concurrent exact requests get the same operation or a retryable in-progress response. A crash after partial existing-service effects leaves a durable reservation plus known company ID for provenance-based reconciliation; do not use time-based lease expiry as permission to create a replacement.
- **Stored response:** persist allowlisted response status, body and replayable headers, excluding cookies, Authorization, invitation URLs, personal tokens and secrets. Complete/reconcile exactly once. Reusing a key with a different request conflicts even after key rotation; requiring current authentication/scope/ownership still precedes replay.
- **Retention:** retain a durable replay tombstone and external-reference uniqueness after any allowed response-body retention limit. Retention periods and redaction policy are owner decisions; do not expire the uniqueness record in a way that permits duplicate company creation or double wholesale billing. If policy removes the stored response body, the old key returns an explicit 410 `IDEMPOTENCY_RESPONSE_RETIRED` with safe operation/resource identifiers, never a new execution or a falsely “identical” replacement response.
- **Throttle adapter:** both verified credential bucket and partner-plus-mode bucket must accept before reservation; a 429 creates no operation row. Cap active keys per integration. Set actual integer-second `Retry-After` from the durable reset, not just the existing JSON retry field; outage is 503 (`rateLimitStore.ts:182-213`). A separate bucket exhausted by the first tick does not permit the second tick to be skipped as authority to execute.
- **Pre-auth configuration:** proposed audited `platformConfigWriter` keys are `partner_api.preauth.limit`, `partner_api.preauth.window_seconds`, `partner_api.partner.limit`, `partner_api.partner.window_seconds`, `partner_api.active_keys.max` and `partner_api.limits.ceiling`; per-integration limits cannot exceed the approved ceiling. Missing/invalid/above-ceiling values refuse with 503. Pre-auth runs before secret verification using only existing `resolveRateLimitClientIp`, never an unverified key ID or arbitrary forwarded header (`server/lib/rateLimit.ts:382`; trusted-proxy contract `:63-74`). No legacy browser limits change.

### Webhook contract

Use a new minimal envelope, not a copy of the bridge's internal envelope. The exact permitted top-level keys are `eventId`, `eventType`, `schemaVersion`, `occurredAt`, `data`; permitted data keys are `companyId`, `externalRef`, `onboardingState`, `planCode`, `periodStart`, `periodEnd`, `membershipState`, `baseProfile`, `effectiveProfile`, selected by an approved per-event schema. No tenant reference, actor/user ID, founder email, IP, trace/chain metadata, wholesale amount, purchase amount or free-form payload leaves the system; unknown keys fail the response test.

| Event | New source and minimal approved meaning |
|---|---|
| `founder.invitation_accepted` | Verified owner invitation acceptance transition; company/external reference, event time and onboarding state. A normal team-member accept does not qualify. |
| `sponsorship.activated` | Atomic accepted sponsorship/grant/obligation activation; plan public code, funded start/end and profile, no wholesale amount. |
| `membership.ending` | Existing configured notice threshold plus sponsored source/end; uniquely keyed by source period and threshold, not every scheduler run. |
| `membership.ended` | Partner-funded period ended or actual membership lapsed, with an explicit source/state distinction so a direct-paying founder is not falsely reported as unsubscribed. |
| `subscription.started_direct` | Reject subscriptions, omit from partner OpenAPI, and create/emit no outbound event until O-API-04 explicitly approves disclosure, schema and current specific consent. If approved later, use verified canonical non-test founder-paid activation only, with no card, invoice, purchase amount or unrelated subscription detail. Internal canonical-source audit/reconciliation remains distinct. |
| `round.registered` | Rejected in subscriptions and omitted from partner OpenAPI until separate owner-approved feature enablement, schema and current specific consent all exist. It is not merely “off by default”. |

- **Per-partner signing:** use the immutable endpoint-secret-version reference and approved URL captured for that version, not the endpoint's later overwritten reference or URL. No bridge/environment fallback secret is permitted. Send event ID as `Idempotency-Key`, fresh delivery timestamp/version and HMAC-SHA256 over `timestamp + newline + exact body bytes`; fresh retries retain immutable event ID/body and use their recorded version unless an explicit audited rotation policy chooses otherwise.
- **Durability:** business transaction inserts event plus destination delivery rows; the worker never treats best-effort in-memory emit as durability. Add a lease/claim transaction and recover expired worker leases without duplicating events; delivery is at least once and consumers deduplicate event ID.
- **Delivery semantics:** ack documented successful responses only. Do not inherit the existing bridge's “any 409 means delivered”; use an explicit documented duplicate acknowledgement or retry/DLQ according to policy. Configured bounded exponential backoff, attempt cap, timeout and dead-letter queue retain error codes and operator visibility; missing policy refuses dispatch, not infinite retry or a guessed success.
- **Endpoint safety:** only approved HTTPS host/environment/port, no user info/fragment or credential-bearing query. Registration/change stores a pending URL and opens no network connection; admin activation must run address validation/pinning before any verification connect. Resolve once per attempt, reject the entire answer set if any answer is private, loopback, link-local, unspecified, multicast, shared `100.64.0.0/10`, mapped-private IPv6 or metadata, then pin the actual connection to a validated address while using the approved hostname for TLS SNI/certificate verification. Explicit negative tests include `169.254.169.254`, `169.254.170.2`, their IPv4-mapped IPv6 forms, multicast and the shared range, including a pending URL rewritten before activation and DNS rebinding. Never resolve again between validation and connect, follow redirects or accept partner response bodies as error text. Timeout/response size and attempt cap are configured. A destination change returns to pending and requires admin verification/new immutable version; queued old destinations are held or retained only under an approved rotation policy.
- **Rotation/replay:** retain signing-version references needed for queued delivery or explicitly re-sign under an audited rotation policy. Replay needs authorised operator reason, retains event ID and original payload/consent boundary, and cannot reactivate a sponsorship or issue another invoice.
- **Delivery order and consent:** delivery is at least once and not ordered; consumers deduplicate event ID and re-read current approved state when ordering matters. Recheck link, endpoint/integration ownership, environment and current disclosure consent before every send/replay. `last_error_code` is an allowlisted code only; no response body, founder email, secret reference or URL is copied into activity.
- **Bridge exclusions:** do not copy its process-wide/fallback signing material, in-memory-first queue, best-effort persistence, fixed retry constants, ISO-string/numeric replay comparison or body re-serialization (`server/bridgeStore.ts:307-314,824-826,855-906,916-934`). The new worker uses typed UTC retry/lease values and DB retry policy, and refuses unavailable secrets/configuration.

### Sandbox

Use a separately deployed demo process/database and allowlisted demo tenant, with only test keys, disabled real founder email delivery, safe test webhook receivers and the existing `AIRWALLEX_MODE=test` gateway setting. A test key sent to the live origin is rejected rather than allowed to write a demo-shaped company into the production database; a live key is rejected by the sandbox.

`AIRWALLEX_MODE=test` is process-level payment routing, not per-request tenancy, and production stub safety already rejects an invalid live boot (`server/lib/paymentGatewayResolver.ts:74-110`; `server/index.ts:533-551`). No production environment variable is changed by this pre-flight, and no existing live tenant is repurposed as a sandbox.

The demo process must refuse production database identity/resolved path at boot and have no permission to read live partner-secret namespaces; production rejects `mode=test` even if such a row exists locally. Test/live runtime identities, webhook destinations and signing secrets are disjoint; do not share tax-vault or partner-secret keys. BluePrint `co_a2e5ca95c358` and every real company are excluded from fixtures, admin profile selectors and profile/link mutation commands.

### Logging and generated documentation

- **Sanitised boundaries:** locally catch parser/signature/auth/store failures before the global logger. Logs, activity, response persistence and evidence exclude Authorization, signature headers, expected MAC, both secrets, raw body, founder email, invitation token/claim URL, secret references and partner response bodies; activity uses safe IDs/digests/reason codes. Do not add key counts, secret references or webhook URLs to public health.
- **Partner OpenAPI:** expose only routes in the partner-facing table for the implemented wave; no admin, decline, founder settings, browser billing or internal table/column schemas. Auth schemas describe the protocol but contain no real/example secret, bridge fallback, applicant email, wholesale amount, invitation URL or enabled round event. Input `founderEmail` may be a schema property without an example. Server listing is sandbox only until explicit owner approval for live publication; changelog records compatible changes without reproducing signature/SSRF bypass payloads.

## Migrations, configuration and guidance

The inspected highest migration is `0304`, established by the recorded local directory command and by `server/__tests__/helpers/mspvReleasePin.ts:58-62`. The following filenames and versions are proposed reservations, not approved releases or files created by this task.

| Wave | Proposed migrations | Candidate release |
|---|---|---|
| Wave 1 foundation | `0305_partner_api_foundation.sql`; `0306_partner_api_foundation_guidance_seed.sql` | `26.87.0` |
| Wave 2 sponsorship | `0307_partner_api_sponsorship.sql`; `0308_partner_api_sponsorship_guidance_seed.sql` | `26.88.0` |
| Wave 3 access profiles | `0309_partner_api_access_profiles.sql`; `0310_partner_api_access_profiles_guidance_seed.sql` | `26.89.0` |
| Wave 4 stored-consent renewal | None reserved or planned | Separate owner decision and pre-flight |

- **Mirrors and fresh paths:** every approved SQL file must exist byte-identically in `migrations/` and `server/db/migrations/`; a non-sacred ensure module runs the actual migration on fresh/harness paths, not a divergent bootstrap copy. Frozen `server/db/connection.ts` remains untouched under schema parity (`scripts/lint/schema-path-parity.mjs:15-54`). `shared/schema.ts` is not changed by this programme's scope convention, not falsely described as listed in the sacred manifest. Invitation runtime ensure is a separate tested prerequisite.
- **No data migration sweep:** no live-company rewrite, no existing-grant conversion, no historical billing backfill and no Narro price seed. Existing non-integrated companies retain their behaviour; only new authorised integration records enter this programme.
- **Configuration:** bootstrap only feature/dispatch disablement and safe operational keys through the audited `platformConfigWriter` pattern; do not insert configuration rows directly in SQL. Missing/invalid authentication, mode, authority, commercial or access configuration denies the relevant new operation, not a fabricated default; existing unrelated browser features stay available.
- **Guidance:** add a build-seed configuration per wave, with source JSON, generated mirror SQL, manifest and client key index using the 0304 pattern (`scripts/guidance/build_seed.mjs:724-728`). Help covers implemented keys/scopes/signing, sponsored membership/end/renewal and network locks/override, not an uncommissioned CSV control. Founder/partner text stays draft until owner approval; admin text may use a qualifying reason (`:562-571`).
- **Critical consent versus optional help:** missing optional help may omit that new help control while retaining its page/control; missing approved consent cannot be replaced with a literal and blocks activation. Runtime names, dates, amounts and status come from stored engine facts and current approved text, not illustrative figures.

## Gates, release pins and evidence plan

### Shared gate contract

Before build, capture source inventory, wave/restyle floors and baseline failures, then retain three independent pre-flight reviews on different top models covering code truth, security/install safety and owner acceptance/retention. All three re-checks have now returned READY WITH NOTES with no remaining must-fix findings (`api_hub/reviews/preflight_review_A_code_factcheck.md:253-261`; `api_hub/reviews/preflight_review_B_business_scope.md:245-253`; `api_hub/reviews/preflight_review_C_security_consistency.md:168-176`). The final-polish response to their notes is recorded below, not represented as a new independent review of these edits or build permission; the standing rule and precedent remain (`api_hub/preflight/OWNER_REQUEST_VERBATIM.md:22`; `mspv/reports/wave5/WAVE5_REPORT.md:25-34`).

Per group and at merged integration, run and save exact command, base SHA, candidate SHA, exit code and output:

```text
env NODE_OPTIONS=--max-old-space-size=6144 npx tsc --noEmit -p tsconfig.json
# Compare with the named baseline using mspv/tools/tsc_delta.py.
npm run sacred
npm run migration:chain
npm run guard
npm run guard:floor
npm run drop:restyle:wave
npm run drop:restyle
npm run reachability
npm run lint:schema-path-parity
npm run lint:prohibition-fence
# Also run applicable tenant-scope, money, date, language and schema self-test fences.
env NODE_OPTIONS=--max-old-space-size=6144 npx vitest run --pool=threads --poolOptions.threads.singleThread=true \
  server/__tests__/mspv_release_pin.test.ts \
  server/__tests__/rl2781_release_pin.test.ts \
  server/__tests__/rl2780_release_pin.test.ts \
  server/__tests__/rl2779_release_pin.test.ts \
  server/__tests__/spvw2778_release_pin.test.ts \
  server/__tests__/ip2772_migration_0247_parity.test.ts
```

Those scripts and the release-pin command exist in `package.json:14-15,24,30,38-41,65,71-74` and `mspv/tools/run_gates.sh:13-21`. Do not run the old runner unmodified as a no-write document check: its final line checks out a tracked generated test artifact (`mspv/tools/run_gates.sh:22`); a future approved builder may use a documented equivalent without silent file restoration.

Preserve all existing labels, routes, tabs, fields, handlers and capabilities; insert instead of moving/reordering/removing existing JSX, use new stable test IDs, and explain any legitimate identity/ordinal shift in the delta. Never re-emit a floor after edits to make losses disappear; keep keyboard trigger/panel pairs and no nested interactive descendants (`WAVE5_PREFLIGHT.md:125-131`).

### Exact pin moves to be made only by the lead

Current global release tests assume all migrations above the earlier programme floor are in one contiguous registry and the missing-file regex literally ends `_mspv_` (`server/__tests__/mspv_release_pin.test.ts:25-55`). Deliberately generalise the existing helper into a global release registry while retaining compatibility exports/historical entries; do not misleadingly rename new files or disable exact coverage. Test removal of either mirror fails.

| Pin | Wave 1 proposed delta | Wave 2 proposed delta | Wave 3 proposed delta |
|---|---|---|---|
| `MSPV_VERSION` in helper, package and both package-lock version fields | `"26.86.0" → "26.87.0"` | `"26.87.0" → "26.88.0"` | `"26.88.0" → "26.89.0"` |
| `MSPV_PREVIOUS_VERSION` | `"26.85.0" → "26.86.0"` | `"26.86.0" → "26.87.0"` | `"26.87.0" → "26.88.0"` |
| Global migration tail / highest | `"0304" → "0306"`, append named 0305/0306 files | `"0306" → "0308"`, append 0307/0308 | `"0308" → "0310"`, append 0309/0310 |
| `verify-install.mjs` receipt and success literal | `'26.86.0' → '26.87.0'` and `version=26.86.0 → version=26.87.0` | `'26.87.0' → '26.88.0'` and matching success text | `'26.88.0' → '26.89.0'` and matching success text |
| Install migration list / missing-file test | Append quoted filenames; replace range-only `_mspv_` recognition with exact registered-file membership covering old and new names | Append the next exact pair | Append the next exact pair, including `0310` |
| Rehearsal highest and current-base case | `"304" → "306"`; add 304→306 applying proposed two files | `"306" → "308"`; add 306→308 applying proposed two files | `"308" → "310"`; add 308→310 applying proposed two files |
| Rehearsal file selection and applied-name expect | Replace `"030[0-4]_*.sql"` / `"030[3-4]_*.sql"` tails and applied-name extractor `"030[0-4]"` with exact historical registry plus quoted 0305/0306 names | Extend exact registry/extractor with 0307/0308 | Extend exact registry/extractor with 0309/0310, never leave a pattern excluding `0310` |
| Smoke version/highest | `"26.86.0"/"0304" → "26.87.0"/"0306"` | `"26.87.0"/"0306" → "26.88.0"/"0308"` | `"26.88.0"/"0308" → "26.89.0"/"0310"` |
| Admin nav count in `ux_w5_a_nav_routes.test.ts:89-131` | `"67" → "68"`; partners `"7" → "8"`; append `/admin/partner-integrations` | `"68" → "69"`; pricing `"5" → "6"`; append sponsorship-plan deep link | `"69"` unchanged; preserve entries and labels |
| Pricing tab shape pins | No tab added | Proposed `"23" → "24"` for appended sponsorship-plan tab, preserving all previous keys/order | `"24"` unchanged |

The current literals are at `server/__tests__/helpers/mspvReleasePin.ts:4-7,58-62`, `scripts/verify-install.mjs:48,70-74,123`, `mspv/tools/upgrade_rehearsal.sh:232-245`, `mspv/tools/smoke_boot.sh:33-34,59`, and `server/__tests__/ux_w5_a_nav_routes.test.ts:85-131`. Append hub to `SHIPPED` (`"53" → "54"`) and partners order; plan deep link to `DEEP` (`"3" → "4"`) and pricing order. Update title `"is a superset of the shipped hrefs plus the 5 hidden pages, the 6 overview routes and the 3 deep links (67)"` to its exact new composed count, then four deep links and total 69 in Wave 2. Add the `App.tsx` redirect, preserving `PRICING_URLS` exclusion (`client/src/components/AppShell.tsx:430-449`).

For the proposed appended tab inside an existing fee group, `client/src/pages/admin/__tests__/pp2666_w1_admin_fees_navigation_dom.test.tsx:293,310-314,366,376` pins `"23" → "24"` triggers/panels, `"31" → "32"` tablist children, `"22" → "23"` hidden panels and unchanged `"8"` groups; append the new key/fixtures, preserving every old key/order. `client/src/components/__tests__/wave188_admin_fees_readable_dom.test.tsx:527` independently pins `"23" → "24"`; never blanket-relax order or counts.

`verify-install`'s missing-migration branch must fail before its subsequent “continue” for absent files (`scripts/verify-install.mjs:72-74`). The new test contract must prove every exact registry name is checked, a missing mirror fails, a renamed/wrong-prefix file fails and the next unregistered migration still fails; do not merely enlarge `030[0-4]` while leaving `_mspv_` and the old test parser intact.

The rehearsal's applied-name assertion independently extracts only `(025[6-9]|02[6-9][0-9]|030[0-4])_` today (`mspv/tools/upgrade_rehearsal.sh:131`). Its command and expected `NAMES` must both consume the exact approved registry, including the quoted new basename pairs above, while preserving historical-base selection; changing the copy globs alone is insufficient. Test both the selected-file set and exact applied-name output through `0310`, including refusal for a missing/unregistered file.

Proposed upgrade arithmetic was computed with a local Node command, not guessed. It printed the following conditional counts, assuming the reserved contiguous files and no intervening migrations:

```text
node -e 'for (const [v,h] of [["26.87.0",306],["26.88.0",308],["26.89.0",310]])
  console.log(JSON.stringify({proposedVersion:v,highestMigration:h,
  appliesFrom:Object.fromEntries([252,255,256,261,279,290,298,302,304,306,308]
  .filter(b=>b<h).map(b=>[b,h-b]))}))'

version     highest  from252 from255 from256 from261 from279 from290 from298 from302 from304 from306 from308
26.87.0     306      54      51      50      45      27      16      8       4       2       -       -
26.88.0     308      56      53      52      47      29      18      10      6       4       2       -
26.89.0     310      58      55      54      49      31      20      12      8       6       4       2
```

No conditional count above is a rehearsal result, and release must replace reservations/counts if another migration lands first. Rehearsal must verify the exact filenames applied, not just arithmetic subtraction, then prove a second run applies none.

### Evidence and reviews

- **Authoring evidence:** line-numbered code reads, command observations and public responses are recorded under Code findings and Live read-only findings. No production side effect or build-gate success is asserted.
- **Per builder group:** proposed tests, gate logs, assumptions/delta and file ownership report under `api_hub/evidence/wave<N>/<group>/`; never raw secrets, full request bodies, emails or invitation URLs. Only an approved future build creates these directories outside pre-flight.
- **Integration evidence:** selected base/candidate SHA, migration mirror hashes, fresh/historical/populated upgrade runs, second-run no-op, constraints/foreign-key checks, generated OpenAPI/guidance verification, adversarial HTTP output, failure injection and zero new regressions against the exact base.
- **UX evidence:** sandbox-only screenshots at the existing Wave 5 desktop capture width and an explicitly recorded narrow viewport, keyboard walkthrough, locked-not-hidden founder nav, network direct-URL refusals, tier upgrade, founder sponsor dates and redacted admin/partner logs. Capture no actual founder or BluePrint records.
- **Install evidence:** package and manifest hashes, integrity and runtime `verify-install`, fresh extracted package boot, correct version/build SHA/migration fields and all new runtime files present. Historical rehearsal paths stay covered and current-base paths are added; quote actual successful markers only after running them.
- **Independent reviews:** the original GO WITH CHANGES reviews have been followed by three READY WITH NOTES re-checks with zero must-fix findings (`api_hub/reviews/preflight_review_A_code_factcheck.md:253-261`; `api_hub/reviews/preflight_review_B_business_scope.md:245-253`; `api_hub/reviews/preflight_review_C_security_consistency.md:168-176`). Retain reviewer/model identities and their bounded verdicts with the final-polish disposition; neither those verdicts nor this author's SQL checks authorise build. Post-build reviewers remain independent of builders on different top models and must record exact model identities/results.
- **Live safety:** final live check remains unauthenticated public health/pricing only. Production rollout/keys/emails/partner activation are separate owner-authorised actions, never an implicit result of a successful sandbox test.

## Wave plan and per-group build briefs

The following briefs bound ownership; they are instructions for a future approved build, not concurrent work commissioned by this pre-flight. Every wave uses the shared gates/pins/evidence contract above, preserves sacred files as call-only, and requires owner sign-off on its open decisions.

### Wave 1: hub foundation

- **Group A, authentication and durable operations:** own non-sacred integration schema/service/auth adapters, raw-body signature verification, scopes, key rotation/revocation metadata, durable operation/external-ref/activity stores and per-key throttle adapter. Do not touch payment, pricing, round control or live credentials.
- **Group B, safe intake and privacy:** extract the typed shared command without breaking human authority/referral/recovery; safe create/get/resend, all-tier linkage consent, token-bound decline, atomic reissue/link replacement, browser financial-data projection and legacy rev-share exclusion. No grants/wholesale/profile promises. API missing provenance becomes held; browser contracts retain their existing outputs.
- **Group C, admin/docs/sandbox:** own hub readiness/credentials UI, generated partner-only API contract, separate sandbox/database/secret identity, disabled real mail and applicant/DPA readiness. No CSV or partner delivery implementation unless separately re-scoped through O-API-16/O-API-19.
- **Lead ownership and merge order:** lead owns `server/index.ts`, `applyRouteGuards.ts`, global-parser exclusion/partner raw transport and error boundary, exact decline exemption, `App.tsx`, `AppShell.tsx`, registry/installer/guidance and floor evidence. Merge A then B then C, with auth mounts before the default browser guard and profile hooks before sacred handlers where applicable; never re-baseline independently.
- **Tests:** proposed `partner_api_auth.test.ts`, `partner_api_signature_http.test.ts`, `partner_api_idempotency.test.ts`, `partner_api_scope_isolation.test.ts`, `partner_api_company_http.test.ts`, `partner_api_consent_decline.test.ts`, `partner_api_browser_projection.test.ts`, `partner_api_openapi.test.ts`, `partner_api_admin_nav.test.ts`. Include key/session separation, look-alike paths, Origin and parser order, unknown scopes, exact timestamp/host/idempotency binding, terminal refusal/in-progress/410, unknown-key timing-safe verifier, quotas before reservation, key fan-out, held provenance/referral finalisation, raw-token stripping, fresh invitation ensure, per-applicant evidence/decline/resend suppression, all-tier consent and legacy rev-share exclusion.
- **Re-check regression cases:** pending keys cannot authenticate; revoked keys cannot reactivate or finish work; issuance identity stays fixed while audited scopes can change. Declined/revoked links are terminal and accepted links cannot return through held to invited. Completed/refused status/headers/company/completion time cannot change, and body retirement is one-way NULL followed by 410. Test method-case and signed/Authorization key-ID mismatch, fixed operation templates across resource/body changes, later-key admin-reason/provenance reconciliation without duplicate creation, and exact approved lapsed-read fields versus default 403/no agreement metadata.
- **Regression tests:** re-run existing portfolio authority/recovery and established-account redeem tests, rate-limit trusted-proxy tests and `ux_w5_a_nav_routes.test.ts`, with specific file list captured by the lead. Existing human onboarding still works without an API key.
- **Gates/evidence/pins:** shared gates, populated adversarial constraints, fresh invitation ensure, privacy/secret/sandbox proofs and generated docs; proposed `.86 → .87`, `0304 → 0306`, nav `67 → 68`. Sandbox create, rightful-founder claim/decline and authenticated status evidence precede any live key. No Wave 1 webhook delivery promise.

### Wave 2: sponsorship

- **Group A, plans and billing:** own immutable plan versioning, sponsorship store, acceptance hook, unique comped/obligation links and guarded invoice adapter. Reuse existing ledgers with explicit new obligation kind and currency, not fake paid founder subscriptions or default wholesale money.
- **Group B, lifecycle and delivery:** own sponsorship transition/consent state, sponsored ended history, expiry job, internal canonical direct-start reconciliation, endpoint-management routes, immutable destination/secret versions, SSRF-safe delivery and activation/ending/ended events. Delivery tables and their owning triggers are in `0307_partner_api_sponsorship.sql`, never Wave 1. External direct-start subscriptions/emission remain withheld until O-API-04; existing notice thresholds/approval remain authoritative and profile override effects wait for Wave 3.
- **Group C, founder/admin surfaces:** add one plan tab, non-sacred sponsorship disclosure/consent under O-API-13, obligation visibility on partner Billing, directional admin receivables and service-period dates. No CSV or network rollout. Unresolved early-renewal/UI/financial-policy decisions block the affected launch, not a sacred-file workaround.
- **Lead ownership:** lead merges acceptance hook/shared types, scheduler registration, fee reader/reporting classifications, guidance and pins, then runs independent billing reconciliation and package rehearsal. Existing `subscriptionStore.ts`, gateway adapter and cap table ledger remain call-only.
- **Tests:** proposed sponsorship plan/acceptance/billing/expiry/transition/founder UI files plus `partner_api_webhook_delivery.test.ts`. Include positive and intentional-zero plans, non-funded all-tier consent, partner-lapse hold policy, immutable/cross-integration adversarial rows, signed destination rotation/DNS pinning, consent withdrawal on queued events, directional totals, visibility/settlement, no legacy share, observer-loss reconciliation and no advance-sponsored checkout before O-API-12. Preserve original no-before-acceptance/rollback/grant-conflict/calendar/expiry/no-double-invoice cases.
- **Re-check regression cases:** pending plan/snapshot/hash cannot change, but invitation-ID reissue and reasoned transactional supersession work without parallel live sponsorships; ended/revoked states cannot revive, and revocation needs actor/time/reason. Confirm `sponsorship_plan` is only stored provenance, not a resolver input. Test the named metadata/mapped/multicast/shared-range addresses, pending registration with zero connects, activation validation before connect, withheld direct-start subscriptions/emission, and default-held versus explicitly approved minimal lapsed deliveries. For the O-API-12 interim branch, banner and Subscribe show the stored end date/checkout-opening rule without a dead-end, including exact end-boundary tests.
- **Revenue-share gate:** if the owner selects continuing share, specify its exact post-term basis, eligible subscription lifecycle, finite/unlimited duration, refund handling and ledger source before implementing the bounded extension; otherwise activate only explicit `none`. An unconfigured share is a visible commercial launch blocker, not assumed no share.
- **Gates/evidence/pins:** full shared gate contract plus money conservation, invoice classification, notice guidance and acceptance recovery evidence; proposed `.87 → .88`, `0306 → 0308`, nav `68 → 69`, pricing tab `23 → 24`. Narro's complete four-tier live launch stays blocked pending Wave 3.

### Wave 3: access profiles

- **Group A, resolver and enforcement:** own profile schema/resolver, transaction-aware assertions and the route/service write-door inventory. Compose rather than weaken standing, membership and `assertRoundControl`; no admin/partner bypass of founder-only round controls.
- **Group B, founder navigation and upgrades:** make route guards and wizard entry profile-aware under O-API-14, retaining legacy-company paid-module rules. Keep labels/routes/read history, add locked explanations and safe direct upgrade; no fake comped subscription. Effective paid override/audit starts in this wave, not Wave 2.
- **Group C, tier configuration and acceptance:** wire approved Narro tier rows and approved network surface matrix, with separate full/network synthetic fixtures. No CSV, actual Narro or BluePrint company input.
- **Lead ownership:** lead owns signed route/service inventory and known exact pre-registered gates ahead of all three sacred funded handlers, including admin calls; route order is an executable test. Profile writer/selector refuses BluePrint. Other unprotectable sacred writers stop for an owner ruling; no fence bypass.
- **Tests:** proposed `company_access_profile.test.ts`, `partner_api_network_registration_http.test.ts`, `partner_api_network_write_doors.test.ts`, `partner_api_network_nav.test.tsx`, `partner_api_paid_override.test.ts`, `partner_api_tier_matrix_e2e.test.ts`. Cover full/network, profile missing/invalid/read error, legacy no-row preservation, ownership before disclosure, registration flag off still denies network, admin bypass still denies network, direct paid active/cancelling/grace/test-charge/expired, stale profile versions, cross-tenant relation failure, every inventory write door and service/background writer, no cap table mutation after refusal, existing records still readable, existing non-round fees/permissions unchanged and locked items keyboard reachable/not hidden.
- **Gates/evidence/pins:** full shared gate contract plus signed write-door inventory, before/after ledger hashes on denials, complete four-tier sandbox walkthrough and direct checkout upgrade evidence. Proposed `.88 → .89`, `0308 → 0310`; admin nav count stays `69`, pricing tabs stay `24`. Three post-build reviewers must specifically verify no unguarded alternate write path and no lost founder navigation before owner-authorised Narro activation.

### Wave 4: optional stored-consent renewal, described only

No builder groups, release, migration numbers, implementation ticket or launch date are assigned. A separate owner decision and pre-flight would first have to establish the provider-supported stored-consent/payment-method mechanism through current provider documentation and test facilities, rather than infer it from `AIRWALLEX_MODE=test` or the existing hosted-checkout code.

That pre-flight would need approved express mandate/terms and evidence per founder/company, consent withdrawal/cancellation, current-price or price-change policy, lawful reminders and opt-out, gateway-only token/mandate references with no card storage, due-period uniqueness, a transaction-safe renewal job, duplicate webhook/timeout reconciliation, retry/dunning and failed-payment access rules, refunds/disputes, post-term partner share, sensitive audit/retention, test-mode end-to-end proof and three independent reviews. A mandate or request must not become active membership until gateway success is durably confirmed; today's no-automatic-renewal copy cannot remain unchanged if that separately approved behaviour is introduced (`founderBillingExtensions.ts:299-300`; `subscriptionStore.ts:4-18`).

For clarity, its builder-group allocation and executable test list are not planned here. A future test/gate/evidence contract would have to prove mandate grant/withdrawal, price-change handling, no charge without consent, duplicate/timeout reconciliation, payment failure and cancellation, with provider-test receipts, ledger conservation and the same independent review discipline before launch; version, migration, navigation and pricing pins are `"unchanged"`, with no reserved fourth-wave delta.

## Assumptions register

Each assumption has an observable delta and a blocking consequence. Proposed defaults below are not owner decisions or live configuration discoveries.

| ID | Assumption | Delta and confirmation/failure rule |
|---|---|---|
| A-API-01 | Universal engine with partner rows, Narro first. | New credentials/configuration and versioned routes; no hardcoded Narro branch. Re-scope only if owner asks for partner-specific behaviour. |
| A-API-02 | “Embedded” means Narro bills founders and Capavate bills Narro. | Sponsorship obligation rather than founder discount checkout. Owner must confirm before funded plans activate. |
| A-API-03 | Four labels are Student, Standard, Pro, Pro Plus as supplied. | Draft display labels only; exact case-sensitive external codes await Narro/owner. Unknown code refuses, not nearest-match mapping. |
| A-API-04 | Pro/Pro Plus fund full access; Student/Standard are network only. | Plan/profile rows; all four-tier live launch waits for Wave 3. No inferred permission from an empty tier. |
| A-API-05 | Included year is twelve calendar months from founder acceptance. | UTC month/clamp calculation and exact dates; no day-count shortcut or API-receipt start. Owner may change the anchor before build. |
| A-API-06 | New API uses existing company-before-acceptance semantics. | Preserve pending company/invitation creation, but grant and wholesale billing wait for acceptance. Consent wording must accurately describe prior partner data transfer. |
| A-API-07 | All tiers require linkage/disclosure consent; funded terms additionally require sponsorship acceptance. | New all-tier receipt plus funded snapshot; validate before signup. Generic platform terms or a funding-only row cannot stand in for either disclosure. |
| A-API-08 | Direct paid standing overrides network to effective full. | Derived override, base profile retained, source audit/event. Owner decision required; no production downgrade until resolved. |
| A-API-09 | Expiry alone does not delete history or downgrade full profile. | Grant expires/read-only records remain; membership gate resumes where needed. Sponsor-ended event distinct from access-ended. |
| A-API-10 | Onboarding/membership only is the initial partner disclosure. | New browser/API/event consent-aware projection, not a claim that current attributed-company readers already redact financial fields. Round events reject until separately enabled. |
| A-API-11 | API auth secret hash and HMAC signing secret are separate under the proposed protocol. | O-API-10 chooses signed writes versus simpler auth and the proposed AWS Secrets Manager provisioning. No tax-vault reuse or existing store deployment claimed. |
| A-API-12 | Integration is an active existing consortium partner. | Reuse contact/agreement checks and prove spine parent linkage. A different partner identity model needs an explicit schema/auth decision. |
| A-API-13 | Partner-funded amount/currency/cadence are not agreed here. | Draft/unpriced plans remain non-activatable. No default USD, price derivation, free inference or auto invoice schedule. |
| A-API-14 | Post-term share is unconfigured until explicit none or approved terms. | Store choice/version but do not silently earn/pay ongoing share through the one-benefit referral path. |
| A-API-15 | Existing paid/unrelated comped companies are conflicts, not auto-conversions. | Hold before billing/activation; explicit operator resolution without deleting existing grant or payment history. |
| A-API-16 | Sandbox is a separate process/database with test gateway and no real founder email. | Test/live keys cannot cross; `AIRWALLEX_MODE=test` alone is insufficient isolation. |
| A-API-17 | Admin hub belongs under Consortium Partners and plan editor in Pricing & Fees. | Add entries/deep link/tab, no rename of existing Integrations or pricing console. Owner placement approval required. |
| A-API-18 | CSV is not commissioned in Waves 1 to 3. | O-API-16 may commission a later additive importer through the same service; conditional authority/formula/privacy safeguards are retained, not a build promise. |
| A-API-19 | Existing non-integrated companies retain legacy full-profile semantics. | No backfill/downgrade and no new API-key requirement for browser paths; integration-linked missing profile fails closed. |
| A-API-20 | Automatic renewal is excluded until a separate ruling. | No mandate, saved card or charging job; accurate manual-renewal language remains. |
| A-API-21 | Candidate versions/migrations are unreserved future slots. | Revalidate highest before build, then move exact pins/counts as a reviewed release delta. No commits/tags from authoring. |
| A-API-22 | Existing bridge degradation is outside this programme's repair scope. | New delivery must be independently isolated and proven; do not drain/clear Collective backlog. |
| A-API-23 | Operational quotas/retry/retention policy is database-driven. | Missing/invalid configuration denies new dispatch/intake rather than unlimited/fabricated defaults; owner approves usable settings. |
| A-API-24 | Additional requirements may still arrive. | Requirements intake is an explicit numbered queue; every new item gets a scope/wave/security/migration delta and re-review before build. |
| A-API-25 | DPA/legal readiness and applicant-transfer evidence precede every tier's intake. | Integration activation gate and per-submission evidence are new requirements subject to O-API-18. RN-02's verified transform trace establishes that the adopted-code body retains the written-DPA paragraph, not legal compliance or an executed agreement. |
| A-API-26 | Untouched sacred Billing cannot show all desired sponsor labels. | Non-sacred disclosure is proposed; O-API-13 must accept its residual contradiction or authorise a narrow waiver before funded launch. |
| A-API-27 | No early funded-term checkout launches under the current immediate-start finaliser. | O-API-12 must preserve/explicitly settle unused term and approve safe durable payment integration; a listener alone is insufficient. |
| A-API-28 | Network does not automatically make existing paid modules free. | O-API-14 freezes exact routes/modules/quotas; profile-aware routing/wizard checks are new changes, not standing spoofing. |
| A-API-29 | Week-1 companies remain manual unless specifically authorised otherwise. | O-API-15 proposes accepted-founder finite grants and a later verified admin linker; no automatic live backfill or retroactive billing. |
| A-API-30 | Funded-tier parity and Narro cancellation terms are unknown. | O-API-01/O-API-09 decide equal/different wholesale, lock-in and transition delta. Preserve original term/grant; do not silently restart the clock or rewrite accepted economics. |
| A-API-31 | Wave 1 status polling is sufficient unless Narro requires push. | O-API-19 may change sequencing before freeze; otherwise delivery/version tables and endpoint routes belong to Wave 2. |
| A-API-32 | Recorded obligations do not alone establish recognised revenue or ARR. | O-API-20 chooses service-period/accounting definitions; separate receivables/payables by currency and no invented recognition journal. |

## Open owner decisions

- **O-API-01, wholesale and invoices:** amount/settlement currency per funded tier, equal or different Pro/Pro Plus wholesale/perks, minimum commitments, tax/invoicing, monthly arrears versus annual advance and issue/collection/cancellation/refund rules. Obtain Narro's annual commitment versus monthly cancellation terms and who carries unexpired-term exposure. Wholesale and direct-retail currency are independent with no FX or combined totals. Do not derive wholesale from public founder price.
- **O-API-02, renewal model:** manual direct checkout, partner extension or separately approved stored-consent renewal. Confirm then-live admin catalogue/currency rather than signup-time price, and disclose any independent wholesale/retail currency difference without conversion; O-API-12 separately resolves advance purchase.
- **O-API-03, post-year-one revenue share:** none or continuing share; if continuing, basis, percentage, duration, eligible products, currency, refunds/disputes, approval and payment workflow. Unconfigured terms block funded plan activation.
- **O-API-04, direct-paid override:** approve the recommended effective-full override while valid paid standing exists and its grace/expiry behaviour. Keep external direct-start subscriptions, queueing and emission withheld unless the owner separately approves the minimal disclosure schema and current specific consent.
- **O-API-05, information returned to partners:** approve onboarding/membership projection and webhook payload allowlist; decide separately whether `round.registered` is permissible. No blanket consent inferred from attribution.
- **O-API-06, consent and third-party authority:** approve data-transfer notice, machine delegation statement, founder sponsorship acceptance text/version, manual-renewal language and event-sharing disclosure. Define retention/withdrawal/decline handling without falsely saying no records exist before acceptance.
- **O-API-07, admin placement:** approve separate Partner integrations under Consortium Partners and sponsorship plans as a tab/deep link in the existing Pricing & Payments console, not existing market-data Integrations.
- **O-API-08, Narro codes:** obtain the four exact wire codes, tier meanings, permitted transitions and external company ID format. Do not seed guessed `STUDENT`, `STANDARD`, `PRO`, `PRO_PLUS` codes as facts.
- **O-API-09, sponsorship clock/changes:** acceptance anchor, calendar-month end, invite/pending lifetime, upgrades, cancellation and paid/comped conflicts. Proposed funded-to-funded sync preserves original dates/grant; equal approved wholesale adds no obligation, differing rates need an explicitly approved append-only delta/credit model, not mutation of accepted plan/money. Current refusal remains until that transition schema/tests are approved; no clock restart or second whole-term charge.
- **O-API-10, operational security:** choose proposed mandatory signed writes or simpler key/TLS/idempotency after security/Narro review; approve proposed AWS Secrets Manager/runtime admin provisioning or another separately reviewed partner-only store, not the tax vault. Confirm two-secret issuance/rotation/cleanup, key cap, rate/retry bounds, destination verification, isolated sandbox and log/retention policy; no credential is requested in this document.
- **O-API-11, release/build authority:** choose final scope after additional requirements, confirm candidate waves/versions/migration slots, retain the three independent pre-flight reviews/re-check verdicts and explicitly authorise build before any implementation.
- **O-API-12, early renewal and unused time:** approve preserving the unexpired funded entitlement or explicitly choose another disclosed rule; recommendation is no lost sponsored time and no active-term renewal checkout until durable paid-source integration is approved. The interim sponsored notice/Subscribe state must show the stored end date and say direct checkout opens then, not offer a dead-end Renew now payment action. Current finaliser starts at payment time, and a post-commit listener is not atomic (`server/paymentGatewayAdapter.ts:537-539,1219-1221,1633-1652`; `server/lib/billingEvents.ts:10-16,42-54`).
- **O-API-13, sponsor disclosure placement:** accept a clear non-sacred Settings/Subscribe/notice explanation despite residual sacred Billing labels, or authorise a narrowly reviewed Billing waiver. Recommendation is non-sacred placement first, but not a claim those labels disappear (`client/src/pages/founder/Billing.tsx:490-527`; `sacred_baseline/SACRED_SHA256.txt:20`).
- **O-API-14, network workspace boundary:** decide exactly which profile/network/dashboard/CRM/Dataroom/Reports/Messages/other modules, read-only histories and quotas are available without paid standing. Recommendation is minimum approved network surfaces, no round/cap-table writes and no silently free paid modules, with profile-aware route/wizard tests (`client/src/App.tsx:381-396,477-510,800-821,832-855`).
- **O-API-15, Week-1 interim cohort:** approve or decline existing human intake plus individually authorised finite grants only after rightful acceptance, with recorded consent/dates and no implicit wholesale invoice. Proposed answer: allow only urgent funded cohorts under that manual procedure, hold Student/Standard managed-product launch for Wave 3, then separately commission a narrow admin linker preserving actual provenance/grant/dates without duplicate creation or retroactive billing. This is not permission to touch live data now; approve its source-kind/schema and acceptance matrix before any implementation.
- **O-API-16, CSV importer:** ask whether Narro actually needs bulk CSV; recommendation is defer, retain the single-company form and do not commission an importer in these waves. A later approval must adopt the conditional per-row authority/privacy/formula contract and re-scope migrations/tests/pins.
- **O-API-17, partner lapse and founder rights:** confirm claim completes while funding is held for unreadable/lapsed agreement; recommend preserving rightful claim/linkage receipt and granting/billing nothing until eligible. Decide whether release requires fresh funded consent and its clock anchor under O-API-09. Under that proposed branch only the independent receipt is accepted while funding is held; sponsorship activation fields stay unset, not immutable half-activation. Approve founder explanation and the exact scoped GET/three-field projection plus acceptance/sponsored-end event allowlists under Authentication; until approval default to redacted 403 for lapsed partner reads/writes and hold deliveries, with unreadable authority refusing at 503.
- **O-API-18, legal basis, decline and withdrawal:** owner/counsel confirms DPA/transfer notice, every tier's pre-intake evidence, invitation-email classification, token-bound no-account decline/resend suppression, PII minimisation schedule and post-term disclosure withdrawal. Recommendation is executed/approved evidence and usable decline/withdrawal before launch; the adopted-code policy retains the written-DPA commitment through the verified transform, but this is not a PIPEDA/CASL conclusion or proof of DPA execution (`client/src/lib/legalDocs.ts:43`; `client/src/lib/legalDocsV2.ts:203-208,243-252,261`).
- **O-API-19, Day-1 push:** does Narro need immediate onboarding webhooks rather than authenticated status polling? Proposed answer is GET in Wave 1 and delivery in Wave 2; any different answer re-sequences owned tables/routes/tests before freeze, not unused infrastructure.
- **O-API-20, accounting and reporting definitions:** accountant/owner approves service-period allocation, recognition dates, deferred/earned treatment and whether any recurring-revenue measure is valid. Proposed answer is initially contracted/billed/collected receivables by currency and explicit service dates, separately from partner payables; no wholesale ARR or journal inferred from a finite grant.

## Requirements intake

The owner said additional requirements may arrive (`api_hub/preflight/OWNER_REQUEST_VERBATIM.md:18`). This queue intentionally remains open; a requirement does not become implicit authorisation to build.

1. **RI-API-01, additional owner requirement:** not yet supplied. Record the owner's exact words/date and proposed acceptance test when received.
2. **RI-API-02, partner integration details:** exact codes/IDs and synthetic payloads, Pro/Pro Plus rate/perk parity, annual commitment versus monthly cancellation, wholesale settlement currency and early churn, DPA execution/applicant notice evidence, Day-1 push need and whether CSV is wanted are pending. Do not collect real founder data or CSV samples before it is commissioned.
3. **RI-API-03, commercial/consent answers:** record answers to O-API-01 through O-API-20 with affected plan, consent, legal text, schema, wave and launch gate; unknown commercial/legal/security answers keep the affected functionality disabled.
4. **RI-API-04, change assessment:** for each new item, record scope boundary, affected wave/group/files, schema/migration and pin delta, data/consent risk, tests/evidence and explicit deferral if not accepted.
5. **RI-API-05, final freeze/review:** issue a numbered revision, update A-API assumptions and corrections, obtain three independent rechecks for changed areas, then seek the separate build decision. Do not silently fold new requirements into a builder's remit.

## Deferrals with reasons

| ID | Deferred item | Reason and retained behaviour |
|---|---|---|
| D-API-01 | Stored-consent automatic renewal | Separate owner/legal/provider decision; no mandate, token collection or charge scheduler in Waves 1 to 3. Existing hosted manual checkout remains. |
| D-API-02 | Recurring post-term share implementation before commercial ruling | Existing referral discount is a bounded benefit, not a proved recurring-share source. Plan fields preserve the requirement; explicit none or fully reviewed extension is required before commercial launch. |
| D-API-03 | `round.registered` and financial/round data webhooks | Owner/privacy choice; initial onboarding/membership contract cannot silently expand what a partner learns. |
| D-API-04 | OAuth client credentials, SDKs and developer marketplace | Not required for one universal scoped key/HMAC contract. Preserve a versioned API and generated docs without adding a second auth system. |
| D-API-05 | Payment splitting or connected-account billing | Unnecessary for partner-funded ledger obligations; no new gateway or entry into Narro's own payment flow. |
| D-API-06 | Generic feature/seat/quota entitlement platform | Scope is only full/network with existing standing/authority gates. Existing pricing feature display and membership notice remain. |
| D-API-07 | General retroactive sponsorship/import/backfill | API v1 remains net-new only. O-API-15 is a proposed narrow owner-authorised admin Week-1 exception with real provenance/dates, no duplicate grant or retroactive bill; no live action is authorised by this document. |
| D-API-08 | Partner-asserted ownership of an existing Capavate company | External reference is not founder authority. A future founder-mediated link workflow needs its own consent and conflict rules. |
| D-API-09 | Live Collective bridge repair/backlog clearance | Public degradation is recorded, not treated as permission to change or drain existing delivery data. Partner delivery is isolated. |
| D-API-10 | Automatic credits/refunds/term replacement on tier downgrade | Requires explicit commercial policy; cancellation records and existing financial history remain visible, not deleted or guessed. |
| D-API-11 | Bulk deletion, automatic abandoned-company purge | Defer destructive automation, not founder decline/withdrawal/resend suppression or approved PII minimisation. Financial/provenance history stays auditable under O-API-18. |
| D-API-12 | Production testing with credentials, real founders or BluePrint | Explicit standing prohibition and no authorisation. Public unauthenticated health/pricing only; all write proofs use synthetic sandbox fixtures. |
| D-API-13 | Unrelated existing failing tests/UI defects | Capture exact base and report unchanged failures; no opportunistic fixes or hidden weakening of floors in an API wave. |
| D-API-14 | UI redesign or removal of old routes/forms/nav | Additive hub/plan/lock affordances only; retain single-company intake, human workspace, pricing console, navigation/read history. Sacred Billing contradiction is O-API-13, not silently removed. |
| D-API-15 | CSV bulk importer | Unrequested build scope; O-API-16 may commission a later same-command importer with the retained conditional security contract. |

## Review disposition

This is the author's disposition of all received findings, not the reviewers' re-approval. Review A supplies A-01 to A-06, S-01 to S-13 and N-01 to N-09 (`api_hub/reviews/preflight_review_A_code_factcheck.md:57-220`); A-07 to A-19 below alias its S IDs and A-20 to A-28 alias its N IDs without losing the originals. Review B supplies B-01 to B-16 (`api_hub/reviews/preflight_review_B_business_scope.md:58-234`); review C supplies C-01 to C-14 (`api_hub/reviews/preflight_review_C_security_consistency.md:13-153`).

Exactly one primary disposition is assigned per finding: 48 adopted, 9 converted to an owner decision and 1 declined, total 58. An adopted safety correction may still depend on an explicitly open commercial/legal decision; no count means that decision is approved or a builder test passed.

### Code and data review

| Finding ID | Disposition | Change, section or reason |
|---|---|---|
| A-01 | adopted | Authentication names `applyRouteGuards`, exact-segment key-only mount, parser/Origin order, cookie/key separation and look-alike tests; Wave 1 lead owns the seam. |
| A-02 | adopted | Verified write-door starting inventory names known registration/conversion/carry-forward/commit doors and earlier gates before sacred handlers, including admin callers; full signed inventory remains a Wave 3 gate. |
| A-03 | adopted | Data model adds composite key/rotation/link/sponsorship/plan-money/profile ownership, with explicit plan-link ALTER triggers and service-only validation limits. |
| A-04 | adopted | All new tables are STRICT with integer constraints and UTC-shaped timestamp checks; actual calendar validation remains service-owned. |
| A-05 | adopted | Constraint and history trigger sketch implements append-only/no-delete/immutable identity and money, forward-only plan status, activity enums, effective windows and one active tier version. |
| A-06 | adopted | Universal command and write paths require typed provenance-held outcome and no stored 201; new operation/external-ref uniqueness, not unreadable legacy ledger recovery, is duplicate authority. |
| A-07 (original S-01) | adopted | Reuse map and API response/logging contracts explicitly strip browser claim URL before API projection, persisted response and activity; human output is retained. |
| A-08 (original S-02) | adopted | DDL conventions remove FKs to runtime-only invitation table, require real ensure on fresh/harness/upgrade paths and join reissue/link replacement through a transaction-aware hook. |
| A-09 (original S-03) | adopted | Founder lifecycle distinguishes deferred claim and earlier signup, changes claim to immediate in Wave 1 and joins funding in Wave 2; durable owner role is `co_founder`. |
| A-10 (original S-04) | converted to an owner decision | O-API-17 proposes claim-complete/funding-held on partner lapse, with no grant/obligation and explicit founder explanation rather than silent claim refusal. |
| A-11 (original S-05) | converted to an owner decision | O-API-17 chooses read/write/essential-delivery handling. Authentication corrects `expired` to replacement-agreement grace lapse, not calendar expiry. |
| A-12 (original S-06) | adopted | Data model/status contract adds durable terminal `refused`, safe refusal replay, explicit in-progress/held responses and retained tombstones. |
| A-13 (original S-07) | adopted | Money-reader contract lists named readers, direction by currency and dedicated sponsorship provenance type; old broad `NOT IN` is deliberately changed. |
| A-14 (original S-08) | adopted | Money-reader/invoice contract names all three existing USD defaults and requires explicit recorded currency; no FX or silent default. |
| A-15 (original S-09) | adopted | Reuse map/webhooks explicitly exclude bridge fallback secret, in-memory-first persistence, fixed retry constants and replay timestamp mismatch. |
| A-16 (original S-10) | adopted | Pre-auth configuration names audited DB keys, 503 on missing/invalid policy, trusted client-IP resolver and forged-forwarding/quota-order tests. |
| A-17 (original S-11) | adopted | Migrations calls `shared/schema.ts` a programme scope convention, not a sacred/frozen file. |
| A-18 (original S-12) | adopted | Exact pins names SHIPPED/DEEP composition, current title, ordered groups, Redirect and retained PRICING_URLS exclusion. |
| A-19 (original S-13) | adopted | Reuse/authentication requires durable active contact/tier, no in-memory shim or missing-tier `catalyst` default; read errors refuse. |
| A-20 (original N-01) | adopted | Citation endpoints include 0303 line 33, exact fee kinds, full grant body, guard script and memory options; universal command names referral-finalisation 503. |
| A-21 (original N-02) | adopted | Reproducible investigation corpus explicitly excludes generated `server/public`, tests and migrations for the source-only absence claim. |
| A-22 (original N-03) | adopted | Live findings retain each original observation's timestamp instead of substituting a later reviewer backlog count or claiming a current queue size. |
| A-23 (original N-04) | adopted | Release pins explicitly generalise the existing helper as the global registry with compatibility exports/historical entries retained. |
| A-24 (original N-05) | adopted | Parser contract acknowledges existing raw capture but prohibits relying on default inflation or Wish/KYC special transport. |
| A-25 (original N-06) | adopted | Revised active-funded-plan CHECK requires price/currency/cadence/share mode and intentional-zero reason; adversarial document tests replace syntax-only confidence. |
| A-26 (original N-07) | adopted | Integration stores real `partner_organization_id`, same-ID CHECK/FK and a proven activation gate, not fabricated registration data. |
| A-27 (original N-08) | adopted | Founder lifecycle records `co_founder`; notice acceptance tests use founder-class recipients, whose list includes that role (`server/lib/founderAuthority.ts:12-14`). |
| A-28 (original N-09) | adopted | Live founder price remains dated/admin-configured; no wholesale seed or automatic-renewal promise is added. |

### Business and scope review

| Finding ID | Disposition | Change, section or reason |
|---|---|---|
| B-01 | converted to an owner decision | O-API-12 blocks active-sponsored advance checkout pending unused-time policy and safe durable implementation. The suggested “transaction-safe listener” is not a valid atomic fix: both emits follow commit and the bus is non-durable/best-effort (`server/paymentGatewayAdapter.ts:537-539,1219-1221`; `server/lib/billingEvents.ts:10-16,42-54`). |
| B-02 | converted to an owner decision | O-API-13 chooses non-sacred disclosure with explicit residual Billing contradiction or narrow sacred waiver; lifecycle and Wave 2 remove the unsupported promise that untouched Billing changes. |
| B-03 | converted to an owner decision | O-API-14 chooses exact network modules/quotas. Profile contract/Wave 3 explicitly add route/wizard gating and retain paid-module policy, without fake comped standing. |
| B-04 | adopted | Money-reader contract/Wave 2 split receivables from payables, expose own obligations and service dates and retain paid ARR definition. Accounting recognition/any recurring measure is O-API-20, not an automatic wholesale ARR claim. |
| B-05 | adopted | Privacy/economics sections exclude integration-originated companies from legacy rev-share, including partial-operation origin; all-tier consent is separate and intentional-zero funding requires no fake obligation. |
| B-06 | adopted | Privacy/browser disclosure identifies existing valuation/raise/holdings gap and assigns consent-aware redaction in Wave 1 with legacy-company retention, rather than claiming current attribution is already safe. |
| B-07 | converted to an owner decision | O-API-18 establishes DPA/legal basis, per-applicant evidence, decline/resend suppression, minimisation and withdrawal. RN-02 correctly completes the previously incomplete adopted-policy trace: the deterministic transform retains the written-DPA paragraph, while execution/legal compliance still require owner/counsel approval (`client/src/lib/legalDocs.ts:43`; `client/src/lib/legalDocsV2.ts:203-208,243-252,261`). |
| B-08 | converted to an owner decision | O-API-15 proposes a bounded Week-1 human procedure/later admin linker, not permission to mutate live data; O-API-16 defers CSV. Scope, waves and D-API-07/11/15 reflect both. |
| B-09 | converted to an owner decision | O-API-10 asks whether to simplify inbound auth; no unverified vendor “standard practice” assertion decides it. Tax-vault reuse is rejected: it is tax-subject-specific and its read-error behaviour is not a fail-closed partner-secret store (`server/lib/vault/crypto.ts:1-18,64-92`; `server/db/migrations/0266_mspv_w1_tax_vault.sql:1-20`). |
| B-10 | converted to an owner decision | O-API-01/O-API-09 capture tier parity, monthly cancellation/annual commitment and funded-tier sync/delta model preserving dates/grant. No silent accepted-price rewrite, new full-year bill or term restart is authorised. |
| B-11 | adopted | Lifecycle, money contract and O-API-01/02 explicitly separate wholesale settlement currency from future retail pricing/currency, with no FX or combined currency totals. |
| B-12 | adopted | DDL/admin readiness names the existing owner-entered organisation action and blocks integration activation until a real same-ID parent exists; no substitute organisation is inserted. |
| B-13 | adopted | Wave 1 uses status GET; delivery/version tables, endpoint routes and Group B delivery ownership move to Wave 2. O-API-19 can re-sequence only before freeze if Day-1 push is necessary. |
| B-14 | adopted | Assumptions, owner decisions and numbered intake now include legal readiness, sacred UI, unused time, network boundaries, Week-1 cohort, CSV, auth and tier/currency/cadence questions. |
| B-15 | declined with reason | Its invented feasibility tier prices at lines 16/47 and duration estimate at line 133 are not in the file: those lines cover relationship spine, payment splitting and non-round surfaces respectively (`api_hub/preflight/FEASIBILITY_REPORT_2026-11-10.md:15-17,45-47,130-134`). Its claim this author introduced inbound HMAC is also wrong: feasibility line 98 already requires it (`api_hub/preflight/FEASIBILITY_REPORT_2026-11-10.md:98`). Genuine Billing, rev-share and browser-privacy gaps are handled under B-02/B-05/B-06; they are not declined. |
| B-16 | adopted | Deferrals narrow general backfill around proposed O-API-15, retain decline/withdrawal outside purge deferral, add CSV deferral and preserve dated unauthenticated public-only live evidence. |

### Security and consistency review

| Finding ID | Disposition | Change, section or reason |
|---|---|---|
| C-01 | adopted | Authentication specifies one raw-buffer protocol binding key/host/path/idempotency, exact query policy, parser/encoding rejection, vectors and no bridge default. |
| C-02 | adopted | Fixed method/template uniqueness excludes body values, digest is client bytes/target not mutable resolved plan, all writes require idempotency, and states/headers/410 are explicit. |
| C-03 | adopted | Names proposed partner-only store, unique exact-row refs, two-secret runtime issuance, dummy verification and fail-closed retrieval. Literal external deletion “in the same [SQLite] transaction” is not promised: durable SQL deny/audit precedes recoverable external cleanup. |
| C-04 | adopted | Both credential and partner-mode quotas, configured active-key cap and trusted-IP pre-auth precede reservation; 429 reserves nothing and carries actual Retry-After. |
| C-05 | adopted | Unknown scopes reject, machine isAdmin is false, resend has separate scope, reasoned admin issue/rotate/revoke/scope/activate/replay routes are explicit, and partner cannot activate endpoints. |
| C-06 | adopted | Webhooks pin validated DNS address/TLS hostname, reject any unsafe answer/redirect, keep immutable URL/secret versions, require admin activation/current consent, reject unapproved round events and publish exact minimal keys, unordered at-least-once and safe error codes. |
| C-07 | adopted | Universal data boundary spells out key/link/tenant/contact/attribution/spine predicate and identical foreign 404. Company-scoped sponsorship/events reuse it; endpoint routes additionally require exact integration ownership. Real organisation parent is an activation gate. |
| C-08 | adopted | Sandbox boot refuses production identity/path, runtime cannot read live secret namespace, production rejects local test rows and BluePrint is excluded from fixtures/profile/link writers/selectors. |
| C-09 | adopted | Local sanitised failure boundary precedes global logger; activity/log/evidence/response policy forbids founder email, raw bytes/tokens/headers/secrets and public health additions. |
| C-10 | adopted | Generated partner OpenAPI is per-wave path allowlist, excludes admin/internal/secret/financial/invitation/round material, uses schema placeholders and sandbox-only server until approval. |
| C-11 | adopted | Money-reader table names every identified sum/filter path and treatment, excludes new obligations from old totals, separates direction/currency and uses a dedicated sponsorship provenance type. |
| C-12 | adopted | Conditional CSV safety rejects authority IDs/formulas, requires per-row evidence/session partner and neutral previews; O-API-16/D-API-15 keep the importer out of planned waves. |
| C-13 | adopted | Wave 2 records direct-start internally; external subscriptions/emission are withheld until O-API-04, and Wave 3 owns override effect/audit. Delivery DDL/owning triggers are in 0307, invitation FK is removed, exact rehearsal selection/applied-name pins are specified and profile selectors refuse BluePrint. |
| C-14 | adopted | Exact unsigned integer timestamp grammar/inclusive window, unique secret refs and unordered delivery semantics are explicit in authentication/webhook/data contracts. |

Review A's separate arithmetic reproducibility note is addressed by retaining and rerunning the exact Node command under Exact pin moves, rather than counting arithmetic as an upgrade rehearsal. No unresolved reviewer finding is silently dropped; unresolved policy and implementation-authorisation questions remain O-API-01 through O-API-20, while all three received re-check verdicts and the final-polish response are distinguished below.

### Re-check disposition

The READY WITH NOTES verdicts have no remaining must-fix findings in their respective lenses; the five code notes, two business notes and eight security notes remain bounded document-contract work, not build approval (`api_hub/reviews/preflight_review_A_code_factcheck.md:253-261,310-329`; `api_hub/reviews/preflight_review_B_business_scope.md:245-253,276-279`; `api_hub/reviews/preflight_review_C_security_consistency.md:168-176,205-214`). Final-polish dispositions are:

- **A re-check R-01:** adopted in foundation DDL/triggers and key authentication: pending/unusable provisioned state, immutable issuance identity, required revoke fields and terminal revocation, retaining audited scope edits.
- **A re-check R-02:** adopted in sponsorship DDL/triggers: required revoke actor/time/reason, activation evidence for ended rows, forward-only active state and terminal ended/revoked.
- **A re-check R-03:** adopted in sponsorship snapshot trigger/write paths: insert-time plan/snapshot/hash/money immutability, explicit transactional pending supersession and stale-ID/hash refusal, preserving pending invitation reissue.
- **A re-check R-04:** adopted in link state trigger: declined/revoked terminal and accepted can only remain accepted or revoke, closing the accepted-to-held-to-invited loophole.
- **A re-check R-05:** adopted in operation response trigger: terminal response status/headers/company/completion time fixed; response body may only retire to NULL and can never be replaced/restored.
- **B re-check RN-01:** adopted in founder lifecycle, Wave 2 tests and O-API-12: sponsored end date and checkout-opening explanation on both notice and Subscribe, not a dead-end renewal action.
- **B re-check RN-02:** adopted in privacy, A-API-25, B-07 and O-API-18: verified adopted-code transform retains the written-DPA paragraph; no inference of an executed DPA, legal compliance or a new live rendering observation.
- **C re-check note 1:** adopted in Authentication and O-API-17: exact proposed GET/field and essential-event allowlists; default redacted 403/held delivery until approved, with unreadable authority denied.
- **C re-check note 2:** adopted in override audit, write paths, webhook table, Wave 2 and O-API-04: reject direct-start subscriptions and withhold outbound queueing/emission until explicit approval and specific consent.
- **C re-check note 3:** adopted in endpoint safety and Wave 2 tests: named metadata/mapped/multicast/shared ranges, zero registration connects and address pinning before activation connect.
- **C re-check note 4:** adopted in billing provenance: `sponsorship_plan` is a stored label only, never a three-value fee-resolver input.
- **C re-check note 5:** adopted in delivery/triggers/migration ownership and pin table: all delivery DDL/owning triggers in 0307, exact applied-name extractor/expect as well as copy selection.
- **C re-check note 6:** adopted in idempotency and Wave 1 tests: server-fixed method/template operation across changed resource IDs/external references; changed digest conflicts before another row or side effect.
- **C re-check note 7:** adopted in supervised reconciliation: reasoned admin action plus original provenance and later valid same-integration key, never a second company or completion by a revoked key.
- **C re-check note 8:** adopted in canonical signing and Wave 1 tests: uppercase method and explicit method-case/Authorization-versus-signed-key-ID negative vectors.

## Revision verification and limits

The following document-only Node command was run from the repository root after the SQL revision. It reads only this Markdown file and uses an isolated in-memory database with deliberately minimal synthetic parent tables, never the application connection or live SQLite.

```javascript
const fs=require('fs'), Database=require('better-sqlite3');
const text=fs.readFileSync('api_hub/preflight/PARTNER_API_HUB_PREFLIGHT.md','utf8');
const blocks=[...text.matchAll(/```sql\n([\s\S]*?)```/g)].map(m=>m[1]);
const db=new Database(':memory:'); db.pragma('foreign_keys=ON');
const parents=['contacts','partner_organizations','companies','guidance_record',
 'partner_company_relationship','comped_membership_grant','partner_billing_entries','partner_invoice_line'];
for(const name of parents) db.exec(`CREATE TABLE ${name}(id TEXT PRIMARY KEY NOT NULL) STRICT`);
for(const sql of blocks) db.exec(sql);
const strict=db.pragma('table_list').filter(r=>parents.includes(r.name)===false&&r.name.startsWith('sqlite_')===false);
console.log(JSON.stringify({sqlBlocks:blocks.length,newStrictTables:strict.filter(r=>r.strict===1).length,
 foreignKeyViolations:db.pragma('foreign_key_check').length,integrity:db.pragma('integrity_check',{simple:true})}));
db.close();
```

Actual command output after the final-polish SQL edits was `{"sqlBlocks":5,"newStrictTables":13,"foreignKeyViolations":0,"integrity":"ok"}`. The earlier unrecorded adversarial count is not relied upon as reproducible evidence; the retained command below specifically rechecks R-01 through R-05 with positive paths and synthetic transaction rollback.

Run the following separate JavaScript command with Node from the repository root. It creates only `:memory:` tables, synthetic identities, fake verifier/reference labels and synthetic monetary test inputs, not credentials, Narro tier codes or commercial prices; it never imports an application connection.

```javascript
const fs=require('fs'), assert=require('node:assert/strict'), Database=require('better-sqlite3');
const text=fs.readFileSync('api_hub/preflight/PARTNER_API_HUB_PREFLIGHT.md','utf8');
const blocks=[...text.matchAll(/```sql\n([\s\S]*?)```/g)].map(m=>m[1]);
const db=new Database(':memory:'); db.pragma('foreign_keys=ON');
const parents=['contacts','partner_organizations','companies','guidance_record',
 'partner_company_relationship','comped_membership_grant','partner_billing_entries','partner_invoice_line'];
for(const table of parents) db.exec(`CREATE TABLE ${table}(id TEXT PRIMARY KEY NOT NULL) STRICT`);
for(const block of blocks) db.exec(block);
const run=(sql,...args)=>db.prepare(sql).run(...args);
const insert=(table,row)=>{
 const fields=Object.keys(row);
 return run(`INSERT INTO ${table}(${fields.join(',')}) VALUES (${fields.map(f=>'@'+f).join(',')})`,row);
};
const T='2026-11-12T00:00:00.000Z', E='2027-11-12T00:00:00.000Z', sha='0'.repeat(64);
let checks=0;
const pass=(label,fn)=>{try{fn(); checks++;}catch(e){throw new Error(label+': '+e.message);}};
const refuse=(label,fn,re)=>pass(label,()=>assert.throws(fn,re));
for(const [table,ids] of Object.entries({
 contacts:['P1'],partner_organizations:['P1'],companies:['C1','C2','C3','C4','C5'],
 guidance_record:['G'],partner_company_relationship:['R'],
 comped_membership_grant:['GR1','GR2','GR3'],partner_billing_entries:['B1','B2'],
 partner_invoice_line:['IL1','IL2']
})) for(const id of ids) insert(table,{id});
insert('partner_integration',{id:'I1',partner_id:'P1',partner_organization_id:'P1',
 mode:'test',tenant_boundary_id:'test-boundary',status:'disabled',read_limit:10,write_limit:5,
 rate_window_seconds:60,authority_guidance_id:'G',authority_sha256:sha,
 authority_approved_by:'test-admin',authority_approved_at:T,created_at:T,created_by:'test-admin',
 updated_at:T,updated_by:'test-admin'});
const key=id=>({id,integration_id:'I1',label:'synthetic',secret_hash:'synthetic-verifier-only',
 hash_scheme:'synthetic-scheme',signing_secret_ref:'synthetic-reference-'+id,scopes_json:'[]',
 not_before:T,created_at:T,created_by:'test-admin'});
insert('partner_integration_key',key('K1')); insert('partner_integration_key',key('K2'));
pass('R-01 default provisioned status',()=>assert.equal(db.prepare(
 "SELECT status FROM partner_integration_key WHERE id='K1'").get().status,'pending'));
pass('R-01 pending activation',()=>run("UPDATE partner_integration_key SET status='active' WHERE id='K1'"));
pass('R-01 scope metadata editable',()=>run(
 "UPDATE partner_integration_key SET scopes_json='[\"companies:read\"]',last_used_at=? WHERE id='K1'",T));
for(const field of ['id','integration_id','secret_hash','hash_scheme','signing_secret_ref',
 'rotated_from_id','created_at','created_by'])
 refuse('R-01 immutable '+field,()=>run(`UPDATE partner_integration_key SET ${field}=? WHERE id='K1'`,
 field==='created_at'?E:'different'),/PARTNER_KEY_IDENTITY_IMMUTABLE/);
refuse('R-01 active to pending',()=>run(
 "UPDATE partner_integration_key SET status='pending' WHERE id='K1'"),/PARTNER_KEY_STATUS_REVERSED/);
for(const [at,actor,reason] of [[null,null,null],[T,null,'test'],[T,'test-admin',null],[T,'','test'],[T,'test-admin',' ']])
 refuse('R-01 required revocation evidence',()=>run(
 "UPDATE partner_integration_key SET status='revoked',revoked_at=?,revoked_by=?,revoke_reason=? WHERE id='K1'",
 at,actor,reason),/CHECK constraint failed/);
pass('R-01 reasoned revoke',()=>run(
 "UPDATE partner_integration_key SET status='revoked',revoked_at=?,revoked_by='test-admin',revoke_reason='test' WHERE id='K1'",T));
for(const status of ['active','pending']) refuse('R-01 revoked terminal',()=>run(
 "UPDATE partner_integration_key SET status=? WHERE id='K1'",status),/PARTNER_KEY_STATUS_REVERSED/);
refuse('R-01 revoke evidence immutable',()=>run(
 "UPDATE partner_integration_key SET revoke_reason='replacement' WHERE id='K1'"),/PARTNER_KEY_IDENTITY_IMMUTABLE/);
pass('R-01 second pending activation',()=>run("UPDATE partner_integration_key SET status='active' WHERE id='K2'"));
const op=(id,company,state='complete')=>({id,integration_id:'I1',partner_id:'P1',mode:'test',
 operation:'POST /companies',idempotency_key:'test-'+id,request_sha256:sha,key_id:'K2',
 state,company_id:company,response_status:state==='refused'?409:201,response_json:'{"stored":true}',
 response_headers_json:'{"Content-Type":"application/json"}',created_at:T,updated_at:T,completed_at:T});
for(let i=1;i<=5;i++) insert('partner_integration_operation',op('O'+i,'C'+i));
insert('partner_integration_operation',op('OF',null,'refused'));
for(const id of ['O1','OF']){
 for(const [field,value] of [['response_status',500],['response_headers_json','{}'],
  ['company_id','C3'],['completed_at',E],['response_json','{"replacement":true}']])
  refuse('R-05 terminal '+field,()=>run(
   `UPDATE partner_integration_operation SET ${field}=? WHERE id=?`,value,id),/PARTNER_OPERATION_RESPONSE_IMMUTABLE/);
 refuse('R-05 terminal state',()=>run(
  "UPDATE partner_integration_operation SET state='running' WHERE id=?",id),/PARTNER_OPERATION_IDENTITY_IMMUTABLE/);
 pass('R-05 identical response update',()=>run(
  "UPDATE partner_integration_operation SET response_json=response_json,updated_at=? WHERE id=?",E,id));
 pass('R-05 body retirement',()=>run("UPDATE partner_integration_operation SET response_json=NULL WHERE id=?",id));
 refuse('R-05 retired body cannot restore',()=>run(
  "UPDATE partner_integration_operation SET response_json='{\"stored\":true}' WHERE id=?",id),/PARTNER_OPERATION_RESPONSE_IMMUTABLE/);
}
const link=n=>({id:'L'+n,integration_id:'I1',external_ref:'synthetic-'+n,company_id:'C'+n,
 company_tenant_id:'test-tenant',relationship_id:'R',founder_invitation_id:'invite-'+n,
 create_operation_id:'O'+n,state:'invited',transfer_notice_id:'test-notice',transfer_consent_at:T,
 transfer_evidence_ref:'synthetic-evidence',created_at:T,updated_at:T});
for(let n=1;n<=5;n++) insert('partner_integration_company',link(n));
pass('R-04 accept',()=>run("UPDATE partner_integration_company SET state='accepted' WHERE id='L1'"));
for(const state of ['invited','held','declined']) refuse('R-04 accepted cannot go backwards',()=>run(
 "UPDATE partner_integration_company SET state=? WHERE id='L1'",state),/PARTNER_LINK_STATE_REVERSED/);
for(const [id,terminal] of [['L2','declined'],['L3','revoked']]){
 pass('R-04 enter terminal state',()=>run("UPDATE partner_integration_company SET state=? WHERE id=?",terminal,id));
 for(const state of ['invited','held','accepted',terminal==='declined'?'revoked':'declined'])
  refuse('R-04 terminal '+terminal,()=>run(
   "UPDATE partner_integration_company SET state=? WHERE id=?",state,id),/PARTNER_LINK_STATE_REVERSED/);
}
for(const state of ['held','invited','accepted']) pass('R-04 pre-acceptance hold recovery',()=>run(
 "UPDATE partner_integration_company SET state=? WHERE id='L4'",state));
pass('R-04 fifth founder accepts',()=>run("UPDATE partner_integration_company SET state='accepted' WHERE id='L5'"));
const plan=(id,code,zero=false)=>({id,integration_id:'I1',partner_tier_code:code,
 display_name:'Synthetic test plan',version:1,status:'active',access_profile:'full',
 sponsored_term_months:12,wholesale_minor:zero?0:100,currency:'USD',invoice_policy:'annual_advance',
 intentional_zero_reason:zero?'synthetic-zero-test':null,post_term_share_mode:'none',
 consent_guidance_id:'G',effective_from:T,created_at:T,created_by:'test-admin'});
insert('partner_sponsorship_plan',plan('PL1','synthetic_a'));
insert('partner_sponsorship_plan',plan('PL2','synthetic_b'));
insert('partner_sponsorship_plan',plan('PLZ','synthetic_zero',true));
const sponsor=(id,n,planId='PL1',zero=false)=>({id,integration_id:'I1',integration_company_id:'L'+n,
 company_id:'C'+n,partner_id:'P1',plan_version_id:planId,terms_snapshot_json:'{"synthetic":true}',
 terms_sha256:sha,status:'pending_acceptance',founder_invitation_id:'invite-'+n,
 wholesale_minor:zero?0:100,currency:'USD',created_at:T,created_by:'test-admin',updated_at:T});
insert('company_sponsorship',sponsor('S1',1));
for(const [field,value] of [['plan_version_id','PL2'],['terms_snapshot_json','{}'],['terms_sha256','1'.repeat(64)],
 ['wholesale_minor',101],['currency','CAD'],['created_at',E],['created_by','different'],
 ['id','different'],['integration_id','different'],['integration_company_id','L2'],
 ['company_id','C2'],['partner_id','different']])
 refuse('R-03 immutable pending '+field,()=>run(
  `UPDATE company_sponsorship SET ${field}=? WHERE id='S1'`,value),/SPONSORSHIP_SNAPSHOT_IMMUTABLE/);
pass('R-03 pending invitation reissue',()=>run(
 "UPDATE company_sponsorship SET founder_invitation_id='replacement-invite' WHERE id='S1'"));
refuse('R-03 no parallel live row',()=>insert('company_sponsorship',sponsor('SX',1)),/UNIQUE constraint failed/);
const supersede=(bad=false)=>db.transaction(()=>{
 run("UPDATE company_sponsorship SET status='revoked',revoked_at=?,revoked_by='test-admin',revoke_reason='pending supersession' WHERE id='S1'",T);
 insert('company_sponsorship',sponsor('S2',1,bad?'absent-plan':'PL2'));
 run("UPDATE partner_integration_company SET plan_version_id='PL2' WHERE id='L1'");
 insert('partner_integration_activity',{id:'supersession-audit',integration_id:'I1',request_id:'synthetic-request',
 actor_kind:'admin',actor_id:'test-admin',action:'pending_terms_superseded',outcome:'allowed',
 safe_detail_json:'{"old":"S1","new":"S2"}',created_at:T});
}).immediate();
refuse('R-03 failed supersession rolls back',()=>supersede(true),/FOREIGN KEY constraint failed/);
pass('R-03 old pending row survives rollback',()=>assert.equal(db.prepare(
 "SELECT status FROM company_sponsorship WHERE id='S1'").get().status,'pending_acceptance'));
pass('R-03 transactional pending supersession',()=>supersede());
pass('R-03 exactly one live replacement',()=>assert.equal(db.prepare(
 "SELECT count(*) AS n FROM company_sponsorship WHERE company_id='C1' AND status IN ('pending_acceptance','active','held')").get().n,1));
const consent=(id,n)=>insert('partner_integration_founder_consent',{id,integration_id:'I1',
 integration_company_id:'L'+n,company_id:'C'+n,scope:'sponsorship',action:'accepted',
 guidance_id:'G',guidance_sha256:sha,founder_invitation_id:'invite-'+n,created_at:T});
consent('CS1',1); consent('CS4',4); consent('CS5',5);
const activate=(id,receipt,grant,bill)=>run(
 "UPDATE company_sponsorship SET status='active',accepted_by='synthetic-founder',accepted_at=?,accepted_consent_guidance_id='G',accepted_consent_sha256=?,starts_at=?,ends_at=?,comped_grant_id=?,founder_consent_id=?,billing_entry_id=? WHERE id=?",
 T,sha,T,E,grant,receipt,bill,id);
pass('R-02 positive activation',()=>activate('S2','CS1','GR1','B1'));
for(const state of ['held','pending_acceptance']) refuse('R-02 active cannot reverse',()=>run(
 "UPDATE company_sponsorship SET status=? WHERE id='S2'",state),/SPONSORSHIP_STATUS_REVERSED/);
pass('R-02 record ended',()=>run("UPDATE company_sponsorship SET status='ended' WHERE id='S2'"));
for(const state of ['active','held','pending_acceptance','revoked']) refuse('R-02 ended terminal',()=>run(
 "UPDATE company_sponsorship SET status=? WHERE id='S2'",state),/SPONSORSHIP_STATUS_REVERSED/);
insert('company_sponsorship',sponsor('S3',4));
for(const state of ['held','pending_acceptance','held']) pass('R-02 pending hold recovery',()=>run(
 "UPDATE company_sponsorship SET status=? WHERE id='S3'",state));
refuse('R-02 unaccepted cannot end',()=>run(
 "UPDATE company_sponsorship SET status='ended' WHERE id='S3'"),/SPONSORSHIP_STATUS_REVERSED/);
pass('R-02 activate eligible held row',()=>activate('S3','CS4','GR2','B2'));
for(const [at,actor,reason] of [[null,null,null],[T,null,'test'],[T,'test-admin',null],[T,'','test'],[T,'test-admin',' ']])
 refuse('R-02 required revoke evidence',()=>run(
 "UPDATE company_sponsorship SET status='revoked',revoked_at=?,revoked_by=?,revoke_reason=? WHERE id='S3'",
 at,actor,reason),/CHECK constraint failed/);
pass('R-02 reasoned active revoke',()=>run(
 "UPDATE company_sponsorship SET status='revoked',revoked_at=?,revoked_by='test-admin',revoke_reason='synthetic test' WHERE id='S3'",T));
for(const state of ['active','held','pending_acceptance','ended']) refuse('R-02 revoked terminal',()=>run(
 "UPDATE company_sponsorship SET status=? WHERE id='S3'",state),/SPONSORSHIP_STATUS_REVERSED/);
refuse('R-02 revoke evidence immutable',()=>run(
 "UPDATE company_sponsorship SET revoke_reason='replacement' WHERE id='S3'"),/SPONSORSHIP_SNAPSHOT_IMMUTABLE/);
insert('company_sponsorship',sponsor('SZ',5,'PLZ',true));
pass('R-02 intentional-zero activation without obligation',()=>activate('SZ','CS5','GR3',null));
pass('R-02 invoice line first attachment',()=>run(
 "UPDATE company_sponsorship SET invoice_line_id='IL1' WHERE id='S2'"));
refuse('R-02 invoice line cannot be replaced',()=>run(
 "UPDATE company_sponsorship SET invoice_line_id='IL2' WHERE id='S2'"),/SPONSORSHIP_TERMS_IMMUTABLE/);
pass('foreign keys after adversarial checks',()=>assert.equal(db.pragma('foreign_key_check').length,0));
pass('integrity after adversarial checks',()=>assert.equal(db.pragma('integrity_check',{simple:true}),'ok'));
console.log(JSON.stringify({checksPassed:checks,foreignKeyViolations:0,integrity:'ok',
 scope:'R-01..R-05 SQL sketches only; no handler, cryptography, SSRF or live proof'}));
db.close();
```

Actual retained-command output was `{"checksPassed":105,"foreignKeyViolations":0,"integrity":"ok","scope":"R-01..R-05 SQL sketches only; no handler, cryptography, SSRF or live proof"}`. This includes positive/intentional-zero activation, pending reissue and transactional supersession/rollback as well as the new negative transitions; it is not a claim that the future service checks ran.

The adversarial verification excludes proof of application handlers, real parent schemas, concurrency, actual migrations, cryptographic correctness, network SSRF behaviour and live state changes. Those remain builder/reviewer gates, together with complete write-door inventory, owner answers and the separate cohort-linker design if commissioned; no original-review verdict is upgraded by these document checks.

The recorded Node upgrade-arithmetic command was rerun and reproduced the conditional pin table. Citation verification opened referenced local files/ranges, disposition verification checked every expected A/B/C ID once, style checks found no em dash/exclamation/Markdown italics, and `git diff --name-only -- server client shared migrations scripts` plus `git diff --cached --name-only` returned empty; no tracked source edit or staged change is claimed.

## Readiness conclusion

The proposed programme remains additive, but feasibility understated consent timing, idempotency, expired-comped notice history, billing taxonomy, bridge durability, sandbox isolation and recurring-share work; verified corrections/reuse seams are above. All three independent re-checks returned READY WITH NOTES and zero must-fix in their respective lenses, with the final-polish dispositions recorded above; this is ready for owner decision review, not READY for build (`api_hub/reviews/preflight_review_A_code_factcheck.md:253-261`; `api_hub/reviews/preflight_review_B_business_scope.md:245-253`; `api_hub/reviews/preflight_review_C_security_consistency.md:168-176`). No new independent sign-off on the final-polish edits, application test pass, migration execution or production activation is claimed.

Build remains blocked on the owner's additional requirements/final decisions, approved consent and security architecture, confirmed commercial/tier configuration, a frozen write-door inventory for Wave 3 and the required independent reviews. No existing functionality is authorised for removal or bypass, and no price, key, live write or automatic renewal is introduced by this pre-flight.
