-- 0305 · Partner Integration API hub, Wave 1 (release 26.88.0) · intake partners, integrations, keys, operations,
-- company links, co-founders, consent and activity. Source of truth: mspv/preflight/api/API_SCHEMA_APPENDIX.md v2.1
-- (Wave 1 block, byte for byte). Mirrored byte-identical in server/db/migrations/. Additive only; every statement is
-- idempotent (CREATE ... IF NOT EXISTS, DROP TRIGGER IF EXISTS before CREATE TRIGGER). Every table is STRICT.
-- Parents that already exist: companies (0000), guidance_record (0258). founder_team_invitations is runtime-ensured
-- and is deliberately not referenced by a foreign key (Revision 1).
-- Intake partners (the counterparty; not a Consortium Partner, not a contact)
CREATE TABLE IF NOT EXISTS intake_partner (
  id TEXT PRIMARY KEY NOT NULL,
  legal_name TEXT NOT NULL CHECK (length(trim(legal_name)) > 0),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  website_url TEXT,
  billing_email TEXT NOT NULL CHECK (instr(billing_email,'@') > 1),
  billing_contact_name TEXT NOT NULL CHECK (length(trim(billing_contact_name)) > 0),
  status TEXT NOT NULL CHECK (status IN ('draft','active','suspended','ended')),
  agreement_version TEXT,
  agreement_sha256 TEXT CHECK (agreement_sha256 IS NULL OR length(agreement_sha256)=64),
  agreement_signed_by_name TEXT,
  agreement_signed_by_title TEXT,
  agreement_signed_by_email TEXT,
  agreement_signed_at TEXT,
  agreement_recorded_by TEXT,
  agreement_recorded_at TEXT,
  agreement_recorded_reason TEXT,
  created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  updated_at TEXT NOT NULL, updated_by TEXT NOT NULL,
  CHECK (status <> 'active' OR (agreement_version IS NOT NULL AND agreement_sha256 IS NOT NULL
    AND agreement_signed_by_name IS NOT NULL AND agreement_signed_at IS NOT NULL
    AND agreement_recorded_by IS NOT NULL AND agreement_recorded_at IS NOT NULL
    AND agreement_recorded_reason IS NOT NULL AND length(trim(agreement_recorded_reason)) > 0)),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z' AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND (agreement_signed_at IS NULL OR agreement_signed_at GLOB '????-??-??T??:??:??.???Z')
    AND (agreement_recorded_at IS NULL OR agreement_recorded_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;

CREATE TABLE IF NOT EXISTS intake_partner_history (
  id TEXT PRIMARY KEY NOT NULL,
  intake_partner_id TEXT NOT NULL REFERENCES intake_partner(id),
  change_kind TEXT NOT NULL CHECK (change_kind IN ('created','updated','status','agreement')),
  before_json TEXT, after_json TEXT NOT NULL,
  actor_id TEXT NOT NULL, reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  created_at TEXT NOT NULL CHECK (created_at GLOB '????-??-??T??:??:??.???Z')
) STRICT;
DROP TRIGGER IF EXISTS intake_partner_history_no_update;
CREATE TRIGGER intake_partner_history_no_update BEFORE UPDATE ON intake_partner_history
BEGIN SELECT RAISE(ABORT,'INTAKE_PARTNER_HISTORY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS intake_partner_history_no_delete;
CREATE TRIGGER intake_partner_history_no_delete BEFORE DELETE ON intake_partner_history
BEGIN SELECT RAISE(ABORT,'INTAKE_PARTNER_HISTORY_NO_DELETE'); END;
DROP TRIGGER IF EXISTS intake_partner_no_delete;
CREATE TRIGGER intake_partner_no_delete BEFORE DELETE ON intake_partner
BEGIN SELECT RAISE(ABORT,'INTAKE_PARTNER_NO_DELETE'); END;
-- Agreement columns move only forward: NULL to value, or to a different version with a new reason; never cleared.
DROP TRIGGER IF EXISTS intake_partner_agreement_forward;
CREATE TRIGGER intake_partner_agreement_forward BEFORE UPDATE ON intake_partner
WHEN (OLD.agreement_version IS NOT NULL AND NEW.agreement_version IS NULL)
  OR (OLD.agreement_sha256 IS NOT NULL AND NEW.agreement_sha256 IS NULL)
  OR (OLD.agreement_signed_at IS NOT NULL AND NEW.agreement_signed_at IS NULL)
  OR (NEW.agreement_version IS NOT OLD.agreement_version AND NEW.agreement_recorded_at IS OLD.agreement_recorded_at)
  OR (OLD.status='ended' AND NEW.status <> 'ended')
BEGIN SELECT RAISE(ABORT,'INTAKE_PARTNER_AGREEMENT_REVERSED'); END;

-- One database holds one partner API environment (C-03). Written once by the admin, never by a migration or at boot.
CREATE TABLE IF NOT EXISTS partner_api_environment_lock (
  id INTEGER PRIMARY KEY CHECK (id=1),
  environment TEXT NOT NULL CHECK (environment IN ('live','test')),
  set_at TEXT NOT NULL CHECK (set_at GLOB '????-??-??T??:??:??.???Z'),
  set_by TEXT NOT NULL
) STRICT;
DROP TRIGGER IF EXISTS partner_api_environment_lock_no_update;
CREATE TRIGGER partner_api_environment_lock_no_update BEFORE UPDATE ON partner_api_environment_lock
BEGIN SELECT RAISE(ABORT,'PARTNER_API_ENVIRONMENT_LOCKED'); END;
DROP TRIGGER IF EXISTS partner_api_environment_lock_no_delete;
CREATE TRIGGER partner_api_environment_lock_no_delete BEFORE DELETE ON partner_api_environment_lock
BEGIN SELECT RAISE(ABORT,'PARTNER_API_ENVIRONMENT_LOCKED'); END;

-- Key check value for the partner secret key-encryption key (C-01 item 3); separate from vault_key_check.
CREATE TABLE IF NOT EXISTS partner_api_kek_check (
  key_version INTEGER PRIMARY KEY CHECK (key_version > 0),
  check_ct BLOB NOT NULL,
  created_at TEXT NOT NULL CHECK (created_at GLOB '????-??-??T??:??:??.???Z')
) STRICT;
DROP TRIGGER IF EXISTS partner_api_kek_check_no_update;
CREATE TRIGGER partner_api_kek_check_no_update BEFORE UPDATE ON partner_api_kek_check
BEGIN SELECT RAISE(ABORT,'PARTNER_API_KEK_CHECK_IMMUTABLE'); END;

CREATE TABLE IF NOT EXISTS partner_integration (
  id TEXT PRIMARY KEY NOT NULL,
  intake_partner_id TEXT NOT NULL REFERENCES intake_partner(id),
  partner_kind TEXT NOT NULL CHECK (partner_kind IN ('intake')),
  mode TEXT NOT NULL CHECK (mode IN ('test','live')),
  status TEXT NOT NULL CHECK (status IN ('disabled','active','suspended')),
  read_limit INTEGER NOT NULL CHECK (read_limit > 0),
  write_limit INTEGER NOT NULL CHECK (write_limit > 0),
  rate_window_seconds INTEGER NOT NULL CHECK (rate_window_seconds > 0),
  invitations_per_day INTEGER NOT NULL CHECK (invitations_per_day > 0),
  open_batches_max INTEGER NOT NULL CHECK (open_batches_max > 0),
  claim_window_days INTEGER NOT NULL CHECK (claim_window_days BETWEEN 7 AND 90),
  test_recipient_domains_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(test_recipient_domains_json)),
  authority_guidance_id TEXT NOT NULL REFERENCES guidance_record(id),
  authority_sha256 TEXT NOT NULL CHECK (length(authority_sha256)=64),
  authority_approved_by TEXT NOT NULL,
  authority_approved_at TEXT NOT NULL,
  webhook_retry_policy_json TEXT,
  created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  updated_at TEXT NOT NULL, updated_by TEXT NOT NULL,
  UNIQUE (intake_partner_id, mode),
  UNIQUE (id, intake_partner_id, mode),
  UNIQUE (id, intake_partner_id),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z' AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND authority_approved_at GLOB '????-??-??T??:??:??.???Z')
) STRICT;
-- An integration's mode must equal the database's environment lock; no lock, no integration.
DROP TRIGGER IF EXISTS partner_integration_mode_lock;
CREATE TRIGGER partner_integration_mode_lock BEFORE INSERT ON partner_integration
WHEN NOT EXISTS (SELECT 1 FROM partner_api_environment_lock WHERE id=1 AND environment=NEW.mode)
BEGIN SELECT RAISE(ABORT,'PARTNER_API_ENVIRONMENT_MISMATCH'); END;
-- An integration cannot become active unless its intake partner is active (which implies a recorded agreement).
DROP TRIGGER IF EXISTS partner_integration_parent_active;
CREATE TRIGGER partner_integration_parent_active BEFORE UPDATE OF status ON partner_integration
WHEN NEW.status='active' AND NOT EXISTS (SELECT 1 FROM intake_partner WHERE id=NEW.intake_partner_id AND status='active')
BEGIN SELECT RAISE(ABORT,'INTAKE_PARTNER_NOT_ACTIVE'); END;
DROP TRIGGER IF EXISTS partner_integration_parent_active_insert;
CREATE TRIGGER partner_integration_parent_active_insert BEFORE INSERT ON partner_integration
WHEN NEW.status='active' AND NOT EXISTS (SELECT 1 FROM intake_partner WHERE id=NEW.intake_partner_id AND status='active')
BEGIN SELECT RAISE(ABORT,'INTAKE_PARTNER_NOT_ACTIVE'); END;
DROP TRIGGER IF EXISTS partner_integration_identity_immutable;
CREATE TRIGGER partner_integration_identity_immutable BEFORE UPDATE ON partner_integration
WHEN NEW.id IS NOT OLD.id OR NEW.intake_partner_id IS NOT OLD.intake_partner_id
  OR NEW.partner_kind IS NOT OLD.partner_kind OR NEW.mode IS NOT OLD.mode
  OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
BEGIN SELECT RAISE(ABORT,'PARTNER_INTEGRATION_IDENTITY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS partner_integration_no_delete;
CREATE TRIGGER partner_integration_no_delete BEFORE DELETE ON partner_integration
BEGIN SELECT RAISE(ABORT,'PARTNER_INTEGRATION_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS partner_integration_key (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  label TEXT NOT NULL CHECK (length(trim(label)) > 0),
  secret_hash TEXT NOT NULL,
  hash_scheme TEXT NOT NULL CHECK (hash_scheme IN ('scrypt-s3')),
  signing_secret_ct BLOB NOT NULL,
  kek_version INTEGER NOT NULL CHECK (kek_version > 0),
  scopes_json TEXT NOT NULL CHECK (json_valid(scopes_json)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','revoked')),
  not_before TEXT NOT NULL, expires_at TEXT,
  last_used_at TEXT,
  rotated_from_id TEXT REFERENCES partner_integration_key(id),
  revoked_at TEXT, revoked_by TEXT, revoke_reason TEXT,
  created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  UNIQUE (id, integration_id),
  FOREIGN KEY (rotated_from_id, integration_id) REFERENCES partner_integration_key(id, integration_id),
  CHECK (status <> 'revoked' OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND length(trim(revoked_by)) > 0
    AND revoke_reason IS NOT NULL AND length(trim(revoke_reason)) > 0 AND length(signing_secret_ct)=0)),
  CHECK (status='revoked' OR (revoked_at IS NULL AND revoked_by IS NULL AND revoke_reason IS NULL AND length(signing_secret_ct) > 0)),
  CHECK (not_before GLOB '????-??-??T??:??:??.???Z' AND created_at GLOB '????-??-??T??:??:??.???Z'
    AND (expires_at IS NULL OR expires_at GLOB '????-??-??T??:??:??.???Z')
    AND (last_used_at IS NULL OR last_used_at GLOB '????-??-??T??:??:??.???Z')
    AND (revoked_at IS NULL OR revoked_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
-- Identity and secret material never change, except: the ciphertext is erased (zero length) in the same update
-- that moves the key to revoked (C-01 item 6), and the kek_version may rise on a re-wrap of a non-revoked key.
DROP TRIGGER IF EXISTS partner_key_identity_immutable;
CREATE TRIGGER partner_key_identity_immutable BEFORE UPDATE ON partner_integration_key
WHEN NEW.id IS NOT OLD.id OR NEW.integration_id IS NOT OLD.integration_id
  OR NEW.secret_hash IS NOT OLD.secret_hash OR NEW.hash_scheme IS NOT OLD.hash_scheme
  OR NEW.scopes_json IS NOT OLD.scopes_json
  OR NEW.rotated_from_id IS NOT OLD.rotated_from_id
  OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
  OR (NEW.signing_secret_ct IS NOT OLD.signing_secret_ct
      AND NOT (NEW.status='revoked' AND OLD.status <> 'revoked' AND length(NEW.signing_secret_ct)=0)
      AND NOT (OLD.status <> 'revoked' AND NEW.status=OLD.status AND NEW.kek_version > OLD.kek_version))
  OR (OLD.status='revoked' AND (NEW.revoked_at IS NOT OLD.revoked_at OR NEW.revoked_by IS NOT OLD.revoked_by
      OR NEW.revoke_reason IS NOT OLD.revoke_reason OR NEW.signing_secret_ct IS NOT OLD.signing_secret_ct))
BEGIN SELECT RAISE(ABORT,'PARTNER_KEY_IDENTITY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS partner_key_status_forward;
CREATE TRIGGER partner_key_status_forward BEFORE UPDATE OF status ON partner_integration_key
WHEN (OLD.status='active' AND NEW.status NOT IN ('active','revoked'))
  OR (OLD.status='revoked' AND NEW.status <> 'revoked')
BEGIN SELECT RAISE(ABORT,'PARTNER_KEY_STATUS_REVERSED'); END;
DROP TRIGGER IF EXISTS partner_key_no_delete;
CREATE TRIGGER partner_key_no_delete BEFORE DELETE ON partner_integration_key
BEGIN SELECT RAISE(ABORT,'PARTNER_KEY_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS partner_integration_operation (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  intake_partner_id TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('test','live')),
  operation TEXT NOT NULL,
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 1 AND 200),
  request_sha256 TEXT NOT NULL CHECK (length(request_sha256)=64),
  key_id TEXT NOT NULL REFERENCES partner_integration_key(id),
  state TEXT NOT NULL CHECK (state IN ('reserved','running','complete','refused','held')),
  company_id TEXT,
  response_status INTEGER,
  response_json TEXT,
  response_headers_json TEXT,
  hold_reason TEXT,
  parent_operation_id TEXT,
  batch_ordinal INTEGER CHECK (batch_ordinal IS NULL OR batch_ordinal >= 0),
  request_payload_json TEXT,
  lease_owner TEXT, lease_until TEXT,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  completed_at TEXT,
  FOREIGN KEY (integration_id, intake_partner_id, mode) REFERENCES partner_integration(id, intake_partner_id, mode),
  FOREIGN KEY (key_id, integration_id) REFERENCES partner_integration_key(id, integration_id),
  FOREIGN KEY (parent_operation_id, integration_id) REFERENCES partner_integration_operation(id, integration_id),
  UNIQUE (intake_partner_id, mode, operation, idempotency_key),
  UNIQUE (id, integration_id),
  CHECK ((parent_operation_id IS NULL) = (batch_ordinal IS NULL)),
  CHECK (parent_operation_id IS NOT NULL OR request_payload_json IS NULL),
  CHECK (state NOT IN ('complete','refused') OR response_status IS NOT NULL),
  CHECK (state IN ('reserved','running','held') OR request_payload_json IS NULL),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z' AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND (completed_at IS NULL OR completed_at GLOB '????-??-??T??:??:??.???Z')
    AND (lease_until IS NULL OR lease_until GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_operation_batch_ordinal
  ON partner_integration_operation(parent_operation_id, batch_ordinal) WHERE parent_operation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_partner_operation_due
  ON partner_integration_operation(state, lease_until) WHERE parent_operation_id IS NOT NULL;
DROP TRIGGER IF EXISTS partner_operation_no_delete;
CREATE TRIGGER partner_operation_no_delete BEFORE DELETE ON partner_integration_operation
BEGIN SELECT RAISE(ABORT,'PARTNER_OPERATION_NO_DELETE'); END;
DROP TRIGGER IF EXISTS partner_operation_identity_immutable;
CREATE TRIGGER partner_operation_identity_immutable BEFORE UPDATE ON partner_integration_operation
WHEN NEW.id IS NOT OLD.id OR NEW.integration_id IS NOT OLD.integration_id
  OR NEW.intake_partner_id IS NOT OLD.intake_partner_id OR NEW.mode IS NOT OLD.mode
  OR NEW.operation IS NOT OLD.operation OR NEW.idempotency_key IS NOT OLD.idempotency_key
  OR NEW.request_sha256 IS NOT OLD.request_sha256 OR NEW.key_id IS NOT OLD.key_id
  OR NEW.parent_operation_id IS NOT OLD.parent_operation_id OR NEW.batch_ordinal IS NOT OLD.batch_ordinal
  OR NEW.created_at IS NOT OLD.created_at
  OR (OLD.state IN ('complete','refused') AND NEW.state IS NOT OLD.state)
  OR (NEW.request_payload_json IS NOT OLD.request_payload_json AND NEW.request_payload_json IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'PARTNER_OPERATION_IDENTITY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS partner_operation_response_immutable;
CREATE TRIGGER partner_operation_response_immutable BEFORE UPDATE ON partner_integration_operation
WHEN OLD.state IN ('complete','refused')
  AND (NEW.response_status IS NOT OLD.response_status OR NEW.response_headers_json IS NOT OLD.response_headers_json
    OR NEW.company_id IS NOT OLD.company_id OR NEW.completed_at IS NOT OLD.completed_at
    OR (NEW.response_json IS NOT OLD.response_json AND NEW.response_json IS NOT NULL))
BEGIN SELECT RAISE(ABORT,'PARTNER_OPERATION_RESPONSE_IMMUTABLE'); END;

CREATE TABLE IF NOT EXISTS partner_integration_company (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  external_ref TEXT NOT NULL CHECK (length(external_ref) BETWEEN 1 AND 128),
  company_id TEXT NOT NULL REFERENCES companies(id),
  company_tenant_id TEXT NOT NULL,
  founder_invitation_id TEXT NOT NULL,
  founder_email_hmac TEXT NOT NULL CHECK (founder_email_hmac GLOB 'hmac1:*'),
  create_operation_id TEXT NOT NULL UNIQUE,
  batch_operation_id TEXT,
  state TEXT NOT NULL CHECK (state IN ('invited','accepted','declined','expired','revoked','held')),
  authority_version TEXT NOT NULL,
  transfer_at TEXT NOT NULL,
  claim_deadline_at TEXT NOT NULL,
  resend_count INTEGER NOT NULL DEFAULT 0 CHECK (resend_count BETWEEN 0 AND 3),
  invitation_send_state TEXT NOT NULL DEFAULT 'owed' CHECK (invitation_send_state IN ('owed','handed_off','failed','cancelled')),
  invitation_send_attempts INTEGER NOT NULL DEFAULT 0 CHECK (invitation_send_attempts >= 0),
  invitation_sent_at TEXT,
  supplied_fields_json TEXT NOT NULL CHECK (json_valid(supplied_fields_json)),
  claimed_at TEXT, declined_at TEXT, expired_at TEXT, expiry_reason TEXT,
  hold_reason TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE (integration_id, company_id),
  UNIQUE (id, integration_id, company_id),
  FOREIGN KEY (create_operation_id, integration_id) REFERENCES partner_integration_operation(id, integration_id),
  FOREIGN KEY (batch_operation_id, integration_id) REFERENCES partner_integration_operation(id, integration_id),
  CHECK (state <> 'accepted' OR claimed_at IS NOT NULL),
  CHECK (state <> 'declined' OR declined_at IS NOT NULL),
  CHECK (state <> 'expired' OR (expired_at IS NOT NULL AND expiry_reason IS NOT NULL)),
  CHECK (state <> 'held' OR hold_reason IS NOT NULL),
  CHECK (claim_deadline_at > transfer_at),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z' AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND transfer_at GLOB '????-??-??T??:??:??.???Z' AND claim_deadline_at GLOB '????-??-??T??:??:??.???Z'
    AND (claimed_at IS NULL OR claimed_at GLOB '????-??-??T??:??:??.???Z')
    AND (declined_at IS NULL OR declined_at GLOB '????-??-??T??:??:??.???Z')
    AND (expired_at IS NULL OR expired_at GLOB '????-??-??T??:??:??.???Z')
    AND (invitation_sent_at IS NULL OR invitation_sent_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
-- One live or terminal-but-not-expired row per external reference; an expired company may be sent again as a new company.
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_link_external_ref
  ON partner_integration_company(integration_id, external_ref) WHERE state <> 'expired';
CREATE INDEX IF NOT EXISTS idx_partner_link_founder
  ON partner_integration_company(integration_id, founder_email_hmac, state);
CREATE INDEX IF NOT EXISTS idx_partner_link_deadline
  ON partner_integration_company(state, claim_deadline_at);
CREATE INDEX IF NOT EXISTS idx_partner_link_send
  ON partner_integration_company(invitation_send_state, state);
DROP TRIGGER IF EXISTS partner_link_no_delete;
CREATE TRIGGER partner_link_no_delete BEFORE DELETE ON partner_integration_company
BEGIN SELECT RAISE(ABORT,'PARTNER_LINK_NO_DELETE'); END;
-- declined, revoked and expired are terminal; expired only from invited; accepted only from invited or held; accepted may only move to revoked.
DROP TRIGGER IF EXISTS partner_link_state_forward;
CREATE TRIGGER partner_link_state_forward BEFORE UPDATE OF state ON partner_integration_company
WHEN NEW.state IS NOT OLD.state AND (
     OLD.state IN ('declined','revoked','expired')
  OR (NEW.state='expired' AND OLD.state <> 'invited')
  OR (NEW.state='accepted' AND OLD.state NOT IN ('invited','held'))
  OR (OLD.state='accepted' AND NEW.state <> 'revoked')
  OR (NEW.state='invited' AND OLD.state <> 'held'))
BEGIN SELECT RAISE(ABORT,'PARTNER_LINK_STATE_REVERSED'); END;
DROP TRIGGER IF EXISTS partner_link_identity_immutable;
CREATE TRIGGER partner_link_identity_immutable BEFORE UPDATE ON partner_integration_company
WHEN NEW.id IS NOT OLD.id OR NEW.integration_id IS NOT OLD.integration_id
  OR NEW.external_ref IS NOT OLD.external_ref OR NEW.company_id IS NOT OLD.company_id
  OR NEW.company_tenant_id IS NOT OLD.company_tenant_id OR NEW.founder_email_hmac IS NOT OLD.founder_email_hmac
  OR NEW.create_operation_id IS NOT OLD.create_operation_id OR NEW.batch_operation_id IS NOT OLD.batch_operation_id
  OR NEW.authority_version IS NOT OLD.authority_version OR NEW.transfer_at IS NOT OLD.transfer_at
  OR NEW.claim_deadline_at IS NOT OLD.claim_deadline_at
  OR NEW.created_at IS NOT OLD.created_at
  OR (OLD.claimed_at IS NOT NULL AND NEW.claimed_at IS NOT OLD.claimed_at)
  OR (OLD.declined_at IS NOT NULL AND NEW.declined_at IS NOT OLD.declined_at)
  OR (OLD.expired_at IS NOT NULL AND NEW.expired_at IS NOT OLD.expired_at)
  OR NEW.resend_count < OLD.resend_count
BEGIN SELECT RAISE(ABORT,'PARTNER_LINK_IDENTITY_IMMUTABLE'); END;

-- Co-founders named by the partner (B-08): held until the owner founder claims, then invited with the same deadline.
CREATE TABLE IF NOT EXISTS partner_intake_cofounder (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL,
  integration_company_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  ordinal INTEGER NOT NULL CHECK (ordinal BETWEEN 0 AND 4),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  title TEXT,
  email_hmac TEXT NOT NULL CHECK (email_hmac GLOB 'hmac1:*'),
  state TEXT NOT NULL CHECK (state IN ('held','invited','accepted','declined','expired','revoked')),
  invitation_id TEXT,
  invitation_send_state TEXT NOT NULL DEFAULT 'owed' CHECK (invitation_send_state IN ('owed','handed_off','failed','cancelled')),
  invitation_send_attempts INTEGER NOT NULL DEFAULT 0 CHECK (invitation_send_attempts >= 0),
  invitation_sent_at TEXT CHECK (invitation_sent_at IS NULL OR invitation_sent_at GLOB '????-??-??T??:??:??.???Z'),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE (integration_company_id, ordinal),
  UNIQUE (integration_company_id, email_hmac),
  FOREIGN KEY (integration_company_id, integration_id, company_id) REFERENCES partner_integration_company(id, integration_id, company_id),
  CHECK (state NOT IN ('invited','accepted') OR invitation_id IS NOT NULL),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z' AND updated_at GLOB '????-??-??T??:??:??.???Z')
) STRICT;
DROP TRIGGER IF EXISTS partner_cofounder_no_delete;
CREATE TRIGGER partner_cofounder_no_delete BEFORE DELETE ON partner_intake_cofounder
BEGIN SELECT RAISE(ABORT,'PARTNER_COFOUNDER_NO_DELETE'); END;
DROP TRIGGER IF EXISTS partner_cofounder_state_forward;
CREATE TRIGGER partner_cofounder_state_forward BEFORE UPDATE OF state ON partner_intake_cofounder
WHEN NEW.state IS NOT OLD.state AND (
     OLD.state IN ('declined','expired','revoked','accepted')
  OR (NEW.state='invited' AND OLD.state <> 'held')
  OR (NEW.state='accepted' AND OLD.state <> 'invited'))
BEGIN SELECT RAISE(ABORT,'PARTNER_COFOUNDER_STATE_REVERSED'); END;

CREATE TABLE IF NOT EXISTS partner_integration_founder_consent (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  integration_company_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('linkage','status','sponsorship')),
  action TEXT NOT NULL CHECK (action IN ('accepted','withdrawn','declined')),
  guidance_id TEXT NOT NULL REFERENCES guidance_record(id),
  guidance_sha256 TEXT NOT NULL CHECK (length(guidance_sha256)=64),
  actor_id TEXT,
  founder_invitation_id TEXT NOT NULL,
  supersedes_id TEXT REFERENCES partner_integration_founder_consent(id),
  created_at TEXT NOT NULL CHECK (created_at GLOB '????-??-??T??:??:??.???Z'),
  FOREIGN KEY (integration_company_id, integration_id, company_id) REFERENCES partner_integration_company(id, integration_id, company_id),
  FOREIGN KEY (supersedes_id, integration_id, company_id) REFERENCES partner_integration_founder_consent(id, integration_id, company_id),
  UNIQUE (id, integration_id, company_id)
) STRICT;
DROP TRIGGER IF EXISTS partner_consent_no_update;
CREATE TRIGGER partner_consent_no_update BEFORE UPDATE ON partner_integration_founder_consent
BEGIN SELECT RAISE(ABORT,'PARTNER_CONSENT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS partner_consent_no_delete;
CREATE TRIGGER partner_consent_no_delete BEFORE DELETE ON partner_integration_founder_consent
BEGIN SELECT RAISE(ABORT,'PARTNER_CONSENT_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS partner_integration_activity (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT REFERENCES partner_integration(id),
  intake_partner_id TEXT REFERENCES intake_partner(id),
  key_id TEXT,
  operation_id TEXT,
  request_id TEXT NOT NULL,
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('integration_key','admin','founder','invited_founder','system')),
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_kind TEXT,
  target_id TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('allowed','refused','held','replayed','failed')),
  http_status INTEGER,
  reason_code TEXT,
  request_sha256 TEXT,
  safe_detail_json TEXT NOT NULL CHECK (json_valid(safe_detail_json)),
  created_at TEXT NOT NULL CHECK (created_at GLOB '????-??-??T??:??:??.???Z')
) STRICT;
CREATE INDEX IF NOT EXISTS idx_partner_activity_recent ON partner_integration_activity(integration_id, created_at);
CREATE INDEX IF NOT EXISTS idx_partner_activity_partner ON partner_integration_activity(intake_partner_id, created_at);
DROP TRIGGER IF EXISTS partner_activity_no_update;
CREATE TRIGGER partner_activity_no_update BEFORE UPDATE ON partner_integration_activity
BEGIN SELECT RAISE(ABORT,'PARTNER_ACTIVITY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS partner_activity_no_delete;
CREATE TRIGGER partner_activity_no_delete BEFORE DELETE ON partner_integration_activity
BEGIN SELECT RAISE(ABORT,'PARTNER_ACTIVITY_NO_DELETE'); END;
