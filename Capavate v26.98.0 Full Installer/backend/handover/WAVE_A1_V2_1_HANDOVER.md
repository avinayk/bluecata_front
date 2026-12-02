# Capavate v26.3.3 — Wave 0 v5.2 + Wave A-1 v2.1 Handover

## Waves shipped in this package

### Wave 0 (all increments SHIPPED, from v26.3.2)
- Increment 1 (0121-0123 SPV money core): v7 APPROVED
- Increment 2/3/9: v5 APPROVED
- Increment 4 (read-only manifest generator): v5.2 SHIPPED
- Increment 5 (baseline artifact BASELINE_v26.3.0.txt): SHIPPED
- Increment 13 (Airwallex path lint): SHIPPED
- Increments 7/12: DEFERRED to Wave A closure (documentation-CI gates, not platform code)

### Wave A-1 (ADR-3 audit chain repair) — v2.1 SHIPPED in this package

**All six ADR-3 actions implemented, all P0 blockers from v1/v2 reviews closed:**

1. **Action 1**: `scripts/create_admin.ts` now writes through `appendAdminAudit()`. No more `prevHash: null` + placeholder-hash rows breaking the chain at link 0.

2. **Action 2**: Writer and verifier unified through shared constants + `verifyTenantAuditChain()`. Same-millisecond bursts no longer fork the chain: `generateAuditId()` produces base36-timestamp + monotonic counter + random-hex ids that sort lexicographically.

3. **Action 3**: `chain_genesis` re-base preserves ALL historical audit_log rows (append-only). Migration `0124` installs an `audit_chain_genesis` row per tenant with malformed rows. The verifier walks from AFTER the anchor row, seeding `prior=anchor_hash`.

4. **Action 4**: Seed flipped to 'ok' in both `connection.ts` (fresh install / :memory: boot) and migration 0124 (upgrade path). The boot-time verifier tick `runAuditChainBootVerifier()` in `server/lib/hydrateStores.ts` re-arms 'incident' if a tenant's chain still fails to verify.

5. **Action 5**: `tenantId` is now a real filter on `/api/admin/audit-log` + mirror-fallback path. CSV export has V7 A-f header order (`id,ts,tenantId,actor,entity,eventType,priorHash,hash`) with spreadsheet formula-injection neutralization (leading `=`, `+`, `-`, `@`, tab, CR prefixed with `'`).

6. **Action 6**: ADR-3 sequenced before A3c auditLog read-path conversion. Test verifies A3c hasn't shipped yet.

## Fixed from v1 review (Opus + GPT-5 REVISE)

- **B1 (P0)** same-ms fork — CLOSED. `generateAuditId()` monotonic; 200/1000/5000-append same-ms burst produces `brokenAt=-1`
- **B2 (P0)** hardcoded-id delete — CLOSED. Migration re-writes to chain_genesis re-base, works for ANY tenant with malformed rows
- **B3 (P0)** dead incident flag — CLOSED. Boot verifier tick writes 'incident' when broken
- **B4 (P1)** `/verify` inline query — CLOSED. Both `/verify` and `/resolve` call `verifyTenantAuditChain()`
- **B5 (P1)** vacuous tests — CLOSED. `extractHandlerBody()` balanced-brace parser + REAL migration execution + REAL same-ms burst
- CSV formula-injection (GPT-5 #7) — CLOSED
- Fallback tenantId filter (GPT-5 #8b) — CLOSED
- CSV header order V7 A-f (GPT-5) — CLOSED
- audit_chain_genesis STRICT + GLOB CHECKs (Wave 0 0-D/0-E) — CLOSED

## Fixed from v2 review (Opus + GPT-5 REVISE)

- **v2 B1 (P0)** genesis off-by-one — CLOSED. v2.1 renamed columns to `anchor_row_id` + `anchor_hash`. Walker starts AT the row AFTER anchor_row_id, seeded with anchor_hash. Verified with REAL migration execution against a fixture matching data.db.bak.
- **v2 B2 (P0)** genesis not installed for malformed-only tenants — CLOSED. New SQL uses correlated subquery selecting the LAST malformed row (no CROSS JOIN, no WHERE EXISTS guard rejecting successor-less tenants).
- Gemini's `w2_consortium.test.ts` `signPartner()` hardcoded version fix — CLOSED. Now imports `CONSORTIUM_AGREEMENT_VERSION`.

## Known deferred to Wave A-1 hardening pass

- **B1-r1 (P1)** — clock regression can still fork the chain if a server's wall-clock jumps backwards mid-write. Ids are monotonic but `AUDIT_CHAIN_ORDER_SQL_ASC` still uses `(created_at ASC, id ASC)`. Since ids now embed a monotonic ms, `id ASC` alone would be immune. Not addressed in v2.1 because changing the ordering could affect legacy pre-genesis rows in unusual layouts.
- **BEGIN IMMEDIATE** — Drizzle's `db.transaction` defaults to `BEGIN DEFERRED`. SQLite WAL correctly serializes concurrent writers regardless; documented as known limitation.

## Gate

- 303/303 (Wave 0 + Wave A-1 + adjacent chain tests)
- tsc = 598 baseline (unchanged from v26.3.2)
- Mirrors: 0121/0122/0123/0124 IDENTICAL
- Sacred SHA gate: 40/40

## Install instructions

1. Extract ZIP to a clean directory
2. `npm install`
3. Verify gate: `env -u DATABASE_URL NODE_ENV=test npx vitest run server/__tests__/wave0_*.test.ts server/__tests__/wave_a1_*.test.ts server/__tests__/w9_migration_mirror_drift.test.ts` → expect 250+ passing
4. Verify tsc: `npx tsc --noEmit` → expect 598 errors (baseline)
5. Migrations 0121-0124 append-only. New table: `audit_chain_genesis`. Mirror to `server/db/migrations/` already done.
6. Boot verifier tick runs automatically on `hydrateAllStores()` (server/index.ts). If broken chains exist post-upgrade, they'll be surfaced as `audit_chain_health.status='incident'` immediately.

## Consortium Partners impact

**Zero breakage.** Only audit-chain internals touched. `partnerConsortiumRoutes.ts` untouched. `w2_consortium.test.ts` 23/23 passing (Gemini-flagged `signPartner()` version-hardcoding fixed in this package).

## Business context checked
- No functionality silently dropped ✓
- Everything DB-driven, no dead variables ✓
- The Consortium Partners section unaffected ✓
- Investor-grade audit-chain safety improved (chain_genesis re-base + boot verifier tick) ✓
