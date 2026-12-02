CREATE TABLE IF NOT EXISTS consent_grant (
  id            TEXT PRIMARY KEY CHECK (id = 'cgr_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  subject_user_id TEXT NOT NULL,
  subject_entity_id TEXT,
  grantee_kind    TEXT NOT NULL CHECK (grantee_kind IN ('vehicle','partner','founder_company','platform')),
  grantee_id      TEXT NOT NULL,
  purpose         TEXT NOT NULL CHECK (purpose IN ('verification_reuse','report_forwarding','look_through','marketing','syndication')),
  scope_json      TEXT CHECK (scope_json IS NULL OR json_valid(scope_json)),
  event           TEXT NOT NULL CHECK (event IN ('granted','revoked')),
  text_sha256     TEXT NOT NULL CHECK (length(text_sha256) = 64),
  event_at        TEXT NOT NULL CHECK (event_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  ip              TEXT,
  ua              TEXT,
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_consent_grant_lookup ON consent_grant (subject_user_id, grantee_kind, grantee_id, purpose, seq);
DROP TRIGGER IF EXISTS trg_consent_grant_no_update;
CREATE TRIGGER trg_consent_grant_no_update BEFORE UPDATE ON consent_grant
BEGIN SELECT RAISE(ABORT, 'CONSENT_GRANT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_consent_grant_no_delete;
CREATE TRIGGER trg_consent_grant_no_delete BEFORE DELETE ON consent_grant
BEGIN SELECT RAISE(ABORT, 'CONSENT_GRANT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_consent_grant_fork;
CREATE TRIGGER trg_consent_grant_fork BEFORE INSERT ON consent_grant
WHEN NOT EXISTS (SELECT 1 FROM consent_grant WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM consent_grant ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'CONSENT_GRANT_FORK'); END;
