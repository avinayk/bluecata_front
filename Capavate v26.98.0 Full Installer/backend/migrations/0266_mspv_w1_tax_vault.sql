CREATE TABLE IF NOT EXISTS tax_identity (
  id            TEXT PRIMARY KEY CHECK (id GLOB 'tid_*'),
  subject_kind  TEXT NOT NULL CHECK (subject_kind IN ('investor','entity','vehicle')),
  subject_id    TEXT NOT NULL,
  country       TEXT NOT NULL CHECK (length(country) = 2),
  id_type       TEXT NOT NULL CHECK (id_type IN ('sin','bn','ssn','ein','itin','foreign_tin','legacy_unknown')),
  ciphertext    BLOB NOT NULL,
  nonce         BLOB NOT NULL,
  last4         TEXT NOT NULL CHECK (length(last4) BETWEEN 1 AND 4),
  key_version   INTEGER NOT NULL CHECK (key_version > 0),
  source        TEXT NOT NULL CHECK (source IN ('subject_entry','partner_entry','legacy_cutover')),
  created_at    TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by    TEXT NOT NULL,
  superseded_at TEXT
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_tax_identity_active ON tax_identity (subject_kind, subject_id, country, id_type) WHERE superseded_at IS NULL;
DROP TRIGGER IF EXISTS trg_tax_identity_immutable;
CREATE TRIGGER trg_tax_identity_immutable BEFORE UPDATE ON tax_identity
WHEN NEW.ciphertext IS NOT OLD.ciphertext OR NEW.nonce IS NOT OLD.nonce OR NEW.last4 IS NOT OLD.last4 OR NEW.key_version IS NOT OLD.key_version OR NEW.subject_id IS NOT OLD.subject_id OR NEW.subject_kind IS NOT OLD.subject_kind
BEGIN SELECT RAISE(ABORT, 'TAX_IDENTITY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_tax_identity_no_delete;
CREATE TRIGGER trg_tax_identity_no_delete BEFORE DELETE ON tax_identity
BEGIN SELECT RAISE(ABORT, 'TAX_IDENTITY_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS tax_identity_access (
  id            TEXT PRIMARY KEY CHECK (id = 'tia_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  tax_identity_id TEXT NOT NULL,
  accessed_by     TEXT NOT NULL,
  purpose         TEXT NOT NULL CHECK (purpose IN ('tax_export','subject_view','admin_review')),
  reason          TEXT,
  accessed_at     TEXT NOT NULL CHECK (accessed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_tax_identity_access_identity ON tax_identity_access (tax_identity_id, seq);
DROP TRIGGER IF EXISTS trg_tax_identity_access_no_update;
CREATE TRIGGER trg_tax_identity_access_no_update BEFORE UPDATE ON tax_identity_access
BEGIN SELECT RAISE(ABORT, 'TAX_IDENTITY_ACCESS_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_tax_identity_access_no_delete;
CREATE TRIGGER trg_tax_identity_access_no_delete BEFORE DELETE ON tax_identity_access
BEGIN SELECT RAISE(ABORT, 'TAX_IDENTITY_ACCESS_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_tax_identity_access_fork;
CREATE TRIGGER trg_tax_identity_access_fork BEFORE INSERT ON tax_identity_access
WHEN NOT EXISTS (SELECT 1 FROM tax_identity_access WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM tax_identity_access ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'TAX_IDENTITY_ACCESS_FORK'); END;

CREATE TABLE IF NOT EXISTS vault_cutover_run (
  id                 TEXT PRIMARY KEY CHECK (id GLOB 'vcr_*'),
  started_at         TEXT NOT NULL CHECK (started_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  finished_at        TEXT CHECK (finished_at IS NULL OR finished_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  key_state          TEXT NOT NULL CHECK (key_state IN ('present','absent','invalid','mismatch')),
  rows_moved         INTEGER NOT NULL DEFAULT 0 CHECK (rows_moved >= 0),
  rows_skipped       INTEGER NOT NULL DEFAULT 0 CHECK (rows_skipped >= 0),
  rows_malformed     INTEGER NOT NULL DEFAULT 0 CHECK (rows_malformed >= 0),
  envelopes_flagged  INTEGER NOT NULL DEFAULT 0 CHECK (envelopes_flagged >= 0),
  rows_numeric       INTEGER NOT NULL DEFAULT 0 CHECK (rows_numeric >= 0),
  rows_masked        INTEGER NOT NULL DEFAULT 0 CHECK (rows_masked >= 0),
  rows_soft_deleted  INTEGER NOT NULL DEFAULT 0 CHECK (rows_soft_deleted >= 0),
  malformed_investor_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(malformed_investor_ids)),
  pending_after      INTEGER CHECK (pending_after IS NULL OR pending_after >= 0),
  outcome            TEXT NOT NULL CHECK (outcome IN ('completed','skipped_no_key','skipped_no_table','interrupted'))
) STRICT;
CREATE INDEX IF NOT EXISTS idx_vault_cutover_run_started ON vault_cutover_run (started_at);

CREATE TABLE IF NOT EXISTS tax_form_record (
  id                       TEXT PRIMARY KEY CHECK (id GLOB 'tfr_*'),
  subject_kind             TEXT NOT NULL CHECK (subject_kind IN ('investor','entity','vehicle')),
  subject_id               TEXT NOT NULL,
  form_kind                TEXT NOT NULL CHECK (form_kind IN ('w9','w8ben','w8ben_e','crs_self_cert','ca_residency_declaration')),
  version                  TEXT NOT NULL,
  fatca_crs_classification TEXT,
  signed_at                TEXT NOT NULL CHECK (signed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  expires_at               TEXT,
  document_instance_id     TEXT,
  evidence_document_id     TEXT,
  created_at               TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by               TEXT NOT NULL,
  superseded_at            TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS idx_tax_form_record_subject ON tax_form_record (subject_kind, subject_id, form_kind) WHERE superseded_at IS NULL;

CREATE TABLE IF NOT EXISTS vault_key_check (
  key_version INTEGER PRIMARY KEY CHECK (key_version > 0),
  ciphertext  BLOB NOT NULL,
  nonce       BLOB NOT NULL,
  created_at  TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*')
) STRICT;
DROP TRIGGER IF EXISTS trg_vault_key_check_no_update;
CREATE TRIGGER trg_vault_key_check_no_update BEFORE UPDATE ON vault_key_check
BEGIN SELECT RAISE(ABORT, 'VAULT_KEY_CHECK_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vault_key_check_no_delete;
CREATE TRIGGER trg_vault_key_check_no_delete BEFORE DELETE ON vault_key_check
BEGIN SELECT RAISE(ABORT, 'VAULT_KEY_CHECK_NO_DELETE'); END;
