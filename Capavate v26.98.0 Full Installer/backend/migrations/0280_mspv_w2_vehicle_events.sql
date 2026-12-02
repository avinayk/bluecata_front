-- MSPV Wave 2 · Phase 0 (lead) · migration 0280: vehicle event outbox, fan-out, delivery, conversion projection,
-- issuer position and the ledger harvest cursors. Copied from mspv/preflight/wave2/WAVE2_DDL.md (version 3.8).
-- Re-apply safe: IF NOT EXISTS, DROP TRIGGER then CREATE TRIGGER, INSERT OR IGNORE on fixed keys. No platform_config rows here.

CREATE TABLE IF NOT EXISTS vehicle_event_outbox (
  id                TEXT PRIMARY KEY,
  event_type        TEXT NOT NULL CHECK (event_type IN ('round_priced','round_closed','conversion_applied','cap_table_changed','report_published','company_update_published')),
  issuer_company_id TEXT NOT NULL,
  round_id          TEXT,
  subject_ref       TEXT NOT NULL,
  payload_json      TEXT NOT NULL CHECK (json_valid(payload_json)),
  source_tx_ref     TEXT NOT NULL,
  created_at        TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (event_type, source_tx_ref)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_veo_issuer ON vehicle_event_outbox (issuer_company_id, created_at);
DROP TRIGGER IF EXISTS trg_vehicle_event_outbox_no_update;
CREATE TRIGGER trg_vehicle_event_outbox_no_update BEFORE UPDATE ON vehicle_event_outbox
BEGIN SELECT RAISE(ABORT, 'VEHICLE_EVENT_OUTBOX_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_event_outbox_no_delete;
CREATE TRIGGER trg_vehicle_event_outbox_no_delete BEFORE DELETE ON vehicle_event_outbox
BEGIN SELECT RAISE(ABORT, 'VEHICLE_EVENT_OUTBOX_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS vehicle_event_fanout (
  outbox_id      TEXT PRIMARY KEY REFERENCES vehicle_event_outbox(id),
  fanned_out_at  TEXT NOT NULL CHECK (fanned_out_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  vehicle_count  INTEGER NOT NULL CHECK (vehicle_count >= 0)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_event_fanout_no_update;
CREATE TRIGGER trg_vehicle_event_fanout_no_update BEFORE UPDATE ON vehicle_event_fanout
BEGIN SELECT RAISE(ABORT, 'VEHICLE_EVENT_FANOUT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_event_fanout_no_delete;
CREATE TRIGGER trg_vehicle_event_fanout_no_delete BEFORE DELETE ON vehicle_event_fanout
BEGIN SELECT RAISE(ABORT, 'VEHICLE_EVENT_FANOUT_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS vehicle_event_delivery (
  id            TEXT PRIMARY KEY,
  consumer_key  TEXT NOT NULL,
  outbox_id     TEXT NOT NULL REFERENCES vehicle_event_outbox(id),
  vehicle_id    TEXT NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('pending','delivered','failed')),
  attempts      INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error    TEXT,
  delivered_at  TEXT CHECK (delivered_at IS NULL OR delivered_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  retry_reason  TEXT,
  created_at    TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_at    TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (consumer_key, outbox_id, vehicle_id)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_ved_pending ON vehicle_event_delivery (status, created_at);
DROP TRIGGER IF EXISTS trg_vehicle_event_delivery_no_delete;
CREATE TRIGGER trg_vehicle_event_delivery_no_delete BEFORE DELETE ON vehicle_event_delivery
BEGIN SELECT RAISE(ABORT, 'VEHICLE_EVENT_DELIVERY_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS vehicle_conversion_projection (
  id              TEXT PRIMARY KEY,
  spv_id          TEXT NOT NULL,
  deployment_id   TEXT NOT NULL,
  manifest_id     TEXT NOT NULL,
  source_seq      INTEGER NOT NULL,
  holder_id       TEXT NOT NULL,
  outbox_id       TEXT NOT NULL REFERENCES vehicle_event_outbox(id),
  shares_text     TEXT NOT NULL CHECK (shares_text GLOB '[0-9]*' AND shares_text NOT GLOB '*[^0-9]*'),
  price_exact     TEXT,
  currency        TEXT NOT NULL CHECK (length(currency) = 3),
  security_class  TEXT NOT NULL,
  applied_at      TEXT NOT NULL CHECK (applied_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (manifest_id, source_seq, holder_id)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_conversion_projection_no_update;
CREATE TRIGGER trg_vehicle_conversion_projection_no_update BEFORE UPDATE ON vehicle_conversion_projection
BEGIN SELECT RAISE(ABORT, 'VEHICLE_CONVERSION_PROJECTION_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_conversion_projection_no_delete;
CREATE TRIGGER trg_vehicle_conversion_projection_no_delete BEFORE DELETE ON vehicle_conversion_projection
BEGIN SELECT RAISE(ABORT, 'VEHICLE_CONVERSION_PROJECTION_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS vehicle_issuer_position (
  id                 TEXT PRIMARY KEY,
  spv_id             TEXT NOT NULL,
  company_id         TEXT NOT NULL,
  holder_identity    TEXT NOT NULL,
  instrument_class   TEXT NOT NULL,
  shares_text        TEXT NOT NULL CHECK (shares_text GLOB '[0-9]*' AND shares_text NOT GLOB '*[^0-9]*'),
  as_of_commit_id    TEXT NOT NULL,
  as_of_commit_seq   INTEGER NOT NULL,
  source             TEXT NOT NULL CHECK (source IN ('baseline','event')),
  outbox_id          TEXT REFERENCES vehicle_event_outbox(id),
  computed_at        TEXT NOT NULL CHECK (computed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  CHECK ((source = 'baseline') = (outbox_id IS NULL)),
  UNIQUE (spv_id, company_id, instrument_class, as_of_commit_id, as_of_commit_seq)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_vip_latest ON vehicle_issuer_position (spv_id, company_id, instrument_class, as_of_commit_seq);
DROP TRIGGER IF EXISTS trg_vehicle_issuer_position_no_update;
CREATE TRIGGER trg_vehicle_issuer_position_no_update BEFORE UPDATE ON vehicle_issuer_position
BEGIN SELECT RAISE(ABORT, 'VEHICLE_ISSUER_POSITION_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_issuer_position_no_delete;
CREATE TRIGGER trg_vehicle_issuer_position_no_delete BEFORE DELETE ON vehicle_issuer_position
BEGIN SELECT RAISE(ABORT, 'VEHICLE_ISSUER_POSITION_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS vehicle_event_harvest_cursor (
  source       TEXT PRIMARY KEY CHECK (source IN ('captable_commits','round_updates')),
  last_rowid   INTEGER NOT NULL CHECK (last_rowid >= 0),
  updated_at   TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*')
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_event_harvest_cursor_no_delete;
CREATE TRIGGER trg_vehicle_event_harvest_cursor_no_delete BEFORE DELETE ON vehicle_event_harvest_cursor
BEGIN SELECT RAISE(ABORT, 'VEHICLE_EVENT_HARVEST_CURSOR_NO_DELETE'); END;

-- The cursors start at the install-time maximum: history before Wave 2 is never replayed as events (A-W2-04-7).
-- Both source tables exist at this point: captable_commits (0007) and round_updates (bootstrap, server/db/connection.ts).
INSERT OR IGNORE INTO vehicle_event_harvest_cursor (source, last_rowid, updated_at)
  SELECT 'captable_commits', COALESCE(MAX(rowid), 0), strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM captable_commits;
INSERT OR IGNORE INTO vehicle_event_harvest_cursor (source, last_rowid, updated_at)
  SELECT 'round_updates', COALESCE(MAX(rowid), 0), strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM round_updates;
