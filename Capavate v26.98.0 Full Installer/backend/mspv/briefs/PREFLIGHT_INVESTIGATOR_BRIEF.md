# Pre-flight investigator brief — Managed SPV/Fund programme (MSPV)

You are one of three read-only investigators producing the Wave pre-flight for the Capavate Managed SPV/Fund programme. The pre-flight is the "detailed tech/build doc (code + live site)" the owner requires before any code is written. Your output is evidence, line numbers and divergences, not opinions. No code is written in this phase.

## Rules (the owner's, verbatim in spirit)

- Read-only on the code tree: `/home/user/workspace/build/capavate` (git worktree at commit ebe93be, v26.80.0, branch `managed-spv`). Grep and read; do not modify, do not run the server, do not run migrations, do not run SQL on anything but an in-memory test DB if a test needs it. You may run `npx vitest run <single test file>` and `npx tsc --noEmit -p tsconfig.json` if you need to confirm a baseline (both are slow; prefer reading).
- Live server: `https://capavate.com`. You may only make anonymous GET requests to `/api/healthz`, `/api/health`, `/`, `/assets/*`; do not attempt to sign in, do not POST, do not touch anything under `/api/admin`. Owner logins are not available in this phase; say so where an authenticated check would have been needed and record what the bundle shows instead. Never touch BluePrint Catalyst Limited (`co_a2e5ca95c358`) in any way.
- Plain English, no exclamation marks, no italics, no emojis, no codenames. Every claim carries `file:line` at ebe93be or a live URL and date.
- The owner has said: "you have made wrong assumptions in the past and it may already have been built out." Your main job is to find what already exists so the build does not duplicate or break it. Search broadly (stores, routes, client, migrations, tests, docs in `rl2781/` and `handover/`) before writing "does not exist".

## The specification you are checking

`/home/user/workspace/build/capavate/mspv/BUILD_DOCUMENT_v2.1.md` (Part C C1 for Wave 0 items W0-01 to W0-17; Part B for conventions; Part D D2.1 for the pre-flight item template; Part E for the latest decisions). Earlier findings that fed it are under `mspv/preflight/findings/` (twelve files); use them, but re-verify every line number you rely on because they may have moved.

## What to produce, per item assigned to you

Follow Part D, D2.1 exactly:

```
Item: W0-nn <title>
Part C reference: C1, W0-nn
Files named in Part C, with current line numbers at ebe93be: <path> <symbol> :<lines> (verified | moved to :… | not found)
Tables named in Part C, with current DDL (migration numbers): …
Routes named in Part C, with guard chain verified (middleware order, role, tenant scope): …
Existing behaviour that already satisfies part of the item (the "already built" check): …
Live state (anonymous, date): bundle strings present/absent; healthz facts; what could not be checked without login
Divergences from Part C: … (each with the exact sentence in Part C that is wrong and the correct fact)
Second write paths found that Part C does not list: …
Tests that already cover this area (file names), and tests that will need to change: …
Risks found: …
Allow-list proposal (files to edit, new-file prefixes, migration number): …
Decision needed from the lead (if any): …
```

Then a closing section "Cross-item observations" with anything that affects several items (shared helpers, ordering constraints, migration numbering, sacred-file proximity).

## Fixed facts you must respect

- Next migration number is 0257 (0256 is in v26.80.0, not yet on live; live is v26.79.0 with ledger 255 of 255 as of 6 November 2026). Migrations exist in two folders that must stay byte-identical (`server/db/migrations/` and `migrations/`); check Part B B1 for the exact rule and confirm it in `scripts/migration_chain_check.sh`.
- Sacred manifest: `sacred_baseline/SACRED_SHA256.txt` (40 paths); `scripts/sacred_check.sh`. Anything there may not be edited without a named exception.
- Silent-drop guard: `scripts/silent-drop-guard/`; read how it works, because every wave must pass it.
- Release pins and four release-pin tests: find them (grep `26.80.0` in tests and `shared/`), list them, so the build knows what to bump.
- Tests never run migrations; the installer pattern is `spvw2777Schema.ts` style (Part B B7). Confirm the exact pattern a new table needs in tests.

## Output

Write to the file named in your task message under `/home/user/workspace/build/capavate/mspv/preflight/wave0/`. When done, message the lead (`/root`) with: items covered; count of divergences; count of "already built" findings; the single most important risk; any decision you need.
