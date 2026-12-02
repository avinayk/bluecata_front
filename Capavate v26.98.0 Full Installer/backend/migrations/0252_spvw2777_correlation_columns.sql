-- 0252 · SPVW2777 (v26.76.0) · correlation columns for the durable, fenced wizard
-- create (preflight §5.3) and allow-listed template answers (owner Q15).
-- Mirrored byte-identical in server/db/migrations/. Additive only.
-- SQLite has no ADD COLUMN IF NOT EXISTS; the runner treats "duplicate column name"
-- as idempotent (precedent 0160/0187/0248/0249); server/lib/spvw2777Schema.ts performs
-- the same presence-checked self-heal for test harnesses.
--
-- spv.wizard_draft_id            INSERT-only (never in the ON CONFLICT list), never read
--                                 back onto the SpvDTO, therefore OUTSIDE the revision
--                                 hash payload: no prev_hash/curr_hash moves.
-- spv_launch_signoffs.operation_key  per-attempt key written by recordSignoff only when
--                                 the internal wizard caller supplies one.
-- spv_template.values_json       wizard answers filtered by the server allow-list.

ALTER TABLE spv ADD COLUMN wizard_draft_id TEXT;
ALTER TABLE spv_launch_signoffs ADD COLUMN operation_key TEXT;
ALTER TABLE spv_template ADD COLUMN values_json TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_spv_wizard_draft_id ON spv(wizard_draft_id) WHERE wizard_draft_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_sls_operation_key ON spv_launch_signoffs(operation_key) WHERE operation_key IS NOT NULL;
