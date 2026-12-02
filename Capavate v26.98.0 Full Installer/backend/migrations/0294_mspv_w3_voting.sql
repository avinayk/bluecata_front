-- MSPV Wave 3 · 0294. Generated from mspv/preflight/wave3/WAVE3_DDL.md (approved) by mspv/tools/expand_ddl.py; do not hand-edit.

CREATE TABLE IF NOT EXISTS issuer_consent_request (
  id              TEXT PRIMARY KEY,
  company_id      TEXT NOT NULL,
  round_id        TEXT,
  category        TEXT NOT NULL CHECK (category IN ('ordinary','special')),   -- maps to threshold key ordinary_written | special
  question        TEXT NOT NULL CHECK (length(trim(question)) > 0),
  document_instance_id TEXT,                         -- must belong to the same company (CONSENT_REQUEST_DOCUMENT_SCOPE)
  opens_at        TEXT NOT NULL CHECK (opens_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  closes_at       TEXT NOT NULL CHECK (closes_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  status          TEXT NOT NULL CHECK (status IN ('open','closed','withdrawn')),
  vehicle_lines_json TEXT NOT NULL CHECK (json_valid(vehicle_lines_json)),   -- [{ spvId, outcome: vote_created|proxied|thresholds_missing|no_electorate, voteId|null }] written in the raise transaction
  created_by      TEXT NOT NULL, created_at TEXT NOT NULL,
  withdrawn_at    TEXT, withdrawn_by TEXT,
  CHECK (closes_at > opens_at)
) STRICT;
DROP TRIGGER IF EXISTS trg_issuer_consent_request_no_delete;
CREATE TRIGGER trg_issuer_consent_request_no_delete BEFORE DELETE ON issuer_consent_request
BEGIN SELECT RAISE(ABORT, 'ISSUER_CONSENT_REQUEST_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_icr_limited_update;
CREATE TRIGGER trg_icr_limited_update BEFORE UPDATE ON issuer_consent_request
WHEN NEW.company_id IS NOT OLD.company_id OR NEW.round_id IS NOT OLD.round_id OR NEW.category IS NOT OLD.category OR NEW.question IS NOT OLD.question
  OR NEW.document_instance_id IS NOT OLD.document_instance_id OR NEW.opens_at IS NOT OLD.opens_at OR NEW.closes_at IS NOT OLD.closes_at
  OR NEW.vehicle_lines_json IS NOT OLD.vehicle_lines_json OR NEW.created_by IS NOT OLD.created_by OR NEW.created_at IS NOT OLD.created_at
  OR (OLD.status <> 'open')
BEGIN SELECT RAISE(ABORT, 'ISSUER_CONSENT_REQUEST_IMMUTABLE'); END;
-- permitted: open → closed (at closes_at) or open → withdrawn (sets withdrawn_at, withdrawn_by)

ALTER TABLE spv ADD COLUMN lp_pass_through_vote INTEGER NOT NULL DEFAULT 0 CHECK (lp_pass_through_vote IN (0,1));
-- the portfolio_vote_policy CHECK (0262:13) is not widened; the pass-through is a separate flag (LD-W3-09)

CREATE TABLE IF NOT EXISTS vehicle_vote (
  id              TEXT PRIMARY KEY,
  spv_id          TEXT NOT NULL,
  consent_request_id TEXT NOT NULL REFERENCES issuer_consent_request(id),
  category        TEXT NOT NULL CHECK (category IN ('ordinary','special')),
  mode            TEXT NOT NULL CHECK (mode IN ('lp_ballot','mirror_similarly_situated','company_proxy_pending','proxied','sponsor_discretion','proxied_to_lead')),
  policy_snapshot_json TEXT NOT NULL CHECK (json_valid(policy_snapshot_json)),   -- { portfolioVotePolicy, lpPassThrough, configVersion }
  question        TEXT NOT NULL,
  threshold_json  TEXT CHECK (threshold_json IS NULL OR json_valid(threshold_json)),     -- lp_ballot only: { special_pct, ordinary_written_pct, quorum_pct } integers
  electorate_json TEXT CHECK (electorate_json IS NULL OR json_valid(electorate_json)),   -- lp_ballot only: [{ subjectKey, investorId, entityId, weightMinor }] at creation
  currency        TEXT CHECK (currency IS NULL OR length(currency) = 3),
  total_weight_minor INTEGER CHECK (total_weight_minor IS NULL OR total_weight_minor > 0),
  opens_at        TEXT, closes_at TEXT NOT NULL, closed_at TEXT,   -- opens_at NULL only while pending_open
  status          TEXT NOT NULL CHECK (status IN ('pending_open','open','closed','cast','withdrawn')),   -- pending_open: lp_ballot before the sponsor opens it
  materiality     TEXT CHECK (materiality IS NULL OR materiality IN ('non_material','material')),   -- company_proxy_pending → decided by the sponsor
  tally_json      TEXT CHECK (tally_json IS NULL OR json_valid(tally_json)),   -- { forMinor, againstMinor, abstainMinor, quorumMet, approved, rejected }
  result          TEXT CHECK (result IS NULL OR result IN ('for','against','not_met','proxied')),
  vehicle_cast    TEXT CHECK (vehicle_cast IS NULL OR vehicle_cast IN ('for','against','abstain')),   -- what the vehicle actually cast
  lead_instruction TEXT CHECK (lead_instruction IS NULL OR lead_instruction IN ('for','against','abstain')),
  authority_ref   TEXT,                              -- sponsor_discretion: the vehicle's governing clause (document instance id and clause) or counsel confirmation evidence
  opened_by       TEXT, opened_at TEXT, category_requested TEXT CHECK (category_requested IS NULL OR category_requested IN ('ordinary','special')), category_reason TEXT,   -- lp_ballot: the founder's request and the sponsor's confirmation at open
  cast_by         TEXT, cast_at TEXT, cast_reason TEXT, cast_evidence_ref TEXT,
  minute_book_entry_id TEXT,
  created_at      TEXT NOT NULL,
  UNIQUE (spv_id, consent_request_id),
  CHECK ((mode = 'lp_ballot') = (threshold_json IS NOT NULL AND electorate_json IS NOT NULL AND currency IS NOT NULL AND total_weight_minor IS NOT NULL)),
  CHECK ((status = 'cast') = (cast_by IS NOT NULL AND cast_at IS NOT NULL AND result IS NOT NULL)),
  CHECK (status <> 'cast' OR mode <> 'lp_ballot' OR (tally_json IS NOT NULL AND vehicle_cast IS NOT NULL)),
  CHECK (status <> 'cast' OR mode <> 'proxied' OR result = 'proxied'),
  CHECK (status <> 'cast' OR mode NOT IN ('mirror_similarly_situated','sponsor_discretion','proxied_to_lead') OR (cast_evidence_ref IS NOT NULL AND vehicle_cast IS NOT NULL)),
  CHECK (mode <> 'proxied_to_lead' OR status <> 'cast' OR (lead_instruction IS NOT NULL AND result = 'proxied' AND vehicle_cast = lead_instruction)),
  CHECK (mode <> 'sponsor_discretion' OR status <> 'cast' OR authority_ref IS NOT NULL),
  CHECK (mode <> 'company_proxy_pending' OR status <> 'cast'),
  CHECK (status <> 'pending_open' OR opens_at IS NULL),
  CHECK (status NOT IN ('open','cast') OR opens_at IS NOT NULL),
  CHECK (status <> 'pending_open' OR mode = 'lp_ballot'),
  CHECK (mode <> 'lp_ballot' OR (opens_at IS NULL AND opened_by IS NULL AND opened_at IS NULL AND category_requested IS NULL)
                              OR (opens_at IS NOT NULL AND opened_by IS NOT NULL AND opened_at IS NOT NULL AND category_requested IS NOT NULL)),   -- all four opening fields set together or all NULL; a ballot closed or withdrawn before opening keeps all four NULL
  CHECK (mode <> 'lp_ballot' OR opens_at IS NOT NULL OR status IN ('pending_open','closed','withdrawn')),
  CHECK (category_requested IS NULL OR NOT (category_requested = 'special' AND category = 'ordinary'))   -- never lowered below the request
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_vote_no_delete;
CREATE TRIGGER trg_vehicle_vote_no_delete BEFORE DELETE ON vehicle_vote
BEGIN SELECT RAISE(ABORT, 'VEHICLE_VOTE_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vv_limited_update;
CREATE TRIGGER trg_vv_limited_update BEFORE UPDATE ON vehicle_vote
WHEN NEW.spv_id IS NOT OLD.spv_id OR NEW.consent_request_id IS NOT OLD.consent_request_id
  OR NEW.policy_snapshot_json IS NOT OLD.policy_snapshot_json OR NEW.question IS NOT OLD.question OR NEW.threshold_json IS NOT OLD.threshold_json
  OR NEW.electorate_json IS NOT OLD.electorate_json OR NEW.currency IS NOT OLD.currency OR NEW.total_weight_minor IS NOT OLD.total_weight_minor
  OR (OLD.status <> 'pending_open' AND (NEW.opens_at IS NOT OLD.opens_at OR NEW.category IS NOT OLD.category)) OR NEW.closes_at IS NOT OLD.closes_at OR NEW.created_at IS NOT OLD.created_at
  OR (OLD.status = 'pending_open' AND NEW.status NOT IN ('pending_open','open','closed','withdrawn'))
  OR (OLD.mode <> 'company_proxy_pending' AND NEW.mode IS NOT OLD.mode)
  OR (OLD.mode = 'company_proxy_pending' AND NEW.mode NOT IN ('company_proxy_pending','proxied','sponsor_discretion'))
  OR (OLD.materiality IS NOT NULL AND NEW.materiality IS NOT OLD.materiality)
  OR OLD.status IN ('cast','withdrawn')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_VOTE_IMMUTABLE'); END;
-- permitted: pending_open → open (opens_at, opened_by, opened_at, category confirmed or raised, category_reason; lp_ballot only) or → closed/withdrawn when the request ends first (opens_at and the opening fields stay NULL; closed_at set; never cast);
-- open → closed (closed_at = closes_at, lazily on read) → cast (tally, result, vehicle_cast, authority_ref where required, cast fields set once); open or closed → withdrawn;
-- company_proxy_pending → proxied or sponsor_discretion once, with materiality set once by the sponsor; minute_book_entry_id set with the cast

CREATE TABLE IF NOT EXISTS vehicle_vote_ballot (
  id            TEXT PRIMARY KEY CHECK (id = 'vvb_' || printf('%012d', seq)),
  seq           INTEGER NOT NULL UNIQUE CHECK (seq > 0),
  vote_id         TEXT NOT NULL REFERENCES vehicle_vote(id),
  subject_key     TEXT NOT NULL,
  investor_id     TEXT NOT NULL, entity_id TEXT,
  weight_minor    INTEGER NOT NULL CHECK (weight_minor >= 0),
  choice          TEXT NOT NULL CHECK (choice IN ('for','against','abstain')),
  supersedes_id   TEXT,                              -- earlier ballot of the same subject (recast)
  cast_at         TEXT NOT NULL,
  changed_at    TEXT NOT NULL CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*'),
  changed_by    TEXT NOT NULL,
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  prev_hash     TEXT NOT NULL CHECK (length(prev_hash) = 64),
  hash          TEXT NOT NULL UNIQUE CHECK (length(hash) = 64)
) STRICT;
DROP TRIGGER IF EXISTS trg_vehicle_vote_ballot_no_update;
CREATE TRIGGER trg_vehicle_vote_ballot_no_update BEFORE UPDATE ON vehicle_vote_ballot
BEGIN SELECT RAISE(ABORT, 'VEHICLE_VOTE_BALLOT_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_vote_ballot_no_delete;
CREATE TRIGGER trg_vehicle_vote_ballot_no_delete BEFORE DELETE ON vehicle_vote_ballot
BEGIN SELECT RAISE(ABORT, 'VEHICLE_VOTE_BALLOT_NO_DELETE'); END;
DROP TRIGGER IF EXISTS trg_vehicle_vote_ballot_fork;
CREATE TRIGGER trg_vehicle_vote_ballot_fork BEFORE INSERT ON vehicle_vote_ballot
WHEN NOT EXISTS (SELECT 1 FROM vehicle_vote_ballot WHERE id = NEW.id)
  AND NEW.prev_hash IS NOT COALESCE((SELECT hash FROM vehicle_vote_ballot ORDER BY seq DESC LIMIT 1),
    '0000000000000000000000000000000000000000000000000000000000000000')
BEGIN SELECT RAISE(ABORT, 'VEHICLE_VOTE_BALLOT_FORK'); END;
CREATE INDEX IF NOT EXISTS idx_vvb_vote ON vehicle_vote_ballot (vote_id, subject_key, seq);

-- no outbox event kind and no minute_book_entry kind are added (LD-W3-09): the minute book entry uses kind 'other' with source_ref 'vehicle_vote:<id>' (the TypeScript union gains 'other')
