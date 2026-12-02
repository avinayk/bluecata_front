# Wave floor findings for GB, each with its authority

Guard run: gates/guard.txt (WAVE FLOOR section). 23 gone, 2 per-file copy decreases, 5 insertion register lines. No bare structural loss: no tab, button, event or panel id is gone.

## Gone copy ids (20): each is a listed copy edit (an earlier version of this note said 19; the guard prints 20)
- DashboardSpinePanels.tsx, four SPINE-0 sentences: CAP-20 four copy edits (pre-flight 3.2 CAP-20 and line 183).
- PortfolioCompanyOverview.tsx "Math:", "proRataCheck = ...", ". Ownership normalised ...": CAP-27 pro-rata three lines (line 183).
- investor/Dashboard.tsx "TVPI multiple": CAP-21 subtitle to "Recorded funded investment" (line 183).
- AdminCommissionRates.tsx description: ADM-09 (LD-W6-16).
- CollectiveApplications.tsx description: ADM-12 (3.2 ADM-12).
- AdminFeesConsolidated.tsx title "Fees & Billing" and description: LD-W6-13 / LD-W6-31 title expression, plus the accepted "Also called Fees & Billing. " prefix (ruling after AM-W6-07).
- NotificationCenter.tsx title "Notification center" and description: title and description expressions (file list line 145, LD-W6-31). Both strings still render for the non-admin surface; they are now inside expressions, so the copy class no longer counts them.
- Investors.tsx, Notifications.tsx, Reconciliation.tsx title and description: LD-W6-31 headings with "Also called ..." prefixes.

## Per-file decreases (2): the same title and description expressions
- AdminFeesConsolidated.tsx copy 322 -> 321 (title is now an expression).
- NotificationCenter.tsx copy 15 -> 13 (title and description are now expressions).

## Gone route ids (3): the measured page grew, nothing was removed
- routeTargets /investor/collective body=null: the Collective landing (LD-W6-25) replaces the effect-only null body with JSX.
- routedSurfaces /investor/collective s0: now s2 (reachable surface 15).
- routedSurfaces /collective/membership-summary s3: now s4 (reachable surface 75; COL-01 and COL-02 inserted siblings).
