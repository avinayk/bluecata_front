-- 0309 · Partner Integration API hub, Wave 3 (release 26.88.0) · company access profiles (base profile, source,
-- version, reason) and their immutable history; the network_notice_guidance_id column on partner_sponsorship_plan;
-- the AM-API-42 backfill of a profile row for every company already linked to an integration. Source of truth:
-- mspv/preflight/api/API_SCHEMA_APPENDIX.md v2.1 (Wave 3 block, byte for byte). Mirrored byte-identical in
-- server/db/migrations/. Additive only; idempotent (CREATE ... IF NOT EXISTS, DROP TRIGGER IF EXISTS before CREATE
-- TRIGGER, INSERT ... WHERE NOT EXISTS; the one ALTER TABLE ADD COLUMN is applied once by the ledger runner and guarded
-- by column presence in the test installer). Every table is STRICT. Parents: companies (0000), partner_integration,
-- partner_integration_company (0305), partner_sponsorship_plan (0307), guidance_record (0258).
CREATE TABLE IF NOT EXISTS company_access_profile (
  company_id TEXT PRIMARY KEY NOT NULL REFERENCES companies(id),
  base_profile TEXT NOT NULL CHECK (base_profile IN ('full','network')),
  source_kind TEXT NOT NULL CHECK (source_kind IN ('partner_plan','intake_default','admin')),
  integration_id TEXT REFERENCES partner_integration(id),
  integration_company_id TEXT REFERENCES partner_integration_company(id),
  plan_version_id TEXT REFERENCES partner_sponsorship_plan(id),
  version INTEGER NOT NULL CHECK (version > 0),
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  set_at TEXT NOT NULL CHECK (set_at GLOB '????-??-??T??:??:??.???Z'),
  set_by TEXT NOT NULL,
  CHECK (source_kind <> 'partner_plan' OR (integration_id IS NOT NULL AND integration_company_id IS NOT NULL AND plan_version_id IS NOT NULL)),
  CHECK (source_kind <> 'intake_default' OR plan_version_id IS NULL),
  CHECK ((integration_id IS NULL AND integration_company_id IS NULL AND plan_version_id IS NULL)
      OR (integration_id IS NOT NULL AND integration_company_id IS NOT NULL AND plan_version_id IS NOT NULL)),
  FOREIGN KEY (integration_company_id, integration_id, company_id) REFERENCES partner_integration_company(id, integration_id, company_id),
  FOREIGN KEY (plan_version_id, integration_id) REFERENCES partner_sponsorship_plan(id, integration_id)
) STRICT;
DROP TRIGGER IF EXISTS partner_profile_no_delete;
CREATE TRIGGER partner_profile_no_delete BEFORE DELETE ON company_access_profile
BEGIN SELECT RAISE(ABORT,'PARTNER_PROFILE_NO_DELETE'); END;
DROP TRIGGER IF EXISTS partner_profile_version;
CREATE TRIGGER partner_profile_version BEFORE UPDATE ON company_access_profile
WHEN NEW.company_id IS NOT OLD.company_id OR NEW.version <> OLD.version+1 OR length(trim(NEW.reason))=0
BEGIN SELECT RAISE(ABORT,'PARTNER_PROFILE_VERSION_REQUIRED'); END;
CREATE TABLE IF NOT EXISTS company_access_profile_history (
  id TEXT PRIMARY KEY NOT NULL,
  company_id TEXT NOT NULL,
  from_profile TEXT, to_profile TEXT NOT NULL CHECK (to_profile IN ('full','network')),
  from_version INTEGER, to_version INTEGER NOT NULL,
  source_kind TEXT NOT NULL, plan_version_id TEXT, reason TEXT NOT NULL, actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL CHECK (created_at GLOB '????-??-??T??:??:??.???Z')
) STRICT;
DROP TRIGGER IF EXISTS partner_profile_history_no_update;
CREATE TRIGGER partner_profile_history_no_update BEFORE UPDATE ON company_access_profile_history
BEGIN SELECT RAISE(ABORT,'PARTNER_PROFILE_HISTORY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS partner_profile_history_no_delete;
CREATE TRIGGER partner_profile_history_no_delete BEFORE DELETE ON company_access_profile_history
BEGIN SELECT RAISE(ABORT,'PARTNER_PROFILE_HISTORY_NO_DELETE'); END;
ALTER TABLE partner_sponsorship_plan ADD COLUMN network_notice_guidance_id TEXT REFERENCES guidance_record(id);
-- AM-API-42: every intake company carries a profile row from Wave 3 on. Rows for companies transferred before this
-- migration: a link with a plan takes the plan's access profile (source partner_plan); a link without a plan is full
-- (source intake_default). Legacy companies with no link get no row (the resolver reads them as full, source legacy).
INSERT INTO company_access_profile (company_id, base_profile, source_kind, integration_id, integration_company_id, plan_version_id, version, reason, set_at, set_by)
SELECT l.company_id, p.access_profile, 'partner_plan', l.integration_id, l.id, l.plan_version_id, 1,
       'backfilled at migration 0309 from the plan named at transfer', strftime('%Y-%m-%dT%H:%M:%fZ','now'), 'migration:0309'
FROM partner_integration_company l JOIN partner_sponsorship_plan p ON p.id = l.plan_version_id AND p.integration_id = l.integration_id
WHERE l.company_id IS NOT NULL AND l.plan_version_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM company_access_profile a WHERE a.company_id = l.company_id);
INSERT INTO company_access_profile (company_id, base_profile, source_kind, integration_id, integration_company_id, plan_version_id, version, reason, set_at, set_by)
SELECT l.company_id, 'full', 'intake_default', NULL, NULL, NULL, 1,
       'backfilled at migration 0309: transferred without a plan', strftime('%Y-%m-%dT%H:%M:%fZ','now'), 'migration:0309'
FROM partner_integration_company l
WHERE l.company_id IS NOT NULL AND l.plan_version_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM company_access_profile a WHERE a.company_id = l.company_id);
