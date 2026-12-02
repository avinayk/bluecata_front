-- 0258 · MSPV Wave 0 · W0-08 · Guidance records: versioned, audience- and
-- jurisdiction-scoped wording read by every guided screen.
-- Mirrored byte-identical in server/db/migrations/. Additive only; runs inside
-- server/db/migrate.ts's per-file transaction. Harness databases receive the same
-- DDL through server/lib/guidanceSchema.ts, which reads this file. The whole file
-- is safe to re-apply: tables and indexes use IF NOT EXISTS and every trigger is
-- dropped and recreated.
-- Rollback: reinstall the previous release and keep the database; that code
-- never reads these objects.

CREATE TABLE IF NOT EXISTS guidance_record (
  id                 TEXT PRIMARY KEY,
  key                TEXT NOT NULL CHECK (length(key) BETWEEN 1 AND 160 AND key NOT GLOB '*[^a-z0-9_.-]*'),
  audience           TEXT NOT NULL CHECK (audience IN ('founder','investor','partner','admin','collective','all')),
  jurisdiction_code  TEXT CHECK (jurisdiction_code IS NULL OR length(jurisdiction_code) BETWEEN 2 AND 40),
  language           TEXT NOT NULL DEFAULT 'en' CHECK (length(language) BETWEEN 2 AND 8),
  version            INTEGER NOT NULL CHECK (version > 0),
  status             TEXT NOT NULL CHECK (status IN ('draft','approved','retired')),
  kind               TEXT NOT NULL CHECK (kind IN ('help','notice','refusal','glossary','lesson','email_fragment')),
  title              TEXT,
  body               TEXT NOT NULL,
  why                TEXT,
  example            TEXT,
  rule_reference     TEXT,
  glossary_keys_json TEXT CHECK (glossary_keys_json IS NULL OR json_valid(glossary_keys_json)),
  approved_by        TEXT,
  approved_at        TEXT CHECK (approved_at IS NULL OR approved_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  approval_reason    TEXT,
  retired_by         TEXT,
  retired_at         TEXT CHECK (retired_at IS NULL OR retired_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  retire_reason      TEXT,
  counsel_comment    TEXT,
  source_ref         TEXT,
  created_at         TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by         TEXT NOT NULL,
  updated_at         TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_by         TEXT NOT NULL,
  CHECK (status <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL AND approval_reason IS NOT NULL)),
  CHECK (status <> 'retired' OR (retired_by IS NOT NULL AND retired_at IS NOT NULL AND retire_reason IS NOT NULL))
) STRICT;

-- NULL-safe uniqueness of the natural key (a NULL jurisdiction never compares equal).
CREATE UNIQUE INDEX IF NOT EXISTS uq_guidance_record_global
  ON guidance_record (key, audience, language, version) WHERE jurisdiction_code IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_guidance_record_scoped
  ON guidance_record (key, audience, jurisdiction_code, language, version) WHERE jurisdiction_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_guidance_record_key_status ON guidance_record (key, status);

-- The natural key and the creation stamp never change.
DROP TRIGGER IF EXISTS trg_guidance_record_identity;
CREATE TRIGGER trg_guidance_record_identity
BEFORE UPDATE ON guidance_record
WHEN NEW.id IS NOT OLD.id OR NEW.key IS NOT OLD.key OR NEW.audience IS NOT OLD.audience
  OR NEW.jurisdiction_code IS NOT OLD.jurisdiction_code OR NEW.language IS NOT OLD.language
  OR NEW.version IS NOT OLD.version OR NEW.kind IS NOT OLD.kind OR NEW.source_ref IS NOT OLD.source_ref
  OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
BEGIN
  SELECT RAISE(ABORT, 'GUIDANCE_RECORD_IMMUTABLE');
END;

-- Wording and approval details change only while the record is a draft.
DROP TRIGGER IF EXISTS trg_guidance_record_content;
CREATE TRIGGER trg_guidance_record_content
BEFORE UPDATE ON guidance_record
WHEN OLD.status <> 'draft' AND (
  NEW.title IS NOT OLD.title OR NEW.body IS NOT OLD.body OR NEW.why IS NOT OLD.why
  OR NEW.example IS NOT OLD.example OR NEW.rule_reference IS NOT OLD.rule_reference
  OR NEW.glossary_keys_json IS NOT OLD.glossary_keys_json OR NEW.counsel_comment IS NOT OLD.counsel_comment
  OR NEW.approved_by IS NOT OLD.approved_by OR NEW.approved_at IS NOT OLD.approved_at
  OR NEW.approval_reason IS NOT OLD.approval_reason)
BEGIN
  SELECT RAISE(ABORT, 'GUIDANCE_RECORD_IMMUTABLE');
END;

-- A retired record never changes again.
DROP TRIGGER IF EXISTS trg_guidance_record_retired;
CREATE TRIGGER trg_guidance_record_retired
BEFORE UPDATE ON guidance_record
WHEN OLD.status = 'retired'
BEGIN
  SELECT RAISE(ABORT, 'GUIDANCE_RECORD_IMMUTABLE');
END;

-- Only draft to approved, draft to retired and approved to retired.
DROP TRIGGER IF EXISTS trg_guidance_record_transition;
CREATE TRIGGER trg_guidance_record_transition
BEFORE UPDATE OF status ON guidance_record
WHEN NEW.status IS NOT OLD.status AND NOT (
  (OLD.status = 'draft' AND NEW.status IN ('approved','retired'))
  OR (OLD.status = 'approved' AND NEW.status = 'retired'))
BEGIN
  SELECT RAISE(ABORT, 'GUIDANCE_RECORD_BAD_TRANSITION');
END;

DROP TRIGGER IF EXISTS trg_guidance_record_no_delete;
CREATE TRIGGER trg_guidance_record_no_delete
BEFORE DELETE ON guidance_record
BEGIN
  SELECT RAISE(ABORT, 'GUIDANCE_RECORD_NO_DELETE');
END;

-- Append-only, hash-chained history: one full image of the record per write.
-- id = 'grh_' || printf('%012d', seq); hash = sha256(prev_hash || '|' ||
-- canonical_json(image)), written by server/lib/historyChain.ts.
CREATE TABLE IF NOT EXISTS guidance_record_history (
  id                 TEXT PRIMARY KEY CHECK (id = 'grh_' || printf('%012d', seq)),
  seq                INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  record_id          TEXT NOT NULL,
  key                TEXT NOT NULL,
  audience           TEXT NOT NULL CHECK (audience IN ('founder','investor','partner','admin','collective','all')),
  jurisdiction_code  TEXT,
  language           TEXT NOT NULL,
  version            INTEGER NOT NULL CHECK (version > 0),
  status             TEXT NOT NULL CHECK (status IN ('draft','approved','retired')),
  kind               TEXT NOT NULL CHECK (kind IN ('help','notice','refusal','glossary','lesson','email_fragment')),
  title              TEXT,
  body               TEXT NOT NULL,
  why                TEXT,
  example            TEXT,
  rule_reference     TEXT,
  glossary_keys_json TEXT,
  approved_by        TEXT,
  approved_at        TEXT,
  approval_reason    TEXT,
  retired_by         TEXT,
  retired_at         TEXT,
  retire_reason      TEXT,
  counsel_comment    TEXT,
  source_ref         TEXT,
  created_at         TEXT NOT NULL,
  created_by         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  updated_by         TEXT NOT NULL,
  changed_at         TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by         TEXT NOT NULL,
  change_reason      TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash          TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash               TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_guidance_record_history_record ON guidance_record_history (record_id, seq);

DROP TRIGGER IF EXISTS trg_guidance_record_history_no_update;
CREATE TRIGGER trg_guidance_record_history_no_update
BEFORE UPDATE ON guidance_record_history
BEGIN
  SELECT RAISE(ABORT, 'GUIDANCE_RECORD_HISTORY_IMMUTABLE');
END;

DROP TRIGGER IF EXISTS trg_guidance_record_history_no_delete;
CREATE TRIGGER trg_guidance_record_history_no_delete
BEFORE DELETE ON guidance_record_history
BEGIN
  SELECT RAISE(ABORT, 'GUIDANCE_RECORD_HISTORY_NO_DELETE');
END;

-- A new row must link to the current tip; the tip of an empty table is the
-- 64-character zero string. A row whose id already exists is left to the
-- primary key, so a repeated INSERT OR IGNORE stays a no-op.
DROP TRIGGER IF EXISTS trg_guidance_record_history_fork;
CREATE TRIGGER trg_guidance_record_history_fork
BEFORE INSERT ON guidance_record_history
WHEN NOT EXISTS (SELECT 1 FROM guidance_record_history WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE(
    (SELECT hash FROM guidance_record_history ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN
  SELECT RAISE(ABORT, 'GUIDANCE_RECORD_HISTORY_FORK');
END;

-- Operational, not chained: keys a client asked for that had no approved record.
-- jurisdiction_code '' means no jurisdiction, so the primary key stays total.
CREATE TABLE IF NOT EXISTS guidance_missing_key_log (
  key               TEXT NOT NULL,
  audience          TEXT NOT NULL,
  language          TEXT NOT NULL,
  jurisdiction_code TEXT NOT NULL DEFAULT '',
  created_at        TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  last_seen_at      TEXT NOT NULL CHECK (last_seen_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  count             INTEGER NOT NULL DEFAULT 1 CHECK (count > 0),
  PRIMARY KEY (key, audience, language, jurisdiction_code)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_guidance_missing_key_log_seen ON guidance_missing_key_log (last_seen_at);
