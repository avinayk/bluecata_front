-- MSPV Wave 2 · W2-12 (group G3) · named administrator appointments.
-- One accepted and at most one pending appointment per vehicle (two partial unique indexes). Every transition is
-- written through the appointment store and mirrored in the chained history table below. Cancelling, declining or
-- expiring a pending offer never touches the spv columns.

CREATE TABLE IF NOT EXISTS vehicle_administrator_appointment (
  id                    TEXT PRIMARY KEY,
  spv_id                TEXT NOT NULL,
  appointing_partner_id TEXT NOT NULL,
  appointed_partner_id  TEXT NOT NULL,
  scope_json            TEXT NOT NULL CHECK (json_valid(scope_json)),
  status                TEXT NOT NULL CHECK (status IN ('pending','accepted','declined','revoked','expired')),
  token_hash            TEXT NOT NULL CHECK (length(token_hash) = 64),
  expires_at            TEXT NOT NULL CHECK (expires_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  accepted_by           TEXT,
  accepted_at           TEXT CHECK (accepted_at IS NULL OR accepted_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  agreement_version     TEXT,
  revoked_by            TEXT,
  revoked_at            TEXT CHECK (revoked_at IS NULL OR revoked_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by            TEXT NOT NULL,
  created_at            TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_at            TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  reason                TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  CHECK (appointing_partner_id <> appointed_partner_id)
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS ux_vaa_one_accepted ON vehicle_administrator_appointment (spv_id) WHERE status = 'accepted';
CREATE UNIQUE INDEX IF NOT EXISTS ux_vaa_one_pending  ON vehicle_administrator_appointment (spv_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_vaa_appointed ON vehicle_administrator_appointment (appointed_partner_id, status);

DROP TRIGGER IF EXISTS trg_vehicle_administrator_appointment_no_delete;
CREATE TRIGGER trg_vehicle_administrator_appointment_no_delete BEFORE DELETE ON vehicle_administrator_appointment
BEGIN SELECT RAISE(ABORT, 'VEHICLE_ADMINISTRATOR_APPOINTMENT_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS vehicle_administrator_appointment_history (
  id            TEXT PRIMARY KEY CHECK (id = 'vah_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  appointment_id   TEXT NOT NULL,
  spv_id           TEXT NOT NULL,
  from_status      TEXT,
  to_status        TEXT NOT NULL,
  actor_user_id    TEXT NOT NULL,
  actor_partner_id TEXT NOT NULL,
  detail_json      TEXT CHECK (detail_json IS NULL OR json_valid(detail_json)),
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_administrator_appointment_history_no_update;
CREATE TRIGGER trg_vehicle_administrator_appointment_history_no_update BEFORE UPDATE ON vehicle_administrator_appointment_history
BEGIN SELECT RAISE(ABORT, 'VEHICLE_ADMINISTRATOR_APPOINTMENT_HISTORY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_administrator_appointment_history_no_delete;
CREATE TRIGGER trg_vehicle_administrator_appointment_history_no_delete BEFORE DELETE ON vehicle_administrator_appointment_history
BEGIN SELECT RAISE(ABORT, 'VEHICLE_ADMINISTRATOR_APPOINTMENT_HISTORY_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_administrator_appointment_history_fork;
CREATE TRIGGER trg_vehicle_administrator_appointment_history_fork BEFORE INSERT ON vehicle_administrator_appointment_history
WHEN NOT EXISTS (SELECT 1 FROM vehicle_administrator_appointment_history WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_administrator_appointment_history ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_ADMINISTRATOR_APPOINTMENT_HISTORY_FORK'); END;
