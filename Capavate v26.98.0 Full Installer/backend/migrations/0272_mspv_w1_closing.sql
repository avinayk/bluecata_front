-- MSPV Wave 1 · W1-13 · migration 0272: vehicle closings, chained register entries and officers.
-- Copied from mspv/preflight/wave1/WAVE1_DDL.md (version 4.2); the CHAIN macro is expanded as that file defines it. No platform_config rows here.

CREATE TABLE IF NOT EXISTS vehicle_closing (
  id                               TEXT PRIMARY KEY CHECK (id GLOB 'vcl_*'),
  spv_id                           TEXT NOT NULL,
  closing_number                   INTEGER NOT NULL CHECK (closing_number > 0),
  scheduled_closing_date           TEXT NOT NULL CHECK (scheduled_closing_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  status                           TEXT NOT NULL CHECK (status IN ('open','ready','closed','cancelled')),
  evaluated_json                   TEXT CHECK (evaluated_json IS NULL OR json_valid(evaluated_json)),
  evaluated_at                     TEXT,
  closed_at                        TEXT,
  closed_by                        TEXT,
  resolutions_document_instance_id TEXT,
  memorandum_document_instance_id  TEXT,
  created_at                       TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by                       TEXT NOT NULL,
  UNIQUE (spv_id, closing_number)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_closing_closed_immutable;
CREATE TRIGGER trg_vehicle_closing_closed_immutable BEFORE UPDATE ON vehicle_closing
WHEN OLD.status = 'closed'
BEGIN SELECT RAISE(ABORT, 'VEHICLE_CLOSING_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_closing_no_delete;
CREATE TRIGGER trg_vehicle_closing_no_delete BEFORE DELETE ON vehicle_closing
BEGIN SELECT RAISE(ABORT, 'VEHICLE_CLOSING_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS vehicle_register_entry (
  id            TEXT PRIMARY KEY CHECK (id = 'vre_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id            TEXT NOT NULL,
  register          TEXT NOT NULL CHECK (register IN ('securities','directors','officers','transparency','members')),
  subject_kind      TEXT NOT NULL CHECK (subject_kind IN ('investor','entity','person','vehicle')),
  subject_id        TEXT NOT NULL,
  entry_json        TEXT NOT NULL CHECK (json_valid(entry_json)),
  effective_at      TEXT NOT NULL CHECK (effective_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  source_closing_id TEXT,
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_register_entry_no_update;
CREATE TRIGGER trg_vehicle_register_entry_no_update BEFORE UPDATE ON vehicle_register_entry
BEGIN SELECT RAISE(ABORT, 'REGISTER_ENTRY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_register_entry_no_delete;
CREATE TRIGGER trg_vehicle_register_entry_no_delete BEFORE DELETE ON vehicle_register_entry
BEGIN SELECT RAISE(ABORT, 'REGISTER_ENTRY_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_register_entry_fork;
CREATE TRIGGER trg_vehicle_register_entry_fork BEFORE INSERT ON vehicle_register_entry
WHEN NOT EXISTS (SELECT 1 FROM vehicle_register_entry WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_register_entry ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'REGISTER_ENTRY_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_vehicle_register_entry_vehicle ON vehicle_register_entry (spv_id, register, seq);

CREATE TABLE IF NOT EXISTS vehicle_officer (
  id                            TEXT PRIMARY KEY CHECK (id GLOB 'vof_*'),
  spv_id                        TEXT NOT NULL,
  role                          TEXT NOT NULL CHECK (role IN ('director','officer','secretary','general_partner')),
  person_name                   TEXT NOT NULL,
  user_id                       TEXT,
  party_kind                    TEXT NOT NULL CHECK (party_kind IN ('administrator_of_record','named_person')),
  appointed_at                  TEXT NOT NULL CHECK (appointed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  resigned_at                   TEXT,
  evidence_document_instance_id TEXT,
  created_by                    TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS idx_vehicle_officer_vehicle ON vehicle_officer (spv_id, role) WHERE resigned_at IS NULL;
DROP TRIGGER IF EXISTS trg_vehicle_officer_no_delete;
CREATE TRIGGER trg_vehicle_officer_no_delete BEFORE DELETE ON vehicle_officer
BEGIN SELECT RAISE(ABORT, 'VEHICLE_OFFICER_NO_DELETE'); END;
