# W2 README scope check — independent read (Fable), with actual receipts

Date: 2026-09-28 15:35 EDT. Read-only source review of commit `08f2923` ("Wish List W2 candidate…", parent `4b3bc75` W1, base `46ebb62` v26.59.0) against the handover README (`uploaded_attachments/435171f2…/Capavate-Wish-List-Production-Build-Handover.md`, sections "Locked user-facing decisions", "Workspace routing and sidebar coverage", "Interaction and accessibility contract", "Platform-admin review destination", "Acceptance tests" UX/AX). Tree was `git clean` at review time except `server/public/index.html` (regenerated static, pre-existing). No product edits; no fixtures touched.

Authorship disclosure: I wrote `server/__tests__/wishlist_w1_http.test.ts` (12 HTTP cases). All W2 UI/test files are Sol/Main's; I did not author them.

## Receipts (my two authorized runs, after Main's restoration)
| Label | Files | Result | rc | netblock |
|---|---|---|---|---|
| `results/final-fable-w1.*` | store 28, transport 8, HTTP 12 | **48/48** | 0 | armed, 0 egress lines |
| `results/final-fable-w2.*` | WishList 13, AdminWishList 5, shell_coverage 27 | **45/45** | 0 | armed, 0 egress lines |

Independent totals match Main's "48+45", Opus's and Gemini's reported 48+45 (their receipts are theirs; mine are the two JSON files above). Fence case (WIRE rev 2) passed inside HTTP 12/12.

## Scope matrix (README requirement → W2 source → evidence)
Legend: **P** proven by executed test in my receipts; **S** source-verified only (no executed UI test in the receipts; browser matrix is Main's); **G** gap/exception to record.

### Entry point / placement
| Item | Status | Where |
|---|---|---|
| Label `Wish List`, brand-red token, bottom footer of every authenticated left nav, opens modal not a page | **P/S** | `WishList.tsx:84–92` `aria-label/title="Wish List"`, `style backgroundColor var(--cv-color-primary)` (`capavate-tokens.css:68` = `#cc0001`); mounted in AppShell footer (`AppShell.tsx` diff: launcher in `pt-2 border-t … shrink-0` footer above Legal & Privacy) and CollectiveShell footer; shell_coverage §1 "one provider per shell; every launcher wired" (app + collective) **P** |
| One launcher per visible shell, no nested duplication | **P** | shell_coverage §1; `PartnerShell.tsx:5–7,137–138` is a page header inside CollectiveShell, no launcher; W2_UI_PREP_SOL §Shell notes confirm no launcher in AuthShell/PartnerShell/unused `ui/sidebar.tsx` |
| Long nav: links scroll, footer never overlaps | **S** | `AppShell.tsx` nav now `flex-1 min-h-0 overflow-hidden` with inner `overflow-y-auto`; aside `sticky top-14 h-[calc(100dvh-3.5rem)]`; footer `shrink-0` |
| Collapsed desktop icon+tooltip (UX-05) | **G (N/A)** | Neither shell has a collapsed-rail mode at `46ebb62` (`rg -i collapsed` → only an unrelated comment); `compact` prop exists (`WishList.tsx:92`) with `title`/`aria-label` retained. Record as "no collapsed variant exists in the inventory", not as coverage |
| Mobile drawer: close/suspend before modal, focus return (UX-06, AX-03) | **P** | shell_coverage §2 "mobile beforeOpen closes the drawer; returnFocusRef is the stable menu-button ref" (app + collective) |
| Public/unauthenticated: none | **P/S** | shell_coverage §3 `/privacy-policy -> account` only *inside* AppShell; provider not mounted around auth routes (App.tsx W2 delta = admin import + `/admin/wishlist` route only, §6 "admin inbox is additive") |

### Profile mapping (README table)
| Context | W2 | Evidence |
|---|---|---|
| Founder/company → Capavate, company from server not localStorage | **P** | shell_coverage §3 `/founder/dashboard -> founder`, §4 "never localStorage/hook cache uses /api/founder/active-company", §5 fail-closed while fetching/error; `AppShell.tsx` `contextReady = wishSurface !== "founder" \|\| (isSuccess && !isFetching)` |
| Investor → Capavate | **P** | §3 `/investor/portfolio?tab=x -> investor`, §5 ready without founder fetch |
| Partner workspace incl. team users → Partner | **P** | §3 `/collective/partner/dashboard`, `/collective/partner -> partner`; copy switch `WishList.tsx:301–303,352` |
| Partner user in founder workspace → Capavate (current workspace, not membership) | **P** | path-based surface in AppShell (`/founder…`), server binds context; `/collective/partners` (member directory) → `collective` §3 |
| Collective → Capavate baseline with separate surface | **P** | §3 `/collective/dashboard -> collective`; product prop `wishSurface` |
| Admin → Capavate baseline, internal context recorded | **P** | §3 `/admin/users -> admin`; `sourceRouteKey = WISH_SOURCE_ROUTE_KEYS[surface]` |
| Demo/read-only: launcher visible, submission blocked | **P (W1) / S (UI)** | HTTP case (DEMO → 403 `WISH_READ_ONLY_SESSION`); UI `WishList.tsx:340` "Wish submission is unavailable in this read-only session." |
| Unknown authenticated path (`/founderish`) → account scope | **P** | §3 `/founderish -> account` |

### Form structure & exact copy
All 14 copy strings in the README table are present verbatim for both profiles (`WishList.tsx:301,303,304,344,352,360,369,378,387,388`), footer, "Optional" hints, `More topics` disclosure with `aria-expanded` (368). No title/name/email/company/role/NPS/attachment fields (grep of the component: none). **S**, plus **P** for partner copy/deselect/extended summary/text-only send (WishList.test "partner copy and optional selection: deselect, extended summary, text-only send") → UX-03, UX-08, UX-09, UX-11 **P**; UX-10/12/13 single-selection semantics **S** (`ChipGroup` toggle `draft.topicCode === code ? null : code`, same state across primary/extended lists; importance same pattern) — no dedicated executed test in my receipts.

### Validation, drafts, submission
| Item | Status | Evidence |
|---|---|---|
| 1–1,000 code points, trim, blank rejected, no silent truncation; server re-validates | **P** | client uses shared `normalizeWishText` (`WishList.tsx:224–228`); server side proven in HTTP "length"/"parser guard" cases (48/48) |
| Submit disabled blank/over-limit/sending | **S** | `WishList.tsx:387` `disabled={sending \|\| blank \|\| overLimit}` |
| Frozen payload + stable idempotency key per attempt; input not cleared until confirmed | **P** | `WishList.tsx:243–256` `Object.freeze` body/key; test "ambiguous 5xx retains exact key/body even when configuration switches OFF"; "malformed HTTP-200 receipt is uncertain, not a success" (`isWishReceipt` 104–109); "definitive 4xx releases the frozen attempt so an edited wish gets a new key" |
| Success copy "Thank you for the idea. / Your wish has been received.", `Done`, `Send another wish` with fresh key (UX-17/18) | **S** | `WishList.tsx:310–313`, `resetAfterSuccess` |
| Draft kept in provider state only; cleared on identity/workspace change (UX-15/16) | **P** | tests "clears an existing draft when config starts identifying another user", "switches verified identity/company without showing the old draft or old completion"; no `localStorage/sessionStorage` in component (grep) |
| Context switch mid-flight bound to captured context | **P** | generation guard `atGeneration !== generation.current` (195); test "keeps unrelated unsaved shell controls mounted on a company switch" (whole app does not remount) |
| Session fence (WIRE rev 2) | **P** | client echoes `expected_user_id: context.userId` (247); test "a stale-session 403 on frozen retry clears the attempt and prevents any new send"; server HTTP fence case 403/never grants |
| Topic no longer valid → preserve text, clear topic | **P/S** | `WishList.tsx:210–211,233`; "topics outage allows text-only" test |
| Error copy table | **S** | expired session 307, read-only 340, timeout 214, over-limit 227/357, blank 228, topic 233. **Deviations:** "Server/DB unavailable → We couldn't send your wish. Please try again." is *not* used; all 5xx/transport get the timeout copy "We couldn't confirm receipt. Retry the same wish safely; it won't be duplicated." — defensible (README: never claim "not saved" after ambiguity; idempotent retry is implemented) but a recorded copy delta. "Offline before request" and "Rate limited → Please wait a moment…" have no dedicated strings; 429 falls into the generic 4xx branch showing the server message (`errorMessage`), and the README's `Retry-After` honouring is not implemented client-side (**G**, minor; server 429 + audit proven in W1). "Workspace access changed" copy not present; 403 shows server message (**G**, minor) |
| Fence discards draft on `WISH_SESSION_CHANGED` (`setDraft(EMPTY_DRAFT)`, 203) | **S** | Consistent with UX-16 (draft must not surface to the new identity). Note the README's "preserve draft where safely possible" for *expired* session is met separately (307 keeps state) |

### Accessibility (AX)
`Dialog` primitive from `@/components/ui/dialog` (Radix: focus trap, inert background, Escape) with `DialogTitle`/`DialogDescription`; `onOpenAutoFocus` moves focus to textarea (287); `role="alert"` errors, `role="status" aria-live="polite"` success (309,318,325,331); `Label htmlFor`, `aria-invalid`, `aria-describedby` (344,353–356); chips `aria-pressed` (398); 44 px targets `min-h-11 min-w-11` on launcher, chips, submit. **S** for AX-01..04/08; AX-05/06/07 (375 px, 200 % zoom, themes) are browser-matrix items — Main's compiled browser OFF 10/10 + functional 10/10 are Main's receipts, not mine, and founder routes only became renderable after the fixture completion (see `FOUNDER_DASHBOARD_ERROR_TRIAGE_FABLE.md`).

### Platform-admin destination
| Item | Status | Evidence |
|---|---|---|
| Added to existing platform-admin nav, admin-guarded route, not partner menus | **P** | `AppShell.tsx` `{ href: "/admin/wishlist", label: "Wish List inbox" }`; `App.tsx:912` route; shell_coverage §6 "admin inbox is additive" |
| DB-backed list newest-first, paginated, counts from same filters | **P/S** | `AdminWishList.tsx:51–61` `/api/admin/feedback` limit 25, cursor stack Previous/Next (259–261), `total` from server (233); server list/authz proven in HTTP reviewer matrix; AdminWishList.test "renders authorized server DTO and null labels, filters and review CAS"; no mock rows (grep) |
| Filters: profile, surface, topic, importance, date, review; distinct `Not specified` | **P** | selects 178–212, `From/To (UTC)` 216–219, topic choice `All \| Not specified \| code` (38,192–199); test "offers explicit Not specified topic, specific code, and 400 filter feedback"; `WISH_NOT_SPECIFIED_LABEL` for nulls (17,22) |
| Detail: full wish, topic/importance, timestamp, authorized author display, route label, review marker | **P/S** | 270–290; author via server `wishDisplayName` (W1 HTTP "neutral author name" **P**); no e-mail rendering in the component (grep) |
| Mark reviewed/unreviewed with CAS; 409 not success | **P** | 95–111 PATCH `/review` with `rowVersion`; test "409 displays conflict, refreshes current record/version, and does not claim success" |
| Settings: disabled until reason; PUT never auto-enables | **P** | test "stays disabled until a reason; CAS settings PUT never auto-enables" |
| Loading/empty/error/denied states | **P** | test "shows distinct empty and read-failure states"; 151,224–231,270 |
| Received timestamp "in admin's timezone" | **S (delta)** | `displayTime` uses browser `toLocaleString()` (19–20) — browser locale/timezone, not an admin profile setting; date *filters* are labelled UTC. Acceptable v1, record as delta |
| Optional richer triage (assignee, notes, statuses, tags, dedupe, archive, CSV) | **not built** | correctly absent (README: P1, not authorized) |

## Explicit gaps / deltas to carry in the ledger (none blocking)
1. UX-05 collapsed nav: no collapsed variant exists in either shell — record as inventory fact, not coverage.
2. Error-copy deltas: no distinct "couldn't send" (5xx→timeout copy), no offline pre-check copy, no rate-limit copy / `Retry-After` honouring client-side, no "workspace access changed" copy (server messages shown). All fail safe; none claims success.
3. Admin "Received" uses browser locale time, not an admin-profile timezone.
4. UX-10/12/13/17/18 and AX-01..08 are source-verified or browser-matrix items, not executed in the vitest receipts I hold.
5. Founder browser evidence depends on the completed private fixture (subscription row); baseline latent defect at `Subscribe.tsx:529` / gate queryKey collision remains a recorded baseline item (triage file), not W2.

## Verdict
W2 at `08f2923` is **in scope of the README** for entry point, shell coverage, profile mapping, exact copy, form structure, idempotent frozen submission, session fence, draft hygiene, and the minimal admin destination; nothing from the P1 "richer triage" list leaked in; nothing at `46ebb62` was removed (shell_coverage §6 href/testid preservation **P**). Independent receipts: **48/48 W1 + 45/45 W2, rc 0, netblock clean.** No blocker from my side for proceeding to final browser edge + sealed rehearsal + packaging; carry the five ledger items above.
