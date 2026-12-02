-- MSPV Wave 1 · lead integration item (pre-flight LD-W1-39, version 4.3)
-- Widen investor_email_queue.event_kind to admit the two managed-vehicle investor
-- emails: 'managed.pack_ready' (a subscription pack was issued to the investor,
-- W1-11) and 'managed.closing_complete' (a vehicle closing completed, W1-13).
-- SQLite cannot alter a CHECK in place; this is the 0247 rebuild recipe with the
-- same row-count guard. The partner-side fee-charge email does not use this
-- queue (it goes through the durable notice fan-out), so no third kind is added.

DROP TABLE IF EXISTS investor_email_queue_w279_new;

CREATE TABLE investor_email_queue_w279_new (
  id                 TEXT PRIMARY KEY NOT NULL,
  event_kind         TEXT NOT NULL CHECK (event_kind IN ('report.sent','dm.message','round.notice','notification.digest','dataroom.document','managed.pack_ready','managed.closing_complete')),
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

INSERT INTO investor_email_queue_w279_new
  (id, event_kind, object_id, channel_id, message_id, report_id, recipient_user_id, sender_user_id,
   payload_json, created_at, available_at, claimed_at, claimed_by, lease_until, lease_token,
   transport_started_at, state, attempts, last_error, outbox_id, finished_at, held_until, notification_id, covers_json)
SELECT
   id, event_kind, object_id, channel_id, message_id, report_id, recipient_user_id, sender_user_id,
   payload_json, created_at, available_at, claimed_at, claimed_by, lease_until, lease_token,
   transport_started_at, state, attempts, last_error, outbox_id, finished_at, held_until, notification_id, covers_json
FROM investor_email_queue;

-- Row-count guard: a short copy violates the CHECK, which aborts this file's transaction.
CREATE TEMP TABLE _w279_guard (ok INTEGER NOT NULL CHECK (ok = 1));
INSERT INTO _w279_guard (ok)
  SELECT (SELECT COUNT(*) FROM investor_email_queue_w279_new) = (SELECT COUNT(*) FROM investor_email_queue);
DROP TABLE _w279_guard;

DROP TABLE investor_email_queue;

PRAGMA legacy_alter_table = ON;
ALTER TABLE investor_email_queue_w279_new RENAME TO investor_email_queue;
PRAGMA legacy_alter_table = OFF;

CREATE INDEX IF NOT EXISTS idx_ieq_state_avail ON investor_email_queue(state, available_at);
CREATE INDEX IF NOT EXISTS idx_ieq_recipient_finished ON investor_email_queue(recipient_user_id, finished_at);
CREATE INDEX IF NOT EXISTS idx_ieq_report ON investor_email_queue(report_id);
CREATE INDEX IF NOT EXISTS idx_ieq_notification ON investor_email_queue(notification_id);
CREATE INDEX IF NOT EXISTS idx_ieq_held ON investor_email_queue(held_until);
