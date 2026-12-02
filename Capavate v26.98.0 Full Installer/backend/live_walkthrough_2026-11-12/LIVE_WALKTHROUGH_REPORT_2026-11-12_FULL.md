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

## 7. Appendix A: Consortium Partners findings (analyst: GPT-6 Astra)

# Consortium Partner walkthrough findings

Reviewed the 12 November 2026 evidence against the installed source checkout at `/home/user/workspace/build/capavate`. The review covers all 32 partner route entries and their screenshots, the post-login screenshot, and 15 admin route entries/screenshots, including the requested vehicle-fees tab and the Fees & Billing overview.

## Summary

- **Newly reported actionable findings:** 18 total: P0 0, P1 4, P2 12, P3 2. These are not all new regressions; most are pre-existing issues newly identified in this review.
- **Additional effects of the already-known guidance issue:** two grouped P1 entries, CP-13 and ADM-07. These should extend the existing P1, not create two more independent root-cause tickets. Including these extensions, this document contains 20 entries: P0 0, P1 6, P2 12, P3 2.
- **Highest priorities:** clarify the secure onboarding handoff, investigate the `/admin/partners` 502 incident, correct Partner P&L currency handling, and confirm whether scheduled jobs are intentionally disabled before relying on managed-vehicle automation.
- **First-day assessment:** a new partner can find the navigation but is not given a clear first action on the Dashboard. Referrals dominate both Dashboard and Clients, the onboarding checklist asks for off-platform actions without a named contact, and the new Learning page is unreadable because all its instructional text is unavailable.
- **Limits:** the partner PNGs are 1440×900 viewport captures, not full-page captures. Below-fold claims in this report are explicitly source-derived; buttons, writes, downloads, uploads, invitations, payments and destructive actions were not exercised. Admin long-page images were reviewed, with readable crops where needed.
- **Read-only compliance:** no credentials, login, live-server requests or application-data changes were made. No protected company record was inspected; only supplied screenshots were read where that company appeared.

Evidence paths below are relative to `/tmp/live_walk/`. Source paths are relative to `/home/user/workspace/build/capavate/`. `partner idx N` and `admin idx N` mean the matching `.pages[]` entry in that area's `results.json`. For pre-existing classification, the relevant code was compared with the available `v26.80.0` baseline, which predates v26.82.0.

## Partner findings

### CP-01: Dashboard and Clients put referral promotion before the user's actual work

- **Classification:** P2; adjustment; Consortium Partner, Dashboard and Clients.
- **Evidence:** `partner/006_collective_partner_dashboard.png`, `partner/004_collective_partner_clients.png`, and `partner/00_after_login.png`; partner idx 6 and 4. Both route screenshots show the same large company-referral panel followed by founder introduction requests. Neither shows dashboard work or the client list in the first viewport.
- **Actual versus expected:** both pages lead with referral acquisition instead of answering “What should I do first?” or “Where are my clients?” Dashboard metrics and a welcome band do exist further down in source; they are not absent, but their priority is inverted.
- **Source:** `client/src/pages/partner/PartnerDashboard.tsx:325-327` inserts both panels before the welcome band at `352-381`; `client/src/pages/partner/PartnerClients.tsx:123-125` puts them before query status, search/filter controls at `146-171`, and the client table at `174`.
- **Fix and size:** M. Put an onboarding/next-action summary and primary work items first on Dashboard. Put the client count, search and list first on Clients. Collapse or relocate referral promotion, keeping genuine incoming requests visible as a compact action count.
- **Age:** pre-existing; the same referral-before-content ordering is present in v26.80.0.

### CP-02: Onboarding requests identity documents without a clear secure handoff

- **Classification:** P1; adjustment; Consortium Partner, Onboarding.
- **Evidence:** `partner/015_collective_partner_onboarding.png`; partner idx 15. The first two incomplete items say “Upload organisation KYC document” and “Upload authorised signatory ID”, then disclose that there is no upload control and tell the partner to send the documents to their “chapter admin”.
- **Actual versus expected:** the page honestly labels the steps as manual and self-attested, but does not identify the recipient or a secure delivery route. A new partner cannot confidently complete the first sensitive task. The progress explanation also leads with implementation language such as optimistic checkboxes and rollback rather than the next action.
- **Source:** `client/src/pages/partner/OnboardingChecklistPage.tsx:63-78`; further source-only friction at `97-134`: a raw Team path, “Pipeline → New deal” when the captured Pipeline says “Add company”, vague first-client instructions, an unsupported SSO task with a “required” sentence, and a manually arranged go-live review.
- **Fix and size:** M. Name the responsible onboarding contact and an approved secure handoff, with a clear contact/request button if upload is not supported. Rename the manual steps to “Provide…” rather than “Upload…”. Link to the real Team, Pipeline and company-add actions; separate unavailable roadmap tasks. Keep the distinction between recorded and self-attested completion, but move the technical explanation into details.
- **Age:** pre-existing; the checklist and manual-support copy are present before v26.82.0. This finding does not claim that documents have been sent insecurely.

### CP-03: Relationship Map says Portfolio has five companies while Portfolio shows seven

- **Classification:** P2; bug; Consortium Partner, Relationship Map and Portfolio.
- **Evidence:** `partner/022_collective_partner_relationships.png` shows Portfolio **5** and promises the figures “always” match the corresponding screens. `partner/018_collective_partner_portfolio.png` shows **7 distinct company rows**; partner idx 22 and 18.
- **Actual versus expected:** the same firm's two views count different universes of companies. The Reconcile explanation says it cannot change these figures, so that button is not a repair for this discrepancy.
- **Source:** `server/partnerRelationshipSurfaceCounts.ts:87-91` counts only private portfolio-profile rows from `listPortfolioCompanies()`. The Portfolio route at `server/partnerRoutes.ts:1948-1976` uses `readDurablePartnerCompanyCandidates()` and attaches a private profile only if one exists. `client/src/pages/partner/PartnerRelationships.tsx:207-209` makes the always-matches claim.
- **Fix and size:** M. Use one shared company-set reader, including the same visibility filters, for Portfolio and the Relationship Map count. Add a fixture with a durable company relationship but no private profile and assert count/list parity. Do not “fix” the number by excluding legitimate companies.
- **Age:** pre-existing; both differing readers exist in v26.80.0.

### CP-04: A metadata-only file still offers a View action that requests absent bytes

- **Classification:** P2; bug; Consortium Partner, Files.
- **Evidence:** `partner/007_collective_partner_files.png`; partner idx 7. A “New file” row shows `0 bytes`, `metadata only`, and an active “View” action.
- **Actual versus expected:** the page knows the row has no file content, but offers the normal content action anyway. The click was not exercised; the code shows it unconditionally requests the download endpoint.
- **Source:** `client/src/pages/partner/PartnerFiles.tsx:137-158` performs the download request without checking `hasBytes`; `240-255` renders View independently of the metadata-only condition.
- **Fix and size:** S. Do not offer View when `hasBytes === false`. Offer a clearly named upload/replacement path if supported, or explain that this legacy row contains only metadata. Keep delete subject to the existing role restriction.
- **Age:** pre-existing; the relevant file is unchanged from v26.80.0.

### CP-05: Messages tells a partner to follow an investor workflow

- **Classification:** P2; copy edit; Consortium Partner, Messages.
- **Evidence:** `partner/012_collective_partner_messages.png`; partner idx 12. The empty conversation area tells the partner to “Soft-circle a round or accept an invitation to enter cap-table channels”, despite the page offering “New message”.
- **Actual versus expected:** investor acquisition instructions are used for the partner persona. A partner needs a clear description of whom they can contact and how to start or receive a conversation.
- **Source:** `client/src/components/comms/MessagesPage.tsx:583-589` distinguishes founder from everybody else, assigning the investor wording to partners.
- **Fix and size:** S. Add partner-specific empty-state text and a direct New message action, retaining any genuine recipient or permission requirements.
- **Age:** pre-existing; the same default branch exists in v26.80.0.

### CP-06: Promotion notifications cannot be distinguished by company or deal

- **Classification:** P2; copy edit; Consortium Partner, Notification center.
- **Evidence:** `partner/014_collective_partner_notifications.png`; partner idx 14. Four rows have the same title, “Your Deal Room promotion was approved”. Three bodies merely repeat “Status: approved”; the fourth adds reviewer notes but no deal/company identity.
- **Actual versus expected:** dates distinguish notification events, but not the business item they concern. A partner managing multiple introductions cannot scan the queue to identify the approved promotion.
- **Source:** `server/promotionModerationRoutes.ts:293-301` generates a generic title and status/notes body. The screenshot's notification-kind badge is already human-readable, so raw event-key formatting is not an additional defect here.
- **Fix and size:** S/M. Include the safe company/deal display name and promotion context in new notifications; preserve or supply a valid deep link. Do not expose names that the recipient is not entitled to see.
- **Age:** pre-existing; the notification writer is unchanged from v26.80.0.

### CP-07: Tax Forms silently starts with a US form and jurisdiction

- **Classification:** P2; adjustment; Consortium Partner, Tax Forms.
- **Evidence:** `partner/029_collective_partner_tax_form.png`; partner idx 29. The form starts with W-9 and US. `partner/024_collective_partner_settings.png` shows the firm's profile country as Canada.
- **Actual versus expected:** a generic hard-coded initial selection can look like the platform has determined the correct tax treatment. The profile country alone is not enough to determine the right tax form either.
- **Source:** `client/src/pages/partner/PartnerTaxForm.tsx:82` initializes `formType: "W-9", jurisdiction: "US"` without a user choice.
- **Fix and size:** S. Start with explicit “Select jurisdiction” and “Select form” states, or show a clearly labelled suggestion that requires confirmation. Keep the existing professional-advice disclaimer and do not automatically substitute a Canadian form.
- **Age:** pre-existing; the same defaults exist in v26.80.0.

### CP-08: Settings separates profile edits from Save with unrelated controls

- **Classification:** P2; adjustment; Consortium Partner, Settings.
- **Evidence:** `partner/024_collective_partner_settings.png`; partner idx 24. The first viewport contains the complete visible profile fields and the beginning of the benchmarking panel, but no profile Save action. Results text also records unavailable guidance elsewhere on this page.
- **Actual versus expected:** a profile editor must scroll through separately saved settings to find its Save button. The benchmarking switch saves immediately, while the profile requires an explicit save; these are materially different interaction models.
- **Source:** `client/src/pages/partner/PartnerSettings.tsx:79-87` saves benchmarking separately; `372-374` wires the switch directly to its mutation. `390-400` places the new verification-provider card before the profile Save button. The provider card has its own save at `client/src/components/partner/VerificationProviderCard.tsx:92-94`.
- **Fix and size:** S/M. Put Save profile inside or immediately after the profile editor, or use a sticky unsaved-changes bar. Label independent controls as applying immediately and keep their status/error messages local.
- **Age:** the distant profile Save and immediate benchmarking save are pre-existing. The new provider card in the v26.82-v26.86 series adds another intervening section; that worsening is new.

### CP-09: Managed Founders exposes a machine classification

- **Classification:** P3; copy edit; Consortium Partner, Managed Founders.
- **Evidence:** `partner/011_collective_partner_managed_founders.png`; partner idx 11. The page prints `Capability profile: angel_network`, while the shell already uses the readable “Angel network” label.
- **Actual versus expected:** the same classification has a human label in one place and a raw enum in another.
- **Source:** `client/src/pages/partner/PartnerManagedFounders.tsx:907` directly interpolates `capability.partnerType`.
- **Fix and size:** S. Reuse the established partner-type display label, with a truthful “Not classified” fallback.
- **Age:** pre-existing; the interpolation is present in v26.80.0.

### CP-10: SPV templates still require manual copying into the create form

- **Classification:** P3; enhancement; Consortium Partner, SPV Templates.
- **Evidence:** `partner/026_collective_partner_spv_templates.png`; partner idx 26. The page explains that applying a template only records its use and displays values for copying. This disclosure is honest.
- **Actual versus expected:** a reusable template does not eliminate repeated data entry in the vehicle-creation flow. This is a workflow improvement, not a claim that the existing button creates a vehicle.
- **Source:** `client/src/pages/partner/PartnerSpvTemplates.tsx:567-581` explicitly says that the create form is not filled in and no SPV is created; the apply action's description at `775` repeats the manual handoff.
- **Fix and size:** M. Add a “Create vehicle from template” path that prefills supported fields, visibly identifies the applied template/version, and requires review, validation and the existing signed sign-off. Keep saved templates immutable where current policy requires it.
- **Age:** pre-existing; the manual handoff is present before v26.82.0.

### CP-11: SPV loading needs a bounded slow-request recovery path

- **Classification:** P2; enhancement; Consortium Partner, SPV Engine.
- **Evidence:** `partner/025_collective_partner_spv_engine.png`; partner idx 25. The captured direct route is still at “Loading…” with no recorded failed request. The `/funds` and `/spvs` aliases in idx 8 and 27 render the vehicle list, so this evidence does not prove a permanently stuck page.
- **Actual versus expected:** the loading branch offers no elapsed-time explanation or retry while a request remains pending. There is a good error/retry state after rejection, but a request that never settles will not reach it.
- **Source:** `client/src/pages/partner/PartnerSpvEngine.tsx:551-560`, `1994`, and `2004-2023`; `client/src/lib/queryClient.ts:119-175` supplies no timeout or abort signal for this request. `server/spvEngineRoutes.ts:1100-1140` lists vehicles and performs per-vehicle pending-listing and carry-configuration reads.
- **Fix and size:** M. Measure the list request under realistic vehicle counts, aggregate per-vehicle reads where practical, and add a bounded request/slow-state with a safe retry. Preserve the existing explicit distinction between loading failure and an empty vehicle portfolio.
- **Age:** pre-existing request/loading structure. The screenshot establishes a pending capture only, not when a production performance regression began.

### CP-12: Billing opens on earnings rather than the partner's account obligations

- **Classification:** P2; adjustment; Consortium Partner, Billing.
- **Evidence:** `partner/003_collective_partner_billing.png`; partner idx 3. The first panel is Company referral earnings and the selected tab is Referral Commissions. Subscription, SPV Fees and Invoices are separate tabs.
- **Actual versus expected:** a new partner opening Billing to check the plan, what is due, or whether setup is complete instead sees empty earnings and a configured 0% commission rate. The page does correctly explain that acquisition fees, investment commissions and subscription charges are separate; this is not a finding that the zero is fabricated.
- **Source:** `client/src/pages/partner/PartnerBilling.tsx:2580-2585` defaults to `referral`; `2638-2648` places earnings before the tab strip.
- **Fix and size:** M. Add a Billing overview with plan status, next obligation, unpaid invoices and earnings as distinct sections, or default first-time users to Subscription while preserving explicit tab deep links.
- **Age:** pre-existing; the default and panel ordering are present before v26.82.0.

### CP-13: Known guidance issue removes whole partner workflows, not just help text

- **Classification:** P1; bug; extension of the already-known guidance issue, not a new root-cause ticket.
- **Pages and evidence:** Consortium Partner. `partner/010_collective_partner_learning_first_managed_vehicle.png` and idx 10 replace the page title, lesson headings, instructions and action labels with the unavailable sentence. `partner/023_collective_partner_review_queue.png` and idx 23 replace the title, explanatory text, two filter labels and empty-state text. `partner/009_collective_partner_incoming_appointments.png` and idx 9 show two unavailable sentences instead of useful context. Settings idx 24 records the same fallback; its provider controls are below the captured viewport.
- **Actual versus expected:** first-vehicle education is effectively unusable, and review filters are indistinguishable. Operational navigation and basic action names need to remain comprehensible even when explanatory guidance is not approved.
- **Source:** `client/src/pages/partner/PartnerLearningFirstVehicle.tsx:13-17`; `client/src/pages/partner/ReviewQueue.tsx:14-23`; `client/src/components/reviewQueue/ReviewQueueList.tsx:83-103`; `client/src/pages/partner/IncomingAppointments.tsx:15-16`; `client/src/components/partner/VerificationProviderCard.tsx:33-36,60-97`. Learning seeds are present in `migrations/0278_mspv_w1_guidance_seed.sql:466-477`; the review page-title seed is at `849`. No missing seed was established here.
- **Fix and size:** M, alongside the existing approval work. Review and approve the intended release records through the authorized process. Separately ensure page titles, navigation/filter labels and operational warnings have a stable, approved fallback; do not invent or auto-approve legal guidance.
- **Age:** new surface effects in the v26.82-v26.86 releases. Deduplicate against the known P1.

## Admin findings

### ADM-01: The partner-management visit encountered a broad 502 incident

- **Classification:** P1; operator step; Admin, Consortium Partners.
- **Evidence:** `admin/057_admin_partners.png`; admin idx 57. The document returned HTTP 200, but nine API requests returned 502. The roster and lifecycle funnel are unavailable. Later, `admin/072_admin_sections_partners.png`/idx 72 shows 19 partners without recorded failed requests.
- **Actual versus expected:** the administrative shell can load while its actual partner work is unavailable. The failures span page-specific and shared shell endpoints; this is not evidence that there are zero partners or that the roster query alone caused the outage.
- **Source and investigation:** see the request/latency analysis immediately below. There are synchronous, unpaginated and repeated database reads worth profiling, but the supplied evidence contains no server/proxy timing, process-restart or lock logs proving the cause.
- **Fix and size:** M for investigation and targeted remediation. Correlate the capture window with proxy upstream errors, process restarts, event-loop delay, database busy/lock events and request duration. Reproduce safely with representative data off production. Add pagination and aggregate repeated reads if profiling supports it. Do not simply increase timeouts or claim a proven query-caused outage.
- **Age:** the incident is newly observed in this crawl; its start date and release attribution are unknown. The identified unbounded/repeated read patterns predate v26.82.0.

### ADM-02: Failed partner loading is also presented as zero partners and empty classifications

- **Classification:** P2; bug; Admin, Consortium Partners.
- **Evidence:** `admin/057_admin_partners.png`; admin idx 57. The page says `Partners (0)`, “Could not load partners. Please retry”, and `Classification (0)` / “No partners in view”. The roster message has no local retry button; the lifecycle funnel does.
- **Actual versus expected:** the red error is useful, but the zero headings and empty classification state assert business facts that were never read. The roster's instruction to retry should have a direct action.
- **Source:** `client/src/pages/admin/Partners.tsx:98-104` disables retry and substitutes an empty array; `192-199` substitutes total zero and renders text-only error; `293-307` derives the classification zero/empty state from the failed roster. Classification fetching is disabled without partner IDs at `111-124`.
- **Fix and size:** S. Use “Unavailable” or an uncounted heading while the roster is failed, gate downstream classifications on successful roster data, and expose `refetch()` on the roster error. Keep real empty results distinct from failed reads.
- **Age:** pre-existing; these fallbacks and the missing roster retry exist in v26.80.0.

### ADM-03: Partner P&L invents USD for unknown denominations and misdiagnoses one entry as mixed currency

- **Classification:** P1; bug; Admin, Partner P&L.
- **Evidence:** `admin/054_admin_partner_pl.png`; admin idx 54. One entry is shown, the totals read “Not one figure”, and the explanation says “These 1 entries are recorded in more than one currency”. It then says an unrecorded denomination is reported in USD. The row displays `$25,000,000.00` funded and `$890.00` billable.
- **Actual versus expected:** a missing denomination is not multiple recorded currencies and is not USD. The displayed row also has a vehicle reference/name, so “not linked to an SPV” is not a safe explanation for this missing denomination. Amounts with a known denomination must carry that denomination through the row formatter; unknown-currency minor units must not become a dollar amount.
- **Source:** `client/src/pages/admin/PartnerPL.tsx:31-47` omits entry currency from its interface; `90-96` defaults the formatter to USD; `111-127` conflates missing and mixed currencies and contains the stale USD-default claim; row calls at `313` and `327` omit currency. The server at `server/lib/partnerFeeAdminRoutes.ts:508-509` returns currency or null and at `560-623` separately returns `entriesWithoutRecordedCurrency` and `unrecordedCurrencyMinor`, which this explanation does not use.
- **Fix and size:** M. Carry each row's ISO currency into formatting, remove the USD default for unknown money, and give no entries, one known currency, multiple known currencies and unknown denominations separate states. Check whether a valid historical fee-currency stamp exists for linked engine vehicles: the query names both legacy and engine vehicles but currently takes its fallback currency only from the legacy vehicle join. Do not infer a fee's denomination merely from an unrelated vehicle setting. Surface genuinely unlabelled amounts as unlabelled minor units pending reconciliation, not as dollars. Test USD, CAD, a non-two-decimal currency, mixed currency, null currency and an empty filter.
- **Age:** pre-existing. The incorrect scope prose and row formatter calls are already in v26.80.0; this is not caused by the new annual-vehicle-fee label.

### ADM-04: Scheduled jobs appear disabled, but the operational warning is unreadable

- **Classification:** P1; operator step; Admin, Scheduled jobs and Compliance console.
- **Evidence:** `admin/048_admin_mspv_schedulers.png`; admin idx 48. A standalone unavailable-guidance sentence appears above Jobs, and every listed job says “No run recorded”. This includes annual vehicle fees, filing calendars, review queue and membership renewal.
- **Actual versus expected:** source inspection identifies the standalone sentence as the branch rendered only when `view.off` is true. The unavailable text hides “Scheduled runs are switched off in this environment. A job runs only when an administrator starts it here.” No-run history alone would not prove that jobs are off; the conditional warning provides the stronger evidence.
- **Source:** `client/src/pages/admin/Schedulers.tsx:115`; `server/lib/operations/console.ts:332-347` derives `off` from `schedulersDisabled()`; `server/lib/mspvSchedulers.ts:73-75` disables timers for the explicit environment switch or a test environment. `migrations/0298_mspv_w3_guidance_seed.sql:366` supplies the draft warning. The Compliance console has the same warning at `client/src/pages/admin/Console.tsx:298`.
- **Fix and size:** S/M. The operator must confirm whether disabling was intentional and what replacement process exists. Before enabling jobs, confirm fee/configuration readiness and due-item safety, then verify durable scheduled runs. Do not press every “Run now” button as a diagnostic. Render scheduler on/off state as a stable operational status independent of guidance approval.
- **Age:** newly observed host condition; when or why it was set is unknown. The scheduler warning surface was added in the v26.82-v26.86 series. The unreadable text is an extension of the known guidance problem, but the disabled automation requires its own operator decision.

### ADM-05: Fee tables bury actions beyond a narrow horizontal viewport

- **Classification:** P2; adjustment; Admin, Partner fees and Vehicle fees.
- **Evidence:** `admin/031_admin_fees_vehicle_fees.png` and `admin/052_admin_partner_fees.png`; admin idx 31 and 52. At the captured 1440-pixel width, the main navigation plus the Fees & Billing subnavigation leave a narrow table. Long trigger/precedence paragraphs make rows very tall, and the right-hand action text is visibly clipped.
- **Actual versus expected:** the operator has to reconcile long fee descriptions and scroll horizontally to reach row actions. A full-page screenshot is not evidence that the entire table is visible; the right edge remains outside the table's viewport.
- **Source:** `client/src/pages/admin/AdminFeesConsolidated.tsx:3898-4327` renders partner fee schedules; the nested fixed-width subnavigation/content grid is at `5313`, and the schedules are embedded again in the vehicle-fees area at `5479`. `client/src/components/admin/pricing/PricingHubPanels.tsx:501-510` adds useful precedence explanation above them.
- **Fix and size:** M. Keep the fee name, amount/currency, effective dates and row actions visible together. Move repeated long explanations into expandable details, make actions sticky or use a compact menu, and provide an obvious horizontal-scroll affordance when needed.
- **Age:** the shared schedule table and narrow nested navigation pattern are pre-existing. Their reuse on the newer vehicle-fees page extends the problem; no claim is made that actions are absent or nonfunctional.

### ADM-06: Global taxonomy retirement is a one-click action with no impact preview

- **Classification:** P2; enhancement; Admin, Partner Classification Taxonomy.
- **Evidence:** `admin/056_admin_partner_taxonomy.png`; admin idx 56. The full 7673-pixel screenshot has Retire controls on every sector and sub-sector, next to ordinary classification labels.
- **Actual versus expected:** the source shows these buttons immediately mutate the global taxonomy. An administrator should be told which classification they are retiring and the effect on current assignments and future selection before changing shared classification.
- **Source:** `client/src/pages/admin/PartnerTaxonomyAdmin.tsx:124-140` performs DELETE/PATCH for retire/reinstate; `275-291` directly calls the mutation from the sector button. Retirement is reversible through Reinstate, so this is not a finding of permanent deletion.
- **Fix and size:** S/M. Add a confirmation/impact summary naming the sector or sub-sector and its current usage if available. Explain whether existing assignments remain visible and offer a clear reinstatement path.
- **Age:** pre-existing; the relevant file predates v26.82.0.

### ADM-07: Known guidance issue obscures fee and compliance form semantics

- **Classification:** P1; bug; extension of the already-known guidance issue, not a new root-cause ticket.
- **Pages and evidence:** Admin. `admin/042_admin_managed_fees.png`/idx 42 shows repeated unavailable instructions alongside Record charge and Record disbursement controls. `admin/047_admin_mspv_fee_schedules.png`/idx 47 replaces the page heading and form/selection labels. `admin/045_admin_mspv_console.png`/idx 45 obscures retention/configuration explanations. Scheduled-off state is addressed separately in ADM-04.
- **Actual versus expected:** operators can see or reach consequential financial/configuration actions without the intended meaning and prerequisites. The issue is more serious than missing optional help.
- **Source:** `client/src/pages/admin/AdminManagedFees.tsx:88,127` exposes the submit controls; `client/src/pages/admin/FeeSchedules.tsx` reads guidance for its screen; `client/src/pages/admin/Console.tsx:217-224,268-272,310-316` uses guidance for owner-config labels and retention state.
- **Fix and size:** M, coordinated with the existing guidance approval task. Review the relevant release guidance before operating these forms. Ensure stable page/control labels and safety-critical state explanations remain readable; do not guess values from an unlabeled control or auto-approve policy text.
- **Age:** new effects from v26.82-v26.86 surfaces. Deduplicate against the known guidance P1.

## What `/admin/partners` requests and what could stall

Admin idx 57 recorded the following failed GETs. A document-level HTTP 200 did not mean that the application APIs succeeded.

| Request | Observed status | Responsibility |
|---|---:|---|
| `/api/admin/partners?` | 502 | Main partner roster |
| `/api/admin/partners/metrics/funnel` | 502 | Lifecycle, seat and referral metrics |
| `/api/partner-taxonomy` | 502 | Classification filter options |
| `/api/auth/me?userId=u_admin` | 502 | Shared authentication/context |
| `/api/legal/consent/acknowledgement` | 502 | Shared consent state |
| `/api/investor/invitations` | 502 | Shared invitation state |
| `/api/notifications?surface=admin` | 502 | Admin notifications |
| `/api/notifications/stream?surface=admin` | 502 | Notification stream |
| `/api/admin/audit-chain-health` | 502 | Shared audit-health status |

After a successful roster response, `client/src/pages/admin/Partners.tsx:111-124` additionally requests `/api/admin/partner-classifications?partnerIds=...` in one batch. The failed roster means there were no IDs to enable that request in this capture; it is not one of the nine observed 502s.

- **Roster read:** `server/lib/partnerFeeAdminRoutes.ts:434-465` synchronously selects every matching partner contact, without pagination. It parses `metadata_json` for each row and applies name/email searching in JavaScript after the database read. This is a scaling and lock-contention exposure, not proof that 19 partners can explain the incident.
- **Funnel read:** `server/adminPartnerLifecycleRoutes.ts:174-239` calls `getAllContacts()`, filters partners in memory, then loops through seat reports and seat-cap resolution for each partner. The imported store is `server/adminContactsStore.ts`, not the CRM store. Its `readAllContactsFromDb()` at `450-458` reads every contact kind and converts rows before the partner-only filter.
- **Repeated seat work:** `server/partnerWorkspaceStore.ts:1393-1435` reads active team rows and then calls `countActiveSeats()` separately. The funnel also calls `resolvePartnerSeatLimit()` for each partner; the contact read is in `server/lib/partnerFeeResolver.ts:293-302`. A grouped database read would avoid repeated synchronous work as the roster grows.
- **Synchronous database:** `server/db/connection.ts:149` opens the SQLite driver synchronously and `229` configures a five-second busy timeout. A database wait can therefore hold up the Node process; this is a plausible mechanism requiring timing/lock evidence, not an established diagnosis.
- **Audit-health endpoint:** this is not a full-chain hashing operation on every request. `server/adminPlatformStore.ts:2646-2655` returns the stored health snapshot; its reader at `575-591` reads the small health/anchor state. Do not attribute the outage to expensive audit verification without other evidence.
- **Incident interpretation:** failure of unrelated shared endpoints as well as roster/funnel reads points to a wider process, upstream or database availability event. Only logs and timing can distinguish overload, restart, lock contention and proxy behavior. The later 19-partner overview supports recovery, but does not establish duration.

## Checked and acceptable

These are limited read-only observations, not certification that writes or every hidden tab work.

- **Add Portfolio Company and Partner Agreement:** partner idx 1 and 2, `001_collective_partner_add_portfolio_company.png` and `002_collective_partner_agreement.png`, show an identifiable company-add workflow and an agreement record. No failed requests were captured and no submit/sign action was performed.
- **Contacts, Notes and Tasks:** partner idx 5, 13 and 28 show understandable list/workspace pages with visible next actions. Files has a real file picker and honest metadata-only labelling; its remaining View issue is CP-04.
- **Pipeline and Persona tools:** partner idx 17 and 16 render usable controls without captured request failures. Pipeline's Add company label is clear; the mismatch is in the onboarding instruction, not that button.
- **Portfolio:** partner idx 18 renders seven named companies and explains how Portfolio differs from Clients and Add Portfolio Company. Registration states are labelled rather than silently treating every company as fully registered. The count discrepancy is CP-03.
- **SPV route aliases:** partner idx 8 and 27 intentionally resolve `/collective/partner/funds` and `/collective/partner/spvs` to `/collective/partner/spv-engine`, with vehicle cards loaded. The cards distinguish target raise from committed funding and describe lifecycle status as distinct from launch attestation. No false claim of a permanently stuck direct route is made.
- **SPV template disclosure:** partner idx 26 explicitly discloses that template use does not create a vehicle or prefill the form. The proposed improvement is CP-10, not a deception finding.
- **Billing disclosure:** partner idx 3 explicitly separates company referral earnings, investment commissions and subscription charges, and states why the visible commission ledger is zero. Unseen billing tabs were not interactively tested.
- **Team:** partner idx 30, `030_collective_partner_team.png`, explains invitation delivery and presents roles/seat information and pending invitations. A missing name is identified as missing rather than fabricated.
- **Privacy and legal pages:** partner idx 20, 21 and 31 show Privacy & data controls, Privacy Policy and Terms of Service. No export, deletion or legal-consent action was exercised.
- **Posts:** partner idx 19 renders the feed and composer. The captured account is a test partner and some posts visibly have QA/test content; this alone does not prove data leakage or authorize deleting those records.
- **Partner directory permission gate:** partner idx 32 captures `/api/collective/partners/public` returning 403, but the page provides an explicit partner-context explanation and switch navigation. This is not the known investor `/api/partner/me` 403 and is not evidence of a blank page.
- **Consortium applications and responders:** admin idx 23 and 55 show understandable empty queues and an Add responder action. Empty responder configuration is an operator readiness consideration before offering that service, not proof of a broken list.
- **Partner section overview:** admin idx 72 successfully shows 19 partners and navigation into the relevant administration areas. This is useful contrast with the failed roster capture.
- **Fees & Billing overview, source map and billing operations:** admin idx 28, 53 and 51 make source/precedence relationships visible. The source map's Collective bridge issue is already known and is not relogged here. The 25 unpriced tier/cadence pairs include inactive/archived offerings; that count alone is not evidence that the active annual partner plan cannot be purchased.
- **Vehicle fees and partner-fee schedules:** admin idx 31 and 52 explicitly distinguish the one-time deployment fee, annual vehicle fee and settings not charged by the platform in this release. The annual vehicle fee of zero is labelled as a genuine configured default, not an absent price. The table layout remains ADM-05.
- **Taxonomy:** admin idx 56 was checked through the bottom of the full screenshot, including the later sectors and “Other” requiring free text. The taxonomy is populated; the operational safeguard improvement is ADM-06.
- **Known issues not duplicated:** the market-feed 403, unconfigured Collective bridge and the generic guidance-draft cause are not counted as new findings. This review found consequential additional guidance effects, not evidence of an entirely missing learning/review seed.

## Coverage ledger

| Evidence area | Entries reviewed |
|---|---|
| Partner | All idx 1-32: Add Portfolio Company, Agreement, Billing, Clients, Contacts, Dashboard, Files, Funds, Incoming appointments, Learning, Managed Founders, Messages, Notes, Notifications, Onboarding, Persona tools, Pipeline, Portfolio, Posts, Privacy, Privacy Policy, Relationship Map, Review queue, Settings, SPV Engine, SPV Templates, SPVs, Tasks, Tax Forms, Team, Terms of Service, Partners directory. Also reviewed `00_after_login.png`. |
| Admin | idx 23 `/admin/consortium-applications`; 28 `/admin/fees`; 31 `/admin/fees/vehicle-fees`; 42 `/admin/managed-fees`; 45 `/admin/mspv/console`; 47 `/admin/mspv/fee-schedules`; 48 `/admin/mspv/schedulers`; 51 `/admin/partner-billing-ops`; 52 `/admin/partner-fees`; 53 `/admin/partner-fees-hub`; 54 `/admin/partner-pl`; 55 `/admin/partner-responders`; 56 `/admin/partner-taxonomy`; 57 `/admin/partners`; 72 `/admin/sections/partners`. |

## 8. Appendix B: Capavate founder and investor findings (analyst: Claude Opus 5.5)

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

## 9. Appendix C: Collective and Admin findings (analyst: Grok 4.7)

# Collective and Admin findings — live walk, v26.86.0, 12 November 2026

Reviewed as the investor account (not a Collective member) and as admin. Evidence is `/tmp/live_walk/investor/results.json` (33 `/collective` routes plus the apply pages) and `/tmp/live_walk/admin/results.json` (85 pages). Source is the installed tree at `/home/user/workspace/build/capavate`.

## Summary

Pages checked: 33 Collective member routes, the investor apply flow (`/investor/apply-to-collective` and `/investor/collective`), and all 85 admin pages. Deep visual review covered navigation, the six section overviews, Pricing and Fees and its deep links, Guidance, Templates, Collective admin, and Platform and security. The other admin pages were classified from `results.json` (status, heading, suspicious text, failed requests) and spot-checked where the heading or a failed request looked wrong.

This investor account is not a Collective member. The gate says so, the apply page says there is no application yet, and admin Collective Members does not list this session. The membership page should say that first and stop calling member-only APIs. It does not.

Severity counts below are new or additional-effect findings in this file. The already-logged guidance-draft issue and the already-logged bridge outage are not counted again as new root causes. The places they make a page unusable or show a contradictory number are counted.

| Severity | Count | IDs |
| --- | --- | --- |
| P0 | 0 | none |
| P1 | 8 | COL-01, COL-02, COL-03, ADM-01, ADM-02, ADM-03, ADM-04, ADM-05 |
| P2 | 8 | COL-04, COL-05, ADM-06, ADM-07, ADM-08, ADM-09, ADM-10, ADM-11 |
| P3 | 5 | COL-06, COL-07, ADM-12, ADM-13, ADM-14 |

Wave 5 admin navigation is live and mostly right: eight headings, Find a page, collapsed sections, overview cards with live status lines. Page titles do not all match their navigation labels (ADM-06).

## What a new accredited investor sees this week

The walk account is the right stand-in: signed in, accredited enough to be told it is eligible, verified position on a Capavate cap table, and not an active Collective member.

1. Opening `/collective` redirects to `/collective/dashboard` and shows the invitation-only gate, with Apply to the Collective. Same gate on chapters, deal room, DSC pipeline, composite scores, transaction prep, soft circles, leaderboard, settings, companies, members, and the other member routes. That part is intentional.
2. Apply (`/investor/apply-to-collective`, also reached from `/investor/collective`) says the account is eligible and offers the application. A 404 on `/api/collective/applications/mine` is the designed "no application yet" answer. The browser still logs it.
3. Membership (`/collective/membership`) does not send them to apply. It leads with "Subscribe is unavailable because Capavate holds no published price" and fires six refused member calls. The billing panel, lower on the same page, correctly says there is no membership record.
4. My Membership (`/collective/membership-summary`) shows a red "Failed to load membership data. Please refresh" and, under it, "No membership found. Contact your Collective administrator."
5. Footer Terms of Service and Privacy Policy (`/collective/terms-of-service`, `/collective/privacy-policy`) show the join gate, not the legal text.
6. Notifications works and is empty. Syndicate apply is an open form with no membership warning and no highlighted nav item.
7. Even after an admin approves them, checkout still cannot start. Admin Pricing and Fees says there is no live membership package, no Airwallex tier, and no amount on the canonical preview. The application fee ($840 one-off) is a different price and is on record.

## Findings

### COL-01 — Membership page treats a non-member as a pricing outage and fires refused calls

- Severity: P1
- Type: bug
- Page and persona: `/collective/membership`, investor
- Evidence: `investor/018_collective_membership.png`; results.json route `/collective/membership`. Failed requests, all 403: `/api/partner/me` (known, see addendum), `/api/collective/me/payment-quote`, `/api/collective/me/payment-entries`, `/api/collective/me/invoices`, `/api/collective/membership/tiers`, `/api/collective/membership/me?chapter_id=chap_keiretsu_canada`, and `/api/collective/stream?chapter_id=chap_keiretsu_canada&topics=billing` twice. Suspicious sample: "Subscribe is unavailable because Capavate holds no published price for this membership."
- Code: `client/src/pages/collective/MembershipPage.tsx` lines 299 and 376-381 (price-not-on-record wins over "not a member"), lines 425 and 448-457 (defaults a non-member to `chap_keiretsu_canada` and still calls membership/me), lines 509-517 (billing stream enabled for any signed-in user). `client/src/components/collective/MemberBillingPanel.tsx` lines 193-208 always calls the three member endpoints; lines 130-131 already have the right sentence, which is what the screenshot shows lower down. The route is exempt from the member gate on purpose (`client/src/components/CollectiveShell.tsx` lines 765-766 and 778-781) so a non-member can reach checkout. The page was not taught to stop there.
- What the user sees: heading Collective Membership, price "Not on record", a disabled button "Price not on record", and a paragraph telling them an administrator must publish a price before checkout can start. Sidebar highlights Member Directory, not My Membership (COL-04). Lower down, the fees panel says the missing fact is a Collective membership and that retrying will not help.
- What it should be: this account is not a member. Say that first, link to apply, and do not call payment-quote, payment-entries, invoices, membership/me, membership/tiers, or the billing stream until membership is confirmed. The missing published price is a real second fact (ADM-02) and should be stated to an admin, or to a member, not as the reason a non-member cannot press Subscribe.
- Suggested fix and size: M. Read gate-state (or treat 403 `not_collective_member` as a finished answer) before the member queries. In `subscribeAvailability`, if the account is not a member, show the not-member sentence even when the price is also missing.
- Age: pre-existing. The price-first rule and the exempt route are both in the installed source and are not part of the v26.82-v26.86 guidance work.

### COL-02 — My Membership says the load failed when the account simply has no membership

- Severity: P1
- Type: bug
- Page and persona: `/collective/membership-summary`, investor
- Evidence: `investor/019_collective_membership_summary.png`; results.json failed request 403 `GET /api/subscriptions/mine`. On-screen text: "Failed to load membership data. Please refresh." and "No membership found. Contact your Collective administrator to set up your membership."
- Code: `client/src/pages/collective/CollectiveMembership.tsx` lines 45-48 and 67-85. Any query error, including 403, renders the red refresh banner. The empty card still renders because `subscription` is unset, so the user sees both a failure and an empty state. The button opens `mailto:ops@capavate.com`, which is easy to miss.
- What the user sees: a connection-style error on a page that has in fact answered. The next step offered is "contact an administrator", not "apply".
- What it should be: a 403 or an empty membership is "you are not a member yet", with the same apply link as the gate. Reserve the red refresh line for a real transport or 5xx failure.
- Suggested fix and size: S.
- Age: pre-existing.

### COL-03 — Terms and Privacy in the Collective shell are behind the member gate

- Severity: P1
- Type: bug
- Page and persona: `/collective/terms-of-service` and `/collective/privacy-policy`, investor. Same gate on every other non-exempt route, but those two are the ones a person is asked to read before joining.
- Evidence: `investor/025_collective_privacy_policy.png`, `investor/033_collective_terms_of_service.png`. Both are the invitation-only gate. Heading in results.json is "Capavate Collective", not a legal title. Footer on the gate itself links to those routes (`investor/001_collective.png` OCR: Terms of Service, Privacy Policy).
- Code: routes mount the real legal pages inside CollectiveShell (`client/src/App.tsx` lines 1639-1643). `isMemberGateExempt` (`client/src/components/CollectiveShell.tsx` lines 778-798) exempts partner routes, membership, notifications, and syndicate apply. It does not exempt `/collective/terms-of-service` or `/collective/privacy-policy`. The shell therefore replaces `LegalTermsPage` and `LegalPrivacyPage` with the marketing panel.
- What the user sees: the join wall, including when they use the footer links on that same wall.
- What it should be: legal pages readable by any signed-in user, member or not.
- Suggested fix and size: S. Add those two paths, and `/collective/legal/:docId`, to `isMemberGateExempt`.
- Age: pre-existing. The gate exemption list predates v26.82.

### COL-04 — Member Directory stays highlighted on membership URLs

- Severity: P2
- Type: bug
- Page and persona: `/collective/membership` and `/collective/membership-summary`, investor
- Evidence: both screenshots highlight Member Directory while the page is Collective Membership or My Membership.
- Code: `client/src/components/CollectiveShell.tsx` lines 340-342. Active if `location.startsWith(item.href)`. `/collective/membership` starts with `/collective/members`.
- What it should be: exact match, or a boundary check, so My Membership (`/collective/membership`) is the active item.
- Suggested fix and size: S.
- Age: pre-existing.

### COL-05 — Syndicate apply is open to a non-member, with no nav item and no explanation

- Severity: P2
- Type: adjustment
- Page and persona: `/collective/syndicate/apply`, investor
- Evidence: `investor/032_collective_syndicate_apply.png`. Heading "Apply to Form a Syndicate", three empty fields, Submit application. No sidebar item is highlighted. No failed request other than the known `/api/partner/me` 403.
- Code: exempt on purpose (`CollectiveShell.tsx` lines 767-768 and 796-797). Route at `App.tsx` lines 1744-1745. There is no matching item in `NAV_GROUPS`.
- What the user sees: a submit form, as if forming a syndicate does not require membership. The walk did not submit it.
- What it should be: either a sentence that membership is required before this can be accepted, or a nav entry if non-members are meant to apply. Do not leave a live submit with no status in the sidebar.
- Suggested fix and size: S, once the owner confirms the rule.
- Age: pre-existing.

### COL-06 — Apply page logs a 404 that the page already treats as "no application"

- Severity: P3
- Type: adjustment
- Page and persona: `/investor/apply-to-collective` and `/investor/collective` (redirects to the apply page), investor
- Evidence: results.json 404 `GET /api/collective/applications/mine` and a console error. The page itself does not show an error. OCR of `investor/035_investor_apply_to_collective.png` shows "You're eligible to apply" and "Verified position on a Capavate cap table."
- Code: `client/src/pages/investor/ApplyToCollective.tsx` lines 259-265. A 404 returns null. The browser still records the failed response because the client uses `fetch` rather than a call that expects 404.
- What it should be: a 200 with an empty application, or a client call that does not surface 404 as a console error. Not user-facing.
- Suggested fix and size: S.
- Age: pre-existing.

### COL-07 — Collective shell calls the partner probe on every page for a non-partner

- Severity: P3
- Type: bug
- Page and persona: all 33 `/collective` investor pages
- Evidence: every Collective results.json entry has console error "Failed to load resource: 403" and failed `GET /api/partner/me`. Already logged. Component, as requested: `client/src/components/CollectiveShell.tsx` lines 97, 376 and 600 call `usePartnerMembership`, which always `GET /api/partner/me` (`client/src/lib/partner/usePartnerMembership.ts` lines 22-34). `apiRequest` throws on 403, so the probe that is meant to be soft still logs a refused call. Three calls are mounted in one shell.
- What the user sees: nothing. Console only.
- Suggested fix and size: S. Catch 403 inside the soft probe and return `{ ok: false }` without a thrown request, and call the hook once.
- Age: pre-existing. Not a new finding; recorded so the logged item has a file and line.

### ADM-01 — Guidance fallback replaces the title and the controls on nine admin pages

- Severity: P1
- Type: bug (additional effect of the already-logged draft-guidance issue, not a new root cause)
- Page and persona: admin. Routes whose heading is the fallback sentence: `/admin/templates`, `/admin/templates/kinds`, `/admin/filing-rules`, `/admin/requirements`, `/admin/tax-packages`, `/admin/review-queue`, `/admin/vehicle-events`, `/admin/verification-providers`, `/admin/mspv/fee-schedules`.
- Evidence: `admin/080_admin_templates.png` (and OCR of the full 5693 px page), `admin/081_admin_templates_kinds.png`, `admin/068_admin_review_queue.png`. On Templates the breadcrumb, heading, description, both buttons, filters, column headers, and table cells all read "This guidance is not available right now." Review queue is the same pattern on a short page: heading and both buttons are the fallback, so an admin cannot tell what the buttons do. results.json confirms the same heading on the nine routes listed above. Other pages keep their own heading and only lose the help line (attestations, bank details, jurisdictions, managed fees, managed time, compliance console, distribution sequences, scheduled jobs, release switches, SPV launch check). Those are the known issue, noted here only as locations.
- Code: `client/src/lib/guidance.ts` lines 99-104 renders `GUIDANCE_UNAVAILABLE_TEXT` whenever the key has no approved record. Templates builds almost every label through `<G k="admin.templates..." />` (`client/src/pages/admin/TemplatesShared.tsx` line 22). The readiness key the walk called out is `admin.templates.readiness.unavailable`. It is not painted as a raw key on the Templates page. `<G>` shows the fallback sentence (`client/src/pages/admin/TemplateReadinessSection.tsx` line 25). The raw key is visible on the Guidance registry, as a draft row: results.json `/admin/guidance` suspicious sample "admin.templates.readiness.unavailable 1 admin, en, every jurisdiction Draft Open", screenshot `admin/034_admin_guidance.png`. The drafted body, not yet approved, is "Render readiness could not be read, so no document kind is shown as ready. Reload the page to try again." (`migrations/0278_mspv_w1_guidance_seed.sql` line 119). The bulk-approve card is still hard-coded to v26.82.0 (`client/src/components/admin/ReleaseApprovalCard.tsx` line 16). The live card shows that release, the fallback sentence in its own description, and the count 897 (`admin/034_admin_guidance.png`). Drafts from v26.83.0 through v26.86.0 have no card. That card bug is already logged.
- What the user sees: Templates, the template-kind editor, filing rules, requirements, tax packages, the review queue, vehicle events, verification providers, and filing fees cannot be operated from the labels on the page. The sidebar still names the page.
- What it should be: approve the drafts, including later releases, or stop using an unapproved guidance key as the only label on a button or a column. A missing help sentence should not replace the page title.
- Suggested fix and size: operator step S for the v26.82.0 card once later releases are added to it; code M if buttons and titles need a non-guidance fallback so a draft can never blank a control. Do not treat the raw key on the Guidance table as a defect. That page is a key registry.
- Age: new in the sense that v26.82.0-v26.86.0 seeded these keys as drafts. The fallback renderer is older.

### ADM-02 — Collective checkout cannot start: no published membership price, and the admin page already says so

- Severity: P1
- Type: operator step
- Page and persona: `/admin/fees`, `/admin/collective-fees`, `/admin/collective-subscriptions`, and the member page in COL-01
- Evidence: `admin/028_admin_fees.png` — Collective membership canonical preview "No amount on record"; application fee is a separate $840 one-off. `admin/010_admin_collective_fees.png` — Price Source Map, badge "2 to fix", sentence "No live package for Individual investor (individual), Fund / investment bank (fund) — members in these categories cannot subscribe." No Pricing and Fees sidebar item is highlighted on this retired URL. `admin/014_admin_collective_subscriptions.png` — "No Airwallex tier is configured — set the tier env vars before publishing." "No live package for Individual Investor — members in this category cannot subscribe until one is published." "No packages yet. The member page falls back to env/static tiers."
- Code: member page price rule at `MembershipPage.tsx` lines 654-659 and 299. Admin subscriptions copy is the page the screenshot shows; the member catalog stays on the env fallback until a package is live.
- What the user sees: an investor who is approved this week still cannot subscribe. The member page blames a missing price. The admin page confirms the price was never published, and also that the payment tier is not configured.
- What it should be: publish the membership package and the Airwallex tier before inviting members to pay. Until then, the member page should not tell a non-member that publishing a price is their next step (COL-01).
- Suggested fix and size: operator step, S to M depending on the gateway setup. Not a code defect by itself.
- Age: pre-existing configuration gap, visible on this release.

### ADM-03 — Admin dashboard funnel shows 1500% and 14600%, and raw step names

- Severity: P1
- Type: bug
- Page and persona: `/admin/dashboard`, admin
- Evidence: `admin/025_admin_dashboard.png`, crop of the funnel. Founder end-to-end "1500.0%". Funnel steps, shown as raw keys: `company_created` 1, `first_round_opened` 146 at 14600%, `first_close` 15 at 10%. Companies tile on the same page is 73. Investor funnel is `invited` 0, `soft_circled` 0, `funded` 0. Funded KPI is an em dash with badge "Churn 35.5%". Investors badge is "NRR —".
- Code: `client/src/pages/admin/Dashboard.tsx` lines 216-217 and 227. End-to-end is last count divided by first count. The per-step percent at lines 794 and 804 divides by the previous count, or by 1 when that count is 0, so a later step larger than an earlier step prints a rate over 100%. `Funnel` prints `s.step` in a monospace span (line 797) with no label map. Help text on line 536 calls 40-55% the benchmark, so 1500% reads as a real conversion.
- What the user sees: a conversion rate that cannot be a conversion rate, on the page the owner will open while companies arrive. The step names are storage keys.
- What it should be: human step names, and no percent when the earlier step is 0 or the later step is not a subset of the earlier one. Show the counts, and say the ratio is not a conversion.
- Suggested fix and size: S.
- Age: pre-existing (Sprint 28 conversion row).

### ADM-04 — Sync Status says the outbound queue is 0 while 1152 events are queued

- Severity: P1
- Type: bug
- Page and persona: `/admin/sync`, admin. Related known issue: bridge not configured, outbox backlog growing. This is an additional effect: the top of the sync page hides that backlog.
- Evidence: `admin/076_admin_sync.png`. Top stat "Outbound queued" is 0. The next row "Queued" is 1152. Chain reads BROKEN. Mode reads disabled. `admin/007_admin_bridge.png` agrees with the real backlog: Bridge and Outbox, not sending, 1152 queued, 0 delivered. Dashboard operations queue "Bridge outbox" is also 1152 (`admin/025_admin_dashboard.png`).
- Code: `client/src/pages/admin/Sync.tsx` lines 22-28 define `health.outboundQueueDepth`. Line 93 reads `h?.outbound?.queued`, a property the payload does not have, so the intro stat is always 0. Line 103 correctly reads `h?.outboundQueueDepth`. Line 106 prints BROKEN whenever `hashChainOk` is not true, including when the field is absent.
- What the user sees: the first number on Sync Status says the queue is clear. The bridge page and the second row say 1152 events are waiting and nothing has been delivered. An operator draining or ignoring the queue from the top stat would be wrong.
- What it should be: one number, `outboundQueueDepth`, in both places. Chain should say unknown when the field is missing, and BROKEN only when the server says the chain failed.
- Suggested fix and size: S.
- Age: pre-existing. The wrong property read is in the installed Sync page. The backlog itself is the known host configuration.

### ADM-05 — Seven identity conflicts can refuse password reset and sign-in

- Severity: P1
- Type: operator step
- Page and persona: `/admin/users`, admin
- Evidence: `admin/082_admin_users.png`. Users and Auth. MFA on 0, without MFA 61, pending invite 0. Identity conflicts card lists accounts the resolver refuses. The page copy names 409 RESET_RECOVERY_BLOCKED and the repair script.
- Code: `client/src/pages/admin/Users.tsx` lines 352-358. The card is read-only. Repair is `data_ops/cp2775_identity_retire.sql`. Nothing on the page merges accounts.
- What the user sees: a list of emails that cannot reset a password and may be refused at sign-in, plus a note that repair is a logged data operation.
- What it should be: those rows repaired before founders in that list are asked to sign in this week. MFA at 0 of 61 is a separate scale item (ADM-11).
- Suggested fix and size: operator step, M. Not a UI defect.
- Age: pre-existing data.

### ADM-06 — Page titles do not match navigation labels

- Severity: P2
- Type: copy edit
- Page and persona: admin, whole area. Wave 5 check.
- Evidence and the mismatches that matter:
  - Navigation is otherwise in good shape. After login (`admin/00_after_login.png`) and on the dashboard (`admin/025_admin_dashboard.png`): Find a page is present; eight headings (Home 2, Capavate 11, Collective 7, Consortium Partners 7, SPVs and vehicles 11, Legal content and rules 11, Pricing and Fees 5, Platform and security 13); sections collapsed except the one that holds the current page. That matches `client/src/components/AppShell.tsx` lines 300-584 and 596-637.
  - Overview headings drop the word "overview". Sidebar "Capavate overview", page heading "Capavate" (`admin/069_admin_sections_capavate.png`). Same pattern on Collective, Consortium Partners, SPVs and vehicles, Legal content and rules, and Platform and security (`admin/070` through `admin/074`, `admin/073`). Code sets the heading from the group title, not the nav label (`client/src/pages/admin/AdminSectionOverview.tsx` line 135; nav labels at `AppShell.tsx` lines 315, 334, 351, 378, 405, 563). The sidebar badge counts the overview plus the pages; the card header says "10 pages in this section" and so on. That count difference is consistent, not a missing page.
  - Pricing and Payments in the sidebar, heading "Fees and Billing", breadcrumb "Admin / Fees" (`admin/028_admin_fees.png`). Code: `AdminFeesConsolidated.tsx` line 5259 versus nav label at `AppShell.tsx` line 441. The three deep links do land on the right inner tab and do highlight the right sidebar item: Vehicle (SPV) fees (`admin/031_admin_fees_vehicle_fees.png`), Discount codes and referrals (`admin/029`), Money in, money out (`admin/030`, inner title Payments, which matches the `?tab=payments` redirect).
  - Inbox versus heading "Notification center" (`admin/035_admin_inbox.png`).
  - Reconciliation versus heading "Demonstration data — not your company" (`admin/064_admin_reconciliation.png`). The disclaimer is right; it should not be the only title. Overview card already says "Also called Reconciliation (demo)".
  - Investors versus heading "Contacts CRM" (`results.json` `/admin/investors`). Overview explains "Also called Contacts CRM". Acceptable if the sidebar is updated to the same words.
  - Wish List inbox versus "Wish List". Regions versus "Region Extensions". Nominations versus "Company nominations". Formula Registry versus "Formula registry". Partner Taxonomy versus "Partner Classification Taxonomy". Company Taxonomy versus "Company Sector Taxonomy". Integrations versus "Integrations — Market Data". Bridge History versus "Bridge Event History". Audit Chain Verify versus "Hash-chain audit verification". Platform Surfaces versus "Platform Surfaces and Integrity".
- What it should be: one name in the sidebar, the heading, and the breadcrumb. Keep the "also called" line only where the owner's word and the old label must both survive for a release.
- Suggested fix and size: S for the four that confuse (Fees and Billing, Inbox, Reconciliation, overview suffix). The rest can ride along.
- Age: Wave 5 introduced the overview labels and the regrouped fees labels. Several inner titles are older.

### ADM-07 — Retired fee URLs open the right console but light up no sidebar item

- Severity: P2
- Type: bug
- Page and persona: `/admin/collective-fees`, `/admin/collective-subscriptions`, `/admin/commission-rates`, `/admin/collective-payment-pl`, `/admin/collective-payment-schedules`, admin
- Evidence: `admin/010_admin_collective_fees.png`, `admin/014_admin_collective_subscriptions.png`, `admin/019_admin_commission_rates.png`. Heading is Fees and Billing. Inner pane is the right tab (Price Source Map, Collective Subscriptions, Commission Rates). No item under Pricing and Fees is highlighted. results.json: `/admin/collective-payment-pl` and `/admin/collective-payment-schedules` also render as Fees and Billing with no redirect flag, so they are mounted in place rather than sent to a tab URL.
- Code: Wave 5 active rule only covers the three new deep links (`AppShell.tsx` lines 441-449 and `adminSections.ts` fee-group rule). The retired URLs were removed from the sidebar (comments at `AppShell.tsx` lines 507-543) but still resolve, so `isItemActive` has nothing to light.
- What the user sees: a pricing page with no "you are here" in the sidebar. Easy to think the click missed.
- What it should be: redirect each retired URL onto the matching `/admin/fees?tab=` the way `/admin/fees/money` already redirects, so the deep-link highlight works.
- Suggested fix and size: S.
- Age: new relative to the Wave 5 highlight rule. The retired URLs are older.

### ADM-08 — Discount-code table is covered by the source-of-truth card

- Severity: P2
- Type: bug
- Page and persona: `/admin/fees/discounts-referrals`, admin
- Evidence: `admin/029_admin_fees_discounts_referrals.png`. The right-hand column of the Collective Standard table is clipped and overlapped by the Source of truth card. Header text is cut to "h... REDEMPTI...".
- What it should be: the table scrolls inside its own region, or the source card sits below it. An admin cannot read redemptions as drawn.
- Suggested fix and size: S.
- Age: not dated. Present on the live fees console.

### ADM-09 — Commission rates are all zero, and the page cites an internal name

- Severity: P2
- Type: operator step, plus a copy edit
- Page and persona: `/admin/commission-rates`, admin. Partner billing depth belongs to the partner analyst; this URL was in this review.
- Evidence: `admin/019_admin_commission_rates.png`. Five tiers (catalyst, builder, amplifier, nexus, founding_member) all show rate 0. Copy: "Avi's literal table remains the ultimate fallback."
- What it should be: confirm whether zero is the intended live rate before a partner is paid. Remove the internal name from the sentence an admin reads.
- Suggested fix and size: operator step S; copy edit S.
- Age: pre-existing.

### ADM-10 — Same $840 figure on three unrelated prices, and a $0 vehicle fee

- Severity: P2
- Type: operator step
- Page and persona: `/admin/fees`, admin
- Evidence: `admin/028_admin_fees.png`. Capavate annual plan $840.00 per year, Collective application fee $840.00 one-off, Consortium partner tier Nexus $840.00 per year. Annual vehicle fee (platform default) $0.00 per year. Platform-wide line: "No price for this audience is on the price list."
- What it should be: confirm these are the prices to charge when live companies arrive, not a shared seed. The $0 vehicle fee and the empty audience line should be an explicit "not charged" or a real amount, not a silent zero.
- Suggested fix and size: operator step S.
- Age: pre-existing data.

### ADM-11 — Scheduled jobs are switched off, and no admin has MFA

- Severity: P2
- Type: operator step
- Page and persona: `/admin/sections/spvs` and `/admin/users`, admin
- Evidence: `admin/074_admin_sections_spvs.png` status line "9 jobs · scheduled runs switched off". Compliance console status "0 managed vehicles", review queue "0 open items". `admin/082_admin_users.png` "MFA ON: 0" and "WITHOUT MFA: 61".
- What it should be: confirm jobs are meant to be off while there are no managed vehicles. Turn on MFA for the admin accounts that will approve live companies, before onboarding at scale. Not a page defect.
- Suggested fix and size: operator step S.
- Age: current host state.

### ADM-12 — Collective admin pages leak internal words and raw user ids

- Severity: P3
- Type: copy edit
- Page and persona: `/admin/collective/applications` and `/admin/collective/members`, admin
- Evidence: `admin/015_admin_collective_applications.png` subtitle ends "(C-009 bridge: reads both stores.)" Code: `client/src/pages/admin/CollectiveApplications.tsx` line 225. The table itself is usable: filter pills, five decided applications, empty "waiting" count on the overview is consistent with that. `admin/016_admin_collective_members.png` prints raw ids under names (`u_founder_...`). Two active memberships. MRR column note "as entered; currency not recorded".
- What it should be: a plain subtitle, and ids available on demand rather than in the name cell.
- Suggested fix and size: S.
- Age: pre-existing.

### ADM-13 — Notification campaigns draw the same metrics twice

- Severity: P3
- Type: bug
- Page and persona: `/admin/notifications`, admin
- Evidence: `admin/050_admin_notifications.png`. Heading "Notification Campaigns", which does not match the sidebar label "Notifications" (folded into ADM-06). Two stacked metric rows repeat Drafts, Scheduled, Sent, and Total. Empty state is otherwise fine: "No campaigns yet. Click + New campaign to get started."
- Email (`admin/027_admin_email.png`) is acceptable: "No email campaigns yet. Create one." Two create buttons do the same job. P3 polish only.
- Suggested fix and size: S.
- Age: pre-existing.

### ADM-14 — Bank details shows a raw status value, and the help line is the guidance fallback

- Severity: P3
- Type: copy edit
- Page and persona: `/admin/bank-details`, admin
- Evidence: `admin/006_admin_bank_details.png`. Heading Bank details matches the nav label. Subtitle and the line under the dropdown are "This guidance is not available right now." The only control shows `pending_confirmation`. No save button is visible in the viewport. This is the known guidance fallback in a place where the remaining control is an untranslated enum.
- What it should be: "Pending confirmation" once the guidance draft is approved, or a local label if the enum is not a guidance key.
- Suggested fix and size: S, after ADM-01's approval step.
- Age: new with the unapproved guidance keys.

## Wave 5 navigation check

Confirmed on the live admin session:

- Eight headings, in order: Home, Capavate, Collective, Consortium Partners, SPVs and vehicles, Legal content and rules, Pricing and Fees, Platform and security.
- Find a page is at the top of the sidebar on every admin screenshot reviewed.
- Sections are collapsed by default. The section that contains the current page stays open. Chevron and count badge are visible.
- Overview pages exist for the six sections that should have them. Home and Pricing and Fees correctly have none.
- Status lines that loaded: Collective Applications "0 applications waiting for review"; Partners "19 partners on record"; Consortium Applications "0 applications waiting for review"; Discount codes "8 discount codes"; Compliance console "0 managed vehicles"; Review queue "0 open items"; Scheduled jobs "9 jobs · scheduled runs switched off".
- Not confirmed: every page title matching its navigation label. See ADM-06. The three fee deep links do open the matching tab.

## Checked and acceptable

Collective, investor account. The gate is the right screen for a non-member on these routes. Copy is clear, the apply button works, and no member API 403s fire except the known partner probe: `/collective`, `/collective/dashboard`, `/collective/activity`, `/collective/ask`, `/collective/ask-expert`, `/collective/calendar`, `/collective/chapters`, `/collective/companies`, `/collective/connections`, `/collective/dealroom`, `/collective/dsc/pipeline`, `/collective/dsc/prep`, `/collective/dsc/scores`, `/collective/leaderboard`, `/collective/ma-intel`, `/collective/me/portfolio`, `/collective/members`, `/collective/monthly-meetings`, `/collective/posts`, `/collective/presentations`, `/collective/recaps`, `/collective/schedule`, `/collective/screening-events`, `/collective/screening-recaps`, `/collective/portal/requests`, `/collective/settings`, `/collective/soft-circles`. Chapters, deal room, DSC, soft circles, leaderboard, and settings were specifically checked and are the gate, not a broken empty page.

`/collective/notifications` (`investor/021_collective_notifications.png`) is a real notification center, empty, with "No notifications." It is correctly exempt from the gate.

Apply flow is usable up to submission. Eligibility is explained. The 404 is handled in the UI (COL-06 is console only).

Admin pages that loaded, matched their job, and had a readable empty state or real data:

- Collective applications, waitlist ("No waitlist entries found."), settings (applications open, save button present), members (two active memberships; raw ids are ADM-12 only).
- Section overviews, apart from the title wording in ADM-06. Status lines above are real.
- Fees hub and the three Wave 5 deep links, apart from ADM-06, ADM-08, and ADM-10. Inner tabs match the routes.
- Email system empty state, with a create action.
- Users and Auth, apart from ADM-05 and ADM-11. The page explains the conflict instead of hiding it.
- Bridge and Outbox and Bridge History. They state that outbound is not configured and that 1152 events are queued. That is the known host degradation, stated honestly. Do not treat the backlog as a new defect. The contradictory 0 on Sync Status is ADM-04.
- Audit log (`/admin/audit` redirects to `/admin/audit-log`) and both hash-chain verification routes. Heading "Audit log" / "Hash-chain audit verification". Ledger recording, 2016 entries, 0 failed writes on the audit screenshot. No failed requests.
- Release switches, apart from the v26.82.0 card showing the known guidance fallback.
- Telemetry. Heading matches. The page says the hash chain is unbroken and, in a correction banner, that Capavate has not observed a closed round in this telemetry set and that earlier peer figures were seeded preview data. That correction is the right kind of empty state. It does not match the dashboard funnel's `first_close` count of 15 (ADM-03); the two pages are not measuring the same thing, and telemetry is the one that says so.
- Inbox empty state is fine apart from the title mismatch.
- Sync Status mode "disabled" matches the known bridge configuration. Only the 0-versus-1152 stat is a defect.
- Comped memberships, disclosures, formulas, jurisdictions (heading matches; guidance line is the known fallback), lifecycle policies, migration, platform surfaces, posts, pulse symbols, regions, tax identity residue, wishlist, CRM duplicate review, company taxonomy, partner taxonomy, partner responders, nominations. Headings are real words. No failed requests. No raw keys in the suspicious-text pass. Partner-specific and Capavate-specific depth is left to the other analysts.
- `/admin/partners` returned nine 502s in this walk, including `/api/auth/me` and `/api/admin/partners`. No other admin page in this set did. Treat as a transient failure during that one navigation, for the partner analyst to confirm, not as a Collective or navigation defect.

Known issues not re-filed as new: guidance drafts unapproved; ticker "Live pricing is unavailable" (the Collective ticker was in fact showing prices on this walk, so that fallback was not on these pages); bridge host degradation and growing outbox; `/api/partner/me` 403 for a non-partner (component added under COL-07).

Not reviewed as actions: no login, no writes, no use of the BluePrint Catalyst Limited company workspace beyond reading the operator line in footers.
