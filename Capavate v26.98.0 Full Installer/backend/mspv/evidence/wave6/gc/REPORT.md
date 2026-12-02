# Wave 6, group GC: build report

Branch `w6/gc`, worktree `/home/user/workspace/build/w6_gc`, base `5b30e575` (Phase 0), contract `mspv/preflight/wave6/WAVE6_PREFLIGHT.md` v1.3 section 3.3 (:147-166), findings `mspv/preflight/wave6/findings/GC_guidance_partners_v2.md`.

## Commits

| Hash | Item |
|---|---|
| 65d1c7ec | G-01 part 1: release list read, uncapped release drafts, approval card lists releases and approver state |
| 0fe407d3 | G-01 part 2 (with ADM-04 CP and CP-13 folded in): structural guidance fallbacks and the fence lint |
| c022f299 | CAP-25: collapse repeated unavailable sentences in four containers |
| 7b479e18 | ADM-03 CP: partner P&L reads the engine fee currency and never labels unrecorded money USD |
| 51e42a92 | CP-03: Relationship Map portfolio tile counts the portfolio page's own durable candidates |
| 2fbab25c | ADM-02 CP: roster read failure shows counts as unavailable, with Retry |
| b0251d73 | CP-04: partner file View disabled with a stated reason when no stored copy exists |
| 167c02d4 | CP-05: partner Messages empty state speaks to a partner |
| 70c42364 | CP-07: tax form starts with no country or form preselected |
| bf727419 | CP-09: capability summary names the partner type in words |
| b27700d6 | PIN MOVES (lead to review) |
| (this commit) | REPORT.md and gate logs |

64 files changed, 2189 insertions, 175 deletions (before this report commit).

## File-by-file build

### G-01 part 1 (pre-flight :153)
- `server/lib/guidanceStore.ts`: `listReleaseDrafts` no longer capped; new `listPendingReleases()` (draft records with `source_ref LIKE 'release/%'`, tag parsed with the slash-delimited pattern) and `compareReleaseTags`.
- `server/guidanceRoutes.ts`: the release endpoint answers with the list of pending releases when no tag is given.
- `client/src/components/admin/ReleaseApprovalCard.tsx`: lists pending releases from the server; approver state shown; the approve button is disabled for a non-approver.
- `client/src/pages/admin/Guidance.tsx`: anchor span `guidance-approvers` inserted and one invalidate line.
- Tests: `server/__tests__/w6_gc_g01_release_list.test.ts` (4), `client/src/components/admin/__tests__/w6_gc_release_approval_card.test.tsx` (4).

### G-01 part 2, ADM-04 CP, CP-13 (pre-flight :154, :163, :149)
- `client/src/lib/guidance.ts`: optional `fallback` parameter (loading with a fallback shows it; absent record with a fallback shows it; an approved record always wins; title-to-body precedence unchanged); header comment amended. Shims pass `fallback` through.
- Fallbacks added at 87 rows / 82 sites in the must-do files from the findings table, including `Console.tsx:298` and `Schedulers.tsx:115` (ADM-04 CP, sentence from `0298:366`) and the CP-13 sites (`PartnerLearningFirstVehicle.tsx:17`, `pages/partner/ReviewQueue.tsx:18`, `LearningPathView.tsx:40, 54, 61`, `VerificationProviderCard.tsx`).
- `COVERAGE_FALLBACK` (Templates.tsx), `KIND_FALLBACK` (ReviewQueueList.tsx), `EVENT_TYPE_FALLBACK` (VehicleEvents.tsx), learning path and step fallbacks (LearningPathView.tsx). `TemplateFrame` prop `titleFallback` is now required (4 callers updated).
- New lint `scripts/lint/guidanceStructuralFallback.ts` with scope `scripts/lint/guidance_structural_fallback_scope.json`; package.json scripts `lint:guidance-structural-fallback` and `lint:guidance-structural-fallback:selftest`.
- Tests: `server/__tests__/w6_guidance_structural_fallback_lint.test.ts` (13), `client/src/lib/__tests__/w6_guidance_fallback.test.tsx` (6), `client/src/pages/admin/__tests__/w6_gc_guidance_structural_dom.test.tsx` (9).

### CAP-25 (pre-flight :155)
- New `client/src/components/guidance/CollapseUnavailableRuns.tsx`, inserted as first child in `MembershipNoticeBanner.tsx`, `Banking.tsx`, `Attestations.tsx`, `LpBallot.tsx`.
- `MembershipNoticeBanner` `text()` gains `fallback?`; renew link "Renew now", dismiss button "Hide until tomorrow".
- Test: `w6_gc_collapse_unavailable_runs.test.tsx` (9).

### ADM-03 CP (pre-flight :156)
- `server/lib/partnerFeeAdminRoutes.ts`: both currency expressions become `COALESCE(pbe.currency, s.deployment_fee_currency, e.deployment_fee_currency)`; inserted `CASE WHEN pbe.entry_kind = 'spv_deployment_fee' THEN e.currency ELSE NULL END AS fundedCurrency`; import and `ensureWave152PricingSchema(rawDb());` after the `ensureAnnualVehicleFeeSchema` line (ruling AM-W6-05, an inserted line outside the pre-flight text).
- `client/src/pages/admin/PartnerPL.tsx`: types gain `currency`, `fundedCurrency?`, `unrecordedCurrencyMinor?`; new `rowMoney`; totals scope sentence rewritten; inserted paragraph `text-pl-unrecorded`.
- Tests: `server/__tests__/w6_gc_partner_pl_engine_currency.test.ts` (4, including the route answering 200 on a database where the installer had not run), `client/src/pages/admin/__tests__/w6_gc_partner_pl_currency_dom.test.tsx` (6).

### CP-03 (pre-flight :157)
- `server/partnerRelationshipSurfaceCounts.ts`: portfolio reader is `Array.from(readDurablePartnerCompanyCandidates(partnerId)).filter((id) => wave230CompanyVisible(hidden, id))`; three comment blocks corrected.
- Test: `server/__tests__/w6_gc_relationship_portfolio_count_parity.test.ts` (2).

### ADM-02 CP (pre-flight :158)
- `client/src/pages/admin/Partners.tsx`: destructures `refetch`; two count expressions; Retry button inserted in the error paragraph; classification branch for an unreadable roster.
- Test: `w6_gc_partners_roster_unavailable_dom.test.tsx` (1).

### CP-04 (pre-flight :159)
- `client/src/pages/partner/PartnerFiles.tsx`: `disabled={f.hasBytes === false}`, disabled class variants, `aria-describedby` and a new reason span after the "metadata only" span. `onClick={() => viewFile(f.id)}` byte-identical.
- Test: `w6_gc_partner_files_view_disabled_dom.test.tsx` (1).

### CP-05 (pre-flight :160)
- `client/src/components/comms/MessagesPage.tsx`: prop `emptyStateAudience?: "partner"` and a first branch in the empty-state ternary. `PartnerMessages.tsx` passes `emptyStateAudience="partner"` (role stays "investor").
- Test: `w6_gc_messages_partner_empty_state_dom.test.tsx` (3).

### CP-07 (pre-flight :161)
- `client/src/pages/partner/PartnerTaxForm.tsx`: empty initial form type and country; placeholder "Select form"; submit disabled without a form type; reason paragraph `text-taxform-submit-needs`.
- Test: `w6_gc_taxform_no_preselected_form_dom.test.tsx` (2).

### CP-09 (pre-flight :162)
- `client/src/pages/partner/PartnerManagedFounders.tsx`: partner type shown as a label; import from `@shared/partnerOrganisationType`.
- Test: `w6_gc_capability_partner_type_label_dom.test.tsx` (3).

### ADM-01 CP (pre-flight :164)
No code, as the pre-flight says. Host-log request for the operator: proxy upstream errors, process restarts and event-loop lag for 2026-11-12 13:35 to 14:15 UTC. The unpaginated reads, including the `1 + 4N` loop in `GET /api/admin/partners/metrics/funnel` (`adminPartnerLifecycleRoutes.ts:174-241`), are left for pagination item 7.1.

## Expression and copy changes (old → new)

- ReleaseApprovalCard.tsx :41, :55: `{RELEASE_TAG}` → `{tag}`; `disabled` gains `|| !actorIsApprover`; mutation body → `{ tag, confirmation: typed, reason }`.
- guidance call sites (82 sites): `useGuidance(key)` / shim calls gain a fallback argument holding the seeded wording (full list in commit 0fe407d3 and the lint scope file).
- MembershipNoticeBanner: `text(key)` → `text(key, "Renew now")` and `text(key, "Hide until tomorrow")`.
- partnerFeeAdminRoutes.ts: both `COALESCE(...)` currency expressions → `COALESCE(pbe.currency, s.deployment_fee_currency, e.deployment_fee_currency)`; `COALESCE(s.name, e.name) AS spvName` → same with a trailing comma, followed by the inserted `fundedCurrency` CASE.
- PartnerPL.tsx:
  - `fmtMoney(minor, currency = "USD")` → `fmtMoney(minor, currency: string)`.
  - Funded cell `fmtMoney(e.amountFundedMinor)` → `rowMoney(e.amountFundedMinor, e.fundedCurrency ?? null)`; commission cell `fmtMoney(e.commissionMinor)` → `rowMoney(e.commissionMinor, e.currency)`. `rowMoney` shows "—" with no amount, "Not on record" with an amount and no currency.
  - Note " N of them is/are not linked to an SPV, so no currency is recorded against it/them and it is/they are reported in USD, this platform's default." → " {k} of them is/are recorded without a currency and is/are not added to any total."
  - Single-currency sentence "All three totals cover every one of the {n} entries below and are stated in {CCY}.{note}" → "The totals are stated in {CCY} and cover {n−k} of the {n} entries below.{note}".
  - New all-unrecorded sentence: "None of the {n} entries below has a recorded currency, so no total is shown."
  - Inserted paragraph: "Recorded without a currency: {all} minor units ({pending} pending, {paid} paid). They are not converted and not added to any total."
- Partners.tsx: `Partners ({data?.total ?? 0})` → `Partners ({error ? "unavailable" : data?.total ?? 0})`; `Classification ({partners.length})` → `Classification ({error ? "unavailable" : partners.length})`; error paragraph className gains `flex items-center gap-3`; new classification branch "The partner roster could not be read, so no classification is shown."
- PartnerFiles.tsx: View button className gains `disabled:opacity-50 disabled:cursor-not-allowed disabled:no-underline`.
- MessagesPage.tsx: new first branch "Use New message to start a conversation with someone you work with, or reply when they write to you."
- PartnerTaxForm.tsx: `formType: "W-9", jurisdiction: "US"` → `formType: "", jurisdiction: ""`; form-type `SelectValue` gains `placeholder="Select form"`; `disabled` gains `|| !form.formType`; new reason "Choose a country and a form type to submit."
- PartnerManagedFounders.tsx :908: `{capability.partnerType ?? "unclassified"}` → `{isPartnerOrganisationType(capability.partnerType) ? partnerOrganisationTypeLabel(capability.partnerType) : humanizeMachineKey(capability.partnerType, "Not classified")}`.

## Non-JSX removals
- `export const RELEASE_TAG` removed from ReleaseApprovalCard.tsx (replaced by the server list; no other importer).
- `listPortfolioCompanies` import removed from `server/partnerRelationshipSurfaceCounts.ts` (no longer read after CP-03).
- The PartnerPL "reported in USD, this platform's default" note (listed above as a copy change).

## Pin moves (commit b27700d6)
- `AdminForms.test.tsx`: list mock line added.
- `wave55_r6_honest_refusal_sites.test.ts:100`: new `fmtMoney` signature.
- `nb_a_relationship_breakdown_http.test.ts`: :232 2→3; :284 expected set built from `GET /api/partner/me/portfolio` after asserting 200; :318 2→3; :317 unchanged.
- `nb_b_managed_founders_residual.test.ts`: `EXPECTED_RESIDUAL` drops 2 entries; :74 6→4; comment list; test title "six"→"four".

## Tests
- Combined run of every test I wrote or changed (18 files): 105 passed, 2 failed (`gates/tests_all.log`). Both failures are in `wave55_r6_honest_refusal_sites.test.ts` and concern `founder/CapTable.tsx`, which I did not touch; they fail the same way at the base.
- Pins run individually, all green: w345 (11), ux_w5_b (6), w180 (19), pp2669_b6 (3), nb_a (10), cp2775_w2 (17), cp2775_w4 (9), wave19_fe11 (34), PartnerMessages.newDm (5), w190 (11), w288 (14), w135 (41), w126 (24), w102 (20), nb_b (3), w124 (7), createEngagement (21), wf_2a (6), nb_b_names_rendered (6).
- Failures present at the base and not caused by this group: w117 (14: 13 missing pre-wave copies plus AdminPlatformFees `platform_fees`; the PartnerPL check passes), wave7_handler_expression_stability (4, no G-0 snapshot), mspv_w2_lead_integration (1), wave131 (2), v25_C006 (1).

## Gates (logs under `gates/`)

| Gate | Result |
|---|---|
| tsc delta (`tsc_delta.txt`) | baseline 713, candidate 713, added_in_changed_files=0 (20 added and 20 removed are path-elision noise in unchanged files) |
| guard with floor (`guard.log`) | WAVE FLOOR OK: 0 ids gone, 0 per-class decreases, 0 per-file decreases. Exit 1 comes from the stored-baseline diff (696 historical items, none in my diff) |
| restyle wave (`restyle_wave.log`) | Exit 1, also exit 1 at the base. See below |
| reachability (`reachability.log`) | Exit 1; 99 violations and 1 stale allowlist entry, identical to the base (`base_reachability.log`). The new CollapseUnavailableRuns is reachable |
| lint:prohibition-fence | Exit 1; 6 findings identical to the base, none in my files |
| lint:internal-language-fence | Exit 1; 63 violations identical to the base apart from two line-number shifts (VehicleEvents.tsx 64→74, Banking.tsx 33→34) |
| lint:date-only-render-fence | Exit 1; 9 violations identical to the base apart from ReviewQueueList.tsx 166→174 |
| sacred | SACRED OK, 48/48 |
| migration:chain | RESULT FAIL, identical to the base (pinned 0040 and 0000, one index warning); chain still ends at 0304; no migration added |
| lint:guidance-structural-fallback | FENCE OK: 86 in-scope sites, all with a fallback; 202 out-of-scope counted |
| lint:guidance-structural-fallback:selftest | SELFTEST OK, 9 planted cases |

Base comparisons were run on an exported copy of `5b30e575` (`git archive`, no worktree registered, deleted afterwards); their logs are saved as `gates/base_*.log`.

### Guard insertion register
```
INSERTED  panels  client/src/components/admin/ReleaseApprovalCard.tsx  |  CardContent  |  at=ReleaseApprovalCard:Card#1  |  GuidanceBlock|p|form|{expr}|{expr}  ->  GuidanceBlock|ul|{expr}|{expr}|{expr}|p|form|{expr}|{expr}
INSERTED  panels  client/src/pages/admin/Guidance.tsx  |  Card  |  data-testid=card-guidance-approvers  |  CardHeader|CardContent  ->  span|CardHeader|CardContent
INSERTED  panels  client/src/pages/investor/Attestations.tsx  |  CardContent  |  at=ItemCard:Card#1  |  p|p|{expr}|{expr}|div|p|{expr}  ->  CollapseUnavailableRuns|p|p|{expr}|{expr}|div|p|{expr}
WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s), relative to the floor emitted at 2026-11-13T14:16:33.371Z.
```

### Restyle wave
- As given, the command refuses (exit 2, `gates/restyle_wave_rootmismatch.log`): the capture root is `/home/user/workspace/build/capavate` and the tree under test is this worktree (`scripts/restyle-drop-detector/wave_floor.mjs:227`).
- `git diff --stat 35ba09d8 5b30e575 -- client/src` is empty, so I copied the capture to `/tmp` with only `root` changed to this worktree and ran it (`gates/restyle_wave.log`). The committed floor file is unchanged.
- (a) wave delta: 87 disappearances, 0 bare, all 87 paired with an addition in the same file and tag; 0 per-file count decreases; 129 additions; 0 suppressions. All 29 files involved are in my change set, and they match the listed expression and fallback changes and the insertions. The 4 dead controls (IfHeader.tsx :98, :138, :145; AdminPartnerBillingOps.tsx:616) are in files I did not touch and are reported the same way at the base (`gates/base_restyle.log`, (a) exit 1 with 0 disappearances).
- (b) baseline diff: 131 bare drops and 12 count decreases, identical to the base. The only new items are 8 paired expression changes in MessagesPage.tsx (2), PartnerPL.tsx (2), Partners.tsx (2) and PartnerManagedFounders.tsx (2), all listed above.

## Assumptions
1. G-01 part 1 (:153): the typed confirmation must equal the confirmation string the server returns.
2. G-01 part 2 (:154): the LearningPathView step-title `<p>` is not a lint Tier 1 site; the DOM test covers it.
3. CAP-25 (:155): the membership fallbacks apply only when no record exists.
4. ADM-03 CP (:156):
   - The appended sentence wording comes from the findings.
   - The pending and paid figures use formatCount as well.
   - The spvName line gained a comma so the inserted column parses.
   - `ensureWave152PricingSchema` follows ruling AM-W6-05.
   - The row cell uses the pre-flight's "Not on record" rather than the findings' "minor units, currency not recorded".
5. The test files the pre-flight names keep their existing, non-w6_gc names.
6. CP-04 (:159): `aria-describedby` is set only when `hasBytes` is false.
7. ADM-02 CP (:158): Retry is placed inside the existing error paragraph, after its text.
8. CP-09 (:162):
   - "Not classified" is passed through the `whenEmpty` argument of `humanizeMachineKey`.
   - The nb_b test title was renamed "six"→"four".
   - The nb_a comment "Counting the table would exceed the page" was left as is, since it is outside the pin-move lines.
9. Restyle wave: the capture was relabelled to this worktree's root, as explained above.

## Not done or flagged
- Duplicate flagged, not fixed: `server/lib/partnerSelfServiceRoutes.ts:332-334` (deferred to 7.1, pre-flight :214).
- ADM-01 CP: host-log request only, as the pre-flight says.
- The gates that exit 1 (guard baseline diff, restyle, reachability, the three fences, migration:chain) fail the same way at the base. This group adds no new finding to any of them.
