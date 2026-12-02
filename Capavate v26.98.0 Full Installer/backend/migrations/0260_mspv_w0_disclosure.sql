-- 0260_mspv_w0_disclosure.sql
-- MSPV Wave 0 · W0-10 (LD-26, LD-31) · counsel-approved disclosure versions.
--
-- One row per version of one disclosure text in one language for one scope
-- (a jurisdiction code, or NULL for every jurisdiction). A version is written
-- as a draft, made active by an administrator with the counsel reference that
-- approved its wording, and later retired. Activating a version retires the
-- version that was active for the same scope in the same transaction. The text
-- and its hash never change after the row is written, so an acceptance in
-- legal_consents (document_id 'disclosure:<key>:<language>:<jurisdiction or
-- global>', document_version = version) always names the exact text accepted.
--
-- Safe to re-apply: IF NOT EXISTS, DROP TRIGGER then CREATE TRIGGER, and
-- INSERT OR IGNORE on a fixed id.

CREATE TABLE IF NOT EXISTS disclosure_version (
  id                 TEXT PRIMARY KEY,
  disclosure_key     TEXT NOT NULL CHECK (length(disclosure_key) BETWEEN 1 AND 160 AND disclosure_key NOT GLOB '*[^a-z0-9_.-]*'),
  version            TEXT NOT NULL CHECK (length(version) BETWEEN 1 AND 32),
  language           TEXT NOT NULL DEFAULT 'en',
  jurisdiction_code  TEXT,
  body               TEXT NOT NULL CHECK (length(body) > 0),
  body_sha256        TEXT NOT NULL CHECK (length(body_sha256) = 64),
  status             TEXT NOT NULL CHECK (status IN ('draft','active','retired')),
  counsel_reference  TEXT,
  counsel_signed_at  TEXT CHECK (counsel_signed_at IS NULL OR counsel_signed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  activated_at       TEXT CHECK (activated_at IS NULL OR activated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  activated_by       TEXT,
  activation_reason  TEXT,
  retired_at         TEXT CHECK (retired_at IS NULL OR retired_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  retired_by         TEXT,
  retire_reason      TEXT,
  created_at         TEXT NOT NULL,
  created_by         TEXT NOT NULL
) STRICT;

-- LD-26: NULL-safe uniqueness, one index for the every-jurisdiction scope and
-- one for jurisdiction-specific rows.
CREATE UNIQUE INDEX IF NOT EXISTS ux_disclosure_version_global
  ON disclosure_version (disclosure_key, version, language) WHERE jurisdiction_code IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_disclosure_version_scoped
  ON disclosure_version (disclosure_key, version, language, jurisdiction_code) WHERE jurisdiction_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_disclosure_version_scope_status
  ON disclosure_version (disclosure_key, language, jurisdiction_code, status);

-- A version is written as a draft with no activation or retirement fields.
DROP TRIGGER IF EXISTS trg_disclosure_version_insert;
CREATE TRIGGER trg_disclosure_version_insert
BEFORE INSERT ON disclosure_version
WHEN NEW.status <> 'draft' OR NEW.activated_at IS NOT NULL OR NEW.activated_by IS NOT NULL
  OR NEW.activation_reason IS NOT NULL OR NEW.retired_at IS NOT NULL OR NEW.retired_by IS NOT NULL
  OR NEW.retire_reason IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'DISCLOSURE_VERSION_BAD_TRANSITION');
END;

-- The text, its hash and its scope never change.
DROP TRIGGER IF EXISTS trg_disclosure_version_content;
CREATE TRIGGER trg_disclosure_version_content
BEFORE UPDATE ON disclosure_version
WHEN NEW.id IS NOT OLD.id OR NEW.body IS NOT OLD.body OR NEW.body_sha256 IS NOT OLD.body_sha256
  OR NEW.disclosure_key IS NOT OLD.disclosure_key OR NEW.version IS NOT OLD.version
  OR NEW.language IS NOT OLD.language OR NEW.jurisdiction_code IS NOT OLD.jurisdiction_code
  OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
BEGIN
  SELECT RAISE(ABORT, 'DISCLOSURE_VERSION_IMMUTABLE');
END;

-- A retired version never changes again.
DROP TRIGGER IF EXISTS trg_disclosure_version_retired;
CREATE TRIGGER trg_disclosure_version_retired
BEFORE UPDATE ON disclosure_version
WHEN OLD.status = 'retired'
BEGIN
  SELECT RAISE(ABORT, 'DISCLOSURE_VERSION_IMMUTABLE');
END;

-- draft -> active | retired, active -> retired; nothing else.
DROP TRIGGER IF EXISTS trg_disclosure_version_transition;
CREATE TRIGGER trg_disclosure_version_transition
BEFORE UPDATE ON disclosure_version
WHEN NEW.status IS NOT OLD.status AND NOT (
     (OLD.status = 'draft' AND NEW.status IN ('active','retired'))
  OR (OLD.status = 'active' AND NEW.status = 'retired'))
BEGIN
  SELECT RAISE(ABORT, 'DISCLOSURE_VERSION_BAD_TRANSITION');
END;

-- Activation needs the counsel reference, set in the same update.
DROP TRIGGER IF EXISTS trg_disclosure_version_activation_counsel;
CREATE TRIGGER trg_disclosure_version_activation_counsel
BEFORE UPDATE ON disclosure_version
WHEN OLD.status = 'draft' AND NEW.status = 'active'
  AND (NEW.counsel_reference IS NULL OR trim(NEW.counsel_reference) = '')
BEGIN
  SELECT RAISE(ABORT, 'DISCLOSURE_VERSION_BAD_TRANSITION');
END;

-- The counsel and activation fields change only in the update that activates.
DROP TRIGGER IF EXISTS trg_disclosure_version_activation_fields;
CREATE TRIGGER trg_disclosure_version_activation_fields
BEFORE UPDATE ON disclosure_version
WHEN NOT (OLD.status = 'draft' AND NEW.status = 'active') AND (
     NEW.counsel_reference IS NOT OLD.counsel_reference OR NEW.counsel_signed_at IS NOT OLD.counsel_signed_at
  OR NEW.activated_at IS NOT OLD.activated_at OR NEW.activated_by IS NOT OLD.activated_by
  OR NEW.activation_reason IS NOT OLD.activation_reason)
BEGIN
  SELECT RAISE(ABORT, 'DISCLOSURE_VERSION_IMMUTABLE');
END;

-- The retirement fields change only in the update that retires.
DROP TRIGGER IF EXISTS trg_disclosure_version_retire_fields;
CREATE TRIGGER trg_disclosure_version_retire_fields
BEFORE UPDATE ON disclosure_version
WHEN NOT (NEW.status = 'retired' AND OLD.status <> 'retired') AND (
     NEW.retired_at IS NOT OLD.retired_at OR NEW.retired_by IS NOT OLD.retired_by
  OR NEW.retire_reason IS NOT OLD.retire_reason)
BEGIN
  SELECT RAISE(ABORT, 'DISCLOSURE_VERSION_IMMUTABLE');
END;

DROP TRIGGER IF EXISTS trg_disclosure_version_no_delete;
CREATE TRIGGER trg_disclosure_version_no_delete
BEFORE DELETE ON disclosure_version
BEGIN
  SELECT RAISE(ABORT, 'DISCLOSURE_VERSION_NO_DELETE');
END;

-- generated seed: start (scripts/disclosure/build_0260_seed.mjs writes this part; do not edit by hand)
INSERT OR IGNORE INTO disclosure_version (id, disclosure_key, version, language, jurisdiction_code, body, body_sha256, status, created_at, created_by) VALUES ('dv_managed_vehicle_responsibilities_v1', 'managed_vehicle.responsibilities', '1', 'en', NULL, 'I understand that Capavate performs no check of any kind on this distribution. Capavate does not calculate, recalculate, verify, approve or audit the amount, the allocation between investors, the waterfall, the hurdle, the carried interest, the withholding, or any other part of it. Capavate does not confirm that any money has moved. Capavate records what I enter.

I understand that Capavate performs no check of any kind on this capital call. Capavate does not calculate, recalculate, verify, approve or audit the amount, the allocation between investors, the waterfall, the hurdle, the carried interest, the withholding, or any other part of it. Capavate does not confirm that any money has moved. Capavate records what I enter.

3.2 The Partner is solely responsible for the formation, governance, administration, and legal compliance of each SPV it creates or manages. The Platform provides software and administrative tooling only and is not the manager, general partner, adviser, broker-dealer, or fiduciary of any SPV or LP.

3.3 The Partner will not represent that the Platform sponsors, endorses, guarantees, or is responsible for any Deal, SPV, or investment outcome.

4.2 The Partner is responsible for determining the lawful basis (exemption/registration) for each offering and for ensuring each Deal is offered only to eligible investors under Applicable Law.

5.1 The Partner is responsible for the accuracy of all SPV terms it enters on the Platform (structure, mandate mode, fees, carry, distribution scope, LP visibility, and lifecycle states).

5.3 The Partner is responsible for the correctness of wire instructions, capital calls, deployments, and distributions, and for reconciling funds actually received before confirming any funded or committed state.', '9047c3fd86202b5894bfeeedefa2c1bc32af20631f4e38052de6026008b51c85', 'draft', '2026-11-06T00:00:00.000Z', 'migration:0260');
-- generated seed: end
