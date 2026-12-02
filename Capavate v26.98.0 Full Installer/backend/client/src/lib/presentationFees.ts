/**
 * Wave P (WP_INTERFACES 1.7, sections 4 and 5) — the founder side of the two presentation fees: a company
 * application as the founder routes serve it, the founder sentences with their seeded wording, and the rules that
 * pick the sentence and the payable fee for an application. Shared by the apply page, its payment return, the
 * Collective overview and the membership page.
 */
import { guidanceBody, interpolate, useGuidance } from "@/lib/guidance";
import { PRESENTATION_FEE_SEED } from "./presentationFeeCopy.generated";
import { COLLECTIVE_WAVE_D_SEED } from "./collectiveCopy.waveD.generated";

/* Wave P (A-WP-2, section 4) — a company application as the founder routes serve it: both presentation fees, the
   payment deadline, the fee regime and the publication state. */
export type PresentationFeePurpose = "application" | "administrative";
export type PresentationFeeView = {
  chargeId: string;
  amountMinor: number;
  currency: string;
  status: string;
  intentId: string | null;
  receivedAfter: string | null;
  state: "paid" | "waived" | "due" | "replacing" | "closed";
  /** Release 26.94.0 (third fold G2): a closed fee whose cancellation the provider has not confirmed. */
  cancelUnconfirmed?: boolean;
};
export type PresentationApplication = {
  id: string; companyId: string; pitchDeckFilename: string;
  status: "payment_pending" | "submitted" | "reviewing" | "invited" | "accepted" | "rejected" | "waitlisted" | "withdrawn" | "expired";
  submittedAt: string;
  reviewedAt?: string;
  paymentExpiresAt?: string | null;
  feeRegime?: "two_fees" | "pre_fees" | "pre_fees_hold";
  fees?: { application: PresentationFeeView | null; administrative: PresentationFeeView | null };
  publication?: "listed" | "pending" | "blocked" | "already_listed_by_other" | null;
  reopenedAfterClose?: boolean;
};

/* Wave P (section 5, A-WP-14) — the founder sentences of the presentation fees. Each is read from its guidance record;
   the seeded wording (migration 0319, generated into presentationFeeCopy.generated.ts) is the structural fallback while
   the record is a draft or unreadable. One source of wording: the item files. */
function seededSentences<K extends string>(keys: readonly K[]): Readonly<Record<K, string>> {
  const out = {} as Record<K, string>;
  for (const key of keys) {
    /* A key missing from the generated seed is a build defect caught by the unit test, not a runtime crash. */
    /* Version 2 of the two apply-page review sentences (migration 0322, generated into collectiveCopy.waveD.generated.ts)
       comes first; every other key, and any key the newer seed does not carry, reads the 0319 seed as before. The title
       and the body of a record are separate fields and each consumer reads the one it shows. */
    out[key] = COLLECTIVE_WAVE_D_SEED[key]?.body ?? PRESENTATION_FEE_SEED[key]?.body ?? "";
  }
  return out;
}

const PRESENTATION_FOUNDER_KEY_LIST = [
  "collective.presentation.fee.two_steps",
  "collective.presentation.fee.application_pending",
  "collective.presentation.fee.application_expires",
  "collective.presentation.fee.application_not_set",
  "collective.presentation.fee.payment_not_started",
  "collective.presentation.fee.payment_unconfirmed",
  "collective.presentation.fee.provider_unavailable",
  "collective.presentation.fee.intent_mismatch",
  "collective.presentation.fee.in_review",
  "collective.presentation.fee.administrative_due",
  "collective.presentation.fee.listing_pending",
  "collective.presentation.fee.listed",
  "collective.presentation.fee.rejected",
  "collective.presentation.fee.expired",
  "collective.presentation.fee.withdrawn",
  "collective.presentation.fee.late_payment_received",
  "collective.presentation.fee.late_payment_flagged",
  "collective.presentation.fee.publication_blocked",
  "collective.presentation.fee.already_listed_by_other",
  "collective.presentation.fee.on_hold",
  "collective.presentation.membership.company_fee_elsewhere",
  /* Post-build fold (B5, B6, B8, B10): the waiver, the company switch, the waitlist, the two paths, and the titles of
     the payment return page and the fee action toasts. */
  "collective.presentation.fee.waived",
  "collective.presentation.fee.payment_after_waiver",
  "collective.presentation.fee.return_incomplete",
  "collective.presentation.fee.return_not_checked",
  "collective.presentation.fee.company_switch_failed",
  "collective.presentation.fee.other_company",
  "collective.presentation.fee.waitlisted",
  "collective.presentation.fee.path_a_review",
  "collective.presentation.fee.path_b_review",
  "collective.presentation.fee.paths_overview",
  "collective.presentation.fee.title.received",
  "collective.presentation.fee.title.unconfirmed",
  "collective.presentation.fee.title.not_completed",
  "collective.presentation.fee.title.not_matched",
  "collective.presentation.fee.title.not_checked",
  "collective.presentation.fee.title.incomplete",
  "collective.presentation.fee.title.checking",
  "collective.presentation.fee.title.waived",
  "collective.presentation.fee.title.payment_recorded",
  "collective.presentation.fee.title.payment_not_started",
  "collective.presentation.fee.title.payment_checked",
  "collective.presentation.fee.title.withdrawn",
  "collective.presentation.fee.title.not_changed",
] as const;
export const PRESENTATION_FOUNDER_SENTENCES = seededSentences(PRESENTATION_FOUNDER_KEY_LIST);
export type PresentationFounderKey = keyof typeof PRESENTATION_FOUNDER_SENTENCES;
const PRESENTATION_FOUNDER_KEYS = Object.keys(PRESENTATION_FOUNDER_SENTENCES) as PresentationFounderKey[];

export function isPresentationFounderKey(key: unknown): key is PresentationFounderKey {
  return typeof key === "string" && key in PRESENTATION_FOUNDER_SENTENCES;
}

/** The founder presentation sentences as plain text (toasts and status lines), approved records first. */
export function usePresentationSentences(): (key: PresentationFounderKey, vars?: Readonly<Record<string, string>>) => string {
  const g = useGuidance(PRESENTATION_FOUNDER_KEYS);
  return (key, vars) => interpolate(guidanceBody(g, key, PRESENTATION_FOUNDER_SENTENCES[key]), vars);
}

/** Wave P (A-WP-4, A-WP-5, P-11, P-12) — the one sentence that describes where an application stands. */
export function presentationStateKey(app: PresentationApplication): PresentationFounderKey {
  switch (app.status) {
    case "payment_pending":
      return "collective.presentation.fee.application_pending";
    case "accepted":
      if (app.feeRegime === "pre_fees_hold") return "collective.presentation.fee.on_hold";
      if (app.publication === "listed") return "collective.presentation.fee.listed";
      if (app.publication === "blocked") return "collective.presentation.fee.publication_blocked";
      if (app.publication === "already_listed_by_other") return "collective.presentation.fee.already_listed_by_other";
      if (app.publication === "pending") return "collective.presentation.fee.listing_pending";
      return "collective.presentation.fee.administrative_due";
    case "rejected":
      return "collective.presentation.fee.rejected";
    case "expired":
      return app.fees?.application?.receivedAfter ? "collective.presentation.fee.late_payment_flagged" : "collective.presentation.fee.expired";
    case "withdrawn":
      return app.fees?.application?.receivedAfter ? "collective.presentation.fee.late_payment_flagged" : "collective.presentation.fee.withdrawn";
    case "waitlisted":
      return "collective.presentation.fee.waitlisted";
    default:
      return app.reopenedAfterClose ? "collective.presentation.fee.late_payment_received" : "collective.presentation.fee.in_review";
  }
}

/** The fee the founder can pay now, if any: the application fee while the application waits for it, the
 *  administrative fee once it is approved and not yet presented. A held historical fee is never payable here. */
export function payablePurpose(app: PresentationApplication): PresentationFeePurpose | null {
  if (app.feeRegime === "pre_fees_hold") return null;
  if (app.status === "payment_pending") {
    const fee = app.fees?.application ?? null;
    return !fee || fee.state === "due" ? "application" : null;
  }
  if (app.status === "accepted" && !app.publication && app.fees?.administrative?.state === "due") return "administrative";
  return null;
}


/* Wave P (section 5) — the administrators' operational sentences of the presentation fees (seeded approved with a
   reason); the seeded wording from the generated seed is the structural fallback while a record cannot be read. */
const PRESENTATION_ADMIN_KEY_LIST = [
  "collective.presentation.admin.hidden_rows",
  "collective.presentation.admin.approve_help",
  "collective.presentation.admin.pre_fees",
  "collective.presentation.admin.historical_hold",
  "collective.presentation.admin.publication_blocked",
  "collective.presentation.admin.listed_by_other",
  /* Post-build fold (B3, B4, B7, B8): the replacing state, the refund-review resolution, the pre-approval fee preview,
     the listing and deadline lines, and the sentences of the fee action toasts. */
  "collective.presentation.admin.replacing",
  "collective.presentation.admin.refund_review",
  "collective.presentation.admin.fee_preview.amount",
  "collective.presentation.admin.fee_preview.not_set",
  "collective.presentation.admin.fee_preview.unconfirmed",
  "collective.presentation.admin.fee_preview.unreadable",
  "collective.presentation.admin.fee_preview.loading",
  "collective.presentation.admin.toast.fee_raised",
  "collective.presentation.admin.toast.payment_page_pending",
  "collective.presentation.admin.toast.approval_recorded",
  "collective.presentation.admin.toast.application_waived",
  "collective.presentation.admin.toast.fee_waived",
  "collective.presentation.admin.toast.fee_replaced",
  "collective.presentation.admin.toast.payment_page_closed",
  "collective.presentation.admin.toast.application_updated",
  "collective.presentation.admin.listed",
  "collective.presentation.admin.listing_pending",
  "collective.presentation.admin.payment_expires",
  "collective.presentation.admin.waive_publication_pending",
] as const;
export const PRESENTATION_ADMIN_SENTENCES = seededSentences(PRESENTATION_ADMIN_KEY_LIST);
export type PresentationAdminKey = keyof typeof PRESENTATION_ADMIN_SENTENCES;
const PRESENTATION_ADMIN_KEYS = Object.keys(PRESENTATION_ADMIN_SENTENCES) as PresentationAdminKey[];

/** The administrators' presentation sentences as plain text, approved records first. */
export function usePresentationAdminSentences(): (key: PresentationAdminKey, vars?: Readonly<Record<string, string | number>>) => string {
  const g = useGuidance(PRESENTATION_ADMIN_KEYS);
  return (key, vars) => interpolate(guidanceBody(g, key, PRESENTATION_ADMIN_SENTENCES[key]), vars);
}
