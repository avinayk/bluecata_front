-- 0317 · Intake partner billing (release 26.91.0), Group C · partner referral discount binding and auto-applied
-- redemption provenance. Mirrored byte-identical in server/db/migrations/. Additive only; every statement is
-- idempotent; STRICT table; UTC millisecond instants; no delete; immutable identity and one-way close.

ALTER TABLE discount_code_redemption ADD COLUMN auto_applied_binding_id TEXT;

CREATE TABLE IF NOT EXISTS intake_partner_referral_discount (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  intake_partner_id TEXT NOT NULL REFERENCES intake_partner(id),
  pricing_model_id TEXT NOT NULL CHECK (length(trim(pricing_model_id)) > 0),
  code TEXT NOT NULL CHECK (length(trim(code)) BETWEEN 1 AND 64 AND code = upper(trim(code))),
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL CHECK (length(trim(created_by)) > 0),
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  closed_at TEXT,
  closed_by TEXT,
  closed_reason TEXT,
  CHECK (
    (closed_at IS NULL AND closed_by IS NULL AND closed_reason IS NULL)
    OR (closed_at IS NOT NULL AND closed_by IS NOT NULL AND length(trim(closed_by)) > 0
        AND closed_reason IS NOT NULL AND length(trim(closed_reason)) > 0)
  ),
  CHECK (
    created_at GLOB '????-??-??T??:??:??.???Z'
    AND (closed_at IS NULL OR closed_at GLOB '????-??-??T??:??:??.???Z')
  )
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_referral_discount_open
  ON intake_partner_referral_discount(intake_partner_id) WHERE closed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_partner_referral_discount_partner
  ON intake_partner_referral_discount(intake_partner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_partner_referral_discount_code
  ON intake_partner_referral_discount(code);

DROP TRIGGER IF EXISTS partner_referral_discount_no_delete;
CREATE TRIGGER partner_referral_discount_no_delete BEFORE DELETE ON intake_partner_referral_discount
BEGIN SELECT RAISE(ABORT,'PARTNER_REFERRAL_DISCOUNT_NO_DELETE'); END;

DROP TRIGGER IF EXISTS partner_referral_discount_immutable;
CREATE TRIGGER partner_referral_discount_immutable BEFORE UPDATE ON intake_partner_referral_discount
WHEN NEW.id IS NOT OLD.id OR NEW.intake_partner_id IS NOT OLD.intake_partner_id
  OR NEW.pricing_model_id IS NOT OLD.pricing_model_id OR NEW.code IS NOT OLD.code
  OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
  OR NEW.reason IS NOT OLD.reason
  OR (OLD.closed_at IS NOT NULL AND (NEW.closed_at IS NOT OLD.closed_at OR NEW.closed_by IS NOT OLD.closed_by OR NEW.closed_reason IS NOT OLD.closed_reason))
BEGIN SELECT RAISE(ABORT,'PARTNER_REFERRAL_DISCOUNT_IMMUTABLE'); END;
