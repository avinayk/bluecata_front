/** Release 26.94.0 third fold (G2b) — the admin review dialog: a closed fee whose cancellation was not confirmed. */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const toastSpy = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));

type Reply = { status: number; body: unknown };
type Handler = (method: string, url: string, body?: unknown) => Reply;
let handler: Handler;
const calls: Array<{ method: string; url: string; body?: unknown }> = [];

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      calls.push({ method, url, body });
      const r = handler(method, url, body);
      if (r.status >= 400) {
        const payload = r.body as { error?: string; message?: string };
        throw new actual.ApiError(r.status, payload?.message ?? "request failed", payload?.error ?? null, payload);
      }
      return { ok: true, status: r.status, json: async () => r.body, text: async () => JSON.stringify(r.body) } as unknown as Response;
    },
  };
});

import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import CollectiveApplications from "../CollectiveApplications";

function fee(state: string, extra: Record<string, unknown> = {}) {
  return { chargeId: `ch_${state}`, amountMinor: 1234, currency: "USD", status: state === "paid" ? "succeeded" : "pending", intentId: null, receivedAfter: null, state, ...extra };
}
function companyRow(extra: Record<string, unknown> = {}) {
  return {
    id: "app_co", companyName: "Northwind Robotics", companyDisplayName: "Northwind Robotics", founderName: "Sam Founder",
    status: "submitted", submittedAt: "2026-11-09T12:00:00Z", tractionMrr: 12000, asks: "Intros", applicationFee: null,
    feeRegime: "two_fees", fees: { application: fee("paid"), administrative: null }, paymentExpiresAt: null,
    sourcePromotion: null, publication: null, ...extra,
  };
}

let rows: Array<Record<string, unknown>> = [];
let hiddenCount = 0;
let post: (url: string, body?: unknown) => Reply = () => ({ status: 200, body: { ok: true } });

beforeEach(() => {
  toastSpy.mockReset();
  calls.length = 0;
  rows = [companyRow()];
  hiddenCount = 0;
  post = () => ({ status: 200, body: { ok: true } });
  handler = (method, url, body) => {
    const path = url.split("?")[0];
    if (path === "/api/guidance") return { status: 200, body: { ok: true, records: {}, missing: [] } };
    if (method === "GET" && path === "/api/admin/collective/applications") return { status: 200, body: { items: rows, count: rows.length, hiddenCount } };
    if (method === "POST") return post(path, body);
    return { status: 200, body: {} };
  };
});
afterEach(() => cleanup());

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><CollectiveApplications /></TooltipProvider></RoleProvider></QueryClientProvider>);
}
async function openRow(id = "app_co") {
  fireEvent.click(await screen.findByTestId(`row-${id}`));
  return screen.findByTestId("detail-panel");
}

import { MONEY_WAVE_D_SEED } from "@/lib/moneyCopy.waveD.generated";

const KEY = "money.collective.fee_cancel_unconfirmed";

describe("third fold G2b: Cancellation not confirmed on a closed fee", () => {
  it("shows the state line and Check payment again only on the unconfirmed fee", async () => {
    rows = [companyRow({ status: "rejected", fees: { application: fee("paid"), administrative: fee("closed", { status: "failed", intentId: "int_x", cancelUnconfirmed: true }) } })];
    mount();
    await openRow();
    const line = await screen.findByTestId("text-fee-cancel-unconfirmed-administrative");
    expect(line.textContent).toContain(MONEY_WAVE_D_SEED[KEY].title!);
    expect(line.textContent).toContain(MONEY_WAVE_D_SEED[KEY].body);
    expect(screen.queryByTestId("text-fee-cancel-unconfirmed-application")).toBeNull();
    expect(screen.getByTestId("button-fee-check-cancellation-administrative").textContent).toBe("Check payment again");
  });

  it("Check payment again posts the purpose to the check route and re-reads the row", async () => {
    rows = [companyRow({ status: "rejected", fees: { application: fee("paid"), administrative: fee("closed", { status: "failed", intentId: "int_x", cancelUnconfirmed: true }) } })];
    post = (url) => {
      rows = [companyRow({ status: "rejected", fees: { application: fee("paid"), administrative: fee("closed", { status: "failed", intentId: "int_x" }) } })];
      return { status: 200, body: { ok: true, cancel: "cancelled" } };
    };
    mount();
    await openRow();
    fireEvent.click(await screen.findByTestId("button-fee-check-cancellation-administrative"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/admin/collective/applications/app_co/fee/check-cancellation")).toBe(true));
    expect(calls.find((c) => c.url.endsWith("/fee/check-cancellation"))!.body).toEqual({ purpose: "administrative" });
    await waitFor(() => expect(screen.queryByTestId("text-fee-cancel-unconfirmed-administrative")).toBeNull());
    expect(screen.getByTestId("detail-panel")).toBeTruthy();
  });

  it("a closed fee without the flag shows neither", async () => {
    rows = [companyRow({ status: "rejected", fees: { application: fee("paid"), administrative: fee("closed", { status: "failed" }) } })];
    mount();
    await openRow();
    expect(screen.queryByTestId("text-fee-cancel-unconfirmed-administrative")).toBeNull();
    expect(screen.queryByTestId("button-fee-check-cancellation-administrative")).toBeNull();
  });

  it("a failed check is named Check failed; a changed row keeps the existing changed-row title", async () => {
    rows = [companyRow({ status: "rejected", fees: { application: fee("paid"), administrative: fee("closed", { status: "failed", intentId: "int_x", cancelUnconfirmed: true }) } })];
    post = () => ({ status: 500, body: { error: "PRESENTATION_FEE_SETTLEMENT_FAILED", message: "The payment was confirmed but could not be recorded; it will be recorded on the next confirmation." } });
    mount();
    await openRow();
    fireEvent.click(await screen.findByTestId("button-fee-check-cancellation-administrative"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0].title).toBe("Check failed");
    toastSpy.mockReset();
    post = () => ({ status: 409, body: { error: "APPLICATION_CHANGED", message: "This fee changed while it was being checked. Reload it and try again." } });
    fireEvent.click(await screen.findByTestId("button-fee-check-cancellation-administrative"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0].title).toBe("The application changed; refresh and try again");
  });
});

describe("fourth fold H2: the screen states what Check payment again found", () => {
  const unconfirmed = () => companyRow({ status: "withdrawn", fees: { application: fee("closed", { status: "failed", intentId: "int_x", cancelUnconfirmed: true }), administrative: null } });
  for (const [cancel, key, after] of [
    ["captured", "money.collective.fee_cancel_check_paid", { status: "failed", intentId: "int_x", receivedAfter: "withdrawn" }],
    ["cancelled", "money.collective.fee_cancel_check_cancelled", { status: "failed", intentId: "int_x" }],
  ] as const) {
    it(`${cancel}: the ${key} sentence is shown and the unconfirmed line goes`, async () => {
      rows = [unconfirmed()];
      post = () => {
        rows = [companyRow({ status: "withdrawn", fees: { application: fee("closed", after), administrative: null } })];
        return { status: 200, body: { ok: true, cancel, guidanceKey: key } };
      };
      mount();
      await openRow();
      fireEvent.click(await screen.findByTestId("button-fee-check-cancellation-application"));
      const line = await screen.findByTestId("text-fee-cancel-check-outcome-application");
      expect(line.textContent).toContain(MONEY_WAVE_D_SEED[key].title!);
      expect(line.textContent).toContain(MONEY_WAVE_D_SEED[key].body);
      await waitFor(() => expect(screen.queryByTestId("text-fee-cancel-unconfirmed-application")).toBeNull());
    });
  }

  it("unknown: no outcome line; the unconfirmed line and its control stay", async () => {
    rows = [unconfirmed()];
    post = () => ({ status: 200, body: { ok: true, cancel: "uncertain", guidanceKey: KEY } });
    mount();
    await openRow();
    fireEvent.click(await screen.findByTestId("button-fee-check-cancellation-application"));
    await waitFor(() => expect(calls.some((c) => c.url.endsWith("/fee/check-cancellation"))).toBe(true));
    expect(screen.queryByTestId("text-fee-cancel-check-outcome-application")).toBeNull();
    expect(await screen.findByTestId("button-fee-check-cancellation-application")).toBeTruthy();
  });
});

describe("post-build P2: Replace that found the earlier payment confirmed", () => {
  const RESOLVED_KEY = "money.collective.fee_replace_resolved_paid";
  async function pressReplace() {
    mount();
    await openRow();
    fireEvent.change(await screen.findByTestId("textarea-replace-reason"), { target: { value: "Price review" } });
    fireEvent.click(screen.getByTestId("button-replace-fee"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    return toastSpy.mock.calls[0][0] as { title: string; description: string };
  }

  it("says the earlier payment was confirmed and no replacement was made", async () => {
    rows = [companyRow({ status: "accepted", fees: { application: fee("paid"), administrative: fee("due") } })];
    post = () => ({ status: 200, body: { ok: true, resolvedAsPaid: true, fees: { application: fee("paid"), administrative: fee("paid") } } });
    const t = await pressReplace();
    expect([t.title, t.description]).toEqual([MONEY_WAVE_D_SEED[RESOLVED_KEY].title, MONEY_WAVE_D_SEED[RESOLVED_KEY].body]);
  });

  it("an ordinary replacement keeps the replacement message", async () => {
    rows = [companyRow({ status: "accepted", fees: { application: fee("paid"), administrative: fee("due") } })];
    post = () => ({ status: 200, body: { ok: true, fees: { application: fee("paid"), administrative: fee("due", { amountMinor: 4321 }) } } });
    const t = await pressReplace();
    expect(t.title).toBe("Administrative fee replaced");
  });
});
