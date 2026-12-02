/**
 * Wave C-3 — Collective Membership
 * Current user's Collective membership view.
 */

import { useQuery } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { Link } from "wouter";
import { useCollectiveGateState } from "@/lib/collective/useCollectiveGateState";
import { GuidanceText } from "@/lib/guidance";
import { COLLECTIVE_DENIAL_COPY, PRESENTATION_GATE_GUIDANCE_KEY } from "@/lib/collectiveGateError";
import { PENDING_GATE_ACTION } from "@/components/CollectiveMemberGate";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UserCircle, Calendar, TrendingUp } from "lucide-react";
import { formatMinor } from "@/lib/currency";
/* WAVE 87 · ITEM 1 — `renewsOn` is a DATE-ONLY column (server/subscriptionsStore.ts:254
   seeds "2026-06-15"; :274 and :637 write .toISOString().slice(0, 10)). Parsed by
   `new Date()` it became UTC midnight and printed ONE DAY EARLY for every member
   west of UTC — the owner is in New York. `fmtLocaleDate` keeps this site's exact
   rendered format and removes only the shift. */
import { fmtLocaleDate } from "@/lib/format";

interface Subscription {
  companyId: string;
  status: string;
  plan: string;
  annualAmountMinor: number;
  currency: string;
  renewsOn: string;
  cardLast4: string | null;
  invoicesCount: number;
  version: number;
}

const STATUS_COLORS: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-700",
  trialing: "bg-blue-100 text-blue-700",
  past_due: "bg-red-100 text-red-700",
  cancelled: "bg-slate-100 text-slate-500",
  pending_payment: "bg-amber-100 text-amber-700",
  /* PP2669 · B2 (R5) — the route now answers with the company STANDING. */
  active_annual: "bg-emerald-100 text-emerald-700",
  comped: "bg-sky-100 text-sky-700",
  cancel_at_period_end: "bg-amber-100 text-amber-700",
};

export default function CollectiveMembership() {
  /* Wave 6 COL-02 — the shared gate-state answer is read first; the summary
     read starts only for a member the server allows in. */
  const gateState = useCollectiveGateState(true);
  const { data: subscription, isLoading, error } = useQuery<Subscription | null>({
    queryKey: ["/api/subscriptions/mine"],
    queryFn: () => apiRequest("GET", "/api/subscriptions/mine").then((r) => r.json()),
    enabled: gateState.memberReadable,
  });
  /* A member whose read is refused with 400 (the summary route wants a founder
     company) is told where the membership details are; only a server or
     transport failure, or an unreadable gate-state, keeps the refresh banner. */
  const memberSummaryUnavailable = error instanceof ApiError && error.status === 400;
  const showRefreshBanner = gateState.status === "unknown" || (!!error && !memberSummaryUnavailable);
  /* W4 fold (Review C) — an application on file (pending payment, held, incomplete record, or under
     review): the notice names the next step and the "No membership found — contact your
     administrator" card stays out, as it does for a refused or failed read (AM-W6-17). */
  /* Wave P (A-WP-2) — a company application saved and waiting for its application fee is on file too; its next
     step is on the apply page, not the membership page. */
  const presentationPending = gateState.status === "non_member" && gateState.gate?.denialReason === "presentation_payment_pending";
  const applicationOnFile = gateState.status === "non_member" && (gateState.pendingKind !== null || gateState.gate?.denialReason === "application_pending"
    || presentationPending);

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-5">
      <div>
        <h1
          className="text-xl font-semibold flex items-center gap-2"
          style={{ color: "#1A1A2E" }}
          data-testid="heading-membership"
        >
          <UserCircle className="h-5 w-5 text-[#cc0001]" />
          My Membership
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Your Collective membership status and billing details.
        </p>
      </div>

      {/* W4 fold (Review C) — an account with an application on file (pending payment, held,
          incomplete record, or under review) is sent to the membership page where the next step is
          stated, not told to apply again; the plain non-member notice is kept for everyone else. */}
      {applicationOnFile && (
        <div className="rounded-md border p-4 text-sm" data-testid="collective-application-on-file-notice">
          {presentationPending ? (
            <>
              <p><GuidanceText k={PRESENTATION_GATE_GUIDANCE_KEY} fallback={COLLECTIVE_DENIAL_COPY.presentation_payment_pending} /></p>
              <Link href="/founder/apply-to-collective" className="underline" data-testid="link-resume-presentation-application">
                {PENDING_GATE_ACTION.presentation_payment_pending}
              </Link>
            </>
          ) : (
            <>
              <p>{gateState.gate?.denialMessage ?? "Your Collective application is on file. Your next step is on your membership page."}</p>
              <Link href="/collective/membership" className="underline" data-testid="link-open-collective-membership-next-step">
                Open Collective Membership
              </Link>
            </>
          )}
        </div>
      )}
      {gateState.status === "non_member" && !applicationOnFile && (
        <div className="rounded-md border p-4 text-sm" data-testid="collective-not-member-notice">
          <p>You are not a Collective member yet.</p>
          <Link href="/investor/apply-to-collective" className="underline" data-testid="link-collective-apply">
            Apply to join
          </Link>
        </div>
      )}
      {gateState.status === "denied_member" && gateState.gate?.denialMessage && (
        <div className="rounded-md border p-4 text-sm" data-testid="collective-denied-member-notice">
          {gateState.gate.denialMessage}
        </div>
      )}
      {memberSummaryUnavailable && (
        <div className="rounded-md border p-4 text-sm" data-testid="membership-summary-unavailable">
          <p>Your membership billing summary is not available on this page. Open Collective Membership for your membership details.</p>
          <Link href="/collective/membership" className="underline" data-testid="link-open-collective-membership">
            Open Collective Membership
          </Link>
        </div>
      )}
      {showRefreshBanner && (
        <div className="rounded-md bg-red-50 border border-red-200 p-4 text-sm text-red-700" data-testid="error-membership">
          Failed to load membership data. Please refresh.
        </div>
      )}

      {isLoading || gateState.status === "checking" ? (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : !subscription ? (
        /* AM-W6-17 (post-build review A-M3) — the "No membership found" card
           describes a completed read that found nothing. When the read was
           refused or failed, the notice or banner above says what happened
           and this card stays out; a confirmed member is never told to set
           up a membership they already have. */
        error || applicationOnFile ? null : (
        <Card>
          <CardContent className="py-12 text-center text-slate-500" data-testid="empty-membership">
            <UserCircle className="h-10 w-10 mx-auto mb-3 text-slate-300" />
            <p className="text-sm font-medium">No membership found</p>
            <p className="text-xs mt-1">
              Contact your Collective administrator to set up your membership.
            </p>
            {/* v25.12 NM1 — wire "Contact Admin" to a mailto link so the button is no longer dead. */}
            <Button
              variant="outline"
              className="mt-4 text-sm border-[#cc0001]/30 text-[#cc0001] hover:bg-[#cc0001]/05"
              data-testid="button-contact-admin"
              onClick={() => {
                if (typeof window !== "undefined") {
                  window.location.href = "mailto:ops@capavate.com?subject=Collective%20Membership%20Help";
                }
              }}
            >
              Contact Admin
            </Button>
          </CardContent>
        </Card>
        )
      ) : (
        <div className="space-y-4">
          <Card data-testid="card-membership-status">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold" style={{ color: "#1A1A2E" }}>
                Membership Status
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">Status</span>
                <Badge
                  className={`capitalize ${STATUS_COLORS[subscription.status] ?? "bg-slate-100 text-slate-500"}`}
                  data-testid="badge-membership-status"
                >
                  {subscription.status.replace(/_/g, " ")}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">Plan</span>
                <span className="text-sm font-medium text-slate-800" data-testid="text-plan">
                  {subscription.plan.replace(/_/g, " ")}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600 flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Renewal date
                </span>
                <span className="text-sm text-slate-800" data-testid="text-renewal-date">
                  {fmtLocaleDate(subscription.renewsOn)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600 flex items-center gap-1">
                  <TrendingUp className="h-3.5 w-3.5" />
                  Annual amount
                </span>
                <span className="text-sm text-slate-800" data-testid="text-annual-amount">
                  {/* WAVE 21 ITEM 5: was `/ 100` with a forced 2 fraction digits. */}
                  {formatMinor(subscription.annualAmountMinor, subscription.currency || "USD")}
                </span>
              </div>
              {subscription.cardLast4 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-600">Payment method</span>
                  <span className="text-sm text-slate-800" data-testid="text-card">
                    •••• {subscription.cardLast4}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">Invoices</span>
                <span className="text-sm text-slate-800" data-testid="text-invoices">
                  {subscription.invoicesCount}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* v25.12 NM2 — wire "Upgrade Membership" to the membership page so the CTA is no longer dead. */}
          <Button
            variant="outline"
            className="w-full border-[#cc0001]/30 text-[#cc0001] hover:bg-[#cc0001]/05"
            data-testid="button-upgrade"
            onClick={() => {
              if (typeof window !== "undefined") {
                window.location.href = "/collective/membership";
              }
            }}
          >
            Upgrade Membership
          </Button>
        </div>
      )}
    </div>
  );
}
