# Live change and read-only inventory: Trendwell Ventures (24 November 2026)

Ordered by the owner on 24 November 2026: "Log into the Trendwell Ventures Consortium Partner section. All of the company information on this are TEST, so please clean this up. I will invite my business partner to the platform. Also, make sure that Trendwell Ventures is on the new payment plan for Consortium Partners."

Live release at the time: 26.93.0. No SQL was run. No credential is written here.

## One change made (13:26 UTC)

Partner `ac_consortium_partner_a6fdd41f0747` (Trendwell Ventures Inc.), through the administrator's own action `POST /api/admin/partners/:id/promote-tier` with a written reason, which is the action the admin screen uses and which writes the audit record.

| | Before | After |
|---|---|---|
| Tier | Founding Member (since 5 November 2026; tier price 0, flagged `tier_zero_unattested`, so no plan could be resolved) | Nexus |
| Effective plan | none | USD 840.00 a year (84000 minor units, annual, source: the tier's advertised price) |
| Membership standing | none | none (not paid yet) |
| Subscription | none | none |
| Contact version | 5 | 6 |

Nothing was invoiced or charged by the change. To undo: the same action with tier `founding_member`.

## Inventory of the partner workspace (read-only, partner session)

| Area | Count | What it holds |
|---|---|---|
| Companies referred to | 7 | SD-TEST Wave X Co, Test f, Live Audit Client Ltd, Kestrel Holdings Ltd, NOVA Robotics Inc., SD-TEST-PortCo Alpha, ACME Portfolio Co - TRENDWELL. None is BluePrint Catalyst Limited |
| Clients (attributions) | 6 | all of the above except ACME Portfolio Co - TRENDWELL |
| Portfolio entries | 4 | NOVA Robotics Inc., Kestrel Holdings Ltd, Live Audit Client Ltd, ACME Portfolio Co - TRENDWELL |
| Pipeline entries | 11 | 7 linked to the companies above, 4 with no company |
| Deals | 5 | all at stage sourced |
| Vehicles (SPVs and funds) | 19 | test names; 17 open, 1 deployed (QUantum SPV), 1 distributing (Live Test SPV Jul20); dashboard total committed USD 20,200,000.00 in SPVs and USD 10,000.00 in funds |
| CRM contacts | 9 | 8 at example or test addresses; 1 named Test kumar at test@gmail.com |
| Promotions | 6 | 4 live, 2 withdrawn |
| Managed engagements | 2 | SD-TEST Wave X Co, NOVA Robotics Inc.; both active |
| Notes, tasks, files | 3, 1, 1 | test text |
| Referral code | 1 | TWV-VIP, active, 1 company bound on 5 November 2026 for one year |
| Team | 1 member | the owner's partner sign-in; no invitation pending |
| Invoices, subscriptions, money events | 0 | |

## What the product can remove today, and what it cannot

Through existing screens and addresses: CRM contacts (delete), portfolio entries (delete), promotions (withdraw), client attributions (administrator removes). There is no screen or address that removes a vehicle, a pipeline entry, a deal, a note, a task, a file, a managed engagement, a referral code or a company. Those would need a reviewed data operation delivered in a release and run by the installer. Nothing has been removed.

One dependency: the partner's Collective seat can be nominated only while the partner has at least one active managed company (7 today). Removing the test companies takes that to 0 until a real company is added.

## Second change made (13:47 UTC): the Collective seat

Ordered by the owner on 24 November 2026, after the cleanup order: "Also, before you do all of this, I want to Collective seat!"

Read before the change (partner session, `GET /api/partner/me/collective-seat`, a pure read): `canNominate` true, `activeCompanyCount` 7, no seat. The team has one member, the owner's partner sign-in (`u_redeemed_1783181835779`, managing partner).

The change: `PUT /api/partner/me/collective-seat` with that user id, which is the action the partner Settings screen uses. Reply 200, `ok` true. It inserts one row in `partner_collective_seat` and nothing else; nothing was invoiced or charged, and no email is sent by this action.

Read after the change:

| | Before | After |
|---|---|---|
| Seat | none | held, seat `pcs_27afbecf509e13f2add3f48f`, nominated 2026-11-24T13:47:23.554Z |
| Nominee | none | ozan@trendwellventures.com |
| Application state | none | none (no application filed yet) |
| `GET /api/collective/eligibility` for that sign-in | not read | eligible, ground `partner_seat`, partner label Trendwell Ventures Inc., membership status none |

To undo: `DELETE /api/partner/me/collective-seat` with a written reason (the Release action on the same screen).

### What the code on the live release (26.93.0) requires after nomination

Read in `server/lib/partnerCollectiveSeat.ts`, `server/lib/collectiveGround.ts`, `server/lib/companySourcing.ts`, `server/collectiveAppStore.ts`, `server/collectiveWaitlistRoutes.ts`, `server/adminCollectiveRoutes.ts`, `server/collectiveBillingStore.ts` and `server/lib/collectiveRenewalWorker.ts` at tag v26.93.0. The seat files are unchanged between v26.93.0 and the v26.95.0 build.

- A held seat stays held when the partner's company count falls to zero. Holding depends on the partner being active, not a test partner, and the nominee being an active team member.
- The count of active companies the partner manages is checked again, and must be at least one, at each of these steps: filing the Collective application, the administrator's approval, the membership payment, and every yearly renewal. With a count of zero each step answers with the refusal `PARTNER_NO_ACTIVE_COMPANIES`.
- The count comes from the partner's own company links whose company is neither archived nor deleted. The seven test companies are the whole count today, so after the cleanup the count is zero until Trendwell manages a real company.
