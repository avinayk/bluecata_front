# Real-reply check of two group 3 screens (release v26.96.0)

## What this is

Evidence, not suite tests. Two screens built by group 3 were run against the replies of the real server routes built by group 1, to see whether the screens and the routes agree. Group 3's committed tests stub the transport; this check does not.

- The administrator's Partner link card on the company page, against `GET /api/admin/companies/:id` and `DELETE /api/admin/companies/:id/consortium-partner` (specification section 1.7, commit `67ab56e6`).
- The capital card of the partner dashboard, against `GET /api/partner/me/dashboard` (specification section 2, commit `937f6d0a`).

The release lead asked for the check and asked for it to be kept here. The findings are in section 12.1 of `mspv/preflight/wu/groups/WU_GROUP_3_REPORT.md`.

## Result

2 files, 14 cases, 14 pass, 0 fail. No mismatch between a screen and a real reply was found.

- Administrator's card: 10 cases, 21 requests sent by the screen.
- Dashboard: 4 cases, 6 requests sent by the screen.

An earlier pass of the same two files read 12 of 14. Both failures were faults in the check files, not in a screen or a route: one expected the done message as an exact list of three lines where it has a fourth element; the other mounted the dashboard for a firm with nothing at all, where the real reply says `empty: true` and the page correctly shows its getting-started state. Only the check files were changed. The files here are the corrected ones, as they ran in the passing run.

## When and at which commits

- Run started 25 November 2026, 23:36:37 UTC, through the slot script, alone.
- Head of branch `pricing-l-int` at that moment: `3e42ad5c`.
- Server code under check: as committed at `67ab56e6` and `937f6d0a`. No product file changed after `937f6d0a` up to the run, apart from group 2's shared-window focus change `00d358ae`.
- Group 3's screens: as committed at `8c647f1a`.

## The files

| File | What it is |
|---|---|
| `zz_g3_real_replies_admin_check.test.tsx.txt` | The check of the administrator's card, as run |
| `zz_g3_real_replies_dashboard_check.test.tsx.txt` | The check of the dashboard's capital card, as run |
| `run_check_as_run.sh.txt` | The script that ran them, as run |
| `vitest_result.json` | The test runner's result of the passing run |
| `admin_exchanges.json` | Every request and reply of the administrator's check: 35 exchanges, 21 of them sent by the screen (`from: "screen"`), the others by the check's own set-up (`from: "setup"`) |
| `dashboard_exchanges.json` | The same for the dashboard: 19 exchanges, 6 of them sent by the screen |

The two check files carry a `.txt` ending so that no test runner collects them. Their first comment line says "not committed"; that was true when they ran, and the files are kept unchanged.

## How it works

In each check the browser's `fetch` is replaced by a bridge that hands the request to the real route handlers, mounted on a real express application over the test run's in-memory database, under the repository's test identities. The screen's own request code and query client are the real ones. So every reply the screen reads is the one the real route wrote, and every request the route receives is the one the screen sent.

The states were made through the product's own stores and routes where one exists. Four were made by a direct statement on the in-memory test database, because no route produces them: the stored partner id of a link changed to one with no contact record (null partner name), the link table renamed away and back (unreadable), a trigger that ignores the write (not saved), and one stored currency changed and restored (stored records differ from the engine).

## What was stubbed

Not group 1's work under check, so answered by the check itself:

- Administrator's page: the company list, the profile, the onboarding record, the rounds list, and the guidance read (which answers empty, so the bundled text is shown).
- Dashboard: the feature flags, `/api/partner/me`, the guidance read (empty, as above), the role hook, the page shell, and the neighbouring panels that have reads of their own.

## What was not reached

- Every real unlink reply carried `founderList: "clear"` and `attribution: "clear"`. A real reply with `unconfirmed` was not produced. The unconfirmed lines are covered only by group 3's committed test, with a stubbed reply.
- A real 404 `COMPANY_NOT_FOUND` on the unlink request itself was not produced. It was produced on the card's read.
- The other group 3 screens (pipeline card, portfolio, referral, subscription, vehicle list) were not run on real replies.
- Nothing was run against a live database or the live site. The run is on the in-memory test database only.

## Data in these files

Every company, partner and person in the files is a fixture made for the run or one of the repository's test identities. The only addresses are fixture addresses at `example.com` and `partners.example`. The files hold no credential.

## To run it again

1. Copy the two check files, without the `.txt` ending, to `client/src/pages/admin/__tests__/` (the administrator's check) and `client/src/pages/partner/__tests__/` (the dashboard's check). Their imports are relative to those folders.
2. Run the two files with the test runner, through the slot script.
3. Remove the two copies. They are not part of the suite.

The checks write their exchange logs to `/tmp/g3/`; that folder must exist.
