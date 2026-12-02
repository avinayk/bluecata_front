# Private compiled-application browser verification

28 September 2026. Main executed Chromium/Playwright against the actual
compiled application at loopback port 3555, with signed synthetic sessions,
a real private SQLite database, and outbound server/browser traffic blocked.
No API response mocks were used.

## Executed functional path

- **Founder, mobile and desktop:** Observed amber referral badge and exact
  contact preview. Filled purpose and message; submit remained disabled without
  consent. Checked consent and submitted through the UI. The request persisted.
- **Restart persistence:** The application was restarted during fixture setup.
  The partner subsequently saw the durable founder request.
- **Partner, desktop/mobile:** Acknowledged the request, selected Mode B and
  public_data_only scope, and sent the offer for founder confirmation.
- **Founder confirmation:** The current offer and scope were visible. Confirmation
  remained disabled until the second explicit checkbox was selected. Submission
  produced the successful client-relationship message.
- **Final display:** A subsequent mobile page load displayed “Working with Private
  QA Network”, not the referral-only badge.
- **Admin:** The real partner detail page displayed configured terms and
  Accepted 1 / Remaining 4 of 5. Its registration disclosure opened.
  The empty private paid-plan catalogue was honestly shown as unavailable;
  this was not a browser test of saving a new production offer.
- **Notice preference:** The actual settings control saved ON, a separate reload
  showed it checked, and a subsequent UI click saved OFF. The final checked
  state was false. No request email was queued.

`durable-ui-outcomes.json` independently reads the resulting private SQLite
rows: one bound referral with immutable bound_at and superseded_at, a converted
request, exact acceptance-version match, one ACTIVE Mode B engagement, zero
email rows and integrity_check=ok.

## Visual inspection

Main reviewed desktop and 390-pixel mobile screenshots of the founder consent
dialog, partner proposal controls, final founder badge, partner dashboard and
Admin offer section. New controls were readable, retained explicit privacy
copy, and produced no page-level horizontal overflow in the observed states.
The long founder dialog scrolls internally; ordinary page scrolling is
expected on Admin and partner forms.

Screenshots and JSON observations retain actual action sequences, browser
errors and viewport measurements. Main inspected the PNGs rather than treating
numeric fit results as visual proof.

## Coverage limits and failed setup attempts

This is not a browser execution of every platform feature. Mode A, decline,
cancel, duplicate/expired request, unauthorized actors, price calculation,
payment proof and earning controls have route/store/component evidence in
the closed suites. No real provider checkout, refund, payout or email delivery
was attempted. No production account or database was used.

Initial raw fixture setup omitted the existing trial-entitlement row and
current agreement-version field. That caused a subscription-screen error
boundary and an agreement redirect. The fixtures were completed using the
existing table formats; no product code or guard was weakened. The initial
observations are retained. Actual signup-to-subscription UI acceptance remains
in the host/staging checklist rather than being inferred from this fixture.

The first notice `check()` automation attempt expected an immediate checkbox
change, but this control deliberately waits for the server save. The later
reload proved the preference had persisted ON; normal click plus post-response
inspection restored OFF. That failed automation assertion is not presented
as a product defect or a successful test.

The persistent REPL failed twice to start its kernel. Bounded Node Playwright
scripts were used instead. Chromium was installed separately as a QA tool,
not as an application dependency. A delegated helper's unauthorized npm
attempt was stopped and reversed; package/lock diffs showed only the intended
version change. That helper did not complete browser QA and receives no
independent-browser-execution credit.
