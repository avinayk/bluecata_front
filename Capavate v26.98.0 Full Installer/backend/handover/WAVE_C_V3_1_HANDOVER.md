# Capavate v26.3.5 — Wave 0 v5.2 + Wave A-1 v2.3 + Wave C v3.1 APPROVED

## Approval status

- **Wave 0** (all): v5.2 SHIPPED (v26.3.2)
- **Wave A-1** (ADR-3 audit chain): v2.3 APPROVED UNANIMOUSLY, shipped in v26.3.4
- **Wave C** (SPV UI unblock): **v3.1 APPROVED**
  - v3 vote 2-1 (Opus + Gemini APPROVE, GPT-5 REVISE on gate-count discrepancy + IDOR)
  - v3.1 addresses gate-count (was 331; now 362/362), plus Opus's O1 non-blocking (archived_at deny-path narrowing), and Opus's O2 (behavioral IDOR probe added alongside source-grep test)

## Wave C — 8 SPV UI flows unblocked

The Consortium Partners SpvDetailTabs page now writes through all 8 backend endpoints:

| # | Panel | Endpoint | Tab |
|---|---|---|---|
| C1 | DeployPanel | POST /api/partner/me/spv/:id/deployments | Deployments |
| C2 | MandatePanel | PUT /api/partner/me/spv/:id/mandate | Mandate |
| C3 | FeePanel | POST /api/partner/me/spv/:id/fees | Fees |
| C4 | DocumentPanel | POST /api/partner/me/spv/:id/documents | Documents |
| C5 | TransferPanel | POST /api/partner/me/spv/:id/transfers | Transfers |
| C6 | RecordDistributionPanel | POST /api/partner/me/spv/:id/distributions | Distributions |
| C7 | WindDownPanel | POST /api/partner/me/spv/:id/wind-down | Wind-down |
| C8 | SubscribePanel | POST /api/partner/me/spv/:id/subscriptions | LPs |

**Critical unblock:** the `disabled` attribute on `data-testid="spv-deploy-action"` is REMOVED. Investment banks can now deploy capital.

## Hardening in Wave C

**Design principles enforced:**
- All 8 panels gated on `canWrite` (never render for read-only viewers)
- All money fields use strict `parseMinor()` (rejects "1e7", "1.5", empty, negative)
- All percentage fields use `parsePercent()` (0-100, up to 4 decimals)
- All enums come from `@shared/spvEngine` (no invented values)
- Full a11y: every `<Label>` has `htmlFor`, every input has matching `id`, all via `useId()`
- Error toasts translate 21 backend codes to friendly copy via `spvErrorMessage()`
- Cost basis REQUIRED in RecordDistribution (server enforces DISTRIBUTION_BASIS_REQUIRED)

**Existing money fields also hardened (v3.1):**
- LpRow.confirm uses parseMinor (was parseInt with "1e7" → 1 under-submit bug)
- DistributionPreview uses parseMinor + parsePercent (same)

**Server-side IDOR guard (v3.1):**
- `spvEngineStore.subscribe()` now checks BOTH `spv_subscription` (via `sponsor_partner_id`) AND `partner_sourced_investors` for cross-tenant investor claims
- Returns `INVESTOR_NOT_IN_PARTNER_TENANT` (403) if the investor is bound to a different partner
- Returns `INVESTOR_TENANT_CHECK_FAILED` (500) if the DB probe fails (fail-closed)
- Denies even after the other partner archives their SPV (Opus O1 fix — deny path is NOT narrowed by `archived_at IS NULL`)

## Gate values

- **362/362 tests pass** (Wave 0 + A-1 + Wave C + adjacent)
- **54/54** in `wave_c_spv_ui_unblock.test.ts` (up from 41 in v1)
- **tsc = 598** (baseline unchanged)
- **Mirrors 0121/0122/0123/0124 IDENTICAL**
- **partnerConsortiumRoutes.ts byte-identical to v26.3.4 baseline** (`b88a0fcf55a389ea78908b9efd0196b668e010aa487f01655eb13ee227d1cbee`)

## Files delivered / modified

- `client/src/components/partner/SpvDetailTabs.tsx` — v3.1 (imports canonical enums; parseMinor/parsePercent/spvErrorMessage helpers; useId + htmlFor + id; LpRow + DistributionPreview hardened)
- `server/spvEngineStore.ts` — v3.1 (subscribe() IDOR guard added)
- `server/spvEngineRoutes.ts` — v3.1 (err map adds INVESTOR_NOT_IN_PARTNER_TENANT=403 + INVESTOR_TENANT_CHECK_FAILED=500)
- `server/__tests__/wave_c_spv_ui_unblock.test.ts` — 54 tests including behavioral IDOR probe

## Consortium Partners section

**Byte-identical to baseline** — verified by Gemini and confirmed by SHA. All 23 `w2_consortium` tests pass.

## Install instructions

1. Extract to clean directory
2. `npm install`
3. `env -u DATABASE_URL NODE_ENV=test npx vitest run server/__tests__/wave0_*.test.ts server/__tests__/wave_a1_*.test.ts server/__tests__/wave_c_*.test.ts server/__tests__/w9_migration_mirror_drift.test.ts` → 200+ passing
4. `npx tsc --noEmit` → 598 baseline
5. Deploy per Avi's playbook. Migrations 0121-0124 append-only. New table: `audit_chain_genesis` (from A-1).

## Next wave

**Wave B** starts next per owner ordering: A-1 → C → **B** → L → D → A-2 → E → F → G.
