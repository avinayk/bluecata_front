-- MSPV Wave 3 · 0291_mspv_w3_ledger. Generated from mspv/preflight/wave3/WAVE3_DDL.md (approved) by mspv/tools/expand_ddl.py; do not hand-edit.

-- durable funds receipts (LD-W3-01): one row per wire received; written by server/lib/vehicleLedger/receipts.ts only
CREATE TABLE IF NOT EXISTS vehicle_funds_receipt (
  id            TEXT PRIMARY KEY CHECK (id = 'vfr_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id          TEXT NOT NULL,
  subject_key     TEXT NOT NULL,              -- subscriptionSubjectKey(investorId, entityId): 'inv' or 'inv:ent'
  investor_id     TEXT NOT NULL,
  investor_entity_id TEXT,
  amount_minor    INTEGER NOT NULL CHECK (amount_minor > 0),
  currency        TEXT NOT NULL CHECK (length(currency) = 3),
  value_date      TEXT NOT NULL CHECK (value_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'),   -- required (LD-W3-01)
  source_kind     TEXT NOT NULL CHECK (source_kind IN ('manual','statement_match','legacy_cutover','reversal')),
  source_ref      TEXT NOT NULL CHECK (length(trim(source_ref)) > 0),   -- manual: wire reference; statement_match: bank_statement_line id; legacy_cutover: '<vehicle_funds_cutover id>:<n>' (n = 1..k in declaration order, one row per historic wire); reversal: 'rev:' || reversed receipt id
  evidence_ref    TEXT,                       -- required for legacy_cutover
  reverses_id     TEXT,                       -- set on a reversal row; the reversed row is never updated
  kind            TEXT NOT NULL CHECK (kind IN ('receipt','reversal')),
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64),
  UNIQUE (spv_id, source_kind, source_ref),
  CHECK ((kind = 'reversal') = (reverses_id IS NOT NULL)),
  CHECK ((kind = 'reversal') = (source_kind = 'reversal')),
  CHECK (source_kind <> 'legacy_cutover' OR evidence_ref IS NOT NULL)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_funds_receipt_no_update;
CREATE TRIGGER trg_vehicle_funds_receipt_no_update BEFORE UPDATE ON vehicle_funds_receipt
BEGIN SELECT RAISE(ABORT, 'VEHICLE_FUNDS_RECEIPT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_funds_receipt_no_delete;
CREATE TRIGGER trg_vehicle_funds_receipt_no_delete BEFORE DELETE ON vehicle_funds_receipt
BEGIN SELECT RAISE(ABORT, 'VEHICLE_FUNDS_RECEIPT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_funds_receipt_fork;
CREATE TRIGGER trg_vehicle_funds_receipt_fork BEFORE INSERT ON vehicle_funds_receipt
WHEN NOT EXISTS (SELECT 1 FROM vehicle_funds_receipt WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_funds_receipt ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_FUNDS_RECEIPT_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_vfr_spv_subject ON vehicle_funds_receipt (spv_id, subject_key, seq);
CREATE UNIQUE INDEX IF NOT EXISTS ux_vfr_reverses ON vehicle_funds_receipt (reverses_id) WHERE reverses_id IS NOT NULL;   -- a receipt is reversed at most once
-- paid-in capital for a subject = sum(unreversed receipts); the legacy terms._fundsConfirmations entry for a subject is read only when the
-- subject has no durable row and no cutover (precedence rule, LD-W3-01); the two are never summed.

-- per-subject cutover declaration (LD-W3-01): required before the first durable receipt of a subject whose legacy confirmation is > 0
CREATE TABLE IF NOT EXISTS vehicle_funds_cutover (
  id              TEXT PRIMARY KEY,
  spv_id          TEXT NOT NULL,
  subject_key     TEXT NOT NULL,
  legacy_total_minor INTEGER NOT NULL CHECK (legacy_total_minor >= 0),   -- the bag figure at declaration time
  currency        TEXT NOT NULL CHECK (length(currency) = 3),
  kind            TEXT NOT NULL CHECK (kind IN ('dated_receipts','legacy_wrong')),   -- dated_receipts: legacy_cutover receipts sum exactly to legacy_total_minor; legacy_wrong: the legacy figure is not capital
  reason          TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  declared_by     TEXT NOT NULL,
  declared_at     TEXT NOT NULL CHECK (declared_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (spv_id, subject_key)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_funds_cutover_no_update;
CREATE TRIGGER trg_vehicle_funds_cutover_no_update BEFORE UPDATE ON vehicle_funds_cutover
BEGIN SELECT RAISE(ABORT, 'VEHICLE_FUNDS_CUTOVER_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_funds_cutover_no_delete;
CREATE TRIGGER trg_vehicle_funds_cutover_no_delete BEFORE DELETE ON vehicle_funds_cutover
BEGIN SELECT RAISE(ABORT, 'VEHICLE_FUNDS_CUTOVER_NO_DELETE'); END;
-- a dated_receipts declaration and its k legacy_cutover receipts are written in one transaction (declareLegacyCutover); a replay of the identical
-- declaration returns the existing rows; a different declaration for the same subject is refused LEGACY_CUTOVER_EXISTS (the UNIQUE above enforces it)

CREATE TABLE IF NOT EXISTS bank_statement_import (
  id              TEXT PRIMARY KEY,
  spv_id          TEXT NOT NULL,
  bank_detail_id  TEXT NOT NULL,              -- the vehicle account (bank_detail with subject_kind 'vehicle') this statement or feed batch belongs to (LD-W3-10 cash item)
  file_sha256     TEXT NOT NULL CHECK (length(file_sha256) = 64),
  storage_key     TEXT NOT NULL,
  format          TEXT NOT NULL CHECK (format IN ('csv','ofx','pdf_evidence','feed')),   -- 'feed' is written by Wave 4 only; listed now so 0301 needs no rebuild
  feed_connection_id TEXT,                    -- Wave 4 bank_feed_connection id; NULL for files
  currency        TEXT CHECK (currency IS NULL OR length(currency) = 3),   -- null for pdf_evidence
  period_start    TEXT CHECK (period_start IS NULL OR period_start GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'),
  period_end      TEXT CHECK (period_end IS NULL OR period_end GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'),
  line_count      INTEGER NOT NULL CHECK (line_count >= 0),
  imported_by     TEXT NOT NULL,
  imported_at     TEXT NOT NULL CHECK (imported_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  opening_balance_minor INTEGER,              -- statement opening balance when the format carries it (OFX, feed); NULL otherwise
  status          TEXT NOT NULL CHECK (status IN ('imported','evidence_only')),
  UNIQUE (spv_id, file_sha256)                -- a feed batch's file_sha256 is the sha256 of its canonical batch JSON (Wave 4)
) STRICT;
DROP TRIGGER IF EXISTS trg_bank_statement_import_no_update;
CREATE TRIGGER trg_bank_statement_import_no_update BEFORE UPDATE ON bank_statement_import
BEGIN SELECT RAISE(ABORT, 'BANK_STATEMENT_IMPORT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_bank_statement_import_no_delete;
CREATE TRIGGER trg_bank_statement_import_no_delete BEFORE DELETE ON bank_statement_import
BEGIN SELECT RAISE(ABORT, 'BANK_STATEMENT_IMPORT_NO_DELETE'); END;

CREATE TABLE IF NOT EXISTS bank_statement_line (
  id              TEXT PRIMARY KEY,
  import_id       TEXT NOT NULL REFERENCES bank_statement_import(id),
  spv_id          TEXT NOT NULL,
  line_no         INTEGER NOT NULL CHECK (line_no > 0),
  line_hash       TEXT NOT NULL CHECK (length(line_hash) = 64),   -- sha256 of posted_at|amount|currency|description|external_ref; indexed, NOT unique (LD-W3-02)
  provider_txn_id TEXT,                                            -- Wave 4 feed transaction identity; NULL for files
  feed_connection_id TEXT,                                         -- Wave 4 bank_feed_connection id; NULL for files
  posted_at       TEXT NOT NULL CHECK (posted_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'),
  amount_minor    INTEGER NOT NULL,                                -- signed; credits positive
  currency        TEXT NOT NULL CHECK (length(currency) = 3),
  description     TEXT NOT NULL,
  external_ref    TEXT,
  match_status    TEXT NOT NULL CHECK (match_status IN ('unmatched','auto','manual','classified_no_counterpart','ignored')),
  matched_kind    TEXT CHECK (matched_kind IS NULL OR matched_kind IN ('funds_receipt','fee_settlement','disbursement','distribution','cashflow')),
  matched_id      TEXT,
  counterpart_kind TEXT CHECK (counterpart_kind IS NULL OR counterpart_kind IN ('expense','investment_purchase','fee_paid','tax','other')),
  duplicate_state TEXT NOT NULL CHECK (duplicate_state IN ('none','possible_duplicate','confirmed_distinct')),
  duplicate_of_line_id TEXT,                                       -- earlier line of the same vehicle with the same posted_at, amount_minor and currency (description excluded, LD-W3-02)
  candidates_json TEXT CHECK (candidates_json IS NULL OR json_valid(candidates_json)),  -- two-candidate hold
  updated_at      TEXT NOT NULL,
  UNIQUE (import_id, line_no),
  CHECK ((match_status IN ('auto','manual')) = (matched_kind IS NOT NULL AND matched_id IS NOT NULL)),
  CHECK ((match_status = 'classified_no_counterpart') = (counterpart_kind IS NOT NULL)),
  CHECK ((duplicate_state = 'none') = (duplicate_of_line_id IS NULL)),
  CHECK ((provider_txn_id IS NULL) = (feed_connection_id IS NULL))
) STRICT;
DROP TRIGGER IF EXISTS trg_bank_statement_line_no_delete;
CREATE TRIGGER trg_bank_statement_line_no_delete BEFORE DELETE ON bank_statement_line
BEGIN SELECT RAISE(ABORT, 'BANK_STATEMENT_LINE_NO_DELETE'); END;
CREATE INDEX IF NOT EXISTS idx_bsl_spv_hash ON bank_statement_line (spv_id, line_hash);
CREATE INDEX IF NOT EXISTS idx_bsl_spv_dup ON bank_statement_line (spv_id, posted_at, amount_minor, currency);
CREATE INDEX IF NOT EXISTS idx_bsl_spv_status ON bank_statement_line (spv_id, match_status);
CREATE UNIQUE INDEX IF NOT EXISTS ux_bsl_feed_txn ON bank_statement_line (feed_connection_id, provider_txn_id) WHERE provider_txn_id IS NOT NULL;
-- Wave 4 feed identity is (bank_feed_connection.id, provider_txn_id), enforced by this index across every import of one connection (LD-W4-06)

-- every match, unmatch, classification and ignore is a chained row; the line carries the current state
CREATE TABLE IF NOT EXISTS bank_statement_match (
  id            TEXT PRIMARY KEY CHECK (id = 'bsm_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  line_id         TEXT NOT NULL REFERENCES bank_statement_line(id),
  action          TEXT NOT NULL CHECK (action IN ('auto_match','manual_match','unmatch','classify','ignore','flag_duplicate','confirm_distinct')),
  matched_kind    TEXT,
  matched_id      TEXT,
  counterpart_kind TEXT,
  receipt_id      TEXT,   -- vehicle_funds_receipt created from this match in the same transaction, when any
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_bank_statement_match_no_update;
CREATE TRIGGER trg_bank_statement_match_no_update BEFORE UPDATE ON bank_statement_match
BEGIN SELECT RAISE(ABORT, 'BANK_STATEMENT_MATCH_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_bank_statement_match_no_delete;
CREATE TRIGGER trg_bank_statement_match_no_delete BEFORE DELETE ON bank_statement_match
BEGIN SELECT RAISE(ABORT, 'BANK_STATEMENT_MATCH_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_bank_statement_match_fork;
CREATE TRIGGER trg_bank_statement_match_fork BEFORE INSERT ON bank_statement_match
WHEN NOT EXISTS (SELECT 1 FROM bank_statement_match WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM bank_statement_match ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'BANK_STATEMENT_MATCH_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_bsm_line ON bank_statement_match (line_id, seq);
