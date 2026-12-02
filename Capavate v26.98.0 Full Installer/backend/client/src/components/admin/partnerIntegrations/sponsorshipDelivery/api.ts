/**
 * Partner API hub · Wave 2 · Group C — the admin JSON shapes of W2_INTERFACES section 4 (plans,
 * sponsorships, receivables, webhook destinations, deliveries), the stored words each list is
 * filtered by, and the few helpers the five Wave 2 admin surfaces share. Nothing here keeps a
 * response, and nothing here adds two amounts together.
 */
import { ApiError } from "@/lib/queryClient";
import { formatMinorOrUnavailable } from "@/lib/moneyDisplay";
import { PATHS } from "../api";
import { storedPart, type AdminCopy } from "../copy";

/** The stored words a list is filtered by or a form offers (migration 0307). */
export const INVOICE_POLICIES = ["monthly_arrears", "annual_advance"] as const;
export const SPONSORSHIP_STATES = ["pending_acceptance", "active", "held", "ended", "revoked"] as const;
export const DELIVERY_STATES = ["queued", "delivering", "delivered", "dead_letter"] as const;

export interface SponsorshipCounts { pending: number; active: number; held: number; ended: number; revoked: number }

export interface PlanVersion {
  id: string;
  planCode: string;
  displayName: string;
  version: number;
  status: string;
  accessProfile: string;
  sponsoredTermMonths: number;
  wholesaleMinor: number | null;
  currency: string | null;
  intentionalZeroReason: string | null;
  invoicePolicy: string | null;
  postTermShareMode: string;
  claimWindowDays: number | null;
  consentGuidanceId: string | null;
  consentVersion: number | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  supersedesId: string | null;
  createdAt: string;
  activatedAt: string | null;
  retiredAt: string | null;
  retireReason: string | null;
  sponsorships: SponsorshipCounts | null;
}

export interface SponsorshipRow {
  id: string;
  companyId: string;
  companyName: string | null;
  externalRef: string | null;
  planCode: string;
  planVersion: number | null;
  state: string;
  holdReason: string | null;
  startsAt: string | null;
  endsAt: string | null;
  wholesaleMinor: number | null;
  currency: string | null;
  acceptedAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  createdAt: string;
}

export interface ObligationRow {
  id: string;
  companyId: string;
  companyName: string | null;
  externalRef: string | null;
  planCode: string;
  amountMinor: number | null;
  currency: string;
  state: string;
  serviceStartAt: string | null;
  serviceEndAt: string | null;
  recordedAt: string | null;
  invoiceReference: string | null;
  invoicedAt: string | null;
  paidReference: string | null;
  paidAt: string | null;
  writtenOffReason: string | null;
  writtenOffAt: string | null;
}

export interface CurrencyGroup {
  currency: string;
  counts: { pending: number; invoiced: number; paid: number; writtenOff: number } | null;
  totals: { pendingMinor: number; invoicedMinor: number; paidMinor: number; writtenOffMinor: number } | null;
  items: ObligationRow[];
}

export interface WebhookLastTest {
  outcome: "in_progress" | "delivered" | "failed";
  signingVersion: number;
  requestedAt: string;
  finishedAt: string | null;
  httpStatus: number | null;
  errorCode: string | null;
}

export interface WebhookRow {
  id: string;
  url: string;
  status: string;
  subscribedEvents: string[];
  activeSigningVersion: number | null;
  pendingSigningVersion: number | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string | null;
  deliveries: { queued: number; delivering: number; delivered: number; deadLetter: number } | null;
  lastTest?: WebhookLastTest | null;
}

export interface DeliveryRow {
  id: string;
  eventId: string;
  eventType: string;
  endpointId: string;
  status: string;
  attempts: number | null;
  nextRetryAt: string | null;
  lastHttpStatus: number | null;
  lastErrorCode: string | null;
  deliveredAt: string | null;
  replayedFromId: string | null;
  createdAt: string;
  updatedAt: string | null;
}

/** The currency groups of the receivables answer, or null when the answer is not that shape. */
export function asCurrencyGroups(data: unknown): CurrencyGroup[] | null {
  if (!data || typeof data !== "object") return null;
  const groups = (data as { currencies?: unknown }).currencies;
  if (!Array.isArray(groups)) return null;
  return groups.filter((g): g is CurrencyGroup => !!g && typeof g === "object" && typeof (g as CurrencyGroup).currency === "string" && Array.isArray((g as CurrencyGroup).items));
}

/** One instalment of a receivable (WN_INTERFACES N-1 to N-3): the part of it the partner is invoiced for, for one period. */
export interface InstalmentRow {
  id: string;
  obligationId: string;
  sequence: number;
  of: number;
  amountMinor: number | null;
  currency: string;
  serviceFrom: string | null;
  serviceTo: string | null;
  dueAt: string | null;
  /** Why the instalment has this period and due instant: `monthly_arrears`, `annual_advance`, `policy_missing`, `amount_below_months`, `whole_term_at_install`. */
  scheduleBasis: string;
  state: string;
  invoiceReference: string | null;
  invoicedAt: string | null;
  paidReference: string | null;
  paidAt: string | null;
  writtenOffReason: string | null;
  writtenOffAt: string | null;
}

/** The closing figures of a receivable whose instalments ended partly paid and partly written off, in its own currency. */
export interface DerivedLabel {
  currency: string;
  paidMinor: number;
  writtenOffMinor: number;
}

export interface InstalmentDetail {
  instalments: InstalmentRow[];
  derivedLabel: DerivedLabel | null;
}

/**
 * The instalments and closing figures of every receivable in the `?include=instalments` answer, by receivable id,
 * or null when the answer is not that shape. Only what the server sent is kept; nothing is computed here.
 */
export function asInstalmentDetails(data: unknown): Map<string, InstalmentDetail> | null {
  const groups = asCurrencyGroups(data);
  if (!groups) return null;
  const out = new Map<string, InstalmentDetail>();
  for (const g of groups) {
    for (const item of g.items as unknown[]) {
      if (!item || typeof item !== "object") continue;
      const o = item as { id?: unknown; instalments?: unknown; derivedLabel?: unknown };
      if (typeof o.id !== "string" || !Array.isArray(o.instalments)) continue;
      const instalments = o.instalments.filter(
        (i): i is InstalmentRow => !!i && typeof i === "object" && typeof (i as InstalmentRow).id === "string" && (i as InstalmentRow).currency === g.currency,
      );
      const d = o.derivedLabel as DerivedLabel | null | undefined;
      const derivedLabel = d && typeof d === "object" && d.currency === g.currency && typeof d.paidMinor === "number" && typeof d.writtenOffMinor === "number" ? d : null;
      out.set(o.id, { instalments, derivedLabel });
    }
  }
  return out;
}

/** The instalment reads and changes of the Receivables tab, under one integration's admin base path. */
export const INSTALMENT_PATHS = {
  receivablesWithInstalments: (base: string) => `${base}/receivables?include=instalments`,
  instalmentsCsv: (base: string) => `${base}/instalments.csv`,
  instalmentAction: (base: string, instalmentId: string, kind: "invoiced" | "paid" | "write-off") =>
    `${base}/instalments/${encodeURIComponent(instalmentId)}/${kind}`,
} as const;

export const W2_PATHS = {
  plans: (integrationId: string) => `${PATHS.integration(integrationId)}/plans`,
  /** The approved founder record of the sponsorship consent, through the admin guidance list (the pattern of `PATHS.notices`). */
  consentRecord: "/api/admin/guidance?key=partner_intake.consent.sponsorship&status=approved&audience=founder",
  guidancePage: "/admin/guidance",
} as const;

/** One amount in its own currency, through the exponent-aware formatter; a missing amount or currency reads "Not available". */
export function moneyText(c: AdminCopy, minor: number | null | undefined, currency: string | null | undefined): string {
  return formatMinorOrUnavailable(minor, currency, { placeholder: c.b("common.not_available") });
}

/** The option label of a stored word: the body of its record, or the word as stored when it has none. */
export function storedOption(c: AdminCopy, prefix: string, stored: string): string {
  const key = `${prefix}${storedPart(stored)}`;
  return c.has(key) ? c.b(key) : stored;
}

/** The value of one string field of a refusal's payload, or null. Used for the class of a refused address. */
export function refusalField(err: unknown, field: string): string | null {
  const payload = err instanceof ApiError ? err.payload : null;
  const value = payload && typeof payload === "object" ? (payload as Record<string, unknown>)[field] : null;
  return typeof value === "string" && value !== "" ? value : null;
}
