# Capavate v26.86.0 on capavate.com: post-install deep walkthrough report

Date: 12 November 2026. Live version at the time of the walk: 26.86.0, build a38f2fd3, migrations 304/304, vault key present, degraded entries: bridge_env_not_ok, bridge_outbound_not_configured, bridge_outbox_backlog (public /api/healthz). Live companies begin arriving this week, so this report is written to be acted on now.

Everything below is backed by a receipt, a screenshot, a results.json entry or a source file and line in the installed code. Nothing was changed on the live site except the standing post-install step (one walkthrough company and its test investors, created with the owner's walkthrough founder account). BluePrint Catalyst Limited was only read from screenshots. No SQL was run on live. No credentials appear in any file.

## 1. What was verified and how

| Check | Result |
|---|---|
| Installed tree versus shipped installer | The backend tree you uploaded (capavateAIzip98.zip) is byte-identical to the v26.86.0 installer: 8,190 backend files compared by SHA-256, 0 added, 0 missing, 0 modified. No hand edits on the host. |
| Health | version 26.86.0, buildSha a38f2fd3, ledger highest applied 304 = highest on disk 304, pending 0, applied count 285, vaultKeyPresent true, single process (uptime consistent across six samples), bridge outbox backlog growing (1131 at 13:16Z, 1152 at 13:27Z) because outbound delivery is not configured on the host. |
| Founder round engine on live (standing step D5) | A fresh walkthrough company (Walkthrough EFC2E0 Inc., co_walk_efc2e0, comped by the admin route with an audited reason) ran the full flow over HTTP with real sessions: Formation 6,000,000 + 4,000,000; SAFE 10,000 invested; note 5,000 invested; preferred round price lock at 1.00; close. Results: SAFE converted at 0.50 to 20,000 shares; note converted at 0.80 to 6,250 shares; new money 10,000 shares at 1.00; ledger total 10,036,250; proved Cap Table read answered 200 with exactly those five holdings and total 10,036,250; cap table total 10,036,250; all four rounds closed; exactly one conversion manifest; lifecycle e-mails for every round recorded as sent. Receipts: /tmp/live_walkthrough/receipt_2026-11-12.json, /tmp/live_walkthrough/postclose_2026-11-12.json (copied into this folder). The v26.79.0 defects B8 and B9 (doubled founder basis, 503 on the proved read) are gone on live. |
| Screen-by-screen crawl | 85 admin pages, 32 Consortium Partner pages, 22 founder pages in three accounts (owner on BluePrint, walkthrough founder on Walkthrough 147C65 Inc., walkthrough founder after selecting EFC2E0), 23 investor pages, 33 Collective member pages. For each: HTTP status, final URL, heading, console errors, failed requests, suspicious text, screenshot. |
| Analysis | Three independent analysts on different models reviewed the evidence against the source: Consortium Partners (GPT-6 Astra), Capavate founder and investor (Claude Opus 5.5), Collective and Admin (Grok 4.7). Their full documents are appended unchanged in sections 7 to 9. |

One note on the walkthrough script: it stopped at a check that compared the note's converted shares against the price-lock preview taken before the note's elections existed (the preview carried null for the note at that moment). The ledger matched the close preview and the engine transcript. That check is a script ordering issue, not a platform defect; the remaining checks were run read-only by a separate verifier and all passed. A P2 enhancement is recorded for the lock preview to say that a note is awaiting elections instead of showing a smaller fully diluted total.

## 2. Decisions needed from you this week

### 2.1 Guidance text: 1,995 records are still drafts, and the approval card only covers one release

What the live site shows: "This guidance is not available right now." on 20 of 85 admin pages, 4 of 32 partner pages, all 22 founder pages and 8 investor pages. On nine admin pages the sentence replaces the page title, the buttons, the filters and the table headers, so the page cannot be operated from its labels (Templates, Template kinds, Filing rules, Requirements, Tax packages, Review queue, Vehicle events, Verification providers, Filing fee schedules). The partner Learning page is entirely the fallback sentence. The Scheduled jobs page's "scheduled runs are switched off" warning is hidden behind it. The founder dashboard opens with four lines of it.

Why: the releases v26.82.0 to v26.86.0 seeded their guidance as drafts, by design, so that no counsel-grade text is shown unapproved. Live went from v26.79.0 straight to v26.86.0, so all five releases' drafts arrived at once. Counts read from the live admin API: v26.82.0 897, v26.83.0 472, v26.84.0 507, v26.85.0 109, v26.86.0 7, plus 3 Wave 0 items; by audience: all 978, partner 437, admin 281, investor 185, founder 114.

Our defect: the "Approve all drafts from release" card on Admin, Guidance is hard-coded to v26.82.0 (client/src/components/admin/ReleaseApprovalCard.tsx:16). The Post-Install Walkthrough we shipped told you to approve the v26.86.0 drafts there, and the page cannot do it. The server route POST /api/admin/guidance/approve-release accepts any release tag (server/guidanceRoutes.ts:240, server/lib/guidanceStore.ts:584-602), with the typed confirmation "Approve all drafts from release vX" and a reason, and writes one audit row per record.

Your options:
1. You approve v26.82.0 on the page now (897 records), and authorise me to approve the other four releases through the server route with your admin session, one typed confirmation per release, with the reason you choose. Every record gets its own audit entry. This needs your explicit go-ahead because it publishes text to founders, partners and investors.
2. You approve release by release only after reading the text. The registry page lists every record with Open; 1,995 records is several days of reading.
3. A small hotfix changes the card to list every release with pending drafts (S), and page titles and buttons get a non-guidance fallback so a draft can never blank a control (M). This is the right permanent fix regardless of 1 or 2.

My recommendation: 1 now, 3 in the hotfix release.

### 2.2 A founder with more than one company can be moved to another company's paywall without warning (CAP-01, P0, pre-existing)

Observed on live today: after selecting Walkthrough EFC2E0 Inc. the dashboard loaded correctly (PRO); the next page load showed ACME TWV Inc. (FREE) in the switcher and every gated page redirected to "Choose your plan". Cause, found in code: the dashboard's M&A Readiness card calls GET /api/companies/:id/ma-readiness, which reads only an in-memory map that is not filled at boot (server/profileStore.ts:299-302, 150-174), so it answers 404 COMPANY_NOT_FOUND for any new company and, after a restart, for every company until its profile page is opened. The client's global handler treats any COMPANY_NOT_FOUND as "the active company is gone" and silently activates the founder's first company (client/src/lib/queryClient.ts:84-118), which persists server-side (user_prefs). The same trigger exists on the investor dashboard, where an SPV id is requested as a company. Fix: ma-readiness uses the same lookup as the profile route (S); the client recovers only on a dedicated code from the active-company resolver, refreshes its caches and names both companies (M); the paywall names the company (S). This should be in the hotfix before founders with several companies sign in.

### 2.3 Operator steps before founders arrive (no code)

| Step | Evidence | Who |
|---|---|---|
| Repair the seven identity conflicts listed on Admin, Users and Auth; those accounts can be refused at sign-in and at password reset (ADM-05 in section 9). | admin/082_admin_users.png | Avinay, with the logged repair script named on the page |
| Turn on MFA for the admin accounts that will approve live companies (0 of 61 accounts have MFA). | admin/082_admin_users.png | Owner, Avinay |
| Confirm scheduled jobs are meant to be off (MSPV_SCHEDULERS=off was the install instruction while there are no managed vehicles). | admin/074_admin_sections_spvs.png | Owner |
| Retire the test data on live before investors look: archive Walkthrough 147C65 Inc. (D5 is now satisfied) and Walkthrough EFC2E0 Inc. through admin test-data mark plus founder workspace archive (procedure P1); the BluePrint QA rounds and the other parties' labels visible on investor pages (CAP-07). | founder_walkthrough/*, investor/041_investor_dashboard.png | Owner decision; I can do the archiving with your go-ahead |
| Decide whether the Collective bridge should be configured or the outbox growth accepted; Sync Status says 0 queued while the bridge page says 1152 (ADM-04 in section 9). | admin/076_admin_sync.png, admin/007_admin_bridge.png | Owner, Avinay |
| Publish a Collective membership price if investors are to join this week; checkout cannot start without it and the fees page already says so (ADM-02 in section 9). | admin/028_admin_fees.png | Owner |

## 3. Consolidated P0 and P1 list

| ID | Area | Severity | What a user sees | Age | Fix size |
|---|---|---|---|---|---|
| CAP-01 | Capavate | P0 | Multi-company founder silently switched to first company and its paywall | pre-existing | S + M |
| G-01 | All | P1 | Guidance fallback everywhere; nine admin pages unusable from labels; approval card limited to v26.82.0 | new (card since v26.82.0) | operator + S + M |
| CAP-02 | Capavate | P1 | Activity log and dashboard activity mix every company the founder owns (server/routes.ts:5142-5207 ignores companyId) | pre-existing | S |
| CAP-03 | Capavate | P1 | Converted SAFE and note holders show USD 0.00 invested on the cap table | pre-existing | M |
| CAP-04 | Capavate | P1 | "Subscribed" dashboard tile can never show a number while a Formation round exists | pre-existing | S |
| CAP-05 | Capavate | P1 | M&A Readiness shows a fabricated 30-day trend and deltas | pre-existing | S |
| CAP-06 | Capavate | P1 | Investor dashboard treats an SPV id as a company (403 and 404 per load) | pre-existing | S |
| CAP-07 | Capavate | P1 | Test data and other parties' labels visible on live investor surfaces | data | operator |
| CAP-08 | Capavate | P1 | Paywall redirect does not say which company or why | pre-existing | S |
| CP-02 | Partners | P1 | Onboarding asks for KYC and signatory ID with no named recipient or secure route | pre-existing | M |
| CP-13 / ADM-07 | Partners | P1 | Guidance fallback removes whole partner workflows (Learning page, review-queue actions, fee form semantics) | new effect of G-01 | with G-01 |
| ADM-01 (CP) | Admin | P1 | /admin/partners hit a burst of 502s during the crawl; afterwards the same endpoints answered in 79 to 650 ms. Not reproduced; needs host log correlation; the page also presents a failed load as "0 partners" (ADM-02 CP) | unknown | investigate |
| ADM-03 (CP) | Admin | P1 | Partner P&L shows unknown-currency amounts as USD and misreports one entry as mixed currency (PartnerPL.tsx:111-127) | pre-existing | S |
| ADM-04 (CP) | Admin | P1 | Scheduled jobs are off and the warning that says so is the guidance fallback | new effect of G-01 | with G-01 |
| COL-01 | Collective | P1 | Membership page treats a non-member as a pricing outage and fires six refused calls | pre-existing | S |
| COL-02 | Collective | P1 | My Membership says the load failed when the account has no membership | pre-existing | S |
| COL-03 | Collective | P1 | Terms and Privacy in the Collective shell are behind the member gate | pre-existing | S |
| ADM-01 (COL) | Admin | P1 | Guidance fallback replaces titles and controls on nine admin pages | new effect of G-01 | with G-01 |
| ADM-02 (COL) | Admin | P1 | Collective checkout cannot start: no published membership price | configuration | operator |
| ADM-03 (COL) | Admin | P1 | Admin dashboard funnel shows 1500% and 14600% and raw step names | pre-existing | S |
| ADM-04 (COL) | Admin | P1 | Sync Status says outbound queue 0 while 1152 events are queued | pre-existing | S |
| ADM-05 (COL) | Admin | P1 | Seven identity conflicts can refuse password reset and sign-in | data | operator |

Totals across the three analyses: 1 P0, 20 P1 rows above (two are grouped extensions of G-01), 39 P2, 13 P3. Every P2 and P3 is listed with evidence, code location, suggested fix and size in sections 7 to 9. The two analysts' ADM numbering overlaps (each used ADM-01 onward); the area in brackets tells them apart.

## 4. Proposed hotfix release v26.86.1 (not built; for your approval)

Small, additive, no functionality removed, each item with tests and the standing gates:

1. Release approval card lists every release tag with pending drafts; titles and buttons never render the guidance fallback (G-01).
2. ma-readiness lookup parity with the profile route; client active-company recovery only on a dedicated code, with cache refresh and a notice; paywall names the company (CAP-01, CAP-08).
3. Activity log filtered to the active company (CAP-02).
4. Collective membership pages state "not a member" first and stop calling member-only endpoints; Terms and Privacy outside the gate (COL-01, COL-02, COL-03).
5. Investor dashboard resolves SPV ids through the vehicle routes (CAP-06).
6. Partner P&L: no USD assumption for unknown currency; honest mixed-currency message (ADM-03 CP).
7. Sync Status reads the same outbox count as the bridge page (ADM-04 COL); funnel percentages bounded and labelled (ADM-03 COL).
8. Relationship Map and Portfolio read the same list (CP-03, P2 but same root as 6).

Everything else stays in the backlog with its severity. CAP-03 (converted holders' invested amounts) and CAP-05 (fabricated trend) deserve their own decision because they change what a cap table and a readiness score say.

## 5. Limits of this walk

- Partner page screenshots are 1440 by 900 viewport captures (the partner layout scrolls inside a container), so below-the-fold statements in section 7 are source-derived and say so.
- The EFC2E0 cap table, rounds and waterfall pages were not captured visually because of CAP-01; their figures rest on the API receipts in section 1. The 147C65 pages were captured and their arithmetic matches that company's records.
- No buttons, uploads, payments, invitations or destructive actions were exercised outside the engine walkthrough's own company.
- The 502 burst on /admin/partners happened once while four crawlers ran in parallel; it is reported as an incident to correlate with host logs, not as a proven defect.

## 6. Files

- This report and the three analyst documents: live_walkthrough_2026-11-12/ in the build repository and the project files.
- Engine receipts: receipt_2026-11-12.json (walkthrough), postclose_2026-11-12.json (read-only verification), trace JSONL beside them (bodies redacted of passwords and tokens by the script).
- Crawl results: results.json per persona, screenshots per route.
- Scripts used: live_walkthrough_v26_86_0.mjs (copy of the v26.80.0 runner with the version pin moved to 26.86.0 and the vault key check added), postclose_verify.mjs, crawl.mjs, repro_switch.mjs, repro_switch2.mjs.
