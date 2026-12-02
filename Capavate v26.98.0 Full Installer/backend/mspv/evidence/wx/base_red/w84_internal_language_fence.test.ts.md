# Base result: client/src/lib/__tests__/w84_internal_language_fence.test.ts

Run alone on the present tree (commit 84acf76d; `git diff --stat 5a2f0367 HEAD -- client server scripts shared package.json vitest.config.ts` prints nothing, so the product files are those of the base 5a2f0367). Run on 29 November 2026 by the author of wave 5 under ruling L-46.

Command: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run client/src/lib/__tests__/w84_internal_language_fence.test.ts --reporter=json`

Result: 40 cases, 3 failed, 37 passed. The red list of release 26.97.0 gives the same figures for this file (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt).

| # | group | case | result | first failure line | where in the test file |
|---|---|---|---|---|---|
| 1 | W84-A · the banned lists are derived, not hand-maintained | A1 · reads SQL tables and columns from the schema itself | pass |  |  |
| 2 | W84-A · the banned lists are derived, not hand-maintained | A2 · reads the telemetry event catalogue and the machine tokens | pass |  |  |
| 3 | W84-A · the banned lists are derived, not hand-maintained | A3 · accepts an env-var name only because the tree really reads it | pass |  |  |
| 4 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B1 · source file paths | pass |  |  |
| 5 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B2 · SQL table names, from the schema | pass |  |  |
| 6 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B3 · SQL column names, from the schema | pass |  |  |
| 7 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B4 · qualified table.column references | pass |  |  |
| 8 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B5 · endpoint paths as prose, with and without the HTTP verb | pass |  |  |
| 9 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B6 · error constants and error class names | pass |  |  |
| 10 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B7 · a constant rendered only as a `??` fallback — the shape that hid PARTNER_TIER_UNRESOLVED | pass |  |  |
| 11 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B8 · function names with parentheses | pass |  |  |
| 12 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B9 · internal identifiers: ruling citation, spec section, sprint, wave, waiver, SACRED, ticket | pass |  |  |
| 13 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B10 · event and telemetry names | pass |  |  |
| 14 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B11 · raw entity ids rendered where a name belongs | pass |  |  |
| 15 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B12 · migration numbers and internal build vocabulary | pass |  |  |
| 16 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B13 · raw hex digests rendered as a value | pass |  |  |
| 17 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B14 · the same leak inside a copy PROP and a copy ATTRIBUTE, not only JSX text | pass |  |  |
| 18 | W84-B · POSITIVE POLE: re-adding each banned class turns the fence red | B15 · a leak reached through a template literal and a ternary still counts | pass |  |  |
| 19 | W84-C · NEGATIVE POLE: legitimate engineering stays green | C1 · CODE COMMENTS may cite routes, tables, rulings, waves and file paths | pass |  |  |
| 20 | W84-C · NEGATIVE POLE: legitimate engineering stays green | C2 · data-testid values, query keys, fetch arguments and route constants | pass |  |  |
| 21 | W84-C · NEGATIVE POLE: legitimate engineering stays green | C3 · props that carry plumbing, not copy | pass |  |  |
| 22 | W84-C · NEGATIVE POLE: legitimate engineering stays green | C4 · comparisons, case labels, object keys and index access are code, not copy | pass |  |  |
| 23 | W84-C · NEGATIVE POLE: legitimate engineering stays green | C5 · the admin Migration tool is a legitimate feature name; only the NUMBER is banned | pass |  |  |
| 24 | W84-C · NEGATIVE POLE: legitimate engineering stays green | C6 · statutory section signs are product content, not internal spec citations | pass |  |  |
| 25 | W84-C · NEGATIVE POLE: legitimate engineering stays green | C7 · mail-merge template variables are the product's own template language | pass |  |  |
| 26 | W84-C · NEGATIVE POLE: legitimate engineering stays green | C8 · the four ratified admin exceptions stay green ON ADMIN SCREENS ONLY | pass |  |  |
| 27 | W84-C · NEGATIVE POLE: legitimate engineering stays green | C9 · an INVENTED screaming-snake token is not an env var, even on an admin screen | pass |  |  |
| 28 | W84-C · NEGATIVE POLE: legitimate engineering stays green | C10 · a PLACEHOLDER may show the format of a value the user will type | pass |  |  |
| 29 | W84-E · R77: the same identifier, red when readable, green when machine-readable | E1 · RED — the identifier moved into rendered text, in every rendering position | pass |  |  |
| 30 | W84-E · R77: the same identifier, red when readable, green when machine-readable | E2 · GREEN — the identical identifier as a machine-readable value only | pass |  |  |
| 31 | W84-E · R77: the same identifier, red when readable, green when machine-readable | E3 · the two poles differ ONLY in position, not in the string | pass |  |  |
| 32 | W84-E · R77: the same identifier, red when readable, green when machine-readable | E4 · the allowance is documented in the fence, not just implemented | pass |  |  |
| 33 | W84-E · R77: the same identifier, red when readable, green when machine-readable | E1b · the ONE rendered position that stays green is `placeholder`, and it is documented | fail | AssertionError: expected [ { …(6) } ] to deeply equal [] | w84_internal_language_fence.test.ts:444 |
| 34 | W84-E · R77: the same identifier, red when readable, green when machine-readable | E5 · a comment or docstring may name the identifier as often as it likes | pass |  |  |
| 35 | W84-D · scope, exceptions and the register | D1 · TEST FILES ARE NOT SCANNED — a test may name anything | pass |  |  |
| 36 | W84-D · scope, exceptions and the register | D2 · the tree is at ZERO new leaks — every pre-existing site is named in the register | fail | AssertionError: expected [ …(105) ] to deeply equal [] | w84_internal_language_fence.test.ts:476 |
| 37 | W84-D · scope, exceptions and the register | D3 · every exception and every register entry carries a written reason | pass |  |  |
| 38 | W84-D · scope, exceptions and the register | D4 · the register is keyed by file+class+match, never by line number | pass |  |  |
| 39 | W84-D · scope, exceptions and the register | D5 · no register entry is stale — an entry that stops matching must be deleted | fail | AssertionError: expected [ …(13) ] to deeply equal [] | w84_internal_language_fence.test.ts:504 |
| 40 | W84-D · scope, exceptions and the register | D6 · the outstanding copy debt is visible, counted and non-zero | pass |  |  |
