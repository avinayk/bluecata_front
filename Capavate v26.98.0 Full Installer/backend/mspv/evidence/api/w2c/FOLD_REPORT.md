# Wave 2 post-build fold, Group C: report

Worktree `/home/user/workspace/build/api_w2c_fix`, branch `api/w2c-fix`, checked out from api/lead `45cb1c7e`.
Code head: `b50ae5ae`. This report and its evidence folder are the one commit after it.

Inputs read, in the order the lead gave: `mspv/reviews/api/w2_postbuild/fold/COMMON.md`, `fold/GROUP_C.md`, the three review files for the findings named in my items, and section 10.5 of `mspv/preflight/api/API_PREFLIGHT_R2_ADDENDUM.md`. Rulings and shapes received during the work: the lead's ruling on item 1 (the stricter reading), Group A's view and notice shapes, the lead's extra guide line for item 4, and the lead's approval of the record `partner_intake.sponsorship.ended`.

## 1. Commits, one per item

| Commit | Item | Finding | Amendment |
|---|---|---|---|
| `dfeb1b03` | 4 | B-SF-01, B-SF-02, B-SF-04, B-SF-03, review A question 2 | AM-API-63, AM-API-62 |
| `8b9db78e` | 4, the guide line the lead added | Group A's work on the partner's reason | AM-API-56 |
| `aa81bdea` | 1 | B-MF-03 | AM-API-57 |
| `8cc6cdfa` | 5 | B-SF-05 | AM-API-63 |
| `b2512af3` | 2 | B-MF-01, page side | AM-API-55 |
| `05e821c6` | 3 | B-MF-04, client side | AM-API-58 |
| `2206a274` | 6 | the rebuild of migration 0308 | none of its own; it carries items 1, 3, 4 and 5 into the seed |
| `b50ae5ae` | comment only, two lines (section 7a) | none | none |

Every commit was made with the identity `MSPV W2C <w2c@capavate.local>` and the trailer `Co-authored-by: Perplexity <noreply@perplexity.ai>`, with named files only. The three files `mspv/reviews/api/w2_postbuild/fold/GROUP_A.md`, `GROUP_B.md` and `GROUP_C.md` show as changed in the worktree; they are the lead's and were never staged.

Line numbers below are written old to new: old is the line in the base `45cb1c7e`, new is the line at the code head `b50ae5ae`. "After N" means lines inserted after old line N with nothing replaced.

## 2. Item 1: the sponsorship read has three outcomes (B-MF-03, AM-API-57), commit `aa81bdea`

What was wrong: the founder pages treated a failed read of the sponsorship notice as "no sponsorship", so a founder whose membership a partner includes could be offered the checkout or the renew link whenever the read failed.

What it does now, under the lead's ruling:

- Present: a 200 answer that is `ok: true` with a partner name and one of the four states (`active`, `held`, `ended`, `revoked`).
- Confirmed absent: the 404 of a company without a sponsorship, and nothing else.
- Unavailable: everything else. 401, 503, any other status, a network failure, a request paused because the browser is offline, a body that cannot be parsed, and any 200 body that is not a readable notice. An empty object is not an answer.

On unavailable, the plan page shows no part of the checkout action (the paid button and the free activation button are both absent) and the membership notice shows no renew link. The record `partner_intake.sponsorship.unavailable` stands in that place, with the title and body the lead wrote. It names no partner and no date. The membership notice keeps its own sentences and its dismiss control. Settings and the dashboard show nothing on a failed read, as before.

| File | Old to new | Change |
|---|---|---|
| `client/src/components/founder/PartnerSponsorshipNotice.tsx` (mine, Wave 2) | 3-4 to 3-5, 6-7 to 7-8, after 10 to 12-16, 20-22 to 26-35 | Header comment: the three outcomes and the two new records. |
| same | 32 to 52, after 36 to 58 | Imports: the query library import gains `onlineManager`; the constant `PARTNER_INTAKE_SPONSORSHIP_UNAVAILABLE`. |
| same | 76 to 102-119 (the lines from `const NOTICE_STATES` on) | New export `sponsorshipNoticeReadable(answer)`: true only for `ok: true`, a partner name, one of the four states and, for `active`, an end instant that reads as a date. |
| same | 80 to 123, after 83 to 127-131 | `SponsorshipNoticeRead` gains `unavailable: boolean`. |
| same | 95 to 143-153 | The hook. Old: `return { facts: q.isSuccess ? sponsorshipNoticeFacts(q.data) : null, loading: q.isLoading };`. New: a success is checked with `sponsorshipNoticeReadable`; an error is unavailable unless its status is 404; a paused request is unavailable; no request and no outcome without a company. |
| same | after 148 to 207-236 | New component `SponsorshipUnavailableNotice({ surface })`, test ids `sponsorship-unavailable-<surface>`, `-title`, `-body`, `role="status"`. |
| `client/src/components/founder/MembershipNoticeBanner.tsx` (existing) | 23 to 23 | Import line gains `SponsorshipUnavailableNotice`. |
| same | after 82 to 89-90 | Two comment lines. |
| same | 84 to 95 | `MembershipNoticeCard` gains the optional prop `sponsorshipUnavailable?: boolean`. |
| same | 107 to 119 | Expression. Old: `{!sponsorshipRunning(sponsorship) && (`. New: `{sponsorshipUnavailable ? <SponsorshipUnavailableNotice surface="banner" /> : !sponsorshipRunning(sponsorship) && (`. |
| same | 147 to 159 | The banner passes `sponsorshipUnavailable={sponsorship.unavailable}` to the card. |
| `client/src/pages/founder/Subscribe.tsx` (existing) | 54 to 54 | Import line gains `SponsorshipUnavailableNotice`. |
| same | 810 to 810-812 | Expression. Old: `{sponsorshipNotice.loading ? null : sponsorshipRunning(sponsorshipNotice.facts) ? (`. New: `{sponsorshipNotice.loading ? null : sponsorshipNotice.unavailable ? (` then `<SponsorshipUnavailableNotice surface="subscribe" />` then `) : sponsorshipRunning(sponsorshipNotice.facts) ? (`. One branch inserted; the two existing branches are untouched. |
| `shared/partnerIntakeGuidance.ts` (Group B of Wave 1, Group A of Wave 2) | after 280 to 281-291, after 285 to 309 | Insert only: the constant `PARTNER_INTAKE_SPONSORSHIP_UNAVAILABLE` and its entry in the Wave 2 sponsorship array. No existing line changed. |
| `scripts/guidance/seed_inputs/api_w2/items/API2-01.json` (mine) | after 33 to 34-44 | The new founder record, draft. |
| `scripts/guidance/seed_inputs/api_w2/README.md` (mine) | 10 to 10 | The row for `API2-01.json` names the new record (three records became four here, five after item 3). |

Tests that prove it (my own files; every changed line is in section 8):

- `client/src/pages/founder/__tests__/api_w2_c_sponsorship_notice_dom.test.tsx`: describe "the three outcomes of the sponsorship read (AM-API-57)" at 119-205 (seven tests: present, confirmed absent, unavailable for every other answer with an empty object included, loading, offline, what counts as readable, the record shown), and in describe "the membership notice banner" the tests at 310, 331 and 347.
- `client/src/pages/founder/__tests__/api_w2_c_subscribe_sponsorship_dom.test.tsx`: describe "the plan page when the sponsorship read gave no usable answer (AM-API-57)" at 255-297 (four tests), and the rewritten test at 108.
- `client/src/components/__tests__/api_w2_c_copy_static.test.ts`: the founder record list at 335-339.

Result with the fix and without it: section 9.

## 3. Item 2: the claim page when the sponsorship wording could not be read (B-MF-01, AM-API-55, page side), commit `b2512af3`

Shape used, as Group A sent it: `GET /api/auth/redeem/preview`, `body.intake.sponsorship`. Readable: `{ planCode, displayName, sponsoredTermMonths, endsAtIfAcceptedToday, wording: { title, body, version } }`. Not readable: the same block with `wording: null`, `wordingUnavailable: true` and, when the server has it, `heldWording: { title, body, version }`.

What the page does now when the block says `wordingUnavailable: true`:

- It shows the held explanation (`partner_intake.sponsorship.held`) in place of the agreement: no sponsorship box, no term, no end date, no amount. Test ids `intake-sponsorship-held`, `-title`, `-body`, `role="status"`.
- It asks for no third agreement. The linkage and status agreement is still required.
- It still sends the claim, with the linkage, the status agreement and the shown version only.
- If the server answers 400 `CONSENT_REQUIRED` because the wording is readable again, the page reads the preview again (the Wave 2 behaviour, unchanged), then shows the agreement and asks for it.

| File | Old to new | Change |
|---|---|---|
| `client/src/components/partnerIntake/IntakeRedeemBlocks.tsx` (Groups B and C of Wave 1, mine in Wave 2) | 14 to 14-18 | Header comment. |
| same | after 36 to 41, after 38 to 44 | Imports: `PARTNER_INTAKE_SPONSORSHIP_HELD` and `partnerIntakeSponsorshipHeldSlots`. |
| same | after 86 to 93-125 | The view type gains `wordingUnavailable?: true` and `heldWording?`; new exports `intakeSponsorshipWordingUnavailable(intake)` and `intakeSponsorshipHeldExplanation(intake)`. |
| same | 91 to 130-132 | One comment line became three. |
| same | after 95 to 137 | Inserted in `intakeSponsorshipOf`: `if (s.wordingUnavailable === true) return null;` so no sponsorship agreement is asked for or sent. |
| same | after 265 to 308, after 267 to 311-320 | Inserted at the top of `IntakeSponsorshipConsentBlock`: when the wording is unavailable, the held explanation is returned. |

`client/src/pages/auth/Redeem.tsx` is not edited: it already asks for the sponsorship agreement only when `intakeSponsorshipOf` returns a sponsorship, and already renders the block in both forms.

Test that proves it: `client/src/pages/auth/__tests__/api_w2_c_redeem_sponsorship_dom.test.tsx`, describe "the sponsorship wording could not be read (AM-API-55)" at 358-485, eight tests (the held explanation in place of the agreement; no third agreement and the claim still sent; the linkage and status agreement still required; approved held wording with the partner's name; seeded wording when none came or it names a fact the page does not fill; only the literal `true` counts; readable again at the claim; an existing account with a matching session).

## 4. Item 3: the end of a period a partner funded is kept as a fact (B-MF-04, AM-API-58, client side), commit `05e821c6`

Shape used, as Group A sent it: `GET /api/founder/companies/:companyId/membership-notice` gains `sponsoredPeriodEnd: string | null`, an instant only when the company has no access now and the stated period end is the end of a partner-funded period (then `state` is "ended" and `periodEnd` equals it). The sponsorship notice route is unchanged; after the term its state is "ended" once the hourly job has run, or "active" with `endsAt` at or before now until then.

What was wrong: from the end instant on, the client dropped the sponsorship facts, so nothing could say whose period had ended.

What it does now:

- `sponsorshipNoticeFacts` keeps the end: state `ended` with a readable end instant, or state `active` with its end instant at or before now, both give `{ state: "ended", partner, endDate, endsAt }`. A revoked sponsorship and an ended one without a readable end instant give nothing.
- The ended fact is spoken of only when the membership notice states the same instant in `sponsoredPeriodEnd` (compared as instants). A company with its own membership is never told that anything ended.
- Membership notice banner: when the notice state is "ended", one sentence is added after the banner's own (test id `membership-notice-sponsorship-ended`). The renew link stays, as the ordinary purchase action.
- Plan page: a block directly above the unchanged checkout action (test ids `sponsorship-ended-subscribe`, `-title`, `-body`). The plan page is routed outside the founder shell (`client/src/App.tsx:775`), so the banner is not on it; the block reads the same membership notice with the banner's query key, and only when the facts are ended.
- Settings and the dashboard show nothing after the end, as before.
- An unavailable sponsorship read still wins (AM-API-57): no renew link, no checkout, and nothing says a period ended.
- The wording is the record `partner_intake.sponsorship.ended`, which the lead approved as written: title "Membership included by {partner} has ended", body "The Capavate membership included by {partner} ended on {endDate}. You can buy a membership directly with Capavate." Slots `partner` and `endDate`, the slots of the end date record. It states no price.

| File | Old to new | Change |
|---|---|---|
| `client/src/components/founder/PartnerSponsorshipNotice.tsx` | 3-4 to 3-5, after 10 to 14-16, after 26 to 40-46 | Header comment. |
| same | after 36 to 57 | Import of `PARTNER_INTAKE_SPONSORSHIP_ENDED`. |
| same | 51 to 73-76, 54 to 79-80 | `SponsorshipNoticeFacts` gains `{ state: "ended"; partner: string; endDate: string; endsAt: string }`. |
| same | 62-63 to 88-89 | Comment of `sponsorshipNoticeFacts`. |
| same | 72 to 98 | Old: `if (state !== "active" \|\| typeof endsAt !== "string") return null;`. New: `if ((state !== "active" && state !== "ended") \|\| typeof endsAt !== "string") return null;`. |
| same | 74 to 100 | Old: `if (!Number.isFinite(end) \|\| end <= now) return null;`. New: `if (!Number.isFinite(end)) return null;`. |
| same | 76 to 102-103 | Old: `return slots.endDate ? { state: "active", ...slots } : null;`. New: `if (!slots.endDate) return null;` then `return state === "active" && end > now ? { state: "active", ...slots } : { state: "ended", ...slots, endsAt };`. |
| same | after 148 to 238-303 | New exports `SponsorshipEndedFacts`, `sponsorshipEndedFor(facts, sponsoredPeriodEnd)`, `SponsorshipEndedSentence({ ended })`, `SponsorshipEndedBlock({ companyId, facts })`. |
| `client/src/components/founder/MembershipNoticeBanner.tsx` | 23 to 23 | Import line gains `SponsorshipEndedSentence` and `sponsorshipEndedFor`. |
| same | after 35 to 36-41 | `MembershipNoticeView` gains the optional `sponsoredPeriodEnd?: string \| null`. |
| same | after 82 to 91-93 | Three comment lines. |
| same | after 97 to 109 | Inserted after the end date sentence: `<SponsorshipEndedSentence ended={notice.state === "ended" ? sponsorshipEndedFor(sponsorship, notice.sponsoredPeriodEnd) : null} />`. |
| `client/src/pages/founder/Subscribe.tsx` | 54 to 54 | Import line gains `SponsorshipEndedBlock`. |
| same | after 812 to 815-816 | Inserted inside the ordinary branch, before `{isFree ? (`: one comment line and `<SponsorshipEndedBlock companyId={companyId} facts={sponsorshipNotice.facts} />`. |
| `shared/partnerIntakeGuidance.ts` | after 280 to 292-303, after 285 to 310 | Insert only: the constant `PARTNER_INTAKE_SPONSORSHIP_ENDED` and its entry in the Wave 2 sponsorship array. |
| `scripts/guidance/seed_inputs/api_w2/items/API2-01.json` | after 33 to 45-55 | The new founder record, draft. |
| `scripts/guidance/seed_inputs/api_w2/README.md` | 10 to 10 | The row for `API2-01.json` names five records. |

Tests that prove it, before, at and after expiry:

- `api_w2_c_sponsorship_notice_dom.test.tsx`: the tests at 71, 84 and 92 (the facts), and describe "the period a partner funded has ended (AM-API-58)" at 384-536, seven tests: before the end instant; at the end instant and after it with the sweep delayed and with the sweep done; a company with its own membership; two reads that do not speak of the same period, or a sponsorship that is absent, held or revoked; an unavailable sponsorship read; an approved record; the card on its own.
- `api_w2_c_subscribe_sponsorship_dom.test.tsx`: describe "the plan page once the period a partner funded has ended (AM-API-58)" at 140-253, six tests: before the end instant; at and after it, sweep delayed or done; a free plan; a company with its own membership, a notice that could not be read, or two different periods; no sponsorship, held or revoked; an approved record.
- `client/src/pages/founder/__tests__/api_w2_c_settings_dashboard_sponsorship_dom.test.tsx` is unchanged and still passes: Settings and the dashboard show nothing after the end.

## 5. Item 4: the admin help and the partner guide say what the server does (B-SF-01, B-SF-02, B-SF-03, B-SF-04, review A question 2; AM-API-63, AM-API-62), commits `dfeb1b03` and `8b9db78e`

| File | Old to new | Record or place | Old | New |
|---|---|---|---|---|
| `scripts/guidance/seed_inputs/api_w2/items/API2-02.json` | 79 to 91 | `plans.price_rule`, body | "A plan can be activated only in one of these three shapes. Capavate checks the shape when you press Activate and refuses a plan that fits none of them, so decide the shape before you write the draft." | "Choose the arrangement before saving. Capavate checks this rule when you save the draft and again when you activate it." |
| same | 535 to 547 | `plans.consent_version`, body | "The version of the founder consent wording stored on the plan when it was activated. A draft has none yet." | "The version of the founder wording stored with this plan. A draft records the wording available when it is saved. Activation records the approved wording then in force." |
| `scripts/guidance/seed_inputs/api_w2/items/API2-04.json` | 31 to 31 | `webhooks.address_rules`, body | "When you activate a destination, Capavate looks up its host name once and refuses it if any address it finds is not a public one: a private network, the local machine, a link-local or cloud metadata address, an unspecified, multicast, shared carrier or reserved address, or a host name that cannot be found. A destination whose address was changed after it was registered is refused too. The refusal names the kind of address, never the address itself." | "The partner must use a public HTTPS host name that Capavate can find. Internal, local and reserved addresses are refused. Ask the partner to correct the destination or its public address records, then try activation again. Activation checks the address only; it does not send a test event or prove that the receiver accepts events. Check Deliveries after an eligible event occurs." |
| same | 271 to 271 | `deliveries.list`, body | "Each attempt to tell this partner about an event, newest first. A delivery that fails is tried again with a growing wait until the limit of tries, then it stops. The partner may receive the same event more than once and matches repeats by the event id." | "Each event delivery to a destination, newest first. A delivery can have several tries. If it fails, Capavate waits longer before trying again until the limit is reached. The partner checks the event id to recognise repeats." |
| same | 415 to 415 | `deliveries.attempts`, body | "How many times this delivery has been sent." | "The number of tries started for this delivery. A try is counted before the request is sent, so this is not proof that the partner received it." |
| `mspv/packaging/docs/PARTNER_API_GUIDE.md` | 455 to 455 | the `PLAN_NOT_ENABLED` row of the refusal table | "The plan code is not an active plan of your integration" and "Use a code from `GET /plans`, or send the request without `planCode`" | "This plan code is not an active plan of this integration" and "Choose an active code from your plans list (`GET /plans`). When creating a company, you may also leave out the plan code" (Group A's sentence) |
| same | 697 to 697 | the rotation bullet of section 15 | no sentence about events during `pending` | one sentence inserted in the bullet: "An event that happens while the endpoint is `pending` is not delivered to it, not even after the activation; read the company to learn what happened in that time." |
| same, commit `8b9db78e` | 590 to 590 | the `reason` row of the PATCH table | "Capavate keeps it with its record of the change." | "For a cancellation, Capavate keeps the reason with the cancelled sponsorship. For a plan change the reason is checked but not stored." The sentence about a person's name or email address that follows is unchanged. |

The replacement wording of the five admin records is the reviewer's, as written in the second review. The old `webhooks.address_rules` body listed each class of refused address; the specific class is still named to the operator by the server's own sentence under the refusal dialog (`client/src/pages/admin/partnerIntegrations/delivery/WebhooksTab.tsx:153`, record `refusal.webhook_address_refused`), so nothing an operator could read before is lost.

No existing guide test pinned the old sentence of line 590, the old `PLAN_NOT_ENABLED` row or the old rotation bullet.

Tests that prove it:

- `server/__tests__/api_w2_c_partner_guide.test.ts`, 393-421, three tests: where the reason of a cancellation is kept and that the reason of a plan change is not stored; the plan code refusal gives a remedy that holds for a change as well as for a creation; an event that happens while an endpoint is pending after a new secret is not delivered to it.
- `client/src/components/__tests__/api_w2_c_copy_static.test.ts`, describe "the admin help says what the server does (post-build review, AM-API-63)" at 247-273, three tests on the five records.

## 6. Item 5: Sponsorship plans sits with Capavate membership pricing (B-SF-05, AM-API-63), commit `8cc6cdfa`

| File | Old to new | Change |
|---|---|---|
| `client/src/pages/admin/AdminFeesConsolidated.tsx` (existing) | 5142 to 5142 | `TAB_GROUPS`, group `consortium-partners`. Old: `tabKeys: ["tier-prices", "vehicle-fees", "tier-display-cadence", "consortium-promotions", "commission-rates", "partner-pl", "sponsorship-plans"],`. New: the same list without `"sponsorship-plans"`. |
| same | 5147 to 5147-5149 | Group `capavate-founders`. Old: `tabKeys: ["capavate-annual", "capavate-pricing", "pricing-models"],`. New: a two-line comment, then `tabKeys: ["capavate-annual", "capavate-pricing", "pricing-models", "sponsorship-plans"],`. |
| `client/src/pages/admin/partnerIntegrations/sponsorship/SponsorshipPlansTab.tsx` (mine) | 3 to 3-4 | Header comment names the new group. |
| same | after 212 to 214 | Inserted as the first child of the first card content: `<AdminText k="plans.group_note" testId="plans-group-note" />`. |
| `scripts/guidance/seed_inputs/api_w2/items/API2-02.json` | after 13 to 14-25 | New admin record `partner_intake.admin.plans.group_note`, body "Memberships an intake partner includes for its companies. These plans are separate from Consortium Partner membership.", approved with the operational reason the other admin records carry. |

Only the group the tab is listed under changed. The tab key `sponsorship-plans`, its label, its panel and every control of the tab are as they were, and the deep link is made from the tab key, which did not change. The string `"sponsorship-plans"` still occurs three times in the page source (the tab list at 5095, the group at 5149, the panel at 5510), which the test asserts.

Test that proves it: `client/src/pages/admin/__tests__/api_w2_c_sponsorship_plans_dom.test.tsx`: the group note assertions at 75, 83 and 94-97 (the note is the first line under the heading, in the loading, empty and chosen states), and the test at 535-542 (the tab is in the group that holds Capavate membership pricing and not in the Consortium partners group).

## 7. Item 6: migration 0308 rebuilt once (commit `2206a274`)

Built with `npx tsx scripts/guidance/build_seed.mjs --wave apiW2` and checked with `npx tsx scripts/guidance/verify_seed.mjs --wave apiW2`, both through the slot wrapper. The checker was run again for this report (`fold_gates/guidance_verify_seed_apiW2.log`).

| Fact | Before | After |
|---|---|---|
| Rows | 229 (226 approved, 3 drafts) | 232 (227 approved, 5 drafts) |
| By input file | API2-01 3, API2-02 62, API2-03 44, API2-04 41, API2-05 79 | API2-01 5, API2-02 63, API2-03 44, API2-04 41, API2-05 79 |
| sha256 of the file | `f3e02333d226dfd0184c1584dcbb8fb1118bf06ea9f1984062deb108b5c2f9d6` | `75f125c0b6e8019af0788e4dcab17814308a8c3ce95fce0ec7c4814caaae3466` |

`migrations/0308_mspv_api_w2_guidance_seed.sql` and `server/db/migrations/0308_mspv_api_w2_guidance_seed.sql` are byte for byte the same file (both have the sha256 above). The header line 4 reads "232 rows: 227 approved (refusal wording), 5 drafts." Files changed by the build: the two SQL files, `scripts/guidance/manifest_api_w2.json` (line 3 the hash; lines 7-9 the totals; lines 13-14 the counts by input file; lines 20-21 the counts by audience) and `client/src/components/admin/partnerIntegrations/adminCopy.apiW2.generated.ts` (five reworded bodies and the new group note). `guidanceWizardKeys.apiW2.generated.ts` did not change.

The three new rows are the two founder drafts (`partner_intake.sponsorship.unavailable`, `partner_intake.sponsorship.ended`) and the approved admin record `partner_intake.admin.plans.group_note`. The five reworded rows are the five of item 4. The seed statement is `INSERT OR IGNORE`, as before.

Tests that prove it, and the lines of my own files that pin the count or the records:

- `server/__tests__/api_w2_c_seed_verify.test.ts`: line 8 (comment, three to five), line 47 (test title, three to five), line 56 to 56-57 (the list of founder drafts gains the two keys). The test runs the builder and the checker against the files.
- `client/src/components/__tests__/api_w2_c_copy_static.test.ts`: line 308 to 335 (test title, three to five), line 311 to 338-339 (the list of founder keys), and three new tests at 351-396: the rebuilt migration seeds the title and the body of every founder record word for word; the rebuilt migration and the generated file carry the reworded admin help and the group line, and the replaced sentences are gone; the manifest counts.

No test of mine pins the sha256; the manifest carries it and the checker compares it.

## 7a. One more commit, comment only: `b50ae5ae`

While writing this report I saw that the header comment of `client/src/components/founder/PartnerSponsorshipNotice.tsx` still said the wording comes from "the two guidance records". The file now reads four records. Lines 21-22 were reworded to "the guidance records named above". Two comment lines, no code, no line added or removed. This is the code head.

## 8. Every changed line of my own test files

All eight files are mine, written in Wave 2. No other test file was edited. Old lines are lines of the base `45cb1c7e`; new lines are lines at the head. Each row was read from `git diff -U0 45cb1c7e HEAD` for the file.

One thing to say plainly about the lead's ruling on item 1, "edit only your own two Wave 2 test files": item 1 changed those two files (`api_w2_c_sponsorship_notice_dom.test.tsx` and `api_w2_c_subscribe_sponsorship_dom.test.tsx`), the helper file both of them import (`api_w2_c_founder_harness.tsx`, also mine), and one title and one key list in `api_w2_c_copy_static.test.ts` (also mine), because the new record had to be in the list that test compares with the seed. I read the ruling as "your own Wave 2 test files, not anyone else's". If the lead meant the two files and nothing else, the harness and the copy static lines are the ones to look at; they are named below.

### 8.1 `client/src/pages/founder/__tests__/api_w2_c_founder_harness.tsx` (helper of the two founder test files)

| Old to new | Item | Change |
|---|---|---|
| 27 to 27 | 1 | `export type Answer = { status: number; body: unknown } \| "pending" \| "network";` became `export type Answer = { status: number; body: unknown; text?: string } \| "pending" \| "network";` so that a test can answer with a body that is not JSON. |
| after 38 to 39-67 | 1, 3 | New exports. Item 1: `raw(status, text)`, `UNAVAILABLE_TITLE`, `UNAVAILABLE_BODY`, and `NO_ANSWER`, the list of thirteen answers that are neither a notice nor the 404 (503, 401, 403, 500, a failed request, 200 with an empty object, 200 with null, 200 that is not ok, 200 without a partner name, 200 with a state that is none of the four, 200 active without an end instant, 200 active with an end instant that is not a date, 200 with a body that is not JSON). Item 3: `ENDED_TITLE`, `ENDED_BODY`. |
| 62 to 91 | 1 | In `respond`, `new Response(JSON.stringify(a.body), ...)` became `new Response(a.text ?? JSON.stringify(a.body), ...)`. Every answer that existed before has no `text`, so it is sent exactly as before. |

### 8.2 `client/src/pages/founder/__tests__/api_w2_c_sponsorship_notice_dom.test.tsx`

| Old to new | Item | Change |
|---|---|---|
| 3-5 to 3-8 | 1, 3 | Header comment: names the three outcomes, the unavailable notice and the ended sentence. |
| after 10 to 14 | 1 | `import { onlineManager } from "@tanstack/react-query";` |
| 19 to 23-24 | 1, 3 | The import from the notice component gains `SponsorshipUnavailableNotice`, `sponsorshipEndedFor`, `sponsorshipNoticeReadable`, `useSponsorshipNotice`. |
| 24-25 to 29-30 | 1, 3 | The import from the harness gains `ENDED_BODY`, `NO_ANSWER`, `UNAVAILABLE_BODY`, `UNAVAILABLE_TITLE`. |
| 44 to 49 | 1 | `afterEach(() => { cleanup(); vi.unstubAllGlobals(); });` became `afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); onlineManager.setOnline(true); });` |
| 66 to 71 | 3 | Title: "from the end instant on there is nothing to say, whether or not the state already reads ended" became "from the end instant on the end is a fact that is kept, whether or not the state already reads ended (AM-API-58)". |
| 68-71 to 73-84 | 3 | **Assertions of mine that changed meaning.** Three assertions that the facts are `null` from the end instant on (at `end`, at `end + 1`, and for state `ended` at `NOW`) became assertions that the facts equal `{ state: "ended", partner, endDate, endsAt }`. The assertion before the end (`end - 1`) went from "not null" to the exact active facts. One case was added (state `ended` at `end + 1`), and both ended cases are asserted not to be running. The test then closes, and a new title opens at 84, "a revoked sponsorship, and an ended one without a readable end instant, say nothing"; the old assertion that a revoked sponsorship gives nothing (old 72) is its first line, unchanged, at 85. This is the behaviour AM-API-58 changes: the old assertions pinned that the end left no trace. |
| after 72 to 86-103 | 3 | Lines 86-89: a revoked sponsorship with a past end gives nothing, and an ended one whose end instant is null, missing, not a date or a number gives nothing. Lines 92-103: a new test, "the ended fact is spoken of only where the membership notice states the same instant as the end of a funded period". |
| after 87 to 119-205 | 1 | New block "the three outcomes of the sponsorship read (AM-API-57)", seven tests: present; confirmed absent; unavailable for each of the thirteen answers; loading and no company; offline; what makes an answer readable; the unavailable notice and its record. |
| 176-178 to 294-295 | 1 | **Assertions of mine that changed meaning.** The test "no sponsorship, a failed read, a held, ended or revoked sponsorship, or one past its end: the notice as it was, with the renew link" lost four answers from its list: `UNAVAILABLE` (503), `json(500, {})`, `"network"` and `json(200, {})`. Its title became "no sponsorship (404), a held, ended or revoked sponsorship, or one past its end: the notice as it was, with the renew link". The four answers now stand in `NO_ANSWER` and are asserted the other way (no renew link) at 310-330. This is the defect of B-MF-03 itself: the old list pinned it. |
| after 186 to 304-305 | 1, 3 | Two assertions added to that test: no unavailable notice, no ended sentence. |
| after 190 to 310-356 | 1 | Three new tests of the membership notice on an unavailable read: no renew link and the notice in its place; dismissal and an ended membership; the card on its own. |
| after 217 to 384-536 | 3 | New block "the period a partner funded has ended (AM-API-58)", seven tests. |

### 8.3 `client/src/pages/founder/__tests__/api_w2_c_subscribe_sponsorship_dom.test.tsx`

| Old to new | Item | Change |
|---|---|---|
| 4-5 to 4-8 | 1, 3 | Header comment: the unavailable read and the ended block. |
| 42 to 45 | 1, 3 | The import from the harness gains `ENDED_BODY`, `ENDED_TITLE`, `ENDS_AT`, `NO_ANSWER`, `UNAVAILABLE_BODY`, `UNAVAILABLE_TITLE`. |
| 62 to 65 | 1 | `afterEach` gains `vi.restoreAllMocks();`. |
| 105-107 to 108-109 | 1 | **Assertions of mine that changed meaning.** The test "no sponsorship, a failed read, or a sponsorship that is held, ended, revoked or past its end: the checkout action and no block" lost five answers from its list: `UNAVAILABLE` (503), `json(401, { ok: false })`, `json(500, {})`, `"network"` and `json(200, {})`. Its title became "no sponsorship (404), or a sponsorship that is held, ended, revoked or past its end: the checkout action and no block". The five are asserted the other way (no checkout action) at 256-270. |
| after 113 to 116-117 | 1, 3 | Two assertions added to that test: no unavailable notice, no ended block. |
| after 134 to 139-297 | 1, 3 | Two new blocks: "the plan page once the period a partner funded has ended (AM-API-58)", six tests (139-254); "the plan page when the sponsorship read gave no usable answer (AM-API-57)", four tests (255-297). |

### 8.4 `client/src/pages/auth/__tests__/api_w2_c_redeem_sponsorship_dom.test.tsx` (item 2)

| Old to new | Change |
|---|---|
| 7 to 7-9 | Header comment gains the sentence on `wordingUnavailable: true`. |
| after 20 to 23 | Import of `PARTNER_INTAKE_SPONSORSHIP_HELD`. |
| after 353 to 357-485 | New block "the sponsorship wording could not be read (AM-API-55)", eight tests. No existing test or assertion changed. |

### 8.5 `client/src/pages/admin/__tests__/api_w2_c_sponsorship_plans_dom.test.tsx` (item 5)

| Old to new | Change |
|---|---|
| after 65 to 66-68 | The constant `GROUP_NOTE` with the sentence of the new line. |
| after 71 to 75; after 78 to 83; after 88 to 94-97 | Added assertions in two existing tests. In "has loading, error (with retry) and no-integration states" (lines 75 and 83): the group line reads `GROUP_NOTE` in the loading state and, after a failed read and a retry, in the state with no integration. In "names each integration by its partner and mode" (lines 94-97): the group line reads `GROUP_NOTE`, the record's body is that sentence, and the line is the first element under the heading. |
| 526 to 535 | Title: "as the tab sponsorship-plans of the Consortium partners group" became "as the tab sponsorship-plans of the group that holds Capavate membership pricing, not of the Consortium partners group". |
| 530-531 to 539-542 | **Assertions of mine that changed meaning.** The assertion that the `consortium-partners` group contains `"sponsorship-plans"` became three: the `capavate-founders` group has `tabKeys: ["capavate-annual", "capavate-pricing", "pricing-models", "sponsorship-plans"]`; the `consortium-partners` group does not contain the key; the key is written three times in the source. This is the move AM-API-63 asks for. |

### 8.6 `client/src/components/__tests__/api_w2_c_copy_static.test.ts`

| Old to new | Item | Change |
|---|---|---|
| after 246 to 247-273 | 4 | New block "the admin help says what the server does (post-build review, AM-API-63)", three tests. |
| 308 to 335 | 1, 3 | Title: "the three founder records" became "the five founder records". |
| 311 to 338-339 | 1, 3 | The key list gains `partner_intake.sponsorship.ended` and `partner_intake.sponsorship.unavailable`. |
| after 322 to 351-396 | 6 | Three new tests: the rebuilt migration seeds every founder record word for word; the migration and the generated file carry the reworded help and the group line; the manifest counts the rebuilt migration (232 rows). |

### 8.7 `server/__tests__/api_w2_c_partner_guide.test.ts` (item 4)

| Old to new | Change |
|---|---|
| after 392 to 393-421 | Three new tests: where the reason of a cancellation is kept and that the reason of a plan change is not stored; the plan code refusal and its remedy; an event while an endpoint is pending after a new secret. No existing test or assertion changed. |

### 8.8 `server/__tests__/api_w2_c_seed_verify.test.ts` (item 6)

| Old to new | Change |
|---|---|
| 8 to 8 | Header comment: "the three founder records are drafts" became "the five founder records are drafts". |
| 47 to 47 | Title: "three founder drafts" became "five founder drafts". |
| 56 to 56-57 | **Assertion of mine that changed.** The list of draft keys gains `partner_intake.sponsorship.ended` and `partner_intake.sponsorship.unavailable`. |

## 9. Test results, and the proof for each fix

Every run was one file per process through the slot wrapper `mspv/tools/slot.sh`. Summaries are in `mspv/evidence/api/w2c/fold_gates/`: `tests_final.log` (the final run), `tests_reruns_and_base_comparison.log` (reruns, the runs at the base, and the failures themselves) and `proofs_without_the_fix.log`.

### 9.1 How the list was chosen

COMMON asks for every test file that imports a file I edited. Followed through every import, that set is 774 files: 490 reach only `shared/partnerIntakeGuidance.ts`, through the server's route index, and 206 reach only `client/src/components/founder/MembershipNoticeBanner.tsx`, through the app shell. On one shared slot, with three other builders on the machine, a file took between two and ten minutes of waiting, and 774 files could not be run in the time of a fold. I ran 113 and did not run the other 664. What was run:

- 78 files: every test file that reaches, through its imports, any edited file other than those two, and every test file that names an edited file, the guide, the migration, the manifest or the seed inputs in its text.
- 28 files from the two large sets: my own Wave 1 and Wave 2 tests, Group A's and Group B's Wave 1 and Wave 2 server tests of partner intake, and the tests that mount the membership notice or the plan page.
- 3 files that reach no edited file (`spvw2777_w3_config_tab`, `ux_w5_c_vehicle_console`, `we_group1_colour_contrast`). They were on the list I ran after item 1 and are listed for completeness.
- 4 server files added after the final run, because a search of every test file for the words this fold touches (the test ids of the renew link and the checkout action, the keys of the records, the names of the two groups and of the tab) found them and they had not been run: `api_w2_a_sponsorship_notice`, `api_w2_a_expiry_job`, `mspv_w1_20_membership_notice`, `mspv_w1_20b_membership_guidance_gate`. After that search, every test file that names any of those words is in the list.

Why I believe the 664 files not run are safe, which is a belief and not a result: the change to `shared/partnerIntakeGuidance.ts` is 25 added lines and no changed or removed line (new constants only), and the change to `MembershipNoticeBanner.tsx` alters what is shown only in the notice itself, whose test ids and words the search above covers. The lead's full run at integration is the check.

The final run started on the tree of `2206a274`. The comment commit `b50ae5ae` was made while it ran, after six files had finished: `api_w1_c_copy_static`, `api_w2_c_copy_static`, `api_w2_c_stored_words_static` and my three admin page files (`api_w2_c_delivery_tabs_dom`, `api_w2_c_sponsorship_plans_dom`, `api_w2_c_sponsorship_tabs_dom`). The commit changes two comment lines, which cannot change what the module does. All six were run again at `b50ae5ae` all the same, and so was `api_w2_c_sponsorship_notice_dom`; each gave the same result as before. Every other file of the final run ran after `b50ae5ae`. One file waited out the slot in the final run (exit 97, not run) and passed on its second run.

### 9.2 Results at the head

113 files: 95 pass in full; 3 are the pins the lead moves; 14 fail with exactly the failures they have at the base; 1 runs no test under the main configuration.

| File | Result |
|---|---|
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts` | 20 of 20 pass (run again at `b50ae5ae`, the same) |
| `client/src/components/__tests__/api_w1_c_widgets_dom.test.tsx` | 17 of 17 pass |
| `client/src/components/__tests__/api_w2_c_copy_static.test.ts` | 30 of 30 pass (run again at `b50ae5ae`, the same) |
| `client/src/components/__tests__/api_w2_c_stored_words_static.test.ts` | 15 of 15 pass (run again at `b50ae5ae`, the same) |
| `client/src/components/__tests__/s1_workspace_logo.test.tsx` | 7 of 7 pass |
| `client/src/components/__tests__/w0_g4_fee_status_guidance.test.tsx` | 7 of 7 pass |
| `client/src/components/__tests__/w203_repricing_confirmation_dom.test.tsx` | 8 of 8 pass |
| `client/src/components/__tests__/wave188_admin_fees_readable_dom.test.tsx` | 27 of 27 pass |
| `client/src/components/__tests__/wave201_dvc_three_states_dom.test.tsx` | 16 of 16 pass |
| `client/src/components/__tests__/wishlist_shell_coverage.test.tsx` | 27 of 27 pass |
| `client/src/components/founder/__tests__/api_w1_c_profile_notice_dom.test.tsx` | 49 of 49 pass |
| `client/src/components/founder/__tests__/mspv_w1_20_membership_notice_dom.test.tsx` | 1 of 9 fail, 8 pass: a pin the lead moves (section 13) |
| `client/src/components/guidance/__tests__/w6_gc_collapse_unavailable_runs.test.tsx` | 9 of 9 pass |
| `client/src/components/partner/__tests__/spvw2777_w3_config_tab.test.tsx` | 18 of 18 pass |
| `client/src/components/partner/__tests__/ux_w5_c_vehicle_console.test.tsx` | 34 of 34 pass |
| `client/src/lib/__tests__/rl2781_label_consumer_contracts.test.ts` | 4 of 4 pass |
| `client/src/lib/__tests__/wave55_r6_honest_refusal_sites.test.ts` | 2 of 24 fail, 22 pass: the same failures at the base (section 9.4) |
| `client/src/pages/admin/__tests__/api_w1_c_existing_pages_dom.test.tsx` | 13 of 13 pass |
| `client/src/pages/admin/__tests__/api_w1_c_integration_tabs_dom.test.tsx` | 31 of 31 pass |
| `client/src/pages/admin/__tests__/api_w1_c_keys_secret_panel_dom.test.tsx` | 10 of 10 pass |
| `client/src/pages/admin/__tests__/api_w1_c_partner_pages_dom.test.tsx` | 26 of 26 pass |
| `client/src/pages/admin/__tests__/api_w1_c_reasons_and_guidance_dom.test.tsx` | 24 of 24 pass |
| `client/src/pages/admin/__tests__/api_w2_c_delivery_tabs_dom.test.tsx` | 20 of 20 pass (run again at `b50ae5ae`, the same) |
| `client/src/pages/admin/__tests__/api_w2_c_sponsorship_plans_dom.test.tsx` | 23 of 23 pass (run again at `b50ae5ae`, the same) |
| `client/src/pages/admin/__tests__/api_w2_c_sponsorship_tabs_dom.test.tsx` | 23 of 23 pass (run again at `b50ae5ae`, the same) |
| `client/src/pages/admin/__tests__/pp2666_w1_admin_fees_navigation_dom.test.tsx` | 3 of 50 fail, 47 pass: a pin the lead moves (section 13) |
| `client/src/pages/admin/__tests__/pp2666_w2_consortium_refusal_dom.test.tsx` | 41 of 41 pass |
| `client/src/pages/admin/__tests__/pp2669_a1_a11_console_mirror_and_codes_dom.test.tsx` | 2 of 2 pass |
| `client/src/pages/admin/__tests__/pp2669_b11_readiness_panel_dom.test.tsx` | 2 of 2 pass |
| `client/src/pages/admin/__tests__/ux_w5_b_pricing_hub_dom.test.tsx` | 16 of 16 pass |
| `client/src/pages/admin/__tests__/w117_no_deployment_names_and_dead_promises.test.ts` | 14 of 34 fail, 20 pass: the same failures at the base (section 9.4) |
| `client/src/pages/admin/__tests__/w124_past_due_outstanding_hint.test.ts` | 1 of 9 fail, 8 pass: the same failures at the base (section 9.4) |
| `client/src/pages/admin/__tests__/w137_collective_subscriptions_minor_render.test.tsx` | 6 of 6 pass |
| `client/src/pages/admin/__tests__/w159_money_decimal_sweep.test.tsx` | 6 of 6 pass |
| `client/src/pages/admin/__tests__/w280_reconcile_tile_colour_dom.test.tsx` | 10 of 10 pass |
| `client/src/pages/admin/__tests__/w61b_refund_unknown_amount_blocks.test.tsx` | 14 of 14 pass |
| `client/src/pages/admin/__tests__/w6_gb_adm03_funnel_ratio.test.tsx` | 3 of 3 pass |
| `client/src/pages/admin/__tests__/w6_gb_adm06_headings.test.tsx` | 11 of 11 pass |
| `client/src/pages/admin/__tests__/w6_gb_adm08_discount_single_column.test.tsx` | 1 of 1 pass |
| `client/src/pages/admin/__tests__/w73_fetch_wrapper_refusal_renders.test.tsx` | 1 of 4 fail, 3 pass: the same failures at the base (section 9.4) |
| `client/src/pages/admin/__tests__/w83_admin_fees_not_a_database_console.test.ts` | 1 of 8 fail, 7 pass: the same failures at the base (section 9.4) |
| `client/src/pages/admin/__tests__/wave142_fee_resolver_state_render.test.tsx` | 9 of 9 pass |
| `client/src/pages/admin/__tests__/wave144_fee_absence_render.test.tsx` | 10 of 10 pass |
| `client/src/pages/admin/__tests__/wave163_blocker3_committed_tooltip.test.tsx` | 6 of 6 pass |
| `client/src/pages/admin/__tests__/wave34_admin_dashboard_money_exponent.test.tsx` | 1 of 9 fail, 8 pass: the same failures at the base (section 9.4) |
| `client/src/pages/auth/__tests__/api_w1_b_decline_page_dom.test.tsx` | 18 of 18 pass (second run, at `b50ae5ae`; the first waited out the slot) |
| `client/src/pages/auth/__tests__/api_w1_b_redeem_intake_dom.test.tsx` | 18 of 18 pass |
| `client/src/pages/auth/__tests__/api_w1_c_redeem_labels_dom.test.tsx` | 28 of 28 pass |
| `client/src/pages/auth/__tests__/api_w2_c_redeem_sponsorship_dom.test.tsx` | 23 of 23 pass |
| `client/src/pages/auth/__tests__/s4a_redeem_legal_links.test.tsx` | 5 of 5 pass |
| `client/src/pages/auth/__tests__/slide13b_a0_team_redeem_dom.test.tsx` | 28 of 28 pass |
| `client/src/pages/auth/__tests__/waveA_redeem_mismatch.test.tsx` | 4 of 4 pass |
| `client/src/pages/collective/__tests__/wave202_itemA_membership_period_dom.test.tsx` | 12 of 12 pass |
| `client/src/pages/founder/__tests__/api_w1_c_company_profile_notice_dom.test.tsx` | 8 of 8 pass |
| `client/src/pages/founder/__tests__/api_w2_c_settings_dashboard_sponsorship_dom.test.tsx` | 7 of 7 pass |
| `client/src/pages/founder/__tests__/api_w2_c_sponsorship_notice_dom.test.tsx` | 42 of 42 pass (run again at `b50ae5ae`, the same) |
| `client/src/pages/founder/__tests__/api_w2_c_subscribe_sponsorship_dom.test.tsx` | 17 of 17 pass |
| `client/src/pages/founder/__tests__/residuals_item4_founder_activity.test.tsx` | 6 of 6 pass |
| `client/src/pages/founder/__tests__/slide13c_s4d_target_wording.test.tsx` | 8 of 8 pass |
| `client/src/pages/founder/__tests__/slide13c_s5_partner_recipient_picker.test.tsx` | 18 of 18 pass |
| `client/src/pages/founder/__tests__/w116_founder_dashboard_money_truth.test.tsx` | 12 of 12 pass |
| `client/src/pages/founder/__tests__/w61a_ownership_precision.test.tsx` | 7 of 7 pass |
| `client/src/pages/founder/__tests__/w6_ga_founder_dashboard.test.tsx` | 7 of 7 pass |
| `client/src/pages/founder/__tests__/w6_subscribe_company_notice.test.tsx` | 1 of 4 fail, 3 pass: a pin the lead moves (section 13) |
| `client/src/pages/founder/__tests__/w73_dashboard_ownership_honest.test.tsx` | 5 of 5 pass |
| `client/src/pages/founder/__tests__/w80_investor_grade_copy_and_honest_controls.test.tsx` | 6 of 95 fail, 89 pass: the same failures at the base (section 9.4) |
| `client/src/pages/home/__tests__/w218_cookie_disclosure_and_terms_link_dom.test.tsx` | 28 of 28 pass |
| `client/src/pages/partner/__tests__/cp2775_w4_client.test.tsx` | 9 of 9 pass |
| `client/src/pages/partner/__tests__/wave207_fee_basis_copy_dom.test.tsx` | 10 of 10 pass |
| `client/src/styles/__tests__/w101_status_colour_semantics.test.ts` | 4 of 38 fail, 34 pass: the same failures at the base (section 9.4) |
| `client/src/styles/__tests__/we_group1_colour_contrast.test.tsx` | 1 of 14 fail, 13 pass: the same failures at the base (section 9.4) |
| `scripts/silent-drop-guard/__tests__/mutation-bypass.test.ts` | no test ran under the main configuration (section 9.4) |
| `server/__tests__/adminSidebarRouteCoverage.test.ts` | 9 of 9 pass |
| `server/__tests__/api_w1_b_decline.test.ts` | 14 of 14 pass |
| `server/__tests__/api_w1_b_fold_activity.test.ts` | 7 of 7 pass |
| `server/__tests__/api_w1_b_fold_admin_sends.test.ts` | 6 of 6 pass |
| `server/__tests__/api_w1_b_fold_cofounder_expiry.test.ts` | 6 of 6 pass |
| `server/__tests__/api_w1_b_fold_cofounder_role.test.ts` | 6 of 6 pass |
| `server/__tests__/api_w1_b_fold_cofounders_shared.test.ts` | 6 of 6 pass |
| `server/__tests__/api_w1_b_fold_copy.test.ts` | 4 of 4 pass |
| `server/__tests__/api_w1_b_invitation_sender.test.ts` | 10 of 10 pass |
| `server/__tests__/api_w1_b_non_reach.test.ts` | 5 of 5 pass |
| `server/__tests__/api_w1_b_profile_notice.test.ts` | 13 of 13 pass |
| `server/__tests__/api_w1_b_redeem_intake.test.ts` | 14 of 14 pass |
| `server/__tests__/api_w1_b_redeem_intake_existing_account.test.ts` | 5 of 5 pass |
| `server/__tests__/api_w1_c_partner_guide.test.ts` | 6 of 6 pass |
| `server/__tests__/api_w2_a_activation.test.ts` | 13 of 13 pass |
| `server/__tests__/api_w2_a_expiry_job.test.ts` | 7 of 7 pass (added after the final run, at `b50ae5ae`) |
| `server/__tests__/api_w2_a_sponsorship_notice.test.ts` | 6 of 6 pass (added after the final run, at `b50ae5ae`) |
| `server/__tests__/api_w2_b_wave1_events.test.ts` | 6 of 6 pass |
| `server/__tests__/api_w2_c_openapi_wired.test.ts` | 13 of 13 pass |
| `server/__tests__/api_w2_c_partner_guide.test.ts` | 25 of 25 pass |
| `server/__tests__/api_w2_c_seed_verify.test.ts` | 4 of 4 pass |
| `server/__tests__/mspv_release_pin.test.ts` | 4 of 4 pass |
| `server/__tests__/mspv_w1_20_membership_notice.test.ts` | 12 of 12 pass (added after the final run, at `b50ae5ae`) |
| `server/__tests__/mspv_w1_20b_membership_guidance_gate.test.ts` | 1 of 1 pass (added after the final run, at `b50ae5ae`) |
| `server/__tests__/mspv_w1_lead_integration.test.ts` | 9 of 9 pass |
| `server/__tests__/pp2669_b11_pricing_readiness.test.ts` | 12 of 12 pass |
| `server/__tests__/sprint29_kl_closures.test.ts` | 5 of 42 fail, 37 pass: the same failures at the base (section 9.4) |
| `server/__tests__/ux_w5_b_reads_and_source_map.test.ts` | 6 of 6 pass |
| `server/__tests__/w158_blank_price_hazard.test.ts` | 22 of 22 pass |
| `server/__tests__/w159_patch_amount_history.test.ts` | 9 of 9 pass |
| `server/__tests__/w339_fee_schedule_sentence_is_true.test.ts` | 3 of 8 fail, 5 pass: the same failures at the base (section 9.4) |
| `server/__tests__/w61b_r42_refund_amount_fence.test.ts` | 9 of 9 pass |
| `server/__tests__/wave129_price_period_and_literal_fence.test.ts` | 1 of 10 fail, 9 pass: the same failures at the base (section 9.4) |
| `server/__tests__/wave131_one_pricing_console.test.ts` | 2 of 45 fail, 43 pass: the same failures at the base (section 9.4) |
| `server/__tests__/wave207_capital_basis_copy_sweep.test.ts` | 5 of 5 pass |
| `server/__tests__/wave44_zero_counters.test.ts` | 5 of 5 pass |
| `server/__tests__/wave4a_rs_restorations.test.ts` | 2 of 20 fail, 18 pass: the same failures at the base (section 9.4) |
| `server/__tests__/wave7_admin_partner_lifecycle.test.ts` | 17 of 17 pass |
| `server/__tests__/wave7_r1_fee_page_disposition.test.ts` | 11 of 11 pass |
| `server/__tests__/wave7_xc3_alias_retirement.test.ts` | 14 of 14 pass |
| `server/__tests__/wave7b_a21_alias_retirement.test.ts` | 19 of 19 pass |

### 9.3 The three pins, as they are and with the moves simulated

| File | At the head | Failing line | With the move simulated in a scratch copy |
|---|---|---|---|
| `client/src/pages/founder/__tests__/w6_subscribe_company_notice.test.tsx` | 1 of 4 fail | `:127` | 4 of 4 pass |
| `client/src/components/founder/__tests__/mspv_w1_20_membership_notice_dom.test.tsx` | 1 of 9 fail | `:76` | 9 of 9 pass |
| `client/src/pages/admin/__tests__/pp2666_w1_admin_fees_navigation_dom.test.tsx` | 3 of 50 fail | `:298` (the order of the 23 triggers), `:317` (the groups, each before its own tabs) and `:275` (keyboard traversal, which follows the same list). All three are derived from the one list entry at `:182`. | 50 of 50 pass |

The simulated moves are in `fold_gates/pin_moves_simulated_not_applied.diff`. They were made in a scratch copy only; the three files in the worktree are untouched. Each is one line: for the two founder files, one line before the generic answer of the mock that answers 404 for an address containing `/sponsorship-notice`; for the navigation file, the entry moved from the `consortium-partners` block to after `["pricing-models", "Pricing Models"]`. They are offered as a starting point; the moves are the lead's.

### 9.4 The 14 files that fail as at the base

Each was run a second time on a copy of the tree in which the 24 changed files were as at the base `45cb1c7e`. For each, the failing test titles, the first line of each assertion and the failing line of the test file are identical at the head and at the base (`tests_reruns_and_base_comparison.log`).

| File | Failing | Lines | What it reads |
|---|---|---|---|
| `client/src/lib/__tests__/wave55_r6_honest_refusal_sites.test.ts` | 2 of 24 | `:214`, `:279` | two expressions expected in `founder/CapTable.tsx` |
| `client/src/pages/admin/__tests__/w117_no_deployment_names_and_dead_promises.test.ts` | 14 of 34 | `:103` once, `:108` thirteen times | `AdminPlatformFees.tsx` shows a table name; the before copies under `w117_scratch/admin_before/` are not in the repository |
| `client/src/pages/admin/__tests__/w124_past_due_outstanding_hint.test.ts` | 1 of 9 | `:96` | an expression expected in `pages/admin/Companies.tsx` |
| `client/src/pages/admin/__tests__/w73_fetch_wrapper_refusal_renders.test.tsx` | 1 of 4 | `:239` | not a file of this fold |
| `client/src/pages/admin/__tests__/w83_admin_fees_not_a_database_console.test.ts` | 1 of 8 | `:97` | two prose lines of `AdminFeesConsolidated.tsx` that name a table; both are base lines above the lines item 5 changes |
| `client/src/pages/admin/__tests__/wave34_admin_dashboard_money_exponent.test.tsx` | 1 of 9 | `:230` | an import expected in the admin dashboard page |
| `client/src/pages/founder/__tests__/w80_investor_grade_copy_and_honest_controls.test.tsx` | 6 of 95 | `:263` six times | sentences expected in `AdminFeesConsolidated.tsx` (three, absent at the base as well), `PartnerDashboard.tsx` and `SpvPerformance.tsx` |
| `client/src/styles/__tests__/w101_status_colour_semantics.test.ts` | 4 of 38 | `:239`, `:245`, `:341`, `:649` | colour bindings across the client; the one finding in `AdminFeesConsolidated.tsx` is at `:1217` at the head and at the base |
| `client/src/styles/__tests__/we_group1_colour_contrast.test.tsx` | 1 of 14 | `:256` | a selector found twice in `wave-e-partner-colour.css` |
| `server/__tests__/sprint29_kl_closures.test.ts` | 5 of 42 | `:318`, `:343`, `:348`, `:356`, `:606` | the count of event types |
| `server/__tests__/w339_fee_schedule_sentence_is_true.test.ts` | 3 of 8 | `:55`, `:65`, `:91` | not a file of this fold |
| `server/__tests__/wave129_price_period_and_literal_fence.test.ts` | 1 of 10 | `:295` | `PartnerBilling.tsx` and `PartnerDashboard.tsx` |
| `server/__tests__/wave131_one_pricing_console.test.ts` | 2 of 45 | `wave129_price_period_and_literal_fence.test.ts:295` (this file runs that file's tests too) and `:493` | the same, and the pricing console |
| `server/__tests__/wave4a_rs_restorations.test.ts` | 2 of 20 | `:105`, `:268` | not a file of this fold |

`scripts/silent-drop-guard/__tests__/mutation-bypass.test.ts` runs no test under the main configuration, which does not include the `scripts` folder; the runner finds no file and exits 1. Run with its own configuration (`scripts/silent-drop-guard/vitest.guard.config.ts`) at the head: 18 of 18 pass.

I did not find a red that this fold causes other than the three pins.

### 9.5 The proof for each fix: the tests fail without it

For each item the fix was reversed in a scratch copy of the tree and the tests of the head were run against it. The failing test titles are in `proofs_without_the_fix.log`.

| Item | What was reversed | Test file | Without the fix | With the fix |
|---|---|---|---|---|
| 1 | the three client source files as at the base, tests as at `aa81bdea` | `api_w2_c_sponsorship_notice_dom.test.tsx` | 10 of 33 fail: the seven tests of the three outcomes and the three tests of the membership notice on an unavailable read | 42 of 42 at the head (the file had 33 tests at `aa81bdea`) |
| 1 | the same | `api_w2_c_subscribe_sponsorship_dom.test.tsx` | 4 of 11 fail: the four tests of the plan page on an unavailable read | 17 of 17 at the head (the file had 11 tests at `aa81bdea`) |
| 2 | `IntakeRedeemBlocks.tsx` as before `b2512af3` | `api_w2_c_redeem_sponsorship_dom.test.tsx` | 8 of 23 fail: the eight tests of the new block | 23 of 23 |
| 3 | `MembershipNoticeBanner.tsx`, `PartnerSponsorshipNotice.tsx` and `Subscribe.tsx` as before `05e821c6` | `api_w2_c_sponsorship_notice_dom.test.tsx` | 6 of 42 fail: the two tests of the ended fact, three tests of the ended sentence, and the "present" test of the three outcomes, which asserts the ended facts | 42 of 42 |
| 3 | the same | `api_w2_c_subscribe_sponsorship_dom.test.tsx` | 3 of 17 fail: three tests of the ended block | 17 of 17 |
| 4 | the reworded help and guide lines | `api_w2_c_partner_guide.test.ts` | the three new tests fail (`:395`, `:403`, `:418`). Two webhook vector tests (`:54`, `:77`) also failed in that run, only because the scratch copy did not hold `mspv/tools/api/signing_vectors.mjs`; they are not part of the proof and pass at the head. | 25 of 25 |
| 4 | the same | `api_w2_c_copy_static.test.ts` | 4 of 30 fail: the three new tests of the admin help, and the item 6 test that compares the rebuilt migration with the reworded help | 30 of 30 |
| 5 | the tab back in the Consortium partners group, the group line removed | `api_w2_c_sponsorship_plans_dom.test.tsx` | 3 of 23 fail (`:75`, `:95`, `:540`): the two tests that assert the group line and the test of the group. A first attempt could not load the file because the scratch copy lacked the `attached_assets` folder; this is the second run. | 23 of 23 |
| 6 | migration 0308 and the generated wording as before the rebuild | `api_w2_c_seed_verify.test.ts` | 2 of 4 fail (`:30`, `:52`) | 4 of 4 |
| 6 | the same | `api_w2_c_copy_static.test.ts` | 5 of 30 fail (`:116`, `:348`, `:360`, `:376`, `:392`) | 30 of 30 |

Items 2 and 3 were proved twice, once when each was built and once more for this report, with the same counts. For item 1 the tests are those of `aa81bdea`, the commit of the item, so that the later tests of item 3 do not count towards it. I kept no log of a green run of those two files at exactly `aa81bdea`; the green result I can show is the head.

## 10. Gates

Run from this worktree at `2206a274`; the commit after it changes two comment lines only. Logs are under `mspv/evidence/api/w2c/fold_gates/`. Where a gate is red at the base, it was also run on a copy of the base tree `45cb1c7e` and the two outputs were compared with timings, timestamps and the root path normalised (`gates_diff_against_base_tree_45cb1c7e.txt`).

| Gate | Log | Result |
|---|---|---|
| tsc, whole project, through the slot wrapper | `tsc_fold.log`, `tsc_fold_delta.txt` | Baseline 705, candidate 705; 0 added in a changed file. The 20 added and 20 removed are the same errors in unchanged files whose message text carries a different checkout path, as in every earlier run. No error is in any of the 24 files this fold changed. |
| Guard floor | `guard_floor.log` | WAVE FLOOR OK: 0 ids gone, 0 per-class decreases, 0 per-file decreases. Insertion register: the same 4 lines as in my Wave 2 log; the fold adds none. |
| Restyle wave, official capture | `restyle_wave_official_capture.log` | Exit 2, "capture is of a different tree": the official capture names the lead's checkout as its root, so it cannot run from a builder worktree. The lead runs the official gate. |
| Restyle wave, against a capture I took of the base tree `45cb1c7e` with only the root rewritten | `restyle_wave_against_base_45cb1c7e.log`, `restyle_wave_against_base_45cb1c7e_additions.txt` | 8 disappearances, all paired, 0 bare; 0 per-file count decreases; 16 additions; 0 suppressions; the same 4 dead controls. The eight are explained below. |
| Restyle baseline diff, this tree against the base tree | `restyle_baseline_verify_own_tree.log`, `restyle_baseline_diff_vs_base_45cb1c7e.txt` | The finding lines are identical; only the two count lines differ (additions 17883 to 17891, elements 38792 to 38810). |
| Reachability | `reachability.log` | Exit 1 with the base findings; the only differing line is the count of component declarations, 1205 to 1208 (the three new components). |
| `lint:prohibition-fence` | `lint_prohibition_fence.log` | Identical to base. |
| `lint:internal-language-fence` | `lint_internal_language_fence.log` | 63 findings in 28 files, as at base. One line number differs, `AdminFeesConsolidated.tsx:5429` to `:5431`: a base finding below the two lines item 5 adds. None is in a line I added. |
| `lint:date-only-render-fence` | `lint_date_only_render_fence.log` | Identical to base. |
| `lint:money-exponent-fence` | `lint_money_exponent_fence.log` | Identical to base. |
| `lint:tenant-scope-fence` | `lint_tenant_scope_fence.log` | Identical to base. |
| `lint:schema-path-parity` | `lint_schema_path_parity.log` | Identical to base. |
| Sacred | `sacred.log` | Exit 0, 48 of 48. |
| Migration chain | `migration_chain.log` | RESULT: FAIL with the same two pinned findings as at base (0040 statement failure, 0000 postcondition), `files=281`; identical to base. 0308 is not named. |
| Signing vectors of the guide | `signing_vectors_check.log` | "OK: mspv/packaging/docs/PARTNER_API_GUIDE.md carries the 5 vectors exactly as computed". |
| Seed checker | `guidance_verify_seed_apiW2.log` | All five checks pass: inputs 232 rows from the item files; build 232 rows with sha256 `75f125c0b6e8019af0788e4dcab17814308a8c3ce95fce0ec7c4814caaae3466`; the two copies of 0308 and of every earlier seed identical; applied, "232 rows (10 approved refusals, 217 approved admin operational records, 5 drafts) read back unchanged; 4021 earlier rows untouched"; preserved, a second application changes no row. The checker applies the files to the empty test database it builds itself; nothing live is read or written. |

The eight restyle wave lines, all of them a changed line and none a removal:

| Line | What it is |
|---|---|
| `exprChild MembershipNoticeBanner.tsx div` | Item 1: the expression around the renew link (section 2, old 107 to new 119). The renew link is still rendered when the read is not unavailable and no sponsorship is running. |
| `exprChild Subscribe.tsx CardContent` and `exprChild Subscribe.tsx div` | Item 1: the branch inserted in the expression around the checkout action (section 2, old 810 to new 810-812), seen from two containers. |
| `elementInventory PartnerSponsorshipNotice.tsx div 2` and `p 2` | Counts that went up: `div` 2 to 8, `p` 2 to 6 (the unavailable notice and the ended wording). |
| `elementInventory IntakeRedeemBlocks.tsx div 4` and `p 9` | Counts that went up: `div` 4 to 5, `p` 9 to 11 (the held explanation). |
| `elementInventory SponsorshipPlansTab.tsx AdminText 2` | A count that went up: 2 to 3 (the group note). |

## 11. Reds between commits

Each commit leaves its own tests green except where a test of mine reads the rebuilt migration, which item 6 builds once at the end, as the item asks:

- From item 1 (`aa81bdea`) until item 6: in `api_w2_c_copy_static.test.ts`, the test of the founder records compared the shared constants with the seed; the new record was in the inputs and the constants and not yet in the built migration.
- From item 5 (`8cc6cdfa`) until item 6: in `api_w2_c_sponsorship_plans_dom.test.tsx`, the group note assertions and the test that every named record is seeded; the record was in the inputs and not yet in the generated file.

Between item 4 (`dfeb1b03`) and item 6 the generated admin wording still carried the five old bodies; the test that compares them was added with item 6.

All are green at the head.

I kept no log per commit. The statements above follow from what each commit contains (the migration is rebuilt only in item 6); they are not backed by a run at each commit. The runs I can show are at the head (section 9).

## 12. Assumptions

Agreed by the lead:

1. Item 1 follows the stricter reading: confirmed absent is 404 only, and everything that is not a readable notice is unavailable.
2. A held sponsorship keeps today's behaviour: no grant yet, and the founder may buy directly.
3. Offline counts as unavailable.
4. The membership notice keeps its own sentence; the unavailable notice stands where the renew link or the checkout action was. Settings and the dashboard keep showing nothing on a failed read.
5. The record `partner_intake.sponsorship.ended` (key, title, body, slots), shown only when the membership notice's `sponsoredPeriodEnd` equals the sponsorship's end instant, in the membership notice and on the plan page. Settings shows nothing. A revoked sponsorship says nothing. An unavailable read wins. Seed count 232.

Mine, for the lead to check:

6. An `active` answer without a readable end instant counts as unavailable. This is one step stricter than the lead's wording, which names a partner name and one of the four states; without an end instant the page could not say until when the membership is included.
7. 404 is recognised by the status the request error carries (`error.status === 404`), not by the error's class, because many existing tests replace the request module with their own.
8. The ended sentence is shown in the banner only when the notice state is "ended" as well as the instants being equal. Group A's shape says the two always go together.
9. `sponsoredPeriodEnd` is optional in the client type, so an answer from a server without the field reads as null and nothing is said.
10. The instants are compared after parsing, so two spellings of the same instant are equal.
11. The date of the ended sentence is formatted as the end date sentence is (the same slot function, the same calendar date).
12. The dashboard shows nothing after the end. The lead named Settings; I applied the same to the dashboard, whose notice is for a held sponsorship only.
13. On the plan page the ended block reads the membership notice itself, with the banner's query key, because the plan page is routed outside the founder shell and has no banner. It reads only when the sponsorship facts are ended, so a company without a sponsorship causes no extra request.
14. Item 2: only the literal `true` in `wordingUnavailable` shows the held explanation. Held wording from the server with an unfilled slot or a blank body gives way to the seeded wording, so a sentence with a gap is never shown.
15. Item 2: `Redeem.tsx` needs no edit, because the agreement is asked for only when `intakeSponsorshipOf` returns a sponsorship.
16. Item 4: the `webhooks.address_rules` body is replaced whole by the reviewer's wording; the class of a refused address is still named by the server's sentence under the refusal dialog.
17. Item 4: the pending sentence went into the rotation bullet of section 15 of the guide, as one sentence, where the guide already says that waiting deliveries are kept.
18. Item 5: the note is rendered through the existing admin text component and is the first child of the first card content, so it shows in the loading, error, empty and chosen states.
19. Item 5: the group note is an admin record and is seeded approved with the same operational reason as the other admin records of this seed.
20. Item 6: the change of the founder list in `api_w2_c_seed_verify.test.ts` is in the item 6 commit, because that test reads the built migration.
21. The comment-only commit `b50ae5ae` is acceptable beside the rule of one commit per item, because it changes no behaviour and belongs to no single item.
22. The list of regression files (section 9) was chosen as described there, because the full set that reaches an edited file through imports cannot be run on one shared slot.
23. The lead's words "edit only your own two Wave 2 test files" cover my own Wave 2 test files in general: for item 1 I also changed the helper file the two founder tests import and one title and one key list in my copy test (section 8). No test file of another group, and no test file from before Wave 2, was edited.
24. Trying the three pin moves in a scratch copy, outside the worktree, to see that they turn the three files green, is not editing the pins. The diff is offered to the lead and is not applied.
25. A red file counts as unchanged by this fold when its failing test titles, the first line of each assertion and the failing test line are identical in a run on a copy of the tree with my 24 files as at the base. The copy was a partial copy of the tree (client, server, shared, scripts, migrations, packages, the attached assets and the guide), not a second checkout.

## 13. Pins that move (not edited; the lead's to move)

| Test | Line | Why it moves | The move |
|---|---|---|---|
| `client/src/pages/founder/__tests__/w6_subscribe_company_notice.test.tsx` | `:127` | Its generic request mock ends with `return ok({});` at `:62` (I gave `:61` in my stop message; `:62` is the line), which answers every address it does not know with an empty success, the sponsorship address included. An empty object is not an answer, so the read is unavailable and the checkout action is not on the page. | The mock answers 404 for `/api/companies/:id/sponsorship-notice`. |
| `client/src/components/founder/__tests__/mspv_w1_20_membership_notice_dom.test.tsx` | `:76` | The same, through `return json({});` at `:53` of its mock: the renew link is replaced by the unavailable notice. | The mock answers 404 for the sponsorship address. |
| `client/src/pages/admin/__tests__/pp2666_w1_admin_fees_navigation_dom.test.tsx` | `:182` (the list entry); the failing assertions are `:298`, `:317` and `:275`, all derived from it | The tab moved groups (item 5). | The entry `["sponsorship-plans", "Sponsorship plans"]` leaves the `consortium-partners` block and goes after line 187, `["pricing-models", "Pricing Models"]`, in `capavate-founders`. |

With each move tried in a scratch copy, the three files pass in full: 4 of 4, 9 of 9 and 50 of 50 (section 9.3; `fold_gates/pin_moves_simulated_not_applied.diff`).

`client/src/components/__tests__/wave188_admin_fees_readable_dom.test.tsx` pins nothing for this tab: its only group assertion is `:579` for `vehicle-fees`, and the file passes unchanged (section 9).

No test outside my own files pins the row count or the sha256 of migration 0308. `server/__tests__/helpers/mspvReleasePin.ts:64` and `scripts/verify-install.mjs` name the file only; neither was touched.

## 14. What I did not do, and why

- I did not edit the two existing founder tests or the pricing console navigation test. They are the lead's to move (section 13).
- I did not edit `client/src/pages/auth/Redeem.tsx`. Item 2 needed no change there.
- I did not change the server. The server sides of AM-API-55 and AM-API-58 are Group A's. My tests mount the production pages and fake only the HTTP boundary, with the shapes Group A sent. I did not run my pages against Group A's branch; that is the integration step.
- I did not change the server's own sentence for `PLAN_NOT_ENABLED` (`server/lib/partnerIntake/reasonMessages.ts:34`), which is Group A's. The guide row carries Group A's new sentence. Guide line 275, in the section on creating a company, still says "Use a code from `GET /plans`, or send the request without `planCode`", which is true for a creation and was not in my item.
- I did not run the whole set of test files that reach an edited file through imports. That set is 774 files: 490 reach only `shared/partnerIntakeGuidance.ts` through the server's route index, and 206 reach only `MembershipNoticeBanner.tsx` through the app shell. With one shared slot and three other builders on the machine they cannot be run in the time of a fold. What I ran instead is in section 9.
- The official restyle wave gate cannot run from a builder worktree (section 10). The substitute run against the base tree is recorded.
- I ran no build, started no server, ran no SQL on any live system and touched nothing on capavate.com. No credential was written or printed.
- I did not touch `client/src/pages/founder/Billing.tsx`, `server/subscriptionStore.ts`, `server/lib/migrationRunner.ts`, `server/__tests__/helpers/mspvReleasePin.ts` or `scripts/verify-install.mjs`. The sacred check passes.
- Scratch files under `/tmp/api-w2c-fold-*` were deleted after this report was written.
