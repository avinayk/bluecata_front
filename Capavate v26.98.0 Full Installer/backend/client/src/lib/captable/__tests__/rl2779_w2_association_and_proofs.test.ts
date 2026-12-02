/**
 * RL2779 W-2 — Cap Table display: association by source id in every view,
 * ledger identity labels, the display-only unit price, provenance, the share
 * basis and the as-of projection. The aggregate refusals are re-pinned here.
 */
import { describe, expect, it } from "vitest";
import {
  associateRows, sourceAsOf, displayChronology, sourceTotal, rowTotal, partialReasons, sharesByProvenance,
  provenanceLabel, sourceHolderLabel, unitPriceText, rowExportCells, validateDisplayResponse, PRIVATE_INVESTOR,
  type ProvenSecurity, type RowDisplay,
} from "../displayTruth";
import {
  MONEY_FIELDS, emptyTerms, recordedMinor, PRIVATE_HOLDER, DISPLAY_UNAVAILABLE,
  type DisplayMoneyV1, type SourceKind,
} from "@shared/capTableDisplayTruth";
import { runEngine, type ApiSecurity } from "@/lib/engineDemo";

function security(id: string, extra: Partial<ProvenSecurity> = {}, kind: SourceKind = "base",
  terms: Partial<DisplayMoneyV1["sourceTerms"]> = {}): ProvenSecurity {
  const displayMoney = {
    version: 1, companyId: "co", source: { kind, securityId: id }, scope: "company",
    sourceTerms: { ...emptyTerms(), privacyLabel: "recorded", ...terms },
    ...Object.fromEntries(MONEY_FIELDS.map(k => [k, { state: "unrecorded" }])),
    amount: recordedMinor("100000", "USD", 2),
  } as DisplayMoneyV1;
  return {
    id, companyId: "co", holderName: "Ada Founder", holderType: "founder", instrument: "common",
    series: null, shares: 1000, pricePerShare: null, investmentAmount: 1000, cap: null, discount: null,
    issuedAt: "2026-01-01", investorId: "u_ada",
    holderVisibility: { screenName: "", screenNameSet: false, visibleToCoMembers: true, visibleToCollectiveNetwork: false },
    displayMoney, ...extra,
  };
}
const row = (holderName: string, shares: bigint, sourceIds?: string[], kind = "common", holderType = "founder") =>
  ({ holderName, holderType, kind, series: null, shares, ...(sourceIds ? { sourceIds } : {}) });

describe("RL2779 W-2 association by id, in every view", () => {
  const views = ["basic", "fully_diluted", "as_converted"] as const;

  it.each(views)("%s: two same-key holdings are told apart by id (key-matching refused them)", view => {
    const a = security("a"), b = security("b");
    // Same holder, class, series, type and share count: a key match cannot choose.
    expect(associateRows([row("Ada Founder", 1000n), row("Ada Founder", 1000n)], [a, b], view, "v")
      .every(d => d.state === "unproved")).toBe(true);
    const got = associateRows([row("Ada Founder", 1000n, ["a"]), row("Ada Founder", 1000n, ["b"])], [a, b], view, "v");
    expect(got.map(d => d.source?.id)).toEqual(["a", "b"]);
  });

  it.each(views)("%s: a forged id (another holder's security) is refused by the key/share checks", view => {
    const a = security("a"), eve = security("e", { holderName: "Eve Investor", holderType: "investor", shares: 50 });
    const forged = associateRows([row("Ada Founder", 1000n, ["e"])], [a, eve], view, "v");
    expect(forged[0]).toEqual({ state: "unproved", label: PRIVATE_HOLDER });
    const wrongShares = associateRows([row("Ada Founder", 999n, ["a"])], [a], view, "v");
    expect(wrongShares[0].state).toBe("unproved");
    const unknownId = associateRows([row("Ada Founder", 1000n, ["nope"])], [a], view, "v");
    expect(unknownId[0].state).toBe("unproved");
  });

  it.each(views)("%s: a duplicated id proves nothing for either row", view => {
    const a = security("a");
    const got = associateRows([row("Ada Founder", 1000n, ["a"]), row("Ada Founder", 1000n, ["a"])], [a], view, "v");
    expect(got.every(d => d.state === "unproved")).toBe(true);
  });

  it.each(views)("%s: an aggregate row (more than one id, or none) never matches", view => {
    const a = security("a"), b = security("b", { shares: 0 });
    expect(associateRows([row("Ada Founder", 1000n, ["a", "b"])], [a, b], view, "v")[0].state).toBe("unproved");
    expect(associateRows([row("Ada Founder", 1000n, [])], [a], view, "v")[0].state).toBe("unproved");
  });

  it.each(views)("%s: a key-only row cannot take a source another row claimed by id", view => {
    const a = security("a");
    const got = associateRows([row("Ada Founder", 1000n, ["a"]), row("Ada Founder", 1000n)], [a], view, "v");
    // The id row keeps its match; the key-only row may not take the claimed source.
    expect(got.map(d => d.state)).toEqual(["matched", "unproved"]);
    const got2 = associateRows([row("Ada Founder", 1000n)], [a], view, "v");
    expect(got2[0].state).toBe("matched"); // no ids at all: the original full-key match
  });

  it("duplicate SOURCE ids still refuse the whole association", () => {
    const a = security("a");
    expect(associateRows([row("Ada Founder", 1000n, ["a"])], [a, { ...a }], "basic", "v")[0].state).toBe("unproved");
  });

  it("real engine output: rows carry their security id in all three views and match", () => {
    const api: ApiSecurity[] = [
      security("f1", {}, "base"),
      security("p1", { holderName: "Lp Fund", holderType: "investor", instrument: "preferred", series: "Seed", shares: 250 }, "priced_ledger"),
      security("opt", { holderName: "Option pool", holderType: "pool", instrument: "option", shares: 100 }, "base"),
    ];
    for (const view of ["basic", "fully_diluted"] as const) {
      const r = runEngine(api, view, "US");
      const rows = r.rows as Array<{ sourceIds?: string[]; holderName: string; shares: bigint }>;
      expect(rows.every(x => Array.isArray(x.sourceIds) && x.sourceIds.length === 1)).toBe(true);
      const d = associateRows(rows as never, api as ProvenSecurity[], view, "v");
      const byId = Object.fromEntries(rows.map((x, i) => [x.sourceIds![0], d[i].state]));
      expect(byId.f1).toBe("matched"); expect(byId.p1).toBe("matched");
      if (byId.opt) expect(byId.opt).toBe("unproved"); // the pool is never certified
    }
  });
});

describe("RL2779 W-2 ledger identity label", () => {
  const vis = { screenName: "", screenNameSet: false, visibleToCoMembers: true, visibleToCollectiveNetwork: false };
  const ledger = (state: string, extra: Partial<ProvenSecurity> = {}, displayName: string | null = "Ada Founder") => {
    const s = security("l1", extra, "priced_ledger", { privacyLabel: state as never });
    if (displayName !== null) s.displayMoney.holderIdentity = { displayName, visibility: vis };
    return s;
  };
  it("recorded: the resolver's output, verbatim (owner sees the legal name)", () => {
    expect(sourceHolderLabel(ledger("recorded"), "founder")).toBe("Ada Founder");
  });
  it("recorded in a co-member context: the screen name the server resolved, never the legal name", () => {
    const s = ledger("recorded", {}, "Ada Screen"); // engine row still says "Ada Founder"
    expect(sourceHolderLabel(s, "co_member")).toBe("Ada Screen");
  });
  it("private: the placeholder, never a name", () => {
    expect(sourceHolderLabel(ledger("private", {}, PRIVATE_INVESTOR), "v")).toBe(PRIVATE_INVESTOR);
  });
  it("unproved, or recorded without the visibility object or resolver output: not verified", () => {
    expect(sourceHolderLabel(ledger("unproved"), "v")).toBe(PRIVATE_HOLDER);
    expect(sourceHolderLabel(ledger("recorded", {}, null), "v")).toBe(PRIVATE_HOLDER);
  });
  it("base rows keep the existing co-member label rule unchanged", () => {
    expect(sourceHolderLabel(security("b1"), "someone_else")).not.toBe("Ada Founder");
    expect(sourceHolderLabel(security("b1"), "u_ada")).toBe("Ada Founder");
  });
  it("the identity is a sidecar: engine input untouched; malformed or unearned identity refuses the response", () => {
    const headers = new Headers({ "X-CapTable-Display-Truth": "1", "Cache-Control": "no-store" });
    const s = ledger("recorded");
    const got = validateDisplayResponse([s], headers, "co", 0);
    expect(got.rows[0]).not.toHaveProperty("displayMoney");
    expect(got.sources[0].displayMoney.holderIdentity?.displayName).toBe("Ada Founder");
    const bad = (identity: unknown, state = "recorded") => {
      const b = ledger(state); (b.displayMoney as any).holderIdentity = identity; return b;
    };
    expect(() => validateDisplayResponse([bad({ displayName: "", visibility: vis })], headers, "co", 0)).toThrow(DISPLAY_UNAVAILABLE);
    expect(() => validateDisplayResponse([bad({ displayName: "x", visibility: { ...vis, extra: 1 } })], headers, "co", 0)).toThrow(DISPLAY_UNAVAILABLE);
    // An identity sidecar on a row whose identity is not proven is refused.
    expect(() => validateDisplayResponse([bad({ displayName: "x", visibility: vis }, "unproved")], headers, "co", 0)).toThrow(DISPLAY_UNAVAILABLE);
  });
});

describe("RL2779 W-2 unit price, provenance, share basis, partial reasons", () => {
  it("prints the six-decimal stored price exactly, and falls back to the money fact", () => {
    const s = security("p", {}, "priced_ledger");
    s.displayMoney.unitPrice = { state: "recorded", exact: "0.123456", currencyCode: "USD" };
    expect(unitPriceText(s)).toBe("USD 0.123456");
    s.displayMoney.unitPrice = { state: "unproved" };
    s.displayMoney.pricePerShare = { state: "unproved" };
    expect(unitPriceText(s)).toBe("Amount not verified");
    const [d] = associateRows([row("Ada Founder", 1000n, ["p"])], [{ ...s, displayMoney: { ...s.displayMoney,
      unitPrice: { state: "recorded", exact: "0.123456", currencyCode: "USD" } } }], "basic", "v");
    expect(rowExportCells(row("Ada Founder", 1000n) as never, d, "t", "csv")).toContain("USD 0.123456");
  });
  it("names provenance from the source kind", () => {
    expect(provenanceLabel(security("a", {}, "priced_ledger"))).toBe("Ledger");
    expect(provenanceLabel(security("a", {}, "unpriced_ledger"))).toBe("Ledger");
    expect(provenanceLabel(security("a", {}, "register"))).toBe("Register");
    expect(provenanceLabel(security("a", {}, "base"))).toBe("Legacy record");
    expect(provenanceLabel(undefined)).toBeNull();
  });
  it("splits the share total into ledger and other sources, adding up to the total", () => {
    const l = security("l", {}, "priced_ledger"), b = security("b", {}, "base");
    const rows = [{ shares: 15_803_510n }, { shares: 10n }, { shares: 5n }];
    const displays: RowDisplay[] = [
      { state: "matched", source: l, label: "x" }, { state: "matched", source: b, label: "y" }, { state: "unproved", label: PRIVATE_HOLDER },
    ];
    expect(sharesByProvenance(rows, displays)).toEqual({ ledger: 15_803_510n, other: 15n });
  });
  it("partial reasons: none for a clean table; counts an unproven amount; counts an unknown date", () => {
    const clean = [security("a"), security("b")];
    const c = displayChronology(clean, "2026-11-03", "Europe/Istanbul");
    expect(partialReasons(sourceAsOf(clean, "2026-11-03", "Europe/Istanbul"), c)).toEqual({ unprovenAmounts: 0, unknownChronology: 0 });
    expect(sourceTotal(sourceAsOf(clean, "2026-11-03", "Europe/Istanbul"), "amount", c).state).toBe("single");
    const bad = security("c"); bad.displayMoney.amount = { state: "unproved" };
    expect(partialReasons([...clean, bad], c).unprovenAmounts).toBe(1);
    const undated = [...clean, security("d", { issuedAt: null })];
    const cu = displayChronology(undated, "2026-11-03", "UTC");
    expect(cu.unknown).toBe(true);
    expect(partialReasons(sourceAsOf(undated, "2026-11-03", "UTC"), cu).unknownChronology).toBe(1);
  });
  it("aggregate refusals are retained: duplicate ids and same-name aggregates stay partial", () => {
    expect(sourceTotal([security("a"), security("a")]).state).toBe("partial");
    const [d] = associateRows([row("Ada Founder", 1000n, ["a"])], [security("a")], "basic", "v");
    expect(rowTotal([d, d]).state).toBe("partial");
    const mixed = security("m"); mixed.displayMoney.amount = recordedMinor("1000", "USD", 3);
    expect(sourceTotal([security("a"), mixed]).state).toBe("partial");
  });
  it("the as-of projection keeps today's ISO-stamped ledger row (the live defect)", () => {
    const today = security("t", { issuedAt: "2026-11-03T10:00:00.000Z" }, "priced_ledger");
    for (const tz of ["UTC", "Europe/Istanbul", "America/New_York"]) {
      const got = sourceAsOf([today], "2026-11-03", tz);
      expect(got.map(s => s.id)).toEqual(["t"]);
      expect(got[0].displayMoney.amount.state).toBe("recorded");
      expect(displayChronology([today], "2026-11-03", tz).unknown).toBe(false);
    }
  });
});
