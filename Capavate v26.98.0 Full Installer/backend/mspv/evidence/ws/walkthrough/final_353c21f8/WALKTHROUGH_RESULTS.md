# Release 26.95.0: browser walkthrough results on the final build

Run by the lead on 24 November 2026 (UTC) with a headless Chromium (Playwright) against the local demo server, scratch database only. Nothing was sent to capavate.com, to a payment provider or to a real mailbox.

- Product tree: `353c21f8` (frozen). Server bundle `dist/index.cjs` sha256 `e49795234233b0e85118894f84171934847755cd44f59e22ab0af642afb9b32a`; entry script `index-rc04TDG2.js`.
- Plan followed: `mspv/tools/ws/WS_WALKTHROUGH_PLAN.md`. Scripts as run: `walk.mjs.txt`, `extra.mjs.txt` in this folder.
- People: founder and view-only member are Collective members in the demo; the co-founder is not (so the refused-read case can be seen).

**Total: 59 checks, 59 pass, 0 fail.**

## Billing: the Payment method card and the window, six companies

11 pass, 0 fail.

| Check | Result | What was seen |
|---|---|---|
| billing main | pass | {"summary": "No card is stored on Capavate. You enter a card on Airwallex's secure payment page each time you make a payment.", "label": "How card payment works", "state": "Your current plan is active and no payment is due right now. When your current period ends and you choose to renew, you can pay with any card on Airwallex's  ... |
| billing main phone width, no sideways scroll | pass | {"overflowPx": 0} |
| billing noplan | pass | {"summary": "No card is stored on Capavate. You enter a card on Airwallex's secure payment page each time you make a payment.", "label": "How card payment works", "state": "This company has no active paid plan and no payment is due. If you choose a plan later, you will enter your card on Airwallex's payment page at checkout.", " ... |
| billing comped | pass | {"summary": "No card is stored on Capavate. You enter a card on Airwallex's secure payment page each time you make a payment.", "label": "How card payment works", "state": "This company has complimentary access and no payment is due. No card is needed or stored.", "cardBtn": 0, "winBtn": 0, "inputs": 0} |
| billing pending | pass | {"summary": "No card is stored on Capavate. You enter a card on Airwallex's secure payment page each time you make a payment.", "label": "How card payment works", "state": "A subscription payment for this company is not complete. Select Continue to checkout to review your plan and pay on Airwallex's secure payment page.", "cardB ... |
| billing pending phone width, no sideways scroll | pass | {"overflowPx": 0} |
| billing pending: Continue to checkout opens the plan page | pass | https://localhost:5335/founder/subscribe |
| billing ending | pass | {"summary": "No card is stored on Capavate. You enter a card on Airwallex's secure payment page each time you make a payment.", "label": "How card payment works", "state": "Your subscription is set to end at the close of the current period and no payment is due right now. If you resume or subscribe again later, you can use any c ... |
| billing ended | pass | {"summary": "No card is stored on Capavate. You enter a card on Airwallex's secure payment page each time you make a payment.", "label": "How card payment works", "state": "This company's previous subscription has ended and no payment is due. If you choose a plan again, you will enter your card on Airwallex's payment page.", "ca ... |
| billing failed read: honest sentence, no payment button | pass | {"st": "We could not read your subscription just now, so this page cannot say whether a payment is due. No payment was taken. Close this window and try again.", "pay": 0} |
| billing: no page errors | pass | [] |

## Settings: Billing and Subscription tab

3 pass, 0 fail.

| Check | Result | What was seen |
|---|---|---|
| settings billing tab wording | pass | {"top": "No card is stored on Capavate.", "empty0": "No card is stored on Capavate. You enter a card on Airwallex's secure payment page each time you pay.", "lbl0": "How card payment works"} |
| settings: How card payment works opens Billing | pass | https://localhost:5335/founder/billing |
| settings plan tab wording | pass | {"lbl": null, "empty": null} |

## Role refusals and unchanged reading

12 pass, 0 fail.

| Check | Result | What was seen |
|---|---|---|
| viewer company save refused with plain sentence | pass | ["Save failed Your role in this workspace is view-only, so you cannot save changes. Ask the founder, a co-founder or a teammate who can edit to do this step."] |
| viewer invite refused with plain sentence | pass | ["Save failed Your role in this workspace is view-only, so you cannot save changes. Ask the founder, a co-founder or a teammate who can edit to do this step.", "Invite failed Only the founder, a co-founder or an administrator of this workspace can invite or remove teammates. Ask one of them to do this step."] |
| editor company save works | pass | ["Company saved"] |
| editor invite refused with plain sentence | pass | ["Company saved", "Invite failed Only the founder, a co-founder or an administrator of this workspace can invite or remove teammates. Ask one of them to do this step."] |
| viewer can still open /founder/rounds | pass | {"toasts": [], "len": 1114} |
| viewer can still open /founder/cap-table | pass | {"toasts": [], "len": 576} |
| viewer can still open /founder/dataroom | pass | {"toasts": [], "len": 649} |
| viewer can still open /founder/dashboard | pass | {"toasts": [], "len": 6730} |
| viewer can still read /api/founder/team/members | pass | 200 |
| viewer can still read /api/founder/team/invitations | pass | 200 |
| invitation list carries no token or link | pass | {"ok":true,"invitations":[]} |
| viewer can still read /api/rounds | pass | 200 |

## Team invitations on both forms

12 pass, 0 fail.

| Check | Result | What was seen |
|---|---|---|
| settings: invite button disabled until the tick | pass |  |
| settings: Invitation sent, one letter, form emptied, tick cleared | pass | {"t": ["Invitation sent"], "letters": 1} |
| letter has the sign-in link and no raw token | pass | {"at":"2026-11-24T04:52:00.563Z","to":["guest1-mwu7wrpw@demo-ws.example"],"subject":"You've been invited to a Capavate workspace","links":["https://capavate.com/auth/redeem?token=<token>","https://capavate.com/auth/redeem?token=<token>"],"tokenSha256":"bc8701459254b8274f937fcf07a551b96ca47a82f0e0682 |
| settings: saved, email not sent, retry sentence, form and tick kept | pass | {"t": ["Invitation saved, email not sent The invitation is saved, but the email could not be sent. To retry, invite the same address again."], "value": "guest2-mwu7wrpw@demo-ws.example", "ticked": true} |
| settings: capitals or outer spaces keep the tick | pass |  |
| settings: a different address clears the tick and disables Invite | pass | {"ticked": false, "disabled": true} |
| settings: one-press retry sends, one letter, one row | pass | {"t": ["Invitation sent"], "newLetters": 1, "rows": 1} |
| company management: markup in the name arrives as text, exactly one link | pass | {"t": ["Invitation sent Invited guest3-mwu7wrpw@demo-ws.example."], "anchors": 1, "sample": "<p>Pat&lt;/p&gt;&lt;a href=&quot;https://example.org/x&quot;&gt;click here&lt;/a&gt;, you have been invited to join a Capavate company workspace as <strong>member</strong>.</p><p><a href=\"https://capavate.com/auth/redeem?token=<token>\" ... |
| company management: not sent keeps address, name and tick | pass | {"t": ["Invitation saved, email not sent The invitation is saved, but the email could not be sent. To retry, invite the same address again."]} |
| pending list: rows say email sent / email not sent | pass | Pending invitations guest4-mwu7wrpw@demo-ws.example email not sent guest3-mwu7wrpw@demo-ws.example email sent guest2-mwu7wrpw@demo-ws.example email sent guest1-mwu7wrpw@demo-ws.example email sent |
| company management: a different address clears the tick | pass |  |
| invitations: no page errors | pass | [] |

## M&A sharing and privacy card

4 pass, 0 fail.

| Check | Result | What was seen |
|---|---|---|
| sharing: founder change is saved and survives a reload | pass | {"before": "true", "after": "false", "saved": 1} |
| sharing: failed read explains the locked switches | pass | {"re": "Your sharing settings could not be loaded, so the switches are locked. Reload the page to try again.", "dis": true} |
| sharing: view-only change refused, switch returns, sentence shown | pass | {"before": "true", "after": "true", "err": "Couldn't save.", "det": "Your role in this workspace is view-only, so you cannot save changes. Ask the founder, a co-founder or a teammate who can edit to do this step."} |
| sharing: not a Collective member, locked with the server sentence and no reload promise | pass | {"l1": "Your sharing settings could not be loaded, so the switches are locked.", "l2": "Your account isn't an active Collective member yet. If you applied recently, an admin still needs to approve your membership.", "locked": true} |

## Addresses: payments, initiatives, the retired payment-method address

12 pass, 0 fail.

| Check | Result | What was seen |
|---|---|---|
| payments: founder without a company id is refused | pass | {"status": 403, "text": "{\"ok\":false,\"error\":\"FORBIDDEN\"}"} |
| payments: founder, own company | pass | {"items":[]} |
| payments: founder, not their company | pass | 403 |
| payments: unknown id | pass | {"status": 404, "text": "{\"error\":\"not_found\"}"} |
| initiatives: founder sees the full row | pass | [{"companyId":"co_ws_main_9276d4","initiativeType":"lead_initiative","topic":"Explore a sale to a strategic buyer in the next eighteen months","buyerShortlist":["Contoso Systems","Fabrikam Holdings"],"id":"mai_76660c0034d1cf2e","createdAt":"2026-11-24T04:48:09.274Z","threadId":"ch_ma_co_ws_main_9276 |
| payment method address: 410, nothing stored | pass | {"status": 410, "text": "{\"ok\":false,\"error\":\"payment_method_not_stored\",\"message\":\"Capavate does not store cards. Card details are entered on Airwallex's secure payment page at checkout. Nothing was saved.\"}"} |
| founder dashboard loads without page errors | pass | [] |
| payments: investor refused | pass | 403 |
| initiatives: Collective member sees four fields only | pass | {"keys": ["companyId", "createdAt", "id", "initiativeType"], "sample": "[{\"id\":\"mai_76660c0034d1cf2e\",\"companyId\":\"co_ws_main_9276d4\",\"initiativeType\":\"lead_initiative\",\"createdAt\":\"2026-11-24T04:48:09.274Z\"}]"} |
| payments: view-only member may read own company list | pass | 200 |
| payments: not signed in | pass | {"status": 401, "text": "{\"ok\":false,\"error\":\"UNAUTHORIZED\",\"message\":\"Sign in to continue.\"}"} |
| initiatives: not signed in | pass | {"status": 401, "text": "{\"ok\":false,\"error\":\"UNAUTHORIZED\",\"message\":\"Sign in to continue.\"}"} |

## Bank details by role (address level)

5 pass, 0 fail.

| Check | Result | What was seen |
|---|---|---|
| editor: bank details refused | pass | {"status": 403, "text": "{\"ok\":false,\"error\":\"founder_only_wire_instructions\",\"message\":\"Only the company's founder or a co-founder can set or change the bank details investors pay into. Ask them to do this step.\"}"} |
| companyadmin: bank details refused | pass | {"status": 403, "text": "{\"ok\":false,\"error\":\"founder_only_wire_instructions\",\"message\":\"Only the company's founder or a co-founder can set or change the bank details investors pay into. Ask them to do this step.\"}"} |
| viewer: bank details refused | pass | {"status": 403, "text": "{\"ok\":false,\"error\":\"founder_only_wire_instructions\",\"message\":\"Only the company's founder or a co-founder can set or change the bank details investors pay into. Ask them to do this step.\"}"} |
| cofounder: bank details not refused by role | pass | {"status": 200, "text": "{\"ok\":true,\"wireInstructions\":{\"roundId\":\"rnd_8c58fd4cf394\",\"bankName\":\"Demo Bank\",\"accountName\":\"Northwind Demo Ltd\",\"accountNumber\":\"000111222\",\"routingNumber\":\"021000021\",\"swift\":\"DEMOUS33\",\"reference\":\"Seed\",\"notes\":null,\"updatedAt\":\"2026-11-24T04:54:30.883Z\"}}"} |
| founder: bank details not refused by role | pass | {"status": 200, "text": "{\"ok\":true,\"wireInstructions\":{\"roundId\":\"rnd_8c58fd4cf394\",\"bankName\":\"Demo Bank\",\"accountName\":\"Northwind Demo Ltd\",\"accountNumber\":\"000111222\",\"routingNumber\":\"021000021\",\"swift\":\"DEMOUS33\",\"reference\":\"Seed\",\"notes\":null,\"updatedAt\":\"2026-11-24T04:54:30.951Z\"}}"} |

## Not walked in the browser, and where each is proved instead

- A reply that arrives after the address or company was changed (ruling 22, timing case): a person cannot hold a reply; covered by eight tests in `team_invite_delivery_dom.test.tsx`.
- A server with no mail server configured: the demo has a mail catcher; covered by check a4 of the built-server proof (`mspv/evidence/ws/bundle_proof/final_e4979523/`). The live server is in smtp mode (live read 11).
- An initiative surviving a restart, and the invitation email leaving the built server: the built-server proof (same folder).
- Bank details on the round page as a screen: the refusal and the two allowed roles were checked at the address (table above) and in `ws_team_roles_ownership.test.ts`.
- Adding a company through the switcher: the menu was opened and shows the six companies and "Add company" (`company_switcher_open.png`); creation itself is covered by `ws_company_create_only.test.ts` (24 tests).

## Seen during the walkthrough and recorded, not changed

- R-MA-5: a founder who is not a Collective member cannot read or change the sharing choices (see `sharing_non_member_locked.png`). This found the wording problem fixed by ruling 24.
- R-BILL-6, first-read case: when the first read of the subscription fails, the Current plan card says "No active subscription." while the window says it could not read the subscription (`billing_failed_read_window.png`).
- R-NAV-1: the sidebar highlights both "Company Profile" and "Company Management" on the Company Management page (`invite_company_management_pending_list.png`).
- R-ROLE-2: the team members list shows only the signed-in person.
- Demo only: the membership notice at the top of founder pages reads "This guidance is not available right now." because the demo database holds that guidance text as a draft, not approved; it was hidden for the screenshots with its own "Hide until tomorrow" control.

## Screenshots

- `billing_comped_page.png`
- `billing_comped_window.png`
- `billing_ended_page.png`
- `billing_ended_window.png`
- `billing_ending_page.png`
- `billing_ending_window.png`
- `billing_failed_read_window.png`
- `billing_main_card_phone.png`
- `billing_main_page.png`
- `billing_main_window.png`
- `billing_main_window_phone.png`
- `billing_noplan_page.png`
- `billing_noplan_window.png`
- `billing_pending_after_continue.png`
- `billing_pending_card_phone.png`
- `billing_pending_page.png`
- `billing_pending_window.png`
- `billing_pending_window_phone.png`
- `company_switcher_open.png`
- `founder_dashboard.png`
- `invite_company_management_pending_list.png`
- `invite_settings_not_sent.png`
- `invite_settings_retry_sent.png`
- `invite_settings_sent.png`
- `invite_settings_tick_cleared.png`
- `roles_editor_company_save.png`
- `roles_editor_invite_refused.png`
- `roles_viewer_company_save.png`
- `roles_viewer_invite_refused.png`
- `roles_viewer_read_founder_cap-table.png`
- `roles_viewer_read_founder_dashboard.png`
- `roles_viewer_read_founder_dataroom.png`
- `roles_viewer_read_founder_rounds.png`
- `settings_billing_tab.png`
- `settings_plan_tab.png`
- `settings_plan_tab_phone.png`
- `sharing_failed_read.png`
- `sharing_founder_saved.png`
- `sharing_non_member_locked.png`
- `sharing_viewer_refused.png`
