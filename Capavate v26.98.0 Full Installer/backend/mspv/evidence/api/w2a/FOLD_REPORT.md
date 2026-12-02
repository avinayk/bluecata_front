# Wave 2 post-build fold, Group A (sponsorship plans and money)

- Worktree: `/home/user/workspace/build/api_w2a_fix`, branch `api/w2a-fix`, from `api/lead` `45cb1c7e`.
- Head: the commit that carries this report; the last code commit is `89a9d104`.
- Five items, one commit each: `88c7978e` (item 1), `b73b8d87` (item 2), `309406e2` (item 3), `05bdf341` (item 4), `89a9d104` (item 5).
- Evidence: `mspv/evidence/api/w2a/fold/` (`tests/SUMMARY.txt`, `tests/WITHOUT_FIX.txt`, `gates/`).
- No client file, no migration, no guidance seed, no sacred file, no file of the "do not edit" list was changed. `git diff --stat 45cb1c7e 89a9d104 -- client shared` is empty.

"Without the fix" below always means: the library change of that item alone was taken out of the working tree (`git apply -R` of the item's `server/lib` patch), the proving test was run, and the change was put back. The tests stayed as committed.

## 1. Item 1: an unreadable sponsorship wording never stops the founder's claim

Finding B-MF-01, amendment AM-API-55 (server side). Commit `88c7978e`.

### Files and lines (old to new)

`server/lib/partnerIntake/sponsorship/activation.ts` (Group A file):

| Old | New | Change |
|---|---|---|
| 8 | 8-9 | header comment: the block says so and carries no wording when the wording cannot be read |
| (after 11) | 13 | header comment: no agreement is required then, and the sponsorship is held |
| (after 31) | 34 | import `PARTNER_INTAKE_SPONSORSHIP_HELD` |
| 38 | 41 | import `servedIntakeWordingOrNull` in place of `servedIntakeWording` (this file was the only user of the throwing reader here; the function itself is untouched in `intakeGuidance.ts`) |
| 56 | 59-64 | `IntakeSponsorshipView.wording` is `PartnerIntakeWording \| null`; new optional `wordingUnavailable?: true`; new optional `heldWording?: PartnerIntakeWording` |
| 73-74 | 81-82 | `PreparedSponsorshipConsent.shownEndDate` is `string \| null` |
| 89-90 | 97-99 | comment of `pendingSponsorshipView` |
| 95, 100 | 104, 110-113 | the view is built from the facts; a readable wording gives the old block; an unreadable one gives `wording: null, wordingUnavailable: true` and `heldWording` when that record can be read |
| (after 107) | 120-122 | comment of `prepareSponsorshipConsent` |
| 111 | 126-129 | input gains `wordingUnavailable?: boolean` |
| (after 114) | 133 | when `wordingUnavailable` is true: returns `{ sponsorshipId, shownEndDate: null, evidence: null }`, nothing required |
| 193 | 212-213 | `activateSponsorshipOnClaim` compares the shown end date only when one was shown |

`server/lib/partnerIntake/redeemIntake.ts` (Wave 1 Group B file; two edits):

| Old | New | Change |
|---|---|---|
| 151 | 151-152 | the comment gains one sentence: "AM-API-55: a sponsorship wording that cannot be read does not, the block then says `wordingUnavailable`." |
| (after 239) | 241 | inserted line `wordingUnavailable: intake.view.sponsorship?.wordingUnavailable === true,` in the call of `prepareSponsorshipConsent` |

Nothing else in that file changed. The linkage and status wordings keep their Wave 1 handling: unreadable answers 503.

The hold itself is the existing path: with `evidence` null, `conflictOf` in `activation.ts` answers `configuration_unreadable`, the sponsorship is written `held`, and no grant, obligation or event is written. That code was not changed.

### The shape sent to Group C (accepted by the lead as written)

Redeem preview, `intake.sponsorship`:

- readable: `{ planCode, displayName, sponsoredTermMonths, endsAtIfAcceptedToday, wording: { title, body, version } }` (unchanged);
- unreadable: `{ planCode, displayName, sponsoredTermMonths, endsAtIfAcceptedToday, wording: null, wordingUnavailable: true, heldWording?: { title, body, version } }`. `heldWording` is the record `partner_intake.sponsorship.held` when it can be read; when it is absent the page shows its own seeded wording of that record.

### Test

New file `server/__tests__/api_w2_a_fold_wording_unavailable.test.ts`, 6 tests over HTTP, with only the read of the sponsorship wording failing:

1. the preview says `wordingUnavailable`, carries no consent wording, carries the held explanation when that can be read;
2. the held explanation is left out when that cannot be read either;
3. a founder who agreed on text shown earlier and whose submission cannot read the wording: the claim succeeds, the sponsorship is `held` with `configuration_unreadable`, no grant, no obligation, no event, and the founder's sponsorship notice afterwards is the held notice;
4. a founder whose page showed the held explanation and sent no third agreement: the same;
5. when the wording can be read at submission and no agreement is sent: 400 `CONSENT_REQUIRED`, nothing written, and the claim then starts the sponsorship;
6. the linkage wording unreadable still answers 503 (Wave 1 handling, unchanged).

Result: 6 of 6 with the fix. Without the fix: 5 failed, 1 passed (503 `PARTNER_API_UNAVAILABLE` where 200 is expected; the sixth test is the unchanged Wave 1 behaviour and passes either way).

## 2. Item 2: reasons leave the activity rows where a business row holds them

Findings A-MF-01 and B-MF-02, amendment AM-API-56. Commit `b73b8d87`.

### Files and lines (old to new)

| File | Old | New | Change |
|---|---|---|---|
| `sponsorship/sponsorshipStore.ts` | (after 368) | 369-372 | comment: where the partner's reason lives |
| `sponsorship/sponsorshipStore.ts` | 394 | 398-399 | the partner's reason is no longer put in `safeDetail` of the PATCH activity row (a cancellation keeps it in `revoke_reason`) |
| `sponsorship/sponsorshipStore.ts` | 514 | 519-520 | the administrator's revoke reason is no longer put in `safeDetail` (kept in `revoke_reason`) |
| `sponsorship/obligationStore.ts` | 200-201 | 200-201 | the reason of a receivable move is no longer put in `safeDetail` (kept in `partner_sponsorship_obligation_history.reason`) |
| `sponsorship/planStore.ts` | 405 | 405-406 | `planActivity` takes `reason: string \| null` |
| `sponsorship/planStore.ts` | 424 | 425 | the reason is written only when it is not null |
| `sponsorship/planStore.ts` | 565 | 566 | `retirePlan` passes null (kept in `retire_reason`) |

Plan draft, plan activation and the retire that a newer version writes (supersede) keep the reason on the activity row, as the amendment says.

### Existing test lines moved, with the lead's agreement (answer to my question 1)

Each of these asserted that the activity row carries the reason; each now asserts that it does not, and the plan draft and activation assertions are unchanged.

| File | Old line | New lines | What it asserts now |
|---|---|---|---|
| `api_w2_a_admin_routes.test.ts` | 97 (helper `changed`) | 104-108 | the reason is on the activity row only for `admin.plan.draft` and `admin.plan.activate`; for every other action the row has no `reason` and the text is not in `safe_detail_json` |
| `api_w2_a_admin_routes.test.ts` | 365 | 379-381 | plan retire: detail is exactly `{ planId, version }` |
| `api_w2_a_admin_routes.test.ts` | 441 | 459-461 | admin revoke: detail is exactly `{ companyId, fromState }` |
| `api_w2_a_admin_routes.test.ts` | 525 | 547-549 | write-off: detail is exactly `{ companyId, fromState, toState }` |
| `api_w2_a_plan_store.test.ts` | 234 | 234-237 | plan retire: detail is exactly `{ planId, version }` |
| `api_w2_a_receivables.test.ts` | 239 | 239-241 | invoiced: keys are `companyId, fromState, toState` |
| `api_w2_a_receivables.test.ts` | 257 | 261-263 | paid: detail without the reason; the history row carries it |
| `api_w2_a_partner_routes.test.ts` | 181 | 182 | tier change: detail is exactly `{ linkId, sponsorshipId, replacedSponsorshipId, planId, version }` |
| `api_w2_a_partner_routes.test.ts` | 276 | 280-281 | cancel: detail is exactly `{ linkId, sponsorshipId, version }` |

Other lines of those files that changed are the new cases, not moved assertions: `api_w2_a_admin_routes.test.ts` 85-91 (the list of actions that keep the reason), 94 (comment), 226-228 (`MONEY_REASON`, `MONEY_WORDS`), 373 (comment), 453-457 (the revoke of the held sponsorship uses the monetary reason; the response still carries it as `revokeReason`), 542-545 (the write-off uses the monetary reason and the history row is read), 567-578 (the closing sweep over every admin activity row also refuses the monetary words and a `reason` key outside draft, activate and supersede); `api_w2_a_partner_routes.test.ts` 165-166, 184-186, 268, 275, 283 (monetary reasons, and no activity row of the company contains them); `api_w2_a_receivables.test.ts` 254-256 (monetary reason for the paid move).

### Monetary-text cases added

- admin revoke and receivable write-off: "Wholesale of 950.00 EUR per company waived under the cohort agreement."
- partner tier change: "The cohort moved to the larger plan at 3,000.00 CAD wholesale."
- partner cancel: "The company left the cohort; the 1,200.00 CAD wholesale is withdrawn. Ask pat@partner.example for the details."
- receivable paid: "Bank statement of the day: 1,200.00 CAD wholesale received in full."

### Result

With the fix: `api_w2_a_admin_routes` 8 of 8, `api_w2_a_partner_routes` 6 of 6, `api_w2_a_plan_store` 56 of 56, `api_w2_a_receivables` 8 of 8. Without the fix: 4, 2, 1 and 3 failures.

### Lead rulings recorded here (answer to my question 2, option a)

- A tier change keeps the stored word `superseded_by_partner` in `revoke_reason` of the replaced row. The partner's reason for a tier change is required and validated, and is not kept anywhere: no column holds it.
- Group C rewords `mspv/packaging/docs/PARTNER_API_GUIDE.md:590` ("Capavate keeps it with its record of the change."), which is no longer true for a tier change. The lead tells Group C.
- A reason column for a plan change joins the owner-confirmation item under AM-API-56.

## 3. Item 3: the membership notice states the end of a partner-funded term

Finding B-MF-04, amendment AM-API-58 (server side). Commit `309406e2`.

### Files and lines (old to new)

`server/lib/partnerIntake/sponsorship/sponsorshipStore.ts`: new lines 425-444 (line numbers of that commit), `readLatestEndedSponsoredTermEnd(handle, companyId, nowIso): string | null`. It reads `ends_at` of the company's latest sponsorship row with status `active` or `ended` whose `ends_at` is at or before now. It is read only, installs nothing, and answers null on a database that has no `company_sponsorship` table.

`server/lib/membership/membershipNotice.ts` (MSPV Wave 1 file; not in `sacred_baseline/SACRED_SHA256.txt`, and `npm run sacred` prints "SACRED OK: 48/48"):

| Old | New | Change |
|---|---|---|
| (after 14) | 15-22 | header comment |
| (after 15) | 24 | import `rawDb` |
| (after 19) | 29 | import `readLatestEndedSponsoredTermEnd` |
| (after 109) | 120-124 | new field `sponsoredPeriodEnd: string \| null` on `MembershipNotice` |
| 126 `const periodEnd = periodEndOf(standing);` | 141-145 | `standingEnd` is the old value; `sponsoredEnd` is read only when the company has no access; the sponsored end stands as `periodEnd` unless a paid period ended at or after it |
| (after 147) | 167 | `sponsoredPeriodEnd` is set only in state `ended` when the sponsored end is the period end |

A company with access (its own paid standing, or a live grant) never reaches the sponsorship read, so it is never told that access ended.

### The shape sent to Group C (accepted by the lead as written)

The membership notice gains `sponsoredPeriodEnd: string | null`. It is set only when the state is `ended` because a partner-funded period ended and no paid standing exists; then `periodEnd === sponsoredPeriodEnd`, `daysLeft <= 0`, `dismissible` is false and `renewPath` is `/founder/billing`. In every other case it is null and every other field is as before. The sponsorship notice route is unchanged.

### Test

New file `server/__tests__/api_w2_a_fold_membership_notice.test.ts`, 7 tests:

1. (line 106) before the end: `current`, then `ending`, never a sponsored end;
2. (116) at the instant of the end and afterwards while the sweep has not run: `ended` on the sponsorship's date;
3. (126) the same once the sweep has ended the sponsorship;
4. (136) a company with its own paid membership is never told that access ended, before or after the sweep;
5. (152) when both are over the later end is stated, and a paid period that ended after the term is not called partner-funded;
6. (165) every other company is as it was: no sponsorship, a sponsorship that never started, a database without the table;
7. (187) the founder's notice route answers the sponsored end, and the renewal sweep sends the ordinary lapsed reminder (`founder_membership_lapsed`) once, naming that date; a second and third run send nothing (the test the lead asked for).

Result: 7 of 7 with the fix; 7 failed without it. `mspv_w1_20_membership_notice` 12 of 12, `mspv_w1_20b_membership_guidance_gate` 1 of 1 and `mspv_w1_20_membership_notice_dom` 9 of 9 are unchanged.

## 4. Item 4: the guards of a sponsorship change and of the ending sweep

Findings C-SF-01, C-SF-02 and A-SF-07, amendment AM-API-60. Commit `05bdf341`.

### Files and lines (old to new)

| File | Old | New | Change |
|---|---|---|---|
| `sponsorship/sponsorshipStore.ts` | (after 21) | 22 | import `readLinkById` |
| `sponsorship/sponsorshipStore.ts` | (after 372) | 374-377 | comment |
| `sponsorship/sponsorshipStore.ts` | (after 387) | 393-394 | inside the write transaction the link is read again; 409 `SPONSORSHIP_NOT_PENDING` unless it is `invited` and `now` is before `claimDeadlineAt` |
| `sponsorship/sponsorshipStore.ts` | 414 | 421 | `founderInvitationId` comes from the fresh read |
| `sponsorship/sponsorshipExpiryJob.ts` | 68-72 | 68-85 | `listEndingIds` is exported, takes the limit, leaves out a sponsorship that already has a `membership.ending` event of its integration, and ends with `LIMIT ?` |
| `sponsorship/sponsorshipExpiryJob.ts` | 149 | 161 | the call passes the sweep's limit |
| `api/planRoutes.ts` | (after 28) | 29 | import `inImmediate` |
| `api/planRoutes.ts` | 215 | 216 | comment of `executeChange` |
| `api/planRoutes.ts` | 229-270 | 230-262 | reserve, mark running, change and complete run in one immediate transaction, with the change and the completion in an inner savepoint |

The check that already ran inside each sweep transaction (no second event for one sponsorship) is kept.

### What the one transaction changes in the PATCH route (stated plainly; nothing is removed silently)

- A refusal below 500 (for example 409 `VERSION_CONFLICT`): the savepoint undoes the change, the refusal is recorded and stored against the key with `operations.refuse`, and the answer is the refusal. This is as before.
- Anything else (a failed change that is not a refusal, an answer that cannot be stored, a refusal that cannot be stored): the whole transaction rolls back, the reservation included; the route records the refusal with no operation id and answers 503 `PARTNER_API_UNAVAILABLE`. The key is not spent and the same key then runs afresh, as in the webhook routes.
- Consequence: the two `operations.hold` calls this route had (a failed change held with its reason code, and `ANSWER_NOT_STORED` after a committed change) are gone, because the states they recorded can no longer exist: no operation is left `running` with its change committed, and no change is committed without its stored answer. The hold paths of the other routes are untouched.

### Tests

New file `server/__tests__/api_w2_a_fold_change_guards.test.ts`, 4 tests over the real transport:

1. a change and a cancellation after the claim deadline and before the expiry sweep: 409 `SPONSORSHIP_NOT_PENDING`, nothing written (without the fix: 200);
2. the link is read again inside the write: the instant of the deadline is too late, and a link that is no longer `invited` is refused (without the fix: not refused);
3. when the answer cannot be stored: no `running` operation, no change, 503, and the same key then makes the change once (without the fix: the change was committed with a 503);
4. when a refusal cannot be stored: no `running` operation, and the same key is then refused as it should be (without the fix: a `running` row survived).

`server/__tests__/api_w2_a_expiry_job.test.ts` gained two tests (line 26 import, lines 258-330; the file now has 9):

- "opens no write for a sponsorship whose partner was already told, and the limit takes the next one not yet told" (without the fix: "expected 3 to be +0");
- "the listing of ending sponsorships leaves out the notified ones and is never longer than the limit" (without the fix: `listEndingIds is not a function`).

Result with the fix: `api_w2_a_fold_change_guards` 4 of 4, `api_w2_a_expiry_job` 9 of 9, `api_w2_a_partner_routes` 6 of 6, `api_w2_a_activation` 13 of 13. Without the fix: 4 of 4 failed and 2 of 9 failed.

## 5. Item 5: the plan-not-enabled sentence

Finding B-SF-03, amendment AM-API-63. Commit `89a9d104`.

`server/lib/partnerIntake/reasonMessages.ts:34` (Wave 1 Group A file; one line):

- old: "This plan code is not an active plan of this integration. Use a code from your plans list, or send the request without a plan code."
- new: "This plan code is not an active plan of this integration. Choose an active code from your plans list. When creating a company, you may also leave out the plan code."

Tests (insert only): `server/__tests__/api_w2_a_transfer.test.ts` 176-179 and `server/__tests__/api_w2_a_partner_routes.test.ts` 215-220 pin the sentence, one where a company is created and one where a sponsorship is changed. With the fix: 11 of 11 and 6 of 6. Without it: 1 failure in each.

Tests that pin the old sentence: none. I searched every test, the client copy static tests and the guide tests for "Use a code from", "send the request without" and the sentence itself; no test quotes it, and the copy static, OpenAPI and guide tests pass unchanged (they read the sentence from the table).

For the lead and Group C, not edited by me: the partner guide still gives the old remedy in two places, `mspv/packaging/docs/PARTNER_API_GUIDE.md:275` ("Use a code from `GET /plans`, or send the request without `planCode`.") and `:455` (the table row of `PLAN_NOT_ENABLED`, same words). Line 275 is in the section on creating a company, where the remedy is true; line 455 is the general table and is the row the item names.

## 6. Edits to files of other groups, line by line

| File | Owner | Edit |
|---|---|---|
| `server/lib/partnerIntake/redeemIntake.ts` | Wave 1 Group B | old 151 to new 151-152 (one sentence added to a comment); inserted line 241 (item 1) |
| `server/lib/membership/membershipNotice.ts` | MSPV Wave 1 | inserted 15-22, 24, 29, 120-124, 167; old 126 became 141-145 (item 3) |
| `server/lib/partnerIntake/reasonMessages.ts` | Wave 1 Group A | line 34, the sentence (item 5) |

Every other edit is in a Wave 2 Group A file.

## 7. Assumptions

1. Item 1. A founder who ticked the agreement on text shown earlier is also held when the wording cannot be read at submission: the server cannot vouch for the text at the moment it would record the agreement. The sponsorship is held either way and an administrator releases it.
2. Item 1. When the wording can be read at submission and no third agreement is sent, the answer stays 400 `CONSENT_REQUIRED` (the page that showed the held explanation asks again). Tested.
3. Item 1. The decision "unreadable" is the one the same request made for its own page block (`intake.view.sponsorship.wordingUnavailable`), so the block and the claim can never disagree within one request.
4. Item 2. The response bodies are not activity rows: the admin revoke answer still carries `revokeReason`, and the receivable answer still carries `writtenOffReason`, as before.
5. Item 2. A refused or failed admin action writes its activity row as before; only the allowed rows named in the amendment lost the reason.
6. Item 3. With the lead's confirmation: a company whose partner-funded term ended and that has no paid standing now falls under the existing ended-membership rules, so the renewal runner sends the ordinary lapsed reminder once, de-duplicated by the period end. Tested (test 7 of the new file).
7. Item 3. A term counts from the moment it started (`active`, then `ended`), so a sweep that runs late changes nothing. A sponsorship that was revoked, declined or never started is not read: only a pending or held sponsorship can be revoked (`SPONSORSHIP_NOT_REVOCABLE` otherwise), so such a row never gave the company a partner-funded period, and that company reads as before.
8. Item 3. `daysLeft` can be negative zero in the first day after the end (the existing `Math.ceil`); JSON prints 0. Not changed.
9. Item 4. With no event queue handed in (never the case in the running server, `wire.ts:157` wires it) the listing cannot leave out notified rows by event; the check inside the transaction still stops a duplicate, and the limit can delay the "not queued" activity row of later rows to a later tick.
10. Item 4. "Before the claim deadline" is strict: at the instant of the deadline the change is refused, the same boundary the expiry sweep uses.
11. Item 5. The sentence is the one given in the item, character for character.

## 8. Observation for the lead (pre-existing, not changed)

A company that a partner seeded keeps its placeholder founder member (`u_pending_founder_<hash>`, role founder, active, no email address) after the claim, and the founder who claimed is `co_founder`. The existing renewal runner addresses its reminder to founders, so for every such company the placeholder receives the in-app notice and no email is sent (`skippedNoEmail`). This is older than this fold and applies to paid companies of that kind as well; item 3 only makes it reachable for an ended partner-funded term. I did not change the runner.

## 9. Pins I believe move (not edited)

- No test pin moves: every existing test that reads a file I edited passes (section 11), apart from the nine lines of section 2 that the lead agreed to.
- `client/src/components/partnerIntake/IntakeRedeemBlocks.tsx:80` (`IntakeSponsorshipView` on the client) needs `wording` nullable, `wordingUnavailable` and `heldWording`; and the client's membership notice type needs `sponsoredPeriodEnd`. Group C.
- `mspv/packaging/docs/PARTNER_API_GUIDE.md:590` (item 2 ruling), `:275` and `:455` (item 5). Group C.
- No release pin, migration chain pin, guidance seed or OpenAPI document changes: no route, scope, table, column, event type or reason code was added or removed. The OpenAPI tests (`api_w1_c_openapi` 46, `api_w2_c_openapi` 17, `api_w2_c_openapi_wired` 13) pass unchanged.

## 10. What I did not do, and why

- No client change (Group C owns the page and the notice component).
- No guide change (Group C).
- No new column for a tier-change reason (lead ruling: owner confirmation first).
- No change to the renewal runner or to the placeholder founder (section 8).
- `npm run drop:restyle:wave` cannot run as written from a worktree: the lead's capture is of the main checkout and the tool refuses a different tree. This fold changes no client file, so no styled element can be lost by it.
- No build, no server started, nothing run against live data.

## 11. Tests: every file that imports a file I edited, one process per file

Run through the shared slot on the tree of `89a9d104` (the run was taken with item 5 in the working tree, byte for byte what was then committed). Full list in `fold/tests/SUMMARY.txt`.

Group A, Wave 2 and fold:

| File | Result |
|---|---|
| `api_w2_a_activation` | 13 of 13 |
| `api_w2_a_admin_routes` | 8 of 8 |
| `api_w2_a_expiry_job` | 9 of 9 |
| `api_w2_a_fold_change_guards` (new) | 4 of 4 |
| `api_w2_a_fold_membership_notice` (new) | 7 of 7 |
| `api_w2_a_fold_wording_unavailable` (new) | 6 of 6 |
| `api_w2_a_partner_routes` | 6 of 6 |
| `api_w2_a_plan_store` | 56 of 56 |
| `api_w2_a_receivables` | 8 of 8 |
| `api_w2_a_sponsorship_notice` | 6 of 6 |
| `api_w2_a_transfer` | 11 of 11 |

Wave 1, Group A: `api_w1_a_activity` 5, `admin` 10, `batch` 9, `batch_seam` 4, `config` 4, `envelope` 9, `environment` 7, `operations` 14, `signature` 6, `stores` 10, `transport` 15, `transport_mount` 7, `verifier` 6. All pass.

Wave 1, Group B: `api_w1_b_claim_invitation` 5, `company_admin_routes` 9, `decline` 14, `expiry_job` 8, `fold_activity` 7, `fold_admin_sends` 6, `fold_cofounder_expiry` 6, `fold_cofounder_role` 6, `fold_cofounders_shared` 6, `fold_copy` 4, `fold_reasons` 12, `fold_sender` 18, `fold_visibility_application` 11, `fold_visibility_promotion` 13, `intake_authority` 8, `intake_command` 28, `intake_routes` 5, `invitation_sender` 10, `link_store` 7, `non_reach` 5, `profile_notice` 13, `redeem_intake` 14, `redeem_intake_existing_account` 5, `soft_delete_minimise` 5, `visibility` 16. All pass.

Wave 1, Group C: `api_w1_c_admin_surfaces` 22, `openapi` 46, `partner_guide` 6. All pass.

Wave 2, Groups B and C and the lead: `api_w2_b_address_signing` 18, `admin_routes` 13, `config` 4, `delivery_worker` 30, `event_queue` 14, `partner_routes` 12, `wave1_events` 6, `webhook_store` 14 (see note 1), `api_w2_c_openapi` 17, `openapi_wired` 13, `partner_guide` 22, `seed_verify` 4, `api_w2_lead_event_seam` 2. All pass.

Membership notice and integration: `mspv_w1_20_membership_notice` 12, `mspv_w1_20b_membership_guidance_gate` 1, `mspv_w3_lead_integration` 7 pass; `mspv_w2_lead_integration` 7 of 8 (see note 2).

Client (static and rendered): `api_w1_c_copy_static` 20, `api_w2_c_copy_static` 24, `api_w2_c_stored_words_static` 15, `mspv_w1_20_membership_notice_dom` 9, `api_w1_b_redeem_intake_dom` 18, `api_w2_c_redeem_sponsorship_dom` 15, `api_w2_c_sponsorship_notice_dom` 23. All pass.

Older redeem files, with `SMTP_MODE=dry_run`: `preflight_slide13b_a0_auth_independent_sol` 7, `preflight_slide13b_a1_invitation_recovery_review` 17, `preflight_slide13b_existing_account_redeem_bypass` 7, `preflight_slide13b_invite_identity_contract_GH` 7, `slide13b_a1_f1_authority_adversarial_REPAIRED` 2, `slide13b_a1_invitations` 17, `w214_redeem_consent_and_notice` 16 pass; `preflight_slide13b_bc_late_identity_review` 5 of 6 and `slide13b_a0_team_identity_http` 46 of 51 (see note 3).

Notes:

1. `api_w2_b_webhook_store`: in the first run its first test hit the 5 second limit while the machine was loaded (13 of 14, "Test timed out in 5000ms"); run again alone it is 14 of 14. I did not edit that file or the store it tests. One chunk of four files (`api_w2_b_webhook_store`, `api_w2_c_openapi`, `api_w2_c_openapi_wired`, `api_w2_c_partner_guide`) timed out waiting for the shared slot in the main run and was run afterwards; both runs are in `SUMMARY.txt`.
2. `mspv_w2_lead_integration.test.ts:137` is red at `45cb1c7e` and is not mine: it expects the list in `client/src/lib/guidanceWizard.ts` to end with the fourth wave's keys, and line 30 of that file at `45cb1c7e` ends with a fifth list. I changed no client file. Group C's Wave 2 report names the same failure (`mspv/evidence/api/w2c/REPORT.md:263`).
3. Both are the failures recorded as red at the base in `mspv/evidence/api/w1b/gates/tests_existing_24_red_at_base.txt` (the same one test and the same five tests, by name).

## 12. Gates

tsc, through the slot: 705 diagnostics, the same count as the base file; `tsc_delta.py` against `mspv/evidence/api/base/tsc_base_2763bf6a.txt` with the changed files of this fold: `added_in_changed_files=0`, exit 0 (`fold/gates/tsc_delta.txt`; the 17 added and 17 removed pairs are the same messages with a different checkout path, in files this fold does not touch). No diagnostic names any file in `fold/gates/changed_files.txt`.

The other gates were run twice from this worktree: on the fold head, and with every server file put back to `45cb1c7e` (no second checkout; the disk does not allow one). After removing colour codes, timings and timestamps the two logs of every gate are identical, line for line (`fold/gates/COMPARISON.txt`):

| Gate | Exit at `45cb1c7e` | Exit at the fold head | Differing lines |
|---|---|---|---|
| silent-drop guard with the wave floor | 1 | 1 | 0 |
| `reachability` | 1 | 1 | 0 |
| `lint:prohibition-fence` | 1 | 1 | 0 |
| `lint:internal-language-fence` | 1 | 1 | 0 |
| `lint:date-only-render-fence` | 1 | 1 | 0 |
| `lint:money-exponent-fence` | 1 | 1 | 0 |
| `lint:tenant-scope-fence` | 1 | 1 | 0 |
| `lint:schema-path-parity` | 1 | 1 | 0 |
| `sacred` | 0 | 0 | 0 |
| `migration:chain` | 1 | 1 | 0 |

- The wave floor section reads OK with 0 ids gone, 0 per-class decreases and 0 per-file decreases; the insertion register lists the four insertions of the integrated tree and none of mine (`fold/gates/guard_floor_wave_floor_section.txt`).
- `sacred` prints "SACRED OK: 48/48 files match enforced identities" (`fold/gates/sacred_line.txt`).
- The gates that exit 1 exit 1 at the base with the same findings; the full logs are not copied here to keep the tree small (the disk has under 1 GB free); the lead's summary of the integrated tree is `mspv/evidence/api/lead/w2/gates/SUMMARY.txt`.
- `drop:restyle:wave`: cannot run from a worktree (section 10).
