/**
 * Mounted CloseRoundPanel DOM tests.
 *
 * v26.65.0 #7 — strict close receipt + GET close-state protocol (actor /
 * company / round binding, fresh read proof, unknown POST outcome).
 * v26.78.0 W-1 — the panel is gated by the SERVER's readiness read-out
 * (GET close-state `readiness`) instead of the retired browser-side demo
 * reconciliation, and the close is confirmed by typing the round's name.
 *
 * Stubbed transport only: this is DOM/contract coverage, not runtime proof
 * (the server side is proven in server/__tests__/rl2779_w1_close_readiness*).
 * Only toast is mocked; the query client is real. The signed-in actor comes
 * from a stubbed /api/auth/me read through the real useEntitlement hook.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import path from "node:path";
import CloseRoundPanel from "../CloseRoundPanel";
import { RoleProvider } from "@/lib/role";
import { queryClient } from "@/lib/queryClient";

const spies = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: (v: unknown) => spies.toast(v) }),
  toast: (v: unknown) => spies.toast(v),
}));

const ROUND = "rnd_v2665_close_ui";
const COMPANY = "co_v2665_close_ui";
const ROUND_NAME = "Seed Extension 2026";
const CLOSE_URL = `/api/founder/rounds/${ROUND}/close`;
const STATE_URL = `/api/founder/rounds/${ROUND}/close-state`;
const PENDING_URL = `/api/founder/rounds/${ROUND}/pending-commitments`;
const ROUND2 = "rnd_v2665_close_ui_other";
const ACTOR = "u_v2665_founder_a";
const ACTOR2 = "u_v2665_founder_b";

type Reply = { status: number; body: unknown } | (() => Promise<Response>);
type Call = { method: string; url: string; body?: unknown };
let calls: Call[] = [];
let closeReply: Reply;
let stateReplies: Reply[];
let pendingReply: Reply;
let meReply: Reply;
const meOf = (userId: string) => ({ status: 200, body: { userId, isAuthed: true, isAdmin: false, role: "founder", identity: { id: userId, name: "Founder", email: "" }, founder: { companies: [], activeCompanyId: COMPANY } } });
const deferred = () => { let release!: (r: Response) => void; const p = new Promise<Response>((resolve) => { release = resolve; }); return { reply: () => p, release }; };

const response = (status: number, body: unknown): Response => {
  const raw = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300, status, statusText: String(status),
    headers: new Headers({ "content-type": "application/json" }),
    text: async () => raw, json: async () => JSON.parse(raw), clone: () => response(status, body),
  } as unknown as Response;
};
const answer = (r: Reply) => (typeof r === "function" ? r() : Promise.resolve(response(r.status, r.body)));
const durable = (state = "closed", currency: string | null = "CAD") => ({ roundId: ROUND, companyId: COMPANY, state, terminal: state !== "active", closeDate: "2026-10-08T12:00:00.000Z", currency });
const receipt = (over: Record<string, unknown> = {}) => ({
  ok: true, alreadyClosed: false, round: { id: ROUND, companyId: COMPANY, state: "closed" },
  durable: durable(), frozenChainHead: "CARRY_FORWARD_GENESIS", lapsedCommitments: 0, ...over,
});

/* ── W-1 readiness fixtures (shape of GET close-state `readiness`) ── */
const summary = (over: Record<string, unknown> = {}) => ({ roundName: ROUND_NAME, state: "active", currency: "CAD", fundedAwaitingCommit: 0, complianceHold: false, committedEntries: 3, pendingSoftCircles: 0, ...over });
const READY = { ready: true, blockers: [], summary: summary() };
const FUNDED_BLOCKER = { code: "uncommitted_funded", message: "2 investments have been marked as funded but are not on the cap table yet. Closing now would leave money you received out of the cap table, so commit them first.", fixPath: `/founder/rounds/${ROUND}#round-commit-pipeline` };
const HOLD_BLOCKER = { code: "compliance_hold", message: "A compliance hold is on this company. While a hold is on, the cap table cannot change, so the round cannot close. Capavate administrators place and release holds; contact Capavate support to resolve it.", fixPath: null };
const BLOCKED = { ready: false, blockers: [FUNDED_BLOCKER, HOLD_BLOCKER], summary: summary({ fundedAwaitingCommit: 2, complianceHold: true }) };
const CLOSED_READINESS = { ready: false, blockers: [{ code: "round_not_open", message: "This round is already closed. A closed round cannot be closed again.", fixPath: null }], summary: summary({ state: "closed" }) };

const openBody = (readiness: unknown = READY, ui: unknown = { serverReadiness: true }) => ({ ok: true, roundId: ROUND, companyId: COMPANY, terminal: false, state: "active", closeDate: null, currency: "CAD", readiness, ui });
const openState = { status: 200, body: openBody() };
const blockedState = { status: 200, body: openBody(BLOCKED) };
const closedState = { status: 200, body: { ok: true, roundId: ROUND, companyId: COMPANY, terminal: true, state: "closed", closeDate: "2026-10-08T12:00:00.000Z", currency: "CAD", readiness: CLOSED_READINESS, ui: { serverReadiness: true } } };
const stateBody = (over: Record<string, unknown>) => ({ status: 200, body: { ...closedState.body, ...over } });
const unavailableState = { status: 503, body: { ok: false, error: "CLOSE_STATE_UNAVAILABLE" } };

const toastTitles = () => spies.toast.mock.calls.map((c) => String((c[0] as { title?: string })?.title ?? ""));
const posts = () => calls.filter((c) => c.method === "POST" && c.url === CLOSE_URL);
const stateReads = () => calls.filter((c) => c.method === "GET" && c.url === STATE_URL).length;

const tree = (roundId = ROUND, companyId = COMPANY) => (
  <QueryClientProvider client={queryClient}><RoleProvider><CloseRoundPanel roundId={roundId} companyId={companyId} roundName="Page copy name" /></RoleProvider></QueryClientProvider>
);
function mount() {
  return render(tree());
}
/** Switch the signed-in actor and wait for the ACTUAL new authenticated
 *  render: the replacement instance (new actor key) issues its own close-state
 *  read. Only after that may a test release an old instance's promise. */
async function switchActor(userId: string) {
  const before = stateReads();
  meReply = meOf(userId);
  await act(async () => { await queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] }); });
  await waitFor(() => expect(stateReads()).toBeGreaterThan(before));
}
/** Flush pending microtasks/timers so any guarded continuation would have run. */
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
/** Wait for the actor instance's own auth, pending and close-state reads, then
 *  acquire the CURRENT button (never a node from the replaced instance). */
async function readyButton() {
  await screen.findByTestId("button-commit-close");
  await waitFor(() => expect(calls.some((c) => c.method === "GET" && c.url.startsWith("/api/auth/me"))).toBe(true));
  await waitFor(() => expect(stateReads()).toBeGreaterThan(0));
  await waitFor(() => expect(screen.queryByTestId("close-session-unavailable")).toBeNull());
  return screen.getByTestId("button-commit-close") as HTMLButtonElement;
}
/** Open the confirmation, type the round's recorded name, confirm. */
async function confirmClose(btn: HTMLButtonElement, typed = ROUND_NAME) {
  fireEvent.click(btn);
  const input = await screen.findByTestId("input-confirm-round-name");
  fireEvent.change(input, { target: { value: typed } });
  const confirm = screen.getByTestId("button-confirm-close") as HTMLButtonElement;
  await waitFor(() => expect(confirm.disabled).toBe(false));
  fireEvent.click(confirm);
  return confirm;
}

beforeEach(() => {
  calls = [];
  spies.toast.mockReset();
  closeReply = { status: 200, body: receipt() };
  stateReplies = [openState];
  pendingReply = { status: 200, body: { ok: true, count: 0, totalMinor: 0 } };
  meReply = meOf(ACTOR);
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET").toUpperCase();
    calls.push({ method, url: u, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (method === "POST" && u === CLOSE_URL) return answer(closeReply);
    if (method === "GET" && u === STATE_URL) return answer(stateReplies.length > 1 ? stateReplies.shift()! : stateReplies[0]!);
    if (method === "GET" && u === PENDING_URL) return answer(pendingReply);
    if (method === "GET" && u.startsWith("/api/auth/me")) return answer(meReply);
    return response(200, {});
  }));
});
afterEach(() => {
  cleanup(); queryClient.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks();
});

describe("CloseRoundPanel — W-1 server readiness read-out", () => {
  it("a ready round: read-out says ready with the round's own counts; Close is enabled", async () => {
    mount();
    const btn = await readyButton();
    await screen.findByTestId("close-readiness-ready");
    expect(screen.getByTestId("close-readiness-summary").textContent).toMatch(/3 investments are on the cap table, 0 are funded but not yet on the cap table, and 0 soft-circle commitments are still pending/);
    await waitFor(() => expect(btn.disabled).toBe(false));
  });

  it("a blocked round lists every server blocker with its fix link; Close stays disabled and nothing is posted", async () => {
    stateReplies = [blockedState];
    mount();
    const btn = await readyButton();
    await screen.findByTestId("close-readiness-blocked");
    expect(screen.getByTestId("close-blocker-uncommitted_funded").textContent).toMatch(/2 investments have been marked as funded/);
    expect(screen.getByTestId("close-blocker-compliance_hold").textContent).toMatch(/compliance hold/);
    const links = screen.getAllByTestId("link-close-blocker-fix");
    expect(links).toHaveLength(1); /* the hold has no founder-side fix */
    expect(links[0]!.getAttribute("href")).toContain("round-commit-pipeline");
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    await settle();
    expect(screen.queryByTestId("dialog-confirm-close")).toBeNull();
    expect(posts()).toHaveLength(0);
  });

  it("Check again re-reads readiness; once the blocker is fixed Close becomes available", async () => {
    stateReplies = [blockedState];
    mount();
    const btn = await readyButton();
    await screen.findByTestId("close-readiness-blocked");
    stateReplies = [openState];
    fireEvent.click(screen.getByTestId("button-recheck-readiness"));
    await screen.findByTestId("close-readiness-ready");
    await waitFor(() => expect(btn.disabled).toBe(false));
  });

  it.each([
    ["missing readiness", { ...openBody(), readiness: undefined }],
    ["ready:true with blockers", openBody({ ...BLOCKED, ready: true })],
    ["ready:false without blockers", openBody({ ...READY, ready: false })],
    ["non-integer count", openBody({ ...READY, summary: summary({ committedEntries: "3" }) })],
    ["blocker without a message", openBody({ ready: false, blockers: [{ code: "uncommitted_funded", message: "", fixPath: null }], summary: summary() })],
    ["another company's round", { ...openBody(), companyId: "co_other" }],
  ] as const)("an unverifiable readiness (%s) never enables Close", async (_label, body) => {
    stateReplies = [{ status: 200, body }];
    mount();
    await screen.findByTestId("close-state-unavailable");
    const btn = screen.getByTestId("button-commit-close") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.queryByTestId("close-readiness-ready")).toBeNull();
  });

  it("ui.close.serverReadiness off: the read-out is hidden and the server alone decides", async () => {
    stateReplies = [{ status: 200, body: openBody(BLOCKED, { serverReadiness: false }) }];
    closeReply = { status: 409, body: { ok: false, error: "CLOSE_BLOCKED", message: "This round is not ready to close. Nothing was changed.", blockers: [FUNDED_BLOCKER] } };
    mount();
    const btn = await readyButton();
    await screen.findByTestId("close-readiness-hidden");
    expect(screen.queryByTestId("close-readiness-blocked")).toBeNull();
    await waitFor(() => expect(btn.disabled).toBe(false));
    await confirmClose(btn);
    await screen.findByTestId("close-refused");
    expect(screen.getByTestId("close-refused-blockers").textContent).toMatch(/marked as funded/);
    expect(screen.queryByTestId("close-server-closed")).toBeNull();
    expect(posts()).toHaveLength(1);
  });
});

describe("CloseRoundPanel — W-1 typed-name confirmation", () => {
  it("the confirmation asks for the round's recorded name; a wrong name cannot confirm", async () => {
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    fireEvent.click(btn);
    await screen.findByTestId("dialog-confirm-close");
    expect(screen.getByTestId("text-confirm-word").textContent).toBe(ROUND_NAME);
    const input = screen.getByTestId("input-confirm-round-name");
    fireEvent.change(input, { target: { value: "Seed" } });
    const confirm = screen.getByTestId("button-confirm-close") as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    await settle();
    expect(posts()).toHaveLength(0);
    /* surrounding spaces and case do not matter; the words do */
    fireEvent.change(input, { target: { value: `  ${ROUND_NAME.toUpperCase()} ` } });
    await waitFor(() => expect(confirm.disabled).toBe(false));
  });

  it("Cancel closes the dialog without posting", async () => {
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    fireEvent.click(btn);
    await screen.findByTestId("dialog-confirm-close");
    fireEvent.click(screen.getByTestId("button-cancel-close"));
    await waitFor(() => expect(screen.queryByTestId("dialog-confirm-close")).toBeNull());
    expect(posts()).toHaveLength(0);
  });

  it("a round with no recorded name is confirmed by typing the word close", async () => {
    stateReplies = [{ status: 200, body: openBody({ ...READY, summary: summary({ roundName: "" }) }) }];
    render(<QueryClientProvider client={queryClient}><RoleProvider><CloseRoundPanel roundId={ROUND} companyId={COMPANY} /></RoleProvider></QueryClientProvider>);
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    fireEvent.click(btn);
    await screen.findByTestId("dialog-confirm-close");
    expect(screen.getByTestId("text-confirm-word").textContent).toBe("close");
  });
});

describe("CloseRoundPanel — server-verified close (r5 receipt)", () => {
  it("posts only reason and lapsePending; shows closed only after a verified terminal receipt; invalidates rounds, close-state and cap-table reads", async () => {
    const spy = vi.spyOn(queryClient, "invalidateQueries");
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    expect(screen.queryByTestId("close-server-closed")).toBeNull();
    await confirmClose(btn);
    await screen.findByTestId("close-server-closed");
    expect(posts()).toHaveLength(1);
    expect(posts()[0]!.body).toEqual({ reason: "manual_close", lapsePending: false });
    expect(toastTitles()).toContain("Round closed");
    expect(screen.getByTestId("panel-close-round").textContent).toMatch(/in CAD/);
    expect(screen.getByTestId("panel-close-round").textContent).not.toMatch(/USD/);
    expect(screen.queryByTestId("button-commit-close")).toBeNull();
    const keys = spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey?: unknown })?.queryKey ?? null));
    expect(keys).toContain(JSON.stringify(["/api/rounds"]));
    expect(keys).toContain(JSON.stringify([STATE_URL]));
    const predicate = spy.mock.calls.map((c) => (c[0] as { predicate?: (q: { queryKey: unknown[] }) => boolean })?.predicate).find(Boolean)!;
    expect(predicate({ queryKey: ["/api/founder/captable/ledger"] })).toBe(true);
    expect(predicate({ queryKey: ["/api/founder/rounds"] })).toBe(false);
    /* RL2779 integration (Opus F2): the Cap Table page's own company-scoped reads refresh too */
    expect(predicate({ queryKey: ["/api/companies", COMPANY, "securities", "display-truth", 1] })).toBe(true);
    expect(predicate({ queryKey: ["/api/companies", COMPANY, "cap-table"] })).toBe(true);
    expect(predicate({ queryKey: ["/api/companies", "co_other", "cap-table"] })).toBe(false);
  });

  it("post-commit listener failure: a throwing cache refresh after a verified close still shows closed and confirms", async () => {
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    const spy = vi.spyOn(queryClient, "invalidateQueries").mockImplementation(() => { throw new Error("listener fault"); });
    await confirmClose(btn);
    await screen.findByTestId("close-server-closed");
    expect(spy).toHaveBeenCalled();
    expect(posts()).toHaveLength(1);
    expect(toastTitles()).toContain("Round closed");
    expect(screen.queryByTestId("close-outcome-unknown")).toBeNull();
  });

  it("single-flight / double-close: repeated clicks while closing send one POST", async () => {
    let release!: (r: Response) => void;
    closeReply = () => new Promise<Response>((resolve) => { release = resolve; });
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    const confirm = await confirmClose(btn);
    fireEvent.click(confirm);
    await waitFor(() => expect(btn.disabled).toBe(true));
    fireEvent.click(btn);
    expect(posts()).toHaveLength(1);
    release(response(200, receipt()));
    await screen.findByTestId("close-server-closed");
    expect(posts()).toHaveLength(1);
  });

  it("a 4xx is a definitive refusal: not closed, no automatic retry", async () => {
    closeReply = { status: 403, body: { ok: false, error: "NOT_ROUND_OWNER" } };
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    await confirmClose(btn);
    const refused = await screen.findByTestId("close-refused");
    // RL2781 S11: unified founder/co-founder refusal replaces the old close-only copy.
    expect(refused.textContent).toContain("Only the company's founder or co-founder can lock a price, record investments or close a round. Ask them to do this step.");
    expect(screen.queryByTestId("close-server-closed")).toBeNull();
    await waitFor(() => expect(btn.disabled).toBe(false));
    expect(posts()).toHaveLength(1);
  });

  it("a 409 CLOSE_BLOCKED (readiness changed after the read) is refused, shows the server's blockers and re-reads readiness", async () => {
    closeReply = { status: 409, body: { ok: false, error: "CLOSE_BLOCKED", message: "This round is not ready to close. Nothing was changed.", blockers: [FUNDED_BLOCKER] } };
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    const before = stateReads();
    stateReplies = [{ status: 200, body: openBody({ ready: false, blockers: [FUNDED_BLOCKER], summary: summary({ fundedAwaitingCommit: 2 }) }) }];
    await confirmClose(btn);
    const refused = await screen.findByTestId("close-refused");
    expect(refused.textContent).toMatch(/Something changed since the last check/);
    expect(screen.getByTestId("close-refused-blockers").textContent).toMatch(/marked as funded/);
    await waitFor(() => expect(stateReads()).toBeGreaterThan(before));
    await screen.findByTestId("close-readiness-blocked");
    expect(btn.disabled).toBe(true);
    expect(posts()).toHaveLength(1);
  });

  it("lost response after commit: a network failure is reconciled by close-state; terminal there means verified closed", async () => {
    closeReply = () => Promise.reject(new TypeError("connection reset after commit"));
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    const readsBefore = stateReads();
    stateReplies = [closedState];
    await confirmClose(btn);
    await screen.findByTestId("close-server-closed");
    expect(stateReads()).toBeGreaterThan(readsBefore);
    expect(posts()).toHaveLength(1);
    expect(toastTitles()).toContain("Round closed");
  });

  it("a 5xx is an unknown outcome reconciled by close-state", async () => {
    closeReply = { status: 503, body: { ok: false, error: "CLOSE_UNAVAILABLE" } };
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    stateReplies = [closedState];
    await confirmClose(btn);
    await screen.findByTestId("close-server-closed");
    expect(posts()).toHaveLength(1);
  });

  it.each([
    ["wrong round id", receipt({ round: { id: "rnd_other" } })],
    ["non-terminal durable state", receipt({ durable: durable("active") })],
    ["durable bound to another round", receipt({ durable: { ...durable(), roundId: "rnd_other" } })],
    ["empty durable currency", receipt({ durable: { ...durable(), currency: "" } })],
    ["durable bound to another company", receipt({ durable: { ...durable(), companyId: "co_other" } })],
    ["durable terminal flag contradicts state", receipt({ durable: { ...durable(), terminal: false } })],
    ["missing alreadyClosed", receipt({ alreadyClosed: undefined })],
  ] as const)("a malformed 200 (%s) is never closed; reconcile shows still open; no automatic second POST", async (_label, body) => {
    closeReply = { status: 200, body };
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    await confirmClose(btn);
    await screen.findByTestId("close-not-closed");
    expect(screen.queryByTestId("close-server-closed")).toBeNull();
    await waitFor(() => expect(btn.disabled).toBe(false));
    expect(posts()).toHaveLength(1);
  });

  it("unknown outcome with an unreadable close-state keeps close disabled until Verify again confirms", async () => {
    closeReply = () => Promise.reject(new TypeError("network down"));
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    stateReplies = [unavailableState];
    await confirmClose(btn);
    await screen.findByTestId("close-outcome-unknown");
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    expect(posts()).toHaveLength(1);
    expect(toastTitles()).toContain("Close outcome unknown");
    expect(toastTitles()).not.toContain("Round closed");
    stateReplies = [closedState];
    fireEvent.click(screen.getByTestId("button-verify-close"));
    await screen.findByTestId("close-server-closed");
    expect(posts()).toHaveLength(1);
  });

  it.each([
    ["503 preview", { status: 503, body: { ok: false, error: "PENDING_UNAVAILABLE" } }],
    ["non-integer count", { status: 200, body: { ok: true, count: "3", totalMinor: 0 } }],
    ["ok:false", { status: 200, body: { ok: false, count: 0 } }],
  ] as const)("a failed or malformed pending preview (%s) is not zero: close stays disabled", async (_label, reply) => {
    pendingReply = reply;
    mount();
    const btn = await readyButton();
    await screen.findByTestId("close-pending-unavailable");
    await waitFor(() => expect(btn.disabled).toBe(true));
    fireEvent.click(btn);
    expect(posts()).toHaveLength(0);
    expect(screen.queryByTestId("close-pending-warning")).toBeNull();
  });

  it("pending commitments require acknowledgement and are lapsed by the server close", async () => {
    pendingReply = { status: 200, body: { ok: true, count: 2, totalMinor: 500000 } };
    mount();
    const btn = await readyButton();
    await screen.findByTestId("close-pending-warning");
    expect(btn.disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-ack-lapse"));
    await waitFor(() => expect(btn.disabled).toBe(false));
    await confirmClose(btn);
    await screen.findByTestId("close-server-closed");
    expect(posts()[0]!.body).toEqual({ reason: "manual_close", lapsePending: true });
  });

  it("on mount a server-terminal round shows the closed banner with no close control and no POST", async () => {
    stateReplies = [closedState];
    mount();
    await screen.findByTestId("close-server-closed");
    expect(screen.queryByTestId("button-commit-close")).toBeNull();
    expect(posts()).toHaveLength(0);
  });

  it("an unreadable close-state on mount is not shown as closed", async () => {
    stateReplies = [unavailableState];
    mount();
    await screen.findByTestId("close-state-unavailable");
    expect(screen.queryByTestId("close-server-closed")).toBeNull();
  });

  it("alreadyClosed receipt: banner and 'already closed' toast", async () => {
    closeReply = { status: 200, body: receipt({ alreadyClosed: true }) };
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    await confirmClose(btn);
    await screen.findByTestId("close-server-closed");
    expect(toastTitles()).toContain("Round already closed");
    expect(toastTitles()).not.toContain("Round closed");
  });
});

describe("CloseRoundPanel — U3 actor/company/round isolation and strict read proof", () => {
  it("a verified close on one round is not shown after the same instance switches to another round", async () => {
    const view = mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    await confirmClose(btn);
    await screen.findByTestId("close-server-closed");
    view.rerender(tree(ROUND2));
    await waitFor(() => expect(screen.queryByTestId("close-server-closed")).toBeNull());
    await settle();
    expect(screen.queryByTestId("close-server-closed")).toBeNull();
  });

  it("a verified close is not shown after the same instance switches company", async () => {
    const view = mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    await confirmClose(btn);
    await screen.findByTestId("close-server-closed");
    view.rerender(tree(ROUND, "co_v2665_other_company"));
    await waitFor(() => expect(screen.queryByTestId("close-server-closed")).toBeNull());
    await settle();
    expect(screen.queryByTestId("close-server-closed")).toBeNull();
  });

  it("a verified close is not carried to a different signed-in actor", async () => {
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    await confirmClose(btn);
    await screen.findByTestId("close-server-closed");
    stateReplies = [openState];
    await switchActor(ACTOR2);
    await waitFor(() => expect(screen.queryByTestId("close-server-closed")).toBeNull());
    await settle();
    expect(screen.queryByTestId("close-server-closed")).toBeNull();
  });

  it.each([
    ["round replaced", "round"],
    ["actor replaced", "actor"],
    ["unmounted", "unmount"],
  ] as const)("stale response: a delayed POST completion after the context was %s does not seal, invalidate or toast", async (_label, how) => {
    const d = deferred();
    closeReply = d.reply;
    const view = mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    await confirmClose(btn);
    await waitFor(() => expect(posts()).toHaveLength(1));
    if (how === "round") view.rerender(tree(ROUND2));
    else if (how === "actor") { stateReplies = [openState]; await switchActor(ACTOR2); }
    else view.unmount();
    const spy = vi.spyOn(queryClient, "invalidateQueries");
    await act(async () => { d.release(response(200, receipt())); });
    await settle();
    expect(toastTitles()).not.toContain("Round closed");
    expect(spy.mock.calls.some((c) => JSON.stringify((c[0] as { queryKey?: unknown })?.queryKey) === JSON.stringify(["/api/rounds"]))).toBe(false);
    expect(screen.queryByTestId("close-server-closed")).toBeNull();
  });

  it("a delayed close-state reconcile after an actor change does not seal or toast into the new context", async () => {
    closeReply = { status: 503, body: { ok: false, error: "CLOSE_UNAVAILABLE" } };
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    const d = deferred();
    stateReplies = [d.reply];
    const readsBefore = stateReads();
    await confirmClose(btn);
    await waitFor(() => expect(posts()).toHaveLength(1));
    await waitFor(() => expect(stateReads()).toBeGreaterThan(readsBefore));
    stateReplies = [openState];
    await switchActor(ACTOR2);
    await act(async () => { d.release(response(200, closedState.body)); });
    await settle();
    expect(toastTitles()).not.toContain("Round closed");
    expect(toastTitles()).not.toContain("Close outcome unknown");
    expect(screen.queryByTestId("close-server-closed")).toBeNull();
  });

  it("no confirmed signed-in session: close is disabled, nothing is read or posted", async () => {
    meReply = { status: 200, body: { userId: "", isAuthed: false } };
    mount();
    await screen.findByTestId("close-session-unavailable");
    const btn = screen.getByTestId("button-commit-close") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    await settle();
    expect(posts()).toHaveLength(0);
    expect(stateReads()).toBe(0);
  });

  it("no company: there is no fallback company; nothing is read or posted", async () => {
    render(<QueryClientProvider client={queryClient}><RoleProvider><CloseRoundPanel roundId={ROUND} /></RoleProvider></QueryClientProvider>);
    await waitFor(() => expect(calls.some((c) => c.url.startsWith("/api/auth/me"))).toBe(true));
    await screen.findByTestId("close-session-unavailable");
    await settle();
    expect(stateReads()).toBe(0);
    expect(posts()).toHaveLength(0);
  });

  it.each([
    ["terminal:false with a terminal state", stateBody({ terminal: false, state: "closed" })],
    ["terminal:true with an open state", stateBody({ terminal: true, state: "active" })],
  ] as const)("a contradictory close-state (%s) on mount is unverified, not closed", async (_label, reply) => {
    stateReplies = [reply];
    mount();
    await screen.findByTestId("close-state-unavailable");
    expect(screen.queryByTestId("close-server-closed")).toBeNull();
  });

  it.each([
    ["terminal:false with a terminal state", stateBody({ terminal: false, state: "closed_funded" })],
    ["terminal:true with an open state", stateBody({ terminal: true, state: "active" })],
  ] as const)("a contradictory close-state (%s) during reconcile is unknown, not an open retry grant", async (_label, reply) => {
    closeReply = { status: 503, body: { ok: false, error: "CLOSE_UNAVAILABLE" } };
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    stateReplies = [reply];
    await confirmClose(btn);
    await screen.findByTestId("close-outcome-unknown");
    expect(screen.queryByTestId("close-not-closed")).toBeNull();
    expect(btn.disabled).toBe(true);
  });

  it.each([
    ["403", { status: 403, body: { ok: false, error: "NOT_ROUND_OWNER" } }],
    ["404", { status: 404, body: { ok: false, error: "ROUND_NOT_FOUND" } }],
    ["503", unavailableState],
  ] as const)("cached terminal data followed by a %s read is not fresh proof of closed", async (_label, failure) => {
    stateReplies = [closedState];
    const first = mount();
    await screen.findByTestId("close-server-closed");
    first.unmount();
    stateReplies = [failure];
    mount();
    await screen.findByTestId("close-state-unavailable");
    expect(screen.queryByTestId("close-server-closed")).toBeNull();
  });

  it("the panel's own verified POST proof is retained when a later refresh fails", async () => {
    mount();
    const btn = await readyButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    await confirmClose(btn);
    await screen.findByTestId("close-server-closed");
    stateReplies = [unavailableState];
    await act(async () => { await queryClient.invalidateQueries({ queryKey: [STATE_URL] }); });
    await settle();
    expect(screen.getByTestId("close-server-closed")).toBeTruthy();
  });

  it("an existing funded round reads as terminal on mount, labelled Funded, with no close control", async () => {
    stateReplies = [stateBody({ state: "funded" })];
    mount();
    await screen.findByTestId("close-server-closed");
    expect(screen.getByTestId("panel-close-round").textContent).toMatch(/recorded this round as funded/);
    expect(screen.queryByTestId("button-commit-close")).toBeNull();
  });

  it("a terminal round with no recorded currency shows 'currency not recorded', never USD", async () => {
    stateReplies = [stateBody({ currency: null })];
    mount();
    await screen.findByTestId("close-server-closed");
    expect(screen.getByTestId("panel-close-round").textContent).toMatch(/in currency not recorded/);
    expect(screen.getByTestId("panel-close-round").textContent).not.toMatch(/USD/);
  });

  it("a future planned close date is shown as the recorded close date, never as when the close happened", async () => {
    stateReplies = [stateBody({ closeDate: "2027-03-31T00:00:00.000Z" })];
    mount();
    await screen.findByTestId("close-server-closed");
    expect(screen.getByTestId("close-recorded-close-date").textContent).toMatch(/2027/);
    expect(screen.getByTestId("close-execution-time-note").textContent).toMatch(/not shown here/);
  });
});

describe("CloseRoundPanel — W-1 the demo fixture is gone from the production panel", () => {
  /* executable source only: comments may name what was removed and why */
  const src = readFileSync(path.resolve(__dirname, "..", "CloseRoundPanel.tsx"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
  it("does not import or call the demo reconciliation, and carries no demo names or fallback company", () => {
    expect(src).not.toMatch(/buildDemoComputeOpts|runReconciliation/);
    expect(src).not.toMatch(/Avi Barnes|founder-avi|YC Cohort SAFE|co-acme/);
  });
});
