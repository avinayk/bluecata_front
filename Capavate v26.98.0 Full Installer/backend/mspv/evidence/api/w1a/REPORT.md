# Wave 1 Group A report: authentication and durable operations (Partner Integration API hub, v26.88.0)

Worktree `/home/user/workspace/build/api_w1a`, branch `api/w1a`, base `2f63a772` (api/lead). The code commit this report describes is `2076734e`; the commit that adds this report and the gate logs is the next one on the branch (its hash is in the message to /root).

Nothing was mounted in `server/index.ts` or `server/lib/applyRouteGuards.ts`, nothing in `client/` was touched, the migration 0305 and `schema.ts` / `contracts.ts` are unchanged, no sacred file is changed (0 of the 30 changed files are in `sacred_baseline/SACRED_SHA256.txt`; `npm run sacred` exit 0).

## 1. What was built, file by file

All under `server/lib/partnerIntake/` unless a path says otherwise. 30 files, 7,575 inserted lines, no deletions outside this group's own files.

| File | Item | What it does |
|---|---|---|
| `reasonMessages.ts` | rules | One map of every reason code with its status and plain-English sentence (`reasonMessages`, `PARTNER_API_REASONS`, `PARTNER_ADMIN_REASONS`), `refusal(code)`, `requireReason`, `PartnerApiRateRefusal` (carries Retry-After), `refusalBody(err)` (an unlisted code leaves as the common 503), `isKnownReason`. Also `adminDetailMessages`, `refusalWithDetail`, `adminRefusalMessage`, `AUTHORITY_GUIDANCE_KEY`, `AUTHORITY_GUIDANCE_AUDIENCE` (AM-API-09). |
| `secretEnvelope.ts` | 1 | `PARTNER_API_KEK_V1..V9` (base64, exactly 32 bytes, else absent); refusal when any present version equals `MSPV_VAULT_KEY_V1`; AES-256-GCM with the layout and AAD of addendum 3.1 items 1 and 2; key check row in `partner_api_kek_check`; highest version encrypts, the row's version decrypts, no fallback; `emailHmac` from V1 only (AM-API-06); `kekStatus()` (writes nothing). Exports `encryptSecret`, `decryptSecret`, `emailHmac`, `kekStatus`. |
| `verifier.ts` | 2 | Async `crypto.scrypt`, N=2^15, r=8, p=1, 32 bytes, 16-byte salt, maxmem 64 MiB, `s3$N$r$p$salt$hash`, scheme `scrypt-s3`, in-flight limit from `partner_api.verifier.max_in_flight` (429 PARTNER_API_BUSY before any work), `timingSafeEqual`, dummy verification of the same cost for an unknown id. |
| `environment.ts` | 3 | `processEnvironment`, `readEnvironmentLock`, `assertEnvironmentUsable` (absent, unrecognised or different from the lock is 503), `writeEnvironmentLock` (once; confirmation text must equal the environment word), `assertMailModeAcceptable` (reads `getConfig().mode`, exported at `server/emailTransport.ts:91`, at call time), `normaliseTestRecipientDomains`, `readTestRecipientDomains`. |
| `configKeys.ts` | 4 | Seeds the eleven keys below through `ensurePlatformConfigKey` (`server/lib/platformConfigWriter.ts:259`); strict typed readers (`partnerApiConfig.*`) that answer 503 PARTNER_API_CONFIG_MISSING for a missing or out-of-bounds value and never substitute a default; `ensurePartnerApiConfigKeys()`. |
| `activityStore.ts` | 5 | `writeActivity` (contract), `writeActivityQuietly`, `listActivity` (cursor paging), the redaction guard (`unsafeKind`, `redactText`, `sanitiseSafeDetail`, `ActivityRedactionError`), and the helpers `inImmediate`, `newId`, `isoNow`. |
| `intakePartnerStore.ts` | 5 | Create, read, list, update (a history row per change), record agreement (append-only; a later version must differ), status with reasons. Every write needs a reason. |
| `integrationStore.ts` | 5 | Create (`disabled` only), read, list with counts, update limits under the ceilings, status; `readIntegration` (IntakeDeps), `readIntegrationLimits`. The lock trigger and parent-active trigger of 0305 surface as reason codes. |
| `keyStore.ts` | 5 | `issueKey` (id `pik_` + 24 hex, two 32-byte secrets shown once, scrypt verifier, envelope-encrypted signing secret, scopes allowlist, `pending`), `activateKey` (active-key cap from config), `revokeKey` (erases the ciphertext in the same update), `readKeyForAuth`, `openSigningSecret`, `touchKeyLastUsed` (own statement, outside the request transaction), `isKeyRevoked`. |
| `throttle.ts` | 8 | Adapter over `durableTick` (`server/lib/rateLimitStore.ts:182`), always `failClosed = true`; `chargePreAuth` (client address through `resolveRateLimitClientIp`, called not edited), `chargeRequest` (per key and per integration), `chargeWrites(principal, n)` (all or nothing). |
| `operations.ts` | 6 | `operations: OperationsApi` = `reserve`, `reserveBatch`, `markRunning`, `complete`, `refuse`, `hold`, `leaseNextChild`, `readBatch`; plus `batchCounts`, `finishParentIfDone`, `releaseChild`, `storableResponse` (allowlist), `listOperationsByState`, `listBatches`. |
| `batchExecutor.ts` | 7 | `runBatch`, `runInline`, `kickBatch`, `partnerIntakeBatchJob`, `findRunnableBatches`, `readLinkForOperation`, `completeFromLink`, `responseFromLink`, `reconcileHeldOperation`, `refuseHeldOperation`. |
| `signature.ts` | 8 | Canonical string of addendum section 3 over the raw body bytes, 300 s inclusive skew, `v1=<hex>`, `configuredAuthority` (PARTNER_API_AUTHORITY, else the https APP_URL host, never the request Host; absent or not https is 503). |
| `principal.ts` | 8 | Header grammar, duplicates refused, lookup, one verification of full cost, key status, start, expiry, scopes, environment, integration and partner status. |
| `transport.ts` | 8 | `createPartnerApiTransport()` (satisfies `PartnerApiAuth`, plus `sendRefusal` and `errorHandler`), the order of checks of addendum 3.3. |
| `routeGuard.ts` | 8 | `isPartnerApiPath(path)` (exact segments), `PARTNER_API_PREFIX`, `pathOnly`, `queryOnly`. |
| `api/router.ts` | 9 | `createPartnerApiRouter(auth)`, `registerStatusRoutes(router)`, `finishPartnerApiRouter(router)`, `routeSchemas`, `partnerHeaderSchemas`, `statusResponseSchema`, `partnerRefusalSchema`, `TRANSPORT_READ_ERRORS`, `TRANSPORT_WRITE_ERRORS`. |
| `admin/partnerAdminRoutes.ts` | 10 | `registerPartnerAdminRoutes(app)`: the 20 admin routes listed in section 3 below. |
| `server/__tests__/api_w1_a_world.ts` and eleven `api_w1_a_*.test.ts` | 11 | See section 5. |

## 2. Tables, scopes, configuration keys, environment variables

Tables written (all from migration 0305, none created here): `intake_partner`, `intake_partner_history`, `partner_api_environment_lock`, `partner_api_kek_check`, `partner_integration`, `partner_integration_key`, `partner_integration_activity`, `partner_integration_operation`. Tables read only: `partner_integration_company` and `partner_intake_cofounder` (Group B's rows, for the lease re-run rule, reconcile and the list counts), `guidance_record` (the authority record), `platform_config` (through the audited writer and reader), the rate-limit store (through `durableTick`).

Scopes (allowlist in `keyStore.PARTNER_SCOPES`): `companies:read`, `companies:write`, `invitations:resend`, `sponsorships:write`, `webhooks:manage`.

Configuration keys (key, bounds, default): `partner_api.limits.ceiling_read` 1 to 100000, 6000; `partner_api.limits.ceiling_write` 1 to 100000, 1200; `partner_api.active_keys.max` 1 to 20, 5; `partner_api.preauth.limit` 1 to 10000, 60; `partner_api.preauth.window_seconds` 1 to 3600, 60; `partner_api.verifier.max_in_flight` 1 to 8, 2; `partner_api.batch.inline_max` 1 to 500, 50; `partner_api.batch.item_max` 1 to 500, 500; `partner_api.invitation.send_per_minute` 1 to 600, 20; `partner_api.invitations.per_founder_max` 1 to 20, 3; `partner_api.expiry.batch_size` 1 to 2000, 200.

Environment variables read: `PARTNER_API_KEK_V1` to `V9`, `MSPV_VAULT_KEY_V1` (compared only), `PARTNER_API_ENVIRONMENT`, `PARTNER_API_AUTHORITY`, `APP_URL`.

No event and no guidance key was added by this group. No existing expression or copy was changed.

## 3. Routes

Partner API (machine), prefix `/api/v1/partner-integrations`: `GET /status` → `{ integrationStatus, partnerStatus, mode }`, any valid key, allowed when the integration or the partner is not active. Everything else under the prefix is Group B's or Group C's, registered on the router this group creates.

Admin, all with `requireAdmin` in the same form as the Wave 5 admin routes (`server/lib/pricingConsoleRoutes.ts:35` import and `:329` use; `server/lib/authMiddleware.ts:77`; `/api/admin/` is already covered by `server/lib/applyRouteGuards.ts:140`):

- `GET /api/admin/intake-partners`, `POST /api/admin/intake-partners`, `GET /api/admin/intake-partners/:id` (partner plus `history` and `integrations`), `PATCH /api/admin/intake-partners/:id`, `POST .../:id/agreement`, `POST .../:id/status`
- `GET /api/admin/partner-api/environment`, `POST /api/admin/partner-api/environment-lock`
- `GET /api/admin/partner-integrations`, `POST /api/admin/partner-integrations`, `GET .../:integrationId` (integration plus `keys`), `PATCH .../:integrationId`, `POST .../:integrationId/status`
- `POST .../:integrationId/keys` (201 `{ key, keyId, apiSecret, signingSecret }`), `POST .../keys/:keyId/activate`, `POST .../keys/:keyId/revoke`
- `GET .../:integrationId/activity?limit=&before=`
- `GET .../:integrationId/operations?state=held`, `POST .../operations/:id/reconcile`, `POST .../operations/:id/refuse`
- `GET .../:integrationId/batches`

Behaviour common to all of them: every answer, allowed or refused, carries `Cache-Control: no-store`; a refusal is `{ ok: false, error, message }`; every state-changing call needs `reason` (3 to 500 characters, else 400 REASON_REQUIRED) and writes exactly one activity row in the same transaction as the change; a refused state-changing call writes one activity row (outcome `refused`, or `failed` for a 5xx, empty detail) after nothing was changed; GETs write no activity row (/root's change 17). Admin action names in the activity row: `intake_partner.create`, `intake_partner.update`, `intake_partner.agreement`, `intake_partner.status`, `environment.lock`, `integration.create`, `integration.update`, `integration.status`, `key.issue`, `key.activate`, `key.revoke`, `operation.reconcile`, `operation.refuse`.

Readings confirmed to /root for Group C (AM-API-09): the activity cursor `before` is an activity row id of the same integration (unknown is 400), `limit` 1 to 200, default 50, order `created_at DESC, id DESC`; `signedAt` and `expiresAt` accept `YYYY-MM-DD` or a full ISO instant and are returned as ISO strings; all six limits are required on create with no server default; intake partners, integrations and keys lists are complete; held operations and batches return the newest 500 with `total` as the full count; activity is paged.

Not built here, by the file ownership table: `GET .../companies?state=` and `POST .../companies/:id/retry-send` (Group B).

## 4. What the lead must call, and where

1. At boot, before the first partner request: `ensurePartnerApiConfigKeys()` from `server/lib/partnerIntake/configKeys.ts`.
2. Before the global body parsers in `server/index.ts`:
   ```ts
   const auth = createPartnerApiTransport();                 // transport.ts
   const router = createPartnerApiRouter(auth);              // api/router.ts (GET /status is registered)
   // Group B's intake route registration on `router`, with IntakeDeps (below)
   // Group C's OpenAPI route registration on `router`
   finishPartnerApiRouter(router);                           // common 404 and the sanitising error handler
   app.use(PARTNER_API_PREFIX, router);                      // routeGuard.ts
   ```
   The order matters: a body parser that runs before the router consumes the stream and every partner write then answers 503 (tested in `api_w1_a_transport.test.ts`).
3. The global parser exclusion and the new branch in `server/lib/applyRouteGuards.ts` must both use `isPartnerApiPath(req.originalUrl)` from `routeGuard.ts`, so the three callers agree on what a partner path is.
4. `registerPartnerAdminRoutes(app)` from `admin/partnerAdminRoutes.ts`, after `registerRoutes` and before the `/api` 404.
5. `registerMspvScheduler(partnerIntakeBatchJob(runItem))` (`server/lib/mspvSchedulers.ts:55`; job `partner_intake_batch`, `defaultIntervalMinutes: 1`), where `runItem` is Group B's intake command.
6. IntakeDeps members this group provides: `operations` (`operations.ts`), `emailHmac` (`secretEnvelope.ts`), `assertMailModeAcceptable` (`environment.ts`), `config: partnerApiConfig` (`configKeys.ts`), `readIntegration` (`integrationStore.ts`), `writeActivity` (`activityStore.ts`).
7. The request path of `POST /company-batches` uses `runInline(parentId, runItem, partnerApiConfig.batchInlineMax())` and may use `kickBatch(parentId, runItem)` for the rest; both in `batchExecutor.ts`.

What a route finds after the transport ran: `res.locals.partnerPrincipal`, `res.locals.partnerAuth`, `res.locals.rawBody` (Buffer), `res.locals.partnerRequestId` (also sent as `X-Request-Id`), `res.locals.partnerIdempotencyKey` (writes), `res.locals.partnerRequestSha256`, and `req.body` (the parsed object, `{}` when there is no body).

## 5. Tests

Eleven files, 89 tests, all passing in one run (`gates/vitest_api_w1_a.log`; command: `mspv/tools/slot.sh env NODE_OPTIONS=--max-old-space-size=6144 npx vitest run --pool=threads --poolOptions.threads.singleThread=true server/__tests__/api_w1_a_*.test.ts`). Production code is mounted; the admin and transport tests drive real HTTP against the composed app. No existing test file was edited.

| File | Tests | Covers |
|---|---|---|
| `api_w1_a_envelope.test.ts` | 9 | layout, AAD binding across row, integration and purpose; tamper; wrong key and the key check; missing or malformed key; vault-key equality; highest version encrypts and no fallback; email value from V1 only (AM-API-06); erasure on revoke and nothing secret in the database file or the log |
| `api_w1_a_verifier.test.ts` | 6 | format, wrong secret, unknown id at the same cost, concurrency limit, blocking scrypt never imported by this group's modules |
| `api_w1_a_config.test.ts` | 4 | seeded defaults readable, missing and out-of-bounds are 503, seeding never changes an existing key |
| `api_w1_a_environment.test.ts` | 7 | absent, unrecognised, lock mismatch, lock immutability, mail mode matrix for test and live with and without the allowlist |
| `api_w1_a_signature.test.ts` | 5 | canonical string, replay inside and outside the skew, cross-key, cross-host, changed body, wrong authority |
| `api_w1_a_operations.test.ts` | 11 | replay, conflict, in progress, retired, batch reservation atomicity, ordinal uniqueness, duplicates refused at reservation, payload NULL at a terminal state, lease expiry, foreign batch reads as absent, stored-response allowlist, database protection of stored answers |
| `api_w1_a_batch.test.ts` | 9 | ordinal order, lease re-run rule (link row, none, unreadable), revoked key and inactive integration mid-batch, parent completion and counts, the three kinds of `runItem` failure, reconcile and refuse of a held operation |
| `api_w1_a_stores.test.ts` | 10 | history rows, reasons, agreement append-only, status rules, integration created disabled, limits above ceiling, authority record rules, active-key cap, key lifecycle |
| `api_w1_a_activity.test.ts` | 5 | the redaction guard (throws in tests, strips in production), cursor paging, immutability |
| `api_w1_a_transport.test.ts` | 15 | the order of checks over real HTTP, each refusal with status, reason code and no row changed; missing Idempotency-Key; 411 and 413 before a byte is read; a parser mounted first; another integration's batch answered exactly as an absent one; a revoked key stopped at once; activity rows for refusals after the key is verified |
| `api_w1_a_admin.test.ts` | 8 | the admin guard (401, 403), reason required, the section 3 shapes, no-store, the two secrets absent from the database file, the captured log and every other answer, held-operation routes |

## 6. Gates

Logs are under `mspv/evidence/api/w1a/gates/`. Where a gate is red, the comparison is against the Wave 6 lead's logs in `mspv/evidence/wave6/lead/gates_final/`. The unprefixed logs there (for example `lint_tenant_scope_fence.log`) are the ones taken at the current product code; the `base_*.log` files in that folder were taken before Wave 6 and differ from today's tree by Wave 6's own changes, so the like-for-like comparison is with the unprefixed ones.

| Gate | Result |
|---|---|
| tsc delta (`tsc.log`, `tsc_delta.txt`, `changed_files.txt`) | `baseline=705 candidate=705 added_in_changed_files=0`; exit 0. The 23 added and 23 removed are all in unchanged client files (message elision noise). |
| Tests | 11 files, 89 tests, all pass. |
| Silent-drop guard with the wave floor (`guard_floor.log`) | `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)`. INSERTION REGISTER: `0 container order record(s) lengthened by insertion`. The command exits 1 because of the historical baseline diff, which is the same as in the Wave 6 final log (same section counts). |
| `drop:restyle:wave` with the lead's capture (`drop_restyle_wave.log`) | Could not run as written: exit 2, "the capture is of a DIFFERENT TREE" (capture root is the main checkout, the tree under test is this worktree). See "Not done" below. Substitute evidence in `drop_restyle_wave_own_tree.log`: 0 client files changed since the base; a capture of this worktree and a verify against it show 0 disappearances and 0 per-file decreases in the wave delta; the baseline-diff part is line for line the same as the Wave 6 final `drop_restyle.log`. |
| `npm run reachability` | exit 1, identical to the Wave 6 final log (0 lines differ). |
| `lint:prohibition-fence` | exit 1, identical to the Wave 6 final log. |
| `lint:internal-language-fence` | exit 1, same 63 violations in 28 files; only the timing differs. |
| `lint:date-only-render-fence` | exit 1, same 9 violations in 8 files; only the timing differs. |
| `lint:money-exponent-fence` | exit 1, identical to the Wave 6 final log. |
| `lint:tenant-scope-fence` | exit 1, same findings; the only differing lines are the root path and the scanned file counts (1092 server files against 1072, 491 migration files against 489). |
| `lint:schema-path-parity` | exit 1, same findings; the differing lines are the lead's own 0305 and `schema.ts` pair (covered by a self-heal installer, already present at the base commit) and the totals that follow from it. |
| `npm run sacred` | exit 0. |
| `npm run migration:chain` | exit 1, `RESULT: FAIL` with the same pinned pre-existing failures as the Wave 6 final log (statement failure 0040, pinned postcondition 0000, one index warning); the only differing line is `files=277` against 276 (the lead's 0305). This group added no migration. |

No finding of any fence names a file of this group.

## 7. Decisions agreed with /root

Eighteen defaults were sent to /root before building and accepted, with three changes that are built as /root wrote them:

- Change 12: `runItem(handle, child, payload)` is called outside any transaction; on a result the child is completed in its own immediate transaction straight after; a refusal below 500 marks the child refused; a 5xx refusal releases the child to `reserved` and pauses the run; any other throw holds the child (ITEM_FAILED). A crash between the item's commit and the completion is recovered by the lease re-run rule.
- Change 17: admin GETs write no activity row; every state-changing admin call and key issuance does.
- Change 18 (AM-API-06): `emailHmac` derives its key from `PARTNER_API_KEK_V1` only, so a later key version cannot change any founder value; V1 absent is 503 for `emailHmac` only. Signing-secret encryption still uses the highest present version.

Later amendments, also built: AM-API-08 (`NOT_RESENDABLE`, 409, added to the reason map for Group B) and AM-API-09 (the authority record must exist, be `approved`, have key `partner_intake.email.claim_invitation` and audience `founder`; otherwise 400 VALIDATION_FAILED with the fixed admin sentence `adminDetailMessages.AUTHORITY_GUIDANCE_REQUIRED.message`).

## 8. Assumptions and observations, each with the contract passage it rests on

1. Reason codes beyond the Wave 1 list of W1_INTERFACES section 2. The map also holds `OPERATION_REFUSED`, `KEY_REVOKED`, `NOT_RESENDABLE` (AM-API-08) and the admin-only codes of section 3 and of this group's admin rules (`REASON_REQUIRED`, `AGREEMENT_REQUIRED`, `AGREEMENT_VERSION_UNCHANGED`, `STATUS_CHANGE_NOT_ALLOWED`, `ENVIRONMENT_LOCKED`, `ENVIRONMENT_MISMATCH`, `ENVIRONMENT_LOCK_REQUIRED`, `INTAKE_PARTNER_NOT_ACTIVE`, `INTEGRATION_EXISTS`, `LIMIT_ABOVE_CEILING`, `ACTIVE_KEY_LIMIT`, `KEY_NOT_PENDING`, `KEY_ALREADY_REVOKED`, `OPERATION_NOT_HELD`, `RECONCILE_INSTEAD`, `NOTHING_TO_RECONCILE`). Rests on: brief item 7 ("remaining children refused INTEGRATION_INACTIVE or KEY_REVOKED"), W1_INTERFACES section 3, /root's replies. Group C's OpenAPI document should list the machine ones.
2. Retirement. There is no retirement job in Wave 1; 410 OPERATION_RETIRED is computed at read time (a terminal operation whose stored answer is gone or that finished more than 90 days ago). Rests on: brief item 6 ("a 90-day retired operation → 410").
3. `invitationsPerDay` and the per-founder cap are stored and read here but enforced by Group B's intake command. Rests on: W1_INTERFACES file ownership (intakeCommand.ts, section 4.1 pre-checks).
4. Stored responses. Only the top-level fields in `STORED_RESPONSE_FIELDS` may be stored, and a value scan refuses a body that contains `@`, `PartnerKey `, or a 64-hex run anywhere except in `externalRef`; such a body is not stored and the call answers 503. Rests on: brief rule "the operation response store holds only allowlisted response bodies (Revision 1)". Group B was told the allowlist by /root; the value scan is the part to pass on.
5. Activity. Allowed partner reads write no activity row; partner-supplied strings must not be put into `safeDetail` (the guard throws in tests and strips in production). Admin reasons are stored in the activity detail through `redactText`. Rests on: brief item 5 (redaction guard) and BUILDER_COMMON security rules.
6. Refusals after the key is verified (environment 503, INTEGRATION_INACTIVE 403, and everything later) write one activity row with the integration and key ids; refusals before that write one log line with identifiers only. Rests on: addendum 3.3 and W1_INTERFACES section 3 (activity item shape).
7. Order of environment and key. The environment is checked after the key, so an unauthenticated caller of a server with no environment gets 401 and a caller with a valid key gets 503. Rests on: brief item 8 (principal: "lookup; verifier; environment; integration and partner status").
8. "Wrong mode" 401. A key whose integration is of the other environment can only exist in an inconsistent database, because the 0305 lock trigger refuses such an integration; the branch is kept and answers the common 401. Rests on: brief item 8 ("identical 401 ... wrong mode").
9. The request Host header is not signed and not compared; the configured authority is what is signed. Rests on: brief item 8 ("never the request Host").
10. `last_used_at` is updated at the end of a successful transport run, so a request the route then refuses (scope missing, 404 inside the router) still updates it. The transport test compares tables without that one column for those cases. Rests on: brief item 5 ("last_used_at update outside the request transaction").
11. The handle given to `reserveBatch` and the executor must be the application's own connection (`rawDb()`), because the batch's write charge is taken on it inside the reserving transaction. Rests on: brief item 6 ("per-item write charge through throttle.ts before reservation", "one immediate transaction").
12. A completed batch parent's stored counts are fixed at completion; a later reconcile of a held child changes the child; the admin batches list counts live from the children (`batchCounts`), and `readBatch` returns the children themselves, so a route that wants live counts has them. Rests on: brief item 7 ("the stored parent response (counts)").
13. The lease is exclusive through `lease_until` (a child whose lease has not passed is not leased again), `BATCH_LEASE_SECONDS = 300`. Rests on: addendum 4.2.
14. `kekStatus()` writes nothing: a key version with no check row yet is reported usable, and its check row is written by the first encrypt or decrypt. Found when the admin test showed a GET writing a row. Rests on: /root's change 17 and brief item 1 ("write on first sight of a usable version").
15. Admin date inputs accept `YYYY-MM-DD` or a full ISO instant; `signedAt` later than now and `expiresAt` not later than now are 400. A date-only `signedAt` of "today" entered east of UTC before UTC midnight would be refused; not reachable from Toronto. Rests on: W1_INTERFACES section 3, AM-API-09 (b).
16. The fixed admin sentence for the authority record is sent only by admin routes. The partner API always sends the map sentence, so no free text can reach a partner. Rests on: brief rule "every partner API failure is a stable reason code".

Observation on migration 0305 (no change requested): the agreement trigger does not forbid rewriting `agreement_sha256` in place under the same version by direct SQL; only the store prevents it (AGREEMENT_VERSION_UNCHANGED). Reported for the lead's judgement.

## 9. Not done, and why

- `npm run drop:restyle:wave -- mspv/evidence/api/floor/restyle_wave_pre_2763bf6a.json` cannot be run from a worktree: the tool refuses a capture whose root is another tree. This group changed no client file, and the substitute evidence is described in section 6. The lead can run the gate as written from the capture's own tree at integration.
- No pin test is named in this group's brief, so none was run beyond the eleven test files. The release pins are the lead's at integration.
- The two company admin routes of section 3 are Group B's.
- Nothing is mounted; the partner API and the admin routes answer only once the lead makes the calls of section 4. The tests compose the app with those calls themselves.

## 10. Commits on `api/w1a` after `2f63a772`

`96e4660c` reason codes and messages; `d3dd4eb3` item 1 secret envelope; `435bf63f` reason map additions (AM-API-08, AM-API-09); `b4c264a7` item 1 follow-up (`kekStatus` writes nothing); `fdf3a361` item 4; `2c65c325` item 2; `e37b8269` item 3; `1d94083e` item 5; `4f4b7599` item 6; `a49038ec` item 7; `cd428619` item 8; `bd920b2c` item 9; `541cec6f` item 10; `2076734e` item 11; then the commit that adds this report and the gate logs.
