/**
 * v23.5 C-003 — Admin Collective Applications page.
 * v23.6 C-013 — Row click opens Detail Dialog with approve/reject.
 * Collective registration W3 (16 Nov 2026) — the dialog shows the WHOLE application for
 * both kinds of row and says, from the server's facts, what approval does and what is owed:
 *   · an INVESTOR MEMBERSHIP application (`path: "investor_membership"`): applicant, member
 *     category (registry label), profile (check size, sectors, stages, regions, referral),
 *     thesis, identity documents as links with the vault's own file name (a bare name is
 *     "Name only — file was not stored"), the accreditation statement parsed with whether the
 *     referenced declaration is still current, and the approval record (no application fee;
 *     membership paid after approval at the published price);
 *   · a COMPANY application to present (`path: "company_presentation"`): company, founder,
 *     traction, pitch deck, asks, references, cover letter, the company presentation fee.
 *   The "Tier" row is gone (tiers were removed from the application on 15 Nov 2026).
 *
 * Reads from GET /api/admin/collective/applications (bridged to BOTH stores via C-009).
 * Approve:  POST /api/admin/collective/applications/:id/approve
 * Reject:   POST /api/admin/collective/applications/:id/reject
 *
 * Matches the pattern of ConsortiumApplicationsPage.tsx.
 */
import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  CheckCircle2, XCircle, ChevronRight, RefreshCw, FileText, AlertTriangle, ExternalLink, Info,
} from "lucide-react";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, ApiError } from "@/lib/queryClient";
import { fmtLocaleDate } from "@/lib/format"; /* WAVE 87 · ITEM 1 */
import { formatMinorForDisplay } from "@shared/pricingDisplay"; /* PP2669 · B1-b — fee amounts */
import { formatMinor } from "@/lib/currency"; /* Post-build fold B7 — the fee preview names its currency code */
import { COUNTRIES } from "@/lib/profile/data/countries"; /* IR-B6: the entity jurisdiction's country name */
import { formatMembershipPrice } from "@/lib/collectiveMembershipPrice"; /* Collective registration W2/W3 — one way to say a membership price */
import { ACCREDITATION_JURISDICTIONS_V0_3 } from "@shared/accreditationClause";
import { usePresentationAdminSentences, type PresentationFeeView } from "@/lib/presentationFees"; /* Wave P */
/* Wave C (R-C-6) — the partner seat facts and the approve refusals that follow from them. */
import { guidanceBody, guidanceTitle, interpolate, useGuidance } from "@/lib/guidance";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";
import { MONEY_WAVE_D_SEED } from "@/lib/moneyCopy.waveD.generated"; /* Release 26.94.0 — the closed-fee check */

const SEAT_PARTNER_KEY = "collective.admin.partner_seat";
const SEAT_COMPANIES_KEY = "collective.admin.partner_active_companies";
const SEAT_RELEASED_KEY = "collective.admin.seat_released";
const SEAT_NO_COMPANIES_KEY = "collective.seat.partner_no_active_companies_approval";
const FEE_CANCEL_UNCONFIRMED_KEY = "money.collective.fee_cancel_unconfirmed";
/* Fourth fold (H2) — what Check payment again found, stated after the check (unknown keeps the line above). */
const FEE_CANCEL_CHECK_KEYS = ["money.collective.fee_cancel_check_paid", "money.collective.fee_cancel_check_cancelled"] as const;
type FeeCancelCheckKey = (typeof FEE_CANCEL_CHECK_KEYS)[number];
/* Post-build fold (P2) — Replace found the earlier payment confirmed; no replacement was made. */
const FEE_REPLACE_RESOLVED_PAID_KEY = "money.collective.fee_replace_resolved_paid";
const SEAT_ADMIN_KEYS = [SEAT_PARTNER_KEY, SEAT_COMPANIES_KEY, SEAT_RELEASED_KEY, SEAT_NO_COMPANIES_KEY] as const;
/** The approve refusals that name a partner seat, mapped to the sentence that explains them. */
const SEAT_REFUSAL_KEYS: Readonly<Record<string, string>> = {
  SEAT_RELEASED: SEAT_RELEASED_KEY,
  PARTNER_NO_ACTIVE_COMPANIES: SEAT_NO_COMPANIES_KEY,
  GROUND_UNAVAILABLE: "collective.ground.unavailable",
};

/* ---- types ---- */
type AppStatus = "submitted" | "reviewing" | "accepted" | "rejected" | "waitlisted" | "invited" | "payment_pending" | "withdrawn" | "expired";

/** Collective registration W3 — one stored document, described by the server from the vault. */
interface AdminDocumentFact {
  slot: "passport" | "proof_of_address" | "additional" | "entity";
  label: string;
  url: string | null;
  name: string;
  stored: boolean;
  ownerMatches: boolean | null;
  mime: string | null;
  sizeBytes: number | null;
  note: string | null;
}
/** Collective registration W3 — the accreditation statement, parsed and checked by the server. */
type AdminAccreditationFact =
  /* W3 fold — `declaration` fields come from the declaration ROW; `declaration_unverified` carries
     only what the applicant's statement claimed (row missing, foreign or unreadable). */
  | { kind: "declaration"; clauseVersion: string; signedAt: string; jurisdiction: string | null; declarationId: string; current: boolean | null; validUntil: string | null; note: string | null; statementMismatch?: boolean; newerDeclarationId?: string | null }
  | { kind: "declaration_unverified"; declarationId: string; claimed: { clauseVersion: string; signedAt: string; jurisdiction: string | null }; note: string }
  | { kind: "profile"; claimedStatus: string; currentStatus: string | null; currentSource: "profile" | "declaration" | "none" | null; note: string | null }
  | { kind: "statement"; text: string }
  | { kind: "none" };

interface CollectiveApp {
  id: string;
  /** Wave C (R-C-6) — set when the application was submitted on a partner seat: the partner's display name
   *  and the number of active companies it manages now. `state` is read when the server sends it. */
  partnerSeat?: { partnerLabel: string | null; activeCompanyCount: number | null; state?: "held" | "released" } | null;
  /** Collective registration W3 — which application this is. Rows from older fixtures carry none and are read as company rows. */
  path?: "investor_membership" | "company_presentation";
  /** W3 fold — legacy-store rows written by the syndicate-apply route carry their kind; "membership" otherwise. */
  applicationKind?: string;
  companyId?: string;
  companyName?: string;  // C-011 fix v23.6: resolved company name
  companyDisplayName?: string; // W3.4 — human label, never a founder/company opaque id
  technicalCompanyId?: string | null; // W3.4 — debug-only, never rendered in a display slot
  founderId?: string;
  founderName?: string;  // C-011 fix v23.6: resolved founder name
  founderEmail?: string | null; // W3.2 — separate email slot (never used as the name)
  userId?: string;
  status: AppStatus;
  submittedAt: string;
  reviewedAt?: string;
  tractionMrr?: number;
  tractionUsers?: number;
  tractionGrowthPct?: number;
  asks?: string;
  coverLetter?: string;
  references?: string;
  pitchDeckFilename?: string;
  // W3.3 — sanitized pitch-deck metadata + download link (never a raw s3Key).
  pitchDeck?: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedAt: string;
    downloadUrl: string;
  } | null;
  // investor-side fields
  thesis?: string;
  minCheckUsd?: number;
  maxCheckUsd?: number;
  sectors?: string[];
  stages?: string[];
  geoFocus?: string[];
  referralCode?: string;
  jurisdiction?: string;
  /** Collective registration W3 — the person who applied (investor rows only). */
  applicantDisplayName?: string;
  applicantEmail?: string | null;
  /** PP2669 · B1-a — member category chosen at apply time (registry slug) and its registry label. */
  memberCategory?: string | null;
  memberCategoryLabel?: string | null;
  /** W3 fold — the category approval will use (stored slug, or the registry default for pre-category rows). */
  approvalCategory?: string | null;
  approvalCategoryLabel?: string | null;
  approvalCategoryIsDefault?: boolean;
  documents?: AdminDocumentFact[];
  /** IR-B6 (A-WC-16): the entity applied for; its document is the `entity` slot in `documents`. */
  entity?: { name: string; jurisdiction: string | null; signatoryName: string | null } | null;
  accreditation?: AdminAccreditationFact;
  /** PP2669 · B1-b — effective application-fee charge (null = none raised yet). */
  applicationFee?: {
    chargeId: string;
    amountMinor: number;
    currency: string;
    status: "pending" | "succeeded" | "failed" | "waived";
    intentId?: string | null;
    failureReason: string | null;
    waivedReason: string | null;
    attempt: number;
    settledAt: string | null;
  } | null;
  /** Collective registration W1 (1.7) — the approval policy from the durable admission record. */
  approval?: {
    feePolicy: "membership_only" | "application_fee";
    membershipPrice?: { amountMinor: number; currency: string; interval: string } | null;
    approvedAt?: string;
    /** Release review B (must-fix 2) — why the record needs re-approval; null when consistent; "unreadable" when the rows could not be read. */
    inconsistency?: string | null;
  } | null;
  /** Wave P (section 4) — company rows: both presentation fees, the regime, the deadline, the source promotion and
   *  the publication state. */
  fees?: { application: PresentationFeeView | null; administrative: PresentationFeeView | null };
  feeRegime?: "two_fees" | "pre_fees" | "pre_fees_hold";
  paymentExpiresAt?: string | null;
  sourcePromotion?: { partnerName: string; approvedAt: string } | null;
  publication?: "listed" | "pending" | "blocked" | "already_listed_by_other" | null;
  /** Collective registration W1 (1.7) — the membership payment fact from the billing row. */
  membershipPayment?: {
    status: "paid" | "due" | "none_on_record" | "activation_pending" | "suspended" | "unreadable";
    billingStatus: string | null;
    membershipStatus?: string | null;
    currentPeriodEnd: number | null;
  } | null;
}

const isInvestorRow = (app: CollectiveApp) => app.path === "investor_membership";
/* W3 fold (Review C) — a legacy-store row written by the syndicate-apply route is named by its kind. */
const isMembershipKind = (app: CollectiveApp) => !app.applicationKind || app.applicationKind === "membership";
const kindWord = (app: CollectiveApp) => (app.applicationKind ?? "").replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const kindBadgeShort = (app: CollectiveApp) => (isMembershipKind(app) ? "Membership" : `${kindWord(app)} request`);
const kindBadgeLong = (app: CollectiveApp) => (isMembershipKind(app) ? "Investor membership application" : `Member's ${kindWord(app).toLowerCase()} request (not a membership application)`);

/** PP2669 · B1-b — fee cell text: amount + state, or "Not raised". */
const FEE_STATUS_LABEL: Record<string, string> = {
  pending: "Awaiting payment",
  succeeded: "Paid",
  failed: "Payment failed",
  waived: "Waived",
};
/** Collective registration W3 (3.2) — what the fee / membership cell says, from the server's facts. */
function feeCell(app: CollectiveApp): string {
  const fee = app.applicationFee;
  if (fee) {
    /* A pending charge with no payment intent has no payable link yet (pre-flight 3.2). */
    if (fee.status === "pending" && !fee.intentId) {
      return `${formatMinorForDisplay(fee.amountMinor, fee.currency)} · Payment setup unconfirmed — ${fee.failureReason || "no payment link yet"}`;
    }
    return `${formatMinorForDisplay(fee.amountMinor, fee.currency)} · ${FEE_STATUS_LABEL[fee.status] ?? fee.status}`;
  }
  if (app.approval?.feePolicy === "membership_only") {
    /* Release review B (must-fix 2) — an inconsistent approval record is named before any payment word. */
    if (app.approval.inconsistency === "unreadable") return "Approval record could not be checked";
    if (app.approval.inconsistency) return "Approval record needs re-approval";
    switch (app.membershipPayment?.status) {
      case "paid": return "Membership paid";
      case "none_on_record": return "Active (no membership payment on record)";
      /* W3 fold (Review B 4b) — both rows are read: a paid billing row with the membership still
         pending is a held activation, and a suspended membership is said to be suspended. */
      case "activation_pending": return "Membership paid — activation pending";
      case "suspended": return "Membership suspended";
      case "unreadable": return "Membership payment state could not be read";
      default: return "No application fee — membership payment due";
    }
  }
  if (isInvestorRow(app)) {
    if (app.membershipPayment?.status === "paid") return "Membership paid";
    if (app.membershipPayment?.status === "none_on_record") return "Active (no membership payment on record)";
    if (app.membershipPayment?.status === "activation_pending") return "Membership paid — activation pending";
    if (app.membershipPayment?.status === "suspended") return "Membership suspended";
    if (app.membershipPayment?.status === "unreadable") return "Membership payment state could not be read";
    return app.status === "accepted" ? "Accepted before admission records — re-approve to record the membership terms" : "None — membership is paid after approval";
  }
  return "Not raised";
}

/* Wave P (R-P-21, A-WP-2) — a company row's two fee chips. */
type PresentationPurpose = "application" | "administrative";
const PRESENTATION_FEE_STATE_LABEL: Record<PresentationFeeView["state"], string> = {
  paid: "Paid",
  waived: "Waived",
  due: "Awaiting payment",
  replacing: "Being replaced",
  closed: "Closed",
};
const PRESENTATION_PURPOSE_LABEL: Record<PresentationPurpose, string> = {
  application: "Application fee",
  administrative: "Administrative fee",
};
const hasPresentationFees = (app: CollectiveApp) => !isInvestorRow(app) && app.fees !== undefined;
function presentationChipText(app: CollectiveApp, purpose: PresentationPurpose): string {
  const fee = app.fees?.[purpose] ?? null;
  if (fee) return `${PRESENTATION_PURPOSE_LABEL[purpose]}: ${formatMinorForDisplay(fee.amountMinor, fee.currency)} · ${PRESENTATION_FEE_STATE_LABEL[fee.state]}`;
  if (purpose === "application" && app.feeRegime && app.feeRegime !== "two_fees") return `${PRESENTATION_PURPOSE_LABEL[purpose]}: not owed`;
  return `${PRESENTATION_PURPOSE_LABEL[purpose]}: not raised`;
}
function PresentationFeeChips({ app }: { app: CollectiveApp }) {
  return (
    <div className="flex flex-wrap gap-1">
      {(["application", "administrative"] as const).map((p) => (
        <Badge key={p} variant="outline" className="text-[10px] font-normal" data-testid={`chip-fee-${p}-${app.id}`} data-fee-state={app.fees?.[p]?.state ?? "none"}>
          {presentationChipText(app, p)}
        </Badge>
      ))}
    </div>
  );
}
/** The fee the matrix lets an administrator waive on this row (A-WP-5), if any. Post-build fold B3 (R-P-47): an
 *  administrative fee whose replacement was claimed but whose cancellation the provider did not confirm (state
 *  `replacing`, reported by the server) can be waived as well as replaced again. */
function waivablePurpose(app: CollectiveApp): PresentationPurpose | null {
  if (app.feeRegime === "pre_fees_hold") return null;
  if (app.status === "payment_pending" && app.fees?.application?.state === "due") return "application";
  const admin = app.fees?.administrative?.state;
  if (app.status === "accepted" && (admin === "due" || admin === "replacing")) return "administrative";
  return null;
}
/** Replace is offered on an accepted, non-held row whose administrative fee is due, or is being replaced and needs
 *  the replacement run again (R-P-47). */
function replaceableState(app: CollectiveApp): "due" | "replacing" | null {
  if (app.status !== "accepted" || app.feeRegime === "pre_fees_hold") return null;
  const admin = app.fees?.administrative?.state;
  return admin === "due" || admin === "replacing" ? admin : null;
}

/* Wave P (P-11) — the four ways to resolve a historical single-fee hold. Post-build fold B4 (R-P-39 clause): once
   cash was taken on the held fee (it is settled, or a receipt arrived during the hold) only keep and waive with
   refund review remain; the server takes the same reading. */
type HistoricalOption = "keep" | "replace" | "waive" | "two_fees";
const HISTORICAL_OPTION_LABEL: Record<HistoricalOption, string> = {
  keep: "Keep the fee as raised",
  replace: "Replace it at the current price",
  waive: "Waive it",
  two_fees: "Move the company to the two-fee rule",
};
function historicalCashTaken(app: CollectiveApp): boolean {
  const held = app.fees?.administrative ?? null;
  return !!held && (held.state === "paid" || held.state === "waived" || !!held.receivedAfter);
}
function historicalOptions(app: CollectiveApp): HistoricalOption[] {
  return historicalCashTaken(app) ? ["keep", "waive"] : ["keep", "replace", "waive", "two_fees"];
}
function historicalOptionLabel(app: CollectiveApp, option: HistoricalOption): string {
  return option === "waive" && historicalCashTaken(app) ? "Waive it with refund review" : HISTORICAL_OPTION_LABEL[option];
}

/** W3.3 — human-readable file size, e.g. "2.4 MB". */
function fmtBytes(n?: number | null): string {
  if (!n || n <= 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/* Wave P (R-P-21) — "all" is the review queue; rows awaiting the application fee, withdrawn or expired are shown by
   their own filter. */
const STATUSES: Array<AppStatus | "all"> = ["all", "submitted", "reviewing", "accepted", "rejected", "waitlisted", "payment_pending", "expired", "withdrawn"];
const STATUS_FILTER_LABEL: Partial<Record<AppStatus | "all", string>> = { payment_pending: "awaiting fee" };

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  submitted:  { label: "Submitted",  cls: "bg-blue-100 text-blue-800 border-blue-200" },
  reviewing:  { label: "Reviewing",  cls: "bg-amber-100 text-amber-800 border-amber-200" },
  accepted:   { label: "Accepted",   cls: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  invited:    { label: "Invited",    cls: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  rejected:   { label: "Rejected",   cls: "bg-rose-100 text-rose-800 border-rose-200" },
  waitlisted: { label: "Waitlisted", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  payment_pending: { label: "Awaiting application fee", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  expired:    { label: "Expired",    cls: "bg-slate-100 text-slate-700 border-slate-200" },
  withdrawn:  { label: "Withdrawn",  cls: "bg-slate-100 text-slate-700 border-slate-200" },
};

/* WAVE 87 · ITEM 1 — THIS LOCAL HELPER SHADOWED THE SAFE ONE.
   Twelve files define their own `fmtDate`/`formatIsoDate` whose body is the
   exact defect reviewer 1 reported: `new Date("2026-06-15")` parses as UTC
   midnight, so any local-time reader prints ONE DAY EARLY west of UTC (the
   owner is in New York). Only the BODY changes — every call site is untouched,
   so a timestamp renders byte-identically and nothing is restyled, while a
   date-only value now renders the day that was entered. */
function fmtDate(iso: string) {
  try { return fmtLocaleDate(iso, undefined, undefined, iso); } catch { return iso; }
}
function fmtMrr(v?: number) {
  if (!v) return "—";
  return v.toLocaleString("en-US", { maximumFractionDigits: 20 });
}
function fmtUsd(v?: number) {
  if (typeof v !== "number" || Number.isNaN(v)) return "—";
  return `USD ${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

/* Collective registration W3 — plain titles for the approve refusals the server can answer.
   The description is always the server's own sentence (already screened by apiRequest). */
const APPROVE_ERROR_TITLES: Record<string, string> = {
  MEMBERSHIP_PRICE_NOT_CONFIGURED: "No published membership package for this category",
  UNKNOWN_MEMBER_CATEGORY: "Member category is not open",
  MEMBERSHIP_PRICE_UNAVAILABLE: "Membership packages could not be read",
  MEMBER_CATEGORY_READ_UNAVAILABLE: "Member category could not be read",
  MEMBERSHIP_STATE_UNAVAILABLE: "Membership state could not be read",
  CAP_TABLE_READ_UNAVAILABLE: "Cap-table position could not be verified",
  NOT_ON_CAP_TABLE: "No confirmed cap-table position",
  APPLICATION_FEE_NOT_CONFIGURED: "Company presentation fee not configured",
  /* W3 fold (Review A should-fix) — neutral about partial success: the server's sentence says what did and did not happen. */
  APPLICATION_STATUS_PERSIST_FAILED: "Approval update incomplete",
  MEMBERSHIP_PERSIST_FAILED: "Membership update incomplete",
  APPLICATION_NOT_FOUND: "Application not found",
  /* W3 fold (Reviews B 4-5) */
  MEMBERSHIP_SUSPENDED: "Membership is suspended — reactivate it from Collective Members",
  BILLING_STATE_UNAVAILABLE: "Billing state could not be read",
  PAYMENT_GATEWAY_NOT_CONFIGURED: "Payment provider not configured",
  APPLICATION_FEE_INTENT_FAILED: "Payment link could not be created",
  APPLICATION_FEE_CHARGE_READ_FAILED: "Application-fee charge could not be read",
  CHAPTER_JOIN_FAILED: "Chapter placement did not complete",
  ACCESS_PROFILE_NETWORK_REFUSAL: "Company is on the network offer — presentation not available",
  VISIBILITY_UNAVAILABLE: "Company visibility could not be read",
  /* Wave P (A-WP-2, P-5, P-11) */
  APPLICATION_FEE_UNPAID: "Application fee not paid",
  APPLICATION_NOT_REVIEWABLE: "Application not under review",
  APPLICATION_ALREADY_DECIDED: "Application already declined",
  PRESENTATION_FEE_ON_HOLD: "Historical fee on hold",
  APPLICATION_FEE_NEEDS_CONFIRMATION: "Administrative fee awaits confirmation",
  /* Wave P (A-WP-5, P-9, P-11) — the fee actions on a company row share these titles. */
  NO_APPLICATION_FEE_CHARGE: "No fee to act on",
  WAIVER_NOT_AVAILABLE: "This fee cannot be waived here",
  WAIVER_REASON_REQUIRED: "A reason is required",
  REPLACE_NOT_AVAILABLE: "This fee cannot be replaced",
  RESOLUTION_NOT_OFFERED: "That option is not available for this fee",
  RESOLUTION_NOT_AVAILABLE: "This fee cannot be kept here",
  RESOLUTION_REASON_REQUIRED: "A reason is required",
  APPLICATION_FEE_ALREADY_SETTLED: "This fee is already settled",
  APPLICATION_CHANGED: "The application changed; refresh and try again",
  FEE_REPLACE_UNCONFIRMED: "Replacement not confirmed",
};

export default function CollectiveApplications() {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState<AppStatus | "all">("all");
  const [selected, setSelected] = useState<CollectiveApp | null>(null);
  const [rejectNotes, setRejectNotes] = useState("");
  const [waiveReason, setWaiveReason] = useState("");
  const [showApprovalHelp, setShowApprovalHelp] = useState(false);
  const [rejectArmed, setRejectArmed] = useState(false);
  /* Wave P (P-9, P-11) — the replace and resolve-historical panels of a company row. */
  const [replaceReason, setReplaceReason] = useState("");
  const [resolveOption, setResolveOption] = useState<HistoricalOption | null>(null);
  const [resolveReason, setResolveReason] = useState("");
  const say = usePresentationAdminSentences();
  const seatCopy = useGuidance([...SEAT_ADMIN_KEYS, "collective.ground.unavailable", "collective.admin.dialog_price"], { audience: "admin" });
  /* Wave C IR-C-2 (lead): the rejection reason is emailed word for word, so its label and help come from guidance. */
  const reasonCopy = useGuidance(["collective.admin.reason_sent_verbatim"], { audience: "admin" });
  const REASON_KEY = "collective.admin.reason_sent_verbatim";
  const cancelCopy = useGuidance([FEE_CANCEL_UNCONFIRMED_KEY, ...FEE_CANCEL_CHECK_KEYS, FEE_REPLACE_RESOLVED_PAID_KEY], { audience: "admin" });
  const [cancelCheckFound, setCancelCheckFound] = useState<{ id: string; purpose: "application" | "administrative"; key: FeeCancelCheckKey } | null>(null);
  const seatSentence = (key: string, vars?: Record<string, string | number>) =>
    interpolate(guidanceBody(seatCopy, key, COLLECTIVE_WAVE_C_SEED[key]?.body ?? ""), vars);

  const qKey = ["/api/admin/collective/applications", statusFilter];
  const { data, isLoading, isError, refetch } = useQuery<{ items: CollectiveApp[]; count: number; hiddenCount?: number }>({
    queryKey: qKey,
    queryFn: async () => {
      const url = statusFilter === "all"
        ? "/api/admin/collective/applications"
        : `/api/admin/collective/applications?status=${statusFilter}`;
      return (await apiRequest("GET", url)).json();
    },
  });

  /* Collective registration W3 — the published membership price for the selected investor's
     category, read from the same endpoint the applicant sees, so the admin knows what approval
     will ask the member to pay BEFORE approving. Nothing is charged by this page. */
  /* W3 fold (Review B 4a) — priced from the category approval WILL use (server-resolved; the
     registry default for rows written before the category column), never left unpriced at "—". */
  const selectedCategory = selected && isInvestorRow(selected) ? selected.approvalCategory ?? selected.memberCategory ?? null : null;
  const priceQ = useQuery<{ amountMinor: number | null; currency: string | null; billingPeriod: string | null; source?: string; message?: string | null }>({
    queryKey: ["/api/collective/member-tier", { category: selectedCategory }],
    queryFn: async () => (await apiRequest("GET", `/api/collective/member-tier?category=${encodeURIComponent(selectedCategory ?? "")}`)).json(),
    enabled: !!selectedCategory,
    retry: false,
  });
  /* Post-build fold B7 (R-P-48) — the administrative fee that approving a company row raises, from the strict admin
     reader: the amount only when it is usable, otherwise not set, unconfirmed or unreadable. */
  const previewFor = selected && hasPresentationFees(selected) && selected.status !== "accepted" ? selected.id : null;
  const adminFeeQ = useQuery<{ validationStatus?: string; usableAmountMinor?: number | null; usableCurrency?: string | null }>({
    queryKey: ["/api/admin/collective/application-fee", { purpose: "administrative" }],
    queryFn: async () => (await apiRequest("GET", "/api/admin/collective/application-fee?purpose=administrative")).json(),
    enabled: previewFor !== null,
    retry: false,
  });
  function administrativeFeePreview(): { state: "amount" | "not_set" | "unconfirmed" | "unreadable" | "loading"; text: string } {
    if (adminFeeQ.isPending) return { state: "loading", text: say("collective.presentation.admin.fee_preview.loading") };
    const d = adminFeeQ.data;
    if (adminFeeQ.isError || !d) return { state: "unreadable", text: say("collective.presentation.admin.fee_preview.unreadable") };
    if (d.validationStatus === "usable" && typeof d.usableAmountMinor === "number" && d.usableCurrency) {
      return { state: "amount", text: say("collective.presentation.admin.fee_preview.amount", { amount: formatMinor(d.usableAmountMinor, d.usableCurrency, { locale: "en-US", currencyDisplay: "code" }) }) };
    }
    if (d.validationStatus === "not_set") return { state: "not_set", text: say("collective.presentation.admin.fee_preview.not_set") };
    if (d.validationStatus === "needs_confirmation") return { state: "unconfirmed", text: say("collective.presentation.admin.fee_preview.unconfirmed") };
    return { state: "unreadable", text: say("collective.presentation.admin.fee_preview.unreadable") };
  }

  /** Wave P — what an action did to the company's listing, in the administrators' words; null when nothing to say. */
  function publicationSentence(publication: CollectiveApp["publication"] | undefined): string | null {
    if (publication === "listed") return say("collective.presentation.admin.listed");
    if (publication === "blocked") return say("collective.presentation.admin.publication_blocked");
    if (publication === "already_listed_by_other") return say("collective.presentation.admin.listed_by_other");
    if (publication === "pending") return say("collective.presentation.admin.listing_pending");
    return null;
  }
  const invalidatePresentationViews = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/admin/collective/applications"] });
    queryClient.invalidateQueries({ queryKey: ["/api/founder/collective/applications"] });
    queryClient.invalidateQueries({ queryKey: ["/api/collective/presentation-fees"] });
  };
  const actionError = (fallbackTitle: string) => (e: Error) => {
    const code = e instanceof ApiError ? e.code : null;
    toast({ variant: "destructive", title: (code && APPROVE_ERROR_TITLES[code]) || fallbackTitle, description: (e?.message || "").trim() || "Please try again. If the issue persists, contact support." });
  };

  const approveMutation = useMutation({
    mutationFn: async (id: string) =>
      (await apiRequest("POST", `/api/admin/collective/applications/${id}/approve`, {})).json(),
    onSuccess: (d: {
      membershipStatus?: string;
      idempotent?: boolean;
      grandfathered?: boolean;
      nextAction?: string | null;
      applicationFee?: { amountMinor: number; currency: string } | null;
      approval?: { feePolicy?: string; priceSentence?: string } | null;
      requestKind?: string;
      membershipUnchanged?: boolean;
      /* Wave P — a company row's result. */
      fees?: CollectiveApp["fees"];
      publication?: CollectiveApp["publication"];
      mintRefusal?: { message?: string } | null;
    }, id: string) => {
      const approvedRow = data?.items.find((a) => a.id === id);
      /* Wave P (A-WP-2) — a company's application to present: the administrative fee and the listing, never a membership. */
      if (approvedRow && hasPresentationFees(approvedRow)) {
        const admin = d?.fees?.administrative ?? null;
        const listed = publicationSentence(d?.publication);
        const pagePending = d?.mintRefusal
          ? ` ${say("collective.presentation.admin.toast.payment_page_pending")}${d.mintRefusal.message ? ` ${d.mintRefusal.message}` : ""}`
          : "";
        const description = listed
          ?? (admin && admin.state === "due"
            ? `${say("collective.presentation.admin.toast.fee_raised", { amount: formatMinorForDisplay(admin.amountMinor, admin.currency) })}${pagePending}`
            : say("collective.presentation.admin.toast.approval_recorded"));
        toast({ title: d?.idempotent ? "Already approved, record confirmed" : "Application approved", description });
        invalidatePresentationViews();
        setSelected(null);
        return;
      }
      /* Release review B (must-fix 3) — a member's request was accepted on its own row. */
      if (d?.membershipUnchanged && d.requestKind) {
        toast({ title: d.idempotent ? "Request already accepted" : "Request accepted", description: `The member's ${d.requestKind.replace(/[_-]+/g, " ")} request was accepted. Their Collective membership is unchanged and nothing is charged.` });
      } else
      /* Collective registration W3 (3.2) — the no-fee approval says what the member does next;
         the application-fee path keeps its wording (PP2669 · B1-b).
         W3 fold (Reviews A, B) — the next step comes from the server's classifier (`nextAction`),
         so a member whose payment is already on record is never told to pay again. */
      if (d?.approval?.feePolicy === "membership_only") {
        const next = d.nextAction ?? null;
        const description =
          d.membershipStatus === "active" || next === "active"
            ? "The member's Collective membership remains active. No application fee is charged."
            : next === "payment_received_activation_pending"
              ? "The member's payment is already on record; the membership is waiting to be activated. The member can retry the activation from their membership page, or an administrator can activate it from Collective Members. Nothing more is owed."
              : next === "fee_settled_activation_pending"
                ? "The earlier application fee is settled; the membership is waiting to be activated. Nothing more is owed."
                : next === "application_fee_outstanding"
                  ? "The earlier application-fee charge on this application is still outstanding; the member pays it from their membership page."
                  : next === "unknown_requires_admin_review"
                    ? "The approval was recorded, but the membership record is still inconsistent and needs an administrator's review. Nothing is charged."
                    : `The member pays the membership${d.approval.priceSentence ? ` (${d.approval.priceSentence})` : ""} from their membership page. No application fee is charged.`;
        toast({ title: d.idempotent ? "Already approved — record confirmed" : "Application approved", description });
      } else if (d?.idempotent) {
        /* Replay of an approval already on record (grandfathered active member, or a settled fee). */
        const row = data?.items.find((a) => a.id === id);
        toast({
          title: d.grandfathered ? "Already approved — access confirmed" : "Already approved — record confirmed",
          description: d.membershipStatus === "active"
            ? (row && !isInvestorRow(row) && d.applicationFee
                ? `The member's Collective membership remains active. The company presentation application fee of ${formatMinorForDisplay(d.applicationFee.amountMinor, d.applicationFee.currency)} is recorded on this application.`
                : "The member's Collective membership remains active. Nothing was charged.")
            : "The existing approval was confirmed; nothing was charged.",
        });
      } else {
        toast(
          d?.membershipStatus === "pending_payment"
            ? {
                title: "Application approved",
                description: d.applicationFee
                  ? `Application fee of ${formatMinorForDisplay(d.applicationFee.amountMinor, d.applicationFee.currency)} raised; membership activates once it is paid.`
                  : "Membership activates once the application fee is paid.",
              }
            : { title: "Application approved", description: "Membership activated." },
        );
      }
      // v25.40 FIX-1: broaden invalidation so founder-facing collective views
      // reflect the approval immediately (sync P1 #1).
      queryClient.invalidateQueries({ queryKey: ["/api/admin/collective/applications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/founder/collective/applications/mine"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/applications/mine"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/applicant/me"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/membership/me"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/dashboard"] });
      setSelected(null);
    },
    onError: (e: Error) => {
      const code = e instanceof ApiError ? e.code : null;
      /* Wave C (R-C-6) — a refusal about the partner seat is explained by its guidance sentence. */
      const seatKey = code ? SEAT_REFUSAL_KEYS[code] : undefined;
      toast({
        variant: "destructive",
        title: (code && APPROVE_ERROR_TITLES[code]) || (seatKey ? COLLECTIVE_WAVE_C_SEED[seatKey]?.title ?? "Approve failed" : "Approve failed"),
        /* PP2669 · B1-b — explicit refusals (fee not configured, gateway down) are named.
           Collective registration W3 — every refusal shows the server's own sentence. */
        description: seatKey ? seatSentence(seatKey) : (e?.message || "").trim() || "Please try again. If the issue persists, contact support.",
      });
    },
  });

  /* PP2669 · B1-b — admin waiver (reason required; audited server-side). */
  /* Wave P (A-WP-5) — a company row names the fee it waives; the toast names that fee and what followed. */
  const waiveMutation = useMutation({
    mutationFn: async ({ id, reason, purpose }: { id: string; reason: string; purpose?: PresentationPurpose }) =>
      (await apiRequest("POST", `/api/admin/collective/applications/${id}/fee/waive`, purpose ? { purpose, reason } : { reason })).json(),
    onSuccess: (d: { publication?: CollectiveApp["publication"] } | undefined, vars) => {
      if (vars.purpose) {
        toast(vars.purpose === "application"
          ? { title: "Application fee waived", description: say("collective.presentation.admin.toast.application_waived") }
          : { title: "Administrative fee waived", description: publicationSentence(d?.publication) ?? say("collective.presentation.admin.toast.fee_waived") });
        invalidatePresentationViews();
        setSelected(null);
        setWaiveReason("");
        return;
      }
      toast({ title: "Application fee waived", description: "Membership activated." });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/collective/applications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/membership/me"] });
      setSelected(null);
      setWaiveReason("");
    },
    onError: actionError("Waive failed"),
  });

  /* Wave P (P-9) — replace an unpaid administrative fee at the current price; reason required. */
  const replaceMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) =>
      (await apiRequest("POST", `/api/admin/collective/applications/${id}/fee/replace`, { reason })).json(),
    onSuccess: (d: { fees?: CollectiveApp["fees"]; resolvedAsPaid?: boolean } | undefined) => {
      const admin = d?.fees?.administrative ?? null;
      /* Post-build fold (P2): the provider confirmed the earlier payment, so nothing was replaced; say that instead. */
      if (d?.resolvedAsPaid === true) {
        toast({
          title: guidanceTitle(cancelCopy, FEE_REPLACE_RESOLVED_PAID_KEY, MONEY_WAVE_D_SEED[FEE_REPLACE_RESOLVED_PAID_KEY]?.title ?? ""),
          description: guidanceBody(cancelCopy, FEE_REPLACE_RESOLVED_PAID_KEY, MONEY_WAVE_D_SEED[FEE_REPLACE_RESOLVED_PAID_KEY]?.body ?? ""),
        });
      } else toast({
        title: "Administrative fee replaced",
        description: admin
          ? say("collective.presentation.admin.toast.fee_replaced", { amount: formatMinorForDisplay(admin.amountMinor, admin.currency) })
          : say("collective.presentation.admin.toast.payment_page_closed"),
      });
      invalidatePresentationViews();
      setSelected(null);
      setReplaceReason("");
    },
    onError: async (e: Error, vars) => {
      actionError("Replace failed")(e);
      /* Post-build fold B3 (R-P-47): the claim is taken and the cancellation was not confirmed; the dialog re-reads
         the row so it shows the replacing state with Replace (retry) and Waive. */
      if (e instanceof ApiError && e.code === "FEE_REPLACE_UNCONFIRMED") {
        invalidatePresentationViews();
        const fresh = await refetch();
        const row = fresh.data?.items.find((a) => a.id === vars.id) ?? null;
        setSelected(row);
      }
    },
  });

  /* Release 26.94.0 (third fold G2) — check again with the provider a closed fee whose cancellation was not confirmed. */
  const checkCancellationMutation = useMutation({
    mutationFn: async ({ id, purpose }: { id: string; purpose: "application" | "administrative" }) =>
      (await apiRequest("POST", `/api/admin/collective/applications/${id}/fee/check-cancellation`, { purpose })).json(),
    onSuccess: (d: { guidanceKey?: string } | undefined, vars) => {
      const key = FEE_CANCEL_CHECK_KEYS.find((k) => k === d?.guidanceKey);
      setCancelCheckFound(key ? { id: vars.id, purpose: vars.purpose, key } : null);
    },
    onSettled: async (_d, _e, vars) => {
      invalidatePresentationViews();
      const fresh = await refetch();
      setSelected(fresh.data?.items.find((a) => a.id === vars.id) ?? null);
    },
    onError: actionError("Check failed"),
  });

  /* Wave P (P-11) — resolve a historical single-fee hold; reason required. */
  const resolveMutation = useMutation({
    mutationFn: async ({ id, option, reason }: { id: string; option: HistoricalOption; reason: string }) =>
      (await apiRequest("POST", `/api/admin/collective/applications/${id}/fee/resolve-historical`, { option, reason })).json(),
    onSuccess: (d: { publication?: CollectiveApp["publication"] } | undefined, vars) => {
      const row = data?.items.find((a) => a.id === vars.id);
      const option = row ? historicalOptionLabel(row, vars.option) : HISTORICAL_OPTION_LABEL[vars.option];
      toast({ title: "Historical fee resolved", description: `${option}. ${publicationSentence(d?.publication) ?? say("collective.presentation.admin.toast.application_updated")}` });
      invalidatePresentationViews();
      setSelected(null);
      setResolveOption(null);
      setResolveReason("");
    },
    onError: async (e: Error, vars) => {
      actionError("Resolve failed")(e);
      /* Second fold D1: a refused resolution can still have recorded something (a receipt found on the held attempt,
         a claim the provider has not answered); the dialog re-reads the row so it shows what is true now. */
      if (e instanceof ApiError) {
        invalidatePresentationViews();
        const fresh = await refetch();
        setSelected(fresh.data?.items.find((a) => a.id === vars.id) ?? null);
      }
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) =>
      (await apiRequest("POST", `/api/admin/collective/applications/${id}/reject`, { reason })).json(),
    onSuccess: (d: { ok?: boolean; requestKind?: string; membershipUnchanged?: boolean } | undefined) => {
      /* Release review B (must-fix 3) — a member's request was declined on its own row; the membership is untouched. */
      if (d?.membershipUnchanged && d.requestKind) toast({ title: "Request declined", description: `The member's ${d.requestKind.replace(/[_-]+/g, " ")} request was not accepted. Their Collective membership is unchanged.` });
      /* Release 26.94.0 (C5) — the application was never accepted, so the person's membership (a bootstrap membership or a seat) was left as it was. */
      else if (d?.membershipUnchanged) toast({ title: "Application rejected", description: "The membership is unchanged." });
      else toast({ title: "Application rejected" });
      // v25.40 FIX-1: broaden invalidation (sync P1 #1).
      queryClient.invalidateQueries({ queryKey: ["/api/admin/collective/applications"] });
      queryClient.invalidateQueries({ queryKey: ["/api/founder/collective/applications/mine"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/applications/mine"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/membership/me"] });
      queryClient.invalidateQueries({ queryKey: ["/api/collective/dashboard"] });
      invalidatePresentationViews();
      setSelected(null);
      setRejectNotes("");
    },
    onError: () => toast({ variant: "destructive", title: "Reject failed", description: "Please try again. If the issue persists, contact support." }),
  });

  const items = data?.items ?? [];

  // C-013 fix v23.6: row click opens detail modal
  // W3.4 — companyDisplayName is ALWAYS a human label (server-computed:
  // canonical company name, or "<Founder>'s company", or "Company pending").
  // NEVER fall back to companyId/userId/founderId in this display slot.
  const displayName = (app: CollectiveApp) =>
    isInvestorRow(app)
      ? (app.applicantDisplayName && !/^u_/.test(app.applicantDisplayName) ? app.applicantDisplayName : (app.applicantEmail ?? "Applicant"))
      : (app.companyDisplayName ?? app.companyName ?? "Company pending");
  // W3.2 — founderName is server-resolved and never a raw id/email; guard
  // client-side too in case of a future regression.
  const founderDisplayName = (app: CollectiveApp) =>
    app.founderName && !/^u_/.test(app.founderName) ? app.founderName : "Unknown founder";
  const secondLine = (app: CollectiveApp) =>
    isInvestorRow(app)
      ? (app.applicantEmail && app.applicantEmail !== displayName(app) ? app.applicantEmail : kindBadgeLong(app))
      : founderDisplayName(app);

  const categoryLabel = (app: CollectiveApp) => app.memberCategoryLabel ?? app.memberCategory ?? "—";
  /* W3 fold (Review B 4a) — the category approval will use, with "(default)" for pre-category rows. */
  const approvalCategoryLabel = (app: CollectiveApp) => {
    const label = app.approvalCategoryLabel ?? app.approvalCategory ?? app.memberCategoryLabel ?? app.memberCategory ?? null;
    if (!label) return "applicant's";
    return `"${label}"${app.approvalCategoryIsDefault ? " (default)" : ""}`;
  };

  /* W3 fold (Review B should-fix 1) — when approval cannot proceed as the button stands (no
     published package, fee missing or zero, suspended membership) or an accepted row needs a
     repair, the "What approval does" sentence opens by itself instead of hiding the blocker. */
  function approvalNeedsAttention(app: CollectiveApp): boolean {
    if (app.status === "accepted") return true;
    if (isInvestorRow(app)) {
      if (app.applicationFee) return false;
      if (priceQ.isLoading) return false;
      if (priceQ.isError) return true;
      return !(priceQ.data && typeof priceQ.data.amountMinor === "number" && priceQ.data.currency);
    }
    /* Wave P — a company row needs attention when approval would be refused for an unpaid application fee. */
    if (hasPresentationFees(app)) {
      const appFee = app.fees?.application?.state;
      return app.feeRegime === "two_fees" && appFee !== "paid" && appFee !== "waived";
    }
    return false;
  }
  useEffect(() => {
    if (selected && approvalNeedsAttention(selected)) setShowApprovalHelp(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, priceQ.status, priceQ.data]);

  /* W3 fold (Reviews A, B) — the Approve button says what the click does for an ACCEPTED row:
     a true confirmation for a complete record, a repair for a row without admission, a
     re-check for a pending one; a suspended membership is named so the refusal is no surprise. */
  function approveLabel(app: CollectiveApp): string {
    if (!isMembershipKind(app)) return app.status === "accepted" ? "Accepted (request only)" : "Accept request";
    if (app.status !== "accepted") return "Approve";
    /* Wave P — approving an accepted company row again is the retry of its listing (or of the administrative fee). */
    if (hasPresentationFees(app)) return app.publication === "pending" ? "Retry listing" : "Approve again (check fees and listing)";
    if (!isInvestorRow(app)) return app.applicationFee ? "Approve again (confirm record)" : "Approve again (raise fee)";
    const pay = app.membershipPayment?.status ?? null;
    if (app.applicationFee) return "Approve again (keep recorded fee)";
    if (pay === "suspended") return app.membershipPayment?.billingStatus === "active" ? "Approve again (will be refused — suspended)" : "Approve again (re-open suspended membership)";
    if (pay === "paid" || pay === "none_on_record") return "Approve again (confirm access)";
    if (app.approval?.feePolicy === "membership_only") return "Approve again (re-check pending membership)";
    return "Approve again (record membership terms)";
  }

  /* Collective registration W3 — what approval does for THIS row, from the server's facts.
     W3 fold (Reviews A, B, C) — branch order for investor rows: an existing application-fee charge
     first (A4 population keeps the fee flow), then the recorded admission, then a grandfathered
     active member (no admission, no charge), then a pre-admission accepted row, then a new row.
     Read errors are distinguished from "not configured" before any cached figure is used. */
  /* Phase 5a fold (review A SF-4): the dialog's price line is the approved sentence collective.admin.dialog_price,
     filled with the published package price for the row's category; no line while the price is loading, unreadable
     or not published (the help sentence below says which). */
  function dialogPriceLine(app: CollectiveApp): string | null {
    if (!isMembershipKind(app) || !isInvestorRow(app)) return null;
    const configured = !priceQ.isError && priceQ.data && typeof priceQ.data.amountMinor === "number" && priceQ.data.currency;
    if (!configured) return null;
    const amount = formatMembershipPrice(priceQ.data!.amountMinor as number, priceQ.data!.currency as string, priceQ.data!.billingPeriod);
    return seatSentence("collective.admin.dialog_price", { amount }) || null;
  }

  function approvalSentence(app: CollectiveApp): string {
    /* Release review B (must-fix 3) — a member's request row is decided on its own; the membership
       is never touched by either button, and the sentence says so before the administrator decides. */
    if (!isMembershipKind(app)) {
      return `This is a member's ${kindWord(app).toLowerCase()} request, not a membership application. Approve or Reject records the decision on this request only: the member's Collective membership is unchanged, no membership terms are written and nothing is charged.`;
    }
    if (isInvestorRow(app)) {
      const priceConfigured = !priceQ.isError && priceQ.data && typeof priceQ.data.amountMinor === "number" && priceQ.data.currency;
      const price = priceConfigured ? formatMembershipPrice(priceQ.data!.amountMinor as number, priceQ.data!.currency as string, priceQ.data!.billingPeriod) : null;
      const catLabel = approvalCategoryLabel(app);
      const pay = app.membershipPayment?.status ?? null;
      if (app.applicationFee) {
        const fee = formatMinorForDisplay(app.applicationFee.amountMinor, app.applicationFee.currency);
        const state = FEE_STATUS_LABEL[app.applicationFee.status] ?? app.applicationFee.status;
        return `This application already carries an application-fee charge of ${fee} (${state.toLowerCase()}) from before the no-fee rule. Approving again keeps that charge and re-checks the membership; no new charge is raised and the membership price is not changed by this screen.`;
      }
      if (app.approval?.feePolicy === "membership_only") {
        const recorded = app.approval.membershipPrice ? formatMembershipPrice(app.approval.membershipPrice.amountMinor, app.approval.membershipPrice.currency, app.approval.membershipPrice.interval) : null;
        const head = `This application was approved${app.approval.approvedAt ? ` on ${fmtDate(app.approval.approvedAt)}` : ""} with no application fee${recorded ? `; the membership price recorded at approval was ${recorded}` : ""}.`;
        /* Release review B (must-fix 2) — the record is inconsistent: re-approval rebuilds it. */
        if (app.approval.inconsistency === "unreadable") return `${head} Whether the approval record is consistent could not be read right now; approving again re-checks it and is refused if the record cannot be read.`;
        if (app.approval.inconsistency) return `${head} The approval record is inconsistent (${app.approval.inconsistency}), so the member cannot pay or be activated from it. Approving again rebuilds the record from the application's category, the placement chapter and the package published now${price ? ` (${price})` : ""}, keeps the original approval date, and is audited. Nothing is charged by this screen.`;
        if (pay === "paid") return `${head} The membership is active and paid. Approving again re-checks eligibility and leaves the active membership as it is — nothing is charged.`;
        if (pay === "none_on_record") return `${head} The membership is active with no membership payment on record. Approving again re-checks eligibility and leaves the active membership as it is — nothing is charged.`;
        if (pay === "activation_pending") return `${head} The membership payment is on record but the membership has not been activated yet. Approving again does not activate it; activate the membership from Collective Members (or the member can retry from their membership page). Nothing is charged.`;
        if (pay === "suspended") return app.membershipPayment?.billingStatus === "active"
          ? `${head} The membership is suspended while its billing is still active. Approving again will be refused — reactivate the membership from Collective Members, where that action is audited.`
          : `${head} The membership is suspended and its billing is not active. Approving again re-opens the membership as pending payment (audited) and the person pays the published membership price again from their membership page. Nothing is charged by this screen.`;
        if (pay === "unreadable") return `${head} The membership payment state could not be read right now; approving again re-checks eligibility and pricing and is refused if the record cannot be read.`;
        return `${head} The membership is not active yet: approving again re-checks eligibility and pricing and leaves the membership pending payment at the published terms${price ? ` (${price})` : ""}. Nothing is charged by this screen.`;
      }
      if (app.status === "accepted" && (pay === "paid" || pay === "none_on_record")) {
        /* Grandfathered: active before admission records existed; the server confirms access and writes no terms. */
        return `This member was admitted before admission records existed and the membership is active${pay === "paid" ? " and paid" : " with no membership payment on record"}. Approving again confirms access and chapter placement only — no fee, no new terms, nothing is charged.`;
      }
      if (app.status === "accepted" && pay === "suspended") {
        return app.membershipPayment?.billingStatus === "active"
          ? "This application was accepted earlier and the membership is now suspended while its billing is still active. Approving again will be refused — reactivate the membership from Collective Members, where that action is audited."
          : `This application was accepted earlier and the membership is now suspended; its billing is not active. Approving again re-opens the membership as pending payment (audited), records the membership terms${price ? ` (${price})` : ""} and the person pays again from their membership page. Nothing is charged by this screen.`;
      }
      if (app.status === "accepted") {
        /* Accepted before admission records existed, member not active (A12): approving again IS the repair. */
        if (priceQ.isLoading) return "This application was accepted before admission records existed. Approving again records the membership terms; reading the published price for this category…";
        if (priceQ.isError) return "This application was accepted before admission records existed. Approving again records the membership terms at the published price; that price could not be read right now, and approval is refused if no package is published.";
        return price
          ? `This application was accepted before admission records existed. Approving again records the membership terms (${price}) for the ${catLabel} category and places the member in the default chapter; the member then pays it from their membership page. Nothing is charged by this screen.`
          : `This application was accepted before admission records existed. Approving again needs a published membership package for the ${catLabel} category and there is none yet — publish one under Pricing & Payments first.`;
      }
      if (priceQ.isLoading) return "Approval records the decision and places the member in the default chapter. Reading the published membership price for this category…";
      if (priceQ.isError) return "Approval records the decision and places the member in the default chapter. The published membership price could not be read right now; approval will be refused if no package is published.";
      if (!price) return `Approval needs a published membership package for the ${catLabel} category and there is none yet — publish one under Pricing & Payments, then approve. Nothing is charged to the applicant by approval.`;
      return `Approval records the decision and places the member in the default chapter. The member then pays the membership (${price}) from their membership page; there is no application fee. Nothing is charged by this screen.`;
    }
    /* Company presentation rows (Wave P A-WP-2): the approved sentence of what approval does. */
    return say("collective.presentation.admin.approve_help");
  }

  return (
    <>
      <PageHeader
        title="Collective Applications"
        description="Review and approve founder + investor applications to the Collective."
        breadcrumbs={[{ href: "/admin/dashboard", label: "Admin" }, { label: "Collective Applications" }]}
      />
      <PageBody>
        {/* Filter chips */}
        <div className="flex flex-wrap gap-2 mb-4" data-testid="filter-chips">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              data-testid={`chip-status-${s}`}
              onClick={() => { setStatusFilter(s); setSelected(null); }}
              className={`px-3 py-1 text-xs rounded-full border capitalize transition-colors ${
                statusFilter === s
                  ? "bg-[hsl(0_100%_40%)] text-white border-transparent"
                  : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
              }`}
            >
              {STATUS_FILTER_LABEL[s] ?? s}
            </button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => refetch()}
            className="ml-auto"
            data-testid="button-refresh"
          >
            <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresh
          </Button>
        </div>
        {/* Wave P (R-P-21) — the review queue names the rows it leaves out. */}
        {statusFilter === "all" && (data?.hiddenCount ?? 0) > 0 && (
          <p className="mb-3 text-xs text-muted-foreground" data-testid="text-hidden-rows">
            {say("collective.presentation.admin.hidden_rows", { n: data?.hiddenCount ?? 0 })}
          </p>
        )}

        <Card>
          <CardContent className="p-0">
            {isLoading && (
              <div className="p-8 text-center text-sm text-muted-foreground" data-testid="loading">Loading…</div>
            )}
            {isError && (
              <div className="p-8 text-center text-sm text-rose-600" data-testid="error">Failed to load applications.</div>
            )}
            {!isLoading && !isError && items.length === 0 && (
              <div className="p-8 text-center text-sm text-muted-foreground" data-testid="empty">
                No applications found.
              </div>
            )}
            {!isLoading && items.length > 0 && (
              <table className="w-full text-sm" data-testid="applications-table">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs text-muted-foreground uppercase tracking-wide">
                    <th className="px-4 py-2">Applicant</th>
                    <th className="px-4 py-2">MRR</th>
                    <th className="px-4 py-2">Submitted</th>
                    <th className="px-4 py-2">Status</th>
                    <th className="px-4 py-2">Fee / membership</th>
                    <th className="px-4 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((app) => {
                    const sb = STATUS_BADGE[app.status] ?? { label: app.status, cls: "bg-slate-100 text-slate-700" };
                    const investor = isInvestorRow(app);
                    return (
                      <tr
                        key={app.id}
                        className="border-b hover:bg-slate-50 cursor-pointer"
                        onClick={() => { setSelected(app); setRejectNotes(""); setWaiveReason(""); setReplaceReason(""); setResolveOption(null); setResolveReason(""); setShowApprovalHelp(false); setRejectArmed(false); }}
                        data-testid={`row-${app.id}`}
                      >
                        <td className="px-4 py-2">
                          {/* C-011 fix v23.6: show resolved names. W3: the kind of application is named. */}
                          <div className="font-medium flex items-center gap-2">
                            {displayName(app)}
                            <Badge variant="outline" className="text-[10px] font-normal" data-testid={`badge-kind-${app.id}`}>
                              {investor ? kindBadgeShort(app) : "Company presentation"}
                            </Badge>
                          </div>
                          <div className="text-xs text-muted-foreground">{secondLine(app)}</div>
                        </td>
                        {/* W3 — an investor membership application has no MRR; the cell says so instead of showing "—"
                            with a company hint. Same two-line cell shape for both kinds. */}
                        <td className="px-4 py-2" data-testid={`text-mrr-${app.id}`}><div>{investor ? "—" : fmtMrr(app.tractionMrr)}</div><div className="text-xs text-muted-foreground">{investor ? "not a company application" : "as entered; currency not recorded"}</div></td>
                        <td className="px-4 py-2">{fmtDate(app.submittedAt)}</td>
                        <td className="px-4 py-2">
                          <Badge className={`border text-xs font-normal ${sb.cls}`}>{sb.label}</Badge>
                        </td>
                        <td className="px-4 py-2 text-xs" data-testid={`text-fee-${app.id}`}>{hasPresentationFees(app) ? <PresentationFeeChips app={app} /> : feeCell(app)}</td>
                        <td className="px-4 py-2">
                          <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {/* C-013 fix v23.6: Detail Dialog — opens on row click */}
        <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
          <DialogContent className="max-w-2xl" data-testid="detail-panel">
            {selected && (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    {displayName(selected)}
                    <Badge variant="outline" className="text-[10px] font-normal" data-testid="badge-detail-kind">
                      {isInvestorRow(selected) ? kindBadgeLong(selected) : "Company application to present"}
                    </Badge>
                  </DialogTitle>
                  {/* W3 fold (Review B should-fix 1) — a description for assistive technology. */}
                  <DialogDescription data-testid="text-detail-description">
                    {isInvestorRow(selected) ? "Review the applicant's details, documents and accreditation, then approve or reject." : "Review the company's application to present, then approve or reject."}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
                  <div className="text-xs text-muted-foreground">
                    {isInvestorRow(selected)
                      ? <>Applicant: {displayName(selected)}{selected.applicantEmail && selected.applicantEmail !== displayName(selected) ? <> &middot; {selected.applicantEmail}</> : null} &middot; ID: {selected.id}</>
                      : <>Founder: {founderDisplayName(selected)} &middot; ID: {selected.id}</>}
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div><span className="text-muted-foreground text-xs uppercase">Status</span>
                      <div><Badge className={`border text-xs font-normal ${(STATUS_BADGE[selected.status] ?? { cls: "" }).cls}`}>{STATUS_BADGE[selected.status]?.label ?? selected.status}</Badge></div>
                    </div>
                    <div><span className="text-muted-foreground text-xs uppercase">Submitted</span><div>{fmtDate(selected.submittedAt)}</div></div>
                    {selected.reviewedAt && (
                      <div><span className="text-muted-foreground text-xs uppercase">Decided</span><div data-testid="text-detail-decided">{fmtDate(selected.reviewedAt)}</div></div>
                    )}
                    {selected.tractionMrr !== undefined && (
                      <div><span className="text-muted-foreground text-xs uppercase">MRR</span><div>{fmtMrr(selected.tractionMrr)}</div><div className="text-xs text-muted-foreground">as entered; currency not recorded</div></div>
                    )}
                    {selected.tractionUsers !== undefined && (
                      <div><span className="text-muted-foreground text-xs uppercase">Users</span><div>{selected.tractionUsers.toLocaleString()}</div></div>
                    )}
                    {selected.tractionGrowthPct !== undefined && (
                      <div><span className="text-muted-foreground text-xs uppercase">Growth %</span><div>{selected.tractionGrowthPct}%</div></div>
                    )}
                    {(selected.memberCategory || (isInvestorRow(selected) && selected.approvalCategory)) && (
                      <div>
                        <span className="text-muted-foreground text-xs uppercase">Member category</span>
                        <div data-testid="text-detail-member-category">
                          {selected.memberCategory
                            ? categoryLabel(selected)
                            : `${selected.approvalCategoryLabel ?? selected.approvalCategory} (default — none was recorded on this application)`}
                        </div>
                      </div>
                    )}
                    {selected.partnerSeat && (
                      <div className="col-span-2 space-y-1" data-testid="section-partner-seat">
                        {selected.partnerSeat.partnerLabel && (
                          <div data-testid="text-partner-seat">{seatSentence(SEAT_PARTNER_KEY, { partner: selected.partnerSeat.partnerLabel })}</div>
                        )}
                        {typeof selected.partnerSeat.activeCompanyCount === "number" && (
                          <div data-testid="text-partner-active-companies">{seatSentence(SEAT_COMPANIES_KEY, { n: selected.partnerSeat.activeCompanyCount })}</div>
                        )}
                        {selected.partnerSeat.state === "released" && (
                          <p className="text-xs text-amber-800" data-testid="text-partner-seat-released">{seatSentence(SEAT_RELEASED_KEY)}</p>
                        )}
                        {selected.partnerSeat.state !== "released" && selected.partnerSeat.activeCompanyCount === 0 && (
                          <p className="text-xs text-amber-800" data-testid="text-partner-no-active-companies">{seatSentence(SEAT_NO_COMPANIES_KEY)}</p>
                        )}
                      </div>
                    )}
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">{isInvestorRow(selected) ? "Fee and membership" : hasPresentationFees(selected) ? "Fees" : "Application fee"}</span>
                      <div data-testid="text-detail-fee">{hasPresentationFees(selected) ? <PresentationFeeChips app={selected} /> : feeCell(selected)}</div>
                      {(["application", "administrative"] as const).filter((p) => selected.fees?.[p]?.cancelUnconfirmed).map((p) => (
                        <div key={p} className="mt-2 space-y-1 text-xs text-amber-800" data-testid={`text-fee-cancel-unconfirmed-${p}`}>
                          <p className="font-medium">{guidanceTitle(cancelCopy, FEE_CANCEL_UNCONFIRMED_KEY, MONEY_WAVE_D_SEED[FEE_CANCEL_UNCONFIRMED_KEY]?.title ?? "")}</p>
                          <p>{guidanceBody(cancelCopy, FEE_CANCEL_UNCONFIRMED_KEY, MONEY_WAVE_D_SEED[FEE_CANCEL_UNCONFIRMED_KEY]?.body ?? "")}</p>
                          <Button size="sm" variant="outline" disabled={checkCancellationMutation.isPending} data-testid={`button-fee-check-cancellation-${p}`}
                            onClick={() => checkCancellationMutation.mutate({ id: selected.id, purpose: p })}>Check payment again</Button>
                        </div>
                      ))}
                      {cancelCheckFound && cancelCheckFound.id === selected.id && (
                        <div className="mt-2 space-y-1 text-xs" data-testid={`text-fee-cancel-check-outcome-${cancelCheckFound.purpose}`}>
                          <p className="font-medium">{guidanceTitle(cancelCopy, cancelCheckFound.key, MONEY_WAVE_D_SEED[cancelCheckFound.key]?.title ?? "")}</p>
                          <p>{guidanceBody(cancelCopy, cancelCheckFound.key, MONEY_WAVE_D_SEED[cancelCheckFound.key]?.body ?? "")}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Wave P — the company row's regime, listing and source, from the server's facts. */}
                  {hasPresentationFees(selected) && (
                    <div className="space-y-1 text-xs" data-testid="section-presentation-facts">
                      {selected.feeRegime === "pre_fees" && <p data-testid="text-pre-fees">{say("collective.presentation.admin.pre_fees")}</p>}
                      {selected.feeRegime === "pre_fees_hold" && <p className="text-amber-800" data-testid="text-historical-hold">{say("collective.presentation.admin.historical_hold")}</p>}
                      {selected.status === "payment_pending" && selected.paymentExpiresAt && (
                        <p data-testid="text-payment-expires">{say("collective.presentation.admin.payment_expires", { date: fmtDate(selected.paymentExpiresAt) })}</p>
                      )}
                      {previewFor === selected.id && (() => {
                        const preview = administrativeFeePreview();
                        return <p data-testid="text-admin-fee-preview" data-state={preview.state}>{preview.text}</p>;
                      })()}
                      {publicationSentence(selected.publication) && <p data-testid="text-publication" data-publication={selected.publication ?? ""}>{publicationSentence(selected.publication)}</p>}
                      {selected.sourcePromotion && (
                        <p data-testid="text-source-promotion">Promoted by {selected.sourcePromotion.partnerName} (approved {fmtDate(selected.sourcePromotion.approvedAt)})</p>
                      )}
                    </div>
                  )}

                  {dialogPriceLine(selected) && <p className="text-sm" data-testid="text-dialog-price">{dialogPriceLine(selected)}</p>}

                  {/* Collective registration W3 (3.3) — what approval does for this row, from the server's facts. */}
                  <div className="rounded-md border bg-slate-50 p-3 text-xs" data-testid="panel-approval-help">
                    <button type="button" className="flex items-center gap-1.5 font-medium" onClick={() => setShowApprovalHelp((v) => !v)} aria-expanded={showApprovalHelp} aria-controls="approval-help-text" data-testid="button-approval-help">
                      <Info className="h-3.5 w-3.5" /> What approval does {showApprovalHelp ? "▲" : "▼"}
                    </button>
                    {showApprovalHelp && <p id="approval-help-text" role="region" aria-label="What approval does" className="mt-2 text-muted-foreground" data-testid="text-approval-help">{approvalSentence(selected)}</p>}
                  </div>

                  {/* PP2669 · B1-b — waive an OUTSTANDING fee (pending / failed) on a person's application. */}
                  {!hasPresentationFees(selected) && selected.applicationFee && (selected.applicationFee.status === "pending" || selected.applicationFee.status === "failed") && (
                    <div className="rounded-md border p-3 space-y-2" data-testid="panel-waive-fee">
                      <Label htmlFor="waive-reason" className="text-xs">Waive application fee — reason (required, audited)</Label>
                      <Textarea
                        id="waive-reason"
                        value={waiveReason}
                        onChange={(e) => setWaiveReason(e.target.value)}
                        rows={2}
                        data-testid="textarea-waive-reason"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={waiveMutation.isPending || waiveReason.trim().length < 3}
                        onClick={() => waiveMutation.mutate({ id: selected.id, reason: waiveReason.trim() })}
                        data-testid="button-waive-fee"
                      >
                        {waiveMutation.isPending ? "Waiving…" : "Waive fee and activate"}
                      </Button>
                    </div>
                  )}

                  {/* Wave P (A-WP-5) — waive the fee the matrix allows on this company row, reason required. */}
                  {hasPresentationFees(selected) && (() => {
                    const purpose = waivablePurpose(selected);
                    if (!purpose) return null;
                    const appFee = selected.fees?.application?.state;
                    const willPresent = selected.feeRegime === "pre_fees" || appFee === "paid" || appFee === "waived";
                    const label = purpose === "application"
                      ? "Waive application fee and send for review"
                      : willPresent ? "Waive administrative fee and present the company" : "Waive administrative fee";
                    return (
                      <div className="rounded-md border p-3 space-y-2" data-testid="panel-waive-fee" data-purpose={purpose}>
                        <Label htmlFor="waive-reason" className="text-xs">{label}: reason (required, audited)</Label>
                        <Textarea id="waive-reason" value={waiveReason} onChange={(e) => setWaiveReason(e.target.value)} rows={2} data-testid="textarea-waive-reason" />
                        {purpose === "administrative" && !willPresent && (
                          <p className="text-xs text-muted-foreground" data-testid="text-waive-publication-pending">{say("collective.presentation.admin.waive_publication_pending")}</p>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={waiveMutation.isPending || waiveReason.trim().length < 3}
                          onClick={() => waiveMutation.mutate({ id: selected.id, reason: waiveReason.trim(), purpose })}
                          data-testid={`button-waive-${purpose}-fee`}
                        >
                          {waiveMutation.isPending ? "Waiving…" : label}
                        </Button>
                      </div>
                    );
                  })()}

                  {/* Wave P (P-9) — replace an unpaid administrative fee at the current price, reason required. Post-build
                      fold B3 (R-P-47): a fee being replaced shows why, and Replace (retry). */}
                  {hasPresentationFees(selected) && replaceableState(selected) && (
                    <div className="rounded-md border p-3 space-y-2" data-testid="panel-replace-fee" data-state={replaceableState(selected) ?? ""}>
                      {replaceableState(selected) === "replacing" && (
                        <p className="text-xs text-amber-800" data-testid="text-fee-replacing">{say("collective.presentation.admin.replacing")}</p>
                      )}
                      <Label htmlFor="replace-reason" className="text-xs">Replace administrative fee at the current price: reason (required, audited)</Label>
                      <Textarea id="replace-reason" value={replaceReason} onChange={(e) => setReplaceReason(e.target.value)} rows={2} data-testid="textarea-replace-reason" />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={replaceMutation.isPending || replaceReason.trim().length < 3}
                        onClick={() => replaceMutation.mutate({ id: selected.id, reason: replaceReason.trim() })}
                        data-testid="button-replace-fee"
                      >
                        {replaceMutation.isPending ? "Replacing…" : replaceableState(selected) === "replacing" ? "Replace (retry)" : "Replace administrative fee"}
                      </Button>
                    </div>
                  )}

                  {/* Wave P (P-11) — resolve a historical single-fee hold, only with the options the fee still allows. */}
                  {hasPresentationFees(selected) && selected.feeRegime === "pre_fees_hold" && (
                    <div className="rounded-md border p-3 space-y-2" data-testid="panel-resolve-historical">
                      <span className="text-xs font-medium">Resolve the historical fee</span>
                      {historicalCashTaken(selected) && (
                        <p className="text-xs text-muted-foreground" data-testid="text-refund-review">{say("collective.presentation.admin.refund_review")}</p>
                      )}
                      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Resolve the historical fee">
                        {historicalOptions(selected).map((o) => (
                          <Button
                            key={o}
                            size="sm"
                            variant={resolveOption === o ? "default" : "outline"}
                            role="radio"
                            aria-checked={resolveOption === o}
                            onClick={() => setResolveOption(o)}
                            data-testid={`button-resolve-option-${o}`}
                          >
                            {historicalOptionLabel(selected, o)}
                          </Button>
                        ))}
                      </div>
                      <Label htmlFor="resolve-reason" className="text-xs">Reason (required, audited)</Label>
                      <Textarea id="resolve-reason" value={resolveReason} onChange={(e) => setResolveReason(e.target.value)} rows={2} data-testid="textarea-resolve-reason" />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={resolveMutation.isPending || !resolveOption || resolveReason.trim().length < 3}
                        onClick={() => resolveOption && resolveMutation.mutate({ id: selected.id, option: resolveOption, reason: resolveReason.trim() })}
                        data-testid="button-resolve-historical"
                      >
                        {resolveMutation.isPending ? "Resolving…" : "Resolve"}
                      </Button>
                    </div>
                  )}

                  {/* ---- Investor membership application sections (W3 3.1) ---- */}
                  {isInvestorRow(selected) && (
                    <>
                      <div data-testid="section-investor-profile">
                        <span className="text-xs text-muted-foreground uppercase">Investor profile</span>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm mt-1">
                          <div className="text-muted-foreground">Check size</div>
                          <div data-testid="text-detail-check-size">{fmtUsd(selected.minCheckUsd)} – {fmtUsd(selected.maxCheckUsd)}</div>
                          <div className="text-muted-foreground">Sectors</div>
                          <div>{selected.sectors?.length ? selected.sectors.join(", ") : "—"}</div>
                          <div className="text-muted-foreground">Stages</div>
                          <div>{selected.stages?.length ? selected.stages.join(", ") : "—"}</div>
                          <div className="text-muted-foreground">Regions</div>
                          <div>{selected.geoFocus?.length ? selected.geoFocus.join(", ") : "—"}</div>
                          <div className="text-muted-foreground">Referral code</div>
                          <div data-testid="text-detail-referral">{selected.referralCode || "none"}</div>
                        </div>
                      </div>
                      <div data-testid="section-identity-documents">
                        {selected.entity && (
                          <div className="mb-2 text-sm" data-testid="section-entity">
                            <span className="text-xs text-muted-foreground uppercase">Entity</span>
                            <div data-testid="text-entity-name">{selected.entity.name}</div>
                            {selected.entity.jurisdiction && (
                              <div className="text-xs text-muted-foreground" data-testid="text-entity-jurisdiction">
                                {COUNTRIES.find((c) => c.code === selected.entity!.jurisdiction)?.name ?? selected.entity.jurisdiction}
                              </div>
                            )}
                            {selected.entity.signatoryName && (
                              <div className="text-xs" data-testid="text-entity-signatory">Authorised signatory: {selected.entity.signatoryName}</div>
                            )}
                          </div>
                        )}
                        <span className="text-xs text-muted-foreground uppercase">Identity documents</span>
                        {selected.documents && selected.documents.length > 0 ? (
                          <ul className="mt-1 space-y-1 text-sm">
                            {selected.documents.map((d, i) => (
                              <li key={`${d.slot}-${i}`} className="flex items-start gap-2" data-testid={`doc-${d.slot}-${i}`}>
                                <FileText className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-xs text-muted-foreground">{d.label}</div>
                                  {d.stored && d.url && d.ownerMatches !== false ? (
                                    <a href={d.url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline font-medium inline-flex items-center gap-1" data-testid={`link-doc-${d.slot}-${i}`}>
                                      {d.name} <ExternalLink className="h-3 w-3" />
                                    </a>
                                  ) : (
                                    <span className="font-medium">{d.name}</span>
                                  )}
                                  <span className="text-xs text-muted-foreground ml-2">
                                    {d.stored ? `${d.mime ?? "file"} · ${fmtBytes(d.sizeBytes)}` : null}
                                  </span>
                                  {d.note && (
                                    <div className={`text-xs flex items-center gap-1 ${d.ownerMatches === false ? "text-rose-700" : "text-amber-700"}`} data-testid={`note-doc-${d.slot}-${i}`}>
                                      <AlertTriangle className="h-3 w-3" /> {d.note}
                                    </div>
                                  )}
                                </div>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-sm mt-1 text-muted-foreground" data-testid="text-no-documents">No documents on this application.</p>
                        )}
                      </div>
                      <div data-testid="section-accreditation">
                        <span className="text-xs text-muted-foreground uppercase">Accreditation</span>
                        <AccreditationFactView fact={selected.accreditation} jurisdiction={selected.jurisdiction} />
                      </div>
                    </>
                  )}

                  {/* ---- Company application sections (unchanged) ---- */}
                  {selected.pitchDeck ? (
                    <div>
                      <span className="text-xs text-muted-foreground uppercase">Pitch Deck</span>
                      <p className="text-sm mt-1">
                        <a
                          href={selected.pitchDeck.downloadUrl}
                          className="text-blue-600 hover:underline font-medium"
                          data-testid="link-pitch-deck-download"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Download pitch deck
                        </a>
                        <span className="text-xs text-muted-foreground ml-2">
                          {selected.pitchDeck.originalName} · {selected.pitchDeck.mimeType} · {fmtBytes(selected.pitchDeck.sizeBytes)}
                        </span>
                      </p>
                    </div>
                  ) : selected.pitchDeckFilename && (
                    <div>
                      <span className="text-xs text-muted-foreground uppercase">Pitch Deck</span>
                      <p className="text-sm mt-1 text-muted-foreground" data-testid="text-pitch-deck-unavailable">
                        {selected.pitchDeckFilename} (file not available for download)
                      </p>
                    </div>
                  )}
                  {selected.asks && (
                    <div>
                      <span className="text-xs text-muted-foreground uppercase">Asks</span>
                      <p className="text-sm mt-1 whitespace-pre-wrap">{selected.asks}</p>
                    </div>
                  )}
                  {selected.references && (
                    <div>
                      <span className="text-xs text-muted-foreground uppercase">References</span>
                      <p className="text-sm mt-1">{selected.references}</p>
                    </div>
                  )}
                  {selected.coverLetter && (
                    <div>
                      <span className="text-xs text-muted-foreground uppercase">Cover Letter</span>
                      <p className="text-sm mt-1 whitespace-pre-wrap">{selected.coverLetter}</p>
                    </div>
                  )}
                  {selected.thesis && (
                    <div>
                      <span className="text-xs text-muted-foreground uppercase">Thesis</span>
                      <p className="text-sm mt-1 whitespace-pre-wrap">{selected.thesis}</p>
                    </div>
                  )}
                  {/* Admin notes */}
                  <div>
                    {/* Wave C IR-C-2 (lead): relabelled from "Admin notes (for rejection)"; bounded at 500 like the server
                        (REASON_TOO_LONG). Recorded in the silent-drop allowlist under R-C-15 / R-C-26. */}
                    <Label htmlFor="reject-notes-modal" className="text-xs" data-testid="label-reject-notes">
                      {guidanceTitle(reasonCopy, REASON_KEY, COLLECTIVE_WAVE_C_SEED[REASON_KEY]?.title ?? "")}
                    </Label>
                    <Textarea
                      id="reject-notes-modal"
                      value={rejectNotes}
                      onChange={(e) => setRejectNotes(e.target.value)}
                      maxLength={500}
                      rows={2}
                      aria-describedby="reject-notes-help"
                      data-testid="textarea-reject-notes"
                    />
                    <p id="reject-notes-help" className="mt-1 text-xs text-muted-foreground" data-testid="text-reject-notes-help">
                      {guidanceBody(reasonCopy, REASON_KEY, COLLECTIVE_WAVE_C_SEED[REASON_KEY]?.body ?? "")}
                    </p>
                  </div>
                </div>
                {selected.status === "accepted" && rejectArmed && (
                  <p id="reject-accepted-warning" role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-2 text-xs text-rose-700" data-testid="text-reject-accepted-warning">
                    {hasPresentationFees(selected)
                      ? <>This application is accepted.{selected.publication === "listed" ? " This removes the company's listing." : ""}{selected.fees?.administrative?.state === "due" ? " Rejecting it closes the pending administrative fee on this page; if the provider does not confirm the cancellation, an earlier payment may still arrive and will be flagged for refund." : ""} Press Confirm rejection to proceed.</>
                      : "This application is accepted. Rejecting it revokes the person's Collective membership and directory listing immediately. Press Confirm rejection to proceed."}
                  </p>
                )}
                <DialogFooter className="flex gap-2">
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    disabled={approveMutation.isPending}
                    onClick={() => approveMutation.mutate(selected.id)}
                    data-testid="button-approve"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                    {approveMutation.isPending ? "Approving…" : approveLabel(selected)}
                  </Button>
                  {/* W3 fold (Review B 5b) — rejecting an ACCEPTED application revokes the membership;
                      the first click arms the button and states the consequence, the second rejects. */}
                  {selected.status === "accepted" && !rejectArmed ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setRejectArmed(true)}
                      data-testid="button-reject"
                    >
                      <XCircle className="h-3.5 w-3.5 mr-1" />
                      Reject
                    </Button>
                  ) : (
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={rejectMutation.isPending}
                    onClick={() => rejectMutation.mutate({ id: selected.id, reason: rejectNotes })}
                    aria-describedby={selected.status === "accepted" ? "reject-accepted-warning" : undefined}
                    data-testid="button-reject"
                  >
                    <XCircle className="h-3.5 w-3.5 mr-1" />
                    {rejectMutation.isPending ? "Rejecting…" : selected.status === "accepted" ? "Confirm rejection" : "Reject"}
                  </Button>
                  )}
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>
      </PageBody>
    </>
  );
}

/** Collective registration W3 (3.1) — the accreditation statement, as the server parsed and checked it.
    W3 fold — a declaration is shown from its ROW; a statement whose row is missing, foreign or
    unreadable is shown as the applicant's claim; a profile reference shows the status the applicant's
    screen named AND the current compliance read, never "verified at application". */
function AccreditationFactView({ fact, jurisdiction }: { fact: AdminAccreditationFact | undefined; jurisdiction?: string }) {
  const jName = (code: string | null | undefined) => (code ? (ACCREDITATION_JURISDICTIONS_V0_3.find((x) => x.code === code)?.name ?? code) : null);
  if (!fact || fact.kind === "none") {
    return <p className="text-sm mt-1 text-muted-foreground" data-testid="text-accreditation-none">No accreditation statement on this application{jurisdiction ? ` (jurisdiction given: ${jName(jurisdiction)})` : ""}.</p>;
  }
  if (fact.kind === "profile") {
    const word = (x: string | null) => (x ? x.replace(/_/g, " ") : null);
    return (
      <div className="text-sm mt-1 space-y-0.5" data-testid="text-accreditation-profile">
        <div>Stated by the applicant: accreditation status <strong>{word(fact.claimedStatus)}</strong> on their Capavate profile{jurisdiction ? `; jurisdiction ${jName(jurisdiction)}` : ""}.</div>
        <div className="text-xs" data-testid="text-accreditation-profile-current">
          {fact.currentStatus
            ? <>Current compliance read: <strong>{word(fact.currentStatus)}</strong>{fact.currentSource === "declaration" ? " (from a signed self-certification)" : fact.currentSource === "profile" ? " (from the compliance profile)" : fact.currentSource === "none" ? " (nothing on record)" : ""}.</>
            : <span className="text-amber-700">{fact.note ?? "Current compliance status could not be read."}</span>}
        </div>
      </div>
    );
  }
  if (fact.kind === "statement") {
    return <p className="text-sm mt-1 whitespace-pre-wrap" data-testid="text-accreditation-statement">{fact.text}{jurisdiction ? <span className="text-xs text-muted-foreground"> · jurisdiction {jName(jurisdiction)}</span> : null}</p>;
  }
  if (fact.kind === "declaration_unverified") {
    return (
      <div className="text-sm mt-1 space-y-0.5" data-testid="text-accreditation-declaration">
        <div>
          Stated by the applicant: self-certification <strong>{fact.claimed.clauseVersion}</strong> signed {fmtDate(fact.claimed.signedAt)}
          {fact.claimed.jurisdiction ? ` under ${jName(fact.claimed.jurisdiction)}` : ""} · <span className="text-amber-700" data-testid="text-accreditation-currency">could not be checked</span>
        </div>
        <div className="text-xs text-rose-700">Declaration {fact.declarationId} · {fact.note}</div>
      </div>
    );
  }
  const currentWord = fact.current === true ? "current" : fact.current === false ? "no longer current" : "could not be checked";
  const tone = fact.current === true ? "text-emerald-700" : fact.current === false ? "text-rose-700" : "text-amber-700";
  return (
    <div className="text-sm mt-1 space-y-0.5" data-testid="text-accreditation-declaration">
      <div>
        Self-certification <strong>{fact.clauseVersion}</strong> signed {fmtDate(fact.signedAt)}
        {fact.jurisdiction ? ` under ${jName(fact.jurisdiction)}` : ""} · <span className={tone} data-testid="text-accreditation-currency">{currentWord}</span>
        {fact.validUntil ? <span className="text-muted-foreground"> (valid until {fmtDate(fact.validUntil)})</span> : null}
      </div>
      <div className="text-xs text-muted-foreground">Declaration {fact.declarationId} (values from the signed record){fact.note ? ` · ${fact.note}` : ""}</div>
      {fact.statementMismatch && (
        <div className="text-xs text-amber-700" data-testid="text-accreditation-mismatch">The applicant's statement text differs from the signed record; the record is shown.</div>
      )}
      {fact.newerDeclarationId && (
        <div className="text-xs text-muted-foreground" data-testid="text-accreditation-newer">A newer self-certification is on file for this account ({fact.newerDeclarationId}).</div>
      )}
    </div>
  );
}
