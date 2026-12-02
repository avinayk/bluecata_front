/**
 * Group A (R-C-16, A-WC-14, G12): the member billing panel quotes the member's live package and lists settled
 * dues from the payment ledger. Opposite poles: with no live package the legacy schedule line stays; a dues row
 * whose amount is not proven shows the not-on-record wording, never a zero.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemberBillingPanel } from "../MemberBillingPanel";
import { MONEY_UNAVAILABLE } from "@/lib/moneyDisplay";
import { ApiError } from "@/lib/queryClient";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}

let tier: unknown;
let entries: unknown;
let quoteFault: boolean;
let tierFault: boolean;
let guidanceRecords: Record<string, { title?: string; body: string }>;
const quote = {
  ok: true, quoteOnly: true, tier: "standard",
  lines: [
    { feeKind: "membership_dues", resolved: { amountMinor: 99900, currency: "USD", cadence: "annual", scheduleId: "s1", computedVia: "flat" }, error: null },
    { feeKind: "event_fee", resolved: { amountMinor: 2500, currency: "USD", cadence: "per_event", scheduleId: "s2", computedVia: "flat" }, error: null },
  ],
  byCurrency: { USD: 102400 },
};

beforeEach(() => {
  tier = { slug: "standard", key: "k", amountMinor: 120000, currency: "USD", billingPeriod: "annual", fromDb: true, source: "admin", packageId: "pkg_live" };
  entries = { ok: true, entries: [], byCurrency: {}, total: 0 };
  quoteFault = false;
  tierFault = false;
  guidanceRecords = {};
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async (_m: string, url: string) => {
    if (url === "/api/collective/gate-state") return jsonResponse({ ok: true, isMember: true, accessAllowed: true, denialReason: null });
    if (url.startsWith("/api/guidance")) return jsonResponse({ ok: true, records: guidanceRecords, missing: [] });
    if (url === "/api/collective/me/payment-quote") {
      if (quoteFault) throw new ApiError(500, "schedule read failed", "resolve_failed", { ok: false, error: "resolve_failed" });
      return jsonResponse(quote);
    }
    if (url === "/api/collective/me/payment-entries") return jsonResponse(entries);
    if (url === "/api/collective/me/invoices") return jsonResponse({ ok: true, invoices: [], total: 0 });
    if (url === "/api/collective/member-tier") {
      if (tierFault) throw new ApiError(503, "tier read failed", "TIER_UNAVAILABLE", { ok: false, code: "TIER_UNAVAILABLE" });
      return jsonResponse(tier);
    }
    throw new Error(`unexpected request ${url}`);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemberBillingPanel /></QueryClientProvider>);
}

describe("live package quote", () => {
  it("quotes the live package and does not show the schedule's dues line beside it", async () => {
    renderPanel();
    const pkg = await screen.findByTestId("member-billing-package");
    expect(pkg.textContent).toMatch(/1,200\.00/);
    expect(pkg.textContent).toMatch(/annual/);
    expect(screen.queryByTestId("member-billing-quote-line-membership_dues")).toBeNull();
    expect(screen.getByTestId("member-billing-quote-line-event_fee")).toBeTruthy();
    /* totals: 1,200.00 + 25.00, not the schedule's 1,024.00 */
    expect(screen.getByTestId("member-billing-quote-totals").textContent).toMatch(/1,225\.00/);
  });

  it("without a live package the schedule line and its totals stay as before", async () => {
    tier = { slug: "standard", key: "k", amountMinor: 99900, currency: "USD", billingPeriod: "annual", fromDb: true };
    renderPanel();
    await screen.findByTestId("member-billing-quote-line-membership_dues");
    expect(screen.queryByTestId("member-billing-package")).toBeNull();
    expect(screen.getByTestId("member-billing-quote-totals").textContent).toMatch(/1,024\.00/);
  });
});

describe("settled dues from the payment ledger", () => {
  it("lists a paid dues entry with its receipt reference and no raw id in the text", async () => {
    entries = {
      ok: true,
      entries: [
        { id: "pled_collective_abc", entryKind: "membership_dues", amountMinor: 120000, currency: "USD", status: "paid", invoiceId: null, description: null, period: null, createdAt: "2026-11-01T00:00:00.000Z", paidAt: "2026-11-01T00:00:00.000Z", receiptRef: "pled_collective_abc", source: "payment_ledger" },
        { id: "pled_collective_def", entryKind: "membership_dues", amountMinor: null, currency: null, status: "paid", invoiceId: null, description: null, period: null, createdAt: "2025-11-01T00:00:00.000Z", paidAt: "2025-11-01T00:00:00.000Z", receiptRef: "pled_collective_def", source: "payment_ledger" },
      ],
      byCurrency: { USD: { pending: 0, paid: 120000, invoiced: 0 } },
      total: 2,
    };
    renderPanel();
    const e1 = await screen.findByTestId("member-billing-entry-pled_collective_abc");
    expect(e1.getAttribute("data-receipt-ref")).toBe("pled_collective_abc");
    expect(e1.textContent).toMatch(/Membership dues/);
    expect(e1.textContent).toMatch(/paid/);
    expect(e1.textContent).toMatch(/1,200\.00/);
    expect(e1.textContent).not.toMatch(/pled_/);
    const e2 = screen.getByTestId("member-billing-entry-pled_collective_def");
    expect(e2.textContent).toContain(MONEY_UNAVAILABLE);
    expect(e2.textContent).not.toMatch(/0\.00/);
    expect(screen.queryByTestId("member-billing-entries-empty")).toBeNull();
  });
});

/* Wave C fold (review 13): the two reads are scoped to their own lines. */
describe("live package and legacy schedule failures stay apart", () => {
  it("a failed schedule quote still shows the separately read live package price", async () => {
    quoteFault = true;
    renderPanel();
    const pkg = await screen.findByTestId("member-billing-package");
    expect(pkg.textContent).toMatch(/1,200\.00/);
    expect(await screen.findByTestId("member-billing-quote-error")).toBeTruthy();
    expect(screen.getByTestId("member-billing-schedule-unavailable")).toBeTruthy();
    expect(screen.queryByTestId("member-billing-quote-line-membership_dues")).toBeNull();
  });

  it("a failed live-package read marks the schedule's dues figure unverified, not current", async () => {
    tierFault = true;
    renderPanel();
    const line = await screen.findByTestId("member-billing-quote-line-membership_dues");
    await screen.findByTestId("member-billing-package-unverified");
    expect(line.querySelector('[data-testid="member-billing-package-unverified"]')).toBeTruthy();
    expect(screen.queryByTestId("member-billing-package")).toBeNull();
    /* the other legacy line is untouched */
    expect(screen.getByTestId("member-billing-quote-line-event_fee").textContent).toMatch(/25\.00/);
  });
});

/* Wave C fold (review 9): the live quote and settled-dues labels come from guidance records. */
describe("labels come from guidance", () => {
  it("the dues label, the total label and the settled status word read their records", async () => {
    guidanceRecords = {
      "collective.billing.membership_dues_label": { title: "Annual membership", body: "Annual membership" },
      "collective.billing.total_label": { title: "Sum in {currency}", body: "Sum in {currency}" },
      "collective.billing.entry_status.paid": { title: "Settled", body: "Settled" },
    };
    entries = {
      ok: true,
      entries: [
        { id: "pled_collective_g1", entryKind: "membership_dues", amountMinor: 120000, currency: "USD", status: "paid", invoiceId: null, description: null, period: null, createdAt: "2026-11-01T00:00:00.000Z", paidAt: "2026-11-01T00:00:00.000Z", receiptRef: "pled_collective_g1", source: "payment_ledger" },
      ],
      byCurrency: { USD: { pending: 0, paid: 120000, invoiced: 0 } },
      total: 1,
    };
    renderPanel();
    const e1 = await screen.findByTestId("member-billing-entry-pled_collective_g1");
    await screen.findByText(/Sum in USD/);
    expect(screen.getByTestId("member-billing-package").textContent).toMatch(/Annual membership/);
    expect(e1.textContent).toMatch(/Annual membership/);
    expect(e1.textContent).toMatch(/Settled/);
    expect(screen.getByTestId("member-billing-entry-totals").textContent).toMatch(/Settled/);
  });
});
