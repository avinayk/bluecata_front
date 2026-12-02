# Every test file that is red in the whole-suite run for 26.97.0, with the red count on the base cce7e3ce and the class.
| file | red in this run | red on the base cce7e3ce | record on the base | class |
|---|---|---|---|---|
| client/src/lib/__tests__/w80_no_internal_process_copy.test.ts | 1 of 3 fail | 1 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; ruling B5-1 |
| client/src/lib/__tests__/w84_internal_language_fence.test.ts | 3 of 40 fail | 3 of 40 fail | SWEEP_BASE_VS_HEAD_FILES.txt | declared update, ruling RE-1: the lint behind the case reads 105 lines against 60 at the base; same 3 cases |
| client/src/pages/partner/__tests__/w135_partner_copy_and_seats.test.ts | 3 of 26 fail | 3 of 26 fail | SWEEP_BASE_VS_HEAD_FILES.txt | declared update, rulings B5-1, B5-2 and B6-6: same 3 cases, the scan count rises from 71 to 86; none of it is drawn |
| client/src/pages/partner/__tests__/w282_stage_read_honesty.test.tsx | 4 of 7 fail | 4 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; no ruling number, settled by the release engineer against the base |
| client/src/styles/__tests__/w343_border_contrast_waiver9.test.ts | 1 of 9 fail | 1 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | declared update, ruling RE-2: same case, product uses 111 against 108 at the base |
| server/__tests__/api_w1_a_operations.test.ts | 2 of 14 fail | 2 of 14 fail in the base solo repeat; 0 of 14 in the base batch run | SWEEP_BASE_VS_HEAD_FILES.txt | red on the base too, in cold-start timing: 2 cases fail at the 5 s default and pass 14 of 14 with a 60 s timeout; the base solo repeat also failed 2; no product line is involved |
| server/__tests__/loggerMigration.test.ts | 2 of 5 fail | 2 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; ruling RE-3: the raw console count reads 44, the same as the base |
| server/__tests__/mfcrm_gates.test.ts | 11 of 17 fail | 11 of 17 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; ruling B6-1 |
| server/__tests__/mfcrm_isolation.test.ts | 3 of 11 fail | 3 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; ruling B6-3 |
| server/__tests__/mfcrm_persona.test.ts | 4 of 8 fail | 4 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; ruling B5-1 |
| server/__tests__/mspv_w1_g5_guidance_seed_tool.test.ts | 1 of 9 fail | 1 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; no ruling number, named by the lead |
| server/__tests__/notification_persona_2026_09_19_source_fence.test.ts | 1 of 20 fail | 1 of 20 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; no ruling number, settled by the release engineer against the base |
| server/__tests__/referral_r3_http.test.ts | 1 of 8 fail | 1 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; ruling B6-3 |
| server/__tests__/w285_collective_push_disclosure_http.test.ts | the suite fails in its setup, 11 cases do not run | the suite fails in its setup, 11 cases do not run | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the suite fails in its setup, same message; ruling B6-3 |
| server/__tests__/w306_wave1_spv_currency_vocabulary_http.test.ts | 1 of 24 fail | 1 of 24 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; no ruling number, settled by the release engineer against the base |
| server/__tests__/wave17_orp031_handover_listing_and_admin_capability.test.ts | 8 of 19 fail | 8 of 19 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; ruling B6-1 |
| server/__tests__/wave36_row9_dead_promise_and_orphan.test.ts | 4 of 15 fail | 4 of 15 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; no ruling number, named by the lead |
| server/__tests__/wave7b_partner_surface_wiring.test.ts | 3 of 28 fail, 5 skipped | 3 of 28 fail, 5 skipped | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; ruling B6-3 |
| server/__tests__/slide13c_c1c_source_parity.test.ts | none, passes 70 of 70 | 22 of 70 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red on the base only: the release engineer's cleaner removed the temporary folders the test leaves behind while it was still using them; in the sweep run for this release no cleaner ran and it passed 70 of 70 (that raw result is the one in the totals; no separate rerun is used); not caused by this release |
| client/src/__tests__/wave165_target_cap_wording_fence.test.ts | 1 of 25 fail | 1 of 25 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/components/__tests__/rl2781_release_switches.test.tsx | 5 of 5 fail | 5 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/components/__tests__/v23410_phase5_plan_picker.test.ts | 5 of 6 fail | 5 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/components/__tests__/w210_legal_surfaces.test.tsx | 1 of 32 fail | 1 of 32 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/components/__tests__/w345_consent_address_render.test.tsx | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| client/src/components/admin/__tests__/wave177_itemB_preview_empty_reason_dom.test.tsx | 2 of 8 fail | 2 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/components/founder/__tests__/slide13c_s4d_journey_captable_mounted.test.tsx | 3 of 6 fail | 3 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/components/partner/__tests__/w274b_fee_row_dom.test.tsx | 1 of 9 fail | 1 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/components/partner/__tests__/w82_spv_tab_visibility.test.tsx | 3 of 5 fail | 3 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/components/partner/__tests__/wd_6d_spv_scoping.test.tsx | 9 of 9 fail | 9 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/lib/__tests__/partners-gating.test.ts | 5 of 6 fail | 5 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/lib/__tests__/partners.test.ts | 2 of 4 fail | 2 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/lib/__tests__/slide13c_s4d_ten_reader_matrix.test.ts | 1 of 11 fail | 1 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/lib/__tests__/w87_date_only_render.test.ts | 2 of 26 fail | 2 of 26 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/lib/__tests__/wave55_r6_honest_refusal_sites.test.ts | 2 of 24 fail | 2 of 24 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/lib/activity/__tests__/w108_activity_action_description.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| client/src/lib/partner/partnerAgreement.test.ts | 1 of 4 fail | 1 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/__tests__/w59_shadie_walkthrough_ui.test.ts | 1 of 25 fail | 1 of 25 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/admin/__tests__/mspv_w0_10_disclosures_page.test.tsx | 1 of 4 fail | 1 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/admin/__tests__/pp2666_w1_admin_fees_navigation_dom.test.tsx | 1 of 50 fail | 1 of 50 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/admin/__tests__/v25_collective_admin_pages.test.ts | 2 of 22 fail | 2 of 22 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/admin/__tests__/w117_no_deployment_names_and_dead_promises.test.ts | 13 of 34 fail | 13 of 34 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/admin/__tests__/w124_past_due_outstanding_hint.test.ts | 1 of 9 fail | 1 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/admin/__tests__/w137_collective_subscriptions_minor_render.test.tsx | 2 of 6 fail | 2 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/admin/__tests__/w60_billing_metrics_empty_vs_failed.test.tsx | 1 of 6 fail | 1 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/admin/__tests__/w61a_admin_label_honesty.test.tsx | 1 of 8 fail | 1 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/admin/__tests__/w73_fetch_wrapper_refusal_renders.test.tsx | 1 of 4 fail | 1 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/admin/__tests__/w83_admin_fees_not_a_database_console.test.ts | 1 of 8 fail | 1 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/admin/__tests__/wave143_platform_surfaces_tab.test.tsx | 1 of 3 fail | 1 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/admin/__tests__/wave34_admin_dashboard_money_exponent.test.tsx | 1 of 9 fail | 1 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/auth/__tests__/w279_partner_invite_password_guidance_dom.test.tsx | 2 of 17 fail | 2 of 17 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/collective/__tests__/ld2776_w2_client.test.tsx | 1 of 14 fail | 1 of 14 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/slide13c_c1b_report_recipient_ownership.test.tsx | 3 of 15 fail | 3 of 15 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/v2349_phase3_crm_required.test.ts | 2 of 4 fail | 2 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/v2413_groupB_fixes.test.ts | 1 of 27 fail | 1 of 27 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/v25_53_round_mgmt_client.test.ts | 3 of 20 fail | 3 of 20 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/v26_group_b_fixes.test.ts | 1 of 19 fail | 1 of 19 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/w107_pool_refusal_and_review_totals.test.tsx | 10 of 10 fail | 10 of 10 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/w243_invite_modal_scroll.test.tsx | 2 of 4 fail | 2 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/w69_v1b_create_refusal_renders.test.tsx | 3 of 3 fail | 3 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/w72_ownership_null_render.test.tsx | 4 of 9 fail | 4 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/w73_create_refusal_persists.test.tsx | 3 of 3 fail | 3 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/w80_investor_grade_copy_and_honest_controls.test.tsx | 6 of 95 fail | 6 of 95 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/w83_copy_and_controls.test.ts | 1 of 68 fail | 1 of 68 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/w92_participation_cap_reaches_payload.test.tsx | 4 of 4 fail | 4 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/founder/__tests__/wave193_rendered_pages_currency.test.tsx | 1 of 16 fail | 1 of 16 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/home/__tests__/w235_frozen_footer_terms_href_dom.test.tsx | 1 of 13 fail | 1 of 13 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/investor/__tests__/Settings.timezone.test.ts | 2 of 3 fail | 2 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/investor/__tests__/dataroomCategory.regression.test.ts | 1 of 8 fail | 1 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/investor/__tests__/s2b1_dataroom_read_states.test.tsx | 7 of 14 fail | 7 of 14 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/investor/__tests__/w221_benchmarking_sharing_dom.test.tsx | 1 of 13 fail | 1 of 13 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/investor/__tests__/w227_profile_verified_copy.test.tsx | 2 of 6 fail | 2 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/slide13b_a1_recipient_capture.test.tsx | 8 of 9 fail | 8 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/w115_partner_surfaces.test.ts | 1 of 26 fail | 1 of 26 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/w178_itemA_dashboard_currency_scope.test.tsx | 8 of 8 fail | 8 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/w208_fee_schedule_refusal_dom.test.tsx | 5 of 5 fail | 5 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/w214_third_party_authority_dom.test.tsx | 2 of 8 fail | 2 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/w219_retention_link_reaches_a_real_page.test.tsx | 1 of 6 fail | 1 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/w266_public_review_copy.test.tsx | 1 of 32 fail | 1 of 32 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/w283_dashboard_fabricated_zero_dom.test.tsx | 5 of 6 fail | 5 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/w69_v3_rate_unresolved_renders.test.tsx | 3 of 4 fail | 3 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/w69_v4_plan_error_visible.test.tsx | 4 of 4 fail | 4 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/w73_invoices_tab_refusal_renders.test.tsx | 3 of 3 fail | 3 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/w82_spv_launch_and_review.test.ts | 1 of 23 fail | 1 of 23 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/wa3b_retention_link_stays_in_section.test.tsx | 1 of 7 fail | 1 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/wa5a_offlist_value_reaches_the_database_unchanged.test.tsx | 3 of 4 fail | 3 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/wave173_honest_checklist_dom.test.tsx | 2 of 6 fail | 2 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/wave196_rendered_failure_surfaces.test.tsx | 2 of 21 fail | 2 of 21 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/wf_1e_move_set_equality.test.tsx | 6 of 6 fail | 6 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/pages/partner/__tests__/wf_dashboard_dom.test.tsx | 10 of 15 fail | 10 of 15 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/styles/__tests__/w101_status_colour_semantics.test.ts | 4 of 38 fail | 4 of 38 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/styles/__tests__/w1d_ledger_partner_scope.test.ts | 2 of 17 fail | 2 of 17 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/styles/__tests__/w2d3d_ledger_scope.test.ts | 2 of 27 fail | 2 of 27 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/styles/__tests__/w4d5d_ledger_admin_investor_scope.test.ts | 3 of 46 fail | 3 of 46 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/styles/__tests__/w96_navy_and_rail.test.ts | 2 of 23 fail | 2 of 23 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/styles/__tests__/w99_small_caps_and_status_semantics.test.ts | 1 of 39 fail | 1 of 39 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| client/src/styles/__tests__/we_group1_colour_contrast.test.tsx | 1 of 14 fail | 1 of 14 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| packages/cap-table-engine/test/currency/w193-conversion-denominator.test.ts | 1 of 21 fail | 1 of 21 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| scripts/restyle-drop-detector/__tests__/w119_gate_catches_fresh_drops.test.ts | 1 of 14 fail | red at v26.96.0, same case, record mspv/evidence/wv/release/notes/REGRESSION_RED_LIST.md | mspv/evidence/wv/release/notes/REGRESSION_RED_LIST.md | red at the base with the same case; not run on the base in this release because the files it reads are unchanged |
| scripts/silent-drop-guard/__tests__/w118_round_detail_panel_shape.test.ts | 1 of 4 fail | red at v26.96.0, same case, record mspv/evidence/wv/release/notes/REGRESSION_RED_LIST.md | mspv/evidence/wv/release/notes/REGRESSION_RED_LIST.md | red at the base with the same case; not run on the base in this release because the files it reads are unchanged |
| server/__tests__/anti_silent_drop.test.ts | 1 of 1 fail | 1 of 1 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/api_w1_c_partner_guide.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/api_w2_c_partner_guide.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/api_w3_c_partner_guide.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/authShellHeroPanel.test.ts | 4 of 7 fail | 4 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/authShellNetworkHero.test.ts | 10 of 15 fail | 10 of 15 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/chapterAnnouncements.test.ts | 8 of 9 fail | 8 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/chapterResources.test.ts | 9 of 9 fail | 9 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/collectiveStoresMigration.test.ts | 1 of 9 fail | 1 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/collreg_release_fold.test.ts | 3 of 9 fail | 3 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/consortiumApplyAnonymous.test.ts | 1 of 4 fail | 1 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/cross_tenant_probe.test.ts | the suite fails in its setup, 6 cases do not run | the suite fails in its setup, 6 cases do not run | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the suite fails in its setup, same message |
| server/__tests__/dscVoteResults.test.ts | 11 of 16 fail | 11 of 16 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/friendlyToastMessages.test.ts | 1 of 1 fail | 1 of 1 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/frontendBackendContract.test.ts | 2 of 25 fail | 2 of 25 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/gdprDeleteExport.test.ts | 3 of 11 fail | 3 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/harmonyE2E.test.ts | 8 of 17 fail | 8 of 17 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/harmonyEmptyState.test.ts | 4 of 5 fail | 4 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/ip2771_a2_identity_gate.test.ts | 1 of 10 fail | 1 of 10 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/leaderboard.test.ts | 7 of 12 fail | 7 of 12 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/mfcrm_moneypath.test.ts | 3 of 5 fail | 3 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/mspv_w2_04_writer_identity.test.ts | 2 of 3 fail | 2 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/mspv_w2_12_parity.test.ts | 1 of 99 fail | 1 of 99 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/mspv_w2_lead_integration.test.ts | 1 of 8 fail | 1 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/notificationMatrix.test.ts | 1 of 5 fail | 1 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/partnerWorkspaceMigration.test.ts | 2 of 33 fail | 2 of 33 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs only in made-up text (an identifier, a time or a build hash) |
| server/__tests__/partner_promotions_adversarial.test.ts | 1 of 8 fail | 1 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/patch2_avi_fixes.test.ts | 1 of 22 fail | 1 of 22 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/patch5_collective_hardening.test.ts | 5 of 15 fail | 5 of 15 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/platformPagesRegression.test.ts | 1 of 51 fail | 1 of 51 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/pp2667_referral_window.test.ts | 2 of 49 fail | 2 of 49 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/pp2669_b3a_catalyst_to_nexus.test.ts | 1 of 5 fail | 1 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/pp2669_b4b_record_refund.test.ts | 1 of 16 fail | 1 of 16 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs only in made-up text (an identifier, a time or a build hash) |
| server/__tests__/pp2669_b8_referral_enrol_validation_closure.test.ts | 3 of 19 fail | 3 of 19 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/pp2669_b9_no_div12_guard.test.ts | 1 of 5 fail | 1 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/preflight_slide13b_a0_auth_independent_sol.test.ts | the suite fails in its setup, 7 cases do not run | the suite fails in its setup, 7 cases do not run | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the suite fails in its setup, same message |
| server/__tests__/preflight_slide13b_bc_late_identity_review.test.ts | 1 of 6 fail | 1 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/preflight_slide13b_bc_registration_gate_review.test.ts | 2 of 18 fail | 2 of 18 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/preflight_slide13b_log_claimurl_positive.test.ts | 2 of 7 fail | 2 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs only in made-up text (an identifier, a time or a build hash) |
| server/__tests__/referral_r2_earnings_http.test.ts | 1 of 7 fail | 1 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/rem_invoice_pdf_length_is_bytes.test.ts | 6 of 7 fail | 6 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/repair1_logout_revocation.test.ts | 1 of 13 fail | 1 of 13 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/reviewH_migration_0196_attack.test.ts | 1 of 9 fail | 1 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/roundPersistenceProof.test.ts | 3 of 4 fail | 3 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/s2_kyc_upload_transport.test.ts | 1 of 52 fail | 1 of 52 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/s2b2_post_attachment_audience.test.ts | 1 of 16 fail | 1 of 16 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/s3_profile_legacy_contracts.test.ts | 6 of 13 fail | 6 of 13 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/s4a_preview_http.test.ts | 8 of 14 fail | 8 of 14 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/screeningEvents.test.ts | 18 of 20 fail | 18 of 20 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/securityC_web_boundaries.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/security_bridge_verifier_s14.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/security_epoch_http_sol.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/signupCheckboxVisible.test.ts | 2 of 9 fail | 2 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/slide13b_a0_team_identity_http.test.ts | the suite fails in its setup, 51 cases do not run | the suite fails in its setup, 51 cases do not run | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the suite fails in its setup, same message |
| server/__tests__/slide13b_a1_strong_authority.test.ts | the suite fails in its setup, 22 cases do not run | the suite fails in its setup, 22 cases do not run | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the suite fails in its setup, same message |
| server/__tests__/slide13b_bc_company_onboarding.test.ts | the suite fails in its setup, 8 cases do not run | the suite fails in its setup, 8 cases do not run | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the suite fails in its setup, same message |
| server/__tests__/slide13b_bc_durable_portfolio_projection.test.ts | the suite fails in its setup, 2 cases do not run | the suite fails in its setup, 2 cases do not run | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the suite fails in its setup, same message |
| server/__tests__/slide13c_b1_founder_notice.test.ts | 2 of 2 fail | 2 of 2 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/slide13c_b1_partner_behaviors.test.ts | 2 of 4 fail | 2 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs only in made-up text (an identifier, a time or a build hash) |
| server/__tests__/slide13c_b1_referral_restart.test.ts | 1 of 1 fail | 1 of 1 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/slide13c_c1c_securities_provenance_http.test.ts | 2 of 45 fail | 2 of 45 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/slide13c_s4e_decision_concurrency.test.ts | 28 of 28 fail | 28 of 28 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/slide13c_s4e_money_writes.test.ts | 7 of 27 fail | 7 of 27 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/slide13c_s4e_nonmoney_cas.test.ts | 31 of 36 fail | 31 of 36 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/slide13c_s5_partner_recipient_race.test.ts | 1 of 8 fail | 1 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/slide13c_s5_partner_recipients.test.ts | 2 of 46 fail | 2 of 46 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/slide13c_s6_lifecycle_end_to_end.test.ts | 2 of 7 fail | 2 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/slide13c_s6_lifecycle_reconcile_db.test.ts | 1 of 26 fail | 1 of 26 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/smoke_ics.test.ts | 1 of 1 fail | 1 of 1 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint12.test.ts | 1 of 50 fail | 1 of 50 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint14_stores.test.ts | 3 of 39 fail | 3 of 39 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint15EdgeCases.test.ts | 1 of 31 fail | 1 of 31 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint18_phase3.test.ts | 2 of 33 fail | 2 of 33 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint19_routes.test.ts | 1 of 30 fail | 1 of 30 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint20_investor.test.ts | 1 of 42 fail | 1 of 42 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint21_invitations.test.ts | 2 of 14 fail | 2 of 14 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint22_wave2.test.ts | 1 of 17 fail | 1 of 17 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint23_wave_b.test.ts | 4 of 14 fail | 4 of 14 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint26_termSheet.test.ts | 8 of 20 fail | 8 of 20 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint28_billing.test.ts | 6 of 68 fail | 6 of 68 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint28_email_campaigns.test.ts | 1 of 52 fail | 1 of 52 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint28_legal_consent.test.ts | 1 of 19 fail | 1 of 19 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint28_notification_campaigns.test.ts | 1 of 54 fail | 1 of 54 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint28_region_extensions.test.ts | 1 of 45 fail | 1 of 45 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/sprint29_kl_closures.test.ts | 5 of 42 fail | 5 of 42 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/spvEngine.test.ts | 4 of 34 fail | 4 of 34 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/trustSignalsHomepage.test.ts | 1 of 7 fail | 1 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/unauthRouteHardening.test.ts | 2 of 10 fail | 2 of 10 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v13_settings_tabs.test.ts | 1 of 3 fail | 1 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v14_collective_member.test.ts | 1 of 2 fail | 1 of 2 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v14_no_header_identity.test.ts | 1 of 1 fail | 1 of 1 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v14_tenant_scoping.test.ts | 3 of 4 fail | 3 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v15_invitation_redeem.test.ts | 1 of 5 fail | 1 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v15_soft_circle_persistence.test.ts | 2 of 6 fail | 2 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v2346_logout_harden.test.ts | 2 of 4 fail | 2 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v2347_partner_approval_email.test.ts | 1 of 1 fail | 1 of 1 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v2347_phase6_login_redirect.test.ts | 1 of 8 fail | 1 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v2348_phase3_softcircle_mirror.test.ts | 3 of 3 fail | 3 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v23_8_fixes.test.ts | 1 of 18 fail | 1 of 18 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v23_9_1_fixes.test.ts | 1 of 3 fail | 1 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v23_9_2_fixes.test.ts | 3 of 4 fail | 3 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v23_9_fixes.test.ts | 4 of 24 fail | 4 of 24 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v2413_groupC_fixes.test.ts | 2 of 7 fail | 2 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs by timing (a 503 reply against a timeout) |
| server/__tests__/v24_1_fixes.test.ts | 1 of 11 fail | 1 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v24_2_round_validation.test.ts | 5 of 6 fail | 5 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v24_4_fixes.test.ts | 2 of 22 fail | 2 of 22 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v24_group_c_mock_purge.test.ts | 1 of 6 fail | 1 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_45_4_regression.test.ts | 2 of 22 fail | 2 of 22 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_46_1_fee_tiers.test.ts | 2 of 34 fail | 2 of 34 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_47_apd025_email_rebrand.test.ts | 2 of 3 fail | 2 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_47_blocker3_active_rounds.test.ts | 3 of 3 fail | 3 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_48_2_suspended_login.test.ts | 1 of 6 fail | 1 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_48_storage_local_default_e2e.test.ts | 1 of 3 fail | 1 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_49_3_partner_persona.test.ts | 1 of 1 fail | 1 of 1 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_50_group_b_spv.test.ts | 7 of 11 fail | 7 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_50_partner_wave.test.ts | 14 of 29 fail | 14 of 29 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_51_shadie_rounds.test.ts | 6 of 9 fail | 6 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_52_p1_portfolio_route_shadow.test.ts | 1 of 3 fail | 1 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_52_partner_crm_chain_safety.test.ts | 1 of 1 fail | 1 of 1 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_52_partner_crm_dedup_guard.test.ts | 1 of 6 fail | 1 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_53_round_mgmt_fixes.test.ts | 17 of 32 fail, 15 skipped | 17 of 32 fail, 15 skipped | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v25_54_fixes.test.ts | 5 of 21 fail | 5 of 21 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/v2664_financial_integrity_http.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/v2664_founder_qa_scope_http.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/v2665_carry_canonical_http.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/v2665_founder_amount_review_http.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/v2665_founder_close_strict_http.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/v2665_founder_qa_durability_http.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/v26_group_b_server.test.ts | 1 of 13 fail | 1 of 13 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w100_conservation_truth_and_precision_ceiling.test.ts | 1 of 16 fail | 1 of 16 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w10_atomicity_repro.test.ts | 2 of 2 fail | 2 of 2 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w112_legacy_shape_and_disclosure.test.ts | 4 of 6 fail | 4 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w112_spv_committed_convergence.test.ts | 1 of 9 fail | 1 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w114_round_terms_round_trip.test.ts | 3 of 13 fail | 3 of 13 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w117_before_proof.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/w120_spv_committed_tile.test.ts | 1 of 14 fail | 1 of 14 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w121_sweeper_boundary_and_dead_code.test.ts | 1 of 13 fail | 1 of 13 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w134_collective_accreditation_fixture.test.ts | 3 of 6 fail | 3 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w139_application_fee_seed_correction.test.ts | 1 of 14 fail | 1 of 14 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w151_cap_override_record.test.ts | 6 of 6 fail | 6 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w176_target_raise_warning_route.test.ts | 5 of 5 fail | 5 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w178_itemA_dashboard_capital_wire.test.ts | 1 of 5 fail | 1 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w182_itemA_closed_vehicle_refuses_new_capital.test.ts | 8 of 9 fail | 8 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w182_itemBC_roster_funds_and_carry_configuration.test.ts | 6 of 8 fail | 6 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w186_audit_write_end_to_end.test.ts | 3 of 11 fail | 3 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs only in made-up text (an identifier, a time or a build hash) |
| server/__tests__/w192_itemB_fail_closed_attestation_routes.test.ts | 12 of 16 fail | 12 of 16 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w210_legal_corpus_consolidation.test.ts | 1 of 32 fail | 1 of 32 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w213_publish_disclosure_http.test.ts | 12 of 26 fail | 12 of 26 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w225_comp_provenance_http.test.ts | 5 of 7 fail | 5 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w237_create_spv_money_validation.test.ts | 9 of 38 fail | 9 of 38 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w240_recon_fabricated_durable_write_stopped.test.ts | 2 of 9 fail | 2 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w242_healthz_honest_ok_and_backlog.test.ts | 1 of 15 fail | 1 of 15 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs only in made-up text (an identifier, a time or a build hash) |
| server/__tests__/w246_reset_link_expiry_single_source.test.ts | 1 of 4 fail | 1 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w261_schema_path_parity.test.ts | 7 of 13 fail | 7 of 13 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w262_server_tests_in_typecheck.test.ts | 2 of 10 fail | 2 of 10 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w276_funding_fee_accrual_http.test.ts | 1 of 18 fail | 1 of 18 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w277_subscription_currency_mismatch_http.test.ts | 1 of 17 fail | 1 of 17 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w278a_atomic_launch_from_wizard.test.ts | 1 of 14 fail | 1 of 14 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w2_consortium.test.ts | 4 of 23 fail | 4 of 23 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w2d_hydration_union_write_surface.test.ts | 1 of 16 fail | 1 of 16 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w2d_payment_guard_adversarial.test.ts | 2 of 32 fail | 2 of 32 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w305_mfa_totp_and_schema.test.ts | 1 of 20 fail | 1 of 20 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs only in the migration count or file name (0325 against 0324, 297 against 296) |
| server/__tests__/w306_blocking_predicate_agrees_with_the_gate.test.ts | 1 of 10 fail | 1 of 10 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w306_fee_obligation_audit_http.test.ts | 1 of 11 fail | 1 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w306_waive_reason_http.test.ts | 1 of 11 fail | 1 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w314b_platform_config_shape_mirror.test.ts | 2 of 9 fail | 2 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w338_spv_subscription_display_name.test.ts | 1 of 40 fail | 1 of 40 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs only in the migration count or file name (0325 against 0324, 297 against 296) |
| server/__tests__/w339_fee_schedule_sentence_is_true.test.ts | 3 of 8 fail | 3 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w345_consent_address.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/w347_item2_matrix_bootstrap_still_fails_closed.test.ts | 2 of 6 fail | 2 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w3_c5_gate_unit.test.ts | 4 of 5 fail | 4 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w52c_round_math_reachability.test.ts | the suite fails in its setup, 17 cases do not run | the suite fails in its setup, 17 cases do not run | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the suite fails in its setup, same message |
| server/__tests__/w55b_captable_family_refusal_http.test.ts | 1 of 11 fail | 1 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w58cd_regressions_reachability.test.ts | 1 of 34 fail | 1 of 34 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w58f_discount_domain_and_third_writer.test.ts | 5 of 49 fail | 5 of 49 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w58g_waiver7_single_conversion_authority.test.ts | 2 of 18 fail | 2 of 18 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w59_shadie_walkthrough_reachability.test.ts | 1 of 13 fail | 1 of 13 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w61b_r50_numeric_term_bounds.test.ts | 1 of 38 fail | 1 of 38 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w70_round_math_correctness.test.ts | 2 of 39 fail, 5 skipped | 2 of 39 fail, 5 skipped | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs only in the migration count or file name (0325 against 0324, 297 against 296) |
| server/__tests__/w71_remaining_math_defects.test.ts | 1 of 43 fail | 1 of 43 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w75_terms_persistence_and_exact_money.test.ts | 1 of 8 fail | 1 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w77_maturity_convergence_and_exact_money.test.ts | 2 of 13 fail | 2 of 13 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs only in the migration count or file name (0325 against 0324, 297 against 296) |
| server/__tests__/w79_waterfall_split_seniority_and_clock.test.ts | 1 of 22 fail | 1 of 22 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w80_seniority_has_no_user_interface.test.ts | 1 of 5 fail | 1 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w81_rounding_authority.test.ts | 1 of 15 fail | 1 of 15 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w8_shared_theme.test.ts | 1 of 7 fail | 1 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w90_version_single_source.test.ts | 1 of 11 fail | 1 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w91_pari_passu_and_zero_rows.test.ts | 1 of 24 fail | 1 of 24 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs only in the migration count or file name (0325 against 0324, 297 against 296) |
| server/__tests__/w95_audit_chain_reanchor_and_partner_artefacts.test.ts | 2 of 38 fail | 2 of 38 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases; the first line differs only in the migration count or file name (0325 against 0324, 297 against 296) |
| server/__tests__/w97b_dsc_vote_paying_member.test.ts | 1 of 9 fail | 1 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w97b_stripe_gone_and_seam.test.ts | 1 of 32 fail | 1 of 32 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w9_migration_mirror_drift.test.ts | 2 of 4 fail | 2 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/w_avi43_round_dates_payload.test.ts | 2 of 5 fail | 2 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave0_2_strict_check_conventions_lint.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/wave0_3_ledger_primitives_lint.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/wave0_9_program_wide_replace_lint.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/wave0_airwallex_path_lint.test.ts | 1 of 4 fail | 1 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave0_date_shape.test.ts | 6 of 22 fail | 6 of 22 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave0_strict_conventions.test.ts | 6 of 22 fail | 6 of 22 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave129_price_period_and_literal_fence.test.ts | 1 of 10 fail | 1 of 10 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave131_one_pricing_console.test.ts | 2 of 45 fail | 2 of 45 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave140_migration_0197_spv_blank_cap.test.ts | 4 of 10 fail | 4 of 10 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave142_migration_0198.test.ts | 7 of 12 fail | 7 of 12 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave152_g_charge_path_pricing.test.ts | 3 of 20 fail | 3 of 20 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave152_r121_seed_correction_and_charge_columns.test.ts | 3 of 13 fail | 3 of 13 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave160_item0_deployment_fee_confirmed_capital.test.ts | 15 of 16 fail | 15 of 16 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave161_itemA_aggregation_fence.test.ts | 15 of 22 fail | 15 of 22 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave162_itemB_transition_legality.test.ts | 14 of 24 fail | 14 of 24 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave163_blocker2_legacy_fee_path.test.ts | 6 of 9 fail | 6 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave164_itemC_cap_split_and_target.test.ts | 8 of 17 fail, 5 skipped | 8 of 17 fail, 5 skipped | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave166_itemD_lp_identity_binding.test.ts | 5 of 20 fail | 5 of 20 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave17_milestone_auto_triggers.test.ts | 1 of 20 fail | 1 of 20 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave185_itemC_collective_test_seed.test.ts | 3 of 21 fail | 3 of 21 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave189_itemC_unattested_draft_capital_refusal.test.ts | 12 of 19 fail | 12 of 19 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave191_round_and_vehicle_currency.test.ts | 2 of 7 fail | 2 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave193_spv_totals_and_patch_refusal.test.ts | 5 of 14 fail | 5 of 14 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave194_capture_route_golden.test.ts | the suite fails in its setup, 1 cases do not run | the suite fails in its setup, 1 cases do not run | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the suite fails in its setup, same message |
| server/__tests__/wave194_production_path_currency.test.ts | the suite fails in its setup, 16 cases do not run | the suite fails in its setup, 16 cases do not run | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the suite fails in its setup, same message |
| server/__tests__/wave1_repro_evidence.test.ts | 1 of 5 fail | 1 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave26_s3_fee_state_second_path.test.ts | 1 of 17 fail | 1 of 17 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave28_item1_prefix_middleware_ordering.test.ts | 5 of 17 fail | 5 of 17 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave2_collective_eligibility_admin.test.ts | 2 of 4 fail | 2 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave2b_major1_platform_admin_fail_closed.test.ts | 3 of 11 fail | 3 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave32_lp_positions_falsification.test.ts | 18 of 42 fail | 18 of 42 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave32_side_letter_waterfall.test.ts | 5 of 23 fail | 5 of 23 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave33_oq332_money_exponent.test.ts | 4 of 29 fail | 4 of 29 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave33_pipe06_provenance.test.ts | 1 of 52 fail | 1 of 52 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave33_pipe10_lock1.test.ts | 1 of 50 fail | 1 of 50 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave34_money_exponent_fence.test.ts | 1 of 18 fail | 1 of 18 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave34_money_exponent_pricing_surfaces.test.ts | 4 of 11 fail | 4 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave34_money_exponent_sweep_sinks.test.ts | 8 of 11 fail | 8 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave35_fx_backfill_exponent.test.ts | 2 of 4 fail | 2 of 4 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave36_fresh_install_name_split.test.ts | 1 of 8 fail | 1 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave38_row4_event_ledger_primitives_schema.test.ts | 1 of 55 fail | 1 of 55 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave3e_settlement_authority_db.test.ts | 26 of 39 fail | 26 of 39 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave3f_review_gate2.test.ts | 5 of 16 fail | 5 of 16 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave43_r7_round_close_enforcement.test.ts | 7 of 16 fail | 7 of 16 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave44_approval_invoice_and_email_verdicts.test.ts | 3 of 6 fail | 3 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave44_repro_partner_provisioning.test.ts | 1 of 1 fail | 1 of 1 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave44_zero_counters.test.ts | 1 of 5 fail | 1 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave46_one_price_one_source.test.ts | 2 of 12 fail | 2 of 12 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave47_invoice_on_approval_and_email_observability.test.ts | 5 of 15 fail | 5 of 15 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave48_money_floor_waiver5_and_transport_rename.test.ts | 1 of 16 fail | 1 of 16 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave49_c1_outbox_token_persistence.test.ts | 3 of 38 fail | 3 of 38 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave4a_rs_restorations.test.ts | 2 of 20 fail | 2 of 20 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave7_handler_expression_stability.test.ts | 4 of 6 fail | 4 of 6 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave7_r1_fee_page_disposition.test.ts | 1 of 11 fail | 1 of 11 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/waveA_readiness.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/waveA_two_process_http.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/waveB2_pipeline_dynamic.test.ts | 1 of 7 fail | 1 of 7 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/waveB_forgot_quota.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/waveB_mfa_fail_closed.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/waveB_reset_url_debug.test.ts | the file does not load, no case runs | the file does not load, no case runs | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base, the file does not load, same cause |
| server/__tests__/waveB_retirement_guard.test.ts | 2 of 19 fail | 2 of 19 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/waveB_stage2_adapter_routes.test.ts | 5 of 32 fail | 5 of 32 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/waveB_stage2_canonicalization.test.ts | 6 of 15 fail | 6 of 15 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/waveC3_invite_preview_and_round_name.test.ts | 1 of 8 fail | 1 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/waveW10_en3_alias.test.ts | 1 of 24 fail | 1 of 24 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/waveW10_guard_dead_router_exclusion.test.ts | 3 of 15 fail | 3 of 15 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/waveW11_en678_subscription_engine.test.ts | 1 of 38 fail | 1 of 38 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave_c1_c2_data_authoring.test.ts | 18 of 76 fail | 18 of 76 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave_c3_c4_collective.test.ts | 30 of 62 fail | 30 of 62 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave_c_c1a_fd_pre_money.test.ts | 10 of 10 fail | 10 of 10 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave_c_spv_ui_unblock.test.ts | 1 of 54 fail | 1 of 54 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wave_w5_agreement_admin_ssot.test.ts | 2 of 9 fail | 2 of 9 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wcoll_w1_partner_seat_count.test.ts | 6 of 17 fail | 6 of 17 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wct_captable_snapshots.test.ts | 1 of 8 fail | 1 of 8 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wfix4_n1_artifact.test.ts | 1 of 5 fail | 1 of 5 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/__tests__/wgdpr_chapterstore_hardening_adversarial.test.ts | 4 of 20 fail | 4 of 20 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/db/__tests__/hash-chain-replay.test.ts | 2 of 3 fail | 2 of 3 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| server/db/__tests__/portable-pglite.test.ts | 1 of 18 fail | 1 of 18 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
| shared/__tests__/notification_persona_2026_09_19_route_manifest.test.ts | 1 of 10 fail | 1 of 10 fail | SWEEP_BASE_VS_HEAD_FILES.txt | red at the base with the same cases |
