-- MSPV Wave 3 · 0296. Generated from mspv/preflight/wave3/WAVE3_DDL.md (approved) by mspv/tools/expand_ddl.py; do not hand-edit.

-- append-only lifecycle (CHAIN rows are immutable): every change to a preparation is a NEW row carrying the lineage's root_id
-- (the first row's id; equal to its own id on the first row); the current state of a lineage is its row with the highest seq;
-- dispositions and evaluations reference the root_id, so they survive every later snapshot. One lineage per vehicle may be
-- current and not completed or abandoned (store rule, asserted on prepare: WIND_DOWN_ALREADY_PREPARED).
CREATE TABLE IF NOT EXISTS wind_down_preparation (
  id            TEXT PRIMARY KEY CHECK (id = 'wdp_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id          TEXT NOT NULL,
  root_id         TEXT NOT NULL,                     -- lineage root: 'wdp_…' of the first row (self on the first row; the store checks it exists and belongs to spv_id)
  state           TEXT NOT NULL CHECK (state IN ('prepared','completed','abandoned')),
  charges_created_json TEXT NOT NULL CHECK (json_valid(charges_created_json)),
  documents_json  TEXT NOT NULL CHECK (json_valid(documents_json)),   -- [{ kind, instanceId|null, state: 'generated'|'awaiting_counsel_file' }]
  threshold_minor INTEGER, threshold_currency TEXT,
  accounts_complete_declared_by TEXT, accounts_complete_declared_at TEXT,   -- the sponsor's declaration that every vehicle bank account is known to the platform (LD-W3-10); set on a new snapshot row
  completed_evaluation_id TEXT,   -- the evaluation whose commit archived the vehicle (same transaction, LD-W3-10); set on the 'completed' snapshot row
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64),
  CHECK ((state = 'completed') = (completed_evaluation_id IS NOT NULL))
) STRICT;
DROP TRIGGER IF EXISTS trg_wind_down_preparation_no_update;
CREATE TRIGGER trg_wind_down_preparation_no_update BEFORE UPDATE ON wind_down_preparation
BEGIN SELECT RAISE(ABORT, 'WIND_DOWN_PREPARATION_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_wind_down_preparation_no_delete;
CREATE TRIGGER trg_wind_down_preparation_no_delete BEFORE DELETE ON wind_down_preparation
BEGIN SELECT RAISE(ABORT, 'WIND_DOWN_PREPARATION_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_wind_down_preparation_fork;
CREATE TRIGGER trg_wind_down_preparation_fork BEFORE INSERT ON wind_down_preparation
WHEN NOT EXISTS (SELECT 1 FROM wind_down_preparation WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM wind_down_preparation ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'WIND_DOWN_PREPARATION_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_wdp_spv ON wind_down_preparation (spv_id, seq);
CREATE INDEX IF NOT EXISTS idx_wdp_root ON wind_down_preparation (root_id, seq);
-- snapshots: prepare → row 1 (root, 'prepared'); accounts-complete → row 2 (declaration fields, 'prepared'); complete → final row ('completed',
-- completed_evaluation_id) in the archive transaction; abandon → row ('abandoned'); each later row copies the previous row's other fields

CREATE TABLE IF NOT EXISTS wind_down_account_disposition (
  id              TEXT PRIMARY KEY,
  spv_id          TEXT NOT NULL,
  preparation_root_id TEXT NOT NULL REFERENCES wind_down_preparation(id),   -- the lineage root row
  bank_detail_id  TEXT NOT NULL,                     -- a vehicle bank_detail row (active or superseded)
  kind            TEXT NOT NULL CHECK (kind IN ('closed_zero','transferred_out')),
  evidence_ref    TEXT NOT NULL,
  reason          TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  recorded_by     TEXT NOT NULL, recorded_at TEXT NOT NULL,
  UNIQUE (preparation_root_id, bank_detail_id)
) STRICT;
DROP TRIGGER IF EXISTS trg_wind_down_account_disposition_no_update;
CREATE TRIGGER trg_wind_down_account_disposition_no_update BEFORE UPDATE ON wind_down_account_disposition
BEGIN SELECT RAISE(ABORT, 'WIND_DOWN_ACCOUNT_DISPOSITION_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_wind_down_account_disposition_no_delete;
CREATE TRIGGER trg_wind_down_account_disposition_no_delete BEFORE DELETE ON wind_down_account_disposition
BEGIN SELECT RAISE(ABORT, 'WIND_DOWN_ACCOUNT_DISPOSITION_NO_DELETE'); END;
-- an account with a disposition needs no covering statement; the evaluator lists it as 'disposed' with the evidence reference

CREATE TABLE IF NOT EXISTS wind_down_evaluation (
  id              TEXT PRIMARY KEY,
  spv_id          TEXT NOT NULL,
  preparation_root_id TEXT NOT NULL REFERENCES wind_down_preparation(id),   -- the lineage root row
  evaluated_at    TEXT NOT NULL,
  evaluated_by    TEXT NOT NULL,                     -- actor or job name
  items_json      TEXT NOT NULL CHECK (json_valid(items_json)),   -- [{ key, state: 'clear'|'blocking'|'unavailable', sourceRefs, detail }]; unavailable counts as not ready
  ready           INTEGER NOT NULL CHECK (ready IN (0,1))
) STRICT;
DROP TRIGGER IF EXISTS trg_wind_down_evaluation_no_update;
CREATE TRIGGER trg_wind_down_evaluation_no_update BEFORE UPDATE ON wind_down_evaluation
BEGIN SELECT RAISE(ABORT, 'WIND_DOWN_EVALUATION_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_wind_down_evaluation_no_delete;
CREATE TRIGGER trg_wind_down_evaluation_no_delete BEFORE DELETE ON wind_down_evaluation
BEGIN SELECT RAISE(ABORT, 'WIND_DOWN_EVALUATION_NO_DELETE'); END;
CREATE INDEX IF NOT EXISTS idx_wde_spv ON wind_down_evaluation (spv_id, evaluated_at);
