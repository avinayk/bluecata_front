# Wish List frozen integration contract

OWNER DELIVERY AMENDMENT: first-install activation is ON, not OFF. Both
0240 mirrors seed submissions_enabled=1 and preserve existing saved settings
with ON CONFLICT DO NOTHING. This supersedes earlier OFF-seed wording below.
No permission, privacy, quota, or Admin-disable behavior is changed.

This file and the revision-2 interfaces in PRECODE_VERDICT_OPUS.md jointly
define W1/W2. Where they differ, this file controls. All changes below are
narrow resolutions of the independent preflight, not new product scope.

Revision 2, during W2 independent review: require `expected_user_id` in the
frozen POST body, echoed from verified config context. It is a non-granting
equality fence against the current signed-session user. A mismatch is 403
`WISH_SESSION_CHANGED`; missing/non-string is 400. It cannot select the author,
grant access or change store/digest semantics. The UI also refuses config whose
user differs from its verified identity and clears stale drafts on mismatch.
Reason: cross-tab login changes must not reattribute an earlier user's wish.
This narrow W1-route addition must be included in all final regression runs.

## Context

`WishSurface = founder | investor | partner | collective | admin | account`.
`account` covers authenticated public pages that legitimately display a shell.
It grants no workspace access and uses Capavate presentation.

`WishContextLocator = { surface, companyId?: string|null, partnerId?: string|null }`.
Company is allowed only for founder; partner equality locator only for partner.
Reject irrelevant non-null context IDs, unknown fields and invented scope.

The Wish List service NEVER uses the process-local active-company Map as
authority. Frontend passes its captured company locator and backend verifies
current membership/access to that exact company. No company substitution.
Null founder company is account scope only for a legitimate founder context;
do not fabricate a company for onboarding.

Config partner scope resolves through the existing partner membership system;
the returned partner ID is echoed on send to prevent silent attribution
changes if the session's resolved partner changes. Verify it against current
authorized membership/contact, never treat the client ID as authority.

`ResolvedWishContext` is as defined by Opus, with `account` included:
userId, surface, profileCode, activeRoleCode, scopeType, companyId, partnerId,
submissionKind. Supply this verified context in the config response.
No new opaque-context-token framework is needed; a client generation counter
and a stable identity key from these fields bind transient state.

## Public configuration and write

GET `/api/feedback/wishlist/config?surface=<enum>&companyId=<optional>&partnerId=<optional>`
returns:

```ts
{
  enabled: boolean;
  readOnly: boolean;
  context: ResolvedWishContext;
  profile: "capavate" | "partner";
  taxonomyVersion: number | null;
  topics: Array<{code:string;label:string;group:"primary"|"extended";order:number}> | null;
  topicsUnavailable: boolean;
  importance: Array<"nice_to_have"|"important"|"essential">;
}
```

Topic labels/order/profile membership are DB-authoritative. Importance is the
fixed approved enum; it is optional with no selected value. Client copy is
exactly Nice to have / Important / Essential. Shared text normalization is
CRLF/CR→LF, trim, reject lone surrogates, count Unicode code points; no NFC.

While activation is OFF, every authenticated real shell still displays the
red launcher. It opens the real dialog with “Wish List is not yet enabled for
submissions.” No form or send action is shown. Admin inbox/activation stays
reachable. While read-only/demo, show the existing restriction, no POST.

A verified context with `topicsUnavailable=true` permits text-only submission
with null topic. Do not fabricate fallback topics or remove typed text.
Identity/context failures show an error and Retry, not a silently guessed form.

POST `/api/feedback/wishes`:

```ts
// Header Idempotency-Key: 16..128 characters [A-Za-z0-9_-]
{
  wish: string;
  topic_code: string | null;
  importance_code: "nice_to_have" | "important" | "essential" | null;
  context_locator: WishContextLocator;
  source_route_key: string | null;
  taxonomy_version: number | null;
  expected_user_id: string;
}
```

Missing optional fields normalize to null. Required transport locator/key are
not extra form questions. Approved source-route keys:
`founder.workspace`, `investor.workspace`, `partner.workspace`,
`collective.workspace`, `admin.workspace`, `account.workspace`.
The server enforces consistency with the validated surface. Raw URLs are
rejected, not stored or logged.

201 new or 200 replay:
`{id:string,status:"received",created_at:string,replayed:boolean}`.
Errors: `{ok:false,error:<WishErrorCode>,message:string,retryAfterMs?:number}`.
Use the Opus codes/statuses, with `WISH_DISABLED=403`; limiter outage=503,
quota=429 plus Retry-After. Code/version changes do not invalidate an
otherwise authorized identical committed replay.

Freeze the entire attempted payload/key before send. Ambiguous network/5xx
failure retains a separate immutable retry attempt and disables editing that
attempt; “Retry same wish” resends it unchanged. A definitive 4xx validation
refusal permits editing and a fresh key. No silent edited-payload replay.
Context changes clear displayed drafts and invalidate async generations;
the original request remains bound to its captured scope.

## Admin wire and repository authorization

Use the routes and filter names in the revision-2 Opus contract:

- GET `/api/admin/feedback/wishes`
- GET `/api/admin/feedback/wishes/:id`
- PATCH `/api/admin/feedback/wishes/:id/review` with `{reviewed,rowVersion}`
- GET and PUT `/api/admin/feedback/settings`, PUT body
  `{enabled,expectedVersion,reason}`.

List response: `{items,total,nextCursor}`. `profile,surface,topic,importance,
review,from,to,cursor,limit` are optional validated filters. `none` selects
SQL NULL for topic/importance. Dates use YYYY-MM-DD UTC boundaries, from
inclusive and to inclusive calendar day; invalid/reversed ranges are errors.
Default limit 25, max 100. Counts use identical predicates without pagination.

Public reviewer fields use camelCase. Each item includes `id,wishText,
profileCode,surface,topicCode,topicLabel,importanceCode,reviewState,createdAt,
rowVersion,redactedAt`. Detail additionally includes canonical `authorName`,
`contextLabel,activeRoleCode,sourceRouteKey,appVersion,reviewedAt,reviewedBy`.
Do not return request keys, fingerprints, raw email or arbitrary profile data.
Use `[Removed through privacy process]` for redacted text and Not specified
for optional null values.

Authorization must exist inside the repository/service as well as the route:
list/get require explicit actorUserId and revalidate canonical platform-admin
authority/account status before unscoped reads. setReviewed and settings
mutations do the same. Create revalidates its server-resolved actor/scope at
the transaction boundary. Do not export an unguarded global list reader.

No reviewer-grant table, user management screen, custom-role framework,
redaction UI, export UI or classification editor is added.

## Privacy and settings

Use a dedicated `wishlist_settings` singleton, seeded disabled with version 1,
rateLimit 10 and rateWindowMs 3600000. Cap the supported window at one hour to
fit the shared limiter's retention. Existing rows are never overwritten at boot.
Missing settings/configuration must not be silently “repaired” on a GET.

The existing privacy subject export includes that user's own wishes.
The existing restricted Admin anonymization transaction redacts wish text and
zeroes its digest (preventing text-guessing and replay), increments row version,
and records redactedAt. No full text in audit history. If the table is absent
on an older schema, skip explicitly; a failed schema/read/redaction operation
aborts the erasure with its existing failure response, never claims zero.
No new deletion scheduler or retention period.

## Ownership after clearance

- Backend author: new shared/wishlist.ts, server/lib/wishlist* modules,
  server/lib/wishBodyTransport.ts, server/wishlistRoutes.ts, migration mirrors
  and new W1 tests. No existing-file edits without coordination.
- Frontend author in W2: new shared Wish List provider/dialog/launcher and
  Admin page plus component tests. Backend author owns shared/wishlist.ts.
- Main: index/parser and route registration, narrow gdprRoutes integration,
  existing AppShell/CollectiveShell/App.tsx integration, closed test runner,
  build/rehearsal/package and final handover.

Product edits remain blocked until all three reviewers clear this exact
contract. No dependency installs, changes to the frozen v26.59 tree, or
production writes are authorized.
