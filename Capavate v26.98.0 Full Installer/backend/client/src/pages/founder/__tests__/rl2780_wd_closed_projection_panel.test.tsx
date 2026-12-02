/**
 * RL2780 · W-D — the Round Detail projection tab for a CLOSED round, mounted.
 * A closed round reads GET /api/founder/rounds/:id/round-math and renders the
 * saved record (or the disclosed §7.7 reconstruction); it never calls the live
 * projection, including when that read fails. An open round keeps the live path.
 * Payloads are the server's shapes (closedRoundMath.ts), asserted server-side by
 * rl2780_e2e_plan_live and rl2780_wd_frozen_rights_http.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});
vi.mock("@/lib/engineDemo", async () => {
  const actual = await vi.importActual<typeof import("@/lib/engineDemo")>("@/lib/engineDemo");
  return { ...actual, projectPostClose: vi.fn(actual.projectPostClose) };
});
import { ProjectionPanel } from "@/pages/founder/RoundDetail";
import { projectPostClose } from "@/lib/engineDemo";

const RID = "rnd_closed_panel";
const CO = "co_closed_panel";
const MANIFEST = {
  ok: true, source: "conversion_manifest", frozen: true, roundId: RID, closeInstant: "2027-07-31T00:00:00.000Z",
  currency: "USD", pricePerShare: "2.000000000000000000", pricePerShareDisplay: "2.000000",
  pre: { fullyDilutedShares: "1000000" },
  post: {
    totals: { conversionShares: "147500", newMoneyShares: "50000", fdPost: "1197500", fullyDilutedShares: "1197500" },
    ownership: [
      { holderId: "u_founder", kind: "existing", shares: "1000000", percent: "83.507307" },
      { holderId: "u_safe", kind: "conversion", shares: "62500", percent: "5.219207" },
    ],
  },
  subSeries: [{ label: "Preferred-1", conversionPrice: "1.600000000000000000", shares: "62500" }],
  message: "This round is closed. These are the figures it closed on, from its saved conversion record; they no longer change when other records change.",
};
const RECON = {
  ok: true, source: "reconstruction", reconstruction: true, frozen: false, roundId: RID, closeDate: "2027-09-30",
  terms: { pricePerShare: "2" },
  positions: { totalShares: "1100000", rows: [
    { holderId: "u_founder", holderName: "Ada Founder", shares: "1000000", ownershipPercent: 90.909091 },
    { holderId: "u_cash", holderName: "Cash Investor", shares: "100000", ownershipPercent: 9.090909 },
  ] },
  disclosure: { title: "Reconstructed figures", body: "This round closed without a saved conversion record, so these figures are a reconstruction, not the exact figures it closed on: terms as currently stored; positions as of the recorded close date." },
};
/* The /securities wire shape: ledger rows name the holder's id `investorId`. */
const SECURITIES = [
  { id: "s1", companyId: CO, investorId: "u_founder", holderName: "Ada Founder", holderType: "founder", instrument: "common", shares: 8000000, pricePerShare: null, investmentAmount: null, issuedAt: "2024-01-01" },
  { id: "s2", companyId: CO, investorId: "u_safe", holderName: "Sam Safe", holderType: "investor", instrument: "preferred", shares: 62500, pricePerShare: 1.6, investmentAmount: 100000, issuedAt: "2027-07-31" },
];
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }) as Response;
const PRICING = { ok: true, pricingOrder: { mode: "w52_post_pool_post_conversion", enabled: true, source: "default", version: null }, disclosure: { headline: "Pricing order", body: "Recorded mode" } };

function mount(state: string, payload: unknown, fail = false) {
  apiRequestMock.mockImplementation(async (_m: string, path: string) => {
    if (path === `/api/founder/rounds/${RID}/round-math`) {
      if (fail) throw new Error("500: unavailable");
      return ok(payload);
    }
    if (path.endsWith("/securities")) return ok(SECURITIES);
    if (path.endsWith("/pricing-order")) return ok(PRICING);
    return ok([]);
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const round = { id: RID, companyId: CO, name: "Panel round", type: "priced_equity", state, preMoney: 30000000, targetAmount: 10000000, pricePerShare: 2, currency: "USD" } as never;
  return render(<QueryClientProvider client={qc}><TooltipProvider><ProjectionPanel round={round} /></TooltipProvider></QueryClientProvider>);
}
const askedRoundMath = () => apiRequestMock.mock.calls.some(([m, p]) => m === "GET" && p === `/api/founder/rounds/${RID}/round-math`);

afterEach(() => { cleanup(); apiRequestMock.mockReset(); vi.mocked(projectPostClose).mockClear(); });

describe("RL2780 W-D — closed-round projection tab", () => {
  it("a closed round with a saved record renders the recorded figures and holder names, not a live projection", async () => {
    mount("closed", MANIFEST);
    await waitFor(() => expect(screen.getByTestId("closed-round-math").getAttribute("data-source")).toBe("conversion_manifest"));
    expect(askedRoundMath()).toBe(true);
    expect(screen.getByTestId("closed-round-math-total").textContent).toBe("1,197,500");
    await waitFor(() => expect(screen.getByTestId("closed-round-math-ownership").textContent).toContain("Sam Safe"));
    expect(screen.getByTestId("closed-round-math-ownership").textContent).toContain("Ada Founder");
    const nameCells = Array.from(screen.getByTestId("closed-round-math-ownership").querySelectorAll("tbody tr td:first-child")).map((td) => td.textContent);
    expect(nameCells).toEqual(["Ada Founder", "Sam Safe"]);
    expect(screen.getByTestId("closed-round-math-ownership").textContent).toContain("Converted at close");
    expect(screen.getByTestId("closed-round-math-subseries").textContent).toContain("Preferred-1");
    expect(projectPostClose).not.toHaveBeenCalled();
    expect(screen.queryByTestId("table-post")).toBeNull();
  });

  it("a closed round without a record renders the reconstruction with its disclosure line", async () => {
    mount("closed_funded", RECON);
    await waitFor(() => expect(screen.getByTestId("closed-round-math").getAttribute("data-source")).toBe("reconstruction"));
    expect(screen.getByTestId("closed-round-math-disclosure").textContent).toContain("terms as currently stored; positions as of the recorded close date");
    expect(screen.getByTestId("closed-round-math-total").textContent).toBe("1,100,000");
    expect(screen.getByTestId("closed-round-math-close-date").textContent).toBe("2027-09-30");
    expect(screen.getByTestId("closed-round-math-positions").textContent).toContain("Cash Investor");
    expect(projectPostClose).not.toHaveBeenCalled();
  });

  it("when the recorded figures cannot be loaded it says so and does not fall back to a live projection", async () => {
    mount("closed", MANIFEST, true);
    await waitFor(() => expect(screen.getByTestId("closed-round-math-error")).toBeTruthy());
    expect(screen.getByTestId("closed-round-math-error").textContent).toContain("Refresh the page to try again");
    expect(projectPostClose).not.toHaveBeenCalled();
    expect(screen.queryByTestId("table-post")).toBeNull();
  });

  it("an open round keeps the live projection and never asks for the closed-round figures", async () => {
    mount("terms_set", MANIFEST);
    await waitFor(() => expect(screen.getByTestId("table-post")).toBeTruthy());
    expect(projectPostClose).toHaveBeenCalled();
    expect(askedRoundMath()).toBe(false);
    expect(screen.queryByTestId("closed-round-math")).toBeNull();
  });
});
