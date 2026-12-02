/**
 * Release v26.95.0 Group C DOM verification for the founder Billing payment
 * method card and window (C1, C2) and the neighbouring Settings Billing tab
 * sentences and button label (C4).
 *
 * Mounts the real FounderBilling and Settings pages with fetch intercepted at
 * the HTTP boundary so the production queryClient and ApiError paths run end
 * to end.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";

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

const entitlementState = {
  activeCompanyId: "co_billing_test",
  isLoading: false,
};

const navigatedPaths: string[] = [];

vi.mock("@/lib/entitlement", () => ({
  useEntitlement: () => ({
    data: entitlementState.activeCompanyId
      ? { founder: { activeCompanyId: entitlementState.activeCompanyId } }
      : { founder: { activeCompanyId: "" } },
    isLoading: entitlementState.isLoading,
  }),
}));

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => entitlementState.activeCompanyId,
  useActiveCompany: () => ({
    isSuccess: Boolean(entitlementState.activeCompanyId),
    isLoading: entitlementState.isLoading,
    data: entitlementState.activeCompanyId
      ? {
          activeCompanyId: entitlementState.activeCompanyId,
          company: {
            id: entitlementState.activeCompanyId,
            companyId: entitlementState.activeCompanyId,
            name: "Northwind Bio",
            companyName: "Northwind Bio",
            billing: { plan: "founder_annual" },
          },
        }
      : undefined,
  }),
}));

vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useLocation: () => [
      window.location.pathname,
      (to: string) => {
        navigatedPaths.push(to);
        window.history.replaceState({}, "", to);
      },
    ],
    Link: ({ children, ...rest }: { children?: unknown }) => <a {...(rest as object)}>{children as never}</a>,
    Redirect: () => null,
  };
});

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: () => {} }),
  toast: () => {},
}));

import FounderBilling from "../Billing";
import Settings from "../Settings";

interface RecordedCall {
  method: string;
  url: string;
}

type RouteReply =
  | { kind: "json"; status: number; body: unknown }
  | { kind: "network" }
  | { kind: "deferred"; promise: Promise<Response> };

function jsonReply(status: number, body: unknown): RouteReply {
  return { kind: "json", status, body };
}

function makeResponse(status: number, body: unknown): Response {
  const raw = JSON.stringify(body);
  return new Response(raw, {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function deferredResponse(): {
  reply: RouteReply;
  resolveJson: (status: number, body: unknown) => void;
} {
  let resolveFn!: (res: Response) => void;
  const promise = new Promise<Response>((resolve) => {
    resolveFn = resolve;
  });
  return {
    reply: { kind: "deferred", promise },
    resolveJson: (status: number, body: unknown) => resolveFn(makeResponse(status, body)),
  };
}

let recordedCalls: RecordedCall[] = [];
let subscriptionHandler: (url: string) => RouteReply = () =>
  jsonReply(200, {
    ok: true,
    subscription: makeSubscription({ status: "active" }),
  });

function makeSubscription(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    companyId: entitlementState.activeCompanyId || "co_billing_test",
    status: "active",
    plan: "founder_annual",
    annualAmountMinor: 150000,
    currency: "USD",
    renewsOn: "2027-06-15",
    invoicesCount: 1,
    paymentDate: "2026-06-15T12:00:00.000Z",
    ...overrides,
  };
}

function installFetchStub() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? "GET").toUpperCase();
      recordedCalls.push({ method, url });

      if (url.includes("/api/founder/subscription/payment-method")) {
        return makeResponse(410, {
          ok: false,
          error: "payment_method_not_stored",
          message:
            "Capavate does not store cards. Card details are entered on Airwallex's secure payment page at checkout. Nothing was saved.",
        });
      }
      if (url.includes("/api/founder/subscription")) {
        const next = subscriptionHandler(url);
        if (next.kind === "network") {
          throw new TypeError("Failed to fetch");
        }
        if (next.kind === "deferred") {
          return next.promise;
        }
        return makeResponse(next.status, next.body);
      }
      if (url.includes("/api/founder/invoices")) {
        return makeResponse(200, { ok: true, invoices: [] });
      }
      if (url.includes("/api/collective/application-fee")) {
        return makeResponse(200, { amountMinor: 34000, currency: "USD", source: "db" });
      }
      if (url.includes("sponsorship-notice")) {
        return makeResponse(404, { ok: false, error: "NOT_FOUND" });
      }
      if (url.includes("/api/founder/profile")) {
        return makeResponse(200, { profile: { stage: "seed" } });
      }
      if (url.includes("/api/guidance/")) {
        return makeResponse(200, { records: [] });
      }
      return makeResponse(200, { ok: true });
    }),
  );
}

function mountBilling() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        queryFn: getQueryFn({ on401: "throw" }),
      },
    },
  });
  const view = render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>
          <FounderBilling />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
  return { ...view, qc };
}

function mountSettingsBillingTab() {
  window.history.replaceState({}, "", "/founder/settings?tab=billing-subscription");
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        queryFn: getQueryFn({ on401: "throw" }),
      },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>
          <Settings />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

function countSubscriptionReads(): number {
  return recordedCalls.filter((c) => c.method === "GET" && c.url.includes("/api/founder/subscription?")).length;
}

beforeEach(() => {
  onlineManager.setOnline(true);
  localStorage.clear();
  navigatedPaths.length = 0;
  recordedCalls = [];
  entitlementState.activeCompanyId = "co_billing_test";
  entitlementState.isLoading = false;
  subscriptionHandler = () =>
    jsonReply(200, {
      ok: true,
      subscription: makeSubscription({ status: "active" }),
    });
  window.history.replaceState({}, "", "/founder/billing");
  installFetchStub();
});

afterEach(() => {
  onlineManager.setOnline(true);
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("Founder Billing payment method card and explanation window", () => {
  it("renders the honest card copy, lock footer and explanation window with no card inputs or legacy phrases", async () => {
    mountBilling();
    const card = await screen.findByTestId("card-payment-method");

    expect(screen.getByTestId("text-payment-method-summary").textContent).toBe(
      "No card is stored on Capavate. You enter a card on Airwallex's secure payment page each time you make a payment.",
    );
    expect(screen.getByTestId("button-change-payment-method").textContent).toBe("How card payment works");
    expect(card.textContent).toContain("Card details are collected by Airwallex and never stored by Capavate.");
    expect(screen.queryByTestId("button-add-payment-method")).toBeNull();
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();

    await waitFor(() => expect(screen.getByTestId("card-current-plan").textContent).toContain("Renews on"));

    fireEvent.click(screen.getByTestId("button-change-payment-method"));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByText("How card payment works")).toBeTruthy();
    expect(
      within(dialog).getByText("Capavate never sees or stores your card number, expiry date, or security code."),
    ).toBeTruthy();
    expect(screen.getByTestId("text-payment-method-explainer").textContent).toBe(
      "Every subscription payment is completed on Airwallex's secure payment page. Capavate never keeps a card on file and never charges you automatically when a billing period ends.",
    );
    expect(
      within(dialog).getByText(
        "To pay with a different card, use that card on Airwallex's page the next time you make a payment.",
      ),
    ).toBeTruthy();
    expect(dialog.className).toContain("max-w-md");
    expect(screen.getByTestId("text-payment-method-state").getAttribute("role")).toBe("status");

    expect(dialog.querySelectorAll("input").length).toBe(0);
    expect(screen.queryByTestId("input-change-name")).toBeNull();
    expect(screen.queryByTestId("input-change-card")).toBeNull();
    expect(screen.queryByTestId("input-change-expiry")).toBeNull();
    expect(screen.queryByTestId("input-change-cvc")).toBeNull();
    expect(screen.queryByTestId("button-save-payment-method")).toBeNull();

    const fullText = `${document.body.textContent ?? ""}`;
    expect(fullText).not.toContain("encrypted end-to-end");
    expect(fullText).not.toContain("Your new card has been saved");
    expect(fullText).not.toContain("Visa");
    expect(fullText).not.toContain("No payment method on file");

    fireEvent.click(screen.getByTestId("button-close-payment-method"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    expect(recordedCalls.some((c) => c.url.includes("/api/founder/subscription/payment-method"))).toBe(false);
  });

  it("outcome 1 (still loading): shows Checking your subscription while the subscription read or entitlement is loading and keeps the Current plan skeleton", async () => {
    const pending = deferredResponse();
    subscriptionHandler = () => pending.reply;

    mountBilling();
    expect(screen.getByTestId("card-current-plan").querySelector(".animate-pulse")).not.toBeNull();
    expect(screen.getByTestId("card-current-plan").textContent).not.toContain("No active subscription.");

    fireEvent.click(await screen.findByTestId("button-change-payment-method"));

    const statusBox = await screen.findByTestId("text-payment-method-state");
    expect(statusBox.getAttribute("role")).toBe("status");
    expect(statusBox.textContent).toBe("Checking your subscription.");
    expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();

    await act(async () => {
      pending.resolveJson(200, { ok: true, subscription: null, code: "PP2669_B2_NO_CANONICAL_SUBSCRIPTION" });
    });

    await waitFor(() =>
      expect(screen.getByTestId("text-payment-method-state").textContent).toBe(
        "This company has no active paid plan and no payment is due. If you choose a plan later, you will enter your card on Airwallex's payment page at checkout.",
      ),
    );
    cleanup();

    // Entitlement still loading with an unresolved companyId: stays on row 1 (never flashes row 2 or row 4)
    // and the Current plan card runs its normal query (showing skeleton while subLoading is true).
    recordedCalls = [];
    entitlementState.activeCompanyId = "";
    entitlementState.isLoading = true;
    subscriptionHandler = () => jsonReply(400, { ok: false, error: "missing_company_id" });
    mountBilling();

    expect(screen.getByTestId("card-current-plan").querySelector(".animate-pulse")).not.toBeNull();
    fireEvent.click(await screen.findByTestId("button-change-payment-method"));
    await waitFor(() =>
      expect(recordedCalls.some((c) => c.url.includes("/api/founder/subscription?companyId="))).toBe(true),
    );
    expect((await screen.findByTestId("text-payment-method-state")).textContent).toBe(
      "Checking your subscription.",
    );
    expect(screen.getByTestId("text-payment-method-state").textContent).not.toContain("no active paid plan");
    expect(screen.getByTestId("text-payment-method-state").textContent).not.toContain("could not read");
  });

  it("entitlement finished with no company: follows the subscription query to row 2 when the read fails and row 4 when no subscription is returned", async () => {
    // Non-administrator empty companyId: server answers 400 missing_company_id -> row 2 (never stuck on loading).
    entitlementState.activeCompanyId = "";
    entitlementState.isLoading = false;
    subscriptionHandler = () => jsonReply(400, { ok: false, error: "missing_company_id" });
    mountBilling();

    await waitFor(() =>
      expect(recordedCalls.some((c) => c.url.includes("/api/founder/subscription?companyId="))).toBe(true),
    );
    fireEvent.click(screen.getByTestId("button-change-payment-method"));
    await waitFor(() =>
      expect(screen.getByTestId("text-payment-method-state").textContent).toBe(
        "We could not read your subscription just now, so this page cannot say whether a payment is due. No payment was taken. Close this window and try again.",
      ),
    );
    expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();
    cleanup();

    // Null subscription reply (200 subscription: null, and recognised 404 not_found) with no company -> row 4.
    const emptyNoPlanReplies: RouteReply[] = [
      jsonReply(200, { ok: true, subscription: null }),
      jsonReply(404, { ok: false, error: "not_found" }),
    ];
    for (const reply of emptyNoPlanReplies) {
      recordedCalls = [];
      entitlementState.activeCompanyId = "";
      entitlementState.isLoading = false;
      subscriptionHandler = () => reply;
      mountBilling();

      await waitFor(() =>
        expect(recordedCalls.some((c) => c.url.includes("/api/founder/subscription?companyId="))).toBe(true),
      );
      fireEvent.click(screen.getByTestId("button-change-payment-method"));
      await waitFor(() =>
        expect(screen.getByTestId("text-payment-method-state").textContent).toBe(
          "This company has no active paid plan and no payment is due. If you choose a plan later, you will enter your card on Airwallex's payment page at checkout.",
        ),
      );
      expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
      expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();
      cleanup();
    }
  });

  it("outcome 2 (could not be read): reports read failure without claiming nothing is due across 500, network failure, unrecognised 404 and ok:false", async () => {
    const failures: Array<[string, RouteReply]> = [
      ["500 server error", jsonReply(500, { ok: false, error: "internal_error" })],
      ["network error", { kind: "network" }],
      ["unrecognised 404", jsonReply(404, { ok: false, error: "gateway_unreachable" })],
      ["200 with ok:false", jsonReply(200, { ok: false, subscription: null })],
    ];

    for (const [, failureReply] of failures) {
      subscriptionHandler = () => failureReply;
      mountBilling();

      await waitFor(() =>
        expect(recordedCalls.some((c) => c.url.includes("/api/founder/subscription"))).toBe(true),
      );
      fireEvent.click(screen.getByTestId("button-change-payment-method"));

      await waitFor(() =>
        expect(screen.getByTestId("text-payment-method-state").textContent).toBe(
          "We could not read your subscription just now, so this page cannot say whether a payment is due. No payment was taken. Close this window and try again.",
        ),
      );
      expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
      expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();
      expect(screen.getByTestId("button-close-payment-method").textContent).toBe("Close");

      recordedCalls = [];
      cleanup();
    }
  });

  it("outcome 3 (complimentary) and precedence: comped status or complimentary plan (including active status) shows the complimentary sentence", async () => {
    const cases = [
      makeSubscription({ status: "comped", plan: "complimentary", annualAmountMinor: 0 }),
      makeSubscription({ status: "active", plan: "complimentary", annualAmountMinor: 0 }),
      makeSubscription({ status: "past_due", plan: "complimentary", annualAmountMinor: 0 }),
    ];

    for (const sub of cases) {
      subscriptionHandler = () => jsonReply(200, { ok: true, subscription: sub });
      mountBilling();
      await waitFor(() => expect(screen.getByTestId("card-current-plan").textContent).toContain("Renews on"));

      expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();
      fireEvent.click(screen.getByTestId("button-change-payment-method"));

      expect((await screen.findByTestId("text-payment-method-state")).textContent).toBe(
        "This company has complimentary access and no payment is due. No card is needed or stored.",
      );
      expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
      cleanup();
    }
  });

  it("outcome 4 (no plan): shows the no-plan sentence for both 200 subscription:null and recognised 404 not_found", async () => {
    const noPlanReplies: RouteReply[] = [
      jsonReply(200, { ok: true, subscription: null, code: "PP2669_B2_NO_CANONICAL_SUBSCRIPTION" }),
      jsonReply(404, { ok: false, error: "not_found" }),
    ];

    for (const reply of noPlanReplies) {
      subscriptionHandler = () => reply;
      mountBilling();
      await waitFor(() => expect(screen.getByTestId("card-current-plan").textContent).toContain("No active subscription."));

      expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();
      fireEvent.click(screen.getByTestId("button-change-payment-method"));

      await waitFor(() =>
        expect(screen.getByTestId("text-payment-method-state").textContent).toBe(
          "This company has no active paid plan and no payment is due. If you choose a plan later, you will enter your card on Airwallex's payment page at checkout.",
        ),
      );
      expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
      cleanup();
    }
  });

  it("outcome 5 (ending at period end): cancel_at_period_end shows the ending-at-period-end sentence ahead of active", async () => {
    subscriptionHandler = () =>
      jsonReply(200, {
        ok: true,
        subscription: makeSubscription({ status: "cancel_at_period_end" }),
      });

    mountBilling();
    await waitFor(() => expect(screen.getByTestId("button-resume-subscription-banner")).toBeTruthy());

    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();
    fireEvent.click(screen.getByTestId("button-change-payment-method"));

    expect((await screen.findByTestId("text-payment-method-state")).textContent).toBe(
      "Your subscription is set to end at the close of the current period and no payment is due right now. If you resume or subscribe again later, you can use any card you choose on Airwallex's payment page.",
    );
    expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
  });

  it("outcome 6 (payment not complete): surfaces Continue to checkout on both card and window and navigates to /founder/subscribe", async () => {
    for (const status of ["past_due", "pending_payment", "pending", "failed", "unpaid"]) {
      navigatedPaths.length = 0;
      subscriptionHandler = () =>
        jsonReply(200, {
          ok: true,
          subscription: makeSubscription({ status }),
        });

      mountBilling();
      const cardCheckoutBtn = await screen.findByTestId("button-go-to-payment-card");
      expect(cardCheckoutBtn.textContent).toBe("Continue to checkout");

      fireEvent.click(cardCheckoutBtn);
      expect(navigatedPaths).toEqual(["/founder/subscribe"]);

      fireEvent.click(screen.getByTestId("button-change-payment-method"));
      expect((await screen.findByTestId("text-payment-method-state")).textContent).toBe(
        "A subscription payment for this company is not complete. Select Continue to checkout to review your plan and pay on Airwallex's secure payment page.",
      );

      const modalCheckoutBtn = screen.getByTestId("button-go-to-payment");
      expect(modalCheckoutBtn.textContent).toBe("Continue to checkout");
      expect(screen.getByTestId("button-close-payment-method").textContent).toBe("Close");

      fireEvent.click(modalCheckoutBtn);
      expect(navigatedPaths).toEqual(["/founder/subscribe", "/founder/subscribe"]);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

      cleanup();
    }
  });

  it("outcome 7 (nothing due) and outcome 8 (ended): active, trialing and cancelled show their exact sentences with Close only", async () => {
    for (const status of ["active", "trialing"]) {
      subscriptionHandler = () =>
        jsonReply(200, {
          ok: true,
          subscription: makeSubscription({ status }),
        });

      mountBilling();
      await waitFor(() => expect(screen.getByTestId("card-current-plan").textContent).toContain("Renews on"));
      expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();

      fireEvent.click(screen.getByTestId("button-change-payment-method"));
      expect((await screen.findByTestId("text-payment-method-state")).textContent).toBe(
        "Your current plan is active and no payment is due right now. When your current period ends and you choose to renew, you can pay with any card on Airwallex's payment page.",
      );
      expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
      cleanup();
    }

    subscriptionHandler = () =>
      jsonReply(200, {
        ok: true,
        subscription: makeSubscription({ status: "cancelled" }),
      });

    mountBilling();
    await waitFor(() => expect(screen.getByTestId("card-current-plan").textContent).toContain("Cancelled"));
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();

    fireEvent.click(screen.getByTestId("button-change-payment-method"));
    expect((await screen.findByTestId("text-payment-method-state")).textContent).toBe(
      "This company's previous subscription has ended and no payment is due. If you choose a plan again, you will enter your card on Airwallex's payment page.",
    );
    expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
  });

  it("unknown status fallback: points neutrally to the Current plan card without claiming active standing, zero balance or checkout", async () => {
    subscriptionHandler = () =>
      jsonReply(200, {
        ok: true,
        subscription: makeSubscription({ status: "paused_review" }),
      });

    mountBilling();
    await waitFor(() => expect(screen.getByTestId("card-current-plan").textContent).toContain("paused_review"));
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();

    fireEvent.click(screen.getByTestId("button-change-payment-method"));
    const stateText = (await screen.findByTestId("text-payment-method-state")).textContent ?? "";
    expect(stateText).toBe("Your subscription status is shown on the Current plan card on this page.");
    expect(stateText).not.toContain("no payment is due");
    expect(stateText).not.toContain("active");
    expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
    expect(screen.getByTestId("button-close-payment-method").textContent).toBe("Close");
  });

  it("switching company while an earlier company's reply is still in flight never displays the earlier company's state", async () => {
    const slowFirstCompany = deferredResponse();
    const secondCompany = deferredResponse();

    entitlementState.activeCompanyId = "co_first_company";
    subscriptionHandler = (url: string) => {
      if (url.includes("companyId=co_first_company")) return slowFirstCompany.reply;
      return secondCompany.reply;
    };

    const { rerender, qc } = mountBilling();
    fireEvent.click(await screen.findByTestId("button-change-payment-method"));
    expect((await screen.findByTestId("text-payment-method-state")).textContent).toBe(
      "Checking your subscription.",
    );

    // Switch active company to co_second_company before co_first_company answers.
    entitlementState.activeCompanyId = "co_second_company";
    rerender(
      <QueryClientProvider client={qc}>
        <RoleProvider>
          <TooltipProvider>
            <FounderBilling />
          </TooltipProvider>
        </RoleProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("text-payment-method-state").textContent).toBe("Checking your subscription.");

    // Resolve co_second_company as active.
    await act(async () => {
      secondCompany.resolveJson(200, {
        ok: true,
        subscription: makeSubscription({ companyId: "co_second_company", status: "active" }),
      });
    });

    await waitFor(() =>
      expect(screen.getByTestId("text-payment-method-state").textContent).toBe(
        "Your current plan is active and no payment is due right now. When your current period ends and you choose to renew, you can pay with any card on Airwallex's payment page.",
      ),
    );
    expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();

    // Now the delayed co_first_company reply arrives with past_due; co_second_company must stay active.
    await act(async () => {
      slowFirstCompany.resolveJson(200, {
        ok: true,
        subscription: makeSubscription({ companyId: "co_first_company", status: "past_due" }),
      });
    });

    expect(screen.getByTestId("text-payment-method-state").textContent).toBe(
      "Your current plan is active and no payment is due right now. When your current period ends and you choose to renew, you can pay with any card on Airwallex's payment page.",
    );
    expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();
  });

  it("initial subscription query paused offline with no data shows row 2 with no no-payment-due sentence and no payment button", async () => {
    onlineManager.setOnline(false);

    const { qc } = mountBilling();
    await screen.findByTestId("card-payment-method");

    const qState = qc.getQueryState(["/api/founder/subscription", "co_billing_test"]);
    expect(qState?.status).toBe("pending");
    expect(qState?.fetchStatus).toBe("paused");
    expect(qState?.data).toBeUndefined();
    expect(countSubscriptionReads()).toBe(0);
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();

    fireEvent.click(screen.getByTestId("button-change-payment-method"));
    const stateBox = await screen.findByTestId("text-payment-method-state");
    expect(stateBox.textContent).toBe(
      "We could not read your subscription just now, so this page cannot say whether a payment is due. No payment was taken. Close this window and try again.",
    );
    expect(stateBox.textContent).not.toContain("no payment is due");
    expect(stateBox.textContent).not.toContain("no active paid plan");
    expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();
  });

  it("cached active subscription followed by a recognised 404 shows row 4 and no payment button", async () => {
    subscriptionHandler = () =>
      jsonReply(200, {
        ok: true,
        subscription: makeSubscription({ status: "active" }),
      });

    const { qc } = mountBilling();
    await waitFor(() =>
      expect(qc.getQueryState(["/api/founder/subscription", "co_billing_test"])?.status).toBe("success"),
    );
    expect(countSubscriptionReads()).toBe(1);

    subscriptionHandler = () => jsonReply(404, { ok: false, error: "not_found" });
    fireEvent.click(screen.getByTestId("button-refresh-invoices"));

    await waitFor(() =>
      expect(qc.getQueryState(["/api/founder/subscription", "co_billing_test"])?.status).toBe("error"),
    );
    // TanStack Query preserves the earlier active subscription in cache on refetch error.
    expect(
      (qc.getQueryData(["/api/founder/subscription", "co_billing_test"]) as { subscription?: { status?: string } })
        ?.subscription?.status,
    ).toBe("active");
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();

    fireEvent.click(screen.getByTestId("button-change-payment-method"));
    const stateBox = await screen.findByTestId("text-payment-method-state");
    expect(stateBox.textContent).toBe(
      "This company has no active paid plan and no payment is due. If you choose a plan later, you will enter your card on Airwallex's payment page at checkout.",
    );
    expect(stateBox.textContent).not.toContain("Your current plan is active");
    expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();
  });

  it("cached pending payment followed by a 500 error shows row 2 and hides the payment button on both card and window", async () => {
    subscriptionHandler = () =>
      jsonReply(200, {
        ok: true,
        subscription: makeSubscription({ status: "pending_payment" }),
      });

    const { qc } = mountBilling();
    await screen.findByTestId("button-go-to-payment-card");
    expect(qc.getQueryState(["/api/founder/subscription", "co_billing_test"])?.status).toBe("success");

    subscriptionHandler = () => jsonReply(500, { ok: false, error: "internal_error" });
    fireEvent.click(screen.getByTestId("button-refresh-invoices"));

    await waitFor(() => {
      const st = qc.getQueryState(["/api/founder/subscription", "co_billing_test"]);
      expect(st?.status).toBe("error");
      expect(st?.fetchStatus).toBe("idle");
    });
    // Cached data still carries pending_payment, yet the stale payment button must be hidden.
    expect(
      (qc.getQueryData(["/api/founder/subscription", "co_billing_test"]) as { subscription?: { status?: string } })
        ?.subscription?.status,
    ).toBe("pending_payment");
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();

    fireEvent.click(screen.getByTestId("button-change-payment-method"));
    await waitFor(() =>
      expect(screen.getByTestId("text-payment-method-state").textContent).toBe(
        "We could not read your subscription just now, so this page cannot say whether a payment is due. No payment was taken. Close this window and try again.",
      ),
    );
    expect(screen.getByTestId("text-payment-method-state").textContent).not.toContain("Continue to checkout");
    expect(screen.queryByTestId("button-go-to-payment")).toBeNull();
    expect(screen.queryByTestId("button-go-to-payment-card")).toBeNull();
  });

  it("failed read then window closed and reopened calls refetch once per open, shows row 1 in flight and settles on the succeeded row", async () => {
    subscriptionHandler = () => jsonReply(500, { ok: false, error: "internal_error" });

    const { qc } = mountBilling();
    await waitFor(() => {
      const st = qc.getQueryState(["/api/founder/subscription", "co_billing_test"]);
      expect(st?.status).toBe("error");
      expect(st?.fetchStatus).toBe("idle");
    });
    expect(countSubscriptionReads()).toBe(1);

    // First open after failed initial read: calls refetchSub once on open (1 -> 2), still fails -> settles on row 2.
    fireEvent.click(screen.getByTestId("button-change-payment-method"));
    await waitFor(() => {
      expect(countSubscriptionReads()).toBe(2);
      expect(screen.getByTestId("text-payment-method-state").textContent).toBe(
        "We could not read your subscription just now, so this page cannot say whether a payment is due. No payment was taken. Close this window and try again.",
      );
    });
    // Remains at 2 while open (no re-render loop or polling).
    expect(countSubscriptionReads()).toBe(2);

    // Close the window as instructed.
    fireEvent.click(screen.getByTestId("button-close-payment-method"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(countSubscriptionReads()).toBe(2);

    // Reopen the window: calls refetchSub once on open (2 -> 3), shows row 1 while in flight, then settles on row 6.
    const retryDeferred = deferredResponse();
    subscriptionHandler = () => retryDeferred.reply;

    fireEvent.click(screen.getByTestId("button-change-payment-method"));
    expect((await screen.findByTestId("text-payment-method-state")).textContent).toBe(
      "Checking your subscription.",
    );
    expect(countSubscriptionReads()).toBe(3);

    await act(async () => {
      retryDeferred.resolveJson(200, {
        ok: true,
        subscription: makeSubscription({ status: "pending_payment" }),
      });
    });

    await waitFor(() =>
      expect(screen.getByTestId("text-payment-method-state").textContent).toBe(
        "A subscription payment for this company is not complete. Select Continue to checkout to review your plan and pay on Airwallex's secure payment page.",
      ),
    );
    expect(screen.getByTestId("button-go-to-payment").textContent).toBe("Continue to checkout");
    expect(screen.getByTestId("button-go-to-payment-card").textContent).toBe("Continue to checkout");
    expect(countSubscriptionReads()).toBe(3);
  });

  it("successful read does not refetch when the window is opened, closed and reopened", async () => {
    subscriptionHandler = () =>
      jsonReply(200, {
        ok: true,
        subscription: makeSubscription({ status: "active" }),
      });

    const { qc } = mountBilling();
    await waitFor(() =>
      expect(qc.getQueryState(["/api/founder/subscription", "co_billing_test"])?.status).toBe("success"),
    );
    expect(countSubscriptionReads()).toBe(1);

    fireEvent.click(screen.getByTestId("button-change-payment-method"));
    expect((await screen.findByTestId("text-payment-method-state")).textContent).toBe(
      "Your current plan is active and no payment is due right now. When your current period ends and you choose to renew, you can pay with any card on Airwallex's payment page.",
    );
    expect(countSubscriptionReads()).toBe(1);

    fireEvent.click(screen.getByTestId("button-close-payment-method"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(countSubscriptionReads()).toBe(1);

    fireEvent.click(screen.getByTestId("button-change-payment-method"));
    expect((await screen.findByTestId("text-payment-method-state")).textContent).toBe(
      "Your current plan is active and no payment is due right now. When your current period ends and you choose to renew, you can pay with any card on Airwallex's payment page.",
    );
    expect(countSubscriptionReads()).toBe(1);
  });
});

describe("Founder Settings Billing tab payment method sentences and button label", () => {
  it("renders the updated hosted-checkout sentences and How card payment works button opening /founder/billing", async () => {
    subscriptionHandler = () => jsonReply(404, { ok: false, error: "not_found" });
    mountSettingsBillingTab();

    const topEmpty = await screen.findByTestId("empty-payment-method-top");
    expect(topEmpty.textContent).toBe("No card is stored on Capavate.");

    const cardEmpty = await screen.findByTestId("empty-payment-method");
    expect(cardEmpty.textContent).toBe(
      "No card is stored on Capavate. You enter a card on Airwallex's secure payment page each time you pay.",
    );

    const updateBtn = screen.getByTestId("button-update-card");
    expect(updateBtn.textContent).toBe("How card payment works");
    expect(updateBtn.textContent).not.toContain("Manage payment method");
    expect(updateBtn.getAttribute("href")).toBe("/founder/billing");
    expect(recordedCalls.some((c) => c.url.includes("/api/founder/subscription/payment-method"))).toBe(false);
  });
});
