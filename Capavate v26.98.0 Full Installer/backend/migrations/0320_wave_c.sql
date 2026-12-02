-- 0320_wave_c.sql
-- Release v26.93.0, Wave C (partners' people as Collective members, membership fixes,
-- decision notices, webhook test event). Source: WC_INTERFACES.md v1.1 section 5 and
-- WC_PREFLIGHT.md v1.2 (A-WC-2, A-WC-8, A-WC-9, A-WC-13, A-WC-16, A-WC-18, A-WC-19, A-WC-23, R-C-1).
--   0. wave_c_cutover: install record (key, value, recorded_at); no tenant column, exemption registered.
--   1. partner_collective_seat: one held seat per partner and one per user (partial unique indexes).
--   2. partner_test_designation: partners whose people are never seated.
--   3. partner_integration_webhook_probe: the webhook test event ledger, scoped by
--      (integration_id, endpoint_id) as the 0307 delivery tables are; no tenant column.
--   4. collective_apps: partner_seat_id and withdrawn_reason.
--   5. collective_member_categories: requires_entity (fund = 1, once) and the G1 label update.
--   6. collective_renewal_worker_config: lapse_grace_days and list_visibility_window_sec (IR-L15).
--   7. investor_email_queue: rebuilt as 0279 does, with the eighth kind collective.application_notice.
--   8. partner_test_designation seed by trimmed lower-case name (GTA, HHHH, Xyz, ABC) and by archived
--      status, with the per-name match counts written to wave_c_cutover.
--   9. collective_billing_attempt and its upgrade marker table (IR-L10), in their current shape. The
--      upgrade steps in server/collectiveBillingStore.ts find every column present, touch no row on a
--      new table and record their markers on first use. The statement texts of 6 (second column) and 9
--      are the constants of server/lib/collectiveWaveCDdl.ts, so every install path stores one schema.
-- Writes no seat, no membership and no BluePrint row. Every step is replay-safe: tables and indexes
-- use IF NOT EXISTS, column adds are absorbed by the runner's duplicate-column rule, the queue rebuild
-- converges on the same shape, and each data step runs only while its wave_c_cutover marker is absent.
-- Mirrored byte-identical in server/db/migrations/0320_wave_c.sql.

-- 0. Install record.
CREATE TABLE IF NOT EXISTS wave_c_cutover (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  recorded_at TEXT NOT NULL
) STRICT;

-- 1. Partner Collective seat.
CREATE TABLE IF NOT EXISTS partner_collective_seat (
  id TEXT PRIMARY KEY NOT NULL
    CHECK (length(id) = 28 AND substr(id, 1, 4) = 'pcs_' AND substr(id, 5) NOT GLOB '*[^0-9a-f]*'),
  tenant_id TEXT NOT NULL,
  partner_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('held','released')),
  nominated_at TEXT NOT NULL,
  nominated_by TEXT NOT NULL,
  released_at TEXT,
  released_by TEXT,
  released_reason TEXT
    CHECK (released_reason IS NULL OR released_reason IN ('team_removed','partner_inactive','partner_released','admin_released','tenant_deleted')),
  renewal_allowed_at TEXT,
  renewal_allowed_by TEXT,
  renewal_allowed_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((status = 'held' AND released_at IS NULL AND released_by IS NULL AND released_reason IS NULL)
      OR (status = 'released' AND released_at IS NOT NULL AND released_by IS NOT NULL AND released_reason IS NOT NULL)),
  CHECK ((renewal_allowed_at IS NULL AND renewal_allowed_by IS NULL AND renewal_allowed_reason IS NULL)
      OR (status = 'released' AND renewal_allowed_at IS NOT NULL AND renewal_allowed_by IS NOT NULL AND renewal_allowed_reason IS NOT NULL))
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS ux_pcs_held_partner
  ON partner_collective_seat(partner_id) WHERE status = 'held';

CREATE UNIQUE INDEX IF NOT EXISTS ux_pcs_held_user
  ON partner_collective_seat(user_id) WHERE status = 'held';

CREATE INDEX IF NOT EXISTS idx_pcs_user_released
  ON partner_collective_seat(user_id, released_at);

CREATE INDEX IF NOT EXISTS idx_pcs_tenant_partner
  ON partner_collective_seat(tenant_id, partner_id);

-- 2. Test partners.
CREATE TABLE IF NOT EXISTS partner_test_designation (
  partner_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  recorded_at TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS idx_ptd_tenant
  ON partner_test_designation(tenant_id);

-- 3. Webhook test event ledger (never an address, body, header or key).
CREATE TABLE IF NOT EXISTS partner_integration_webhook_probe (
  probe_id TEXT PRIMARY KEY NOT NULL
    CHECK (length(probe_id) = 28 AND substr(probe_id, 1, 4) = 'pwp_' AND substr(probe_id, 5) NOT GLOB '*[^0-9a-f]*'),
  integration_id TEXT NOT NULL,
  endpoint_id TEXT NOT NULL,
  candidate_signing_version INTEGER NOT NULL CHECK (candidate_signing_version > 0),
  purpose TEXT NOT NULL CHECK (purpose IN ('activation','manual')),
  actor TEXT NOT NULL,
  requested_at TEXT NOT NULL CHECK (requested_at GLOB '????-??-??T??:??:??.???Z'),
  lease_until TEXT NOT NULL CHECK (lease_until GLOB '????-??-??T??:??:??.???Z'),
  finished_at TEXT CHECK (finished_at IS NULL OR finished_at GLOB '????-??-??T??:??:??.???Z'),
  outcome TEXT NOT NULL CHECK (outcome IN ('in_progress','delivered','failed')),
  address_class TEXT,
  http_status INTEGER CHECK (http_status IS NULL OR (http_status >= 100 AND http_status <= 599)),
  error_code TEXT,
  expected_status TEXT NOT NULL CHECK (expected_status IN ('pending','active','disabled')),
  expected_updated_at TEXT NOT NULL,
  expected_url TEXT NOT NULL,
  FOREIGN KEY (endpoint_id, integration_id) REFERENCES partner_integration_webhook(id, integration_id),
  CHECK ((outcome = 'in_progress' AND finished_at IS NULL) OR (outcome <> 'in_progress' AND finished_at IS NOT NULL))
) STRICT;

CREATE INDEX IF NOT EXISTS idx_piwp_scope_requested
  ON partner_integration_webhook_probe(integration_id, endpoint_id, requested_at);

-- 4. Collective applications: the seat link and the withdrawal reason.
ALTER TABLE collective_apps ADD COLUMN partner_seat_id TEXT;

ALTER TABLE collective_apps ADD COLUMN withdrawn_reason TEXT;

-- 5. Member categories: the entity step flag (fund = 1, once) and the G1 label.
ALTER TABLE collective_member_categories
  ADD COLUMN requires_entity INTEGER NOT NULL DEFAULT 0 CHECK (requires_entity IN (0,1));

UPDATE collective_member_categories
   SET requires_entity = 1
 WHERE slug = 'fund'
   AND NOT EXISTS (SELECT 1 FROM wave_c_cutover WHERE key = 'requires_entity.fund');

INSERT OR IGNORE INTO wave_c_cutover (key, value, recorded_at)
VALUES ('requires_entity.fund', '1', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

UPDATE collective_member_categories SET label = 'Fund / SPV / Family office' WHERE slug = 'fund' AND label = 'Fund / investment bank';

-- 6. Renewal lapse grace.
ALTER TABLE collective_renewal_worker_config
  ADD COLUMN lapse_grace_days INTEGER NOT NULL DEFAULT 30 CHECK (lapse_grace_days BETWEEN 0 AND 365);

-- Seconds the provider's intent list is given to show an accepted create (Group A fold round 7, IR-L15).
ALTER TABLE collective_renewal_worker_config
  ADD COLUMN list_visibility_window_sec INTEGER NOT NULL DEFAULT 600 CHECK (list_visibility_window_sec BETWEEN 60 AND 86400);

-- 7. investor_email_queue: widen event_kind to eight kinds (the 0279 recipe and row-count guard).
DROP TABLE IF EXISTS investor_email_queue_w320_new;

CREATE TABLE investor_email_queue_w320_new (
  id                 TEXT PRIMARY KEY NOT NULL,
  event_kind         TEXT NOT NULL CHECK (event_kind IN ('report.sent','dm.message','round.notice','notification.digest','dataroom.document','managed.pack_ready','managed.closing_complete','collective.application_notice')),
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

INSERT INTO investor_email_queue_w320_new
  (id, event_kind, object_id, channel_id, message_id, report_id, recipient_user_id, sender_user_id,
   payload_json, created_at, available_at, claimed_at, claimed_by, lease_until, lease_token,
   transport_started_at, state, attempts, last_error, outbox_id, finished_at, held_until, notification_id, covers_json)
SELECT
   id, event_kind, object_id, channel_id, message_id, report_id, recipient_user_id, sender_user_id,
   payload_json, created_at, available_at, claimed_at, claimed_by, lease_until, lease_token,
   transport_started_at, state, attempts, last_error, outbox_id, finished_at, held_until, notification_id, covers_json
FROM investor_email_queue;

-- Row-count guard: a short copy violates the CHECK, which aborts this file's transaction.
CREATE TEMP TABLE _w320_guard (ok INTEGER NOT NULL CHECK (ok = 1));
INSERT INTO _w320_guard (ok)
  SELECT (SELECT COUNT(*) FROM investor_email_queue_w320_new) = (SELECT COUNT(*) FROM investor_email_queue);
DROP TABLE _w320_guard;

DROP TABLE investor_email_queue;

PRAGMA legacy_alter_table = ON;
ALTER TABLE investor_email_queue_w320_new RENAME TO investor_email_queue;
PRAGMA legacy_alter_table = OFF;

CREATE INDEX IF NOT EXISTS idx_ieq_state_avail ON investor_email_queue(state, available_at);
CREATE INDEX IF NOT EXISTS idx_ieq_recipient_finished ON investor_email_queue(recipient_user_id, finished_at);
CREATE INDEX IF NOT EXISTS idx_ieq_report ON investor_email_queue(report_id);
CREATE INDEX IF NOT EXISTS idx_ieq_notification ON investor_email_queue(notification_id);
CREATE INDEX IF NOT EXISTS idx_ieq_held ON investor_email_queue(held_until);

-- 8. Test-designation seed.
-- Guard for a missing contacts table: the table is normally created by the inline baseline in
-- server/db/connection.ts before any numbered migration runs. SQL cannot skip a statement that names
-- a missing table, so when it is absent its presence is recorded as 'absent' and the table is created
-- here exactly as 0000 declares it, followed by the two column adds of 0010 (tenant_id, deleted_at).
-- Declaring the 0000 shape keeps the migration shape-collision guard satisfied (an identical second
-- declaration hides nothing), and the column adds are absorbed as duplicates on every real database.
-- The baseline's own CREATE is IF NOT EXISTS, so it then no-ops and its additive column list still
-- applies. The seed then matches nothing and records zero counts.
INSERT OR IGNORE INTO wave_c_cutover (key, value, recorded_at)
SELECT 'test_designation.contacts_table',
       CASE WHEN EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'contacts') THEN 'present' ELSE 'absent' END,
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now');

CREATE TABLE IF NOT EXISTS `contacts` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`legal_name` text NOT NULL,
	`display_name` text,
	`email` text,
	`phone` text,
	`region` text,
	`status` text DEFAULT 'active' NOT NULL,
	`verification` text DEFAULT 'unverified' NOT NULL,
	`metadata_json` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text NOT NULL,
	`updated_by` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`prev_revision_hash` text NOT NULL,
	`revision_hash` text NOT NULL
);

ALTER TABLE contacts ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'tenant_platform';

ALTER TABLE contacts ADD COLUMN deleted_at TEXT;

-- Per-name match counts (consortium partners whose legal or display name, trimmed and lower-cased,
-- equals the name). Zero or several matches are recorded as they are, never hidden.
INSERT OR IGNORE INTO wave_c_cutover (key, value, recorded_at)
SELECT 'test_designation.match_count.' || n.name, CAST(COUNT(c.id) AS TEXT), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  FROM (SELECT 'gta' AS name UNION ALL SELECT 'hhhh' UNION ALL SELECT 'xyz' UNION ALL SELECT 'abc') n
  LEFT JOIN contacts c
    ON c.kind = 'consortium_partner'
   AND (lower(trim(c.legal_name)) = n.name OR lower(trim(COALESCE(c.display_name, ''))) = n.name)
 GROUP BY n.name;

INSERT OR IGNORE INTO wave_c_cutover (key, value, recorded_at)
SELECT 'test_designation.match_count.archived', CAST(COUNT(*) AS TEXT), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  FROM contacts
 WHERE kind = 'consortium_partner' AND status = 'archived';

INSERT OR IGNORE INTO partner_test_designation (partner_id, tenant_id, reason, recorded_by, recorded_at)
SELECT c.id, c.tenant_id,
       'seed:name:' || CASE WHEN lower(trim(c.legal_name)) IN ('gta','hhhh','xyz','abc') THEN lower(trim(c.legal_name)) ELSE lower(trim(c.display_name)) END,
       'installer:v26.93.0', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  FROM contacts c
 WHERE c.kind = 'consortium_partner'
   AND (lower(trim(c.legal_name)) IN ('gta','hhhh','xyz','abc') OR lower(trim(COALESCE(c.display_name, ''))) IN ('gta','hhhh','xyz','abc'))
   AND NOT EXISTS (SELECT 1 FROM wave_c_cutover WHERE key = 'test_designation.seeded');

INSERT OR IGNORE INTO partner_test_designation (partner_id, tenant_id, reason, recorded_by, recorded_at)
SELECT c.id, c.tenant_id, 'seed:archived', 'installer:v26.93.0', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  FROM contacts c
 WHERE c.kind = 'consortium_partner'
   AND c.status = 'archived'
   AND NOT EXISTS (SELECT 1 FROM wave_c_cutover WHERE key = 'test_designation.seeded');

INSERT OR IGNORE INTO wave_c_cutover (key, value, recorded_at)
SELECT 'test_designation.seeded', CAST(COUNT(*) AS TEXT), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  FROM partner_test_designation
 WHERE recorded_by = 'installer:v26.93.0';

-- 9. Collective billing attempt record (Group A, A-WC-18 fold rounds 1 to 11, IR-L10). Keyed by
-- (tenant_id, chapter_id, user_id); provider_unknown defaults to 1 (unknown, fail closed). The marker
-- table records the upgrade steps by name; it carries no tenant column (exemption registered).
CREATE TABLE IF NOT EXISTS collective_billing_attempt (
  tenant_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  holder TEXT NOT NULL,
  billing_id TEXT,
  intent_id TEXT,
  reserved_at TEXT NOT NULL,
  released_at TEXT,
  outcome TEXT,
  fence_token TEXT,
  state TEXT,
  mint_request TEXT,
  provider_unknown INTEGER NOT NULL DEFAULT 1,
  first_sent_at TEXT,
  duplicate_intent_ids TEXT,
  pending_sibling_intent_ids TEXT,
  paid_unbooked_intent_ids TEXT,
  PRIMARY KEY (tenant_id, chapter_id, user_id)
);

CREATE TABLE IF NOT EXISTS collective_billing_attempt_upgrade (
  step TEXT PRIMARY KEY,
  done_at TEXT NOT NULL
);
