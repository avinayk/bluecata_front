# Wave 5 · GA · W5-A — admin navigation, Find a page, section overviews

Branch `w5/ga`, worktree `/home/user/workspace/build/w5_ga`, built on `5d9349a1`.
Build commit: `6eff369b` (see the last section).

## What was built, file by file

### client/src/components/AppShell.tsx (edited in place)
- `adminNav` is now `export const adminNav` and is regrouped in place into the eight LD-W5-01 groups
  (preflight `WAVE5_PREFLIGHT.md:53`): Home 2, Capavate 11, Collective 7, Consortium Partners 7,
  SPVs & vehicles 11, Legal content & rules 11, Pricing & Fees 5, Platform & security 13 = 67.
- The 53 shipped `{ href, label, icon }` lines are byte-identical (verified by sorting the entry lines of
  the base and new block: 0 removed, 14 added). Their source comments travel with them. Added: 5 hidden
  pages (`/admin/inbox`, `/admin/posts`, `/admin/pulse-symbols`, `/admin/comped-memberships`,
  `/admin/spv-launch-gate`), 6 overview entries (`/admin/sections/<s>`), 3 pricing deep links
  (`/admin/fees/vehicle-fees`, `/admin/fees/discounts-referrals`, `/admin/fees/money`).
- `NavGroup` gains an optional `key` (section key). Founder and investor groups have none and render
  exactly as before.
- `SidebarContent`, admin role only:
  - `AdminNavFind` inserted as the first child of the sidebar `<nav>` (above the groups).
  - Each section heading gets an inserted `<button>` (`aria-expanded`, `aria-label` "<title>, N pages",
    page-count badge, chevron; `data-testid="admin-nav-section-toggle-<key>"`). The existing title
    text node is untouched; the heading `div` and the `ul` only gain className tokens (`hidden` when
    collapsed — the list stays mounted). The group `div` gains `data-admin-section`.
  - Open state from `localStorage["admin.nav.open"]` via `readOpenSections` (garbage ignored, never
    throws); the section holding the current page is always open and cannot be collapsed.
  - Fee-group active rule: `isItemActive = feeNavActive(href, location, useSearch()) ?? shipped rule`.
    On `/admin/fees` exactly one fee item is lit and it follows `?tab=`.
  - Scroll container className `space-y-6` becomes `space-y-3` for admin only (collapsed headings).

### client/src/App.tsx (one inserted route block + one import)
- Before the `/admin/:rest*` catch-all: six `/admin/sections/<s>` routes and three deep-link routes,
  each wrapped in `<RequireAuth role="admin" redirectTo="/admin/login">` like the neighbours; deep
  links render `<Redirect to="/admin/fees?tab=vehicle-fees|discounts-referrals|payments" />`.
  0 lines removed from App.tsx.

### client/src/lib/adminSections.ts (new)
Section keys, overview metadata (description, related cards), status sources with their EXISTING
endpoints and summarisers (return `null` on any malformed body), per-href page metadata (purpose,
plain name, synonyms, secondary buttons, status key), `feeNavActive`, `readOpenSections` /
`writeOpenSections`, `findAdminPages`.

### client/src/components/admin/AdminNavFind.tsx (new)
Labelled search box ("Find a page"), Escape clears, polite live count, result links showing label,
plain name and section. It lists matches; it hides nothing in the sidebar. No request is made.

### client/src/pages/admin/AdminSectionOverview.tsx (new)
Cards derived from the exported `adminNav` (every entry of the section except the overview), each with
purpose, "Also called …" where a plain name exists, an Open button to the entry href, secondary
buttons (Investors "Bulk import" → `/admin/investors/import`; Partners "Referral queue" →
`/admin/consortium-applications`) and, only where LD-W5-03 names a source, a status line with
`data-source="GET <endpoint>"`. Failure or malformed body → "status unavailable", no figure.
Reads go through `apiRequest` (no `fetch(`), no new server route.

### Tests (new)
- `server/__tests__/ux_w5_a_nav_routes.test.ts` (25): 53 shipped literal list, 67 superset, group
  order and members, routes and redirects registered and guarded before the catch-all, deep links not
  in `PRICING_URLS`, every overview card / secondary href resolves to an App.tsx route, every
  adminSections href is in adminNav, status endpoints are registered server GET routes, Filing fees
  pin, no `fetch(` in the overview.
- `client/src/lib/__tests__/ux_w5_a_admin_sections.test.ts` (34): fee active rule exactly-one-lit,
  storage garbage (non-JSON, object, number, null, foreign values, throwing storage), Find-a-page
  synonyms over the real adminNav, summarisers including malformed bodies.
- `client/src/components/__tests__/ux_w5_a_admin_nav_dom.test.tsx` (25): AppShell mounted as admin —
  Find a page above the groups, all 67 links mounted, counts, collapse and persistence, garbage
  tolerated, current section always open, exactly one lit item on `/admin/fees` with and without each
  tab, synonyms in the DOM, Escape, focusable controls, founder sidebar unchanged.
- `client/src/pages/admin/__tests__/ux_w5_a_section_overview_dom.test.tsx` (15): each of the six
  overviews, secondary buttons, Collective coverage incl. Waitlist, related cards, status lines with
  `data-source`, reject and malformed → "status unavailable" and no figure, no request where no source.

## Test and gate results (outputs under `gates/`)

| Check | Result |
|---|---|
| tsc (`tsc_base_5d9349a1.txt`, `tsc_after_final.txt`) | 713 errors before, 713 after; 0 in any touched or new file. The only textual diffs vs base are union-member order in two untouched investor files. |
| ux_w5_a_* (99 tests) | all pass (`vitest_pins_batch.txt`, `vitest_ux_w5_a_*`) |
| Named pins | `adminSidebarRouteCoverage` pass. `wave131_one_pricing_console` 2 fails, `v25_collective_admin_pages` 2 fails, `mspv_w4_lead_integration` 2 fails — the same tests fail identically on base `5d9349a1` (`vitest_pins_BASE_5d9349a1.txt`); none concern the nav, the deep links or Filing fees. |
| Wider pin set: 114 files (every test naming adminNav, AppShell or App.tsx) | 44 failing test names in the batch vs 43 on base; the extra one (`WAVE 210 §D` LegalFooterLinks href) is a cross-file location leak in the single-thread batch — run alone it passes and the file matches base (`vitest_w210_alone.txt`). The 39 files run one by one: 4 files fail, with identical failing test names on base (`vitest_pins_rest_*`). Net new failures: 0. |
| silent-drop guard `--floor guard_floor_ee76875b.json` | WAVE FLOOR OK — 0 ids gone, 0 per-class decreases, 0 per-file decreases. The baseline section's SILENT DROP (derive-pps, /collective/companies/:id, PartnerFundDetail, TermSheet surface) names nothing GA touched; App.tsx has 0 removed lines. Exit 1 from that historical section. |
| drop:restyle:wave | Floor JSON's `root` is the main checkout, so the script refuses a different tree. Re-rooted copy used (`restyle_wave_pre_ee76875b_rooted_ga.json`; ee76875b..5d9349a1 changes one generated `.ts` file under client/src, no JSX). Wave delta: 0 bare drops, 0 per-file count decreases, 5 PAIRED changes in AppShell.tsx/App.tsx (see below). The gate's FAIL comes from 4 dead controls in IfHeader.tsx and AdminPartnerBillingOps.tsx, which fail identically on base (`drop_restyle_wave_BASE_5d9349a1.txt`). No touched file loses a styled element. |
| reachability | 97 violations, byte-identical list to base (`reachability_BASE_5d9349a1.txt`); none in touched files. |
| lint:prohibition-fence | 6 findings, identical to base; none in touched files. |
| sacred | SACRED OK 48/48. |

### Insertion register lines (guard)
```
INSERTION REGISTER (LD-W5-18): 1 container order record(s) lengthened by insertion
  INSERTED  panels  client/src/components/AppShell.tsx  |  nav  |  data-testid=sidebar-nav  |  div|div  ->  {expr}|div|div
```

### Restyle paired changes (not removals)
```
DROPPED  exprChild  AppShell.tsx  div  9ff551a2fa25   [paired]   group div: data-admin-section added, map body now a block
DROPPED  exprChild  AppShell.tsx  ul   7ea99a18a7bf   [paired]   ul className gains the collapsed token
DROPPED  elementInventory  App.tsx  Redirect 11-20   [paired]   ordinals shift: three Redirects inserted earlier in the file
DROPPED  elementInventory  AppShell.tsx  ChevronDown 1   [paired] ordinal shift: inserted chevron precedes the shipped one
DROPPED  elementInventory  AppShell.tsx  button 5   [paired]     ordinal shift: inserted toggle buttons
```

## Assumptions (with pre-flight line)
1. Overview entry labels are "Capavate overview", "Collective overview", "Consortium Partners overview",
   "SPVs & vehicles overview", "Legal content & rules overview", "Platform & security overview"; each is
   the first entry of its group (LD-W5-01, `:53`, names "overview" without a label).
2. With no saved preference, only the section holding the current page is open; Home is collapsible
   too (mockup m7 shows every heading with a count and only the current section open). The heading
   count is the number of entries including the overview (mockup counts exclude it).
3. Find a page lists matching pages under the box instead of filtering the groups, so nothing in the
   sidebar is hidden (U3; "nothing dropped/hidden silently").
4. The lifecycle strip shown in the overview mockups is not built (not in LD-W5-02/03).
5. Related cards on overviews (Capavate and Collective → Pricing & Payments; Partners → Vehicle (SPV)
   fees, Discount codes & referrals; SPVs → Filing fees, Vehicle (SPV) fees, Jurisdictions, Templates,
   Filing rules). The Discount codes status line therefore shows on the Partners overview's related card.
6. Filing fees (Pricing & Fees) and Filing rules (Legal) are not adjacent because LD-W5-01 (`:53`) puts
   them in different groups; the w4 pin only checks Filing fees comes after Filing rules, and it does.
7. "Pending" = `submitted` + `reviewing` for Collective applications and `submitted` + `under_review`
   for Consortium applications (LD-W5-03 `:55` says "pending counts").
8. LD-W5-03 says a failed read shows "status unavailable"; the pre-flight test line (`:83`) says
   "status line absent on endpoint failure". Built: the text "status unavailable" and no figure; the
   figure-bearing element (`admin-section-status-<slug>`) is absent.
9. The `vehicle-fees` and `discounts-referrals` tabs are GB's (LD-W5-04). Until GB merges, those two
   redirects land on `/admin/fees` with an unknown tab, which the console resolves to its default tab (`AdminFeesConsolidated.tsx:5181`); the sidebar still lights the deep-link item for that `?tab=`.
10. Plain names are shown as "Also called …" on cards and in Find a page results; no shipped label
    changed.
11. Deep links are not in `PRICING_URLS` (`:53`); wave131 is unchanged.
12. The restyle floor was re-rooted to this worktree (see gates); the original file is untouched.
13. Report path: root asked for `mspv/evidence/wave5/ga/REPORT.md`; the pre-flight (`:77`) mentions
    `mspv/reports/wave5/<group>_report.md`. Written at root's path only.

## What could not be done
- Pre-existing red on base (tsc 713, the guard baseline section, restyle dead controls, reachability,
  fence and the pin failures listed above) is outside GA scope and left as found.
- A base worktree was created at `/home/user/workspace/build/w5_ga_base` (detached at 5d9349a1) only
  to produce the base comparisons; it can be removed with `git worktree remove`.

## Commit
Build commit: `6eff369b2b1bbf103bedbb075cd53dae82fc8330` (all code, tests and gate outputs). This report line is added by the follow-up commit on `w5/ga` whose hash is given to /root.
