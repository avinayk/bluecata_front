# Why `mspv_w2_12_parity.test.ts` is red on the base: the one stored answer that differs

Written on 30 November 2026 (UTC) by the author of wave 3, on the lead's ruling L-48. Tree: commit 84acf76d, product files of 5a2f0367 (26.97.0). Nothing was changed; the recorded file `server/__tests__/__fixtures__/mspv_w2_12_byte_identity.json` has the same SHA-256 before and after (eb34feac78469f93ae548c6d13f595b063b968d479064ba457d7e4e2cc91cb31).

## The run

Command, once, alone, through the slot, without `W2_12_RECORD`: `env -u W2_12_RECORD ENABLE_DEMO_SEED=1 NODE_ENV=test NO_COLOR=1 bash mspv/tools/slot.sh npx vitest run server/__tests__/mspv_w2_12_parity.test.ts`. Result: 99 cases, 98 passed, 1 failed, the same as `base_mspv_w2_12_parity.log`.

The failing case: "W2-12 byte identity under unmanaged and sponsor-only conditions > matches the fixture recorded from the Phase 0 route files". First failure line: `AssertionError: unmanaged managing GET /api/partner/me/spv/:spvId/operations: expected { status: 200, …(1) } to deeply equal { status: 200, …(1) }`.

## The difference (run)

The printed difference of that one answer has three added lines and no removed line. All three are in `operations.value.taskTime.notInstrumentedJobs`:

- `collective_membership_lapse`
- `collective_presentation_payment_expiry`
- `partner_annual_vehicle_fee`

The stored answer names five jobs there: `filing_calendar_daily`, `managed_fee_anniversary`, `review_queue`, `term_notices_daily`, `vehicle_event_cycle` (the recorded file, key `unmanaged managing GET /api/partner/me/spv/:spvId/operations`). Status, state, figures and source references are equal.

## The cause (code)

- The answer lists the jobs registered in the running process by name: `server/lib/operations/console.ts:395` passes `listMspvSchedulers()` to `taskTimeView`, which sorts the names of the jobs that report no per-vehicle timing into `notInstrumentedJobs` (`server/lib/operations/taskTime.ts:71-72`). The route is `server/lib/operations/routes.ts:112`.
- The record was last made on 7 November 2026 (commit d4daf1ec, "W2-12 fixture re-recorded (540 to 552 ...)"). At the release of that wave the file passed 99 of 99 (`mspv/evidence/wave4/release_affected/results.json`).
- Three jobs were registered after that date: `partner_annual_vehicle_fee` (`server/lib/partnerAnnualVehicleFee/job.ts:348`, commit a0aa24ac, 8 November 2026), `collective_presentation_payment_expiry` (`server/lib/mspvSchedulers.ts:223`, commit 23b628bf, 19 November 2026) and `collective_membership_lapse` (`server/lib/mspvSchedulers.ts:225`, commit ac14024d, 19 November 2026).

## Reading

It is an intended change of earlier releases (each added a scheduled job on purpose, and the Operations answer names the registered jobs), and the record of this test was not renewed when the jobs were added. It is not a change in what a guard lets through or in any figure. I found no note that declares it: the red lists of the later releases carry the file as "red at the base" without the cause (`mspv/evidence/ws/release/notes/REGRESSION_RED_LIST.md:34`, `mspv/evidence/wv/release/notes/REGRESSION_RED_LIST.md:37`, `mspv/evidence/ww/release/notes/REGRESSION_RED_LIST.md:125`).

## Limits

- The test stops at the first answer that differs, so this run shows one key of 552. The same list is part of every `operations` answer with status 200, so the other such keys are expected to differ in the same way (inferred). Whether any other stored answer differs for another reason is not known and cannot be known without renewing the record or changing the test, which ruling L-48 does not allow.
- No wave 3 change touches the Operations answer or the job registry (`WX_PREFLIGHT_WAVE_3.md`, section 3).
