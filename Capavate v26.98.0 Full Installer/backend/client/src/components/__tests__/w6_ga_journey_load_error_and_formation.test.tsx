/**
 * Fix release v26.87.0 — Capitalization journey, rendered.
 *
 *   CAP-13  a failed securities read (500) shows the load-failure card with
 *           Retry and no journey; it no longer draws a journey with no holdings.
 *   CAP-14  a closed Formation round's card says "Time-to-close: Does not apply
 *           to a Formation round" in place of a day count; other closed rounds
 *           keep their day count.
 *
 * Harness modelled on `w125_journey_founder_not_on_record.test.tsx`.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;

import CapitalizationJourney from "../CapitalizationJourney";

const CID = "co_w6ga_journey";
const SECURITIES = [
  { id: "sec_w6ga_f", companyId: CID, holderName: "Ada Okafor", holderType: "founder", instrument: "common", series: null, shares: 1000, pricePerShare: 1, investmentAmount: 1000, cap: null, discount: null, issuedAt: "2026-01-01" },
];
const ROUNDS = [
  { id: "rnd_w6ga_formation", companyId: CID, name: "Formation", type: "foundation", state: "closed", openDate: "2024-01-15", closeDate: "2026-11-05", preMoney: null, postMoney: null },
  { id: "rnd_w6ga_seed", companyId: CID, name: "Seed", type: "seed", state: "closed", openDate: "2026-01-01", closeDate: "2026-02-01", preMoney: 4_000_000, postMoney: 5_000_000 },
];

function wireFetch(status: number) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: status >= 200 && status < 300, status, json: async () => (status === 200 ? SECURITIES : { ok: false }) }) as unknown as Response),
  );
}

function renderJourney() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: async ({ queryKey }) => (queryKey[0] === "/api/rounds" ? (ROUNDS as unknown[]) : ([] as unknown[])),
      },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <CapitalizationJourney companyId={CID} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CAP-13 — a failed securities read is said, with Retry", () => {
  it("a 500 on securities renders the load-failure card and no journey", async () => {
    wireFetch(500);
    renderJourney();
    const card = await screen.findByTestId("journey-load-error");
    expect(card.textContent).toContain("the capitalization journey");
    expect(within(card).getByTestId("journey-load-error-retry")).toBeTruthy();
    expect(screen.queryByTestId("journey-card-rnd_w6ga_seed")).toBeNull();
    expect(screen.queryByText("Loading capitalization journey…")).toBeNull();
  });

  it("a successful read draws the journey and no load-failure card", async () => {
    wireFetch(200);
    renderJourney();
    await waitFor(() => expect(screen.getByTestId("journey-card-rnd_w6ga_seed")).toBeTruthy());
    expect(screen.queryByTestId("journey-load-error")).toBeNull();
  });
});

describe("CAP-14 — Formation time-to-close", () => {
  it("the Formation card says time-to-close does not apply; the Seed card keeps its day count", async () => {
    wireFetch(200);
    renderJourney();
    const formation = await screen.findByTestId("journey-card-rnd_w6ga_formation");
    const ttc = within(formation).getByTestId("journey-ttc-formation-rnd_w6ga_formation");
    expect(ttc.textContent).toBe("Time-to-close" + "Does not apply to a Formation round");
    /* the day-count row is replaced in the same place: one Time-to-close line only */
    expect(within(formation).getAllByText("Time-to-close")).toHaveLength(1);
    const seed = screen.getByTestId("journey-card-rnd_w6ga_seed");
    expect(within(seed).getByText("Time-to-close")).toBeTruthy();
    expect(within(seed).getAllByText("31d").length).toBeGreaterThanOrEqual(2);
    expect(within(seed).queryByTestId("journey-ttc-formation-rnd_w6ga_seed")).toBeNull();
  });
});
