/**
 * RL2780 · W-B — founder shares from a Formation round are not an investment:
 * the invested total leaves them out (neither zero nor a blocker), and the
 * reason shown is plain English.
 */
import { describe, it, expect } from "vitest";
import { totalInvested, PORTFOLIO_UNKNOWN_COPY, type DerivedPosition } from "../portfolioPositions";

function pos(over: Partial<DerivedPosition>): DerivedPosition {
  return {
    id: "p", companyId: "co", company: "Co", sector: null, stage: null, instrument: null, lastRoundLabel: null, lastRoundDate: null,
    investedMinor: null, currency: "USD", investedExceedsSafeRange: false, currentValueMinor: null, shares: null, ownershipPct: null,
    vintageYear: null, unknown: [], matchedVia: "canonical", ...over,
  };
}

describe("totalInvested with founder shares", () => {
  it("founder-only positions are left out; the cash position is the total", () => {
    const t = totalInvested([
      pos({ id: "f", companyId: "co_f", unknown: ["FOUNDER_SHARES_NO_INVESTMENT"] }),
      pos({ id: "c", companyId: "co_c", investedMinor: "250000" }),
    ]);
    expect(t.kind).toBe("amount");
    expect((t as { currency: string }).currency).toBe("USD");
    expect((t as { text: string }).text).toMatch(/2,500\.00/);
  });

  it("only founder shares → no invested total (not $0)", () => {
    const t = totalInvested([pos({ unknown: ["FOUNDER_SHARES_NO_INVESTMENT"] })]);
    expect(t.kind).toBe("unknown");
  });

  it("the reason is plain English", () => {
    const copy = PORTFOLIO_UNKNOWN_COPY.FOUNDER_SHARES_NO_INVESTMENT;
    expect(copy).toMatch(/founder shares/i);
    expect(copy).not.toMatch(/FOUNDER_SHARES|RL2780|W-B/);
  });
});
