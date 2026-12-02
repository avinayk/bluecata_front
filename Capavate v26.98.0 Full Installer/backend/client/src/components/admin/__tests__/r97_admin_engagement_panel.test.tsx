/**
 * Release 26.97.0 · the administrator's panel for a partner's Managed Founders engagements.
 *
 * The panel is drawn alone. Every request goes through the real `apiRequest`, with `fetch` answering from a table;
 * nothing is asked of a live server. The text read is answered 503 unless a case serves approved records, so the
 * panel shows the bundled words.
 *
 *   • a row names the company and gives the status in words
 *   • End engagement and Reopen engagement: the window, the request, the three lists read again
 *   • the line on the two modes, and where it sits
 *   • every refusal of a reopen shows its own sentence
 *   • a stored-write failure shows a sentence and never the server's own message
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { MfcrmCapabilityPanel } from "../MfcrmCapabilityPanel";
import { ADMIN_WAVE_G_SEED } from "@/lib/adminCopy.waveG.generated";
import { ADMIN_WAVE_H_SEED } from "@/lib/adminCopy.waveH.generated";

const toastMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }), toast: toastMock }));

/* The panel holds one menu, the firm's type; here each entry is a plain button. */
vi.mock("@/components/ui/select", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  const Ctx = react.createContext<{ onValueChange?: (v: string) => void }>({});
  return {
    Select: ({ children, onValueChange }: { children?: ReactNode; onValueChange?: (v: string) => void }) =>
      react.createElement(Ctx.Provider, { value: { onValueChange } }, children),
    SelectTrigger: ({ children, ...rest }: { children?: ReactNode }) => react.createElement("div", rest, children),
    SelectValue: ({ placeholder }: { placeholder?: string }) => react.createElement("span", null, placeholder),
    SelectContent: ({ children }: { children?: ReactNode }) => react.createElement("div", null, children),
    SelectItem: ({ children, value }: { children?: ReactNode; value: string }) => {
      const ctx = react.useContext(Ctx);
      return react.createElement("button", { type: "button", "data-testid": `pick-${value}`, onClick: () => ctx.onValueChange?.(value) }, children);
    },
  };
});

/* ── The records ───────────────────────────────────────────────────────────── */

const PARTNER = "ac_consortium_partner_3b7e91c20d4f";
/* Ids of the stored length: an engagement is `mfeng_` and 36 characters, a company `co_` and 36. */
const ACTIVE = "mfeng_6c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
const ENDED = "mfeng_7d2e3f4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a";
const LAPSED = "mfeng_8e3f4a5b-6c7d-4e8f-a09b-1c2d3e4f5a6b";
const NAMELESS = "mfeng_9f4a5b6c-7d8e-4f9a-b1ac-2d3e4f5a6b7c";
const COMPANY_A = "co_7f3a9c1e-5b2d-4e8f-a6c0-9d1b3e5f7a2c";
const COMPANY_B = "co_8a4b0d2f-6c3e-4f9a-b7d1-0e2c4f6a8b3d";
const COMPANY_C = "co_9b5c1e3a-7d4f-4a0b-c8e2-1f3d5a7b9c4e";
const COMPANY_D = "co_0c6d2f4b-8e5a-4b1c-d9f3-2a4e6b8c0d5f";
const HANDOVER = "mfho_2a4c6e80-1b3d-4f5a-9c7e-0d2f4b6a8c1e";

type Row = Record<string, unknown>;
const activeRow: Row = { id: ACTIVE, companyId: COMPANY_A, companyName: "Acme Robotics", mode: "A", status: "ACTIVE", trialExpiresAt: "2026-12-15T00:00:00.000Z" };
const endedRow: Row = { id: ENDED, companyId: COMPANY_B, companyName: "Birch Analytics", mode: "B", status: "TERMINATED", trialExpiresAt: null };
const lapsedRow: Row = { id: LAPSED, companyId: COMPANY_C, companyName: "Cedar Health", mode: "A", status: "LAPSED", trialExpiresAt: "2026-06-01T00:00:00.000Z" };
const namelessRow: Row = { id: NAMELESS, companyId: COMPANY_D, companyName: null, mode: "B", status: "HANDED_OVER", trialExpiresAt: null };

/* ── The transport ─────────────────────────────────────────────────────────── */

type Reply = { status: number; body: unknown };
type Answer = Reply | ((sent: unknown) => Reply | Promise<Reply>);
const ok = (body: unknown): Reply => ({ status: 200, body });
const refused = (status: number, code: string, message?: string): Reply =>
  ({ status, body: message === undefined ? { error: code } : { error: code, message } });

const CAPABILITY = `GET /api/admin/mfcrm/capability/${PARTNER}`;
const ENGAGEMENTS = `GET /api/admin/mfcrm/engagements/${PARTNER}`;
const HANDOVERS = `GET /api/admin/mfcrm/handovers/${PARTNER}`;
const endOf = (id: string) => `POST /api/admin/mfcrm/engagements/${PARTNER}/${id}/end`;
const reopenOf = (id: string) => `POST /api/admin/mfcrm/engagements/${PARTNER}/${id}/reopen`;
const PATCH_CAPABILITY = `PATCH /api/admin/mfcrm/capability/${PARTNER}`;

let table: Record<string, Answer> = {};
let calls: Array<{ key: string; body: unknown }> = [];
let rows: Row[] = [];
let guidanceMode: "unavailable" | "never" | "approved" = "unavailable";
let guidanceUrls: string[] = [];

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
    [HANDOVERS]: ok({ handovers: [] }),
  };
}

beforeEach(() => {
  toastMock.mockReset();
  rows = [activeRow, endedRow, lapsedRow, namelessRow];
  table = standardTable();
  calls = [];
  guidanceMode = "unavailable";
  guidanceUrls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: { method?: string; body?: unknown }) => {
    const u = String(url);
    const address = u.split("?")[0];
    const method = (init?.method ?? "GET").toUpperCase();
    const respond = (reply: Reply) => new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "Content-Type": "application/json" } });
    if (address === "/api/guidance") {
      guidanceUrls.push(u);
      if (guidanceMode === "never") return new Promise<Response>(() => undefined);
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
}
const reads = (key: string) => calls.filter((c) => c.key === key).length;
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
function expectNothingOfTheServer(said: Toast, ...never: string[]) {
  const text = `${String(said.title)} ${String(said.description)} ${shown()}`;
  expect(text).not.toMatch(REPLY_CODE);
  for (const n of never) expect(text).not.toContain(n);
}

async function openEnd(id: string) {
  fireEvent.click(screen.getByTestId(`admin-mfcrm-engagement-end-${id}`));
  return screen.findByTestId("admin-mfcrm-end-dialog");
}
async function openReopen(id: string) {
  fireEvent.click(screen.getByTestId(`admin-mfcrm-engagement-reopen-${id}`));
  return screen.findByTestId("admin-mfcrm-reopen-dialog");
}
describe("r97 the administrator's rows of engagements", () => {
  it("a row shows the company's name and the status in words; a row with no name shows the short reference form", async () => {
    await drawn();
    const text = (id: string) => (screen.getByTestId(`admin-mfcrm-engagement-${id}`).querySelector("span")?.textContent ?? "");
    expect(text(ACTIVE)).toBe("Acme Robotics · Mode A · Active");
    expect(text(ENDED)).toBe("Birch Analytics · Mode B · Ended");
    expect(text(LAPSED)).toBe("Cedar Health · Mode A · Lapsed");
    expect(text(NAMELESS)).toBe("Reference 0C6D2F4B-8E5A-4B1C-D9F3-2A4E6B8C0D5F · Mode B · Handed over");
    const section = screen.getByTestId("admin-mfcrm-trials");
    expect(section.firstElementChild?.textContent).toBe("Engagements");
    expect(section.firstElementChild?.textContent).toBe(line("engagements_heading"));
    const list = section.textContent ?? "";
    for (const stored of ["TERMINATED", "LAPSED", "HANDED_OVER", "ACTIVE", COMPANY_A, COMPANY_D, "co_"]) expect(list).not.toContain(stored);
  });

  it("a request waiting for confirmation names the company the same way", async () => {
    table[HANDOVERS] = ok({ handovers: [
      { id: HANDOVER, engagementId: ACTIVE, companyId: COMPANY_A, companyName: "Acme Robotics", direction: "A_TO_B", initiatorParty: "partner", status: "initiated", createdAt: "2026-09-02T12:00:00.000Z", confirmedAt: null },
    ] });
    await drawn();
    const row = await screen.findByTestId(`admin-mfcrm-handover-${HANDOVER}`);
    expect(row.textContent).toContain("Acme Robotics · Mode A → Mode B · initiated by the partner firm");
    expect(row.textContent).not.toContain(COMPANY_A);
  });

  it("Reopen engagement is drawn on every ended row, whatever the engagement's history, and End engagement on every other row; the panel reads no flag for it", async () => {
    rows = [
      activeRow,
      endedRow,
      { ...lapsedRow, id: LAPSED, status: "TERMINATED", reopenAllowedForPartner: false },
      { ...namelessRow, status: "TERMINATED", reopenAllowedForPartner: true },
    ];
    await drawn();
    for (const id of [ENDED, LAPSED, NAMELESS]) {
      expect(screen.getByTestId(`admin-mfcrm-engagement-reopen-${id}`).textContent).toBe("Reopen engagement");
      expect(screen.queryByTestId(`admin-mfcrm-engagement-end-${id}`)).toBeNull();
    }
    expect(screen.getByTestId(`admin-mfcrm-engagement-end-${ACTIVE}`).textContent).toBe("End engagement");
    expect(screen.queryByTestId(`admin-mfcrm-engagement-reopen-${ACTIVE}`)).toBeNull();

    cleanup();
    rows = [activeRow, lapsedRow, namelessRow];
    await drawn();
    for (const id of [ACTIVE, LAPSED, NAMELESS]) {
      expect(screen.getByTestId(`admin-mfcrm-engagement-end-${id}`)).toBeTruthy();
      expect(screen.queryByTestId(`admin-mfcrm-engagement-reopen-${id}`)).toBeNull();
    }
  });
});

describe("r97 the administrator ends and reopens an engagement", () => {
  it("End engagement opens its window with the company's name, posts to the administrator's request and reads the panel's three lists again", async () => {
    table[endOf(ACTIVE)] = () => {
      rows = [{ ...activeRow, status: "TERMINATED", trialExpiresAt: null }, endedRow, lapsedRow, namelessRow];
      return ok({ engagement: { id: ACTIVE, companyId: COMPANY_A, mode: "A", status: "TERMINATED" }, changed: true });
    };
    await drawn();
    const before = { c: reads(CAPABILITY), e: reads(ENGAGEMENTS), h: reads(HANDOVERS) };
    const dialog = await openEnd(ACTIVE);
    expect(screen.getByTestId("admin-mfcrm-end-which").textContent).toBe("Acme Robotics");
    expect(dialog.textContent).toContain("End this engagement?");
    expect(screen.getByTestId("admin-mfcrm-end-does").textContent).toBe(line("end.dialog"));
    expect(screen.getByTestId("admin-mfcrm-end-stays").textContent).toBe(line("end.stays"));
    expect(screen.getByTestId("admin-mfcrm-end-undo").textContent).toBe(line("end.undo"));
    expect(screen.getByTestId("admin-mfcrm-end-confirm").textContent).toBe("End engagement");
    expect(screen.getByTestId("admin-mfcrm-end-confirm").className).toContain("bg-destructive");
    expect(sentTo(endOf(ACTIVE))).toHaveLength(0);

    fireEvent.click(screen.getByTestId("admin-mfcrm-end-confirm"));
    expect(await nextToast()).toEqual({ title: "Engagement ended", description: "The engagement is marked Ended." });
    expect(sentTo(endOf(ACTIVE))).toEqual([{ key: endOf(ACTIVE), body: {} }]);
    await waitFor(() => expect(screen.queryByTestId("admin-mfcrm-end-dialog")).toBeNull());
    await waitFor(() => {
      expect(reads(CAPABILITY)).toBe(before.c + 1);
      expect(reads(ENGAGEMENTS)).toBe(before.e + 1);
      expect(reads(HANDOVERS)).toBe(before.h + 1);
    });
    expect(await screen.findByTestId(`admin-mfcrm-engagement-reopen-${ACTIVE}`)).toBeTruthy();
    expect(screen.getByTestId(`admin-mfcrm-engagement-${ACTIVE}`).textContent).toContain("Acme Robotics · Mode A · Ended");
  });

  it("Reopen engagement opens its window, posts to the administrator's request and reads the three lists again; its confirm button is the standard one, not the red one", async () => {
    table[reopenOf(ENDED)] = () => {
      rows = [activeRow, { ...endedRow, status: "ACTIVE" }, lapsedRow, namelessRow];
      return ok({ engagement: { id: ENDED, companyId: COMPANY_B, mode: "B", status: "ACTIVE" }, changed: true });
    };
    await drawn();
    const before = { c: reads(CAPABILITY), e: reads(ENGAGEMENTS), h: reads(HANDOVERS) };
    const dialog = await openReopen(ENDED);
    expect(screen.getByTestId("admin-mfcrm-reopen-which").textContent).toBe("Birch Analytics");
    expect(dialog.textContent).toContain("Reopen this engagement?");
    expect(screen.getByTestId("admin-mfcrm-reopen-does").textContent).toBe(line("reopen.dialog"));
    expect(screen.getByTestId("admin-mfcrm-reopen-stays").textContent).toBe(line("reopen.stays"));
    expect(screen.getByTestId("admin-mfcrm-reopen-undo").textContent).toBe(line("reopen.undo"));
    const confirm = screen.getByTestId("admin-mfcrm-reopen-confirm");
    expect(confirm.textContent).toBe("Reopen engagement");
    expect(confirm.className).toContain("bg-primary");
    expect(confirm.className).not.toContain("destructive");

    fireEvent.click(confirm);
    expect(await nextToast()).toEqual({ title: "Engagement reopened", description: "The engagement is active again as Advising (Mode B)." });
    expect(sentTo(reopenOf(ENDED))).toEqual([{ key: reopenOf(ENDED), body: {} }]);
    await waitFor(() => expect(screen.queryByTestId("admin-mfcrm-reopen-dialog")).toBeNull());
    await waitFor(() => {
      expect(reads(CAPABILITY)).toBe(before.c + 1);
      expect(reads(ENGAGEMENTS)).toBe(before.e + 1);
      expect(reads(HANDOVERS)).toBe(before.h + 1);
    });
    expect(await screen.findByTestId(`admin-mfcrm-engagement-end-${ENDED}`)).toBeTruthy();
  });

  it("an end that changed nothing says Already ended; one that was not stored keeps the window open and says Not saved; a stored-write failure says the change could not be confirmed and shows none of the server's message", async () => {
    await drawn();
    table[endOf(ACTIVE)] = ok({ engagement: { id: ACTIVE, status: "TERMINATED", mode: "A" }, changed: false });
    await openEnd(ACTIVE);
    fireEvent.click(screen.getByTestId("admin-mfcrm-end-confirm"));
    expect(await nextToast()).toEqual({ title: "Already ended", description: line("engagement.already_ended") });
    await waitFor(() => expect(screen.queryByTestId("admin-mfcrm-end-dialog")).toBeNull());

    table[endOf(ACTIVE)] = refused(503, "WRITE_NOT_DURABLE", "The change was not stored. Nothing was changed.");
    await openEnd(ACTIVE);
    fireEvent.click(screen.getByTestId("admin-mfcrm-end-confirm"));
    expect(await nextToast()).toEqual({ variant: "destructive", title: "Not saved", description: "Nothing was changed. Please try again." });
    expect(screen.getByTestId("admin-mfcrm-end-dialog")).toBeTruthy();

    table[endOf(ACTIVE)] = refused(500, "STRICT_PERSIST_FAILED", `mf_engagement.${ACTIVE}: 0 of 1 rows`);
    fireEvent.click(screen.getByTestId("admin-mfcrm-end-confirm"));
    const said = await nextToast();
    expect(said).toEqual({ title: "We couldn't confirm the change", description: "Refresh and check before trying again." });
    expectNothingOfTheServer(said, "mf_engagement", "0 of 1 rows");

    table[endOf(ACTIVE)] = refused(404, "ENGAGEMENT_NOT_FOUND");
    await openEnd(ACTIVE);
    fireEvent.click(screen.getByTestId("admin-mfcrm-end-confirm"));
    expect(await nextToast()).toEqual({ title: "Not available", description: line("engagement.unavailable") });
  });

  it("each refusal of a reopen shows the administrator's own line under Not done, the window closes, and no code is shown", async () => {
    const refusals: Array<[Reply, string]> = [
      [refused(409, "REOPEN_COMPANY_NOT_LINKED", "REOPEN_COMPANY_NOT_LINKED"), "refusal_reopen_not_linked"],
      [refused(403, "COMPANY_NOT_REGISTERED", "The company's founder has not completed registration."), "refusal_reopen_not_registered"],
      [refused(409, "REFERRAL_CONVERSION_PENDING"), "refusal_reopen_referral_pending"],
      [refused(409, "REFERRAL_NAMES_ANOTHER_FIRM"), "refusal_reopen_other_referral"],
      [refused(503, "COMPANY_ONBOARDING_UNAVAILABLE"), "refusal_reopen_unavailable"],
    ];
    await drawn();
    for (const [reply, key] of refusals) {
      table[reopenOf(ENDED)] = reply;
      await openReopen(ENDED);
      fireEvent.click(screen.getByTestId("admin-mfcrm-reopen-confirm"));
      const said = await nextToast();
      expect(said).toEqual({ title: "Not done", description: line(key) });
      expect(said.description).not.toBe("The engagement is active again as Advising (Mode B).");
      expectNothingOfTheServer(said);
      await waitFor(() => expect(screen.queryByTestId("admin-mfcrm-reopen-dialog")).toBeNull());
    }
    expect(line("refusal_reopen_not_linked")).toBe(
      "This partner has no active sourcing record for this company, so the engagement cannot be made active again. Nothing was changed. The sourcing record is the company's entry under Attributed companies. Add it with Attribute under Lifecycle & attributions on this page, then try again.",
    );
  });

  it("a reopen answered 200 with nothing changed shows the Already active sentence and not the success sentence", async () => {
    table[reopenOf(ENDED)] = ok({ engagement: { id: ENDED, status: "ACTIVE", mode: "A" }, changed: false });
    await drawn();
    await openReopen(ENDED);
    fireEvent.click(screen.getByTestId("admin-mfcrm-reopen-confirm"));
    const said = await nextToast();
    expect(said.description).toBe("This engagement was already active, so nothing was changed. Refresh the page to see the current list.");
    expect(said.description).toBe(line("refusal_reopen_already_active"));
    expect(said.title).not.toBe("Engagement reopened");
    expect(String(said.description)).not.toContain("active again as Advising");
    await waitFor(() => expect(screen.queryByTestId("admin-mfcrm-reopen-dialog")).toBeNull());
  });
});

describe("r97 the line on the two modes", () => {
  it("is drawn directly after the opening paragraph, with the bundled words while the reader loads and while it is unavailable", async () => {
    guidanceMode = "never";
    await drawn();
    const modes = screen.getByTestId("admin-mfcrm-modes");
    expect(modes.textContent).toBe("Mode A: the partner acts for the founder. Mode B: the partner advises; the founder acts.");
    expect(modes.textContent).toBe(line("modes"));
    const opening = modes.previousElementSibling as HTMLElement;
    expect(opening.tagName).toBe("P");
    expect(opening.textContent).toContain("This profile is the prerequisite the partner's Managed Founders page reports.");
    expect(guidanceUrls.length).toBeGreaterThan(0);
    for (const u of guidanceUrls) expect(new URL(u, "http://localhost").searchParams.get("audience")).toBe("admin");

    cleanup();
    guidanceMode = "unavailable";
    await drawn();
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.getByTestId("admin-mfcrm-modes").textContent).toBe(line("modes"));
  });

  it("shows an approved record's words when one is served", async () => {
    guidanceMode = "approved";
    await drawn();
    await waitFor(() => expect(screen.getByTestId("admin-mfcrm-modes").textContent).toBe(recordBody(`${M}modes`)));
  });
});

describe("r97 a stored-write failure on the administrator's panel", () => {
  const GENERAL = "Something went wrong on our side. Please try again.";

  it("on a capability save: the general sentence is shown and the server's message is not; a refusal with a sentence of its own, at any other status, is shown as before", async () => {
    table[PATCH_CAPABILITY] = refused(500, "STRICT_PERSIST_FAILED", `mf_partner_capability.${PARTNER}: 0 of 1 rows`);
    await drawn();
    fireEvent.click(screen.getByTestId("admin-mfcrm-flag-delegatedAgency"));
    let said = await nextToast();
    expect(said).toEqual({ variant: "destructive", title: "Could not update the capability profile", description: GENERAL });
    expectNothingOfTheServer(said, "mf_partner_capability", PARTNER, "0 of 1 rows");
    expect(sentTo(PATCH_CAPABILITY)).toEqual([{ key: PATCH_CAPABILITY, body: { delegatedAgency: false } }]);

    /* Only status 500 is changed: a 409 with a sentence still shows that sentence. */
    table[PATCH_CAPABILITY] = refused(409, "CAPABILITY_CHANGE_BLOCKED", "Two engagements are in Mode A, so delegated agency cannot be turned off.");
    await waitFor(() => expect((screen.getByTestId("admin-mfcrm-flag-delegatedAgency") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("admin-mfcrm-flag-delegatedAgency"));
    said = await nextToast();
    expect(said).toEqual({
      variant: "destructive", title: "Could not update the capability profile",
      description: "Two engagements are in Mode A, so delegated agency cannot be turned off.",
    });
  });
});
