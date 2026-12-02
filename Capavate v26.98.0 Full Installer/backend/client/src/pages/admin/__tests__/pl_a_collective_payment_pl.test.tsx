import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { formatMinor } from "@/lib/currency";

const inputRecords = JSON.parse(readFileSync(resolve(process.cwd(), "scripts/guidance/seed_inputs/pricing_l/items/PL-A.json"), "utf8"));
const records = Object.fromEntries(inputRecords.map((row: any) => [row.key, row]));
let response: any;
let lastMarkPaidBody: unknown;
let guidanceAvailable = true;
vi.mock("@/lib/queryClient", async importOriginal => {
  const real = await importOriginal<typeof import("@/lib/queryClient")>();
  return {
    ...real,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (method === "POST") lastMarkPaidBody = body;
      const data = url.startsWith("/api/guidance")
        ? { ok: true, records: guidanceAvailable ? records : {}, missing: [] }
        : method === "POST" ? { ok: true } : response;
      return { ok: true, status: 200, json: async () => data } as Response;
    },
  };
});

import CollectivePaymentPL from "../CollectivePaymentPL";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

function fixture() {
  const handle = new Database(":memory:");
  handle.exec(`CREATE TABLE price_fixture (currency TEXT, amount_minor INTEGER) STRICT;
    INSERT INTO price_fixture VALUES ('USD', 30017), ('JPY', 3107), ('KWD', 320019);`);
  const prices = handle.prepare("SELECT currency, amount_minor FROM price_fixture ORDER BY currency").all() as Array<{ currency: string; amount_minor: number }>;
  handle.close();
  const usd = prices.find(row => row.currency === "USD")!;
  return {
    ok: true,
    entries: [{
      id: "manual_a", memberId: "member_a", entryKind: "membership_dues", amountMinor: usd.amount_minor,
      currency: usd.currency, status: "pending", createdAt: "2026-11-17T15:00:00Z",
    }],
    byCurrency: { USD: { pending: usd.amount_minor, invoiced: 0, paid: 0, all: usd.amount_minor } },
    total: 1,
    duesFromPayments: {
      byCurrency: prices.map(row => ({ currency: row.currency, sumMinor: row.amount_minor, count: 1 })),
      unknownAmountCount: 1,
    },
    legacyTierRenewals: [{ id: "legacy_a", userId: "legacy_member", intentId: "legacy_intent", at: "2026-11-17T15:00:00Z" }],
    renewalBlocks: [{ id: "block_a", userId: "blocked_member", packageId: "unavailable_package", at: "2026-11-17T15:00:00Z" }],
    renewalPathUnknownCount: 1,
  };
}

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><RoleProvider><TooltipProvider><CollectivePaymentPL /></TooltipProvider></RoleProvider></QueryClientProvider>);
  return client;
}

afterEach(() => {
  cleanup();
  guidanceAvailable = true;
  lastMarkPaidBody = undefined;
});

describe("Collective P and L ledger lines", () => {
  it("renders card totals separately per currency and preserves the manual total and rows", async () => {
    response = fixture();
    mount();
    const card = await screen.findByTestId("card-cpl-dues-payments");
    await waitFor(() => expect(card.textContent).toContain(records["money.collective.separate_records"].body));
    const manual = await screen.findByTestId("card-cpl-total-USD");
    const usd = response.byCurrency.USD;
    expect(manual.textContent).toContain(formatMinor(usd.all, "USD"));
    for (const row of response.duesFromPayments.byCurrency) {
      const line = within(card).getByTestId(`cpl-dues-${row.currency}`);
      expect(line.textContent).toContain(row.currency);
      expect(line.textContent).toContain(formatMinor(row.sumMinor, row.currency));
      expect(line.textContent).toContain("Card payments: 1");
    }
    expect(screen.getByTestId("cpl-dues-unknown").textContent).toContain("Amount unknown: 1");
    expect(screen.getByTestId("row-cpl-manual_a")).toBeTruthy();
    expect(screen.getByTestId("card-cpl-legacy-renewals").textContent).toContain("legacy_member");
    expect(screen.getByTestId("card-cpl-renewal-blocks").textContent).toContain("unavailable_package");
    expect(screen.getByTestId("cpl-renewal-path-unknown").textContent).toContain("Renewal path unknown: 1");
  });

  it("sends the optional reference through the kept mark-paid path", async () => {
    response = fixture();
    mount();
    const input = await screen.findByTestId("input-cpl-reference-manual_a");
    fireEvent.change(input, { target: { value: "bank_a_reference" } });
    fireEvent.click(screen.getByTestId("button-mark-paid-manual_a"));
    await waitFor(() => expect(lastMarkPaidBody).toEqual({ reference: "bank_a_reference" }));
  });

  it("keeps mark-paid working without a reference and uses guidance fallback when records are unavailable", async () => {
    response = fixture();
    guidanceAvailable = false;
    mount();
    await screen.findByTestId("input-cpl-reference-manual_a");
    fireEvent.click(screen.getByTestId("button-mark-paid-manual_a"));
    await waitFor(() => expect(lastMarkPaidBody).toEqual({}));
    expect(screen.getByTestId("card-cpl-dues-payments").textContent).not.toContain(records["money.collective.separate_records"].body);
  });
});
