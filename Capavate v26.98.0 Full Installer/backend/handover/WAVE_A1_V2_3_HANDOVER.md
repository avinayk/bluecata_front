# Capavate v26.3.4 — Wave 0 v5.2 + Wave A-1 v2.3 APPROVED

## Approval status
- Wave 0 (all): v5.2 SHIPPED
- Wave A-1 (ADR-3): **v2.3 APPROVED UNANIMOUSLY**
  - Opus: APPROVE (255/255 gate, 200-tenant P0 empirically CLOSED)
  - GPT-5: APPROVE (all requested checks pass, including adversarial IDs + concurrency)
  - Gemini: APPROVE (production-ready for Avi's live install)

## Wave A-1 six ADR-3 actions — all shipped

1. **Action 1**: `scripts/create_admin.ts` writes through `appendAdminAudit()`. Chain-joined.
2. **Action 2**: Writer/verifier unified via `AUDIT_CHAIN_ORDER_SQL_ASC/DESC`, `AUDIT_CHAIN_SELECT_SQL`, `verifyTenantAuditChain()`. Monotonic `generateAuditId()` (base36-ts + counter + random) prevents same-ms fork.
3. **Action 3**: `chain_genesis` re-base preserves all historical rows. Migration 0124 installs `audit_chain_genesis` anchors per tenant. Fail-closed sentinels: brokenAt=-2 (dangling anchor), brokenAt=-3 (tampered anchor).
4. **Action 4**: Seed flipped to 'ok'. Boot verifier tick `runAuditChainBootVerifier()` is SOLE authority for `audit_chain_health`. Bounded to 64 tenants/tick with keyset cursor `afterTenantId` (v2.3), `setImmediate` yield every 8, `setTimeout` follow-up.
5. **Action 5**: tenantId real filter on `/api/admin/audit-log` (main + mirror-fallback paths). CSV V7 A-f header order with formula-injection neutralization.
6. **Action 6**: A3c sequenced after A-1 (tests confirm).

## Fixes shipped in v2.3

- **P0 infinite loop** (v2.2): keyset cursor `WHERE tenant_id > ? ORDER BY tenant_id ASC` threads `lastTenantId` through follow-up ticks. Terminates when queue empty. Verified 200/200 tenants processed exactly once.
- **P3-A** (Opus v2.2): boot verifier writes via `INSERT ON CONFLICT` for BOTH healthy and broken tenants. Healthy tenants without pre-seeded row now get one.

## Fixes shipped in v2.2

- **B1 dangling anchor** (GPT-5 v2.1): `verifyTenantAuditChain` returns brokenAt=-2 when anchor row missing, brokenAt=-3 when anchor_hash mismatches stored hash.
- **B2 v25.47 test contract** (GPT-5 v2.1): end-to-end test installs malformed row + genesis, runs boot verifier, asserts health flips 'incident'→'ok', route confirms.
- **B3 migration health-flip** (GPT-5 v2.1): removed. Boot verifier is sole authority.
- **Gemini P0 boot performance** (v2.1): bounded per tick, event-loop yields.

## Fixes shipped in v2.1

- **B1 genesis off-by-one** (Opus + GPT-5 v2): anchor semantics corrected. `anchor_row_id` + `anchor_hash`. Walker starts AT the row AFTER anchor.
- **B2 genesis not installed for malformed-only tenants** (Opus v2): removed `WHERE EXISTS` guard. Installs for every tenant with malformed rows.
- Gemini's `w2_consortium` `signPartner()` fix.

## Fixes shipped in v2

- **B1 same-ms fork** (Opus + GPT-5 v1): monotonic `generateAuditId()`.
- **B2 hardcoded-id delete miss** (Opus v1): chain_genesis re-base replaces hard-delete.
- **B3 dead incident flag** (Opus + GPT-5 v1): boot verifier tick arms 'incident'.
- **B4 verify unification** (Opus v1): shared verifier used by /verify, /resolve.
- **B5 vacuous tests** (Opus v1): `extractHandlerBody` balanced-brace parser.
- CSV formula neutralization + V7 A-f header + fallback tenantId (GPT-5 v1).
- audit_chain_genesis STRICT + GLOB CHECKs (Wave 0 0-D/0-E).

## Gate values
- **308/308** Wave 0 + Wave A-1 + adjacent
- **tsc = 598** (baseline unchanged)
- **Mirrors 0121/0122/0123/0124 IDENTICAL**
- **Sacred SHA gate: 40/40**

## Files delivered
- `migrations/0124_wave_a1_audit_seed_repair.sql` + mirror
- `server/adminPlatformStore.ts` (generateAuditId, verifyTenantAuditChain, shared constants, /verify + /resolve unified, tenantId filter, CSV with formula neutralization + V7 A-f header)
- `server/db/connection.ts` (audit_chain_genesis inline + seed 'ok')
- `server/lib/hydrateStores.ts` (bounded/async boot verifier with keyset cursor)
- `server/lib/auditChainVerifier.ts` (documents chain_genesis as authoritative)
- `scripts/create_admin.ts` (appendAdminAudit path)
- `server/__tests__/wave_a1_adr3_audit_chain.test.ts` (37 tests)
- `server/__tests__/v25_47_blocker6_audit_chain_health.test.ts` (end-to-end contract)
- `server/__tests__/w2_consortium.test.ts` (Gemini fix)

## Consortium Partners section untouched
Gemini verified: `partnerConsortiumRoutes.ts` unchanged. 23/23 `w2_consortium` tests pass with the version-import fix.

## Install instructions
1. Extract to clean directory
2. `npm install`
3. `env -u DATABASE_URL NODE_ENV=test npx vitest run server/__tests__/wave0_*.test.ts server/__tests__/wave_a1_*.test.ts server/__tests__/w9_migration_mirror_drift.test.ts` → 250+ passing
4. `npx tsc --noEmit` → 598 baseline
5. Deploy per Avi's playbook. Migrations 0121-0124 append-only. New table: `audit_chain_genesis`.

## Next wave
Wave C (Unblock existing SPV UI) starts next. 8 flows, all endpoints already ship.
