-- 0275 · MSPV Wave 1 · W1-17 · The review queue and the record of every
-- review reminder queued (LD-W1-11, LD-W1-14, LD-W1-10).
-- Mirrored byte-identical in server/db/migrations/. Additive only; runs inside
-- server/db/migrate.ts's per-file transaction. Harness databases receive the same
-- DDL through server/lib/reviewQueue/reviewQueueSchema.ts, which reads this
-- file. The whole file is safe to re-apply: tables and indexes use IF NOT
-- EXISTS and every trigger is dropped and recreated. No seed: the reminder
-- offsets are platform_config review.reminder_offsets_days (seedMspvW1G2) and
-- the job interval is mspv.schedulers.review_queue.interval_minutes
-- (seedMspvW1G5).
-- Rollback: reinstall the previous release and keep the database; that code
-- never reads these objects.

-- One row per thing that needs a person to look at it. Writers:
-- server/lib/reviewQueue/writer.ts (verification match and inconclusive, W1-05)
-- and server/lib/reviewQueue/runner.ts (expiring and expired requirements).
-- Unique on (kind, source_table, source_id), so a second write of the same
-- source is the same item. Resolution needs a reason, a person and a time.
CREATE TABLE IF NOT EXISTS review_queue_item (
  id                TEXT PRIMARY KEY CHECK (id GLOB 'rqi_*'),
  owner_party       TEXT NOT NULL,
  assigned_user_id  TEXT,
  due_at            TEXT CHECK (due_at IS NULL OR due_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  spv_id            TEXT,
  investor_id       TEXT NOT NULL,
  investor_entity_id TEXT,
  kind              TEXT NOT NULL CHECK (kind IN ('screening_match','verification_inconclusive','requirement_expiring','requirement_expired')),
  source_table      TEXT NOT NULL,
  source_id         TEXT NOT NULL,
  status            TEXT NOT NULL CHECK (status IN ('open','resolved','dismissed')),
  resolution_reason TEXT,
  resolved_by       TEXT,
  resolved_at       TEXT,
  created_at        TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (kind, source_table, source_id)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_review_queue_item_owner ON review_queue_item (owner_party, status, due_at);
DROP TRIGGER IF EXISTS trg_review_queue_item_resolve_reason;
CREATE TRIGGER trg_review_queue_item_resolve_reason BEFORE UPDATE OF status ON review_queue_item
WHEN NEW.status IN ('resolved','dismissed') AND (NEW.resolution_reason IS NULL OR length(trim(NEW.resolution_reason)) = 0 OR NEW.resolved_by IS NULL OR NEW.resolved_at IS NULL)
BEGIN SELECT RAISE(ABORT, 'REVIEW_RESOLUTION_REASON_REQUIRED'); END;
DROP TRIGGER IF EXISTS trg_review_queue_item_no_delete;
CREATE TRIGGER trg_review_queue_item_no_delete BEFORE DELETE ON review_queue_item
BEGIN SELECT RAISE(ABORT, 'REVIEW_QUEUE_NO_DELETE'); END;

-- One row per reminder accepted by the durable notice fan-out
-- (server/lib/noticeFanout.ts); outbox_ref is the notice_fanout row id. "Sent"
-- means queued durably, never delivered. A reminder that could not be queued
-- because its guidance record is not approved is recorded once with channel
-- 'skipped_guidance_unapproved' and outbox_ref naming the guidance key; the
-- channel is part of the unique key, so the notice row still goes once the
-- record is approved inside the offset window. Append-only.
CREATE TABLE IF NOT EXISTS review_reminder_sent (
  id                TEXT PRIMARY KEY CHECK (id GLOB 'rrs_*'),
  queue_item_id     TEXT NOT NULL,
  offset_days       INTEGER NOT NULL,
  recipient_user_id TEXT NOT NULL,
  channel           TEXT NOT NULL CHECK (channel IN ('notice','email','skipped_guidance_unapproved')),
  outbox_ref        TEXT NOT NULL,
  sent_at           TEXT NOT NULL CHECK (sent_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (queue_item_id, offset_days, recipient_user_id, channel)
) STRICT;
DROP TRIGGER IF EXISTS trg_review_reminder_sent_no_update;
CREATE TRIGGER trg_review_reminder_sent_no_update BEFORE UPDATE ON review_reminder_sent
BEGIN SELECT RAISE(ABORT, 'REVIEW_REMINDER_IMMUTABLE'); END;
