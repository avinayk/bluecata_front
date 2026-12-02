# Capavate Wish List production build plan

Preflight cleared by three independent reviewers, 28 September 2026.
Target 26.60.0 over the verified complete 26.59.0 installer. The initial
context/wire-contract hold was corrected before product implementation.
WIRE_CONTRACT.md and the final pre-code verdicts resolve the details below.

## Handover assessment and scope

The supplied handover is a sound production acceptance contract, not a claim
that its illustrative component names, schema or routes already exist.
Its approved copy and ordered topics remain authoritative. DSC feedback is
deal-screening data, not product feedback, and will not be repurposed.

Keep exactly the quick private flow, two audience presentations, one required
wish, optional clearable topic and importance, and a minimal platform-review
destination. No public board, voting, attachments, email, AI, roadmap promises,
customer history, persistent drafts, assignment, reviewer notes or exports.

Three explicit implementation decisions resolve recommendations without
inventing a new product:

- **Review permission:** Deliberately map Wish List read/review/configuration
  to the existing canonical Capavate platform-admin authority. Enforce a named
  feature-specific reviewer guard backed by requireAdmin/current account status;
  partner managing-partner/admin seats receive none of those rights.
  This is an explicit cross-tenant platform-review capability, not an omitted
  tenant filter. No new general-purpose permission-management system.
- **Activation (owner delivery amendment):** One dedicated database-backed
  settings row, seeded ON once per the owner's latest explicit instruction.
  The minimal Admin inbox has an audited, versioned enable/disable control.
  First-install submissions are enabled. Existing Admin settings are preserved;
  later changes use the audited, versioned control.
  Disabling never deletes wishes or prevents authorized review.
- **Privacy:** Add the accurate note that the wish is sent to Capavate's product
  team with account/workspace context. Use the existing privacy process and
  purpose-bound policy; invent no retention period or deletion scheduler.
  Extend existing subject export/anonymization narrowly for this new data
  class rather than introduce a new redaction workflow.

The database requirement does not imply using platform_config. Its held writer
is untouched. A reviewer suggestion to use an environment-only/hardcoded gate
was rejected because feature state must be durable and database-driven.

## Real-shell integration

The detailed route matrix is in SHELL_MATRIX_SOL.md. There are two active
left-navigation implementations, each with desktop/mobile variants:

- **AppShell:** Founder, investor and Admin. One provider/dialog per shell,
  shared footer launcher outside the scrollable navigation area. Preserve
  Legal & Privacy, company/role switching, account menu and logout.
- **CollectiveShell:** Collective and partner routes, including combined
  membership accounts. Add to the existing sidebar footer; do not add a second
  launcher in the nested PartnerShell page header.

There is no active collapsed desktop rail. Do not build one or modify the unused
generic sidebar primitive to manufacture coverage. Public/auth screens have no
launcher. A signed-in public page may inherit a shell but must not invent
company or partner scope.

Use existing Radix Dialog and Capavate red/light-mode tokens. Close the mobile
navigation before opening the modal; autofocus the textarea, trap focus,
preserve same-context drafts, and restore focus to the launcher or stable
mobile menu trigger. One visible launcher and one dialog in the active shell.

## Context and trust contract

The client provides an explicit surface locator from the actual shell and its
existing active-company context. It is a locator, never authority. Backend
code derives the profile and validates current session/account/membership on
every request; reject unsupported/forged fields and stale access.

| Surface | Scope | Profile and validation |
|---|---|---|
| founder | Captured company locator; otherwise legitimate account scope | Capavate; validate current membership of the captured company, never require equality with the process-local active-company preference |
| investor | Platform/account | Capavate; never assign a portfolio company |
| admin | Platform | Capavate; canonical platform-admin authority |
| partner | Session-resolved active partner organization | Partner; canonical current partner membership/contact, not viewed client company |
| collective | Platform/account | Capavate; no invented active chapter: current chapter selector is not durable active-context authority |
| authenticated account/public-shell context | Platform/account | Capavate; actual signed-in identity, no false company/partner |

Collective feedback is about using the service, not executing a paid/member
feature. An authenticated nonmember on the existing membership/apply shell may
submit platform-scoped feedback without being recorded as a chapter member.
This introduces no Collective membership or entitlement.

Safe source keys are a closed map of workspace labels/templates, never raw
URLs, route parameters, queries, fragments or tokens. The actor's actual role,
surface, scope and profile are separate stored facts. Backend permission checks
must not infer privilege from a URL substring or a supplied role label.

An in-flight attempt remains bound to its captured authorized context. Recheck
access to that original context; do not silently relabel to a newly selected
workspace. Stale responses may not update a new user's/context's UI.

## Database and server contract

Use the existing SQLite connection, migration ledger, signed-session middleware,
audit contract and durable rate-limit store. No protected engine changes.
Reserve the next confirmed free migration number, planned 0240, with identical
root and server mirrors.

Recommended narrow tables:

- Profile/topic membership and immutable identity, exact labels, order,
  primary/extended group, active flag and configuration version.
- Importance configuration with exactly the three approved values, no default.
- Singleton settings: activation, version and explicit abuse-control policy.
- Wish rows: non-guessable ID, canonical author/context, normalized text,
  optional values, submitted topic label/version, safe surface key, app version,
  server timestamps and reviewed flag/version.
- Actor/key uniqueness and canonical request fingerprint, either columns on
  the wish row or a linked durable idempotency table. Never expose fingerprints
  in the inbox.

Seed approved taxonomy/settings once through the additive migration. No
startup upsert may overwrite legitimate later database changes. No historical
wishes, fake authors or invented reviewer records.

Wish text is plain text, trimmed at edges, CRLF/CR normalized to LF, length
1–1,000 Unicode code points on both client and server. Preserve internal
newlines. Null topic/importance are meaningful and persist as null.

Submission order:

1. Authenticate and enforce account/read-only restrictions.
2. Validate the explicit context locator against canonical access.
3. Normalize/fingerprint the frozen request, including its validated scope.
4. In one write transaction, resolve the unique actor/key.
5. Same key/payload returns the original committed ID before current taxonomy,
   activation or new-wish rate checks; current access is still required.
6. Changed payload/context returns 409 without modifying the original.
7. For a new key, validate current activation, topic/profile/version/importance.
8. Apply the existing durable limiter for 10 newly created wishes/user/hour.
   Retries consume no additional allowance; failure/rollback creates no wish.
9. Insert and append the required audit event atomically; failure returns no
   success. Reuse prepareStrictAuditWrite, appendAdminAuditInTx and
   publishAuditEntryAfterCommit. Publish no audit mirror before commit.

Audit payloads contain IDs, action and safe state transition, not wish text.
Existing API access logging already uses route templates/status/duration
without response bodies and must remain unchanged.

Configuration returns verified context independently of optional choices.
A taxonomy read failure may return options-unavailable while allowing null/null
text-only submission; missing identity, scope, settings or persistence fails
closed. Never insert a hardcoded fallback topic array in the client.

Mount an exact-path intake JSON parser before the global parser: 8 KB, strict,
no inflation/raw-body copy; sanitize all malformed/oversize/media-type errors
without forwarding them to the global error logger. Use the existing KYC
transport pattern without changing unrelated parsing.
Use cookie-write origin/CSRF conventions and strict body shapes. No new
analytics system. Ordinary operational logging records safe error codes only.

## Minimal Admin review

Add one route/page to existing Admin navigation and reuse its components.
Provide a newest-first paginated list and detail with real DB counts and
consistent filters: profile/surface, topic, importance, date and new/reviewed.
Null options display/filter as Not specified. Use canonical authorized display
names; default list excludes raw email and broad profile copies.

Routine review changes only reviewed/unreviewed with optimistic versioning and
audit. Original text/author/topic/importance stay read-only. Privacy erasure is
the existing separately privileged exception, not a triage edit control.

## Two bounded implementation waves

### W1: Durable intake and review backend

Add migration, shared validation/types, context/permission service, transactional
submission/replay, configuration and reviewer list/detail/marker/activation.
Wire routes and narrow existing privacy hooks. Initial preflight used OFF;
the owner's later delivery instruction sets the first-install seed ON. Execute
closed real-DB and signed-session tests, three independent reviews/executions,
protected-file comparisons and a real build before advancing.

### W2: Shared modal, shell integration and Admin UI

Build the shared context-bound modal, launcher, mobile focus behavior and retry
state; wire both real shells and minimal Admin page. Execute component tests,
real compiled-app browser flows across profiles, failure/mutation proofs,
three independent reviews/executions, a real build and complete archive rehearsal.

Authors and independent reviewers must be distinguished. A reviewer may author
tests but must disclose that; no author-only rerun counts as independent product
review. Failed attempts remain in evidence.

## Acceptance coverage map

All supplied handover acceptance IDs are retained:

| Handover IDs | Required evidence |
|---|---|
| UX-01–06, REG-01–02 | Actual shell matrix, mount tests, desktop/mobile browser focus/navigation |
| UX-07–18 | Shared modal component tests plus text-only/optional/retry/context browser flows |
| AX-01–08 | Dialog semantics, keyboard trap/return, mobile/zoom/expanded scrolling and screenshot review; use current supported light theme |
| DB-01–05, DB-11–12 | Actual SQLite config/normalization/nullable-value/stale-topic tests |
| DB-06–10 | Concurrent connections, lost-response replay, changed-key-payload, rollback and restart tests |
| DB-13–14 | Fresh and exact-base upgrade migrations, repeat migration, unchanged existing taxonomy |
| SEC-01–12 | Signed-session unauthorized/context/role/demo/origin/log/rate and XSS tests |
| REV-01–06 | Real review read-back, filter/count parity, failure and concurrent marker tests |
| REG-03–04 | Protected identities and selected before/after regression test identities |
| REG-05 | Exact sealed full archive extraction, startup and wish-to-inbox read-back |

Required fault proofs: widen a scoped guard in a disposable test copy and
observe its negative test fail; force transaction/audit failure; drop a response
after commit; remove one shell mount from a fixture and observe coverage fail.
Restore and rerun. Never mutate production or weaken assertions.

## Release, preservation and remaining authority

Deliver full installer, exact-base patch, SHA-256 manifests/verifier, Avi install
and rollback guide, Shadie QA guide, acceptance mapping, assumptions/delta/
deferrals ledger, evidence and recovery note. Preserve every baseline file
except explicit reviewed deltas and regenerated builds/manifests.

The patch applies only to verified 26.59.0. The full package is cumulative for
the observed older host. Preserve all I1/R167 and host/runtime holds. Do not
change payment, subscription, cap-table, SPV, accreditation or legal text.

Rollback disables new exposure or restores the prior application while
retaining additive feedback/configuration/audit records. Validate baseline
startup against an upgraded private database; no table drops or ledger resets.

No production deployment, real wish submission, email, charge or privacy action
is authorized by these private build/test steps. Installation/live acceptance
must be described separately. The delivered first-install seed is ON per
the owner's explicit request. An Admin can disable it. The red launcher remains
visible while OFF and opens an honest explanation with no form or POST.
Admin inbox and its activation control remain reachable while OFF.
