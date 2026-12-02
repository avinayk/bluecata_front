# Part 4 (commit c8eb75ca): the builder's stated differences, assumptions and guard lines

Copied by the lead from the builder's closing message, for the reviewers.

## Guard lines naming the builder's files (run after the last edit, on the shared working tree)
    FILE-COUNT-FELL  client/src/pages/partner/PartnerPipeline.tsx  events: 31 -> 30
    GONE  events  client/src/pages/partner/PartnerPipeline.tsx  |  RemoveRecordDialog  |  onSettled  |  expr:5481eb022a8c
Both from section 11.4: the remove-card window's onSettled now has the same text as the referral window's, and the guard counts a set. No button line. Nothing names PartnerSpvEngine.tsx. Full guard removed list against gates_base/guard_removed.txt: no new line names the builder's files; nothing left the list.

## Where the build differs from the document
1. Ruling B4-1: a third declared update of the remove-card test (old :302-303). The settle's promotions read comes after the DELETE, which is the purpose of change 1.3. The `order` line is kept; the assertion is now two. Assertion (2) sits in a waitFor that reads the call list again, because the settle's read is made after the message; one line before the press records the call index.
2. Ruling B4-2: "Where the row fits on one line nothing moves" is true of no row on this list; `flex-wrap justify-end` kept as written.
3. Ruling B4-3: the guard on the promotions loop, outside 11.4's one edit: `const promoList: unknown = promoQ.data?.promotions;` then the loop runs over it only when it is a list, and `if (!isPromotionEntry(p)) continue;`.
4. Guards: the chapter expected no finding line; there are the two events lines above.
5. The rewritten wound-down case is renamed, because its old name is no longer true; the comparison shows it as one gone and one new.
6. Board: one extra non-null mark (`listingRequests![s.id]!`) because the condition is now a boolean and the compiler no longer narrows; the sentence is one div fed by a ternary of two literal `.body(` calls, after the stage menu and outside the write-rights condition.
7. List: the per-row values are computed in a function called inside the row (as at :2209); the four elements remain direct children of the row div; the Draft test reads `reason === "draft"`.
8. Reach: tested as `hiddenByWindDown === true`; the rest of summariseReach is untouched.

## Assumptions
- Evidence pictures: the base pictures show the first screen only and only their first two rows are base rows; the README says so.
- Tests: the list case for Draft asserts disabled and tooltip without pressing (a press on a disabled button in the test DOM reaches the card and opens it); the board cases also cover date-only and status-only wound-down, a refused guidance read, and the seats analyst and viewer; the new refusal case and the B4-3 cases use made-up ids. The old fixtures of the remove-card file carry company ids from 26.96.0; not the builder's to change.
- B4-3 adds two cases, not one: the one asked for, and one for the first page load and for a good entry beside a null entry.
- "ss96_wound_down_filter" fixture "Cedar Vehicle" (closed, private) now shows the closed sentence on the list; no case of that file changed.

## Not run by the builder
The whole suite; the production build; the gate runner; a seed rebuild; the running application in a browser. The type check and guards were run on the shared working tree before the commit, not on the committed tree alone.
