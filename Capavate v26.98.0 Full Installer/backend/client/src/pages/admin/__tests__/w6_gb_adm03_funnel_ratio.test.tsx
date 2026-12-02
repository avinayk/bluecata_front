/**
 * Wave 6 ADM-03 COL — the admin dashboard funnels never show an impossible
 * conversion rate, and the stage codes read as plain names.
 *
 * Production AdminDashboard is mounted; only the HTTP boundary is faked.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

const h = vi.hoisted(() => ({
  funnels: { onboarding: [] as { step: string; count: number }[], investor: [] as { step: string; count: number }[] },
  sc: null as number | null,
  funded: null as number | null,
}));

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  const json = (body: unknown) =>
    ({ ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body }) as unknown as Response;
  return {
    ...actual,
    apiRequest: async (_m: string, url: string) => {
      if (url.includes("/api/admin/dashboard/kpis")) {
        return json({
          summary: {
            totalCompanies: 3, totalInvestors: 4, totalCommittedSoftCircle: h.sc, totalFunded: h.funded,
            momGrowthPct: null, churnPct: null, nrr: null,
            totalSpvCommittedMinor: {}, totalSpvSubscribedAllStagesMinor: {}, totalSpvWiredMinor: {}, totalActiveSpvs: 0,
          },
          queues: {},
          health: {
            capTableReconcile: { runs: 0, success: 0, successRatePct: null },
            closeGateFailures: null, dataroomUploadErrors: null,
            messageDelivery: { sent: null, delivered: null, deliveryRatePct: null }, emailSlaSec: null,
          },
          funnels: h.funnels,
          topCompanies: [], topInvestors: [], regions: [],
        });
      }
      return json({ items: [] });
    },
  };
});
vi.mock("wouter", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, useLocation: () => ["/admin", vi.fn()] };
});

import AdminDashboard from "../Dashboard";

function mount(): void {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchInterval: false } } });
  render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider delayDuration={0}>
          <AdminDashboard />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

async function ready(): Promise<void> {
  await waitFor(() => expect(screen.getByTestId("funnel-onboarding-company_created")).toBeTruthy());
}

beforeEach(() => {
  h.sc = null;
  h.funded = null;
});
afterEach(() => cleanup());

describe("Wave 6 ADM-03 — funnel ratio guard", () => {
  it("normal descending counts: real percentages, plain stage names, no not-a-rate note", async () => {
    h.funnels = {
      onboarding: [
        { step: "company_created", count: 10 },
        { step: "first_round_opened", count: 5 },
        { step: "first_close", count: 2 },
      ],
      investor: [
        { step: "invited", count: 20 },
        { step: "soft_circled", count: 10 },
        { step: "funded", count: 5 },
      ],
    };
    h.sc = 1000;
    h.funded = 250;
    mount();
    await ready();
    const row = screen.getByTestId("funnel-onboarding-first_round_opened");
    expect(row.textContent).toContain("First round opened");
    expect(row.textContent).toContain("50%");
    expect(screen.getByTestId("funnel-investor-soft_circled").textContent).toContain("Soft-circle indicated");
    expect(screen.getByTestId("funnel-onboarding-company_created").textContent).toContain("Company created");
    expect(screen.getByTestId("funnel-onboarding-first_close").textContent).toContain("First close");
    expect(screen.getByTestId("funnel-investor-invited").textContent).toContain("Invited");
    expect(screen.getByTestId("funnel-investor-funded").textContent).toContain("Funded");
    expect(within(screen.getByTestId("card-conv-onboarding")).getByText("20.0%")).toBeTruthy();
    expect(within(screen.getByTestId("card-conv-investor")).getByText("25.0%")).toBeTruthy();
    expect(within(screen.getByTestId("card-conv-softcircle")).getByText("25.0%")).toBeTruthy();
    expect(screen.queryByTestId("card-conv-onboarding-not-rate")).toBeNull();
    expect(screen.queryByText("No rate to show: these two counts are not a share of each other.")).toBeNull();
    /* No raw stage code is rendered as a label. */
    for (const code of ["company_created", "first_round_opened", "first_close", "soft_circled"]) {
      expect(`${screen.getByTestId("card-funnel-onboarding").textContent ?? ""}${screen.getByTestId("card-funnel-investor").textContent ?? ""}`).not.toContain(code);
    }
  });

  it("later stage greater than earlier: count kept, no percentage above 100, the not-a-rate note shown", async () => {
    h.funnels = {
      onboarding: [
        { step: "company_created", count: 2 },
        { step: "first_round_opened", count: 7 },
        { step: "first_close", count: 3 },
      ],
      investor: [
        { step: "invited", count: 4 },
        { step: "soft_circled", count: 4 },
        { step: "funded", count: 9 },
      ],
    };
    h.sc = 100;
    h.funded = 300;
    mount();
    await ready();
    const opened = screen.getByTestId("funnel-onboarding-first_round_opened");
    expect(opened.textContent).toContain("7");
    expect(opened.textContent).not.toContain("350%");
    expect(screen.getByTestId("funnel-onboarding-first_round_opened-not-rate").textContent).toBe("No rate to show: these two counts are not a share of each other.");
    /* Equal counts are a real 100%. */
    expect(screen.getByTestId("funnel-investor-soft_circled").textContent).toContain("100%");
    expect(screen.queryByTestId("funnel-investor-soft_circled-not-rate")).toBeNull();
    expect(screen.getByTestId("funnel-investor-funded-not-rate")).toBeTruthy();
    /* End-to-end: 9 of 4 and 300 of 100 are not rates. */
    expect(screen.getByTestId("card-conv-investor-not-rate").textContent).toBe("No rate to show: these two counts are not a share of each other.");
    expect(screen.getByTestId("card-conv-softcircle-not-rate")).toBeTruthy();
    expect(screen.queryByTestId("card-conv-onboarding-not-rate")).toBeTruthy();
    const page = document.body.textContent ?? "";
    expect(page).not.toMatch(/—%/);
    expect(page).not.toMatch(/\b(2\d\d|3\d\d|[1-9]\d{3,})(\.\d)?%/);
  });

  it("zero denominator and unknown money: unavailable, never —% and never a made-up rate", async () => {
    h.funnels = {
      onboarding: [
        { step: "company_created", count: 0 },
        { step: "first_round_opened", count: 0 },
        { step: "first_close", count: 0 },
      ],
      investor: [
        { step: "invited", count: 0 },
        { step: "soft_circled", count: 3 },
        { step: "funded", count: 0 },
      ],
    };
    h.sc = null;
    h.funded = 500;
    mount();
    await ready();
    expect(screen.getByTestId("funnel-onboarding-first_round_opened-not-rate")).toBeTruthy();
    expect(screen.getByTestId("funnel-investor-soft_circled-not-rate")).toBeTruthy();
    expect(screen.getByTestId("card-conv-onboarding-not-rate")).toBeTruthy();
    expect(screen.getByTestId("card-conv-softcircle-not-rate")).toBeTruthy();
    expect(screen.getByTestId("funnel-investor-soft_circled").textContent).toContain("3");
    expect(document.body.textContent ?? "").not.toMatch(/—%/);
  });
});
