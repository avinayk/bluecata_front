/**
 * Collective registration W2 (review B must-fix 5) — membership prices use the currency's
 * ISO 4217 exponent, the same rule as the rest of the platform, so a zero-decimal or
 * three-decimal package is never shown 100x or 10x wrong.
 */
import { describe, it, expect } from "vitest";
import { formatMembershipAmount, formatMembershipPrice } from "@/lib/collectiveMembershipPrice";

describe("W2 — membership price words", () => {
  it("USD minor units → two decimals, period word from the package interval", () => {
    expect(formatMembershipAmount(30000, "usd")).toBe("USD 300.00");
    expect(formatMembershipPrice(30000, "USD", "annual")).toBe("USD 300.00 per year");
    expect(formatMembershipPrice(2500, "USD", "monthly")).toBe("USD 25.00 per month");
  });
  it("zero-decimal (JPY) and three-decimal (KWD) currencies keep the exact amount", () => {
    expect(formatMembershipAmount(45000, "JPY")).toBe("JPY 45,000");
    expect(formatMembershipAmount(12345, "KWD")).toBe("KWD 12.345");
  });
});
