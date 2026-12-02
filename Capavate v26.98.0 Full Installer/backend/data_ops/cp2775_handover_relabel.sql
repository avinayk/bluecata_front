-- CP2775 · C-10 (W3 review Opus H2 / R2 N1) — one-off data operation: relabel
-- legacy hand-over rows whose `initiator_party` says 'founder' but which were
-- written by a partner seat. Before v26.74.0 the partner route took the party
-- from the request body, so every row created from the partner screen could
-- carry either label; no founder-initiation route has ever existed.
--
-- The server no longer trusts the label (it derives the initiating side from
-- `initiated_by` against the partner's seats, and treats a NULL `initiated_by`
-- as the partner's request), and the founder door lists EVERY open hand-over.
-- This operation is therefore a RECORD CORRECTION, not an access fix.
-- Run AFTER v26.74.0 is installed, with:  sqlite3 -bail <db> < this file
--
-- The event row satisfies migration 0183 (`actor_id` NOT NULL, per-engagement
-- `seq` NOT NULL > 0). Everything runs in ONE transaction, so with -bail a
-- failure leaves nothing half-applied.

-- 1) DRY RUN — list the rows that would change. Expect only partner-seat ids.
SELECT h.id, h.partner_id, h.engagement_id, h.initiator_party, h.initiated_by, h.status, h.created_at
FROM mf_handover h
WHERE h.initiator_party = 'founder'
  AND h.initiated_by IS NOT NULL
  AND EXISTS (SELECT 1 FROM partner_team_members m WHERE m.partner_id = h.partner_id AND m.user_id = h.initiated_by);

-- 2) APPLY — only after the dry run has been reviewed.
BEGIN IMMEDIATE;

CREATE TEMP TABLE _cp2775_relabel AS
SELECT h.id, h.partner_id, h.engagement_id, h.company_id, h.initiator_party, h.initiated_by
FROM mf_handover h
WHERE h.initiator_party = 'founder'
  AND h.initiated_by IS NOT NULL
  AND EXISTS (SELECT 1 FROM partner_team_members m WHERE m.partner_id = h.partner_id AND m.user_id = h.initiated_by);

-- the ledger row FIRST (seq is per partner+engagement, continuing the existing sequence)
INSERT INTO mf_engagement_event (id, partner_id, engagement_id, company_id, event_type, detail_json, actor, actor_id, seq, created_at)
SELECT 'mfev_relabel_' || r.id, r.partner_id, r.engagement_id, r.company_id, 'handover_initiator_relabelled',
       json_object('handoverId', r.id, 'from', r.initiator_party, 'to', 'partner', 'initiatedBy', r.initiated_by, 'item', 'CP2775 C-10 data op'),
       'data_ops/cp2775_handover_relabel.sql', 'data_ops/cp2775_handover_relabel.sql',
       (SELECT COALESCE(MAX(e.seq), 0) FROM mf_engagement_event e WHERE e.partner_id = r.partner_id AND e.engagement_id IS r.engagement_id)
         + (SELECT COUNT(*) FROM _cp2775_relabel r2 WHERE r2.partner_id = r.partner_id AND r2.engagement_id IS r.engagement_id AND r2.id <= r.id),
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM _cp2775_relabel r;

UPDATE mf_handover
SET initiator_party = 'partner'
WHERE id IN (SELECT id FROM _cp2775_relabel);

-- the two counts MUST agree before COMMIT (printed for the operator)
SELECT (SELECT COUNT(*) FROM _cp2775_relabel) AS relabelled,
       (SELECT COUNT(*) FROM mf_engagement_event WHERE event_type = 'handover_initiator_relabelled' AND id IN (SELECT 'mfev_relabel_' || id FROM _cp2775_relabel)) AS ledger_rows;

DROP TABLE _cp2775_relabel;
COMMIT;

-- 3) VERIFY — expect 0 rows.
SELECT COUNT(*) AS remaining
FROM mf_handover h
WHERE h.initiator_party = 'founder'
  AND h.initiated_by IS NOT NULL
  AND EXISTS (SELECT 1 FROM partner_team_members m WHERE m.partner_id = h.partner_id AND m.user_id = h.initiated_by);
