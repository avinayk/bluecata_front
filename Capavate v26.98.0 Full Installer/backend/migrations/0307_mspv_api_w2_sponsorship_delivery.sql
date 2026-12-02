-- 0307 · Partner Integration API hub, Wave 2 (release 26.88.0) · webhook destinations and their secret versions,
-- events and deliveries; sponsorship plans, company sponsorships, obligations and obligation history; the
-- plan_version_id column on partner_integration_company. Source of truth: mspv/preflight/api/API_SCHEMA_APPENDIX.md
-- v2.1 (Wave 2 block, byte for byte). Mirrored byte-identical in server/db/migrations/. Additive only; every
-- statement is idempotent (CREATE ... IF NOT EXISTS, DROP TRIGGER IF EXISTS before CREATE TRIGGER; the one
-- ALTER TABLE ADD COLUMN is applied once by the ledger runner and guarded by column presence in the test installer).
-- Every table is STRICT. Parents: partner_integration, partner_integration_company, partner_integration_founder_consent,
-- intake_partner (0305); companies (0000); guidance_record (0258); comped_membership_grant (existing).
-- Delivery (Revision 1, with ciphertext instead of secret references)
CREATE TABLE IF NOT EXISTS partner_integration_webhook (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  url TEXT NOT NULL,
  active_signing_version INTEGER,
  subscribed_events_json TEXT NOT NULL CHECK (json_valid(subscribed_events_json)),
  status TEXT NOT NULL CHECK (status IN ('pending','active','disabled')),
  verified_at TEXT,
  created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  updated_at TEXT NOT NULL, updated_by TEXT NOT NULL,
  UNIQUE (id, integration_id),
  CHECK (status <> 'active' OR (verified_at IS NOT NULL AND active_signing_version IS NOT NULL)),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z' AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND (verified_at IS NULL OR verified_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE TABLE IF NOT EXISTS partner_integration_webhook_secret (
  endpoint_id TEXT NOT NULL,
  integration_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  secret_ct BLOB NOT NULL,
  kek_version INTEGER NOT NULL CHECK (kek_version > 0),
  verified_url TEXT NOT NULL,
  approved_by TEXT NOT NULL,
  approved_at TEXT NOT NULL CHECK (approved_at GLOB '????-??-??T??:??:??.???Z'),
  created_at TEXT NOT NULL CHECK (created_at GLOB '????-??-??T??:??:??.???Z'),
  retired_at TEXT CHECK (retired_at IS NULL OR retired_at GLOB '????-??-??T??:??:??.???Z'),
  PRIMARY KEY (endpoint_id, version),
  FOREIGN KEY (endpoint_id, integration_id) REFERENCES partner_integration_webhook(id, integration_id),
  CHECK (retired_at IS NULL OR length(secret_ct)=0),
  CHECK (retired_at IS NOT NULL OR length(secret_ct) > 0)
) STRICT;
-- The active signing version must be a non-retired secret of the same endpoint (service plus trigger; a composite FK to a
-- table that references this one back is not expressible in one CREATE order).
DROP TRIGGER IF EXISTS partner_webhook_active_version;
CREATE TRIGGER partner_webhook_active_version BEFORE UPDATE OF active_signing_version ON partner_integration_webhook
WHEN NEW.active_signing_version IS NOT NULL AND NOT EXISTS (SELECT 1 FROM partner_integration_webhook_secret
  WHERE endpoint_id=NEW.id AND version=NEW.active_signing_version AND retired_at IS NULL)
BEGIN SELECT RAISE(ABORT,'PARTNER_WEBHOOK_SIGNING_VERSION_INVALID'); END;
DROP TRIGGER IF EXISTS partner_webhook_secret_no_delete;
CREATE TRIGGER partner_webhook_secret_no_delete BEFORE DELETE ON partner_integration_webhook_secret
BEGIN SELECT RAISE(ABORT,'PARTNER_WEBHOOK_SECRET_NO_DELETE'); END;
DROP TRIGGER IF EXISTS partner_webhook_secret_identity_immutable;
CREATE TRIGGER partner_webhook_secret_identity_immutable BEFORE UPDATE ON partner_integration_webhook_secret
WHEN NEW.endpoint_id IS NOT OLD.endpoint_id OR NEW.integration_id IS NOT OLD.integration_id
  OR NEW.version IS NOT OLD.version OR NEW.verified_url IS NOT OLD.verified_url
  OR NEW.approved_by IS NOT OLD.approved_by OR NEW.approved_at IS NOT OLD.approved_at
  OR NEW.created_at IS NOT OLD.created_at
  OR (OLD.retired_at IS NOT NULL AND NEW.retired_at IS NOT OLD.retired_at)
  OR (NEW.secret_ct IS NOT OLD.secret_ct
      AND NOT (NEW.retired_at IS NOT NULL AND OLD.retired_at IS NULL AND length(NEW.secret_ct)=0)
      AND NOT (OLD.retired_at IS NULL AND NEW.retired_at IS NULL AND NEW.kek_version > OLD.kek_version))
BEGIN SELECT RAISE(ABORT,'PARTNER_WEBHOOK_SECRET_IMMUTABLE'); END;
CREATE TABLE IF NOT EXISTS partner_integration_event (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('founder.invitation_accepted','founder.invitation_declined','company.expired',
    'sponsorship.activated','membership.ending','membership.ended')),
  source_kind TEXT NOT NULL, source_id TEXT NOT NULL,
  source_transition TEXT NOT NULL,
  envelope_json TEXT NOT NULL CHECK (json_valid(envelope_json)),
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (integration_id, event_type, source_kind, source_id, source_transition),
  UNIQUE (id, integration_id),
  CHECK (occurred_at GLOB '????-??-??T??:??:??.???Z' AND created_at GLOB '????-??-??T??:??:??.???Z')
) STRICT;
DROP TRIGGER IF EXISTS partner_event_no_update;
CREATE TRIGGER partner_event_no_update BEFORE UPDATE ON partner_integration_event
BEGIN SELECT RAISE(ABORT,'PARTNER_EVENT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS partner_event_no_delete;
CREATE TRIGGER partner_event_no_delete BEFORE DELETE ON partner_integration_event
BEGIN SELECT RAISE(ABORT,'PARTNER_EVENT_NO_DELETE'); END;
CREATE TABLE IF NOT EXISTS partner_integration_delivery (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  event_id TEXT NOT NULL,
  endpoint_id TEXT NOT NULL REFERENCES partner_integration_webhook(id),
  signing_version INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued','delivering','delivered','dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_retry_at TEXT NOT NULL,
  lease_owner TEXT, lease_until TEXT,
  last_http_status INTEGER, last_error_code TEXT,
  delivered_at TEXT,
  replayed_from_id TEXT REFERENCES partner_integration_delivery(id),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  FOREIGN KEY (event_id, integration_id) REFERENCES partner_integration_event(id, integration_id),
  FOREIGN KEY (endpoint_id, integration_id) REFERENCES partner_integration_webhook(id, integration_id),
  FOREIGN KEY (endpoint_id, signing_version) REFERENCES partner_integration_webhook_secret(endpoint_id, version),
  CHECK (next_retry_at GLOB '????-??-??T??:??:??.???Z' AND created_at GLOB '????-??-??T??:??:??.???Z'
    AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND (lease_until IS NULL OR lease_until GLOB '????-??-??T??:??:??.???Z')
    AND (delivered_at IS NULL OR delivered_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_delivery_event_endpoint
  ON partner_integration_delivery(event_id, endpoint_id) WHERE replayed_from_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_partner_delivery_due ON partner_integration_delivery(status, next_retry_at);

-- Sponsorship plans (Revision 1 names; B-05 and C-14)
CREATE TABLE IF NOT EXISTS partner_sponsorship_plan (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL REFERENCES partner_integration(id),
  partner_tier_code TEXT NOT NULL CHECK (length(partner_tier_code) BETWEEN 1 AND 64),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  version INTEGER NOT NULL CHECK (version > 0),
  status TEXT NOT NULL CHECK (status IN ('draft','active','retired')),
  access_profile TEXT NOT NULL CHECK (access_profile IN ('full','network')),
  sponsored_term_months INTEGER NOT NULL CHECK (sponsored_term_months BETWEEN 0 AND 36),
  wholesale_minor INTEGER CHECK (wholesale_minor IS NULL OR wholesale_minor >= 0),
  currency TEXT,
  intentional_zero_reason TEXT,
  invoice_policy TEXT CHECK (invoice_policy IS NULL OR invoice_policy IN ('monthly_arrears','annual_advance')),
  post_term_share_mode TEXT NOT NULL CHECK (post_term_share_mode IN ('unconfigured','none','referral')),
  post_term_share_bps INTEGER CHECK (post_term_share_bps IS NULL OR post_term_share_bps BETWEEN 0 AND 10000),
  post_term_share_terms_json TEXT,
  claim_window_days INTEGER CHECK (claim_window_days IS NULL OR claim_window_days BETWEEN 7 AND 90),
  consent_guidance_id TEXT NOT NULL REFERENCES guidance_record(id),
  consent_guidance_sha256 TEXT NOT NULL CHECK (length(consent_guidance_sha256)=64),
  effective_from TEXT NOT NULL, effective_to TEXT,
  supersedes_id TEXT REFERENCES partner_sponsorship_plan(id),
  created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  activated_at TEXT, activated_by TEXT, retired_at TEXT, retired_by TEXT, retire_reason TEXT,
  UNIQUE (integration_id, partner_tier_code, version),
  UNIQUE (id, integration_id),
  CHECK (currency IS NULL OR (length(currency)=3 AND currency=upper(currency))),
  CHECK (sponsored_term_months=0 OR access_profile='full'),
  CHECK (access_profile='full' OR (sponsored_term_months=0 AND (wholesale_minor IS NULL OR wholesale_minor=0) AND currency IS NULL)),
  CHECK (effective_to IS NULL OR effective_to > effective_from),
  -- An active plan has one unambiguous price rule: positive amount with currency, or zero with a reason and no currency.
  CHECK (status <> 'active' OR sponsored_term_months=0 OR
    ((wholesale_minor > 0 AND currency IS NOT NULL AND intentional_zero_reason IS NULL)
     OR (wholesale_minor=0 AND currency IS NULL AND intentional_zero_reason IS NOT NULL AND length(trim(intentional_zero_reason)) > 0))),
  CHECK (status <> 'active' OR access_profile='network' OR post_term_share_mode='none'),
  CHECK (status <> 'active' OR (activated_at IS NOT NULL AND activated_by IS NOT NULL)),
  CHECK (status <> 'retired' OR (retired_at IS NOT NULL AND retired_by IS NOT NULL AND retire_reason IS NOT NULL)),
  CHECK (effective_from GLOB '????-??-??T??:??:??.???Z' AND created_at GLOB '????-??-??T??:??:??.???Z'
    AND (effective_to IS NULL OR effective_to GLOB '????-??-??T??:??:??.???Z')
    AND (activated_at IS NULL OR activated_at GLOB '????-??-??T??:??:??.???Z')
    AND (retired_at IS NULL OR retired_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_plan_active
  ON partner_sponsorship_plan(integration_id, partner_tier_code) WHERE status='active';
DROP TRIGGER IF EXISTS partner_plan_no_delete;
CREATE TRIGGER partner_plan_no_delete BEFORE DELETE ON partner_sponsorship_plan
BEGIN SELECT RAISE(ABORT,'PARTNER_PLAN_NO_DELETE'); END;
DROP TRIGGER IF EXISTS partner_plan_status_forward;
CREATE TRIGGER partner_plan_status_forward BEFORE UPDATE OF status ON partner_sponsorship_plan
WHEN (OLD.status='active' AND NEW.status NOT IN ('active','retired'))
  OR (OLD.status='retired' AND NEW.status <> 'retired')
BEGIN SELECT RAISE(ABORT,'PARTNER_PLAN_STATUS_REVERSED'); END;
DROP TRIGGER IF EXISTS partner_plan_terms_immutable;
CREATE TRIGGER partner_plan_terms_immutable BEFORE UPDATE ON partner_sponsorship_plan
WHEN (OLD.status IN ('active','retired') OR EXISTS (SELECT 1 FROM company_sponsorship WHERE plan_version_id=OLD.id))
  AND (NEW.id IS NOT OLD.id OR NEW.integration_id IS NOT OLD.integration_id
    OR NEW.partner_tier_code IS NOT OLD.partner_tier_code OR NEW.version IS NOT OLD.version
    OR NEW.display_name IS NOT OLD.display_name OR NEW.access_profile IS NOT OLD.access_profile
    OR NEW.sponsored_term_months IS NOT OLD.sponsored_term_months
    OR NEW.wholesale_minor IS NOT OLD.wholesale_minor OR NEW.currency IS NOT OLD.currency
    OR NEW.intentional_zero_reason IS NOT OLD.intentional_zero_reason
    OR NEW.invoice_policy IS NOT OLD.invoice_policy
    OR NEW.post_term_share_mode IS NOT OLD.post_term_share_mode
    OR NEW.post_term_share_bps IS NOT OLD.post_term_share_bps
    OR NEW.post_term_share_terms_json IS NOT OLD.post_term_share_terms_json
    OR NEW.claim_window_days IS NOT OLD.claim_window_days
    OR NEW.consent_guidance_id IS NOT OLD.consent_guidance_id
    OR NEW.consent_guidance_sha256 IS NOT OLD.consent_guidance_sha256
    OR NEW.effective_from IS NOT OLD.effective_from
    OR NEW.supersedes_id IS NOT OLD.supersedes_id
    OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
    OR (OLD.activated_at IS NOT NULL AND (NEW.activated_at IS NOT OLD.activated_at OR NEW.activated_by IS NOT OLD.activated_by)))
BEGIN SELECT RAISE(ABORT,'PARTNER_PLAN_TERMS_IMMUTABLE'); END;

ALTER TABLE partner_integration_company ADD COLUMN plan_version_id TEXT REFERENCES partner_sponsorship_plan(id);
DROP TRIGGER IF EXISTS partner_link_plan_insert;
CREATE TRIGGER partner_link_plan_insert BEFORE INSERT ON partner_integration_company
WHEN NEW.plan_version_id IS NOT NULL AND NOT EXISTS
  (SELECT 1 FROM partner_sponsorship_plan WHERE id=NEW.plan_version_id AND integration_id=NEW.integration_id)
BEGIN SELECT RAISE(ABORT,'PARTNER_LINK_PLAN_MISMATCH'); END;
DROP TRIGGER IF EXISTS partner_link_plan_update;
CREATE TRIGGER partner_link_plan_update BEFORE UPDATE OF plan_version_id ON partner_integration_company
WHEN NEW.plan_version_id IS NOT NULL AND NOT EXISTS
  (SELECT 1 FROM partner_sponsorship_plan WHERE id=NEW.plan_version_id AND integration_id=NEW.integration_id)
BEGIN SELECT RAISE(ABORT,'PARTNER_LINK_PLAN_MISMATCH'); END;

CREATE TABLE IF NOT EXISTS company_sponsorship (
  id TEXT PRIMARY KEY NOT NULL,
  integration_id TEXT NOT NULL,
  intake_partner_id TEXT NOT NULL,
  integration_company_id TEXT NOT NULL REFERENCES partner_integration_company(id),
  company_id TEXT NOT NULL REFERENCES companies(id),
  plan_version_id TEXT NOT NULL REFERENCES partner_sponsorship_plan(id),
  terms_snapshot_json TEXT NOT NULL CHECK (json_valid(terms_snapshot_json)),
  terms_sha256 TEXT NOT NULL CHECK (length(terms_sha256)=64),
  status TEXT NOT NULL CHECK (status IN ('pending_acceptance','active','ended','revoked','held')),
  founder_invitation_id TEXT NOT NULL,
  founder_consent_id TEXT,
  accepted_by TEXT, accepted_at TEXT,
  accepted_consent_guidance_id TEXT REFERENCES guidance_record(id),
  accepted_consent_sha256 TEXT,
  starts_at TEXT, ends_at TEXT,
  wholesale_minor INTEGER NOT NULL CHECK (wholesale_minor >= 0),
  currency TEXT,
  comped_grant_id TEXT UNIQUE REFERENCES comped_membership_grant(id),
  activation_operation_id TEXT UNIQUE,
  revoked_at TEXT, revoked_by TEXT, revoke_reason TEXT,
  hold_reason TEXT,
  created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (id, integration_id, company_id),
  FOREIGN KEY (integration_id, intake_partner_id) REFERENCES partner_integration(id, intake_partner_id),
  FOREIGN KEY (integration_company_id, integration_id, company_id) REFERENCES partner_integration_company(id, integration_id, company_id),
  FOREIGN KEY (plan_version_id, integration_id) REFERENCES partner_sponsorship_plan(id, integration_id),
  FOREIGN KEY (founder_consent_id, integration_id, company_id) REFERENCES partner_integration_founder_consent(id, integration_id, company_id),
  CHECK ((wholesale_minor > 0 AND currency IS NOT NULL AND length(currency)=3 AND currency=upper(currency))
      OR (wholesale_minor=0 AND currency IS NULL)),
  CHECK (status NOT IN ('active','ended') OR
    (accepted_by IS NOT NULL AND accepted_at IS NOT NULL AND accepted_consent_guidance_id IS NOT NULL
     AND accepted_consent_sha256 IS NOT NULL AND starts_at IS NOT NULL AND ends_at IS NOT NULL
     AND ends_at > starts_at AND comped_grant_id IS NOT NULL AND founder_consent_id IS NOT NULL)),
  CHECK (status <> 'revoked' OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND length(trim(revoked_by)) > 0
    AND revoke_reason IS NOT NULL AND length(trim(revoke_reason)) > 0)),
  CHECK (status='revoked' OR (revoked_at IS NULL AND revoked_by IS NULL AND revoke_reason IS NULL)),
  CHECK (status <> 'held' OR hold_reason IS NOT NULL),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z' AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND (starts_at IS NULL OR starts_at GLOB '????-??-??T??:??:??.???Z')
    AND (ends_at IS NULL OR ends_at GLOB '????-??-??T??:??:??.???Z')
    AND (accepted_at IS NULL OR accepted_at GLOB '????-??-??T??:??:??.???Z')
    AND (revoked_at IS NULL OR revoked_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_company_sponsorship_live
  ON company_sponsorship(company_id) WHERE status IN ('pending_acceptance','active','held');
-- The sponsorship's amount and currency must equal the plan's (replaces Revision 1's composite FK, which a NULL currency would not enforce).
DROP TRIGGER IF EXISTS sponsorship_price_matches_plan;
CREATE TRIGGER sponsorship_price_matches_plan BEFORE INSERT ON company_sponsorship
WHEN NOT EXISTS (SELECT 1 FROM partner_sponsorship_plan p WHERE p.id=NEW.plan_version_id AND p.integration_id=NEW.integration_id
  AND p.status='active' AND coalesce(p.wholesale_minor,0)=NEW.wholesale_minor AND p.currency IS NEW.currency)
BEGIN SELECT RAISE(ABORT,'SPONSORSHIP_PRICE_MISMATCH'); END;
DROP TRIGGER IF EXISTS sponsorship_no_delete;
CREATE TRIGGER sponsorship_no_delete BEFORE DELETE ON company_sponsorship
BEGIN SELECT RAISE(ABORT,'SPONSORSHIP_NO_DELETE'); END;
DROP TRIGGER IF EXISTS sponsorship_status_forward;
CREATE TRIGGER sponsorship_status_forward BEFORE UPDATE OF status ON company_sponsorship
WHEN (OLD.status IN ('ended','revoked') AND NEW.status IS NOT OLD.status)
  OR (OLD.status='active' AND NEW.status NOT IN ('active','ended','revoked'))
  OR (OLD.status IN ('pending_acceptance','held') AND NEW.status='ended')
BEGIN SELECT RAISE(ABORT,'SPONSORSHIP_STATUS_REVERSED'); END;
DROP TRIGGER IF EXISTS sponsorship_snapshot_immutable;
CREATE TRIGGER sponsorship_snapshot_immutable BEFORE UPDATE ON company_sponsorship
WHEN NEW.id IS NOT OLD.id OR NEW.integration_id IS NOT OLD.integration_id OR NEW.intake_partner_id IS NOT OLD.intake_partner_id
  OR NEW.integration_company_id IS NOT OLD.integration_company_id OR NEW.company_id IS NOT OLD.company_id
  OR NEW.plan_version_id IS NOT OLD.plan_version_id
  OR NEW.terms_snapshot_json IS NOT OLD.terms_snapshot_json OR NEW.terms_sha256 IS NOT OLD.terms_sha256
  OR NEW.wholesale_minor IS NOT OLD.wholesale_minor OR NEW.currency IS NOT OLD.currency
  OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
  OR (OLD.status='revoked' AND (NEW.revoked_at IS NOT OLD.revoked_at OR NEW.revoked_by IS NOT OLD.revoked_by
      OR NEW.revoke_reason IS NOT OLD.revoke_reason))
BEGIN SELECT RAISE(ABORT,'SPONSORSHIP_SNAPSHOT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS sponsorship_terms_immutable;
CREATE TRIGGER sponsorship_terms_immutable BEFORE UPDATE ON company_sponsorship
WHEN OLD.accepted_at IS NOT NULL AND
  (NEW.founder_invitation_id IS NOT OLD.founder_invitation_id OR NEW.founder_consent_id IS NOT OLD.founder_consent_id
   OR NEW.accepted_by IS NOT OLD.accepted_by OR NEW.accepted_at IS NOT OLD.accepted_at
   OR NEW.accepted_consent_guidance_id IS NOT OLD.accepted_consent_guidance_id
   OR NEW.accepted_consent_sha256 IS NOT OLD.accepted_consent_sha256
   OR NEW.starts_at IS NOT OLD.starts_at OR NEW.ends_at IS NOT OLD.ends_at
   OR NEW.comped_grant_id IS NOT OLD.comped_grant_id
   OR NEW.activation_operation_id IS NOT OLD.activation_operation_id)
BEGIN SELECT RAISE(ABORT,'SPONSORSHIP_TERMS_IMMUTABLE'); END;

-- What the intake partner owes Capavate (never the consortium ledger)
CREATE TABLE IF NOT EXISTS partner_sponsorship_obligation (
  id TEXT PRIMARY KEY NOT NULL,
  intake_partner_id TEXT NOT NULL REFERENCES intake_partner(id),
  integration_id TEXT NOT NULL,
  sponsorship_id TEXT NOT NULL UNIQUE,
  company_id TEXT NOT NULL,
  plan_version_id TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL CHECK (length(currency)=3 AND currency=upper(currency)),
  recorded_at TEXT NOT NULL,
  service_start_at TEXT NOT NULL, service_end_at TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','invoiced','paid','written_off')),
  invoice_reference TEXT, invoiced_at TEXT, invoiced_by TEXT,
  paid_reference TEXT, paid_at TEXT, paid_by TEXT,
  written_off_reason TEXT, written_off_at TEXT, written_off_by TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  FOREIGN KEY (sponsorship_id, integration_id, company_id) REFERENCES company_sponsorship(id, integration_id, company_id),
  FOREIGN KEY (integration_id, intake_partner_id) REFERENCES partner_integration(id, intake_partner_id),
  FOREIGN KEY (plan_version_id, integration_id) REFERENCES partner_sponsorship_plan(id, integration_id),
  CHECK (service_end_at > service_start_at),
  CHECK (state <> 'invoiced' OR (invoice_reference IS NOT NULL AND invoiced_at IS NOT NULL AND invoiced_by IS NOT NULL)),
  CHECK (state <> 'paid' OR (invoice_reference IS NOT NULL AND invoiced_at IS NOT NULL AND paid_at IS NOT NULL AND paid_by IS NOT NULL)),
  CHECK (state <> 'written_off' OR (written_off_reason IS NOT NULL AND written_off_at IS NOT NULL AND written_off_by IS NOT NULL)),
  CHECK (recorded_at GLOB '????-??-??T??:??:??.???Z' AND created_at GLOB '????-??-??T??:??:??.???Z'
    AND updated_at GLOB '????-??-??T??:??:??.???Z' AND service_start_at GLOB '????-??-??T??:??:??.???Z'
    AND service_end_at GLOB '????-??-??T??:??:??.???Z'
    AND (invoiced_at IS NULL OR invoiced_at GLOB '????-??-??T??:??:??.???Z')
    AND (paid_at IS NULL OR paid_at GLOB '????-??-??T??:??:??.???Z')
    AND (written_off_at IS NULL OR written_off_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE INDEX IF NOT EXISTS idx_partner_obligation_partner ON partner_sponsorship_obligation(intake_partner_id, currency, state);
DROP TRIGGER IF EXISTS partner_obligation_no_delete;
CREATE TRIGGER partner_obligation_no_delete BEFORE DELETE ON partner_sponsorship_obligation
BEGIN SELECT RAISE(ABORT,'PARTNER_OBLIGATION_NO_DELETE'); END;
-- pending -> invoiced -> paid; pending or invoiced -> written_off; nothing else.
DROP TRIGGER IF EXISTS partner_obligation_state_forward;
CREATE TRIGGER partner_obligation_state_forward BEFORE UPDATE OF state ON partner_sponsorship_obligation
WHEN NEW.state IS NOT OLD.state AND NOT (
     (OLD.state='pending' AND NEW.state IN ('invoiced','written_off'))
  OR (OLD.state='invoiced' AND NEW.state IN ('paid','written_off')))
BEGIN SELECT RAISE(ABORT,'PARTNER_OBLIGATION_STATE_REVERSED'); END;
DROP TRIGGER IF EXISTS partner_obligation_terms_immutable;
CREATE TRIGGER partner_obligation_terms_immutable BEFORE UPDATE ON partner_sponsorship_obligation
WHEN NEW.id IS NOT OLD.id OR NEW.intake_partner_id IS NOT OLD.intake_partner_id OR NEW.integration_id IS NOT OLD.integration_id
  OR NEW.sponsorship_id IS NOT OLD.sponsorship_id OR NEW.company_id IS NOT OLD.company_id
  OR NEW.plan_version_id IS NOT OLD.plan_version_id
  OR NEW.amount_minor IS NOT OLD.amount_minor OR NEW.currency IS NOT OLD.currency
  OR NEW.recorded_at IS NOT OLD.recorded_at OR NEW.service_start_at IS NOT OLD.service_start_at
  OR NEW.service_end_at IS NOT OLD.service_end_at OR NEW.created_at IS NOT OLD.created_at
  OR (OLD.invoiced_at IS NOT NULL AND (NEW.invoiced_at IS NOT OLD.invoiced_at OR NEW.invoice_reference IS NOT OLD.invoice_reference))
  OR (OLD.paid_at IS NOT NULL AND (NEW.paid_at IS NOT OLD.paid_at OR NEW.paid_reference IS NOT OLD.paid_reference))
BEGIN SELECT RAISE(ABORT,'PARTNER_OBLIGATION_TERMS_IMMUTABLE'); END;
CREATE TABLE IF NOT EXISTS partner_sponsorship_obligation_history (
  id TEXT PRIMARY KEY NOT NULL,
  obligation_id TEXT NOT NULL REFERENCES partner_sponsorship_obligation(id),
  from_state TEXT, to_state TEXT NOT NULL,
  reference TEXT, reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL CHECK (created_at GLOB '????-??-??T??:??:??.???Z')
) STRICT;
DROP TRIGGER IF EXISTS partner_obligation_history_no_update;
CREATE TRIGGER partner_obligation_history_no_update BEFORE UPDATE ON partner_sponsorship_obligation_history
BEGIN SELECT RAISE(ABORT,'PARTNER_OBLIGATION_HISTORY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS partner_obligation_history_no_delete;
CREATE TRIGGER partner_obligation_history_no_delete BEFORE DELETE ON partner_sponsorship_obligation_history
BEGIN SELECT RAISE(ABORT,'PARTNER_OBLIGATION_HISTORY_NO_DELETE'); END;
