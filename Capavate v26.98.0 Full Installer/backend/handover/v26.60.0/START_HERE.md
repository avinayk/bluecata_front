# Avinay: Capavate v26.60.0 full installation

This is the cumulative v26.59.0 application plus the Wish List feature, ON by
default as explicitly requested by the owner at delivery. Install
the complete backend and its matching frontend together. This document is an
installation runbook, not a production deployment or live-acceptance receipt.

## Read first

- **Recommended route:** Full archive into a new offline release directory.
  Do not unzip over the running application.
- **Feature state:** A first installation seeds Wish List submissions ON.
  Users can open the red launcher and submit immediately after deployment.
  Existing saved Admin settings are preserved on reinstall; if an earlier
  private/pre-release installation saved OFF, explicitly enable it through
  Admin → Wish List inbox. Reboot must not override an Admin's later OFF choice.
- **Existing production baseline:** The read-only live observation for this
  task reported v26.58.0. v26.59.0 was delivered separately; do not assume it
  was installed. The optional patch is ONLY for an exact verified v26.59.0 tree.
- **Protected work:** No I1/R167 currency/configuration repair is included.
  No payment, cap-table, SPV, accreditation or legal engine was changed.
  Prior host, currency-coverage and provider-verification holds remain.
- **Scope:** No mail, notifications, AI processing, voting, attachments,
  persistent drafts, triage assignments or new billing are introduced.

## Verify the release and stage it

Use the independently delivered checksum, not a checksum from an untrusted
archive alone. Run the included verifier before extraction:

```sh
sha256sum --check --ignore-missing SHA256SUMS.txt
python3 verify-bundle.py capavate_v26.60.0_FULL_INSTALL.zip EXPECTED_FULL_ARCHIVE_SHA256
```

Replace the checksum placeholder with the separately delivered full-archive
value. The checksum list covers both archives; ignore-missing permits checking
only the downloaded full installer, but at least that archive must be present
and pass. Extract into a new, non-public directory. Its application root is
`backend/`; avoid accidental `backend/backend/` nesting.

From that new backend root:

```sh
node scripts/verify-install.mjs
npm ci --include=dev --no-audit --no-fund
node scripts/verify-install.mjs --runtime
SPEC_ROOT="$PWD/spec" npm run sacred
```

The dependencies and lockfile entries are unchanged from v26.59.0 apart from
the root release version. Never reuse an arbitrary dependency directory, run
`npm audit fix`, regenerate the lock, or skip failed integrity checks.
Private validation used Node 20.20.1 and the sealed dependency set. Rehearse on
the actual host's supported runtime before cutover.

`UNEXPECTED_RELEASE_VERSION` or `VERSION_MISMATCH` means the verifier,
receipt, package or lockfile do not describe the same release. Stop and obtain
the complete matching archive; do not edit the verifier to bypass a failure.

The archive contains compiled client assets in both `dist/public` and
`server/public`, plus `dist/index.cjs`. They form one matched build. Do not
copy only an index file or only the new feature source.

## Preserve production state

Keep the real environment, secrets, database, SQLite sidecars, uploads and
storage paths outside the disposable release. Do not copy the private QA
database or any synthetic accounts from verification materials.

Before cutover:

- Verify a consistent database backup using the existing SQLite backup
  procedure, or stop writes/processes and preserve the main DB plus its WAL
  and SHM sidecars together. A copy of a running main DB alone is insufficient.
- Preserve uploads, external storage configuration, `.env*`, process-manager
  identity, working directory and environment-loading method.
- Compare the host's migration inventory with the package. Unexplained
  host-only files or data/schema differences are stop conditions.
- Rehearse against an isolated consistent host backup with integrations
  disabled. Synthetic private tests do not certify every historical row.
- Keep the established maintenance/cutover controls in place. Never allow
  production writes against a partially deployed tree.

## Migrate and start

Run from the complete new backend root with the existing secure environment
and the intended database path loaded:

```sh
npm run db:migrate
```

Wish List adds **0240_wishlist_feedback.sql**, mirrored under
`server/db/migrations`. It creates the private wish ledger, ordered topic
taxonomy and versioned settings. Both copies are required in the release and
are checksum-verified. No old tables or migration history are dropped.

For a host still on v26.58.0, the cumulative package also contains the previously
delivered referral migrations 0237–0239. Review their existing v26.59.0
instructions and holds rather than skipping them. Verify the required
0236 company-taxonomy migration and its mirror as part of the complete
inventory as well; a version label is not evidence of migration coverage.

The inherited 0040 performance-index deferral can occur on a fresh, minimal
bootstrap; it is not new in this feature. Any other unexplained failure or
deferral stops the installation. Do not manually mark a migration applied.

Keep the established source-mode deployment unless a separate operational
decision authorizes changing it:

```sh
APP_VERSION=26.60.0 node_modules/.bin/tsx server/index.ts
```

Inspect the existing `.env` and process-manager/service environment for
`APP_VERSION`. Set that release value explicitly to exactly `26.60.0` in the
existing secure environment. Do not rely on a version fallback in a git-less
source deployment: the private source-mode rehearsal reported “unknown” when
this setting was omitted. Preserve unrelated settings and secrets. A stale
override can mislabel both health and stored wish metadata.

Use the actual existing process manager, interpreter, ports and secure
environment loading. Do not replace them with guessed host paths or names.
The compiled server is also included and privately exercised; that is not
authorization to switch production execution mode.

## Verify the ON installation

Verify all of the following on the installed host:

- Health reports 26.60.0; DB connection is healthy; development identity
  bypass remains disabled; migration ledger and package inventory agree.
- The process stays up, with no restart loop. Check startup and application
  logs, not just the version label.
- The frontend references the exact packaged assets and the canonical and
  mirror builds agree. Preserve access to every pre-existing navigation item.
- Founder, investor, Admin, Collective and partner shells each have one
  visible red Wish List launcher. Public login has none.
- On a first installation, the launcher opens the active form. Confirm the
  Admin inbox setting is Enabled. The Admin can still deliberately turn it OFF;
  that shows the disabled explanation without deleting records.
- Use Shadie's attached QA guide for desktop/mobile focus, drafts, company
  switching, optional fields and inbox review.

The owner's ON request is implemented by the initial database seed, not by
a browser-only override. To change an existing saved state, an authorized
platform Admin opens **Admin → Wish List inbox**, enters a reason and chooses
the appropriate control. That is an audited, version-checked database update.
Do not use the held general configuration writer.

Use clearly designated test accounts and a documented retention/cleanup
decision for any live test wishes. This handover does not itself authorize
production submissions, privacy actions, messages or charges.

## Optional exact v26.59.0 patch

Prefer the full staged installation. The patch is useful only when a complete
offline staged copy of v26.59.0 passes every baseline manifest check.
It is not a generic patch for the observed older production version.

Extract the patch tool separately. Pass its independently supplied ZIP hash:

```sh
python3 apply-exact-patch.py PATCH.zip /absolute/offline-staging/backend \
  --expected-sha256 EXPECTED_PATCH_SHA256 \
  --receipt /absolute/evidence/patch-precheck.json

python3 apply-exact-patch.py PATCH.zip /absolute/offline-staging/backend \
  --expected-sha256 EXPECTED_PATCH_SHA256 \
  --receipt /absolute/evidence/patch-apply.json \
  --apply --staged-copy
```

Use new receipt paths. The tool rejects source drift, unsafe/symlinked paths,
missing payloads and unauthorized deletes. It does not run dependencies,
migrations or the server and does not touch runtime data.

**Patch application is not atomic across files.** It validates all
preconditions first, then replaces individual files. On interruption, disk
failure or a failed post-check, discard that staged copy and start again from
the verified backup. Never retry a half-patched live tree or claim rollback
occurred automatically. Only explicitly listed obsolete generated assets can
be deleted; prior source and engineering records are retained.

## Rollback and acceptance

First disable new Wish List submissions through the Admin control if the
application is healthy enough to do so. Do not delete wishes or audit rows.

For a failed deployment, stop the new process and return to the last matching
application/frontend release using the established cutover mechanism. A release
symlink swap can be atomic; the patch's individual writes are not. Preserve the
new additive tables and records.

**Do not attempt a code-only rollback with the old migration directory.** The
production database doctor rejects an applied 0240 ledger when the old files
stop at 0239. The private rollback probe confirmed that exact refusal.

For a rollback to verified v26.59.0, the tested data-preserving method is to
retain a separate, byte-verified migration directory containing all of
v26.59.0's migrations plus the exact 0240 file, and point the old process's
`MIGRATIONS_DIR` at it. The private probe booted v26.59.0, served its old
frontend and preserved the wish tables, triggers, rows and migration ledger.
Do not set `SKIP_DB_DOCTOR`, remove 0240's ledger entry or drop the new tables.

If the actual prior host is v26.58.0, retain its required applied migration
inventory through 0240, including 0237–0239, and rehearse that exact older
application separately before cutover. The v26.59.0 probe does not certify
rollback to v26.58.0. Keep the retained migration directory outside a changing
release symlink and check the old process's secure environment loading.

If database restoration is necessary, use
the consistent pre-cutover backup and reconcile any intervening writes first.
Never blindly restore an old DB over newly received customer activity.

Record installed archive hash, file verification, migration output, process
stability, frontend identity and role-based acceptance results. Until those
host results exist, status remains **built and privately verified, not
production installed or live accepted**.
