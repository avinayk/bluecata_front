-- MSPV Wave 1 · W1-16 and W1-18 · migration 0270: vehicle time entries and learning progress.
-- Copied from mspv/preflight/wave1/WAVE1_DDL.md (version 4.2). No platform_config rows here: the keys are seeded at boot.

CREATE TABLE IF NOT EXISTS vehicle_time_entry (
  id              TEXT PRIMARY KEY CHECK (id GLOB 'vte_*'),
  spv_id          TEXT NOT NULL,
  user_id         TEXT NOT NULL,
  party_kind      TEXT NOT NULL CHECK (party_kind IN ('sponsor_partner','administrator','capavate_operations')),
  activity        TEXT NOT NULL CHECK (activity IN ('setup','onboarding','closing','filings','reporting','distribution','support','other')),
  minutes         INTEGER NOT NULL CHECK (minutes <> 0),
  reverses_id     TEXT,
  task_id         TEXT,
  note            TEXT,
  logged_for_date TEXT NOT NULL CHECK (logged_for_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  created_at      TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*')
) STRICT;
CREATE INDEX IF NOT EXISTS idx_vehicle_time_entry_vehicle ON vehicle_time_entry (spv_id, activity, logged_for_date);
CREATE UNIQUE INDEX IF NOT EXISTS uq_vehicle_time_entry_reversal ON vehicle_time_entry (reverses_id) WHERE reverses_id IS NOT NULL;
DROP TRIGGER IF EXISTS trg_vehicle_time_entry_no_update;
CREATE TRIGGER trg_vehicle_time_entry_no_update BEFORE UPDATE ON vehicle_time_entry
BEGIN SELECT RAISE(ABORT, 'TIME_ENTRY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_time_entry_no_delete;
CREATE TRIGGER trg_vehicle_time_entry_no_delete BEFORE DELETE ON vehicle_time_entry
BEGIN SELECT RAISE(ABORT, 'TIME_ENTRY_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS learning_progress (
  id           TEXT PRIMARY KEY CHECK (id GLOB 'lrn_*'),
  subject_kind TEXT NOT NULL CHECK (subject_kind IN ('partner_user','investor','founder')),
  subject_id   TEXT NOT NULL,
  path_key     TEXT NOT NULL,
  step_key     TEXT NOT NULL,
  completed_at TEXT NOT NULL CHECK (completed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (subject_kind, subject_id, path_key, step_key)
) STRICT;
DROP TRIGGER IF EXISTS trg_learning_progress_no_update;
CREATE TRIGGER trg_learning_progress_no_update BEFORE UPDATE ON learning_progress
BEGIN SELECT RAISE(ABORT, 'LEARNING_PROGRESS_IMMUTABLE'); END;
