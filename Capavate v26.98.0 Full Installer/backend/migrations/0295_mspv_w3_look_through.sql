-- MSPV Wave 3 · 0295. Generated from mspv/preflight/wave3/WAVE3_DDL.md (approved) by mspv/tools/expand_ddl.py; do not hand-edit.

ALTER TABLE spv ADD COLUMN look_through_policy TEXT NOT NULL DEFAULT 'none' CHECK (look_through_policy IN ('none','names_only','names_and_marks'));
-- vehicle_manual_holding is NOT altered (chained hash image unchanged, LD-W3-08)

-- issuer permission to disclose a holding to the vehicle's LPs (LD-W3-08); written by the founder route or, for off-platform counterparties, by the sponsor with evidence
CREATE TABLE IF NOT EXISTS issuer_disclosure_permission (
  id            TEXT PRIMARY KEY CHECK (id = 'idp_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id          TEXT NOT NULL,
  company_id      TEXT,                              -- platform company (founder grant); NULL for an off-platform counterparty
  manual_lineage_id TEXT,                            -- vehicle_manual_holding.lineage_id for an off-platform counterparty
  scope           TEXT NOT NULL CHECK (scope IN ('names_only','names_and_marks')),
  status          TEXT NOT NULL CHECK (status IN ('active','revoked')),
  granted_by      TEXT NOT NULL,                     -- founder user (company grant) or sponsor user (counterparty evidence)
  grant_kind      TEXT NOT NULL CHECK (grant_kind IN ('founder','counterparty_evidence')),
  wording_version TEXT NOT NULL,                     -- founder-facing wording guidance version (founder) or 'n/a' (counterparty)
  evidence_ref    TEXT,   -- required for counterparty_evidence
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64),
  CHECK ((company_id IS NULL) <> (manual_lineage_id IS NULL)),
  CHECK ((grant_kind = 'founder') = (company_id IS NOT NULL)),
  CHECK (grant_kind <> 'counterparty_evidence' OR evidence_ref IS NOT NULL)
) STRICT;
DROP TRIGGER IF EXISTS trg_issuer_disclosure_permission_no_update;
CREATE TRIGGER trg_issuer_disclosure_permission_no_update BEFORE UPDATE ON issuer_disclosure_permission
BEGIN SELECT RAISE(ABORT, 'ISSUER_DISCLOSURE_PERMISSION_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_issuer_disclosure_permission_no_delete;
CREATE TRIGGER trg_issuer_disclosure_permission_no_delete BEFORE DELETE ON issuer_disclosure_permission
BEGIN SELECT RAISE(ABORT, 'ISSUER_DISCLOSURE_PERMISSION_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_issuer_disclosure_permission_fork;
CREATE TRIGGER trg_issuer_disclosure_permission_fork BEFORE INSERT ON issuer_disclosure_permission
WHEN NOT EXISTS (SELECT 1 FROM issuer_disclosure_permission WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM issuer_disclosure_permission ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'ISSUER_DISCLOSURE_PERMISSION_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_idp_spv_company ON issuer_disclosure_permission (spv_id, company_id, seq);
CREATE INDEX IF NOT EXISTS idx_idp_spv_lineage ON issuer_disclosure_permission (spv_id, manual_lineage_id, seq);
-- the current state is the latest row per (spv_id, company_id | manual_lineage_id); revocation is a new row with status 'revoked'
-- LP payload field allow-list when shown (W3-06): names_only → companyName, source, asOf; names_and_marks adds instrumentSummary, quantity, costMinor, currency, acquiredAt, markMinor, markAsOf
