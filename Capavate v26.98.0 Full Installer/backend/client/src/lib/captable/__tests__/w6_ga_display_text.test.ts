/** Fix release v26.87.0 — cap table display helpers: trim, never round. */
import { describe, expect, it } from "vitest";
import { unitPriceDisplayText, unitPriceText, issueDateDisplayText, type ProvenSecurity } from "../displayTruth";
import { emptyTerms, MONEY_FIELDS, type DisplayMoneyV1 } from "@shared/capTableDisplayTruth";

function source(exact: string | null, issueDate: "recorded" | "unrecorded" | "conflicting", issuedAt = "2026-11-05"): ProvenSecurity {
  const displayMoney = {
    version: 1, companyId: "co", source: { kind: "priced_ledger", securityId: "s" }, scope: "company",
    ...Object.fromEntries(MONEY_FIELDS.map(k => [k, { state: "unrecorded" }])),
    unitPrice: exact === null ? { state: "unproved" } : { state: "recorded", exact, currencyCode: "USD" },
    sourceTerms: { ...emptyTerms(), issueDate },
  } as DisplayMoneyV1;
  return { id: "s", companyId: "co", issuedAt, displayMoney } as unknown as ProvenSecurity;
}

describe("unitPriceDisplayText", () => {
  it.each([
    ["1.000000", "USD 1.00"], ["0.123450", "USD 0.12345"], ["0.123456", "USD 0.123456"],
    ["12.500000", "USD 12.50"], ["3", "USD 3"],
  ])("%s -> %s", (exact, shown) => {
    expect(unitPriceDisplayText(source(exact, "recorded"))).toBe(shown);
  });
  it("falls back to the same text as unitPriceText when the price is not checked", () => {
    const s = source(null, "recorded");
    expect(unitPriceDisplayText(s)).toBe(unitPriceText(s));
  });
});

describe("issueDateDisplayText", () => {
  it("prints a recorded calendar date through fmtDate", () => {
    expect(issueDateDisplayText(source("1", "recorded"))).toBe("Nov 5, 2026");
  });
  it("passes refusals and non-calendar text through unchanged", () => {
    expect(issueDateDisplayText(source("1", "unrecorded"))).toBe("Not on record");
    expect(issueDateDisplayText(source("1", "conflicting"))).toBe("Conflicting records");
    expect(issueDateDisplayText(source("1", "recorded", "2026-11-05T10:00:00Z"))).toBe("2026-11-05T10:00:00Z");
  });
});
