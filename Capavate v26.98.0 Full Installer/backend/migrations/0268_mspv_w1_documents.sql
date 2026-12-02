CREATE TABLE IF NOT EXISTS document_kind (
  code                 TEXT PRIMARY KEY CHECK (length(code) BETWEEN 1 AND 80 AND code NOT GLOB '*[^a-z0-9_]*'),
  label                TEXT NOT NULL,
  party_scope          TEXT NOT NULL CHECK (party_scope IN ('vehicle','subscription','deployment','company_party','administration')),
  founder_downloadable INTEGER NOT NULL DEFAULT 0 CHECK (founder_downloadable IN (0,1)),
  checklist_row        TEXT,
  closing_item         TEXT,
  added_by             TEXT NOT NULL,
  added_at             TEXT NOT NULL CHECK (added_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  retired_at           TEXT
) STRICT;

CREATE TABLE IF NOT EXISTS document_template (
  id                 TEXT PRIMARY KEY CHECK (id GLOB 'tpl_*'),
  template_key       TEXT NOT NULL,
  jurisdiction_code  TEXT NOT NULL,
  legal_form         TEXT NOT NULL,
  document_kind      TEXT NOT NULL,
  version            INTEGER NOT NULL CHECK (version > 0),
  title              TEXT NOT NULL,
  format             TEXT NOT NULL CHECK (format IN ('docx','html_pdf')),
  storage_key        TEXT,
  file_sha256        TEXT CHECK (file_sha256 IS NULL OR length(file_sha256) = 64),
  placeholders_json  TEXT NOT NULL CHECK (json_valid(placeholders_json)),
  manifest_json      TEXT CHECK (manifest_json IS NULL OR json_valid(manifest_json)),
  effective_from     TEXT CHECK (effective_from IS NULL OR effective_from GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'),
  supersedes_version INTEGER CHECK (supersedes_version IS NULL OR supersedes_version > 0),
  changelog          TEXT,
  review_record_json TEXT CHECK (review_record_json IS NULL OR json_valid(review_record_json)),
  source_label       TEXT NOT NULL,
  status             TEXT NOT NULL CHECK (status IN ('draft','approved','retired')),
  counsel_reference  TEXT,
  counsel_reviewed_at TEXT,
  approved_at        TEXT,
  approved_by        TEXT,
  retired_at         TEXT,
  retired_by         TEXT,
  retire_reason      TEXT,
  created_at         TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by         TEXT NOT NULL,
  UNIQUE (template_key, version)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_document_template_lookup ON document_template (jurisdiction_code, legal_form, document_kind, status);
DROP TRIGGER IF EXISTS trg_document_template_approved_immutable;
CREATE TRIGGER trg_document_template_approved_immutable BEFORE UPDATE ON document_template
WHEN OLD.status <> 'draft' AND (NEW.storage_key IS NOT OLD.storage_key OR NEW.file_sha256 IS NOT OLD.file_sha256 OR NEW.placeholders_json IS NOT OLD.placeholders_json OR NEW.format IS NOT OLD.format OR NEW.document_kind IS NOT OLD.document_kind OR NEW.jurisdiction_code IS NOT OLD.jurisdiction_code OR NEW.legal_form IS NOT OLD.legal_form)
BEGIN SELECT RAISE(ABORT, 'TEMPLATE_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_document_template_approve_counsel;
CREATE TRIGGER trg_document_template_approve_counsel BEFORE UPDATE OF status ON document_template
WHEN NEW.status = 'approved' AND (NEW.counsel_reference IS NULL OR length(trim(NEW.counsel_reference)) = 0 OR NEW.storage_key IS NULL OR NEW.approved_by IS NULL OR NEW.approved_at IS NULL)
BEGIN SELECT RAISE(ABORT, 'TEMPLATE_APPROVAL_INCOMPLETE'); END;
DROP TRIGGER IF EXISTS trg_document_template_no_delete;
CREATE TRIGGER trg_document_template_no_delete BEFORE DELETE ON document_template
BEGIN SELECT RAISE(ABORT, 'TEMPLATE_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS document_template_fixture (
  id                    TEXT PRIMARY KEY CHECK (id GLOB 'tfx_*'),
  template_id           TEXT NOT NULL,
  name                  TEXT NOT NULL,
  inputs_json           TEXT NOT NULL CHECK (json_valid(inputs_json)),
  expected_missing_json TEXT NOT NULL CHECK (json_valid(expected_missing_json)),
  created_at            TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*')
) STRICT;

CREATE TABLE IF NOT EXISTS template_import (
  id            TEXT PRIMARY KEY CHECK (id GLOB 'tim_*'),
  uploaded_by   TEXT NOT NULL,
  manifest_json TEXT NOT NULL CHECK (json_valid(manifest_json)),
  storage_key   TEXT NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('uploaded','validated','rendered','applied','abandoned','expired')),
  report_json   TEXT CHECK (report_json IS NULL OR json_valid(report_json)),
  created_at    TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  expires_at    TEXT NOT NULL CHECK (expires_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*')
) STRICT;

CREATE TABLE IF NOT EXISTS document_instance (
  id                     TEXT PRIMARY KEY CHECK (id GLOB 'dci_*'),
  spv_id                 TEXT,
  wizard_draft_id        TEXT,
  subscription_id        TEXT,
  investor_entity_id     TEXT,
  deployment_id          TEXT,
  document_kind          TEXT NOT NULL,
  template_id            TEXT,
  template_version       INTEGER,
  render_inputs_json     TEXT NOT NULL CHECK (json_valid(render_inputs_json)),
  content_sha256         TEXT NOT NULL CHECK (length(content_sha256) = 64),
  missing_values_json    TEXT NOT NULL CHECK (json_valid(missing_values_json)),
  rendered_storage_key   TEXT NOT NULL,
  rendered_sha256        TEXT NOT NULL CHECK (length(rendered_sha256) = 64),
  kind                   TEXT NOT NULL CHECK (kind IN ('template_copy','issue','upload')),
  status                 TEXT NOT NULL CHECK (status IN ('template_copy','signed_off','issued','executed','superseded')),
  superseded_by          TEXT,
  executed_envelope_id   TEXT,
  executed_spv_document_id TEXT,
  created_by             TEXT NOT NULL,
  created_at             TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  CHECK (spv_id IS NOT NULL OR wizard_draft_id IS NOT NULL)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_document_instance_vehicle ON document_instance (spv_id, document_kind, status);
CREATE INDEX IF NOT EXISTS idx_document_instance_subscription ON document_instance (subscription_id) WHERE subscription_id IS NOT NULL;
DROP TRIGGER IF EXISTS trg_document_instance_immutable;
CREATE TRIGGER trg_document_instance_immutable BEFORE UPDATE ON document_instance
WHEN NEW.render_inputs_json IS NOT OLD.render_inputs_json OR NEW.content_sha256 IS NOT OLD.content_sha256 OR NEW.rendered_sha256 IS NOT OLD.rendered_sha256 OR NEW.rendered_storage_key IS NOT OLD.rendered_storage_key OR NEW.kind IS NOT OLD.kind OR NEW.template_id IS NOT OLD.template_id OR NEW.template_version IS NOT OLD.template_version OR NEW.document_kind IS NOT OLD.document_kind OR NEW.spv_id IS NOT OLD.spv_id OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
BEGIN SELECT RAISE(ABORT, 'DOCUMENT_INSTANCE_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_document_instance_transition;
CREATE TRIGGER trg_document_instance_transition BEFORE UPDATE OF status ON document_instance
WHEN NOT (
     (OLD.status = 'template_copy' AND NEW.status IN ('signed_off','superseded'))
  OR (OLD.status = 'signed_off'    AND NEW.status IN ('issued','superseded'))
  OR (OLD.status = 'issued'        AND NEW.status IN ('executed','superseded'))
  OR (OLD.status = NEW.status))
BEGIN SELECT RAISE(ABORT, 'DOCUMENT_INSTANCE_BAD_TRANSITION'); END;
DROP TRIGGER IF EXISTS trg_document_instance_no_delete;
CREATE TRIGGER trg_document_instance_no_delete BEFORE DELETE ON document_instance
BEGIN SELECT RAISE(ABORT, 'DOCUMENT_INSTANCE_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS document_instance_transition (
  id                   TEXT PRIMARY KEY CHECK (id GLOB 'dit_*'),
  document_instance_id TEXT NOT NULL,
  from_status          TEXT NOT NULL,
  to_status            TEXT NOT NULL,
  actor_user_id        TEXT NOT NULL,
  reason               TEXT,
  created_at           TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*')
) STRICT;
CREATE INDEX IF NOT EXISTS idx_document_instance_transition_instance ON document_instance_transition (document_instance_id, created_at);
DROP TRIGGER IF EXISTS trg_document_instance_transition_no_update;
CREATE TRIGGER trg_document_instance_transition_no_update BEFORE UPDATE ON document_instance_transition
BEGIN SELECT RAISE(ABORT, 'DOCUMENT_TRANSITION_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_document_instance_transition_no_delete;
CREATE TRIGGER trg_document_instance_transition_no_delete BEFORE DELETE ON document_instance_transition
BEGIN SELECT RAISE(ABORT, 'DOCUMENT_TRANSITION_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS document_signoff (
  id                       TEXT PRIMARY KEY CHECK (id GLOB 'dso_*'),
  document_instance_id     TEXT NOT NULL,
  content_sha256           TEXT NOT NULL CHECK (length(content_sha256) = 64),
  signoff_kind             TEXT NOT NULL CHECK (signoff_kind IN ('counsel','party_attestation')),
  counsel_name             TEXT,
  counsel_firm             TEXT,
  counsel_reference        TEXT,
  party_user_id            TEXT,
  attestation_text_version TEXT,
  accepted_blanks_json     TEXT NOT NULL CHECK (json_valid(accepted_blanks_json)),
  revised_storage_key      TEXT,
  revised_sha256           TEXT CHECK (revised_sha256 IS NULL OR length(revised_sha256) = 64),
  recorded_by              TEXT NOT NULL,
  created_at               TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  CHECK ((signoff_kind = 'counsel' AND counsel_name IS NOT NULL AND counsel_firm IS NOT NULL) OR (signoff_kind = 'party_attestation' AND party_user_id IS NOT NULL AND attestation_text_version IS NOT NULL))
) STRICT;
CREATE INDEX IF NOT EXISTS idx_document_signoff_instance ON document_signoff (document_instance_id, content_sha256);
DROP TRIGGER IF EXISTS trg_document_signoff_no_update;
CREATE TRIGGER trg_document_signoff_no_update BEFORE UPDATE ON document_signoff
BEGIN SELECT RAISE(ABORT, 'DOCUMENT_SIGNOFF_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_document_signoff_no_delete;
CREATE TRIGGER trg_document_signoff_no_delete BEFORE DELETE ON document_signoff
BEGIN SELECT RAISE(ABORT, 'DOCUMENT_SIGNOFF_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS document_download_log (
  id                   TEXT PRIMARY KEY CHECK (id GLOB 'ddl_*'),
  document_instance_id TEXT NOT NULL,
  user_id              TEXT NOT NULL,
  role                 TEXT NOT NULL CHECK (role IN ('partner','investor','founder','admin')),
  purpose              TEXT NOT NULL CHECK (purpose IN ('view','download','test_render')),
  rendered_sha256      TEXT NOT NULL CHECK (length(rendered_sha256) = 64),
  created_at           TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*')
) STRICT;
CREATE INDEX IF NOT EXISTS idx_document_download_log_instance ON document_download_log (document_instance_id, created_at);
DROP TRIGGER IF EXISTS trg_document_download_log_no_update;
CREATE TRIGGER trg_document_download_log_no_update BEFORE UPDATE ON document_download_log
BEGIN SELECT RAISE(ABORT, 'DOWNLOAD_LOG_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_document_download_log_no_delete;
CREATE TRIGGER trg_document_download_log_no_delete BEFORE DELETE ON document_download_log
BEGIN SELECT RAISE(ABORT, 'DOWNLOAD_LOG_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS document_execution (
  id TEXT PRIMARY KEY CHECK (id = 'dex_' || printf('%012d', seq)),
  seq INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  document_instance_id TEXT NOT NULL,
  spv_document_id      TEXT,
  storage_key          TEXT NOT NULL,
  content_type         TEXT NOT NULL,
  executed_sha256      TEXT NOT NULL CHECK (length(executed_sha256) = 64),
  signatories_json     TEXT NOT NULL CHECK (json_valid(signatories_json)),
  execution_source     TEXT NOT NULL CHECK (execution_source IN ('administrator_declared','provider')),
  declared_by_user_id  TEXT NOT NULL,
  declared_at          TEXT NOT NULL CHECK (declared_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  counterparts         INTEGER NOT NULL DEFAULT 1 CHECK (counterparts > 0),
  notes                TEXT,
  changed_at TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_document_execution_instance ON document_execution (document_instance_id);
DROP TRIGGER IF EXISTS trg_document_execution_no_update;
CREATE TRIGGER trg_document_execution_no_update BEFORE UPDATE ON document_execution
BEGIN SELECT RAISE(ABORT, 'DOCUMENT_EXECUTION_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_document_execution_no_delete;
CREATE TRIGGER trg_document_execution_no_delete BEFORE DELETE ON document_execution
BEGIN SELECT RAISE(ABORT, 'DOCUMENT_EXECUTION_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_document_execution_fork;
CREATE TRIGGER trg_document_execution_fork BEFORE INSERT ON document_execution
WHEN NOT EXISTS (SELECT 1 FROM document_execution WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM document_execution ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'DOCUMENT_EXECUTION_FORK'); END;
