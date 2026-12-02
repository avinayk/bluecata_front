/**
 * Release 26.98.0 · the message shown after a warm introduction is requested.
 *
 * The dialog is drawn as the founder's Investor CRM page draws it. Every request goes through the real
 * `apiRequest`, with `fetch` answering; nothing is asked of a live server. The messages raised are read through a
 * small probe on `useToast`, as the screen's own list of messages would show them.
 *
 *   1. with an approved record readable, the message is raised once, with the typed title and the record's
 *      sentence; the typed title equals the stored title of the line
 *   2. with the read failing, the sentence is the generated copy's, word for word
 *   3. the message claims no more than that the request was received
 *   4. while the dialog is closed no line is asked for
 *   5. the rest of the dialog is as it was
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { WarmIntroModal } from "../WarmIntroModal";
import { useToast } from "@/hooks/use-toast";
import { FOUNDER_WAVE_H_SEED } from "@/lib/founderCopy.waveH.generated";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;

const KEY = "founder.crm.warm_intro_recorded";
const COMPANY_ID = "co_6f8b0d24-5e7a-4c9d-b1f3-4a6c8e0b2d5f";
const ADDRESS = "/api/founder/crm/intro-requests";
/* The words of the line as the wave file gives them. */
const STORED_TITLE = "Warm intro requested";
const STORED_BODY = "Your request was received. It is not listed on any page of Capavate.";
const RECORD_BODY = "Record body of the line after a warm introduction is requested;";
/* The sentence the dialog raised before this release. */
const EARLIER_BODY = "We'll notify you when the recipient responds.";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

type Answer = () => Response | Promise<Response>;
let guidanceMode: "unavailable" | "approved" = "unavailable";
let guidanceUrls: string[] = [];
let requestAnswer: Answer;
let sent: Array<{ method: string; address: string; body: unknown }> = [];
let dismissToasts: () => void = () => undefined;

beforeEach(() => {
  guidanceMode = "unavailable";
  guidanceUrls = [];
  sent = [];
  requestAnswer = () => json(201, { ok: true, request: { id: "intro_1", status: "pending" } });
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: { method?: string; body?: unknown }) => {
    const u = String(url);
    const address = u.split("?")[0];
    const method = (init?.method ?? "GET").toUpperCase();
    if (address === "/api/guidance") {
      guidanceUrls.push(u);
      if (guidanceMode === "unavailable") return json(503, { ok: false });
      const keys = (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
      const records: Record<string, unknown> = {};
      for (const k of keys) {
        records[k] = { title: "Record title;", body: k === KEY ? RECORD_BODY : `Record body of ${k};`, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      }
      return json(200, { ok: true, records, missing: [] });
    }
    let body: unknown = null;
    if (typeof init?.body === "string") { try { body = JSON.parse(init.body); } catch { body = init.body; } }
    sent.push({ method, address, body });
    if (method === "POST" && address === ADDRESS) return requestAnswer();
    return json(200, []);
  }));
});
afterEach(() => {
  act(() => { dismissToasts(); });
  cleanup();
  vi.unstubAllGlobals();
});

/** The open messages, as the screen's own list would show them. */
function ToastProbe() {
  const { toasts, dismiss } = useToast();
  dismissToasts = () => dismiss();
  return (
    <div>
      {toasts.filter((t) => t.open !== false).map((t) => (
        <div key={t.id} data-testid="toast" data-variant={t.variant ?? "default"}>
          <div data-testid="toast-title">{t.title}</div>
          <div data-testid="toast-body">{t.description}</div>
        </div>
      ))}
    </div>
  );
}

function Harness({ startOpen, member }: { startOpen: boolean; member: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <>
      <span data-testid="open-state">{open ? "open" : "closed"}</span>
      <button type="button" data-testid="open-dialog" onClick={() => setOpen(true)}>open</button>
      <WarmIntroModal open={open} onOpenChange={setOpen} requesterCompanyId={COMPANY_ID} isCollectiveMember={member} />
      <ToastProbe />
    </>
  );
}

function mount(props: { startOpen?: boolean; member?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Harness startOpen={props.startOpen ?? true} member={props.member ?? true} />
    </QueryClientProvider>,
  );
}
async function settled() {
  await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
}
/* The line is asked for and answered before the request is sent, so that what is raised is what was read. */
async function lineAnswered() {
  await waitFor(() => expect(guidanceUrls.length).toBe(1));
  await settled();
}
async function sendRequest() {
  fireEvent.change(screen.getByTestId("input-target-name"), { target: { value: "Northside Capital" } });
  fireEvent.change(screen.getByTestId("textarea-ask"), { target: { value: "An introduction ahead of our next round." } });
  await waitFor(() => expect((screen.getByTestId("button-warm-intro-submit") as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByTestId("button-warm-intro-submit"));
}
interface Raised { variant: string | null; title: string; body: string }
async function raised(): Promise<Raised[]> {
  await waitFor(() => expect(screen.queryAllByTestId("toast").length).toBeGreaterThan(0));
  await settled();
  return screen.getAllByTestId("toast").map((t) => ({
    variant: t.getAttribute("data-variant"),
    title: t.querySelector('[data-testid="toast-title"]')?.textContent ?? "",
    body: t.querySelector('[data-testid="toast-body"]')?.textContent ?? "",
  }));
}

describe("r98 the message after a warm introduction is requested", () => {
  it("1. with an approved record readable, the message is raised once with the title Warm intro requested and the record's sentence, and the title equals the stored title of the line", async () => {
    guidanceMode = "approved";
    mount();
    await lineAnswered();
    await sendRequest();
    const messages = await raised();
    expect(messages).toEqual([{ variant: "default", title: "Warm intro requested", body: RECORD_BODY }]);
    /* The title is typed in the dialog. The stored title of the line is the same words, so the record and the
       screen cannot part unseen. */
    expect(messages[0].title).toBe(FOUNDER_WAVE_H_SEED[KEY].title);
    expect(FOUNDER_WAVE_H_SEED[KEY].title).toBe(STORED_TITLE);
    /* What was sent is the request as before, once, and the dialog closed. */
    expect(sent.filter((s) => s.method === "POST")).toEqual([{
      method: "POST", address: ADDRESS,
      body: { requesterCompanyId: COMPANY_ID, targetEntity: { kind: "acquirer", name: "Northside Capital" }, askText: "An introduction ahead of our next round." },
    }]);
    expect(screen.getByTestId("open-state").textContent).toBe("closed");
  });

  it("2. with the read failing, the sentence is the generated founder copy's, and it equals the line word for word", async () => {
    mount();
    await lineAnswered();
    await sendRequest();
    const messages = await raised();
    expect(messages).toEqual([{ variant: "default", title: STORED_TITLE, body: FOUNDER_WAVE_H_SEED[KEY].body }]);
    expect(messages[0].body).toBe(STORED_BODY);
    expect(messages[0].body).not.toBe(EARLIER_BODY);
  });

  it("3. the message says that the request was received and where it is not listed, and claims nothing of a notice, a reply, lasting storage or anything to come", async () => {
    mount();
    await lineAnswered();
    await sendRequest();
    const [message] = await raised();
    expect(message.body).toContain("was received");
    expect(message.body).toContain("not listed on any page");
    for (const word of ["notify", "recipient", "respond", "reply", "will", "soon", "recorded", "saved", "stored"]) {
      const whole = new RegExp(`\\b${word}`, "i");
      expect(whole.test(message.title), `the title holds "${word}"`).toBe(false);
      expect(whole.test(message.body), `the sentence holds "${word}"`).toBe(false);
    }
    expect(message.body).not.toContain("We'll");
    /* The same holds of the generated copy itself, which is what shows while the line cannot be read. */
    expect(`${FOUNDER_WAVE_H_SEED[KEY].title} ${FOUNDER_WAVE_H_SEED[KEY].body}`).toBe(`${STORED_TITLE} ${STORED_BODY}`);
  });

  it("4. while the dialog is closed no line is asked for; once it is open the one line is asked for, once, for the founder audience", async () => {
    mount({ startOpen: false });
    await settled();
    expect(screen.queryByTestId("dialog-warm-intro")).toBeNull();
    expect(guidanceUrls).toEqual([]);

    fireEvent.click(screen.getByTestId("open-dialog"));
    await waitFor(() => expect(screen.getByTestId("dialog-warm-intro")).toBeTruthy());
    await waitFor(() => expect(guidanceUrls.length).toBe(1));
    await settled();
    expect(guidanceUrls.length).toBe(1);
    const asked = new URL(guidanceUrls[0], "http://localhost").searchParams;
    expect(asked.get("keys")).toBe(KEY);
    expect(asked.get("audience")).toBe("founder");

    /* A person who is not a member sees the other dialog, which shows no such message: no line is asked for. */
    cleanup();
    guidanceUrls = [];
    mount({ startOpen: true, member: false });
    await waitFor(() => expect(screen.getByTestId("dialog-warm-intro-locked")).toBeTruthy());
    await settled();
    expect(guidanceUrls).toEqual([]);
  });

  it("5. the rest is as it was: the dialog's title, its labels, its buttons and test ids, and on a refused request the title Couldn't send request with the server's own sentence", async () => {
    requestAnswer = () => json(403, { error: "COLLECTIVE_MEMBERSHIP_REQUIRED", message: "Only active Collective members can ask for a warm intro." });
    mount();
    await lineAnswered();
    const dialog = screen.getByTestId("dialog-warm-intro");
    expect(dialog.querySelector("h2")?.textContent).toBe("Request a warm intro");
    expect(dialog.textContent).toContain("Choose a target entity and write your ask. ≤ 500 characters.");
    expect(Array.from(dialog.querySelectorAll("label")).map((l) => l.textContent)).toEqual([
      "Target type", "Target name", "Sector (optional)", "Region (optional)", "Your ask (0/500)", "Deck URL (optional)",
    ]);
    for (const id of ["select-target-kind", "input-target-name", "input-sector", "input-region", "textarea-ask", "input-deck-url", "button-warm-intro-cancel", "button-warm-intro-submit"]) {
      expect(dialog.querySelector(`[data-testid="${id}"]`), id).not.toBeNull();
    }
    expect(screen.getByTestId("button-warm-intro-cancel").textContent).toBe("Cancel");
    expect(screen.getByTestId("button-warm-intro-submit").textContent).toBe("Send request");
    expect((screen.getByTestId("button-warm-intro-submit") as HTMLButtonElement).disabled).toBe(true);

    await sendRequest();
    const messages = await raised();
    expect(messages).toEqual([{ variant: "destructive", title: "Couldn't send request", body: "Only active Collective members can ask for a warm intro." }]);
    expect(screen.getByTestId("open-state").textContent).toBe("open");
    expect(screen.getByTestId("dialog-warm-intro")).toBeTruthy();
  });
});
