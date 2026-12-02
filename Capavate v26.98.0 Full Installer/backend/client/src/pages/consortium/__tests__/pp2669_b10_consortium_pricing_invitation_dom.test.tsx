/**
 * PP2669 · B10 / owner ruling R9 — /consortium/pricing is invitation-only.
 *  - anonymous (401) and signed-in non-partner (403) visitors get the explanatory
 *    card with the partner sign-in link, and NO tier name or amount;
 *  - a signed-in partner sees ONLY their own effective plan;
 *  - the page never requests the GET /api/consortium/pricing tier catalogue;
 *  - an annual amount is worded by describeAnnualPrice under the display switch.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Mode = "anon" | "non_partner" | "partner_annual" | "partner_unpriced" | "partner_no_period" | "server_error";
let mode: Mode = "anon";
let showMonthlyEquivalent = true;
const requested: string[] = [];

const pathOf = (url: string) => new URL(url, "http://fixture.invalid").pathname;
const mk = (status: number, body: unknown) =>
  ({ ok: status < 400, status, headers: new Headers({ "content-type": "application/json" }), json: async () => body, text: async () => JSON.stringify(body), clone() { return this; } }) as unknown as Response;

function partnerMe(price: unknown) {
  return {
    partnerId: "p_1",
    tier: "nexus",
    effectivePlan: price === undefined ? null : { tier: "nexus", features: {}, arrangement: {}, price },
    effectivePlanError: price === undefined ? "No price is on record for this tier." : null,
  };
}

const handler = vi.fn(async (url: string) => {
  const p = pathOf(url);
  requested.push(p);
  if (p === "/api/price-display-policy") {
    return mk(200, { ok: true, policy: { monthlyDisplayAllowed: false, showMonthlyEquivalent } });
  }
  if (p === "/api/partner/me") {
    switch (mode) {
      case "anon": return mk(401, { ok: false, error: "UNAUTHORIZED" });
      case "non_partner": return mk(403, { ok: false, error: "not_a_partner" });
      case "partner_annual": return mk(200, partnerMe({ amountMinor: 24000, currency: "USD", source: "tier_advertised", billingPeriod: "annual" }));
      case "partner_unpriced": return mk(200, partnerMe(undefined));
      case "partner_no_period": return mk(200, partnerMe({ amountMinor: 24000, currency: "USD", source: "tier_advertised", billingPeriod: null }));
      case "server_error": return mk(500, { ok: false });
    }
  }
  if (p === "/api/consortium/pricing") {
    return mk(200, { ok: true, tiers: [{ slug: "orbit", label: "Orbit", amountMinor: 99900, currency: "USD", billingPeriod: "annual" }] });
  }
  return mk(200, { ok: true });
});

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (_m: string, url: string) => handler(String(url)) };
});
vi.stubGlobal("fetch", vi.fn(async (input: unknown) => handler(typeof input === "string" ? input : String((input as { url?: string })?.url ?? input))));

import ConsortiumPricing, { describeOwnPlanPrice, INVITATION_ONLY_TITLE, PARTNER_SIGN_IN_HREF } from "../ConsortiumPricing";

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  return render(<QueryClientProvider client={qc}><ConsortiumPricing /></QueryClientProvider>);
}

const MONEY = /[$€£¥]\s?\d|\d[\d,]*\.\d{2}/;

beforeEach(() => { requested.length = 0; showMonthlyEquivalent = true; });
afterEach(() => cleanup());

describe("PP2669 · B10 — anonymous and non-partner visitors", () => {
  for (const m of ["anon", "non_partner"] as const) {
    it(`${m}: explanatory card with partner sign-in link, no tier and no amount`, async () => {
      mode = m;
      mount();
      const card = await screen.findByTestId("consortium-pricing-invitation-only");
      expect(card.textContent).toContain(INVITATION_ONLY_TITLE);
      const signIn = screen.getByTestId("consortium-pricing-sign-in");
      expect(signIn.getAttribute("href")).toBe(PARTNER_SIGN_IN_HREF);
      const page = screen.getByTestId("consortium-pricing").textContent ?? "";
      expect(page).not.toMatch(MONEY);
      expect(page).not.toMatch(/Orbit|Nexus|Catalyst|Constellation/i);
      expect(screen.queryByTestId("consortium-pricing-own-plan")).toBeNull();
      expect(requested).not.toContain("/api/consortium/pricing");
    });
  }

  it("non-partner copy tells a signed-in user to use the invited account", async () => {
    mode = "non_partner";
    mount();
    const card = await screen.findByTestId("consortium-pricing-invitation-only");
    expect(card.textContent).toMatch(/not a Consortium Partner account/);
  });

  it("a server error is an error, not the invitation card and not a price", async () => {
    mode = "server_error";
    mount();
    expect(await screen.findByTestId("consortium-pricing-error")).toBeTruthy();
    expect(screen.queryByTestId("consortium-pricing-invitation-only")).toBeNull();
    expect(screen.getByTestId("consortium-pricing").textContent ?? "").not.toMatch(MONEY);
  });
});

describe("PP2669 · B10 — a signed-in partner sees only their own plan", () => {
  it("annual plan with the monthly-equivalent switch on → describeAnnualPrice wording", async () => {
    mode = "partner_annual";
    showMonthlyEquivalent = true;
    mount();
    const price = await screen.findByTestId("consortium-pricing-own-price");
    await vi.waitFor(() => expect(price.textContent).toBe("$20.00 per month"));
    expect(screen.getByTestId("consortium-pricing-own-price-detail").textContent).toBe("billed annually ($240.00/yr)");
    expect(screen.getByTestId("consortium-pricing-own-tier").textContent).toBe("Nexus");
    const page = screen.getByTestId("consortium-pricing").textContent ?? "";
    expect(page).not.toMatch(/Orbit|\$999/);
    expect(requested).not.toContain("/api/consortium/pricing");
  });

  it("annual plan with the switch off → annual figure only", async () => {
    mode = "partner_annual";
    showMonthlyEquivalent = false;
    mount();
    const price = await screen.findByTestId("consortium-pricing-own-price");
    expect(price.textContent).toBe("$240.00 per year");
    expect(screen.queryByTestId("consortium-pricing-own-price-detail")).toBeNull();
  });

  it("unpriced plan → no figure, says why, shows the server's reason", async () => {
    mode = "partner_unpriced";
    mount();
    expect((await screen.findByTestId("consortium-pricing-own-price-unavailable")).textContent).toMatch(/no price on record/);
    expect(screen.getByTestId("consortium-pricing-own-plan-error").textContent).toMatch(/No price is on record/);
    expect(screen.getByTestId("consortium-pricing").textContent ?? "").not.toMatch(MONEY);
  });

  it("R95 — an amount without a billing period prints no figure", async () => {
    mode = "partner_no_period";
    mount();
    expect((await screen.findByTestId("consortium-pricing-own-price-unavailable")).textContent).toMatch(/billing period is not on record/);
    expect(screen.getByTestId("consortium-pricing").textContent ?? "").not.toMatch(MONEY);
  });
});

describe("PP2669 · B10 — describeOwnPlanPrice (pure)", () => {
  it("monthly amount is reported, never derived", () => {
    expect(describeOwnPlanPrice({ amountMinor: 2000, currency: "USD", source: "tier_advertised", billingPeriod: "monthly" }, true).headline).toBe("$20.00 per month");
  });
  it("a zero partner override is complimentary, not $0.00", () => {
    const v = describeOwnPlanPrice({ amountMinor: 0, currency: "USD", source: "partner_override", billingPeriod: "annual" }, true);
    expect(v.headline).toBe("Complimentary");
  });
  it("zero-decimal currency uses its own minor units", () => {
    const v = describeOwnPlanPrice({ amountMinor: 120000, currency: "JPY", source: "tier_advertised", billingPeriod: "annual" }, false);
    expect(v.headline).toContain("120,000");
  });
});
