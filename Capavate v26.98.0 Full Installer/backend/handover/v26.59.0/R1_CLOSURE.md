# Referral R1 engineering closure

28 September 2026. Private build milestone only. Not an installer and not a production activation. R2 and R3 remain required before the full package can ship.

## Delivered in this wave

Admin code creation and versioned updates, percentage/fixed discounts, explicit currency and fixed partner fee, annual plan selection from the existing pricing catalogue, and permanent company-count capacity. Partner code sharing, privacy-masked referral history, optional signup selection, approved-email consolidation, canonical founder registration and partner-created company acceptance reuse existing platform engines.

Company, membership and referral binding share the canonical company transaction. Approved email claim consumption is atomic. Same-operation replay cannot create another company; partial partner-created registrations retain capacity and can complete only after required durable records are verified. Recovery returns no token and sends no email.

All production offers remain unconfigured. No historical companies or referrals are seeded. The held I1 changes and R167 declaration are excluded.

## Executed evidence

- `results/r1-http-create-proof.json`: 35/35, RC 0. Eight store, seventeen real signed-session HTTP, seven approved-claim, and three partner-recovery cases. Includes actual founder company creation, replay and exhausted-cap rollback.
- `results/r1-independent-sol3.json`: independent security execution, 32/32, RC 0 before the three final founder HTTP cases were added. The reviewer authored no product or tests.
- `results/r1-ui-main-final.json` and `results/r1-ui-gemini-confirm.json`: 7/7 each, RC 0. Actual currency helpers and reachable stale-response behavior; requests mocked only at the UI transport boundary.
- `results/r1-preservation3.json` versus `results/r1-preservation-baseline-exact.json`: both 73/75. The same two historical LegalConsentCheckbox source-style assertions fail. They are not referral regressions and were not weakened.
- `results/r1-types-comparison.json`: fourteen identical existing diagnostics in baseline and candidate changed-file scopes; zero new-module diagnostics. This is not a clean whole-tree typecheck.
- `results/r1-build-sealed.log` and `.rc`: unchanged `script/build.ts` via the package's tsx CLI, successful client/server build, RC 0. Existing PostCSS and large-chunk warnings retained.
- Sacred before/after: 48/48 protected identities with the same approved baseline exceptions.

## Independent review and limits

Opus reviewed the preflight and independently executed the real HTTP group; Gemini reviewed the UI and executed its final tests; a separate GPT security reviewer found and rechecked registration recovery, exact-code version isolation and member-read authorization. The core author also executed the targeted recovery test. Authorship and independent execution are distinct, not three labels on the same run.

Several failed attempts are retained: missing test dependency, incorrect async test sequence, missing reviewed-version fixtures, route initialization omission, one incomplete recovery dependency, build resource exhaustion and one build teardown timeout. These are not counted as successful evidence. The test code was corrected to use the installed dependencies and reachable controls, without removing the assertions.

The first baseline comparison used a Git-only snapshot that omitted ignored profile data. It was discarded as incomplete evidence and replaced by a fresh extraction of the exact complete v26.58.0 archive. Neither baseline files nor historical tests were patched to manufacture parity.

No new feature has been installed or tested on capavate.com. Existing production behavior was observed read-only; the final installer must carry a post-install acceptance checklist. Full browser walkthrough, R2 checkout/earnings and R3 request/engagement behavior remain downstream gates.
