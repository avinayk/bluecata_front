-- 0277 · MSPV Wave 1 · G1 · W1-19 · the chained founder acceptance of a managed
-- vehicle deployment. Copied from mspv/preflight/wave1/WAVE1_DDL.md (version 4.2)
-- with the CHAIN macro expanded. Mirrored byte-identical in server/db/migrations/.
-- Additive only; runs inside the runner's transaction.
CREATE TABLE IF NOT EXISTS spv_deployment_founder_acceptance (
  id            TEXT PRIMARY KEY CHECK (id = 'fda_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  deployment_id                   TEXT NOT NULL,
  spv_id                          TEXT NOT NULL,
  company_id                      TEXT NOT NULL,
  accepted_by_user_id             TEXT NOT NULL,
  typed_name                      TEXT,
  delegated_authority_artifact_id TEXT,
  acceptance_sha256               TEXT NOT NULL CHECK (length(acceptance_sha256) = 64),
  facts_json                      TEXT NOT NULL CHECK (json_valid(facts_json)),
  disclosure_version_id           TEXT NOT NULL,
  accepted_at                     TEXT NOT NULL CHECK (accepted_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64),
  CHECK ((typed_name IS NOT NULL AND delegated_authority_artifact_id IS NULL) OR (typed_name IS NULL AND delegated_authority_artifact_id IS NOT NULL))
) STRICT;
DROP TRIGGER IF EXISTS trg_spv_deployment_founder_acceptance_no_update;
CREATE TRIGGER trg_spv_deployment_founder_acceptance_no_update BEFORE UPDATE ON spv_deployment_founder_acceptance
BEGIN SELECT RAISE(ABORT, 'FOUNDER_ACCEPTANCE_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_spv_deployment_founder_acceptance_no_delete;
CREATE TRIGGER trg_spv_deployment_founder_acceptance_no_delete BEFORE DELETE ON spv_deployment_founder_acceptance
BEGIN SELECT RAISE(ABORT, 'FOUNDER_ACCEPTANCE_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_spv_deployment_founder_acceptance_fork;
CREATE TRIGGER trg_spv_deployment_founder_acceptance_fork BEFORE INSERT ON spv_deployment_founder_acceptance
WHEN NOT EXISTS (SELECT 1 FROM spv_deployment_founder_acceptance WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM spv_deployment_founder_acceptance ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'FOUNDER_ACCEPTANCE_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_founder_acceptance_deployment ON spv_deployment_founder_acceptance (deployment_id, seq);
