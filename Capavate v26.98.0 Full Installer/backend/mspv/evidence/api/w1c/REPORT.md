# Partner Integration API hub, Wave 1, Group C: report

Branch `api/w1c`, base `2f63a772` (api/lead). Code head `9a328750`; the commit that adds this version of the report and the gate logs follows it and is named in the message to the lead. Sections 1 to 8 were written at code head `b3d55fe9` (report commit `a98c8f28`) and stand as written, with the lead's decisions on them recorded at the end of section 8. Section 9 is the profile notice, added afterwards at the lead's request.

Commits, oldest first: `4dab8e17`, `c0816572` (item 2, seed), `a76c3304` (item 1, pages and tests), `dfa893a8` (founder wording from Group B), `83f281be` (item 3, admin surfaces), `4f73ca2f` (follow-ups to Group A's confirmed admin answers), `9fcba28d` (item 4, OpenAPI), `c0d7ed6b` (item 5, guide and vectors), `a57732a2` (gate findings cleared), `b3d55fe9` (one more founder record), `a98c8f28` (first report), `9a328750` (the profile notice, section 9).

56 product files changed against the base: 46 added, 10 modified. Nothing deleted. (52, 43 and 9 before the profile notice.)

## 1. What was built, file by file

### Item 1: admin pages at /admin/partner-integrations

| File | What it is |
|---|---|
| `client/src/pages/admin/PartnerIntegrations.tsx` | Default export `AdminPartnerIntegrations`. One route, three views chosen by the query string: partner list, one partner (`?partner=<id>`), one integration (`?integration=<id>&tab=<tab>`). The overview card heads all three. No secret is ever part of an address. |
| `client/src/pages/admin/partnerIntegrations/OverviewCard.tsx` | Three facts: intake partners, integrations, companies awaiting first sign-in (invited plus held over every integration). Each shows "Not available" when the server gives null or the read fails, never zero. |
| `.../PartnersList.tsx` | Partner table, "New partner" form, loading, empty and error states with retry. |
| `.../PartnerDetail.tsx` | Facts, agreement card with the "Record agreement" form (version, SHA-256, signed by name, title, email, signed at, expiry, reason), status actions with reason dialog, history, integrations list. |
| `.../NewIntegration.tsx` | Reads `GET /api/admin/partner-api/environment`. With no lock it first shows the environment confirmation: the admin types the environment word, and the text says one database holds one environment and this cannot be undone. |
| `.../IntegrationDetail.tsx`, `OverviewTab.tsx`, `LimitFields.tsx` | Tabs. Overview: status with reason dialog, limits and claim window edit with reason, test recipient domains. |
| `.../KeysTab.tsx` | Issue dialog (label, scope checkboxes, optional expiry, reason), the one-time secret panel, activate, revoke with reason. |
| `.../CompaniesTab.tsx` | State filter, table (external reference, state chip, transfer date, claim deadline, send state with retry for failed sends, co-founder count, company name when present). The Failed sends tab is this component preset to the failed send state. |
| `.../BatchesTab.tsx`, `HeldOperationsTab.tsx`, `ActivityTab.tsx` | Batch counts; reconcile and refuse with reason; activity with redacted detail and cursor paging (`before` is the id of the last row shown). |
| `client/src/components/admin/partnerIntegrations/api.ts` | Paths, types in the JSON shapes of W1_INTERFACES section 3, the `send` helper, `refusalText`. |
| `.../copy.ts`, `adminCopy.generated.ts` | Every sentence is read by guidance key with the seeded wording as fallback. The generated file is written by the seed build, so the fallback cannot drift from the seed. |
| `.../widgets.tsx`, `ReasonDialog.tsx` | Help buttons, state chips, loading, empty and error lines, the reason dialog that refuses an empty reason. |

Every interactive element and every text a test reads carries a `data-testid` starting `api-admin-`.

Admin routes the pages call (all Group A's, W1_INTERFACES section 3): `GET/POST /api/admin/intake-partners`; `GET/PATCH /api/admin/intake-partners/:id`; `POST .../:id/status`; `POST .../:id/agreement`; `GET /api/admin/partner-api/environment`; `POST /api/admin/partner-api/environment-lock`; `GET/POST /api/admin/partner-integrations`; `GET/PATCH /api/admin/partner-integrations/:id`; `POST .../:id/status`; `GET/POST .../:id/keys`; `POST .../:id/keys/:keyId/activate` and `/revoke`; `GET .../:id/companies[?state=]`; `POST .../:id/companies/:linkId/retry-send`; `GET .../:id/batches`; `GET .../:id/operations?state=held`; `POST .../:id/operations/:opId/reconcile` and `/refuse`; `GET .../:id/activity?limit=&before=`; and the existing `GET /api/admin/guidance?key=partner_intake.email.claim_invitation&status=approved&audience=founder` for the authority notice picker.

Secrets. The issuance call is made with the fetch helper directly (`send`, which wraps `apiRequest`), not through a query or a mutation, so the query cache never receives the response: this is the "bypass the cache for that call" choice. The three values live only in `KeysTab` component state while the panel is shown and are dropped when the panel is closed or the tab unmounts. They are never written to the URL or to localStorage. `api_w1_c_keys_secret_panel_dom.test.tsx` asserts all of this, including that the serialised query cache does not contain them and that returning to the tab does not show them again.

Refusals. Admin refusals are shown in plain English, never as the raw code. A code that has a seeded `partner_intake.admin.refusal.<code>` record shows that record (agreement_required, environment_lock_required, environment_locked, environment_mismatch, intake_partner_not_active, limit_above_ceiling, not_resendable, nothing_to_reconcile). Any other code shows the general "could not be saved" sentence followed by the server's own plain-English `message`.

Incomplete lists. Batches and Held operations show the empty state only when `items.length === 0 && total === 0`, and a note that the list is incomplete when `items.length < total`.

### Item 2: guidance seed 0306

| File | What it is |
|---|---|
| `scripts/guidance/seed_inputs/api_w1/items/API1-01.json` | 11 founder records, seeded as draft. |
| `.../API1-02.json`, `API1-03.json`, `API1-04.json` | 91, 144 and 8 admin records, seeded approved with an operational approval reason (8 of them are refusal sentences). |
| `scripts/guidance/seed_inputs/api_w1/README.md` | What each item file holds. |
| `scripts/guidance/build_seed.mjs`, `verify_seed.mjs` | The `apiW1` configuration (migration 0306, release v26.88.0, actor `migration:0306`, prior waves wave1 to wave5). |
| `migrations/0306_mspv_api_w1_guidance_seed.sql` and `server/db/migrations/` mirror | Byte-identical, sha256 `6a7a4615cda36ebac100641c0c2713a4617cfbe84584c971fd45797b10ccd5e7`. |
| `scripts/guidance/manifest_api_w1.json`, `client/src/lib/guidanceWizardKeys.apiW1.generated.ts` | Generated. |

254 rows: 8 approved refusals, 235 approved admin operational records, 11 founder drafts.

Guidance keys by family (count): `partner_intake.admin.common` 20, `.overview` 4, `.partners` 15, `.partner` 30, `.environment` 14, `.integration` 33, `.keys` 27, `.companies` 15, `.failed_sends` 2, `.batches` 13, `.held` 10, `.activity` 10, `.state` 34, `.refusal` 8, `.company_list` 5, `.dashboard` 2, `.deal_statistics` 1. Founder keys: `partner_intake.email.claim_invitation`, `partner_intake.email.cofounder_invitation`, `partner_intake.consent.shared`, `.consent.linkage_status`, `.consent.required`, `partner_intake.decline.confirm`, `.decline.done`, `.decline.failed`, `.decline.not_open`, `partner_intake.claim.ended`, `partner_intake.profile.notice`. The full list with wording is the four item files.

Founder wording and reconciliation. The eleven founder records are taken verbatim (title and body) from Group B's `shared/partnerIntakeGuidance.ts` on `api/w1b` at `de2150a5`. If Group B changes that file after `de2150a5`, `API1-01.json` needs the same change and the seed needs rebuilding (`npx tsx scripts/guidance/build_seed.mjs --wave apiW1`). No partner-facing key of 4.7 is marked wave 1 beyond what the partner guide and the OpenAPI reason messages carry, so none is seeded.

### Item 3: admin surfaces of addendum 6.2

| File | Change |
|---|---|
| `server/lib/partnerIntake/adminVisibilityAdapter.ts` (new) | The one place these surfaces read the classification. Imports `hiddenCompanyIdSet` from `./companyVisibility` (Group B's file). An answer that is not a Set is treated as unreadable. Exposes the hidden id set, intake badges per company, counts by onboarding state, the deal statistics company figure, and `withVisibilityColumn` for the exports. |
| `server/lib/adminKpiDbReads.ts` | `dbTotalCompanies` and `dbRegions` leave hidden companies out; an unreadable classification throws into the existing catch, so the route answers 503 as before for a database failure. New `dbCompaniesAwaitingFirstSignIn` and `dbCompaniesExpired`, each `number or null`. |
| `server/adminPlatformStore.ts` | `GET /api/admin/dashboard/kpis` summary gains `companiesAwaitingFirstSignIn` and `companiesExpired`. `GET /api/admin/companies/:id/export.csv` and `GET /api/admin/companies/bulk-export.csv` append a ninth column `visibility` on the route (AM-API-05); the Wave 224 library and its header function are untouched. |
| `server/collectiveWaveAStore.ts` | `GET /api/admin/deal-statistics`: `funnel.companies` excludes hidden companies and is null when unreadable; `funnel.companiesBasis` and `funnel.companiesGuidanceKey` label it. |
| `server/routes.ts` | `GET /api/admin/companies/full`: each row gains `intake` (partner display name and state, or null) and the answer gains `intakeAvailable`. |
| `client/src/components/admin/partnerIntegrations/IntakeSurfaces.tsx` (new) | `AdminIntakeCounts`, `AdminIntakeBadge`, `AdminIntakeFilter`. |
| `client/src/pages/admin/Dashboard.tsx`, `Companies.tsx` | Insert-only JSX, listed in section 5. |
| `scripts/lint/tenant_scope_fence_baseline.json` | One entry removed, see section 5. |

Export cell values: `standard`, `hidden_unclaimed`, `not_available:visibility_unreadable`.

### Item 4: OpenAPI

`server/lib/partnerIntake/openapi.ts` (new). zod-to-json-schema is not a dependency, so the file has its own converter for the zod shapes the route schemas use; an unknown shape throws `openapi_unsupported_zod_shape: <type>` rather than producing `{}`.

Exports: `collectRouteSchemas(...arrays)` (adds its own `GET /openapi.json`; throws on a duplicate, malformed or empty entry), `buildOpenApiDocument({ routes, reasonMessages, version, authority?, additionalReasonCodes? })`, `registerOpenApiRoute(router, document)` (serialises once; answers 401 `UNAUTHORIZED` without `res.locals.partnerPrincipal`; `Cache-Control: no-store`), `PARTNER_API_REASON_CODES` (the 33 codes: the W1_INTERFACES section 2 list plus `NOT_RESENDABLE`), `SIGNING_DESCRIPTION`, `OpenApiBuildError`.

The document: OpenAPI 3.1.0, `paths`, `components.securitySchemes.partnerKey` (apiKey in the `Authorization` header), `components.parameters` (Idempotency-Key, X-Capavate-Timestamp, X-Capavate-Signature), `components.schemas` (Refusal, ReasonCode, one request and response schema per route), and a top-level `x-reason-codes` map of code to status and message. The build fails closed on an unknown reason code, a missing message, a duplicate route, a POST without declared responses, and a signed flag that disagrees with the method.

Route added to the partner API: `GET /api/v1/partner-integrations/openapi.json`, served to a valid key.

### Item 5: partner guide

- `mspv/packaging/docs/PARTNER_API_GUIDE.md`: 13 sections (before you start, steps, every request, signing with four test vectors and a Node example, idempotency and retries, one company, a batch, reading, onboarding states, the resend rule, limits, 35 reason codes with meaning and remedy, what Capavate does with the data). The sandbox-before-live sentence is in section 1.
- `mspv/tools/api/signing_vectors.mjs`: prints the four vectors using Node's crypto only. `--check <guide>` exits 0 only when the guide carries exactly that output between its two marker lines.

### Item 7: tests

| File | Tests | Result |
|---|---|---|
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts` | 12 | pass |
| `client/src/components/__tests__/api_w1_c_widgets_dom.test.tsx` | 17 | pass |
| `client/src/pages/admin/__tests__/api_w1_c_partner_pages_dom.test.tsx` | 23 | pass |
| `client/src/pages/admin/__tests__/api_w1_c_integration_tabs_dom.test.tsx` | 21 | pass |
| `client/src/pages/admin/__tests__/api_w1_c_keys_secret_panel_dom.test.tsx` | 8 | pass |
| `client/src/pages/admin/__tests__/api_w1_c_reasons_and_guidance_dom.test.tsx` | 23 | pass |
| `client/src/pages/admin/__tests__/api_w1_c_existing_pages_dom.test.tsx` | 13 | pass |
| `server/__tests__/api_w1_c_admin_surfaces.test.ts` | 22 | pass |
| `server/__tests__/api_w1_c_openapi.test.ts` | 45 | pass |
| `server/__tests__/api_w1_c_partner_guide.test.ts` | 6 | pass |

10 files, 190 tests, all pass, run at `b3d55fe9` (`gates/group_c_tests.log`). `client/src/pages/admin/__tests__/api_w1_c_harness.tsx` is the shared harness: it fakes the fetch boundary with the JSON shapes of W1_INTERFACES section 3. The guidance tests render with an empty guidance store, so the text asserted is the seeded fallback. The server test doubles `companyVisibility` (Group B's module is not in this worktree).

## 2. Lead wiring lines

Nav, `client/src/components/AppShell.tsx`, directly after the Partner Responders entry at line 371 (AM-API-01). `Plug` is already imported on line 14:

```ts
      { href: "/admin/partner-integrations", label: "Partner integrations", icon: Plug },
```

Route, `client/src/App.tsx`, after the `/admin/partner-responders` route (line 1262) and its import (line 246):

```tsx
import AdminPartnerIntegrations from "@/pages/admin/PartnerIntegrations";
```

```tsx
        <Route path="/admin/partner-integrations">
          {() => <RequireAuth role="admin" redirectTo="/admin/login"><AdminPartnerIntegrations /></RequireAuth>}
        </Route>
```

Page meta, `client/src/lib/adminSections.ts`, after the `/admin/partner-responders` line (292). The purpose sentence is proposed copy:

```ts
  "/admin/partner-integrations": { purpose: "Intake partners, their API integrations and keys, and the companies they send to Capavate.", synonyms: ["api", "api keys", "intake", "accelerator"] },
```

The section overview at `/admin/sections/partners` derives its cards from the nav and this meta, so the card appears with these two inserts. `AdminSectionOverview.tsx` needs no edit and has none.

OpenAPI, in the partner API router, registered before `finishPartnerApiRouter(router)`:

```ts
registerOpenApiRoute(router, buildOpenApiDocument({ routes: collectRouteSchemas(aRouteSchemas, bRouteSchemas), reasonMessages, version: "26.88.0", authority: configuredAuthority(), additionalReasonCodes: ["OPERATION_REFUSED", "KEY_REVOKED"] }));
```

W1_INTERFACES line 69 shows `registerOpenApiRoute(router)` with one argument; the brief's item 4 gives two, and two is what is built. The two additional codes are in Group A's reason map and not in the W1_INTERFACES section 2 list; without them the build refuses (unknown reason code) if a route names them.

Group B's file. `server/lib/partnerIntake/adminVisibilityAdapter.ts` imports `./companyVisibility`. Until that file is merged, every server suite that loads the routes fails to load in this worktree alone, and tsc reports one error (section 4).

## 3. Pins (I edited none)

Nav. In this worktree, without the nav insert, both nav tests pass (50 tests, `gates/nav_pin_tests.log`). I applied the three inserts of section 2 as an uncommitted trial, ran the tests, and reverted (`gates/nav_pin_tests_with_lead_wiring_simulated.log`). Exactly four assertions fail, and `ux_w5_a_section_overview_dom.test.tsx` passes:

- `client/src/components/__tests__/ux_w5_a_admin_nav_dom.test.tsx:91`: `expected [ …(68) ] to have a length of 67 but got 68`. Pin move 67 to 68.
- `server/__tests__/ux_w5_a_nav_routes.test.ts:94`: `expected [ '/admin/dashboard', …(67) ] to have a length of 67 but got 68`. Pin move 67 to 68 (and `:91` if the lead adds the href to the expected list; `:85` 53 to 54 if it is added to SHIPPED).
- `server/__tests__/ux_w5_a_nav_routes.test.ts:105` (the array at `:109`): `["partners", "Consortium Partners", 7]` received 8. Pin move 7 to 8.
- `server/__tests__/ux_w5_a_nav_routes.test.ts:123`: the partners href list received one more member, `"/admin/partner-integrations"`, last. Pin move: add it at `:123-124`.

Export header (AM-API-05, AM-API-09). `server/__tests__/w224_company_export_refusal_http.test.ts`: 8 tests fail. Seven compare the header with the constant at `:66-67` (`expected '"company_id","name","total_raised_usd…' to be '"company_id","name","total_raised_usd…'`; failing at lines 119, 253, 264, 273, 343, 427, 467) and one is `:390` `expected 9 to be 8`. Pin moves: `:66-67` header gains `,"visibility"`; `:123`, `:390`, `:431` `toBe(8)` to 9; `:579` stays 8.

Migration pin. `npm run migration:chain` prints nothing about 0306 or a pin. Its output differs from the Wave 6 final log only in `files=276` becoming `files=278`, and it ends as before:

```
statement failures: 1 (0040)
pinned postcondition failures: 1 (0000)
postcondition failures: 0 (none)
index warnings: 1 (counted as failures)
pinned pre-existing: 0040
RESULT: FAIL
```

The highest-migration pin is in `server/__tests__/helpers/mspvReleasePin.ts` (the list ends at 0304). `server/__tests__/mspv_release_pin.test.ts:51` fails with `expected 306 to be 304`. Pin move 0304 to 0306.

## 4. Gates

All logs are under `mspv/evidence/api/w1c/gates/`.

| Gate | Result |
|---|---|
| tsc delta (`tsc_delta.txt`, log `tsc_candidate_a57732a2.log`; taken at `a57732a2`, and `b3d55fe9` changed only the seed SQL, its manifest and one item file, no TypeScript) | `baseline=705 candidate=706 added=23 removed=22 added_in_changed_files=0`. The one real new error is `server/lib/partnerIntake/adminVisibilityAdapter.ts(21,36): error TS2307: Cannot find module './companyVisibility'` (Group B's file). The tool labels it noise; it is not. The other 22 are message differences in unchanged files. |
| tsc delta with Group B's `companyVisibility.ts` (at `de2150a5`) placed temporarily and removed (`tsc_delta_with_group_b_companyVisibility_de2150a5.txt`) | `baseline=705 candidate=705 added_in_changed_files=0`. |
| Group C tests (`group_c_tests.log`) | 10 files, 190 tests pass. |
| Existing guidance tests, the export pin, the section overview test, the release pin, with Group B's file placed temporarily (`existing_guidance_and_pin_tests_final.log`) | 14 files, 124 pass, 10 fail: the 8 export pin tests and the release pin of section 3, and `mspv_w1_g5_guidance_seed_tool.test.ts:70`, which is red at the base (it expects wave5 to be unknown). |
| Wider existing suites, run at `83f281be` with a stand-in for Group B's file (`existing_server_tests_with_item3.log`, `existing_server_tests_without_item3.log`, `existing_client_tests_item3.log`) | Server: the same 19 failures with and without my change, plus the 8 export pin tests with it. Client: three assertions red at the base, unrelated. These were not rerun after `83f281be`. |
| Silent drop guard, wave floor (`guard_floor.log`) | `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)`. The run exits 1 on the historical baseline diff (713 items, the same figure as the Wave 6 final log). |
| Restyle wave (`restyle_wave.log`) | Could not run as written: exit 2, "the capture is of a DIFFERENT TREE" (the capture's root is the main checkout). |
| Restyle wave, substitute (`restyle_wave_own_tree.log`, `restyle_baseline_diff_vs_base.txt`) | The same capture with only its `root` member rewritten to this worktree (`client/` is identical between `2763bf6a` and `2f63a772`: 0 files differ). Wave delta: 0 disappearances, 0 per-file decreases, 581 additions, 0 suppressions, 4 dead controls (the same four as the base, in files I did not touch). The baseline diff has the same 2,265 finding lines as the Wave 6 final log, 0 lines differ. The wrapper's verdict is FAIL on those base findings. |
| `npm run reachability` (`reachability.log`) | 132 violations: the 99 of the base plus 33 Group C components that nothing mounts until the route exists. With the section 2 inserts applied as a trial (`reachability_with_lead_wiring_simulated.log`): 99, the same list as the base. |
| `lint:prohibition-fence` | Red at base, 0 lines differ from the Wave 6 logs. |
| `lint:internal-language-fence` | Red at base: 63 findings in 28 files, as the base. The only differing line is a line number in `Dashboard.tsx` (464 to 474, existing text moved down by my insert). |
| `lint:date-only-render-fence` | Red at base: 9 findings in 8 files, identical. |
| `lint:money-exponent-fence` | Red at base, identical to the Wave 6 final log. |
| `lint:tenant-scope-fence` | Red at base: 311 new-reader keys and the stale list are identical to the Wave 6 final log; baselined readers 410 to 409 (section 5). |
| `lint:schema-path-parity` | Red at base: the failing section is identical to the Wave 6 final log. |
| `npm run sacred` | Exit 0. No sacred file edited. |
| `npm run migration:chain` | Section 3. |
| Guidance seed verify (`guidance_verify_seed_apiW1.log`) | All pass: 254 rows, pairs identical, 3,705 earlier rows untouched, a second application changes nothing. |
| `node mspv/tools/api/signing_vectors.mjs --check mspv/packaging/docs/PARTNER_API_GUIDE.md` | OK. |

Insertion register, as the guard prints it:

```
INSERTION REGISTER (LD-W5-18): 1 container order record(s) lengthened by insertion
  INSERTED  panels  client/src/pages/admin/Dashboard.tsx  |  Card  |  data-testid=stat-kpi-1  |  div|div|div  ->  div|div|div|AdminIntakeCounts
```

The two inserts in `Companies.tsx` are not in a container the guard records; they are listed below.

## 5. Every change to existing code, old to new

JSX inserts (nothing moved, wrapped, reordered or deleted; no attribute added to an existing element):

- `Dashboard.tsx`: `<AdminIntakeCounts summary={data?.summary} />` after the figure div of the `stat-kpi-1` card.
- `Companies.tsx`: `<AdminIntakeFilter … />` after the subscription `</Select>`; `<AdminIntakeBadge companyId={c.id} intake={c.intake} />` after `</Link>` in the name cell.

Expression changes:

| File | Old | New |
|---|---|---|
| `Companies.tsx` | `useQuery<{ rows: CompanyRow[] }>` | `useQuery<{ rows: CompanyRow[]; intakeAvailable?: boolean }>` |
| `Companies.tsx` | `filtered` deps `[allRows, q, region, stage, subStatus]` | `[allRows, q, region, stage, subStatus, intake, intakeAvailable]`, and the filter gains `if (!intakeFilterMatches(intake, c.intake, intakeAvailable)) return false;` |
| `Companies.tsx`, `Dashboard.tsx` | types | `CompanyRow` gains optional `intake`; `Kpis.summary` gains two optional fields; one new state `intake` |
| `server/routes.ts` | `res.json({ rows: visibleRows });` | `res.json({ rows: visibleRows.map((r) => ({ ...r, intake: intakeBadges?.get(r.id) ?? null })), intakeAvailable: intakeBadges !== null });` |
| `server/adminPlatformStore.ts` | `const csv = w224BuildCompaniesCsv([w224BuildCompanyExportFigures(id, name)]);` | the same call wrapped in `withVisibilityColumn(…, [id])` |
| `server/adminPlatformStore.ts` | `const csv = w224BuildCompaniesCsv(…);` (bulk) | the same call wrapped in `withVisibilityColumn(…, set.map((c) => c.id))` |
| `server/lib/adminKpiDbReads.ts` | `).length;` in `dbTotalCompanies` | `).filter((c) => !intakeHidden.has(String(c.companyId ?? ""))).length;` |
| `server/lib/adminKpiDbReads.ts` | `const companies = readRegionCompanies();` | the same read filtered by the hidden set |
| `server/collectiveWaveAStore.ts` | `const companies = scalar<number>("SELECT COUNT(*) AS c FROM companies WHERE deleted_at IS NULL", [], 0);` | `const { companies, companiesBasis, companiesGuidanceKey } = adminDealStatisticsCompanies();` and the two new members in `funnel` |
| `scripts/guidance/build_seed.mjs` | `/^migration:02(78\|90)$/` | `/^migration:(02(78\|90)\|0306)$/` |
| `scripts/guidance/build_seed.mjs` | `seed_inputs/${cfg.wave}/items/` in the file header | `seed_inputs/${cfg.inputsName ?? cfg.wave}/items/` |
| `scripts/guidance/build_seed.mjs` | "...manifest_${cfg.wave}.json and the wizard key index written" | names the manifest file and adds "; the page fallback wording written" when it is |
| `scripts/guidance/build_seed.mjs` | "use wave0, wave1, wave2, wave3, wave4 or wave5" | "use wave0, wave1, wave2, wave3, wave4, wave5 or apiW1" |

Gate data change, for the lead to confirm. The replaced COUNT statement had an entry in `scripts/lint/tenant_scope_fence_baseline.json` (key `server/collectiveWaveAStore.ts::companies::720ed2dc763f`). With the statement gone the fence reports the entry as stale and says to remove it, so I removed that one entry (421 to 420 entries). The file's `totalEntries` member read 423 before my change, already not the entry count, and I left it as it was. The new company read in the adapter uses the explicit cross-tenant helper (`crossTenant`), as the admin company inventory `getAllCompaniesFromDb` does, and counts the same population (every company not soft-deleted) minus the hidden ones. No exemption was added.

No existing user-facing copy was changed.

## 6. Assumptions, each with what it rests on

1. Nav position: last in Consortium Partners, after Partner Responders (AM-API-01; the brief's anchor at AppShell.tsx:445 did not match).
2. Export column added on the two route handlers only, Wave 224 library unchanged (AM-API-05, AM-API-09).
3. The authority notice picker uses the existing `GET /api/admin/guidance` with `key`, `status`, `audience` (lead confirmed, `server/guidanceRoutes.ts:184-197`).
4. Activity paging, date formats, list completeness, limit refusals, the authority notice rule, and the refusal shape are as Group A confirmed through the lead (message of the lead relaying Group A).
5. Status buttons offered depend on the current status; the server remains the authority and its refusal is shown (W1_INTERFACES section 3).
6. The Failed sends tab filters the companies answer on `invitationSendState === "failed"` in the page (W1_INTERFACES section 4: "the companies filter preset to failed send state").
7. Headline company count answers 503 when the classification is unreadable; the two separate counts answer null (brief item 3; addendum 6.1 "counts: null, never a false zero"; existing semantics at `adminKpiDbReads.ts:39-58`).
8. Dashboard counts are link rows by state; a company sent through two integrations counts twice (addendum 6.2 names the counts, not a de-duplication rule).
9. An export row whose id has no company record reads `standard` when the classification read succeeds (addendum 6.1: only intake companies never accepted are hidden).
10. The badge shows the most recent transfer when a company has more than one link (addendum 6.2 "Intake badge with the partner display name").
11. No client page renders the deal statistics, so the label travels in the JSON as `companiesBasis` and `companiesGuidanceKey` (agreed with the lead).
12. Activity `action` and `reasonCode`, and a held operation's `holdReason`, are shown as recorded because they are open vocabularies; actor and outcome have seeded names. The lead may want Group A's reason messages to feed those cells.
13. The guide states limits as code constants only (300 seconds, 3 resends, 5 co-founders, 2 MB and 8 MB, 500 items, 90 days) and says Capavate sets the rest.

## 7. Proposed copy for the lead to accept or change

- The admin guidance records of the seed (243), in particular `batches.partial`, `held.partial` and the ten `state.actor_*` and `state.outcome_*` names added after Group A's confirmation.
- The purpose sentence of the page meta line in section 2.
- The descriptive sentences in the OpenAPI document (info description, header descriptions, the Refusal description).
- The whole partner guide.

## 8. Not done, and open points

- The nav entry, the route, the page meta line, the OpenAPI registration and every pin move are the lead's (sections 2 and 3).
- `drop:restyle:wave` could not be run as written from a worktree (section 4).
- Integration tests against Group A's routes and Group B's `companyVisibility.ts` are the lead's. Read-only checks I made, none committed: the document builds from the real route arrays of both groups (7 paths); Group A's reason map is my 33 codes plus `OPERATION_REFUSED` and `KEY_REVOKED`, with the statuses the guide prints; the four signing vectors verify with Group A's `verifySignature` (accepted at the signed time and at 299 and 300 seconds after it, refused at 301 seconds either side) and the three vector bodies parse with Group B's request schemas (`gates/signing_vectors_against_group_a_and_b.txt`, Group A at `52127e8c`, Group B at `de2150a5`); the adapter compiles against Group B's real file.
- The transport answers `INTEGRATION_INACTIVE` for `/openapi.json` on an inactive integration, since only `/status` is allowed then. The guide does not promise otherwise.
- The signing vectors print an example signing secret (bytes 00 to 1f) and key id. They are published-vector examples, no server accepts them, and the guide says so. I flag it against the rule that no credential is written anywhere.
- The guide documents `OPERATION_REFUSED` and `KEY_REVOKED`, which are in Group A's map and not in the W1_INTERFACES section 2 list.
- `client/src/lib/guidanceWizardKeys.apiW1.generated.ts` is generated as the build requires. Its set is empty, because no wizard page uses these keys, and `guidanceWizard.ts` does not import it. The generated header comment says that `guidanceWizard.ts` unions the set, which is the wording the build writes for every wave and is not true of this file unless the lead adds the import.
- `VISIBILITY_UNAVAILABLE` is in the partner reason list although a partner request does not normally receive it; the guide says that.

Decisions of the lead on this report (message after `a98c8f28`): the removal of the stale tenant-scope baseline entry is confirmed; the lead runs the official restyle gate on the integration tree; the example vector secret is accepted and recorded as an assumption; the proposed copy goes on the owner-confirmation list after the lead's read.

## 9. The profile notice on the founder's Company page (added after the first report)

Asked for by the lead after `a98c8f28`. Commit `9a328750`.

### What was built

| File | What it is |
|---|---|
| `client/src/components/founder/PartnerIntakeProfileNotice.tsx` (new) | `PartnerIntakeProfileNotice({ companyId })`. Reads Group B's `GET /api/companies/:id/partner-intake-notice` and shows the guidance record `partner_intake.profile.notice`: the title "Set up by {partner}" and the sentence with the partner name, the date and the list of form choices. Same box as the membership notice (`MembershipNoticeCard`): bordered, `role="status"`, neutral tone. Also exports `partnerIntakeProfileNoticePath` and `partnerIntakeProfileNoticeSlots`. |
| `client/src/pages/founder/Company.tsx` (modified) | Two lines inserted, listed below. |
| `client/src/components/founder/__tests__/api_w1_c_profile_notice_dom.test.tsx` (new) | 32 tests of the component. |
| `client/src/pages/founder/__tests__/api_w1_c_company_profile_notice_dom.test.tsx` (new) | 2 tests that mount the actual Company page. |

No route, table, scope, event or guidance key is added. The seed is unchanged (254 rows, same sha256).

How it behaves:

- Where: the first thing in the page body of the Company page (routes `/founder/company` and `/company-profile`), above the stepper card, so "Review the details below" is true. Not in the early-return branches of the page (no company, loading, load error).
- Facts: `partnerName` as answered; `setUpAt` printed with Group B's `partnerIntakeDate` (a UTC calendar date such as "14 January 2027"); `pendingChoices` turned into words by Group B's `partnerIntakeFormChoices`, which prints them in the order of the form whatever order the answer has and leaves out a name it does not know.
- Wording: the approved record when there is one, otherwise Group B's constant `PARTNER_INTAKE_PROFILE_NOTICE` from `shared/partnerIntakeGuidance.ts`. The record is seeded as a draft, so a founder reads the seeded wording until the owner approves it. No sentence lives in the component. Guidance is read with audience founder and only once the facts are known, so a company with no notice makes no guidance request.
- Nothing is rendered, not even a wrapper element, unless the answer is a 200 that says `ok: true` and gives a non-empty partner name, a readable date and at least one known form choice. That covers 404 (not an intake company, not yet taken over, not a member, unknown id), 401, 503, any other failure, the pending read, and an answer of another shape.
- Dismissal: one button. It stores today's local date in `localStorage` under `capavate.partnerIntakeProfileNotice.dismissedOn.<company id>` and nothing else (no partner name, date or choice). The notice stays hidden for that calendar day in that browser and returns the next day. A dismissal for one company does not hide another's.

### Changes to existing code, old to new

`client/src/pages/founder/Company.tsx`, insert only, nothing moved, wrapped, reordered or deleted, no existing copy or expression changed:

- after the `MaPrivacyConsent` import: `import { PartnerIntakeProfileNotice } from "@/components/founder/PartnerIntakeProfileNotice";` (with a trailing comment naming the addendum section)
- in `CompanyWizard`, directly after `<PageBody>` and before the "Stepper / progress" comment: `<PartnerIntakeProfileNotice companyId={profile.id} />`

### Tests and gates

Logs under `mspv/evidence/api/w1c/gates/`, all named `profile_notice_*`. The tests were run again at commit `9a328750` and that run is the log kept; the other gates were run on the working tree that became `9a328750`, with no edit in between.

| Gate | Result |
|---|---|
| The two new test files (`profile_notice_tests.log`) | 34 tests pass (32 and 2). Run with Group B's `shared/partnerIntakeGuidance.ts` and `server/lib/partnerIntake/companyVisibility.ts` (api/w1b at `a198390f`) placed temporarily and removed afterwards; neither is in any commit of mine. |
| The five existing tests that read or render `Company.tsx`, same run | `s3_profile_save_safety.test.tsx` 6 pass; `w60_company_scope_enabled.test.tsx` 9 pass; `w218_cookie_disclosure_and_terms_link_dom.test.tsx` 28 pass; `v2413_groupB_fixes.test.ts` 26 pass, 1 fails at `:164` (`expected '/**\n * Sprint 8 — Founder Company Pr…' to contain 'L-005 fix v23.4.13'`), which fails at the base too (the base `Company.tsx` does not contain that marker); `server/__tests__/sprint19_routes.test.ts` 29 pass, 1 fails at `:328` (`defect 19 — Rounds.tsx has divide-by-zero guard`, `expected … to match /r\.targetAmount > 0/`), which reads `client/src/pages/founder/Rounds.tsx`, a file with no difference from the base. Its Company.tsx check ("defect 7") passes. |
| `mspv_w1_20_membership_notice_dom.test.tsx`, same run | 9 pass (I import `localDayKey` from that component; it is not edited). |
| tsc, this worktree alone (`profile_notice_tsc_delta.txt`) | `baseline=705 candidate=708`, three errors in files I changed, all the same kind: Group B's two files are absent here. `PartnerIntakeProfileNotice.tsx(23,92)` and `api_w1_c_profile_notice_dom.test.tsx(37,47)`: `TS2307 Cannot find module '@shared/partnerIntakeGuidance'`; `adminVisibilityAdapter.ts(21,36)`: `TS2307 Cannot find module './companyVisibility'` (already reported in section 4). |
| tsc with Group B's two files placed temporarily (`profile_notice_tsc_delta_with_group_b_files.txt`) | `baseline=705 candidate=705`. The tool prints "ADDED x3" and "REMOVED x3" for `Company.tsx`: these are the three errors that file has at the base (lines 1316, 1320, 1325, now 1318, 1322, 1327 because of the two inserted lines). tsc prints their long union type with different members elided in this run, so the tool reads the text as different. Count in that file: 3 at base, 3 now. |
| Silent drop guard (`profile_notice_guard_floor.log`) | `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)`. The insertion register still has the one Dashboard line; the page body of `Company.tsx` is not a container the guard records, so the insert is listed here instead. |
| Restyle wave, substitute as in section 4 (`profile_notice_restyle_wave_own_tree.log`, `profile_notice_restyle_baseline_diff_vs_base.txt`) | Wave delta: 0 disappearances, 0 per-file decreases, 590 additions (581 before), 0 suppressions, the same 4 base dead controls. Baseline diff: 2,265 finding lines, 0 lines differ from the Wave 6 final log. Still a substitute; the lead runs the official gate. |
| `npm run reachability` (`profile_notice_reachability.log`) | 132, as before. The only differences from `reachability.log` are two existing findings in `Company.tsx` whose line numbers moved down by two. The new component is mounted by the page, so it adds none. |
| `lint:internal-language-fence`, `lint:date-only-render-fence`, `lint:prohibition-fence` | 63 in 28 files, 9 in 8 files, and the prohibition list: no line differs from the logs of section 4. |
| `npm run sacred` | Exit 0. |

Not rerun for this item: `lint:money-exponent-fence`, `lint:tenant-scope-fence`, `lint:schema-path-parity`, `migration:chain` and the guidance seed verify. The change is two client files and two tests; it touches no server file, no SQL and no seed input.

Group C tests now: 12 files, 224 tests (190 of section 1, run at `b3d55fe9` and not rerun; 34 here).

### Pins

None needs moving. No existing test fails because of this change.

### Consequences in this worktree until Group B is merged

`Company.tsx` now imports a component that imports `@shared/partnerIntakeGuidance`. In this worktree alone, the tests that import the page or the component fail to load with "Failed to resolve import": my two new files and `s3_profile_save_safety.test.tsx`, the only existing test that imports the Company page (searched under `client/src` and `server`). The other four named tests read the file as text and are not affected. This is the same dependency as `companyVisibility` and resolves when C is merged after B.

I told the lead earlier that my test would use a stand-in for Group B's module. That is not what is built: the bundler resolves the import before a mock applies, so a stand-in cannot load. The test uses Group B's real file and asserts that its constant has the same title and body as my seed item.

### Assumptions and decisions, each with what it rests on

1. Dismissible, in the membership notice pattern (addendum 4.7, `API_PREFLIGHT_R2_ADDENDUM.md:210` "Profile notice (dismissible, Company page)"; the lead withdrew "dismiss-free").
2. Nothing is rendered when the list is empty, the partner name is empty or the date is unreadable (the lead's decision "5a", recorded by the lead as an amendment).
3. `pendingChoices` are field names converted with `partnerIntakeFormChoices`; `setUpAt` is an ISO instant printed with `partnerIntakeDate` (the lead's decisions 3 and 4; Group B's route at `50514fe7`).
4. The route is `/api/companies/:id/partner-intake-notice`, equal to Group B's `PARTNER_INTAKE_NOTICE_PATH` (`server/lib/partnerIntake/profileNoticeRoutes.ts:35`). My component holds its own copy of the path, because a client file cannot import a server file; the component test asserts the exact string.
5. I require `ok: true` in the answer as part of "well-formed" (Group B's 200 shape carries it).
6. Not yet confirmed by the lead: the dismiss button's label is the existing approved record `membership.notice.dismiss` ("Hide until tomorrow", seeded by migration 0278, `scripts/guidance/seed_inputs/wave1/items/W1-20.json`), with that seeded title as the structural fallback, as the membership notice itself does. It says what this button does, and it avoids a new record. The alternative is a new record of this notice's own, which needs a constant from Group B and one more seed row.
7. Local calendar day for dismissal, reusing `localDayKey` exported by `MembershipNoticeBanner.tsx` (the pattern the lead named).

### Open point for the lead

Group B's route answers `pendingChoices` as recorded when the company was set up; it does not read the profile form (`profileNoticeRoutes.ts:21-22`: "a choice the founder has since made stays in the list; the notice is dismissible"). Two consequences for what a founder sees:

- The sentence says "These form choices are still to make" and can name a choice the founder has already made.
- The list never becomes empty, so for a company that had any open choice the notice returns every day, for good, however complete the profile is. The lead's wording "reappears the next day while choices remain" is met only in the sense that the server keeps listing them.

Nothing in my component can tell a made choice from an open one. If the notice should stop, the route needs to drop a choice once the form holds it, or the dismissal needs to be permanent after some point. I have built what was specified and flag it rather than choose.

Group B's seeded wording was checked again at `a198390f`: all 11 founder constants equal my seed items.

Decisions of the lead on section 9 (message after `08dafd94`): the dismiss label reuses `membership.notice.dismiss`, no new record; the open point was fixed on Group B's side, the route now leaves out a choice once the saved form holds it, so the empty list ends the notice.

## 10. Post-build fold: the notice is read again after a confirmed save (review finding A-SF-02, AM-API-19)

Worktree `api_w1c_fix`, branch `api/w1c-fix`, from api/lead `d59660da` (all three groups merged, with the lead wiring). Commits `bc932d3e` (the fix and three tests) and `b2474e5f` (one more test, no product change).

The finding (`mspv/reviews/api/w1_postbuild/REVIEW_A_code_conformance.md`, A-SF-02): the route drops a saved choice, but the page kept the earlier answer, so a founder who saved the last choice still read it as still to make until leaving the page.

### Change to existing code, old to new

`client/src/pages/founder/Company.tsx`, the `persisted` callback of the profile save queue. One line inserted after the last existing invalidation; no line changed, moved or removed.

- old, lines 325 to 326: `queryClient.invalidateQueries({ queryKey: ["/api/rounds"] });` then `},`
- new, lines 325 to 327: `queryClient.invalidateQueries({ queryKey: ["/api/rounds"] });` then `queryClient.invalidateQueries({ queryKey: ["/api/companies", companyId, "partner-intake-notice"] });` (with a trailing comment) then `},`

`companyId` is the callback's own argument, the company the save was sent for. The callback runs only after the server has confirmed the save (`send` throws unless the answer carries the same company id). The key is the one the notice reads under (`PartnerIntakeProfileNotice.tsx:64`); the existing `["/api/companies", companyId, "profile"]` invalidation does not match it, since the third element differs.

The key is written out in both files rather than shared through an export, to keep the page change to one inserted line. The new page test is what holds the two together: if either key changes alone, the test fails.

### Test

`client/src/pages/founder/__tests__/api_w1_c_company_profile_notice_dom.test.tsx` (my own file from section 9): 4 tests added, now 6. The actual Company page is mounted; the save goes through the page's own date of incorporation field and "save draft" button; the stubbed notice route answers as the server does, leaving out `company.foundedYear` once the saved form holds a date.

1. Two choices listed ("industry and date of incorporation"). The founder saves a date. The PATCH carries only `{ contact: { dateOfIncorporation } }`, the notice is read a second time, and the sentence ends "industry." The company name field is the same element as before, so the page was not left or mounted again.
2. One choice listed. The founder saves it. The notice goes, and the stepper card is first in the page body again.
3. The save is confirmed but the read that follows is answered 503. The notice is withdrawn, not left saying what was last read (the component shows nothing unless the latest read succeeded).
4. The save is answered 400. The notice is not read again and the sentence is unchanged.

Before the fix (`gates/fold_a_sf_02_tests_before_fix.log`, on `d59660da` with only the test added): tests 1 and 2 fail at the sentence assertion, after the PATCH assertion has passed; the 400 test and the two earlier tests pass. This shows the tests detect the defect. Test 3 was written after the fix and has no before-fix run.

### Results

Logs under `mspv/evidence/api/w1c/gates/`, named `fold_a_sf_02_*`. All run through `mspv/tools/slot.sh` where vitest, tsc or the guard is involved, The tests and tsc were run at commit `b2474e5f`; the guard, sacred and the fence were run on the working tree that became `bc932d3e` (the later commit adds one test and nothing else).

| Run | Result |
|---|---|
| `api_w1_c_company_profile_notice_dom.test.tsx` | 6 pass |
| `api_w1_c_profile_notice_dom.test.tsx` | 32 pass |
| `s3_profile_save_safety.test.tsx` | 6 pass |
| `w60_company_scope_enabled.test.tsx` | 9 pass |
| `w218_cookie_disclosure_and_terms_link_dom.test.tsx` | 28 pass |
| `v2413_groupB_fixes.test.ts` | 26 pass, 1 fails at `:164` (`to contain 'L-005 fix v23.4.13'`), the same failure as in section 9, red at the base |
| `server/__tests__/sprint19_routes.test.ts` | 29 pass, 1 fails at `:328` (`defect 19 — Rounds.tsx has divide-by-zero guard`), the same failure as in section 9, not caused by this change |
| `mspv_w1_20_membership_notice_dom.test.tsx` | 9 pass |
| Total | 8 files, 145 pass, 2 fail (the two above) |
| tsc (`fold_a_sf_02_tsc_delta.txt`), against `mspv/evidence/api/lead/w1/tsc_after_wiring.log` | `baseline=705 candidate=705 … added_in_changed_files=0`. The 20 added and 20 removed are in files I did not change and the tool marks each as message elision noise. `Company.tsx` keeps its three base errors, one line lower. |
| Silent drop guard (`fold_a_sf_02_guard_floor.log`) | `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)`. Insertion register: three lines, none from this change (the Dashboard line of section 1 and two `Redeem.tsx` lines that were already in the integrated tree). |
| `npm run sacred` | `SACRED OK: 48/48`, exit 0 |
| `lint:internal-language-fence` | 63 in 28 files, as before |

Not rerun: restyle, reachability and the other fences. The change is one statement in a callback, not JSX, plus tests in a test file.

### Pins

None needs moving. No existing test fails because of this change.

### Assumptions

1. "After a confirmed save" means the queue's `persisted` callback, the place the finding names (`Company.tsx:318-325` at `d59660da`).
2. Invalidation alone is enough: the notice is mounted on the page, so an invalidated query is read again at once. No change to the component, its stale time or the query defaults.
3. A read that fails after a save withdraws the notice until a later read succeeds. This is what the component already did (it renders only when the latest read succeeded) and is the fail-closed reading of "zero render when the fetch fails"; test 3 holds it. No change was needed for it.


## 11. Post-build folds from review B and review C (AM-API-23, 25, 26, 30, 31, 34, 35, 36, 38)

Worktree `/home/user/workspace/build/api_w1c_fix`, branch `api/w1c-fix`, on top of `c6cd072e` (section 10). One commit per item; the generated seed files are committed once, in `7eb21aa8`, after the last item. Final code and seed head: `7eb21aa8`; the commit that adds this section and the gate logs follows it and changes nothing else. Every source commit carries its seed inputs and tests.

| Commit | Item |
|---|---|
| `46f040ac` | Review C question 4 (AM-API-25): the reason hint |
| `2e1edced` | Review C question 1 (AM-API-26): held operations on the section card and the integration Overview |
| `236fb179` | Signing authority in the environment panel (AM-API-23) |
| `1a4d819a` | B-SF-04 (AM-API-34): the two reason codes join the list |
| `d618e863` | B-SF-06 (AM-API-36): the Redeem loading line |
| `0011fd07` | B-SF-06 (AM-API-36): the Team role labels |
| `363c4d0e` | PIN MOVES (lead to review): one assertion |
| `e8423aaa` | B-SF-05 (AM-API-35): plain names, held company name and reference, nine refusals, key expiry |
| `b249dabd` | B-SF-01 (AM-API-31): failed co-founder emails |
| `78557155` | B-SF-07 items 5, 7, 10, 11 (AM-API-38); item 6 went in with `b249dabd` |
| `275f78b9` | Merge of Group B's final head `88b561dd` (code head `fc5246fd`) |
| `1b5a1e2d` | B-MF-04 (AM-API-30): the profile notice, and B-SF-07 items 1 to 4 reseeded from Group B's constants |
| `9da01805` | AM-API-35 after the merge: a plain name for the action Group B's fold added |
| `7eb21aa8` | The 0306 seed rebuilt once |

### 11.1 What was built, item by item

**Reason hint (AM-API-25).** `ReasonDialog.tsx`, the one component behind every reason field of these pages, shows the record `partner_intake.admin.reason_hint` beneath the field (`<tid>-reason-hint`) and names it as the field's description (`aria-describedby`). Insert only: one `useId`, one attribute, one paragraph.

**Held operations count (AM-API-26).** `OverviewCard.tsx` and `OverviewTab.tsx` show "Held operations: N" with a guidance line beneath (`overview.held`, `integration.held`). The count is the `total` of the existing held operations read (`GET …/integrations/:id/operations?state=held`, the read the Held operations tab makes). No new route. The section card makes one such read per integration and shows a figure only when the integration list answered is the whole list and every read answered; otherwise it reads "Not available", never zero. Helpers `heldOperationsPath` and `listTotal` in `api.ts`; `everyIntegrationId` and `heldOperationsTotal` in `OverviewCard.tsx`.

**Signing authority (AM-API-23).** `EnvironmentState` gains optional `authorityConfigured` and `authority`. The environment panel shows "Signing authority: <host>" when the server says it is set, "Signing authority: Not configured" when the server says it is not, and "Not available" when the server said neither (an answer without the fields). The operator step of addendum section 13 is the guidance line beneath (`environment.authority`).

**Reason codes (AM-API-34).** `PARTNER_API_REASON_CODES` in `openapi.ts` gains `OPERATION_REFUSED` and `KEY_REVOKED` at its end, the order the served document already printed them, so the document does not change. The builder still refuses a code named twice. The tests build the document from error lists as the route arrays now give them.

**Redeem page (AM-API-36).** The loading line reads "Checking your invitation" for every kind of invitation. The Team role row shows a label through `teamRoleLabel` and `TEAM_ROLE_LABELS` in `IntakeRedeemBlocks.tsx`: owner Founder, co_founder Co-founder, admin Administrator, member Team member, viewer Viewer; a role the page does not know, or none, reads Team member.

**Plain names, held company, refusals, key expiry (AM-API-35).**
- `copy.ts`: `storedPart(stored)` (lower case, every run of other characters one underscore) and `storedName(c, key, stored)` (the record's body, or the stored value when no record exists).
- `ActivityTab.tsx`: the action cell reads `state.action_<part>` (`api-admin-activity-action-<id>`).
- `HeldOperationsTab.tsx`: the operation reads `state.operation_<part>`, the hold reason `state.hold_<part>`; the company cell shows the company name and "External reference: <the partner's id>" when the server sent them as non-empty strings, and always the Capavate id. `HeldOperation` gains optional `companyName` and `externalRef` (Group A's names at `70dfa6cd`).
- `OverviewTab.tsx`: the mail mode reads `state.mail_<part>`.
- `KeysTab.tsx`: the expiry day is sent as `23:59:59.999Z` of the day chosen, and a day that has already ended in UTC is refused before anything is sent (`keys.expiry_past`). Exported `keyExpiryInstant` and `expiryDayHasEnded`.
- Seed: 44 name records (27 actions, 3 operations, 10 hold reasons, 4 mail modes; the 27th action came with `9da01805`, below), `keys.expiry_past`, and the nine refusal records that had none: `reason_required`, `agreement_version_unchanged`, `status_change_not_allowed`, `integration_exists`, `active_key_limit`, `key_not_pending`, `key_already_revoked`, `operation_not_held`, `reconcile_instead`.
- A static test reads the server source and fails when an action, an operation, a hold reason, a mail mode or an admin refusal code the server can write has no record.

**Failed co-founder emails (AM-API-31).** `api.ts`: `IntakeCompanyRow.failedCofounderSends`, `failedCofounderSends(row)` (a non-negative whole number, else null) and `hasFailedSend(row)` (the founder's invitation is marked failed, or at least one co-founder email is). `CompaniesTab.tsx`: the Failed sends tab lists, and Send again is offered on, every company with a failed send; beneath the invitation state a line "Co-founder emails failed: N" is shown when N is not zero, and "Not available" when the server did not answer a count. The seed record `refusal.not_resendable`, which no admin route answers, is replaced by `refusal.nothing_to_retry` with the review's wording. `ReasonDialog` code is unchanged: a seeded record for the refusal code is shown; a refusal with no seeded record shows the general sentence and the server's own `message`.

**Copy items (AM-API-38).** Items 5, 7, 10 and 11 of the B-SF-07 table, listed in 11.3. Item 6 is the `nothing_to_retry` record above.

**Profile notice (AM-API-30).** `client/src/components/founder/PartnerIntakeProfileNotice.tsx`, built against Group B's real answer and constants after the merge `275f78b9`.
- The answer type gains `needsReview: boolean` (`server/lib/partnerIntake/profileNoticeRoutes.ts:71`, true until the Company profile form is saved after the founder took the company).
- The notice is shown when the partner name and the date are readable, `pendingChoices` is a list, and either `needsReview` is `true` or at least one form choice is left. Before, it was shown only while a form choice was left, so a company whose details all arrived from the partner never saw it.
- The title and the first paragraph come from `partner_intake.profile.notice` with the partner and the date filled in. The form choices are a second paragraph (`partner-intake-profile-notice-choices`) from the body of the new record `partner_intake.profile.notice_choices`, rendered only when at least one choice is left. One inserted paragraph; the title, the first paragraph, the dismiss button and their order are unchanged.
- A helper `worded(approved, seeded, facts)` returns the approved wording with its facts filled in, or the seeded constant when there is no approved wording or when the approved wording still names a fact the notice does not fill. So a sentence with a gap is never shown.
- Dismissal for the day is unchanged. There is no other control: the first saved form ends the notice (lead decision).
- Tests: `api_w1_c_profile_notice_dom.test.tsx` (49 tests) and `api_w1_c_company_profile_notice_dom.test.tsx` (8 tests), the two files Group B listed as expected red, rewritten for the two-paragraph notice. One test holds `API1-01.json` equal to Group B's `PARTNER_INTAKE_GUIDANCE_SEEDS` key by key, title and body, in order. Run against the component as it was before this commit, 22 of the 57 fail (16 and 6): `gates/review_b_item4_tests_before_fix.log`.

**The action Group B's fold added (AM-API-35, `9da01805`).** After the merge the static test failed, as it is built to, on two things Group B's fold added to the server: the action `cofounder.expire` (`server/lib/partnerIntake/expiryJob.ts:218`) and a seventeenth admin refusal code, `NOTHING_TO_RETRY`. The action gets the record `state.action_cofounder_expire`, "Co-founder invitation expired"; the refusal already had its record (`refusal.nothing_to_retry`, `b249dabd`). The test's action list is now 23 server actions and its refusal count 17.

### 11.2 Seed records

Added: `reason_hint`, `overview.held`, `integration.held`, `environment.authority`, `environment.authority_missing`, `keys.expiry_past`, `companies.cofounder_failed`, `refusal.nothing_to_retry`, the nine refusal records (17 refusal records in all, one for each of the 17 admin refusal codes), the 44 name records, and in the founder item `partner_intake.consent.cofounders` and `partner_intake.profile.notice_choices`. Removed: `refusal.not_resendable` (renamed, see 11.3). All under `partner_intake.admin.` except the founder records of `API1-01.json`.

The 44 name records, each a plain sentence with no title:

| Record (under `partner_intake.admin.state.`) | Wording |
|---|---|
| `action_intake_partner_create` | Add partner |
| `action_intake_partner_update` | Edit partner details |
| `action_intake_partner_agreement` | Record agreement |
| `action_intake_partner_status` | Change partner status |
| `action_environment_lock` | Confirm environment |
| `action_integration_create` | Create integration |
| `action_integration_update` | Edit integration settings |
| `action_integration_status` | Change integration status |
| `action_key_issue` | Issue key |
| `action_key_activate` | Activate key |
| `action_key_revoke` | Revoke key |
| `action_operation_reconcile` | Reconcile held operation |
| `action_operation_refuse` | Refuse held operation |
| `action_admin_company_retry_send` | Send failed email again |
| `action_company_create` | Send a company |
| `action_company_batch_reserve` | Send a batch of companies |
| `action_invitation_resend` | Ask for the invitation again |
| `action_invitation_send` | Send invitation email |
| `action_company_claim` | Founder first sign-in |
| `action_cofounder_claim` | Co-founder first sign-in |
| `action_company_expire` | Invitation expired |
| `action_cofounder_expire` | Co-founder invitation expired |
| `action_company_decline` | Invitation declined |
| `action_get_request` | Read request |
| `action_post_request` | Write request |
| `action_unknown` | Not recorded |
| `action_redacted` | Left out for privacy |
| `operation_post_companies` | Send a company |
| `operation_post_companies_id_resend_invitation` | Ask for the invitation again |
| `operation_post_company_batches` | Send a batch of companies |
| `hold_answer_not_stored`, `hold_response_not_stored` | The answer could not be saved |
| `hold_link_unreadable` | The company record could not be read |
| `hold_payload_unreadable` | The sent details could not be read |
| `hold_item_failed` | The company could not be finished |
| `hold_held` | No reason was recorded |
| `hold_partner_api_unavailable` | The service was not available |
| `hold_partner_api_mail_mode` | Email could not be sent from this server |
| `hold_partner_api_config_missing` | A required setting was missing |
| `hold_visibility_unavailable` | Visibility could not be confirmed |
| `mail_smtp` | Real delivery |
| `mail_dry_run` | Dry run, nothing is sent |
| `mail_console` | Server log only, nothing is sent |
| `mail_unknown` | Not known |

New records with a sentence of their own:

| Record | Title | Body |
|---|---|---|
| `reason_hint` | none | Write the operational reason only. Do not type a founder's name, email address or any other personal detail; reasons are kept on the record and shown in Activity. |
| `overview.held` | Held operations | Requests held across every integration. A held operation keeps the details the partner sent until an admin reconciles or refuses it. Open the integration and decide each one on its Held operations tab, so that nothing is left waiting. |
| `integration.held` | Held operations | Requests of this integration that are held. A held operation keeps the details the partner sent until you reconcile or refuse it. Decide each one on the Held operations tab, so that nothing is left waiting. |
| `environment.authority` | Signing authority | The host name partners sign their requests for. The operator sets it on this server to the address partners call, for example capavate.com. When it is not set, the site address is used if it starts with https. Without it every signed request is answered as unavailable. Ask the operator to set it and restart the server, then reload this page. |
| `environment.authority_missing` | none | Not configured |
| `keys.expiry_past` | none | That day has already ended in UTC time. Choose today or a later day, or leave the date empty. |
| `companies.cofounder_failed` | none | Co-founder emails failed |
| `refusal.reason_required` | A reason is needed | Write a reason of 3 to 500 characters for this change, then save again. |
| `refusal.agreement_version_unchanged` | This agreement version is already recorded | The version you typed is the one already on record. Type the version of the new agreement, then record it again. |
| `refusal.status_change_not_allowed` | This status change is not allowed | The status cannot go from where it is now to the one you chose. Reload the page to see the current status and the changes it allows. |
| `refusal.integration_exists` | This partner already has an integration here | A partner has one integration in each environment, and this one already exists. Open it from the partner's page instead of creating another. |
| `refusal.active_key_limit` | The most active keys are already in use | This integration already has as many active keys as it may have. Revoke a key that is no longer needed, then activate this one. |
| `refusal.key_not_pending` | This key is not waiting for activation | Only a pending key can be activated. Reload the page to see the key's current status. |
| `refusal.key_already_revoked` | This key is already revoked | A revoked key stays revoked, so nothing more needs doing. Reload the page to see the key's current status. |
| `refusal.operation_not_held` | This operation is no longer held | Only a held operation can be reconciled or refused, and this one has already been decided. Reload the page to see what is still held. |
| `refusal.reconcile_instead` | A company was created for this operation | The company exists, so the operation cannot be refused. Choose Reconcile to complete it from the company record. |
| `refusal.nothing_to_retry` | There is no failed email to send again | Neither the founder invitation nor any co-founder invitation is currently marked as failed. Reload the page to see the latest delivery status. |

Founder records (`API1-01.json`, 13 records, Group B's constants in Group B's order; audience founder, kind notice, drafts until the owner approves them):

| Record | Title | Body |
|---|---|---|
| `partner_intake.consent.cofounders` (new) | Invitations to your co-founders | When you take over this account, Capavate sends an invitation in your name to each co-founder {partner} named, asking them to join {company}. |
| `partner_intake.profile.notice_choices` (new) | Form choices still to make | These form choices are still to make: {list}. |

The four changed founder bodies are in 11.3.

Seed build: `7eb21aa8`, built once from the final inputs. 316 rows (254 before these folds): 17 approved refusals, 286 approved admin operational records, 13 founder drafts. sha256 `14521e2fd25177d1250c1c138feb6b9d78331963bf246da50400a8920d7529f8` for `migrations/0306_mspv_api_w1_guidance_seed.sql` and its mirror `server/db/migrations/0306_mspv_api_w1_guidance_seed.sql`, which are identical. `verify_seed --wave apiW1` passes every check (`gates/review_b_verify_seed.log`): inputs, build, copies, applied and read back unchanged with 3,705 earlier rows untouched, and an approved, an edited and a retired draft preserved by a second application. By item file: API1-01 13, API1-02 104, API1-03 191, API1-04 8.

### 11.3 Every change to existing code and copy, old to new

Existing page, authorised expression changes (`client/src/pages/auth/Redeem.tsx`; nothing else in the file changed, nothing moved, wrapped or removed):

| Where | Old | New |
|---|---|---|
| `:35` (import) | `import { IntakeConsentBlock, IntakeInvitationEnded, intakeEndedTitle, type IntakeConsentBody, type IntakeRedeemView } from "@/components/partnerIntake/IntakeRedeemBlocks";` | the same with `teamRoleLabel` added after `intakeEndedTitle` |
| `:423` | `subtitle="Investor invitation"` | `subtitle="Checking your invitation"` |
| `:449` and `:575` | `value={inv.role ?? "member"}` | `value={teamRoleLabel(inv.role)}` |

Group C's own pages and components (expressions that changed; inserts are described in 11.1):

| Where | Old | New |
|---|---|---|
| `ActivityTab.tsx`, action cell | `<TableCell className="text-xs">{r.action}</TableCell>` | the same cell with a test id and `{named(`state.action_${storedPart(r.action)}`, r.action)}` |
| `ActivityTab.tsx`, `named` | `(c.has(k) ? c.b(k) : recorded)` | `storedName(c, k, recorded)` (the same rule, now shared) |
| `HeldOperationsTab.tsx`, operation cell | `{op.operation}` | `{storedName(c, `state.operation_${storedPart(op.operation)}`, op.operation)}` |
| `HeldOperationsTab.tsx`, hold reason cell | `{op.holdReason ?? c.b("common.not_available")}` | `{op.holdReason ? storedName(c, `state.hold_${storedPart(op.holdReason)}`, op.holdReason) : c.b("common.not_available")}` |
| `HeldOperationsTab.tsx`, company cell | `<TableCell className="font-mono text-xs">{op.companyId ?? c.b("common.none")}</TableCell>` | a cell with the name and the external reference when sent, then the id in the same monospace style |
| `OverviewTab.tsx`, mail mode | `… ? state.mailMode : c.b("common.not_available")` | `… ? storedName(c, `state.mail_${storedPart(state.mailMode)}`, state.mailMode) : c.b("common.not_available")` |
| `KeysTab.tsx`, expiry sent | `` `${expires}T00:00:00.000Z` `` | `keyExpiryInstant(expires)`, which is `` `${day}T23:59:59.999Z` `` |
| `KeysTab.tsx`, `issueProblem` | no check of the day | returns `keys.expiry_past` when `expiryDayHasEnded(expires, new Date())` |
| `CompaniesTab.tsx`, Failed sends filter | `r.invitationSendState === "failed"` | `hasFailedSend(r)` |
| `CompaniesTab.tsx`, Send again shown when | `r.invitationSendState === "failed"` | `hasFailedSend(r)` |
| `openapi.ts`, `PARTNER_API_REASON_CODES` | ends with `"VISIBILITY_UNAVAILABLE"` | ends with `"VISIBILITY_UNAVAILABLE", "OPERATION_REFUSED", "KEY_REVOKED"` |
| `PartnerIntakeProfileNotice.tsx`, `KEYS` | `[PARTNER_INTAKE_PROFILE_NOTICE.key, DISMISS_KEY]` | `[PARTNER_INTAKE_PROFILE_NOTICE.key, PARTNER_INTAKE_PROFILE_NOTICE_CHOICES.key, DISMISS_KEY]` |
| `PartnerIntakeProfileNotice.tsx`, `partnerIntakeProfileNoticeSlots` return | `partner && date && list ? { partner, date, list } : null` | `partner && date && (needsReview === true \|\| list) ? { partner, date, list } : null` |
| `PartnerIntakeProfileNotice.tsx`, title | `interpolate(record?.title ?? PARTNER_INTAKE_PROFILE_NOTICE.title, slots)` | `worded(record?.title, PARTNER_INTAKE_PROFILE_NOTICE.title, facts)`, with `facts = { partner, date }` |
| `PartnerIntakeProfileNotice.tsx`, first paragraph | `interpolate(record?.body ?? PARTNER_INTAKE_PROFILE_NOTICE.body, slots)` | `worded(record?.body, PARTNER_INTAKE_PROFILE_NOTICE.body, facts)` |
| `api_w1_c_copy_static.test.ts` | 22 server actions, 16 admin refusal codes | 23 server actions (`cofounder.expire` added), 17 admin refusal codes |

Copy, old to new:

| Where | Old | New |
|---|---|---|
| `keys.expires` body | Optional. The key stops working when this day begins, in UTC time. Leave it empty for no expiry. | Optional. The key works until the end of this day, in UTC time. Leave it empty for no expiry. |
| `held.company` title | Company id | Company |
| `held.company` body | The company the request created, when one exists. | The company the request created, when one exists: its name and the partner's own id for it where Capavate keeps them, and its Capavate id. |
| `companies.send` body | Owed: waiting to be sent. Handed off: given to the mail server. Failed: not sent after ten attempts. Cancelled: no longer needed. | The founder's invitation. Owed: waiting to be sent. Handed off: given to the mail server. Failed: not sent after ten attempts. Cancelled: no longer needed. Co-founder emails failed, when shown beneath it, is how many co-founder invitations were not sent. |
| `companies.retry_send` body | Puts a failed invitation back in the queue. The mail job tries again within a minute. | Puts every failed invitation email of this company, the founder's and any co-founder's, back in the queue. The mail job tries again within a minute. |
| `failed_sends.list` body | Invitations that could not be sent after ten attempts, or that have no invitation wording to send. Correct the cause, for example the mail settings or the wording under Guidance, then choose Send again. | Companies with an invitation email, the founder's or a co-founder's, that could not be sent after ten attempts or that has no invitation wording to send. Correct the cause, for example the mail settings or the wording under Guidance, then choose Send again. |
| `refusal.not_resendable` (key) | `partner_intake.admin.refusal.not_resendable` | `partner_intake.admin.refusal.nothing_to_retry`, with the title and body in 11.2 (B-SF-07 item 6) |
| `deal_statistics.companies` body (item 5) | Companies whose founder has signed in at least once. Companies a partner sent that are still awaiting first sign-in are not counted. | Active companies on Capavate, excluding partner-referred companies whose founder has not yet claimed the account. |
| `partner.agreement_sha256` title (item 7) | SHA-256 of the signed file | File fingerprint (SHA-256) of the signed agreement |
| `partner.agreement_sha256` body (item 7) | The 64-character fingerprint of the signed file, so the exact document can be proved later. Compute it on the file you keep, then paste it here. | The 64-character digital fingerprint of the signed PDF you keep on file, used to prove which document was signed. On Mac run shasum -a 256 <file>; on Windows run certutil -hashfile <file> SHA256; then paste the 64 characters here. |
| `openapi.ts:69`, signing description (item 10) | …(a POST may not carry a query string); for a GET it is the `name=value` pairs exactly as sent, sorted bytewise and joined by `&`. | …(a POST may not carry a query string). GET requests are not signed. |
| `PARTNER_API_GUIDE.md:289` (item 11) | how many co-founders were recorded. They are invited only after the founder has signed in | how many co-founders were recorded. They are invited only after the founder has signed in, and their invitations share the same `claimDeadlineAt` |
| `partner_intake.email.claim_invitation` body, deadline sentence (item 1) | After that date the link stops working, and you can ask {partner} to send it again. | After that date the link expires, and you will need to ask {partner} to submit a new setup request for your company. |
| `partner_intake.consent.linkage_status` body (item 2) | I agree that {partner} can see that {company} is on Capavate and whether its membership is active. … | I agree that {partner} can see whether I have claimed {company} on Capavate, its onboarding status and claim date, and whether its membership is active. {partner} cannot see anything about rounds, the cap table, investors or documents. |
| `partner_intake.claim.ended` body (item 3) | …so the link no longer opens an account. Ask {partner} to send it again. | This invitation from {partner} has ended, so this link no longer opens an account. Ask {partner} to submit a new setup for your company, or create your own Capavate account directly. |
| `partner_intake.profile.notice` body (item 4) | {partner} set up this company on Capavate on {date}. Review the details below and change anything that is not right. These form choices are still to make: {list}. | {partner} entered the initial details for this company on {date}. Please review the profile below and update anything that needs changing. |
| `scripts/guidance/seed_inputs/api_w1/README.md`, API1-01 line | the earlier description of the founder item | the same line naming the two new records |

The four founder bodies are Group B's constants word for word; the test named in 11.1 holds them equal.

Tests of mine whose rules changed (each is my own test, none is a pin):
- `api_w1_c_copy_static.test.ts`: a record key with no group is recognised (`reason_hint`); the copy standard allows `<file>` in the one record `partner.agreement_sha256` (list `COMMAND_RECORDS`), with a test that no other record holds an angle bracket; the list of record name prefixes built from stored values gains `state.action_`, `state.hold_`, `state.mail_`, `state.operation_`.
- The harness fixtures now use values the server really writes (`POST /companies`, `ANSWER_NOT_STORED`, `company.create`) instead of made-up ones.

### 11.4 Pins

One assertion moved, on the lead's decision, in its own commit `363c4d0e` titled "PIN MOVES (lead to review)":

`client/src/pages/auth/__tests__/slide13b_a0_team_redeem_dom.test.tsx:189`, in "new team form says company/team, not round, and retains signup + terms":
- old: `expect(screen.getByTestId("row-team-role").textContent).toContain("owner");`
- new: `expect(screen.getByTestId("row-team-role").textContent).toContain("Founder");`

No other existing test fails because of these changes.

Restyle floor entries in `client/src/pages/auth/Redeem.tsx` (the lead asked for the entries the subtitle change moves; what the detector shows is this):
- The subtitle change moves no floor entry. The detector records an attribute only when its value is an expression; `subtitle="Investor invitation"` was a plain string. The two `AuthShell subtitle` entries of the floor (`mspv/evidence/api/floor/restyle_wave_pre_2763bf6a.json:25672-25673`, digests `31da0201e4b2` and `95cab8c59edc`) are the two expression-valued subtitles (`:376` and `:565`) and are both still present.
- The Team role label change moves one entry, as a paired change: `exprChild client/src/pages/auth/Redeem.tsx div 87623cc1c99d` is gone and `exprChild … div 6a5e63e6c556` is added in the same file and tag.
- Two further `Redeem.tsx` entries differ from the floor, and already did at `c6cd072e` before any of these items (they come from the Wave 1 inserts of the invitation blocks): `exprChild … AuthShell d49b7570a598` (paired with an added `AuthShell` entry) and the `AuthShell` element count bucket `5`, now `6`.
- So at the final head the wave delta against the official floor reads 3 paired disappearances, 0 bare, 0 per-file decreases, all three in `Redeem.tsx`. Against a capture of this worktree taken at `c6cd072e`, before any of these items, it reads 3 paired and 0 bare: the Team role entry, and two counts of `p` elements that rose by one and so changed bucket (`PartnerIntakeProfileNotice.tsx` 1 to 2, the choices paragraph; `IntakeRedeemBlocks.tsx` 6 to 7, Group B's co-founder paragraph from the merge). Nothing is gone. The baseline diff still reads 2,249 disappearances (131 bare, 2,118 paired) and 12 per-file decreases, as before.

### 11.5 Gates

All run at `7eb21aa8`, the last commit that changes code or seed. Logs are under `mspv/evidence/api/w1c/gates/`.

| Gate | Result | Log |
|---|---|---|
| Group C tests, 13 files | 300 pass, 0 fail: openapi 46, admin surfaces 22, copy static 20, partner guide 6, integration tabs 31, partner pages 26, profile notice 49, keys secret panel 10, widgets 17, existing pages 13, reasons and guidance 24, company profile notice 8, redeem labels 28 | `review_b_tests_group_c.log` |
| Existing and Group B tests on the touched pages, 17 files | 233 pass, 4 fail. The 4 are red at the base and not caused by these changes (listed below) | `review_b_tests_existing.log` |
| Item 4 tests against the component before the fix | 22 of 57 fail, as intended | `review_b_item4_tests_before_fix.log` |
| `tsc --noEmit` delta against `mspv/evidence/api/lead/w1/tsc_after_wiring.log` | baseline 705, candidate 705, 0 added in changed files (changed list is every file changed since `c6cd072e`, Group B's merged files included); 20 added and 20 removed are the same errors in unchanged files with the message cut at a different place | `review_b_tsc.log`, `review_b_tsc_delta.txt` |
| Silent drop guard, wave floor `guard_floor_2763bf6a.json` | WAVE FLOOR OK: 0 ids gone, 0 per-class decreases, 0 per-file decreases. Insertion register 3 lines (the Dashboard line and two Redeem form lines of Wave 1, none from these folds). The exit code 1 is the historical baseline diff | `review_b_guard_floor.log` |
| `npm run sacred` | SACRED OK, 48 of 48 | `review_b_sacred_fences_reachability.log` |
| Internal language fence | 63 in 28 files, the same findings as before these folds | same log |
| Date-only render fence | 9 in 8 files, as before | same log |
| Prohibition fence | 6 findings, line for line the same as before; none in a file of this group | same log |
| Reachability | 99 violations (R1 77, R2 dynamic panel 1, R3 21), the same list as `reachability_with_lead_wiring_simulated.log` of Wave 1 once line numbers are set aside. The 132 of the earlier Group C runs were before the lead's route and nav wiring, which this branch now has | same log |
| Signing vectors in the partner guide | OK, the 4 vectors exactly as computed | same log |
| Seed verify | every check passes, 316 rows | `review_b_verify_seed.log` |
| Restyle wave, substitute (the official capture with only its `root` rewritten to this worktree) | wave delta 3 paired disappearances, 0 bare, 0 per-file decreases, 665 additions, 0 suppressions, the same 4 dead controls as the base; see 11.4. Baseline diff unchanged. The script's verdict is FAIL at the base as well, for the baseline diff | `review_b_restyle_wave_own_tree.log` |

The four tests red at the base:
- `v2413_groupB_fixes.test.ts:164` (1) and `sprint19_routes.test.ts:328` (1).
- `w279_partner_invite_password_guidance_dom.test.tsx:325` and `:346` (2): source pins on `server/partnerRoutes.ts` whose pinned strings are absent at `2763bf6a`, at `c6cd072e`, at `78557155` and at this head. Group B lists the same in `mspv/evidence/api/w1b/gates/tests_existing_24_red_at_base.txt`.

Passing in the existing run: `api_w1_b_redeem_intake_dom` 18, `s4a_redeem_legal_links` 5, `slide13b_a0_team_redeem_dom` 28, `waveA_redeem_mismatch` 4, `api_w1_b_decline_page_dom` 18, `s3_profile_save_safety` 6, `w60_company_scope_enabled` 9, `w218` 28, `mspv_w1_20_membership_notice_dom` 9, `api_w1_b_profile_notice` 13, `api_w1_b_fold_copy` 4, `api_w1_b_fold_cofounders_shared` 6, `api_w1_b_fold_admin_sends` 6, `api_w1_b_company_admin_routes` 9.

Not run: `npm run build` and the full test suite (disk and the shared slot; targeted runs only, as the brief says).

### 11.6 Assumptions and decisions, each with what it rests on

1. The signing authority wording names no environment variable: the copy standard forbids internal names in copy, and addendum section 13 gives the operator step. The record says what the operator sets and what happens without it.
2. An environment answer without `authorityConfigured` reads "Not available", never "Not configured": standing rule that a fact the server did not answer is not shown as a value.
3. The Team role label map applies to every team invitation on the Redeem page, because the role row is shared (lead decision, recorded by the lead in the assumptions list). A role the page does not know reads Team member, the same default the row had (`inv.role ?? "member"`).
4. A stored action, operation, hold reason or mail mode that has no record is shown as it was stored, so nothing is hidden (the rule the Activity tab already had for who acted and the outcome). The static test fails when the server can write a value that has no record, so this is a fallback for a value added later, not a known gap.
5. The key expiry day is compared in UTC: a day earlier than today's UTC date is refused before submit; today is allowed, because `23:59:59.999Z` of today is still after now and the server refuses only an instant at or before now (`server/lib/partnerIntake/keyStore.ts:176`). Lead decision on review B question 4 for the instant.
6. A co-founder count the server did not answer (`failedCofounderSends` absent or not a non-negative whole number) reads "Not available" and is never taken as zero (confirmed by the lead). Such a company is not listed under Failed sends and is not offered Send again on that ground alone: the page acts only on a failure the server stated.
7. ReasonDialog shows the seeded record for a refusal code when one exists, and the server's `message` when none does. Every admin refusal code the server can answer now has a record (the static test holds this), so the server's `message` is the fallback for a code added later. Rests on "every sentence a guidance key".
8. The held operation's company name and external reference are shown only when the server sent them as non-empty strings (lead's answer; Group A's fields at `70dfa6cd`). The Capavate id is always shown.
9. Guide item 11: backticks were added around `claimDeadlineAt` to match how the guide formats every field name; the words are the review's.
10. Copy item 7 keeps the review's `<file>` placeholder; the copy standard test allows angle brackets in that one record only.
11. The section card's held count costs one read per integration. No new route was allowed (lead's instruction), so there is no single read that gives the sum.
12. An answer without `needsReview` shows the notice only while a form choice is left: only the value `true` itself is read as still to review. Rests on fail closed and on the lead's confirmed name and type, `needsReview: boolean`.
13. An approved record that names a fact the notice does not fill gives way to the seeded wording of the same record. Rests on "a sentence with a gap is never shown" (addendum 4.7 as built in Wave 1). It matters here because applying the seed preserves an approved or edited draft, so a record with the earlier body, which names `{list}`, can exist on a server where the notice is shown with no choice left.
14. The record `partner_intake.profile.notice_choices` is seeded with its title, "Form choices still to make", because Group B's seed type requires one; the notice shows its body only. The notice already has a title.
15. Founder records are drafts until the owner approves them (`scripts/guidance/seed_inputs/api_w1/README.md`), so until then the page shows Group B's constants, which the seed equals.
16. When `pendingChoices` is not a list the notice shows nothing, even when `needsReview` is true: the answer is not the one the contract describes, and the page does not guess.
17. Group B's two deviations need no change in this group: the decline page past the deadline answers 410 `INVITATION_ENDED` and shows the ended view from `claim.ended`, which is Group B's page and Group B's record; the singular "the name and email address of one co-founder" is Group B's constant `PARTNER_INTAKE_COFOUNDERS_SHARED_ONE` (`shared/partnerIntakeGuidance.ts:205`), a phrase Group B fills into its shared facts sentence. It is not one of the 13 seeded records, so the seed has nothing to add for it.
18. The name for `cofounder.expire`, "Co-founder invitation expired", follows the existing `company.expire`, "Invitation expired".

### 11.7 Not done, and why

- The Activity tab's answer column (the HTTP status and the stable reason code) and the redacted detail JSON are shown as stored. The reason codes are the partner-facing stable codes of the API document, and the detail is a record for audit; B-SF-05 names action names, hold reasons and mail modes.
- No "mark as reviewed" action on the profile notice (lead decision: the first saved form ends it).
- `cofounderSendStates`, which Group B's admin company item also carries, is not shown. The review asked for the count of failed co-founder emails, which is shown.
- No commit touches `server/lib/partnerIntake/wire.ts`, `server/index.ts`, `AppShell.tsx` or `App.tsx`, and no pin is edited beyond the one in 11.4.

### 11.8 Not contained in this branch: what the lead's merge must bring together

1. **Merge hazard, confirmed with the lead.** `server/lib/partnerIntake/wire.ts:119` passes `additionalReasonCodes: ["OPERATION_REFUSED", "KEY_REVOKED"]`. With `1a4d819a` both codes are in `PARTNER_API_REASON_CODES`, and the builder refuses a duplicate, so `mountPartnerApi` throws `openapi_reason_code_duplicate` until that line is dropped. The lead drops it in the commit that merges this branch. Until then this reddens server boot and, on Group A's branch, `server/__tests__/api_w1_a_transport_mount.test.ts` and `server/__tests__/api_w1_a_batch_seam.test.ts`. No test in this tree calls `mountPartnerApi`.
2. Group A's server fields: `authorityConfigured` and `authority` on the environment answer; `companyName` and `externalRef` on the held operation item (`70dfa6cd`). The client reads them by name and its tests fake the fetch.
3. Group B's server fields and constants (`failedCofounderSends`, `needsReview`, `PARTNER_INTAKE_PROFILE_NOTICE` revised, `PARTNER_INTAKE_PROFILE_NOTICE_CHOICES`, `PARTNER_INTAKE_CONSENT_COFOUNDERS`) are in this tree since the merge.

Since the merge `275f78b9` nothing of Group B's is missing here. This branch contains `88b561dd` whole, so merging it brings Group B's fold with it; the merge was automatic, and the one file both sides changed, `client/src/components/partnerIntake/IntakeRedeemBlocks.tsx`, merged without a conflict.
