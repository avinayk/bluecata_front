-- MSPV Wave 2 · G2b · W2-05 round verification (WAVE2_DDL.md v3.8, 0287).
-- Not re-apply safe: the vehicle_disbursement rebuild runs once through the migration runner, or through the
-- harness installer server/lib/roundVerification/roundVerificationSchema.ts when payload_version is absent.

CREATE TABLE IF NOT EXISTS round_verification_optin (
  id                    TEXT PRIMARY KEY,
  round_id              TEXT NOT NULL,
  company_id            TEXT NOT NULL,
  enabled               INTEGER NOT NULL CHECK (enabled IN (0,1)),
  reviewer_kind         TEXT NOT NULL CHECK (reviewer_kind IN ('founder_team','partner')),
  reviewer_partner_id   TEXT,
  checks_json           TEXT NOT NULL CHECK (json_valid(checks_json)),
  enabled_by            TEXT NOT NULL,
  enabled_at            TEXT NOT NULL CHECK (enabled_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  disclosure_version_id TEXT NOT NULL,
  quote_snapshot_json   TEXT CHECK (quote_snapshot_json IS NULL OR json_valid(quote_snapshot_json)),
  version               INTEGER NOT NULL CHECK (version >= 1),
  UNIQUE (round_id, version),
  CHECK ((reviewer_kind = 'partner') = (reviewer_partner_id IS NOT NULL))
) STRICT;
DROP TRIGGER IF EXISTS trg_round_verification_optin_no_update;
CREATE TRIGGER trg_round_verification_optin_no_update BEFORE UPDATE ON round_verification_optin
BEGIN SELECT RAISE(ABORT, 'ROUND_VERIFICATION_OPTIN_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_round_verification_optin_no_delete;
CREATE TRIGGER trg_round_verification_optin_no_delete BEFORE DELETE ON round_verification_optin
BEGIN SELECT RAISE(ABORT, 'ROUND_VERIFICATION_OPTIN_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS round_verification_request (
  id                 TEXT PRIMARY KEY,
  round_id           TEXT NOT NULL,
  company_id         TEXT NOT NULL,
  investor_id        TEXT NOT NULL,
  entity_id          TEXT,
  optin_id           TEXT NOT NULL REFERENCES round_verification_optin(id),
  source_door        TEXT NOT NULL CHECK (source_door IN ('direct_soft_circle','decision_patch','decision_shortcut','sweep')),
  source_ref         TEXT NOT NULL,
  status             TEXT NOT NULL CHECK (status IN ('queued','running','decided','not_configured','failed','cancelled')),
  attempt_id         TEXT,
  quote_cost_minor   INTEGER CHECK (quote_cost_minor IS NULL OR quote_cost_minor >= 0),
  quote_currency     TEXT CHECK (quote_currency IS NULL OR length(quote_currency) = 3),
  cost_state         TEXT NOT NULL CHECK (cost_state IN ('pending','billed','none_sandbox','none_manual','not_configured','quote_exceeds_disclosure')),
  disbursement_id    TEXT,
  created_at         TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_at         TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*')
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS ux_rvr_economic ON round_verification_request (round_id, investor_id, COALESCE(entity_id,''), source_ref);
CREATE INDEX IF NOT EXISTS idx_rvr_status ON round_verification_request (status, created_at);
DROP TRIGGER IF EXISTS trg_round_verification_request_no_delete;
CREATE TRIGGER trg_round_verification_request_no_delete BEFORE DELETE ON round_verification_request
BEGIN SELECT RAISE(ABORT, 'ROUND_VERIFICATION_REQUEST_NO_DELETE'); END;

DROP TABLE IF EXISTS vehicle_disbursement__w2;
CREATE TABLE vehicle_disbursement__w2 (
  id              TEXT PRIMARY KEY CHECK (id = 'vdb_' || printf('%012d', seq)),
  seq             INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id          TEXT,
  round_id        TEXT,
  company_id      TEXT,
  payer_kind      TEXT NOT NULL CHECK (payer_kind IN ('vehicle','founder_company','partner')),
  payer_id        TEXT NOT NULL,
  description     TEXT NOT NULL CHECK (length(trim(description)) > 0),
  amount_minor    INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency        TEXT NOT NULL CHECK (length(currency) = 3),
  incurred_at     TEXT NOT NULL CHECK (incurred_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  evidence_ref    TEXT,
  authorised_by   TEXT NOT NULL,
  source_ref      TEXT,
  payload_version INTEGER NOT NULL DEFAULT 1 CHECK (payload_version IN (1,2)),
  changed_at      TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by      TEXT NOT NULL,
  change_reason   TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash       TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash            TEXT NOT NULL UNIQUE CHECK (length(hash) = 64),
  CHECK ((spv_id IS NOT NULL) + (round_id IS NOT NULL) = 1),
  CHECK (round_id IS NULL OR company_id IS NOT NULL)
) STRICT;
INSERT INTO vehicle_disbursement__w2 (id, seq, spv_id, round_id, company_id, payer_kind, payer_id, description, amount_minor, currency, incurred_at, evidence_ref, authorised_by, source_ref, payload_version, changed_at, changed_by, change_reason, prev_hash, hash)
  SELECT id, seq, spv_id, NULL, NULL, payer_kind, payer_id, description, amount_minor, currency, incurred_at, evidence_ref, authorised_by, NULL, 1, changed_at, changed_by, change_reason, prev_hash, hash FROM vehicle_disbursement;
DROP TABLE vehicle_disbursement;
PRAGMA legacy_alter_table = ON;
ALTER TABLE vehicle_disbursement__w2 RENAME TO vehicle_disbursement;
PRAGMA legacy_alter_table = OFF;
DROP TRIGGER IF EXISTS trg_vehicle_disbursement_no_update;
CREATE TRIGGER trg_vehicle_disbursement_no_update BEFORE UPDATE ON vehicle_disbursement
BEGIN SELECT RAISE(ABORT, 'VEHICLE_DISBURSEMENT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_disbursement_no_delete;
CREATE TRIGGER trg_vehicle_disbursement_no_delete BEFORE DELETE ON vehicle_disbursement
BEGIN SELECT RAISE(ABORT, 'VEHICLE_DISBURSEMENT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_disbursement_fork;
CREATE TRIGGER trg_vehicle_disbursement_fork BEFORE INSERT ON vehicle_disbursement
WHEN NOT EXISTS (SELECT 1 FROM vehicle_disbursement WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_disbursement ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_DISBURSEMENT_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_vehicle_disbursement_vehicle ON vehicle_disbursement (spv_id, seq);
CREATE INDEX IF NOT EXISTS idx_vehicle_disbursement_round ON vehicle_disbursement (round_id, seq);
CREATE UNIQUE INDEX IF NOT EXISTS ux_vehicle_disbursement_source ON vehicle_disbursement (source_ref) WHERE source_ref IS NOT NULL;

-- Fix round 1 (A-04): every provider attempt a request started, and every later attempt that answers one of them
-- (a refresh or a webhook result), linked to that request only. Billing reads a request's decided result from its
-- own linked attempts, never from a subject-wide query. One attempt belongs to at most one request.
CREATE TABLE IF NOT EXISTS round_verification_request_attempt (
  attempt_id  TEXT PRIMARY KEY,
  request_id  TEXT NOT NULL REFERENCES round_verification_request(id),
  linked_by   TEXT NOT NULL CHECK (linked_by IN ('start','answer')),
  linked_at   TEXT NOT NULL CHECK (linked_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*')
) STRICT;
CREATE INDEX IF NOT EXISTS idx_rvra_request ON round_verification_request_attempt (request_id);
CREATE TRIGGER IF NOT EXISTS trg_rvra_no_update BEFORE UPDATE ON round_verification_request_attempt
BEGIN SELECT RAISE(ABORT, 'ROUND_VERIFICATION_REQUEST_ATTEMPT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS trg_rvra_no_delete BEFORE DELETE ON round_verification_request_attempt
BEGIN SELECT RAISE(ABORT, 'ROUND_VERIFICATION_REQUEST_ATTEMPT_NO_DELETE'); END;
