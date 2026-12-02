/**
 * Release 26.96.0 · the shared confirmation window for ending a record, and its outcome messages.
 *
 * Every request goes through the real `apiRequest`, with `fetch` answering a real `Response`, so each error the
 * window reads is a real `ApiError` built by the real helper. The window's text is read through the real guidance
 * reader; by default the guidance read fails, so the seeded wording of the same records is what is shown.
 *
 *   • every row of the outcome table, and every listed refusal made before any write
 *   • the failure cases: replies from in front of the application, unknown codes, a listed code under another
 *     status, a network error, a reply for another record, a reply that is not JSON
 *   • the helper's substituted status sentence is never shown
 *   • a 401 and a 403 AGREEMENT_NOT_SIGNED through a mutation on a client wired with the app's own handlers
 *   • the working state, the layout and its test ids, and the key behind every slot
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, act } from "@testing-library/react";
import { MutationCache, QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useState, type ReactNode } from "react";
import {
  RemoveRecordDialog, RemoveRefusal, RemoveSubjectChanged, useRemoveRecordCopy,
  type ActionKeys, type RemoveRecordCopy,
} from "../RemoveRecordDialog";
import { apiRequest, queryClient as appQueryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";
import { ADMIN_WAVE_E_SEED } from "@/lib/adminCopy.waveE.generated";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { ADMIN_WAVE_G_SEED } from "@/lib/adminCopy.waveG.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";
import { ADMIN_WAVE_H_SEED } from "@/lib/adminCopy.waveH.generated";
import { FOUNDER_WAVE_G_SEED } from "@/lib/founderCopy.waveG.generated";
import { FOUNDER_WAVE_H_SEED } from "@/lib/founderCopy.waveH.generated";

const P = "partner.workspace.remove.";
const A = "admin.company.unlink_partner.";
/* Release 26.97.0: the seeded wording of both releases, the later one winning, as the window reads it. */
const PARTNER_SEED = { ...PARTNER_WAVE_E_SEED, ...PARTNER_WAVE_G_SEED, ...PARTNER_WAVE_H_SEED };
const ADMIN_SEED = { ...ADMIN_WAVE_E_SEED, ...ADMIN_WAVE_G_SEED, ...ADMIN_WAVE_H_SEED };
const pt = (k: string) => PARTNER_SEED[P + k].title as string;
const pb = (k: string) => PARTNER_SEED[P + k].body;
const at = (k: string) => ADMIN_SEED[A + k].title as string;
const ab = (k: string) => ADMIN_SEED[A + k].body;

/* The helper's own status sentences (client/src/lib/queryClient.ts). None may ever reach the screen. */
const STATUS_SENTENCES = [
  "Please sign in to continue.",
  "You don’t have permission to do that.",
  "We couldn’t find what you were looking for.",
  "That action conflicts with the current state. Refresh and try again.",
  "Some of the information was invalid. Please review and try again.",
  "Too many requests — please wait a moment and try again.",
  "Something went wrong on our side. Please try again.",
  "Something went wrong. Please try again.",
];

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function plain(status: number, body: string, type = "text/plain"): Response {
  return new Response(body, { status, headers: { "Content-Type": type } });
}

type Answer = () => Response | Promise<Response>;
let guidanceAnswer: Answer;
let writeAnswer: Answer;
let guidanceUrls: string[] = [];
let writeCalls: string[] = [];
let dismissToasts: () => void = () => undefined;

beforeEach(() => {
  guidanceUrls = [];
  writeCalls = [];
  guidanceAnswer = () => plain(503, "guidance is down");
  writeAnswer = () => json(200, { ok: true });
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("/api/guidance")) { guidanceUrls.push(u); return guidanceAnswer(); }
    writeCalls.push(`${init?.method ?? "GET"} ${u}`);
    return writeAnswer();
  }));
});
afterEach(() => {
  act(() => { dismissToasts(); });
  cleanup();
  vi.unstubAllGlobals();
});

/** The open toasts, newest first, as the screen's toaster would list them. */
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

type Reply = Record<string, unknown>;
type DialogProps = Parameters<typeof RemoveRecordDialog<Reply>>[0];
interface HarnessProps {
  action?: ActionKeys;
  audience?: "partner" | "admin";
  onConfirm?: DialogProps["onConfirm"];
  confirmReply?: DialogProps["confirmReply"];
  renderDone?: DialogProps["renderDone"];
  mapRefusal?: DialogProps["mapRefusal"];
  patch?: Partial<RemoveRecordCopy>;
  settled: Array<Reply | null>;
  seen?: { copy: RemoveRecordCopy | null };
}

const sendRemove = async (): Promise<Reply> =>
  (await (await apiRequest("DELETE", "/api/partner/me/pipeline/deal_1")).json()) as Reply;

function Harness(p: HarnessProps) {
  const [open, setOpen] = useState(true);
  const copy = useRemoveRecordCopy(p.action ?? "pipeline_card", p.audience ?? "partner");
  if (p.seen) p.seen.copy = copy;
  return (
    <>
      <span data-testid="open-state">{open ? "open" : "closed"}</span>
      <RemoveRecordDialog<Reply>
        open={open}
        onOpenChange={setOpen}
        copy={{ ...copy, ...p.patch }}
        onConfirm={p.onConfirm ?? sendRemove}
        confirmReply={p.confirmReply ?? ((reply) => (reply.ok === true ? { ok: true } : null))}
        onSettled={(reply) => { p.settled.push(reply); }}
        renderDone={p.renderDone}
        mapRefusal={p.mapRefusal}
        testid="rm"
      />
      <ToastProbe />
    </>
  );
}

function mount(props: Omit<HarnessProps, "settled">, client?: QueryClient) {
  const settled: Array<Reply | null> = [];
  const qc = client ?? new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (node: ReactNode) => <QueryClientProvider client={qc}>{node}</QueryClientProvider>;
  render(wrap(<Harness {...props} settled={settled} />));
  return { settled };
}

async function press() {
  await waitFor(() => expect(screen.getByTestId("rm-confirm")).toBeTruthy());
  fireEvent.click(screen.getByTestId("rm-confirm"));
}

interface Shown { state: "open" | "closed"; variant: "default" | "destructive"; title: string; body: string }
async function outcome(): Promise<{ state: string; variant: string | null; title: string; body: string }> {
  await waitFor(() => expect(screen.queryAllByTestId("toast").length).toBeGreaterThan(0));
  const toasts = screen.getAllByTestId("toast");
  expect(toasts.length).toBe(1);
  return {
    state: screen.getByTestId("open-state").textContent ?? "",
    variant: toasts[0].getAttribute("data-variant"),
    title: screen.getByTestId("toast-title").textContent ?? "",
    body: screen.getByTestId("toast-body").textContent ?? "",
  };
}
async function expectOutcome(want: Shown) {
  const got = await outcome();
  expect(got).toEqual(want);
  for (const sentence of STATUS_SENTENCES) expect(got.body).not.toContain(sentence);
  if (want.state === "closed") expect(screen.queryByTestId("rm-dialog")).toBeNull();
  else expect(screen.getByTestId("rm-dialog")).toBeTruthy();
}

const partnerUnconfirmed: Shown = { state: "closed", variant: "default", title: pt("unconfirmed"), body: pb("unconfirmed") };
const adminUnconfirmed: Shown = { state: "closed", variant: "default", title: at("unconfirmed"), body: ab("unconfirmed") };
const adminMap: DialogProps["mapRefusal"] = (status, code) =>
  status === 404 && code === "CONSORTIUM_LINK_NOT_FOUND" ? "not_linked"
    : status === 409 && code === "CONSORTIUM_LINK_CHANGED" ? "changed" : null;

describe("the outcome table: a reply that arrived", () => {
  it("2xx and the reply confirms the record: closes, done", async () => {
    writeAnswer = () => json(200, { ok: true, removed: "deal_1" });
    const { settled } = mount({});
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: pt("pipeline_card.done"), body: pb("pipeline_card.done") });
    expect(settled).toEqual([{ ok: true, removed: "deal_1" }]);
    expect(writeCalls).toEqual(["DELETE /api/partner/me/pipeline/deal_1"]);
  });

  it("2xx, administrator: done plus each renderDone line, in order", async () => {
    writeAnswer = () => json(200, { ok: true });
    const { settled } = mount({
      action: "admin_unlink", audience: "admin",
      renderDone: () => [ab("founder_clear"), ab("attribution_unconfirmed")],
    });
    await press();
    await waitFor(() => expect(screen.queryAllByTestId("toast").length).toBe(1));
    expect(screen.getByTestId("open-state").textContent).toBe("closed");
    expect(screen.getByTestId("toast-title").textContent).toBe(at("done"));
    const lines = Array.from(screen.getByTestId("toast-body").querySelectorAll("p")).map((p) => p.textContent);
    expect(lines).toEqual([ab("done"), ab("founder_clear"), ab("attribution_unconfirmed")]);
    expect(screen.getByTestId("toast").getAttribute("data-variant")).toBe("default");
    expect(settled).toEqual([{ ok: true }]);
  });

  it("2xx and the reply says the record had already ended: closes, already ended", async () => {
    writeAnswer = () => json(200, { promotion: { id: "pr_1", status: "rejected" } });
    const { settled } = mount({
      action: "referral",
      confirmReply: (reply) => {
        const promotion = reply.promotion as { id?: string; status?: string } | undefined;
        if (promotion?.id !== "pr_1") return null;
        if (promotion.status === "withdrawn") return { ok: true };
        return promotion.status === "rejected" ? { ok: false, kind: "already_ended" } : null;
      },
    });
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: pt("already_ended"), body: pb("already_ended") });
    expect(settled).toEqual([{ promotion: { id: "pr_1", status: "rejected" } }]);
  });

  it("2xx for another record: closes, could not confirm, and the reply is still handed to onSettled", async () => {
    writeAnswer = () => json(200, { subscription: { id: "sub_OTHER", status: "withdrawn" } });
    const { settled } = mount({
      action: "subscription",
      confirmReply: (reply) => {
        const sub = reply.subscription as { id?: string; status?: string } | undefined;
        return sub?.id === "sub_1" && sub.status === "withdrawn" ? { ok: true } : null;
      },
    });
    await press();
    await expectOutcome(partnerUnconfirmed);
    expect(settled).toEqual([{ subscription: { id: "sub_OTHER", status: "withdrawn" } }]);
  });

  it("2xx with the right record in the wrong status: could not confirm", async () => {
    writeAnswer = () => json(200, { subscription: { id: "sub_1", status: "committed" } });
    const { settled } = mount({
      action: "subscription",
      confirmReply: (reply) => {
        const sub = reply.subscription as { id?: string; status?: string } | undefined;
        return sub?.id === "sub_1" && sub.status === "withdrawn" ? { ok: true } : null;
      },
    });
    await press();
    await expectOutcome(partnerUnconfirmed);
    expect(settled.length).toBe(1);
  });

  it("2xx whose body is not JSON: could not confirm", async () => {
    writeAnswer = () => plain(200, "<html>ok</html>", "text/html");
    const { settled } = mount({});
    await press();
    await expectOutcome(partnerUnconfirmed);
    expect(settled).toEqual([null]);
  });

  it("2xx where reading the reply throws inside confirmReply: could not confirm", async () => {
    writeAnswer = () => json(200, { ok: true });
    const { settled } = mount({ confirmReply: () => { throw new Error("unexpected shape"); } });
    await press();
    await expectOutcome(partnerUnconfirmed);
    expect(settled).toEqual([{ ok: true }]);
  });
});

describe("the outcome table: nothing was sent", () => {
  it("RemoveRefusal: closes, the refused title and the refusal's own body; no request", async () => {
    const { settled } = mount({ onConfirm: async () => { throw new RemoveRefusal(pb("pipeline_card.blocked")); } });
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: pt("refused"), body: pb("pipeline_card.blocked") });
    expect(writeCalls).toEqual([]);
    expect(settled).toEqual([null]);
  });

  it("RemoveSubjectChanged: closes, changed while open; no request", async () => {
    const { settled } = mount({ action: "subscription", onConfirm: async () => { throw new RemoveSubjectChanged(); } });
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: pt("changed"), body: pb("changed") });
    expect(writeCalls).toEqual([]);
    expect(settled).toEqual([null]);
  });

  it("the two classes carry the fixed markers and the refusal keeps its body", () => {
    const refusal = new RemoveRefusal("the body");
    expect(refusal).toBeInstanceOf(Error);
    expect(refusal.message).toBe("REMOVE_REFUSED_ON_CLIENT");
    expect(refusal.body).toBe("the body");
    const changed = new RemoveSubjectChanged();
    expect(changed).toBeInstanceOf(Error);
    expect(changed.message).toBe("REMOVE_SUBJECT_CHANGED");
  });
});

describe("the outcome table: refusals by status and code", () => {
  it("503 WRITE_NOT_DURABLE: stays open, not saved; a second press can then succeed", async () => {
    writeAnswer = () => json(503, { error: "WRITE_NOT_DURABLE" });
    const { settled } = mount({});
    await press();
    await expectOutcome({ state: "open", variant: "destructive", title: pt("not_saved"), body: pb("not_saved") });
    expect(settled).toEqual([null]);
    expect((screen.getByTestId("rm-confirm") as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByTestId("rm-confirm").textContent).toBe(pb("pipeline_card.button"));

    act(() => { dismissToasts(); });
    writeAnswer = () => json(200, { ok: true });
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: pt("pipeline_card.done"), body: pb("pipeline_card.done") });
    expect(settled).toEqual([null, { ok: true }]);
    expect(writeCalls.length).toBe(2);
  });

  it("503 WRITE_NOT_DURABLE, administrator: stays open, the administrator's not saved row", async () => {
    writeAnswer = () => json(503, { error: "WRITE_NOT_DURABLE" });
    mount({ action: "admin_unlink", audience: "admin", mapRefusal: adminMap });
    await press();
    await expectOutcome({ state: "open", variant: "destructive", title: at("not_saved"), body: ab("not_saved") });
  });

  it("404 CONSORTIUM_LINK_NOT_FOUND through mapRefusal: closes, the administrator's not linked row", async () => {
    writeAnswer = () => json(404, { error: "CONSORTIUM_LINK_NOT_FOUND" });
    const { settled } = mount({ action: "admin_unlink", audience: "admin", mapRefusal: adminMap });
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: at("not_linked"), body: ab("not_linked") });
    expect(settled).toEqual([null]);
  });

  it("409 CONSORTIUM_LINK_CHANGED through mapRefusal: closes, the administrator's link changed row", async () => {
    writeAnswer = () => json(409, { error: "CONSORTIUM_LINK_CHANGED" });
    mount({ action: "admin_unlink", audience: "admin", mapRefusal: adminMap });
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: at("link_changed"), body: ab("link_changed") });
  });

  it("the two link codes without a mapRefusal are not guessed at: could not confirm", async () => {
    writeAnswer = () => json(404, { error: "CONSORTIUM_LINK_NOT_FOUND" });
    mount({ action: "admin_unlink", audience: "admin" });
    await press();
    await expectOutcome(adminUnconfirmed);
  });

  it("mapRefusal: already_ended closes with already ended; refused stays open with the reply's readable sentence", async () => {
    writeAnswer = () => json(410, { error: "SOME_SCREEN_CODE", message: "This link was ended earlier today." });
    mount({ mapRefusal: (status, code) => (status === 410 && code === "SOME_SCREEN_CODE" ? "already_ended" : null) });
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: pt("already_ended"), body: pb("already_ended") });
    act(() => { dismissToasts(); });
    cleanup();

    mount({ mapRefusal: (status, code) => (status === 410 && code === "SOME_SCREEN_CODE" ? "refused" : null) });
    await press();
    await expectOutcome({ state: "open", variant: "destructive", title: pt("refused"), body: "This link was ended earlier today." });
  });

  it("mapRefusal is not asked about a reply that is not the application's own", async () => {
    const asked: Array<[number, string | null]> = [];
    writeAnswer = () => plain(404, "Not Found");
    mount({ mapRefusal: (status, code) => { asked.push([status, code]); return "already_ended"; } });
    await press();
    await expectOutcome(partnerUnconfirmed);
    expect(asked).toEqual([]);
  });

  for (const [action, code] of [
    ["pipeline_card", "DEAL_NOT_FOUND"], ["referral", "PROMOTION_NOT_FOUND"], ["subscription", "SPV_NOT_FOUND"],
    ["subscription", "SUBSCRIPTION_NOT_FOUND"],
  ] as Array<[ActionKeys, string]>) {
    it(`404 ${code}: closes, not available`, async () => {
      writeAnswer = () => json(404, { error: code });
      const { settled } = mount({ action });
      await press();
      await expectOutcome({ state: "closed", variant: "default", title: pt("unavailable"), body: pb("unavailable") });
      expect(settled).toEqual([null]);
    });
  }

  it("404 COMPANY_NOT_FOUND, administrator: closes, the administrator's not available row", async () => {
    writeAnswer = () => json(404, { error: "COMPANY_NOT_FOUND" });
    mount({ action: "admin_unlink", audience: "admin", mapRefusal: adminMap });
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: at("unavailable"), body: ab("unavailable") });
  });

  it("404 PORTFOLIO_NOT_FOUND: closes, could not confirm, never not available", async () => {
    writeAnswer = () => json(404, { error: "PORTFOLIO_NOT_FOUND" });
    const { settled } = mount({ action: "portfolio_profile" });
    await press();
    await expectOutcome(partnerUnconfirmed);
    expect(settled).toEqual([null]);
  });

  it("a not-available code under another status is not trusted: could not confirm", async () => {
    writeAnswer = () => json(500, { error: "DEAL_NOT_FOUND" });
    mount({});
    await press();
    await expectOutcome(partnerUnconfirmed);
  });

  it("403 PARTNER_SUB_ROLE_INSUFFICIENT with no message: stays open, the role sentence", async () => {
    writeAnswer = () => json(403, { error: "PARTNER_SUB_ROLE_INSUFFICIENT" });
    const { settled } = mount({ action: "portfolio_profile" });
    await press();
    await expectOutcome({ state: "open", variant: "destructive", title: pt("role_refused"), body: pb("role_refused") });
    expect(pt("role_refused")).toBe("Not allowed for your role");
    expect(settled).toEqual([null]);
  });

  it("403 PARTNER_SUB_ROLE_INSUFFICIENT with a message: the role sentence, not the message", async () => {
    writeAnswer = () => json(403, { error: "PARTNER_SUB_ROLE_INSUFFICIENT", message: "Your role cannot do this." });
    mount({ action: "subscription" });
    await press();
    await expectOutcome({ state: "open", variant: "destructive", title: pt("role_refused"), body: pb("role_refused") });
  });
});

describe("listed refusals made before any write: stays open, the refused title", () => {
  const partnerRefused = (body: string): Shown => ({ state: "open", variant: "destructive", title: pt("refused"), body });
  const adminRefused = (body: string): Shown => ({ state: "open", variant: "destructive", title: at("refused"), body });

  it("403 with a readable message: that message, with the window still open", async () => {
    writeAnswer = () => json(403, { error: "PARTNER_NOT_ACTIVE", message: "Your firm's partner account is not active." });
    const { settled } = mount({});
    await press();
    await expectOutcome(partnerRefused("Your firm's partner account is not active."));
    expect(settled).toEqual([null]);
  });

  it("429 rate_limited with no message: the refused body", async () => {
    writeAnswer = () => json(429, { error: "rate_limited" });
    mount({});
    await press();
    await expectOutcome(partnerRefused(pb("refused")));
    expect(pb("refused")).toBe("This was not done. Nothing was changed.");
  });

  it("403 origin_not_allowed: the refused body, and its own sentence is never shown", async () => {
    writeAnswer = () => json(403, { error: "origin_not_allowed", message: "This request did not come from an allowed origin." });
    mount({});
    await press();
    await expectOutcome(partnerRefused(pb("refused")));
  });

  it("403 origin_not_allowed, administrator: the administrator's refused body", async () => {
    writeAnswer = () => json(403, { error: "origin_not_allowed", message: "This request did not come from an allowed origin." });
    mount({ action: "admin_unlink", audience: "admin", mapRefusal: adminMap });
    await press();
    await expectOutcome(adminRefused(ab("refused")));
  });

  for (const [status, code, message] of [
    [503, "PARTNER_STATE_UNAVAILABLE", "We could not read your firm's status just now. Please try again."],
    [503, "AGREEMENT_STATE_UNAVAILABLE", "We could not read your agreement just now. Please try again."],
    [403, "PARTNER_NOT_FOUND", "No partner workspace was found for this sign-in."],
    [403, "AGREEMENT_RESIGN_REQUIRED", "Your firm needs to sign the updated agreement first."],
    [400, "SUBSCRIPTION_STATUS_REQUIRED", "Choose a stage for this subscription."],
    [400, "INVALID_SUBSCRIPTION_STATUS:string:gone", "That is not a stage a subscription can be in."],
    [400, "INVALID_WIRED_MINOR:string:12x", "The wired amount must be a whole number of cents."],
    [409, "ILLEGAL_SUBSCRIPTION_TRANSITION:funded:committed", "This subscription cannot move to that stage from where it is."],
  ] as Array<[number, string, string]>) {
    it(`${status} ${code.split(":")[0]} with a readable message: that message`, async () => {
      writeAnswer = () => json(status, { error: code, message });
      mount({ action: "subscription" });
      await press();
      await expectOutcome(partnerRefused(message));
    });
  }

  it("a listed code with no message, a machine-facing one, or one that is too long: the refused body", async () => {
    for (const message of [undefined, "PARTNER_NOT_ACTIVE", "partner_status lookup failed", "x".repeat(239) + "y", 42]) {
      writeAnswer = () => json(403, { error: "PARTNER_NOT_ACTIVE", message });
      mount({});
      await press();
      await expectOutcome(partnerRefused(pb("refused")));
      act(() => { dismissToasts(); });
      cleanup();
    }
  });

  it("400 WITHDRAW_FAILED: the refused body, whatever text the error carried", async () => {
    for (const message of ["PROMOTION_ALREADY_WITHDRAWN", "Cannot withdraw this promotion now."]) {
      writeAnswer = () => json(400, { error: "WITHDRAW_FAILED", message });
      mount({ action: "referral" });
      await press();
      await expectOutcome(partnerRefused(pb("refused")));
      act(() => { dismissToasts(); });
      cleanup();
    }
  });

  it("a code with a detail matches only where the server sends one: an exact code with a suffix is not listed", async () => {
    writeAnswer = () => json(403, { error: "PARTNER_NOT_ACTIVE:extra", message: "A readable sentence." });
    mount({});
    await press();
    await expectOutcome(partnerUnconfirmed);
  });

  it("a listed code under a status it is not listed for: could not confirm", async () => {
    for (const [status, code] of [[500, "rate_limited"], [400, "PARTNER_NOT_ACTIVE"], [403, "WITHDRAW_FAILED"], [500, "WRITE_NOT_DURABLE"]] as Array<[number, string]>) {
      writeAnswer = () => json(status, { error: code, message: "A readable sentence." });
      mount({});
      await press();
      await expectOutcome(partnerUnconfirmed);
      act(() => { dismissToasts(); });
      cleanup();
    }
  });

  for (const [status, code, message] of [
    [403, "ADMIN_REQUIRED", "Admin role required."],
    [403, "ACCOUNT_SUSPENDED", "This account is suspended. Contact your administrator to restore access."],
    [503, "ACCOUNT_STATUS_UNAVAILABLE", "Unable to verify account status right now. Please try again."],
  ] as Array<[number, string, string]>) {
    it(`administrator ${status} ${code}: the refused title and that message`, async () => {
      writeAnswer = () => json(status, { error: code, message });
      mount({ action: "admin_unlink", audience: "admin", mapRefusal: adminMap });
      await press();
      await expectOutcome(adminRefused(message));
    });
  }

  it("administrator 400 EXPECTED_LINK_REQUIRED with no message: the administrator's refused body", async () => {
    writeAnswer = () => json(400, { error: "EXPECTED_LINK_REQUIRED" });
    const { settled } = mount({ action: "admin_unlink", audience: "admin", mapRefusal: adminMap });
    await press();
    await expectOutcome(adminRefused(ab("refused")));
    expect(settled).toEqual([null]);
  });

  it("the role sentence is a partner record: without it the refusal falls back to the refused row", async () => {
    writeAnswer = () => json(403, { error: "PARTNER_SUB_ROLE_INSUFFICIENT" });
    mount({ action: "admin_unlink", audience: "admin" });
    await press();
    await expectOutcome(adminRefused(ab("refused")));
  });
});

describe("anything else: closes, could not confirm", () => {
  it("503 with a plain-text body", async () => {
    writeAnswer = () => plain(503, "Service Unavailable");
    const { settled } = mount({});
    await press();
    await expectOutcome(partnerUnconfirmed);
    expect(settled).toEqual([null]);
  });

  it("503 with JSON and an unknown code", async () => {
    writeAnswer = () => json(503, { error: "UPSTREAM_BUSY", message: "The service is busy. Nothing was changed." });
    mount({});
    await press();
    await expectOutcome(partnerUnconfirmed);
  });

  it("500 with a code, 500 with none, 502 HTML, 403 JSON with no error field, 403 with a non-string error", async () => {
    const answers: Answer[] = [
      () => json(500, { error: "INTERNAL_ERROR" }),
      () => json(500, { message: "Something broke while saving." }),
      () => plain(502, "<html><body>Bad gateway</body></html>", "text/html"),
      () => json(403, { message: "Forbidden by the gateway." }),
      () => json(403, { error: { code: "PARTNER_NOT_ACTIVE" }, message: "Your firm's partner account is not active." }),
      () => json(404, { error: "NOT_FOUND" }),
      () => plain(429, "Too Many Requests"),
      () => json(503, "WRITE_NOT_DURABLE"),
      () => json(503, ["WRITE_NOT_DURABLE"]),
    ];
    for (const answer of answers) {
      writeAnswer = answer;
      const { settled } = mount({});
      await press();
      await expectOutcome(partnerUnconfirmed);
      expect(settled).toEqual([null]);
      act(() => { dismissToasts(); });
      cleanup();
    }
  });

  it("a network error, and no reply at all", async () => {
    for (const failure of [new TypeError("Failed to fetch"), new DOMException("The operation was aborted.", "AbortError")]) {
      writeAnswer = () => { throw failure; };
      const { settled } = mount({ action: "admin_unlink", audience: "admin", mapRefusal: adminMap });
      await press();
      await expectOutcome(adminUnconfirmed);
      expect(settled).toEqual([null]);
      act(() => { dismissToasts(); });
      cleanup();
    }
  });

  it("onSettled throwing does not change what the person is told", async () => {
    writeAnswer = () => json(200, { ok: true });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    function Throwing() {
      const [open, setOpen] = useState(true);
      const copy = useRemoveRecordCopy("pipeline_card", "partner");
      return (
        <>
          <span data-testid="open-state">{open ? "open" : "closed"}</span>
          <RemoveRecordDialog<Reply>
            open={open} onOpenChange={setOpen} copy={copy} onConfirm={sendRemove}
            confirmReply={() => ({ ok: true })} onSettled={() => { throw new Error("refresh failed"); }} testid="rm"
          />
          <ToastProbe />
        </>
      );
    }
    render(<QueryClientProvider client={qc}><Throwing /></QueryClientProvider>);
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: pt("pipeline_card.done"), body: pb("pipeline_card.done") });
  });
});

describe("401 and 403 AGREEMENT_NOT_SIGNED", () => {
  /* A client wired with the app's own global handlers, so the existing redirect runs exactly as it does today. */
  function appWiredClient(): QueryClient {
    return new QueryClient({
      mutationCache: new MutationCache({ onError: appQueryClient.getMutationCache().config.onError }),
      defaultOptions: { queries: { retry: false } },
    });
  }
  function ThroughMutation({ settled }: { settled: Array<Reply | null> }) {
    const [open, setOpen] = useState(true);
    const copy = useRemoveRecordCopy("pipeline_card", "partner");
    const mutation = useMutation({ mutationFn: sendRemove });
    return (
      <>
        <span data-testid="open-state">{open ? "open" : "closed"}</span>
        <RemoveRecordDialog<Reply>
          open={open} onOpenChange={setOpen} copy={copy} onConfirm={() => mutation.mutateAsync()}
          confirmReply={(reply) => (reply.ok === true ? { ok: true } : null)}
          onSettled={(reply) => { settled.push(reply); }} testid="rm"
        />
        <ToastProbe />
      </>
    );
  }
  async function withLocation(pathname: string, run: (assign: ReturnType<typeof vi.fn>) => Promise<void>) {
    const assign = vi.fn();
    const orig = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { ...orig, pathname, search: "", assign } });
    try { await run(assign); } finally { Object.defineProperty(window, "location", { configurable: true, value: orig }); }
  }

  it("a 401 through a mutation: the app's handler moves the page to sign-in, once, and the window does not interfere", async () => {
    await withLocation("/collective/partner/pipeline", async (assign) => {
      writeAnswer = () => json(401, { error: "PARTNER_AUTH_REQUIRED", message: "Sign in to access partner workspace." });
      const settled: Array<Reply | null> = [];
      render(<QueryClientProvider client={appWiredClient()}><ThroughMutation settled={settled} /></QueryClientProvider>);
      await press();
      await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
      expect(assign).toHaveBeenCalledWith(`/login?next=${encodeURIComponent("/collective/partner/pipeline")}`);
      await waitFor(() => expect(settled).toEqual([null]));
      expect(assign).toHaveBeenCalledTimes(1);
      const got = await outcome();
      for (const sentence of STATUS_SENTENCES) expect(got.body).not.toContain(sentence);
    });
  });

  it("a 403 AGREEMENT_NOT_SIGNED through a mutation: the app's handler moves the page to the agreement, once", async () => {
    await withLocation("/collective/partner/pipeline", async (assign) => {
      writeAnswer = () => json(403, { error: "AGREEMENT_NOT_SIGNED", redirect: "/collective/partner/agreement" });
      const settled: Array<Reply | null> = [];
      render(<QueryClientProvider client={appWiredClient()}><ThroughMutation settled={settled} /></QueryClientProvider>);
      await press();
      await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
      expect(assign).toHaveBeenCalledWith("/collective/partner/agreement");
      await waitFor(() => expect(settled).toEqual([null]));
      expect(assign).toHaveBeenCalledTimes(1);
      const got = await outcome();
      for (const sentence of STATUS_SENTENCES) expect(got.body).not.toContain(sentence);
    });
  });

  it("the page did not move: a listed 401 shows the refused title and the readable message", async () => {
    writeAnswer = () => json(401, { error: "PARTNER_AUTH_REQUIRED", message: "Sign in to access partner workspace." });
    mount({});
    await press();
    await expectOutcome({ state: "open", variant: "destructive", title: pt("refused"), body: "Sign in to access partner workspace." });
  });

  it("the page did not move: the administrator's 401 UNAUTHORIZED with no message shows the refused body", async () => {
    writeAnswer = () => json(401, { error: "UNAUTHORIZED" });
    mount({ action: "admin_unlink", audience: "admin", mapRefusal: adminMap });
    await press();
    await expectOutcome({ state: "open", variant: "destructive", title: at("refused"), body: ab("refused") });
  });

  it("the page did not move: 403 AGREEMENT_NOT_SIGNED with no message shows the refused body", async () => {
    writeAnswer = () => json(403, { error: "AGREEMENT_NOT_SIGNED", redirect: "/collective/partner/agreement" });
    mount({});
    await press();
    await expectOutcome({ state: "open", variant: "destructive", title: pt("refused"), body: pb("refused") });
  });

  it("the page did not move: any other 401 shows could not confirm", async () => {
    for (const answer of [() => json(401, { error: "SESSION_EXPIRED", message: "Your session ended." }), () => plain(401, "Unauthorized")]) {
      writeAnswer = answer;
      mount({});
      await press();
      await expectOutcome(partnerUnconfirmed);
      act(() => { dismissToasts(); });
      cleanup();
    }
  });
});

describe("while the request runs", () => {
  it("the confirm button shows the working label, both buttons are disabled, and the window cannot be closed", async () => {
    let release: (r: Response) => void = () => undefined;
    writeAnswer = () => new Promise<Response>((res) => { release = res; });
    const { settled } = mount({});
    await press();
    await waitFor(() => expect(screen.getByTestId("rm-confirm").textContent).toBe(pb("working")));
    const confirm = screen.getByTestId("rm-confirm") as HTMLButtonElement;
    const cancel = screen.getByTestId("rm-cancel") as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(cancel.disabled).toBe(true);

    fireEvent.click(confirm);
    fireEvent.click(cancel);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape", code: "Escape" });
    fireEvent.keyDown(document, { key: "Escape", code: "Escape" });
    expect(screen.getByTestId("open-state").textContent).toBe("open");
    expect(screen.getByTestId("rm-dialog")).toBeTruthy();
    expect(writeCalls.length).toBe(1);
    expect(settled).toEqual([]);
    expect(screen.queryAllByTestId("toast").length).toBe(0);

    await act(async () => { release(json(200, { ok: true })); });
    await expectOutcome({ state: "closed", variant: "default", title: pt("pipeline_card.done"), body: pb("pipeline_card.done") });
    expect(writeCalls.length).toBe(1);
    expect(settled).toEqual([{ ok: true }]);
  });

  it("two presses in the same moment, before the buttons are disabled, send one request and settle once", async () => {
    let release: (r: Response) => void = () => undefined;
    writeAnswer = () => new Promise<Response>((res) => { release = res; });
    const { settled } = mount({});
    await waitFor(() => expect(screen.getByTestId("rm-confirm")).toBeTruthy());
    const confirm = screen.getByTestId("rm-confirm");
    act(() => { confirm.click(); confirm.click(); });
    await waitFor(() => expect(screen.getByTestId("rm-confirm").textContent).toBe(pb("working")));
    await waitFor(() => expect(writeCalls.length).toBeGreaterThan(0));
    await act(async () => { release(json(200, { ok: true })); });
    await expectOutcome({ state: "closed", variant: "default", title: pt("pipeline_card.done"), body: pb("pipeline_card.done") });
    expect(writeCalls.length).toBe(1);
    expect(settled).toEqual([{ ok: true }]);
  });

  it("when no request is running, the cancel button closes the window and nothing is sent", async () => {
    const { settled } = mount({});
    await waitFor(() => expect(screen.getByTestId("rm-cancel")).toBeTruthy());
    fireEvent.click(screen.getByTestId("rm-cancel"));
    await waitFor(() => expect(screen.getByTestId("open-state").textContent).toBe("closed"));
    expect(writeCalls).toEqual([]);
    expect(settled).toEqual([]);
    expect(screen.queryAllByTestId("toast").length).toBe(0);
  });
});

describe("layout and test ids", () => {
  it("partner card: title, three headed blocks, the two seat lines in one box, cancel before the destructive button", async () => {
    mount({});
    await waitFor(() => expect(screen.getByTestId("rm-dialog")).toBeTruthy());
    const dialog = screen.getByTestId("rm-dialog");
    expect(dialog.getAttribute("role")).toBe("alertdialog");
    expect(dialog.querySelector("h2")?.textContent).toBe(pt("pipeline_card.dialog"));
    expect(screen.queryByTestId("rm-which")).toBeNull();
    expect(screen.getByTestId("rm-does").textContent).toBe(pb("pipeline_card.dialog"));
    expect(screen.getByTestId("rm-stays").textContent).toBe(pb("pipeline_card.stays"));
    expect(screen.getByTestId("rm-undo").textContent).toBe(pb("pipeline_card.undo"));
    expect(screen.getByTestId("rm-does").previousElementSibling?.textContent).toBe(pb("heading_does"));
    expect(screen.getByTestId("rm-stays").previousElementSibling?.textContent).toBe(pb("heading_stays"));
    expect(screen.getByTestId("rm-undo").previousElementSibling?.textContent).toBe(pb("heading_undo"));
    const seat = Array.from(screen.getByTestId("rm-extra").querySelectorAll("p")).map((p) => p.textContent);
    expect(seat).toEqual([pb("seat_line"), pb("seat_zero")]);
    expect(screen.queryByTestId("rm-other-effects")).toBeNull();

    const cancel = screen.getByTestId("rm-cancel");
    const confirm = screen.getByTestId("rm-confirm");
    expect(cancel.textContent).toBe(pb("cancel"));
    expect(cancel.textContent).toBe("Keep it");
    expect(confirm.textContent).toBe(pb("pipeline_card.button"));
    expect(confirm.className).toContain("bg-destructive");
    expect(cancel.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(cancel));

    const order = ["rm-does", "rm-stays", "rm-undo", "rm-extra", "rm-cancel", "rm-confirm"].map((id) => screen.getByTestId(id));
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it("the which line sits between the title and the first block; a record with no company shows no seat box", async () => {
    mount({ action: "referral", patch: { which: "Northwind · Personal holding", extra: null } });
    await waitFor(() => expect(screen.getByTestId("rm-which")).toBeTruthy());
    const which = screen.getByTestId("rm-which");
    expect(which.textContent).toBe("Northwind · Personal holding");
    expect(which.compareDocumentPosition(screen.getByTestId("rm-does")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByTestId("rm-extra")).toBeNull();
  });

  it("a subscription has no seat box", async () => {
    mount({ action: "subscription" });
    await waitFor(() => expect(screen.getByTestId("rm-does")).toBeTruthy());
    expect(screen.getByTestId("rm-does").textContent).toBe(pb("subscription.dialog"));
    expect(screen.queryByTestId("rm-extra")).toBeNull();
    expect(screen.queryByTestId("rm-other-effects")).toBeNull();
  });

  it("administrator: the seat box, then the second box with its heading and sentence under it", async () => {
    mount({ action: "admin_unlink", audience: "admin" });
    await waitFor(() => expect(screen.getByTestId("rm-other-effects")).toBeTruthy());
    expect(screen.getByTestId("rm-dialog").querySelector("h2")?.textContent).toBe(at("dialog"));
    const seat = Array.from(screen.getByTestId("rm-extra").querySelectorAll("p")).map((p) => p.textContent);
    expect(seat).toEqual(ab("extra").split("\n").filter((line) => line.trim().length > 0));
    const other = Array.from(screen.getByTestId("rm-other-effects").querySelectorAll("p")).map((p) => p.textContent);
    expect(other).toEqual([at("other_effects"), ab("other_effects")]);
    expect(screen.getByTestId("rm-extra").compareDocumentPosition(screen.getByTestId("rm-other-effects")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId("rm-cancel").textContent).toBe(ab("cancel"));
    expect(screen.getByTestId("rm-confirm").textContent).toBe(ab("button"));
  });

  it("the keep button holds the focus when the window opens, for a partner action and for the administrator unlink", async () => {
    mount({});
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("rm-cancel")));
    expect(document.activeElement).not.toBe(screen.getByTestId("rm-confirm"));
    cleanup();
    mount({ action: "admin_unlink", audience: "admin" });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("rm-cancel")));
    expect(document.activeElement).not.toBe(screen.getByTestId("rm-confirm"));
    expect(writeCalls).toEqual([]);
  });

  /* A class-token check only: jsdom lays nothing out, so this does not prove the window fits a screen. The
     measured pictures under mspv/evidence/wu/pictures/ do. */
  it("the window carries the height cap and its own scrolling, for a partner action and for the administrator unlink", async () => {
    mount({});
    await waitFor(() => expect(screen.getByTestId("rm-dialog")).toBeTruthy());
    let tokens = screen.getByTestId("rm-dialog").className.split(/\s+/);
    expect(tokens).toContain("max-h-[calc(100dvh-2rem)]");
    expect(tokens).toContain("overflow-y-auto");
    cleanup();
    mount({ action: "admin_unlink", audience: "admin" });
    await waitFor(() => expect(screen.getByTestId("rm-dialog")).toBeTruthy());
    tokens = screen.getByTestId("rm-dialog").className.split(/\s+/);
    expect(tokens).toContain("max-h-[calc(100dvh-2rem)]");
    expect(tokens).toContain("overflow-y-auto");
    expect(writeCalls).toEqual([]);
  });

  it("a closed window renders nothing", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    function Closed() {
      const copy = useRemoveRecordCopy("pipeline_card", "partner");
      return <RemoveRecordDialog<Reply> open={false} onOpenChange={() => undefined} copy={copy} onConfirm={sendRemove} confirmReply={() => null} onSettled={() => undefined} testid="rm" />;
    }
    render(<QueryClientProvider client={qc}><Closed /></QueryClientProvider>);
    expect(screen.queryByTestId("rm-dialog")).toBeNull();
  });
});

describe("the text: one guidance record behind every slot", () => {
  const hasSeatLines = (action: ActionKeys) => action === "pipeline_card" || action === "portfolio_profile" || action === "referral";
  function expectedPartner(action: Exclude<ActionKeys, "admin_unlink" | "admin_engagement_end" | "admin_engagement_reopen">): RemoveRecordCopy {
    const ended = action === "handover_withdraw" ? "handover_withdraw.not_waiting" : "already_ended";
    return {
      title: pt(`${action}.dialog`), does: pb(`${action}.dialog`), stays: pb(`${action}.stays`), undo: pb(`${action}.undo`),
      which: null,
      extra: hasSeatLines(action) ? `${pb("seat_line")}\n${pb("seat_zero")}` : null,
      otherEffects: null,
      headingDoes: pb("heading_does"), headingStays: pb("heading_stays"), headingUndo: pb("heading_undo"),
      confirmLabel: pb(`${action}.button`), cancelLabel: pb("cancel"), workingLabel: pb("working"),
      doneTitle: pt(`${action}.done`), doneBody: pb(`${action}.done`),
      notSavedTitle: pt("not_saved"), notSavedBody: pb("not_saved"),
      unconfirmedTitle: pt("unconfirmed"), unconfirmedBody: pb("unconfirmed"),
      unavailableTitle: pt("unavailable"), unavailableBody: pb("unavailable"),
      alreadyEndedTitle: pt(ended), alreadyEndedBody: pb(ended),
      refusedTitle: pt("refused"), refusedBody: pb("refused"),
      changedTitle: pt("changed"), changedBody: pb("changed"),
      roleRefusedTitle: pt("role_refused"), roleRefusedBody: pb("role_refused"),
      /* reopening restores a record: the text carries the mark that makes the confirm button the standard one */
      ...(action === "engagement_reopen" ? { restores: true as const } : {}),
    };
  }
  /* Release 26.97.0: the administrator's two engagement windows. Five lines of their own, three result lines of their
     own, and the shared lines of the unlink window. */
  const M = "admin.partner.managed_founders.";
  const mt = (k: string) => ADMIN_SEED[M + k].title as string;
  const mb = (k: string) => ADMIN_SEED[M + k].body;
  function expectedAdminEngagement(own: "end" | "reopen"): RemoveRecordCopy {
    return {
      title: mt(`${own}.dialog`), does: mb(`${own}.dialog`), stays: mb(`${own}.stays`), undo: mb(`${own}.undo`),
      which: null, extra: null, otherEffects: null,
      headingDoes: ab("heading_does"), headingStays: ab("heading_stays"), headingUndo: ab("heading_undo"),
      confirmLabel: mb(`${own}.button`), cancelLabel: ab("cancel"), workingLabel: ab("working"),
      doneTitle: mt(`${own}.done`), doneBody: mb(`${own}.done`),
      notSavedTitle: at("not_saved"), notSavedBody: ab("not_saved"),
      unconfirmedTitle: at("unconfirmed"), unconfirmedBody: ab("unconfirmed"),
      unavailableTitle: mt("engagement.unavailable"), unavailableBody: mb("engagement.unavailable"),
      alreadyEndedTitle: mt("engagement.already_ended"), alreadyEndedBody: mb("engagement.already_ended"),
      refusedTitle: at("refused"), refusedBody: ab("refused"),
      changedTitle: mt("engagement.changed"), changedBody: mb("engagement.changed"),
      ...(own === "reopen" ? { restores: true as const } : {}),
    };
  }
  const expectedAdmin: RemoveRecordCopy = {
    title: at("dialog"), does: ab("dialog"), stays: ab("stays"), undo: ab("undo"),
    which: null, extra: ab("extra"), otherEffects: `${at("other_effects")}\n${ab("other_effects")}`,
    headingDoes: ab("heading_does"), headingStays: ab("heading_stays"), headingUndo: ab("heading_undo"),
    confirmLabel: ab("button"), cancelLabel: ab("cancel"), workingLabel: ab("working"),
    doneTitle: at("done"), doneBody: ab("done"),
    notSavedTitle: at("not_saved"), notSavedBody: ab("not_saved"),
    unconfirmedTitle: at("unconfirmed"), unconfirmedBody: ab("unconfirmed"),
    unavailableTitle: at("unavailable"), unavailableBody: ab("unavailable"),
    alreadyEndedTitle: at("not_linked"), alreadyEndedBody: ab("not_linked"),
    refusedTitle: at("refused"), refusedBody: ab("refused"),
    changedTitle: at("link_changed"), changedBody: ab("link_changed"),
  };
  function keysAsked(): { keys: string[]; audience: string | null } {
    const url = new URL(guidanceUrls[guidanceUrls.length - 1], "http://localhost");
    return { keys: (url.searchParams.get("keys") ?? "").split(",").filter(Boolean), audience: url.searchParams.get("audience") };
  }

  for (const action of [
    "pipeline_card", "portfolio_profile", "referral", "subscription",
    "chapter", "engagement_end", "engagement_reopen", "handover_withdraw",
  ] as const) {
    it(`${action}: guidance unavailable, every slot is the seeded wording of its own key; partner keys only`, async () => {
      const seen: { copy: RemoveRecordCopy | null } = { copy: null };
      mount({ action, seen });
      await waitFor(() => expect(guidanceUrls.length).toBeGreaterThan(0));
      await waitFor(() => expect(seen.copy).toEqual(expectedPartner(action)));
      const asked = keysAsked();
      expect(asked.audience).toBe("partner");
      expect(asked.keys.every((k) => k.startsWith("partner.workspace."))).toBe(true);
      const want = [
        `${action}.dialog`, `${action}.stays`, `${action}.undo`, `${action}.button`, `${action}.done`,
        "heading_does", "heading_stays", "heading_undo", "cancel", "working", "not_saved", "unconfirmed", "unavailable",
        action === "handover_withdraw" ? "handover_withdraw.not_waiting" : "already_ended", "refused", "changed", "role_refused", ...(hasSeatLines(action) ? ["seat_line", "seat_zero"] : []),
      ].map((k) => P + k).sort();
      expect(asked.keys).toEqual(want);
      for (const key of want) expect(PARTNER_SEED[key]).toBeTruthy();
    });
  }

  for (const [action, own] of [["admin_engagement_end", "end"], ["admin_engagement_reopen", "reopen"]] as const) {
    it(`${action}: guidance unavailable, every slot is the seeded wording of its own key; administrator keys only`, async () => {
      const seen: { copy: RemoveRecordCopy | null } = { copy: null };
      mount({ action, audience: "admin", seen });
      await waitFor(() => expect(guidanceUrls.length).toBeGreaterThan(0));
      await waitFor(() => expect(seen.copy).toEqual(expectedAdminEngagement(own)));
      expect(seen.copy?.roleRefusedTitle).toBeUndefined();
      expect(seen.copy?.roleRefusedBody).toBeUndefined();
      const asked = keysAsked();
      expect(asked.audience).toBe("admin");
      const ownKeys = ["dialog", "stays", "undo", "button", "done"].map((k) => `${M}${own}.${k}`);
      const resultKeys = ["unavailable", "already_ended", "changed"].map((k) => `${M}engagement.${k}`);
      const sharedKeys = ["heading_does", "heading_stays", "heading_undo", "cancel", "working", "not_saved", "unconfirmed", "refused"].map((k) => A + k);
      expect(asked.keys).toEqual([...ownKeys, ...resultKeys, ...sharedKeys].sort());
      /* the lines of its own are rows of this release; the shared lines are the 26.96.0 rows, not seeded again */
      for (const key of [...ownKeys, ...resultKeys]) {
        expect(ADMIN_WAVE_G_SEED[key], key).toBeTruthy();
        expect(ADMIN_WAVE_E_SEED[key], key).toBeUndefined();
      }
      for (const key of sharedKeys) {
        expect(ADMIN_WAVE_E_SEED[key], key).toBeTruthy();
        expect(ADMIN_WAVE_G_SEED[key], key).toBeUndefined();
      }
    });
  }

  it("admin_unlink: guidance unavailable, every slot is the seeded wording of its own key; administrator keys only", async () => {
    const seen: { copy: RemoveRecordCopy | null } = { copy: null };
    mount({ action: "admin_unlink", audience: "admin", seen });
    await waitFor(() => expect(guidanceUrls.length).toBeGreaterThan(0));
    await waitFor(() => expect(seen.copy).toEqual(expectedAdmin));
    expect(seen.copy?.roleRefusedTitle).toBeUndefined();
    expect(seen.copy?.roleRefusedBody).toBeUndefined();
    const asked = keysAsked();
    expect(asked.audience).toBe("admin");
    const want = [
      "dialog", "stays", "undo", "button", "done", "heading_does", "heading_stays", "heading_undo", "cancel", "working",
      "not_saved", "unconfirmed", "unavailable", "not_linked", "refused", "link_changed", "extra", "other_effects",
    ].map((k) => A + k).sort();
    expect(asked.keys).toEqual(want);
    for (const key of want) expect(ADMIN_WAVE_E_SEED[key]).toBeTruthy();
  });

  it("while guidance is still loading, the seeded wording is already shown", async () => {
    guidanceAnswer = () => new Promise<Response>(() => undefined);
    const seen: { copy: RemoveRecordCopy | null } = { copy: null };
    mount({ action: "portfolio_profile", seen });
    await waitFor(() => expect(guidanceUrls.length).toBeGreaterThan(0));
    expect(seen.copy).toEqual(expectedPartner("portfolio_profile"));
    expect(screen.getByTestId("rm-confirm").textContent).toBe(pb("portfolio_profile.button"));
  });

  it("an approved record wins over the seeded wording, slot by slot, in the window and in the toast", async () => {
    const view = (title: string | null, body: string) => ({ title, body, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 2 });
    guidanceAnswer = () => json(200, {
      ok: true,
      records: {
        [P + "pipeline_card.dialog"]: view("Edited title?", "Edited what it does."),
        [P + "pipeline_card.button"]: view("Remove", "Edited button"),
        [P + "pipeline_card.done"]: view("Edited done title", "Edited done body."),
        [P + "cancel"]: view("Keep it", "Edited keep"),
        [P + "seat_line"]: view("Seat", "Edited seat line."),
      },
      missing: [],
    });
    writeAnswer = () => json(200, { ok: true });
    mount({});
    await waitFor(() => expect(screen.getByTestId("rm-does").textContent).toBe("Edited what it does."));
    expect(screen.getByTestId("rm-dialog").querySelector("h2")?.textContent).toBe("Edited title?");
    expect(screen.getByTestId("rm-confirm").textContent).toBe("Edited button");
    expect(screen.getByTestId("rm-cancel").textContent).toBe("Edited keep");
    const seat = Array.from(screen.getByTestId("rm-extra").querySelectorAll("p")).map((p) => p.textContent);
    expect(seat).toEqual(["Edited seat line.", pb("seat_zero")]);
    /* a key with no approved record in a good read keeps the seeded wording of that record */
    expect(screen.getByTestId("rm-stays").textContent).toBe(pb("pipeline_card.stays"));
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: "Edited done title", body: "Edited done body." });
  });

  it("the component file holds no sentence of its own", () => {
    const source = readFileSync(resolve(process.cwd(), "client/src/components/RemoveRecordDialog.tsx"), "utf8");
    const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    const texts = new Set<string>();
    for (const seed of [PARTNER_WAVE_E_SEED, ADMIN_WAVE_E_SEED, PARTNER_WAVE_G_SEED, ADMIN_WAVE_G_SEED]) {
      for (const row of Object.values(seed)) { if (row.title) texts.add(row.title); texts.add(row.body); }
    }
    /* a one-word text ("Remove") is also part of a name in the code, so it is looked for as a string or as tag text */
    for (const text of texts) {
      const found = /\s/.test(text)
        ? code.includes(text)
        : [`"${text}"`, `'${text}'`, `\`${text}\``, `>${text}<`].some((form) => code.includes(form));
      expect(found, text).toBe(false);
    }
    for (const sentence of STATUS_SENTENCES) expect(code.includes(sentence)).toBe(false);
    /* no text between JSX tags, and no quoted phrase of two or more words outside a class list or an import */
    expect(code).not.toMatch(/>\s*[A-Za-z][^<>{}\n]*<\//);
    const phrases = Array.from(code.matchAll(/"([^"\n]*)"/g)).map((m) => m[1]).filter((s) => /[A-Za-z]{2,} [A-Za-z]{2,}/.test(s));
    const allowed = phrases.filter((s) => /^[a-z0-9 :\-/.[\]]+$/.test(s));
    expect(phrases).toEqual(allowed);
  });

  it("the decision never reads the error's own message", () => {
    const source = readFileSync(resolve(process.cwd(), "client/src/components/RemoveRecordDialog.tsx"), "utf8");
    const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    /* `payload.message` is the reply's own sentence; `settled.message` is that same sentence once it passed the test. */
    const reads = Array.from(code.matchAll(/(\w+)\.message\b/g)).map((m) => m[1]).sort();
    expect(reads).toEqual(["payload", "settled"]);
  });
});

/* Release 26.97.0: six actions added to the window (remove a chapter, end an engagement, reopen an engagement and
   withdraw a hand-over request as a partner; end or reopen an engagement as an administrator), three codes that mean
   "not available", three refusals made before any write, and the revised line of the unlink window. */
describe("release 26.97.0: the six added actions", () => {
  const M = "admin.partner.managed_founders.";
  const mt = (k: string) => ADMIN_SEED[M + k].title as string;
  const mb = (k: string) => ADMIN_SEED[M + k].body;
  const NEW_PARTNER = ["chapter", "engagement_end", "engagement_reopen", "handover_withdraw"] as const;
  const NEW_ADMIN = [["admin_engagement_end", "end"], ["admin_engagement_reopen", "reopen"]] as const;
  const mapEnded: DialogProps["mapRefusal"] = (status, code) => (status === 409 && code === "HANDOVER_NOT_PENDING" ? "already_ended" : null);
  /* a block of the window: its heading, then its sentence */
  const block = (testid: string) => [screen.getByTestId(testid).previousElementSibling?.textContent, screen.getByTestId(testid).textContent];

  for (const action of NEW_PARTNER) {
    it(`${action}: the window shows its own five lines and the shared 26.96.0 lines, and draws no seat box`, async () => {
      writeAnswer = () => json(200, { ok: true });
      mount({ action });
      await waitFor(() => expect(screen.getByTestId("rm-does")).toBeTruthy());
      /* the five lines of its own are rows of this release */
      for (const k of ["dialog", "stays", "undo", "button", "done"]) {
        expect(PARTNER_WAVE_G_SEED[`${P}${action}.${k}`], k).toBeTruthy();
        expect(PARTNER_WAVE_E_SEED[`${P}${action}.${k}`], k).toBeUndefined();
      }
      expect(screen.getByTestId("rm-dialog").querySelector("h2")?.textContent).toBe(pt(`${action}.dialog`));
      expect(block("rm-does")).toEqual([PARTNER_WAVE_E_SEED[`${P}heading_does`].body, pb(`${action}.dialog`)]);
      expect(block("rm-stays")).toEqual([PARTNER_WAVE_E_SEED[`${P}heading_stays`].body, pb(`${action}.stays`)]);
      expect(block("rm-undo")).toEqual([PARTNER_WAVE_E_SEED[`${P}heading_undo`].body, pb(`${action}.undo`)]);
      expect(screen.getByTestId("rm-confirm").textContent).toBe(pb(`${action}.button`));
      expect(screen.getByTestId("rm-cancel").textContent).toBe(PARTNER_WAVE_E_SEED[`${P}cancel`].body);
      expect(screen.queryByTestId("rm-extra")).toBeNull();
      expect(screen.queryByTestId("rm-other-effects")).toBeNull();
      await press();
      await expectOutcome({ state: "closed", variant: "default", title: pt(`${action}.done`), body: pb(`${action}.done`) });
    });
  }

  for (const [action, own] of NEW_ADMIN) {
    it(`${action}: the window shows its own five lines in the administrator's words, the shared lines of the unlink window, and no box`, async () => {
      writeAnswer = () => json(200, { ok: true });
      mount({ action, audience: "admin" });
      await waitFor(() => expect(screen.getByTestId("rm-does")).toBeTruthy());
      expect(screen.getByTestId("rm-dialog").querySelector("h2")?.textContent).toBe(mt(`${own}.dialog`));
      expect(block("rm-does")).toEqual([ADMIN_WAVE_E_SEED[`${A}heading_does`].body, mb(`${own}.dialog`)]);
      expect(block("rm-stays")).toEqual([ADMIN_WAVE_E_SEED[`${A}heading_stays`].body, mb(`${own}.stays`)]);
      expect(block("rm-undo")).toEqual([ADMIN_WAVE_E_SEED[`${A}heading_undo`].body, mb(`${own}.undo`)]);
      expect(screen.getByTestId("rm-confirm").textContent).toBe(mb(`${own}.button`));
      expect(screen.getByTestId("rm-cancel").textContent).toBe(ADMIN_WAVE_E_SEED[`${A}cancel`].body);
      /* administrator words, not the partner's line for the same action */
      const partnerAction = own === "end" ? "engagement_end" : "engagement_reopen";
      expect(mb(`${own}.dialog`)).not.toBe(pb(`${partnerAction}.dialog`));
      expect(screen.getByTestId("rm-does").textContent).not.toContain(pb(`${partnerAction}.dialog`));
      expect(screen.queryByTestId("rm-extra")).toBeNull();
      expect(screen.queryByTestId("rm-other-effects")).toBeNull();
      await press();
      await expectOutcome({ state: "closed", variant: "default", title: mt(`${own}.done`), body: mb(`${own}.done`) });
    });
  }

  it("handover_withdraw: a request that is no longer waiting reads No longer waiting, never Already ended", async () => {
    expect(pt("handover_withdraw.not_waiting")).toBe("No longer waiting");
    expect(pt("already_ended")).toBe("Already ended");
    writeAnswer = () => json(409, { error: "HANDOVER_NOT_PENDING", message: "This request is not pending." });
    const { settled } = mount({ action: "handover_withdraw", mapRefusal: mapEnded });
    await press();
    const got = await outcome();
    expect(got).toEqual({ state: "closed", variant: "default", title: "No longer waiting", body: pb("handover_withdraw.not_waiting") });
    expect(got.title).not.toBe(pt("already_ended"));
    expect(got.body).not.toBe(pb("already_ended"));
    expect(settled).toEqual([null]);
    /* the same result when a 2xx reply says so */
    act(() => { dismissToasts(); });
    cleanup();
    writeAnswer = () => json(200, { ok: true });
    mount({ action: "handover_withdraw", confirmReply: () => ({ ok: false, kind: "already_ended" }) });
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: "No longer waiting", body: pb("handover_withdraw.not_waiting") });
  });

  for (const action of ["chapter", "engagement_end", "engagement_reopen"] as const) {
    it(`${action}: a record that had already ended reads the 26.96.0 Already ended line`, async () => {
      writeAnswer = () => json(409, { error: "HANDOVER_NOT_PENDING" });
      mount({ action, mapRefusal: mapEnded });
      await press();
      await expectOutcome({
        state: "closed", variant: "default",
        title: PARTNER_WAVE_E_SEED[`${P}already_ended`].title as string, body: PARTNER_WAVE_E_SEED[`${P}already_ended`].body,
      });
      expect(screen.getByTestId("toast-title").textContent).toBe("Already ended");
    });
  }

  for (const [action, code] of [
    ["chapter", "CHAPTER_NOT_FOUND"], ["engagement_end", "ENGAGEMENT_NOT_FOUND"], ["engagement_reopen", "ENGAGEMENT_NOT_FOUND"],
    ["handover_withdraw", "HANDOVER_NOT_FOUND"],
  ] as Array<[ActionKeys, string]>) {
    it(`${action}, 404 ${code}: closes, not available`, async () => {
      writeAnswer = () => json(404, { error: code });
      const { settled } = mount({ action });
      await press();
      await expectOutcome({ state: "closed", variant: "default", title: pt("unavailable"), body: pb("unavailable") });
      expect(screen.getByTestId("toast-title").textContent).toBe("Not available");
      expect(settled).toEqual([null]);
    });
  }

  for (const [action] of NEW_ADMIN) {
    it(`${action}, 404 ENGAGEMENT_NOT_FOUND: closes, the administrator's own not available line`, async () => {
      writeAnswer = () => json(404, { error: "ENGAGEMENT_NOT_FOUND" });
      mount({ action, audience: "admin" });
      await press();
      await expectOutcome({ state: "closed", variant: "default", title: mt("engagement.unavailable"), body: mb("engagement.unavailable") });
      expect(screen.getByTestId("toast-title").textContent).toBe("Not available");
      expect(mb("engagement.unavailable")).not.toBe(ab("unavailable"));
    });
  }

  it("the three added codes under another status are not trusted: could not confirm", async () => {
    for (const code of ["CHAPTER_NOT_FOUND", "ENGAGEMENT_NOT_FOUND", "HANDOVER_NOT_FOUND"]) {
      writeAnswer = () => json(500, { error: code });
      mount({ action: "chapter" });
      await press();
      await expectOutcome(partnerUnconfirmed);
      act(() => { dismissToasts(); });
      cleanup();
    }
  });

  it("409 ENGAGEMENT_NOT_ENDED: stays open, the shared Not done line, for the partner and for the administrator", async () => {
    writeAnswer = () => json(409, { error: "ENGAGEMENT_NOT_ENDED" });
    const { settled } = mount({ action: "engagement_reopen" });
    await press();
    await expectOutcome({ state: "open", variant: "destructive", title: pt("refused"), body: pb("refused") });
    expect(screen.getByTestId("toast-title").textContent).toBe("Not done");
    expect(settled).toEqual([null]);
    act(() => { dismissToasts(); });
    cleanup();
    mount({ action: "admin_engagement_reopen", audience: "admin" });
    await press();
    await expectOutcome({ state: "open", variant: "destructive", title: at("refused"), body: ab("refused") });
    expect(screen.getByTestId("toast-title").textContent).toBe("Not done");
  });

  for (const [status, code] of [[403, "CHAPTER_SCOPING_REQUIRED"], [409, "CHAPTER_IN_USE"]] as Array<[number, string]>) {
    it(`${status} ${code}: stays open, the shared Not done line; the sentence sent with the reply is not shown`, async () => {
      const sent = "A sentence the server sent with this reply.";
      writeAnswer = () => json(status, { error: code, message: sent, count: 3 });
      const { settled } = mount({ action: "chapter" });
      await press();
      await expectOutcome({ state: "open", variant: "destructive", title: pt("refused"), body: pb("refused") });
      expect(screen.getByTestId("toast-title").textContent).toBe("Not done");
      expect(document.body.textContent).not.toContain(sent);
      expect(settled).toEqual([null]);
    });
  }

  /* The confirm button. Reopening restores a record, so its button is the standard one; every other action, of this
     release and of 26.96.0, keeps the red one. */
  const RED = ["bg-destructive", "text-destructive-foreground", "border-destructive-border"];
  const STANDARD = ["bg-primary", "text-primary-foreground", "border-primary-border"];
  const buttonClasses = () => Array.from(screen.getByTestId("rm-confirm").classList);
  for (const [action, audience] of [["engagement_reopen", "partner"], ["admin_engagement_reopen", "admin"]] as const) {
    it(`${action}: the confirm button is the standard button, not the red one`, async () => {
      const seen: { copy: RemoveRecordCopy | null } = { copy: null };
      mount({ action, audience, seen });
      await waitFor(() => expect(screen.getByTestId("rm-does")).toBeTruthy());
      expect(seen.copy?.restores).toBe(true);
      for (const c of RED) expect(buttonClasses(), c).not.toContain(c);
      for (const c of STANDARD) expect(buttonClasses(), c).toContain(c);
      /* still the same button: its words, and it is not disabled */
      const label = audience === "admin" ? mb("reopen.button") : pb("engagement_reopen.button");
      expect(screen.getByTestId("rm-confirm").textContent).toBe(label);
      expect((screen.getByTestId("rm-confirm") as HTMLButtonElement).disabled).toBe(false);
    });
  }
  for (const [action, audience] of [
    ["pipeline_card", "partner"], ["portfolio_profile", "partner"], ["referral", "partner"], ["subscription", "partner"],
    ["admin_unlink", "admin"], ["chapter", "partner"], ["engagement_end", "partner"], ["handover_withdraw", "partner"],
    ["admin_engagement_end", "admin"],
  ] as const) {
    it(`${action}: the confirm button is still the red one`, async () => {
      const seen: { copy: RemoveRecordCopy | null } = { copy: null };
      mount({ action, audience, seen });
      await waitFor(() => expect(screen.getByTestId("rm-does")).toBeTruthy());
      expect(seen.copy?.restores).toBeUndefined();
      for (const c of RED) expect(buttonClasses(), c).toContain(c);
      for (const c of STANDARD) expect(buttonClasses(), c).not.toContain(c);
    });
  }

  it("the revised lines of the unlink window fall back to their version 2 words", async () => {
    /* the two lines this release revises: the newer words are the ones bundled, and they differ from the older ones */
    for (const k of ["dialog", "undo"]) {
      expect(ADMIN_WAVE_G_SEED[A + k], k).toBeTruthy();
      expect(ADMIN_WAVE_G_SEED[A + k].body).not.toBe(ADMIN_WAVE_E_SEED[A + k].body);
      expect(ab(k)).toBe(ADMIN_WAVE_G_SEED[A + k].body);
    }
    const seen: { copy: RemoveRecordCopy | null } = { copy: null };
    mount({ action: "admin_unlink", audience: "admin", seen });
    await waitFor(() => expect(guidanceUrls.length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.getByTestId("rm-does")).toBeTruthy());
    expect(seen.copy?.does).toBe(ADMIN_WAVE_G_SEED[`${A}dialog`].body);
    expect(seen.copy?.undo).toBe(ADMIN_WAVE_G_SEED[`${A}undo`].body);
    expect(seen.copy?.title).toBe(ADMIN_WAVE_G_SEED[`${A}dialog`].title);
    expect(screen.getByTestId("rm-does").textContent).toBe(ADMIN_WAVE_G_SEED[`${A}dialog`].body);
    expect(screen.getByTestId("rm-undo").textContent).toBe(ADMIN_WAVE_G_SEED[`${A}undo`].body);
    expect(screen.getByTestId("rm-does").textContent).not.toBe(ADMIN_WAVE_E_SEED[`${A}dialog`].body);
    expect(screen.getByTestId("rm-undo").textContent).not.toBe(ADMIN_WAVE_E_SEED[`${A}undo`].body);
    /* a line of the unlink window that this release does not revise keeps its 26.96.0 words */
    expect(seen.copy?.stays).toBe(ADMIN_WAVE_E_SEED[`${A}stays`].body);
  });
});

describe("the founder's action: stopping a partner", () => {
  const F = "founder.partner_stop.";
  const FOUNDER_SEED: Record<string, { title: string | null; body: string }> = { ...FOUNDER_WAVE_G_SEED, ...FOUNDER_WAVE_H_SEED };
  const ft = (k: string) => FOUNDER_SEED[F + k].title as string;
  const fb = (k: string) => FOUNDER_SEED[F + k].body;
  const SLOTS = [
    "dialog", "stays", "undo", "button", "done", "heading_does", "heading_stays", "heading_undo", "cancel", "working",
    "not_saved", "unconfirmed", "unavailable", "already_ended", "refused", "changed",
  ];
  const ENGAGEMENT = "mfeng_2d4f6a8c-1b3d-4e5f-9a7b-0c2e4f6a8b1d";
  const sendStop = async (): Promise<Reply> =>
    (await (await apiRequest("POST", `/api/founder/mf/engagements/${ENGAGEMENT}/stop`, { companyId: "co_6f8b0d24-5e7a-4c9d-b1f3-4a6c8e0b2d5f" })).json()) as Reply;
  /* What the founder's dashboard accepts as a confirmed stop. */
  const stopReply: DialogProps["confirmReply"] = (reply) => {
    if (reply.engagementId !== ENGAGEMENT || reply.status !== "TERMINATED") return null;
    if (reply.changed === true) return { ok: true };
    return reply.changed === false ? { ok: false, kind: "already_ended" } : null;
  };

  /* The window as the founder's dashboard mounts it: the founder's lines, read for the founder audience. */
  function FounderHarness(p: { settled: Array<Reply | null>; seen?: { copy: RemoveRecordCopy | null } }) {
    const [open, setOpen] = useState(true);
    const copy = useRemoveRecordCopy("founder_partner_stop", "founder");
    if (p.seen) p.seen.copy = copy;
    return (
      <>
        <span data-testid="open-state">{open ? "open" : "closed"}</span>
        <RemoveRecordDialog<Reply>
          open={open}
          onOpenChange={setOpen}
          copy={{ ...copy, which: "Northside Partners" }}
          onConfirm={sendStop}
          confirmReply={stopReply}
          onSettled={(reply) => { p.settled.push(reply); }}
          testid="rm"
        />
        <ToastProbe />
      </>
    );
  }
  function mountFounder(seen?: { copy: RemoveRecordCopy | null }) {
    const settled: Array<Reply | null> = [];
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><FounderHarness settled={settled} seen={seen} /></QueryClientProvider>);
    return { settled };
  }
  const expectedFounder: RemoveRecordCopy = {
    title: ft("dialog"), does: fb("dialog"), stays: fb("stays"), undo: fb("undo"),
    which: null, extra: null, otherEffects: null,
    headingDoes: fb("heading_does"), headingStays: fb("heading_stays"), headingUndo: fb("heading_undo"),
    confirmLabel: fb("button"), cancelLabel: fb("cancel"), workingLabel: fb("working"),
    doneTitle: ft("done"), doneBody: fb("done"),
    notSavedTitle: ft("not_saved"), notSavedBody: fb("not_saved"),
    unconfirmedTitle: ft("unconfirmed"), unconfirmedBody: fb("unconfirmed"),
    unavailableTitle: ft("unavailable"), unavailableBody: fb("unavailable"),
    alreadyEndedTitle: ft("already_ended"), alreadyEndedBody: fb("already_ended"),
    refusedTitle: ft("refused"), refusedBody: fb("refused"),
    changedTitle: ft("changed"), changedBody: fb("changed"),
  };

  it("guidance unavailable: every slot is the seeded wording of its own key; founder keys only, read for the founder audience", async () => {
    const seen: { copy: RemoveRecordCopy | null } = { copy: null };
    mountFounder(seen);
    await waitFor(() => expect(guidanceUrls.length).toBeGreaterThan(0));
    await waitFor(() => expect(seen.copy).toEqual(expectedFounder));
    expect(seen.copy?.roleRefusedTitle).toBeUndefined();
    expect(seen.copy?.roleRefusedBody).toBeUndefined();
    expect(seen.copy?.restores).toBeUndefined();
    const url = new URL(guidanceUrls[guidanceUrls.length - 1], "http://localhost");
    expect(url.searchParams.get("audience")).toBe("founder");
    const asked = (url.searchParams.get("keys") ?? "").split(",").filter(Boolean);
    expect(asked).toEqual(SLOTS.map((k) => F + k).sort());
    /* no line of the partner's or of the administrator's window is asked for or bundled for a founder */
    for (const key of asked) {
      expect(FOUNDER_WAVE_H_SEED[key], key).toBeTruthy();
      expect(PARTNER_SEED[key], key).toBeUndefined();
      expect(ADMIN_SEED[key], key).toBeUndefined();
    }
  });

  it("the window shows the title, the partner's name, the three headed blocks and Keep it before a red button; no box", async () => {
    mountFounder();
    await waitFor(() => expect(screen.getByTestId("rm-does")).toBeTruthy());
    const block = (testid: string) => [screen.getByTestId(testid).previousElementSibling?.textContent, screen.getByTestId(testid).textContent];
    expect(screen.getByTestId("rm-dialog").querySelector("h2")?.textContent).toBe("Stop working with this partner?");
    expect(screen.getByTestId("rm-which").textContent).toBe("Northside Partners");
    expect(block("rm-does")).toEqual(["What this does", fb("dialog")]);
    expect(block("rm-stays")).toEqual(["What stays on record", fb("stays")]);
    expect(block("rm-undo")).toEqual(["Can it be undone", fb("undo")]);
    expect(screen.getByTestId("rm-confirm").textContent).toBe("Stop working with this partner");
    expect(screen.getByTestId("rm-cancel").textContent).toBe("Keep it");
    expect(screen.queryByTestId("rm-extra")).toBeNull();
    expect(screen.queryByTestId("rm-other-effects")).toBeNull();
    const classes = Array.from(screen.getByTestId("rm-confirm").classList);
    for (const c of ["bg-destructive", "text-destructive-foreground", "border-destructive-border"]) expect(classes, c).toContain(c);
    for (const c of ["bg-primary", "text-primary-foreground", "border-primary-border"]) expect(classes, c).not.toContain(c);
  });

  it("an approved record wins over the seeded wording, in the window and in the toast", async () => {
    const view = (title: string | null, body: string) => ({ title, body, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 2 });
    guidanceAnswer = () => json(200, {
      ok: true,
      records: {
        [F + "dialog"]: view("Edited title?", "Edited what it does."),
        [F + "button"]: view(null, "Edited button"),
        [F + "done"]: view("Edited done title", "Edited done body."),
        [F + "cancel"]: view(null, "Edited keep"),
      },
      missing: [],
    });
    writeAnswer = () => json(200, { ok: true, engagementId: ENGAGEMENT, status: "TERMINATED", changed: true, closedRequests: 0 });
    const { settled } = mountFounder();
    await waitFor(() => expect(screen.getByTestId("rm-does").textContent).toBe("Edited what it does."));
    expect(screen.getByTestId("rm-dialog").querySelector("h2")?.textContent).toBe("Edited title?");
    expect(screen.getByTestId("rm-confirm").textContent).toBe("Edited button");
    expect(screen.getByTestId("rm-cancel").textContent).toBe("Edited keep");
    expect(screen.getByTestId("rm-stays").textContent).toBe(fb("stays"));
    await press();
    await expectOutcome({ state: "closed", variant: "default", title: "Edited done title", body: "Edited done body." });
    expect(settled).toEqual([{ ok: true, engagementId: ENGAGEMENT, status: "TERMINATED", changed: true, closedRequests: 0 }]);
    expect(writeCalls).toEqual([`POST /api/founder/mf/engagements/${ENGAGEMENT}/stop`]);
  });

  const closed = (k: string): Shown => ({ state: "closed", variant: "default", title: ft(k), body: fb(k) });
  const open = (k: string): Shown => ({ state: "open", variant: "destructive", title: ft(k), body: fb(k) });
  const RESULTS: Array<[string, () => Response, Shown]> = [
    ["a confirmed stop: done", () => json(200, { ok: true, engagementId: ENGAGEMENT, status: "TERMINATED", changed: true, closedRequests: 1 }), closed("done")],
    ["an engagement that had already ended: already ended", () => json(200, { ok: true, engagementId: ENGAGEMENT, status: "TERMINATED", changed: false, closedRequests: 0 }), closed("already_ended")],
    ["a reply for another engagement: could not confirm", () => json(200, { ok: true, engagementId: "mfeng_other", status: "TERMINATED", changed: true }), closed("unconfirmed")],
    ["404 ENGAGEMENT_NOT_FOUND: not available", () => json(404, { error: "ENGAGEMENT_NOT_FOUND" }), closed("unavailable")],
    ["503 WRITE_NOT_DURABLE: stays open, not saved", () => json(503, { error: "WRITE_NOT_DURABLE" }), open("not_saved")],
    ["403 origin_not_allowed: stays open, the founder's refused line and never the reply's own sentence", () => json(403, { error: "origin_not_allowed", message: "Origin not allowed." }), open("refused")],
    ["429 rate_limited with no sentence: stays open, the founder's refused line", () => json(429, { error: "rate_limited" }), open("refused")],
    ["403 ACCOUNT_SUSPENDED with no sentence: stays open, the founder's refused line", () => json(403, { error: "ACCOUNT_SUSPENDED" }), open("refused")],
    ["503 ACCOUNT_STATUS_UNAVAILABLE with no sentence: stays open, the founder's refused line", () => json(503, { error: "ACCOUNT_STATUS_UNAVAILABLE" }), open("refused")],
    ["401 AUTH_REQUIRED: could not confirm", () => json(401, { error: "AUTH_REQUIRED" }), closed("unconfirmed")],
    ["500 with a code: could not confirm", () => json(500, { error: "STRICT_PERSIST_FAILED", message: "STRICT_PERSIST_FAILED: mf_engagement: 0 rows" }), closed("unconfirmed")],
    ["502 from in front of the application: could not confirm", () => plain(502, "<html>Bad gateway</html>", "text/html"), closed("unconfirmed")],
  ];
  for (const [name, reply, want] of RESULTS) {
    it(name, async () => {
      writeAnswer = reply;
      const { settled } = mountFounder();
      await press();
      await expectOutcome(want);
      expect(settled).toHaveLength(1);
      expect(writeCalls).toEqual([`POST /api/founder/mf/engagements/${ENGAGEMENT}/stop`]);
      /* the reply's own sentence and its code are never put in front of the founder */
      const got = await outcome();
      expect(got.body).not.toContain("Origin not allowed");
      expect(got.body).not.toMatch(/STRICT_PERSIST_FAILED|ENGAGEMENT_NOT_FOUND|WRITE_NOT_DURABLE|AUTH_REQUIRED/);
    });
  }

  it("no network reply: could not confirm; and the partner's and the administrator's windows still read their own lines", async () => {
    writeAnswer = () => { throw new TypeError("Failed to fetch"); };
    mountFounder();
    await press();
    await expectOutcome(closed("unconfirmed"));
    cleanup();
    act(() => { dismissToasts(); });
    guidanceUrls = [];
    const partner: { copy: RemoveRecordCopy | null } = { copy: null };
    mount({ action: "engagement_end", seen: partner });
    await waitFor(() => expect(guidanceUrls.length).toBeGreaterThan(0));
    expect(new URL(guidanceUrls[guidanceUrls.length - 1], "http://localhost").searchParams.get("audience")).toBe("partner");
    expect(partner.copy?.title).toBe(pt("engagement_end.dialog"));
    expect(guidanceUrls.join(" ")).not.toContain("founder.");
    cleanup();
    guidanceUrls = [];
    const admin: { copy: RemoveRecordCopy | null } = { copy: null };
    mount({ action: "admin_engagement_end", audience: "admin", seen: admin });
    await waitFor(() => expect(guidanceUrls.length).toBeGreaterThan(0));
    expect(new URL(guidanceUrls[guidanceUrls.length - 1], "http://localhost").searchParams.get("audience")).toBe("admin");
    expect(admin.copy?.title).toBe(ADMIN_SEED["admin.partner.managed_founders.end.dialog"].title);
    expect(guidanceUrls.join(" ")).not.toContain("founder.");
  });
});
