# Wish List assumptions, delta and open items

These decisions are bounded to the delegated Wish List build. They do not
change existing financial, legal, identity or membership policy. Historical
open work remains open unless explicitly closed by this release's evidence.

## Decisions and assumptions

| ID | Decision | Reason and consequence |
|---|---|---|
| A01 | Build cumulatively on verified v26.59.0, not the observed older live source | Preserve the previous complete referral release. Do not assume v26.59.0 was installed. |
| A02 | Exactly two existing global navigation shells | AppShell and CollectiveShell cover the actual routes. No invented third rail or nested partner launcher. |
| A03 | No collapsed desktop mode added | Neither active shell has one. This is inventory, not an omitted existing feature. |
| A04 | Use existing light theme, components and canonical red token | No new design system, package or theme toggle. |
| A05 | Map reviewer/configuration rights to canonical global platform Admin | Explicit cross-tenant product-feedback review. A partner managing partner gains no review right. |
| A06 | Use dedicated database settings, initially ON per the owner's latest explicit request | Avoid the held general configuration writer. Existing settings are not overwritten; disabling preserves wishes, history and review access. |
| A07 | Package ON for first installation; do not deploy from this task | The initial database seed enables submissions. Later Admin changes remain audited/versioned. An existing saved OFF is not silently overwritten on reinstall. |
| A08 | Capture founder company from the server query | Never use the localStorage fallback or active-company Map as backend authority. Validate actual membership. |
| A09 | Successful null-company founder context supports onboarding/account scope | Existing W1 resolver validates founder eligibility. Fetch errors are not treated as legitimate null-company responses. |
| A10 | Partner ID is server-resolved and echoed only for equality | Avoid silently attaching a stale form to another partner. Current membership/contact is rechecked. |
| A11 | Collective member and nonmember wishes are account-scoped | No fabricated chapter, membership, paid entitlement or investor status. |
| A12 | Authenticated account pages use the Capavate presentation | Do not infer a company or partner from the user's other memberships. Public login has no launcher. |
| A13 | Fresh durable identity/role checks supplement cached context | Role downgrade, deletion, anonymization, suspension and demo status must not leave stale rights. |
| A14 | Closed source-route keys only | No raw URLs, queries, fragments or tokens copied into feedback metadata. |
| A15 | Required session-identity echo is a negative fence | Reject another tab's changed cookie; the signed session still exclusively determines the author. |
| A16 | One optional topic and importance, initially null | Skipping is not a default preference. Selecting the same chip clears it. |
| A17 | Topics/order/revisions/activation are database-backed | No client fallback taxonomy and no startup overwrite of legitimate changes. |
| A18 | Importance has the three fixed, approved values | Codes/labels are a shared contract plus a DB constraint; each selected value is durable. No new importance-configuration editor/table was necessary. |
| A19 | Preserve immutable topic identity and submitted label/version | New taxonomy revisions insert rows; retiring a row does not rewrite historical wishes. |
| A20 | Normalize line endings and trim; no NFC rewrite | Count 1–1,000 Unicode code points and reject lone surrogates without silently clipping text. |
| A21 | Bound transport to 8 KiB JSON | Isolated parser protects wish text from generic parser-error logging, including path aliases. |
| A22 | Ten new wishes per user per hour through the existing durable limiter | No per-process counter or paid-tier gate. Same-key replay adds no quota hit. |
| A23 | One transaction for new wish, quota and audit | Failure must not leave a wish, audit or consumed allowance. Audit never copies the wish text. |
| A24 | Idempotence is for the same actor/key and frozen body | It is not semantic deduplication of all similar text. Deliberate later sends with new keys are separate wishes. |
| A25 | Drafts are ephemeral and context-bound | Same-context close/reopen preserves them; identity/workspace change clears them. This does not cancel an already committed old request. |
| A26 | Preserve unrelated page state | Only the Wish List dialog subtree remounts; shell/page children remain mounted. |
| A27 | Indeterminate failures retain an immutable retry | No “not saved” claim when the server may have committed. Malformed receipts are also indeterminate. |
| A28 | Use the existing privacy lifecycle | Export own wishes and redact inside existing erasure transaction; invent no retention period or new privacy job. |
| A29 | Neutralize email fallback names in review detail | Keep genuine canonical display names; do not derive a person's name from email. |
| A30 | Minimal inbox only | Filters, pagination, detail, reviewed/new and activation. No CRM/roadmap/support-system expansion. |
| A31 | Existing user-facing copy stays exact; privacy note is accurate | “Sent privately to Capavate with your account and workspace context.” describes actual access without promising an exclusively named team. |
| A32 | Browser and destructive/fault QA use synthetic private data | No production submissions, activation, privacy actions, charges or outbound messages. |
| A33 | Prefer full staged installation | The optional exact-base patch is non-atomic across files and must operate only on a disposable offline copy. |
| A34 | Preserve baseline source/evidence and runtime state separately | Exclude real DBs, secrets, uploads and dependencies from the archive; preserve all baseline application files except listed generated replacements. |
| A35 | Report old failures instead of broadening the release | Legacy type/test issues, the subscription fallback defect and I1/R167 remain explicit open items. |
| A36 | Rollback retains the complete applied migration inventory | Code-only v26.59.0 with migrations ending at 0239 fails the upgraded DB doctor. The tested alternative supplies old migrations plus exact 0240 through MIGRATIONS_DIR, without dropping data or bypassing checks. Earlier host versions require their own rehearsal. |

## Implementation delta

- **Backend:** Added migration 0240 and mirror, shared Wish List contract,
  isolated JSON transport, current context/reviewer checks, transactional store,
  private submission/config APIs and Admin review/settings APIs.
- **Existing integration points:** Added only Wish List parser/route registration
  and narrow privacy export/erasure hooks. Existing protected engines remain
  byte-identical under their recorded identities.
- **Frontend:** Added shared dialog/launcher and Admin inbox. AppShell and
  CollectiveShell footers retain legal/navigation/account controls; the Admin
  route is additive. Company loading/error/retry and onboarding are explicit.
- **Review-led corrections:** Fresh Admin-role and Collective-read checks,
  privacy unavailable-class distinction, neutral names, immutable taxonomy
  revision, no global remount, strict partner-path boundary, session echo and
  malformed-receipt handling are included.
- **Packaging:** Complete source and compiled mirrors, full build-input/output
  identity, manifest/checksums, verifier and optional exact-base patch.
  Patch safety checks do not pretend multi-file application is atomic.
- **Tests:** Added real private HTTP/SQLite, store/concurrency, transport,
  component and real-shell tests; independent runs, compiled-browser evidence
  and installer verification are separate evidence classes.

## Deferred or unchanged

| Item | Disposition |
|---|---|
| Production installation and live acceptance | Requires Avinay's host deployment and documented checks. Not performed by this task. |
| Richer Wish List triage | Voting, priorities, assignments, notes, exports, notifications, AI, attachments and roadmap linking remain excluded P1 scope. |
| Retention schedule | No duration or automatic deletion invented; retain existing purpose-bound policy and privacy process. |
| Per-partner subtype personalization | One approved partner profile for banks, networks, law firms, accountants and other partner types. |
| Collapsed rail | Not an active existing mode; no speculative implementation. |
| Optional UI refinements | Visible character counter, countdown for rate-limit waits, stricter distinction between offline/5xx copy, Admin-profile timezone, and richer focus/group labelling are not new release promises. Native controls, server messages and existing focus behavior remain. |
| Inbox refresh model | Server-backed queries, navigation/refetch and mutation invalidation; no new push/live-stream infrastructure. Refresh the inbox to retrieve later submissions while it remains open. |
| Context switch during ambiguous send | Old completion cannot populate a new context. Clearing ephemeral state may require the user to check with an Admin before intentionally composing a new wish. |
| Whole-platform simultaneous cold multi-worker boot | Not certified by warmed concurrent-write tests; unchanged bootstrap contention is recorded. |
| Legacy GDPR unit fixture | Same three export failures before/after due to omitted migration-era schema in the old fixture. New privacy tests use migrations. |
| Whole-platform type cleanliness | Twelve selected legacy diagnostics remain; no new selected-product diagnostic. No whole-repository clean-type claim. |
| Subscription fallback/query-key defect | Existing non-OK subscription read can feed a shape without `plan` into Subscribe. Baseline verified, not altered here. Complete QA fixtures avoid falsely attributing it to Wish List. |
| Existing host/data holds | I1/R167, currency coverage, provider units/host configuration and all earlier non-Wish-List open waves stay open. |

## Operational deviations retained

Earlier failed runs include incomplete fixtures, a hung child readiness
barrier, old-bootstrap SQLite contention and constrained-memory builds. They
were diagnosed without weakening the relevant assertions or modifying shared
dependencies. Three temporary mutation probes occurred outside Main's
authorized test window; exact source restoration was independently checked
and final post-restoration tests passed. No production or external business
action resulted from any of these private tests.

The first sealed installer failed its own read-only release-version check
before startup. Two inherited v26.59.0 verifier literals were corrected; the
rejected archive was retained and not delivered. This is a packaging correction,
not a change to application business logic.
