/**
 * Wave 6 · ADM-03 CP (LD-W6-34) · the admin Partner P&L never states money it has no currency for as US dollars.
 * The four scope sentences (no entries, all unrecorded, one currency, several currencies), a CAD row rendered in CAD,
 * a row with no recorded currency rendered as "Currency not recorded" with no digits, and the unrecorded line only when
 * some entries have no recorded currency.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const base = { partnerId: "p1", partnerName: "Acme", commissionPct: 0, paidAt: null, createdAt: "2026-10-01T00:00:00Z", computedVia: null };
const CAD_ROW = { ...base, id: "e_cad", dealRef: "d_cad", entryKind: "spv_deployment_fee", amountFundedMinor: 5000000, commissionMinor: 150000, status: "pending", spvFundId: "s1", currency: "CAD", fundedCurrency: "EUR" };
const NONE_ROW = { ...base, id: "e_none", dealRef: "d_none", entryKind: "referral_commission", amountFundedMinor: 900000, commissionMinor: 27000, status: "paid", spvFundId: null, currency: null, fundedCurrency: null };

let PL: Record<string, unknown> = {};
const pathOf = (url: string) => new URL(url, "http://fixture.invalid").pathname;
const mk = (status: number, body: unknown) =>
  ({ ok: status < 400, status, headers: new Headers({ "content-type": "application/json" }), json: async () => body, text: async () => JSON.stringify(body), clone() { return this; } }) as unknown as Response;
const handler = vi.fn(async (url: string) => {
  const p = pathOf(url);
  if (p === "/api/admin/partner-pl") return mk(200, PL);
  if (p === "/api/admin/company-referral-earnings") return mk(200, { ok: true, entries: [], totalsByCurrency: [], candidates: [], attempts: [], refundReceipts: [] });
  return mk(200, { ok: true, earnings: [], rows: [], items: [], totals: [] });
});
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (_m: string, url: string) => handler(String(url)) };
});
vi.stubGlobal("fetch", vi.fn(async (input: unknown) => handler(typeof input === "string" ? input : String((input as { url?: string })?.url ?? input))));

import PartnerPL, { plTotalsScope } from "../PartnerPL";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

afterEach(() => cleanup());

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  return render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><PartnerPL /></TooltipProvider></RoleProvider></QueryClientProvider>);
}

function plBody(entries: unknown[], extra: Record<string, unknown>) {
  return { ok: true, entries, totalsAvailable: true, totalsUnavailableReason: null, total: entries.length, ...extra };
}

describe("plTotalsScope · four states", () => {
  it("no entries is unchanged", () => {
    expect(plTotalsScope(0, null, [], 0)).toBe("No billing entries in this filter, so there is nothing to total.");
  });
  it("all entries unrecorded", () => {
    expect(plTotalsScope(3, null, [], 3)).toBe("None of the 3 entries below has a recorded currency, so no total is shown.");
  });
  it("one currency, with and without unrecorded entries, and never says USD", () => {
    expect(plTotalsScope(2, "CAD", ["CAD"], 0)).toBe("The totals are stated in CAD and cover 2 of the 2 entries below.");
    expect(plTotalsScope(3, "CAD", ["CAD"], 1)).toBe("The totals are stated in CAD and cover 2 of the 3 entries below. 1 of them is recorded without a currency and is not added to any total.");
    expect(plTotalsScope(3, "CAD", ["CAD"], 1)).not.toMatch(/USD|default/);
  });
  it("several currencies keep the existing sentence without the old USD note", () => {
    const s = plTotalsScope(4, null, ["CAD", "EUR"], 2);
    expect(s).toContain("No combined total is shown. These 4 entries are recorded in more than one currency (CAD, EUR)");
    expect(s).toContain(" 2 of them are recorded without a currency and are not added to any total.");
    expect(s).not.toMatch(/USD|default/);
  });
});

describe("Partner P&L rows and the unrecorded line", () => {
  it("a CAD row renders CA$, a row with no currency renders Currency not recorded, and the unrecorded line is stated", async () => {
    PL = plBody([CAD_ROW, NONE_ROW], {
      totals: { pending: 150000, paid: 0, all: 150000 },
      totalsCurrency: "CAD",
      totalsCurrencyByBucket: { pending: "CAD", paid: "CAD", all: "CAD" },
      totalsCurrencies: ["CAD"],
      totalsByCurrency: { all: [{ currency: "CAD", minor: 150000 }], paid: [], pending: [{ currency: "CAD", minor: 150000 }] },
      entriesWithoutRecordedCurrency: 1,
      unrecordedCurrencyMinor: { pending: 0, paid: 27000, all: 27000 },
    });
    mount();
    const cadRow = await screen.findByTestId("row-pl-e_cad");
    expect(cadRow.textContent).toContain("CA$1,500.00");
    expect(cadRow.textContent).toContain("€50,000.00");
    const noneRow = screen.getByTestId("row-pl-e_none");
    const cells = within(noneRow).getAllByText("Currency not recorded");
    expect(cells.length).toBe(2);
    for (const c of cells) expect(c.textContent).not.toMatch(/\d/);
    expect(noneRow.textContent).not.toMatch(/\$/);
    expect(screen.getByTestId("text-pl-totals-scope").textContent).toBe(
      "The totals are stated in CAD and cover 1 of the 2 entries below. 1 of them is recorded without a currency and is not added to any total.",
    );
    expect(screen.getByTestId("text-pl-unrecorded").textContent).toBe(
      "Recorded without a currency: 27,000 minor units (0 pending, 27,000 paid). These are counts in the smallest unit of a currency that was not saved, not dollars; they are not converted and not added to any total.",
    );
  });

  it("the unrecorded line is absent when every entry has a currency", async () => {
    PL = plBody([CAD_ROW], {
      totals: { pending: 150000, paid: 0, all: 150000 },
      totalsCurrency: "CAD",
      totalsCurrencyByBucket: { pending: "CAD", paid: "CAD", all: "CAD" },
      totalsCurrencies: ["CAD"],
      totalsByCurrency: { all: [{ currency: "CAD", minor: 150000 }], paid: [], pending: [{ currency: "CAD", minor: 150000 }] },
      entriesWithoutRecordedCurrency: 0,
      unrecordedCurrencyMinor: { pending: 0, paid: 0, all: 0 },
    });
    mount();
    await screen.findByTestId("row-pl-e_cad");
    expect(screen.queryByTestId("text-pl-unrecorded")).toBeNull();
  });
});
