/**
 * RL2781 · S4 — the closed-round projection's "Closed" cell is the close
 * instant in the viewer's zone (date, time and zone), never the raw ISO string.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});
import { ClosedRoundMathPanel } from "../ClosedRoundMathPanel";
import { formatInstantInViewerZone } from "@shared/viewerTime";

const respond = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;
/* The <dd> after the "Closed" <dt> — found by its label, so the check runs on the base markup too. */
const closedCell = async () => (await screen.findAllByText("Closed")).find((e) => e.tagName === "DT")!.nextElementSibling!;
const CLOSE = "2026-11-05T15:02:11.384Z";
const frozen = (row: Record<string, unknown>) => ({
  ok: true, source: "conversion_manifest", frozen: true, roundId: "rnd_s5", manifestId: "rcm_s5", closeInstant: CLOSE, ...row, currency: "USD",
  pricePerShare: "1", pricePerShareDisplay: "1.00",
  pre: { fullyDilutedShares: "10000000", capitalization: null, effectivePreMoney: null },
  post: { totals: { conversionShares: "20000", newMoneyShares: "10000", fdPost: "10030000", fullyDilutedShares: "10030000" },
    ownership: [], newMoneyTotal: "10000", postMoneyCapitalization: null },
  subSeries: [], driftClass: null, classSnapshot: null, message: "This round is closed.",
});
function mount(roundMath: unknown, securities: unknown[]) {
  apiRequestMock.mockImplementation(async (_m: string, url: string) => {
    if (url.includes("/round-math")) return respond(roundMath);
    if (url.endsWith("/securities")) return respond(securities);
    throw new Error(`unexpected ${url}`);
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><ClosedRoundMathPanel round={{ id: "rnd_s5", companyId: "co_s5" }} /></QueryClientProvider>);
}
afterEach(() => { cleanup(); apiRequestMock.mockReset(); });

describe("RL2781 S4 — Closed timestamp formatted", () => {
  it("renders the instant with the sanctioned viewer-zone formatter", async () => {
    mount(frozen({}), []);
    const cell = await closedCell();
    expect(cell.textContent).toBe(formatInstantInViewerZone(CLOSE));
    expect(cell.textContent).toMatch(/^Nov 5, 2026, \d{1,2}:02 (AM|PM) \S+$/);
    expect(cell.textContent).not.toContain("T15:02");
  });
  it("in a named zone the same instant reads in that zone", () => {
    expect(formatInstantInViewerZone(CLOSE, { timeZone: "America/Toronto" })).toBe("Nov 5, 2026, 10:02 AM EST");
  });
  it("no close instant renders a dash", async () => {
    mount(frozen({ closeInstant: null }), []);
    expect((await closedCell()).textContent).toBe("—");
  });
});
