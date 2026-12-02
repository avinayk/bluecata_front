-- Money-only referral settlement. Existing live earnings count is zero.
-- The runner supplies a transaction and skips duplicate ADD COLUMN statements.
-- Deferral preserves the refund-receipt foreign keys during the SQLite rebuild.
PRAGMA defer_foreign_keys = ON;

CREATE TABLE IF NOT EXISTS company_referral_payment_evidence (
  id TEXT PRIMARY KEY NOT NULL,
  referral_id TEXT NOT NULL,
  partner_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  payment_ledger_entry_id TEXT NOT NULL UNIQUE,
  subscription_id TEXT NOT NULL,
  payment_intent_id TEXT NOT NULL UNIQUE,
  merchant_order_id TEXT NOT NULL,
  billing_cycle TEXT NOT NULL,
  gross_minor INTEGER NOT NULL CHECK (gross_minor >= 1),
  discount_minor INTEGER NOT NULL CHECK (discount_minor >= 0),
  net_minor INTEGER NOT NULL CHECK (net_minor >= 1),
  currency TEXT NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  paid_at TEXT NOT NULL,
  verification_state TEXT CHECK (verification_state IS NULL OR verification_state IN ('provider_verified','admin_evidence','mismatch')),
  evidence_ref TEXT,
  verified_by TEXT,
  verified_at TEXT,
  created_at TEXT NOT NULL,
  CHECK (gross_minor = discount_minor + net_minor)
);
CREATE INDEX IF NOT EXISTS idx_referral_evidence_referral
  ON company_referral_payment_evidence(referral_id, paid_at);

ALTER TABLE company_referral_earning ADD COLUMN payable INTEGER NOT NULL DEFAULT 1;
ALTER TABLE company_referral_earning ADD COLUMN non_payable_reason TEXT;
ALTER TABLE company_referral_earning ADD COLUMN retained_share_bps INTEGER;
ALTER TABLE company_referral_earning ADD COLUMN net_minor INTEGER;
ALTER TABLE company_referral_earning ADD COLUMN configured_fee_minor INTEGER;
ALTER TABLE company_referral_earning ADD COLUMN gateway_mode TEXT;
ALTER TABLE company_referral_earning ADD COLUMN payment_evidence_id TEXT REFERENCES company_referral_payment_evidence(id) ON DELETE RESTRICT;

CREATE TABLE company_referral_earning_0255 (
  billing_entry_id TEXT PRIMARY KEY NOT NULL REFERENCES partner_billing_entries(id) ON DELETE RESTRICT,
  dedup_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('fee','adjustment')),
  referral_id TEXT NOT NULL,
  partner_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  charge_id TEXT REFERENCES company_referral_charge(id) ON DELETE RESTRICT,
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  payment_intent_id TEXT NOT NULL,
  ledger_entry_id TEXT,
  refund_invoice_id TEXT,
  refund_minor INTEGER,
  reverses_billing_entry_id TEXT REFERENCES partner_billing_entries(id) ON DELETE RESTRICT,
  verification_state TEXT NOT NULL CHECK (verification_state IN ('provider_verified','admin_evidence')),
  approval_state TEXT NOT NULL CHECK (approval_state IN ('pending','approved','held','paid')),
  approved_by TEXT,
  approved_at TEXT,
  hold_reason TEXT,
  held_by TEXT,
  held_at TEXT,
  payout_ref TEXT,
  paid_by TEXT,
  paid_at TEXT,
  paid_amount_minor INTEGER,
  created_at TEXT NOT NULL,
  payable INTEGER NOT NULL DEFAULT 1 CHECK (payable IN (0,1)),
  non_payable_reason TEXT,
  retained_share_bps INTEGER CHECK (retained_share_bps IS NULL OR retained_share_bps BETWEEN 1 AND 10000),
  net_minor INTEGER CHECK (net_minor IS NULL OR net_minor >= 0),
  configured_fee_minor INTEGER CHECK (configured_fee_minor IS NULL OR configured_fee_minor >= 0),
  gateway_mode TEXT,
  payment_evidence_id TEXT REFERENCES company_referral_payment_evidence(id) ON DELETE RESTRICT,
  CHECK ((charge_id IS NOT NULL AND payment_evidence_id IS NULL)
      OR (charge_id IS NULL AND payment_evidence_id IS NOT NULL)),
  CHECK ((kind = 'fee' AND amount_minor >= 0 AND reverses_billing_entry_id IS NULL AND refund_invoice_id IS NULL
        AND refund_minor IS NULL)
      OR (kind = 'adjustment' AND amount_minor < 0 AND reverses_billing_entry_id IS NOT NULL
          AND refund_invoice_id IS NOT NULL AND refund_minor >= 1)),
  CHECK (kind <> 'fee' OR amount_minor > 0 OR payable = 0),
  CHECK (payable = 1 OR non_payable_reason IS NOT NULL),
  CHECK (approval_state <> 'paid' OR (payout_ref IS NOT NULL AND paid_by IS NOT NULL AND paid_at IS NOT NULL))
);
INSERT INTO company_referral_earning_0255 SELECT * FROM company_referral_earning;
DROP TABLE company_referral_earning;
ALTER TABLE company_referral_earning_0255 RENAME TO company_referral_earning;

CREATE UNIQUE INDEX ux_referral_earning_one_fee
  ON company_referral_earning(referral_id) WHERE kind = 'fee';
CREATE INDEX idx_referral_earning_partner
  ON company_referral_earning(partner_id, approval_state);
CREATE INDEX idx_referral_earning_reverses
  ON company_referral_earning(reverses_billing_entry_id);

CREATE TRIGGER trg_referral_earning_no_delete
BEFORE DELETE ON company_referral_earning
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_EARNING_HISTORY_IMMUTABLE');
END;
CREATE TRIGGER trg_referral_earning_money_immutable
BEFORE UPDATE OF billing_entry_id, dedup_key, kind, referral_id, partner_id, company_id, charge_id,
  amount_minor, currency, payment_intent_id, ledger_entry_id, refund_invoice_id, refund_minor,
  reverses_billing_entry_id, verification_state, created_at, payable, non_payable_reason,
  retained_share_bps, net_minor, configured_fee_minor, gateway_mode, payment_evidence_id
ON company_referral_earning
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_EARNING_MONEY_IMMUTABLE');
END;
CREATE TRIGGER trg_referral_earning_paid_terminal
BEFORE UPDATE ON company_referral_earning
WHEN OLD.approval_state = 'paid'
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_EARNING_PAID_TERMINAL');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_evidence_no_delete
BEFORE DELETE ON company_referral_payment_evidence
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_PAYMENT_EVIDENCE_IMMUTABLE');
END;
CREATE TRIGGER IF NOT EXISTS trg_referral_evidence_money_immutable
BEFORE UPDATE OF id, referral_id, partner_id, company_id, payment_ledger_entry_id, subscription_id,
  payment_intent_id, merchant_order_id, billing_cycle, gross_minor, discount_minor, net_minor, currency,
  paid_at, created_at ON company_referral_payment_evidence
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_PAYMENT_EVIDENCE_IMMUTABLE');
END;

-- SQLite retains a deferred DROP-parent violation even after the replacement
-- table contains the identical keys. Check actual FKs before clearing only
-- those transient counters. Any real broken link aborts the entire migration.
CREATE TEMP TABLE referral_fk_check_0255 (violation INTEGER CHECK (violation = 0));
INSERT INTO referral_fk_check_0255
  SELECT 1 FROM pragma_foreign_key_check
  WHERE "table" IN ('company_referral_earning','company_referral_refund_receipt','company_referral_payment_evidence');
DROP TABLE referral_fk_check_0255;
PRAGMA defer_foreign_keys = OFF;
