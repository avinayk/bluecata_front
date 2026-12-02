# Wave 1 post-build fold: lead notes

Pre-fold integration head `aeba7a10` (reviewed by A, B, C). Fold code head `cc213c3c`. Branch `api/lead`.

## 1. What was merged, in order

| Merge commit | Branch and head | Items |
|---|---|---|
| `27db693e` | `api/w1a-fix` 70dfa6cd (6 commits on d59660da) | A-MF-01 (AM-API-15, reservation accepts refusal markers, real-module seam test `api_w1_a_batch_seam`), C-SF-02 (AM-API-23, environment answer `authorityConfigured` and `authority`), C-SF-03 (AM-API-24, production-mount transport test `api_w1_a_transport_mount`, 7 tests), B-SF-05 server part (AM-API-35, held item `companyName` and `externalRef` through one `readAdminOperationItem`), two PIN MOVES commits (api_w1_a_admin.test.ts:265 seven-member sorted list; :175 OPERATION_KEYS gains the two names). |
| `8108f2b1` | `api/w1b-fix` 88b561dd (14 code commits + report) | AM-API-16, 17, 18, 21, 22, 28, 29, 30, 31, 32, 33, 34, 37 and copy items 1 to 3; ten new `api_w1_b_fold_*` test files (89 tests). Report `mspv/evidence/api/w1b/FOLD_REPORT.md`. |
| `eba1242d` | `api/w1c-fix` 8b0a8ae6 (contains B's 88b561dd) | AM-API-19, 23 (panel), 25, 26, 30 (component, 13 reseeded founder records), 31 (tabs, nothing_to_retry), 34 (PARTNER_API_REASON_CODES), 35 (labels, nine refusal records, key expiry 23:59:59.999Z, held item fields rendered), 36 (subtitle, role labels, PIN MOVE 363c4d0e at slide13b_a0_team_redeem_dom.test.tsx:189 "owner" to "Founder"), copy items 5, 6, 7, 10, 11; `state.action_cofounder_expire` record; migration 0306 rebuilt once (316 records, sha256 14521e2f…, mirror identical). Report `mspv/evidence/api/w1c/REPORT.md` section 11. In the same merge commit the lead removed `additionalReasonCodes` from `server/lib/partnerIntake/wire.ts` (the two codes are now members of the list and the builder refuses a duplicate, which would otherwise have thrown at server load). |

Lead commits after the merges: `7d45cb31` (addendum wording of AM-API-29, 32, 33, 35, 36 as built; new AM-API-39 to 41; re-check brief; release-time copy list in INTEGRATION_NOTES section 7), `b454b5e4` (reconciliation below), `cc213c3c` (release pin and verify-install for 0307).

## 2. Reconciliations (lead decisions)

- `server/__tests__/api_w1_b_fold_reasons.test.ts`: Group B's document test passed `additionalReasonCodes: ["OPERATION_REFUSED", "KEY_REVOKED"]`, written against the pre-fold wire.ts. With Group C's list change the builder correctly refused the duplicate (1 of 12 failed on the first run, log kept). The test now builds the document as the mount does, with no additional codes; the assertions are unchanged. Commit `b454b5e4`.
- `server/__tests__/helpers/mspvReleasePin.ts` and `scripts/verify-install.mjs`: migration 0307 (Wave 2 schema) was added to the tree at `3c1ff357` before the fold, so the release pin test was red on the first run ("expected 307 to be 306", log kept). The pin, the mirror list, the regex (`030[0-7]`) and the ledger sentence now say 0307; the Wave 2 integration extends them again for 0308. Commit `cc213c3c`. This is the only change after the gates ran at `b454b5e4` (a one-line string-array addition and a `.mjs` file; the type-check and every lint gate are unaffected; the pin test passed 4/4 after the change).
- Group B deviations accepted and recorded in the addendum: AM-API-29 scoped to the hub's co-founder invitation only (non-intake redeems byte for byte); AM-API-33 answers 410 INVITATION_ENDED past the deadline (same as after the expiry job) rather than a not-open view; AM-API-32 gains the singular sentence.
- Group A correction accepted and recorded in AM-API-35: a held operation has no `company_id` until it completes, so the link row is found by `create_operation_id`; `externalRef` is kept when only the company is soft-deleted.
- Group C stopped on an existing non-pin assertion (slide13b_a0_team_redeem_dom.test.tsx:189, "owner") and asked; lead chose the label map with that one assertion moved, recorded in AM-API-36 with the platform-wide effect stated.

## 3. Tests (`tests/SUMMARY.txt`, 59 files, one process each through slot.sh)

- 41 `server/__tests__/api_w1_*` files, 13 `client/**/api_w1_*` files, the pin-moved `slide13b_a0_team_redeem_dom`, and the four pinned files of the Wave 1 integration (`ux_w5_a_nav_routes`, `ux_w5_a_admin_nav_dom`, `w224_company_export_refusal_http`, `mspv_release_pin`).
- First run: 57 files green; 2 red, both explained and fixed above (`api_w1_b_fold_reasons` 11/12, `mspv_release_pin` 3/4); both 12/12 and 4/4 after the fix. `api_w1_c_harness.tsx` is a helper, not a test file (no Tests line).
- Wave 1 test count after the fold: 683 tests in the 53 `api_w1_*` test files (sum of the SUMMARY lines, all passing after the two fixes); 795 across all 58 files run.

## 4. Gates (`gates/SUMMARY.txt`, head b454b5e4, base worktree 2763bf6a)

Rule: same failures as base, none new.
- tsc: 705 = 705. Three "added in changed files" are the three `client/src/pages/founder/Company.tsx` TS2322 errors of the base, moved from line 4 to line 5 by the notice insertion, matched by three removed of the same code; one noise pair in an unchanged test file.
- guard floor: WAVE FLOOR OK; the one "GONE" grep hit is the insertion-register heading (3 container records lengthened by insertion, as pre-fold).
- restyle wave: 3 paired disappearances, 0 bare, 0 per-file decreases, 665 additions, the same 4 dead controls as base; VERDICT FAIL from the base dead controls only, as every run since Wave 6.
- sacred 48/48 exit 0; schema-path parity lists 0305 and 0307 as covered by `server/lib/partnerIntake/schema.ts`; "baselined without one" stays 117.
- reachability, migration chain, internal-language, date-only, destructive-store, raise-literal: counts and line numbers move; findings identical (Dashboard.tsx line 464 to 474, two `<Check>` lines move by three). Migration chain RESULT FAIL on the pinned 0040 and 0000 as at base; files 276 to 279.
- tenant-scope fence: NEW VIOLATIONS 311 at base and at the fold; none in `server/lib/partnerIntake/**`; baselined readers 410 to 409 (the stale entry Group C removed in Wave 1); SELECTs with a tenant predicate 60 to 70 (the fold's own reads).
- guard test, restyle test, docs verify, coverage: the same failing tests as base (W118-F2-01, W119-T-F3) and identical exit codes.

## 5. Dev boot smoke (`boot/smoke_dev_boot.log`, head cc213c3c)

Fresh database, migrate exit 0, healthz ok (buildSha cc213c3c). Partner API: 401 one body for status, openapi and an unsigned write; 404 one body for the trailing-slash and dot-segment variants; Origin on a write 401 (no key) ahead of the Origin check. Admin and founder routes refuse unsigned. Decline token unknown 404. Pricing 200. Both browser routes serve the shell. 11 `partner_api.*` config keys seeded; 15 partner tables present (0305 and 0307); 316 `guidance_record` rows with `partner_` keys (the script's own count query names a wrong table and is corrected for the next run). Non-info boot lines: the same three as the pre-fold smoke (two `__dirname` heal lines and the version line, all artefacts of the tsx dev runner, not of the built server; `mspv/tools/smoke_boot.sh` on the built bundle is the release gate).

## 6. Carried to the assumptions list

AM-API-39 (admin audit keeps externalRef), AM-API-40 (mount order and wrong-case facts), AM-API-41 (cofounder.expire action, needsReview marker semantics), and the two behaviour observations in INTEGRATION_NOTES section 7 (promotion already live stays live on a 503 after moderation's first read; a settled payment stays recorded when fee activation is refused).

## 7. Re-check review D (Grok 4.7, `mspv/reviews/api/w1_postbuild/REVIEW_D_recheck.md`)

Verdict GO; 0 must-fix, 1 should-fix, all 31 original findings and copy rows marked FIXED. D-SF-01 (the chapter placement helper swallowed a visibility throw from the listing write after its own check had passed) is fixed at the lead: `server/adminCollectiveRoutes.ts` returns the typed refusal code from the catch; `api_w1_b_fold_visibility_application.test.ts` gains the third-read failure case (11/11). Recorded as AM-API-52.
