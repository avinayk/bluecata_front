-- 0238_company_referral_payments.sql
-- R2 Consortium Partner referral program: discounted annual checkout attempts,
-- provider verification evidence, and the partner acquisition-fee ledger
-- companion rows. SQLite; additive and idempotent; seeds nothing.
-- Never alters R1 tables (0237) or legacy payment tables.

CREATE TABLE IF NOT EXISTS company_referral_charge (
  id TEXT PRIMARY KEY NOT NULL,
  actor_id TEXT NOT NULL,
  operation_key TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL
    CHECK (length(request_fingerprint) = 64 AND request_fingerprint NOT GLOB '*[^0-9a-f]*'),
  referral_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  partner_id TEXT NOT NULL,
  tier_id TEXT NOT NULL,
  billing_cycle TEXT NOT NULL CHECK (billing_cycle = 'annual'),
  code_version INTEGER NOT NULL CHECK (code_version >= 1),
  terms_digest TEXT NOT NULL
    CHECK (length(terms_digest) = 64 AND terms_digest NOT GLOB '*[^0-9a-f]*'),
  list_minor INTEGER NOT NULL CHECK (list_minor >= 1),
  discount_minor INTEGER NOT NULL CHECK (discount_minor >= 1),
  net_minor INTEGER NOT NULL CHECK (net_minor >= 1),
  currency TEXT NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  state TEXT NOT NULL CHECK (state IN
    ('created','intent_bound','succeeded','failed','cancelled','admin_resolved','exception')),
  merchant_order_id TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  -- Checkout return origin fixed at begin; replays reuse it (config changes never alter an attempt).
  return_origin TEXT NOT NULL CHECK (return_origin GLOB 'http://?*' OR return_origin GLOB 'https://?*'),
  payment_intent_id TEXT UNIQUE,
  -- Persisted before the gateway call; a later config mode change is refused.
  gateway_mode TEXT NOT NULL CHECK (gateway_mode IN ('live','demo','stub')),
  provider_status TEXT,
  exception_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  intent_bound_at TEXT,
  succeeded_at TEXT,
  resolved_at TEXT,
  resolved_by TEXT,
  resolve_reason TEXT,
  evidence_ref TEXT,
  evidence_class TEXT CHECK (evidence_class IS NULL OR evidence_class = 'provider_nonchargeable'),
  CHECK (list_minor = discount_minor + net_minor),
  CHECK (state IN ('created','admin_resolved') OR payment_intent_id IS NOT NULL),
  CHECK (state <> 'admin_resolved' OR (resolved_by IS NOT NULL AND evidence_ref IS NOT NULL
    AND evidence_class = 'provider_nonchargeable')),
  UNIQUE(actor_id, operation_key)
);
-- At most one open (reserving) attempt per referral.
CREATE UNIQUE INDEX IF NOT EXISTS ux_referral_charge_one_open
  ON company_referral_charge(referral_id) WHERE state IN ('created','intent_bound');
-- At most one consumed discounted benefit per referral.
CREATE UNIQUE INDEX IF NOT EXISTS ux_referral_charge_one_success
  ON company_referral_charge(referral_id) WHERE state = 'succeeded';
CREATE INDEX IF NOT EXISTS idx_referral_charge_company
  ON company_referral_charge(company_id, state);

-- DB-recorded gateway amount-unit receipt. Until a row exists, automatic
-- provider verification returns 'unavailable' and only Admin evidence verifies.
CREATE TABLE IF NOT EXISTS company_referral_gateway_receipt (
  gateway TEXT PRIMARY KEY NOT NULL CHECK (gateway = 'airwallex'),
  unit_basis TEXT NOT NULL CHECK (unit_basis = 'major'),
  evidence_ref TEXT NOT NULL CHECK (length(trim(evidence_ref)) > 0),
  recorded_by TEXT NOT NULL,
  recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS company_referral_charge_verification (
  charge_id TEXT PRIMARY KEY NOT NULL
    REFERENCES company_referral_charge(id) ON DELETE RESTRICT,
  state TEXT NOT NULL CHECK (state IN ('provider_verified','admin_evidence','mismatch')),
  evidence_ref TEXT,
  observed_amount TEXT,
  observed_currency TEXT,
  observed_merchant_order_id TEXT,
  observed_status TEXT,
  recorded_by TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  CHECK (state <> 'admin_evidence' OR (evidence_ref IS NOT NULL AND length(trim(evidence_ref)) > 0))
);

CREATE TABLE IF NOT EXISTS company_referral_earning (
  billing_entry_id TEXT PRIMARY KEY NOT NULL
    REFERENCES partner_billing_entries(id) ON DELETE RESTRICT,
  dedup_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('fee','adjustment')),
  referral_id TEXT NOT NULL,
  partner_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  charge_id TEXT NOT NULL REFERENCES company_referral_charge(id) ON DELETE RESTRICT,
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  payment_intent_id TEXT NOT NULL,
  ledger_entry_id TEXT,
  refund_invoice_id TEXT,
  -- Adjustments only: the verified refund amount (charge currency) this row claws back against.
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
  CHECK ((kind = 'fee' AND amount_minor > 0 AND reverses_billing_entry_id IS NULL AND refund_invoice_id IS NULL
        AND refund_minor IS NULL)
      OR (kind = 'adjustment' AND amount_minor < 0 AND reverses_billing_entry_id IS NOT NULL
          AND refund_invoice_id IS NOT NULL AND refund_minor >= 1)),
  CHECK (approval_state <> 'paid' OR (payout_ref IS NOT NULL AND paid_by IS NOT NULL AND paid_at IS NOT NULL))
);
-- One acquisition fee per referral, ever.
CREATE UNIQUE INDEX IF NOT EXISTS ux_referral_earning_one_fee
  ON company_referral_earning(referral_id) WHERE kind = 'fee';
CREATE INDEX IF NOT EXISTS idx_referral_earning_partner
  ON company_referral_earning(partner_id, approval_state);
CREATE INDEX IF NOT EXISTS idx_referral_earning_reverses
  ON company_referral_earning(reverses_billing_entry_id);

-- Durable refund receipts per (fee, refund invoice). Every reported refund is
-- saved here (even when its fee clawback rounds to zero) so cumulative
-- refunds are summed from receipts, and unverified refunds on already-paid
-- fees remain visible to Admin. unverified -> verified is the only transition.
CREATE TABLE IF NOT EXISTS company_referral_refund_receipt (
  fee_entry_id TEXT NOT NULL REFERENCES company_referral_earning(billing_entry_id),
  refund_invoice_id TEXT NOT NULL CHECK (length(refund_invoice_id) BETWEEN 1 AND 255),
  refund_minor INTEGER NOT NULL CHECK (refund_minor >= 1),
  currency TEXT NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  state TEXT NOT NULL CHECK (state IN ('unverified','verified')),
  evidence_ref TEXT,
  adjustment_entry_id TEXT REFERENCES company_referral_earning(billing_entry_id),
  recorded_by TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  verified_by TEXT,
  verified_at TEXT,
  PRIMARY KEY (fee_entry_id, refund_invoice_id),
  CHECK (state = 'unverified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)),
  CHECK (state = 'verified' OR adjustment_entry_id IS NULL)
);

CREATE INDEX IF NOT EXISTS idx_referral_refund_receipt_state
  ON company_referral_refund_receipt(state, fee_entry_id);

CREATE TRIGGER IF NOT EXISTS trg_referral_refund_receipt_no_delete
BEFORE DELETE ON company_referral_refund_receipt
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_REFUND_RECEIPT_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_refund_receipt_amount_immutable
BEFORE UPDATE OF fee_entry_id, refund_invoice_id, refund_minor, currency, recorded_by, recorded_at
ON company_referral_refund_receipt
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_REFUND_RECEIPT_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_refund_receipt_verified_terminal
BEFORE UPDATE ON company_referral_refund_receipt
WHEN OLD.state = 'verified'
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_REFUND_RECEIPT_IMMUTABLE');
END;

CREATE TABLE IF NOT EXISTS company_referral_payment_audit (
  id TEXT PRIMARY KEY NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_referral_payment_audit_entity
  ON company_referral_payment_audit(entity_type, entity_id, created_at);

CREATE TRIGGER IF NOT EXISTS trg_referral_charge_no_delete
BEFORE DELETE ON company_referral_charge
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_CHARGE_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_charge_price_immutable
BEFORE UPDATE OF actor_id, operation_key, request_fingerprint, referral_id, company_id, partner_id,
  tier_id, billing_cycle, code_version, terms_digest, list_minor, discount_minor, net_minor, currency,
  merchant_order_id, idempotency_key, gateway_mode, return_origin, created_at
ON company_referral_charge
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_CHARGE_PRICE_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_charge_intent_immutable
BEFORE UPDATE OF payment_intent_id ON company_referral_charge
WHEN OLD.payment_intent_id IS NOT NULL AND NEW.payment_intent_id IS NOT OLD.payment_intent_id
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_CHARGE_INTENT_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_charge_terminal
BEFORE UPDATE OF state ON company_referral_charge
WHEN OLD.state IN ('succeeded','admin_resolved','exception')
  AND NEW.state IS NOT OLD.state
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_CHARGE_TERMINAL');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_verification_no_delete
BEFORE DELETE ON company_referral_charge_verification
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_VERIFICATION_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_receipt_no_delete
BEFORE DELETE ON company_referral_gateway_receipt
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_GATEWAY_RECEIPT_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_earning_no_delete
BEFORE DELETE ON company_referral_earning
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_EARNING_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_earning_money_immutable
BEFORE UPDATE OF billing_entry_id, dedup_key, kind, referral_id, partner_id, company_id, charge_id,
  amount_minor, currency, payment_intent_id, ledger_entry_id, refund_invoice_id, refund_minor,
  reverses_billing_entry_id, verification_state, created_at
ON company_referral_earning
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_EARNING_MONEY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_earning_paid_terminal
BEFORE UPDATE ON company_referral_earning
WHEN OLD.approval_state = 'paid'
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_EARNING_PAID_TERMINAL');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_payment_audit_no_update
BEFORE UPDATE ON company_referral_payment_audit
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_PAYMENT_AUDIT_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_referral_payment_audit_no_delete
BEFORE DELETE ON company_referral_payment_audit
BEGIN
  SELECT RAISE(ABORT, 'REFERRAL_PAYMENT_AUDIT_IMMUTABLE');
END;
