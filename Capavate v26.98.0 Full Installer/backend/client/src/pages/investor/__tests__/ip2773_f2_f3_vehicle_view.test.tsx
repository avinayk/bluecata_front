/**
 * IP2773 · F2 / F3 — a vehicle (SPV) id on the company route renders the VEHICLE view;
 * the Portfolio overview for an spv row shows the badge and no Promote button.
 *
 * Live finding (26 Oct 2026): `/investor/companies/spv_…` sat on "Loading…" with a
 * Questions tab whose box could never work (`/api/companies/<spv>` → 404).
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError } from "@/lib/queryClient";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/entitlement", async () => {
  const actual = await vi.importActual<typeof import("@/lib/entitlement")>("@/lib/entitlement");
  return {
    ...actual,
    RequireEntitlement: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useEntitlement: () => ({ data: undefined, isLoading: false, isError: false }),
  };
});
vi.mock("@/components/AppShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/AppShell")>("@/components/AppShell");
  return {
    ...actual,
    PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    PageHeader: ({ title, description, actions, children }: { title?: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }) => (
      <div><h1 data-testid="page-title">{title}</h1><div data-testid="page-description">{description}</div>{actions}{children}</div>
    ),
  };
});
// apiRequest is used by the vehicle view's lookup; the status is the whole message
const lpLookup = vi.fn<() => Promise<unknown>>();
let qaStatus = 200; // the company Q&A probe: 200 → Questions tab offered; 404 → hidden
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string) => {
      if (url.startsWith("/api/investor/me/lp-positions/")) {
        const body: unknown = await lpLookup();
        return { ok: true, status: 200, json: async () => body } as unknown as Response;
      }
      if (url.endsWith("/founder-qa")) {
        if (qaStatus === 200) return { ok: true, status: 200, json: async () => ({ companyId: CO, channelId: "qa_co_x", messages: [] }) } as unknown as Response;
        throw new actual.ApiError(qaStatus, "company_not_found", "company_not_found", null);
      }
      // every other direct call (M&A intelligence etc.) answers 404 like a register with no data
      throw new actual.ApiError(404, "not_found", "not_found", { error: "not_found" });
    },
  };
});

import InvestorCompanyDetail from "../CompanyDetail";
import { PortfolioCompanyOverview } from "@/components/investor/PortfolioCompanyOverview";
import { totalInvested, type DerivedPosition } from "@/lib/investor/portfolioPositions";

const SPV = "spv_e08dcbdd2921a89c";
const CO = "co_ip2773";
const rows = [
  { id: "p1", companyId: SPV, company: "QA Verify SPV 22 Aug", sector: null, stage: null, instrument: null, lastRoundLabel: null, lastRoundDate: "2026-08-22T00:00:00.000Z", investedMinor: "1000000", vehicleKind: "spv", currency: "USD", investedExceedsSafeRange: false, currentValueMinor: null, shares: "10000", ownershipPct: null, vintageYear: 2026, unknown: [], matchedVia: "canonical" },
  { id: "p2", companyId: CO, company: "BluePrint Catalyst Limited", sector: "fintech", stage: "seed", instrument: null, lastRoundLabel: null, lastRoundDate: null, investedMinor: "250000", vehicleKind: "company", currency: "USD", investedExceedsSafeRange: false, currentValueMinor: null, shares: null, ownershipPct: null, vintageYear: 2026, unknown: [], matchedVia: "canonical" },
];
const COMPANY = { id: CO, name: "BluePrint Catalyst Limited", sector: "fintech", stage: "seed" };
const LP_POSITION = { spvId: SPV, spvName: "QA Verify SPV 22 Aug", jurisdiction: "delaware", legalForm: null, currency: "USD", commitmentMinor: 2500000, ownershipFraction: 0.25, navMinor: null, navAsOf: null, refusalCopy: null, unknown: [] };

type Wiring = { portfolio?: () => Promise<unknown>; company?: () => Promise<unknown> };
function mountDetail(id: string, w: Wiring = {}) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: (async ({ queryKey }: { queryKey: readonly unknown[] }) => {
          const key = queryKey.map(String).join("/");
          if (key.includes("/api/investor/portfolio2")) return w.portfolio ? await w.portfolio() : rows;
          if (key === `/api/companies/${CO}`) return w.company ? await w.company() : COMPANY;
          if (key.startsWith(`/api/companies/${SPV}`)) throw new ApiError(404, "company_not_found", "company_not_found", null);
          if (key.includes("/api/comms/cap-table")) return { exists: false };
          if (key.includes("/ma/intelligence")) return null;
          return [];
        }) as never,
      },
      mutations: { retry: false },
    },
  });
  window.history.pushState({}, "", `/investor/companies/${id}?tab=overview`);
  return render(
    <QueryClientProvider client={qc}><RoleProvider><TooltipProvider>
      <InvestorCompanyDetail companyIdOverride={id} />
    </TooltipProvider></RoleProvider></QueryClientProvider>,
  );
}
function mountOverview(companyId: string) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: (async ({ queryKey }: { queryKey: readonly unknown[] }) => {
          const key = queryKey.map(String).join("/");
          if (key.includes("/api/investor/portfolio2")) return rows;
          if (key.includes("promotion-status")) return null;
          return [];
        }) as never,
      },
    },
  });
  return render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><PortfolioCompanyOverview companyId={companyId} /></TooltipProvider></RoleProvider></QueryClientProvider>);
}

beforeEach(() => { onlineManager.setOnline(true); qaStatus = 200; lpLookup.mockReset(); lpLookup.mockResolvedValue({ position: LP_POSITION }); });
afterEach(() => cleanup());

describe("IP2773 · F2 — vehicle id on the company route", () => {
  it("spv row → vehicle header + badge + the LP card; no company tabs, no Questions/Documents/Messages, no co-investors, no Collective link", async () => {
    mountDetail(SPV);
    expect(await screen.findByTestId("vehicle-view-header")).toBeTruthy();
    expect(screen.getByTestId("vehicle-view-badge").textContent).toBe("Vehicle interest (LP)");
    expect(screen.getByTestId("page-title").textContent).toBe("QA Verify SPV 22 Aug");
    await screen.findByTestId("investor-lp-commitment");
    expect(screen.queryByTestId("tab-qa")).toBeNull();
    expect(screen.queryByTestId("tab-documents")).toBeNull();
    expect(screen.queryByTestId("tab-messages")).toBeNull();
    expect(screen.queryByTestId("tab-overview")).toBeNull();
    expect(document.body.textContent).not.toMatch(/Loading…/);
    expect(document.body.textContent).not.toMatch(/co-investor|Co-investors|Capavate Collective/i);
    expect(screen.getByTestId("button-vehicle-statement").getAttribute("href")).toBe("/api/investor/statement.pdf");
  });
  it("spv row whose roster lookup is 404 → the ledger-only card with the honest sentence; nothing roster-only fabricated", async () => {
    lpLookup.mockRejectedValue(new ApiError(404, "not_found", "not_found", null));
    mountDetail(SPV);
    expect(await screen.findByTestId("vehicle-view-ledger-only")).toBeTruthy();
    expect(screen.getByTestId("vehicle-view-roster-unconfirmed").textContent).toContain("LP subscription not confirmed on the sponsor's roster");
    expect(screen.getByTestId("vehicle-view-ledger-invested").textContent).toBe("$10,000.00");
    expect(screen.queryByTestId("investor-lp-commitment")).toBeNull();
    expect(screen.queryByTestId("tab-qa")).toBeNull();
  });
  it("409 → ambiguous card; 500 → unavailable (a loading failure, not a statement about the holding)", async () => {
    lpLookup.mockRejectedValue(new ApiError(409, "LP_POSITION_AMBIGUOUS", "LP_POSITION_AMBIGUOUS", null));
    mountDetail(SPV);
    expect(await screen.findByTestId("vehicle-view-ambiguous")).toBeTruthy();
    cleanup();
    lpLookup.mockRejectedValue(new ApiError(500, "boom", null, null));
    mountDetail(SPV);
    expect(await screen.findByTestId("vehicle-view-unavailable")).toBeTruthy();
  });
  it("company row → the company page with its tabs; the tab list wraps instead of a fixed 10-column grid", async () => {
    mountDetail(CO);
    const qa = await screen.findByTestId("tab-qa");
    expect(screen.getByTestId("tab-overview")).toBeTruthy();
    expect(screen.queryByTestId("vehicle-view-header")).toBeNull();
    const list = qa.parentElement as HTMLElement;
    expect(list.className).toContain("flex-wrap");
    expect(list.className).not.toContain("grid-cols-10");
    expect(qa.className).toContain("shrink-0");
  });
  it("company row whose Q&A route answers 404 → no Questions tab (SOL-W1-02); 503 keeps the tab (the box shows its own retryable error)", async () => {
    qaStatus = 404;
    mountDetail(CO);
    await screen.findByTestId("tab-overview");
    await waitFor(() => expect(screen.queryByTestId("tab-qa")).toBeNull());
    expect(screen.getByTestId("tab-documents")).toBeTruthy();
    cleanup();
    qaStatus = 503;
    mountDetail(CO);
    expect(await screen.findByTestId("tab-qa")).toBeTruthy();
  });
  it("company read failure → no co-investor card and no Collective deep link either (GROK-W2-1)", async () => {
    mountDetail(CO, { company: async () => { throw new ApiError(404, "company_not_found", "company_not_found", null); } });
    await screen.findByTestId("company-detail-company-unavailable");
    expect(document.body.textContent).not.toMatch(/Co-investors|View Collective Profile/i);
  });
  it("portfolio read fails → an explicit unavailable state, never an eternal Loading…", async () => {
    mountDetail(SPV, { portfolio: async () => { throw new ApiError(500, "boom", null, null); } });
    expect(await screen.findByTestId("company-detail-unavailable")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Loading…/);
  });
  it("company row whose company record cannot be read → 'Company not available' with NO tabs (OPUS-m4), never Loading…", async () => {
    mountDetail(CO, { company: async () => { throw new ApiError(404, "company_not_found", "company_not_found", null); } });
    await waitFor(() => expect(screen.getByTestId("page-title").textContent).toBe("Company not available"));
    expect(screen.getByTestId("company-detail-company-unavailable")).toBeTruthy();
    expect(screen.queryByTestId("tab-qa")).toBeNull();
    expect(screen.queryByTestId("tab-overview")).toBeNull();
    expect(document.body.textContent).not.toMatch(/Loading…/);
  });
  it("while the portfolio classification is in flight nothing company-shaped is mounted (SOL-W1-01 / GROK-W1-3)", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    mountDetail(SPV, { portfolio: async () => { await gate; return rows; } });
    expect(await screen.findByTestId("company-detail-classifying")).toBeTruthy();
    expect(screen.queryByTestId("tab-qa")).toBeNull();
    expect(screen.queryByTestId("tab-overview")).toBeNull();
    expect(document.body.textContent).not.toMatch(/View Collective Profile|Co-investors/i);
    release();
    expect(await screen.findByTestId("vehicle-view-header")).toBeTruthy();
  });
});

describe("IP2773 · F3 — Portfolio overview for a vehicle row", () => {
  it("spv row → 'Vehicle interest (LP)' badge, 'View vehicle' link, LP card; no Promote, no company KPIs/calculators", async () => {
    mountOverview(SPV);
    expect(await screen.findByTestId("portfolio-vehicle-overview")).toBeTruthy();
    expect(screen.getByTestId("portfolio-vehicle-badge").textContent).toBe("Vehicle interest (LP)");
    expect(screen.getByTestId("button-view-vehicle").getAttribute("href")).toBe(`/investor/companies/${SPV}`);
    await screen.findByTestId("investor-lp-commitment");
    expect(screen.queryByTestId("button-promote-open")).toBeNull();
    expect(screen.queryByTestId("button-view-company-detail")).toBeNull();
    expect(document.body.textContent).not.toMatch(/Promote to Capavate Collective|Pro-rata|Anti-dilution/i);
  });
  it("company row → unchanged: Promote button and 'View company detail' present", async () => {
    mountOverview(CO);
    expect(await screen.findByTestId("button-promote-open")).toBeTruthy();
    expect(screen.getByTestId("button-view-company-detail")).toBeTruthy();
    expect(screen.queryByTestId("portfolio-vehicle-badge")).toBeNull();
  });
});

describe("IP2773 · F3 — the Portfolio total counts a vehicle register ONCE (OPUS-m8)", () => {
  it("one ledger row per register is summed; the LP card's roster commitment is not a second addend", () => {
    const t = totalInvested(rows as unknown as DerivedPosition[]);
    expect(t.kind).toBe("amount");
    // $10,000.00 (vehicle ledger line) + $2,500.00 (company) — NOT + $25,000.00 (LP roster commitment)
    expect((t as any).text).toBe("$12,500.00");
  });
});
