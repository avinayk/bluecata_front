-- 0303 · MSPV Wave 5 (UX pass, release 26.86.0) · annual per-vehicle fee (pre-flight LD-W5-06, LD-W5-08).
-- Mirrored byte-identical in server/db/migrations/. Additive only; every statement is idempotent.
--
-- 1. platform_fees: the platform-wide default annual amount for a Consortium Partner vehicle, 0 and
--    marked intentional until the owner sets it on Pricing & Payments → Vehicle (SPV) fees.
--    INSERT OR IGNORE, never an upsert: a re-apply must not clobber an owner-set amount.
--    Columns: key, amount_minor, currency, updated_at (NOT NULL), updated_by_user_id, billing_period
--    (connection.ts platform_fees DDL) and intentional_zero, intentional_zero_reason, intentional_zero_by,
--    intentional_zero_at (0200). billing_period 'annual': NULL would read as one-time.
-- 2. partner_fee_schedules: the platform default row (tier NULL = applies to every partner) for the new
--    fee kind 'spv_annual_vehicle', amount 0, basis flat_per_vehicle (0217), same shape as pfs_def_spv_bonus.
-- 3. partner_billing_entries.currency: the currency of an entry recorded by the annual fee job, so a non-USD
--    schedule is not shown as USD. SQLite has no ADD COLUMN IF NOT EXISTS; the runner treats "duplicate
--    column name" as idempotent (precedent 0160/0187/0248/0249/0252) and
--    server/lib/uxWave5/annualVehicleFeeSchema.ts performs the same presence-checked self-heal at run time.
--    Existing rows keep NULL; readers COALESCE to the legacy spvs.deployment_fee_currency and never to 'USD'.
--
-- No platform_config statement appears here: the audited boot seeds (server/lib/uxWave5/*) own those keys.

INSERT OR IGNORE INTO platform_fees
  (key, amount_minor, currency, updated_at, updated_by_user_id, billing_period,
   intentional_zero, intentional_zero_reason, intentional_zero_by, intentional_zero_at)
VALUES
  ('consortium.spv_annual_vehicle_fee', 0, 'USD', '2026-11-08T00:00:00.000Z', NULL, 'annual',
   1, 'Owner to set the amount; no annual vehicle fee is charged while this is zero.', 'system:mspv_w5', '2026-11-08T00:00:00.000Z');

INSERT OR IGNORE INTO partner_fee_schedules
  (id, tier, fee_kind, amount_minor, currency, size_band_min, size_band_max, effective_from, created_at, updated_at, created_by, basis_dimension)
VALUES
  ('pfs_def_spv_annual', NULL, 'spv_annual_vehicle', 0, 'USD', NULL, NULL,
   '2026-11-08T00:00:00Z', '2026-11-08T00:00:00.000Z', '2026-11-08T00:00:00.000Z', 'migration:0303', 'flat_per_vehicle');

ALTER TABLE partner_billing_entries ADD COLUMN currency TEXT;
