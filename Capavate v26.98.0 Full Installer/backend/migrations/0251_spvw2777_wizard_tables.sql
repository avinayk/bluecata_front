-- 0251 · SPVW2777 (v26.76.0) · SPV/Fund Creation Wizard v2 — drafts, configuration
-- versions, document-only fee lines, document checklist.
-- Mirrored byte-identical in server/db/migrations/. Additive only; runs inside
-- server/db/migrate.ts's per-file transaction (the runner is not edited).
-- Harness databases (frozen bootstrap in server/db/connection.ts) receive the same
-- DDL through server/lib/spvw2777Schema.ts, which READS this file.
-- Rollback: reinstall the previous matched release (live v26.75.0) and KEEP the
-- database — that code never reads these objects; restore the pre-upgrade backup
-- only on corruption.
--
-- Principle (preflight §3.0): configuration stores ONLY answers the engine does not
-- own. Engine-bound answers (spv.*, terms.*, mandate, fees) are never copied here.

CREATE TABLE IF NOT EXISTS spv_wizard_draft (
  id                 TEXT PRIMARY KEY,
  partner_id         TEXT NOT NULL,
  created_by         TEXT NOT NULL,
  state              TEXT NOT NULL DEFAULT 'draft',
  phase              TEXT,
  operation_key      TEXT,
  claim_token        TEXT,
  claimed_at         TEXT,
  claimed_boot_id    TEXT,
  values_json        TEXT NOT NULL DEFAULT '{}',
  frozen_values_json TEXT,
  frozen_body_json   TEXT,
  frozen_body_hash   TEXT,
  frozen_revision    INTEGER,
  attempt_no         INTEGER NOT NULL DEFAULT 0,
  step               INTEGER NOT NULL DEFAULT 1,
  revision           INTEGER NOT NULL DEFAULT 0,
  template_id        TEXT,
  clone_from_spv_id  TEXT,
  latched_signoff_id TEXT,
  latched_signoff_key TEXT,
  latched_signoff_body_hash TEXT,  -- hash of the frozen body the latched sign-off attested; reuse requires equality
  latched_spv_id     TEXT,
  created_spv_id     TEXT,
  attention_reason   TEXT,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_swd_partner_state ON spv_wizard_draft(partner_id, state, updated_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_swd_operation_key ON spv_wizard_draft(operation_key) WHERE operation_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS spv_vehicle_config_version (
  id                    TEXT PRIMARY KEY,
  spv_id                TEXT NOT NULL,
  version_no            INTEGER NOT NULL,
  draft_id              TEXT,
  config_json           TEXT NOT NULL,
  snapshot_hash         TEXT NOT NULL,
  engine_snapshot_hash  TEXT,
  signoff_id            TEXT,
  changed_after_signoff INTEGER NOT NULL DEFAULT 0,
  source                TEXT NOT NULL,
  created_by            TEXT NOT NULL,
  created_at            TEXT NOT NULL,
  UNIQUE (spv_id, version_no)
);
CREATE INDEX IF NOT EXISTS idx_svc_spv ON spv_vehicle_config_version(spv_id, version_no);
CREATE UNIQUE INDEX IF NOT EXISTS uq_svc_draft ON spv_vehicle_config_version(draft_id) WHERE draft_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS spv_fee_line (
  id                       TEXT PRIMARY KEY,
  spv_id                   TEXT NOT NULL,
  config_version_id        TEXT NOT NULL,
  code                     TEXT NOT NULL,
  label                    TEXT NOT NULL,
  basis                    TEXT NOT NULL,
  amount_state             TEXT NOT NULL,
  fixed_amount_minor       INTEGER,
  rate_bps                 INTEGER,
  currency                 TEXT,
  payer                    TEXT NOT NULL,
  timing_class             TEXT NOT NULL,
  frequency                TEXT,
  scope_text               TEXT,
  counsel_wording_required INTEGER NOT NULL DEFAULT 0,
  engine_fee_id            TEXT,
  sort_order               INTEGER NOT NULL DEFAULT 0,
  created_at               TEXT NOT NULL,
  UNIQUE (config_version_id, code)
);
CREATE INDEX IF NOT EXISTS idx_sfl_spv ON spv_fee_line(spv_id, config_version_id);

CREATE TABLE IF NOT EXISTS spv_document_checklist (
  id           TEXT PRIMARY KEY,
  spv_id       TEXT NOT NULL,
  code         TEXT NOT NULL,
  source       TEXT NOT NULL DEFAULT 'upload',
  provider     TEXT NOT NULL DEFAULT 'you',
  status       TEXT NOT NULL DEFAULT 'missing',
  must_have    INTEGER NOT NULL DEFAULT 0,
  na_reason    TEXT,
  na_by        TEXT,
  na_at        TEXT,
  document_id  TEXT,
  updated_by   TEXT,
  updated_at   TEXT NOT NULL,
  UNIQUE (spv_id, code)
);
CREATE INDEX IF NOT EXISTS idx_sdc_spv ON spv_document_checklist(spv_id);
