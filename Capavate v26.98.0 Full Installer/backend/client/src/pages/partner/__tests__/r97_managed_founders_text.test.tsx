/**
 * Release 26.97.0 · the words of the Managed Founders page, read from the guidance records.
 *
 * The real page is drawn. Every request goes through the real `apiRequest`, with `fetch` answering; nothing is
 * asked of a live server. The text read is answered in one of three ways: never (the reader is still loading),
 * 503 (not available), or with approved records whose words differ from the bundled ones.
 *
 *   • every line of the page is drawn at its place with the bundled words while the reader loads and on a 503
 *   • an approved record replaces the bundled words
 *   • nothing is requested before the partner identity is known
 *   • where the new lines sit among the elements that were already there
 *   • the toast after a change of mode
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerManagedFounders from "../PartnerManagedFounders";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";
import { readAs, GREENWICH } from "./r98_reader_clock";

/* ── What is set by hand ───────────────────────────────────────────────────── */

type RoleMode = "managing_partner" | "pending" | "refused";
const dial = vi.hoisted(() => ({ role: "managing_partner" as string, route: null as string | null }));
const toastMock = vi.hoisted(() => vi.fn());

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
        partnerId: "ac_consortium_partner_5d2f80a1b9c3",
        tier: "builder",
        subRole: dial.role,
        identity: { userId: "u_r97_text", email: "person@example.com", name: "Northside Partners" },
      },
    };
  },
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

const ENGAGEMENT = "mfeng_9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const SECOND = "mfeng_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const COMPANY = "co_3c5e7a91-2b4d-4f6a-8c0e-1d3f5b7a9c2e";
const REQUEST = "mfho_6e8a0c24-3b5d-4f7a-9c1e-2d4f6b8a0c3e";

type Row = Record<string, unknown>;
function engagementRow(over: Row = {}): Row {
  return {
    id: ENGAGEMENT, companyId: COMPANY, companyName: "Acme Robotics", mode: "B", status: "ACTIVE",
    authorityArtifactRef: null, authorityExpiresAt: null, trialExpiresAt: null, chapterId: null, matterId: null,
    createdAt: "2026-08-01T00:00:00.000Z",
    ...over,
  };
}
const LETTER = "Engagement letter, Acme Robotics, 3 March 2026";

/* ── The transport ─────────────────────────────────────────────────────────── */

const P = "partner.workspace.";
const MF = "managed_founders.";
const BUNDLED: Readonly<Record<string, { readonly title: string | null; readonly body: string }>> = { ...PARTNER_WAVE_F_SEED, ...PARTNER_WAVE_G_SEED, ...PARTNER_WAVE_H_SEED };
const bundledBody = (suffix: string) => BUNDLED[P + MF + suffix].body;
const bundledTitle = (suffix: string) => BUNDLED[P + MF + suffix].title as string;
/** The words of an approved record in this test: never the bundled ones. */
const recordTitle = (suffix: string) => `Record title of ${suffix};`;
/** The record of the line that names the firm's type keeps the place of the type, as the stored line does. */
const recordBody = (suffix: string) => (suffix === "firm_type_line" ? `Record body of ${suffix}; {type}` : `Record body of ${suffix};`);
/** The lines this page reads for the first time in this release. The other lines of Managed Founders in the
    module of this release are new versions of lines the page already read. */
const NEW_LINES = [
  "create_starts_advising", "create_not_saved", "refusal_founder_must_confirm",
  "request_sent_by_firm", "request_waiting", "refusal_request_not_waiting",
  "ended_by_founder_note", "refusal_reopen_founder_ended", "refusal_reopen_end_unreadable",
  /* The sixteen lines of the wording pass. */
  "founder_tab_note",
  "refusal_mode_a_not_included", "refusal_letter_required", "refusal_letter_ended", "refusal_mode_choice",
  "detail_letter", "detail_letter_ends", "tab_no_contacts",
  "on_behalf.mode_a_not_included", "on_behalf.vehicles_not_included", "on_behalf.mode_b", "on_behalf.no_letter", "on_behalf.letter_ended",
  "firm_type_line", "firm_type_not_recorded", "company_names_unavailable",
];
/** A line of the release before, which the page no longer shows. */
const NO_LONGER_SHOWN = ["trial_note"];
/** Every line of the Managed Founders page, without the prefix, from the keys of both modules. */
const ALL_LINES = Array.from(new Set([...Object.keys(PARTNER_WAVE_G_SEED), ...Object.keys(PARTNER_WAVE_H_SEED)]))
  .filter((k) => k.startsWith(P + MF))
  .map((k) => k.slice((P + MF).length))
  .filter((l) => !NO_LONGER_SHOWN.includes(l) && (P + MF + l in PARTNER_WAVE_G_SEED || NEW_LINES.includes(l)))
  .sort();

type Reply = { status: number; body: unknown };
type Answer = Reply | ((sent: unknown) => Reply | Promise<Reply>);
type GuidanceMode = "loading" | "unavailable" | "approved";
let guidanceMode: GuidanceMode = "unavailable";
let guidanceUrls: string[] = [];
let table: Record<string, Answer> = {};
let calls: Array<{ method: string; path: string; body: unknown }> = [];
let engagement: Row = engagementRow();
let listed: Row[] = [];
let capability: Row = {};
let requests: Row[] = [];

const ok = (body: unknown, status = 200): Reply => ({ status, body });
const refused = (status: number, code: string): Reply => ({ status, body: { error: code } });
const respond = (reply: Reply) => new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "Content-Type": "application/json" } });

const MODE = `PATCH /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/mode`;
const ASK = `POST /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/handover`;
const REOPEN = `POST /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/reopen`;
const CREATE = "POST /api/partner/me/mfcrm/engagements";
const VEHICLES = "GET /api/partner/me/mfcrm/spv-on-behalf";
const PORTFOLIO = "GET /api/partner/me/portfolio";
const CHAPTERS = "GET /api/partner/me/mfcrm/angel/chapters";
const MATTERS = "GET /api/partner/me/mfcrm/law/matters";

function askedIn(url: string): string[] {
  return (new URL(url, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
}

beforeEach(() => {
  dial.role = "managing_partner";
  dial.route = null;
  toastMock.mockReset();
  guidanceMode = "unavailable";
  guidanceUrls = [];
  calls = [];
  engagement = engagementRow();
  listed = [engagementRow(), engagementRow({ id: SECOND, companyId: "co_8d0f2b46-4c6e-4a8b-9d1f-3e5a7c9b1d4f", companyName: "Borealis Labs", mode: "A", authorityArtifactRef: LETTER })];
  capability = {
    partnerId: "ac_consortium_partner_5d2f80a1b9c3", partnerType: "accounting", classified: true, delegatedAgency: true,
    spvWriteAuthority: true, advisoryCoseat: true, sourcesCapital: true, updatedAt: "2026-08-01T00:00:00.000Z",
  };
  requests = [];
  table = {
    "GET /api/partner/me/mfcrm/capability": () => ok({ capability }),
    "GET /api/partner/me/mfcrm/dashboard": ok({
      classified: true, partnerType: "accounting",
      engagements: { total: 2, active: 2, modeA: 1, modeB: 1, lapsed: 0 }, openCrossoverFlags: 0, queuedPushes: 0,
    }),
    "GET /api/partner/me/mfcrm/engagements": () => ok({ engagements: listed }),
    [`GET /api/partner/me/mfcrm/engagements/${ENGAGEMENT}`]: () => ok({ engagement, trial: null }),
    [`GET /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/events`]: ok({ events: [] }),
    [`GET /api/partner/me/mfcrm/layers/${COMPANY}`]: ok({ layers: [] }),
    "GET /api/partner/me/mfcrm/handovers": () => ok({ handovers: requests }),
    "GET /api/partner/me/mfcrm/spv-on-behalf": ok({ spvOnBehalf: [] }),
    "GET /api/partner/me/portfolio": ok({ portfolio: [{ companyId: COMPANY, companyName: "Acme Robotics", onboarding: { state: "registered" } }] }),
  };
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: { method?: string; body?: unknown }) => {
    const full = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    const address = full.split("?")[0];
    if (address === "/api/guidance") {
      guidanceUrls.push(full);
      if (guidanceMode === "loading") return new Promise<Response>(() => undefined);
      if (guidanceMode === "unavailable") return respond({ status: 503, body: { ok: false } });
      const records: Record<string, unknown> = {};
      for (const k of askedIn(full)) {
        if (!k.startsWith(P + MF) || !(k in BUNDLED)) continue;
        const s = k.slice((P + MF).length);
        records[k] = { title: recordTitle(s), body: recordBody(s), why: null, example: null, ruleReference: null, glossaryKeys: null, version: 2 };
      }
      return respond(ok({ ok: true, records, missing: [] }));
    }
    let sent: unknown = null;
    if (typeof init?.body === "string") { try { sent = JSON.parse(init.body); } catch { sent = init.body; } }
    calls.push({ method, path: address, body: sent });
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
const paragraphs = (testid: string) => Array.from(screen.getByTestId(testid).querySelectorAll("p")).map((p) => p.textContent);
/** The sentences of the list of reasons why no vehicle can be created under this engagement. */
const reasons = () => screen.getAllByTestId("mf-sob-blocker").map((li) => li.textContent);
/** The labels of the five fields of one engagement, in their order. */
const fieldLabels = () => Array.from(screen.getByTestId("mf-detail").querySelector("dl")?.querySelectorAll("dt") ?? []).map((dt) => dt.textContent);
const linesOf = (words: string) => words.split("\n").filter((line) => line.trim().length > 0);
type Toast = { title?: unknown; description?: unknown; variant?: string };
async function nextToast(): Promise<Toast> {
  await waitFor(() => expect(toastMock).toHaveBeenCalled());
  const said = toastMock.mock.calls[toastMock.mock.calls.length - 1][0] as Toast;
  toastMock.mockReset();
  return said;
}
/** The keys of this page that have been requested so far, without the prefix, sorted. */
function linesAsked(): string[] {
  const all = new Set<string>();
  for (const u of guidanceUrls) for (const k of askedIn(u)) if (k.startsWith(P + MF)) all.add(k.slice((P + MF).length));
  return Array.from(all).sort();
}
async function settled() {
  await new Promise((r) => setTimeout(r, 40));
}

/** Approved records arrive a moment after a drawing; the bundled words are there at once. */
async function wordsRead() {
  if (guidanceMode === "approved") await settled();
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

/**
 * Draws every state of the page in turn and compares each line, at its place, with the words given for it.
 * Returns the lines it has compared, so the caller can hold the list against every line of the page.
 */
async function everyLineAtItsPlace(title: (s: string) => string, body: (s: string) => string): Promise<string[]> {
  const proven = new Set<string>();
  const at = (suffix: string, drawn: string | null | undefined, expected: string = body(suffix)) => {
    expect(drawn, suffix).toBe(expected);
    proven.add(suffix);
  };

  /* The list. */
  dial.route = null;
  draw();
  await screen.findByTestId("mf-table");
  await wordsRead();
  expect(screen.getByTestId("managed-founders-intro").firstElementChild?.textContent).toBe(title("intro"));
  expect(paragraphs("managed-founders-intro")).toEqual(linesOf(body("intro")));
  proven.add("intro");
  expect(paragraphs("managed-founders-who-pays")).toEqual([title("who_pays"), ...linesOf(body("who_pays"))]);
  proven.add("who_pays");
  at("tile_conflicts_note", (await screen.findByTestId("mf-tile-conflicts-note")).textContent);
  at("mode_b", screen.getByTestId(`mf-row-${ENGAGEMENT}`).querySelector('[data-testid="mf-mode-badge-B"]')?.textContent);
  at("mode_a", screen.getByTestId(`mf-row-${SECOND}`).querySelector('[data-testid="mf-mode-badge-A"]')?.textContent);
  /* The line beside the button that opens the form names the firm's type. */
  await waitFor(() => at("firm_type_line", text("mf-capability-summary"), body("firm_type_line").replace("{type}", "Accounting firm")));

  /* The same line for a firm with no type recorded. */
  next();
  capability = { ...capability, partnerType: null, classified: false };
  dial.route = null;
  draw();
  await screen.findByTestId("mf-table");
  await wordsRead();
  await waitFor(() => at("firm_type_not_recorded", text("mf-capability-summary"), body("firm_type_line").replace("{type}", body("firm_type_not_recorded"))));
  capability = { ...capability, partnerType: "accounting", classified: true };

  /* The list with no engagement. */
  next();
  listed = [];
  dial.route = null;
  draw();
  const empty = await screen.findByTestId("partner-empty-state");
  await wordsRead();
  expect(empty.textContent).toContain(title("empty"));
  expect(empty.textContent).toContain(body("empty"));
  proven.add("empty");

  /* The form that creates an engagement. */
  next();
  await openForm();
  at("company_placeholder", screen.getByTestId("mf-create-company").getAttribute("placeholder"));
  at("company_help", text("mf-create-company-help"));
  /* A new engagement starts as Advising (Mode B): the cell says so, and offers no choice. */
  const startsAdvising = screen.getByTestId("mf-create-starts-advising");
  expect(startsAdvising.previousElementSibling?.textContent).toBe(title("create_starts_advising"));
  at("create_starts_advising", startsAdvising.textContent);
  expect(startsAdvising.nextElementSibling).toBe(screen.getByTestId("mf-create-mode-help"));
  at("mode_help", text("mf-create-mode-help"));

  /* The form when the names of the firm's companies cannot be read. */
  next();
  table[PORTFOLIO] = refused(500, "READ_FAILED");
  await openForm();
  fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
  await waitFor(() => at("company_names_unavailable", paragraphs("mf-create-company-summary")[2]));
  expect(paragraphs("mf-create-company-summary")).toHaveLength(3);
  table[PORTFOLIO] = ok({ portfolio: [{ companyId: COMPANY, companyName: "Acme Robotics", onboarding: { state: "registered" } }] });

  /* The six refusals of the form. */
  const formRefusals: Array<[number, string, string]> = [
    [403, "CAPABILITY_UNCLASSIFIED", "refusal_unclassified"],
    [404, "COMPANY_NOT_FOUND_OR_NOT_ATTRIBUTED", "refusal_not_attributed"],
    [400, "CHAPTER_NOT_FOUND", "refusal_chapter"],
    [400, "MATTER_NOT_FOUND", "refusal_matter"],
    [409, "FOUNDER_CONFIRMATION_REQUIRED", "refusal_founder_must_confirm"],
    [503, "WRITE_NOT_DURABLE", "create_not_saved"],
  ];
  for (const [status, code, line] of formRefusals) {
    next();
    table[CREATE] = refused(status, code);
    await openForm();
    fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
    fireEvent.click(screen.getByTestId("mf-create-submit"));
    at(line, (await screen.findByTestId("mf-create-error")).textContent);
  }

  /* The chapter and the matter. */
  next();
  capability = { ...capability, partnerType: "angel_network" };
  table[CHAPTERS] = ok({ chapters: [] });
  await openForm();
  at("chapter_empty", (await screen.findByTestId("mf-create-chapter-empty")).textContent);
  at("chapter_none", screen.getByTestId("mf-create-chapter").querySelector("option")?.textContent);
  next();
  table[CHAPTERS] = refused(500, "READ_FAILED");
  await openForm();
  at("scope_unavailable", (await screen.findByTestId("mf-create-chapter-unavailable")).textContent);
  next();
  capability = { ...capability, partnerType: "law" };
  table[MATTERS] = ok({ matters: [] });
  await openForm();
  fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
  at("matter_empty", (await screen.findByTestId("mf-create-matter-empty")).textContent);
  at("matter_none", screen.getByTestId("mf-create-matter").querySelector("option")?.textContent);
  capability = { ...capability, partnerType: "accounting" };

  /* The page of one engagement, advising, with a waiting request. The day of the request is typed below from an
     instant, so the reader stands at Greenwich from here on, wherever the runner stands. */
  next();
  readAs(GREENWICH);
  requests = [{ id: REQUEST, engagementId: ENGAGEMENT, direction: "B_TO_A", initiatorParty: "partner", status: "initiated", createdAt: "2026-09-02T12:00:00.000Z", confirmedAt: null }];
  await drawEngagement();
  at("change_heading", screen.getByTestId("mf-actions").querySelector("h3")?.textContent);
  expect(text("mf-actions-mode-help")).toBe(body("mode_help"));
  at("change_help", text("mf-actions-change-help"));
  at("authority_label", screen.getByTestId("mf-actions").querySelector('label[for="mf-act-artifact"]')?.textContent);
  at("authority_placeholder", screen.getByTestId("mf-actions-artifact").getAttribute("placeholder"));
  at("authority_help", text("mf-actions-artifact-help"));
  at("ask_founder_button", text("mf-actions-handover"));
  at("client_link", text("mf-detail-client-link"));
  at("requests_waiting", (await screen.findByTestId("mf-handovers-pending")).firstElementChild?.textContent);
  const rowWords = screen.getByTestId(`mf-handover-row-${REQUEST}`).querySelector("span")?.textContent ?? "";
  at("request_sent_by_firm", rowWords, `Mode B → Mode A · ${body("request_sent_by_firm")} · 2 Sep 2026`);
  at("request_waiting", text(`mf-handover-awaiting-founder-${REQUEST}`));
  expect(text("mf-mode-badge-B")).toBe(body("mode_b"));
  /* The labels of the two fields of the signed letter. The other three labels are typed. */
  const labels = fieldLabels();
  expect(labels).toHaveLength(5);
  at("detail_letter", labels[0]);
  at("detail_letter_ends", labels[1]);
  /* An engagement that is advising and has no letter: the two reasons why no vehicle can be created under it. */
  const twoReasons = reasons();
  expect(twoReasons).toHaveLength(2);
  at("on_behalf.mode_b", twoReasons[0]);
  at("on_behalf.no_letter", twoReasons[1]);
  /* The two tabs that are not the firm's own: each has its own line under the table, and the same empty row. */
  fireEvent.click(screen.getByTestId("mf-layer-tab-general"));
  at("tabs_empty_note", (await screen.findByTestId("mf-layer-note")).textContent);
  at("tab_no_contacts", screen.getByTestId("mf-layer-empty").textContent);
  fireEvent.click(screen.getByTestId("mf-layer-tab-founder"));
  await screen.findByTestId("mf-layer-table-founder");
  at("founder_tab_note", screen.getByTestId("mf-layer-note").textContent);
  expect(screen.getByTestId("mf-layer-empty").textContent).toBe(body("tab_no_contacts"));

  /* The request to the founder: while it runs, when it is sent, and when it is refused. */
  let release: (reply: Reply) => void = () => undefined;
  table[ASK] = () => new Promise<Reply>((resolve) => { release = resolve; });
  fireEvent.change(screen.getByTestId("mf-actions-artifact"), { target: { value: LETTER } });
  fireEvent.click(screen.getByTestId("mf-actions-handover"));
  await waitFor(() => at("ask_founder_sending", text("mf-actions-handover")));
  release(ok({ handover: { id: REQUEST, status: "initiated" } }, 201));
  expect(await nextToast()).toEqual({ title: title("ask_founder_done"), description: body("ask_founder_done") });
  proven.add("ask_founder_done");
  table[ASK] = refused(409, "HANDOVER_ALREADY_OPEN");
  await waitFor(() => expect(text("mf-actions-handover")).toBe(body("ask_founder_button")));
  fireEvent.click(screen.getByTestId("mf-actions-handover"));
  expect(await nextToast()).toEqual({ variant: "destructive", title: body("ask_founder_failed"), description: body("refusal_request_open") });
  proven.add("ask_founder_failed");
  proven.add("refusal_request_open");
  /* Six more refusals of the request: an end date that cannot be read, a request that is no longer waiting, and
     the four that concern the signed letter and the choice of mode. */
  const askRefusals: Array<[number, string, string]> = [
    [400, "AUTHORITY_EXPIRY_UNREADABLE", "refusal_expiry_unreadable"],
    [409, "HANDOVER_NOT_PENDING", "refusal_request_not_waiting"],
    [403, "DELEGATED_AGENCY_REQUIRED", "refusal_mode_a_not_included"],
    [403, "AUTHORITY_ARTIFACT_REQUIRED", "refusal_letter_required"],
    [409, "AUTHORITY_ARTIFACT_EXPIRED", "refusal_letter_ended"],
    [400, "INVALID_MODE", "refusal_mode_choice"],
  ];
  for (const [status, code, line] of askRefusals) {
    table[ASK] = refused(status, code);
    await waitFor(() => expect(text("mf-actions-handover")).toBe(body("ask_founder_button")));
    fireEvent.click(screen.getByTestId("mf-actions-handover"));
    expect(await nextToast()).toEqual({ variant: "destructive", title: body("ask_founder_failed"), description: body(line) });
    proven.add(line);
  }
  /* An engagement that is advising has no button that changes the mode at once. */
  expect(screen.queryByTestId("mf-actions-change-mode")).toBeNull();

  /* The change of mode, from an engagement that is acting for the founder: made, and its refusal. */
  next();
  requests = [];
  engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER });
  await drawEngagement();
  table[MODE] = () => ok({ engagement: engagementRow({ mode: "B" }) });
  fireEvent.click(screen.getByTestId("mf-actions-change-mode"));
  expect(await nextToast()).toEqual({ title: "Engagement moved to Mode B", description: body("mode_meaning") });
  proven.add("mode_meaning");
  table[MODE] = refused(409, "ENGAGEMENT_NOT_ACTIVE");
  await waitFor(() => expect(text("mf-actions-change-mode")).toBe("Move to Mode B"));
  fireEvent.click(screen.getByTestId("mf-actions-change-mode"));
  expect(await nextToast()).toEqual({ variant: "destructive", title: "Could not change the mode", description: body("refusal_not_active") });
  proven.add("refusal_not_active");

  /* An engagement that is acting for the founder under a letter whose end date has passed: the one reason why no
     vehicle can be created under it. */
  next();
  engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER, authorityExpiresAt: "2020-01-01T00:00:00.000Z" });
  await drawEngagement();
  const oneReason = reasons();
  expect(oneReason).toHaveLength(1);
  at("on_behalf.letter_ended", oneReason[0]);

  /* The list of vehicles refused by the server for a firm that may not act for a founder, and for a firm that may
     not create vehicles: the sentence stands under the line that says the list could not be loaded. */
  engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER });
  const listRefusals: Array<[string, string]> = [
    ["DELEGATED_AGENCY_REQUIRED", "on_behalf.mode_a_not_included"],
    ["SPV_WRITE_AUTHORITY_REQUIRED", "on_behalf.vehicles_not_included"],
  ];
  for (const [code, line] of listRefusals) {
    next();
    table[VEHICLES] = refused(403, code);
    await drawEngagement();
    at(line, (await screen.findByTestId("mf-sob-error-message")).textContent);
  }
  table[VEHICLES] = ok({ spvOnBehalf: [] });

  /* An engagement that is not active, and one that has ended. */
  next();
  requests = [];
  engagement = engagementRow({ status: "LAPSED" });
  await drawEngagement();
  at("not_active", text("mf-actions-not-active"));
  next();
  engagement = engagementRow({ status: "TERMINATED", reopenAllowedForPartner: true });
  await drawEngagement();
  at("ended_note", text("mf-actions-not-active"));
  next();
  engagement = engagementRow({ status: "TERMINATED", reopenAllowedForPartner: false, endedByFounder: true });
  await drawEngagement();
  at("ended_by_founder_note", text("mf-actions-not-active"));
  expect(screen.queryByTestId("mf-actions-reopen")).toBeNull();
  engagement = engagementRow({ status: "TERMINATED", reopenAllowedForPartner: true });

  /* The nine results of a reopen that have a line of this page. */
  const reopenResults: Array<[Reply, string]> = [
    [refused(409, "REOPEN_COMPANY_NOT_LINKED"), "refusal_reopen_not_linked"],
    [refused(409, "ENGAGEMENT_LAPSED_BEFORE_END"), "refusal_reopen_lapsed"],
    [refused(409, "ENGAGEMENT_ENDED_BY_FOUNDER"), "refusal_reopen_founder_ended"],
    [refused(409, "ENGAGEMENT_END_NOT_READABLE"), "refusal_reopen_end_unreadable"],
    [refused(403, "COMPANY_NOT_REGISTERED"), "refusal_reopen_not_registered"],
    [refused(409, "REFERRAL_CONVERSION_PENDING"), "refusal_reopen_referral_pending"],
    [refused(409, "REOPEN_NOT_AVAILABLE"), "refusal_reopen_other_record"],
    [refused(503, "COMPANY_ONBOARDING_UNAVAILABLE"), "refusal_reopen_unavailable"],
    [ok({ engagement: engagementRow({ status: "ACTIVE" }), changed: false }), "refusal_reopen_already_active"],
  ];
  for (const [reply, line] of reopenResults) {
    next();
    table[REOPEN] = reply;
    await drawEngagement();
    fireEvent.click(screen.getByTestId("mf-actions-reopen"));
    fireEvent.click(await screen.findByTestId("mf-reopen-confirm"));
    at(line, String((await nextToast()).description));
  }
  next();
  return Array.from(proven).sort();
}

/* ── The cases ─────────────────────────────────────────────────────────────── */

describe("r97 the words of the Managed Founders page", () => {
  it("the page has sixty-eight lines, and the two shown as examples below read as the build document gives them", () => {
    expect(ALL_LINES).toHaveLength(68);
    for (const l of NEW_LINES) {
      expect(P + MF + l in PARTNER_WAVE_H_SEED, l).toBe(true);
      expect(ALL_LINES).toContain(l);
    }
    expect(P + MF + "trial_note" in PARTNER_WAVE_G_SEED).toBe(true);
    expect(ALL_LINES).not.toContain("trial_note");
    expect(bundledTitle("who_pays")).toBe("Who pays");
    expect(bundledBody("who_pays")).toBe("Each company pays its own Capavate subscription. Your firm is not charged for the companies listed here.");
    expect(bundledBody("tile_conflicts_note")).toBe("Open flags recorded for your firm. A law firm's conflict list on Firm Tools is separate.");
  });

  it("while the text read has not answered, every line is drawn at its place with the bundled words", async () => {
    guidanceMode = "loading";
    expect(await everyLineAtItsPlace(bundledTitle, bundledBody)).toEqual(ALL_LINES);
    expect(guidanceUrls.length).toBeGreaterThan(0);
  }, 60_000);

  it("when the text read answers 503, every line is drawn at its place with the bundled words", async () => {
    guidanceMode = "unavailable";
    expect(await everyLineAtItsPlace(bundledTitle, bundledBody)).toEqual(ALL_LINES);
    expect(guidanceUrls.length).toBeGreaterThan(0);
  }, 60_000);

  it("an approved record with different words replaces the bundled words: the introduction, the line on who pays, one refusal, and every other line of the page", async () => {
    guidanceMode = "approved";
    /* The three the build document names, on their own. */
    draw();
    await waitFor(() => expect(text("managed-founders-intro")).toBe(recordTitle("intro") + recordBody("intro")));
    expect(paragraphs("managed-founders-who-pays")).toEqual([recordTitle("who_pays"), recordBody("who_pays")]);
    expect(document.body.textContent).not.toContain(bundledBody("who_pays"));
    cleanup();
    table[ASK] = refused(409, "HANDOVER_ALREADY_OPEN");
    await drawEngagement();
    await waitFor(() => expect(text("mf-actions-handover")).toBe(recordBody("ask_founder_button")));
    fireEvent.change(screen.getByTestId("mf-actions-artifact"), { target: { value: LETTER } });
    fireEvent.click(screen.getByTestId("mf-actions-handover"));
    const said = await nextToast();
    expect(said.description).toBe(recordBody("refusal_request_open"));
    expect(said.description).not.toBe(bundledBody("refusal_request_open"));
    cleanup();

    /* The page asked for each of its lines, and for nothing of this page that is not one of them. */
    guidanceUrls = [];
    expect(await everyLineAtItsPlace(recordTitle, recordBody)).toEqual(ALL_LINES);
    expect(linesAsked()).toEqual(ALL_LINES);
  }, 60_000);

  for (const role of ["pending", "refused"] as RoleMode[]) {
    it(`${role}: nothing is requested before the partner identity is known, on the list or on the page of one engagement`, async () => {
      dial.role = role;
      draw();
      await settled();
      expect(guidanceUrls).toEqual([]);
      expect(screen.queryByTestId("managed-founders-who-pays")).toBeNull();

      cleanup();
      dial.route = ENGAGEMENT;
      draw();
      await settled();
      expect(guidanceUrls).toEqual([]);
      expect(calls.filter((c) => c.path.startsWith("/api/partner/me/mfcrm/"))).toEqual([]);
    });
  }

  it("with the identity known, the list requests its own six lines and the create form's, and no line that only the page of one engagement draws", async () => {
    draw();
    await screen.findByTestId("mf-table");
    await settled();
    const asked = linesAsked();
    for (const own of ["empty", "intro", "mode_a", "mode_b", "tile_conflicts_note", "who_pays"]) expect(asked).toContain(own);
    for (const line of asked) expect(ALL_LINES).toContain(line);
    for (const ofTheForm of [
      "create_starts_advising", "create_not_saved", "refusal_founder_must_confirm", "mode_help",
      "firm_type_line", "firm_type_not_recorded", "company_names_unavailable",
    ]) expect(asked).toContain(ofTheForm);
    const engagementPageOnly = [
      "change_heading", "change_help", "ask_founder_button", "ask_founder_sending", "ask_founder_done", "ask_founder_failed",
      "requests_waiting", "tabs_empty_note", "not_active", "ended_note", "client_link", "mode_meaning",
      /* The three lines of the signed letter are read where the letter is entered: on the page of one engagement. */
      "authority_label", "authority_placeholder", "authority_help",
      "request_sent_by_firm", "request_waiting", "ended_by_founder_note",
      ...ALL_LINES.filter((l) => l.startsWith("refusal_reopen_")),
      /* The lines of the wording pass that only the page of one engagement draws. */
      "founder_tab_note", "detail_letter", "detail_letter_ends", "tab_no_contacts",
      "refusal_mode_a_not_included", "refusal_letter_required", "refusal_letter_ended", "refusal_mode_choice",
      ...ALL_LINES.filter((l) => l.startsWith("on_behalf.")),
    ];
    for (const line of engagementPageOnly) expect(asked).not.toContain(line);
    for (const u of guidanceUrls) expect(new URL(u, "http://localhost").searchParams.get("audience")).toBe("partner");
  });

  it("placement: the introduction, then who pays, then the create panel; the tile note inside the third tile; the amber note still last in the grid; the tab note outside the table", async () => {
    draw();
    await screen.findByTestId("mf-table");
    const shell = screen.getByTestId("shell");
    const intro = screen.getByTestId("managed-founders-intro");
    const whoPays = screen.getByTestId("managed-founders-who-pays");
    expect(shell.firstElementChild).toBe(intro);
    expect(intro.nextElementSibling).toBe(whoPays);
    expect(whoPays.nextElementSibling).toBe(screen.getByTestId("mf-create-panel"));
    /* The introduction holds its title and its own lines only. */
    expect(intro.textContent).toBe(bundledTitle("intro") + linesOf(bundledBody("intro")).join(""));

    const grid = await screen.findByTestId("mf-dashboard-widget");
    const tiles = Array.from(grid.children);
    const note = screen.getByTestId("mf-tile-conflicts-note");
    expect(tiles).toHaveLength(5);
    expect(tiles[2].firstElementChild?.textContent).toBe("Open crossover flags");
    expect(tiles[2].lastElementChild).toBe(note);
    const amber = screen.getByTestId("mf-queued-pushes-no-delivery");
    expect(grid.lastElementChild).toBe(amber);
    expect(tiles[3].firstElementChild?.textContent).toBe("Pending sharing requests");
    expect(tiles[3].nextElementSibling).toBe(amber);

    cleanup();
    await drawEngagement();
    /* The firm's own tab has no such line. */
    expect(screen.getByTestId("mf-layer-table-partner")).toBeTruthy();
    expect(screen.queryByTestId("mf-layer-note")).toBeNull();
    const noteOfTab: Record<string, string> = {
      general: "No contacts are recorded on this tab for this company.",
      founder: bundledBody("founder_tab_note"),
    };
    expect(noteOfTab.founder).not.toBe(noteOfTab.general);
    expect(noteOfTab.general).toBe(bundledBody("tabs_empty_note"));
    for (const tab of ["general", "founder"]) {
      fireEvent.click(screen.getByTestId(`mf-layer-tab-${tab}`));
      const tableEl = await screen.findByTestId(`mf-layer-table-${tab}`);
      const tabNote = screen.getByTestId("mf-layer-note");
      expect(tableEl.contains(tabNote)).toBe(false);
      expect(tableEl.parentElement?.contains(tabNote)).toBe(false);
      expect(tableEl.parentElement?.nextElementSibling).toBe(tabNote);
      expect(tabNote.textContent).toBe(noteOfTab[tab]);
      expect(screen.getByTestId("mf-layer-empty").textContent).toBe("No contacts on this tab.");
    }
  });

  it("the toast after a change of mode keeps its title and has the line on the two modes as its second line", async () => {
    engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER });
    table[MODE] = () => ok({ engagement: engagementRow({ mode: "B" }) });
    await drawEngagement();
    fireEvent.click(screen.getByTestId("mf-actions-change-mode"));
    expect(await nextToast()).toEqual({
      title: "Engagement moved to Mode B",
      description: "Mode A: your firm acts for the founder. Mode B: your firm advises; the founder acts.",
    });

    cleanup();
    guidanceMode = "approved";
    await drawEngagement();
    await waitFor(() => expect(text("mf-actions-change-help")).toBe(recordBody("change_help")));
    fireEvent.click(screen.getByTestId("mf-actions-change-mode"));
    expect(await nextToast()).toEqual({ title: "Engagement moved to Mode B", description: recordBody("mode_meaning") });
  });
});
