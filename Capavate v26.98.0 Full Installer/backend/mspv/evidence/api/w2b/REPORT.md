# Wave 2 Group B report: durable partner delivery (webhooks, events, delivery job) (Partner Integration API hub, v26.88.0)

Worktree `/home/user/workspace/build/api_w2b`, branch `api/w2b`. Started from `api/lead` at `32782dab`; `api/lead` `a574f5b9` (PATCH admitted as a signed write, AM-API-47) was merged before the routes were built, so every line number below is against `a574f5b9`. The code commits are listed in section 13; the commit that adds this report and the gate logs is the last one on the branch and its hash is in the message to /root.

Nothing was mounted in `server/index.ts`, `wire.ts` or `server/lib/applyRouteGuards.ts`. Nothing under `client/` was touched (0 client files changed). Migration 0307, `schema.ts`, `contracts.ts`, `mspvReleasePin.ts` and `scripts/verify-install.mjs` are unchanged. No sacred file is changed (0 of the 22 changed files are in `sacred_baseline/SACRED_SHA256.txt`; `npm run sacred` exit 0). No existing test was edited. No existing line of any Wave 1 file was changed or removed: `git diff --numstat a574f5b9..HEAD` shows 0 deleted lines in every file that existed before.

## 1. What was built, file by file

All under `server/lib/partnerIntake/` unless a path says otherwise. 22 files changed: 7 new production modules, 6 Wave 1 files with insert-only additions, 8 new test files and one shared test helper.

| File | Item | What it does |
|---|---|---|
| `delivery/webhookStore.ts` (new) | 1 | Endpoints (`pending`, `active`, `disabled`) and their numbered signing-secret versions. `registerEndpoint`, `changeEndpoint`, `activateEndpoint`, `disableEndpoint`, `readEndpoint`, `listEndpoints`, `readSigningVersion`, `requireWebhookUrl`, `requireSubscribedEvents`, `deadLetterQueuedForEndpoint`, `signingSecretRowId`, `WEBHOOK_EVENT_TYPES` (the six), `WEBHOOK_ID_RE` (`piw_` plus 24 hex), `WEBHOOK_SECRET_RE` (64 lower-case hex), `WEBHOOK_SECRET_PURPOSE` (`webhook-signing`). The secret is stored only through `encryptSecret` (purpose `webhook-signing`, bound to the integration and to the row id `<endpoint id>:<version>`). Nothing in this file decrypts and no function returns the ciphertext to a route. The endpoint limit is read from `partner_api.webhook.endpoints_max` at registration (endpoints that are not disabled are counted). |
| `delivery/eventQueue.ts` (new) | 2 | `queueEvent`, `queueOnboardingEvent`, `buildEnvelope`, `serialiseEnvelope`, `EventEnvelopeError`, `EVENT_DATA_FIELDS`, `eventDataKeys`, `ENVELOPE_MAX_BYTES` (2048), and what the admin pages read: `listDeliveries` (newest 500, total counts all), `readDelivery`, `deliveryCountsByEndpoint`, `replayDelivery`, `DELIVERY_STATES`, `DELIVERY_ID_RE` (`pid_` plus 24 hex). Event ids are `pie_` plus 24 hex. |
| `delivery/addressValidation.ts` (new) | 3 | `parseWebhookUrl` (syntax only, no network), `classifyAddress`, `resolveAndValidate` (resolve once, judge the whole answer), `systemResolver` (`dns.lookup` with `all: true`), `ADDRESS_REFUSAL_CLASSES`, `WEBHOOK_PORT` (443), `WEBHOOK_URL_MAX_LENGTH` (2048). |
| `delivery/signing.ts` (new) | 3 | `signWebhookBody`, `verifyWebhookSignature` (constant-time), `buildWebhookHeaders`, `WEBHOOK_HEADER`, `WEBHOOK_SIGNATURE_SCHEME` (`v1`), `WEBHOOK_USER_AGENT`. |
| `delivery/deliveryWorker.ts` (new) | 4 | `runDeliveryTick(now, options)`, `partnerWebhookDeliveryJob(options)` (job `partner_webhook_delivery`, `defaultIntervalMinutes: 1`), `postPinned`, `classifySendResult`, `retryDelayMs`, `DELIVERY_ERROR_CODES`. |
| `api/webhookRoutes.ts` (new) | 5 | `registerWebhookRoutes(router, options)`, `routeSchemas` (three entries), the request and response schemas, `WEBHOOK_SCOPE`. |
| `admin/deliveryAdminRoutes.ts` (new) | 6 | `registerDeliveryAdminRoutes(app, options)`: the six administrator routes of section 4. |
| `configKeys.ts` (insert-only) | 7 | Eight keys added to the one map, eight typed readers, and `readPartnerApiConfigOrNull` for the delivery job. |
| `reasonMessages.ts` (insert-only) | 5, 6 | Seven reason codes with their sentences, and eleven fixed sentences that tell an administrator why an address was refused (section 5). |
| `operations.ts` (insert-only) | 5 | Six field names added to `STORED_RESPONSE_FIELDS`. |
| `redeemIntake.ts`, `api/declineRoutes.ts`, `expiryJob.ts` (insert-only) | 2 | The three Wave 1 transactions queue their event (section 6). |
| `server/__tests__/api_w2_b_world.ts` and eight `api_w2_b_*.test.ts` (new) | 8 | Section 8. |

### How an endpoint and its secret versions behave (item 1, AM-API-11, AM-API-48)

- Registration writes the endpoint as `pending` and version 1 of the secret with the address it was registered for (`verified_url`), who registered it (`approved_by`) and when (`approved_at`). Those three columns never change afterwards.
- The pending version of an endpoint is its highest version that is not retired and is not the active one.
- A change of the address or of the secret writes a new version, retires the pending version it replaces (the ciphertext is erased in the same statement, as the 0307 trigger requires) and returns the endpoint to `pending`. A new address must come with a new secret (otherwise 400 `VALIDATION_FAILED`). The version that was active stays unretired so deliveries already queued keep a valid reference; they are held, not sent, until an administrator activates again.
- A change of the events alone is made in place and does not change the status.
- Activation, in one transaction: the pending version becomes the active one, every queued or in-flight delivery of the endpoint is pointed at it, every other version is retired and its ciphertext erased. Activation is refused when the endpoint's address differs from the address of the version being activated (AM-API-48).
- Disabling keeps the versions and stops what is waiting (`dead_letter`, `ENDPOINT_DISABLED`). A partner cannot change a disabled endpoint (409 `WEBHOOK_DISABLED`); an administrator can activate it again with the version it kept.

### How a delivery run works (item 4)

One run of `runDeliveryTick`:

1. Settings. Seven settings are read from `platform_config`. If any is absent or out of bounds the run sends nothing: deliveries that are due stay `queued`, are marked `CONFIG_MISSING`, and one log line names the settings. No default is used in their place.
2. Readiness. If the key-encryption key is not usable, or the process environment and the confirmed environment of the database do not agree, the run sends nothing and changes nothing (one log line).
3. Queued deliveries of a disabled endpoint stop: `dead_letter`, `ENDPOINT_DISABLED`.
4. Lease. One row at a time is taken with a single `UPDATE ... WHERE id = (SELECT ... LIMIT 1) RETURNING`. A row is due when it is `queued`, its `next_retry_at` has passed and its endpoint is `active`, or when it is `delivering` and its lease has run out. The lease lasts twice the timeout plus five seconds. At most `deliveries_per_tick` rows are taken in one run and at most `concurrency` are in flight at once.
5. Re-check, before every send and every replay: the integration and its partner are `active`, the integration is of this environment, the endpoint is `active` and still subscribed to the event, and, for every event except `company.expired` and `founder.invitation_declined`, the company's link is not `revoked` and the founder's latest `status` consent is `accepted`. A failed re-check ends the delivery (`dead_letter`, `RECHECK_FAILED`) and no request is made. The re-check is made a second time after the host name was resolved, straight before the request. An endpoint that went back to `pending` holds the delivery (`queued`, untouched).
6. Secret. The secret of the delivery's version is decrypted in memory for the one signing call and the buffer is overwritten straight after. A version that is retired or absent ends the delivery (`SECRET_UNAVAILABLE`). A secret that cannot be decrypted leaves the delivery `queued`, marked `SECRET_UNAVAILABLE`, with no attempt counted, to be looked at again after the backoff limit.
7. Address. The host name is resolved once and the whole answer is checked. A refused answer is a failed attempt (`ADDRESS_REFUSED`); an answer that does not come is `CONNECT_FAILED`.
8. Send. The stored envelope bytes, exactly as stored, are posted with the headers of `signing.ts`.
9. Outcome, written only by the run that still holds the lease:

| Answer | Result | `last_error_code` |
|---|---|---|
| 2xx | `delivered` | none |
| 408, 425 | retry | `HTTP_4XX` |
| 429 | retry | `HTTP_429` |
| 500 and above | retry | `HTTP_5XX` |
| timeout, no connection, TLS failure | retry | `TIMEOUT`, `CONNECT_FAILED`, `TLS_FAILED` |
| any other 4xx, 409 included | `dead_letter` at once | `HTTP_4XX` |
| 3xx | `dead_letter` at once; the redirect is never followed | `HTTP_3XX` |

A retry waits a random time between one second and `min(backoff_max_seconds, backoff_base_seconds * 2^(attempts - 1))` seconds (full jitter). When the attempts reach `attempt_max` the delivery is `dead_letter` with the last code. The response body is read only up to `response_max_bytes` and then discarded; it is never stored or logged. The status line decides: a 2xx with a body over the limit is delivered. `last_error_code` only ever holds one of the twelve values of `DELIVERY_ERROR_CODES`. The job writes no activity rows.

### How the connection is pinned (the brief asks for this to be stated exactly)

`postPinned` calls `https.request` with `host` and `servername` set to the approved host name, a `Host` header of the same name, and a `lookup` function that answers every question with the one address that `resolveAndValidate` just returned and never asks the network. Node calls that function instead of the resolver when it opens the socket, so the TCP connection goes to the validated address, the TLS handshake names the approved host (SNI), and the certificate is checked against the approved host name by Node's ordinary verification. The host name is therefore resolved exactly once per attempt; a name that answers differently a moment later cannot move the connection. Each request has its own agent with keep-alive off, sends `Connection: close`, and the agent is destroyed afterwards, so no socket opened for one address is reused for another. `rejectUnauthorized` is never set and certificate verification is never relaxed. `systemResolver` is `dns.lookup(hostname, { all: true })`.

### At least once

The attempt is counted before the request is sent and the outcome is written after the answer. If the process stops between the two, the row stays `delivering` until its lease runs out and is then sent again: the receiver may see the same event twice and drops the repeat by the `Idempotency-Key` header, which is the event id on every attempt and on a replay. A delivery is never marked delivered without a 2xx answer. Deliveries are not ordered; `occurredAt` in the envelope is the order of the events.

### What was not copied from the bridge (`server/bridgeStore.ts`, opened and cited as the brief requires)

- 307-314: the fallback secret. Here there is no fallback: a secret that is absent or cannot be decrypted means nothing is sent.
- 824-826: the in-memory outbox. Here the table row is the queue; nothing is held in memory between runs.
- 855-906: a 409 counted as delivered, a fixed limit of 5 attempts and `Math.min(60_000, 2^attempts * 1000)`. Here a 409 is a dead letter, and the attempt limit and the backoff come from settings.
- 916-934: a replay that resets the row. Here a replay is a new row that names the first.

## 2. Tables, scope, events, configuration keys, environment variables

Tables written (all from migration 0307 or earlier; none created here): `partner_integration_webhook`, `partner_integration_webhook_secret`, `partner_integration_event`, `partner_integration_delivery`; `partner_integration_activity` and `partner_integration_operation` through the Wave 1 stores. Tables read only: `partner_integration`, `intake_partner`, `partner_integration_company`, `partner_integration_founder_consent`, `platform_config`, `partner_api_environment_lock`, `partner_api_kek_check`.

Scope: `webhooks:manage` (already in `keyStore.PARTNER_SCOPES`; nothing added).

Events (the six of W2_INTERFACES section 5) and the keys of `data` for each, all required, nothing else admitted:

| Event | `data` keys | Queued by |
|---|---|---|
| `founder.invitation_accepted` | `companyId`, `externalRef`, `onboardingState` | this group, in `redeemIntake.ts` `applyIntakeClaim` |
| `founder.invitation_declined` | `companyId`, `externalRef`, `onboardingState` | this group, in `api/declineRoutes.ts` |
| `company.expired` | `companyId`, `externalRef`, `onboardingState` | this group, in `expiryJob.ts` |
| `sponsorship.activated` | `companyId`, `externalRef`, `onboardingState`, `planCode`, `periodStart`, `periodEnd` | Group A, through the seam |
| `membership.ending` | `companyId`, `externalRef`, `membershipState`, `periodEnd` | Group A, through the seam |
| `membership.ended` | `companyId`, `externalRef`, `membershipState`, `periodEnd` | Group A, through the seam |

Envelope: `{ eventId, eventType, schemaVersion: 1, occurredAt, data }`, stored once as text and never rewritten; those bytes are what is signed and sent.

Configuration keys added (key, bounds, default). The first six are AM-API-14, the seventh is the endpoint limit of W2_INTERFACES section 3, the eighth is the lead's answer K:

| Key | Bounds | Default |
|---|---|---|
| `partner_api.webhook.attempt_max` | 1 to 20 | 8 |
| `partner_api.webhook.backoff_base_seconds` | 1 to 3600 | 30 |
| `partner_api.webhook.backoff_max_seconds` | 60 to 86400 | 3600 |
| `partner_api.webhook.timeout_ms` | 1000 to 30000 | 10000 |
| `partner_api.webhook.response_max_bytes` | 0 to 65536 | 4096 |
| `partner_api.webhook.deliveries_per_tick` | 1 to 500 | 100 |
| `partner_api.webhook.endpoints_max` | 1 to 20 | 5 |
| `partner_api.webhook.concurrency` | 1 to 10 | 4 |

`PARTNER_API_CONFIG` now has 19 keys (11 of Wave 1 plus these 8) and `ensurePartnerApiConfigKeys()` answers `{ ensured: 19 }`. A request that needs a missing or out-of-bounds value answers 503 `PARTNER_API_CONFIG_MISSING`; the delivery job uses `readPartnerApiConfigOrNull`, which throws nothing and logs nothing, and marks the waiting deliveries `CONFIG_MISSING`.

Environment variables read: none new. The job reads `PARTNER_API_KEK_V1..V9` and `PARTNER_API_ENVIRONMENT` only through the Wave 1 functions `kekStatus`, `decryptSecret` and `processEnvironment`.

No guidance key was added by this group (Group C seeds them). No existing expression or copy was changed.

## 3. Partner routes (machine API, prefix `/api/v1/partner-integrations`)

All three need the scope `webhooks:manage`. The two writes are signed and need an `Idempotency-Key`; the transport has checked both before the route runs. `routeSchemas` describes all three for the API document.

| Route | Answer | Refusals of this group |
|---|---|---|
| `GET /webhook-endpoints` | 200 `{ items: [{ id, url, status, subscribedEvents, activeSigningVersion, pendingSigningVersion, createdAt, updatedAt }], total }` | none |
| `POST /webhook-endpoints` body `{ url, subscribedEvents, signingSecret }` | 201 `{ id, status: "pending", url, subscribedEvents, pendingSigningVersion }` | 400 `WEBHOOK_URL_INVALID`, 400 `WEBHOOK_EVENT_UNKNOWN`, 429 `WEBHOOK_LIMIT`, 400 `UNKNOWN_FIELD`, 400 `VALIDATION_FAILED`, 503 `PARTNER_API_CONFIG_MISSING` |
| `PATCH /webhook-endpoints/{id}` body: at least one of `url`, `subscribedEvents`, `signingSecret`, or `disable: true` alone | 200 `{ id, status, url, subscribedEvents, activeSigningVersion, pendingSigningVersion }` | 404 `NOT_FOUND` (an unknown id and another integration's id answer the same body), 409 `WEBHOOK_DISABLED`, 400 `WEBHOOK_URL_INVALID`, 400 `WEBHOOK_EVENT_UNKNOWN`, 400 `UNKNOWN_FIELD`, 400 `VALIDATION_FAILED` |

A write is one immediate transaction: the reservation of the Idempotency-Key (`operations.reserve`), the change, its activity row and the stored answer commit together. A refusal below 500 that depends on what is stored (the limit, a disabled endpoint) is kept as the answer of that key, so a repeat gets the same refusal. A refusal from the request alone (address, event, unknown member) is answered before the key is spent. A fault rolls everything back, the reservation included, so the same request can be sent again. No route opens a network connection. The secret is never sent back, logged, stored in an answer or written to an activity row.

Activity rows of the partner routes: action `webhook.register` with detail `{ endpointId, events (a count), signingVersion }`; action `webhook.change` with detail `{ endpointId, status, changed (names of what changed), signingVersion, retiredVersions, deadLettered }`; a refused or failed write has an empty detail. No row carries the address.

## 4. Administrator routes (all under `/api/admin/partner-integrations/:integrationId`, behind `requireAdmin`)

| Route | Answer |
|---|---|
| `GET /webhooks` | `{ items: [{ id, url, status, subscribedEvents, activeSigningVersion, pendingSigningVersion, verifiedAt, createdAt, updatedAt, deliveries: { queued, delivering, delivered, deadLetter } }], total }` |
| `POST /webhooks` body `{ url, subscribedEvents, signingSecret, reason }` | 201 the item, `pending` |
| `POST /webhooks/:id/activate` body `{ reason }` | the item |
| `POST /webhooks/:id/disable` body `{ reason }` | the item |
| `GET /deliveries?state=&endpointId=` | `{ items: [{ id, eventId, eventType, endpointId, status, attempts, nextRetryAt, lastHttpStatus, lastErrorCode, deliveredAt, replayedFromId, createdAt, updatedAt }], total }`, newest 500, `total` counts all |
| `POST /deliveries/:id/replay` body `{ reason }` | 201 the new delivery |

Common behaviour: every answer carries `Cache-Control: no-store`; a refusal is `{ ok: false, error, message }`; a read writes no activity row; a change needs `reason` (3 to 500 characters, else 400 `REASON_REQUIRED`) and writes exactly one activity row (actor kind `admin`), `allowed` in the same transaction as the change, `refused` or `failed` after nothing was changed. An unknown integration, endpoint or delivery, and one that belongs to another integration, answer the same 404.

Activation resolves the endpoint's host name once, bounded by `partner_api.webhook.timeout_ms`, and checks every address of the answer. If any address is not public the answer is 409 `WEBHOOK_ADDRESS_REFUSED` with a sentence that names the class of the address and never the address. No connection is opened to the endpoint and no test request is sent in this release (lead decision, W2_INTERFACES section 4): `verifiedAt` is the instant the address check passed and the administrator approved. Group C's guidance help should say so. The delivery job checks the address again before every request. An endpoint that is neither `pending` nor `disabled` answers 409 `WEBHOOK_NOT_PENDING` without any look-up.

Replay: only a delivery that is `delivered` or `dead_letter`, whose endpoint is not disabled, and that has no earlier replay still open; otherwise 409 `DELIVERY_NOT_REPLAYABLE`. The new row has `replayed_from_id` set, the same event (so the same stored bytes and the same `Idempotency-Key`), the endpoint's current active signing version, and its own attempts.

Activity detail of the administrator routes (ids and counts only; no address, secret or response):

| Action | Target | Detail |
|---|---|---|
| `webhook.register` | integration | `{ reason, endpointId, events (a count), signingVersion }` |
| `webhook.activate` | webhook endpoint | `{ reason, endpointId, signingVersion, deliveriesRepointed (a count), retiredVersions (the list of version numbers retired), addressesChecked (a count) }` |
| `webhook.disable` | webhook endpoint | `{ reason, endpointId, deadLettered (a count) }` |
| `delivery.replay` | delivery | `{ reason, deliveryId, replayedFromId, endpointId, eventId }` |

## 5. Reason codes and sentences added to `reasonMessages.ts`

Partner codes (in `PARTNER_API_REASONS`):

| Code | Status | Sentence |
|---|---|---|
| `WEBHOOK_URL_INVALID` | 400 | The webhook address is not accepted. Use an https address with a host name, no user name, no fragment and no secret in the query. |
| `WEBHOOK_EVENT_UNKNOWN` | 400 | One of the events is not one this API sends. Choose events from the list in the API guide. |
| `WEBHOOK_LIMIT` | 429 | This integration already has the most webhook endpoints allowed. Disable one before registering another. |
| `WEBHOOK_DISABLED` | 409 | This webhook endpoint is disabled. Ask Capavate to enable it again, or register a new endpoint. |

Administrator codes (in `PARTNER_ADMIN_REASONS`):

| Code | Status | Sentence |
|---|---|---|
| `WEBHOOK_NOT_PENDING` | 409 | Only a webhook endpoint that is waiting for approval or is disabled can be activated. |
| `WEBHOOK_ADDRESS_REFUSED` | 409 | The webhook address did not pass the address check, so the endpoint was not activated. |
| `DELIVERY_NOT_REPLAYABLE` | 409 | Only a delivery that was delivered or has stopped retrying can be sent again. |

Fixed administrator sentences under `WEBHOOK_ADDRESS_REFUSED` (in `adminDetailMessages`), one per class of address plus one for a changed address: `WEBHOOK_ADDRESS_PRIVATE`, `_LOOPBACK`, `_LINK_LOCAL`, `_METADATA`, `_UNSPECIFIED`, `_MULTICAST`, `_SHARED`, `_RESERVED`, `_INVALID`, `_UNRESOLVED`, and `WEBHOOK_ADDRESS_CHANGED`. Each says what kind of address the host name resolves to and what to ask the partner; none can carry an address (tested). The exact wording is in `reasonMessages.ts` lines 126 to 170 and was approved by /root as written.

`WEBHOOK_DISABLED` is beyond the six codes the brief lists; /root accepted it (answer E).

## 6. Edits to Wave 1 files, each old line to new line (all insert-only; line numbers against `a574f5b9`)

| File | Inserted after old line | New lines | What was inserted |
|---|---|---|---|
| `operations.ts` | 42 | 43 to 44 | In `STORED_RESPONSE_FIELDS`, before the closing `];`: one comment line and `"id", "status", "url", "subscribedEvents", "activeSigningVersion", "pendingSigningVersion",` |
| `redeemIntake.ts` | 35 | 36 | `import { queueOnboardingEvent } from "./delivery/eventQueue";` |
| `redeemIntake.ts` | 288 | 290 to 291 | In `applyIntakeClaim`, after the `company.claim` activity row (the last write of the function): one comment line and `queueOnboardingEvent(handle, { link, intakePartnerId: intake.intakePartnerId, eventType: "founder.invitation_accepted", occurredAt: now });` |
| `api/declineRoutes.ts` | 50 | 51 | the same import, from `"../delivery/eventQueue"` |
| `api/declineRoutes.ts` | 221 | 223 to 227 | Inside the existing `also` callback of the decline transaction, after `insertConsent(...)`: one comment line and the four-line call `queueOnboardingEvent(h, { link: endedLink, intakePartnerId: deps.readIntegration(h, endedLink.integrationId)?.intakePartnerId ?? "", eventType: "founder.invitation_declined", occurredAt: nowIso });` |
| `expiryJob.ts` | 30 | 31 | the same import, from `"./delivery/eventQueue"` |
| `expiryJob.ts` | 144 | 146 to 152 | In the options of `endUnclaimedCompany` inside the expiry transaction, after the `actor` line: one comment line and a new `also: (h, endedLink) => { queueOnboardingEvent(h, { ... eventType: "company.expired", occurredAt: nowIso }); },` (six lines). The call passed no `also` before. |
| `configKeys.ts` | 53 | 54 to 70 | One comment line and the eight key definitions in `PARTNER_API_CONFIG` |
| `configKeys.ts` | 90 | 108 to 124 | `readPartnerApiConfigOrNull` with its comment |
| `configKeys.ts` | 103 | 138 to 145 | The eight readers in `partnerApiConfig` |
| `reasonMessages.ts` | 55 | 56 to 60 | One comment line and the four partner codes |
| `reasonMessages.ts` | 76 | 82 to 85 | One comment line and the three administrator codes |
| `reasonMessages.ts` | 116 | 126 to 170 | One comment line and the eleven sentences of `adminDetailMessages` |

What the three event insertions mean for the Wave 1 transactions: the event is written on the same handle inside the same transaction, so it commits or rolls back with the business write. If the event cannot be written, the claim answers its existing 500 `REDEEM_PERSIST_FAILED`, the decline answers its existing 503 `PARTNER_API_UNAVAILABLE`, and the expiry leaves that one company as it was and ends it on the next run. All three are tested (`api_w2_b_wave1_events.test.ts`).

## 7. For Group A and Group C

The exact signature of the seam Group A's `sponsorship/eventSeam.ts` receives:

```ts
// server/lib/partnerIntake/delivery/eventQueue.ts
export interface QueueEventInput {
  integrationId: string;
  intakePartnerId: string;   // must be the partner the integration belongs to; a mismatch throws
  companyId: string;         // must equal data.companyId
  eventType: WebhookEventType; // one of the six
  sourceKind: string;        // what kind of row changed, for example "sponsorship"
  sourceId: string;          // its id
  sourceTransition: string;  // which change of it this is
  occurredAt: string;        // the instant of the business change, YYYY-MM-DDTHH:MM:SS.mmmZ
  data: Record<string, unknown>;
}
export type QueueEvent = (handle: any, input: QueueEventInput) => string;
export const queueEvent: QueueEvent;
```

It is synchronous, must be called on the handle of the caller's open transaction, and returns the event id. A repeat of the same (integration, event type, source kind, source id, source transition) writes nothing and returns the first id. It throws `EventEnvelopeError` (codes `EVENT_SOURCE_INVALID`, `EVENT_COMPANY_MISMATCH`, `EVENT_INTEGRATION_MISMATCH`, and the envelope codes for an unknown event, a key outside the list, a missing key, a value of the wrong kind or an envelope over 2048 bytes), which rolls back the caller's transaction. `sourceKind`, `sourceId` and `sourceTransition` must match `^[A-Za-z0-9_.:-]{1,120}$`. Value bounds: `companyId` and `planCode` 1 to 120 characters, `externalRef` 1 to 200, no control characters; `onboardingState` one of `invited`, `accepted`, `declined`, `expired`, `revoked`, `held`; `membershipState` `active` or `ended`; `periodStart` and `periodEnd` full instants with milliseconds and `Z`.

The signing vector for Group C's guide (recomputed independently with Node's `crypto` on the day of this report; also asserted in `api_w2_b_address_signing.test.ts`). The secret below is a published example, not a credential:

- Secret (64 hex characters; the key is its 32 decoded bytes): `0123456789abcdef` written four times in a row.
- Timestamp: `1794657605000`
- Body (239 bytes, exactly as written, no trailing line feed): `{"eventId":"pie_000000000000000000000001","eventType":"founder.invitation_accepted","schemaVersion":1,"occurredAt":"2026-11-14T12:00:00.000Z","data":{"companyId":"co_example_1","externalRef":"partner-ref-001","onboardingState":"accepted"}}`
- Signed bytes: the timestamp as decimal text, one line feed (0x0A), the body.
- HMAC-SHA256, lower-case hex: `370cdffba1e2a17213d563c4b2a608e793a53dd676fabe592201394b66a5b585`
- Header: `X-Capavate-Signature: v1=370cdffba1e2a17213d563c4b2a608e793a53dd676fabe592201394b66a5b585`

Headers of every delivery: `Content-Type: application/json`, `Content-Length`, `Idempotency-Key: <event id>`, `X-Capavate-Timestamp`, `X-Capavate-Signing-Version`, `X-Capavate-Signature: v1=<hex>`, `User-Agent: Capavate-Partner-Webhooks/1`, plus `Host` and `Connection: close` from the pinned request.

For Group C: add `WEBHOOK_URL_INVALID`, `WEBHOOK_EVENT_UNKNOWN`, `WEBHOOK_LIMIT` and `WEBHOOK_DISABLED` to `openapi.ts` `PARTNER_API_REASON_CODES` once (the document builder refuses a duplicate); seed `refusal.webhook_not_pending`, `refusal.webhook_address_refused` and `refusal.delivery_not_replayable`; seed the labels of the five new activity actions (`state.action_webhook_register`, `state.action_webhook_change`, `state.action_webhook_activate`, `state.action_webhook_disable`, `state.action_delivery_replay`) and of the two new operations (`state.operation_post_webhook_endpoints`, `state.operation_patch_webhook_endpoints_id`), which the Wave 1 copy test asks for (section 10, item 4); say in the activation help that no test request is sent.

## 8. Tests

Eight files, 111 tests, one file per process, all passing in the final run (`gates/vitest_api_w2_b.log`; command per file: `mspv/tools/slot.sh env NODE_OPTIONS=--max-old-space-size=6144 npx vitest run --reporter=verbose --pool=threads --poolOptions.threads.singleThread=true <file>`). Production code is used throughout; the partner routes run behind the real transport over real HTTP, the administrator routes behind the real administrator guard with a real sign-up and sign-in.

| File | Tests | Covers |
|---|---|---|
| `api_w2_b_address_signing.test.ts` | 18 | Every address the contract names in IPv4 (169.254.169.254, 169.254.170.2, multicast, 100.64.0.0/10, loopback, unspecified, the private ranges, the reserved ranges) and the public address on each side of every range; the IPv6 forms and every IPv6 address that carries an IPv4 address (mapped, compatible, NAT64, 6to4); the syntax rules of a registrable address; a name whose answer mixes one public and one private address is refused whole, whatever the order; the class is named and never the address; no answer, an empty answer and a failing resolver are `unresolved`; the resolver is asked exactly once; one fixed sentence per class; the signing vector; the exact headers; a receiver's check; malformed inputs; nothing secret in an error. |
| `api_w2_b_webhook_store.test.ts` | 14 | The secret is not readable after it is stored (not in any row as text, not in the database file, not in the log, not in any return value); version rotation; retirement erases the ciphertext; the database triggers; `endpoints_max`; a rewritten pending address is refused at activation; disable and re-activation. |
| `api_w2_b_event_queue.test.ts` | 14 | The envelope keys for each of the six events; a key outside the list throws, naming the key and never the value; the size bound; one queued delivery per endpoint that is active and subscribed, none for a pending, disabled, unsubscribed or foreign endpoint; an event with no destination is recorded alone; a repeat is a no-op that returns the first id; the active signing version at the moment of the event; partner, company and source checks; commit and rollback with the caller's transaction; the database refuses to change or delete an event; lists, counts and replay. |
| `api_w2_b_delivery_worker.test.ts` | 30 | 2xx delivered with the stored bytes, signed, to the approved name at the validated address, once; 409 is not an acknowledgement; a redirect is not followed; 429 and 503 retry with a growing wait and stop at the attempt limit; 404 stops at once; timeout (a receiver that never answers and one that answers late); an answer over the size limit; a failed re-check is `RECHECK_FAILED` with no request made; the second re-check after the look-up; two runs at the same moment never send the same delivery; recovery after the lease runs out, and the late answer of the run that lost the lease changes nothing; the per-run and at-once limits; a disabled endpoint; an endpoint back in `pending` holds its deliveries and then sends to the new address with the new secret; replay; a missing or out-of-bounds setting (`CONFIG_MISSING`, one log line); no usable key or unconfirmed environment; a secret that cannot be decrypted; a retired version; a refused or absent address answer; exactly one look-up per attempt; the scheduler definition; the pinned request and the certificate (below); what a run leaves behind (no secret, signature, address, answer or log line about a company, and no activity row). |
| `api_w2_b_partner_routes.test.ts` | 12 | Scope for all three routes; signature and Idempotency-Key; replay of the same key and request, conflict for the same key with another request; a stored refusal; a fault rolls the whole write back, the key included; address rules on both routes, before the key is spent; unknown event, malformed list, malformed secret, unknown member, a body that is not an object; another integration's endpoint and an absent endpoint are the same 404; the kinds of change; the limit; an out-of-bounds setting answers 503 and writes nothing; `routeSchemas`. |
| `api_w2_b_admin_routes.test.ts` | 13 | The guard (401 without a session, 403 for an ordinary user, nothing read or changed); the reason; an unknown body field; the shapes; registration and the limit; activation refused for every class with a sentence that names the class and never the address; a look-up that does not answer within the timeout; a successful activation and its counts; the rotation at activation; an address changed while it was being checked; disable, its effect on waiting deliveries, and re-activation; the delivery list and its filters; the replay rules; no address, secret or response in any activity row. |
| `api_w2_b_wave1_events.test.ts` | 6 | The claim, the decline and the expiry each queue their event exactly once, with the instant of the business write, for the active subscribed endpoints only; each rolls back together with the business write when either fails (faults made by temporary database triggers). |
| `api_w2_b_config.test.ts` | 4 | The eight keys after the eleven of Wave 1, nineteen in all; 503 for every reader and null for the job's reader while the keys are missing; seeded once through the one ensure call and a changed value kept; every bound. |

The local HTTPS test server and its certificate (the brief asks to show how). The shared helper `api_w2_b_world.ts` (`startHookServer`) makes a certificate authority and a server certificate for the made-up host name `hooks.partner.example` at run time with `/usr/bin/openssl`, in a directory under `/tmp/api-w2b-tls-*` that is removed when the server closes, and starts `https.createServer` on 127.0.0.1 at a free port above 5600 (5601 upward); the server stops when the test file ends. The test wraps the production sender `postPinned` and, for that one request, replaces the address and port with 127.0.0.1 and the test port and hands the run-time authority as the request's `ca` (`PinnedRequest.ca`, an optional member that the delivery run itself never sets). The host name, the server name of the handshake and the certificate check stay the production ones. Nothing global is relaxed: `NODE_TLS_REJECT_UNAUTHORIZED` is not set (asserted), `rejectUnauthorized` is set nowhere, no global agent is changed, and one test proves that the same server is refused (`TLS_FAILED`) by a request that is not given the authority and by one that asks under another name. No private key or certificate is in the repository.

Every Wave 1 test file of this hub (every file whose name starts `api_w1_`, server and client) was rerun on this branch, one per process (`gates/vitest_wave1_rerun.log` and `gates/vitest_wave1_rerun_rest.log`): see section 9 for the result and section 10 for the four files with reds that the ordered edits cause.

## 9. Gates

Logs are under `mspv/evidence/api/w2b/gates/`. Each fence log of this group ends with one added line, `<gate> exit=<code>`.

What the red gates are compared against. BUILDER_COMMON names the lead's logs `mspv/evidence/wave6/lead/gates_final/base_*.log`. Those were taken at release 26.86.0, before the Wave 1 work of this hub, so they differ from this branch in line numbers and counts for reasons that are not this group's (for example 276 migrations there, 279 here; 1070 server files there, 1121 here). The like-for-like comparison is therefore against the lead's logs of the Wave 1 fold, `mspv/evidence/api/lead/w1/fold/gates/<gate>.log.gz` (taken at `b454b5e4`, the product code of the fold this branch was cut from; the later lead commit `a574f5b9` that this branch merged changed four server files under `server/lib/partnerIntake` and one server test, and no client file). Both comparisons are saved in `gates/compare_with_lead_logs.txt`: the full diff against the fold logs, and against the Wave 6 base logs the count of differing lines (13, 3, 19, 7, 7, 267, 9 and 9 for the eight gates that have a base log; `sacred` has none), of which none names a file this group changed. No line of any of these nine logs names a file this group changed.

| Gate | Result |
|---|---|
| tsc delta (`tsc.log`, `tsc_delta.txt`, `changed_files.txt`) | `baseline=705 candidate=705 added=17 removed=17 added_in_changed_files=0 added_in_unchanged_files=17`; the delta tool exits 0. The 17 added and 17 removed are all in the unchanged file `client/src/pages/home/Home.tsx` (the same messages with a different tree path). No diagnostic in `tsc.log` names a file of this group. A first run found two type errors in this group's own test files; both were fixed (commit `0b5f893b`) and this is the run after the fix. |
| Group B tests (`vitest_api_w2_b.log`) | 8 files, 111 tests, all pass, every file run after the last edit. |
| Wave 1 tests rerun (`vitest_wave1_rerun.log`) | All 53 test files of this hub's Wave 1 (every tracked file named `api_w1_*.test.ts` or `.test.tsx`), one per process, with a second log `vitest_wave1_rerun_rest.log` for the last 30. 49 files green, 4 files red; 674 tests pass, 9 fail. The 9 failing tests are in `api_w1_a_config.test.ts` (3 of 4), `api_w1_a_operations.test.ts` (1 of 14), `api_w1_b_non_reach.test.ts` (2 of 5) and `client/src/components/__tests__/api_w1_c_copy_static.test.ts` (3 of 20). Each is an assertion that pins a list or a count that a brief item of this group lengthens; all are quoted in section 10, none was edited, and /root has taken each one as a pin the lead moves at integration. |
| Silent-drop guard with the wave floor (`guard_floor.log`) | `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s), relative to the floor emitted at 2026-11-14T14:09:23.764Z.` INSERTION REGISTER: `3 container order record(s) lengthened by insertion`, the same three lines as in the lead's fold log (`client/src/pages/admin/Dashboard.tsx` once and `client/src/pages/auth/Redeem.tsx` twice, all Wave 1). This group caused none: it changed no client file. The command exits 1 because of the historical baseline diff, as in the fold log. The informational list of items added since the historical baseline names this group's administrator routes (two GET and four POST in `admin/deliveryAdminRoutes.ts`); nothing of this group is listed as gone. |
| `drop:restyle:wave` with the lead's capture (`drop_restyle_wave.log`) | Could not run as written: exit 2, "the capture is of a DIFFERENT TREE" (the capture root is the main checkout, the tree under test is this worktree). Substitute evidence in `drop_restyle_wave_substitute.log`: 0 files changed under `client/` and 0 changed files of a kind that can carry a styled element (`.tsx`, `.jsx`, `.css`, `.html`), so no file this group touched can lose one. |
| `npm run reachability` | exit 1, identical to the fold log (0 lines differ). |
| `lint:prohibition-fence` | exit 1, identical to the fold log (0 lines differ). |
| `lint:internal-language-fence` | exit 1, same 63 violations in 28 files; only the timing line differs. |
| `lint:date-only-render-fence` | exit 1, same 9 violations in 8 files; only the timing line differs. |
| `lint:money-exponent-fence` | exit 1, identical to the fold log (0 lines differ). |
| `lint:tenant-scope-fence` | exit 1, same findings; the only differing lines are the tree root and the count of server files scanned (1121 against 1114: the seven new modules of this group). |
| `lint:schema-path-parity` | exit 1, identical to the fold log (0 lines differ). |
| `npm run sacred` | exit 0, identical to the fold log. |
| `npm run migration:chain` | exit 1, `RESULT: FAIL` with the same pinned earlier failures as the fold log (`statement failures: 1 (0040)`, `pinned postcondition failures: 1 (0000)`, `index warnings: 1`, `files=279`); the only differing lines are two log timestamps. This group added no migration. |
| Five further fences the lead ran at the fold, run here as an extra check (not in the BUILDER_COMMON list) | `lint:destructive-store-fence` exit 0 (2134 production files against 2127: the seven new modules), `lint:percent-denominator-fence` exit 0, `lint:raise-literal-fence` exit 0, `lint:formula-bytes` exit 1 as at the fold with 0 lines differing, `lint:guidance-structural-fallback` exit 0. Diffs in `compare_with_lead_logs.txt`, part D. |

No finding of any fence names a file of this group (`gates/compare_with_lead_logs.txt`, part C: 0 lines in each of the nine logs).

## 10. Pins for the lead (existing assertions this group's ordered edits turn red; none was edited)

/root has confirmed that all of these are the lead's to move at integration. Each is quoted with what it receives now and the new value.

1. `server/__tests__/api_w1_a_operations.test.ts:178-181` (1 of the file's 14 tests red). Cause: the six field names added to `STORED_RESPONSE_FIELDS` (brief item 5).

   ```ts
   expect(w.M.operations.STORED_RESPONSE_FIELDS).toEqual([
     "companyId", "externalRef", "onboardingState", "claimDeadlineAt", "invitationDelivery", "profile", "coFounders", "warnings", "resendCount",
     "batchId", "state", "counts", "accepted", "claimedAt", "expiredAt", "declinedAt", "error", "message", "field",
   ]);
   ```

   New value: those nineteen, then Group A's additions, then `"id", "status", "url", "subscribedEvents", "activeSigningVersion", "pendingSigningVersion"`, in the order the list has after the lead reconciles both groups.

2. `server/__tests__/api_w1_a_config.test.ts:28, 40, 53, 60` (3 of the file's 4 tests red). Cause: the eight configuration keys (brief item 7 and answer K).

   ```ts
   expect(Object.keys(C.partnerApiConfig).sort()).toEqual(Object.keys(EXPECTED).sort());   // line 28
   expect(C.ensurePartnerApiConfigKeys()).toEqual({ ensured: 11 });                          // lines 40 and 60
   expect(Number((w.handle.prepare("SELECT COUNT(*) AS n FROM platform_config WHERE key LIKE 'partner_api.%'").get() as any).n)).toBe(11);   // line 53
   ```

   New values: the test's `EXPECTED` table gains the eight webhook keys with the key, min, max and default of `configKeys.ts` lines 55 to 70 (the table in section 2 of this report); 11 becomes 19 on lines 40, 53 and 60. Line 53 is not reached today because line 40 fails first.

3. `server/__tests__/api_w1_b_non_reach.test.ts:167` (2 of the file's 5 tests red, reached from lines 266 and 290). Cause: the claim and the expiry now write their event in the same transaction (brief item 2), and the envelope carries `data.companyId` as W2_INTERFACES section 5 fixes it.

   ```ts
   expect(naming.filter((t) => !TABLES_THAT_MAY_NAME_IT.has(t)), `${stage}: unexpected tables`).toEqual([]);
   ```

   Received `["partner_integration_event"]`. New value: the set `TABLES_THAT_MAY_NAME_IT` at lines 54 to 59 gains `"partner_integration_event"`. `partner_integration_delivery` names no company (it holds the event id only) and needs no entry. The assertion at line 169 (no consortium, billing or entitlement table names the company) stays green.

4. `client/src/components/__tests__/api_w1_c_copy_static.test.ts` (3 of the file's 20 tests red).

   Lines 234 to 239, cause: the five new activity actions.

   ```ts
   expect([...actions].sort()).toEqual([
     "admin.company.retry_send", "cofounder.claim", "cofounder.expire", "company.claim", "company.create", "company.decline", "company.expire", "company_batch.reserve",
     "environment.lock", "intake_partner.agreement", "intake_partner.create", "intake_partner.status", "intake_partner.update",
     "integration.create", "integration.status", "integration.update", "invitation.resend", "invitation.send", "key.activate", "key.issue", "key.revoke",
     "operation.reconcile", "operation.refuse",
   ]);
   ```

   New value: those 23 plus `"delivery.replay"`, `"webhook.activate"`, `"webhook.change"`, `"webhook.disable"`, `"webhook.register"` in sorted order. Line 240 then needs Group C to seed `state.action_delivery_replay`, `state.action_webhook_activate`, `state.action_webhook_change`, `state.action_webhook_disable` and `state.action_webhook_register`.

   Line 249, cause: the new operation name.

   ```ts
   expect([...operations].sort()).toEqual(["POST /companies", "POST /companies/{id}/resend-invitation", "POST /company-batches"]);
   ```

   New value: those three plus `"POST /webhook-endpoints"`. The pattern on line 248 matches POST only, so this group's second operation, `OPERATION_WEBHOOK_CHANGE = "PATCH /webhook-endpoints/{id}"`, is stored on operation rows but is not seen by the test. To cover it the pattern needs PATCH as well, and the list then also holds `"PATCH /webhook-endpoints/{id}"`. Line 250 needs Group C to seed `state.operation_post_webhook_endpoints` and `state.operation_patch_webhook_endpoints_id`.

   Line 273, cause: the three administrator codes.

   ```ts
   expect(codes).toHaveLength(17);
   ```

   New value: 20. Line 274 needs Group C to seed `refusal.webhook_not_pending`, `refusal.webhook_address_refused` and `refusal.delivery_not_replayable`.

Pins this group does not touch and the lead already owns (W2_INTERFACES section 8): `mspvReleasePin.ts`, `scripts/verify-install.mjs`, and the OpenAPI path counts of `api_w1_c_openapi.test.ts`, which stay green on this branch (46 of 46) because nothing is mounted here and will move when the lead collects this group's `routeSchemas`.

## 11. Decisions agreed with /root, assumptions, and the contract passage each rests on

Agreed with /root before or during the build:

1. PATCH is a signed write in the transport (AM-API-47, `api/lead` `a574f5b9`). Rests on W2_INTERFACES section 3 (`PATCH /webhook-endpoints/{id}`, signed).
2. A version row is written at registration and at every change with `verified_url`, `approved_by` and `approved_at`; activation refuses when the endpoint's address differs from the pending version's address (AM-API-48). Rests on the appendix's `partner_integration_webhook_secret` columns and the brief's negative test "a rewritten pending URL".
3. The rotation policy at activation: the pending version becomes active, waiting deliveries are pointed at it, every other version is retired and erased, and the activity row carries the counts (answer D). Note: the row carries `deliveriesRepointed` as a count and `retiredVersions` as the list of version numbers that were retired, whose length is the count. Rests on Revision 1 "Webhook contract" (rotation) and brief item 1.
4. `WEBHOOK_DISABLED` 409 for a partner change to a disabled endpoint (answer E). Rests on brief item 1 (the three states) and W2_INTERFACES section 3.
5. Seven codes added in one insert-only block per map; the lead reconciles with Group A (answer F).
6. A 3xx is a dead letter with `HTTP_3XX`; 408 and 425 retry as `HTTP_4XX` (answer G). Rests on W2_INTERFACES section 5 (acknowledgement) and the brief rule "never follow a redirect". `HTTP_3XX` and `HTTP_4XX` are in the allowlist of this module in addition to the ten values listed in section 5.
7. The address rules at registration (answer H): https only; a host given by name with at least one dot, never by number; no user name or password; no fragment; no port other than 443; no query parameter whose name says it carries a credential (`token`, `secret`, `password`, `passwd`, `pwd`, `signature`, `sig`, `auth`, `credential`, `bearer`, `jwt`, `session`, `key`); at most 2048 characters; no `@` and no run of 64 hexadecimal characters anywhere, because the Wave 1 stored-answer and activity guards refuse to keep such text. Rests on Revision 1 "Webhook contract" (endpoint safety) and W2_INTERFACES section 3.
8. `partner_api.webhook.concurrency` (1 to 10, default 4) is a configuration key, not a constant (answer K, the AM-API-14 pattern).
9. One configuration map and one ensure call; the Wave 1 counts move at integration (second note, answer 1).
10. Answers C, I and J of the first note were accepted as proposed; what they cover is built as described in sections 1, 3 and 4 and in items 11 to 24 below. I can no longer quote the letter each of those three carried, so they are not mapped one to one here; the proposals themselves are in the notes /root received.

Assumptions made by this group (not separately asked, or following from the answers above):

11. Delivery is at least once and unordered. Rests on brief item 4 ("a crash between send and update is at most one duplicate delivery (documented at-least-once)").
12. The lease lasts twice the timeout plus five seconds (one timeout for the look-up, one for the request, five seconds for the writes around them). Rests on brief item 4 (lease with `UPDATE ... RETURNING`) and the `batchExecutor.ts` lease pattern.
13. A retry is never due sooner than one second after the attempt, so a retry is never sent by the run that scheduled it. Rests on W2_INTERFACES section 5 (full jitter).
14. The attempt is counted before the request is sent. Rests on brief item 4 (attempt cap, crash recovery).
15. A secret that cannot be decrypted leaves the delivery `queued` with `SECRET_UNAVAILABLE`, counts no attempt, and is looked at again after `backoff_max_seconds`; a version that is retired or absent ends the delivery. Rests on the brief rule "the worker refuses to send when configuration, secret or re-check is unavailable, it never guesses success".
16. A replay is refused while an earlier replay of the same delivery is still open, and for a disabled endpoint. Rests on W2_INTERFACES section 4 (`DELIVERY_NOT_REPLAYABLE`) and the unique delivery index of 0307.
17. The event's `created_at` is its `occurredAt`, and its deliveries are due from that instant. Rests on W2_INTERFACES section 5 (`next_retry_at = occurredAt`).
18. `queueEvent` refuses an event whose partner is not the integration's partner, whose `companyId` differs from `data.companyId`, or whose source parts are malformed, and the value bounds of section 7. Rests on W2_INTERFACES section 5 ("Nothing else ever enters `envelope_json`") and brief item 2 ("sizes bounded").
19. No verification connection at activation. Rests on W2_INTERFACES section 4 (lead decision) and brief item 6.
20. The address look-up at activation is bounded by `partner_api.webhook.timeout_ms`; a look-up that does not answer in time is `unresolved`. Rests on the BUILDER_COMMON rule that uncertainty is never treated as success.
21. A disabled endpoint may be activated again by an administrator with the version it kept. Rests on brief item 1 (states) and the sentence of `WEBHOOK_NOT_PENDING` approved by /root.
22. The whole partner write is one transaction, the reservation included. Rests on BUILDER_COMMON ("every new write of business state carries its activity row in the same transaction") and brief item 5 (`operations.reserve`).
23. The delivery job writes no activity rows; the delivery row itself is the record of each attempt. Rests on the brief rule "never store a response body, a URL in activity detail, an address or a secret" and on the activity table being the record of partner and administrator actions.
24. The founder re-check reads the latest `status` consent of the company's link and requires it to be `accepted`. Rests on W2_INTERFACES section 5 ("the founder's `status` consent row present and not withdrawn").
25. In the decline and the expiry, an integration that cannot be read stops the transaction: the partner id passed is then empty and `queueEvent` throws `EVENT_INTEGRATION_MISMATCH`. This branch is not separately tested, because an integration cannot be removed while its links exist. Rests on brief item 2 ("inside the decline transaction", "inside the expiry transaction").
26. The TLS tests hand a run-time authority as the `ca` of one request (approved by /root). Rests on brief item 8 ("never a global TLS relaxation").
27. `subscribedEvents` is stored and returned in the API's own order of the six events, whatever order the partner sent, and duplicates are refused. Rests on W2_INTERFACES section 3 ("events must be from the six").

## 12. Not done, and why

- `npm run drop:restyle:wave -- mspv/evidence/api/floor/restyle_wave_pre_2763bf6a.json` cannot be run from a worktree: the tool refuses a capture whose root is another tree. This group changed no client file; the substitute evidence is in section 9. The lead can run the gate as written from the capture's own tree after integration.
- Nothing is mounted. The partner routes, the administrator routes and the delivery job run only once the lead makes the calls of section 14. The tests compose the application with those calls themselves.
- The four reds of section 10 are left red on this branch, as the rules require; they are the lead's to move.
- `WEBHOOK_URL_INVALID`, `WEBHOOK_EVENT_UNKNOWN`, `WEBHOOK_LIMIT` and `WEBHOOK_DISABLED` are not in `openapi.ts` `PARTNER_API_REASON_CODES`; Group C adds them (answer E). Until then the API document built with this group's `routeSchemas` would name codes the list does not have.
- No guidance record is seeded by this group. Group C seeds the three refusal records, the five action records and the two operation records named in section 10, and the activation help.
- The whole repository test suite was not run. What was run: this group's eight files and all 53 Wave 1 files of this hub (section 9), which is more than the gate set asks for (the files this group wrote or changed; the brief names no pin test). No tracked test outside those names `partnerIntake`, `partner_integration` or `partner_api.`. The lead's integration run covers the rest.
- The branch in the decline and the expiry where the integration cannot be read is not separately tested (assumption 25).
- No verification connection is opened at activation, by the lead's decision (W2_INTERFACES section 4).
- Section 11, item 10: the answers of /root lettered C, I and J are not tied to their items by letter there.
- Sending was tested only against the local test server on 127.0.0.1. No request was made to any outside host, and nothing touched capavate.com or any live data.

## 13. Commits on `api/w2b` after the merge of `api/lead` `a574f5b9`

`1e401275` item 7, configuration keys; `851365c0` reason codes; `c864ad1d` item 3, address validation and signing; `94c8a5ca` item 1, webhook store; `0dcc6a8d` item 2, event queue and the three Wave 1 insertions; `d9dba427` item 4, delivery job; `e29294c3` item 5, partner routes and `STORED_RESPONSE_FIELDS`; `3dda72a3` item 6, administrator routes; `10fc3cd9` item 8, tests (address and signing, store, event queue, delivery job); `3098fb6e` item 8, tests (partner routes, administrator routes, Wave 1 events, configuration); `0b5f893b` item 8, test rows read in insertion order and two type fixes in the test helpers. The commit after `0b5f893b` adds this report and the gate logs.

## 14. What the lead must call, and where

1. On the partner router, before the OpenAPI route and before `finishPartnerApiRouter(router)`: `registerWebhookRoutes(router)` from `server/lib/partnerIntake/api/webhookRoutes.ts`.
2. For the API document: collect `routeSchemas` from `server/lib/partnerIntake/api/webhookRoutes.ts` with the other `routeSchemas` arrays (three entries: `GET /webhook-endpoints`, `POST /webhook-endpoints`, `PATCH /webhook-endpoints/{id}`).
3. With the other administrator routers, after the JSON body parser and before the `/api` 404: `registerDeliveryAdminRoutes(app)` from `server/lib/partnerIntake/admin/deliveryAdminRoutes.ts`.
4. `registerMspvScheduler(partnerWebhookDeliveryJob())` from `server/lib/partnerIntake/delivery/deliveryWorker.ts` (job `partner_webhook_delivery`, `defaultIntervalMinutes: 1`).
5. `ensurePartnerApiConfigKeys()` is already called at boot; it now seeds 19 keys. No new call.
6. Hand `queueEvent` from `server/lib/partnerIntake/delivery/eventQueue.ts` to Group A's `sponsorship/eventSeam.ts` (signature in section 7).
7. `openapi.ts` `PARTNER_API_REASON_CODES`: Group C adds `WEBHOOK_URL_INVALID`, `WEBHOOK_EVENT_UNKNOWN`, `WEBHOOK_LIMIT`, `WEBHOOK_DISABLED`, once.
8. Reconcile `STORED_RESPONSE_FIELDS` in `operations.ts` with Group A's additions.
9. Move the pins of section 10.
10. Group C seeds: `refusal.webhook_not_pending`, `refusal.webhook_address_refused`, `refusal.delivery_not_replayable`; `state.action_delivery_replay`, `state.action_webhook_activate`, `state.action_webhook_change`, `state.action_webhook_disable`, `state.action_webhook_register`; `state.operation_post_webhook_endpoints`, `state.operation_patch_webhook_endpoints_id`; and uses the signing vector of section 7 in the guide.

What a route of this group reads after the transport ran (`server/lib/partnerIntake/api/webhookRoutes.ts` lines 140 to 170): `res.locals.partnerPrincipal`, `res.locals.partnerRequestId`, `res.locals.partnerIdempotencyKey`, `res.locals.partnerRequestSha256` and, for the body, `res.locals.rawBody` (the bytes the request signature was checked over; the route parses them itself and does not read `req.body`).
