/**
 * Release 26.96.0 · the partner Dashboard: the welcome comes first, one line says where to start, and the failed
 * and empty states are reworded (build document 3.1, 3.2, 3.3 and the order rule of 9.5).
 *
 * The real `PartnerDashboard` is rendered with its two real referral boxes. Only the transport is stubbed, and the
 * three neighbouring panels that have their own reads are replaced by empty elements, as the existing dashboard
 * tests do. Expected words are read from the bundled seed of the records, not typed here.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerDashboard from "../PartnerDashboard";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";

const H = vi.hoisted(() => ({ role: {} as Record<string, unknown> }));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));
vi.mock("@/lib/partner/useRequirePartnerRole", async () => {
  const actual = await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>(
    "@/lib/partner/useRequirePartnerRole",
  );
  return { ...actual, useRequirePartnerRole: () => H.role };
});
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>(
    "@/components/partner/PartnerShell",
  );
  return {
    ...actual,
    PartnerShell: ({ children }: { children: ReactNode }) => <div data-testid="shell-body">{children}</div>,
  };
});
vi.mock("@/components/comms/MessagesWidget", () => ({ MessagesWidget: () => <div /> }));
vi.mock("@/components/comms/PostsFeed", () => ({ PostsFeed: () => <div /> }));
vi.mock("@/components/collective/widgets/VentureMarketsCard", () => ({ VentureMarketsCard: () => <div /> }));

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

/* ── The records this page reads in this release ───────────────────────────── */

const P = "partner.workspace.";
const KEYS = [
  `${P}dashboard.start_here`,
  `${P}dashboard.start_here_link`,
  `${P}dashboard.load_failed`,
  `${P}dashboard.empty`,
] as const;
const seed = (suffix: string) => PARTNER_WAVE_F_SEED[`${P}${suffix}`];
const isThisWave = (key: string) => Object.prototype.hasOwnProperty.call(PARTNER_WAVE_F_SEED, key);

/** A record for every key, in words that differ from the bundled ones. */
const RECORDS: Record<string, { title: string; body: string }> = Object.fromEntries(
  KEYS.map((k) => [k, { title: `Record title of ${k}`, body: `Record body of ${k}` }]),
);

const OLD_FAILED = "Could not load dashboard. Please refresh and try again.";
const OLD_EMPTY_TITLE = "Your portfolio is just getting started";
const OLD_EMPTY_BODY_START = "Add your first attributed company to begin.";
const OLD_EMPTY_BODY_END = "or sign companies up with your referral code.";

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

const IDENTITY = {
  partnerId: "ac_consortium_partner_ux96",
  tier: "gold",
  subRole: "managing_partner",
  identity: { userId: "u_ux96", email: "partner@example.com", name: "UX96 Partner" },
};
const READY = { ready: true, error: null, unavailable: false, retry: () => undefined, identity: IDENTITY };
const PENDING = { ready: false, error: null, unavailable: false, retry: () => undefined, identity: null };
const REFUSED = { ready: true, error: "PARTNER_NOT_FOUND", unavailable: false, retry: () => undefined, identity: null };

function snapshot(opts: { empty: boolean; companies?: number; byStage?: Record<string, number> }) {
  return {
    portfolio: {
      attributedCompanies: opts.companies ?? 0,
      totalSpvCommittedMinor: 0,
      totalFundCommittedMinor: 0,
      committedFigureSource: "canonical_spv_engine",
      capitalByCurrency: { rows: [], vehiclesWithoutCurrency: 0, unavailable: false },
    },
    pipeline: { byStage: opts.byStage ?? {}, topDeals: [] },
    recentActivity: [],
    team: { activeSeats: 1, pendingInvitations: 0, seatLimit: 10 },
    empty: opts.empty,
  };
}
const LOADED = snapshot({ empty: false, companies: 1 });
const EMPTY = snapshot({ empty: true });
const PLAN = { partnerId: IDENTITY.partnerId, tier: "gold", effectivePlan: null, commissionPct: null, effectivePlanError: null };

type Branch = "failed" | "loading" | "empty" | "loaded";
let guidanceKeysRequested: string[] = [];
let urlsRequested: string[] = [];

function serve(opts: { dashboard: Branch | ReturnType<typeof snapshot>; records?: Record<string, { title: string; body: string }> }) {
  apiRequestMock.mockImplementation(async (_m: string, url: string) => {
    urlsRequested.push(url);
    if (url === "/api/feature-flags") return jsonResponse({ PARTNER_WORKSPACE_ENABLED: true, COLLECTIVE_ADMIN_APPROVAL_ENABLED: true });
    if (url === "/api/partner/me") return jsonResponse(PLAN);
    if (url === "/api/partner/me/company-referrals") {
      return jsonResponse({ codes: [], summary: { accepted: 0, pending: 0 }, referrals: [] });
    }
    if (url === "/api/partner/me/referral-help-requests") return jsonResponse({ requests: [] });
    if (url === "/api/partner/me/dashboard") {
      if (opts.dashboard === "failed") throw new Error("HTTP_500");
      if (opts.dashboard === "loading") return new Promise<Response>(() => undefined);
      if (opts.dashboard === "empty") return jsonResponse(EMPTY);
      if (opts.dashboard === "loaded") return jsonResponse(LOADED);
      return jsonResponse(opts.dashboard);
    }
    if (url.startsWith("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      guidanceKeysRequested.push(...keys);
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = opts.records?.[k];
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
  return render(
    <QueryClientProvider client={qc}>
      <PartnerDashboard />
    </QueryClientProvider>,
  );
}

/** Waits until the page has reached the named data branch and both referral boxes have their replies. */
async function settled(branch: Branch) {
  await screen.findByText("No requests in this view.");
  await screen.findByText(/^Referral history/);
  if (branch === "failed") await screen.findByTestId("dashboard-error");
  if (branch === "loading") await screen.findByTestId("dashboard-loading");
  if (branch === "empty") await screen.findByTestId("card-team");
  if (branch === "loaded") await screen.findByTestId("card-portfolio");
}

const isBefore = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
const pageText = () => document.body.textContent ?? "";
const BRANCHES: Branch[] = ["failed", "loading", "empty", "loaded"];

beforeEach(() => {
  apiRequestMock.mockReset();
  guidanceKeysRequested = [];
  urlsRequested = [];
  H.role = READY;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("3.1 the welcome comes first", () => {
  for (const branch of BRANCHES) {
    it(`${branch}: the band is the first child of the page body, before the two referral boxes, which keep their order`, async () => {
      serve({ dashboard: branch });
      renderPage();
      await settled(branch);
      const band = screen.getByTestId("partner-welcome-band");
      const referrals = screen.getByTestId("partner-company-referrals");
      const requests = screen.getByTestId("partner-referral-help-queue");
      expect(screen.getByTestId("shell-body").firstElementChild).toBe(band);
      expect(isBefore(band, referrals)).toBe(true);
      expect(isBefore(referrals, requests)).toBe(true);
      /* The band holds what it held: the eyebrow, the greeting and the welcome sentence, in that order. */
      const ids = Array.from(band.children).map((c) => c.getAttribute("data-testid"));
      expect(ids).toEqual(["welcome-eyebrow", "welcome-title", "welcome-lede", "dashboard-start-here"]);
      expect(screen.getByTestId("welcome-partner-name").textContent).toBe("UX96 Partner");
      expect(screen.getByTestId("welcome-lede").textContent).toContain("Everything your firm runs on Capavate, in one place");
    });
  }

  it("the data branch is drawn after the two boxes, as before", async () => {
    serve({ dashboard: "failed" });
    renderPage();
    await settled("failed");
    expect(isBefore(screen.getByTestId("partner-referral-help-queue"), screen.getByTestId("dashboard-error"))).toBe(true);
  });
});

describe("3.2 one line that says where to start", () => {
  for (const branch of BRANCHES) {
    it(`${branch}: the line and its link are the last child of the band, and the link opens the checklist`, async () => {
      serve({ dashboard: branch });
      renderPage();
      await settled(branch);
      const band = screen.getByTestId("partner-welcome-band");
      const line = screen.getByTestId("dashboard-start-here");
      expect(band.lastElementChild).toBe(line);
      expect(line.className).toBe(screen.getByTestId("welcome-lede").className);
      const link = screen.getByTestId("dashboard-start-here-link");
      expect(line.contains(link)).toBe(true);
      expect(link.tagName).toBe("A");
      expect(link.getAttribute("href")).toBe("/collective/partner/onboarding");
      expect(link.textContent).toBe(seed("dashboard.start_here_link").body);
      expect(line.textContent).toBe(`${seed("dashboard.start_here").body} ${seed("dashboard.start_here_link").body}`);
    });
  }
});

describe("3.3 the failed and empty states", () => {
  it("failed: the new sentence, in the same element, and the old one is gone", async () => {
    serve({ dashboard: "failed" });
    renderPage();
    await settled("failed");
    expect(screen.getByTestId("dashboard-error").textContent).toBe(seed("dashboard.load_failed").body);
    expect(pageText()).not.toContain(OLD_FAILED);
    expect(screen.queryByTestId("dashboard-loading")).toBeNull();
  });

  it("loading: the loading line is as it was, and neither state's words are shown", async () => {
    serve({ dashboard: "loading" });
    renderPage();
    await settled("loading");
    expect(screen.getByTestId("dashboard-loading").textContent).toBe("Loading…");
    expect(screen.queryByTestId("dashboard-error")).toBeNull();
    expect(pageText()).not.toContain(seed("dashboard.load_failed").body);
    expect(pageText()).not.toContain(seed("dashboard.empty").body);
  });

  it("empty: the new title and explanation, the old ones are gone, and the two boxes are left out", async () => {
    serve({ dashboard: "empty" });
    renderPage();
    await settled("empty");
    expect(screen.getByText(seed("dashboard.empty").title as string)).toBeTruthy();
    expect(screen.getByText(seed("dashboard.empty").body)).toBeTruthy();
    expect(pageText()).not.toContain(OLD_EMPTY_TITLE);
    expect(pageText()).not.toContain(OLD_EMPTY_BODY_START);
    /* The referral box above has its own sentence about a referral code; the old empty state's clause is what went. */
    expect(pageText()).not.toContain(OLD_EMPTY_BODY_END);
    expect(screen.queryByTestId("card-portfolio")).toBeNull();
    expect(screen.queryByTestId("card-pipeline")).toBeNull();
  });

  it("a firm with one attributed company and no card sees the Portfolio and Pipeline boxes, and no empty state", async () => {
    serve({ dashboard: snapshot({ empty: false, companies: 1, byStage: {} }) });
    renderPage();
    await settled("loaded");
    expect(screen.getByTestId("card-portfolio")).toBeTruthy();
    expect(screen.getByTestId("card-pipeline")).toBeTruthy();
    expect(screen.getByTestId("kpi-companies").textContent).toBe("1");
    expect(pageText()).not.toContain(seed("dashboard.empty").body);
  });

  it("a firm with one pipeline card and no attributed company sees the same two boxes, and no empty state", async () => {
    serve({ dashboard: snapshot({ empty: false, companies: 0, byStage: { sourced: 1 } }) });
    renderPage();
    await settled("loaded");
    expect(screen.getByTestId("card-portfolio")).toBeTruthy();
    expect(screen.getByTestId("card-pipeline")).toBeTruthy();
    expect(screen.getByTestId("kpi-companies").textContent).toBe("0");
    expect(pageText()).not.toContain(seed("dashboard.empty").body);
  });
});

describe("the records: what the page requests is what it draws", () => {
  it("the keys of this release that the page requests are exactly the four it draws, each shown from its record", async () => {
    const drawn = new Set<string>();
    const requested = new Set<string>();
    for (const branch of BRANCHES) {
      guidanceKeysRequested = [];
      serve({ dashboard: branch, records: RECORDS });
      renderPage();
      await settled(branch);
      await waitFor(() => expect(pageText()).toContain(RECORDS[`${P}dashboard.start_here`].body));
      for (const k of guidanceKeysRequested.filter(isThisWave)) requested.add(k);
      const text = pageText();
      for (const k of KEYS) {
        /* The start line, its link and the failed line print a record's body; the empty state prints both parts. */
        const parts = k === `${P}dashboard.empty` ? [RECORDS[k].title, RECORDS[k].body] : [RECORDS[k].body];
        if (parts.every((p) => text.includes(p))) drawn.add(k);
      }
      /* A record's words win over the bundled ones wherever the line is drawn. */
      expect(screen.getByTestId("dashboard-start-here").textContent).toBe(
        `${RECORDS[`${P}dashboard.start_here`].body} ${RECORDS[`${P}dashboard.start_here_link`].body}`,
      );
      expect(text).not.toContain(seed("dashboard.start_here").body);
      if (branch === "failed") expect(screen.getByTestId("dashboard-error").textContent).toBe(RECORDS[`${P}dashboard.load_failed`].body);
      cleanup();
    }
    expect(Array.from(requested).sort()).toEqual([...KEYS].sort());
    expect(Array.from(drawn).sort()).toEqual([...KEYS].sort());
  });

  it("the page still requests the wound-down records of the first part of the release", async () => {
    serve({ dashboard: "loaded" });
    renderPage();
    await settled("loaded");
    expect(guidanceKeysRequested.some((k) => k.startsWith(`${P}dashboard.wound_down.`))).toBe(true);
  });

  it("while the identity is pending, no key of this release is requested", async () => {
    H.role = PENDING;
    serve({ dashboard: "loaded", records: RECORDS });
    renderPage();
    await waitFor(() => expect(urlsRequested).toContain("/api/feature-flags"));
    await waitFor(() => expect(guidanceKeysRequested.length).toBeGreaterThan(0));
    expect(guidanceKeysRequested.filter(isThisWave)).toEqual([]);
    expect(screen.queryByTestId("partner-welcome-band")).toBeNull();
  });

  it("after the identity is refused, no key of this release is requested", async () => {
    H.role = REFUSED;
    serve({ dashboard: "loaded", records: RECORDS });
    renderPage();
    await waitFor(() => expect(urlsRequested).toContain("/api/feature-flags"));
    await waitFor(() => expect(guidanceKeysRequested.length).toBeGreaterThan(0));
    expect(guidanceKeysRequested.filter(isThisWave)).toEqual([]);
    expect(screen.queryByTestId("partner-welcome-band")).toBeNull();
  });
});
