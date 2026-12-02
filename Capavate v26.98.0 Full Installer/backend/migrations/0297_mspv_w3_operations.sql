-- MSPV Wave 3 · 0297. Generated from mspv/preflight/wave3/WAVE3_DDL.md (approved) by mspv/tools/expand_ddl.py; do not hand-edit.

CREATE TABLE IF NOT EXISTS scheduler_run (
  id              TEXT PRIMARY KEY,
  job             TEXT NOT NULL,
  started_at      TEXT NOT NULL, ended_at TEXT,
  outcome         TEXT CHECK (outcome IS NULL OR outcome IN ('ok','failed','skipped_off')),
  summary         TEXT,
  error           TEXT,
  counts_json     TEXT CHECK (counts_json IS NULL OR json_valid(counts_json)),
  instrumented    INTEGER NOT NULL CHECK (instrumented IN (0,1)),   -- 1 when the job reported per-vehicle task timings (LD-W3-11)
  triggered_by    TEXT NOT NULL CHECK (triggered_by IN ('schedule','on_demand'))
) STRICT;
DROP TRIGGER IF EXISTS trg_scheduler_run_no_delete;
CREATE TRIGGER trg_scheduler_run_no_delete BEFORE DELETE ON scheduler_run
BEGIN SELECT RAISE(ABORT, 'SCHEDULER_RUN_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_sr_close_once;
CREATE TRIGGER trg_sr_close_once BEFORE UPDATE ON scheduler_run
WHEN OLD.ended_at IS NOT NULL OR NEW.job IS NOT OLD.job OR NEW.started_at IS NOT OLD.started_at OR NEW.triggered_by IS NOT OLD.triggered_by
BEGIN SELECT RAISE(ABORT, 'SCHEDULER_RUN_CLOSED'); END;
CREATE INDEX IF NOT EXISTS idx_sr_job ON scheduler_run (job, started_at);

CREATE TABLE IF NOT EXISTS vehicle_task_time (
  id              TEXT PRIMARY KEY,
  spv_id          TEXT NOT NULL,
  run_id          TEXT NOT NULL REFERENCES scheduler_run(id),
  task            TEXT NOT NULL,
  started_at      TEXT NOT NULL, ended_at TEXT NOT NULL,
  duration_ms     INTEGER NOT NULL CHECK (duration_ms >= 0),
  outcome         TEXT NOT NULL CHECK (outcome IN ('ok','failed'))
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_task_time_no_update;
CREATE TRIGGER trg_vehicle_task_time_no_update BEFORE UPDATE ON vehicle_task_time
BEGIN SELECT RAISE(ABORT, 'VEHICLE_TASK_TIME_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_task_time_no_delete;
CREATE TRIGGER trg_vehicle_task_time_no_delete BEFORE DELETE ON vehicle_task_time
BEGIN SELECT RAISE(ABORT, 'VEHICLE_TASK_TIME_NO_DELETE'); END;
CREATE INDEX IF NOT EXISTS idx_vtt_spv ON vehicle_task_time (spv_id, started_at);

CREATE TABLE IF NOT EXISTS vehicle_operations_setting (
  spv_id          TEXT PRIMARY KEY,
  hourly_cost_minor INTEGER CHECK (hourly_cost_minor IS NULL OR hourly_cost_minor >= 0),
  currency        TEXT CHECK (currency IS NULL OR length(currency) = 3),
  hours_budget    INTEGER CHECK (hours_budget IS NULL OR hours_budget >= 0),
  updated_at      TEXT NOT NULL, updated_by TEXT NOT NULL,
  CHECK ((hourly_cost_minor IS NULL) = (currency IS NULL))
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_operations_setting_no_delete;
CREATE TRIGGER trg_vehicle_operations_setting_no_delete BEFORE DELETE ON vehicle_operations_setting
BEGIN SELECT RAISE(ABORT, 'VEHICLE_OPERATIONS_SETTING_NO_DELETE'); END;
