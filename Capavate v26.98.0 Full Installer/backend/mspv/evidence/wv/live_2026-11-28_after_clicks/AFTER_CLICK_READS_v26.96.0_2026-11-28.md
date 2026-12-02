# Reads after the owner's clicks, v26.96.0, 28 November 2026

This is a read-only check of the live site, https://capavate.com, after the owner's clicks of 27 and 28 November. It covers section 5 of the Post-Install Walkthrough shipped with v26.96.0 (commit 58b84a1f), called "the script" below, and the relevant rows of its section 6. It also has the closing checks of 25 November, the partner screens, and the further reads the lead asked for on the two profiles that are still live. The owner chose answer A on question Q4. All reads were taken between 13:59 and 14:15 UTC, and all times are UTC.

Evidence in this folder:

- The request record: one line per request, with the time, path and status. Lines 1 to 100 are the direct reads. Lines 101 to 679 are the browser's requests, added as one block per browser run.
- The readings file: the values read. Ids and the test names are kept. Email addresses and other personal data are taken out. For the protected company it holds only two fingerprints.
- The pictures folder: JPEG pictures at 1280 wide. The account address in the page header is masked.

No password, cookie or token is in any file here.

## For you, Ozan

Where your click order stands, as read between 13:59 and 14:15:

| Step | State |
| --- | --- |
| 1. Withdraw the referral on SD-TEST-PortCo Alpha | Done at 13:51:25 |
| 2. Remove the four portfolio profiles | Two of four done: Live Audit Client Ltd and Kestrel Holdings Ltd. Still live: SD-TEST Wave X Co and Test f |
| 3. Remove the seven cards | Done: Kestrel Holdings Ltd on 27 November at 12:43:56, and the other six today between 13:53:26 and 13:53:40. The NOVA Robotics Inc. card is still there, unchanged |
| 4. Withdraw the eight subscriptions | Not started. All eight are still recorded: one in review and seven committed |
| 5. The six unlinks | Not started. All six companies are still linked to Trendwell Ventures. The seat count is 7 |

What was found:

- The profiles of SD-TEST Wave X Co and Test f are still live. Step 3 removed their cards, and the cards were the only place their profile could be opened, because the Portfolio page leaves out records marked as test data. A live profile still counts the company toward the seat. If you did all six unlinks with these two profiles still in place, the count would end at 3, not 1. The lead's message gives the steps.
- The administrator's company page shows "Company not found." for the three companies marked as test data: SD-TEST Wave X Co, SD-TEST-PortCo Alpha and Test f. So their "Linked partner" card and its "Unlink partner" button cannot be reached as the script describes. For ACME Portfolio Co - TRENDWELL, Live Audit Client Ltd and Kestrel Holdings Ltd, the page shows "Linked partner: Trendwell Ventures" and the button "Unlink partner". The lead's message gives the steps.
- Between 13:54:18 and 13:55:00, "Make private" was pressed on 18 of the 19 wound-down vehicles, under the Trendwell managing partner account. Step 4 says not to press it. Each of the 18 changed from shared with the network to private. Nothing else on them changed: names, stages, wind-down stamps and all eight subscriptions are as before. The nineteenth vehicle, already invite-only, did not change. Making a vehicle shared again needs a Collective listing request and the administrator's approval.

Unchanged:

- NOVA Robotics Inc.: its card, portfolio row and client entry, and its link as read from the firm-wide lists.
- The two protected fingerprints, 564e3fee and 7cf9b93e.
- The referral code TWV-VIP.
- The 9 contacts and the 5 deals.
- Both integrity chains: no break.

What to do next:

- Step 4 can be done now: the eight subscriptions on the five vehicles, as the script lists them. Please do not press "Make private" or "Request Collective listing".
- Before step 5, and for the two remaining profiles, the lead's message gives the steps.

## Summary

| Area | Result |
| --- | --- |
| Gate | Version 26.96.0, build cce7e3ce, ledger 324 of 324. No restart since 27 November (request record, line 1) |
| Sign-ins | Both stored sessions had expired. One new sign-in each, no code asked (lines 4 and 5) |
| Audit record, 27 and 28 November | One referral withdrawal and seven card removals by the Trendwell managing partner. No row for the administrator. No unlink (lines 8 to 11, 70 to 80) |
| Section 5 | F1, F3, F7, F9, F10, F11, F12 and F13 as the script expects. F2, F6 and F8 match the script's "still linked" column, with the exceptions below. F4 and F5 show step 4 not started |
| Anything wrong | Two profiles left live. Three company pages unreachable. 18 vehicles made private. No change to NOVA or to the protected rows |
| Closing checks of 25 November | All as before, except the owner's own steps and the 18 vehicles' scope |
| Contacts and deals | 9 contacts and 5 deals, still there, unchanged |

## Gate

| Read | Time | Expected | Read | Verdict |
| --- | --- | --- | --- | --- |
| Health | 13:59:08 | 26.96.0, cce7e3ce, ledger 324 of 324 | 26.96.0, cce7e3ce87f12d4782f8b161a785a7fb8724172d, highest applied 324, highest on disk 324, agree. Uptime 113803 s, so no restart since the 27 November install (request record, line 1) | Pass |
| Stored sessions | 13:59:08 to 13:59:09 | Signed in | Both read signed out (lines 2 and 3). One new sign-in each (see the disclosure below) | Recorded |

### Audit record, 27 and 28 November

The audit record was read four ways, from 27 November 00:00: by the administrator as actor, by the Trendwell managing partner as actor (two spellings), and by the Trendwell partner as the record concerned (request record, lines 8 to 11). It was also read for each of the six companies as the record concerned (lines 70, 72, 74, 76, 78 and 80).

| Time | Actor | What | Target |
| --- | --- | --- | --- |
| 27 Nov 12:43:56.348 | Trendwell managing partner (u_redeemed_1783181835779) | Card removed | ppl_5f44e3a385278b68, Kestrel Holdings Ltd |
| 27 Nov 12:45:41.710 | Trendwell partner | Third-party data authority confirmed | Holds an email address, not copied |
| 27 Nov 12:45:41.713 | Trendwell managing partner | Team invitation created | Holds an email address, not copied |
| 28 Nov 13:51:25.749 | Trendwell managing partner | Referral withdrawn | ppromo_a01bfdadbbe9cccf, on SD-TEST-PortCo Alpha |
| 28 Nov 13:53:26.274 | Trendwell managing partner | Card removed | ppl_83bc946f6a410fe1, SD-TEST Wave X Co |
| 28 Nov 13:53:29.046 | Trendwell managing partner | Card removed | ppl_fb144d6962cdce41, ACME Portfolio Co - TRENDWELL |
| 28 Nov 13:53:31.509 | Trendwell managing partner | Card removed | ppl_5cc06717ea0788d4, Test f |
| 28 Nov 13:53:33.945 | Trendwell managing partner | Card removed | ppl_5ae498decf8b997b, Live Audit Client Ltd |
| 28 Nov 13:53:36.662 | Trendwell managing partner | Card removed | ppl_00d987a07d1cd6e1, SD-TEST Wave X Deal |
| 28 Nov 13:53:40.769 | Trendwell managing partner | Card removed | ppl_c48939581226cb6f, SD-TEST-PortCo Alpha |

Other reads add the following:

- The administrator as actor: no row on either day.
- The six companies: no row on either day, so there was no unlink. An unlink would write "company.consortium_partner_unlinked" on the company (`server/partnerRoutes.ts:693`).
- Profile removals: no row was found under the Trendwell partner or its managing partner. The reads do not show when the two profiles were removed.
- The 18 "Make private" presses: no audit row. They are recorded on each vehicle (last changed by u_redeemed_1783181835779, at the times below) and in the bridge outbox, as one "spv.updated" and one "spv.scope_changed" entry per vehicle (request record, line 65).
- The audit record grew from 4285 rows on 27 November to 4292 today. The difference of 7 is the referral withdrawal and the six card removals.

## Section 5: reads after the click order

Step 5 has not been started, so F2, F6 and F8 are judged against the script's "still linked" column.

| Read | Time | Expected (script) | Read | Verdict |
| --- | --- | --- | --- | --- |
| F1 Pipeline | 14:00:34 | One card: NOVA Robotics Inc. (ppl_4434165a2f2ef511) | One card: ppl_4434165a2f2ef511, NOVA Robotics Inc., stage invited, identical to 25 November (request record, line 62) | Pass |
| F2 Portfolio list | 14:00:36 | Still-linked column: NOVA plus ACME Portfolio Co - TRENDWELL, Live Audit Client Ltd, Kestrel Holdings Ltd | Exactly those four (line 67). Kestrel and Live Audit now show no profile (no stored name, no "last updated"). That is step 2 done for them | Pass for the list. Step 2 partly done |
| F2 profile reads | 14:02:51 to 14:02:52 | Not in the script. Added to settle step 2 | SD-TEST Wave X Co: profile live, last updated 2026-07-27. Test f: profile live, last updated 2026-07-29. Live Audit, Kestrel, SD-TEST-PortCo Alpha and ACME: no profile (lines 89 to 94) | Two of four removed |
| F3 Promotions | 14:00:33 | No live referral. The SD-TEST-PortCo Alpha referral reads withdrawn | ppromo_a01bfdadbbe9cccf: capavate_referral, withdrawn, version 3. The other five promotions: withdrawn, as before. None is live (line 60) | Pass |
| F4 The five vehicles holding subscriptions | 14:00:19 to 14:00:32 | All eight subscriptions withdrawn | All eight as before: Test SPV 1 in review; LIVE VERIFY SPV 26.24.0 1 committed; QA Verify SPV Aug26 3 committed; QA Lifecycle Aug27 2 committed; QA Verify SPV 22 Aug 1 committed. Committed total USD 20,210,000.00 (lines 17 to 55) | Step 4 not started |
| F5 Dashboard | 14:01:53 | USD 17 vehicles, USD 0.00; CAD and HKD 1 each at 0.00 | USD 17 vehicles, USD 20,210,000.00; CAD 1, CAD 0.00; HKD 1, HKD 0.00 (line 68). The USD figure is the eight subscriptions not yet withdrawn | As expected before step 4 |
| F6 The six company pages (administrator's company detail) | 14:01:53 to 14:01:57 | Still-linked column: "linked" to Trendwell Ventures, with the "Unlink partner" button | All six read linked to Trendwell Ventures. Linked at: SD-TEST Wave X Co 2026-07-27, Test f 2026-07-29, SD-TEST-PortCo Alpha, ACME, Live Audit and Kestrel as on 27 November (lines 69, 71, 73, 75, 77, 79). In the browser, ACME's page shows the card and button (line 561). SD-TEST Wave X Co's page shows "Company not found." (lines 310 and 652) | Link: pass. Page: fails the script for the three marked companies |
| F7 NOVA Robotics Inc. | No new request | On the firm-wide lists | On the pipeline (F1), the portfolio list (F2), the clients list (F10), the administrator's attributions list (active, attributed 2026-09-19) and the sourcing record patr_88c82be5e86964ea. Its stored link is not independently verified, as the script says | Pass |
| F8 Seat | 14:00:18 | Still-linked column: 7 less the number unlinked; 7 if step 5 is not started | Held, nominated 2026-11-24T13:47:23.554Z, count 7 (line 13) | Pass |
| F9 Contacts | 14:01:57 | 9 contacts | 9, none removed, none tied to a company (line 81) | Pass |
| F10 Clients | 14:00:35 | One client: NOVA Robotics Inc. | patr_88c82be5e86964ea, NOVA Robotics Inc. only (line 66) | Pass |
| F11 TWV-VIP | 14:01:58 | Active, version 1, window open; one referral bound | Active, version 1, limit 100, 1 accepted, 99 remaining, window open. One referral bound, ACME TWV Inc. (co_07fedcfa8b3a). "bindingCount" 0 is the number pending (`server/lib/companyReferralStore.ts:377`) (line 83) | Pass |
| F12 Integrity checks | 14:01:58 to 14:01:59 | No break | Audit record: 4292 rows, 4291 verified, no break (line 84). Subscriptions: 8 of 8 verified, no break (line 85). Bridge: no verifiable start, 1228 links, consistent at the break, as before (line 86) | Pass |
| F13 Protected fingerprints | 14:02:18 | Identical | 564e3fee585b31a8d70b7dc2a95935eb73f12f85b501f9d6d1571ee7c875315f and 7cf9b93eca135546acafe7f798a3a58121d37e74b0a95462ffe551d520414741, identical (lines 87 and 88) | Pass |

### The six companies and step 5

Under answer A the six unlinks are clicks the administrator makes one company at a time. None has been made.

| Company | Linked now | When unlinked, and by whom | Test-data mark | Company page | Profile |
| --- | --- | --- | --- | --- | --- |
| SD-TEST Wave X Co (co_261cb9e192f7) | Yes, Trendwell Ventures | Not unlinked | Yes | "Company not found." | Live |
| Test f (co_d294747574f5) | Yes | Not unlinked | Yes | Not opened. Its mark means the same page result (`server/routes.ts:11651-11652`) | Live |
| SD-TEST-PortCo Alpha (co_565574d281cd) | Yes | Not unlinked | Yes | Not opened. Same as above | None |
| ACME Portfolio Co - TRENDWELL (co_fcd01b41dfd3) | Yes | Not unlinked | No | "Linked partner: Trendwell Ventures", button "Unlink partner" | None |
| Live Audit Client Ltd (co_ee3d29423f3a) | Yes | Not unlinked | No | Not opened | None, removed |
| Kestrel Holdings Ltd (co_e60238e18fd2) | Yes | Not unlinked | No | Not opened | None, removed |

The company page finds its company in the administrator's full company list (`client/src/pages/admin/CompanyDetail.tsx:304-307`, `:370`, `:384-387`). That list leaves out companies marked as test data (`server/routes.ts:11651-11652`).

The two result lines the unlink shows (the founder's investor list entry, the sourcing record): no unlink was made, so there is nothing to read.

What makes a company count toward the seat (`server/lib/partnerCompanyRelationshipCandidates.ts:21-70`, counted only if the company is active and not deleted, `server/lib/companySourcing.ts:11-18`):

- A live profile: SD-TEST Wave X Co and Test f.
- A live attribution: none of the six. Five were revoked on 25 November, and ACME has none.
- A live link: all six.
- A live pipeline card: none of the six. Removal soft-deletes the stored card (`server/partnerWorkspaceStore.ts:2575-2587`).
- A live promotion that is not rejected, withdrawn or archived: none of the six. All six of Trendwell's promotions read withdrawn: ppromo_a01bfdadbbe9cccf and ppromo_6005eb4acc62c217 (SD-TEST-PortCo Alpha), ppromo_65646d0599ff6082 (SD-TEST Wave X Co), ppromo_51e25881e4406197 and ppromo_832ff1b8e9122b98 (ACME), and ppromo_eed4b896618982c3 (no company).
- A vehicle aimed at the company with no archive stamp: none. None of the 19 vehicles names a target company, and all 19 carry a wind-down stamp.
- Deals and contacts are not sources.

The reads therefore agree with this: unlinking SD-TEST-PortCo Alpha, ACME, Live Audit and Kestrel would take the count 7, 6, 5, 4, 3. Unlinking SD-TEST Wave X Co or Test f while their profiles are live would leave it where it is.

## Anything that looks wrong after a click

| Check | Read | Verdict |
| --- | --- | --- |
| A "Not done" that left a card in place | Every card the owner meant to remove is gone. Only the NOVA card remains (line 62). In the browser the pipeline shows one "Remove" button, NOVA's, which was not pressed (line 387) | None found |
| A count that does not add up | The count is 7: NOVA plus the six links. That agrees with the sources above | Adds up today. It would end at 3, not 1 (see the two profiles) |
| A card or profile of a company other than the six changed | NOVA's card, portfolio row and client entry are identical to 27 November. No other company's card or profile exists | None found |
| Any change on NOVA | None in any firm-wide list | No change |
| The protected rows' fingerprints | 564e3fee and 7cf9b93e, identical | No change |
| Vehicles | 18 of 19 changed scope from shared with the network to private, 13:54:18 to 13:55:00. Each was last changed by u_redeemed_1783181835779, with a new fingerprint. spv_5998ff5a9a754864, invite-only, unchanged | Not part of the click order. Reported to the lead at once |

The 18 vehicles and the time each was made private: spv_13ac1ceb06eeb6c7 13:54:18, spv_24e2f7d0e2d54c5d 13:54:23, spv_70ff31c8144322ca 13:54:26, spv_c6d70e7c75c02739 13:54:29, spv_a5545096081d2545 13:54:30, spv_cfdf83b7ac02e7b9 13:54:34, spv_73d26e0bd0b34c71 13:54:35, spv_f464c11cef059a4a 13:54:39, spv_e08dcbdd2921a89c 13:54:40, spv_2eefb46b514b3f55 13:54:43, spv_17147e7464425dec 13:54:44, spv_7fe027286e71f651 13:54:48, spv_5f4e9b58fa109f76 13:54:49, spv_09e765f8b769b847 13:54:52, spv_4450d62cd7c252dc 13:54:53, spv_8d881ebea1c9d924 13:54:56, spv_6edde54bed7410bc 13:54:57, spv_6899cbe6e30ee065 13:55:00.

The button is "Make private" on the vehicles list (`client/src/pages/partner/PartnerSpvEngine.tsx:2448`). It only narrows the scope. Widening goes through a Collective listing request and the administrator's approval (`server/spvEngineStore.ts:1296`).

### The closing checks of 25 November

These were compared with the readings of 25 November (lines 12 to 67).

| Check | Result |
| --- | --- |
| Health, version 26.96.0 | As expected |
| Seat: held, nominated at, count 7, reason | Same |
| Partner record: active, nexus, tier date | Same |
| Test-data marks on vehicles (9) and companies (62) | Same |
| 19 vehicles, all wound down with a stamp; list of 19 | Same |
| Names, sponsor, target, currency, stage, wind-down stamp | Same |
| Subscriptions, all eight, with their fingerprints | Same |
| Vehicle fingerprints | Changed on 18 vehicles, by the "Make private" presses above |
| Deployments, distributions, transfers | Same |
| Older capital call scc_d2068163b4f87e8a, 100000 minor | Same |
| Vehicle picker empty | Same |
| Notes, team (one active managing partner), task, removed file | Same |
| Promotions | Changed only by step 1 |
| Approved moderation queue | Same |
| Pipeline cards | Changed only by step 3 |
| Attributions (administrator) and sourcing records (partner) | Same |
| Bridge outbox | 1192 to 1228. The 36 new entries are the 18 vehicles, two entries each |

## Section 6: what the reads cannot prove

| Row of the script | Where it stands after the clicks |
| --- | --- |
| Each new button's first use on live | Withdraw referral: used once, and the referral reads withdrawn. Remove on a card: used seven times, and all seven cards are gone. Remove from portfolio: used on two profiles, and both read removed. Withdraw on a subscription: not used yet. Unlink partner: not used yet |
| The height of the "Unlink partner" window | Not observed. No unlink was pressed, and this check presses nothing |
| "Not saved" when a change is not stored | Not observed. No read shows it happened |
| Whether an investor is told when a subscription is withdrawn | Not applicable yet. No subscription has been withdrawn. Not proven either way |
| Every member of each of the six companies | Not provable by reading in this release, as before |
| The dashboard of every other partner firm | Not read. Only Trendwell's dashboard was read |

## The partner screens and the administrator pages

Browser, read-only, 1280 wide. Every request that was not a read would have been refused. None was attempted.

| Screen | Time | What it shows | Picture |
| --- | --- | --- | --- |
| Dashboard | 14:13:04 | 1 attributed company. Wound-down lines: CAD 1, CAD 0.00; HKD 1, HKD 0.00; USD 17, USD 20,210,000.00 | dashboard_1280.jpg, dashboard_wound_down_lines.jpg |
| Pipeline | 14:13:11 | The NOVA Robotics Inc. card only, at Invited | pipeline_1280.jpg |
| Portfolio | 14:13:18 | NOVA Robotics Inc. (Registered), Kestrel Holdings Ltd and Live Audit Client Ltd (Registration pending, no "last updated"), ACME Portfolio Co - TRENDWELL (Registration needs review) | portfolio_1280.jpg |
| Clients | 14:13:25 | NOVA Robotics Inc. only | clients_1280.jpg |
| SPVs | 14:13:32 | "Show wound-down vehicles (19)" | spv-engine_1280.jpg |
| Vehicle page, QA Verify SPV Aug26, LPs tab | 14:14:09 | Wound-down, committed USD 19,500,000.00, 3 investors, each row with "Withdraw" (3 buttons, not pressed) | vehicle_qa_verify_aug26_lps_1280.jpg |
| Administrator, ACME Portfolio Co - TRENDWELL company page | 14:10:56 | "Linked partner: Trendwell Ventures" and "Unlink partner" (not pressed) | admin_linked_partner_card_acme.jpg |
| Administrator, SD-TEST Wave X Co company page | 14:14:33 | "Company not found." | admin_company_sd_test_wave_x_not_found_1280.jpg |
| Administrator Dashboard, "Test-data exclusion" card | 14:11:33 and 14:12:05 | See the lead's reads below | admin_test_data_card_header.jpg, admin_excluded_row_co_261cb9e192f7.jpg, admin_excluded_row_co_d294747574f5.jpg |

The administrator's company page and the Dashboard are not NOVA's page and not the protected company's page.

## The lead's further reads on the two live profiles

These reads cover SD-TEST Wave X Co and Test f only.

| Question | Time | Read | Answer |
| --- | --- | --- | --- |
| Does either company have a subscription row? | 14:09:30, 14:09:51 | The administrator's subscriptions list (13 rows) has none for either (line 95). That list leaves out every subscription of a company marked as test data (`server/subscriptionsStore.ts:853-855`, `server/lib/wave230DisplayExclusion.ts:70-75`). The list of subscriptions marked on their own has one record, neither of these (line 100). The billing block on the company detail ("Founder Free", no invoices, no card) is a default of the company store (`server/multiCompanyStore.ts:373`), not the subscriptions table | Not established |
| Does either have a published round? | 14:09:31 | The round list for each company is empty (lines 96 and 98). That handler has no test-data filter (`server/routes.ts:3866-3905`). Company detail: 0 active rounds | No round of any kind |
| Has a founder taken either company over? | 14:09:31 | SD-TEST Wave X Co: owner invitation pending, never sent, expired 2026-08-10; no registered founder; state "pending" (owner invitation pending) (line 97). Test f: owner invitation accepted 2026-07-29T07:37:14Z, but no registered founder; state "indeterminate" (owner identity not verified) (line 99) | An active founder account is not established for either |
| Are both on "Currently excluded records"? | 14:00:19, 14:11:33 | Yes (line 16; browser line 613), as the two rows below show | Yes |

The two rows, as the panel prints them:

- "SD-TEST Wave X Co · companies · co_261cb9e192f7 · Excluded 2026-11-13T14:06:28.400Z by u_admin_fce60faadc691901 · Owner authorisation 13 Nov 2026: all data on the platform today is test; classifier CERTAIN: explicit-test-word, sd-test-batch-prefix", with the button "Put this record back".
- "Test f · companies · co_d294747574f5 · Excluded 2026-11-13T14:06:28.483Z by u_admin_fce60faadc691901 · Owner authorisation 13 Nov 2026: all data on the platform today is test; classifier CERTAIN: explicit-test-word", with the button "Put this record back".

More about the card:

- Its title is "Test-data exclusion", with the badge "Reversible · per record · nothing is deleted".
- Its counts: companies 62 of 75 excluded; rounds 26 of 146; vehicles 9 of 14; subscriptions 1 of 76; consortium applications 10 of 43; collective applications 0 of 2.
- The card is about 13,000 pixels long at 1280 wide. Its "Show" filter narrows it to one record type.
- "Put this record back" is printed at `client/src/components/admin/AdminTestDataExclusionPanel.tsx:319`. "Exclude this record" is printed on the proposal rows (`:256`, `:284`).
- Only the card's head and the two rows were pictured, because the card lists many other records.

The Dashboard page made only reads: the dashboard figures and activity, the test-data counts, proposals, excluded list and revenue impact, plus the page frame (browser lines 594 to 651). The admin search was not called.

## Contacts and deals

These have no button in this release.

| Record | Time | Read | Verdict |
| --- | --- | --- | --- |
| 9 contacts | 14:01:57 | pcc_663c715538b3cc03, pcc_e4a4991b3af484aa, pcc_77cd62c09e0bf274, pcc_fcd5446dbe282d7a, pcc_8c6c6556614d0bd7, pcc_bf89e560b0ec5ebf, pcc_a62616e63a366525, pcc_104f4ea6c28549ff, pcc_f04c6486b7b43efd. None removed (line 81) | Still there |
| 5 deals | 14:01:58 | pdp_44220e1b15f690ec, pdp_9860bde3321edb49, pdp_632ef27dcb2dedc5, pdp_063ca39839bfc94a, pdp_d91ec20114741b84, all at "sourced", none removed (line 82) | Still there |

## Sign-ins and qualified reads, for the disclosure

Both stored sessions had expired (request record, lines 2 and 3). There was one sign-in each, with the same details as yesterday:

- Administrator: started 2026-11-28T13:59:28.589Z, recorded 13:59:29.287Z. It answered 200 for account u_admin_fce60faadc691901, and no code was asked (request record, line 4).
- Trendwell Ventures managing partner: started 2026-11-28T13:59:29.321Z, recorded 13:59:30.031Z. It answered 200 for account u_redeemed_1783181835779, and no code was asked (request record, line 5).

Neither session was signed out.

Qualified reads, each one a read, disclosed because of the note on it in the script or because the reply holds more than was used:

- The audit record chain check (line 84). The audit record did not grow beyond the owner's seven rows, so the check wrote nothing to it.
- The audit record reads (lines 8 to 11, 70 to 80). They are newest-first database reads under the administrator check, with no write in the handler (`server/adminPlatformStore.ts:3541`). Two replies hold an email address. It was not copied.
- The administrator's company detail for the six (lines 69 to 79). The reply holds the partner's contact address. It was not copied.
- The administrator's company list and the Collective member list for P12 (lines 87 and 88). Only the two fingerprints were taken.
- The administrator's subscriptions list (line 95). Only rows of the two companies were looked for, and there were none.
- The dashboard read: once directly for F5 (line 68), and by the Dashboard page twice.
- In the browser, the administrator's full company list was requested by each company page opened (lines 327, 578 and 669). The Dashboard's activity feed was requested by the Dashboard page (lines 617 and 646). Neither reply was kept or read beyond what the page showed in the pictured areas.
- The partner screens were walked twice. The first walk's pictures showed the account address and were replaced by the second walk, with the address masked. Both walks are in the request record (lines 101 to 351 and 352 to 560).

Refused in the browser: the Dashboard's Messages and Posts lists, twice each (lines 132, 133, 383 and 384).

Not requested at any point:

- `/api/partner/me/checkout/status`, `/api/founder/subscription`, `/api/partner/me/spv-wizard/defaults`, `/api/admin/partner-pl` and the admin search.
- Any address holding the protected company's reference.
- NOVA Robotics Inc.'s own record by its reference.
- Anything about Test Kumar j by that user's reference.

## What could not be read

- When the two profiles were removed: no read open to these sessions records the time.
- Who pressed the 18 "Make private" buttons, beyond the account: each vehicle records the Trendwell managing partner account as the last to change it. Which person used that account cannot be read.
- Whether SD-TEST Wave X Co or Test f has a subscription row: the only administrator list leaves out marked companies, and the founder subscription read is on the refused list.
- The "Linked partner" card of SD-TEST Wave X Co, SD-TEST-PortCo Alpha and Test f: their company page reads "Company not found." while they are marked.
- The two result lines of an unlink: no unlink has been made.
- F4 and F5 at their expected values: step 4 has not been started.
- No button was pressed and nothing was typed. No SQL. No product code changed.
