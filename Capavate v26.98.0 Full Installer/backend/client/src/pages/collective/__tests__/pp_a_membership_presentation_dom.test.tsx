/**
 * Wave P (A-WP-5a, P-8) — the membership page and the company presentation fees, rendered.
 *
 *   - A-WP-5a: on an incomplete approval record, the company_fee_elsewhere sentence is shown only when the server
 *     gives positive evidence of a company presentation fee (pending.companyFeeElsewhere === true); absent or false,
 *     nothing is said about company fees.
 *   - P-8: a company presentation charge that returns through the old membership link is answered by the legacy
 *     verify with {kind: "presentation_fee", redirectTo}; the page replaces itself with the presentation return page
 *     and settles nothing here. A redirect to anywhere else is not followed.
 * Same HTTP boundary as collreg_w4_membership_pending_states.test.tsx.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Fixture = { body: Record<string, unknown> | null } | { status: number; body: Record<string, unknown> };
const routes = new Map<string, Fixture>();
const posts: Array<{ url: string; body: unknown }> = [];
const gets: string[] = [];
const toastSpy = vi.fn();
async function defaultApiRequest(method: string, url: string, body?: unknown) {
  if (method === "POST") posts.push({ url, body });
  if (method === "GET") gets.push(url);
  /* W4 fold (Review A / C) — an exact match (including its query string) wins over a prefix
     match, so a fixture can answer `member-tier?category=x` differently from `member-tier`. */
  const exact = routes.get(url);
  if (exact) {
    if ("status" in exact) throw new ApiError(exact.status, String(exact.body.message ?? "refused"), String(exact.body.error ?? ""), exact.body);
    return { ok: true, json: async () => exact.body } as unknown as Response;
  }
  for (const [prefix, fx] of Array.from(routes.entries())) {
    if (url === prefix || url.startsWith(`${prefix}?`)) {
      if ("status" in fx) throw new ApiError(fx.status, String(fx.body.message ?? "refused"), String(fx.body.error ?? ""), fx.body);
      return { ok: true, json: async () => fx.body } as unknown as Response;
    }
  }
  throw new Error(`test: no fixture registered for ${url}`);
}
const apiRequestMock = vi.fn(defaultApiRequest);
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (m: string, u: string, b?: unknown) => apiRequestMock(m, u, b) };
});
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));
const navigateSpy = vi.fn();
vi.mock("wouter", () => ({ useLocation: () => ["/collective/membership", navigateSpy], Link: ({ children, ...rest }: { children?: unknown; href?: string; "data-testid"?: string }) => <a href={rest.href} data-testid={rest["data-testid"]}>{children as never}</a> }));

import MembershipPage from "@/pages/collective/MembershipPage";
import { ApiError } from "@/lib/queryClient";

const TIER_ADMIN = { slug: "individual-annual-2026", key: "collective.member_subscription.standard", amountMinor: 30000, currency: "USD", billingPeriod: "yearly", fromDb: true, source: "admin", packageId: "csc_pkg_individual" };
const PACKAGE = { packageId: "csc_pkg_individual", slug: "individual-annual-2026", label: "Individual investor — annual", unitAmount: 30000, currency: "USD", interval: "annual", available: true };
const PENDING_DUE = { kind: "membership_payment_due", chapterId: "chap_from_approval", memberCategory: "individual", applicationId: "app_1", membershipPrice: { amountMinor: 30000, currency: "USD", interval: "annual" }, payEndpoint: "/api/collective/membership/checkout" };

function mount(opts: {
  denialReason: string;
  pending: Record<string, unknown> | null;
  membershipStatus?: string;
  catalog?: "admin" | "env_fallback";
  me?: Fixture;
  fee?: Record<string, unknown> | null;
  isMember?: boolean;
  extra?: Record<string, Fixture>;
}) {
  routes.clear(); posts.length = 0; gets.length = 0;
  routes.set("/api/feature-flags", { body: { COLLECTIVE_ENABLED: true } });
  routes.set("/api/me/chapters", { body: { chapters: [{ id: "chap_from_me_chapters" }] } });
  routes.set("/api/collective/member-tier", { body: TIER_ADMIN });
  routes.set("/api/collective/membership/tiers", { body: opts.catalog === "admin" ? { ok: true, source: "admin", tiers: [PACKAGE] } : { ok: true, source: "env_fallback", tiers: [] } });
  routes.set("/api/collective/membership/me", opts.me ?? { body: { ok: true, chapterId: "chap_from_approval", membership: null } });
  routes.set("/api/collective/gate-state", { body: { ok: true, isMember: opts.isMember ?? false, accessAllowed: opts.isMember ?? false, denialReason: opts.isMember ? null : opts.denialReason, denialMessage: opts.isMember ? null : `server message for ${opts.denialReason}` } });
  routes.set("/api/collective/membership/detail", { body: { membership: null } });
  routes.set("/api/collective/applicant/me", { body: { ok: true, membershipStatus: opts.membershipStatus ?? (opts.pending ? "pending_payment" : "none"), memberCategory: "individual", chapterId: "chap_from_approval", applicationFee: opts.fee ?? null, pending: opts.pending } });
  routes.set("/api/collective/membership/checkout", { body: { ok: true, hostedPaymentPageUrl: "https://checkout.example.invalid/hp/xyz" } });
  routes.set("/api/collective/membership/activation/retry", { body: { ok: true, activation: "active" } });
  routes.set("/api/collective/me/payment-quote", { status: 403, body: { ok: false, error: "not_collective_member" } });
  routes.set("/api/collective/me/payment-entries", { status: 403, body: { ok: false, error: "not_collective_member" } });
  routes.set("/api/collective/me/invoices", { status: 403, body: { ok: false, error: "not_collective_member" } });
  routes.set("/api/price-display-policy", { body: { ok: true, policy: { monthlyDisplayAllowed: false, annualOffered: true, monthlyOffered: false, forbidX12Derivation: true, showMonthlyEquivalent: false, model: "flat_annual", updatedAt: null, unavailableReason: null, scopes: [] } } });
  routes.set("/api/collective/public-settings", { body: { ok: true, settings: { supportEmail: "scale@capavate.com" } } });
  for (const [k, v] of Object.entries(opts.extra ?? {})) routes.set(k, v);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });
  render(<QueryClientProvider client={qc}><MembershipPage /></QueryClientProvider>);
  return qc;
}
beforeEach(() => { apiRequestMock.mockReset(); apiRequestMock.mockImplementation(defaultApiRequest); toastSpy.mockReset(); navigateSpy.mockReset(); routes.clear(); window.history.replaceState({}, "", "/collective/membership"); });
afterEach(() => cleanup());


const COMPANY_FEE_ELSEWHERE = "No personal membership fee is due on this page. If your company has a presentation fee outstanding, it is shown on the apply page.";

describe("Wave P A-WP-5a — the company fee note on an incomplete approval record", () => {
  it("is shown when the server reports a company presentation fee", async () => {
    mount({ denialReason: "membership_state_unknown", pending: { kind: "membership_state_unknown", detail: "no admission", companyFeeElsewhere: true }, catalog: "admin" });
    await waitFor(() => expect(screen.getByTestId("membership-state-unknown-card")).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId("text-company-fee-elsewhere").textContent).toBe(COMPANY_FEE_ELSEWHERE));
  });

  it("is not shown when the evidence is false or absent", async () => {
    for (const pending of [
      { kind: "membership_state_unknown", detail: "no admission", companyFeeElsewhere: false },
      { kind: "membership_state_unknown", detail: "no admission" },
    ]) {
      cleanup();
      mount({ denialReason: "membership_state_unknown", pending, catalog: "admin" });
      await waitFor(() => expect(screen.getByTestId("membership-state-unknown-card")).toBeTruthy());
      expect(screen.queryByTestId("text-company-fee-elsewhere")).toBeNull();
    }
  });

  it("is not shown on any other pending state", async () => {
    mount({ denialReason: "membership_payment_due", pending: { ...PENDING_DUE, companyFeeElsewhere: true }, catalog: "admin" });
    await waitFor(() => expect(screen.getByTestId("membership-due-card")).toBeTruthy());
    expect(screen.queryByTestId("text-company-fee-elsewhere")).toBeNull();
  });
});

describe("Wave P P-8 — a presentation charge on the old membership return link", () => {
  it("replaces the page with the presentation return page and settles nothing here", async () => {
    const redirectTo = "/founder/apply-to-collective/return?applicationId=fca_1&purpose=application&intent_id=int_legacy";
    window.history.replaceState({}, "", "/collective/membership?status=success&intent_id=int_legacy");
    mount({
      denialReason: "not_collective_member", pending: null,
      extra: { "/api/collective/membership/verify": { body: { ok: true, kind: "presentation_fee", redirectTo } } },
    });
    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith(redirectTo, { replace: true }));
    expect(posts).toContainEqual({ url: "/api/collective/membership/verify", body: { intent_id: "int_legacy" } });
    expect(toastSpy).not.toHaveBeenCalled();
  });

  it("does not follow a redirect outside the presentation return page", async () => {
    window.history.replaceState({}, "", "/collective/membership?status=success&intent_id=int_legacy");
    mount({
      denialReason: "not_collective_member", pending: null,
      extra: { "/api/collective/membership/verify": { body: { ok: true, kind: "presentation_fee", redirectTo: "https://elsewhere.invalid/" } } },
    });
    await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/verify")).toBe(true));
    await new Promise((r) => setTimeout(r, 30));
    expect(navigateSpy).not.toHaveBeenCalled();
  });
});
