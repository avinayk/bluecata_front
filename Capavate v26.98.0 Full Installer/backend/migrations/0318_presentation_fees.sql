-- 0318_presentation_fees.sql
-- Release v26.92.0 — Collective company presentation fees:
--   0. collective_presentation_cutover: durable idempotency and fee-history audit table
--      for one-time cutover updates (purpose backfill, administrative fee confirmation flag,
--      company application fee_regime classification, and status move to payment_pending).
--   1. collective_application_fee_charge: purpose ('application' | 'administrative' | 'legacy_personal'),
--      received_after, subject-store backfill (personal and waitlist stores -> 'legacy_personal',
--      company applications -> 'administrative'), and index idx_cafc_application_purpose.
--   2. collective_application_fee_config & platform_fees: needs_confirmation flag set to 1 on id='default',
--      new config row id='application' at 0 ('not set') and mirror key collective_presentation_application_fee
--      at 0, both stamped 'installer:v26.92.0'.
--   3. founder_collective_applications: payment_expires_at, withdrawn_at, source_promotion_id, fee_regime
--      ('two_fees' | 'pre_fees' | 'pre_fees_hold'), classification of existing accepted/rejected rows
--      (accepted without a listed directory row and with an administrative charge attempt -> 'pre_fees_hold',
--      other accepted/rejected -> 'pre_fees'), move of existing in-review rows to 'payment_pending' with
--      NULL payment_expires_at, and index idx_fca_payment_expires.
-- Mirrored byte-identical in server/db/migrations/0318_presentation_fees.sql.

-- 0. Durable cutover marker and per-application fee-history note table.
CREATE TABLE IF NOT EXISTS collective_presentation_cutover (
  id INTEGER PRIMARY KEY,
  step TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  from_value TEXT NULL,
  to_value TEXT NULL,
  installer TEXT NOT NULL,
  at TEXT NOT NULL,
  UNIQUE(step, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_cpc_subject_at
  ON collective_presentation_cutover(subject_id, at);

-- 1. Charge purpose, late-receipt marker, subject-store backfill, and lookup index.
ALTER TABLE collective_application_fee_charge
  ADD COLUMN purpose TEXT NOT NULL DEFAULT 'administrative'
    CHECK (purpose IN ('application','administrative','legacy_personal'));

ALTER TABLE collective_application_fee_charge
  ADD COLUMN received_after TEXT;

UPDATE collective_application_fee_charge
   SET purpose = 'legacy_personal'
 WHERE NOT EXISTS (
   SELECT 1 FROM collective_presentation_cutover cpc
    WHERE cpc.step = 'purpose_backfill' AND cpc.subject_id = 'batch'
 )
   AND purpose <> 'application'
   AND (
     EXISTS (
       SELECT 1 FROM collective_apps ca
        WHERE ca.id = CASE
          WHEN instr(collective_application_fee_charge.application_id, ':retry') > 0
          THEN substr(collective_application_fee_charge.application_id, 1, instr(collective_application_fee_charge.application_id, ':retry') - 1)
          ELSE collective_application_fee_charge.application_id
        END
     )
     OR EXISTS (
       SELECT 1 FROM collective_waitlist cw
        WHERE cw.id = CASE
          WHEN instr(collective_application_fee_charge.application_id, ':retry') > 0
          THEN substr(collective_application_fee_charge.application_id, 1, instr(collective_application_fee_charge.application_id, ':retry') - 1)
          ELSE collective_application_fee_charge.application_id
        END
     )
     OR (
       (substr(collective_application_fee_charge.application_id, 1, 4) = 'app_'
        OR substr(collective_application_fee_charge.application_id, 1, 3) = 'wl_')
       AND NOT EXISTS (
         SELECT 1 FROM founder_collective_applications fca
          WHERE fca.id = CASE
            WHEN instr(collective_application_fee_charge.application_id, ':retry') > 0
            THEN substr(collective_application_fee_charge.application_id, 1, instr(collective_application_fee_charge.application_id, ':retry') - 1)
            ELSE collective_application_fee_charge.application_id
          END
       )
     )
   );

UPDATE collective_application_fee_charge
   SET purpose = 'administrative'
 WHERE NOT EXISTS (
   SELECT 1 FROM collective_presentation_cutover cpc
    WHERE cpc.step = 'purpose_backfill' AND cpc.subject_id = 'batch'
 )
   AND purpose <> 'application'
   AND (
     EXISTS (
       SELECT 1 FROM founder_collective_applications fca
        WHERE fca.id = CASE
          WHEN instr(collective_application_fee_charge.application_id, ':retry') > 0
          THEN substr(collective_application_fee_charge.application_id, 1, instr(collective_application_fee_charge.application_id, ':retry') - 1)
          ELSE collective_application_fee_charge.application_id
        END
     )
     OR (
       substr(collective_application_fee_charge.application_id, 1, 5) = 'capp_'
       AND NOT EXISTS (
         SELECT 1 FROM collective_apps ca
          WHERE ca.id = CASE
            WHEN instr(collective_application_fee_charge.application_id, ':retry') > 0
            THEN substr(collective_application_fee_charge.application_id, 1, instr(collective_application_fee_charge.application_id, ':retry') - 1)
            ELSE collective_application_fee_charge.application_id
          END
       )
       AND NOT EXISTS (
         SELECT 1 FROM collective_waitlist cw
          WHERE cw.id = CASE
            WHEN instr(collective_application_fee_charge.application_id, ':retry') > 0
            THEN substr(collective_application_fee_charge.application_id, 1, instr(collective_application_fee_charge.application_id, ':retry') - 1)
            ELSE collective_application_fee_charge.application_id
          END
       )
     )
   );

INSERT OR IGNORE INTO collective_presentation_cutover
  (step, subject_id, from_value, to_value, installer, at)
VALUES
  ('purpose_backfill', 'batch', 'administrative', 'subject_store_classified', 'installer:v26.92.0', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

CREATE INDEX IF NOT EXISTS idx_cafc_application_purpose
  ON collective_application_fee_charge(application_id, purpose);

-- 2. Confirmation flag on relabelled administrative fee row ('default'), plus new 'application' config row and mirror key.
ALTER TABLE collective_application_fee_config
  ADD COLUMN needs_confirmation INTEGER NOT NULL DEFAULT 0;

UPDATE collective_application_fee_config
   SET needs_confirmation = 1
 WHERE id = 'default'
   AND NOT EXISTS (
     SELECT 1 FROM collective_presentation_cutover cpc
      WHERE cpc.step = 'needs_confirmation_default' AND cpc.subject_id = 'default'
   );

INSERT OR IGNORE INTO collective_presentation_cutover
  (step, subject_id, from_value, to_value, installer, at)
VALUES
  ('needs_confirmation_default', 'default', '0', '1', 'installer:v26.92.0', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

INSERT OR IGNORE INTO collective_application_fee_config
  (id, amount_minor, currency, updated_at, updated_by, needs_confirmation)
VALUES
  ('application', 0, 'USD', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'installer:v26.92.0', 0);

INSERT OR IGNORE INTO platform_fees
  (key, amount_minor, currency, updated_at, updated_by_user_id)
VALUES
  ('collective_presentation_application_fee', 0, 'USD', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'installer:v26.92.0');

-- 3. Company application lifecycle columns, fee_regime classification, status move, and expiry sweep index.
ALTER TABLE founder_collective_applications
  ADD COLUMN payment_expires_at TEXT;

ALTER TABLE founder_collective_applications
  ADD COLUMN withdrawn_at TEXT;

ALTER TABLE founder_collective_applications
  ADD COLUMN source_promotion_id TEXT;

ALTER TABLE founder_collective_applications
  ADD COLUMN fee_regime TEXT NOT NULL DEFAULT 'two_fees'
    CHECK (fee_regime IN ('two_fees','pre_fees','pre_fees_hold'));

INSERT OR IGNORE INTO collective_presentation_cutover
  (step, subject_id, from_value, to_value, installer, at)
SELECT
  'fee_regime_classify',
  fca.id,
  fca.fee_regime,
  CASE
    WHEN fca.status = 'accepted'
     AND NOT EXISTS (
       SELECT 1 FROM collective_directory_listings cdl
        WHERE cdl.company_id = fca.company_id
          AND cdl.status = 'listed'
     )
     AND EXISTS (
       SELECT 1 FROM collective_application_fee_charge c
        WHERE (
          c.application_id = fca.id
          OR substr(c.application_id, 1, length(fca.id) + 6) = fca.id || ':retry'
        )
          AND c.purpose = 'administrative'
     )
    THEN 'pre_fees_hold'
    ELSE 'pre_fees'
  END,
  'installer:v26.92.0',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM founder_collective_applications fca
WHERE NOT EXISTS (
  SELECT 1 FROM collective_presentation_cutover cpc
   WHERE cpc.step = 'fee_regime_cutover' AND cpc.subject_id = 'batch'
)
  AND fca.status IN ('accepted', 'rejected')
  AND NOT EXISTS (
    SELECT 1 FROM collective_application_fee_charge c
     WHERE (
       c.application_id = fca.id
       OR substr(c.application_id, 1, length(fca.id) + 6) = fca.id || ':retry'
     )
       AND c.purpose = 'application'
  );

UPDATE founder_collective_applications
   SET fee_regime = CASE
     WHEN status = 'accepted'
      AND NOT EXISTS (
        SELECT 1 FROM collective_directory_listings cdl
         WHERE cdl.company_id = founder_collective_applications.company_id
           AND cdl.status = 'listed'
      )
      AND EXISTS (
        SELECT 1 FROM collective_application_fee_charge c
         WHERE (
           c.application_id = founder_collective_applications.id
           OR substr(c.application_id, 1, length(founder_collective_applications.id) + 6) = founder_collective_applications.id || ':retry'
         )
           AND c.purpose = 'administrative'
      )
     THEN 'pre_fees_hold'
     ELSE 'pre_fees'
   END
 WHERE NOT EXISTS (
   SELECT 1 FROM collective_presentation_cutover cpc
    WHERE cpc.step = 'fee_regime_cutover' AND cpc.subject_id = 'batch'
 )
   AND status IN ('accepted', 'rejected')
   AND NOT EXISTS (
     SELECT 1 FROM collective_application_fee_charge c
      WHERE (
        c.application_id = founder_collective_applications.id
        OR substr(c.application_id, 1, length(founder_collective_applications.id) + 6) = founder_collective_applications.id || ':retry'
      )
        AND c.purpose = 'application'
   );

INSERT OR IGNORE INTO collective_presentation_cutover
  (step, subject_id, from_value, to_value, installer, at)
VALUES
  ('fee_regime_cutover', 'batch', NULL, 'completed', 'installer:v26.92.0', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

INSERT OR IGNORE INTO collective_presentation_cutover
  (step, subject_id, from_value, to_value, installer, at)
SELECT
  'status_payment_pending',
  fca.id,
  fca.status,
  'payment_pending',
  'installer:v26.92.0',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM founder_collective_applications fca
WHERE NOT EXISTS (
  SELECT 1 FROM collective_presentation_cutover cpc
   WHERE cpc.step = 'status_payment_pending_cutover' AND cpc.subject_id = 'batch'
)
  AND fca.status IN ('submitted', 'reviewing', 'invited', 'waitlisted')
  AND NOT EXISTS (
    SELECT 1 FROM collective_application_fee_charge c
     WHERE (
       c.application_id = fca.id
       OR substr(c.application_id, 1, length(fca.id) + 6) = fca.id || ':retry'
     )
       AND c.purpose = 'application'
  );

UPDATE founder_collective_applications
   SET status = 'payment_pending',
       payment_expires_at = NULL
 WHERE NOT EXISTS (
   SELECT 1 FROM collective_presentation_cutover cpc
    WHERE cpc.step = 'status_payment_pending_cutover' AND cpc.subject_id = 'batch'
 )
   AND status IN ('submitted', 'reviewing', 'invited', 'waitlisted')
   AND NOT EXISTS (
     SELECT 1 FROM collective_application_fee_charge c
      WHERE (
        c.application_id = founder_collective_applications.id
        OR substr(c.application_id, 1, length(founder_collective_applications.id) + 6) = founder_collective_applications.id || ':retry'
      )
        AND c.purpose = 'application'
   );

INSERT OR IGNORE INTO collective_presentation_cutover
  (step, subject_id, from_value, to_value, installer, at)
VALUES
  ('status_payment_pending_cutover', 'batch', NULL, 'completed', 'installer:v26.92.0', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

CREATE INDEX IF NOT EXISTS idx_fca_payment_expires
  ON founder_collective_applications(status, payment_expires_at);
