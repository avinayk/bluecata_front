/**
 * Post-build fold B9 (R-P-13 clause) — the late-receipt badge on the payments page names every stored reason in
 * words. A raw reason token (`superseded`, `application_closed`, or an unknown one) is never printed.
 */
import { describe, it, expect } from "vitest";
import { formatReceivedAfterReason, receivedAfterBadgeText } from "../Payments";

describe("received-after reason labels", () => {
  it.each([
    ["waiver", "a waiver"],
    ["withdrawn", "withdrawal"],
    ["expired", "expiry"],
    ["application_rejected", "rejection"],
    ["replacing", "fee replacement"],
    ["replaced:ch_123", "fee replacement"],
    ["hold", "the historical fee hold"],
    ["superseded", "another payment for the same fee"],
    ["application_closed", "the application closed"],
    ["something_new", "the fee was closed"],
  ])("%s reads as %s", (raw, label) => {
    expect(formatReceivedAfterReason(raw)).toBe(label);
  });

  it("no label carries an underscore, a colon or a charge id", () => {
    for (const raw of ["superseded", "application_closed", "replaced:ch_123", "unknown_reason", "ch_abc"]) {
      expect(formatReceivedAfterReason(raw)).not.toMatch(/[_:]|ch_/);
    }
  });

  it("the badge template takes the label", () => {
    expect(receivedAfterBadgeText("Paid after {reason}.", "application_closed")).toBe("Paid after the application closed.");
  });
});
