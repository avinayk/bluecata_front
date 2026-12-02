/**
 * Release 26.98.0, wave 4 part A, item S17, Billing: "Cancel at period end" asks first.
 *
 * A press on "Cancel at period end" opens a window that names the end of the paid period, says what the
 * cancellation does, what stays on record and that it cannot be reversed. Nothing is sent before the red
 * button. The red button first reads the subscription once more; the request is sent only when it is still the
 * subscription and the period end the window named, and it carries both. "Cancellation scheduled" is said only
 * for a reply that names that subscription and that date.
 *
 * Every request is answered by a stand-in `fetch` with a real `Response`. Nothing is asked of a live server.
 * What the window's sentences say of the server is held by `server/__tests__/r98_confirm_window_server_facts.test.ts`.
 * No date is written out in this file: the text of a date is read from the card of the page.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, act } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";
import { queryClient } from "@/lib/queryClient";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

const toastSpy = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }), toast: toastSpy }));
vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useSearch: () => "?tab=subscription",
    useLocation: () => ["/collective/partner/billing", vi.fn()],
    useRoute: () => [false, {}],
    useRouter: () => ({}),
    Redirect: () => null,
    Link: ({ href, children, ...rest }: { href?: string; children?: React.ReactNode }) => react.createElement("a", { href: href ?? "#", ...rest }, children),
  };
});
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));
vi.mock("@/lib/role", () => ({ useRole: () => ({ role: null, setRole: vi.fn() }), RoleProvider: ({ children }: { children?: React.ReactNode }) => children }));
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children: React.ReactNode }) => <div data-testid="shell">{children}</div> };
});

import PartnerBilling from "../PartnerBilling";

const P = "partner.workspace.";
const WORDS: Record<string, { title: string | null; body: string }> = { ...PARTNER_WAVE_E_SEED, ...PARTNER_WAVE_H_SEED };
const words = (suffix: string) => WORDS[P + suffix];
const SUBSCRIPTION = "/api/partner/me/subscription";
const CANCEL = "/api/partner/me/subscription/cancel";
const NOT_SENT = "No cancellation was sent. Refresh the page and check your subscription before you try again.";
const NO_DATE = "No end date is shown for your subscription, so this window cannot confirm whether the cancellation was scheduled. Refresh the page and check Billing before you try again.";
const SHARED_UNCONFIRMED = "Refresh and check before trying again.";

type Row = {
  id: string; tierSlug: string; cycle: string; status: string; amountMinor: number; currency: string;
  currentPeriodEnd: string | null; graceUntil: string | null; cancelledAt?: string | null;
};
/** The subscription the page holds when the window is opened. */
const FIRST: Row = {
  id: "psub_first", tierSlug: "builder", cycle: "annual", status: "active", amountMinor: 120000, currency: "USD",
  currentPeriodEnd: "2027-03-14T12:00:00.000Z", graceUntil: null,
};
/** The same subscription after its period has restarted. */
const LATER: Row = { ...FIRST, currentPeriodEnd: "2027-04-14T12:00:00.000Z" };
/** Another subscription of the same firm, with the same period end and another amount. */
const OTHER: Row = { ...FIRST, id: "psub_other", amountMinor: 240000 };
/** A subscription for which no period end is on file. */
const UNDATED: Row = { ...FIRST, currentPeriodEnd: null };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
/** The reply of the subscription address, in the server's form. */
function reply(row: Row | null, more: Record<string, unknown> = {}) {
  return {
    subscription: null,
    agreement: null,
    partnerSubscription: row,
    partnerSubscriptionHistory: row ? [row] : [],
    partnerSubscriptionEvents: [],
    partnerSubscriptionChanges: [],
    enforcement: null,
    lifecycleUnavailable: null,
    membershipStanding: null,
    activationSync: { changed: 0, errors: 0 },
    purchasableCycles: ["annual"],
    unavailableCycles: ["monthly"],
    ...more,
  };
}
/** The server's answer to a cancellation at period end: the same row with the period end as its cancellation date. */
function scheduled(row: Row, more: Record<string, unknown> = {}) {
  return json(200, { ok: true, subscription: { ...row, cancelledAt: row.currentPeriodEnd }, creditMinor: 0, immediate: false, ...more });
}

type Call = { url: string; method: string; body: unknown };
let subRole = "managing_partner";
let calls: Call[] = [];
/** What the subscription address answers; `n` is the number of the read, from one. */
let subscriptionAnswer: (n: number) => Response;
let cancelAnswer: (body: unknown) => Response;
let subscriptionReads = 0;

function install() {
  toastSpy.mockReset();
  queryClient.clear();
  calls = [];
  subscriptionReads = 0;
  subRole = "managing_partner";
  subscriptionAnswer = () => json(200, reply(FIRST));
  cancelAnswer = () => scheduled(FIRST);
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET");
    let body: unknown = null;
    try { body = typeof init?.body === "string" ? JSON.parse(init.body) : null; } catch { body = init?.body; }
    calls.push({ url: u, method, body });
    if (u.includes("/api/guidance")) return json(200, { ok: true, records: {}, missing: [] });
    if (u === "/api/partner/me") {
      return json(200, { partnerId: "p_r98", tier: "builder", subRole, status: "active", identity: { userId: "u_r98", email: "pat@example.com", name: "Pat" } });
    }
    if (u === SUBSCRIPTION && method === "GET") { subscriptionReads += 1; return subscriptionAnswer(subscriptionReads); }
    if (u === CANCEL && method === "POST") return cancelAnswer(body);
    return json(404, { error: "not stubbed" });
  }));
}
beforeEach(install);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  queryClient.clear();
});

function draw() {
  return render(<QueryClientProvider client={queryClient}><PartnerBilling /></QueryClientProvider>);
}
/** A second page in the same case: the first is taken down and everything counted starts again. */
function again() {
  cleanup();
  vi.unstubAllGlobals();
  install();
}
const isRead = (c: Call) => c.method === "GET" && c.url === SUBSCRIPTION;
const isPost = (c: Call) => c.method === "POST" && c.url === CANCEL;
const posts = (list: Call[] = calls) => list.filter(isPost);
const reads = (list: Call[] = calls) => list.filter(isRead);
const keysAsked = () => calls.filter((c) => c.url.includes("/api/guidance")).flatMap((c) => (new URL(c.url, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean));
const windowOpen = () => screen.queryByTestId("billing-cancel-dialog") !== null;
const text = (id: string) => screen.getByTestId(id).textContent;
const allWords = () => `${document.body.textContent ?? ""} ${JSON.stringify(toastSpy.mock.calls)}`;
const quiet = () => new Promise((r) => setTimeout(r, 50));

/** What the card of the page says: the text beside "Period ends", and the amount. */
function card(): { periodEnds: string; amount: string } {
  const el = screen.getByTestId("partner-subscription-lifecycle");
  const label = Array.from(el.querySelectorAll("dt")).find((d) => d.textContent === "Period ends");
  return { periodEnds: label?.nextElementSibling?.textContent ?? "", amount: text("lifecycle-amount") ?? "" };
}
/** What the card says for a row, read from a page drawn for that row alone and then taken down. */
async function cardFor(row: Row): Promise<{ periodEnds: string; amount: string }> {
  subscriptionAnswer = () => json(200, reply(row));
  draw();
  await screen.findByTestId("partner-subscription-lifecycle");
  const seen = card();
  again();
  return seen;
}
async function openWindow() {
  fireEvent.click(await screen.findByTestId("subscription-cancel-btn"));
  await screen.findByTestId("billing-cancel-dialog");
}
type Said = { variant?: string; title: string; description: unknown };
/** One press on the red button: what the window then said, and every request from the press on. */
async function pressRed(): Promise<{ said: Said; since: Call[] }> {
  const mark = calls.length;
  fireEvent.click(screen.getByTestId("billing-cancel-confirm"));
  await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(reads(calls.slice(mark)).length).toBeGreaterThanOrEqual(2));
  await quiet();
  return { said: toastSpy.mock.calls[0][0] as Said, since: calls.slice(mark) };
}
/** The page with the window open on the first subscription, and then one press on the red button. */
async function openAndPress() {
  draw();
  await openWindow();
  return pressRed();
}
/** The reads of the subscription before the first cancel request, and after it. */
function aroundPost(since: Call[]): { before: number; after: number } {
  const at = since.findIndex(isPost);
  return { before: reads(since.slice(0, at)).length, after: reads(since.slice(at + 1)).length };
}
function expectNothingSent(said: Said, since: Call[]) {
  expect(posts()).toEqual([]);
  expect(said.title).toBe("Not done");
  expect(said.description).toBe(NOT_SENT);
  expect(said.variant).toBeUndefined();
  expect(reads(since).length).toBe(2);
  expect(windowOpen()).toBe(false);
  expect(allWords()).not.toContain("Changed while open");
  expect(allWords().toLowerCase()).not.toContain("nothing was changed");
}

describe("Billing: the window that asks before a cancellation is scheduled", () => {
  it("a press on \"Cancel at period end\" sends no cancel request and opens the window", async () => {
    draw();
    await screen.findByTestId("subscription-cancel-btn");
    expect(windowOpen()).toBe(false);
    await openWindow();
    await quiet();
    expect(posts()).toEqual([]);
    expect(calls.filter((c) => c.method !== "GET")).toEqual([]);
    expect(screen.getByTestId("billing-cancel-dialog").textContent).toContain("Cancel at the end of the paid period?");
    expect(text("billing-cancel-confirm")).toBe("Cancel at period end");
    expect(text("billing-cancel-cancel")).toBe("Keep it");
  });

  it("the window names the end of the paid period with the same date text as \"Period ends\" on the card", async () => {
    draw();
    await openWindow();
    const onCard = card().periodEnds;
    expect(onCard.length).toBeGreaterThan(3);
    expect(text("billing-cancel-which")).toContain("Your paid period ends on");
    expect(text("billing-cancel-which")).toBe(words("remove.billing_cancel.which").body.replace("{date}", onCard));
    expect(text("billing-cancel-which")).toBe(`Your paid period ends on ${onCard}.`);
  });

  it("with no period end on file the window has no line that names a date", async () => {
    subscriptionAnswer = () => json(200, reply(UNDATED));
    draw();
    await openWindow();
    expect(screen.queryByTestId("billing-cancel-which")).toBeNull();
    expect(screen.getByTestId("billing-cancel-dialog").textContent).not.toContain("Your paid period ends on");
    expect(text("billing-cancel-does")).toBe(words("remove.billing_cancel.dialog").body);
  });

  it("the window shows the three stored bodies, and the last says that a scheduled cancellation cannot be reversed", async () => {
    draw();
    await openWindow();
    expect(text("billing-cancel-does")).toBe(words("remove.billing_cancel.dialog").body);
    expect(text("billing-cancel-stays")).toBe(words("remove.billing_cancel.stays").body);
    expect(text("billing-cancel-undo")).toBe(words("remove.billing_cancel.undo").body);
    expect(text("billing-cancel-undo")).toBe("No. A cancellation that has been scheduled cannot be reversed.");
    expect(text("billing-cancel-stays")).toContain("No money is returned");
  });

  it("\"Keep it\" closes the window, and neither a cancel request nor a second read of the subscription was sent", async () => {
    draw();
    await openWindow();
    const readsBefore = reads().length;
    fireEvent.click(screen.getByTestId("billing-cancel-cancel"));
    await waitFor(() => expect(windowOpen()).toBe(false));
    await quiet();
    expect(posts()).toEqual([]);
    expect(reads().length).toBe(readsBefore);
    expect(toastSpy).not.toHaveBeenCalled();
  });

  it("the red button first reads the subscription once and then sends one cancel request that carries the subscription and the period end the window named", async () => {
    const { since } = await openAndPress();
    const order = since.filter((c) => isRead(c) || isPost(c)).map((c) => (isPost(c) ? "POST" : "GET"));
    expect(order.slice(0, 2)).toEqual(["GET", "POST"]);
    expect(posts(since).length).toBe(1);
    expect(posts().length).toBe(1);
    expect(posts()[0].body).toEqual({ immediate: false, expectedSubscriptionId: FIRST.id, expectedPeriodEnd: FIRST.currentPeriodEnd });
  });

  it("the reads of one press are counted: nothing sent, a refusal for a change, a failure, a success, and \"Keep it\"", async () => {
    /* Nothing sent: the read before and the read after, and no cancel request. */
    subscriptionAnswer = (n) => json(200, reply(n === 1 ? FIRST : LATER));
    let run = await openAndPress();
    expect(posts(run.since)).toEqual([]);
    expect(reads(run.since).length).toBe(2);

    /* A cancel request the server refuses because the subscription changed: one read before it and one after it. */
    again();
    cancelAnswer = () => json(409, { error: "SUBSCRIPTION_CHANGED" });
    run = await openAndPress();
    expect(posts(run.since).length).toBe(1);
    expect(aroundPost(run.since)).toEqual({ before: 1, after: 1 });

    /* A cancel request that fails on the server: the same. */
    again();
    cancelAnswer = () => json(500, { error: "CANCEL_FAILED", message: "The cancellation could not be written." });
    run = await openAndPress();
    expect(posts(run.since).length).toBe(1);
    expect(aroundPost(run.since)).toEqual({ before: 1, after: 1 });

    /* A cancel request that succeeds: one read before it, and after it one or two. */
    again();
    run = await openAndPress();
    expect(posts(run.since).length).toBe(1);
    const around = aroundPost(run.since);
    expect(around.before).toBe(1);
    expect(around.after).toBeGreaterThanOrEqual(1);
    expect(around.after).toBeLessThanOrEqual(2);

    /* "Keep it": none. */
    again();
    draw();
    await openWindow();
    const mark = calls.length;
    fireEvent.click(screen.getByTestId("billing-cancel-cancel"));
    await waitFor(() => expect(windowOpen()).toBe(false));
    await quiet();
    expect(reads(calls.slice(mark)).length).toBe(0);
    expect(posts()).toEqual([]);
  });

  it("a reply that names this subscription, not at once, with the named period end as its cancellation date gives \"Cancellation scheduled\" and reads the subscription again", async () => {
    const { said, since } = await openAndPress();
    expect(said.title).toBe("Cancellation scheduled");
    expect(said.description).toBe(words("remove.billing_cancel.done").body);
    expect(said.variant).toBeUndefined();
    expect(windowOpen()).toBe(false);
    expect(aroundPost(since).after).toBeGreaterThanOrEqual(1);
  });

  it("a reply whose subscription is this one and has already ended gives \"Already ended\"", async () => {
    cancelAnswer = () => json(200, { ok: true, subscription: { ...FIRST, status: "cancelled", cancelledAt: FIRST.currentPeriodEnd }, creditMinor: 0, immediate: false });
    const { said } = await openAndPress();
    expect(said.title).toBe("Already ended");
    expect(said.description).toBe(words("remove.already_ended").body);
    expect(allWords()).not.toContain("Cancellation scheduled");
  });

  it("a reply without a cancellation date gives \"We couldn't confirm the change\"", async () => {
    cancelAnswer = () => json(200, { ok: true, subscription: { ...FIRST }, creditMinor: 0, immediate: false });
    const { said } = await openAndPress();
    expect(said.title).toBe("We couldn't confirm the change");
    expect(said.description).toBe(SHARED_UNCONFIRMED);
    expect(windowOpen()).toBe(false);
    expect(allWords()).not.toContain("Cancellation scheduled");
  });

  it("the period end changed while the window was open: nothing is sent, the window says so in its own line and closes, and the card shows the new period end", async () => {
    const later = await cardFor(LATER);
    subscriptionAnswer = (n) => json(200, reply(n === 1 ? FIRST : LATER));
    draw();
    await openWindow();
    const first = card();
    expect(later.periodEnds).not.toBe(first.periodEnds);
    const { said, since } = await pressRed();
    expectNothingSent(said, since);
    expect(card().periodEnds).toBe(later.periodEnds);
  });

  it("another subscription took its place while the window was open: nothing is sent, the same line, and the card shows the other subscription", async () => {
    const other = await cardFor(OTHER);
    subscriptionAnswer = (n) => json(200, reply(n === 1 ? FIRST : OTHER));
    draw();
    await openWindow();
    const first = card();
    expect(other.amount).not.toBe(first.amount);
    expect(other.periodEnds).toBe(first.periodEnds);
    const { said, since } = await pressRed();
    expectNothingSent(said, since);
    expect(card().amount).toBe(other.amount);
  });

  it("the subscription was gone when the window read it again: nothing is sent, the same line, and the card is no longer drawn", async () => {
    subscriptionAnswer = (n) => json(200, reply(n === 1 ? FIRST : null));
    draw();
    await openWindow();
    const { said, since } = await pressRed();
    expectNothingSent(said, since);
    expect(screen.queryByTestId("partner-subscription-lifecycle")).toBeNull();
  });

  it("the page learned of another period end while the window was open: the window still names the first date, and the red button sends nothing", async () => {
    const later = await cardFor(LATER);
    let row = FIRST;
    subscriptionAnswer = () => json(200, reply(row));
    draw();
    await openWindow();
    const first = card();
    const named = text("billing-cancel-which");
    row = LATER;
    await act(async () => { await queryClient.invalidateQueries({ queryKey: [SUBSCRIPTION] }); });
    await waitFor(() => expect(card().periodEnds).toBe(later.periodEnds));
    expect(windowOpen()).toBe(true);
    expect(text("billing-cancel-which")).toBe(named);
    expect(named).toContain(first.periodEnds);
    expect(posts()).toEqual([]);
    const { said, since } = await pressRed();
    expectNothingSent(said, since);
    expect(card().periodEnds).toBe(later.periodEnds);
  });

  it("the second read fails, or says that the subscription could not be read: nothing is sent and the window says so in its own line", async () => {
    subscriptionAnswer = (n) => (n === 2 ? json(500, { error: "INTERNAL", message: "The subscription could not be read." }) : json(200, reply(FIRST)));
    let run = await openAndPress();
    expectNothingSent(run.said, run.since);

    again();
    subscriptionAnswer = (n) => json(200, n === 2 ? reply(null, { lifecycleUnavailable: "The subscription records could not be read." }) : reply(FIRST));
    run = await openAndPress();
    expectNothingSent(run.said, run.since);
  });

  it("the second read makes a waiting subscription active: no cancel request follows, and the card shows the new subscription", async () => {
    const other = await cardFor(OTHER);
    subscriptionAnswer = (n) => json(200, n === 1 ? reply(FIRST) : reply({ ...OTHER, status: "active" }, { activationSync: { changed: 1, errors: 0 } }));
    draw();
    await openWindow();
    const { said, since } = await pressRed();
    expectNothingSent(said, since);
    expect(card().amount).toBe(other.amount);
    expect(text("lifecycle-status")).toBe("active");
  });

  it("the server refuses the request because the subscription changed: \"Changed while open\", with the shared line", async () => {
    cancelAnswer = () => json(409, { error: "SUBSCRIPTION_CHANGED" });
    const { said } = await openAndPress();
    expect(said.title).toBe("Changed while open");
    expect(said.description).toBe(words("remove.changed").body);
    expect(windowOpen()).toBe(false);
    expect(allWords()).not.toContain("Cancellation scheduled");
  });

  it("a success for another subscription, or for another date, gives \"We couldn't confirm the change\" and never \"Cancellation scheduled\"", async () => {
    cancelAnswer = () => scheduled(OTHER);
    let run = await openAndPress();
    expect(run.said.title).toBe("We couldn't confirm the change");
    expect(run.said.description).toBe(SHARED_UNCONFIRMED);
    expect(allWords()).not.toContain("Cancellation scheduled");

    again();
    cancelAnswer = () => json(200, { ok: true, subscription: { ...FIRST, cancelledAt: LATER.currentPeriodEnd }, creditMinor: 0, immediate: false });
    run = await openAndPress();
    expect(run.said.title).toBe("We couldn't confirm the change");
    expect(run.said.description).toBe(SHARED_UNCONFIRMED);
    expect(allWords()).not.toContain("Cancellation scheduled");
  });

  it("a window that named no date sends no period end, and says in its own line that it cannot tell whether the cancellation was scheduled", async () => {
    /* A reply that says done, with a cancellation date. */
    subscriptionAnswer = () => json(200, reply(UNDATED));
    cancelAnswer = () => json(200, { ok: true, subscription: { ...UNDATED, cancelledAt: FIRST.currentPeriodEnd }, creditMinor: 0, immediate: false });
    let run = await openAndPress();
    expect(posts()[0].body).toEqual({ immediate: false, expectedSubscriptionId: UNDATED.id, expectedPeriodEnd: null });
    expect(run.said.title).toBe("We couldn't confirm the change");
    expect(run.said.description).toBe(NO_DATE);
    expect(run.said.description).toBe(words("remove.billing_cancel.no_date").body);
    expect(allWords()).not.toContain(SHARED_UNCONFIRMED);
    expect(allWords()).not.toContain("Cancellation scheduled");

    /* A failure on the server, for the same window. */
    again();
    subscriptionAnswer = () => json(200, reply(UNDATED));
    cancelAnswer = () => json(500, { error: "CANCEL_FAILED", message: "The cancellation could not be written." });
    run = await openAndPress();
    expect(run.said.title).toBe("We couldn't confirm the change");
    expect(run.said.description).toBe(NO_DATE);
    expect(allWords()).not.toContain(SHARED_UNCONFIRMED);

    /* A window that named a date says the shared sentence in both cases. */
    again();
    cancelAnswer = () => json(200, { ok: true, subscription: { ...FIRST }, creditMinor: 0, immediate: false });
    run = await openAndPress();
    expect(run.said.description).toBe(SHARED_UNCONFIRMED);
    again();
    cancelAnswer = () => json(500, { error: "CANCEL_FAILED", message: "The cancellation could not be written." });
    run = await openAndPress();
    expect(run.said.description).toBe(SHARED_UNCONFIRMED);
    expect(allWords()).not.toContain(NO_DATE);
  });

  it("a refusal for a request that is not well formed gives \"We couldn't confirm the change\"", async () => {
    cancelAnswer = () => json(400, { error: "EXPECTED_SUBSCRIPTION_INVALID" });
    const { said } = await openAndPress();
    expect(said.title).toBe("We couldn't confirm the change");
    expect(said.description).toBe(SHARED_UNCONFIRMED);
    expect(windowOpen()).toBe(false);
  });

  it("the window asks for its own three stored lines, and the page does not use the signal for a record that changed", async () => {
    draw();
    await screen.findByTestId("subscription-cancel-btn");
    await quiet();
    expect(keysAsked().filter((k) => k.startsWith(`${P}remove.`))).toEqual([]);
    await openWindow();
    await waitFor(() => expect(keysAsked()).toContain(`${P}remove.billing_cancel.no_date`));
    expect(keysAsked()).toContain(`${P}remove.billing_cancel.which`);
    expect(keysAsked()).toContain(`${P}remove.billing_cancel.not_sent`);
    expect(words("remove.billing_cancel.not_sent").body).toBe(NOT_SENT);
    const source = readFileSync(resolve(process.cwd(), "client/src/pages/partner/PartnerBilling.tsx"), "utf8");
    expect(source).toContain("from \"@/components/RemoveRecordDialog\"");
    expect(source).not.toContain("RemoveSubjectChanged");
  });

  it("a refusal for the role gives \"Not done\" with the role line, the window closes, and the server's sentence is not on the screen", async () => {
    const sentence = "SubRole 'associate' is not permitted. Required: managing_partner.";
    subRole = "associate";
    cancelAnswer = () => json(403, { error: "SUBROLE_FORBIDDEN", message: sentence, required: ["managing_partner"], actual: "associate" });
    draw();
    await openWindow();
    const { said } = await pressRed();
    expect(said.title).toBe("Not done");
    expect(said.description).toBe(words("remove.role_refused").body);
    expect(said.variant).toBeUndefined();
    expect(windowOpen()).toBe(false);
    expect(allWords()).not.toContain(sentence);
    expect(allWords()).not.toContain("SubRole");
  });

  it("no subscription to cancel, or a subscription that is not found, each give \"Already ended\"", async () => {
    cancelAnswer = () => json(409, { error: "NO_ACTIVE_SUBSCRIPTION", message: "There is no active subscription to cancel." });
    let run = await openAndPress();
    expect(run.said.title).toBe("Already ended");
    expect(run.said.description).toBe(words("remove.already_ended").body);

    again();
    cancelAnswer = () => json(404, { error: "SUBSCRIPTION_NOT_FOUND", message: "Subscription psub_first was not found." });
    run = await openAndPress();
    expect(run.said.title).toBe("Already ended");
    expect(run.said.description).toBe(words("remove.already_ended").body);
    expect(allWords()).not.toContain("psub_first was not found");
  });

  it("a failure on the server gives \"We couldn't confirm the change\", and the server's text is not on the screen", async () => {
    const serverText = "SQLITE_BUSY: the cancellation could not be written";
    cancelAnswer = () => json(500, { error: "CANCEL_FAILED", message: serverText });
    const { said } = await openAndPress();
    expect(said.title).toBe("We couldn't confirm the change");
    expect(said.description).toBe(SHARED_UNCONFIRMED);
    expect(windowOpen()).toBe(false);
    expect(allWords()).not.toContain(serverText);
    expect(allWords()).not.toContain("CANCEL_FAILED");
  });
});
