/**
 * v25.47 APD-019 / APD-032(B) — Collective Membership page.
 * W4 — dynamic admin catalog support.
 *
 * This page now consumes GET /api/collective/membership/tiers. When an admin has
 * published one or more subscription packages the response carries source:"admin"
 * and the page renders the dynamic package cards, posting `package_id` to
 * POST /api/collective/membership/checkout. When no admin package is live the
 * response carries source:"env_fallback" and the page renders the SINGLE canonical
 * tier card whose price is read DB-direct from GET /api/collective/member-tier
 * (never hardcoded), posting the legacy `tier:"standard"`. The Airwallex checkout
 * mechanics are UNCHANGED in both cases (server resolves either shape to the same
 * createCollectiveIntent path).
 *
 * Preserved data-testids (relied on by e2e + Avi alignment):
 *   collective-membership-page, current-membership-card,
 *   manage-subscription-btn, tier-card-standard, subscribe-btn-standard.
 *
 * No mock data, no TODOs, no stubs — every action hits a real endpoint.
 */

import { useMemo, useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { useCollectiveStream } from "@/lib/sseClient";
import { useCollectiveGateState, type CollectiveGateStatus } from "@/lib/collective/useCollectiveGateState";
import { Link, useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckCircle2, ExternalLink } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { redirectCompanyReferralCheckout } from "@/lib/companyReferralCheckout"; /* Release 26.94.0 (A4, A5) */
/* WAVE 17 ORP-039 — member-facing fees, charges and invoices. */
import { MemberBillingPanel } from "@/components/collective/MemberBillingPanel";
/* WAVE 199 · ITEM B (R173.6) — the member price is stored with a MONTHLY cadence
   (`platform_fees → collective.member_subscription.standard = 24900 USD monthly`),
   and this page printed that cadence unconditionally. Whether a monthly cadence may
   be displayed is the admin's decision; this hook reads it live. */
/* WAVE 202 · ITEM A · R178.1 — the PER-PRICE hook replaces the platform-wide one
   on this surface. `useMonthlyDisplayAllowed` is NOT removed from the library and
   still serves the other three surfaces wave 199 gated; this page moves onto the
   scope-aware hook because the Collective membership is the price the owner
   specifically wants to control the period for. With no per-price choice recorded,
   the scope-aware hook returns the SAME answer as the platform-wide one, so this
   change is behaviour-identical until the owner chooses. */
import {
  useMonthlyDisplayAllowedForScope,
  usePricePeriodOffer,
  platformFeeScope,
} from "@/lib/priceDisplayPolicy";
import { MONEY_NOT_ON_RECORD } from "@/lib/currency"; /* WAVE 152 · G-C8 — one agreed absence wording (R111 Q13) */
/* WAVE 24 · ITEM 3a — a failed price fetch must not render a buyable card. */
import { LoadFailedRefusal } from "@/components/LoadFailedRefusal";
import { fmtLocaleDate } from "@/lib/format"; /* WAVE 87 · ITEM 1 */
import { describeFailure } from "@/lib/failureMessage";
import { usePresentationSentences } from "@/lib/presentationFees"; /* Wave P A-WP-5a */
/* PP2669 · B1-a/B1-b — one annual-price presenter for every silo (monthly
   equivalent only when the live display policy allows it) and the shared minor-
   unit formatter for the one-time application fee. */
import { describeAnnualPrice, formatMinorForDisplay } from "@shared/pricingDisplay";
import { useShowMonthlyEquivalent } from "@/lib/priceDisplayPolicy";
import { GuidanceText, useGuidance, guidanceTitle, guidanceBody, type GuidanceResult } from "@/lib/guidance";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";
import { COLLECTIVE_WAVE_D_SEED } from "@/lib/collectiveCopy.waveD.generated"; /* second fold: the seeded fee wording; also the administrator view */

// ----- Types --------------------------------------------------------------

interface FeatureFlagsResponse {
  COLLECTIVE_ENABLED?: boolean;
}

/** Shape of GET /api/collective/member-tier (resolveCanonicalMemberTier). */
interface MemberTierDTO {
  slug: string;
  key: string;
  /* WAVE 152 · ITEM G · G-C8 — nullable. The server reports an unconfigured
   * price as `null` rather than substituting a compiled-in amount (R95). */
  amountMinor: number | null;
  currency: string | null;
  billingPeriod: string | null;
  fromDb: boolean;
  /* PP2669 · A4 (PP-06) — the server marks an unconfigured price with
   * `source: "unconfigured"` beside `amountMinor: null` (collectiveRoutes.ts). */
  source?: string;
  message?: string;
  /** Collective registration W1 (1.10) — the unconfigured reason code and the category it concerns. */
  code?: string;
  memberCategory?: string | null;
  categoryLabel?: string | null;
  /** PP2669 · B1-a — present when the price comes from a published admin package. */
  packageId?: string;
}

interface BillingDTO {
  id: string;
  tier: string;
  status: "pending" | "active" | "past_due" | "cancelled" | "expired";
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
}

interface MeResponse {
  ok: boolean;
  chapterId: string;
  membership: BillingDTO | null;
  /* Wave C A-WC-10: the renewal window the checkout applies (`open` false means the server answers 409
     ALREADY_ACTIVE) and whether the paid period has ended; absent on an older server. */
  renewal?: { open: boolean; periodLapsed: boolean; periodEnded?: boolean } | null;
  /* Wave C A-WC-10: set when the gate admitted a past-due, cancelled or period-expired payer. */
  lapsedPayer?: { reason: string } | null;
}

interface MembershipDetailDTO {
  id: string | null;
  tier: string | null;
  priceId: string | null;
  status: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  paymentDate: string | null;
  cancelAtPeriodEnd: boolean;
}

interface MembershipDetailResponse {
  ok: boolean;
  membership: MembershipDetailDTO | null;
}

interface MeChaptersResponse {
  chapters: Array<{ id: string; name?: string; role?: string }>;
}

// ----- Helpers ------------------------------------------------------------

/* W4 fold (Review A) — one spelling for a billing interval whichever shape served it
   (packages say "annual" / "monthly"; the member-tier read says "yearly" / "monthly"). */
function normaliseInterval(v: string | null | undefined): string {
  const x = (v ?? "").toLowerCase();
  if (x === "annual" || x === "yearly" || x === "year" || x === "annually") return "year";
  if (x === "monthly" || x === "month") return "month";
  if (x === "quarterly" || x === "quarter") return "quarter";
  return x;
}
/* W4 fold (Review C) — the member-tier read answers "unconfigured" with a code and, for the
   category preview, the apply wizard's applicant sentence ("You can still submit your
   application…"). That sentence is written for an applicant in the form, so the membership page
   chooses its own by code and audience instead of echoing it. */
function unconfiguredPriceSentence(tier: { code?: string; message?: string; memberCategory?: string | null; categoryLabel?: string | null }, audience: "approved_payer" | "member" | "visitor"): string {
  const category = tier.categoryLabel || tier.memberCategory || "your member category";
  if (tier.code === "NO_LIVE_PACKAGE_FOR_CATEGORY") {
    if (audience === "approved_payer") return `No membership package is published for ${category} yet, so the membership cannot be paid from this page. Capavate publishes the price; this page updates once it is published.`;
    if (audience === "member") return `No membership package is published for ${category} yet, so no subscription can be started from this page. Your membership is not affected.`;
    return `No membership package is published for ${category} yet. Pricing is published by Capavate before any payment is asked for.`;
  }
  if (audience === "approved_payer") return "No membership price is published yet, so the membership cannot be paid from this page. Capavate publishes the price; this page updates once it is published.";
  if (audience === "member") return "No membership price is published yet, so no subscription can be started from this page. Your membership is not affected.";
  return "No membership price is published yet. Pricing is published by Capavate before any payment is asked for.";
}
function periodWord(v: string | null | undefined): string {
  const n = normaliseInterval(v);
  return n || "period";
}

function formatMoneyMinor(amountMinor: number | null, currency: string | null): string {
  /* WAVE 152 · ITEM G · G-C8 (R111 Q13). An em dash reads as decoration; a member
   * looking at it cannot tell whether the price is free, still loading, or simply
   * not configured. Now that GET /api/collective/member-tier can report
   * `amountMinor: null` instead of the deleted compiled-in $249.00, the page says
   * which — in the platform's one agreed wording. */
  if (amountMinor === null || currency === null) return MONEY_NOT_ON_RECORD;
  /* Phase 5c: the figure on record is shown exactly, cents included, through the shared minor-unit formatter the
     plan card's price uses (`formatMinorForDisplay`), so the membership card and the plan card read the same
     amount ($361.50, not a rounded $362). */
  return formatMinorForDisplay(amountMinor, currency);
}

/* WAVE 87 · ITEM 1 — THIS LOCAL HELPER SHADOWED THE SAFE ONE.
   Twelve files define their own `fmtDate`/`formatIsoDate` whose body is the
   exact defect reviewer 1 reported: `new Date("2026-06-15")` parses as UTC
   midnight, so any local-time reader prints ONE DAY EARLY west of UTC (the
   owner is in New York). Only the BODY changes — every call site is untouched,
   so a timestamp renders byte-identically and nothing is restyled, while a
   date-only value now renders the day that was entered. */
function formatIsoDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return fmtLocaleDate(iso, undefined, undefined, iso);
  } catch {
    return iso;
  }
}

/* WAVE 152 · ITEM G · G-C8 — `| null` accepted. The server now reports an
   unconfigured price as `billingPeriod: null`, and a cadence that is not on
   record must not be silently relabelled; the callers suppress the suffix
   entirely in that case. */
function periodLabel(billingPeriod: string | undefined | null): string {
  switch (billingPeriod) {
    case "monthly":
      return "month";
    case "yearly":
    case "annual":
      return "year";
    default:
      return billingPeriod || "month";
  }
}

/* WAVE 199 · ITEM B · R173.6 — THE ONE PLACE THAT DECIDES WHETHER A CADENCE MAY BE
   PRINTED BESIDE THIS PAGE'S PRICE.

   THE OWNER'S WORDS: "The platform is annual and/or fixed only. Therefore there
   really should not be a displayed as monthly."

   The member price on record is `24900 USD monthly`, so the honest options are to
   print the recorded cadence, to print no cadence, or to invent one. Inventing is out:
   `partner_pricing_model_config.forbid_x12_derivation = 1` forbids turning a monthly
   figure into an annual one, and R156.2 forbids a compiled-in cadence. So this returns
   the suffix ONLY when the recorded cadence is one the admin actually offers, and the
   empty string otherwise. It never suppresses the AMOUNT — the caller renders that
   either way, so a member is never shown a page with no price.

   It also closes a smaller defect it sits next to. `periodLabel`'s `default` branch
   answers `"month"` for a cadence that is absent or unrecognised, which is an INVENTED
   monthly cadence. This function can never reach that branch: an unrecognised cadence
   is not an offered cadence, so it yields no suffix at all. `periodLabel` itself is
   left byte-for-byte alone for the callers that handle absence their own way. */
function cadenceSuffix(
  billingPeriod: string | undefined | null,
  monthlyDisplayAllowed: boolean,
): string {
  const raw = String(billingPeriod ?? "").trim();
  if (!raw) return "";
  if (raw === "monthly") return monthlyDisplayAllowed ? ` / ${periodLabel(raw)}` : "";
  if (raw === "yearly" || raw === "annual") return ` / ${periodLabel(raw)}`;
  return "";
}

function statusBadgeVariant(
  status: BillingDTO["status"],
): "positive" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "active":
      /* WAVE 101 - "default" is the brand red, so an ACTIVE membership was the
         same colour as `past_due` below.  Colour only. */
      return "positive";
    case "pending":
      return "secondary";
    case "past_due":
      return "destructive";
    case "cancelled":
    case "expired":
    default:
      return "outline";
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   WAVE 183 · ITEM B FIX 2 — STATED FACTS FOR THE MEMBERSHIP PRICING SURFACE.

   R154.6 is explicit that the four pricing fields are LOAD FAILURES, not unset
   prices. The price is real: `platform_fees` holds
   `collective.member_subscription.standard = 24900 USD monthly`. So the copy
   below never speculates about the price. It names the one fact that was
   actually missing on the failing request, and — the owner's distinction — it
   only asks the reader to retry when retrying can change the answer.
   ═══════════════════════════════════════════════════════════════════════════ */

/** The 403 from `requireCollectiveMember` on the OPTIONAL admin catalog. The
 *  canonical price is unaffected, so this states a limitation, not a failure. */
const MEMBERSHIP_CATALOG_UNREADABLE_COPY =
  "The price above is the current published membership price held by Capavate. A chapter-specific package list also exists for members, and this account cannot read it yet — joining does not change the price shown here.";

/** 401 on the canonical tier route: the session, not the price, is missing. */
const MEMBERSHIP_TIER_SIGNED_OUT_COPY =
  "The missing fact is a signed-in session: this request was not authenticated, so no price could be looked up for your account. Sign in again — retrying this page will not change it.";

/** 409/404 on the canonical tier route: the platform genuinely holds no price
 *  record. This is the "which fact is missing" case the owner asked for, and it
 *  deliberately does NOT print a number in place of the absent one. */
const MEMBERSHIP_TIER_NO_RECORD_COPY =
  "The missing fact is a published price: Capavate holds no active membership price record for this chapter, so there is no figure to show. Capavate will not display a placeholder or a zero for a price it does not hold. An administrator must publish the membership price before this page can state one.";

/**
 * Turn a failed canonical-tier request into a STATED FACT, or `null` when the
 * failure genuinely is transient and the existing copy is already right.
 *
 * Passed into `LoadFailedRefusal`'s optional `detail` slot, which renders as an
 * ADDITIONAL SIBLING: both of that component's existing sentences still appear
 * byte-verbatim in every case (R143.1).
 */
function membershipPricingDetail(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 401) return MEMBERSHIP_TIER_SIGNED_OUT_COPY;
  if (error.status === 404 || error.status === 409) return MEMBERSHIP_TIER_NO_RECORD_COPY;
  return null;
}

/* ══════════════════════════════════════════════════════════════════════════
   PP2669 · A4 (PP-06) — WHEN SUBSCRIBE MAY BE PRESSED, AND WHAT TO SAY WHEN NOT.

   THE DEFECT. The admin-catalog cards already disabled Subscribe for a package
   with no stated price. The canonical (env-fallback) card did not: its button was
   live whenever the visitor was not already current — including when
   `/api/collective/member-tier` reported `amountMinor: null` ("Not on record"),
   and including for a visitor the server would refuse anyway, because
   `POST /api/collective/membership/checkout` sits behind `requireCollectiveMember`
   and `isChapterMember` (server/collectiveBillingStore.ts). A member could start a
   recurring charge against a price the page could not state, and a non-member
   could press a button whose only possible outcome was a 403.

   THE RULE. Subscribe is pressable only when BOTH facts are on record:
     (i)  a price — `amountMinor` and `currency` are non-null and the server did
          not mark the source `unconfigured`;
     (ii) an active Collective membership for this account — established by
          `GET /api/collective/membership/me` answering 200. That route runs the
          SAME `requireCollectiveMember` + `isChapterMember` gates as checkout, so
          a 403 from it is the server's own statement that this account has no
          active membership here; while the answer is pending or failed for any
          other reason, the fact is unknown and the button fails closed.
   Both branches (admin catalog, canonical card) apply the same rule, and the copy
   names the condition that actually holds rather than a generic "unavailable".
   No price is invented, no zero is shown and no cadence is assumed (R143.4).
   ══════════════════════════════════════════════════════════════════════════ */

type MembershipGate =
  | { kind: "confirmed" }
  /* Collective registration W4 (4.1 / D3) — approved, membership payment due: the server lets this
     account start checkout for its own category and chapter. Not an active membership. */
  | { kind: "approved_payer" }
  /* Wave C A-WC-10 — a past-due or period-expired payer: checkout is open to renew the membership. */
  | { kind: "lapsed_payer" }
  | { kind: "checking" }
  | { kind: "none"; reason: "not_member" | "signed_out" | "unconfirmed" | "fee_outstanding" }
  /* Collective registration W4 — approved, but the row is held (activation pending) or its approval
     record is incomplete: nothing is payable here; the server's sentence says why. */
  | { kind: "none"; reason: "pending_hold"; message: string | null }
  /* W4 fold (Review B) — the application is with the review team: not a member, not told to
     apply again; payment opens here once it is approved. */
  | { kind: "none"; reason: "under_review" }
  /* Wave 6 COL-01 — a member the server currently denies, carrying the
     server's own explanation; and an account with no recorded chapter. */
  | { kind: "none"; reason: "denied"; message: string | null }
  | { kind: "none"; reason: "no_chapter" };

/* W4 fold (Review A) — the approved payer's own approval record could not be read, so the chapter
   and category the payment must carry are unknown; nothing is payable until the read succeeds. */
const SUBSCRIBE_APPROVAL_READ_FAILED_COPY = "Your approval record could not be read, so the chapter and category for this payment are not known yet. Nothing was charged. Reload the page or try again shortly.";
/** Price not on record: the button label and the sentence beside it. */
const SUBSCRIBE_PRICE_NOT_ON_RECORD_LABEL = "Price not on record";
const SUBSCRIBE_PRICE_NOT_ON_RECORD_COPY =
  "Subscribe is unavailable because Capavate holds no published price for this membership. Checkout cannot start against a price the platform cannot state; an administrator must publish the membership price first.";

/** No active membership on record for this account. */
const SUBSCRIBE_MEMBERSHIP_REQUIRED_LABEL = "Membership required";
const SUBSCRIBE_NOT_MEMBER_COPY =
  "Subscribe is unavailable because this account has no active Collective membership for this chapter. Checkout is open to approved Collective members only; an approved application is the step that comes first.";
const SUBSCRIBE_SIGNED_OUT_COPY =
  "Subscribe is unavailable because this request was not authenticated, so no membership could be looked up for your account. Sign in again.";
const SUBSCRIBE_MEMBERSHIP_UNCONFIRMED_COPY =
  "Subscribe is unavailable because this account's Collective membership could not be confirmed on this request. Capavate will not start a checkout it cannot tie to an active membership; retry to re-check.";
const SUBSCRIBE_CHECKING_LABEL = "Checking membership…";
/** Wave 6 COL-01 — no chapter is recorded for this account. */
const MEMBERSHIP_CHAPTER_REQUIRED_COPY =
  "A chapter has to be chosen before membership details can be shown. An administrator sets the chapter.";
/** PP2669 · B1-b — approved, application fee not settled (`pending_payment`). */
const SUBSCRIBE_FEE_OUTSTANDING_LABEL = "Application fee outstanding";
const SUBSCRIBE_FEE_OUTSTANDING_COPY =
  "Subscribe is unavailable because your Collective application fee has not been paid yet. Pay the application fee above; your membership activates as soon as the payment is confirmed.";

/** Release 26.94.0 (A4, A5) — the embedded checkout hand-off the membership and application-fee pay answers carry
 *  when the provider gave no page of its own. The client secret is handed to the provider's checkout only. */
type MembershipCheckoutHandoff = { intent_id: string; client_secret: string; env: "prod" | "demo"; currency: string | null; successUrl: string };
/** A4/A5 — opens the payment the server answered: the embedded checkout, else an absolute provider page. Answers
 *  false (nothing opened) when the answer has neither or the checkout could not start; never navigates to a
 *  relative or success address on a missing hand-off. */
async function openMembershipPayment(handoff: MembershipCheckoutHandoff | null | undefined, page: string | null | undefined): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (handoff) {
    try {
      await redirectCompanyReferralCheckout({ airwallex: handoff });
      return true;
    } catch {
      return false;
    }
  }
  if (typeof page === "string" && /^https?:\/\//i.test(page)) {
    window.location.href = page;
    return true;
  }
  return false;
}

/** PP2669 · B1-b — the applicant's application-fee state (GET /api/collective/applicant/me). */
interface ApplicationFeeDTO {
  chargeId: string;
  amountMinor: number;
  currency: string;
  status: "pending" | "succeeded" | "failed" | "waived";
  hostedUrl: string | null;
  intentId?: string | null;
  settledAt?: string | null;
  waivedReason?: string | null;
  failureReason: string | null;
  attempt: number;
  /* Release 26.94.0 fold (item 8): the fee's purpose; only a personal fee is the hosted return's fallback. */
  purpose?: string | null;
}
/** Collective registration W1 (1.2) — the server's proof-based classification of a `pending_payment` row. */
type ApplicantPendingDTO =
  | { kind: "membership_payment_due"; chapterId: string; memberCategory: string; applicationId: string; membershipPrice?: { amountMinor: number; currency: string; interval: string } | null; payEndpoint: string }
  | { kind: "activation_pending"; chapterId?: string; memberCategory?: string; retryEndpoint?: string; verifyEndpoint?: string }
  | { kind: "application_fee_outstanding"; payEndpoint: string }
  | { kind: "membership_state_unknown"; detail?: string; /** Wave P A-WP-5a — positive evidence of a company presentation fee. */ companyFeeElsewhere?: boolean };
interface ApplicantMeResponse {
  ok: boolean;
  membershipStatus: string;
  memberCategory?: string | null;
  chapterId?: string | null;
  applicationFee: ApplicationFeeDTO | null;
  pending?: ApplicantPendingDTO | null;
  /* Release review A (must-fix 2) — for an ACTIVE admission row whose publication is still
     incomplete, the server names the gap and the no-charge retry endpoint on every read. */
  publication?: { reason: string; message: string; retryEndpoint: string | null } | null;
}

/**
 * The server's own answer to "does this account hold an active Collective
 * membership here?", read off the `/api/collective/membership/me` query state.
 */
function membershipGateFrom(q: {
  isSuccess: boolean;
  isError: boolean;
  error: unknown;
}): MembershipGate {
  if (q.isSuccess) return { kind: "confirmed" };
  if (q.isError) {
    const status = q.error instanceof ApiError ? q.error.status : null;
    if (status === 403) {
      /* PP2669 · B1-b — requireCollectiveMember names the pending_payment case. */
      const payload = q.error instanceof ApiError ? (q.error.payload as { reason?: string } | null) : null;
      if (payload?.reason === "application_fee_outstanding") return { kind: "none", reason: "fee_outstanding" };
      return { kind: "none", reason: "not_member" };
    }
    if (status === 401) return { kind: "none", reason: "signed_out" };
    return { kind: "none", reason: "unconfirmed" };
  }
  return { kind: "checking" };
}

/**
 * Wave 6 COL-01 — the membership fact read from the shared gate-state answer,
 * used while member-only reads are not allowed. A failed gate-state read is
 * "could not be confirmed", never "not a member".
 */
function membershipGateFromGateState(
  status: CollectiveGateStatus,
  error: unknown,
  feeOutstanding: boolean,
  denialMessage: string | null,
  pendingHold = false,
  underReview = false,
): MembershipGate {
  if (status === "checking" || status === "member") return { kind: "checking" };
  if (status === "unknown") {
    if (error instanceof ApiError && error.status === 401) return { kind: "none", reason: "signed_out" };
    return { kind: "none", reason: "unconfirmed" };
  }
  if (feeOutstanding) return { kind: "none", reason: "fee_outstanding" };
  if (pendingHold) return { kind: "none", reason: "pending_hold", message: denialMessage };
  if (underReview) return { kind: "none", reason: "under_review" };
  if (status === "non_member") return { kind: "none", reason: "not_member" };
  return { kind: "none", reason: "denied", message: denialMessage };
}

function membershipGateCopy(gate: Exclude<MembershipGate, { kind: "confirmed" } | { kind: "approved_payer" } | { kind: "lapsed_payer" }>): string | null {
  if (gate.kind === "checking") return null;
  switch (gate.reason) {
    case "not_member":
      return SUBSCRIBE_NOT_MEMBER_COPY;
    case "signed_out":
      return SUBSCRIBE_SIGNED_OUT_COPY;
    case "fee_outstanding":
      return SUBSCRIBE_FEE_OUTSTANDING_COPY;
    case "denied":
      return gate.message ?? SUBSCRIBE_MEMBERSHIP_UNCONFIRMED_COPY;
    case "pending_hold":
      return gate.message ?? SUBSCRIBE_PENDING_HOLD_COPY;
    case "under_review":
      return SUBSCRIBE_UNDER_REVIEW_COPY;
    case "no_chapter":
      return MEMBERSHIP_CHAPTER_REQUIRED_COPY;
    default:
      return SUBSCRIBE_MEMBERSHIP_UNCONFIRMED_COPY;
  }
}

/**
 * One decision for both branches. `priceOnRecord` is the branch's own price
 * fact; `gate` is the shared membership fact. Returns whether the button may be
 * pressed, the label it carries, and the sentence (if any) to render beside it.
 */
function subscribeAvailability(
  priceOnRecord: boolean,
  gate: MembershipGate,
  /* Collective registration W4 — the package's own `available` flag (false when the payment
     provider is not configured or the provider price no longer matches the published package;
     checkout returns 503 then). Stated for the approved payer so the card never says "Unavailable"
     above a sentence that invites payment. Defaults to true for callers without a package. */
  packageAvailable = true,
): { enabled: boolean; label: string | null; note: string | null } {
  if (!priceOnRecord) {
    return { enabled: false, label: SUBSCRIBE_PRICE_NOT_ON_RECORD_LABEL, note: SUBSCRIBE_PRICE_NOT_ON_RECORD_COPY };
  }
  if (gate.kind === "checking") {
    return { enabled: false, label: SUBSCRIBE_CHECKING_LABEL, note: null };
  }
  if (gate.kind === "none") {
    return {
      enabled: false,
      label: gate.reason === "fee_outstanding" ? SUBSCRIBE_FEE_OUTSTANDING_LABEL : gate.reason === "pending_hold" ? SUBSCRIBE_PENDING_HOLD_LABEL : gate.reason === "under_review" ? SUBSCRIBE_UNDER_REVIEW_LABEL : SUBSCRIBE_MEMBERSHIP_REQUIRED_LABEL,
      note: membershipGateCopy(gate),
    };
  }
  /* Wave C A-WC-10 — the lapsed payer's sentence is the guidance note rendered beside the button. */
  if (gate.kind === "lapsed_payer") {
    if (!packageAvailable) return { enabled: false, label: LABEL_KEY_PAYMENT_UNAVAILABLE, note: SUBSCRIBE_PACKAGE_UNAVAILABLE_COPY };
    return { enabled: true, label: SUBSCRIBE_APPROVED_PAYER_LABEL, note: null };
  }
  if (gate.kind === "approved_payer") {
    if (!packageAvailable) return { enabled: false, label: LABEL_KEY_PAYMENT_UNAVAILABLE, note: SUBSCRIBE_PACKAGE_UNAVAILABLE_COPY };
    return { enabled: true, label: SUBSCRIBE_APPROVED_PAYER_LABEL, note: SUBSCRIBE_APPROVED_PAYER_COPY };
  }
  if (!packageAvailable) return { enabled: false, label: LABEL_KEY_PAYMENT_UNAVAILABLE, note: SUBSCRIBE_PROVIDER_NOT_READY_COPY };
  return { enabled: true, label: null, note: null };
}

/* Collective registration W4 — plain titles for the checkout and retry refusals; the description is
   always the server's own sentence. Codes from server/collectiveBillingStore.ts. */
const CHECKOUT_ERROR_TITLES: Readonly<Record<string, string>> = Object.freeze({
  PAYMENT_ALREADY_RECEIVED: "Your earlier payment was received — nothing new was charged",
  PRIOR_PAYMENT_UNREADABLE: "Earlier payment attempt could not be confirmed",
  PRIOR_PAYMENT_NOT_CANCELLED: "Earlier payment attempt is still open",
  /* Release review A (must-fix 1) — one checkout at a time; a payment record that could not be written. */
  CHECKOUT_IN_PROGRESS: "A payment is already being prepared",
  PAYMENT_RECORD_FAILED: "Payment could not be recorded — nothing started",
  ADMISSION_RECORD_INCONSISTENT: "Approval record needs an administrator",
  PACKAGE_REQUIRED: "No published membership package",
  CHAPTER_MISMATCH: "Wrong chapter for this membership",
  APPROVAL_CHAPTER_UNKNOWN: "Approval record not read yet",
  MEMBERSHIP_STATE_UNAVAILABLE: "Membership state could not be read",
  MEMBERSHIP_PRICE_NOT_CONFIGURED: "No published membership package",
  UNKNOWN_MEMBER_CATEGORY: "Member category is not open",
  /* W4 fold (Review A) — the package resolver's own refusals (server/collectiveSubscriptionConfigStore.ts
     resolvePublishedPackageForCheckout); most carry no sentence, so a plain one is kept here. */
  package_not_found: "That membership package no longer exists",
  package_not_live: "That membership package is no longer published",
  package_not_effective: "That membership package is not on sale yet",
  package_expired: "That membership package has expired",
  airwallex_price_mismatch: "Package price does not match the payment provider",
  package_category_mismatch: "Package is for a different member category",
  package_resolve_failed: "Membership package could not be read",
  not_chapter_member: "Wrong chapter for this membership",
  interval_not_chargeable_on_hosted_page: "Package billing period cannot be charged",
  airwallex_not_configured: "Payment provider not configured",
});
/* Sentences for the refusals above that the server returns without one. */
const CHECKOUT_ERROR_FALLBACK_SENTENCES: Readonly<Record<string, string>> = Object.freeze({
  package_not_found: "The package you chose is no longer on record. The list below has been refreshed; choose a current package. Nothing was charged.",
  package_not_live: "The package you chose has been withdrawn. The list below has been refreshed; choose a current package. Nothing was charged.",
  package_not_effective: "The package you chose is not on sale yet. Nothing was charged.",
  package_expired: "The package you chose has expired. The list below has been refreshed; choose a current package. Nothing was charged.",
  airwallex_price_mismatch: "The published price and the payment provider's price for this package disagree, so no payment was started. Capavate needs to correct the package. Nothing was charged.",
  package_category_mismatch: "That package is sold to a different member category. Choose the package for your category. Nothing was charged.",
  package_resolve_failed: "The membership package could not be read, so no payment was started. Try again shortly. Nothing was charged.",
  not_chapter_member: "This payment is for a chapter you are not recorded in. Nothing was charged.",
  interval_not_chargeable_on_hosted_page: "This package's billing period cannot be charged on the payment page (annual or monthly only), so no payment was started. Capavate needs to correct the package. Nothing was charged.",
  airwallex_not_configured: "The payment provider is not configured on this server, so no payment can be started yet. Nothing was charged.",
});
/* Refusals after which the catalogue, price and state reads are refreshed (the package set changed). */
const CHECKOUT_STALE_PACKAGE_CODES: ReadonlySet<string> = new Set(["package_not_found", "package_not_live", "package_not_effective", "package_expired", "airwallex_price_mismatch", "package_category_mismatch"]);
const RETRY_ERROR_TITLES: Readonly<Record<string, string>> = Object.freeze({
  NOTHING_TO_RETRY: "Nothing to retry",
  ADMISSION_RECORD_INCONSISTENT: "Approval record needs an administrator",
  MEMBERSHIP_STATE_UNAVAILABLE: "Membership state could not be read",
  BILLING_STATE_UNAVAILABLE: "Billing record could not be read",
});

/* Collective registration W4 (4.1) — the approved applicant's button and the sentence beside it.
   Wave C fold (review 9): the pay, renew, subscribe and status labels the renewal paths use are guidance keys;
   `copyLabel` resolves a key to the approved title (seeded wording while no record can be read). */
const SUBSCRIBE_APPROVED_PAYER_LABEL = "collective.membership.action.pay";
const LABEL_KEY_PAYMENT_UNAVAILABLE = "collective.membership.action.payment_unavailable";
const LABEL_KEY_SUBSCRIBE = "collective.membership.action.subscribe";
const LABEL_KEY_SUBSCRIBED = "collective.membership.action.subscribed";
const LABEL_KEY_RENEW = "collective.membership.action.renew";
const LABEL_KEY_REDIRECTING = "collective.membership.action.redirecting";
const LABEL_KEY_PRICE_UNAVAILABLE = "collective.membership.action.price_unavailable";
/* Wave C fold (review 9): the checkout and activation-retry refusals name their guidance key; the toast reads it. */
const CHECKOUT_REFUSAL_KEYS: readonly string[] = [
  "collective.membership.checkout_in_progress",
  "collective.membership.payment_state_unavailable",
  "collective.membership.prior_payment_unreadable",
  "collective.membership.prior_payment_not_cancelled",
  "collective.membership.payment_already_received",
  "collective.membership.payment_record_failed",
  "collective.membership.payment_record_failed_open",
  "collective.membership.payment_not_started",
  "collective.membership.already_active",
  "collective.membership.seat_ended",
  "collective.membership.renewal_requires_admin",
  "collective.ground.unavailable",
];
/* Phase 5c: the membership card's status label, the ended-period label and the missing-date wording are guidance
   records; the stored status value is never printed. */
const STATUS_LABEL_KEYS: Readonly<Record<string, string>> = Object.freeze({
  active: "collective.membership.status.active",
  pending: "collective.membership.status.pending_payment",
  pending_payment: "collective.membership.status.pending_payment",
  past_due: "collective.membership.status.past_due",
  cancelled: "collective.membership.status.cancelled",
  suspended: "collective.membership.status.suspended",
});
const LABEL_KEY_PERIOD_ENDED = "collective.membership.period_ended_label";
const LABEL_KEY_NOT_AVAILABLE = "collective.membership.not_available";
/** Release 26.94.0 fold (item 8): the personal application-fee outcomes, worded from the fee's own state. Seeded
 *  under these keys; the seeded wording of the same records (migration 0322) is shown until they can be read. */
const FEE_OUTCOME_COPY = Object.freeze({
  /* Second fold (F6): the lead's seeded wording. The earlier body, retired in place (it promised the page would update
     by itself): "We have not confirmed the application-fee payment yet. This page updates once it is confirmed. If you
     did not finish paying, the Pay button continues the same payment, never a second one." */
  "collective.membership.fee_payment_unconfirmed": COLLECTIVE_WAVE_D_SEED["collective.membership.fee_payment_unconfirmed"],
  "collective.membership.fee_payment_not_completed": COLLECTIVE_WAVE_D_SEED["collective.membership.fee_payment_not_completed"],
  "collective.membership.fee_already_paid": COLLECTIVE_WAVE_D_SEED["collective.membership.fee_already_paid"],
  /* Second fold (F6): a waiver is never worded as a payment. */
  "collective.membership.fee_waived": COLLECTIVE_WAVE_D_SEED["collective.membership.fee_waived"],
  "collective.membership.fee_return_unread": COLLECTIVE_WAVE_D_SEED["collective.membership.fee_return_unread"],
} as const);
type FeeOutcomeKey = keyof typeof FEE_OUTCOME_COPY;
/** Retired in place (release 26.94.0 fold, item 8): never shown. */
const SHOW_RETIRED_FEE_CONFIRMING_TOAST = false as boolean;
/** The administrator view: the one sentence shown, in place of the member sentences, to an administrator with no active membership. */
const ADMIN_VIEW_KEY = "collective.membership.admin_view";
const MEMBERSHIP_PAGE_COPY_KEYS: readonly string[] = [
  ...(Object.keys(FEE_OUTCOME_COPY) as FeeOutcomeKey[]),
  ADMIN_VIEW_KEY, SUBSCRIBE_APPROVED_PAYER_LABEL, LABEL_KEY_PAYMENT_UNAVAILABLE, LABEL_KEY_SUBSCRIBE, LABEL_KEY_SUBSCRIBED, LABEL_KEY_RENEW,
  LABEL_KEY_REDIRECTING, LABEL_KEY_PRICE_UNAVAILABLE, ...CHECKOUT_REFUSAL_KEYS,
  ...Array.from(new Set(Object.values(STATUS_LABEL_KEYS))), LABEL_KEY_PERIOD_ENDED, LABEL_KEY_NOT_AVAILABLE,
];
/** A status with no label record, worded structurally: no underscores or hyphens, sentence case. */
export function humaniseMembershipStatus(status: string | null | undefined): string {
  const words = String(status ?? "").trim().replace(/[_-]+/g, " ").replace(/\s+/g, " ").toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "";
}
/** The guidance key a checkout or retry refusal names, when it is one this page reads. */
function refusalGuidance(e: unknown): string | null {
  if (!(e instanceof ApiError)) return null;
  const body = e.payload as { guidanceKey?: unknown } | null;
  const k = body && typeof body.guidanceKey === "string" ? body.guidanceKey : null;
  return k && CHECKOUT_REFUSAL_KEYS.includes(k) ? k : null;
}
function seedText(key: string, part: "title" | "body"): string {
  const r = COLLECTIVE_WAVE_C_SEED[key] ?? COLLECTIVE_WAVE_D_SEED[key];
  if (!r) return "";
  return part === "title" ? r.title ?? r.body : r.body;
}
/* The wording these labels carried before the fold, kept as the fallback only while the key has no seeded or
   approved record (pre-existing strings on unchanged paths stay; the Renew label is new and has none). */
const PRE_FOLD_LABELS: Readonly<Record<string, string>> = Object.freeze({
  [SUBSCRIBE_APPROVED_PAYER_LABEL]: "Pay membership",
  [LABEL_KEY_PAYMENT_UNAVAILABLE]: "Unavailable",
  [LABEL_KEY_SUBSCRIBE]: "Subscribe",
  [LABEL_KEY_SUBSCRIBED]: "Subscribed",
  [LABEL_KEY_REDIRECTING]: "Redirecting…",
  [LABEL_KEY_PRICE_UNAVAILABLE]: "Price unavailable",
});
/** A guidance label key to its approved title; any other label (a pre-existing literal) unchanged. */
function copyLabel(g: GuidanceResult, label: string): string {
  if (!label.startsWith("collective.")) return label;
  const fallback = seedText(label, "title") || PRE_FOLD_LABELS[label] || "";
  return guidanceTitle(g, label, fallback) || fallback;
}

/** Phase 5c: the label for a stored membership status: its guidance record when it has one, otherwise the humanised
 *  status. */
function membershipStatusLabel(g: GuidanceResult, status: string | null | undefined): string {
  const key = STATUS_LABEL_KEYS[String(status ?? "")];
  const humane = humaniseMembershipStatus(status);
  if (!key) return humane;
  const fallback = seedText(key, "title") || humane;
  return guidanceTitle(g, key, fallback) || fallback;
}

/** Wave C A-WC-10 — why Subscribe is closed for a current member outside the renewal window
 *  (`collective.membership.already_active`), or that a lapsed member can renew (`collective.membership.past_due`). */
function RenewalNote({ state, slug }: { state: "closed" | "lapsed" | "open"; slug: string }) {
  /* Wave C fold (review 5): the open window has its own sentence (`collective.membership.renewal_open`). */
  const k = state === "closed" ? "collective.membership.already_active" : state === "lapsed" ? "collective.membership.past_due" : "collective.membership.renewal_open";
  const testid = state === "closed" ? "already-active" : state === "lapsed" ? "past-due" : "renewal-open";
  return (
    <p
      className="text-xs leading-snug text-muted-foreground"
      data-testid={`text-membership-${testid}-${slug}`}
    >
      <GuidanceText k={k} fallback={seedText(k, "body")} />
    </p>
  );
}
const SUBSCRIBE_PENDING_HOLD_LABEL = "Not payable yet";
const SUBSCRIBE_UNDER_REVIEW_LABEL = "Application under review";
const SUBSCRIBE_UNDER_REVIEW_COPY =
  "Your Collective application is with the review team. Membership payment opens here once it is approved. Nothing has been charged.";
/* Release review B (must-fix 1) — an active member's canonical card when the provider cannot charge it. */
const SUBSCRIBE_PROVIDER_NOT_READY_COPY =
  "Payment is not available right now: the payment provider is not configured for this membership on this server. Nothing is charged, and your membership is not affected. Please contact Capavate.";
const SUBSCRIBE_PACKAGE_UNAVAILABLE_COPY =
  "Your application was approved, but this package cannot be paid right now: the payment provider is not configured for it, or its provider price no longer matches the published package. Nothing is charged. Please contact Capavate.";
const SUBSCRIBE_PENDING_HOLD_COPY =
  "Nothing is payable here right now: your approval is on record and the next step is shown above.";
const SUBSCRIBE_APPROVED_PAYER_COPY =
  "Your application was approved. Paying the membership activates it; nothing else is owed and no application fee is charged.";

const MEMBER_ENTITLEMENTS = [
  "Full Collective member access",
  "Deal flow, soft circles, and screening events",
  "Member directory and connections",
  "Monthly meetings and recaps",
];

// ----- Component ----------------------------------------------------------

/** Wave P A-WP-5a — said only when the server has positive evidence that the fee in question is a company's. */
function CompanyFeeElsewhereNote(): JSX.Element {
  const say = usePresentationSentences();
  return <p data-testid="text-company-fee-elsewhere">{say("collective.presentation.membership.company_fee_elsewhere")}</p>;
}

export default function MembershipPage(): JSX.Element | null {
  const qc = useQueryClient();
  const { toast } = useToast();
  const pageCopy = useGuidance(MEMBERSHIP_PAGE_COPY_KEYS);
  const feeSay = (key: FeeOutcomeKey) => ({ title: guidanceTitle(pageCopy, key, FEE_OUTCOME_COPY[key].title ?? ""), description: guidanceBody(pageCopy, key, FEE_OUTCOME_COPY[key].body) });
  /* Release 26.94.0 fold (item 8): a purpose-marked fee return whose read failed keeps a "Check again" path (the
     intent to verify when one was chosen, else the applicant read is repeated). */
  /* Second fold (F6): `unconfirmed` — the provider was read but has not confirmed; the same "Check again" stays. */
  const [feeReturnUnread, setFeeReturnUnread] = useState<{ intentId: string | null; unconfirmed?: boolean } | null>(null);
  /* Second fold (F6): the script return's marker (status and intent_id) is removed only once the check has answered. */
  const scriptReturnRef = useRef<string | null>(null);
  const feeReturnIntentRef = useRef<string | null>(null);
  const [, navigate] = useLocation();
  /* WAVE 199 · ITEM B (R173.6). Fail-closed while unknown: the amount below is
     rendered either way, so nothing on this page can end up priceless. */

  // 1) Feature flag — hide entirely when COLLECTIVE_ENABLED is off.
  const flagsQ = useQuery<FeatureFlagsResponse>({
    queryKey: ["/api/feature-flags"],
    queryFn: async () => (await apiRequest("GET", "/api/feature-flags")).json(),
  });
  const collectiveOn = flagsQ.data?.COLLECTIVE_ENABLED === true;

  /* Wave 6 COL-01 — the shared gate-state answer decides whether this page may
     start any member-only read. Until the server confirms membership and
     access, no protected catalog, membership, detail or billing read starts. */
  const gateState = useCollectiveGateState(collectiveOn);
  const memberReadable = collectiveOn && gateState.memberReadable;
  /* Collective registration W4 (4.1 / D3) — an approved applicant whose membership payment is
     due. The server opens exactly four reads to this person (catalogue, member-tier by
     category, membership/me, me/chapters) and the checkout; this flag enables those and
     nothing else. Detail, SSE and the billing panel stay member-only. */
  const approvedPayer = collectiveOn && gateState.approvedPayer;
  /* IR-B3 — a member the gate denies for a billing lapse is a lapsed payer: the server admits them to the
     catalogue, `/membership/me`, `/me/chapters` and checkout (`req.lapsedPayer`), and gate-state publishes the same
     fact, so the same reads open for them. Detail, SSE and the billing panel stay member-only. */
  const lapsedPayerGate = collectiveOn && gateState.lapsedPayer !== null;
  const catalogueReadable = memberReadable || approvedPayer || lapsedPayerGate;

  /* PP2669 · B1-b (R4) — the applicant's own application-fee state. Not behind
     requireCollectiveMember (a pending_payment applicant is not a member yet). A
     failed read renders nothing here; the membership gate below still refuses.
     Collective registration W1/W4 — it now also carries `pending` (the server's
     classification of the row) and `chapterId`. Declared before the chapter read
     so the approved payer's chapter can come from it. */
  const applicantQ = useQuery<ApplicantMeResponse>({
    queryKey: ["/api/collective/applicant/me"],
    queryFn: async () => (await apiRequest("GET", "/api/collective/applicant/me")).json(),
    enabled: collectiveOn,
    retry: false,
  });
  /* Release review A (must-fix 3) — the classification is used only from a SUCCESSFUL read. React
     Query keeps the previous data after a failed refetch; that retained answer must not keep the
     pay controls open or quote a price as current, so `isSuccess` (not the presence of data) decides. */
  const applicantFresh = applicantQ.isSuccess && !applicantQ.isError;
  const pending = applicantFresh && applicantQ.data?.membershipStatus === "pending_payment" ? applicantQ.data.pending ?? null : null;
  /* W4 fold (Review A) — an ACTIVE membership whose publication the server reported as
     incomplete (verify or retry answered `publication: "incomplete"`): the membership row is
     active, so `applicant/me` no longer classifies it as pending, yet one access record is still
     missing. The reason is kept here so the page can offer Retry for it instead of falling silent. */
  /* W4 fold (Review C) — the support address an administrator set in Collective Settings
     (`/api/collective/public-settings`, public), so a held or incomplete state names where to
     write instead of a bare "contact Capavate". Read failure → the plain phrase. */
  const publicSettingsQ = useQuery<{ ok: boolean; settings?: { supportEmail?: string | null } }>({
    queryKey: ["/api/collective/public-settings"],
    queryFn: async () => (await apiRequest("GET", "/api/collective/public-settings")).json(),
    enabled: collectiveOn,
    retry: false,
  });
  const supportEmail = (publicSettingsQ.data?.settings?.supportEmail ?? "").trim() || null;
  const contactCapavate = supportEmail
    ? <>contact Capavate at <a className="underline" href={`mailto:${supportEmail}`} data-testid="link-collective-support-email">{supportEmail}</a></>
    : <>contact Capavate</>;
  /* Release review A (must-fix 2) — the gap reported by THIS page's verify or retry call, merged
     with the server-derived state `applicant/me.publication` so Retry survives a reload and is
     offered when the activation finished through the webhook without this browser's call. A
     successful verify or retry that reports a complete publication clears the local value; the
     server value clears itself once the record is complete. */
  const [localPublicationGap, setLocalPublicationGap] = useState<{ reason: string | null; message: string | null; retryEndpoint: string | null } | null>(null);
  const serverPublicationGap = applicantFresh && applicantQ.data?.membershipStatus === "active" ? applicantQ.data.publication ?? null : null;
  const publicationGap = localPublicationGap ?? serverPublicationGap;
  const setPublicationGap = setLocalPublicationGap;

  // 2) Active chapter — default to the user's first chapter.
  const meChaptersQ = useQuery<MeChaptersResponse>({
    queryKey: ["/api/me/chapters"],
    queryFn: async () => (await apiRequest("GET", "/api/me/chapters")).json(),
    enabled: catalogueReadable,
  });
  /* Wave 6 COL-01 — only a chapter the server recorded is used; no chapter is
     guessed when none is recorded.
     Collective registration W4 (D3) — for an approved payer the chapter is the one the
     approval recorded (`applicant/me.pending.chapterId`), never `/me/chapters[0]`. */
  const activeChapterId = useMemo<string | null>(() => {
    /* W4 fold (Review A) — for an approved payer there is NO fallback to `/me/chapters[0]`,
       not even while `applicant/me` is still loading: the chapter is null until the server
       has named it, and every pay control below is closed while it is null. */
    if (approvedPayer) return pending?.kind === "membership_payment_due" ? pending.chapterId ?? null : null;
    return meChaptersQ.data?.chapters?.[0]?.id ?? null;
  }, [meChaptersQ.data, approvedPayer, pending]);
  const chapterMissing = memberReadable && meChaptersQ.isSuccess && !activeChapterId;
  /* An administrator who holds no active membership of their own: the server says so in gate-state. The page then
     states that, in place of the member sentences about a chapter and about billing on record. Nothing else about
     the page or its Subscribe control changes. */
  const adminView = memberReadable && gateState.adminWithoutMembership;
  const adminViewTitle = guidanceTitle(pageCopy, ADMIN_VIEW_KEY, seedText(ADMIN_VIEW_KEY, "title"));
  const adminViewBody = guidanceBody(pageCopy, ADMIN_VIEW_KEY, seedText(ADMIN_VIEW_KEY, "body"));

  // 3) The single canonical member tier (DB-direct price). Kept as the compat
  //    fallback source when no live admin package exists.
  //    Collective registration W4 — priced for the approved payer's admission category
  //    (`applicant/me.pending.memberCategory`), which is the strict published-package
  //    price the approval recorded. W4 fold (Review A): members and everyone else keep the
  //    pre-existing request without `?category=`, because the explicit form is strictly
  //    package-only and would have moved an active member priced by the canonical
  //    platform fee (no live package) to "unconfigured" and closed their Subscribe button.
  const tierCategory = approvedPayer && pending?.kind === "membership_payment_due" ? pending.memberCategory ?? null : null;
  const tierQ = useQuery<MemberTierDTO>({
    queryKey: ["/api/collective/member-tier", { category: tierCategory }],
    queryFn: async () => (await apiRequest("GET", tierCategory ? `/api/collective/member-tier?category=${encodeURIComponent(tierCategory)}` : "/api/collective/member-tier")).json(),
    enabled: collectiveOn,
  });

  // 3b) W4 — dynamic admin catalog. When source === "admin", the member page
  //     renders the admin-authored packages and checkout posts `package_id`.
  //     When source === "env_fallback", the single canonical tier above is used.
  const catalogQ = useQuery<{ ok: boolean; source: "admin" | "env_fallback"; airwallexConfigured?: boolean; tiers: Array<{ packageId?: string; slug: string; label: string; description?: string; unitAmount: number | null; currency: string | null; interval: string | null; available: boolean }> }>({
    queryKey: ["/api/collective/membership/tiers"],
    queryFn: async () => (await apiRequest("GET", "/api/collective/membership/tiers")).json(),
    enabled: catalogueReadable,
  });
  const adminCatalog = catalogQ.data?.source === "admin" ? (catalogQ.data.tiers ?? []) : [];
  const useAdminCatalog = adminCatalog.length > 0;

  // 4) Current membership for the active chapter.
  const meQ = useQuery<MeResponse>({
    queryKey: ["/api/collective/membership/me", activeChapterId],
    queryFn: async () =>
      (
        await apiRequest(
          "GET",
          `/api/collective/membership/me?chapter_id=${encodeURIComponent(activeChapterId ?? "")}`,
        )
      ).json(),
    enabled: catalogueReadable && !!activeChapterId,
  });

  // 4b) Enriched billing detail (payment date / period bounds). Member-only (D3), and since phase 5c also read for a
  //     lapsed payer: the route serves only the caller's own billing row (`collectiveMembershipDetailRoutes.ts`), and
  //     after a lapse the card must show the real payment date and the end of the paid period, not dashes. An
  //     approved payer (no billing row yet) still never starts it.
  const detailQ = useQuery<MembershipDetailResponse>({
    queryKey: ["/api/collective/membership/detail", activeChapterId],
    queryFn: async () =>
      (
        await apiRequest(
          "GET",
          `/api/collective/membership/detail?chapter_id=${encodeURIComponent(activeChapterId ?? "")}`,
        )
      ).json(),
    enabled: (memberReadable || lapsedPayerGate) && !!activeChapterId,
  });

  const payFeeMut = useMutation({
    /* Release 26.94.0 (A4): no return address is sent (the server builds the provider's from the public origin); the
       answer is the provider's page or the embedded checkout hand-off. */
    mutationFn: async (): Promise<{ hostedPaymentPageUrl?: string | null; airwallex?: MembershipCheckoutHandoff | null }> => {
      const resp = await apiRequest("POST", "/api/collective/applicant/fee/pay", {});
      return resp.json();
    },
    onSuccess: async (data) => {
      qc.invalidateQueries({ queryKey: ["/api/collective/applicant/me"] });
      if (await openMembershipPayment(data.airwallex, data.hostedPaymentPageUrl)) return;
      toast({ variant: "destructive", title: "Payment page unavailable", description: "The payment page could not be opened. Please retry." });
    },
    onError: (e: Error) => {
      qc.invalidateQueries({ queryKey: ["/api/collective/applicant/me"] });
      /* LD2776 · OD-21: a 409 SEAT_NOT_CONFIRMED carries the reason — show it verbatim. */
      const code = (e as { code?: string | null }).code;
      if (code === "SEAT_NOT_CONFIRMED") return toast({ variant: "destructive", title: "Application fee not charged", description: e.message });
      /* Release 26.94.0 fold (item 8): Pay found the fee already settled (it settles a received payment before it
         answers). The payer's views are refreshed and the confirmed outcome is shown; nothing new was charged. */
      if (code === "APPLICATION_FEE_ALREADY_SETTLED") {
        qc.invalidateQueries({ queryKey: ["/api/collective/membership/me"] });
        qc.invalidateQueries({ queryKey: ["/api/collective/gate-state"] });
        /* Second fold (F6): the server says which settlement it is; a waiver is worded as a waiver. */
        const settledAs = e instanceof ApiError ? (e.payload as { details?: { settledAs?: unknown } } | null)?.details?.settledAs : undefined;
        return toast(feeSay(settledAs === "waived" ? "collective.membership.fee_waived" : "collective.membership.fee_already_paid"));
      }
      toast({ variant: "destructive", title: "Could not start the application-fee payment", description: describeFailure(e, "write") });
    },
  });

  useCollectiveStream({
    chapterId: activeChapterId ?? "",
    topics: ["billing"],
    enabled: memberReadable && !!activeChapterId,
    onMessage: () => {
      qc.invalidateQueries({ queryKey: ["/api/collective/membership/me", activeChapterId] });
      qc.invalidateQueries({ queryKey: ["/api/collective/membership/detail", activeChapterId] });
    },
  });

  // 5) On the success redirect from Airwallex's hosted payment page, verify the
  // intent synchronously so the user activates even if the webhook never lands.
  const verifyMut = useMutation({
    mutationFn: async (intentId: string): Promise<{ ok: boolean; idempotent?: boolean; kind?: string; purpose?: string; settledAs?: "paid" | "waived" | null; providerOutcome?: "paid" | "not_completed" | "open" | null; redirectTo?: string; membershipStatus?: string; applicationFee?: { status?: string } | null; activation?: "active" | "held" | "unknown"; publication?: "complete" | "incomplete"; reason?: string; message?: string; retryEndpoint?: string | null; membership?: { status?: string } | null }> => {
      const resp = await apiRequest("POST", "/api/collective/membership/verify", {
        intent_id: intentId,
      });
      return resp.json();
    },
    onSuccess: (data, intentId) => {
      stripScriptReturn(intentId);
      /* Third fold (G5): any answer for the payment clears its same-id "Check again" card first, dues included; only
         an unconfirmed fee answer below opens it again. */
      setFeeReturnUnread(null);
      /* Wave P (P-8) — a company presentation charge minted with the old membership return link is reconciled on
         its own return page; nothing was settled here. */
      if (data?.kind === "presentation_fee" && typeof data.redirectTo === "string" && data.redirectTo.startsWith("/founder/apply-to-collective/return")) {
        navigate(data.redirectTo, { replace: true });
        return;
      }
      qc.invalidateQueries({ queryKey: ["/api/collective/membership/me"] });
      qc.invalidateQueries({ queryKey: ["/api/collective/applicant/me"] });
      qc.invalidateQueries({ queryKey: ["/api/collective/gate-state"] });
      /* PP2669 · B1-b — the same success redirect serves the application fee;
         the server delegates fee intents to the fee verifier. Only claim
         activation when the server says the membership is active. */
      /* Release 26.94.0 fold (item 8): the outcome is the fee's own state, not the HTTP success: unconfirmed,
         not completed, paid but not yet active, or active. The old toast is retired in place under a false flag
         (it claimed a payment was received before anything was confirmed). */
      if (SHOW_RETIRED_FEE_CONFIRMING_TOAST) toast({ title: "Payment received — confirming", description: "We have not confirmed the application-fee payment yet. This page updates once it is confirmed." });
      /* Second fold (F6): the personal fee is told apart from dues by the server's answer (its kind or purpose). */
      if (data?.kind === "application_fee" || data?.purpose === "application_fee") {
        const feeState = data.applicationFee?.status;
        /* Second fold (F6): waived and paid are told apart by the server's explicit field (the row status as a
           fallback for an older answer); "did not complete" only from the provider's own latest answer, never from
           a stale row status alone. */
        const waived = data.settledAs === "waived" || (data.settledAs === undefined && feeState === "waived");
        const settled = waived || data.settledAs === "paid" || (data.settledAs === undefined && feeState === "succeeded");
        if (settled && data.membershipStatus === "active") toast({ title: "Membership activated", description: "You're in. Welcome." });
        else if (waived) toast(feeSay("collective.membership.fee_waived"));
        /* Post-build fold (P3), retired title: "Payment received — not activated yet" */
        else if (settled) toast({ title: "Payment received, not activated yet", description: data.message || "The application fee is settled but the membership is not active yet. Contact Capavate if this does not clear." });
        else if (data.providerOutcome === "not_completed") toast(feeSay("collective.membership.fee_payment_not_completed"));
        else {
          toast(feeSay("collective.membership.fee_payment_unconfirmed"));
          /* "Check again" stays reachable for the same payment. */
          setFeeReturnUnread({ intentId, unconfirmed: true });
        }
        return;
      }
      /* Collective registration W4 (4.1 / D1) — a membership payment can settle while the
         activation is HELD (the server says `activation: "held"` with its reason). That is
         not "you're in"; the hold and its reason are shown, with Retry available below. */
      if (data?.activation === "held") {
        toast({ title: "Payment received — activation on hold", description: data.message || "Your payment was received but the membership could not be activated yet. Use Retry below, and contact Capavate if this does not clear." });
        return;
      }
      /* W4 fold (Review A) — `membership` in this response is the BILLING row; its "active" means
         the payment settled, not that the membership is active. When the server reports the
         activation, only that word decides: "active" with a complete publication is "You're in";
         "active" with an incomplete publication says which record is still missing and keeps
         Retry available; "unknown" is reported as unconfirmed with the server's sentence. */
      if (data?.activation === "active") {
        if (data.publication === "incomplete") {
          setPublicationGap({ reason: data.reason ?? null, message: data.message ?? null, retryEndpoint: data.retryEndpoint ?? null });
          toast({ title: "Membership activated — one record still pending", description: data.message || "Your membership is active, but one access record is still being written. Use Retry below if a page refuses you." });
          return;
        }
        setPublicationGap(null);
        toast({ title: "Membership activated", description: "You're in. Welcome." });
        return;
      }
      if (data?.activation === "unknown") {
        toast({ title: "Payment received — membership not confirmed", description: data.message || "Your payment was recorded but the membership state could not be confirmed. Nothing further is charged; use Retry below or contact Capavate." });
        return;
      }
      /* No activation word (a payment that is not a membership-only admission, e.g. an existing
         member's renewal): the pre-existing reading of the membership status is kept. */
      if (!data?.activation && (data?.membership?.status === "active" || data?.membershipStatus === "active")) {
        toast({ title: "Membership activated", description: "You're in. Welcome." });
        return;
      }
      toast({ title: "Payment received", description: "Your payment was recorded. This page updates once the membership is active." });
    },
    onError: (e: Error, intentId: string) => {
      /* Release 26.94.0 fold (item 8): a fee return whose check failed is offered "Check again", never a new
         payment. */
      if (feeReturnIntentRef.current && feeReturnIntentRef.current === intentId) {
        setFeeReturnUnread({ intentId });
        return;
      }
      /* Second fold (F6): the script return (status and intent_id) keeps its marker and the same-id "Check again" on
         a transient error (no answer, or a server or provider error); any other refusal ends it as before. */
      if (scriptReturnRef.current === intentId && (!(e instanceof ApiError) || e.status >= 500)) {
        setFeeReturnUnread({ intentId });
        return;
      }
      stripScriptReturn(intentId);
      /* WAVE 197 #36 — WRITE (activation). */
      toast({ variant: "destructive", title: "Activation pending", description: describeFailure(e, "write") });
    },
  });
  const didVerifyRef = useRef(false);
  function stripScriptReturn(intentId: string) {
    if (scriptReturnRef.current !== intentId) return;
    scriptReturnRef.current = null;
    const url = new URL(window.location.href);
    url.searchParams.delete("status");
    url.searchParams.delete("intent_id");
    window.history.replaceState({}, "", url.toString());
  }
  useEffect(() => {
    if (didVerifyRef.current) return;
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const status = params.get("status");
    const intentId = params.get("intent_id");
    if (status === "success" && intentId && intentId !== "{PAYMENT_INTENT_ID}") {
      didVerifyRef.current = true;
      /* Second fold (F6): the marker is removed in stripScriptReturn once the check answers, not before. */
      scriptReturnRef.current = intentId;
      verifyMut.mutate(intentId);
      return;
    }
    /* Release 26.94.0 (A4) — the provider's page returns to the plain, purpose-marked address the server gave it.
       A real id the provider appended is verified; otherwise the caller's own still-bound personal fee intent, read
       from the applicant view, is. Nothing is inferred: with neither, nothing is verified and the page stays as is. */
    if (status === "success" && params.get("purpose") === "application_fee") {
      /* Release 26.94.0 fold (item 8): each candidate is trimmed and checked on its own, so a bad
         `payment_intent_id` cannot mask a usable `id`; the fallback is only the caller's bound personal fee. */
      const explicit = [params.get("payment_intent_id"), params.get("id")]
        .map((v) => (v ?? "").trim())
        .find((v) => /^[A-Za-z0-9_-]+$/.test(v)) ?? "";
      const fee = applicantQ.isSuccess ? applicantQ.data?.applicationFee ?? null : null;
      const bound = fee && fee.status === "pending" && (fee.purpose ?? "legacy_personal") === "legacy_personal" ? fee.intentId ?? "" : "";
      const chosen = explicit || bound;
      if (!chosen && applicantQ.isPending) return; // the applicant view is still loading; this effect runs again
      /* The applicant read failed: the return marker is kept and "Check again" repeats the read. */
      if (!chosen && applicantQ.isError) { setFeeReturnUnread({ intentId: null }); return; }
      didVerifyRef.current = true;
      setFeeReturnUnread(null);
      feeReturnIntentRef.current = chosen || null;
      const url = new URL(window.location.href);
      url.searchParams.delete("status");
      url.searchParams.delete("purpose");
      url.searchParams.delete("payment_intent_id");
      url.searchParams.delete("id");
      window.history.replaceState({}, "", url.toString());
      if (chosen) verifyMut.mutate(chosen);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicantQ.isPending, applicantQ.isSuccess, applicantQ.isError]);

  /* Collective registration W4 (4.1 / D1) — POST /api/collective/membership/activation/retry:
     the member's own recovery when a membership payment was received but the activation
     did not complete. No body; the server finds the caller's own settled billing row. */
  const retryActivationMut = useMutation({
    mutationFn: async (endpoint: string): Promise<{ ok: boolean; activation?: "active" | "held" | "unknown"; publication?: "complete" | "incomplete"; reason?: string; message?: string; retryEndpoint?: string | null }> =>
      (await apiRequest("POST", endpoint, {})).json(),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["/api/collective/membership/me"] });
      qc.invalidateQueries({ queryKey: ["/api/collective/applicant/me"] });
      qc.invalidateQueries({ queryKey: ["/api/collective/gate-state"] });
      if (data?.activation === "active" && data.publication === "incomplete") {
        setPublicationGap({ reason: data.reason ?? null, message: data.message ?? null, retryEndpoint: data.retryEndpoint ?? null });
        toast({ title: "Membership active — one record still pending", description: data.message || "Your membership is active, but one access record is still being written. Try Retry again shortly." });
      } else if (data?.activation === "active") {
        setPublicationGap(null);
        toast({ title: "Membership activated", description: "You're in. Welcome." });
      } else if (data?.activation === "unknown") {
        toast({ title: "Membership not confirmed", description: data?.message || "The membership state could not be confirmed; nothing changed. Try again shortly or contact Capavate." });
      } else {
        toast({ title: "Activation still on hold", description: data?.message || "The membership could not be activated yet. Contact Capavate if this does not clear." });
      }
    },
    onError: (e: Error) => {
      qc.invalidateQueries({ queryKey: ["/api/collective/applicant/me"] });
      const code = e instanceof ApiError ? e.code : null;
      /* W4 fold (Review A) — the server's sentence only when it is a server refusal; a transport
         or parse failure keeps the platform's plain write-outcome wording. */
      /* Wave C fold (review 9) — a keyed refusal is worded from its guidance record. */
      const keyed = refusalGuidance(e);
      if (keyed && (guidanceTitle(pageCopy, keyed, seedText(keyed, "title")) || guidanceBody(pageCopy, keyed, seedText(keyed, "body")))) {
        toast({ variant: "destructive", title: guidanceTitle(pageCopy, keyed, seedText(keyed, "title")) || (code && RETRY_ERROR_TITLES[code]) || "", description: guidanceBody(pageCopy, keyed, seedText(keyed, "body")) || describeFailure(e, "write") });
        return;
      }
      toast({ variant: "destructive", title: code && RETRY_ERROR_TITLES[code] ? RETRY_ERROR_TITLES[code] : "Activation retry did not complete", description: e instanceof ApiError && (e.message || "").trim() ? e.message.trim() : describeFailure(e, "write") });
    },
  });
  /* Collective registration W4 — re-verify a settled application fee (fee_settled_activation_pending). */
  const verifyFeeMut = useMutation({
    mutationFn: async (args: { endpoint: string; intentId: string | null }): Promise<{ ok: boolean; membershipStatus?: string; message?: string }> =>
      (await apiRequest("POST", args.endpoint, args.intentId ? { intentId: args.intentId } : {})).json(),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["/api/collective/membership/me"] });
      qc.invalidateQueries({ queryKey: ["/api/collective/applicant/me"] });
      qc.invalidateQueries({ queryKey: ["/api/collective/gate-state"] });
      if (data?.membershipStatus === "active") toast({ title: "Membership activated", description: "You're in. Welcome." });
      /* Post-build fold (P3), retired title: "Payment received — not activated yet" */
      else toast({ title: "Payment received, not activated yet", description: data?.message || "The application fee is settled but the membership is not active yet. Contact Capavate if this does not clear." });
    },
    onError: (e: Error) => toast({ variant: "destructive", title: "Could not re-check the payment", description: e instanceof ApiError && (e.message || "").trim() ? e.message.trim() : describeFailure(e, "write") }),
  });

  // 6) Checkout mutation — POST and follow the hosted payment page URL.
  //    W4: when a live admin catalog is active, post `package_id`; otherwise
  //    post the legacy `tier: "standard"`. The server resolves either to the
  //    SAME unchanged Airwallex createCollectiveIntent path.
  const checkoutMut = useMutation({
    mutationFn: async (pkgId?: string): Promise<{
      checkout_url?: string | null;
      hostedPaymentPageUrl?: string | null;
      airwallex?: MembershipCheckoutHandoff | null;
    }> => {
      const chosen = pkgId
        ?? adminCatalog.find((t) => t.available && t.packageId)?.packageId
        /* Collective registration W4 — the canonical card's price may itself come from a published
           package (`member-tier` carries `packageId` when source is "admin"); an approved payer pays
           that package. */
        ?? (approvedPayer && tierQ.isSuccess && tierQ.data?.source === "admin" ? tierQ.data.packageId : undefined);
      /* Collective registration W4 (D3) — an approved payer must post a published package
         (`package_id`) and the chapter the approval recorded; the legacy `tier` body is
         refused for them by the server (400 PACKAGE_REQUIRED). */
      if (approvedPayer && !chosen) {
        throw new ApiError(400, "No published membership package is available for your category yet. Capavate must publish one before the membership can be paid.", "PACKAGE_REQUIRED", null);
      }
      /* W4 fold (Review A) — the mutation is guarded as well as the controls: no checkout body is
         posted for an approved payer until the approval chapter has been read. */
      if (approvedPayer && !activeChapterId) {
        throw new ApiError(409, SUBSCRIBE_APPROVAL_READ_FAILED_COPY, "APPROVAL_CHAPTER_UNKNOWN", null);
      }
      const resp = await apiRequest("POST", "/api/collective/membership/checkout", {
        ...((useAdminCatalog || approvedPayer) && chosen ? { package_id: chosen } : { tier: "standard" }),
        chapter_id: activeChapterId,
        /* Release 26.94.0 (A5): no success address is sent; the server builds it, absolute, with the real intent id. */
        cancel_url:
          typeof window !== "undefined"
            ? `${window.location.origin}/collective/membership?status=cancelled`
            : undefined,
      });
      return resp.json();
    },
    onSuccess: async (data) => {
      /* Release 26.94.0 (A5): the embedded checkout, else the provider's page (or the stub's own success address);
         with neither, the page says so rather than navigating anywhere. */
      if (await openMembershipPayment(data.airwallex, data.hostedPaymentPageUrl ?? data.checkout_url)) return;
      toast({ variant: "destructive", title: "Payment page unavailable", description: "The payment page could not be opened. Please retry." });
    },
    onError: (e: Error) => {
      /* WAVE 197 #37 — WRITE (checkout session).
         Collective registration W4 (W1 fold A-2 / D3) — the checkout's own refusals are named and
         carry the server's sentence: an earlier payment already received (409
         PAYMENT_ALREADY_RECEIVED — use Retry, do not pay again), an earlier attempt that could not
         be read or closed (503 PRIOR_PAYMENT_*), an inconsistent approval record (409), a missing
         package (400) or the wrong chapter (403). Anything else keeps the generic wording. */
      const code = e instanceof ApiError ? e.code : null;
      /* W4 fold (Review A) — PAYMENT_ALREADY_RECEIVED: the gateway holds a SUCCEEDED intent but the
         billing row is still pending, so the activation retry would answer NOTHING_TO_RETRY. The
         server names that intent (`paymentIntentId`); it is put through the ownership-checked
         verifier here, which records the settlement and runs the activation. No new payment. */
      if (code === "PAYMENT_ALREADY_RECEIVED") {
        const payload = (e as ApiError).payload as { paymentIntentId?: unknown } | null;
        const intentId = payload && typeof payload.paymentIntentId === "string" ? payload.paymentIntentId : null;
        qc.invalidateQueries({ queryKey: ["/api/collective/applicant/me"] });
        if (intentId) {
          toast({ title: CHECKOUT_ERROR_TITLES[code], description: "Nothing new was charged. Confirming that payment now…" });
          verifyMut.mutate(intentId);
          return;
        }
        /* Release 26.94.0 (A5): the membership read is refreshed too, so the page shows the settled state. */
        qc.invalidateQueries({ queryKey: ["/api/collective/membership/me"] });
        toast({ variant: "destructive", title: CHECKOUT_ERROR_TITLES[code], description: (e.message || "").trim() || describeFailure(e, "write") });
        return;
      }
      /* Wave C fold (review 9) — a refusal that names its guidance key is worded from that record: the title and
         sentence the lead approves (the code's existing title while the key has no wording yet). A payment already
         received is settled by the server before it answers; the reads are refreshed and nothing is paid again. */
      const keyed = refusalGuidance(e);
      if (code && keyed) {
        qc.invalidateQueries({ queryKey: ["/api/collective/applicant/me"] });
        qc.invalidateQueries({ queryKey: ["/api/collective/membership/me"] });
        qc.invalidateQueries({ queryKey: ["/api/collective/gate-state"] });
        const title = guidanceTitle(pageCopy, keyed, seedText(keyed, "title")) || CHECKOUT_ERROR_TITLES[code] || "";
        const description = guidanceBody(pageCopy, keyed, seedText(keyed, "body")) || CHECKOUT_ERROR_FALLBACK_SENTENCES[code] || describeFailure(e, "write");
        toast(code === "PAYMENT_ALREADY_RECEIVED" ? { title, description } : { variant: "destructive", title, description });
        return;
      }
      if (code && CHECKOUT_ERROR_TITLES[code]) {
        qc.invalidateQueries({ queryKey: ["/api/collective/applicant/me"] });
        if (CHECKOUT_STALE_PACKAGE_CODES.has(code)) {
          qc.invalidateQueries({ queryKey: ["/api/collective/membership/tiers"] });
          qc.invalidateQueries({ queryKey: ["/api/collective/member-tier"] });
          qc.invalidateQueries({ queryKey: ["/api/collective/gate-state"] });
        }
        /* The server's own sentence when it sent one (read from the body, not from the
           status wording); otherwise the plain sentence kept here for that code. */
        const body = (e as ApiError).payload as { message?: unknown } | null;
        const serverSentence = body && typeof body.message === "string" ? body.message.trim() : "";
        const description = serverSentence || CHECKOUT_ERROR_FALLBACK_SENTENCES[code] || describeFailure(e, "write");
        toast({ variant: "destructive", title: CHECKOUT_ERROR_TITLES[code], description });
        return;
      }
      toast({ variant: "destructive", title: "Checkout failed", description: describeFailure(e, "write") });
    },
  });

  // 7) Portal mutation — POST and follow portal_url.
  const portalMut = useMutation({
    mutationFn: async (): Promise<{ portal_url?: string }> => {
      const resp = await apiRequest("POST", "/api/collective/membership/portal", {
        chapter_id: activeChapterId,
        return_url:
          typeof window !== "undefined"
            ? `${window.location.origin}/collective/membership`
            : undefined,
      });
      return resp.json();
    },
    onSuccess: (data) => {
      if (data.portal_url && typeof window !== "undefined") {
        window.location.href = data.portal_url;
      }
    },
    onError: (e: Error) =>
      /* WAVE 197 #38 — WRITE (portal session creation). */
      toast({ variant: "destructive", title: "Could not open billing portal", description: describeFailure(e, "write") }),
  });

  /* WAVE 202 · ITEM A · R178.1 — THE OWNER'S PER-PRICE CHOICE FOR THIS PRICE.
     THE OWNER'S WORDS: "the admin area pricing section should allow me to choose
     between annual and/or monthly pricing. Whatever I choose should be dynamically
     displayed in the frontend."

     Wave 199 asked one platform-wide question here. This asks about THIS price. The
     scope is derived from the key the server actually served (`tierQ.data.key`),
     never spelled out in this file, so a renamed or re-pointed canonical membership
     row cannot leave the page consulting a scope that no longer exists — and no
     pricing identifier is compiled in to decide what a screen shows (R156.2).

     Before the tier loads the scope is the empty string, which no recorded choice
     can match, so the hook returns the platform-wide answer. That is the fail-closed
     answer and is exactly what wave 199 rendered. These two hooks sit ABOVE the
     `!collectiveOn` early return so their call order is unconditional.

     PLACEMENT: this is an ADDED pair of statements. No existing statement, literal or
     JSX node was moved, reworded or removed. */
  const memberTierScopeKey = platformFeeScope(tierQ.data?.key ?? "");
  const monthlyDisplayAllowed = useMonthlyDisplayAllowedForScope(memberTierScopeKey);
  const memberTierPeriodOffer = usePricePeriodOffer(memberTierScopeKey);
  /* PP2669 · B1-a — live policy flag for annual-package presentation (fail-closed). */
  const showMonthlyEquivalent = useShowMonthlyEquivalent();
  /* Wave C (A-WC-14, G11): the billing period of the member's live package, when the price comes from a published
     package; null when no live package is known (canonical fee or unconfigured), in which case the period offer
     alone decides, as before. */
  const livePackageInterval =
    tierQ.data?.source === "admin" && tierQ.data.packageId ? normaliseInterval(tierQ.data.billingPeriod) || null : null;

  if (!collectiveOn) return null;

  /* W4 fold (Review A) — a waived application fee is classified "settled, activation pending" too;
     the card must not say a payment was received when none was. */
  const feeWaived = applicantQ.data?.applicationFee?.status === "waived";
  /* W4 fold (Review B, D3) — an approved payer has no current membership whatever the read
     returns (the server answers null for them too). */
  const current = approvedPayer ? null : (meQ.data?.membership ?? null);
  const hasActive =
    current !== null && (current.status === "active" || current.status === "past_due");
  const detail = detailQ.data?.membership ?? null;
  /* Phase 5c: the end of the paid period from the detail read, or from `/membership/me` (epoch seconds) when the
     detail read has not answered; the field is labelled "Paid period ended" once the server says the period has
     ended on its own clock (`renewal.periodEnded`, or `renewal.periodLapsed` on an active row). Only when the server
     gives neither (an older server) does a past-due or cancelled row compare its end with the browser's clock. */
  const periodEndIso: string | null = detail?.currentPeriodEnd
    ?? (current?.currentPeriodEnd && current.currentPeriodEnd > 0 ? new Date(current.currentPeriodEnd * 1000).toISOString() : null);
  const periodEnded = current !== null && (
    (meQ.isSuccess && (meQ.data?.renewal?.periodEnded === true || meQ.data?.renewal?.periodLapsed === true))
    || (typeof meQ.data?.renewal?.periodEnded !== "boolean" && (current.status === "past_due" || current.status === "cancelled") && periodEndIso !== null && Date.parse(periodEndIso) <= Date.now())
  );
  /* Release review A (must-fix 3) — a price retained from an earlier read is not the current
     published price; only a successful read quotes. The canonical card already renders its
     read-failure state from `tierQ.isError`. */
  const tier = tierQ.isSuccess ? tierQ.data ?? null : null;
  const isCurrent = hasActive && current?.status === "active";
  /* PP2669 · A4 (PP-06) — the two facts Subscribe needs, computed once and
     applied to BOTH branches below. */
  /* Wave 6 COL-01 — while member reads are not allowed, the membership fact
     comes from the shared gate-state answer rather than from a protected read
     that is no longer started. */
  /* Collective registration W4 (4.1 / D3) — an approved payer may pay: the gate is the server's
     `membership_payment_due` denial, so the button is live and labelled "Pay membership". Every
     other pending kind keeps Subscribe closed with the server's reason. */
  const baseMembershipGate: MembershipGate = memberReadable
    ? chapterMissing
      ? adminView
        ? { kind: "none", reason: "denied", message: adminViewBody }
        : { kind: "none", reason: "no_chapter" }
      : membershipGateFrom(meQ)
    : lapsedPayerGate
      /* IR-B3 — the gate-state lapsed payer pays on their recorded chapter; none recorded is the same
         "no chapter" answer a member gets, and the gate is "checking" while that read is in flight. */
      ? activeChapterId
        ? { kind: "lapsed_payer" }
        : meChaptersQ.isSuccess
          ? { kind: "none", reason: "no_chapter" }
          : { kind: "checking" }
    : approvedPayer
      /* W4 fold (Review A) — the payer is only open once `applicant/me` has named the approval
         chapter and category; while that read is in flight the gate is "checking", and when it
         failed the gate carries the read failure so no pay control opens on a guess. */
      ? activeChapterId
        ? { kind: "approved_payer" }
        : applicantQ.isError
          ? { kind: "none", reason: "denied", message: SUBSCRIBE_APPROVAL_READ_FAILED_COPY }
          : { kind: "checking" }
      : membershipGateFromGateState(
          gateState.status,
          gateState.error,
          applicantFresh && applicantQ.data?.membershipStatus === "pending_payment" && (pending === null || pending.kind === "application_fee_outstanding"),
          gateState.gate?.denialMessage ?? null,
          gateState.pendingKind === "activation_pending" || gateState.pendingKind === "membership_state_unknown"
            || pending?.kind === "activation_pending" || pending?.kind === "membership_state_unknown",
          gateState.gate?.denialReason === "application_pending",
        );
  /* Wave C A-WC-10 (G2) — the server's own renewal facts from `/membership/me`. A past-due or period-expired row
     (or a payer the gate admitted as lapsed) gets the pay control, never the application-fee label; a current row
     outside the renewal window cannot start a checkout (the server answers 409 ALREADY_ACTIVE), whatever its
     cancel-at-period-end flag. */
  const meRead = meQ.isSuccess ? meQ.data ?? null : null;
  const lapsedPayerRow =
    meRead !== null &&
    (meRead.lapsedPayer != null || meRead.renewal?.periodLapsed === true || meRead.membership?.status === "past_due");
  const membershipGate: MembershipGate =
    lapsedPayerRow && (baseMembershipGate.kind === "confirmed" || baseMembershipGate.kind === "approved_payer")
      ? { kind: "lapsed_payer" }
      : baseMembershipGate;
  /* Wave C fold (review 5) — ONE availability decision from the server's `/me` facts (renewal.open and
     lapsedPayer) drives both the canonical card and the package cards:
       lapsed  — past due, period ended or admitted as a lapsed payer: the pay control is live;
       open    — a current member inside the renewal window: a labelled Renew control is live, whatever the
                 cancel-at-period-end flag (the worker may be off; the member renews by hand);
       closed  — a current member outside the window: no control is live (the server answers ALREADY_ACTIVE);
       unknown — a current member whose renewal facts were not returned: no control is live.
     null for anyone who is not a current or lapsed member (the membership gate decides). "Subscribed" only ever
     labels a disabled control. */
  const renewalAvailability: "lapsed" | "open" | "closed" | "unknown" | null = lapsedPayerRow
    ? "lapsed"
    : !isCurrent
      ? null
      : meRead?.renewal?.open === true
        ? "open"
        : meRead?.renewal?.open === false
          ? "closed"
          : "unknown";
  const renewalClosed = renewalAvailability === "closed";
  const renewalBlocked = renewalAvailability === "closed" || renewalAvailability === "unknown";
  const renewalNoteState: "closed" | "lapsed" | "open" | null =
    renewalAvailability === "closed" ? "closed" : renewalAvailability === "open" ? "open" : renewalAvailability === "lapsed" && membershipGate.kind === "lapsed_payer" ? "lapsed" : null;
  /* Collective registration W4 (4.4) — an active member with NO billing row on the platform
     (bootstrapped or grandfathered): the membership is active and Subscribe starts the recurring
     payment for it; the sentence says so instead of leaving the button unexplained. */
  const activeWithoutBilling = memberReadable && !chapterMissing && !adminView && meQ.isSuccess && current === null;

  const canonicalPriceOnRecord =
    tier !== null &&
    tier.amountMinor !== null &&
    tier.currency !== null &&
    tier.source !== "unconfigured";
  /* Release review B (must-fix 1) — the canonical card's Subscribe button (an active member whose
     billing row is missing, no published package) posts the legacy `tier: "standard"` body, which the
     server refuses with 503 `tier_not_configured` unless the payment provider AND the standard tier's
     provider price are configured. The catalogue read (`env_fallback`) states both in the standard
     tier's `available`; the button follows it, so the page never invites a payment the server refuses.
     Unknown (catalogue not read yet, or an admin catalogue) keeps the previous behaviour. */
  const canonicalTierChargeable: boolean = (() => {
    const c = catalogQ.data;
    if (!c || c.source !== "env_fallback") return c?.airwallexConfigured !== false;
    const std = (c.tiers ?? []).find((t) => (t as { tier?: string }).tier === "standard" || t.slug === "standard");
    return std ? std.available : c.airwallexConfigured !== false;
  })();
  const canonicalSubscribe = subscribeAvailability(canonicalPriceOnRecord, membershipGate, canonicalTierChargeable);
  const activeNoBillingPayable = useAdminCatalog
    ? adminCatalog.some((t) => t.available && !!t.packageId && t.unitAmount !== null && t.currency !== null)
    : canonicalSubscribe.enabled;
  const cadenceWord = (interval: string | null | undefined): string => {
    const n = normaliseInterval(interval);
    if (n === "year") return "annual";
    if (n === "month") return monthlyDisplayAllowed ? "monthly" : "recurring";
    return "recurring";
  };
  const activeNoBillingCadence = useAdminCatalog
    ? (adminCatalog.length === 1 ? cadenceWord(adminCatalog[0]?.interval) : "recurring")
    : cadenceWord(tier?.billingPeriod);
  /* W4 fold (Review A) — whether an approved payer can actually pay on this page: a published
     package that the payment provider can charge (catalogue `available`), or the canonical card
     when it carries a published package and the provider is configured. The due card's sentence
     follows this so it never invites a payment the buttons below refuse. */
  const providerConfigured = catalogQ.data?.airwallexConfigured !== false;
  const payablePackageOnPage =
    adminCatalog.some((t) => t.available && !!t.packageId)
    || (!useAdminCatalog && canonicalPriceOnRecord && tier?.source === "admin" && !!tier.packageId && providerConfigured);
  const packageUnavailableReason: string | null = payablePackageOnPage
    ? null
    : catalogQ.isError
      ? "the package list could not be read"
      : !providerConfigured
        ? "the payment provider is not configured for this package yet"
        : useAdminCatalog
          ? "the published package's provider price does not match its published price"
          : null;

  return (
    <div className="container mx-auto px-4 py-8 max-w-3xl" data-testid="collective-membership-page">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Collective Membership</h1>
        {/* WAVE 199 · ITEM B (R173.6) — THE CADENCE SENTENCE IS NOT DELETED AND NOT
            REWORDED (R143.1). It is shown while the admin offers monthly, and a
            STATIC SIBLING below carries the part of it that is true regardless of
            cadence. Both literals stay in the source, so neither is dropped from the
            copy inventory. */}
        {monthlyDisplayAllowed && (
        <p className="text-muted-foreground">
          One membership, billed monthly and renewing automatically until you cancel.
        </p>
        )}
        {!monthlyDisplayAllowed && (
        <p className="text-muted-foreground" data-testid="w199-membership-renewal-note">
          One membership, renewing automatically until you cancel. The billing period is the one an administrator has configured.
        </p>
        )}
      </div>

      {/* An administrator with no active membership of their own is told so, once, here. */}
      {adminView && (
        <div className="mb-8 rounded-md border p-4 text-sm" data-testid="membership-admin-view">
          <p className="font-medium" data-testid="membership-admin-view-title">{adminViewTitle}</p>
          <p className="text-muted-foreground" data-testid="membership-admin-view-body">{adminViewBody}</p>
        </div>
      )}

      {/* Wave 6 COL-01 — inserted first notice for an account the server
          confirmed is not a Collective member, with the way to apply. */}
      {/* Collective registration W4 (4.1) — withheld for a pending_payment account (the state card
          below says what is due) and for an application under review (no "apply" loop). */}
      {gateState.status === "non_member" && gateState.pendingKind === null && applicantQ.data?.membershipStatus !== "pending_payment" && (
        <div
          className="mb-8 rounded-md border p-4 text-sm"
          data-testid="collective-not-member-notice"
        >
          {gateState.gate?.denialReason === "application_pending" ? (
            <p data-testid="text-application-under-review">Your Collective application is with our review team. Once it is approved, you pay your membership from this page to activate access. Nothing has been charged.</p>
          ) : (
            <>
              <p>You are not a Collective member yet.</p>
              <Link href="/investor/apply-to-collective" className="underline" data-testid="link-collective-apply">
                Apply to join
              </Link>
            </>
          )}
        </div>
      )}

      {/* Collective registration W4 (4.1 / D1 / D2) — the approved applicant's state card, one per
          kind the server classifies: membership payment due (pay from the package cards below),
          payment received but activation pending (Retry / Check again), or an incomplete approval
          record (an administrator must re-approve; nothing to pay). The application-fee case keeps
          its own banner below. The three cards sit in one labelled region so the page's existing
          cards keep their positions. */}
      {pending && (pending.kind === "membership_payment_due" || pending.kind === "activation_pending" || pending.kind === "membership_state_unknown") && (
      <section aria-label="Your approved application" data-testid="section-approved-application">
      {pending.kind === "membership_payment_due" && (
        <Card className="mb-8 border-emerald-300" data-testid="membership-due-card">
          <CardHeader>
            <CardTitle className="text-lg">Your application was approved — pay your membership to activate it</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p data-testid="text-membership-due">
              {canonicalPriceOnRecord && tier
                ? <>The membership is <strong>{formatMinorForDisplay(tier.amountMinor as number, tier.currency as string)} {(tier.currency as string).toUpperCase()}{cadenceSuffix(tier.billingPeriod, monthlyDisplayAllowed) || (tier.billingPeriod ? ` per ${periodLabel(tier.billingPeriod)}` : "")}</strong>. There is no application fee. {payablePackageOnPage
                    ? <>Choose the package below to pay. Once the payment is confirmed the membership is activated and this page checks the result; if the check does not clear, Retry is offered here. Nothing is charged until you choose to pay.</>
                    : <>Payment is not available right now{packageUnavailableReason ? `: ${packageUnavailableReason}.` : "; Capavate needs to complete the payment set-up first."} Nothing is charged until you choose to pay.</>}</>
                : tier && tier.source === "unconfigured"
                  ? <>{unconfiguredPriceSentence(tier, "approved_payer")} Nothing is charged until a price is published and you choose to pay.</>
                  : tierQ.isError
                    ? <>The published membership price for your category could not be read right now. Nothing is charged until a price is published and you choose to pay.</>
                    : <>Reading the published membership price for your category…</>}
            </p>
            {pending.membershipPrice && canonicalPriceOnRecord && tier && (pending.membershipPrice.amountMinor !== tier.amountMinor || pending.membershipPrice.currency !== tier.currency || normaliseInterval(pending.membershipPrice.interval) !== normaliseInterval(tier.billingPeriod)) && (
              <p className="text-xs text-amber-800" data-testid="text-membership-price-changed">
                The price recorded at your approval was {formatMinorForDisplay(pending.membershipPrice.amountMinor, pending.membershipPrice.currency)} {pending.membershipPrice.currency.toUpperCase()} per {periodWord(pending.membershipPrice.interval)}; the published price is now {formatMinorForDisplay(tier.amountMinor as number, tier.currency as string)} {(tier.currency as string).toUpperCase()}{tier.billingPeriod ? ` per ${periodWord(tier.billingPeriod)}` : ""}. You pay the published price and billing period shown here.
              </p>
            )}
          </CardContent>
        </Card>
      )}
      {pending.kind === "activation_pending" && (
        <Card className="mb-8 border-amber-300" data-testid="activation-pending-card">
          <CardHeader>
            <CardTitle className="text-lg">{feeWaived ? "Your application fee was waived — activation pending" : "Your payment was received — activation pending"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p data-testid="text-activation-pending">
              {feeWaived
                ? <>Your application fee was waived, so nothing was paid, but the membership has not been activated yet. Nothing is owed and nothing will be charged. Use the button below to check again; if this does not clear shortly, {contactCapavate}.</>
                : <>Your payment is on record but the membership has not been activated yet. Nothing more is owed and nothing else will be charged. Use the button below to retry; if this does not clear shortly, {contactCapavate}.</>}
            </p>
            {pending.retryEndpoint && (
              <Button onClick={() => retryActivationMut.mutate(pending.retryEndpoint!)} disabled={retryActivationMut.isPending} data-testid="button-activation-retry">
                {retryActivationMut.isPending ? "Retrying…" : "Retry activation"}
              </Button>
            )}
            {!pending.retryEndpoint && pending.verifyEndpoint && (
              <Button variant="outline" onClick={() => verifyFeeMut.mutate({ endpoint: pending.verifyEndpoint!, intentId: applicantQ.data?.applicationFee?.intentId ?? null })} disabled={verifyFeeMut.isPending} data-testid="button-activation-recheck">
                {verifyFeeMut.isPending ? "Checking…" : "Check again"}
              </Button>
            )}
          </CardContent>
        </Card>
      )}
      {pending.kind === "membership_state_unknown" && (
        <Card className="mb-8 border-rose-300" data-testid="membership-state-unknown-card">
          <CardHeader>
            <CardTitle className="text-lg">Your approval record is incomplete</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p role="alert" data-testid="text-membership-state-unknown">
              Your membership record is incomplete, so your membership cannot be paid or activated from this page yet. An administrator needs to review and re-approve your application; to reach one, {contactCapavate}. No new charge is created here; if you have already paid, that payment stays on record and nothing further is charged.
            </p>
            {pending.companyFeeElsewhere === true && <CompanyFeeElsewhereNote />}
          </CardContent>
        </Card>
      )}
      </section>
      )}
      {/* Release 26.94.0 fold (item 8): the application-fee return could not be checked; "Check again" only. */}
      {feeReturnUnread && (
        <div role="status" className="mb-8 space-y-3 rounded-md border border-amber-300 p-4 text-sm" data-testid="card-fee-return-unread">
          <h2 className="text-lg font-semibold">{feeSay(feeReturnUnread.unconfirmed ? "collective.membership.fee_payment_unconfirmed" : "collective.membership.fee_return_unread").title}</h2>
          <p data-testid="text-fee-return-unread">{feeSay(feeReturnUnread.unconfirmed ? "collective.membership.fee_payment_unconfirmed" : "collective.membership.fee_return_unread").description}</p>
          <Button
            variant="outline"
            disabled={verifyMut.isPending || applicantQ.isFetching}
            onClick={() => { if (feeReturnUnread.intentId) verifyMut.mutate(feeReturnUnread.intentId); else void applicantQ.refetch(); }}
            data-testid="button-fee-return-check-again"
          >
            Check again
          </Button>
        </div>
      )}
      {/* W4 fold (Review A) — active membership, incomplete publication: Retry stays available. */}
      {publicationGap && (
      <section aria-label="Membership record still being completed" data-testid="section-publication-gap">
        <Card className="mb-8 border-amber-300" data-testid="publication-incomplete-card">
          <CardHeader>
            <CardTitle className="text-lg">Your membership is active — one record is still being completed</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p data-testid="text-publication-incomplete">
              {publicationGap.message || "Your membership is active, but one access record is still being written. Nothing further is charged."} If a Collective page refuses you, use Retry; if this does not clear shortly, {contactCapavate}.
            </p>
            {publicationGap.retryEndpoint && (
              <Button onClick={() => retryActivationMut.mutate(publicationGap.retryEndpoint!)} disabled={retryActivationMut.isPending} data-testid="button-publication-retry">
                {retryActivationMut.isPending ? "Retrying…" : "Retry"}
              </Button>
            )}
          </CardContent>
        </Card>
      </section>
      )}
      {/* Wave 6 COL-01 — no chapter is recorded, so no chapter is guessed. */}
      {chapterMissing && !adminView && (
        <p className="mb-8 text-sm text-muted-foreground" data-testid="membership-chapter-required">
          {MEMBERSHIP_CHAPTER_REQUIRED_COPY}
        </p>
      )}

      {/* PP2669 · B1-b (R4) — APPROVED, APPLICATION FEE OUTSTANDING. The member
          gates stay closed until the fee settles (webhook / verify) or an admin
          waives it; this banner is the one place the applicant can pay. */}
      {/* Collective registration W4 — shown for the application-fee kind only (and for a server that
          sends no classification). The "no fee charge on record — contact support" sentence inside
          is therefore no longer shown to a member whose only step is the membership payment. */}
      {applicantFresh && applicantQ.data?.membershipStatus === "pending_payment" && (pending === null || pending.kind === "application_fee_outstanding") && (
        <Card className="mb-8 border-amber-300" data-testid="application-fee-banner">
          <CardHeader>
            <CardTitle className="text-lg">Your application was approved — one step left</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {(() => {
              const fee = applicantQ.data?.applicationFee ?? null;
              if (!fee) {
                return (
                  <p data-testid="application-fee-missing" role="alert">
                    Your membership is waiting on an application fee, but no fee charge is on record for your account. Please contact support; nothing will be charged until it is resolved.
                  </p>
                );
              }
              const amount = formatMinorForDisplay(fee.amountMinor, fee.currency);
              const failed = fee.status === "failed";
              if (fee.status === "succeeded" && fee.failureReason === "SEAT_NOT_CONFIRMED") {
                /* LD2776 · OD-21 (W2 R4, Opus/Sol): the payment settled on a page opened earlier but the
                   one admission ground no longer held, so the membership was NOT activated. The applicant
                   is told the money was received and is never offered a second payment; "Check again"
                   re-verifies (activates once the position is confirmed again). */
                return (
                  <>
                    <p className="text-red-700" role="alert" data-testid="application-fee-settled-without-seat">
                      Your application fee payment of <strong>{amount}</strong> was received, but your Collective membership was not activated: membership requires a confirmed position on a Capavate cap table, and your position is no longer confirmed. Nothing further will be charged. Capavate will review the fee with you (refund or activation once your position is confirmed).
                    </p>
                    <Button
                      variant="outline"
                      onClick={() => fee.intentId && verifyMut.mutate(fee.intentId)}
                      disabled={verifyMut.isPending || !fee.intentId}
                      data-testid="button-application-fee-recheck"
                    >
                      {verifyMut.isPending ? "Checking…" : "Check again"}
                    </Button>
                  </>
                );
              }
              return (
                <>
                  <p data-testid="application-fee-amount">
                    One-time application fee: <strong>{amount}</strong>. Your Collective membership activates as soon as the payment is confirmed.
                    {/* W4 fold (Review B) — the same explicit no-charge reassurance the other pending cards carry. */}
                    {fee.status === "pending" && fee.attempt <= 1 && !fee.failureReason ? " Nothing has been charged yet." : ""}
                  </p>
                  {failed && (
                    <p className="text-red-700" role="alert" data-testid="application-fee-failed">
                      The last payment attempt did not go through. You can retry; you will not be charged twice.
                    </p>
                  )}
                  {fee.status === "pending" && fee.failureReason === "SEAT_NOT_CONFIRMED" && (
                    /* LD2776 · OD-21 (owner): the fee was NOT charged because the one admission ground
                       (a confirmed cap-table position) no longer holds — the applicant is told why. */
                    <p className="text-red-700" role="alert" data-testid="application-fee-seat-not-confirmed">
                      Your application fee was not charged: Collective membership requires a confirmed position on a Capavate cap table, and your position is no longer confirmed. Contact Capavate if you believe this is an error.
                    </p>
                  )}
                  {fee.status === "pending" && fee.failureReason?.startsWith("ATTEMPT_FAILED:") && (
                    /* PP2669 (Sol N2): an attempt failed but the same payment is still open — no second charge. */
                    <p className="text-red-700" role="alert" data-testid="application-fee-attempt-failed">
                      Your last payment attempt did not go through. The same payment is still open — continue below; you will not be charged twice.
                    </p>
                  )}
                  {fee.status === "pending" && fee.attempt > 1 && (
                    <p className="text-muted-foreground" data-testid="application-fee-retry-note">Payment attempt {fee.attempt}.</p>
                  )}
                  <Button
                    onClick={() => payFeeMut.mutate()}
                    disabled={payFeeMut.isPending}
                    data-testid={failed ? "button-application-fee-retry" : "button-application-fee-pay"}
                  >
                    {payFeeMut.isPending ? "Opening payment page…" : failed ? "Retry payment" : "Pay application fee"}
                  </Button>
                </>
              );
            })()}
          </CardContent>
        </Card>
      )}

      {current && (
        <Card className="mb-8" data-testid="current-membership-card">
          <CardHeader className="flex flex-row items-start justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-3 text-lg">
                Your current membership
                <Badge variant={statusBadgeVariant(current.status)} data-testid="membership-status-badge">{membershipStatusLabel(pageCopy, current.status)}</Badge>
              </CardTitle>
              <p className="mt-1 text-sm text-muted-foreground capitalize">
                Collective membership
                {current.cancelAtPeriodEnd && (
                  <span className="ml-2 text-amber-600">— cancels at period end</span>
                )}
              </p>
            </div>
            {hasActive && (
              <Button
                variant="outline"
                onClick={() => portalMut.mutate()}
                disabled={portalMut.isPending}
                data-testid="manage-subscription-btn"
              >
                <ExternalLink className="mr-2 h-4 w-4" />
                {portalMut.isPending ? "Opening…" : "Manage subscription"}
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <dl
              className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3"
              data-testid="membership-billing-detail"
            >
              <div>
                <dt className="text-muted-foreground">Amount</dt>
                <dd className="font-medium" data-testid="membership-amount">
                  {/* WAVE 152 · ITEM G · G-C8 — "Not on record / month" would be
                      nonsense, so the cadence is suppressed when there is no
                      amount to attach it to. */}
                  {/* WAVE 199 · ITEM B (R173.6) — the AMOUNT is unconditional; only
                      the cadence suffix is withheld when the recorded cadence is
                      monthly and the admin does not offer monthly. Suppressing the
                      figure as well would take a fact away from a member who is
                      being charged it. No cadence is ever substituted and no annual
                      equivalent is derived (forbid_x12_derivation). */}
                  {tier && tier.amountMinor !== null
                    ? `${formatMoneyMinor(tier.amountMinor, tier.currency)}${cadenceSuffix(tier.billingPeriod, monthlyDisplayAllowed)}`
                    : MONEY_NOT_ON_RECORD}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Plan</dt>
                <dd className="font-medium capitalize" data-testid="membership-plan">
                  Collective membership
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Status</dt>
                <dd className="font-medium" data-testid="membership-status">
                  {membershipStatusLabel(pageCopy, current.status)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Payment date</dt>
                <dd className="font-medium" data-testid="membership-payment-date">
                  {detail?.paymentDate ? formatIsoDate(detail.paymentDate) : copyLabel(pageCopy, LABEL_KEY_NOT_AVAILABLE)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground" data-testid="membership-expiry-label">
                  {periodEnded ? copyLabel(pageCopy, LABEL_KEY_PERIOD_ENDED) : current.cancelAtPeriodEnd ? "Expires" : "Renews / valid until"}
                </dt>
                <dd className="font-medium" data-testid="membership-expiry">
                  {periodEndIso ? formatIsoDate(periodEndIso) : copyLabel(pageCopy, LABEL_KEY_NOT_AVAILABLE)}
                </dd>
              </div>
            </dl>
            {/* WAVE 202 · ITEM A · R178.1 + R143.4 — WHEN AN ANNUAL PRICE IS OFFERED
                BUT NONE EXISTS, SAY SO.

                The Collective membership is on record as a monthly amount with NO
                annual price anywhere in any store. If the owner chooses to offer
                annual for this price before he sets one, the honest answer is this
                sentence — not $0.00 ("Capavate will not show a zero total for a
                figure it does not hold", R143.4) and not the monthly amount times
                twelve (`forbid_x12_derivation = 1`, R156.1/R156.2). The amount above
                is unaffected either way, so this page can never end up priceless.

                ADDED as a new sibling <p> AFTER the closing </dl>. `p` is not a
                PANEL_TAG and no <dd>, <dt> or grid cell is added, moved or
                renumbered (R143.1; wave 182 — a new cell renumbers its siblings). */}
            {memberTierPeriodOffer !== null &&
              memberTierPeriodOffer.annualOffered &&
              memberTierPeriodOffer.annualAmountMinor === null &&
              livePackageInterval !== "year" && (
                <p
                  className="mt-3 text-xs leading-snug text-muted-foreground"
                  data-testid="text-membership-annual-not-set"
                >
                  An annual price for Collective membership has not been set yet, so
                  only the amount above is shown. Capavate will not work an annual
                  figure out from the monthly one.
                </p>
              )}
            {/* Wave C (A-WC-14, G11): the term sentence, only when the live package is not annual. A sibling <p>
                after the closing </dl>, like the sentence above, so no grid cell is added or renumbered. */}
            {livePackageInterval !== null && livePackageInterval !== "year" && (
              <p className="mt-3 text-xs leading-snug text-muted-foreground" data-testid="text-membership-not-annual">
                <GuidanceText
                  k="collective.membership.not_annual"
                  fallback={COLLECTIVE_WAVE_C_SEED["collective.membership.not_annual"].body}
                />
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Collective registration W4 (4.4) — active member with no billing row on the platform. */}
      {activeWithoutBilling && (
        <p className="mb-4 text-sm text-muted-foreground" data-testid="text-active-no-billing">
          Your Collective membership is active, and no membership payment is on record on the platform for it yet.{" "}
          {/* W4 fold (Review A / C) — the promise is only made when a payment can actually be started
              here: a published price and a usable Subscribe; the cadence is named only when one
              package is on offer, so several differently billed packages are not summarised as one. */}
          {activeNoBillingPayable
            ? <>Subscribing below starts the {activeNoBillingCadence} payment for this membership; it does not create a second membership.</>
            : <>No membership payment can be started from this page right now{canonicalPriceOnRecord || useAdminCatalog ? "" : " because no membership price is published yet"}; your membership stays active and nothing is charged.</>}
        </p>
      )}

      {/* W4 — dynamic admin catalog (rendered only when a live admin package exists). */}
      {useAdminCatalog && (
        <div className={adminCatalog.length === 1 ? "grid gap-4" : adminCatalog.length === 2 ? "grid gap-4 md:grid-cols-2" : "grid gap-4 md:grid-cols-3"} data-testid="dynamic-catalog">
          {/* Phase 5c: one published package takes the full content width under the membership card (in a third of
              the column its title wrapped onto three lines); two share the row; three or more keep three columns. */}
          {adminCatalog.map((p) => (
            <Card key={p.packageId ?? p.slug} data-testid={`package-card-${p.slug}`}>
              <CardHeader>
                <CardTitle>{p.label}</CardTitle>
                {/* PP2669 · B1-a — an ANNUAL package is presented through the one
                    shared presenter (monthly equivalent only when the live display
                    policy allows it); other cadences keep the amount + period. */}
                {(p.interval === "year" || p.interval === "annual") && p.unitAmount !== null && p.currency !== null ? (
                  (() => {
                    const d = describeAnnualPrice(p.unitAmount, { showMonthlyEquivalent, currency: p.currency });
                    return (
                      <p className="text-2xl font-bold" data-testid={`package-price-${p.slug}`}>
                        {d.headline}
                        {d.qualifier && <span className="block text-sm font-normal text-muted-foreground">{d.qualifier}</span>}
                      </p>
                    );
                  })()
                ) : (
                <p className="text-2xl font-bold">
                  {formatMoneyMinor(p.unitAmount, p.currency)}
                  <span className="text-sm font-normal text-muted-foreground"> / {periodLabel(p.interval ?? undefined)}</span>
                </p>
                )}
                {p.description && <p className="text-sm text-muted-foreground">{p.description}</p>}
              </CardHeader>
              <CardContent className="space-y-4">
                <Button
                  className="w-full"
                  onClick={() => checkoutMut.mutate(p.packageId)}
                  /* WAVE 24 · ITEM 3a, second path. Same defect one branch over:
                     an admin package whose `unitAmount`/`currency` is null also
                     renders "—" through `formatMoneyMinor`, and its Subscribe
                     button was live. A package with no stated price cannot be
                     bought. */
                  /* PP2669 · A4 (PP-06) — the membership fact is added to this
                     branch too: checkout is behind `requireCollectiveMember`, so
                     a package card must not offer a button the server will 403. */
                  disabled={
                    checkoutMut.isPending ||
                    !p.available ||
                    !p.packageId ||
                    p.unitAmount === null ||
                    p.currency === null ||
                    (membershipGate.kind !== "confirmed" && membershipGate.kind !== "approved_payer" && membershipGate.kind !== "lapsed_payer") ||
                    renewalBlocked
                  }
                  data-testid={`subscribe-btn-${p.slug}`}
                >
                  {checkoutMut.isPending
                    ? copyLabel(pageCopy, LABEL_KEY_REDIRECTING)
                    : p.unitAmount === null || p.currency === null
                      ? copyLabel(pageCopy, LABEL_KEY_PRICE_UNAVAILABLE)
                      : renewalAvailability === "open" && p.available
                        ? copyLabel(pageCopy, LABEL_KEY_RENEW)
                        : renewalBlocked
                          ? copyLabel(pageCopy, LABEL_KEY_SUBSCRIBED)
                      : membershipGate.kind === "checking"
                        ? SUBSCRIBE_CHECKING_LABEL
                        : membershipGate.kind === "none"
                          ? (membershipGate.reason === "fee_outstanding" ? SUBSCRIBE_FEE_OUTSTANDING_LABEL : membershipGate.reason === "pending_hold" ? SUBSCRIBE_PENDING_HOLD_LABEL : membershipGate.reason === "under_review" ? SUBSCRIBE_UNDER_REVIEW_LABEL : SUBSCRIBE_MEMBERSHIP_REQUIRED_LABEL)
                          : p.available
                            ? copyLabel(pageCopy, membershipGate.kind === "approved_payer" || membershipGate.kind === "lapsed_payer" ? SUBSCRIBE_APPROVED_PAYER_LABEL : LABEL_KEY_SUBSCRIBE)
                            : copyLabel(pageCopy, LABEL_KEY_PAYMENT_UNAVAILABLE)}
                </Button>
                {/* PP2669 · A4 — the condition, stated. ADDED sibling after the
                    button; nothing above it is moved or reworded. */}
                {(() => {
                  const a = subscribeAvailability(
                    p.unitAmount !== null && p.currency !== null,
                    membershipGate,
                    p.available,
                  );
                  if (renewalNoteState && !(renewalNoteState === "lapsed" && a.note)) return <RenewalNote state={renewalNoteState} slug={p.slug} />;
                  return a.note ? (
                    <p
                      className="text-xs leading-snug text-muted-foreground"
                      data-testid={`subscribe-unavailable-note-${p.slug}`}
                    >
                      {a.note}
                      {/* Release review B (should-fix 4) — the configured support address beside "contact Capavate". */}
                      {supportEmail && a.note.endsWith("Please contact Capavate.") ? <> You can {contactCapavate}.</> : null}
                    </p>
                  ) : null;
                })()}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* WAVE 24 · ITEM 3a (FINAL REVIEW B, E-1). This block had NO `isError`
          branch. When the price fetch failed, `formatMoneyMinor(null, null)`
          returned "—" and the card rendered anyway with a LIVE Subscribe
          button: a user could start a recurring charge against a price the
          page could not state. A price that failed to load is not a price.
          Gated on `isSuccess` and not on `!isLoading && !isError`, because a
          PAUSED query (offline) is neither — the exact caveat in
          LoadFailedRefusal's own header. */}
      {/* WAVE 183 · ITEM B FIX 2 — WHY THE PAGE COULD NOT STATE A PRICE.

          The comment above is right about the danger it was written for and the
          conditions it produced were too wide, so it suppressed a price the
          platform DOES hold. Two queries feed this card and they are not equals:

            · `tierQ`  → GET /api/collective/member-tier — open to any
                         authenticated user, answers 200, and resolves the real
                         figure from `platform_fees` in the database via
                         `resolveCanonicalMemberTier()`. This is the price.
            · `catalogQ` → GET /api/collective/membership/tiers — sits behind
                         `requireCollectiveMember`, so for a user who is not yet
                         a Collective member it answers **403**, by design and
                         permanently. It is the OPTIONAL admin-authored override.

          `tierQ.isError || catalogQ.isError` therefore blanked the price for
          exactly the population the page exists to sell to: prospective members.
          The card that "sells a product billed monthly and renewing
          automatically until you cancel" could not name its own price, and the
          reason had nothing to do with the price.

          THE FIX narrows the conditions to the query that actually carries the
          figure. `catalogQ` failing no longer suppresses anything; it only means
          no admin override was readable, which is stated as a sibling note
          below. BOTH refusal branches and BOTH testids are kept — the first is
          still what renders when the real price source fails, which is the case
          the wave-24 comment was defending against, and the second still covers
          a paused query. Nothing here fabricates: if `tierQ` cannot answer, the
          page still refuses to show a number. */}
      {useAdminCatalog ? null : tierQ.isError ? (
        <LoadFailedRefusal
          what="membership pricing"
          onRetry={() => {
            void tierQ.refetch();
            void catalogQ.refetch();
          }}
          isRetrying={tierQ.isFetching || catalogQ.isFetching}
          testId="membership-pricing-load-failed"
          detail={membershipPricingDetail(tierQ.error)}
        />
      ) : tierQ.isLoading ? (
        <Skeleton className="h-80 w-full" />
      ) : !tierQ.isSuccess ? (
        <LoadFailedRefusal
          what="membership pricing"
          onRetry={() => {
            void tierQ.refetch();
            void catalogQ.refetch();
          }}
          isRetrying={tierQ.isFetching || catalogQ.isFetching}
          testId="membership-pricing-unavailable"
        />
      ) : (
        <Card
          className={isCurrent ? "border-primary" : ""}
          data-testid="tier-card-standard"
        >
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Collective Membership</span>
              {isCurrent && <Badge>Current</Badge>}
            </CardTitle>
            <p className="text-2xl font-bold" data-testid="membership-tier-price">
              {formatMoneyMinor(tier?.amountMinor ?? null, tier?.currency ?? null)}
              {/* WAVE 152 · ITEM G · G-C8 — the cadence span is kept as a STATIC
                  sibling and empties its own text, rather than being swapped for
                  a conditional element, so the panel/copy shape the drop gate
                  counts is unchanged. */}
              <span className="text-sm font-normal text-muted-foreground">
                {tier && tier.amountMinor !== null ? cadenceSuffix(tier.billingPeriod, monthlyDisplayAllowed) : ""}
              </span>
            </p>
            <p className="text-sm text-muted-foreground">
              Full access to the Capavate Collective.
            </p>
            {/* WAVE 183 · ITEM B FIX 2 — a STATIC SIBLING that names the one
                thing the page could not read, instead of the whole card
                disappearing because of it. The price above is the canonical
                database figure and is correct either way; this only discloses
                that an admin-authored package list, if one exists, was not
                readable on this request. */}
            {catalogQ.isError && (
              <p
                className="text-xs text-muted-foreground"
                data-testid="membership-catalog-unavailable-note"
              >
                {MEMBERSHIP_CATALOG_UNREADABLE_COPY}
              </p>
            )}
            {/* W4 fold (Review A) — when the server answers "unconfigured" it also says why
                (no published package for the caller's category); that sentence is shown as its
                own sibling instead of leaving only "Not on record". */}
            {tier && tier.source === "unconfigured" && (
              <p className="text-xs text-muted-foreground" data-testid="membership-price-unconfigured-reason">
                {unconfiguredPriceSentence(tier, isCurrent || activeWithoutBilling ? "member" : "visitor")}
              </p>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-2 text-sm">
              {MEMBER_ENTITLEMENTS.map((e) => (
                <li key={e} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 text-green-600 shrink-0" />
                  <span>{e}</span>
                </li>
              ))}
            </ul>
            <Button
              className="w-full"
              onClick={() => checkoutMut.mutate(undefined)}
              /* PP2669 · A4 (PP-06) — this button was live whenever the visitor
                 was not already current, including with no price on record and
                 for accounts the checkout route refuses. It now also requires
                 `canonicalSubscribe.enabled` (price on record AND active
                 membership confirmed by the server). The existing conditions are
                 kept verbatim. */
              disabled={
                checkoutMut.isPending ||
                renewalBlocked ||
                !canonicalSubscribe.enabled
              }
              data-testid="subscribe-btn-standard"
            >
              {checkoutMut.isPending
                ? copyLabel(pageCopy, LABEL_KEY_REDIRECTING)
                : renewalAvailability === "open" && canonicalSubscribe.enabled
                  ? copyLabel(pageCopy, LABEL_KEY_RENEW)
                  : renewalBlocked
                    ? copyLabel(pageCopy, LABEL_KEY_SUBSCRIBED)
                    : copyLabel(pageCopy, canonicalSubscribe.label ?? LABEL_KEY_SUBSCRIBE)}
            </Button>
            {/* PP2669 · A4 — WHY the button is unavailable, in words. ADDED as a
                new sibling <p> after the button (R143.1: nothing above is moved
                or reworded). Not rendered for a current member — "Subscribed" is
                already the whole statement. */}
            {renewalNoteState && !(renewalNoteState === "lapsed" && canonicalSubscribe.note) && <RenewalNote state={renewalNoteState} slug="standard" />}
            {!isCurrent && !renewalClosed && canonicalSubscribe.note && (
              <p
                className="text-xs leading-snug text-muted-foreground"
                data-testid="subscribe-unavailable-note-standard"
              >
                {canonicalSubscribe.note}
                {supportEmail && canonicalSubscribe.note.endsWith("Please contact Capavate.") ? <> You can {contactCapavate}.</> : null}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* WAVE 17 ORP-039 — self-service billing. The three
          /api/collective/me/* billing reads had zero client callers; they are
          rendered here as a sibling CARD (additive to the guard fingerprint,
          never appended inside an existing node). */}
      <MemberBillingPanel
        applicationFee={applicantQ.data?.applicationFee ?? null}
        applicationFeeState={applicantQ.isError ? "failed" : applicantQ.isSuccess ? "loaded" : "loading"}
      />
    </div>
  );
}
