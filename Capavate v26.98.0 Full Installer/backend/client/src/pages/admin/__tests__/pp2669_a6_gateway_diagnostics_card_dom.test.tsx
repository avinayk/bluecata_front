/**
 * PP2669 · WAVE A · A6 (PP-11) — the admin "Gateway diagnostics" card, mounted for real.
 *  - renders the server's camelCase rows (intentRef / statusCode / receivedAt) — Wave A review
 *    (Sol 3 / Opus 3 / Grok) caught a snake_case mismatch that blanked every row;
 *  - a 503 from the diagnostics store is shown as an error, never as "no events" (Sol 4).
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let diagMode: "rows" | "error" = "rows";
const ROUTES: Record<string, unknown> = {
  "/api/admin/pricing-models": { ok: true, models: [] },
  "/api/admin/subscriptions": { ok: true, subscriptions: [] },
  "/api/admin/invoices": { ok: true, invoices: [], total: 0 },
  "/api/admin/payments": { ok: true, items: [], total: 0, limit: 50, offset: 0 },
  "/api/admin/payment-gateway/config": { ok: true, gateway: { name: "airwallex", mode: "test", supportedMethods: [], webhookUrl: "", version: "0" } },
  "/api/admin/payment-gateway/webhook-events": { ok: true, events: [] },
};
const DIAG = {
  ok: true,
  counts: { reconcile_poll: 2, rejected_signature: 1, rejected_unconfigured: 0, total: 3 },
  latest: [
    { id: "pgd_1", outcome: "rejected_signature", intentRef: "int_abc123", receivedAt: "2026-10-21T10:00:00.000Z", statusCode: 401, sourceIpHash: "h", signatureHeaderPresent: 1, bodySha256: "s", bodyBytes: 10 },
    { id: "pgd_2", outcome: "reconcile_poll", intentRef: null, receivedAt: "2026-10-21T11:00:00.000Z", statusCode: 200, sourceIpHash: "h", signatureHeaderPresent: 0, bodySha256: "s", bodyBytes: 0 },
  ],
  retentionRows: 10000,
};
const pathOf = (url: string) => new URL(url, "http://fixture.invalid").pathname;
const mk = (status: number, body: unknown) =>
  ({ ok: status < 400, status, headers: new Headers({ "content-type": "application/json" }), json: async () => body, text: async () => JSON.stringify(body), clone() { return this; } }) as unknown as Response;
const apiRequestMock = vi.fn(async (_m: string, url: string) => {
  const p = pathOf(String(url));
  if (p === "/api/admin/payment-gateway/diagnostics") {
    return diagMode === "rows" ? mk(200, DIAG) : mk(503, { ok: false, error: "diagnostics_unavailable" });
  }
  return mk(200, Object.prototype.hasOwnProperty.call(ROUTES, p) ? ROUTES[p] : { ok: true });
});
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...a: [string, string]) => apiRequestMock(...a) };
});
vi.stubGlobal("fetch", vi.fn(async (input: unknown) => apiRequestMock("GET", typeof input === "string" ? input : String((input as { url?: string })?.url ?? input))));

import AdminPricing from "../Pricing";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, queryFn: async ({ queryKey }) => (await apiRequestMock("GET", String(queryKey.join("/")))).json() } } });
  return render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><AdminPricing /></TooltipProvider></RoleProvider></QueryClientProvider>);
}
afterEach(() => cleanup());

async function openGatewayTab() {
  mount();
  const trigger = await screen.findByTestId("tab-payment-gateway");
  // Radix Tabs activate on pointer/mouse down, not click.
  fireEvent.mouseDown(trigger, { button: 0 });
  fireEvent.click(trigger);
  await waitFor(() => expect(screen.getByTestId("card-gateway-diagnostics")).toBeTruthy());
}

describe("PP2669 A6 — gateway diagnostics card", () => {
  it("renders counts and camelCase rows from the server", async () => {
    diagMode = "rows";
    await openGatewayTab();
    await waitFor(() => expect(screen.getByTestId("diag-count-rejected_signature").textContent).toContain("1"));
    expect(screen.getByTestId("diag-count-reconcile_poll").textContent).toContain("2");
    const row = screen.getByTestId("diag-row-pgd_1");
    expect(row.textContent).toContain("int_abc123");
    expect(row.textContent).toContain("401");
    expect(screen.getByTestId("diag-row-pgd_2").textContent).toContain("—"); // null intentRef is shown as a dash, not blank
    expect(screen.queryByTestId("diag-empty")).toBeNull();
  });
  it("a 503 from the store is an error state, not 'no events'", async () => {
    diagMode = "error";
    await openGatewayTab();
    await waitFor(() => expect(screen.getByTestId("diag-error")).toBeTruthy());
    expect(screen.queryByTestId("diag-empty")).toBeNull();
  });
});
