/**
 * Release 26.97.0 · the founder's card for a request from a Consortium Partner.
 *
 * The founder's dashboard is drawn whole, since the card is one of its parts. Every request goes through the
 * real `apiRequest`, with `fetch` answering; nothing is asked of a live server. The text read is answered 503
 * unless a case serves approved records, so the card shows the bundled words.
 *
 *   • the card's two paragraphs, and where they sit
 *   • Decline: what is sent, what is read again, what is said
 *   • each refusal of Confirm and of Decline shows its own line; anything else shows the unconfirmed line, and
 *     the server's own message is never shown
 *   • with no request the card is not drawn and no line is requested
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

/* Ids of the stored length: a company is `co_` and 36 characters, a request `mfho_` and 36. */
const COMPANY_ID = "co_6f8b0d24-5e7a-4c9d-b1f3-4a6c8e0b2d5f";
const REQUEST = "mfho_3b5d7f91-2a4c-4e6b-8d0f-1c3e5a7b9d2f";
const SECOND = "mfho_4c6e8a02-3b5d-4f7c-9e1a-2d4f6b8c0e3a";

const toastMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }), toast: toastMock }));

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => COMPANY_ID,
  useActiveCompany: () => ({
    isLoading: false,
    data: { activeCompanyId: COMPANY_ID, company: { id: COMPANY_ID, companyName: "Acme Robotics", billing: { plan: "founder_pro" } } },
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

const P = "founder.partner_request.";
const body = (suffix: string) => ({ ...FOUNDER_WAVE_G_SEED, ...FOUNDER_WAVE_H_SEED })[P + suffix].body;
const title = (suffix: string) => ({ ...FOUNDER_WAVE_G_SEED, ...FOUNDER_WAVE_H_SEED })[P + suffix].title as string;
const recordTitle = (suffix: string) => `Record title of ${suffix};`;
const recordBody = (suffix: string) => `Record body of ${suffix};`;

const waitingRow = (id: string, over: Record<string, unknown> = {}) => ({
  id, partnerId: "ac_consortium_partner_3b7e91c20d4f", partnerName: "Northside Partners", direction: "B_TO_A",
  initiatedAt: "2026-09-02T12:00:00.000Z", authorityArtifactRef: "Engagement letter, Acme Robotics, 3 March 2026", authorityExpiresAt: null,
  ...over,
});

let guidanceMode: "unavailable" | "approved" = "unavailable";
let guidanceUrls: string[] = [];
let list: Answer = ok({ companyId: COMPANY_ID, handovers: [] });
let listReads = 0;
let confirmAnswer: Answer = ok({ ok: true });
let declineAnswer: Answer = ok({ ok: true });
let posts: Array<{ path: string; body: unknown }> = [];

const requestKeysAsked = () =>
  Array.from(new Set(guidanceUrls.flatMap((u) => (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",")).filter((k) => k.startsWith(P)))).sort();

beforeEach(() => {
  toastMock.mockReset();
  queryClient.clear();
  guidanceMode = "unavailable";
  guidanceUrls = [];
  list = ok({ companyId: COMPANY_ID, handovers: [] });
  listReads = 0;
  confirmAnswer = ok({ ok: true });
  declineAnswer = ok({ ok: true });
  posts = [];
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: { method?: string; body?: unknown }) => {
    const u = String(url);
    const address = u.split("?")[0];
    const method = (init?.method ?? "GET").toUpperCase();
    const answer = async (a: Answer) => respond(typeof a === "function" ? await a() : a);
    if (address === "/api/guidance") {
      guidanceUrls.push(u);
      const url2 = new URL(u, "http://localhost");
      const keys = (url2.searchParams.get("keys") ?? "").split(",").filter((k) => k.startsWith(P));
      if (guidanceMode === "unavailable" || keys.length === 0) return respond({ status: 503, body: { ok: false } });
      const records: Record<string, unknown> = {};
      for (const k of keys) {
        const s = k.slice(P.length);
        records[k] = { title: recordTitle(s), body: recordBody(s), why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      }
      return respond(ok({ ok: true, records, missing: [] }));
    }
    if (address === "/api/founder/mf/handovers") {
      listReads += 1;
      expect(new URL(u, "http://localhost").searchParams.get("companyId")).toBe(COMPANY_ID);
      return answer(list);
    }
    if (method === "POST" && address.startsWith("/api/founder/mf/handovers/")) {
      let sent: unknown = null;
      if (typeof init?.body === "string") { try { sent = JSON.parse(init.body); } catch { sent = init.body; } }
      posts.push({ path: address, body: sent });
      return answer(address.endsWith("/decline") ? declineAnswer : confirmAnswer);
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

/* The card reads the list again through the application's own query client, so the dashboard is drawn inside it. */
function renderDashboard() {
  return render(
    <QueryClientProvider client={queryClient}>
      <RoleProvider>
        <TooltipProvider>
          <Dashboard />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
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
const card = () => screen.findByTestId("founder-handovers-card");
const isDisabled = (testid: string) => (screen.getByTestId(testid) as HTMLButtonElement).disabled;
/* A reply code is capitals joined by underscores. None is ever put in front of a person. */
const REPLY_CODE = /\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/;

describe("r97 the founder's card for a partner's request", () => {
  it("the first paragraph is the new line and no longer says that nothing changes until the founder confirms; the card's title is its stored line; the row and Confirm button are as they were", async () => {
    list = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
    renderDashboard();
    const el = await card();
    const paragraphs = Array.from(el.querySelectorAll("p"));
    expect(paragraphs[0]).toBe(screen.getByTestId("founder-handover-about"));
    expect(paragraphs[0].textContent).toBe(
      "Your Consortium Partner has asked you to confirm a change in how it works with your company. Choose Confirm to agree, or Decline. The partner cannot confirm its own request.",
    );
    expect(paragraphs[0].textContent).toBe(body("about"));
    expect(el.textContent).not.toContain("Nothing changes until you confirm");
    expect(el.textContent).toContain("Request awaiting your confirmation");
    expect(el.textContent).toContain(body("card_title"));
    expect(el.textContent).not.toContain("Hand-over");
    expect(screen.getByTestId(`founder-handover-${REQUEST}`).textContent).toContain("Move to Mode A: the partner acts for your company");
    expect(screen.getByTestId(`founder-handover-${REQUEST}`).textContent).toContain("by Northside Partners");
    expect(screen.getByTestId(`founder-handover-confirm-${REQUEST}`).textContent).toBe("Confirm");
    expect(screen.getByTestId(`founder-handover-decline-${REQUEST}`).textContent).toBe("Decline");
    await settled();
    expect(requestKeysAsked()).toEqual([
      ...Object.keys(FOUNDER_WAVE_G_SEED).filter((k) => k.startsWith(P)),
      P + "card_title", P + "confirmed", P + "confirm_failed", P + "load_failed",
      P + "move_to_mode_a", P + "move_to_mode_b", P + "letter_held", P + "letter_not_supplied",
    ].sort());
    expect(requestKeysAsked()).toHaveLength(16);
    for (const u of guidanceUrls.filter((g) => g.includes(P))) expect(new URL(u, "http://localhost").searchParams.get("audience")).toBe("founder");
  });

  it("the second paragraph is the line on the two modes, directly under the first and before the first row; approved records replace the bundled words of both", async () => {
    list = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST), waitingRow(SECOND, { direction: "A_TO_B" })] });
    renderDashboard();
    await card();
    const about = screen.getByTestId("founder-handover-about");
    const modes = screen.getByTestId("founder-handover-modes");
    expect(modes.textContent).toBe("Mode A: the partner acts for your company. Mode B: the partner advises; you act.");
    expect(modes.textContent).toBe(body("modes"));
    expect(about.nextElementSibling).toBe(modes);
    expect(modes.nextElementSibling).toBe(screen.getByTestId(`founder-handover-${REQUEST}`));
    expect(screen.getByTestId(`founder-handover-${SECOND}`).textContent).toContain("Move to Mode B: the partner advises; you act");

    cleanup();
    queryClient.clear();
    guidanceMode = "approved";
    renderDashboard();
    await card();
    await waitFor(() => expect(screen.getByTestId("founder-handover-about").textContent).toBe(recordBody("about")));
    expect(screen.getByTestId("founder-handover-modes").textContent).toBe(recordBody("modes"));
    expect(screen.getByTestId(`founder-handover-decline-${REQUEST}`).textContent).toBe(recordBody("decline_button"));
  });

  it("Decline posts to the decline request with the company's id, reads the list again and says Request declined; both buttons are off while it runs", async () => {
    list = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
    let release: (reply: Reply) => void = () => undefined;
    declineAnswer = () => new Promise<Reply>((resolve) => { release = resolve; });
    renderDashboard();
    await card();
    const readsBefore = listReads;
    fireEvent.click(screen.getByTestId(`founder-handover-decline-${REQUEST}`));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({ path: `/api/founder/mf/handovers/${REQUEST}/decline`, body: { companyId: COMPANY_ID } });
    await waitFor(() => expect(isDisabled(`founder-handover-decline-${REQUEST}`)).toBe(true));
    expect(isDisabled(`founder-handover-confirm-${REQUEST}`)).toBe(true);

    /* The request is declined: the list, read again, no longer holds it, and the card is gone. */
    list = ok({ companyId: COMPANY_ID, handovers: [] });
    release(ok({ handover: { id: REQUEST, status: "declined" } }));
    expect(await nextToast()).toEqual({ title: "Request declined", description: "The request was declined. Nothing changed for your company." });
    await waitFor(() => expect(listReads).toBeGreaterThan(readsBefore));
    await waitFor(() => expect(screen.queryByTestId("founder-handovers-card")).toBeNull());
    expect(posts).toHaveLength(1);
  });

  it("a refused Confirm shows its own line under the one title a failed Confirm has: a request that is no longer waiting, the founder's own request, an engagement that is not active; a request the server says it cannot find reads the unconfirmed line", async () => {
    const refusals: Array<[Reply, string]> = [
      [refused(409, "HANDOVER_NOT_PENDING", "HANDOVER_NOT_PENDING"), "refusal_not_waiting"],
      [refused(404, "HANDOVER_NOT_PENDING", "HANDOVER_NOT_PENDING"), "refusal_not_waiting"],
      [refused(404, "HANDOVER_NOT_FOUND"), "unconfirmed"],
      [refused(409, "HANDOVER_SELF_CONFIRM", "A hand-over cannot be confirmed by the party that initiated it."), "refusal_own_request"],
      [refused(409, "ENGAGEMENT_NOT_ACTIVE", "ENGAGEMENT_NOT_ACTIVE"), "refusal_not_active"],
    ];
    expect(body("unconfirmed")).toBe("Refresh the page and check before trying again.");
    expect(body("refusal_not_waiting")).toBe("This request is no longer waiting, so nothing was changed. Refresh the page to see what is waiting now.");
    for (const [reply, line] of refusals) {
      cleanup();
      queryClient.clear();
      toastMock.mockReset();
      posts = [];
      list = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
      confirmAnswer = reply;
      renderDashboard();
      await card();
      const readsBefore = listReads;
      fireEvent.click(screen.getByTestId(`founder-handover-confirm-${REQUEST}`));
      const said = await nextToast();
      expect(posts[0]).toEqual({ path: `/api/founder/mf/handovers/${REQUEST}/confirm`, body: { companyId: COMPANY_ID } });
      expect(said).toEqual({ variant: "destructive", title: "Could not confirm the request", description: body(line) });
      expect(said.title).toBe(body("confirm_failed"));
      expect(String(said.description)).not.toMatch(REPLY_CODE);
      /* The list is read again. It still holds the request, so the row stays, and both buttons can be used again. */
      await waitFor(() => expect(listReads).toBeGreaterThan(readsBefore));
      await waitFor(() => expect(isDisabled(`founder-handover-confirm-${REQUEST}`)).toBe(false));
      expect(isDisabled(`founder-handover-decline-${REQUEST}`)).toBe(false);
    }
  });

  it("a refused Decline of a request that is no longer waiting reads No longer waiting, with its sentence", async () => {
    for (const reply of [refused(409, "HANDOVER_NOT_PENDING", "HANDOVER_NOT_PENDING"), refused(404, "HANDOVER_NOT_PENDING", "HANDOVER_NOT_PENDING")]) {
      cleanup();
      queryClient.clear();
      toastMock.mockReset();
      list = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
      declineAnswer = reply;
      renderDashboard();
      await card();
      fireEvent.click(screen.getByTestId(`founder-handover-decline-${REQUEST}`));
      const said = await nextToast();
      expect(said).toEqual({
        variant: "destructive",
        title: "No longer waiting",
        description: "This request is no longer waiting, so nothing was changed. Refresh the page to see what is waiting now.",
      });
      expect(said.title).toBe(title("refusal_not_waiting"));
      expect(document.body.textContent).not.toMatch(/HANDOVER_/);
    }
  });

  it("a Confirm or a Decline the server answers with a request it cannot find reads the unconfirmed line and does not say the request is no longer waiting", async () => {
    list = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
    declineAnswer = refused(404, "HANDOVER_NOT_FOUND");
    confirmAnswer = refused(404, "HANDOVER_NOT_FOUND");
    renderDashboard();
    await card();

    fireEvent.click(screen.getByTestId(`founder-handover-decline-${REQUEST}`));
    let said = await nextToast();
    expect(said).toEqual({
      variant: "destructive",
      title: "We couldn't confirm the change",
      description: "Refresh the page and check before trying again.",
    });
    expect(said.title).toBe(title("unconfirmed"));
    expect(String(said.description)).not.toContain("no longer waiting");

    await waitFor(() => expect(isDisabled(`founder-handover-confirm-${REQUEST}`)).toBe(false));
    fireEvent.click(screen.getByTestId(`founder-handover-confirm-${REQUEST}`));
    said = await nextToast();
    expect(said).toEqual({
      variant: "destructive",
      title: "Could not confirm the request",
      description: "Refresh the page and check before trying again.",
    });
    expect(String(said.description)).not.toContain("no longer waiting");
    expect(document.body.textContent).not.toMatch(/HANDOVER_/);
    /* The row stays, and both buttons can be used again. */
    await waitFor(() => expect(isDisabled(`founder-handover-confirm-${REQUEST}`)).toBe(false));
    expect(isDisabled(`founder-handover-decline-${REQUEST}`)).toBe(false);
  });

  /* What the server answers a Confirm or a Decline with when the request is no longer waiting, and when it cannot
     find the request (which is also its answer to a person who is no longer a founder of the company). */
  const REFUSALS: Array<{ reply: Reply; declineTitle: string; sentence: string }> = [
    {
      reply: refused(409, "HANDOVER_NOT_PENDING", "HANDOVER_NOT_PENDING"),
      declineTitle: "No longer waiting",
      sentence: "This request is no longer waiting, so nothing was changed. Refresh the page to see what is waiting now.",
    },
    {
      reply: refused(404, "HANDOVER_NOT_FOUND"),
      declineTitle: "We couldn't confirm the change",
      sentence: "Refresh the page and check before trying again.",
    },
  ];
  const BUTTONS = ["confirm", "decline"] as const;
  async function pressRefused(button: (typeof BUTTONS)[number], refusal: (typeof REFUSALS)[number], listAfter: Reply) {
    cleanup();
    queryClient.clear();
    toastMock.mockReset();
    posts = [];
    list = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
    confirmAnswer = refusal.reply;
    declineAnswer = refusal.reply;
    renderDashboard();
    await card();
    const readsBefore = listReads;
    /* From here on the list answers differently: this is what the card gets when it reads the list again. */
    list = listAfter;
    fireEvent.click(screen.getByTestId(`founder-handover-${button}-${REQUEST}`));
    const said = await nextToast();
    expect(posts).toEqual([{ path: `/api/founder/mf/handovers/${REQUEST}/${button}`, body: { companyId: COMPANY_ID } }]);
    /* The toast is exactly the one a refusal always showed. */
    expect(said).toEqual({
      variant: "destructive",
      title: button === "confirm" ? "Could not confirm the request" : refusal.declineTitle,
      description: refusal.sentence,
    });
    await waitFor(() => expect(listReads).toBeGreaterThan(readsBefore));
  }

  it("after a refused Confirm or Decline the list is read again; when it no longer holds the request, the row and the card are gone and the toast is the one that was shown", async () => {
    for (const refusal of REFUSALS) {
      for (const button of BUTTONS) {
        await pressRefused(button, refusal, ok({ companyId: COMPANY_ID, handovers: [] }));
        await waitFor(() => expect(screen.queryByTestId(`founder-handover-${REQUEST}`)).toBeNull());
        expect(screen.queryByTestId("founder-handovers-card")).toBeNull();
        expect(screen.queryByTestId("founder-handovers-unavailable")).toBeNull();
        /* Nothing was sent a second time, and no second toast replaced the first. */
        await settled();
        expect(posts).toHaveLength(1);
        expect(toastMock).not.toHaveBeenCalled();
      }
    }
  });

  it("after a refused Confirm or Decline, a list that still holds another request keeps that row and drops the one that is gone", async () => {
    const OTHER = "mfho_7c1d5e0a-93b2-4f68-a1c4-5e9d0b2f6a37";
    for (const refusal of REFUSALS) {
      for (const button of BUTTONS) {
        await pressRefused(button, refusal, ok({ companyId: COMPANY_ID, handovers: [waitingRow(OTHER, { direction: "A_TO_B" })] }));
        await waitFor(() => expect(screen.queryByTestId(`founder-handover-${REQUEST}`)).toBeNull());
        expect(screen.getByTestId("founder-handovers-card")).toBeTruthy();
        expect(screen.getByTestId(`founder-handover-${OTHER}`)).toBeTruthy();
        expect(isDisabled(`founder-handover-confirm-${OTHER}`)).toBe(false);
        expect(isDisabled(`founder-handover-decline-${OTHER}`)).toBe(false);
      }
    }
  });

  it("after a refused Confirm or Decline, a list that answers 404 when it is read again: the card is not drawn, and no notice that the list could not be loaded takes its place", async () => {
    for (const refusal of REFUSALS) {
      for (const button of BUTTONS) {
        await pressRefused(button, refusal, refused(404, "COMPANY_NOT_FOUND"));
        await waitFor(() => expect(screen.queryByTestId("founder-handovers-card")).toBeNull());
        expect(screen.queryByTestId(`founder-handover-${REQUEST}`)).toBeNull();
        expect(screen.queryByTestId("founder-handovers-unavailable")).toBeNull();
        expect(document.body.textContent).not.toMatch(/HANDOVER_|COMPANY_NOT_FOUND/);
        await settled();
        expect(toastMock).not.toHaveBeenCalled();
      }
    }
  });

  it("any other failure shows the unconfirmed line and never the server's own message: a 401 on Decline, a 500 on Confirm, a 500 on Decline, a reply that cannot be read", async () => {
    const STORE_MESSAGE = `STRICT_PERSIST_FAILED: mf_handover.${REQUEST}: 0 rows`;
    const UNCONFIRMED = "Refresh the page and check before trying again.";
    expect(body("unconfirmed")).toBe(UNCONFIRMED);

    list = ok({ companyId: COMPANY_ID, handovers: [waitingRow(REQUEST)] });
    declineAnswer = refused(401, "UNAUTHORIZED", "Please sign in again to continue.");
    renderDashboard();
    await card();
    fireEvent.click(screen.getByTestId(`founder-handover-decline-${REQUEST}`));
    expect(await nextToast()).toEqual({ variant: "destructive", title: "We couldn't confirm the change", description: UNCONFIRMED });

    await waitFor(() => expect(isDisabled(`founder-handover-confirm-${REQUEST}`)).toBe(false));
    confirmAnswer = refused(500, "STRICT_PERSIST_FAILED", STORE_MESSAGE);
    fireEvent.click(screen.getByTestId(`founder-handover-confirm-${REQUEST}`));
    let said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "Could not confirm the request", description: UNCONFIRMED });

    await waitFor(() => expect(isDisabled(`founder-handover-decline-${REQUEST}`)).toBe(false));
    declineAnswer = refused(500, "STRICT_PERSIST_FAILED", STORE_MESSAGE);
    fireEvent.click(screen.getByTestId(`founder-handover-decline-${REQUEST}`));
    said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "We couldn't confirm the change", description: UNCONFIRMED });

    await waitFor(() => expect(isDisabled(`founder-handover-decline-${REQUEST}`)).toBe(false));
    declineAnswer = { status: 502, body: "<html>Bad gateway</html>" };
    fireEvent.click(screen.getByTestId(`founder-handover-decline-${REQUEST}`));
    said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "We couldn't confirm the change", description: UNCONFIRMED });

    const shown = document.body.textContent ?? "";
    expect(shown).not.toContain("mf_handover");
    expect(shown).not.toContain("STRICT_PERSIST_FAILED");
    expect(shown).not.toContain("Please sign in again");
  });

  it("with no request the card is not drawn and no line is requested; the same when the list is refused", async () => {
    renderDashboard();
    await waitFor(() => expect(listReads).toBeGreaterThan(0));
    await settled();
    expect(screen.queryByTestId("founder-handovers-card")).toBeNull();
    expect(screen.queryByTestId("founder-handover-about")).toBeNull();
    expect(requestKeysAsked()).toEqual([]);

    cleanup();
    queryClient.clear();
    listReads = 0;
    list = refused(404, "COMPANY_NOT_FOUND");
    renderDashboard();
    await waitFor(() => expect(listReads).toBeGreaterThan(0));
    await settled();
    expect(screen.queryByTestId("founder-handovers-card")).toBeNull();
    expect(requestKeysAsked()).toEqual([]);
  });
});
