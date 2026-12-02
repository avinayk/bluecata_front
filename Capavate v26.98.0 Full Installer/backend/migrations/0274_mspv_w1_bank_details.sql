CREATE TABLE IF NOT EXISTS bank_detail (
  id             TEXT PRIMARY KEY CHECK (id GLOB 'bkd_*'),
  subject_kind   TEXT NOT NULL CHECK (subject_kind IN ('investor','entity','vehicle')),
  subject_id     TEXT NOT NULL,
  country        TEXT NOT NULL CHECK (length(country) = 2),
  currency       TEXT NOT NULL CHECK (length(currency) = 3),
  ciphertext     BLOB NOT NULL,
  nonce          BLOB NOT NULL,
  masked_display TEXT NOT NULL,
  key_version    INTEGER NOT NULL CHECK (key_version > 0),
  status         TEXT NOT NULL CHECK (status IN ('pending_confirmation','active','superseded','expired')),
  created_by     TEXT NOT NULL,
  created_at     TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  confirmed_by   TEXT,
  confirmed_at   TEXT,
  superseded_at  TEXT
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_bank_detail_active ON bank_detail (subject_kind, subject_id, currency) WHERE status = 'active';
DROP TRIGGER IF EXISTS trg_bank_detail_immutable;
CREATE TRIGGER trg_bank_detail_immutable BEFORE UPDATE ON bank_detail
WHEN NEW.ciphertext IS NOT OLD.ciphertext OR NEW.nonce IS NOT OLD.nonce OR NEW.masked_display IS NOT OLD.masked_display OR NEW.subject_id IS NOT OLD.subject_id OR NEW.subject_kind IS NOT OLD.subject_kind OR NEW.currency IS NOT OLD.currency
BEGIN SELECT RAISE(ABORT, 'BANK_DETAIL_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_bank_detail_insert_not_active;
CREATE TRIGGER trg_bank_detail_insert_not_active BEFORE INSERT ON bank_detail
WHEN NEW.status = 'active'
BEGIN SELECT RAISE(ABORT, 'BANK_DETAIL_SECOND_CONFIRMATION_REQUIRED'); END;
DROP TRIGGER IF EXISTS trg_bank_detail_same_actor;
CREATE TRIGGER trg_bank_detail_same_actor BEFORE UPDATE OF status ON bank_detail
WHEN NEW.status = 'active' AND (NEW.confirmed_by IS NULL OR NEW.confirmed_by = NEW.created_by)
BEGIN SELECT RAISE(ABORT, 'BANK_DETAIL_SAME_ACTOR'); END;
DROP TRIGGER IF EXISTS trg_bank_detail_no_delete;
CREATE TRIGGER trg_bank_detail_no_delete BEFORE DELETE ON bank_detail
BEGIN SELECT RAISE(ABORT, 'BANK_DETAIL_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS bank_detail_change (
  id            TEXT PRIMARY KEY CHECK (id = 'bdc_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  bank_detail_id TEXT NOT NULL,
  event          TEXT NOT NULL CHECK (event IN ('created','confirmed','superseded','expired','rejected')),
  actor_user_id  TEXT NOT NULL,
  actor_role     TEXT NOT NULL CHECK (actor_role IN ('investor','partner','admin','system')),
  reason         TEXT,
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_bank_detail_change_detail ON bank_detail_change (bank_detail_id, seq);
DROP TRIGGER IF EXISTS trg_bank_detail_change_no_update;
CREATE TRIGGER trg_bank_detail_change_no_update BEFORE UPDATE ON bank_detail_change
BEGIN SELECT RAISE(ABORT, 'BANK_DETAIL_CHANGE_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_bank_detail_change_no_delete;
CREATE TRIGGER trg_bank_detail_change_no_delete BEFORE DELETE ON bank_detail_change
BEGIN SELECT RAISE(ABORT, 'BANK_DETAIL_CHANGE_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_bank_detail_change_fork;
CREATE TRIGGER trg_bank_detail_change_fork BEFORE INSERT ON bank_detail_change
WHEN NOT EXISTS (SELECT 1 FROM bank_detail_change WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM bank_detail_change ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'BANK_DETAIL_CHANGE_FORK'); END;
