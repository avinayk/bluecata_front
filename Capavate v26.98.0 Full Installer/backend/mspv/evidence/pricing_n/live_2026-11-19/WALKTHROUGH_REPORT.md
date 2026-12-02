# Live post-install walkthrough of v26.91.0 on capavate.com (19 November 2026, 12:21 to 12:40 UTC, read-only)

Run by the lead with the owner's administrator session, following `POST_INSTALL_WALKTHROUGH.md` (v26.91.0 edition) sections 0 to 3. Nothing was written: no payment, no instalment action, no statement review, no binding, no setting, no SQL. Section 5 (the live setup of the first partner) was not run: its preconditions are not met (see "Gate on section 5"). Raw answers are beside this report (`healthz.json`, `doors.txt`, `readiness.json`, `schedulers.json`).

## 0. Trigger and gate

| Check | Expected | Observed | Result |
|---|---|---|---|
| healthz version | 26.91.0 | 26.91.0 | as expected |
| healthz buildSha | `d5ac3ec0dfaa082c52be84ba583eebc0925e9462` (v26.91.0 `INSTALL_RECEIPT.json`) | `d5ac3ec0dfaa082c52be84ba583eebc0925e9462`, source `BUILD_SHA_env`, build time 05:56 UTC, uptime 6 h 25 min at 12:21 UTC | as expected |
| ledger | 317 applied, 317 on disk, pending 0, agree true | 317 / 317, pending 0, agree true, ids behind 0 | as expected |
| vaultKeyPresent | true | true | as expected |
| degraded | nothing new, no `data_op_failed` | `bridge_env_not_ok`, `bridge_outbound_not_configured`, `bridge_outbox_backlog` (backlog 1,162 queued, retained, not delivered: owner gate A3); no `data_op_failed`; email outbox 0 | as expected (the three bridge entries predate every release since v26.86.0) |
| Avinay's install record | shape, both `db:migrate` outputs, data-ops line, partner api runtime line, served assets, backups | his report of 19 November: shape B from v26.89.0 at ledger 310, `applied=7` then `applied=0`, healthz 26.91.0 / `d5ac3ec0` / 317, nine anonymous doors 401, served `index-6zE01sEp.js` and `index-B4UPQqrJ.css`, backups in `/root/backups/2026-11-19/v26.91.0/`, three pre-existing bridge degraded entries | as expected; the boot lines (`data-ops: applied=2 already=3 failed=0`, `partner api runtime ready`) were not quoted in his report and are confirmed indirectly below (readiness and job registry) |

## 1. Data operation and jobs

- Pricing readiness: ten checks; nine `ok`, the tenth `bridge_health` false (the pre-existing outbox hash-chain note, disabled mode, owner gate A3). `data_ops_applied` reads "All 5 data operations are recorded as applied", so `pricing-ledger-02_instalments` is not named as missing or failed. As expected.
- Scheduler registry (`GET /api/admin/mspv/schedulers`): sixteen jobs. The nine Managed SPV jobs registered and `scheduled=false` (`MSPV_SCHEDULERS=off`). The seven partner API jobs `scheduled=true` and running: `partner_intake_batch` every minute (last run 12:22:18, `batches=0 items=0`), `partner_intake_mail` every minute (`sent=0`), `partner_intake_expiry` every 60 min (`expired=0`), `partner_sponsorship_expiry` every 60 min (`ended=0 ending=0 notice_days=60`), `partner_webhook_delivery` every minute (`state=paused waiting_for=key_encryption_key,environment`, the expected pause until the two partner API values are set), `partner_access_override_audit` every 60 min (`network=0`), `partner_weekly_statement` every 60 min (last 11:56:16, `generated=0 skipped=0 integrations=0 weeks_left=0 unreadable_purchases=0`). As expected: no integration exists, so the statement job writes nothing.
- Payments: 11 rows, all `subscription_charge` (the founder annual rows), unchanged.

## 2. Anonymous probes

`GET /` 200 with `index-6zE01sEp.js` and `index-B4UPQqrJ.css`. The nine admin doors (`partner-integrations/int_x/receivables`, `.../instalments.csv`, `.../statements`, `.../plans`, `intake-partners/ip_x/referral-discount`, `partner-integrations`, `intake-partners`, `payments`, `partner-billing/invoices`) all 401 `{"ok":false,"error":"UNAUTHORIZED"}`. Never 200, never 500. As expected. Note: `GET /` answers with an ETag and no `Cache-Control`; the hosting follow-up (`no-cache` on `index.html`) is still open for Avinay.

## 3. Signed-in reads

| # | Page or route | Observed | Result |
|---|---|---|---|
| N1 | healthz | as section 0 | as expected |
| N2 | Partner integrations, intake partners | `{"items":[],"total":0}` on both: no integration, no intake partner (the test Nexus partners are not intake partners and are disregarded by the owner's instruction) | as expected |
| N3 | Sponsorship plans | the plans route lives under an integration (`/api/admin/partner-integrations/:id/plans`) and no integration exists, so there is nothing to read; the tab shows no partner plan | as expected |
| N4 | Pricing models, discount codes, founder annual price | `pm_capavate_annual_v1` live, `basePriceMinor` 84000 USD annual (USD 840.00), version 8; code `VIP` inactive, 0 uses. Every other code inactive with 0 uses: `FOUNDING50` on the legacy `pm_collective_standard_v1` (USD 1,200.00, live, read by no checkout, left untouched per the owner's rule), `YC2025`, `LAUNCH50`, `TRIAL30` on the deprecated Founder Pro, `CP10`, `FOUNDER20`, `COLLECTIVE5` on the legacy coupons draft. None deleted | as expected |
| N5 | Guidance | `partner_intake.email.claim_invitation` approved 18 November 01:57:46 UTC; `partner_intake.consent.sponsorship` approved 17 November 18:23:55 UTC (the owner's "Approve it on my behalf" was carried out on 17 November, so the walkthrough document's expectation that it was still a draft is out of date); `partner_intake.checkout.partner_referral_applied` draft; 24 `partner_intake.*` drafts in all; 654 `partner_intake.*` approved; no `collective.presentation.*` record yet (those arrive with v26.92.0's 0319) | as expected, with the one correction noted |
| N6 | Partner API environment | `processEnvironment null`, `lock null`, `kekUsable false`, `kekVersion null`, `mailMode smtp`, `authorityConfigured true`, `authority capavate.com` | as expected: the two partner API values are not set |
| N7 | Founder and investor pages | not opened; nothing in this release changes them | not checked |

Collective reads taken at the same time (for the Collective verification the owner asked for, and for the v26.92.0 install baseline):
- `GET /api/admin/collective-settings`: applications open; headline "Join the Capavate Collective"; blurb "A curated network of founders and private investors. Currently by special invitation ONLY."; support `scale@capavate.com`; default chapter `chap_keiretsu_canada` "Capavate Collective — Keiretsu Forum Canada", active.
- `GET /api/admin/collective-subscriptions`: two live packages, both USD 360.00 annual, role member: `accredited-investor-individual` "Individual Accredited Investor Membership" (category individual) and `accredited-investor-fund-spv-family-office` "Fund/SPV/Family Office Investor Membership" (category fund). `GET /api/collective/member-tier?category=individual` and `?category=fund` resolve to them (`fromDb true`, `source admin`).
- `GET /api/admin/collective/application-fee`: USD 840.00, updated 29 August by ozan@capavate.io (the figure that v26.92.0's 0318 flags for confirmation).
- `GET /api/admin/collective/applications`: six rows. Membership: `app_14a36fbcde039d0d` submitted 15 November 23:48 UTC, category individual, chapter Keiretsu Forum Canada, labelled "Test t's company" (a test applicant, still awaiting review); `app_999a1d493c01fa3f` rejected (June). Company: BluePrint accepted (9 September, no fee), Neou accepted (2 July, USD 840.00 charge pending), two rejected (June, July).

## 4. Differences found

1. The v26.91.0 walkthrough document expected `partner_intake.consent.sponsorship` as a draft; on live it has been approved since 17 November 18:23 UTC. The owner's instruction was carried out then; the document was behind. No action.
2. `GET /` carries no `Cache-Control` header. The hosting follow-up for Avinay (`Cache-Control: no-cache` on `index.html`) remains open. No code change.
3. A membership test application from 15 November (`app_14a36fbcde039d0d`, "Test t's company") sits in `submitted` on live. It is the owner's or Avinay's test; it will be the first row the administrator sees in the review list. Decision for the owner: reject it as a test, or leave it.

Nothing else differed from the runbook.

## Gate on section 5 (live setup of the first partner)

Not run. Preconditions missing: `PARTNER_API_ENVIRONMENT=live` and `PARTNER_API_KEK_V1` are not set (`kekUsable false`); Narro's legal name, billing contact and signed agreement have not been provided. Step 0 of section 5 is half done (two of the three guidance records approved; `partner_intake.checkout.partner_referral_applied` still a draft; the owner's "1. Approved." of 18 November covers it, and the lead will approve it on the owner's behalf only when section 5 is actually run, so that nothing is changed on live in isolation).
