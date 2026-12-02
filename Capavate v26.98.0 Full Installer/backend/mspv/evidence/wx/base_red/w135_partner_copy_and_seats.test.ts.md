# Base result: client/src/pages/partner/__tests__/w135_partner_copy_and_seats.test.ts

Run alone on the present tree (commit 84acf76d; `git diff --stat 5a2f0367 HEAD -- client server scripts shared package.json vitest.config.ts` prints nothing, so the product files are those of the base 5a2f0367). Run on 29 November 2026 by the author of wave 5 under ruling L-46.

Command: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run client/src/pages/partner/__tests__/w135_partner_copy_and_seats.test.ts --reporter=json`

Result: 26 cases, 3 failed, 23 passed. The red list of release 26.97.0 gives the same figures for this file (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt).

| # | group | case | result | first failure line | where in the test file |
|---|---|---|---|---|---|
| 1 | §0 the instrument — wave 126's stripper desyncs on an apostrophe; this one does not | the file really does contain both the apostrophe and, later, a comment | pass |  |  |
| 2 | §0 the instrument — wave 126's stripper desyncs on an apostrophe; this one does not | FAIL-BEFORE — wave 126's liveCode() leaves that comment in its output | pass |  |  |
| 3 | §0 the instrument — wave 126's stripper desyncs on an apostrophe; this one does not | this wave's AST stripper removes it, and keeps every rendered sentence | pass |  |  |
| 4 | §0 the instrument — wave 126's stripper desyncs on an apostrophe; this one does not | no comment marker survives in any partner file after stripping | pass |  |  |
| 5 | §0 the instrument — wave 126's stripper desyncs on an apostrophe; this one does not | CONTROL — the stripper is not simply blanking everything | pass |  |  |
| 6 | §0 the instrument — wave 126's stripper desyncs on an apostrophe; this one does not | CONTROL — a known positive is still flagged, and comment text is not | pass |  |  |
| 7 | §1 FINDING 1 — the brief's three "confirmed still live" strings were comments, already fixed | Duplicate historical seats hidden; cleanup required is not rendered anywhere on the partner surface | pass |  |  |
| 8 | §1 FINDING 1 — the brief's three "confirmed still live" strings were comments, already fixed | Not yet available is not rendered anywhere on the partner surface | pass |  |  |
| 9 | §1 FINDING 1 — the brief's three "confirmed still live" strings were comments, already fixed | eligibility is fail-closed is not rendered anywhere on the partner surface | pass |  |  |
| 10 | §1 FINDING 1 — the brief's three "confirmed still live" strings were comments, already fixed | and the sentences that replaced them say what is true for the reader instead | pass |  |  |
| 11 | §1 FINDING 1 — the brief's three "confirmed still live" strings were comments, already fixed | the demonstration sign-in no longer names our hosting arrangements | pass |  |  |
| 12 | §1 FINDING 1 — the brief's three "confirmed still live" strings were comments, already fixed | machine keys reaching the screen go through the shared humanizer, with a stated fallback | pass |  |  |
| 13 | §1 FINDING 1 — the brief's three "confirmed still live" strings were comments, already fixed | the esign failure is reported as a reference a client can quote, not as a stack trace | fail | AssertionError: expected '                                     …' to match /Reference: \{esignReadFailure\}/ | w135_partner_copy_and_seats.test.ts:206 |
| 14 | §2 the CLASS is closed — every human-readable partner string, classified | the surface is scanned at a scale that could actually find something | pass |  |  |
| 15 | §2 the CLASS is closed — every human-readable partner string, classified | the residue is exactly the known non-rendered set, each with a stated reason | fail | AssertionError: expected [ …(86) ] to deeply equal [ …(10) ] | w135_partner_copy_and_seats.test.ts:232 |
| 16 | §2 the CLASS is closed — every human-readable partner string, classified | the dead cents-label helpers survive only for another wave's test — nothing CALLS them | pass |  |  |
| 17 | §2 the CLASS is closed — every human-readable partner string, classified | SpvOperationsPanels' capital-accounts source line is stated in the reader's terms | pass |  |  |
| 18 | §3 why the internal-language fence does not already cover this | the fence's DEBT register names no partner SCREEN — only admin screens and one lib module | pass |  |  |
| 19 | §3 why the internal-language fence does not already cover this | a Class-A sentence is invisible to an identifier fence, by construction | pass |  |  |
| 20 | §4 FINDING 3 — the seat banner, fixed by WAVE 126 and pinned here | the displayed figure derives from the rows the reader can actually count | pass |  |  |
| 21 | §4 FINDING 3 — the seat banner, fixed by WAVE 126 and pinned here | FAIL-BEFORE, arithmetically — the two counts disagree on a collapsed roster | pass |  |  |
| 22 | §4 FINDING 3 — the seat banner, fixed by WAVE 126 and pinned here | the pending figure comes from the server resolver, not a second client derivation | pass |  |  |
| 23 | §4 FINDING 3 — the seat banner, fixed by WAVE 126 and pinned here | the no-cap sentinel is rendered as a word, never as the digits 9999 | fail | AssertionError: expected '   \n                                …' to contain 'const seatLimitLabel = seatLimit === …' | w135_partner_copy_and_seats.test.ts:388 |
| 24 | §4 FINDING 3 — the seat banner, fixed by WAVE 126 and pinned here | a signed-in ACTIVE Managing Partner with no captured name is not labelled pending | pass |  |  |
| 25 | §4 FINDING 3 — the seat banner, fixed by WAVE 126 and pinned here | the consolidation banner is gated, and says nothing about our own cleanup | pass |  |  |
| 26 | §4 FINDING 3 — the seat banner, fixed by WAVE 126 and pinned here | the sole active Managing Partner's destructive controls stay disabled | pass |  |  |
