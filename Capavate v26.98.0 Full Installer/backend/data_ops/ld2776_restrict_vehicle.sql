-- LD2776 · D-4 — OPTIONAL one-off data operation: RESTRICT LP discovery on ONE
-- existing vehicle (SPV or Fund) that was created before v26.75.0.
--
-- Background. From v26.75.0 every vehicle carries a creation-time setting
-- `spv.lp_discovery` ∈ {'open','restricted'} (migration 0249). Migration 0249
-- defaults EVERY existing vehicle to 'open' (the owner's 27 Oct 2026 ruling:
-- fellow LPs may discover and message each other unless the sponsor restricts
-- it). The setting is creation-only in the product — there is no screen or API
-- to change it afterwards — so the ONLY way to restrict a pre-existing vehicle
-- is this operation, run by the installer at the sponsor's request.
--
-- ONE DIRECTION ONLY. This file restricts. There is deliberately NO re-open
-- operation: re-opening a restricted vehicle would change what its LPs can see
-- after creation, which is exactly what the creation-only rule refuses
-- (owner decision D-14 if an ops-only re-open is ever wanted).
--
-- What it does NOT touch: positions, commitments, amounts, the vehicle's
-- revision hash (`lp_discovery` is outside the hashed payload by design) and
-- the audit chain (nothing is inserted into `audit_log`; this file plus the
-- install log is the record of the operation).
--
-- Run ORDER (per START_HERE): stop the app → migrate (0248, 0249, 0250) → THIS FILE
-- → start the app. Enforcement (the fellow-LP block, the vehicle channel
-- authority) reads spv.lp_discovery on every request, so the restriction
-- HOLDS immediately; the hydrated vehicle card ("Investor discovery: Open")
-- and /api/me/spv-positions.lpDiscovery are refreshed at start-up only. If
-- this file is applied with the app running, restart the service afterwards
-- so the displayed state matches the enforced one.
--
-- USAGE (the vehicle id is a NAMED PARAMETER used by every statement below):
--
--   sqlite3 -bail <db> \
--     ".param set :spv_id 'spv_xxxxxxxxxxxxxxxx'" \
--     ".read data_ops/ld2776_restrict_vehicle.sql"
--
-- Find the id first:
--   sqlite3 <db> "SELECT id, name, spv_type, sponsor_partner_id, lp_discovery FROM spv ORDER BY created_at;"
--
-- DRY RUN FIRST (W2 review — Sol R2-07 dry-run separation): run the SAME file with
-- `-readonly`. The temp guard table and the read-backs run; the write stops at
-- `BEGIN IMMEDIATE` with "attempt to write a readonly database" and NOTHING changes:
--     sqlite3 -bail -readonly <db> ".param set :spv_id 'spv_…'" ".read data_ops/ld2776_restrict_vehicle.sql"
-- Paste the printed target row to the owner; then run without `-readonly` to apply.
--
-- FAIL-CLOSED GUARDS (W1 R2 closure — Sol R2-07 / Opus N5). sqlite3 binds an
-- unset parameter as NULL and would otherwise "succeed" by changing nothing;
-- step 1 therefore INSERTs into a temp table whose CHECK constraints refuse
-- (a) a missing parameter and (b) an id that matches no vehicle, so the run
-- STOPS with "CHECK constraint failed" before anything is updated. Always run
-- with `-bail` so a failed guard ends the script.

-- 0) The column must exist (migration 0249 applied). This SELECT fails loudly otherwise.
SELECT 'column present' AS check_0, COUNT(*) AS vehicles, SUM(COALESCE(lp_discovery, '') <> 'open') AS already_restricted FROM spv;

-- 1) GUARD — the parameter is set AND names exactly one vehicle (else: CHECK constraint failed → stop).
CREATE TEMP TABLE ld2776_guard (
  param_set INTEGER NOT NULL CHECK (param_set = 1),      -- :spv_id must be bound (not NULL / empty)
  matched   INTEGER NOT NULL CHECK (matched = 1)         -- exactly one spv row with that id
);
INSERT INTO ld2776_guard (param_set, matched)
SELECT (:spv_id IS NOT NULL AND TRIM(COALESCE(:spv_id, '')) <> ''),
       (SELECT COUNT(*) FROM spv WHERE id = :spv_id);

-- 2) The target — the intended vehicle (read it back before applying).
SELECT id, name, spv_type, sponsor_partner_id, status, lp_discovery, created_at
FROM spv
WHERE id = :spv_id;

-- 3) APPLY (idempotent: a vehicle that is already restricted is left alone and reported as such).
BEGIN IMMEDIATE;
UPDATE spv SET lp_discovery = 'restricted' WHERE id = :spv_id AND lp_discovery = 'open';
SELECT CASE WHEN changes() = 1 THEN 'OK — vehicle restricted'
            WHEN (SELECT lp_discovery FROM spv WHERE id = :spv_id) = 'restricted' THEN 'ALREADY RESTRICTED — nothing changed'
            ELSE 'NO ROW CHANGED — unexpected lp_discovery value (inspect step 2)' END AS result;
COMMIT;

-- 4) VERIFY — the vehicle now reads 'restricted'; the rest of the table is unchanged.
SELECT id, name, lp_discovery FROM spv WHERE id = :spv_id;
SELECT lp_discovery, COUNT(*) AS n FROM spv GROUP BY lp_discovery;
DROP TABLE ld2776_guard;
