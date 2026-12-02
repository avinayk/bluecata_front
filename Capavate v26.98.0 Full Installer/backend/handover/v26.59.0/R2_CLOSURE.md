# Referral R2 engineering closure

28 September 2026. Private payment-wave milestone, not an installable release. The full installer remains gated on R3 and integrated/package verification.

## Implemented and reused

The existing company checkout calls one referral-specific server orchestrator before the unchanged non-program gateway path. All three existing checkout screens use the shared quote contract. The protected gateway adapter, subscription writer, finalizer and founder Billing page remain call-only.

Quotes and charges share server-side integer minor-unit pricing, exact HALF_UP percentage rounding, saved terms, explicit currency, positive net-price and gateway-precision checks. The durable attempt fixes the original server creation time, gateway mode, return origin, merchant reference and idempotency key. Unknown-ID retry repeats the exact create payload; known-ID retry retrieves the existing intent. Neither returns a checkout secret until local pending-subscription and referral provenance writes succeed.

The existing successful payment ledger, not subscription status, proves consumption. Reconciliation is an explicit owner-return or Admin action. Real referral fees require live-mode provenance and matching payment/merchant facts plus provider verification or the approved manual provider evidence. Automatic provider amount verification remains unavailable without a recorded amount-unit receipt.

Referral fees reuse partner billing entries with a companion currency/approval ledger. Admin and partner billing add a separate program section. Legacy mark-paid cannot bypass program approval. Cross-kind exclusion blocks an existing acquisition rev-share for any partner on the same company. Refund receipts persist even when a proportional adjustment rounds to zero; pending refund evidence and conflicting-payment facts block payout. Recorded payments require exact net amount, currency and transfer reference and never initiate a bank transfer.

## Evidence and independent checks

- `results/r2-fable-postpatch.json`: 36/36, RC 0 after final financial hardening, including byte-identical lost-response retry payload.
- `results/r2-opus-final.json` and `results/r2-sol-confirm.json`: each 36/36, RC 0. Twenty-one payment/store, nine gateway-boundary HTTP and six real-schema earnings HTTP cases. Provider network functions are mocked only in checkout HTTP tests; earnings HTTP uses real signed sessions and existing financial schemas.
- `results/r2-ui-main1.json` and `results/r2-ui-gemini-confirm.json`: each 6/6, RC 0 for quote consumers. These are component tests, not a live provider SDK walkthrough.
- `results/r2-r1-preservation.json`: R1 remains 35/35, RC 0.
- `results/r2-legacy-preservation.json`: 73/75 with the exact two baseline LegalConsentCheckbox assertions retained. No additional selected preservation failures.
- `results/r2-build-sealed.log`: unchanged production build recipe, client plus server, RC 0. PostCSS/large-chunk warnings retained.
- Sacred check: 48/48, same ratified/exact-source exceptions as the base.
- Bounded type diagnostics: twelve existing `server/routes.ts` diagnostics, none in the new payment modules. No whole-tree clean-typecheck claim.

Opus authored the core and executed its test group; a separate GPT reviewer authored the gateway-boundary tests and independently executed the group; Gemini independently executed the UI group; Claude Fable independently reviewed the full payment chain and executed the post-hardening group. The source diagnosis and test authorship are disclosed in their individual receipts.

## Retained limitations and operational assumptions

No live payment, email, refund, payout or production database write occurred. Airwallex lookup amount units have documentation support but no demo/live receipt retained here, so launch verification uses explicit Admin evidence. Simulated/test payments cannot earn a real referral fee.

A second historical discounted success is detected and held, not described as impossible. Ordinary approval cannot clear that exception. Provider-side refunds and chargebacks are not automatically imported; refund adjustments require matching existing negative invoice evidence and manual verification. No general payment-system repair or historical refund reconstruction is included.

The existing source-mode I1 issues, R167 declaration hold and historical TypeScript/migration-mirror debt are not repaired by this wave. Installer assembly and live acceptance remain separate gates. Every R2 interface is database-backed; no production discount, fee amount, allowance, gateway receipt or referral enrollment is seeded.
