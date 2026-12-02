CREATE TABLE IF NOT EXISTS minute_book_entry (
  id TEXT PRIMARY KEY CHECK (id = 'mbe_' || printf('%012d', seq)),
  seq INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id TEXT NOT NULL,
  sequence INTEGER NOT NULL CHECK (sequence > 0),
  kind TEXT NOT NULL CHECK (kind IN ('resolution','register_entry','executed_document','filing','appointment','officer','other')),
  document_instance_id TEXT,
  document_execution_id TEXT,
  register_entry_id TEXT,
  filing_obligation_id TEXT,
  source_ref TEXT NOT NULL,
  title TEXT NOT NULL,
  effective_at TEXT NOT NULL CHECK (effective_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'),
  changed_at TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash TEXT NOT NULL UNIQUE CHECK (length(hash) = 64),
  UNIQUE (spv_id, sequence),
  UNIQUE (spv_id, source_ref)
) STRICT;
DROP TRIGGER IF EXISTS trg_minute_book_entry_no_update;
CREATE TRIGGER trg_minute_book_entry_no_update BEFORE UPDATE ON minute_book_entry
BEGIN SELECT RAISE(ABORT, 'MINUTE_BOOK_ENTRY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_minute_book_entry_no_delete;
CREATE TRIGGER trg_minute_book_entry_no_delete BEFORE DELETE ON minute_book_entry
BEGIN SELECT RAISE(ABORT, 'MINUTE_BOOK_ENTRY_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_minute_book_entry_fork;
CREATE TRIGGER trg_minute_book_entry_fork BEFORE INSERT ON minute_book_entry
WHEN NOT EXISTS (SELECT 1 FROM minute_book_entry WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM minute_book_entry ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'MINUTE_BOOK_ENTRY_FORK'); END;

CREATE TABLE IF NOT EXISTS vehicle_export (
  id TEXT PRIMARY KEY CHECK (id = 'vex_' || printf('%012d', seq)),
  seq INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('minute_book','handover')),
  container TEXT NOT NULL CHECK (container = 'zip'),
  manifest_json TEXT NOT NULL CHECK (json_valid(manifest_json)),
  storage_key TEXT NOT NULL,
  bytes_sha256 TEXT NOT NULL CHECK (length(bytes_sha256) = 64),
  snapshot_at TEXT NOT NULL CHECK (snapshot_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  actor TEXT NOT NULL,
  changed_at TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_export_no_update;
CREATE TRIGGER trg_vehicle_export_no_update BEFORE UPDATE ON vehicle_export
BEGIN SELECT RAISE(ABORT, 'VEHICLE_EXPORT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_export_no_delete;
CREATE TRIGGER trg_vehicle_export_no_delete BEFORE DELETE ON vehicle_export
BEGIN SELECT RAISE(ABORT, 'VEHICLE_EXPORT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_export_fork;
CREATE TRIGGER trg_vehicle_export_fork BEFORE INSERT ON vehicle_export
WHEN NOT EXISTS (SELECT 1 FROM vehicle_export WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_export ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_EXPORT_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_vex_spv ON vehicle_export (spv_id, kind, seq);
