/** PP2669 · B11 — the readiness panel is the first card; rows are server-computed; failing rows link to the fixing tab. */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let readinessMode: "mixed" | "error" = "mixed";
const READINESS = {
  ok: true,
  readiness: {
    computedAt: "2026-10-22T01:00:00.000Z",
    allOk: false,
    checks: [
      { id: "canonical_tier_priced", label: "Canonical tier priced for the sold cadence", ok: true, detail: "nexus / annual = $840.00", fixHref: "/admin/fees?tab=tier-prices" },
      { id: "collective_live_package_per_category", label: "Collective: live package per live category", ok: false, detail: "fund has no live package", fixHref: "/admin/fees?tab=collective-subscriptions" },
      { id: "data_ops_applied", label: "One-time data operations applied", ok: null, detail: "not installed yet", fixHref: "/admin/fees?tab=config" },
    ],
  },
};
const mk = (status: number, body: unknown) =>
  ({ ok: status < 400, status, headers: new Headers({ "content-type": "application/json" }), json: async () => body, text: async () => JSON.stringify(body), clone() { return this; } }) as unknown as Response;
const apiRequestMock = vi.fn(async (_m: string, url: string) => {
  const p = new URL(String(url), "http://x.invalid").pathname;
  if (p === "/api/admin/pricing-readiness") return readinessMode === "mixed" ? mk(200, READINESS) : mk(500, { ok: false, error: "pricing_readiness_failed" });
  if (p === "/api/admin/pricing-models") return mk(200, { ok: true, models: [], discountCodeCheckouts: [] });
  return mk(200, { ok: true });
});
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...a: [string, string]) => apiRequestMock(...a) };
});
vi.stubGlobal("fetch", vi.fn(async (input: unknown) => apiRequestMock("GET", typeof input === "string" ? input : String((input as { url?: string })?.url ?? input))));

import AdminFeesConsolidated from "../AdminFeesConsolidated";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

function mount() {
  // The console mirrors the active tab into the URL; start every mount from a clean URL.
  window.history.replaceState({}, "", "/admin/fees");
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, queryFn: async ({ queryKey }) => { const r = await apiRequestMock("GET", String(queryKey.join("/"))); if (!r.ok) throw new Error(String(r.status)); return r.json(); } } } });
  return render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><AdminFeesConsolidated initialTab="source-map" /></TooltipProvider></RoleProvider></QueryClientProvider>);
}
afterEach(() => cleanup());

describe("PP2669 B11 — readiness panel", () => {
  it("renders server rows with their states and a Fix-here link that switches tab", async () => {
    readinessMode = "mixed";
    mount();
    await waitFor(() => expect(screen.getByTestId("readiness-canonical_tier_priced")).toBeTruthy());
    expect(screen.getByTestId("readiness-state-canonical_tier_priced").textContent).toBe("connected");
    expect(screen.getByTestId("readiness-state-collective_live_package_per_category").textContent).toBe("needs attention");
    expect(screen.getByTestId("readiness-state-data_ops_applied").textContent).toBe("not measured");
    expect(screen.getByTestId("pricing-readiness-rollup").textContent).toContain("1 to fix");
    expect(screen.queryByTestId("readiness-fix-canonical_tier_priced")).toBeNull();
    fireEvent.click(screen.getByTestId("readiness-fix-collective_live_package_per_category"));
    await waitFor(() => expect(screen.getByRole("tab", { name: /Collective Subscriptions/i }).getAttribute("data-state")).toBe("active"));
  });
  it("a server failure is an explicit error, never 'all connected'", async () => {
    readinessMode = "error";
    mount();
    await waitFor(() => expect(screen.getByTestId("pricing-readiness-error")).toBeTruthy(), { timeout: 4000 });
    expect(screen.getByTestId("pricing-readiness-rollup").textContent).toContain("could not read");
  });
});
