import { describe, expect, it, vi } from "vitest";
import { amountLabel } from "../amountLabel";

describe("amountLabel: recorded denomination, never conversion", () => {
  it.each(["USD", "CAD", "HKD", "JPY", "KWD"])("labels supported %s", currency => {
    expect(amountLabel("Investment amount", currency)).toBe(`Investment amount (${currency})`);
  });
  it("normalizes an on-record code without touching the label", () => {
    expect(amountLabel("Check size", " cad ")).toBe("Check size (CAD)");
  });
  it.each([null, undefined, "", " ", "US", "dollars", 123, {}])("refuses absent/invalid %j", currency => {
    expect(amountLabel("Amount", currency)).toBe("Amount (currency not on record)");
  });
  it("keeps an unsupported recorded code honest, rather than inventing USD", () => {
    expect(amountLabel("Amount", "ZZZ")).toBe("Amount (ZZZ — unsupported recorded code)");
  });
  it("retains the Intl support probe even for a catalogue currency", () => {
    const probe = vi.spyOn(Intl, "NumberFormat").mockImplementation(() => { throw new RangeError("unsupported"); });
    try {
      expect(amountLabel("Amount", "CAD")).toBe("Amount (CAD — unsupported recorded code)");
    } finally {
      probe.mockRestore();
    }
  });
});
