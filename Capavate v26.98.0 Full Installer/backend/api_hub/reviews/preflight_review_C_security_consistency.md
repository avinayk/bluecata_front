# Pre-flight review C: security, consistency and completeness

## Verdict

GO WITH CHANGES. Twelve must-fix items. The programme direction is additive and mostly fail-closed, and this pre-flight already withholds build permission. It is not yet an acceptable security contract. A builder who followed the literal signature string, the unnamed secret manager, the required spine foreign key, and the bridge reuse would ship replay, secret-storage, and isolation defects.

This was a document review of `api_hub/preflight/PARTNER_API_HUB_PREFLIGHT.md` against the owner request and the cited code at HEAD `4e08b3c2`. No application file was edited. No login, credential, live SQL, or write was made. The public health observations in the pre-flight were not re-fetched; the code citations below were opened.

Build stays blocked until these must-fix corrections are edited into the pre-flight and re-reviewed. Do not treat the current text as the acceptance contract for authentication, webhooks, or tenant checks.

## Must-fix

### C-01 Signature bytes are not the bytes the server will verify

Severity: must-fix.

Pre-flight: "sign `timestamp + newline + UPPERCASE_METHOD + newline + rawPathAndCanonicalQuery + newline + rawBodyBytes`" (`PARTNER_API_HUB_PREFLIGHT.md:514`). The idempotency key, key id, scheme, and host are not in that string. "rawPathAndCanonicalQuery" is not defined. The same section says to reuse the bridge signing design (`:64`, `:88`).

Code: the global JSON parser stores a buffer and inflates by default (`server/lib/kycUploadTransport.ts:19-28`). The bridge receiver verifies `JSON.stringify(req.body)`, not the wire bytes (`server/lib/collectiveBridgeReceiver.ts:627`; the same pattern is at `server/lib/bridgeRuntime.ts:236` and `server/paymentGatewayAdapter.ts:1052`). `hmacSign` and `verifyHmac` default to the module secret, which falls back to the hardcoded string `capavate-collective-bridge-shared-secret` when the environment is unset (`server/bridgeStore.ts:308-313,598-602`).

Correction: define one byte string and publish vectors. Include the key id, an exact decimal timestamp, the uppercase method, scheme and host, one stated path and query canonical form, the `Idempotency-Key` header, and the exact body buffer. Reject ambiguous encoding, duplicate signing or idempotency headers, unsupported content type, and compression. Mount a partner-only parser with inflation off. If the raw buffer is missing, return 401. Never re-serialise `req.body`. Never call `hmacSign` or `verifyHmac` without an explicit partner secret. A missing partner secret fails closed. It must not fall through to the bridge default. Bind the host so a captured sandbox request cannot be replayed at the live origin even if key material is copied.

### C-02 Idempotency uniqueness can be defeated by the body

Severity: must-fix.

Pre-flight: uniqueness is `(partner_id, mode, operation, idempotency_key)`, and "operation includes HTTP action and resource target" (`PARTNER_API_HUB_PREFLIGHT.md:273,521`). The digest includes "selected immutable plan and authority version" (`:521`). The status list has no in-progress code and no 410 (`:497`), although retention later names 410 (`:524`). `POST /companies` requires an idempotency key (`:484`). `PATCH /companies/{id}/sponsorship` and the webhook writes do not (`:486-490`).

Code: there is no existing partner idempotency ledger. The portfolio recovery paths are card and referral replay only, which the pre-flight already qualifies. The new rule is what a builder would implement.

Correction: the unique key is partner, mode, route template, and idempotency key. The route template must not contain `externalRef` or any other body field. A changed body with the same key is 409, including after key rotation. The digest is the client request bytes, not a server-resolved plan or authority version that can change between retries. Only `complete` returns the stored allowlisted response. `running` returns one named retryable status and does not execute again. `held` does not execute again. Every write in the endpoint table requires `Idempotency-Key`. Put 409, the in-progress status, and 410 `IDEMPOTENCY_RESPONSE_RETIRED` in the status contract. Stored headers are an allowlist, not a denylist, and do not include `Location` or `Set-Cookie`.

### C-03 Signing secret has no store, and the tax vault is the wrong one

Severity: must-fix.

Pre-flight: "a separate per-key HMAC signing secret held by an approved secret manager, referenced by `signing_secret_ref`" (`PARTNER_API_HUB_PREFLIGHT.md:513`). Issuance says "secret is shown once" (`:512`), singular. Rotation and revocation are status columns (`:236-247`) without a retrieval or destroy rule. A-API-11 (`:707`) and O-API-10 (`:733`) defer the store to a later sign-off.

Code: `server/lib/vault/crypto.ts:1-16,20,145-146` seals tax identifiers with `MSPV_VAULT_KEY_V1`. It is not a general secret manager. Migration `0266_mspv_w1_tax_vault.sql:1-20` allows only investor, entity, and vehicle subjects. `keyState` returns present if the key-check table cannot be read (`crypto.ts:67-70,88-90`). The server does not refuse to boot when that key is absent (`crypto.ts:5-6`). Health reports a state, not the key (`crypto.ts:112-116`).

Correction: forbid `tax_identity`, `sealTaxIdentifier`, and `MSPV_VAULT_KEY_V1` for partner secrets. Name the store. The reference is bound to one key id and one integration id, is unique, and is resolved only from that key row, never by walking `rotated_from_id`. Retrieval failure is 503, not a bridge fallback and not a fail-open key check. Revoke deletes or disables the secret in the same transaction that sets key status. Issuance shows two values once, the API authentication secret and the HMAC signing secret, and neither is written to a file, log, activity row, stored response, or OpenAPI example. The API secret stays a salted one-way verifier. Constant-time compare follows the length check already in `bridgeStore.ts:602-616`, including a dummy verify for an unknown key id so timing does not reveal existence.

### C-04 Many keys bypass the throttle, and a 429 can consume the idempotency key

Severity: must-fix.

Pre-flight: "keying credential ID plus operation class and partner-wide protection" and "429 and integer-second `Retry-After`" (`PARTNER_API_HUB_PREFLIGHT.md:525`). It does not say both buckets must pass, does not cap active keys, and does not order the throttle before reservation. The reuse citation is `rateLimit.ts:527-555`.

Code: `durableTick` is a single bucket (`server/lib/rateLimitStore.ts:182-213`). The login limiter returns 429 with `retryAfterMs` in the JSON body and sets `X-RateLimit-*` headers. It does not set `Retry-After` (`server/lib/rateLimit.ts:527-555`). Existing limits are per authenticated user or trusted client IP (`rateLimit.ts:21-31`), not per partner key. Copying that 429 shape would miss the header the new contract promises.

Correction: allow the request only when the credential bucket and the partner-plus-mode bucket both accept the tick. Cap active keys per integration in configuration. Absent, invalid, or above-ceiling limits are 503, not unlimited. Pre-auth abuse protection uses the existing trusted-proxy resolver and is not keyed by a caller-supplied key id. Run it before secret verification, and run both quota ticks before idempotency reservation. A 429 must not leave a reservation. Set the `Retry-After` header from the stored reset. Do not change legacy browser limits.

### C-05 Unknown scopes and an admin-shaped machine principal are not closed

Severity: must-fix.

Pre-flight: scopes are an allowlist with no wildcard (`PARTNER_API_HUB_PREFLIGHT.md:516`). Key issuance, scope expansion, and secret rotation "remain admin-session operations" (`:492`). The machine principal must not be a fabricated session (`:65`). `scopes_json` is unconstrained text (`:243`). No admin route, middleware, or reason is named for minting. `companies:write` covers both create and invitation resend (`:484-486`). `webhooks:manage` can request a destination (`:489`).

Code: `requireAdmin` is an authenticated `isAdmin` check (`server/lib/authMiddleware.ts:77-88`). `requireFounder` lets an admin pass another company's ownership check (`authMiddleware.ts:99-101`). Round registration lets `actor.isAdmin` pass with a reason, and the actor flag is copied from `userContext.isAdmin` (`server/lib/companyEntitlement.ts:243-250,272-274`). A partner key that is stuffed into that context would inherit both exceptions. The pre-flight says network denial runs before admin bypass (`:201`), but it never says the machine principal's `isAdmin` is forced false.

Correction: reject a key whose `scopes_json` contains anything outside the allowlist. Do not ignore unknown entries and continue. Name the admin routes, require `requireAdmin`, require a reason for issue, rotate, revoke, and scope change, and write that audit in the same transaction. The integration principal has `isAdmin` false and must not be passed to `requireFounder` or `decideCompanyEntitlement`. Resend stays a separate scope unless the pre-flight states why create implies reissue. Partner `webhooks:manage` cannot move an endpoint from pending to active. That activation is the admin decision in C-06.

### C-06 Webhook delivery can be redirected, re-signed with the wrong secret, or widened

Severity: must-fix.

Pre-flight: reject private and metadata addresses "for every DNS resolution and connection" and recheck on every attempt (`PARTNER_API_HUB_PREFLIGHT.md:544`). One `signing_secret_ref` and one `signing_version` sit on the endpoint row (`:312-313`). Delivery stores `signing_version` but not the secret ref (`:331-349`). `round.registered` is "not subscribed by default" (`:539`). The envelope reuses bridge fields including trace and chain metadata, then says to adapt them (`:530`). Activation is "pending until approved verification" (`:489`), without saying who approves.

Code: no partner webhook sender exists. The bridge inbound path is not a model for SSRF or for raw-body signing (`server/lib/bridgeRuntime.ts:236`). There is no existing private-address denylist for outbound partner calls.

Correction: resolve, reject, and connect to the same address. Use the hostname only as TLS server name. If any answer is loopback, private, link-local, unspecified, IPv4-mapped private, or a metadata address, including `169.254.169.254` and `169.254.170.2`, do not connect. Do not follow redirects. Add a signing-secret version table so rotation cannot overwrite the ref a queued delivery still needs. Admin replay resets delivery state only and cannot create a second business event or invoice. `pending` to `active` is an admin action after the SSRF checks, not a partner-key success. Reject `round.registered` in `subscribed_events_json` until an owner flag exists. "By default" is not fail-closed. List the exact JSON keys that may leave. Omit trace, chain metadata, actor IP, founder email, user id, and wholesale amount. State that delivery is at-least-once and not ordered, or add a per-company sequence. `last_error_code` is an allowlisted code, not the partner response body.

### C-07 The isolation predicate is not written, and the required spine parent is not the partner identity

Severity: must-fix.

Pre-flight: every company read and write checks the integration link, the current relationship, invitation authority where applicable, and the company tenant. A foreign id returns 404 (`PARTNER_API_HUB_PREFLIGHT.md:175`). `relationship_id` is `NOT NULL` and references `partner_company_relationship` (`:281`). Setup must prove the contact and the organisation are the same partner, must see `ensurePcr` succeed, and must not create a substitute organisation (`:213`). `tenant_boundary_id` is not a grant of every company in that tenant (`:356`).

Code: browser auth takes `partnerId` from the team member and loads `contacts` (`server/lib/requirePartnerAuth.ts:67-78`). The spine foreign key is `partner_organizations(id)` (`server/db/migrations/0136_wave_c2_partner_company_relationship_spine.sql:93-99`). `ensurePcr` returns null when that parent is missing (`server/partnerCompanyRelationshipStore.ts:169-185`). The attribution hook that calls the spine is non-fatal (`server/partnerWorkspaceStore.ts:2041-2050`). Invitation authority does not read the spine. It requires one `company.created` audit row and a live `partner_attributions` row for that contact id (`server/lib/founderInviteAuthority.ts:49-67`). Companies have `tenant_id` (`server/db/connection.ts:3108-3111`). The consortium pipeline comment records that `partner_organizations` can be empty because partners live in `contacts`, and that inventing an organisation row fabricates registration data (`server/partnerConsortiumRoutes.ts:955-974`). Approval provisioning can insert an organisation with the same id as the contact (`server/consortiumApplyStore.ts:1581-1596,1661-1670`). That is not true of every contact-only partner.

Correction: write the predicate a builder must use. The key supplies integration id, mode, and contact id. The link row must match that integration and the requested company, and must not be revoked. `companies.tenant_id` must equal the stored company tenant. A live `partner_attributions` row must match the contact id and company. Any miss is 404, with the same body for unknown, foreign, and revoked. Do not authorise from `tenant_boundary_id`, from a body partner id, or from a null spine. Do not insert a substitute `partner_organizations` row to satisfy the foreign key. If the approved partner has no organisation row whose id equals the contact id, integration activation is blocked. Do not make `relationship_id` `NOT NULL` until that parent is a proven launch gate. The same predicate covers sponsorship and webhook routes, not only `/companies/{id}`.

### C-08 Sandbox isolation does not cover the secret namespace or a test row in production

Severity: must-fix.

Pre-flight: a separate demo process and database, test keys rejected by the live origin, live keys rejected by the sandbox (`PARTNER_API_HUB_PREFLIGHT.md:549-551`). It does not say the sandbox credential can or cannot read live `signing_secret_ref` values. It does not say a `mode=test` row in the production database is rejected, only that a test key sent to the live origin is rejected.

Code: `AIRWALLEX_MODE=test` is process-level payment routing (`server/lib/paymentGatewayResolver.ts:87-110`). Production boot refuses stub mode (`server/index.ts:532-551`). Neither check is a partner-tenant boundary. The tax-vault key is one environment variable for the process (`server/lib/vault/crypto.ts:20`).

Correction: the sandbox process refuses to boot against the production database path and cannot read live secret refs. The production process rejects `mode=test` even if that row is in the production database. Do not share `MSPV_VAULT_KEY_V1` or the partner signing-secret namespace across the two processes. Keep the existing statement that `AIRWALLEX_MODE=test` is not tenancy. Tests must not use BluePrint Catalyst Limited `co_a2e5ca95c358` or any live company row.

### C-09 Failures can fall through to a handler that logs the error and returns its message

Severity: must-fix.

Pre-flight: pre-authentication failures use a redacted security log and must not trust a raw Authorization value (`PARTNER_API_HUB_PREFLIGHT.md:471`). Activity stores a redacted request id, key, action, outcome, and `safe_detail_json` (`:473`). 503 returns a reason code and no signature input (`:498`). The denylist for stored responses excludes cookies, Authorization, invitation URLs, and secrets (`:523`). It does not say the global error handler is out of bounds, and it does not denylist founder email in activity.

Code: the process error handler logs the error object and returns `err.message` (`server/index.ts:405-428`). A signature error whose message includes the canonical string or the expected MAC would be logged and sent to the client. `vaultKeyHealthValue` returns a boolean or `invalid` or `mismatch`, not the key (`server/lib/vault/crypto.ts:112-116`).

Correction: partner authentication and signature failures are caught at the route and mapped to the stable 401 or 503 body before this handler. They do not include the signature input, the expected MAC, or SQL. Logs and activity denylist Authorization, `X-Partner-Signature`, both secrets, the raw body, invitation tokens, and claim URLs. Unknown key and bad secret are the same partner-visible 401. Do not add key counts, secret refs, or webhook URLs to `/api/healthz`. State whether founder email may appear in activity. The evidence rule already forbids emails in evidence directories (`:643`). The activity table needs the same ruling.

### C-10 The OpenAPI rule does not say what the generated document must omit

Severity: must-fix.

Pre-flight: generated OpenAPI 3.1 describes API-key auth, HMAC bytes, the five-minute rule, scopes, quota headers, conflicts, response states, and webhook schemas (`PARTNER_API_HUB_PREFLIGHT.md:499`). Generation and allowlist tests gate merge. Nothing says the document excludes admin routes, example secrets, wholesale prices, invitation URLs, `round.registered`, or internal table names.

Code: no OpenAPI document exists in the searched routes, which the pre-flight already records (`:145-148`). The leak is in what a generator would emit from the schemas and from bridge examples. The bridge fallback secret is a string in source (`server/bridgeStore.ts:308`).

Correction: the partner document's path list equals the partner endpoint table and contains no admin mint, rotate, or replay route. Examples use obvious placeholders. They do not contain a real or bridge-fallback secret, a wholesale amount, an invitation URL, a founder email, `round.registered`, or a physical column name. The server URL is the sandbox until the owner authorises a live listing. The changelog does not include a reproduction of a signature or SSRF bypass.

### C-11 Storing wholesale in `commission_minor` and preserving the old filter leaks it into admin totals

Severity: must-fix.

Pre-flight: wholesale amount goes in the existing `commission_minor` column, `entry_kind` is `sponsored_membership`, and `computed_via` is `sponsorship_plan` (`PARTNER_API_HUB_PREFLIGHT.md:416`). "all reporting readers must classify the new kind explicitly and preserve old `NOT IN`/kind filters rather than let generic commission totals absorb it" (`:416`).

Code: the admin partner P&L query keeps every row whose kind is not `company_referral_fee` or `company_referral_adjustment` (`server/lib/partnerFeeAdminRoutes.ts:474`). A new `sponsored_membership` row would be included, and its wholesale would be presented as `commissionMinor`. The referral payout sum does the opposite and keeps only `referral_commission` (`server/partnerConsortiumRoutes.ts:316-319`). Preserving both filters unchanged does not have one effect. `ComputedVia` is only `partner_override`, `tier_default`, or `platform_default` (`server/lib/partnerFeeResolver.ts:27-28`). `partner_billing_entries.entry_kind` is added as free text with default `referral_commission` (`server/db/connection.ts:2094-2101`). Invoice lines are a different allowlist and do accept `subscription` (`server/db/migrations/0153_wave5_money_captable.sql:420-421`), which matches the pre-flight's invoice-line choice.

Correction: name every reader that sums `commission_minor` or filters `entry_kind`, and change those readers in the same wave as the insert. Do not tell the builder only to preserve `NOT IN` filters. Either stop using `commission_minor` for wholesale, or add an explicit exclusion and a test that the admin P&L and the partner referral total do not move when a sponsorship obligation is inserted. Do not send `computed_via='sponsorship_plan'` through a switch that only knows the three existing values. This is a disclosure and money-classification defect, not a new price. No wholesale figure is invented here.

### C-12 CSV can carry a partner id, skip per-row authority, or store a formula

Severity: must-fix.

Pre-flight: CSV uses the shared command, preview does not write, and formula escaping applies to the results download (`PARTNER_API_HUB_PREFLIGHT.md:458,505-506`). It does not say the file cannot contain a partner id, tenant id, or existing company id. It does not say each row persists the same third-party authority evidence as the single-company form. Wave 1 must reject unsupported commercial fields rather than drop them (`:658`). That part is right and must stay.

Code: the single-company path records a typed-name or tick envelope against `company:${companyId}` before creation (`server/partnerPortfolioCompanyRoutes.ts:520-527`; method union at `server/lib/wave214ThirdPartyAuthorityStore.ts:78-93`). Invitation authority later depends on audit origin and attribution for that partner id (`server/lib/founderInviteAuthority.ts:49-67`), not on a batch-level tick. Browser auth takes the partner id from the session (`server/lib/requirePartnerAuth.ts:67-78`).

Correction: CSV and browser routes ignore and reject partner id, tenant id, and existing company id columns. Each confirmed row calls the shared command with the session partner only and persists the same authority evidence the single-company path persists, tied to that new company. A file-level tick is not enough. Neutralize formula prefixes at intake, not only on the results download, so a later admin export of the company name cannot become a formula. Preview must not reveal whether an email belongs to a founder outside this partner. Keep the rule that Wave 1 rejects tier and price columns instead of discarding them.

## Should-fix

### C-13 Wave ownership, one foreign key, and two pin quotes are incomplete

Severity: should-fix.

Pre-flight: Wave 2 records a direct-start override audit (`PARTNER_API_HUB_PREFLIGHT.md:465,667,670`) before Wave 3 creates `company_access_profile` (`:436-448`). Webhook endpoint routes are in the API table (`:488-490`) but Wave 1 groups do not name an owner for them (`:656-658`). `founder_invitation_id` references `founder_team_invitations` (`:282`). The rehearsal pin quotes `"304" → "306"` (`:610`) and cites `mspv/tools/upgrade_rehearsal.sh:232-245`.

Code: `founder_team_invitations` is created by a route ensure, with `token_hash` and no migration (`server/partnerPortfolioCompanyRoutes.ts:104-117`). The rehearsal shapes still glob `030[0-4]_*.sql` (`mspv/tools/upgrade_rehearsal.sh:237-243`). Moving the ledger number without changing that glob applies none of the new files. The profile admin writer is not told to refuse `co_a2e5ca95c358`.

Correction: Wave 2 may record that a canonical paid subscription started. The access effect and override audit belong to Wave 3, when the profile table exists. Name one group owner for webhook endpoint routes. Do not add a migration foreign key to a table that is only ensured at runtime, and keep storing `token_hash` only. Quote the rehearsal globs in the pin table and require them to list the new filenames. The profile writer and admin company selector refuse BluePrint Catalyst Limited `co_a2e5ca95c358`.

### C-14 Timestamp grammar, secret-ref uniqueness, and event order are still unspecified

Severity: should-fix.

Pre-flight: the replay window is five minutes either way, timestamp is UTC epoch seconds, and the server clock is authoritative (`PARTNER_API_HUB_PREFLIGHT.md:515`). Delivery is at-least-once (`:542`). `signing_secret_ref` is not unique (`:242,312`).

Code: the Airwallex verifier checks a signature over timestamp and body and does not itself enforce a window (`server/lib/airwallexGateway.ts:430-447`). Do not copy that omission. The partner contract does state a window, which is the right direction.

Correction: accept only an exact integer-second timestamp, state whether the five-minute bound is inclusive, and reject fractional, signed, and overflow values. Make `signing_secret_ref` unique and resolve it only from the authenticated key row. Tell consumers that events are not ordered, unless C-06 adds a sequence. These are smaller than C-01 and C-03, but a builder will guess them if they stay blank.

## Checks that held

- Assumptions A-API-01 through A-API-24 each have an id and a failure rule. Open decisions O-API-01 through O-API-11, deferrals D-API-01 through D-API-14, and intake items RI-API-01 through RI-API-05 are numbered without gaps.
- Migration numbers 0305, 0306, 0307, 0308, 0309, and 0310 are each used once. Wave 4 reserves none. The inspected highest file is `0304_mspv_w5_guidance_seed.sql` (`server/__tests__/helpers/mspvReleasePin.ts:59-61`).
- The quoted current pins that were opened match the tree: version `26.86.0` and previous `26.85.0` (`mspvReleasePin.ts:4-5`); installer version literals (`scripts/verify-install.mjs:48,123`); smoke version and ledger 304 (`mspv/tools/smoke_boot.sh:33-34,59`); admin nav 67, Consortium Partners 7, Pricing and Fees 5 (`server/__tests__/ux_w5_a_nav_routes.test.ts:89-131`); fee tabs 23, eight groups, 31 tablist children, 22 hidden panels (`client/src/pages/admin/__tests__/pp2666_w1_admin_fees_navigation_dom.test.tsx:293,310-314,366,376`; `client/src/components/__tests__/wave188_admin_fees_readable_dom.test.tsx:527`). The upgrade arithmetic in the pre-flight matches subtraction from those baselines. The unquoted rehearsal glob is C-13, not a wrong version literal.
- The eleven proposed tables match the three SQL sketches. Referenced `contacts`, `guidance_record`, `companies`, `partner_company_relationship`, `comped_membership_grant`, `partner_billing_entries`, and `partner_invoice_line` exist. `founder_team_invitations` exists only as runtime DDL, which is C-13.
- Each partner endpoint in the table has a scope. The shared list covers 400, 401, 403, 404, 409, 429, and 503. The missing admin contract is C-05. The missing in-progress and 410 statuses are C-02.
- Nothing in the pre-flight removes navigation, the single-company form, or `/admin/integrations`. Network denial is specified before the membership flag and the admin bypass. FX is not added. The public founder price is labelled a point-in-time observation and is not copied into a plan default. No credential is written in the document. The document does not claim the three reviews or a green gate run.

## What must change before this pre-flight can be accepted

Edit C-01 through C-12 into the pre-flight. Do not start a build from the current signature string, secret-manager sentence, spine foreign key, or webhook activation sentence. After those edits, this review should be re-run against the revised text. The should-fix items should be closed in the same edit if the owner wants one revision rather than a second pass.

## Re-check

Date: 12 November 2026. Document review of the revised `api_hub/preflight/PARTNER_API_HUB_PREFLIGHT.md` only. No application file was edited. No login, credential, live SQL, or write was made. The author's revision health GET was not repeated.

### Verdict

READY WITH NOTES. Remaining must-fix items: none.

C-01 through C-14 are adopted in the contract text, not only in the disposition table. The authentication, idempotency, rate-limit, scope, webhook, tenant-isolation, sandbox, and OpenAPI sections now read as an acceptable security contract if a builder follows those sentences and does not treat an open owner decision as approval. This re-check does not authorise build. O-API-10, O-API-17, and O-API-04 remain open. The author's in-memory sketch result is not proof of handlers, SSRF, or cryptography.

### Disposition check

| ID | Result |
|---|---|
| C-01 | Closed. The write string is `CAPAVATE-PARTNER-V1`, key id, unsigned integer seconds, method, `https`, configured authority, canonical path, empty canonical query, `Idempotency-Key`, then the raw body buffer. Authority is the process endpoint, not a forwarded Host. The partner parser has inflation off. Missing buffer, compression, duplicate headers, and re-serialised JSON are rejected. Bridge helpers and the fallback secret are forbidden. |
| C-02 | Closed. Uniqueness is partner, mode, fixed method plus route template, and idempotency key. The template must not contain a body or external reference. The digest is client bytes, with target ids in the digest rather than the unique key. Every partner POST and PATCH requires the key. `running` is 409 `OPERATION_IN_PROGRESS` and does not run again. `held` does not run again. Stored headers are an allowlist and exclude `Location` and `Set-Cookie`. 410 `IDEMPOTENCY_RESPONSE_RETIRED` keeps the tombstone. |
| C-03 | Closed, with one accepted deviation. The proposed store is AWS Secrets Manager, partner-only test and live namespaces, unique refs, no walk of `rotated_from_id`, two secrets shown once, dummy verify, and 503 on retrieval uncertainty. Tax vault, `sealTaxIdentifier`, and `MSPV_VAULT_KEY_V1` are forbidden. External deletion is not claimed to share the SQLite transaction: status and audit commit first and later requests are denied, then cleanup runs. That does not reopen the hole if status is checked before the secret is used. |
| C-04 | Closed. Trusted-IP pre-auth runs before secret verification. Both the credential bucket and the partner-plus-mode bucket must accept before reservation. A 429 writes no operation row and sets integer-second `Retry-After` from the stored reset. Missing, invalid, or above-ceiling limits, including the active-key cap, are 503. Legacy browser limits stay unchanged. |
| C-05 | Closed. An unknown scope rejects the credential. The machine principal has `isAdmin` false and is not passed to `requireFounder` or company entitlement. Resend is `invitations:resend`. Admin issue, rotate, revoke, scope change, endpoint activation, and delivery replay are named, require `requireAdmin`, a reason, and same-transaction audit. A partner key cannot activate an endpoint or expand its own scopes. |
| C-06 | Closed. Resolve once, reject the whole answer set if any answer is unsafe, pin that address, use the approved hostname only for TLS, and do not follow redirects. Secret versions and verified URLs are immutable. Activation is admin. `round.registered` is rejected, not merely unsubscribed. The outbound JSON keys are listed. Delivery is at least once and not ordered. `last_error_code` is an allowlisted code. Replay does not create a second business event or invoice. |
| C-07 | Closed. The predicate is integration, mode, and contact from the key; a non-revoked matching link; `companies.tenant_id` equal to the stored company tenant; live attribution for that contact and company; and a verified spine for the same partner and company. A miss is one 404 body. Unreadable authority is 503. `tenant_boundary_id`, a body partner id, and a null spine are not grants. No substitute organisation is inserted. Activation waits for a real same-id organisation. Sponsorship uses the company predicate. Endpoint and delivery routes also require the same integration. |
| C-08 | Closed. The demo process refuses the production database path and cannot read the live secret namespace. Production rejects `mode=test` even if the row is local. Tax-vault and partner-secret material are not shared. `AIRWALLEX_MODE=test` is stated to be payment routing, not tenancy. BluePrint `co_a2e5ca95c358` is excluded from fixtures, selectors, and profile or link writers. |
| C-09 | Closed. Parser, signature, auth, and store failures are caught before the global handler at `server/index.ts:405-429`, which still logs the error and returns `err.message`. Logs, activity, stored responses, and evidence exclude both secrets, signature headers, the expected MAC, the raw body, founder email, invitation tokens, and claim URLs. Public health does not gain key counts, secret refs, or webhook URLs. |
| C-10 | Closed. Partner OpenAPI is the implemented-wave partner table only. No admin, decline, founder, or browser billing routes. No example secret, bridge fallback, wholesale amount, invitation URL, applicant email, or enabled round event. The server listing is sandbox until the owner approves a live listing. The changelog must not reproduce a signature or SSRF bypass. |
| C-11 | Closed. The money-reader table names the admin P&L and mark-paid path, the partner billing read, the referral-only sums, deployment counts, and legacy rev-share discovery and final write. New obligations are excluded from those old totals, split by direction and currency, and are not sent through the three-value `ComputedVia` union. |
| C-12 | Closed as a conditional contract, not as a commissioned importer. CSV stays out of Waves 1 to 3 under O-API-16 and D-API-15. If later approved, the file must reject partner, tenant, and existing company id columns, use the session partner, persist per-company authority, reject formula-leading values at intake, and not reveal cross-partner email existence. Wave 1 still rejects unsupported commercial fields. |
| C-13 | Closed. Wave 2 records paid start only. Wave 3 owns the override effect and audit. Group B owns Wave 2 endpoint routes and delivery. `founder_invitation_id` has no foreign key to the runtime invitation table. The pin table quotes `030[0-4]_*.sql` and `030[3-4]_*.sql` and requires exact new filenames. Profile writers and selectors refuse BluePrint. |
| C-14 | Closed. The timestamp is an unsigned decimal integer second, the 300-second window is inclusive, and 301 is refused. `signing_secret_ref` and webhook `secret_ref` are unique. Consumers are told delivery is not ordered. |

### Consistency after the revision

- Thirteen new STRICT tables match the five SQL sketches. An isolated in-memory load of those sketches, with synthetic parent ids only, rejected an active integration without DPA fields, an organisation id that differs from the contact id, a duplicate signing-secret ref, and an active webhook without a secret version. It did not use the application database.
- Migration numbers 0305 through 0310 are each named once. Wave 4 reserves none. Assumptions A-API-01 through A-API-32, decisions O-API-01 through O-API-20, deferrals D-API-01 through D-API-15, and intake RI-API-01 through RI-API-05 have no numbering gaps.
- Webhook tables and endpoint routes are in Wave 2, not Wave 1. CSV is absent from the three wave briefs. Wave 2 and Wave 3 do not both own the profile override.
- The quoted current pins that were re-opened still match: version `26.86.0` and previous `26.85.0`; installer literals at `scripts/verify-install.mjs:48,123`; smoke version and ledger 304 at `mspv/tools/smoke_boot.sh:33-34,59`; rehearsal globs at `mspv/tools/upgrade_rehearsal.sh:237-243`. The public-prefix matcher is `startsWith` at `server/lib/applyRouteGuards.ts:136`. `resolveRateLimitClientIp` is at `server/lib/rateLimit.ts:382`. `requireFounder` still lets an admin pass another company's check (`server/lib/authMiddleware.ts:96-101`). The bridge fallback string is still in `server/bridgeStore.ts:308`. The contract forbids copying it.
- No navigation, single-company form, or `/admin/integrations` removal is authorised. No FX conversion, wholesale figure, or credential is introduced. The public founder price is not copied into a plan default.

### Notes, not must-fix

1. Expired-agreement behaviour is not one sentence. The status list says 403 for an expired agreement. The authentication section says permitted minimal reads continue, and already-consented essential delivery continues, subject to O-API-17. "Minimal" and "essential" are not field lists. Until that decision names methods and fields, implement the 403. Do not copy the existing agreement response, which includes a deadline, version, and redirect (`server/lib/requireSignedAgreement.ts:52-61`).
2. `subscription.started_direct` is listed as a permitted event while O-API-04 still asks whether the partner is told. Do not subscribe or emit it until that decision, using the same withhold posture already written for `round.registered`.
3. The SSRF categories are present, but the builder test should name `169.254.169.254`, `169.254.170.2`, IPv4-mapped forms of those addresses, multicast, and `100.64.0.0/10`, so "private" is not left to a narrow helper. Partner registration stores a pending URL and must not open a connection. The sketch allows a pending URL to be rewritten to a metadata address; activation must run the pin checks before any connect.
4. The insert sentence still sets `computed_via='sponsorship_plan'` while also forbidding the three-value resolver union. Store that string only as a label on a row the named readers exclude. Do not pass it through `partnerFeeResolver`.
5. Webhook DDL is in the Wave 2 section, but the only Wave 2 migration name is `0307_partner_api_sponsorship.sql`. Put the delivery tables in that file, or name them, so they are not dropped into Wave 1. The pin table quotes the shape globs. `mspv/tools/upgrade_rehearsal.sh:131` also matches `030[0-4]` in the applied-name expect; that line needs the same exact-name change.
6. The operation column is free text. The unique index allowed a second row when the same idempotency key was paired with a different operation string. The service test must prove the stored operation is the fixed template, not a path that contains an external reference or company id.
7. "Supervised reconciliation" by a later key is undefined. It must not create a second company, and a revoked key must not finish its own in-flight operation. Require an admin reason if a later key is allowed to reconcile.
8. State that the method in the canonical string is uppercase. Include method-case and Authorization key-id versus signed key-id mismatch in the published vectors.

### What this re-check does not claim

No application handler, migration, or network check was run. Build stays blocked on the owner's remaining decisions, the other two re-checks, and the gates already named in the readiness conclusion.
