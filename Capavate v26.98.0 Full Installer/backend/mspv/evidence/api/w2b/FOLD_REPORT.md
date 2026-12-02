# Wave 2 post-build fold, Group B (durable partner delivery)

Worktree `/home/user/workspace/build/api_w2b_fix`, branch `api/w2b-fix`, cut from `api/lead` `45cb1c7e` (the integrated Wave 2 tree). Four items, one commit each, in the order they were done; a fifth commit adds this report and the evidence that belongs to no single item.

| Item | Finding | Amendment | Commit | Result |
|---|---|---|---|---|
| 4 | A-SF-03 | none (review A should-fix) | `f6358d76` | Reproduced, cause found and fixed (the cause, not an assertion) |
| 1 | C-MF-01 | AM-API-59 | `7e779407` | Fixed; one existing assertion moved with the lead's agreement |
| 2 | B-MF-02 | AM-API-56 (Group B part) | `f977e582` | Confirmed, no production change; new test |
| 3 | C-SF-03 | AM-API-61 | `70e80a19` | Built; one new test file (5 tests) and one new block in the administrator route tests |

Nothing under `client/` was touched (0 files). No migration, no sacred file, no configuration key and no reason code was added or changed. No existing test was removed. One existing assertion was changed, with the lead's agreement (section 6).

## 1. Item 4 (A-SF-03): the one-in-ten failure of `api_w2_b_webhook_store.test.ts`

Which it was: the cause, not an assertion. No assertion of the file was wrong and none was changed.

What happened. The file was run in a loop, one process per run through the slot, full output kept. The failure reproduced in runs 04, 05 and 06 of the first loop (three of six; the loop was then stopped by hand because the failure was in hand). Every failure is the same: `Error: Test timed out in 5000ms` on the first test of the file, once followed by the second test and by `Cannot read properties of undefined (reading 'close')` from `afterEach`, which is the clean-up of a world that never finished booting. The first test of the file is the one that loads the whole application; on this shared machine that took 4631 to 5129 ms in the six runs, and the file ran under vitest's default limit of 5000 ms per test because it set none. The other five Group B test files that boot the application already set a limit of their own (40 to 120 seconds).

The reading of the byte search at old lines 65 to 67 that the brief asked for: it never failed in any run, before or after. It searches the database file for the secret as text and as bytes after the write; nothing in it depends on time.

Fix. `vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })` with the `vi` import and a two-line comment, in the three Group B files that had no limit and boot the application in their first test:

| File | Old line to new line |
|---|---|
| `server/__tests__/api_w2_b_webhook_store.test.ts` | line 8 (import gains `vi`); after old line 17, new lines 18 to 21 |
| `server/__tests__/api_w2_b_event_queue.test.ts` | line 8 (import gains `vi`); after old line 16, new lines 17 to 20 |
| `server/__tests__/api_w2_b_config.test.ts` | line 8 (import gains `vi`); after old line 11, new lines 12 to 15 |

Proof. Before: `mspv/evidence/api/w2b/fold/flake_before/` (`SUMMARY.txt`, the three failing logs, `first_test_times.txt`). After: a second loop of twenty runs at the fixed file, `mspv/evidence/api/w2b/fold/flake_after/` (`SUMMARY.txt`, `first_test_times.txt`): 20 of 20 runs pass, 14 of 14 tests each. In 8 of those 20 runs the first test took 5000 ms or longer (4500 to 5474 ms over the twenty), so the same runs would have failed under the old limit. The full logs of both loops were kept under `/tmp/api-w2b-fold-scratch` while the work ran and are deleted with the scratch directory; the summaries and the failing logs are committed.

## 2. Item 1 (C-MF-01, AM-API-59): a NAT64 address is never public

Finding. `classifyIpv6` classified `64:ff9b::/96` and `64:ff9b:1::/48` by the IPv4 address in the last 32 bits, so `64:ff9b::8.8.8.8` answered `public`, and an address with other bits between the prefix and the IPv4 address was not caught by the NAT64 branch at all.

Change, `server/lib/partnerIntake/delivery/addressValidation.ts`:

- Header comment: old lines 29 to 30 become new lines 29 to 33 (NAT64 is taken out of the list of forms classified by their embedded IPv4 address and gets its own three-line rule).
- `classifyIpv6`: old lines 139 to 140 become new lines 142 to 146. Any address whose first two groups are `64:ff9b` is handled here. If groups 3 to 6 are all zero (`64:ff9b::/96`) the class is that of the embedded IPv4 address, except that `public` becomes `reserved`. Everything else under the prefix, `64:ff9b:1::/48` included, is `reserved`.

Tests, `server/__tests__/api_w2_b_address_signing.test.ts`: seven new rows in the class table (new lines 83 to 89), among them the three addresses the item names (`64:ff9b::8.8.8.8`, `64:ff9b:0:1::8.8.8.8`, `64:ff9b:1:a00:1::8.8.8.8`, all `reserved`), and a new test at new lines 116 to 130, "never calls a NAT64 address public, whatever IPv4 address it carries, and refuses a name that answers one", which also runs each address through `resolveAndValidate` and expects the refusal. The two existing cases at lines 80 and 81 (`64:ff9b::169.254.169.254` is `metadata`, `64:ff9b::a00:1` is `private`) are unchanged and pass.

Result. Without the fix 2 tests fail (17 pass); with it 19 of 19 pass (`fold/item1_without_fix.log`, `fold/item1_with_fix.log`).

## 3. Item 2 (B-MF-02, AM-API-56, Group B part): no partner text on an activity row

No production line was changed. What was checked and what the new test pins:

- Administrator rows. `server/lib/partnerIntake/admin/deliveryAdminRoutes.ts:255` writes `{ reason: redactText(reason), ...result.detail }` for every allowed administrator change. That is the amendment's ruling for webhook activate and disable (no business row holds the reason). The same wrapper serves the administrator's register and replay, so the administrator's own reason is on those two rows as well, by the same rule (assumption 7). The existing helper `changed` in `api_w2_b_admin_routes.test.ts` asserts `row.detail.reason` on every one of them. These rows are read by platform administrators only.
- Partner rows. `server/lib/partnerIntake/api/webhookRoutes.ts` writes `safeDetail` in four places: line 353 (register: the endpoint id, the count of events, the signing version), lines 393 to 397 (change: the endpoint id, the status, the names of what changed taken from a fixed set, the signing version, the retired version numbers, the count of deliveries stopped), and lines 308 and 320 (a refusal or a fault: `{}`). None of them takes a value from the request body. (The brief cites the file as `webhookRoutes.ts`; its path is `server/lib/partnerIntake/api/webhookRoutes.ts`.)

Test, `server/__tests__/api_w2_b_partner_routes.test.ts`, new lines 483 to 545: "no text a partner sends on the change route reaches an activity row: not the address, the secret, a member name, a value or a reason". A partner sends recognisable text in every place a `PATCH /webhook-endpoints/:id` body can carry it (host, path and query of the address, an unknown member name and value, the `disable` value, an event name, a malformed secret, a `reason` member, a refused address, a body that is not JSON, a late address), on allowed and refused calls. No activity row contains any of it; every allowed row holds exactly the six fixed member names with the endpoint's id, a status, fixed names of what changed and whole numbers; every refused row holds `{}`; and the address is found where it belongs, on the endpoint row, so the search was not empty-handed.

Result. With one line of production code changed for the purpose (the address added to `safeDetail`) the test fails (`fold/item2_mutation_fails.log`); with the production code as it is, 13 of 13 pass (`fold/item2_passes.log`).

## 4. Item 3 (C-SF-03, AM-API-61): what ends with an intake partner

Finding. Moving an intake partner to `ended` changed the partner row only. Its keys stayed active with their signing-secret ciphertext, its integrations and webhook endpoints stayed as they were, and its signing versions stayed stored.

Design, as sent to the lead and accepted (a to d):

- a. A new file, `server/lib/partnerIntake/partnerEnd.ts` (64 lines), exports `endPartnerAccess(handle, { partnerId, reason, actorId, now })` and the type `PartnerEndCounts`. For every integration of the partner: every key that is not revoked is revoked through the existing `revokeKey` of `keyStore.ts` (which erases the ciphertext in its own statement); an integration that is not `disabled` is set to `disabled` through the existing `setIntegrationStatus`; the webhook endpoints are ended through the new store function of b.
- b. `server/lib/partnerIntake/delivery/webhookStore.ts`, insert only: new lines 464 to 495 after old line 463, the exported `endWebhooksOfIntegration(handle, { integrationId, actorId, now })`. For every endpoint of the integration: one statement sets `status = 'disabled'` and `active_signing_version = NULL` (so the database rule `partner_webhook_active_version` never sees an active version that is retired), then the queued deliveries are stopped through the existing `deadLetterQueuedForEndpoint` (`dead_letter`, `ENDPOINT_DISABLED`), then every unretired version is retired through the existing private `retireVersionsExcept` with an empty keep list (ciphertext erased in the same statement).
- c. `server/lib/partnerIntake/intakePartnerStore.ts` (Wave 1 Group A file), insert only, no existing line changed:
  - after old line 12, new line 13: the import of `endPartnerAccess` and `PartnerEndCounts`;
  - after old line 279, new lines 281 to 282: an optional fourth parameter of `setIntakePartnerStatus`, `onEnded?: (ended: PartnerEndCounts) => void`, with its one-line comment;
  - after old line 297 (the history row), new lines 301 to 303: a two-line comment and `if (status === "ended") onEnded?.(endPartnerAccess(...))`.
  The call is inside the `inImmediate` of the status move, so everything is one transaction with it.
- d. `server/lib/partnerIntake/admin/partnerAdminRoutes.ts` (Wave 1 Group A file), old lines 246 to 247 become new lines 246 to 248, the change the lead agreed. Old:
  - `const partner = setIntakePartnerStatus(ctx.handle, id, { status: b.status, reason, actorId: ctx.actorId, now: ctx.now });`
  - `return { body: partner, target: {...}, detail: { from: before?.status ?? null, to: partner.status } };`

  New:
  - `const taken: { ended?: Record<string, number> } = {};` (with a comment)
  - `const partner = setIntakePartnerStatus(ctx.handle, id, {...same...}, (counts) => { taken.ended = { ...counts }; });`
  - `return { body: partner, target: {...same...}, detail: { from: before?.status ?? null, to: partner.status, ...taken } };`

  The route already runs the store call and its activity row in one transaction (`change`, lines 153 to 165), so the move, everything it takes away and the one activity row commit together. The row's detail gains `ended: { integrationsDisabled, keysRevoked, endpointsDisabled, secretVersionsRetired, deliveriesDeadLettered }` for a move to `ended` only; for every other move the detail is exactly what it was. The answer body is unchanged.

Deliveries that are on the wire. A delivery in `delivering` at the moment of the move is left alone: its request has already left, and the delivery job settles it when the answer comes. Nothing is sent afterwards: the job stops queued rows of a disabled endpoint before it takes anything (`deliveryWorker.ts:432-440`), and its check straight before every request needs an active endpoint, an active integration and an active partner (`deliveryWorker.ts:345-348`). The lead asked for a test of this sentence; it is the fourth and fifth test below.

Tests.

`server/__tests__/api_w2_b_partner_end.test.ts` (new, 292 lines, 5 tests, production stores and the production delivery job against an isolated database):

1. "revokes every key, disables the integrations and endpoints, retires every signing secret and stops the waiting deliveries". The item's fixture (an active key; an endpoint with active version 1, a second version waiting and two queued deliveries) plus a key that is still pending, a key revoked earlier for its own reason, an endpoint that was never approved and an endpoint an administrator disabled earlier, and a second, equally busy partner. After the move: counts `{ integrationsDisabled: 1, keysRevoked: 2, endpointsDisabled: 2, secretVersionsRetired: 4, deliveriesDeadLettered: 2 }`; every key revoked with zero-length ciphertext, the two live ones with this move's reason, administrator and time, the old one with its own; the integration `disabled` and refused when set to `active` again; all three endpoints `disabled` with no active version; all four versions retired with zero-length ciphertext; no ciphertext of the partner left in either table; both deliveries `dead_letter` with `ENDPOINT_DISABLED`; one history row with the reason; no activity row written by the store; the other partner byte for byte as it was; a second move refused.
2. "a fault in the last step leaves the partner and everything of it exactly as it was". A fixture trigger makes the retirement of the signing versions fail; the partner, its history, keys, integration, endpoints, versions and deliveries are identical to before and the key still holds its ciphertext. Without the trigger the same move goes through.
3. "a move that is not to `ended` takes nothing away; an integration disabled earlier is left as it was; a partner with nothing reports zeros". Suspend and resume change nothing below the partner and report nothing; a partner whose integration was already disabled keeps that row untouched and loses its key; a partner with no integration reports five zeros.
4. "a request already on the wire settles; a delivery that is queued afterwards is never sent". Two requests are held on the wire by the test's sender; the partner is ended (0 deliveries stopped, both rows still `delivering`); one is answered 204 and one 503; the job settles them as `delivered` and back to `queued`; the next run stops the queued row with `ENDPOINT_DISABLED` without taking it, looking up a name or making a request; an event of the ended partner afterwards creates no delivery; the sender was called twice in all.
5. "a delivery that was taken but not yet sent when the partner is ended is stopped straight before the request". The partner is ended while the name is being resolved; the row ends `dead_letter`, `ENDPOINT_DISABLED`, 0 attempts, and the sender is never called.

`server/__tests__/api_w2_b_admin_routes.test.ts`, new lines 576 to 640 (a new block before "item 6: deliveries and replay", no existing line changed): "the move to ended writes its one activity row with what it took away, and the administrator's lists show the result". Through the real route with a real administrator session: a move to `suspended` writes detail `{ reason, from: "active", to: "suspended" }` and takes nothing; the move to `ended` writes exactly one allowed row with `{ reason, from: "suspended", to: "ended", ended: { integrationsDisabled: 1, keysRevoked: 1, endpointsDisabled: 1, secretVersionsRetired: 2, deliveriesDeadLettered: 2 } }`; the answer has the same members as before; the key is revoked by this administrator for this reason with no ciphertext; the administrator's webhook and delivery lists show the endpoint disabled with no versions and both deliveries stopped; the same move again is refused 409 `STATUS_CHANGE_NOT_ALLOWED` with one refused row and nothing stored changed.

Result. Without the fix (the one call in `intakePartnerStore.ts` made unreachable, everything else as committed): 5 of 5 fail in the new file and the new block fails (`fold/item3_without_fix.log`). With the fix: 5 of 5 and 14 of 14 (`fold/item3_with_fix.log`, section 7).

A note on the item's fixture, "an active endpoint with a pending second version". In this system a new secret writes the next version and returns the endpoint to status `pending` while version 1 stays its active version (`webhookStore.ts changeEndpoint`), so the fixture is exactly that state. An endpoint whose status is `active` at the moment of the move is covered by tests 4 and 5.

## 5. Assumptions

1. Item 3: each key revoked by the move records the administrator's reason for ending the partner as its `revoke_reason` and that administrator as `revoked_by`. A key revoked earlier keeps its own reason, administrator and time.
2. Item 3: an integration that is `active` or `suspended` becomes `disabled`; one that is already `disabled` is not rewritten and not counted.
3. Item 3: only `queued` deliveries are stopped by the move, with the existing code `ENDPOINT_DISABLED`. Rows in `delivering` are left to the delivery job; rows already `delivered` or `dead_letter` are not touched.
4. Item 3: an endpoint that was already disabled also loses its signing versions (the administrator's disable keeps them for a later activation, which an ended partner will never have). It is not counted in `endpointsDisabled`; its versions are counted in `secretVersionsRetired`. Its `updated_at` and `updated_by` move, because its active version is cleared.
5. Item 3: the `ended` member of the activity row holds five counts and nothing else. The reason on that row is the Wave 1 behaviour of this route and was not changed (the amendment keeps the Wave 1 administrator actions as they are).
6. Item 1: "no `64:ff9b::` prefix" is read as the whole of `64:ff9b::/32`, so an address such as `64:ff9b:2::8.8.8.8` is `reserved` too.
7. Item 2: the administrator's reason also stays on the administrator's webhook register and delivery replay rows, which the same wrapper writes; the amendment names activate and disable, and no business row holds the reason for the other two either.
8. Item 4: the same limit was added to `api_w2_b_event_queue.test.ts` and `api_w2_b_config.test.ts`, which had the same cause (no limit, the application loaded in the first test) although only the webhook store file was reported.
9. "Run every test file that imports a file you edited" was read as every server test file of this hub (every `api_w1_`, `api_w2_` file under `server/__tests__`, all of which load the partner modules through the shared test world or directly) plus the three client files that read the edited server sources as text. The client page tests that only import shared wording or client components were not run (section 9).

## 6. Pins

One existing assertion was edited, with the lead's agreement given in answer to my stop message: `server/__tests__/api_w2_b_address_signing.test.ts:82`, `["64:ff9b:1::7f00:1", "loopback"]` to `["64:ff9b:1::7f00:1", "reserved"]` (one word). The amendment makes `64:ff9b:1::/48` `reserved` whatever it carries, and the old line pinned the opposite.

Pins I believe move and did not edit: none. The two Wave 1 tests that end a partner, `api_w1_a_admin.test.ts:595-601` (through the route) and `api_w1_a_stores.test.ts:121-123` (through the store), pass unchanged, and so does every other file in section 7. Outside Group B's files, `intake_partner.status` appears in tests only as the action name; none asserts the detail of that row for a move to `ended`.

Checked for the lead: `mspv/packaging/docs/PARTNER_API_GUIDE.md` has no sentence about an intake partner being ended (the word appears there only for invitations, sponsorships and memberships), so no wording of the guide moves.

## 7. Tests run

Every file below was run after the last production edit, one vitest process per file, inside the shared slot (`mspv/tools/slot.sh`, `NODE_OPTIONS=--max-old-space-size=6144`, `--pool=threads --poolOptions.threads.singleThread=true`). To keep the wait for the shared slot bearable the slot was held for four files at a time, still one process per file and one process at a time. Output: `mspv/evidence/api/w2b/fold/vitest_fold_set.log` (the result lines of every file) and `vitest_fold_set_summary.txt`.

Result: 65 files, 768 tests, all pass, no file with a failure. The last column compares with the lead's run of the integrated tree (`mspv/evidence/api/lead/w2/tests/SUMMARY_first_run.txt`): the counts are the same in every file except the four this fold added tests to.

| File | Result | Against the lead's integrated run |
|---|---|---|
| `server/__tests__/api_w1_a_activity.test.ts` | exit 0, 5 passed (5) | same |
| `server/__tests__/api_w1_a_admin.test.ts` | exit 0, 10 passed (10) | same |
| `server/__tests__/api_w1_a_batch.test.ts` | exit 0, 9 passed (9) | same |
| `server/__tests__/api_w1_a_batch_seam.test.ts` | exit 0, 4 passed (4) | same |
| `server/__tests__/api_w1_a_config.test.ts` | exit 0, 4 passed (4) | same |
| `server/__tests__/api_w1_a_envelope.test.ts` | exit 0, 9 passed (9) | same |
| `server/__tests__/api_w1_a_environment.test.ts` | exit 0, 7 passed (7) | same |
| `server/__tests__/api_w1_a_operations.test.ts` | exit 0, 14 passed (14) | same |
| `server/__tests__/api_w1_a_signature.test.ts` | exit 0, 6 passed (6) | same |
| `server/__tests__/api_w1_a_stores.test.ts` | exit 0, 10 passed (10) | same |
| `server/__tests__/api_w1_a_transport.test.ts` | exit 0, 15 passed (15) | same |
| `server/__tests__/api_w1_a_transport_mount.test.ts` | exit 0, 7 passed (7) | same |
| `server/__tests__/api_w1_a_verifier.test.ts` | exit 0, 6 passed (6) | same |
| `server/__tests__/api_w1_b_claim_invitation.test.ts` | exit 0, 5 passed (5) | same |
| `server/__tests__/api_w1_b_company_admin_routes.test.ts` | exit 0, 9 passed (9) | same |
| `server/__tests__/api_w1_b_decline.test.ts` | exit 0, 14 passed (14) | same |
| `server/__tests__/api_w1_b_expiry_job.test.ts` | exit 0, 8 passed (8) | same |
| `server/__tests__/api_w1_b_fold_activity.test.ts` | exit 0, 7 passed (7) | same |
| `server/__tests__/api_w1_b_fold_admin_sends.test.ts` | exit 0, 6 passed (6) | same |
| `server/__tests__/api_w1_b_fold_cofounder_expiry.test.ts` | exit 0, 6 passed (6) | same |
| `server/__tests__/api_w1_b_fold_cofounder_role.test.ts` | exit 0, 6 passed (6) | same |
| `server/__tests__/api_w1_b_fold_cofounders_shared.test.ts` | exit 0, 6 passed (6) | same |
| `server/__tests__/api_w1_b_fold_copy.test.ts` | exit 0, 4 passed (4) | same |
| `server/__tests__/api_w1_b_fold_reasons.test.ts` | exit 0, 12 passed (12) | same |
| `server/__tests__/api_w1_b_fold_sender.test.ts` | exit 0, 18 passed (18) | same |
| `server/__tests__/api_w1_b_fold_visibility_application.test.ts` | exit 0, 11 passed (11) | same |
| `server/__tests__/api_w1_b_fold_visibility_promotion.test.ts` | exit 0, 13 passed (13) | same |
| `server/__tests__/api_w1_b_intake_authority.test.ts` | exit 0, 8 passed (8) | same |
| `server/__tests__/api_w1_b_intake_command.test.ts` | exit 0, 28 passed (28) | same |
| `server/__tests__/api_w1_b_intake_routes.test.ts` | exit 0, 5 passed (5) | same |
| `server/__tests__/api_w1_b_invitation_sender.test.ts` | exit 0, 10 passed (10) | same |
| `server/__tests__/api_w1_b_link_store.test.ts` | exit 0, 7 passed (7) | same |
| `server/__tests__/api_w1_b_non_reach.test.ts` | exit 0, 5 passed (5) | same |
| `server/__tests__/api_w1_b_profile_notice.test.ts` | exit 0, 13 passed (13) | same |
| `server/__tests__/api_w1_b_redeem_intake.test.ts` | exit 0, 14 passed (14) | same |
| `server/__tests__/api_w1_b_redeem_intake_existing_account.test.ts` | exit 0, 5 passed (5) | same |
| `server/__tests__/api_w1_b_soft_delete_minimise.test.ts` | exit 0, 5 passed (5) | same |
| `server/__tests__/api_w1_b_visibility.test.ts` | exit 0, 16 passed (16) | same |
| `server/__tests__/api_w1_c_admin_surfaces.test.ts` | exit 0, 22 passed (22) | same |
| `server/__tests__/api_w1_c_openapi.test.ts` | exit 0, 46 passed (46) | same |
| `server/__tests__/api_w1_c_partner_guide.test.ts` | exit 0, 6 passed (6) | same |
| `server/__tests__/api_w2_a_activation.test.ts` | exit 0, 13 passed (13) | same |
| `server/__tests__/api_w2_a_admin_routes.test.ts` | exit 0, 8 passed (8) | same |
| `server/__tests__/api_w2_a_expiry_job.test.ts` | exit 0, 7 passed (7) | same |
| `server/__tests__/api_w2_a_partner_routes.test.ts` | exit 0, 6 passed (6) | same |
| `server/__tests__/api_w2_a_plan_store.test.ts` | exit 0, 56 passed (56) | same |
| `server/__tests__/api_w2_a_receivables.test.ts` | exit 0, 8 passed (8) | same |
| `server/__tests__/api_w2_a_sponsorship_notice.test.ts` | exit 0, 6 passed (6) | same |
| `server/__tests__/api_w2_a_transfer.test.ts` | exit 0, 11 passed (11) | same |
| `server/__tests__/api_w2_b_address_signing.test.ts` | exit 0, 19 passed (19) | one test added (item 1); was 18 passed (18) |
| `server/__tests__/api_w2_b_admin_routes.test.ts` | exit 0, 14 passed (14) | one test added (item 3); was 13 passed (13) |
| `server/__tests__/api_w2_b_config.test.ts` | exit 0, 4 passed (4) | same |
| `server/__tests__/api_w2_b_delivery_worker.test.ts` | exit 0, 30 passed (30) | same |
| `server/__tests__/api_w2_b_event_queue.test.ts` | exit 0, 14 passed (14) | same |
| `server/__tests__/api_w2_b_partner_end.test.ts` | exit 0, 5 passed (5) | new file (item 3) |
| `server/__tests__/api_w2_b_partner_routes.test.ts` | exit 0, 13 passed (13) | one test added (item 2); was 12 passed (12) |
| `server/__tests__/api_w2_b_wave1_events.test.ts` | exit 0, 6 passed (6) | same |
| `server/__tests__/api_w2_b_webhook_store.test.ts` | exit 0, 14 passed (14) | same |
| `server/__tests__/api_w2_c_openapi.test.ts` | exit 0, 17 passed (17) | same |
| `server/__tests__/api_w2_c_openapi_wired.test.ts` | exit 0, 13 passed (13) | same |
| `server/__tests__/api_w2_c_partner_guide.test.ts` | exit 0, 22 passed (22) | same |
| `server/__tests__/api_w2_lead_event_seam.test.ts` | exit 0, 2 passed (2) | same |
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts` | exit 0, 20 passed (20) | same |
| `client/src/components/__tests__/api_w2_c_copy_static.test.ts` | exit 0, 24 passed (24) | same |
| `client/src/components/__tests__/api_w2_c_stored_words_static.test.ts` | exit 0, 15 passed (15) | same |

The set is: all 62 server test files of this hub (`api_w1_*`, `api_w2_*`), every one of which loads the partner modules, and the three client files that read the edited server sources as text (`api_w1_c_copy_static`, `api_w2_c_copy_static`, `api_w2_c_stored_words_static`). The four Wave 1 files whose pins the lead moved at integration (section 10 of this group's build report, `mspv/evidence/api/w2b/REPORT.md`) are green here.

## 8. Type check and gates

Type check, through the slot: `mspv/evidence/api/w2b/fold/gates/tsc.log`. `python3 mspv/tools/tsc_delta.py mspv/evidence/api/base/tsc_base_2763bf6a.txt <log> --changed <the 12 files of this fold>` prints `baseline=705 candidate=705 added=20 removed=20 added_in_changed_files=0 added_in_unchanged_files=20` and exits 0 (`gates/tsc_delta.txt`); all 20 added lines are marked NOISE by the tool (unchanged files, the tree path or the message elision differs). Compared by file, position and error code with the lead's log of the integrated tree (`mspv/evidence/api/lead/w2/gates/tsc_after_fix_98e145eb.log`), the two logs are identical: 705 errors each, 0 differences.

Gate set of BUILDER_COMMON, run from the worktree, one process at a time (`gates/*.log`, `gates/SUMMARY.txt`). Because several of these gates are red at the base for reasons that are not this hub's, each was also run on the tree this fold started from (`45cb1c7e`, exported to a scratch directory) and the two outputs were compared line by line (`gates/compare_before_after.txt`):

| Gate | Exit, before and after | Difference |
|---|---|---|
| guard with `--floor mspv/evidence/api/floor/guard_floor_2763bf6a.json` (through the slot) | 1 and 1 | none; the floor section reads `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)` |
| `npm run reachability` | 1 and 1 | none |
| `npm run lint:prohibition-fence` | 1 and 1 | none |
| `npm run lint:internal-language-fence` | 1 and 1 | none |
| `npm run lint:date-only-render-fence` | 1 and 1 | none |
| `npm run lint:money-exponent-fence` | 1 and 1 | none |
| `npm run lint:tenant-scope-fence` | 1 and 1 | one line: server files scanned 1131 to 1132 (the new file); no new finding |
| `npm run lint:schema-path-parity` | 1 and 1 | none |
| `npm run sacred` | 0 and 0 | none; no changed file is in `sacred_baseline/SACRED_SHA256.txt` |
| `npm run migration:chain` | 1 and 1 | none (no migration was added) |
| also run: `lint:formula-bytes`, `lint:percent-denominator-fence`, `lint:destructive-store-fence`, `lint:raise-literal-fence`, `lint:guidance-structural-fallback` | 1, 0, 0, 0, 0 both times | one line in the destructive store fence: production source files 2154 to 2155 (the new file) |

No line of any gate log names a file this fold changed.

Where a gate could not run: `npm run drop:restyle:wave -- mspv/evidence/api/floor/restyle_wave_pre_2763bf6a.json` exits 2 from a worktree, "the capture is of a DIFFERENT TREE" (the capture is of the main checkout; `gates/drop_restyle_wave.log`). This fold changed 0 files under `client/` and no file of a kind that can carry a styled element (`.tsx`, `.jsx`, `.css`, `.html`), so it cannot have removed one; the lead can run the gate as written from the capture's own tree.

## 9. What I did not do, and why

- Residual for the owner list (the lead's ruling: record it, do not build it in this fold). After a partner is ended an administrator can still register a webhook endpoint for its integration and activate it (`deliveryAdminRoutes.ts` checks neither the partner's nor the integration's status) and can still issue and activate a key (`keyStore.ts issueKey` and `activateKey` check neither), so new ciphertext can be stored for an ended partner. My exact reading: nothing can be sent or authenticated with it. The delivery job's check before every request needs an active endpoint, an active integration and an active partner (`deliveryWorker.ts:345-348`); the partner transport needs an active integration and an active partner as well as an active key (`principal.ts:99`, `:115`); the store refuses to make the integration active while its partner is not (`integrationStore.ts:292-294`) and so does the database trigger `partner_integration_parent_active` (migration 0305, lines 119 to 122); and `ended` is final. The first two points are read from the code; the third is also asserted by test 1 of the new file. Closing it means refusing those four administrator actions for an ended partner. Group A may close the key routes in Wave 3 if time allows; the webhook routes would be Group B's.
- Nothing was added to the administrator's pages. The counts are on the activity row and in no answer body; whether and how the activity page shows a row's detail is Group C's and was not looked at.
- The reason of the status move stays on the `intake_partner.status` activity row as Wave 1 built it, although the history row also holds it. The amendment AM-API-56 keeps the Wave 1 administrator actions as they are, and the row is Group A's.
- The client page tests of this hub that import only shared wording or client components were not rerun (they import no file this fold edited), for example `api_w1_c_profile_notice_dom`, `api_w1_b_redeem_intake_dom`, `api_w2_c_redeem_sponsorship_dom` and `api_w1_c_partner_pages_dom`.
- The whole repository suite was not run (BUILDER_COMMON: named files only). No build was run. No server was started on a fixed port.
- The three files `mspv/reviews/api/w2_postbuild/fold/GROUP_A.md`, `GROUP_B.md` and `GROUP_C.md` show as modified in this worktree (their first line names the commit the fold was cut from). That edit is the lead's; I did not make it, did not commit it and did not revert it.
- The first timing loop of item 4 was stopped by hand after run 06, once the failure had reproduced three times, instead of running to twenty. The second loop, after the fix, ran all twenty.
- An observation that is not mine to act on: Wave 1 store test files that boot the application in their first test without setting a limit would be exposed to the same 5000 ms default on a loaded machine. I did not check each of them and changed none; all of them passed in the run of section 7.

## 10. Standing rules

Nothing touched capavate.com or any live data; no SQL was run anywhere but in the isolated test databases the test world creates; no credential was written or printed. Every secret in these tests is random and made for one test; the committed test logs were searched for strings of 40 or more hexadecimal characters (every test secret is 64) and contain none. The only such strings in the evidence of this fold are the file hashes in `gates/sacred.log`. No functionality, route, label, widget or test was removed. Everything the move does is read from and written to the database; there is no in-memory substitute. Scratch files under `/tmp/api-w2b-fold-*` were deleted at the end.
