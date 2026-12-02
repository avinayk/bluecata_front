-- Pricing schedules Wave L (v26.90.0) · Group B · 0312_pricing_ledger_partner.
--
-- Contract: mspv/preflight/pricing_schedules/WL_INTERFACES.md version 2.2, section 1 (M-2, M-6, M-10) and
-- section 2 (A-WL-6 to A-WL-9). Three sections, each with its own repeat guard in the harness installer
-- (server/lib/partnerBillingStore.ts, ensurePricingLedgerPartnerSchema). In production the migration ledger
-- applies this file exactly once inside one transaction; a raw second application outside the ledger is not
-- supported because the rebuilds copy the old column lists only.
--
-- Nothing in this file writes or deletes a business row. Every existing invoice, line and exemption row is
-- copied row for row; every existing index and trigger is recreated with the same name and body, except the
-- freeze trigger on invoice lines, which now also freezes a waived invoice (register row in the Group B report).

-- ===========================================================================================================
-- SECTION 1 · partner_invoice: due_at, waived_at, waive_reason, status 'waived' (M-6, M-10).
-- Repeat guard: SELECT count(*) FROM pragma_table_info('partner_invoice') WHERE name = 'waived_at' = 0.
-- ===========================================================================================================

-- Step 1: scratch copy of the child (plain table, no constraints), explicit columns.
DROP TABLE IF EXISTS partner_invoice_line__wl;
CREATE TABLE partner_invoice_line__wl AS
  SELECT id, invoice_id, entry_kind, description, amount_minor, settlement_state, source_ref, settled_at, created_at
    FROM partner_invoice_line;

-- Step 2: new parent with the widened status CHECK and the three new columns; copy with an explicit column list.
DROP TABLE IF EXISTS partner_invoice__wl;
CREATE TABLE partner_invoice__wl (
  id                TEXT    PRIMARY KEY NOT NULL,
  partner_id        TEXT    NOT NULL,
  invoice_number    TEXT    NOT NULL UNIQUE,
  status            TEXT    NOT NULL CHECK (status IN ('draft','issued','paid','void','uncollectible','waived')),
  currency          TEXT    NOT NULL DEFAULT 'USD',
  total_minor       INTEGER NOT NULL DEFAULT 0,
  period_start      TEXT,
  period_end        TEXT,
  issued_at         TEXT,
  paid_at           TEXT,
  voided_at         TEXT,
  subscription_id   TEXT,
  created_at        TEXT    NOT NULL
                      CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_at        TEXT    NOT NULL
                      CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  -- M-10: set at issue as issued_at plus platform_config partner_invoice.due_days; null on every older invoice.
  due_at            TEXT    CHECK (due_at IS NULL OR due_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  -- M-6: a waiver records when and why; voided_at stays null on a waived invoice.
  waived_at         TEXT    CHECK (waived_at IS NULL OR waived_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  waive_reason      TEXT    CHECK (waive_reason IS NULL OR length(trim(waive_reason)) BETWEEN 3 AND 1000),
  CHECK (status <> 'waived' OR (waived_at IS NOT NULL AND waive_reason IS NOT NULL AND voided_at IS NULL))
) STRICT;
INSERT INTO partner_invoice__wl (id, partner_id, invoice_number, status, currency, total_minor, period_start, period_end,
                                 issued_at, paid_at, voided_at, subscription_id, created_at, updated_at)
  SELECT id, partner_id, invoice_number, status, currency, total_minor, period_start, period_end,
         issued_at, paid_at, voided_at, subscription_id, created_at, updated_at
    FROM partner_invoice;

-- Step 3: drop the child (its FK and its four triggers go with it; the implicit DELETE of a DROP fires no
-- triggers), then the parent.
DROP TABLE partner_invoice_line;
DROP TABLE partner_invoice;

-- Step 4: rename the new parent into place (nothing references partner_invoice at this point).
PRAGMA legacy_alter_table = ON;
ALTER TABLE partner_invoice__wl RENAME TO partner_invoice;
PRAGMA legacy_alter_table = OFF;
CREATE INDEX IF NOT EXISTS idx_pinv_partner ON partner_invoice(partner_id, status, created_at);

-- Step 5: recreate the child exactly as 0153 defines it, copy back before the triggers exist (the freeze
-- trigger would refuse lines of issued invoices), drop the scratch.
CREATE TABLE partner_invoice_line (
  id                TEXT    PRIMARY KEY NOT NULL,
  invoice_id        TEXT    NOT NULL REFERENCES partner_invoice(id),
  entry_kind        TEXT    NOT NULL
                      CHECK (entry_kind IN ('subscription','commission','spv_fee','adjustment','refund')),
  description       TEXT    NOT NULL,
  amount_minor      INTEGER NOT NULL,
  settlement_state  TEXT    NOT NULL DEFAULT 'pending'
                      CHECK (settlement_state IN ('pending','paid','waived','failed')),
  source_ref        TEXT,
  settled_at        TEXT,
  created_at        TEXT    NOT NULL
                      CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  CHECK (
    (entry_kind = 'refund'     AND amount_minor <= 0) OR
    (entry_kind = 'adjustment') OR
    (entry_kind IN ('subscription','commission','spv_fee') AND amount_minor >= 0)
  )
) STRICT;
INSERT INTO partner_invoice_line (id, invoice_id, entry_kind, description, amount_minor, settlement_state, source_ref, settled_at, created_at)
  SELECT id, invoice_id, entry_kind, description, amount_minor, settlement_state, source_ref, settled_at, created_at
    FROM partner_invoice_line__wl;
DROP TABLE partner_invoice_line__wl;
CREATE INDEX IF NOT EXISTS idx_pinvl_invoice ON partner_invoice_line(invoice_id, entry_kind, settlement_state);

-- Step 6: the four 0153 triggers, same names and bodies; the freeze list gains 'waived'.
CREATE TRIGGER IF NOT EXISTS trg_pinvl_after_insert
  AFTER INSERT ON partner_invoice_line
  BEGIN
    UPDATE partner_invoice
       SET total_minor = (SELECT COALESCE(SUM(amount_minor), 0)
                            FROM partner_invoice_line WHERE invoice_id = NEW.invoice_id)
     WHERE id = NEW.invoice_id;
  END;

CREATE TRIGGER IF NOT EXISTS trg_pinvl_after_update
  AFTER UPDATE ON partner_invoice_line
  BEGIN
    UPDATE partner_invoice
       SET total_minor = (SELECT COALESCE(SUM(amount_minor), 0)
                            FROM partner_invoice_line WHERE invoice_id = NEW.invoice_id)
     WHERE id = NEW.invoice_id;
  END;

CREATE TRIGGER IF NOT EXISTS trg_pinvl_after_delete
  AFTER DELETE ON partner_invoice_line
  BEGIN
    UPDATE partner_invoice
       SET total_minor = (SELECT COALESCE(SUM(amount_minor), 0)
                            FROM partner_invoice_line WHERE invoice_id = OLD.invoice_id)
     WHERE id = OLD.invoice_id;
  END;

CREATE TRIGGER IF NOT EXISTS trg_pinvl_no_insert_on_issued
  BEFORE INSERT ON partner_invoice_line
  WHEN (SELECT status FROM partner_invoice WHERE id = NEW.invoice_id) IN ('issued','paid','void','waived')
  BEGIN SELECT RAISE(ABORT, 'PARTNER_INVOICE_FROZEN:cannot add a line to an issued/paid/void invoice'); END;

-- ===========================================================================================================
-- SECTION 2 · spv_deployment_fee_billing.invoice_id (M-2, A-WL-8). Additive; the runner treats a duplicate
-- column as already applied. Repeat guard: the column is absent.
-- ===========================================================================================================
ALTER TABLE spv_deployment_fee_billing ADD COLUMN invoice_id TEXT;

-- ===========================================================================================================
-- SECTION 3 · spv_deployment_fee_exemption rebuild (A-WL-9): reason gains 'pre_hook_creation', migrated_from is
-- nullable only for that reason, and the lift columns are added. Every column, row and index is kept.
-- Repeat guard: SELECT count(*) FROM pragma_table_info('spv_deployment_fee_exemption') WHERE name = 'lifted_at' = 0.
-- ===========================================================================================================
DROP TABLE IF EXISTS spv_deployment_fee_exemption__wl;
CREATE TABLE spv_deployment_fee_exemption__wl (
  spv_id            TEXT PRIMARY KEY NOT NULL,
  reason            TEXT NOT NULL
                      CHECK (reason IN ('pre_latch_deployment','pre_hook_creation')),
  migrated_from     TEXT,
  status_at_record  TEXT NOT NULL,
  note              TEXT NOT NULL,
  recorded_at       TEXT NOT NULL,
  recorded_by       TEXT NOT NULL,
  lifted_at         TEXT CHECK (lifted_at IS NULL OR lifted_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  lifted_by         TEXT,
  lift_reason       TEXT,
  CHECK (migrated_from IS NOT NULL OR reason = 'pre_hook_creation'),
  CHECK (
    (lifted_at IS NULL AND lifted_by IS NULL AND lift_reason IS NULL) OR
    (lifted_at IS NOT NULL AND lifted_by IS NOT NULL AND lift_reason IS NOT NULL
       AND length(trim(lift_reason)) BETWEEN 3 AND 1000)
  )
) STRICT;
INSERT INTO spv_deployment_fee_exemption__wl (spv_id, reason, migrated_from, status_at_record, note, recorded_at, recorded_by)
  SELECT spv_id, reason, migrated_from, status_at_record, note, recorded_at, recorded_by
    FROM spv_deployment_fee_exemption;
DROP TABLE spv_deployment_fee_exemption;
PRAGMA legacy_alter_table = ON;
ALTER TABLE spv_deployment_fee_exemption__wl RENAME TO spv_deployment_fee_exemption;
PRAGMA legacy_alter_table = OFF;
CREATE INDEX IF NOT EXISTS idx_sdfe_migrated_from ON spv_deployment_fee_exemption (migrated_from);
CREATE INDEX IF NOT EXISTS idx_sdfe_reason ON spv_deployment_fee_exemption (reason);
