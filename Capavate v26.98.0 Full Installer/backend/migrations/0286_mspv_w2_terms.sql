-- MSPV Wave 2 · W2-09 · vehicle term and administration cycle milestones (G5).
-- One chained, append-only table. Every milestone of a vehicle's investment
-- term and administration cycle is one row; the snapshot of the values in force
-- when the milestone was written is frozen in snapshot_json. Platform
-- configuration keys are seeded at boot, never here.
CREATE TABLE IF NOT EXISTS vehicle_term_milestone (
  id            TEXT PRIMARY KEY CHECK (id = 'vtm_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id                        TEXT NOT NULL,
  kind                          TEXT NOT NULL CHECK (kind IN ('term_start','term_end_declared','extension_option_window','extension_exercised','term_end','wind_down_started','admin_term_start','admin_term_declared','admin_term_notice','admin_term_decision','admin_term_end','handover_exported')),
  cycle                         INTEGER NOT NULL DEFAULT 1 CHECK (cycle >= 1),
  snapshot_json                 TEXT NOT NULL CHECK (json_valid(snapshot_json)),
  decision                      TEXT CHECK (decision IS NULL OR decision IN ('renew','in_house','handover')),
  effective_at                  TEXT NOT NULL CHECK (effective_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'),
  actor                         TEXT NOT NULL,
  reason                        TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  evidence_document_instance_id TEXT,
  dedupe_key                    TEXT NOT NULL,
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64),
  UNIQUE (spv_id, dedupe_key)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_term_milestone_no_update;
CREATE TRIGGER trg_vehicle_term_milestone_no_update BEFORE UPDATE ON vehicle_term_milestone
BEGIN SELECT RAISE(ABORT, 'VEHICLE_TERM_MILESTONE_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_term_milestone_no_delete;
CREATE TRIGGER trg_vehicle_term_milestone_no_delete BEFORE DELETE ON vehicle_term_milestone
BEGIN SELECT RAISE(ABORT, 'VEHICLE_TERM_MILESTONE_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_term_milestone_fork;
CREATE TRIGGER trg_vehicle_term_milestone_fork BEFORE INSERT ON vehicle_term_milestone
WHEN NOT EXISTS (SELECT 1 FROM vehicle_term_milestone WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_term_milestone ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_TERM_MILESTONE_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_vtm_spv ON vehicle_term_milestone (spv_id, seq);
