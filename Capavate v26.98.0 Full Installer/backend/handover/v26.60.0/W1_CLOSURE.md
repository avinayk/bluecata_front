# Wish List W1 closure

W1 is privately verified, not installed or live accepted. Candidate source is
based on the v26.59.0 full installer, initial commit 46ebb62. W2 remains required
before any installer can be delivered.

## Executed evidence

- Independent Fable, Sol and Gemini runs each passed 47/47:
  `w1-fable-final2`, `w1-sol-final1`, `w1-gemini-final1`.
- Preservation group passed 115/115: `w1-preservation-final1`.
- Legacy GDPR group remains 8/11, with the same three export failures as its
  before-change fixture: `w1-legacy-final1` versus `baseline-legacy-gdpr1`.
  The legacy inline bootstrap omits a column supplied by migration 0222.
  The new HTTP tests run the actual migrations and prove the privacy hooks.
- Selected product-file TypeScript diagnostics are unchanged: 12 in both
  baseline and candidate, compared by file/code/message, ignoring line shifts.
  This is not a claim that the historical whole platform is type-clean.
- Sacred check passed 48/48 plus its separately enforced identity, using
  `SPEC_ROOT=$PWD/spec`, preserving existing recorded exceptions. A preceding
  invocation used the wrong default sibling spec path and failed on six
  missing governance paths, not changed source bytes.
- Unchanged client/server build exited 0 in `w1-gc-sol1`. The successful
  diagnostic used a 1250 MB heap ceiling and an external unreferenced GC
  preload. No product/build-script/dependency modification or forced
  successful exit was used. The workload OOM-kill count did not increase.
  Earlier interrupted/137/timed-out attempts are retained, not counted.

## Review corrections retained

Applied author patches FIX1 through FIX6 and Main integration corrections:
fresh persisted/deleted identity checks; fresh durable Admin role checks;
demo refusal; correct immutable taxonomy revision handling; honest Collective
membership read failures; normalized optional public locators; required
transaction for erasure; explicit absent-schema privacy exclusion; neutral
email-fallback display names for author and reviewer.

The tests include real SQL-trigger faults proving rollback of wish, audit and
quota writes. Separate-process write races warm each platform connection
sequentially, then release writes concurrently. They do not certify concurrent
cold platform bootstrap; the unchanged bootstrap once reported SQLITE_BUSY.

## Boundaries

No production changes, real wishes, activation, invitations or privacy actions.
Wishlist remains seeded OFF. No I1/R167 or protected-engine work was revived.
All prior functions are retained. W2 requires its own independent reviews,
tests, build, compiled-browser proof and final sealed installation rehearsal.
