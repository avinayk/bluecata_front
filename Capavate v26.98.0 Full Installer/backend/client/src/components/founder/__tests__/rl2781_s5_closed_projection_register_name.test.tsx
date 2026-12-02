/**
 * RL2781 · S5 — the closed-round projection names a register holder (a
 * Formation co-founder without an account): the server's holderName is shown;
 * without it the panel also matches the /securities row's
 * shareholderRegisterId before falling back to "Holder".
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

const REG = "founder_seed_co_s5_cofounder";
const respond = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;
const frozen = (row: Record<string, unknown>) => ({
  ok: true, source: "conversion_manifest", frozen: true, roundId: "rnd_s5", manifestId: "rcm_s5", closeInstant: "2026-11-05T11:00:00.000Z", currency: "USD",
  pricePerShare: "1", pricePerShareDisplay: "1.00",
  pre: { fullyDilutedShares: "10000000", capitalization: null, effectivePreMoney: null },
  post: { totals: { conversionShares: "20000", newMoneyShares: "10000", fdPost: "10030000", fullyDilutedShares: "10030000" },
    ownership: [{ holderId: REG, shares: "4000000", ownershipPercent: "39.88", ...row }], newMoneyTotal: "10000", postMoneyCapitalization: null },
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

describe("RL2781 S5 — register holder names on the closed projection", () => {
  it("shows the server's live register name", async () => {
    mount(frozen({ holderName: "Walk Co-Founder" }), []);
    expect(await screen.findByText("Walk Co-Founder")).toBeTruthy();
    expect(screen.queryAllByText("Holder").filter((e) => e.tagName !== "TH")).toHaveLength(0);
  });
  it("without a server name, matches the securities row by shareholderRegisterId", async () => {
    mount(frozen({}), [{ investorId: null, shareholderRegisterId: REG, holderName: "Walk Cofounder" }]);
    expect(await screen.findByText("Walk Cofounder")).toBeTruthy();
  });
});
