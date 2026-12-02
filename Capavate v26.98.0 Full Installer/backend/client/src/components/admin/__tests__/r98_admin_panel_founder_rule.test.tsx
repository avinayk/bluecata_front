/**
 * The administrator's panel after the founder's rule: the trial is gone, and a move to Acting for the founder
 * (Mode A) is confirmed by the company's founder only.
 *
 * The panel is drawn alone. Every request goes through the real `apiRequest`, with `fetch` answering from a table;
 * nothing is asked of a live server. The text read is answered 503 unless a case serves approved records, so the
 * panel shows the bundled words.
 *
 *   • the section of engagements: its heading, its rows, and the trial controls that are gone
 *   • a waiting request into Mode A shows a sentence in place of the button; one back to Mode B keeps the button
 *   • the refusal of an override, and the note under the list
 *   • an engagement the founder ended
 *   • the classes of the request row, at two widths
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MfcrmCapabilityPanel } from "../MfcrmCapabilityPanel";
import panelSource from "../MfcrmCapabilityPanel.tsx?raw";
import { ADMIN_WAVE_G_SEED } from "@/lib/adminCopy.waveG.generated";
import { ADMIN_WAVE_H_SEED } from "@/lib/adminCopy.waveH.generated";

const toastMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }), toast: toastMock }));

/* ── The records ───────────────────────────────────────────────────────────── */

const PARTNER = "ac_consortium_partner_3b7e91c20d4f";
/* Ids of the stored length: an engagement is `mfeng_` and 36 characters, a company `co_` and 36. */
const ACTIVE = "mfeng_6c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
const ENDED = "mfeng_7d2e3f4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a";
const FOUNDER_ENDED = "mfeng_8e3f4a5b-6c7d-4e8f-a09b-1c2d3e4f5a6b";
const COMPANY_A = "co_7f3a9c1e-5b2d-4e8f-a6c0-9d1b3e5f7a2c";
const COMPANY_B = "co_8a4b0d2f-6c3e-4f9a-b7d1-0e2c4f6a8b3d";
const COMPANY_C = "co_9b5c1e3a-7d4f-4a0b-c8e2-1f3d5a7b9c4e";
const TO_A = "mfho_2a4c6e80-1b3d-4f5a-9c7e-0d2f4b6a8c1e";
const TO_B = "mfho_3b5d7f91-2c4e-4a6b-8d0f-1e3a5c7b9d2f";

type Row = Record<string, unknown>;
const activeRow: Row = { id: ACTIVE, companyId: COMPANY_A, companyName: "Acme Robotics", mode: "A", status: "ACTIVE", trialExpiresAt: "2026-12-15T00:00:00.000Z" };
const endedRow: Row = { id: ENDED, companyId: COMPANY_B, companyName: "Birch Analytics", mode: "B", status: "TERMINATED", trialExpiresAt: null, endedByFounder: false };
const founderEndedRow: Row = { id: FOUNDER_ENDED, companyId: COMPANY_C, companyName: "Cedar Health", mode: "B", status: "TERMINATED", trialExpiresAt: "2026-06-01T00:00:00.000Z", endedByFounder: true };
const toModeA: Row = { id: TO_A, engagementId: ACTIVE, companyId: COMPANY_A, companyName: "Acme Robotics", direction: "B_TO_A", status: "initiated", initiatorParty: "partner", createdAt: "2026-09-02T12:00:00.000Z" };
const toModeB: Row = { id: TO_B, engagementId: ACTIVE, companyId: COMPANY_A, companyName: "Acme Robotics", direction: "A_TO_B", status: "initiated", initiatorParty: "partner", createdAt: "2026-09-03T12:00:00.000Z" };

/* ── The transport ─────────────────────────────────────────────────────────── */

type Reply = { status: number; body: unknown };
type Answer = Reply | ((sent: unknown) => Reply | Promise<Reply>);
const ok = (body: unknown): Reply => ({ status: 200, body });
const refused = (status: number, code: string, message?: string): Reply =>
  ({ status, body: message === undefined ? { error: code } : { error: code, message } });

const CAPABILITY = `GET /api/admin/mfcrm/capability/${PARTNER}`;
const ENGAGEMENTS = `GET /api/admin/mfcrm/engagements/${PARTNER}`;
const HANDOVERS = `GET /api/admin/mfcrm/handovers/${PARTNER}`;
const overrideOf = (id: string) => `POST /api/admin/mfcrm/handovers/${PARTNER}/${id}/override`;

let table: Record<string, Answer> = {};
let calls: Array<{ key: string; body: unknown }> = [];
let rows: Row[] = [];
let requests: Row[] = [];
let guidanceMode: "unavailable" | "approved" = "unavailable";

const M = "admin.partner.managed_founders.";
const line = (suffix: string) => ({ ...ADMIN_WAVE_G_SEED, ...ADMIN_WAVE_H_SEED })[M + suffix].body;
const recordBody = (key: string) => `Record body of ${key};`;

function standardTable(): Record<string, Answer> {
  return {
    [CAPABILITY]: ok({
      capability: {
        partnerId: PARTNER, partnerType: "accounting", classified: true, delegatedAgency: true, spvWriteAuthority: true,
        advisoryCoseat: true, sourcesCapital: false, updatedAt: "2026-08-01T00:00:00.000Z",
      },
      seedableTypes: ["accounting"],
    }),
    [ENGAGEMENTS]: () => ok({ engagements: rows }),
    [HANDOVERS]: () => ok({ handovers: requests }),
  };
}

beforeEach(() => {
  toastMock.mockReset();
  rows = [activeRow, endedRow, founderEndedRow];
  requests = [toModeA, toModeB];
  table = standardTable();
  calls = [];
  guidanceMode = "unavailable";
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: { method?: string; body?: unknown }) => {
    const u = String(url);
    const address = u.split("?")[0];
    const method = (init?.method ?? "GET").toUpperCase();
    const respond = (reply: Reply) => new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "Content-Type": "application/json" } });
    if (address === "/api/guidance") {
      if (guidanceMode === "unavailable") return respond({ status: 503, body: { ok: false } });
      const keys = (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
      const records: Record<string, unknown> = {};
      for (const k of keys) records[k] = { title: `Record title of ${k};`, body: recordBody(k), why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      return respond(ok({ ok: true, records, missing: [] }));
    }
    const key = `${method} ${address}`;
    let sent: unknown = null;
    if (typeof init?.body === "string") { try { sent = JSON.parse(init.body); } catch { sent = init.body; } }
    calls.push({ key, body: sent });
    const answer = table[key];
    if (answer === undefined) return respond({ status: 599, body: { error: "NOT_ROUTED_IN_THIS_TEST" } });
    return respond(typeof answer === "function" ? await answer(sent) : answer);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function draw() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MfcrmCapabilityPanel partnerId={PARTNER} />
    </QueryClientProvider>,
  );
}
async function drawn() {
  draw();
  await screen.findByTestId(`admin-mfcrm-engagement-${ACTIVE}`);
  await screen.findByTestId("admin-mfcrm-flags");
  await screen.findByTestId(`admin-mfcrm-handover-${TO_A}`);
  if (guidanceMode === "approved") await waitFor(() => expect(heading()).toBe(recordBody(M + "engagements_heading")));
}
const section = () => screen.getByTestId("admin-mfcrm-trials");
const heading = () => section().firstElementChild?.textContent;
const reads = (key: string) => calls.filter((c) => c.key === key).length;
const text = (testid: string) => screen.getByTestId(testid).textContent;
const sentTo = (key: string) => calls.filter((c) => c.key === key);
type Toast = { title?: unknown; description?: unknown; variant?: string };
async function nextToast(): Promise<Toast> {
  await waitFor(() => expect(toastMock).toHaveBeenCalled());
  const said = toastMock.mock.calls[toastMock.mock.calls.length - 1][0] as Toast;
  toastMock.mockReset();
  return said;
}
const shown = () => document.body.textContent ?? "";
/* A reply code is capitals joined by underscores. None is ever put in front of a person. */
const REPLY_CODE = /\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/;

const WIDTHS = [1280, 360];
function atWidth(pixels: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: pixels });
  window.dispatchEvent(new Event("resize"));
}

/* ── The cases ─────────────────────────────────────────────────────────────── */

describe("r98 the administrator's section of engagements", () => {
  it("is headed Engagements, from the stored line", async () => {
    await drawn();
    expect(heading()).toBe("Engagements");
    expect(heading()).toBe(line("engagements_heading"));
    expect(section().className).toBe("rounded-md border border-[var(--cv-color-border)] p-3 mb-4");

    cleanup();
    guidanceMode = "approved";
    await drawn();
    expect(heading()).toBe(recordBody(M + "engagements_heading"));
  });

  it("no row holds the word trial, also for an engagement stored with a trial date; the section ends after its list", async () => {
    await drawn();
    const words = (id: string) => screen.getByTestId(`admin-mfcrm-engagement-${id}`).querySelector("span")?.textContent ?? "";
    expect(words(ACTIVE)).toBe("Acme Robotics · Mode A · Active");
    expect(words(ENDED)).toBe("Birch Analytics · Mode B · Ended");
    expect((section().textContent ?? "").toLowerCase()).not.toContain("trial");
    expect(section().textContent).not.toContain(new Date("2026-12-15T00:00:00.000Z").toLocaleDateString());
    expect(Array.from(section().children).map((c) => c.tagName)).toEqual(["DIV", "UL"]);
    expect(screen.getByTestId("admin-mfcrm-capability").textContent).not.toContain("Mode-A trials");
  });

  it("none of the four trial controls exists, and the panel never calls the two removed addresses", async () => {
    await drawn();
    for (const gone of ["admin-mfcrm-trial-engagement", "admin-mfcrm-trial-expiry", "admin-mfcrm-trial-submit", "admin-mfcrm-expire-stale"]) {
      expect(screen.queryByTestId(gone), gone).toBeNull();
    }
    expect(section().querySelector('input[type="date"]')).toBeNull();
    const buttons = Array.from(screen.getByTestId("admin-mfcrm-capability").querySelectorAll("button")).map((b) => b.textContent);
    expect(buttons).not.toContain("Override trial expiry");
    expect(buttons).not.toContain("Expire stale trials");

    /* Every button of the section and of the list of requests is pressed once; no request goes to a removed address. */
    table[overrideOf(TO_B)] = ok({ handover: { id: TO_B, status: "overridden" } });
    fireEvent.click(screen.getByTestId(`admin-mfcrm-handover-override-${TO_B}`));
    await nextToast();
    fireEvent.click(screen.getByTestId(`admin-mfcrm-engagement-end-${ACTIVE}`));
    await screen.findByTestId("admin-mfcrm-end-dialog");
    expect(calls.map((c) => c.key).filter((k) => /trial-override|expire-stale-trials/.test(k))).toEqual([]);
    expect(panelSource).not.toContain("trial-override");
    expect(panelSource).not.toContain("expire-stale-trials");
  });

  it("an engagement the founder ended shows the marker and still has Reopen engagement; one the firm ended shows no marker", async () => {
    await drawn();
    const marker = screen.getByTestId(`admin-mfcrm-engagement-ended-by-founder-${FOUNDER_ENDED}`);
    expect(marker.textContent).toBe(line("ended_by_founder"));
    expect(marker.textContent).toBe("The company's founder ended this engagement. Reopen it only when the founder asks.");
    expect(screen.getByTestId(`admin-mfcrm-engagement-${FOUNDER_ENDED}`).querySelector("span")?.textContent)
      .toBe(`Cedar Health · Mode B · Ended · ${line("ended_by_founder")}`);
    expect(text(`admin-mfcrm-engagement-reopen-${FOUNDER_ENDED}`)).toBe("Reopen engagement");
    expect(screen.queryByTestId(`admin-mfcrm-engagement-ended-by-founder-${ENDED}`)).toBeNull();
    expect(text(`admin-mfcrm-engagement-reopen-${ENDED}`)).toBe("Reopen engagement");
    expect(screen.queryByTestId(`admin-mfcrm-engagement-ended-by-founder-${ACTIVE}`)).toBeNull();

    /* The flag on a row that is not ended draws nothing: the marker speaks of an end. */
    cleanup();
    rows = [{ ...activeRow, endedByFounder: true }];
    await drawn();
    expect(screen.queryByTestId(`admin-mfcrm-engagement-ended-by-founder-${ACTIVE}`)).toBeNull();
  });
});

describe("r98 the administrator and a waiting request", () => {
  it("a request into Mode A shows the sentence that only the founder can confirm, and no override button", async () => {
    await drawn();
    const row = screen.getByTestId(`admin-mfcrm-handover-${TO_A}`);
    const sentence = screen.getByTestId(`admin-mfcrm-handover-founder-only-${TO_A}`);
    expect(row.contains(sentence)).toBe(true);
    expect(sentence.textContent).toBe(line("handover_founder_only"));
    expect(sentence.textContent).toBe("Only the company's founder can confirm a move to Acting for the founder (Mode A). The founder chooses Confirm on the company dashboard.");
    expect(sentence.className).toBe("text-[var(--cv-color-text-muted)]");
    expect(screen.queryByTestId(`admin-mfcrm-handover-override-${TO_A}`)).toBeNull();
    expect(row.querySelector("button")).toBeNull();
    expect(row.textContent).not.toContain("Override and confirm");

    cleanup();
    guidanceMode = "approved";
    await drawn();
    await waitFor(() => expect(text(`admin-mfcrm-handover-founder-only-${TO_A}`)).toBe(recordBody(M + "handover_founder_only")));
  });

  it("a request back to Mode B shows Override and confirm, and the override is sent and the lists are read again", async () => {
    table[overrideOf(TO_B)] = () => {
      requests = [toModeA];
      return ok({ handover: { id: TO_B, status: "overridden" } });
    };
    await drawn();
    const button = screen.getByTestId(`admin-mfcrm-handover-override-${TO_B}`);
    expect(button.textContent).toBe("Override and confirm");
    expect(screen.queryByTestId(`admin-mfcrm-handover-founder-only-${TO_B}`)).toBeNull();
    const before = reads(HANDOVERS);
    fireEvent.click(button);
    expect(await nextToast()).toEqual({ title: "Hand-over overridden" });
    expect(calls.filter((c) => c.key === overrideOf(TO_B))).toEqual([{ key: overrideOf(TO_B), body: {} }]);
    await waitFor(() => expect(reads(HANDOVERS)).toBe(before + 1));
    await waitFor(() => expect(screen.queryByTestId(`admin-mfcrm-handover-${TO_B}`)).toBeNull());
    expect(screen.getByTestId(`admin-mfcrm-handover-${TO_A}`)).toBeTruthy();
    expect(calls.some((c) => c.key === overrideOf(TO_A))).toBe(false);
  });

  it("an override answered 409 FOUNDER_CONFIRMATION_REQUIRED shows the stored sentence and no code", async () => {
    table[overrideOf(TO_B)] = refused(409, "FOUNDER_CONFIRMATION_REQUIRED", "Only the founder may confirm.");
    await drawn();
    fireEvent.click(screen.getByTestId(`admin-mfcrm-handover-override-${TO_B}`));
    let said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "Could not override the hand-over", description: line("refusal_founder_only") });
    expect(said.description).toBe("Only the company's founder can confirm a move to Acting for the founder (Mode A), so nothing was changed. The founder chooses Confirm on the company dashboard.");
    expect(`${String(said.title)} ${String(said.description)} ${shown()}`).not.toMatch(REPLY_CODE);

    cleanup();
    guidanceMode = "approved";
    await drawn();
    await waitFor(() => expect(text(`admin-mfcrm-handover-founder-only-${TO_A}`)).toBe(recordBody(M + "handover_founder_only")));
    fireEvent.click(screen.getByTestId(`admin-mfcrm-handover-override-${TO_B}`));
    said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "Could not override the hand-over", description: recordBody(M + "refusal_founder_only") });

    /* The same status with another code is not given this sentence. */
    cleanup();
    guidanceMode = "unavailable";
    table[overrideOf(TO_B)] = refused(409, "HANDOVER_NOT_PENDING");
    await drawn();
    fireEvent.click(screen.getByTestId(`admin-mfcrm-handover-override-${TO_B}`));
    said = await nextToast();
    expect(said.title).toBe("Could not override the hand-over");
    expect(said.description).not.toBe(line("refusal_founder_only"));
  });

  it("the note under the list is the stored line", async () => {
    await drawn();
    const note = screen.getByTestId("admin-mfcrm-handovers").lastElementChild!;
    expect(note.textContent).toBe(line("handover_note"));
    expect(note.textContent).toBe("Override and confirm is offered only for a request to go back to Advising (Mode B). A move to Acting for the founder (Mode A) is confirmed by the company's founder on the company dashboard.");
    expect(note.className).toBe("mt-2 text-[11px] text-[var(--cv-color-text-muted)]");

    cleanup();
    guidanceMode = "approved";
    await drawn();
    await waitFor(() => expect(screen.getByTestId("admin-mfcrm-handovers").lastElementChild!.textContent).toBe(recordBody(M + "handover_note")));

    /* With no waiting request the note is still there. */
    cleanup();
    guidanceMode = "unavailable";
    requests = [];
    draw();
    await screen.findByTestId("admin-mfcrm-handovers-empty");
    expect(screen.getByTestId("admin-mfcrm-handovers").lastElementChild!.textContent).toBe(line("handover_note"));
  });

  it("the classes of the request row are the same at 1280 pixels and at 360 pixels, for both directions", async () => {
    for (const pixels of WIDTHS) {
      cleanup();
      atWidth(pixels);
      await drawn();
      for (const id of [TO_A, TO_B]) {
        expect(screen.getByTestId(`admin-mfcrm-handover-${id}`).className, `${pixels} ${id}`).toBe("flex flex-wrap items-center justify-between gap-2 text-xs");
      }
      expect(screen.getByTestId(`admin-mfcrm-handover-founder-only-${TO_A}`).className, `${pixels}`).toBe("text-[var(--cv-color-text-muted)]");
    }
    atWidth(1024);
  });
});
