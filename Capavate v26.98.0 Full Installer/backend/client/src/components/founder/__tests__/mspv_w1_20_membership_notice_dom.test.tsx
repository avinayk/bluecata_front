/**
 * MSPV Wave 1 · G1 · W1-20 · DOM: the founder membership notice banner in each
 * state, its per-day dismissal, the admin standings "ending within" filter with
 * the canonical period end column, and the pricing feature flag switch.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RoleProvider } from "@/lib/role";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/useActiveCompany", () => ({ useActiveCompanyId: () => "co_notice" }));
const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import { MembershipNoticeBanner, localDayKey, type MembershipNoticeView } from "../MembershipNoticeBanner";
import { SubscriptionsTab, endsWithinDays } from "@/pages/admin/Pricing";
import PricingModelDetail from "@/pages/admin/PricingModelDetail";

const RECORDS: Record<string, { title: string; body: string }> = {
  "membership.notice.heading": { title: "Your membership ends in {daysLeft} days", body: "Your Capavate membership ends on {periodEnd}. It does not renew automatically." },
  "membership.notice.ended": { title: "Your membership has ended", body: "Your Capavate membership ended on {periodEnd}." },
  "membership.notice.services_intro": { title: "What stops when it ends", body: "These services need an active membership:" },
  "membership.notice.new_period": { title: "Renewing", body: "Renewing starts a new membership period." },
  "membership.notice.renew_now": { title: "Renew now", body: "Open the billing page." },
  "membership.notice.dismiss": { title: "Hide until tomorrow", body: "Hide this notice for today." },
  "admin.pricing.standings.ending_within": { title: "Ending within (days)", body: "x" },
  "admin.pricing.standings.period_end": { title: "Period end", body: "x" },
  "admin.pricing.feature.requires_membership": { title: "Needs membership", body: "x" },
};

function json(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

function guidanceResponse(url: string) {
  const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
  const records: Record<string, unknown> = {};
  for (const k of keys) if (RECORDS[k]) records[k] = { ...RECORDS[k], why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
  return { ok: true, records, missing: keys.filter((k) => !RECORDS[k]) };
}

function mount(node: React.ReactNode, routes: Record<string, (method: string, body?: unknown) => unknown>, path = "/founder/dashboard") {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    if (url.startsWith("/api/guidance")) return json(guidanceResponse(url));
    for (const [pattern, fn] of Object.entries(routes)) if (new RegExp(pattern).test(url)) return json(await fn(method, body));
    /* Lead pin move (AM-API-57): no sponsorship is a 404, as the real route answers; an empty 200 is unavailable. */
    if (url.includes("/sponsorship-notice")) throw Object.assign(new Error("404: not found"), { status: 404 });
    return json({});
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const { hook } = memoryLocation({ path, static: true });
  return render(
    <QueryClientProvider client={qc}><TooltipProvider><Router hook={hook}><RoleProvider>{node}</RoleProvider></Router></TooltipProvider></QueryClientProvider>,
  );
}

const notice = (over: Partial<MembershipNoticeView>): MembershipNoticeView => ({
  companyId: "co_notice", state: "ending", periodEnd: "2026-11-16T00:00:00.000Z", daysLeft: 10, threshold: 14,
  thresholds: [60, 30, 14, 7], services: [{ key: "reports", label: "Investor reports" }], renewPath: "/founder/billing", dismissible: true, ...over,
});

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); apiRequestMock.mockReset(); });

describe("W1-20 membership notice banner", () => {
  it("ending: states days left, end date, services and the renew link, tone by threshold", async () => {
    mount(<MembershipNoticeBanner />, { "membership-notice": () => notice({}) });
    expect((await screen.findByTestId("membership-notice-title")).textContent).toContain("Your membership ends in 10 days");
    expect((screen.getByTestId("membership-notice-body")).textContent).toContain("ends on 16 November 2026");
    expect((screen.getByTestId("membership-notice-service-reports")).textContent).toContain("Investor reports");
    expect((screen.getByTestId("link-membership-renew")).getAttribute("href")).toBe("/founder/billing");
    expect((screen.getByTestId("membership-notice")).getAttribute("data-tone")).toBe("warning");
  });

  it("final threshold uses the final tone; current uses the neutral tone", async () => {
    mount(<MembershipNoticeBanner />, { "membership-notice": () => notice({ daysLeft: 5, threshold: 7 }) });
    expect((await screen.findByTestId("membership-notice")).getAttribute("data-tone")).toBe("final");
    cleanup();
    mount(<MembershipNoticeBanner />, { "membership-notice": () => notice({ state: "current", daysLeft: 200, threshold: null }) });
    expect((await screen.findByTestId("membership-notice")).getAttribute("data-tone")).toBe("neutral");
  });

  it("ended: the ended record, no dismiss button, ignored dismissal for today", async () => {
    localStorage.setItem("capavate.membershipNotice.dismissedOn.co_notice", localDayKey());
    mount(<MembershipNoticeBanner />, { "membership-notice": () => notice({ state: "ended", daysLeft: -3, threshold: null, dismissible: false }) });
    expect((await screen.findByTestId("membership-notice-title")).textContent).toContain("Your membership has ended");
    expect((screen.getByTestId("membership-notice")).getAttribute("data-tone")).toBe("ended");
    expect(screen.queryByTestId("button-membership-notice-dismiss")).toBeNull();
  });

  it("no end: nothing is shown", async () => {
    mount(<MembershipNoticeBanner />, { "membership-notice": () => notice({ state: "no_end", periodEnd: null, daysLeft: null, threshold: null }) });
    await waitFor(() => expect(apiRequestMock).toHaveBeenCalled());
    expect(screen.queryByTestId("membership-notice")).toBeNull();
  });

  it("unavailable (malformed setting or unknown billing cycle): nothing is shown", async () => {
    mount(<MembershipNoticeBanner />, { "membership-notice": () => notice({ state: "unavailable", threshold: null, thresholds: [] }) });
    await waitFor(() => expect(apiRequestMock).toHaveBeenCalled());
    expect(screen.queryByTestId("membership-notice")).toBeNull();
  });

  it("dismissal hides it for the calendar day and it returns on another day", async () => {
    mount(<MembershipNoticeBanner />, { "membership-notice": () => notice({}) });
    fireEvent.click(await screen.findByTestId("button-membership-notice-dismiss"));
    expect(screen.queryByTestId("membership-notice")).toBeNull();
    expect(localStorage.getItem("capavate.membershipNotice.dismissedOn.co_notice")).toBe(localDayKey());
    cleanup();
    localStorage.setItem("capavate.membershipNotice.dismissedOn.co_notice", "2000-01-01");
    mount(<MembershipNoticeBanner />, { "membership-notice": () => notice({}) });
    expect(await screen.findByTestId("membership-notice")).toBeTruthy();
  });
});

describe("W1-20 admin standings filter", () => {
  it("endsWithinDays reads the canonical period end only", () => {
    const now = Date.parse("2026-11-06T00:00:00.000Z");
    expect(endsWithinDays("2026-11-20T00:00:00.000Z", 30, now)).toBe(true);
    expect(endsWithinDays("2027-01-20T00:00:00.000Z", 30, now)).toBe(false);
    expect(endsWithinDays("2026-11-01T00:00:00.000Z", 30, now)).toBe(false);
    expect(endsWithinDays(null, 30, now)).toBe(false);
  });

  it("filters the table and shows the canonical period end in place of the legacy renewal date", async () => {
    const soon = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const subs = ["co_soon", "co_later"].map((companyId) => ({ companyId, status: "active", plan: "founder_pro", annualAmountMinor: 84_000, currency: "USD", renewsOn: "2030-01-01", cardLast4: null, invoicesCount: 0, version: 1, revisionHash: "h", updatedAt: "2026-01-01", updatedBy: "x" }));
    mount(<SubscriptionsTab />, {
      "/api/admin/subscriptions$": () => ({ subscriptions: subs }),
      "company-standings$": () => ({ standings: [
        { companyId: "co_soon", state: "active_annual", label: "Capavate Annual", source: "canonical", periodEnd: soon, legacyRecord: null },
        { companyId: "co_later", state: "active_annual", label: "Capavate Annual", source: "canonical", periodEnd: "2029-06-01T00:00:00.000Z", legacyRecord: null },
      ] }),
    }, "/admin/pricing");
    await waitFor(() => expect(screen.getByTestId("head-period-end").textContent).toContain("Period end"));
    await screen.findByTestId("row-sub-co_later");
    expect((screen.getByTestId("cell-period-end-co_later")).textContent).not.toContain("2030");
    expect((screen.getByTestId("label-ending-within")).textContent).toContain("Ending within (days)");
    fireEvent.change(screen.getByTestId("input-ending-within"), { target: { value: "30" } });
    await waitFor(() => expect(screen.queryByTestId("row-sub-co_later")).toBeNull());
    expect(screen.getByTestId("row-sub-co_soon")).toBeTruthy();
  });
});

describe("W1-20 pricing feature flag switch", () => {
  it("toggles requiresMembership and saves it in the PATCH body", async () => {
    const model = {
      id: "pm_1", productLine: "founder", slug: "founder-annual", name: "Founder", description: "", status: "live", currency: "USD",
      basePriceMinor: 100000, cadence: "annual", cadenceOptions: [], currencyOverrides: [], regionalMultipliers: [],
      features: [{ key: "reports", label: "Investor reports", included: true, quota: null }],
      metering: [], volumeBrackets: [], discountCodes: [], trial: null, effectiveFrom: null, effectiveTo: null,
      grandfatherOnChange: false, taxInclusive: false, version: 1, revisionHash: "h1", createdAt: "2026-01-01", updatedAt: "2026-01-01", updatedBy: "x",
    };
    let patched: any = null;
    mount(<PricingModelDetail />, {
      "/api/admin/pricing-models/pm_1$": (method, body) => { if (method === "PATCH") patched = body; return { ok: true, model }; },
    }, "/admin/pricing-models/pm_1");
    fireEvent.mouseDown(await screen.findByTestId("tab-features"));
    fireEvent.click(screen.getByTestId("tab-features"));
    const sw = await screen.findByTestId("switch-featureRequiresMembership-0");
    expect((await screen.findByTestId("label-featureRequiresMembership-0")).textContent).toContain("Needs membership");
    fireEvent.click(sw);
    const save = await screen.findByRole("button", { name: /save/i });
    fireEvent.click(save);
    await waitFor(() => expect(patched).not.toBeNull());
    expect(patched.features[0]).toMatchObject({ key: "reports", requiresMembership: true });
  });
});
