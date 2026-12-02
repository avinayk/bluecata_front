-- 0276 · MSPV Wave 1 · G1 · W1-20 · one row per membership reminder sent, per
-- recipient and channel. Copied verbatim from mspv/preflight/wave1/WAVE1_DDL.md
-- (version 4.2). Mirrored byte-identical in server/db/migrations/. Additive only;
-- runs inside the runner's transaction.
-- Fix round (review B finding 3): the channel also takes
-- 'skipped_guidance_unapproved', with outbox_ref naming the guidance key, the
-- same visible skip row 0275 keeps for the review queue (A-W1-G1-45).
CREATE TABLE IF NOT EXISTS membership_reminder_sent (
  id                TEXT PRIMARY KEY CHECK (id GLOB 'mrs_*'),
  company_id        TEXT NOT NULL,
  threshold_days    INTEGER NOT NULL,
  period_end        TEXT NOT NULL,
  recipient_user_id TEXT NOT NULL,
  channel           TEXT NOT NULL CHECK (channel IN ('notice','email','skipped_guidance_unapproved')),
  outbox_ref        TEXT NOT NULL,
  sent_at           TEXT NOT NULL CHECK (sent_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (company_id, threshold_days, period_end, recipient_user_id, channel)
) STRICT;
DROP TRIGGER IF EXISTS trg_membership_reminder_sent_no_update;
CREATE TRIGGER trg_membership_reminder_sent_no_update BEFORE UPDATE ON membership_reminder_sent
BEGIN SELECT RAISE(ABORT, 'MEMBERSHIP_REMINDER_IMMUTABLE'); END;
