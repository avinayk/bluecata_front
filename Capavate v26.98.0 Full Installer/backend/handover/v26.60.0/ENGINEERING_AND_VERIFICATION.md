# Capavate v26.60.0 engineering and verification

This bounded release implements the uploaded Wish List handover over the
verified v26.59.0 full source. It retains the complete prior application and
does not revive held currency/configuration work. Production installation
and live acceptance are separate from the private evidence described here.

## What is implemented

- **Two shells, one dialog:** AppShell covers founder, investor, Admin and
  authenticated account pages. CollectiveShell covers Collective and partner
  contexts. Nested PartnerShell receives no duplicate launcher. The
  `/collective/partners` directory correctly uses the Collective profile.
- **Quick form:** One required wish, optional single topic and importance,
  exact approved wording, two presentations and no default selection.
  All 31 topics and their order/active revision are read from the database.
- **Durable controls:** SQLite migration 0240 adds settings, taxonomy and the
  wish ledger. The owner's latest delivery instruction changes the first-install
  seed to ON; existing Admin settings are preserved. Admin enable/disable and review
  mutations use version checks and atomic audit writes.
- **Authoritative context:** Signed session determines the author. Captured
  company is checked against current membership; no active-company Map is
  treated as authority. Partner membership/contact is freshly checked.
  Onboarding founders and Collective nonmembers use legitimate account scope.
- **Safe retries:** Immutable body/key, transactionally unique author/key,
  replay before new-wish activation/taxonomy/quota checks, and current access
  still required. Real response-loss testing produced one wish and audit.
- **Session binding:** Required `expected_user_id` only refuses a mismatch
  with the signed session. It never grants identity. Cross-tab cookie changes
  cannot reassign a previously composed wish to another account.
- **Privacy:** Plain text, no raw wish text in operational/audit logging,
  neutral email-fallback display names, own-data export and transactional
  erasure through the existing privacy system. No invented retention period.
- **Admin inbox:** Real count/filter/cursor pagination, authorized detail,
  null-option labels and reviewed/new marker. No voting, assignment, notes,
  export UI, AI, email or roadmap promises.

## Preflight and wave gates

Delivery amendment: the owner explicitly requested Wish List ON. This
supersedes the earlier OFF-by-default preflight decision. Both migration
mirrors now seed1 rather than0, without overwriting an existing row. Fresh-ON,
explicit Admin-OFF and repeat-bootstrap behavior are re-tested; previous
OFF-state evidence remains relevant to the retained disable control.

Three independent preflight reviews examined the handover, current code and
recorded live baseline before product edits. Their plan and wire contract are
retained in the evidence. W1 covered persistence, authorization, transport and
privacy; W2 covered the shared form, shell integration and Admin UI.

W1 originally closed at source commit `4b3bc75` after three 47/47 executions.
W2 review then identified the narrow cross-tab session-binding gap. The wire
contract was explicitly amended, the HTTP guard added, and all final tests
rerun. Final application-product source is `08f2923`; later packaging commits
contain generated build identity, handover documents and the two corrected
installation-verifier version literals, not new application behavior.

| Evidence | Actual result and boundary |
|---|---|
| Final W1 | 48/48 in each independent Opus, Gemini and Fable run |
| Final W2 | 45/45 in each independent Opus, Gemini and Fable run |
| Selected preservation | 115/115 after final source restoration |
| Protected identities | Sacred check 48/48 plus its separately enforced identity; existing exact waivers retained |
| Selected product TypeScript | 12 baseline diagnostics and the same 12 candidate diagnostics; no new diagnostic. Source-line shifts and literal-union ordering normalized only |
| Legacy GDPR fixture | 8/11 before and after, same three old export-fixture failures; no new failure. New HTTP privacy tests use canonical migrations |
| Compiled browser OFF matrix | Ten role/route/viewport cases, including mobile, member-facing partner directory and public-login exclusion |
| Compiled functional browser | Ten groups covering UI activation, durable writes, metadata, focus/drafts, company switching, real lost-response retry, inbox review and restart |
| Compiled edge browser | Five groups covering mobile expansion, 200%-equivalent viewport, real cookie-switch refusal, pagination/counts/CAS and Admin mobile fit |

The same tests executed repeatedly are not separate unique test cases.
DOM/network doubles test UI behavior, not database security. W1 HTTP/store
tests and the compiled private stack provide the persistence/authority proof.
The final archive verifier, build-input/output receipt and sealed rehearsal
receipts accompany delivery; these are required release evidence, not
substitutes for production-host acceptance.

The first sealed archive was rejected, not delivered, because its inherited
read-only installer verifier still contained two v26.59.0 literals. Those
release-identity checks were corrected to v26.60.0 and the package rebuilt.
The rejected archive and its verification trail are retained.

The rollback probe proved that pure v26.59.0 code plus its old migration
directory refuses an upgraded 0240 database. With the exact applied migration
inventory retained through 0240 in a separate `MIGRATIONS_DIR`, the same old
application booted and retained all measured Wish List data/schema and ledger.
No doctor bypass was used. This is evidence for v26.59.0 only; the actual older
production bundle still needs its own host-specific rollback rehearsal.

## Corrections discovered during verification

- Cached Admin authority was supplemented with a fresh durable role fence.
  Deletion, anonymization, suspension and demo cases also refuse access.
- Collective membership read failure now returns unavailable instead of
  silently classifying the author as a nonmember.
- Topic history remains immutable; new revisions insert rows and retiring the
  newest row cannot lower the effective taxonomy version.
- An absent Wish List schema is explicitly excluded from older-schema privacy
  exports, rather than reported as an empty queried data class.
- Real SQL faults proved wish, audit and quota writes roll back together.
- Only the dialog state is keyed by identity/context. Existing page children
  do not remount or lose unrelated unsaved form state.
- Unconfirmed workspace errors have a real Retry workspace control. A
  successful null-company response is legitimate onboarding, not an outage.
- Malformed success receipts retain the immutable retry instead of claiming
  receipt. Stale topic/disabled responses refresh configuration.
- The package and patch were independently reviewed for compiled-asset
  completeness, exact-base preconditions, unsafe paths and non-atomic failure.

## Build and evidence limitations

The source build recipe and dependency bytes are unchanged. This constrained
sandbox held several gigabytes of prior source/dependency material in memory.
Earlier build attempts were interrupted or killed/timed out and are retained
as failures. The successful build used a smaller V8 heap and an external
unreferenced garbage-collection preload, with a genuine zero exit and no
forced-success exit. This is a sandbox resource measure, not a production
build-script change.

Separate-process concurrency tests warm each platform connection before
simultaneously releasing Wish List writes. They prove write contention,
idempotency and quota behavior, not simultaneous cold startup of the whole
historical platform. That unchanged bootstrap once reported SQLITE_BUSY.

One reviewer ran bounded mutation tests before Main's scheduling authorization.
The three expected named assertions failed. Main independently verified both
affected source files were restored byte-for-byte to `08f2923`, and final
Fable tests ran after restoration. Compiled-browser testing used the already
built immutable bundle and was not affected. This scheduling deviation is
retained rather than concealed or presented as an authorized production action.

Private test accounts initially lacked subscription and current agreement
records. The resulting founder subscription-screen error and partner redirect
were traced to existing behavior and prior v26.59.0 evidence. After completing
synthetic account setup through the existing subscription writer and canonical
agreement version, the founder/partner dashboard matrix passed without that
error. A latent `Subscribe.tsx` fallback/query-cache collision remains an
explicit baseline item; no unrelated subscription repair was silently added.

Temporary test files were compressed and regular-file bytes compared before
removing their uncompressed copies. Four stale IPC socket entries had no
archivable file contents. Source, review reports, receipts and historical
engineering evidence remain preserved.

## Scope and acceptance

Production was inspected read-only during preflight; the recorded live version
was 26.58.0 and the Wish List was absent from the inspected Admin/founder/
Collective navigation and served frontend. A fresh investor/partner-only live
walkthrough was not performed in that pass. Subsequent comprehensive role
tests in this release were on the private stack, not production.

No production deployment, activation, customer wishes, charges, messages or
privacy actions were performed. Follow START_HERE and Shadie's QA guide after
installation. Keep all prior open items and holds; this release closes only
the specified Wish List build and its necessary safety/integration work.
