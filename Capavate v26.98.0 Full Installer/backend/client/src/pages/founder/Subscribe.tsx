/**
 * v25.27 — Founder subscription gate page (FULLY DATA-DRIVEN).
 *
 * PRE-v25.27 BUG (Avi found 16-Jun-2026):
 * --------------------------------------
 * This page shipped a hardcoded `PLANS` array (Free/Pro/Scale/Enterprise with
 * fixed prices $0/$2,988/$9,000/$24,000) and submitted `tierId:
 * "founder_capavate_annual"` regardless of selection. Every founder was
 * charged $840 even though the UI showed up to $24,000.
 *
 * v25.27 FIX:
 * -----------
 * Per the standing rule "Pricing plans are determined from the Admin area —
 * never hardcoded", this page now:
 *
 *   1. Fetches the live tier catalog from `GET /api/billing/tiers` which
 *      reads from the admin-editable, DB-backed `pricingModelStore`.
 *   2. Renders each tier card from the server response (price, name, features
 *      all come from the admin's published configuration).
 *   3. Submits the EXACT tier id (or slug) the founder selected — no rewriting.
 *   4. Shows an empty-state UI if the admin hasn't published any tiers yet.
 *
 * Source code contains ZERO pricing numbers, ZERO feature lists, ZERO tier names.
 *
 * Airwallex hosted-checkout flow is unchanged from v24.2: card data never
 * touches Capavate.
 */
import { useState, useEffect } from "react";
import { useLocation, Redirect, Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2, Lock, CreditCard, ShieldCheck, Sparkles,
  Building2, ExternalLink, LogOut, AlertTriangle,
} from "lucide-react";
import { ApiError, apiRequest, queryClient } from "@/lib/queryClient";
import { invalidateAccessProfiles } from "@/lib/accessProfile"; /* API hub Wave 3, review B-MF-02 */
import { useToast } from "@/hooks/use-toast";
import { useEntitlement } from "@/lib/entitlement";
import { useActiveCompany } from "@/lib/useActiveCompany";
import { consumeResumeTarget } from "@/lib/roundDraftStorage";
/* WAVE 199 · ITEM B (R173.6) — whether a monthly figure may be shown is the
   admin's decision, read live. See client/src/lib/priceDisplayPolicy.ts. */
import { usePriceDisplayPolicy } from "@/lib/priceDisplayPolicy";
import { describeAnnualPrice } from "@shared/pricingDisplay";
import { Input } from "@/components/ui/input";
import { useRef } from "react";
import { useCompanyReferralQuote, CompanyReferralQuoteNotice } from "@/components/partner/CompanyReferralQuote";
import { LegalConsentCheckbox, type LegalConsentCheckboxRef } from "@/components/LegalConsentCheckbox";
import capavateLogoUrl from "@/assets/capavate-logo.png";
import { formatMinor } from "@/lib/currency";
import { serverRefusalMessage, serverRefusalMessageFromBody } from "@/lib/serverRefusalMessage"; /* WAVE 73 · ITEM 1 */
import { SponsorshipEndDateBlock, SponsorshipEndedBlock, SponsorshipUnavailableNotice, sponsorshipRunning, useSponsorshipNotice } from "@/components/founder/PartnerSponsorshipNotice"; /* Partner API hub W2: a membership a partner includes */
import {
  extractPartnerReferralApplied,
  PartnerReferralAppliedNotice,
  type AppliedPartnerReferral,
} from "@/components/PaymentSurface";

/* ---------- Types ---------- */
interface Subscription {
  companyId: string;
  status: string;
  plan: string;
  annualAmountMinor: number;
  currency: string;
  renewsOn: string;
  cardLast4: string | null;
  trialEndsOn?: string;
}

/* ---------- BillingTier — shape returned by GET /api/billing/tiers ----------
 * v25.27: this is what the server returns from `pricingTiersStore.listTiers()`,
 * which reads from the admin-editable `pricingModelStore`. */
interface BillingTier {
  id: string;
  slug: string;
  name: string;
  /* PP2669 · A9 (PP-15) — OPTIONAL. The server omits this key when the live
     pricing model does not offer a monthly cadence (it used to carry
     `annual ÷ 12`, a figure no admin set). Every reader below treats absence as
     "no monthly price on record", never as zero and never as a derived amount. */
  monthlyPriceCents?: number;
  annualPriceCents: number;
  /* PP2669 · A9 — the cadences the model actually sells, derived server-side. */
  offeredCadences?: Array<"monthly" | "annual" | "biennial" | "one_time" | "perpetual">;
  currency: string;
  status: "live" | "draft" | "preview" | "deprecated";
  billingCycle?: "monthly" | "annual" | "biennial" | "one_time" | "perpetual";
  /** v25.43 F12 — DB-backed plan description from pricing_models.description. */
  description?: string;
}

/* PP2669 · B7 — POST /api/billing/plan/quote response (no reservation made). */
interface DiscountQuoteView {
  ok: true;
  tierId: string;
  code: string | null;
  kind: "percent" | "flat_minor" | "trial_extension_days" | null;
  listMinor: number;
  discountMinor: number;
  netMinor: number;
  currency: string;
  trialDays: number | null;
  selectedOffer?: "referral" | "discount" | "none" | null;
  offerExplanation?: string;
  partnerReferralDiscount?: {
    applied: boolean;
    partnerName?: string;
    discountMinor?: number;
    currency?: string;
    reason?: string;
  };
}

/* PP2669 · B9 — the live "show monthly equivalent" display flag. Read
   defensively (an older server omits it) and FAIL CLOSED to false; the server's
   GET /api/billing/tiers echo is the fallback while the policy query loads. */
function useShowMonthlyEquivalentFlag(serverEcho: unknown): boolean {
  const policy = usePriceDisplayPolicy() as { showMonthlyEquivalent?: unknown } | null;
  if (typeof policy?.showMonthlyEquivalent === "boolean") return policy.showMonthlyEquivalent;
  return serverEcho === true;
}

/* ---------- Helpers ---------- */

/** v25.28 — lazy-load Airwallex Components SDK from their official CDN.
 *
 * We don't want every page in the app to ship the SDK. This injects the script
 * tag on demand the first time the founder clicks "Continue to Airwallex".
 * Idempotent: returns the same Promise on subsequent calls. */
let _airwallexSdkPromise: Promise<void> | null = null;
function loadAirwallexSDK(): Promise<void> {
  if (_airwallexSdkPromise) return _airwallexSdkPromise;
  if (typeof window !== "undefined" && (window as any).AirwallexComponentsSDK?.init) {
    _airwallexSdkPromise = Promise.resolve();
    return _airwallexSdkPromise;
  }
  _airwallexSdkPromise = new Promise<void>((resolve, reject) => {
    if (typeof document === "undefined") return reject(new Error("no_document"));
    const existing = document.getElementById("airwallex-sdk") as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("airwallex_sdk_load_error")));
      if ((window as any).AirwallexComponentsSDK?.init) resolve();
      return;
    }
    const s = document.createElement("script");
    s.id = "airwallex-sdk";
    s.async = true;
    s.src = "https://static.airwallex.com/components/sdk/v1/index.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("airwallex_sdk_load_error"));
    document.head.appendChild(s);
  });
  return _airwallexSdkPromise;
}

/* WAVE 21 ITEM 5: /100 with 0 fraction digits. The 0 was a deliberate
   "whole prices only" choice for USD plan tiers, but combined with /100
   it rendered JPY 100x low AND truncated. formatMinor uses the currency
   exponent, so USD tiers keep their cents and JPY shows whole yen. */
function fmtMoney(minor: number, currency = "USD"): string {
  return formatMinor(minor, currency, { locale: "en-US" });
}

function isFreeTier(t: BillingTier): boolean {
  /* PP2669 · A9 — an absent monthly price is not a price of zero; a tier is free
     only when every price it DOES carry is zero. */
  return t.annualPriceCents === 0 && (t.monthlyPriceCents === undefined || t.monthlyPriceCents === 0);
}

/* ---------- Plan card (renders an admin-configured tier) ---------- */
function PlanCard({
  tier,
  selected,
  onSelect,
  showMonthlyEquivalent,
}: {
  tier: BillingTier;
  selected: boolean;
  onSelect: () => void;
  showMonthlyEquivalent: boolean;
}) {
  const isFree = isFreeTier(tier);
  /* PP2669 · B9 (owner direction, R173.6 reversed) — the card never divides an
     annual price itself. `describeAnnualPrice` is the only sanctioned divider and
     honours the live display flag: flag on → "$X per month" under the annual
     figure; flag off → nothing extra. The annual (charged) figure always shows. */
  const display = !isFree && Number.isInteger(tier.annualPriceCents) && tier.annualPriceCents >= 0
    ? describeAnnualPrice(tier.annualPriceCents, { showMonthlyEquivalent, currency: tier.currency })
    : null;

  return (
    <button
      type="button"
      onClick={onSelect}
      data-testid={`plan-card-${tier.slug}`}
      className={`w-full text-left p-4 rounded-lg border-2 transition-all ${
        selected
          ? "border-[hsl(0_100%_40%)] bg-[hsl(0_100%_40%)]/5"
          : "border-border hover:border-[hsl(0_100%_40%)]/40"
      }`}
    >
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-[hsl(0_100%_40%)]" />
          <div>
            <div className="font-semibold text-sm">{tier.name}</div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold font-mono tabular-nums">
            {isFree ? "Free" : fmtMoney(tier.annualPriceCents, tier.currency)}
          </div>
          {!isFree && (
            <>
              <div className="text-[10px] text-muted-foreground">/ year</div>
              {/* PP2669 · B9 — monthly equivalent only via describeAnnualPrice. */}
              {display?.monthlyEquivalentShown && (
              <div className="text-[10px] text-muted-foreground" data-testid={`plan-monthly-equivalent-${tier.slug}`}>
                ({display.headline})
              </div>
              )}
            </>
          )}
        </div>
      </div>
      {/* v25.43 F12 — render the admin-configured plan description beneath the
          price line. When the tier has no description we render nothing (clean
          empty state, no placeholder copy). */}
      {tier.description && tier.description.trim().length > 0 && (
        <p className="text-xs text-muted-foreground mt-1" data-testid={`plan-description-${tier.slug}`}>
          {tier.description}
        </p>
      )}
    </button>
  );
}

/* ---------- Empty state — admin hasn't published any tiers yet ---------- */
function NoTiersState() {
  return (
    <Card className="border-amber-200 bg-amber-50">
      <CardContent className="p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-semibold text-sm mb-1 text-amber-900">
              Subscription plans are being configured
            </h3>
            <p className="text-xs text-amber-800 mb-3">
              No plans have been published yet. Your administrator needs to set
              prices in /admin/fees before you can subscribe. Please
              check back shortly, or contact your administrator.
            </p>
            <p className="text-[11px] text-amber-700">
              This platform intentionally ships with no source-baked prices —
              everything you see here is what your admin has configured.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/* ---------- Main component ---------- */
export default function FounderSubscribe() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { data: entCtx } = useEntitlement();
  const companyId = entCtx?.founder?.activeCompanyId ?? "";
  /* Partner API hub W2: while a partner's sponsorship is running for this company the checkout action is
     not offered; the page states who includes the membership and until which date instead. The action
     waits for this read, so it is never on the page before the answer is known. */
  const sponsorshipNotice = useSponsorshipNotice(companyId);

  /* v25.43 R3-8 — Subscribe gate (evaluated below, after all hooks, to honour
   * the Rules of Hooks). Per Ozan's QA (EDITS-version2-CAPAVATE.pptx, slide 1):
   * "If the user does not have a registered company, GO DIRECTLY to the Add
   * Company page. No need to show this page at all." */
  const companies = entCtx?.founder?.companies ?? [];
  const noCompany = !!entCtx && companies.length === 0;

  /* v25.45 ROUND 2 (BLOCKER 2) — self-serve workspace revival. The archived
   * dashboard banner links here as /founder/subscribe?reactivate=1. When that
   * flag is present we (a) render "Reactivate {companyName}" instead of "Choose
   * your plan", (b) show a reactivation notice, (c) pre-select the founder's
   * last_active_plan, and (d) on successful payment call
   * POST /api/founder/workspace/reactivate to clear the archive flags before
   * routing to the dashboard. */
  const isReactivate = typeof window !== "undefined"
    && new URLSearchParams(window.location.search).get("reactivate") === "1";

  const { data: archiveState } = useQuery<{
    ok: boolean; companyName: string | null; lastActivePlan: string | null; archiveStatus: string;
  }>({
    queryKey: ["/api/founder/workspace/archive-state", companyId],
    queryFn: async () =>
      (await apiRequest("GET", `/api/founder/workspace/archive-state?companyId=${companyId}`)).json(),
    retry: false,
    enabled: isReactivate && !!companyId,
  });
  const reactivateCompanyName = archiveState?.companyName ?? "";
  const lastActivePlan = archiveState?.lastActivePlan ?? "";

  /* v25.27 — fetch the admin-configured tier list. */
  const {
    data: tiersData,
    isLoading: tiersLoading,
    error: tiersError,
  } = useQuery<{ ok: boolean; tiers: BillingTier[] } | BillingTier[]>({
    queryKey: ["/api/billing/tiers"],
    queryFn: async () => (await apiRequest("GET", "/api/billing/tiers")).json(),
    retry: 1,
  });

  /* Normalize: the existing /api/billing/tiers route returns a bare array;
   * we also support `{ ok, tiers }` shape in case server-side gets updated. */
  const tiers: BillingTier[] = Array.isArray(tiersData)
    ? tiersData
    : (tiersData?.tiers ?? []);
  /* PP2669 · B9 — order summary and plan cards share one display flag. */
  const showMonthlyEquivalent = useShowMonthlyEquivalentFlag(
    Array.isArray(tiersData) ? undefined : (tiersData as { showMonthlyEquivalent?: unknown } | undefined)?.showMonthlyEquivalent,
  );

  const [selectedTierId, setSelectedTierId] = useState<string>("");

  /* Auto-select first non-free tier on first load (or first free tier if all are free). */
  useEffect(() => {
    if (!selectedTierId && tiers.length > 0) {
      const recommended = tiers.find((t) => !isFreeTier(t)) ?? tiers[0];
      setSelectedTierId(recommended.id);
    }
  }, [tiers, selectedTierId]);

  /* v25.45 ROUND 2 (BLOCKER 2) — in the reactivate flow, pre-select the
   * founder's last_active_plan (matched by tier id OR slug) once both the tier
   * list and the archive-state have loaded. */
  useEffect(() => {
    if (!isReactivate || !lastActivePlan || tiers.length === 0) return;
    const match = tiers.find(
      (t) => t.id === lastActivePlan || t.slug === lastActivePlan,
    );
    if (match) setSelectedTierId(match.id);
  }, [isReactivate, lastActivePlan, tiers]);

  const selectedTier = tiers.find((t) => t.id === selectedTierId);
  const billingCycle = "annual" as const;
  const referralQuote = useCompanyReferralQuote(companyId, selectedTier?.id, billingCycle,
    !!selectedTier && !isFreeTier(selectedTier));

  /* PP2669 · B7 (R10) — optional discount code. "Apply" asks the server for an
     exact quote (POST /api/billing/plan/quote, nothing reserved); the checkout
     then forwards the applied code and the server reserves one use before it
     mints the payment for the NET amount. Every refusal shows the server's own
     sentence (invalid / expired / exhausted / not for this plan / not stackable
     with a referral / below the payment minimum). */
  const [discountInput, setDiscountInput] = useState("");
  const discountInputRef = useRef(discountInput);
  discountInputRef.current = discountInput;
  const [appliedDiscount, setAppliedDiscount] = useState<{
    quote: DiscountQuoteView;
    typedCode: string;
  } | null>(null);
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [retryingTypedCode, setRetryingTypedCode] = useState<string | null>(null);
  const [checkoutAppliedReferral, setCheckoutAppliedReferral] = useState<AppliedPartnerReferral | null>(null);
  useEffect(() => {
    // A quote is for one plan; switching plans drops it (the code text stays).
    setAppliedDiscount((cur) => (cur && cur.quote.tierId !== selectedTierId ? null : cur));
    setRetryingTypedCode(null);
    setCheckoutAppliedReferral(null);
  }, [selectedTierId]);

  const canAutoQuotePartnerReferral =
    !!companyId &&
    !!selectedTier &&
    !isFreeTier(selectedTier) &&
    !sponsorshipNotice.loading &&
    !sponsorshipNotice.unavailable &&
    !sponsorshipRunning(sponsorshipNotice.facts);

  const autoPartnerQuoteQ = useQuery<DiscountQuoteView>({
    queryKey: [
      "/api/billing/plan/quote",
      "partner-referral-auto",
      companyId,
      selectedTier?.id ?? "",
      billingCycle,
    ],
    enabled: canAutoQuotePartnerReferral,
    retry: false,
    queryFn: async () => {
      const res = await apiRequest("POST", "/api/billing/plan/quote", {
        tierId: selectedTier!.id,
        companyId,
        billingCycle,
      });
      return res.json();
    },
  });

  const isFree = !!(selectedTier && isFreeTier(selectedTier));
  const confirmedTypedEntry =
    appliedDiscount && selectedTier && appliedDiscount.quote.tierId === selectedTier.id
      ? appliedDiscount
      : null;
  const confirmedTypedQuote = confirmedTypedEntry?.quote ?? null;
  const confirmedSubmittedTypedCode = confirmedTypedEntry?.typedCode ?? null;
  const typedDiscountWon =
    Boolean(confirmedTypedQuote) && confirmedTypedQuote!.selectedOffer !== "referral";
  const confirmedDiscountCode = typedDiscountWon ? confirmedTypedQuote?.code ?? null : null;
  const autoQuoteForSelectedTier =
    !confirmedTypedQuote &&
    selectedTier &&
    autoPartnerQuoteQ.isSuccess &&
    !autoPartnerQuoteQ.isError &&
    !autoPartnerQuoteQ.isFetching &&
    autoPartnerQuoteQ.data?.tierId === selectedTier.id &&
    typeof autoPartnerQuoteQ.data.netMinor === "number" &&
    typeof autoPartnerQuoteQ.data.currency === "string"
      ? autoPartnerQuoteQ.data
      : null;
  const autoAppliedQuote =
    autoQuoteForSelectedTier?.partnerReferralDiscount?.applied === true
      ? autoQuoteForSelectedTier
      : null;
  const winningDiscountQuote = typedDiscountWon ? confirmedTypedQuote : autoAppliedQuote;
  const confirmedQuote = confirmedTypedQuote ?? autoQuoteForSelectedTier;
  const referralQuoteCurrentOk =
    referralQuote.isSuccess &&
    !referralQuote.isError &&
    !referralQuote.isFetching &&
    !!referralQuote.data &&
    !referralQuote.data.checkoutBlocked;
  const freshReferralData = referralQuoteCurrentOk ? referralQuote.data : undefined;
  const referralOfferSelected =
    !winningDiscountQuote &&
    (confirmedQuote?.selectedOffer === "referral" ||
      (!confirmedQuote &&
        Boolean(freshReferralData?.enrolled && (freshReferralData.eligible || freshReferralData.canResume))));
  const confirmedSelectedOffer: "referral" | "discount" | "none" | null = !selectedTier || isFree
    ? null
    : confirmedTypedQuote
      ? confirmedTypedQuote.selectedOffer ?? "discount"
      : autoQuoteForSelectedTier?.selectedOffer
        ? autoQuoteForSelectedTier.selectedOffer
        : autoAppliedQuote
          ? "discount"
          : referralOfferSelected
            ? "referral"
            : autoQuoteForSelectedTier
              ? "none"
              : null;
  const confirmedQuotedNetMinor: number | null =
    !selectedTier || isFree
      ? null
      : winningDiscountQuote && winningDiscountQuote.tierId === selectedTier.id
        ? winningDiscountQuote.netMinor
        : confirmedQuote && confirmedQuote.tierId === selectedTier.id
          ? confirmedQuote.netMinor
          : typeof freshReferralData?.netMinor === "number"
            ? freshReferralData.netMinor
            : null;
  const confirmedQuotedCurrency: string | null =
    !selectedTier || isFree
      ? null
      : winningDiscountQuote && winningDiscountQuote.tierId === selectedTier.id
        ? winningDiscountQuote.currency
        : confirmedQuote && confirmedQuote.tierId === selectedTier.id
          ? confirmedQuote.currency
          : typeof freshReferralData?.currency === "string"
            ? freshReferralData.currency
            : null;
  const activePartnerReferral =
    checkoutAppliedReferral ??
    (winningDiscountQuote ? extractPartnerReferralApplied(winningDiscountQuote) : null);
  const discountQuoteMut = useMutation({
    mutationFn: async (code: string): Promise<DiscountQuoteView> => {
      const res = await apiRequest("POST", "/api/billing/plan/quote", {
        tierId: selectedTier?.id,
        companyId,
        billingCycle: "annual",
        discountCode: code,
      });
      return res.json();
    },
    onSuccess: (q, submittedCode) => {
      const currentRaw = discountInputRef.current.trim();
      const currentCode = currentRaw.toUpperCase();
      const submittedNormalized = submittedCode.trim().toUpperCase();
      const responseCode =
        typeof q.code === "string" && q.code.trim() !== ""
          ? q.code.trim().toUpperCase()
          : submittedNormalized;
      if (!currentCode || currentCode !== responseCode || currentCode !== submittedNormalized) {
        return;
      }
      setDiscountError(null);
      setCheckoutAppliedReferral(null);
      setAppliedDiscount({ quote: q, typedCode: currentRaw });
    },
    onError: (e: unknown, submittedCode: string) => {
      const currentCode = discountInputRef.current.trim().toUpperCase();
      if (!currentCode || currentCode !== submittedCode.trim().toUpperCase()) {
        discountQuoteMut.reset();
        return;
      }
      setAppliedDiscount(null);
      setDiscountError(serverRefusalMessage(e) ?? (e as Error)?.message ?? "This discount code could not be applied.");
    },
    onSettled: (_data, _error, submittedCode) => {
      const settledNormalized = submittedCode.trim().toUpperCase();
      setRetryingTypedCode((cur) => (cur === settledNormalized ? null : cur));
    },
  });
  useEffect(() => {
    const currentNormalized = discountInput.trim().toUpperCase();
    setRetryingTypedCode((cur) => (cur && cur !== currentNormalized ? null : cur));
    if (discountQuoteMut.isError) {
      discountQuoteMut.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discountInput]);

  const {
    data: subData,
    isSuccess: subRead,
    isError: subErrored,
    error: subError,
  } = useQuery<{ ok: boolean; subscription: Subscription }>({
    queryKey: ["/api/founder/subscription", companyId],
    queryFn: async () => (await apiRequest("GET", `/api/founder/subscription?companyId=${companyId}`)).json(),
    retry: false,
    enabled: !!companyId,
  });
  /* AM-W6-16 (post-build review A-M1) — the server answers 404 when the company
     has no subscription on record; that is the only refusal that means "no
     plan". Any other failure means the plan could not be read, and the page
     says so instead of asserting absence. */
  const subNoneOnRecord = subErrored && subError instanceof ApiError && subError.status === 404;
  const subReadFailed = subErrored && !subNoneOnRecord;

  /* v26.87.0 CAP-08 / CAP-26 — name the company this page is about, say why it
     is here, and say so when the company already has the annual plan. Every
     fact is the server's: the company name from the session, the plan label
     from the active-company read, the subscription status from the
     subscription read. */
  const activeCompanyQuery = useActiveCompany();
  const noticeCompanyName = companies.find((c) => c.companyId === companyId)?.companyName ?? "";
  const onFreePlan = activeCompanyQuery.data?.company?.billing?.plan === "Founder Free";
  const subStatus = subData?.subscription?.status ?? null;
  const onAnnualPlan =
    !onFreePlan && (subStatus === "active" || subStatus === "comped" || subStatus === "cancel_at_period_end");
  const showNoPlanNotice = !onFreePlan && !onAnnualPlan && (subRead || subNoneOnRecord) && activeCompanyQuery.isSuccess;
  const showPlanReadFailed = !onFreePlan && subReadFailed && activeCompanyQuery.isSuccess;

  /* Airwallex hosted checkout mutation. */
  const checkoutMut = useMutation({
    mutationFn: async () => {
      if (!selectedTier) {
        const e = new Error("NO_TIER_SELECTED");
        (e as Error & { code?: string }).code = "NO_TIER_SELECTED";
        throw e;
      }

      if (isFreeTier(selectedTier)) {
        const res = await apiRequest("POST", "/api/founder/subscription/activate-free", {});
        return res.json();
      }

      if (!companyId) {
        const e = new Error("COMPANY_NOT_READY");
        (e as Error & { code?: string }).code = "COMPANY_NOT_READY";
        throw e;
      }

      /* v25.27 — send the exact tier id the admin has published; the server's
       * pricingTiersStore.getById() resolves it against pricingModelStore. */
      const referralFields =
        !isFree && (!typedDiscountWon || referralQuoteCurrentOk)
          ? referralQuote.requestFields()
          : {};
      const res = await apiRequest("POST", "/api/billing/plan", {
        tierId: selectedTier.id,
        companyId,
        billingCycle,
        ...referralFields,
        ...(!isFree && confirmedSubmittedTypedCode
          ? { discountCode: confirmedSubmittedTypedCode }
          : {}),
        ...(!isFree && confirmedSelectedOffer
          ? {
              selectedOffer: confirmedSelectedOffer,
              ...(typeof confirmedQuotedNetMinor === "number"
                ? { quotedNetMinor: confirmedQuotedNetMinor }
                : {}),
              ...(typeof confirmedQuotedCurrency === "string" && confirmedQuotedCurrency
                ? { quotedCurrency: confirmedQuotedCurrency }
                : {}),
            }
          : {}),
      });
      return res.json();
    },
    onSuccess: async (data) => {
      setCheckoutAppliedReferral(extractPartnerReferralApplied(data));
      if (data?.paymentPendingReconciliation) {
        if (data.returnUrl) { window.location.href = data.returnUrl; return; }
        toast({ title: "Payment confirmation pending", description: data.message });
        return;
      }
      /* v25.28 — Airwallex.js redirectToCheckout integration.
       *
       * BEFORE v25.28: the server returned a fabricated `hostedPaymentPageUrl`
       * like `https://checkout.airwallex.com/checkout?...` which doesn't exist.
       * The browser landed on a blank page, the PaymentIntent stayed in
       * "Created" status forever, and no card was ever charged.
       *
       * AFTER v25.28: the server returns `data.airwallex = { intent_id,
       * client_secret, currency, successUrl, env }`. We load Airwallex's
       * official Components SDK from their CDN, init it, and call
       * payments.redirectToCheckout(...) which takes the user to the REAL
       * Airwallex-hosted checkout page where they enter a card and pay.
       *
       * Reference: https://www.airwallex.com/docs/payments/get-started/quickstart
       */
      if (data?.airwallex?.intent_id && data?.airwallex?.client_secret) {
        try {
          legalConsentRef.current?.recordConsent().catch(() => null);
          await loadAirwallexSDK();
          // window.AirwallexComponentsSDK is provided by the CDN script.
          const sdk = (window as any).AirwallexComponentsSDK;
          if (!sdk?.init) throw new Error("AirwallexComponentsSDK not available after load");
          const { payments } = await sdk.init({
            env: data.airwallex.env || "demo",
            enabledElements: ["payments"],
          });
          payments.redirectToCheckout({
            env: data.airwallex.env || "demo",
            mode: "payment",
            currency: data.airwallex.currency,
            intent_id: data.airwallex.intent_id,
            client_secret: data.airwallex.client_secret,
            successUrl: data.airwallex.successUrl,
          });
          return;
        } catch (sdkErr: any) {
          toast({
            title: "Payment redirect failed",
            description: sdkErr?.message ?? "Could not redirect to Airwallex. Please try again.",
            variant: "destructive",
          });
          return;
        }
      }
      /* v25.28 stub-mode fallback — server still emits hostedPaymentPageUrl in
       * stub mode pointing at our own BillingReturn page. */
      if (data?.hostedPaymentPageUrl) {
        legalConsentRef.current?.recordConsent().catch(() => null);
        window.location.href = data.hostedPaymentPageUrl;
        return;
      }
      if (data.ok) {
        queryClient.invalidateQueries({ queryKey: ["/api/founder/subscription"] });
        queryClient.invalidateQueries({ queryKey: ["/api/founder/active-company"] });
        queryClient.invalidateQueries({ queryKey: ["/api/founder/companies"] });
        queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
        /* API hub Wave 3 (review B-MF-02): a network company that has just paid is effectively full; forget the
           cached access profile so the dashboard's locks follow without a reload. */
        invalidateAccessProfiles(queryClient);
        legalConsentRef.current?.recordConsent().catch(() => null);
        // v25.45 ROUND 2 (BLOCKER 2) — on successful payment in the reactivate
        // flow, clear the archive flags BEFORE routing to the dashboard so the
        // archived banner does not reappear. Failure to reactivate surfaces a
        // toast and keeps the founder on the page to retry.
        if (isReactivate && companyId) {
          try {
            const rr = await apiRequest("POST", "/api/founder/workspace/reactivate", { companyId });
            const rj = await rr.json();
            /* WAVE 73 · ITEM 1 · R58 — THE FOUNDER-FACING ONE. This read `rj.error`
               only, so a founder who had just PAID and whose workspace could not
               be un-archived was told `reactivate_failed` — a literal enum — in a
               toast, while whatever the server explained sat unread in `message`
               beside it. `serverRefusalMessageFromBody` reads that sentence; the
               old `rj?.error ?? "reactivate_failed"` chain is kept UNDERNEATH it
               unchanged, so a body with no explanation still says exactly what it
               said before (R44: ADD, do not replace). */
            if (!rj?.ok) throw new Error(serverRefusalMessageFromBody(rj) ?? rj?.error ?? "reactivate_failed");
            queryClient.invalidateQueries({ queryKey: ["/api/founder/workspace/archive-state"] });
            queryClient.invalidateQueries({ queryKey: ["/api/founder/workspace/archive-status"] });
            toast({ title: "Workspace reactivated", description: "Welcome back — your workspace is active again." });
            /* RL2779 W-9 — back to the round the founder was registering, if the
               resume marker is safe and theirs; otherwise the dashboard as before. */
            navigate(consumeResumeTarget({ userId: entCtx?.userId, companyId }) ?? "/founder/dashboard");
            return;
          } catch (reErr: any) {
            toast({
              title: "Reactivation failed",
              /* WAVE 73 · ITEM 1 — when the failure arrived as an `ApiError` from
                 `apiRequest`, `reErr.message` is the GENERIC 240-character
                 substitute `queryClient` installs, not the server's sentence
                 (Wave 69 §2). Read the payload first, exactly as Wave 69's
                 consumers do; the existing fallbacks are untouched. */
              description: serverRefusalMessage(reErr) ?? reErr?.message ?? "Payment succeeded but we could not reactivate the workspace. Please retry.",
              variant: "destructive",
            });
            return;
          }
        }
        toast({ title: "Subscribed!", description: "Your subscription is now active." });
        navigate(consumeResumeTarget({ userId: entCtx?.userId, companyId }) ?? "/founder/dashboard");
      } else {
        toast({ title: "Payment failed", description: data.error ?? "Please try again.", variant: "destructive" });
      }
    },
    onError: (e: any) => {
      const code = e?.code ?? (e?.payload as { error?: string } | undefined)?.error ?? "";
      if (code === "REFERRAL_QUOTE_STALE") {
        const staleTypedCode = confirmedSubmittedTypedCode;
        const currentInputTrimmed = discountInputRef.current.trim();
        setAppliedDiscount(null);
        void referralQuote.refetch();
        void autoPartnerQuoteQ.refetch();
        if (
          staleTypedCode &&
          currentInputTrimmed &&
          currentInputTrimmed.toUpperCase() === staleTypedCode.trim().toUpperCase() &&
          companyId
        ) {
          setRetryingTypedCode(currentInputTrimmed.toUpperCase());
          discountQuoteMut.mutate(currentInputTrimmed);
        }
      }
      if (code === "COMPANY_NOT_READY") {
        toast({
          title: "Complete company setup first",
          description: "Your active company isn't loaded yet. Refresh the page, or finish company onboarding before subscribing.",
          variant: "destructive",
        });
      } else if (code === "NO_TIER_SELECTED") {
        toast({ title: "Select a plan first", description: "Please select a subscription plan.", variant: "destructive" });
      } else if (code === "gateway_not_configured" || e?.message?.includes("gateway_not_configured")) {
        toast({ title: "Payment gateway not configured", description: "Contact your administrator to enable payments.", variant: "destructive" });
      } else {
        toast({
          title: "Payment failed",
          description: serverRefusalMessage(e) ?? e?.message ?? "Please try again.",
          variant: "destructive",
        });
      }
    },
  });

  const legalConsentRef = useRef<LegalConsentCheckboxRef>(null);
  const [legalChecked, setLegalChecked] = useState(false);

  const typedQuoteCurrentOk =
    Boolean(confirmedTypedQuote) &&
    !discountQuoteMut.isPending &&
    typeof confirmedTypedQuote?.netMinor === "number" &&
    typeof confirmedTypedQuote?.currency === "string";
  const autoPartnerQuoteCurrentOk =
    canAutoQuotePartnerReferral &&
    !autoPartnerQuoteQ.isError &&
    Boolean(autoQuoteForSelectedTier);
  const autoPartnerQuotePending =
    !isFree &&
    !confirmedTypedQuote &&
    canAutoQuotePartnerReferral &&
    (autoPartnerQuoteQ.isLoading || autoPartnerQuoteQ.isFetching);
  const autoPartnerQuoteFailed =
    !isFree &&
    !confirmedTypedQuote &&
    canAutoQuotePartnerReferral &&
    autoPartnerQuoteQ.isError;
  const typedQuoteFailed =
    !isFree &&
    Boolean(discountInput.trim()) &&
    discountQuoteMut.isError &&
    !(
      discountQuoteMut.error instanceof ApiError &&
      discountQuoteMut.error.status >= 400 &&
      discountQuoteMut.error.status < 500
    );
  const retryingTypedQuotePending =
    retryingTypedCode !== null &&
    retryingTypedCode === discountInput.trim().toUpperCase() &&
    discountQuoteMut.isPending;
  const quoteChecking =
    !isFree &&
    !typedDiscountWon &&
    (sponsorshipNotice.loading ||
      retryingTypedQuotePending ||
      referralQuote.isLoading ||
      referralQuote.isFetching ||
      autoPartnerQuotePending);
  const quoteUnverified =
    !isFree &&
    !typedDiscountWon &&
    !quoteChecking &&
    (referralQuote.isError || autoPartnerQuoteFailed || typedQuoteFailed);
  const retryFailedQuotes = () => {
    if (discountQuoteMut.isError && discountInput.trim() && companyId) {
      const codeToRetry = discountInput.trim();
      setRetryingTypedCode(codeToRetry.toUpperCase());
      discountQuoteMut.mutate(codeToRetry);
    }
    if (autoPartnerQuoteQ.isError && canAutoQuotePartnerReferral) {
      void autoPartnerQuoteQ.refetch();
    }
    if (referralQuote.isError) {
      void referralQuote.refetch();
    }
  };
  const selectedOfferQuoteReady =
    !isFree &&
    !quoteChecking &&
    !quoteUnverified &&
    (typedDiscountWon
      ? typedQuoteCurrentOk
      : confirmedTypedQuote?.selectedOffer === "referral"
        ? typedQuoteCurrentOk && referralQuoteCurrentOk
        : autoPartnerQuoteCurrentOk && referralQuoteCurrentOk);
  const showCompanyReferralNotice =
    !isFree &&
    !winningDiscountQuote &&
    !quoteUnverified &&
    !retryingTypedQuotePending &&
    (referralOfferSelected ||
      Boolean(freshReferralData?.enrolled && !freshReferralData.eligible && !freshReferralData.canResume) ||
      (!confirmedTypedQuote && (referralQuote.isLoading || referralQuote.isFetching)));

  /* v25.43 R3-8 — a company-less founder must NEVER see the "Choose your plan"
   * UI. This guards stale tabs, direct URL navigation, and bookmarked
   * /founder/subscribe URLs by redirecting to the company-creation onboarding
   * step. Placed after all hooks so hook order stays stable across renders. */
  if (noCompany) {
    return <Redirect to="/company-profile?onboarding=1" />;
  }

  return (
    <div className="min-h-screen bg-[hsl(210_20%_98%)] flex items-start justify-center py-12 px-4">
      <div className="w-full max-w-4xl">
        {/* Sign out (v23.8 C3/W-6 BUG-014: don't trap a founder on the gate) */}
        <div className="flex justify-end mb-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="button-subscribe-signout"
            onClick={async () => {
              try {
                await apiRequest("POST", "/api/auth/logout");
              } catch { /* non-fatal */ }
              await queryClient.resetQueries();
              window.location.href = "/login";
            }}
          >
            <LogOut className="h-3.5 w-3.5 mr-1.5" /> Sign out
          </Button>
        </div>

        {/* Header */}
        <div className="text-center mb-8">
          {/* v25.43 F10 — replaced the text-only "Capavate" wordmark with the
              actual brand logo image. The flex wrapper carries layout semantics
              (centred, gap, bottom margin) so it stays. */}
          <div className="flex items-center justify-center gap-2 mb-3">
            <Sparkles className="h-6 w-6 text-[hsl(0_100%_40%)]" />
            <img src={capavateLogoUrl} alt="Capavate" className="h-7 w-auto" data-testid="subscribe-logo" />
          </div>
          <h1 className="text-xl font-semibold mb-2" data-testid="subscribe-header">
            {isReactivate
              ? `Reactivate ${reactivateCompanyName || "your workspace"}`
              : "Choose your plan"}
          </h1>
          {noticeCompanyName && onFreePlan && (
            <p className="text-sm text-foreground max-w-md mx-auto mb-2" data-testid="subscribe-company-notice">
              {noticeCompanyName} is on the Free plan. Cap table, rounds, CRM and dataroom need the annual plan.
            </p>
          )}
          {noticeCompanyName && showNoPlanNotice && (
            <p className="text-sm text-foreground max-w-md mx-auto mb-2" data-testid="subscribe-company-notice">
              {noticeCompanyName} has no active annual plan. Cap table, rounds, CRM and dataroom need the annual plan.
            </p>
          )}
          {noticeCompanyName && showPlanReadFailed && (
            <p className="text-sm text-foreground max-w-md mx-auto mb-2" data-testid="subscribe-company-plan-unavailable">
              We could not check {noticeCompanyName}&apos;s plan just now. Refresh the page to try again.
            </p>
          )}
          {noticeCompanyName && onAnnualPlan && (
            <p className="text-sm text-foreground max-w-md mx-auto mb-2" data-testid="subscribe-annual-plan-line">
              You are on the annual plan for {noticeCompanyName}.
            </p>
          )}
          {companies.length > 1 && (
            <p className="text-sm max-w-md mx-auto mb-2">
              <Link href="/select-company" className="text-[hsl(0_100%_40%)] underline underline-offset-2" data-testid="subscribe-switch-company">
                Switch company
              </Link>
            </p>
          )}
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Start managing your cap table, fundraising, and investor relations. Annual billing — cancel any time.
          </p>
          {isReactivate && (
            <div
              className="mt-3 mx-auto max-w-md px-3 py-2 rounded-md border border-[#cc0001]/30 bg-[#cc0001]/5 text-[12px] text-[#cc0001]"
              data-testid="reactivate-notice"
            >
              Reactivating your archived workspace. Your previous plan will be restored on successful payment.
            </div>
          )}
          {subData?.subscription && (
            <div className="inline-flex items-center gap-2 mt-2 px-3 py-1 bg-sky-50 border border-sky-200 rounded-full text-[11px] text-sky-700">
              Current plan: <strong>{subData.subscription.plan.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</strong>
              &nbsp;·&nbsp;Status: {subData.subscription.status}
            </div>
          )}
          <div className="inline-flex items-center gap-1.5 mt-3 px-3 py-1 bg-[hsl(0_100%_40%)]/10 rounded-full border border-[hsl(0_100%_40%)]/20 ml-2">
            <Lock className="h-3 w-3 text-[hsl(0_100%_40%)]" />
            <span className="text-[11px] font-medium text-[hsl(0_100%_40%)]">Annual billing</span>
          </div>
        </div>

        {/* Loading state */}
        {tiersLoading && (
          <Card>
            <CardContent className="p-6 text-center text-sm text-muted-foreground">
              Loading available plans…
            </CardContent>
          </Card>
        )}

        {/* Error state */}
        {!tiersLoading && tiersError && (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="p-6 text-center text-sm text-red-800">
              Unable to load subscription plans. Please refresh the page or contact support.
            </CardContent>
          </Card>
        )}

        {/* Empty state — admin hasn't published any tiers */}
        {!tiersLoading && !tiersError && tiers.length === 0 && <NoTiersState />}

        {/* Main UI */}
        {!tiersLoading && !tiersError && tiers.length > 0 && (
          <div className="grid lg:grid-cols-5 gap-6">
            {/* Plan selector (3/5) */}
            <div className="lg:col-span-3 space-y-3">
              <h2 className="text-sm font-semibold mb-3">Select a plan</h2>
              {tiers.map((tier) => (
                <PlanCard
                  key={tier.id}
                  tier={tier}
                  selected={selectedTierId === tier.id}
                  onSelect={() => setSelectedTierId(tier.id)}
                  showMonthlyEquivalent={showMonthlyEquivalent}
                />
              ))}
            </div>

            {/* Payment form (2/5) */}
            <div className="lg:col-span-2">
              <Card className="sticky top-6">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <CreditCard className="h-4 w-4" />
                    {isFree ? "Activate free plan" : "Payment details"}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {/* Order summary */}
                  {selectedTier && (
                    <div className="bg-muted/40 rounded-lg p-3 mb-4 space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium">{selectedTier.name}</span>
                        <span className="font-semibold">
                          {isFree ? "Free" : fmtMoney(selectedTier.annualPriceCents, selectedTier.currency)}
                        </span>
                      </div>
                      {!isFree && (() => {
                        /* PP2669 · B9 — the "/mo equivalent" line comes from
                           describeAnnualPrice under the live display flag; no
                           division happens on this page. "Billed annually" is
                           the fact that is always true and always stays. */
                        const d = Number.isInteger(selectedTier.annualPriceCents) && selectedTier.annualPriceCents >= 0
                          ? describeAnnualPrice(selectedTier.annualPriceCents, { showMonthlyEquivalent, currency: selectedTier.currency })
                          : null;
                        return (
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>Billed annually</span>
                          {d?.monthlyEquivalentShown && (
                          <span data-testid="summary-monthly-equivalent">{d.headline} equivalent</span>
                          )}
                        </div>
                        );
                      })()}
                      {!isFree && !quoteChecking && !quoteUnverified && winningDiscountQuote && winningDiscountQuote.tierId === selectedTier.id && (
                        <div className="flex items-center justify-between text-[11px] text-emerald-700" data-testid="summary-discount-line">
                          {confirmedDiscountCode ? (
                            <span>Discount ({confirmedDiscountCode})</span>
                          ) : (
                            <span>
                              {activePartnerReferral
                                ? `${activePartnerReferral.partnerName} referral discount`
                                : "Discount"}
                            </span>
                          )}
                          <span>
                            {winningDiscountQuote.kind === "trial_extension_days"
                              ? `Trial extension: ${winningDiscountQuote.trialDays ?? 0} days`
                              : `−${fmtMoney(winningDiscountQuote.discountMinor, winningDiscountQuote.currency)}`}
                          </span>
                        </div>
                      )}
                      {!isFree && !quoteChecking && !quoteUnverified && !winningDiscountQuote && referralOfferSelected && (
                        (() => {
                          const refDiscountMinor =
                            confirmedQuote?.selectedOffer === "referral"
                              ? confirmedQuote.discountMinor
                              : freshReferralData?.discountMinor;
                          const refCurrency =
                            confirmedQuote?.selectedOffer === "referral"
                              ? confirmedQuote.currency
                              : freshReferralData?.currency;
                          if (typeof refDiscountMinor !== "number" || refDiscountMinor <= 0 || !refCurrency) {
                            return null;
                          }
                          return (
                            <div className="flex items-center justify-between text-[11px] text-emerald-700" data-testid="summary-discount-line">
                              <span>Company referral discount</span>
                              <span>{`−${fmtMoney(refDiscountMinor, refCurrency)}`}</span>
                            </div>
                          );
                        })()
                      )}
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>Tax</span>
                        <span>$0.00</span>
                      </div>
                      <div className="border-t pt-1 mt-1 flex items-center justify-between text-sm font-semibold">
                        <span data-testid="summary-total-label">
                          {quoteChecking || quoteUnverified ? "Price" : "Charged today"}
                        </span>
                        <span data-testid="summary-charged-today">
                          {isFree
                            ? "Free"
                            : quoteChecking
                              ? "Checking price…"
                              : quoteUnverified
                                ? "Cannot confirm the amount now"
                                : winningDiscountQuote && winningDiscountQuote.tierId === selectedTier.id
                                  ? fmtMoney(winningDiscountQuote.netMinor, winningDiscountQuote.currency)
                                  : confirmedQuote && confirmedQuote.tierId === selectedTier.id
                                    ? fmtMoney(confirmedQuote.netMinor, confirmedQuote.currency)
                                    : typeof freshReferralData?.netMinor === "number"
                                      ? fmtMoney(freshReferralData.netMinor, freshReferralData.currency)
                                      : fmtMoney(selectedTier.annualPriceCents, selectedTier.currency)}
                        </span>
                      </div>
                      {quoteUnverified && (
                        <div className="flex justify-end pt-1" data-testid="summary-quote-retry">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            data-testid="button-retry-quote"
                            disabled={
                              discountQuoteMut.isPending ||
                              autoPartnerQuoteQ.isFetching ||
                              referralQuote.isFetching
                            }
                            onClick={retryFailedQuotes}
                          >
                            Retry quote
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                  {!isFree && !quoteChecking && !quoteUnverified && (
                    <PartnerReferralAppliedNotice applied={activePartnerReferral} />
                  )}
                  {showCompanyReferralNotice && <CompanyReferralQuoteNotice quote={referralQuote} omitAmountDue />}
                  {!isFree && selectedTier && (
                    <div className="mb-4 space-y-1" data-testid="discount-code-block">
                      <label htmlFor="discount-code" className="text-[11px] font-medium text-muted-foreground">Have a discount code?</label>
                      <div className="flex gap-2">
                        <Input
                          id="discount-code"
                          value={discountInput}
                          onChange={(e) => {
                            setDiscountInput(e.target.value);
                            setDiscountError(null);
                            if (appliedDiscount) setAppliedDiscount(null);
                          }}
                          placeholder="Enter code"
                          autoComplete="off"
                          maxLength={64}
                          className="h-8 text-xs"
                          data-testid="input-discount-code"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8"
                          disabled={!discountInput.trim() || discountQuoteMut.isPending || !companyId}
                          onClick={() => discountQuoteMut.mutate(discountInput.trim())}
                          data-testid="button-apply-discount"
                        >
                          {discountQuoteMut.isPending ? "Checking…" : "Apply"}
                        </Button>
                      </div>
                      {discountError && (
                        <p className="text-[11px] text-destructive" role="alert" data-testid="text-discount-error">{discountError}</p>
                      )}
                      {confirmedTypedQuote && (confirmedDiscountCode || confirmedTypedQuote.selectedOffer === "referral") && (
                        <p className="text-[11px] text-emerald-700" data-testid="text-discount-applied">
                          {confirmedTypedQuote.offerExplanation ??
                            (confirmedDiscountCode
                              ? `Code ${confirmedDiscountCode} applied. It is reserved for you when you continue to payment.`
                              : "Your partner referral is the best single offer. The discount code is not used.")}
                        </p>
                      )}
                      {/* RL2779 W-9 — a failed payment releases the code's reservation. */}
                      <p className="text-[11px] text-muted-foreground" data-testid="text-discount-reapply-note">
                        If a payment comes back unsuccessful, enter your discount code again before you retry.
                      </p>
                    </div>
                  )}

                  {/* Partner API hub W2: one inserted branch around the checkout action, which is unchanged inside it. */}
                  {sponsorshipNotice.loading ? null : sponsorshipNotice.unavailable ? (
                    <SponsorshipUnavailableNotice surface="subscribe" />
                  ) : sponsorshipRunning(sponsorshipNotice.facts) ? (
                    <SponsorshipEndDateBlock companyId={companyId} surface="subscribe" facts={sponsorshipNotice.facts} />
                  ) : (<>
                  {/* AM-API-58: the period a partner funded has ended; the checkout action below is unchanged. */}
                  <SponsorshipEndedBlock companyId={companyId} facts={sponsorshipNotice.facts} />
                  {isFree ? (
                    <Button
                      className="w-full bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] text-white"
                      onClick={() => checkoutMut.mutate()}
                      disabled={checkoutMut.isPending || !selectedTier}
                      data-testid="button-activate-free"
                    >
                      Activate free plan
                    </Button>
                  ) : (
                    <div className="space-y-3">
                      <div
                        className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 flex items-start gap-2"
                        data-testid="banner-hosted-checkout"
                      >
                        <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                        <div>
                          You'll be redirected to our payment provider (Airwallex) to enter your card securely. Card details never touch our servers.
                        </div>
                      </div>
                      {/* v25.43 F11 — 1px border on the legal-agreement checkbox
                          (the consent group just above "Continue to Airwallex")
                          to lift its contrast off the card background. This is
                          the checkbox, NOT the Airwallex hosted-checkout callout
                          above it. */}
                      <div className="border border-slate-300 rounded-md p-2" data-testid="legal-consent-wrapper">
                        <LegalConsentCheckbox
                          ref={legalConsentRef}
                          docs={["terms", "privacy"]}
                          context="new_company"
                          required
                          onCheckedChange={setLegalChecked}
                        />
                      </div>
                      <Button
                        type="button"
                        className="w-full bg-[hsl(0_100%_40%)] hover:bg-[hsl(0_100%_32%)] text-white"
                        disabled={
                          checkoutMut.isPending ||
                          discountQuoteMut.isPending ||
                          !legalChecked ||
                          !selectedTier ||
                          quoteChecking ||
                          quoteUnverified ||
                          !selectedOfferQuoteReady
                        }
                        onClick={() => checkoutMut.mutate()}
                        data-testid="button-subscribe"
                      >
                        {checkoutMut.isPending ? "Redirecting…" : (
                          <>
                            Continue to Airwallex <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                  </>)}

                  {/* Trust signals */}
                  <div className="mt-3 pt-3 border-t space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <ShieldCheck className="h-3 w-3 text-emerald-600" />Encrypted payment processing
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />Cancel any time
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <Lock className="h-3 w-3 text-emerald-600" />Annual billing · No hidden fees
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
