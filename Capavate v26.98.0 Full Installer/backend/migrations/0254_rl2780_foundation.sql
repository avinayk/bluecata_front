-- 0254 · RL2780 (v26.79.0) · Foundation schema for priced-round conversion,
-- founder shares in the ledger, price lock, holder elections and attested commits.
-- Mirrored byte-identical in server/db/migrations/. ADDITIVE ONLY: new nullable or
-- defaulted columns on existing tables, new tables and new indexes. Nothing is
-- renamed, re-typed or dropped and no existing row is rewritten (every existing
-- ledger row reads back as kind 'funding_commit', hash_version 1, so its stored
-- hash still verifies byte-for-byte against the original v1 body).
-- IDEMPOTENT: CREATE ... IF NOT EXISTS, each ALTER TABLE ... ADD COLUMN is one
-- column per statement, and the runner (server/db/migrate.ts) tolerates
-- "duplicate column name" on a re-run against a self-healed database.
--
-- Ledger kinds: 'funding_commit' (every existing row), 'conversion',
-- 'conversion_source_closed', 'founder_formation'. Non-cash rows (all but
-- funding_commit) carry amount "0", the converted amount lives in event_json.
-- They are written ONLY through appendNonCashEvent in server/captableCommitStore.ts
-- (hash_version 2: canonical JSON body, same prev_hash -> hash chain).
-- A source commitment converts at most once, ever: 'conversion' and its companion
-- 'conversion_source_closed' each reference the source seq exactly once.

-- 1. captable_commits (the ledger)
ALTER TABLE captable_commits ADD COLUMN kind TEXT NOT NULL DEFAULT 'funding_commit';
ALTER TABLE captable_commits ADD COLUMN converted_from_seq INTEGER;
ALTER TABLE captable_commits ADD COLUMN event_json TEXT;
ALTER TABLE captable_commits ADD COLUMN attestation_json TEXT;
ALTER TABLE captable_commits ADD COLUMN hash_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE captable_commits ADD COLUMN price_per_share_exact TEXT;
ALTER TABLE captable_commits ADD COLUMN funded_at TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS ux_captable_commits_conversion_source
  ON captable_commits(company_id, kind, converted_from_seq)
  WHERE converted_from_seq IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_captable_commits_company_kind
  ON captable_commits(company_id, kind);

-- 2. rounds — price_per_share_exact is a decimal string (<= 18 fractional digits)
-- and the source of truth once set, the legacy price_per_share stays as the
-- display mirror.
ALTER TABLE rounds ADD COLUMN price_per_share_exact TEXT;
ALTER TABLE rounds ADD COLUMN price_locked_at TEXT;
ALTER TABLE rounds ADD COLUMN price_lock_id TEXT;
ALTER TABLE rounds ADD COLUMN closed_at_actual TEXT;

-- 3. round_price_locks — one active lock per round.
CREATE TABLE IF NOT EXISTS round_price_locks (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT 'LOCK-v1',
  mode TEXT NOT NULL CHECK (mode IN ('solve_price', 'price_given')),
  price_per_share_exact TEXT,
  binding_hash TEXT NOT NULL,
  manifest_json TEXT NOT NULL,
  manifest_hash TEXT NOT NULL,
  attested_name TEXT,
  attested_by_user_id TEXT,
  attested_at TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'superseded')),
  superseded_at TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_round_price_locks_one_active
  ON round_price_locks(round_id)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_round_price_locks_company_round
  ON round_price_locks(company_id, round_id);

-- 4. round_conversion_manifests
CREATE TABLE IF NOT EXISTS round_conversion_manifests (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT 'CONVERT-v1',
  lock_id TEXT,
  manifest_json TEXT NOT NULL,
  manifest_hash TEXT NOT NULL,
  drift_json TEXT,
  drift_class TEXT CHECK (drift_class IS NULL OR drift_class IN ('none', 'immaterial', 'material')),
  class_snapshot_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_round_conversion_manifests_company_round
  ON round_conversion_manifests(company_id, round_id);

-- 5. round_holder_elections — round_id is the priced round.
CREATE TABLE IF NOT EXISTS round_holder_elections (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  source_round_id TEXT,
  source_ledger_seq INTEGER NOT NULL,
  holder_user_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('mfn', 'below_threshold')),
  decision TEXT NOT NULL CHECK (decision IN ('convert', 'hold', 'adopt_terms')),
  adopted_terms_json TEXT,
  recorded_as TEXT NOT NULL CHECK (recorded_as IN ('holder', 'founder_evidence')),
  evidence_ref TEXT,
  reason TEXT,
  recorded_by_user_id TEXT,
  version TEXT NOT NULL DEFAULT 'ELECT-v1',
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_round_holder_elections_round_seq_kind
  ON round_holder_elections(round_id, source_ledger_seq, kind);
CREATE INDEX IF NOT EXISTS idx_round_holder_elections_company_round
  ON round_holder_elections(company_id, round_id);

-- 6. captable_commit_attestations — attested single/batch commits (W-B).
CREATE TABLE IF NOT EXISTS captable_commit_attestations (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  round_id TEXT,
  scope TEXT NOT NULL CHECK (scope IN ('single', 'batch')),
  binding_hash TEXT NOT NULL UNIQUE,
  payload_json TEXT NOT NULL,
  attested_name TEXT,
  attested_by_user_id TEXT,
  attested_at TEXT,
  consumed_at TEXT,
  result_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_captable_commit_attestations_company_round
  ON captable_commit_attestations(company_id, round_id);

-- 7. round_invitation_notices — expiry / e-mail idempotency (W-E, may stay unused).
CREATE TABLE IF NOT EXISTS round_invitation_notices (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL,
  invitation_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  dedup_key TEXT NOT NULL UNIQUE,
  payload_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_round_invitation_notices_round
  ON round_invitation_notices(round_id, invitation_id);
