/** S4d target wording: independent facts, never a cross-denomination ratio. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import { TooltipProvider } from "@/components/ui/tooltip";
import Dashboard from "../Dashboard";
import RoundDetail from "../RoundDetail";
import { roundMoneyOnRecord } from "../../../../../server/lib/roundRaisedTotals";
import { roundMoneyUnavailable } from "@shared/roundMoneyOnRecordView";

const companyId = "co_s4d_target_wording";
const roundId = "rnd_s4d_target_wording";
let currentRound: Record<string, unknown>;

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => companyId,
  useActiveCompany: () => ({
    isLoading: false,
    data: {
      activeCompanyId: companyId,
      company: { id: companyId, companyName: "Synthetic Target Company", billing: { plan: "founder_pro" } },
    },
  }),
}));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useParams: () => ({ id: roundId }),
    useLocation: () => ["/founder/rounds/" + roundId, vi.fn()],
    Link: ({ children }: { children?: unknown }) => <span>{children as never}</span>,
  };
});

function money(
  status: "intent" | "confirmed" | "wired",
  minor: number,
  bookCurrency: string,
  targetAmount: unknown,
  targetCurrency: unknown,
) {
  return roundMoneyOnRecord({
    roundId,
    rows: [{ id: "sc_target_wording", roundId, status, currency: bookCurrency, amountMinor: minor }],
    roundCurrency: targetCurrency,
    targetAmount,
  });
}

function fixture(
  status: "intent" | "confirmed" | "wired",
  minor: number,
  bookCurrency: string,
  targetAmount: unknown,
  targetCurrency: unknown,
): Record<string, unknown> {
  return {
    id: roundId, companyId, company: "Synthetic Target Company", name: "Recorded Target Round",
    type: "seed", instrument: "preferred", state: "soft_circle_open", archivedAt: null,
    currency: targetCurrency, targetAmount, raisedAmount: 0,
    preMoney: 1_000_000, postMoney: null, pricePerShare: null, minTicket: 1000,
    createdAt: "2026-09-01T00:00:00.000Z", closeDate: "2027-12-31",
    moneyOnRecord: money(status, minor, bookCurrency, targetAmount, targetCurrency),
    softCommits: [], invitations: [], tranches: [],
  };
}

function response(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300, status, statusText: String(status),
    json: async () => body, text: async () => text, clone: () => response(status, body),
  } as unknown as Response;
}

beforeEach(() => {
  currentRound = fixture("confirmed", 1_000_000, "USD", 250_000, "CAD");
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const path = new URL(String(url), "http://localhost").pathname;
    // Enumerate only the known reader shapes. An accidental extra consumer must
    // fail visibly, not inherit a fake successful [] from a catch-all fixture.
    if (path === "/api/founder/captable/funded-queue") return response(404, { error: "not_found" });
    if (path === "/api/founder/captable/ledger") return response(404, { error: "not_found" });
    if (path === `/api/founder/rounds/${roundId}/wire-instructions`) return response(404, { error: "wire_instructions_not_set" });
    if (path === `/api/rounds/${roundId}/invitations`) return response(200, []);
    if (path === `/api/rounds/${roundId}/soft-circles`) return response(200, []);
    if (path === `/api/rounds/${roundId}`) return response(200, { ...currentRound, pipeline: [] });
    if (path === "/api/rounds") return response(200, [currentRound]);
    if (path === "/api/auth/me") return response(200, { id: "u_s4d_founder", role: "founder", displayName: "Founder" });
    if (path === "/api/founder/profile/completion") return response(200, { percent: 50, missing: [] });
    if (path === "/api/founder/dataroom/engagement") return response(200, { topDocs: [], investors: [] });
    if (path === "/api/founder/reports2" || path === "/api/investor/ma/initiatives") return response(200, []);
    if (path === "/api/founder/investor-crm") return response(200, { contacts: [] });
    if (path === `/api/companies/${companyId}/attribution`) return response(200, { attributedPartner: null });
    if (path === "/api/activity" || path === "/api/comms/channels" ||
        path === "/api/founder/crm/contacts" ||
        path === `/api/companies/${companyId}/securities`) return response(200, []);
    return response(404, { error: "unknown_test_endpoint" });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function mount(kind: "dashboard" | "detail") {
  const client = new QueryClient({
    defaultOptions: {
      queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false, refetchOnWindowFocus: false, staleTime: 0 },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <RoleProvider>
        <TooltipProvider>{kind === "dashboard" ? <Dashboard /> : <RoundDetail />}</TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

describe("S4d five-anchor target wording", () => {
  it("keeps four dashboard anchors separately labelled for a nonzero USD book and CAD target", async () => {
    mount("dashboard");
    await waitFor(() => expect(screen.getByTestId("kpi-money-subscribed").textContent).toContain("10,000"));
    expect(screen.getByTestId("kpi-money-subscribed").textContent).toContain("$10,000.00");
    expect(screen.getByTestId("kpi-money-target").textContent).toMatch(/^Target: CA\$250,000\.00; /);
    expect(screen.getByTestId("stat-raised").textContent).toContain("Target:");
    expect(screen.getByTestId(`round-card-money-${roundId}`).textContent)
      .toContain("subscribed (committed + funded); target: 250,000 (CAD on record)");
    expect(screen.getByTestId("active-raise-subscribed").textContent).toContain("10,000");
    expect(screen.getByTestId("dash-active-raise-target-is-a-goal").parentElement?.textContent)
      .toContain("subscribed (committed + funded); target: 250,000 (CAD on record)");
    expect(screen.getByTestId(`round-card-money-${roundId}`).textContent).not.toContain("of 250000");
    expect(screen.getByTestId("active-raise-progress-unavailable").textContent).toContain("does not match");
    expect(screen.queryByTestId("active-raise-progress")).toBeNull();
    expect(document.body.textContent).toContain("Committed (signed, cash not received)");
    expect(document.body.textContent).toContain("Soft-circled (non-binding)");
    expect(document.body.textContent).toContain("Funded (cash recorded)");
  });

  it("keeps a genuine zero for an intent-only USD book against a CAD target without a ratio", async () => {
    currentRound = fixture("intent", 1_000_000, "USD", 250_000, "CAD");
    mount("detail");
    const headline = await screen.findByTestId("text-round-subscribed");
    expect(headline.textContent).toContain("subscribed through this round’s book (committed + funded); target: 250,000 (CAD on record)");
    expect(headline.textContent).toContain("$0");
    expect(screen.getByTestId("text-round-progress-unavailable").textContent).toContain("does not match");
    expect(screen.queryByTestId("text-round-progress")).toBeNull();
    expect(screen.getByTestId("group-round-money-states").textContent).toContain("Soft-circled (non-binding)");
  });

  it.each([
    { currency: "USD", minor: 1_000_000, target: 20_000, amount: "$10,000", percent: "50" },
    { currency: "JPY", minor: 100_000, target: 200_000, amount: "100,000", percent: "50" },
  ])("preserves $currency same-currency progress and money state labels", async ({ currency, minor, target, amount, percent }) => {
    currentRound = fixture("confirmed", minor, currency, target, currency);
    mount("detail");
    expect((await screen.findByTestId("text-round-subscribed")).textContent).toContain(amount);
    expect(screen.getByTestId("text-round-subscribed").textContent)
      .toContain(`subscribed through this round’s book (committed + funded); target: ${target.toLocaleString("en-US")} (${currency} on record)`);
    expect(screen.getByTestId("text-round-progress").textContent).toContain(percent);
    expect(screen.getByTestId("group-round-money-states").textContent).toContain("Committed (signed, cash not received)");
  });

  it.each([
    { caseName: "missing currency", currency: null, target: 250_000, text: "target currency not on record" },
    { caseName: "unsupported currency", currency: "ZZZ", target: 250_000, text: "target currency not on record" },
    { caseName: "absent target", currency: "USD", target: null, text: "Not on record" },
  ])("keeps independent $caseName terms but withholds comparison", async ({ currency, target, text }) => {
    currentRound = fixture("confirmed", 1_000_000, "USD", target, currency);
    mount("detail");
    const headline = await screen.findByTestId("text-round-subscribed");
    expect(headline.textContent).toContain("subscribed through this round’s book (committed + funded); target:");
    expect(headline.textContent?.toLowerCase()).toContain(text.toLowerCase());
    expect(screen.getByTestId("text-round-progress-unavailable").textContent).toContain("No progress shown");
    expect(screen.queryByTestId("text-round-progress")).toBeNull();
  });

  it("keeps the independently recorded target when the book is unavailable, without printing zero", async () => {
    currentRound = { ...fixture("confirmed", 1_000_000, "USD", 250_000, "CAD"), moneyOnRecord: roundMoneyUnavailable(roundId) };
    mount("detail");
    const statement = await screen.findByTestId("text-round-money-not-recorded");
    expect(statement.textContent).toContain("Target 250,000 (CAD on record)");
    expect(statement.textContent).toContain("not the same as zero");
    expect(screen.queryByTestId("text-round-subscribed")).toBeNull();
  });
});
