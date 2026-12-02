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
