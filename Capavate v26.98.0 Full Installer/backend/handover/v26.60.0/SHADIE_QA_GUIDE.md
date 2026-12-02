# Shadie: Wish List acceptance guide

Use the installed candidate in staging first, then perform only the
owner-authorized production checks. The developer's private tests do not
replace your host results. Use designated accounts and record the release
hash, browser, role, route, result and screenshot for every failure.

## Installation and ON/OFF state

- **Version:** Ask Avinay for the verified archive hash, migration result,
  process stability and matching frontend evidence. A footer version alone
  is not enough.
- **Fresh feature:** Confirm submissions start ON, as requested by the owner.
  In staging, verify that
  reinstalling preserves an already saved setting rather than resetting it;
  do not reinstall production merely to perform this test.
- **Navigation:** Check founder, investor, Admin, Collective and partner
  workspaces on desktop and mobile. Each active left rail has one red Wish
  List button above Legal & Privacy. Existing links/account controls remain.
- **Nested partner pages:** Confirm no second launcher appears in the partner
  page header. The Collective partner directory uses Capavate wording, not
  partner-workspace wording.
- **Public login:** There is no Wish List launcher.
- **OFF dialog:** In staging, deliberately disable through Admin, then click
  the button. It states “Wish List is not yet enabled for
  submissions.” There is no text form and no new-wish submission.

## Controlled activation and ordinary wishes

The first installation is already enabled. Only an authorized global platform
Admin can change the setting through Admin → Wish List inbox with a reason.
A partner managing-partner
account must not be able to read or review the global inbox.

- **Capavate form:** Confirm the exact heading “What should Capavate do better?”
  and placeholder “I wish Capavate could…”.
- **Partner form:** Confirm “What would help your team most?” and
  “I wish our partner workspace could…”.
- **Text only:** Enter a clearly marked test wish, leave both optional fields
  blank, send once and wait for persistent confirmation. Admin detail shows
  Not specified for the optional values.
- **Choices:** Select/deselect the same topic and importance. Select an extended
  topic, collapse More topics and confirm the selected label stays visible.
  “Something else” must not open an extra required field.
- **Validation:** Blank/whitespace input cannot send. Over-limit text stays
  editable and is not silently truncated. Try accented text, line breaks and
  emoji; keep the actual test wish harmless.
- **Context:** Verify the author, surface and company/partner attribution in
  Admin. Investor and Collective feedback must not invent a company. A
  legitimate onboarding founder may have account scope.

## Drafts, focus and mobile

- **Same workspace:** Type without sending, close and reopen. The draft remains.
- **Company switch:** Close the dialog, use the existing company switcher and
  reopen after the server confirms the new company. The old draft is cleared;
  the next wish belongs to the new company. Other page state is not remounted
  by the Wish List provider.
- **Error recovery:** A failed workspace lookup blocks a new send and offers
  Retry workspace. A loading lookup is not treated as a verified company.
- **Keyboard:** Textarea receives focus when ready; Tab/Shift+Tab remain inside
  the dialog; Escape closes it and returns focus.
- **Mobile:** Open the navigation, then Wish List. The navigation closes before
  the dialog opens. After closing, focus returns to the menu trigger. Expanded
  topics scroll inside the dialog and the send button is reachable.
- **Small/zoomed view:** No horizontal page overflow or inaccessible action.
  The private evidence includes 375px layouts and a 200%-equivalent CSS
  viewport; perform native browser zoom checks on your supported devices.

## Inbox and review

- **Real entry:** Reload the Admin inbox to retrieve newly received wishes.
  The submitted text is plain text, not executable HTML.
- **Filters:** Check profile, surface, topic (including Not specified),
  importance, UTC date range and review status. Counts must agree with rows.
- **Pagination:** Next/Previous must not duplicate or lose rows. Use staging
  data rather than flooding production to create a large list.
- **Review:** Open detail, mark reviewed, then mark as new. Reload and confirm
  the state persisted. Text, author and submitted topic are not editable.
- **Concurrent review:** In staging, open one wish in two Admin tabs. The
  second stale change should show a conflict and refresh, not silently
  overwrite the first.
- **Disable:** Turn submissions OFF with a reason. Existing wishes and review
  remain available; ordinary users see the disabled explanation.

## Developer-only staging checks

The attached evidence already covers malformed/oversize requests, role
revocation, cross-tab signed-session changes, SQL rollback, privacy erasure,
lost-response replay and restart durability. Do not reproduce these by
editing production code, inserting database faults or anonymizing real users.
If you need a repeat, use an isolated staging copy with explicit authority.

Record installation and live acceptance separately. Any failed privacy,
authorization, wrong-context, duplicate-write or missing-navigation check is
a stop condition, not a cosmetic issue.
