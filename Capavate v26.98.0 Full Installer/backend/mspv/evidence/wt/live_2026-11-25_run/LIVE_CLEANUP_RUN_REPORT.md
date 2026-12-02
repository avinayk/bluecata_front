# Trendwell Ventures test-data cleanup on capavate.com: run report (25 November 2026)

## Summary

On your order ("Go with your recommendations... Cleanup now"), the first part of the Trendwell Ventures cleanup was carried out on capavate.com today between 11:42 and 11:52 Toronto time (16:42 to 16:52 UTC).

- 35 removals were made. Every one used a button that already exists in the product, pressed once, signed in as the Trendwell managing partner or as the administrator.
- All 35 came back with a success reply from the server, and each was then read back to confirm it.
- Nothing was sent twice. No database command was run. No file on the server was changed.
- The site stayed on v26.95.0, healthy, with no restart during the run.
- NOVA Robotics Inc., BluePrint Catalyst Limited, the member Test Kumar j and the referral code TWV-VIP were not touched.

Three of the 35 (the pipeline cards) are recorded as "removed, final proof pending" for the reason given under "Things to know".

## What was removed

| What | How many | Detail | Confirmed by |
|---|---|---|---|
| Workspace notes | 3 | "Test note", "recon-test-2026-07-16-1735UTC", "SD-TEST-PortCo Alpha CRM audit note" | Stored record of each shows the deletion time and the next version number |
| Workspace task | 1 | "TEst Tast" | Server reply "cancelled"; no longer on the task list |
| Workspace file | 1 | "New file" | Server reply with a deletion time; no longer on the file list |
| Collective deal room promotions | 3 | The three that were live, on the cards "Test Deal for Trendwell Ventures.", "SD-TEST-PortCo Alpha" and "SD-TEST Wave X Deal" | Each reads "withdrawn" for the partner and in the administrator queue |
| Vehicles wound down | 19 | All 19 Trendwell test vehicles (table below) | Each reads "wound down" with its wind-down time |
| Client attribution records | 5 | SD-TEST Wave X Co, Test f, Live Audit Client Ltd, Kestrel Holdings Ltd, SD-TEST-PortCo Alpha | Each shows a removal time for the administrator; the partner's own list now shows NOVA Robotics Inc. only |
| Pipeline cards with no company | 3 | "Test Deal for Trendwell Ventures.", "New Comapny ACME", "Test" | No longer on the pipeline (11 cards before, 8 now); final proof pending |

### The 19 vehicles

Times are Toronto time on 25 November 2026. "Marked" means the vehicle was already marked as test data on 13 November.

| Vehicle | Record | Status before | Currency | Wound down at | Subscriptions left on record | Marked |
|---|---|---|---|---|---|---|
| QA Verify Fund Aug26 | `spv_09e765f8b769b847` | open | USD | 11:45:06 | none | yes |
| LIVE VERIFY FUND 26.24.0 | `spv_17147e7464425dec` | open | USD | 11:45:21 | none | no |
| QUantum SPV | `spv_24e2f7d0e2d54c5d` | deployed | USD | 11:45:30 | none | no |
| QA HK Tax Check | `spv_4450d62cd7c252dc` | open | HKD | 11:45:39 | none | yes |
| lskdjlfsj Inc. | `spv_5998ff5a9a754864` | open | USD | 11:45:48 | none | no |
| QA Cayman USD Test | `spv_6899cbe6e30ee065` | open | USD | 11:46:54 | none | yes |
| Asian Biotech | `spv_70ff31c8144322ca` | open | CAD | 11:47:03 | none | no |
| SPV for vintage TECH daeals. | `spv_73d26e0bd0b34c71` | open | USD | 11:47:12 | none | no |
| Test SPV | `spv_7fe027286e71f651` | open | USD | 11:47:21 | none | yes |
| QA Fund Check Aug27 | `spv_8d881ebea1c9d924` | open | USD | 11:47:34 | none | yes |
| TEST2 SPV | `spv_a5545096081d2545` | open | USD | 11:47:43 | none | no |
| Live Test SPV Jul20 | `spv_c6d70e7c75c02739` | distributing | USD | 11:47:52 | none | no |
| netherlands Syndicate SPV 1 | `spv_cfdf83b7ac02e7b9` | open | USD | 11:48:01 | none | no |
| QA Test Consortium SPV Aug20 | `spv_f464c11cef059a4a` | open | USD | 11:48:10 | none | yes |
| Test SPV | `spv_13ac1ceb06eeb6c7` | open | USD | 11:48:26 | in review USD 2,500.00 | no |
| LIVE VERIFY SPV 26.24.0 | `spv_2eefb46b514b3f55` | open | USD | 11:48:35 | committed USD 250,000.00 | no |
| QA Verify SPV Aug26 | `spv_5f4e9b58fa109f76` | open | USD | 11:48:44 | committed USD 500,000.00; committed USD 10,000,000.00; committed USD 9,000,000.00 | yes |
| QA Lifecycle Aug27 | `spv_6edde54bed7410bc` | open | USD | 11:48:53 | committed USD 400,000.00; committed USD 50,000.00 | yes |
| QA Verify SPV 22 Aug | `spv_e08dcbdd2921a89c` | open | USD | 11:49:02 | committed USD 10,000.00 | yes |

## What was checked and found unchanged

- Collective seat: still held, nominated 24 November 2026, company count 7.
- Partner record: still active on the Nexus tier, tier date unchanged.
- The nine test-data marks on vehicles: the same nine.
- Subscriptions: all eight are exactly as before (seven committed totalling USD 20,210,000.00, one in review for USD 2,500.00, nothing wired). They stay on record, as decided.
- The older capital call on "QA Test Consortium SPV Aug20" (1,000.00, no currency recorded): unchanged, as decided.
- The USD 890.00 deployment fee on "lskdjlfsj Inc.": the fee record reads USD 890.00, last changed 2 November 2026, not paid and not waived. It was not written to.
- Vehicle names, sponsor, currency, and the empty deployment, distribution and transfer lists: unchanged on all 19.
- Team: the one active managing partner is unchanged.
- NOVA Robotics Inc.: its attribution, its relationship record and its pipeline card are unchanged.
- The seven company-linked pipeline cards: unchanged.
- The referral promotion: still live.

## Things to know

1. Pipeline cards, final proof pending. The three cards are gone from the pipeline now. The product has a known weakness in how it saves a pipeline removal, so the saved copy can only be proven after the server next restarts. I will check after the next install. If a card comes back, I will report it and will not press again.
2. One sign-in ran out mid-run. Sessions on capavate.com last four hours. The partner session ended at 11:45:50, immediately after the wind-down of "lskdjlfsj Inc." was sent. The server's success reply for that wind-down had already been recorded. I signed in again as the partner at 11:46, read the vehicle back (wound down at 11:45:48), and continued. Nothing was resent. The ledger shows the first reading as "not known" and the corrected reading as "done". You will see one extra partner sign-in today, and one extra administrator sign-in at about 10:30.
3. Wound-down vehicles are still on the lists. The vehicle list still shows all 19, now with the status "wound down", and the older vehicle page still opens them. The partner dashboard still counts 19 vehicles and USD 20,210,000.00 committed. The next release (v26.96.0) leaves wound-down vehicles out by default, with a "Wound down" switch to see them.
4. Two places already changed on their own. The "link to a vehicle" chooser in the partner CRM now lists no vehicles (it listed 19). The administrator's deployment-fee reconciliation report now lists no rows, because it leaves out wound-down vehicles. That is a display effect only. The USD 890.00 fee is not settled and not waived.
5. Notices. Each of the five attribution removals raises one in-app notice to the active managing partner, which is you. By the code, no email is sent for these. The server recorded 24 internal event records for the run (19 wind-downs and 5 attribution removals), all queued in the usual way.
6. There is no button in the product today to reverse a wind-down. The records stay in the database with their full history.

## What stays for now, and why

These have no button in the product today. By your instruction they wait for the partner self-service release (v26.96.0), so that you, and any other partner, can remove them without help.

| What stays | How many | Waiting for |
|---|---|---|
| CRM contacts | 9 | "Remove" button for partners |
| Company-linked pipeline cards (SD-TEST Wave X Co, Test f, SD-TEST-PortCo Alpha, SD-TEST Wave X Deal, ACME Portfolio Co - TRENDWELL, Live Audit Client Ltd, Kestrel Holdings Ltd) | 7 | "Remove" button for company-linked cards |
| Portfolio profiles | 4 | "Remove" button for partners |
| Referral promotion | 1 | "Withdraw" button for referral promotions |
| Subscriptions on the five wound-down vehicles | 8 | "Withdraw" button on investor rows; left on record by decision |
| Company links (these drive the company count of 7) | 6 | Administrator "Unlink partner" button |
| Deals | 5 | A later release (closing deals) |

Kept on purpose and not part of any cleanup: everything belonging to NOVA Robotics Inc., the referral code TWV-VIP, the Collective member Test Kumar j, and anything belonging to BluePrint Catalyst Limited.

## Assumptions made, and the difference each one makes

| # | Assumption | Difference it makes |
|---|---|---|
| 1 | "Cleanup now" and "Go with your recommendations" authorised pressing existing product buttons on capavate.com as the Trendwell managing partner and as the administrator. | 35 live changes were made today. |
| 2 | Removals that have no button today wait for the self-service release rather than being done by a one-off data operation. | The items in "What stays for now" remain visible until v26.96.0. |
| 3 | The five vehicles with subscriptions are wound down with the subscriptions left on record. | USD 20,210,000.00 committed still shows on the partner dashboard until v26.96.0. |
| 4 | "QA Test Consortium SPV Aug20" is wound down with its older capital call left as is. | The 1,000.00 call stays on the older vehicle page. |
| 5 | The run followed the removal steps of the reviewed cleanup runbook (version 7), with the reviewers' corrections applied as hard rules in the run tool: one press per record, never resend, a reply that was not seen is never counted as success, stop on any doubt. The written version 8 of the runbook was not yet finished when the run started. | The rules were enforced by the tool. Version 8 will be completed to match what was run, and filed. |
| 6 | Signing in again after the four-hour limit was within the order. | One extra sign-in on each account today. |
| 7 | The wind-down of "lskdjlfsj Inc." counts as done on the strength of the recorded success reply and a fresh read after signing in again. | No second press was made. |
| 8 | The three pipeline cards are reported as "removed, final proof pending" rather than "done". | One follow-up check after the next install. |
| 9 | The USD 890.00 fee was confirmed through the partner's fee record for that vehicle, not by reading the billing entry by its own number, because the administrator report that showed the entry number now leaves out wound-down vehicles. | The amount, date and unpaid state are confirmed; the entry number itself was not re-read today. |
| 10 | "No email is sent" for attribution removals rests on reading the code, not on watching a mailbox. | If you receive an email about these five removals, tell me and I will trace it. |

## Evidence

The full record of the run is the file `ledger.jsonl` stored beside this report: 35 intentions, 35 presses with the server's reply, 35 results, the before and after readings, the one stop and its correction, and the closing checks (18 of 18 passed). It holds no passwords and no session values.
