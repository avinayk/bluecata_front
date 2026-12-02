# Partner Integration API hub, Wave 1: lead integration notes

Release in progress: v26.88.0 (version literals stay 26.87.0 until the release commit). Product baseline `2763bf6a`. Contract `mspv/preflight/api/API_PREFLIGHT_R2_ADDENDUM.md` v2.1 with amendments AM-API-01 to AM-API-09 (section 10.5).

## 1. What was merged, in order

| Merge | Branch head | Content | Own tests |
|---|---|---|---|
| `4e83b4b5` | api/w1a `52127e8c` | Group A: secret envelope, verifier, environment, config keys, four stores, durable operations, batch executor, signature, throttle, principal, transport, route guard, router with `GET /status`, 20 admin routes, reason map | 11 files, 89 tests |
| `d138006f` | api/w1b `a198390f` | Group B: claim invitations, profile pre-population, link, co-founder and consent rows, soft delete and minimisation, intake command, partner routes, invitation sender, expiry job, decline page and routes, redeem consent branch, visibility and its W1 surfaces, company admin routes, authority rule, profile notice route | 17 files, 178 tests |
| `90ad5365` | api/w1c `08dafd94` | Group C: admin pages under `/admin/partner-integrations`, guidance seed 0306 (254 records), admin surfaces of 6.2 (dashboard counts, list badge and filter, deal statistics, export column), OpenAPI document, partner guide, signing vectors, founder profile notice component | 12 files, 224 tests |
| `68fb8478` | api/w1b `e8dd1c38` | Group B follow-up: the profile notice drops a choice once the saved form holds it | +4 tests |

Lead commits: `6c46a0e7` (wiring, mounts, parser exclusion, guard branch, navigation, routes, pins), `7370f941` (verify-install list and ledger sentence), `b2626266` (expiry test reconciled with the admin headline count rule), `2228355b` (wire.ts version resolution under the ESM runner; found by the dev boot smoke), `6f79bdbf` (boot evidence).

## 2. Lead wiring (every call the three reports asked for)

- `server/lib/partnerIntake/wire.ts` (new): `buildIntakeDeps()` joins Group A's `operations`, `emailHmac`, `assertMailModeAcceptable`, `partnerApiConfig`, `readIntegration`, `writeActivity` behind Group B's `IntakeDeps`; `mountPartnerApi(app)` builds the transport, the router, Group B's intake routes (with `kickInvitationSender`), Group C's OpenAPI route (document from both groups' route schema arrays, the reason map, the release version resolved like the health endpoint, the configured authority when the environment has one, and the two extra codes `OPERATION_REFUSED`, `KEY_REVOKED`), then `finishPartnerApiRouter` and `app.use(PARTNER_API_PREFIX, securityHeaders, router)`; `startPartnerIntakeRuntime()` seeds the config keys, registers Group B's runtime and the batch executor, and registers the three jobs with `registerMspvScheduler`; `registerPartnerIntakeBrowserRoutes(app)` mounts the decline routes, the profile notice route and the two admin routers.
- `server/index.ts`: `mountPartnerApi(app)` at module level before `composeWishBodyTransport` and `registerGlobalBodyParsers`; `registerPartnerIntakeBrowserRoutes(app)` right after `registerRoutes`; `startPartnerIntakeRuntime()` in the boot sequence before `startMspvSchedulers`, inside a try so a failure is logged and the partner API answers 503 rather than stopping boot.
- `server/lib/kycUploadTransport.ts`: the two global parsers skip `isPartnerApiPath(req.originalUrl)`.
- `server/lib/applyRouteGuards.ts`: `/api/partner-invitation/decline` added to the exact-path public list (token-bound GET and POST); a defence-in-depth branch answers 404 for any request under the exact partner segment that reaches the browser guard.
- `server/routes.ts`: `registerProfileVisibilityGate(app)` directly ahead of `registerProfileRoutes(app)`.
- Client: `AppShell.tsx` nav entry after Partner Responders (icon Plug, already imported); `App.tsx` admin route and the public decline page route; `adminSections.ts` page meta.

## 3. Pins moved (all enumerated by the groups before the edit)

- `server/__tests__/ux_w5_a_nav_routes.test.ts`: SHIPPED 53 to 54 with the new pair; 67 to 68 (title and two assertions); partners group 7 to 8; partners href list gains `/admin/partner-integrations`.
- `client/src/components/__tests__/ux_w5_a_admin_nav_dom.test.tsx:91`: 67 to 68.
- `server/__tests__/w224_company_export_refusal_http.test.ts`: header constant gains `,"visibility"`; column counts at :123, :390, :431 8 to 9; :579 stays 8.
- `server/__tests__/helpers/mspvReleasePin.ts`: 0305 and 0306 appended (highest 306).
- `scripts/verify-install.mjs`: the two names in the mirror list; the missing-mirror regex `030[0-4]` to `030[0-6]` (the pin test requires the regex to refuse the next number, so Waves 2 and 3 extend it again); the ledger sentence for this release appended.

## 4. Reconciliations between groups (lead decisions)

1. Group B's expiry test expected the admin headline company count to fall by one when an unclaimed company expires. Under Group C's rule from addendum 6.2 the headline count never included a company awaiting first sign-in (it is counted separately as "Awaiting first sign-in"), so the headline does not move and the waiting count falls while the expired count rises. The test now asserts exactly that (`b2626266`).
2. Group C's admin visibility adapter imports Group B's `companyVisibility.ts`; merge order B then C.
3. Group B's founder constants (`shared/partnerIntakeGuidance.ts`) equal Group C's seed items (`npx tsx scripts/guidance/verify_seed.mjs --wave apiW1`: 254 rows, sha256 `6a7a4615...10ccd5e7`, 3,705 earlier rows untouched, second application changes nothing).
4. `api_w1_a_config.test.ts` timed out once (5 s) while a worktree was being created on the same disk; it passed alone immediately after (4 of 4). Recorded as load, not a defect.

## 5. Dev boot smoke (`boot/smoke_dev_boot.sh`, `boot/smoke_dev_boot.log`)

Fresh database, migrate applies 0305 and 0306, the server boots under the ESM runner, `partner api runtime ready (11 config key(s) ensured, jobs: partner_intake_batch, partner_intake_mail, partner_intake_expiry)`. Anonymous probes: `GET /status`, `GET /openapi.json`, `POST /companies` 401 `UNAUTHORIZED` with the one sentence; `GET /status/` and `GET /companies/%2e%2e/status` 404 `NOT_FOUND`; `POST /status` with an Origin header 401 (the key check comes first; the Origin refusal is tested after a valid key in `api_w1_a_transport.test.ts`); admin routes 401; decline lookup with an unknown token 404 `INVITATION_NOT_FOUND`; the notice and profile routes 401; pricing-public still 200; the two client routes serve the app shell. The three error lines in the boot log (`wave58f`, `wave68`, `health.version`) are the base dev-runner behaviour (`__dirname` absent under tsx; present in the production bundle) and appear at base too. The first run of this smoke found that `wire.ts` itself used `__dirname` outside a try, which stopped boot under the runner; fixed in `2228355b`.

## 6. Observations carried to the assumptions list

- Group A: retirement of old operations is computed at read time (410 after 90 days or when the stored answer is gone), there is no retirement job in Wave 1; the agreement trigger in 0305 does not stop an in-place rewrite of `agreement_sha256` by direct SQL, only the store does (nobody runs SQL on live; recorded).
- Group B: a joined co-founder sees the profile notice (any live member of the company); the expiry job does not sweep co-founder invitations that lapse after the owner claims (they expire through the existing team-invite rules); refused founder browser calls write no activity row; the decline page shows the seeded sentence when the token is unknown (no wording can be served without a known token).
- Group C: the dismiss label reuses the approved `membership.notice.dismiss` record; the published signing vectors use the example secret bytes 00 to 1f, which no server accepts; the activity action, reason code and hold reason vocabularies are shown as recorded.

## 7. Release-time items carried from the Wave 1 reviews (lead, at packaging)

- `mspv/packaging/docs/CAPAVATE_LIVE_ENVIRONMENT.md` scheduler section: add `partner_intake_batch` (1 min), `partner_intake_mail` (1 min), `partner_intake_expiry` (60 min) and the Wave 2 jobs; state that `MSPV_SCHEDULERS=off` stops scheduled runs only, not a batch or a letter a request has just started, and that suspending the integration is the way to stop intake (review C question 2).
- `START_HERE.md:111` ("stays on hold") is replaced by the operator steps of addendum section 13, including that `PARTNER_API_KEK_V1` can never be removed or replaced (AM-API-06 pins the founder email HMAC to it; removing it stops every intake with 503 even after V2 exists) (review C question 3).
- Owner-confirmation copy list (added at the fold): review B's B-SF-07 table items 1 to 7, 10 and 11 as seeded; Group B's new sentences (consent.cofounders, profile.notice, profile.notice_choices, claim email paragraph 4, claim.ended, consent.linkage_status, NOTHING_TO_RETRY, REASON_HAS_EMAIL_ADDRESS, fee activation and fee waiver 503 sentences); two wording observations from Group B for the owner: `claim.ended` is also shown to a co-founder and on the decline page, where "submit a new setup for your company" reads oddly to a co-founder; the shared NOT_FOUND sentence says "for this key" and VALIDATION_FAILED says "API guide", which read oddly when an administrator triggers them from the admin pages (same one reason map by AM-API-28; a per-audience sentence would be a later change).
- Behaviour observations for the assumptions list (Group B, AM-API-17): when moderation answers 503 after its first read, a promotion already live stays live; a settled payment stays recorded while fee activation is refused (the 503 sentence says nothing further is charged).
