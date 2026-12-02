/**
 * Wave 6 ADM-02 CAP, ADM-03 CAP and ADM-06 COL (LD-W6-13, LD-W6-31) — the six
 * page headings read the sidebar label, and the old words stay visible as the
 * first sentence of the description. Production pages mounted; only the HTTP
 * boundary is faked.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import type { ReactNode } from "react";

const ROUTES: Record<string, unknown> = {
  "/api/notifications": { userId: "u_admin", total: 0, unread: 0, surface: "admin", outsideWorkspace: 0, unclassified: 0, items: [] },
  "/api/admin/pricing-models": {
    ok: true,
    discountCodeCheckouts: [],
    models: [
      {
        id: "pm_capavate_annual_v1", productLine: "capavate", slug: "capavate-annual", name: "Capavate Annual", status: "live", currency: "USD",
        basePriceMinor: 84000, cadence: "annual", cadenceOptions: [], trial: null, description: "Annual plan", features: [{ key: "f1", label: "Cap table", included: true }], metering: [], volumeBrackets: [], version: 3, updatedAt: "2026-07-04T00:00:00.000Z", updatedBy: "t",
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
const apiRequestMock = vi.fn(async (_m: string, url: string) => {
  if (String(url).startsWith("/api/notifications/stream")) throw new Error("404");
  return jsonResponse(bodyFor(String(url)));
});
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...a: [string, string]) => apiRequestMock(...a) };
});
vi.stubGlobal("fetch", vi.fn(async (input: unknown) => jsonResponse(bodyFor(typeof input === "string" ? input : String((input as { url?: string })?.url ?? input)))));

import AdminFeesConsolidated from "../AdminFeesConsolidated";
import AdminReconciliation from "../Reconciliation";
import AdminInvestors from "../Investors";
import AdminNotifications from "../Notifications";
import AdminSectionOverview from "../AdminSectionOverview";
import NotificationCenter from "@/pages/NotificationCenter";
import { adminNav } from "@/components/AppShell";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

function mount(path: string, node: ReactNode) {
  window.history.pushState({}, "", path);
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false, staleTime: Infinity,
        queryFn: async ({ queryKey }) => { const res = await apiRequestMock("GET", String(queryKey.join("/"))); return res.json(); },
      },
    },
  });
  return render(
    <QueryClientProvider client={qc}><Router><RoleProvider><TooltipProvider>{node}</TooltipProvider></RoleProvider></Router></QueryClientProvider>,
  );
}
const firstTitle = () => screen.getAllByTestId("text-page-title")[0];
const descriptionOf = (h1: HTMLElement) => (h1.nextElementSibling as HTMLElement | null)?.textContent ?? "";

afterEach(() => cleanup());

describe("ADM-02 CAP and ADM-06 COL — the pricing console title follows the route", () => {
  it("/admin/fees reads Pricing & Payments and keeps the words Fees & Billing in the description", async () => {
    mount("/admin/fees", <AdminFeesConsolidated />);
    await waitFor(() => expect(firstTitle().textContent).toBe("Pricing & Payments"));
    expect(descriptionOf(firstTitle()).startsWith("Also called Fees & Billing. One page for every fee.")).toBe(true);
  });

  it("/admin/pricing-models reads Pricing models and the inner header keeps Refresh and Create, visible and enabled", async () => {
    mount("/admin/pricing-models", <AdminFeesConsolidated initialTab="pricing-models" />);
    await waitFor(() => expect(firstTitle().textContent).toBe("Pricing models"));
    await waitFor(() => expect(screen.getAllByTestId("text-page-title").length).toBe(2));
    expect(screen.getAllByTestId("text-page-title")[1].textContent).toBe("Pricing models");
    const refresh = screen.getByRole("button", { name: /Refresh/ }) as HTMLButtonElement;
    expect(refresh.disabled).toBe(false);
    const create = screen.getByTestId("button-new-pricing-model") as HTMLButtonElement;
    expect(create.disabled).toBe(false);
  });

  it("/admin/capavate-fees reads Capavate fees", async () => {
    mount("/admin/capavate-fees", <AdminFeesConsolidated initialTab="source-map" />);
    await waitFor(() => expect(firstTitle().textContent).toBe("Capavate fees"));
  });

  it("an alias such as /admin/collective-fees reads Pricing & Payments", async () => {
    mount("/admin/collective-fees", <AdminFeesConsolidated initialTab="source-map" />);
    await waitFor(() => expect(firstTitle().textContent).toBe("Pricing & Payments"));
  });
});

describe("ADM-06 COL — Inbox on the admin surface only", () => {
  it("admin surface reads Inbox with Also called the Notification center first in the description", async () => {
    mount("/admin/inbox", <NotificationCenter surface="admin" />);
    await waitFor(() => expect(firstTitle().textContent).toBe("Inbox"));
    expect(descriptionOf(firstTitle())).toBe("Also called the Notification center. Refreshes automatically; preferences in Settings.");
  });

  it("the account surface keeps Notification center and its description", async () => {
    mount("/notifications", <NotificationCenter surface="account" />);
    await waitFor(() => expect(firstTitle().textContent).toBe("Notification center"));
    expect(descriptionOf(firstTitle())).toBe("Refreshes automatically; preferences in Settings.");
  });
});

describe("ADM-06 COL and ADM-03 CAP — Reconciliation, Investors and Notifications", () => {
  it("Reconciliation keeps the demonstration warning as the first sentence of the description", async () => {
    mount("/admin/reconciliation", <AdminReconciliation />);
    await waitFor(() => expect(firstTitle().textContent).toBe("Reconciliation"));
    expect(descriptionOf(firstTitle()).startsWith("Demonstration data — not your company. ")).toBe(true);
  });

  it("Investors reads Investors with Also called Contacts CRM first, and the breadcrumb is unchanged", async () => {
    mount("/admin/investors", <AdminInvestors />);
    await waitFor(() => expect(firstTitle().textContent).toBe("Investors"));
    expect(descriptionOf(firstTitle()).startsWith("Also called Contacts CRM. ")).toBe(true);
    expect(screen.getAllByText("Contacts CRM").length).toBeGreaterThan(0);
  });

  it("Notifications reads Notifications with Also called Notification Campaigns first", async () => {
    mount("/admin/notifications", <AdminNotifications />);
    await waitFor(() => expect(firstTitle().textContent).toBe("Notifications"));
    expect(descriptionOf(firstTitle()).startsWith("Also called Notification Campaigns. ")).toBe(true);
  });
});

describe("ADM-06 COL — section overviews read their own overview nav label", () => {
  for (const key of ["capavate", "collective"] as const) {
    it(`/admin/sections/${key}`, async () => {
      const group = adminNav.find((g) => g.key === key)!;
      const item = group.items.find((i) => i.href === `/admin/sections/${key}`)!;
      expect(item).toBeTruthy();
      mount(`/admin/sections/${key}`, <AdminSectionOverview section={key} />);
      await waitFor(() => expect(firstTitle().textContent).toBe(item.label));
      expect(item.label).not.toBe(group.title);
    });
  }
});
