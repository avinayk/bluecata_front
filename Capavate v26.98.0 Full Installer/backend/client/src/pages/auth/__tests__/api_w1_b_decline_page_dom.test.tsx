/**
 * Partner Integration API hub · Wave 1 Group B · the decline page (brief item 7, addendum 4.4 item 4): the real
 * page, the real guidance reader and the real request error parsing. Only transport is replaced.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerInvitationDecline, { PARTNER_INVITATION_DECLINE_API } from "../PartnerInvitationDecline";
import { interpolateGuidance } from "@shared/guidanceKeys";
import {
  PARTNER_INTAKE_CLAIM_ENDED,
  PARTNER_INTAKE_DECLINE_CONFIRM,
  PARTNER_INTAKE_DECLINE_DONE,
  PARTNER_INTAKE_DECLINE_FAILED,
  PARTNER_INTAKE_DECLINE_NOT_OPEN,
} from "@shared/partnerIntakeGuidance";

vi.mock("wouter", () => ({
  useLocation: () => ["/auth/partner-invitation/decline", vi.fn()],
  Link: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}));

const token = "d".repeat(64);
const PARTNER = "Northwind Accelerator";

let read: { status: number; body: unknown };
let post: { status: number; body: unknown };
let guidance: { status: number; body: unknown };
let fetchMock: ReturnType<typeof vi.fn>;
let qc: QueryClient;

const calls = (method: string) =>
  fetchMock.mock.calls.filter(([url, options]) => String(url).includes(PARTNER_INVITATION_DECLINE_API) && (options?.method ?? "GET") === method);
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
function mount(search = `?token=${token}`) {
  window.history.replaceState({}, "", `/auth/partner-invitation/decline${search}`);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}><PartnerInvitationDecline /></QueryClientProvider>);
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  read = { status: 200, body: { ok: true, state: "invited", partnerDisplayName: PARTNER } };
  post = { status: 200, body: { ok: true, state: "declined" } };
  guidance = { status: 401, body: { error: "unauthorized" } };
  fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    if (String(url).includes("/api/guidance")) return response(guidance.body, guidance.status);
    if (String(url).includes(PARTNER_INVITATION_DECLINE_API)) {
      return options?.method === "POST" ? response(post.body, post.status) : response(read.body, read.status);
    }
    throw new Error(`Unexpected local fixture request: ${String(url)}`);
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  qc?.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("opening the page", () => {
  it("declines nothing: it reads once, explains, and waits for the button", async () => {
    mount();
    const button = await screen.findByTestId("button-partner-decline-confirm");
    expect(button.textContent).toBe(PARTNER_INTAKE_DECLINE_CONFIRM.title);
    expect(screen.getByTestId("partner-decline-explanation").textContent).toBe(
      interpolateGuidance(PARTNER_INTAKE_DECLINE_CONFIRM.body, { partner: PARTNER }),
    );
    expect(screen.getByTestId("partner-decline-explanation").textContent).not.toMatch(/[{}]/);
    await new Promise((r) => setTimeout(r, 30));
    expect(calls("GET")).toHaveLength(1);
    expect(String(calls("GET")[0][0])).toContain(`token=${token}`);
    expect(calls("POST")).toHaveLength(0);
    expect(screen.queryByTestId("partner-decline-done")).toBeNull();
  });

  it("without a token it asks for nothing and offers no button", async () => {
    mount("");
    const text = await screen.findByTestId("partner-decline-not-open");
    expect(text.textContent).toBe(PARTNER_INTAKE_DECLINE_NOT_OPEN.body);
    expect(screen.queryByTestId("button-partner-decline-confirm")).toBeNull();
    expect(calls("GET")).toHaveLength(0);
    expect(calls("POST")).toHaveLength(0);
  });

  it.each([
    ["an unknown or replaced link", 404, { ok: false, error: "INVITATION_NOT_FOUND" }, "partner-decline-not-open", PARTNER_INTAKE_DECLINE_NOT_OPEN.body],
    ["an account already taken over", 409, { ok: false, error: "ALREADY_CLAIMED", partnerDisplayName: PARTNER }, "partner-decline-not-open", PARTNER_INTAKE_DECLINE_NOT_OPEN.body],
    ["an invitation that has ended", 410, { ok: false, error: "INVITATION_ENDED", partnerDisplayName: PARTNER }, "partner-decline-ended", interpolateGuidance(PARTNER_INTAKE_CLAIM_ENDED.body, { partner: PARTNER })],
    ["an invitation already declined", 200, { ok: true, state: "declined" }, "partner-decline-done", PARTNER_INTAKE_DECLINE_DONE.body],
    ["a read that failed", 503, { ok: false, error: "PARTNER_API_UNAVAILABLE" }, "partner-decline-read-failed", PARTNER_INTAKE_DECLINE_FAILED.body],
  ])("for %s it says what is true and offers no button", async (_name, status, body, testId, text) => {
    read = { status: status as number, body };
    mount();
    expect((await screen.findByTestId(testId as string)).textContent).toBe(text);
    expect(screen.queryByTestId("button-partner-decline-confirm")).toBeNull();
    expect(calls("POST")).toHaveLength(0);
  });
});

describe("the confirming button", () => {
  it("sends one request with the token and the wording on screen, then says the invitation is declined", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("button-partner-decline-confirm"));
    const done = await screen.findByTestId("partner-decline-done");
    expect(done.textContent).toBe(PARTNER_INTAKE_DECLINE_DONE.body);
    expect(screen.getByRole("heading", { name: PARTNER_INTAKE_DECLINE_DONE.title })).toBeTruthy();
    expect(screen.queryByTestId("button-partner-decline-confirm")).toBeNull();
    expect(calls("POST")).toHaveLength(1);
    expect(JSON.parse(calls("POST")[0][1].body)).toEqual({ token, shownVersion: null });
  });

  it("states the version of the approved sentence when that is what was on screen", async () => {
    const approved = "Declining creates no account. {partner} is told that you declined.";
    guidance = {
      status: 200,
      body: {
        ok: true, missing: [],
        records: {
          [PARTNER_INTAKE_DECLINE_CONFIRM.key]: {
            body: approved, title: "Decline this account", why: null, example: null, ruleReference: null, glossaryKeys: null, version: 4,
          },
        },
      },
    };
    mount();
    const button = await screen.findByTestId("button-partner-decline-confirm");
    await waitFor(() => expect(button.textContent).toBe("Decline this account"));
    expect(screen.getByTestId("partner-decline-explanation").textContent).toBe(interpolateGuidance(approved, { partner: PARTNER }));
    fireEvent.click(button);
    await screen.findByTestId("partner-decline-done");
    expect(JSON.parse(calls("POST")[0][1].body)).toEqual({ token, shownVersion: 4 });
  });

  it("says nothing has changed when the decision could not be recorded, and the button can be pressed again", async () => {
    post = { status: 503, body: { ok: false, error: "PARTNER_API_UNAVAILABLE" } };
    mount();
    fireEvent.click(await screen.findByTestId("button-partner-decline-confirm"));
    const failed = await screen.findByTestId("partner-decline-failed");
    expect(failed.getAttribute("role")).toBe("alert");
    expect(screen.getByTestId("partner-decline-failed-title").textContent).toBe(PARTNER_INTAKE_DECLINE_FAILED.title);
    expect(screen.getByTestId("partner-decline-failed-body").textContent).toBe(PARTNER_INTAKE_DECLINE_FAILED.body);
    expect(screen.queryByTestId("partner-decline-done")).toBeNull();

    post = { status: 200, body: { ok: true, state: "declined" } };
    const button = screen.getByTestId("button-partner-decline-confirm") as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await screen.findByTestId("partner-decline-done");
    expect(calls("POST")).toHaveLength(2);
  });

  it("says the invitation has ended when it ended while the page was open", async () => {
    post = { status: 410, body: { ok: false, error: "INVITATION_ENDED", partnerDisplayName: PARTNER } };
    mount();
    fireEvent.click(await screen.findByTestId("button-partner-decline-confirm"));
    const ended = await screen.findByTestId("partner-decline-ended");
    expect(ended.textContent).toBe(interpolateGuidance(PARTNER_INTAKE_CLAIM_ENDED.body, { partner: PARTNER }));
    expect(screen.queryByTestId("button-partner-decline-confirm")).toBeNull();
  });

  it("a second press while the first is on its way sends nothing more", async () => {
    let release: (r: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    fetchMock.mockImplementation(async (url: string, options?: RequestInit) => {
      if (String(url).includes("/api/guidance")) return response(guidance.body, guidance.status);
      if (options?.method === "POST") return pending;
      return response(read.body, read.status);
    });
    mount();
    const button = await screen.findByTestId("button-partner-decline-confirm") as HTMLButtonElement;
    fireEvent.click(button);
    await waitFor(() => expect(button.disabled).toBe(true));
    fireEvent.click(button);
    expect(calls("POST")).toHaveLength(1);
    release(response({ ok: true, state: "declined" }));
    await screen.findByTestId("partner-decline-done");
    expect(calls("POST")).toHaveLength(1);
  });
});

/**
 * The wording the answers bound to the token carry (the approved records as the server holds them). The person
 * is not signed in, so GET /api/guidance answers 401 throughout: nothing here can come from it.
 */
describe("wording edited by an administrator reaches a person who is not signed in", () => {
  const served = {
    [PARTNER_INTAKE_DECLINE_CONFIRM.key]: { title: "No, I do not want this account", body: "If you confirm, no account is made. {partner} is told that you said no.", version: 6 },
    [PARTNER_INTAKE_DECLINE_DONE.key]: { title: "You said no", body: "Nothing was created for you and your details were removed.", version: 2 },
    [PARTNER_INTAKE_DECLINE_FAILED.key]: { title: "That did not go through", body: "Nothing has changed. Press the button again.", version: 3 },
    [PARTNER_INTAKE_DECLINE_NOT_OPEN.key]: { title: "This link is no longer open", body: "The account was already taken over.", version: 4 },
    [PARTNER_INTAKE_CLAIM_ENDED.key]: { title: "This invitation is closed", body: "Ask {partner} to send a new one.", version: 5 },
  };
  const guidanceCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/guidance"));

  it("shows the served sentences, reads no guidance, and sends back the version of the confirming sentence", async () => {
    read = { status: 200, body: { ok: true, state: "invited", partnerDisplayName: PARTNER, wording: served } };
    post = { status: 200, body: { ok: true, state: "declined", wording: served } };
    mount();
    const button = await screen.findByTestId("button-partner-decline-confirm");
    expect(button.textContent).toBe("No, I do not want this account");
    expect(screen.getByTestId("partner-decline-explanation").textContent).toBe(`If you confirm, no account is made. ${PARTNER} is told that you said no.`);
    fireEvent.click(button);
    expect((await screen.findByTestId("partner-decline-done")).textContent).toBe("Nothing was created for you and your details were removed.");
    expect(screen.getByRole("heading", { name: "You said no" })).toBeTruthy();
    expect(JSON.parse(calls("POST")[0][1].body)).toEqual({ token, shownVersion: 6 });
    expect(guidanceCalls()).toHaveLength(0);
  });

  it.each([
    ["an account already taken over", 409, { ok: false, error: "ALREADY_CLAIMED", partnerDisplayName: PARTNER }, "partner-decline-not-open", "The account was already taken over."],
    ["an invitation that has ended", 410, { ok: false, error: "INVITATION_ENDED", partnerDisplayName: PARTNER }, "partner-decline-ended", `Ask ${PARTNER} to send a new one.`],
    ["an invitation already declined", 200, { ok: true, state: "declined" }, "partner-decline-done", "Nothing was created for you and your details were removed."],
  ])("for %s it shows the sentence that answer carried", async (_name, status, body, testId, text) => {
    read = { status: status as number, body: { ...(body as object), wording: served } };
    mount();
    expect((await screen.findByTestId(testId as string)).textContent).toBe(text);
    expect(guidanceCalls()).toHaveLength(0);
  });

  it("when the confirming sentence changed while the page was open, it shows the new sentence and the next press states the new version", async () => {
    read = { status: 200, body: { ok: true, state: "invited", partnerDisplayName: PARTNER, wording: served } };
    const newer = { ...served, [PARTNER_INTAKE_DECLINE_CONFIRM.key]: { title: "No, I do not want this account", body: "Confirm and nothing is created. {partner} is told.", version: 7 } };
    post = { status: 400, body: { ok: false, error: "VALIDATION_FAILED", field: "shownVersion", wording: newer } };
    mount();
    fireEvent.click(await screen.findByTestId("button-partner-decline-confirm"));
    expect((await screen.findByTestId("partner-decline-failed-body")).textContent).toBe("Nothing has changed. Press the button again.");
    expect(screen.getByTestId("partner-decline-explanation").textContent).toBe(`Confirm and nothing is created. ${PARTNER} is told.`);
    expect(JSON.parse(calls("POST")[0][1].body)).toEqual({ token, shownVersion: 6 });

    post = { status: 200, body: { ok: true, state: "declined", wording: newer } };
    const button = screen.getByTestId("button-partner-decline-confirm") as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await screen.findByTestId("partner-decline-done");
    expect(JSON.parse(calls("POST")[1][1].body)).toEqual({ token, shownVersion: 7 });
  });

  it("states null when the served wording is the seeded wording", async () => {
    const seededWording = Object.fromEntries(
      [PARTNER_INTAKE_DECLINE_CONFIRM, PARTNER_INTAKE_DECLINE_DONE].map((seed) => [seed.key, { title: seed.title, body: seed.body, version: null }]),
    );
    read = { status: 200, body: { ok: true, state: "invited", partnerDisplayName: PARTNER, wording: seededWording } };
    mount();
    fireEvent.click(await screen.findByTestId("button-partner-decline-confirm"));
    await screen.findByTestId("partner-decline-done");
    expect(JSON.parse(calls("POST")[0][1].body)).toEqual({ token, shownVersion: null });
  });
});
