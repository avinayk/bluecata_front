/** C1E: presentation proof for numeric round terms; not a money/ownership writer. */
import { readRoundCurrency } from "@shared/roundCurrencyOnRecordView";
import { ROUND_TARGET_IS_A_GOAL_SHORT } from "@shared/raiseTargetWording";

export type Reason =
  | "amount_absent" | "amount_invalid" | "currency_absent"
  | "currency_unsupported" | "currency_capability_unavailable"
  | "precision_unproved" | "target_zero_ambiguous";
export type AmountVerdict =
  | { kind: "recorded"; value: number; text: string; code: string }
  | { kind: "refused"; reason: Reason; code: string | null; text: string };
export type CurrencyVerdict = { code: string | null; reason: Reason | null; exponent: number | null };
export type DateVerdict = { day: string; attribution: string } | null;
export type RoundTerms = {
  id: string; name: string; state?: unknown; closeDate?: unknown;
  archivedAt?: unknown; preMoney?: unknown; postMoney?: unknown;
  targetAmount?: unknown; currency?: unknown;
};
export type RoundVerdict = {
  id: string; name: string; state: string; archived: boolean;
  date: DateVerdict; currency: CurrencyVerdict;
  pre: AmountVerdict; post: AmountVerdict; target: AmountVerdict;
};

export function recordedDate(raw: unknown): DateVerdict {
  if (typeof raw !== "string") return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const stamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(raw);
  if (!dateOnly && !stamp) return null;
  const day = raw.slice(0, 10);
  const year = Number(day.slice(0, 4));
  if (year < 1 || year > 9999) return null;
  const parsed = new Date(`${day}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) return null;
  if (stamp) {
    const time = new Date(raw);
    if (!Number.isFinite(time.getTime()) || time.toISOString() !== raw) return null;
  }
  return { day, attribution: stamp ? `${raw} UTC` : day };
}

function currencyCode(raw: unknown): CurrencyVerdict {
  const view = readRoundCurrency(raw);
  if (!view.canDenominate || !view.currency) {
    return { code: null, reason: raw == null || raw === "" ? "currency_absent" : "currency_unsupported", exponent: null };
  }
  const code = view.currency;
  try {
    if (typeof Intl.supportedValuesOf !== "function") throw new Error("currency capability missing");
    if (!Intl.supportedValuesOf("currency").includes(code)) return { code, reason: "currency_unsupported", exponent: null };
    const options = new Intl.NumberFormat("en-US", { style: "currency", currency: code }).resolvedOptions();
    const e = options.maximumFractionDigits;
    if (!Number.isInteger(e) || e < 0 || e > 4 || options.minimumFractionDigits !== e)
      return { code, reason: "currency_capability_unavailable", exponent: null };
    return { code, reason: null, exponent: e };
  } catch {
    return { code, reason: "currency_capability_unavailable", exponent: null };
  }
}

export function reasonText(reason: Reason): string {
  switch (reason) {
    case "amount_absent": return "not on record";
    case "amount_invalid": return "amount invalid";
    case "currency_absent": return "currency not on record";
    case "currency_unsupported": return "currency unsupported";
    case "currency_capability_unavailable": return "currency validation unavailable";
    case "precision_unproved": return "precision unproved";
    case "target_zero_ambiguous": return "zero may represent an absent target";
  }
}
function refusal(field: "Pre-money" | "Post-money" | "Round target", reason: Reason, code: string | null): AmountVerdict {
  const base = reason === "amount_absent" ? `${field} not on record` : `${field} unavailable: ${reasonText(reason)}`;
  return { kind: "refused", reason, code,
    text: field === "Round target" ? `${base} — ${ROUND_TARGET_IS_A_GOAL_SHORT}` : base };
}

export function readAmount(raw: unknown, currency: unknown, field: "Pre-money" | "Post-money" | "Round target"): AmountVerdict {
  return readAmountWithCurrency(raw, currencyCode(currency), field);
}

function readAmountWithCurrency(raw: unknown, c: CurrencyVerdict, field: "Pre-money" | "Post-money" | "Round target"): AmountVerdict {
  const provenCode = c.reason === null ? c.code : null;
  if (raw === null || raw === undefined) return refusal(field, "amount_absent", provenCode);
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0 || Object.is(raw, -0))
    return refusal(field, "amount_invalid", provenCode);
  if (c.reason || c.exponent === null || !c.code) return refusal(field, c.reason ?? "currency_capability_unavailable", null);
  if (field === "Round target" && raw === 0) return refusal(field, "target_zero_ambiguous", provenCode);
  const decimal = String(raw);
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(decimal)) return refusal(field, "precision_unproved", provenCode);
  const [whole, fraction = ""] = decimal.split(".");
  const coefficient = `${whole}${fraction}`.replace(/^0+/, "") || "0";
  if (coefficient.length > 15 || fraction.length > c.exponent) return refusal(field, "precision_unproved", provenCode);
  const minor = BigInt(whole) * 10n ** BigInt(c.exponent) + BigInt((fraction + "0".repeat(c.exponent)).slice(0, c.exponent) || "0");
  const divisor = 10n ** BigInt(c.exponent);
  const text = c.exponent
    ? `${minor / divisor}.${String(minor % divisor).padStart(c.exponent, "0")}`
    : String(minor);
  return { kind: "recorded", value: raw, code: c.code, text: `${c.code} ${text}` };
}

export function readRoundTerms(round: RoundTerms): RoundVerdict {
  const state = typeof round.state === "string" && round.state.length < 80
    ? round.state.replace(/_/g, " ") : "Round state unavailable";
  const currency = currencyCode(round.currency);
  return {
    id: round.id, name: typeof round.name === "string" ? round.name : "Round name unavailable", state,
    archived: typeof round.archivedAt === "string" && round.archivedAt.length > 0,
    date: recordedDate(round.closeDate),
    currency,
    pre: readAmountWithCurrency(round.preMoney, currency, "Pre-money"),
    post: readAmountWithCurrency(round.postMoney, currency, "Post-money"),
    target: readAmountWithCurrency(round.targetAmount, currency, "Round target"),
  };
}

export function latestDated(rows: readonly RoundVerdict[]) {
  const known = rows.filter(r => r.date !== null);
  if (!known.length) return { row: null, reason: "Latest dated round unavailable", excluded: rows.length > 0 };
  const day = known.reduce((v, r) => r.date!.day > v ? r.date!.day : v, known[0].date!.day);
  const ties = known.filter(r => r.date!.day === day);
  return { row: ties.length === 1 ? ties[0] : null,
    reason: ties.length === 1 ? null : "Latest dated round is not unique",
    excluded: known.length !== rows.length };
}

export function stepUp(rows: readonly RoundVerdict[], index: number): { value: number | null; reason: string | null } {
  if (!index) return { value: null, reason: "no comparable prior round" };
  if (rows.some(r => !r.date)) return { value: null, reason: "date unavailable" };
  const current = rows[index], prior = rows[index - 1];
  if (rows.some((r, i) => i !== index && r.date!.day === current.date!.day) ||
      rows.some((r, i) => i !== index - 1 && r.date!.day === prior.date!.day) ||
      prior.date!.day >= current.date!.day) return { value: null, reason: "dates tied or out of order" };
  if (current.pre.kind !== "recorded") return { value: null, reason: current.pre.text };
  if (prior.post.kind !== "recorded") return { value: null, reason: prior.post.text };
  if (current.pre.code !== prior.post.code) return { value: null, reason: "mixed valuation currencies" };
  if (prior.post.value <= 0) return { value: null, reason: "prior post-money not positive" };
  const value = current.pre.value / prior.post.value - 1;
  return Number.isFinite(value) ? { value, reason: null } : { value: null, reason: "precision unproved" };
}

export function plotVerdict(rows: readonly RoundVerdict[], field: "pre" | "post") {
  if (rows.some(r => !r.date)) return { code: null, reason: "date unavailable" };
  const unknown = rows.some(r => r.currency.reason !== null || !r.currency.code);
  const codes = new Set(rows.map(r => r.currency.code).filter((code): code is string => code !== null));
  if (unknown || codes.size > 1) return { code: null, reason: unknown ? "valuation currency unavailable" : "mixed valuation currencies" };
  if (!codes.size) return { code: null, reason: "no recorded valuation points" };
  if (!rows.some((_, index) => comparablePoint(rows, index, field) !== null))
    return { code: null, reason: "no comparable valuation points" };
  return { code: [...codes][0], reason: null };
}

export function comparablePoint(rows: readonly RoundVerdict[], index: number, field: "pre" | "post"): number | null {
  const current = rows[index];
  if (!current.date || current[field].kind !== "recorded" ||
    rows.some((r, i) => i !== index && r.date?.day === current.date!.day)) return null;
  return (current[field] as Extract<AmountVerdict, { kind: "recorded" }>).value;
}
