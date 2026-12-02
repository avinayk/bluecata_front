import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SpvDetailTabs } from "../SpvDetailTabs";

const { calls } = vi.hoisted(() => ({ calls: [] as Array<{ method: string; url: string; body: unknown }> }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/queryClient", async () => ({
  ...await vi.importActual<object>("@/lib/queryClient"),
  apiRequest: async (method: string, url: string, body?: unknown) => {
    calls.push({ method, url, body });
    const payload = url.includes("/esignature/config") ? { providers: ["internal"] }
      : url.includes("/esignature") ? { envelopes: [] }
      : url.endsWith("/gp-confirm") ? { subscription: { status: "committed" } } : {};
    return { ok: true, status: 200, json: async () => payload, text: async () => JSON.stringify(payload) };
  },
}));

afterEach(() => { cleanup(); calls.length = 0; });

function mount(canWrite = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const changed = vi.fn();
  const detail: any = {
    spv: { status: "open", jurisdiction: "delaware", lpVisibility: "own_only", terms: {} },
    mandate: { mode: "deal_specific" }, fees: [], documents: [], deployments: [], distributions: [], transfers: [],
    register: ["lp_one", "lp_two", "lp_three"].map((investorId) => ({ investorId, commitmentMinor: 10000, ownershipPct: 0 })),
    subscriptions: [
      { id: "sub_soft", investorId: "lp_one", commitmentMinor: 10000, status: "soft_circled" },
      { id: "sub_gp", investorId: "lp_two", commitmentMinor: 20000, status: "founder_confirmed" },
      { id: "sub_done", investorId: "lp_three", commitmentMinor: 30000, status: "committed" },
    ],
  };
  render(<QueryClientProvider client={qc}><SpvDetailTabs spvId="spv_g4" detail={detail} currency="USD" canWrite={canWrite} onChanged={changed} /></QueryClientProvider>);
  const tab = screen.getByTestId("spv-tab-lps");
  fireEvent.mouseDown(tab);
  fireEvent.click(tab);
  return changed;
}

describe("W0-06 reachable GP confirmation", () => {
  it("mounts only the two eligible subscription controls inside the matching LP rows and posts both affirmations", async () => {
    const changed = mount();
    const panel = await screen.findByTestId("spv-gp-confirm-sub_soft");
    expect(panel.closest('[data-testid="spv-lp-row-lp_one"]')).toBeTruthy();
    expect(screen.getByTestId("spv-gp-confirm-sub_gp")).toBeTruthy();
    expect(screen.queryByTestId("spv-gp-confirm-sub_done")).toBeNull();
    const ui = within(panel);
    const submit = ui.getByTestId("gp-offline-confirmation-submit") as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(ui.getByTestId("gp-offline-confirmation-docs"));
    expect(submit.disabled).toBe(true);
    fireEvent.click(ui.getByTestId("gp-offline-confirmation-funds"));
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await waitFor(() => expect(calls.find((c) => c.url.endsWith("/subscriptions/sub_soft/gp-confirm"))).toMatchObject({
      method: "POST", body: { documentsSigned: true, fundsReceived: true },
    }));
    await waitFor(() => expect(changed).toHaveBeenCalledOnce());
  });

  it("keeps both mounted controls disabled for a read-only seat", async () => {
    mount(false);
    await screen.findByTestId("spv-gp-confirm-sub_soft");
    for (const button of screen.getAllByTestId("gp-offline-confirmation-submit")) expect((button as HTMLButtonElement).disabled).toBe(true);
    for (const checkbox of screen.getAllByTestId("gp-offline-confirmation-docs")) expect((checkbox as HTMLInputElement).disabled).toBe(true);
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });
});
