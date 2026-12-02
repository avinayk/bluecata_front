/**
 * Wave 6 — investor Dashboard (group GB).
 *
 * CAP-06 (LD-W6-06): a vehicle position fires no company M&A request. The
 * M&A table row and its Discuss action stay mounted; the action is disabled
 * and carries the plain explanation. A direct company position behaves as
 * before (its intelligence request is made, its Discuss action is enabled).
 *
 * The page is rendered for real. Panels that are not under test are replaced
 * with empty stand-ins so the network log below contains only the requests the
 * page itself (and the real MaIntelligenceCard) make.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const requested: string[] = [];
let fixtures: Record<string, unknown> = {};

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (_m: string, url: string) => {
      requested.push(url);
      return { ok: true, status: 200, json: async () => ({}), text: async () => "{}" } as unknown as Response;
    },
  };
});

vi.mock("wouter", () => ({
  Link: ({ children, href, ...rest }: { children?: ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
  useLocation: () => ["/investor/dashboard", vi.fn()],
}));
vi.mock("@/lib/entitlement", () => ({ useEntitlement: () => ({ data: undefined }), hasCapTable: () => true }));
vi.mock("@/lib/realtimeSync", () => ({ useRealtimeSync: () => undefined }));
vi.mock("@/lib/investor/investorSpine", async () => {
  const actual = await vi.importActual<typeof import("@/lib/investor/investorSpine")>("@/lib/investor/investorSpine");
  return { ...actual, useInvestorSpine: () => ({ pendingInvitations: [], holdings: [], recentActivity: [], maCompanyIds: [] }) };
});
const { Empty } = vi.hoisted(() => ({ Empty: () => null }));
vi.mock("@/components/investor/DashboardSpinePanels", () => ({ DashboardSpinePanels: Empty }));
vi.mock("@/components/investor/ConversionElectionsCard", () => ({ ConversionElectionsCard: Empty }));
vi.mock("@/components/investor/TimezonePromptCard", () => ({ TimezonePromptCard: Empty }));
vi.mock("@/components/investor/InvestorState1Nudge", () => ({ InvestorState1Nudge: Empty }));
vi.mock("@/components/comms/MessagesWidget", () => ({ MessagesWidget: Empty }));
vi.mock("@/components/comms/PostsFeed", () => ({ PostsFeed: Empty }));
vi.mock("@/components/CapavateGuidanceBox", () => ({ CapavateGuidanceBox: Empty }));
vi.mock("@/components/investor/MemberValueIntelligenceInvestor", () => ({ MemberValueIntelligenceInvestor: Empty }));
vi.mock("@/components/pulse/LiveCapitalPulse", () => ({ LiveCapitalPulse: Empty }));
vi.mock("@/components/investor/InvestorSiloPanel", () => ({ InvestorSiloPanel: Empty }));
vi.mock("@/components/investor/DiscussWithCapTableDialog", () => ({ DiscussWithCapTableDialog: Empty }));
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  PageBody: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}));

import InvestorDashboard from "../Dashboard";

function position(over: Record<string, unknown>) {
  return {
    id: `pos_${over.companyId}`,
    companyId: "co_x",
    company: "Company",
    sector: null,
    stage: null,
    instrument: null,
    lastRoundLabel: null,
    lastRoundDate: null,
    investedMinor: "100000",
    vehicleKind: "company",
    currency: "USD",
    investedExceedsSafeRange: false,
    currentValueMinor: null,
    shares: null,
    ownershipPct: null,
    vintageYear: null,
    unknown: [],
    matchedVia: "canonical",
    ...over,
  };
}

function mount() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: async ({ queryKey }) => {
          const url = (queryKey as unknown[]).join("/");
          requested.push(url);
          return url in fixtures ? fixtures[url] : null;
        },
      },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <InvestorDashboard />
    </QueryClientProvider>,
  );
}

const VEHICLE_NOTE = "Mergers and acquisitions information is shown for direct company holdings only.";

beforeEach(() => {
  requested.length = 0;
  fixtures = {};
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("CAP-06 — vehicle positions are not company M&A targets", () => {
  it("a vehicle position fires no profile or intelligence request; its row and disabled action remain", async () => {
    fixtures["/api/investor/portfolio2"] = [
      position({ companyId: "co_direct", company: "Harbour Robotics", vehicleKind: "company" }),
      position({ companyId: "spv_lp1", company: "Northshore Growth Vehicle I", vehicleKind: "spv" }),
    ];
    mount();
    await waitFor(() => screen.getByTestId("row-ma-spv_lp1"));
    await waitFor(() => expect(requested).toContain("/api/investor/ma/intelligence/co_direct"));
    await waitFor(() => expect(requested).toContain("/api/companies/co_direct/profile"));

    expect(requested.filter((u) => u.includes("spv_lp1"))).toEqual([]);

    const vehicleDiscuss = screen.getByTestId("button-discuss-spv_lp1") as HTMLButtonElement;
    expect(vehicleDiscuss.disabled).toBe(true);
    expect(screen.getByTestId("text-ma-vehicle-note-spv_lp1").textContent).toBe(VEHICLE_NOTE);
    expect(screen.getByTestId("row-ma-spv_lp1").textContent).toContain("Northshore Growth Vehicle I");
    expect(screen.getByTestId("ma-card-vehicle-note-spv_lp1").textContent).toBe(VEHICLE_NOTE);

    const directDiscuss = screen.getByTestId("button-discuss-co_direct") as HTMLButtonElement;
    expect(directDiscuss.disabled).toBe(false);
    expect(screen.queryByTestId("text-ma-vehicle-note-co_direct")).toBeNull();
    expect(screen.queryByTestId("ma-card-vehicle-note-co_direct")).toBeNull();
  });

  it("a vehicle with no recorded name shows the plain fallback and the id in a separate muted element", async () => {
    fixtures["/api/investor/portfolio2"] = [position({ companyId: "spv_blank", company: "", vehicleKind: "spv" })];
    mount();
    const missing = await waitFor(() => screen.getByTestId("text-ma-vehicle-name-missing-spv_blank"));
    expect(missing.textContent).toBe("Vehicle name not recorded");
    const ref = screen.getByTestId("text-ma-vehicle-ref-spv_blank");
    expect(ref.textContent).toBe("Reference: spv_blank");
    expect(ref.className).toContain("text-muted-foreground");
    expect(screen.getByTestId("ma-card-vehicle-name-missing-spv_blank").textContent).toBe("Vehicle name not recorded");
    expect(requested.filter((u) => u.includes("spv_blank"))).toEqual([]);
  });

  it("a position whose kind is unreadable is treated as before (requests made)", async () => {
    fixtures["/api/investor/portfolio2"] = [position({ companyId: "co_unknown", company: "Unclassified Co", vehicleKind: null })];
    mount();
    await waitFor(() => expect(requested).toContain("/api/investor/ma/intelligence/co_unknown"));
    expect((screen.getByTestId("button-discuss-co_unknown") as HTMLButtonElement).disabled).toBe(false);
  });
});

/* ── analytics fixture in the producer's own shape ─────────────────────────── */
function analytics(over: Record<string, unknown> = {}) {
  const computed = (value: number) => ({ value, status: "COMPUTED" });
  const s = { points: [], renderable: false, minPoints: 3, reason: "No snapshot history yet." };
  return {
    currency: "USD", currencies: ["USD"], moneyAvailable: true, moneyUnavailable: null,
    byCurrency: [], totalInvested: 25000, totalCurrentValue: null, totalRealized: 0,
    moic: computed(1), tvpi: computed(1.5), dpi: computed(0), rvpi: computed(1), irr: computed(0.1),
    irrBasis: "annualised", paperGain: null,
    valuation: { totalPositions: 1, markedPositions: 0, unmarkedPositions: 1, staleMarks: 0, expiredMarks: 0, worstBadge: "unmarked", asOf: "2026-11-10" },
    yoyDelta: { moic: null, irr: null, paperValue: null },
    series: { moic: s, irr: s, tvpi: s, dpi: s, paperValue: s, realized: s },
    byStage: {}, byRegion: {}, byVintage: {},
    cohortBenchmark: null, cohortStatus: "NO_DATA", cohortReason: "No cohort.",
    ...over,
  };
}

const fundedSubtitle = () => screen.getByTestId("text-kpi-tvpi").nextElementSibling?.textContent;

describe("CAP-21 — the Funded tile shows the recorded funded investment", () => {
  it("single currency, direct and vehicle positions: the sum in its currency, not a TVPI multiple", async () => {
    fixtures["/api/investor/portfolio2"] = [
      position({ companyId: "co_direct", investedMinor: "2500000", vehicleKind: "company" }),
      position({ companyId: "spv_lp1", investedMinor: "1000000", vehicleKind: "spv" }),
    ];
    fixtures["/api/investor/portfolio/analytics"] = analytics();
    mount();
    await waitFor(() => expect(screen.getByTestId("text-kpi-tvpi").textContent).toContain("35,000"));
    expect(screen.getByTestId("text-kpi-tvpi").textContent).not.toContain("1.50x");
    expect(screen.getByTestId("text-kpi-tvpi").getAttribute("title")).toBe("Recorded funded investment: " + screen.getByTestId("text-kpi-tvpi").textContent);
    expect(fundedSubtitle()).toBe("Recorded funded investment");
    /* the TVPI chart tile is still there with its own multiple */
    expect(screen.getByTestId("kpi-tvpi-value").textContent).toBe("1.50x");
  });

  it("mixed currency: the dash, with the helper's reason as the subtitle", async () => {
    fixtures["/api/investor/portfolio2"] = [
      position({ companyId: "co_a", currency: "USD" }),
      position({ companyId: "co_b", currency: "CAD" }),
    ];
    mount();
    await waitFor(() => screen.getByTestId("row-ma-co_b"));
    await waitFor(() => expect(fundedSubtitle()).not.toBe("Recorded funded investment"));
    expect(screen.getByTestId("text-kpi-tvpi").textContent).toBe("—");
    expect((fundedSubtitle() ?? "").length).toBeGreaterThan(0);
  });
});

describe("CAP-22 — DPI with nothing distributed yet", () => {
  it("paid-in known positive and realised known zero: dash and Nothing distributed yet", async () => {
    fixtures["/api/investor/portfolio2"] = [];
    fixtures["/api/investor/portfolio/analytics"] = analytics({ totalInvested: 25000, totalRealized: 0 });
    mount();
    await waitFor(() => expect(screen.getByTestId("kpi-dpi").textContent).toContain("Nothing distributed yet"));
    expect(screen.getByTestId("kpi-dpi-value").textContent).toBe("—");
    expect(screen.getByTestId("kpi-dpi").textContent).not.toContain("Distributed to paid-in");
  });

  it("a positive distribution keeps the multiple and the old subtitle", async () => {
    fixtures["/api/investor/portfolio2"] = [];
    fixtures["/api/investor/portfolio/analytics"] = analytics({ totalRealized: 5000, dpi: { value: 0.2, status: "COMPUTED" } });
    mount();
    await waitFor(() => expect(screen.getByTestId("kpi-dpi-value").textContent).toBe("0.20x"));
    expect(screen.getByTestId("kpi-dpi").textContent).toContain("Distributed to paid-in");
  });

  it("unknown (mixed-currency) analytics keep today's display", async () => {
    fixtures["/api/investor/portfolio2"] = [];
    fixtures["/api/investor/portfolio/analytics"] = analytics({
      totalInvested: null, totalRealized: null, moneyAvailable: false, currencies: ["USD", "CAD"],
      dpi: { value: null, status: "NOT_APPLICABLE" },
    });
    mount();
    await waitFor(() => expect(screen.getByTestId("kpi-dpi").textContent).toContain("Distributed to paid-in"));
    expect(screen.getByTestId("kpi-dpi").textContent).not.toContain("Nothing distributed yet");
  });

  it("zero paid-in keeps today's display", async () => {
    fixtures["/api/investor/portfolio2"] = [];
    fixtures["/api/investor/portfolio/analytics"] = analytics({ totalInvested: 0, totalRealized: 0 });
    mount();
    await waitFor(() => expect(screen.getByTestId("kpi-dpi").textContent).toContain("Distributed to paid-in"));
  });
});
