/**
 * Group A (R-C-16, A-WC-14, G11): the term sentence `collective.membership.not_annual` appears only when the
 * member's live package is not annual, as a sibling after the billing grid; the legacy "annual not set" sentence is
 * hidden when the live package is annual. Poles: monthly live package (shown), annual live package (absent, and the
 * legacy sentence absent), no live package (absent; legacy behaviour unchanged).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";

type Payload = Record<string, unknown>;
const routes = new Map<string, Payload>();
const apiRequestMock = vi.fn(async (_method: string, url: string) => {
  for (const [prefix, body] of Array.from(routes.entries())) {
    if (url === prefix || url.startsWith(`${prefix}?`)) return { json: async () => body } as unknown as Response;
  }
  throw new Error(`test: no fixture registered for ${url}`);
});
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (method: string, url: string) => apiRequestMock(method, url) };
});
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("wouter", () => ({
  useLocation: () => ["/collective/membership", vi.fn()],
  Link: ({ children }: { children?: unknown }) => children as never,
}));

import MembershipPage from "@/pages/collective/MembershipPage";
import { platformFeeScope } from "@/lib/priceDisplayPolicy";

const KEY = "collective.member_subscription.standard";

function mount(tier: Payload, annualNotSet: boolean): void {
  routes.clear();
  routes.set("/api/feature-flags", { COLLECTIVE_ENABLED: true });
  routes.set("/api/me/chapters", { chapters: [{ id: "chap_keiretsu_canada" }] });
  routes.set("/api/collective/gate-state", { ok: true, isMember: true, accessAllowed: true, denialReason: null });
  routes.set("/api/collective/member-tier", tier);
  routes.set("/api/collective/membership/tiers", { ok: true, source: "env_fallback", tiers: [] });
  routes.set("/api/collective/membership/me", {
    membership: { id: "m_1", tier: "standard", status: "active", stripeCustomerId: null, stripeSubscriptionId: null, currentPeriodEnd: null, cancelAtPeriodEnd: false },
  });
  routes.set("/api/collective/membership/detail", { membership: { paymentDate: null, currentPeriodEnd: null } });
  routes.set("/api/guidance", { ok: false });
  routes.set("/api/price-display-policy", {
    ok: true,
    policy: {
      monthlyDisplayAllowed: false, annualOffered: true, monthlyOffered: false, monthlyPurchasable: false, annualPurchasable: true,
      forbidX12Derivation: true, model: "flat_annual", updatedAt: "2026-08-14T00:00:00Z", unavailableReason: null,
      scopes: annualNotSet
        ? [{ scopeKey: platformFeeScope(KEY), annualOffered: true, annualAmountMinor: null, monthlyOffered: false, monthlyPurchasable: false, annualPurchasable: true, forbidX12Derivation: true, updatedAt: "2026-08-28T00:00:00Z", updatedBy: "owner", notes: null, unavailableReason: null }]
        : [],
    },
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });
  render(<QueryClientProvider client={qc}><MembershipPage /></QueryClientProvider>);
}

const base = { slug: "standard", key: KEY, amountMinor: 24900, currency: "USD", fromDb: true };

beforeEach(() => { apiRequestMock.mockClear(); routes.clear(); });
afterEach(() => cleanup());

describe("G11 term sentence", () => {
  it("shows the guidance sentence outside the grid when the live package is monthly", async () => {
    mount({ ...base, billingPeriod: "monthly", source: "admin", packageId: "pkg_m" }, false);
    const p = await waitFor(() => screen.getByTestId("text-membership-not-annual"));
    expect(p.tagName).toBe("P");
    expect(p.closest("dl")).toBeNull();
    expect(p.textContent).toBe(COLLECTIVE_WAVE_C_SEED["collective.membership.not_annual"].body);
  });

  it("is absent, and the annual-not-set sentence is hidden, when the live package is annual", async () => {
    mount({ ...base, billingPeriod: "annual", source: "admin", packageId: "pkg_a" }, true);
    await waitFor(() => screen.getByTestId("membership-amount"));
    expect(screen.queryByTestId("text-membership-not-annual")).toBeNull();
    expect(screen.queryByTestId("text-membership-annual-not-set")).toBeNull();
  });

  it("is absent with no live package; the annual-not-set sentence keeps its old rule", async () => {
    mount({ ...base, billingPeriod: "monthly" }, true);
    await waitFor(() => screen.getByTestId("text-membership-annual-not-set"));
    expect(screen.queryByTestId("text-membership-not-annual")).toBeNull();
  });
});

/* Phase 5c — with the guidance read failing (`ok: false` here), the card still never prints the stored value or a
   rounded figure: the status label and the missing-date wording come from the generated seed, and the amount keeps
   its cents. */
describe("Phase 5c — the membership card without a guidance read", () => {
  it("status, amount and missing dates read the seeded wording", async () => {
    mount({ ...base, amountMinor: 36150, billingPeriod: "annual" }, false);
    await waitFor(() => expect(screen.getByTestId("membership-status").textContent).toBe(COLLECTIVE_WAVE_C_SEED["collective.membership.status.active"].title));
    expect(screen.getByTestId("membership-status").textContent).toBe("Active");
    expect(screen.getByTestId("membership-amount").textContent).toBe("$361.50 / year");
    expect(screen.getByTestId("membership-payment-date").textContent).toBe("Not available");
    expect(screen.getByTestId("membership-expiry").textContent).toBe("Not available");
  });
});
