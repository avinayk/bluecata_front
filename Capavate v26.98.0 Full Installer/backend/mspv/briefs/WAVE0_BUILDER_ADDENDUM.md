# Wave 0 builder addendum (read with BUILDER_BRIEF.md)

Authority order when texts disagree: `mspv/preflight/wave0/WAVE0_PREFLIGHT.md` (version 2), then your group's investigator report (`group_A_repairs.md`, `group_B_foundations.md`, `group_C_environment.md`), then `mspv/BUILD_DOCUMENT_v2.1.md` Part C. If the pre-flight is silent and Part C and the code disagree, stop and message the lead; do not guess.

## Where you work

- Your worktree: `/home/user/workspace/build/wt-w0-<group>` on branch `mspv-w0-<group>` from `ebe93be`. `node_modules` is a symlink; never run `npm install`. `mspv/` inside the worktree links to the shared build record.
- Edit only the files in your group's "owns outright" column and the exact regions in the "shared files" column of pre-flight section 5. A file outside that list needs the lead's written approval first (message the lead with the file, the reason and the diff size).
- Never edit: anything in `sacred_baseline/SACRED_SHA256.txt`, `server/db/connection.ts`, the protected formula ranges (Part B B4), `scripts/silent-drop-guard/*`, `sacred_exceptions/*`, `scripts/sacred_check.sh`, `package.json`, lockfiles, `scripts/verify-install.mjs`, release-pin tests, `server/spvEngineErrorStatus.ts`. Lead-only.
- No network calls to capavate.com. No SQL against anything but the test harness. No credentials anywhere.

## How you build

1. Server first, client sentences last. Every sentence shown to a user is a guidance record. Declare your keys in `mspv/reports/wave0/<group>_guidance_keys.json` as `[{ "key", "audience", "kind", "title", "body", "why", "example" }]` (bodies in plain English, no exclamation marks, italics or emojis; placeholders as `{name}`). Until G3 phase 1 is merged into `managed-spv`, write the component against the hook contract in pre-flight LD-38 and test that the key is requested; after the lead tells you phase 1 has landed, `git merge managed-spv` and finish the wiring.
2. New tables and columns: migration SQL in both `server/db/migrations/` and `migrations/` (byte-identical), every statement idempotent (section 4 of the pre-flight), and a non-sacred installer in the `server/lib/spvw2777Schema.ts` pattern reached from your store under the harness predicate. Never retype DDL in a string; never rely on the test bootstrap having your table.
3. Database first, memory second, on every write. Snapshot and restore memory on failure where the file already does so.
4. No dead variables, no promised behaviour that is not implemented, no fallback literals in the client beyond `guidance.unavailable`.
5. Tests: `NODE_OPTIONS=--max-old-space-size=6144 npx vitest run --pool=threads --poolOptions.threads.singleThread=true <file>` for a single file; run every test the pre-flight names for your items, plus any test that imports a file you changed (`python3 /home/user/workspace/rl2781/tools/affected_tests.py list --repo <worktree> --base ebe93be`). After running vitest: `git checkout server/__tests__/__artifacts__/wave33_mfc20_eventBus.cjs`.
6. Typecheck before you report: `NODE_OPTIONS=--max-old-space-size=6144 npx tsc --noEmit -p tsconfig.json 2>&1 | grep -c 'error TS'` must not exceed 716, and no diagnostic in a file you touched may be new (compare with `mspv/evidence/tsc_baseline_ebe93be.txt` by file, code and message).
7. Commit in small, item-labelled commits on your branch (`W0-03: outer transaction and chain-tip restore in the commit handler`). Do not merge or rebase onto other branches, with one exception: the lead-authorised `git merge managed-spv` after G3 phase 1 lands (step 1 above); the lead integrates everything else.

## What you report

Write `mspv/reports/wave0/<group>_report.md` with, per item: files changed with line ranges; every assumption you had to make (quote the question and your answer); every test added, changed or classified, with the reason for each changed assertion; the gate numbers (tsc count, your test results); anything you could not do and why; the exact lines you need the lead to integrate (error-status mappings, registration lines, seed keys, sacred exception). Then message the lead with the item list, the commit range, blockers and the two most important assumptions.

If you discover that something the pre-flight says to build already exists in the code, stop building that piece, record it under "already built" with the file and line, and tell the lead. If you discover a second write path or a caller the pre-flight did not list, record it and tell the lead before changing it.
