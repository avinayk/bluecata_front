# Live read-only observations, 23 November 2026 (owner-authorised, answer "A" to Question 1)

1. GET https://capavate.com/api/healthz (anonymous): version 26.93.0, migration ledger highest applied 321, on disk 321.
2. POST /api/auth/login as the owner (the established walkthrough sign-in), then GET /api/auth/me: isAuthed true, isAdmin true.
3. GET /api/admin/users?limit=1000 (signed in as the owner, read-only): 61 users, total 61.
   Roles and statuses: founder active 27; investor active 24; consortium_partner active 8; admin active 1; admin suspended 1.
   No user of any role has status "pending". There is no administrator who has been invited and has not yet set a password.
   Result: the precondition for the administrator takeover finding (section 4.1, number 1 of the Security Review) is NOT present on live at the time of this read.
No write was made. No finding was tested against the live site.

## Further read-only observations, same day (for the pre-flight)

4. GET https://capavate.com/ (anonymous) names the script `assets/index-D7q7Jjpg.js` and the style sheet `assets/index-nZB6_-be.css`.
   GET of that script (anonymous, 7,312,396 bytes) contains each of these strings exactly once: "Change payment method",
   "Your data is encrypted end-to-end", "Your new card has been saved", "input-change-card",
   "Invalid card number (Luhn check failed)", "Add payment method". The card-entry window is therefore in the live bundle.
5. GET /api/admin/subscriptions (signed in as the owner, read-only): 13 subscription rows. Status: pending_payment 9, active 4.
   Plan: founder_free 13. cardLast4 set on 0 rows; cardExpiry set on 0 rows. No company on live has card digits stored, so the
   card-entry window has not stored anything on live, and every founder's Billing page shows "No payment method on file" with
   the "Add payment method" button. Row keys: annualAmountMinor, cardExpiry, cardLast4, companyId, currency, invoicesCount, plan,
   prevRevisionHash, renewsOn, revisionHash, status, updatedAt, updatedBy, version.
6. From the user list in read 3: the `mfa` field is false for all 61 users, including both administrator rows. Nobody on live
   has the six-digit sign-in code switched on.
7. GET /api/admin/payments (signed in as the owner, read-only): total 11 payment rows. Every customerId is a company id (co_...);
   kind subscription_charge on all 11. No collective:, partner or vehicle customer ids exist in the live payment ledger today.
8. GET /api/investor/ma/initiatives (signed in as the owner, read-only): an empty list. No merger-and-acquisition initiative exists
   on live, so no forged initiative row exists either.

## Read 9. Team invitations by role and status (read-only, aggregates only)

Method: `GET /api/admin/companies` (13 companies), then `GET /api/founder/team/invitations?companyId=<id>` for each (13 replies, all 200). Only the role and status of each row were counted; nothing else from the replies was kept.

| Invitation role | Status | Rows |
|---|---|---|
| member | pending | 4 |
| owner | accepted | 1 |
| owner | pending | 3 |
| owner | revoked | 1 |

Total 9 rows. No accepted invitation with role member, viewer or admin exists. This counts invitations, not memberships, so it is an approximation: no read-only address returns company membership roles. On this evidence no live person holds an editor, viewer or company administrator membership through a team invitation today; four pending member invitations would become editors when accepted.

## Read 10. Team invitations: was the email sent (read-only, aggregates only; 24 November 2026 UTC)

Method: as read 9 (`GET /api/admin/companies`, then `GET /api/founder/team/invitations?companyId=<id>` for each of the 13 companies). Only the role, the status, the month of creation and whether `sent_at` is set were counted; nothing else was kept. Live version at the time: 26.93.0 (`GET /api/healthz`).

| Invitation role | Status | Email sent time recorded | Rows |
|---|---|---|---|
| member | pending | yes | 3 |
| member | pending | no | 1 |
| owner | accepted | yes | 1 |
| owner | pending | no | 3 |
| owner | revoked | no | 1 |

By month of creation: sent rows are from June (1), July (2) and September (1) 2026; rows with no sent time are from June (1), July (1), August (2) and September (1).

Reading: sending has worked for some rows and not for others, so the live evidence alone does not settle whether the team path sends today. The code evidence does: in the production build of v26.94.0 the team store's load of the mail module resolves to a file that does not exist (`node` resolution from `dist/index.cjs` gives MODULE_NOT_FOUND), and the failure is swallowed. The rows with a sent time may come from other writers of the same table (the partner portfolio invitation service stamps `sent_at` through a different path) or from earlier builds. Not tested on live: no invitation was created.

## Read 11. Mail transport mode on the live server (read-only; 24 November 2026 UTC)

Method: sign-in as the owner's administrator account, then `GET /api/admin/email/transport/config` (a read; the route only returns the configuration). Live version at the time: 26.93.0 (`GET /api/healthz`, build 2940eb1b). Only the fields below were kept; the account name and password fields were not recorded.

| Field | Value |
|---|---|
| mode | smtp |
| host | set, a Gmail host |
| port | 465 |
| secure | true |
| user | set (not recorded) |
| password | set (not recorded) |

Reading: the live server hands mail to a real mail server. So after v26.95.0 the sentence "The invitation is saved, but this server is not set up to send email, so no email was sent." should not appear on the live site; a team invitation is either sent or reported with the retry sentence. The number of application processes cannot be read through any web address; it is recorded as one process (pm2 fork mode) in `CAPAVATE_LIVE_ENVIRONMENT.md` and Avinay's reading confirms it at install.

## Read 12. Team invitations in the twelve companies that are not protected (read-only, aggregates only; 24 November 2026 UTC)

Purpose: a baseline for the post-install check that does not request anything of the protected company. Method: `GET /api/admin/companies` (13 companies listed), then `GET /api/founder/team/invitations?companyId=<id>` for each company except BluePrint Catalyst Limited, whose invitations were not requested. Only the role, the status and whether a sent time is set were counted; nothing else was kept. Live version at the time: 26.93.0.

| Invitation role | Status | Email sent time recorded | Rows |
|---|---|---|---|
| owner | accepted | yes | 1 |
| owner | pending | no | 3 |
| owner | revoked | no | 1 |

Total 5 rows in 12 companies. Compared with read 10 (9 rows in 13 companies), the difference is 4 rows with the role member (3 with a sent time, 1 without), which by subtraction belong to the company that was not requested here. For the post-install check, this table is the baseline; read 10's all-company total is not used for comparison.

## Read 13. The record that the two owner-protected rows are compared against after the install (read-only, fingerprints only; 24 November 2026 UTC)

Purpose: the post-install check that BluePrint Catalyst Limited and Test Kumar j are unchanged needs a record to compare with. No value of either row is kept here; only a fingerprint of what two administrator-wide lists show for them. Nothing was requested by the reference of either row, and no page of either was opened.

Fingerprint method, so the check can be repeated exactly: take the one row as it appears in the list reply, write it as JSON with the keys sorted (Python `json.dumps(row, sort_keys=True)` with default settings), and take the SHA-256 of that text.

| Row | List it is read from | What the list shows | Fingerprint |
|---|---|---|---|
| BluePrint Catalyst Limited (a company) | `GET /api/admin/companies` (the reply already made for read 12; 13 companies) | 30 listed fields | all 30 fields: `8201cef4b462a7bbac27fc7e1062b6289a615eb26d9d87f46d16214f5025a5ec` |
| The same row, without the eight fields that describe the last 30 days and can change with the calendar alone (`events30d`, `lastActivityAt`, `softCircles30d`, `softCircle30dAmountMinor`, `softCircle30dByCurrency`, `softCircle30dCurrencies`, `softCircle30dCurrency`, `softCircle30dUnavailableReason`) | as above | 22 fields | `564e3fee585b31a8d70b7dc2a95935eb73f12f85b501f9d6d1571ee7c875315f` |
| Test Kumar j (a person who is a Collective member, not a company; not in the company list) | `GET /api/admin/collective/members` (2 members listed; the handler was read in the code and writes nothing) | 14 listed fields; status active, no paid period, no seat, not deactivated | `7cf9b93eca135546acafe7f798a3a58121d37e74b0a95462ffe551d520414741` |

Stability seen so far: the company-list fingerprint over all 30 fields was identical in the replies of 23 November (read 9) and 24 November (read 12). The member fingerprint was identical in the replies of 22 November (the v26.93.0 walkthrough) and 24 November.

How to use it after the install: repeat the two list reads and the fingerprints. The 22-field company fingerprint and the member fingerprint are expected to be identical. If the 30-field fingerprint differs while the 22-field one is identical, only a 30-day figure moved, which the calendar alone can cause; that is reported, not treated as a change to the row.

## Read 14. Partner API environment after Avinay's activation (read-only; 24 November 2026, 13:19 UTC)

Made after the second seal of v26.95.0, so it is not counted in the release documents (they count thirteen reads). Avinay's activation report (received from the owner on 24 November) says the two partner API lines were added and the application restarted at 06:09 UTC on 24 November 2026.

- `GET /api/admin/partner-api/environment` (administrator session): `processEnvironment` live, `kekUsable` true, `kekVersion` 1, `lock` empty, `mailMode` smtp, `authorityConfigured` true, `authority` capavate.com.
- `GET /api/healthz` (no session): version 26.93.0; degraded list `bridge_env_not_ok`, `bridge_outbound_not_configured`, `bridge_outbox_backlog`, the same three entries as before.
- `GET /api/v1/partner-integrations/status` with no key: 401.

Result: the three values the lead was waiting for are as required. No key value was read, shown or kept; the address does not return it.
