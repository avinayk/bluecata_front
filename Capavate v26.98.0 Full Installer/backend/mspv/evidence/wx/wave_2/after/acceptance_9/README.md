# Wave 2: two older tests run after the wave, for acceptance 9

Release 26.98.0, wave 2 (vehicles). Made by the builder of wave 2 on 30 November 2026, after the review of the finished wave.

## What was asked

The wave file names existing tests that must keep the result they have before the wave (section 4.1), and acceptance 9 rests on them. A reviewer found that two of them had no result after the wave in this folder: `server/__tests__/mspv_w2_12_parity.test.ts` and `client/src/pages/partner/__tests__/r97_board_listing_controls.test.tsx`. Neither had been run by the builder for any of the six commits. Each was now run alone.

## The tree

The head was `58d04abe`, a commit of documents. The product and test files are those of `72661287`, the last commit of the wave that changes a product file or a test: `git diff --name-only 72661287 58d04abe -- client server shared scripts` names no file. In the working tree the built page under `server/public` differed from the commit, because the release engineer's build was in progress in the same tree; neither test file names that folder.

## How each file was run

`env -u W2_12_RECORD ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run <file> --reporter=json --outputFile=<a file under /tmp>`

The parity test was run without its recording switch, so it compared with the recorded file and wrote nothing. The recorded file `server/__tests__/__fixtures__/mspv_w2_12_byte_identity.json` has the same SHA-256 before and after the run (eb34feac78469f93ae548c6d13f595b063b968d479064ba457d7e4e2cc91cb31).

## The results

| Test file | Log | Cases | Passed | Failed | Before the wave; its record | Compared |
|---|---|---|---|---|---|---|
| `server/__tests__/mspv_w2_12_parity.test.ts` | `a9_mspv_w2_12_parity.log` | 99 | 98 | 1 | 99 cases, 1 failed; `mspv/evidence/wx/base_red/base_mspv_w2_12_parity.log` | the same, case by case, with the same first failure line. The one failed case is "matches the fixture recorded from the Phase 0 route files", on the answer of the operations address of an unmanaged vehicle, as on the base (`mspv/evidence/wx/base_red/base_mspv_w2_12_parity_difference.md`) |
| `client/src/pages/partner/__tests__/r97_board_listing_controls.test.tsx` | `a9_r97_board_listing_controls.log` | 18 | 18 | 0 | no result case by case on record before the wave; the file is not named as red | passes in every case |

## What this does not prove

- The board test has no result before the wave to compare with. What can be said is that it passes in full after, and that the wave changed neither the test nor the page it draws (`git diff 3cd4f76a 72661287` names neither `PartnerPipeline.tsx` nor the test file).
- The record before the wave of the parity test is the run on the base, 26.97.0, not a run made directly before the first edit of wave 2.
- Each file was run once, alone.
