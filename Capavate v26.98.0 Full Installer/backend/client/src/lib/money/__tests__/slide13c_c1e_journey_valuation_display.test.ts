import { describe, expect, it } from "vitest";
import {
  comparablePoint, latestDated, plotVerdict, readAmount, readRoundTerms,
  recordedDate, stepUp,
} from "../journeyValuationDisplay";

const round = (id: string, closeDate: unknown, preMoney: unknown, postMoney: unknown, currency: unknown = "CAD") =>
  readRoundTerms({ id, name: id, state: "closed", closeDate, preMoney, postMoney, currency, targetAmount: 0 });

describe("C1E strict valuation display — source numeric and chronological facts", () => {
  it("admits real date/calendar and exact writer UTC bytes, but neither offsets nor normalization", () => {
    expect(recordedDate("2024-02-29")?.day).toBe("2024-02-29");
    expect(recordedDate("0001-01-01")?.day).toBe("0001-01-01");
    expect(recordedDate("2026-09-23T23:59:59.123Z")?.attribution).toBe("2026-09-23T23:59:59.123Z UTC");
    for (const bad of ["2023-02-29", "2026-02-30", "0000-01-01", "2026-09-23T23:59:59Z",
      "2026-09-23T23:59:59.123+00:00", "2026-09-23T24:00:00.000Z", " 2026-09-23", "2026-01-01T00:00:00.000Z "]) {
      expect(recordedDate(bad)).toBeNull();
    }
  });
  it("refuses missing/malformed amounts before currency, preserves positive and genuine zero, withholds target zero", () => {
    expect(readAmount(null, null, "Pre-money")).toMatchObject({ kind: "refused", reason: "amount_absent" });
    for (const raw of ["0", {}, -1, -0, Infinity, NaN]) {
      expect(readAmount(raw, "CAD", "Pre-money")).toMatchObject({ kind: "refused", reason: "amount_invalid" });
    }
    expect(readAmount(0, "CAD", "Pre-money")).toMatchObject({ kind: "recorded", text: "CAD 0.00" });
    expect(readAmount(0, "CAD", "Round target")).toMatchObject({ reason: "target_zero_ambiguous" });
    expect(readAmount(123.45, "CAD", "Post-money")).toMatchObject({ text: "CAD 123.45" });
    expect(readAmount(123, "JPY", "Pre-money")).toMatchObject({ text: "JPY 123" });
    expect(readAmount(1.234, "KWD", "Pre-money")).toMatchObject({ text: "KWD 1.234" });
    if (typeof Intl.supportedValuesOf === "function" && Intl.supportedValuesOf("currency").includes("CLF")) {
      expect(readAmount(1.2345, "CLF", "Pre-money")).toMatchObject({ text: "CLF 1.2345" });
    } else {
      expect(readAmount(1.2345, "CLF", "Pre-money")).toMatchObject({ kind: "refused" });
    }
  });
  it("uses supported currency capability and actual default exponent without a USD or 2-digit fallback", () => {
    expect(readAmount(2, null, "Pre-money")).toMatchObject({ reason: "currency_absent" });
    expect(readAmount(2, "ZZZ", "Pre-money")).toMatchObject({ reason: "currency_unsupported" });
    const old = Intl.supportedValuesOf;
    try {
      Object.defineProperty(Intl, "supportedValuesOf", { value: undefined, configurable: true });
      expect(readAmount(2, "CAD", "Pre-money")).toMatchObject({ reason: "currency_capability_unavailable" });
    } finally {
      Object.defineProperty(Intl, "supportedValuesOf", { value: old, configurable: true });
    }
  });
  it("bounds String(number) coefficient digits and fraction domain; does not round or recover input spelling", () => {
    expect(readAmount(12.345, "CAD", "Pre-money")).toMatchObject({ reason: "precision_unproved" });
    expect(readAmount(123456789012345, "JPY", "Pre-money")).toMatchObject({ kind: "recorded" });
    expect(readAmount(1234567890123450, "JPY", "Pre-money")).toMatchObject({ reason: "precision_unproved" });
    expect(readAmount(1e-7, "CAD", "Pre-money")).toMatchObject({ reason: "precision_unproved" });
    expect(readAmount(1.2, "CAD", "Pre-money")).toMatchObject({ text: "CAD 1.20" });
  });
  it("selects unique latest day before money and names excluded or tied timestamps", () => {
    const rows = [round("old", "2026-01-01", 2, 4), round("new", "2026-02-01T10:00:00.000Z", 5, null)];
    expect(latestDated(rows).row?.id).toBe("new");
    expect(latestDated([...rows, round("unknown", "not-date", 7, 9)]).excluded).toBe(true);
    expect(latestDated([...rows, round("tie", "2026-02-01", 8, 9)])).toMatchObject({
      row: null, reason: "Latest dated round is not unique",
    });
    expect(latestDated([round("none", null, 2, 3)]).row).toBeNull();
  });
  it("requires immediately adjacent comparable UTC days and same denomination, never bridges an unknown row", () => {
    const rows = [round("prior", "2026-01-01", 50, 100), round("current", "2026-02-01", 150, 200)];
    expect(stepUp(rows, 1).value).toBe(0.5);
    expect(stepUp([rows[0], round("unknown", null, 2, 3), rows[1]], 2).value).toBeNull();
    expect(stepUp([rows[0], round("tie", "2026-01-01T22:00:00.000Z", 20, 30), rows[1]], 2).value).toBeNull();
    expect(stepUp([rows[0], round("foreign", "2026-02-01", 150, 200, "USD")], 1).reason).toBe("mixed valuation currencies");
    expect(stepUp([round("zero", "2026-01-01", 0, 0), rows[1]], 1).reason).toBe("prior post-money not positive");
    expect(stepUp([rows[0], round("zero", "2026-02-01", 0, 2)], 1).value).toBe(-1);
  });
  it("refuses per-plot unknown date/mixed currency, leaves null gaps and valid independent points", () => {
    const rows = [round("a", "2026-01-01", 100, 200), round("b", "2026-02-01", null, 300)];
    expect(plotVerdict(rows, "pre")).toMatchObject({ code: "CAD", reason: null });
    expect(comparablePoint(rows, 1, "pre")).toBeNull();
    expect(comparablePoint(rows, 1, "post")).toBe(300);
    expect(plotVerdict([...rows, round("c", "2026-03-01", 4, 5, "USD")], "pre").reason).toBe("mixed valuation currencies");
    expect(plotVerdict([...rows, round("undated", null, 4, 5)], "post").reason).toBe("date unavailable");
    expect(comparablePoint([...rows, round("tie", "2026-01-01T00:00:00.000Z", 4, 5)], 0, "pre")).toBeNull();
  });
  it("proves currency independently of absent, malformed and precision-refused amounts", () => {
    const admitted = round("known", "2026-01-01", 10, 20, "CAD");
    const absent = round("absent", "2026-02-01", null, 30, "CAD");
    const malformed = round("malformed", "2026-03-01", "5", 40, "CAD");
    const precision = round("precision", "2026-04-01", 12.345, 50, "CAD");
    for (const r of [absent, malformed, precision]) {
      expect(r.currency).toMatchObject({ code: "CAD", reason: null, exponent: 2 });
      expect(r.pre).toMatchObject({ kind: "refused", code: "CAD" });
    }
    expect(absent.pre.text).toBe("Pre-money not on record");
    expect(malformed.pre.text).toBe("Pre-money unavailable: amount invalid");
    expect(precision.pre.text).toBe("Pre-money unavailable: precision unproved");
    expect(absent.target).toMatchObject({ code: "CAD",
      text: "Round target unavailable: zero may represent an absent target — goal, not a limit" });
    const rows = [admitted, absent, malformed, precision];
    expect(plotVerdict(rows, "pre")).toEqual({ code: "CAD", reason: null });
    expect(rows.map((_, index) => comparablePoint(rows, index, "pre"))).toEqual([10, null, null, null]);
    expect(plotVerdict(rows, "post")).toEqual({ code: "CAD", reason: null });
    expect(round("absent-code", "2026-02-01", null, 3, null).pre).toMatchObject({
      reason: "amount_absent", code: null,
    });
    expect(round("bad-code", "2026-02-01", "5", 3, "ZZZ").pre).toMatchObject({
      reason: "amount_invalid", code: null,
    });
    expect(plotVerdict([admitted, round("unknown", "2026-02-01", null, null, null)], "pre"))
      .toEqual({ code: null, reason: "valuation currency unavailable" });
    expect(plotVerdict([admitted, round("unsupported", "2026-02-01", "bad", null, "ZZZ")], "post"))
      .toEqual({ code: null, reason: "valuation currency unavailable" });
    expect(plotVerdict([admitted, round("different", "2026-02-01", null, null, "USD")], "pre"))
      .toEqual({ code: null, reason: "mixed valuation currencies" });
    expect(plotVerdict([round("only", "2026-01-01", 1, null, "CAD")], "post"))
      .toEqual({ code: null, reason: "no comparable valuation points" });
    expect(plotVerdict([], "post"))
      .toEqual({ code: null, reason: "no recorded valuation points" });
  });
  it("refuses unavailable/throwing membership and unavailable/unequal/invalid exponent capability", () => {
    const membership = Object.getOwnPropertyDescriptor(Intl, "supportedValuesOf");
    const formatter = Object.getOwnPropertyDescriptor(Intl, "NumberFormat");
    const admitted = round("good", "2026-01-01", 1, 2, "USD");
    try {
      Object.defineProperty(Intl, "supportedValuesOf", { configurable: true, value: undefined });
      const missing = round("missing-capability", "2026-01-02", null, 10, "CAD");
      expect(missing.currency.reason).toBe("currency_capability_unavailable");
      expect(plotVerdict([admitted, missing], "pre").reason).toBe("valuation currency unavailable");
      Object.defineProperty(Intl, "supportedValuesOf", {
        configurable: true, value: () => { throw new Error("capability unavailable"); },
      });
      const refused = round("membership", "2026-01-02", null, 10, "CAD");
      expect(refused.currency).toMatchObject({ reason: "currency_capability_unavailable" });
      expect(refused.pre).toMatchObject({ reason: "amount_absent", code: null });
      expect(plotVerdict([admitted, refused], "post").reason)
        .toBe("valuation currency unavailable");
      Object.defineProperty(Intl, "supportedValuesOf", { configurable: true, value: () => ["CAD", "USD"] });
      for (const digits of [
        { minimumFractionDigits: 1, maximumFractionDigits: 2 },
        { minimumFractionDigits: -1, maximumFractionDigits: -1 },
        { minimumFractionDigits: 5, maximumFractionDigits: 5 },
        { minimumFractionDigits: NaN, maximumFractionDigits: NaN },
      ]) {
        Object.defineProperty(Intl, "NumberFormat", {
          configurable: true, value: function () { return { resolvedOptions: () => digits }; },
        });
        expect(round("digits", "2026-01-01", 1, 2, "CAD").currency.reason)
          .toBe("currency_capability_unavailable");
      }
      Object.defineProperty(Intl, "NumberFormat", {
        configurable: true, value: function () { throw new Error("formatter unavailable"); },
      });
      expect(round("throw", "2026-01-01", 1, 2, "CAD").currency.reason)
        .toBe("currency_capability_unavailable");
    } finally {
      if (membership) Object.defineProperty(Intl, "supportedValuesOf", membership);
      else Reflect.deleteProperty(Intl, "supportedValuesOf");
      if (formatter) Object.defineProperty(Intl, "NumberFormat", formatter);
    }
  });
  it("guards valuation-only metadata and explicitly limits non-string date to the pure reader", () => {
    const terms = readRoundTerms({
      id: "malformed", name: {} as unknown as string, state: {}, archivedAt: {},
      closeDate: 123, currency: "CAD", preMoney: 1, postMoney: 2, targetAmount: null,
    });
    expect(terms).toMatchObject({
      name: "Round name unavailable", state: "Round state unavailable", archived: false, date: null,
      currency: { code: "CAD", reason: null }, target: { code: "CAD", text: "Round target not on record — goal, not a limit" },
    });
  });
  it("keeps target refusals self-describing while recorded values and Pre/Post copy remain exact", () => {
    expect(readAmount(null, "CAD", "Round target")).toEqual({
      kind: "refused", reason: "amount_absent", code: "CAD",
      text: "Round target not on record — goal, not a limit",
    });
    expect(readAmount(0, "CAD", "Round target")).toEqual({
      kind: "refused", reason: "target_zero_ambiguous", code: "CAD",
      text: "Round target unavailable: zero may represent an absent target — goal, not a limit",
    });
    expect(readAmount(10, null, "Round target")).toEqual({
      kind: "refused", reason: "currency_absent", code: null,
      text: "Round target unavailable: currency not on record — goal, not a limit",
    });
    expect(readAmount(10, "CAD", "Round target")).toEqual({
      kind: "recorded", value: 10, code: "CAD", text: "CAD 10.00",
    });
    expect(readAmount(null, "CAD", "Pre-money")).toEqual({
      kind: "refused", reason: "amount_absent", code: "CAD", text: "Pre-money not on record",
    });
    expect(readAmount("bad", "CAD", "Pre-money")).toEqual({
      kind: "refused", reason: "amount_invalid", code: "CAD",
      text: "Pre-money unavailable: amount invalid",
    });
    expect(readAmount(null, "CAD", "Post-money")).toEqual({
      kind: "refused", reason: "amount_absent", code: "CAD", text: "Post-money not on record",
    });
    expect(readAmount("bad", "CAD", "Post-money")).toEqual({
      kind: "refused", reason: "amount_invalid", code: "CAD",
      text: "Post-money unavailable: amount invalid",
    });
  });
});
