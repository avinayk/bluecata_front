/**
 * Release 26.98.0 · the wording of the Managed Founders page.
 *
 * The real page is drawn. Every request goes through the real `apiRequest`, with `fetch` answering; nothing is
 * asked of a live server. The text read is answered in one of two ways: 503 (the read fails, so the page shows
 * the copy of the stored lines that is built into the program), or with approved records whose words differ from
 * that copy.
 *
 *   • the four refusals that concern the signed letter and the choice of mode are stored lines
 *   • the labels of the letter, the empty row of a tab, and the line that names the firm's type
 *   • the five sentences of the panel that creates a vehicle on a founder's behalf
 *   • the notes under the tabs "General CRM" and "Founder CRM", the second in its empty and in its filled state
 *   • the form that creates an engagement, which does not ask for the four refusals of the signed letter
 */
import type { ReactNode } from "react";
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerManagedFounders, { SPV_ON_BEHALF_GATE_COPY, localSpvOnBehalfBlockers } from "../PartnerManagedFounders";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

/* ── What is set by hand ───────────────────────────────────────────────────── */

const dial = vi.hoisted(() => ({ route: null as string | null }));
const toastMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    unavailable: false,
    retry: () => undefined,
    identity: {
      partnerId: "ac_consortium_partner_7e1c93b2d4f6",
      tier: "builder",
      subRole: "managing_partner",
      identity: { userId: "u_r98_wording", email: "person@example.com", name: "Northside Partners" },
    },
  }),
}));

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

/* ── The records ───────────────────────────────────────────────────────────── */

const ENGAGEMENT = "mfeng_4d6f8a1c-3e5b-4c7d-9a2f-6b8d0e1f3a5c";
const COMPANY = "co_7b9d1f3a-5c6e-4a8b-9d0f-2e4a6c8b0d1f";
const INVESTOR_ROW = "mflm_2c4e6a8b-1d3f-4b5c-8e7a-9f0b1c2d3e4f";
const FIRM_ROW = "mflm_8a6c4e2b-9f7d-4c5b-a3e1-0d2f4b6c8e1a";
const LETTER = "Engagement letter, Acme Robotics, 3 March 2026";

type Row = Record<string, unknown>;
function engagementRow(over: Row = {}): Row {
  return {
    id: ENGAGEMENT, companyId: COMPANY, companyName: "Acme Robotics", mode: "B", status: "ACTIVE",
    authorityArtifactRef: null, authorityExpiresAt: null, trialExpiresAt: null, chapterId: null, matterId: null,
    createdAt: "2026-08-01T00:00:00.000Z",
    ...over,
  };
}
/** The shape `localSpvOnBehalfBlockers` reads, for the case that calls it directly. */
type EngagementArgument = Parameters<typeof localSpvOnBehalfBlockers>[0];
const asEngagement = (over: Row = {}) => engagementRow(over) as unknown as EngagementArgument;

/* ── The transport ─────────────────────────────────────────────────────────── */

const P = "partner.workspace.";
const MF = "managed_founders.";
const BUNDLED: Readonly<Record<string, { readonly title: string | null; readonly body: string }>> = { ...PARTNER_WAVE_F_SEED, ...PARTNER_WAVE_G_SEED, ...PARTNER_WAVE_H_SEED };
/** The words of a line in the copy that is built into the program. */
const copyBody = (suffix: string) => BUNDLED[P + MF + suffix].body;
/** The words of an approved record in this test: never those of the copy. The line that names the firm's type
    keeps the place of the type, as the stored line does. */
const recordBody = (suffix: string) => (suffix === "firm_type_line" ? `Record body of ${suffix}; {type}` : `Record body of ${suffix};`);

type Reply = { status: number; body: unknown };
type Answer = Reply | ((sent: unknown) => Reply | Promise<Reply>);
type GuidanceMode = "unavailable" | "approved";
let guidanceMode: GuidanceMode = "unavailable";
/** Words given to single lines of an approved answer, in place of the words above. */
let revised: Record<string, string> = {};
let guidanceUrls: string[] = [];
let table: Record<string, Answer> = {};
let engagement: Row = engagementRow();
let capability: Row = {};
let layers: Row[] = [];

const ok = (body: unknown, status = 200): Reply => ({ status, body });
/** A refusal as the server sends it: a code, and a sentence only when one is given. */
const refused = (status: number, code: string, message?: string): Reply =>
  ({ status, body: message === undefined ? { error: code } : { error: code, message } });
const respond = (reply: Reply) => new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "Content-Type": "application/json" } });

const MODE = `PATCH /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/mode`;
const ASK = `POST /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/handover`;
const CREATE = "POST /api/partner/me/mfcrm/engagements";
const VEHICLES = "GET /api/partner/me/mfcrm/spv-on-behalf";
const VEHICLE = "POST /api/partner/me/mfcrm/spv-on-behalf";

function askedIn(url: string): string[] {
  return (new URL(url, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
}

beforeEach(() => {
  dial.route = null;
  toastMock.mockReset();
  guidanceMode = "unavailable";
  revised = {};
  guidanceUrls = [];
  engagement = engagementRow();
  layers = [];
  capability = {
    partnerId: "ac_consortium_partner_7e1c93b2d4f6", partnerType: "accounting", classified: true, delegatedAgency: true,
    spvWriteAuthority: true, advisoryCoseat: true, sourcesCapital: true, updatedAt: "2026-08-01T00:00:00.000Z",
  };
  table = {
    "GET /api/partner/me/mfcrm/capability": () => ok({ capability }),
    "GET /api/partner/me/mfcrm/dashboard": ok({
      classified: true, partnerType: "accounting",
      engagements: { total: 1, active: 1, modeA: 0, modeB: 1, lapsed: 0 }, openCrossoverFlags: 0, queuedPushes: 0,
    }),
    "GET /api/partner/me/mfcrm/engagements": () => ok({ engagements: [engagement] }),
    [`GET /api/partner/me/mfcrm/engagements/${ENGAGEMENT}`]: () => ok({ engagement, trial: null }),
    [`GET /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/events`]: ok({ events: [] }),
    [`GET /api/partner/me/mfcrm/layers/${COMPANY}`]: () => ok({ layers }),
    "GET /api/partner/me/mfcrm/handovers": ok({ handovers: [] }),
    [VEHICLES]: ok({ spvOnBehalf: [] }),
    "GET /api/partner/me/portfolio": ok({ portfolio: [{ companyId: COMPANY, companyName: "Acme Robotics", onboarding: { state: "registered" } }] }),
  };
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: { method?: string; body?: unknown }) => {
    const full = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    const address = full.split("?")[0];
    if (address === "/api/guidance") {
      guidanceUrls.push(full);
      if (guidanceMode === "unavailable") return respond({ status: 503, body: { ok: false } });
      const records: Record<string, unknown> = {};
      for (const k of askedIn(full)) {
        if (!k.startsWith(P + MF) || !(k in BUNDLED)) continue;
        const s = k.slice((P + MF).length);
        records[k] = { title: `Record title of ${s};`, body: revised[s] ?? recordBody(s), why: null, example: null, ruleReference: null, glossaryKeys: null, version: 2 };
      }
      return respond(ok({ ok: true, records, missing: [] }));
    }
    let sent: unknown = null;
    if (typeof init?.body === "string") { try { sent = JSON.parse(init.body); } catch { sent = init.body; } }
    const entry = table[`${method} ${address}`];
    if (entry === undefined) return respond({ status: 599, body: { error: "UNROUTED_IN_TEST" } });
    return respond(typeof entry === "function" ? await entry(sent) : entry);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/* ── Helpers ───────────────────────────────────────────────────────────────── */

function draw() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><PartnerManagedFounders /></QueryClientProvider>);
}
const text = (testid: string) => screen.getByTestId(testid).textContent;
type Toast = { title?: unknown; description?: unknown; variant?: string };
async function nextToast(): Promise<Toast> {
  await waitFor(() => expect(toastMock).toHaveBeenCalled());
  const said = toastMock.mock.calls[toastMock.mock.calls.length - 1][0] as Toast;
  toastMock.mockReset();
  return said;
}
/** Every key of this page that has been requested so far, without the prefix. */
function linesAsked(): string[] {
  const all = new Set<string>();
  for (const u of guidanceUrls) for (const k of askedIn(u)) if (k.startsWith(P + MF)) all.add(k.slice((P + MF).length));
  return Array.from(all).sort();
}
async function settled() {
  await new Promise((r) => setTimeout(r, 40));
}
/** Approved records arrive a moment after a drawing; the copy is there at once. */
async function wordsRead() {
  if (guidanceMode === "approved") await settled();
}
async function drawList() {
  dial.route = null;
  draw();
  await screen.findByTestId("mf-table");
  await wordsRead();
}
async function openForm() {
  dial.route = null;
  draw();
  fireEvent.click(await screen.findByTestId("mf-create-open"));
  await screen.findByTestId("mf-create-form");
  await wordsRead();
}
async function drawEngagement() {
  dial.route = ENGAGEMENT;
  draw();
  await screen.findByTestId("mf-actions");
  await wordsRead();
}
function next() {
  cleanup();
  toastMock.mockReset();
}
const reasons = () => screen.getAllByTestId("mf-sob-blocker").map((li) => li.textContent);
const fieldLabels = () => Array.from(screen.getByTestId("mf-detail").querySelector("dl")?.querySelectorAll("dt") ?? []).map((dt) => dt.textContent);
const capabilitySummary = async () => (await screen.findByTestId("mf-capability-summary")).textContent;

/* ── The stored words, as the build document gives them ────────────────────── */

const FOUNDER_TAB_NOTE =
  "The founder's full investor list belongs to the founder. Your firm cannot open or edit it from this tab. An investor is listed here only if your firm has recorded a funded commitment for that investor in this company. The contacts your firm links to this company on the client page, under Contacts on this client, are separate: they are your firm's own record, and the founder does not see them.";
const GENERAL_TAB_NOTE = "No contacts are recorded on this tab for this company.";

/** The four reply codes whose sentence became a stored line: status, code, line, and the words of the line. */
const LETTER_REFUSALS: Array<[number, string, string, string]> = [
  [403, "DELEGATED_AGENCY_REQUIRED", "refusal_mode_a_not_included", "Acting for the founder (Mode A) is not included for your firm, so nothing was changed. Ask Capavate support if your firm needs it."],
  [403, "AUTHORITY_ARTIFACT_REQUIRED", "refusal_letter_required", "Acting for the founder (Mode A) needs the signed letter that gives your firm that authority. Enter the name and date of the letter."],
  [409, "AUTHORITY_ARTIFACT_EXPIRED", "refusal_letter_ended", "That signed letter has passed its end date. Enter a current letter and its end date."],
  [400, "INVALID_MODE", "refusal_mode_choice", "Choose Acting for the founder (Mode A) or Advising (Mode B)."],
];
/** The five sentences of the panel that creates a vehicle on a founder's behalf: code, line, and the words. */
const ON_BEHALF: Array<[string, string, string]> = [
  ["DELEGATED_AGENCY_REQUIRED", "on_behalf.mode_a_not_included", "Acting for the founder is not included for your firm, so you cannot act on a founder's behalf. Ask Capavate support."],
  ["SPV_WRITE_AUTHORITY_REQUIRED", "on_behalf.vehicles_not_included", "Creating vehicles is not included for your firm, so you cannot create a vehicle on a founder's behalf. Ask Capavate support."],
  ["ENGAGEMENT_MODE_NOT_A", "on_behalf.mode_b", "This engagement is Advising (Mode B). Creating a vehicle on the founder's behalf needs Acting for the founder (Mode A) on this engagement."],
  ["AUTHORITY_ARTIFACT_REQUIRED", "on_behalf.no_letter", "This engagement has no signed letter on record, so no vehicle can be created on the founder's behalf under it. If the engagement is active, enter the name and date of the signed letter on this page, then choose Ask the founder to confirm the change."],
  ["AUTHORITY_ARTIFACT_EXPIRED", "on_behalf.letter_ended", "The signed letter for this engagement has passed its end date, so no vehicle can be created on the founder's behalf under it. If the engagement is active, choose Move to Mode B, enter the new letter and its end date, then choose Ask the founder to confirm the change."],
];
/** What the server writes beside a code. The page never shows it for a code that has a stored line. */
const SERVER_WORDS = "Mode A requires a valid authority_artifact_ref.";

const READS: Array<[string, GuidanceMode]> = [
  ["from an approved record", "approved"],
  ["from the copy, when the read fails", "unavailable"],
];

/* ── The cases ─────────────────────────────────────────────────────────────── */

describe("r98 the wording of the Managed Founders page", () => {
  for (const [how, mode] of READS) {
    const body = (suffix: string) => (mode === "approved" ? recordBody(suffix) : copyBody(suffix));

    it(`1. each of the four reply codes about the signed letter and the choice of mode shows its stored line, ${how}`, async () => {
      guidanceMode = mode;
      for (const [status, code, line, words] of LETTER_REFUSALS) {
        expect(copyBody(line), line).toBe(words);
        if (mode === "unavailable") expect(body(line)).toBe(words);

        /* A change of mode that the server refuses. */
        next();
        engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER });
        table[MODE] = refused(status, code, SERVER_WORDS);
        await drawEngagement();
        fireEvent.click(screen.getByTestId("mf-actions-change-mode"));
        expect(await nextToast(), code).toEqual({ variant: "destructive", title: "Could not change the mode", description: body(line) });

        /* A request to the founder that the server refuses. */
        next();
        engagement = engagementRow({ mode: "B" });
        table[ASK] = refused(status, code, SERVER_WORDS);
        await drawEngagement();
        fireEvent.change(screen.getByTestId("mf-actions-artifact"), { target: { value: LETTER } });
        fireEvent.click(screen.getByTestId("mf-actions-handover"));
        const said = await nextToast();
        expect(said.description, code).toBe(body(line));
        expect(said.variant).toBe("destructive");
        expect(document.body.textContent).not.toContain(SERVER_WORDS);
      }
      /* The page asked for the four lines on the page of one engagement. */
      for (const [, , line] of LETTER_REFUSALS) expect(linesAsked()).toContain(line);
    }, 60_000);

    it(`3. the two labels of the letter, the empty row of a tab and the line that names the firm's type show their lines, ${how}; the third tile keeps its label`, async () => {
      guidanceMode = mode;
      await drawEngagement();
      expect(fieldLabels()).toEqual([body("detail_letter"), body("detail_letter_ends"), "Chapter", "Matter", "Created"]);
      fireEvent.click(screen.getByTestId("mf-layer-tab-general"));
      await screen.findByTestId("mf-layer-table-general");
      expect(text("mf-layer-empty")).toBe(body("tab_no_contacts"));
      if (mode === "unavailable") {
        expect(fieldLabels().slice(0, 2)).toEqual(["Signed letter", "Letter ends"]);
        expect(text("mf-layer-empty")).toBe("No contacts on this tab.");
      }

      /* The line beside the button that opens the form: a known type, an unknown stored value, and no type. */
      const typeLine = (type: string) => body("firm_type_line").replace("{type}", type);
      const types: Array<[string | null, string, string]> = [
        ["angel_network", "Angel network", "Firm type: Angel network"],
        ["corporate_venture_arm", "Corporate venture arm", "Firm type: Corporate venture arm"],
        [null, body("firm_type_not_recorded"), "Firm type: Not recorded"],
      ];
      for (const [stored, shownType, fromTheCopy] of types) {
        next();
        capability = { ...capability, partnerType: stored, classified: stored !== null };
        await drawList();
        await waitFor(async () => expect(await capabilitySummary()).toBe(typeLine(shownType)));
        if (mode === "unavailable") expect(await capabilitySummary()).toBe(fromTheCopy);
        if (stored) expect(await capabilitySummary()).not.toContain(stored);
        expect(await capabilitySummary()).not.toContain("{type}");
      }

      /* The third tile keeps its typed label, and the note under it is the stored line. */
      const tiles = Array.from((await screen.findByTestId("mf-dashboard-widget")).children);
      expect(tiles[2].firstElementChild?.textContent).toBe("Open crossover flags");
      expect(tiles[2].lastElementChild).toBe(screen.getByTestId("mf-tile-conflicts-note"));
      expect(text("mf-tile-conflicts-note")).toBe(body("tile_conflicts_note"));
      expect(copyBody("tile_conflicts_note")).toBe("Open flags recorded for your firm. A law firm's conflict list on Firm Tools is separate.");
    }, 60_000);

    it(`4. the five sentences of the panel that creates a vehicle on a founder's behalf show ${how}`, async () => {
      guidanceMode = mode;
      for (const [, line, words] of ON_BEHALF) {
        expect(copyBody(line), line).toBe(words);
        if (mode === "unavailable") expect(body(line)).toBe(words);
      }

      /* Advising, with no letter: two reasons, in this order. */
      engagement = engagementRow({ mode: "B" });
      await drawEngagement();
      expect(reasons()).toEqual([body("on_behalf.mode_b"), body("on_behalf.no_letter")]);

      /* Acting for the founder under a letter whose end date has passed: one reason. */
      next();
      engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER, authorityExpiresAt: "2020-01-01T00:00:00.000Z" });
      await drawEngagement();
      expect(reasons()).toEqual([body("on_behalf.letter_ended")]);

      /* The list of vehicles refused by the server, and a vehicle refused by the server: the sentence of the code,
         under the line that says the list could not be loaded, and as the second line of the message. */
      engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER });
      for (const [code, line] of ON_BEHALF.slice(0, 2)) {
        next();
        table[VEHICLES] = refused(403, code, SERVER_WORDS);
        await drawEngagement();
        expect((await screen.findByTestId("mf-sob-error-message")).textContent, code).toBe(body(line));
        expect(screen.queryByTestId("mf-sob-empty")).toBeNull();

        next();
        table[VEHICLES] = ok({ spvOnBehalf: [] });
        table[VEHICLE] = refused(403, code, SERVER_WORDS);
        await drawEngagement();
        fireEvent.change(await screen.findByTestId("mf-sob-name"), { target: { value: "Acme Robotics SPV I" } });
        fireEvent.change(screen.getByTestId("mf-sob-jurisdiction"), { target: { value: "Delaware" } });
        fireEvent.change(screen.getByTestId("mf-sob-carry-basis"), { target: { value: "whole fund" } });
        fireEvent.click(screen.getByTestId("mf-sob-submit"));
        expect(await nextToast(), code).toEqual({ variant: "destructive", title: "Could not create the vehicle", description: body(line) });
        expect(document.body.textContent).not.toContain(SERVER_WORDS);
      }

      /* The two sentences that give a next step name the buttons the page has. */
      next();
      engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER });
      guidanceMode = "unavailable";
      await drawEngagement();
      const ask = text("mf-actions-handover") ?? "";
      const move = text("mf-actions-change-mode") ?? "";
      expect(ask).toBe("Ask the founder to confirm the change");
      expect(move).toBe("Move to Mode B");
      expect(copyBody("on_behalf.no_letter")).toContain(ask);
      expect(copyBody("on_behalf.letter_ended")).toContain(ask);
      expect(copyBody("on_behalf.letter_ended")).toContain(move);
    }, 60_000);

    it(`7. the Founder CRM tab with no rows shows the empty row and the note, ${how}`, async () => {
      guidanceMode = mode;
      /* The read of the tabs answers with no row of the tab "Founder CRM". */
      layers = [{ id: FIRM_ROW, contact_ref: `company:${COMPANY}`, contactName: "Acme Robotics", layer: "partner", engagement_id: ENGAGEMENT, updated_at: "2026-09-02T12:00:00.000Z" }];
      await drawEngagement();
      await screen.findByTestId(`mf-layer-row-${FIRM_ROW}`);
      fireEvent.click(screen.getByTestId("mf-layer-tab-founder"));
      await screen.findByTestId("mf-layer-table-founder");
      expect(text("mf-layer-empty")).toBe(body("tab_no_contacts"));
      expect(text("mf-layer-note")).toBe(body("founder_tab_note"));
      expect(document.querySelectorAll('[data-testid^="mf-layer-row-"]')).toHaveLength(0);
      if (mode === "unavailable") {
        expect(text("mf-layer-empty")).toBe("No contacts on this tab.");
        expect(text("mf-layer-note")).toBe(FOUNDER_TAB_NOTE);
      }
    });

    it(`8. the Founder CRM tab with a row of a funded commitment shows the investor and the same note, ${how}`, async () => {
      guidanceMode = mode;
      layers = [
        { id: INVESTOR_ROW, contact_ref: "investor:inv_5e7a9c1b-2d4f-4a6b-8c0e-3f5b7d9a1c2e", contactName: "Harbour Lane Capital", layer: "founder", engagement_id: ENGAGEMENT, updated_at: "2026-09-02T12:00:00.000Z" },
        { id: FIRM_ROW, contact_ref: `company:${COMPANY}`, contactName: "Acme Robotics", layer: "partner", engagement_id: ENGAGEMENT, updated_at: "2026-09-02T12:00:00.000Z" },
      ];
      await drawEngagement();
      fireEvent.click(screen.getByTestId("mf-layer-tab-founder"));
      await screen.findByTestId("mf-layer-table-founder");
      const row = await screen.findByTestId(`mf-layer-row-${INVESTOR_ROW}`);
      expect(row.querySelector("td")?.textContent).toBe("Harbour Lane Capital");
      expect(screen.queryByTestId("mf-layer-empty")).toBeNull();
      expect(text("mf-layer-note")).toBe(body("founder_tab_note"));
      if (mode === "unavailable") expect(text("mf-layer-note")).toBe(FOUNDER_TAB_NOTE);
      /* The firm's own row, in the same answer, is not drawn on this tab. */
      expect(screen.queryByTestId(`mf-layer-row-${FIRM_ROW}`)).toBeNull();
      expect(document.querySelectorAll('[data-testid^="mf-layer-row-"]')).toHaveLength(1);
    });
  }

  it("2. a reply code outside the table of stored lines reads as before", async () => {
    engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER });
    const others: Array<[Reply, string]> = [
      /* A code with a typed sentence of the page. */
      [refused(404, "ENGAGEMENT_NOT_FOUND", "not found"), "That engagement no longer exists, or is not attributed to your firm."],
      /* A code the page does not know, with a sentence from the server. */
      [refused(409, "SOME_OTHER_REFUSAL", "The engagement could not be changed at this time."), "The engagement could not be changed at this time."],
      /* A failure on the server's side: the general sentence, and never the server's own. */
      [refused(500, "STRICT_PERSIST_FAILED", `mf_engagement.${ENGAGEMENT}: 0 rows`), "Something went wrong on our side. Please try again."],
    ];
    for (const [reply, sentence] of others) {
      next();
      table[MODE] = reply;
      await drawEngagement();
      fireEvent.click(screen.getByTestId("mf-actions-change-mode"));
      expect(await nextToast()).toEqual({ variant: "destructive", title: "Could not change the mode", description: sentence });
    }
  });

  it("5. the list of reasons, asked with the engagement alone, returns the sentences of the exported table", () => {
    expect(Object.keys(SPV_ON_BEHALF_GATE_COPY).sort()).toEqual([
      "AUTHORITY_ARTIFACT_EXPIRED", "AUTHORITY_ARTIFACT_REQUIRED", "DELEGATED_AGENCY_REQUIRED", "ENGAGEMENT_MODE_NOT_A",
      "ENGAGEMENT_NOT_ACTIVE", "ENGAGEMENT_NOT_FOUND", "SPV_WRITE_AUTHORITY_REQUIRED",
    ]);
    /* Five values of the table are the words of their stored lines in the copy. */
    for (const [code, line, words] of ON_BEHALF) {
      expect(SPV_ON_BEHALF_GATE_COPY[code], code).toBe(copyBody(line));
      expect(SPV_ON_BEHALF_GATE_COPY[code], code).toBe(words);
    }
    expect(localSpvOnBehalfBlockers(asEngagement({ mode: "B" }))).toEqual([
      SPV_ON_BEHALF_GATE_COPY.ENGAGEMENT_MODE_NOT_A,
      SPV_ON_BEHALF_GATE_COPY.AUTHORITY_ARTIFACT_REQUIRED,
    ]);
    expect(localSpvOnBehalfBlockers(asEngagement({ mode: "A", status: "LAPSED", authorityArtifactRef: LETTER, authorityExpiresAt: "2020-01-01T00:00:00.000Z" }))).toEqual([
      SPV_ON_BEHALF_GATE_COPY.ENGAGEMENT_NOT_ACTIVE,
      SPV_ON_BEHALF_GATE_COPY.AUTHORITY_ARTIFACT_EXPIRED,
    ]);
    expect(localSpvOnBehalfBlockers(asEngagement({ mode: "A", authorityArtifactRef: LETTER }))).toEqual([]);
    /* With a second argument, the sentence it gives for a code is used, and the table's for a code it leaves out. */
    expect(localSpvOnBehalfBlockers(asEngagement({ mode: "B", status: "LAPSED" }), (code) => (code === "ENGAGEMENT_MODE_NOT_A" ? "Other words." : null))).toEqual([
      SPV_ON_BEHALF_GATE_COPY.ENGAGEMENT_NOT_ACTIVE,
      "Other words.",
      SPV_ON_BEHALF_GATE_COPY.AUTHORITY_ARTIFACT_REQUIRED,
    ]);
  });

  it("6. under General CRM the note is its own line, and under Partner CRM there is none", async () => {
    await drawEngagement();
    expect(screen.getByTestId("mf-layer-table-partner")).toBeTruthy();
    expect(screen.queryByTestId("mf-layer-note")).toBeNull();
    fireEvent.click(screen.getByTestId("mf-layer-tab-general"));
    await screen.findByTestId("mf-layer-table-general");
    expect(text("mf-layer-note")).toBe(GENERAL_TAB_NOTE);
    expect(copyBody("tabs_empty_note")).toBe(GENERAL_TAB_NOTE);
    expect(text("mf-layer-note")).not.toBe(FOUNDER_TAB_NOTE);
    fireEvent.click(screen.getByTestId("mf-layer-tab-partner"));
    await screen.findByTestId("mf-layer-table-partner");
    expect(screen.queryByTestId("mf-layer-note")).toBeNull();
  });

  it("9. the note under the Founder CRM tab claims nothing the program contradicts", () => {
    const note = PARTNER_WAVE_H_SEED["partner.workspace.managed_founders.founder_tab_note"].body;
    expect(note).toBe(FOUNDER_TAB_NOTE);
    expect(note).toContain("from this tab");
    expect(note).toContain("only if your firm has recorded a funded commitment");
    for (const absent of ["cannot see", "cannot change", "stays empty"]) expect(note, absent).not.toContain(absent);

    /* One place in the program writes a row of this tab. A second writer is seen here before the note becomes
       false. */
    const store = fs.readFileSync(path.resolve(__dirname, "../../../../../server/managedFounderStore.ts"), "utf8");
    const calls = [...store.matchAll(/this\.setLayerMembership\(([^;]*?)\);/g)].map((m) => ({ at: m.index ?? 0, args: m[1] }));
    expect(calls.length).toBeGreaterThan(1);
    const founderCalls = calls.filter((c) => /,\s*"founder"\s*,/.test(c.args));
    expect(founderCalls).toHaveLength(1);
    /* Every call names its tab as a word in quotes, so none can name this tab through a value this scan misses. */
    for (const c of calls) expect(/,\s*"(partner|general|founder)"\s*,/.test(c.args), c.args).toBe(true);
    /* The one call stands inside the function that records a funded commitment: after its first line, and
       before the first line of the next function of the store. */
    const start = store.indexOf("\n  softCircleGraduate(\n");
    expect(start).toBeGreaterThan(0);
    const after = /\n  [a-zA-Z]+\(\n/g;
    after.lastIndex = start + 1;
    const nextFunction = after.exec(store);
    expect(nextFunction).not.toBeNull();
    expect(founderCalls[0].at).toBeGreaterThan(start);
    expect(founderCalls[0].at).toBeLessThan(nextFunction!.index);
  });

  it("10. a revised line on the missing letter shows in the note beside the fields and in the panel below, both", async () => {
    const REVISED = "Revised words: this engagement has no signed letter on record.";
    guidanceMode = "approved";
    revised = { "on_behalf.no_letter": REVISED };
    engagement = engagementRow({ mode: "A", authorityArtifactRef: null });
    await drawEngagement();
    await waitFor(() => expect(text("mf-detail-authority-note")).toBe(REVISED));
    expect(reasons()).toEqual([REVISED]);
    expect(document.body.textContent).not.toContain(copyBody("on_behalf.no_letter"));
    /* Without a record the two places show the words of the copy. */
    next();
    guidanceMode = "unavailable";
    await drawEngagement();
    expect(text("mf-detail-authority-note")).toBe(copyBody("on_behalf.no_letter"));
    expect(reasons()).toEqual([copyBody("on_behalf.no_letter")]);
    /* With a letter on record the note is absent. */
    next();
    engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER });
    await drawEngagement();
    expect(screen.queryByTestId("mf-detail-authority-note")).toBeNull();
  });

  it("11. the form that creates an engagement, given one of the four codes, shows the sentence of the copy and not the server's message", async () => {
    /* The form's reader is not asked for these four lines, so an approved record for one of them is not what the
       form shows: it shows the words of the copy. */
    guidanceMode = "approved";
    for (const [status, code, line, words] of LETTER_REFUSALS) {
      next();
      guidanceUrls = [];
      table[CREATE] = refused(status, code, SERVER_WORDS);
      await openForm();
      fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
      fireEvent.click(screen.getByTestId("mf-create-submit"));
      const shown = (await screen.findByTestId("mf-create-error")).textContent;
      expect(shown, code).toBe(words);
      expect(shown, code).toBe(copyBody(line));
      expect(shown, code).not.toBe(recordBody(line));
      expect(document.body.textContent).not.toContain(SERVER_WORDS);
      expect((await nextToast()).description, code).toBe(words);
      /* The list and its form did not ask for the line. */
      expect(linesAsked()).not.toContain(line);
      expect(linesAsked()).toContain("create_not_saved");
    }
  }, 60_000);
});
