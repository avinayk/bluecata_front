# Put-back path rehearsal, 28 November 2026

## Short answer

The path works with the existing buttons, in a real browser, on the built bundle. Every press did what the findings note said it would. The seat count fell by one for each company, and only once both the partner link and the stored portfolio profile were gone. N, the real-looking company, was not touched.

What was run: the production bundle of the release (6d28ae8b dist, release commit cce7e3ce, ledger 324, version 26.96.0) on a fresh rehearsal database, started through the slot. The browser was a headless Chromium at 1280 by 900. No request left the machine (outside requests refused: 0). Nothing was installed and no product file was changed.

## The seed and how it differs from the live six

Built through the product's own routes: one partner ("Walkthrough Partner") with a managing-partner seat and a signed agreement, one administrator, and five companies, all linked to the partner with administrator link status "linked".

| Name | Profile | Pipeline card | Test-data mark |
| --- | --- | --- | --- |
| X: SD-TEST Wave X Co | stored | removed | marked |
| X2: SD-TEST Wave X2 Co (extra, for step 5) | stored | removed | marked |
| Y: SD-TEST-PortCo Alpha | none | removed | marked |
| Z: ACME Portfolio Co - TRENDWELL | none | removed | not marked |
| N: Northwind Analytics Inc | stored | kept | not marked |

Differences from the live data, in plain words:

1. The companies were made with the partner's Add Portfolio Company route. That route also makes an attribution, a founder invitation (with an email attempt) and a pipeline card. I removed the cards through the partner pipeline route. Live companies may have been created some other way.
2. That route always stores a portfolio row for the company. Y and Z are meant to have no profile, so the seed removes that row through the partner's own "remove portfolio" route before marking. In my first run I did not do this, and unlinking Y and Z did not lower the seat count at all (5, 5, 5). This matters on live: if the live Y or Z still carry a stored row, "Unlink partner" will not lower the count until that profile is removed too. Check the count after the first live unlink.
3. X2 and N are additions. N is the untouched control.
4. The seat count starts at 5 here (five companies counted), not the live number.
5. The rehearsal server runs the production bundle, which trusts browser writes only from the live site name. The rehearsal browser is on localhost, so the harness sends its writes with the Origin header set to https://capavate.com. The request still goes only to the local server. On live the owner's browser sends that header by itself. Without this the first run showed "This request's Origin is not in the allowlist" on every press. This is a rehearsal artefact, not a live problem.

## Where each control is

All labels are as the built screens print them.

Administrator Dashboard (`/admin/dashboard`):

- The card "Test-data exclusion" sits low on the page. Here its top is 2570 px from the top of the page, and the card is about 800 px tall (739 px when only two records are excluded). On live it is about 13,000 px tall because it lists many records.
- Inside the card, in order from the top: an explanation line, the "Show" drop-down (default "All record types"; options Companies, Rounds, SPVs, Subscriptions, Consortium applications, Collective applications), a grid of counts, the orange box "Needs your confirmation before anything is excluded", the list "Proposed as test data — unambiguous by name" with one "Exclude this record" button per row, then "Currently excluded records" with one "Put this record back" button per row (the button sits under the row text), then "Reported revenue — before and after exclusion".
- Each row prints the name, the table ("companies") and the record id. An excluded row also prints "Excluded <date and time> by <actor id> · <reason>".
- The result of each press prints in one line above the lists: for example "companies co_… — the database now reports excluded = false".
- How to reach one record on a card this long: setting "Show" to "Companies" removes the other six record types from both lists, which is the main help on live. A browser find on the company name lands on the row in "Proposed as test data" first and then on the row in "Currently excluded records", because a company that is already excluded still appears in both lists (see the trips below). I did not time a browser find on a 13,000 px card; the rehearsal card is too short to show the difference. In the rehearsal the excluded row sat between 2940 and 3219 px from the top of a page 3385 to 3445 px tall.
- Pictures: `10_Y_excluded_row.png`, `17_Y_proposal_row.png` and the other `_excluded_row` and `_proposal_row` pictures show the row in view.

Administrator company page (`/admin/companies/<id>`):

- The "Linked partner" card is near the bottom. Here the button "Unlink partner" sits 1848 px from the top of a page 2164 px tall: below the profile cards, below "Raise by channel" and "Founder onboarding", above "Historical round terms". The card reads "Linked partner: Walkthrough Partner" with the button under it. After the unlink it reads "No partner is linked to this company."
- A marked company prints "Company not found." and no card.
- Pictures: `06_unlink_Z_button_in_view.png` and the `_button_in_view` pictures.

Partner Portfolio page (`/collective/partner/portfolio`):

- A table with the columns Company, Internal ID, Last updated, Profile and Registration. Each row has an "Edit profile" button.
- "Edit profile" opens the window "Private portfolio profile — <name>". Its buttons at the foot are "Remove from portfolio", "Close" and "Save profile". "Remove from portfolio" only shows for the managing partner on a company with a stored profile.
- "Remove from portfolio" opens "Remove this portfolio profile?" with the buttons "Keep it" and "Remove from portfolio".

## Results, step by step

Seat count is GET /api/partner/me/collective-seat, activeCompanyCount, read after each press.

| Step | What was pressed | Seat count |
| --- | --- | --- |
| 1 | Nothing yet | 5 |
| 2 | Z: "Unlink partner" then confirm | 4 |
| 3 | Y: "Put this record back" | 4 |
| 3 | Y: "Unlink partner" | 3 |
| 3 | Y: "Exclude this record" | 3 |
| 4 | X: "Put this record back" | 3 |
| 4 | X: "Remove from portfolio" (link still stands) | 3 |
| 4 | X: "Unlink partner" | 2 |
| 4 | X: "Exclude this record" | 2 |
| 5 | X2: "Put this record back" | 2 |
| 5 | X2: "Unlink partner" (profile still live) | 2 |
| 5 | X2: "Remove from portfolio" | 1 |
| 5 | X2: "Exclude this record" | 1 |
| 6 | End, N alone | 1 |

Both orders work. With the profile removed first (X) the count stays put at the profile removal and drops at the unlink. With the unlink first (X2) it stays put at the unlink and drops at the profile removal. The mark never moves the count.

Step 1, before:

- Administrator page for X and Y: "Company not found." and no "Unlink partner" button. Z opens with the card and the button.
- Partner Portfolio page: lists Z and N, not X.
- Administrator company list: 2 companies (Z and N). Test-data counts for companies: excluded 3 of 5, kept 2.

Step 2, Z, window and message, word for word:

- The window opens as "Unlink this partner from the company?" with "Linked partner: Walkthrough Partner", then the headings What this does, What stays on record, Can it be undone, a long paragraph on the Collective seat, and a part on investor checks and conflict rules. The full text is in `steps.txt`.
- The window closes by itself on confirm. The done message is a toast of about 5 seconds at the bottom right (picture `08_unlink_Z_done_message.png`): "Partner unlinked. The partner was unlinked from this company. Founder's investor list: no entry tied to this partner's record is on it now. An entry added by email only is not checked. Sourcing record: none is active now for this partner and this company."
- Those last two sentences are the two result lines. The same text came back for Z, Y, X and X2.
- After a refresh the card reads "No partner is linked to this company." and the button is gone. Count 4, one fewer, as expected.

Step 3, Y:

- "Put this record back": result line "companies co_… — the database now reports excluded = false". The company page now opens and has the button. The administrator company list shows 3 companies and the counts card reads excluded 2 of 5, kept 3.
- "Unlink partner": same done message as above. Count 3.
- Under "Proposed as test data — unambiguous by name" Y is listed. "Exclude this record": result line "… excluded = true". The new excluded row reads: "Excluded 2026-11-28T14:58:15.756Z by u_admin_e8c9c2f940fe93c1 · matched an unambiguous test-data rule". The date is the time of the press and the actor is the administrator's user id. The first reason ("rehearsal: marked like the live record" in my seed) is replaced by the new reason. The company page reads "Company not found." again, the list is back to 2 and the counts to 3 of 5. The count was unchanged by the mark.

Step 4, X:

- "Put this record back": X appears on the partner Portfolio page with "Edit profile". The count did not change. "Edit profile" then "Remove from portfolio" then "Remove from portfolio" in the confirmation: toast "Profile removed. The portfolio profile was removed." Count stayed 3 while the link stood.
- Administrator page then "Unlink partner": count 2. "Exclude this record": back on the excluded list with the same reason text as for Y, page reads "Company not found.", count stayed 2.

Step 5, X2, other order: the counts are in the table above. The unlink with the profile live gave the same message as before. After the profile was removed X2 left the Portfolio page for good.

Step 6, after everything:

- N: profile unchanged (same updated time), link "linked", pipeline card still there. Count 1, which is N.
- The partner Portfolio page lists N only. The administrator company list has 2 companies (Z and N). The Test-data exclusion card is back to 3 excluded, 3 proposals.

## Writes the server logged

| Press | Audit rows | Bridge events | Emails |
| --- | --- | --- | --- |
| "Put this record back" / "Exclude this record" | one: wave230.test_data_exclusion.set | none | none |
| "Unlink partner" | two: company.consortium_partner_unlinked and partner.attribution.revoked | two: partner.company_unlinked and partner.attribution_revoked | none |
| "Remove from portfolio" | none | none | none |

- One extra audit row, email.send for a "Welcome to Capavate" founder email, appears during the Z step. It was written about 15 seconds before the press, by the background sender for the founder invitation made at seeding. It failed against the local mail capture (smtp_send_failed, Timeout). It is not caused by the press. The mail capture folder gained no message during any press (2 messages at seeding, 2 at the end).
- Nothing else changed in the database except rate-limit counters.
- Every press that unlinks also raises the partner-attribution revision counter by one.

## Anything unexpected, and what would trip the owner

1. The proposals list keeps showing a company that is already excluded. X, X2 and Y sit under "Proposed as test data — unambiguous by name" with "Exclude this record" from the start, while they also sit under "Currently excluded records". On live, the three marked companies will look the same. After "Put this record back" the row under the proposals is the one that re-marks it.
2. The unlink and removal confirmations close on their own, and the result is a toast of about 5 seconds. Someone who looks away misses it. The page card change ("No partner is linked to this company.") and the seat count are the lasting proof.
3. After X's profile was removed with the link still standing, X stayed on the Portfolio page with "Edit profile". Opening it and pressing "Save profile" would store a new profile and count again. Do not press "Save profile".
4. The count does not move on the first press if the profile is still there (X2) or if the link is still there (X). Press both before judging.
5. Y and Z only: see difference 2 above. If the count does not drop on the unlink, a stored profile row is still there.
6. The company page shows a red line in "Raise by channel": "Could not load the channel breakdown: Channel money information is temporarily unavailable." The server logged channel_book_unavailable each time. This is likely a feature of the rehearsal database, and I cannot say whether live shows it. It has nothing to do with the unlink.
7. While a marked company is put back, it shows in the administrator company list (3 companies instead of 2) and the counts card moves from "excluded 3 of 5" to "excluded 2 of 5". Nothing else appeared where it should not. When the company was excluded again the list and counts went back.
8. Server log: 5 error lines (all channel_book_unavailable), no uncaught errors. The browser saw failed answers only for the two things below: GET /api/admin/founder-channels/<id> answered 503 on company pages (the red line in item 6), and the partner page asked for GET /api/partner/me/portfolio/<id> of X2 once its profile was removed and got 404, most likely the page finding no stored profile.

## Files

- `steps.txt`: the full driver log, every message word for word, every counter and row change.
- `steps.json`: the same results in machine form.
- `seed.txt`: the seed log.
- `pictures/`: 50 screenshots at 1280 wide, numbered in order. Examples: `06_unlink_Z_button_in_view.png`, `08_unlink_Z_done_message.png`, `11_Y_put_back_result.png`, `25_remove_profile_X_window.png`.
- Tools: `mspv/tools/wv/wv_putback.sh`, `wv_putback_seed.mts`, `wv_putback_run.mjs`.
