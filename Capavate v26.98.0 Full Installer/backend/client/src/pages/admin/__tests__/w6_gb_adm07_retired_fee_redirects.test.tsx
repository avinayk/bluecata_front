/**
 * Wave 6 ADM-07 COL (LD-W6-14) — the five retired fee URLs land once on the
 * canonical /admin/fees?tab=<tab> address through the real App route table,
 * an incoming ?tab= still wins, and the one console render on the old address
 * fires only reads (every request recorded here is a GET).
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

const ROUTES: Record<string, unknown> = {
  "/api/investor/invitations": [],
  "/api/founder/companies": [],
  "/api/auth/me": { isAuthed: true, userId: "u_admin", isAdmin: true, identity: { email: "admin@example.com", name: "Admin" }, founder: { companies: [], activeCompanyId: null }, investor: { state: "NONE", invitedRounds: [], capTablePositions: [] } },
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
const calls: Array<{ method: string; path: string }> = [];
const pathOf = (url: string) => new URL(url, "http://fixture.invalid").pathname;
const bodyFor = (url: string): unknown => {
  const p = pathOf(url);
  return Object.prototype.hasOwnProperty.call(ROUTES, p) ? JSON.parse(JSON.stringify(ROUTES[p])) : { ok: true };
};
const jsonResponse = (body: unknown) =>
  ({ ok: true, status: 200, headers: new Headers({ "content-type": "application/json" }), json: async () => body, text: async () => JSON.stringify(body), clone() { return this; } }) as unknown as Response;
vi.stubGlobal("fetch", vi.fn(async (input: unknown, init?: { method?: string }) => {
  const url = typeof input === "string" ? input : String((input as { url?: string })?.url ?? input);
  calls.push({ method: String(init?.method ?? "GET").toUpperCase(), path: pathOf(url) });
  if (pathOf(url).startsWith("/api/notifications/stream")) throw new Error("404");
  return jsonResponse(bodyFor(url));
}));
vi.mock("@/components/feeds/MarketTicker", () => ({ MarketTicker: () => null }));
vi.mock("@/components/wishlist/WishList", () => ({
  WishListProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  WishListLauncher: () => null,
}));

import App from "@/App";

const RETIRED: Array<[string, string]> = [
  ["/admin/collective-fees", "source-map"],
  ["/admin/collective-subscriptions", "collective-subscriptions"],
  ["/admin/commission-rates", "commission-rates"],
  ["/admin/collective-payment-pl", "collective-pl"],
  ["/admin/collective-payment-schedules", "collective-payment-schedules"],
];

let pushes: string[] = [];
let replaces: string[] = [];
beforeEach(() => {
  calls.length = 0;
  pushes = [];
  replaces = [];
  const push = window.history.pushState.bind(window.history);
  const repl = window.history.replaceState.bind(window.history);
  vi.spyOn(window.history, "pushState").mockImplementation((s, u, url) => { pushes.push(String(url)); push(s, u, url); });
  vi.spyOn(window.history, "replaceState").mockImplementation((s, u, url) => { replaces.push(String(url)); repl(s, u, url); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const here = () => window.location.pathname + window.location.search;

describe("ADM-07 COL — retired fee URLs canonicalise", () => {
  for (const [oldPath, tab] of RETIRED) {
    it(`${oldPath} lands once on /admin/fees?tab=${tab} and fires only reads`, async () => {
      window.history.replaceState({}, "", oldPath);
      replaces = [];
      render(<App />);
      await waitFor(() => expect(here()).toBe(`/admin/fees?tab=${tab}`), { timeout: 8000 });
      await new Promise((r) => setTimeout(r, 300));
      expect(here()).toBe(`/admin/fees?tab=${tab}`);
      expect(replaces.filter((u) => u.startsWith("/admin/fees")).length).toBe(1);
      expect(pushes.filter((u) => u.startsWith("/admin/fees")).length).toBe(0);
      // Evidence for the report: every request the one render on the old address and the landing made.
      console.info("ADM07_REQUESTS", oldPath, JSON.stringify([...new Set(calls.map((c) => `${c.method} ${c.path}`))].sort()));
      const writes = calls.filter((c) => c.method !== "GET");
      expect(writes, JSON.stringify(writes)).toEqual([]);
      const tabEl = document.querySelector(`[data-testid="admin-fees-consolidated"]`);
      expect(tabEl).toBeTruthy();
    });
  }

  it("an incoming ?tab= on a retired URL still wins", async () => {
    window.history.replaceState({}, "", "/admin/collective-fees?tab=commission-rates");
    render(<App />);
    await waitFor(() => expect(here()).toBe("/admin/fees?tab=commission-rates"), { timeout: 8000 });
  });
});
