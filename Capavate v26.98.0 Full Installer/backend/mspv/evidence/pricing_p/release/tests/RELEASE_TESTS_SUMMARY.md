# Release test run at the release code commit: the affected set (116 suites)

Run on 19 November 2026 (UTC) from `/tmp/wp_fold_batch2.txt`, one suite at a time (`vitest run --pool=threads --poolOptions.threads.singleThread=true`), tree at `47c2e0d6` plus the final fold (`c6686f01`, which touched tests, tools and documents only; the new suite `server/__tests__/pp_lead_route_guards_doors.test.ts` ran alone: 12 passed). Logs: `/tmp/pn_tests/out3/` copied to `mspv/evidence/pricing_p/release/tests/batch_logs/` (the failing suites) and the result list `batch_results.txt`.

- Suites: 116; green 101; with a failure 15.
- Tests: 1549 passed, 34 failed.
- Every failing case is red at the base `d272721d` with the same name (`REGRESSION_CLASSIFICATION.md` section 4); no failure names a fee, listing, promotion, payment or guidance case of this release.

## Suites with a failure (all pre-existing at the base)

| Suite | Passed | Failed | Failing case(s) |
|---|---|---|---|
| `client/src/pages/admin/__tests__/v25_collective_admin_pages.test.ts` | 20 | 2 | has Coming soon text; has placeholder testid |
| `client/src/pages/admin/__tests__/w73_fetch_wrapper_refusal_renders.test.tsx` | 3 | 1 | REFUSAL POLE — the partner reads the server's sentence, not `HTTP 409: <code>` |
| `client/src/pages/founder/__tests__/v26_group_b_fixes.test.ts` | 18 | 1 | enriches company name in the investor invitations response |
| `server/__tests__/anti_silent_drop.test.ts` | 0 | 1 | no server route, client page, or nav entry has been silently dropped |
| `server/__tests__/collectiveStoresMigration.test.ts` | 8 | 1 | create → withdraw extends hash chain and persists to DB |
| `server/__tests__/harmonyE2E.test.ts` | 14 | 3 | public POST → submitted; rate limit kicks in on burst; status check returns submitted for the first application id; Maya can export her data — JSON envelope returned |
| `server/__tests__/mspv_w2_lead_integration.test.ts` | 7 | 1 | the 0290 wizard key index and the regenerated variables catalogue are wired (LD-W2-21, W2-02) |
| `server/__tests__/notificationMatrix.test.ts` | 4 | 1 | partner notification carries kind='cap_table.broadcast' and an actionable link |
| `server/__tests__/v23_9_fixes.test.ts` | 20 | 4 | A2: POST /api/rounds strips commas from numeric fields → 200; A2: POST /api/rounds rejects negative numeric → 400; A2: POST /api/rounds rejects non-numeric (NaN) → 400; B3: POST /api/rounds rejects closeDate before openDate → 400 |
| `server/__tests__/v25_45_4_regression.test.ts` | 20 | 2 | downloads a seeded file as a VALID application/pdf (begins with %PDF), not a text stub; ?inline=1 sets Content-Disposition: inline (view, not forced download) |
| `server/__tests__/w139_application_fee_seed_correction.test.ts` | 13 | 1 | TEST 4b — the migration is a NO-OP against copies of this workspace's data.db and test.db |
| `server/__tests__/wave131_one_pricing_console.test.ts` | 43 | 2 | no raw tier enum is interpolated beside a price on a partner surface; an unmapped provenance falls back to a humanised phrase, not the key |
| `server/__tests__/wave193_spv_totals_and_patch_refusal.test.ts` | 9 | 5 | A5-1 SITE 1 `investorRegister` — the ownership-percentage denominator refuses; A5-2 SITE 2 `committedRegister` — the committed-capital total refuses; A5-3 SITE 3 `lpRosterForViewer` — the roster an LP reads refuses; A5-4 SITE 4 `_assertDeploymentReadiness` — the MONEY GATE refuses; A5-5 SITE 5 `prev |
| `server/__tests__/wave34_money_exponent_sweep_sinks.test.ts` | 3 | 8 | M1 JPY: 250,000 minor units mirror as 250,000 display units, not 2,500; M2 USD: the SAME minor amount mirrors as 2,500 display units; M3 the resolver — the founder-facing read path — EMITS the two different figures; M4 KRW proves the exponent is table-driven, not a JPY special case; R1 a JPY subscri |
| `server/__tests__/wave7_r1_fee_page_disposition.test.ts` | 10 | 1 | the six redundant pages really are redundant — zero unreachable endpoints |

## Green suites

- `client/src/components/__tests__/w220_class_a_copy.test.tsx` (50)
- `client/src/components/investor/__tests__/pp_b_promote_dialog_dom.test.tsx` (3)
- `client/src/lib/__tests__/pp_lead_presentation_sentences_from_seed.test.ts` (2)
- `client/src/lib/__tests__/w87_no_silent_drop_rendered.test.tsx` (11)
- `client/src/pages/__tests__/w137_application_fee_minor_render.test.tsx` (6)
- `client/src/pages/admin/__tests__/api_w1_c_reasons_and_guidance_dom.test.tsx` (25)
- `client/src/pages/admin/__tests__/collreg_w3_admin_applications.test.tsx` (34)
- `client/src/pages/admin/__tests__/pl_a_collective_payment_pl.test.tsx` (3)
- `client/src/pages/admin/__tests__/pl_b_partner_pl_mark_paid_waive_dom.test.tsx` (7)
- `client/src/pages/admin/__tests__/pl_c_admin_surfaces.test.tsx` (9)
- `client/src/pages/admin/__tests__/pn_a_receivables_dom.test.tsx` (15)
- `client/src/pages/admin/__tests__/pn_b_statements_dom.test.tsx` (34)
- `client/src/pages/admin/__tests__/pn_c_plan_display_dom.test.tsx` (5)
- `client/src/pages/admin/__tests__/pp2666_w1_admin_fees_navigation_dom.test.tsx` (50)
- `client/src/pages/admin/__tests__/pp2666_w2_consortium_refusal_dom.test.tsx` (41)
- `client/src/pages/admin/__tests__/pp2669_b11_readiness_panel_dom.test.tsx` (2)
- `client/src/pages/admin/__tests__/pp_a_admin_presentation_dom.test.tsx` (30)
- `client/src/pages/admin/__tests__/pp_a_payments_received_after_labels.test.ts` (12)
- `client/src/pages/admin/__tests__/pp_b_approved_promotions_dom.test.tsx` (1)
- `client/src/pages/admin/__tests__/pp_c_application_fee_tab.test.tsx` (7)
- `client/src/pages/admin/__tests__/w6_gb_adm12_collective_admin_copy.test.tsx` (2)
- `client/src/pages/admin/__tests__/wave142_fee_resolver_state_render.test.tsx` (9)
- `client/src/pages/admin/__tests__/wave144_fee_absence_render.test.tsx` (10)
- `client/src/pages/collective/__tests__/pp_a_membership_presentation_dom.test.tsx` (5)
- `client/src/pages/founder/__tests__/pp_a_founder_apply_panel_dom.test.tsx` (28)
- `client/src/pages/founder/__tests__/pp_a_presentation_return_dom.test.tsx` (13)
- `client/src/pages/founder/__tests__/rl2781_currency_labels.test.tsx` (17)
- `client/src/pages/founder/__tests__/v25_collective_apply_badges.test.ts` (20)
- `client/src/pages/founder/__tests__/v26_group_a_fixes.test.ts` (14)
- `client/src/pages/founder/__tests__/w228_collective_false_claims.test.tsx` (11)
- `client/src/pages/founder/__tests__/w6_subscribe_company_notice.test.tsx` (4)
- `client/src/pages/founder/__tests__/wave142_fee_absence_render.test.tsx` (6)
- `client/src/pages/founder/__tests__/wave145_founder_billing_never_zero.test.tsx` (9)
- `client/src/pages/partner/__tests__/PartnerPipeline.underReviewBadge.test.tsx` (17)
- `client/src/pages/partner/__tests__/w213_publish_disclosure_dom.test.tsx` (11)
- `client/src/pages/partner/__tests__/wa4b_promote_modal_reachable.test.tsx` (4)
- `client/src/pages/partner/__tests__/we_group1_pipeline_and_contacts_dom.test.tsx` (7)
- `server/__tests__/api_w1_a_config.test.ts` (5)
- `server/__tests__/api_w1_b_fold_visibility_application.test.ts` (11)
- `server/__tests__/api_w1_b_fold_visibility_promotion.test.ts` (13)
- `server/__tests__/api_w3_b_network_refusals_application.test.ts` (9)
- `server/__tests__/api_w3_b_network_refusals_promotion.test.ts` (13)
- `server/__tests__/collreg_w1_approval_and_classifier.test.ts` (19)
- `server/__tests__/collreg_w1_availability_notify_gate_read.test.ts` (15)
- `server/__tests__/collreg_w1_dues_activation.test.ts` (20)
- `server/__tests__/collreg_w3_admin_list_facts.test.ts` (12)
- `server/__tests__/founderOffers.test.ts` (13)
- `server/__tests__/ip2772_migration_0247_parity.test.ts` (5)
- `server/__tests__/mspv_release_pin.test.ts` (4)
- `server/__tests__/pl_a_ledger.test.ts` (18)
- `server/__tests__/pl_b_admin_invoices_http.test.ts` (15)
- `server/__tests__/pl_b_spv_invoice_and_exemption.test.ts` (10)
- `server/__tests__/pl_b_subscription_settlement.test.ts` (18)
- `server/__tests__/pl_c_ledger_and_pricing.test.ts` (15)
- `server/__tests__/pl_lead_data_op_alignment.test.ts` (3)
- `server/__tests__/pl_lead_reconcile_tool.test.ts` (3)
- `server/__tests__/pn_a_data_op.test.ts` (6)
- `server/__tests__/pn_a_instalments.test.ts` (22)
- `server/__tests__/pn_a_receivables.test.ts` (9)
- `server/__tests__/pn_b_statement_routes.test.ts` (17)
- `server/__tests__/pn_b_weekly_statement.test.ts` (57)
- `server/__tests__/pn_c_checkout_eligibility.test.ts` (18)
- `server/__tests__/pn_c_coupon_scope.test.ts` (4)
- `server/__tests__/pn_c_plan_display.test.ts` (5)
- `server/__tests__/pn_lead_wiring.test.ts` (6)
- `server/__tests__/pp2669_b11_pricing_readiness.test.ts` (13)
- `server/__tests__/pp2669_b1a_schema_self_heal.test.ts` (5)
- `server/__tests__/pp2669_b1b_application_fee_flow.test.ts` (26)
- `server/__tests__/pp2669_b7_discount_code_checkout.test.ts` (19)
- `server/__tests__/pp_a_admin_review.test.ts` (15)
- `server/__tests__/pp_a_fold.test.ts` (25)
- `server/__tests__/pp_a_submit_order.test.ts` (6)
- `server/__tests__/pp_a_two_fees.test.ts` (50)
- `server/__tests__/pp_b_presentations_reader.test.ts` (1)
- `server/__tests__/pp_b_promotion_gate.test.ts` (13)
- `server/__tests__/pp_b_waitlist_admission.test.ts` (4)
- `server/__tests__/pp_c_config_two_rows.test.ts` (8)
- `server/__tests__/pp_c_ledger_kind.test.ts` (4)
- `server/__tests__/pp_c_postbuild_fold.test.ts` (5)
- `server/__tests__/pp_c_schema_self_heal.test.ts` (8)
- `server/__tests__/pp_lead_fee_history_cutover_join.test.ts` (2)
- `server/__tests__/pp_lead_integration_sourced_publication.test.ts` (3)
- `server/__tests__/pp_lead_public_fee_routes_purpose.test.ts` (4)
- `server/__tests__/promotionModeration.test.ts` (7)
- `server/__tests__/rl2781_release_pin.test.ts` (6)
- `server/__tests__/ux_w5_b_annual_vehicle_fee.test.ts` (24)
- `server/__tests__/v23_8_fixes.test.ts` (18)
- `server/__tests__/v25_47_blocker4_application_fee.test.ts` (4)
- `server/__tests__/v25_47_high2_reapprove_idempotency.test.ts` (4)
- `server/__tests__/v25_C006_C014_mine_endpoints.test.ts` (5)
- `server/__tests__/v25_C009_admin_collective_bridge.test.ts` (6)
- `server/__tests__/w184_itemB_fee_sourcing.test.ts` (24)
- `server/__tests__/wave142_fee_absence_resolver.test.ts` (11)
- `server/__tests__/wave142_fee_absence_routes.test.ts` (9)
- `server/__tests__/wave144_absence_and_directory_scope.test.ts` (16)
- `server/__tests__/wave145_founder_fee_falsy_body.test.ts` (12)
- `server/__tests__/wave153_application_fee_single_source.test.ts` (18)
- `server/__tests__/wave16_fee_aggregate_wiring.test.ts` (12)
- `server/__tests__/wave202_itemB_price_clarity.test.ts` (19)
- `server/__tests__/wcoll_w1_collective_access_decision.test.ts` (47)
- `server/__tests__/wpartner_f9b_promotion_directory.test.ts` (5)
