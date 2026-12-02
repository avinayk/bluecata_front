# Partner Integration API hub, Wave 3, Group C: report

Branch `api/w3c`, base `e42722b5` (api/lead). Code head `b222c9bd`. The commit that adds this report and the gate logs follows it and is named in the message to the lead; it changes no product file and no test.

Commits, oldest first: `674314fd` (copy proposal and the seed inputs it is written from), `76c6e4cc` (item 4, server), `7966fd37` (PIN MOVES, lead to review: one inserted member on a test double), `9feb6fde` (copy proposal as accepted), `71667be1` (item 5, configuration: the `apiW3` wave, the admin fallback file, the copy reader), `5af5d3c0` (item 4, client), `5f6fb58a` (item 3, the panel), `4ec437d2` (PIN MOVES agreed by the lead), `65c04086` (item 1, the fixture), `d23b8ad6` (item 2, the walkthrough), `e6000f11` (item 7, copy static test), `fcff555c` (item 6, guide section 16 with its test and one inserted pin line), `2b9cb797` (item 7, the admin network test against the real reader), `3cc500c3` (item 7, a type fix in the fixture test), `d7af409d` (item 5, seed 0310), `02e77e06` (the walkthrough record on a rehearsal merge), `b222c9bd` (items 3 and 4: two record keys are read before the markup).

41 files changed against the base, not counting the gate logs and this report: 25 added, 16 modified. Nothing deleted, nothing renamed. The list is `gates/changed_files.txt`.

Group C added no route, no table, no column, no scope and no event, and mounts nothing.

## 1. What was built, file by file

### Item 1: the four-tier fixture for a test database

| File | What it is |
|---|---|
| `scripts/demo/api_w3_tier_fixtures.mjs` (new, 361 lines) | Prepares a test database for the four Narro tiers. Through the store writers the admin routes use, never by SQL of its own, it writes one intake partner (a draft, named "Narro Ventures (test fixture)"), one test integration for it (disabled, with the reserved fixture domain as its only test recipient domain) and two draft plans, Student and Standard: network access, term 0, no amount, no currency, no invoice policy. It exports the four synthetic company payloads (one per tier, each with a synthetic founder on `tier-fixture.example`) and the two full tiers as "to be priced by the owner". It prints one JSON answer. |
| `server/__tests__/api_w3_c_tier_fixtures.test.ts` (new) | 22 tests. |

What it does not write, on purpose (lead ruling, section 8 assumptions 6 to 9): no row for Pro or Pro Plus, because a full plan must carry a price and the owner has set none; no company and no founder, because the walkthrough sends the four payloads through the real partner API so every company is created by the real intake command; no environment confirmation, agreement, key or approval of wording, which are admin actions.

When it refuses (a plain sentence each, exit code 2, nothing written): the process does not say `PARTNER_API_ENVIRONMENT=test` (reader `processEnvironment`, `server/lib/partnerIntake/environment.ts:35-38`); `NODE_ENV` is production; the database is Postgres, or no database file is named, or the named file is the default `data.db` (the path rules of `server/db/connection.ts:126-147`); the database's own environment record does not read test (reader `readEnvironmentLock`, `server/lib/partnerIntake/environment.ts:41-47`; no record is a refusal, and the script never writes one); the database holds the protected company record `co_a2e5ca95c358` (read only); the admin named with `--admin-email` is not an admin user of that database; the founder invitation wording has not been approved.

It is idempotent: a second run finds the partner, the integration and the plans and writes nothing. It reads no file and no CSV. Every address in it is on `tier-fixture.example`; RFC 2606 reserves the top-level name "example", so no mail to it can reach a person. Pattern followed: `scripts/seed_demo.ts` and `scripts/bootstrap_partner_fixture.ts` (a script run with tsx that calls the store writers, takes `--name=value` arguments, is safe to run again and prints one JSON answer).

### Item 2: the four-tier walkthrough

| File | What it is |
|---|---|
| `mspv/tools/api/w3_tier_walkthrough.sh` (new, 195 lines) | Makes a private scratch directory and a fresh SQLite database, creates one admin user on the reserved domain, boots the server from source on a local port above 5600 in the test partner API environment with mail sent to a letter catcher on the same machine, hands over to the driver, then stops the server and removes the scratch directory whatever happened. Exit 0 when every status is the expected one, 1 on any unexpected status, 2 on a usage error or a refusal before anything was started, 3 when the access profile routes are not in the build. |
| `mspv/tools/api/w3_tier_walkthrough.mjs` (new, 618 lines) | The driver. It talks to the server only: signs in as the admin, confirms the test environment, approves the founder wording, runs the fixture, records the partner's agreement, activates the partner, the integration, a key and the plans through the admin routes (Pro and Pro Plus are drafted here with the price passed on the command line), sends the four companies through the real partner API with that key, claims each one through the real redeem path with the link of the letter that was caught, and prints for each company the access profile answer, the status of one read that stays open (`GET /api/companies/:id/securities`) and the status of one write that a network plan closes (`POST /api/companies/:id/securities`). |
| `server/__tests__/api_w3_c_walkthrough_static.test.ts` (new) | 17 tests: the price has no default; ports of 5600 or lower, 5301 and 5443 are refused; the default database is never named; passwords, key secrets, signing secrets and claim links are never printed; the driver opens no database. |
| `mspv/evidence/api/w3c/walkthrough/record_before_merge.txt` | The record on this branch alone: 40 steps, then exit 3 at the first access profile route, which Group A serves. |
| `mspv/evidence/api/w3c/walkthrough/record_rehearsal_merge.txt` | The record on a throwaway local merge of this branch with Groups A and B and two temporary mount calls: 56 steps, exit 0. |

The result of the rehearsal run, as the record prints it:

```
Fixture Student Company · plan student · profile network (in effect: network, from partner_plan) · cap table read 200 · cap table write 403 (ACCESS_PROFILE_NETWORK)
Fixture Standard Company · plan standard · profile network (in effect: network, from partner_plan) · cap table read 200 · cap table write 403 (ACCESS_PROFILE_NETWORK)
Fixture Pro Company · plan pro · profile full (in effect: full, from partner_plan) · cap table read 200 · cap table write 200 (written)
Fixture Pro Plus Company · plan pro-plus · profile full (in effect: full, from partner_plan) · cap table read 200 · cap table write 200 (written)
Every status was the expected one.
```

Command: `mspv/tools/slot.sh bash mspv/tools/api/w3_tier_walkthrough.sh --pro-price-minor=120000 --pro-plus-price-minor=240000 --currency=USD`. The two figures are for the walkthrough's own throwaway database only and are never a suggested price; the script says so in its usage text and has no default for them.

### Item 3: the access profile panel on the Companies tab

| File | What it is |
|---|---|
| `client/src/pages/admin/partnerIntegrations/AccessProfilePanel.tsx` (new, 351 lines) | Reads `GET <integration>/companies/<linkId>/access-profile` and writes `POST` to the same address (W3_INTERFACES section 4, Group A's routes). Shows the company, the profile in effect, the profile on record, where it came from (one guidance record per source: partner plan, intake default, admin, and no profile on record), a notice while a paid membership of the company's own is lifting a network profile, the version, the reason, when and by whom it was set, the history (when, change, version, source, reason, who), and the control "Set access profile": a choice of the two profiles, the reason field with the reason hint line (AM-API-25), and the existing reason dialog. A refusal is shown through its guidance record, which mirrors the server's sentence; an answer the panel does not know is shown as the ordinary error line with a retry. |
| `client/src/pages/admin/partnerIntegrations/CompaniesTab.tsx` | Each row of the Companies tab gains the button "Access profile" with its help; the panel opens under the list. The Failed sends tab does not show it. Inserts only (section 6). |
| `client/src/pages/admin/__tests__/api_w3_c_access_profile_dom.test.tsx` (new) | 27 tests: the production page mounted, fetch faked at the HTTP boundary only. |

No profile name, source or state is shown as a stored word: every one goes through a guidance record, and a value the panel does not know is shown through the record `access_profile.profile_unknown` or `access_profile.source_unknown`, never as the token.

Every interactive element and every text a test reads carries a `data-testid` starting `api-admin-`; the panel's begin `api-admin-access-profile`.

### Item 4: the Network count, badge, filter and export value

Server:

| File | What it is |
|---|---|
| `server/lib/partnerIntake/adminVisibilityAdapter.ts` | `adminNetworkCompanyIds(hidden?)`: the ids of every company a partner sent that a founder has taken over and whose classification is `network_private`, each classified by `classify` of the visibility module (addendum 6.1), never here; it throws when any one company cannot be classified. `adminNetworkCompanyIdsOrNull()` for a surface that must not throw. `adminCompaniesNetwork()`: the count among companies on record, a counted 0 when there is none, `null` when it cannot be established. The export column type gains `network_private`. |
| `server/lib/adminKpiDbReads.ts` | `dbCompaniesNetwork()`; the network companies join the set left out of the headline count (`dbTotalCompanies`) and of every region's count (`dbRegions`). |
| `server/adminPlatformStore.ts` | The dashboard answer gains `summary.companiesNetwork` (a number or `null`). |
| `server/routes.ts` | The admin company list: every row gains `network` (true, false, or `null` when it could not be established) and the answer gains `networkAvailable`. No row is added or removed. |
| `server/__tests__/api_w3_c_admin_network.test.ts` (new) | 19 tests with the visibility module doubled: which companies are on the network plan; the count, the regions and the Network figure; `null` and 503 when unavailable, never zero; the list field; the export value. |
| `server/__tests__/api_w3_c_admin_network_real.test.ts` (new) | 9 tests against Group A's real profile reader and writers: 1 runs on this branch (it says the other 8 wait for the merge), 8 run after the merge. |

Client:

| File | What it is |
|---|---|
| `client/src/components/admin/partnerIntegrations/IntakeSurfaces.tsx` | `AdminIntakeCounts` states "Network" beside the two Wave 1 figures when the answer carries the field; `AdminNetworkBadge`; the filter choice "On the network plan" (`INTAKE_FILTER_NETWORK`, `networkFilterMatches`), disabled with a sentence that says why while the details are unavailable. |
| `client/src/pages/admin/Dashboard.tsx` | One type member. The figure is rendered by the `<AdminIntakeCounts>` element Wave 1 inserted; no JSX changes. |
| `client/src/pages/admin/Companies.tsx` | The badge on a row, the filter choice, and the row and answer fields. |
| `client/src/pages/admin/partnerIntegrations/OverviewCard.tsx` | A fourth fact, "Network", read from the dashboard's own answer (`GET /api/admin/dashboard/kpis?surface=capavate`), so the two pages cannot disagree and no route is added. |
| `client/src/pages/admin/__tests__/api_w3_c_existing_pages_dom.test.tsx` (new) | 14 tests on the production dashboard and company list. |

Unavailable is never zero: when the figure cannot be established the dashboard and the card say so through the existing "not available" record, the badge is absent, and the filter choice is disabled with the sentence of `company_list.network_unavailable`.

### Item 5: guidance seed 0310

| File | What it is |
|---|---|
| `scripts/guidance/build_seed.mjs` | The `apiW3` configuration (migration 0310, actor `migration:0310`, release `v26.88.0`, prior waves `wave1` to `wave5`, `apiW1`, `apiW2`, item files `API3-nn.json`, a fallback file of its own so the files of 0306 and 0308 stay the build output of those migrations). The unknown-wave sentence names `apiW3`. |
| `scripts/guidance/seed_inputs/api_w3/items/API3-01.json` to `API3-03.json`, `README.md` | The inputs: 7, 35 and 11 records. |
| `migrations/0310_mspv_api_w3_guidance_seed.sql` and `server/db/migrations/0310_mspv_api_w3_guidance_seed.sql` | The seed and its mirror, one file byte for byte, sha256 `8560d36b7df1cd3b4d2d5387aded9686dd5ec60106e6dfbcd4057861ed7a1e07`. Built once, from api/w3a `dac04305` and api/w3b `45d7c806`. |
| `scripts/guidance/manifest_api_w3.json` | Seed file name, sha256, release, actor, rows by item (7, 35, 11) and by audience (46 admin, 7 founder). |
| `client/src/components/admin/partnerIntegrations/adminCopy.apiW3.generated.ts`, `client/src/lib/guidanceWizardKeys.apiW3.generated.ts` | Build outputs: the seeded admin wording the pages fall back to, and the key index (empty: this seed holds no wizard record). |
| `client/src/components/admin/partnerIntegrations/copy.ts` | The one copy reader also reads the Wave 3 records; the fallback lookup also consults the Wave 3 generated file. |
| `server/__tests__/api_w3_c_seed_verify.test.ts` (new) | 8 tests: 7 run on this branch (the verifier as a test, the record set against the manifest, kinds, audiences and statuses, a pinned digest of the founder records), 1 runs after the merge (the founder records against the two lists, word for word). |
| `client/src/components/__tests__/api_w3_c_copy_static.test.ts` (new) | 17 tests: 14 run on this branch (no sentence lives in a component; every record a file names is seeded and every record is named; the copy standard), 3 run after the merge (the lists against Group A's code). |

53 records: 7 founder drafts (kind `notice`), 42 approved admin operational records, 4 approved admin refusals.

| Family | Records |
|---|---|
| Founder, drafts, the wording of the two committed lists verbatim: `partner_intake.network.notice`, `partner_intake.lock.rounds` (Group A's list) and the five records of Group B's list | 7 |
| `partner_intake.admin.access_profile.*`: `panel`, `open`, `close`, `company`, `effective`, `base`, `profile_full`, `profile_network`, `profile_unknown`, `source`, `source_partner_plan`, `source_intake_default`, `source_admin`, `source_legacy`, `source_unknown`, `override`, `version`, `reason`, `set_at`, `set_by`, `history`, `history_empty`, `history_when`, `history_change`, `history_change_value`, `history_first_value`, `history_version`, `history_source`, `history_reason`, `history_actor`, `set`, `set_choice`, `set_choose`, `set_now`, `set_now_none` | 35 |
| `partner_intake.admin.count.network` | 1 |
| `partner_intake.admin.company_list.badge_network`, `.filter_network`, `.network_unavailable` | 3 |
| `partner_intake.admin.state.action_access_profile_set`, `.action_access_profile_override_started`, `.action_access_profile_override_ended` | 3 |
| `partner_intake.admin.refusal.profile_write_refused`, `.profile_not_linked`, `.access_profile_network`, `.access_profile_unavailable` | 4 |

Sources of the founder wording, recorded as the lead asked:

| File | Head it was read at | sha256 of the file |
|---|---|---|
| `shared/partnerIntakeGuidance.ts` (`PARTNER_INTAKE_ACCESS_GUIDANCE_SEEDS`) | api/w3a `dac04305`; the file is byte-identical at api/w3a `fe60a53f`, the head of that branch when this report was written | `5fca8de41dc21eb09f916be6fce18e48622ece048c585b821332808a4153261a` |
| `shared/partnerIntakeAccessCopy.ts` (`PARTNER_INTAKE_ACCESS_COPY_SEEDS`) | api/w3b `45d7c806` | `9155e284468ec7a05d1bdf97d0c63525927e9d334e97d1e77fb70d7bdcf4a8b6` |

Neither file is on this branch. The word-for-word comparison was run once with both files placed in the tree and removed afterwards (`gates/rehearsal_merge/api_w3_c_seed_verify_with_both_lists.log`, 8 of 8). The founder records are pinned on this branch by a digest (`bd9a0b5d84881a47296575a2c7888d241a177af6f10af94e6f32672932e1324e`), so a change to them fails here too.

The verifier `npx tsx scripts/guidance/verify_seed.mjs --wave apiW3` passes all five checks: inputs (53 rows), build (the sha256 above), copies (the ten seed pairs identical), applied (53 rows read back unchanged; the 4250 rows of the earlier seeds untouched) and preserved. Log: `gates/guidance_verify_seed_apiW3.log`.

Nothing is seeded for `state.hold_access_profile_unavailable` (lead ruling: no operation is ever held under it). `PARTNER_API_REASON_CODES` stays at 41; this branch does not touch it.

### Item 6: partner guide and the OpenAPI sentence

| File | What it is |
|---|---|
| `mspv/packaging/docs/PARTNER_API_GUIDE.md` | New section `## 16. Access profiles and the network plan` (lines 805 to 868): the two profiles and what each means for the company; where the profile comes from; reading it in `GET /companies/{companyId}` (`base` and `effective`); what the founder sees; how a company moves up (the founder buys a membership directly, or the partner asks Capavate and an administrator sets the profile); and, stated plainly, that the API has no request that moves a claimed company up (D-API-26). Section 8: the example answer gains `accessProfile` and one sentence points to the new section by its title. |
| `server/__tests__/api_w3_c_partner_guide.test.ts` (new) | 9 tests. |

No existing section number changes. The signing vector check still reads "carries the 5 vectors exactly as computed" (`gates/signing_vectors_check.log`).

OpenAPI: Group A's schema has no description on `accessProfile` and its sibling members carry none, so no sentence is required. If the lead wants one, I propose: "The company's access profile: base is the profile on record, effective the one that applies now (full for a network company while it holds a paid membership of its own); null until the founder has signed in and agreed to share the company's status." I changed nothing in `openapi.ts`.

### Item 7: tests

Listed with each item above; results in section 5.

## 2. Routes, tables, scopes, events and guidance keys

Group C added no route, no table, no column, no scope and no event. Migration 0310 inserts guidance records only.

Existing answers that gained a member, all additive:

| Route | Gains |
|---|---|
| `GET /api/admin/dashboard/kpis` | `summary.companiesNetwork`: a number, or `null` when it cannot be established. The headline company count and every region's count leave network companies out (addendum 6.2); when the network set cannot be established these fail as they already did for the hidden set (503), never a count with network companies in it. |
| `GET /api/admin/companies/full` | each row `network` (true, false, `null`); the answer `networkAvailable`. |
| The admin company export | the `visibility` column gains the value `network_private`. The header and the number of columns are what they were; when the network set cannot be established every row reads `not_available:visibility_unreadable`, never `standard`. |

Routes the new panel calls, both built by Group A (W3_INTERFACES section 4): `GET` and `POST /api/admin/partner-integrations/:integrationId/companies/:linkId/access-profile`.

Guidance keys: the 53 of section 1, item 5.

## 3. Lead wiring calls

Group C mounts nothing. The exact list:

1. Mount Group A's `registerAccessProfileRoute(app)` and `registerAccessProfileAdminRoutes(app)`. In my rehearsal merge they were called in `registerPartnerIntakeBrowserRoutes` of `server/lib/partnerIntake/wire.ts`; the panel and the walkthrough need both.
2. `server/__tests__/helpers/mspvReleasePin.ts`: add `"0310_mspv_api_w3_guidance_seed.sql"` to `MSPV_MIGRATIONS` after the 0309 line (`:65`); the highest moves from 309 to 310.
3. `scripts/verify-install.mjs:71`: the migration list plus 0310.
4. The migration chain gate's highest pin to 0310.
5. `client/src/components/__tests__/api_w1_c_copy_static.test.ts` after the merge: `:285` the hold-reason list gains `ACCESS_PROFILE_UNAVAILABLE` (nothing is seeded for it, by the lead's ruling, so the scan moves); `:301` the admin refusal count 27 to 29 (`PROFILE_WRITE_REFUSED`, `PROFILE_NOT_LINKED`, both seeded). Both lines are green on this branch and red only on the merge (`gates/rehearsal_merge/api_w1_c_copy_static.log`).
6. The official restyle wave gate on the integration tree (section 5).
7. Optional: the OpenAPI sentence of item 6.

Nothing to do for: `INTEGRATION_TABS` (stays eleven; `api_w1_c_widgets_dom.test.tsx:104` untouched and green), the w224 pins (`w224_company_export_refusal_http.test.ts` untouched, 30 of 30), `App.tsx` and `AppShell.tsx`.

## 4. Pins

Moved by me, each with the lead's agreement, in commits of their own or named in the commit message:

| File and line | Old | New | Commit |
|---|---|---|---|
| `server/__tests__/api_w1_c_admin_surfaces.test.ts:57-75` | the `companyVisibility` double has no `classify` member | one inserted member `classify`, answering by the same rule as the hidden set of the double, so no company in the file is on the network and every assertion reads as written. Insert only; no assertion edited. | `7966fd37` |
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts:25-26` | (no such line) | import of `PARTNER_INTAKE_ADMIN_SEED_W3` | `4ec437d2` |
| same file, `:51` (old `:49`) | `SEEDED_ALL` is the keys of the Wave 1 and Wave 2 files | the keys of the three files | `4ec437d2` |
| same file, `:52-54` | (no such line) | `W3_COMPANY_LIST_RECORDS = ["company_list.badge_network", "company_list.filter_network", "company_list.network_unavailable"]` | `4ec437d2` |
| same file, `:115-116` (old `:110`) | `expect([...namedKeys].filter((k) => !SEEDED.has(k)).sort()).toEqual([]);` | `...toEqual(W3_COMPANY_LIST_RECORDS);` and a line that each of the three is in the Wave 3 file | `4ec437d2` |
| same file, `:139-141` (old `:132-135`) | the key list of the company list parts | the same list plus the three keys, in order | `4ec437d2` |
| `client/src/pages/admin/__tests__/api_w1_c_reasons_and_guidance_dom.test.tsx:40-41` | (no such line) | import of `PARTNER_INTAKE_ADMIN_SEED_W3` | `4ec437d2` |
| same file, `:108-121` | the list of reason dialogs | one inserted entry, "Set access profile" (id `access-profile-set`), before "Reconcile" | `4ec437d2` |
| same file, `:195` (old `:179`) | the keys asked equal the keys of the Wave 1 and Wave 2 seeds | the keys asked equal the keys of the three seeds | `4ec437d2` |
| `server/__tests__/api_w2_c_partner_guide.test.ts:399` | the list of section headings ends at 15 | one inserted line, `"16. Access profiles and the network plan",` | `fcff555c` |

A note on the last file: its line 402 bounds numbered "section N" pointers at 15, so the guide points to the new section by its title, not by a number, and that line is untouched.

Not moved by me; enumerated for the lead in section 3 (items 2 to 5). I edited none of those files.

## 5. Tests and gates

Every vitest and tsc run went through the slot wrapper, one file per process. All logs are under `mspv/evidence/api/w3c/gates/`. All results are at code head `b222c9bd`; `gates/tests/SUMMARY.txt` has one line per file.

### Group C tests of this wave

| File | Result |
|---|---|
| `server/__tests__/api_w3_c_tier_fixtures.test.ts` | 22 pass |
| `server/__tests__/api_w3_c_walkthrough_static.test.ts` | 17 pass |
| `server/__tests__/api_w3_c_admin_network.test.ts` | 19 pass |
| `server/__tests__/api_w3_c_admin_network_real.test.ts` | 1 pass, 8 not run on this branch (they import Group A's profile code) |
| `server/__tests__/api_w3_c_partner_guide.test.ts` | 9 pass |
| `server/__tests__/api_w3_c_seed_verify.test.ts` | 7 pass, 1 not run on this branch (it imports the two lists) |
| `client/src/components/__tests__/api_w3_c_copy_static.test.ts` | 14 pass, 3 not run on this branch (they read Group A's code) |
| `client/src/pages/admin/__tests__/api_w3_c_access_profile_dom.test.tsx` | 27 pass |
| `client/src/pages/admin/__tests__/api_w3_c_existing_pages_dom.test.tsx` | 14 pass |

### The tests that wait for the merge, on a rehearsal merge

Run on a throwaway local merge (this branch at `e6000f11`, api/w3a `3b24b6c1`, api/w3b `05386d42`), removed afterwards. These are earlier heads than the final ones; the lead's run on the integration tree is the one that counts. Logs: `gates/rehearsal_merge/`.

| File | Result on the rehearsal merge |
|---|---|
| `client/src/components/__tests__/api_w3_c_copy_static.test.ts` | 17 pass |
| `server/__tests__/api_w3_c_admin_network.test.ts` | 19 pass |
| `server/__tests__/api_w3_c_admin_network_real.test.ts` | 8 pass, 1 not run (the one that only says the others wait) |
| `server/__tests__/api_w3_c_seed_verify.test.ts`, with the two lists of the final heads in the tree | 8 pass |
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts` | 2 fail of 20, `:285` and `:301`, the two lead pin moves of section 3 item 5 |
| tsc | 706: the base 705 and one error of mine in the fixture test, since removed in `3cc500c3` |
| The walkthrough | exit 0, 56 steps (item 2) |

### Pin tests and my earlier tests, unedited except the agreed pin moves

| File | Result |
|---|---|
| `server/__tests__/w224_company_export_refusal_http.test.ts` (addendum section 8) | 30 pass |
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts` (pin moved) | 20 pass |
| `client/src/pages/admin/__tests__/api_w1_c_reasons_and_guidance_dom.test.tsx` (pin moved) | 25 pass |
| `server/__tests__/api_w1_c_admin_surfaces.test.ts` (one inserted member) | 22 pass |
| `server/__tests__/api_w2_c_partner_guide.test.ts` (one inserted line) | 22 pass |
| `client/src/components/__tests__/api_w1_c_widgets_dom.test.tsx` | 17 pass |
| `client/src/pages/admin/__tests__/api_w1_c_existing_pages_dom.test.tsx` | 13 pass |
| `client/src/pages/admin/__tests__/api_w1_c_integration_tabs_dom.test.tsx` | 31 pass |
| `client/src/pages/admin/__tests__/api_w1_c_partner_pages_dom.test.tsx` | 26 pass |
| `client/src/pages/admin/__tests__/api_w1_c_keys_secret_panel_dom.test.tsx` | 10 pass |
| `client/src/components/__tests__/api_w2_c_copy_static.test.ts` | 24 pass |
| `client/src/components/__tests__/api_w2_c_stored_words_static.test.ts` | 15 pass |
| `client/src/pages/admin/__tests__/api_w2_c_delivery_tabs_dom.test.tsx` | 20 pass |
| `client/src/pages/admin/__tests__/api_w2_c_sponsorship_plans_dom.test.tsx` | 23 pass |
| `client/src/pages/admin/__tests__/api_w2_c_sponsorship_tabs_dom.test.tsx` | 23 pass |
| `server/__tests__/api_w2_c_seed_verify.test.ts` | 4 pass |
| `server/__tests__/api_w1_c_partner_guide.test.ts` | 6 pass |
| `server/__tests__/api_w1_c_openapi.test.ts` | 46 pass |
| `server/__tests__/api_w2_c_openapi.test.ts` | 17 pass |
| `server/__tests__/mspv_w0_08_guidance_seed.test.ts` | 4 pass |

### Other existing tests that read the server and client files this branch changed, unedited

Green, 15 files: `pp2669_b2_r5_admin_companies_standing_http` (3), `pp2669_b2_company_standing` (24), `w230d_display_exclusion_http` (15), `w116_company_money_and_denominators` (36), `w180_cross_currency_money_sweep` (19), `v12_adminPlatform_persistence` (2), `slide13c_s4d_durable_read` (7), `sprint28_subscriptions` (6), `api_w1_b_fold_visibility_promotion` (13), `api_w1_b_expiry_job` (8), `w123_export_name_and_money_tiles` (16), `w239_240_honest_absence_dom` (8), `w280_reconcile_tile_colour_dom` (10), `w6_gb_adm03_funnel_ratio` (3), `wave163_blocker3_committed_tooltip` (6).

Red at this head and red in the same way with the base versions of the product files this branch changed. For each I ran the file a second time with those files checked out at `e42722b5` (restored afterwards) and compared the failing test names and assertion lines; they are identical (`gates/tests_base_compare/`).

| File | Failing at head | At base product code |
|---|---|---|
| `server/__tests__/sprint12.test.ts` | 1 of 50: "GET /api/admin/dashboard/kpis returns full structure" (503, admin KPI regions unavailable in that test's database) | the same 1 |
| `server/__tests__/platformPagesRegression.test.ts` | 1 of 51: "GET /api/admin/dashboard/kpis" (the same 503) | the same 1 |
| `client/src/pages/admin/__tests__/wave34_admin_dashboard_money_exponent.test.tsx` | 1 of 9: "S1 fmtCurrencyMinor delegates to the shared exponent-aware formatter" | the same 1 |
| `server/__tests__/v23_9_fixes.test.ts` | 5 of 24: A2 three times, B3, B6 | the same 5 |
| `server/__tests__/sprint28_region_extensions.test.ts` | 1 of 45: "ALL_OUTBOUND_EVENT_TYPES contains all 5 region event types" | the same 1 |
| `server/__tests__/mspv_w1_g5_guidance_seed_tool.test.ts` | 1 of 9, `:70`: it expects `wave5` to be an unknown wave | the same 1 with the base `build_seed.mjs` |
| `server/__tests__/w9_migration_mirror_drift.test.ts` | 2 of 4: `:93` (one migration number used twice, a base finding) and `:216` (distinct numbers against files, 278 against 279) | the same 2 with the two 0310 files moved aside; `:216` reads 277 against 278 there. The gap of one is the base finding; 0310 moves both numbers by one. |

Red on this branch because of this branch, for one reason: migration 0310 stands above the highest migration in the release pin helper, which is the lead's to move (section 3 item 2). I edited none of them.

| File | Failing | Line |
|---|---|---|
| `server/__tests__/mspv_release_pin.test.ts` | 1 of 4 | "expected 310 to be 309" |
| `server/__tests__/rl2781_release_pin.test.ts` | 1 of 6 | `:46`, 310 against 309 |
| `server/__tests__/rl2780_release_pin.test.ts` | 1 of 3 | `:38`, 310 against at most 309 |
| `server/__tests__/rl2779_release_pin.test.ts` | 1 of 3 | `:20`, a migration above 0253 that the helper does not list |
| `server/__tests__/spvw2778_release_pin.test.ts` | 1 of 3 | `:27`, the same |
| `server/__tests__/ip2772_migration_0247_parity.test.ts` | 1 of 5 | `:39`, 310 against at most 309 |

`cp2775_release_pin` (2) and `ld2776_release_pin` (3) are green.

The same five and one were red on the Wave 2 branch for 0308 and went green with the lead's pin move. I did not sweep every test file in the repository that counts migration files; the Wave 2 Group C report lists those that were red at the base and print a value one higher with each new migration (its section 5, third batch), and the same is to be expected of them with 0310.

### Gates

Base logs: `mspv/evidence/wave6/lead/gates_final/base_*.log`, and for the gates whose counts Waves 1 and 2 moved, the lead's Wave 2 integration logs under `mspv/evidence/api/lead/w2/gates/`.

| Gate | Log | Result |
|---|---|---|
| tsc, whole project | `tsc_final.txt`, `tsc_delta.txt` | baseline 705, candidate 705; 0 added in a changed file. The 17 added and 17 removed are the same errors in unchanged files whose message text is cut at a different place, as in every earlier run. |
| Guard floor | `guard_floor.log` | "WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)". The exit code 1 is the historical baseline difference, as at base. Insertion register: 4 lines, all from Waves 1 and 2, none added by this group (section 6). |
| Restyle wave, official command | `drop_restyle_wave.log` | exit 2, "capture is of a DIFFERENT TREE": the official capture names the lead's checkout as its root, so it cannot be run from a builder worktree. Same as in Waves 1 and 2. The lead runs the official gate. |
| Restyle wave, the same capture with only `root` rewritten to this worktree | `drop_restyle_wave_own_tree.log` | Wave delta: 5 disappearances, all paired, 0 bare; 0 per-file count decreases; 1158 additions; 0 suppressions; the same 4 dead controls as base. The five lines are in `Redeem.tsx` (3) and `Subscribe.tsx` (2), both from Waves 1 and 2 and neither changed by this branch. No file this branch touched loses a styled element. |
| Restyle baseline diff | `drop_restyle_baseline.log` | 2249 disappearances (131 bare, 2118 paired), 12 per-file count decreases, 4 dead controls: the figures of the Wave 2 integration (`mspv/evidence/api/lead/w2/gates/diff_drop_restyle.txt`). Additions 17976 against 17883 there. |
| Reachability | `reachability.log` | exit 1 as at base. The findings are those of the base; the only differing lines are line numbers in files this branch does not change. No file this branch adds or changes is in the list. |
| `lint:prohibition-fence` | `lint_prohibition-fence.log` | identical to base. |
| `lint:internal-language-fence` | `lint_internal-language-fence.log` | 63 findings in 28 files, the base count. Before `b222c9bd` it read 65 in 30: two findings of mine, a record key written inside a shown attribute in `IntakeSurfaces.tsx` and `AccessProfilePanel.tsx`. Fixed by reading the record into a constant before the markup (section 6). One finding is in the admin `Dashboard.tsx`, a file I changed: it is the base finding (a help text that names an old wave), at line 477 where the base has it at 474, moved by my three type lines above it. |
| `lint:date-only-render-fence` | `lint_date-only-render-fence.log` | the base findings; line numbers differ only in files I did not touch. |
| `lint:money-exponent-fence` | `lint_money-exponent-fence.log` | the base findings; line numbers differ only in files I did not touch. |
| `lint:tenant-scope-fence` | `lint_tenant-scope-fence.log` | the header figures of the Wave 2 integration (1131 files, 842 SELECTs, 311 new violations); no entry names a file this branch changed. The one new read in `adminVisibilityAdapter.ts` is of `partner_integration_company`, an intake table read across companies by an admin surface, like the reads beside it. |
| `lint:schema-path-parity` | `lint_schema-path-parity.log` | 282 migrations scanned (0310 counted); the failure list is the base list. 0310 inserts records only. |
| Sacred | `sacred.log` | exit 0. |
| Migration chain | `migration_chain.log` | `files=282`, RESULT: FAIL with the same two pinned findings as at base (0040 statement failure, 0000 postcondition). 0310 is not named. The highest-migration pin is the lead's. |
| Signing vectors | `signing_vectors_check.log` | "OK: mspv/packaging/docs/PARTNER_API_GUIDE.md carries the 5 vectors exactly as computed". |
| Seed verifier | `guidance_verify_seed_apiW3.log` | all five checks pass. |

The light gates (reachability, the six lint fences, sacred, the chain) were run a second time at `b222c9bd`; apart from two time stamps the output is line for line the output of the run before it.

## 6. Insertion register and every change to existing code, old to new

### Insertion register (guard floor)

The register holds 4 lines, all caused by Waves 1 and 2 (admin `Dashboard.tsx` `AdminIntakeCounts`; `Redeem.tsx` twice; founder `Settings.tsx`). This group caused none: the register records only the containers the floor tracks, `CompaniesTab.tsx` and `OverviewCard.tsx` did not exist when the floor was taken, and the row container of `Companies.tsx` is not one it tracks. My inserts are listed by hand below.

### JSX inserts

| File | Insert |
|---|---|
| `client/src/pages/admin/Companies.tsx:547-548` | `<AdminNetworkBadge companyId={c.id} network={c.network} />` after the Wave 1 intake badge of a row. |
| `client/src/pages/admin/partnerIntegrations/CompaniesTab.tsx:88-89` | `{!failedOnly && <TableHead><span className="sr-only">{c.t("access_profile.open")}</span></TableHead>}`, the last header cell. |
| `CompaniesTab.tsx:125-142` | `{!failedOnly && (<TableCell> ... <Button ... data-testid={`api-admin-company-access-profile-${r.linkId}`}>{c.t("access_profile.open")}</Button><AdminHelp k="access_profile.open" ... /></TableCell>)}`, the last cell of a row. |
| `CompaniesTab.tsx:152-153` | `{profileRow && <AccessProfilePanel key={profileRow.linkId} base={base} row={profileRow} onClose={() => setProfileLinkId(null)} />}` after the list. |
| `client/src/pages/admin/partnerIntegrations/OverviewCard.tsx:100-101` | `<Fact k="count.network" testId="network" loading={dashboard.isPending} value={network} />` after the three facts. |
| `client/src/components/admin/partnerIntegrations/IntakeSurfaces.tsx:196-200` | the `<option value={INTAKE_FILTER_NETWORK} ...>` after the existing options, rendered only when the caller passes `networkAvailable`. |
| `IntakeSurfaces.tsx:209-213` | the `<p role="status" ... data-testid="api-admin-network-unavailable">` after the existing unavailable sentence. |

No existing element was moved, wrapped in a new element, reordered or deleted; no existing text node or copy attribute was edited; no id, name, aria-label or title was added to an existing element; no existing inline handler was changed. The admin `Dashboard.tsx` has no JSX change at all.

### Changes to existing expressions and lines

| File | Old | New | Authority |
|---|---|---|---|
| `server/routes.ts:11058`, the admin company list | `rows: visibleRows.map((r) => ({ ...r, intake: intakeBadges?.get(r.id) ?? null })),` | `rows: visibleRows.map((r) => ({ ...r, intake: intakeBadges?.get(r.id) ?? null, network: networkIds ? networkIds.has(r.id) : null })),` | brief item 4; addendum 6.2 |
| `server/routes.ts:617`, `:11052-11056`, `:11060` | (no such lines) | the import of `adminNetworkCompanyIdsOrNull`; `const networkIds = adminNetworkCompanyIdsOrNull();`; `networkAvailable: networkIds !== null,` | the same |
| `server/adminPlatformStore.ts:29`, `:145-147`, `:305-306`, `:2965-2966` | (no such lines) | the import of `dbCompaniesNetwork`; `const companiesNetwork = dbCompaniesNetwork();`; the member `companiesNetwork` in `summary`; a comment at the export column | brief item 4 |
| `server/lib/adminKpiDbReads.ts:47-50`, `:98-104` | (no such lines) | the import of the two adapter functions; `dbCompaniesNetwork()` | brief item 4 |
| `server/lib/adminKpiDbReads.ts:72-75`, `dbTotalCompanies`, and `:457-458`, `dbRegions` | the hidden set alone is left out | `adminNetworkCompanyIds(intakeHidden).forEach((id) => intakeHidden.add(id));` after the hidden set is read, so network companies are left out as well | addendum 6.2 (lead ruling) |
| `server/lib/partnerIntake/adminVisibilityAdapter.ts:242` | `export type ExportVisibilityCell = "standard" \| "hidden_unclaimed" \| "not_available:visibility_unreadable";` | the same with `"network_private"` as a third value | brief item 4 |
| `adminVisibilityAdapter.ts:260`, `adminExportVisibilityCells` | `return companyIds.map((id) => (hidden.has(id) ? "hidden_unclaimed" : "standard"));` | `return companyIds.map((id) => (hidden.has(id) ? "hidden_unclaimed" : network.has(id) ? "network_private" : "standard"));` with `network = adminNetworkCompanyIds(hidden);` read in the same guarded block (`:253`, `:256`) | brief item 4 |
| `adminVisibilityAdapter.ts:30`, `:126-202` | (no such lines) | the import of `classify`; the three new functions of item 4 | brief item 4 |
| `client/src/components/admin/partnerIntegrations/copy.ts:98-99`, `useAdminCopy` | `const more = W2_PARTS.map((keys) => useGuidance(keys));` | `const more = LATER_PARTS.map((keys) => useGuidance(keys));` where `LATER_PARTS = [...W2_PARTS, ...W3_PARTS]`, a module constant, so the number of reads is the same on every render | brief item 5 |
| `copy.ts:74`, the fallback lookup | the Wave 1 generated file, then the Wave 2 file | then the Wave 3 file | brief item 5 |
| `client/src/pages/admin/Companies.tsx:249` | `useQuery<{ rows: CompanyRow[]; intakeAvailable?: boolean }>` | `useQuery<{ rows: CompanyRow[]; intakeAvailable?: boolean; networkAvailable?: boolean }>` | brief item 4 |
| `Companies.tsx:281-283`, the row filter | (no such line) | `if (!networkFilterMatches(intake, c.network, networkAvailable && intakeAvailable)) return false;` | brief item 4 |
| `Companies.tsx:285`, the dependency list of that filter | `[allRows, q, region, stage, subStatus, intake, intakeAvailable]` | the same plus `networkAvailable` | follows from the line above |
| `Companies.tsx:444` | `<AdminIntakeFilter value={intake} onChange={setIntake} available={intakeAvailable} answered={data !== undefined} />` | the same element with one more property, `networkAvailable={networkStated ? networkAvailable : undefined}` | brief item 4 |
| `Companies.tsx:54-55`, `:115-116`, `:258-261` | (no such lines) | two imports; the row field `network`; `networkAvailable` and `networkStated` | brief item 4 |
| `client/src/pages/admin/Dashboard.tsx:84-86` | (no such line) | the type member `companiesNetwork?: number \| null;` | brief item 4 |
| `IntakeSurfaces.tsx:99`, `intakeFilterMatches` | (no such line) | `if (filter === INTAKE_FILTER_NETWORK) return true;` so the new choice, which is about the plan, is not read as an onboarding state | brief item 4 |
| `IntakeSurfaces.tsx:163`, `AdminIntakeFilter` | properties `value, onChange, available, answered` | plus the optional `networkAvailable`; a caller that does not pass it gets the filter as it was | brief item 4 |
| `IntakeSurfaces.tsx:29-33`, `:45-46`, `:60-61`, `:89-90`, `:104-134` | (no such lines) | four record keys; the summary member `companiesNetwork`; the "Network" entry of the counts, stated only when the answer carries the field; `INTAKE_FILTER_NETWORK`; `networkFilterMatches` and `AdminNetworkBadge` | brief item 4 |
| `CompaniesTab.tsx:18`, `:28-29`, `:35-36` | (no such lines) | the import of the panel; the state of the open link; the open row as the list answers it now | brief item 3 |
| `OverviewCard.tsx:40-51`, `:88-90` | (no such lines) | `NETWORK_COUNT_PATH`, `networkCompanies`; the dashboard read and the figure | brief item 4 |
| `scripts/guidance/build_seed.mjs:852` | "use wave0, wave1, wave2, wave3, wave4, wave5, apiW1 or apiW2" | "use wave0, wave1, wave2, wave3, wave4, wave5, apiW1, apiW2 or apiW3" | brief item 5 |
| `scripts/guidance/build_seed.mjs:546-572` | (no such lines) | the `apiW3` configuration | brief item 5 |
| `mspv/packaging/docs/PARTNER_API_GUIDE.md:376`, `:384-385` | the section 8 example and its text | the example gains `"accessProfile": { "base": "full", "effective": "full" },` and one sentence after it points to the new section | brief item 6 |

The fix of `b222c9bd`, in my own new code: in `AdminNetworkBadge` the help body was `body={c.b("company_list.badge_network")}` and is now `body={networkHelp}` with `const networkHelp = c.b("company_list.badge_network");` above the markup; in `AccessProfilePanel` the section's `aria-label={c.t("access_profile.panel")}` is now `aria-label={panelName}` with the constant above the markup. What the page shows is the same.

The only labels added to existing pages are guidance records: "Network" (the count, the badge), "On the network plan" (the filter choice), "Access profile" (the row button).

## 7. Copy

Nothing was used before the lead accepted it. The proposal, with every record's title and body, is `mspv/evidence/api/w3c/COPY_PROPOSAL.md` (53 records). The lead accepted all 53 as written and named two bodies: `access_profile.set_by` ends "or the admin who changed it." (it read so in the proposal) and `access_profile.source_legacy` reads "This is the case for every company that no partner sent." (changed from "a company"). I checked each of the 53 titles and bodies of the seed inputs against the proposal file: all match.

No sentence lives in a component. The admin sentences are guidance records with the generated seed wording as the fallback; the founder sentences are Group A's and Group B's records, which this group seeds as drafts and does not show.

The four refusal records mirror the server's sentence (AM-API-45, lead ruling). The export value `network_private` is a machine value in a file, not wording, and has no record.

## 8. Assumptions and decisions, each with what it rests on

1. The brief names `scripts/demo/` as an existing pattern and `server/multiCompanyStore.ts` as the Wave 1 path of the count, the list filter and the badge. Neither anchor matched: `scripts/demo/` did not exist, and the Wave 1 path as built is the adapter, `adminKpiDbReads.ts`, `adminPlatformStore.ts` and `routes.ts`. By the lead's ruling `scripts/demo/` is new, following `scripts/seed_demo.ts` and `scripts/bootstrap_partner_fixture.ts`, and `multiCompanyStore.ts` is untouched. Rests on the addendum 6.2 row "Admin dashboard, company list, regions" (line 271) read against the built code.
2. A company is on the network plan when `classify` says `network_private` for it, asked per company, strictly: one company that cannot be classified makes the whole answer unavailable. Rests on addendum 6.1 (line 244) and the lead's ruling.
3. The headline company count and the regions leave network companies out. Rests on addendum 6.2, line 271 ("headline companies excludes hidden and network companies").
4. "Network: N" counts network-plan companies whose founder has signed in, among companies on record. A company no founder has taken over is hidden and is counted under the Wave 1 figures. Rests on addendum 6.1 and 6.2.
5. The overview card reads the dashboard's own answer; a row's `network` is true, false or `null`. Lead's rulings.
6. The fixture writes no row for Pro or Pro Plus, and no amount or currency anywhere. Rests on A-API-13 (Revision 1, line 1072: "No default USD, price derivation, free inference") and the lead's ruling ("Pro and Pro Plus carry no price the owner has set, so the fixture script creates no row for them"). This departs from the brief's wording of item 1, which describes four plan rows with the two full ones unpriced; the store refuses a full plan without a price, and no row is inserted by SQL around a store writer.
7. The price of the two full plans exists only on the walkthrough's command line, has no default and is kept nowhere. Rests on the same passage and ruling.
8. The fixture writes no company; it exports the four payloads and the walkthrough sends them through the real partner API. Rests on the lead's ruling ("No row is ever inserted by SQL around a store writer") and A-API-16 (line 1075).
9. The labels are Student, Standard, Pro, Pro Plus (A-API-03, line 1062); Student and Standard are network only, Pro and Pro Plus fund full access (A-API-04, line 1063). The plan codes `student`, `standard`, `pro`, `pro-plus` are for the fixture only; the real external codes await Narro and the owner (A-API-03).
10. The fixture partner is left a draft and the integration disabled; activating them is an admin action the walkthrough performs through the admin routes.
11. "The live path" is read as the default database file `./data.db` (`server/db/connection.ts:126-147`); Postgres and an unnamed database are refused as well. The environment readers are `server/lib/partnerIntake/environment.ts:35-38` and `:41-47`.
12. The walkthrough's mail goes to a catcher on the same machine; the server is booted like `mspv/evidence/api/lead/w2/boot/smoke_dev_boot.sh`, with timed jobs off and the admin job route used where a job is needed; secrets are held in memory only and shown as "<not shown>". Rests on addendum 3.4 (line 83).
13. The write a network plan closes is `POST /api/companies/:id/securities`; the read that stays open is `GET` of the same address. On a full tier the write succeeds and leaves one labelled test row in the throwaway database, which is removed with it.
14. The guide calls the two profiles `full` and `network` and describes them as full access and a network plan, with no internal name. Rests on addendum 4.7 (line 198).
15. The reason field of the set dialog shows the reason hint line. Rests on AM-API-25 (line 423).
16. The four sources are partner plan, intake default (AM-API-42, line 440), admin (AM-API-43, line 441) and no profile on record. The last is defensive: no admin route answers it today, because every company a partner sent carries a profile row from transfer. Kept as the fourth source by the lead's ruling.
17. The notice that a paid membership of the company's own is lifting a network profile rests on AM-API-44 (line 442); it is shown whenever the answer carries an `overrideSource` that is not null.
18. The refusal records mirror the server's sentences. Rests on AM-API-45 (line 443) and the lead's ruling.
19. The guide states plainly that a partner cannot move a claimed company up through the API. Rests on D-API-26 (line 467).
20. The filter choice is worded "On the network plan" and lives in the existing Intake filter; while network details are unavailable it is disabled and not applied, so no company is presented as not on the network plan on the strength of an answer that was not given.
21. The real admin network test writes profiles through Group A's writers and makes the link rows by SQL in its own throwaway database after ensuring the schema. One thing it showed, for the lead: a claimed link without a profile row makes `classify` throw, and the dashboard then answers 503; migration 0309 backfills a profile row for every existing link when the schema is first ensured, so this does not arise on an upgraded database.
22. The founder records are seeded with kind `notice`, as drafts. Rests on the brief item 5 and the seam decisions of the task mail.
23. `INTEGRATION_TABS` stays eleven: the panel opens inside the Companies tab. Noted by the lead.

## 9. Not done, open points, and what this branch cannot show alone

- The official restyle wave gate cannot run from a builder worktree (section 5). The substitute run is recorded; the lead runs the official one.
- Group A's and Group B's files are not on this branch. 12 of my tests run only after the merge (8 in `api_w3_c_admin_network_real`, 3 in `api_w3_c_copy_static`, 1 in `api_w3_c_seed_verify`), and the walkthrough stops with exit 3 after step 40. All of them passed on a rehearsal merge of earlier heads (section 5); the lead's run on the integration tree is the one that counts.
- The seed was built from api/w3a `dac04305` and api/w3b `45d7c806`; both files are unchanged at the heads those branches had when this report was written (`fe60a53f` and `45d7c806`). If Group A's final head changes `shared/partnerIntakeGuidance.ts` (sha256 in section 1), the seed must be rebuilt; the word-for-word test fails on the merge in that case, and the digest pin fails on this branch after a rebuild until it is moved.
- Six tests that read the release pin helper are red on this branch because the helper is not mine to move (sections 3 and 5).
- `api_w1_c_copy_static.test.ts:285` and `:301` turn red on the merge and are the lead's to move (section 3 item 5).
- I did not sweep every test file in the repository, only those listed in section 5.
- The commit message of `9feb6fde` names one edit to the proposal; the lead named two bodies, of which one already read as stated (section 7). The message cannot be changed; the proposal file now says both.
- I ran no build and touched no live system. The only servers started were the walkthrough's own, on local ports above 5600, each stopped by the script. No credential was written or printed. BluePrint Catalyst Limited was not written to in any way; the fixture refuses a database that holds it.
- Scratch under `/tmp/api-w3c-*` is deleted.
