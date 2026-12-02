/* v25.33 Consortium Partner Payment Model — DB-driven, no in-memory.
 * /collective/partner/subscribe — partner subscription checkout entry point.
 * Resolves the partner-subscription fee from the DB-driven fee catalogue via
 * POST /api/partner/me/subscribe (server runs resolvePartnerFee — no hardcoded
 * price) and shows the resolved amount/currency. The actual charge is completed
 * by the existing billing plan flow (checkoutPath returned by the server); no
 * bespoke payment logic is added here. Current subscription state is read from
 * GET /api/partner/me/subscription. apiRequest throws ApiError on non-2xx.
 */
import { useEffect, useState } from "react";
import { useLocation } from "wouter"; /* v25.41 Q8 — post-checkout navigation */
import { formatMinor as formatMinorLib } from "@/lib/currency"; /* v25.38 currency sweep */
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { PartnerShell } from "@/components/partner/PartnerShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { openPartnerCheckout, type PartnerCheckoutHandoff } from "@/lib/partnerCheckoutHandoff"; /* Release 26.94.0 (A6) */
/* WAVE 199 · ITEM B (R173.6) — which cadence this screen offers first, and whether
   it may advertise monthly at all, is the admin's decision, read live. */
import { useMonthlyDisplayAllowed, usePriceDisplayPolicy } from "@/lib/priceDisplayPolicy";
/* PP2669 B9 rule — every annual figure goes through the shared formatter; the
   monthly equivalent appears only when the live admin flag says so. */
import { describeAnnualPrice } from "@shared/pricingDisplay";
import { queryClient } from "@/lib/queryClient";

type Subscription = {
  id: string;
  tierId: string;
  status: string;
  amountMinor: number;
  currency: string;
  billingCycle: string;
  currentPeriodEnd: string | null;
} | null;

/* PP2669 B3-c — the ONE membership standing the server resolves. */
type MembershipStanding = {
  standing: "comped" | "paid" | "pending" | "none" | "unknown";
  openEnded: boolean;
  grant: { id: string; reason: string; grantedAt: string; expiresAt: string | null } | null;
  basis: "zero_fee_override" | "tier_free" | null;
} | null;

type SubscriptionResponse = {
  subscription: Subscription;
  agreement: { version: string; url: string | null };
  membershipStanding?: MembershipStanding;
};

type QuoteResponse = {
  ok: boolean;
  tier: string;
  cycle: string;
  amountMinor: number;
  currency: string;
  computedVia: string;
  checkoutPath: string;
  /* PP2669 B3-b — 'tier_free' + reason when the tier itself is attested free. */
  derivation?: string;
  priceDerivation?: string;
  freeAttestationReason?: string | null;
};

function formatMinor(minor: number, ccy = "USD") {
  // v25.38 — delegate to shared ISO-4217-aware formatter (2-decimal parity).
  return formatMinorLib(minor, ccy, { locale: "en-US" });
}
function formatDate(value: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export default function PartnerSubscribe() {
  const role = useRequirePartnerRole();
  const { toast } = useToast();
  const [, navigate] = useLocation(); /* v25.41 Q8 */
  const [cycle, setCycle] = useState<"monthly" | "annual">("monthly");
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  /* WAVE 199 · ITEM B · R173.6 — the same defect wave 165 fixed on the partner
     BILLING tab, still standing here on the partner SUBSCRIBE screen: the state
     above pre-selects "monthly", the one cadence
     `partner_pricing_model_config.monthly_purchasable = 0` means checkout refuses,
     so the first "Get quote" click asked for a price the platform does not sell.

     Following R135.5 exactly as wave 165 did: THE MONTHLY BUTTON IS RETAINED and
     stays selectable — a partner must be able to see the cadence exists and ask for
     it. What changes is (a) the cadence in EFFECT defaults to the one the admin
     offers, and (b) an appended sibling states the availability instead of leaving
     the partner to discover it from a refusal. The stored default is not edited, so
     switching monthly back on restores the previous behaviour exactly. */
  const monthlyDisplayAllowed = useMonthlyDisplayAllowed();
  const effectiveCycle: "monthly" | "annual" =
    cycle === "monthly" && !monthlyDisplayAllowed ? "annual" : cycle;

  const { data, isLoading, isError, error } = useQuery<SubscriptionResponse>({
    queryKey: ["/api/partner/me/subscription"],
    enabled: role.ready && !!role.identity,
    retry: false,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/subscription")).json(),
  });

  const quoteMut = useMutation({
    mutationFn: async () => {
      /* WAVE 199 · ITEM B (R173.6) — quote the cadence the platform actually offers,
         which is the one the button above names. See `effectiveCycle`. */
      const r = await apiRequest("POST", "/api/partner/me/subscribe", { cycle: effectiveCycle });
      return (await r.json()) as QuoteResponse;
    },
    onSuccess: (j) => {
      if (!j.ok) throw new Error("quote_failed");
      setQuote(j);
    },
    onError: (e: any) => {
      // 409 → no schedule configured for this tier; surface a friendly note.
      const msg = e instanceof ApiError && e.status === 409
        ? "No partner subscription plan is configured for your tier yet."
        : e?.message || "Could not fetch a subscription quote.";
      toast({ title: "Subscription unavailable", description: msg, variant: "destructive" });
    },
  });

  /* PP2669 B3-b — a $0 period is activated directly by the server (no gateway). */
  const activateFreeMut = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/partner/me/checkout", { cycle: effectiveCycle });
      return (await r.json()) as { ok?: boolean; activatedFree?: boolean; hostedPaymentPageUrl?: string | null; airwallex?: PartnerCheckoutHandoff | null };
    },
    onSuccess: (j) => {
      if (j?.activatedFree) {
        toast({ title: "Membership active", description: "Your complimentary membership is active." });
        queryClient.invalidateQueries({ queryKey: ["/api/partner/me/subscription"] });
        return;
      }
      /* Release 26.94.0 (A6): the embedded checkout block, else an absolute page; neither is said, never a silent stop. */
      openPartnerCheckout(j).catch((err: Error) =>
        toast({ title: "Could not activate", description: err.message, variant: "destructive" }));
    },
    onError: (e: any) => {
      toast({ title: "Could not activate", description: e?.message || "Activation was refused.", variant: "destructive" });
    },
  });
  const showMonthlyEquivalent = usePriceDisplayPolicy()?.showMonthlyEquivalent === true;
  const priceLine = (minor: number, ccy: string, cyc: string) =>
    cyc === "annual"
      ? describeAnnualPrice(minor, { currency: ccy, showMonthlyEquivalent }).line
      : `${formatMinor(minor, ccy)} / ${cyc}`;

  const sub = data?.subscription ?? null;
  const standing = data?.membershipStanding ?? null;
  const comped = standing?.standing === "comped";
  // v25.41 Q8 (Avi answer = A): once the subscription is active, show a success
  // end-state with a "Go to dashboard" button AND a 3-second auto-redirect. The
  // active state is read from the DB-backed GET /api/partner/me/subscription —
  // no in-memory flag (per Avi's unifying directive). Hooks run before the
  // early returns below to satisfy the rules-of-hooks.
  const subscriptionActive = sub?.status === "active";
  useEffect(() => {
    if (!subscriptionActive) return;
    const t = setTimeout(() => navigate("/collective/partner/dashboard"), 3000);
    return () => clearTimeout(t);
  }, [subscriptionActive, navigate]);

  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;
  const me = role.identity;
  const isForbidden = isError && error instanceof ApiError && error.status === 403;

  return (
    <PartnerShell title="Subscription" tier={me.tier} subRole={me.subRole} partnerName={me.identity.name} status={me.status ?? null}>
      {isForbidden && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" data-testid="partner-subscribe-forbidden">
          Subscription management is available to managing partners only.
        </div>
      )}

      {!isForbidden && (
        <>
          {isLoading && <div className="text-sm text-[var(--cv-color-text-muted)]" data-testid="partner-subscribe-loading">Loading…</div>}

          {!isLoading && subscriptionActive && (
            <Card className="p-6 max-w-xl mb-4" data-testid="partner-subscribe-success">
              <div className="text-xs uppercase tracking-wide text-emerald-700">Subscription active</div>
              <p className="mt-1 text-sm text-[var(--cv-color-text-secondary)]">
                Subscription active — you&rsquo;ll be redirected in 3 seconds.
              </p>
              <Button
                className="mt-3"
                onClick={() => navigate("/collective/partner/dashboard")}
                data-testid="button-partner-subscribe-go-dashboard"
              >
                Go to dashboard
              </Button>
            </Card>
          )}

          {!isLoading && comped && (
            <Card className="p-6 max-w-xl mb-4" data-testid="partner-subscribe-comped">
              <div className="text-xs uppercase tracking-wide text-emerald-700">Complimentary membership</div>
              <p className="mt-1 text-sm text-[var(--cv-color-text-secondary)]">
                Your membership is free and {standing?.openEnded ? "open-ended — there is nothing to renew" : `valid until ${formatDate(standing?.grant?.expiresAt ?? null)}`}.
                {standing?.grant?.reason ? ` ${standing.grant.reason}.` : ""}
              </p>
              <p className="mt-1 text-xs text-[var(--cv-color-text-muted)]">
                SPV deployment and other per-use fees still apply.
              </p>
            </Card>
          )}

          {!isLoading && sub && (
            <Card className="p-6 max-w-xl mb-4" data-testid="partner-subscribe-current">
              <div className="text-xs uppercase tracking-wide text-[var(--cv-color-text-muted)]">Active subscription</div>
              <div className="mt-1 text-lg font-semibold text-[var(--cv-color-navy)]">{sub.tierId}</div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <dt className="text-[var(--cv-color-text-muted)]">Amount</dt>
                <dd className="font-mono">{priceLine(sub.amountMinor, sub.currency, sub.billingCycle)}</dd>
                <dt className="text-[var(--cv-color-text-muted)]">Status</dt>
                <dd>{sub.status}</dd>
                <dt className="text-[var(--cv-color-text-muted)]">Renews</dt>
                <dd>{formatDate(sub.currentPeriodEnd)}</dd>
              </dl>
            </Card>
          )}

          {!isLoading && !sub && !comped && (
            <Card className="p-6 max-w-xl" data-testid="partner-subscribe-checkout">
              <p className="text-sm text-[var(--cv-color-text-secondary)] mb-4">
                Consortium partners on a subscription plan unlock the full partner workspace. Choose a billing
                cycle to see your tier-resolved price (set by the admin fee catalogue — never hardcoded).
              </p>
              <div className="flex gap-2 mb-4">
                <Button
                  variant={cycle === "monthly" ? "default" : "outline"}
                  onClick={() => { setCycle("monthly"); setQuote(null); }}
                  data-testid="button-cycle-monthly"
                >
                  Monthly
                </Button>
                <Button
                  variant={cycle === "annual" ? "default" : "outline"}
                  onClick={() => { setCycle("annual"); setQuote(null); }}
                  data-testid="button-cycle-annual"
                >
                  Annual
                </Button>
              </div>

              {/* WAVE 199 · ITEM B (R173.6) — an APPENDED static sibling (R143.1: no
                  copy above is replaced). It is rendered unconditionally and carries
                  the empty string when monthly is offered, so the sibling shape is
                  static for the drop gate — the same construction wave 165 used for
                  `subscribe-cycle-availability` on the billing tab. */}
              <div className="mb-4 text-[11px] text-amber-900" data-testid="w199-partner-cycle-availability">
                {monthlyDisplayAllowed
                  ? ""
                  : "Monthly is not currently available for purchase, so your price is quoted for the cadence the platform sells. An administrator sets this in Admin → Fees."}
              </div>

              <Button
                onClick={() => quoteMut.mutate()}
                disabled={quoteMut.isPending}
                data-testid="button-get-quote"
              >
                Get {effectiveCycle} price
              </Button>

              {quote && (
                <div className="mt-4 rounded-md border border-[var(--cv-color-navy)]/20 bg-[var(--cv-color-surface-2)] p-4" data-testid="partner-subscribe-quote">
                  <div className="text-2xl font-semibold text-[var(--cv-color-navy)]" data-testid="partner-subscribe-quote-price">
                    {priceLine(quote.amountMinor, quote.currency, quote.cycle)}
                  </div>
                  <div className="text-xs text-[var(--cv-color-text-muted)] mt-1">Resolved via {quote.computedVia}.</div>
                  {quote.amountMinor === 0 ? (
                    <div className="mt-2" data-testid="partner-subscribe-free">
                      <p className="text-sm text-[var(--cv-color-text-secondary)]">
                        {(quote.derivation ?? quote.priceDerivation) === "tier_free"
                          ? `Your tier is complimentary${quote.freeAttestationReason ? ` — ${quote.freeAttestationReason}` : ""}. There is nothing to pay.`
                          : "Your membership is set to $0 — there is nothing to pay."}
                      </p>
                      <Button
                        className="mt-3"
                        onClick={() => activateFreeMut.mutate()}
                        disabled={activateFreeMut.isPending}
                        data-testid="button-activate-free-membership"
                      >
                        Activate membership
                      </Button>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-[var(--cv-color-text-secondary)]">
                      Complete checkout through the standard billing flow to activate your subscription.
                    </p>
                  )}
                </div>
              )}
            </Card>
          )}
        </>
      )}
    </PartnerShell>
  );
}
