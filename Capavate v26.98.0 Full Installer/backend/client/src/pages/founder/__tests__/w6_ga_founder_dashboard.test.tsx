/**
 * Fix release v26.87.0 — founder dashboard, rendered.
 *
 *   CAP-18  the recent-activity tile says "Loading recent activity…" while the
 *           read is pending, "Recent activity could not be loaded. Refresh the page to try again." when it
 *           fails (a 403 included), and "No recent activity." only on a
 *           successful empty read.
 *   CAP-12  the inbound M&A card says "Loading inbound initiatives…" while
 *           pending; a failure shows the existing refusal.
 *   Formatting  the header drops empty sector and HQ parts; the round card
 *           target groups its digits and is separated from "goal, not a limit".
 *
 * Harness modelled on `residuals_item4_founder_activity.test.tsx`.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Dashboard from "../Dashboard";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import { TooltipProvider } from "@/components/ui/tooltip";
import { roundMoneyOnRecord } from "../../../../../server/lib/roundRaisedTotals";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;

const COMPANY_ID = "co_w6ga_dash";

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => COMPANY_ID,
  useActiveCompany: () => ({
    isLoading: false,
    data: { activeCompanyId: COMPANY_ID, company: { id: COMPANY_ID, companyName: "Dash Co", billing: { plan: "founder_pro" } } },
  }),
}));

vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useLocation: () => ["/founder/dashboard", () => {}],
    Link: ({ children }: { children?: unknown }) => <span>{children as never}</span>,
  };
});

type Mode = "ok" | "pending" | "error" | "forbidden";
let ACTIVITY_MODE: Mode = "ok";
let MA_MODE: Mode = "ok";
let ACTIVITY: unknown[] = [];
let ROUNDS: unknown[] = [];

function seedRound(): Record<string, unknown> {
  const id = "rnd_w6ga_dash";
  return {
    id, companyId: COMPANY_ID, name: "Dash Seed", type: "seed", instrument: "preferred",
    state: "soft_circle_open", currency: "CAD", targetAmount: 250000, raisedAmount: 0,
    archivedAt: null, openDate: "2026-01-01", closeDate: "2026-12-31",
    moneyOnRecord: roundMoneyOnRecord({
      roundId: id,
      rows: [{ id: "sc_dash_0", roundId: id, currency: "CAD", status: "confirmed", amountMinor: 5_000_000 }],
      fallbackCurrency: "CAD",
      targetAmount: 250000,
    }),
    softCommits: [], invitations: [],
  };
}

function res(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    text: async () => text,
    json: async () => JSON.parse(text),
    clone: () => res(status, body),
  } as unknown as Response;
}

const never = () => new Promise<Response>(() => {});
function answer(mode: Mode, body: unknown): Promise<Response> {
  if (mode === "pending") return never();
  if (mode === "error") return Promise.resolve(res(500, { ok: false, error: "INTERNAL" }));
  if (mode === "forbidden") return Promise.resolve(res(403, { ok: false, error: "FOUNDER_WRONG_COMPANY" }));
  return Promise.resolve(res(200, body));
}

function installFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const u = String(url);
    if (u.includes("/api/activity")) return answer(ACTIVITY_MODE, ACTIVITY);
    /* The default query function returns null on a non-OK status outside
       production builds, so the M&A failure is a network failure here. */
    if (u.includes("/api/investor/ma/initiatives")) {
      return MA_MODE === "error" ? Promise.reject(new TypeError("Failed to fetch")) : answer(MA_MODE, []);
    }
    if (u === "/api/rounds" || u.startsWith("/api/rounds?")) return res(200, ROUNDS);
    if (u.includes("/api/auth/me")) return res(200, { id: "u_f", displayName: "Founder", role: "founder" });
    if (u.includes("/api/founder/profile/completion")) return res(200, { percent: 50, missing: [] });
    if (u.includes("/api/founder/dataroom/engagement")) return res(200, { topDocs: [], investors: [] });
    if (u.includes("attribution")) return res(200, { attributedPartner: null });
    return res(200, []);
  }));
}

function renderDashboard() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, queryFn: getQueryFn({ on401: "returnNull" }) } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>
          <Dashboard />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

const tile = async () => within(await screen.findByTestId("bento-tile-founder-activity"));

beforeEach(() => { ACTIVITY_MODE = "ok"; MA_MODE = "ok"; ACTIVITY = []; ROUNDS = []; installFetch(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("CAP-18 — recent activity tile states", () => {
  it("pending: says it is loading, not that there is no activity", async () => {
    ACTIVITY_MODE = "pending";
    renderDashboard();
    const t = await tile();
    expect(t.getByTestId("text-recent-activity-loading").textContent).toBe("Loading recent activity…");
    expect(t.queryByText("No recent activity.")).toBeNull();
    expect(t.queryByTestId("text-recent-activity-error")).toBeNull();
  });

  it("error and 403: says the read failed, not that there is no activity", async () => {
    for (const mode of ["error", "forbidden"] as const) {
      ACTIVITY_MODE = mode;
      renderDashboard();
      const t = await tile();
      await waitFor(() => expect(t.getByTestId("text-recent-activity-error").textContent).toBe("Recent activity could not be loaded. Refresh the page to try again."));
      expect(t.queryByText("No recent activity.")).toBeNull();
      expect(t.queryByTestId("text-recent-activity-loading")).toBeNull();
      cleanup();
    }
  });

  it("successful empty read: says there is no recent activity", async () => {
    renderDashboard();
    const t = await tile();
    await waitFor(() => expect(t.getByText("No recent activity.")).toBeTruthy());
    expect(t.queryByTestId("text-recent-activity-loading")).toBeNull();
    expect(t.queryByTestId("text-recent-activity-error")).toBeNull();
  });
});

describe("CAP-12 — inbound M&A card while loading", () => {
  it("pending shows the loading line under the existing test id", async () => {
    MA_MODE = "pending";
    renderDashboard();
    const el = await screen.findByTestId("founder-ma-inbound-not-loaded");
    expect(el.textContent?.trim()).toBe("Loading inbound initiatives…");
    expect(screen.queryByTestId("founder-ma-inbound-error")).toBeNull();
  });

  it("a failed read shows the refusal, not the loading line", async () => {
    MA_MODE = "error";
    renderDashboard();
    const card = await screen.findByTestId("card-ma-inbound");
    await waitFor(() => expect(within(card).getByTestId("founder-ma-inbound-error"), card.textContent ?? "").toBeTruthy(), { timeout: 4000 });
    expect(screen.queryByTestId("founder-ma-inbound-not-loaded")).toBeNull();
  });
});

describe("Formatting — header and round card", () => {
  it("header description drops the empty sector and HQ parts", async () => {
    renderDashboard();
    await screen.findByTestId("bento-tile-founder-activity");
    expect(screen.getByText("founder")).toBeTruthy();
    expect(screen.queryByText(/founder\s*·\s*·/)).toBeNull();
    expect(document.body.textContent ?? "").not.toMatch(/·\s*·/);
  });

  it("round card target is grouped and set apart from the goal note", async () => {
    ROUNDS = [seedRound()];
    renderDashboard();
    const card = await screen.findByTestId("round-card-money-rnd_w6ga_dash");
    const text = card.textContent ?? "";
    expect(text).toContain("target: 250,000 (CAD on record)");
    expect(text).toContain("Seed goal, not a limit");
    expect(text).not.toContain("Seedgoal");
  });
});
