# Lead walkthrough on the demo database (v26.87.0 production bundle, 13 November 2026)

This is the run on the final built bundle (commit `492989b4`, built 19:06 UTC; server healthz in `healthz_walkthrough_server.json`), 19:12 to 19:16 UTC. It replaces the run on the `4adf11d3` bundle; the folded sentences (AM-W6-19) are the ones the expectations now name. Two earlier attempts on this bundle ended when the Chrome tab crashed on the full-page screenshot of `/admin/guidance` (about 41,000 px tall); that one screenshot is now viewport-only (1440 by 900) and the script relaunches Chrome if it disconnects between sections and writes `results.json` after every section (`mspv/tools/wave6/walkthrough_demo.mjs`). The third attempt completed every page with no relaunch.

Server: `dist/index.cjs` from the integrated tree, `NODE_ENV=production`, `AIRWALLEX_MODE=test`, `COLLECTIVE_ENABLED=1` (the Collective pages render nothing when the flag is off, as on the stock demo copy), `MSPV_SCHEDULERS=off`, on a copy of the demo database (`/tmp/demo/data.db`, ledger 304, `db:migrate` applied 0). Script: `mspv/tools/wave6/walkthrough_demo.mjs`. Sign-ins through `POST /api/auth/login` with the demo accounts (demo-only password). Every `/api/` request a page made is in `results.json` beside each screenshot.

Seeds made on the demo copy only: `POST /api/founder/companies` created `co_w6walk_second` (201); `POST /api/rounds` for a SAFE round was refused 400 `ROUND_CREATION_ATTESTATION_NAME_REQUIRED` (the round-creation attestation gate; the walkthrough did not bypass it, so the SAFE cap and discount cells are covered by the Rounds DOM tests only); the second company was activated and then archived while active: the archive response carried `switchedActiveCompany` = Lumen Robotics and the next dashboard load showed Lumen Robotics (W6-NEW-01).

| Screenshot | Page | What it shows |
|---|---|---|
| `founder_01_dashboard.png` | `/founder/dashboard` | h1 ['Lumen Robotics']; Loading inbound initiatives…: no; ABSENT Inbound initiatives have not loaded: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `founder_01b_dashboard_full.png` | `/founder/dashboard` | h1 ['Lumen Robotics']; No trend is on record.: no; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `founder_02_rounds.png` | `/founder/rounds` | h1 ['Rounds']; Target close: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `founder_03_captable.png` | `/founder/captable` | h1 ['Cap table']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `founder_04_subscribe.png` | `/founder/subscribe` | h1 ['Choose your plan']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `founder_05_journey_on_dashboard.png` | `/founder/dashboard` | h1 ['Lumen Robotics']; Capitalization: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `founder_06_company.png` | `/founder/company` | h1 ['Company profile']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `founder_07_sidebar.png` | `/founder/dashboard` | h1 ['Lumen Robotics']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `founder_08_archived_banner.png` | `/founder/dashboard` | h1 ['Lumen Robotics']; Switch: no; archived: no; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `investor_01_dashboard.png` | `/investor/dashboard` | h1 ['Welcome to Capavate']; Recorded funded investment: no; Direct companies: no; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `investor_02_portfolio.png` | `/investor/portfolio` | h1 ['Portfolio']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `investor_03_collective_landing.png` | `/investor/collective` | h1 []; Capavate Collective: yes; Apply to join: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `investor_04_membership_nonmember.png` | `/collective/membership` | h1 ['Collective Membership']; not a Collective member yet: yes; Apply to join: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `investor_05_membership_summary.png` | `/collective/membership-summary` | h1 ['My Membership']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `investor_06_legal_terms.png` | `/collective/terms-of-service` | h1 ['Terms of Service']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `investor_07_accreditation.png` | `/investor/accreditation` | h1 ['Accredited-investor self-certification']; Accredited-investor declaration: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `investor_08_invitations.png` | `/investor/invitations` | h1 ['Round invitations']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `investor_09_messages.png` | `/investor/messages` | h1 ['Messages']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `investor_10_sidebar.png` | `/investor/dashboard` | h1 ['Welcome to Capavate']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_01_guidance.png` | `/admin/guidance` | h1 ['Guidance']; approver: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_02_dashboard.png` | `/admin/dashboard` | h1 ['Admin dashboard']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_03_sync.png` | `/admin/sync` | h1 ['Sync Status']; Saved in the queue: yes; ABSENT Recorded in the database: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_04_comped.png` | `/admin/comped-memberships` | h1 ['Comped memberships']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_05_fees.png` | `/admin/fees` | h1 ['Pricing & Payments']; Pricing & Payments: yes; Also called Fees & Billing.: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_06_pricing_models.png` | `/admin/pricing-models` | h1 ['Pricing models', 'Pricing models']; Pricing models: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_07_capavate_fees.png` | `/admin/capavate-fees` | h1 ['Capavate fees']; Capavate fees: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_08_inbox.png` | `/admin/inbox` | h1 ['Inbox']; Inbox: yes; Also called the Notification center.: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_09_investors.png` | `/admin/investors` | h1 ['Investors']; Investors: yes; Also called Contacts CRM.: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_10_notifications.png` | `/admin/notifications` | h1 ['Notifications']; Notifications: yes; Also called Notification Campaigns.: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_11_reconciliation.png` | `/admin/reconciliation` | h1 ['Reconciliation']; Reconciliation: yes; Demonstration data: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_12_redirect_1.png` | `/admin/fees?tab=collective-payment-schedules` | h1 ['Pricing & Payments', 'Collective Payment Schedules']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_12_redirect_2.png` | `/admin/fees?tab=collective-subscriptions` | h1 ['Pricing & Payments', 'Collective Subscriptions']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_12_redirect_3.png` | `/admin/fees?tab=commission-rates` | h1 ['Pricing & Payments', 'Partner Commission Rates']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_12_redirect_4.png` | `/admin/fees?tab=collective-pl` | h1 ['Pricing & Payments', 'Collective P&L']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_12_redirect_5.png` | `/admin/fees?tab=source-map` | h1 ['Pricing & Payments']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_13_discounts.png` | `/admin/fees?tab=discounts-referrals` | h1 ['Pricing & Payments']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_14_commission_copy.png` | `/admin/fees?tab=commission-rates` | h1 ['Pricing & Payments', 'Partner Commission Rates']; There is no default rate.: yes; ABSENT No built-in rate exists.: yes; ABSENT Avi's literal table: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_15_collective_applications.png` | `/admin/collective/applications` | h1 ['Collective Applications']; ABSENT C-009 bridge: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_16_bank_details.png` | `/admin/bank-details` | h1 ['Bank details']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_17_partners.png` | `/admin/partners` | h1 ['Consortium Partners']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_18_partner_pl.png` | `/admin/partner-pl` | h1 ['Pricing & Payments', 'Partner P&L']; ABSENT (USD): yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_19_companies.png` | `/admin/companies` | h1 ['Companies']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_20_mspv_console.png` | `/admin/mspv/console` | h1 ['Compliance console']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_21_schedulers.png` | `/admin/mspv/schedulers` | h1 ['Scheduled jobs']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_22_jurisdictions.png` | `/admin/jurisdictions` | h1 ['Jurisdictions']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_23_release_switches.png` | `/admin/release-switches` | h1 ['Release switches']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `admin_24_compliance.png` | `/admin/mspv/console` | h1 ['Compliance console']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `partner_01_dashboard.png` | `/collective/partner/dashboard` | h1 ['Dashboard']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `partner_02_files.png` | `/collective/partner/files` | h1 ['Files']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `partner_03_messages.png` | `/collective/partner/messages` | h1 ['Messages']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `partner_04_tax_form.png` | `/collective/partner/tax-form` | h1 ['Tax Forms']; Choose a country and a form: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `partner_05_managed_founders.png` | `/collective/partner/managed-founders` | h1 ['Managed Founders']; ABSENT unclassified: yes; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `partner_06_relationship_map.png` | `/collective/partner/relationships` | h1 ['Relationship Map']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |
| `partner_07_portfolio.png` | `/collective/partner/portfolio` | h1 ['Portfolio']; ; unavailable-sentence in h1/h2/h3/button/alert: 0 |

Notes:
- `founder_01_dashboard`: the loading line is gone by the time the screenshot is taken (the list loaded), and the old sentence "Inbound initiatives have not loaded" is absent; the header reads "founder" with no dangling separators (sector and HQ are empty on the demo company).
- `founder_01b_dashboard_full`: the readiness card shows the no-score state (the demo profile has no `ma` block), so the trend line does not render; the trend copy is covered by `w6_ga_mna_readiness_card`.
- `investor_01_dashboard`: the demo investor has no positions, so the Funded tile shows the dash with the no-positions note instead of "Recorded funded investment" (that subtitle shows only with an amount) and the holdings line is covered by `w6_gb_spine_panels`.
- `investor_04_membership_nonmember`: the page made no member-only request (`results.json`, `requests`): no `/api/collective/membership/*`, no billing read; it shows the not-a-member notice and Apply to join.
- `admin_12_redirect_1..5`: the five retired URLs (`/admin/collective-payment-schedules`, `/admin/collective-subscriptions`, `/admin/commission-rates`, `/admin/collective-payment-pl`, `/admin/collective-fees`) each landed on `/admin/fees?tab=...` in one hop.
- `admin_03_sync`: Queued 35 equals the recorded line "Saved in the queue: 35 waiting, 0 being delivered" (AM-W6-19 wording; the old sentence is absent); chain OK.
- `admin_01_guidance`: the release card lists `v26.86.0 (7)` and the no-approver notice; the bare count line under it (`release-draft-count`) is pre-existing and pinned by `AdminForms.test.tsx:65`; recorded as a copy item for the next pass.
- No page reported a JavaScript error (`errors` empty in every record).
