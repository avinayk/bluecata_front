/**
 * Fix release v26.87.0 — founder Rounds page, rendered.
 *
 *   CAP-16  the type badge spells "PRE_SEED"/"pre_seed" as "Pre-Seed" and an
 *           unknown type in words; a closed round's "Target close" line is
 *           replaced in place (hidden, still mounted) by "Closed <date>" or,
 *           when the planned date has not come, "Closed (close date not on
 *           record)"; SAFE and note cards show "Valuation cap" and "Discount".
 *   CAP-24  the same truth limit as the server: no future "closed on" date.
 *
 * Harness modelled on `s4c_round_terms_on_record.test.tsx`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import Rounds from "../Rounds";

const COMPANY_ID = "co_w6ga_rounds";
const BOOK_UNAVAILABLE = { determined: false, refusal: "no_rows_on_record", statement: "No money is recorded in this round's subscription book." };

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => COMPANY_ID,
  useActiveCompany: () => ({ isLoading: false, data: { company: { id: COMPANY_ID, companyName: "Rounds Co", billing: { plan: "founder_pro" } } } }),
}));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return { ...actual, useLocation: () => ["/founder/rounds", vi.fn()] };
});

function round(id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id, companyId: COMPANY_ID, company: "Rounds Co", name: `Round ${id}`, type: "seed", instrument: "preferred",
    state: "active", archivedAt: null, currency: "USD", targetAmount: 600_000, raisedAmount: 0,
    preMoney: 2_000_000, postMoney: 2_600_000, pricePerShare: 1, minTicket: 10_000, closeDate: "2027-12-31",
    termsSummary: "", createdAt: "2026-09-01T00:00:00.000Z", moneyOnRecord: BOOK_UNAVAILABLE, ...overrides,
  };
}

function response(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, statusText: String(status), text: async () => text, json: async () => JSON.parse(text), clone: () => response(status, body) } as unknown as Response;
}

function mount(rows: Record<string, unknown>[]) {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const path = String(url);
    if (path.startsWith(`/api/rounds?companyId=${COMPANY_ID}`)) return response(200, rows);
    if (path.includes("/api/auth/me")) return response(200, { id: "u_w6ga", role: "founder", displayName: "Founder" });
    if (path.includes("/securities") || path.includes("/crm/contacts") || path.includes("investor-crm")) return response(200, []);
    return response(200, {});
  }));
  const qc = new QueryClient({ defaultOptions: { queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false, refetchOnWindowFocus: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>
          <Rounds />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("CAP-16 — round type badge", () => {
  it("PRE_SEED, pre_seed and pre-seed read Pre-Seed; an unknown type is spelled in words", async () => {
    mount([
      round("r_upper", { type: "PRE_SEED" }),
      round("r_lower", { type: "pre_seed" }),
      round("r_dash", { type: "pre-seed" }),
      round("r_known", { type: "series_a" }),
      round("r_other", { type: "growth_extension" }),
    ]);
    for (const id of ["r_upper", "r_lower", "r_dash"]) {
      const card = await screen.findByTestId(`card-round-${id}`);
      expect(within(card).getByText("Pre-Seed")).toBeTruthy();
      expect(within(card).queryByText(/pre_seed|PRE_SEED/)).toBeNull();
    }
    expect(within(screen.getByTestId("card-round-r_known")).getByText("Series A")).toBeTruthy();
    expect(within(screen.getByTestId("card-round-r_other")).getByText("Growth extension")).toBeTruthy();
  });
});

describe("CAP-16 / CAP-24 — closed date", () => {
  it("a closed round with a past date says Closed <date>; the Target close line stays mounted but hidden", async () => {
    mount([round("r_past", { state: "closed", closeDate: "2026-08-03" })]);
    const card = await screen.findByTestId("card-round-r_past");
    expect(within(card).getByTestId("round-closed-on-r_past").textContent?.trim()).toBe("Closed Aug 3, 2026");
    const target = within(card).getByText(/Target close/);
    expect(target.className.split(/\s+/)).toContain("hidden");
  });

  it("a closed round with a future planned date says the close date is not on record", async () => {
    mount([round("r_future", { state: "closed", closeDate: "2027-12-31" })]);
    const card = await screen.findByTestId("card-round-r_future");
    expect(within(card).getByTestId("round-closed-on-r_future").textContent?.trim()).toBe("Closed (close date not on record)");
    expect(card.textContent).not.toContain("Closed Dec 31, 2027");
  });

  it("an open round keeps its visible Target close line and has no closed line", async () => {
    mount([round("r_open", { state: "active", closeDate: "2027-12-31" })]);
    const card = await screen.findByTestId("card-round-r_open");
    const target = within(card).getByText(/Target close/);
    expect(target.className.split(/\s+/)).not.toContain("hidden");
    expect(within(card).queryByTestId("round-closed-on-r_open")).toBeNull();
  });
});

describe("CAP-16 — SAFE and note cap and discount", () => {
  it("a SAFE card shows its valuation cap and discount as written; a note without a discount says Not on record", async () => {
    mount([
      round("r_safe", { instrument: "safe_post", valuationCap: 5_000_000, discount: 20 }),
      round("r_note", { instrument: "convertible_note", valuationCap: 8_000_000, discount: null }),
      round("r_priced", { instrument: "preferred" }),
    ]);
    const safe = await screen.findByTestId("card-round-r_safe");
    expect(within(safe).getByText("Valuation cap")).toBeTruthy();
    expect(within(safe).getByTestId("round-valuation-cap-r_safe").textContent).toBe("5,000,000 (USD)");
    expect(within(safe).getByTestId("round-discount-r_safe").textContent).toBe("20%");
    const note = screen.getByTestId("card-round-r_note");
    expect(within(note).getByTestId("round-valuation-cap-r_note").textContent).toBe("8,000,000 (USD)");
    expect(within(note).getByTestId("round-discount-r_note").textContent).toBe("Not on record");
    const priced = screen.getByTestId("card-round-r_priced");
    expect(within(priced).queryByText("Valuation cap")).toBeNull();
    expect(within(priced).queryByText("Discount")).toBeNull();
  });
});
