-- 0247 · IP2772 (v26.72.0) · Investor completeness
-- Mirrored byte-identical in server/db/migrations/. Runs inside server/db/migrate.ts's
-- per-file transaction (the runner is not edited).
--
-- PART 1 — investor_email_queue REBUILD (one bounded data operation, precedent 0213).
--   SQLite cannot widen a CHECK in place. The 0246 table admits two event kinds
--   ('report.sent','dm.message'); this wave adds 'round.notice', 'notification.digest'
--   and 'dataroom.document', plus three nullable columns:
--     held_until       quiet-hours hold (available_at mirror for the admin census)
--     notification_id  the in-app notification this email covers (single source)
--     covers_json      JSON array of covered notification ids (aggregate rows: DM bucket,
--                      data-room per-folder-per-day, digest)
--   Every 0246 row is copied 1:1 with an EXPLICIT column list (never SELECT *), then a
--   row-count guard the runner cannot ignore (a CHECK failure is not in its idempotent
--   list) aborts the whole file if the copy is short, leaving the original table intact.
--   Operational note: stop the server (worker) before `db:migrate`; never restart the
--   two-kind v26.71.0 worker against a 0247 queue (rollback = restore the pre-upgrade backup).
--
-- PART 2 — new tables (additive, IF NOT EXISTS):
--   user_notification_schedule  durable per-user time zone, quiet hours, digest, notice switches
--   position_record_requests    investor → company "complete this record" requests (+ replies)
--   position_record_replies
--   ask_response_followups      founder follow-up on categorised ask responses
--   notice_sources              per-source durable intent (recipients basis) written BEFORE fan-out
--   notice_fanout               per (source, recipient) reservation → emitted → queued ledger
--   platform_one_shot_jobs      marker rows for idempotent boot jobs (opt-in purge)

DROP TABLE IF EXISTS investor_email_queue_w247_new;

CREATE TABLE investor_email_queue_w247_new (
  id                 TEXT PRIMARY KEY NOT NULL,
  event_kind         TEXT NOT NULL CHECK (event_kind IN ('report.sent','dm.message','round.notice','notification.digest','dataroom.document')),
  object_id          TEXT NOT NULL,
  channel_id         TEXT,
  message_id         TEXT,
  report_id          TEXT,
  recipient_user_id  TEXT NOT NULL,
  sender_user_id     TEXT,
  payload_json       TEXT NOT NULL DEFAULT '{}',
  created_at         TEXT NOT NULL,
  available_at       TEXT NOT NULL,
  claimed_at         TEXT,
  claimed_by         TEXT,
  lease_until        TEXT,
  lease_token        TEXT,
  transport_started_at TEXT,
  state              TEXT NOT NULL DEFAULT 'queued'
                     CHECK (state IN ('queued','claimed','accepted','simulated','failed','refused','no_recipient','opted_out','capped','ineligible','expired')),
  attempts           INTEGER NOT NULL DEFAULT 0,
  last_error         TEXT,
  outbox_id          TEXT,
  finished_at        TEXT,
  held_until         TEXT,
  notification_id    TEXT,
  covers_json        TEXT,
  UNIQUE (event_kind, object_id, recipient_user_id)
);

INSERT INTO investor_email_queue_w247_new
  (id, event_kind, object_id, channel_id, message_id, report_id, recipient_user_id, sender_user_id,
   payload_json, created_at, available_at, claimed_at, claimed_by, lease_until, lease_token,
   transport_started_at, state, attempts, last_error, outbox_id, finished_at)
SELECT
   id, event_kind, object_id, channel_id, message_id, report_id, recipient_user_id, sender_user_id,
   payload_json, created_at, available_at, claimed_at, claimed_by, lease_until, lease_token,
   transport_started_at, state, attempts, last_error, outbox_id, finished_at
FROM investor_email_queue;

-- Row-count guard: a short copy violates the CHECK, which aborts this file's transaction.
CREATE TEMP TABLE _w247_guard (ok INTEGER NOT NULL CHECK (ok = 1));
INSERT INTO _w247_guard (ok)
  SELECT (SELECT COUNT(*) FROM investor_email_queue_w247_new) = (SELECT COUNT(*) FROM investor_email_queue);
DROP TABLE _w247_guard;

DROP TABLE investor_email_queue;

PRAGMA legacy_alter_table = ON;
ALTER TABLE investor_email_queue_w247_new RENAME TO investor_email_queue;
PRAGMA legacy_alter_table = OFF;

CREATE INDEX IF NOT EXISTS idx_ieq_state_avail ON investor_email_queue(state, available_at);
CREATE INDEX IF NOT EXISTS idx_ieq_recipient_finished ON investor_email_queue(recipient_user_id, finished_at);
CREATE INDEX IF NOT EXISTS idx_ieq_report ON investor_email_queue(report_id);
CREATE INDEX IF NOT EXISTS idx_ieq_notification ON investor_email_queue(notification_id);
CREATE INDEX IF NOT EXISTS idx_ieq_held ON investor_email_queue(held_until);

CREATE TABLE IF NOT EXISTS user_notification_schedule (
  user_id             TEXT PRIMARY KEY NOT NULL,
  timezone            TEXT NOT NULL DEFAULT 'UTC',
  quiet_enabled       INTEGER NOT NULL DEFAULT 1,
  quiet_start_hour    INTEGER NOT NULL DEFAULT 22 CHECK (quiet_start_hour BETWEEN 0 AND 23),
  quiet_end_hour      INTEGER NOT NULL DEFAULT 7  CHECK (quiet_end_hour BETWEEN 0 AND 23),
  digest_enabled      INTEGER NOT NULL DEFAULT 1,
  digest_hour         INTEGER NOT NULL DEFAULT 8  CHECK (digest_hour BETWEEN 0 AND 23),
  round_notice_email  INTEGER NOT NULL DEFAULT 1,
  dataroom_email      INTEGER NOT NULL DEFAULT 1,
  updated_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS position_record_requests (
  id                 TEXT PRIMARY KEY NOT NULL,
  investor_user_id   TEXT NOT NULL,
  company_id         TEXT NOT NULL,
  round_id           TEXT,
  flags_json         TEXT NOT NULL DEFAULT '[]',
  note               TEXT,
  created_at         TEXT NOT NULL,
  founder_seen_at    TEXT,
  answered_at        TEXT,
  resolved_at        TEXT,
  resolved_basis     TEXT CHECK (resolved_basis IS NULL OR resolved_basis IN ('projection_clear')),
  deleted_at         TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_prr_open ON position_record_requests(investor_user_id, company_id) WHERE resolved_at IS NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_prr_company ON position_record_requests(company_id, resolved_at);

CREATE TABLE IF NOT EXISTS position_record_replies (
  id                 TEXT PRIMARY KEY NOT NULL,
  request_id         TEXT NOT NULL REFERENCES position_record_requests(id),
  founder_user_id    TEXT NOT NULL,
  body               TEXT NOT NULL,
  created_at         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_prr_replies ON position_record_replies(request_id, created_at);

CREATE TABLE IF NOT EXISTS ask_response_followups (
  comment_id         TEXT PRIMARY KEY NOT NULL,
  report_id          TEXT NOT NULL,
  founder_user_id    TEXT NOT NULL,
  status             TEXT NOT NULL CHECK (status IN ('acknowledged','done')),
  note               TEXT,
  at                 TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_arf_report ON ask_response_followups(report_id);

CREATE TABLE IF NOT EXISTS notice_sources (
  source_type        TEXT NOT NULL,
  source_id          TEXT NOT NULL,
  company_id         TEXT,
  recipients_basis   TEXT NOT NULL CHECK (recipients_basis IN ('pending','resolved','audience_unavailable')),
  recipient_count    INTEGER NOT NULL DEFAULT 0,
  last_error         TEXT,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  PRIMARY KEY (source_type, source_id)
);
CREATE INDEX IF NOT EXISTS idx_ns_basis ON notice_sources(recipients_basis, created_at);

CREATE TABLE IF NOT EXISTS notice_fanout (
  id                 TEXT PRIMARY KEY NOT NULL,
  source_type        TEXT NOT NULL,
  source_id          TEXT NOT NULL,
  recipient_user_id  TEXT NOT NULL,
  notification_id    TEXT,
  email_queue_id     TEXT,
  state              TEXT NOT NULL DEFAULT 'reserved' CHECK (state IN ('reserved','emitted','queued','emit_failed')),
  attempts           INTEGER NOT NULL DEFAULT 0,
  last_error         TEXT,
  payload_json       TEXT NOT NULL DEFAULT '{}',
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  UNIQUE (source_type, source_id, recipient_user_id)
);
CREATE INDEX IF NOT EXISTS idx_nf_state ON notice_fanout(state, created_at);

CREATE TABLE IF NOT EXISTS platform_one_shot_jobs (
  job_key            TEXT PRIMARY KEY NOT NULL,
  ran_at             TEXT NOT NULL,
  result_json        TEXT NOT NULL DEFAULT '{}'
);
