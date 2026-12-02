/**
 * MSPV Wave 2 fix round 1, G1, B-1 (W2-01), updated by Wave 3 G3 (W3-06).
 *
 * The LP position card lists the vehicle's holdings with their source. A manual holding carries the manual badge
 * and its cost; an engine holding carries no badge. The badge, the cost sentence, the heading and the read failure
 * are guidance records, answered here from the seed item files.
 *
 * W3 G3: the payload is now the governed look-through (lines by holdingIndex, with a state), so the case this test
 * pins is a SHOWN case: the vehicle shows names and values, one engine line and one manual line are shown, and a third
 * holding is withheld and counted without a name. The earlier case (every company name in the list, keyed by holdingId)
 * no longer exists; the change is recorded in mspv/reports/wave3/g3_report.md.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@shared/guidanceKeys";
import { isGuidanceRead } from "@/lib/__tests__/_guidanceSeedFixture";
import { g3GuidanceRecord as seedGuidanceRecord, g3GuidanceResponse as seedGuidanceResponse } from "@/lib/__tests__/_g3GuidanceFixture";

const api = vi.hoisted(() => ({ guidanceFails: false, positions: [] as unknown[] }));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (_m: string, url: string) => {
      if (isGuidanceRead(url)) {
        if (api.guidanceFails) throw new Error("503: unavailable");
        return seedGuidanceResponse(url);
      }
      if (url === "/api/investor/me/lp-positions") {
        return { ok: true, status: 200, json: async () => ({ positions: api.positions, collectiveScope: "vehicle_only" }) } as unknown as Response;
      }
      throw new Error(`404: ${url}`);
    },
  };
});
import { LpPositions, type LpPosition } from "../LpPositions";
import { formatMinorOrUnavailable } from "@/lib/moneyDisplay";

afterEach(() => { cleanup(); api.guidanceFails = false; api.positions = []; });

const body = (k: string) => {
  const r = seedGuidanceRecord(k);
  if (!r) throw new Error(`no seed record ${k}`);
  return r.body;
};

const position = (over: Partial<LpPosition> = {}): LpPosition => ({
  spvId: "spv_a", spvName: "Harbour Fund I", jurisdiction: "", legalForm: null, currency: "USD", positionType: "spv_lp_interest",
  commitmentMinor: 500000, calledCapitalMinor: 500000, distributionsReceivedMinor: 0, ownershipFraction: 1, capitalAccountMinor: 500000,
  navTotalMinor: null, navShareMinor: null, navAsOfDate: "", navBadge: null, navRefusalCopy: null, hasSideLetter: false, refusalCopy: null,
  holdings: [
    { holdingIndex: 0, state: "shown", companyName: "Acme Ltd", source: "deployment", asOf: "2026-01-31" },
    { holdingIndex: 1, state: "shown", companyName: "Northwind Robotics", source: "manual", asOf: "2026-01-31", costMinor: 50000, currency: "USD", acquiredAt: "2025-03-01" },
    { holdingIndex: 2, state: "withheld" },
  ],
  lookThrough: { policy: "names_only", counts: { shown: 2, withheld: 1, unavailable: 0 }, sourceRefs: ["issuer_disclosure_permission:p1"] },
  ...over,
});

const mount = () =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LpPositions /></QueryClientProvider>);

describe("LP position card, holding source", () => {
  it("a manual holding shows the manual badge and its cost; an engine holding shows no badge", async () => {
    api.positions = [position()];
    mount();
    const manual = await screen.findByTestId("investor-lp-holding-1");
    await waitFor(() => expect(within(manual).getByTestId("investor-lp-holding-manual-badge").textContent).toBe(body("holding.manual.badge")));
    expect(within(manual).getByTestId("investor-lp-holding-manual-cost").textContent).toBe(
      body("holding.manual.lp_cost").replace("{cost}", formatMinorOrUnavailable(50000, "USD")).replace("{date}", "2025-03-01"),
    );
    expect(formatMinorOrUnavailable(50000, "USD")).toMatch(/500\.00/);
    const engine = screen.getByTestId("investor-lp-holding-0");
    expect(within(engine).getByTestId("investor-lp-holding-name").textContent).toBe("Acme Ltd");
    expect(within(engine).queryByTestId("investor-lp-holding-manual-cost")).toBeNull();
    expect(within(engine).queryByTestId("investor-lp-holding-manual-badge")).toBeNull();
    expect(screen.getByTestId("investor-lp-holdings").textContent).toContain(body("holding.lp_list.heading"));
    /* the withheld holding is counted, not named */
    expect(screen.queryByTestId("investor-lp-holding-2")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("investor-lp-holdings-withheld").textContent).toBe(body("holding.look_through.withheld_count").replace("{count}", "1")));
  });

  it("a holdings read failure is stated from its record, not shown as an empty list", async () => {
    api.positions = [position({ holdings: null })];
    mount();
    await waitFor(() => expect(screen.getByTestId("investor-lp-holdings-unavailable").textContent).toBe(body("holding.lp_list.unavailable")));
    expect(screen.queryByTestId("investor-lp-holdings")).toBeNull();
  });

  it("when guidance cannot be read, the badge and the cost show the unavailable sentence", async () => {
    api.guidanceFails = true;
    api.positions = [position()];
    mount();
    const manual = await screen.findByTestId("investor-lp-holding-1");
    await waitFor(() => expect(within(manual).getByTestId("investor-lp-holding-manual-badge").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
    expect(within(manual).getByTestId("investor-lp-holding-manual-cost").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
  });
});
