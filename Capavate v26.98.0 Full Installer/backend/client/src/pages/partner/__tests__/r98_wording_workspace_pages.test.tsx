/**
 * Release 26.98.0 · the wording of seven pages of the partner workspace: Clients, a client's page, Pipeline,
 * Portfolio, Add Portfolio Company, SPV Templates and Team.
 *
 * The real pages are drawn. Every request goes through the real `apiRequest`, with `fetch` answering; nothing is
 * asked of a live server. The partner identity is set by hand. Every firm, company and person below is made up.
 *
 * The text read is answered in one of two ways: with approved records whose words differ from the copy that is
 * built into the program, or with a failure, so that the page shows that copy. Each of the thirteen lines of
 * these pages has one case, and each case is run both ways. A case states its words only after the request that
 * holds its line has ended, answered or failed; where the words are used by an action (the two notices and the
 * warning after a company is created), the case waits for that end before it confirms the action:
 *
 *   Clients                 the note shown when the stages cannot be read
 *   a client's page         the note shown when the stage cannot be read; the two sentences of the financials card
 *   Pipeline                the notice after a referral; the sentence under "SPVs"; the sentence of each of the two dialogs
 *   Portfolio               the heading of the reference column
 *   Add Portfolio Company   the warning when the invitation in the result is not the one reviewed; the words before the reference
 *   SPV Templates           the note under the currency of a new template
 *   Team                    the note above the list when earlier duplicate records exist
 */
import type { ReactElement, ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent, within, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerClients from "../PartnerClients";
import PartnerClientDetail from "../PartnerClientDetail";
import PartnerPipeline from "../PartnerPipeline";
import PartnerPortfolio from "../PartnerPortfolio";
import PartnerAddPortfolioCompany from "../PartnerAddPortfolioCompany";
import PartnerSpvTemplates from "../PartnerSpvTemplates";
import PartnerTeam from "../PartnerTeam";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";
import { interpolate } from "@/lib/guidance";
import { partyReferenceLabel } from "@/lib/partnerDisplay";

/* ── What is set by hand ───────────────────────────────────────────────────── */

const dial = vi.hoisted(() => ({ route: null as string | null }));
const toastMock = vi.hoisted(() => vi.fn());

/* One frozen answer: a new object on every call would run the effects of a page again and again. */
const ROLE = vi.hoisted(() =>
  Object.freeze({
    ready: true,
    error: null,
    unavailable: false,
    retry: () => undefined,
    identity: Object.freeze({
      partnerId: "p_r98_pages",
      tier: "builder",
      subRole: "managing_partner",
      identity: Object.freeze({ userId: "u_r98_pages", email: "person@example.com", name: "Northside Partners" }),
    }),
  }),
);
vi.mock("@/lib/partner/useRequirePartnerRole", async () => {
  const actual = await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>(
    "@/lib/partner/useRequirePartnerRole",
  );
  return { ...actual, useRequirePartnerRole: () => ROLE };
});

vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children?: ReactNode }) => <div data-testid="shell">{children}</div> };
});

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }), toast: toastMock }));
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));

vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useRoute: () => (dial.route ? [true, { id: dial.route }] : [false, null]),
    useLocation: () => ["/collective/partner", vi.fn()],
    useSearch: () => "",
    useRouter: () => ({}),
    Redirect: () => null,
    Link: ({ href, children, ...rest }: { href?: string; children?: ReactNode }) =>
      react.createElement("a", { href: href ?? "#", ...rest }, children),
  };
});

/* ── The words ─────────────────────────────────────────────────────────────── */

const P = "partner.workspace.";
const LINES = [
  "clients.stages_unavailable",
  "client.stage_unavailable",
  "client.cap_table_founder_only",
  "client.financials_none",
  "pipeline.referral_sent",
  "pipeline.spv_columns_note",
  "pipeline.promote_review_note",
  "pipeline.refer_review_note",
  "portfolio.col_reference",
  "add_company.recipient_warning",
  "add_company.company_reference",
  "templates.currency_start_note",
  "team.roster_note",
] as const;
type Line = (typeof LINES)[number];

/** The words of a line in the copy that is built into the program. */
const copyBody = (line: Line) => PARTNER_WAVE_H_SEED[`${P}${line}`].body;
/** The words of an approved record in this file: never those of the copy. The warning keeps its four names. */
const recordBody = (line: Line) =>
  line === "add_company.recipient_warning"
    ? "Record of the warning: reviewed {reviewedEmail} as {reviewedName}; recorded {recordedEmail} as {recordedName}."
    : `Record of ${line}.`;

type Source = "record" | "copy";
const SOURCES: Source[] = ["record", "copy"];
let source: Source = "copy";
const wordsOf = (line: Line) => (source === "record" ? recordBody(line) : copyBody(line));

/* ── The transport ─────────────────────────────────────────────────────────── */

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
type Reply = (body: unknown) => Response | Promise<Response>;
let gets: Record<string, Reply> = {};
let posts: Record<string, Reply> = {};
let sent: Array<{ url: string; body: unknown }> = [];
let guidanceUrls: string[] = [];

const COMPANY = "co_r98_pages_alpha";
const DEAL = "pd_r98_pages_deal";
const NEW_COMPANY = "co_r98_pages_new";

const CLIENT_ROWS = [
  { id: "attr_r98_pages", companyId: COMPANY, companyName: "Alpha Robotics", attributionSource: "referral", attributedAt: "2026-09-01T00:00:00.000Z", onboarding: { state: "pending" } },
];
const PORTFOLIO_ROWS = [
  { companyId: COMPANY, companyName: "Alpha Robotics", logoUrl: null, profile: null, updatedAt: "2026-10-01T00:00:00.000Z", onboarding: { state: "registered" } },
];
const PIPELINE = {
  pipeline: [
    { id: DEAL, dealName: "Northwind Robotics", stage: "invited", estCheckSizeMinor: null, currency: null, ownerUserId: "u_r98_pages", sector: "Robotics", companyId: "co_r98_pages_deal" },
  ],
  stages: [],
};
function member(userId: string, subRole: string) {
  return {
    id: `m_${userId}`, userId, subRole, status: "active", joinedAt: "2026-01-01T00:00:00.000Z", name: `Person ${userId}`,
    email: `${userId}@example.com`, mobile: null, contactEmail: null, positionNote: null, title: null,
  };
}
const TEAM = {
  members: [member("u_r98_pages", "managing_partner"), member("u_assoc", "associate")],
  invitations: [], seatLimit: 10, activeSeats: 2, pendingCount: 0, meta: { duplicateSeatCount: 2 },
};

function standardGets(): Record<string, Reply> {
  return {
    "/api/partner/me/clients": () => json(200, { clients: CLIENT_ROWS }),
    "/api/partner/me/client-crm-index": () => json(200, { stages: { [COMPANY]: "engaged" }, leads: {}, stagesAvailable: true }),
    "/api/partner/me/attributions/provenance": () => json(200, { attributions: [], ok: true }),
    "/api/partner/me/company-referrals": () => json(200, { codes: [], summary: { accepted: 0, pending: 0 }, referrals: [] }),
    "/api/partner/me/referral-help-requests": () => json(200, { requests: [] }),
    "/api/partner/me/team": () => json(200, TEAM),
    [`/api/partner/me/clients/${COMPANY}`]: () =>
      json(200, { ok: true, companyId: COMPANY, attribution: { attributionSource: "referral" }, snapshot: { sector: "Fintech", stage: "seed" } }),
    [`/api/partner/me/client-crm/${COMPANY}`]: () =>
      json(200, { ok: true, companyId: COMPANY, stage: "engaged", leadUserId: null, activity: [], stagesAvailable: true }),
    [`/api/partner/me/crm-client-scope/by-company/${COMPANY}`]: () => json(200, { ok: true, companyId: COMPANY, scopes: [], availableContacts: [] }),
    "/api/partner/me/mfcrm/engagements": () => json(200, { engagements: [] }),
    "/api/partner/me/pipeline": () => json(200, PIPELINE),
    "/api/partner/me/promotions": () => json(200, { promotions: [] }),
    "/api/partner/me/spv": () => json(200, { spvs: [] }),
    "/api/partner/me/following": () => json(200, { following: [] }),
    "/api/partner/me/portfolio": () => json(200, { portfolio: PORTFOLIO_ROWS }),
    "/api/partner/me/spv-templates": () => json(200, { templates: [], countsByCurrency: [] }),
  };
}

function askedIn(url: string): string[] {
  return (new URL(url, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
}

beforeEach(() => {
  dial.route = null;
  toastMock.mockReset();
  gets = standardGets();
  posts = {};
  sent = [];
  guidanceUrls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    if (u.includes("/api/guidance")) {
      guidanceUrls.push(u);
      if (source === "copy") return json(503, { ok: false });
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of askedIn(u)) {
        const line = LINES.find((l) => `${P}${l}` === k);
        if (!line) { missing.push(k); continue; }
        records[k] = { title: null, body: recordBody(line), why: null, example: null, ruleReference: null, glossaryKeys: null, version: 2 };
      }
      return json(200, { ok: true, records, missing });
    }
    const path = u.split("?")[0];
    if (method !== "GET") {
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      sent.push({ url: path, body });
      const own = posts[path];
      return own ? own(body) : json(404, { error: "NOT_STUBBED" });
    }
    const own = gets[path];
    return own ? own(undefined) : json(200, {});
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

let client: QueryClient;
function draw(page: ReactElement) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
}
/** Waits until the request for stored lines that names this line has ended: answered when the records are served,
 *  failed when they are not. The end is read from the page's own store of requests, and one turn of the timer
 *  is then given, so that what the page draws after that end is on the screen before anything is stated. */
async function lineReadEnded(line: Line) {
  const key = `${P}${line}`;
  const ended = source === "record" ? "success" : "error";
  await waitFor(() => {
    const requests = client.getQueryCache().findAll().filter((q) => JSON.stringify(q.queryKey).includes(`"${key}"`));
    expect(requests.length, key).toBeGreaterThan(0);
    for (const q of requests) expect(q.state.status, key).toBe(ended);
  });
  await act(async () => {
    await new Promise((turn) => setTimeout(turn, 0));
  });
}
/** True once the page has asked the text store for this line. */
const asked = (line: Line) => guidanceUrls.some((u) => askedIn(u).includes(`${P}${line}`));
/** The words under an element, with runs of space made one. */
const textOf = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
/** The sentence a dialog is described by. */
function sentenceOf(dialogTestId: string): string {
  const dialog = screen.getByTestId(dialogTestId);
  const id = dialog.getAttribute("aria-describedby");
  expect(id, `the dialog ${dialogTestId} names the element that describes it`).toBeTruthy();
  return textOf(document.getElementById(id as string));
}

/* ── Add Portfolio Company: the form, filled the way a person fills it ─────── */

const REVIEWED_EMAIL = "founder@example.com";
function fillAndCreate(founderName: string) {
  const set = (id: string, value: string) => fireEvent.change(screen.getByTestId(`apc-${id}`), { target: { value } });
  set("company-name", "Larkfield Systems");
  set("founder-email", REVIEWED_EMAIL);
  set("founder-name", founderName);
  set("authority-name", "Northside Partners");
  fireEvent.click(screen.getByTestId("apc-create-btn"));
}
const invite = (email: string, name: string | null) => ({
  id: "fti_r98_pages", email, name, status: "pending", claimUrl: "https://example.test/auth/redeem?token=one-time",
  handoff: { mode: "smtp", result: "accepted" },
});
async function createCompany(founderName: string, founderInvite: unknown) {
  posts["/api/partner/me/portfolio-companies"] = () =>
    json(201, { ok: true, companyId: NEW_COMPANY, attributedPartnerId: "p_r98_pages", founderInvite });
  draw(<PartnerAddPortfolioCompany />);
  await waitFor(() => expect(asked("add_company.recipient_warning")).toBe(true));
  /* Both lines of this page are read before the company is created, so the warning held after the creation
     is made from words that were already answered or already refused. */
  await lineReadEnded("add_company.recipient_warning");
  await lineReadEnded("add_company.company_reference");
  /* The page reviews only once it has read the firm's referral offer. */
  await waitFor(() => {
    fillAndCreate(founderName);
    expect(screen.getByTestId("apc-confirm-create")).toBeTruthy();
  });
  fireEvent.click(screen.getByTestId("apc-confirm-create"));
  await waitFor(() => expect(screen.getByTestId("apc-company-id")).toBeTruthy());
}

/* ── The cases ─────────────────────────────────────────────────────────────── */

describe.each(SOURCES)("the lines of seven workspace pages, read from the %s", (from) => {
  beforeEach(() => { source = from; });

  it("Clients: the note shown when the stages cannot be read", async () => {
    gets["/api/partner/me/client-crm-index"] = () => json(200, { stages: {}, leads: {}, stagesAvailable: false });
    draw(<PartnerClients />);
    await lineReadEnded("clients.stages_unavailable");
    await waitFor(() => expect(textOf(screen.getByTestId("clients-stage-read-failed"))).toBe(wordsOf("clients.stages_unavailable")));
  });

  it("a client's page: the note shown when the stage cannot be read", async () => {
    dial.route = COMPANY;
    gets[`/api/partner/me/client-crm/${COMPANY}`] = () =>
      json(200, { ok: true, companyId: COMPANY, stage: null, leadUserId: null, activity: [], stagesAvailable: false });
    draw(<PartnerClientDetail />);
    await lineReadEnded("client.stage_unavailable");
    await waitFor(() => expect(textOf(screen.getByTestId("client-crm-stage-unavailable"))).toBe(wordsOf("client.stage_unavailable")));
  });

  it("a client's page: under the figures of the financials card, who can edit the cap table", async () => {
    dial.route = COMPANY;
    gets[`/api/partner/me/clients/${COMPANY}`] = () =>
      json(200, { ok: true, companyId: COMPANY, attribution: { attributionSource: "referral" }, snapshot: { sector: "Fintech", stage: "seed", valuationMinor: 500_000_000 } });
    draw(<PartnerClientDetail />);
    await lineReadEnded("client.cap_table_founder_only");
    await waitFor(() => {
      const rows = Array.from(screen.getByTestId("client-captable-data").children);
      expect(textOf(rows[rows.length - 1])).toBe(wordsOf("client.cap_table_founder_only"));
    });
  });

  it("a client's page: the financials card when the page has no figure to show", async () => {
    dial.route = COMPANY;
    draw(<PartnerClientDetail />);
    await lineReadEnded("client.financials_none");
    await waitFor(() => expect(textOf(screen.getByTestId("client-captable-empty"))).toBe(wordsOf("client.financials_none")));
  });

  it("Pipeline: the notice after a referral to Capavate", async () => {
    posts[`/api/partner/me/pipeline/${DEAL}/refer-to-capavate`] = () => json(201, { promotion: { id: "promo_r98_pages", status: "pending_capavate_review" } });
    draw(<PartnerPipeline />);
    await waitFor(() => expect(screen.getByTestId(`refer-btn-${DEAL}`)).toBeTruthy());
    await waitFor(() => expect(asked("pipeline.referral_sent")).toBe(true));
    /* The notice is made when the referral is confirmed: the line is read before that. */
    await lineReadEnded("pipeline.referral_sent");
    fireEvent.click(screen.getByTestId(`refer-btn-${DEAL}`));
    await waitFor(() => expect(screen.getByTestId("refer-confirm")).toBeTruthy());
    if (source === "record") await waitFor(() => expect(sentenceOf("refer-modal")).toBe(recordBody("pipeline.refer_review_note")));
    fireEvent.click(screen.getByTestId("refer-confirm"));
    await waitFor(() => expect(toastMock).toHaveBeenCalled());
    expect(toastMock.mock.calls.map((c) => c[0])).toEqual([{ title: "Referred to Capavate", description: wordsOf("pipeline.referral_sent") }]);
  });

  it('Pipeline: the sentence under "SPVs"', async () => {
    draw(<PartnerPipeline />);
    await lineReadEnded("pipeline.spv_columns_note");
    await waitFor(() => {
      const section = screen.getByTestId("category-spvs");
      expect(within(section).getByRole("heading", { name: "SPVs" })).toBeTruthy();
      expect(textOf(section.querySelector("p"))).toBe(wordsOf("pipeline.spv_columns_note"));
    });
  });

  it("Pipeline: the sentence of the dialog that sends a deal to the Collective Deal Room", async () => {
    draw(<PartnerPipeline />);
    await waitFor(() => expect(screen.getByTestId(`publish-collective-btn-${DEAL}`)).toBeTruthy());
    fireEvent.click(screen.getByTestId(`publish-collective-btn-${DEAL}`));
    await waitFor(() => expect(screen.getByTestId("promote-modal")).toBeTruthy());
    await lineReadEnded("pipeline.promote_review_note");
    await waitFor(() => expect(sentenceOf("promote-modal")).toBe(wordsOf("pipeline.promote_review_note")));
  });

  it("Pipeline: the sentence of the dialog that refers a deal to Capavate", async () => {
    draw(<PartnerPipeline />);
    await waitFor(() => expect(screen.getByTestId(`refer-btn-${DEAL}`)).toBeTruthy());
    fireEvent.click(screen.getByTestId(`refer-btn-${DEAL}`));
    await waitFor(() => expect(screen.getByTestId("refer-modal")).toBeTruthy());
    await lineReadEnded("pipeline.refer_review_note");
    await waitFor(() => expect(sentenceOf("refer-modal")).toBe(wordsOf("pipeline.refer_review_note")));
  });

  it("Portfolio: the heading of the reference column", async () => {
    draw(<PartnerPortfolio />);
    await lineReadEnded("portfolio.col_reference");
    await waitFor(() => {
      const headings = within(screen.getByTestId("portfolio-table")).getAllByRole("columnheader").map(textOf);
      expect(headings).toEqual(["Company", wordsOf("portfolio.col_reference"), "Last updated", "Profile", "Registration"]);
    });
  });

  it("Add Portfolio Company: the warning names what was reviewed and what the result shows", async () => {
    await createCompany("Jane Founder", invite("other@example.com", "Jo Other"));
    const filled = interpolate(wordsOf("add_company.recipient_warning"), {
      reviewedEmail: REVIEWED_EMAIL, reviewedName: "Jane Founder", recordedEmail: "other@example.com", recordedName: "Jo Other",
    });
    /* The four values stand in the sentence, so each was passed under the name the line holds it by. */
    expect(filled).not.toMatch(/[{}]/);
    for (const value of [REVIEWED_EMAIL, "Jane Founder", "other@example.com", "Jo Other"]) expect(filled).toContain(value);
    await waitFor(() => expect(screen.getAllByRole("alert").map(textOf)).toContain(filled));
    expect(toastMock.mock.calls.map((c) => c[0])).toEqual([
      { variant: "destructive", title: "Company saved; invitation needs review", description: filled },
    ]);
    expect(screen.queryByTestId("apc-claim-link")).toBeNull();
  });

  it("Add Portfolio Company: the warning says so when a name or a recipient is missing", async () => {
    await createCompany("", null);
    const filled = interpolate(wordsOf("add_company.recipient_warning"), {
      reviewedEmail: REVIEWED_EMAIL, reviewedName: "name not provided", recordedEmail: "no recipient", recordedName: "name not provided",
    });
    expect(filled).not.toMatch(/[{}]/);
    await waitFor(() => expect(screen.getAllByRole("alert").map(textOf)).toContain(filled));
    expect(toastMock.mock.calls[0][0].description).toBe(filled);
  });

  it("Add Portfolio Company: the words before the company's reference", async () => {
    await createCompany("Jane Founder", invite(REVIEWED_EMAIL, "Jane Founder"));
    expect(textOf(screen.getByTestId("apc-company-id"))).toBe(`${wordsOf("add_company.company_reference")} ${partyReferenceLabel(NEW_COMPANY)}`);
  });

  it("SPV Templates: the note under the currency of a new template", async () => {
    draw(<PartnerSpvTemplates />);
    await waitFor(() => expect(screen.getByTestId("button-new-spv-template")).toBeTruthy());
    fireEvent.click(screen.getByTestId("button-new-spv-template"));
    await lineReadEnded("templates.currency_start_note");
    await waitFor(() => expect(textOf(screen.getByTestId("template-currency-origin-note"))).toBe(wordsOf("templates.currency_start_note")));
  });

  it("Team: the note above the list when earlier duplicate records exist", async () => {
    draw(<PartnerTeam />);
    await lineReadEnded("team.roster_note");
    await waitFor(() => expect(textOf(screen.getByTestId("duplicate-seat-warning"))).toBe(wordsOf("team.roster_note")));
  });
});

describe("the two sources differ, so a case that passes both ways has read both", () => {
  it("no record in this file has the words of the copy", () => {
    for (const line of LINES) expect(recordBody(line), line).not.toBe(copyBody(line));
  });
});
