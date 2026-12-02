-- 0246 · IP2771 (v26.71.0) · Investor communications core
-- Additive only. Idempotent (IF NOT EXISTS). Mirrored byte-identical in server/db/migrations/.
--
-- investor_email_queue       durable queue for the two comms email events this wave sends
--                            (report.sent, dm.message); unique per event/object/recipient;
--                            claim → send → finish ledger with per-claim lease-token fencing;
--                            rows older than 7 days expire before any hand-off;
--                            transport_started_at is the pre-transport breadcrumb that lets
--                            recovery tell "never attempted" from "attempted, outcome unknown".
-- comms_register_parity_runs admin-only census of register ↔ cap-table-channel membership.

CREATE TABLE IF NOT EXISTS investor_email_queue (
  id                 TEXT PRIMARY KEY NOT NULL,
  event_kind         TEXT NOT NULL CHECK (event_kind IN ('report.sent','dm.message')),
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
  transport_started_at TEXT,          -- durable breadcrumb written by the worker immediately BEFORE the transport call
  state              TEXT NOT NULL DEFAULT 'queued'
                     CHECK (state IN ('queued','claimed','accepted','simulated','failed','refused','no_recipient','opted_out','capped','ineligible','expired')),
  attempts           INTEGER NOT NULL DEFAULT 0,
  last_error         TEXT,
  outbox_id          TEXT,
  finished_at        TEXT,
  UNIQUE (event_kind, object_id, recipient_user_id)
);
CREATE INDEX IF NOT EXISTS idx_ieq_state_avail ON investor_email_queue(state, available_at);
CREATE INDEX IF NOT EXISTS idx_ieq_recipient_finished ON investor_email_queue(recipient_user_id, finished_at);
CREATE INDEX IF NOT EXISTS idx_ieq_report ON investor_email_queue(report_id);

CREATE TABLE IF NOT EXISTS comms_register_parity_runs (
  id                         TEXT PRIMARY KEY NOT NULL,
  ran_at                     TEXT NOT NULL,
  trigger                    TEXT NOT NULL CHECK (trigger IN ('boot','interval','admin')),
  companies_checked          INTEGER NOT NULL DEFAULT 0,
  holders_without_channel    INTEGER NOT NULL DEFAULT 0,
  stale_members              INTEGER NOT NULL DEFAULT 0,
  spv_channels_persisted     INTEGER NOT NULL DEFAULT 0,
  detail_json                TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_crpr_ran_at ON comms_register_parity_runs(ran_at);
