-- 0262 · MSPV Wave 1 · G1 · W1-01 · managed tier columns on spv and the chained
-- spv_managed_tier_change record. Copied from mspv/preflight/wave1/WAVE1_DDL.md
-- (version 4.2) with the CHAIN macro expanded. Mirrored byte-identical in
-- server/db/migrations/. Additive only; runs inside the runner's transaction.
ALTER TABLE spv ADD COLUMN managed_tier INTEGER NOT NULL DEFAULT 0 CHECK (managed_tier IN (0,1));
ALTER TABLE spv ADD COLUMN administrator_of_record TEXT CHECK (administrator_of_record IS NULL OR administrator_of_record IN ('sponsor_partner','named_partner','capavate_operations'));
ALTER TABLE spv ADD COLUMN administrator_partner_id TEXT;
ALTER TABLE spv ADD COLUMN services_agreement_ref TEXT;
ALTER TABLE spv ADD COLUMN managed_tier_enabled_at TEXT CHECK (managed_tier_enabled_at IS NULL OR managed_tier_enabled_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*');
ALTER TABLE spv ADD COLUMN managed_tier_enabled_by TEXT;
ALTER TABLE spv ADD COLUMN founder_initiated INTEGER NOT NULL DEFAULT 0 CHECK (founder_initiated IN (0,1));
ALTER TABLE spv ADD COLUMN founder_acceptance_required INTEGER NOT NULL DEFAULT 0 CHECK (founder_acceptance_required IN (0,1));
ALTER TABLE spv ADD COLUMN portfolio_vote_policy TEXT CHECK (portfolio_vote_policy IS NULL OR portfolio_vote_policy IN ('administrator_as_similarly_situated','proxy_company_non_material','proxy_lead_investor'));
ALTER TABLE spv ADD COLUMN jurisdiction_pack_id TEXT;
ALTER TABLE spv ADD COLUMN jurisdiction_pack_version INTEGER CHECK (jurisdiction_pack_version IS NULL OR jurisdiction_pack_version > 0);

DROP TRIGGER IF EXISTS trg_spv_managed_tier_rules_insert;
CREATE TRIGGER trg_spv_managed_tier_rules_insert BEFORE INSERT ON spv
WHEN NEW.managed_tier = 1 AND (
     NEW.administrator_of_record IS NULL
  OR (NEW.administrator_of_record = 'named_partner' AND NEW.administrator_partner_id IS NULL)
  OR (NEW.administrator_of_record = 'capavate_operations' AND NEW.services_agreement_ref IS NULL)
  OR NEW.jurisdiction_pack_id IS NULL OR NEW.jurisdiction_pack_version IS NULL
  OR NEW.managed_tier_enabled_at IS NULL OR NEW.managed_tier_enabled_by IS NULL)
BEGIN SELECT RAISE(ABORT, 'SPV_MANAGED_TIER_RULES'); END;
DROP TRIGGER IF EXISTS trg_spv_managed_tier_rules_update;
CREATE TRIGGER trg_spv_managed_tier_rules_update BEFORE UPDATE OF managed_tier, administrator_of_record, administrator_partner_id, services_agreement_ref, jurisdiction_pack_id, jurisdiction_pack_version ON spv
WHEN NEW.managed_tier = 1 AND (
     NEW.administrator_of_record IS NULL
  OR (NEW.administrator_of_record = 'named_partner' AND NEW.administrator_partner_id IS NULL)
  OR (NEW.administrator_of_record = 'capavate_operations' AND NEW.services_agreement_ref IS NULL)
  OR NEW.jurisdiction_pack_id IS NULL OR NEW.jurisdiction_pack_version IS NULL
  OR NEW.managed_tier_enabled_at IS NULL OR NEW.managed_tier_enabled_by IS NULL)
BEGIN SELECT RAISE(ABORT, 'SPV_MANAGED_TIER_RULES'); END;
DROP TRIGGER IF EXISTS trg_spv_managed_tier_lock;
CREATE TRIGGER trg_spv_managed_tier_lock BEFORE UPDATE OF managed_tier ON spv
WHEN OLD.managed_tier = 1 AND NEW.managed_tier = 0
  AND EXISTS (SELECT 1 FROM spv_subscription WHERE spv_id = OLD.id)
BEGIN SELECT RAISE(ABORT, 'MANAGED_TIER_LOCKED'); END;
CREATE INDEX IF NOT EXISTS idx_spv_managed_tier ON spv (managed_tier) WHERE managed_tier = 1;

CREATE TABLE IF NOT EXISTS spv_managed_tier_change (
  id            TEXT PRIMARY KEY CHECK (id = 'mtc_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id            TEXT NOT NULL,
  change_kind       TEXT NOT NULL CHECK (change_kind IN ('activate','upgrade','administrator_change','pack_repin','switch_off')),
  before_json       TEXT NOT NULL CHECK (json_valid(before_json)),
  after_json        TEXT NOT NULL CHECK (json_valid(after_json)),
  actor_kind        TEXT NOT NULL CHECK (actor_kind IN ('partner_user','admin','system')),
  actor_id          TEXT NOT NULL,
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_spv_managed_tier_change_no_update;
CREATE TRIGGER trg_spv_managed_tier_change_no_update BEFORE UPDATE ON spv_managed_tier_change
BEGIN SELECT RAISE(ABORT, 'MANAGED_TIER_CHANGE_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_spv_managed_tier_change_no_delete;
CREATE TRIGGER trg_spv_managed_tier_change_no_delete BEFORE DELETE ON spv_managed_tier_change
BEGIN SELECT RAISE(ABORT, 'MANAGED_TIER_CHANGE_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_spv_managed_tier_change_fork;
CREATE TRIGGER trg_spv_managed_tier_change_fork BEFORE INSERT ON spv_managed_tier_change
WHEN NOT EXISTS (SELECT 1 FROM spv_managed_tier_change WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM spv_managed_tier_change ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'MANAGED_TIER_CHANGE_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_spv_managed_tier_change_spv ON spv_managed_tier_change (spv_id, seq);
