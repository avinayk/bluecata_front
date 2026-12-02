/**
 * Release 26.96.0 · opening lines and corrected explanations on the company lists (build document 4.1, 4.2,
 * 4.5, 4.6, 4.7): Portfolio, Clients, Managed Founders, and the registration words on Relationship Map.
 *
 * The real pages are drawn. Every request goes through the real `apiRequest`, with `fetch` answering; nothing
 * is asked of a live server. The partner identity is the one thing set by hand, so that it can be pending,
 * refused, a managing partner or a viewer.
 *
 *   • each page shows its opening lines in the loaded, empty and failed states, for both roles
 *   • the keys a page requests are the keys it draws, and none is requested before the identity is known
 *   • an approved record whose words differ from the bundled ones is what the page shows
 *   • the Clients sentence about a client's page: what it promises (two sections once the client details have
 *     loaded) and what it does not (a stage, or a lead)
 */
import type { ReactElement, ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerPortfolio from "../PartnerPortfolio";
import PartnerClients from "../PartnerClients";
import PartnerClientDetail from "../PartnerClientDetail";
import PartnerRelationships from "../PartnerRelationships";
import PartnerManagedFounders from "../PartnerManagedFounders";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { PARTNER_STAGE_DIMENSIONS_NOTE } from "@shared/crmStages";

/* ── What is set by hand ───────────────────────────────────────────────────── */

type RoleMode = "managing_partner" | "viewer" | "pending" | "refused";
const dial = vi.hoisted(() => ({ role: "managing_partner" as string, route: null as string | null }));

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => {
    if (dial.role === "pending") return { ready: false, identity: null, error: null, unavailable: false, retry: () => undefined };
    if (dial.role === "refused") return { ready: false, identity: null, error: "PARTNER_NOT_FOUND", unavailable: false, retry: () => undefined };
    return {
      ready: true,
      error: null,
      unavailable: false,
      retry: () => undefined,
      identity: {
        partnerId: "p_ux96",
        tier: "builder",
        subRole: dial.role,
        identity: { userId: "u_ux96", email: "ux96@example.com", name: "UX96 Partner" },
      },
    };
  },
}));

vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children?: ReactNode }) => <div data-testid="shell">{children}</div> };
});

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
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

/* ── The transport ─────────────────────────────────────────────────────────── */

const F = "partner.workspace.";
const seedTitle = (k: string) => PARTNER_WAVE_F_SEED[F + k].title as string;
const seedBody = (k: string) => PARTNER_WAVE_F_SEED[F + k].body;
/** The words of an approved record in this test: never the bundled ones. */
const recordTitle = (k: string) => `Record title of ${k};`;
const recordBody = (k: string) => `Record body of ${k};`;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

type Reply = () => Response | Promise<Response>;
let guidanceMode: "approved" | "unavailable" = "unavailable";
let guidanceUrls: string[] = [];
let replies: Record<string, Reply> = {};

const COMPANY = "co_ux96_alpha";
const ENGAGEMENT = "mfe_ux96";
const PORTFOLIO_ROWS = [
  { companyId: COMPANY, companyName: "Alpha Robotics", logoUrl: null, profile: null, updatedAt: "2026-10-01T00:00:00.000Z", onboarding: { state: "registered" } },
  { companyId: "co_ux96_beta", companyName: "Beta Foods", logoUrl: null, profile: null, updatedAt: null, onboarding: { state: "pending" } },
  { companyId: "co_ux96_gamma", companyName: "Gamma Health", logoUrl: null, profile: null, updatedAt: null, onboarding: { state: "indeterminate" } },
];
/* A client with no lead assigned: the stage index holds its stage and no lead. */
const CLIENT_ROWS = [
  { id: "attr_ux96", companyId: COMPANY, companyName: "Alpha Robotics", attributionSource: "referral", attributedAt: "2026-09-01T00:00:00.000Z", onboarding: { state: "pending" } },
];
const ENGAGEMENT_ROW = {
  id: ENGAGEMENT, companyId: COMPANY, companyName: "Alpha Robotics", mode: "B", status: "ACTIVE",
  authorityArtifactRef: null, authorityExpiresAt: null, trialExpiresAt: null, chapterId: null, matterId: null,
  createdAt: "2026-08-01T00:00:00.000Z",
};
const RELATIONSHIPS = {
  relationships: [
    {
      id: "pcr_1", partnerId: "p_ux96", companyId: COMPANY, companyName: "Alpha Robotics",
      createdAt: "2026-08-01T00:00:00.000Z", updatedAt: "2026-08-02T00:00:00.000Z",
      activeSurfaces: ["clients"], pastSurfaces: [], presence: [],
    },
  ],
  breakdown: { mfc: 0, pipeline: 1, clients: 1, portfolio: 1 },
  surfaceLabels: { mfc: "Managed Founder CRM", pipeline: "Deal pipeline", clients: "Client (attributed)", portfolio: "Portfolio" },
};

function standardReplies(): Record<string, Reply> {
  return {
    "/api/partner/me/portfolio": () => json(200, { portfolio: PORTFOLIO_ROWS }),
    "/api/partner/me/clients": () => json(200, { clients: CLIENT_ROWS }),
    "/api/partner/me/client-crm-index": () => json(200, { stages: { [COMPANY]: "engaged" }, leads: {}, stagesAvailable: true }),
    "/api/partner/me/attributions/provenance": () => json(200, { attributions: [], ok: true }),
    "/api/partner/me/company-referrals": () => json(200, { codes: [], summary: { accepted: 0, pending: 0 }, referrals: [] }),
    "/api/partner/me/referral-help-requests": () => json(200, { requests: [] }),
    "/api/partner/me/relationships": () => json(200, RELATIONSHIPS),
    "/api/partner/me/team": () => json(200, { members: [{ userId: "u_lead", name: "Lee Lead", email: "lee@example.com" }] }),
    [`/api/partner/me/clients/${COMPANY}`]: () =>
      json(200, { ok: true, companyId: COMPANY, attribution: { attributionSource: "referral" }, snapshot: { sector: "Fintech", stage: "seed" } }),
    [`/api/partner/me/client-crm/${COMPANY}`]: () =>
      json(200, { ok: true, companyId: COMPANY, stage: "engaged", leadUserId: null, activity: [], stagesAvailable: true }),
    [`/api/partner/me/crm-client-scope/by-company/${COMPANY}`]: () => json(200, { ok: true, companyId: COMPANY, scopes: [], availableContacts: [] }),
    "/api/partner/me/mfcrm/capability": () =>
      json(200, { capability: { partnerId: "p_ux96", partnerType: "angel_network", classified: true, delegatedAgency: true, advisoryCoseat: true, sourcesCapital: true, updatedAt: "2026-08-01T00:00:00.000Z" } }),
    "/api/partner/me/mfcrm/dashboard": () =>
      json(200, { classified: true, partnerType: "angel_network", engagements: { total: 1, active: 1, modeA: 0, modeB: 1, lapsed: 0 }, openCrossoverFlags: 0, queuedPushes: 0 }),
    "/api/partner/me/mfcrm/engagements": () => json(200, { engagements: [ENGAGEMENT_ROW] }),
    [`/api/partner/me/mfcrm/engagements/${ENGAGEMENT}`]: () => json(200, { engagement: ENGAGEMENT_ROW, trial: null }),
    [`/api/partner/me/mfcrm/engagements/${ENGAGEMENT}/events`]: () => json(200, { events: [] }),
  };
}

beforeEach(() => {
  dial.role = "managing_partner";
  dial.route = null;
  guidanceMode = "unavailable";
  guidanceUrls = [];
  replies = standardReplies();
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const u = String(url);
    if (u.includes("/api/guidance")) {
      guidanceUrls.push(u);
      if (guidanceMode === "unavailable") return json(503, { ok: false });
      const records: Record<string, unknown> = {};
      for (const k of askedIn(u)) {
        if (!(k in PARTNER_WAVE_F_SEED)) continue;
        const s = k.slice(F.length);
        records[k] = { title: recordTitle(s), body: recordBody(s), why: null, example: null, ruleReference: null, glossaryKeys: null, version: 2 };
      }
      return json(200, { ok: true, records, missing: [] });
    }
    const path = u.split("?")[0];
    const own = replies[path];
    if (own) return own();
    if (path.startsWith("/api/partner/me/mfcrm/layers/")) return json(200, { layers: [] });
    if (path.startsWith("/api/partner/me/mfcrm/spv-on-behalf")) return json(200, { vehicles: [] });
    if (path.startsWith("/api/partner/me/mfcrm/handovers")) return json(200, { handovers: [] });
    return json(200, {});
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function askedIn(url: string): string[] {
  return (new URL(url, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
}
/** The keys of this wave that the page has requested so far, without the prefix, sorted. */
function waveKeysAsked(): string[] {
  const all = new Set<string>();
  for (const u of guidanceUrls) for (const k of askedIn(u)) if (k in PARTNER_WAVE_F_SEED) all.add(k.slice(F.length));
  return Array.from(all).sort();
}
/** The keys of this wave whose approved record is on the screen now (title or body), without the prefix. */
function waveKeysDrawn(into: Set<string>): Set<string> {
  const onScreen = document.body.textContent ?? "";
  for (const key of Object.keys(PARTNER_WAVE_F_SEED)) {
    const s = key.slice(F.length);
    if (onScreen.includes(recordBody(s)) || onScreen.includes(recordTitle(s))) into.add(s);
  }
  return into;
}

function draw(page: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{page}</QueryClientProvider>);
}
const failed: Reply = () => json(500, { error: "READ_FAILED" });
const text = (testid: string) => screen.getByTestId(testid).textContent;
const firstOfShell = () => screen.getByTestId("shell").firstElementChild?.getAttribute("data-testid");
/** The lines of a block, one per paragraph. */
const lines = (testid: string) => Array.from(screen.getByTestId(testid).querySelectorAll("p")).map((p) => p.textContent);
async function settled() {
  await new Promise((r) => setTimeout(r, 40));
}

/* The registration words as the build document gives them (6.5, row 49). */
const REGISTRATION_LINES = [
  "What Registration means",
  "Registered: Capavate has a founder's account on record for this company.",
  "Registration pending: an invitation for the company's owner is recorded as pending.",
  "Registration needs review: a founder's account has not been confirmed for this company here.",
];

const ROLES: RoleMode[] = ["managing_partner", "viewer"];

/* ── Portfolio ─────────────────────────────────────────────────────────────── */

describe("Portfolio", () => {
  const INTRO_TITLE = "Your portfolio";
  const INTRO_BODY =
    "This page lists companies your firm is connected to on Capavate. For example, a company can be connected through an attribution to your firm, a linked card on your pipeline, or a vehicle your firm sponsors that has not been archived and names the company as its target. The button on each row opens your firm's private profile of that company. New companies are added on the Add Portfolio Company page.";

  function expectIntro() {
    expect(firstOfShell()).toBe("portfolio-intro");
    const intro = screen.getByTestId("portfolio-intro");
    expect(intro.children[0].textContent).toBe(INTRO_TITLE);
    expect(lines("portfolio-intro")).toEqual([INTRO_BODY]);
  }

  for (const role of ROLES) {
    it(`${role}: the opening lines in the loaded, empty and failed states, and while loading`, async () => {
      dial.role = role;
      draw(<PartnerPortfolio />);
      await screen.findByTestId("portfolio-table");
      expectIntro();

      cleanup();
      replies["/api/partner/me/portfolio"] = () => json(200, { portfolio: [] });
      draw(<PartnerPortfolio />);
      await screen.findByTestId("partner-empty-state");
      expectIntro();

      cleanup();
      replies["/api/partner/me/portfolio"] = failed;
      draw(<PartnerPortfolio />);
      await screen.findByTestId("portfolio-error");
      expectIntro();

      cleanup();
      replies["/api/partner/me/portfolio"] = () => new Promise<Response>(() => undefined);
      draw(<PartnerPortfolio />);
      await screen.findByTestId("portfolio-loading");
      expectIntro();
    });
  }

  it("the opening line gives examples and does not say that every linked company is listed", () => {
    expect(seedTitle("portfolio.intro")).toBe(INTRO_TITLE);
    expect(seedBody("portfolio.intro")).toBe(INTRO_BODY);
    expect(INTRO_BODY).toContain("For example");
    expect(INTRO_BODY).not.toMatch(/\bevery\b|\ball companies\b/i);
  });

  it("the empty state: the new title and sentence, and the old instruction is gone", async () => {
    replies["/api/partner/me/portfolio"] = () => json(200, { portfolio: [] });
    draw(<PartnerPortfolio />);
    const empty = await screen.findByTestId("partner-empty-state");
    expect(empty.children[0].textContent).toBe("No companies listed yet");
    expect(empty.children[1].textContent).toBe(
      "A company can appear here once your firm is connected to it. New companies are added on the Add Portfolio Company page.",
    );
    expect(document.body.textContent).not.toContain("Add a company from your Pipeline");
    expect(document.body.textContent).not.toContain("No portfolio companies yet");
    expect(screen.queryByTestId("registration-help")).toBeNull();
    expect(screen.queryByTestId("portfolio-table")).toBeNull();
  });

  it("the explanation at the foot: the new paragraph under the same title and links", async () => {
    draw(<PartnerPortfolio />);
    await screen.findByTestId("portfolio-table");
    const guide = screen.getByTestId("portfolio-surface-guide");
    expect(within(guide).getByRole("heading").textContent).toBe("How Portfolio differs from Clients and Add Portfolio Company");
    expect(text("portfolio-surface-guide-body")).toBe(
      "Portfolio lists companies your firm is connected to on Capavate. The button on each row opens your firm's private profile of that company, with fields such as industry, website and address. The profile holds no money figures of its own. Clients is a different list answering a different question: who is formally credited with the introduction. Add Portfolio Company is neither list. Adding a company there records the link to your firm. That puts the company on Clients, and the company can then appear on Portfolio. That is why the same company name can appear in both places after you add it once. A company can be on Portfolio without being on Clients.",
    );
    expect(text("portfolio-surface-guide-body")).toBe(seedBody("portfolio.guide"));
    expect(text("portfolio-surface-guide-body")).not.toContain("its sector, stage");
    expect(text("portfolio-surface-guide-body")).not.toContain("writes into both");
    expect(screen.getByTestId("portfolio-guide-to-clients").getAttribute("href")).toBe("/collective/partner/clients");
    expect(screen.getByTestId("portfolio-guide-to-add").getAttribute("href")).toBe("/collective/partner/add-portfolio-company");
    /* The guide is still the last thing on the page. */
    expect(screen.getByTestId("shell").lastElementChild).toBe(guide);
  });

  it("the registration words: three lines directly under the table, only when the table is drawn", async () => {
    draw(<PartnerPortfolio />);
    const table = await screen.findByTestId("portfolio-table");
    expect(table.parentElement?.nextElementSibling?.getAttribute("data-testid")).toBe("registration-help");
    expect(lines("registration-help")).toEqual(REGISTRATION_LINES);
    /* The badges and their words are as they were. */
    expect(text(`portfolio-registration-${COMPANY}`)).toBe("Registered");
    expect(text("portfolio-registration-co_ux96_beta")).toBe("Registration pending");
    expect(text("portfolio-registration-co_ux96_gamma")).toBe("Registration needs review");

    cleanup();
    replies["/api/partner/me/portfolio"] = failed;
    draw(<PartnerPortfolio />);
    await screen.findByTestId("portfolio-error");
    expect(screen.queryByTestId("registration-help")).toBeNull();
  });

  it("the table scrolls sideways inside its box, and every column and button is still there", async () => {
    draw(<PartnerPortfolio />);
    const table = await screen.findByTestId("portfolio-table");
    expect(table.className.split(/\s+/)).toContain("min-w-[640px]");
    expect(table.parentElement?.className.split(/\s+/)).toContain("overflow-x-auto");
    expect(table.parentElement?.className.split(/\s+/)).not.toContain("overflow-hidden");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Company", "Reference", "Last updated", "Profile", "Registration",
    ]);
    expect(text(`portfolio-edit-${COMPANY}`)).toBe("Edit profile");
  });

  it("requests exactly the keys it draws, and shows an approved record in place of the bundled words", async () => {
    guidanceMode = "approved";
    const drawn = new Set<string>();
    draw(<PartnerPortfolio />);
    await screen.findByTestId("portfolio-table");
    await waitFor(() => expect(lines("portfolio-intro")).toEqual([recordBody("portfolio.intro")]));
    expect(screen.getByTestId("portfolio-intro").children[0].textContent).toBe(recordTitle("portfolio.intro"));
    expect(text("portfolio-surface-guide-body")).toBe(recordBody("portfolio.guide"));
    expect(lines("registration-help")).toEqual([recordTitle("registration.help"), recordBody("registration.help")]);
    /* The guide's title is the page's own and is not the record's. */
    expect(document.body.textContent).not.toContain(recordTitle("portfolio.guide"));
    waveKeysDrawn(drawn);

    cleanup();
    replies["/api/partner/me/portfolio"] = () => json(200, { portfolio: [] });
    draw(<PartnerPortfolio />);
    const empty = await screen.findByTestId("partner-empty-state");
    await waitFor(() => expect(empty.children[0].textContent).toBe(recordTitle("portfolio.empty")));
    expect(empty.children[1].textContent).toBe(recordBody("portfolio.empty"));
    waveKeysDrawn(drawn);

    const expected = ["portfolio.empty", "portfolio.guide", "portfolio.intro", "registration.help"];
    expect(waveKeysAsked()).toEqual(expected);
    expect(Array.from(drawn).sort()).toEqual(expected);
    for (const u of guidanceUrls) expect(new URL(u, "http://localhost").searchParams.get("audience")).toBe("partner");
  });

  it("requests no key of this wave while the identity is pending, or after it is refused", async () => {
    for (const mode of ["pending", "refused"] as const) {
      cleanup();
      dial.role = mode;
      draw(<PartnerPortfolio />);
      await settled();
      expect(screen.queryByTestId("portfolio-intro")).toBeNull();
      expect(waveKeysAsked()).toEqual([]);
    }
  });
});

/* ── Clients ───────────────────────────────────────────────────────────────── */

describe("Clients", () => {
  const INTRO_TITLE = "Your clients";
  const INTRO_BODY =
    "This page lists the companies attributed to your firm. Attributed means Capavate credits your firm with the company's introduction. Select View on a row to open that client's page. When the client details load, the page has sections for the relationship stage and designated lead.";

  function expectIntro() {
    expect(firstOfShell()).toBe("clients-intro");
    expect(screen.getByTestId("clients-intro").children[0].textContent).toBe(INTRO_TITLE);
    expect(lines("clients-intro")).toEqual([INTRO_BODY]);
  }

  for (const role of ROLES) {
    it(`${role}: the opening lines in the loaded, empty and failed states, with a client that has no lead`, async () => {
      dial.role = role;
      draw(<PartnerClients />);
      await screen.findByTestId("clients-table");
      expectIntro();
      /* The row has a View link, as the line says. */
      expect(text(`client-view-${COMPANY}`)).toBe("View");
      expect(screen.getByTestId(`client-view-${COMPANY}`).getAttribute("href")).toBe(`/collective/partner/clients/${COMPANY}`);

      cleanup();
      replies["/api/partner/me/clients"] = () => json(200, { clients: [] });
      draw(<PartnerClients />);
      await screen.findByTestId("partner-empty-state");
      expectIntro();

      cleanup();
      replies["/api/partner/me/clients"] = failed;
      draw(<PartnerClients />);
      await screen.findByTestId("clients-error");
      expectIntro();
    });
  }

  it("the opening line is the bundled record, and promises neither a stage nor a lead", () => {
    expect(seedTitle("clients.intro")).toBe(INTRO_TITLE);
    expect(seedBody("clients.intro")).toBe(INTRO_BODY);
    expect(INTRO_BODY).toContain("When the client details load, the page has sections for");
    expect(INTRO_BODY).not.toMatch(/its relationship stage|its designated lead|shows the lead|shows the stage/);
  });

  it("the client's page when the client details cannot be read: an error line and no cards", async () => {
    dial.route = COMPANY;
    replies[`/api/partner/me/clients/${COMPANY}`] = failed;
    draw(<PartnerClientDetail />);
    await screen.findByTestId("client-detail-error");
    await settled();
    expect(screen.queryByTestId("client-crm-stage")).toBeNull();
    expect(screen.queryByTestId("client-crm-lead")).toBeNull();
    expect(screen.queryByTestId("client-overview")).toBeNull();
  });

  it("the client's page when the client details load and the relationship read fails: both sections are there, with no stage and no lead", async () => {
    dial.route = COMPANY;
    replies[`/api/partner/me/client-crm/${COMPANY}`] = failed;
    draw(<PartnerClientDetail />);
    const stageCard = await screen.findByTestId("client-crm-stage");
    const leadCard = await screen.findByTestId("client-crm-lead");
    expect(text("client-crm-stage-dimension")).toBe("Relationship stage");
    expect(within(leadCard).getByText("Designated lead")).toBeTruthy();
    /* The sections are present; the stage is stated as unread and no lead is shown. */
    await within(stageCard).findByTestId("client-crm-stage-unavailable");
    const lead = screen.getByTestId("client-crm-lead-select") as HTMLSelectElement;
    expect(lead.selectedOptions[0].textContent).toBe("— No lead assigned —");
    expect(screen.queryByTestId("client-detail-error")).toBeNull();
  });

  it("the client's page when both reads succeed and no lead is assigned: both sections, a stage, and no lead", async () => {
    dial.route = COMPANY;
    draw(<PartnerClientDetail />);
    await screen.findByTestId("client-crm-stage");
    await waitFor(() => expect((screen.getByTestId("client-crm-stage-select") as HTMLSelectElement).value).toBe("engaged"));
    expect((screen.getByTestId("client-crm-lead-select") as HTMLSelectElement).selectedOptions[0].textContent).toBe("— No lead assigned —");
    /* The client's page reads none of this wave's records. */
    expect(waveKeysAsked()).toEqual([]);
  });

  it("the empty state: the new title and sentences, without the referral code", async () => {
    replies["/api/partner/me/clients"] = () => json(200, { clients: [] });
    draw(<PartnerClients />);
    const empty = await screen.findByTestId("partner-empty-state");
    expect(empty.children[0].textContent).toBe("No clients yet");
    expect(empty.children[1].textContent).toBe(
      "A client is a company attributed to your firm. A company added on the Add Portfolio Company page is attributed to your firm. Capavate can also attribute a company to your firm.",
    );
    expect(empty.textContent).not.toContain("referral code");
    expect(document.body.textContent).not.toContain("No attributed companies yet");
    expect(screen.queryByTestId("registration-help")).toBeNull();
    expect(screen.queryByTestId("stage-dimensions-note")).toBeNull();
  });

  it("the explanation at the foot: the earlier sentences stay, and the last sentence is the new one", async () => {
    draw(<PartnerClients />);
    await screen.findByTestId("clients-table");
    const body = (text("clients-surface-guide-body") ?? "").replace(/\s+/g, " ").trim();
    expect(body).toBe(
      "Clients answers one question: which companies is your introduction formally credited for. That credit is what this list stores, and it is the record behind your fees. Portfolio and Pipeline are separate lists about the same companies but different facts — what a company is, and how far its deal has got. SPVs are separate again: a vehicle is only connected to a client if that vehicle names the company as its target, and each client's own page shows exactly which vehicles do. " +
        "None of these lists is a copy of another. A company can be on Portfolio without being a client, and a client has a card on Pipeline only if one was added.",
    );
    expect(body.endsWith(seedBody("clients.guide_closing"))).toBe(true);
    expect(body).not.toContain("so a company can be on one and not the others");
    const guide = screen.getByTestId("clients-surface-guide");
    expect(within(guide).getByRole("heading").textContent).toBe("How Clients differs from Portfolio, Pipeline and SPVs");
    for (const id of ["clients-guide-to-portfolio", "clients-guide-to-pipeline", "clients-guide-to-add"]) expect(screen.getByTestId(id)).toBeTruthy();
    /* Nothing was placed after the provenance panel: the guide is still the last block before it. */
    const shell = screen.getByTestId("shell");
    expect(shell.children[shell.children.length - 2]).toBe(guide);
  });

  it("the sentence on the two kinds of stage is printed directly above the table, and is the constant", async () => {
    draw(<PartnerClients />);
    const table = await screen.findByTestId("clients-table");
    const note = screen.getByTestId("stage-dimensions-note");
    expect(table.parentElement?.previousElementSibling).toBe(note);
    expect(note.textContent).toBe(PARTNER_STAGE_DIMENSIONS_NOTE);
    expect(note.textContent).toBe(
      "Relationship stage (Clients) tracks where your firm stands with the client; deal stage (Pipeline) tracks a deal's progress. They are separate on purpose.",
    );
    /* The hover on the column heading is still there. */
    expect(screen.getByTestId("clients-stage-dimension").getAttribute("title")).toBe(PARTNER_STAGE_DIMENSIONS_NOTE);
  });

  it("the registration words: the same three lines directly under the table", async () => {
    draw(<PartnerClients />);
    const table = await screen.findByTestId("clients-table");
    expect(table.parentElement?.nextElementSibling?.getAttribute("data-testid")).toBe("registration-help");
    expect(lines("registration-help")).toEqual(REGISTRATION_LINES);
    expect(text(`client-registration-${COMPANY}`)).toBe("Registration pending");
  });

  it("the table scrolls sideways inside its box, and every column is still there", async () => {
    draw(<PartnerClients />);
    const table = await screen.findByTestId("clients-table");
    expect(table.className.split(/\s+/)).toContain("min-w-[640px]");
    expect(table.parentElement?.className.split(/\s+/)).toContain("overflow-x-auto");
    expect(table.parentElement?.className.split(/\s+/)).not.toContain("overflow-hidden");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Company", "Relationship stage", "Source", "Attributed", "", "Registration",
    ]);
  });

  it("requests exactly the keys it draws, and shows an approved record in place of the bundled words", async () => {
    guidanceMode = "approved";
    const drawn = new Set<string>();
    draw(<PartnerClients />);
    await screen.findByTestId("clients-table");
    await waitFor(() => expect(lines("clients-intro")).toEqual([recordBody("clients.intro")]));
    expect(screen.getByTestId("clients-intro").children[0].textContent).toBe(recordTitle("clients.intro"));
    expect((text("clients-surface-guide-body") ?? "").trim().endsWith(`exactly which vehicles do. ${recordBody("clients.guide_closing")}`)).toBe(true);
    expect(document.body.textContent).not.toContain(recordTitle("clients.guide_closing"));
    /* The printed sentence on the two kinds of stage is not a record. */
    expect(text("stage-dimensions-note")).toBe(PARTNER_STAGE_DIMENSIONS_NOTE);
    waveKeysDrawn(drawn);

    cleanup();
    replies["/api/partner/me/clients"] = () => json(200, { clients: [] });
    draw(<PartnerClients />);
    const empty = await screen.findByTestId("partner-empty-state");
    await waitFor(() => expect(empty.children[0].textContent).toBe(recordTitle("clients.empty")));
    expect(empty.children[1].textContent).toBe(recordBody("clients.empty"));
    waveKeysDrawn(drawn);

    const expected = ["clients.empty", "clients.guide_closing", "clients.intro", "registration.help"];
    expect(waveKeysAsked()).toEqual(expected);
    expect(Array.from(drawn).sort()).toEqual(expected);
  });

  it("requests no key of this wave while the identity is pending, or after it is refused", async () => {
    for (const mode of ["pending", "refused"] as const) {
      cleanup();
      dial.role = mode;
      draw(<PartnerClients />);
      await settled();
      expect(screen.queryByTestId("clients-intro")).toBeNull();
      expect(waveKeysAsked()).toEqual([]);
    }
  });
});

/* ── Relationship Map: the registration words ──────────────────────────────── */

describe("Relationship Map", () => {
  it("the registration words: the same three lines directly under the table, only when the table is drawn", async () => {
    draw(<PartnerRelationships />);
    const table = await screen.findByTestId("relationships-table");
    expect(table.parentElement?.nextElementSibling?.getAttribute("data-testid")).toBe("registration-help");
    expect(lines("registration-help")).toEqual(REGISTRATION_LINES);
    await waitFor(() => expect(text(`relationship-registration-${COMPANY}`)).toBe("Registered"));

    cleanup();
    replies["/api/partner/me/relationships"] = () => json(200, { ...RELATIONSHIPS, relationships: [] });
    draw(<PartnerRelationships />);
    await screen.findByTestId("partner-empty-state");
    expect(screen.queryByTestId("registration-help")).toBeNull();
  });

  it("a failed registration read is still \"Registration unavailable\", under the same three lines", async () => {
    replies["/api/partner/me/portfolio"] = failed;
    draw(<PartnerRelationships />);
    await screen.findByTestId("relationships-table");
    await waitFor(() => expect(text(`relationship-registration-${COMPANY}`)).toBe("Registration unavailable"));
    expect(lines("registration-help")).toEqual(REGISTRATION_LINES);
  });
});

/* ── Managed Founders ──────────────────────────────────────────────────────── */

describe("Managed Founders", () => {
  const INTRO_TITLE = "Managed founders";
  const INTRO_BODY =
    "This page lists the companies your firm works with, and how your firm works with each company. Each line is called an engagement. To add one, the company must first be on your Clients page and its founder must have completed registration on Capavate. Example: you added Acme Ltd on Add Portfolio Company, its founder completed registration, and now you can create an engagement with Acme Ltd here. Day-to-day notes, contacts and the stage are on the company's page under Clients.";

  function expectIntro() {
    const intro = screen.getByTestId("managed-founders-intro");
    expect(firstOfShell()).toBe("managed-founders-intro");
    expect(intro.nextElementSibling?.getAttribute("data-testid")).toBe("managed-founders-who-pays");
    expect(intro.nextElementSibling?.nextElementSibling?.getAttribute("data-testid")).toBe("mf-create-panel");
    expect(intro.children[0].textContent).toBe(INTRO_TITLE);
    expect(lines("managed-founders-intro")).toEqual([INTRO_BODY]);
  }

  for (const role of ROLES) {
    it(`${role}: the opening lines on the list, in the loaded, empty and failed states`, async () => {
      dial.role = role;
      draw(<PartnerManagedFounders />);
      await screen.findByTestId("mf-table");
      expectIntro();

      cleanup();
      replies["/api/partner/me/mfcrm/engagements"] = () => json(200, { engagements: [] });
      draw(<PartnerManagedFounders />);
      await screen.findByTestId("partner-empty-state");
      expectIntro();

      cleanup();
      replies["/api/partner/me/mfcrm/engagements"] = failed;
      draw(<PartnerManagedFounders />);
      await screen.findByTestId("mf-error");
      expectIntro();
    });
  }

  it("the opening line is the bundled record", () => {
    /* Release 26.97.0 · the line is at version 2: the bundled words are the newer seed's, read before the older. */
    const merged = { ...PARTNER_WAVE_F_SEED, ...PARTNER_WAVE_G_SEED }[F + "managed_founders.intro"];
    expect(merged.title).toBe(INTRO_TITLE);
    expect(merged.body).toBe(INTRO_BODY);
  });

  it("the opening lines are not on the page of one engagement: loaded, loading or failed", async () => {
    dial.route = ENGAGEMENT;
    draw(<PartnerManagedFounders />);
    await screen.findByTestId("mf-detail");
    expect(screen.queryByTestId("managed-founders-intro")).toBeNull();
    expect(document.body.textContent).not.toContain(INTRO_BODY);
    expect(screen.queryByTestId("mf-create-panel")).toBeNull();

    cleanup();
    replies[`/api/partner/me/mfcrm/engagements/${ENGAGEMENT}`] = () => new Promise<Response>(() => undefined);
    draw(<PartnerManagedFounders />);
    await screen.findByTestId("mf-detail-loading");
    expect(screen.queryByTestId("managed-founders-intro")).toBeNull();

    cleanup();
    replies[`/api/partner/me/mfcrm/engagements/${ENGAGEMENT}`] = failed;
    draw(<PartnerManagedFounders />);
    await screen.findByTestId("mf-detail-error");
    expect(screen.queryByTestId("managed-founders-intro")).toBeNull();
  });

  it("the list's table scrolls sideways inside its box, and every column is still there", async () => {
    draw(<PartnerManagedFounders />);
    const table = await screen.findByTestId("mf-table");
    expect(table.className.split(/\s+/)).toContain("min-w-[640px]");
    expect(table.parentElement?.className.split(/\s+/)).toContain("overflow-x-auto");
    expect(table.parentElement?.className.split(/\s+/)).not.toContain("overflow-hidden");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Company", "Mode", "Status", "Created", ""]);
    expect(text(`mf-view-${ENGAGEMENT}`)).toBe("View");
  });

  it("requests exactly the key it draws, and shows an approved record in place of the bundled words", async () => {
    guidanceMode = "approved";
    const drawn = new Set<string>();
    draw(<PartnerManagedFounders />);
    await screen.findByTestId("mf-table");
    await waitFor(() => expect(lines("managed-founders-intro")).toEqual([recordBody("managed_founders.intro")]));
    expect(screen.getByTestId("managed-founders-intro").children[0].textContent).toBe(recordTitle("managed_founders.intro"));
    waveKeysDrawn(drawn);
    expect(waveKeysAsked()).toEqual(["managed_founders.intro"]);
    expect(Array.from(drawn)).toEqual(["managed_founders.intro"]);
  });

  it("requests no key of this wave while the identity is pending, or after it is refused", async () => {
    for (const mode of ["pending", "refused"] as const) {
      cleanup();
      dial.role = mode;
      draw(<PartnerManagedFounders />);
      await settled();
      expect(screen.queryByTestId("managed-founders-intro")).toBeNull();
      expect(waveKeysAsked()).toEqual([]);
    }
  });
});
