-- Collective money is recorded per intent without changing the membership hash.
ALTER TABLE collective_memberships_billing ADD COLUMN package_id TEXT;
ALTER TABLE collective_memberships_billing ADD COLUMN amount_minor INTEGER;
ALTER TABLE collective_memberships_billing ADD COLUMN currency TEXT;
ALTER TABLE collective_memberships_billing ADD COLUMN last_intent_id TEXT;
ALTER TABLE collective_payment_entries ADD COLUMN payment_reference TEXT;

CREATE TABLE IF NOT EXISTS collective_renewal_blocks (
  id TEXT PRIMARY KEY NOT NULL,
  billing_row_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason = 'renewal_blocked_no_package'),
  at TEXT NOT NULL,
  cycle_anchor TEXT NOT NULL,
  package_id TEXT NOT NULL,
  UNIQUE (billing_row_id, cycle_anchor, package_id)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_collective_renewal_blocks_billing ON collective_renewal_blocks(billing_row_id, at);
CREATE TRIGGER IF NOT EXISTS collective_renewal_blocks_no_update
BEFORE UPDATE ON collective_renewal_blocks BEGIN
  SELECT RAISE(ABORT, 'collective_renewal_blocks is append only');
END;
CREATE TRIGGER IF NOT EXISTS collective_renewal_blocks_no_delete
BEFORE DELETE ON collective_renewal_blocks BEGIN
  SELECT RAISE(ABORT, 'collective_renewal_blocks is append only');
END;
