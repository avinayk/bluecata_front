-- 0282 · MSPV Wave 2 · G1 · W2-01 · off-platform holdings recorded by the
-- vehicle sponsor, and the record of each correction or removal. Copied from
-- mspv/preflight/wave2/WAVE2_DDL.md (version 3.8) with the CHAIN macro expanded.
-- Mirrored byte-identical in server/db/migrations/. Additive only; runs inside
-- the runner's transaction.
CREATE TABLE IF NOT EXISTS vehicle_manual_holding (
  id            TEXT PRIMARY KEY CHECK (id = 'vmh_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  lineage_id        TEXT NOT NULL,                         -- the first row's id for the logical holding
  spv_id            TEXT NOT NULL,
  company_name      TEXT NOT NULL CHECK (length(trim(company_name)) > 0),
  company_id        TEXT,                                  -- optional link when the company exists on the platform (same-company informational note only; A-W2-01-5)
  crm_contact_id    TEXT,
  instrument_json   TEXT NOT NULL CHECK (json_valid(instrument_json)),   -- { kind: 'equity'|'safe'|'note'|'other', sharesText?, securityClass?, notes? }
  amount_minor      INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency          TEXT NOT NULL CHECK (length(currency) = 3),
  acquired_at       TEXT NOT NULL CHECK (acquired_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'),
  evidence_ref      TEXT NOT NULL CHECK (length(trim(evidence_ref)) > 0),
  reason            TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  cost_event_id     TEXT NOT NULL,                         -- valuation_event written in the same transaction
  status            TEXT NOT NULL CHECK (status IN ('active','removed')),
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_manual_holding_no_update;
CREATE TRIGGER trg_vehicle_manual_holding_no_update BEFORE UPDATE ON vehicle_manual_holding
BEGIN SELECT RAISE(ABORT, 'VEHICLE_MANUAL_HOLDING_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_manual_holding_no_delete;
CREATE TRIGGER trg_vehicle_manual_holding_no_delete BEFORE DELETE ON vehicle_manual_holding
BEGIN SELECT RAISE(ABORT, 'VEHICLE_MANUAL_HOLDING_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_manual_holding_fork;
CREATE TRIGGER trg_vehicle_manual_holding_fork BEFORE INSERT ON vehicle_manual_holding
WHEN NOT EXISTS (SELECT 1 FROM vehicle_manual_holding WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_manual_holding ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_MANUAL_HOLDING_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_vmh_lineage ON vehicle_manual_holding (lineage_id, seq);
CREATE INDEX IF NOT EXISTS idx_vmh_spv ON vehicle_manual_holding (spv_id, seq);

CREATE TABLE IF NOT EXISTS vehicle_manual_holding_change (
  id            TEXT PRIMARY KEY CHECK (id = 'vmc_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  lineage_id        TEXT NOT NULL,
  spv_id            TEXT NOT NULL,
  change_kind       TEXT NOT NULL CHECK (change_kind IN ('correct','remove')),
  reason_kind       TEXT NOT NULL CHECK (reason_kind IN ('correction','removal','converted_to_deployment')),
  deployment_id     TEXT,                                  -- set when reason_kind = 'converted_to_deployment'
  from_holding_id   TEXT NOT NULL,
  to_holding_id     TEXT NOT NULL,
  before_json       TEXT NOT NULL CHECK (json_valid(before_json)),
  after_json        TEXT NOT NULL CHECK (json_valid(after_json)),
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64),
  CHECK ((reason_kind = 'converted_to_deployment') = (deployment_id IS NOT NULL)),
  CHECK (change_kind <> 'correct' OR reason_kind = 'correction')
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_manual_holding_change_no_update;
CREATE TRIGGER trg_vehicle_manual_holding_change_no_update BEFORE UPDATE ON vehicle_manual_holding_change
BEGIN SELECT RAISE(ABORT, 'VEHICLE_MANUAL_HOLDING_CHANGE_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_manual_holding_change_no_delete;
CREATE TRIGGER trg_vehicle_manual_holding_change_no_delete BEFORE DELETE ON vehicle_manual_holding_change
BEGIN SELECT RAISE(ABORT, 'VEHICLE_MANUAL_HOLDING_CHANGE_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_manual_holding_change_fork;
CREATE TRIGGER trg_vehicle_manual_holding_change_fork BEFORE INSERT ON vehicle_manual_holding_change
WHEN NOT EXISTS (SELECT 1 FROM vehicle_manual_holding_change WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_manual_holding_change ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_MANUAL_HOLDING_CHANGE_FORK'); END;
