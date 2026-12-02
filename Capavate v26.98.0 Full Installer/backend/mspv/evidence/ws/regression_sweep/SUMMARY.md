# Regression sweep for release 26.95.0

Result: no new failure, over 598 files (546 from the term list plus 52 added tool-dependent files, described in the last section). Every failing, skipped or non-collecting file on the integrated tree fails or skips in exactly the same tests on the base tree.

## Trees

- Integrated tree: /home/user/workspace/build/capavate, branch pricing-l-int. Product code is final at 353c21f8. The original sweep and the added group span several commits; RESULTS.tsv gives the commit for each file.
- Base tree: wt-ws-a detached at f1480b2f.
- Each file was run alone with the slot command from the task (one thread, one file per slot acquisition). The column int_head in RESULTS.tsv gives the commit each file ran on.

## Files

- Listed in FILES.txt: 506 existing files. Five new tests from the groups (ws_company_create_only, ws_ma_initiatives_scope, ws_payments_scope, ws_team_roles_ownership, team_role_refusal_toasts_dom) have no base counterpart and are excluded.
- Added at the lead's request: 40 files that mention emailTransport, sendMail, storePersistenceShim, hydrateStores, invitation_sent or kv_maInitiativesStore and were not in the list (38), plus w213_ma_privacy_consequence_dom and w221_benchmarking_sharing_dom (2).
- Files run: 546 (506 plus 40). Not run: none of these. Two entries in FILES.txt lie outside the normal config (packages/cap-table-engine/test/rounding/w58b-warrants-in-pool-base.test.ts and a copy of waveB1_adversarial_attribution_orphan.test.ts); both ran and passed.
- Tests on the integrated tree: 7636 passed, 417 failed, 152 skipped.

## Counts per class

| Class | Files |
| --- | --- |
| Clean on the integrated tree (all pass, no base run needed) | 405 |
| Same as base (pre-existing) | 141 |
| New failure (regression) | 0 |
| Fixed (fails or skips on base, passes on the integrated tree) | 0 |
| Cannot run on either tree for an environment reason | 0 separate class (see below) |

The 141 same-as-base files are made up of:

- 121 files with failing tests: 417 failing tests in total, each present by name in the same file on the base tree, with the same pass, fail and skip counts in every file.
- 11 files with skips only and no failure (the same skipped tests on both trees).
- 9 files that collect no tests on both trees for an environment reason:
  - v2664_financial_integrity_http, v2664_founder_qa_scope_http, v2665_carry_canonical_http, v2665_founder_amount_review_http, v2665_founder_close_strict_http, v2665_founder_qa_durability_http: the test looks for /home/user/workspace/builds, which does not exist here.
  - w345_consent_address: needs a .env file that is absent.
  - wave0_9_program_wide_replace_lint: imports ./_wave0_ast_lint, which does not exist.
  - waveA_two_process_http: stops on WAVEA_PROCESS_UNREVIEWED_ROOT.

## New failures

None.

## What the shared failures are

I read the causes of the failing tests that matter to this release. None touches a file changed by groups A and B.

- POST /api/rounds returning 400 OPEN_DATE_REQUIRED or CLOSE_DATE_REQUIRED (roundPersistenceProof, v24_2_round_validation, v25_51_shadie_rounds, v25_53_round_mgmt_fixes, wave_c_c1a_fd_pre_money, w_avi43_round_dates_payload and similar). The date checks are not in our diff. The only change to that route is the added role check after the ownership check, which answers 403, not 400.
- Sacred-file hash pins (w58g_waiver7_single_conversion_authority A5 and A6). The files are byte-identical between f1480b2f and the integrated tree.
- waveW11_en678 check 1d lists companyReferralCheckout.ts as a second payment-intent path. That file is not in our diff.
- Timeouts at 5000 ms (patch2_avi_fixes addCompanyForFounder HTTP, w221 G4 toggle). They time out on the base tree as well.
- Known earlier failure: mspv_w2_lead_integration (wizard key union ends at WAVE5) is unchanged.

## Method notes and limits

- Base runs were made only for files that had a failure, a skip, a collection error or no tests on the integrated tree. A file that is clean on the integrated tree and might fail on base would not show as fixed. None of the compared files differs in count.
- The first runs were made on earlier heads while the groups were still merging. Any file whose test, or product file it names, changed between its recorded commit and 353c21f8 was re-run on 5b5219f2. This covered 80 files that mention Settings, CompanyManagement, the company page, the sharing card, MaPrivacyConsent, the founder team store, team invitations or the restyle baseline, plus the six files with no recorded commit and the two company-profile tests. Files that mention none of them keep their earlier result and commit, because the product files they touch did not change.
- Files that exercise a changed page only through another module, without naming it, are not found by this text check.

## How the list was chosen and what it leaves out

Selection rule. The list is every existing test file (names ending .test.ts or .test.tsx, under server, client/src, shared, scripts and packages, plus two loose files at the repository root) whose text contains at least one of these search terms, found with rg -l on fixed strings: addCompanyForFounder, company_members, requireFounderOwnsCompany, requireFounderOwnsRound, founderTeamStore, teamInviteRedeem, team/invitations, tenantAuth, paymentStore, /api/payments, maIntelligenceStore, ma-intelligence, ma/initiatives, founderOpsRoutes, founder-ops, collectiveWaveAStore, multiCompanyStore, /api/founder/companies, /api/companies/, bank-details, bankDetails, /api/rounds, RecordRequestsPanel, founder/Settings. The terms came from the lead's task; I no longer have the exact command line, only these terms. I ran it in three tiers by term: tier 1 names a changed module directly (157 files), tier 2 matches only multiCompanyStore, company_members or /api/founder/companies (182 files), tier 3 matches only /api/companies/ or /api/rounds (167 files). That gives 157 + 182 + 167 = 506 files in FILES.txt. The terms requireFounderOwnsCompany, requireFounderOwnsRound, ma-intelligence, founder-ops and RecordRequestsPanel matched no test file. Later additions: 40 files that mention emailTransport, sendMail, storePersistenceShim, hydrateStores, invitation_sent or kv_maInitiativesStore (38), plus w213 and w221 (2), and 80 re-runs on the final tree (those are re-runs, not new files). Files ending .mjs were skipped by rule.

Arithmetic. The repository has 2,288 test files (git ls-files, names ending .test.ts or .test.tsx). I ran 546 of them (506 + 40). 2,288 - 546 = 1,742. Of those, 8 are new files from groups A, B and C that have no base counterpart (ws_company_create_only, ws_ma_initiatives_scope, ws_payments_scope, ws_team_roles_ownership, ws_payment_method_retired, team_role_refusal_toasts_dom, team_invite_delivery_dom, ws_billing_payment_method_window_dom) and 5 are the release pin files that others ran. 1,742 - 8 - 5 = 1,729 test files were not run by this sweep.

A test outside the list that depends on a changed file, without containing one of the search terms, would not have been seen by this sweep.

## Added tool-dependent group (52 files)

The tool-name search found 65 files outside the original 546. Thirteen were handled separately by the lead: five release-pin files, seven other tool tests and the shell-stamp test. The sweep covered the other 52: 48 at `25590183` and four at `3c60773e` (product tree unchanged since 353c21f8). The lead had already run 13 of them (5 release pin files, wd_lead_route_doors, ip2771_migration_0246_parity, ld2776_release_pin, cp2775_release_pin, ip2772_migration_0247_parity, mspv_w4_lead_integration, pn_lead_wiring) or is handling them (wd_c3_packaging_shell_stamp), so 65 - 13 = 52 files ran. Two of the 52 (ws_team_roles_ownership, ws_payment_method_retired) are new group files with no base counterpart; both pass. They are marked in the class column of RESULTS.tsv as "added tool-dependent group".

- Clean: 31 files. Same as base: 21 files. New failures: 0.
- The 21 files have 29 failing tests in 15 files, 6 files that collect no tests, and the same failing tests by name on the base tree (f1480b2f). Pass, fail and skip counts are equal in every file.
- Six files collect no tests on both trees: api_w1_c, api_w2_c and api_w3_c partner_guide (mspv/packaging/docs/PARTNER_API_GUIDE.md is not present), security_bridge_verifier_s14 and waveB_reset_url_debug (WAVEA_PROCESS_UNREVIEWED_ROOT), security_epoch_http_sol (SOL_HTTP_UNREVIEWED_ROOT).
- Some failures read an environment path that is absent here (w262_server_tests_in_typecheck reads build_log/, wave48_money_floor reads a file under /home/user/workspace/build/build_log). The others are content pins that already fail at f1480b2f, for example w343 (108 against 95 consumers), w266 (the phrase no review time is promised), wave34 (price display) and w97b (Airwallex lazy require).
- The ten files under scripts/ are outside the main vitest include, so I ran them with the config each folder ships (vitest.guard.config.ts and vitest.restyle.config.ts). w118_round_detail_panel_shape and w119_gate_catches_fresh_drops fail the same way on base. The other eight pass.

Totals over all files run on the integrated tree: 598 files, 8491 passed, 446 failed, 152 skipped. Classes: 436 clean, 162 same as base, 0 new, 0 fixed.

Arithmetic after this addition: 2,288 - 598 = 1,690 test files not run by this sweep. Of those, 20 were run or are being handled by others: 6 new group files (the 8 new files minus the two now run here), the 5 release pin files, 8 files the lead ran (the 7 named above plus mspv_w2_08_chains), and wd_c3_packaging_shell_stamp. 1,690 - 20 = 1,670 test files are outside this sweep and the lead's separate lists. The build groups ran some of them during the build (their decisions files record those runs), so this is not a count of files never tested; these results are not a full-suite result. The sentence above still holds: a test outside the list that depends on a changed file would not have been seen.

Changed files outside the rule. The rule looks at test text for product module names only. These kinds of changed non-product files were not covered by it: mspv/packaging (build_package.py, assemble_release.sh, build_side_zips.py, package_delta_preview.py, docs/fill_release.py, docs/make_placeholders.py and the docs), mspv/tools (smoke_boot.sh and the ws scripts), mspv/golive OWNER_STEPS files, scripts/sacred_check.sh, scripts/lint/tenant_scope_exemptions.json, scripts/silent-drop-guard/allowlist.json, scripts/restyle-drop-detector/baseline.json (only reached in the end check by the word restyle), server/__tests__/helpers/localSmtpCapture.ts, and the rebuilt dist/ and server/public/ assets. The package.json version is not in the diff since f1480b2f. A text search over all test files for those names (verify-install, smoke_boot, sacred_check, silent-drop-guard, restyle-drop-detector, dist/index.cjs, server/public, mspv/tools, mspv/packaging, package.json, build_package, localSmtpCapture) finds 65 test files that are not in the 546. Several matches are loose (for example package.json or server/public in an unrelated check), and they are listed so they can be read, not because each one depends on a changed file:

- client/src/lib/__tests__/w197_no_internal_detail_rendered.test.tsx
- client/src/lib/__tests__/w87_no_silent_drop_rendered.test.tsx
- client/src/pages/admin/__tests__/w341_w308_admin_copy_sweep.test.tsx
- client/src/pages/auth/__tests__/w274a_auth_tagline_no_verified_claim.test.tsx
- client/src/pages/investor/__tests__/ip2771_render_snapshot.test.tsx
- client/src/pages/partner/__tests__/w266_public_review_copy.test.tsx
- client/src/styles/__tests__/w343_border_contrast_waiver9.test.ts
- scripts/restyle-drop-detector/__tests__/w119_gate_catches_fresh_drops.test.ts
- scripts/silent-drop-guard/__tests__/guard.test.ts
- scripts/silent-drop-guard/__tests__/mutation-bypass.test.ts
- scripts/silent-drop-guard/__tests__/w118_loop_registered_routes.test.ts
- scripts/silent-drop-guard/__tests__/w118_round_detail_panel_shape.test.ts
- scripts/silent-drop-guard/__tests__/w121_destructured_loop_routes_and_id_collision.test.ts
- scripts/silent-drop-guard/__tests__/w121b_critical_routes_pinned.test.ts
- scripts/silent-drop-guard/__tests__/w311_wave_floor.test.ts
- scripts/silent-drop-guard/__tests__/wave11-child-membership.test.ts
- scripts/silent-drop-guard/__tests__/wave11-surface-bucket.test.ts
- server/__tests__/anti_silent_drop.test.ts
- server/__tests__/api_w1_c_partner_guide.test.ts
- server/__tests__/api_w2_c_openapi_wired.test.ts
- server/__tests__/api_w2_c_partner_guide.test.ts
- server/__tests__/api_w3_c_partner_guide.test.ts
- server/__tests__/api_w3_c_walkthrough_static.test.ts
- server/__tests__/cp2775_release_pin.test.ts
- server/__tests__/ip2771_migration_0246_parity.test.ts
- server/__tests__/ip2772_migration_0247_parity.test.ts
- server/__tests__/ld2776_release_pin.test.ts
- server/__tests__/mspv_release_pin.test.ts
- server/__tests__/mspv_w4_lead_integration.test.ts
- server/__tests__/pl_lead_reconcile_tool.test.ts
- server/__tests__/pn_lead_wiring.test.ts
- server/__tests__/pp2669_a5_legacy_founder_charge_retired.test.ts
- server/__tests__/pp_lead_route_guards_doors.test.ts
- server/__tests__/rl2779_release_pin.test.ts
- server/__tests__/rl2780_release_pin.test.ts
- server/__tests__/rl2781_release_pin.test.ts
- server/__tests__/rl2781_wb_copy_ratification.test.ts
- server/__tests__/security_bridge_verifier_s14.test.ts
- server/__tests__/security_epoch_http_sol.test.ts
- server/__tests__/slide13c_protected_exception_gate.test.ts
- server/__tests__/spvw2778_release_pin.test.ts
- server/__tests__/v24_group_d_health.test.ts
- server/__tests__/w109_no_dotfile_is_served.test.ts
- server/__tests__/w261_schema_path_parity.test.ts
- server/__tests__/w262_server_tests_in_typecheck.test.ts
- server/__tests__/w57d_d5_gates_wired_into_preflight.test.ts
- server/__tests__/w97b_stripe_gone_and_seam.test.ts
- server/__tests__/wave0_airwallex_path_lint.test.ts
- server/__tests__/wave131_one_pricing_console.test.ts
- server/__tests__/wave15_orphans_audit.test.ts
- server/__tests__/wave18_cpmsg05_rate_limit_identity.test.ts
- server/__tests__/wave30_engine1_partner_crm_contact_client_scope.test.ts
- server/__tests__/wave34_money_exponent_pricing_surfaces.test.ts
- server/__tests__/wave48_money_floor_waiver5_and_transport_rename.test.ts
- server/__tests__/wave4a_rs_restorations.test.ts
- server/__tests__/wave50_pricing_sources.test.ts
- server/__tests__/waveB_reset_url_debug.test.ts
- server/__tests__/waveW10_guard_dead_router_exclusion.test.ts
- server/__tests__/wave_c_spv_ui_unblock.test.ts
- server/__tests__/wcoll_w1_gate_state_lazy_require.test.ts
- server/__tests__/wd_a_provider_return_url.test.ts
- server/__tests__/wd_c3_packaging_shell_stamp.test.ts
- server/__tests__/wd_lead_route_doors.test.ts
- server/__tests__/ws_payment_method_retired.test.ts
- server/__tests__/ws_team_roles_ownership.test.ts
