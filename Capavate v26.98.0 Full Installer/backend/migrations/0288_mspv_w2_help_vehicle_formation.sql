-- MSPV Wave 2 · G2b · W2-10 help-request purposes, vehicle formation requests and the founder acceptance
-- document link (WAVE2_DDL.md v3.8, 0288). Not re-apply safe: the referral_help_request rebuild runs once
-- through the migration runner, or through the harness installer when purpose_key is absent. At boot
-- ensureCompanyReferralRequestSchema applies only the IF NOT EXISTS statements of this file.

CREATE TABLE IF NOT EXISTS help_request_purpose (
  key                      TEXT PRIMARY KEY,
  label_guidance_key       TEXT NOT NULL,
  description_guidance_key TEXT NOT NULL,
  enabled                  INTEGER NOT NULL CHECK (enabled IN (0,1)),
  sort                     INTEGER NOT NULL DEFAULT 0,
  legacy_label             TEXT,
  created_at               TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*')
) STRICT;
INSERT OR IGNORE INTO help_request_purpose (key, label_guidance_key, description_guidance_key, enabled, sort, legacy_label, created_at) VALUES
  ('round_preparation','help_request.purpose.round_preparation.label','help_request.purpose.round_preparation.description',1,10,NULL,'2026-11-07T00:00:00.000Z'),
  ('capital_sourcing','help_request.purpose.capital_sourcing.label','help_request.purpose.capital_sourcing.description',1,20,NULL,'2026-11-07T00:00:00.000Z'),
  ('advisory','help_request.purpose.advisory.label','help_request.purpose.advisory.description',1,30,NULL,'2026-11-07T00:00:00.000Z'),
  ('vehicle_formation','help_request.purpose.vehicle_formation.label','help_request.purpose.vehicle_formation.description',1,40,NULL,'2026-11-07T00:00:00.000Z');
INSERT OR IGNORE INTO help_request_purpose (key, label_guidance_key, description_guidance_key, enabled, sort, legacy_label, created_at)
  SELECT DISTINCT 'legacy:' || purpose, 'help_request.purpose.legacy.label', 'help_request.purpose.legacy.description', 0, 900, purpose, '2026-11-07T00:00:00.000Z'
  FROM referral_help_request WHERE purpose NOT IN ('round_preparation','capital_sourcing','advisory');

DROP TABLE IF EXISTS referral_engagement_conversion__w2;
CREATE TABLE referral_engagement_conversion__w2 AS SELECT * FROM referral_engagement_conversion;
DROP TABLE IF EXISTS referral_help_request__w2;
CREATE TABLE referral_help_request__w2 (
  id TEXT PRIMARY KEY NOT NULL,
  referral_id TEXT REFERENCES company_referral(id) ON DELETE RESTRICT,
  company_id TEXT NOT NULL,
  partner_id TEXT NOT NULL,
  requester_user_id TEXT NOT NULL,
  operation_key TEXT NOT NULL,
  purpose TEXT NOT NULL,
  message TEXT NOT NULL,
  contact_snapshot_json TEXT NOT NULL,
  contact_digest TEXT NOT NULL CHECK (
    length(contact_digest) = 64 AND contact_digest NOT GLOB '*[^0-9a-f]*'
  ),
  terms_json TEXT NOT NULL,
  terms_version INTEGER NOT NULL CHECK (terms_version >= 1),
  state TEXT NOT NULL CHECK (
    state IN ('requested','acknowledged','accepted','declined','cancelled','expired','converted','fulfilled')
  ),
  version INTEGER NOT NULL CHECK (version >= 1),
  response_due_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  decline_reason TEXT,
  accepted_by TEXT,
  accepted_seat_id TEXT,
  accepted_sub_role TEXT,
  accepted_mode TEXT CHECK (accepted_mode IS NULL OR accepted_mode IN ('A','B')),
  accepted_scope_json TEXT,
  acceptance_version INTEGER,
  authority_artifact_ref TEXT,
  authority_expires_at TEXT,
  founder_confirmed_by TEXT,
  founder_confirmed_acceptance_version INTEGER,
  created_at TEXT NOT NULL,
  responded_at TEXT,
  cancelled_at TEXT,
  delivery_state TEXT NOT NULL DEFAULT 'pending'
    CHECK (delivery_state IN ('not_wired','pending','queued','failed')),
  consortium_link_id TEXT,
  purpose_key TEXT NOT NULL REFERENCES help_request_purpose(key),
  round_id TEXT,
  intended_investor_count INTEGER CHECK (intended_investor_count IS NULL OR intended_investor_count >= 0),
  company_pays_formation INTEGER NOT NULL DEFAULT 0 CHECK (company_pays_formation IN (0,1)),
  fee_quote_json TEXT CHECK (fee_quote_json IS NULL OR json_valid(fee_quote_json)),
  fulfilled_draft_id TEXT,
  UNIQUE(requester_user_id, operation_key),
  CHECK ((referral_id IS NOT NULL) + (consortium_link_id IS NOT NULL) = 1),
  CHECK (purpose_key <> 'vehicle_formation' OR round_id IS NOT NULL)
);
INSERT INTO referral_help_request__w2 (id, referral_id, company_id, partner_id, requester_user_id, operation_key, purpose, message, contact_snapshot_json, contact_digest, terms_json, terms_version, state, version, response_due_at, expires_at, decline_reason, accepted_by, accepted_seat_id, accepted_sub_role, accepted_mode, accepted_scope_json, acceptance_version, authority_artifact_ref, authority_expires_at, founder_confirmed_by, founder_confirmed_acceptance_version, created_at, responded_at, cancelled_at, delivery_state, consortium_link_id, purpose_key, round_id, intended_investor_count, company_pays_formation, fee_quote_json, fulfilled_draft_id)
  SELECT id, referral_id, company_id, partner_id, requester_user_id, operation_key, purpose, message, contact_snapshot_json, contact_digest, terms_json, terms_version, state, version, response_due_at, expires_at, decline_reason, accepted_by, accepted_seat_id, accepted_sub_role, accepted_mode, accepted_scope_json, acceptance_version, authority_artifact_ref, authority_expires_at, founder_confirmed_by, founder_confirmed_acceptance_version, created_at, responded_at, cancelled_at, delivery_state, NULL,
         CASE WHEN purpose IN ('round_preparation','capital_sourcing','advisory') THEN purpose ELSE 'legacy:' || purpose END,
         NULL, NULL, 0, NULL, NULL FROM referral_help_request;
DROP TABLE referral_engagement_conversion;
DROP TABLE referral_help_request;
PRAGMA legacy_alter_table = ON;
ALTER TABLE referral_help_request__w2 RENAME TO referral_help_request;
PRAGMA legacy_alter_table = OFF;
CREATE TABLE IF NOT EXISTS referral_engagement_conversion (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE REFERENCES referral_help_request(id) ON DELETE RESTRICT,
  company_id TEXT NOT NULL,
  partner_id TEXT NOT NULL,
  founder_operation_key TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','converted','review_required')),
  attribution_id TEXT,
  engagement_id TEXT,
  failure_code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(company_id, founder_operation_key)
);
INSERT INTO referral_engagement_conversion (id, request_id, company_id, partner_id, founder_operation_key, state, attribution_id, engagement_id, failure_code, created_at, updated_at) SELECT id, request_id, company_id, partner_id, founder_operation_key, state, attribution_id, engagement_id, failure_code, created_at, updated_at FROM referral_engagement_conversion__w2;
DROP TABLE referral_engagement_conversion__w2;
CREATE INDEX IF NOT EXISTS idx_referral_help_request_company ON referral_help_request(company_id, state, created_at);
CREATE INDEX IF NOT EXISTS idx_referral_help_request_partner ON referral_help_request(partner_id, state, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS ux_referral_help_request_open ON referral_help_request(referral_id, purpose)
  WHERE referral_id IS NOT NULL AND state IN ('requested','acknowledged','accepted') AND purpose_key <> 'vehicle_formation';
CREATE UNIQUE INDEX IF NOT EXISTS ux_help_request_open_link ON referral_help_request(consortium_link_id, purpose_key)
  WHERE referral_id IS NULL AND state IN ('requested','acknowledged','accepted') AND purpose_key <> 'vehicle_formation';
CREATE UNIQUE INDEX IF NOT EXISTS ux_help_request_open_formation ON referral_help_request(company_id, round_id)
  WHERE state IN ('requested','acknowledged','accepted') AND purpose_key = 'vehicle_formation';
CREATE INDEX IF NOT EXISTS idx_referral_conversion_partner_company ON referral_engagement_conversion(partner_id, company_id, state);
CREATE TRIGGER IF NOT EXISTS trg_referral_help_request_no_delete BEFORE DELETE ON referral_help_request
BEGIN SELECT RAISE(ABORT, 'REFERRAL_HELP_REQUEST_HISTORY_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS trg_referral_help_request_identity_immutable
BEFORE UPDATE OF referral_id, consortium_link_id, purpose_key, round_id, intended_investor_count, company_pays_formation, fee_quote_json,
  company_id, partner_id, requester_user_id, operation_key, purpose, message, contact_snapshot_json, contact_digest,
  terms_json, terms_version, response_due_at, expires_at, created_at
ON referral_help_request
BEGIN SELECT RAISE(ABORT, 'REFERRAL_HELP_REQUEST_SNAPSHOT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS trg_referral_help_request_fulfilled_draft_once
BEFORE UPDATE OF fulfilled_draft_id ON referral_help_request
WHEN OLD.fulfilled_draft_id IS NOT NULL AND NEW.fulfilled_draft_id IS NOT OLD.fulfilled_draft_id
BEGIN SELECT RAISE(ABORT, 'REFERRAL_HELP_REQUEST_FULFILLED_ONCE'); END;
CREATE TRIGGER IF NOT EXISTS trg_referral_help_request_terminal BEFORE UPDATE ON referral_help_request
WHEN OLD.state IN ('declined','cancelled','expired','converted','fulfilled')
 AND (NEW.state IS NOT OLD.state OR NEW.version IS NOT OLD.version OR NEW.accepted_mode IS NOT OLD.accepted_mode OR NEW.accepted_scope_json IS NOT OLD.accepted_scope_json)
BEGIN SELECT RAISE(ABORT, 'REFERRAL_HELP_REQUEST_TERMINAL'); END;
CREATE TRIGGER IF NOT EXISTS trg_referral_conversion_no_delete
BEFORE DELETE ON referral_engagement_conversion
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_CONVERSION_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_conversion_identity_immutable
BEFORE UPDATE OF request_id, company_id, partner_id, founder_operation_key, created_at
ON referral_engagement_conversion
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_CONVERSION_IDENTITY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_conversion_converted_terminal
BEFORE UPDATE ON referral_engagement_conversion
WHEN OLD.state = 'converted' AND (
  NEW.state IS NOT OLD.state
  OR NEW.attribution_id IS NOT OLD.attribution_id
  OR NEW.engagement_id IS NOT OLD.engagement_id
)
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_CONVERSION_TERMINAL');
END;

ALTER TABLE spv_wizard_draft ADD COLUMN formation_request_id TEXT;

CREATE TABLE IF NOT EXISTS founder_acceptance_document_link (
  id                    TEXT PRIMARY KEY,
  acceptance_id         TEXT NOT NULL,
  document_instance_id  TEXT NOT NULL,
  render_mode           TEXT NOT NULL CHECK (render_mode IN ('template','summary_fallback')),
  template_id           TEXT,
  created_at            TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (acceptance_id)
) STRICT;
DROP TRIGGER IF EXISTS trg_founder_acceptance_document_link_no_update;
CREATE TRIGGER trg_founder_acceptance_document_link_no_update BEFORE UPDATE ON founder_acceptance_document_link
BEGIN SELECT RAISE(ABORT, 'FOUNDER_ACCEPTANCE_DOCUMENT_LINK_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_founder_acceptance_document_link_no_delete;
CREATE TRIGGER trg_founder_acceptance_document_link_no_delete BEFORE DELETE ON founder_acceptance_document_link
BEGIN SELECT RAISE(ABORT, 'FOUNDER_ACCEPTANCE_DOCUMENT_LINK_NO_DELETE'); END;
