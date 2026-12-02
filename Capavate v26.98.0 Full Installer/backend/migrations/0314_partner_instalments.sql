-- 0314 · Pricing schedules, intake partner billing (release 26.91.0), Group A · the instalments of a whole-term
-- sponsorship obligation and their history (WN_INTERFACES version 1.2, N-1 to N-3, A-WN-1). An instalment is the
-- invoiceable part of one obligation for one service period; nothing here moves money. Mirrored byte-identical in
-- server/db/migrations/. Additive only; every statement is idempotent (CREATE ... IF NOT EXISTS, DROP TRIGGER IF
-- EXISTS before CREATE TRIGGER). Every table is STRICT and every instant is a UTC millisecond instant. Parent:
-- partner_sponsorship_obligation (0307); partner_integration_activity (0305) for the activity row of an admin move.
CREATE TABLE IF NOT EXISTS partner_sponsorship_instalment (
  id TEXT PRIMARY KEY NOT NULL,
  obligation_id TEXT NOT NULL REFERENCES partner_sponsorship_obligation(id),
  sequence INTEGER NOT NULL CHECK (sequence >= 1),
  instalment_count INTEGER NOT NULL CHECK (instalment_count BETWEEN 1 AND 36),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL CHECK (length(currency)=3 AND currency=upper(currency)),
  service_from TEXT NOT NULL, service_to TEXT NOT NULL,
  due_at TEXT NOT NULL,
  schedule_basis TEXT NOT NULL CHECK (schedule_basis IN
    ('monthly_arrears','annual_advance','policy_missing','amount_below_months','whole_term_at_install')),
  state TEXT NOT NULL CHECK (state IN ('pending','invoiced','paid','written_off')),
  invoice_reference TEXT, invoiced_at TEXT, invoiced_by TEXT,
  paid_reference TEXT, paid_at TEXT, paid_by TEXT,
  written_off_reason TEXT, written_off_at TEXT, written_off_by TEXT,
  created_at TEXT NOT NULL, created_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (obligation_id, sequence),
  CHECK (sequence <= instalment_count),
  CHECK (service_to > service_from),
  CHECK (state <> 'invoiced' OR (invoice_reference IS NOT NULL AND invoiced_at IS NOT NULL AND invoiced_by IS NOT NULL)),
  CHECK (state <> 'paid' OR (invoice_reference IS NOT NULL AND invoiced_at IS NOT NULL AND invoiced_by IS NOT NULL
    AND paid_reference IS NOT NULL AND paid_at IS NOT NULL AND paid_by IS NOT NULL)),
  CHECK (state <> 'written_off' OR (written_off_reason IS NOT NULL AND length(trim(written_off_reason)) > 0
    AND written_off_at IS NOT NULL AND written_off_by IS NOT NULL)),
  CHECK (state = 'written_off' OR (written_off_reason IS NULL AND written_off_at IS NULL AND written_off_by IS NULL)),
  CHECK (state = 'paid' OR (paid_reference IS NULL AND paid_at IS NULL AND paid_by IS NULL)),
  CHECK (created_at GLOB '????-??-??T??:??:??.???Z' AND updated_at GLOB '????-??-??T??:??:??.???Z'
    AND service_from GLOB '????-??-??T??:??:??.???Z' AND service_to GLOB '????-??-??T??:??:??.???Z'
    AND due_at GLOB '????-??-??T??:??:??.???Z'
    AND (invoiced_at IS NULL OR invoiced_at GLOB '????-??-??T??:??:??.???Z')
    AND (paid_at IS NULL OR paid_at GLOB '????-??-??T??:??:??.???Z')
    AND (written_off_at IS NULL OR written_off_at GLOB '????-??-??T??:??:??.???Z'))
) STRICT;
CREATE INDEX IF NOT EXISTS idx_partner_instalment_obligation ON partner_sponsorship_instalment(obligation_id, sequence);
CREATE INDEX IF NOT EXISTS idx_partner_instalment_due ON partner_sponsorship_instalment(currency, due_at, state);
CREATE INDEX IF NOT EXISTS idx_partner_instalment_paid ON partner_sponsorship_instalment(paid_at) WHERE paid_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_partner_instalment_written_off ON partner_sponsorship_instalment(written_off_at) WHERE written_off_at IS NOT NULL;
-- An instalment is in the currency of its obligation, and its period lies inside the obligation's service period.
DROP TRIGGER IF EXISTS partner_instalment_matches_obligation;
CREATE TRIGGER partner_instalment_matches_obligation BEFORE INSERT ON partner_sponsorship_instalment
WHEN NOT EXISTS (SELECT 1 FROM partner_sponsorship_obligation o WHERE o.id=NEW.obligation_id AND o.currency=NEW.currency
  AND NEW.service_from >= o.service_start_at AND NEW.service_to <= o.service_end_at)
BEGIN SELECT RAISE(ABORT,'PARTNER_INSTALMENT_OBLIGATION_MISMATCH'); END;
DROP TRIGGER IF EXISTS partner_instalment_no_delete;
CREATE TRIGGER partner_instalment_no_delete BEFORE DELETE ON partner_sponsorship_instalment
BEGIN SELECT RAISE(ABORT,'PARTNER_INSTALMENT_NO_DELETE'); END;
-- pending -> invoiced -> paid; pending or invoiced -> written_off; nothing else.
DROP TRIGGER IF EXISTS partner_instalment_state_forward;
CREATE TRIGGER partner_instalment_state_forward BEFORE UPDATE OF state ON partner_sponsorship_instalment
WHEN NEW.state IS NOT OLD.state AND NOT (
     (OLD.state='pending' AND NEW.state IN ('invoiced','written_off'))
  OR (OLD.state='invoiced' AND NEW.state IN ('paid','written_off')))
BEGIN SELECT RAISE(ABORT,'PARTNER_INSTALMENT_STATE_REVERSED'); END;
DROP TRIGGER IF EXISTS partner_instalment_terms_immutable;
CREATE TRIGGER partner_instalment_terms_immutable BEFORE UPDATE ON partner_sponsorship_instalment
WHEN NEW.id IS NOT OLD.id OR NEW.obligation_id IS NOT OLD.obligation_id OR NEW.sequence IS NOT OLD.sequence
  OR NEW.instalment_count IS NOT OLD.instalment_count
  OR NEW.amount_minor IS NOT OLD.amount_minor OR NEW.currency IS NOT OLD.currency
  OR NEW.service_from IS NOT OLD.service_from OR NEW.service_to IS NOT OLD.service_to OR NEW.due_at IS NOT OLD.due_at
  OR NEW.schedule_basis IS NOT OLD.schedule_basis
  OR NEW.created_at IS NOT OLD.created_at OR NEW.created_by IS NOT OLD.created_by
  OR (OLD.invoiced_at IS NOT NULL AND (NEW.invoiced_at IS NOT OLD.invoiced_at OR NEW.invoice_reference IS NOT OLD.invoice_reference
      OR NEW.invoiced_by IS NOT OLD.invoiced_by))
  OR (OLD.paid_at IS NOT NULL AND (NEW.paid_at IS NOT OLD.paid_at OR NEW.paid_reference IS NOT OLD.paid_reference
      OR NEW.paid_by IS NOT OLD.paid_by))
  OR (OLD.written_off_at IS NOT NULL AND (NEW.written_off_at IS NOT OLD.written_off_at
      OR NEW.written_off_reason IS NOT OLD.written_off_reason OR NEW.written_off_by IS NOT OLD.written_off_by))
BEGIN SELECT RAISE(ABORT,'PARTNER_INSTALMENT_TERMS_IMMUTABLE'); END;
CREATE TABLE IF NOT EXISTS partner_sponsorship_instalment_history (
  id TEXT PRIMARY KEY NOT NULL,
  instalment_id TEXT NOT NULL REFERENCES partner_sponsorship_instalment(id),
  obligation_id TEXT NOT NULL REFERENCES partner_sponsorship_obligation(id),
  from_state TEXT CHECK (from_state IS NULL OR from_state IN ('pending','invoiced','paid','written_off')),
  to_state TEXT NOT NULL CHECK (to_state IN ('pending','invoiced','paid','written_off')),
  reference TEXT, reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  actor_id TEXT NOT NULL CHECK (length(trim(actor_id)) > 0),
  activity_id TEXT REFERENCES partner_integration_activity(id),
  created_at TEXT NOT NULL CHECK (created_at GLOB '????-??-??T??:??:??.???Z')
) STRICT;
CREATE INDEX IF NOT EXISTS idx_partner_instalment_history_instalment ON partner_sponsorship_instalment_history(instalment_id, created_at);
CREATE INDEX IF NOT EXISTS idx_partner_instalment_history_activity ON partner_sponsorship_instalment_history(activity_id) WHERE activity_id IS NOT NULL;
DROP TRIGGER IF EXISTS partner_instalment_history_no_update;
CREATE TRIGGER partner_instalment_history_no_update BEFORE UPDATE ON partner_sponsorship_instalment_history
BEGIN SELECT RAISE(ABORT,'PARTNER_INSTALMENT_HISTORY_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS partner_instalment_history_no_delete;
CREATE TRIGGER partner_instalment_history_no_delete BEFORE DELETE ON partner_sponsorship_instalment_history
BEGIN SELECT RAISE(ABORT,'PARTNER_INSTALMENT_HISTORY_NO_DELETE'); END;
