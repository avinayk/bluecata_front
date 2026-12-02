/** S4d independent mounted coverage of previously unexercised founder readers. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import Rounds from "../Rounds";
import Welcome from "../Welcome";
import { roundMoneyOnRecord } from "../../../../../server/lib/roundRaisedTotals";
import {
  ROUND_MONEY_BOOK_UNAVAILABLE_STATEMENT,
  ROUND_MONEY_UNAVAILABLE_STATEMENT,
  roundMoneyUnavailable,
} from "@shared/roundMoneyOnRecordView";

const COMPANY_ID = "co_s4d_reader";
const ROUND_ID = "rnd_s4d_reader";

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => COMPANY_ID,
  useActiveCompany: () => ({
    isLoading: false,
    data: {
      activeCompanyId: COMPANY_ID,
      company: { id: COMPANY_ID, companyName: "Synthetic Reader Co", billing: { plan: "founder_pro" } },
    },
  }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return { ...actual, useLocation: () => ["/founder/rounds", vi.fn()] };
});

const normal = roundMoneyOnRecord({
  roundId: ROUND_ID,
  rows: [{ id: "sc_s4d_mounted", roundId: ROUND_ID, status: "confirmed", currency: "CAD", amountMinor: 2500800 }],
  roundCurrency: "CAD",
  targetAmount: 250_000,
});
const malformed = { ...normal, subscribedMinor: "not-an-integer" };
const unavailable = roundMoneyUnavailable(ROUND_ID);
let wireMoney: unknown = normal;

const round = () => ({
  id: ROUND_ID,
  companyId: COMPANY_ID,
  company: "Synthetic Reader Co",
  name: "Synthetic CAD Seed",
  type: "seed",
  instrument: "preferred",
  state: "active",
  archivedAt: null,
  currency: "CAD",
  targetAmount: 250_000,
  raisedAmount: 0,
  minTicket: 10_000,
  preMoney: 1_000_000,
  postMoney: null,
  pricePerShare: null,
  closeDate: "2027-12-31",
  createdAt: "2026-09-01T00:00:00.000Z",
  moneyOnRecord: wireMoney,
});

function response(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    json: async () => body,
    text: async () => JSON.stringify(body),
    clone: () => response(status, body),
  } as unknown as Response;
}

beforeEach(() => {
  wireMoney = normal;
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const path = String(url);
    if (path.startsWith("/api/rounds")) return response(200, [round()]);
    if (path.includes("/api/auth/me")) return response(200, { id: "u_s4d_reader", role: "founder", identity: { name: "Test Founder" } });
    if (path.includes("/api/founder/welcome")) return response(200, { firstName: "Test" });
    if (path.includes("/profile")) return response(200, {});
    if (path.includes("/securities") || path.includes("/investor-crm") || path.includes("/activity-log")) return response(200, []);
    return response(200, {});
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount(page: "rounds" | "welcome") {
  const client = new QueryClient({
    defaultOptions: { queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false, refetchOnWindowFocus: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <RoleProvider>
        <TooltipProvider>
          {page === "rounds" ? <Rounds /> : <Welcome />}
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

describe("S4d missing mounted readers", () => {
  for (const [name, projection, expected] of [
    ["normal", normal, "recorded"],
    ["malformed", malformed, ROUND_MONEY_UNAVAILABLE_STATEMENT],
    ["book_unavailable", unavailable, ROUND_MONEY_BOOK_UNAVAILABLE_STATEMENT],
  ] as const) {
    it(`Rounds: ${name} follows the actual wire projection without a false 0%`, async () => {
      wireMoney = projection;
      mount("rounds");
      if (name === "normal") {
        expect((await screen.findByTestId(`round-subscribed-${ROUND_ID}`)).textContent)
          .toContain(normal.subscribedDisplay);
        expect(screen.queryByTestId(`round-money-not-recorded-${ROUND_ID}`)).toBeNull();
      } else {
        expect((await screen.findByTestId(`round-money-not-recorded-${ROUND_ID}`)).textContent)
          .toContain(expected);
        expect(screen.queryByTestId(`round-subscribed-${ROUND_ID}`)).toBeNull();
        expect(screen.queryByTestId(`round-progress-unavailable-${ROUND_ID}`)).toBeNull();
      }
    });

    it(`Welcome: ${name} refuses partial company money instead of falling back to a zero`, async () => {
      wireMoney = projection;
      mount("welcome");
      if (name === "normal") {
        expect((await screen.findByTestId("kpi-figure-committed")).textContent)
          .toContain(normal.subscribedDisplay);
        expect(screen.queryByTestId("kpi-unavailable-committed")).toBeNull();
      } else {
        const tile = await screen.findByTestId("kpi-unavailable-committed");
        expect(tile.textContent).toContain("at least one");
        expect(tile.textContent).not.toContain(normal.subscribedDisplay);
        expect(screen.queryByTestId("kpi-figure-committed")).toBeNull();
      }
      await waitFor(() => expect(screen.getByTestId("page-welcome")).toBeTruthy());
    });
  }
});
