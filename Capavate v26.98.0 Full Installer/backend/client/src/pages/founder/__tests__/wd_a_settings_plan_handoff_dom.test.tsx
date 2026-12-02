/**
 * Release 26.94.0 · A7 — the founder plan switch in Settings, one rendered test per branch of the
 * `POST /api/billing/plan` answer:
 *   • ordinary real paid (block, no page) → the provider checkout gets the block; never "Plan updated"
 *   • referral real paid → the same helper with the whole answer (unchanged)
 *   • referral reconciliation pending → the helper with the whole answer (its precedence kept)
 *   • stub → the return page the server answered (unchanged)
 *   • neither block nor page → "Plan change failed", never "Plan updated"
 *   • the provider checkout fails to open → "Payment redirect failed"
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;
if (typeof Element !== "undefined") {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.setPointerCapture ??= () => {};
  proto.releasePointerCapture ??= () => {};
  proto.scrollIntoView ??= () => {};
}

vi.mock("@/lib/entitlement", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/lib/entitlement");
  return {
    ...actual,
    useEntitlement: () => ({
      data: {
        userId: "u_pnc_founder",
        founder: {
          activeCompanyId: "co_w2c_founder",
          companies: [{ companyId: "co_w2c_founder", companyName: "Northstar Robotics" }],
        },
      },
      isLoading: false,
    }),
  };
});

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => "co_w2c_founder",
  useActiveCompany: () => ({
    isSuccess: true,
    isLoading: false,
    data: {
      activeCompanyId: "co_w2c_founder",
      company: {
        id: "co_w2c_founder",
        companyId: "co_w2c_founder",
        name: "Northstar Robotics",
        companyName: "Northstar Robotics",
        billing: { plan: "Founder Free" },
      },
    },
  }),
}));

vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useLocation: () => [window.location.pathname, vi.fn()],
    Link: ({ children, ...rest }: { children?: unknown }) => <a {...(rest as object)}>{children as never}</a>,
    Redirect: () => null,
  };
});

const toastSpy = vi.hoisted(() => vi.fn());
const redirectSpy = vi.hoisted(() => vi.fn(async (_d: unknown) => undefined));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }), toast: toastSpy }));
vi.mock("@/lib/companyReferralCheckout", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/lib/companyReferralCheckout");
  return { ...actual, redirectCompanyReferralCheckout: redirectSpy };
});

import Settings from "../Settings";
import { RoleProvider } from "@/lib/role";
import { NOT_FOUND, installFetch, json, mount, resetServer, server } from "./api_w2_c_founder_harness";

const TIER = { id: "tier_growth_cad", slug: "founder_growth_cad", name: "Founder Growth", annualPriceCents: 96000, offeredCadences: ["annual"], currency: "CAD", status: "live", features: [] };
const BLOCK = { intent_id: "int_a7", client_secret: "cs_a7", currency: "CAD", successUrl: "https://app.example/founder/billing/return?paymentIntentId=int_a7", env: "demo" };
const toastTitles = () => toastSpy.mock.calls.map((c) => (c[0] as { title?: string })?.title);

let hrefSet: string[] = [];
const realLocation = window.location;

beforeEach(() => {
  localStorage.clear();
  resetServer();
  installFetch();
  toastSpy.mockClear();
  redirectSpy.mockReset();
  redirectSpy.mockImplementation(async () => undefined);
  hrefSet = [];
  window.history.replaceState({}, "", "/founder/settings?tab=plan");
  const loc = { ...realLocation, pathname: "/founder/settings", search: "?tab=plan" } as Location;
  Object.defineProperty(loc, "href", { get: () => "http://localhost/founder/settings?tab=plan", set: (v: string) => { hrefSet.push(v); } });
  Object.defineProperty(window, "location", { configurable: true, value: loc });
});
afterEach(() => {
  cleanup();
  Object.defineProperty(window, "location", { configurable: true, value: realLocation });
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

async function switchWith(answer: Record<string, unknown>) {
  server.sponsorship = NOT_FOUND;
  server.other = [
    ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
    ["/api/founder/profile", () => json(200, { profile: { stage: "seed" } })],
    ["/api/founder/pricing-tiers", () => json(200, [TIER])],
    ["/api/billing/plan", () => json(200, answer)],
  ];
  mount(<RoleProvider><Settings /></RoleProvider>);
  const btn = await screen.findByTestId(`button-switch-${TIER.id}`);
  await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(btn);
}

describe("A7 · Settings plan switch hands off the payment", () => {
  it("ordinary real paid: the block goes to the provider checkout, never Plan updated", async () => {
    await switchWith({ ok: true, paymentIntentId: "int_a7", status: "REQUIRES_PAYMENT_METHOD", returnUrl: BLOCK.successUrl, airwallex: BLOCK });
    await waitFor(() => expect(redirectSpy).toHaveBeenCalledWith({ airwallex: BLOCK }));
    expect(toastTitles()).not.toContain("Plan updated");
    expect(hrefSet).toEqual([]);
  });

  it("referral real paid: the helper gets the whole answer", async () => {
    const answer = { ok: true, referralProgram: true, paymentIntentId: "int_a7", returnUrl: BLOCK.successUrl, airwallex: BLOCK };
    await switchWith(answer);
    await waitFor(() => expect(redirectSpy).toHaveBeenCalledTimes(1));
    expect((redirectSpy.mock.calls[0][0] as Record<string, unknown>).referralProgram).toBe(true);
    expect(toastTitles()).not.toContain("Plan updated");
  });

  it("referral reconciliation pending keeps its precedence", async () => {
    await switchWith({ ok: true, referralProgram: true, paymentPendingReconciliation: true, returnUrl: BLOCK.successUrl, airwallex: BLOCK });
    await waitFor(() => expect(redirectSpy).toHaveBeenCalledTimes(1));
    expect((redirectSpy.mock.calls[0][0] as Record<string, unknown>).paymentPendingReconciliation).toBe(true);
    expect(toastTitles()).not.toContain("Plan updated");
  });

  it("stub: the return page the server answered", async () => {
    await switchWith({ ok: true, stubMode: true, status: "SUCCEEDED", returnUrl: "/founder/billing/return?paymentIntentId=stub_1", hostedPaymentPageUrl: "/founder/billing/return?paymentIntentId=stub_1" });
    await waitFor(() => expect(hrefSet).toEqual(["/founder/billing/return?paymentIntentId=stub_1"]));
    expect(redirectSpy).not.toHaveBeenCalled();
  });

  it("neither block nor page: an error, never Plan updated", async () => {
    await switchWith({ ok: true, paymentIntentId: "int_a7", status: "REQUIRES_PAYMENT_METHOD" });
    await waitFor(() => expect(toastTitles()).toContain("Plan change failed"));
    expect(toastTitles()).not.toContain("Plan updated");
    expect(redirectSpy).not.toHaveBeenCalled();
    expect(hrefSet).toEqual([]);
  });

  it("the provider checkout fails to open: Payment redirect failed", async () => {
    redirectSpy.mockRejectedValueOnce(new Error("sdk"));
    await switchWith({ ok: true, paymentIntentId: "int_a7", status: "REQUIRES_PAYMENT_METHOD", airwallex: BLOCK });
    await waitFor(() => expect(toastTitles()).toContain("Payment redirect failed"));
    expect(toastTitles()).not.toContain("Plan updated");
  });
});
