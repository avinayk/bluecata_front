-- MSPV Wave 3 · 0292_mspv_w3_waterfall. Generated from mspv/preflight/wave3/WAVE3_DDL.md (approved) by mspv/tools/expand_ddl.py; do not hand-edit.

ALTER TABLE spv ADD COLUMN waterfall_version TEXT CHECK (waterfall_version IS NULL OR waterfall_version IN ('v2'));
-- NULL = v1 for every existing vehicle; set to 'v2' by managed activation (no recorded distribution) or by ratification (LD-W3-03)
ALTER TABLE spv_distribution ADD COLUMN waterfall_version TEXT CHECK (waterfall_version IS NULL OR waterfall_version IN ('v1','v2'));
ALTER TABLE spv_distribution ADD COLUMN sequence_json TEXT CHECK (sequence_json IS NULL OR json_valid(sequence_json));
ALTER TABLE spv_distribution ADD COLUMN dividend_designation TEXT CHECK (dividend_designation IS NULL OR dividend_designation IN ('capital','eligible','non_eligible'));
ALTER TABLE spv_distribution ADD COLUMN record_date TEXT CHECK (record_date IS NULL OR record_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*');
ALTER TABLE spv_distribution ADD COLUMN readiness_evaluation_id TEXT;
-- existing rows keep NULL = v1 (read as v1 everywhere; never rewritten). Hash image rule (versioned): a row with waterfall_version NULL or 'v1' hashes the existing
-- chain() body exactly as today (spvEngineStore.ts:445-451: sha256 of prev plus JSON.stringify(body, sortedTopLevelKeys); existing rows verify unchanged);
-- a 'v2' row's body gains the top-level scalar keys waterfallVersion, recordDate, dividendDesignation, sequenceJson (string), readinessEvaluationId, hashed by the same sorted-key replacer (hook H6).
-- The spv_distribution entry of auditChainVerifier gains the version-aware image (lead, Phase 0) and the historical chain verification test covers both shapes.

CREATE TABLE IF NOT EXISTS distribution_readiness_evaluation (
  id              TEXT PRIMARY KEY,
  spv_id          TEXT NOT NULL,
  evaluated_at    TEXT NOT NULL CHECK (evaluated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  evaluated_by    TEXT NOT NULL,
  inputs_json     TEXT NOT NULL CHECK (json_valid(inputs_json)),   -- gross, currency, record date, designation, resolution instance id, the resolved terms snapshot { hurdleFraction, catchUpMode, catchUpFraction, compounding, convention, configVersion }, inputsFingerprint
  items_json      TEXT NOT NULL CHECK (json_valid(items_json)),    -- [{ key: record_date|single_class|resolution|terms|payment_file|rescreen, state: clear|blocking|recorded, sourceRefs, detail }]
  ready           INTEGER NOT NULL CHECK (ready IN (0,1)),
  distribution_id TEXT,                                            -- set by v2InTransaction when the distribution row is written (same transaction); NULL on a refused evaluation
  rescreen_outcomes_json TEXT CHECK (rescreen_outcomes_json IS NULL OR json_valid(rescreen_outcomes_json))   -- written once after commit
) STRICT;
DROP TRIGGER IF EXISTS trg_distribution_readiness_evaluation_no_delete;
CREATE TRIGGER trg_distribution_readiness_evaluation_no_delete BEFORE DELETE ON distribution_readiness_evaluation
BEGIN SELECT RAISE(ABORT, 'DISTRIBUTION_READINESS_EVALUATION_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_dre_limited_update;
CREATE TRIGGER trg_dre_limited_update BEFORE UPDATE ON distribution_readiness_evaluation
WHEN NEW.spv_id IS NOT OLD.spv_id OR NEW.evaluated_at IS NOT OLD.evaluated_at OR NEW.evaluated_by IS NOT OLD.evaluated_by
  OR NEW.inputs_json IS NOT OLD.inputs_json OR NEW.items_json IS NOT OLD.items_json OR NEW.ready IS NOT OLD.ready
  OR (OLD.distribution_id IS NOT NULL AND NEW.distribution_id IS NOT OLD.distribution_id)
  OR (OLD.rescreen_outcomes_json IS NOT NULL AND NEW.rescreen_outcomes_json IS NOT OLD.rescreen_outcomes_json)
BEGIN SELECT RAISE(ABORT, 'DISTRIBUTION_READINESS_EVALUATION_IMMUTABLE'); END;
-- permitted: distribution_id NULL → value once; rescreen_outcomes_json NULL → value once
CREATE INDEX IF NOT EXISTS idx_dre_spv ON distribution_readiness_evaluation (spv_id, evaluated_at);

CREATE TABLE IF NOT EXISTS vehicle_waterfall_ratification (
  id            TEXT PRIMARY KEY CHECK (id = 'vwr_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id          TEXT NOT NULL,
  from_version    TEXT NOT NULL CHECK (from_version IN ('v1')),
  to_version      TEXT NOT NULL CHECK (to_version IN ('v2')),
  distributions_at_ratification INTEGER NOT NULL CHECK (distributions_at_ratification = 0),
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_waterfall_ratification_no_update;
CREATE TRIGGER trg_vehicle_waterfall_ratification_no_update BEFORE UPDATE ON vehicle_waterfall_ratification
BEGIN SELECT RAISE(ABORT, 'VEHICLE_WATERFALL_RATIFICATION_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_waterfall_ratification_no_delete;
CREATE TRIGGER trg_vehicle_waterfall_ratification_no_delete BEFORE DELETE ON vehicle_waterfall_ratification
BEGIN SELECT RAISE(ABORT, 'VEHICLE_WATERFALL_RATIFICATION_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_waterfall_ratification_fork;
CREATE TRIGGER trg_vehicle_waterfall_ratification_fork BEFORE INSERT ON vehicle_waterfall_ratification
WHEN NOT EXISTS (SELECT 1 FROM vehicle_waterfall_ratification WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_waterfall_ratification ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_WATERFALL_RATIFICATION_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_vwr_spv ON vehicle_waterfall_ratification (spv_id, seq);

CREATE TABLE IF NOT EXISTS distribution_sequence_rule (
  id              TEXT PRIMARY KEY,
  legal_form      TEXT NOT NULL,                     -- engine key: ontario_corporation, ontario_lp, delaware_llc, delaware_lp
  version         INTEGER NOT NULL CHECK (version > 0),
  sequence_json   TEXT NOT NULL CHECK (json_valid(sequence_json)),   -- { steps: [{ key, label_guidance_key, requires: 'cda_election'|null }], requires_resolution: true|false }
  status          TEXT NOT NULL CHECK (status IN ('draft','approved','retired')),
  counsel_reference TEXT,
  approved_by     TEXT,
  approved_at     TEXT,
  created_at      TEXT NOT NULL,
  created_by      TEXT NOT NULL,
  UNIQUE (legal_form, version),
  CHECK (status <> 'approved' OR (counsel_reference IS NOT NULL AND approved_by IS NOT NULL AND approved_at IS NOT NULL)),   -- a retired row keeps whatever it had: approval fields when it was approved, NULL when it was retired from draft
  CHECK (status <> 'draft' OR (counsel_reference IS NULL AND approved_by IS NULL AND approved_at IS NULL))
) STRICT;
DROP TRIGGER IF EXISTS trg_distribution_sequence_rule_no_delete;
CREATE TRIGGER trg_distribution_sequence_rule_no_delete BEFORE DELETE ON distribution_sequence_rule
BEGIN SELECT RAISE(ABORT, 'DISTRIBUTION_SEQUENCE_RULE_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_dsr_status_only;
CREATE TRIGGER trg_dsr_status_only BEFORE UPDATE ON distribution_sequence_rule
WHEN NEW.legal_form IS NOT OLD.legal_form OR NEW.version IS NOT OLD.version OR (OLD.status <> 'draft' AND NEW.sequence_json IS NOT OLD.sequence_json)
  OR (OLD.status <> 'draft' AND (NEW.counsel_reference IS NOT OLD.counsel_reference OR NEW.approved_by IS NOT OLD.approved_by OR NEW.approved_at IS NOT OLD.approved_at))
  OR (OLD.status = 'approved' AND NEW.status = 'draft') OR (OLD.status = 'retired' AND NEW.status <> 'retired')
BEGIN SELECT RAISE(ABORT, 'DISTRIBUTION_SEQUENCE_RULE_CONTENT_IMMUTABLE'); END;
-- a draft's content may be edited; approval freezes content and the approval fields (a retired row keeps its counsel evidence); approved → retired only; a new version is a new row

CREATE TABLE IF NOT EXISTS capital_dividend_election (
  id              TEXT PRIMARY KEY,
  spv_id          TEXT NOT NULL,
  distribution_id TEXT,                              -- set once, in the distribution transaction that consumes the election (LD-W3-05 c)
  amount_minor    INTEGER NOT NULL CHECK (amount_minor > 0),
  currency        TEXT NOT NULL CHECK (length(currency) = 3),
  dividend_date   TEXT NOT NULL CHECK (dividend_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'),
  prepared_json   TEXT NOT NULL CHECK (json_valid(prepared_json)),
  status          TEXT NOT NULL CHECK (status IN ('prepared','filed_offline')),
  filed_offline_at TEXT CHECK (filed_offline_at IS NULL OR filed_offline_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  filed_reference TEXT,
  filed_by        TEXT,
  prepared_by     TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  CHECK ((status = 'filed_offline') = (filed_offline_at IS NOT NULL AND filed_reference IS NOT NULL AND filed_by IS NOT NULL))
) STRICT;
DROP TRIGGER IF EXISTS trg_capital_dividend_election_no_delete;
CREATE TRIGGER trg_capital_dividend_election_no_delete BEFORE DELETE ON capital_dividend_election
BEGIN SELECT RAISE(ABORT, 'CAPITAL_DIVIDEND_ELECTION_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_cde_limited_update;
CREATE TRIGGER trg_cde_limited_update BEFORE UPDATE ON capital_dividend_election
WHEN NEW.spv_id IS NOT OLD.spv_id OR NEW.amount_minor IS NOT OLD.amount_minor OR NEW.currency IS NOT OLD.currency
  OR NEW.dividend_date IS NOT OLD.dividend_date OR NEW.prepared_json IS NOT OLD.prepared_json OR NEW.prepared_by IS NOT OLD.prepared_by OR NEW.created_at IS NOT OLD.created_at
  OR (OLD.distribution_id IS NOT NULL AND NEW.distribution_id IS NOT OLD.distribution_id)
  OR (OLD.status = 'filed_offline' AND (NEW.status IS NOT OLD.status OR NEW.filed_offline_at IS NOT OLD.filed_offline_at OR NEW.filed_reference IS NOT OLD.filed_reference OR NEW.filed_by IS NOT OLD.filed_by))
  OR (NEW.distribution_id IS NOT NULL AND OLD.distribution_id IS NULL AND NEW.status <> 'filed_offline')
BEGIN SELECT RAISE(ABORT, 'CAPITAL_DIVIDEND_ELECTION_CONTENT_IMMUTABLE'); END;
-- permitted changes: prepared → filed_offline (sets the three filing fields once); distribution_id NULL → value once, only on a filed row
CREATE UNIQUE INDEX IF NOT EXISTS ux_cde_distribution ON capital_dividend_election (distribution_id) WHERE distribution_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cde_spv ON capital_dividend_election (spv_id, created_at);
