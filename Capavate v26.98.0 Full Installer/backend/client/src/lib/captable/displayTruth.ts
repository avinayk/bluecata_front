/** C1C presentation only. Source proofs never enter engine inputs or action identity. */
import type { ApiSecurity } from "@/lib/engineDemo";
import type { View } from "@capavate/cap-table-engine";
import { resolveCoMemberLabel } from "@/lib/privacy/visibility";
import { resolveHolderLabel } from "@/lib/captable/holderLabel";
import { fmtDate } from "@/lib/format";
import {
  DETAIL_UNPROVED, DISPLAY_UNAVAILABLE, PRIVATE_HOLDER, MONEY_FIELDS, TERM_FIELDS,
  isObject, validDisplayMoney, validCalendarDate, moneyText, sumMoney, totalText, unproved, includedAsOf,
  type DisplayMoneyV1, type MoneyFact, type MoneyField, type MoneyBuckets, type TermField, type SourceKind,
} from "@shared/capTableDisplayTruth";

export type ProvenSecurity = ApiSecurity & { roundName?: string | null; displayMoney: DisplayMoneyV1 };
export type DisplayEnvelope = {
  companyId: string; generation: number;
  /** These exact legacy fields, WITHOUT proof sidecars, are the engine input. */
  rows: ApiSecurity[];
  sources: ProvenSecurity[];
};
const unavailable = (): never => { throw new Error(DISPLAY_UNAVAILABLE); };
export function validateDisplayResponse(
  body: unknown, headers: Pick<Headers, "get">, companyId: string, generation: number,
): DisplayEnvelope {
  if (!companyId || headers.get("X-CapTable-Display-Truth") !== "1" ||
      !headers.get("Cache-Control")?.split(",").some(v => v.trim().toLowerCase() === "no-store") ||
      !Array.isArray(body)) return unavailable();
  const seen = new Set<string>(), exponents = new Map<string, number>();
  let scope: string | undefined;
  for (const row of body) {
    if (!isObject(row) || row.companyId !== companyId || typeof row.id !== "string" || !row.id ||
        seen.has(row.id) || !validDisplayMoney(row.displayMoney, companyId, row.id)) return unavailable();
    seen.add(row.id);
    if (scope !== undefined && scope !== row.displayMoney.scope) return unavailable();
    scope = row.displayMoney.scope;
    for (const field of MONEY_FIELDS) {
      const fact = row.displayMoney[field];
      if (fact.state !== "recorded") continue;
      const prior = exponents.get(fact.currencyCode);
      if (prior !== undefined && prior !== fact.minorUnitExponent) return unavailable();
      exponents.set(fact.currencyCode, fact.minorUnitExponent);
    }
  }
  const sources = body as ProvenSecurity[];
  const rows = sources.map(({ displayMoney: _proof, ...row }) => row as ApiSecurity);
  return { companyId, generation, rows, sources };
}
export function sourceMoney(source: ProvenSecurity | undefined, field: MoneyField = "amount"): MoneyFact {
  return source?.displayMoney[field] ?? unproved();
}
export function sourceTerm(source: ProvenSecurity | undefined, field: TermField): boolean {
  return source?.displayMoney.sourceTerms[field] === "recorded";
}
export function termRefusal(source: ProvenSecurity | undefined, field: TermField): string {
  const state = source?.displayMoney.sourceTerms[field];
  return state === "unrecorded" ? "Not on record" : state === "conflicting" ? "Conflicting records" : DETAIL_UNPROVED;
}
export function sourceTermText(source: ProvenSecurity | undefined, field: TermField): string {
  if (!sourceTerm(source, field)) return termRefusal(source, field);
  const keys: Partial<Record<TermField, keyof ProvenSecurity>> = {
    discountPercent: "discount", interestAprPercent: "interestRate", maturityDate: "maturityDate",
    maturityMonths: "maturityMonths", safeCapType: "safeCapType", expiry: "expiry",
    certificateNumber: "certificateNumber", shareNumberFrom: "shareNumberFrom", shareNumberTo: "shareNumberTo",
    issueDate: "issuedAt", leadInvestorOfRound: "leadInvestorOfRound", drag: "drag", rofr: "rofr",
    coSale: "coSale", proRata: "proRata", sideLetter: "sideLetter", roundName: "roundName",
  };
  const key = keys[field], v = key ? source?.[key] : undefined;
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "string") return v;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return DETAIL_UNPROVED;
}
export const PRIVATE_INVESTOR = "Private Investor";
const isLedger = (kind: SourceKind | undefined) => kind === "priced_ledger" || kind === "unpriced_ledger";
/* RL2780 · W-B — a Formation founder's shares are on the ledger (provenance and
   the share split); its holder label keeps the register path. */
const fromLedger = (kind: SourceKind | undefined) => isLedger(kind) || kind === "founder_formation";
/** RL2779 W-2 — where a row's figures come from, named for the founder. */
export function provenanceLabel(source: ProvenSecurity | undefined): string | null {
  const kind = source?.displayMoney.source.kind;
  return fromLedger(kind) ? "Ledger" : kind === "register" ? "Register" : kind === "base" ? "Legacy record" : null;
}
/** Only a proven same-source privacy object can supply this presentation label. */
export function sourceHolderLabel(source: ProvenSecurity | undefined, viewerId: string): string {
  // RL2779 W-2 — ledger rows: the server ran the sacred resolver for THIS viewer's
  // context. "private" = the resolver returned its placeholder; the label is the
  // placeholder, never a name. A recorded label is the resolver output verbatim.
  if (source && isLedger(source.displayMoney.source.kind)) {
    const state = source.displayMoney.sourceTerms.privacyLabel, identity = source.displayMoney.holderIdentity;
    if (state === "private") return PRIVATE_INVESTOR;
    if (state !== "recorded" || !source.investorId || !identity?.visibility ||
        typeof identity.displayName !== "string") return PRIVATE_HOLDER;
    return resolveHolderLabel(identity.displayName, source.investorId).text;
  }
  if (!sourceTerm(source, "privacyLabel") || !source || !source.investorId || !source.holderVisibility ||
      typeof source.holderName !== "string") return PRIVATE_HOLDER;
  return resolveHolderLabel(resolveCoMemberLabel({
    id: source.investorId, legalName: source.holderName, visibility: source.holderVisibility,
  }, { id: viewerId }), source.investorId).text;
}
type EngineRow = {
  holderName?: string; holderType?: string; kind?: string; series?: string | null; shares: bigint;
  /** RL2779 W-2 — ids of the securities this engine row was built from. */
  sourceIds?: readonly string[];
};
export type RowDisplay = {
  state: "matched" | "unproved"; source?: ProvenSecurity; label: string;
};
const normalize = (value: unknown): string | null =>
  typeof value === "string" ? value.trim().toLowerCase() : value == null ? "" : null;
function key(holder: unknown, kind: unknown, series: unknown, type: unknown): string | null {
  const values = [holder, kind, series, type].map(normalize);
  return values.some(v => v === null) || !values[0] || !values[1] ? null : JSON.stringify(values);
}
/** Bidirectionally injective association; never holder-first.
 *  RL2779 W-2 — a row carrying `sourceIds` (the engine names the securities it was
 *  built from) is matched by that id, in every view; the full key, kind and share
 *  checks still have to agree, so a forged or reused id is refused. A row with no
 *  ids falls back to the original full-key match. Rows built from more than one
 *  security (aggregates) and derived rows (conversions, pool) never match. */
export function associateRows(
  rows: readonly EngineRow[], sources: readonly ProvenSecurity[], _view: View, viewerId: string,
): RowDisplay[] {
  const refused = () => ({ state: "unproved" as const, label: PRIVATE_HOLDER });
  const sourceKeys = sources.map(s => key(s.holderName, s.instrument, s.series, s.holderType));
  const rowKeys = rows.map(r => key(r.holderName, r.kind, r.series, r.holderType));
  const seenIds = new Set<string>();
  if (sources.some(s => { if (seenIds.has(s.id)) return true; seenIds.add(s.id); return false; }))
    return rows.map(refused);
  const hasIds = (r: EngineRow) => r.sourceIds !== undefined;
  // Every id any row claims, counted across rows: a claimed-twice id proves nothing.
  const claims = new Map<string, number>();
  for (const r of rows) if (hasIds(r) && Array.isArray(r.sourceIds))
    for (const id of r.sourceIds) claims.set(String(id), (claims.get(String(id)) ?? 0) + 1);
  const sameSource = (row: EngineRow, index: number, source: ProvenSecurity, i: number): boolean =>
    // Only untransformed issued-share classes; no option/warrant/convertible alias.
    ["common", "preferred"].includes(source.instrument) && source.instrument === row.kind &&
    Number.isSafeInteger(source.shares) && source.shares >= 0 && typeof row.shares === "bigint" &&
    BigInt(source.shares) === row.shares && !!rowKeys[index] && rowKeys[index] === sourceKeys[i];
  const consumed = new Set<string>();
  return rows.map((row, index) => {
    if (hasIds(row)) {
      const ids = row.sourceIds;
      if (!Array.isArray(ids) || ids.length !== 1 || typeof ids[0] !== "string" || !ids[0] ||
          claims.get(ids[0]) !== 1) return refused();
      const i = sources.findIndex(s => s.id === ids[0]);
      if (i < 0 || consumed.has(sources[i].id) || !sameSource(row, index, sources[i], i)) return refused();
      consumed.add(sources[i].id);
      return { state: "matched", source: sources[i], label: sourceHolderLabel(sources[i], viewerId) };
    }
    const k = rowKeys[index];
    if (!k || rowKeys.filter(other => other === k).length !== 1) return refused();
    const matches = sources.map((s, i) => [s, i] as const).filter(([, i]) => sourceKeys[i] === k);
    if (matches.length !== 1) return refused();
    const [source, i] = matches[0];
    if (claims.has(source.id) || consumed.has(source.id) || !sameSource(row, index, source, i)) return refused();
    consumed.add(source.id);
    return { state: "matched", source, label: sourceHolderLabel(source, viewerId) };
  });
}
export const AS_OF_ELIGIBILITY_UNVERIFIED =
  "As-of eligibility is not verified; a complete total or absence claim is unavailable.";
/** Completeness only: never a replacement source projection or action population. */
export type DisplayChronology = { asOf: string; selectedValid: boolean; unknown: boolean; timeZone: string };
/** RL2779 W-2 — calendar-day inclusion in the viewer's zone (shared `includedAsOf`). */
export function displayChronology(
  sources: readonly ProvenSecurity[], asOf: string, timeZone: string = viewerTimeZone(),
): DisplayChronology {
  const selectedValid = validCalendarDate(asOf);
  return { asOf, selectedValid, timeZone,
    unknown: !selectedValid || sources.some(s => includedAsOf(s.issuedAt, asOf, timeZone) === "unknown") };
}
function chronologicallyProven(source: ProvenSecurity, chronology: DisplayChronology): boolean {
  return chronology.selectedValid && includedAsOf(source.issuedAt, chronology.asOf, chronology.timeZone) === "included";
}
/** The viewer's IANA zone; "UTC" only when the runtime cannot name one. */
export function viewerTimeZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
}
function withCompleteness(total: MoneyBuckets, chronology?: DisplayChronology): MoneyBuckets {
  return chronology?.unknown ? { state: "partial", buckets: chronology.selectedValid ? total.buckets : [] } : total;
}
export function sourceTotal(
  sources: readonly ProvenSecurity[], field: MoneyField | readonly MoneyField[] = "amount",
  chronology?: DisplayChronology,
): MoneyBuckets {
  const ids = new Set<string>();
  if (sources.some(s => { if (ids.has(s.id)) return true; ids.add(s.id); return false; }))
    return { state: "partial", buckets: [] };
  const fields: readonly MoneyField[] = typeof field === "string" ? [field] : field;
  const eligible = chronology ? sources.filter(s => chronologicallyProven(s, chronology)) : sources;
  return withCompleteness(sumMoney(eligible.flatMap(s => fields.map(k => sourceMoney(s, k)))), chronology);
}
export function rowTotal(displays: readonly RowDisplay[], chronology?: DisplayChronology): MoneyBuckets {
  const ids = new Set<string>();
  const eligible = chronology ? displays.filter(d => !d.source || chronologicallyProven(d.source, chronology)) : displays;
  return withCompleteness(sumMoney(eligible.map(d => {
    if (!d.source || ids.has(d.source.id)) return unproved();
    ids.add(d.source.id);
    return sourceMoney(d.source);
  })), chronology);
}
export function totalDisplay(total: MoneyBuckets, chronology?: DisplayChronology): string {
  if (chronology?.unknown) {
    const known = chronology.selectedValid ? total.buckets.map(b => moneyText(b.value)).join(" · ") : "";
    return `${AS_OF_ELIGIBILITY_UNVERIFIED}${known ? ` Known partial amounts: ${known}` : ""}`;
  }
  const statement = totalText(total);
  return total.state === "single" || !total.buckets.length ? statement
    : `${statement} · ${total.buckets.map(b => moneyText(b.value)).join(" · ")}`;
}
/** No scalar/private object serialization. Formula defenses precede CSV/TSV quoting. */
export function exportCell(value: string, separator: "," | "\t"): string {
  let text = value;
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  // Quote tabs/newlines and quotes in both formats; never split one field into cells.
  return `"${text.replace(/"/g, '""')}"`;
}
export function rowExportCells(
  row: EngineRow, display: RowDisplay, ownership: string, format: "csv" | "tsv",
): string[] {
  const s = display.source;
  const field = (k: TermField) => sourceTermText(s, k);
  const vested = sourceTerm(s, "vesting") && s?.vesting ? String(s.vesting.percentVested) : termRefusal(s, "vesting");
  const price = unitPriceText(s), invested = moneyText(sourceMoney(s));
  const common = [display.label, typeof row.holderType === "string" ? row.holderType : DETAIL_UNPROVED,
    typeof row.kind === "string" ? row.kind : DETAIL_UNPROVED, typeof row.series === "string" ? row.series : "",
    field("issueDate"), row.shares.toString(), price, invested, vested,
    field("drag"), field("rofr"), field("coSale"), field("proRata")];
  return format === "csv"
    ? [field("certificateNumber"),
      sourceTerm(s, "shareNumberFrom") && sourceTerm(s, "shareNumberTo")
        ? `${field("shareNumberFrom")}–${field("shareNumberTo")}` : DETAIL_UNPROVED,
      field("roundName"), ...common, field("sideLetter"), ownership]
    : [field("certificateNumber"), ...common, ownership];
}
/** RL2779 W-2 — the same predicate as the page's engine filter (`includedAsOf`):
 *  only a holding issued after the as-of day is left out; a holding whose day
 *  cannot be established stays in, with every display fact withdrawn. */
export function sourceAsOf(
  sources: readonly ProvenSecurity[], asOf: string, timeZone: string = viewerTimeZone(),
): ProvenSecurity[] {
  if (!validCalendarDate(asOf)) return [];
  return sources.filter(s => includedAsOf(s.issuedAt, asOf, timeZone) !== "excluded").map(s => {
    if (includedAsOf(s.issuedAt, asOf, timeZone) === "included") return s;
    const displayMoney: DisplayMoneyV1 = { ...s.displayMoney };
    for (const field of MONEY_FIELDS) displayMoney[field] = unproved();
    displayMoney.sourceTerms = Object.fromEntries(TERM_FIELDS.map(k => [k, "unproved"])) as DisplayMoneyV1["sourceTerms"];
    if (displayMoney.unitPrice) displayMoney.unitPrice = { state: "unproved" };
    return { ...s, displayMoney };
  });
}
/** RL2779 W-2 — the price cell: the display-only unit price when the server
 *  checked it, else the MoneyFact text. The stored text is shown verbatim. */
export function unitPriceText(source: ProvenSecurity | undefined): string {
  const unit = source?.displayMoney.unitPrice;
  if (unit?.state === "recorded") return `${unit.currencyCode} ${unit.exact}`;
  return moneyText(sourceMoney(source, "pricePerShare"));
}
/** v26.87.0 formatting — the checked price as shown in the cell: trailing
 *  fractional zeros trimmed to a minimum of two places, never rounded
 *  ("1.000000" -> "1.00", "0.123450" -> "0.12345"). Anything else is the
 *  same text as `unitPriceText`. */
export function unitPriceDisplayText(source: ProvenSecurity | undefined): string {
  const unit = source?.displayMoney.unitPrice;
  if (unit?.state !== "recorded") return unitPriceText(source);
  const m = /^(-?\d+)\.(\d*?)0*$/.exec(unit.exact);
  if (!m) return `${unit.currencyCode} ${unit.exact}`;
  return `${unit.currencyCode} ${m[1]}.${m[2].padEnd(2, "0")}`;
}
/** v26.87.0 formatting — the issue date cell: a recorded calendar date is
 *  printed through `fmtDate`; refusal texts pass through unchanged. */
export function issueDateDisplayText(source: ProvenSecurity | undefined): string {
  const text = sourceTermText(source, "issueDate");
  return validCalendarDate(text) ? fmtDate(text) : text;
}
/** RL2779 W-2 — why an amount total is partial, for the banner; empty = no banner
 *  reason from rows (an aggregate refusal may still withhold the total). */
export function partialReasons(
  included: readonly ProvenSecurity[], chronology: DisplayChronology,
): { unprovenAmounts: number; unknownChronology: number } {
  return {
    unprovenAmounts: included.filter(s => sourceMoney(s).state !== "recorded").length,
    unknownChronology: !chronology.selectedValid ? included.length
      : included.filter(s => includedAsOf(s.issuedAt, chronology.asOf, chronology.timeZone) === "unknown").length,
  };
}
/** RL2779 W-2 — the headline share total, split by where the rows come from.
 *  Ledger = rows matched to a ledger record; Other = everything else (register,
 *  legacy records, derived or unmatched rows). The two always add to the total. */
export function sharesByProvenance(
  rows: readonly { shares: bigint }[], displays: readonly RowDisplay[],
): { ledger: bigint; other: bigint } {
  let ledger = 0n, other = 0n;
  rows.forEach((r, i) => {
    if (fromLedger(displays[i]?.source?.displayMoney.source.kind)) ledger += r.shares; else other += r.shares;
  });
  return { ledger, other };
}
