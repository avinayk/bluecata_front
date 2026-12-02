# Live Walkthrough Report: Capavate v26.95.0 (25 November 2026)

Read-only walkthrough of capavate.com after Avinay's install of v26.95.0. Taken on 25 November 2026, 12:35 to 12:50 UTC, by the steps of the Post-Install Walkthrough for v26.95.0, route 1 (installed directly over v26.93.0).

## 1. Verdict

The install is correct and complete. Every check that can be read on the live site passes. Two items stay open and neither is an install fault: the page cache header (Avinay's nginx step, which he lists as still to do) and the visible label on the three legal notices, which sits inside the application form that I did not start (the stored notices themselves are correct). Nothing needs to be undone.

How it was done, stated exactly:

- Every request was a GET. The page browser was set to refuse any other method, and it refused none because no page tried one. It was also set to skip the three addresses that can write on a GET, and anything naming the protected company.
- The only requests that were not GETs were the sign-ins themselves: the administrator account twice (the first session was ended at about 12:38 UTC, most likely because that account was signed out on another device, which ends all of its sessions), and the Trendwell Ventures partner account once.
- The Trendwell sign-in is a departure from the written walkthrough, which uses the administrator account only. I used it, with the sign-in you gave me on 24 November for the Trendwell work, for three reads: the seat, the eligibility answer and the two Collective entry pages. Nothing was pressed. I did not sign out of it, because signing out ends every session of that account, including yours; the session expires by itself.
- No company Billing page was opened, and nothing was requested by the id of BluePrint Catalyst Limited.

## 2. What Avinay reported

From his install report (25 November, 05:43 UTC):

| Item | Reported |
| --- | --- |
| Route | 1, directly from v26.93.0 |
| Database step | migration 0322 applied on the first run, nothing on the second run |
| Start-up lines | data operations: applied 0, already 5, failed 0; 18 jobs registered, 9 started; partner API ready with its 7 jobs; the two Collective jobs started; no mail warning |
| Backup | `/root/backups/2026-11-25/v26.95.0/`; the previous program folders are kept beside the new ones |
| Code on the server | The copy he sent back matches the sealed installer: the server program has the sealed fingerprint (sha256 `e4979523…b32a`) and the page files are identical |
| Still open on his side | The page cache blocks in nginx; the second notification secret, once you have passed it to him securely, then a restart |

## 3. Install gate

| Check | Expected | Seen | Result |
| --- | --- | --- | --- |
| Version | 26.95.0 | 26.95.0 | Pass |
| Build | `6f523f56…` | `6f523f5676a9f3b823d4c4dcda33e2004fa2ee7e` | Pass |
| Database ledger | 322 of 322, 0 pending | 322 of 322, 0 pending, agree true | Pass |
| Served page files | `index-rc04TDG2.js`, `index-CP4wliLZ.css` | the same two; the script is 7,348,893 bytes and byte-for-byte the sealed one | Pass |
| Vault key | present | present | Pass |
| Degraded list | nothing new | the same three bridge entries as before; email queue 0 | Pass |
| Anonymous doors | 14 doors refuse a visitor who is not signed in | 14 of 14 answer 401. The other 8 doors are not GETs and remain rehearsal evidence only | Pass |
| Jobs | 18 registered, 9 running | Scheduled jobs page: the two Collective jobs ran at 11:43 UTC with nothing to do; the nine managed-vehicle jobs are off as intended; the seven partner API jobs run every minute | Pass |

One line to know: the partner webhook delivery job reports "paused, waiting for environment". On 22 November it was waiting for the key as well; the key is now in place. The remaining wait ends when you confirm the environment in Part 3 of "Narro go-live: your steps" (the box "Confirm the environment of this database"). It is your step, not a fault.

## 4. Signed-in reads carried from v26.94.0 (P1 to P12)

| Step | Expected | Seen | Result |
| --- | --- | --- | --- |
| P1 | 38 guidance records from migration 0322, all approved, none in draft; three with an approved version 2 | 38 of 38 present and approved, none in draft; version 2 approved on the two apply-page review records and the Disclosures page description | Pass |
| P2 | The three legal notices, version 1, adopted 22 November 2026, no placeholder wording | The stored notices: three, version 1, owner adopted, 22 November 2026. The served script no longer contains "Placeholder copy pending counsel review" and does contain the label. The label itself was not seen on a screen: it is shown inside the application form (the accreditation step, the optional documents card and the declaration), and I did not start an application | Pass on the record; label not seen on a screen |
| P3 | The administrator can read the consent list | 200, 94 consents | Pass |
| P4 | Application Fee tab shows USD 340.00 and USD 440.00 in full | "Current amount: $340.00" and "Current amount: $440.00", both "confirmed on record" from the database | Pass |
| P5 | The administrator's own Collective card does not claim a membership | "You are viewing this page as an administrator. This account holds no active Collective membership." on the Collective card and on the membership page | Pass |
| P6 | Cache header on the page shell after the nginx change | No cache header yet | Open, hosting (Avinay) |
| P7 | The corrected founder apply-page sentences | Present; the heading "How vouching works" kept, as ruled | Pass |
| P8 | The renewal settings sentence | Shown on Pricing & Payments, Config tab: "The lead window, quiet window, grace and visibility settings apply at once. Turning the worker on or off, or changing the poll interval, takes effect at the next server restart." Renewal worker off, not running | Pass |
| P9 | Both payment cards show "Webhook endpoints" with the two addresses; refusal count noted with the time | Both cards show "Subscriptions: /api/webhooks/payment-gateway/airwallex" and "Collective: /api/airwallex/webhook/collective". At 12:40 UTC: 1,634 refused notifications (1,538 on 22 November), 0 refused for a missing configuration, 0 reconcile polls, "No webhook events yet" under Recent webhook events | Pass, with the note below |
| P10 | Neou's charge as left | Accepted; "Administrative fee: $440.00 · Awaiting payment"; charge `cafc_0b4a558161e81151`, pending, attempt 2, no payment opened at the provider on the last send, exactly as left on 22 November | Pass (as left) |
| P11 | Application USD 340.00, administrative USD 440.00 | Both, from the database | Pass |
| P12 | The BluePrint Catalyst Limited row and the Test Kumar j member row unchanged by the install | Both fingerprints identical to the read taken before the install; 13 companies, 2 members | Pass |

Note on P9. The 96 refusals since 22 November all arrived before the install. The newest is from 05:06 UTC on 25 November, 37 minutes before the install; none arrived in the seven hours after it up to my read. That is too short a time to say the correction works, because gaps of several hours also occurred before. No notification has been accepted yet either. The first real payment remains the proof, exactly as written in item 7 of "Your steps (v26.95.0)".

## 5. Signed-in reads new in v26.95.0 (S1 to S11)

| Step | Expected | Seen | Result |
| --- | --- | --- | --- |
| S1 | The new script; "How card payment works"; "No card is stored on Capavate."; none of the old card-form strings | All as expected; none of the five old strings | Pass |
| S2 | The administrator still sees every payment | 11 rows, the same number as the administrator payments list at the same moment | Pass |
| S3 | One payment opens | 200 with the row (not a BluePrint Catalyst Limited row) | Pass |
| S4 | The initiatives list answers | 200, empty list | Pass |
| S5 | No card digits stored; no subscription row written by the install | 13 rows as on 23 November (9 awaiting payment, 4 active); card digits and expiry on 0 rows | Pass |
| S6 | Billing "Payment method" card as a founder sees it | Not checked on live (a founder screen). Read instead: S1 and S5 | Not checked on live |
| S7 | Settings billing section as a founder sees it | Not checked on live (a founder screen). Read instead: S1 | Not checked on live |
| S8 | Team invitations of the twelve companies other than BluePrint Catalyst Limited, unchanged | 12 of 12 replies 200; 5 rows, identical to the read before the install (1 accepted and sent, 3 pending and not sent, 1 revoked) | Pass |
| S9 | The pending invitations list as a founder sees it | Not checked on live (a founder screen). Read instead: the replies of S8 carry the address, the sent time and the status the list shows | Not checked on live |
| S10 | Mail service: mode `smtp`, host set, port 465, secure | The same | Pass |
| S11 | The two rows of P12, read again after everything else | Both fingerprints identical again at 12:45 UTC | Pass |

## 6. Screens

25 administrator pages and 2 partner pages were opened: dashboard, Collective applications and the Neou review window, Collective settings, seven Pricing & Payments tabs (application fee, config, overview, pricing and gateway, member subscriptions, payment schedules, tiers), Payments, Guidance, Scheduled jobs, Partner integrations, Companies, the Collective card, both apply pages, the membership page, the legal page and the sign-in page. No page error. No page tried to write.

Three requests were refused by the server, all three known from before and none new in this release: the old portfolio address for an account with no investor profile (403), a sponsorship notice for a company that has none (404), and a dues price quote for the administrator account, which has no membership to quote (409).

Other things seen, none of them blocking:

1. Three older guidance drafts remain, dated 6 November, all vehicle-wizard sentences (each a draft version 2 beside an approved version). They are not from this release and no release banner lists them. Pages show the approved wording.
2. Raw reference ids are still shown on administrator-only screens (the Neou review window, the fee registry, the gateway card). Known, deferred.
3. The Trendwell partner account has no display name on record. The platform asks for one before messages are sent; your business partner will see the same request on his own account.
4. Two addresses I tried for the partner area do not exist ("Page not found"). That was my guess at the address, not a product fault.

## 7. Trendwell Ventures, as it stands

| Item | Seen at 12:45 UTC |
| --- | --- |
| Plan | Nexus (USD 840 a year), partner record active, set on 24 November. No payment for it on record: the payments list still holds the same 11 rows as before |
| Collective seat | Held, nominated 24 November 13:47 UTC; no application started; 7 active managed companies counted |
| Collective eligibility | Eligible to apply, on the ground of the partner seat; the entry page shows "Eligible to apply" and "Apply to join" |
| Test data | Untouched. Nothing has been removed or hidden yet |

## 8. What was not checked on live

As the walkthrough requires, this is the full list of fixes that cannot be shown on the live site without a write, with the place each is proven. "Rehearsal" means the final build run on a scratch database with stand-ins for the payment provider and the mail server.

| Fix | Why it cannot be read on live | Where it is proven |
| --- | --- | --- |
| A person who is not an administrator reads only their own payments; anyone else's is refused (403) or not found (404) | It needs a second, non-administrator sign-in. I do not sign in as another person (see the note under section 1 on the Trendwell sign-in) | Rehearsal: browser walkthrough of the final build, 59 checks, 59 passed |
| Starting an initiative is refused for a person with no access to the company, before anything is stored or sent | Starting an initiative is a write | Rehearsal: automated tests, results in Engineering and Verification, part 1, section 9 |
| The initiatives list is filtered by the person's access | The live list is empty, and an administrator is not filtered | Rehearsal: browser walkthrough of the final build, 59 checks, 59 passed |
| A started initiative survives a restart | Needs a write and a restart | Rehearsal: the production bundle started on a scratch database, 0 failed checks, 67 passed lines |
| Company creation cannot be used to join an existing company ("A company with this reference already exists. Nothing was created or changed.") | Creating a company is a write | Rehearsal: automated tests, results in Engineering and Verification, part 1, section 9 |
| A view-only member is refused on the listed writes; bank details are for the founder or a co-founder; invitations and removals respect the caller's role | Every one is a write. On 23 November there were no accepted team invitations with the member, viewer or admin role. No read-only address returned stored company membership roles, so this does not establish that there were no editors or view-only members on live (live read 9) | Rehearsal: browser walkthrough of the final build, 59 checks, 59 passed |
| The team invitation email is really sent in the production build | Sending an invitation is a write | Rehearsal: the production bundle started on a scratch database, 0 failed checks, 67 passed lines |
| "Invitation saved, email not sent" and inviting again (a new link and a fresh 14 days on the same invitation when its email was never sent; no second email when it was); the form keeps what was typed when the email was not sent, and the kept tick is cleared when the address or the company changes, also when the change is made while the request is pending | A write, and it needs the mail service to fail | Rehearsal: browser walkthrough of the final build, 59 checks, 59 passed |
| A server with no mail service switched on (`SMTP_MODE` not `smtp`) saves the invitation, records no sent time and says "The invitation is saved, but this server is not set up to send email, so no email was sent." | A write, and the live server is in `smtp` mode (read on 24 November 2026 UTC), so the sentence is not expected there. S10 reads the mode again after the install | Rehearsal: the production bundle started on a scratch database, 0 failed checks, 67 passed lines |
| The invited person's name is escaped in the email; two requests for the same invitation at the same moment send one email with one link | Writes | Rehearsal: automated tests, results in Engineering and Verification, part 1, section 9 |
| The retired address answers 410 to a signed-in caller ("Capavate does not store cards. Card details are entered on Airwallex's secure payment page at checkout. Nothing was saved.") | It is a `PATCH`. The handler writes nothing, but the rule of this walkthrough is GET only. Signed out it answers 401: Avinay's install check, and rehearsal evidence only for me (section 2) | Rehearsal: browser walkthrough of the final build, 59 checks, 59 passed |
| The merger-and-acquisition sharing switch shows the refusal sentence as a line under "Couldn't save." and returns to the last position the server confirmed; the switches are locked until the stored choice has been read, and while a save is on its way; a read the server refuses shows the locked sentence and the server's own sentence, with no promise that a reload helps | Changing the switch is a write, and the card is on a founder's screen | Rehearsal: browser walkthrough of the final build, 59 checks, 59 passed |
| The Billing "Payment method" card, the "How card payment works" window with its eight status sentences and its fallback sentence, and the Settings billing sentence, on a founder's screen | They are founder screens. I do not open a company's Billing page (S6, S7) | Rehearsal: browser walkthrough of the final build, 59 checks, 59 passed |
| The pending invitations list on Company Management, on a founder's screen | A founder screen (S9) | Rehearsal: browser walkthrough of the final build, 59 checks, 59 passed |
| Whether company creation was ever used on live to join an existing company | Unknown. Not tested, and it cannot be read through any read-only address (register R-CO-1). Nothing is run on the live server for it (decision 3 in "Your steps (v26.95.0)") | Not proven either way |

The real-payment proofs (your own dues of USD 360, Neou's USD 440, the first notification, and the first payment of each other kind, including Trendwell's USD 840) happen after this report. I read and record each one when you tell me it is done.

## 9. What happens next

Avinay:

1. Add the page cache blocks to nginx (his open item).
2. When you have passed him the second notification secret by a secure channel, add it to the server and restart.
3. Send the remaining confirmations from his checklist (proxy hop count, site address setting, upload size limit for the API, clock sync, outbound HTTPS).

You, in this order:

1. Airwallex: register the Collective notification address and pass its secret to Avinay (item 7 of "Your steps (v26.95.0)", steps 5 to 7). Do this before the first Collective payment so that payment also proves the notification.
2. Apply to the Collective from the Trendwell sign-in, approve it as administrator, then pay the USD 360 dues with a real card (item 5). Tell me and I read the record.
3. Pay Trendwell's partner plan, USD 840.
4. Ask the Neou founder to press "Pay the administrative fee" (item 6). If the page says the payment could not be started, wait ten minutes and use Replace.
5. Narro: Part 3 of "Narro go-live: your steps", which starts with confirming the environment.
6. The nine decisions in Part A of "Your steps (v26.95.0)". None blocks anything.
7. Two answers on the Trendwell test-data cleanup (v26.96.0), which I am holding for: how the removals are made, and what happens to the five oldest test vehicles.

Standing cautions: do not open a founder's Billing page on the live site while signed in as administrator, and tell me before inviting a new administrator.
