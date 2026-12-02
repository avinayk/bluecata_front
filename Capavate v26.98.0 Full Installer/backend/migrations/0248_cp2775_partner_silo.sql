-- 0248 · CP2775 (v26.74.0) · Consortium Partner silo corrections
-- Mirrored byte-identical in server/db/migrations/. Additive only; runs inside
-- server/db/migrate.ts's per-file transaction (the runner is not edited).
-- Rollback: reinstall v26.73.0 — the new column and table are ignored by that code.
--
-- 1. C-06 — `spv_document.lp_visibility`: a MUTABLE release flag, default-deny
--    (`gp_only`). It is deliberately OUTSIDE the spv_document hash payload
--    (prev_hash/curr_hash cover the immutable document facts); every release or
--    revoke writes an admin audit event instead.
-- 2. B2-7 — `spv_collective_listing_requests`: a partner's request to list a
--    vehicle in a Collective chapter, decided by a chapter admin. `partner_deal_promotions`
--    is not touched.
--
-- SQLite has no ADD COLUMN IF NOT EXISTS; the runner treats "duplicate column name"
-- as idempotent (same precedent as 0160/0187), and server/lib/cp2775Schema.ts
-- performs the same presence-checked self-heal for test harnesses.

ALTER TABLE spv_document ADD COLUMN lp_visibility TEXT NOT NULL DEFAULT 'gp_only';

CREATE TABLE IF NOT EXISTS spv_collective_listing_requests (
  id              TEXT PRIMARY KEY NOT NULL,
  spv_id          TEXT NOT NULL,
  requested_scope TEXT NOT NULL CHECK (requested_scope IN ('collective_only','network')),
  requested_by    TEXT NOT NULL,
  requested_at    TEXT NOT NULL,
  state           TEXT NOT NULL DEFAULT 'requested' CHECK (state IN ('requested','approved','rejected','withdrawn')),
  decided_by      TEXT,
  decided_at      TEXT,
  reason          TEXT
);
CREATE INDEX IF NOT EXISTS idx_sclr_spv   ON spv_collective_listing_requests (spv_id);
CREATE INDEX IF NOT EXISTS idx_sclr_state ON spv_collective_listing_requests (state);
-- W4 review (Opus F11): "one pending request per vehicle" is a DATABASE rule, not
-- only an application check.
CREATE UNIQUE INDEX IF NOT EXISTS uq_sclr_one_pending ON spv_collective_listing_requests (spv_id) WHERE state = 'requested';
