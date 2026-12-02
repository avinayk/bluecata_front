/**
 * RL2781 · S7 (A5, A-D1) — the mounted RoundDetail header's Post-money tile
 * prints the recorded value exactly (thousands grouping, the stored decimals
 * kept, no compacting) with the ROUND's currency symbol; no currency on record
 * keeps the refusal. Before RL2781 it printed fmtUSD(…, compact) → "$10M".
 * The pre-money tile is untouched (L-A1).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { fixture, mountRound, resetFixture, teardownFixture } from "./confirmation_fixture";
import { NO_CURRENCY_ON_RECORD_CELL, groupRecordedAmount } from "@/lib/currencyOnRecordDisplay";

beforeEach(resetFixture);
afterEach(teardownFixture);

async function tile(round: Record<string, unknown>) {
  fixture.round = { ...fixture.round, ...round };
  mountRound();
  return (await screen.findByTestId("tile-post-money")).textContent;
}

describe("RL2781 S7 — post-money tile", () => {
  it("EUR round, post-money 10,010,000 → €10,010,000", async () => {
    expect(await tile({ currency: "EUR", preMoney: 10_000_000, postMoney: 10_010_000 })).toBe("€10,010,000");
  });
  it("USD round, fractional post-money 10000.55 → $10,000.55 (decimals as stored, not rounded)", async () => {
    expect(await tile({ currency: "USD", preMoney: 0, postMoney: 10000.55 })).toBe("$10,000.55");
  });
  it("no currency on record keeps the refusal", async () => {
    expect(await tile({ currency: null, preMoney: 10_000_000, postMoney: 10_010_000 })).toBe(NO_CURRENCY_ON_RECORD_CELL);
  });
  it("numeric extremes print in plain grouped digits, never exponent form (1e21, 1e-7 on the tile)", async () => {
    expect(await tile({ currency: "USD", preMoney: 0, postMoney: 1e21 })).toBe("$1,000,000,000,000,000,000,000");
    teardownFixture(); resetFixture();
    expect(await tile({ currency: "USD", preMoney: 0, postMoney: 1e-7 })).toBe("$0.0000001");
  });
});

describe("RL2781 S7 — groupRecordedAmount works on the decimal string (no rounding, no exponent)", () => {
  it.each([
    [1e21, "1,000,000,000,000,000,000,000"],
    [1.2345e25, "12,345,000,000,000,000,000,000,000"],
    [1e-7, "0.0000001"],
    [1.5e-7, "0.00000015"],
    [-1234567.5, "-1,234,567.5"],
    [10000.55, "10,000.55"],
    ["123456789012345678901234.5", "123,456,789,012,345,678,901,234.5"],
    ["0.000000000000000001", "0.000000000000000001"],
  ] as Array<[number | string, string]>)("%s → %s", (v, out) => {
    expect(groupRecordedAmount(v)).toBe(out);
  });
});
