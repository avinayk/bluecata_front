# Partner Integration API hub, Wave 2, Group C: report

Branch `api/w2c`, base `a574f5b9` (api/lead, the Wave 1 fold head with AM-API-47). Code head `1892c0f6`, which the lead merged into api/lead as `1084623f`. The commit that adds this report and the gate logs follows it and is named in the message to the lead; it changes no product file.

Commits, oldest first: `01eeb1d7` (Group A's constants taken from api/w2a a058bee8), `4b1642c1` (item 3, admin tabs, the seed configuration and the seed inputs), `baddae19` (item 1, the redeem page), `a03d1dad` (item 2, founder surfaces), `5d33a1fe` (item 5, OpenAPI, guide, webhook vector), `dd758e89` (PIN MOVES for the lead to review), `1892c0f6` (item 4, migration 0308).

54 files changed against the base, not counting evidence: 34 added, 20 modified. Nothing deleted, nothing renamed.

One correction to a commit message that can no longer be changed: the message of `a03d1dad` names the founder read as `GET /api/founder/companies/:companyId/sponsorship-notice`. The code calls, and always called, `GET /api/companies/:id/sponsorship-notice`, which is Group A's route (`server/lib/partnerIntake/sponsorshipNoticeRoutes.ts:33`). The message is wrong; the code is right.

## 1. What was built, file by file

### Item 1: the redeem page asks for agreement to a membership the partner includes

| File | What it is |
|---|---|
| `client/src/components/partnerIntake/IntakeRedeemBlocks.tsx` (118 lines added, none changed) | `IntakeSponsorshipView` (the `sponsorship` member of the preview), `intakeSponsorshipOf`, `intakeSponsorshipWording` (the served title, body and version, with the seeded wording of Group A's constant as the fallback), `intakeSponsorshipShownAs` (the text identity a tick is made under: term, end instant, wording version), `intakeSponsorshipConsentFields` (what the claim carries), and the component `IntakeSponsorshipConsentBlock`. `IntakeConsentBody` gains three optional members: `sponsorship`, `sponsorshipShownVersion`, `sponsorshipShownEndsAt`. |
| `client/src/pages/auth/Redeem.tsx` | The block is inserted in both forms (owner claim and team acceptance), above the terms checkbox. One state value holds the text the box was ticked under. Both submit handlers stop when a sponsorship is on screen and its box is not ticked. Every change is listed in section 6. |
| `client/src/pages/auth/__tests__/api_w2_c_redeem_sponsorship_dom.test.tsx` | 15 tests. |

Behaviour. The block renders only when the preview carries `intake.sponsorship` (a funded plan that waits for the founder). A network plan and no plan carry none, and the page shows and sends exactly what it did in Wave 1. The sentence fills the slots `partner`, `months` and `endDate` from the response; the end date printed is the one computed from the instant the server sent (`endsAtIfAcceptedToday`), never from the browser clock. No amount is shown. The claim carries `intakeConsent.sponsorship: true`, `sponsorshipShownVersion` (null when the seeded wording was on screen) and `sponsorshipShownEndsAt` (the instant exactly as received). On `400 CONSENT_REQUIRED` the page reads the preview again, prints the new end date, unticks both boxes and shows the required sentence, as the Wave 1 block does for a stale version. A tick counts only for the text it was made under: when the preview is read again and the end date or the wording version changed, the box reads unticked.

Test ids: `intake-sponsorship-title`, `intake-sponsorship-label`, `checkbox-intake-sponsorship`, `intake-sponsorship-text`, `intake-sponsorship-required`.

### Item 2: founder surfaces

| File | What it is |
|---|---|
| `client/src/components/founder/PartnerSponsorshipNotice.tsx` (new, 148 lines) | `useSponsorshipNotice(companyId)` (the one read of `GET /api/companies/:id/sponsorship-notice`, with a `loading` flag), `sponsorshipNoticeFacts`, `sponsorshipRunning` (state `active` and the end instant still ahead), `sponsorshipWorded`, `SponsorshipEndDateBlock` (Settings and Subscribe) and `SponsorshipEndDateSentence` (the banner). Wording: the guidance record `partner_intake.sponsorship.end_date`, with Group A's constant as the fallback. |
| `client/src/components/founder/SponsorshipHeldNotice.tsx` (new, 63 lines) | The dashboard notice while the read answers `held`, in the pattern of the Wave 1 profile notice: guidance record `partner_intake.sponsorship.held`, hidden until the next day when dismissed, kept in this browser per company. The reason for the hold is not shown to the founder. |
| `client/src/pages/founder/Settings.tsx` | One inserted element in the billing tab, after the tab introduction: `<SponsorshipEndDateBlock companyId={companyId} surface="settings" />` (line 1075). |
| `client/src/pages/founder/Subscribe.tsx` | One inserted hook call and one inserted conditional branch around the checkout action (lines 266 and 810). While a sponsorship is running the action is not in the DOM and the block is shown in its place (AM-API-49). |
| `client/src/components/founder/MembershipNoticeBanner.tsx` | The end-date sentence is inserted under the notice body; the renew link is not in the DOM while a sponsorship is running (AM-API-49); the dismissal pattern is unchanged. |
| `client/src/pages/founder/Dashboard.tsx` | One inserted element, first child of the page body: `<SponsorshipHeldNotice companyId={companyId} />` (line 643). |
| `client/src/pages/founder/__tests__/api_w2_c_founder_harness.tsx`, `api_w2_c_sponsorship_notice_dom.test.tsx` (23), `api_w2_c_subscribe_sponsorship_dom.test.tsx` (7), `api_w2_c_settings_dashboard_sponsorship_dom.test.tsx` (7) | The production pages and components mounted, with fetch faked at the HTTP boundary only. |

Zero render. Nothing is rendered, not even a wrapper, for a company without a sponsorship (404), while the read is under way, when the read fails, or when the answer is not `ok: true` with a partner name and a state. From the end instant on, every page is the ordinary page again, whether or not the hourly job has written `ended` yet. `client/src/pages/founder/Billing.tsx` (sacred) is not touched.

### Item 3: admin

| File | What it is |
|---|---|
| `client/src/pages/admin/AdminFeesConsolidated.tsx` | The 24th tab, key `sponsorship-plans`, label "Sponsorship plans", last member of the Consortium partners group after `partner-pl`. Three inserts and one lengthened list (section 6). |
| `client/src/pages/admin/partnerIntegrations/sponsorship/SponsorshipPlansTab.tsx` (new, 478 lines) | Pick an integration; every plan version with status, shape, term, price in its own currency, consent version, time in force and the sponsorship counts the route sends; a draft form with the price rule explained before anything can be activated (positive amount with a currency; zero with a reason; network with neither); activate and retire with reasons; a new version from an existing one (`supersedesId`); the version history. When no approved record of `partner_intake.consent.sponsorship` exists, the tab says so and links to Guidance. |
| `.../sponsorship/SponsorshipsTab.tsx` (new, 153 lines) | By state; why a held one waits, in plain English through a guidance record per reason; revoke with a reason while it is waiting or held. |
| `.../sponsorship/ReceivablesTab.tsx` (new, 243 lines) | One block per currency, each with the server's own counts and totals. No figure on the tab is a sum of two currencies and the component adds nothing together. Mark invoiced and mark paid with a reference, write off with a reason, CSV download. |
| `.../delivery/WebhooksTab.tsx` (new, 158 lines) | Pending, active and disabled destinations with subscribed events, signing versions and delivery counts; activate and disable with reasons; a refused address is explained by the server's own sentence. No secret is on the page: no route sends one. |
| `.../delivery/DeliveriesTab.tsx` (new, 155 lines) | By state and destination; attempts, next retry, what the partner's server answered, the failure in plain English through a guidance record per code; send again with a reason. |
| `client/src/components/admin/partnerIntegrations/sponsorshipDelivery/api.ts` (new, 151 lines) | The admin JSON shapes of W2_INTERFACES section 4, the stored words the lists are filtered by, `moneyText` (one amount in its own currency through the exponent-aware formatter), `storedOption`, `refusalField`. |
| `client/src/components/admin/partnerIntegrations/api.ts` | `INTEGRATION_TABS` lengthened from seven to eleven (the four new tabs after the seven, same order). |
| `client/src/pages/admin/partnerIntegrations/IntegrationDetail.tsx` | Four imports, four entries in `TAB_COPY`, four inserted panel lines. |
| `client/src/components/admin/partnerIntegrations/copy.ts` | The one copy reader also reads the Wave 2 records, in parts of at most 200 keys; the fallback lookup also consults the Wave 2 generated file. |
| `client/src/components/admin/partnerIntegrations/widgets.tsx` | `ChipKind` gains `plan`, `sponsorship`, `obligation`, `webhook`, `delivery`; `paid` and `delivered` join the positive chip words, `retired`, `written_off` and `dead_letter` the negative ones. |
| `client/src/pages/admin/__tests__/api_w2_c_harness.tsx`, `api_w2_c_sponsorship_plans_dom.test.tsx` (23), `api_w2_c_sponsorship_tabs_dom.test.tsx` (23), `api_w2_c_delivery_tabs_dom.test.tsx` (20) | The production pages mounted, fetch faked at the HTTP boundary only. |

Lists over the cap. Each list shows its empty state only when `items.length === 0 && total === 0`, and a sentence that the list is incomplete when `items.length < total` (records `plans.partial`, `sponsorships.partial`, `webhooks.partial`, `deliveries.partial`), as in Wave 1. Every count on these tabs is a figure a route sent.

Every interactive element and every text a test reads carries a `data-testid` starting `api-admin-`.

### Item 4: guidance seed 0308

| File | What it is |
|---|---|
| `scripts/guidance/build_seed.mjs` | The `apiW2` configuration (migration 0308, actor `migration:0308`, release `v26.88.0`, prior waves `wave1` to `wave5` and `apiW1`, item files `API2-nn.json`, a fallback file of its own so the Wave 1 file stays the build output of 0306). The unknown-wave sentence names `apiW2`. |
| `scripts/guidance/seed_inputs/api_w2/items/API2-01.json` to `API2-05.json`, `README.md` | The inputs: 3, 62, 44, 41 and 79 records. |
| `migrations/0308_mspv_api_w2_guidance_seed.sql` and `server/db/migrations/0308_mspv_api_w2_guidance_seed.sql` | The seed and its mirror, one file byte for byte, sha256 `f3e02333d226dfd0184c1584dcbb8fb1118bf06ea9f1984062deb108b5c2f9d6`. Built once, from the final heads of Group A (`a7a4e19d`) and Group B (`368ac364`). |
| `scripts/guidance/manifest_api_w2.json` | Seed file name, sha256, release, actor, rows by item and by audience (226 admin, 3 founder). |
| `client/src/lib/guidanceWizardKeys.apiW2.generated.ts`, `client/src/components/admin/partnerIntegrations/adminCopy.apiW2.generated.ts` | Build outputs: the key index and the seeded admin wording the pages fall back to. |
| `shared/partnerIntakeGuidance.ts` | Not mine: Group A's file as committed at api/w2a a058bee8 (the three sponsorship records and their slot helpers), taken unchanged in `01eeb1d7` so the founder surfaces and the seed read the same constants. |
| `server/__tests__/api_w2_c_seed_verify.test.ts` (4), `client/src/components/__tests__/api_w2_c_stored_words_static.test.ts` (10, and 5 more once the plan and webhook code is on disk), `client/src/components/__tests__/api_w2_c_copy_static.test.ts` (24) | The seed verifier as a test and what the seed holds; every stored word a page shows by name has a record; every record is named by a page and follows the copy standard. |

229 records: 3 founder drafts, 216 approved admin operational records, 10 approved admin refusals. By key family:

| Family | Records |
|---|---|
| `partner_intake.consent.sponsorship`, `partner_intake.sponsorship.end_date`, `partner_intake.sponsorship.held` (founder, drafts, Group A's wording verbatim) | 3 |
| `partner_intake.admin.plans.*` | 62 |
| `partner_intake.admin.sponsorships.*` | 18 |
| `partner_intake.admin.receivables.*` | 26 |
| `partner_intake.admin.webhooks.*` | 21 |
| `partner_intake.admin.deliveries.*` | 20 |
| `partner_intake.admin.state.*` (plan, invoicing, sponsorship, amount owed, destination and delivery states; the six events; five hold reasons; three revoke reasons Capavate writes itself; twelve delivery failures; nineteen Activity actions, the PATCH request included; three signed operations) | 69 |
| `partner_intake.admin.refusal.*` | 10 |

Every key with its title and body is in `mspv/evidence/api/w2c/COPY_PROPOSAL.md`, which the lead accepted record by record (section 7).

The verifier `npx tsx scripts/guidance/verify_seed.mjs --wave apiW2` passes all five checks: inputs, build, copies, applied (the 4021 rows of the earlier seeds are untouched) and preserved. Log: `gates/guidance_verify_seed_apiW2.log`.

### Item 5: OpenAPI, guide, signing vector

| File | What it is |
|---|---|
| `server/lib/partnerIntake/openapi.ts` | Six codes appended once to `PARTNER_API_REASON_CODES` after `KEY_REVOKED`, 41 in all: `SPONSORSHIP_NOT_PENDING`, `VERSION_CONFLICT`, `WEBHOOK_URL_INVALID`, `WEBHOOK_EVENT_UNKNOWN`, `WEBHOOK_LIMIT`, `WEBHOOK_DISABLED`. Their status and sentence come from the one reason map; a code the map does not carry stops the build. `SIGNING_DESCRIPTION` gains the PATCH paragraph (AM-API-47). The first paragraph of the document is built by `documentSummary(routes)`: the Wave 1 sentence always, one more for the plan routes and one for the webhook endpoint routes, each only when the document lists such a route. |
| `mspv/tools/api/signing_vectors.mjs` | A fifth entry, "Webhook vector": one delivered event signed with the destination's own secret. Timestamp `1794657605000`, body sha256 `37329531b44500a48c4adda94e8b123ddd1ee2f18f5f1054813556a117dac40a`, signature `370cdffba1e2a17213d563c4b2a608e793a53dd676fabe592201394b66a5b585`. The four request vectors print byte for byte as before. |
| `mspv/packaging/docs/PARTNER_API_GUIDE.md` | Section 14 "Plans and included memberships" (plans, `planCode`, the sponsorship states, the PATCH rules) and section 15 "Webhooks" (registering with a secret the partner makes, activation by Capavate, the envelope, the signature check with a reference snippet and the published vector, answering, retries, the undelivered store, replay, at-least-once delivery and deduplication by `eventId`). 23 edits to sections 1 to 13, each with old and new text in `mspv/evidence/api/w2c/guide_changes.json`. No existing section number changes. |
| `server/__tests__/api_w2_c_openapi.test.ts` (17), `api_w2_c_partner_guide.test.ts` (22), `api_w2_c_openapi_wired.test.ts` (4, and 9 more once the plan and webhook modules are on disk) | The document builder with the new codes and routes; the guide against the document and the vectors; the document built from the real route arrays. |

The builder does not carry a second list of routes: it reads the route arrays the lead passes and the one reason map. The plan and webhook route arrays are collected in `wire.ts` by the lead; nothing is mounted here.

### Item 6: tests

Listed with each item above; results in section 5.

## 2. Routes, tables, scopes, events and guidance keys

Group C added no route, no table, no column, no scope and no event. Migration 0308 inserts guidance records only.

Routes the new pages call, all built by Groups A and B (W2_INTERFACES sections 4 and 6):

| Surface | Routes |
|---|---|
| Founder: Settings, Subscribe, banner, dashboard | `GET /api/companies/:id/sponsorship-notice` |
| Redeem | no new route; the existing preview and claim carry the new members |
| Sponsorship plans tab | `GET /api/admin/partner-integrations`; `GET /api/admin/guidance?key=partner_intake.consent.sponsorship&status=approved&audience=founder`; `GET` and `POST /api/admin/partner-integrations/:id/plans`; `POST .../plans/:id/activate`; `POST .../plans/:id/retire` |
| Sponsorships tab | `GET .../sponsorships` with an optional `state`; `POST .../sponsorships/:id/revoke` |
| Receivables tab | `GET .../receivables`; `POST .../receivables/:id/invoiced`, `/paid`, `/write-off`; `GET .../receivables.csv` |
| Webhooks tab | `GET .../webhooks`; `POST .../webhooks/:id/activate`, `/disable` |
| Deliveries tab | `GET .../deliveries` with optional `state` and `endpointId`; `GET .../webhooks` (the names in the destination filter); `POST .../deliveries/:id/replay` |

One route has no page control, by the lead's decision: the admin `POST .../webhooks` (an admin registering a destination for a partner). A partner registers its own destinations and secrets through the API; the Webhooks tab says so in the record `partner_intake.admin.webhooks.register_note`, and Capavate staff never type a partner's secret into a page.

Guidance keys: the 229 of section 1, item 4.

## 3. Lead wiring calls

Group C mounts nothing. The pages are reached through what Wave 1 already mounted (the integration page and the pricing console), so no change to `App.tsx` or `AppShell.tsx` is needed; reachability is unchanged at 99 findings.

1. `registerSponsorshipNoticeRoute(app)` after the session middleware (Group A's route; the four founder surfaces read it). Done by the lead in `8689e584`.
2. `collectRouteSchemas(statusRouteSchemas, intakeRouteSchemas, planRouteSchemas, webhookRouteSchemas)` before the OpenAPI route, so the document lists the plan and webhook routes. Done by the lead in `8689e584`, in exactly this form.

## 4. Pins

Moved by me, in the separate commit `dd758e89` "PIN MOVES (lead to review)", all in my own Wave 1 tests, approved by the lead:

| File and line | Old | New |
|---|---|---|
| `client/src/pages/admin/__tests__/api_w1_c_integration_tabs_dom.test.tsx:67,71` | "shows seven tabs", the list of seven | "shows eleven tabs", the seven followed by Sponsorships, Receivables, Webhooks, Deliveries |
| `client/src/pages/admin/__tests__/api_w1_c_reasons_and_guidance_dom.test.tsx:179` | the keys asked equal the keys of the Wave 1 seed | the keys asked equal the keys of both seeds |
| `server/__tests__/api_w1_c_openapi.test.ts:37,149,151` | 35 codes; the last two are `OPERATION_REFUSED`, `KEY_REVOKED` | six statuses added to the expected map; 41 codes; `slice(33, 35)` is `OPERATION_REFUSED`, `KEY_REVOKED` |
| `server/__tests__/api_w1_c_partner_guide.test.ts:23,80` | 4 vectors; 35 rows | 5 vectors; 41 rows |

Not moved by me; enumerated for the lead (I edited none of these files):

| Pin | Move |
|---|---|
| `server/__tests__/helpers/mspvReleasePin.ts` | add `0308_mspv_api_w2_guidance_seed.sql`; highest 307 to 308. Unmoved, `server/__tests__/mspv_release_pin.test.ts:51` reads 308 against 307, and five older tests that read the same helper are red on this branch: `rl2781_release_pin.test.ts:46`, `rl2780_release_pin.test.ts:38`, `rl2779_release_pin.test.ts:20`, `spvw2778_release_pin.test.ts:27`, `ip2772_migration_0247_parity.test.ts:39`. I had named only the first test when I enumerated this pin; the other five came out of the final sweep. The one helper move turns all six, and all six are green on api/lead (section 5). |
| `scripts/verify-install.mjs` | the migration list plus 0308 and the missing-file expression. |
| Migration chain gate | highest pin to 0308. The gate prints the same two pinned failures as at base (section 5). |
| `client/src/components/__tests__/wave188_admin_fees_readable_dom.test.tsx:527` | 23 to 24. |
| `client/src/pages/admin/__tests__/pp2666_w1_admin_fees_navigation_dom.test.tsx` | `:293` and `:366` 23 to 24; the order list plus `["sponsorship-plans", "Sponsorship plans"]` after `partner-pl`; `:314` 31 to 32; `:376` 22 to 23; and two entries in the ROUTES fixture, because the new tab reads two addresses the fixture did not answer: `"/api/admin/partner-integrations": { items: [], total: 0 }` and `"/api/admin/guidance": { ok: true, approvers: [], records: [] }`. |
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts` | the seed lists and the count at `:274-275` (the lead's to move; the file is green unmoved on this branch, 20 of 20). |
| `client/src/components/__tests__/api_w1_c_widgets_dom.test.tsx:104` | the list of seven tab names to the eleven. I missed this one in `dd758e89` and found it in the final sweep; the lead confirmed it and moved the line on api/lead. Not edited on this branch, where it stays red (1 failed, 16 passed). |

The lead's commits on api/lead carry these moves: `cfbab216` (pricing console counts and order list, release pin, verify-install, copy static), `a50cbca1` (the two ROUTES fixture entries, copy static) and `45605ba9` (the widgets line).

## 5. Tests and gates

Every vitest and tsc run went through the slot wrapper, one file per process. All logs are under `mspv/evidence/api/w2c/gates/`. All results are at code head `1892c0f6` unless a row says otherwise.

### Group C tests (`group_c_tests_final.log`)

| File | Result |
|---|---|
| `client/src/pages/auth/__tests__/api_w2_c_redeem_sponsorship_dom.test.tsx` | 15 pass |
| `client/src/pages/founder/__tests__/api_w2_c_sponsorship_notice_dom.test.tsx` | 23 pass |
| `client/src/pages/founder/__tests__/api_w2_c_subscribe_sponsorship_dom.test.tsx` | 7 pass |
| `client/src/pages/founder/__tests__/api_w2_c_settings_dashboard_sponsorship_dom.test.tsx` | 7 pass |
| `client/src/pages/admin/__tests__/api_w2_c_sponsorship_plans_dom.test.tsx` | 23 pass |
| `client/src/pages/admin/__tests__/api_w2_c_sponsorship_tabs_dom.test.tsx` | 23 pass |
| `client/src/pages/admin/__tests__/api_w2_c_delivery_tabs_dom.test.tsx` | 20 pass |
| `client/src/components/__tests__/api_w2_c_copy_static.test.ts` | 24 pass |
| `client/src/components/__tests__/api_w2_c_stored_words_static.test.ts` | 10 pass, 5 not run on this branch (they read Group A's and Group B's code) |
| `server/__tests__/api_w2_c_openapi.test.ts` | 17 pass |
| `server/__tests__/api_w2_c_openapi_wired.test.ts` | 4 pass, 9 not run on this branch (they import the plan and webhook modules) |
| `server/__tests__/api_w2_c_partner_guide.test.ts` | 22 pass |
| `server/__tests__/api_w2_c_seed_verify.test.ts` | 4 pass |
| `client/src/pages/admin/__tests__/api_w1_c_integration_tabs_dom.test.tsx` (pin moved) | 31 pass |
| `client/src/pages/admin/__tests__/api_w1_c_reasons_and_guidance_dom.test.tsx` (pin moved) | 24 pass |
| `server/__tests__/api_w1_c_openapi.test.ts` (pin moved) | 46 pass |
| `server/__tests__/api_w1_c_partner_guide.test.ts` (pin moved) | 6 pass |

### The same tests on the integrated head (`merged_lead_head_tests.log`)

Run unedited in a temporary checkout of api/lead `45605ba9` (Groups A, B and C merged, the lead's wiring and pin moves), one file per process. The checkout was removed after the run. All thirteen files are green:

| File | Result on api/lead `45605ba9` |
|---|---|
| `server/__tests__/api_w2_c_openapi_wired.test.ts` | 13 pass (4 pass and 9 not run on this branch) |
| `client/src/components/__tests__/api_w2_c_stored_words_static.test.ts` | 15 pass (10 pass and 5 not run on this branch) |
| `client/src/components/__tests__/api_w2_c_copy_static.test.ts` | 24 pass |
| `server/__tests__/api_w2_c_openapi.test.ts` | 17 pass |
| `server/__tests__/api_w2_c_partner_guide.test.ts` | 22 pass |
| `server/__tests__/api_w2_c_seed_verify.test.ts` | 4 pass |
| `server/__tests__/api_w1_b_fold_reasons.test.ts` | 12 pass (1 fail on this branch) |
| `server/__tests__/api_w1_a_transport_mount.test.ts` | 7 pass (2 fail and 5 not run on this branch) |
| `client/src/components/__tests__/api_w1_c_widgets_dom.test.tsx` | 17 pass (1 fail on this branch, the line the lead moved) |
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts` | 20 pass |
| `client/src/components/__tests__/wave188_admin_fees_readable_dom.test.tsx` | 27 pass (1 fail on this branch) |
| `client/src/pages/admin/__tests__/pp2666_w1_admin_fees_navigation_dom.test.tsx` | 50 pass (26 fail on this branch) |
| `server/__tests__/mspv_release_pin.test.ts` | 4 pass (1 fail on this branch) |

Five more files are red on this branch only, all for one reason: migration 0308 is above the highest migration in the release pin helper, which is the lead's to move. They were run the same way on api/lead `e42722b5` (`merged_lead_head_release_pin_family.log`) and all five are green:

| File | Result on api/lead `e42722b5` | On this branch |
|---|---|---|
| `server/__tests__/rl2781_release_pin.test.ts` | 6 pass | 1 fail, `:46` |
| `server/__tests__/rl2780_release_pin.test.ts` | 3 pass | 1 fail, `:38` |
| `server/__tests__/rl2779_release_pin.test.ts` | 3 pass | 1 fail, `:20` |
| `server/__tests__/spvw2778_release_pin.test.ts` | 3 pass | 1 fail, `:27` |
| `server/__tests__/ip2772_migration_0247_parity.test.ts` | 5 pass | 1 fail, `:39` |

See the sweep below.

### Pin tests of addendum section 8, unedited

| File | Result on this branch | With the lead's moves |
|---|---|---|
| `client/src/components/__tests__/wave188_admin_fees_readable_dom.test.tsx` | 1 fail of 27: `:527` (24 against 23) | 27 pass (simulated, `pin_tests_with_lead_moves_simulated.log`) |
| `client/src/pages/admin/__tests__/pp2666_w1_admin_fees_navigation_dom.test.tsx` | 26 fail of 49: `:293` (24 against 23); `:313` the order list; `:366` in each of the 23 per-tab cases (24 against 23); the keyboard traversal at `:271`, which is derived from the order list | 48 of 50 with the five count and list moves; 50 of 50 with the two ROUTES fixture entries as well (the two that stay red without them are the "sponsorship-plans" case at `:384` and the all-tabs case at `:396`, both at the clean-network check `:265`). Simulated in a scratch copy; the diff is `pin_moves_for_lead_simulated.diff`. |
| `server/__tests__/mspv_release_pin.test.ts` | 1 fail of 4: `:51` (308 against 307) | the lead's release pin |
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts` | 20 pass | |
| `client/src/components/__tests__/ux_w5_a_admin_nav_dom.test.tsx` | 25 pass (`pin_tests_section8_other.log`) | |
| `server/__tests__/ux_w5_a_nav_routes.test.ts` | 25 pass | |
| `server/__tests__/w224_company_export_refusal_http.test.ts` | 30 pass | |

### Existing tests that name a file this branch changed, unedited

First, the Wave 1 hub tests and the seed tool tests (`existing_tests_final.log`, 14 files):

| File | Result |
|---|---|
| `client/src/components/__tests__/api_w1_c_widgets_dom.test.tsx` | 1 fail of 17, `:104`. Mine: the list of seven tab names; see section 4. The lead moved the line on api/lead. |
| `client/src/components/founder/__tests__/api_w1_c_profile_notice_dom.test.tsx` | 49 pass |
| `client/src/pages/admin/__tests__/api_w1_c_existing_pages_dom.test.tsx` | 13 pass |
| `client/src/pages/admin/__tests__/api_w1_c_keys_secret_panel_dom.test.tsx` | 10 pass |
| `client/src/pages/admin/__tests__/api_w1_c_partner_pages_dom.test.tsx` | 26 pass |
| `client/src/pages/auth/__tests__/api_w1_b_decline_page_dom.test.tsx` | 18 pass |
| `client/src/pages/auth/__tests__/api_w1_b_redeem_intake_dom.test.tsx` | 18 pass |
| `client/src/pages/auth/__tests__/api_w1_c_redeem_labels_dom.test.tsx` | 28 pass |
| `client/src/pages/founder/__tests__/api_w1_c_company_profile_notice_dom.test.tsx` | 8 pass |
| `server/__tests__/api_w1_c_admin_surfaces.test.ts` | 22 pass |
| `server/__tests__/mspv_w0_08_guidance_seed.test.ts` | 4 pass |
| `server/__tests__/mspv_w1_g5_guidance_seed_tool.test.ts` | 1 fail of 9, `:70`. Red at the base and not mine: it expects `wave5` to be an unknown wave, and `wave5` has been a known wave since the 0304 seed (`build_seed.mjs:479`). Base evidence: `mspv/evidence/api/w1c/gates/existing_guidance_and_pin_tests_final.log:257,266`. |
| `server/__tests__/api_w1_b_fold_reasons.test.ts` | 1 fail of 12, `:262`, `openapi_reason_message_missing: SPONSORSHIP_NOT_PENDING`. Red on this branch only: the reason map gains the six codes from Groups A and B. See the run on the integrated head above. |
| `server/__tests__/api_w1_a_transport_mount.test.ts` | 2 fail, 5 not run of 7, at `:40` (the boot), same message and same cause. See the run on the integrated head above. |

Second, every other existing test file that names a file this branch changed. I searched the test files under `client/src`, `server`, `shared`, `scripts`, `packages` and `mspv` for the name of each of the 16 existing product files this branch changed. 148 test files name at least one, and every one of them is in a log of this folder. They were run in two batches, each file unedited and in its own process: `existing_tests_sweep_final.log` (56 files) and `existing_tests_sweep_rest_head_vs_base_a574f5b9.log` (43 files). The others are the tests in the tables above and the founder page sweep below. A third batch covers the one thing this branch adds to a folder that existing tests read as a whole, the migration folders: the 50 existing test files that read the migration folders or the release pin helper and were in no other log (`existing_tests_migration_folder_head_vs_base_a574f5b9.log`).

Every file that did not exit 0 was run a second time at this head and in a temporary checkout of this branch's base `a574f5b9`, and the full failure text of every failing test was compared, with the checkout path normalised (`existing_tests_sweep_red_files_head_vs_base_a574f5b9.log` for the first batch; the logs of the second and third batch carry the comparison themselves). The checkouts were removed after the runs.

Result: five red lines are caused by this branch, all by migration 0308 standing above the highest migration in the release pin helper, a pin the lead has already moved: `rl2781_release_pin.test.ts:46`, `rl2780_release_pin.test.ts:38`, `rl2779_release_pin.test.ts:20`, `spvw2778_release_pin.test.ts:27` and `ip2772_migration_0247_parity.test.ts:39`. All five files are green on api/lead. Every other red line fails at the base too, with the same failure text or, in six old pins on the highest migration, with a text that differs only in the migration number or count it prints.

First batch, 56 files: 44 green, 12 did not exit 0.

| File | Failing at head | Lines | At base `a574f5b9` |
|---|---|---|---|
| `client/src/lib/__tests__/wave55_r6_honest_refusal_sites.test.ts` | 2 of 24 | `:214`, `:279` (two expressions expected in `founder/CapTable.tsx`) | the same 2, same text |
| `client/src/pages/admin/__tests__/w117_no_deployment_names_and_dead_promises.test.ts` | 14 of 34 | `:103` once (`AdminPlatformFees.tsx` shows a table name); `:108` thirteen times (the before copies under `w117_scratch/admin_before/` are not in the repository) | the same 14, same text |
| `client/src/pages/admin/__tests__/w83_admin_fees_not_a_database_console.test.ts` | 1 of 8 | `:97` (two prose lines of `AdminFeesConsolidated.tsx` name a table, now at `:1353` and `:1612`; both lines are byte for byte the base lines) | the same 1, same text |
| `client/src/pages/founder/__tests__/w80_investor_grade_copy_and_honest_controls.test.tsx` | 6 of 95 | `:263` six times: three sentences expected in `AdminFeesConsolidated.tsx` (none of the three is in the base file either), one in `PartnerDashboard.tsx`, two in `SpvPerformance.tsx` | the same 6, same text |
| `client/src/styles/__tests__/w101_status_colour_semantics.test.ts` | 4 of 38 | `:239`, `:245`, `:259`, `:649` | the same 4. The text of `:239` differs in one line: the base finding `pages/admin/AdminFeesConsolidated.tsx:1216 [ternary] active -> "default"` reads `:1217` at head, because this branch inserts one line above it. The finding itself is the base line. |
| `scripts/silent-drop-guard/__tests__/mutation-bypass.test.ts` | no test ran | the main test configuration does not include the `scripts` folder, so the runner finds no file and exits 1 | the same at base. Run with its own configuration (`scripts/silent-drop-guard/vitest.guard.config.ts`) at this head: 18 pass (`existing_tests_guard_mutation_bypass.log`). |
| `server/__tests__/mspv_w2_lead_integration.test.ts` | 1 of 8 | `:137` (the list spread in `client/src/lib/guidanceWizard.ts`, which now ends with a fifth list; this branch does not change that file) | the same 1, same text |
| `server/__tests__/sprint29_kl_closures.test.ts` | 5 of 42 | `:318`, `:343`, `:348`, `:356`, `:606` (119 event types against an expected 58) | the same 5, same text, the same 119 |
| `server/__tests__/w339_fee_schedule_sentence_is_true.test.ts` | 3 of 8 | `:55`, `:65`, `:91` | the same 3, same text |
| `server/__tests__/wave129_price_period_and_literal_fence.test.ts` | 1 of 10 | `:295` (it reads `PartnerBilling.tsx` and `PartnerDashboard.tsx`, which this branch does not change) | the same 1, same text |
| `server/__tests__/wave131_one_pricing_console.test.ts` | 2 of 45 | `wave129_price_period_and_literal_fence.test.ts:295` (this file runs that file's tests too) and `:493` | the same 2, same text |
| `server/__tests__/wave4a_rs_restorations.test.ts` | 2 of 20 | `:105` (400 against 200), `:268` | the same 2, same text |

The 44 green files of the first batch, with their test counts, are in `existing_tests_sweep_final.log`.

Second batch, 43 files: 27 green (358 tests), 16 did not exit 0.

| File | Failing at head | Lines | At base `a574f5b9` |
|---|---|---|---|
| `server/__tests__/rl2781_release_pin.test.ts` | 1 of 6 | `:46`, 308 against 307 | green (6 pass). Caused by this branch: migration 0308 is above the pinned highest migration, and the pin helper `server/__tests__/helpers/mspvReleasePin.ts` is the lead's to move (section 4, the same move as for `mspv_release_pin.test.ts:51`). On api/lead `e42722b5`, where the helper lists 0308, the file is green, 6 pass (`merged_lead_head_release_pin_family.log`). |
| `client/src/__tests__/wave165_target_cap_wording_fence.test.ts` | 1 of 25 | `:255` | the same 1, same text (the same list of findings) |
| `client/src/components/__tests__/w210_legal_surfaces.test.tsx` | 1 of 32 | `:204` through the read at `:74` (`build_log/legal/drafts/00_DRAFTING_STANDARD_AND_HEADER.md` is not in the repository) | the same 1, same text |
| `client/src/lib/__tests__/slide13c_s4d_ten_reader_matrix.test.ts` | 1 of 11 | `:162` | the same 1, same text |
| `client/src/lib/activity/__tests__/w108_activity_action_description.test.ts` | the file does not load | `build_log/wave108/w108_event_codes.json` is not in the repository | the same, same text |
| `client/src/pages/admin/__tests__/w73_fetch_wrapper_refusal_renders.test.tsx` | 1 of 4 | `:239` | the same 1, same text |
| `client/src/pages/auth/__tests__/w279_partner_invite_password_guidance_dom.test.tsx` | 2 of 17 | `:325`, `:346` (two strings expected in a server file this branch does not change) | the same 2, same text |
| `client/src/pages/founder/__tests__/v2413_groupB_fixes.test.ts` | 1 of 27 | `:164` | the same 1, same text |
| `client/src/pages/founder/__tests__/v25_53_round_mgmt_client.test.ts` | 3 of 20 | `:33`, `:37`, `:78` | the same 3, same text |
| `client/src/pages/partner/__tests__/w115_partner_surfaces.test.ts` | 1 of 26 | `:157` | the same 1, same text |
| `server/__tests__/v13_settings_tabs.test.ts` | 1 of 3 | `:35` (a comment marker expected in the founder Settings page; it is not in the base file either) | the same 1, same text |
| `server/__tests__/v2346_logout_harden.test.ts` | 2 of 4 | `:56`, `:62` | the same 2, same text |
| `server/__tests__/v24_1_fixes.test.ts` | 1 of 11 | `:283` (404 against 200) | the same 1, same text |
| `server/__tests__/w90_version_single_source.test.ts` | 1 of 11 | `:180` | the same 1, same text (the same list of findings) |
| `server/__tests__/wave7b_partner_surface_wiring.test.ts` | 3 of 28 | `:220`, `:227`, `:232` | the same 3, same text |
| `server/__tests__/waveB_retirement_guard.test.ts` | 2 of 19 | `:450`, `:603` | the same 2, same text. A third test fails in the base checkout only, at `:779`: it runs `scripts/sacred_check.sh`, which looks for six files in a `spec` folder beside the checkout (`sacred_check.sh:117`), and the temporary checkout under `/tmp` has no such folder beside it. It is not a difference between the two commits. The sacred gate itself exits 0 on this branch (`sacred.log`). |

Third batch, the 50 files that read the migration folders or the release pin helper: 29 green (854 tests), 21 did not exit 0.

Four are caused by this branch, through the release pin helper, and are green on api/lead `e42722b5` (`merged_lead_head_release_pin_family.log`):

| File | Failing at head | Line | At base `a574f5b9` | On api/lead `e42722b5` |
|---|---|---|---|---|
| `server/__tests__/rl2780_release_pin.test.ts` | 1 of 3 | `:38`, 308 against at most 307 | green | 3 pass |
| `server/__tests__/rl2779_release_pin.test.ts` | 1 of 3 | `:20`, a migration above 0253 that the helper does not list | green | 3 pass |
| `server/__tests__/spvw2778_release_pin.test.ts` | 1 of 3 | `:27`, the same | green | 3 pass |
| `server/__tests__/ip2772_migration_0247_parity.test.ts` | 1 of 5 | `:39`, 308 against at most 307 | green | 5 pass |

Seventeen fail at the base too. In six lines the failing assertion prints the highest migration or the number of migration files, so the printed value moves by one with 0308; the test, the line and the expected value are the same.

| File | Failing at head | Lines | At base `a574f5b9` |
|---|---|---|---|
| `client/src/lib/__tests__/w80_no_internal_process_copy.test.ts` | 1 of 3 | `:174` | the same 1, same text (the same list of findings) |
| `server/__tests__/w305_mfa_totp_and_schema.test.ts` | 1 of 20 | `:240`, expects the highest migration to be 0230 | the same 1; the text reads 0307 at base and 0308 here |
| `server/__tests__/w338_spv_subscription_display_name.test.ts` | 1 of 40 | `:342`, expects the highest migration to be 0232 | the same 1; 0307 at base, 0308 here |
| `server/__tests__/w61b_r50_numeric_term_bounds.test.ts` | 1 of 38 | `:618` | the same 1, same text |
| `server/__tests__/w70_round_math_correctness.test.ts` | 2 of 39 | `:220`; `:434`, expects 173 migration files | the same 2; `:220` same text; `:434` reads 279 at base and 280 here |
| `server/__tests__/w77_maturity_convergence_and_exact_money.test.ts` | 2 of 13 | `:205`; `:215`, expects 173 migration files | the same 2; `:205` same text; `:215` reads 279 at base and 280 here |
| `server/__tests__/w79_waterfall_split_seniority_and_clock.test.ts` | 1 of 22 | `:364` | the same 1, same text |
| `server/__tests__/w95_audit_chain_reanchor_and_partner_artefacts.test.ts` | 2 of 38 | `:168`, expects the highest migration to be 0192; `:513` | the same 2; `:168` names the 0307 file at base and the 0308 file here; `:513` same text |
| `server/__tests__/w97b_stripe_gone_and_seam.test.ts` | 1 of 32 | `:500` | the same 1, same text |
| `server/__tests__/w9_migration_mirror_drift.test.ts` | 2 of 4 | `:93` (one migration number used twice, a base finding); `:216` (distinct numbers against files) | the same 2; `:93` same text; `:216` reads 275 against 276 at base and 276 against 277 here, the same difference of one |
| `server/__tests__/wave0_date_shape.test.ts` | 6 of 22 | `:177` six times (migrations 0125, 0126, 0128 in both folders) | the same 6, same text |
| `server/__tests__/wave0_strict_conventions.test.ts` | 6 of 22 | `:150` six times (the same three migrations) | the same 6, same text |
| `server/__tests__/wave32_lp_positions_falsification.test.ts` | 18 of 42 | `:366`, `:480`, `:533`, `:555`, `:566`, `:573`, `:583`, `:603`, `:628`, `:636`, `:758`, `:772`, `:785`, `:800`, `:813`, `:824`, `:859`, `:896` | the same 18, same text |
| `server/__tests__/wave36_fresh_install_name_split.test.ts` | 1 of 8 | `:340` (the number 0215 is claimed twice, a base finding) | the same 1, same text |
| `server/__tests__/wave38_row4_event_ledger_primitives_schema.test.ts` | 1 of 55 | `:219` (the list of statement failures of the whole chain) | the same 1, same text: 0308 adds no statement failure |
| `server/__tests__/wave3e_settlement_authority_db.test.ts` | 26 of 39 | `:114` twenty-six times (400 against 201 in the shared setup) | the same 26, same text |
| `server/__tests__/waveW11_en678_subscription_engine.test.ts` | 1 of 38 | `:251` | the same 1, same text |

Last, the founder pages were swept at `a03d1dad` (82 files, `existing_client_tests_item2.log`; no founder page changed after that commit). Six files have failures. They were run again at this head and at the base in the same way (`existing_client_tests_item2_red_files_head_vs_base_a574f5b9.log`), and every failing test fails at the base with the same failure text. None imports a file this branch changed.

| File | Failing at head | Lines | At base `a574f5b9` |
|---|---|---|---|
| `client/src/components/founder/__tests__/slide13c_s4d_journey_captable_mounted.test.tsx` | 3 of 6 | `:140` three times | the same 3, same text |
| `client/src/pages/admin/__tests__/wave34_admin_dashboard_money_exponent.test.tsx` | 1 of 9 | `:230` | the same 1, same text |
| `client/src/pages/founder/__tests__/slide13c_c1b_report_recipient_ownership.test.tsx` | 3 of 15 | `:206` three times | the same 3, same text |
| `client/src/pages/founder/__tests__/w72_ownership_null_render.test.tsx` | 4 of 9 | `:113`, `:134`, `:151` twice | the same 4, same text |
| `client/src/pages/investor/__tests__/s2b1_dataroom_read_states.test.tsx` | 7 of 14 | `:108`, `:127` three times, `:144`, `:156`, `:167` | the same 7, same text |
| `client/src/pages/investor/__tests__/w221_benchmarking_sharing_dom.test.tsx` | 1 of 13 | a timeout at 5000 ms, no assertion line | the same 1, same text |

### Gates

Base logs: `mspv/evidence/wave6/lead/gates_final/base_*.log`, and my own Wave 1 logs under `mspv/evidence/api/w1c/gates/` for the gates whose counts Wave 1 moved.

| Gate | Log | Result |
|---|---|---|
| Guard floor (`drop:guard:wave`) | `guard_floor.log` | WAVE FLOOR OK: 0 ids gone, 0 per-class decreases, 0 per-file decreases. The exit code 1 is the historical baseline diff, as at base. Insertion register: 4 lines (section 6). |
| Restyle wave, official capture | `restyle_wave.log` | exit 2, "capture is of a DIFFERENT TREE": the official capture names the lead's checkout as its root, so it cannot be run from a builder worktree. Same as in Wave 1. The lead runs the official gate. |
| Restyle wave, the same capture with only `root` rewritten to this worktree | `restyle_wave_own_tree.log` | Wave delta: 5 disappearances, all paired, 0 bare; 0 per-file count decreases; 1065 additions; 0 suppressions; the same 4 dead controls as base. The five are listed below the table. |
| Restyle baseline diff (`detect.mjs --verify`), this tree against the base tree a574f5b9 | `restyle_baseline_verify_own_tree.log`, `restyle_baseline_verify_base_tree_a574f5b9.log`, `restyle_baseline_diff_vs_base.txt` | The 2265 finding lines are identical, line for line (the comparison file is empty). 2249 disappearances (131 bare, 2118 paired), 12 per-file decreases and 4 dead controls in both; additions 17485 at base, 17883 here. |
| Reachability | `reachability.log` | 99 findings (77, 1, 21 by rule), the same 99 as base; the only differing lines are four line numbers in `Company.tsx` and `RoundDetail.tsx`, which this branch does not change. No file this branch adds or changes is in the list. |
| `lint:prohibition-fence` | `lint_prohibition_fence.log` | identical to base. |
| `lint:internal-language-fence` | `lint_internal_language_fence.log` | 63 findings in 28 files, as at base. Four are in `AdminFeesConsolidated.tsx`, a file I changed: they are the base findings at shifted line numbers (1345 to 1349 twice, 1608 to 1612, 5421 to 5429), none in a line I added. |
| `lint:date-only-render-fence` | `lint_date_only_render_fence.log` | 9 findings in 8 files, as at base; one line number differs in a file I did not touch. |
| `lint:money-exponent-fence` | `lint_money_exponent_fence.log` | the base findings; two line numbers differ in a file I did not touch. |
| `lint:tenant-scope-fence` | `lint_tenant_scope_fence.log` | The 958 lines from the first failure heading to the end are the lines of my Wave 1 log; 11 of them carry a shifted line number, all in server files this branch does not change. Against the wave 6 base log two keys differ, both in `server/lib/partnerFeeAdminRoutes.ts`, a file this branch does not change; they differ in the same way in the Wave 1 log. The scan counts in the heading moved with the server files and migrations added since that log. |
| `lint:schema-path-parity` | `lint_schema_path_parity.log` | The failure list is identical to base. The count lines moved (280 migrations scanned) and the list of migrations covered by an installer gained 0305 and 0307, which are not mine. 0308 inserts records and adds no schema. |
| Sacred | `sacred.log` | exit 0. |
| Migration chain | `migration_chain.log` | RESULT: FAIL with the same two pinned findings as at base (0040 statement failure, 0000 postcondition), `files=280`. 0308 is not named. The highest-migration pin is the lead's. |
| Signing vectors | `signing_vectors_check.log` | "OK: mspv/packaging/docs/PARTNER_API_GUIDE.md carries the 5 vectors exactly as computed". |
| Seed verifier | `guidance_verify_seed_apiW2.log` | all five checks pass. |
| tsc, whole project | `tsc_final.log`, `tsc_final_delta.txt` | baseline 705, candidate 705; 0 added in a changed file. The 20 added and 20 removed are the same errors in unchanged files whose message text is cut at a different place, as in every earlier run. No error is in a file of mine, the five test files of item 4 and item 5 included. |

The five restyle wave lines:

| Line | Whose |
|---|---|
| `exprChild Redeem.tsx AuthShell d49b7570a598` | Wave 1; present on the base tree (`restyle_wave_base_tree_a574f5b9.log`). |
| `exprChild Redeem.tsx div 87623cc1c99d` | Wave 1; present on the base tree. |
| `elementInventory Redeem.tsx AuthShell 5` | Wave 1; present on the base tree. |
| `exprChild Subscribe.tsx CardContent 04a0167188a2` | Mine: the conditional branch around the checkout action (AM-API-49). |
| `exprChild Subscribe.tsx div 5e88dfa7606a` | Mine: the same branch, seen from the inner container. |

The second control of AM-API-49, the renew link in `MembershipNoticeBanner.tsx`, raises no detector line, so I list it here by hand as the lead asked: it is a paired change too (old and new expression in section 6).

## 6. Insertion register and every change to existing code, old to new

### Insertion register lines I caused (guard floor)

```
INSERTED  panels  client/src/pages/auth/Redeem.tsx  |  form  |  data-testid=form-redeem  |  div|div|div|label|div|{expr}|Button  ->  div|div|div|{expr}|{expr}|label|div|{expr}|Button
INSERTED  panels  client/src/pages/auth/Redeem.tsx  |  form  |  data-testid=form-redeem-team-accept  |  label|div|Button  ->  {expr}|{expr}|label|div|Button
INSERTED  panels  client/src/pages/founder/Settings.tsx  |  TabsContent  |  value=billing  |  TabIntro|div|div|div  ->  TabIntro|SponsorshipEndDateBlock|div|div|div
```

In each Redeem line the first `{expr}` is Wave 1's consent block and the second is mine. The fourth register line (`client/src/pages/admin/Dashboard.tsx`, `AdminIntakeCounts`) is Wave 1's and unchanged. The register records only the containers the floor tracks; my other inserts (Subscribe, the banner, the founder dashboard, the pricing console, the integration page) are in containers it does not track and are listed below.

### JSX inserts

| File | Insert |
|---|---|
| `Redeem.tsx:496-504` and `:647-655` | `{previewQ.data!.intake ? (<IntakeSponsorshipConsentBlock intake=... checked={intakeSponsorshipAgreed} onCheckedChange={(v) => setIntakeSponsorshipAgreedTo(v ? intakeSponsorshipShown : null)} showRequired={intakeRequiredShown} />) : null}`, above the terms label in each form. |
| `Settings.tsx:1075` | `<SponsorshipEndDateBlock companyId={companyId} surface="settings" />` after the tab introduction of the billing tab. |
| `Dashboard.tsx:643` (founder) | `<SponsorshipHeldNotice companyId={companyId} />`, first child of the page body. |
| `MembershipNoticeBanner.tsx:97` | `<SponsorshipEndDateSentence facts={sponsorship} />` under the notice body. |
| `AdminFeesConsolidated.tsx:5508-5510` | `<TabsContent value="sponsorship-plans" className="mt-4"><SponsorshipPlansTab /></TabsContent>` after the last panel. |
| `IntegrationDetail.tsx:126-129` | four panel lines after the failed sends line, one for each new tab. |

No existing element was moved, wrapped in a new element, reordered or deleted; no existing text node or copy attribute was edited; no id, name, aria-label or title was added to an existing element; no existing inline handler was changed.

### Expression changes to existing code

| File | Old | New | Authority |
|---|---|---|---|
| `Subscribe.tsx:810`, the checkout action | always rendered | `{sponsorshipNotice.loading ? null : sponsorshipRunning(sponsorshipNotice.facts) ? (<SponsorshipEndDateBlock companyId={companyId} surface="subscribe" facts={sponsorshipNotice.facts} />) : (<> the existing action, unchanged </>)}` | brief item 2; AM-API-49 |
| `MembershipNoticeBanner.tsx:107`, the renew link | always rendered | `{!sponsorshipRunning(sponsorship) && (<Link href={notice.renewPath} ... data-testid="link-membership-renew"> ... </Link>)}` | brief item 2; AM-API-49 |
| `MembershipNoticeBanner.tsx:137`, the banner | (no such line) | `if (sponsorship.loading) return null;` so the renew link is never shown before the answer is known | AM-API-49 |
| `MembershipNoticeBanner.tsx:84` | `MembershipNoticeCard({ notice, onDismiss })` | `MembershipNoticeCard({ notice, onDismiss, sponsorship })`, an optional third property; `:147` passes `sponsorship={sponsorship.facts}` | brief item 2 |
| `Redeem.tsx:237`, `intakeConsentFields()` | `return { intakeConsent: { linkage: true, status: true, shownVersion: intakeShownVersion } };` | `return { intakeConsent: { linkage: true, status: true, shownVersion: intakeShownVersion, ...intakeSponsorshipConsentFields(previewQ.data.intake) } };` (the spread is empty when no sponsorship is on screen) | brief item 1 |
| `Redeem.tsx:267` and `:298`, both submit handlers | (no such line) | `if (!intakeSponsorshipConsentGiven()) return;` after the Wave 1 consent check | brief item 1 |
| `Redeem.tsx:253`, the stale-wording branch | (no such line) | `setIntakeSponsorshipAgreedTo(null);` | brief item 1 |
| `AdminFeesConsolidated.tsx:5095`, `TABS` | 23 entries | plus `{ key: "sponsorship-plans", label: "Sponsorship plans", plainLabel: "Plans a partner offers its companies" }` as the last entry | brief item 3; addendum section 8 |
| `AdminFeesConsolidated.tsx:5142`, `TAB_GROUPS`, Consortium partners | `[..., "commission-rates", "partner-pl"]` | `[..., "commission-rates", "partner-pl", "sponsorship-plans"]` | the same |
| `partnerIntegrations/api.ts:258`, `INTEGRATION_TABS` | the seven | the seven, then `"sponsorships", "receivables", "webhooks", "deliveries"` | brief item 3 |
| `partnerIntegrations/copy.ts:59-62`, the fallback lookup | the Wave 1 generated file | the Wave 1 generated file, then the Wave 2 generated file | brief item 4 |
| `partnerIntegrations/copy.ts:86-89`, `useAdminCopy` | three reads | the same three reads, then one read for each part of the Wave 2 keys (a module constant, so the number of reads is the same on every render) | brief item 4 |
| `partnerIntegrations/widgets.tsx:88-94` | `ChipKind` of seven kinds; five positive words; six negative words | five more kinds; `paid`, `delivered` positive; `retired`, `written_off`, `dead_letter` negative | brief item 3 |
| `IntegrationDetail.tsx:36-39`, `TAB_COPY` | seven entries | four more: `sponsorships.tab`, `receivables.tab`, `webhooks.tab`, `deliveries.tab` | brief item 3 |
| `scripts/guidance/build_seed.mjs:825` | "use wave0, wave1, wave2, wave3, wave4, wave5 or apiW1" | "use wave0, wave1, wave2, wave3, wave4, wave5, apiW1 or apiW2" | brief item 4 |
| `server/lib/partnerIntake/openapi.ts:447`, the document description | the one Wave 1 sentence, then the signing description | `documentSummary(input.routes)`, then the signing description. With only the Wave 1 routes the text is the same as before. | brief item 5 |
| `mspv/tools/api/signing_vectors.mjs`, the check's closing line | `carries the ${vectors.length} vectors` | `carries the ${vectors.length + 1} vectors` (the four request vectors and the webhook vector) | brief item 5 |

The only label I added to an existing page is the tab label "Sponsorship plans" with its plain label "Plans a partner offers its companies"; both are new strings in a new array entry.

## 7. Copy

Nothing was used before the lead accepted it. The proposal, with every record's title and body, is `mspv/evidence/api/w2c/COPY_PROPOSAL.md` (229 records). The lead accepted it with one change (the body of the revoke control) and one addition (`partner_intake.admin.webhooks.register_note`), accepted the founder wording as Group A committed it, and accepted every label for the stored words read from the final heads, including "The partner's server answered with a redirect" for the delivery failure `HTTP_3XX` and "Change request" for the Activity action a signed PATCH writes.

No sentence lives in a component. The founder sentences are guidance records with Group A's constants as the fallback; the admin sentences are guidance records with the generated seed wording as the fallback. One fallback literal is in a component, by the existing pattern: the dismiss label "Hide until tomorrow" in `SponsorshipHeldNotice.tsx:26`, the fallback of the existing record `membership.notice.dismiss`, exactly as in `PartnerIntakeProfileNotice.tsx:46` and `MembershipNoticeBanner.tsx:115`.

Not seeded, and shown as stored: the Activity reason code `term_elapsed` and the target kinds, which the Wave 1 Activity tab already shows as stored.

## 8. Assumptions and decisions, each with what it rests on

1. The checkout action on Subscribe and the membership notice banner wait while the sponsorship read is under way, so a payment control is never on the page before the answer is known. Rests on AM-API-49 ("while a sponsorship is active neither the checkout control nor the renew link is in the DOM"). Accepted by the lead.
2. A failed sponsorship read gives the ordinary page. Rests on brief item 2 ("zero render on 404 or any failure").
3. A sponsorship with state `active` whose end instant has passed is treated as ended. Rests on brief item 2 ("after ends_at the ordinary page").
4. The reason a sponsorship is held is not shown to the founder. Rests on the founder record of Group A ("Nothing is needed from you").
5. On Subscribe the free tier card keeps its title "Activate free plan" while its button is absent: the title is an existing text node outside the action, and the JSX rule forbids editing it.
6. The banner keeps its sentence "Renewing starts a new membership period" while the renew link is absent, for the same reason.
7. The "Manage" link on Settings is left as it is; the brief names the checkout action and the renew link only.
8. The claim also carries `sponsorshipShownEndsAt`, the end instant exactly as the preview sent it. Rests on W2_INTERFACES section 6 and Group A's claim reader, which compares it.
9. The Wave 2 admin files live in subfolders (`sponsorship/`, `delivery/`, `sponsorshipDelivery/`); one copy reader serves both seeds. Lead's decision.
10. Receivables are shown per currency only, with no combined figure. Rests on the brief ("no combined figure anywhere on the page").
11. No admin form registers a webhook destination. Lead's decision (section 2).
12. No guidance record per webhook address refusal class; the server's own sentence is shown. Lead's decision.
13. The draft form checks the term (1 to 36 months), the claim window (7 to 90 days) and the code length (1 to 64) before the request leaves. These are the bounds of the table checks in migration 0307 (`:112`, `:117`, `:125`) for a funded plan; the server remains the authority and its refusal is shown when it differs.
14. The guide's new sections are appended as 14 and 15 so no existing section number changes. Lead's decision.
15. The fifth vector is named "Webhook vector" and its values are those of Group B's signing test. Lead's decision.
16. The six partner codes are appended once to the list in `openapi.ts`, never through `additionalReasonCodes`. Rests on the task mail.
17. Stored words with no record are shown as stored (section 7). Rests on the Wave 1 practice for target kinds.

## 9. Not done, open points, and what this branch cannot show alone

- The official restyle wave gate cannot run from a builder worktree (section 5). The substitute run is recorded; the lead runs the official one.
- On this branch alone the reason map does not carry the six new codes, so `api_w1_b_fold_reasons.test.ts:262` and `api_w1_a_transport_mount.test.ts` are red here and 14 of my own tests do not run (9 in `api_w2_c_openapi_wired`, 5 in `api_w2_c_stored_words_static`). On api/lead `45605ba9`, with Groups A and B merged and the lead's wiring, all of these are green (`merged_lead_head_tests.log`, section 5).
- `api_w1_c_widgets_dom.test.tsx:104` is red on this branch; the lead moved the line on api/lead (section 4).
- Six tests that read the release pin helper are red on this branch because the helper is not mine to move (section 4). They are green on api/lead (`merged_lead_head_tests.log`, `merged_lead_head_release_pin_family.log`).
- Six old pins on the highest migration or on the number of migration files were red at the base and print a value one higher with 0308 (`w305:240`, `w338:342`, `w70:434`, `w77:215`, `w95:168`, `w9:216`; section 5). I did not edit them. api/lead carries the same migration files, so the same values are expected there; I did not run these six there.
- I ran no build, started no server and touched no live system. No credential was written or printed; the signing vectors use the published test secrets only.
- Scratch under `/tmp/api-w2c-*` is deleted.
