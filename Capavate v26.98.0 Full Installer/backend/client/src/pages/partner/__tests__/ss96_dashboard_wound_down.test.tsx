/**
 * Release 26.96.0 · the partner dashboard reports wound-down vehicles on their
 * own lines, per currency, apart from the live figures.
 *
 * The real `PartnerDashboard` is rendered. Only the transport is stubbed, and
 * the neighbouring panels that have their own reads are replaced by empty
 * elements, as the existing dashboard tests do. Every amount on screen is a
 * server figure in its own currency; nothing here adds two currencies.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerDashboard from "../PartnerDashboard";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));

vi.mock("@/lib/partner/useRequirePartnerRole", async () => {
  const actual = await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>(
    "@/lib/partner/useRequirePartnerRole",
  );
  return {
    ...actual,
    useRequirePartnerRole: () => ({
      ready: true,
      error: null,
      identity: {
        partnerId: "ac_consortium_partner_ss96",
        tier: "gold",
        subRole: "managing_partner",
        identity: { userId: "u_ss96", email: "partner@example.com", name: "SS96 Partner" },
      },
    }),
  };
});

vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>(
    "@/components/partner/PartnerShell",
  );
  return { ...actual, PartnerShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});
vi.mock("@/components/comms/MessagesWidget", () => ({ MessagesWidget: () => <div /> }));
vi.mock("@/components/comms/PostsFeed", () => ({ PostsFeed: () => <div /> }));
vi.mock("@/components/collective/widgets/VentureMarketsCard", () => ({ VentureMarketsCard: () => <div /> }));
vi.mock("@/components/partner/CompanyReferralPanels", () => ({ PartnerCompanyReferralPanel: () => <div /> }));
vi.mock("@/components/partner/CompanyReferralRequests", () => ({ PartnerReferralRequests: () => <div /> }));

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

const K = "partner.workspace.dashboard.wound_down.";
const SEED = (key: string) => PARTNER_WAVE_E_SEED[`${K}${key}`];

const REST = {
  pipeline: { byStage: {}, topDeals: [] },
  recentActivity: [],
  team: { activeSeats: 1, pendingInvitations: 0, seatLimit: 10 },
  empty: false,
};

const USD_LIVE = {
  currency: "USD",
  vehicleCount: 1,
  committedMinor: 75_000_000,
  spvCommittedMinor: 50_000_000,
  fundCommittedMinor: 25_000_000,
  targetMinor: 200_000_000,
  targetUnknownCount: 0,
};
const CAD_LIVE = {
  currency: "CAD",
  vehicleCount: 1,
  committedMinor: 120_000,
  spvCommittedMinor: 120_000,
  fundCommittedMinor: 0,
  targetMinor: null,
  targetUnknownCount: 1,
};

type WdRow = { currency: string; vehicleCount: number; committedMinor: number };

function snapshot(opts: {
  rows?: unknown[];
  woundDownRows?: WdRow[] | undefined;
  unavailable?: boolean;
  spvTotal?: number | null;
  fundTotal?: number | null;
  vehiclesWithoutCurrency?: number;
}) {
  const capitalByCurrency: Record<string, unknown> = {
    rows: opts.rows ?? [],
    vehiclesWithoutCurrency: opts.vehiclesWithoutCurrency ?? 0,
    unavailable: opts.unavailable ?? false,
  };
  if (opts.woundDownRows !== undefined) capitalByCurrency.woundDownRows = opts.woundDownRows;
  return {
    portfolio: {
      attributedCompanies: 2,
      totalSpvCommittedMinor: opts.spvTotal === undefined ? 50_000_000 : opts.spvTotal,
      totalFundCommittedMinor: opts.fundTotal === undefined ? 25_000_000 : opts.fundTotal,
      committedFigureSource: "canonical_spv_engine",
      capitalByCurrency,
    },
    ...REST,
  };
}

const PLAN = { partnerId: "ac_consortium_partner_ss96", tier: "gold", effectivePlan: null, commissionPct: null, effectivePlanError: null };

function serve(snap: unknown, guidance?: Record<string, { title: string | null; body: string }>) {
  apiRequestMock.mockImplementation(async (_m: string, url: string) => {
    if (url === "/api/feature-flags") return jsonResponse({ PARTNER_WORKSPACE_ENABLED: true, COLLECTIVE_ADMIN_APPROVAL_ENABLED: true });
    if (url === "/api/partner/me/dashboard") return jsonResponse(snap);
    if (url === "/api/partner/me") return jsonResponse(PLAN);
    if (guidance && url.startsWith("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = guidance[k];
        if (g) records[k] = { body: g.body, title: g.title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    }
    return jsonResponse({});
  });
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><PartnerDashboard /></QueryClientProvider>);
}

/** Text with the formatter's no-break spaces read as ordinary spaces. */
const text = (el: Element | null) => (el?.textContent ?? "").replace(/[\u00a0\u202f]/g, " ");

/** Waits for the capital card, which is mounted only once the dashboard has loaded. */
async function loaded() {
  await screen.findByTestId("kpi-currency-scope");
}

const WD_USD: WdRow = { currency: "USD", vehicleCount: 17, committedMinor: 2_021_000_000 };
const WD_CAD: WdRow = { currency: "CAD", vehicleCount: 1, committedMinor: 0 };
const WD_HKD: WdRow = { currency: "HKD", vehicleCount: 1, committedMinor: 0 };

describe("the dashboard's wound-down lines", () => {
  beforeEach(() => apiRequestMock.mockReset());
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("the heading, one line per currency with count and amount, the explainer", async () => {
    serve(snapshot({ rows: [USD_LIVE, CAD_LIVE], woundDownRows: [WD_CAD, WD_HKD, WD_USD] }));
    renderPage();
    await loaded();
    expect(screen.getByText(SEED("heading").title as string)).toBeTruthy();
    expect(screen.getByText(SEED("heading").body)).toBeTruthy();
    expect(text(screen.getByTestId("kpi-wd-ccy-USD"))).toBe(
      "USD · vehicles wound down: 17 · committed capital still recorded: USD 20,210,000.00",
    );
    expect(text(screen.getByTestId("kpi-wd-ccy-USD"))).toBe(
      `USD · ${SEED("vehicles_label").body} 17 · ${SEED("committed_label").body} USD 20,210,000.00`,
    );
    /* One line per currency, in the order the server sent, and no other. */
    const lines = Array.from(document.querySelectorAll('[data-testid^="kpi-wd-ccy-"]')).map((el) => el.getAttribute("data-testid"));
    expect(lines).toEqual(["kpi-wd-ccy-CAD", "kpi-wd-ccy-HKD", "kpi-wd-ccy-USD"]);
    expect(screen.getByText(SEED("explainer").title as string)).toBeTruthy();
    expect(screen.getByText(SEED("explainer").body)).toBeTruthy();
    /* A wound-down line shows no target. */
    for (const el of Array.from(document.querySelectorAll('[data-testid^="kpi-wd-ccy-"]'))) {
      expect(text(el)).not.toMatch(/target|goal/i);
    }
  });

  it("the live figures are unchanged beside the wound-down lines", async () => {
    serve(snapshot({ rows: [USD_LIVE, CAD_LIVE], woundDownRows: [WD_USD] }));
    renderPage();
    await loaded();
    /* The tiles read the live US-dollar row only: 500,000.00 and 250,000.00,
       never the wound-down 20,210,000.00 and never a sum with it. */
    expect(text(screen.getByTestId("kpi-spv"))).toContain("$500,000.00");
    expect(text(screen.getByTestId("kpi-fund"))).toContain("$250,000.00");
    expect(text(screen.getByTestId("kpi-spv"))).not.toContain("20,2");
    expect(screen.getByTestId("kpi-by-currency")).toBeTruthy();
    expect(screen.getByTestId("kpi-ccy-USD")).toBeTruthy();
    expect(screen.getByTestId("kpi-ccy-CAD")).toBeTruthy();
    expect(text(screen.getByTestId("kpi-ccy-USD"))).not.toContain("20,210,000.00");
    /* A live US-dollar row exists, so neither "no US-dollar" sentence is shown. */
    expect(screen.queryByTestId("kpi-no-live-usd")).toBeNull();
    expect(screen.queryByTestId("kpi-no-usd-vehicles")).toBeNull();
    expect(screen.queryByTestId("kpi-capital-none")).toBeNull();
    expect(screen.getByTestId("kpi-currency-scope")).toBeTruthy();
  });

  it("a zero amount shown as zero", async () => {
    serve(snapshot({ rows: [USD_LIVE], woundDownRows: [WD_CAD, WD_HKD] }));
    renderPage();
    await loaded();
    expect(text(screen.getByTestId("kpi-wd-ccy-CAD"))).toBe(
      "CAD · vehicles wound down: 1 · committed capital still recorded: CAD 0.00",
    );
    expect(text(screen.getByTestId("kpi-wd-ccy-HKD"))).toBe(
      "HKD · vehicles wound down: 1 · committed capital still recorded: HKD 0.00",
    );
  });

  it("the lines shown when capitalRows is empty", async () => {
    serve(snapshot({ rows: [], woundDownRows: [WD_USD, WD_CAD], spvTotal: 0, fundTotal: 0 }));
    renderPage();
    await loaded();
    /* The live list is not mounted, and the wound-down lines still are. */
    expect(screen.queryByTestId("kpi-by-currency")).toBeNull();
    expect(text(screen.getByTestId("kpi-wd-ccy-USD"))).toContain("USD 20,210,000.00");
    expect(text(screen.getByTestId("kpi-wd-ccy-CAD"))).toContain("CAD 0.00");
    expect(screen.getByText(SEED("heading").body)).toBeTruthy();
    expect(screen.getByText(SEED("explainer").body)).toBeTruthy();
  });

  it("kpi-capital-none hidden and kpi-no-live-usd shown when every vehicle is wound down", async () => {
    serve(snapshot({ rows: [], woundDownRows: [WD_USD, WD_CAD, WD_HKD], spvTotal: 0, fundTotal: 0 }));
    renderPage();
    await loaded();
    expect(screen.queryByTestId("kpi-capital-none")).toBeNull();
    expect(document.body.textContent).not.toContain("No SPV or fund vehicles are on record for your firm yet");
    const line = screen.getByTestId("kpi-no-live-usd");
    expect(text(line)).toContain(SEED("no_live_usd").title as string);
    expect(text(line)).toContain(SEED("no_live_usd").body);
    /* The firm is never told it holds no US-dollar vehicles. */
    expect(screen.queryByTestId("kpi-no-usd-vehicles")).toBeNull();
    expect(document.body.textContent).not.toContain("Your firm holds no US-dollar vehicles");
    /* The tiles show the live figure, which is a true zero. */
    expect(text(screen.getByTestId("kpi-spv"))).toContain("$0.00");
    expect(text(screen.getByTestId("kpi-fund"))).toContain("$0.00");
  });

  it("kpi-capital-none is still shown when there is no vehicle at all, live or wound down", async () => {
    serve(snapshot({ rows: [], woundDownRows: [], spvTotal: 0, fundTotal: 0 }));
    renderPage();
    await loaded();
    expect(screen.getByTestId("kpi-capital-none")).toBeTruthy();
    expect(document.querySelectorAll('[data-testid^="kpi-wd-ccy-"]').length).toBe(0);
    expect(screen.queryByText(SEED("heading").body)).toBeNull();
    expect(screen.queryByText(SEED("explainer").body)).toBeNull();
  });

  it("kpi-no-usd-vehicles shown, as today, when there is no USD vehicle at all and both tiles are readable", async () => {
    serve(snapshot({ rows: [CAD_LIVE], woundDownRows: [WD_HKD], spvTotal: 120_000, fundTotal: 0 }));
    renderPage();
    await loaded();
    expect(screen.getByTestId("kpi-no-usd-vehicles").textContent).toBe(
      "Your firm holds no US-dollar vehicles, so the two US-dollar figures above are zero as a matter of record, not because a figure was missing.",
    );
    expect(screen.queryByTestId("kpi-no-live-usd")).toBeNull();
  });

  it("a reply from before this release, with no wound-down field, renders as today", async () => {
    serve(snapshot({ rows: [CAD_LIVE], woundDownRows: undefined, spvTotal: 120_000, fundTotal: 0 }));
    renderPage();
    await loaded();
    expect(screen.getByTestId("kpi-no-usd-vehicles")).toBeTruthy();
    expect(screen.getByTestId("kpi-ccy-CAD")).toBeTruthy();
    expect(document.querySelectorAll('[data-testid^="kpi-wd-ccy-"]').length).toBe(0);
    expect(screen.queryByText(SEED("heading").body)).toBeNull();
  });

  it("a readable currency breakdown beside a null tile, with a wound-down USD row", async () => {
    serve(snapshot({ rows: [CAD_LIVE], woundDownRows: [WD_USD], spvTotal: null, fundTotal: 0 }));
    renderPage();
    await loaded();
    expect(screen.getByTestId("kpi-spv-unavailable")).toBeTruthy();
    expect(screen.getByTestId("kpi-no-live-usd")).toBeTruthy();
    expect(screen.queryByTestId("kpi-no-usd-vehicles")).toBeNull();
    /* The sentence shown does not speak of the tiles above. */
    expect(text(screen.getByTestId("kpi-no-live-usd"))).not.toContain("figures above are zero");
  });

  it("a readable currency breakdown beside a null tile, without a wound-down USD row", async () => {
    for (const totals of [{ spvTotal: null, fundTotal: 0 }, { spvTotal: 120_000, fundTotal: null }]) {
      serve(snapshot({ rows: [CAD_LIVE], woundDownRows: [WD_HKD], ...totals }));
      renderPage();
      await loaded();
      /* A tile reads "not available", so "both figures above are zero" would be untrue. */
      expect(screen.queryByTestId("kpi-no-usd-vehicles")).toBeNull();
      expect(screen.queryByTestId("kpi-no-live-usd")).toBeNull();
      expect(document.body.textContent).not.toContain("Your firm holds no US-dollar vehicles");
      /* The readable breakdown and the wound-down line are still shown. */
      expect(screen.getByTestId("kpi-ccy-CAD")).toBeTruthy();
      expect(screen.getByTestId("kpi-wd-ccy-HKD")).toBeTruthy();
      cleanup();
    }
  });

  it("the unavailable state shows \"could not be read\" and no wound-down line", async () => {
    serve(snapshot({ rows: [], woundDownRows: [], unavailable: true, spvTotal: null, fundTotal: null }));
    renderPage();
    await loaded();
    expect(screen.getByTestId("kpi-by-currency-unavailable").textContent).toContain("could not be read");
    expect(screen.getByTestId("kpi-spv-unavailable")).toBeTruthy();
    expect(screen.getByTestId("kpi-fund-unavailable")).toBeTruthy();
    expect(document.querySelectorAll('[data-testid^="kpi-wd-ccy-"]').length).toBe(0);
    expect(screen.queryByText(SEED("heading").body)).toBeNull();
    expect(screen.queryByText(SEED("explainer").body)).toBeNull();
    expect(screen.queryByTestId("kpi-no-live-usd")).toBeNull();
    expect(screen.queryByTestId("kpi-no-usd-vehicles")).toBeNull();
    expect(screen.queryByTestId("kpi-capital-none")).toBeNull();
  });

  it("guidance unavailable uses the fallback", async () => {
    /* `serve` answers `{}` to the guidance read, which is not a usable reply. */
    serve(snapshot({ rows: [], woundDownRows: [WD_USD], spvTotal: 0, fundTotal: 0 }));
    renderPage();
    await loaded();
    await waitFor(() => expect(apiRequestMock.mock.calls.some((c) => String(c[1]).startsWith("/api/guidance?"))).toBe(true));
    const guidanceCall = apiRequestMock.mock.calls.find((c) => String(c[1]).startsWith("/api/guidance?"));
    expect(String(guidanceCall?.[1])).toContain("audience=partner");
    for (const key of ["heading", "explainer"]) {
      expect(screen.getByText(SEED(key).title as string), `${key} title`).toBeTruthy();
      expect(screen.getByText(SEED(key).body), `${key} body`).toBeTruthy();
    }
    expect(text(screen.getByTestId("kpi-wd-ccy-USD"))).toContain(SEED("vehicles_label").body);
    expect(text(screen.getByTestId("kpi-wd-ccy-USD"))).toContain(SEED("committed_label").body);
    expect(text(screen.getByTestId("kpi-no-live-usd"))).toContain(SEED("no_live_usd").body);
    expect(document.body.textContent).not.toContain(GUIDANCE_UNAVAILABLE_TEXT);
  });

  it("an approved guidance record wins over the bundled text", async () => {
    const approved = {
      [`${K}heading`]: { title: "Approved heading", body: "Approved heading body." },
      [`${K}vehicles_label`]: { title: null, body: "approved count:" },
      [`${K}committed_label`]: { title: null, body: "approved amount:" },
      [`${K}explainer`]: { title: "Approved explainer", body: "Approved explainer body." },
      [`${K}no_live_usd`]: { title: "Approved no live", body: "Approved no live body." },
    };
    serve(snapshot({ rows: [], woundDownRows: [WD_USD], spvTotal: 0, fundTotal: 0 }), approved);
    renderPage();
    await loaded();
    await waitFor(() => expect(screen.getByText("Approved heading")).toBeTruthy());
    expect(screen.getByText("Approved heading body.")).toBeTruthy();
    expect(text(screen.getByTestId("kpi-wd-ccy-USD"))).toBe("USD · approved count: 17 · approved amount: USD 20,210,000.00");
    expect(screen.getByText("Approved explainer")).toBeTruthy();
    expect(screen.getByText("Approved explainer body.")).toBeTruthy();
    expect(text(screen.getByTestId("kpi-no-live-usd"))).toBe("Approved no live Approved no live body.");
  });
});
