# Capavate founder and investor walkthrough findings (v26.86.0 live, 12 Nov 2026)

Analyst: Capavate area (founder product, investor side, Capavate admin pages). Evidence is screenshots and results.json from /tmp/live_walk plus source in /home/user/workspace/build/capavate (HEAD 4e08b3c2). No login, no live calls. BluePrint Catalyst Limited was only read from screenshots.

"Pre-existing" means the cited lines are in the v26.78.0 baseline commit (d36a43b1) and were not touched by the v26.82 to v26.86 programme. "New" means they were added or changed after 6 Nov 2026.

## Summary

Pages checked: 22 founder routes x 3 crawls (owner on BluePrint, founder_walkthrough on Walkthrough 147C65 Inc., founder_efc2e0, which ended up on ACME TWV Inc. FREE), 23 /investor routes, 6 admin routes (/admin/companies, /admin/sections/capavate, /admin/capavate-fees, /admin/comped-memberships, /admin/pricing-models, /admin/investors).

| Severity | Count |
|---|---|
| P0 | 1 |
| P1 | 7 |
| P2 | 19 |
| P3 | 6 |

Counts are top-level findings; smaller items folded into a finding are not counted separately.

The P0 is the cause of the company flip the lead saw today. The founder dashboard's M&A Readiness card calls an endpoint that returns 404 "COMPANY_NOT_FOUND" for any company whose profile is not in server memory. The client's global error handler reads that as "your active company is gone" and quietly switches the server-side active company to the founder's first company (ACME TWV Inc.). It does this without telling the user and without refreshing the switcher. All of this code is pre-existing.

Note on the walkthrough figures: the founder_walkthrough crawl shows Walkthrough 147C65 Inc. (6 Nov walkthrough), not EFC2E0. Its cap table arithmetic matches that company's records (10,062,500 shares, founders 99.38%). The EFC2E0 figures (10,036,250 total) were proved by the lead's API receipt, not by screenshots. No crawl screenshot shows an EFC2E0 cap table, rounds list or waterfall, so I could not verify those pages visually for EFC2E0.

## Findings

### CAP-01 · P0 · bug · Founder with several companies is silently moved to their first company and its paywall

- Page and persona: any founder page that shows the M&A Readiness card (founder dashboard). Affects founders with more than one company.
- Evidence: founder_efc2e0/results.json, login block: after the click on Walkthrough EFC2E0 Inc. the dashboard loads (00_after_login.png, switcher shows EFC2E0 PRO) and records `404 GET /api/companies/co_walk_efc2e0/ma-readiness`. The next hard navigation (001_founder_activity.png, crop 001_founder_activity_hdr.png) shows the switcher on "ACME TWV Inc. FREE". Every gated route (004, 005, 009, 010, 011, 013, 014, 017, 018) then has finalUrl /founder/subscribe "Choose your plan" (021_founder_subscribe.png). The lead's API probe at about 13:52 showed founder.activeCompanyId = co_07fedcfa8b3a (ACME).
- Mechanism (code):
  1. server/profileStore.ts:299-302. `GET /api/companies/:id/ma-readiness` reads only the in-memory `companyProfiles` Map. If there is no entry it returns `404 { error: "COMPANY_NOT_FOUND" }`. GET /api/companies/:id/profile on the same file (lines 347-452) checks the durable row first and then the companies table, so it handles a new company. ma-readiness has none of that fallback.
  2. The Map is not filled at boot. hydrateProfileStore (profileStore.ts:150-174) loads investor profiles only. The comment says company profiles are "loaded on demand", so the Map is filled only by a GET /profile. This means a newly created company always 404s here, and after any server restart every company does, until someone opens that company's profile page.
  3. client/src/lib/queryClient.ts:84-118 (tryRecoverFromCompanyNotFound), called from apiRequest at 164-172 and getQueryFn at 186-195. On any 404 whose body has error COMPANY_NOT_FOUND, it fetches /api/auth/me, takes `founder.companies[0]` (ACME, the oldest) and POSTs /api/founder/companies/<that>/activate. The comment at 105-107 admits it activates "anyway". It does not check that the 404 was about the active company. It invalidates no queries and shows no notice.
  4. The activate route (server/multiCompanyStore.ts:1250-1256) calls setActiveCompanyId, which writes the Map and user_prefs.active_tenant_id. That is why the flip lasted (the probe 20 minutes later still showed ACME).
  5. Inside the same browser session the switcher (CompanySwitcher.tsx:47-52, cached /api/founder/active-company) still says EFC2E0. The server now resolves ACME for every session-scoped call, and on the next reload RequireActiveSubscription (client/src/App.tsx:356-510, reading /api/auth/me) sees ACME FREE and redirects to /founder/subscribe. So during that session the switcher and the server disagree, and anything the founder saves through a session-scoped endpoint goes to the wrong company.
  6. Why the Playwright repros could not reproduce it: the crawl visited /founder/company (founder_efc2e0 entry 7, 200). That ran the profile GET, which caches a synthesised profile in the Map (profileStore.ts:437-448). After that, ma-readiness for EFC2E0 returns 200 and the trigger is gone until the next restart.
  7. The same trigger exists on the investor side: investor dashboard 404 on /api/companies/spv_e08dcbdd2921a89c/profile returns COMPANY_NOT_FOUND (profileStore.ts:454). For an account that is both investor and founder, opening the investor dashboard would flip the founder's active company too. Fifty other server sites return COMPANY_NOT_FOUND (for example managedFounderRoutes.ts x11, sprint21InvitationsRoutes.ts x7) and can all fire the same recovery.
- What the user sees: they choose a company, see its dashboard, and on the next page land on a different company's "Choose your plan" paywall. Nothing explains why.
- What it should be: an informational 404 (no profile yet, or a wrong id) never changes the active company. If the active company really is gone, the user is told which company they are now on.
- Suggested fix: (a) S: ma-readiness uses the same lookup as GET /profile (durable row, then companies-table synthesis), or returns 200 with an empty score, and never sends COMPANY_NOT_FOUND for "no profile yet". (b) M: limit tryRecoverFromCompanyNotFound to a server code that only the active-company resolver sends (for example ACTIVE_COMPANY_STALE). Recover only if the current active id is missing from /api/auth/me founder.companies. After it switches, invalidate /api/auth/me, /api/founder/active-company and the company-scoped keys, and show a toast that names both companies. (c) S: see CAP-08 for the paywall copy.
- Age: pre-existing (queryClient.ts:108 and profileStore.ts:301 are both in d36a43b1). The walkthrough just made it visible because it created a second company and went straight to the dashboard.

### CAP-02 · P1 · bug · Activity log and dashboard activity mix every company the founder owns

- Page and persona: /founder/activity, founder dashboard "Recent activity", Export CSV. Founder with more than one company.
- Evidence: founder_walkthrough/001_founder_activity.png and 010_founder_dashboard.png (company 147C65) list EFC2E0 events: "closed the round Walkthrough EFC2E0 Inc.", actor ozan.isinak+cw-note-efc2e0. Export shows 31 rows across companies.
- Code: server/routes.ts:5142-5207. The handler ignores ?companyId; the filter at 5170-5181 keeps every tenant in ctx.founder.companies.
- What it should be: only events for the active company. The page calls itself an audit-grade hash-chained ledger, so a mixed export is misleading.
- Fix: filter by the requested or active companyId and reject ids the founder does not own. S. Pre-existing.
- Related P2 copy: round events label the target with the company name ("created the round Walkthrough EFC2E0 Inc.") instead of the round name (resolveEntityLabel in the same handler).

### CAP-03 · P1 · bug · Converted SAFE and note holders show USD 0.00 invested on the cap table

- Page and persona: /founder/captable, founder.
- Evidence: founder_walkthrough/004_founder_captable.png (crops /tmp/crops/founder_walkthrough__004_founder_captable_01-02). Avery Stone 40,000 (SAFE conversion) and Blake Rivera 12,500 (note conversion) show Invested "USD 0.00" and price "Not verified". The investors' total is USD 10,000, not the USD 25,000 actually invested.
- Code: client/src/pages/founder/CapTable.tsx:1912-1916. Computed rows, "a SAFE or note converted to shares", by design never match a single record, so their amount is not carried.
- What it should be: show the original SAFE or note principal as the invested amount, labelled "converted from SAFE", and include it in the total.
- Fix: carry the source instrument's principal onto the conversion row. M. Pre-existing.

### CAP-04 · P1 · adjustment · "Subscribed" tile can never show a number because of the Formation round

- Page and persona: founder dashboard money tiles (both tile sets, see CAP-10).
- Evidence: founder_walkthrough/010_founder_dashboard.png says "Not shown — at least one of this company's rounds could not have its amounts determined". 147C65 has USD 25,000 in known subscriptions.
- Code: client/src/lib/money/companyMoneyOnRecord.ts:330-368, rule at 355-357. The Formation round has no book rows, so it is "no_rows" and blocks the whole total. Every company has a Formation round, so the tile is always blank.
- The cap table header has the same pattern: "Recorded investment: Total unavailable; known currency buckets are partial · USD 10060.00", because one founder holding has no amount.
- Fix: treat a foundation round, or any round with no subscription rows, as contributing zero, and keep the refusal for rounds that have rows with unreadable amounts. S. Pre-existing.

### CAP-05 · P1 · bug · M&A Readiness shows a made-up 30-day trend and made-up deltas

- Page and persona: founder dashboard M&A Readiness card.
- Evidence: founder_walkthrough/010_founder_dashboard.png shows 40/100 with a "30-day trend across all 5 dimensions" and per-dimension plus or minus percentages, for a company created 6 days earlier.
- Code: server/profileStore.ts:303-318. The comments say "Synthesize a 30-day history with a slight upward drift" and "Synth deltas — production: diff against last week's snapshot". client/src/components/MnaReadinessCard.tsx:84 labels it as a real trend.
- What it should be: today's score only, with "Trend appears after the first week of snapshots".
- Fix: remove the synthetic history and deltas until snapshots are stored. S. Pre-existing.

### CAP-06 · P1 · bug · Investor dashboard treats an SPV id as a company id

- Page and persona: /investor/dashboard, /investor/invitations, investor.
- Evidence: investor/results.json entry 041. There is a 404 on /api/companies/spv_e08dcbdd2921a89c/profile, and a 403 on /api/investor/ma/intelligence/<id> (also on /investor/invitations, entry 046). Crops investor__041_investor_dashboard_00-05: messages row "Test t in Cap Table · spv_e08dcbdd2921a89c" shows the raw id. Portfolio standing counts the SPV in "Holdings 2" while its own footer says vehicle interests are not counted. "unmarkedx · 4 cos" sits beside 2 holdings.
- Code: client/src/pages/investor/Dashboard.tsx:579 (MaRow) and client/src/components/MaIntelligenceCard.tsx:46-52 pass pos.companyId, which is the vehicle id for SPV positions. Invitations.tsx:340 fires the ma/intelligence query for a company the investor cannot read.
- What it should be: vehicle positions are resolved to the vehicle and its underlying company, the vehicle name is shown, and no M&A query is sent for ids the investor cannot see.
- Fix: branch on position kind and map vehicle to underlying company, and show the vehicle name in messages. M. Pre-existing. This also feeds CAP-01 for dual-role accounts.

### CAP-07 · P1 · operator step · Test data and other parties' labels visible on live investor surfaces

- Page and persona: investor dashboard "Live capital pulse", /investor/invitations, admin CRM.
- Evidence: crops investor__041_investor_dashboard_03-04 show QA and test round names and investor labels such as "Test_screen" from across the platform. investor__046_investor_invitations_00 shows "About — QA-TEST one sentence 2026-07-02" on five BluePrint rounds and rounds named "QA Verify Common Shares Test 22 Aug" and "QA Verify SPV 22 Aug". The investor profile (investor__052) is named QA-TEST-1313.
- What it should be: real founders and investors see no QA records, and the pulse does not show other investors' labels.
- Fix: operator clean-up of QA rows (BluePrint content is the owner's to change, so do not touch it from here). Engineering should also confirm that the pulse only shows rounds the viewer is entitled to see. S (operator) and S (check). Pre-existing data.

### CAP-08 · P1 · adjustment · Paywall redirect does not say which company needs a plan or why

- Page and persona: /founder/subscribe reached through the gate, founder with a FREE company (here ACME TWV Inc.).
- Evidence: founder_efc2e0/021_founder_subscribe.png and every gated entry redirecting there. The page says "Choose your plan" with no company name. The only place the company appears is the topbar switcher.
- Code: client/src/App.tsx:507 (`<Redirect to="/founder/subscribe" />`). Subscribe.tsx:580 shows the company name only in the reactivation case (271-288).
- What it should be: "ACME TWV Inc. is on the Free plan. Cap table, rounds, CRM and dataroom need the annual plan. Switch company or subscribe."
- Fix: pass the company and the blocked route to the subscribe page and add a "Switch company" link. S. Pre-existing.
- Also on this page (P3): the summary goes from $840.00 to "Charged today $740.00" with the referral discount only in a separate yellow card. The discount should be a line in the summary. The line "If a payment comes back unsuccessful, enter your discount code again before you retry" (Subscribe.tsx:746) reads like a workaround.

### CAP-09 · P2 · bug · Billing fires its first requests with an empty companyId (400)

- Page and persona: /founder/billing, every founder.
- Evidence: founder/results.json entry 3, founder_walkthrough entry 3 and founder_efc2e0 entry 3 all show 400 on /api/founder/subscription?companyId= and /api/founder/invoices?companyId=.
- Code: client/src/pages/founder/Billing.tsx:383-394. The queries have no `enabled: !!companyId` (App.tsx:443 has it).
- Fix: add enabled guards. S. Pre-existing.

### CAP-10 · P2 · adjustment · Comped company's Billing page offers "Cancel subscription"

- Page and persona: /founder/billing on a comped company.
- Evidence: founder_walkthrough/003_founder_billing.png shows plan "Complimentary Free" with a "Cancel subscription" button. The topbar badge says PRO. The breadcrumb reads "Founder / Billing" while other pages use "Workspace / ...".
- Code: Billing.tsx:518-523.
- Fix: hide cancel for comped standings, label the plan "Annual plan, complimentary", and align the breadcrumb. S. Pre-existing.

### CAP-11 · P2 · bug · Founder dashboard shows the same four stat tiles two or three times

- Evidence: founder_walkthrough/010_founder_dashboard.png and founder/010_founder_dashboard.png. The bento tiles and the KPI strip show the same four figures. The second Subscribed tile uses a bigger font. The Capitalization Journey repeats them a third time.
- Code: client/src/pages/founder/Dashboard.tsx:667-806 (bento) and 827-850 (strip), plus the CapitalizationJourney KPIs.
- Fix: keep one set. S. Pre-existing.

### CAP-12 · P2 · copy edit · "Inbound initiatives have not loaded. Check your connection." shown while still loading

- Evidence: founder/010_founder_dashboard.png. results.json entry 10 has no failed request.
- Code: Dashboard.tsx:925-928 uses `!maAll.isSuccess`, so pending counts as failure.
- Fix: show "Loading inbound initiatives…" while pending, and use "Could not load inbound initiatives (server error)" only on isError. S. Pre-existing.

### CAP-13 · P2 · bug · "Loading capitalization journey…" can spin forever

- Evidence: founder/010_founder_dashboard.png (owner) was captured stuck.
- Code: client/src/components/CapitalizationJourney.tsx:787-792 has no error branch. The securities fetch swallows errors and returns [] (628-636).
- Fix: add error and empty states. S. Pre-existing.

### CAP-14 · P2 · adjustment · Capitalization journey layout and copy problems

- Evidence: founder_walkthrough/010_founder_dashboard.png (crops _01 to _03).
  - "Latest dated round is not unique" in large monospace.
  - Round dates of 2027-11-05 are accepted for closed rounds, and the chart axis repeats the same date.
  - "Pre-money not on record" overlaps text in the round cards.
  - "Round target unavailable: zero may represent an absent target".
  - Formation shows "Time-to-close 1025d", measured from the founders' 2024-01-15 issue date.
  - "Seedgoal, not a limit" is missing a space (Dashboard.tsx:891-894).
  - "target: 10000 (USD on record)" is unformatted.
  - "MIM signal aggregation" is jargon (Dashboard.tsx:903).
  - The header reads "founder · ·" with empty separators.
  - The messages row reads "(no messages) in Cap Table · Wal…" with the avatar "(M".
- Fix: format numbers and dates, drop the internal wording, exclude Formation from time-to-close, and fix the spacing and overlap. M. Pre-existing.

### CAP-15 · P2 · adjustment · Cap table formatting

- Evidence: founder_walkthrough/004_founder_captable.png.
  - Price shows "1.000000000000000000" (18 decimals).
  - Issue dates for investors are raw ISO strings ("2026-11-05T14:17:55.026Z"), while founder rows show "2024-01-15".
  - Founder rows say "Holder identity not verified" although their names are known.
  - The Rights column wraps one word per line, so rows are about 260px tall.
  - The table is wider than the page.
- Owner cap table (founder/004, crop founder__004_founder_captable_00): the "As of / Region / currency" control row squeezes five explanatory paragraphs into narrow word-per-line columns. "Region HK (HK$)" sits beside USD amounts. The page also shows "Cap-table display evidence unavailable. Reload before exporting." (results.json entry 4).
- Fix: format price to 2 to 4 decimals and dates as Nov 5, 2026, move the help text into a tooltip, truncate Rights with a hover, and add a horizontal scroll container. M. Pre-existing.

### CAP-16 · P2 · adjustment · Rounds list shows raw values and the wrong date for closed rounds

- Evidence: founder_walkthrough/018_founder_rounds.png and owner crops /tmp/crops/founder__018_founder_rounds_00-06.
  - Closed rounds show "Target close Nov 5, 2027" instead of the date they closed.
  - Pre-money reads "10,000,000 (USD)" and price "1 (USD)", not formatted as currency.
  - SAFE and note cap and discount are not shown.
  - The badge reads "PRE_SEED" (raw enum).
  - The subtitle says "each with its own state machine".
  - The Formation round has an alarming yellow warning box.
- Fix: for closed rounds show "Closed Nov 5, 2026", format currency, map enum labels, and show cap and discount for convertibles. M. Pre-existing.

### CAP-17 · P2 · bug · Sidebar "Billing" item is clipped behind Wish List on every founder page

- Evidence: every founder screenshot at 1440x900, for example founder_efc2e0/021_founder_subscribe.png ("Billing" is cut in half above the red Wish List button). The investor sidebar fits only because it has fewer items.
- Fix: make the nav list scroll or shrink the Wish List block. S. Pre-existing.

### CAP-18 · P2 · bug · Owner dashboard "Recent activity: No recent activity." while the activity log has entries

- Evidence: founder/010_founder_dashboard.png compared with founder/001_founder_activity.png (populated).
- Fix: feed the widget from the same company-scoped query as the log (after CAP-02). S. Pre-existing.

### CAP-19 · P2 · bug · /investor/collective and /founder/apply-to-collective 404 on "my application"

- Evidence: investor/results.json shows /investor/collective redirecting to /investor/apply-to-collective with 404 /api/collective/applications/mine. founder_walkthrough and founder_efc2e0 entry 2 show 404 /api/founder/collective/applications/mine.
- What it should be: "no application yet" is a 200 with null, not a 404. The redirect from /investor/collective to apply also surprises investors who expected the Collective page.
- Fix: return 200 null, and show the Collective landing with an Apply button instead of redirecting. S. Pre-existing, related to known item 3 (bridge not configured), but this is a separate empty-state problem.

### CAP-20 · P2 · copy edit · Internal codename "(SPINE-0)" shown to investors

- Evidence: crops investor__041_investor_dashboard_01-02.
- Code: client/src/components/investor/DashboardSpinePanels.tsx:160, 287, 344, 402, 448.
- Fix: remove it. S. Pre-existing (lines in d36a43b1).

### CAP-21 · P2 · bug · Investor "Funded" tile shows the TVPI multiple

- Evidence: investor__041_investor_dashboard_00. The tile is titled Funded and its value has the hint "TVPI multiple".
- Code: client/src/pages/investor/Dashboard.tsx:311-321.
- Fix: show the funded dollar amount and give TVPI its own tile. S. Pre-existing.

### CAP-22 · P2 · copy edit / adjustment · DPI shows 0.00x while the glossary says "DPI is undefined, not 0"

- Evidence: investor dashboard DPI tile "0.00x" (investor__041_00). The glossary text "Nothing distributed yet and no distribution record on file: DPI is undefined, not 0." appears in founder/012 and founder_walkthrough/012.
- Code: packages/math-fns/src/ilpa.ts:487-492 returns a computed 0 when paid-in is above 0 and there are no distributions. The glossary is client/src/components/Glossary.tsx:245-248 and the guidance seed is server/db/migrations/0259_mspv_w0_guidance_seed.sql:51.
- What it should be: one rule. Either show "Not yet (no distributions)" on the tile, or change the glossary to "DPI is 0.00x until the first distribution". Showing "—" with "no distributions yet" matches the platform's not-on-record policy best.
- Fix: S. The engine and glossary are pre-existing. The guidance seed (0259) is new, so the contradiction was carried into new copy.

### CAP-23 · P2 · adjustment · Investor dashboard counts and lists contradict each other

- Evidence: crops investor__041_02-05.
  - Active (pending) 0 and Soft-circled 0, while "Rounds open to you" lists 9 Invited and the watchlist totals $2,273,400.
  - The same SAFE and note are listed as "converting in" six different rounds, with unformatted "99975 USD, valuation cap 6000000".
  - Three or four overlapping activity widgets.
  - The M&A rollup shows BluePrint 60/100 while the card says there is no M&A intelligence.
  - Cohort says "No platform snapshots reported tvpi for 2026-11-01" (raw metric key).
- Fix: dedupe convertibles by instrument, format amounts, merge the activity widgets, and use human metric names. M. Pre-existing.

### CAP-24 · P2 · bug · Invitations say "This round closed on Nov 17, 2026", a date in the future

- Page and persona: /investor/invitations, investor.
- Evidence: crop investor__046_investor_invitations_00. Three BluePrint rounds read "This round closed on Nov 17, 2026" on 12 Nov 2026, and all 10 invitations are counted as Expired.
- Code: shared/roundClose.ts:378. When the round is hard-closed, the function returns the planned deadline as the "closed on" date, and closedStatement (435-441) prints it.
- What it should be: the actual close date, or "This round is closed" if no close date is recorded.
- Fix: carry closedAt on the window and print that. S. Pre-existing.

### CAP-25 · P2 · known item, layout effect · Guidance fallback replaces page titles and stacks at the top

- Not re-reported as new (known item 1). Where it is prominent:
  - Owner founder dashboard and owner cap table: four stacked lines at the top of the page (founder/010, founder/004 crop _00).
  - /investor/consents, /investor/learning/first-vehicle-subscription and /investor/requirements/review have h1 = "This guidance is not available right now." (investor/results.json), so the page has no title.
  - It also appears on attestations, banking, entities, portfolio and votes.
- Fix: render the page's own title and collapse fallbacks into one muted line. S.

### CAP-26 · P3 · polish · Smaller founder items

- The Exit Waterfall page highlights both Cap Table and Exit Waterfall in the sidebar (founder_walkthrough/005).
- Profile completion shows 0% for a company that has rounds and a cap table (founder_walkthrough/010).
- The owner's account can open /founder/subscribe "Choose your plan" on a PRO company (founder/021). It should say "You are on the annual plan".
- The empty waterfall state is fine.

### CAP-27 · P3 · polish · Smaller investor items

- Portfolio (crop investor__051_00) prints the code formula "Math: proRataCheck = (ownership / 100) × roundSize × 1,000,000".
- Portfolio shows a "Promote to Capavate Collective" button to an investor.
- The investor profile header chips run off the right edge ("View C…", crop investor__052_00).
- Accreditation (investor__034_00) uses the internal title "ACCRED-v0.2". Its text says "criteria I have checked above" but the reaffirm block lists the criteria without checkboxes.

### CAP-28 · P3 · housekeeping · Stray server/multiCompanyStore.ts.prev in the server folder

- It contains an old activate route and setActiveCompanyId. It is not imported, but it confuses searches. Delete it. S.

### ADM-01 · P2 · bug · Comped memberships says "No comped membership has been given yet." above a table of four grants

- Evidence: admin/022_admin_comped_memberships.png.
- Code: client/src/pages/admin/CompedMemberships.tsx:188-191 and 348. The empty text renders whenever the list is not loading or in error, with no check for zero rows.
- Fix: render it only when grants.length === 0. S. Pre-existing.
- Also P3: the "Who" column shows raw ids (co_walk_efc2e0, ac_consortium_partner_bd00b62de22b, "12"). Show the company or partner name with the id muted. The test grant "12 / sss" is an operator clean-up. The page has no breadcrumb, unlike its siblings.

### ADM-02 · P3 · copy edit · /admin/pricing-models and /admin/capavate-fees both have the title "Fees & Billing"

- Evidence: admin/results.json entries 9 and 62. Crop admin__062_00 shows a second header and breadcrumb ("Admin / Pricing models") nested inside the first.
- The page also contradicts itself on counts: the tiles say 8 models, 2 live, 4 draft, 2 deprecated, and the card list below says "10 live, 0 retired". The SPV fee card shows Amount $890.00 and directly below it "Yearly price, in cents … Not set".
- Fix: give each route its own h1, drop the inner duplicate header, and label the two counts differently (pricing models vs listed prices). S. Pre-existing.

### ADM-03 · P3 · copy edit · /admin/investors is titled "Contacts CRM"

- Evidence: admin/037 and crop admin__037_00. The sidebar says "Investors". The section overview (admin/069) explains "Also called Contacts CRM".
- Fix: use one name in the nav and the title. S.
- Also P2 adjustment: the CRM counts "Founders 1" while /admin/companies has 73 tenants, so founders are not synced into the CRM. Test contacts ("HHHH", "Xyz", "d", "Testt") are an operator clean-up.

### ADM-04 · P2 · adjustment · Admin Companies shows every visible tenant as "Unsubscribed" with confusing legacy text

- Evidence: admin/020_admin_companies.png. The tiles say Active subs 29 ($23.9K ARR) and Trialing 18. Every row shown is "Unsubscribed" with "legacy record: Free · Active (not the billing state)". The table sits in a 65vh inner scroll (Companies.tsx:427), so only 6 of 73 rows are visible at a time, newest QA workspaces first.
- Question for the operator: Capavate sells one annual plan with no trial, so what are the 18 "Trialing"?
- Fix: hide the legacy sub-line or reword it, add a standing filter default of "Subscribed or comped", and let the table use the page height. S to M. Pre-existing (Companies.tsx:553).

### ADM-05 · P3 · note · Price Source Map shows "2 to fix"

- Evidence: crop admin__009_00. The two items are the Collective member package and the Capavate to Collective bridge. Both belong to the Collective area and the known bridge item, so they are listed here only so the operator sees them on the Capavate fees page.

## Checked and acceptable

- Founder Exit Waterfall empty state: it explains what is needed and is not misleading.
- 147C65 cap table arithmetic: 10,062,500 shares in total and founders at 99.38%, consistent with that company's rounds.
- Investor Portfolio: "Not on record" wording for mark, ownership and IRR is honest and consistent. The anti-dilution calculator's math is correct for its default inputs (CP_new 0.8750).
- Investor Accreditation: the self-certification history and validity text are clear.
- Investor Invitations: the closed-round panel no longer shows an enabled CTA beside "Window closed" (apart from the date problem in CAP-24).
- Admin Section overview (/admin/sections/capavate): clear cards with routes. Minor: it says "10 pages in this section" while the sidebar badge shows 11.
- Admin Price Source Map: the connected checks read clearly and link to the tab that fixes each one.
- Founder Glossary, Notifications, Settings and Company profile render with no failed requests.
