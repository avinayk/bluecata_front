# Narro Ventures partnership: API hub feasibility report

Prepared 10 November 2026 against the Capavate source at release v26.86.0 (branch `managed-spv`, commit `4e08b3c2`). Every statement about the platform below was checked in that code; nothing here has been built or changed. This is an analysis for a decision, not a build plan.

## 1. Short answer

Yes, all three things you asked for are possible, and most of the hard parts already exist in the platform. What does not exist is (a) a way for a machine, rather than a signed-in person, to call Capavate on a partner's behalf, (b) a durable record that a company's membership is paid for by a partner for a fixed term, and (c) a plan-level distinction between "full product" and "network only" access. Those three are the build. Everything else (creating a company with a founder invitation, attributing it to a partner, partner billing, discounts, membership standing and expiry, signed event delivery) is already there and should be reused rather than rebuilt.

On the "universal versus custom" question: the right design is a universal Partner Integration API with a per-partner configuration layer. Narro's specifics (four tiers, which two carry Capavate, the 12-month sponsored term, their wholesale price) belong in database rows that an admin edits, not in code. Any later partner gets the same API and new rows.

## 2. What the platform already has

| Capability | State today | Where it lives |
|---|---|---|
| A partner creates a company and invites its founder | Built. `POST /api/partner/me/portfolio-companies` takes company name, founder e-mail and name, legal name, sector, stage and HQ, creates the company, sends the founder invitation, records attribution to the partner and can link a pipeline card. It is idempotent on recovery and audited. | `server/partnerPortfolioCompanyRoutes.ts` |
| Partner to company relationship spine | Built. One durable relationship row per partner and company, with surface presence tracking. | `partner_company_relationship` (migration 0136) |
| Founder must accept before anything is written on their behalf | Built. Invitation authority is proved from creation provenance; a founder login is never created silently. | `server/lib/founderInviteAuthority.ts` |
| Company membership standing | Built. Every company is exactly one of active annual, cancels at period end, comped, or unsubscribed, resolved from one canonical reader. | `server/lib/capavateCompanyStanding.ts` |
| Complimentary (comped) membership with an expiry date | Built. Admin grants per company with `expires_at`, reason, grantor, revocation. A live grant gives full product access. | `comped_membership_grant` (migration 0206), `server/lib/compedMembershipStore.ts` |
| Paywall on round registration | Built. Building the Formation round is free; saving or registering it requires standing with access. Fails closed (503 on a read error, never open). Admin bypass requires a reason and is audited. | `server/lib/companyEntitlement.ts` |
| Partner referral codes with discounts | Built. Percent or fixed discount on the founder's annual checkout, snapshot of terms, eligible tiers, registration windows, per-partner earnings. Refuses a non-positive net price, so a referral code cannot make a plan free. | migration 0237, `server/lib/companyReferralPricing.ts` |
| Discount codes on pricing models | Built. Admin-managed, redemption ledger. | `pricingModelStore`, migration 0244 |
| Pricing model feature list | Partly built. Each founder pricing model carries a `features` list with `included` and `requiresMembership` flags, but no route enforces them; they drive the membership notice only. | `server/pricingModelStore.ts`, `server/lib/membership/membershipNotice.ts` |
| Membership ending notices | Built. Banner and e-mail reminders at configured days before the period or grant end. | `server/lib/membership/membershipNotice.ts` |
| Automatic renewal charges | Not built, by design. The founder billing copy states "The membership ends on the period end and does not renew automatically." Payment is a hosted Airwallex checkout the founder completes; Capavate holds no card on file. | `server/lib/founderBillingExtensions.ts`, `server/subscriptionStore.ts` |
| Partner billing ledger | Built. Fee kinds (subscription, SPV deployment, management per LP, closing bonus, annual vehicle fee), fee schedules by tier and partner, invoices. | `server/lib/partnerBillingStore.ts`, migration 0273 onward |
| Signed machine-to-machine event delivery | Built for one counterpart only. The Capavate to Collective bridge sends HMAC-SHA256 signed envelopes with an idempotency key, retries with backoff and a dead-letter queue. | `server/bridgeStore.ts`, `server/bridgeWorker.ts` |
| Partner API keys, scopes, request signing, per-key rate limits | Not built. Every partner route requires a browser session (`requirePartnerAuth`) and, for writes, a signed partner agreement (`requireSignedAgreement`). There is no API-key or OAuth client-credentials path. | `server/lib/requirePartnerAuth.ts`, `server/lib/requireSignedAgreement.ts` |
| OpenAPI specification, sandbox tenant for partners | Not built. | |

Narro itself is a Toronto venture firm that invests its own capital in early-stage companies and opens capital, network and preparation support around them; its public site names no pricing tiers, so the Student, Standard, Pro and Pro Plus structure comes from your brief and I have treated it as given ([Narro Ventures](https://narroventures.com/)).

## 3. Question 1: embedding Capavate pricing into Narro's plans

### What "embedded" means commercially

Narro's Pro and Pro Plus founders would not buy a Capavate plan; they buy a Narro plan that includes Capavate for the first year. Narro pays Capavate a wholesale (discounted) amount per sponsored company, and the founder sees Capavate as "included with your Narro plan until <date>". This is the platform-owns-pricing pattern that payment platforms describe: the platform (Narro) bills its own customers and the provider (Capavate) bills the platform ([Stripe Connect documentation](https://docs.stripe.com/connect/build-full-embedded-integration)).

### Three ways to do it on the current platform

Option A. Sponsored membership (recommended). Add one new record: a `company_sponsorship` row stating that partner X funds company Y's membership for a term (start, end, 12 months), under a named sponsorship plan, at a recorded wholesale price and currency, with a status (pending founder acceptance, active, ended, revoked). When the founder accepts the invitation, the platform grants the existing comped membership with `expires_at` = sponsorship end and `reason` = the sponsorship id, and writes a partner billing entry of a new kind "sponsored membership" against Narro. Nothing about standing, the paywall or the notices changes: a sponsored company is simply a comped company with a known funder and a known end date. The founder's billing page shows "Included with your Narro Ventures plan until <date>" and the existing ending notices fire before that date.

Why this fits: it reuses the standing model, the comped grant, the notice system and the partner billing ledger. The only new data is the sponsorship record and its mapping, and the only new behaviour is the automatic grant on acceptance.

Option B. Referral code at a deep discount, founder pays Capavate. Narro gets a referral code; the founder checks out on Capavate at the discounted price. This exists today with no build, but it is not "embedded": the founder pays Capavate directly, and the code cannot bring the price to zero. Useful as a fallback or for Narro tiers where the founder is meant to pay.

Option C. Narro collects and remits through a payment-splitting arrangement. Not recommended: Capavate's gateway is Airwallex hosted checkout with no connected-account or split model wired, and this would put Capavate inside Narro's payment flow for no benefit over Option A.

### The 12-month renewal at regular rates

What is possible now: when the sponsorship ends, the comped grant expires, standing becomes unsubscribed, the founder sees the ending notice at the configured days before, and on the end date the paywall applies to new round registrations until the founder subscribes at the regular live price. Existing registered rounds and cap tables remain readable (the gate is on registering, not on viewing). Nothing is removed from the founder. This is "automatic" in the sense of needing no admin action.

What is not possible now: a silent charge on day 366. Capavate deliberately does not store a payment method or charge anyone automatically. A truly seamless renewal would require a new, owner-approved capability: a saved payment consent collected from the founder in advance (Airwallex supports this, but it is a new gateway integration), explicit renewal terms shown and accepted at sign-up, pre-renewal reminder with an opt-out, and a renewal job with the same fail-closed discipline as the annual vehicle fee job built in Wave 5. That is a separate functional wave with legal copy, and I would not bundle it into the Narro work. My recommendation is to launch with "membership ends, founder renews in two clicks at the regular rate", measure conversion, and decide on stored-consent renewal afterwards.

One question for you: who gets the renewal revenue after year one, Capavate alone or Capavate with a continuing Narro referral share? The referral earnings ledger can record either; it should be decided before the sponsorship plan is configured.

## 4. Question 2: Student and Standard founders without round or cap table management

### Where the platform is today

Access is binary: a company either holds membership (paid or comped) and can register rounds, or it does not. There is no "member of the network but not a product customer" state, and the pricing model's feature flags are informational. A Student or Standard founder onboarded today would land as an unsubscribed company: they could complete their profile, be visible to the partner, and build but not save a Formation round, with the subscribe prompt showing at the paywall.

### What is needed

A company access profile, held in the database and set by the sponsorship plan: `full` (today's behaviour) or `network` (no round or cap table management). Enforcement in three places, all reusing existing seams:

1. Round registration: the existing entitlement gate gains one more refusal reason, `ACCESS_PROFILE_NETWORK`, returned before the subscription check, with its own plain copy ("Round and cap table management is part of the Pro plans. Ask Narro Ventures about upgrading, or subscribe to Capavate directly.").
2. Cap table and round write routes: the same predicate at the write doors (lock price, record investment, close, conversion), which already share one authorisation helper from the v26.80.0 work.
3. Founder navigation: the Rounds and Cap Table entries render as locked items with the explanation, not hidden, so nothing silently disappears and the upgrade path is visible.

Everything else stays available to a network-profile company: profile, documents, Collective application, investor relations surfaces, partner collaboration. An upgrade (Narro moves the founder to Pro, or the founder subscribes directly) flips the profile to `full` with an audit row; nothing is lost in between because the draft Formation round is already a free, saved-locally artefact.

This is feasible and moderate in size. The one design decision is whether a direct Capavate subscription should override a `network` profile set by Narro. My recommendation is yes: a founder who pays Capavate's regular price gets the full product regardless of what their Narro tier says, and Narro is notified through the webhook so their records stay accurate.

## 5. Universal or custom: how to build the API hub

### The principle

Partner APIs are custom only at the edges. The data a partner sends (a company and its founder), the consent step (founder accepts), the commercial attachment (which plan, who pays, for how long), and the events the partner wants back (founder accepted, membership started, membership ending, round registered) are the same for Narro, for an accelerator, for a bank's startup desk or for an angel network. What differs is the mapping of the partner's own plan names to Capavate terms. Put the mapping in configuration and the API stays universal.

### Proposed shape: Partner Integration Hub

Admin side (under the Consortium Partners heading from the Wave 5 navigation):

- Integration credentials per partner organisation: API keys stored hashed, with scopes (`companies:write`, `companies:read`, `sponsorships:write`, `webhooks:manage`), rotation, revocation and last-used timestamps. Keys scoped to one client with the smallest permission set is the baseline practice for partner APIs ([CoreBase IT](https://corebaseit.com/corebaseit_posts/api-security/)).
- Sponsorship plans per partner: partner tier code (for Narro: STUDENT, STANDARD, PRO, PRO_PLUS), Capavate access profile (`network` or `full`), sponsored term in months (0 for none, 12 for Narro Pro and Pro Plus), wholesale price and currency, referral share after the term. Admin-editable, versioned, with effective dates, like the pricing models.
- Webhook endpoints per partner: URL, secret, subscribed event types, delivery log, replay.
- An integration activity page: every API call, its idempotency key, outcome and the records it touched.

Partner-facing API, versioned under `/api/v1/partner-integrations/`:

- `POST /companies`: the same body as the existing portfolio-companies route plus `partnerTierCode` and `externalRef` (Narro's own company id). Creates the company, the founder invitation, the attribution, and the sponsorship in pending state. Requires an `Idempotency-Key`; a repeat returns the original result. Idempotency keys should be scoped to the partner, the operation and the normalised body so a retry can never create a second company ([Model Gate](https://model-gate.com/en/blog/partner-api-authorization-tests-ai-api-reseller-portals-59/)).
- `GET /companies/{id}`: onboarding state (invited, accepted, declined), membership state, access profile, sponsorship dates.
- `PATCH /companies/{id}/sponsorship`: tier change (Standard to Pro upgrades the profile and starts the sponsored term), cancellation.
- `POST /companies/{id}/invitation/resend`.
- Webhooks: `founder.invitation_accepted`, `sponsorship.activated`, `membership.ending` (at the notice days), `membership.ended`, `subscription.started_direct` (founder paid Capavate), `round.registered` (if Narro wants it; owner decision on what a partner may learn about a founder's round). Delivery reuses the bridge pattern: HMAC-SHA256 over the raw body with a timestamp in the signed content, a stable event id for deduplication, retries with backoff and a dead-letter queue ([Matthew Wong](https://www.matthewswong.com/en/blog/webhooks-reliable-delivery-design/)); consumers are told to verify in constant time and to reject stale timestamps ([PartnerMatch](https://www.partnermatch.co/blog/webhook-best-practices/)).

Request authentication: API key in the Authorization header plus an HMAC signature over timestamp and body for write calls, 5-minute replay window, per-key rate limit with a 429 and Retry-After (the platform has only route-specific limiters today), and refusal when the partner's agreement is unsigned or expired, reusing the existing agreement gate.

Documentation and testing: an OpenAPI 3.1 document generated from the route schemas, a published changelog with deprecation dates, and a sandbox mode that points a partner's test key at the demo tenant (the server already supports `AIRWALLEX_MODE=test`, so a sandbox can exist without touching money). Partners should be able to complete an end-to-end test (create, accept as the founder, receive the webhook) before they get a live key.

### What is Narro-specific

Only the rows: four tier codes, two with a 12-month sponsored `full` term and two with a `network` profile, their wholesale prices, and the renewal share. If a second partner arrives with "one free year for every company we back", that is one sponsorship plan row and a key. If a partner just wants to send companies and let founders pay, that is a plan with zero sponsored months and a referral code attached. No code changes per partner.

### A lighter alternative for partners without engineering

Not every partner will integrate. The existing portfolio-companies page already does the single-company case by hand; a CSV import on that page (same validation, same invitation, same sponsorship attachment) would cover partners who cannot call an API. I would include it in the hub design so the API is not the only door.

## 6. Points to settle before any pre-flight

1. Commercial: Narro's wholesale price per sponsored company and whether Capavate invoices Narro monthly in arrears (the partner billing ledger supports this) or annually in advance.
2. Renewal: direct founder renewal at the regular rate after 12 months (available now), or stored-consent automatic renewal (new wave, legal copy, owner approval).
3. Revenue after year one: Capavate only, or a continuing referral share to Narro recorded in the earnings ledger.
4. Access profile override: a direct Capavate subscription upgrades a `network` company to `full` (my recommendation).
5. Data Narro may receive back: onboarding and membership events only (my recommendation), or also round events.
6. Founder consent and privacy: the invitation remains the consent step; Narro's terms must tell founders their name, e-mail and company details are sent to Capavate. Nothing is created until the founder accepts, which is already how the platform works.
7. Where the hub sits in the admin navigation: a "Partner integrations" page under Consortium Partners, with the sponsorship plan editor beside Vehicle (SPV) fees in Pricing & Fees, so pricing stays in one place.

## 7. Suggested wave structure (if you proceed)

- Wave 1, hub foundation: API keys, scopes, request signing, idempotency store, rate limiting, versioned route prefix, OpenAPI document, admin credentials page, activity log. No commercial behaviour yet; `POST /companies` wraps the existing portfolio-companies logic.
- Wave 2, sponsorship: sponsorship plans and records, automatic comped grant on acceptance, partner billing kind, founder billing page copy, ending notices wired to the sponsorship end, webhooks for the onboarding and membership events.
- Wave 3, access profiles: the `network` profile, the three enforcement points, locked navigation items, upgrade and override rules, Narro tier mapping rows.
- Wave 4 (optional, separate decision): stored-consent renewal.
- Throughout: the standing process, triple-tested pre-flight against code and live, three independent reviews per wave and post-build, every figure engine-backed, nothing removed, every assumption listed with its delta.

## 8. Assumptions made in this analysis

- Narro's four tiers and the placement of Capavate in Pro and Pro Plus are as you described; their site publishes no pricing.
- "Embedded" means Narro bills the founder and Capavate bills Narro; if you instead want the founder to pay Capavate at a Narro discount, Option B exists today.
- The regular rate after 12 months is whatever founder pricing model is live at that time, not a price frozen at sign-up.
- A Student or Standard founder keeps every non-round surface; only round and cap table management is withheld.
- Live platform behaviour was taken from the v26.86.0 source; the live host is at v26.79.0 and I did not touch it for this analysis.
