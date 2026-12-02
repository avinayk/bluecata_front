-- MSPV Wave 1 · W1-14 · migration 0273: managed fee plans, charges, chained offline settlements and chained disbursements.
-- Copied from mspv/preflight/wave1/WAVE1_DDL.md (version 4.2); the CHAIN macro is expanded as that file defines it. No platform_config rows here.

CREATE TABLE IF NOT EXISTS managed_fee_plan (
  id                         TEXT PRIMARY KEY CHECK (id GLOB 'mfp_*'),
  spv_id                     TEXT NOT NULL,
  version                    INTEGER NOT NULL CHECK (version > 0),
  template_key               TEXT NOT NULL CHECK (template_key IN ('capavate_administration','self_administered')),
  currency                   TEXT NOT NULL CHECK (length(currency) = 3),
  closing_amount_minor       INTEGER NOT NULL CHECK (closing_amount_minor >= 0),
  anniversary_amount_minor   INTEGER NOT NULL CHECK (anniversary_amount_minor >= 0),
  anniversary_count          INTEGER NOT NULL CHECK (anniversary_count >= 0),
  per_event_amount_minor     INTEGER NOT NULL CHECK (per_event_amount_minor >= 0),
  per_investor_amount_minor  INTEGER NOT NULL CHECK (per_investor_amount_minor >= 0),
  investor_threshold         INTEGER NOT NULL CHECK (investor_threshold >= 0),
  formation_fee_minor        INTEGER NOT NULL DEFAULT 0 CHECK (formation_fee_minor >= 0),
  formation_fee_payer        TEXT CHECK (formation_fee_payer IS NULL OR formation_fee_payer IN ('vehicle','founder_company','partner')),
  early_exit_policy          TEXT NOT NULL CHECK (early_exit_policy IN ('accelerate_billable','waive_remaining')),
  status                     TEXT NOT NULL CHECK (status IN ('draft','acknowledged','superseded')),
  acknowledged_by            TEXT,
  acknowledged_at            TEXT,
  acknowledgement_sha256     TEXT CHECK (acknowledgement_sha256 IS NULL OR length(acknowledgement_sha256) = 64),
  created_at                 TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by                 TEXT NOT NULL,
  UNIQUE (spv_id, version)
) STRICT;
DROP TRIGGER IF EXISTS trg_managed_fee_plan_acknowledged_immutable;
CREATE TRIGGER trg_managed_fee_plan_acknowledged_immutable BEFORE UPDATE ON managed_fee_plan
WHEN OLD.status <> 'draft' AND (NEW.closing_amount_minor IS NOT OLD.closing_amount_minor OR NEW.anniversary_amount_minor IS NOT OLD.anniversary_amount_minor OR NEW.anniversary_count IS NOT OLD.anniversary_count OR NEW.per_event_amount_minor IS NOT OLD.per_event_amount_minor OR NEW.per_investor_amount_minor IS NOT OLD.per_investor_amount_minor OR NEW.investor_threshold IS NOT OLD.investor_threshold OR NEW.formation_fee_minor IS NOT OLD.formation_fee_minor OR NEW.formation_fee_payer IS NOT OLD.formation_fee_payer OR NEW.early_exit_policy IS NOT OLD.early_exit_policy OR NEW.currency IS NOT OLD.currency)
BEGIN SELECT RAISE(ABORT, 'FEE_PLAN_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_managed_fee_plan_no_delete;
CREATE TRIGGER trg_managed_fee_plan_no_delete BEFORE DELETE ON managed_fee_plan
BEGIN SELECT RAISE(ABORT, 'FEE_PLAN_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS managed_fee_charge (
  id           TEXT PRIMARY KEY CHECK (id GLOB 'mfc_*'),
  spv_id       TEXT NOT NULL,
  plan_id      TEXT NOT NULL,
  trigger_kind TEXT NOT NULL CHECK (trigger_kind IN ('closing','anniversary','distribution_event','exit_event','investor_above_threshold','early_exit','manual')),
  trigger_ref  TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency     TEXT NOT NULL CHECK (length(currency) = 3),
  due_at       TEXT NOT NULL CHECK (due_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  status       TEXT NOT NULL CHECK (status IN ('billable','invoiced','settled_offline','waived')),
  invoice_id   TEXT,
  reason       TEXT,
  created_at   TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by   TEXT NOT NULL,
  UNIQUE (spv_id, trigger_kind, trigger_ref)
) STRICT;
DROP TRIGGER IF EXISTS trg_managed_fee_charge_amount_immutable;
CREATE TRIGGER trg_managed_fee_charge_amount_immutable BEFORE UPDATE ON managed_fee_charge
WHEN NEW.amount_minor IS NOT OLD.amount_minor OR NEW.currency IS NOT OLD.currency OR NEW.trigger_kind IS NOT OLD.trigger_kind OR NEW.trigger_ref IS NOT OLD.trigger_ref OR NEW.spv_id IS NOT OLD.spv_id OR NEW.plan_id IS NOT OLD.plan_id
BEGIN SELECT RAISE(ABORT, 'FEE_CHARGE_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_managed_fee_charge_no_delete;
CREATE TRIGGER trg_managed_fee_charge_no_delete BEFORE DELETE ON managed_fee_charge
BEGIN SELECT RAISE(ABORT, 'FEE_CHARGE_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS managed_fee_settlement (
  id            TEXT PRIMARY KEY CHECK (id = 'mfs_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  fee_charge_id        TEXT NOT NULL,
  outcome              TEXT NOT NULL CHECK (outcome IN ('settled','waived')),
  settled_amount_minor INTEGER NOT NULL CHECK (settled_amount_minor >= 0),
  currency             TEXT NOT NULL CHECK (length(currency) = 3),
  external_reference   TEXT NOT NULL CHECK (length(trim(external_reference)) > 0),
  reason               TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  recorded_by          TEXT NOT NULL,
  admin_audit_id       TEXT NOT NULL,
  settled_at           TEXT NOT NULL CHECK (settled_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_managed_fee_settlement_no_update;
CREATE TRIGGER trg_managed_fee_settlement_no_update BEFORE UPDATE ON managed_fee_settlement
BEGIN SELECT RAISE(ABORT, 'FEE_SETTLEMENT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_managed_fee_settlement_no_delete;
CREATE TRIGGER trg_managed_fee_settlement_no_delete BEFORE DELETE ON managed_fee_settlement
BEGIN SELECT RAISE(ABORT, 'FEE_SETTLEMENT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_managed_fee_settlement_fork;
CREATE TRIGGER trg_managed_fee_settlement_fork BEFORE INSERT ON managed_fee_settlement
WHEN NOT EXISTS (SELECT 1 FROM managed_fee_settlement WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM managed_fee_settlement ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'FEE_SETTLEMENT_FORK'); END;
CREATE UNIQUE INDEX IF NOT EXISTS uq_managed_fee_settlement_charge ON managed_fee_settlement (fee_charge_id);

CREATE TABLE IF NOT EXISTS vehicle_disbursement (
  id            TEXT PRIMARY KEY CHECK (id = 'vdb_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id        TEXT NOT NULL,
  payer_kind    TEXT NOT NULL CHECK (payer_kind IN ('vehicle','founder_company','partner')),
  payer_id      TEXT NOT NULL,
  description   TEXT NOT NULL CHECK (length(trim(description)) > 0),
  amount_minor  INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency      TEXT NOT NULL CHECK (length(currency) = 3),
  incurred_at   TEXT NOT NULL CHECK (incurred_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  evidence_ref  TEXT,
  authorised_by TEXT NOT NULL,
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_disbursement_no_update;
CREATE TRIGGER trg_vehicle_disbursement_no_update BEFORE UPDATE ON vehicle_disbursement
BEGIN SELECT RAISE(ABORT, 'VEHICLE_DISBURSEMENT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_disbursement_no_delete;
CREATE TRIGGER trg_vehicle_disbursement_no_delete BEFORE DELETE ON vehicle_disbursement
BEGIN SELECT RAISE(ABORT, 'VEHICLE_DISBURSEMENT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_disbursement_fork;
CREATE TRIGGER trg_vehicle_disbursement_fork BEFORE INSERT ON vehicle_disbursement
WHEN NOT EXISTS (SELECT 1 FROM vehicle_disbursement WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_disbursement ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_DISBURSEMENT_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_vehicle_disbursement_vehicle ON vehicle_disbursement (spv_id, seq);
