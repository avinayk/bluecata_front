-- MSPV Wave 4 · 0301_mspv_w4_bank_feed. Generated from mspv/preflight/wave3/WAVE4_DDL.md (approved) by mspv/tools/expand_ddl.py; do not hand-edit.

-- additive only: bank_statement_import.format already includes 'feed'; bank_statement_line already has provider_txn_id and feed_connection_id (0291)

CREATE TABLE IF NOT EXISTS bank_feed_connection (
  id              TEXT PRIMARY KEY,
  partner_id      TEXT NOT NULL,
  spv_id          TEXT NOT NULL,
  adapter_key     TEXT NOT NULL,                     -- 'stub_feed' in this release
  account_masked  TEXT NOT NULL,
  currency        TEXT NOT NULL CHECK (length(currency) = 3),
  bank_detail_id  TEXT NOT NULL,                     -- the vehicle account (bank_detail, subject_kind 'vehicle') the feed belongs to
  consent_ref     TEXT NOT NULL,
  consent_expires_at TEXT NOT NULL CHECK (consent_expires_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  credential_ciphertext BLOB NOT NULL,               -- encrypted exactly as bank_detail (0274): W1 vault key, nonce, key version; never returned or logged
  credential_nonce BLOB NOT NULL,
  key_version     INTEGER NOT NULL CHECK (key_version > 0),
  status          TEXT NOT NULL CHECK (status IN ('active','revoked','expired')),
  created_at      TEXT NOT NULL, created_by TEXT NOT NULL,
  updated_at      TEXT NOT NULL, updated_by TEXT NOT NULL
) STRICT;
DROP TRIGGER IF EXISTS trg_bank_feed_connection_no_delete;
CREATE TRIGGER trg_bank_feed_connection_no_delete BEFORE DELETE ON bank_feed_connection
BEGIN SELECT RAISE(ABORT, 'BANK_FEED_CONNECTION_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_bfc_limited_update;
CREATE TRIGGER trg_bfc_limited_update BEFORE UPDATE ON bank_feed_connection
WHEN NEW.partner_id IS NOT OLD.partner_id OR NEW.spv_id IS NOT OLD.spv_id OR NEW.bank_detail_id IS NOT OLD.bank_detail_id OR NEW.adapter_key IS NOT OLD.adapter_key
  OR NEW.account_masked IS NOT OLD.account_masked OR NEW.currency IS NOT OLD.currency OR NEW.consent_ref IS NOT OLD.consent_ref
  OR NEW.credential_ciphertext IS NOT OLD.credential_ciphertext OR NEW.credential_nonce IS NOT OLD.credential_nonce OR NEW.key_version IS NOT OLD.key_version
  OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
  OR (OLD.status <> 'active' AND NEW.status IS NOT OLD.status)
  OR NEW.consent_expires_at > OLD.consent_expires_at
BEGIN SELECT RAISE(ABORT, 'BANK_FEED_CONNECTION_IMMUTABLE'); END;
-- permitted: active → revoked | expired (status, updated_at, updated_by); consent_expires_at may only move earlier (enforced above); renewal is a new connection
CREATE INDEX IF NOT EXISTS idx_bfc_spv ON bank_feed_connection (spv_id, status);

CREATE TABLE IF NOT EXISTS bank_feed_connection_history (
  id            TEXT PRIMARY KEY CHECK (id = 'bfch_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  connection_id   TEXT NOT NULL,
  status          TEXT NOT NULL,
  snapshot_json   TEXT NOT NULL CHECK (json_valid(snapshot_json)),   -- full image without the credential columns
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_bank_feed_connection_history_no_update;
CREATE TRIGGER trg_bank_feed_connection_history_no_update BEFORE UPDATE ON bank_feed_connection_history
BEGIN SELECT RAISE(ABORT, 'BANK_FEED_CONNECTION_HISTORY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_bank_feed_connection_history_no_delete;
CREATE TRIGGER trg_bank_feed_connection_history_no_delete BEFORE DELETE ON bank_feed_connection_history
BEGIN SELECT RAISE(ABORT, 'BANK_FEED_CONNECTION_HISTORY_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_bank_feed_connection_history_fork;
CREATE TRIGGER trg_bank_feed_connection_history_fork BEFORE INSERT ON bank_feed_connection_history
WHEN NOT EXISTS (SELECT 1 FROM bank_feed_connection_history WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM bank_feed_connection_history ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'BANK_FEED_CONNECTION_HISTORY_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_bfch_connection ON bank_feed_connection_history (connection_id, seq);

CREATE TABLE IF NOT EXISTS bank_feed_cursor (
  connection_id   TEXT PRIMARY KEY REFERENCES bank_feed_connection(id),
  committed_cursor TEXT,
  last_import_id  TEXT,                              -- bank_statement_import written by the last sync that had new lines (an empty batch writes no import row)
  last_batch_sha256 TEXT,
  skipped_known_ids INTEGER NOT NULL DEFAULT 0 CHECK (skipped_known_ids >= 0),
  changed_known_ids_json TEXT CHECK (changed_known_ids_json IS NULL OR json_valid(changed_known_ids_json)),   -- ids whose attributes differed from the stored line in the last batch; not applied
  revision        INTEGER NOT NULL CHECK (revision >= 0),
  updated_at      TEXT NOT NULL
) STRICT;
DROP TRIGGER IF EXISTS trg_bank_feed_cursor_no_delete;
CREATE TRIGGER trg_bank_feed_cursor_no_delete BEFORE DELETE ON bank_feed_cursor
BEGIN SELECT RAISE(ABORT, 'BANK_FEED_CURSOR_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_bfcur_revision_up;
CREATE TRIGGER trg_bfcur_revision_up BEFORE UPDATE ON bank_feed_cursor
WHEN NEW.revision <> OLD.revision + 1
BEGIN SELECT RAISE(ABORT, 'BANK_FEED_CURSOR_REVISION'); END;
-- the sync store writes import row, lines and the cursor update in one BEGIN IMMEDIATE transaction; a failure leaves none of them
