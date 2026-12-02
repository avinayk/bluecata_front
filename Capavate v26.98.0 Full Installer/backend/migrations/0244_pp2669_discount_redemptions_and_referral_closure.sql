-- 0244 · PP2669 (v26.69.0) · Discount-code redemption ledger + referral earning closure
--
-- Additive + idempotent + mirrored (server/db/migrations/0244_*.sql).
--
--  discount_code_redemption   — one row per checkout attempt that carried a discount code.
--                               Reserved BEFORE the gateway intent is minted (attempt_id),
--                               released on a failed mint, redeemed by the webhook/reconcile
--                               finaliser, swept when stale. `usesCount` on the admin tab is
--                               COUNT(status='redeemed') from here — never a hand-kept counter.
--  company_referral_earning_closure
--                             — explicit terminal record for a referral earning that will not
--                               be paid (refund, void, admin) with reason and actor.

CREATE TABLE IF NOT EXISTS discount_code_redemption (
  id                 TEXT PRIMARY KEY NOT NULL,
  attempt_id         TEXT NOT NULL UNIQUE,
  pricing_model_id   TEXT NOT NULL,
  code               TEXT NOT NULL,
  kind               TEXT NOT NULL CHECK (kind IN ('percent','flat_minor','trial_extension_days')),
  amount             REAL NOT NULL,
  company_id         TEXT NOT NULL,
  user_id            TEXT NOT NULL,
  list_minor         INTEGER NOT NULL,
  discount_minor     INTEGER NOT NULL,
  net_minor          INTEGER NOT NULL,
  currency           TEXT NOT NULL,
  status             TEXT NOT NULL CHECK (status IN ('reserved','redeemed','released')),
  payment_intent_id  TEXT UNIQUE,
  invoice_id         TEXT,
  reserved_at        TEXT NOT NULL,
  resolved_at        TEXT,
  release_reason     TEXT,
  released_by        TEXT
);
CREATE INDEX IF NOT EXISTS idx_dcr_model_code_status ON discount_code_redemption(pricing_model_id, code, status);
CREATE INDEX IF NOT EXISTS idx_dcr_intent ON discount_code_redemption(payment_intent_id);
CREATE INDEX IF NOT EXISTS idx_dcr_company ON discount_code_redemption(company_id, status);

CREATE TABLE IF NOT EXISTS company_referral_earning_closure (
  id            TEXT PRIMARY KEY NOT NULL,
  earning_id    TEXT NOT NULL UNIQUE,
  reason_code   TEXT NOT NULL CHECK (reason_code IN ('refunded','invoice_voided','admin_closed')),
  reason        TEXT NOT NULL,
  actor         TEXT NOT NULL,
  created_at    TEXT NOT NULL
);
