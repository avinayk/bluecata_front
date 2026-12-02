/**
 * Release 26.97.0 · the administrator's list of a partner's attributed companies: the line on what Revoke also
 * ends, and the warning when a withdrawal could not confirm that the partner's engagement has ended.
 *
 * The panel is mounted alone on a new query client. Every request goes through the real `apiRequest`, with `fetch`
 * answering from the fixtures; nothing is asked of a live server. The text read is answered 503 unless a case
 * serves approved records, so the panel shows the bundled words. No case compares two readings of the clock.
 */
import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PartnerLifecyclePanel } from "../PartnerLifecyclePanel";
import { ADMIN_WAVE_G_SEED } from "@/lib/adminCopy.waveG.generated";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;

const toastMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }), toast: toastMock }));

/* ── The records ───────────────────────────────────────────────────────────── */

const PARTNER = "ac_consortium_partner_3b7e91c20d4f";
/* Ids of the stored length: a company is `co_` and 36 characters, an engagement `mfeng_` and 36. */
const A = "co_7f3a9c1e-5b2d-4e8f-a6c0-9d1b3e5f7a2c";
const B = "co_8a4b0d2f-6c3e-4f9a-b7d1-0e2c4f6a8b3d";
const C = "co_9b5c1e3a-7d4f-4a0b-c8e2-1f3d5a7b9c4e";
const OTHER = "co_0c6d2f4b-8e5a-4b1c-d9f3-2a4e6b8c0d5f";
const NAMES: Record<string, string> = { [A]: "Acme Robotics", [B]: "Birch Analytics", [C]: "Cedar Health" };

type Attribution = { companyId: string; companyName: string | null; attributionSource: string; notes: string | null; attributedAt: string | null; revokedAt: string | null };
const live = (companyId: string): Attribution =>
  ({ companyId, companyName: NAMES[companyId] ?? null, attributionSource: "admin_manual", notes: null, attributedAt: "2026-08-01T00:00:00.000Z", revokedAt: null });
const withdrawn = (companyId: string): Attribution => ({ ...live(companyId), revokedAt: "2026-09-01T00:00:00.000Z" });
type EngagementRow = { id: string; companyId: string; status: string };
const engagementOf = (companyId: string, status: string): EngagementRow =>
  ({ id: `mfeng_${companyId.slice(3)}`, companyId, status });

const NOTE = "admin.partner.managed_founders.withdraw_note";
const WARNING = "admin.partner.managed_founders.withdraw_unconfirmed";
const NOTE_WORDS = ADMIN_WAVE_G_SEED[NOTE].body;
const WARNING_WORDS = ADMIN_WAVE_G_SEED[WARNING].body;
const ENGAGEMENT_KEY = ["/api/admin/mfcrm/engagements", PARTNER];

/* ── The transport ─────────────────────────────────────────────────────────── */

type Reply = { status: number; body: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
const respond = (reply: Reply) => new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "Content-Type": "application/json" } });

let attributions: Attribution[] = [];
/** The reply to a withdrawal, per company. A case sets it before pressing Revoke. */
let withdrawal: Record<string, Reply> = {};
let withdrawals: string[] = [];
/** How the engagement list answers: rows, a failure, or never. */
let engagementList: { rows: EngagementRow[] } | { failure: Reply } | "never" = { rows: [] };
let engagementReads = 0;
let guidanceMode: "unavailable" | "approved" = "unavailable";
let guidanceKeys: string[] = [];
let client: QueryClient;
let confirmSpy: MockInstance<typeof window.confirm>;

beforeEach(() => {
  toastMock.mockReset();
  attributions = [live(A), withdrawn(B)];
  withdrawal = {};
  withdrawals = [];
  engagementList = { rows: [] };
  engagementReads = 0;
  guidanceMode = "unavailable";
  guidanceKeys = [];
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: { method?: string }) => {
    const u = String(url);
    const address = u.split("?")[0];
    const method = (init?.method ?? "GET").toUpperCase();
    if (address === "/api/guidance") {
      const keys = (new URL(u, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
      guidanceKeys.push(...keys);
      if (guidanceMode === "unavailable") return respond({ status: 503, body: { ok: false } });
      const records: Record<string, unknown> = {};
      for (const k of keys) records[k] = { title: `Record title of ${k};`, body: `Record body of ${k};`, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
      return respond(ok({ ok: true, records, missing: [] }));
    }
    if (method === "GET" && address === `/api/admin/partners/${PARTNER}/attributions`) return respond(ok({ ok: true, attributions }));
    if (method === "DELETE" && address.startsWith(`/api/admin/partners/${PARTNER}/attributions/`)) {
      const companyId = decodeURIComponent(address.slice(`/api/admin/partners/${PARTNER}/attributions/`.length));
      withdrawals.push(companyId);
      return respond(withdrawal[companyId] ?? { status: 599, body: { error: "NOT_ROUTED_IN_THIS_TEST" } });
    }
    if (method === "GET" && address === `/api/admin/mfcrm/engagements/${PARTNER}`) {
      engagementReads += 1;
      if (engagementList === "never") return new Promise<Response>(() => undefined);
      if ("failure" in engagementList) return respond(engagementList.failure);
      return respond(ok({ engagements: engagementList.rows }));
    }
    if (address === "/api/admin/partner-tiers") return respond(ok({ ok: true, tiers: [{ slug: "builder", label: "Builder", state: "active" }] }));
    if (address === `/api/admin/partners/${PARTNER}/seat-report`) return respond(ok({ ok: true, activeSeats: 2, seatLimit: 5, seatLimitDisplay: "5", pendingInvites: 0 }));
    return respond({ status: 599, body: { error: "NOT_ROUTED_IN_THIS_TEST" } });
  }));
});
afterEach(() => {
  cleanup();
  client.clear();
  confirmSpy.mockRestore();
  vi.unstubAllGlobals();
});

function draw() {
  return render(
    <QueryClientProvider client={client}>
      <PartnerLifecyclePanel partnerId={PARTNER} status="active" tier="builder" />
    </QueryClientProvider>,
  );
}
async function drawn() {
  draw();
  await screen.findByTestId("attributions-list");
}
async function settled() {
  await new Promise((r) => setTimeout(r, 40));
}
const block = (companyId: string) => screen.queryByTestId(`admin-attribution-withdraw-unconfirmed-${companyId}`);
/** Presses Revoke on a company's row and waits for the withdrawal to be answered. */
async function revoke(companyId: string) {
  const sentBefore = withdrawals.length;
  toastMock.mockReset();
  await waitFor(() => expect((screen.getByTestId(`attribution-remove-${companyId}`) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByTestId(`attribution-remove-${companyId}`));
  await waitFor(() => expect(withdrawals.length).toBe(sentBefore + 1));
  await waitFor(() => expect(toastMock).toHaveBeenCalled());
}
const unconfirmed = ok({ ok: true, revoked: true, engagement: "unconfirmed" });
const clear = ok({ ok: true, revoked: true, engagement: "clear" });

describe("r97 the line on what Revoke also ends", () => {
  it("with one live and one withdrawn sourcing record the line is drawn once, directly above the list, with the bundled words while guidance is unavailable", async () => {
    await drawn();
    await settled();
    const notes = screen.getAllByTestId("admin-attribution-withdraw-note");
    expect(notes).toHaveLength(1);
    expect(notes[0].textContent).toBe(
      "Revoke withdraws the partner's sourcing record for a company, which is its entry in this list. Capavate then also tries to end the partner's Managed Founders engagement with that company, if one has not already ended. Managed-founder capability on this page shows whether it ended.",
    );
    expect(notes[0].textContent).toBe(NOTE_WORDS);
    expect(notes[0].nextElementSibling).toBe(screen.getByTestId("attributions-list"));
    expect(screen.queryByTestId("admin-attribution-withdraw-unconfirmed")).toBeNull();
    expect(Array.from(new Set(guidanceKeys)).sort()).toEqual([NOTE, WARNING]);
    /* The engagement list is not read while there is no warning. */
    expect(engagementReads).toBe(0);
  });

  it("with an approved record the line shows the record's words", async () => {
    guidanceMode = "approved";
    await drawn();
    await waitFor(() => expect(screen.getByTestId("admin-attribution-withdraw-note").textContent).toBe(`Record body of ${NOTE};`));
  });

  it("with no row, or with withdrawn rows only, the line is not drawn", async () => {
    attributions = [];
    draw();
    await screen.findByTestId("attributions-empty");
    expect(screen.queryByTestId("admin-attribution-withdraw-note")).toBeNull();

    cleanup();
    client.clear();
    attributions = [withdrawn(A), withdrawn(B)];
    await drawn();
    await settled();
    expect(screen.queryByTestId("admin-attribution-withdraw-note")).toBeNull();
    expect(screen.queryByTestId(`attribution-remove-${A}`)).toBeNull();
  });
});

describe("r97 a withdrawal and the engagement it ends", () => {
  it("Revoke still asks the browser's own question in the same words; declined, nothing is sent; confirmed, the capability panel's engagement list is marked to be read again", async () => {
    client.setQueryData(ENGAGEMENT_KEY, { engagements: [engagementOf(A, "ACTIVE")] });
    withdrawal[A] = clear;
    await drawn();
    confirmSpy.mockReturnValue(false);
    fireEvent.click(screen.getByTestId(`attribution-remove-${A}`));
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(confirmSpy).toHaveBeenLastCalledWith("Revoke the attribution of Acme Robotics?");
    await settled();
    expect(withdrawals).toEqual([]);
    expect(client.getQueryState(ENGAGEMENT_KEY)?.isInvalidated).toBe(false);

    confirmSpy.mockReturnValue(true);
    await revoke(A);
    expect(confirmSpy).toHaveBeenLastCalledWith("Revoke the attribution of Acme Robotics?");
    expect(withdrawals).toEqual([A]);
    expect(toastMock.mock.calls[toastMock.mock.calls.length - 1][0]).toEqual({ title: "Attribution revoked" });
    expect(client.getQueryState(ENGAGEMENT_KEY)?.isInvalidated).toBe(true);
    /* The engagement is on record as ended: no warning is drawn. */
    expect(screen.queryByTestId("admin-attribution-withdraw-unconfirmed")).toBeNull();
  });

  it("a reply that says unconfirmed draws one block above the list with the company's name and, under it, the bundled words; it stays after the list is read again and holds that company's engagement as active. A reply that says clear draws no block", async () => {
    attributions = [live(A), live(B)];
    withdrawal[A] = unconfirmed;
    withdrawal[B] = clear;
    engagementList = { rows: [engagementOf(A, "ACTIVE")] };
    await drawn();
    await revoke(A);
    const el = await screen.findByTestId(`admin-attribution-withdraw-unconfirmed-${A}`);
    const paragraphs = Array.from(el.querySelectorAll("p"));
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0].textContent).toBe("Acme Robotics");
    expect(paragraphs[1].textContent).toBe(WARNING_WORDS);
    expect(paragraphs[1].textContent).toContain("Capavate could not confirm that the partner's Managed Founders engagement with that company has ended.");
    expect(screen.getByTestId("admin-attribution-withdraw-unconfirmed").children).toHaveLength(1);
    expect(screen.getByTestId("admin-attribution-withdraw-unconfirmed").compareDocumentPosition(screen.getByTestId("attributions-list")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    /* The list is read once the warning is there, succeeds, and still holds the engagement as active. */
    await waitFor(() => expect(engagementReads).toBeGreaterThan(0));
    await waitFor(() => expect(client.getQueryState(ENGAGEMENT_KEY)?.status).toBe("success"));
    await settled();
    expect(block(A)).not.toBeNull();

    await revoke(B);
    await settled();
    expect(block(B)).toBeNull();
    expect(block(A)).not.toBeNull();
    expect(el.textContent).not.toContain(A);
  });

  it("a reply with no word on the engagement draws the block, as for unconfirmed", async () => {
    withdrawal[A] = ok({ ok: true, revoked: true });
    await drawn();
    await revoke(A);
    const el = await screen.findByTestId(`admin-attribution-withdraw-unconfirmed-${A}`);
    expect(el.querySelectorAll("p")[0].textContent).toBe("Acme Robotics");
    expect(el.querySelectorAll("p")[1].textContent).toBe(WARNING_WORDS);
  });

  it("two withdrawals for two companies, both not confirmed: two blocks, each with its own company's name; a later withdrawal for a third company that answers clear removes neither", async () => {
    attributions = [live(A), live(B), live(C)];
    withdrawal[A] = unconfirmed;
    withdrawal[B] = unconfirmed;
    withdrawal[C] = clear;
    engagementList = "never";
    await drawn();
    await revoke(A);
    await revoke(B);
    await waitFor(() => expect(block(B)).not.toBeNull());
    expect(screen.getByTestId("admin-attribution-withdraw-unconfirmed").children).toHaveLength(2);
    expect(block(A)?.querySelector("p")?.textContent).toBe("Acme Robotics");
    expect(block(B)?.querySelector("p")?.textContent).toBe("Birch Analytics");

    await revoke(C);
    await settled();
    expect(block(A)).not.toBeNull();
    expect(block(B)).not.toBeNull();
    expect(block(C)).toBeNull();
    expect(withdrawals).toEqual([A, B, C]);
  });

  it("when the last live sourcing record is withdrawn and the reply is not clear, the line on Revoke is no longer drawn, because no row has a Revoke button, and the block is still drawn", async () => {
    attributions = [live(A), withdrawn(B)];
    withdrawal[A] = unconfirmed;
    engagementList = "never";
    await drawn();
    expect(screen.getByTestId("admin-attribution-withdraw-note")).toBeTruthy();
    /* The list, read again after the withdrawal, holds the record as withdrawn. */
    fireEvent.click(screen.getByTestId(`attribution-remove-${A}`));
    attributions = [withdrawn(A), withdrawn(B)];
    await waitFor(() => expect(block(A)).not.toBeNull());
    await waitFor(() => expect(screen.queryByTestId(`attribution-remove-${A}`)).toBeNull());
    expect(screen.queryByTestId("admin-attribution-withdraw-note")).toBeNull();
    expect(block(A)?.querySelector("p")?.textContent).toBe("Acme Robotics");
    expect(block(A)?.querySelectorAll("p")[1].textContent).toBe(WARNING_WORDS);
  });
});

describe("r97 when the engagement list takes a warning away", () => {
  it("a fresh empty list does not: the list is read after the warning, succeeds and is empty, and the block stays", async () => {
    withdrawal[A] = unconfirmed;
    engagementList = { rows: [] };
    await drawn();
    await revoke(A);
    await waitFor(() => expect(block(A)).not.toBeNull());
    await waitFor(() => expect(engagementReads).toBeGreaterThan(0));
    await waitFor(() => expect(client.getQueryState(ENGAGEMENT_KEY)?.status).toBe("success"));
    await settled();
    expect(client.getQueryData(ENGAGEMENT_KEY)).toEqual({ engagements: [] });
    expect(block(A)).not.toBeNull();
  });

  it("a list that lacks just that company does not: with blocks for two companies, a list that holds the second's engagement as active, another company's as ended and no row of the first leaves both blocks", async () => {
    attributions = [live(A), live(B)];
    withdrawal[A] = unconfirmed;
    withdrawal[B] = unconfirmed;
    engagementList = { rows: [engagementOf(B, "ACTIVE"), engagementOf(OTHER, "TERMINATED")] };
    await drawn();
    await revoke(A);
    await revoke(B);
    await waitFor(() => expect(block(B)).not.toBeNull());
    await waitFor(() => expect(client.getQueryState(ENGAGEMENT_KEY)?.status).toBe("success"));
    await waitFor(() => expect(client.getQueryState(ENGAGEMENT_KEY)?.fetchStatus).toBe("idle"));
    await settled();
    expect(block(A)).not.toBeNull();
    expect(block(B)).not.toBeNull();
  });

  it("a list that holds that company's engagement as ended, read after the warning, does: the first company's block goes and the second's, whose engagement is active, stays", async () => {
    attributions = [live(A), live(B)];
    withdrawal[A] = unconfirmed;
    withdrawal[B] = unconfirmed;
    /* The panel is alone on a new query client, so the list was never read before the warnings. */
    expect(client.getQueryState(ENGAGEMENT_KEY)).toBeUndefined();
    engagementList = "never";
    await drawn();
    await revoke(A);
    await revoke(B);
    await waitFor(() => expect(block(B)).not.toBeNull());
    expect(block(A)).not.toBeNull();

    engagementList = { rows: [engagementOf(A, "TERMINATED"), engagementOf(B, "ACTIVE")] };
    await client.cancelQueries({ queryKey: ENGAGEMENT_KEY });
    await client.refetchQueries({ queryKey: ENGAGEMENT_KEY });
    await waitFor(() => expect(block(A)).toBeNull());
    expect(block(B)).not.toBeNull();
    expect(block(B)?.querySelector("p")?.textContent).toBe("Birch Analytics");
  });

  it("a list that is not newer than the warning does not: a list put in the cache before the withdrawal, holding the engagement as ended, clears nothing while the read is unanswered, and nothing when the read fails", async () => {
    for (const answer of ["never", { failure: { status: 500, body: { error: "INTERNAL" } } }] as const) {
      cleanup();
      client.clear();
      toastMock.mockReset();
      withdrawals = [];
      attributions = [live(A), withdrawn(B)];
      withdrawal[A] = unconfirmed;
      engagementList = answer;
      engagementReads = 0;
      client.setQueryData(ENGAGEMENT_KEY, { engagements: [engagementOf(A, "TERMINATED")] }, { updatedAt: 1000 });
      expect(client.getQueryState(ENGAGEMENT_KEY)?.dataUpdatedAt).toBe(1000);
      await drawn();
      await revoke(A);
      await waitFor(() => expect(block(A)).not.toBeNull());
      await waitFor(() => expect(engagementReads).toBeGreaterThan(0));
      if (answer !== "never") await waitFor(() => expect(client.getQueryState(ENGAGEMENT_KEY)?.status).toBe("error"));
      await settled();
      expect(client.getQueryState(ENGAGEMENT_KEY)?.dataUpdatedAt).toBe(1000);
      expect(client.getQueryData(ENGAGEMENT_KEY)).toEqual({ engagements: [engagementOf(A, "TERMINATED")] });
      expect(block(A)).not.toBeNull();
    }
  });

  it("a later withdrawal for the same company that answers clear removes that company's block and no other; a second withdrawal that is refused as not found removes nothing", async () => {
    attributions = [live(A), live(B)];
    withdrawal[A] = unconfirmed;
    withdrawal[B] = unconfirmed;
    engagementList = "never";
    await drawn();
    await revoke(A);
    await revoke(B);
    await waitFor(() => expect(block(B)).not.toBeNull());
    expect(block(A)).not.toBeNull();

    /* The rows are still offered with Revoke, as after the company was attributed again. */
    withdrawal[B] = { status: 404, body: { error: "ATTRIBUTION_NOT_FOUND" } };
    await revoke(B);
    expect(toastMock.mock.calls[toastMock.mock.calls.length - 1][0]).toMatchObject({ variant: "destructive", title: "Could not revoke" });
    await settled();
    expect(block(A)).not.toBeNull();
    expect(block(B)).not.toBeNull();

    withdrawal[A] = clear;
    await revoke(A);
    await waitFor(() => expect(block(A)).toBeNull());
    expect(block(B)).not.toBeNull();
    expect(withdrawals).toEqual([A, B, B, A]);
  });
});
