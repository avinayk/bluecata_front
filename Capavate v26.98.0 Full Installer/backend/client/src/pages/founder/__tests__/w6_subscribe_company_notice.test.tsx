/**
 * Fix release v26.87.0 · CAP-08 and CAP-26 bullet 3 — the plan page names the
 * company it is about, says why, offers Switch company when the founder owns
 * more than one, and says so when the company already has the annual plan.
 * The plan form stays mounted in every case.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";

const state: {
  companies: Array<{ companyId: string; companyName: string }>;
  plan: string;
  subscription: { status: string; plan: string } | null;
  subscriptionStatus?: number;
} = { companies: [], plan: "Founder Free", subscription: null };

vi.mock("@/lib/entitlement", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/lib/entitlement");
  return {
    ...actual,
    useEntitlement: () => ({
      data: { userId: "u_w6_sub", founder: { activeCompanyId: "co_w6_sub_a", companies: state.companies } },
      isLoading: false,
    }),
  };
});
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompany: () => ({
    isSuccess: true,
    isLoading: false,
    data: { activeCompanyId: "co_w6_sub_a", company: { companyId: "co_w6_sub_a", billing: { plan: state.plan } } },
  }),
  useActiveCompanyId: () => "co_w6_sub_a",
}));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useLocation: () => ["/founder/subscribe", vi.fn()],
    Link: ({ children, ...rest }: { children?: unknown }) => <a {...(rest as object)}>{children as never}</a>,
    Redirect: () => null,
  };
});

import FounderSubscribe from "../Subscribe";

function serve() {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    if (url.includes("/api/founder/subscription")) {
      if (state.subscriptionStatus === 500) return new Response(JSON.stringify({ ok: false, error: "internal" }), { status: 500, headers: { "Content-Type": "application/json" } });
      return state.subscription
        ? ok({ ok: true, subscription: { companyId: "co_w6_sub_a", annualAmountMinor: 0, currency: "USD", renewsOn: "2027-11-01", cardLast4: null, ...state.subscription } })
        : new Response(JSON.stringify({ ok: false, error: "NOT_FOUND" }), { status: 404, headers: { "Content-Type": "application/json" } });
    }
    if (url.includes("/api/billing/tiers")) {
      return ok({ ok: true, tiers: [{ id: "tier_pro", slug: "founder_pro", name: "Founder Pro", annualPriceCents: 74000, offeredCadences: ["annual"], currency: "USD", status: "live", billingCycle: "annual" }] });
    }
    /* Lead pin move (AM-API-57): a company without a sponsorship answers 404, as the real route does; an empty 200 is not an answer. */
    if (url.includes("/sponsorship-notice")) return new Response(JSON.stringify({ ok: false, error: "NOT_FOUND" }), { status: 404, headers: { "Content-Type": "application/json" } });
    return ok({});
  });
}

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <FounderSubscribe />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); state.subscriptionStatus = undefined; });

const TWO = [{ companyId: "co_w6_sub_a", companyName: "Acme Robotics" }, { companyId: "co_w6_sub_b", companyName: "Beta Foods" }];

describe("CAP-08 — the plan page names the company", () => {
  it("Free with two companies shows the Free notice and the Switch company link", async () => {
    Object.assign(state, { companies: TWO, plan: "Founder Free", subscription: null });
    serve();
    mount();
    await waitFor(() => expect(screen.getByTestId("subscribe-company-notice")).toBeTruthy());
    expect(screen.getByTestId("subscribe-company-notice").textContent).toBe(
      "Acme Robotics is on the Free plan. Cap table, rounds, CRM and dataroom need the annual plan.",
    );
    const link = screen.getByTestId("subscribe-switch-company");
    expect(link.textContent).toBe("Switch company");
    expect(link.getAttribute("href")).toBe("/select-company");
    expect(screen.getByTestId("subscribe-header").textContent).toBe("Choose your plan");
    expect(screen.queryByTestId("subscribe-annual-plan-line")).toBeNull();
  });

  it("one company with no plan on record shows the no-plan notice and no Switch company link", async () => {
    Object.assign(state, { companies: TWO.slice(0, 1), plan: "Founder Pro", subscription: null });
    serve();
    mount();
    await waitFor(() => expect(screen.getByTestId("subscribe-company-notice")).toBeTruthy());
    expect(screen.getByTestId("subscribe-company-notice").textContent).toBe(
      "Acme Robotics has no active annual plan. Cap table, rounds, CRM and dataroom need the annual plan.",
    );
    expect(screen.queryByTestId("subscribe-switch-company")).toBeNull();
  });

  it("AM-W6-16: a failed subscription read says the plan could not be checked and never claims there is no plan", async () => {
    Object.assign(state, { companies: TWO.slice(0, 1), plan: "Founder Pro", subscription: null, subscriptionStatus: 500 });
    serve();
    mount();
    await waitFor(() => expect(screen.getByTestId("subscribe-company-plan-unavailable")).toBeTruthy());
    expect(screen.getByTestId("subscribe-company-plan-unavailable").textContent).toBe(
      "We could not check Acme Robotics's plan just now. Refresh the page to try again.",
    );
    expect(screen.queryByTestId("subscribe-company-notice")).toBeNull();
    expect(screen.queryByTestId("subscribe-annual-plan-line")).toBeNull();
  });

  it("a comped company shows the annual-plan line and the plan form is still present", async () => {
    Object.assign(state, { companies: TWO, plan: "Complimentary", subscription: { status: "comped", plan: "complimentary" } });
    serve();
    mount();
    await waitFor(() => expect(screen.getByTestId("subscribe-annual-plan-line")).toBeTruthy());
    expect(screen.getByTestId("subscribe-annual-plan-line").textContent).toBe("You are on the annual plan for Acme Robotics.");
    expect(screen.queryByTestId("subscribe-company-notice")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("button-subscribe")).toBeTruthy());
  });
});
