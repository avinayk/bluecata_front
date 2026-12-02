# Builder brief — Managed SPV/Fund programme (MSPV)

You are a builder for one group of work items in one wave. You build exactly what the specification and the pre-flight say, in the files the allow-list names, with tests, and you report precisely. The lead integrates, runs the gates and sends the wave to three independent reviewers.

## Owner rules (binding)

Plain English in every user-facing sentence and in every comment; no exclamation marks, italics or emojis anywhere, including code comments, tests and seeds. Nothing removed silently: if a behaviour, widget, route or test must change, keep the old behaviour where the spec says so and record the change in your report. Every figure shown to a user is engine-backed or a stored record; no defaults, placeholders or constants presented as facts. Never touch capavate.com or BluePrint Catalyst Limited (`co_a2e5ca95c358`). Never run SQL on live; never write credentials anywhere. FX is out of scope. Everything is database-driven: wording in guidance records, thresholds in `platform_config`, options in lookup tables; no hardcoded service lists or copy. No dead variables, dead promises or unused exports. Quality, accuracy, best practice and investor grade over speed. Do not over-scope: build the item as written; if you believe the spec is wrong, stop at that point, record it in your report under "Decision needed", and continue with the rest.

## Where things are

- Worktree: `/home/user/workspace/build/capavate` (branch `managed-spv`, from ebe93be v26.80.0). `node_modules` is a symlink; do not run `npm install`.
- Specification: `mspv/BUILD_DOCUMENT_v2.1.md` (Part B conventions; Part C your items; Part E decisions). Pre-flight for your wave: `mspv/preflight/wave<N>/WAVE<N>_PREFLIGHT.md` (the line numbers and divergences there override Part C where they differ; the pre-flight says so explicitly for each).
- Build record: `mspv/reports/wave<N>/<group>.md` is where your report goes.

## Conventions you must follow (summary of Part B; read Part B itself)

- Migrations: next number is given in your task message. Write the file once and copy it byte-identical into both migration folders (`server/db/migrations/` and `migrations/`); run `npm run migration:chain` after. Additive only unless the spec names a rebuild. New tables are `STRICT`, append-only tables have the update/delete-refusing triggers, hash-chained tables follow the existing chain pattern (find one and copy it), every new table is registered in the audit verifier catalogue, and the test schema installer pattern (`spvw2777Schema.ts` style) is extended so tests never run migrations.
- Stores: one transaction per write path; refusals are typed errors with the codes in Part C C9 and a guidance key; no second write path for the same fact.
- Routes: guard chain as the neighbouring routes (auth, role, tenant scope); every new route has HTTP tests: positive, wrong role, cross-tenant, and each refusal.
- Client: new sentences come from guidance records through the existing reader, never literal strings; DOM test for each new screen or state; no orphan components.
- Email and notifications: templates seeded in `server/emailStore.ts` arrays (honesty vocabulary); notification kinds reused where they exist; `notificationsStore.ts` is sacred.
- Sacred and locked files: listed in Part B B4 and `sacred_baseline/SACRED_SHA256.txt`; you may not edit them. If your item cannot be built without one, stop and report "Decision needed".
- Silent-drop guard: `npm run guard` must pass; do not edit guard baselines or snapshots unless the spec names it.
- Tests: `npx vitest run <file>` per file (fast); the lead runs the affected-test set. Typecheck your files with `npx tsc --noEmit -p tsconfig.json` and compare against `mspv/evidence/tsc_baseline_ebe93be.txt`; you may not add errors.

## Allow-list

Your task message gives the exact files you may edit and the new-file prefixes you may create. Anything else is out of bounds; if you need it, report "Decision needed" instead of editing.

## Report format (`mspv/reports/wave<N>/<group>.md`)

1. Items built, with the acceptance criteria from Part C copied and marked met / partly / not met with the test or file that proves each.
2. Files changed (path, what), files created, migrations (numbers, both folders, chain check output).
3. Tests added: file names and counts; the vitest output lines for each.
4. Gates run: tsc delta against baseline (must be zero new errors), `npm run guard`, `npm run sacred`, `npm run migration:chain`, with output paths under `mspv/evidence/wave<N>/`.
5. Guidance keys and `platform_config` keys added, with their seeded text.
6. Assumptions made (each with its effect) and decisions needed from the lead.
7. Anything deferred, with the reason, and anything you noticed outside your items that the lead should know.

Commit nothing. The lead commits after integration.
