# Post-release finding, 15 Nov 2026: help text shown at all times, rail label overlap

Found while taking owner screenshots of v26.88.0 in a real browser (development server on a scratch database
populated by the four-tier walkthrough). Not caught by the release gates because the hub pages were verified by
DOM tests (jsdom applies no stylesheet) and by the HTTP walkthrough driver; no browser screenshot of the hub pages
was taken before release.

1. `HelpToggle` (`client/src/components/admin/partnerIntegrations/widgets.tsx`, v26.88.0) and `GuidanceHelp`
   (`client/src/components/GuidanceHelp.tsx`, v26.86.0, so already on the live site) rendered the help text with
   `hidden={!open}` and a fixed `block` class. Tailwind's `.block` utility (utilities layer) outranks the `[hidden]`
   rule (base layer), so the computed display was `block` while `hidden` was set: every help text on the Partner
   integrations pages, and every GuidanceHelp note on partner vehicle pages, was visible at all times.
   Confirmed in the browser: 11 notes with `hidden=true` and `display: block`.
   Fix: the display class follows `open` (`block` when open, `hidden` when closed); the element stays mounted and
   the `hidden` attribute is unchanged, so the DOM tests keep their meaning. Two tests now also assert the class.
2. The pricing console rail item for the Sponsorship plans tab had the plain label "Plans a partner offers its
   companies", which wrapped to two lines in the 17rem rail and overlapped the tab label (the rail positions the
   plain label absolutely with room for one line). Fix: plain label "Plans a partner includes" (24 characters, the
   longest other label is 30).

Tests run after the change (all exit 0): see display_fix_tests_RESULTS.txt and display_fix_tests_RESULTS2.txt.
Not yet packaged: v26.88.0 as shipped still has both defects. A v26.88.1 patch release is the proposed vehicle.
