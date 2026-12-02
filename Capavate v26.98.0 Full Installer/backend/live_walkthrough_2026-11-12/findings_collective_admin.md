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
