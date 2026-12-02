/**
 * MSPV Wave 0 · W0-01 — the NAV panel names where each price came from, lists
 * deployments that are committed but not yet wired, and shows the mark rule and
 * the reporting sentence. Every one of those sentences is a guidance record: the
 * panel asks for the keys once and renders what comes back, or the one
 * unavailable literal.
 */
import React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: [] as string[],
  nav: null as unknown,
  records: {} as Record<string, unknown>,
  guidanceFails: false,
}));

vi.mock("@/lib/queryClient", () => ({
  apiRequest: async (_m: string, url: string) => {
    state.calls.push(url);
    if (url.startsWith("/api/guidance")) {
      if (state.guidanceFails) throw new Error("503: GUIDANCE_UNAVAILABLE");
      return { json: async () => ({ ok: true, records: state.records, missing: [] }) };
    }
    if (url.endsWith("/nav/history")) return { json: async () => ({ snapshots: [] }) };
    return { json: async () => state.nav };
  },
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => undefined }) }));

import { SpvNavPanel, NAV_PANEL_GUIDANCE_KEYS, navSourceKey } from "../SpvNavPanel";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@shared/guidanceKeys";

const rec = (body: string) => ({ body, title: null, why: null, example: null, version: 1 });
const line = (over: Record<string, unknown>) => ({
  deploymentId: "d1", companyId: "co_1", shares: "100", costMinor: 100000, currency: "USD",
  fairValueMinor: 250000, pricePerShare: 25, pricePerShareExact: "25.000000", priceBasis: "exact",
  markSource: "derived_priced_round", overrideOrigin: null, valuationDate: "2026-06-30",
  markBadge: "fresh", markMethod: "priced_round", ageDays: 10, refusal: null, ...over,
});
const navResult = (over: Record<string, unknown> = {}) => ({
  nav: {
    spvId: "spv_1", asOfDate: "2026-11-06", currency: "USD", status: "complete", totalNavMinor: 250000,
    totalCostMinor: 100000, worstMarkBadge: "fresh", markedHoldings: 1, unmarkedHoldings: 0,
    holdings: [line({})], pendingFunding: [], thresholds: { staleWarnDays: 180, staleExpiredDays: 365 },
    refusalCopy: null, ...over,
  },
  lpShares: [], frozen: null,
});

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><SpvNavPanel spvId="spv_1" canWrite={false} /></QueryClientProvider>);
}
afterEach(() => { cleanup(); state.calls = []; state.nav = null; state.records = {}; state.guidanceFails = false; });

describe("W0-01 · NAV panel guidance", () => {
  it("asks once for exactly the six keys, as the partner audience", async () => {
    state.nav = navResult();
    mount();
    await screen.findByTestId("spv-nav-panel");
    const asked = state.calls.filter((u) => u.startsWith("/api/guidance"));
    const keysOf = (u: string) => new URL(u, "http://x").searchParams.get("keys")!.split(",");
    /* The spreadsheet button under "Holdings" asks for its own five lines; every other request is the panel's. */
    const button = asked.filter((u) => keysOf(u).every((k) => k.startsWith("partner.workspace.vehicle.reports.")));
    expect(button.map((u) => keysOf(u).sort())).toEqual([[
      "partner.workspace.vehicle.reports.download",
      "partner.workspace.vehicle.reports.download_busy",
      "partner.workspace.vehicle.reports.download_failed",
      "partner.workspace.vehicle.reports.note_rows",
      "partner.workspace.vehicle.reports.note_stored",
    ]]);
    const g = asked.filter((u) => !button.includes(u));
    expect(g).toHaveLength(1);
    const url = new URL(g[0]!, "http://x");
    expect(url.searchParams.get("keys")!.split(",").sort()).toEqual([...NAV_PANEL_GUIDANCE_KEYS].sort());
    expect(url.searchParams.get("keys")).toContain("nav.source.gp_override");
    expect(url.searchParams.get("keys")).toContain("nav.source.company_override");
    expect(url.searchParams.get("keys")).toContain("nav.source.derived");
    expect(url.searchParams.get("keys")).toContain("nav.pending_funding");
    expect(url.searchParams.get("keys")).toContain("mark.derived.rule");
    expect(url.searchParams.get("keys")).toContain("spv_edu.reporting");
    expect(url.searchParams.get("audience")).toBe("partner");
  });

  it("chooses the source key from markSource and overrideOrigin", () => {
    expect(navSourceKey({ markSource: "gp_override", overrideOrigin: "gp" })).toBe("nav.source.gp_override");
    expect(navSourceKey({ markSource: "gp_override", overrideOrigin: "company" })).toBe("nav.source.company_override");
    expect(navSourceKey({ markSource: "derived_priced_round", overrideOrigin: null })).toBe("nav.source.derived");
    expect(navSourceKey({ markSource: null, overrideOrigin: null })).toBeNull();
  });

  it("renders each line's source sentence, the exact price with its basis, and the rule", async () => {
    state.records = {
      "nav.source.gp_override": rec("GP SOURCE"),
      "nav.source.company_override": rec("COMPANY SOURCE"),
      "nav.source.derived": rec("DERIVED SOURCE"),
      "mark.derived.rule": rec("RULE SENTENCE"),
      "spv_edu.reporting": rec("REPORTING SENTENCE"),
    };
    state.nav = navResult({
      holdings: [
        line({ deploymentId: "d1" }),
        line({ deploymentId: "d2", markSource: "gp_override", overrideOrigin: "gp", priceBasis: "override", pricePerShareExact: "30.5", pricePerShare: 30.5, markBadge: "gp_override" }),
        line({ deploymentId: "d3", markSource: "gp_override", overrideOrigin: "company", priceBasis: "override", pricePerShareExact: "31", pricePerShare: 31, markBadge: "gp_override" }),
      ],
    });
    mount();
    await waitFor(() => expect(screen.getByTestId("spv-nav-source-d1").textContent).toBe("DERIVED SOURCE"));
    expect(screen.getByTestId("spv-nav-source-d2").textContent).toBe("GP SOURCE");
    expect(screen.getByTestId("spv-nav-source-d3").textContent).toBe("COMPANY SOURCE");
    expect(screen.getByTestId("spv-nav-price-d1").textContent).toContain("25.000000");
    expect(screen.getByTestId("spv-nav-basis-d1").textContent).toBe("Exact round price");
    expect(screen.getByTestId("spv-nav-price-d2").textContent).toContain("30.5");
    expect(screen.getByTestId("spv-nav-basis-d2").textContent).toBe("Override price");
    expect(screen.getByTestId("spv-nav-rule").textContent).toBe("RULE SENTENCE");
    expect(screen.getByTestId("spv-nav-reporting-help").textContent).toBe("REPORTING SENTENCE");
  });

  it("falls back to the exact price's number mirror only when no exact price exists", async () => {
    state.nav = navResult({ holdings: [line({ pricePerShareExact: null, priceBasis: null, pricePerShare: 12.5 })] });
    mount();
    const cell = await screen.findByTestId("spv-nav-price-d1");
    expect(cell.textContent).toBe("12.5");
    expect(screen.queryByTestId("spv-nav-basis-d1")).toBeNull();
  });

  it("lists pending funding with its sentence, and shows no section when there is none", async () => {
    state.records = { "nav.pending_funding": rec("PENDING SENTENCE") };
    state.nav = navResult({
      pendingFunding: [{ deploymentId: "dp1", companyId: "co_2", companyName: "Waiting Co", state: "docs_sent", committedMinor: "5000000", currency: "USD" }],
    });
    mount();
    const row = await screen.findByTestId("spv-nav-pending-dp1");
    expect(row.textContent).toContain("Waiting Co");
    expect(row.textContent).toContain("Docs sent");
    expect(row.textContent).toContain("50,000");
    await waitFor(() => expect(screen.getByTestId("spv-nav-pending-funding-help").textContent).toBe("PENDING SENTENCE"));
    // pending funding is never part of the holdings table
    expect(screen.queryByTestId("spv-nav-holding-dp1")).toBeNull();
    cleanup();
    state.nav = navResult();
    mount();
    await screen.findByTestId("spv-nav-panel");
    expect(screen.queryByTestId("spv-nav-pending-funding")).toBeNull();
  });

  it("shows the one unavailable literal when guidance cannot be read, never wording of its own", async () => {
    state.guidanceFails = true;
    state.nav = navResult({ pendingFunding: [{ deploymentId: "dp1", companyId: "co_2", companyName: "Waiting Co", state: "pending", committedMinor: "100", currency: "USD" }] });
    mount();
    await waitFor(() => expect(screen.getByTestId("spv-nav-rule").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
    expect(screen.getByTestId("spv-nav-source-d1").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
    expect(screen.getByTestId("spv-nav-pending-funding-help").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
    expect(screen.getByTestId("spv-nav-reporting-help").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
  });
});
