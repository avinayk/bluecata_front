/**
 * PP2669 · B1-b (R4) — MembershipPage for an approved applicant whose application fee is
 * outstanding (`pending_payment`): the banner shows the server's fee amount, Pay posts to the
 * applicant pay endpoint, a failed charge shows Retry, Subscribe (dues) is disabled with the
 * "Application fee outstanding" label, and a missing charge is an explicit alert.
 * Same HTTP boundary as pp2669_a4_membership_subscribe_gate_dom.test.tsx.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Fixture = { body: Record<string, unknown> | null } | { status: number; body: Record<string, unknown> };
const routes = new Map<string, Fixture>();
const posts: Array<{ url: string; body: unknown }> = [];
const apiRequestMock = vi.fn(async (method: string, url: string, body?: unknown) => {
  if (method === "POST") posts.push({ url, body });
  for (const [prefix, fx] of Array.from(routes.entries())) {
    if (url === prefix || url.startsWith(`${prefix}?`)) {
      if ("status" in fx) throw new ApiError(fx.status, String(fx.body.message ?? "refused"), String(fx.body.error ?? ""), fx.body);
      return { ok: true, json: async () => fx.body } as unknown as Response;
    }
  }
  throw new Error(`test: no fixture registered for ${url}`);
});
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (m: string, u: string, b?: unknown) => apiRequestMock(m, u, b) };
});
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("wouter", () => ({ useLocation: () => ["/collective/membership", vi.fn()], Link: ({ children }: { children?: unknown }) => children as never }));

import MembershipPage from "@/pages/collective/MembershipPage";
import { ApiError } from "@/lib/queryClient";

const TIER = { slug: "standard", key: "collective.member_subscription.standard", amountMinor: 84000, currency: "USD", billingPeriod: "annual", fromDb: true };
const PENDING_ME = { status: 403, body: { ok: false, error: "not_collective_member", reason: "application_fee_outstanding", message: "Application fee outstanding." } };

function mount(opts: { fee: Record<string, unknown> | null; show?: boolean }) {
  routes.clear(); posts.length = 0;
  routes.set("/api/feature-flags", { body: { COLLECTIVE_ENABLED: true } });
  routes.set("/api/me/chapters", { body: { chapters: [{ id: "chap_keiretsu_canada" }] } });
  routes.set("/api/collective/member-tier", { body: TIER });
  routes.set("/api/collective/membership/tiers", { body: { ok: true, source: "env_fallback", tiers: [] } });
  routes.set("/api/collective/membership/me", PENDING_ME);
  routes.set("/api/collective/gate-state", { body: { ok: true, isMember: false, accessAllowed: false, denialReason: "not_collective_member" } });
  routes.set("/api/collective/membership/detail", { body: { membership: null } });
  routes.set("/api/collective/applicant/me", { body: { ok: true, membershipStatus: "pending_payment", memberCategory: "individual", applicationFee: opts.fee } });
  routes.set("/api/collective/applicant/fee/pay", { body: { ok: true, hostedPaymentPageUrl: "https://checkout.example.invalid/hp/abc" } });
  routes.set("/api/price-display-policy", { body: { ok: true, policy: { monthlyDisplayAllowed: false, annualOffered: true, monthlyOffered: false, forbidX12Derivation: true, showMonthlyEquivalent: opts.show ?? false, model: "flat_annual", updatedAt: null, unavailableReason: null, scopes: [] } } });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });
  render(<QueryClientProvider client={qc}><MembershipPage /></QueryClientProvider>);
}
beforeEach(() => { apiRequestMock.mockClear(); routes.clear(); });
afterEach(() => cleanup());

const FEE_PENDING = { chargeId: "cafc_1", amountMinor: 84000, currency: "USD", status: "pending", attempt: 1, hostedUrl: "https://checkout.example.invalid/hp/abc" };

describe("PP2669 B1-b — pending application fee on MembershipPage", () => {
  it("shows the server's fee amount and a Pay button; Pay posts to the applicant pay endpoint; dues Subscribe is disabled with the fee label", async () => {
    mount({ fee: FEE_PENDING });
    await waitFor(() => expect(screen.getByTestId("application-fee-banner")).toBeTruthy());
    expect(screen.getByTestId("application-fee-amount").textContent).toContain("$840.00");
    const original = window.location;
    const fake = { ...original, origin: "http://localhost", _href: "http://localhost/collective/membership" } as Record<string, unknown>;
    Object.defineProperty(fake, "href", { configurable: true, get() { return fake._href as string; }, set(v: string) { fake._href = v; } });
    Object.defineProperty(window, "location", { configurable: true, value: fake });
    try {
      fireEvent.click(screen.getByTestId("button-application-fee-pay"));
      await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/applicant/fee/pay")).toBe(true));
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: original });
    }
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(true));
    expect(btn.textContent).toBe("Application fee outstanding");
  });
  it("a failed charge shows Retry (not Pay) and the failure text", async () => {
    mount({ fee: { ...FEE_PENDING, status: "failed", failureReason: "card_declined" } });
    await waitFor(() => expect(screen.getByTestId("button-application-fee-retry")).toBeTruthy());
    expect(screen.queryByTestId("button-application-fee-pay")).toBeNull();
    expect(screen.getByTestId("application-fee-failed")).toBeTruthy();
  });
  it("LD2776 · OD-21 (W2 R4): a charge that SETTLED without a confirmed seat shows 'payment received — membership not activated', offers no second payment, and 'Check again' re-verifies the same intent", async () => {
    routes.set("/api/collective/membership/verify", { body: { ok: true, kind: "application_fee", membershipStatus: "pending_payment" } });
    mount({ fee: { ...FEE_PENDING, status: "succeeded", failureReason: "SEAT_NOT_CONFIRMED", hostedUrl: null, intentId: "int_settled_1" } });
    await waitFor(() => expect(screen.getByTestId("application-fee-settled-without-seat")).toBeTruthy());
    expect(screen.getByTestId("application-fee-settled-without-seat").textContent).toContain("$840.00");
    expect(screen.getByTestId("application-fee-settled-without-seat").textContent).toContain("was not activated");
    expect(screen.queryByTestId("button-application-fee-pay")).toBeNull();
    expect(screen.queryByTestId("button-application-fee-retry")).toBeNull();
    fireEvent.click(screen.getByTestId("button-application-fee-recheck"));
    await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/verify" && (p.body as { intent_id?: string })?.intent_id === "int_settled_1")).toBe(true));
    expect(posts.some((p) => p.url === "/api/collective/applicant/fee/pay")).toBe(false);
  });
  it("pending_payment with no charge on record is an explicit alert, never a silent blank", async () => {
    mount({ fee: null });
    await waitFor(() => expect(screen.getByTestId("application-fee-missing")).toBeTruthy());
    expect(screen.queryByTestId("button-application-fee-pay")).toBeNull();
  });
});
