/**
 * /consortium/pricing — Consortium Partner pricing, INVITATION ONLY.
 *
 * PP2669 · B10 / owner ruling R9: Consortium Partner pricing is shared on
 * invitation and is never published. Until v26.69 this page fetched
 * GET /api/consortium/pricing and rendered the whole tier catalogue; it now
 * NEVER requests that catalogue.
 *
 *   - Unauthenticated, or signed in but not a Consortium Partner → an
 *     explanatory page ("Consortium Partner pricing is shared on invitation")
 *     with the partner sign-in link. No tier, no amount.
 *   - A signed-in Consortium Partner → THEIR OWN effective plan only, read from
 *     GET /api/partner/me (`effectivePlan` — the same resolver the partner
 *     checkout charges through: partner override → tier price). No other tier
 *     is ever named or priced.
 *
 * Money rules: the amount is formatted from its own currency's minor units; an
 * ANNUAL amount goes through `describeAnnualPrice` (the one monthly-equivalent
 * formatter, gated by the admin's display switch); a missing billing period
 * prints no figure (R95). Nothing here is a compiled-in price.
 */
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { useShowMonthlyEquivalent } from "@/lib/priceDisplayPolicy";
import { planTierLabel } from "@/lib/partnerDisplay";
import { describeAnnualPrice, formatMinorForDisplay } from "@shared/pricingDisplay";

const API_BASE = "__PORT_5000__".startsWith("__") ? "" : "__PORT_5000__";

/** The partner sign-in surface (App.tsx `/partner/login`). */
export const PARTNER_SIGN_IN_HREF = "/partner/login";

export const INVITATION_ONLY_TITLE = "Consortium Partner pricing is shared on invitation";

/** The subset of GET /api/partner/me this page reads. */
export interface PartnerSelfPlanView {
  tier: string | null;
  effectivePlan: {
    tier: string;
    price: {
      amountMinor: number;
      currency: string;
      source: string;
      billingPeriod: string | null;
    } | null;
  } | null;
  effectivePlanError?: string | null;
}

export type PartnerSelfResult =
  | { kind: "partner"; me: PartnerSelfPlanView }
  /** 401 (signed out) or 403 (signed in, not a partner) — same explanatory page. */
  | { kind: "not_partner"; status: number }
  | { kind: "error"; status: number };

/**
 * Bare fetch on purpose: a 401 here is an expected answer ("not signed in"),
 * not a session expiry, so it must not go through the global query 401 handler
 * that redirects to /login. The explanatory page is the answer for both 401 and
 * 403.
 */
export async function fetchPartnerSelfPlan(fetchImpl: typeof fetch = fetch): Promise<PartnerSelfResult> {
  const res = await fetchImpl(`${API_BASE}/api/partner/me`, { credentials: "include" });
  if (res.status === 401 || res.status === 403) return { kind: "not_partner", status: res.status };
  if (!res.ok) return { kind: "error", status: res.status };
  const body = (await res.json()) as PartnerSelfPlanView;
  return { kind: "partner", me: body };
}

/** Human label for the partner's tier — the shared partner-surface helper
 *  (wave 129 fence: never print a storage slug, never write another helper). */
export function tierLabel(slug: string | null | undefined): string {
  return slug ? planTierLabel(slug) : "Your plan";
}

export interface OwnPlanPriceView {
  /** The headline string, or null when no figure may be printed. */
  headline: string | null;
  /** Why no figure is printed, when `headline` is null. */
  reason: string | null;
  /** Secondary line (e.g. the annual total when the monthly equivalent is the headline). */
  detail: string | null;
}

/**
 * Pure: the partner's own price → the words on the card. Exported for tests.
 */
export function describeOwnPlanPrice(
  price: NonNullable<NonNullable<PartnerSelfPlanView["effectivePlan"]>["price"]> | null | undefined,
  showMonthlyEquivalent: boolean,
): OwnPlanPriceView {
  if (!price) {
    return {
      headline: null,
      reason: "Your plan has no price on record yet. Your Capavate contact sets it.",
      detail: null,
    };
  }
  if (price.amountMinor === 0 && price.source === "partner_override") {
    return { headline: "Complimentary", reason: null, detail: "No subscription charge applies to your account." };
  }
  if (price.billingPeriod === "annual") {
    const d = describeAnnualPrice(price.amountMinor, { showMonthlyEquivalent, currency: price.currency });
    return d.monthlyEquivalentShown
      ? { headline: d.headline, reason: null, detail: d.qualifier }
      : { headline: d.headline, reason: null, detail: null };
  }
  if (price.billingPeriod === "monthly") {
    return {
      headline: `${formatMinorForDisplay(price.amountMinor, price.currency)} per month`,
      reason: null,
      detail: null,
    };
  }
  /* R95 — no cadence on record: print no figure rather than guess a period. */
  return {
    headline: null,
    reason: "Your plan's billing period is not on record yet, so no amount is shown. Your Capavate contact can confirm it.",
    detail: null,
  };
}

function InvitationOnly({ signedIn }: { signedIn: boolean }) {
  return (
    <Card data-testid="consortium-pricing-invitation-only">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-lg">{INVITATION_ONLY_TITLE}</CardTitle>
          <Badge variant="outline">Invite only</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">Pricing is not currently published.</p>
        <p>
          Consortium Partner plans are agreed with each partner when they are invited, so they are not published.
          {signedIn
            ? " This account is not a Consortium Partner account. Sign in with the account your invitation was sent to."
            : " If you have been invited, sign in to see your own plan."}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild data-testid="consortium-pricing-sign-in">
            <Link href={PARTNER_SIGN_IN_HREF}>Partner sign in</Link>
          </Button>
          <Button asChild variant="outline" data-testid="consortium-pricing-apply">
            <Link href="/apply/consortium">Apply to become a partner</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function OwnPlan({ me, showMonthlyEquivalent }: { me: PartnerSelfPlanView; showMonthlyEquivalent: boolean }) {
  const plan = me.effectivePlan;
  const slug = plan?.tier ?? me.tier;
  const view = describeOwnPlanPrice(plan?.price ?? null, showMonthlyEquivalent);
  return (
    <Card data-testid="consortium-pricing-own-plan">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-lg" data-testid="consortium-pricing-own-tier">
            {tierLabel(slug)}
          </CardTitle>
          {plan?.price?.source === "partner_override" ? <Badge variant="outline">Your agreed price</Badge> : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {view.headline ? (
          <div className="text-2xl font-semibold" data-testid="consortium-pricing-own-price">
            {view.headline}
          </div>
        ) : (
          <div className="text-sm text-muted-foreground" data-testid="consortium-pricing-own-price-unavailable">
            {view.reason}
          </div>
        )}
        {view.detail ? (
          <div className="text-sm text-muted-foreground" data-testid="consortium-pricing-own-price-detail">
            {view.detail}
          </div>
        ) : null}
        {!plan && me.effectivePlanError ? (
          <div className="text-xs text-muted-foreground" data-testid="consortium-pricing-own-plan-error">
            {me.effectivePlanError}
          </div>
        ) : null}
        <ul className="space-y-1 text-sm text-muted-foreground">
          <li>Consortium partner workspace</li>
          <li>Member directory presence</li>
          <li>Deal attribution &amp; revenue share</li>
        </ul>
        <p className="text-xs text-muted-foreground">
          This is your own plan. Other partners' plans are agreed individually and are not shown.
        </p>
      </CardContent>
    </Card>
  );
}

export default function ConsortiumPricing() {
  const showMonthlyEquivalent = useShowMonthlyEquivalent();
  const { data, isLoading, isError } = useQuery<PartnerSelfResult>({
    queryKey: ["/api/partner/me", "consortium-pricing"],
    queryFn: () => fetchPartnerSelfPlan(),
    retry: false,
  });

  return (
    <div className="container mx-auto px-4 py-8 max-w-3xl" data-testid="consortium-pricing">
      <PageHeader
        title="Consortium Partner Pricing"
        subtitle="Consortium Partner plans are shared on invitation."
      />
      {isLoading ? (
        <p className="text-sm text-muted-foreground" data-testid="consortium-pricing-loading">
          Loading pricing…
        </p>
      ) : null}
      {isError || data?.kind === "error" ? (
        <div className="text-sm text-rose-600" data-testid="consortium-pricing-error">
          Could not load pricing. Please retry.
        </div>
      ) : null}
      {data?.kind === "not_partner" ? <InvitationOnly signedIn={data.status === 403} /> : null}
      {data?.kind === "partner" ? <OwnPlan me={data.me} showMonthlyEquivalent={showMonthlyEquivalent} /> : null}
    </div>
  );
}
