import { describe, expect, it } from "vitest";
import {
 validateDisplayResponse, associateRows, sourceHolderLabel, sourceTotal, sourceAsOf,
 sourceTermText, rowExportCells, exportCell, rowTotal, displayChronology, totalDisplay,
 AS_OF_ELIGIBILITY_UNVERIFIED, type ProvenSecurity,
} from "../displayTruth";
import {
 MONEY_FIELDS, emptyTerms, recordedMinor, PRIVATE_HOLDER, DISPLAY_UNAVAILABLE,
 type DisplayMoneyV1,
} from "@shared/capTableDisplayTruth";

const headers = new Headers({ "X-CapTable-Display-Truth": "1", "Cache-Control": "no-store" });
function security(id = "s1", extra: Partial<ProvenSecurity> = {}): ProvenSecurity {
 const displayMoney = {
  version: 1, companyId: "co_proof", source: { kind: "base", securityId: id }, scope: "company",
  sourceTerms: { ...emptyTerms(), privacyLabel: "recorded", drag: "recorded", issueDate: "recorded" },
  ...Object.fromEntries(MONEY_FIELDS.map(k => [k, { state: "unrecorded" }])),
  amount: recordedMinor("0", "CAD", 2),
 } as DisplayMoneyV1;
 return {
  id, companyId: "co_proof", holderName: "Private Legal Name", holderType: "investor",
  instrument: "common", series: null, shares: 10, pricePerShare: null,
  investmentAmount: 0, cap: null, discount: null, issuedAt: "2025-01-01",
  investorId: "u_private", drag: false,
  holderVisibility: { screenName: "Visible Screen", screenNameSet: true, visibleToCoMembers: true, visibleToCollectiveNetwork: false },
  displayMoney, ...extra,
 };
}
const engineRow = () => ({ holderName: "Private Legal Name", holderType: "investor", kind: "common", series: null, shares: 10n });
describe("C1C independent wire proof and Basic display association", () => {
 it("strips the sidecar without changing any legacy engine-input field", () => {
  const s = security(), input = structuredClone(s);
  const got = validateDisplayResponse([s], headers, "co_proof", 3);
  const { displayMoney: _p, ...legacy } = input;
  expect(got.rows).toEqual([legacy]);
  expect(got.sources).toEqual([input]);
  expect(s).toEqual(input);
  expect(got.generation).toBe(3);
 });
 it.each([
  new Headers(), new Headers({ "X-CapTable-Display-Truth": "1" }),
  new Headers({ "X-CapTable-Display-Truth": "2", "Cache-Control": "no-store" }),
 ])("requires both proof and cache headers %#", h =>
  expect(() => validateDisplayResponse([security()], h, "co_proof", 0)).toThrow(DISPLAY_UNAVAILABLE));
 it("refuses source/company/duplicate/scope/exponent disagreement as one response", () => {
  const s = security(), other = security("s2");
  for (const rows of [
   [{ ...s, companyId: "foreign" }], [s, s],
   [{ ...s, displayMoney: { ...s.displayMoney, source: { kind: "base", securityId: "foreign" } } }],
   [s, { ...other, displayMoney: { ...other.displayMoney, scope: "self" } }],
   [s, { ...other, displayMoney: { ...other.displayMoney, amount: recordedMinor("0", "CAD", 3) } }],
  ]) expect(() => validateDisplayResponse(rows, headers, "co_proof", 0)).toThrow(DISPLAY_UNAVAILABLE);
 });
 it("keeps complete empty proof distinct from absent/malformed response", () => {
  expect(validateDisplayResponse([], headers, "co_proof", 0).rows).toEqual([]);
  for (const body of [null, {}, { rows: [] }])
   expect(() => validateDisplayResponse(body, headers, "co_proof", 0)).toThrow();
 });
 it("has a genuinely matched privacy-safe positive and recorded false right", () => {
  const s = security(), [d] = associateRows([engineRow()], [s], "basic", "viewer");
  expect(d.state).toBe("matched"); expect(d.source?.id).toBe("s1");
  expect(d.label).toBe("Visible Screen");
  expect(sourceTermText(s, "drag")).toBe("No");
  expect(sourceTermText(s, "rofr")).toBe("Not on record");
  expect(sourceHolderLabel({ ...s, displayMoney: { ...s.displayMoney,
   sourceTerms: { ...s.displayMoney.sourceTerms, privacyLabel: "unproved" } } }, "viewer")).toBe(PRIVATE_HOLDER);
 });
 /* RL2779 W-2 — association is no longer Basic-only. A row the engine carries
    unchanged (same id, kind, key and shares) matches in every view; a
    TRANSFORMED row (a SAFE converted to common, an option-pool row) still never
    certifies, because the kind/share checks refuse it. */
 it.each(["fully_diluted", "as_converted"] as const)("never certifies transformed %s rows", view => {
  const safe = security("safe1", { instrument: "safe", shares: 0 });
  const converted = { ...engineRow(), sourceIds: ["safe1"] };
  expect(associateRows([converted], [safe], view, "viewer")[0]).toEqual({ state: "unproved", label: PRIVATE_HOLDER });
  const pool = { holderName: "Option pool", holderType: "pool", kind: "option", series: null, shares: 10n, sourceIds: ["opt"] };
  expect(associateRows([pool], [security("opt", { instrument: "option" })], view, "viewer")[0].state).toBe("unproved");
  const [d] = associateRows([{ ...engineRow(), sourceIds: ["s1"] }], [security()], view, "viewer");
  expect(d.state).toBe("matched");
 });
 it("requires injectivity both ways and compatible shares/type/kind/series", () => {
  const r = engineRow(), s = security();
  const cases = [
   { rows: [r, r], sources: [s] }, { rows: [r], sources: [s, security("s2")] },
   { rows: [r], sources: [s, s] }, { rows: [{ ...r, shares: 11n }], sources: [s] },
   { rows: [{ ...r, holderType: "founder" }], sources: [s] },
   { rows: [{ ...r, kind: "preferred" }], sources: [s] },
   { rows: [{ ...r, series: "A" }], sources: [s] },
  ];
  for (const c of cases) expect(associateRows(c.rows, c.sources, "basic", "viewer")
   .every(d => d.state === "unproved" && d.source === undefined && d.label === PRIVATE_HOLDER)).toBe(true);
 });
 it("keeps source-private canaries out of refused row export without changing engine fields", () => {
  const s = security("s1", { certificateNumber: "PRIVATE-CERT", sideLetter: "PRIVATE-LETTER" });
  const r = engineRow(), [d] = associateRows([r], [s], "fully_diluted", "viewer");
  const cells = rowExportCells(r, d, "engine-ratio-token", "csv");
  expect(cells).not.toContain("Private Legal Name");
  expect(cells.join("|")).not.toMatch(/PRIVATE-CERT|PRIVATE-LETTER|u_private/);
  expect(cells).toContain(r.shares.toString()); expect(cells.at(-1)).toBe("engine-ratio-token");
  expect(cells[3]).toBe(d.label);
 });
 it("preserves CSV/TSV column counts and known false versus unknown", () => {
  const s = security(), r = engineRow(), [d] = associateRows([r], [s], "basic", "viewer");
  expect(rowExportCells(r, d, "engine-ratio-token", "csv")).toHaveLength(18);
  expect(rowExportCells(r, d, "engine-ratio-token", "tsv")).toHaveLength(15);
  expect(rowExportCells(r, d, "engine-ratio-token", "csv")[12]).toBe("No");
  expect(rowExportCells(r, d, "engine-ratio-token", "csv")[13]).toBe("Not on record");
 });
 it.each(["=cmd()", "+sum()", "-sum()", "@sum()", " \t=cmd()", "\ncmd"])(
  "neutralizes formula-leading text %s before quoting", text => {
   for (const separator of [",", "\t"] as const) expect(exportCell(text, separator).startsWith("\"'")).toBe(true);
  });
 it("quotes delimiters, newlines and embedded quotes in both formats", () => {
  for (const separator of [",", "\t"] as const)
   expect(exportCell("a,\"b\"\tc\nx", separator)).toBe('"a,""b""\tc\nx"');
 });
 it("source totals count IDs, not same-name engine aggregates", () => {
  expect(sourceTotal([security(), security()])).toEqual({ state: "partial", buckets: [] });
  const [d] = associateRows([engineRow()], [security()], "basic", "viewer");
  expect(rowTotal([d, d]).state).toBe("partial");
  expect(sourceTotal([security()]).state).toBe("single");
 });
 it("preserves inherited as-of selection but withholds missing or invalid date proof", () => {
  const missing = security("missing", { issuedAt: null });
  const invalid = security("invalid", { issuedAt: "2025-02-30" });
  const future = security("future", { issuedAt: "2027-01-01" });
  const selected = sourceAsOf([security(), missing, invalid, future], "2026-01-01");
  expect(selected.map(s => s.id)).toEqual(["s1", "missing", "invalid"]);
  expect(selected[0].displayMoney.amount.state).toBe("recorded");
  expect(selected.slice(1).every(s => s.displayMoney.amount.state === "unproved")).toBe(true);
 });
 it.each(["2025-02-30", "not-a-date", null, undefined, 42, {}, []])(
  "accounts for unknown source-date eligibility before lexical exclusion %#", issuedAt => {
   const known = security(), uncertain = security("uncertain", { issuedAt: issuedAt as never });
   uncertain.displayMoney.amount = recordedMinor("987654321", "CAD", 2);
   const original = structuredClone([known, uncertain]);
   const chronology = displayChronology(original, "2026-01-01", "UTC");
   const projection = sourceAsOf(original, chronology.asOf, "UTC");
   // RL2779 W-2 — an unreadable date no longer drops the row lexically: it stays,
   // with every fact withdrawn, and the total says why it is partial.
   expect(projection.map(s => s.id)).toEqual(["s1", "uncertain"]);
   expect(projection[1].displayMoney.amount.state).toBe("unproved");
   expect(chronology).toEqual({ asOf: "2026-01-01", selectedValid: true, unknown: true, timeZone: "UTC" });
   const total = sourceTotal(projection, "amount", chronology);
   expect(total).toEqual({ state: "partial", buckets: [{ code: "CAD", value: recordedMinor("0", "CAD", 2) }] });
   expect(totalDisplay(total, chronology)).toContain(AS_OF_ELIGIBILITY_UNVERIFIED);
   expect(totalDisplay(total, chronology)).not.toContain("9876543.21");
   const displays = projection.map(source => ({ state: "matched" as const, source, label: "test" }));
   expect(rowTotal(displays, chronology)).toEqual(total);
   expect(original).toEqual([known, uncertain]);
  });
 it("retains genuine empty, past, future and exact UTC lexical-boundary positives", () => {
  const asOf = "2026-01-01";
  for (const sources of [[], [security("future", { issuedAt: "2027-01-01" })]]) {
   const chronology = displayChronology(sources, asOf);
   expect(chronology.unknown).toBe(false);
   expect(sourceTotal(sourceAsOf(sources, asOf), "amount", chronology)).toEqual({ state: "empty", buckets: [] });
  }
  const past = security();
  const chronology = displayChronology([past], asOf);
  expect(sourceTotal(sourceAsOf([past], asOf), "amount", chronology).state).toBe("single");
  // RL2779 W-2 — calendar-day policy: a same-day timestamp is ON the as-of day.
  const sameDay = security("same-day", { issuedAt: "2026-01-01T00:00:00.000Z" });
  expect(sourceAsOf([sameDay], asOf, "UTC").map(s => s.id)).toEqual(["same-day"]);
  expect(sourceAsOf([sameDay], asOf, "UTC")[0].displayMoney.amount.state).toBe("recorded");
  expect(displayChronology([sameDay], asOf, "UTC").unknown).toBe(false);
  // ...and the day is the viewer's: 00:00Z on 1 Jan is still 31 Dec in New York.
  expect(sourceAsOf([sameDay], "2025-12-31", "America/New_York").map(s => s.id)).toEqual(["same-day"]);
  expect(sourceAsOf([sameDay], "2025-12-31", "UTC")).toEqual([]);
 });
 it.each(["", "invalid", "2026-02-30", "2026-01-01T00:00:00.000Z"])(
  "invalid selected calendar as-of refuses completeness and all dated buckets: %s", asOf => {
   for (const sources of [[], [security()]]) {
    const chronology = displayChronology(sources, asOf);
    expect(chronology.selectedValid).toBe(false); expect(chronology.unknown).toBe(true);
    const total = sourceTotal(sourceAsOf(sources, asOf), "amount", chronology);
    expect(total).toEqual({ state: "partial", buckets: [] });
    expect(rowTotal([], chronology)).toEqual(total);
    expect(totalDisplay(total, chronology)).toBe(AS_OF_ELIGIBILITY_UNVERIFIED);
   }
  });
});
