-- 0239_company_referral_requests.sql
-- Referral-program-only founder help requests and restart-safe engagement conversion.

CREATE TABLE IF NOT EXISTS referral_help_request (
  id TEXT PRIMARY KEY NOT NULL,
  referral_id TEXT NOT NULL REFERENCES company_referral(id) ON DELETE RESTRICT,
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
    state IN ('requested','acknowledged','accepted','declined','cancelled','expired','converted')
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
  UNIQUE(requester_user_id, operation_key)
);
CREATE INDEX IF NOT EXISTS idx_referral_help_request_company
  ON referral_help_request(company_id, created_at);
CREATE INDEX IF NOT EXISTS idx_referral_help_request_partner
  ON referral_help_request(partner_id, state, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS ux_referral_help_request_open
  ON referral_help_request(referral_id, purpose)
  WHERE state IN ('requested','acknowledged','accepted');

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
CREATE INDEX IF NOT EXISTS idx_referral_conversion_partner_company
  ON referral_engagement_conversion(partner_id, company_id, state);

CREATE TABLE IF NOT EXISTS company_referral_engagement_designation (
  referral_id TEXT PRIMARY KEY NOT NULL REFERENCES company_referral(id) ON DELETE RESTRICT,
  company_id TEXT NOT NULL,
  engagement_id TEXT NOT NULL,
  founder_user_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS trg_referral_help_request_no_delete
BEFORE DELETE ON referral_help_request
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_HELP_REQUEST_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_help_request_identity_immutable
BEFORE UPDATE OF referral_id, company_id, partner_id, requester_user_id,
  operation_key, purpose, message, contact_snapshot_json, contact_digest,
  terms_json, terms_version, response_due_at, expires_at, created_at
ON referral_help_request
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_HELP_REQUEST_SNAPSHOT_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_help_request_terminal
BEFORE UPDATE ON referral_help_request
WHEN OLD.state IN ('declined','cancelled','expired','converted')
 AND (
   NEW.state IS NOT OLD.state
   OR NEW.version IS NOT OLD.version
   OR NEW.accepted_mode IS NOT OLD.accepted_mode
   OR NEW.accepted_scope_json IS NOT OLD.accepted_scope_json
 )
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_HELP_REQUEST_TERMINAL');
END;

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

CREATE TRIGGER IF NOT EXISTS trg_referral_engagement_designation_no_delete
BEFORE DELETE ON company_referral_engagement_designation
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_ENGAGEMENT_DESIGNATION_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_company_referral_superseded_immutable
BEFORE UPDATE OF superseded_at ON company_referral
WHEN OLD.superseded_at IS NOT NULL AND NEW.superseded_at IS NOT OLD.superseded_at
BEGIN
  SELECT RAISE(ABORT, 'COMPANY_REFERRAL_SUPERSEDED_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_company_referral_designation_requires_supersession
BEFORE UPDATE OF designated_engagement_id ON company_referral
WHEN NEW.designated_engagement_id IS NOT NULL AND NEW.superseded_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'COMPANY_REFERRAL_DESIGNATION_REQUIRES_SUPERSESSION');
END;

-- Existing managed-founder creation remains the canonical non-program path.
-- A newly ACTIVE engagement permanently retires the referral-only badge in the
-- same SQLite statement; it grants no authority beyond the engagement itself.
CREATE TRIGGER IF NOT EXISTS trg_referral_badge_supersede_on_active_engagement_insert
AFTER INSERT ON mf_engagement
WHEN NEW.status = 'ACTIVE'
BEGIN
  UPDATE company_referral
     SET superseded_at = COALESCE(
           superseded_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')
         ),
         designated_engagement_id = COALESCE(designated_engagement_id, NEW.id)
   WHERE company_id = NEW.company_id
     AND bound_at IS NOT NULL
     AND superseded_at IS NULL;
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_badge_supersede_on_engagement_activation
AFTER UPDATE OF status ON mf_engagement
WHEN NEW.status = 'ACTIVE' AND OLD.status IS NOT 'ACTIVE'
BEGIN
  UPDATE company_referral
     SET superseded_at = COALESCE(
           superseded_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')
         ),
         designated_engagement_id = COALESCE(designated_engagement_id, NEW.id)
   WHERE company_id = NEW.company_id
     AND bound_at IS NOT NULL
     AND superseded_at IS NULL;
END;

-- One-time deterministic compatibility for an existing single ACTIVE
-- engagement. Ambiguous companies remain undesignated and render review.
UPDATE company_referral
   SET superseded_at = COALESCE(
         superseded_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')
       ),
       designated_engagement_id = (
         SELECT e.id FROM mf_engagement e
          WHERE e.company_id = company_referral.company_id
            AND e.status = 'ACTIVE'
          ORDER BY e.id LIMIT 1
       )
 WHERE superseded_at IS NULL
   AND bound_at IS NOT NULL
   AND 1 = (
     SELECT COUNT(*) FROM mf_engagement e
      WHERE e.company_id = company_referral.company_id
        AND e.status = 'ACTIVE'
   );
