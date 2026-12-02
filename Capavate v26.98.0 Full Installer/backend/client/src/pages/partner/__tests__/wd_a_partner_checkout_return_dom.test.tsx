/**
 * Release 26.94.0 · A6 / A-WD-5 — the partner hand-off helper and the return page.
 *
 *   • the helper hands the embedded block to the provider checkout, follows only an absolute page, opens nothing for
 *     a $0 activation, and otherwise throws the existing "Checkout could not be started." sentence
 *   • both partner pay buttons go through the helper (no bare `window.location.assign(hostedPaymentPageUrl)` left)
 *   • the return page asks the partner's own confirmation route once before the status read, as a managing partner
 *   • the provider's "not paid" answer never shows "Payment received"; a paid answer shows the active state
 *   • a confirmation route failure still lets the status read run
 *   • another permitted reader does not call the confirmation route
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React, { type ReactNode } from "react";
import { PARTNER_WAVE_D_SEED } from "@/lib/partnerCopy.waveD.generated";

const redirectSpy = vi.hoisted(() => vi.fn(async () => undefined));
const roleState = vi.hoisted(() => ({ subRole: "managing_partner" }));
vi.mock("@/lib/companyReferralCheckout", () => ({ redirectCompanyReferralCheckout: redirectSpy }));
vi.mock("@/components/partner/PartnerShell", () => ({
  PartnerShell: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}));
vi.mock("wouter", () => ({
  useLocation: () => ["/collective/partner/billing/return", navigateStub],
  Link: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
}));
/* A fresh identity object on every render, as a re-reading hook may give: the page must not loop on it. */
vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true, error: null,
    identity: { partnerId: "p_wda", tier: "builder", subRole: roleState.subRole, status: "active", identity: { userId: "u_wda", email: "gp@example.com", name: "GP" } },
  }),
}));
const navigateStub = vi.hoisted(() => (() => undefined));

function jsonRes(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, statusText: String(status), text: async () => text, json: async () => JSON.parse(text), clone: () => jsonRes(status, body) } as unknown as Response;
}
let calls: string[] = [];
let reconcileAnswer: () => Response = () => jsonRes(200, { ok: true, state: "awaiting_confirmation", gatewayStatus: "REQUIRES_PAYMENT_METHOD" });
let statusAnswer: () => Response = () => jsonRes(200, { ok: true, state: "awaiting_confirmation", subscription: null, reference: { paymentIntentId: "int_1", merchantOrderId: null }, safeToRetry: false });

beforeEach(() => {
  calls = [];
  roleState.subRole = "managing_partner";
  reconcileAnswer = () => jsonRes(200, { ok: true, state: "awaiting_confirmation", gatewayStatus: "REQUIRES_PAYMENT_METHOD" });
  redirectSpy.mockClear();
  window.history.replaceState({}, "", "/collective/partner/billing/return?paymentIntentId=int_1&merchantOrderId=mo_1");
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    calls.push(`${init?.method ?? "GET"} ${u}`);
    if (u.includes("/api/partner/me/checkout/reconcile")) return reconcileAnswer();
    if (u.includes("/api/partner/me/checkout/status")) return statusAnswer();
    return jsonRes(200, { ok: true, entries: [] });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function mountReturn() {
  const { default: PartnerCheckoutReturn } = await import("../PartnerCheckoutReturn");
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><PartnerCheckoutReturn /></QueryClientProvider>);
}

describe("openPartnerCheckout", () => {
  it("block → provider checkout; absolute page → followed; free → nothing; neither → the existing sentence", async () => {
    const { openPartnerCheckout } = await import("@/lib/partnerCheckoutHandoff");
    const assign = vi.fn();
    const orig = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { ...orig, assign } });
    try {
      const block = { intent_id: "int_1", client_secret: "cs_1", env: "demo" as const, currency: "USD", successUrl: "https://app.example/collective/partner/billing/return?paymentIntentId=int_1" };
      await openPartnerCheckout({ airwallex: block, hostedPaymentPageUrl: null });
      expect(redirectSpy).toHaveBeenCalledWith({ airwallex: block });
      expect(assign).not.toHaveBeenCalled();

      await openPartnerCheckout({ hostedPaymentPageUrl: "https://pay.example/page" });
      expect(assign).toHaveBeenCalledWith("https://pay.example/page");

      assign.mockClear(); redirectSpy.mockClear();
      await openPartnerCheckout({ activatedFree: true });
      expect(assign).not.toHaveBeenCalled();
      expect(redirectSpy).not.toHaveBeenCalled();

      await expect(openPartnerCheckout({ hostedPaymentPageUrl: "/collective/partner/billing/return" })).rejects.toThrow("Checkout could not be started.");
      await expect(openPartnerCheckout({ hostedPaymentPageUrl: null })).rejects.toThrow("Checkout could not be started.");
      redirectSpy.mockRejectedValueOnce(new Error("sdk"));
      await expect(openPartnerCheckout({ airwallex: block })).rejects.toThrow("Checkout could not be started.");
      expect(assign).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: orig });
    }
  });

  it("both partner pay buttons go through the helper", () => {
    for (const p of ["client/src/pages/partner/PartnerBilling.tsx", "client/src/pages/partner/PartnerSubscribe.tsx"]) {
      const s = readFileSync(resolve(process.cwd(), p), "utf8");
      expect(s).toContain("openPartnerCheckout(");
      expect(s).not.toMatch(/window\.location\.assign\([a-z]+\??\.hostedPaymentPageUrl\)/);
    }
  });
});

describe("PartnerCheckoutReturn — the partner's own confirmation", () => {
  it("unpaid: the confirmation runs first, once, and the page never says Payment received", async () => {
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading")).toBeTruthy());
    const rec = calls.findIndex((c) => c.startsWith("POST") && c.includes("/checkout/reconcile"));
    const st = calls.findIndex((c) => c.includes("/checkout/status"));
    expect(rec).toBeGreaterThanOrEqual(0);
    expect(st).toBeGreaterThan(rec);
    expect(calls.filter((c) => c.includes("/checkout/reconcile")).length).toBe(1);
    expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe("Payment not completed yet");
    expect(document.body.textContent).not.toContain("Payment received");
    expect(document.body.textContent).toContain("No payment has been confirmed for this checkout.");
    expect(screen.getByTestId("button-checkout-return-to-billing").textContent).toBe("Return to Billing");
  });

  it("paid: the active state shows", async () => {
    reconcileAnswer = () => jsonRes(200, { ok: true, state: "active" });
    statusAnswer = () => jsonRes(200, { ok: true, state: "active", subscription: null, reference: { paymentIntentId: "int_1", merchantOrderId: null }, safeToRetry: false });
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-state-active")).toBeTruthy());
    expect(screen.getByTestId("button-checkout-return-to-billing").textContent).toBe("Go to Billing");
  });

  it("provider unreachable: the status read still runs and nothing claims the payment failed", async () => {
    reconcileAnswer = () => jsonRes(502, { ok: false, error: "gateway_unreachable" });
    statusAnswer = () => jsonRes(200, { ok: true, state: "awaiting_confirmation", subscription: null, reference: { paymentIntentId: "int_1", merchantOrderId: null }, safeToRetry: false });
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-state-awaiting_confirmation")).toBeTruthy());
    expect(calls.some((c) => c.includes("/checkout/status"))).toBe(true);
    expect(document.body.textContent).not.toContain("did not complete");
  });

  it("another permitted reader reads the status without calling the confirmation route", async () => {
    roleState.subRole = "associate";
    statusAnswer = () => jsonRes(200, { ok: true, state: "awaiting_confirmation", subscription: null, reference: { paymentIntentId: "int_1", merchantOrderId: null }, safeToRetry: false });
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading")).toBeTruthy());
    expect(calls.some((c) => c.includes("/checkout/reconcile"))).toBe(false);
  });
});

/* Release 26.94.0 fold (items 6, 9): neutral words for every unconfirmed state, "received" never before a paid
   record, the provider's "not completed" only when it says so, a "Check payment again" button for managing partners,
   no raw reference as text, and labels that are not slugs. */
describe("PartnerCheckoutReturn — fold items 6 and 9", () => {
  /* Third fold (G5c) pin move: the row carries its own bound intent, as the server's row does; the paid words now need it. */
  const pendingSub = { id: "psub_1", tierSlug: "partner_builder", cycle: "annual", status: "pending", amountMinor: 120000, currency: "USD", discountCode: null, discountMinor: 0, priceDerivation: null, activatedAt: null, currentPeriodEnd: null, paymentIntentId: "int_1" };
  const activeSub = { ...pendingSub, status: "active", activatedAt: "2026-11-22T00:00:00.000Z", currentPeriodEnd: "2027-11-22T00:00:00.000Z" };
  const st = (state: string, subscription: unknown, extra: Record<string, unknown> = {}) => () => jsonRes(200, { ok: true, state, subscription, reference: { paymentIntentId: "int_1", merchantOrderId: null }, safeToRetry: false, ...extra });

  it("a paid return first unreachable, then confirmed by Check payment again", async () => {
    let n = 0;
    reconcileAnswer = () => (++n === 1 ? jsonRes(502, { ok: false, error: "gateway_unreachable" }) : jsonRes(200, { ok: true, state: "active" }));
    statusAnswer = st("awaiting_confirmation", pendingSub);
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe("We could not reach the payment provider"));
    expect(document.body.textContent).not.toContain("received");
    expect(document.body.textContent).not.toContain("Amount charged");
    expect(document.body.textContent).toContain("Amount due");
    /* AppCard passes `title` through as the element's title attribute (components/ui/app-card.tsx). */
    expect(screen.getByTestId("partner-checkout-return-subscription").getAttribute("title")).toBe("What you are buying");
    statusAnswer = st("active", activeSub, { events: [{ id: "e1", eventName: "subscription.activated_by_reconcile", emittedAt: "2026-11-22T00:00:00.000Z" }] });
    fireEvent.click(screen.getByTestId("button-checkout-return-check-payment"));
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-state-active")).toBeTruthy());
    expect(calls.filter((c) => c.includes("/checkout/reconcile")).length).toBe(2);
    expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe("Payment confirmed — your plan is active");
    expect(screen.getByTestId("partner-checkout-return-subscription").getAttribute("title")).toBe("What you purchased");
    expect(document.body.textContent).toContain("Amount charged");
    expect(screen.getByTestId("checkout-return-tier").textContent).toBe("Builder");
    expect(screen.getByTestId("checkout-return-cycle").textContent).toBe("Annual");
    expect(screen.getByTestId("checkout-return-status").textContent).toBe("Active");
    expect(screen.getByTestId("checkout-return-event-e1").textContent).not.toContain("_");
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-announce").textContent).toBe("Payment confirmed — your plan is active"));
  });

  it("an associate never sees received before confirmation, and has no Check payment again", async () => {
    roleState.subRole = "associate";
    statusAnswer = st("awaiting_confirmation", pendingSub);
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe("Waiting for confirmation"));
    expect(document.body.textContent).not.toMatch(/received/i);
    expect(screen.queryByTestId("button-checkout-return-check-payment")).toBeNull();
    expect(screen.getByTestId("checkout-return-status").textContent).toBe("Waiting for payment confirmation");
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-announce").textContent).toBe("Waiting for confirmation"));
  });

  it("a processing provider status keeps the waiting words and offers Check payment again", async () => {
    reconcileAnswer = () => jsonRes(200, { ok: true, state: "awaiting_confirmation", gatewayStatus: "PENDING" });
    statusAnswer = st("awaiting_confirmation", pendingSub);
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe("Waiting for confirmation"));
    expect(document.body.textContent).not.toContain("not completed");
    expect(screen.getByTestId("button-checkout-return-check-payment")).toBeTruthy();
  });

  it("no money row: the page sends the partner to Billing for the same checkout and offers Check payment again", async () => {
    reconcileAnswer = () => jsonRes(200, { ok: true, state: "awaiting_confirmation", gatewayStatus: null, moneyRowMissing: true });
    statusAnswer = st("awaiting_confirmation", pendingSub);
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe("Your checkout is not finished on our side"));
    expect(screen.getByTestId("button-checkout-return-check-payment")).toBeTruthy();
  });

  it("unmatched: neutral words, no promise about the Billing page", async () => {
    reconcileAnswer = () => jsonRes(404, { ok: false, error: "not_found" });
    statusAnswer = st("pending_unmatched", null, { message: "the confirmation will appear on your Billing page" });
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe("Waiting for confirmation"));
    expect(document.body.textContent).not.toContain("will appear on your Billing page");
    expect(screen.queryByTestId("button-checkout-return-check-payment")).toBeNull();
  });

  it("expired at the provider: not completed, retry offered by the server", async () => {
    reconcileAnswer = () => jsonRes(200, { ok: true, state: "failed", gatewayStatus: "EXPIRED", safeToRetry: true });
    /* Second fold (F7) pin move: the failed words now need the server's terminal evidence (terminalConfirmed). */
    statusAnswer = () => jsonRes(200, { ok: true, state: "failed", subscription: { ...pendingSub, status: "failed" }, reference: { paymentIntentId: "int_1", merchantOrderId: null }, safeToRetry: true, terminalConfirmed: true });
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-state-failed")).toBeTruthy());
    expect(screen.getByTestId("button-checkout-return-start-again")).toBeTruthy();
    expect(screen.getByTestId("checkout-return-status").textContent).toBe("Not completed");
  });

  it("the reference is never shown as text; Copy reference for support copies it", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    statusAnswer = st("awaiting_confirmation", pendingSub);
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-reference")).toBeTruthy());
    expect(screen.getByTestId("partner-checkout-return-reference").textContent).not.toContain("int_1");
    expect(document.body.textContent).not.toContain("int_1");
    fireEvent.click(screen.getByTestId("button-checkout-return-copy-reference"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("int_1"));
    await waitFor(() => expect(screen.getByTestId("button-checkout-return-copy-reference").textContent).toBe("Reference copied"));
  });

  /* Release 26.94.0 second fold (F4, F7). */
  it("F7: a failed status without terminal evidence keeps the waiting words, no start again, no 'nothing was charged'", async () => {
    reconcileAnswer = () => jsonRes(200, { ok: true, state: "awaiting_confirmation", gatewayStatus: "PENDING" });
    statusAnswer = st("failed", { ...pendingSub, status: "failed" }, { safeToRetry: true, terminalConfirmed: false });
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe("Waiting for confirmation"));
    expect(document.body.textContent).not.toMatch(/nothing was charged/i);
    expect(screen.queryByTestId("button-checkout-return-start-again")).toBeNull();
    expect(screen.getByTestId("checkout-return-status").textContent).toBe("Waiting for payment confirmation");
  });

  it("F4: the status-read-error card offers a managing partner Check payment again, which asks the provider", async () => {
    statusAnswer = () => jsonRes(500, { ok: false, error: "MONEY_ROUTE_FAILED" });
    await mountReturn();
    const btn = await screen.findByTestId("button-checkout-return-check-payment-error");
    const before = calls.filter((c) => c.startsWith("POST") && c.includes("/checkout/reconcile")).length;
    fireEvent.click(btn);
    await waitFor(() => expect(calls.filter((c) => c.startsWith("POST") && c.includes("/checkout/reconcile")).length).toBe(before + 1));
  });

  it("F4: the error card's provider re-check is not offered to a reader who cannot pay", async () => {
    roleState.subRole = "associate";
    statusAnswer = () => jsonRes(500, { ok: false, error: "MONEY_ROUTE_FAILED" });
    await mountReturn();
    await screen.findByTestId("partner-checkout-return-error");
    expect(screen.queryByTestId("button-checkout-return-check-payment-error")).toBeNull();
  });

  it("F4: a check already running answers 'already checking' and keeps Check payment again", async () => {
    reconcileAnswer = () => jsonRes(409, { ok: false, error: "CHECK_IN_PROGRESS" });
    statusAnswer = st("awaiting_confirmation", pendingSub);
    await mountReturn();
    /* Third fold (G3) pin move: the title was reworded by the lead; it is read from the seed by key. */
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe(PARTNER_WAVE_D_SEED["partner.billing.return_already_checking"].title));
    expect(screen.getByTestId("button-checkout-return-check-payment")).toBeTruthy();
    expect(document.body.textContent).not.toContain("could not reach");
  });

  it("F4: a missing money record shows the support sentence", async () => {
    reconcileAnswer = () => jsonRes(200, { ok: true, state: "awaiting_confirmation", gatewayStatus: null, moneyRowMissing: true, supportMessage: "Do not pay again. Contact support." });
    statusAnswer = st("awaiting_confirmation", pendingSub);
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-record-missing-support").textContent).toContain("Contact support"));
  });
});

/* Release 26.94.0 third fold (G5b, G5c). */
describe("PartnerCheckoutReturn — third fold G5", () => {
  const sub = { id: "psub_1", tierSlug: "partner_builder", cycle: "annual", status: "failed", amountMinor: 120000, currency: "USD", discountCode: null, discountMinor: 0, priceDerivation: null, activatedAt: null, currentPeriodEnd: null, paymentIntentId: "int_1" };
  const st = (state: string, subscription: unknown, extra: Record<string, unknown> = {}) => () => jsonRes(200, { ok: true, state, subscription, reference: { paymentIntentId: "int_1", merchantOrderId: null }, safeToRetry: false, ...extra });

  for (const state of ["failed", "cancelled"] as const) {
    it(`G5b: a bound ${state} row whose end is not proved can be checked again by a managing partner, never started again`, async () => {
      reconcileAnswer = () => jsonRes(200, { ok: true, state, gatewayStatus: null, safeToRetry: false });
      statusAnswer = st(state, { ...sub, status: state }, { terminalConfirmed: false });
      await mountReturn();
      await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe(PARTNER_WAVE_D_SEED["partner.billing.return_waiting"].title));
      expect(screen.getByTestId("button-checkout-return-check-payment")).toBeTruthy();
      expect(screen.getByTestId("button-checkout-return-refresh")).toBeTruthy();
      expect(screen.queryByTestId("button-checkout-return-start-again")).toBeNull();
      const before = calls.filter((c) => c.includes("/checkout/reconcile")).length;
      fireEvent.click(screen.getByTestId("button-checkout-return-check-payment"));
      await waitFor(() => expect(calls.filter((c) => c.includes("/checkout/reconcile")).length).toBe(before + 1));
    });
  }

  it("G5b: an associate sees the waiting words on such a row without Check payment again", async () => {
    roleState.subRole = "associate";
    statusAnswer = st("failed", sub, { terminalConfirmed: false });
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe(PARTNER_WAVE_D_SEED["partner.billing.return_waiting"].title));
    expect(screen.queryByTestId("button-checkout-return-check-payment")).toBeNull();
    expect(screen.queryByTestId("button-checkout-return-start-again")).toBeNull();
  });

  it("G5c: a plan activated without a payment says no payment was needed, never Payment confirmed or Amount charged", async () => {
    reconcileAnswer = () => jsonRes(404, { ok: false, error: "not_found" });
    statusAnswer = st("active", { ...sub, status: "active", amountMinor: 0, paymentIntentId: null, activatedAt: "2026-11-22T00:00:00.000Z" });
    await mountReturn();
    const seed = PARTNER_WAVE_D_SEED["partner.billing.return_no_payment_needed"];
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe(seed.title));
    expect(document.body.textContent).toContain(seed.body);
    expect(document.body.textContent).not.toContain("Payment confirmed");
    expect(document.body.textContent).not.toContain("Amount charged");
    expect(screen.getByTestId("partner-checkout-return-subscription").getAttribute("title")).toBe("Your plan");
  });

  it("G5c: a paid row with its own intent keeps the paid words", async () => {
    reconcileAnswer = () => jsonRes(200, { ok: true, state: "active" });
    statusAnswer = st("active", { ...sub, status: "active" });
    await mountReturn();
    await waitFor(() => expect(screen.getByTestId("partner-checkout-return-heading").textContent).toBe("Payment confirmed — your plan is active"));
    expect(document.body.textContent).toContain("Amount charged");
  });
});
