CREATE TABLE IF NOT EXISTS kyc_documents (
  id TEXT PRIMARY KEY NOT NULL,
  investor_id TEXT NOT NULL,
  kyc_id TEXT,
  doc_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  blob_base64 TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  verified_by TEXT,
  verified_at TEXT,
  verification_notes TEXT,
  uploaded_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_kyc_documents_investor ON kyc_documents(investor_id);
CREATE INDEX IF NOT EXISTS idx_kyc_documents_verified ON kyc_documents(verified);
ALTER TABLE kyc_documents ADD COLUMN storage_key TEXT;
ALTER TABLE kyc_documents ADD COLUMN attempt_id TEXT;

CREATE TABLE IF NOT EXISTS verification_provider (
  key           TEXT PRIMARY KEY CHECK (key NOT GLOB '*[^a-z0-9_]*'),
  display_name  TEXT NOT NULL,
  capabilities_json TEXT NOT NULL CHECK (json_valid(capabilities_json)),
  enabled       INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  sandbox       INTEGER NOT NULL DEFAULT 0 CHECK (sandbox IN (0,1)),
  config_json   TEXT NOT NULL CHECK (json_valid(config_json)),
  updated_at    TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_by    TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS verification_attempt (
  id            TEXT PRIMARY KEY CHECK (id = 'vat_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  investor_id             TEXT NOT NULL,
  investor_entity_id      TEXT,
  spv_id                  TEXT,
  kind                    TEXT NOT NULL CHECK (kind IN ('identity','accreditation','screening_sanctions','screening_pep','manual_identity','manual_accreditation','manual_screening','legacy_status')),
  performed_by_party      TEXT NOT NULL,
  performed_by_user       TEXT NOT NULL,
  method                  TEXT NOT NULL,
  provider_reference      TEXT,
  provider_payload_sha256 TEXT CHECK (provider_payload_sha256 IS NULL OR length(provider_payload_sha256) = 64),
  list_versions_json      TEXT CHECK (list_versions_json IS NULL OR json_valid(list_versions_json)),
  result                  TEXT NOT NULL CHECK (result IN ('clear','match','verified','failed','inconclusive','pending')),
  result_detail_json      TEXT CHECK (result_detail_json IS NULL OR json_valid(result_detail_json)),
  evidence_ref            TEXT,
  reason                  TEXT,
  sandbox                 INTEGER NOT NULL DEFAULT 0 CHECK (sandbox IN (0,1)),
  valid_until             TEXT,
  services_agreement_ref  TEXT,
  verifier_name           TEXT CHECK (verifier_name IS NULL OR (length(trim(verifier_name)) > 0 AND length(verifier_name) <= 120)),
  basis                   TEXT CHECK (basis IS NULL OR (length(trim(basis)) > 0 AND length(basis) <= 200)),
  screening_category      TEXT CHECK (screening_category IS NULL OR screening_category IN ('sanctions','pep')),
  performed_at            TEXT NOT NULL CHECK (performed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64),
  CHECK (kind <> 'manual_screening' OR (screening_category IS NOT NULL AND verifier_name IS NOT NULL)),
  CHECK (kind NOT IN ('manual_identity','manual_accreditation') OR (verifier_name IS NOT NULL AND basis IS NOT NULL))
) STRICT;
CREATE INDEX IF NOT EXISTS idx_verification_attempt_subject ON verification_attempt (investor_id, investor_entity_id, kind, seq);
DROP TRIGGER IF EXISTS trg_verification_attempt_no_update;
CREATE TRIGGER trg_verification_attempt_no_update BEFORE UPDATE ON verification_attempt
BEGIN SELECT RAISE(ABORT, 'VERIFICATION_ATTEMPT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_verification_attempt_no_delete;
CREATE TRIGGER trg_verification_attempt_no_delete BEFORE DELETE ON verification_attempt
BEGIN SELECT RAISE(ABORT, 'VERIFICATION_ATTEMPT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_verification_attempt_fork;
CREATE TRIGGER trg_verification_attempt_fork BEFORE INSERT ON verification_attempt
WHEN NOT EXISTS (SELECT 1 FROM verification_attempt WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM verification_attempt ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VERIFICATION_ATTEMPT_FORK'); END;
