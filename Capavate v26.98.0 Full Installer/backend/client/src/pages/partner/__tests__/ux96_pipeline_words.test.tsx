/**
 * Release 26.96.0 · Pipeline: the paragraph at the top, the lines of the company board, the two notes on a
 * card with no company, the registration words, and the board's width on a phone (build document 4.3, 4.4,
 * 4.6, 4.7, 4.8).
 *
 * The real page and the real card note are drawn. Every request goes through the real `apiRequest`, with
 * `fetch` answering; nothing is asked of a live server. The page refreshes through the application's own query
 * client, so that client is the one the page is drawn in.
 *
 * The vehicle board is not part of this release: its class list is read here only to show it is as it was.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import PartnerPipeline from "../PartnerPipeline";
import { queryClient } from "@/lib/queryClient";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";
import { PARTNER_STAGE_DIMENSIONS_NOTE } from "@shared/crmStages";

const dial = vi.hoisted(() => ({ role: "managing_partner" as string }));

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

/* ── The transport ─────────────────────────────────────────────────────────── */

const F = "partner.workspace.";
const seedBody = (k: string) => PARTNER_WAVE_F_SEED[F + k].body;
const recordTitle = (k: string) => `Record title of ${k};`;
const recordBody = (k: string) => `Record body of ${k};`;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const CARD_FREE = "ppl_free";            // no company, never submitted
const CARD_LIVE = "ppl_live";            // no company, submission live
const CARD_PENDING = "ppl_pending";      // no company, submission pending
const CARD_REVIEW = "ppl_review";        // no company, submission under Collective review
const CARD_LISTED = "ppl_listed";        // linked; the company is on Portfolio
const CARD_UNLISTED = "ppl_unlisted";    // linked; the company is on neither list
const CO_LISTED = "co_ux96_listed";
const CO_UNLISTED = "co_ux96_unlisted";

type Card = { id: string; dealName: string; stage: string; companyId: string | null; onboarding?: { state: string } };
function card(id: string, dealName: string, companyId: string | null, onboarding?: string, stage = "invited"): Card & Record<string, unknown> {
  return {
    id, dealName, stage, estCheckSizeMinor: null, currency: null, ownerUserId: "u_ux96", sector: "Fintech", companyId,
    ...(onboarding ? { onboarding: { state: onboarding } } : {}),
  };
}
const CARDS = [
  card(CARD_FREE, "Free Card", null),
  card(CARD_LIVE, "Live Card", null),
  card(CARD_PENDING, "Pending Card", null, undefined, "viewed"),
  card(CARD_REVIEW, "Review Card", null, undefined, "soft_circle"),
  card(CARD_LISTED, "Listed Card", CO_LISTED, "registered"),
  card(CARD_UNLISTED, "Unlisted Card", CO_UNLISTED, "pending", "committed"),
];
/* The same board with no registration line on any card. */
const CARDS_NO_REGISTRATION = CARDS.map((c) => {
  const { onboarding: _dropped, ...rest } = c;
  return rest;
});
function promo(id: string, pipelineDealId: string, status: string) {
  return { id, pipelineDealId, promotionType: "collective_deal_room", status, companyId: null, presentationState: "not_applicable" };
}
const PROMOTIONS = [
  promo("promo_live", CARD_LIVE, "live"),
  promo("promo_pending", CARD_PENDING, "pending"),
  promo("promo_review", CARD_REVIEW, "pending_collective_review"),
];
const VEHICLE = { id: "spv_ux96", name: "UX96 Vehicle", status: "open", type: "SPV", distributionScope: "private" };

let cards: unknown[] = CARDS;
let pipelineStatus = 200;
let clientsStatus = 200;
let guidanceMode: "approved" | "unavailable" = "unavailable";
let guidanceUrls: string[] = [];

beforeEach(() => {
  dial.role = "managing_partner";
  cards = CARDS;
  pipelineStatus = 200;
  clientsStatus = 200;
  guidanceMode = "unavailable";
  guidanceUrls = [];
  queryClient.clear();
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
    if (path === "/api/partner/me/pipeline") {
      return pipelineStatus === 200 ? json(200, { pipeline: cards, stages: [] }) : json(pipelineStatus, { error: "READ_FAILED" });
    }
    if (path === "/api/partner/me/promotions") return json(200, { promotions: PROMOTIONS });
    if (path === "/api/partner/me/spv") return json(200, { spvs: [VEHICLE] });
    if (path === "/api/partner/me/following") return json(200, { following: [] });
    if (path === "/api/partner/me/portfolio") return json(200, { portfolio: [{ companyId: CO_LISTED, companyName: "Listed Co" }] });
    if (path === "/api/partner/me/clients") {
      return clientsStatus === 200 ? json(200, { clients: [] }) : json(clientsStatus, { error: "READ_FAILED" });
    }
    return json(200, {});
  }));
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

function askedIn(url: string): string[] {
  return (new URL(url, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
}
function waveKeysAsked(): string[] {
  const all = new Set<string>();
  for (const u of guidanceUrls) for (const k of askedIn(u)) if (k in PARTNER_WAVE_F_SEED) all.add(k.slice(F.length));
  return Array.from(all).sort();
}
/** The keys of this wave whose approved record is on the screen now: as text, or as the placeholder of the name box. */
function waveKeysDrawn(into: Set<string>): Set<string> {
  const onScreen = document.body.textContent ?? "";
  const placeholder = screen.queryByTestId("deal-name-input")?.getAttribute("placeholder") ?? "";
  for (const key of Object.keys(PARTNER_WAVE_F_SEED)) {
    const s = key.slice(F.length);
    if (onScreen.includes(recordBody(s)) || onScreen.includes(recordTitle(s)) || placeholder === recordBody(s)) into.add(s);
  }
  return into;
}

function draw() {
  return render(<QueryClientProvider client={queryClient}><PartnerPipeline /></QueryClientProvider>);
}
async function board() {
  return screen.findByTestId("pipeline-kanban");
}
/** The empty state of the company section (the Following section has an empty state of its own). */
async function emptyCards(): Promise<HTMLElement> {
  const section = await screen.findByTestId("category-private-portfolio");
  return within(section).findByTestId("partner-empty-state");
}
const text = (testid: string) => screen.getByTestId(testid).textContent;
const lines = (testid: string) => Array.from(screen.getByTestId(testid).querySelectorAll("p")).map((p) => p.textContent);
const note = (cardId: string, part: string) => `deal-${cardId}-capavate-presence-${part}`;
async function settled() {
  await new Promise((r) => setTimeout(r, 40));
}

const INTRO =
  "This page shows how far each of your firm's deals has got. It has three parts. Private Portfolio: one card per deal, in stages from Invited to Committed. SPVs: the vehicles your firm launches, from Draft to Wound-down. Following: the companies you follow as a Collective member. If a card has a stage menu, use it to change the stage. A card can also move forward to Soft-circle on its own, when an investor soft-circles in one of your vehicles, the card is linked to that vehicle's target company, and the card is at an earlier stage. If a card can be published to the Collective or made private again, the button for that is on the card.";
const SUB =
  "One card per deal. A card started by name on this page starts without a link to a company on Capavate. Companies with their own record are added on the Add Portfolio Company page.";
const NO_COMPANY = "This card is not linked to a company on Capavate, so it has no cap table or rounds here.";
const SUBMITTED_NO_COMPANY = "This card has been submitted to the Collective, but is not linked to a company on Capavate.";
const REGISTRATION_LINES = [
  "What Registration means",
  "Registered: Capavate has a founder's account on record for this company.",
  "Registration pending: an invitation for the company's owner is recorded as pending.",
  "Registration needs review: a founder's account has not been confirmed for this company here.",
];

describe("Pipeline · the paragraph at the top", () => {
  it("the bundled record is the paragraph of the build document", () => {
    expect(seedBody("pipeline.intro")).toBe(INTRO);
    expect(INTRO).not.toContain("automatically");
    expect(INTRO).toContain("If a card has a stage menu");
    expect(INTRO).toContain("can also move forward to Soft-circle");
    expect(INTRO).toContain("at an earlier stage");
  });

  for (const role of ["managing_partner", "associate", "bd", "viewer"]) {
    const hasMenu = role === "managing_partner" || role === "associate";
    it(`${role}: the same paragraph, on a board ${hasMenu ? "with" : "without"} a stage menu on each card`, async () => {
      dial.role = role;
      draw();
      await board();
      const box = screen.getByTestId("pipeline-intro");
      expect(box.querySelector("h2")?.textContent).toBe("Your deal pipeline");
      const paragraphs = box.querySelectorAll("p");
      expect(paragraphs.length).toBe(1);
      expect(paragraphs[0].textContent).toBe(INTRO);
      expect(paragraphs[0].className).toBe("text-sm text-[var(--cv-color-text-secondary)]");
      /* The paragraph is plain text: the three bold names are gone with the old paragraph. */
      expect(box.querySelectorAll("strong").length).toBe(0);
      expect(box.textContent).not.toContain("automatically");
      expect(box.textContent).not.toContain("Track every company you work with");

      for (const c of CARDS) {
        const menu = screen.queryByTestId(`stage-select-${c.id}`) as HTMLSelectElement | null;
        if (hasMenu) {
          expect(menu, c.id).not.toBeNull();
          expect(menu?.value).toBe(c.stage);
          /* The menu holds the stages the paragraph names, from Invited to Committed. */
          const options = Array.from(menu?.options ?? []).map((o) => o.textContent);
          expect(options).toEqual(["Invited", "Viewed", "Soft-circle", "Signed", "Funded", "Committed"]);
        } else {
          expect(menu, c.id).toBeNull();
        }
      }
      /* The three parts the paragraph names are on the page, in that order. */
      const sections = Array.from(screen.getByTestId("shell").querySelectorAll("section")).map((s) => s.getAttribute("data-testid"));
      expect(sections.slice(0, 3)).toEqual(["category-private-portfolio", "category-spvs", "category-following"]);
      expect(screen.getByTestId("spv-column-draft").children[0].textContent).toContain("Draft");
      expect(screen.getByTestId("spv-column-wound_down").children[0].textContent).toContain("Wound-down");
    });
  }

  it("the paragraph is there while the board loads, and after a failed read", async () => {
    pipelineStatus = 500;
    draw();
    await screen.findByTestId("pipeline-error");
    expect(screen.getByTestId("pipeline-intro").querySelector("p")?.textContent).toBe(INTRO);
    expect(screen.queryByTestId("pipeline-kanban")).toBeNull();
    expect(screen.queryByTestId("registration-help")).toBeNull();
  });
});

describe("Pipeline · the lines of the company board", () => {
  it("the sub-line, and the sentence on the two kinds of stage directly under it", async () => {
    draw();
    await board();
    const section = screen.getByTestId("category-private-portfolio");
    const heading = section.querySelector("h3");
    expect(heading?.textContent).toBe("Private Portfolio");
    const sub = heading?.nextElementSibling as HTMLElement;
    expect(sub.tagName).toBe("P");
    expect(sub.textContent).toBe(SUB);
    expect(seedBody("pipeline.cards.sub")).toBe(SUB);
    expect(section.textContent).not.toContain("Your own portfolio companies, tracked through");

    const stageNote = screen.getByTestId("stage-dimensions-note");
    expect(sub.nextElementSibling).toBe(stageNote);
    expect(stageNote.parentElement?.lastElementChild).toBe(stageNote);
    expect(stageNote.textContent).toBe(PARTNER_STAGE_DIMENSIONS_NOTE);
    expect(stageNote.textContent).toBe(
      "Relationship stage (Clients) tracks where your firm stands with the client; deal stage (Pipeline) tracks a deal's progress. They are separate on purpose.",
    );
    /* The hover on each column heading still carries the same sentence. */
    expect(screen.getByTestId("column-invited-dimension").getAttribute("title")).toContain(PARTNER_STAGE_DIMENSIONS_NOTE);
  });

  it("the name box: the new placeholder, beside the same Add company button", async () => {
    draw();
    await board();
    const input = screen.getByTestId("deal-name-input") as HTMLInputElement;
    expect(input.getAttribute("placeholder")).toBe("Company name");
    expect(seedBody("pipeline.cards.name_placeholder")).toBe("Company name");
    expect(text("add-deal-btn")).toBe("Add company");
    expect((screen.getByTestId("add-deal-btn") as HTMLButtonElement).disabled).toBe(true);
  });

  for (const role of ["managing_partner", "associate", "bd"]) {
    it(`${role}: with no cards, the new title and the sentence that names the box and button above it`, async () => {
      dial.role = role;
      cards = [];
      draw();
      const empty = await emptyCards();
      expect(empty.children[0].textContent).toBe("No cards yet");
      expect(empty.children[1].textContent).toBe("Type a company name above and choose Add company to start a card.");
      /* What the sentence points at is there, above it. */
      const bar = screen.getByTestId("add-deal-bar");
      expect(bar.compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(text("add-deal-btn")).toBe("Add company");
      expect(screen.getByTestId("deal-name-input").getAttribute("placeholder")).toBe("Company name");
      expect(document.body.textContent).not.toContain("No portfolio companies yet");
      expect(document.body.textContent).not.toContain("Add your first company above");
      expect(screen.queryByTestId("pipeline-kanban")).toBeNull();
      expect(screen.queryByTestId("registration-help")).toBeNull();
    });
  }

  it("viewer: with no cards, the new title over the sentence that role already had, and no name box", async () => {
    dial.role = "viewer";
    cards = [];
    draw();
    const empty = await emptyCards();
    expect(empty.children[0].textContent).toBe("No cards yet");
    expect(empty.children[1].textContent).toBe("No companies have been added to this workspace yet.");
    expect(screen.queryByTestId("add-deal-bar")).toBeNull();
    expect(document.body.textContent).not.toContain("Type a company name above");
  });

  it("the company board is one column wide on a phone, and the vehicle board is as it was", async () => {
    draw();
    const kanban = await board();
    expect(kanban.className.split(/\s+/)).toEqual(["grid", "grid-cols-1", "sm:grid-cols-2", "md:grid-cols-6", "gap-3"]);
    expect(Array.from(kanban.children).map((c) => c.getAttribute("data-testid"))).toEqual([
      "column-invited", "column-viewed", "column-soft_circle", "column-signed", "column-funded", "column-committed",
    ]);
    const vehicles = await screen.findByTestId("spv-kanban");
    expect(vehicles.className).toBe("grid grid-cols-2 md:grid-cols-6 gap-3");
    expect(screen.getByTestId("spv-card-spv_ux96")).toBeTruthy();
  });
});

describe("Pipeline · the notes on a card", () => {
  it("a card with no company that was never submitted shows the first line only", async () => {
    draw();
    await board();
    expect(text(note(CARD_FREE, "no-company-note"))).toBe(NO_COMPANY);
    expect(screen.queryByTestId(note(CARD_FREE, "published-without-company"))).toBeNull();
    expect(text(note(CARD_FREE, "add-company-link"))).toBe("Add this company on Capavate");
  });

  const submitted: Array<[string, string]> = [
    [CARD_LIVE, "live"],
    [CARD_PENDING, "pending"],
    [CARD_REVIEW, "pending_collective_review"],
  ];
  for (const [id, status] of submitted) {
    it(`a card with no company whose submission is ${status} shows the second line under the first`, async () => {
      draw();
      await board();
      const second = await screen.findByTestId(note(id, "published-without-company"));
      expect(second.textContent).toBe(SUBMITTED_NO_COMPANY);
      expect(text(note(id, "no-company-note"))).toBe(NO_COMPANY);
      expect(second.previousElementSibling).toBe(screen.getByTestId(note(id, "no-company-note")));
      expect(second.textContent).not.toMatch(/\blive\b|published to the Collective/i);
    });
  }

  it("a linked card says whether the company is on a list, from the two lists as read", async () => {
    draw();
    await board();
    await waitFor(() =>
      expect(text(note(CARD_LISTED, "presence-verdict"))).toBe(
        "Linked to a company on Capavate. The company is also on your Portfolio or Clients list.",
      ),
    );
    expect(text(note(CARD_UNLISTED, "presence-verdict"))).toBe(
      "Linked to a company on Capavate. The company is not on your Portfolio or Clients list.",
    );
    expect(screen.queryByTestId(note(CARD_LISTED, "no-company"))).toBeNull();
  });
});

describe("Pipeline · the registration words", () => {
  it("three lines, the last thing in the company section, when a card shows a registration line", async () => {
    draw();
    const kanban = await board();
    expect(text(`pipeline-registration-${CARD_LISTED}`)).toBe("Registered");
    expect(text(`pipeline-registration-${CARD_UNLISTED}`)).toBe("Registration pending");
    const help = screen.getByTestId("registration-help");
    expect(lines("registration-help")).toEqual(REGISTRATION_LINES);
    expect(screen.getByTestId("category-private-portfolio").lastElementChild).toBe(help);
    expect(kanban.nextElementSibling).toBe(help);
    /* Once on the page, and not inside the vehicle section. */
    expect(screen.getAllByTestId("registration-help").length).toBe(1);
    expect(screen.getByTestId("category-spvs").contains(help)).toBe(false);
  });

  it("no card shows a registration line: the words are not drawn", async () => {
    cards = CARDS_NO_REGISTRATION;
    draw();
    await board();
    for (const c of CARDS) expect(screen.queryByTestId(`pipeline-registration-${c.id}`)).toBeNull();
    expect(screen.queryByTestId("registration-help")).toBeNull();
    expect(document.body.textContent).not.toContain("What Registration means");
  });
});

describe("Pipeline · the records it reads", () => {
  it("requests exactly the keys it draws, and shows an approved record in place of the bundled words", async () => {
    guidanceMode = "approved";
    const drawn = new Set<string>();

    draw();
    await board();
    await waitFor(() => expect(screen.getByTestId("pipeline-intro").querySelector("p")?.textContent).toBe(recordBody("pipeline.intro")));
    await waitFor(() => expect(text(note(CARD_LISTED, "presence-verdict"))).toBe(recordBody("pipeline.card.linked_listed")));
    expect(text(note(CARD_UNLISTED, "presence-verdict"))).toBe(recordBody("pipeline.card.linked_not_listed"));
    expect(text(note(CARD_FREE, "no-company-note"))).toBe(recordBody("pipeline.card.no_company"));
    expect(text(note(CARD_LIVE, "published-without-company"))).toBe(recordBody("pipeline.card.published_no_company"));
    expect(screen.getByTestId("deal-name-input").getAttribute("placeholder")).toBe(recordBody("pipeline.cards.name_placeholder"));
    expect(lines("registration-help")).toEqual([recordTitle("registration.help"), recordBody("registration.help")]);
    /* The headings of the page are its own and are not the records' titles. */
    expect(screen.getByTestId("pipeline-intro").querySelector("h2")?.textContent).toBe("Your deal pipeline");
    expect(document.body.textContent).not.toContain(recordTitle("pipeline.intro"));
    expect(document.body.textContent).not.toContain(recordTitle("pipeline.cards.sub"));
    /* The printed sentence on the two kinds of stage is not a record. */
    expect(text("stage-dimensions-note")).toBe(PARTNER_STAGE_DIMENSIONS_NOTE);
    waveKeysDrawn(drawn);

    /* One of the two lists cannot be read: the linked cards say so. */
    cleanup();
    queryClient.clear();
    clientsStatus = 500;
    draw();
    await board();
    await waitFor(() => expect(text(note(CARD_UNLISTED, "presence-verdict"))).toBe(recordBody("pipeline.card.lists_unread")));
    waveKeysDrawn(drawn);

    /* No cards. */
    cleanup();
    queryClient.clear();
    clientsStatus = 200;
    cards = [];
    draw();
    const empty = await emptyCards();
    await waitFor(() => expect(empty.children[0].textContent).toBe(recordTitle("pipeline.cards.empty")));
    expect(empty.children[1].textContent).toBe(recordBody("pipeline.cards.empty"));
    waveKeysDrawn(drawn);

    const expected = [
      "pipeline.card.linked_listed",
      "pipeline.card.linked_not_listed",
      "pipeline.card.lists_unread",
      "pipeline.card.no_company",
      "pipeline.card.published_no_company",
      "pipeline.cards.empty",
      "pipeline.cards.name_placeholder",
      "pipeline.cards.sub",
      "pipeline.intro",
      "registration.help",
    ];
    expect(waveKeysAsked()).toEqual(expected);
    expect(Array.from(drawn).sort()).toEqual(expected);
    for (const u of guidanceUrls) expect(new URL(u, "http://localhost").searchParams.get("audience")).toBe("partner");
  });

  it("the page with no cards requests only its own five keys of this wave", async () => {
    cards = [];
    draw();
    await emptyCards();
    await settled();
    expect(waveKeysAsked()).toEqual([
      "pipeline.cards.empty",
      "pipeline.cards.name_placeholder",
      "pipeline.cards.sub",
      "pipeline.intro",
      "registration.help",
    ]);
  });

  it("requests no key of this wave while the identity is pending, or after it is refused", async () => {
    for (const mode of ["pending", "refused"]) {
      cleanup();
      queryClient.clear();
      dial.role = mode;
      draw();
      await settled();
      expect(screen.queryByTestId("pipeline-intro")).toBeNull();
      expect(waveKeysAsked()).toEqual([]);
    }
  });
});
