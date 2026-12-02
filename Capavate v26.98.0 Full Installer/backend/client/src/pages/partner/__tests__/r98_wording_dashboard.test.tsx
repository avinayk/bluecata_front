/**
 * Release 26.98.0 · the wording of the partner Dashboard.
 *
 * The real `PartnerDashboard` is drawn. Only the transport is stood in for, and the neighbouring panels that have
 * their own reads are replaced by empty elements, as the other tests of this page do. Nothing is asked of a live
 * server. Every firm and person below is made up.
 *
 * The text read is answered in one of two ways: with approved records whose words differ from the copy that is
 * built into the program, or with a failure, so that the page shows that copy. The access card is drawn a third
 * time with the partner identity not yet known, when the page asks for no line at all.
 *
 *   1. the access card: the stored sentence, and under it the mail link
 *   2. the two notes on currencies, the quota note and the words shown where the arrangement holds no revenue share
 *   3. the plan card shows the stored line when no commission rate is set for the tier
 *   4. for any other reason the plan card shows the server's own sentence, as before
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, within, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerDashboard from "../PartnerDashboard";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";
import { PARTNER_BILLING_WAVE_H_SEED } from "@/lib/partnerBillingCopy.waveH.generated";

const dial = vi.hoisted(() => ({ known: true }));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));

vi.mock("@/lib/partner/useRequirePartnerRole", async () => {
  const actual = await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>(
    "@/lib/partner/useRequirePartnerRole",
  );
  return {
    ...actual,
    useRequirePartnerRole: () =>
      dial.known
        ? {
            ready: true,
            error: null,
            identity: {
              partnerId: "ac_consortium_partner_r98_wording",
              tier: "gold",
              subRole: "managing_partner",
              identity: { userId: "u_r98_wording", email: "person@example.com", name: "Northside Partners" },
            },
          }
        : { ready: false, error: null, identity: null },
  };
});

vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>(
    "@/components/partner/PartnerShell",
  );
  return { ...actual, PartnerShell: ({ children }: { children: ReactNode }) => <div>{children}</div> };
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

/* ── The words ─────────────────────────────────────────────────────────────── */

const P = "partner.workspace.dashboard.";
const LINES = ["access_by_invitation", "currency_scope", "currency_breakdown_unavailable", "quota_reached", "revshare_not_included"] as const;
type Line = (typeof LINES)[number];
const RATE_KEY = "partner.billing.commission_rate_unresolved";
const RATE_CODE = "PARTNER_COMMISSION_RATE_UNRESOLVED";

/** The words of a line in the copy that is built into the program. */
const copyBody = (line: Line) => PARTNER_WAVE_H_SEED[`${P}${line}`].body;
const RATE_COPY = PARTNER_BILLING_WAVE_H_SEED[RATE_KEY].body;
/** The words of an approved record in this file: never those of the copy. */
const recordBody = (line: Line) => `Record of ${line}.`;
const RATE_RECORD = "Record of the line shown when no commission rate is set.";
const RECORDS: Record<string, { title: string | null; body: string }> = {
  ...Object.fromEntries(LINES.map((l) => [`${P}${l}`, { title: null, body: recordBody(l) }])),
  [RATE_KEY]: { title: null, body: RATE_RECORD },
};

type Source = "record" | "copy";
const SOURCES: Source[] = ["record", "copy"];
const wordsOf = (source: Source, line: Line) => (source === "record" ? recordBody(line) : copyBody(line));

/** The sentence the server sends today with the commission-rate code: it names a menu path, an address and the tier. */
const SERVER_OLD_SENTENCE =
  "No commission rate is configured for tier 'tier_gold_2026'. An administrator must set one in Admin → Fees & Billing " +
  "→ Commission Rates (PUT /api/admin/partner-commission-rates/tier_gold_2026) before commission figures can be shown.";
const OTHER_SENTENCE = "The plan for this tier could not be read. Nothing has been charged.";

/* ── The answers ───────────────────────────────────────────────────────────── */

const SNAPSHOT = {
  portfolio: {
    attributedCompanies: 2,
    totalSpvCommittedMinor: 50_000_000,
    totalFundCommittedMinor: 25_000_000,
    committedFigureSource: "canonical_spv_engine",
    capitalByCurrency: { rows: [], vehiclesWithoutCurrency: 0, unavailable: true },
  },
  pipeline: { byStage: {}, topDeals: [] },
  recentActivity: [],
  team: { activeSeats: 1, pendingInvitations: 0, seatLimit: 10 },
  empty: false,
};

const PLAN = {
  effectivePrice: { amountMinor: 240_000, currency: "USD", source: "tier", billingPeriod: "annual" },
  advertisedPrice: null,
  commission: { rate: 0.1, via: "tier_default" },
  arrangement: { subscriptionModel: null, revShare: { enabled: false } },
  quotaProgress: { metric: "registrations", registeredThisPeriod: 5, threshold: 5, period: "month", enforcement: "report", met: true },
};
const ME_WITH_PLAN = { partnerId: "ac_consortium_partner_r98_wording", tier: "gold", effectivePlan: PLAN, commissionPct: 10, effectivePlanError: null };
const meRefused = (code: string, message: string) => ({
  partnerId: "ac_consortium_partner_r98_wording", tier: "gold", effectivePlan: null, commissionPct: null,
  effectivePlanError: { code, tier: "gold", message },
});

let source: Source = "copy";
let workspaceOpen = true;
let me: unknown = ME_WITH_PLAN;

function install() {
  apiRequestMock.mockImplementation(async (_m: string, url: string) => {
    if (url === "/api/feature-flags") return jsonResponse({ PARTNER_WORKSPACE_ENABLED: workspaceOpen, COLLECTIVE_ADMIN_APPROVAL_ENABLED: true });
    if (url === "/api/partner/me/dashboard") return jsonResponse(SNAPSHOT);
    if (url === "/api/partner/me") return jsonResponse(me);
    if (url.startsWith("/api/guidance?")) {
      if (source === "copy") throw new Error("503: the text could not be read");
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = RECORDS[k];
        if (g) records[k] = { body: g.body, title: g.title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    }
    return jsonResponse({});
  });
}

const keysAsked = () =>
  apiRequestMock.mock.calls
    .filter((c) => String(c[1]).startsWith("/api/guidance?"))
    .flatMap((c) => (new URLSearchParams(String(c[1]).slice(String(c[1]).indexOf("?") + 1)).get("keys") ?? "").split(","));

let client: QueryClient;
function draw() {
  install();
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><PartnerDashboard /></QueryClientProvider>);
}

/** Waits until the request for stored lines that names this key has ended: answered when the records are served,
 *  failed when they are not. The end is read from the page's own store of requests, and one turn of the timer
 *  is then given, so that what the page draws after that end is on the screen before anything is stated. */
async function lineReadEnded(key: string, from: Source) {
  const ended = from === "record" ? "success" : "error";
  await waitFor(() => {
    const requests = client.getQueryCache().findAll().filter((q) => JSON.stringify(q.queryKey).includes(`"${key}"`));
    expect(requests.length, key).toBeGreaterThan(0);
    for (const q of requests) expect(q.state.status, key).toBe(ended);
  });
  await act(async () => {
    await new Promise((turn) => setTimeout(turn, 0));
  });
}

/** Text with the formatter's no-break spaces read as ordinary spaces. */
const text = (el: Element | null) => (el?.textContent ?? "").replace(/[\u00a0\u202f]/g, " ");

beforeEach(() => {
  apiRequestMock.mockReset();
  dial.known = true;
  source = "copy";
  workspaceOpen = true;
  me = ME_WITH_PLAN;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The access card's two paragraphs, read when the card is on the screen. */
async function accessCard(sentence: string) {
  const card = await screen.findByTestId("partner-workspace-preview-banner");
  await waitFor(() => expect(text(card)).toContain(sentence));
  expect(within(card).getByText("Access to the Partner Workspace")).toBeTruthy();
  const paragraphs = Array.from(card.querySelectorAll("p"));
  expect(paragraphs).toHaveLength(2);
  /* The sentence, whole, with no link inside it. */
  expect(text(paragraphs[0])).toBe(sentence);
  expect(paragraphs[0].querySelector("a")).toBeNull();
  /* After it, on its own line, one link. */
  const links = Array.from(card.querySelectorAll("a"));
  expect(links).toHaveLength(1);
  expect(paragraphs[1].contains(links[0])).toBe(true);
  expect(text(paragraphs[1])).toBe("ops@capavate.com");
  expect(links[0].textContent).toBe("ops@capavate.com");
  expect(links[0].getAttribute("href")).toBe("mailto:ops@capavate.com");
  expect(text(card)).not.toContain("invite-only beta");
  return card;
}

describe("release 26.98.0 · the wording of the partner Dashboard", () => {
  it("the copy of each line differs from the record this file serves, so the two sources can be told apart", () => {
    for (const l of LINES) {
      expect(copyBody(l).length, l).toBeGreaterThan(0);
      expect(copyBody(l), l).not.toBe(recordBody(l));
    }
    expect(RATE_COPY).not.toBe(RATE_RECORD);
    expect(copyBody("access_by_invitation")).toContain("write to the address below");
    expect(copyBody("revshare_not_included")).toBe("Not included");
  });

  describe("1 · the access card", () => {
    it("shows the stored sentence and, after it and outside it, the mail link (from the record)", async () => {
      source = "record";
      workspaceOpen = false;
      draw();
      await lineReadEnded(`${P}access_by_invitation`, "record");
      await accessCard(recordBody("access_by_invitation"));
      expect(keysAsked()).toContain(`${P}access_by_invitation`);
    });

    it("shows the same from the copy when the text cannot be read", async () => {
      source = "copy";
      workspaceOpen = false;
      draw();
      await waitFor(() => expect(keysAsked()).toContain(`${P}access_by_invitation`));
      /* The read has failed by now: the words below are those the page shows after the failure, not before it. */
      await lineReadEnded(`${P}access_by_invitation`, "copy");
      await accessCard(copyBody("access_by_invitation"));
    });

    it("shows the same from the copy while the partner identity is not known, when the page asks for no line of its own", async () => {
      source = "record";
      workspaceOpen = false;
      dial.known = false;
      draw();
      await accessCard(copyBody("access_by_invitation"));
      for (const l of LINES) expect(keysAsked(), l).not.toContain(`${P}${l}`);
    });
  });

  for (const from of SOURCES) {
    it(`2 · the two notes on currencies, the quota note and the revenue share words are in their places (from the ${from})`, async () => {
      source = from;
      draw();
      const scope = await screen.findByTestId("kpi-currency-scope");
      /* The read of the page's lines has ended, answered or failed, before anything is stated. */
      await lineReadEnded(`${P}currency_scope`, from);
      await waitFor(() => expect(text(scope)).toBe(wordsOf(from, "currency_scope")));
      expect(text(screen.getByTestId("kpi-by-currency-unavailable"))).toBe(wordsOf(from, "currency_breakdown_unavailable"));
      const quota = await screen.findByTestId("quota-met-warning");
      expect(text(quota)).toBe(wordsOf(from, "quota_reached"));
      expect(text(screen.getByTestId("revshare-disabled"))).toBe(wordsOf(from, "revshare_not_included"));
      /* Each stays where it was: the notes in the capital card, the other two in the plan card. */
      expect(screen.getByTestId("plan-quota").contains(quota)).toBe(true);
      expect(screen.getByTestId("plan-revshare").contains(screen.getByTestId("revshare-disabled"))).toBe(true);
      expect(within(screen.getByTestId("plan-revshare")).getByText("Rev-share")).toBeTruthy();
      /* The older words are gone. */
      const page = text(document.body);
      for (const gone of ["stated failure", "exchange-rate source", "report-only", "Not enabled"]) expect(page, gone).not.toContain(gone);
    });

    it(`3 · the plan card shows the stored line when no commission rate is set for the tier (from the ${from})`, async () => {
      source = from;
      me = meRefused(RATE_CODE, SERVER_OLD_SENTENCE);
      draw();
      const reason = await screen.findByTestId("plan-unavailable-reason");
      const words = from === "record" ? RATE_RECORD : RATE_COPY;
      /* The read of the refusal line has ended, answered or failed, before anything is stated. */
      await lineReadEnded(RATE_KEY, from);
      await waitFor(() => expect(text(reason)).toBe(words));
      expect(reason.getAttribute("role")).toBe("alert");
      expect(keysAsked()).toContain(RATE_KEY);
      const card = screen.getByTestId("card-plan-unavailable");
      expect(card.contains(reason)).toBe(true);
      expect(within(card).getByText("Plan & quota unavailable")).toBeTruthy();
      expect(text(screen.getByTestId("plan-unavailable-tier"))).toContain("Tier on file");
      expect(text(card)).toContain("Tier on file");
      /* Nothing of the server's sentence is on the card. */
      expect(text(card)).not.toContain("Admin");
      expect(text(card)).not.toContain("/api/");
      expect(text(card)).not.toContain("tier_gold_2026");
      expect(text(document.body)).not.toContain(SERVER_OLD_SENTENCE);
      expect(screen.queryByTestId("card-plan")).toBeNull();
    });

    it(`4 · for another reason in the same field the plan card shows the server's own sentence (text read from the ${from})`, async () => {
      source = from;
      me = meRefused("PARTNER_TIER_PRICE_UNRESOLVED", OTHER_SENTENCE);
      draw();
      const reason = await screen.findByTestId("plan-unavailable-reason");
      await waitFor(() => expect(keysAsked()).toContain(RATE_KEY));
      /* The read of the refusal line itself has ended, answered or failed. Had the page put that line in the
         place of the sentence, it would be on the screen by now. */
      await lineReadEnded(RATE_KEY, from);
      expect(text(screen.getByTestId("plan-unavailable-reason"))).toBe(OTHER_SENTENCE);
      expect(text(reason)).toBe(OTHER_SENTENCE);
      expect(reason.getAttribute("role")).toBe("alert");
      expect(text(screen.getByTestId("plan-unavailable-tier"))).toContain("Tier on file");
      expect(text(document.body)).not.toContain(RATE_RECORD);
      expect(text(document.body)).not.toContain(RATE_COPY);
    });
  }
});
