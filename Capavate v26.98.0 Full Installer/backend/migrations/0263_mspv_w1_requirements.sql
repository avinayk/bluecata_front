CREATE TABLE IF NOT EXISTS requirement_rule (
  id                 TEXT PRIMARY KEY CHECK (id GLOB 'rqr_*'),
  rule_set_key       TEXT NOT NULL CHECK (length(rule_set_key) BETWEEN 1 AND 80),
  jurisdiction_code  TEXT NOT NULL,
  legal_form         TEXT,
  investor_kind      TEXT NOT NULL CHECK (investor_kind IN ('individual','entity','any')),
  investor_residency TEXT NOT NULL DEFAULT 'any',
  offering_basis     TEXT NOT NULL DEFAULT 'any' CHECK (offering_basis IN ('private_issuer','accredited_investor','506b','506c','any')),
  action             TEXT NOT NULL CHECK (action IN ('soft_circle','subscribe','commit','fund')),
  requirement_kind   TEXT NOT NULL CHECK (requirement_kind IN ('identity_verified','accreditation_declared','accreditation_verified','screening_clear','tax_identity','tax_form_current','bank_detail_active','beneficial_owners','entity_registry_evidence','ownership_confirmed','signatory_authority','relationship_eligibility','holder_cap_within_limit','disclosure_accepted','document_signed','residency_declared','custom')),
  requirement_key    TEXT NOT NULL CHECK (length(requirement_key) BETWEEN 1 AND 120),
  max_age_days       INTEGER CHECK (max_age_days IS NULL OR max_age_days > 0),
  evidence_owner     TEXT NOT NULL CHECK (evidence_owner IN ('investor','partner','administrator')),
  params_json        TEXT CHECK (params_json IS NULL OR json_valid(params_json)),
  version            INTEGER NOT NULL CHECK (version > 0),
  status             TEXT NOT NULL CHECK (status IN ('draft','approved','retired')),
  counsel_reference  TEXT,
  guidance_key       TEXT NOT NULL,
  created_at         TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by         TEXT NOT NULL,
  approved_at        TEXT,
  approved_by        TEXT,
  retired_at         TEXT,
  retired_by         TEXT,
  UNIQUE (rule_set_key, requirement_key, version)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_requirement_rule_select ON requirement_rule (rule_set_key, status, action);
DROP TRIGGER IF EXISTS trg_requirement_rule_approve_counsel;
CREATE TRIGGER trg_requirement_rule_approve_counsel BEFORE UPDATE OF status ON requirement_rule
WHEN NEW.status = 'approved' AND (NEW.counsel_reference IS NULL OR length(trim(NEW.counsel_reference)) = 0 OR NEW.approved_by IS NULL OR NEW.approved_at IS NULL)
BEGIN SELECT RAISE(ABORT, 'RULE_SET_COUNSEL_REFERENCE_REQUIRED'); END;
DROP TRIGGER IF EXISTS trg_requirement_rule_approved_immutable;
CREATE TRIGGER trg_requirement_rule_approved_immutable BEFORE UPDATE ON requirement_rule
WHEN OLD.status <> 'draft' AND (NEW.counsel_reference IS NOT OLD.counsel_reference OR NEW.approved_by IS NOT OLD.approved_by OR NEW.approved_at IS NOT OLD.approved_at OR NEW.requirement_kind IS NOT OLD.requirement_kind OR NEW.params_json IS NOT OLD.params_json OR NEW.max_age_days IS NOT OLD.max_age_days OR NEW.action IS NOT OLD.action OR NEW.investor_kind IS NOT OLD.investor_kind OR NEW.investor_residency IS NOT OLD.investor_residency OR NEW.offering_basis IS NOT OLD.offering_basis OR NEW.legal_form IS NOT OLD.legal_form OR NEW.jurisdiction_code IS NOT OLD.jurisdiction_code)
BEGIN SELECT RAISE(ABORT, 'REQUIREMENT_RULE_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_requirement_rule_no_delete;
CREATE TRIGGER trg_requirement_rule_no_delete BEFORE DELETE ON requirement_rule
BEGIN SELECT RAISE(ABORT, 'REQUIREMENT_RULE_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS requirement_snapshot (
  id TEXT PRIMARY KEY CHECK (id = 'rqs_' || printf('%012d', seq)),
  seq INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id             TEXT NOT NULL,
  investor_id        TEXT NOT NULL,
  investor_entity_id TEXT,
  external_investor_ref TEXT,                   -- the lp-commit ext_ id when the subject was resolved from an email (LD-W1-21)
  subscription_id    TEXT,
  action             TEXT NOT NULL CHECK (action IN ('soft_circle','subscribe','commit','fund')),
  rule_set_key       TEXT NOT NULL,
  rule_set_version   INTEGER NOT NULL CHECK (rule_set_version > 0),
  rule_versions_json TEXT NOT NULL CHECK (json_valid(rule_versions_json)),
  result             TEXT NOT NULL CHECK (result IN ('satisfied','blocked','unavailable')),
  items_json         TEXT NOT NULL CHECK (json_valid(items_json)),
  consent_grant_id   TEXT,
  closing_id         TEXT,
  evaluated_at       TEXT NOT NULL CHECK (evaluated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  evaluated_by       TEXT NOT NULL
,
  changed_at TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_requirement_snapshot_no_update;
CREATE TRIGGER trg_requirement_snapshot_no_update BEFORE UPDATE ON requirement_snapshot
BEGIN SELECT RAISE(ABORT, 'REQUIREMENT_SNAPSHOT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_requirement_snapshot_no_delete;
CREATE TRIGGER trg_requirement_snapshot_no_delete BEFORE DELETE ON requirement_snapshot
BEGIN SELECT RAISE(ABORT, 'REQUIREMENT_SNAPSHOT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_requirement_snapshot_fork;
CREATE TRIGGER trg_requirement_snapshot_fork BEFORE INSERT ON requirement_snapshot
WHEN NOT EXISTS (SELECT 1 FROM requirement_snapshot WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM requirement_snapshot ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'REQUIREMENT_SNAPSHOT_FORK'); END;

CREATE INDEX IF NOT EXISTS idx_requirement_snapshot_subject ON requirement_snapshot (spv_id, investor_id, investor_entity_id, seq);
CREATE INDEX IF NOT EXISTS idx_requirement_snapshot_closing ON requirement_snapshot (closing_id) WHERE closing_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS requirement_decision_token (
  token           TEXT PRIMARY KEY CHECK (token GLOB 'rqt_*'),
  snapshot_id     TEXT NOT NULL UNIQUE,
  spv_id          TEXT NOT NULL,
  investor_id     TEXT NOT NULL,
  investor_entity_id TEXT,
  action          TEXT NOT NULL CHECK (action IN ('commit','fund')),
  issued_at       TEXT NOT NULL CHECK (issued_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  consumed_at     TEXT,
  consumed_by_ref TEXT
) STRICT;
DROP TRIGGER IF EXISTS trg_requirement_decision_token_once;
CREATE TRIGGER trg_requirement_decision_token_once BEFORE UPDATE OF consumed_at, consumed_by_ref ON requirement_decision_token
WHEN OLD.consumed_at IS NOT NULL AND (NEW.consumed_at IS NOT OLD.consumed_at OR NEW.consumed_by_ref IS NOT OLD.consumed_by_ref)
BEGIN SELECT RAISE(ABORT, 'DECISION_TOKEN_CONSUMED'); END;
DROP TRIGGER IF EXISTS trg_requirement_decision_token_no_delete;
CREATE TRIGGER trg_requirement_decision_token_no_delete BEFORE DELETE ON requirement_decision_token
BEGIN SELECT RAISE(ABORT, 'DECISION_TOKEN_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS verification_reuse_consent (
  id TEXT PRIMARY KEY CHECK (id = 'vrc_' || printf('%012d', seq)),
  seq INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  investor_id            TEXT NOT NULL,
  investor_entity_id     TEXT,
  spv_id                 TEXT NOT NULL,
  consent_grant_id       TEXT NOT NULL,
  consented_at           TEXT NOT NULL CHECK (consented_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  consent_text_sha256    TEXT NOT NULL CHECK (length(consent_text_sha256) = 64),
  disclosure_version_id  TEXT NOT NULL
,
  changed_at TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_verification_reuse_consent_no_update;
CREATE TRIGGER trg_verification_reuse_consent_no_update BEFORE UPDATE ON verification_reuse_consent
BEGIN SELECT RAISE(ABORT, 'REUSE_CONSENT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_verification_reuse_consent_no_delete;
CREATE TRIGGER trg_verification_reuse_consent_no_delete BEFORE DELETE ON verification_reuse_consent
BEGIN SELECT RAISE(ABORT, 'REUSE_CONSENT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_verification_reuse_consent_fork;
CREATE TRIGGER trg_verification_reuse_consent_fork BEFORE INSERT ON verification_reuse_consent
WHEN NOT EXISTS (SELECT 1 FROM verification_reuse_consent WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM verification_reuse_consent ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'REUSE_CONSENT_FORK'); END;

CREATE INDEX IF NOT EXISTS idx_verification_reuse_consent_subject ON verification_reuse_consent (spv_id, investor_id, investor_entity_id, seq);

CREATE TABLE IF NOT EXISTS admission_questionnaire (
  id                 TEXT PRIMARY KEY CHECK (id GLOB 'adq_*'),
  spv_id             TEXT NOT NULL,
  investor_id        TEXT NOT NULL,
  investor_entity_id TEXT,
  invitation_id      TEXT,
  relationship_basis TEXT,
  f9_acknowledged_at TEXT,
  residency          TEXT,
  amount_minor       INTEGER CHECK (amount_minor IS NULL OR amount_minor >= 0),
  currency           TEXT CHECK (currency IS NULL OR length(currency) = 3),
  unit_price_source  TEXT CHECK (unit_price_source IS NULL OR unit_price_source IN ('vehicle_terms')),
  answers_json       TEXT NOT NULL CHECK (json_valid(answers_json)),
  created_at         TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_at         TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  frozen_at          TEXT
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_admission_questionnaire_subject ON admission_questionnaire (spv_id, investor_id, COALESCE(investor_entity_id, ''));
DROP TRIGGER IF EXISTS trg_admission_questionnaire_frozen;
CREATE TRIGGER trg_admission_questionnaire_frozen BEFORE UPDATE ON admission_questionnaire
WHEN OLD.frozen_at IS NOT NULL AND (NEW.frozen_at IS NOT OLD.frozen_at OR NEW.answers_json IS NOT OLD.answers_json OR NEW.amount_minor IS NOT OLD.amount_minor OR NEW.relationship_basis IS NOT OLD.relationship_basis OR NEW.residency IS NOT OLD.residency OR NEW.f9_acknowledged_at IS NOT OLD.f9_acknowledged_at)
BEGIN SELECT RAISE(ABORT, 'ADMISSION_QUESTIONNAIRE_FROZEN'); END;
DROP TRIGGER IF EXISTS trg_admission_questionnaire_no_delete;
CREATE TRIGGER trg_admission_questionnaire_no_delete BEFORE DELETE ON admission_questionnaire
BEGIN SELECT RAISE(ABORT, 'ADMISSION_QUESTIONNAIRE_NO_DELETE'); END;

ALTER TABLE spv_subscription ADD COLUMN requirement_snapshot_id TEXT;
ALTER TABLE spv_subscription ADD COLUMN provenance TEXT CHECK (provenance IS NULL OR provenance IN ('managed','pre_managed','legacy_import'));

-- A-W1-G2-05: approved identity and lifecycle coverage authorised at build review.
DROP TRIGGER IF EXISTS trg_requirement_rule_approved_identity_immutable;
CREATE TRIGGER trg_requirement_rule_approved_identity_immutable BEFORE UPDATE ON requirement_rule
WHEN OLD.status <> 'draft' AND (
  NEW.rule_set_key IS NOT OLD.rule_set_key OR NEW.requirement_key IS NOT OLD.requirement_key OR
  NEW.requirement_kind IS NOT OLD.requirement_kind OR NEW.version IS NOT OLD.version OR
  NEW.guidance_key IS NOT OLD.guidance_key OR NEW.params_json IS NOT OLD.params_json OR
  NEW.status = 'draft' OR
  (NEW.status IS NOT OLD.status AND NOT (OLD.status = 'approved' AND NEW.status = 'retired'))
)
BEGIN SELECT RAISE(ABORT, 'REQUIREMENT_RULE_IMMUTABLE'); END;

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_residency_soft_circle_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', NULL, 'investor', NULL, 'soft_circle', 'residency_declared', 'residency', '1', 'draft', NULL, 'requirements.item.residency', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_investor_disclosure_soft_circle_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', NULL, 'investor', NULL, 'soft_circle', 'disclosure_accepted', 'investor_disclosure_soft_circle', '1', 'draft', NULL, 'requirements.item.investor_disclosure', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_private_issuer_relationship_soft_circle_any_private_issuer', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'private_issuer', NULL, 'investor', '{"attestation_type_key":"ca_private_issuer_relationship"}', 'soft_circle', 'relationship_eligibility', 'private_issuer_relationship', '1', 'draft', NULL, 'requirements.item.private_issuer_relationship', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_accreditation_declaration_soft_circle_any_accredited_investor', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'accredited_investor', '365', 'investor', '{"min_version":4}', 'soft_circle', 'accreditation_declared', 'accreditation_declaration_soft_circle', '1', 'draft', NULL, 'requirements.item.accreditation_declaration', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_holder_cap_subscribe_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', NULL, 'administrator', '{"cap_source":"counsel_required"}', 'subscribe', 'holder_cap_within_limit', 'holder_cap_subscribe', '1', 'draft', NULL, 'requirements.item.holder_cap', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_investor_disclosure_subscribe_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', NULL, 'investor', NULL, 'subscribe', 'disclosure_accepted', 'investor_disclosure_subscribe', '1', 'draft', NULL, 'requirements.item.investor_disclosure', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_portfolio_vote_policy_recorded_subscribe_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', NULL, 'investor', '{"when":{"founder_initiated":1},"vehicle_field":"portfolio_vote_policy"}', 'subscribe', 'residency_declared', 'portfolio_vote_policy_recorded', '1', 'draft', NULL, 'requirements.item.portfolio_vote_policy_recorded', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_identity_commit_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', NULL, 'partner', NULL, 'commit', 'identity_verified', 'identity', '1', 'draft', NULL, 'requirements.item.identity', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_screening_commit_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', '365', 'partner', NULL, 'commit', 'screening_clear', 'screening', '1', 'draft', NULL, 'requirements.item.screening', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_accreditation_declaration_commit_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', '365', 'investor', '{"min_version":4}', 'commit', 'accreditation_declared', 'accreditation_declaration_commit', '1', 'draft', NULL, 'requirements.item.accreditation_declaration', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_portfolio_vote_disclosure_acknowledged_commit_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', NULL, 'investor', '{"when":{"portfolio_vote_policy":"proxy_company_non_material"},"attestation_type_key":"portfolio_vote_disclosure"}', 'commit', 'relationship_eligibility', 'portfolio_vote_disclosure_acknowledged', '1', 'draft', NULL, 'requirements.item.portfolio_vote_disclosure_acknowledged', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_subscription_agreement_commit_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', NULL, 'investor', '{"document_kind":"subscription_agreement"}', 'commit', 'document_signed', 'subscription_agreement', '1', 'draft', NULL, 'requirements.item.subscription_agreement', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_beneficial_owners_commit_entity_any', 'ca_managed_v1', 'canadian_lp', NULL, 'entity', 'any', 'any', NULL, 'investor', NULL, 'commit', 'beneficial_owners', 'beneficial_owners', '1', 'draft', NULL, 'requirements.item.beneficial_owners', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_entity_registry_commit_entity_any', 'ca_managed_v1', 'canadian_lp', NULL, 'entity', 'any', 'any', NULL, 'investor', NULL, 'commit', 'entity_registry_evidence', 'entity_registry', '1', 'draft', NULL, 'requirements.item.entity_registry', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_ownership_commit_entity_any', 'ca_managed_v1', 'canadian_lp', NULL, 'entity', 'any', 'any', '365', 'investor', NULL, 'commit', 'ownership_confirmed', 'ownership', '1', 'draft', NULL, 'requirements.item.ownership', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_signatory_commit_entity_any', 'ca_managed_v1', 'canadian_lp', NULL, 'entity', 'any', 'any', NULL, 'investor', NULL, 'commit', 'signatory_authority', 'signatory', '1', 'draft', NULL, 'requirements.item.signatory', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_holder_cap_commit_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', NULL, 'administrator', '{"cap_source":"counsel_required"}', 'commit', 'holder_cap_within_limit', 'holder_cap_commit', '1', 'draft', NULL, 'requirements.item.holder_cap', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_bank_details_fund_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', NULL, 'investor', NULL, 'fund', 'bank_detail_active', 'bank_details', '1', 'draft', NULL, 'requirements.item.bank_details', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_tax_identity_fund_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', NULL, 'investor', NULL, 'fund', 'tax_identity', 'tax_identity', '1', 'draft', NULL, 'requirements.item.tax_identity', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_ca_managed_v1_tax_form_fund_any_any', 'ca_managed_v1', 'canadian_lp', NULL, 'any', 'any', 'any', NULL, 'investor', NULL, 'fund', 'tax_form_current', 'tax_form', '1', 'draft', NULL, 'requirements.item.tax_form', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_residency_soft_circle_any_any', 'us_managed_v1', 'delaware', NULL, 'any', 'any', 'any', NULL, 'investor', NULL, 'soft_circle', 'residency_declared', 'residency', '1', 'draft', NULL, 'requirements.item.residency', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_investor_disclosure_soft_circle_any_any', 'us_managed_v1', 'delaware', NULL, 'any', 'any', 'any', NULL, 'investor', NULL, 'soft_circle', 'disclosure_accepted', 'investor_disclosure', '1', 'draft', NULL, 'requirements.item.investor_disclosure', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_holder_cap_subscribe_any_any', 'us_managed_v1', 'delaware', NULL, 'any', 'any', 'any', NULL, 'administrator', '{"cap_source":"counsel_required"}', 'subscribe', 'holder_cap_within_limit', 'holder_cap_subscribe', '1', 'draft', NULL, 'requirements.item.holder_cap', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_portfolio_vote_policy_recorded_subscribe_any_any', 'us_managed_v1', 'delaware', NULL, 'any', 'any', 'any', NULL, 'investor', '{"when":{"founder_initiated":1},"vehicle_field":"portfolio_vote_policy"}', 'subscribe', 'residency_declared', 'portfolio_vote_policy_recorded', '1', 'draft', NULL, 'requirements.item.portfolio_vote_policy_recorded', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_accreditation_declaration_commit_any_506b', 'us_managed_v1', 'delaware', NULL, 'any', 'any', '506b', '365', 'investor', '{"min_version":4}', 'commit', 'accreditation_declared', 'accreditation_declaration', '1', 'draft', NULL, 'requirements.item.accreditation_declaration', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_accreditation_verified_commit_any_506c', 'us_managed_v1', 'delaware', NULL, 'any', 'any', '506c', NULL, 'partner', NULL, 'commit', 'accreditation_verified', 'accreditation_verified', '1', 'draft', NULL, 'requirements.item.accreditation_verified', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_identity_commit_any_any', 'us_managed_v1', 'delaware', NULL, 'any', 'any', 'any', NULL, 'partner', NULL, 'commit', 'identity_verified', 'identity', '1', 'draft', NULL, 'requirements.item.identity', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_screening_commit_any_any', 'us_managed_v1', 'delaware', NULL, 'any', 'any', 'any', '365', 'partner', NULL, 'commit', 'screening_clear', 'screening', '1', 'draft', NULL, 'requirements.item.screening', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_subscription_agreement_commit_any_any', 'us_managed_v1', 'delaware', NULL, 'any', 'any', 'any', NULL, 'investor', '{"document_kind":"subscription_agreement"}', 'commit', 'document_signed', 'subscription_agreement', '1', 'draft', NULL, 'requirements.item.subscription_agreement', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_portfolio_vote_disclosure_acknowledged_commit_any_any', 'us_managed_v1', 'delaware', NULL, 'any', 'any', 'any', NULL, 'investor', '{"when":{"portfolio_vote_policy":"proxy_company_non_material"},"attestation_type_key":"portfolio_vote_disclosure"}', 'commit', 'relationship_eligibility', 'portfolio_vote_disclosure_acknowledged', '1', 'draft', NULL, 'requirements.item.portfolio_vote_disclosure_acknowledged', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_beneficial_owners_commit_entity_any', 'us_managed_v1', 'delaware', NULL, 'entity', 'any', 'any', NULL, 'investor', NULL, 'commit', 'beneficial_owners', 'beneficial_owners', '1', 'draft', NULL, 'requirements.item.beneficial_owners', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_entity_registry_commit_entity_any', 'us_managed_v1', 'delaware', NULL, 'entity', 'any', 'any', NULL, 'investor', NULL, 'commit', 'entity_registry_evidence', 'entity_registry', '1', 'draft', NULL, 'requirements.item.entity_registry', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_ownership_commit_entity_any', 'us_managed_v1', 'delaware', NULL, 'entity', 'any', 'any', '365', 'investor', NULL, 'commit', 'ownership_confirmed', 'ownership', '1', 'draft', NULL, 'requirements.item.ownership', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_signatory_commit_entity_any', 'us_managed_v1', 'delaware', NULL, 'entity', 'any', 'any', NULL, 'investor', NULL, 'commit', 'signatory_authority', 'signatory', '1', 'draft', NULL, 'requirements.item.signatory', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_holder_cap_commit_any_any', 'us_managed_v1', 'delaware', NULL, 'any', 'any', 'any', NULL, 'administrator', '{"cap_source":"counsel_required"}', 'commit', 'holder_cap_within_limit', 'holder_cap_commit', '1', 'draft', NULL, 'requirements.item.holder_cap', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_bank_details_fund_any_any', 'us_managed_v1', 'delaware', NULL, 'any', 'any', 'any', NULL, 'investor', NULL, 'fund', 'bank_detail_active', 'bank_details', '1', 'draft', NULL, 'requirements.item.bank_details', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_tax_identity_fund_any_any', 'us_managed_v1', 'delaware', NULL, 'any', 'any', 'any', NULL, 'investor', NULL, 'fund', 'tax_identity', 'tax_identity', '1', 'draft', NULL, 'requirements.item.tax_identity', '2026-11-06T00:00:00.000Z', 'migration:0263');

INSERT OR IGNORE INTO requirement_rule (id, rule_set_key, jurisdiction_code, legal_form, investor_kind, investor_residency, offering_basis, max_age_days, evidence_owner, params_json, action, requirement_kind, requirement_key, version, status, counsel_reference, guidance_key, created_at, created_by) VALUES ('rqr_us_managed_v1_tax_form_fund_any_any', 'us_managed_v1', 'delaware', NULL, 'any', 'any', 'any', NULL, 'investor', NULL, 'fund', 'tax_form_current', 'tax_form', '1', 'draft', NULL, 'requirements.item.tax_form', '2026-11-06T00:00:00.000Z', 'migration:0263');
