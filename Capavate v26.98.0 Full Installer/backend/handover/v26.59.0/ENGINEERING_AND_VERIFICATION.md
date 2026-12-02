# Capavate v26.59.0 engineering and verification

This document records the narrowly scoped company-referral implementation over
the complete v26.58.0 baseline. Production installation and acceptance are
Avinay's subsequent actions, not outcomes of private verification.

## Delivered scope

- **R1, admission:** Admin-managed shareable codes, percentage/fixed company
  discounts, fixed partner fees with explicit currencies, annual-plan scope,
  and a permanent accepted-company allowance per code. Existing signup,
  company creation, approved-email claims and partner-created clients are
  extended rather than replaced.
- **R2, commercial accounting:** Server-derived quotes, durable checkout
  provenance, stable provider attempts, positive-net/no-stacking controls and
  verified referral earnings in the existing partner billing system.
- **R3, business development:** Founder contact preview/consent, partner request
  queue and responses, explicit founder confirmation, existing Mode A/B
  engagement reuse, referral badge lifecycle and optional default-off notices.

Existing identity, company, membership, attribution, delegated authority,
subscription, gateway, invoice, billing and email systems remain canonical.
No replacement CRM, payment provider, commission hierarchy or investment-stage
mapping is introduced.

## Assumptions and delegated decisions

- **Code allowance:** “Number of referrals” means successfully accepted company
  registrations, not clicks, account signups, payments or fees. It is lifetime
  across offer versions. Archive, refund, revoke and partner switch do not
  return a successfully consumed slot.
- **Source partners:** A Consortium Partner may distribute its code through
  its own relationships. Only the code's named Consortium Partner earns the
  program fee; there is no second-level affiliate compensation.
- **Benefit duration:** One calendar year from company acceptance, one eligible
  annual company-plan discount, no stacking and no zero/negative net checkout.
  A submitted code is not silently dropped when invalid or exhausted.
- **Offer edits:** Existing companies retain immutable accepted terms.
  Retiring a code stops new admissions, not accepted benefits. Reducing its
  allowance below occupied slots is refused.
- **Uncertain registration:** An uncertain compensation retains its reservation
  for review. Time alone cannot release it. Verified failed operations are
  terminal; changed payloads cannot replay the same operation key.
- **Privacy:** Referral-only admission creates no general client authority.
  Partner history masks company identity until authorized consent or existing
  client permission. Admin's registration view remains Admin-only.
- **Engagement:** Acknowledgement and partner acceptance alone grant nothing.
  Founder confirmation binds the exact accepted offer version. Mode A uses the
  existing engagement-letter artifact and `{scopes:[...]}` authority format;
  insufficient proof stays review-required, without a Mode B fallback.
- **Independent clocks:** The one-year badge deadline and an existing request's
  own expiry are separate. Admin supplies timing values; none is invented.
  A partner decline preserves the underlying commercial benefit.
- **Duplicate requests:** A live same-purpose request returns typed 409
  REFERRAL_REQUEST_ALREADY_OPEN. An elapsed request is expired atomically and
  can be replaced while referral eligibility remains valid, without another slot.
- **Supersession:** An explicit eligible engagement can take display precedence.
  Display does not bypass conversion guards. Ending the relationship does not
  revive the referral-only badge.
- **Notices:** Opt-in is off by default, saved durably by an authorized managing
  partner, and rechecked against current recipients. Only eligible request
  notices are dispatched; unrelated outbox entries are not flushed.
  Queue/provider states do not claim mailbox delivery.
- **Earnings:** Real qualifying payment evidence is required; free, simulated
  and test-only states earn no real referral fee. Manual provider verification
  remains necessary where automatic amount-unit proof is unavailable.
- **Payout:** Admin records a real transfer with exact amount, currency and
  reference after approval. The system does not transfer funds. Refund and
  chargeback evidence is not automatically imported from the provider.

## Actual delta and exclusions

Additive program migrations 0237–0239 carry code/enrollment, checkout/earning
and request/conversion state, with identical root/server mirrors. All program
reads derive from SQLite; usage is not a RAM counter. Company binding shares
the existing transaction and caches are published only after commit.

The new UI is wired into existing Admin partner details, partner workspace,
signup/new-company, checkout, founder dashboard and round-detail surfaces.
No unrelated widget is intentionally removed. Exact archive differences and
retained baseline-file coverage are recorded in PACKAGE_DELTA.json.

The four held I1 source changes and the R167 historical currency declaration
implementation remain byte-identical to baseline. No historical currency,
fee or enrollment is fabricated. Protected gateway/subscription/connection/
migration/authority engines remain call-only as specified in BUILD_CONTRACT.

## Executed private checks

Final closed groups in `results/`, each counted once:

| Group | Receipt | Result |
|---|---|---|
| R1 store/HTTP/claim/recovery | r1-final-main1.json | 35/35 |
| R2 payment/checkout/earning | r2-final-main1.json | 36/36 |
| R3 request/conversion/notice/HTTP | r3-final-main1.json | 37/37 |
| R1 UI | client-final-main1.json | 7/7 |
| R2 UI | r2-client-final-main1.json | 6/6 |
| R3 UI | r3-client-final-main1.json | 7/7 |
| Selected existing preservation | preservation-final-main1.json | 73/75 |

The exact baseline also produces 73/75: the same two LegalConsentCheckbox
source-style assertions fail. They were not removed, weakened or repaired to
manufacture a clean run. This is selected regression coverage, not proof that
every historical platform test passes.

The bounded final changed/new-file type check reports 53 diagnostics, the same
file/code/message multiplicities as its baseline comparison. New R3 modules
have none. This is not a clean whole-project TypeScript claim.

The final independent preservation review records 48/48 protected identities
and the extra frozen identity passing. Final Fable execution of R3 also passes
37/37. Repeated runs are corroboration, not additional unique tests.

## Review independence

R1 and R2 closure documents retain preflight reviews, independent executions,
failed attempts and authorship. R3's core author reviewed preservation and
disclosed authorship; that is not an independent review of his own code.
Fable reviewed R3 product code and executed the HTTP group, but disclosed
authoring its HTTP test and one R2 test assertion. Gemini performed UI review
and component execution separately. Read their individual verdicts rather than
treating “triple tested” as three identical whole-platform certifications.

## Remaining release and host gates

Compilation exit status, browser evidence and extracted-archive installation
rehearsal must be recorded in FINAL_RELEASE_RECEIPT.md before install-ready
delivery. A printed compilation-success line without clean process completion
does not pass that gate. Failed runs remain in the evidence.

The final isolated compilation completed with exit 0 using the unchanged
build recipe through `node node_modules/tsx/dist/cli.mjs script/build.ts`,
with `CI=1 VITEST=true` and the established sealed test environment.
Both flags together were verified; their individual contribution to clean
teardown was not isolated. Earlier timeout runs are not counted as passes.

The rehearsal dependencies use preserved pinned bytes in a local hardlinked
node_modules directory. The runtime verifier checks the resolved launcher
and bytes successfully, but this is not a new npm-ci installation test.
Avinay must still run npm ci from the unchanged lockfile on the host.

The inherited compiled startup ran the historical R167 declaration routine
against zero commit rows in the empty private database. The routine is
unchanged, not disabled. No production declaration is authorized by this
release; preserve runtime mode and stop if host rehearsal would make an
unapproved historical declaration.

Local browser/test data is synthetic and isolated. Provider network boundaries
are mocked only in designated payment tests; real signed sessions and SQLite
are used in the route tests. No production database write, real email, charge,
refund or payout is claimed.

Historical migration/type debt, source-mode self-heal warnings, bridge work,
I1/R167 and live data-dependent verification are not silently closed. Use the
installation guide's backup, rehearsal, migration and post-install controls.

## Historical evidence preservation

With owner approval, seven large older test transcripts were compressed beside
their original paths and byte-compared before removing uncompressed copies.
Engineering notes, decisions, scripts, source snapshots and manifests remained
in place. The preservation index and original-content hashes are separate
from release evidence; compression is not a claim of automatic durable storage.
