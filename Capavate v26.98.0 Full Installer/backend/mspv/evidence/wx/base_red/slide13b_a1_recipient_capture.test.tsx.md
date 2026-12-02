# Base result: client/src/pages/partner/__tests__/slide13b_a1_recipient_capture.test.tsx

Run alone on the present tree (commit 84acf76d; `git diff --stat 5a2f0367 HEAD -- client server scripts shared package.json vitest.config.ts` prints nothing, so the product files are those of the base 5a2f0367). Run on 29 November 2026 by the author of wave 5 under ruling L-46.

Command: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run client/src/pages/partner/__tests__/slide13b_a1_recipient_capture.test.tsx --reporter=json`

Result: 9 cases, 8 failed, 1 passed. The red list of release 26.97.0 gives the same figures for this file (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt).

| # | group | case | result | first failure line | where in the test file |
|---|---|---|---|---|---|
| 1 | slide13b A1 actual PartnerAddPortfolioCompany capture/mutation boundary | scopes the invitation access grant without denying existing legitimate multirole access | pass |  |  |
| 2 | slide13b A1 actual PartnerAddPortfolioCompany capture/mutation boundary | captures ALL visible DOM fields even while React state is blank; reviews then sends exact immutable snapshot | fail | TestingLibraryElementError: Unable to find an element by: [data-testid="apc-review-recipient"] | slide13b_a1_recipient_capture.test.tsx:63 |
| 3 | slide13b A1 actual PartnerAddPortfolioCompany capture/mutation boundary | reviews DOM email instead of the previous nonempty controlled-state email | fail | TestingLibraryElementError: Unable to find an element by: [data-testid="apc-review-recipient"] | slide13b_a1_recipient_capture.test.tsx:80 |
| 4 | slide13b A1 actual PartnerAddPortfolioCompany capture/mutation boundary | taxonomy error/disabled controls cannot drop a selected custom sector from the reviewed payload | fail | TestingLibraryElementError: Unable to find an element with the text: Sector: Custom Robotics. | slide13b_a1_recipient_capture.test.tsx:92 |
| 5 | slide13b A1 actual PartnerAddPortfolioCompany capture/mutation boundary | silent edit after review refuses submission until a fresh review; normal editing also invalidates | fail | TestingLibraryElementError: Unable to find an element by: [data-testid="apc-confirm-create"] | slide13b_a1_recipient_capture.test.tsx:50 |
| 6 | slide13b A1 actual PartnerAddPortfolioCompany capture/mutation boundary | server echo mismatch is a visible integrity warning, not invitation success | fail | TestingLibraryElementError: Unable to find an element by: [data-testid="apc-confirm-create"] | slide13b_a1_recipient_capture.test.tsx:50 |
| 7 | slide13b A1 actual PartnerAddPortfolioCompany capture/mutation boundary | truthfully presents {"mode":"smtp","result":"failed"} without claiming delivery | fail | TestingLibraryElementError: Unable to find an element by: [data-testid="apc-confirm-create"] | slide13b_a1_recipient_capture.test.tsx:50 |
| 8 | slide13b A1 actual PartnerAddPortfolioCompany capture/mutation boundary | truthfully presents {"mode":"dry_run","result":"simulated"} without claiming delivery | fail | TestingLibraryElementError: Unable to find an element by: [data-testid="apc-confirm-create"] | slide13b_a1_recipient_capture.test.tsx:50 |
| 9 | slide13b A1 actual PartnerAddPortfolioCompany capture/mutation boundary | truthfully presents {"mode":"console","result":"simulated"} without claiming delivery | fail | TestingLibraryElementError: Unable to find an element by: [data-testid="apc-confirm-create"] | slide13b_a1_recipient_capture.test.tsx:50 |
