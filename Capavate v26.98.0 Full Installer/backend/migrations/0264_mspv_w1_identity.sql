CREATE TABLE IF NOT EXISTS investor_entity (
  id                        TEXT PRIMARY KEY CHECK (id GLOB 'ent_*'),
  owner_investor_id         TEXT NOT NULL,
  legal_name                TEXT NOT NULL CHECK (length(trim(legal_name)) > 0),
  entity_kind               TEXT NOT NULL CHECK (entity_kind IN ('corporation','partnership','trust','llc','fund','other')),
  jurisdiction_of_formation TEXT,
  registration_number       TEXT,
  address_json              TEXT CHECK (address_json IS NULL OR json_valid(address_json)),
  status                    TEXT NOT NULL CHECK (status IN ('active','closed')),
  created_at                TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by                TEXT NOT NULL,
  updated_at                TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_by                TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS idx_investor_entity_owner ON investor_entity (owner_investor_id);

CREATE TABLE IF NOT EXISTS investor_entity_owner (
  id                      TEXT PRIMARY KEY CHECK (id GLOB 'eno_*'),
  entity_id               TEXT NOT NULL,
  person_name             TEXT NOT NULL CHECK (length(trim(person_name)) > 0),
  ownership_percent_bp    INTEGER NOT NULL CHECK (ownership_percent_bp BETWEEN 0 AND 10000),
  control_kind            TEXT NOT NULL CHECK (control_kind IN ('equity','voting','director','trustee','other','none')),
  date_of_birth           TEXT,
  residency               TEXT,
  verification_attempt_id TEXT,
  created_at              TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_at              TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  removed_at              TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS idx_investor_entity_owner_entity ON investor_entity_owner (entity_id);

CREATE TABLE IF NOT EXISTS investor_entity_signatory (
  id                     TEXT PRIMARY KEY CHECK (id GLOB 'ens_*'),
  entity_id              TEXT NOT NULL,
  user_id                TEXT NOT NULL,
  title                  TEXT,
  authority_evidence_ref TEXT,
  status                 TEXT NOT NULL CHECK (status IN ('active','revoked')),
  granted_by             TEXT NOT NULL,
  created_at             TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  revoked_at             TEXT,
  revoked_by             TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS idx_investor_entity_signatory_user ON investor_entity_signatory (user_id, status);

ALTER TABLE spv_subscription ADD COLUMN investor_entity_id TEXT;
ALTER TABLE spv_subscription ADD COLUMN acting_user_id TEXT;

-- Index replacement. The ORIGINAL NAME is kept for the personal partial index because the sacred
-- bootstrap (server/db/connection.ts:5270) and the display-name installer
-- (server/lib/spvSubscriptionDisplayNameSchema.ts:149) both run
-- `CREATE UNIQUE INDEX IF NOT EXISTS uq_spv_subscription_spv_investor …` on every boot; a kept name
-- makes both statements no-ops (review A, finding A01).
DROP INDEX IF EXISTS uq_spv_subscription_spv_investor;
CREATE UNIQUE INDEX IF NOT EXISTS uq_spv_subscription_spv_investor ON spv_subscription (spv_id, investor_id) WHERE investor_entity_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_spv_subscription_spv_investor_entity ON spv_subscription (spv_id, investor_id, investor_entity_id) WHERE investor_entity_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_spv_subscription_entity ON spv_subscription (investor_entity_id) WHERE investor_entity_id IS NOT NULL;
