import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const api = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("@/lib/queryClient", async (orig) => ({ ...(await orig<typeof import("@/lib/queryClient")>()), apiRequest: api.call }));
vi.mock("@/lib/guidance", () => ({
  GuidanceText: ({ k }: { k: string }) => <span data-guidance-key={k}>{k}</span>,
  useGuidance: () => ({ status: "ready", records: {}, missing: [] }),
  guidanceBody: (_g: unknown, k: string) => `[${k}]`,
}));
import { ManualHoldingsCard } from "../ManualHoldingsCard";

const URL_BASE = "/api/partner/me/spv/spv_fixture/manual-holdings";
const manual = {
  holdingId: "vmh_2", lineageId: "vmh_1", source: "manual", companyName: "Northwind Robotics", companyId: "co_n",
  instrument: { kind: "equity", securityClass: "Ordinary", sharesText: "12,500 ordinary shares" },
  costMinor: 5000000, currency: "USD", acquiredAt: "2025-03-01", status: "active", evidenceRef: "Share certificate 14",
};
const deployment = { holdingId: "dep_1", lineageId: "dep_1", source: "deployment", companyName: "Acme", companyId: "co_n", instrument: { kind: "equity" }, costMinor: 100000, currency: "USD", acquiredAt: "2026-01-02T00:00:00Z", status: "deployed" };
const record = { lineageId: "vmh_1", companyName: "Northwind Robotics", crmContactId: null, instrument: manual.instrument, amountMinor: 5000000, currency: "USD", acquiredAt: "2025-03-01", evidenceRef: "Share certificate 14", status: "active" };

function respond(data: Record<string, unknown>) {
  api.call.mockImplementation(async (method: string) => method === "GET" ? { json: async () => data } : { json: async () => ({ ok: true }) });
}
function mount(canWrite = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><ManualHoldingsCard spvId="spv_fixture" currency="USD" canWrite={canWrite} /></QueryClientProvider>);
}
afterEach(() => { cleanup(); api.call.mockReset(); });

describe("W2-01 holdings card", () => {
  it("lists both sources with their labels, the same-company note and the empty issuer position block", async () => {
    respond({ holdings: [record], changes: [], notes: [{ lineageId: "vmh_1", companyId: "co_n", deploymentIds: ["dep_1"], guidanceKey: "holding.manual.same_company_note" }], vehicleHoldings: [deployment, manual], issuerPositions: [] });
    mount();
    expect((await screen.findByTestId("holding-source-vmh_1")).textContent).toBe("Recorded by the sponsor");
    expect(screen.getByTestId("holding-source-dep_1").textContent).toBe("Invested through Capavate");
    expect(screen.getByTestId("holding-vmh_1").textContent).toContain("$50,000.00");
    expect(screen.getByTestId("holding-same-company-vmh_1").querySelector("[data-guidance-key]")?.getAttribute("data-guidance-key")).toBe("holding.manual.same_company_note");
    expect(screen.getByTestId("issuer-positions-none").querySelector("[data-guidance-key]")?.getAttribute("data-guidance-key")).toBe("holding.manual.issuer_none");
    expect(screen.queryByTestId("holding-correct-dep_1")).toBeNull();
    expect(api.call).toHaveBeenCalledWith("GET", URL_BASE);
  });

  it("shows the issuer's ledger position when there is one", async () => {
    respond({ holdings: [], changes: [], notes: [], vehicleHoldings: [deployment], issuerPositions: [{ companyId: "co_n", instrumentClass: "Common", sharesText: "1000", computedAt: "2026-11-01T10:00:00Z" }] });
    mount();
    expect((await screen.findByTestId("issuer-position-co_n")).textContent).toBe("Common: 1000, as computed on 2026-11-01");
  });

  it("records a holding with the cost in minor units, and a correction and removal carry the reason", async () => {
    respond({ holdings: [record], changes: [], notes: [], vehicleHoldings: [manual], issuerPositions: [] });
    mount();
    fireEvent.click(await screen.findByTestId("manual-holding-add"));
    const form = screen.getByTestId("manual-holding-form-record");
    const set = (k: string, v: string) => fireEvent.change(form.querySelector(`[data-testid="manual-holding-${k}"]`)!, { target: { value: v } });
    set("companyName", "Harbour Labs"); set("amount", "1250.50"); set("acquiredAt", "2024-06-30"); set("evidenceRef", "Stock ledger extract"); set("reason", "Held before joining");
    set("currency", "EUR");
    expect(screen.getByTestId("manual-holding-currency-mismatch")).toBeTruthy();
    set("currency", "USD");
    fireEvent.click(screen.getByTestId("manual-holding-submit-record"));
    await waitFor(() => expect(api.call).toHaveBeenCalledWith("POST", URL_BASE, expect.objectContaining({ companyName: "Harbour Labs", amountMinor: 125050, currency: "USD", acquiredAt: "2024-06-30", evidenceRef: "Stock ledger extract", reason: "Held before joining", instrument: { kind: "equity" } })));

    fireEvent.click(await screen.findByTestId("holding-remove-vmh_1"));
    fireEvent.change(screen.getByTestId("manual-holding-removal-reason"), { target: { value: "Sold in 2026" } });
    fireEvent.click(screen.getByTestId("manual-holding-submit-remove"));
    await waitFor(() => expect(api.call).toHaveBeenCalledWith("POST", `${URL_BASE}/vmh_1/removal`, { reason: "Sold in 2026" }));

    fireEvent.click(await screen.findByTestId("holding-correct-vmh_1"));
    const corr = screen.getByTestId("manual-holding-form-correct");
    expect((corr.querySelector('[data-testid="manual-holding-amount"]') as HTMLInputElement).value).toBe("50000.00");
    fireEvent.change(corr.querySelector('[data-testid="manual-holding-amount"]')!, { target: { value: "64000" } });
    fireEvent.change(corr.querySelector('[data-testid="manual-holding-reason"]')!, { target: { value: "Restated" } });
    fireEvent.click(screen.getByTestId("manual-holding-submit-correct"));
    await waitFor(() => expect(api.call).toHaveBeenCalledWith("POST", `${URL_BASE}/vmh_1/corrections`, expect.objectContaining({ amountMinor: 6400000, reason: "Restated" })));
  });

  it("an amount that is not exact in the currency is refused in the form and nothing is sent", async () => {
    respond({ holdings: [], changes: [], notes: [], vehicleHoldings: [], issuerPositions: [] });
    mount();
    fireEvent.click(await screen.findByTestId("manual-holding-add"));
    fireEvent.change(screen.getByTestId("manual-holding-amount"), { target: { value: "10.005" } });
    fireEvent.click(screen.getByTestId("manual-holding-submit-record"));
    expect((await screen.findByTestId("manual-holding-refusal")).textContent).toContain("[holding.manual.amount_format]");
    expect(api.call.mock.calls.every((c) => c[0] === "GET")).toBe(true);
  });

  it("a reader without write access sees no controls, and a refused read shows nothing", async () => {
    respond({ holdings: [record], changes: [], notes: [], vehicleHoldings: [manual], issuerPositions: [] });
    const first = mount(false);
    await screen.findByTestId("manual-holdings-card");
    expect(screen.queryByTestId("manual-holding-add")).toBeNull();
    expect(screen.queryByTestId("holding-correct-vmh_1")).toBeNull();
    first.unmount();
    api.call.mockRejectedValue(new Error("403"));
    mount();
    await waitFor(() => expect(api.call).toHaveBeenCalled());
    expect(screen.queryByTestId("manual-holdings-card")).toBeNull();
  });

  it("an answer without the holdings lists shows nothing and does not throw", async () => {
    respond({});
    mount();
    await waitFor(() => expect(api.call).toHaveBeenCalled());
    expect(screen.queryByTestId("manual-holdings-card")).toBeNull();
    cleanup();
    respond({ vehicleHoldings: [manual] });
    mount();
    expect(await screen.findByTestId("holding-vmh_1")).toBeTruthy();
  });
});
