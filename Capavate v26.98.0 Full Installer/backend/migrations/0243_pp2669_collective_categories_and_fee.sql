-- 0243 · PP2669 (v26.69.0) · Collective — member categories, DB-authored packages,
--        application fee charged at approval (owner rulings R3 + R4)
--
-- Additive + idempotent + mirrored (server/db/migrations/0243_*.sql). Also self-healed at
-- boot by server/lib/collectiveSchemaSelfHeal.ts, which READS this file and applies any
-- CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS / guarded ADD COLUMN that is
-- missing — so a host that skipped `npm run migrate` still has the schema.
--
--  collective_member_categories           — registry (R3): 'individual' and 'fund' seeded;
--                                           admin may relabel/retire; checkout never hardcodes.
--  collective_subscription_configs.member_category
--                                         — which category a package is sold to.
--  collective_apps.member_category        — what the applicant chose (default 'individual').
--  collective_memberships.member_category — carried onto the membership at activation.
--  collective_application_fee_charge      — one row per approval-time fee charge (R4):
--                                           dedicated gateway intent, own idempotency key,
--                                           settled by webhook or verify endpoint.

CREATE TABLE IF NOT EXISTS collective_member_categories (
  slug        TEXT PRIMARY KEY NOT NULL,
  label       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live','retired')),
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  updated_by  TEXT
);
INSERT OR IGNORE INTO collective_member_categories (slug, label, description, status, sort_order, created_at, updated_at, updated_by)
  VALUES ('individual', 'Individual investor', 'An individual accredited investor joining the Collective.', 'live', 10, datetime('now'), datetime('now'), 'migration_0243');
INSERT OR IGNORE INTO collective_member_categories (slug, label, description, status, sort_order, created_at, updated_at, updated_by)
  VALUES ('fund', 'Fund / investment bank', 'A fund, family office or investment bank joining the Collective.', 'live', 20, datetime('now'), datetime('now'), 'migration_0243');

ALTER TABLE collective_subscription_configs ADD COLUMN member_category TEXT NOT NULL DEFAULT 'individual';
CREATE INDEX IF NOT EXISTS idx_csc_member_category ON collective_subscription_configs(member_category, status);

ALTER TABLE collective_apps ADD COLUMN member_category TEXT NOT NULL DEFAULT 'individual';
ALTER TABLE collective_memberships ADD COLUMN member_category TEXT;

CREATE TABLE IF NOT EXISTS collective_application_fee_charge (
  id               TEXT PRIMARY KEY NOT NULL,
  application_id   TEXT NOT NULL,
  user_id          TEXT NOT NULL,
  chapter_id       TEXT NOT NULL,
  tenant_id        TEXT NOT NULL,
  amount_minor     INTEGER NOT NULL,
  currency         TEXT NOT NULL,
  status           TEXT NOT NULL CHECK (status IN ('pending','succeeded','failed','waived')),
  intent_id        TEXT UNIQUE,
  idempotency_key  TEXT NOT NULL UNIQUE,
  hosted_url       TEXT,
  approved_by      TEXT NOT NULL,
  approved_at      TEXT NOT NULL,
  settled_at       TEXT,
  failure_reason   TEXT,
  waived_reason    TEXT,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cafc_application ON collective_application_fee_charge(application_id);
CREATE INDEX IF NOT EXISTS idx_cafc_user_status ON collective_application_fee_charge(user_id, status);
