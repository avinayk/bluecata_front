# Group GA report: founder and company fixes (release v26.87.0)

Worktree `build/w6_ga`, branch `w6/ga`, base commit `5b30e575` (pre-flight version 1.3). The contract is `mspv/preflight/wave6/WAVE6_PREFLIGHT.md` section 3.1 (lines 95 to 112), the locked decisions LD-W6-02 to LD-W6-21 (lines 54 to 73), section 6 (lines 178 to 190) and `mspv/preflight/wave6/findings/GA_founder_company.md`. The lead's later rulings (CAP-24 close-status expressions, AM-W6-08, AM-W6-09) are noted where they apply.

The final commit hash is given in the message to the lead, because a commit cannot contain its own hash. The last code commit is `0700eafe`, and this report is committed on top of it.

## Commits (oldest first)

| Commit | Item |
|---|---|
| 89bdd7a7 | CAP-01 (a): strict M&A readiness read from the stored profile |
| 792ca3dd | CAP-05: the readiness card states the server's answer |
| f5003847 | CAP-01 (b): stale active company signal and one-time client recovery |
| 2b50b034 | W6-NEW-01: leave an archived active company |
| 48820585 | CAP-08 and CAP-26 bullet 3: the plan page names the company |
| d062f40a | CAP-02, CAP-18, CAP-12: activity for one company; honest loading lines |
| 4536970a | CAP-04: an empty book does not block the subscribed total |
| 0152f2d9 | CAP-03: converted SAFE and note rows show the recorded principal |
| 77f9ec44 | CAP-13 and CAP-14: journey load error; Formation time-to-close |
| bc5b89e4 | CAP-24 server: no closed-on date in the future |
| a5cb9aa1 | CAP-16 and CAP-24 Rounds page |
| 1b27ab4e | Formatting, founder dashboard |
| 64b6d369 | Formatting, round detail (`recordedTargetAmount`) |
| 3aa92696 | PIN MOVES (lead to review) |
| 7811a596 | Formatting, cap table price and issue date |
| 350b6ba1 | CAP-17 sidebar density and scroll cue |
| 2d59b51c | CAP-28: remove `server/multiCompanyStore.ts.prev` |
| 1ff79e1f | CAP-01 (b) test typing fix |
| d44cfbaf | CAP-13 error box as a card-styled div |
| 0700eafe | CAP-17: scroll cue covers use the sidebar's real colour |

## What was built, file by file

Server
- `server/lib/wave6/maReadinessRoute.ts` (new): `registerMaReadinessRoute(app)` for `GET /api/companies/:id/ma-readiness`. It is registered before the old handler and reads the stored profile strictly (CAP-01 a, pre-flight line 99). A deleted company answers 404 and no made-up history is returned.
- `server/multiCompanyStore.ts`: the `stale` field on the active-company resolver, following LD-W6-02 (line 101). It reads the stale company's name and is `null` when the row is gone.
- `server/middleware/archiveCheck.ts` and `server/lib/workspaceArchiveStore.ts`: an exemption for the activate path with a comment, and a switch away from an archived active company (W6-NEW-01, LD-W6-12, line 103).
- `server/routes.ts`: the activity handler is scoped to one company (CAP-02 and CAP-18, LD-W6-21, line 104) with the pinned identifiers kept. The CAP-24 callers now pass `closedOnIso`.
- `server/lib/capTableSecuritiesDisplaySource.ts`: the converted principal comes from the attached conversion facts (CAP-03, LD-W6-17, line 106).
- `shared/roundClose.ts`: new `closedOnIso(win, nowMs)` (LD-W6-19, line 110).
- `server/lib/roundCloseEnforcement.ts` (lines 354, 385 and 398) and `server/yourDecisionStore.ts` (lines 1669 and 1670): use `closedOnIso`.
- `server/multiCompanyStore.ts.prev`: deleted (CAP-28, line 112).

Client
- `client/src/components/MnaReadinessCard.tsx`: CAP-05, with `deltaPct?: number`, chips only for numbers, and the empty trend line "No trend is on record." (LD-W6-05).
- `client/src/lib/queryClient.ts` and `client/src/lib/useActiveCompany.ts`: a one-time recovery from a stale active company (CAP-01 b).
- `client/src/components/ArchivedWorkspaceBanner.tsx`: an inserted switch control (W6-NEW-01).
- `client/src/pages/founder/Subscribe.tsx`: an inserted company notice under the h1 (CAP-08, LD-W6-03).
- `client/src/pages/founder/Dashboard.tsx`:
  - CAP-18 guard and CAP-12 copy edit.
  - Formatting: digit grouping of the round target, a space before the goal note, and the header description built from non-empty parts.
- `client/src/lib/money/companyMoneyOnRecord.ts`: CAP-04 (LD-W6-18).
- `client/src/components/CapitalizationJourney.tsx`:
  - CAP-13: the securities read throws, and an error box is inserted after the loading block.
  - CAP-14: Formation is excluded from time-to-close, with a sibling line reading "Does not apply to a Formation round".
- `client/src/pages/founder/Rounds.tsx`:
  - CAP-16 round type labels.
  - Valuation cap and discount cells for SAFE and note rounds.
  - A closed-on date for closed rounds, shown in a sibling span. The original Target close span is hidden by class only and stays mounted.
- `client/src/pages/founder/RoundDetail.tsx`: the `recordedTargetAmount` digit grouping (the twin of the dashboard change).
- `client/src/lib/captable/displayTruth.ts` and `client/src/pages/founder/CapTable.tsx`: `unitPriceDisplayText` and `issueDateDisplayText`.
- `client/src/components/AppShell.tsx`, `client/src/styles/wave6-sidebar.css` (new) and `client/src/index.css` (one import after line 99): CAP-17 (LD-W6-20).

Tests (new unless marked)
- Server: `w6_ma_readiness_route` (9), `w6_ga_active_company_stale`, `w6_ga_archive_active_company_switch`, `w6_ga_activity_company_scope` (7), `w6_ga_round_closed_date` (7), and the shared helper `w6_ga_world.ts`.
- Additions to existing files: `w116_company_money_and_denominators` (3 added), `rl2781_converted_captable_display` and `wave43_roundClose` (3 added). The e2e file `v25_45_r2_archive_bypass_all_routes_e2e.mjs` gained an activate case.
- Client: `w6_ga_mna_readiness_card` (4), `w6_ga_stale_active_company` (5), `w6_ga_archived_banner_switch`, `w6_subscribe_company_notice` (3), `w6_ga_founder_dashboard` (7), `w6_ga_journey_load_error_and_formation` (3), `w6_ga_rounds_page` (5), `w6_ga_round_detail_target` (3), `w6_ga_display_text` (8), `w6_ga_captable_price_and_date` (2) and `w6_ga_sidebar_scroll_cue` (3).

## Expression changes (old to new)

Dashboard
- CAP-18 guard: `(activity.data?.length ?? 0) === 0` → `activity.isSuccess && activity.data.length === 0`.
- Description at line 627:
  - Old: `` `${company?.role ?? "founder"} · ${company?.sector ?? ""} · ${company?.hq ?? ""}` ``
  - New: `[company?.role ?? "founder", company?.sector, company?.hq].filter((s) => typeof s === "string" && s.trim() !== "").join(" · ")`
- Round card target: the recorded target is digit-grouped without rounding. A `{" "}` is inserted before the goal span.

RoundDetail (lines 130 to 137)
- The recorded target goes through `recordedTargetAmount` and is digit-grouped without rounding. The name was corrected with the lead's agreement.

CapitalizationJourney
- Securities read: `if (!r.ok) return [] as ApiSecurity[];` → `throw new Error("securities read failed")`.
- Guard at line 1100: `&& r.type !== "foundation"` is added.

Rounds page
- Line 483: `{TYPE_LABEL[r.type] ?? r.type}` → `{roundTypeLabel(r.type)}`.
- The Target close span gets a hidden class when the round is closed (`CLOSED_STATES`).

CapTable
- Line 2029: `{unitPriceText(orig)}` → `{unitPriceDisplayText(orig)}`.
- Line 2025: `sourceTermText(orig, "issueDate")` → `issueDateDisplayText(orig)`.

CAP-24 server
- Close-status expressions, as agreed with the lead:
  - `closedAt: resolved.closed ? closedOnIso(resolved.win, nowMs) : resolved.win.deadlineIso`
  - `statement: resolved.closed ? roundClosedStatement(closedOnIso(resolved.win, nowMs)) : null`
- Open rounds keep the planned date ("Open until <date>").
- `server/yourDecisionStore.ts` lines 1669 and 1670: `resolvedWin?.deadlineIso ?? null` → `resolvedWin ? closedOnIso(resolvedWin, Date.now()) : null`, for both the message and `closedAt` (LD-W6-19).

AppShell, non-admin branch only (admin classes unchanged)
- `"space-y-6"` → `"space-y-4 sidebar-scroll-cue"`.
- Title `mb-2` → `${isAdmin ? "mb-2" : "mb-1"}`.
- Item `py-2` → `${isAdmin ? "py-2" : "py-1.5"}`.

## Copy edits (old to new)

- CAP-12 (pre-flight line 107, authorised again by AM-W6-09): "Inbound initiatives have not loaded. Check your connection." → "Loading inbound initiatives…". The guard floor's single GONE copy finding is this edit (`guard_floor.log` line 1624). The old sentence is not kept mounted, as the lead instructed.

## Non-JSX removals

- `client/src/lib/queryClient.ts`: `tryRecoverFromCompanyNotFound` is replaced by `tryRecoverFromStaleActiveCompany` (CAP-01 b).
- `server/multiCompanyStore.ts.prev`: deleted (CAP-28). `FILE_SHA256SUMS.txt:2411` and `INSTALL_RECEIPT.json:2642` still list it, because the packager regenerates them. `G0_MANIFEST` is untouched.

## Pin moves (commit 3aa92696, lead to review)

- `slide13c_s4d_target_wording.test.tsx`:
  - Lines 136, 139, 152 and 190: "250000" → "250,000".
  - Line 167: template `${target}` → `${target.toLocaleString("en-US")}`.
- `w247_soft_circle_exclusion_disclosure.test.tsx` (AM-W6-08):
  - Line 264: "600000 (USD on record)" → "600,000 (USD on record)".
  - Line 334: "1000000 (USD on record)" → "1,000,000 (USD on record)".

## Gates (logs in `gates/`)

| Gate | Result |
|---|---|
| tsc delta | Baseline 713 errors, candidate 709; 0 added in changed files; exit 0 |
| Guard floor | WAVE FLOOR VIOLATION, exit 1, from one finding: the authorised CAP-12 GONE copy line. Insertion register: 0 records. The baseline section's SILENT DROP (GET /api/rounds/derive-pps) is historical and not from this group. |
| Restyle wave | The original floor refuses a different tree, so a re-rooted copy was used (`restyle_wave_pre_35ba09d8_rooted_ga.json`; the original is untouched). 0 bare changes, 20 paired changes, 0 per-file decreases. It reports FAIL only for 4 dead controls that were already there (IfHeader.tsx lines 98, 138 and 145; AdminPartnerBillingOps.tsx line 616). |
| Reachability | Exit 1. The one GA-touched file named is RoundDetail.tsx (the Check-in Button). That JSX was already there; GA changed only a helper. |
| lint:prohibition-fence | Exit 1. The 4 new pairs are in marketing and partner files; none was touched by GA. |
| lint:internal-language-fence | Exit 1: 63 violations in 28 files, none in a file GA changed outside tests. |
| lint:date-only-render-fence | Exit 1: 9 findings in 8 files, none in a file GA changed. |
| sacred | Exit 0; no sacred file was edited. |
| migration:chain | FAIL from 0040 screening_attendees (0000 pinned), which was already there. GA added no migration. |
| guard:snapshot:verify | Exit 1. `.g0-snapshot/G0_MANIFEST.sha256.hash` is missing because the baseline snapshot is absent in every checkout (pre-flight line 27). |

Targeted tests, all passing:
- `w6_ga_rounds_page` 5, `w6_ga_founder_dashboard` 7 and `w116_founder_dashboard_money_truth` 12.
- s4d 8, w247 6, `rl2779_w2` 29 and `slide13c_c1c_page_exports` 44.
- `ux_w5_a_admin_nav_dom` 25, `wishlist_shell_coverage` 27 and `s1_workspace_logo` 7.
- `w6_ga_journey` 3, `w6_ga_stale_active_company` 5 and `w6_ga_sidebar_scroll_cue` 3 (rerun after the last CSS change).
- e2e `v25_45_r2` 9, including the activate case (status 200).
- `w6_ma_readiness_route` 9, the M&A readiness card 4, archive 6 and 2, subscribe 3, activity scope 7, the w116 company-money additions 3, rl2781, the `wave43_roundClose` additions 3 and `w6_ga_round_closed_date` 7.

The Rounds pin batch of 30 files had 23 failures. They were identical with and without the GA Rounds changes (the diff was empty), and every one also fails at the base:
- w58f, w58cd A1e, w101 and w75.
- w84 D2 and D5, w343, w121 F3-01 and sprint19 defect 19.
- wave165, w83 I2.2 (the `pastTargetCloseNotice` count is 2 at the base too), v25_53 (3), v26_group_b B-509 and wave193 C1C.

Other base-stale failures seen:
- wave131 (2), v25_C006 (1), nb_b (1), wave55_r6 (2), wave7_handler (4) and v23_9 (5).
- s4d_ten_reader_matrix (1), c1c_securities_provenance_http (2), s4d_journey_captable_mounted (3), w90_version and wave43_r7 (7).
- v26_group_b enriched, and v14_tenant_scoping (ENOENT).

## Insertion register

The guard floor recorded 0 insertion records. Every JSX change GA made is an insertion of a sibling, a class change or a named expression change, as listed above. The CAP-13 error box is a card-styled div (`mb-6 rounded-xl border bg-card border-card-border text-card-foreground shadow-sm p-6`) rather than a Card or CardContent. This keeps the journey Card at ordinal 2, and the lead accepted it (AM-W6-09).

## Screenshots

These are in `screenshots/`: `founder_sidebar_1440x900.png`, `investor_sidebar_1440x900.png` and `shots.mjs`.
- Founder: the list fits (scroll height 699 equals client height 699), so no shade shows.
- Investor: the list overflows (796 against 699), so a soft shade shows at the bottom edge only.

The first set of shots showed light bands on the founder side. The cue covers used `hsl(var(--sidebar))` (#1C2C4A), but the ledger stylesheets paint the rail `var(--cv-color-navy)` (#041E41). Commit 0700eafe makes the covers follow the same selectors that paint the rail.

## Assumptions

1. CAP-01 (a), line 99: a company counts as deleted when `deleted_at IS NULL` is false.
2. CAP-01 (b), LD-W6-02 line 54: the stale company's name is read even when the company is soft-deleted, and is null only when the row is gone.
3. W6-NEW-01, LD-W6-12 line 64:
   - The active company is `user_prefs.active_tenant_id`, falling back to `getActiveCompanyId`.
   - The company to switch to is chosen by `joined_at` order.
   - `/companies/new` stays exempt.
4. CAP-08, LD-W6-03 line 55: the Free plan label is "Founder Free". The annual line is suppressed on Free, and the notice shows only when a company name is found.
5. CAP-02, LD-W6-21 line 73:
   - The active company is used only when the caller owns it.
   - The legacy seed merge is unchanged.
   - An admin with `companyId` gets that company's tenant rows only.
   - With no company, the loading line shows.
6. CAP-16, line 110: closed means `CLOSED_STATES` (closed, closed_funded, closed_aborted, funded). Whether the close date has passed uses `resolveCloseWindow`.
7. CAP-24, LD-W6-19 line 71: `roundClosedBody` uses `Date.now()`.
8. The RoundDetail helper is named `recordedTargetAmount`, a name correction agreed with the lead.
9. Formatting, line 111:
   - `unitPriceDisplayText` leaves a value with no fraction unpadded (for example "3").
   - `issueDateDisplayText` passes datetime strings through unchanged and formats only valid calendar dates.
10. CAP-17, LD-W6-20 line 72 and A-W6-08: the scroll cue is CSS only. The cover colour follows the rail's ground rules in `ledger-founder.css` (line 635) and `ledger-investor.css` (line 266).
11. The restyle floor was re-rooted to the worktree, the same method as Wave 5.
12. Screenshots came from a dev server on port 5711 with a copy of the demo database (`AIRWALLEX_MODE=test`), logging in through `POST /api/auth/login`. The server has been stopped and the copy deleted.

## What could not be done

- The guard floor, reachability, the three lint fences, migration:chain and guard:snapshot:verify cannot exit 0 on this tree. Each failure is either the authorised CAP-12 finding or something already present at the base (details above).
- The items the pre-flight defers (lines 193 to 199) were not built, as locked.
