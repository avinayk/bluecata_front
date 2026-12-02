# Wave 3 Group B report: founder navigation, locked and read-only views, network visibility (Partner Integration API hub, v26.88.0)

Branch `api/w3b`, checked out from `api/lead` at `e42722b5`. Group A's commit `39484bc9` was merged by a plain merge as the lead named it; the merge commit is `85ea8bba`. The last commit that changes code is `4479a385`. The commit that carries this report is named in the message to the lead.

Contract: `API_PREFLIGHT_R2_ADDENDUM.md` v2.1 (sections 6.1, 6.2, 6.3, 4.7, 10.5), `W3_INTERFACES.md` (sections 1, 2, 6, 7, 8, 9, 10), brief `mspv/preflight/api/briefs/W3_GROUP_B.md`, `BUILDER_COMMON.md`.

Words used in this report: a "network company" is a company whose founder has taken it over and whose effective access profile is `network`. A "full company" has the effective profile `full`. A "legacy company" has no partner and no profile row.

## 1. What was built, file by file

### New files

| File | What it is |
|---|---|
| `client/src/lib/accessProfile.ts` (132 lines) | Item 1. `useAccessProfile(companyId)` over `GET /api/companies/:id/access-profile`. Six readings, each distinct: `none` (no company, or the server answers 404 because the person is not a member of that company), `loading`, `legacy`, `full`, `network`, `unavailable`. The query key carries the company id, so nothing is shared across companies. A 503, any other failure, a paused request (offline), and an answer that cannot be read in full are all `unavailable`, never `full`. A failed refetch is read before older data, so an older answer does not stay standing. Also exports `accessProfilePath`, `accessProfileQueryKey`, `accessProfileFacts`, `accessProfileReading`, `isNetworkReading`. |
| `client/src/components/founder/AccessLock.tsx` (217 lines) | Item 2. `AccessLock` in three forms: `page` (the lock block: `role="region"`, `tabIndex={0}`, labelled by its title, title and body from `partner_intake.lock.rounds`), `inline` (the same region in one row, beside a group of controls) and `mark` (a small lock with the label "Locked on your plan" beside a repeated row control). `AccessActions`: the two actions. The first is a link to the membership page (the address comes from the server answer, `/founder/subscribe` when the answer has none). The second is a disclosure button (`aria-expanded`, `aria-controls`) that opens an explanation on the page of how to ask the partner; it is shown only when the server answer names a partner. `AccessLockGlyph` and `NavAccessLock`: the mark beside a navigation label (`role="img"`, `aria-label` from the record). `accessWorded` and `useAccessSlots` fill the `{partner}` and `{company}` slots. No sentence is written in the component: every word is a guidance record with the shared constant of that same record as the fallback. |
| `client/src/components/founder/NetworkNotice.tsx` (69 lines) | Item 2. The notice of `partner_intake.network.notice` with the same two actions. Rendered only when the reading is `network` (no wrapper element otherwise). Dismissal follows the Wave 1 notice: kept in this browser per company, for the calendar day it was made on. With `dismissible={false}` (the Collective application page) it cannot be hidden. |
| `client/src/components/founder/RequireAccessProfile.tsx` (92 lines) | Item 3. `RequireAccessProfile({ children, network })`, `RoundWizardEntryGate`, `RoundWizardLocked`, `AccessProfileUnavailable`. Behaviour in section 4. |
| `shared/partnerIntakeAccessCopy.ts` (70 lines) | The five guidance records this group adds (section 3), their list `PARTNER_INTAKE_ACCESS_COPY_SEEDS` for Group C's seed, `PARTNER_INTAKE_ACCESS_COMPANY_FALLBACK` and `PARTNER_INTAKE_ACCESS_SUBSCRIBE_HREF`. |
| `server/lib/partnerIntake/networkAudience.ts` (195 lines) | Items 5 and 6. Who may see a network company: `networkViewerOf(ctx)`, `isLiveCompanyMember`, `hasNetworkPass`, `networkAudienceOf` (`visible`, `hidden_unclaimed`, `network_private` for one reader), `withoutNonPublicCompanies(handle, ids)` (the same shape and `visibilityUnavailable` flag as `withoutHiddenCompanies`, over Group A's `nonPublicCompanyIdSet`), `networkAudienceFilter(handle, viewer)` (one read per request, `allows(companyId)`), `authorisedHistoryCompanyIds(ctx)` (the one reader of the authorised-history rule: it returns `investorVisibleCompanyIds(ctx)`, `server/lib/tenantAuth.ts:58-70`, the set `canAccessCompany` already uses), `networkRefusalMessage(handle, companyId)` (Group A's sentence with the partner named through `accessProfileNetworkSentence`) and `ACCESS_PROFILE_NETWORK_REFUSAL_CODE`. Every reader fails closed. |

### Edited client files (insert-only, prop-driven; exact lines old to new in `mspv/evidence/api/w3b/changes/existing_files_old_to_new.diff`)

| File | Lines + / - | What changed |
|---|---|---|
| `client/src/components/AppShell.tsx` | 6 / 4 | Section 5. |
| `client/src/pages/founder/Dashboard.tsx` | 2 / 0 | Section 5. |
| `client/src/pages/founder/Rounds.tsx` | 7 / 4 | `readOnly` prop (default false). Lock block at the top of the page body. Edit, archive and unarchive of each row gain `|| readOnly` or `disabled={readOnly}`; a mark beside the row controls. |
| `client/src/pages/founder/RoundDetail.tsx` | 30 / 23 | `readOnly` prop. Lock block at the top of the invitations and soft circles tabs and in the commit pipeline card. The write controls listed in section 6 gain `disabled`. The prop is handed to the child panels as `accessLocked`. |
| `client/src/pages/founder/CapTable.tsx` | 11 / 7 | `readOnly` prop. Lock block at the top; `button-record-shareholder` disabled; the prop handed to `CapTableInterim`, `RecordRequestsPanel` and `WarrantExercisePanel`. |
| `client/src/pages/founder/ExitWaterfall.tsx` | 3 / 1 | `readOnly` prop. Lock block at the top. The page has no control that writes (it computes from what is recorded), so nothing is disabled. |
| `client/src/pages/founder/ApplyToCollective.tsx` | 10 / 6 | `readOnly` prop. The network notice (not dismissible) at the top; `button-submit-nomination` and `button-submit-application` gain `|| readOnly`. |
| `client/src/components/founder/CapTableInterim.tsx` | 6 / 4 | New prop `accessLocked` (the component already has a `readOnly` prop that hides its controls, which is why the new prop has another name). Inline lock; commit all, commit one and mark funded gain `|| accessLocked`. |
| `client/src/components/CloseRoundPanel.tsx` | 7 / 3 | `accessLocked` prop; mark beside the close action; the two close buttons gain `|| accessLocked`. |
| `client/src/components/founder/ConversionPanel.tsx` | 11 / 8 | `accessLocked` prop through to the note terms card; save, preview, lock price, record evidence and close with drift gain `|| accessLocked`. |
| `client/src/components/founder/RoundCloseLateAcceptance.tsx` | 7 / 5 | `accessLocked` prop; reopen, late acceptance, grant and revoke gain `disabled`. |
| `client/src/components/founder/RecordRequestsPanel.tsx` | 7 / 5 | `accessLocked` prop through to each row; the fix buttons gain `|| accessLocked`, with a mark. |
| `client/src/components/founder/FounderVehicleAcceptanceCard.tsx` | 6 / 4 | `accessLocked` prop; accept gains `|| accessLocked`, with a mark. |
| `client/src/components/founder/ConsentRequestCard.tsx` | 5 / 3 | `accessLocked` prop; raise and withdraw gain `|| accessLocked`. |
| `client/src/components/founder/VehicleDisclosureControl.tsx` | 6 / 4 | `accessLocked` prop; the three disclosure buttons gain `|| accessLocked`. |

No control, route, label, badge or test id was removed from any of these files. Every removed line in the diff is the old form of a line that gained a prop or a `disabled` term.

### Edited server files (exact lines old to new in the same diff file)

| File (lines at `4479a385`) | Lines + / - | What changed |
|---|---|---|
| `server/partnerRoutes.ts:113, 2316-2321, 2430-2433` | 11 / 0 | Doors 1 and 2 (section 7). |
| `server/promotionModerationRoutes.ts:55, 249-254, 403` | 8 / 0 | Doors 3 and 4. |
| `server/adminCollectiveRoutes.ts:75, 547-552, 580-584` | 12 / 0 | Doors 5 and 6. |
| `server/lib/collectiveApplicationFee.ts:42, 413-418, 440, 487, 824-827` | 13 / 3 | Doors 7, 8 and 9. `activationVisibilityRefusal` gains a second parameter (the company) so the sentence can name the partner. |
| `server/lib/partnerIntake/profileVisibilityGate.ts` | 25 / 3 | The direct profile gate: 403 `NETWORK_PRIVATE` for a reader with no pass. |
| `server/lib/partnerIntake/reasonMessages.ts:73-75` | 3 / 0 | One insert: `NETWORK_PRIVATE` in `PARTNER_ACCESS_REASONS` (approved by the lead after the merge). |
| `server/collectiveInterestStore.ts:30-31, 362-365, 395-398` | 10 / 5 | The two Collective directory readers switched from `withoutHiddenCompanies` to `withoutNonPublicCompanies` (lead's ruling). |
| `server/pulseStream.ts:35, 103` | 2 / 2 | The pulse filter switched from `hiddenCompanyIdSetOrNull` to Group A's `nonPublicCompanyIdSetOrNull` (lead's ruling). |
| `server/lib/maAuthzGate.ts:25, 40-41, 138-153, 179-194` | 35 / 0 | M&A: a company that is not public answers `NONE` to everyone but its own members and an administrator, whatever its sharing switches say; `visibilityUnavailable` when the classification cannot be read. |
| `server/collectiveMaIntelStore.ts` | 31 / 6 | M&A pipeline, comps, benchmarks and dashboard card: non-public companies are left out of the Collective scope; the four answers carry `visibilityUnavailable: true` when the set cannot be read; the detail route answers 503 `VISIBILITY_UNAVAILABLE`. `buildScope` is now exported (for the test; comps publishes no comparable today, so its scope cannot be told from its answer). |
| `server/maIntelligenceStore.ts:348-352` | 5 / 0 | The founder M&A route answers 503 `VISIBILITY_UNAVAILABLE` when the decision says so. |
| `server/dscScoringEngine.ts:59, 340-358, 382-383, 420-421` | 24 / 0 | DSC sector benchmarks: `dscNonPublicCompanyIds` adds the non-public companies to the set already left out of the median (the opted-out set), so a network company's score is in nobody's median and its own score is untouched. When visibility cannot be read every company is left out, so the median is null rather than computed from an unknown set. |
| `server/collectiveWaveAStore.ts:36, 353-354, 385-395` | 14 / 0 | Chapter presentations: events of a non-public company are filtered at read; `{ nextMeeting: null, upcoming: [], visibilityUnavailable: true }` when the set cannot be read. |
| `server/lib/investorDiscoverProjection.ts:54-58, 62` | 6 / 0 | `isDiscoverableForInvestor` gains an optional third parameter `companyAllowed`. |
| `server/routes.ts:555, 5473-5476, 5478` | 6 / 1 | The discover handler builds one audience filter per request and passes `discoverAudience.allows`. The one changed line, old to new: `.filter((r) => isDiscoverableForInvestor(r, invitedRoundIds))` to `.filter((r) => isDiscoverableForInvestor(r, invitedRoundIds, discoverAudience.allows))`. |

No sacred file was edited. No existing test was edited. No migration, table, scope, event, configuration key or environment variable was added by this group.

## 2. Routes

This group adds no route and mounts nothing. Routes whose answers change:

| Route | Change |
|---|---|
| `GET /api/companies/:id/profile` (through the Wave 1 gate) | 403 `{ ok: false, error: "NETWORK_PRIVATE", message }` for a reader with no pass on a network company. A company no founder has taken over keeps the 404 unknown body for everyone but an administrator and a live member. 503 `VISIBILITY_UNAVAILABLE` when the intake table or the access profile cannot be read. |
| `POST /api/partner/me/pipeline/:id/promote-to-collective` | 403 `{ error: "ACCESS_PROFILE_NETWORK", message }` for a network company, before any write. |
| The administrator's promotion approval (`promotionModerationRoutes.ts`) | The same 403 body, before and after the store's own check. |
| The administrator's application approval (`adminCollectiveRoutes.ts`) | 403 `{ ok: false, error: "ACCESS_PROFILE_NETWORK", message }`. |
| Fee activation and fee waiver (`collectiveApplicationFee.ts`) | `{ ok: false, status: 403, code: "ACCESS_PROFILE_NETWORK", message }` returned to the caller; a settled payment stays recorded as `succeeded`. |
| `GET /api/investor/discover` | A round of a network company is shown only to an investor who holds a position or an invitation on that company; a round of a company no founder has taken over is shown to nobody. `[]` when visibility cannot be read. |
| Collective directory (`getListedCompanyIds`, `getListedCompanyIdsForChapters`), pulse, chapter presentations, M&A pipeline, comps, benchmarks, dashboard card and detail, DSC sector benchmarks | A network company is left out for everyone who is not its own member or an administrator. Unavailable shapes as in section 1. |

Group A's route this group reads from the client: `GET /api/companies/:id/access-profile` (`{ ok: true, baseProfile, effectiveProfile, source, overrideSource, partnerName, version, actions }`; 404 for a non-member; 503 unavailable).

## 3. Guidance keys and reason codes

Guidance records read by this group's components:

| Key | Owner | Where it is read |
|---|---|---|
| `partner_intake.lock.rounds` | Group A (`shared/partnerIntakeGuidance.ts`, `PARTNER_INTAKE_LOCK_ROUNDS`) | The lock block on Rounds, Round detail, Cap Table, Exit Waterfall and in place of the new-round wizard. One key for all of them (lead's ruling 6). |
| `partner_intake.network.notice` | Group A (`PARTNER_INTAKE_NETWORK_NOTICE`) | The dashboard notice and the Collective application page. |
| `partner_intake.access.unavailable` | This group | In place of a page when the access profile cannot be read. Title "This page could not be opened". Body "Capavate could not read this company's plan just now. Nothing is shown and nothing was changed. Reload the page in a moment." Approved by the lead. |
| `partner_intake.access.ask_partner` | This group | The explanation the second action opens. Title "Ask {partner} to arrange a membership". Body "{partner} can include a Capavate membership for {company}. Contact {partner} the way you usually do; Capavate does not send this request for you and shares nothing new with {partner}." Approved by the lead. |
| `partner_intake.access.action.subscribe` | This group | Label of the first action: "Buy a Capavate membership" (approved). Body, proposed and not yet approved: "Opens the membership page, where this company can buy a Capavate membership directly." |
| `partner_intake.access.action.partner` | This group | Label of the second action: "Ask {partner}" (approved). Body, proposed and not yet approved: "Shows how to ask {partner} to arrange a Capavate membership for this company." |
| `partner_intake.access.locked_label` | This group | Accessible name of the lock mark: "Locked on your plan" (approved, W3_INTERFACES section 6). Body, proposed and not yet approved: "Changes on this page open with a Capavate membership. Everything already recorded stays readable." |
| `membership.notice.dismiss` | Existing | The dismiss label of the dashboard notice, the membership notice's own record. |

Also proposed and not yet approved: the stand-in `PARTNER_INTAKE_ACCESS_COMPANY_FALLBACK = "your company"`, used while the company's name is being read so that a sentence is never shown with a gap. The stand-in for the partner's name is Group A's `PARTNER_INTAKE_NETWORK_PARTNER_FALLBACK` ("its partner").

Group C seeds from both lists: this group's `PARTNER_INTAKE_ACCESS_COPY_SEEDS` (five records, `shared/partnerIntakeAccessCopy.ts`) and Group A's `PARTNER_INTAKE_ACCESS_GUIDANCE_SEEDS`.

Reason codes:

| Code | Status | Sentence | Owner |
|---|---|---|---|
| `NETWORK_PRIVATE` | 403 | "This company is on a network plan and its profile is not open to you. Its founder, its team and investors who already hold a position or an invitation can read it." | This group, one insert in `PARTNER_ACCESS_REASONS` (`reasonMessages.ts:73-75`), sentence approved by the lead. It is not a machine API code: `PARTNER_API_REASON_CODES` in `openapi.ts` is untouched and the `api_w1_c_openapi` count does not move because of it. |
| `ACCESS_PROFILE_NETWORK` | 403 | Group A's sentence with the partner named ("its partner" when unknown). | Group A. This group only calls it at the nine doors. |
| `VISIBILITY_UNAVAILABLE` | 503 | Wave 1. | Wave 1. Reused for the new unavailable answers. |

## 4. The founder route policy, and the JSX for the lead

`RequireAccessProfile` reads the founder's active company from the session (`useEntitlement`) and its access profile (`useAccessProfile`):

| Reading | What renders |
|---|---|
| Session still loading | The skeleton the membership gate shows (`access-profile-gate-entitlement-loading`). |
| Profile loading | The same skeleton (`access-profile-gate-loading`). |
| `unavailable` | `AccessProfileUnavailable` (`role="alert"`, record `partner_intake.access.unavailable`): no page, no write control, never a redirect to Subscribe. |
| `none`, `legacy`, `full` | `children`, untouched. The membership gate inside behaves exactly as today. |
| `network`, and a `network` element was passed | The `network` element: the page in its read-only form, without the membership gate. |
| `network`, and no `network` element was passed | `children`: the page's membership gate redirects exactly as today (D-API-27). |

No membership status is read, written or imitated. `RoundWizardEntryGate` is the same policy for the wizard: a network company sees the lock block (`round-wizard-locked`) in place of the wizard.

`client/src/App.tsx` is not edited on this branch. The insertions for the lead, old to new, against `App.tsx` at `e42722b5` (also unchanged at `4479a385`):

Import, added after line 63 (`import FounderApplyToCollective from "@/pages/founder/ApplyToCollective";`):

```tsx
import { RequireAccessProfile, RoundWizardEntryGate } from "@/components/founder/RequireAccessProfile";
```

Line 804, `/founder/dashboard`:

```tsx
old: {() => <RequireAuth><RequireActiveSubscription><FounderDashboard /></RequireActiveSubscription></RequireAuth>}
new: {() => <RequireAuth><RequireAccessProfile network={<FounderDashboard />}><RequireActiveSubscription><FounderDashboard /></RequireActiveSubscription></RequireAccessProfile></RequireAuth>}
```

Line 807, `/founder/captable`:

```tsx
old: {() => <RequireAuth><RequireActiveSubscription><FounderCapTable /></RequireActiveSubscription></RequireAuth>}
new: {() => <RequireAuth><RequireAccessProfile network={<FounderCapTable readOnly />}><RequireActiveSubscription><FounderCapTable /></RequireActiveSubscription></RequireAccessProfile></RequireAuth>}
```

Line 815, `/founder/captable/waterfall`:

```tsx
old: {() => <RequireAuth><RequireActiveSubscription><FounderExitWaterfall /></RequireActiveSubscription></RequireAuth>}
new: {() => <RequireAuth><RequireAccessProfile network={<FounderExitWaterfall readOnly />}><RequireActiveSubscription><FounderExitWaterfall /></RequireActiveSubscription></RequireAccessProfile></RequireAuth>}
```

Line 824, `/founder/rounds/new`:

```tsx
old: {() => <RequireAuth><RequireCompanyForWizard><FounderRoundNew /></RequireCompanyForWizard></RequireAuth>}
new: {() => <RequireAuth><RequireCompanyForWizard><RoundWizardEntryGate><FounderRoundNew /></RoundWizardEntryGate></RequireCompanyForWizard></RequireAuth>}
```

Line 827, `/founder/rounds/:id/termsheet`: unchanged. The term sheet is a paid module behind `RequireActiveSubscription` and is not in the network offer of AM-API-46, so it keeps today's redirect.

Line 830, `/founder/rounds/:id`:

```tsx
old: {(p) => <RequireAuth><RequireActiveSubscription><FounderRoundDetail /></RequireActiveSubscription></RequireAuth>}
new: {(p) => <RequireAuth><RequireAccessProfile network={<FounderRoundDetail readOnly />}><RequireActiveSubscription><FounderRoundDetail /></RequireActiveSubscription></RequireAccessProfile></RequireAuth>}
```

Line 833, `/founder/rounds`:

```tsx
old: {() => <RequireAuth><RequireActiveSubscription><FounderRounds /></RequireActiveSubscription></RequireAuth>}
new: {() => <RequireAuth><RequireAccessProfile network={<FounderRounds readOnly />}><RequireActiveSubscription><FounderRounds /></RequireActiveSubscription></RequireAccessProfile></RequireAuth>}
```

Line 851, `/founder/messages`:

```tsx
old: {() => <RequireAuth><RequireActiveSubscription><FounderMessages /></RequireActiveSubscription></RequireAuth>}
new: {() => <RequireAuth><RequireAccessProfile network={<FounderMessages />}><RequireActiveSubscription><FounderMessages /></RequireActiveSubscription></RequireAccessProfile></RequireAuth>}
```

Line 886, `/founder/apply-to-collective`:

```tsx
old: {() => <RequireAuth><FounderApplyToCollective /></RequireAuth>}
new: {() => <RequireAuth><RequireAccessProfile network={<FounderApplyToCollective readOnly />}><FounderApplyToCollective /></RequireAccessProfile></RequireAuth>}
```

Lines 862 and 2028, the Company page (`<RequireAuth><FounderCompany /></RequireAuth>`): no wrapper. The page has no membership gate today, so a network founder already reaches it, and nothing on it is in the locked list of AM-API-46.

Every other founder route keeps its line as it is.

The restyle detector will count each wrapped line as a paired change in `App.tsx` (the route's expression child changes); none of them removes an element.

## 5. AppShell.tsx and Dashboard.tsx, old to new

`client/src/components/AppShell.tsx` (insert-only; no label, href, icon, badge or test id changed):

```tsx
after line 61 (new line 62):
+ import { NavAccessLock } from "@/components/founder/AccessLock"; /* API W3 B: the lock mark beside three founder labels */

line 120 (new 121):
- type NavItem = { href: string; label: string; icon: typeof Inbox; badge?: string | number; testId?: string };
+ type NavItem = { href: string; label: string; icon: typeof Inbox; badge?: string | number; testId?: string; accessLock?: boolean /* API W3 B: a lock mark beside the label for a company on the network offer */ };

line 140 (new 141):
- { href: "/founder/captable", label: "Cap Table", icon: PieChart },
+ { href: "/founder/captable", label: "Cap Table", icon: PieChart, accessLock: true },

line 158 (new 159):
- { href: "/founder/captable/waterfall", label: "Exit Waterfall", icon: DollarSign, testId: "nav-exit-waterfall" },
+ { href: "/founder/captable/waterfall", label: "Exit Waterfall", icon: DollarSign, testId: "nav-exit-waterfall", accessLock: true },

line 164 (new 165):
- { href: "/founder/rounds", label: "Rounds", icon: Briefcase, badge: roundCount },
+ { href: "/founder/rounds", label: "Rounds", icon: Briefcase, badge: roundCount, accessLock: true },

after line 656 (new line 658), after the label span of a navigation item:
+ {item.accessLock && <NavAccessLock href={item.href} />}
```

`NavAccessLock` renders nothing unless the reading for the founder's active company is `network`. It reads the company through the hook the navigation already uses, and the three marks share one request. Test ids: `nav-access-lock-captable`, `nav-access-lock-captable-waterfall`, `nav-access-lock-rounds`.

`client/src/pages/founder/Dashboard.tsx`:

```tsx
after line 104 (new line 105):
+ import { NetworkNotice } from "@/components/founder/NetworkNotice"; /* Partner API hub W3: network notice */

after line 643 (new line 645), after <SponsorshipHeldNotice companyId={companyId} />:
+ <NetworkNotice companyId={companyId} />
```

## 6. The read-only pages

Write controls rendered disabled for a network company, none removed:

| Page | Controls (test ids) |
|---|---|
| Rounds | `button-edit-*`, `button-archive-*`, `button-unarchive-*` |
| Round detail | `button-bulk-invite`, `button-backfill-investor`, `button-invite`, `button-empty-invite`, `button-resend-*`, `button-expiry-*`, `button-revoke-*`, `button-add-soft`, `button-confirm-*`, `button-reject-sc-*`, and through the child panels: close round, conversion (save terms, preview, lock price, record evidence, close with drift), reopen and late acceptance, vehicle acceptance, consent requests, vehicle disclosure |
| Cap Table | `button-record-shareholder`, the interim commit and mark-funded controls, the record request fix buttons, the warrant exercise control |
| Apply to Collective | `button-submit-application`, `button-submit-nomination` |

Still enabled by design, with the reason:
- Navigation, tab switches, exports, print, reads and retries: they change nothing.
- `button-new-round`: it opens the wizard route, which shows the lock block (the entry gate), as section 6 of W3_INTERFACES asks.
- `button-add-security`, bulk message and broadcast: messaging is open in the network offer (AM-API-46 lists Messages as open), and adding a security opens a dialog whose save is refused by Group A's server door; see "Not done" for the note on this one.
- `button-generate-termsheet`: the term sheet route keeps its membership gate (D-API-27).

Legacy and full companies: the five pages, the dashboard and the shell were rendered on the base tree (`2763bf6a`) and on this branch with the same answers, three times each. All 14 renderings are byte identical; no request that is not a read is made on either side; without the prop the five pages make no access profile read; the shell makes one and the dashboard one. Evidence: `mspv/evidence/api/w3b/dom_identity/RESULT.txt` with the test and its configuration beside it as text. The only request that differs is `GET /api/companies/{id}/sponsorship-notice`, which is the Wave 2 notice already on `api/lead`.

## 7. Server: the nine doors and the visibility surfaces

### The nine Collective listing decisions (AM-API-17, AM-API-45)

Group A's `collectiveListingRefusal` and `collectiveListingRefusalOf` now answer a 403 member for a network company. This group edited only the call sites, so that each one answers 403 `ACCESS_PROFILE_NETWORK` with the one sentence and writes nothing.

| Door | Call site | Answer |
|---|---|---|
| 1 | Partner promote endpoint, decision before the write (`partnerRoutes.ts:2316-2321`) | 403 `{ error, message }` |
| 2 | Partner promote endpoint, the store's own refusal (`partnerRoutes.ts:2430-2433`) | 403 `{ error, message }` |
| 3 | Administrator's promotion approval (`promotionModerationRoutes.ts:249-254`) | 403 `{ error, message }` |
| 4 | The listing write's own refusal after that approval (`promotionModerationRoutes.ts:403`) | 403 `{ error, message }` |
| 5 | Administrator's application approval (`adminCollectiveRoutes.ts:547-552`) | 403 `{ ok: false, error, message }` |
| 6 | The placement helper and listing write after that approval (`adminCollectiveRoutes.ts:580-584`) | 403 `{ ok: false, error, message }` |
| 7 | Fee activation, decision first (`collectiveApplicationFee.ts:440` through `:413-418`) | `{ ok: false, status: 403, code, message }` |
| 8 | Fee activation, the listing write's late refusal (`collectiveApplicationFee.ts:487`) | The same. As in the Wave 1 hidden case, the membership activated just before the listing write stays; the payment stays `succeeded`. |
| 9 | Fee waiver (`collectiveApplicationFee.ts:824-827`) | The same. |

### The W3 rows of the visibility inventory (addendum 6.2, W3_INTERFACES section 7)

| Surface | How it is closed | When visibility cannot be read |
|---|---|---|
| Direct profile gate | `classify`, then `hasNetworkPass` for `network_private`: administrator, owning founder, live team member, investor with a position or an invitation pass; everyone else 403 `NETWORK_PRIVATE`. | 503 `VISIBILITY_UNAVAILABLE`, no profile. |
| Collective directory (two readers) | `withoutNonPublicCompanies` | Empty set with `visibilityUnavailable: true`. |
| Pulse | `nonPublicCompanyIdSetOrNull` | The existing null branch of the pulse filter (nothing shown). |
| M&A pipeline, comps, benchmarks, dashboard card | Left out of the Collective scope unless the reader's level is `FULL` (own company, administrator). | Nothing counts as public; the answer carries `visibilityUnavailable: true`. |
| M&A detail and the founder M&A route | `decideMaAccess` answers `NONE` for a non-public company to everyone but members and an administrator. | 503 `VISIBILITY_UNAVAILABLE`. |
| DSC sector benchmarks | The contribution is left out of every median; the company's own score is untouched. | Every company is left out, so the median is null; a warning is logged. |
| Chapter presentations | Events of a non-public company are filtered at read, so a stale listing made during a paid period is not shown, and returns the day the company holds a membership again. | `{ nextMeeting: null, upcoming: [], visibilityUnavailable: true }`. |
| Investor discover | `networkAudienceFilter(...).allows` per round; a holder or an invitee still sees the round. | `[]`. |
| Generic authenticated company list (`routes.ts:2953-2977`) | No change needed: it already answers only the companies the person owns or holds authorised history on (`tenantAuth.ts:58-70`). Covered by a test. | Unchanged. |
| Collective apply and promote | Locked with the notice on the client (section 6); refused at the nine doors on the server. | 503 as in Wave 1. |

Left as it is, with the reason: `server/collectiveRoutes.ts:1817` keeps `withoutHiddenCompanies`. That set is the reader's own accessible companies (the authorised audience), and the Collective company detail already refuses anything that is not `standard`. `withoutHiddenCompanies` in `companyVisibility.ts` is not widened (the admin adapter and the Wave 1 pins depend on it), as the lead ruled.

Who is not covered here because they do not read through these surfaces: the owning integration reads its company through the machine API (Group A) and the partner pages, which are not filtered by this group; the promote answer tells the partner why.

## 8. New tests

All of them import Group A's files or shapes, so none could load before the merge `85ea8bba`. All pass at `4479a385`.

| File | Tests | What it proves |
|---|---|---|
| `client/src/lib/__tests__/api_w3_b_access_profile_hook.test.tsx` | 26 | The six readings; no caching across companies; 503, network failure, paused request and every malformed answer are `unavailable`, never `full`. |
| `client/src/components/founder/__tests__/api_w3_b_lock_notice_gate.test.tsx` | 43 | The wording comes from the records; the lock block is a focusable region reachable by keyboard, with both actions; the second action is a disclosure; the notice shows only for network and hides for the day; the wrapper's six cases; the wizard gate. |
| `client/src/pages/founder/__tests__/api_w3_b_read_only_pages.test.tsx` (harness `api_w3_b_harness.tsx`) | 13 | The real pages mounted with the prop: every write control present and disabled, the lock block beside the group; without the prop the controls are enabled. |
| `client/src/components/__tests__/api_w3_b_nav_lock.test.tsx` | 12 | The three marks for a network company; none for legacy, full, loading, unavailable or other roles; labels, hrefs and badges unchanged. |
| `server/__tests__/api_w3_b_network_audience.test.ts` | 34 | One company through its life (network, a membership of its own, network again with a round, a listing, a holding and an invitation); who passes; the direct address; the lists; the 403 sentence names the partner; unreadable intake table and unreadable profile table: no id, name, logo or founder detail in any answer. |
| `server/__tests__/api_w3_b_network_benchmarks.test.ts` | 21 | M&A, DSC benchmarks, chapter presentations. Checked to bite: with the four production lines disabled, 14 of the 21 fail. |
| `server/__tests__/api_w3_b_network_refusals_promotion.test.ts` | 12 | Doors 1 to 4, and that nothing is written. |
| `server/__tests__/api_w3_b_network_refusals_application.test.ts` | 9 | Doors 5 to 9, and that nothing is written. |
| `server/__tests__/api_w3_b_network_discover_route.test.ts` | 4 | `GET /api/investor/discover` through the whole route table. Checked to bite: with `discoverAudience.allows` removed, 2 of the 4 fail. |
| `server/__tests__/api_w3_b_network_link_states.test.ts` | 12 | Declined, expired, revoked and held links; the end of a paid period with and without grace; the end of a partner-paid term. |

Total: 94 client, 92 server, 186 tests, all passing. Log of the run at the final code: `gates/own_tests.log`.

What the link states test found, stated as fact:
- A company sent on a network plan and never taken over (waiting, declined, expired, revoked before the claim, held) is `hidden_unclaimed`, never `network_private`. No pass opens it. The direct profile answers 404 with the unknown body, and a listing decision answers 404 `COMPANY_NOT_VISIBLE`, not 403.
- A network company whose link is revoked after the founder took it over stays `network_private`: founder, holder and administrator read it; a stranger gets 403 `NETWORK_PRIVATE`; a listing gets 403 `ACCESS_PROFILE_NETWORK`.
- When a membership the company bought itself ends, the company is closed at once with a grace of 0 days, stays open during a configured grace day and closes after it.
- When a partner-paid term ends, a company on a full plan stays `standard`.
- No production code writes the link states `revoked` or `held` today. The test places them with an UPDATE that the Wave 2 trigger allows.

What the audience test found about an unreadable profile table: Group A's `networkPrivateCompanyIdSet` then treats every company a founder took over from a partner as not public, without the `visibilityUnavailable` flag, so lists keep only the companies with no partner, and the direct profile of a partner company answers 503 for every reader. When the intake table cannot be read, every list is empty and flagged.

## 9. Existing tests run and compared with the base

The lead's instruction was followed as given: of the 869 existing test files that reach an edited file, the 361 that import or read an edited file directly were all run, and of the 508 that import only `server/routes.ts` or `server/partnerRoutes.ts` a named subset of 43 was run. The other 465 were not run by this group.

How the subset was chosen: the source of each of the 508 was searched for the identifiers of the handlers this group touched: `investor/discover`, `isDiscoverableForInvestor`, `projectDiscoverRound`, `investorDiscoverProjection`, `/promote`, `collectiveListingRefusal`, `COMPANY_NOT_VISIBLE`, `VISIBILITY_UNAVAILABLE`, `ACCESS_PROFILE_NETWORK`, `promotion`, `discover` (21 files), and, without regard to case, `promote`, `collective` followed by `listing`, `application` or `nominat`, and `watchlist` (22 more). All 83 `api_w1_*` and `api_w2_*` test files are among the 361.

The 465 not run reach this group's work only through these lines:
- `server/routes.ts:555`, one import added.
- `server/routes.ts:5473-5476`, inserted: `const discoverAudience = networkAudienceFilter(() => rawDb(), networkViewerOf(ctx));`
- `server/routes.ts:5478`, old `.filter((r) => isDiscoverableForInvestor(r, invitedRoundIds))`, new `.filter((r) => isDiscoverableForInvestor(r, invitedRoundIds, discoverAudience.allows))`.
- `server/partnerRoutes.ts:113`, one import added.
- `server/partnerRoutes.ts:2316-2321` and `:2430-2433`, inserted in `POST /api/partner/me/pipeline/:id/promote-to-collective`: `if (promoteRefusal?.status === 403)` and `if (storeRefusal?.status === 403)`, each answering `res.status(403).json({ error: ACCESS_PROFILE_NETWORK_REFUSAL_CODE, message: networkRefusalMessage(() => rawDb(), deal.companyId) })`.

Result of the 404 files run, one vitest process per file through the slot wrapper (`gates/existing_tests_summary.txt`, one line per file):

| | Files | Tests passed | Tests failed | Skipped |
|---|---|---|---|---|
| Run on this branch | 404 | 5829 | 218 | 24 |

317 files pass in full. 87 files have at least one failure (the test counts above are of 403 files; the 404th is the guard's panel shape test, which the main configuration does not collect and which was run with the guard's own configuration: 3 passed, 1 failed, on both trees). Each of the 87 was then run in the base worktree (`2763bf6a`), or in Group A's worktree (`39484bc9`) when the file does not exist at the base, and the failing test names were compared (`gates/existing_tests_failing_names.txt`, every failing name of every file, marked as failing on both sides or on one):

| Outcome | Files |
|---|---|
| Same failing names on this branch and at the base `2763bf6a` | 78 |
| Same failing names on this branch and on Group A's commit `39484bc9` alone (the file is a Wave 1 or Wave 2 test that does not exist at the base) | 7 |
| Same single failing name and the same 181 listed records at the base; the file is collected only by the guard's own vitest configuration (`gates/w118_panel_shape_compare.txt`) | 1 |
| One assertion fails here and passes at the base | 1 |

The one that moved is `client/src/pages/founder/__tests__/wshadie_5a_action_labels.test.ts`, test "preserves the exact terminal-state disabled logic". It was reported to the lead at once and not edited; the lead ruled that the code stays and the lead moves the three expected strings at integration (section 12).

The seven that fail the same way on Group A's commit alone are not caused by this group and were not edited (section 12).

No other existing assertion moved. Three notes on the run:
- `server/__tests__/entitlementGates.test.ts` did not load on its first run here (a worker timed out fetching a module while the machine was busy; `0 of 0`). Run again alone it passes, 49 of 49, as at the base. The count above uses the second run.
- `server/__tests__/rl2779_w8_formula_region.test.ts` and `server/__tests__/preflight_slide13b_bc_registration_gate_review.test.ts` were cut short by the interruption of the machine and were run again: the first passes; the second fails with the same names as at the base.
- The reds that were known before this wave, which the lead asked to have confirmed on the base worktree by name, are among the 78 and match by name; for example `wave165_target_cap_wording_fence` (1 failed), `slide13c_s4d_journey_captable_mounted` (3), `w210_legal_surfaces` (1), `w220_class_a_copy` (8).

## 10. Gates

All logs are under `mspv/evidence/api/w3b/gates/`.

| Gate | Log | Result |
|---|---|---|
| Type check (`tsc` through the slot wrapper, compared with `mspv/evidence/api/base/tsc_base_2763bf6a.txt` by `mspv/tools/tsc_delta.py`) | `tsc.log`, `tsc_delta.txt` | Baseline 705, this branch 705, 0 errors added in changed files, exit 0. The delta lists 20 added and 20 removed lines in files this branch does not change: the same `Home.tsx` TS7016 errors with a message the compiler shortens differently from run to run. The first run (`tsc_before_fix_77f69e0a.log`, `tsc_delta_before_fix_77f69e0a.txt`) found one new error that vitest had not: TS2345 at `server/routes.ts(5476,85)`, the request context can be null where `networkViewerOf` asked for a value. Fixed in `4479a385` (the function accepts a missing context and answers a reader with no pass; the two tests no longer need a cast; no behaviour change), then rerun. |
| Guard with the wave floor | `guard_floor.log` | "WAVE FLOOR OK — 0 id(s) gone, 0 per-class decrease(s), 0 per-file decrease(s)". Exit 1 is the historical baseline difference, as at the base. Insertion register in section 11. Run at `77f69e0a`; `4479a385` changes one server file and two tests, nothing the guard reads. |
| Restyle wave detector, official command | `drop_restyle_wave.log` | Exit 2, "the capture is of a DIFFERENT TREE": the wave capture names the main checkout as its root, so it refuses any worktree. Waves 1 and 2 met the same refusal. The lead runs it on the integration tree. |
| Restyle wave detector on this tree (the official capture file with only its `root` field rewritten to this worktree, nothing else changed) | `drop_restyle_wave_own_tree.log`, `drop_restyle_wave_pairs.txt` | Wave delta: 47 disappearances, 0 bare, 47 paired, 0 per-file decreases, 1195 additions, 0 suppressions. The run exits 1 on its last line because of 4 dead controls that are not from this wave and are the same at the base (`IfHeader.tsx` three, `AdminPartnerBillingOps.tsx:616`). Baseline difference: 2256 (131 bare, 2125 paired), 12 per-file decreases; at `2763bf6a` and at the Wave 2 integration it was 2249 (131 bare, 2118 paired), 12 (`mspv/evidence/api/lead/w2/gates/diff_drop_restyle.txt`). The 7 more paired entries are 7 of the wave entries listed in section 11 (`RoundCloseLateAcceptance.tsx` five, `RoundDetail.tsx` one, `Rounds.tsx` one). The list of files whose count fell is the same 12. |
| Sacred manifest (`npm run sacred`) | `sacred.log` | SACRED OK 48 of 48, exit 0, at `4479a385`. |
| Reachability | `reachability.log` | Exit 1 as at the base. 104 findings against 99 at the Wave 2 integration. The 5 new ones are the five components of `RequireAccessProfile.tsx` (`AccessProfileUnavailable`, `GateSkeleton`, `RequireAccessProfile`, `RoundWizardEntryGate`, `RoundWizardLocked`): nothing mounts them until the lead's `App.tsx` insert of section 4. No other new finding (the two `RoundDetail.tsx` lines about a check mark inside a button are in the base log too). |
| Internal language fence | `lint_internal-language-fence.log` | Exit 1 as at the base: 63 findings in 28 files, the same as at the Wave 2 integration. None in a file of this group. |
| Date-only render fence | `lint_date-only-render-fence.log` | Exit 1 as at the base: 9 findings in 8 files, the same. None in a file of this group. |
| Tenant scope fence | `lint_tenant-scope-fence.log` | Exit 1 as at the base: 311 new-violation keys, the same 311 as at the Wave 2 integration except two keys of `server/lib/partnerFeeAdminRoutes.ts` whose hash differs although this branch does not change that file; 409 baselined; readers with a tenant predicate 73 (71 at Wave 2); scoped SELECTs 844 (842). The 13 keys in files this group edits are the same 13 as at the base; none is new. |
| Money exponent fence | `lint_money-exponent-fence.log` | Exit 1 as at the base, the same 4 findings (`base_lint_money_exponent_fence.log`). |
| Prohibition fence | `lint_prohibition-fence.log` | Exit 1 as at the base, the same four file and term pairs. |
| Schema path parity | `lint_schema-path-parity.log` | Exit 1 as at the base, the same 7 uncovered lines. Totals 574 present, 459 covered by an installer, 117 baselined; at the Wave 2 integration 571, 456, 117. The 3 more are covered ones: migration 0309 read by the installer in `server/lib/partnerIntake/schema.ts`, which arrived with Group A's merged commit. This group adds no migration and no schema. |
| This group's own tests at the final code | `own_tests.log` | 10 files, 186 tests, all pass, each file exit 0: 26, 43, 13, 12 on the client (94) and 34, 21, 12, 9, 4, 12 on the server (92). |
| Existing tests | `existing_tests_summary.txt`, `existing_tests_failing_names.txt` | Section 9. |

Not run, by the machine rules of the brief: `npm run build`, the full test suite in one process, and any gate that starts a server on 5301 or 5443.

## 11. Insertion register and paired changes

Insertion register of the guard (11 lines; 7 caused by this group, 4 by Waves 1 and 2):

```
INSERTED  panels  client/src/components/CloseRoundPanel.tsx  |  CardContent  |  at=CloseRoundPanelInner:div>Card#4  |  div|Button  ->  {expr}|div|Button
INSERTED  panels  client/src/components/founder/ConsentRequestCard.tsx  |  CardContent  |  at=ConsentRequestCard:Card#1  |  p|p|{expr}|div  ->  {expr}|p|p|{expr}|div
INSERTED  panels  client/src/components/founder/ConversionPanel.tsx  |  CardContent  |  at=NoteConversionTermsCard:Card#1  |  p|{expr}|{expr}|div|{expr}|{expr}  ->  {expr}|p|{expr}|{expr}|div|{expr}|{expr}
INSERTED  panels  client/src/components/founder/VehicleDisclosureControl.tsx  |  CardContent  |  at=VehicleDisclosureControl:Card#1  |  p|{expr}|RefusalNote  ->  {expr}|p|{expr}|RefusalNote
INSERTED  panels  client/src/pages/founder/RoundDetail.tsx  |  CardContent  |  at=CommitPipeline:Card#1  |  {expr}|p|{expr}|{expr}|{expr}|div|{expr}|{expr}|div|CommitReviewDialog  ->  {expr}|p|{expr}|{expr}|{expr}|div|{expr}|{expr}|{expr}|div|CommitReviewDialog
INSERTED  panels  client/src/pages/founder/RoundDetail.tsx  |  TabsContent  |  value=invitations  |  Card|LifecycleEmailOutcomes  ->  {expr}|Card|LifecycleEmailOutcomes
INSERTED  panels  client/src/pages/founder/RoundDetail.tsx  |  TabsContent  |  value=soft  |  RoundCloseLateAcceptance|Card|Card|div|Dialog  ->  {expr}|RoundCloseLateAcceptance|Card|Card|div|Dialog
```

Not caused by this group (already in the register at Wave 2): `client/src/pages/admin/Dashboard.tsx` (`stat-kpi-1`), `client/src/pages/auth/Redeem.tsx` (two forms), `client/src/pages/founder/Settings.tsx` (billing tab).

Each inserted `{expr}` is the lock block, rendered only when the prop is set.

Paired changes of the restyle wave detector: 47 disappearances, all 47 paired, 0 bare, 0 per-file decreases. 42 are in files of this group and 5 are from Waves 1 and 2 (`Redeem.tsx` 3, `Subscribe.tsx` 2). The detector hashes the source text of an expression, so an expression that gained ` || accessLocked`, `disabled={readOnly}` or a prop shows as one entry gone and one added in the same file and tag. For every one of the 42 the old expression was matched to its new form and the difference extracted: in all 42 the deleted text is empty and the inserted text is one of `|| accessLocked`, `|| readOnly`, `disabled={readOnly}`, `disabled={accessLocked}`, a `readOnly={readOnly}` or `accessLocked={...}` prop, or an `AccessLock` element. The full list, one entry per line with the old digest, the new digest, the line in the base and in the head, and the inserted text, is `gates/drop_restyle_wave_pairs.txt`.

| File | Paired entries | What was inserted |
|---|---|---|
| `AppShell.tsx` | 2 | `{item.accessLock && <NavAccessLock href={item.href} />}` (the two entries are the item list and its enclosing group list). |
| `CloseRoundPanel.tsx` | 1 | The mark and `|| accessLocked`. |
| `ConsentRequestCard.tsx` | 3 | `|| accessLocked`. |
| `ConversionPanel.tsx` | 7 | `|| accessLocked`. |
| `FounderVehicleAcceptanceCard.tsx` | 2 | The prop handed down; `|| accessLocked` and the mark. |
| `RecordRequestsPanel.tsx` | 2 | The prop handed down; `|| accessLocked` and the mark. |
| `RoundCloseLateAcceptance.tsx` | 5 | `disabled={accessLocked}` and `|| accessLocked`. |
| `VehicleDisclosureControl.tsx` | 2 | `|| accessLocked`. |
| `ApplyToCollective.tsx` | 1 | `readOnly={readOnly}` on the two paths. |
| `CapTable.tsx` | 4, and 1 in the money class | `readOnly={readOnly}` and `accessLocked={readOnly}` on child panels. The money entry is the same expression as one of the four (the interim panel line contains a figure), counted in a second class. |
| `RoundDetail.tsx` | 8 | `disabled={readOnly}` and `|| readOnly`. |
| `Rounds.tsx` | 4 | `disabled={readOnly}`, `|| readOnly` and the mark. |

## 12. Pins and existing assertions that move

This group moved no pin and edited no existing test.

### Moved by this group's change (one, ruled by the lead)

`client/src/pages/founder/__tests__/wshadie_5a_action_labels.test.ts:68-76`, test "W-SHADIE 5a — visible action labels preserves the exact terminal-state disabled logic". It reads `RoundDetail.tsx` as text. It passes at the base (17 of 17) and fails here (1 of 17), because three `disabled` expressions gained ` || readOnly` (`RoundDetail.tsx:1174-1176`). The lead ruled: the code stays; the lead moves the three expected strings at integration as a lead pin move. Old to new for the test:

```
line 70  old: 'disabled={resendMut.isPending || i.state === "accepted" || i.state === "revoked"}',
         new: 'disabled={resendMut.isPending || i.state === "accepted" || i.state === "revoked" || readOnly}',
line 73  old: 'disabled={extendExpiryMut.isPending || i.state === "revoked" || i.state === "accepted"}',
         new: 'disabled={extendExpiryMut.isPending || i.state === "revoked" || i.state === "accepted" || readOnly}',
line 75  old: expect(buttonByTestId("button-revoke")).toContain('disabled={i.state === "revoked"}');
         new: expect(buttonByTestId("button-revoke")).toContain('disabled={i.state === "revoked" || readOnly}');
```

Reason: the terminal-state logic is kept word for word and the lock is added after it; without the prop the page renders byte for byte as at the base (the 14 renderings of section 6).

### Will move when the lead inserts the App.tsx lines of section 4 (one)

`server/__tests__/v13_auth_route_guard.test.ts:39`, `expect(src).toMatch(/<RequireAuth><RequireActiveSubscription><FounderDashboard/);`. It passes today on this branch because `App.tsx` is untouched. With the dashboard line of section 4 the text becomes `<RequireAuth><RequireAccessProfile network={<FounderDashboard />}><RequireActiveSubscription><FounderDashboard />`, which that pattern does not match. Two ways, the lead's choice:
- move the pattern to `/<RequireAuth><RequireAccessProfile network=\{<FounderDashboard \/>\}><RequireActiveSubscription><FounderDashboard/` (the dashboard still carries both gates, which is what the test's comment says it checks); or
- keep the pattern unmoved by putting the wrapper outside on that one line: `<RequireAccessProfile network={<RequireAuth><FounderDashboard /></RequireAuth>}><RequireAuth><RequireActiveSubscription><FounderDashboard /></RequireActiveSubscription></RequireAuth></RequireAccessProfile>`. The wrapper then also runs for a visitor who is not signed in; it reads no company for that visitor and renders its children, so `RequireAuth` redirects as today. This form is not covered by a test of this group.

Among the 54 test files that read `App.tsx`, no other one names a route line that section 4 changes (searched for the nine page component names and for the wizard gate).

### Moved by Group A's merged commit, not by this group (seven files; listed, not edited)

Each fails with the same names on Group A's commit `39484bc9` alone, in Group A's worktree, before any line of this group.

| File and line | Test | What it reports |
|---|---|---|
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts:278` | "every reason an operation is held for" | The list now begins with `ACCESS_PROFILE_UNAVAILABLE`. |
| `client/src/components/__tests__/api_w1_c_copy_static.test.ts:294` | "every refusal the admin routes answer" | Length 27 expected, 29 found (`PROFILE_WRITE_REFUSED`, `PROFILE_NOT_LINKED`). |
| `client/src/components/__tests__/api_w2_c_stored_words_static.test.ts:219` | "every code of the admin reason list has a record" | `PROFILE_WRITE_REFUSED` and one more have no seeded record yet. |
| `server/__tests__/api_w1_b_intake_command.test.ts:371` | "status and resend answers onboarding state only..." | The answer has 8 fields where 7 are expected (`accessProfile`, the field Group A adds to the partner status answer). |
| `server/__tests__/api_w1_b_intake_routes.test.ts:78` | "creates a company, reads its status, resends, and replays a repeated request" | The same extra field. |
| `server/__tests__/api_w2_a_transfer.test.ts:119` | "a single transfer with a plan code writes the sponsorship..." | The same extra field. |
| `server/__tests__/api_w1_b_non_reach.test.ts:169` (called from `:256`, `:286`, `:302`) | three tests of "an intake company, from transfer to claim" | `company_access_profile` and one more table are written by the transfer and are not in the expected list. |
| `server/__tests__/api_w1_b_visibility.test.ts:247` | "the reader treats held, declined and revoked-before-claim as hidden, and revoked-after-claim as standard" | The reader throws `VISIBILITY_UNAVAILABLE` where the test expects no throw (the test hands the reader a stub database handle that answers no access profile row). |

The lead said the two copy pins (`api_w1_c_copy_static`, `api_w2_c_stored_words_static`) are the lead's and Group C's seed. `api_w1_b_intake_command` and `api_w1_b_intake_routes` are among the Wave 1 pins the lead named.

### Named pins that do not move because of this group

- `apiW1BFixture` `STORED_RESPONSE_KEYS` and `STORED_RESPONSE_FIELDS` in `operations.ts`: this group stores no response and adds no key.
- `api_w1_a_operations`: passes here.
- `api_w1_c_openapi` (the count of 41 machine API reason codes): passes here. `NETWORK_PRIVATE` is in `PARTNER_ACCESS_REASONS` of the reason map, not in `PARTNER_API_REASON_CODES`.
- The migration pins: this group adds no migration.

### Gate counts that move at integration

- Guard insertion register: 7 more lines (section 11).
- Restyle wave detector: 42 more paired entries, 0 bare (section 11), and one paired entry for each `App.tsx` line the lead changes.
- Reachability: 104 until `App.tsx` mounts the wrapper, then back to 99.

## 13. Rulings, assumptions, and the contract passage each rests on

Rulings of the lead that shaped the build:
1. Group A's `companyVisibility.ts` adds `network_private`, `networkPrivateCompanyIdSet`, `nonPublicCompanyIdSet` and `nonPublicCompanyIdSetOrNull`; `withoutHiddenCompanies` is unchanged; the owner, team, holder and invitee passes live in this group's `networkAudience.ts`.
2. The 403 refusal member is Group A's; this group edits only call sites.
3. The two founder records are Group A's constants; this group's five records are in `shared/partnerIntakeAccessCopy.ts`, with the approved and the not yet approved wording as listed in section 3.
4. The directory readers and the pulse are switched; `collectiveRoutes.ts:1817` is left; the list is named `PARTNER_INTAKE_ACCESS_COPY_SEEDS`.
5. `NETWORK_PRIVATE` goes into `PARTNER_ACCESS_REASONS` by one insert after the merge, sentence approved as written.
6. One lock key for rounds, cap table and waterfall; the Collective application page uses the network notice.
7. This group edits `AppShell.tsx` and `Dashboard.tsx`; the `App.tsx` JSX goes to the lead.

Assumptions, each with the passage it rests on:

| # | Assumption | Passage |
|---|---|---|
| 1 | "Ask {partner}" opens an explanation on the page; Capavate sends nothing and shares nothing new with the partner. Nothing is added to `Company.tsx`. | W3_INTERFACES section 2 (two actions) and section 8 ("bought directly or arranged through {partner}"); D-API-26 (a partner-initiated upgrade through the API is deferred), so there is no request to send. |
| 2 | A 404 from the access profile route means this person is not a member of that company; the children render as today. | W3_INTERFACES section 2, the route is for a "signed-in live member of the company". |
| 3 | The second action is shown only when the server answer names a partner. | AM-API-45: the sentence falls back to "its partner" when the name is unknown; an action labelled "Ask its partner" would point at nobody. |
| 4 | "Authorised history" is a position on the company's cap table or an invitation to one of its rounds, read through `investorVisibleCompanyIds`. | Addendum 6.1 "Who sees what"; W3_INTERFACES section 7 ("an investor who holds a position or an invitation on one of its rounds"); `server/lib/tenantAuth.ts:58-70`. |
| 5 | Which controls write and which read or message: listed in section 6. Messaging controls stay enabled. | AM-API-46 (Messages is open; "every round write, every cap table write, every exit waterfall write" is locked). |
| 6 | Child panels take a prop named `accessLocked`, because `CapTableInterim` already has a `readOnly` prop that hides its controls, and hiding is not allowed here. | Brief: "every write control rendered disabled with the lock block beside the group, never removed". |
| 7 | A repeated row control carries the small mark instead of a full lock block in every row; the full block is once at the top of the page or tab. | W3_INTERFACES section 6 ("the lock block in place of each write control group"). |
| 8 | M&A: a non-public company answers `NONE` to everyone except its own members and an administrator, whatever its sharing switches say. | W3_INTERFACES section 7 (who sees a `network_private` company); addendum 6.2, the M&A rows. |
| 9 | Chapter presentations and the directory are filtered for every reader who is not an administrator (the directory also for an administrator, as in Wave 1). | Addendum 6.2 rows; the Wave 1 behaviour of the same readers. |
| 10 | The unavailable shape of discover is `[]`, the route's existing answer on any failure; the DSC median is null when visibility cannot be read. | Brief item 6 ("fail closed with the unavailable shape"); the existing catch of the discover handler. |
| 11 | The Collective company detail needs no change: it already refuses anything that is not `standard`. | Lead's message; `collectiveRoutes.ts`. |
| 12 | Founder navigation has no SPV or vehicle entry, and there is no founder "promote" control, so there is nothing to lock for those two phrases of AM-API-46 on a founder page. The promote controls are the investor's (`client/src/components/investor/PortfolioCompanyOverview.tsx:1140`) and the partner's (`client/src/pages/partner/PartnerPipeline.tsx:892-925`); the server refuses both at the nine doors. | AM-API-46 ("SPV and vehicle entry points where present in founder navigation"); `useFounderNav`, `AppShell.tsx:124-202`. |

## 14. Not done, notes for the lead and the other groups

- `App.tsx` is not edited (the lead wires it, section 4). Until then the five components of `RequireAccessProfile.tsx` are unreachable, which is what the reachability gate reports.
- The seed of the five records is Group C's (`PARTNER_INTAKE_ACCESS_COPY_SEEDS`). Until a record is approved the components show the shared constant of the same record.
- Three bodies and one stand-in are proposed and not yet approved (section 3).
- The official restyle wave gate cannot be run from a worktree (section 10); the lead runs it on the integration tree.
- `hiddenCompanyIdSetOrNull` (`server/lib/partnerIntake/companyVisibility.ts:206`, a Wave 1 export in Group A's file) has no caller left after the ruled switch of `pulseStream.ts:103` to `nonPublicCompanyIdSetOrNull`. It is left in place: the file is Group A's and removing an export is the lead's decision.
- The client disables controls that are not named in Group A's section 5 door inventory: invitations, soft circles, wire instructions, backfill, vehicle acceptance and disclosure, consent requests. If the server leaves any of those doors open for a network company, the page is stricter than the server. `button-add-security` is the reverse case: it is enabled on the page and relies on the server door. Group A's write doors file (`access/writeDoors.ts`) was not in the merged commit, so this could not be checked against it.
- The founder POSTs `/api/founder/collective/applications` and `/api/founder/collective/nominations` are not among the nine call sites of AM-API-17. The page disables both submit buttons for a network company; a request sent without the page reaches the existing handler, and the listing itself is then refused at doors 5 to 9.
- When the access profile table cannot be read, Group A's set treats partner companies as not public without the unavailable flag (section 8). The result is closed, not open; it is reported so the lead can decide whether the flag should be carried.
- No production code writes the link states `revoked` or `held`.
- The existing tests that import only `server/routes.ts` or `server/partnerRoutes.ts` were run as a named subset, as the lead instructed (section 9).

## 15. Commits on `api/w3b` after `e42722b5`

| Commit | Subject | Whose |
|---|---|---|
| `12776c04` | API W3 B item 1: the access profile reader for founder pages | this group |
| `49285a28` | API W3 B item 2: the lock block and the network notice | this group |
| `d01e95dd` | API W3 B item 3: the founder route policy and the read-only modes | this group |
| `93768916` | API W3 B item 4: the lock mark beside three navigation labels and the dashboard notice | this group |
| `93a1bd24` | API W3 B item 5 (client): the Collective application page locked with the network notice | this group |
| `3956d27b` | API W3 B item 2 follow-up: one stand-in for the partner name; the record list renamed | this group |
| `ae500fc9` | API W3 B item 5 (server): 403 ACCESS_PROFILE_NETWORK at the nine Collective listing decisions; the network audience reader | this group |
| `72ed2065` | API W3 B item 6: the Wave 3 rows of the visibility inventory | this group |
| `652fe9cf` | API W3 B items 3 and 4 follow-up: no skeleton once the session read has finished; the navigation mark reads the company through the hook the navigation already uses | this group |
| `06483192` | api w3 group A item 8: the four access profile reason codes and the two founder guidance constants | Group A (arrived with the merge) |
| `ffd8f80a` | api w3 group A items 1, 2 and 6 (partner status field): profile store, resolver, transfer hook | Group A (arrived with the merge) |
| `39484bc9` | api w3 group A item 7: network_private visibility through the resolver, with the profile tests | Group A (arrived with the merge) |
| `e0d1c49c` | API W3 B item 7 (client, part 1): the harness, the access profile reader tests, the lock block, notice, wrapper and wizard gate tests | this group |
| `85ea8bba` | Merge Group A commit 39484bc9 into api/w3b (plain merge, as the lead named it) | merge |
| `94593399` | API W3 B item 6: the NETWORK_PRIVATE reason, one insert in the access reasons of the reason map (sentence approved by the lead) | this group |
| `638849f0` | API W3 B item 7 (client, part 2): the read-only pages mounted with and without the prop, and the navigation lock mark | this group |
| `cbd744b6` | API W3 B item 7 (client): the page comparison holds the clock and leaves out the tab library's transient style | this group |
| `6e18d200` | API W3 B item 7: who sees a company on the network offer, walked through its life and through unreadable tables | this group |
| `aed5c760` | API W3 B item 7: a network company in the Collective's shared figures (M&A, sector benchmarks, chapter presentations) | this group |
| `5120372d` | API W3 B item 7: the nine doors that refuse a Collective listing for a company on the network offer | this group |
| `3ad0e04e` | API W3 B item 7: the investor discover feed through the whole route table | this group |
| `77f69e0a` | API W3 B item 7: declined, revoked and held links, the end of the claim window, of a paid period with grace and of a partner-paid term | this group |
| `4479a385` | API W3 B: networkViewerOf accepts a missing request context (tsc TS2345 at the discover handler) | this group |
| `05386d42` | API W3 B evidence: gate logs, page comparison, old to new record of every edited existing file | this group |

The commit that adds this report and the existing-test evidence follows `05386d42` and is named in the message to the lead. The merge commit is `85ea8bba`. The last commit that changes code is `4479a385`.

## 16. What the lead must do, and where

1. `client/src/App.tsx`: the import and the nine route lines of section 4.
2. `server/lib/partnerIntake/wire.ts`: nothing from this group. No route, job or gate is added; the profile gate and the stores are already mounted.
3. Guidance seed (Group C, migration 0310): the five records of `PARTNER_INTAKE_ACCESS_COPY_SEEDS` beside Group A's `PARTNER_INTAKE_ACCESS_GUIDANCE_SEEDS`.
4. Pins and moved assertions: section 12. Two are the lead's to move: `wshadie_5a_action_labels.test.ts:70, 73, 75` (ruled) and `v13_auth_route_guard.test.ts:39` (only if the dashboard line is inserted as written in section 4).
5. The official restyle wave gate and the reachability gate on the integration tree.
