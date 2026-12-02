/**
 * Collective registration W2 (2.2) — one way to say a membership price.
 *
 * Every figure comes from the server (`GET /api/collective/member-tier`,
 * `applicant/me`, the admin list); this module only puts words around it.
 * Period words follow the package interval the server reports.
 */
import { currencyExponent } from "@/lib/currency";

export type MembershipBillingPeriod = "yearly" | "annual" | "monthly" | "month" | "quarterly" | "quarter" | "one_time" | string;

export function membershipPeriodWord(period: MembershipBillingPeriod | null | undefined): string {
  switch ((period ?? "").toLowerCase()) {
    case "yearly":
    case "annual":
    case "year":
      return "per year";
    case "monthly":
    case "month":
      return "per month";
    case "quarterly":
    case "quarter":
      return "per quarter";
    case "one_time":
    case "one-time":
      return "one-time";
    default:
      return period ? `per ${period}` : "";
  }
}

/** Minor units → "USD 300.00", using the currency's ISO 4217 exponent (JPY 0, KWD 3), the
 *  same rule as the rest of the platform (`client/src/lib/currency.ts`). */
export function formatMembershipAmount(amountMinor: number, currency: string): string {
  const code = (currency || "").toUpperCase();
  const exp = currencyExponent(code);
  const major = amountMinor / Math.pow(10, exp);
  return `${code} ${major.toLocaleString(undefined, { minimumFractionDigits: exp, maximumFractionDigits: exp })}`;
}

/** "USD 300.00 per year" */
export function formatMembershipPrice(amountMinor: number, currency: string, period: MembershipBillingPeriod | null | undefined): string {
  const word = membershipPeriodWord(period);
  return word ? `${formatMembershipAmount(amountMinor, currency)} ${word}` : formatMembershipAmount(amountMinor, currency);
}

/** The shape `GET /api/collective/member-tier[?category=]` answers. */
export type MemberTierRead = {
  slug?: string;
  amountMinor: number | null;
  currency: string | null;
  billingPeriod: string | null;
  fromDb?: boolean;
  source?: "admin" | "unconfigured" | string;
  memberCategory?: string;
  categoryLabel?: string;
  code?: string;
  message?: string;
  packageId?: string;
};

export function memberTierIsConfigured(read: MemberTierRead | null | undefined): read is MemberTierRead & { amountMinor: number; currency: string } {
  return !!read && typeof read.amountMinor === "number" && read.amountMinor > 0 && typeof read.currency === "string" && read.currency.length > 0 && read.source !== "unconfigured";
}
