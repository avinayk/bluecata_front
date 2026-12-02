-- 0240_wishlist_feedback.sql — Wish List W1 (private product feedback).
--
-- DIALECT: SQLite only (same posture as 0236). server/lib/wishlistSchema.ts
-- refuses any other driver. The shared durable limiter used by submissions is
-- SQLite-only as well (server/lib/rateLimitStore.ts).
--
-- ADDITIVE ONLY. Every statement is IF NOT EXISTS / ON CONFLICT DO NOTHING, so
-- the schema bootstrap may re-execute this file at boot without overwriting a
-- later legitimate change (activation, retired topic). No historical rows, no
-- fake authors, no reviewer records are seeded.
--
-- FOREIGN KEYS (no cascades anywhere):
--   * (profile_code, topic_code) -> wishlist_topic  ON DELETE RESTRICT
--   * company_id                 -> companies(id)   ON DELETE RESTRICT
--     (companies are soft-deleted in this codebase; no product path hard-deletes)
--   * author_user_id and partner_id carry NO FK on purpose: canonical session
--     identities are not guaranteed a single identity table row (legacy
--     `users`-only / credential-store identities exist), and partner ids are the
--     partner_team_members.partner_id contact key. Both are verified by the
--     service against live membership at write time instead.
--
-- PRIVACY: wish_text is the only free text. It may change exactly once, to NULL,
-- through the existing account-erasure transaction (redaction_reason 'erasure')
-- or the operator runbook ('sensitive_content'); the request digest is zeroed
-- at the same time so the text cannot be guessed from it and the key cannot be
-- replayed. No wish text is ever written to audit_log.

CREATE TABLE IF NOT EXISTS wishlist_topic (
  profile_code     TEXT    NOT NULL CHECK (profile_code IN ('capavate','partner')),
  topic_code       TEXT    NOT NULL CHECK (length(topic_code) BETWEEN 1 AND 64 AND topic_code NOT GLOB '*[^a-z_]*'),
  group_code       TEXT    NOT NULL CHECK (group_code IN ('primary','extended')),
  label            TEXT    NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
  sort_order       INTEGER NOT NULL CHECK (sort_order >= 1),
  active           INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  taxonomy_version INTEGER NOT NULL CHECK (taxonomy_version >= 1),
  created_at       TEXT    NOT NULL,
  PRIMARY KEY (profile_code, topic_code),
  UNIQUE (profile_code, group_code, sort_order)
);

INSERT INTO wishlist_topic (profile_code, topic_code, group_code, label, sort_order, active, taxonomy_version, created_at) VALUES
  ('capavate','raise_capital','primary','Raise capital',1,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','manage_ownership','primary','Manage ownership',2,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','connect_with_investors','primary','Connect with investors',3,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','track_investments','primary','Track investments',4,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','share_documents','primary','Share documents',5,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','save_time','primary','Save time',6,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','discover_opportunities','extended','Discover opportunities',1,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','manage_spvs','extended','Manage SPVs',2,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','send_updates','extended','Send updates',3,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','manage_compliance','extended','Manage compliance',4,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','reports_exports','extended','Reports & exports',5,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','payments_billing','extended','Payments & billing',6,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','integrations','extended','Integrations',7,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','mobile_experience','extended','Mobile experience',8,1,1,'2026-09-28T00:00:00.000Z'),
  ('capavate','something_else','extended','Something else',9,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','manage_companies','primary','Manage companies',1,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','manage_investor_relationships','primary','Manage investor relationships',2,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','screen_deals','primary','Screen deals',3,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','syndicate_across_networks','primary','Syndicate across networks',4,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','manage_spvs_funds','primary','Manage SPVs & funds',5,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','save_team_time','primary','Save team time',6,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','onboard_clients','extended','Onboard clients',1,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','share_documents','extended','Share documents',2,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','manage_lps','extended','Manage LPs',3,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','compliance_approvals','extended','Compliance & approvals',4,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','reports_exports','extended','Reports & exports',5,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','fees_billing','extended','Fees & billing',6,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','team_permissions','extended','Team permissions',7,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','integrations','extended','Integrations',8,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','mobile_experience','extended','Mobile experience',9,1,1,'2026-09-28T00:00:00.000Z'),
  ('partner','something_else','extended','Something else',10,1,1,'2026-09-28T00:00:00.000Z')
ON CONFLICT (profile_code, topic_code) DO NOTHING;

CREATE TRIGGER IF NOT EXISTS trg_wishlist_topic_no_delete
BEFORE DELETE ON wishlist_topic
BEGIN
  SELECT RAISE(ABORT, 'WISHLIST_TOPIC_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_wishlist_topic_identity_immutable
BEFORE UPDATE OF profile_code, topic_code, group_code, label, sort_order, taxonomy_version, created_at
ON wishlist_topic
BEGIN
  SELECT RAISE(ABORT, 'WISHLIST_TOPIC_IDENTITY_IMMUTABLE');
END;

CREATE TABLE IF NOT EXISTS wishlist_settings (
  id                  INTEGER PRIMARY KEY CHECK (id = 1),
  submissions_enabled INTEGER NOT NULL CHECK (submissions_enabled IN (0,1)),
  version             INTEGER NOT NULL CHECK (version >= 1),
  rate_limit          INTEGER NOT NULL CHECK (rate_limit BETWEEN 1 AND 1000),
  rate_window_ms      INTEGER NOT NULL CHECK (rate_window_ms BETWEEN 60000 AND 3600000),
  updated_at          TEXT    NOT NULL,
  updated_by          TEXT    NOT NULL
);

INSERT INTO wishlist_settings (id, submissions_enabled, version, rate_limit, rate_window_ms, updated_at, updated_by)
-- Owner requested ON at delivery; existing saved Admin decisions are preserved.
VALUES (1, 1, 1, 10, 3600000, '2026-09-28T00:00:00.000Z', 'system:migration_0240')
ON CONFLICT (id) DO NOTHING;

CREATE TRIGGER IF NOT EXISTS trg_wishlist_settings_no_delete
BEFORE DELETE ON wishlist_settings
BEGIN
  SELECT RAISE(ABORT, 'WISHLIST_SETTINGS_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_wishlist_settings_version_step
BEFORE UPDATE ON wishlist_settings
WHEN NEW.version IS NOT OLD.version + 1 OR NEW.id IS NOT OLD.id
BEGIN
  SELECT RAISE(ABORT, 'WISHLIST_SETTINGS_VERSION_STEP');
END;

CREATE TABLE IF NOT EXISTS wishlist_submission (
  id                        TEXT    PRIMARY KEY NOT NULL CHECK (id GLOB 'wsh_*'),
  author_user_id            TEXT    NOT NULL CHECK (length(author_user_id) BETWEEN 1 AND 128),
  operation_key             TEXT    NOT NULL CHECK (length(operation_key) BETWEEN 16 AND 128 AND operation_key NOT GLOB '*[^A-Za-z0-9_-]*'),
  request_digest            TEXT    NOT NULL CHECK (length(request_digest) = 64 AND request_digest NOT GLOB '*[^0-9a-f]*'),
  surface_code              TEXT    NOT NULL CHECK (surface_code IN ('founder','investor','partner','collective','admin','account')),
  active_role_code          TEXT    NOT NULL CHECK (length(active_role_code) BETWEEN 1 AND 64),
  profile_code              TEXT    NOT NULL CHECK (profile_code IN ('capavate','partner')),
  scope_type                TEXT    NOT NULL CHECK (scope_type IN ('company','partner','user','platform')),
  company_id                TEXT    REFERENCES companies(id) ON DELETE RESTRICT,
  partner_id                TEXT,
  wish_text                 TEXT,
  wish_length               INTEGER NOT NULL CHECK (wish_length BETWEEN 1 AND 1000),
  topic_code                TEXT,
  topic_label_at_submission TEXT,
  taxonomy_version          INTEGER,
  importance_code           TEXT    CHECK (importance_code IS NULL OR importance_code IN ('nice_to_have','important','essential')),
  source_route_key          TEXT    CHECK (source_route_key IS NULL OR (length(source_route_key) <= 64 AND source_route_key NOT GLOB '*[^a-z.]*')),
  app_version               TEXT    CHECK (app_version IS NULL OR length(app_version) <= 64),
  submission_kind           TEXT    NOT NULL CHECK (submission_kind IN ('user','internal','test')),
  review_state              TEXT    NOT NULL DEFAULT 'new' CHECK (review_state IN ('new','reviewed')),
  reviewed_at               TEXT,
  reviewed_by               TEXT,
  row_version               INTEGER NOT NULL DEFAULT 1 CHECK (row_version >= 1),
  redacted_at               TEXT,
  redaction_reason          TEXT    CHECK (redaction_reason IS NULL OR redaction_reason IN ('erasure','sensitive_content')),
  created_at                TEXT    NOT NULL,
  updated_at                TEXT    NOT NULL,
  UNIQUE (author_user_id, operation_key),
  FOREIGN KEY (profile_code, topic_code) REFERENCES wishlist_topic(profile_code, topic_code) ON DELETE RESTRICT,
  CHECK ((scope_type = 'company'  AND company_id IS NOT NULL AND partner_id IS NULL) OR
         (scope_type = 'partner'  AND partner_id IS NOT NULL AND company_id IS NULL) OR
         (scope_type IN ('user','platform') AND company_id IS NULL AND partner_id IS NULL)),
  CHECK ((profile_code = 'partner') = (scope_type = 'partner')),
  CHECK ((topic_code IS NULL) = (topic_label_at_submission IS NULL)),
  CHECK ((topic_code IS NULL) = (taxonomy_version IS NULL)),
  CHECK ((wish_text IS NULL) = (redacted_at IS NOT NULL)),
  CHECK ((redacted_at IS NULL) = (redaction_reason IS NULL)),
  CHECK ((review_state = 'reviewed') = (reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL)),
  CHECK (wish_text IS NULL OR length(wish_text) >= 1)
);

CREATE INDEX IF NOT EXISTS idx_wishlist_submission_created
  ON wishlist_submission (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_wishlist_submission_filters
  ON wishlist_submission (profile_code, surface_code, review_state, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wishlist_submission_author
  ON wishlist_submission (author_user_id, created_at);

CREATE TRIGGER IF NOT EXISTS trg_wishlist_submission_no_delete
BEFORE DELETE ON wishlist_submission
BEGIN
  SELECT RAISE(ABORT, 'WISHLIST_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_wishlist_submission_snapshot_immutable
BEFORE UPDATE OF id, author_user_id, operation_key, surface_code, active_role_code, profile_code,
  scope_type, company_id, partner_id, wish_length, topic_code, topic_label_at_submission,
  taxonomy_version, importance_code, source_route_key, app_version, submission_kind, created_at
ON wishlist_submission
BEGIN
  SELECT RAISE(ABORT, 'WISHLIST_SNAPSHOT_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_wishlist_submission_text_one_way
BEFORE UPDATE OF wish_text, request_digest, redacted_at, redaction_reason
ON wishlist_submission
WHEN NOT (
  OLD.redacted_at IS NULL
  AND NEW.redacted_at IS NOT NULL
  AND NEW.wish_text IS NULL
  AND NEW.request_digest = '0000000000000000000000000000000000000000000000000000000000000000'
  AND NEW.redaction_reason IN ('erasure','sensitive_content')
)
BEGIN
  SELECT RAISE(ABORT, 'WISHLIST_TEXT_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_wishlist_submission_row_version_step
BEFORE UPDATE ON wishlist_submission
WHEN NEW.row_version IS NOT OLD.row_version + 1
BEGIN
  SELECT RAISE(ABORT, 'WISHLIST_ROW_VERSION_STEP');
END;
