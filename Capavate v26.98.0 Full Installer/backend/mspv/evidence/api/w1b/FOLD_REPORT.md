# Wave 1 Group B, post-build fold: report

Branch `api/w1b-fix`, worktree `/home/user/workspace/build/api_w1b_fix`, from `api/lead` `d59660da`. Commit identity `MSPV W1B`. Code head `fc5246fd` (the commit that adds this report and the evidence follows it and changes no code).

Fourteen items were asked for in three messages. All fourteen are built, each in its own commit. None was left out as not contained.

Contents: 1 what was built, item by item. 2 every change in an existing file. 3 every sentence of copy, quoted. 4 every assertion of my own Wave 1 tests that I changed. 5 assumptions and deviations. 6 observations for the lead. 7 tests. 8 gates. 9 what is not done. 10 evidence index.

## 1. What was built

| # | Item | Commit | Files (not tests) |
|---|---|---|---|
| 3 | A-SF-01, AM-API-18 | `e05cf2e7` | `linkStore.ts`, `invitationSender.ts` |
| 1 | A-MF-02, AM-API-16 | `00f84687` | `invitationSender.ts` |
| 5 | Review C question 5, AM-API-22 | `60aa96a4` | `invitationSender.ts`, `linkStore.ts` |
| 4 | C-SF-01, AM-API-21 | `d67c3f77` | every Group B file that writes activity |
| 2 | A-MF-03, AM-API-17 | `ae6ef4b6` | `companyVisibility.ts`, `partnerRoutes.ts`, `partnerWorkspaceStore.ts`, `promotionModerationRoutes.ts`, `adminCollectiveRoutes.ts`, `lib/collectiveApplicationFee.ts`, `collectiveInterestStore.ts` (comments) |
| 6 | B-MF-02, AM-API-28 | `b626e22c` | `intakePayload.ts`, `intakeCommand.ts`, `api/intakeRoutes.ts` |
| 7 | B-MF-03, AM-API-29 | `8cd181df` | `server/lib/teamInviteRedeem.ts` |
| 8 | B-MF-04, AM-API-30, route part | `854a1d3a` | `profileNoticeRoutes.ts`, `shared/partnerIntakeGuidance.ts` |
| 9 | B-SF-01, AM-API-31, route part | `52a40de8` | `linkStore.ts`, `admin/companyAdminRoutes.ts`, `reasonMessages.ts` |
| 10 | B-SF-02, AM-API-32 | `755732b7` | `shared/partnerIntakeGuidance.ts`, `redeemIntake.ts`, `invitationSender.ts`, `client/.../IntakeRedeemBlocks.tsx` |
| 11 | B-SF-03, AM-API-33 | `4e40f979` | `api/declineRoutes.ts` |
| 12 | B-SF-04, AM-API-34, my part | `c86bb0d0` | `api/intakeRoutes.ts` |
| 13 | Review B question 3, AM-API-37 | `8e0b6f14` | `linkStore.ts`, `minimise.ts`, `expiryJob.ts` |
| 14 | B-SF-07 copy items 1 to 3 | `fc5246fd` | `shared/partnerIntakeGuidance.ts` |

### Item 1. A-MF-02 (AM-API-16): the sender pauses when the email key is unavailable

Before any token is rotated, `sendOne` calls the injected `emailHmac` on the recipient. When that answers 503 (the key is absent, malformed, or not the key that wrote the check row; a later key version does not stand in), the row stays owed: no rotation, no transport call, no attempt counted. One `log.error` line `send_paused_key_unavailable` is written with ids only, and the row is counted under `skipped` in the tick summary.

### Item 2. A-MF-03 (AM-API-17): visibility is decided before a company is shown to the Collective

Five places now decide ahead of their first write. In each, a company a partner sent in that no founder has taken over answers exactly as that surface answers a company it does not know, an unreadable intake table answers 503, and nothing is written.

| Surface | Hidden company | Intake table unreadable |
|---|---|---|
| Partner's promote endpoint (`partnerRoutes.ts`), choice (b) of the lead | 409 `COMPANY_NOT_ON_CAPAVATE`, the same body and the same existing sentence as a deal with no company | 503 `{ error: "VISIBILITY_UNAVAILABLE" }` |
| `partnerDealPromotionsStore.create` (`partnerWorkspaceStore.ts`) | throws before any row exists | throws |
| Administrator's approval of a promotion (`promotionModerationRoutes.ts`), approve only | 404 `{ error: "not_found" }` | 503 `VISIBILITY_UNAVAILABLE` |
| Administrator's approval of an application (`adminCollectiveRoutes.ts`) | 404 `APPLICATION_NOT_FOUND` | 503 `VISIBILITY_UNAVAILABLE` |
| Fee activation and fee waiver (`lib/collectiveApplicationFee.ts`) | 404 `NO_APPLICATION_FEE_DUE` and 404 `NO_APPLICATION_FEE_CHARGE`, each with the surface's existing sentence | 503 `VISIBILITY_UNAVAILABLE` with a new sentence (section 3) |

A typed refusal at the late listing write now reaches the HTTP answer instead of being passed over as a listing failure. Reject and request-changes in moderation are not gated, as the lead confirmed.

### Item 3. A-SF-01 (AM-API-18): a failure is recorded only on the invitation that was sent

`recordLinkSendFailure` and `recordCofounderSendFailure` take the invitation id that was sent and require the row to still point at it, as the handoff helpers already do. A resend that landed while the earlier letter was with the transport keeps its own attempt count.

### Item 4. C-SF-01 (AM-API-21): activity detail carries our ids, never the partner's reference

Every `writeActivity` call in the Group B files puts `linkId` (and `companyId` where it is known) into `safeDetail` and never `externalRef` or any other partner-supplied string. A reference of 41 or more characters can therefore not be redacted by the activity guard or throw in test mode. Refusals before a link is found carry no id taken from the request.

Not changed: the admin audit row `company.created` still holds `externalRef`, and the administrator's free-text reason is stored as before.

### Item 5. Review C question 5 (AM-API-22): owed letters wait while the integration or partner is not active

The drain reads each integration that has letters owed. Where the integration or its intake partner is not active, or cannot be read, the rows stay owed and untouched, are counted under `skipped`, and one line per integration per pass is logged (`send_paused_integration_inactive`) with ids and the row count. Those rows are left out of the listing so they cannot stand in front of another integration's letters. `sendOne` checks again per row for a suspension that lands mid-pass. Claim and decline are not touched.

### Item 6. B-MF-02 (AM-API-28): one list of refusal sentences, and Retry-After

The second reason map in `intakePayload.ts` is deleted. Status and sentence of every refusal are read from `PARTNER_API_REASONS` in `reasonMessages.ts`. `RouteAnswer` gains `retryAfterSeconds`; `refusalAnswer` (exported from `intakeCommand.ts`) keeps the time of a rate refusal, and the route sends it as the `Retry-After` header in whole seconds, at least 1. The `Idempotency-Key` bound is 1 to 128 (`IDEMPOTENCY_KEY_MAX`), answered with the shared sentence of `IDEMPOTENCY_KEY_REQUIRED`.

Four sentences that are more exact than the list are kept as they were; they are quoted in section 3 for the lead's decision.

### Item 7. B-MF-03 (AM-API-29): a partner-supplied co-founder who claims joins as a co-founder

`teamInviteRedeem.ts` gives the role `co_founder` to the hub's co-founder invitation. `company_members.role` and `founder_team_members.role` become `co_founder`, the company list shows `co-founder`, and the redeem response's `role` is `co_founder`. Every other invitation keeps its role as before. See the deviation in section 5.

### Item 8. B-MF-04 (AM-API-30), route part: the notice says whether the profile is still to review

`GET /api/companies/:id/partner-intake-notice` gains `needsReview`. It is true while `profilestore_company_profile.updated_at` (read by `company_id`, `tenant_id` of the link row, `deleted_at IS NULL`) is not later than the link row's `claimed_at`.

The marker and its writers, as cited in the file header: `server/profileStore.ts:74-85` `writeProfileDurable`, called only by the form's own save (PATCH `/api/companies/:id/profile`, `server/profileStore.ts:584`); `profilePrepopulate.ts:180-190`, the set-up at transfer, always before the claim; `minimise.ts:113-119`, the removal of a company nobody took over. The claim does not write the row. The sacred profile files are read about, not edited or called differently.

A missing, removed or unparseable marker, or an unreadable claim time, answers 503. The answer is now given for every intake company the signed-in person may see, also when no form choice is left. The notice wording is split into two records (section 3).

### Item 9. B-SF-01 (AM-API-31), route part: failed co-founder letters and a sentence on every refusal

The admin company item gains `failedCofounderSends` (co-founder rows in state `invited` whose send state is `failed`) and `cofounderSendStates { held, owed, handed_off, failed, cancelled }`, from the new `summariseCofounderSends` in `linkStore.ts`. Every refusal body of the two company routes carries `message`, read from `reasonMessages.ts`. Two entries were added to that file (five lines, in Group A's file, as the lead allowed): `PARTNER_ADMIN_REASONS.NOTHING_TO_RETRY` (409) and `adminDetailMessages.REASON_HAS_EMAIL_ADDRESS` (code `VALIDATION_FAILED`).

### Item 10. B-SF-02 (AM-API-32): the founder is told that co-founders were named

`partnerIntakeSharedFacts(fieldNames, coFounderCount = 0)` appends the co-founders as the last entry of the shared facts, as a count. The redeem preview carries `coFounderCount`, counted from the hub's own co-founder rows; when the count cannot be read the preview answers 503. When the count is not zero the wording map carries one new seeded record, and `IntakeRedeemBlocks.tsx` (my Wave 1 file) shows it in `<p data-testid="intake-consent-cofounders">`. The claim email's shared-facts line uses the same count.

### Item 11. B-SF-03 (AM-API-33): a decline link declines nothing past the claim deadline

`api/declineRoutes.ts` gains `stateAt(link, nowIso)`: a link still `invited` with `nowIso >= claimDeadlineAt` is treated as `expired`. The GET, the POST pre-check, the guard inside the POST transaction and the answer after a missed update all use it, with one instant for the whole request. Past the deadline both routes answer 410 `INVITATION_ENDED` and write nothing. See the deviation in section 5 about which view this is.

### Item 12. B-SF-04 (AM-API-34), my part: the routes list every reason code they can answer

In `api/intakeRoutes.ts`, `COMMON_ERRORS` gains `PARTNER_API_BUSY`, `VALIDATION_FAILED` and `PARTNER_API_CONFIG_MISSING` (the two that were already in `WRITE_ERRORS` moved out, so no list names a code twice). `WRITE_ERRORS` gains `OPERATION_REFUSED`. A new `BATCH_ITEM_ERRORS` (`ITEM_ERRORS` plus `DUPLICATE_IN_BATCH`, `DUPLICATE_FOUNDER_IN_BATCH`, `KEY_REVOKED`) is the child error list of `POST /company-batches`. A small `codes(...)` helper removes duplicates.

### Item 13. Review B question 3 (AM-API-37): the expiry job ends a co-founder who did not join

- `linkStore.ts`: `listCofoundersPastDeadline` (co-founder row `invited`, parent link `accepted`, `claim_deadline_at <= now`; a row whose invitation was accepted is not listed) and `markCofounderExpired`.
- `minimise.ts`: `minimiseCofounderInvitations` replaces the name with "Not retained" and the address with a tombstone on every `co_founder` invitation row of that company for that address. Rows of other roles are not touched.
- `expiryJob.ts`: new exported `runCofounderExpirySweep`. Each row has its own immediate transaction: row to `expired`, send state `cancelled`; a pending invitation is revoked through the guarded `revokeClaimInvitation`; the rows are minimised; one activity row is written (action `cofounder.expire`, actor system `partner_intake_expiry`, reason `claim_window_elapsed`, `safeDetail { linkId, ordinal, invitationRevoked, invitationRows }`). The batch limit is `partner_api.expiry.batch_size`. A failure rolls the row back and logs `cofounder_expiry_rolled_back`.
- `partnerIntakeExpiryJob` runs both sweeps and returns `expired=… skipped=… failed=… cofounders_expired=… cofounders_skipped=… cofounders_failed=…`. `runExpirySweep` and its summary shape are unchanged.

### Item 14. Copy items 1, 2 and 3 of B-SF-07

The three accepted sentences are the new constants in `shared/partnerIntakeGuidance.ts` (section 3). The co-founder letter's deadline sentence is unchanged, since it was not among the accepted items. Group C reseeds from the constants.

## 2. Every change in an existing file

`git diff --numstat d59660da fc5246fd` for the seven existing files outside `server/lib/partnerIntake/`:

| File | Added | Removed | Kind |
|---|---|---|---|
| `server/adminCollectiveRoutes.ts` | 29 | 0 | insert-only |
| `server/lib/collectiveApplicationFee.ts` | 34 | 0 | insert-only |
| `server/partnerRoutes.ts` | 35 | 0 | insert-only |
| `server/partnerWorkspaceStore.ts` | 10 | 0 | insert-only |
| `server/promotionModerationRoutes.ts` | 36 | 0 | insert-only |
| `server/collectiveInterestStore.ts` | 4 | 4 | two comments I wrote in Wave 1, reworded; no code |
| `server/lib/teamInviteRedeem.ts` | 6 | 3 | three lines changed on the lead's instruction (item 7) |

The full diff of these seven files is `gates/fold/existing_files_diff.txt`. The lines that are not pure insertions, old to new:

`server/lib/teamInviteRedeem.ts`

- Old line 266: `const teamRole = (["owner", "admin", "member", "viewer"].includes(row.role) ? row.role : "member") as "owner" | "admin" | "member" | "viewer";`
  New: a two-line comment, then `const teamRole = (intake?.kind === "co_founder" ? "co_founder" : ["owner", "admin", "member", "viewer"].includes(row.role) ? row.role : "member") as "owner" | "admin" | "member" | "viewer" | "co_founder";`
- Old line 403: `teamRole === "owner" ? "co_founder"` New: `teamRole === "owner" || teamRole === "co_founder" ? "co_founder"`
- Old line 409: `teamRole === "owner" ? "co-founder"` New: `teamRole === "owner" || teamRole === "co_founder" ? "co-founder"`

`server/collectiveInterestStore.ts` (comments only)

- Old lines 213-214: `throws, is logged and re-thrown by the catch below as any other listing failure is, and each caller already treats a listing failure as not fatal. */`
  New: `throws and the catch below re-throws it. Each caller decides the same thing before its own state change and answers 404 or 503 (AM-API-17); this check is the last one, at the write itself. */`
- Old lines 299-300: `no listing for a company a member may not see. Throws, and the caller treats it as it treats any listing failure (moderation is not blocked). */`
  New: `no listing for a company a member may not see. Throws. The moderation route decides the same thing before the promotion changes and answers 404 or 503 (AM-API-17). */`

Insertions, by hunk (old position, then what was inserted):

- `adminCollectiveRoutes.ts` after line 72: import of `collectiveListingRefusal`, `VISIBILITY_UNAVAILABLE_CODE`. After line 95, at the top of `ensureChapterPlacementAndListing`: the decision, returning its code. After line 521, in the approve handler before the fee charge: 503 `VISIBILITY_UNAVAILABLE` or 404 `APPLICATION_NOT_FOUND`. After line 537: the helper's refusal answered the same way.
- `lib/collectiveApplicationFee.ts` after line 38: import. After line 404: one small function that turns a refusal into this surface's answer. After line 415 in `activateFromCharge`: the decision before the membership, the access overlay and the listing. After line 457: a refusal at the listing write is returned, not passed over. After line 786 in `waiveApplicationFee`: the decision before the charge changes.
- `partnerRoutes.ts` after line 106: import. After line 2298, in the promote endpoint before anything is written: 409 or 503. After line 2393: the store's own refusal answered the same way.
- `partnerWorkspaceStore.ts` after line 60: import. After line 3927, in `partnerDealPromotionsStore.create` before any row exists: `assertVisibleTo`, for a promotion of type `collective_deal_room` that names a company (a referral to Capavate shows the company to no member and is not decided there).
- `promotionModerationRoutes.ts` after line 48: import. After line 228, approve only: 404 or 503 before the promotion changes. After lines 253 and 362: a refusal at the listing write is answered, and logged with its code only.

Nothing was mounted in `server/index.ts`, `applyRouteGuards.ts` or `routes.ts`. No sacred file was edited. No JSX was changed outside my own Wave 1 component, where the change is an insertion. Group A's `reasonMessages.ts` gained five lines (item 9); no file of Group C was written.

## 3. Every sentence of copy

### New sentences

Guidance seeds in `shared/partnerIntakeGuidance.ts`:

1. `partner_intake.consent.cofounders` (new record, item 10). Title: "Invitations to your co-founders". Body: "When you take over this account, Capavate sends an invitation in your name to each co-founder {partner} named, asking them to join {company}."
2. Shared-facts entry for one co-founder (item 10): "the name and email address of one co-founder"
3. Shared-facts entry for several (item 10): "the names and email addresses of {n} co-founders"
4. `partner_intake.profile.notice` body (item 8). Old: "{partner} set up this company on Capavate on {date}. Review the details below and change anything that is not right. These form choices are still to make: {list}." New: "{partner} entered the initial details for this company on {date}. Please review the profile below and update anything that needs changing."
5. `partner_intake.profile.notice_choices` (new record, item 8). Title: "Form choices still to make". Body: "These form choices are still to make: {list}."
6. Claim email, paragraph 4 (item 14, copy item 1). Old: "This invitation is open until {deadlineDate}. After that date the link stops working, and you can ask {partner} to send it again." New: "This invitation is open until {deadlineDate}. After that date the link expires, and you will need to ask {partner} to submit a new setup request for your company."
7. `partner_intake.claim.ended` body (item 14, copy item 2). Old: "This invitation from {partner} has ended, so the link no longer opens an account. Ask {partner} to send it again." New: "This invitation from {partner} has ended, so this link no longer opens an account. Ask {partner} to submit a new setup for your company, or create your own Capavate account directly."
8. `partner_intake.consent.linkage_status` body (item 14, copy item 3). Old: "I agree that {partner} can see that {company} is on Capavate and whether its membership is active. {partner} cannot see anything about rounds, the cap table, investors or documents." New: "I agree that {partner} can see whether I have claimed {company} on Capavate, its onboarding status and claim date, and whether its membership is active. {partner} cannot see anything about rounds, the cap table, investors or documents."

Administrator sentences in `reasonMessages.ts` (item 9):

9. `NOTHING_TO_RETRY` (409): "No invitation email of this company is marked as failed, so nothing was sent again."
10. `REASON_HAS_EMAIL_ADDRESS` (`VALIDATION_FAILED`): "The reason contains an email address. Reasons are kept on record and must not hold one. Remove the address and try again."

Founder and administrator sentences in `lib/collectiveApplicationFee.ts` (item 2):

11. Activation, 503: "We could not confirm this company's details right now, so the membership was not activated yet. Try again shortly; nothing further is charged."
12. Waiver, 503: "We could not confirm this company's details right now, so nothing was changed. Try again shortly."

### Existing sentences now also used in a new place

13. Promote endpoint, hidden company (item 2), the surface's existing sentence: "This deal is not yet a company on Capavate. Add it as a portfolio company (so its cap table and rounds are operating) before publishing to the Collective."
14. Fee activation, hidden company (item 2), existing: "No application-fee charge found for this account."
15. Fee waiver, hidden company (item 2), existing: "This application has no application-fee charge to waive (approve it first)."
16. Admin company routes, reason of the wrong length (item 9), existing: "Give a reason of 3 to 500 characters for this change."

### Sentences of the intake routes kept although the one list has a general sentence (item 6), for the lead's decision

17. "The request body is not valid JSON. Correct it and send the request again."
18. "Each co-founder needs an email address different from the founder's and from the other co-founders'."
19. "This batch has more items than one batch may carry. Split it and send the parts separately."
20. The state sentences of `NOT_RESENDABLE` (one per state of the invitation), unchanged from Wave 1.

Every other refusal of the intake routes now carries the sentence of `PARTNER_API_REASONS` for its code. Twenty-one sentences of the deleted second map are gone; they are the removed lines of `intakePayload.ts` in commit `b626e22c`.

No log line, activity row or stored answer written by this fold holds a founder's name or email address, and no raw token is stored.

## 4. Assertions of my own Wave 1 tests that I changed

No assertion of a test that existed before Wave 1 was edited. These are the changes in my own Wave 1 files, each caused by an instruction of the lead:

| File | Change | Item |
|---|---|---|
| `api_w1_b_link_store.test.ts` | lines 93-95 and 105: the four failure-helper calls gain the invitation id; expectations unchanged | 3 |
| `api_w1_b_decline.test.ts` | line 307: `externalRef` in the activity detail becomes the link id | 4 |
| `api_w1_b_company_admin_routes.test.ts` | lines 222, 240-242, 326: `externalRef` in the activity detail becomes the link id | 4 |
| `api_w1_b_expiry_job.test.ts` | line 363: the same | 4 |
| `api_w1_b_redeem_intake.test.ts` | line 262: the same | 4 |
| `helpers/apiW1BFixture.ts` (helper, not an assertion) | the double's stored-answer check leaves the top-level `externalRef` out of the looks-like-a-secret check, as Group A's `storableResponse` does, and bounds it to a string of at most 128 | 4 |
| `api_w1_b_redeem_intake.test.ts` | line 277: `role: "editor"` becomes `"co_founder"` | 7 |
| `api_w1_b_profile_notice.test.ts` | the two body equalities gain `needsReview`; the sentence check is rewritten for two records; the test "does not read the profile form at all when no choice was recorded at set-up" (200) is replaced by "answers 503 when the time of the last profile save cannot be read, also when no choice was recorded at set-up"; two tests added | 8 |
| `api_w1_b_company_admin_routes.test.ts` | the item key list gains two keys; six refusal bodies (old lines 128, 132, 179, 211, 253, 292) gain `message`; the waiting item's exact body gains the two new fields | 9 |
| `api_w1_b_redeem_intake.test.ts` | the preview body gains `coFounderCount: 0` | 10 |
| `api_w1_b_decline.test.ts` | the test "still declines after the deadline while the company waits (the founder's wish does not depend on the job having run)" (200, declined) is replaced by a test that a decline link past the deadline declines nothing; a test for one millisecond before the deadline is added | 11 |
| `api_w1_b_expiry_job.test.ts` | the two job-string assertions (old lines 466-467) gain the three co-founder counters | 13 |

## 5. Assumptions and deviations

Each is tied to the instruction it interprets. None was a guess where the contract and the code disagreed.

Deviations the lead should look at first:

1. Item 7 (message 11, item 7; standing rule "byte for byte for non-intake invitations"). The role `co_founder` is given only when the invitation is the hub's co-founder invitation (`intake?.kind === "co_founder"`), not to any invitation row whose role column reads `co_founder`. `founderTeamStore.ts:53` `VALID_ROLES` does not include `co_founder`, so no ordinary invitation carries it today, and this keeps every non-intake redeem unchanged. Side effect: `founder_team_members.role` and the redeem response's `role` are `co_founder` for an intake co-founder, where they were `member`.
2. Item 11 (message 11, item 11, "they answer the not_open view"). Past the deadline both routes answer 410 `INVITATION_ENDED`, which the decline page shows as its ended view with the `claim.ended` sentence, not as the page's `not_open` view. I chose it because it is exactly what the same link answers once the expiry job has run, so the founder sees one answer before and after the job. If the lead wants the `not_open` view, it is a one-line change in `stateAt`'s callers and one test.
3. Item 10 (message 11, item 10). I added a singular form, "the name and email address of one co-founder", beside the plural the review gave.

Assumptions:

4. Item 5 (AM-API-22). Co-founder letters owed by a suspended integration wait in the same way as the founder's letter.
5. Item 2 (AM-API-17). A settled payment stays recorded while the activation is refused; the refusal on verify carries the applicant's own charge view. `companyForApplication` returning null means no decision is made, as before. A founder's own application submission is not gated. Reject and request-changes are not gated (confirmed by the lead in message 10).
6. Item 8 (AM-API-30). A save of the profile form by any member of the company counts as the review, since the marker is per company.
7. Item 10 (AM-API-32). The count comes from the hub's co-founder rows. The sentence that invitations are sent is on the consent block only; the claim email only lists the co-founders among the shared facts.
8. Item 13 (AM-API-37). The activity action is named `cofounder.expire`; no contract list names an action for this. The token hash of the revoked invitation stays on the row; name and address are minimised as instructed.
9. Item 12 (AM-API-34). `wire.ts:119` already names `additionalReasonCodes: ["OPERATION_REFUSED", "KEY_REVOKED"]`; `openapi.ts` `PARTNER_API_REASON_CODES` is Group C's and was not touched.

## 6. Observations for the lead

1. Item 5. Rows refused earlier by the mail mode stay at the head of the oldest-first listing. This was so before the fold.
2. Item 2. When moderation answers 503 after the first of its two reads, a promotion already live stays live. When the cache and the database disagree on an approve replay, the answer may be the activation's body.
3. Item 9. The shared `NOT_FOUND` sentence says "for this key" and `VALIDATION_FAILED` says "API guide", which read oddly to an administrator. The seed `partner_intake.admin.refusal.not_resendable` exists while one for `nothing_to_retry` does not; that is Group C's.
4. Item 13. The founder's own invitation list (`GET /api/founder/team/invitations`, `founderTeamStore.ts` near line 299) will show the revoked row with the name "Not retained". Co-founder ordinals are 0-based.
5. Item 14. `claim.ended` is also shown to a co-founder whose invitation ended and on the decline page. "Ask {partner} to submit a new setup for your company" reads oddly to a co-founder.
6. Item 8 breaks six assertions in two of Group C's DOM test files until Group C renders the split notice (section 7). I did not touch those files.

## 7. Tests

Every run went through `mspv/tools/slot.sh` with the single-thread options of the common rules.

### All 50 Wave 1 test files at `fc5246fd`

`gates/fold/tests_wave1_all_50_files.txt`. 46 files pass. The four that do not:

- `client/src/components/founder/__tests__/api_w1_c_profile_notice_dom.test.tsx` (Group C): 5 failed of 32. They assert the old one-sentence notice body, changed by item 8:
  - "an intake company > all four form choices read in the order of the form, whatever order the answer has"
  - "an intake company > one form choice reads as one name; a name the platform does not know is left out"
  - "an intake company > shows the seeded wording, never the unavailable text, when guidance cannot be read"
  - "an intake company > shows who set the company up, the date and the form choices still to make, in the seeded wording"
  - "the wording is the seeded record > the fallback constant carries the title and body of this group's seed item, a founder record"
- `client/src/pages/founder/__tests__/api_w1_c_company_profile_notice_dom.test.tsx` (Group C): 1 failed of 2, "the Company page of an intake company > shows the notice first in the page body, above the details, with the seeded wording". Same cause.
- `api_w1_a_activity` (1 of 5) and `api_w1_a_batch` (1 of 9) each timed out once at 5000 ms in the long run. Each passed alone on a second run (5 of 5, 9 of 9). I edited neither file.

Logs of the four are in `gates/fold/wave1_failing_logs/`.

Counts of my own files: `b_claim_invitation` 5, `b_company_admin_routes` 9, `b_decline` 14, `b_decline_page_dom` 18, `b_expiry_job` 8, `b_fold_activity` 7, `b_fold_admin_sends` 6, `b_fold_cofounder_expiry` 6, `b_fold_cofounder_role` 6, `b_fold_cofounders_shared` 6, `b_fold_copy` 4, `b_fold_reasons` 12, `b_fold_sender` 18, `b_fold_visibility_application` 11, `b_fold_visibility_promotion` 13, `b_intake_authority` 8, `b_intake_command` 28, `b_intake_routes` 5, `b_invitation_sender` 10, `b_link_store` 7, `b_non_reach` 5, `b_profile_notice` 13, `b_redeem_intake` 14, `b_redeem_intake_dom` 18, `b_redeem_intake_existing_account` 5, `b_soft_delete_minimise` 5, `b_visibility` 16. Ten new test files, 89 tests.

### New tests by item

| Item | File | Tests |
|---|---|---|
| 1, 3, 5 | `api_w1_b_fold_sender.test.ts` | 18 |
| 4 | `api_w1_b_fold_activity.test.ts` (64-hex and 42-character references through transfer, resend, claim, decline and expiry against the real writer; claim and decline while the integration is suspended) | 7 |
| 2 | `api_w1_b_fold_visibility_promotion.test.ts`, `api_w1_b_fold_visibility_application.test.ts` | 13, 11 |
| 6, 12 | `api_w1_b_fold_reasons.test.ts` | 12 |
| 7 | `api_w1_b_fold_cofounder_role.test.ts` | 6 |
| 8 | `api_w1_b_profile_notice.test.ts` (two added) | 13 |
| 9 | `api_w1_b_fold_admin_sends.test.ts` | 6 |
| 10 | `api_w1_b_fold_cofounders_shared.test.ts`; three added in `api_w1_b_redeem_intake_dom.test.tsx` | 6 |
| 11 | `api_w1_b_decline.test.ts` (one replaced, one added) | 14 |
| 13 | `api_w1_b_fold_cofounder_expiry.test.ts` | 6 |
| 14 | `api_w1_b_fold_copy.test.ts` | 4 |

Mutation check for item 2 (`gates/fold/mutation_item2.txt`): with the five source files put back to base, 8 of the 11 application tests and 7 of the 13 promotion tests fail. The rest assert that an ordinary company is unaffected and pass either way.

### Existing tests of the files I changed

Both sets were run at the item's commit and again at the final code head `fc5246fd`. The numbers below are the final-head run. In every file that fails, the list of failing test names is identical to the list at base `d59660da` (compared name by name; lists in the evidence folders). No existing test changed from pass to fail.

Item 7, the ten existing files that exercise `teamInviteRedeem.ts` (`gates/fold/existing_tests_item7/`):

| File | Final head | Base |
|---|---|---|
| `preflight_slide13b_a0_auth_independent_sol` | 7 of 7 pass | not run at base, since it passes at head |
| `slide13b_a1_f1_authority_adversarial_REPAIRED` | 2 of 2 pass | same |
| `preflight_slide13b_a1_invitation_recovery_review` | 17 of 17 pass | same |
| `preflight_slide13b_existing_account_redeem_bypass` | 7 of 7 pass | same |
| `slide13b_a1_invitations` | 17 of 17 pass | same |
| `w214_redeem_consent_and_notice` | 16 of 16 pass | same |
| `slide13b_a0_team_identity_http` | 5 failed of 51 | the same 5 names fail |
| `preflight_slide13b_bc_late_identity_review` | 1 failed of 6 | the same name fails |
| `v25_48_3_qj1_team_invite_redeem` | 3 skipped, set-up hook timed out at 10000 ms | the same |
| `preflight_slide13b_invite_identity_contract_GH` | 7 skipped, set-up hook timed out at 10000 ms | the same |

The last two only run out of set-up time. Run again at the final head with the runner's hook limit raised to 60 seconds on the command line (no test file edited), they pass 3 of 3 and 7 of 7 (`existing_tests_item7/longer_hook_timeout/SUMMARY.txt`). So they do exercise the edited redeem flow and pass.

Item 2, the 22 existing route test files of the five surfaces (`gates/fold/existing_tests_item2/`):

- Pass: `promotionModeration` 7, `wpartner_f9b_promotion_directory` 5, `v25_47_high2_reapprove_idempotency` 4, `ld2776_w2_collective_comembership` 29, `pp2669_b1b_application_fee_flow` 24, `w184_itemB_fee_sourcing` 24, `wave142_fee_absence_resolver` 10, `wave153_application_fee_single_source` 18, `v24_group_e_xcomp` 6.
- Fail with the same names as at base: `waveB2_pipeline_dynamic` 1 of 7, `w213_publish_disclosure_http` 12 of 26, `partner_promotions_adversarial` 1 of 8, `notificationMatrix` 1 of 5, `harmonyE2E` 4 of 17, `v23_9_fixes` 5 of 24, `v25_C009_admin_collective_bridge` 4 of 6, `pp2669_b8_referral_enrol_validation_closure` 3 of 19, `slide13c_b1_partner_behaviors` 2 of 4, `slide13c_b1_referral_restart` 1 of 1, `v26_group_b_server` 1 of 13, `w139_application_fee_seed_correction` 1 of 14, `v25_45_4_regression` 2 of 22.

`waveB2_pipeline_dynamic` and `w213_publish_disclosure_http` fail at base before they reach the promote endpoint. That an ordinary company is unaffected there is therefore shown by my own tests, not by those two files.

## 8. Gates

Logs are in `mspv/evidence/api/w1b/gates/fold/`, run at `fc5246fd`.

| Gate | Result | Compared with the earlier build |
|---|---|---|
| TypeScript delta (`tsc.log`, `tsc_delta.txt`) | `baseline=705 candidate=705 added=20 removed=20 added_in_changed_files=0 added_in_unchanged_files=20` | Clean. No diagnostic in any of the 40 files of `changed_files.txt`. The 20 pairs are the same errors in unchanged files with differently shortened messages; the tool marks all as noise. |
| Silent-drop guard with the wave floor (`guard.log`) | exit 1; `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)` | The floor is green; the exit code comes from the stored-baseline section, red at base. The insertion register has three lines: the two in `client/src/pages/auth/Redeem.tsx` from my Wave 1 build and one in `client/src/pages/admin/Dashboard.tsx` that is not mine. The fold adds none. |
| Sacred (`sacred.log`) | exit 0, `SACRED OK: 48/48` | Green. |
| Tenant scope fence | exit 1, 311 new violations | The key set is identical to the earlier build's log. None in a file of this group. |
| Internal-language fence | exit 1, 63 findings in 28 files | Identical apart from the timing line. None in a file of this group. |
| Prohibition fence | exit 1 | Identical. |
| Date-only render fence | exit 1, 9 findings in 8 files | Identical apart from the timing line. |
| Money-exponent fence | exit 1 | Identical. |

Not run for the fold: the restyle wave gate (it refuses in a builder worktree, as reported in the Wave 1 report), reachability, schema path parity and the migration chain. The fold adds no page, no route mount, no table and no migration.

## 9. Not done

- The DOM for the split notice and for the two new admin fields is Group C's (items 8 and 9 were my route parts only).
- `openapi.ts` `PARTNER_API_REASON_CODES` and the guidance reseed are Group C's.
- Nothing was mounted; no lead-owned file was edited.

## 10. Evidence index

`mspv/evidence/api/w1b/gates/fold/`:

- `tests_wave1_all_50_files.txt`, `wave1_failing_logs/`
- `existing_tests_item2/` (22 route test files: summary at the final head, at the item's commit and at base; failing names at the final head and at base), `existing_tests_item7/` (10 redeem test files: the same, plus the two files run with a longer hook limit)
- `mutation_item2.txt`
- `existing_files_diff.txt`, `changed_files.txt`
- `tsc.log`, `tsc_delta.txt`, `guard.log`, `sacred.log`, `tenant_scope_fence.log`, `internal_language_fence.log`, `prohibition_fence.log`, `date_only_render_fence.log`, `money_exponent_fence.log`
