# Capavate v26.58.0 verification addendum

The integrated candidate passed 895 selected Vitest cases, with two planned C1D BL-11 skips excluded. It also passed 579 separate compiled attachment/file-storage checks; these are assertions, not additional test cases.

## Selected integrated reports

| Report | Passed | Skipped |
|---|---:|---:|
| results-client-3.json | 236 | 0 |
| results-server-1.json | 370 | 2 |
| results-attachment-1.json | 55 | 0 |
| results-preservation-5.json | 186 | 0 |
| results-s6-2.json | 41 | 0 |
| results-endtoend-2.json | 7 | 0 |

Each selected run returned outer and runner RC0. Failed earlier attempts remain historical evidence rather than being relabelled as passes.

## End-to-end S6 coupling

The seven-case supplement invokes the actual validation route, refuses wire funding before accreditation, signs the actual accreditation self-declaration, invokes the canonical wire-funded and funded-batch commit routes, and reconciles CRM after each state transition. It verifies source identifiers, queue drainage, the ledger row, forward-only CRM stages, history facts, audit-chain continuity and write-free replay.

The mixed-writer cases use two real SQLite connections and a real child process. They cover held-lock refusal, legitimate interleaved chaining, earlier timestamps and lower/higher same-millisecond candidates. With the real child's durable row retained, freezing only the parent's Date to that exact millisecond proves refusal by both the strict S6 writer and the legacy audit writer without modifying the chain. HTTP timers remain real; the synthetic probe row is removed before the final positive convergence check.

## Compiled and source runtime proof

A real browser drove the compiled founder page from pending CRM to up-to-date status against a synthetic database. A new compiled process then read the same durable state and returned a write-free replay, while the boot verifier reported both tenant chains clean.

The source-mode process using the installed launcher also read the same state and replayed without a CRM/audit change. Its `APP_VERSION` was explicitly bound to the package version. These checks do not claim password-login, public HTTPS-cookie or production-data verification.

## Preserved limitations

The sole historical deferred migration is `0040_perf_indexes.sql`; no all-208-applied claim is made. Existing source self-heal warnings, the mixed-writer refusal limitation, direct-API/admin/backfill CRM synchronization boundaries and the incomplete whole-tree TypeScript check remain recorded in the root engineering document.
