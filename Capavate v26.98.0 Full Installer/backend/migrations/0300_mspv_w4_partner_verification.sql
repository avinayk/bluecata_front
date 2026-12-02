-- MSPV Wave 4 · 0300_mspv_w4_partner_verification. Generated from mspv/preflight/wave3/WAVE4_DDL.md (approved) by mspv/tools/expand_ddl.py; do not hand-edit.

CREATE TABLE IF NOT EXISTS partner_verification_provider (
  partner_id      TEXT PRIMARY KEY,
  provider_key    TEXT NOT NULL,
  version         INTEGER NOT NULL CHECK (version > 0),
  reason          TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  updated_at      TEXT NOT NULL, updated_by TEXT NOT NULL
) STRICT;
DROP TRIGGER IF EXISTS trg_partner_verification_provider_no_delete;
CREATE TRIGGER trg_partner_verification_provider_no_delete BEFORE DELETE ON partner_verification_provider
BEGIN SELECT RAISE(ABORT, 'PARTNER_VERIFICATION_PROVIDER_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_pvp_version_up;
CREATE TRIGGER trg_pvp_version_up BEFORE UPDATE ON partner_verification_provider
WHEN NEW.version <> OLD.version + 1 OR NEW.partner_id IS NOT OLD.partner_id
BEGIN SELECT RAISE(ABORT, 'PARTNER_VERIFICATION_PROVIDER_VERSION'); END;

CREATE TABLE IF NOT EXISTS partner_verification_provider_history (
  id            TEXT PRIMARY KEY CHECK (id = 'pvph_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  partner_id      TEXT NOT NULL,
  provider_key    TEXT NOT NULL,
  version         INTEGER NOT NULL,
  reason          TEXT NOT NULL,
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_partner_verification_provider_history_no_update;
CREATE TRIGGER trg_partner_verification_provider_history_no_update BEFORE UPDATE ON partner_verification_provider_history
BEGIN SELECT RAISE(ABORT, 'PARTNER_VERIFICATION_PROVIDER_HISTORY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_partner_verification_provider_history_no_delete;
CREATE TRIGGER trg_partner_verification_provider_history_no_delete BEFORE DELETE ON partner_verification_provider_history
BEGIN SELECT RAISE(ABORT, 'PARTNER_VERIFICATION_PROVIDER_HISTORY_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_partner_verification_provider_history_fork;
CREATE TRIGGER trg_partner_verification_provider_history_fork BEFORE INSERT ON partner_verification_provider_history
WHEN NOT EXISTS (SELECT 1 FROM partner_verification_provider_history WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM partner_verification_provider_history ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'PARTNER_VERIFICATION_PROVIDER_HISTORY_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_pvph_partner ON partner_verification_provider_history (partner_id, seq);
-- every PUT writes the current row and one history row in one transaction (full image)
