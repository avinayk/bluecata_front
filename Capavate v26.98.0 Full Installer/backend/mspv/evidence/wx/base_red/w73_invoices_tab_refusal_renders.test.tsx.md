# Base result: client/src/pages/partner/__tests__/w73_invoices_tab_refusal_renders.test.tsx

Run alone on the present tree (commit 84acf76d; `git diff --stat 5a2f0367 HEAD -- client server scripts shared package.json vitest.config.ts` prints nothing, so the product files are those of the base 5a2f0367). Run on 29 November 2026 by the author of wave 5 under ruling L-46.

Command: `ENABLE_DEMO_SEED=1 NODE_ENV=test bash mspv/tools/slot.sh npx vitest run client/src/pages/partner/__tests__/w73_invoices_tab_refusal_renders.test.tsx --reporter=json`

Result: 3 cases, 3 failed, 0 passed. The red list of release 26.97.0 gives the same figures for this file (mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt).

| # | group | case | result | first failure line | where in the test file |
|---|---|---|---|---|---|
| 1 | WAVE 73 · ITEM 3 — the Invoices tab tells the truth about a refused ledger | POLE A — the 409 renders the server's sentence and the false empty state is absent | fail | TypeError: Cannot read properties of undefined (reading 'map') |  |
| 2 | WAVE 73 · ITEM 3 — the Invoices tab tells the truth about a refused ledger | POLE B — a genuinely empty ledger still renders the empty state, word for word | fail | Error: Unable to find an element with the text: No invoice line items yet. | w73_invoices_tab_refusal_renders.test.tsx:139 |
| 3 | WAVE 73 · ITEM 3 — the Invoices tab tells the truth about a refused ledger | POLE C — rows render and neither message appears | fail | Error: Unable to find an element by: [data-testid="partner-invoices-row-ent_1"] | w73_invoices_tab_refusal_renders.test.tsx:154 |
