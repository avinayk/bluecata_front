# Wave 2 integration: lead notes

Wave 1 fold head `ff223cee` (Review D GO). Wave 2 integration head: see `tests/SUMMARY.txt` header and `gates/SUMMARY.txt`. Branch `api/lead`.

## 1. What was merged, in order

| Merge commit | Branch and head | Content |
|---|---|---|
| `57362035` | `api/w2a` 757d0127 (items 1 to 9 and report) | Sponsorship plans, sponsorships, obligations, activation inside the claim transaction, expiry sweep, `GET /plans`, `PATCH /companies/{id}/sponsorship`, `planCode` on create and batch items, admin routes for plans, sponsorships and receivables, the signed-in sponsorship notice read, ten reason codes, three founder constants (a058bee8, taken by the lead at `01eeb1d7` so Group C could build against them). Report `mspv/evidence/api/w2a/REPORT.md`. |
| `805b5190` | `api/w2b` 368ac364 (items 1 to 8 and report) | Webhook endpoint and secret-version store, address validation and request signing, durable event queue with the three onboarding events, delivery worker, partner webhook routes, admin webhook and delivery routes, eight configuration keys, seven reason codes. Report `mspv/evidence/api/w2b/REPORT.md`. Two insert-insert seams resolved by keeping both sides, A then B: `operations.ts` `STORED_RESPONSE_FIELDS` and `reasonMessages.ts`. |
| `1084623f` | `api/w2c` 1892c0f6 (items 1 to 5, pin moves dd758e89, seed 0308) | Redeem page sponsorship agreement, founder surfaces, pricing console Sponsorship plans tab, integration page Sponsorships, Receivables, Webhooks and Deliveries tabs, OpenAPI codes, partner guide and signing vector, migration 0308 (229 records, sha256 f3e02333d226dfd0…, mirror byte-identical). Group C's gate and report commit is merged after this file was first written; see section 8. |

Lead commits after the merges: `8689e584` (wiring, section 2), `cfbab216` (pin moves, section 3), `a50cbca1` (two more pin moves and the real-queue seam test, section 4).

## 2. Wiring (`8689e584`, `server/lib/partnerIntake/wire.ts`, `batchExecutor.ts`)

Per `mspv/preflight/api/W2_INTERFACES.md` section 9 and the "what the lead must call" sections of the three reports (A section 4, B section 14):

- Machine router: `registerPlanRoutes(router, d)` and `registerWebhookRoutes(router)` join after the intake routes and before the OpenAPI route; the OpenAPI document is built from four schema arrays (`collectRouteSchemas(status, intake, plan, webhook)`).
- Browser routes: `registerSponsorshipNoticeRoute(app)`, `registerPlanAdminRoutes(app)`, `registerDeliveryAdminRoutes(app)` join after the Wave 1 admin and notice routes.
- Runtime: `setSponsorshipEventQueue(queueEvent)` is called at start-up before any request is served (Group A's seam now carries Group B's real queue); `partnerSponsorshipExpiryScheduler` (60 min) and `partnerWebhookDeliveryJob()` (1 min) register through `registerMspvScheduler` like the three Wave 1 jobs. The runtime answer lists five jobs.
- `batchExecutor.ts responseFromLink` (Group A open point A): the rebuilt create answer of a batch child now carries `sponsorship`, read through `sponsorshipProjection` and shaped exactly as `intakeCommand.ts createdSponsorship` shapes the first answer (`{ planCode, state: "pending_acceptance" }` or null). AM-API-50 holds for crash recovery and `reconcileHeldOperation`.

## 3. Pin moves (`cfbab216`, `a50cbca1`, and Group C's `dd758e89`)

Every move was enumerated by a group in its report before the lead made it; none weakens an assertion, each records the new count or key with the reason.

| File | Move | Enumerated by |
|---|---|---|
| `server/__tests__/helpers/apiW1BFixture.ts` `STORED_RESPONSE_KEYS` | + 4 keys (A: `sponsorshipId`, `planCode`, `version`, `sponsorship`; `membershipState` is on GET answers only, which are not stored; corrected after review A-SF-05) + 6 keys (B: webhook endpoint fields) | A sec 6, B sec 10 |
| `api_w1_a_operations.test.ts:178` | `STORED_RESPONSE_FIELDS` membership of the ten new keys | A, B |
| `api_w1_b_intake_command.test.ts:61`, `:370` | create and read bodies carry `sponsorship: null` and `membershipState: null` (AM-API-50, always present) | A sec 6 |
| `api_w1_b_intake_routes.test.ts:78` | same two keys on the HTTP body | A sec 6 |
| `api_w1_a_config.test.ts` | `EXPECTED` keys + 8 webhook keys; ensured count 11 to 19 | B sec 10 |
| `api_w1_b_non_reach.test.ts` | + `partner_integration_event` in the tables an unreached path never writes | B sec 10 |
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts` | actions list + 14, PATCH operations, admin refusal codes 20 to 27, both seeds read (`SEEDED` kept to Wave 1 for the Wave 1 assertions, `SEEDED_ALL` for the unseeded and refusal checks) | A sec 6 (open point D), C |
| `wave188_admin_fees_readable_dom.test.tsx:527` | pricing console tabs 23 to 24 (Sponsorship plans) | C |
| `pp2666_w1_admin_fees_navigation_dom.test.tsx` | 24/32/24/23 counts, ORDER gains the tab; `ROUTES` fixture gains `/api/admin/partner-integrations` and `/api/admin/guidance` so the page's Wave 2 reads are answered | C, lead |
| `server/__tests__/helpers/mspvReleasePin.ts`, `scripts/verify-install.mjs` | migration 0308 pinned; regex `030[0-8]`; ledger sentence | lead |
| Group C `dd758e89` | integration tabs 7 to 11, OpenAPI 41 codes with `STATUS_OF`, guide 5 vectors, reasons-and-guidance test reads the union of both seeds | C |

## 4. Real-queue seam test (`server/__tests__/api_w2_lead_event_seam.test.ts`, Group A open point B; strengthened after review A-SF-02)

Group A built the activation against a recording queue; Group B's `queueEvent` was not on A's branch. The lead's test drives the real `queueEvent` through `setSponsorshipEventQueue` on the integrated tree:

1. A claim with a pending sponsorship writes exactly one `partner_integration_event` (`sponsorship.activated`, schema 1) and one `queued` delivery per subscribed endpoint (signing version 1); the envelope never carries the price, currency or the word wholesale; a second queue call with the same source parts returns the same event id (idempotent).
2. A queue that throws inside the claim rolls the claim back: HTTP 500 `REDEEM_PERSIST_FAILED`, no session cookie, and a snapshot of every row the claim touches (real memberships, placeholder, grants, obligations, consent rows, activity rows, events, invitation status, link state, sponsorship status) equal before and after. The same token then completes: the existing platform creates the founder's login before the claim transaction (`teamInviteRedeem.ts registerFounderUser`, the frozen signup helper), so after the fault the account exists with no company and the token answers 401 `SIGN_IN_REQUIRED_TO_ACCEPT` as a new-account attempt (Wave 1 and pre-hub behaviour); signed in, the same token completes and the sponsorship and acceptance events are each written once. Case 1 asserts the exact key sets of the envelope and of `data` (six keys).

Observation recorded while writing test 2: `company_members` keeps the transfer's placeholder founder row (`u_pending_founder_<hash>`, the existing platform's pending identity written by `partnerPortfolioCompanyRoutes.ts` and mirrored by `intakeCommand.ts:83`) after a real claim as well. That is pre-existing platform behaviour, not a Wave 2 change: every reader filters that prefix (`companyOnboardingState.ts:66`, `:124`, `companyNominationSink.ts:34`, `wave214CompanyPublicationNotice.ts`). The test asserts one placeholder row before and after, one real membership after a successful claim, none after a rolled-back one.

## 4a. Lead fold items after the three reviews

- A-SF-01 (AM-API-62): `setSponsorshipEventQueue(queueEvent)` moved from `startPartnerIntakeRuntime` to `mountPartnerApi` (module mount, before any request; no dependency on migrations).
- A-SF-04: comments in `wire.ts` (two), `server/index.ts` and `transport.ts` corrected (five jobs; PATCH is a signed write).
- A-SF-05: the fixture row above corrected.
- A-SF-02: the seam test strengthened as section 4 describes.

## 4b. The three fold branches merged (after the post-build reviews)

- Group B `api/w2b-fix` `8d81ba4a` merged `f9305f29` (AM-API-59, 60, 61, 62 server items; `w2b/FOLD_REPORT.md`).
- Group A `api/w2a-fix` `e2e8d7b2` merged `383e9a86` (AM-API-55 server side, 56, 57 route, 58 notice; `w2a/FOLD_REPORT.md`). A's fold observations became AM-API-64 (A fixed), AM-API-65 and AM-API-66 (lead, `803c4ac0`, `15dc407c`).
- Group C `api/w2c-fix` `ef82cef9` merged `25e8049b` (AM-API-55 page, 57 client, 58 client, 63 copy and tab group, guide line 590, 0308 rebuilt to 232 records, sha `75f125c0…a466`; `w2c/FOLD_REPORT.md`). C's comment-only commit `b50ae5ae` is kept as is.
- Lead pin moves after C (`1860db72`, the one-line changes C simulated in `w2c/fold_gates/pin_moves_simulated_not_applied.diff`, each with a comment naming the amendment): `w6_subscribe_company_notice.test.tsx` generic mock now answers 404 on `/sponsorship-notice` (4/4); `mspv_w1_20_membership_notice_dom.test.tsx` the same (9/9); `pp2666_w1_admin_fees_navigation_dom.test.tsx` expects the Sponsorship plans tab in the Capavate (founders) group (50/50). Reason: under AM-API-57 an empty 200 body is no longer read as absence, so a mock that answered `{}` everywhere now renders the unavailable record instead of checkout.
- Fold re-sweep: `fold/tests/SUMMARY.txt` (the 90 files of section 8.1 plus the 6 test files the fold added or that the lead moved: 96 files), `fold/gates/`, `fold/boot/`; results in section 8.4.
- Re-check review D (`mspv/reviews/api/w2_postbuild/REVIEW_D_recheck.md`, fourth model, at `1860db72`): GO, 0 must-fix, 0 should-fix; 20 rows FIXED, 3 FIXED UNTESTED (A-SF-01, A-SF-04, A-SF-05), 1 RULED NOT CHANGED (A-SF-06). For A-SF-01 the lead added the missing test: `api_w2_lead_event_seam.test.ts` now calls the production `mountPartnerApi` on a bare app after taking the queue away and checks the seam holds a queue again (3/3). A-SF-04 and A-SF-05 are comments and a notes line; no test is the right check, as D says.
- C's coverage note is carried as is: 774 test files reach an edited file by import; C ran 113; the fold re-sweep and the Wave 3 integration sweep are the check for the rest.

## 5. Reconciliations and rulings (lead decisions)

- Group A assumption 19 says a tier change to the plan the sponsorship already has is `PLAN_NOT_ENABLED`. The code (`sponsorshipStore.ts:405-406`) answers `PLAN_NOT_ENABLED` for an unknown or retired code and 400 `VALIDATION_FAILED` with `field: "planCode"` and the sentence `TIER_CHANGE_PLAN_SENTENCE` for the same plan or a network plan. The partner guide (`PARTNER_API_GUIDE.md:604`) documents the code's behaviour. The code and the guide stand; the assumption text is corrected here. Recorded under AM-API-53.
- Group A open point C (guide `:259`, `:434` carried the Wave 1 sentence of `PLAN_NOT_ENABLED`): Group C rewrote both (`:275`, `:455` now read "not one of your active plans").
- Group A open point D (copy test counted 17 admin codes): moved to 27 with the 0308 seed providing every `refusal.<code>` record; `unseeded()` is empty on the union of both seeds.
- Group A open point E: two redeem tests need `SMTP_MODE=dry_run`; they are red at base for the same reason and are not Wave 2 regressions (`tests/SUMMARY.txt` names them if they appear in the pinned set).
- Group A open point F: the 28 assumptions of A's report section 9 are each accepted as built, with the correction to 19 above; they are listed one by one in the addendum as AM-API-53 so the owner can see them individually. Items the owner may want to confirm: 9 (a tier change keeps the link's claim deadline), 21 (`membership.ending` notice at the first value of `membership.notice_days`, sent once), 28 (`membershipState` is null until the founder has agreed to share status).
- Group B assumptions 11 to 27 (B's report section 11) accepted as built; recorded as AM-API-54. Items the owner may want to confirm: 11 (at-least-once, unordered delivery), 21 (an admin may re-activate a disabled endpoint with the version it kept), 23 (the delivery job writes no activity rows; the delivery row is the record).
- Group B note: the `drop:restyle:wave` gate cannot run from a worktree; the lead runs it from the main checkout (section 7).
- Group C labels and copy accepted as proposed in `mspv/evidence/api/w2c/COPY_PROPOSAL.md` with the revoke-body change and the new record `partner_intake.admin.webhooks.register_note` (the admin webhook route exists; no admin page control registers a webhook on a partner's behalf, so the tab explains that the partner registers it through the API; owner confirmation listed).
- `HTTP_3XX` dead letter (B answer G) and `state.action_patch_request` records are recorded under AM-API-48.

## 6. Tests

See `tests/SUMMARY.txt` (one process per file through `slot.sh`): every `api_w1_*` file (53), every `api_w2_*` file, the lead seam test, and the pinned files `wave188_admin_fees_readable_dom`, `pp2666_w1_admin_fees_navigation_dom`, `ux_w5_a_nav_routes`, `ux_w5_a_admin_nav_dom`, `w224_company_export_refusal_http`, `mspv_release_pin`, `slide13b_a0_team_redeem_dom`. Results and any explained reds are in section 8.

## 7. Gates, boot, tsc

See `gates/SUMMARY.txt` and `gates/diff_*.txt` (same rule as Wave 1: same failures as base `2763bf6a`, none new) and `boot/smoke_dev_boot.log` (fresh database; expected: 0305 to 0308 applied, 316 + 229 = 545 partner guidance rows, five scheduler jobs listed, 401 one body on the machine API without a key). Results in section 8.

## 8. Results

### 8.1 Tests (`tests/SUMMARY_first_run.txt`, head `45605ba9` before the one fix below; `tests/files.txt`, `tests/run_tests.sh`)

90 files, one process each: 53 `api_w1_*` (683 tests), 30 `api_w2_*` (441 tests: Group A 8 files, Group B 8, Group C 13, lead seam test 1), 7 pinned files (189 tests). 1,313 tests in total. First run: 89 files green, 1 red: `client/src/components/__tests__/api_w1_c_widgets_dom.test.tsx:104` (1 of 17) asserted the seven Wave 1 tabs where Group C's item 3 appends four. Group C reported the miss itself before the lead's run reached it; the lead moved the one line (`45605ba9`); 17/17 on re-run (`tests/api_w1_c_widgets_dom.test.tsx.rerun.log`). No other red; the two redeem tests that need `SMTP_MODE=dry_run` (Group A open point E) are not in this set and remain red at base as before.

### 8.2 Gates (`gates/SUMMARY.txt` at `45605ba9`, base worktree `2763bf6a`; rule: same failures as base, none new)

- tsc: first run 708 against a base of 705. Three were real: TS2345 at `wire.ts` (the `setSponsorshipEventQueue(queueEvent)` call) and twice in the lead seam test, because Group A's `SponsorshipActivatedData` and `MembershipEventData` were interfaces (no index signature) and Group B's `queueEvent` takes `data: Record<string, unknown>`. Tests pass under vitest because types are stripped; the gate caught it. Fix `98e145eb`: the two shapes become type aliases, nothing else changes. Re-run `gates/tsc_after_fix_98e145eb.log`: 705 = 705; the only "added" lines are the three base `Company.tsx` TS2322 errors moved from line 4 to 5 (as in the Wave 1 fold) and elision noise in two unchanged test files.
- guard floor: WAVE FLOOR OK, 0 gone; the insertion register now lists four lengthened containers (Dashboard `AdminIntakeCounts` from Wave 1; Redeem.tsx twice and Settings.tsx billing `SponsorshipEndDateBlock` from Group C).
- restyle wave: 5 paired disappearances, 0 bare, 0 per-file decreases, 1,065 additions; the same 4 dead controls as base; VERDICT FAIL from the base dead controls only, as every run since Wave 6.
- sacred 48/48 exit 0. Guidance structural fallback and self-test exit 0.
- reachability: counts move (1,055 to 1,102 client files); the same 99 findings; two `<Check>` lines shift by three lines (`diff_reachability.txt`).
- migration chain: files 276 to 280; RESULT FAIL from the two pinned pre-existing items (0000 postcondition, 0040 index warning), identical otherwise.
- internal-language, date-only, destructive-store, raise-literal fences: counts and line numbers move; findings identical (`diff_*.txt`).
- schema-path parity: 0305 and 0307 covered by `server/lib/partnerIntake/schema.ts`; 0206 (comped grant) additionally covered by `planStore.ts` through `applyHarnessMigrations`; "baselined without one" stays 117.
- tenant-scope fence: SELECTs on scoped tables 832 to 842; carrying a tenant predicate 60 to 71; baselined 410 to 409 (the Wave 1 stale entry); NEW VIOLATIONS 311 at base and at the head. The 213 diff lines are the new EXEMPT and BASELINED lines re-numbered, none under `server/lib/partnerIntake/**`.
- prohibition fence, guard snapshot, formula bytes, money exponent, percent denominator, schema-path self-test, tenant self-test, docs verify: identical to base.
- guard test: the same one failure as base (W118-F2-01); 134 passed.

### 8.3 Dev boot smoke (`boot/smoke_dev_boot.log`, head `98e145eb`, port 5683, fresh database, `MSPV_SCHEDULERS=off`)

Migrate exit 0 with 0305 to 0308 applied (`boot/migrations_applied_0305_0308.txt`). healthz ok, buildSha 98e145eb. Machine API without a key: 401 one body on status, openapi, companies POST, plans GET, sponsorship PATCH, webhook-endpoints GET and POST, Origin header ignored; 404 one body on trailing slash and dot segment. Admin routes for integrations, plans, sponsorships, receivables, webhooks, deliveries: 401 `UNAUTHORIZED` without a session; the sponsorship notice and profile notice: 401 "Sign in to continue."; the decline route 404 `INVITATION_NOT_FOUND` for an unknown token; public pricing 200; the two SPA pages 200. 19 `partner_api.*` configuration keys ensured (11 Wave 1 + 8 webhook); 15 hub tables; 545 `partner_intake.*` guidance rows (316 + 229); runtime line lists the five jobs. Non-info boot lines (`boot/boot_non_info_lines.log`) are the same tsx-runner artefacts as the Wave 1 fold (two `__dirname` heal lines, the version line) and the usual warnings of a bare environment; none from the hub.

### 8.4 Fold re-sweep (`fold/tests/SUMMARY.txt`, 96 files, 1,393 tests, all green), stated with its limit

The re-sweep ran one file per process from 08:46 to 10:46 UTC on 15 November in the lead's working tree. The first 53 files (`fold/tests/files_run_at_wave2_fold_head.txt`) ran at the Wave 2 fold head (`1860db72`, then `370ffdfd`, which adds one test). The lead then began the Wave 3 integration in the same tree while the sweep continued, so the last 43 files (`fold/tests/files_run_during_wave3_merges.txt`, every `api_w1_b_*`, `api_w1_c_admin_surfaces`, `api_w1_c_openapi`, `api_w1_c_partner_guide`, every `api_w2_a_*` and `api_w2_b_*`, four `api_w2_c_*`, the seam test, `mspv_release_pin`, `ux_w5_a_nav_routes`, `w224`) ran against a tree that already carried Wave 3 Groups A and B and the lead's Wave 3 wiring and pin moves (`750d9a9a` to `daf14acf`). Every file passed, which is a result for the tree it ran against, not a clean Wave 2 result for those 43 files. The gate run and boot smoke chained after this sweep also ran at `daf14acf` and are not recorded as Wave 2 evidence. The Wave 3 integration sweep (`mspv/evidence/api/lead/w3/`) runs all 96 of these files again at one fixed head and is the authoritative run for both waves; the Wave 2 code itself has not changed since `370ffdfd`.
