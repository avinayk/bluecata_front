-- MSPV Wave 4 · 0299_mspv_w4_filing_anchors. Generated from mspv/preflight/wave3/WAVE4_DDL.md (approved) by mspv/tools/expand_ddl.py; do not hand-edit.

-- ── Step 0: repeat guard. In production the migration ledger applies this file exactly once; a raw second application outside the ledger is not
-- supported (the INSERT copies the old columns only). The harness installer wraps the file in
-- `SELECT count(*) FROM pragma_table_info('filing_rule') WHERE name = 'business_day_policy'` = 0 so a test handle can apply it twice as a no-op.

-- ── Step 1: scratch copy of the child (plain table, no constraints), explicit columns.
DROP TABLE IF EXISTS filing_obligation__w4;
CREATE TABLE filing_obligation__w4 AS
  SELECT id, spv_id, rule_set_id, filing_rule_id, period_key, due_at, status, prepared_json, filed_reference, registry_company_key,
         filed_by, filed_at, reason, generated_from_fact_id, superseded_by_id, created_at, updated_at
    FROM filing_obligation;

-- ── Step 2: new parent with the widened CHECK and the additive columns; copy with an explicit column list (new columns take defaults).
DROP TABLE IF EXISTS filing_rule__w4;
CREATE TABLE filing_rule__w4 (
  id TEXT PRIMARY KEY,
  rule_set_id TEXT NOT NULL REFERENCES filing_rule_set(id),
  filing_key TEXT NOT NULL,
  conditional INTEGER NOT NULL DEFAULT 0 CHECK (conditional IN (0,1)),
  title TEXT NOT NULL,
  trigger TEXT NOT NULL CHECK (trigger IN ('incorporation','fiscal_year_end','change_event','distribution','closing','counsel_to_confirm','first_sale','fixed_date')),
  offset_days INTEGER,
  offset_months INTEGER,
  authority TEXT NOT NULL,
  guidance_key TEXT NOT NULL,
  created_at TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  fixed_month INTEGER CHECK (fixed_month IS NULL OR fixed_month BETWEEN 1 AND 12),
  fixed_day INTEGER CHECK (fixed_day IS NULL OR fixed_day BETWEEN 1 AND 31),
  business_day_policy TEXT NOT NULL DEFAULT 'none' CHECK (business_day_policy IN ('none','next_business_day','previous_business_day')),
  holiday_calendar_key TEXT,
  period_kind TEXT NOT NULL DEFAULT 'once' CHECK (period_kind IN ('once','calendar_year')),   -- read only for fixed_date and first_sale rules; existing rules keep the default and are unaffected
  UNIQUE (rule_set_id, filing_key),
  CHECK (offset_days IS NULL OR offset_months IS NULL),
  CHECK ((trigger = 'fixed_date') = (fixed_month IS NOT NULL AND fixed_day IS NOT NULL)),
  CHECK (trigger <> 'fixed_date' OR period_kind = 'calendar_year'),
  CHECK (business_day_policy = 'none' OR holiday_calendar_key IS NOT NULL)
) STRICT;
INSERT INTO filing_rule__w4 (id, rule_set_id, filing_key, conditional, title, trigger, offset_days, offset_months, authority, guidance_key, created_at)
  SELECT id, rule_set_id, filing_key, conditional, title, trigger, offset_days, offset_months, authority, guidance_key, created_at FROM filing_rule;

-- ── Step 3: drop the child (its FK to filing_rule goes with it; the implicit DELETE of a DROP fires no triggers), then the parent.
DROP TABLE filing_obligation;
DROP TABLE filing_rule;

-- ── Step 4: rename the new parent into place (nothing references filing_rule at this point).
PRAGMA legacy_alter_table = ON;
ALTER TABLE filing_rule__w4 RENAME TO filing_rule;
PRAGMA legacy_alter_table = OFF;
DROP TRIGGER IF EXISTS trg_filing_rule_no_delete;
CREATE TRIGGER trg_filing_rule_no_delete BEFORE DELETE ON filing_rule
BEGIN SELECT RAISE(ABORT, 'FILING_RULE_NO_DELETE'); END;

-- ── Step 5: recreate the child exactly as 0284 defines it (same columns, UNIQUE, indexes, triggers), copy back, drop the scratch.
CREATE TABLE filing_obligation (
  id TEXT PRIMARY KEY,
  spv_id TEXT NOT NULL,
  rule_set_id TEXT NOT NULL REFERENCES filing_rule_set(id),
  filing_rule_id TEXT NOT NULL REFERENCES filing_rule(id),
  period_key TEXT NOT NULL,
  due_at TEXT NOT NULL CHECK (due_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'),
  status TEXT NOT NULL CHECK (status IN ('upcoming','prepared','filed_offline','waived','overdue','superseded')),
  prepared_json TEXT CHECK (prepared_json IS NULL OR json_valid(prepared_json)),
  filed_reference TEXT,
  registry_company_key TEXT,
  filed_by TEXT,
  filed_at TEXT CHECK (filed_at IS NULL OR filed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  reason TEXT,
  generated_from_fact_id TEXT NOT NULL,
  superseded_by_id TEXT,
  created_at TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_at TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (spv_id, filing_rule_id, period_key, generated_from_fact_id)
) STRICT;
INSERT INTO filing_obligation (id, spv_id, rule_set_id, filing_rule_id, period_key, due_at, status, prepared_json, filed_reference, registry_company_key,
                               filed_by, filed_at, reason, generated_from_fact_id, superseded_by_id, created_at, updated_at)
  SELECT id, spv_id, rule_set_id, filing_rule_id, period_key, due_at, status, prepared_json, filed_reference, registry_company_key,
         filed_by, filed_at, reason, generated_from_fact_id, superseded_by_id, created_at, updated_at
    FROM filing_obligation__w4;
DROP TABLE filing_obligation__w4;
CREATE UNIQUE INDEX IF NOT EXISTS ux_flo_live_period ON filing_obligation (spv_id, filing_rule_id, period_key) WHERE status <> 'superseded';
CREATE INDEX IF NOT EXISTS idx_flo_spv_due ON filing_obligation (spv_id, due_at);
DROP TRIGGER IF EXISTS trg_filing_obligation_no_delete;
CREATE TRIGGER trg_filing_obligation_no_delete BEFORE DELETE ON filing_obligation
BEGIN SELECT RAISE(ABORT, 'FILING_OBLIGATION_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_filing_obligation_terminal;
CREATE TRIGGER trg_filing_obligation_terminal BEFORE UPDATE ON filing_obligation
WHEN OLD.status IN ('filed_offline','waived','superseded') AND NEW.status IS NOT OLD.status
BEGIN SELECT RAISE(ABORT, 'FILING_ALREADY_FILED'); END;
-- minute_book_entry.filing_obligation_id is a plain column (no FK), unaffected. The rehearsal asserts PRAGMA foreign_key_check is empty and
-- compares every filing_rule and filing_obligation row before and after (populated fixture: Ontario rule set, obligations in every status).

-- ── New tables.
CREATE TABLE IF NOT EXISTS vehicle_filing_anchor_fact (
  id            TEXT PRIMARY KEY CHECK (id = 'vfaf_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id          TEXT NOT NULL,
  anchor_kind     TEXT NOT NULL CHECK (anchor_kind IN ('first_sale')),
  offering_ref    TEXT NOT NULL CHECK (length(trim(offering_ref)) > 0),   -- per offering (a vehicle may have more than one)
  state_code      TEXT CHECK (state_code IS NULL OR length(state_code) = 2),
  civil_date      TEXT NOT NULL CHECK (civil_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(civil_date) IS NOT NULL AND date(civil_date) = civil_date),
  evidence_ref    TEXT NOT NULL CHECK (length(trim(evidence_ref)) > 0),
  superseded_fact_id TEXT,   -- correction: a new row naming the one it replaces
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_filing_anchor_fact_no_update;
CREATE TRIGGER trg_vehicle_filing_anchor_fact_no_update BEFORE UPDATE ON vehicle_filing_anchor_fact
BEGIN SELECT RAISE(ABORT, 'VEHICLE_FILING_ANCHOR_FACT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_filing_anchor_fact_no_delete;
CREATE TRIGGER trg_vehicle_filing_anchor_fact_no_delete BEFORE DELETE ON vehicle_filing_anchor_fact
BEGIN SELECT RAISE(ABORT, 'VEHICLE_FILING_ANCHOR_FACT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_filing_anchor_fact_fork;
CREATE TRIGGER trg_vehicle_filing_anchor_fact_fork BEFORE INSERT ON vehicle_filing_anchor_fact
WHEN NOT EXISTS (SELECT 1 FROM vehicle_filing_anchor_fact WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_filing_anchor_fact ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_FILING_ANCHOR_FACT_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_vfaf_spv ON vehicle_filing_anchor_fact (spv_id, anchor_kind, offering_ref, seq);
-- current fact per (spv_id, anchor_kind, offering_ref, state_code) = latest row not named by any later row's superseded_fact_id

CREATE TABLE IF NOT EXISTS filing_holiday_calendar (
  calendar_key    TEXT PRIMARY KEY,                  -- 'us_federal'
  jurisdiction_code TEXT NOT NULL,                   -- 'US'
  status          TEXT NOT NULL CHECK (status IN ('draft','approved','retired')),
  counsel_reference TEXT, approved_by TEXT, approved_at TEXT,
  created_at      TEXT NOT NULL, created_by TEXT NOT NULL,
  CHECK (status <> 'approved' OR (counsel_reference IS NOT NULL AND approved_by IS NOT NULL AND approved_at IS NOT NULL)),   -- a retired row keeps whatever it had: approval fields when it was approved, NULL when it was retired from draft
  CHECK (status <> 'draft' OR (counsel_reference IS NULL AND approved_by IS NULL AND approved_at IS NULL))
) STRICT;
DROP TRIGGER IF EXISTS trg_filing_holiday_calendar_no_delete;
CREATE TRIGGER trg_filing_holiday_calendar_no_delete BEFORE DELETE ON filing_holiday_calendar
BEGIN SELECT RAISE(ABORT, 'FILING_HOLIDAY_CALENDAR_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_fhc_frozen;
CREATE TRIGGER trg_fhc_frozen BEFORE UPDATE ON filing_holiday_calendar
WHEN NEW.calendar_key IS NOT OLD.calendar_key OR NEW.jurisdiction_code IS NOT OLD.jurisdiction_code OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
  OR (OLD.status <> 'draft' AND (NEW.counsel_reference IS NOT OLD.counsel_reference OR NEW.approved_by IS NOT OLD.approved_by OR NEW.approved_at IS NOT OLD.approved_at))
  OR (OLD.status = 'approved' AND NEW.status = 'draft') OR (OLD.status = 'retired' AND NEW.status <> 'retired')
BEGIN SELECT RAISE(ABORT, 'FILING_HOLIDAY_CALENDAR_FROZEN'); END;
-- draft → approved (fields set once) → retired (fields kept); a retired calendar keeps its counsel evidence
-- jurisdiction-level: shared by every rule set whose rules name the calendar_key; approved by counsel on the Filing rules page (LD-W4-02)

CREATE TABLE IF NOT EXISTS filing_holiday (
  id              TEXT PRIMARY KEY,
  calendar_key    TEXT NOT NULL REFERENCES filing_holiday_calendar(calendar_key),
  holiday_date    TEXT NOT NULL CHECK (holiday_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(holiday_date) = holiday_date),
  label           TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  UNIQUE (calendar_key, holiday_date)
) STRICT;
DROP TRIGGER IF EXISTS trg_filing_holiday_no_update;
CREATE TRIGGER trg_filing_holiday_no_update BEFORE UPDATE ON filing_holiday
BEGIN SELECT RAISE(ABORT, 'FILING_HOLIDAY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_filing_holiday_no_delete;
CREATE TRIGGER trg_filing_holiday_no_delete BEFORE DELETE ON filing_holiday
BEGIN SELECT RAISE(ABORT, 'FILING_HOLIDAY_NO_DELETE'); END;
-- rows may be added to a draft calendar only (store rule); a due year with no rows in an approved calendar makes the obligation provisional
-- (prepared_json.provisional = 'holiday_calendar_missing'); approval of the calendar resolves provisional non-terminal obligations in place (LD-W4-02), never by supersession

CREATE TABLE IF NOT EXISTS filing_fee_schedule (
  id              TEXT PRIMARY KEY,
  rule_set_id     TEXT NOT NULL REFERENCES filing_rule_set(id),
  filing_rule_id  TEXT NOT NULL REFERENCES filing_rule(id),
  amount_minor    INTEGER CHECK (amount_minor IS NULL OR amount_minor >= 0),   -- NULL allowed on a draft only
  currency        TEXT NOT NULL CHECK (length(currency) = 3),
  effective_from  TEXT NOT NULL CHECK (date(effective_from) = effective_from),
  effective_to    TEXT CHECK (effective_to IS NULL OR date(effective_to) = effective_to),
  status          TEXT NOT NULL CHECK (status IN ('draft','approved','retired')),
  counsel_reference TEXT, approved_by TEXT, approved_at TEXT,
  created_at      TEXT NOT NULL, created_by TEXT NOT NULL,
  CHECK ((status = 'approved') = (counsel_reference IS NOT NULL AND approved_by IS NOT NULL AND approved_at IS NOT NULL)),
  CHECK (status <> 'approved' OR amount_minor IS NOT NULL),
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
) STRICT;
DROP TRIGGER IF EXISTS trg_filing_fee_schedule_no_delete;
CREATE TRIGGER trg_filing_fee_schedule_no_delete BEFORE DELETE ON filing_fee_schedule
BEGIN SELECT RAISE(ABORT, 'FILING_FEE_SCHEDULE_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_ffs_frozen;
CREATE TRIGGER trg_ffs_frozen BEFORE UPDATE ON filing_fee_schedule
WHEN NEW.rule_set_id IS NOT OLD.rule_set_id OR NEW.filing_rule_id IS NOT OLD.filing_rule_id OR NEW.currency IS NOT OLD.currency
  OR NEW.effective_from IS NOT OLD.effective_from OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
  OR (OLD.status <> 'draft' AND (NEW.amount_minor IS NOT OLD.amount_minor OR NEW.effective_to IS NOT OLD.effective_to
    OR NEW.counsel_reference IS NOT OLD.counsel_reference OR NEW.approved_by IS NOT OLD.approved_by OR NEW.approved_at IS NOT OLD.approved_at))
  OR (OLD.status = 'approved' AND NEW.status = 'draft') OR (OLD.status = 'retired' AND NEW.status <> 'retired')
BEGIN SELECT RAISE(ABORT, 'FILING_FEE_SCHEDULE_FROZEN'); END;
CREATE INDEX IF NOT EXISTS idx_ffs_rule ON filing_fee_schedule (filing_rule_id, effective_from);
