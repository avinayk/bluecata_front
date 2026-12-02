/**
 * PP2669 · B6 / owner ruling R14 — the Partner P&L "Total billable" card says
 * what it sums. Derived from GET /api/admin/partner-pl
 * (server/lib/partnerFeeAdminRoutes.ts): commission recorded on LEGACY
 * partner_billing_entries in the filter, every status (pending + paid), with
 * company_referral_fee / company_referral_adjustment rows excluded (those are
 * the Company referral earnings panel's), and nothing netted for refunds.
 * The original "Total billable" text node is preserved; the figure is unchanged.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import fs from "node:fs";
import path from "node:path";

const PL = {
  ok: true,
  entries: [
    { id: "e1", partnerId: "p1", partnerName: "Acme", dealRef: "d1", entryKind: "referral_commission", amountFundedMinor: 100000, commissionPct: 2, commissionMinor: 2000, status: "pending", paidAt: null, createdAt: "2026-10-01T00:00:00Z", spvFundId: null, computedVia: null },
    { id: "e2", partnerId: "p1", partnerName: "Acme", dealRef: "d2", entryKind: "spv_deployment_fee", amountFundedMinor: null, commissionPct: null, commissionMinor: 24000, status: "paid", paidAt: "2026-10-02T00:00:00Z", createdAt: "2026-10-01T00:00:00Z", spvFundId: "s1", computedVia: null },
  ],
  totals: { pending: 2000, paid: 24000, all: 26000 },
  totalsCurrency: "USD",
  totalsCurrencyByBucket: { pending: "USD", paid: "USD", all: "USD" },
  totalsAvailable: true,
  totalsUnavailableReason: null,
  totalsCurrencies: ["USD"],
  total: 2,
};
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

import PartnerPL from "../PartnerPL";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

afterEach(() => cleanup());

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  return render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><PartnerPL /></TooltipProvider></RoleProvider></QueryClientProvider>);
}

describe("PP2669 · B6 — Total billable is labelled for what it sums", () => {
  it("card title reads 'Total billable (legacy entries only)'; the figure is unchanged", async () => {
    mount();
    const card = await screen.findByTestId("card-total-all");
    await vi.waitFor(() => expect(card.textContent).toContain("$260.00"));
    expect(screen.getByTestId("text-total-all-qualifier").textContent).toBe("(legacy entries only)");
    const title = card.querySelector("h3, [class*='CardTitle'], .text-xs");
    expect(title?.textContent?.replace(/\s+/g, " ").trim()).toBe("Total billable (legacy entries only)");
  });

  it("the explanatory line names what is summed and what is excluded", async () => {
    mount();
    const ex = (await screen.findByTestId("text-total-all-explainer")).textContent ?? "";
    expect(ex).toMatch(/legacy partner billing entry/);
    expect(ex).toMatch(/pending and paid together/);
    expect(ex).toMatch(/Company referral fees are not included/);
    expect(ex).toMatch(/Refunds are not deducted/);
  });

  it("the label matches the producer: company referral kinds excluded, no refund netting", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../../../../../server/lib/partnerFeeAdminRoutes.ts"), "utf8");
    const route = src.slice(src.indexOf('"/api/admin/partner-pl"'));
    expect(route).toMatch(/NOT IN \('company_referral_fee','company_referral_adjustment'\)/);
    expect(route.slice(0, 4000)).not.toMatch(/refund/i);
  });
});
