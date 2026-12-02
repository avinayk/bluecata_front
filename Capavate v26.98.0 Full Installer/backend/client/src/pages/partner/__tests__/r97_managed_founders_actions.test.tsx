/**
 * Release 26.97.0 · the page of one engagement, and the form that creates one: what a partner can do.
 *
 * The real page is drawn. Every request goes through the real `apiRequest`, with `fetch` answering from a table
 * each case fills; nothing is asked of a live server. The text read is answered 503, so the page shows the
 * bundled words of every line, and those are what the cases compare against. The partner identity and the
 * address are the two things set by hand.
 *
 *   • end and reopen an engagement through the shared confirmation window, and every reply of the two requests
 *   • an engagement that is not active: the sentence in place of the buttons
 *   • the request to the founder: when it can be sent, and how a waiting one is withdrawn
 *   • each refusal shows its own line, and no reply code or stored-write message is ever put on the screen
 *   • the chapter and matter pick-lists, the link to the client's page, the vehicle panel's own sentence
 */
import type { ReactNode } from "react";
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerManagedFounders from "../PartnerManagedFounders";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";
import { partyReferenceLabel } from "@/lib/partnerDisplay";

/* ── What is set by hand ───────────────────────────────────────────────────── */

const dial = vi.hoisted(() => ({ role: "managing_partner" as string, route: null as string | null }));
const toastMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    unavailable: false,
    retry: () => undefined,
    identity: {
      partnerId: "ac_consortium_partner_3b7e91c20d4f",
      tier: "builder",
      subRole: dial.role,
      identity: { userId: "u_r97_actions", email: "person@example.com", name: "Northside Partners" },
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

/* Ids of the stored length: an engagement is `mfeng_` and 36 characters, a request `mfho_` and 36, a company
   `co_` and 36. */
const ENGAGEMENT = "mfeng_6c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
const COMPANY = "co_7f3a9c1e-5b2d-4e8f-a6c0-9d1b3e5f7a2c";
const REQUEST = "mfho_2a4c6e80-1b3d-4f5a-9c7e-0d2f4b6a8c1e";
const CHAPTER = "mfch_8252befd-8848-4ec7-aedc-088d77d05516";
const MATTER = "mflm_41d0c3b2-9a8f-4e7d-b6c5-a4f3e2d1c0b9";

type Row = Record<string, unknown>;
function engagementRow(over: Row = {}): Row {
  return {
    id: ENGAGEMENT, companyId: COMPANY, companyName: "Acme Robotics", mode: "B", status: "ACTIVE",
    authorityArtifactRef: null, authorityExpiresAt: null, trialExpiresAt: null, chapterId: null, matterId: null,
    createdAt: "2026-08-01T00:00:00.000Z",
    ...over,
  };
}
function capabilityRow(over: Row = {}): Row {
  return {
    partnerId: "ac_consortium_partner_3b7e91c20d4f", partnerType: "accounting", classified: true, delegatedAgency: true,
    spvWriteAuthority: true, advisoryCoseat: true, sourcesCapital: true, updatedAt: "2026-08-01T00:00:00.000Z",
    ...over,
  };
}
const waitingRequest: Row = {
  id: REQUEST, engagementId: ENGAGEMENT, direction: "B_TO_A", initiatorParty: "partner", status: "initiated",
  createdAt: "2026-09-02T12:00:00.000Z", confirmedAt: null,
};

/* ── The transport ─────────────────────────────────────────────────────────── */

type Reply = { status: number; body: unknown };
type Answer = Reply | ((sent: unknown) => Reply | Promise<Reply>);
let table: Record<string, Answer> = {};
let calls: Array<{ method: string; path: string; url: string; body: unknown }> = [];
/** The engagement the page reads; a case replaces it before drawing. */
let engagement: Row = engagementRow();
let capability: Row = capabilityRow();
let requests: Row[] = [];

const ok = (body: unknown, status = 200): Reply => ({ status, body });
/** A refusal as the server sends it: a code, and a sentence only when one is given. */
const refused = (status: number, code: string, message?: string): Reply =>
  ({ status, body: message === undefined ? { error: code } : { error: code, message } });

const END = `POST /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/end`;
const REOPEN = `POST /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/reopen`;
const MODE = `PATCH /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/mode`;
const ASK = `POST /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/handover`;
const WITHDRAW = `POST /api/partner/me/mfcrm/handovers/${REQUEST}/withdraw`;
const CREATE = "POST /api/partner/me/mfcrm/engagements";
const VEHICLE = "POST /api/partner/me/mfcrm/spv-on-behalf";
const CHAPTERS = "GET /api/partner/me/mfcrm/angel/chapters";
const MATTERS = "GET /api/partner/me/mfcrm/law/matters";

function standardTable(): Record<string, Answer> {
  return {
    "GET /api/partner/me/mfcrm/capability": () => ok({ capability }),
    "GET /api/partner/me/mfcrm/dashboard": ok({
      classified: true, partnerType: "accounting",
      engagements: { total: 1, active: 1, modeA: 0, modeB: 1, lapsed: 0 }, openCrossoverFlags: 0, queuedPushes: 0,
    }),
    "GET /api/partner/me/mfcrm/engagements": () => ok({ engagements: [engagement] }),
    [`GET /api/partner/me/mfcrm/engagements/${ENGAGEMENT}`]: () => ok({ engagement, trial: null }),
    [`GET /api/partner/me/mfcrm/engagements/${ENGAGEMENT}/events`]: ok({ events: [] }),
    [`GET /api/partner/me/mfcrm/layers/${COMPANY}`]: ok({ layers: [] }),
    "GET /api/partner/me/mfcrm/handovers": () => ok({ handovers: requests }),
    "GET /api/partner/me/mfcrm/spv-on-behalf": ok({ spvOnBehalf: [] }),
    "GET /api/partner/me/portfolio": ok({ portfolio: [{ companyId: COMPANY, companyName: "Acme Robotics", onboarding: { state: "registered" } }] }),
    /* The text read is not available: the page shows the bundled words. */
    "GET /api/guidance": { status: 503, body: { ok: false } },
  };
}

beforeEach(() => {
  dial.role = "managing_partner";
  dial.route = ENGAGEMENT;
  toastMock.mockReset();
  engagement = engagementRow();
  capability = capabilityRow();
  requests = [];
  calls = [];
  table = standardTable();
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: { method?: string; body?: unknown }) => {
    const full = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    const address = full.split("?")[0];
    let sent: unknown = null;
    if (typeof init?.body === "string") { try { sent = JSON.parse(init.body); } catch { sent = init.body; } }
    calls.push({ method, path: address, url: full, body: sent });
    const entry = table[`${method} ${address}`];
    /* A request the case did not route can never look like a success. */
    if (entry === undefined) return new Response(JSON.stringify({ error: "UNROUTED_IN_TEST" }), { status: 599 });
    const reply = typeof entry === "function" ? await entry(sent) : entry;
    return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "Content-Type": "application/json" } });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/* ── Helpers ───────────────────────────────────────────────────────────────── */

const P = "partner.workspace.";
const bundled = (suffix: string) => ({ ...PARTNER_WAVE_E_SEED, ...PARTNER_WAVE_G_SEED, ...PARTNER_WAVE_H_SEED })[P + suffix];
const body = (suffix: string) => bundled(suffix).body;
const title = (suffix: string) => bundled(suffix).title as string;

function draw() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  render(<QueryClientProvider client={client}><PartnerManagedFounders /></QueryClientProvider>);
  return { client, invalidate };
}
async function drawEngagement() {
  const view = draw();
  await screen.findByTestId("mf-actions");
  return view;
}
const sentTo = (key: string) => calls.filter((c) => `${c.method} ${c.path}` === key);
const isDisabled = (el: HTMLElement) => (el as HTMLButtonElement).disabled === true;
const text = (testid: string) => screen.getByTestId(testid).textContent;

type Toast = { title?: unknown; description?: unknown; variant?: string };
const toasts = (): Toast[] => toastMock.mock.calls.map((c) => c[0] as Toast);
async function nextToast(): Promise<Toast> {
  await waitFor(() => expect(toastMock).toHaveBeenCalled());
  return toasts()[toasts().length - 1];
}

/** Everything a person can read: the page, and every toast shown so far. */
function allShown(): string {
  const said = toasts().map((t) => `${typeof t.title === "string" ? t.title : ""} ${typeof t.description === "string" ? t.description : ""}`);
  return `${document.body.textContent ?? ""} ${said.join(" ")}`;
}
/* A reply code is capitals joined by underscores. None is ever put in front of a person. */
const REPLY_CODE = /\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/;
/* The reply codes this page compares in its own source. Each is read from the reply to choose a sentence; each is
   answered in a case of this file, and none is ever shown. */
const CODES_THE_PAGE_COMPARES = [
  "CAPABILITY_UNCLASSIFIED", "COMPANY_NOT_FOUND_OR_NOT_ATTRIBUTED", "ENGAGEMENT_NOT_ACTIVE", "AUTHORITY_EXPIRY_UNREADABLE",
  "HANDOVER_ALREADY_OPEN", "CHAPTER_NOT_FOUND", "MATTER_NOT_FOUND", "REOPEN_COMPANY_NOT_LINKED", "ENGAGEMENT_LAPSED_BEFORE_END",
  "COMPANY_NOT_REGISTERED", "REFERRAL_CONVERSION_PENDING", "REOPEN_NOT_AVAILABLE", "COMPANY_ONBOARDING_UNAVAILABLE",
  "HANDOVER_NOT_PENDING",
] as const;
function expectNoCodeShown() {
  for (const code of CODES_THE_PAGE_COMPARES) expect(allShown()).not.toContain(code);
  for (const t of toasts()) {
    expect(typeof t.title).toBe("string");
    expect(typeof t.description === "string" || t.description === undefined).toBe(true);
  }
  expect(allShown()).not.toMatch(REPLY_CODE);
}

async function openWindow(button: string, windowId: string) {
  fireEvent.click(await screen.findByTestId(button));
  await screen.findByTestId(`${windowId}-dialog`);
}
const confirm = (windowId: string) => fireEvent.click(screen.getByTestId(`${windowId}-confirm`));
const windowIsOpen = (windowId: string) => screen.queryByTestId(`${windowId}-dialog`) !== null;

function invalidatedKeys(spy: { mock: { calls: unknown[][] } }): string[] {
  return spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey?: unknown }).queryKey));
}
const ENGAGEMENT_KEYS = [
  JSON.stringify([`/api/partner/me/mfcrm/engagements/${ENGAGEMENT}`]),
  JSON.stringify([`/api/partner/me/mfcrm/engagements/${ENGAGEMENT}/events`]),
  JSON.stringify(["/api/partner/me/mfcrm/engagements"]),
  JSON.stringify(["/api/partner/me/mfcrm/dashboard"]),
  JSON.stringify(["/api/partner/me/mfcrm/handovers", ENGAGEMENT]),
];

/* ── End an engagement ─────────────────────────────────────────────────────── */

describe("r97 ending an engagement", () => {
  it("a managing partner on an active engagement: the button opens the window with the company's name, the confirmation posts to the end request, and the engagement's keys are read again; an associate sees no such button", async () => {
    table[END] = () => ok({ engagement: engagementRow({ status: "TERMINATED" }), changed: true });
    const { invalidate } = await drawEngagement();
    expect(text("mf-actions-end")).toBe("End engagement");
    expect(screen.queryByTestId("mf-actions-reopen")).toBeNull();

    await openWindow("mf-actions-end", "mf-end");
    expect(text("mf-end-which")).toBe("Acme Robotics");
    expect(text("mf-end-does")).toBe(body("remove.engagement_end.dialog"));
    expect(text("mf-end-stays")).toBe(body("remove.engagement_end.stays"));
    expect(text("mf-end-undo")).toBe(body("remove.engagement_end.undo"));
    expect(sentTo(END)).toHaveLength(0);
    invalidate.mockClear();

    confirm("mf-end");
    const said = await nextToast();
    expect(sentTo(END)).toHaveLength(1);
    expect(said).toEqual({ title: "Engagement ended", description: "The engagement is marked Ended." });
    await waitFor(() => expect(windowIsOpen("mf-end")).toBe(false));
    for (const key of ENGAGEMENT_KEYS) expect(invalidatedKeys(invalidate)).toContain(key);

    cleanup();
    dial.role = "associate";
    await drawEngagement();
    expect(screen.queryByTestId("mf-actions-end")).toBeNull();
    expect(screen.queryByTestId("mf-actions-reopen")).toBeNull();
    /* An associate can still send a request, so the card is not the read-only one. */
    expect(screen.queryByTestId("mf-actions-readonly")).toBeNull();
    expect(screen.getByTestId("mf-actions-handover")).toBeTruthy();
  });

  it("an end that changed nothing reads Already ended; a write that was not stored keeps the window open with Not saved; an engagement that is not there reads Not available", async () => {
    table[END] = () => ok({ engagement: engagementRow({ status: "TERMINATED" }), changed: false });
    await drawEngagement();
    await openWindow("mf-actions-end", "mf-end");
    confirm("mf-end");
    expect(await nextToast()).toEqual({ title: "Already ended", description: body("remove.already_ended") });
    await waitFor(() => expect(windowIsOpen("mf-end")).toBe(false));

    cleanup();
    toastMock.mockReset();
    table[END] = refused(503, "WRITE_NOT_DURABLE");
    await drawEngagement();
    await openWindow("mf-actions-end", "mf-end");
    confirm("mf-end");
    expect(await nextToast()).toEqual({ variant: "destructive", title: "Not saved", description: body("remove.not_saved") });
    expect(windowIsOpen("mf-end")).toBe(true);
    expectNoCodeShown();

    cleanup();
    toastMock.mockReset();
    table[END] = refused(404, "ENGAGEMENT_NOT_FOUND");
    await drawEngagement();
    await openWindow("mf-actions-end", "mf-end");
    confirm("mf-end");
    expect(await nextToast()).toEqual({ title: "Not available", description: body("remove.unavailable") });
    await waitFor(() => expect(windowIsOpen("mf-end")).toBe(false));
    expectNoCodeShown();
  });

  it("a reply that does not hold this engagement as ended is not read as done", async () => {
    table[END] = () => ok({ engagement: engagementRow({ id: "mfeng_0d9c8b7a-6f5e-4d3c-b2a1-0f9e8d7c6b5a", status: "TERMINATED" }), changed: true });
    await drawEngagement();
    await openWindow("mf-actions-end", "mf-end");
    confirm("mf-end");
    expect(await nextToast()).toEqual({ title: title("remove.unconfirmed"), description: body("remove.unconfirmed") });
  });
});

/* ── An engagement that has ended ──────────────────────────────────────────── */

describe("r97 an ended engagement, and reopening it", () => {
  const ended = (over: Row = {}) => engagementRow({ status: "TERMINATED", ...over });

  it("with a read that allows the reopen: the ended sentence, no mode button, no letter box, and Reopen engagement for the managing partner; a company that is no longer linked shows the page's own sentence", async () => {
    engagement = ended({ reopenAllowedForPartner: true });
    table[REOPEN] = refused(409, "REOPEN_COMPANY_NOT_LINKED");
    await drawEngagement();
    expect(text("mf-actions-not-active")).toBe(body("managed_founders.ended_note"));
    expect(screen.queryByTestId("mf-actions-change-mode")).toBeNull();
    expect(screen.queryByTestId("mf-actions-handover")).toBeNull();
    expect(screen.queryByTestId("mf-actions-artifact")).toBeNull();
    expect(screen.queryByTestId("mf-actions-end")).toBeNull();
    expect(text("mf-actions-reopen")).toBe("Reopen engagement");
    expect(screen.getByTestId("mf-status-badge-TERMINATED").textContent).toBe("Ended");

    await openWindow("mf-actions-reopen", "mf-reopen");
    expect(text("mf-reopen-which")).toBe("Acme Robotics");
    confirm("mf-reopen");
    const said = await nextToast();
    expect(said).toEqual({ title: "Not done", description: body("managed_founders.refusal_reopen_not_linked") });
    /* The sentence fits whatever the engagement's status is: it does not say that the engagement was ended. */
    expect(String(said.description)).not.toMatch(/\bended\b/i);
    await waitFor(() => expect(windowIsOpen("mf-reopen")).toBe(false));
    expectNoCodeShown();

    cleanup();
    dial.role = "associate";
    await drawEngagement();
    expect(text("mf-actions-not-active")).toBe(body("managed_founders.ended_note"));
    expect(screen.queryByTestId("mf-actions-reopen")).toBeNull();
  });

  it("with a read that does not allow the reopen, and with a read that has no such field: the ended sentence is drawn and no reopen button, for the managing partner", async () => {
    for (const row of [ended({ reopenAllowedForPartner: false }), ended()]) {
      cleanup();
      engagement = row;
      await drawEngagement();
      expect(text("mf-actions-not-active")).toBe(body("managed_founders.ended_note"));
      expect(text("mf-actions-not-active")).toContain("When the button is not shown, ask Capavate support.");
      expect(screen.queryByTestId("mf-actions-reopen")).toBeNull();
      expect(screen.queryByTestId("mf-actions-end")).toBeNull();
      /* The ended sentence is the only text on reopening: nothing else on the page speaks of it. */
      const page = document.body.textContent ?? "";
      const without = page.replace(body("managed_founders.ended_note"), "");
      expect(without).not.toMatch(/reopen/i);
    }
  });

  it("an engagement that ended when Capavate unlinked the company or withdrew its sourcing record, which the read marks as not open to a reopen: the ended sentence, which says when the button is shown, and no reopen button or window, so no reopen is sent", async () => {
    engagement = ended({ reopenAllowedForPartner: false });
    /* What the server would answer if a reopen were sent in this state. The page never sends one. */
    table[REOPEN] = refused(409, "REOPEN_COMPANY_NOT_LINKED");
    await drawEngagement();
    expect(screen.getByTestId("mf-status-badge-TERMINATED").textContent).toBe("Ended");
    expect(text("mf-actions-not-active")).toBe(body("managed_founders.ended_note"));
    expect(text("mf-actions-not-active")).toContain("A managing partner of your firm sees the button Reopen engagement here when your firm can reopen it.");
    expect(screen.queryByTestId("mf-actions-reopen")).toBeNull();
    expect(windowIsOpen("mf-reopen")).toBe(false);
    expect(screen.queryByRole("button", { name: /reopen/i })).toBeNull();
    expect(sentTo(REOPEN)).toHaveLength(0);
    expect(toasts()).toHaveLength(0);
    expect(document.body.textContent ?? "").not.toContain(body("managed_founders.refusal_reopen_not_linked"));
    expectNoCodeShown();
  });

  it("the confirm button of the reopen window is the standard one, not the red one; the end window's is red", async () => {
    engagement = ended({ reopenAllowedForPartner: true });
    await drawEngagement();
    await openWindow("mf-actions-reopen", "mf-reopen");
    const reopenClasses = screen.getByTestId("mf-reopen-confirm").className.split(/\s+/);
    expect(reopenClasses).not.toContain("bg-destructive");
    expect(reopenClasses).toContain("bg-primary");

    cleanup();
    engagement = engagementRow();
    await drawEngagement();
    await openWindow("mf-actions-end", "mf-end");
    expect(screen.getByTestId("mf-end-confirm").className.split(/\s+/)).toContain("bg-destructive");
  });

  it("each other refusal of a reopen closes the window with its own line, never the success sentence and never Not saved", async () => {
    const refusals: Array<[number, string, string]> = [
      [409, "ENGAGEMENT_LAPSED_BEFORE_END", "managed_founders.refusal_reopen_lapsed"],
      [403, "COMPANY_NOT_REGISTERED", "managed_founders.refusal_reopen_not_registered"],
      [409, "REFERRAL_CONVERSION_PENDING", "managed_founders.refusal_reopen_referral_pending"],
      [409, "REOPEN_NOT_AVAILABLE", "managed_founders.refusal_reopen_other_record"],
      [503, "COMPANY_ONBOARDING_UNAVAILABLE", "managed_founders.refusal_reopen_unavailable"],
    ];
    for (const [status, code, line] of refusals) {
      cleanup();
      toastMock.mockReset();
      engagement = ended({ reopenAllowedForPartner: true });
      table[REOPEN] = refused(status, code, "The server's own sentence for this refusal.");
      await drawEngagement();
      await openWindow("mf-actions-reopen", "mf-reopen");
      confirm("mf-reopen");
      const said = await nextToast();
      expect(said).toEqual({ title: "Not done", description: body(line) });
      expect(said.description).not.toBe(body("remove.engagement_reopen.done"));
      expect(said.title).not.toBe("Not saved");
      await waitFor(() => expect(windowIsOpen("mf-reopen")).toBe(false));
      expect(toasts()).toHaveLength(1);
      expectNoCodeShown();
      if (code === "REOPEN_NOT_AVAILABLE") {
        expect(String(said.description)).not.toMatch(/referral/i);
        expect(String(said.description)).not.toMatch(/\bfirm\b/i);
      }
    }
  });

  it("a reopen that changed nothing shows the line of an engagement that was already active and not the success sentence; a write that was not stored keeps the window open with Not saved; a reopen that was made shows the success sentence", async () => {
    engagement = ended({ reopenAllowedForPartner: true });
    table[REOPEN] = () => ok({ engagement: engagementRow({ mode: "A", status: "ACTIVE" }), changed: false });
    await drawEngagement();
    await openWindow("mf-actions-reopen", "mf-reopen");
    confirm("mf-reopen");
    let said = await nextToast();
    expect(title("managed_founders.refusal_reopen_already_active")).toBe("Already active");
    expect(said.description).toBe(body("managed_founders.refusal_reopen_already_active"));
    expect(said.title).toBe("Not done");
    expect(allShown()).not.toContain(body("remove.engagement_reopen.done"));
    await waitFor(() => expect(windowIsOpen("mf-reopen")).toBe(false));

    cleanup();
    toastMock.mockReset();
    table[REOPEN] = refused(503, "WRITE_NOT_DURABLE");
    await drawEngagement();
    await openWindow("mf-actions-reopen", "mf-reopen");
    confirm("mf-reopen");
    said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "Not saved", description: body("remove.not_saved") });
    expect(windowIsOpen("mf-reopen")).toBe(true);
    expectNoCodeShown();

    cleanup();
    toastMock.mockReset();
    calls = [];
    table[REOPEN] = () => ok({ engagement: engagementRow({ mode: "B", status: "ACTIVE" }), changed: true });
    const { invalidate } = await drawEngagement();
    await openWindow("mf-actions-reopen", "mf-reopen");
    invalidate.mockClear();
    confirm("mf-reopen");
    said = await nextToast();
    expect(said).toEqual({ title: "Engagement reopened", description: "The engagement is active again as Advising (Mode B)." });
    expect(sentTo(REOPEN)).toHaveLength(1);
    for (const key of ENGAGEMENT_KEYS) expect(invalidatedKeys(invalidate)).toContain(key);
  });

  it("a reopen answered as made, but on an engagement that is acting for the founder, is not read as done", async () => {
    engagement = ended({ reopenAllowedForPartner: true });
    table[REOPEN] = () => ok({ engagement: engagementRow({ mode: "A", status: "ACTIVE" }), changed: true });
    await drawEngagement();
    await openWindow("mf-actions-reopen", "mf-reopen");
    confirm("mf-reopen");
    const said = await nextToast();
    expect(said).toEqual({ title: title("remove.unconfirmed"), description: body("remove.unconfirmed") });
  });

  it("the two refusals that keep the window open: a role that may not end shows Not allowed for your role; a reopen of an engagement that is not ended shows Not done with the plain sentence", async () => {
    table[END] = refused(403, "PARTNER_SUB_ROLE_INSUFFICIENT");
    await drawEngagement();
    await openWindow("mf-actions-end", "mf-end");
    confirm("mf-end");
    expect(await nextToast()).toEqual({ variant: "destructive", title: "Not allowed for your role", description: body("remove.role_refused") });
    expect(windowIsOpen("mf-end")).toBe(true);
    expectNoCodeShown();

    cleanup();
    toastMock.mockReset();
    engagement = ended({ reopenAllowedForPartner: true });
    table[REOPEN] = refused(409, "ENGAGEMENT_NOT_ENDED");
    await drawEngagement();
    await openWindow("mf-actions-reopen", "mf-reopen");
    confirm("mf-reopen");
    expect(await nextToast()).toEqual({ variant: "destructive", title: "Not done", description: "This was not done. Nothing was changed." });
    expect(windowIsOpen("mf-reopen")).toBe(true);
    expectNoCodeShown();
  });
});

/* ── An engagement that is not active ──────────────────────────────────────── */

describe("r97 an engagement that is not active, and the request to the founder", () => {
  it("a lapsed engagement: the not-active sentence, no mode button, no letter box, and End engagement", async () => {
    engagement = engagementRow({ status: "LAPSED", mode: "A", authorityArtifactRef: "Engagement letter, Acme Robotics, 3 March 2026" });
    await drawEngagement();
    expect(text("mf-actions-not-active")).toBe(body("managed_founders.not_active"));
    expect(screen.queryByTestId("mf-actions-change-mode")).toBeNull();
    expect(screen.queryByTestId("mf-actions-handover")).toBeNull();
    expect(screen.queryByTestId("mf-actions-artifact")).toBeNull();
    expect(text("mf-actions-end")).toBe("End engagement");
    expect(screen.queryByTestId("mf-actions-reopen")).toBeNull();
    /* The heading and the two help lines stay. */
    expect(screen.getByTestId("mf-actions").querySelector("h3")?.textContent).toBe(body("managed_founders.change_heading"));
    expect(text("mf-actions-mode-help")).toBe(body("managed_founders.mode_help"));
    expect(text("mf-actions-change-help")).toBe(body("managed_founders.change_help"));
  });

  it("an active engagement draws the buttons and no not-active sentence; a read-only role sees neither", async () => {
    await drawEngagement();
    expect(screen.queryByTestId("mf-actions-not-active")).toBeNull();
    /* Advising: the request to the founder is the one button; nothing changes the mode at once. */
    expect(screen.queryByTestId("mf-actions-change-mode")).toBeNull();
    expect(text("mf-actions-handover")).toBe(body("managed_founders.ask_founder_button"));

    /* Acting for the founder: the move back to Advising, and the request. */
    cleanup();
    engagement = engagementRow({ mode: "A", authorityArtifactRef: "Engagement letter, Acme Robotics, 3 March 2026" });
    await drawEngagement();
    expect(screen.queryByTestId("mf-actions-not-active")).toBeNull();
    expect(text("mf-actions-change-mode")).toBe("Move to Mode B");
    expect(text("mf-actions-handover")).toBe(body("managed_founders.ask_founder_button"));

    cleanup();
    dial.role = "viewer";
    engagement = engagementRow({ status: "TERMINATED", reopenAllowedForPartner: true });
    await drawEngagement();
    expect(screen.getByTestId("mf-actions-readonly")).toBeTruthy();
    expect(screen.queryByTestId("mf-actions-not-active")).toBeNull();
    expect(screen.queryByTestId("mf-actions-reopen")).toBeNull();
    expect(screen.queryByTestId("mf-actions-end")).toBeNull();
  });

  it("advising with an empty letter box: the request button is disabled, and enabled once a letter is typed; acting for the founder: enabled with no letter", async () => {
    await drawEngagement();
    const ask = screen.getByTestId("mf-actions-handover");
    expect(ask.textContent).toBe("Ask the founder to confirm the change");
    expect(isDisabled(ask)).toBe(true);
    fireEvent.change(screen.getByTestId("mf-actions-artifact"), { target: { value: "   " } });
    expect(isDisabled(ask)).toBe(true);
    fireEvent.change(screen.getByTestId("mf-actions-artifact"), { target: { value: "Engagement letter, Acme Robotics, 3 March 2026" } });
    expect(isDisabled(ask)).toBe(false);

    cleanup();
    engagement = engagementRow({ mode: "A", authorityArtifactRef: "Engagement letter, Acme Robotics, 3 March 2026" });
    await drawEngagement();
    expect(screen.queryByTestId("mf-actions-artifact")).toBeNull();
    expect(isDisabled(screen.getByTestId("mf-actions-handover"))).toBe(false);
  });

  it("a waiting request shows Withdraw request; the confirmation posts to the withdraw request; a request that is no longer waiting reads No longer waiting, not Already ended, and the window closes", async () => {
    requests = [waitingRequest];
    table[WITHDRAW] = () => ok({ handover: { id: REQUEST, engagementId: ENGAGEMENT, status: "withdrawn" } });
    const { invalidate } = await drawEngagement();
    const button = await screen.findByTestId(`mf-handover-withdraw-${REQUEST}`);
    expect(button.textContent).toBe("Withdraw request");
    /* The row keeps its place, and the button comes after its words. */
    expect(text(`mf-handover-awaiting-founder-${REQUEST}`)).toBe("waiting for the founder to confirm");
    expect(text(`mf-handover-awaiting-founder-${REQUEST}`)).toBe(body("managed_founders.request_waiting"));
    expect(screen.getByTestId(`mf-handover-awaiting-founder-${REQUEST}`).nextElementSibling).toBe(button);
    const rowWords = screen.getByTestId(`mf-handover-row-${REQUEST}`).querySelector("span")?.textContent ?? "";
    expect(rowWords.startsWith("Mode B → Mode A · sent by your firm")).toBe(true);
    expect(rowWords.startsWith(`Mode B → Mode A · ${body("managed_founders.request_sent_by_firm")}`)).toBe(true);

    fireEvent.click(button);
    await screen.findByTestId("mf-handover-withdraw-dialog");
    expect(text("mf-handover-withdraw-which")).toBe(rowWords);
    invalidate.mockClear();
    confirm("mf-handover-withdraw");
    expect(await nextToast()).toEqual({ title: "Request withdrawn", description: body("remove.handover_withdraw.done") });
    expect(sentTo(WITHDRAW)).toHaveLength(1);
    await waitFor(() => expect(windowIsOpen("mf-handover-withdraw")).toBe(false));
    for (const key of ENGAGEMENT_KEYS) expect(invalidatedKeys(invalidate)).toContain(key);

    cleanup();
    toastMock.mockReset();
    table[WITHDRAW] = refused(409, "HANDOVER_NOT_PENDING");
    await drawEngagement();
    fireEvent.click(await screen.findByTestId(`mf-handover-withdraw-${REQUEST}`));
    await screen.findByTestId("mf-handover-withdraw-dialog");
    confirm("mf-handover-withdraw");
    const said = await nextToast();
    expect(said).toEqual({ title: "No longer waiting", description: body("remove.handover_withdraw.not_waiting") });
    expect(allShown()).not.toContain("Already ended");
    await waitFor(() => expect(windowIsOpen("mf-handover-withdraw")).toBe(false));
    expectNoCodeShown();

    /* A lapsed engagement keeps the list and the button. */
    cleanup();
    engagement = engagementRow({ status: "LAPSED" });
    await drawEngagement();
    expect((await screen.findByTestId(`mf-handover-withdraw-${REQUEST}`)).textContent).toBe("Withdraw request");
    expect(text("mf-handovers-pending")).toContain(body("managed_founders.requests_waiting"));
  });
});

/* ── Refusals of a change, and what is never shown ─────────────────────────── */

describe("r97 the refusals of a change of footing", () => {
  const STATUS_409 = "That action conflicts with the current state. Refresh and try again.";
  /* What a 500 with no readable message has always shown. */
  const SENTENCE_500 = "Something went wrong on our side. Please try again.";

  it("an engagement that is not active, an end date that cannot be read and a request that is already waiting each show their own line, not the general sentence for the status", async () => {
    engagement = engagementRow({ mode: "A", authorityArtifactRef: "Engagement letter, Acme Robotics, 3 March 2026" });
    table[MODE] = refused(409, "ENGAGEMENT_NOT_ACTIVE");
    await drawEngagement();
    fireEvent.click(screen.getByTestId("mf-actions-change-mode"));
    let said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "Could not change the mode", description: body("managed_founders.refusal_not_active") });
    expect(said.description).not.toBe(STATUS_409);
    expectNoCodeShown();

    cleanup();
    toastMock.mockReset();
    /* An engagement that is advising has no button that changes the mode at once: the end date travels with
       the request to the founder, and its refusal is shown there. */
    engagement = engagementRow();
    table[ASK] = refused(400, "AUTHORITY_EXPIRY_UNREADABLE", "The authority artifact's expiry date could not be read.");
    await drawEngagement();
    fireEvent.change(screen.getByTestId("mf-actions-artifact"), { target: { value: "Engagement letter, Acme Robotics, 3 March 2026" } });
    fireEvent.click(screen.getByTestId("mf-actions-handover"));
    said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "The request was not sent", description: body("managed_founders.refusal_expiry_unreadable") });
    expectNoCodeShown();

    cleanup();
    toastMock.mockReset();
    table[ASK] = refused(409, "HANDOVER_ALREADY_OPEN");
    await drawEngagement();
    fireEvent.change(screen.getByTestId("mf-actions-artifact"), { target: { value: "Engagement letter, Acme Robotics, 3 March 2026" } });
    fireEvent.click(screen.getByTestId("mf-actions-handover"));
    said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "The request was not sent", description: body("managed_founders.refusal_request_open") });
    expect(said.description).not.toBe(STATUS_409);
    expectNoCodeShown();
  });

  it("a stored-write failure is answered with a sentence: the server's message, which names a table and a row count, is never shown", async () => {
    const STORE_MESSAGE = `STRICT_PERSIST_FAILED: mf_pricing_trial.${ENGAGEMENT}: 1 of 2 rows`;
    engagement = engagementRow({ mode: "A", authorityArtifactRef: "Engagement letter, Acme Robotics, 3 March 2026" });
    table[MODE] = refused(500, "STRICT_PERSIST_FAILED", STORE_MESSAGE);
    table[ASK] = refused(500, "STRICT_PERSIST_FAILED", `mf_handover.${REQUEST}: 0 rows`);
    await drawEngagement();
    fireEvent.click(screen.getByTestId("mf-actions-change-mode"));
    let said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "Could not change the mode", description: SENTENCE_500 });

    toastMock.mockReset();
    fireEvent.click(screen.getByTestId("mf-actions-handover"));
    said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "The request was not sent", description: SENTENCE_500 });

    /* The same reply to an end, in the window: the plain line for a result that could not be confirmed. */
    toastMock.mockReset();
    table[END] = refused(500, "STRICT_PERSIST_FAILED", STORE_MESSAGE);
    await openWindow("mf-actions-end", "mf-end");
    confirm("mf-end");
    said = await nextToast();
    expect(said).toEqual({ title: title("remove.unconfirmed"), description: body("remove.unconfirmed") });

    const shown = allShown();
    expect(shown).not.toContain("mf_pricing_trial");
    expect(shown).not.toContain("mf_handover");
    expect(shown).not.toContain("rows");
    expect(shown).not.toContain(ENGAGEMENT);
    expect(shown).not.toMatch(REPLY_CODE);
  });

  it("the form that creates an engagement: a stored-write failure, a chapter that is not the firm's and a matter that is not the firm's each show a sentence and no code", async () => {
    dial.route = null;
    const cases: Array<[Reply, string]> = [
      [refused(500, "STRICT_PERSIST_FAILED", `STRICT_PERSIST_FAILED: mf_engagement.${ENGAGEMENT}: 0 rows`), SENTENCE_500],
      [refused(400, "CHAPTER_NOT_FOUND", "CHAPTER_NOT_FOUND"), body("managed_founders.refusal_chapter")],
      [refused(400, "MATTER_NOT_FOUND", "MATTER_NOT_FOUND"), body("managed_founders.refusal_matter")],
      [refused(403, "CAPABILITY_UNCLASSIFIED", "Partner capability profile is unclassified (fail-closed)."), body("managed_founders.refusal_unclassified")],
      [refused(404, "COMPANY_NOT_FOUND_OR_NOT_ATTRIBUTED"), body("managed_founders.refusal_not_attributed")],
    ];
    for (const [reply, sentence] of cases) {
      cleanup();
      toastMock.mockReset();
      table[CREATE] = reply;
      draw();
      fireEvent.click(await screen.findByTestId("mf-create-open"));
      fireEvent.change(await screen.findByTestId("mf-create-company"), { target: { value: COMPANY } });
      fireEvent.click(screen.getByTestId("mf-create-submit"));
      const error = await screen.findByTestId("mf-create-error");
      expect(error.textContent).toBe(sentence);
      expect((await nextToast()).description).toBe(sentence);
      expectNoCodeShown();
      expect(allShown()).not.toContain("mf_engagement");
      expect(allShown()).not.toContain("fail-closed");
    }
  });

  it("the form that creates an engagement, when the server could not read the chapter or the matter it was sent: the general sentence for a failure on the server's side, and no code, table name or database text", async () => {
    dial.route = null;
    /* The reply is a status and a code, with no message. */
    table[CREATE] = refused(503, "LOOKUP_UNAVAILABLE");
    draw();
    fireEvent.click(await screen.findByTestId("mf-create-open"));
    fireEvent.change(await screen.findByTestId("mf-create-company"), { target: { value: COMPANY } });
    fireEvent.click(screen.getByTestId("mf-create-submit"));
    const error = await screen.findByTestId("mf-create-error");
    expect(error.textContent).toBe("Something went wrong on our side. Please try again.");
    expect((await nextToast()).description).toBe("Something went wrong on our side. Please try again.");
    expect(sentTo(CREATE)).toHaveLength(1);
    expectNoCodeShown();
    const shown = allShown();
    expect(shown).not.toContain("LOOKUP");
    expect(shown).not.toContain("mf_angel_chapter");
    expect(shown).not.toContain("mf_law_matter");
    expect(shown).not.toMatch(/SQLITE|no such table|503/);
    /* The form is still open with what was typed, so the person can try again. */
    expect((screen.getByTestId("mf-create-company") as HTMLInputElement).value).toBe(COMPANY);
    expect((screen.getByTestId("mf-create-submit") as HTMLButtonElement).disabled).toBe(false);
  });

  it("the vehicle panel keeps its own sentence for a company that is not attributed to the firm, and shows the general sentence for a stored-write failure", async () => {
    engagement = engagementRow({ mode: "A", authorityArtifactRef: "Engagement letter, Acme Robotics, 3 March 2026" });
    table[VEHICLE] = refused(404, "COMPANY_NOT_FOUND_OR_NOT_ATTRIBUTED");
    await drawEngagement();
    fireEvent.change(await screen.findByTestId("mf-sob-name"), { target: { value: "Acme Robotics SPV I" } });
    fireEvent.change(screen.getByTestId("mf-sob-jurisdiction"), { target: { value: "Delaware" } });
    fireEvent.change(screen.getByTestId("mf-sob-carry-basis"), { target: { value: "whole fund" } });
    fireEvent.click(screen.getByTestId("mf-sob-submit"));
    const said = await nextToast();
    expect(sentTo(VEHICLE)).toHaveLength(1);
    expect(said).toEqual({
      variant: "destructive",
      title: "Could not create the vehicle",
      description: "That company is not attributed to your firm, so it cannot be managed by you. Attribution is recorded when the company is added through your firm.",
    });
    expectNoCodeShown();

    /* A stored-write failure: the same sentence as on the rest of the page, and nothing of the server's message. */
    toastMock.mockReset();
    table[VEHICLE] = refused(500, "STRICT_PERSIST_FAILED", `mf_spv_on_behalf.${ENGAGEMENT}: 0 rows`);
    fireEvent.click(screen.getByTestId("mf-sob-submit"));
    expect(await nextToast()).toEqual({ variant: "destructive", title: "Could not create the vehicle", description: SENTENCE_500 });
    expect(allShown()).not.toContain("mf_spv_on_behalf");
    expect(allShown()).not.toContain("rows");
    expect(allShown()).not.toContain(ENGAGEMENT);
    expectNoCodeShown();
  });
});

/* ── What the page of one engagement shows ─────────────────────────────────── */

describe("r97 the page of one engagement", () => {
  it("the stray reference is nowhere: not in the drawn page, and not in the page's source", async () => {
    engagement = engagementRow({ mode: "B" });
    capability = capabilityRow({ delegatedAgency: false });
    await drawEngagement();
    await screen.findByTestId("mf-spv-on-behalf");
    expect(document.body.textContent).not.toContain("(:439)");
    const source = fs.readFileSync(path.resolve(__dirname, "..", "PartnerManagedFounders.tsx"), "utf8");
    expect(source).not.toContain("(:439)");
    /* Release 26.98.0 · the sentence that once held the reference is a stored line. The page's source names the
       line, and the words of the line end at their own full stop. */
    expect(source).toContain('PARTNER_WAVE_H_SEED["partner.workspace.managed_founders.on_behalf.mode_a_not_included"].body');
    const sentence = bundled("managed_founders.on_behalf.mode_a_not_included").body;
    expect(sentence).not.toContain("(:439)");
    expect(sentence.endsWith("Ask Capavate support.")).toBe(true);
  });

  it("the link to the client's page holds the company's id of real length in its address", async () => {
    await drawEngagement();
    const link = screen.getByTestId("mf-detail-client-link");
    expect(link.textContent).toBe("Open this client's page");
    expect(COMPANY).toHaveLength(39);
    expect(link.getAttribute("href")).toBe(`/collective/partner/clients/${COMPANY}`);
  });

  it("the footing is shown in plain words with its mode in brackets, and a mode change says what the two modes mean", async () => {
    engagement = engagementRow({ mode: "A", authorityArtifactRef: "Engagement letter, Acme Robotics, 3 March 2026" });
    table[MODE] = () => ok({ engagement: engagementRow({ mode: "B" }) });
    await drawEngagement();
    expect(text("mf-mode-badge-A")).toBe("Acting for the founder (Mode A)");
    fireEvent.click(screen.getByTestId("mf-actions-change-mode"));
    expect(await nextToast()).toEqual({ title: "Engagement moved to Mode B", description: body("managed_founders.mode_meaning") });
  });
});

/* ── Chapter and matter ────────────────────────────────────────────────────── */

describe("r97 the chapter and the matter", () => {
  const chapters = [
    { id: CHAPTER, name: "Toronto", region: null, carry_bps: null, carry_bps_recorded: 0, status: "active" },
    { id: "mfch_0b6f2a1c-3d4e-4f50-8a9b-7c6d5e4f3a2b", name: "Energy", region: null, carry_bps: null, carry_bps_recorded: 0, status: "active" },
  ];
  const matters = [
    { id: MATTER, company_id: COMPANY, title: "Seed financing", matter_type: "financing", status: "open" },
    { id: "mflm_52e1d4c3-0b9a-4f8e-a7d6-b5a4f3e2d1c0", company_id: "co_0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", title: "Another company's matter", matter_type: "financing", status: "open" },
  ];
  const optionsOf = (testid: string) =>
    Array.from(screen.getByTestId(testid).querySelectorAll("option")).map((o) => [o.getAttribute("value"), o.textContent]);

  async function openForm() {
    dial.route = null;
    const view = draw();
    fireEvent.click(await screen.findByTestId("mf-create-open"));
    await screen.findByTestId("mf-create-form");
    return view;
  }
  /* The two lists are the ones Firm Tools keeps, under the same keys: that page reads them again after each of
     its own changes, and this is that read. */
  const CHAPTERS_KEY = ["/api/partner/me/mfcrm/angel/chapters"];
  const MATTERS_KEY = ["/api/partner/me/mfcrm/law/matters"];
  async function readAgain(client: QueryClient, queryKey: string[]) {
    await act(async () => { await client.refetchQueries({ queryKey }); });
  }
  const chosen = (testid: string) => (screen.getByTestId(testid) as HTMLSelectElement).value;
  async function sendForm(): Promise<Row> {
    fireEvent.click(screen.getByTestId("mf-create-submit"));
    await waitFor(() => expect(sentTo(CREATE)).toHaveLength(1));
    return sentTo(CREATE)[0].body as Row;
  }

  it("an angel network is offered its chapters, by name, and no matter box; the chosen chapter is sent, and no matter", async () => {
    capability = capabilityRow({ partnerType: "angel_network" });
    table[CHAPTERS] = ok({ chapters });
    table[CREATE] = () => ok({ engagement: engagementRow({ chapterId: CHAPTER }) }, 201);
    await openForm();
    await waitFor(() => expect(optionsOf("mf-create-chapter")).toHaveLength(3));
    expect(optionsOf("mf-create-chapter")).toEqual([["", "No chapter"], ["mfch_0b6f2a1c-3d4e-4f50-8a9b-7c6d5e4f3a2b", "Energy"], [CHAPTER, "Toronto"]]);
    expect(screen.queryByTestId("mf-create-matter")).toBeNull();
    expect(screen.queryByTestId("mf-create-chapter-empty")).toBeNull();
    expect(screen.queryByTestId("mf-create-chapter-unavailable")).toBeNull();
    expect(sentTo(MATTERS)).toHaveLength(0);

    fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
    fireEvent.change(screen.getByTestId("mf-create-chapter"), { target: { value: CHAPTER } });
    fireEvent.click(screen.getByTestId("mf-create-submit"));
    await waitFor(() => expect(sentTo(CREATE)).toHaveLength(1));
    const sent = sentTo(CREATE)[0].body as Row;
    expect(sent.chapterId).toBe(CHAPTER);
    expect(sent.matterId).toBeNull();
  });

  it("a law firm is offered the matters of the company in the company box, and no chapter box; the chosen matter is sent, and no chapter", async () => {
    capability = capabilityRow({ partnerType: "law" });
    table[MATTERS] = ok({ matters });
    table[CREATE] = () => ok({ engagement: engagementRow({ matterId: MATTER }) }, 201);
    await openForm();
    expect(screen.queryByTestId("mf-create-chapter")).toBeNull();
    await waitFor(() => expect(sentTo(MATTERS)).toHaveLength(1));
    /* No company entered: no matter is offered, and the line about a company without matters is not drawn. */
    expect(optionsOf("mf-create-matter")).toEqual([["", "No matter"]]);
    expect(screen.queryByTestId("mf-create-matter-empty")).toBeNull();

    fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
    await waitFor(() => expect(optionsOf("mf-create-matter")).toEqual([["", "No matter"], [MATTER, "Seed financing"]]));
    fireEvent.change(screen.getByTestId("mf-create-matter"), { target: { value: MATTER } });

    /* Another company in the box: its own matters are offered, and the earlier choice is not kept. */
    fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: "co_0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d" } });
    await waitFor(() => expect(optionsOf("mf-create-matter")).toEqual([["", "No matter"], ["mflm_52e1d4c3-0b9a-4f8e-a7d6-b5a4f3e2d1c0", "Another company's matter"]]));
    await waitFor(() => expect((screen.getByTestId("mf-create-matter") as HTMLSelectElement).value).toBe(""));

    fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
    await waitFor(() => expect(optionsOf("mf-create-matter")).toHaveLength(2));
    fireEvent.change(screen.getByTestId("mf-create-matter"), { target: { value: MATTER } });
    fireEvent.click(screen.getByTestId("mf-create-submit"));
    await waitFor(() => expect(sentTo(CREATE)).toHaveLength(1));
    const sent = sentTo(CREATE)[0].body as Row;
    expect(sent.matterId).toBe(MATTER);
    expect(sent.chapterId).toBeNull();
    expect(sentTo(CHAPTERS)).toHaveLength(0);
  });

  it("a firm of another kind sees neither box and neither list is requested", async () => {
    capability = capabilityRow({ partnerType: "accounting" });
    await openForm();
    expect(screen.queryByTestId("mf-create-chapter")).toBeNull();
    expect(screen.queryByTestId("mf-create-matter")).toBeNull();
    expect(sentTo(CHAPTERS)).toHaveLength(0);
    expect(sentTo(MATTERS)).toHaveLength(0);
  });

  it("an empty list and a list that could not be loaded each show their line", async () => {
    capability = capabilityRow({ partnerType: "angel_network" });
    table[CHAPTERS] = ok({ chapters: [] });
    await openForm();
    expect((await screen.findByTestId("mf-create-chapter-empty")).textContent).toBe(body("managed_founders.chapter_empty"));
    expect(screen.queryByTestId("mf-create-chapter-unavailable")).toBeNull();

    cleanup();
    table[CHAPTERS] = refused(500, "READ_FAILED");
    await openForm();
    expect((await screen.findByTestId("mf-create-chapter-unavailable")).textContent).toBe(body("managed_founders.scope_unavailable"));
    expect(screen.queryByTestId("mf-create-chapter-empty")).toBeNull();
    /* The form can still be sent without the list. */
    expect(optionsOf("mf-create-chapter")).toEqual([["", "No chapter"]]);

    cleanup();
    capability = capabilityRow({ partnerType: "law" });
    table[MATTERS] = ok({ matters: [] });
    await openForm();
    fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
    expect((await screen.findByTestId("mf-create-matter-empty")).textContent).toBe(body("managed_founders.matter_empty"));

    cleanup();
    table[MATTERS] = refused(500, "READ_FAILED");
    await openForm();
    expect((await screen.findByTestId("mf-create-matter-unavailable")).textContent).toBe(body("managed_founders.scope_unavailable"));
    expect(screen.queryByTestId("mf-create-matter-empty")).toBeNull();
  });

  it("a chapter list that was read and then cannot be read: no chapter is offered or chosen, the line says so, and no chapter id is sent; when the list can be read again nothing is chosen", async () => {
    capability = capabilityRow({ partnerType: "angel_network" });
    table[CHAPTERS] = ok({ chapters });
    table[CREATE] = () => ok({ engagement: engagementRow() }, 201);
    const { client } = await openForm();
    await waitFor(() => expect(optionsOf("mf-create-chapter")).toHaveLength(3));
    fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
    fireEvent.change(screen.getByTestId("mf-create-chapter"), { target: { value: CHAPTER } });
    expect(chosen("mf-create-chapter")).toBe(CHAPTER);

    table[CHAPTERS] = refused(500, "READ_FAILED");
    await readAgain(client, CHAPTERS_KEY);
    expect((await screen.findByTestId("mf-create-chapter-unavailable")).textContent).toBe(body("managed_founders.scope_unavailable"));
    /* The earlier answer is still held by the query client; none of it is offered. */
    expect((client.getQueryData(CHAPTERS_KEY) as { chapters: unknown[] }).chapters).toHaveLength(2);
    expect(optionsOf("mf-create-chapter")).toEqual([["", "No chapter"]]);
    expect(chosen("mf-create-chapter")).toBe("");

    /* The list can be read again: the chapters are offered, and the earlier choice has not come back. */
    table[CHAPTERS] = ok({ chapters });
    await readAgain(client, CHAPTERS_KEY);
    await waitFor(() => expect(optionsOf("mf-create-chapter")).toHaveLength(3));
    expect(screen.queryByTestId("mf-create-chapter-unavailable")).toBeNull();
    expect(chosen("mf-create-chapter")).toBe("");

    table[CHAPTERS] = refused(500, "READ_FAILED");
    await readAgain(client, CHAPTERS_KEY);
    await screen.findByTestId("mf-create-chapter-unavailable");
    const sent = await sendForm();
    expect(sent.companyId).toBe(COMPANY);
    expect(sent.chapterId).toBeNull();
    expect(sent.matterId).toBeNull();
  });

  it("a matter list that was read and then cannot be read: no matter is offered or chosen, the line says so, and no matter id is sent", async () => {
    capability = capabilityRow({ partnerType: "law" });
    table[MATTERS] = ok({ matters });
    table[CREATE] = () => ok({ engagement: engagementRow() }, 201);
    const { client } = await openForm();
    fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
    await waitFor(() => expect(optionsOf("mf-create-matter")).toEqual([["", "No matter"], [MATTER, "Seed financing"]]));
    fireEvent.change(screen.getByTestId("mf-create-matter"), { target: { value: MATTER } });
    expect(chosen("mf-create-matter")).toBe(MATTER);

    table[MATTERS] = refused(500, "READ_FAILED");
    await readAgain(client, MATTERS_KEY);
    expect((await screen.findByTestId("mf-create-matter-unavailable")).textContent).toBe(body("managed_founders.scope_unavailable"));
    expect((client.getQueryData(MATTERS_KEY) as { matters: unknown[] }).matters).toHaveLength(2);
    expect(optionsOf("mf-create-matter")).toEqual([["", "No matter"]]);
    expect(chosen("mf-create-matter")).toBe("");
    /* A list that cannot be read is not a company without matters. */
    expect(screen.queryByTestId("mf-create-matter-empty")).toBeNull();

    const sent = await sendForm();
    expect(sent.companyId).toBe(COMPANY);
    expect(sent.matterId).toBeNull();
    expect(sent.chapterId).toBeNull();
  });

  it("a chapter that was chosen and is no longer in the list when it is read again: No chapter is chosen and no chapter id is sent", async () => {
    capability = capabilityRow({ partnerType: "angel_network" });
    table[CHAPTERS] = ok({ chapters });
    table[CREATE] = () => ok({ engagement: engagementRow() }, 201);
    const { client } = await openForm();
    await waitFor(() => expect(optionsOf("mf-create-chapter")).toHaveLength(3));
    fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
    fireEvent.change(screen.getByTestId("mf-create-chapter"), { target: { value: CHAPTER } });
    expect(chosen("mf-create-chapter")).toBe(CHAPTER);

    table[CHAPTERS] = ok({ chapters: [chapters[1]] });
    await readAgain(client, CHAPTERS_KEY);
    await waitFor(() => expect(optionsOf("mf-create-chapter")).toEqual([["", "No chapter"], [chapters[1].id, "Energy"]]));
    expect(chosen("mf-create-chapter")).toBe("");
    expect(screen.queryByTestId("mf-create-chapter-unavailable")).toBeNull();

    const sent = await sendForm();
    expect(sent.chapterId).toBeNull();
    expect(JSON.stringify(sent)).not.toContain(CHAPTER);
  });

  it("a matter that was chosen and is no longer in the list when it is read again: No matter is chosen and no matter id is sent", async () => {
    capability = capabilityRow({ partnerType: "law" });
    table[MATTERS] = ok({ matters });
    table[CREATE] = () => ok({ engagement: engagementRow() }, 201);
    const { client } = await openForm();
    fireEvent.change(screen.getByTestId("mf-create-company"), { target: { value: COMPANY } });
    await waitFor(() => expect(optionsOf("mf-create-matter")).toHaveLength(2));
    fireEvent.change(screen.getByTestId("mf-create-matter"), { target: { value: MATTER } });
    expect(chosen("mf-create-matter")).toBe(MATTER);

    table[MATTERS] = ok({ matters: [matters[1]] });
    await readAgain(client, MATTERS_KEY);
    await waitFor(() => expect(optionsOf("mf-create-matter")).toEqual([["", "No matter"]]));
    expect(chosen("mf-create-matter")).toBe("");

    const sent = await sendForm();
    expect(sent.matterId).toBeNull();
    expect(JSON.stringify(sent)).not.toContain(MATTER);
  });

  it("the page of an engagement, when a list that was read cannot be read again: the short reference is shown, not the name read earlier and not the stored id", async () => {
    const cell = (label: string) =>
      Array.from(screen.getByTestId("mf-detail").querySelectorAll("dt")).find((d) => d.textContent === label)?.nextElementSibling?.textContent;

    capability = capabilityRow({ partnerType: "angel_network" });
    engagement = engagementRow({ chapterId: CHAPTER });
    table[CHAPTERS] = ok({ chapters });
    let view = await drawEngagement();
    await waitFor(() => expect(cell("Chapter")).toBe("Toronto"));
    table[CHAPTERS] = refused(500, "READ_FAILED");
    await readAgain(view.client, CHAPTERS_KEY);
    await waitFor(() => expect(cell("Chapter")).toBe(partyReferenceLabel(CHAPTER)));
    expect(cell("Chapter")).not.toBe(CHAPTER);
    expect(document.body.textContent).not.toContain(CHAPTER);

    cleanup();
    capability = capabilityRow({ partnerType: "law" });
    engagement = engagementRow({ matterId: MATTER });
    table[MATTERS] = ok({ matters });
    view = await drawEngagement();
    await waitFor(() => expect(cell("Matter")).toBe("Seed financing"));
    table[MATTERS] = refused(500, "READ_FAILED");
    await readAgain(view.client, MATTERS_KEY);
    await waitFor(() => expect(cell("Matter")).toBe(partyReferenceLabel(MATTER)));
    expect(cell("Matter")).not.toBe(MATTER);
    expect(document.body.textContent).not.toContain(MATTER);
  });

  it("the page of an engagement shows the chapter's name and the matter's title, not the stored ids", async () => {
    const cell = (label: string) =>
      Array.from(screen.getByTestId("mf-detail").querySelectorAll("dt")).find((d) => d.textContent === label)?.nextElementSibling?.textContent;

    capability = capabilityRow({ partnerType: "angel_network" });
    engagement = engagementRow({ chapterId: CHAPTER });
    table[CHAPTERS] = ok({ chapters });
    await drawEngagement();
    await waitFor(() => expect(cell("Chapter")).toBe("Toronto"));
    expect(cell("Matter")).toBe("—");
    expect(document.body.textContent).not.toContain(CHAPTER);

    cleanup();
    capability = capabilityRow({ partnerType: "law" });
    engagement = engagementRow({ matterId: MATTER });
    table[MATTERS] = ok({ matters });
    await drawEngagement();
    await waitFor(() => expect(cell("Matter")).toBe("Seed financing"));
    expect(cell("Chapter")).toBe("—");
    expect(document.body.textContent).not.toContain(MATTER);

    /* A chapter that is not in the list reads as a short reference, never as the stored id. */
    cleanup();
    capability = capabilityRow({ partnerType: "angel_network" });
    engagement = engagementRow({ chapterId: CHAPTER });
    table[CHAPTERS] = ok({ chapters: [] });
    await drawEngagement();
    await waitFor(() => expect(sentTo(CHAPTERS).length).toBeGreaterThan(0));
    await waitFor(() => expect(cell("Chapter")).not.toBe("—"));
    expect(document.body.textContent).not.toContain(CHAPTER);
  });
});
