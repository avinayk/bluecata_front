-- 0237_company_referral_program.sql
-- R1 Consortium Partner referral program: durable code/terms, company usage
-- ledger, pending selection and strict transaction-local program audit.
-- SQLite; idempotent; deliberately seeds no production offer or referral.

CREATE TABLE IF NOT EXISTS partner_company_referral_code (
  id TEXT PRIMARY KEY NOT NULL,
  partner_id TEXT NOT NULL,
  normalized_code TEXT NOT NULL COLLATE NOCASE
    CHECK (
      length(normalized_code) BETWEEN 3 AND 32
      AND normalized_code = upper(normalized_code)
      AND normalized_code NOT GLOB '*[^A-Z0-9_-]*'
    ),
  status TEXT NOT NULL CHECK (status IN ('active','retired')),
  version INTEGER NOT NULL CHECK (version >= 1),
  max_referrals INTEGER NOT NULL CHECK (max_referrals >= 1),
  terms_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_referral_code_normalized
  ON partner_company_referral_code(normalized_code COLLATE NOCASE);
CREATE UNIQUE INDEX IF NOT EXISTS ux_referral_code_one_active_partner
  ON partner_company_referral_code(partner_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS company_referral (
  id TEXT PRIMARY KEY NOT NULL,
  code_id TEXT NOT NULL REFERENCES partner_company_referral_code(id) ON DELETE RESTRICT,
  partner_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  operation_key TEXT NOT NULL,
  registration_fingerprint TEXT NOT NULL
    CHECK (
      length(registration_fingerprint) = 64
      AND registration_fingerprint NOT GLOB '*[^0-9a-f]*'
    ),
  source TEXT NOT NULL CHECK (source IN ('public_code','approved_email','partner_client')),
  promotion_id TEXT,
  state TEXT NOT NULL CHECK (state IN ('binding','binding_review','bound','voided','revoked')),
  terms_json TEXT NOT NULL,
  code_version INTEGER NOT NULL CHECK (code_version >= 1),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  bound_at TEXT,
  superseded_at TEXT,
  designated_engagement_id TEXT,
  voided_at TEXT,
  void_reason TEXT,
  revoked_at TEXT,
  revoke_reason TEXT,
  CHECK (
    (state IN ('binding','binding_review','voided') AND bound_at IS NULL)
    OR (state IN ('bound','revoked') AND bound_at IS NOT NULL)
  ),
  CHECK (source <> 'approved_email' OR promotion_id IS NOT NULL),
  UNIQUE(actor_id, operation_key),
  UNIQUE(company_id)
);
CREATE INDEX IF NOT EXISTS idx_company_referral_code_capacity
  ON company_referral(code_id, state, bound_at);
CREATE INDEX IF NOT EXISTS idx_company_referral_partner
  ON company_referral(partner_id, created_at);
CREATE INDEX IF NOT EXISTS idx_company_referral_actor_fingerprint
  ON company_referral(actor_id, code_id, registration_fingerprint, state);

-- A dedicated typed row is used instead of the generic RAM-mirrored KV shim:
-- selection reads must be DB truth and fail closed, while reserving no capacity.
CREATE TABLE IF NOT EXISTS company_referral_selection (
  user_id TEXT PRIMARY KEY NOT NULL,
  normalized_code TEXT NOT NULL,
  expected_code_version INTEGER,
  selected_at TEXT NOT NULL
);

-- Approved email referrals explicitly enrolled into this program. Email is
-- represented only by a normalized SHA-256 digest; the legacy provisional KV
-- row retains delivery data. Rows are tombstones for the legacy-drain guard.
CREATE TABLE IF NOT EXISTS company_referral_program_claim (
  promotion_id TEXT PRIMARY KEY NOT NULL,
  partner_id TEXT NOT NULL,
  target_email_hash TEXT NOT NULL
    CHECK (
      length(target_email_hash) = 64
      AND target_email_hash NOT GLOB '*[^0-9a-f]*'
    ),
  legacy_kv_key TEXT NOT NULL,
  code_id TEXT NOT NULL REFERENCES partner_company_referral_code(id) ON DELETE RESTRICT,
  code_version INTEGER NOT NULL CHECK (code_version >= 1),
  state TEXT NOT NULL CHECK (state IN ('pending','bound')),
  claimed_user_id TEXT,
  company_id TEXT,
  referral_id TEXT,
  enrolled_at TEXT NOT NULL,
  enrolled_by TEXT NOT NULL,
  bound_at TEXT,
  CHECK (
    (state = 'pending' AND company_id IS NULL AND referral_id IS NULL AND bound_at IS NULL)
    OR
    (state = 'bound' AND claimed_user_id IS NOT NULL AND company_id IS NOT NULL
      AND referral_id IS NOT NULL AND bound_at IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_referral_program_claim_email
  ON company_referral_program_claim(target_email_hash, state);
CREATE INDEX IF NOT EXISTS idx_referral_program_claim_partner
  ON company_referral_program_claim(partner_id, state);

-- Kept program-local to avoid an import cycle with adminPlatformStore. Every
-- audited mutation inserts here on the same raw SQLite transaction.
CREATE TABLE IF NOT EXISTS company_referral_program_audit (
  id TEXT PRIMARY KEY NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_referral_program_audit_entity
  ON company_referral_program_audit(entity_type, entity_id, created_at);

CREATE TRIGGER IF NOT EXISTS trg_referral_code_no_delete
BEFORE DELETE ON partner_company_referral_code
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_CODE_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_code_identity_immutable
BEFORE UPDATE OF partner_id, normalized_code ON partner_company_referral_code
WHEN NEW.partner_id IS NOT OLD.partner_id OR NEW.normalized_code IS NOT OLD.normalized_code
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_CODE_IDENTITY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_company_referral_no_delete
BEFORE DELETE ON company_referral
BEGIN
  SELECT RAISE(ABORT, 'COMPANY_REFERRAL_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_company_referral_snapshot_immutable
BEFORE UPDATE OF code_id, partner_id, company_id, actor_id, operation_key,
  registration_fingerprint, source, promotion_id, terms_json, code_version,
  starts_at, ends_at, created_at
ON company_referral
WHEN NEW.code_id IS NOT OLD.code_id
  OR NEW.partner_id IS NOT OLD.partner_id
  OR NEW.company_id IS NOT OLD.company_id
  OR NEW.actor_id IS NOT OLD.actor_id
  OR NEW.operation_key IS NOT OLD.operation_key
  OR NEW.registration_fingerprint IS NOT OLD.registration_fingerprint
  OR NEW.source IS NOT OLD.source
  OR NEW.promotion_id IS NOT OLD.promotion_id
  OR NEW.terms_json IS NOT OLD.terms_json
  OR NEW.code_version IS NOT OLD.code_version
  OR NEW.starts_at IS NOT OLD.starts_at
  OR NEW.ends_at IS NOT OLD.ends_at
  OR NEW.created_at IS NOT OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'COMPANY_REFERRAL_SNAPSHOT_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_program_claim_no_delete
BEFORE DELETE ON company_referral_program_claim
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_PROGRAM_CLAIM_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_program_claim_identity_immutable
BEFORE UPDATE OF promotion_id, partner_id, target_email_hash, legacy_kv_key,
  code_id, code_version, enrolled_at, enrolled_by
ON company_referral_program_claim
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_PROGRAM_CLAIM_IDENTITY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_program_claim_bound_immutable
BEFORE UPDATE ON company_referral_program_claim
WHEN OLD.state = 'bound' AND (
  NEW.state IS NOT OLD.state
  OR NEW.claimed_user_id IS NOT OLD.claimed_user_id
  OR NEW.company_id IS NOT OLD.company_id
  OR NEW.referral_id IS NOT OLD.referral_id
  OR NEW.bound_at IS NOT OLD.bound_at
)
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_PROGRAM_CLAIM_BOUND_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_company_referral_bound_at_immutable
BEFORE UPDATE OF bound_at ON company_referral
WHEN OLD.bound_at IS NOT NULL AND NEW.bound_at IS NOT OLD.bound_at
BEGIN
  SELECT RAISE(ABORT, 'COMPANY_REFERRAL_BOUND_AT_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_company_referral_voided_terminal
BEFORE UPDATE ON company_referral
WHEN OLD.state = 'voided' AND (
  NEW.state IS NOT OLD.state
  OR NEW.bound_at IS NOT OLD.bound_at
  OR NEW.company_id IS NOT OLD.company_id
  OR NEW.actor_id IS NOT OLD.actor_id
  OR NEW.operation_key IS NOT OLD.operation_key
  OR NEW.registration_fingerprint IS NOT OLD.registration_fingerprint
)
BEGIN
  SELECT RAISE(ABORT, 'COMPANY_REFERRAL_VOIDED_TERMINAL');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_program_audit_no_update
BEFORE UPDATE ON company_referral_program_audit
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_PROGRAM_AUDIT_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_program_audit_no_delete
BEFORE DELETE ON company_referral_program_audit
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_PROGRAM_AUDIT_IMMUTABLE');
END;
