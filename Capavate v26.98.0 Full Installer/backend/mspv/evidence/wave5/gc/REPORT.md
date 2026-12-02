# Wave 5 · GC (W5-C) build report: Consortium Partner vehicle page, sidebar, managed-fee wording and minor findings

Builder: `/root/w5_builder_gc_partner_vehicle`. Worktree `/home/user/workspace/build/w5_gc`, branch `w5/gc`. Parent commit is `5d9349a1` (pre-flight v2.8), which differs from the Phase 0 commit `e3cb4112` only in `mspv/preflight/wave5/WAVE5_PREFLIGHT.md`. Floors used: `guard_floor_ee76875b.json` and `restyle_wave_pre_ee76875b.json`. Scope: pre-flight v2.8 section 3, block W5-C, LD-W5-09 to LD-W5-16.

The commit hash is given in the final message to /root, because a report cannot contain the hash of the commit that contains it.

## Deviation the lead must rule on

LD-W5-10 and LD-W5-13 say "`Tabs` moves from `defaultValue` to controlled `value`". That instruction conflicts with a shipped pin. `client/src/pages/partner/__tests__/wfix2c_spvbug3_click.test.ts:118-125` (SPV-BUG-3) requires that `SpvDetailTabs.tsx` match `<Tabs\s+defaultValue={initialTab`, and that it contain no `value={` on `Tabs` and no `onValueChange` anywhere. I built it controlled first, and that pin failed: it passes at base and failed after my change.

Resolution, which keeps the purpose of the pre-flight line: the tabs stay uncontrolled. The `defaultValue` line is byte-identical to base. A tab is selected the way a person selects it, by activating its trigger. `activateTabTrigger` in `vehicleTabNavigation.ts` sends the trigger a primary-button mousedown (the event Radix selects on) and then focuses it. The group switch reads the active tab from the triggers' Radix `data-state`. It uses a MutationObserver on the tab list for this, because a tab change does not re-render an element that is passed in as a child of `Tabs`. The behaviour is otherwise as specified: the group switch and the "Fix in" buttons both select tabs, and both are covered by DOM tests. The pin is now green.

## What was built, file by file

### New files

- `client/src/components/GuidanceHelp.tsx`: a focusable native help button (`aria-expanded`, `aria-controls`) and a note region that uses the `hidden` attribute.
  - It renders nothing at all while its record is missing, unapproved or unreadable (LD-W5-14).
  - Props are `k`, `label` (default "About this panel"), `audience?` and `testId?`.
- `client/src/components/GuidanceEmptyState.tsx`: an adapter over `EmptyState` with headline, reason, an optional action, and a testid.
- `client/src/components/partner/TabGroupSwitch.tsx` (LD-W5-10):
  - Four group buttons that use `aria-pressed`, deliberately not `role="tab"`.
  - Groups and tab lists are derived from the triggers' shipped `data-spv-tab-group` attributes. Only the four captions are literals.
  - It reports the selected group to the parent. It also renders `GuidanceHelp vehicle.console.about`.
- `client/src/components/partner/vehicleTabNavigation.ts`:
  - A per-vehicle registry of the tab selector (`registerVehicleTabNavigator` / `useVehicleTabNavigator`), plus `activateTabTrigger` and `vehicleTabTrigger`.
  - It is a registry because the shell mount line is pinned byte for byte, and a context provider would wrap existing JSX.
- `client/src/components/partner/VehicleHeaderStrip.tsx` (LD-W5-10, LD-W5-11):
  - Tiles for Committed, Investors, Deployed, Term and Attestation, then a Next step line.
  - For a managed vehicle, Next step is the first blocked item of `GET …/closing`. For any other vehicle it is the attestation check, then the fee schedule check, then "No blocking item".
  - It reads through the existing query keys. A failed read shows that the fact could not be read, never a guessed value.
- `client/src/components/partner/managed/closingQuery.ts`: the one closing read and its key, shared by the panel, the rail badge and the strip. Also the shape check `closingEvaluationOf` and the counts `closingProgress`.
- `client/src/components/partner/managed/closingItemTargets.ts` (LD-W5-13): a destination for each of the eleven `CLOSING_ITEM_KEYS` (imported from `@shared/closingItemKeys`). Every destination is a mounted tab or panel.
- `client/src/styles/wave5-vehicle-console.css`: the rules that hide the other groups' triggers, the switched legend, the collapsed vehicle summary and the collapsed disclosure. It is a new file, as LD-W5-10 requires, and `wave-e-partner-colour.css` is untouched.
- `server/lib/uxWave5/seedMspvW5Gc.ts` (LD-W5-09): the boot step for the version-4 administration template.
  - It fingerprints every field and zeroes the four amounts only when they match the version-4 constants. It does nothing when the amounts are already zero, and logs and writes nothing when they have been edited.
  - Each key is ensured before it is updated. All writes go through `updatePlatformConfigValue`.
- Tests:
  - `client/src/components/partner/__tests__/ux_w5_c_vehicle_console.test.tsx` (34 tests)
  - `client/src/components/__tests__/ux_w5_c_minor_findings.test.ts` (3 tests)
  - `server/__tests__/ux_w5_c_fee_template.test.ts` (6 tests)
  - `server/__tests__/ux_w5_c_guidance_audience.test.ts` (10 tests)
  - `server/__tests__/ux_w5_c_v4_template_fixture.ts` (the shared fixture)

### Edited files

- `client/src/components/CollectiveShell.tsx` (LD-W5-15): "DEALS & SPVs" is split into DEALS (Pipeline, Add Portfolio Company, Clients, Contacts (CRM), Portfolio, Relationship Map) and VEHICLES (SPVs, SPV Templates, Review queue, Incoming appointments, Learning).
  - Every item object is byte-identical. SPV Templates moves up within VEHICLES to sit beneath SPVs, in the order the pre-flight lists.
  - These are nav data arrays, not JSX.
- `client/src/pages/admin/Console.tsx` (LD-W5-16): the table gets `min-w-[72rem]` and the first column `sticky left-0 z-10 bg-background`. Classes only.
- `client/src/pages/investor/Entities.tsx` (LD-W5-16): a visible `Label` with `htmlFor` is inserted before each of the four inputs, with text from the same `entity.label.*` keys. The inputs get matching `id`s (the exception noted under JSX rules below).
- `server/guidanceRoutes.ts` (LD-W5-16): a two-step role read (`users.role`, then `auth_users.role`) that adds the `investor` audience only when the resolved role is exactly `investor`.
  - The read is wrapped, so a failure adds nothing and never throws.
  - `userContext.ts` is not edited and not imported.
- `server/index.ts`: one import and one call line for the Wave 5 boot step, run as its own block after `runMspvW2Seeds`.
- `server/lib/managedFees/seedMspvW1G5.ts`: `DEFAULT_MANAGED_FEE_PLAN` amounts set to 0, so a fresh install agrees with the boot step (LD-W5-09).
- `scripts/guidance/seed_inputs/wave5/items/W5-03.json`, `scripts/guidance/manifest_wave5.json`, `migrations/0304_mspv_w5_guidance_seed.sql` and `server/db/migrations/0304_mspv_w5_guidance_seed.sql`: the `managed_fees.agreed_off_platform` body is set to the LD-W5-09 sentence. The seed is rebuilt and the two 0304 mirrors are byte-identical. No new migration.
- `client/src/lib/spvEduGuidance.tsx`: a `collapsible` option on `SpvEduText`. It summarises the approved body to its first sentence inside `summary`, with the full body inside the `details` (kept in the DOM). Unavailable, draft and retired behaviour is unchanged.
- `client/src/components/partner/SpvDetailTabs.tsx`:
  - `Edu` uses `<SpvEduText collapsible>`. `TabGroupSwitch` is inserted before `TabsList`, and `TabsList` gets `data-spv-selected-group`.
  - The legend's className becomes conditional (`--switched`); its role and text are unchanged.
  - The navigator is registered. The Fees empty state (`spv-detail-fees-empty`, with the action "Add GP fee" for a seat that can write) is inserted after the shipped "none" line. It is not shown when the fees could not be read.
  - `GuidanceHelp fees.platform.annual_vehicle` follows the platform-carry line. `Tabs` stays `defaultValue`, as explained above.
- `client/src/components/partner/managed/AdministrationTabShell.tsx` (LD-W5-12):
  - The rail maps over derived items, with headings Prepare, Run and End (spans) and the Closing readiness badge (a span after the Closing button).
  - The 12 `<button>` JSX elements are byte-identical, and the pinned mount strings are intact.
  - `GuidanceHelp administration.phases.about` sits in the intro. The panel receives `onNavigateVehicleTab`.
- `client/src/components/partner/managed/adminPanelSlots.ts`: an optional `onNavigateVehicleTab?: (tab: string) => void` on `AdminPanelProps`.
- `client/src/components/partner/managed/ClosingPanel.tsx` (LD-W5-13):
  - `ClosingProgressHeader` is inserted above the item list. It shows "Ready to close: X of Y checks satisfied", a bar, "{n} not applicable", help, and "Re-check now", which invalidates the shared key.
  - `ClosingFixButton` ("Fix in {destination}") is appended inside each blocked item. It is not shown where its destination is not mounted. The officers item scrolls to the form and focuses it.
  - Two small logic edits to existing lines, described under "Edits to existing logic" below.
- `client/src/components/partner/managed/FeesPanel.tsx` and `client/src/pages/admin/AdminManagedFees.tsx` (LD-W5-09): a `<div data-testid="fees-agreed-off-platform">` (and `admin-fees-agreed-off-platform`) holding `GuidanceBlock managed_fees.agreed_off_platform` is appended inside the existing offline-notice section and Card. The notice's own line is kept.
  - I first inserted these as sibling `section` and `Card` elements. The guard flagged 13 GONE ids, because positional sibling indexes shifted.
  - Appending inside the notice is an insertion the guard registers. It reads as one notice with two lines.
- `client/src/components/DisclosureNotice.tsx`: once the shown version is accepted, the root gets `disclosure-notice--collapsed`. An inserted first child holds "Disclosure version {v} accepted.", a Show/Hide toggle with `aria-expanded`, and `GuidanceHelp disclosure.collapsed.about`. No child is removed or wrapped.
- `client/src/pages/partner/PartnerSpvEngine.tsx`: `VehicleHeaderStrip` is inserted after `ManagedVehicleHeader` and before `SpvDetailTabs`.
  - The selected vehicle's summary `<div>` gets `spv-row-summary--collapsed` while the strip renders.
  - An appended "Show vehicle details" / "Hide vehicle details" button controls it.
- `client/src/index.css`: imports `./styles/wave5-vehicle-console.css` after the wave-e import.
- Other groups' tests that I edited: `server/__tests__/mspv_w1_g5_closing.test.ts`, `mspv_w1_g5_document_values.test.ts`, `mspv_w1_g5_fee_notice_gate.test.ts`, `mspv_w1_g5_fees.test.ts` and `mspv_w1_g5_schedulers_seed_schema.test.ts`.
  - They relied on the version-4 non-zero default amounts, which LD-W5-09 sets to zero. They now take those amounts from `ux_w5_c_v4_template_fixture.ts`.
  - Before the edit, 16 tests failed against the zero default. After it, the mspv_w1_g5 set passes (13 files green in the server run).

### Edits to existing logic

Neither of these is JSX.

1. `ClosingPanel.tsx:181`: `view.data?.closings.find` becomes `view.data?.closings?.find`. One new guard line after the existing error return renders the shipped `ManagedErrorText` when the body has no `closings` array.
   - Reason: `rem_w6c_spv_tab_copy.test.tsx` ("no bare currency symbol renders on the `config` tab") failed after my change.
   - The base already crashes the panel on such a body. It is logged in the base run, in `gates/vitest_base_e3cb4112_failing_client.txt`. The base only passed because of when the async render landed.
   - A DOM test now covers it: "a closing read with no closings list shows the shipped error text instead of crashing".
2. `ClosingPanel.tsx:70` (my own new code) and `SpvDetailTabs.tsx:1272` (my own new code) call `scrollIntoView?.(…)`, so an environment without it, such as jsdom, does not throw before the click.

## Tests and gates

All outputs are in `mspv/evidence/wave5/gc/gates/`. Base comparisons were run in a temporary worktree of `e3cb4112` at `/tmp/gc_base`, which shares the same node_modules and went through the same slot.

| Gate | Result |
|---|---|
| 1. tsc | 713 errors after, 713 at baseline. 0 error lines in any touched file. The per-file error-path histogram is identical (`tsc_delta.txt`). Two errors in my own new tests (QueryClient import, the `prepare` spy type) were fixed before this run. |
| 2. My tests | `ux_w5_c_vehicle_console` 34/34, `ux_w5_c_minor_findings` 3/3, `ux_w5_c_fee_template` 6/6, `ux_w5_c_guidance_audience` 10/10 (`vitest_ux_w5_c_final.txt`, `vitest_client_final.txt`, `vitest_server_after.txt`). |
| 2. Pins | Green: AdministrationTabShell 13/13, ManagedPanels 12/12, rem_w6c 43/43, mspv_w0_08 14/14, mspv_w0_10_disclosure_notice 5/5, spvw2777_w3_config_tab 18/18, wfix2c_spvbug3_click 8/8. The remaining pins and every other failure are listed below the table. |
| 2. Wider sweep | Every client test that names a file I touched (96 files) was run, plus all `mspv_w1_g5_*` and the server tests that name the touched server files (42 files). Every failure left is present at `e3cb4112` with the same test names; see the base files in gates/. |
| 3. Silent-drop guard (wave floor) | **WAVE FLOOR OK**: 0 ids gone, 0 per-class decreases, 0 per-file decreases (`silent_drop_guard.txt`). |
| 4. drop:restyle:wave | Wave delta: 0 bare disappearances and 0 per-file count decreases. 24 paired changes and 110 additions. Exit 1 because paired changes need review, and 4 dead controls in files I did not touch. Details below. |
| 5. reachability | 99 violations after, 97 at base. The 2 new ones are explained below. Stale-allowlist entry unchanged. |
| 5. lint:prohibition-fence | Exit 1 at base and after, with an identical list of "NEW file:term" pairs, none in a touched file (`lint_prohibition_fence*.txt`). |
| 5. sacred | SACRED OK, 48/48. No sacred file edited. |
| 6. Migrations | No new migration file. Only the two 0304 mirrors were rebuilt, and they are byte-identical. |

Pins and tests that fail, all at base too with the same test names:

- `we_group1_colour_contrast` fails 3/14, at the same three assertions as at base:
  - `:218` and `:304` (expects 16 triggers; the real count is 18; this is the lead's pin update per LD-W5-10).
  - `:250` (the duplicate `money` selector in the shipped stylesheet, which is pre-existing drift).
  - Legend textContent "The vehicleThe moneyThe paperworkLifecycle" and `role="presentation"` are kept and asserted in my own test. After the lead's 16 → 18 update, the expected result is 13/14, as the pre-flight says.
- `v25_collective_admin_pages`: 2 tests (CollectiveSettings placeholder).
- `wave7b_partner_surface_wiring`: 3 tests (FE-14 subscriptionState).
- Other base failures: w274b (16 → 18), w82_spv_tab_visibility (17 → 18), wave196 B, wf_dashboard_dom, w220, w210, w80, w135, w115, wave165, w96, wa3b, and w219 (MarketingConsentChoice has no QueryClient). Server: w95, w276, w278a, wave_c, wave4a, wave36, wave191, w120 and mspv_w1_g5_guidance_seed_tool.
- One w210 §D failure appeared once and then passed on the rerun (flaky).

Restyle wave-delta notes:

- The capture records its root as `/home/user/workspace/build/capavate`, so `verify` refuses to compare it against this worktree. I ran it against a copy at `/tmp/gc_restyle_pre_rooted.json`, in which only the `root` field is changed to this worktree. Between `ee76875b` and `e3cb4112`, `client/src` differs only in a generated `.ts` file with no JSX.
- Every paired change is either a container's child hash changing because a child was inserted, an element-inventory bucket rising, or an `Input`/`select` in Entities gaining `id`.
- The 4 dead controls are in `IfHeader.tsx` and `AdminPartnerBillingOps.tsx`, which I did not touch.
- The baseline diff (b) fails at base and after, across untouched files such as Rounds.tsx and Settings.tsx.

The 2 new reachability violations are `ClosingFixButton` and `ClosingProgressHeader`. They are rendered only by `ClosingPanel`, which is itself a violation at base, together with `ItemRow` and `OfficersForm`: the static tool cannot see the admin panel slot registry. I did not edit the allowlist, because that file is the lead's.

## Insertion register lines caused by GC

These lines are verbatim from `silent_drop_guard.txt`:

```
INSERTED  panels  client/src/components/DisclosureNotice.tsx  |  section  |  data-testid=<expr:`disclosure-${disclosureKey}`>  |  div|p|{expr}  ->  {expr}|div|p|{expr}
INSERTED  panels  client/src/components/partner/managed/ClosingPanel.tsx  |  section  |  data-testid=closing-items  |  ul  ->  ClosingProgressHeader|ul
INSERTED  panels  client/src/components/partner/managed/FeesPanel.tsx  |  section  |  data-testid=fees-offline-notice  |  GuidanceBlock  ->  GuidanceBlock|div
INSERTED  panels  client/src/pages/admin/AdminManagedFees.tsx  |  Card  |  data-testid=admin-fees-offline  |  GuidanceBlock  ->  GuidanceBlock|div
```

## JSX rules: exceptions taken

- `Entities.tsx`: `id` is added to four existing inputs (three `Input`s and one `select`) so the new `Label htmlFor` binds. LD-W5-16 asks for exactly this ("visible `Label`s … with `htmlFor`/`id`").
- `Tabs` in `SpvDetailTabs.tsx` is not changed; see the deviation above.
- The className changes are the legend's conditional class, the vehicle-summary conditional class, the disclosure root's conditional class, and the Console table and column classes.

## Assumptions

1. The boot step's file name is `server/lib/uxWave5/seedMspvW5Gc.ts`, not the pre-flight's `server/lib/uxWave5/seed.ts` (LD-W5-09). I named it to match the `seedMspvW1G5` convention and to avoid a collision with other groups' Wave 5 seeds. Placement follows LD-W5-09: its own block after `runMspvW2Seeds`.
2. The investor-audience read is a helper beside `sessionAudiences` in `guidanceRoutes.ts`, called from it, rather than written inline (LD-W5-16).
3. `managed_fees.agreed_off_platform` is seeded DRAFT, not approved. LD-W5-09 says "approved", but v2.8 line 3 and LD-W5-14 say the builder refuses `approved` for partner-audience records (`build_seed.mjs:543-556`). The record is shown on the partner Fees panel and on the admin Managed fees page. Until the owner approves the release drafts, `GuidanceBlock` shows its usual unavailable text there.
4. `fees.platform.annual_vehicle.none` is not used by GC; it belongs to GB's Billing page (pre-flight line 94). I placed `fees.platform.annual_vehicle` as a `GuidanceHelp` on the vehicle Fees tab, beside the platform-carry line. GB will need `GuidanceHelp` from this branch after merge.
5. The strip reads term, signoffs, managed facts and closing through the query keys already used on the page. No new endpoint (LD-W5-11).
6. A trigger's tab value is taken from its testid prefix `spv-tab-<value>`, because Radix does not expose `value` on the DOM. All 18 shipped triggers follow that pattern.
7. Keyboard arrow navigation inside the tab list may land on a trigger hidden by the group filter, because Radix roving focus does not know about CSS hiding. The group switch and the "Fix in" buttons always select a trigger directly.
8. No back-button tab history. It is out of scope per pre-flight line 135, and `?spv=&tab=` is still read once.
9. The help card shown at the side of mockup m4 is not built as a separate card. Help is the per-literal `GuidanceHelp` control, as LD-W5-14 and the W5-C guidance line specify.
10. The legend, the vehicle summary and the collapsed disclosure children stay mounted and are hidden by a class (LD-W5-10).
11. Approving the v26.86.0 release drafts is a walkthrough item. Until then, no `GuidanceHelp` control renders, and the entity labels read as unavailable (LD-W5-14, LD-W5-16).
12. The contrast test is 3/14 failing, identical to base, until the lead's 16 → 18 update; then 13/14 (LD-W5-10).
13. I edited five `mspv_w1_g5_*` tests that belong to another group, as listed above (LD-W5-09 changes the defaults they asserted).
14. The Fees empty-state action opens the existing "Add GP fee" form by clicking the shipped `spv-fee-add-open` control inside this vehicle's tabs. No new write path.
15. Tabs stay uncontrolled because of SPV-BUG-3. This is the deviation the lead must rule on.

## What I could not do, and why

- I could not make reachability show 0 new violations without editing the lead's allowlist. The two new components inherit the existing ClosingPanel status.
- I could not run `drop:restyle:wave` against the floor file as stored, because its recorded root is another tree. I ran it against a copy with only the root changed, as described above.
- Running every client test in one vitest batch stalled at about 128% CPU for more than 10 minutes and held the shared slot, so I stopped it. Running the same files in chunks of six passed or matched base. No single file hung on its own; the stall appears to have come from the size of the batch.
