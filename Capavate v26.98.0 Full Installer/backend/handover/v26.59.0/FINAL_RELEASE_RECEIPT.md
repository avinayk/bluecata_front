# Capavate v26.59.0 final release receipt

Status: private verification completed for the scoped referral release;
production installation and data-dependent acceptance remain outstanding.
Use the final archive's independently delivered checksum and START_HERE.md.

## Release contents and lineage

- Complete v26.58.0 baseline plus R1, R2 and R3, not a partial patch.
- Product milestone commits: 0980aca baseline, 111abb5 R1, 0ad9349 R2,
  9474e18 R3. Subsequent changes before final packaging are handover documents.
- Version metadata agrees at 26.59.0. Existing dependencies are unchanged.
- Exact modified/added paths and preserved baseline coverage are in
  PACKAGE_DELTA.json; no unrelated baseline file was silently discarded.
- Held I1 helpers and R167 implementation remain byte-identical to baseline.

## Test and review disposition

- R1 35/35, R2 36/36, R3 37/37.
- UI groups 7/7, 6/6 and 7/7.
- Selected preservation 73/75, with the exact same two failures in the exact
  v26.58.0 baseline. Neither historical assertion was weakened.
- Bounded type diagnostics: identical 53-entry baseline/candidate
  file/code/message multiset; no new R3 module diagnostic.
- Protected identities: 48/48 plus the extra frozen identity, with the same
  previously authorized exact-source exceptions and waivers.
- Independent review receipts distinguish product authors, test authors,
  executions and screenshot review. Repeated executions are not added to
  unique test totals.

## Build, archive and installation rehearsal

The unchanged production build recipe completed with exit 0 through the
direct tsx package launcher and the verified closed-run CI/VITEST flags.
Earlier teardown timeouts remain failed evidence, not successes.

The first staging archive independently verified 4,097 backend files and
701 runtime-closure entries. It was extracted into a new private directory;
the final archive adds/updates handover documents only and receives fresh
manifests and a separate verifier result.

The extracted runtime verifier checked the actual pinned launcher and package
bytes. Dependencies were local hardlinks to preserved pinned bytes, not a
new npm-ci installation. A fresh host dependency install remains required.

The fresh SQLite migration rehearsal found 211 files: 210 applied and only
the known 0040 performance-index migration deferred. Repeat migration applied
zero new files, skipped 210 and retained the same sole deferral.

Compiled startup:

- Healthy version 26.59.0 after more than 60 seconds.
- Exact packaged frontend JS served successfully.
- Anonymous referral/partner/Admin private routes denied with HTTP 401.
- Database integrity_check=ok; zero foreign-key violations.

Source-mode startup:

- Healthy version 26.59.0 after more than 60 seconds.
- Same private-route denial and successful application serving.
- Boot doctor verified all 142 money type-floor triggers.
- Existing __dirname self-heal warnings remain disclosed; the numbered
  migrations and doctor evidence, not those warnings, establish schema checks.

No runtime-mode change is authorized. Inherited compiled startup recorded an
R167 declaration against zero synthetic commit rows. Host declaration state
must be reviewed before any startup that could affect historical production
rows; this release does not approve such a declaration.

## Browser evidence

The actual compiled app completed founder preview/consent/request, partner
acknowledgement/Mode B offer, and separate founder confirmation via normal UI
controls. Durable SQLite state matched the final screen. Desktop/mobile
screenshots and JSON receipts are included in the evidence archive.

Admin registration/cap displays and the notice preference ON/save/reload/OFF
cycle were checked. Zero emails were queued. Browser fixture omissions,
tool failures and automation retries are explicitly retained in the QA report.
Provider payment, Mode A and other negative cases rely on their executed
route/store/component tests, not an invented browser/payment claim.

## Remaining host controls

Avinay must verify the final download, install pinned dependencies, preserve
live state, rehearse a consistent backup, resolve host-only migration differences,
check R167/runtime implications, and complete the post-install checklist.
Real integration behavior and historical data cannot be certified from a
synthetic database. No live deployment, charge, refund, payout or email occurred.
