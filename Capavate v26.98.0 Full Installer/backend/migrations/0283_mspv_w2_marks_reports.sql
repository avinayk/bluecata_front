-- MSPV Wave 2 G2. WAVE2_DDL.md 3.8, with CHAIN and NO_DELETE expanded.
CREATE TABLE IF NOT EXISTS vehicle_report_forward (
  id TEXT PRIMARY KEY CHECK (id = 'vrf_' || printf('%012d', seq)),
  seq INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id TEXT NOT NULL,
  report_id TEXT NOT NULL,
  forwarded_by TEXT NOT NULL,
  forwarded_at TEXT NOT NULL CHECK (forwarded_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  recipients_json TEXT NOT NULL CHECK (json_valid(recipients_json)),
  consent_check_json TEXT NOT NULL CHECK (json_valid(consent_check_json)),
  issuer_permission_ref TEXT NOT NULL,
  changed_at TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_vrf_spv ON vehicle_report_forward (spv_id, seq);
DROP TRIGGER IF EXISTS trg_vehicle_report_forward_no_update;
CREATE TRIGGER trg_vehicle_report_forward_no_update BEFORE UPDATE ON vehicle_report_forward
BEGIN SELECT RAISE(ABORT, 'VEHICLE_REPORT_FORWARD_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_report_forward_no_delete;
CREATE TRIGGER trg_vehicle_report_forward_no_delete BEFORE DELETE ON vehicle_report_forward
BEGIN SELECT RAISE(ABORT, 'VEHICLE_REPORT_FORWARD_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_report_forward_fork;
CREATE TRIGGER trg_vehicle_report_forward_fork BEFORE INSERT ON vehicle_report_forward
WHEN NOT EXISTS (SELECT 1 FROM vehicle_report_forward WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_report_forward ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_REPORT_FORWARD_FORK'); END;

CREATE TABLE IF NOT EXISTS vehicle_update_draft (
  id TEXT PRIMARY KEY,
  spv_id TEXT NOT NULL,
  period TEXT NOT NULL CHECK (period GLOB '[0-9][0-9][0-9][0-9]-H[12]' OR period GLOB '[0-9][0-9][0-9][0-9]-Q[1-4]'),
  as_of TEXT NOT NULL CHECK (as_of GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  body_json TEXT NOT NULL CHECK (json_valid(body_json)),
  nav_transcript_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('draft','issued')),
  issued_at TEXT CHECK (issued_at IS NULL OR issued_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  document_instance_id TEXT,
  render_mode TEXT CHECK (render_mode IS NULL OR render_mode IN ('template','summary_fallback')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  updated_at TEXT NOT NULL CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  UNIQUE (spv_id, period),
  CHECK (status = 'draft' OR nav_transcript_id IS NOT NULL)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_update_draft_no_delete;
CREATE TRIGGER trg_vehicle_update_draft_no_delete BEFORE DELETE ON vehicle_update_draft
BEGIN SELECT RAISE(ABORT, 'VEHICLE_UPDATE_DRAFT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_update_draft_issued_frozen;
CREATE TRIGGER trg_vehicle_update_draft_issued_frozen BEFORE UPDATE ON vehicle_update_draft
WHEN OLD.status = 'issued' AND (NEW.body_json IS NOT OLD.body_json OR NEW.status IS NOT OLD.status OR NEW.as_of IS NOT OLD.as_of)
BEGIN SELECT RAISE(ABORT, 'VEHICLE_UPDATE_ALREADY_ISSUED'); END;

ALTER TABLE valuation_mark_override ADD COLUMN approval_policy_snapshot TEXT CHECK (approval_policy_snapshot IS NULL OR json_valid(approval_policy_snapshot));
ALTER TABLE reports ADD COLUMN vehicle_forward_permitted INTEGER NOT NULL DEFAULT 0 CHECK (vehicle_forward_permitted IN (0,1));
ALTER TABLE spv ADD COLUMN mark_approval_policy TEXT CHECK (mark_approval_policy IS NULL OR mark_approval_policy IN ('gp_approves','second_partner_approves','platform_default'));

CREATE TABLE IF NOT EXISTS vehicle_mark_policy_change (
  id TEXT PRIMARY KEY CHECK (id = 'vmp_' || printf('%012d', seq)),
  seq INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  spv_id TEXT NOT NULL,
  from_policy TEXT CHECK (from_policy IS NULL OR from_policy IN ('gp_approves','second_partner_approves','platform_default')),
  to_policy TEXT NOT NULL CHECK (to_policy IN ('gp_approves','second_partner_approves','platform_default')),
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('partner_user','admin','system')),
  actor_id TEXT NOT NULL,
  effective_at TEXT NOT NULL CHECK (effective_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_at TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_vmp_spv ON vehicle_mark_policy_change (spv_id, seq);
DROP TRIGGER IF EXISTS trg_vehicle_mark_policy_change_no_update;
CREATE TRIGGER trg_vehicle_mark_policy_change_no_update BEFORE UPDATE ON vehicle_mark_policy_change
BEGIN SELECT RAISE(ABORT, 'VEHICLE_MARK_POLICY_CHANGE_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_mark_policy_change_no_delete;
CREATE TRIGGER trg_vehicle_mark_policy_change_no_delete BEFORE DELETE ON vehicle_mark_policy_change
BEGIN SELECT RAISE(ABORT, 'VEHICLE_MARK_POLICY_CHANGE_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_mark_policy_change_fork;
CREATE TRIGGER trg_vehicle_mark_policy_change_fork BEFORE INSERT ON vehicle_mark_policy_change
WHEN NOT EXISTS (SELECT 1 FROM vehicle_mark_policy_change WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_mark_policy_change ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_MARK_POLICY_CHANGE_FORK'); END;
