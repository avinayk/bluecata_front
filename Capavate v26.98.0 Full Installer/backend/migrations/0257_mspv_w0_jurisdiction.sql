-- 0257 · MSPV Wave 0 · W0-07 · Jurisdictions as data: one profile per code with
-- an enabled flag and counsel reference, and versioned packs per legal form.
-- Mirrored byte-identical in server/db/migrations/. Additive only; runs inside
-- server/db/migrate.ts's per-file transaction. Harness databases receive the same
-- DDL through server/lib/jurisdictionSchema.ts, which reads this file. The whole
-- file is safe to re-apply: tables and indexes use IF NOT EXISTS, every trigger is
-- dropped and recreated, and the seed is INSERT OR IGNORE.
-- No code is enabled by this migration (LD-23): enabling is an admin action
-- with a counsel reference. The managed-tier creation check reads these tables
-- only when the server passes managedTier, which no caller does in Wave 0.
-- Rollback: reinstall the previous release and keep the database; that code
-- never reads these objects.

CREATE TABLE IF NOT EXISTS jurisdiction_profile (
  code              TEXT PRIMARY KEY CHECK (length(code) BETWEEN 2 AND 40),
  display_name      TEXT NOT NULL,
  country_iso2      TEXT NOT NULL CHECK (country_iso2 GLOB '[A-Z][A-Z]'),
  region            TEXT,
  enabled           INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  enabled_reason    TEXT,
  counsel_reference TEXT,
  counsel_signed_at TEXT CHECK (counsel_signed_at IS NULL OR counsel_signed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  adapter_key       TEXT,
  created_at        TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by        TEXT NOT NULL,
  updated_at        TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_by        TEXT NOT NULL
) STRICT;

-- A profile is disabled, never deleted.
DROP TRIGGER IF EXISTS trg_jurisdiction_profile_no_delete;
CREATE TRIGGER trg_jurisdiction_profile_no_delete
BEFORE DELETE ON jurisdiction_profile
BEGIN
  SELECT RAISE(ABORT, 'JURISDICTION_PROFILE_NO_DELETE');
END;

-- Append-only, hash-chained history: one image of the profile per write.
-- id = 'jph_' || printf('%012d', seq); hash = sha256(prev_hash || '|' ||
-- canonical_json(image)), written by server/lib/historyChain.ts.
CREATE TABLE IF NOT EXISTS jurisdiction_profile_history (
  id                TEXT PRIMARY KEY CHECK (id = 'jph_' || printf('%012d', seq)),
  seq               INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  code              TEXT NOT NULL,
  display_name      TEXT NOT NULL,
  country_iso2      TEXT NOT NULL CHECK (country_iso2 GLOB '[A-Z][A-Z]'),
  region            TEXT,
  enabled           INTEGER NOT NULL CHECK (enabled IN (0,1)),
  enabled_reason    TEXT,
  counsel_reference TEXT,
  counsel_signed_at TEXT CHECK (counsel_signed_at IS NULL OR counsel_signed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  adapter_key       TEXT,
  changed_at        TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by        TEXT NOT NULL,
  change_reason     TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash         TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash              TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_jurisdiction_profile_history_code ON jurisdiction_profile_history (code, seq);

DROP TRIGGER IF EXISTS trg_jurisdiction_profile_history_no_update;
CREATE TRIGGER trg_jurisdiction_profile_history_no_update
BEFORE UPDATE ON jurisdiction_profile_history
BEGIN
  SELECT RAISE(ABORT, 'JURISDICTION_PROFILE_HISTORY_IMMUTABLE');
END;

DROP TRIGGER IF EXISTS trg_jurisdiction_profile_history_no_delete;
CREATE TRIGGER trg_jurisdiction_profile_history_no_delete
BEFORE DELETE ON jurisdiction_profile_history
BEGIN
  SELECT RAISE(ABORT, 'JURISDICTION_PROFILE_HISTORY_NO_DELETE');
END;

-- A new row must link to the current tip; the tip of an empty table is the
-- 64-character zero string. A row whose id already exists is left to the
-- primary key, so re-applying the seed's INSERT OR IGNORE stays a no-op.
DROP TRIGGER IF EXISTS trg_jurisdiction_profile_history_fork;
CREATE TRIGGER trg_jurisdiction_profile_history_fork
BEFORE INSERT ON jurisdiction_profile_history
WHEN NOT EXISTS (SELECT 1 FROM jurisdiction_profile_history WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE(
    (SELECT hash FROM jurisdiction_profile_history ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN
  SELECT RAISE(ABORT, 'JURISDICTION_PROFILE_HISTORY_FORK');
END;

-- A pack is the set of components counsel has signed for one legal form of one
-- code. legal_form is the engine's terms.legalEntityStructure string.
-- components_json: { rule_set, attestation_types, document_templates,
-- filing_rules, tax_package, distribution_sequence, adapter_key }, each status
-- 'draft' or 'approved' as declared by the admin; completeness_json is computed
-- by the store on every write.
CREATE TABLE IF NOT EXISTS jurisdiction_pack (
  id                TEXT PRIMARY KEY,
  jurisdiction_code TEXT NOT NULL REFERENCES jurisdiction_profile(code),
  legal_form        TEXT NOT NULL CHECK (length(legal_form) BETWEEN 1 AND 80),
  version           INTEGER NOT NULL CHECK (version > 0),
  status            TEXT NOT NULL CHECK (status IN ('draft','approved','retired')),
  counsel_reference TEXT,
  counsel_signed_at TEXT CHECK (counsel_signed_at IS NULL OR counsel_signed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  components_json   TEXT NOT NULL CHECK (json_valid(components_json)),
  completeness_json TEXT NOT NULL CHECK (json_valid(completeness_json)),
  approved_by       TEXT,
  approved_at       TEXT CHECK (approved_at IS NULL OR approved_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  retired_by        TEXT,
  retired_at        TEXT CHECK (retired_at IS NULL OR retired_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  retire_reason     TEXT,
  created_at        TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  created_by        TEXT NOT NULL,
  updated_at        TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_by        TEXT NOT NULL,
  UNIQUE (jurisdiction_code, legal_form, version),
  CHECK (status <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL AND counsel_reference IS NOT NULL)),
  CHECK (status <> 'retired' OR (retired_by IS NOT NULL AND retired_at IS NOT NULL AND retire_reason IS NOT NULL))
) STRICT;
CREATE INDEX IF NOT EXISTS idx_jurisdiction_pack_code_form ON jurisdiction_pack (jurisdiction_code, legal_form, status);

-- Content is editable only while the pack is a draft.
DROP TRIGGER IF EXISTS trg_jurisdiction_pack_content;
CREATE TRIGGER trg_jurisdiction_pack_content
BEFORE UPDATE ON jurisdiction_pack
WHEN OLD.status <> 'draft' AND (
     NEW.components_json IS NOT OLD.components_json OR NEW.completeness_json IS NOT OLD.completeness_json
  OR NEW.counsel_reference IS NOT OLD.counsel_reference OR NEW.counsel_signed_at IS NOT OLD.counsel_signed_at
  OR NEW.legal_form IS NOT OLD.legal_form OR NEW.version IS NOT OLD.version
  OR NEW.jurisdiction_code IS NOT OLD.jurisdiction_code)
BEGIN
  SELECT RAISE(ABORT, 'JURISDICTION_PACK_IMMUTABLE');
END;

-- A retired pack never changes again.
DROP TRIGGER IF EXISTS trg_jurisdiction_pack_retired;
CREATE TRIGGER trg_jurisdiction_pack_retired
BEFORE UPDATE ON jurisdiction_pack
WHEN OLD.status = 'retired'
BEGIN
  SELECT RAISE(ABORT, 'JURISDICTION_PACK_IMMUTABLE');
END;

-- draft -> approved | retired, approved -> retired; nothing else.
DROP TRIGGER IF EXISTS trg_jurisdiction_pack_transition;
CREATE TRIGGER trg_jurisdiction_pack_transition
BEFORE UPDATE ON jurisdiction_pack
WHEN NEW.status IS NOT OLD.status AND NOT (
     (OLD.status = 'draft' AND NEW.status IN ('approved','retired'))
  OR (OLD.status = 'approved' AND NEW.status = 'retired'))
BEGIN
  SELECT RAISE(ABORT, 'JURISDICTION_PACK_BAD_TRANSITION');
END;

DROP TRIGGER IF EXISTS trg_jurisdiction_pack_no_delete;
CREATE TRIGGER trg_jurisdiction_pack_no_delete
BEFORE DELETE ON jurisdiction_pack
BEGIN
  SELECT RAISE(ABORT, 'JURISDICTION_PACK_NO_DELETE');
END;

-- Append-only, hash-chained history: one full image of the pack per write.
CREATE TABLE IF NOT EXISTS jurisdiction_pack_history (
  id                TEXT PRIMARY KEY CHECK (id = 'jpkh_' || printf('%012d', seq)),
  seq               INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  pack_id           TEXT NOT NULL,
  jurisdiction_code TEXT NOT NULL,
  legal_form        TEXT NOT NULL,
  version           INTEGER NOT NULL CHECK (version > 0),
  status            TEXT NOT NULL CHECK (status IN ('draft','approved','retired')),
  counsel_reference TEXT,
  counsel_signed_at TEXT,
  components_json   TEXT NOT NULL,
  completeness_json TEXT NOT NULL,
  approved_by       TEXT,
  approved_at       TEXT,
  retired_by        TEXT,
  retired_at        TEXT,
  retire_reason     TEXT,
  created_at        TEXT NOT NULL,
  created_by        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  updated_by        TEXT NOT NULL,
  changed_at        TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by        TEXT NOT NULL,
  change_reason     TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash         TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash              TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_jurisdiction_pack_history_pack ON jurisdiction_pack_history (pack_id, seq);

DROP TRIGGER IF EXISTS trg_jurisdiction_pack_history_no_update;
CREATE TRIGGER trg_jurisdiction_pack_history_no_update
BEFORE UPDATE ON jurisdiction_pack_history
BEGIN
  SELECT RAISE(ABORT, 'JURISDICTION_PACK_HISTORY_IMMUTABLE');
END;

DROP TRIGGER IF EXISTS trg_jurisdiction_pack_history_no_delete;
CREATE TRIGGER trg_jurisdiction_pack_history_no_delete
BEFORE DELETE ON jurisdiction_pack_history
BEGIN
  SELECT RAISE(ABORT, 'JURISDICTION_PACK_HISTORY_NO_DELETE');
END;

DROP TRIGGER IF EXISTS trg_jurisdiction_pack_history_fork;
CREATE TRIGGER trg_jurisdiction_pack_history_fork
BEFORE INSERT ON jurisdiction_pack_history
WHEN NOT EXISTS (SELECT 1 FROM jurisdiction_pack_history WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE(
    (SELECT hash FROM jurisdiction_pack_history ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN
  SELECT RAISE(ABORT, 'JURISDICTION_PACK_HISTORY_FORK');
END;

-- generated seed: start (scripts/jurisdiction/build_0257_seed.mjs writes this part; do not edit by hand)
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('delaware', 'United States (Delaware)', 'US', 'Delaware', 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('cayman', 'Cayman Islands', 'KY', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('bvi', 'British Virgin Islands', 'VG', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('canadian_lp', 'Canada', 'CA', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('united_kingdom', 'United Kingdom', 'GB', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('singapore', 'Singapore', 'SG', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('luxembourg', 'Luxembourg', 'LU', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('ireland', 'Ireland', 'IE', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('hong_kong', 'Hong Kong', 'HK', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('uae', 'United Arab Emirates', 'AE', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('jersey', 'Jersey', 'JE', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('guernsey', 'Guernsey', 'GG', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('netherlands', 'Netherlands', 'NL', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('mauritius', 'Mauritius', 'MU', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('australia', 'Australia', 'AU', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile (code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, created_at, created_by, updated_at, updated_by) VALUES ('other', 'Other / not specified', 'ZZ', NULL, 0, NULL, NULL, NULL, NULL, '2026-11-06T00:00:00.000Z', 'migration:0257', '2026-11-06T00:00:00.000Z', 'migration:0257');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000001', 1, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'delaware', 'United States (Delaware)', 'US', 'Delaware', 0, NULL, NULL, NULL, NULL, '0000000000000000000000000000000000000000000000000000000000000000', '829dadf76047994ec10d5d1ca152873a6a3df5b5f72b885804c94b42a5a8d5d4');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000002', 2, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'cayman', 'Cayman Islands', 'KY', NULL, 0, NULL, NULL, NULL, NULL, '829dadf76047994ec10d5d1ca152873a6a3df5b5f72b885804c94b42a5a8d5d4', '59693242df84c9d65b1b392ef65ae44352d2f347d16d9402325a8bb1df6a3dd3');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000003', 3, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'bvi', 'British Virgin Islands', 'VG', NULL, 0, NULL, NULL, NULL, NULL, '59693242df84c9d65b1b392ef65ae44352d2f347d16d9402325a8bb1df6a3dd3', '6fbd7bc33ecf3c6e9afd5ca7870389abe2e841dd94fd53eb9efb37cc8f05cb81');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000004', 4, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'canadian_lp', 'Canada', 'CA', NULL, 0, NULL, NULL, NULL, NULL, '6fbd7bc33ecf3c6e9afd5ca7870389abe2e841dd94fd53eb9efb37cc8f05cb81', '5746855e76e67f76707a831235fcdde1c8b6e6ddb38077b5b0e1b6fa2193718a');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000005', 5, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'united_kingdom', 'United Kingdom', 'GB', NULL, 0, NULL, NULL, NULL, NULL, '5746855e76e67f76707a831235fcdde1c8b6e6ddb38077b5b0e1b6fa2193718a', '1f37bae49478c0b5e9535442b8a30c8fb8cfb7fd7dd7cbb85403a3e7843ee77b');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000006', 6, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'singapore', 'Singapore', 'SG', NULL, 0, NULL, NULL, NULL, NULL, '1f37bae49478c0b5e9535442b8a30c8fb8cfb7fd7dd7cbb85403a3e7843ee77b', '517d65d8275de566fcfaf2ce18e55bbf907dade393c815b8c86a372ec7ae7432');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000007', 7, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'luxembourg', 'Luxembourg', 'LU', NULL, 0, NULL, NULL, NULL, NULL, '517d65d8275de566fcfaf2ce18e55bbf907dade393c815b8c86a372ec7ae7432', '19d68b3ead05bc3d0b74e4af878c85c7c3cd53afc3cd1c51b92ce05d425fdd8a');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000008', 8, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'ireland', 'Ireland', 'IE', NULL, 0, NULL, NULL, NULL, NULL, '19d68b3ead05bc3d0b74e4af878c85c7c3cd53afc3cd1c51b92ce05d425fdd8a', '1590f3e2dcceb3a3a03b28893991b488e1ae8b947257ccaa1a61520cad67e545');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000009', 9, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'hong_kong', 'Hong Kong', 'HK', NULL, 0, NULL, NULL, NULL, NULL, '1590f3e2dcceb3a3a03b28893991b488e1ae8b947257ccaa1a61520cad67e545', 'c5aa70f83fa7ad047883315000f36a4696e18a45913d11ad2cfe974f46257447');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000010', 10, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'uae', 'United Arab Emirates', 'AE', NULL, 0, NULL, NULL, NULL, NULL, 'c5aa70f83fa7ad047883315000f36a4696e18a45913d11ad2cfe974f46257447', '252ce161c1d78ee8917efd8ff0dd805d85fc7b9764261b900a7f28a16508a045');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000011', 11, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'jersey', 'Jersey', 'JE', NULL, 0, NULL, NULL, NULL, NULL, '252ce161c1d78ee8917efd8ff0dd805d85fc7b9764261b900a7f28a16508a045', '5a086ab1474fb09ce839803549e92afdeb644c86317dd754904e20b3d3f6fb41');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000012', 12, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'guernsey', 'Guernsey', 'GG', NULL, 0, NULL, NULL, NULL, NULL, '5a086ab1474fb09ce839803549e92afdeb644c86317dd754904e20b3d3f6fb41', '56b028cff8a54753ce52c8c183e272bfbceded7a43b441f9cec379118416f765');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000013', 13, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'netherlands', 'Netherlands', 'NL', NULL, 0, NULL, NULL, NULL, NULL, '56b028cff8a54753ce52c8c183e272bfbceded7a43b441f9cec379118416f765', '04d3aca9c573063156c8edce80ccd906a3ebcfe65c8c39805e22064b23fa8043');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000014', 14, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'mauritius', 'Mauritius', 'MU', NULL, 0, NULL, NULL, NULL, NULL, '04d3aca9c573063156c8edce80ccd906a3ebcfe65c8c39805e22064b23fa8043', 'd2d8eb620b0420f4fccc95e7abb62efda62793938c5406a4b4cc2bce2022de70');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000015', 15, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'australia', 'Australia', 'AU', NULL, 0, NULL, NULL, NULL, NULL, 'd2d8eb620b0420f4fccc95e7abb62efda62793938c5406a4b4cc2bce2022de70', 'b4199080d289fe9b0a5e6b96ffca0ec920357e1d6d156a676fad78f57b772914');
INSERT OR IGNORE INTO jurisdiction_profile_history (id, seq, changed_at, changed_by, change_reason, code, display_name, country_iso2, region, enabled, enabled_reason, counsel_reference, counsel_signed_at, adapter_key, prev_hash, hash) VALUES ('jph_000000000016', 16, '2026-11-06T00:00:00.000Z', 'migration:0257', 'seed', 'other', 'Other / not specified', 'ZZ', NULL, 0, NULL, NULL, NULL, NULL, 'b4199080d289fe9b0a5e6b96ffca0ec920357e1d6d156a676fad78f57b772914', 'e86cfe17bc94935c70e7ed277d6583aaf2764a183c22dc81eefd3e9627e70940');
-- generated seed: end
