# Wave L integration test evidence (branch pricing-l-int)

`SUMMARY.txt` is regenerated from the logs in this folder (one log per test file; the DONE line names the head commit
and the time). Each file was run alone through `mspv/tools/slot.sh` with
`--pool=threads --poolOptions.threads.singleThread=true`. The set is the affected set: the Wave L tests (`pl_*`), the
Collective registration tests (`collreg_*`), the PP2669 pricing tests (`pp2669_*`, server and the one client pin
`pp2669_b6_partner_pl_total_label_dom`), the payment-origin, plan-store, USD-field, exposure and fee-status tests, and the
admin fee surface pins Group C's reinstated controls touch (`wave131_one_pricing_console`, `wave188_admin_fees_readable_dom`,
`w203_repricing_confirmation_audit`, `pp2666_w1_admin_fees_navigation_dom`).

Result, counted from SUMMARY.txt (regenerated after the post-build fold, 2026-11-17T23:14:47Z): 71 files, 907 passed, 7 failed in 4 files. The three files added by the fold are the fold's own tests (`pl_a_ledger` repair case, `pl_b_subscription_settlement` mismatch cases, `pl_c_admin_surfaces` DOM pins); an earlier line here read "68 files, 888 tests, 881 passed" from the pre-fold run. The four files with failures:

| File | Result | Reading |
| --- | --- | --- |
| `pp2669_b4b_record_refund.test.ts` | 1 failed, 15 passed | Pre-existing on the untouched base d4115984 (Group B report, "How failures were checked"; review C re-ran it on the base worktree: same case). The referral fee is held with `gateway_test_mode` at creation because the test environment is not in live gateway mode, so the refund hold reason is never written. No Wave L file touches `companyReferralEarnings.ts`. |
| `pp2669_b8_referral_enrol_validation_closure.test.ts` | 3 failed, 16 passed | Pre-existing on base, same three cases, same `gateway_test_mode` root cause. |
| `pp2669_b9_no_div12_guard.test.ts` | 1 failed, 4 passed | Pre-existing on base: the three offenders (`filings/calendar.ts`, `sponsorship/termClock.ts`, `vehicleTerms/dates.ts`) predate Wave L; no Wave L file is flagged. |
| `wave131_one_pricing_console.test.ts` | 2 failed, 43 passed | Pre-existing on base (Group B report, same two cases: the partner billing surface interpolates a raw tier enum beside a price, and an unmapped provenance falls back to the key). Both are in `client/src/pages/partner/PartnerBilling.tsx`, which Wave L does not touch. |

Two files were red during integration and are green now, with the fix recorded:

| File | Was | Now | Fix |
| --- | --- | --- | --- |
| `pp2669_b11_pricing_readiness.test.ts` | 1 failed | 12 passed | Wave L fallout: the `data_ops_applied` readiness check lists `pricing-ledger-01_alignment` until it runs, and the test only anticipated extra ops with a `pp2669-` prefix. Commit e9078ac0 makes the test assert every registered extra op by id and that readiness turns true once each is applied. Behaviour unchanged. |
| `pp2666_w1_admin_fees_navigation_dom.test.tsx` | 2 failed | 50 passed | The reachability pin keeps a table of every endpoint a panel may read; the new `GET /api/admin/pricing-console/displayed-vs-charged` was unmatched. Commit 9915d739 adds the fixture row. No assertion was changed. |

Not in this set, recorded by the builders as failing on base with the same cases: `wave46_one_price_one_source` (P3, P12)
and `wave34_money_exponent_pricing_surfaces` (P1 to P4); see `mspv/reports/pricing_l/b_report.md`, "Pre-existing failures".

History: an earlier version of this README (commit a15e1740) said "64 files; 60 all green". Review C (`WL_POSTBUILD_REVIEW_C.md`,
C-3 and C-12) found that SUMMARY then held 63 result lines, that the `pp2669_b6` pin had not run (a literal glob matched no
file), and that `wave131` was logged but not listed. The pin has been run (3 passed), SUMMARY is regenerated from the logs,
and the counts above are read from it.
