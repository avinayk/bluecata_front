-- 0250 · LD2776 (v26.75.0) · the user privacy-preference table becomes OWNED schema
-- Mirrored byte-identical in server/db/migrations/. Additive only; runs inside
-- server/db/migrate.ts's per-file transaction (the runner is not edited).
-- Rollback: restore the previous matched release (live v26.72.0; v26.73.0/v26.74.0 were never installed) with its pre-upgrade database backup — that code creates/uses the same table lazily and ignores the sentinel row.
--
-- `profilestore_user_privacy` has existed since v25.45 but was created LAZILY by
-- the (sacred) privacy resolver's lenient read path, with no migration owning
-- it. LD2776 reads it STRICTLY on every discovery/communication surface
-- (co-members, picker, Tier-1 labels, Collective directory), and a strict read
-- must be able to treat an ABSENT table as a fault (503), not as "no preference
-- written" — the lenient fallback would re-create an empty table and reveal an
-- opted-out person's legal name (independent review W2/Sol R2-01 residual).
--
-- The DDL is byte-for-byte the one the sacred `ensurePrivacyTable()` uses, so on
-- a host where the table already exists this is a no-op (`IF NOT EXISTS`), and
-- the sacred module's own CREATE stays idempotent against it.

CREATE TABLE IF NOT EXISTS profilestore_user_privacy (
    user_id TEXT PRIMARY KEY NOT NULL,
    privacy_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

-- W2 R2 (Opus N2 / decision OD-20): a migration-owned SENTINEL row. The sacred
-- resolver's lenient read re-creates a dropped table EMPTY; the LD2776 strict
-- readers require this row and answer 503 when it is missing, so a table that
-- was dropped and silently re-created can never present "nobody opted out".
-- The id is never a user id; the resolver reads by exact user_id and nothing
-- enumerates this table (the W185 seed wipe deletes by its own token).
INSERT OR IGNORE INTO profilestore_user_privacy (user_id, privacy_json, updated_at)
VALUES ('__ld2776_privacy_schema_sentinel__', '{"ld2776SchemaSentinel":true}', '2026-10-27T00:00:00.000Z');
