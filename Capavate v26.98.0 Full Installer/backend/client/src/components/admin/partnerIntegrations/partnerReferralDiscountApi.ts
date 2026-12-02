/**
 * Intake partner referral discount admin helpers (WN_INTERFACES v1.2, N-9, A-WN-8).
 *
 * Route builders, defensive response parsers and founder pricing-model option helpers for the
 * referral discount card on the intake partner detail screen (`PartnerDetail.tsx`).
 */
import { formatMinor } from "@/lib/currency";
import { formatFractionAsPercent } from "@/lib/percentDisplay";
import { ADMIN_COPY_PREFIX, type AdminCopy } from "./copy";
import { PATHS } from "./api";

export type ReferralDiscountKind = "percent" | "flat_minor";

export interface PartnerReferralBindingAdminItem {
  id: string;
  pricingModelId: string;
  modelName: string | null;
  currency: string | null;
  code: string;
  kind: string | null;
  amount: number | null;
  usable: boolean;
  usableReason: string | null;
  createdAt: string;
  createdBy: string;
  reason: string;
}

export interface PartnerReferralHistoryItem {
  id: string;
  pricingModelId: string;
  modelName: string | null;
  currency: string | null;
  code: string;
  kind: string | null;
  amount: number | null;
  createdAt: string;
  createdBy: string;
  reason: string;
  closedAt: string;
  closedBy: string;
  closedReason: string;
}

export interface PartnerReferralDiscountAdminView {
  binding: PartnerReferralBindingAdminItem | null;
  history: PartnerReferralHistoryItem[];
}

export interface FounderDiscountCodeOption {
  code: string;
  kind: ReferralDiscountKind;
  value: number;
  currency: string | null;
  benefitLabel: string;
}

export interface FounderPricingModelOption {
  id: string;
  name: string;
  slug: string;
  currency: string | null;
  codes: FounderDiscountCodeOption[];
}

export const FOUNDER_PRICING_MODELS_PATH = "/api/admin/pricing-models?productLine=founder";

export function partnerReferralDiscountPath(partnerId: string): string {
  return `${PATHS.partner(partnerId)}/referral-discount`;
}

export function partnerReferralDiscountClosePath(partnerId: string): string {
  return `${PATHS.partner(partnerId)}/referral-discount/close`;
}

export const REFERRAL_ADMIN_SHORT_KEYS = [
  "referral.what_it_is",
  "referral.bound_code_unusable",
  "referral.none",
  "referral.bind",
  "referral.replace",
  "referral.close",
  "referral.model",
  "referral.model_choose",
  "referral.code",
  "referral.code_choose",
  "referral.no_usable_codes",
  "referral.form_incomplete",
  "referral.benefit",
  "referral.bound_at",
  "referral.bound_by",
  "referral.history",
  "referral.history_empty",
  "referral.closed_at",
  "referral.state_active",
  "referral.state_closed",
  "refusal.referral_code_not_usable",
  "refusal.referral_model_not_founder",
  "refusal.referral_binding_none",
] as const;

export const REFERRAL_ADMIN_GUIDANCE_KEYS: readonly string[] = REFERRAL_ADMIN_SHORT_KEYS.map(
  (k) => ADMIN_COPY_PREFIX + k,
);

export function mergeAdminCopy(base: AdminCopy, extra: AdminCopy): AdminCopy {
  return {
    t: (key, vars) => extra.t(key, vars) || base.t(key, vars),
    b: (key, vars) => extra.b(key, vars) || base.b(key, vars),
    has: (key) => extra.has(key) || base.has(key),
  };
}

function isThreeLetterCurrency(value: unknown): value is string {
  return typeof value === "string" && /^[A-Z]{3}$/.test(value);
}

export function formatCodeOptionLabel(opt: FounderDiscountCodeOption): string {
  return `${opt.code}: ${opt.benefitLabel}`;
}

export function formatReferralBenefit(
  kind: string | null,
  amount: number | null,
  currency: string | null,
): string | null {
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) return null;
  if (kind === "percent") {
    return formatFractionAsPercent(amount);
  }
  if (kind === "flat_minor" && isThreeLetterCurrency(currency)) {
    return formatMinor(amount, currency, { locale: "en-US", currencyDisplay: "code" });
  }
  return null;
}

function asActiveBinding(raw: unknown): PartnerReferralBindingAdminItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    typeof r.pricingModelId !== "string" ||
    typeof r.code !== "string" ||
    typeof r.usable !== "boolean" ||
    typeof r.createdAt !== "string" ||
    typeof r.createdBy !== "string" ||
    typeof r.reason !== "string"
  ) {
    return null;
  }
  return {
    id: r.id,
    pricingModelId: r.pricingModelId,
    modelName: typeof r.modelName === "string" ? r.modelName : null,
    currency: isThreeLetterCurrency(r.currency) ? r.currency : null,
    code: r.code,
    kind: typeof r.kind === "string" ? r.kind : null,
    amount: typeof r.amount === "number" ? r.amount : null,
    usable: r.usable,
    usableReason: typeof r.usableReason === "string" ? r.usableReason : null,
    createdAt: r.createdAt,
    createdBy: r.createdBy,
    reason: r.reason,
  };
}

function asHistoryBinding(raw: unknown): PartnerReferralHistoryItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    typeof r.pricingModelId !== "string" ||
    typeof r.code !== "string" ||
    typeof r.createdAt !== "string" ||
    typeof r.createdBy !== "string" ||
    typeof r.reason !== "string" ||
    typeof r.closedAt !== "string" ||
    typeof r.closedBy !== "string" ||
    typeof r.closedReason !== "string"
  ) {
    return null;
  }
  return {
    id: r.id,
    pricingModelId: r.pricingModelId,
    modelName: typeof r.modelName === "string" ? r.modelName : null,
    currency: isThreeLetterCurrency(r.currency) ? r.currency : null,
    code: r.code,
    kind: typeof r.kind === "string" ? r.kind : null,
    amount: typeof r.amount === "number" ? r.amount : null,
    createdAt: r.createdAt,
    createdBy: r.createdBy,
    reason: r.reason,
    closedAt: r.closedAt,
    closedBy: r.closedBy,
    closedReason: r.closedReason,
  };
}

export function asReferralDiscountView(raw: unknown): PartnerReferralDiscountAdminView | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.history)) return null;
  const binding = r.binding === null ? null : asActiveBinding(r.binding);
  if (r.binding !== null && !binding) return null;
  const history: PartnerReferralHistoryItem[] = [];
  for (const item of r.history) {
    const parsed = asHistoryBinding(item);
    if (!parsed) return null;
    history.push(parsed);
  }
  return { binding, history };
}

export function usableFounderModels(
  raw: unknown,
  nowMs: number = Date.now(),
): FounderPricingModelOption[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { models?: unknown }).models)
      ? (raw as { models: unknown[] }).models
      : [];

  const todayUtc = new Date(nowMs).toISOString().slice(0, 10);
  const out: FounderPricingModelOption[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const m = item as Record<string, unknown>;
    if (typeof m.id !== "string" || typeof m.name !== "string") continue;
    if (m.productLine !== undefined && m.productLine !== "founder") continue;
    if (m.status !== undefined && m.status !== "live") continue;
    const modelCurrency = isThreeLetterCurrency(m.currency) ? m.currency : null;
    const rawCodes = Array.isArray(m.discountCodes) ? m.discountCodes : [];
    const codes: FounderDiscountCodeOption[] = [];

    for (const c of rawCodes) {
      if (!c || typeof c !== "object") continue;
      const entry = c as Record<string, unknown>;
      if (typeof entry.code !== "string" || !entry.code.trim()) continue;
      if (entry.active === false) continue;
      if (entry.kind !== "percent" && entry.kind !== "flat_minor") continue;
      const rawAmount = typeof entry.amount === "number" ? entry.amount : entry.value;
      if (typeof rawAmount !== "number" || !Number.isFinite(rawAmount) || rawAmount <= 0) continue;

      if (typeof entry.expiresOn === "string" && entry.expiresOn.trim()) {
        if (todayUtc > entry.expiresOn.trim().slice(0, 10)) continue;
      }
      if (typeof entry.validFrom === "string" && entry.validFrom.trim()) {
        const fromMs = Date.parse(entry.validFrom);
        if (Number.isFinite(fromMs) && nowMs < fromMs) continue;
      }
      if (typeof entry.validTo === "string" && entry.validTo.trim()) {
        const toMs = Date.parse(entry.validTo);
        if (Number.isFinite(toMs) && nowMs > toMs) continue;
      }
      if (typeof entry.remaining === "number" && entry.remaining <= 0) continue;
      const maxRedemptions =
        typeof entry.maxRedemptions === "number" ? entry.maxRedemptions : null;
      const usesCount =
        typeof entry.usesCount === "number"
          ? entry.usesCount
          : typeof entry.redemptionCount === "number"
            ? entry.redemptionCount
            : 0;
      const reservedCount = typeof entry.reservedCount === "number" ? entry.reservedCount : 0;
      if (maxRedemptions !== null && usesCount + reservedCount >= maxRedemptions) continue;

      const resolvedCurrency = isThreeLetterCurrency(entry.currency)
        ? entry.currency
        : modelCurrency;
      const benefitLabel = formatReferralBenefit(entry.kind, rawAmount, resolvedCurrency);
      if (!benefitLabel) continue;

      codes.push({
        code: entry.code.trim().toUpperCase(),
        kind: entry.kind,
        value: rawAmount,
        currency: entry.kind === "flat_minor" ? resolvedCurrency : null,
        benefitLabel,
      });
    }

    out.push({
      id: m.id,
      name: m.name,
      slug: typeof m.slug === "string" ? m.slug : m.id,
      currency: modelCurrency,
      codes,
    });
  }
  return out;
}
