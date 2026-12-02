# Live changes made on capavate.com on 22 November 2026

Every change below was ordered by the owner in his message of 22 November 2026 and was made through the admin screens,
signed in as the admin account, in the owner's browser. No SQL was run. No credential is written in this file.
BluePrint Catalyst Limited was not touched. The test member "Test Kumar j" was not touched (owner: "Keep them as they are").

Live version at the time: v26.93.0, build 2940eb1be2a98cc3f13cb7201575ceaa8365dfce, ledger 321 of 321.

| # | Time (UTC) | Screen | What was done | Read-back |
|---|---|---|---|---|
| 1 | 18:03:58 | Pricing & Payments, Application Fee tab | Presentation application fee typed as 340.00 and saved | Admin read: 34000 minor units, USD, "usable", mirror agrees. Public read `GET /api/collective/presentation-fees`: application 34000 USD |
| 2 | 18:04:14 | Same tab | Presentation administrative fee typed as 440.00 and saved. The "Confirm USD 840.00" button was not pressed | Admin read: 44000 minor units, USD, "usable", needs confirmation false, mirror agrees. Public read: administrative 44000 USD. The confirmation banner is gone |
| 3 | 18:05:32 to 18:05:33 | Collective Applications, Neou (capp_bfc435fdbf5cf192) | "Resolve the historical fee", option "Replace it at the current price", reason quoting owner ruling Q1 A | Hold ended (fee rule now "pre_fees"). Old charge cafc_1a212e9b96175d16 (USD 840.00) closed as replaced; the payment provider confirmed its payment page cancelled. New charge cafc_0b4a558161e81151 for USD 440.00, attempt 2, pending. See finding F-1 |
| 4 | 18:08:41 | Guidance | Draft `collective.presentation.fee.path_a_review` edited. Before: "After the vouch / Once they vouch, your company skips the bulk of the diligence queue." After: "After the nomination / A nomination does not present your company on its own. To present, apply and pay the presentation fees. The chapter reviews every application." | Record read back as draft with the new words |
| 5 | 18:09:28 | Guidance | Draft `collective.presentation.fee.path_b_review` edited. Before: "Direct application diligence / Diligence is more thorough than on the investor-vouched path." After: "Direct application review / The chapter reviews every application before a company is presented." | Record read back as draft with the new words |
| 6 | 18:10 to 18:11 | Guidance, "Approve all drafts from a release" | Four approvals, one per release, each with the typed confirmation: v26.88.0 (23), v26.91.0 (1), v26.92.0 (72), v26.93.0 (4). 100 in total | `GET /api/admin/guidance/release-drafts` lists no release with drafts |
| 7 | 18:12:07 | Collective Applications, Test t (app_14a36fbcde039d0d) | Reason "test application" typed, Reject pressed | Status "rejected", reason stored. Both active members still active. One decision email queued to the applicant address (the owner's own test address); 0 held |

Payment window was left at 14 days.

Row 7 follow-up, read at 18:20 UTC: the decision email (queue row ieq_6493c66f3b75e1e5) moved from queued to accepted by the mail transport on its first attempt (outbox email_460a1db2a59c). 0 held. This is the first live send of the rejection letter approved in row 6.

## Findings while doing this

**F-1. No payment page can be created for either presentation fee on the live server.** When the new USD 440.00 charge
for Neou was raised, the payment provider refused the request: "return_url should be a valid url" (HTTP 400). Cause in
the code: `server/lib/collectiveApplicationFee.ts:628` and `:696` append the literal text `{PAYMENT_INTENT_ID}` to the
return address, and the provider rejects an address with braces in it. The rehearsals used a stand-in provider, which
accepted it. Effect: the charge is recorded correctly at USD 440.00 and nothing was lost, but no founder can pay an
application fee or an administrative fee until this is fixed. It is in the scope of the next release. The retry keeps
the same idempotency key, so no duplicate payment page can be created.

**F-2. Three older drafts remain.** `wizard.company.help.next`, `wizard.cap_legal.value.us` and
`wizard.distribution_account_policy.option.at_subscription.description` are version 2 drafts from the first vehicle
wave. They are not part of the 100 release drafts. Two of them were overtaken by an approved version 3. They were left
as they are.

**F-3. Rejecting a membership application also suspends the applicant's membership if they have one.** Checked before
pressing Reject: the applicant (user u_redeemed_1783001050508, ozan@capavate.com) held no membership, so nothing was
suspended. The two active members belong to other users.

Files: `guidance_drafts_before.json` (all drafts as read before the edits), `guidance_drafts_review.txt` (the same, in
reading order), `after_live_writes.json` (the reads after every step).
