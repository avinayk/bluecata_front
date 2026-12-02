-- 0242 · PP2669 (v26.69.0) · Pricing & Payments — platform ledgers
--
-- Additive + idempotent + mirrored (server/db/migrations/0242_*.sql). The migration
-- runner (server/db/migrate.ts) tolerates "already exists" / "duplicate column".
--
--  data_ops_applied                      — ledger for the one-time boot data operations
--                                          (server/lib/dataOps/*). An op runs once per id.
--  payment_gateway_diagnostics           — byte-identical to PAYMENT_GATEWAY_DIAGNOSTICS_DDL
--                                          in server/lib/paymentGatewayDiagnostics.ts (Wave A · A6).
--  invoice_disposition                   — marks an invoice VOID (unbacked legacy row) or a
--                                          TEST CHARGE (ledger-backed $0.01/$10 trials) so every
--                                          total excludes it; carries what is needed to restore.
--  capavate_subscription_admin_history   — every admin standing change (comped / unsubscribed /
--                                          reinstated) for a company, with reason and actor.
--  partner_pricing_model_config.show_monthly_equivalent
--                                        — display-only flag: "$70.00 per month, billed annually".
--                                          Backend amounts and cadences are unchanged.

CREATE TABLE IF NOT EXISTS data_ops_applied (
  op_id        TEXT PRIMARY KEY NOT NULL,
  applied_at   TEXT NOT NULL,
  app_version  TEXT NOT NULL,
  actor        TEXT NOT NULL,
  summary_json TEXT NOT NULL DEFAULT '{}',
  rows_touched INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payment_gateway_diagnostics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  outcome TEXT NOT NULL CHECK (outcome IN ('reconcile_poll','rejected_signature','rejected_unconfigured')),
  intent_ref TEXT NOT NULL,
  received_at TEXT NOT NULL,
  source_ip_hash TEXT NOT NULL,
  signature_header_present INTEGER NOT NULL CHECK (signature_header_present IN (0,1)),
  body_sha256 TEXT NOT NULL,
  body_bytes INTEGER NOT NULL,
  status_code INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payment_gateway_diagnostics_outcome ON payment_gateway_diagnostics(outcome);
CREATE INDEX IF NOT EXISTS idx_payment_gateway_diagnostics_received_at ON payment_gateway_diagnostics(received_at);

CREATE TABLE IF NOT EXISTS invoice_disposition (
  invoice_id      TEXT PRIMARY KEY NOT NULL,
  disposition     TEXT NOT NULL CHECK (disposition IN ('void_unbacked','test_charge')),
  reason          TEXT NOT NULL,
  op_id           TEXT,
  prior_status    TEXT NOT NULL,
  prior_version   INTEGER NOT NULL,
  payment_intent_id TEXT,
  created_at      TEXT NOT NULL,
  created_by      TEXT NOT NULL,
  restored_at     TEXT,
  restored_by     TEXT
);
CREATE INDEX IF NOT EXISTS idx_invoice_disposition_kind ON invoice_disposition(disposition);
CREATE INDEX IF NOT EXISTS idx_invoice_disposition_intent ON invoice_disposition(payment_intent_id);

CREATE TABLE IF NOT EXISTS capavate_subscription_admin_history (
  id              TEXT PRIMARY KEY NOT NULL,
  company_id      TEXT NOT NULL,
  subscription_id TEXT,
  from_state      TEXT NOT NULL,
  to_state        TEXT NOT NULL CHECK (to_state IN ('active_annual','comped','unsubscribed','cancel_at_period_end')),
  reason          TEXT NOT NULL,
  actor           TEXT NOT NULL,
  created_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_csah_company ON capavate_subscription_admin_history(company_id, created_at);

ALTER TABLE partner_pricing_model_config ADD COLUMN show_monthly_equivalent INTEGER NOT NULL DEFAULT 1;
