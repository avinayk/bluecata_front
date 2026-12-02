-- 0256 · RL2781 (S16) · DB-driven company stage list for the founder New Company
-- dialog and the partner add-company page.
-- Mirrored byte-identical in server/db/migrations/. Additive only: seed rows in
-- the EXISTING generic taxonomy table (taxonomy_terms, migration 0236) under a
-- new namespace `company_stage`. No schema change. IDEMPOTENT: ON CONFLICT DO NOTHING.
--
-- value = label = the seven members of COLLECTIVE_STAGES (shared/schema.ts), in
-- that order; sort_order 10..70 is the display order (readers sort by it).
-- `value` is the immutable string stored on companies.stage; `label` is editable
-- on /admin/company-taxonomy. Retire is soft (active = 0).
-- Ops note: labels are UNIQUE per namespace; never hard-delete a seed row and
-- reuse its label on another value, or re-running this seed would conflict.
INSERT INTO taxonomy_terms (namespace, value, label, active, sort_order, created_at, updated_at) VALUES
  ('company_stage', 'Pre-Seed',   'Pre-Seed',   1, 10, '2026-11-05T00:00:00.000Z', '2026-11-05T00:00:00.000Z'),
  ('company_stage', 'Seed',       'Seed',       1, 20, '2026-11-05T00:00:00.000Z', '2026-11-05T00:00:00.000Z'),
  ('company_stage', 'Series A',   'Series A',   1, 30, '2026-11-05T00:00:00.000Z', '2026-11-05T00:00:00.000Z'),
  ('company_stage', 'Series B',   'Series B',   1, 40, '2026-11-05T00:00:00.000Z', '2026-11-05T00:00:00.000Z'),
  ('company_stage', 'Series C+',  'Series C+',  1, 50, '2026-11-05T00:00:00.000Z', '2026-11-05T00:00:00.000Z'),
  ('company_stage', 'Growth',     'Growth',     1, 60, '2026-11-05T00:00:00.000Z', '2026-11-05T00:00:00.000Z'),
  ('company_stage', 'Late Stage', 'Late Stage', 1, 70, '2026-11-05T00:00:00.000Z', '2026-11-05T00:00:00.000Z')
ON CONFLICT (namespace, value) DO NOTHING;
