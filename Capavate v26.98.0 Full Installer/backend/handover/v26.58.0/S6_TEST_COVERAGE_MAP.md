# S6 — new test files and coverage map (P / D / N)

Authored by: subagent "Backend and investment-flow preflight" — source-reading only. **Neither file has been compiled or executed by its author.** No live DB/env/root touched. Product files unchanged since `S6_PRODUCT_FILES_FINAL_SIGNAL.md` (4 hashes there still current).

## Files (tree `FINAL_INTEGRATION/backend`)

| file | sha256 | bytes | cases |
|---|---|---|---|
| `server/__tests__/slide13c_s6_lifecycle_projection_pure.test.ts` | `ff3ad6d9dad92bd785d282b23d81b5c655b37144b8d78f11f7fb5e377a070053` | 17,932 | P1–P15 (15 `it`) |
| `server/__tests__/slide13c_s6_lifecycle_reconcile_db.test.ts` | `c3aaea0ab90a7edfc45d17d96a6bfe1c9b481b05498cbb0520027b6e09cb31f3` | 44,910 | D1–D13, N1–N13 (26 `it`) |

Pure file: no DB, imports only `../lib/investorLifecycleProjection` + `shared/crmStages`. DB file: private `mkdtemp` file SQLite selected in `vi.hoisted` before any product import (S4E pattern), `registerRoutes` over real HTTP + `supertest`, signed `cap_uid` cookies, personas via `__setRuntimePersona`, founder ownership via `addCompanyForFounder`, rounds via `roundsStore.createRound`, `record_archive` installed in setup via the existing `ensureRecordArchiveSchema` installer (GET installs nothing). Two partial `vi.mock`s (importOriginal spread): `../lib/applyRepair1AuditActorBindingSchema` (D7 switch) and `../adminPlatformStore` `publishAuditEntryAfterCommit` (D9 switch); everything else is the real module.

## P — pure (projection module)
| id | covers |
|---|---|
| P1 | soft-circle `amount_minor` → recorded string minor, code upper-cased; zero allowed |
| P2 | missing / unsupported / inactive / exponent-mismatch / null-ref currency → unavailable |
| P3 | non-integer, negative, string, unsafe minor → invalid; legacy minor 0 + major>0 → `source_conflict` |
| P4 | decimal TEXT → exact minor (USD 2dp, JPY 0dp, CAD, trim, zero) |
| P5 | exponent/sign/comma/hex/dangling-dot/numeric-storage → invalid; null/blank → missing; excess precision refused (no rounding) |
| P6 | fact ladder ranks + `durableState` per highest; confirmed/wired/committed all = confirmation |
| P7 | `withdrawn` (deleted_at), `declined`, `unknown_conflict` |
| P8 | non-qualifying ledger rows (state, deleted, hold, mismatch, zero/invalid amount, bad currency) → `ledger_needs_review`, no fact |
| P9 | SAFE zero-shares + principal → ledger amount from principal; zero shares without principal → review |
| P10 | chain keys: invitation id, soft-circle id fallback, foreign/null invitation ignored, one subject per soft circle in order |
| P11 | `parseHistoryStrict`: NULL→[]; empty/invalid/non-array/non-object/versioned-malformed → `CrmHistoryMalformedError` |
| P12 | legacy entries preserved verbatim, byte-stable round-trip alongside versioned |
| P13 | `isSourceFact` enum/shape strictness (string minor, both amount variants) |
| P14 | table C over all `FOUNDER_CRM_STAGES`: unknown refused, forward-only, human-held frozen, null fact no-op |
| P15 | `verifiedIdentity`: redeemed user precedence, soft-circle user only without invitation, email normalisation |

## D — durable HTTP behaviour (private DB)
| id | covers |
|---|---|
| D1 | first reconcile intent→`soft_circle`; history entry shape; audit row (actor, target, hash_version 2, payload); chain verifies; GET pending true→false |
| D2 | replay no-op, table snapshot byte-identical |
| D3 | mounted validate route (intent→confirmed) then queue then ledger; one highest fact per pass; stage forward-only to `invested`; GET `recordedFactKeys` |
| D4 | amendment rule: first seen at `funding_marked` records only that; later lower fact never appended |
| D5 | SQLite trigger fault on 2nd subject's audit INSERT → 503, whole request rolled back; same request commits without fault |
| D6 | O1 guard: future-dated tenant tip → 503 + rollback; legacy `appendAdminAudit` → sentinel `hash:""`, no row |
| D7 | actor-binding bootstrap false → 503 `crm_audit_unavailable`, no writes; GET unaffected |
| D8 | second connection holds `BEGIN IMMEDIATE` → 503 (busy_timeout shortened to 300 ms then restored), no writes; succeeds after release |
| D9 | post-commit publish throws → 200 unchanged, durable rows + chain intact |
| D10 | GET side-effect-free (`total_changes()` + snapshot), `Cache-Control: no-store`, unique row per soft circle |
| D11 | tampered recorded amount → `amount_conflict`, `pending:true`, POST no write |
| D12 | human-held `signing` keeps stage, fact recorded; SAFE round ledger from principal → `invested` |
| D13 | direct CAS predicates: stale stage, `''` vs NULL history, wrong company, soft-deleted → `CrmCasMissError`; hit changes one row |

## N — refusals / review states
| id | covers |
|---|---|
| N1 | 401 both endpoints, no writes |
| N2 | non-owner founder and investor → 403 `not_founder_of_company` |
| N3 | unknown round → 404 `round_not_found` |
| N4 | subject on another round → 404 `soft_circle_not_found`, no partial commit for valid sibling |
| N5 | caller stage/amount/currency/actor keys ignored; duplicate ids → one result; actor = session user |
| N6 | malformed `softCircleIds` (string, number, empty string, null, >128 chars) → 400; `[]` = all subjects |
| N7 | `companies.archive_status='archived'` → POST 403 `WORKSPACE_ARCHIVED`, GET 200 |
| N8 | archived contact (`record_archive`) → `unlinked_needs_review`/`archived`, `pending:true`, no write |
| N9 | zero or two matching contacts → `unlinked`; other-company contact never considered |
| N10 | malformed stored history → GET 503, all-subjects POST 503 no partial commit; scoped POST to others still 200 |
| N11 | unknown stage → `unknown_stage`, `pending:true`, no write |
| N12 | `record_archive` dropped → GET 503 and installs nothing; existing installer restores |
| N13 | legacy minor 0 + major>0 → fact with `amount.state:"unavailable"` (no synthetic money), stage still advances, audit payload carries the unavailable amount |

## Fixture assumptions (test-side; if wrong, fix the TEST, not the product)
1. D10 asserts `total_changes()` unchanged across a GET. If `requireAuth`/user-context middleware performs any DB write per request, narrow D10 to the table snapshot only.
2. D3 relies on `POST /api/rounds/:id/soft-circle/:scId/validate` accepting a directly-inserted `soft_circles` row (store is DB-first per v25.34) and an `open` round.
3. `createRound` requires the company row created by `addCompanyForFounder` first (order kept); `FounderCompanyMembership` fixture object is cast — if the type requires more fields it is a compile-only fixture gap.
4. `audit_log.hash_version` expected `2` (`AUDIT_HASH_VERSION_ACTOR_BOUND`).
5. D8 uses `rawDb().pragma("busy_timeout", { simple: true })`; if `better-sqlite3` returns it differently, fall back to 5000.
6. Money engines are not driven; queue/ledger facts are durable fixture rows (S6 reader is read-only over them).

## Concerns for Main (unchanged from progress, restated concisely)
- Legacy `appendAudit` now runs through `rawDb()` inside the drizzle transaction; suites that mock `../db/connection` without `rawDb().prepare` hit the sentinel path.
- O1 refuses legacy same-ms/lower-id cross-process candidates into sentinel (documented outcome change).
- `RoundScopeError(company_mismatch)` maps to 404 `round_not_found` (route already 403s non-owners first, so unreachable in practice).
- Fact kinds are `intent_recorded|confirmation_recorded|funding_marked|ledger_committed`; `amountMinor` is a **string** — the earlier progress note listed these loosely; the FINAL signal doc's shape is authoritative and matches source.

## Addendum (1:40 PM) — third file: end-to-end canonical coupling + O1 mixed writers
`server/__tests__/slide13c_s6_lifecycle_end_to_end.test.ts` — sha256 see Main's manifest at run time (author hash recorded in chat); 7 `it`, not executed by author.

| id | covers |
|---|---|
| E1 | baseline intent → reconcile → `soft_circle`, 1 audit, chain ok |
| E2 | ACTUAL `POST /api/rounds/:id/soft-circle/:scId/validate` → `confirmation_recorded`, stage `committed` |
| E3 | ACTUAL wire-funded: 412 `ACCREDITATION_REQUIRED` first (no queue row, S6 unchanged); investor signs via ACTUAL `POST /api/investor/compliance/accreditation-declaration` (201); wire-funded 200 → `funded_queue` row → GET `funded_queued` + `funding_marked` "25000" → reconcile appends fact, audit payload sourceKind `funded_queue` |
| E4 | ACTUAL `POST /api/founder/captable/commit-funded-batch` (PPS 2.5 → shares "100", `reconcile_match` 1, queue drained) → `ledger_committed` from the real ledger id → stage `invested`; whole tenant chain link-by-link + verifier; scoped replay no-op |
| E5 | second real connection, explicit same-ms candidates through A1 `insertAuditRowInTx`: lower id refused, earlier ts refused, higher id accepted (rolled back); tip unchanged |
| E6 | conn2 holds `BEGIN IMMEDIATE` → S6 503 nothing written; conn2 appends a correct row and commits; S6 write then links `prev_hash` to conn2's hash; single chain verifies |
| E7 | real child process (`spawnSync` node + better-sqlite3, explicit SQL) inserts a later-ts row → S6 503, nothing written, GET unaffected; after removal S6 proceeds; chain verifies; full convergence + replay write-free |

Fixture assumptions: wire-funded `entry.amount` is `String(sc.amount)` = "250"; accreditation route accepts persona-only identity (no credential row); `busy_timeout` pragma shape as in D8; the child resolves `better-sqlite3` via `createRequire(import.meta.url)`.
