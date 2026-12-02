# The 18 files that are red before and after

Each was red in the run before the first edit and is red in the same cases in the run after. None is edited by this part. The last column is the line of `mspv/packaging/docs/REGRESSION_CLASSIFICATION.md` that lists the file, with the class written there.

| Test file | Before: cases, passed, failed, skipped | After: cases, passed, failed, skipped | After against before | Line of the classification | Its class there |
|---|---|---|---|---|---|
| `notificationMatrix` | 5, 4, 1, 0 | 5, 4, 1, 0 | equal case by case | 278 | red at the base with the same cases |
| `partner_promotions_adversarial` | 8, 7, 1, 0 | 8, 7, 1, 0 | equal case by case | 280 | red at the base with the same cases |
| `pp2669_b8_referral_enrol_validation_closure` | 19, 16, 3, 0 | 19, 16, 3, 0 | equal case by case | 287 | red at the base with the same cases |
| `preflight_slide13b_log_claimurl_positive` | 7, 5, 2, 0 | 7, 5, 2, 0 | equal case by case; the first line of a failure differs | 292 | red at the base with the same cases; the first line differs only in made-up text (an identifier, a time or a build hash) |
| `slide13b_a1_strong_authority` | 22, 0, 0, 22 | 22, 0, 0, 22 | equal case by case | 308 | red at the base, the suite fails in its setup, same message |
| `slide13b_bc_durable_portfolio_projection` | 2, 0, 0, 2 | 2, 0, 0, 2 | equal case by case | 310 | red at the base, the suite fails in its setup, same message |
| `slide13c_b1_partner_behaviors` | 4, 2, 2, 0 | 4, 2, 2, 0 | equal case by case; the first line of a failure differs | 312 | red at the base with the same cases; the first line differs only in made-up text (an identifier, a time or a build hash) |
| `slide13c_b1_referral_restart` | 1, 0, 1, 0 | 1, 0, 1, 0 | equal case by case | 313 | red at the base with the same cases |
| `v25_50_partner_wave` | 29, 15, 14, 0 | 29, 15, 14, 0 | equal case by case | 369 | red at the base with the same cases |
| `w186_audit_write_end_to_end` | 11, 8, 3, 0 | 11, 8, 3, 0 | equal case by case; the first line of a failure differs | 398 | red at the base with the same cases; the first line differs only in made-up text (an identifier, a time or a build hash) |
| `w213_publish_disclosure_http` | 26, 14, 12, 0 | 26, 14, 12, 0 | equal case by case | 401 | red at the base with the same cases |
| `w283_dashboard_fabricated_zero_dom` | 6, 1, 5, 0 | 6, 1, 5, 0 | equal case by case | 233 | red at the base with the same cases |
| `wave28_item1_prefix_middleware_ordering` | 17, 12, 5, 0 | 17, 12, 5, 0 | equal case by case | 474 | red at the base with the same cases |
| `wave33_pipe06_provenance` | 52, 51, 1, 0 | 52, 51, 1, 0 | equal case by case | 480 | red at the base with the same cases |
| `wave33_pipe10_lock1` | 50, 49, 1, 0 | 50, 49, 1, 0 | equal case by case | 481 | red at the base with the same cases |
| `wave49_c1_outbox_token_persistence` | 38, 35, 3, 0 | 38, 35, 3, 0 | equal case by case | 497 | red at the base with the same cases |
| `waveB2_pipeline_dynamic` | 7, 6, 1, 0 | 7, 6, 1, 0 | equal case by case | 503 | red at the base with the same cases |
| `waveB_retirement_guard` | 19, 17, 2, 0 | 19, 17, 2, 0 | equal case by case | 507 | red at the base with the same cases |

16 of them have failed cases. 2 fail in their set-up in the ordered form of the run, so that none of their cases runs: `slide13b_a1_strong_authority` and `slide13b_bc_durable_portfolio_projection`. Their set-up stops at "expected undefined to be 'dry_run'": they need `SMTP_MODE=dry_run` in the environment, which the ordered form does not set. Their second runs, with that value, are under `second_form_smtp_dry_run/`.
