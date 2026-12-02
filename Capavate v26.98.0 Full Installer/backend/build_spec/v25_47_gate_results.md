# v25.47 Build Gate Results (parent-run, post-fix)

| Gate | Required | Actual | Status |
|------|----------|--------|--------|
| 1 TSC error count | ≤ 611 | 611 | ✅ |
| 2 AVI Tier-2 byte-identity | exit 0 | exit 0 | ✅ |
| 3 Airwallex + partnerFee | 45/45 | 45/45 | ✅ |
| 4 Full canonical e2e (143-file) | 0 failed | 836 passed / 2 skipped / 0 failed | ✅ |
| 5 vite build | exit 0 | exit 0 | ✅ |
| 6 npm run build | exit 0 | exit 0 | ✅ |
| 7 Tier-6 v25.47 supertests | all pass | 18 files / 63 passed | ✅ |
| 8 Sacred + Rule-76 byte-identity | 20/20 match | 20/20 OK, 0 FAILED | ✅ |

## Parent-caught fixes (beyond subagent report)
1. **TSC regression 616→611**: subagent left 5 net-new errors in `server/postModerationRoutes.ts` (3) + `server/postAttachmentRoutes.ts` (2) — `req.params.id` typed `string|string[]`. Fixed with `String(req.params.id)` coercion. Non-sacred new files.
2. **LIVE-DEPLOY BLOCKER — migration 0068 stranded**: 0068 (adds platform_fees.billing_period/deleted_at) lived only in server/db/migrations, not ./migrations (the dir the runner scans). Live DB applied set stopped at 0067. Mirrored 0068 into ./migrations.
3. **LIVE-DEPLOY BLOCKER — bootstrap crash on live DB**: connection.ts applyV2545_4Schema did `CREATE TABLE IF NOT EXISTS platform_fees(...billing_period...)` (no-op on live table that predates those cols) then INSERTed referencing them → crash "no such column billing_period". Added guarded additive ALTERs before the seed txn. Verified: full chain 0068–0077 applies cleanly against a copy of the LIVE data.db, exit 0.
4. **Orphan e2e shim**: v25_45_gpt55_privacy_norow_probe_e2e.mjs imported a missing verifier probe (pre-existing in Avi's zip, 0 tests). Guarded the import so the file skips cleanly when the probe is absent. Test-only.

## Live-DB migration verification (copy of production data.db)
- 0068–0077 all APPLIED, exit 0
- platform_fees cols: key, amount_minor, currency, updated_at, updated_by_user_id, billing_period, deleted_at
- New tables EXIST: audit_chain_health, collective_admin_settings, spv_deployments, pulse_index_symbols, moderation_log
- collective.member_subscription.standard = 24900 ($249/mo)
- consortium 5-tier: catalyst 49900 / builder 99900 / amplifier 149900 / nexus 499900 / founding_member 0 (+ legacy partner_* preserved, no silent drops)
