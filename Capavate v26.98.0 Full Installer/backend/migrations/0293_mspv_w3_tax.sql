-- MSPV Wave 3 · 0293. Generated from mspv/preflight/wave3/WAVE3_DDL.md (approved) by mspv/tools/expand_ddl.py; do not hand-edit.

CREATE TABLE IF NOT EXISTS gifi_mapping (
  id              TEXT PRIMARY KEY,
  legal_form      TEXT NOT NULL,
  spv_id          TEXT,                              -- null = pack-level row; set = vehicle override
  source_kind     TEXT NOT NULL CHECK (source_kind IN ('funds_receipt','statement_line','fee_settlement','distribution','holding_cost','disbursement')),
  source_selector TEXT NOT NULL,                     -- e.g. counterpart_kind=expense, txn_type=…, designation=…
  gifi_code       TEXT NOT NULL CHECK (gifi_code GLOB '[0-9][0-9][0-9][0-9]'),
  sign            INTEGER NOT NULL CHECK (sign IN (-1, 1)),
  version         INTEGER NOT NULL CHECK (version > 0),
  status          TEXT NOT NULL CHECK (status IN ('draft','reviewed','retired')),
  cpa_reference   TEXT, reviewer_name TEXT, reviewed_at TEXT,
  created_at      TEXT NOT NULL, created_by TEXT NOT NULL,
  CHECK (status <> 'reviewed' OR (cpa_reference IS NOT NULL AND reviewer_name IS NOT NULL AND reviewed_at IS NOT NULL)),   -- a retired row keeps whatever it had: review fields when it was reviewed, NULL when it was retired from draft
  CHECK (status <> 'draft' OR (cpa_reference IS NULL AND reviewer_name IS NULL AND reviewed_at IS NULL))
) STRICT;
DROP TRIGGER IF EXISTS trg_gifi_mapping_no_delete;
CREATE TRIGGER trg_gifi_mapping_no_delete BEFORE DELETE ON gifi_mapping
BEGIN SELECT RAISE(ABORT, 'GIFI_MAPPING_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_gm_version_frozen;
CREATE TRIGGER trg_gm_version_frozen BEFORE INSERT ON gifi_mapping
WHEN EXISTS (SELECT 1 FROM gifi_mapping g WHERE g.legal_form = NEW.legal_form AND g.spv_id IS NEW.spv_id AND g.version = NEW.version AND g.status <> 'draft')
BEGIN SELECT RAISE(ABORT, 'GIFI_VERSION_FROZEN'); END;
-- a version set's membership is frozen once any of its rows is reviewed (LD-W3-06); a new selector row needs a new version
CREATE UNIQUE INDEX IF NOT EXISTS ux_gm_vehicle ON gifi_mapping (legal_form, spv_id, source_kind, source_selector, version) WHERE spv_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_gm_platform ON gifi_mapping (legal_form, source_kind, source_selector, version) WHERE spv_id IS NULL;
DROP TRIGGER IF EXISTS trg_gm_frozen;
CREATE TRIGGER trg_gm_frozen BEFORE UPDATE ON gifi_mapping
WHEN NEW.legal_form IS NOT OLD.legal_form OR NEW.spv_id IS NOT OLD.spv_id OR NEW.source_kind IS NOT OLD.source_kind OR NEW.source_selector IS NOT OLD.source_selector
  OR NEW.version IS NOT OLD.version OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
  OR (OLD.status <> 'draft' AND (NEW.gifi_code IS NOT OLD.gifi_code OR NEW.sign IS NOT OLD.sign
      OR NEW.cpa_reference IS NOT OLD.cpa_reference OR NEW.reviewer_name IS NOT OLD.reviewer_name OR NEW.reviewed_at IS NOT OLD.reviewed_at))
  OR (OLD.status = 'reviewed' AND NEW.status = 'draft') OR (OLD.status = 'retired' AND NEW.status <> 'retired')
BEGIN SELECT RAISE(ABORT, 'GIFI_MAPPING_FROZEN'); END;
-- the mapping version key of an export is '<legal_form>:<spv_id or platform>:<version>' (LD-W3-06); content is frozen once reviewed

CREATE TABLE IF NOT EXISTS tax_package_manifest (
  id              TEXT PRIMARY KEY,
  legal_form      TEXT NOT NULL,
  version         INTEGER NOT NULL CHECK (version > 0),
  outputs_json    TEXT NOT NULL CHECK (json_valid(outputs_json)),   -- [{ kind, applicable: true|false|'manual', reason, inputs: [...] }]
  status          TEXT NOT NULL CHECK (status IN ('draft','reviewed','retired')),
  cpa_reference   TEXT, reviewer_name TEXT, reviewed_at TEXT,
  created_at      TEXT NOT NULL, created_by TEXT NOT NULL,
  UNIQUE (legal_form, version),
  CHECK (status <> 'reviewed' OR (cpa_reference IS NOT NULL AND reviewer_name IS NOT NULL AND reviewed_at IS NOT NULL)),   -- a retired row keeps whatever it had: review fields when it was reviewed, NULL when it was retired from draft
  CHECK (status <> 'draft' OR (cpa_reference IS NULL AND reviewer_name IS NULL AND reviewed_at IS NULL))
) STRICT;
DROP TRIGGER IF EXISTS trg_tax_package_manifest_no_delete;
CREATE TRIGGER trg_tax_package_manifest_no_delete BEFORE DELETE ON tax_package_manifest
BEGIN SELECT RAISE(ABORT, 'TAX_PACKAGE_MANIFEST_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_tpm_frozen;
CREATE TRIGGER trg_tpm_frozen BEFORE UPDATE ON tax_package_manifest
WHEN NEW.legal_form IS NOT OLD.legal_form OR NEW.version IS NOT OLD.version OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
  OR (OLD.status <> 'draft' AND (NEW.outputs_json IS NOT OLD.outputs_json
      OR NEW.cpa_reference IS NOT OLD.cpa_reference OR NEW.reviewer_name IS NOT OLD.reviewer_name OR NEW.reviewed_at IS NOT OLD.reviewed_at))
  OR (OLD.status = 'reviewed' AND NEW.status = 'draft') OR (OLD.status = 'retired' AND NEW.status <> 'retired')
BEGIN SELECT RAISE(ABORT, 'TAX_PACKAGE_MANIFEST_FROZEN'); END;
-- retiring a reviewed row keeps its review evidence (same rule as tax_export)

-- shared export contract (W3-03, W3-04, D-W2-08-1, Wave 4 k1_allocation); one row per produced file; one review transition; supersession keeps the review evidence
CREATE TABLE IF NOT EXISTS tax_export (
  id              TEXT PRIMARY KEY,
  spv_id          TEXT NOT NULL,
  kind            TEXT NOT NULL CHECK (kind IN ('t2_data','t183corp_data','ledger_statement','t5_data','t5013_data','nr4_data','t2054_data','k1_allocation')),
  fiscal_year     INTEGER NOT NULL CHECK (fiscal_year BETWEEN 2000 AND 2100),
  currency        TEXT NOT NULL CHECK (length(currency) = 3),
  inputs_sha256   TEXT NOT NULL CHECK (length(inputs_sha256) = 64),
  file_sha256     TEXT NOT NULL CHECK (length(file_sha256) = 64),
  storage_key     TEXT NOT NULL,
  preparer_identity_json TEXT NOT NULL CHECK (json_valid(preparer_identity_json)),  -- administrator of record (firm, user) at production time
  mapping_version_key TEXT,                          -- '<legal_form>:<spv_id|platform>:<version>' (LD-W3-06); NULL when not applicable
  mapping_state   TEXT NOT NULL CHECK (mapping_state IN ('draft','reviewed','not_applicable')),
  manifest_id     TEXT NOT NULL,                     -- tax_package_manifest row used
  manifest_state  TEXT NOT NULL CHECK (manifest_state IN ('draft','reviewed')),
  status          TEXT NOT NULL CHECK (status IN ('draft','reviewed','superseded')),
  reviewed_before_supersede INTEGER NOT NULL DEFAULT 0 CHECK (reviewed_before_supersede IN (0,1)),
  cpa_reference   TEXT, reviewer_name TEXT, reviewed_at TEXT, reviewed_by TEXT, review_note TEXT,
  superseded_by_id TEXT, supersede_reason TEXT,
  created_at      TEXT NOT NULL, created_by TEXT NOT NULL,
  CHECK ((mapping_state = 'not_applicable') = (mapping_version_key IS NULL)),
  CHECK ((kind IN ('ledger_statement','t5_data','t5013_data','nr4_data','t2054_data','k1_allocation')) = (mapping_state = 'not_applicable')),   -- GIFI mapping applies to the T2 package only (t2_data, t183corp_data); slip data is amounts and named blanks (LD-W3-B20, B21)
  CHECK (status <> 'draft' OR (cpa_reference IS NULL AND reviewer_name IS NULL AND reviewed_at IS NULL AND reviewed_by IS NULL)),
  CHECK (status <> 'reviewed' OR (cpa_reference IS NOT NULL AND reviewer_name IS NOT NULL AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND mapping_state <> 'draft' AND manifest_state <> 'draft')),
  CHECK (status <> 'superseded' OR (superseded_by_id IS NOT NULL AND supersede_reason IS NOT NULL)),
  CHECK (status = 'superseded' OR superseded_by_id IS NULL),
  CHECK (reviewed_before_supersede = 0 OR status = 'superseded'),
  CHECK (status <> 'superseded' OR reviewed_before_supersede = 0 OR (cpa_reference IS NOT NULL AND reviewer_name IS NOT NULL AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL)),
  CHECK (status <> 'superseded' OR reviewed_before_supersede = 1 OR cpa_reference IS NULL)
) STRICT;
DROP TRIGGER IF EXISTS trg_tax_export_no_delete;
CREATE TRIGGER trg_tax_export_no_delete BEFORE DELETE ON tax_export
BEGIN SELECT RAISE(ABORT, 'TAX_EXPORT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_txe_limited_update;
CREATE TRIGGER trg_txe_limited_update BEFORE UPDATE ON tax_export
WHEN NEW.spv_id IS NOT OLD.spv_id OR NEW.kind IS NOT OLD.kind OR NEW.fiscal_year IS NOT OLD.fiscal_year OR NEW.currency IS NOT OLD.currency
  OR NEW.inputs_sha256 IS NOT OLD.inputs_sha256 OR NEW.file_sha256 IS NOT OLD.file_sha256 OR NEW.storage_key IS NOT OLD.storage_key
  OR NEW.preparer_identity_json IS NOT OLD.preparer_identity_json OR NEW.mapping_version_key IS NOT OLD.mapping_version_key OR NEW.mapping_state IS NOT OLD.mapping_state
  OR NEW.manifest_id IS NOT OLD.manifest_id OR NEW.manifest_state IS NOT OLD.manifest_state OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
  OR OLD.status = 'superseded'
  OR (OLD.status = 'draft' AND NEW.status = 'superseded' AND NEW.reviewed_before_supersede <> 0)
  OR (OLD.status = 'reviewed' AND (NEW.status <> 'superseded' OR NEW.reviewed_before_supersede <> 1
      OR NEW.cpa_reference IS NOT OLD.cpa_reference OR NEW.reviewer_name IS NOT OLD.reviewer_name OR NEW.reviewed_at IS NOT OLD.reviewed_at
      OR NEW.reviewed_by IS NOT OLD.reviewed_by OR NEW.review_note IS NOT OLD.review_note))
  OR (OLD.status = 'draft' AND NEW.status = 'draft')
BEGIN SELECT RAISE(ABORT, 'TAX_EXPORT_IMMUTABLE'); END;
-- permitted transitions: draft → reviewed once (review fields set; frozen states must be reviewed; enforced by the CHECK); draft → superseded (review fields stay NULL,
-- reviewed_before_supersede 0); reviewed → superseded once (review fields retained, reviewed_before_supersede 1); nothing after superseded.
-- Frozen mapping_state/manifest_state never change: an export produced on a draft input must be regenerated after the input is reviewed (LD-W3-06).
CREATE UNIQUE INDEX IF NOT EXISTS ux_txe_current_reviewed ON tax_export (spv_id, kind, fiscal_year, currency) WHERE status = 'reviewed';
CREATE INDEX IF NOT EXISTS idx_txe_spv_year ON tax_export (spv_id, fiscal_year, kind, created_at);

-- T183CORP acknowledgement (LD-W3-07); separate from the CPA review; bound to the officer register
CREATE TABLE IF NOT EXISTS tax_export_acknowledgement (
  id              TEXT PRIMARY KEY,
  tax_export_id   TEXT NOT NULL REFERENCES tax_export(id),
  kind            TEXT NOT NULL CHECK (kind IN ('director','recorded_on_behalf')),
  officer_id      TEXT NOT NULL,                     -- vehicle_officer.id with role 'director', active at acknowledgement
  acknowledged_by TEXT NOT NULL,                     -- director: the officer's user_id (session user); recorded_on_behalf: the administrator user
  evidence_ref    TEXT,                              -- required for recorded_on_behalf
  wording_version TEXT NOT NULL,                     -- guidance record version shown at acknowledgement
  acknowledged_at TEXT NOT NULL CHECK (acknowledged_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  CHECK (kind <> 'recorded_on_behalf' OR evidence_ref IS NOT NULL)
) STRICT;
DROP TRIGGER IF EXISTS trg_tax_export_acknowledgement_no_update;
CREATE TRIGGER trg_tax_export_acknowledgement_no_update BEFORE UPDATE ON tax_export_acknowledgement
BEGIN SELECT RAISE(ABORT, 'TAX_EXPORT_ACKNOWLEDGEMENT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_tax_export_acknowledgement_no_delete;
CREATE TRIGGER trg_tax_export_acknowledgement_no_delete BEFORE DELETE ON tax_export_acknowledgement
BEGIN SELECT RAISE(ABORT, 'TAX_EXPORT_ACKNOWLEDGEMENT_NO_DELETE'); END;
CREATE INDEX IF NOT EXISTS idx_txa_export ON tax_export_acknowledgement (tax_export_id);

-- structured residency assertion (LD-W3-07); read from the signed W1-09 declaration by the administrator; never inferred
CREATE TABLE IF NOT EXISTS holder_tax_residency (
  id              TEXT PRIMARY KEY,
  spv_id          TEXT NOT NULL,
  subject_key     TEXT NOT NULL,
  country_code    TEXT NOT NULL CHECK (length(country_code) = 2),
  effective_from  TEXT NOT NULL CHECK (effective_from GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(effective_from) = effective_from),
  effective_to    TEXT CHECK (effective_to IS NULL OR (date(effective_to) = effective_to AND effective_to >= effective_from)),
  source_form_record_id TEXT NOT NULL,               -- tax_form_record id of the signed declaration
  supersedes_id   TEXT,
  reason          TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  recorded_by     TEXT NOT NULL,
  recorded_at     TEXT NOT NULL CHECK (recorded_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*')
) STRICT;
DROP TRIGGER IF EXISTS trg_holder_tax_residency_no_update;
CREATE TRIGGER trg_holder_tax_residency_no_update BEFORE UPDATE ON holder_tax_residency
BEGIN SELECT RAISE(ABORT, 'HOLDER_TAX_RESIDENCY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_holder_tax_residency_no_delete;
CREATE TRIGGER trg_holder_tax_residency_no_delete BEFORE DELETE ON holder_tax_residency
BEGIN SELECT RAISE(ABORT, 'HOLDER_TAX_RESIDENCY_NO_DELETE'); END;
CREATE INDEX IF NOT EXISTS idx_htr_subject ON holder_tax_residency (spv_id, subject_key, recorded_at);
DROP TRIGGER IF EXISTS trg_htr_no_overlap;
CREATE TRIGGER trg_htr_no_overlap BEFORE INSERT ON holder_tax_residency
WHEN EXISTS (
  SELECT 1 FROM holder_tax_residency h
   WHERE h.spv_id = NEW.spv_id AND h.subject_key = NEW.subject_key
     AND h.id IS NOT NEW.supersedes_id
     AND NOT EXISTS (SELECT 1 FROM holder_tax_residency later WHERE later.supersedes_id = h.id)
     AND h.effective_from <= COALESCE(NEW.effective_to, '9999-12-31')
     AND COALESCE(h.effective_to, '9999-12-31') >= NEW.effective_from)
BEGIN SELECT RAISE(ABORT, 'HOLDER_TAX_RESIDENCY_OVERLAP'); END;
-- current assertions = rows not named by a later row's supersedes_id; their periods never overlap (trigger above); the slip reader takes the one
-- covering the fiscal year end, and a year with two current assertions inside it is the `residency_changed_in_year` disposition (LD-W3-07), never a silent pick

CREATE TABLE IF NOT EXISTS holder_tax_slip_summary (
  id              TEXT PRIMARY KEY,
  tax_export_id   TEXT NOT NULL REFERENCES tax_export(id),
  slip_kind       TEXT NOT NULL CHECK (slip_kind IN ('t5','t5013','nr4','t2054')),
  slip_count      INTEGER NOT NULL CHECK (slip_count >= 0),
  totals_json     TEXT NOT NULL CHECK (json_valid(totals_json)),  -- per box totals, minor units
  holders_without_identity INTEGER NOT NULL CHECK (holders_without_identity >= 0),
  holders_without_residency INTEGER NOT NULL CHECK (holders_without_residency >= 0),
  holders_json    TEXT NOT NULL CHECK (json_valid(holders_json)),  -- [{ subjectKey (masked), disposition: slip_produced|required_missing|not_applicable|manual_handled, reasonCategory, cpaReference }] (LD-W3-07)
  complete        INTEGER NOT NULL CHECK (complete IN (0,1)),      -- 1 only when no holder is required_missing
  created_at      TEXT NOT NULL
) STRICT;
DROP TRIGGER IF EXISTS trg_holder_tax_slip_summary_no_delete;
CREATE TRIGGER trg_holder_tax_slip_summary_no_delete BEFORE DELETE ON holder_tax_slip_summary
BEGIN SELECT RAISE(ABORT, 'HOLDER_TAX_SLIP_SUMMARY_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_htss_dispositions_only;
CREATE TRIGGER trg_htss_dispositions_only BEFORE UPDATE ON holder_tax_slip_summary
WHEN NEW.id IS NOT OLD.id OR NEW.tax_export_id IS NOT OLD.tax_export_id OR NEW.slip_kind IS NOT OLD.slip_kind OR NEW.slip_count IS NOT OLD.slip_count
  OR NEW.totals_json IS NOT OLD.totals_json OR NEW.holders_without_identity IS NOT OLD.holders_without_identity OR NEW.holders_without_residency IS NOT OLD.holders_without_residency
  OR NEW.created_at IS NOT OLD.created_at OR (OLD.complete = 1 AND NEW.complete = 0)
BEGIN SELECT RAISE(ABORT, 'HOLDER_TAX_SLIP_SUMMARY_IMMUTABLE'); END;
-- permitted: the CPA's dispositions (holders_json) and the derived complete flag, at review time, in the review transaction

CREATE TABLE IF NOT EXISTS holder_tax_slip (
  id              TEXT PRIMARY KEY,
  summary_id      TEXT NOT NULL REFERENCES holder_tax_slip_summary(id),
  investor_id     TEXT NOT NULL,
  investor_entity_id TEXT,
  slip_kind       TEXT NOT NULL CHECK (slip_kind IN ('t5','t5013','nr4','t2054')),
  data_json       TEXT NOT NULL CHECK (json_valid(data_json)),   -- masked identifiers only; never plaintext
  data_sha256     TEXT NOT NULL CHECK (length(data_sha256) = 64),
  identity_state  TEXT NOT NULL CHECK (identity_state IN ('present','missing')),
  residency_state TEXT NOT NULL CHECK (residency_state IN ('resident','non_resident','missing')),
  created_at      TEXT NOT NULL
) STRICT;
DROP TRIGGER IF EXISTS trg_holder_tax_slip_no_update;
CREATE TRIGGER trg_holder_tax_slip_no_update BEFORE UPDATE ON holder_tax_slip
BEGIN SELECT RAISE(ABORT, 'HOLDER_TAX_SLIP_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_holder_tax_slip_no_delete;
CREATE TRIGGER trg_holder_tax_slip_no_delete BEFORE DELETE ON holder_tax_slip
BEGIN SELECT RAISE(ABORT, 'HOLDER_TAX_SLIP_NO_DELETE'); END;
CREATE INDEX IF NOT EXISTS idx_hts_summary ON holder_tax_slip (summary_id);
CREATE INDEX IF NOT EXISTS idx_hts_investor ON holder_tax_slip (investor_id, investor_entity_id);
