/**
 * WAVE S4e — pure round-money draft/refusal helper (client/src/lib/roundMoneyInput.ts).
 * No DOM, no network. The helper never defaults a currency, never rounds, never converts.
 */
import { describe, expect, it } from "vitest";
import {
  acceptedMoneyFromDecisionResponse,
  describeRoundMoneyRefusal,
  formatRoundMoney,
  prepareRoundMoneyDraft,
  roundAmountPrecisionHint,
  roundCurrencyLabel,
  sameRoundMoneyTuple,
  stripGrouping,
  // WAVE S4e V2 — captured submission, strict receipts, fixed copy.
  validateDecisionMoneyReceipt,
  validateShortcutReceipt,
  validateDirectSoftCircleReceipt,
  describeSecondaryOutcomes,
  ROUND_MONEY_SUCCESS_TITLE,
  ROUND_MONEY_RECEIPT_UNVERIFIED,
  ROUND_MONEY_VIEW_MOVED,
  ROUND_MONEY_CURRENCY_RULE,
  type RoundMoneySubmission,
  sameRoundMoneyForm,
  type RoundMoneyFormSnapshot,
} from "@/lib/roundMoneyInput";

describe("prepareRoundMoneyDraft", () => {
  it("refuses before reading the amount when the round has no usable currency on record", () => {
    for (const cur of [null, undefined, "", "   ", "US", "usd$", 840, {}]) {
      const r = prepareRoundMoneyDraft("1000", cur);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe("round_currency_not_recorded");
    }
  });

  it("accepts exact amounts in the round's recorded currency (case-normalized read, grouping stripped)", () => {
    expect(prepareRoundMoneyDraft("1,234.56", " usd ")).toMatchObject({ ok: true, currency: "USD", amount: 1234.56, amountMinor: 123456 });
    expect(prepareRoundMoneyDraft("750000", "JPY")).toMatchObject({ ok: true, currency: "JPY", amount: 750000, amountMinor: 750000 });
    expect(prepareRoundMoneyDraft("12.345", "BHD")).toMatchObject({ ok: true, currency: "BHD", amount: 12.345, amountMinor: 12345 });
    const ok = prepareRoundMoneyDraft("250000", "CAD");
    expect(ok.ok && ok.display.length > 0).toBe(true);
  });

  it("refuses blanks as required and every lossy/invalid text as invalid — never rounds", () => {
    const blank = prepareRoundMoneyDraft("   ", "USD");
    expect(blank).toMatchObject({ ok: false, reason: "amount_required" });
    for (const bad of ["0", "0.00", "-5", "+5", "1e3", "abc", "10.005", "12.", ".5", "1".repeat(41)]) {
      const r = prepareRoundMoneyDraft(bad, "USD");
      expect(r.ok, `must refuse "${bad}"`).toBe(false);
      if (!r.ok) expect(r.reason).toBe("amount_invalid");
    }
    expect(prepareRoundMoneyDraft("100.5", "JPY")).toMatchObject({ ok: false, reason: "amount_invalid" });
    expect(prepareRoundMoneyDraft("1.2345", "BHD")).toMatchObject({ ok: false, reason: "amount_invalid" });
  });

  it("strips only grouping commas", () => {
    expect(stripGrouping(" 1,000,000 ")).toBe("1000000");
    expect(stripGrouping("1.5")).toBe("1.5");
  });
});

describe("labels and formatting", () => {
  it("states the recorded currency or that none is on record; never names a default", () => {
    expect(roundCurrencyLabel("cad")).toMatchObject({ code: "CAD" });
    expect(roundCurrencyLabel("cad").statement).toContain("CAD");
    expect(roundCurrencyLabel("cad").statement).toContain("No conversion");
    expect(roundCurrencyLabel(null).code).toBeNull();
    expect(roundCurrencyLabel(null).statement).not.toMatch(/USD|\$/);
    expect(roundAmountPrecisionHint("JPY")).toContain("whole");
    expect(roundAmountPrecisionHint("USD")).toContain("2 decimal places");
    expect(roundAmountPrecisionHint("BHD")).toContain("3 decimal places");
  });

  it("formats accepted amounts in their own currency", () => {
    expect(formatRoundMoney(1234.56, "USD")).toMatch(/1,234\.56/);
    expect(formatRoundMoney(750000, "JPY")).toMatch(/750,000/);
    expect(formatRoundMoney(750000, "JPY")).not.toMatch(/\.00/);
  });
});

describe("describeRoundMoneyRefusal", () => {
  it("maps every fixed S4e code to fixed copy and names both codes on a mismatch", () => {
    for (const code of ["round_not_found", "round_archived", "round_currency_not_recorded", "currency_required", "currency_invalid", "amount_invalid", "round_money_unavailable", "decision_unavailable"]) {
      const c = describeRoundMoneyRefusal(code);
      expect(c, code).not.toBeNull();
      expect(c!.title.length).toBeGreaterThan(0);
      expect(c!.description).not.toMatch(/SQLITE|stack|undefined/);
    }
    const m = describeRoundMoneyRefusal("currency_mismatch", { recordedCurrency: "CAD", submittedCurrency: "USD" });
    expect(m?.description).toContain("CAD");
    expect(m?.description).toContain("USD");
    expect(m?.description).toContain("No conversion");
    expect(describeRoundMoneyRefusal("round_archived")?.permanent).toBe(true);
    expect(describeRoundMoneyRefusal("round_money_unavailable")?.permanent).toBe(false);
  });

  it("returns null for codes it does not own so callers keep their existing handling", () => {
    expect(describeRoundMoneyRefusal("ROUND_CLOSED")).toBeNull();
    expect(describeRoundMoneyRefusal("forbidden_transition:viewed->funded")).toBeNull();
    expect(describeRoundMoneyRefusal(null)).toBeNull();
    expect(describeRoundMoneyRefusal(undefined)).toBeNull();
  });
});

describe("tuple binding and accepted money", () => {
  const t = { companyId: "co", roundId: "r", invitationId: "i", amount: 100, currency: "USD" };
  it("binds only on exact equality of every field", () => {
    expect(sameRoundMoneyTuple(t, { ...t })).toBe(true);
    expect(sameRoundMoneyTuple(t, { ...t, amount: 100.01 })).toBe(false);
    expect(sameRoundMoneyTuple(t, { ...t, currency: "CAD" })).toBe(false);
    expect(sameRoundMoneyTuple(t, { ...t, roundId: "r2" })).toBe(false);
    expect(sameRoundMoneyTuple(t, { ...t, invitationId: null })).toBe(false);
    expect(sameRoundMoneyTuple(t, null)).toBe(false);
    expect(sameRoundMoneyTuple(null, null)).toBe(false);
  });

  it("reads the accepted pair only from a usable response record", () => {
    expect(acceptedMoneyFromDecisionResponse({ record: { amount: 500, currency: "CAD" } })).toEqual({ amount: 500, currency: "CAD" });
    expect(acceptedMoneyFromDecisionResponse({ record: { amount: 0, currency: "CAD" } })).toBeNull();
    expect(acceptedMoneyFromDecisionResponse({ record: { amount: "500", currency: "CAD" } })).toBeNull();
    expect(acceptedMoneyFromDecisionResponse({ record: { amount: 500, currency: "cad" } })).toBeNull();
    expect(acceptedMoneyFromDecisionResponse({ record: { amount: 500 } })).toBeNull();
    expect(acceptedMoneyFromDecisionResponse({ ok: true })).toBeNull();
    expect(acceptedMoneyFromDecisionResponse(null)).toBeNull();
  });
});

/* ------------------------------------------------------------------------ */
/* WAVE S4e V2 — captured submission, strict receipts, fixed copy            */
/* ------------------------------------------------------------------------ */
const UNVERIFIED = { ok: false, reason: "receipt_unverified" } as const;
function submission(over: Partial<RoundMoneySubmission["tuple"]> = {}): RoundMoneySubmission {
  return {
    tuple: { companyId: "co_1", roundId: "rnd_1", invitationId: "inv_1", amount: 1234.56, currency: "CAD", ...over },
    display: "CAD 1,234.56",
    roundCurrencyOnRecord: "CAD",
    signer: { name: "Ada Investor", userId: "u_1" },
    softCircleType: "indication",
  };
}
describe("V2 fixed copy", () => {
  it("is fixed text that never carries a figure or a default currency", () => {
    expect(ROUND_MONEY_SUCCESS_TITLE).toBe("Soft circle recorded");
    expect(ROUND_MONEY_RECEIPT_UNVERIFIED).toBe("The response could not be verified. Reload the round before trying again.");
    expect(ROUND_MONEY_VIEW_MOVED).toBe("The request was recorded. Reload its round to review the current record.");
    expect(ROUND_MONEY_CURRENCY_RULE).toBe("New soft circles must use the round's recorded currency. No conversion is performed.");
    for (const c of [ROUND_MONEY_SUCCESS_TITLE, ROUND_MONEY_RECEIPT_UNVERIFIED, ROUND_MONEY_VIEW_MOVED, ROUND_MONEY_CURRENCY_RULE]) {
      expect(c).not.toMatch(/\d/);
      expect(c).not.toMatch(/USD|\$/);
    }
  });
});
describe("V2 strict draft text (client)", () => {
  it("refuses inner whitespace, tabs and signs — grouping commas are the only tolerated decoration", () => {
    for (const bad of ["1 000", "1\t000", "1\u00a0000", "+1000", "-1000", "1,000e3", "١٠٠٠"]) {
      const r = prepareRoundMoneyDraft(bad, "CAD");
      expect(r.ok, `must refuse "${bad}"`).toBe(false);
    }
    expect(prepareRoundMoneyDraft(" 1,000.50 ", "CAD")).toMatchObject({ ok: true, amount: 1000.5, amountMinor: 100050 });
  });
});
describe("validateDecisionMoneyReceipt", () => {
  const sub = submission();
  const good = { ok: true, record: { invitationId: "inv_1", roundId: "rnd_1", companyId: "co_1", state: "soft_circled", amount: 1234.56, currency: "CAD" } };
  it("accepts only the canonical record equal to the captured submission", () => {
    expect(validateDecisionMoneyReceipt(good, sub)).toEqual({ ok: true, amount: 1234.56, currency: "CAD", recordId: "inv_1" });
  });
  it("refuses every identity, state, shape and figure deviation", () => {
    const rec = good.record;
    for (const bad of [
      null, undefined, {}, { ok: true }, { ok: false, record: rec }, { ok: "true", record: rec }, { ok: true, record: "x" },
      { ok: true, record: { ...rec, state: "viewed" } },
      { ok: true, record: { ...rec, state: "committed" } },
      { ok: true, record: { ...rec, invitationId: "inv_2" } },
      { ok: true, record: { ...rec, roundId: "rnd_2" } },
      { ok: true, record: { ...rec, companyId: "co_2" } },
      { ok: true, record: { ...rec, companyId: "" } },
      { ok: true, record: { ...rec, companyId: null } },
      { ok: true, record: { ...rec, companyId: undefined } },
      { ok: true, record: { ...rec, amount: 1234.57 } },
      { ok: true, record: { ...rec, amount: "1234.56" } },
      { ok: true, record: { ...rec, amount: 0 } },
      { ok: true, record: { ...rec, amount: -1234.56 } },
      { ok: true, record: { ...rec, amount: Number.NaN } },
      { ok: true, record: { ...rec, currency: "cad" } },
      { ok: true, record: { ...rec, currency: "USD" } },
      { ok: true, record: { ...rec, currency: "CA" } },
      { ok: true, record: { ...rec, currency: null } },
    ]) {
      expect(validateDecisionMoneyReceipt(bad, sub), JSON.stringify(bad)).toEqual(UNVERIFIED);
    }
  });
  it("tolerates a captured null company only in one direction: the server must still name a company", () => {
    const noCompany = submission({ companyId: null });
    expect(validateDecisionMoneyReceipt(good, noCompany)).toMatchObject({ ok: true, amount: 1234.56, currency: "CAD" });
    expect(validateDecisionMoneyReceipt({ ok: true, record: { ...good.record, companyId: "co_other" } }, noCompany)).toMatchObject({ ok: true });
    expect(validateDecisionMoneyReceipt({ ok: true, record: { ...good.record, companyId: null } }, noCompany)).toEqual(UNVERIFIED);
    expect(validateDecisionMoneyReceipt({ ok: true, record: { ...good.record, companyId: "" } }, noCompany)).toEqual(UNVERIFIED);
  });
});
describe("validateShortcutReceipt", () => {
  const sub = submission();
  const good = { ok: true, invitationId: "inv_1", action: "soft_circle", state: "soft_circled", amount: 1234.56, currency: "CAD", softCircleType: "indication" };
  it("accepts the canonical shortcut body", () => {
    expect(validateShortcutReceipt(good, sub)).toEqual({ ok: true, amount: 1234.56, currency: "CAD", recordId: "inv_1" });
  });
  it("refuses action, identity, state and figure deviations", () => {
    for (const bad of [
      null, {}, { ...good, ok: false }, { ...good, action: "decline" }, { ...good, action: undefined },
      { ...good, invitationId: "inv_2" }, { ...good, state: "sent" },
      { ...good, amount: 1234.5 }, { ...good, amount: "1234.56" }, { ...good, currency: "USD" }, { ...good, currency: "cad" },
    ]) {
      expect(validateShortcutReceipt(bad, sub), JSON.stringify(bad)).toEqual(UNVERIFIED);
    }
  });
});
describe("validateDirectSoftCircleReceipt", () => {
  const manual = submission({ invitationId: null });
  const row = { id: "sc_1", roundId: "rnd_1", companyId: "co_1", invitationId: null, amount: 1234.56, currency: "CAD", status: "intent" };
  it("accepts the committed row equal to the captured manual submission (no invitation on either side)", () => {
    expect(validateDirectSoftCircleReceipt({ ok: true, softCircle: row }, manual, "intent")).toEqual({ ok: true, amount: 1234.56, currency: "CAD", recordId: "sc_1" });
    expect(validateDirectSoftCircleReceipt({ ok: true, softCircle: { ...row, invitationId: undefined } }, manual, "intent")).toMatchObject({ ok: true, recordId: "sc_1" });
  });
  it("binds an invitation-bound direct submission to the same invitation only", () => {
    const bound = submission({ invitationId: "inv_1" });
    expect(validateDirectSoftCircleReceipt({ ok: true, softCircle: { ...row, invitationId: "inv_1" } }, bound, "intent")).toMatchObject({ ok: true });
    expect(validateDirectSoftCircleReceipt({ ok: true, softCircle: row }, bound, "intent")).toEqual(UNVERIFIED);
    expect(validateDirectSoftCircleReceipt({ ok: true, softCircle: { ...row, invitationId: "inv_1" } }, manual, "intent")).toEqual(UNVERIFIED);
  });
  it("refuses a blank row id, another round, a missing company and any figure deviation", () => {
    for (const bad of [
      null, {}, { ok: true }, { ok: true, softCircle: null }, { ok: false, softCircle: row },
      { ok: true, softCircle: { ...row, id: "" } }, { ok: true, softCircle: { ...row, id: 7 } },
      { ok: true, softCircle: { ...row, roundId: "rnd_2" } },
      { ok: true, softCircle: { ...row, companyId: "" } }, { ok: true, softCircle: { ...row, companyId: null } }, { ok: true, softCircle: { ...row, companyId: "co_2" } },
      { ok: true, softCircle: { ...row, amount: 1234.57 } }, { ok: true, softCircle: { ...row, amount: "1234.56" } },
      { ok: true, softCircle: { ...row, currency: "USD" } }, { ok: true, softCircle: { ...row, currency: "cad" } },
    ]) {
      expect(validateDirectSoftCircleReceipt(bad, manual, "intent"), JSON.stringify(bad)).toEqual(UNVERIFIED);
    }
  });
  it("tolerates a captured null company only when the server names one", () => {
    const unknownCompany = submission({ invitationId: null, companyId: null });
    expect(validateDirectSoftCircleReceipt({ ok: true, softCircle: row }, unknownCompany, "intent")).toMatchObject({ ok: true });
    expect(validateDirectSoftCircleReceipt({ ok: true, softCircle: { ...row, companyId: null } }, unknownCompany, "intent")).toEqual(UNVERIFIED);
  });
  it("pins the request's expected status independently of the response", () => {
    const { status: _omitted, ...withoutStatus } = row;
    expect(validateDirectSoftCircleReceipt({ ok: true, softCircle: withoutStatus }, manual, "intent")).toEqual(UNVERIFIED);
    for (const status of ["confirmed", "Intent", null, 1]) {
      expect(validateDirectSoftCircleReceipt({ ok: true, softCircle: { ...row, status } }, manual, "intent")).toEqual(UNVERIFIED);
    }
    expect(validateDirectSoftCircleReceipt({ ok: true, softCircle: row }, manual, "")).toEqual(UNVERIFIED);
    expect(validateDirectSoftCircleReceipt({ ok: true, softCircle: row }, manual, undefined as unknown as string)).toEqual(UNVERIFIED);
    expect(validateDirectSoftCircleReceipt({ ok: true, softCircle: { ...row, status: "confirmed" } }, manual, "confirmed")).toMatchObject({ ok: true, recordId: "sc_1" });
  });
});

describe("V3 sameRoundMoneyForm: last-committed form equality", () => {
  const full: RoundMoneyFormSnapshot = {
    amountText: "1,000", currency: "CAD", signerName: "Ada Investor", signerEmail: "ada@example.com",
    ack: true, softCircleType: "indication", note: "first tranche", investorName: null, formGeneration: 3,
  };
  const founder: RoundMoneyFormSnapshot = {
    amountText: "250000", currency: "CAD", signerName: null, signerEmail: null,
    ack: null, softCircleType: null, note: null, investorName: "Grace Founder", formGeneration: 0,
  };
  it("matches identical snapshots for both page shapes", () => {
    expect(sameRoundMoneyForm(full, { ...full })).toBe(true);
    expect(sameRoundMoneyForm(founder, { ...founder })).toBe(true);
    expect(sameRoundMoneyForm(full, founder)).toBe(false);
  });
  it("detects a change in each named field", () => {
    const changes: Array<Partial<RoundMoneyFormSnapshot>> = [
      { amountText: "1000" }, { currency: "USD" }, { signerName: "Ada  Investor" }, { signerEmail: "ADA@example.com" },
      { ack: false }, { softCircleType: "commitment" }, { note: "first tranche " }, { investorName: "someone" }, { formGeneration: 4 },
    ];
    for (const change of changes) {
      expect(sameRoundMoneyForm(full, { ...full, ...change }), JSON.stringify(change)).toBe(false);
    }
  });
  it("keeps raw text and null distinct without normalization", () => {
    expect(sameRoundMoneyForm(full, { ...full, amountText: "1,000 " })).toBe(false);
    expect(sameRoundMoneyForm(full, { ...full, amountText: " 1,000" })).toBe(false);
    expect(sameRoundMoneyForm(full, { ...full, note: null })).toBe(false);
    expect(sameRoundMoneyForm({ ...full, note: null }, full)).toBe(false);
    expect(sameRoundMoneyForm(founder, { ...founder, ack: false })).toBe(false);
    expect(sameRoundMoneyForm(founder, { ...founder, signerName: "" })).toBe(false);
  });
  it("detects reset or reopen even when text is identical", () => {
    expect(sameRoundMoneyForm(full, { ...full, formGeneration: full.formGeneration + 1 })).toBe(false);
    expect(sameRoundMoneyForm(founder, { ...founder, formGeneration: 1 })).toBe(false);
  });
  it("refuses missing and malformed snapshots", () => {
    expect(sameRoundMoneyForm(null, full)).toBe(false);
    expect(sameRoundMoneyForm(full, undefined)).toBe(false);
    expect(sameRoundMoneyForm(null, null)).toBe(false);
    expect(sameRoundMoneyForm({ ...full, amountText: 1000 as unknown as string }, { ...full, amountText: 1000 as unknown as string })).toBe(false);
    for (const formGeneration of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
      expect(sameRoundMoneyForm({ ...full, formGeneration }, { ...full, formGeneration })).toBe(false);
    }
    expect(sameRoundMoneyForm({ ...full, ack: "yes" as unknown as boolean }, { ...full, ack: "yes" as unknown as boolean })).toBe(false);
    expect(sameRoundMoneyForm({ ...full, note: 7 as unknown as string }, { ...full, note: 7 as unknown as string })).toBe(false);
  });
});

describe("describeSecondaryOutcomes", () => {
  it("is silent when nothing failed or nothing is reported", () => {
    for (const s of [undefined, null, "x", 7, {}, { kvMirror: "recorded" }, { bookPublication: "recorded", sourceAttribution: "recorded", kvMirror: "recorded" }, { kvMirror: "unknown" }]) {
      expect(describeSecondaryOutcomes(s)).toBeNull();
    }
  });
  it("names each failed secondary in a fixed order as not confirmed — never as not saved", () => {
    expect(describeSecondaryOutcomes({ kvMirror: "failed" })).toBe("Recorded. Not confirmed: secondary mirror.");
    expect(describeSecondaryOutcomes({ bookPublication: "failed" })).toBe("Recorded. Not confirmed: book publication.");
    expect(describeSecondaryOutcomes({ sourceAttribution: "failed" })).toBe("Recorded. Not confirmed: source attribution.");
    expect(describeSecondaryOutcomes({ kvMirror: "failed", sourceAttribution: "failed", bookPublication: "failed" }))
      .toBe("Recorded. Not confirmed: book publication, source attribution, secondary mirror.");
    expect(describeSecondaryOutcomes({ kvMirror: "failed" })).not.toMatch(/not saved|failed/i);
  });
});
