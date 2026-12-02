-- MSPV Wave 2 · Phase 0 (lead) · migration 0281: the vehicle notification feed (OD-W2-01, LD-W2-14).
-- Copied from mspv/preflight/wave2/WAVE2_DDL.md (version 3.8). Re-apply safe. No platform_config rows here.

CREATE TABLE IF NOT EXISTS vehicle_notification (
  id              TEXT PRIMARY KEY,
  spv_id          TEXT,
  company_id      TEXT,
  round_id        TEXT,
  audience        TEXT NOT NULL CHECK (audience IN ('sponsor','administrator','investor','founder')),
  recipient_kind  TEXT CHECK (recipient_kind IS NULL OR recipient_kind IN ('user','investor','partner')),
  recipient_id    TEXT,
  kind            TEXT NOT NULL CHECK (length(trim(kind)) > 0),
  payload_json    TEXT NOT NULL CHECK (json_valid(payload_json)),
  guidance_key    TEXT NOT NULL,
  source_type     TEXT NOT NULL,
  source_id       TEXT NOT NULL,
  created_at      TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  read_by_json    TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(read_by_json)),
  CHECK (spv_id IS NOT NULL OR company_id IS NOT NULL OR round_id IS NOT NULL),
  CHECK ((recipient_kind IS NULL) = (recipient_id IS NULL))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS ux_vnt_replay ON vehicle_notification
  (COALESCE(spv_id,''), COALESCE(company_id,''), COALESCE(round_id,''), audience, COALESCE(recipient_kind,''), COALESCE(recipient_id,''), source_type, source_id, kind);
CREATE INDEX IF NOT EXISTS idx_vnt_feed_spv ON vehicle_notification (spv_id, audience, created_at);
CREATE INDEX IF NOT EXISTS idx_vnt_feed_company ON vehicle_notification (company_id, audience, created_at);
DROP TRIGGER IF EXISTS trg_vehicle_notification_no_delete;
CREATE TRIGGER trg_vehicle_notification_no_delete BEFORE DELETE ON vehicle_notification
BEGIN SELECT RAISE(ABORT, 'VEHICLE_NOTIFICATION_NO_DELETE'); END;
-- read_by_json is the only column markRead updates; every other column is frozen by the store.
DROP TRIGGER IF EXISTS trg_vehicle_notification_frozen;
CREATE TRIGGER trg_vehicle_notification_frozen BEFORE UPDATE OF spv_id, company_id, round_id, audience, recipient_kind, recipient_id, kind, payload_json, guidance_key, source_type, source_id, created_at ON vehicle_notification
BEGIN SELECT RAISE(ABORT, 'VEHICLE_NOTIFICATION_IMMUTABLE'); END;
