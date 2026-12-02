/**
 * Release 26.94.0 (notifications, N10 point 7) — both admin cards that show the provider notification address now
 * show the two addresses, the general one from the server answer, and no longer show the older address
 * (/api/webhooks/payment-gateway with nothing after it), which must never be registered. Mocked-network jsdom DOM.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const GATEWAY = { name: "airwallex", mode: "test", supportedMethods: ["card"], webhookUrl: "/api/webhooks/payment-gateway", version: "2.0", defaultGateway: "airwallex", defaultWebhookUrl: "/api/webhooks/payment-gateway/airwallex" };
const ROUTES: Record<string, unknown> = {
  "/api/admin/pricing-models": { ok: true, models: [] },
  "/api/admin/subscriptions": { ok: true, subscriptions: [] },
  "/api/admin/invoices": { ok: true, invoices: [], total: 0 },
  "/api/admin/payments": { ok: true, items: [], total: 0, limit: 50, offset: 0 },
  "/api/admin/payment-gateway/config": { ok: true, gateway: GATEWAY },
  "/api/admin/payment-gateway/webhook-events": { ok: true, events: [] },
  "/api/admin/payment-gateway/diagnostics": { ok: true, counts: { reconcile_poll: 0, rejected_signature: 0, rejected_unconfigured: 0, total: 0 }, latest: [], retentionRows: 10000 },
  "/api/guidance": { ok: true, records: {}, missing: [] },
};
const pathOf = (url: string) => new URL(url, "http://fixture.invalid").pathname;
const mk = (status: number, body: unknown) =>
  ({ ok: status < 400, status, headers: new Headers({ "content-type": "application/json" }), json: async () => body, text: async () => JSON.stringify(body), clone() { return this; } }) as unknown as Response;
const apiRequestMock = vi.fn(async (_m: string, url: string) => {
  const p = pathOf(String(url));
  /* Any other read is refused as the real apiRequest refuses a 404, so the other cards on the tab show their own
     error state instead of reading a shape the fixture does not provide. */
  if (!Object.prototype.hasOwnProperty.call(ROUTES, p)) throw new Error(`404: not in fixture ${p}`);
  return mk(200, JSON.parse(JSON.stringify(ROUTES[p])));
});
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...a: [string, string]) => apiRequestMock(...a) };
});
vi.stubGlobal("fetch", vi.fn(async (input: unknown) => apiRequestMock("GET", typeof input === "string" ? input : String((input as { url?: string })?.url ?? input))));

import AdminPricing from "../Pricing";
import AdminFeesConsolidated from "../AdminFeesConsolidated";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

function mount(node: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, queryFn: async ({ queryKey }) => (await apiRequestMock("GET", String(queryKey.join("/")))).json() } } });
  return render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider>{node}</TooltipProvider></RoleProvider></QueryClientProvider>);
}
afterEach(() => cleanup());

function expectBothAddresses(scope: HTMLElement) {
  expect(screen.getByTestId("text-webhook-endpoint-subscriptions").textContent).toBe("Subscriptions: /api/webhooks/payment-gateway/airwallex");
  expect(screen.getByTestId("text-webhook-endpoint-collective").textContent).toBe("Collective: /api/airwallex/webhook/collective");
  expect(scope.textContent).toContain("Webhook endpoints");
  // The older address is no longer shown anywhere on the card.
  for (const code of Array.from(scope.querySelectorAll("code"))) expect(code.textContent?.trim()).not.toBe("/api/webhooks/payment-gateway");
}

describe("notifications — the gateway card on the Pricing page", () => {
  it("shows the two notification addresses and not the older one", async () => {
    mount(<AdminPricing />);
    const trigger = await screen.findByTestId("tab-payment-gateway");
    fireEvent.mouseDown(trigger, { button: 0 });
    fireEvent.click(trigger);
    const row = await screen.findByTestId("row-webhook-endpoints");
    expectBothAddresses(row.parentElement as HTMLElement);
  });
});

describe("notifications — the gateway card on the Settings & switches tab", () => {
  it("shows the two notification addresses and not the older one", async () => {
    mount(<AdminFeesConsolidated initialTab="config" />);
    await waitFor(() => expect(screen.getByTestId("gateway-config-values")).toBeTruthy());
    expectBothAddresses(screen.getByTestId("gateway-config-values"));
  });
});
