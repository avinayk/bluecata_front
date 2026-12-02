/**
 * Release 26.96.0 · the opening lines of Messages and of Posts, and the done message for a connect request.
 *
 * Every request goes through the real `apiRequest`, with `fetch` answering a real `Response`. Nothing is asked of a
 * live server. The shared messages page, the shared posts feed and the page of one post are replaced by plain
 * markers: they are other audiences' components, and this file proves only that the new lines stand outside them.
 *
 *   Messages
 *   • the opening lines are the first thing in the screen, before the connect requests, the New message button and
 *     the shared messages page
 *   • "Request accepted" or "Request declined" is shown exactly once when the reply holds `ok: true` and
 *     `request.status` equal to `accepted` or `declined`, by the status in the reply; never when the reply succeeds
 *     without them; a failure shows today's failure message and nothing else
 *   Posts
 *   • the opening lines are drawn in the list, directly before the shared feed, and never on the page of one post
 *   Both
 *   • the keys the page requests are the keys it draws; none is requested before the partner identity is known
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";

const toastSpy = vi.hoisted(() => vi.fn());
const route = vi.hoisted(() => ({ detail: false as boolean, id: "" }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }), toast: toastSpy }));
vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useSearch: () => "",
    useLocation: () => ["/collective/partner/messages", vi.fn()],
    useRoute: () => [route.detail, { id: route.id }],
    useRouter: () => ({}),
    Redirect: () => null,
    Link: ({ href, children, ...rest }: { href?: string; children?: React.ReactNode }) => react.createElement("a", { href: href ?? "#", ...rest }, children),
  };
});
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));
vi.mock("@/lib/role", () => ({ useRole: () => ({ role: null, setRole: vi.fn() }), RoleProvider: ({ children }: { children?: React.ReactNode }) => children }));
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ title, children }: { title: string; children: React.ReactNode }) => <div data-testid="shell" data-title={title}>{children}</div> };
});
vi.mock("@/components/comms/MessagesPage", () => ({ MessagesPage: () => <div data-testid="shared-messages-page" /> }));
vi.mock("@/components/comms/MessagingAudienceNotice", () => ({ MessagingAudienceNotice: () => <div data-testid="shared-audience-notice" /> }));
vi.mock("@/components/comms/PostsFeed", () => ({ PostsFeed: () => <div data-testid="shared-posts-feed" /> }));
vi.mock("@/pages/PostDetail", () => ({ default: () => <div data-testid="shared-post-detail" /> }));

import PartnerMessages from "../PartnerMessages";
import PartnerPosts from "../PartnerPosts";

const P = "partner.workspace.";
const seedTitle = (k: string) => PARTNER_WAVE_F_SEED[P + k].title as string;
const seedBody = (k: string) => PARTNER_WAVE_F_SEED[P + k].body;

/** The records each page reads; the title and the body of every one are shown (section 6.5, rows 95 to 98). */
const MESSAGES_KEYS = ["messages.intro", "messages.connect_accepted_done", "messages.connect_declined_done"];
const POSTS_KEYS = ["posts.intro"];

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function record(title: string | null, body: string) {
  return { title, body, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
}
const never = () => new Promise<Response>(() => undefined);
function asked(url: string): { keys: string[]; audience: string | null } {
  const q = new URL(url, "http://localhost").searchParams;
  return { keys: (q.get("keys") ?? "").split(",").filter(Boolean), audience: q.get("audience") };
}
/** A reply in which every requested record holds words that are not the bundled ones. */
const editedReply = (url: string) =>
  json(200, { ok: true, records: Object.fromEntries(asked(url).keys.map((k) => [k, record(`[T:${k}]`, `[B:${k}]`)])), missing: [] });

type Answer = () => Response | Promise<Response>;
let guidanceAnswer: (url: string) => Response | Promise<Response>;
let identityAnswer: Answer;
let requestsAnswer: Answer;
let respondAnswer: Answer;
let guidanceUrls: string[] = [];
let calls: Array<{ url: string; method: string; body: unknown }> = [];

const identity = (subRole: string) => () =>
  json(200, { partnerId: "p_ux96", tier: "builder", subRole, status: "active", identity: { userId: "u_ux96", email: "pat@example.com", name: "Pat" } });
const ONE_REQUEST = {
  ok: true,
  requests: [{ id: "cr1", questionId: "q1", requesterUserId: "u_member", message: "Can you help?", status: "requested", declineReason: null, createdAt: "2026-10-01T00:00:00Z", respondedAt: null }],
};
const RESPOND = "/api/partner/me/connect-requests/cr1/respond";

beforeEach(() => {
  toastSpy.mockReset();
  route.detail = false;
  route.id = "";
  guidanceUrls = [];
  calls = [];
  guidanceAnswer = () => json(200, { ok: true, records: {}, missing: [] });
  identityAnswer = identity("managing_partner");
  requestsAnswer = () => json(200, ONE_REQUEST);
  respondAnswer = () => json(200, { ok: true, request: { id: "cr1", status: "accepted" } });
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET");
    calls.push({ url: u, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (u.includes("/api/guidance")) { guidanceUrls.push(u); return guidanceAnswer(u); }
    if (u.includes("/api/partner/me/agreement")) return json(200, { signedCurrent: true, canSign: false, state: "current" });
    if (u === RESPOND && method === "POST") return respondAnswer();
    if (u === "/api/partner/me/connect-requests") return requestsAnswer();
    if (u === "/api/partner/me") return identityAnswer();
    return json(404, { error: "not stubbed" });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function draw(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}
const text = (testid: string) => screen.getByTestId(testid).textContent;
const waveKeysAsked = () => guidanceUrls.flatMap((u) => asked(u).keys).filter((k) => k.startsWith(P));
const full = (keys: string[]) => keys.map((k) => P + k).sort();
/** Everything a person can read on the screen now: the text and the messages shown. */
function onScreen(): string {
  const parts = [document.body.textContent ?? ""];
  for (const c of toastSpy.mock.calls) parts.push(JSON.stringify(c[0]));
  return parts.join("\n");
}
const settle = () => new Promise((r) => setTimeout(r, 40));
const doneMessages = () => toastSpy.mock.calls.map((c) => c[0] as { title?: string; description?: string; variant?: string }).filter((m) => m.variant !== "destructive");

async function answer(action: "accept" | "decline") {
  fireEvent.click(await screen.findByTestId(`partner-connect-${action}-cr1`));
  await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === RESPOND)).toBe(true));
}
/** The list of requests is read once when the panel is drawn and once more after an answer. */
const rereadAfterAnswer = () => waitFor(() => expect(calls.filter((c) => c.method === "GET" && c.url === "/api/partner/me/connect-requests").length).toBe(2));

describe("Messages · the opening lines", () => {
  for (const subRole of ["managing_partner", "associate", "bd", "analyst", "viewer"]) {
    it(`${subRole}: first in the screen, outside the shared messages page`, async () => {
      identityAnswer = identity(subRole);
      draw(<PartnerMessages />);
      const intro = await screen.findByTestId("messages-intro");
      const shell = screen.getByTestId("shell");
      expect(shell.firstElementChild).toBe(intro);
      expect(intro.textContent).toBe(seedTitle("messages.intro") + seedBody("messages.intro"));
      /* everything that was on the screen is still there, after the opening lines */
      const panel = await screen.findByTestId("partner-connect-requests");
      const shared = screen.getByTestId("shared-messages-page");
      const order = Array.from(shell.querySelectorAll("[data-testid]")).map((el) => el.getAttribute("data-testid"));
      expect(order.indexOf("messages-intro")).toBe(0);
      expect(order.indexOf("partner-connect-requests")).toBeGreaterThan(0);
      expect(order.indexOf("partner-new-dm-button")).toBeGreaterThan(order.indexOf("partner-connect-requests"));
      expect(order.indexOf("shared-messages-page")).toBeGreaterThan(order.indexOf("partner-new-dm-button"));
      expect(order.indexOf("shared-audience-notice")).toBeGreaterThan(order.indexOf("shared-messages-page"));
      expect(shared.contains(intro)).toBe(false);
      expect(panel.contains(intro)).toBe(false);
      expect(screen.queryByTestId("read-only-note")).toBeNull();
      /* answering a request is offered to the same two roles as before */
      expect(screen.queryByTestId("partner-connect-accept-cr1") !== null).toBe(subRole === "managing_partner" || subRole === "associate");
    });
  }
});

describe("Messages · the done message for a connect request", () => {
  it("accepting: \"Request accepted\" exactly once when the reply holds ok and the status accepted", async () => {
    draw(<PartnerMessages />);
    await answer("accept");
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toEqual({ title: seedTitle("messages.connect_accepted_done"), description: seedBody("messages.connect_accepted_done") });
    await rereadAfterAnswer();
    await settle();
    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(calls.find((c) => c.url === RESPOND)!.body).toEqual({ action: "accept" });
  });

  it("declining: \"Request declined\" exactly once when the reply holds ok and the status declined", async () => {
    respondAnswer = () => json(200, { ok: true, request: { id: "cr1", status: "declined" } });
    draw(<PartnerMessages />);
    fireEvent.change(await screen.findByTestId("partner-connect-decline-reason-cr1"), { target: { value: "Not our field" } });
    await answer("decline");
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toEqual({ title: seedTitle("messages.connect_declined_done"), description: seedBody("messages.connect_declined_done") });
    await rereadAfterAnswer();
    await settle();
    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(calls.find((c) => c.url === RESPOND)!.body).toEqual({ action: "decline", declineReason: "Not our field" });
  });

  it("the message follows the status in the reply, not the button that was pressed", async () => {
    respondAnswer = () => json(200, { ok: true, request: { id: "cr1", status: "declined" } });
    draw(<PartnerMessages />);
    await answer("accept");
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toEqual({ title: seedTitle("messages.connect_declined_done"), description: seedBody("messages.connect_declined_done") });
  });

  for (const [what, reply] of [
    ["holds ok and no request", { ok: true }],
    ["holds request as null", { ok: true, request: null }],
    ["holds a request with no status", { ok: true, request: { id: "cr1" } }],
    ["holds the status as null", { ok: true, request: { id: "cr1", status: null } }],
    ["holds another status", { ok: true, request: { id: "cr1", status: "answered" } }],
    ["holds the status and no ok", { request: { id: "cr1", status: "accepted" } }],
    ["holds the status and ok false", { ok: false, request: { id: "cr1", status: "accepted" } }],
    ["holds the status and ok as a word", { ok: "true", request: { id: "cr1", status: "accepted" } }],
  ] as const) {
    it(`is not shown when the reply succeeds and ${what}; the list is still read again`, async () => {
      respondAnswer = () => json(200, reply);
      draw(<PartnerMessages />);
      await answer("accept");
      await rereadAfterAnswer();
      await settle();
      expect(toastSpy).not.toHaveBeenCalled();
    });
  }

  it("is not shown on a failure, which shows today's failure message only", async () => {
    respondAnswer = () => json(409, { ok: false, error: "request_cancelled" });
    draw(<PartnerMessages />);
    await answer("accept");
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toMatchObject({ variant: "destructive", title: "Could not respond" });
    await settle();
    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(doneMessages()).toEqual([]);
  });
});

describe("Messages · the records", () => {
  it("requests exactly the keys it draws, and draws an approved record in place of the bundled wording", async () => {
    guidanceAnswer = editedReply;
    draw(<PartnerMessages />);
    await waitFor(() => expect(text("messages-intro")).toBe(`[T:${P}messages.intro][B:${P}messages.intro]`));
    expect(onScreen()).not.toContain(seedBody("messages.intro"));
    await answer("accept");
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toEqual({ title: `[T:${P}messages.connect_accepted_done]`, description: `[B:${P}messages.connect_accepted_done]` });
    let seen = onScreen();
    cleanup();

    respondAnswer = () => json(200, { ok: true, request: { id: "cr1", status: "declined" } });
    draw(<PartnerMessages />);
    await answer("decline");
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(2));
    seen += onScreen();

    for (const suffix of MESSAGES_KEYS) {
      expect(seen, `${suffix}: title`).toContain(`[T:${P}${suffix}]`);
      expect(seen, `${suffix}: body`).toContain(`[B:${P}${suffix}]`);
    }
    /* one list, asked by the page itself; the panel asks for nothing */
    expect(guidanceUrls.length).toBeGreaterThan(0);
    for (const u of guidanceUrls) expect(asked(u)).toEqual({ keys: full(MESSAGES_KEYS), audience: "partner" });
  });

  it("requests no key while the partner identity is pending", async () => {
    identityAnswer = never;
    draw(<PartnerMessages />);
    await settle();
    expect(screen.queryByTestId("messages-intro")).toBeNull();
    expect(screen.queryByTestId("shared-messages-page")).toBeNull();
    expect(waveKeysAsked()).toEqual([]);
  });

  it("requests no key after the partner identity is refused", async () => {
    identityAnswer = () => json(403, { error: "not a partner" });
    draw(<PartnerMessages />);
    await waitFor(() => expect(calls.some((c) => c.url === "/api/partner/me")).toBe(true));
    await settle();
    expect(screen.queryByTestId("messages-intro")).toBeNull();
    expect(waveKeysAsked()).toEqual([]);
  });
});

describe("Posts · the opening lines", () => {
  it("are drawn in the list, first in the screen and directly before the shared feed", async () => {
    draw(<PartnerPosts />);
    const intro = await screen.findByTestId("posts-intro");
    const shell = screen.getByTestId("shell");
    expect(shell.getAttribute("data-title")).toBe("Posts");
    expect(shell.firstElementChild).toBe(intro);
    expect(intro.textContent).toBe(seedTitle("posts.intro") + seedBody("posts.intro"));
    const feed = screen.getByTestId("shared-posts-feed");
    expect(intro.nextElementSibling).toBe(feed);
    expect(shell.children.length).toBe(2);
    expect(screen.queryByTestId("shared-post-detail")).toBeNull();
  });

  it("are not drawn on the page of one post", async () => {
    route.detail = true;
    route.id = "post_1";
    draw(<PartnerPosts />);
    await screen.findByTestId("shared-post-detail");
    expect(screen.getByTestId("shell").getAttribute("data-title")).toBe("Post");
    expect(screen.getByTestId("link-back-partner-posts")).toBeTruthy();
    expect(screen.queryByTestId("posts-intro")).toBeNull();
    expect(document.body.textContent).not.toContain(seedTitle("posts.intro"));
    expect(document.body.textContent).not.toContain(seedBody("posts.intro"));
    expect(screen.queryByTestId("shared-posts-feed")).toBeNull();
  });

  it("are drawn in the list when the address ends in a slash with no post named", async () => {
    route.detail = true;
    route.id = "";
    draw(<PartnerPosts />);
    expect(await screen.findByTestId("posts-intro")).toBeTruthy();
    expect(screen.getByTestId("shared-posts-feed")).toBeTruthy();
  });
});

describe("Posts · the records", () => {
  it("requests exactly the key it draws, and draws an approved record in place of the bundled wording", async () => {
    guidanceAnswer = editedReply;
    draw(<PartnerPosts />);
    await waitFor(() => expect(text("posts-intro")).toBe(`[T:${P}posts.intro][B:${P}posts.intro]`));
    expect(document.body.textContent).not.toContain(seedBody("posts.intro"));
    expect(guidanceUrls.length).toBe(1);
    expect(asked(guidanceUrls[0])).toEqual({ keys: full(POSTS_KEYS), audience: "partner" });
  });

  it("requests no key while the partner identity is pending", async () => {
    identityAnswer = never;
    draw(<PartnerPosts />);
    await settle();
    expect(screen.queryByTestId("posts-intro")).toBeNull();
    expect(screen.queryByTestId("shared-posts-feed")).toBeNull();
    expect(waveKeysAsked()).toEqual([]);
  });

  it("requests no key after the partner identity is refused", async () => {
    identityAnswer = () => json(403, { error: "not a partner" });
    draw(<PartnerPosts />);
    await waitFor(() => expect(calls.some((c) => c.url === "/api/partner/me")).toBe(true));
    await settle();
    expect(screen.queryByTestId("posts-intro")).toBeNull();
    expect(waveKeysAsked()).toEqual([]);
  });
});
