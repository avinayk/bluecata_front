CREATE TABLE IF NOT EXISTS filing_rule_set (
  id TEXT PRIMARY KEY,
  jurisdiction_code TEXT NOT NULL,
  legal_form TEXT NOT NULL,
  rule_set_key TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version >= 1),
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft','approved','retired')),
  counsel_reference TEXT,
  counsel_notes TEXT,
  approved_by TEXT,
  approved_at TEXT CHECK (approved_at IS NULL OR approved_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  approval_reason TEXT,
  created_at TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by TEXT NOT NULL,
  UNIQUE (jurisdiction_code, legal_form, rule_set_key, version)
) STRICT;
DROP TRIGGER IF EXISTS trg_filing_rule_set_no_delete;
CREATE TRIGGER trg_filing_rule_set_no_delete BEFORE DELETE ON filing_rule_set
BEGIN SELECT RAISE(ABORT, 'FILING_RULE_SET_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_filing_rule_set_approved_frozen;
CREATE TRIGGER trg_filing_rule_set_approved_frozen BEFORE UPDATE ON filing_rule_set
WHEN OLD.status <> 'draft' AND (NEW.jurisdiction_code IS NOT OLD.jurisdiction_code OR NEW.legal_form IS NOT OLD.legal_form OR NEW.rule_set_key IS NOT OLD.rule_set_key OR NEW.version IS NOT OLD.version OR NEW.title IS NOT OLD.title)
BEGIN SELECT RAISE(ABORT, 'FILING_RULE_SET_FROZEN'); END;

CREATE TABLE IF NOT EXISTS filing_rule (
  id TEXT PRIMARY KEY,
  rule_set_id TEXT NOT NULL REFERENCES filing_rule_set(id),
  filing_key TEXT NOT NULL,
  conditional INTEGER NOT NULL DEFAULT 0 CHECK (conditional IN (0,1)),
  title TEXT NOT NULL,
  trigger TEXT NOT NULL CHECK (trigger IN ('incorporation','fiscal_year_end','change_event','distribution','closing','counsel_to_confirm')),
  offset_days INTEGER,
  offset_months INTEGER,
  authority TEXT NOT NULL,
  guidance_key TEXT NOT NULL,
  created_at TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (rule_set_id, filing_key),
  CHECK (offset_days IS NULL OR offset_months IS NULL)
) STRICT;
DROP TRIGGER IF EXISTS trg_filing_rule_no_delete;
CREATE TRIGGER trg_filing_rule_no_delete BEFORE DELETE ON filing_rule
BEGIN SELECT RAISE(ABORT, 'FILING_RULE_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS filing_obligation (
  id TEXT PRIMARY KEY,
  spv_id TEXT NOT NULL,
  rule_set_id TEXT NOT NULL REFERENCES filing_rule_set(id),
  filing_rule_id TEXT NOT NULL REFERENCES filing_rule(id),
  period_key TEXT NOT NULL,
  due_at TEXT NOT NULL CHECK (due_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'),
  status TEXT NOT NULL CHECK (status IN ('upcoming','prepared','filed_offline','waived','overdue','superseded')),
  prepared_json TEXT CHECK (prepared_json IS NULL OR json_valid(prepared_json)),
  filed_reference TEXT,
  registry_company_key TEXT,
  filed_by TEXT,
  filed_at TEXT CHECK (filed_at IS NULL OR filed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  reason TEXT,
  generated_from_fact_id TEXT NOT NULL,
  superseded_by_id TEXT,
  created_at TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_at TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (spv_id, filing_rule_id, period_key, generated_from_fact_id)
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS ux_flo_live_period ON filing_obligation (spv_id, filing_rule_id, period_key) WHERE status <> 'superseded';
CREATE INDEX IF NOT EXISTS idx_flo_spv_due ON filing_obligation (spv_id, due_at);
DROP TRIGGER IF EXISTS trg_filing_obligation_no_delete;
CREATE TRIGGER trg_filing_obligation_no_delete BEFORE DELETE ON filing_obligation
BEGIN SELECT RAISE(ABORT, 'FILING_OBLIGATION_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_filing_obligation_terminal;
CREATE TRIGGER trg_filing_obligation_terminal BEFORE UPDATE ON filing_obligation
WHEN OLD.status IN ('filed_offline','waived','superseded') AND NEW.status IS NOT OLD.status
BEGIN SELECT RAISE(ABORT, 'FILING_ALREADY_FILED'); END;

CREATE TABLE IF NOT EXISTS vehicle_formation_fact (
  id TEXT PRIMARY KEY CHECK (id = 'vff_' || printf('%012d', seq)),
  seq INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id TEXT NOT NULL,
  formation_date TEXT NOT NULL CHECK (formation_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  fiscal_year_end TEXT NOT NULL CHECK (fiscal_year_end GLOB '[0-1][0-9]-[0-3][0-9]'),
  evidence_ref TEXT NOT NULL CHECK (length(trim(evidence_ref)) > 0),
  changed_at TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_formation_fact_no_update;
CREATE TRIGGER trg_vehicle_formation_fact_no_update BEFORE UPDATE ON vehicle_formation_fact
BEGIN SELECT RAISE(ABORT, 'VEHICLE_FORMATION_FACT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_formation_fact_no_delete;
CREATE TRIGGER trg_vehicle_formation_fact_no_delete BEFORE DELETE ON vehicle_formation_fact
BEGIN SELECT RAISE(ABORT, 'VEHICLE_FORMATION_FACT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_formation_fact_fork;
CREATE TRIGGER trg_vehicle_formation_fact_fork BEFORE INSERT ON vehicle_formation_fact
WHEN NOT EXISTS (SELECT 1 FROM vehicle_formation_fact WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_formation_fact ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_FORMATION_FACT_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_vff_spv ON vehicle_formation_fact (spv_id, seq);
