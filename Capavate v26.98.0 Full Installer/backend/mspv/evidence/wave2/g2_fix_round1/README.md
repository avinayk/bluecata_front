# G2 fix round 1 evidence

This directory records the A-01 and A-06 fix validation on the merged integrated tree. The source changes and lead decisions are described in `mspv/reports/wave2/g2_report.md`, under `Fix round 1`.

## Runner

One combined invocation runs through `mspv/tools/slot.sh`, with `NODE_OPTIONS=--max-old-space-size=6144`, `SMTP_MODE=disabled`, `BRIDGE_ENABLED=0`, and `BRIDGE_WORKER_ENABLED=0`. The Vitest options are `--pool=threads --poolOptions.threads.singleThread=true --reporter=default --reporter=json --outputFile=mspv/evidence/wave2/g2_fix_round1/tests.json`.

The files are:

```text
server/__tests__/mspv_w2_06_routes.test.ts
server/__tests__/mspv_w2_06_forwarding.test.ts
server/__tests__/mspv_w2_06_marks.test.ts
server/__tests__/mspv_w2_06_integrated_nav.test.ts
server/__tests__/mspv_w2_06_forward_notice_revalidation.test.ts
server/__tests__/mspv_w2_06_updates.test.ts
server/__tests__/w0_01_02_marks_nav_override_gate.test.ts
client/src/pages/partner/__tests__/mspv_w2_06_legacy_mark_refusal.test.tsx
client/src/components/partner/managed/__tests__/mspv_w2_06_reporting_ui.test.tsx
client/src/components/investor/__tests__/mspv_w2_06_lp_reports.test.tsx
```

The tracked `wave33_mfc20_eventBus.cjs` test artifact is restored after each invocation. No second heavy command runs outside the shared slot.

## Assertions and test seams

- **Legacy proposal routes:** every managed policy and both platform modes refuse before the old writer runs. Unmanaged, company and portfolio responses and writer arguments remain identical.
- **Existing admin decisions:** NULL-snapshot legacy decision fixtures retain their existing scope/mode/grandfathering matrix. Platform-default snapshots use the existing admin route, publish two events per successful approval and refuse replay without duplicating events; changing today's vehicle policy does not change the frozen decision rule. GP and second-partner policies refuse the admin with guidance.
- **Legacy client:** two DOM cases prove distinctive substituted guidance for the managed refusal and unchanged generic presentation for other legacy errors.
- **Held notices:** six source-aware cases cover consent revocation, issuer permission withdrawal, lost committed status, closed entity, revoked/replacement signatories and first-dispatch consent invalidation. They assert no unauthorized transport, durable reasons, exact-subject URLs, refreshed variables, immutable original forward rows and terminal/deduplicated sweep behavior.
- **Transport seam:** notice tests control SMTP, template lookup and outbox lookup only. The production gate and forward/consent/signatory/roster/audit functions run; no email leaves the test.

## Retained attempts

`tests.fixture_timestamp_attempt.log` and its JSON contain the first attempt: 114 passed, 20 skipped after two setup errors. The new guidance fixtures used date-only `approved_at` values; the production schema's existing full-ISO constraint correctly rejected them. The fixtures are corrected without changing the schema or production guidance gate.

The final `tests.log` and `tests.json` repeat the same ten-file batch after the fixture correction: **10 suites, 134 passed, zero failed and zero skipped**. The JSON reports `success: true`; the route file has 14 cases, source-aware notice file 6, legacy-client file 2, existing forwarding 8, marks 19, integrated NAV 4, updates 6, legacy mark/NAV gates 56, reporting panel DOM 10 and LP reporting DOM 9.

Source/report whitespace checks and syntax transpilation of nine TypeScript files pass. Syntax transpilation is not a full typecheck, and this directory does not claim a new fix-round `tsc` or the complete integrated affected-suite result.
