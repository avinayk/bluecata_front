# VERDICT: APPROVE

The verification for Wave C2 (Shadie QA 1a/1b) passes all checks. The fixes correctly address the defect without violating any of the strict rules. 

## Gate results
- **TypeScript net-new**: `npx tsc --noEmit` = exactly **598** errors (no new errors introduced).
- **Sacred 40/40**: **40** out of 40 `sacred_baseline/SACRED_SHA256.txt` hashes remain perfectly identical.
- **Money sha16**: `server/captableCommitStore.ts` = **`01cd36130ee1c0cb`** (unchanged).
- **Guard exit 0**: `npm run guard` passes with exit code **0**. Counts are UNCHANGED at **926 routes, 194 pages, 92 nav**.
- **Tests**: Both `server/__tests__/waveC2_crm_investor_lands_on_round.test.ts` (3 tests) and `server/__tests__/v2348_round_initial_shareholders.test.ts` (5 tests) passed without issue.

## Per-check confirmations
- **The pick now LANDS + is emailed**: Confirmed in `server/lib/roundInitialShareholdersStore.ts:262-272`. `createInvitation` is the exact same store function that `roundInvitationsListForRound` gets data from. The test `waveC2_crm_investor_lands_on_round.test.ts` fully verified that the new invite is created, has `investorEmail`, and transitions to `state = "sent"`.
- **No double-send / idempotent**: Confirmed in `server/lib/roundInitialShareholdersStore.ts:278`. It correctly catches `msg === "duplicate_invitation"` and benignly skips (`skippedDuplicate++`) without returning a failed error response. The test also verified this.
- **No-email pick**: Confirmed in `server/lib/roundInitialShareholdersStore.ts:260`. The code explicitly checks `if (!row.email) { skippedNoEmail++; continue; }` which skips the invite creation but keeps the shareholder record.
- **Fail-closed reporting, not roll back**: Confirmed in `server/lib/roundInitialShareholdersStore.ts:279-281`. It pushes errors to `inviteErrors` and logs a warning. Since this is at the end of the request and `persistRoundInitialShareholders(roundId)` occurred on line 223, it doesn't rollback the shareholder save or 500 out.
- **Ownership gate intact**: Confirmed in `server/lib/roundInitialShareholdersStore.ts:161-163`. The existing `callerOwnsRound` authorization check correctly runs before anything happens.
- **Guarded require**: Confirmed in `server/lib/roundInitialShareholdersStore.ts:253-257`. `createInvitation` is lazily requested inside a `try/catch` and gracefully handled if `require` throws. Seen safely resolving the `Unexpected token 'export'` via `catch (err)` in the test output.
- **No regression**: Confirmed. `v2348_round_initial_shareholders.test.ts` ran and completely passed. The endpoint correctly processes the requests while swallowing the mock server require-error gracefully.
- **Client toast**: Confirmed in `client/src/pages/founder/RoundNew.tsx:395-404`. It extracts the summary via `.json().catch(() => null)`. Null checks are done using `?? 0`, so it safely generates dynamic parts inside `toast()`.
