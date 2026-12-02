# Wave 6, group GB: investor, Collective and admin pages

Branch `w6/gb`, worktree `/home/user/workspace/build/w6_gb`, started at Phase 0 commit `5b30e575` (pre-flight version 1.3). Contract: `mspv/preflight/wave6/WAVE6_PREFLIGHT.md` section 3.2 and `mspv/preflight/wave6/findings/GB_investor_collective_admin.md`. Rulings used: AM-W6-04, AM-W6-06 (a) and (b), AM-W6-07, the fees copy ruling, AM-W6-09 and AM-W6-12.

Final code commit: `0c6dce56`. This report is committed on top of it; the report commit hash is given in the message to the lead.

## Commits

| Commit | Items |
|---|---|
| 4aeaf570 | CAP-07 |
| 9fb9ebb6 | CAP-19 (both endpoints) |
| dac2a742 | CAP-19 baseline diagnosis: Path B fixture repaired (test only) |
| dc12da8e | CAP-06 server projection and MessagesWidget muted sibling |
| 5843edff | CAP-06 client gating, CAP-20, CAP-21, CAP-22, CAP-23 |
| c3e0220f | CAP-27 subset |
| fb5893a2 | COL-01 |
| 923bc10c | COL-02 |
| e5ac4afd | COL-03, COL-04 |
| f98b1436 | Collective landing (LD-W6-25) |
| 05a1126f | ADM-03 COL |
| 22945086 | ADM-04 COL |
| 8288206f | ADM-01 CAP |
| d3e55f1b | ADM-02 CAP, ADM-03 CAP, ADM-06 COL headings |
| 1ea4bf7d | ADM-07 COL |
| d9ae73c4 | ADM-08 COL |
| 9f4ec26e | ADM-09 COL |
| 870d3cc6 | ADM-12 COL |
| 4f5461df | ADM-14 COL |
| ca3aa973 | PIN MOVES (lead to review) |
| 0c6dce56 | type-check fixes in two w6_gb test files (no assertion change) |

## What was built, file by file

### CAP-07 (LD-W6-30)
- `server/pulseStream.ts`: one visibility predicate applied to `round.opened`, `round.soft_circle_placed` and `application.accepted`. A row is dropped when its round or its company carries a test-data mark, or when its company is archived. If the mark read fails, nothing is excluded. If the archive read fails, nothing is excluded either, and the failure is logged once. Archive state is read through the existing `getArchiveState` reader.
- Test `server/__tests__/w6_gb_pulse_visibility.test.ts` (6).

### CAP-19 (LD-W6-11)
- `server/founderCollectiveApplyStore.ts:558` and `server/collectiveAppStore.ts:952`: when there is no application, both answer 200 `{ application: null }` instead of 404 `no_application_yet`. The 401 branch and the investor 500 fail-closed branch are unchanged. I found no server caller or test that branches on the 404 other than the pin file.
- Base failure at `v25_C006_C014_mine_endpoints.test.ts:107` (403): the cause is the v25.48 NEW-1 company join gate in `founderCollectiveApplyStore.ts` (`isActivePaidCapavateSubscriber`), and behind it the v25.45.4 L-3 active-round gate (409). The test was written before both gates existed. Commit dac2a742 repairs the fixture in the test file only, as the pre-flight allows. It seeds an active subscription through subscriptionStore's own writers and an open rounds row for `co_arboreal`. No assertion changed. The file now passes 5 of 5.

### CAP-06 (LD-W6-06, AM-W6-04)
- `server/commsStore.ts`: the `projectChannel` read projection gives a vehicle cap-table channel its durable vehicle name through the new `durableVehicleName` helper, which reads the `spv` engine table only (AM-W6-04). Channel creation and `channelKindBadge` are unchanged.
- `client/src/components/comms/MessagesWidget.tsx`: one inserted muted sibling showing the display reference, plus its local type field.
- `client/src/components/investor/DashboardSpinePanels.tsx`, `MaIntelligenceCard.tsx`, `client/src/pages/investor/Dashboard.tsx`: a vehicle position sends no company-profile or M&A-intelligence request. Each row stays, with the explanation "Mergers and acquisitions information is shown for direct company holdings only.". A vehicle with no recorded name shows "Vehicle name not recorded" with its id muted.
- `Invitations.tsx` is unchanged because the invitation payload carries no kind field (7.1).
- Tests `w6_gb_comms_vehicle_title` (11), `w6_gb_messages_widget_display_ref` (2), `w6_gb_spine_panels` (7), `w6_gb_investor_dashboard` (9).

### CAP-20, CAP-21, CAP-22, CAP-23 (LD-W6-07, LD-W6-08)
- `DashboardSpinePanels.tsx`: the four copy edits (table below). CAP-23 inserts the line "Direct companies: N · Vehicle interests: M" with " · Unclassified: K" when K > 0 (testid `spine-portfolio-kind-split`). Each count is read from the position's own `vehicleKind`, and a row whose kind is unreadable is counted as unclassified.
- `Dashboard.tsx` Funded tile: it now renders the result of `totalInvested` (`.text`, or the dash with `.note` as the subtitle). The subtitle reads "Recorded funded investment". The TVPI multiple is still shown on the `kpi-tvpi` spark tile.
- `Dashboard.tsx` CAP-22: when paid-in is positive and realised is exactly zero, the DPI tile shows the dash with "Nothing distributed yet". Unknown or mixed analytics keep today's display. The analytics producer is untouched, and `portfolioAnalytics.test.ts` passes unchanged (12/12).

### CAP-27 subset
- `PortfolioCompanyOverview.tsx:741-745`: the three-line copy edit (table below).
- `AccreditationDeclaration.tsx`: an inserted plain title "Accredited-investor declaration" before the version element. The version element's className changed from `"text-lg font-semibold"` to `"text-xs"`. The raw version string and the signed tuple are unchanged.
- Test `w6_gb_cap27_copy` (2). `w215_accreditation_dom` 31/31.

### COL-01
- New `client/src/lib/collective/useCollectiveGateState.ts` on the existing `["/api/collective/gate-state"]` key (retry false, staleTime 30 s). It reports the status as checking, unknown, non_member, denied_member or member, plus `memberReadable`.
- `MembershipPage.tsx`: every member-only read waits for `memberReadable`. The invented chapter fallback `"chap_keiretsu_canada"` becomes `null`, and an account with no recorded chapter sees "A chapter has to be chosen before membership details can be shown.". A non-member gets the inserted notice "You are not a Collective member yet." with "Apply to join". A denied member sees the server's own denial message.
- `MemberBillingPanel.tsx`: its three reads wait for `memberReadable`. Each section shows an inserted "Membership required" line when the account is not readable.
- Test `w6_gb_col01_membership_requests` (6).

### COL-02 (LD-W6-10)
- `CollectiveMembership.tsx`: the summary read waits for the gate state.
  - A non-member gets the not-member notice with "Apply to join".
  - A denied member gets the server's denial message.
  - A 400 shows "Your membership billing summary is not available on this page. Open Collective Membership for your membership details." with a link.
  - A server or transport failure, or an unreadable gate state, keeps the refresh banner.
- Test `w6_gb_col02_membership_summary` (5).

### COL-03, COL-04
- `CollectiveShell.tsx`: the member-gate exemption covers `/collective/terms-of-service`, `/collective/privacy-policy` and `/collective/legal/<one non-empty segment>`. The nav active rule (`isNavItemActive`) matches on a segment boundary and treats `/collective/membership-summary` as an alias of `/collective/membership`.
- Test `w6_gb_collective_shell_rules` (82, table-driven over every nav href, with the `legalish` negative). `CollectiveShell.partnerHooks` 1/1.

### Collective landing (LD-W6-25)
- `client/src/pages/investor/Collective.tsx`: the redirect-on-mount effect that returned null is replaced by a landing page titled "Capavate Collective", and the file header is updated. A confirmed member is one where `gate.isMember === true`.
- Test `w6_gb_collective_landing` (3).

### ADM-03 COL
- `client/src/pages/admin/Dashboard.tsx`: a `funnelRatio` guard and the `FUNNEL_STEP_LABELS` label map. When the ratio cannot be computed, inserted siblings show "Not a conversion rate". The benchmark sentence near :536 is left as it is (7.2).
- Test `w6_gb_adm03_funnel_ratio` (3).

### ADM-04 COL (LD-W6-09, AM-W6-07)
- New `server/adminSyncRecordedOutboxRoute.ts`: `readRecordedOutboxCounts` and `registerAdminSyncRecordedOutboxRoute`. `GET /api/admin/sync/recorded-outbox` answers `{ ok, counts { queued, delivering, delivered, deadLetter, archived, other }, readAt }`, or 503 `RECORDED_OUTBOX_UNAVAILABLE`. It sits behind the global admin guard.
- `server/lib/syncDashboard.ts`: one registration line, placed before the overview.
- `Sync.tsx`: it reads the flat health fields and shows the hash chain in three states. An inserted `<p data-testid="text-sync-recorded-queued">` shows "Recorded in the database: N queued, M delivering", or "Recorded in the database: not available", or nothing while loading.
- Tests `w6_gb_adm04_recorded_outbox` (3, server), `w6_gb_adm04_sync_queue` (3, DOM). The DOM test compares N + M with the process "Queued" figure.

### ADM-01 CAP
- `CompedMemberships.tsx`: the empty text shows only when `grants.length === 0`. The Who cell shows the name, with the id muted underneath, when the payload has a name.
- Test `w6_gb_adm01_comped_ledger` (3).

### ADM-02 CAP, ADM-03 CAP, ADM-06 COL (LD-W6-13, LD-W6-31)
- Six headings now read the sidebar label, and the old words are kept first in the description. The files are AdminFeesConsolidated (which covers all three routes), NotificationCenter, Reconciliation, Investors, Notifications and AdminSectionOverview.
- Test `w6_gb_adm06_headings` (11). An inventory run of 38 heading-related files showed 39 failures, identical to base, so no heading pin moves were needed.

### ADM-07 COL (LD-W6-14)
- `client/src/App.tsx`: five inserted `<Redirect ... replace />` siblings, one per retired fee URL.
- Test `w6_gb_adm07_retired_fee_redirects` (6). It mounts the full App and checks one `replaceState`, no push and only GET requests. Evidence: `gates/adm07_first_render_requests.txt`.

### ADM-08 COL (LD-W6-15)
- `FieldWithSource` gains `layout="single"`, and the discount-code tables use it (class-only change to a single column, nothing reordered).
- Test `w6_gb_adm08_discount_single_column` (1). `pp2669_a1_a11` 2/2.

### ADM-09 COL (LD-W6-16)
- `AdminCommissionRates.tsx`: one sentence changed (table below).
- Test `w6_gb_adm09_commission_copy` (1).

### ADM-12 COL
- `CollectiveApplications.tsx:225`: the subtitle loses " (C-009 bridge: reads both stores.)". `CollectiveMembers.tsx` already rendered the raw ids muted, so it needed no change.
- Test `w6_gb_adm12_collective_admin_copy` (2).

### ADM-14 COL (LD-W6-32)
- `client/src/components/bank/bankGuidance.ts`: new `BANK_STATUS_LABELS` holds the seeded titles from `migrations/0278`: pending_confirmation "Waiting", active "In use", superseded "Replaced", expired "Expired".
- New `bankStatusLabel(guidance, status)` returns the approved record's title, then the seeded title, then `humanizeMachineKey` for an unknown value.
- `BankDetails.tsx:31` and `BankDetailList.tsx:30` read the helper. Option values and handlers are unchanged.
- Test `w6_gb_adm14_bank_status_labels` (4): pending_confirmation reads "Waiting" with no record and the approved title with one; the four seeded labels; "on_hold" reads "On hold"; the dropdown shows the labels and still submits the machine keys. `mspv_w1_15_banking_screens` 6/6.

## Expression changes (old → new)

- CAP-06 `DashboardSpinePanels.tsx` (MaRow intelligence query): added `enabled: !vehicleIds.has(companyId)`. `MaIntelligenceCard.tsx` query: added `enabled: pos.vehicleKind !== "spv"`.
- CAP-21 `Dashboard.tsx` tile value: `{a ? displayMultiple(a.tvpi).text : "—"}` → `{funded && funded.kind === "amount" ? funded.text : "—"}`. Subtitle text "TVPI multiple" → `{funded && funded.kind === "unknown" ? funded.note : "Recorded funded investment"}`.
- CAP-22 `Dashboard.tsx`: `value={a ? displayMultiple(a.dpi).text : "—"}` → `value={a ? (dpiNothingDistributed ? "—" : displayMultiple(a.dpi).text) : "—"}`. `sub="Distributed to paid-in"` → `sub={dpiNothingDistributed ? "Nothing distributed yet" : "Distributed to paid-in"}`.
- COL-01 `MembershipPage.tsx`:
  - `enabled: collectiveOn` → `enabled: memberReadable` (two reads).
  - `enabled: collectiveOn && !!activeChapterId` → `enabled: memberReadable && !!activeChapterId` (three reads).
  - `?? "chap_keiretsu_canada"` → `?? null`, and `encodeURIComponent(activeChapterId)` → `encodeURIComponent(activeChapterId ?? "")` (two).
  - `chapterId: activeChapterId` → `chapterId: activeChapterId ?? ""`.
  - `membershipGateFrom(meQ)` → `memberReadable ? (chapterMissing ? { kind: "none", reason: "no_chapter" } : membershipGateFrom(meQ)) : membershipGateFromGateState(...)`.
- COL-01 `MemberBillingPanel.tsx`:
  - Three queries gain `enabled: memberReadable`.
  - `quoteQ.data` → `memberReadable ? quoteQ.data : undefined`, and likewise for entries, entryTotals and invoices.
  - `{quoteQ.isError && (` → `{memberReadable && quoteQ.isError && (`.
  - `{!entriesQ.isLoading && entries.length === 0 && (` → `{memberReadable && !entriesQ.isLoading && entries.length === 0 && (`.
  - `{!invoicesQ.isLoading && invoices.length === 0 && (` → `{memberReadable && !invoicesQ.isLoading && invoices.length === 0 && (`.
- COL-02 `CollectiveMembership.tsx`: `{error && (` → `{showRefreshBanner && (`. `{isLoading ? (` → `{isLoading || gateState.status === "checking" ? (`.
- COL-03 `CollectiveShell.tsx` `isMemberGateExempt`: three new alternatives (two exact paths and `/^[/]collective[/]legal[/][^/]+$/`).
- COL-04 `CollectiveShell.tsx`: `location === item.href || (item.href !== "/collective/dashboard" && location.startsWith(item.href))` → `isNavItemActive(location, item.href)` (alias, then exact match, then boundary `href + "/"`).
- ADM-04 `Sync.tsx`:
  - `h?.outbound?.queued ?? 0` → `h?.outboundQueueDepth ?? 0` (value and tone).
  - `h?.outbound?.delivered ?? 0` → `ov.data?.outboundDelivered ?? 0`.
  - `h?.inbound?.total ?? 0` → `h?.inboundCount ?? 0`.
  - `h?.hashChainOk ? "OK" : "BROKEN"` → `h?.hashChainOk === true ? "OK" : h?.hashChainOk === false ? "BROKEN" : "Unknown"`, and the accent `? "emerald" : "red"` → `=== true ? "emerald" : === false ? "red" : undefined`.
- ADM-01 `CompedMemberships.tsx`: the emptyText memo gains `if (grants.length > 0) return "";`, and its deps become `[listQ.isLoading, listQ.isError, grants]`. Label className `"font-medium"` → `g.hasName ? "font-medium" : "font-medium text-muted-foreground"`.
- ADM-02/06 `AdminFeesConsolidated.tsx` title: `"Fees & Billing"` → `{pathname === "/admin/pricing-models" ? "Pricing models" : pathname === "/admin/capavate-fees" ? "Capavate fees" : "Pricing & Payments"}`.
- ADM-06 `NotificationCenter.tsx:158`: title `"Notification center"` → `{surface === "admin" ? "Inbox" : "Notification center"}`. Description → `{surface === "admin" ? "Also called the Notification center. Refreshes automatically; preferences in Settings." : "Refreshes automatically; preferences in Settings."}`.
- ADM-06 `AdminSectionOverview.tsx:135`: `title={group.title}` → `title={overviewLabel}` (sidebar item label for the section, falling back to `group.title`). The breadcrumb is unchanged.
- ADM-08 `FieldWithSource` root className: `"grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]"` → `{layout === "single" ? "grid gap-4 grid-cols-1" : "grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]"}`.
- ADM-14: `{guidance.records[`bank_detail.status.${s}`]?.title ?? s}` → `{bankStatusLabel(guidance, s)}` (BankDetails.tsx:31). `{guidance.records[`bank_detail.status.${r.status}`]?.title ?? r.status}` → `{bankStatusLabel(guidance, r.status)}` (BankDetailList.tsx:30).
- CAP-27 `AccreditationDeclaration.tsx` version element className: `"text-lg font-semibold"` → `"text-xs"`.

## Copy changes and the wave floor (AM-W6-12)

Guard run on HEAD: `gates/guard.txt`. The WAVE FLOOR section has 25 findings: 23 gone (20 copy, 1 routeTargets, 2 routedSurfaces) and 2 per-file copy decreases. My earlier message to the lead said 19 copy ids. That was a miscount: the guard prints 20, all of them listed below.

### Gone copy ids (20)

| # | File | Old (as the guard prints it) | New | Authority |
|---|---|---|---|---|
| 1 | DashboardSpinePanels.tsx | Funded cap-table holdings — the single source of truth (SPINE-0). | Your funded holdings: direct companies and vehicle interests. | CAP-20 edit 1 of 4 (:160, LD-W6-07 sentence) |
| 2 | DashboardSpinePanels.tsx | Your decision-ladder progress across every invited round (SPINE-0). | Your progress across every invited round. | CAP-20 edit 2 of 4 (:344) |
| 3 | DashboardSpinePanels.tsx | Counts match the Invitations page exactly (shared SPINE-0). | Counts match the Invitations page. | CAP-20 edit 3 of 4 (:402) |
| 4 | DashboardSpinePanels.tsx | Channel access follows the ladder (SPINE-0): soft-circle unlocks the soft-circle discussion channel; a funded holding unlocks the cap-table channel. | A soft-circle indication unlocks that discussion channel. A funded holding unlocks the cap-table channel. | CAP-20 edit 4 of 4 (:448-449) |
| 5 | PortfolioCompanyOverview.tsx | Math: | How this is calculated: | CAP-27 line 1 of 3 |
| 6 | PortfolioCompanyOverview.tsx | proRataCheck = (ownership / 100) × roundSize × 1,000,000 | Your ownership percentage ÷ 100 × the new round size. The size is entered in millions of dollars, and the result is in dollars. | CAP-27 line 2 of 3 |
| 7 | PortfolioCompanyOverview.tsx | . Ownership normalised to fraction space; result displayed in dollars. | `{" "}`The result is the investment needed to keep the same ownership percentage. | CAP-27 line 3 of 3 |
| 8 | investor/Dashboard.tsx | TVPI multiple | `{funded && funded.kind === "unknown" ? funded.note : "Recorded funded investment"}` | CAP-21 (pre-flight line 183) |
| 9 | AdminCommissionRates.tsx | Admin-configurable consortium-partner commission rates per tier. Rates are DB-driven; Avi's literal table remains the ultimate fallback. Enter each rate as a percentage (e.g. 2.5 = 2.5%); it is stored as the fraction 0.025. | Admin-configurable consortium-partner commission rates per tier. Rates are DB-driven. No built-in rate exists. A tier with no recorded rate is shown as not set. Enter each rate as a percentage (e.g. 2.5 = 2.5%); it is stored as the fraction 0.025. | ADM-09 (LD-W6-16). The semicolon after "DB-driven" became a period so the new sentences stand on their own. |
| 10 | CollectiveApplications.tsx | Review and approve founder + investor applications to the Collective. (C-009 bridge: reads both stores.) | Review and approve founder + investor applications to the Collective. | ADM-12 |
| 11 | AdminFeesConsolidated.tsx (title) | Fees & Billing | `{pathname === "/admin/pricing-models" ? "Pricing models" : pathname === "/admin/capavate-fees" ? "Capavate fees" : "Pricing & Payments"}` | LD-W6-13 / LD-W6-31 heading |
| 12 | AdminFeesConsolidated.tsx (description) | One page for every fee on the platform. All amounts ... source table, column and unit. | Also called Fees & Billing. One page for every fee on the platform. (rest unchanged) | LD-W6-31 heading, fees copy ruling. The old sentence still renders in full after the prefix on all three routes. |
| 13 | NotificationCenter.tsx (title) | Notification center | `{surface === "admin" ? "Inbox" : "Notification center"}` | LD-W6-31 heading. The old title still renders on the non-admin surface. |
| 14 | NotificationCenter.tsx (description) | Refreshes automatically; preferences in Settings. | `{surface === "admin" ? "Also called the Notification center. Refreshes automatically; preferences in Settings." : "Refreshes automatically; preferences in Settings."}` | LD-W6-31 heading. The old sentence still renders unchanged on the non-admin surface and as the tail of the admin description. |
| 15 | Investors.tsx (title) | Contacts CRM | Investors | LD-W6-31 heading. "Contacts CRM" still renders in the description ("Also called Contacts CRM."). |
| 16 | Investors.tsx (description) | Unified admin CRM for all investors, founders, and consortium partners. Every mutation is audit-logged, hash-chained, and emits a bridge event. | Also called Contacts CRM. (old sentence unchanged) | LD-W6-31 heading. The old sentence still renders in full after the prefix. |
| 17 | Notifications.tsx (title) | Notification Campaigns | Notifications | LD-W6-31 heading. Still renders in the description ("Also called Notification Campaigns."). |
| 18 | Notifications.tsx (description) | Author, target, schedule, and monitor platform notification campaigns. | Also called Notification Campaigns. (old sentence unchanged) | LD-W6-31 heading. The old sentence still renders in full after the prefix. |
| 19 | Reconciliation.tsx (title) | Demonstration data — not your company | Reconciliation | LD-W6-31 heading. The old title still renders as the first sentence of the description. |
| 20 | Reconciliation.tsx (description) | Demonstration of engine vs reference compute. This is not a reconciliation of live company records. | Demonstration data — not your company. (old sentence unchanged) | LD-W6-31 heading. The old sentence still renders in full after the prefix. |

### Per-file copy decreases (2)
- `client/src/pages/admin/AdminFeesConsolidated.tsx` copy: 322 → 321. This is row 11: the title is now an expression.
- `client/src/pages/NotificationCenter.tsx` copy: 15 → 13. These are rows 13 and 14: the title and description are now expressions.

### Gone route ids (3): growth, quoted from the candidate inventory
I ran the inventory extractor read-only on the worktree (`extractRouteTargets` and `extractRoutedSurfaces` from `scripts/silent-drop-guard/extract-inventory.ts`). Output is in `gates/route_inventory_candidate.txt`:
```
routeTargets:
  /collective/membership-summary  |  target=CollectiveMembership  |  module=client/src/pages/collective/CollectiveMembership.tsx  |  render=jsx  |  body=jsx
  /investor/collective  |  target=InvestorCollective  |  module=client/src/pages/investor/Collective.tsx  |  render=jsx  |  body=jsx
routedSurfaces:
  /collective/membership-summary  |  target=CollectiveMembership  |  module=client/src/pages/collective/CollectiveMembership.tsx  |  surface=s4
  /investor/collective  |  target=InvestorCollective  |  module=client/src/pages/investor/Collective.tsx  |  surface=s2
```
- The gone `routeTargets /investor/collective ... body=null` has a candidate with the same key and body=jsx (the landing).
- The gone `routedSurfaces /investor/collective ... surface=s0` has a candidate with the same key at s2 (reachable surface 15).
- The gone `routedSurfaces /collective/membership-summary ... surface=s3` has a candidate with the same key at s4 (reachable surface 75).

No key is absent from the candidate and no bucket fell.

### Confirmation
No tab, button, event or panel id is gone. The insertion register has 5 lines:
```
INSERTED  panels  client/src/pages/admin/CompedMemberships.tsx  |  TableCell  |  at=CompedMemberships:PageBody>Card>CardContent>Table>TableBody>TableRow#1  |  div|div  ->  div|div|{expr}
INSERTED  panels  client/src/pages/admin/Dashboard.tsx  |  Card  |  data-testid=card-conv-investor  |  div|div  ->  div|div|{expr}
INSERTED  panels  client/src/pages/admin/Dashboard.tsx  |  Card  |  data-testid=card-conv-onboarding  |  div|div  ->  div|div|{expr}
INSERTED  panels  client/src/pages/admin/Dashboard.tsx  |  Card  |  data-testid=card-conv-softcircle  |  div|div  ->  div|div|{expr}
INSERTED  panels  client/src/pages/investor/Dashboard.tsx  |  td  |  at=MaRow:tr#6  |  Button  ->  Button|{expr}
```
The guard's historical baseline-diff section ("SILENT DROP DETECTED", 713 items) also fails at base. It is not part of this gate.

## PIN MOVES (commit ca3aa973)
1. `server/__tests__/v25_C006_C014_mine_endpoints.test.ts` (pre-flight section 6). Tests 1 and 4: `toBe(404)` + `error "no_application_yet"` → `toBe(200)` + `application` toBeNull. Test 3: `[401, 404]` → `[401, 200]`, with a null check on 200. Titles and the header comment were updated to match.
2. One gate-state fixture line in each of the four harnesses (AM-W6-06 a), with no assertion change. The exact lines are quoted in the commit message.
3. A4-5 and A4-7 in `pp2669_a4` re-query the button inside the waitFor, with the same expected values (AM-W6-06 b, option 1). The reason is a stale detached node after the admin-catalog card replaces the canonical card. Old and new lines are quoted in the commit message. There is no MembershipPage conditional change.

All four harnesses pass 30/30 (a4 7, b1b 4, wave202 12, MemberBillingPanel 7).

## Gates (logs in `gates/`)

| Gate | Result |
|---|---|
| tsc (`tsc_gb.txt`, `tsc_delta.txt`, changed list `changed_files.txt`) | baseline 713, candidate 709. Added in changed files: 0. Removed: 4 Sync.tsx TS2339. The remaining added/removed pairs in unchanged files are message-elision noise (worktree path). |
| Silent-drop guard wave floor (`guard.txt`) | 25 findings, all authorised under AM-W6-12 (section above). 0 tab/button/event/panel loss. Insertion register: 5 lines. |
| Restyle wave (`drop_restyle_wave.txt`) | The floor snapshot was captured from the main checkout, so verify refuses to run here ("DIFFERENT TREE"). I re-rooted the pre-snapshot: captured at 5b30e575 inside w6_gb (`restyle_pre_captured_at_5b30e575_inside_w6_gb.json`, commands in `restyle_commands_at_5b30e575_inside_w6_gb.txt`, capture log `restyle_capture_at_5b30e575_inside_w6_gb.log`). Result: 43 disappearances, all paired with an addition in the same file and tag (0 bare), 0 per-file count decreases, 111 additions. The 4 dead controls are in files GB did not touch (IfHeader.tsx, AdminPartnerBillingOps.tsx). The lead runs the main-checkout comparison at integration. |
| reachability | Same findings as base (only the declaration and ancestor counts in the header line differ). |
| lint:prohibition-fence | Identical to base. |
| lint:internal-language-fence | Identical to base (only line numbers shift in AdminFeesConsolidated.tsx and admin Dashboard.tsx). |
| lint:date-only-render-fence | Identical to base. |
| sacred | Passes. |
| migration:chain | Fails identically at base (index warning, pinned 0040). |
| tenant-scope fence | GB files compared with base during the build; no new key. |

## Tests (`gates/tests_per_file.txt`, one file per run)
- All 20 `w6_gb_*` files pass: 170 tests.
- Named pins that pass: CollectiveShell.partnerHooks 1/1; mspv_w1_15_banking_screens 6/6; MemberBillingPanel 7/7; w215_accreditation_dom 31/31; notification_persona_2026_09_19_center_scope 4/4; pp2669_a1_a11 2/2; pp2669_a4 7/7; pp2669_b1b 4/4; wave202_itemA 12/12; adminSidebarRouteCoverage 9/9; portfolioAnalytics 12/12; v25_C006_C014_mine_endpoints 5/5; wcoll_w1_bridge_archive 28/28.
- Named pins with failures that are the same at base:
  - wave131_one_pricing_console: 43 passed, 2 failed (the two PartnerBilling.tsx failures recorded in section 6).
  - wave129_price_period_and_literal_fence: 9 passed, 1 failed (same PartnerBilling.tsx:2525 `${agg.tier}`). Base log: `gb_w129b.txt`.
  - waveB_fixes: 12 passed, 1 failed ("defaults to founder_free" times out at 5000 ms on a cold start). Same at base (`gb_waveB_base.txt`). It passes 13/13 with `--testTimeout=30000`.
  - v25_48_2_applications_mine_dbdriven: the beforeAll hook times out at 10 s, so 2 tests are skipped. Same at base (`gb_v2548b.txt`). It passes 2/2 with `--hookTimeout=60000` on both HEAD and base. I preserved its strict-DB and 500 tests and did not edit them.
- Earlier per-item inventory runs (recorded in each commit message) matched base: ADM-06 headings inventory (39 failures, identical to base); w61a_admin_label_honesty SOURCE and wave34 S1; platformPagesRegression kpis; v25_collective_admin_pages CollectiveSettings ×2; v26_group B-509; wave131 2.
- A single combined run of all 37 files (`gates/tests_combined_run.txt`) showed 16 failures. Twelve of them were in files that pass on their own: notification_persona 4, adm06 2, adm07 6 (IntersectionObserver missing, and a pathname left over from another file). The other four are the base failures above. A second combined run of only the client w6_gb files failed one ADM-08 waitFor at 1039 ms. I read these as cross-file interference and load timing in the shared thread, not product defects. That is why the gate is recorded one file per run.

## Assumptions (with the pre-flight line they rest on)
1. CAP-06 (3.2 CAP-06, AM-W6-04): `durableVehicleName` returns "" for a blank vehicle name. Deleted spv rows are not filtered. On a database error `durableCompanyName` gives "" and the vehicle path is taken. The neutral title on a reader failure includes the reference.
2. CAP-06: the legacy `spvs` store is not read (AM-W6-04, 7.1).
3. CAP-23 (LD-W6-07): an undefined `vehicleKind` is counted as unclassified.
4. CAP-06 projection tests use the exported helper plus a source assertion.
5. CAP-07 (LD-W6-30): the filter is applied after the SQL LIMIT, so a page can hold fewer rows than the limit.
6. COL-01/COL-02: the Apply link goes to `/investor/apply-to-collective` for every persona. The denied-member text is the server's `COLLECTIVE_DENIAL_MESSAGES` (`server/lib/collectiveAccessDecision.ts:288`). "Membership required" is the label for the denied and no-chapter cases in the billing panel.
7. Landing (LD-W6-25): "confirmed member" means `gate.isMember === true`.
8. COL-02 gap: on a 400 the existing "No membership found" card still renders beside the new notice (nothing hidden).
9. ADM-01: when the payload has no name, `subjectLabel` falls back to the id. The server's company label reads `contacts.legal_name`, and fixing that is 7.1.
10. ADM-07 (LD-W6-14): an incoming `?tab=` is kept, so an invalid incoming tab falls to the console default instead of the mapped tab.
11. ADM-09: semicolon changed to a period (row 9).
12. ADM-12: the pre-flight wording "founder + investor" is kept. The findings' "founder and investor" is not used, because the pre-flight wins.
13. ADM-14: an approved record with an empty title falls through to the seeded title.
14. Collective.tsx: the effect-only body was replaced (pre-flight 3.2 landing). The guard records this as the routeTargets change above.

## Not built, and why, with items for section 7
- A4-4 reorder from the findings was not built (AM-W6-06 b). Price-first is kept. The lead adds it to 7.2 as a copy-precedence question for the owner.
- CAP-06 `Invitations.tsx`: the payload has no kind field (7.1).
- `text-kpi-tvpi` keeps its existing `title` attribute, which still reads the TVPI multiple's title while the value is now the funded total. I did not edit an existing attribute without a listing (7.1).
- ADM-02 count pair (7.1, two counts needing distinct labels, not reconciled by hand): `client/src/pages/admin/PricingModels.tsx:89,170` (tiles from `/api/admin/pricing-models`) versus `client/src/components/admin/PricingClarityPanel.tsx:417-418,468` ("N live, M retired" from the price-clarity report).
- ADM-03 COL: the funnel counts are audit_log totals, not cohorts (`server/adminPlatformStore.ts:2056-2075`), so they go to 7.x. The benchmark sentence near :536 is left (7.2).
- ADM-04: "Inbound applied" reads the received count (7.1, AM-W6-07).
- The restyle main-checkout comparison is left to the lead at integration.
