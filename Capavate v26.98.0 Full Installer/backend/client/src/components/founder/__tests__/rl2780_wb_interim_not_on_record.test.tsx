/**
 * RL2780 · W-B (WB-R2, A6) — the interim cap table renders a Formation founder
 * whose amount paid is not known as "Not on record" (never 0.00), keeps the
 * shares, and the money subtotal shows only the known figure with a plain note.
 * The body below has the shape the real interim endpoint returns for such a
 * round (server/__tests__/rl2780_wb_routes.test.ts proves the server side).
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { buildSubtotal, recordedFact, type ExactMoneyFactV1 } from "@shared/capTableInterimSnapshotMoney";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});
import { CapTableInterim } from "../CapTableInterim";

const PROOF: Record<string, string> = { "x-captable-display-truth": "1", "cache-control": "no-store" };
function respond(body: unknown): Response {
  return { ok: true, status: 200, headers: { get: (n: string) => PROOF[n.toLowerCase()] ?? null }, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}
const founderRow = (inv: string, name: string, amount: number | null, shares: number, fact: ExactMoneyFactV1) => ({
  investorId: `u_${inv}`, holderName: name, roundId: "rnd_f", roundName: "Formation", amount, currency: "USD", shares,
  kind: "committed", invitationId: inv, acceptedAfterClose: false, lateAcceptance: null,
  holderType: "founder", provenance: "ledger", amountIsUnknown: amount === null,
  displayMoney: { version: 1, source: { kind: "ledger_committed", rowRef: inv }, amount: fact },
  displayLateMark: { version: 1, state: "none_on_record" },
});
function body(committed: any[]) {
  const companyId = "co_wb_interim";
  return {
    companyId, committed, funded: [], soft_circle: [],
    subtotals: { committed: { count: committed.length, amount: null, shares: 0 }, funded: { count: 0, amount: 0, shares: 0 }, soft_circle: { count: 0, amount: 0, shares: 0 } },
    ownershipBasis: "committed_ledger_shares", ownershipBasisLabel: "committed shares on this company's ledger",
    ownershipBasisSentence: "Percentages are each holder's share of committed shares.",
    displayTruth: { version: 1, companyId, endpoint: "interim", scope: "full", ownership: "legacy_committed_basis_visible" },
    displaySubtotals: {
      committed: buildSubtotal(committed.map((r) => r.displayMoney.amount)),
      funded: buildSubtotal([]), soft_circle: buildSubtotal([]),
    },
  };
}
function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><CapTableInterim companyId="co_wb_interim" readOnly /></QueryClientProvider>);
}
afterEach(() => { cleanup(); apiRequestMock.mockReset(); });

describe("RL2780 W-B — interim founder amount not on record (A6)", () => {
  it("an unknown founder amount reads Not on record; the subtotal is the known figure only", async () => {
    apiRequestMock.mockImplementation(async () => respond(body([
      founderRow("f_known", "Known Founder", 6, 600, recordedFact(600n, "USD", 2, "stored_code")),
      founderRow("f_unknown", "Unknown Cofounder", null, 400, { state: "unrecorded" }),
    ])));
    mount();
    expect((await screen.findByTestId("interim-amount-committed-1")).textContent).toBe("Not on record");
    expect(screen.getByTestId("interim-amount-committed-0").textContent).toBe("6.00 USD");
    const sub = screen.getByTestId("interim-subtotal-amount-committed").textContent ?? "";
    expect(sub).toBe("6.00 USD (amounts not on record are left out)");
    expect(document.body.textContent).not.toContain("0.00 USD");
  });

  it("when every founder amount is unknown the subtotal says Not on record, never 0.00", async () => {
    apiRequestMock.mockImplementation(async () => respond(body([
      founderRow("f_unknown", "Only Founder", null, 1000, { state: "unrecorded" }),
    ])));
    mount();
    expect((await screen.findByTestId("interim-amount-committed-0")).textContent).toBe("Not on record");
    expect(screen.getByTestId("interim-subtotal-amount-committed").textContent).toBe("Not on record");
    expect(document.body.textContent).not.toContain("0.00");
  });
});
