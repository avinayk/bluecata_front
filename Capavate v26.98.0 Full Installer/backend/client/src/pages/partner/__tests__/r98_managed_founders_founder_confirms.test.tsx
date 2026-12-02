/**
 * The founder alone agrees to Acting for the founder (Mode A): what the Managed Founders page shows and sends.
 *
 * The real page is drawn. Every request goes through the real `apiRequest`, with `fetch` answering from a table;
 * nothing is asked of a live server. Every case runs twice: once with approved records whose words differ from the
 * bundled ones, and once with the text read answered 503, when the page shows the bundled words.
 *
 *   • the form that creates an engagement offers no mode, no letter and no date, and sends none
 *   • which controls an engagement in Mode B and one in Mode A draw
 *   • the refusal "the founder must confirm" shows its sentence and no code
 *   • the page of one engagement says nothing of a trial
 *   • "not created" is shown for one reply of the create form only
 *   • the words of a waiting request
 *   • an engagement the founder ended, and the two refusals of a reopen
 *   • the classes of the form's cell and of the row of actions, at two widths
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerManagedFounders from "../PartnerManagedFounders";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";
import { readAs, GREENWICH } from "./r98_reader_clock";

/* ── What is set by hand ───────────────────────────────────────────────────── */

const dial = vi.hoisted(() => ({ role: "managing_partner" as string, route: null as string | null }));
const toastMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => {
    return {
      ready: true,
      error: null,
      unavailable: false,
      retry: () => undefined,
      identity: {
        partnerId: "ac_consortium_partner_5d2f80a1b9c3",
        tier: "builder",
        subRole: dial.role,
        identity: { userId: "u_r98_confirms", email: "person@example.com", name: "Northside Partners" },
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
const BUNDLED: Readonly<Record<string, { readonly title: string | null; readonly body: string }>> = { ...PARTNER_WAVE_G_SEED, ...PARTNER_WAVE_H_SEED };
const bundledBody = (suffix: string) => BUNDLED[P + MF + suffix].body;
const bundledTitle = (suffix: string) => BUNDLED[P + MF + suffix].title as string;
/** The words of an approved record in this test: never the bundled ones. */
const recordTitle = (suffix: string) => `Record title of ${suffix};`;
const recordBody = (suffix: string) => `Record body of ${suffix};`;
type Reply = { status: number; body: unknown };
type Answer = Reply | ((sent: unknown) => Reply | Promise<Reply>);
type GuidanceMode = "unavailable" | "approved";
let guidanceMode: GuidanceMode = "unavailable";
let table: Record<string, Answer> = {};
let calls: Array<{ method: string; path: string; body: unknown }> = [];
let engagement: Row = engagementRow();
let listed: Row[] = [];
let capability: Row = {};
let requests: Row[] = [];

const ok = (body: unknown, status = 200): Reply => ({ status, body });
const refused = (status: number, code: string, message?: string): Reply => ({ status, body: message === undefined ? { error: code } : { error: code, message } });
const respond = (reply: Reply) => new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "Content-Type": "application/json" } });

const MODE = `PATCH /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/mode`;
const ASK = `POST /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/handover`;
const REOPEN = `POST /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/reopen`;
const CREATE = "POST /api/partner/me/mfcrm/engagements";

function askedIn(url: string): string[] {
  return (new URL(url, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
}

beforeEach(() => {
  dial.role = "managing_partner";
  dial.route = null;
  toastMock.mockReset();
  guidanceMode = "unavailable";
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
    [`GET /api/partner/me/mfcrm/engagements/${ENGAGEMENT}`]: () => ok({ engagement }),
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
type Toast = { title?: unknown; description?: unknown; variant?: string };
async function nextToast(): Promise<Toast> {
  await waitFor(() => expect(toastMock).toHaveBeenCalled());
  const said = toastMock.mock.calls[toastMock.mock.calls.length - 1][0] as Toast;
  toastMock.mockReset();
  return said;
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

const GENERAL = "Something went wrong on our side. Please try again.";
/** A reply code, as the server writes one. */
const REPLY_CODE = /\b[A-Z]{3,}(?:_[A-Z0-9]+)+\b/;
/** The class of a filled button and of an outline one. */
const FILLED = "bg-primary";
const OUTLINE = "[border-color:var(--button-outline)]";
const WIDTHS = [1280, 360];
const shown = () => document.body.textContent ?? "";
function atWidth(pixels: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: pixels });
  window.dispatchEvent(new Event("resize"));
}
async function submitFor(reply: Reply) {
  next();
  table[CREATE] = reply;
  await openForm();
  fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
  fireEvent.click(screen.getByTestId("mf-create-submit"));
  return (await screen.findByTestId("mf-create-error")).textContent;
}

/* ── The cases ─────────────────────────────────────────────────────────────── */

const STORES: Array<[string, GuidanceMode]> = [
  ["with approved records", "approved"],
  ["with the text store unavailable, from the bundled copy", "unavailable"],
];

describe.each(STORES)("r98 the founder confirms Mode A, on the Managed Founders page, %s", (_name, mode) => {
  const body = (suffix: string) => (mode === "approved" ? recordBody(suffix) : bundledBody(suffix));
  const title = (suffix: string) => (mode === "approved" ? recordTitle(suffix) : bundledTitle(suffix));
  beforeEach(() => {
    guidanceMode = mode;
  });

  it("the form offers no mode, no letter, no date, no warning and no trial note; it says how an engagement starts, above the line on the two modes; the request carries no mode and no letter", async () => {
    table[CREATE] = () => ok({ engagement: engagementRow() }, 201);
    await openForm();
    for (const gone of ["mf-create-mode", "mf-create-artifact", "mf-create-artifact-help", "mf-create-artifact-expiry", "mf-create-mode-a-warning", "mf-create-trial-note"]) {
      expect(screen.queryByTestId(gone), gone).toBeNull();
    }
    const form = screen.getByTestId("mf-create-form");
    expect(form.querySelector('input[type="date"]')).toBeNull();
    expect(form.querySelector("select")).toBeNull();
    expect(form.textContent).not.toContain("trial");
    const starts = screen.getByTestId("mf-create-starts-advising");
    expect(starts.previousElementSibling?.tagName).toBe("LABEL");
    expect(starts.previousElementSibling?.textContent).toBe(title("create_starts_advising"));
    expect(starts.textContent).toBe(body("create_starts_advising"));
    expect(starts.nextElementSibling).toBe(screen.getByTestId("mf-create-mode-help"));
    expect(text("mf-create-mode-help")).toBe(body("mode_help"));

    fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
    fireEvent.click(screen.getByTestId("mf-create-submit"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.path === "/api/partner/me/mfcrm/engagements")).toBe(true));
    const sent = calls.find((c) => c.method === "POST" && c.path === "/api/partner/me/mfcrm/engagements")!.body as Record<string, unknown>;
    expect(sent).toEqual({ companyId: COMPANY, chapterId: null, matterId: null });
    for (const absent of ["mode", "authorityArtifactRef", "authorityExpiresAt", "trialDays"]) expect(absent in sent, absent).toBe(false);
  });

  it("an engagement in Mode B shows the two boxes of the letter and one filled button, and no button that changes the mode", async () => {
    await drawEngagement();
    expect(screen.getByTestId("mf-actions-artifact")).toBeTruthy();
    expect((screen.getByTestId("mf-actions-expiry") as HTMLInputElement).type).toBe("date");
    expect(screen.queryByTestId("mf-actions-change-mode")).toBeNull();
    const ask = screen.getByTestId("mf-actions-handover");
    expect(ask.textContent).toBe(body("ask_founder_button"));
    expect(ask.className).toContain(FILLED);
    expect(ask.className).not.toContain(OUTLINE);
    expect(Array.from(ask.parentElement!.querySelectorAll("button"))).toEqual([ask]);
  });

  it("an engagement in Mode A shows Move to Mode B as the filled button and the request as an outline button, and no box of the letter", async () => {
    engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER });
    await drawEngagement();
    const move = screen.getByTestId("mf-actions-change-mode");
    const ask = screen.getByTestId("mf-actions-handover");
    expect(move.textContent).toBe("Move to Mode B");
    expect(move.className).toContain(FILLED);
    expect(ask.textContent).toBe(body("ask_founder_button"));
    expect(ask.className).toContain(OUTLINE);
    expect(ask.className).not.toContain(FILLED);
    expect(Array.from(move.parentElement!.querySelectorAll("button"))).toEqual([move, ask]);
    expect(screen.queryByTestId("mf-actions-artifact")).toBeNull();
    expect(screen.queryByTestId("mf-actions-expiry")).toBeNull();

    table[MODE] = () => ok({ engagement: engagementRow({ mode: "B" }) });
    fireEvent.click(move);
    expect(await nextToast()).toEqual({ title: "Engagement moved to Mode B", description: body("mode_meaning") });
    expect(calls.filter((c) => c.method === "PATCH").map((c) => c.body)).toEqual([{ mode: "B", authorityArtifactRef: null, authorityExpiresAt: null }]);
  });

  it("a reply of 409 FOUNDER_CONFIRMATION_REQUIRED shows its sentence and no code: on the form, in its toast, and after a change of mode", async () => {
    expect(await submitFor(refused(409, "FOUNDER_CONFIRMATION_REQUIRED"))).toBe(body("refusal_founder_must_confirm"));
    expect(await nextToast()).toEqual({ variant: "destructive", title: "Could not create the engagement", description: body("refusal_founder_must_confirm") });
    expect(shown()).not.toMatch(REPLY_CODE);

    next();
    engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER });
    table[MODE] = refused(409, "FOUNDER_CONFIRMATION_REQUIRED");
    await drawEngagement();
    fireEvent.click(screen.getByTestId("mf-actions-change-mode"));
    const said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "Could not change the mode", description: body("refusal_founder_must_confirm") });
    expect(String(said.description)).not.toMatch(REPLY_CODE);
    expect(shown()).not.toMatch(REPLY_CODE);
  });

  it("the page of one engagement says nothing of a trial, also for an engagement stored with a trial date", async () => {
    /* The reader stands at Greenwich, where midnight UTC of 15 December is 15 December: the two forms of the day
       named below are then the two a page would draw for this reader, wherever the runner stands. */
    readAs(GREENWICH);
    engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER, trialExpiresAt: "2026-12-15T00:00:00.000Z" });
    await drawEngagement();
    const page = screen.getByTestId("mf-detail").textContent ?? "";
    expect(page).not.toContain("Trial expires");
    expect(page.toLowerCase()).not.toContain("trial");
    expect(page).not.toContain(new Date("2026-12-15T00:00:00.000Z").toLocaleDateString());
    expect(page).not.toContain("15 Dec 2026");
    /* The first two labels are stored lines: an approved record's words are shown, and without one the bundled words. */
    expect([bundledBody("detail_letter"), bundledBody("detail_letter_ends")]).toEqual(["Signed letter", "Letter ends"]);
    expect(Array.from(screen.getByTestId("mf-detail").querySelectorAll("dt")).map((d) => d.textContent)).toEqual([body("detail_letter"), body("detail_letter_ends"), "Chapter", "Matter", "Created"]);
  });

  it("the form shows that nothing was created for a reply of 503 WRITE_NOT_DURABLE and for no other reply; another panel that receives the same reply shows the general sentence", async () => {
    expect(await submitFor(refused(503, "WRITE_NOT_DURABLE"))).toBe(body("create_not_saved"));
    expect(await nextToast()).toEqual({ variant: "destructive", title: "Could not create the engagement", description: body("create_not_saved") });
    expect(shown()).not.toMatch(REPLY_CODE);

    const others: Reply[] = [
      refused(500, "STRICT_PERSIST_FAILED", `STRICT_PERSIST_FAILED: mf_engagement.${ENGAGEMENT}: 0 rows`),
      refused(503, "LOOKUP_UNAVAILABLE"),
      refused(500, "WRITE_NOT_DURABLE"),
      refused(503, "SERVICE_UNAVAILABLE"),
    ];
    for (const reply of others) {
      expect(await submitFor(reply)).toBe(GENERAL);
      expect(await nextToast()).toEqual({ variant: "destructive", title: "Could not create the engagement", description: GENERAL });
      expect(shown()).not.toContain(body("create_not_saved"));
      expect(shown()).not.toMatch(REPLY_CODE);
      expect(shown()).not.toContain("mf_engagement");
    }

    /* The panel of one engagement: the same reply to a request to the founder, and to a change of mode. */
    next();
    table[ASK] = refused(503, "WRITE_NOT_DURABLE");
    await drawEngagement();
    fireEvent.change(screen.getByTestId("mf-actions-artifact"), { target: { value: LETTER } });
    fireEvent.click(screen.getByTestId("mf-actions-handover"));
    expect(await nextToast()).toEqual({ variant: "destructive", title: body("ask_founder_failed"), description: GENERAL });
    next();
    engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER });
    table[MODE] = refused(503, "WRITE_NOT_DURABLE");
    await drawEngagement();
    fireEvent.click(screen.getByTestId("mf-actions-change-mode"));
    expect(await nextToast()).toEqual({ variant: "destructive", title: "Could not change the mode", description: GENERAL });
    expect(shown()).not.toContain(body("create_not_saved"));
  });

  it("the row of a waiting request reads sent by your firm and waiting for the founder to confirm", async () => {
    /* The day is typed from an instant: the reader stands at Greenwich, wherever the runner stands. */
    readAs(GREENWICH);
    requests = [{ id: REQUEST, engagementId: ENGAGEMENT, direction: "B_TO_A", status: "initiated", initiatorParty: "partner", createdAt: "2026-09-02T12:00:00.000Z" }];
    await drawEngagement();
    const row = await screen.findByTestId(`mf-handover-row-${REQUEST}`);
    const day = "2 Sep 2026";
    expect(row.querySelector("span")?.textContent).toBe(`Mode B → Mode A · ${body("request_sent_by_firm")} · ${day}`);
    expect(text(`mf-handover-awaiting-founder-${REQUEST}`)).toBe(body("request_waiting"));
    if (mode === "unavailable") {
      expect(row.querySelector("span")?.textContent).toBe(`Mode B → Mode A · sent by your firm · ${day}`);
      expect(text(`mf-handover-awaiting-founder-${REQUEST}`)).toBe("waiting for the founder to confirm");
    }
    expect(row.textContent).not.toContain("initiated by");
    expect(row.textContent).not.toContain("awaiting");
  });

  it("an engagement the founder ended shows the founder's sentence and no button to reopen", async () => {
    engagement = engagementRow({ status: "TERMINATED", reopenAllowedForPartner: false, endedByFounder: true });
    await drawEngagement();
    expect(text("mf-actions-not-active")).toBe(body("ended_by_founder_note"));
    expect(screen.queryByTestId("mf-actions-reopen")).toBeNull();
    expect(screen.queryByTestId("mf-actions-end")).toBeNull();

    /* An engagement the firm ended keeps its own sentence. */
    next();
    engagement = engagementRow({ status: "TERMINATED", reopenAllowedForPartner: true, endedByFounder: false });
    await drawEngagement();
    expect(text("mf-actions-not-active")).toBe(body("ended_note"));
    expect(screen.getByTestId("mf-actions-reopen")).toBeTruthy();
  });

  it("a reopen answered 409 ENGAGEMENT_ENDED_BY_FOUNDER shows its sentence, and one answered 409 ENGAGEMENT_END_NOT_READABLE shows its own; neither shows a code", async () => {
    const results: Array<[string, string]> = [
      ["ENGAGEMENT_ENDED_BY_FOUNDER", "refusal_reopen_founder_ended"],
      ["ENGAGEMENT_END_NOT_READABLE", "refusal_reopen_end_unreadable"],
    ];
    expect(body(results[0][1])).not.toBe(body(results[1][1]));
    for (const [code, line] of results) {
      next();
      /* The page was drawn before the end changed: the button is still there. */
      engagement = engagementRow({ status: "TERMINATED", reopenAllowedForPartner: true });
      table[REOPEN] = refused(409, code);
      await drawEngagement();
      fireEvent.click(screen.getByTestId("mf-actions-reopen"));
      fireEvent.click(await screen.findByTestId("mf-reopen-confirm"));
      const said = await nextToast();
      expect(said.description, code).toBe(body(line));
      expect(`${String(said.title)} ${String(said.description)}`).not.toMatch(REPLY_CODE);
    }
  });

  it("the classes of the form's cell and of the row of actions are the same at 1280 pixels and at 360 pixels", async () => {
    for (const pixels of WIDTHS) {
      next();
      atWidth(pixels);
      engagement = engagementRow();
      await openForm();
      const starts = screen.getByTestId("mf-create-starts-advising");
      expect(starts.className, `${pixels}`).toBe("mt-2 text-xs text-[var(--cv-color-text-muted)]");
      expect(screen.getByTestId("mf-create-mode-help").className, `${pixels}`).toBe("mt-2 text-xs text-[var(--cv-color-text-muted)]");
      expect(starts.parentElement!.className, `${pixels}`).toBe("");
      expect(starts.parentElement!.parentElement!.className, `${pixels}`).toBe("grid grid-cols-1 gap-4 md:grid-cols-2");

      next();
      await drawEngagement();
      const ask = screen.getByTestId("mf-actions-handover");
      expect(ask.parentElement!.className, `${pixels}`).toBe("mt-3 flex flex-wrap items-center gap-3");
      expect(screen.getByTestId("mf-actions-artifact").parentElement!.parentElement!.className, `${pixels}`).toBe("mt-3 grid grid-cols-1 gap-3 md:grid-cols-2");

      next();
      engagement = engagementRow({ mode: "A", authorityArtifactRef: LETTER });
      await drawEngagement();
      expect(screen.getByTestId("mf-actions-change-mode").parentElement!.className, `${pixels}`).toBe("mt-3 flex flex-wrap items-center gap-3");
    }
    atWidth(1024);
  });
});
