-- 0253 · SPVW2778 (v26.77.0) · DB-driven investor risk statements for the
-- SPV / Fund Creation Wizard (owner item 7, 3 Nov 2026).
-- Mirrored byte-identical in server/db/migrations/. Additive only: seed rows in
-- the EXISTING generic taxonomy table (taxonomy_terms, migration 0236) under a
-- new namespace `spv_risk`. No schema change. IDEMPOTENT: ON CONFLICT DO NOTHING.
--
-- `value` is the immutable identifier the wizard stores on the draft and on the
-- vehicle's configuration record (deal_risk_keys[]). `label` is the sentence
-- investors read; admins edit it on /admin/company-taxonomy (namespace switch).
-- The label is COPIED onto a vehicle's configuration record when the vehicle
-- is created (deal_risk_texts), so an edited label applies to vehicles created
-- from then on and never changes what an investor already acknowledged. Retire
-- is soft (active = 0): a retired term stays valid for vehicles holding it.
-- Ops note: labels are UNIQUE per namespace; never hard-delete a seed row and
-- reuse its label on another value, or re-running this seed would conflict.
INSERT INTO taxonomy_terms (namespace, value, label, active, sort_order, created_at, updated_at) VALUES
  ('spv_risk', 'total_loss',          'You may lose your entire investment.',                                        1,  10, '2026-11-03T00:00:00.000Z', '2026-11-03T00:00:00.000Z'),
  ('spv_risk', 'most_startups_fail',  'Most early-stage companies fail; returns depend on a few winners.',           1,  20, '2026-11-03T00:00:00.000Z', '2026-11-03T00:00:00.000Z'),
  ('spv_risk', 'no_transfer',         'Your units may be hard or impossible to sell or transfer.',                     1,  30, '2026-11-03T00:00:00.000Z', '2026-11-03T00:00:00.000Z'),
  ('spv_risk', 'illiquid',            'Investments are illiquid; expect to wait many years for any return.',         1,  40, '2026-11-03T00:00:00.000Z', '2026-11-03T00:00:00.000Z'),
  ('spv_risk', 'dilution',            'The company may need more money and dilute earlier investors.',               1,  50, '2026-11-03T00:00:00.000Z', '2026-11-03T00:00:00.000Z'),
  ('spv_risk', 'round_may_not_close', 'The round may not close; if so, your money is returned as the documents say.',1,  60, '2026-11-03T00:00:00.000Z', '2026-11-03T00:00:00.000Z'),
  ('spv_risk', 'past_performance',    'Past performance of the manager does not predict future results.',           1,  70, '2026-11-03T00:00:00.000Z', '2026-11-03T00:00:00.000Z'),
  ('spv_risk', 'fees_reduce_return',  'Fees and profit share reduce the return you receive.',                       1,  80, '2026-11-03T00:00:00.000Z', '2026-11-03T00:00:00.000Z'),
  ('spv_risk', 'currency',            'Currency movements can reduce your return.',                                 1,  90, '2026-11-03T00:00:00.000Z', '2026-11-03T00:00:00.000Z'),
  ('spv_risk', 'tax',                 'Tax treatment depends on your situation and may change.',                    1, 100, '2026-11-03T00:00:00.000Z', '2026-11-03T00:00:00.000Z'),
  ('spv_risk', 'key_people',          'The vehicle depends on a small team; key people may leave.',                 1, 110, '2026-11-03T00:00:00.000Z', '2026-11-03T00:00:00.000Z'),
  ('spv_risk', 'unaudited_info',      'Information from the company may be incomplete or unaudited.',               1, 120, '2026-11-03T00:00:00.000Z', '2026-11-03T00:00:00.000Z')
ON CONFLICT (namespace, value) DO NOTHING;
