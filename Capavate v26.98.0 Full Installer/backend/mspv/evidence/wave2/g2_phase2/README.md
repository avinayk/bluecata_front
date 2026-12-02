# G2 Wave 2 Phase 2 evidence

The logs in this directory record single-file Vitest invocations in the G2 worktree after the published dependency merges. Every heavy invocation uses `mspv/tools/slot.sh`; no multi-file Vitest invocation is counted.

## Reading the evidence

- **Latest tests:** Files named after their test basename contain the final focused and regression runs. The admin page's six DOM tests are in `vehicle_events_ui.log`.
- **Earlier UI runs:** `reporting_ui.log` and `lp_reports.log` are earlier passing runs of the corresponding basename logs, not additional test cases.
- **Fixture attempts:** `integrated_nav_attempt1_currency_reference.log`, `routes_attempt1_fixture_schema.log` and `marks_attempt1_clock_fixture.log` retain initial fixture problems. They are superseded by the corresponding final basename logs and are not counted as clean final runs.
- **Recipient environment:** `recipient_ownership_default_environment.log` reproduces the existing Wave 0 transport-envelope failure. `recipient_ownership_attempt2_schema.log` retains the subsequent missing-column fixture failure. The final recipient-ownership invocation explicitly sets `SMTP_MODE=dry_run`, `BRIDGE_ENABLED=0` and `BRIDGE_WORKER_ENABLED=0`; its direct-writer fixture installs the committed 0283 migration through the existing harness helper.
- **Guidance attempts:** `guidance_attempt1_eval_loader.log` retains the CJS eval-loader problem, and `guidance_attempt2_key_names.log` retains the builder's rejection of four camel-case metric-label keys. The final keys use snake case while the report DTO field names remain unchanged.
- **Guidance:** `guidance_inputs.log` validates the two owned item inputs. `guidance_full_validation.log` calls the full Wave 2 builder in memory only; it does not write a generated migration, manifest or client index.
- **Typecheck:** `tsc_baseline_713.log` is the lead's Phase 1 integration baseline. `tsc.log` is the single final Phase 2 invocation, and `tsc_delta.txt` is the repository comparator's changed-file delta using `changed_files.txt`.

The latest 29 test-suite logs total 306 passing cases. Typecheck retains 713 diagnostics against baseline 713, with zero added in changed files; 22 added/removed message variants are in unchanged files. The typecheck itself exits 2, and the baseline-delta comparator exits 0.

Raw runner output is preserved, including its trailing blank lines and whitespace. The source/report whitespace check excludes this evidence directory rather than silently reformatting the captured logs.

## Verification boundaries

The integrated NAV suite uses real holding, NAV, statement, valuation, freeze, rendering and object-storage code. Its approved template is a synthetic test fixture, not live counsel approval. Unit suites that intentionally replace a seam say so in their test headers.

DOM tests are not browser screenshots or end-to-end browser verification. This worktree has no browser, so the final integrated route and navigation need the lead's browser QA after wiring. The lead also owns the complete transitive affected-test batch; G2's Phase 1 direct-importer evidence and this Phase 2 focused batch do not claim that the complete integration batch ran locally.
