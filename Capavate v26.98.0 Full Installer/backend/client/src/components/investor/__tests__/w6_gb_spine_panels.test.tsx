/**
 * Wave 6 — investor Dashboard spine panels (group GB).
 *
 * CAP-20: the internal codename is gone from the four rendered sentences; the
 *   panel order and test ids are unchanged.
 * CAP-23 (LD-W6-07): every row stays in the list and the "Holdings" stat still
 *   counts every row; an inserted line states the direct / vehicle split, with
 *   an unclassified part only when one exists.
 * CAP-06 (LD-W6-06): the M&A panel makes no intelligence request for a vehicle
 *   id and keeps its block with a plain explanation.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DashboardSpinePanels, PortfolioStandingPanel, MaIntelligencePanel } from "../DashboardSpinePanels";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...a: unknown[]) => apiRequestMock(...a) };
});

let SPINE_FIXTURE: Record<string, unknown> = {};
vi.mock("@/lib/investor/investorSpine", async () => {
  const actual = await vi.importActual<typeof import("@/lib/investor/investorSpine")>("@/lib/investor/investorSpine");
  return { ...actual, useInvestorSpine: () => SPINE_FIXTURE };
});

vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useLocation: () => ["/investor/dashboard", vi.fn()],
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => (
      <a href={href} {...rest}>{children}</a>
    ),
  };
});

function pos(over: Record<string, unknown> = {}) {
  return {
    id: `pos_${over.companyId ?? "co_1"}`, companyId: "co_1", company: "Northwind Robotics",
    sector: null, stage: null, instrument: null, lastRoundLabel: null, lastRoundDate: null,
    investedMinor: "2500000", currency: "USD", investedExceedsSafeRange: false,
    currentValueMinor: null, shares: null, ownershipPct: null, vintageYear: null,
    unknown: [], matchedVia: "canonical", vehicleKind: "company",
    ...over,
  };
}

function setSpine(holdings: Array<Record<string, unknown>>) {
  SPINE_FIXTURE = {
    holdings,
    hasFundedPosition: holdings.length > 0,
    recentActivity: [],
    pendingInvitations: [],
    softCircledInvitations: [],
    maCompanyIds: holdings.map((h) => h.companyId),
    channelUnlockState: { softCircleRoundIds: [], capTableCompanyIds: [], hasSoftCircleChannel: false, hasCapTableChannel: false },
  };
}

const requested: string[] = [];
function mount(node: React.ReactNode) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: async ({ queryKey }) => {
          requested.push((queryKey as unknown[]).join("/"));
          return null;
        },
      },
    },
  });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}

beforeEach(() => {
  requested.length = 0;
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async () => ({ json: async () => ({ positions: [] }) }));
});
afterEach(() => cleanup());

const text = (id: string) => (screen.getByTestId(id).textContent ?? "").trim();
const rowIds = () =>
  Array.from(screen.getByTestId("spine-portfolio-list").querySelectorAll("li")).map((li) => li.getAttribute("data-testid"));

describe("CAP-20 — no codename in rendered copy; panel order unchanged", () => {
  it("the four sentences read plainly and the five panels keep their order", async () => {
    setSpine([pos()]);
    mount(<DashboardSpinePanels />);
    const section = await waitFor(() => screen.getByTestId("spine-panels-section"));
    expect(section.textContent).not.toContain("SPINE-0");
    expect(section.textContent).toContain("Your funded holdings: direct companies and vehicle interests.");
    expect(section.textContent).toContain("Your progress across every invited round.");
    expect(section.textContent).toContain("Counts match the Invitations page.");
    expect(section.textContent).toContain(
      "A soft-circle indication unlocks that discussion channel. A funded holding unlocks the cap-table channel.",
    );
    const order = Array.from(section.children).map((c) => c.getAttribute("data-testid"));
    expect(order).toEqual([
      "spine-panel-portfolio",
      "spine-panel-activity",
      "spine-panel-invitations",
      "spine-panel-channels",
      "spine-panel-ma",
    ]);
  });
});

describe("CAP-23 — Holdings stat unchanged, split line inserted, every row stays", () => {
  it("direct-only", async () => {
    setSpine([pos({ companyId: "co_a" }), pos({ companyId: "co_b", company: "Bayview Labs" })]);
    mount(<PortfolioStandingPanel />);
    await waitFor(() => screen.getByTestId("spine-portfolio-count"));
    expect(text("spine-portfolio-count")).toBe("2");
    expect(text("spine-portfolio-kind-split")).toBe("Direct companies: 2 · Vehicle interests: 0");
    expect(rowIds()).toEqual(["spine-holding-co_a", "spine-holding-co_b"]);
  });

  it("LP-only: Holdings reads 1 and the line reads Direct companies: 0 · Vehicle interests: 1", async () => {
    setSpine([pos({ companyId: "spv_1", company: "Northshore Growth Vehicle I", vehicleKind: "spv" })]);
    mount(<PortfolioStandingPanel />);
    await waitFor(() => screen.getByTestId("spine-portfolio-count"));
    const stat = screen.getByTestId("spine-portfolio-count").parentElement!;
    expect(stat.textContent).toContain("Holdings");
    expect(text("spine-portfolio-count")).toBe("1");
    expect(text("spine-portfolio-kind-split")).toBe("Direct companies: 0 · Vehicle interests: 1");
    expect(rowIds()).toEqual(["spine-holding-spv_1"]);
  });

  it("mixed", async () => {
    setSpine([pos({ companyId: "co_a" }), pos({ companyId: "spv_1", vehicleKind: "spv" })]);
    mount(<PortfolioStandingPanel />);
    await waitFor(() => screen.getByTestId("spine-portfolio-count"));
    expect(text("spine-portfolio-count")).toBe("2");
    expect(text("spine-portfolio-kind-split")).toBe("Direct companies: 1 · Vehicle interests: 1");
    expect(rowIds()).toEqual(["spine-holding-co_a", "spine-holding-spv_1"]);
  });

  it("unknown kind is counted as unclassified, never as direct", async () => {
    setSpine([
      pos({ companyId: "co_a" }),
      pos({ companyId: "co_q", vehicleKind: null }),
      pos({ companyId: "co_r", vehicleKind: undefined }),
    ]);
    mount(<PortfolioStandingPanel />);
    await waitFor(() => screen.getByTestId("spine-portfolio-count"));
    expect(text("spine-portfolio-count")).toBe("3");
    expect(text("spine-portfolio-kind-split")).toBe("Direct companies: 1 · Vehicle interests: 0 · Kind not recorded: 2");
    expect(rowIds()).toEqual(["spine-holding-co_a", "spine-holding-co_q", "spine-holding-co_r"]);
  });

  it("mixed currency keeps every row and the split line", async () => {
    setSpine([pos({ companyId: "co_a" }), pos({ companyId: "spv_1", vehicleKind: "spv", currency: "CAD" })]);
    mount(<PortfolioStandingPanel />);
    await waitFor(() => screen.getByTestId("spine-portfolio-count"));
    expect(text("spine-portfolio-kind-split")).toBe("Direct companies: 1 · Vehicle interests: 1");
    expect(rowIds()).toEqual(["spine-holding-co_a", "spine-holding-spv_1"]);
  });
});

describe("CAP-06 — M&A panel makes no request for a vehicle id", () => {
  it("vehicle block stays with the explanation; the direct company is requested", async () => {
    setSpine([pos({ companyId: "co_a" }), pos({ companyId: "spv_1", company: "Northshore Growth Vehicle I", vehicleKind: "spv" })]);
    mount(<MaIntelligencePanel />);
    await waitFor(() => expect(requested).toContain("/api/investor/ma/intelligence/co_a"));
    expect(requested.filter((u) => u.includes("spv_1"))).toEqual([]);
    expect(screen.getByTestId("spine-ma-company-spv_1")).toBeTruthy();
    expect(text("spine-ma-vehicle-note-spv_1")).toBe(
      "Mergers and acquisitions information is shown for direct company holdings only.",
    );
    expect(screen.queryByTestId("spine-ma-vehicle-note-co_a")).toBeNull();
  });

  it("AM-W6-18: a vehicle with no recorded name says so and keeps its id in a separate muted element", async () => {
    setSpine([pos({ companyId: "co_a" }), pos({ companyId: "spv_blank", company: "", vehicleKind: "spv" })]);
    mount(<MaIntelligencePanel />);
    await waitFor(() => expect(requested).toContain("/api/investor/ma/intelligence/co_a"));
    expect(requested.filter((u) => u.includes("spv_blank"))).toEqual([]);
    expect(text("spine-ma-vehicle-name-missing-spv_blank")).toBe("Vehicle name not recorded");
    expect(text("spine-ma-vehicle-ref-spv_blank")).toBe("Reference: spv_blank");
    /* the raw id is not shown as the name */
    const block = screen.getByTestId("spine-ma-company-spv_blank");
    const nameSpans = Array.from(block.querySelectorAll("span.font-medium")).map((n) => n.textContent);
    expect(nameSpans).toEqual(["", "Vehicle name not recorded"]);
  });
});
