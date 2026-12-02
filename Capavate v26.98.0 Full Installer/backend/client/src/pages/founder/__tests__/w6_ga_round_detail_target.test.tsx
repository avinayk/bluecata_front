/** Fix release v26.87.0 — round detail target amount: digits grouped, never rounded. Harness copied from slide13c_s4d_target_wording.test.tsx. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import { TooltipProvider } from "@/components/ui/tooltip";
import RoundDetail from "../RoundDetail";
import { roundMoneyOnRecord } from "../../../../../server/lib/roundRaisedTotals";
import { roundMoneyUnavailable } from "@shared/roundMoneyOnRecordView";

const companyId = "co_w6ga_detail_target";
const roundId = "rnd_w6ga_detail_target";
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

function mount() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false, refetchOnWindowFocus: false, staleTime: 0 },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <RoleProvider>
        <TooltipProvider><RoundDetail /></TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

describe("Round detail target amount formatting", () => {
  it("groups the digits of a whole target", async () => {
    mount();
    const headline = await screen.findByTestId("text-round-subscribed");
    expect(headline.textContent).toContain("target: 250,000 (CAD on record)");
    expect(headline.textContent).not.toContain("250000");
  });

  it("keeps every recorded fractional digit and does not round", async () => {
    currentRound = fixture("confirmed", 1_000_000, "USD", 1_234_567.5, "USD");
    mount();
    const headline = await screen.findByTestId("text-round-subscribed");
    expect(headline.textContent).toContain("target: 1,234,567.5 (USD on record)");
  });

  it("groups the target in the statement shown when the book is unavailable", async () => {
    currentRound = { ...fixture("confirmed", 1_000_000, "USD", 250_000, "CAD"), moneyOnRecord: roundMoneyUnavailable(roundId) };
    mount();
    const statement = await screen.findByTestId("text-round-money-not-recorded");
    expect(statement.textContent).toContain("Target 250,000 (CAD on record)");
  });
});
