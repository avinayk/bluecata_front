# Wave 5 · group GB · W5-B report

Worktree `/home/user/workspace/build/w5_gb`, branch `w5/gb`, base `5d9349a1` (pre-flight v2.8).

- Build commit: `a0aa24ac` — "Wave 5 W5-B: Pricing & Payments hub, Vehicle (SPV) fees, annual vehicle fee job and reads, referral queue card"
- Pin-moves commit: `e4c1c2a0` — "PIN MOVES (lead to review)" (only `pp2666_w1_admin_fees_navigation_dom.test.tsx`, `wave188_admin_fees_readable_dom.test.tsx`, and the round-2 pin log)
- This report is committed on top of those two.

## What was built, file by file

Server
- `server/lib/spvAnnualVehicleFee.ts` (new): `readPlatformAnnualVehicleFee()` reads the `consortium.spv_annual_vehicle_fee` platform row (amount, currency, intentional zero); `resolveSpvAnnualVehicleFee(partnerId)` resolves partner override → tier default → platform row (pattern `spvDeploymentFeeSource.ts:38-60`). Returns amount, currency, scheduleId, computedVia (`partner_override` | `tier_default` | `platform_fee_authoritative`), tier. A missing platform row throws (distinct from an intentional zero, which resolves to 0). `resolvePartnerFee`'s `platform_default` branch is never used as a price.
- `server/lib/partnerAnnualVehicleFee/job.ts` (new): `runPartnerAnnualVehicleFeeSweep(now, { handle })`, `anniversaryOf(chargedAt, n)` (29 February → 28 February from the original date, no chaining, no `setUTCFullYear`), `annualVehicleFeeSummary()`; registered with `mspvSchedulers` as `partner_annual_vehicle_fee` (default interval 1440 minutes) and imported from `partnerFeeAdminRoutes.ts` (pattern `managedFees/routes.ts:28`). Population, terminal states, watermark, grace window (clamped 1..364 with warning), skip-at-zero, exemptions (`row`/`none`/`unavailable`), fail-closed policy reads and the complete NOT NULL insert follow LD-W5-07/08. Calls `ensureAnnualVehicleFeeSchema` (lead's module) before writing.
- `server/lib/partnerFeeResolver.ts`: `FeeKind` gains `spv_annual_vehicle`.
- `server/lib/partnerFeeAdminRoutes.ts`: `FEE_KINDS` gains the kind (admin fee-schedule validation accepts it); job import; schema ensure on the P&L read; P&L projection selects `COALESCE(pbe.currency, s.deployment_fee_currency)` (no USD fallback) and the vehicle name through `LEFT JOIN spv e` with the ownership predicate on the JOIN.
- `server/lib/partnerSelfServiceRoutes.ts`: `/api/partner/me/spv-fees` widens the `entry_kind IN (…)` list with `spv_annual_vehicle_fee`, same currency/name projection, schema ensure.
- `server/publicPricingRoutes.ts`: provenance extraction only — `resolveCapavateAnnualPrice()` (exported) returns amount, currency, `source: pricing_models | platform_fees | none`; the public payload is built from it, shape unchanged.
- `server/lib/pricingConsoleRoutes.ts`: three source-map rows (`founder.capavate_annual`, `collective.member_tier_preview` with the LD-W5-04b label and sentence in `note`, `consortium.spv_annual_vehicle_fee`), each calling the existing read and reporting the source that answered and its `editorTab`; `note` field added to the row type.

Client
- `client/src/lib/pricingSourceLabels.ts` (new): plain-English names for `authoritativeSource` values (platform price list, live pricing model, admin package catalogue, partner tier catalogue), so no table name appears in `AdminFeesConsolidated.tsx`.
- `client/src/components/admin/ReferralQueueCard.tsx` (new): same read (`GET /api/admin/partner-referrals`) and same actions as the queue in `ConsortiumApplicationsPage.tsx`, with its own busy state and error line.
- `client/src/components/admin/pricing/PricingHubPanels.tsx` (new): `PricingOverviewPanel` (cards per payer, amounts only from the source map, no amount when a row is absent, link "Open the detailed source guide"), `VehicleFeesPanel` (three charging moments, the literal not-charged sentence, precedence, platform-defaults block editing the two rows via `PUT /api/admin/platform-fees/:key` with `intentionalZero`/`intentionalZeroReason` for zero, read-only "Last annual fee run" from `GET /api/admin/mspv/schedulers` with nothing shown when no run, link to the Operations schedulers page, admin guidance through the existing reader), `DiscountsReferralsIntro` (the cross-link line), `FeeSchedulesJumpList`.
- `client/src/pages/admin/AdminFeesConsolidated.tsx`: `plainLabel` on `TABS`, `TabNavItem` and `buildTabNavItems`; four new tabs; `TAB_GROUPS` regrouped by key per LD-W5-04; each trigger sits in a `tab-item-<key>` wrapper (`role="presentation"`) with the plain line `tab-plain-label-<key>` above it, outside the trigger; signpost extended to "Pricing & Payments / <group> / <tab>"; new `TabsContent` panels (Vehicle (SPV) fees mounts `<PartnerFeeScheduleSection />` a second time; Tier display & cadence mounts `W188SingleTierModeCard`, `W188BillingPeriodOfferCard`, `PartnerTierLifecycleAdmin`; Discount codes & referrals mounts `DiscountCodesTab`, `ReferralQueueCard`, `CompanyReferralEarningsPanel admin`); jump list as first child of Fee Schedules; `ADMIN_FEES_TAB_DEFAULT` → `overview`; source-map note cell `price-source-note-<id>`; label maps gain "Annual vehicle fee". Nothing inserted between `admin-fees-sections-label` and the Tabs root; no new line names a table or an `/api/` path.
- `client/src/pages/partner/PartnerBilling.tsx`: label map gains "Annual vehicle fee".
- `client/src/pages/admin/PartnerPL.tsx`: label map gains the kind; vehicle name `pl-spv-name-<id>` under the deal reference.
- `client/src/pages/admin/ConsortiumApplicationsPage.tsx`: one inserted static line above the queue, "Discount codes and referral earnings live in Pricing & Payments → Discount codes & referrals", link to `/admin/fees?tab=discounts-referrals` (`text-referrals-pricing-link`, `link-referrals-pricing`).

Not edited by GB (already present at base from the lead): migration 0303 in both migration folders, `server/lib/uxWave5/constants.ts`, `annualVehicleFeeSchema.ts`, `seedMspvW5Lead.ts` (interval, `bill_from`, `grace_days` keys). No guidance record changed, so the seed was not rebuilt.

## Tests

New, all passing (`gates/vitest_pins_round2.log`):
- `server/__tests__/ux_w5_b_annual_vehicle_fee.test.ts` — 20 tests (resolver precedence, PUT edit changes the resolver, undeclared zero refused, declared zero accepted, 29 February, registry, before `bill_from`, once per window, missed, zero then positive inside and after the window, exempt / unavailable / none, missing `bill_from`, non-date, grace 12.5, missing grace refused, clamp 400→364 and 0→1, stops at `wound_down` and `archived_at`, continues at `closed`, complete non-USD row, two handles, billing table absent).
- `server/__tests__/ux_w5_b_reads_and_source_map.test.ts` — 6 tests (engine-only vehicle read by partner billing and admin P&L with name and GBP currency; the three source-map rows and the wave131 row rules; deleted platform row → no amount and an error; member preview note; founder price live model versus platform row with different prices for both the source map and the public payload).
- `client/src/pages/admin/__tests__/ux_w5_b_pricing_hub_dom.test.tsx` — 16 tests.
- `client/src/pages/admin/__tests__/ux_w5_b_referral_queue_parity_dom.test.tsx` — 4 tests (same rows, same POST requests, failed action shows the same server sentence on both mounts, cross-link).

Related-test batch (122 related files + 4 new; `gates/vitest_related_round1.log`): 37 files failed, 87 passed; 147 tests failed. The 37 failing files were re-run on an exact copy of base `5d9349a1` (`git archive` into `/tmp`, `gates/vitest_failing_files_at_base_5d9349a1.log`): 36 of them fail at base too. Comparing failing test names (`gates/vitest_new_failures_vs_base.txt`), the only new failures were in the two pin files below. Everything else (for example w339, wave160, wave152, w83 I1d, wave131 §8, wave129 §3, wave34, pp2669 div12, w117 scratch files, a missing `_wave0_ast_lint` module) fails the same way at base.

After the pin moves (`gates/vitest_pins_round2.log`): pp2666_w1 49/49, wave188 27/27, pp2666_w2 41/41 (unchanged file), the four new files all pass. Still failing, same as at base: w83 `W83-I1d` (line `<code>platform_fees.collective_application_fee</code>…`, shipped text, not touched by GB), wave131 §8 and wave129 §3 (shipped `PartnerBilling.tsx` lines 2487 and 2518, not touched).

Note: w83 was expected to "stay green unchanged". It is unchanged, but its `W83-I1d` test is already red at base `5d9349a1` because of a shipped line. GB added no table name or `/api/` line.

## Pin moves (commit e4c1c2a0), old → new values as recorded

`pp2666_w1_admin_fees_navigation_dom.test.tsx` (failures before the move, round-1 log):
- S1 triggers: expected 19, got 23 → pin 23.
- S2 groups: expected 6, got 8 → pin 8; nav children sequence now `tab-group-<slug>` + `tab-item-<key>` (was `tab-trigger-<key>`); 25 → 31.
- R (every tab): outer panels expected 19, got 23 → 23; hidden 18 → 22; describe title "all 19 original panels" → "all 23 panels".
- G2, K1-K3, U1, U6, U7, U8, W1: `expected [] to deeply equal ['source-map']` (default is now overview; overview is not in the old ORDER) → `EXPECTED_GROUPS` rewritten to the LD-W5-04 groups with the 23 byte-identical labels; default `waitSelected("source-map")` → `"overview"` at U1, U6 (twice), U7, U8; G2 starts from overview.
- U10: retargeted with `?tab=source-map` (it tests the Source Map's own buttons).
- ROUTES fixtures added: `/api/admin/mspv/schedulers` (`{ ok, schedulers: { jobs: [] } }`), `/api/admin/partner-referrals` (`{ ok, referrals: [] }`), `/api/admin/company-referral-retained-share` (`{ ok, bps: null }`, read by `CompanyReferralEarningsPanel` once mounted on the new tab). With these the per-tab reachability tests show no unmatched GET.

`wave188_admin_fees_readable_dom.test.tsx`:
- `:527` `toHaveLength(19)`: got 23 → 23.
- `:576` `find("fee-schedules")`: expected `consortium-partners`, received `everything-on-one-page` → `everything-on-one-page`; added `find("vehicle-fees") === "consortium-partners"`.

## Gates (logs under `gates/`)

- tsc (`tsc_round2.log`, `tsc_delta_round2.txt`): 713 errors in total, the same as round 1; 0 in any touched or new file. No total count at `e3cb4112` was recorded in evidence, so the check is "zero errors in touched files".
- Guard floor (`guard_floor.log`): `WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)`. Exit 1 comes from the baseline diff's 696 historical findings, not from this work. Insertion register:
  - `INSERTED  panels  client/src/pages/admin/AdminFeesConsolidated.tsx  |  TableCell  |  at=SourceMapTab:div>AppCard>Table>TableBody>TableRow#1  |  {expr}  ->  {expr}|{expr}` (the source-map note cell)
  - `INSERTED  panels  client/src/pages/admin/PartnerPL.tsx  |  TableCell  |  at=PartnerPL:PageBody>Card>CardContent>Table>TableBody>TableRow#3  |  {expr}  ->  {expr}|{expr}` (the vehicle-name line)
- drop:restyle:wave: the command as given (`drop_restyle_wave.log`) exits 2, "the capture is of a DIFFERENT TREE" (capture root `/home/user/workspace/build/capavate`, tree `/home/user/workspace/build/w5_gb`). I did not re-capture. I made a copy of the capture with only the `root` field changed to this worktree (`/tmp/gb_restyle_pre_rooted.json`) and ran `wave_floor.mjs verify` on it (`drop_restyle_wave_rerooted.log`): 14 disappearances, 0 bare, 14 paired, 0 per-file count decreases, 204 additions, 4 dead controls. Ran the same way on base (`drop_restyle_wave_rerooted_at_base_5d9349a1.log`): 0 disappearances, the same 4 dead controls (IfHeader ×3, AdminPartnerBillingOps:616, not touched), verdict FAIL there too. The 14 paired entries are identity changes caused by insertions, not losses: count-bucket inventory keys in AdminFeesConsolidated (DiscountCodesTab, PartnerFeeScheduleSection, PartnerTierLifecycleAdmin, W188 cards now mounted twice; TabsContent 19 → 23), ConsortiumApplicationsPage (`a` and `p` counts +1 from the cross-link line), PartnerPL (`div` +1); and the expression-child hash of the TabsList map (item wrapper), the SourceMapTab row (note cell) and the PartnerPL row and card map (vehicle name). The lead should review the re-rooting approach.
- reachability (`reachability.log`): exit 1; the violation list is identical to base (`reachability_at_base_5d9349a1.log`).
- lint:prohibition-fence (`lint_prohibition-fence.log`): exit 1; identical findings at base (4 new file:term pairs in files GB did not touch).
- lint:schema-path-parity (`lint_schema-path-parity.log`): exit 1; identical list at base.
- sacred (`sacred.log`): exit 0. `SACRED_SHA256.txt` and `server/db/connection.ts` untouched.

## Assumptions (with pre-flight line)

1. LD-W5-04c (line 59): the shipped caption `admin-fees-console-caption` "Pricing & Payments" already sits beneath the title, so it is treated as the subtitle and no second one was inserted.
2. LD-W5-07 (line 62): an `unavailable` exemption is refused for that vehicle (counted as refused) rather than refusing the whole sweep.
3. LD-W5-07: a missing interval key is OK (the registry default applies); only an unreadable or non-positive interval refuses.
4. LD-W5-07: a non-integer `grace_days` (for example 12.5) counts as malformed and refuses the sweep.
5. W5-B Server line (line 92): the run summary line also carries ", <r> refused" so the Vehicle (SPV) fees tab can show the refused count LD-W5-04c asks for.
6. LD-W5-04b (line 57): member preview cadence `one_time` is shown as `one_off`; a preview with no period returns an error and no amount (wave131 rule: `billingPeriod` set whenever `error` is null).
7. W5-B Guidance (line 94): the partner draft guidance `fees.platform.annual_vehicle(.none)` is not mounted on PartnerBilling because `GuidanceHelp` belongs to GC and is not in this worktree; the lead wires it at integration.
8. LD-W5-08 (line 63): the admin P&L shows the vehicle name under the deal reference.
9. Overview: the "Platform-wide" card lists source-map rows with area `admin` (none today, so it shows the empty line); no discount count is shown because no source-map row carries it.
10. LD-W5-07: when the deployment-fee billing table does not exist, the population is zero vehicles.
11. Tests: a "missing config key" is simulated by hiding the row from the reader, because `platform_config` refuses deletes (append-only, audited); the two-handle test uses a `VACUUM INTO` file copy because the test database is in memory, and the two handles run back to back (better-sqlite3 is synchronous in one thread).
12. LD-W5-04 (line 56): the 23 tab nav items are wrapped in `tab-item-<key>` (the "item wrapper" the pre-flight names), which is why the pp2666 nav-children pin changes from trigger testids to item testids.
13. drop:restyle:wave run against a re-rooted copy of the lead's capture (see Gates).

## Not done

- Partner guidance help on the Billing page (assumption 7).
- A tsc total at `e3cb4112` (no recorded baseline count).
- The w83 `W83-I1d`, wave131 §8 and wave129 §3 failures that exist at base are left as they are (shipped lines, outside GB's scope).
