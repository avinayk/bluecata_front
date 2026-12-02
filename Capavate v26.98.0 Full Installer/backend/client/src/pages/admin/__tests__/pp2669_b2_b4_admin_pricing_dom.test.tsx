/**
 * PP2669 · B2 / B4-a / B4-b — admin Pricing DOM.
 *
 *   B2   Subscriptions: a "Standing" column from GET /api/admin/company-standings
 *        (canonical label + "Legacy record: …" sub-line), the standing roll-up
 *        line, and an explicit "Standing unavailable" refusal when it fails.
 *   B4-a Invoices: disposition badge; "Hide test & void" ON by default with the
 *        hidden count named; unchecking shows them; the totals line states what
 *        it leaves out.
 *   B4-b Refund dialog: record-only note; Confirm stays disabled until amount
 *        (≤ refundable), reason AND the Airwallex reference are present; the body
 *        sent carries amountMinor + externalReference.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/lib/queryClient";
import { TooltipProvider } from "@/components/ui/tooltip";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import { SubscriptionsTab, InvoicesTab, BillingMetricsTab } from "../Pricing";

function json(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

function mount(node: React.ReactNode, routes: Record<string, (method: string, body?: unknown) => unknown>) {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    for (const [pattern, fn] of Object.entries(routes)) {
      if (new RegExp(pattern).test(url)) return json(await fn(method, body));
    }
    return json({});
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>{node}</TooltipProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  apiRequestMock.mockReset();
});

const SUBS = [
  { companyId: "co_paid", status: "active", plan: "founder_pro", annualAmountMinor: 84_000, currency: "USD", renewsOn: "2027-01-01", cardLast4: null, invoicesCount: 1, version: 1, revisionHash: "h", updatedAt: "2026-01-01", updatedBy: "x" },
  { companyId: "co_legacy", status: "active", plan: "founder_scale", annualAmountMinor: 240_000, currency: "USD", renewsOn: "2027-01-01", cardLast4: null, invoicesCount: 0, version: 1, revisionHash: "h", updatedAt: "2026-01-01", updatedBy: "x" },
];
const STANDINGS = {
  standings: [
    { companyId: "co_paid", state: "active_annual", label: "Capavate Annual", source: "canonical", periodEnd: "2027-01-01", legacyRecord: { planId: "founder_pro", status: "active" } },
    { companyId: "co_legacy", state: "unsubscribed", label: "Unsubscribed", source: "none", legacyRecord: { planId: "founder_scale", status: "active" } },
  ],
  summary: { paidAnnualCompanies: 1, cancelAtPeriodEndCompanies: 0, compedCompanies: 0, unsubscribedCompanies: 1, paidAnnualArrByCurrencyMinor: { USD: 84_000 }, nonAnnualCyclePaidCompanies: 0, testChargeRowsExcluded: 0, w230ExcludedCompanies: 0 },
};

describe("PP2669 B2 — admin Subscriptions: canonical Standing column", () => {
  it("renders the Standing header, the canonical label, the legacy sub-line and the roll-up", async () => {
    mount(<SubscriptionsTab />, {
      "/api/admin/subscriptions$": () => ({ subscriptions: SUBS }),
      "/api/admin/company-standings": () => STANDINGS,
    });
    await screen.findByTestId("badge-standing-co_paid");
    expect(within(screen.getByTestId("table-subscriptions")).getByText("Standing")).toBeTruthy();
    expect(screen.getByTestId("badge-standing-co_paid").textContent).toBe("Capavate Annual");
    expect(screen.getByTestId("badge-standing-co_legacy").textContent).toBe("Unsubscribed");
    // the legacy "founder scale · active" row is NOT presented as billing state
    expect(screen.getByTestId("text-legacy-record-co_legacy").textContent).toBe("Legacy record: founder scale · active (not the billing state)");
    const summary = screen.getByTestId("text-standing-summary").textContent ?? "";
    expect(summary).toContain("1 Capavate Annual");
    expect(summary).toContain("1 Unsubscribed");
    expect(summary).toContain("legacy record, not the billing state");
    expect(screen.getByTestId("button-set-standing-co_paid")).toBeTruthy();
  });

  it("a failed standing load is named per row — never a guessed badge", async () => {
    mount(<SubscriptionsTab />, {
      "/api/admin/subscriptions$": () => ({ subscriptions: SUBS }),
      "/api/admin/company-standings": () => { throw new ApiError(500, "boom", null, { ok: false }); },
    });
    await screen.findByTestId("text-standing-unavailable-co_paid");
    expect(screen.queryByTestId("badge-standing-co_paid")).toBeNull();
    expect(screen.getByTestId("text-standing-summary").textContent).toMatch(/could not be loaded/);
  });
});

const INVOICES = [
  { id: "inv_real", invoiceNumber: "CAP-1", companyId: "co_a", planLabel: "Capavate Annual", periodStart: "2026-01-01", periodEnd: "2026-12-31", amountMinor: 84_000, currency: "USD", taxMinor: 0, totalMinor: 84_000, status: "paid", issuedAt: "2026-01-01", lineItems: [], hash: "h", disposition: null, refundedMinor: 0, refundableMinor: 84_000 },
  { id: "inv_test", invoiceNumber: "CAP-2", companyId: "co_t", planLabel: "Capavate Annual", periodStart: "2026-01-01", periodEnd: "2026-12-31", amountMinor: 1, currency: "USD", taxMinor: 0, totalMinor: 1, status: "paid", issuedAt: "2026-01-01", lineItems: [], hash: "h", disposition: { kind: "test_charge", label: "Test charge", reason: "PP2669 B4-a", createdAt: "2026-10-21", createdBy: "system" } },
  { id: "inv_void", invoiceNumber: "CAP-3", companyId: "co_t", planLabel: "Capavate Annual", periodStart: "2026-01-01", periodEnd: "2026-12-31", amountMinor: 84_000, currency: "USD", taxMinor: 0, totalMinor: 84_000, status: "void", issuedAt: "2026-01-01", lineItems: [], hash: "h", disposition: { kind: "void_unbacked", label: "Void (unbacked)", reason: "PP2669 B4-a", createdAt: "2026-10-21", createdBy: "system" } },
];
const INVOICE_LIST = { invoices: INVOICES, total: 3, totalsByCurrencyMinor: { USD: 84_000 }, totalsExcluded: { void_unbacked: 1, test_charge: 1, void: 0 } };

describe("PP2669 B4-a — admin Invoices: disposition badge, hide test & void, totals", () => {
  it("hides test & void by default, names the hidden count, shows them when unchecked", async () => {
    mount(<InvoicesTab />, { "/api/admin/invoices\\?": () => INVOICE_LIST });
    await screen.findByTestId("row-inv-inv_real");
    const toggle = screen.getByTestId("toggle-hide-test-void") as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    expect(screen.queryByTestId("row-inv-inv_test")).toBeNull();
    expect(screen.queryByTestId("row-inv-inv_void")).toBeNull();
    expect(screen.getByTestId("text-invoices-hidden").textContent).toContain("2 hidden");
    const totals = screen.getByTestId("text-invoice-totals").textContent ?? "";
    expect(totals).toContain("$840.00");
    expect(totals).toContain("1 test charge(s), 1 void (unbacked), 0 other void");

    fireEvent.click(toggle);
    await screen.findByTestId("row-inv-inv_test");
    expect(screen.getByTestId("badge-disposition-inv_test").textContent).toBe("Test charge");
    expect(screen.getByTestId("badge-disposition-inv_void").textContent).toBe("Void (unbacked)");
    expect(screen.queryByTestId("text-invoices-hidden")).toBeNull();
    expect(screen.getByTestId("button-unmark-test-inv_test")).toBeTruthy();
    expect(screen.getByTestId("button-restore-inv_void")).toBeTruthy();
    expect(screen.queryByTestId("badge-disposition-inv_real")).toBeNull();
  });
});

describe("PP2669 B4-b — refund dialog is record-only and bounded", () => {
  it("Confirm is disabled until a valid amount, a reason and the Airwallex reference are given", async () => {
    let posted: any = null;
    mount(<InvoicesTab />, {
      "/api/admin/invoices\\?": () => INVOICE_LIST,
      "/api/admin/invoices/inv_real/refund": (_m, body) => { posted = body; return { ok: true }; },
    });
    fireEvent.click(await screen.findByTestId("button-refund-inv_real"));
    await screen.findByTestId("text-refund-record-only");
    const confirm = () => screen.getByTestId("button-confirm-refund") as HTMLButtonElement;
    expect(confirm().disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-refund-reason"), { target: { value: "Customer request" } });
    fireEvent.change(screen.getByTestId("input-refund-amount"), { target: { value: "840.01" } }); // above refundable
    fireEvent.change(screen.getByTestId("input-refund-reference"), { target: { value: "rfd_123" } });
    expect(confirm().disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-refund-amount"), { target: { value: "120.00" } });
    fireEvent.change(screen.getByTestId("input-refund-reference"), { target: { value: " " } });
    expect(confirm().disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-refund-reference"), { target: { value: "rfd_123" } });
    expect(confirm().disabled).toBe(false);
    fireEvent.click(confirm());
    await waitFor(() => expect(posted).not.toBeNull());
    expect(posted).toEqual({ reason: "Customer request", amountMinor: 12_000, externalReference: "rfd_123" });
  });
});

describe("PP2669 B2 — Billing Metrics: the company-standing measure beside the legacy tiles", () => {
  it("counts companies by canonical standing and states per-currency annual amounts", async () => {
    mount(<BillingMetricsTab />, {
      "/api/admin/subscriptions$": () => ({ subscriptions: SUBS }),
      "/api/admin/company-standings": () => ({ ...STANDINGS, summary: { ...STANDINGS.summary, testChargeRowsExcluded: 2 } }),
    });
    const card = await screen.findByTestId("metric-paid-annual-companies");
    expect(card.textContent).toBe("Paid Capavate Annual1");
    expect(screen.getByTestId("metric-unsubscribed-companies").textContent).toBe("Unsubscribed1");
    expect(screen.getByTestId("text-paid-annual-USD").textContent).toContain("$840.00");
    expect(screen.getByTestId("text-company-standing-scope").textContent).toContain("2 test-charge row(s) are left out");
    // the legacy tiles still mount (two measures, both labelled)
    expect(screen.getByTestId("card-metric-mrr")).toBeTruthy();
  });

  it("a failed standing load is an explicit refusal, not a zero", async () => {
    mount(<BillingMetricsTab />, {
      "/api/admin/subscriptions$": () => ({ subscriptions: SUBS }),
      "/api/admin/company-standings": () => { throw new ApiError(500, "boom", null, { ok: false }); },
    });
    await screen.findByTestId("text-company-standing-error");
    expect(screen.queryByTestId("metric-paid-annual-companies")).toBeNull();
  });
});
