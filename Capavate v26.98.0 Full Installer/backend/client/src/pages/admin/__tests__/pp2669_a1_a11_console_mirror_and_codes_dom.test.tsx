/**
 * PP2669 · WAVE A · A1 + A11 — the Pricing & Payments console, mounted for real.
 *  A1: the "Consortium Partner Promotions" tier card is a READ-ONLY mirror of the canonical
 *      partner_tier_price row + lifecycle (no amount inputs, no save buttons), disclosing a
 *      differing legacy registry value and linking to the Tier Prices editor.
 *  A11: the Discount Codes tab states its connected checkouts from the server registry
 *      (none in Wave A), shows Used, flags expiry, and marks codes not connected to any checkout.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const ROUTES: Record<string, unknown> = {
  "/api/admin/pricing-models": {
    ok: true,
    discountCodeCheckouts: [],
    models: [
      {
        id: "pm_capavate_annual_v1", productLine: "capavate", slug: "capavate-annual", name: "Capavate Annual", status: "live", currency: "USD",
        basePriceMinor: 84000, cadence: "annual", cadenceOptions: [], trial: null, version: 3, updatedAt: "2026-07-04T00:00:00.000Z", updatedBy: "t",
        discountCodes: [
          { code: "VIP", kind: "percent", amount: 1, expiresOn: null, maxRedemptions: null, active: true, usesCount: 0 },
          { code: "LAUNCH50", kind: "flat_minor", amount: 5000, expiresOn: "2026-08-31", maxRedemptions: 100, active: true, usesCount: 3 },
        ],
      },
    ],
  },
  "/api/admin/consortium/subscription-tiers": {
    ok: true,
    tiers: [
      { slug: "catalyst", label: "Catalyst", amountMinor: 84000, currency: "USD", billingPeriod: "monthly", updatedAt: "2026-10-16T12:33:20.000Z" },
      { slug: "nexus", label: "Nexus", amountMinor: 84000, currency: "USD", billingPeriod: "monthly", updatedAt: "2026-10-16T12:33:03.000Z" },
    ],
  },
  "/api/admin/partner-billing/tier-prices": {
    ok: true,
    rows: [
      { tierSlug: "catalyst", cadence: "annual", priceMinor: null, currency: "USD", derivation: "unpriced" },
      { tierSlug: "nexus", cadence: "annual", priceMinor: 84000, currency: "USD", derivation: "admin_set" },
      { tierSlug: "founding_member", cadence: "annual", priceMinor: 0, currency: "USD", derivation: "admin_set", freeAttested: 1 },
    ],
  },
  "/api/admin/fee-admin-display-policy": {
    ok: true,
    policy: {
      singleTierMode: true, canonicalTierSlug: "nexus", canonicalTierLabel: "Nexus", refusal: null, updatedAt: null, updatedBy: null, notes: null,
      tiers: [
        { slug: "catalyst", label: "Catalyst", state: "archived" },
        { slug: "nexus", label: "Nexus", state: "active" },
        { slug: "founding_member", label: "Founding Member", state: "active" },
      ],
      offeredTiers: [{ slug: "nexus", label: "Nexus", state: "active" }],
    },
  },
  "/api/admin/billing-period-offer": { ok: true, offer: { annualOffered: true, monthlyOffered: false, model: "flat_annual", forbidX12Derivation: true, updatedAt: null, updatedBy: null, notes: null } },
  "/api/admin/consortium/spv-deployment-fee": { ok: true, spvDeploymentFee: null, unconfigured: true, divergences: [] },
  "/api/admin/partner/commission-rates": { ok: true, rates: [] },
  "/api/admin/partner-fees": { ok: true, schedules: [], total: 0 },
};
const pathOf = (url: string) => new URL(url, "http://fixture.invalid").pathname;
const bodyFor = (url: string): unknown => {
  const p = pathOf(url);
  return Object.prototype.hasOwnProperty.call(ROUTES, p) ? JSON.parse(JSON.stringify(ROUTES[p])) : { ok: true };
};
const jsonResponse = (body: unknown) =>
  ({ ok: true, status: 200, headers: new Headers({ "content-type": "application/json" }), json: async () => body, text: async () => JSON.stringify(body), clone() { return this; } }) as unknown as Response;
const apiRequestMock = vi.fn(async (_m: string, url: string) => jsonResponse(bodyFor(String(url))));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...a: [string, string]) => apiRequestMock(...a) };
});
vi.stubGlobal("fetch", vi.fn(async (input: unknown) => jsonResponse(bodyFor(typeof input === "string" ? input : String((input as { url?: string })?.url ?? input)))));

import AdminFeesConsolidated from "../AdminFeesConsolidated";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

function mount(initialTab: string) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false, staleTime: Infinity,
        queryFn: async ({ queryKey }) => { const res = await apiRequestMock("GET", String(queryKey.join("/"))); return res.json(); },
      },
    },
  });
  return render(
    <QueryClientProvider client={qc}><RoleProvider><TooltipProvider><AdminFeesConsolidated initialTab={initialTab} /></TooltipProvider></RoleProvider></QueryClientProvider>,
  );
}
afterEach(() => cleanup());

describe("PP2669 A1 — Consortium Partner Promotions card is a read-only canonical mirror", () => {
  it("renders canonical price + lifecycle, discloses the differing legacy value, has no editor", async () => {
    mount("consortium-promotions");
    await waitFor(() => expect(screen.getByTestId("partner-tier-mirror-catalyst")).toBeTruthy());
    expect(screen.getByTestId("partner-tier-state-catalyst").textContent).toBe("archived");
    expect(screen.getByTestId("partner-tier-canonical-catalyst").textContent).toContain("not priced");
    expect(screen.getByTestId("partner-tier-canonical-catalyst").textContent).toContain("not sellable while archived");
    // The 16 Oct legacy half-write is disclosed, not shown as the price.
    expect(screen.getByTestId("partner-tier-legacy-catalyst").textContent).toContain("840.00");
    expect(screen.getByTestId("partner-tier-legacy-catalyst").textContent).toContain("not charged");
    expect(screen.getByTestId("partner-tier-canonical-nexus").textContent).toContain("840.00");
    expect(screen.getByTestId("partner-tier-canonical-founding_member").textContent).toContain("attested free");
    expect(screen.queryByTestId("input-partner-tier-catalyst")).toBeNull();
    expect(screen.queryByTestId("button-save-partner-tier-catalyst")).toBeNull();
    const link = screen.getByTestId("link-edit-tier-price-nexus");
    expect(link.getAttribute("href")).toContain("tab=tier-prices");
  });
});

describe("PP2669 A11 — Discount Codes tab derives its status", () => {
  it("states no connected checkouts in Wave A, shows uses and expiry, marks unconnected codes", async () => {
    mount("discount-codes");
    await waitFor(() => expect(screen.getByTestId("discount-codes-connection-status").textContent).toContain("none in this build"));
    expect(screen.queryByText(/These codes are LIVE/)).toBeNull();
    await waitFor(() => expect(screen.getByTestId("row-discount-code-VIP")).toBeTruthy());
    expect(screen.getByTestId("uses-discount-code-VIP").textContent).toBe("0");
    expect(screen.getByTestId("uses-discount-code-LAUNCH50").textContent).toBe("3");
    expect(screen.getByTestId("badge-expired-LAUNCH50").textContent).toBe("expired");
    expect(screen.getByTestId("not-connected-VIP")).toBeTruthy();
  });
});
