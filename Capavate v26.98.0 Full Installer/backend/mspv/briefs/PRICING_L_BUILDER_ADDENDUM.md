# Pricing schedules, Wave L builder addendum (read with BUILDER_BRIEF.md)

Authority order when texts disagree: `mspv/preflight/pricing_schedules/WL_INTERFACES.md` version 2 (the contract), then `PREFLIGHT_R3.md`, then review C's charge tables (`mspv/reviews/pricing_schedules/PREFLIGHT_REVIEW_C.md`). The older `BUILD_DOCUMENT_v2.1.md` Part B conventions still apply (migrations in both folders, typed refusals with guidance keys, tests per route, no literals); its Part C items do not apply to this wave.

## Where you work

- Your worktree: `/home/user/workspace/build/wt-pl-<group>` on branch `pricing-l-<group>`, cut from the contract commit named in your task message (v26.89.0 as shipped plus the Wave L contract). `node_modules` is a symlink; do not run `npm install`.
- Edit only the files your group owns in `WL_INTERFACES.md` section 3. A route mount in `server/routes.ts` or `server/index.ts` is a "mount request" in your report, not an edit. A file another group owns is out of bounds; message `/root` with the reason if you cannot proceed without it.
- Never: edit any file listed in `sacred_baseline/SACRED_SHA256.txt` (including `server/paymentGatewayAdapter.ts`), `server/routes.ts`, `server/index.ts`; network calls to capavate.com; SQL against anything but the test harness; credentials anywhere; the string `BluePrint` in new text; exclamation marks, em dashes, italics or emojis in anything you write (code comments, tests, guidance bodies, report).
- Owner rules: every figure DB-backed; no price literal outside a seeded fixture; nothing removed silently (if you change a label, a class name, a response field or a test, keep the old one or list it in your report's register with the reason); plain English in every user-facing sentence.

## Wave L specifics

- Migrations: Group A writes `0311_pricing_ledger_collective.sql`, Group B writes `0312_pricing_ledger_partner.sql`; the lead generates `0313` (guidance seed). Copy each file byte-identical into `server/db/migrations/` and `migrations/`, run `npm run migration:chain`. Additive only, except the exemption-table rebuild in 0312 which must be row-for-row with a repeat guard (see `migrations/0299_*` and `server/lib/mspvW4Schema.ts` for the pattern used before).
- Test harness: the per-file runner is `mspv/tools/slot.sh env NODE_OPTIONS=--max-old-space-size=6144 npx vitest run --pool=threads --poolOptions.threads.singleThread=true <file>`; never run the whole suite. Typecheck with `npx tsc --noEmit -p tsconfig.json 2>&1 | sort > /tmp/tsc_<group>.txt` and diff against `mspv/evidence/tsc_baseline_ebe93be.txt`; no new errors.
- Guidance: put your records in `scripts/guidance/seed_inputs/pricing_l/items/PL-<group>.json` (one file per group, bodies as written in `WL_INTERFACES.md` section 5). The lead runs the builder at integration. Until then your code reads the key through the existing reader and a missing record shows the reader's fallback, which your tests may assert on by key.
- Money events and ledger rows follow `WL_INTERFACES.md` section 1 (M-1 to M-13) exactly: one row per settled or waived charge, currency beside amount, reference on mark-paid, reason on waiver, idempotent on repeat.
- Data operation and reconcile tool are the lead's (`WL_INTERFACES.md` A-WL-17, A-WL-18). Groups A and B export the store functions named in section 3 with exactly those signatures; the lead builds against them after the groups deliver.
- Reports: `mspv/reports/pricing_l/<group>_report.md` in the BUILDER_BRIEF format, plus: every response field or label you renamed and the alias you kept; every pin test you ran (names and pass counts); mount requests; the register rows for anything you changed that a user could notice.
- Commit identity: `-c user.name="MSPV PL-<group>" -c user.email="pl-<group>@capavate.local"`; small commits with plain English messages; no `git stash`; do not merge or rebase; the lead integrates.

## What is not in this wave

The two-purpose presentation fee (Wave P), Narro instalments and the weekly statement (Wave N), partner people as Collective members (Wave C), any change to a live price, and any delete. If your item seems to need one of these, stop and report "Decision needed".
