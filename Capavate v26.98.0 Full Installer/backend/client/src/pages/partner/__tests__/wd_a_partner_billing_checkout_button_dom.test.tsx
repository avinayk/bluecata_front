/**
 * Release 26.94.0 fold (items 6 and should-fix): the real "Proceed to checkout" button on the partner Billing page.
 *
 *   • a click posts the partner checkout and hands the embedded block to the provider checkout
 *   • the client secret is not kept on the page (nothing of it is rendered, and a second click posts again rather
 *     than reusing a held block), so a partner who closed the provider's tab is taken back to the same reserved
 *     attempt by the server's resume
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { type ReactNode } from "react";

const redirectSpy = vi.hoisted(() => vi.fn(async (_a: unknown) => undefined));
vi.mock("@/lib/companyReferralCheckout", () => ({ redirectCompanyReferralCheckout: redirectSpy }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children?: ReactNode }) => <div>{children}</div> };
});
/* a sibling panel with its own reads, out of scope here */
vi.mock("@/components/partner/CompanyReferralEarnings", () => ({ CompanyReferralEarningsPanel: () => <div data-testid="referral-earnings-stub" /> }));
vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useSearch: () => "tab=subscription",
    useLocation: () => ["/collective/partner/billing", () => undefined],
    useRoute: () => [false, {}],
    Link: ({ href, children }: { href?: string; children?: ReactNode }) => react.createElement("a", { href: href ?? "#" }, children),
  };
});
vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true, error: null,
    identity: { partnerId: "p_wda", tier: "builder", subRole: "managing_partner", status: "active", identity: { userId: "u_wda", email: "gp@example.com", name: "GP" } },
  }),
}));

function jsonRes(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, statusText: String(status), text: async () => text, json: async () => JSON.parse(text), clone: () => jsonRes(status, body) } as unknown as Response;
}
const SECRET = "cs_SENTINEL_partner_billing";
let posts = 0;
beforeEach(() => {
  posts = 0;
  redirectSpy.mockClear();
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("/api/partner/me/subscribe")) return jsonRes(200, { tier: "partner_builder", cycle: "annual", amountMinor: 120000, currency: "USD", checkoutPath: "/api/partner/me/checkout", checkoutMethod: "POST" });
    if (u.includes("/api/partner/me/checkout") && init?.method === "POST") {
      posts += 1;
      return jsonRes(200, {
        subscriptionId: "psub_1", status: "pending", gatewayStatus: "REQUIRES_PAYMENT_METHOD", amountMinor: 120000, currency: "USD",
        /* Second fold (F5): the legacy root secret is in the answer; the page must not keep it. */
        clientSecret: SECRET,
        hostedPaymentPageUrl: null, returnUrl: "https://app.example/collective/partner/billing/return?paymentIntentId=int_1", stubMode: false,
        airwallex: { intent_id: "int_1", client_secret: SECRET, env: "demo", currency: "USD", successUrl: "https://app.example/collective/partner/billing/return?paymentIntentId=int_1" },
        currentPeriodEnd: null, resume: posts > 1,
      });
    }
    if (u.includes("/api/partner/me/subscription")) return jsonRes(200, { subscription: null, purchasableCycles: ["annual"], unavailableCycles: [] });
    return jsonRes(200, { ok: true, entries: [], rows: [], events: [], subscriptions: [], superseded: [], total: 0 });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("partner Billing — the real Proceed to checkout button", () => {
  it("hands the block to the provider, keeps no secret, and a second click posts again (the server resumes the same attempt)", async () => {
    const { default: PartnerBilling } = await import("../PartnerBilling");
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={qc}><PartnerBilling /></QueryClientProvider>);
    fireEvent.click(await screen.findByTestId("subscribe-quote-btn"));
    const link = await screen.findByTestId("subscribe-checkout-link");
    fireEvent.click(link.querySelector("button") ?? link);
    await waitFor(() => expect(redirectSpy).toHaveBeenCalledTimes(1));
    expect((redirectSpy.mock.calls[0]![0] as { airwallex: { client_secret: string } }).airwallex.client_secret).toBe(SECRET);
    await waitFor(() => expect(screen.getByTestId("subscribe-checkout-started")).toBeTruthy());
    expect(document.body.innerHTML).not.toContain(SECRET);
    /* Second fold (F7): a plain label, never the raw provider status. */
    expect(screen.getByTestId("subscribe-checkout-started").textContent).toContain("waiting for payment");
    expect(document.body.innerHTML).not.toContain("REQUIRES_PAYMENT_METHOD");
    expect(JSON.stringify(qc.getMutationCache().getAll().map((m) => m.state.data))).not.toContain(SECRET);
    fireEvent.click(screen.getByTestId("subscribe-checkout-link").querySelector("button") ?? screen.getByTestId("subscribe-checkout-link"));
    await waitFor(() => expect(posts).toBe(2));
    await waitFor(() => expect(screen.getByTestId("subscribe-checkout-resumed")).toBeTruthy());
    expect(document.body.innerHTML).not.toContain(SECRET);
  });
});
