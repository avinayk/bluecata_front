# Live Walkthrough Report: Capavate v26.93.0 (22 November 2026)

Read-only walkthrough of capavate.com after Avinay's install. Taken 22 November 2026, 12:20 to 13:10 UTC, signed in as the owner's administrator account. Nothing was written: every request was a GET, and the page browser was set to refuse any other method (one page tried a price-quote POST, which was refused and is listed below). Evidence (responses, page texts and screenshots of 53 pages) is kept with the build.

## 1. Verdict

The install is correct and complete. Every check in the Post-Install Walkthrough passes except P11, which is not an install fault: the two presentation fees have not been set yet, because that owner step from v26.92.0 was never done on live. Nothing needs to be undone. The list of what remains is in section 6.

## 2. Install gate

| Check | Expected | Seen | Result |
| --- | --- | --- | --- |
| Version | 26.93.0 | 26.93.0 | Pass |
| Build | starts `2940eb1b` | `2940eb1be2a98cc3f13cb7201575ceaa8365dfce`, from `BUILD_SHA` | Pass |
| Ledger | 321 of 321, 0 pending, agree | 321 of 321, 0 pending, agree true | Pass |
| Served bundle | `index-D7q7Jjpg.js`, `index-nZB6_-be.css` | the same two | Pass |
| Vault key | present | present | Pass |
| Degraded list | nothing new | the same three bridge entries as on 19 November (backlog 1,162, unchanged); no `data_op_failed`; email outbox 0 | Pass |
| Install shape | A or B | B: straight from v26.91.0 (the v26.92.0 installer rows are stamped 21 November 05:01 UTC, the same minute as this install) | As rehearsed |
| `Cache-Control` on the page shell | `no-cache` | header absent | Open, hosting (Avinay) |

## 3. Jobs and anonymous doors

- Scheduled jobs page: 18 jobs. The two Collective jobs run every 60 minutes and both ran at 12:02 UTC ("examined 0, expired 0" and "examined 0, lapsed 0, failed 0, holds retried 0, holds resolved 0"). The nine Managed SPV jobs are registered and not on schedule (switch off). The seven partner API jobs run; the webhook delivery job reports "paused, waiting for key encryption key and environment", which is expected until the partner API values are set.
- Anonymous doors: all eleven Wave C doors answer 401, plus five further admin and partner doors, 16 of 16. The four doors whose real method is POST or PUT were probed with GET on the same path (the guard refuses before the method matters); Avinay's own step 9 covers the exact methods.

## 4. Signed-in reads P1 to P13

| Step | Expected | Seen | Result |
| --- | --- | --- | --- |
| P1 | administrator audience 1 or more | `adminAudienceCount` 3; 0 held emails | Pass |
| P2 | both categories USD 360.00, source admin | individual and fund both 36000 USD yearly, source admin, from the database | Pass |
| P3 | fund label and entity step | "Fund / SPV / Family office", `requiresEntity` true; individual false | Pass |
| P4 | 218 new guidance records, 214 approved, 4 drafts | 199 Collective plus 19 partner integration records from migration 0321: 214 approved, 4 drafts (the four decision letters) | Pass |
| P5 | test partners labelled | Test partner on GTA, HHHH, Xyz, ABC and the nine archived partners; not on Ceysin, Agile Ventures Holdings, Post Oak Group, Keiretsu Forum Canada, Trendwell Ventures, BluePrint Catalyst Limited | Pass |
| P6 | 4 names plus 9 archived | 13 designated of 19 partners; no partner holds a seat | Pass |
| P7 | lapse grace 30, visibility window 600, stored values; worker off | 30 days and 600 seconds, both "Stored database value"; renewal worker enabled false, not running | Pass |
| P8 | members page with paid period and seat columns | both columns present; 2 active members (Test Kumar j, Ozan Isinak), neither with a paid period or a seat | Pass |
| P9 | test application still open | `app_14a36fbcde039d0d`, Submitted, 15 November, Individual investor, USD 360.00 quoted | Pass |
| P10 | Neou charge unchanged | on hold, administrative fee USD 840.00 awaiting payment (`cafc_1a212e9b96175d16`), the four "Resolve the historical fee" choices available | Pass |
| P11 | administrative fee USD 440.00 | application fee "Not set"; administrative fee USD 840.00 "needs confirmation" | Not done yet (owner setup from v26.92.0) |
| P12 | BluePrint unchanged | accepted, listed, "approved before the two-fee rule", no fee, no fee control | Pass |
| P13 | no webhook endpoint | no integration, no intake partner, no endpoint | Pass |

Also read: applications are open on live; no partner promotions; 11 payments on record, all founder subscription charges; the audit chain verifier reports "chain verified clean" on the recent ticks shown; payment window for the application fee 14 days.

## 5. Screens

53 pages opened across the admin area (dashboard, all Collective pages, Pricing and Payments tabs, Payments, Guidance, Partners and two partner records, Partner integrations, Scheduled jobs, Consortium applications, Companies, Users, Investors, Email, Release switches, Audit chain, Reconciliation, Telemetry) and the member-facing pages the administrator account can reach (apply to Collective, membership, member directory, founder apply-to-present, public home). No page error, no failed admin request, no blank label and no guidance key shown as raw text. The three review dialogs (test application, Neou, BluePrint) open and read correctly.

Differences found, none of them blocking:

1. **Collective gate legal text is still the placeholder.** The gate shows "Placeholder copy pending counsel review" (version PLACEHOLDER-v0.1). This is the deferred item G6 and it is visible to every member entering the Collective. It should be replaced before paying members are invited.
2. **100 guidance drafts await approval**: 4 from v26.93.0 (the decision letters, which hold the emails until approved), 72 from v26.92.0 (presentation fee sentences), 23 from v26.88.0 and 1 from v26.91.0 (partner intake sentences). Pages show the same words from the built-in fallback meanwhile, so nothing is broken; the letters are the only ones with an effect.
3. **Application Fee tab, cosmetic.** In the "Source of truth" panel the "Resolved from" value is cut off at the panel edge, and the registry table's "Last edited" column is cut off on the right. Present since v26.92.0.
4. **Administrator account on member pages, cosmetic.** Because an administrator passes the member gate, the investor Collective card says "Your Collective membership is active" for the administrator account, which has no membership, and the membership page says "A chapter has to be chosen" where "no membership on record" would be accurate. Real investors and members are not affected.
5. **Known deferred items seen as expected:** the cadence word "yearly" on the member billing panel, the ticker "0 applications today", and raw reference ids on administrator-only screens (activity feed, payments, partner record, review dialog header).
6. One page (founder plan selection) asked for a price quote with a POST; the walkthrough refused it, so that one quote was not displayed. Not a fault.
7. "Test Kumar j" (test@gmail.com) is an active Collective member with no paid period. A member with no period end never lapses, so this test account stays active until deactivated by hand.

## 6. What happens next

Owner go-ahead needed (each is a live write through the screens):

1. Set the two presentation fees: application fee USD 340.00 and administrative fee USD 440.00. Until then no founder can apply to present and no approval can charge. The confirm button on the USD 840.00 banner must not be pressed.
2. After step 1, resolve Neou's historical fee: replace USD 840.00 with the USD 440.00 administrative fee (ruling Q1 A).
3. Read and approve the four decision letters on the Guidance page; then approve or edit the other 96 drafts (one "Approve all drafts from release" control per release).
4. Reject the test application `app_14a36fbcde039d0d` with the reason "test application". Its rejection email goes to ozan@capavate.com once the rejection letter is approved, which is the first proof of email delivery.
5. Decide whether to deactivate the test member "Test Kumar j".

Owner decisions:

6. Counsel text for the Collective gate (G6) before paying members are invited.
7. Tell the five real partners about the Collective seat before anyone nominates; the seat card is already visible to their managing partners.
8. Whether to re-send the partner API guide to Narro, and when to set the partner API values.
9. Whether the renewal worker stays off (members then renew by paying inside the renewal window; the lapse job handles the rest).

Avinay:

10. Serve `index.html` with `Cache-Control: no-cache`.
11. Send the install record: both `db:migrate` outputs, the `data-ops` line, the scheduler summary line and confirmation that `COLLECTIVE_JOBS` is unset.
12. Set `PARTNER_API_ENVIRONMENT` and `PARTNER_API_KEK_V1` only when asked.

Build side (next release register):

13. OpenAPI constraints for website and founding year; guidance-keyed cadence labels; the two cosmetic items in section 5 (3 and 4); ticker; founder backfill resend hint; build SHA at boot.
