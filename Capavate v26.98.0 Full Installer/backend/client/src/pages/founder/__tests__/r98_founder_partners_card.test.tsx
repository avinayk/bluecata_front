/**
 * The founder's card of the partners that work with the company, and the window that stops one of them.
 *
 * The founder's dashboard is drawn whole, since the card is one of its parts. Every request goes through the real
 * `apiRequest`, with `fetch` answering; nothing is asked of a live server. The text read is answered 503 unless a
 * case serves approved records, so the dashboard shows the bundled words.
 *
 *   • when the card is drawn, and when the notice stands in its place
 *   • the rows: name, footing and button; the words for a partner with no name on file
 *   • the window: what it shows, what it sends, and each result
 *   • the request card above it: its title, its two toasts and its notice, in the stored words
 *   • where the card sits, and its classes at two widths
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import Dashboard from "../Dashboard";
import { RoleProvider } from "@/lib/role";
import { queryClient } from "@/lib/queryClient";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FOUNDER_WAVE_G_SEED } from "@/lib/founderCopy.waveG.generated";
import { FOUNDER_WAVE_H_SEED } from "@/lib/founderCopy.waveH.generated";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;

/* Ids of the stored length: a company is `co_` and 36 characters, an engagement `mfeng_` and 36, a request
   `mfho_` and 36. */
const COMPANY_ID = "co_6f8b0d24-5e7a-4c9d-b1f3-4a6c8e0b2d5f";
const FIRST = "mfeng_2d4f6a8c-1b3d-4e5f-9a7b-0c2e4f6a8b1d";
const SECOND = "mfeng_7a9c1e3b-5d7f-4b2a-8c4e-6f8a0b2c4d6e";
const REQUEST = "mfho_3b5d7f91-2a4c-4e6b-8d0f-1c3e5a7b9d2f";
const OTHER_COMPANY_ID = "co_1c3e5a7b-9d2f-4b6d-8f0a-2c4e6a8b0d1f";
/* The company the founder has chosen. One case changes it while the page is drawn. */
let activeCompanyId = COMPANY_ID;

const toastMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }), toast: toastMock }));

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => activeCompanyId,
  useActiveCompany: () => ({
    isLoading: false,
    data: { activeCompanyId, company: { id: activeCompanyId, companyName: "Acme Robotics", billing: { plan: "founder_pro" } } },
  }),
}));

vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useLocation: () => ["/founder/dashboard", () => {}],
    Link: ({ children }: { children?: unknown }) => <span>{children as never}</span>,
  };
});

/* ── The transport ─────────────────────────────────────────────────────────── */

type Reply = { status: number; body: unknown };
type Answer = Reply | (() => Reply | Promise<Reply>);
const ok = (body: unknown): Reply => ({ status: 200, body });
const refused = (status: number, code: string, message?: string): Reply =>
  ({ status, body: message === undefined ? { error: code } : { error: code, message } });
const respond = (reply: Reply) => new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "Content-Type": "application/json" } });

const STOP = "founder.partner_stop.";
const ASK = "founder.partner_request.";
const SEED = { ...FOUNDER_WAVE_G_SEED, ...FOUNDER_WAVE_H_SEED };
const body = (key: string) => SEED[key].body;
const title = (key: string) => SEED[key].title as string;
const recordTitle = (key: string) => `Record title of ${key};`;
const recordBody = (key: string) => `Record body of ${key};`;

const partner = (id: string, over: Record<string, unknown> = {}) => ({ id, partnerName: "Northside Partners", mode: "B", ...over });
const partners = (...rows: unknown[]): Reply => ok({ companyId: COMPANY_ID, engagements: rows });
const waitingRow = (id: string) => ({
  id, partnerId: "ac_consortium_partner_3b7e91c20d4f", partnerName: "Northside Partners", direction: "B_TO_A",
  initiatedAt: "2026-09-02T12:00:00.000Z", authorityArtifactRef: "Engagement letter, Acme Robotics, 3 March 2026", authorityExpiresAt: null,
});

let guidanceMode: "unavailable" | "approved" = "unavailable";
let guidanceUrls: string[] = [];
let list: Answer = partners();
let listReads = 0;
let requests: Answer = ok({ companyId: COMPANY_ID, handovers: [] });
let requestReads = 0;
let stopAnswer: Answer = ok({ ok: true });
let confirmAnswer: Answer = ok({ ok: true });
let posts: Array<{ path: string; body: unknown }> = [];

const keysAsked = (prefix: string) =>
  Array.from(new Set(guidanceUrls.flatMap((u) => (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",")).filter((k) => k.startsWith(prefix)))).sort();

beforeEach(() => {
  toastMock.mockReset();
  queryClient.clear();
  activeCompanyId = COMPANY_ID;
  guidanceMode = "unavailable";
  guidanceUrls = [];
  list = partners();
  listReads = 0;
  requests = ok({ companyId: COMPANY_ID, handovers: [] });
  requestReads = 0;
  stopAnswer = ok({ ok: true });
  confirmAnswer = ok({ ok: true });
  posts = [];
  setWidth(1280);
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: { method?: string; body?: unknown }) => {
    const u = String(url);
    const address = u.split("?")[0];
    const method = (init?.method ?? "GET").toUpperCase();
    const answer = async (a: Answer) => respond(typeof a === "function" ? await a() : a);
    if (address === "/api/guidance") {
      guidanceUrls.push(u);
      const url2 = new URL(u, "http://localhost");
      const keys = (url2.searchParams.get("keys") ?? "").split(",").filter((k) => k.startsWith(STOP) || k.startsWith(ASK));
      if (guidanceMode === "unavailable" || keys.length === 0) return respond({ status: 503, body: { ok: false } });
      const records: Record<string, unknown> = {};
      for (const k of keys) records[k] = { title: recordTitle(k), body: recordBody(k), why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      return respond(ok({ ok: true, records, missing: [] }));
    }
    let sent: unknown = null;
    if (typeof init?.body === "string") { try { sent = JSON.parse(init.body); } catch { sent = init.body; } }
    if (method === "GET" && address === "/api/founder/mf/engagements") {
      listReads += 1;
      expect(new URL(u, "http://localhost").searchParams.get("companyId")).toBe(activeCompanyId);
      return answer(list);
    }
    if (method === "POST" && address.startsWith("/api/founder/mf/engagements/")) {
      posts.push({ path: address, body: sent });
      return answer(stopAnswer);
    }
    if (method === "GET" && address === "/api/founder/mf/handovers") {
      requestReads += 1;
      return answer(requests);
    }
    if (method === "POST" && address.startsWith("/api/founder/mf/handovers/")) {
      posts.push({ path: address, body: sent });
      return answer(confirmAnswer);
    }
    if (u.includes("/api/auth/me")) return respond(ok({ id: "u_founder", displayName: "Founder", role: "founder" }));
    if (u.includes("/api/founder/profile/completion")) return respond(ok({ percent: 50, missing: [] }));
    if (u.includes("/api/founder/dataroom/engagement")) return respond(ok({ topDocs: [], investors: [] }));
    if (u.includes("attribution")) return respond(ok({ attributedPartner: null }));
    return respond(ok([]));
  }));
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

/* The card reads its list again through the application's own query client, so the dashboard is drawn inside it. */
const page = () => (
  <QueryClientProvider client={queryClient}>
    <RoleProvider>
      <TooltipProvider>
        <Dashboard />
      </TooltipProvider>
    </RoleProvider>
  </QueryClientProvider>
);
function renderDashboard() {
  return render(page());
}
function drawAgain() {
  cleanup();
  queryClient.clear();
  toastMock.mockReset();
  guidanceUrls = [];
  posts = [];
  listReads = 0;
  requestReads = 0;
  return renderDashboard();
}
function setWidth(pixels: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: pixels });
  window.dispatchEvent(new Event("resize"));
}
async function settled() {
  await new Promise((r) => setTimeout(r, 40));
}
type Toast = { title?: unknown; description?: unknown; variant?: string };
async function nextToast(): Promise<Toast> {
  await waitFor(() => expect(toastMock).toHaveBeenCalled());
  const said = toastMock.mock.calls[toastMock.mock.calls.length - 1][0] as Toast;
  toastMock.mockReset();
  return said;
}
const card = () => screen.findByTestId("founder-partners-card");
const text = (testid: string) => screen.getByTestId(testid).textContent;
const classes = (el: Element) => el.getAttribute("class") ?? "";
async function openWindow(id: string) {
  fireEvent.click(screen.getByTestId(`founder-partner-stop-${id}`));
  return screen.findByTestId("founder-partner-stop-dialog");
}
/* A reply code is capitals joined by underscores. None is ever put in front of a person. */
const REPLY_CODE = /\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/;

describe("the founder's card of the partners that work with the company", () => {
  it("is not drawn with no engagement, while the list loads, or for a reply below 500, and then asks for no line of its own", async () => {
    renderDashboard();
    await waitFor(() => expect(listReads).toBeGreaterThan(0));
    await settled();
    expect(screen.queryByTestId("founder-partners-card")).toBeNull();
    expect(screen.queryByTestId("founder-partners-unavailable")).toBeNull();
    expect(keysAsked(STOP)).toEqual([]);

    /* While the list loads. */
    let release: (reply: Reply) => void = () => undefined;
    list = () => new Promise<Reply>((resolve) => { release = resolve; });
    drawAgain();
    await waitFor(() => expect(listReads).toBeGreaterThan(0));
    await settled();
    expect(screen.queryByTestId("founder-partners-card")).toBeNull();
    expect(screen.queryByTestId("founder-partners-unavailable")).toBeNull();
    expect(keysAsked(STOP)).toEqual([]);
    release(partners(partner(FIRST)));
    await card();

    /* A person who is not a founder of the company, and a person who is signed out. */
    for (const reply of [refused(404, "COMPANY_NOT_FOUND"), refused(401, "AUTH_REQUIRED")]) {
      list = reply;
      drawAgain();
      await waitFor(() => expect(listReads).toBeGreaterThan(0));
      await settled();
      expect(screen.queryByTestId("founder-partners-card")).toBeNull();
      expect(screen.queryByTestId("founder-partners-unavailable")).toBeNull();
      expect(keysAsked(STOP)).toEqual([]);
      expect(document.body.textContent).not.toMatch(/COMPANY_NOT_FOUND|AUTH_REQUIRED/);
    }
  });

  it("a list that answers 500 or more, or does not answer, shows the notice with Retry in the card's place; Retry reads the list again", async () => {
    for (const failing of [refused(500, "INTERNAL_ERROR", "SqliteError: no such table: mf_engagement"), { status: 502, body: "<html>Bad gateway</html>" }, refused(503, "WRITE_NOT_DURABLE")] as Reply[]) {
      list = failing;
      drawAgain();
      const notice = await screen.findByTestId("founder-partners-unavailable");
      expect(screen.queryByTestId("founder-partners-card")).toBeNull();
      expect(notice.textContent).toBe("The partners working with your company could not be loaded. Retry");
      expect(notice.textContent).toBe(`${body(STOP + "load_failed")} Retry`);
      expect(classes(notice)).toBe("mb-6 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900");
      const retry = notice.querySelector("button") as HTMLButtonElement;
      expect(retry.textContent).toBe("Retry");
      expect(classes(retry)).toBe("underline");
      expect(notice.textContent).not.toContain("mf_engagement");
      expect(notice.textContent).not.toMatch(REPLY_CODE);

      /* Retry reads again; a list that now answers draws the card. */
      const readsBefore = listReads;
      list = partners(partner(FIRST));
      fireEvent.click(retry);
      await waitFor(() => expect(listReads).toBeGreaterThan(readsBefore));
      await card();
      expect(screen.queryByTestId("founder-partners-unavailable")).toBeNull();
    }

    /* No reply at all. */
    list = () => { throw new TypeError("Failed to fetch"); };
    drawAgain();
    expect((await screen.findByTestId("founder-partners-unavailable")).textContent).toBe(`${body(STOP + "load_failed")} Retry`);

    /* With approved records the notice shows the stored sentence. */
    guidanceMode = "approved";
    list = refused(500, "INTERNAL_ERROR");
    drawAgain();
    await waitFor(() => expect(text("founder-partners-unavailable")).toBe(`${recordBody(STOP + "load_failed")} Retry`));
  });

  it("one row and two rows: each has the partner's name, the footing and the button; a partner with no name on file has the stored words", async () => {
    list = partners(partner(FIRST));
    renderDashboard();
    const el = await card();
    expect(el.querySelectorAll("[data-testid^='founder-partner-row-']")).toHaveLength(1);
    expect(text(`founder-partner-row-${FIRST}`)).toBe("Northside Partners · Advising (Mode B)Stop working with this partner");
    expect(text(`founder-partner-stop-${FIRST}`)).toBe("Stop working with this partner");
    expect(el.querySelector("h3, [class~='text-base']")?.textContent).toBe("Partners working with your company");
    const sentence = el.querySelector("p") as HTMLParagraphElement;
    expect(sentence.textContent).toBe(body(STOP + "card"));
    expect(sentence.textContent).toBe(
      "Each partner below has an active engagement with your company. Advising (Mode B) means the partner advises and you act. Acting for you (Mode A) means the partner holds a letter signed for your company that lets it act for the company. You can stop working with a partner at any time.",
    );
    await settled();
    expect(keysAsked(STOP).filter((k) => ["card", "footing_advising", "footing_acting", "name_missing", "button", "load_failed"].includes(k.slice(STOP.length)))).toHaveLength(6);
    for (const u of guidanceUrls.filter((g) => g.includes(STOP))) expect(new URL(u, "http://localhost").searchParams.get("audience")).toBe("founder");

    list = partners(partner(FIRST, { mode: "A" }), partner(SECOND, { partnerName: null }));
    drawAgain();
    const two = await card();
    const rows = Array.from(two.querySelectorAll("[data-testid^='founder-partner-row-']"));
    expect(rows.map((r) => r.getAttribute("data-testid"))).toEqual([`founder-partner-row-${FIRST}`, `founder-partner-row-${SECOND}`]);
    expect(rows[0].textContent).toBe("Northside Partners · Acting for you (Mode A)Stop working with this partner");
    expect(rows[1].textContent).toBe("A partner (name not on file) · Advising (Mode B)Stop working with this partner");
    expect(rows[1].textContent).toContain(body(STOP + "name_missing"));
    /* No id of an engagement or of a partner is put in front of the founder. */
    expect(two.textContent).not.toContain("mfeng_");
    expect(two.textContent).not.toContain("ac_consortium");
  });

  it("with approved records the card, its rows and the window show the stored words", async () => {
    guidanceMode = "approved";
    list = partners(partner(FIRST, { mode: "A" }), partner(SECOND, { partnerName: null }));
    renderDashboard();
    const el = await card();
    await waitFor(() => expect(text(`founder-partner-stop-${FIRST}`)).toBe(recordBody(STOP + "button")));
    expect(el.querySelector("p")?.textContent).toBe(recordBody(STOP + "card"));
    expect(el.textContent).toContain(recordTitle(STOP + "card"));
    expect(text(`founder-partner-row-${FIRST}`)).toBe(`Northside Partners · ${recordBody(STOP + "footing_acting")}${recordBody(STOP + "button")}`);
    expect(text(`founder-partner-row-${SECOND}`)).toBe(`${recordBody(STOP + "name_missing")} · ${recordBody(STOP + "footing_advising")}${recordBody(STOP + "button")}`);

    const dialog = await openWindow(SECOND);
    await waitFor(() => expect(text("founder-partner-stop-does")).toBe(recordBody(STOP + "dialog")));
    expect(dialog.textContent).toContain(recordTitle(STOP + "dialog"));
    expect(text("founder-partner-stop-which")).toBe(recordBody(STOP + "name_missing"));
    expect(text("founder-partner-stop-stays")).toBe(recordBody(STOP + "stays"));
    expect(text("founder-partner-stop-undo")).toBe(recordBody(STOP + "undo"));
    expect(text("founder-partner-stop-confirm")).toBe(recordBody(STOP + "button"));
    expect(text("founder-partner-stop-cancel")).toBe(recordBody(STOP + "cancel"));
    for (const heading of ["heading_does", "heading_stays", "heading_undo"]) expect(dialog.textContent).toContain(recordBody(STOP + heading));

    stopAnswer = ok({ ok: true, engagementId: SECOND, status: "TERMINATED", changed: true, closedRequests: 0 });
    fireEvent.click(screen.getByTestId("founder-partner-stop-confirm"));
    expect(await nextToast()).toEqual({ title: recordTitle(STOP + "done"), description: recordBody(STOP + "done") });
  });

  it("the window shows the title, the partner's name, the three headings with their sentences, a red button to confirm and Keep it; Keep it sends nothing", async () => {
    list = partners(partner(FIRST));
    renderDashboard();
    await card();
    expect(screen.queryByTestId("founder-partner-stop-dialog")).toBeNull();
    const dialog = await openWindow(FIRST);
    expect(dialog.querySelector("h2")?.textContent).toBe("Stop working with this partner?");
    expect(text("founder-partner-stop-which")).toBe("Northside Partners");
    const said = Array.from(dialog.querySelectorAll("p")).map((p) => p.textContent);
    expect(said).toEqual([
      "Northside Partners",
      "What this does", body(STOP + "dialog"),
      "What stays on record", body(STOP + "stays"),
      "Can it be undone", body(STOP + "undo"),
    ]);
    expect(body(STOP + "stays")).toContain(
      "The partner keeps your company on its client list, with its own notes and the company figures it could already see there (valuation and last raise).",
    );
    expect(body(STOP + "undo")).toBe("Not by you or by the partner. If you want to work with this partner again, ask Capavate support.");
    const confirm = screen.getByTestId("founder-partner-stop-confirm");
    expect(confirm.textContent).toBe("Stop working with this partner");
    expect(classes(confirm)).toContain("bg-destructive");
    const keep = screen.getByTestId("founder-partner-stop-cancel");
    expect(keep.textContent).toBe("Keep it");
    expect(dialog.textContent).not.toContain("mfeng_");

    fireEvent.click(keep);
    await waitFor(() => expect(screen.queryByTestId("founder-partner-stop-dialog")).toBeNull());
    await settled();
    expect(posts).toEqual([]);
    expect(toastMock).not.toHaveBeenCalled();
    expect(screen.getByTestId(`founder-partner-row-${FIRST}`)).toBeTruthy();
  });

  it("a confirmed stop posts the company's id to the stop address, says so, closes the window, and reads both lists again; the row leaves and the card with its last row", async () => {
    list = partners(partner(FIRST), partner(SECOND, { partnerName: "Harbour Capital", mode: "A" }));
    requests = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
    renderDashboard();
    await card();
    await screen.findByTestId("founder-handovers-card");
    await openWindow(FIRST);
    const listBefore = listReads;
    const requestsBefore = requestReads;
    /* What the lists answer once the engagement is ended: one partner left, and no request waiting. */
    list = partners(partner(SECOND, { partnerName: "Harbour Capital", mode: "A" }));
    requests = ok({ companyId: COMPANY_ID, handovers: [] });
    stopAnswer = ok({ ok: true, engagementId: FIRST, status: "TERMINATED", changed: true, closedRequests: 1 });
    fireEvent.click(screen.getByTestId("founder-partner-stop-confirm"));
    expect(await nextToast()).toEqual({ title: "You stopped working with this partner", description: "The engagement is ended." });
    expect(posts).toEqual([{ path: `/api/founder/mf/engagements/${FIRST}/stop`, body: { companyId: COMPANY_ID } }]);
    await waitFor(() => expect(screen.queryByTestId("founder-partner-stop-dialog")).toBeNull());
    await waitFor(() => expect(listReads).toBeGreaterThan(listBefore));
    await waitFor(() => expect(requestReads).toBeGreaterThan(requestsBefore));
    await waitFor(() => expect(screen.queryByTestId(`founder-partner-row-${FIRST}`)).toBeNull());
    expect(screen.getByTestId(`founder-partner-row-${SECOND}`)).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("founder-handovers-card")).toBeNull());

    /* The last row: the window names the second partner, and after the stop the card is not drawn. */
    await openWindow(SECOND);
    expect(text("founder-partner-stop-which")).toBe("Harbour Capital");
    list = partners();
    stopAnswer = ok({ ok: true, engagementId: SECOND, status: "TERMINATED", changed: true, closedRequests: 0 });
    fireEvent.click(screen.getByTestId("founder-partner-stop-confirm"));
    expect(await nextToast()).toEqual({ title: title(STOP + "done"), description: body(STOP + "done") });
    await waitFor(() => expect(screen.queryByTestId("founder-partners-card")).toBeNull());
    expect(screen.queryByTestId("founder-partners-unavailable")).toBeNull();
    expect(posts).toHaveLength(2);
  });

  it("each other result has its own words: already ended, not available, not saved, refused, and not confirmed for any other reply; no code and no sentence of the server is shown", async () => {
    const STORE_MESSAGE = `STRICT_PERSIST_FAILED: mf_engagement.${FIRST}: 0 rows`;
    const results: Array<{ name: string; reply: Reply; key: string; stays: boolean }> = [
      { name: "already ended", reply: ok({ ok: true, engagementId: FIRST, status: "TERMINATED", changed: false, closedRequests: 0 }), key: "already_ended", stays: false },
      { name: "not available", reply: refused(404, "ENGAGEMENT_NOT_FOUND"), key: "unavailable", stays: false },
      { name: "not saved", reply: refused(503, "WRITE_NOT_DURABLE", STORE_MESSAGE), key: "not_saved", stays: true },
      { name: "refused before any write", reply: refused(403, "origin_not_allowed", "Origin not allowed."), key: "refused", stays: true },
      { name: "a reply for another engagement", reply: ok({ ok: true, engagementId: SECOND, status: "TERMINATED", changed: true, closedRequests: 0 }), key: "unconfirmed", stays: false },
      { name: "a reply that is not ended", reply: ok({ ok: true, engagementId: FIRST, status: "ACTIVE", changed: true }), key: "unconfirmed", stays: false },
      { name: "a reply that does not say whether it changed", reply: ok({ ok: true, engagementId: FIRST, status: "TERMINATED" }), key: "unconfirmed", stays: false },
      { name: "a failure of the server", reply: refused(500, "STRICT_PERSIST_FAILED", STORE_MESSAGE), key: "unconfirmed", stays: false },
      { name: "503 with another code", reply: refused(503, "SERVICE_UNAVAILABLE"), key: "unconfirmed", stays: false },
      { name: "signed out", reply: refused(401, "AUTH_REQUIRED"), key: "unconfirmed", stays: false },
      { name: "a reply that cannot be read", reply: { status: 502, body: "<html>Bad gateway</html>" }, key: "unconfirmed", stays: false },
    ];
    expect(body(STOP + "already_ended")).toBe("This engagement had already ended, so nothing was changed.");
    expect(body(STOP + "unavailable")).toBe("This engagement is not available for your company. Refresh the page to see the current list.");
    expect(body(STOP + "not_saved")).toBe("Something went wrong on our side, and nothing was changed. Please try again in a moment.");
    expect(body(STOP + "refused")).toBe("Capavate did not accept this request, so nothing was changed. Refresh the page and try again. If it is refused again, ask Capavate support.");
    expect(body(STOP + "unconfirmed")).toBe("Refresh the page and check before trying again.");
    for (const { name, reply, key, stays } of results) {
      list = partners(partner(FIRST));
      drawAgain();
      await card();
      await openWindow(FIRST);
      const listBefore = listReads;
      const requestsBefore = requestReads;
      stopAnswer = reply;
      fireEvent.click(screen.getByTestId("founder-partner-stop-confirm"));
      const said = await nextToast();
      const expected: Toast = { title: title(STOP + key), description: body(STOP + key) };
      expect(said, name).toEqual(stays ? { variant: "destructive", ...expected } : expected);
      expect(String(said.description), name).not.toMatch(REPLY_CODE);
      expect(posts, name).toEqual([{ path: `/api/founder/mf/engagements/${FIRST}/stop`, body: { companyId: COMPANY_ID } }]);
      /* Both lists are read again after every result. */
      await waitFor(() => expect(listReads, name).toBeGreaterThan(listBefore));
      await waitFor(() => expect(requestReads, name).toBeGreaterThan(requestsBefore));
      if (stays) {
        expect(screen.getByTestId("founder-partner-stop-dialog"), name).toBeTruthy();
        await waitFor(() => expect((screen.getByTestId("founder-partner-stop-confirm") as HTMLButtonElement).disabled, name).toBe(false));
      } else {
        await waitFor(() => expect(screen.queryByTestId("founder-partner-stop-dialog"), name).toBeNull());
      }
      const shown = document.body.textContent ?? "";
      expect(shown, name).not.toContain("STRICT_PERSIST_FAILED");
      expect(shown, name).not.toContain("Origin not allowed");
      expect(shown, name).not.toMatch(/ENGAGEMENT_NOT_FOUND|WRITE_NOT_DURABLE|AUTH_REQUIRED/);
    }
  });

  it("the request card above shows its stored title, the toast of a confirmed request, the title of a failed one, and its own notice when its list cannot be read; a confirmed request changes the footing of the row already drawn, and a declined one does not read the list of partners again", async () => {
    list = partners(partner(FIRST));
    requests = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
    renderDashboard();
    const el = await screen.findByTestId("founder-handovers-card");
    expect(el.textContent).toContain("Request awaiting your confirmation");
    expect(el.textContent).not.toContain("Hand-over");
    /* The partner's row is already drawn, in the footing an engagement starts in. */
    await card();
    expect(text(`founder-partner-row-${FIRST}`)).toBe("Northside Partners · Advising (Mode B)Stop working with this partner");

    /* The server's reply to a confirmed request, and what the two lists answer from then on: the engagement is in
       the other footing and no request waits. */
    confirmAnswer = () => {
      list = partners(partner(FIRST, { mode: "A" }));
      requests = ok({ companyId: COMPANY_ID, handovers: [] });
      return ok({ ok: true, engagementId: FIRST, mode: "A" });
    };
    const listReadsBefore = listReads;
    fireEvent.click(screen.getByTestId(`founder-handover-confirm-${REQUEST}`));
    expect(await nextToast()).toEqual({ title: "Request confirmed", description: "The change your partner asked for is made." });
    expect(posts).toEqual([{ path: `/api/founder/mf/handovers/${REQUEST}/confirm`, body: { companyId: COMPANY_ID } }]);
    /* The row that was drawn changes with no reload of the page, and the request leaves its card. */
    await waitFor(() => expect(text(`founder-partner-row-${FIRST}`)).toBe("Northside Partners · Acting for you (Mode A)Stop working with this partner"));
    expect(listReads).toBeGreaterThan(listReadsBefore);
    await waitFor(() => expect(screen.queryByTestId("founder-handovers-card")).toBeNull());

    /* A declined request changes nothing of an engagement: the list of partners is not read again. */
    list = partners(partner(FIRST));
    requests = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
    drawAgain();
    await card();
    await screen.findByTestId(`founder-handover-decline-${REQUEST}`);
    await settled();
    const listReadsAtDecline = listReads;
    confirmAnswer = () => {
      requests = ok({ companyId: COMPANY_ID, handovers: [] });
      return ok({ ok: true, handoverId: REQUEST, status: "declined" });
    };
    fireEvent.click(screen.getByTestId(`founder-handover-decline-${REQUEST}`));
    await nextToast();
    expect(posts).toEqual([{ path: `/api/founder/mf/handovers/${REQUEST}/decline`, body: { companyId: COMPANY_ID } }]);
    await waitFor(() => expect(screen.queryByTestId("founder-handovers-card")).toBeNull());
    await settled();
    expect(listReads).toBe(listReadsAtDecline);
    expect(text(`founder-partner-row-${FIRST}`)).toBe("Northside Partners · Advising (Mode B)Stop working with this partner");

    /* A refused Confirm. */
    requests = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
    drawAgain();
    await screen.findByTestId(`founder-handover-confirm-${REQUEST}`);
    confirmAnswer = refused(409, "ENGAGEMENT_NOT_ACTIVE", "ENGAGEMENT_NOT_ACTIVE");
    fireEvent.click(screen.getByTestId(`founder-handover-confirm-${REQUEST}`));
    expect(await nextToast()).toEqual({ variant: "destructive", title: "Could not confirm the request", description: body(ASK + "refusal_not_active") });

    /* The list of requests cannot be read: the notice, with Retry, in the stored words. */
    for (const failing of [refused(500, "INTERNAL_ERROR"), { status: 502, body: "<html>Bad gateway</html>" }] as Reply[]) {
      requests = failing;
      drawAgain();
      const notice = await screen.findByTestId("founder-handovers-unavailable");
      expect(notice.textContent).toBe("Requests from your partner could not be loaded. Retry");
      expect(notice.textContent).toBe(`${body(ASK + "load_failed")} Retry`);
      expect(notice.textContent).not.toContain("hand-over");
      expect(classes(notice)).toBe("mb-6 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900");
      const readsBefore = requestReads;
      fireEvent.click(notice.querySelector("button") as HTMLButtonElement);
      await waitFor(() => expect(requestReads).toBeGreaterThan(readsBefore));
      await settled();
      expect(keysAsked(ASK)).toContain(ASK + "load_failed");
    }
    /* A reply below 500 draws neither the card nor the notice, and asks for no line. */
    requests = refused(404, "COMPANY_NOT_FOUND");
    drawAgain();
    await waitFor(() => expect(requestReads).toBeGreaterThan(0));
    await settled();
    expect(screen.queryByTestId("founder-handovers-unavailable")).toBeNull();
    expect(keysAsked(ASK)).toEqual([]);

    /* With approved records: the stored title, toast and notice. */
    guidanceMode = "approved";
    requests = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
    drawAgain();
    const stored = await screen.findByTestId("founder-handovers-card");
    await waitFor(() => expect(stored.textContent).toContain(recordBody(ASK + "card_title")));
    confirmAnswer = ok({ ok: true, engagementId: FIRST, mode: "A" });
    fireEvent.click(screen.getByTestId(`founder-handover-confirm-${REQUEST}`));
    expect(await nextToast()).toEqual({ title: recordTitle(ASK + "confirmed"), description: recordBody(ASK + "confirmed") });
    await waitFor(() => expect((screen.getByTestId(`founder-handover-confirm-${REQUEST}`) as HTMLButtonElement).disabled).toBe(false));
    confirmAnswer = refused(500, "STRICT_PERSIST_FAILED");
    fireEvent.click(screen.getByTestId(`founder-handover-confirm-${REQUEST}`));
    expect(await nextToast()).toEqual({ variant: "destructive", title: recordBody(ASK + "confirm_failed"), description: recordBody(ASK + "unconfirmed") });
    requests = refused(500, "INTERNAL_ERROR");
    drawAgain();
    await waitFor(() => expect(text("founder-handovers-unavailable")).toBe(`${recordBody(ASK + "load_failed")} Retry`));
  });

  it("a Confirm refused because the engagement is no longer active reads the list of partners again: the partner's row leaves, and the card with its last row", async () => {
    list = partners(partner(FIRST));
    requests = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
    renderDashboard();
    await card();
    expect(text(`founder-partner-row-${FIRST}`)).toBe("Northside Partners · Advising (Mode B)Stop working with this partner");
    await screen.findByTestId(`founder-handover-confirm-${REQUEST}`);
    await settled();

    /* The engagement ended after the page was drawn: the server refuses, and from then on the company has no
       active engagement and no request waits. */
    confirmAnswer = () => {
      list = partners();
      requests = ok({ companyId: COMPANY_ID, handovers: [] });
      return refused(409, "ENGAGEMENT_NOT_ACTIVE", "ENGAGEMENT_NOT_ACTIVE");
    };
    const listReadsBefore = listReads;
    fireEvent.click(screen.getByTestId(`founder-handover-confirm-${REQUEST}`));
    expect(await nextToast()).toEqual({ variant: "destructive", title: "Could not confirm the request", description: body(ASK + "refusal_not_active") });
    expect(posts).toEqual([{ path: `/api/founder/mf/handovers/${REQUEST}/confirm`, body: { companyId: COMPANY_ID } }]);
    await waitFor(() => expect(screen.queryByTestId(`founder-partner-row-${FIRST}`)).toBeNull());
    expect(listReads).toBeGreaterThan(listReadsBefore);
    await waitFor(() => expect(screen.queryByTestId("founder-partners-card")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("founder-handovers-card")).toBeNull());
    expect(document.body.textContent).not.toContain("Northside Partners");
    expect(document.body.textContent).not.toContain("ENGAGEMENT_NOT_ACTIVE");
  });

  it("a window left open is not kept when the founder changes company: the card of the new company is drawn with no window and without the first company's partner", async () => {
    list = partners(partner(FIRST));
    const view = renderDashboard();
    await card();
    const dialog = await openWindow(FIRST);
    expect(dialog.textContent).toContain("Northside Partners");

    /* The founder chooses another company while the window is open. */
    list = partners(partner(SECOND, { partnerName: "Harbour Advisers" }));
    activeCompanyId = OTHER_COMPANY_ID;
    view.rerender(page());
    await waitFor(() => expect(text(`founder-partner-row-${SECOND}`)).toBe("Harbour Advisers · Advising (Mode B)Stop working with this partner"));
    await settled();
    expect(screen.queryByTestId("founder-partner-stop-dialog")).toBeNull();
    expect(screen.queryByTestId(`founder-partner-row-${FIRST}`)).toBeNull();
    expect(document.body.textContent).not.toContain("Northside Partners");
    expect(posts).toEqual([]);

    /* The window of the new company opens for its own partner and posts the new company's id. */
    const next = await openWindow(SECOND);
    expect(next.textContent).toContain("Harbour Advisers");
    stopAnswer = ok({ ok: true, engagementId: SECOND, status: "TERMINATED", changed: true, closedRequests: 0 });
    fireEvent.click(screen.getByTestId("founder-partner-stop-confirm"));
    await waitFor(() => expect(posts).toEqual([{ path: `/api/founder/mf/engagements/${SECOND}/stop`, body: { companyId: OTHER_COMPANY_ID } }]));
  });

  it("the card sits directly under the request card, and directly under the request card's notice", async () => {
    list = partners(partner(FIRST));
    requests = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
    renderDashboard();
    const el = await card();
    const above = await screen.findByTestId("founder-handovers-card");
    expect(above.nextElementSibling).toBe(el);

    requests = refused(500, "INTERNAL_ERROR");
    drawAgain();
    const again = await card();
    expect((await screen.findByTestId("founder-handovers-unavailable")).nextElementSibling).toBe(again);

    /* Both lists unreadable: the two notices, the request card's first. */
    list = refused(500, "INTERNAL_ERROR");
    drawAgain();
    const second = await screen.findByTestId("founder-partners-unavailable");
    expect((await screen.findByTestId("founder-handovers-unavailable")).nextElementSibling).toBe(second);
  });

  it("the classes of the card, its sentence, its row and its button are the same at 1280 pixels and at 360 pixels, and the button's label stays on one line", async () => {
    for (const pixels of [1280, 360]) {
      setWidth(pixels);
      list = partners(partner(FIRST), partner(SECOND, { mode: "A" }));
      requests = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
      drawAgain();
      const el = await card();
      const above = await screen.findByTestId("founder-handovers-card");
      /* The card is drawn with the classes of the request card above it, part by part. */
      expect(classes(el), `${pixels}`).toBe(classes(above));
      expect(classes(el), `${pixels}`).toContain("mb-6");
      const header = el.firstElementChild as HTMLElement;
      expect(classes(header), `${pixels}`).toBe(classes(above.firstElementChild as HTMLElement));
      expect(classes(header), `${pixels}`).toContain("pb-2");
      expect(classes(header.firstElementChild as HTMLElement), `${pixels}`).toBe(classes((above.firstElementChild as HTMLElement).firstElementChild as HTMLElement));
      expect(classes(header.firstElementChild as HTMLElement), `${pixels}`).toContain("text-base");
      expect(classes(el.querySelector("p") as HTMLElement), `${pixels}`).toBe("text-xs text-muted-foreground");
      for (const id of [FIRST, SECOND]) {
        const row = screen.getByTestId(`founder-partner-row-${id}`);
        expect(classes(row), `${pixels}`).toBe("flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-2 text-sm");
        expect(classes(row), `${pixels}`).toBe(classes(screen.getByTestId(`founder-handover-${REQUEST}`)));
        /* The name and its footing are one piece and the button the other, so a narrow row wraps between them. */
        expect(row.children).toHaveLength(2);
        expect(classes(row.children[0].querySelector("span") as HTMLElement), `${pixels}`).toBe("text-xs text-muted-foreground");
        const button = screen.getByTestId(`founder-partner-stop-${id}`);
        expect(row.children[1]).toBe(button);
        /* The size and the kind of the Decline button of the request card. */
        expect(classes(button), `${pixels}`).toBe(classes(screen.getByTestId(`founder-handover-decline-${REQUEST}`)));
        expect(classes(button).split(/\s+/), `${pixels}`).toContain("whitespace-nowrap");
        expect(classes(button), `${pixels}`).not.toContain("bg-destructive");
        expect(button.textContent, `${pixels}`).toBe("Stop working with this partner");
        expect((button.textContent ?? "").length, `${pixels}`).toBe(30);
      }
    }
  });
});
