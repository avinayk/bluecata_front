-- 0241_auth_session_epoch.sql — Wave A durable session epoch.
--
-- DIALECT: SQLite only (canonical auth handle). ADDITIVE and IDEMPOTENT: every
-- statement is IF NOT EXISTS / INSERT OR IGNORE, so the readiness bootstrap in
-- server/lib/authSecurityState.ts may re-execute this exact text at boot. The
-- bootstrap never writes the migration ledger; `npm run db:migrate` does.
--
-- auth_security_state: one monotonic epoch per session subject id. A main
--   cookie (cap_uid) and a secure session (cap_sid/cap_jwt) authenticate only
--   while the epoch they were issued under equals the current row. Logout,
--   successful password reset, administrative kill paths and a transition to a
--   blocked account status increment it. Nothing ever decrements it.
-- auth_session_epoch: binds each auth_sessions row to the epoch it was issued
--   under (auth_sessions itself is not altered). Pre-existing sessions have no
--   binding and are therefore invalid after install (one re-login).
-- Backfill: existing credential/auth identities start at epoch 0. No users-only
--   rows are read here, trusted issuers provision those on first issuance.

CREATE TABLE IF NOT EXISTS auth_security_state (
  user_id    TEXT    PRIMARY KEY CHECK (length(trim(user_id)) > 0),
  epoch      INTEGER NOT NULL DEFAULT 0 CHECK (epoch >= 0),
  updated_at TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_session_epoch (
  session_id TEXT    PRIMARY KEY,
  user_id    TEXT    NOT NULL,
  epoch      INTEGER NOT NULL CHECK (epoch >= 0)
);

CREATE INDEX IF NOT EXISTS idx_auth_session_epoch_user ON auth_session_epoch(user_id);

INSERT OR IGNORE INTO auth_security_state (user_id, epoch, updated_at)
  SELECT user_id, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    FROM user_credentials
   WHERE user_id IS NOT NULL AND length(trim(user_id)) > 0;

INSERT OR IGNORE INTO auth_security_state (user_id, epoch, updated_at)
  SELECT id, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    FROM auth_users
   WHERE id IS NOT NULL AND length(trim(id)) > 0;
