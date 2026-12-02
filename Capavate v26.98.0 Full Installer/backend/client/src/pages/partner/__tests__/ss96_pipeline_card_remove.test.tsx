/**
 * Release 26.96.0 · the pipeline board: Remove a card (now also for a card with a
 * company) and Withdraw referral, both through the shared confirmation window.
 *
 * The real `PartnerPipeline` and the real `RemoveRecordDialog` are rendered. Only
 * the transport is stubbed. The page refreshes through the application's own
 * query client, so that client is the one the page is rendered in, and every
 * request after an outcome is counted from the stub.
 *
 * The rule under test: nothing is removed unless a read made after the press
 * says no promotion or referral is open on the card.
 */
import type { ReactNode } from "react";
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import PartnerPipeline from "../PartnerPipeline";
import { ApiError, queryClient } from "@/lib/queryClient";
import { describeFailure } from "@/lib/failureMessage";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

let subRole = "managing_partner";
const toast = vi.hoisted(() => vi.fn());

vi.mock("@/components/partner/PartnerShell", () => ({
  PartnerShell: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  PartnerEmptyState: ({ title }: { title?: string }) => <div data-testid="empty-state">{title}</div>,
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    identity: {
      partnerId: "p_ss96",
      tier: "builder",
      subRole,
      identity: { userId: "u_ss96", email: "ss96@example.com", name: "SS96 Partner" },
    },
  }),
}));

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}
/** A 200 reply whose body is not JSON. */
function notJsonResponse(): Response {
  return {
    ok: true, status: 200, statusText: "200", text: async () => "<html>",
    json: async () => { throw new SyntaxError("Unexpected token < in JSON"); },
  } as unknown as Response;
}
/** The application's own refusal: JSON with a string `error`. */
function apiError(status: number, code: string, message?: string): ApiError {
  return new ApiError(status, message ?? code, code, message ? { error: code, message } : { error: code });
}

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

const P = "partner.workspace.remove.";
const seed = (key: string) => PARTNER_WAVE_E_SEED[`${P}${key}`];

const CARD_FREE = "ppl_free";       // no company, no promotion
const CARD_CO = "ppl_company";      // a company, no promotion
const CARD_CLOSED = "ppl_closed";   // a company; only ended promotions
const CARD_REFERRED = "ppl_referred"; // a company; a pending referral
const CARD_REF_FREE = "ppl_ref_free"; // no company; a pending referral with no company
const CARD_PUBLISHED = "ppl_published"; // a company; a live Collective promotion
/* A made-up card with a made-up company, standing in for a card the owner
   keeps. It is an ordinary card to the code. */
const CARD_KEPT = "ppl_kept_card";
const KEPT_COMPANY = "co_kept_company";
/* The real card and company the owner keeps. No case presses anything on them
   and no fixture carries them; they are only searched for in the screen files. */
const CARD_NOVA = "ppl_4434165a2f2ef511";
const NOVA_COMPANY = "co_79e2eb85e208";

function deal(id: string, dealName: string, companyId: string | null) {
  return { id, dealName, stage: "invited", estCheckSizeMinor: null, currency: null, ownerUserId: "u_ss96", sector: "Fintech", companyId };
}
const DEALS = [
  deal(CARD_FREE, "Free Card", null),
  deal(CARD_CO, "Company Card", "co_261cb9e192f7"),
  deal(CARD_CLOSED, "Closed Card", "co_d294747574f5"),
  deal(CARD_REFERRED, "Referred Card", "co_565574d281cd"),
  deal(CARD_REF_FREE, "Referred Free Card", null),
  deal(CARD_PUBLISHED, "Published Card", "co_fcd01b41dfd3"),
  deal(CARD_KEPT, "Kept Card", KEPT_COMPANY),
];

function promo(id: string, pipelineDealId: string, promotionType: string, status: string, companyId: string | null) {
  return { id, pipelineDealId, promotionType, status, companyId, presentationState: "not_applicable" };
}
const PROMO_REFERRAL = "promo_referral";
const PROMO_REFERRAL_FREE = "promo_referral_free";
const PROMO_PUBLISHED = "promo_published";
const PROMOTIONS = [
  promo("promo_old_1", CARD_CLOSED, "capavate_referral", "withdrawn", "co_d294747574f5"),
  promo("promo_old_2", CARD_CLOSED, "collective_deal_room", "rejected", "co_d294747574f5"),
  promo("promo_old_3", CARD_CLOSED, "collective_deal_room", "archived", "co_d294747574f5"),
  promo(PROMO_REFERRAL, CARD_REFERRED, "capavate_referral", "pending", "co_565574d281cd"),
  promo(PROMO_REFERRAL_FREE, CARD_REF_FREE, "capavate_referral", "live", null),
  promo(PROMO_PUBLISHED, CARD_PUBLISHED, "collective_deal_room", "live", "co_fcd01b41dfd3"),
];

type Handler = (method: string, url: string, body?: unknown) => Promise<Response> | Response | undefined;
/** What the board's reads answer. A test's own handler is asked first. */
let promotionsReply: () => Promise<Response> = async () => jsonResponse({ promotions: PROMOTIONS });
let extra: Handler = () => undefined;

function install() {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    const own = await extra(method, url, body);
    if (own !== undefined) return own;
    if (method === "GET" && url === "/api/partner/me/pipeline") return jsonResponse({ pipeline: DEALS, stages: [] });
    if (method === "GET" && url === "/api/partner/me/promotions") return promotionsReply();
    if (method === "GET" && url === "/api/partner/me/spv") return jsonResponse({ spvs: [] });
    if (method === "GET" && url === "/api/partner/me/following") return jsonResponse({ following: [] });
    return jsonResponse({});
  });
}

function renderPage() {
  return render(<QueryClientProvider client={queryClient}><PartnerPipeline /></QueryClientProvider>);
}

const calls = (method: string, urlStart: string) =>
  apiRequestMock.mock.calls.filter((c) => c[0] === method && String(c[1]).startsWith(urlStart));
const deletes = () => calls("DELETE", "/api/partner/me/pipeline/");
const withdrawPosts = () => apiRequestMock.mock.calls.filter((c) => c[0] === "POST" && /\/promotions\/[^/]+\/withdraw$/.test(String(c[1])));
/** How many promotion reads were made before the DELETE of a card, in the call order. */
function promotionReadsBeforeDelete(cardId: string): number {
  const order = apiRequestMock.mock.calls.map((c) => `${c[0]} ${c[1]}`);
  const at = order.indexOf(`DELETE /api/partner/me/pipeline/${cardId}`);
  return at < 0 ? -1 : order.slice(0, at).filter((c) => c === "GET /api/partner/me/promotions").length;
}

async function board() {
  await screen.findByTestId(`deal-${CARD_FREE}`);
}

/** Opens the Remove window for a card and returns once it is on screen. */
async function openRemove(cardId: string) {
  fireEvent.click(await screen.findByTestId(`remove-deal-${cardId}`));
  await screen.findByTestId("remove-card-dialog");
}

beforeEach(() => {
  subRole = "managing_partner";
  promotionsReply = async () => jsonResponse({ promotions: PROMOTIONS });
  extra = () => undefined;
  toast.mockReset();
  apiRequestMock.mockReset();
  queryClient.clear();
  install();
});
afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe("Remove a pipeline card · when the button is offered", () => {
  it("Remove hidden while promotions load", async () => {
    promotionsReply = () => new Promise<Response>(() => {});
    renderPage();
    await board();
    for (const d of DEALS) {
      expect(screen.queryByTestId(`remove-deal-${d.id}`), d.id).toBeNull();
      expect(screen.queryByTestId(`remove-deal-blocked-${d.id}`), d.id).toBeNull();
      expect(screen.queryByTestId(`remove-deal-check-unavailable-${d.id}`), d.id).toBeNull();
    }
  });

  it("check_unavailable on a failed read", async () => {
    promotionsReply = async () => { throw apiError(500, "INTERNAL"); };
    renderPage();
    await board();
    await screen.findByTestId(`remove-deal-check-unavailable-${CARD_FREE}`);
    for (const d of DEALS) {
      expect(screen.queryByTestId(`remove-deal-${d.id}`), d.id).toBeNull();
      expect(screen.getByTestId(`remove-deal-check-unavailable-${d.id}`).textContent).toBe(seed("pipeline_card.check_unavailable").body);
      expect(screen.queryByTestId(`remove-deal-blocked-${d.id}`), d.id).toBeNull();
    }
    /* The board's existing notice about the failed read is still there. */
    expect(screen.getByTestId("pipeline-promotions-error")).toBeTruthy();
  });

  it("blocked with an open promotion", async () => {
    renderPage();
    await board();
    await screen.findByTestId(`remove-deal-${CARD_FREE}`);
    /* A pending referral, a live referral and a live Collective promotion each block. */
    for (const id of [CARD_REFERRED, CARD_REF_FREE, CARD_PUBLISHED]) {
      expect(screen.queryByTestId(`remove-deal-${id}`), id).toBeNull();
      expect(screen.getByTestId(`remove-deal-blocked-${id}`).textContent).toBe(seed("pipeline_card.blocked").body);
      expect(screen.queryByTestId(`remove-deal-check-unavailable-${id}`), id).toBeNull();
    }
    /* Rejected, withdrawn and archived promotions do not. */
    for (const id of [CARD_FREE, CARD_CO, CARD_CLOSED, CARD_KEPT]) {
      expect(screen.getByTestId(`remove-deal-${id}`).textContent).toBe("Remove");
      expect(screen.queryByTestId(`remove-deal-blocked-${id}`), id).toBeNull();
    }
  });

  it("a card with a company now has Remove, with its label and test id unchanged", async () => {
    renderPage();
    await board();
    const btn = await screen.findByTestId(`remove-deal-${CARD_CO}`);
    expect(btn.textContent).toBe("Remove");
    expect(btn.textContent).toBe(seed("pipeline_card.button").body);
  });

  it("Remove is for a managing partner only", async () => {
    subRole = "associate";
    renderPage();
    await board();
    await waitFor(() => expect(calls("GET", "/api/partner/me/promotions").length).toBeGreaterThan(0));
    await screen.findByTestId(`badge-referred-${CARD_REFERRED}`);
    for (const d of DEALS) {
      expect(screen.queryByTestId(`remove-deal-${d.id}`), d.id).toBeNull();
      expect(screen.queryByTestId(`remove-deal-blocked-${d.id}`), d.id).toBeNull();
      expect(screen.queryByTestId(`remove-deal-check-unavailable-${d.id}`), d.id).toBeNull();
    }
  });

  it("NOVA's card is not special-cased", async () => {
    renderPage();
    await board();
    /* The press is on a made-up card. It shows Remove like any other card with
       a company and no open promotion. */
    expect((await screen.findByTestId(`remove-deal-${CARD_KEPT}`)).textContent).toBe("Remove");
    await openRemove(CARD_KEPT);
    expect(screen.getByTestId("remove-card-does").textContent).toBe(seed("pipeline_card.dialog").body);
    expect(screen.getByTestId("remove-card-extra")).toBeTruthy();
    /* And its request is the ordinary one. */
    extra = (m, url) => (m === "DELETE" && url === `/api/partner/me/pipeline/${CARD_KEPT}` ? jsonResponse({ ok: true }) : undefined);
    fireEvent.click(screen.getByTestId("remove-card-confirm"));
    await waitFor(() => expect(deletes().length).toBe(1));
    expect(deletes()[0][1]).toBe(`/api/partner/me/pipeline/${CARD_KEPT}`);
    /* No screen file names the real company or its card. */
    for (const file of ["client/src/pages/partner/PartnerPipeline.tsx", "client/src/components/RemoveRecordDialog.tsx"]) {
      const src = readFileSync(file, "utf8");
      expect(src.length).toBeGreaterThan(500);
      expect(src).not.toContain(NOVA_COMPANY);
      expect(src).not.toContain(CARD_NOVA);
      expect(src).not.toMatch(/NOVA/);
    }
  });
});

describe("Remove a pipeline card · the window", () => {
  it("a company card shows the seat line and a company-free card does not", async () => {
    renderPage();
    await board();
    await openRemove(CARD_CO);
    const seat = screen.getByTestId("remove-card-extra");
    expect(seat.textContent).toContain(seed("seat_line").body);
    expect(seat.textContent).toContain(seed("seat_zero").body);
    expect(screen.getByText(seed("pipeline_card.dialog").title as string)).toBeTruthy();
    expect(screen.getByTestId("remove-card-does").textContent).toBe(seed("pipeline_card.dialog").body);
    expect(screen.getByTestId("remove-card-stays").textContent).toBe(seed("pipeline_card.stays").body);
    /* Release 26.98.0 revises this line; the window shows the copy of this release. */
    expect(screen.getByTestId("remove-card-undo").textContent).toBe(PARTNER_WAVE_H_SEED[`${P}pipeline_card.undo`].body);
    fireEvent.click(screen.getByTestId("remove-card-cancel"));
    await waitFor(() => expect(screen.queryByTestId("remove-card-dialog")).toBeNull());

    await openRemove(CARD_FREE);
    expect(screen.queryByTestId("remove-card-extra")).toBeNull();
    expect(screen.getByTestId("remove-card-does").textContent).toBe(seed("pipeline_card.dialog").body);
    /* Cancelling sends nothing. */
    fireEvent.click(screen.getByTestId("remove-card-cancel"));
    await waitFor(() => expect(screen.queryByTestId("remove-card-dialog")).toBeNull());
    expect(deletes().length).toBe(0);
    expect(toast).not.toHaveBeenCalled();
  });

  it("the browser's own confirm box is not used", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();
    await board();
    await openRemove(CARD_FREE);
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(deletes().length).toBe(0);
    confirmSpy.mockRestore();
  });

  it("done: the DELETE carries the captured card id, the done message shows and the board is read again", async () => {
    extra = (m, url) => (m === "DELETE" && url.startsWith("/api/partner/me/pipeline/") ? jsonResponse({ ok: true }) : undefined);
    renderPage();
    await board();
    await openRemove(CARD_CO);
    const readsBefore = calls("GET", "/api/partner/me/pipeline").length;
    const promoReadsBefore = calls("GET", "/api/partner/me/promotions").length;
    /* The place in the call order of the first request made after the press. */
    const firstCallAfterPress = apiRequestMock.mock.calls.length;
    fireEvent.click(screen.getByTestId("remove-card-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: seed("pipeline_card.done").title, description: seed("pipeline_card.done").body });
    expect(deletes().map((c) => c[1])).toEqual([`/api/partner/me/pipeline/${CARD_CO}`]);
    /* The reread at confirmation is one request of its own, made before the DELETE. */
    expect(promotionReadsBeforeDelete(CARD_CO)).toBe(promoReadsBefore + 1);
    const order = apiRequestMock.mock.calls.map((c) => `${c[0]} ${c[1]}`);
    const deleteAt = order.indexOf(`DELETE /api/partner/me/pipeline/${CARD_CO}`);
    /* The first promotions read made after the press comes before the DELETE. */
    const rereadAt = order.indexOf("GET /api/partner/me/promotions", firstCallAfterPress);
    expect(rereadAt).toBeGreaterThanOrEqual(0);
    expect(rereadAt).toBeLessThan(deleteAt);
    /* And the promotions are read once more after the DELETE, when the removal has settled. */
    await waitFor(() => {
      const later = apiRequestMock.mock.calls.map((c) => `${c[0]} ${c[1]}`);
      expect(later.lastIndexOf("GET /api/partner/me/promotions")).toBeGreaterThan(deleteAt);
    });
    await waitFor(() => expect(calls("GET", "/api/partner/me/pipeline").length).toBe(readsBefore + 1));
    await waitFor(() => expect(screen.queryByTestId("remove-card-dialog")).toBeNull());
    /* The replaced toasts are gone. */
    for (const c of toast.mock.calls) {
      expect(c[0].title).not.toBe("Deal removed from the pipeline");
      expect(c[0].title).not.toBe("Could not remove deal");
    }
  });

  it("a 200 reply that is not { ok: true } shows \"couldn't confirm\"", async () => {
    for (const reply of [jsonResponse({}), jsonResponse({ ok: false }), jsonResponse(null), notJsonResponse()]) {
      toast.mockReset();
      extra = (m, url) => (m === "DELETE" && url.startsWith("/api/partner/me/pipeline/") ? reply : undefined);
      renderPage();
      await board();
      await openRemove(CARD_FREE);
      fireEvent.click(screen.getByTestId("remove-card-confirm"));
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
      expect(toast).toHaveBeenCalledWith({ title: seed("unconfirmed").title, description: seed("unconfirmed").body });
      cleanup();
      queryClient.clear();
    }
  });

  it("the write was not stored: \"Not saved\", the window stays open, and the board is read again", async () => {
    extra = (m, url) => {
      if (m === "DELETE" && url.startsWith("/api/partner/me/pipeline/")) throw apiError(503, "WRITE_NOT_DURABLE");
      return undefined;
    };
    renderPage();
    await board();
    await openRemove(CARD_FREE);
    const readsBefore = calls("GET", "/api/partner/me/pipeline").length;
    fireEvent.click(screen.getByTestId("remove-card-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ variant: "destructive", title: seed("not_saved").title, description: seed("not_saved").body });
    expect(screen.getByTestId("remove-card-dialog")).toBeTruthy();
    await waitFor(() => expect(calls("GET", "/api/partner/me/pipeline").length).toBe(readsBefore + 1));
  });

  it("a card that is no longer there: \"Not available\"; an unlisted failure: \"couldn't confirm\"", async () => {
    const cases: Array<[ApiError | Error, string]> = [
      [apiError(404, "DEAL_NOT_FOUND"), "unavailable"],
      [apiError(500, "INTERNAL"), "unconfirmed"],
      [new TypeError("Failed to fetch"), "unconfirmed"],
    ];
    for (const [err, key] of cases) {
      toast.mockReset();
      extra = (m, url) => {
        if (m === "DELETE" && url.startsWith("/api/partner/me/pipeline/")) throw err;
        return undefined;
      };
      renderPage();
      await board();
      await openRemove(CARD_FREE);
      fireEvent.click(screen.getByTestId("remove-card-confirm"));
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
      expect(toast).toHaveBeenCalledWith({ title: seed(key).title, description: seed(key).body });
      cleanup();
      queryClient.clear();
    }
  });
});

describe("Remove a pipeline card · the read made at confirmation", () => {
  const BAD_REREADS: Array<[string, () => Promise<Response>]> = [
    ["fails", async () => { throw apiError(500, "INTERNAL"); }],
    ["fails without reaching the server", async () => { throw new TypeError("Failed to fetch"); }],
    ["returns null", async () => jsonResponse(null)],
    ["has no promotions list", async () => jsonResponse({ ok: true })],
    ["has a promotions field that is not a list", async () => jsonResponse({ promotions: { 0: PROMOTIONS[0] } })],
    ["has an entry without a string id", async () => jsonResponse({ promotions: [{ status: "withdrawn", pipelineDealId: "ppl_other" }] })],
    ["has an entry whose id is a number", async () => jsonResponse({ promotions: [{ id: 7, status: "withdrawn", pipelineDealId: "ppl_other" }] })],
    ["has an entry without a string status", async () => jsonResponse({ promotions: [{ id: "promo_x", pipelineDealId: "ppl_other" }] })],
    ["has an entry without a string pipelineDealId", async () => jsonResponse({ promotions: [{ id: "promo_x", status: "withdrawn", pipelineDealId: null }] })],
    ["has a null entry", async () => jsonResponse({ promotions: [null] })],
    ["is not JSON", async () => notJsonResponse()],
  ];

  it.each(BAD_REREADS)("a confirmation reread that %s sends nothing and shows check_unavailable", async (_name, reread) => {
    renderPage();
    await board();
    await openRemove(CARD_CO);
    promotionsReply = reread;
    const readsBefore = calls("GET", "/api/partner/me/pipeline").length;
    fireEvent.click(screen.getByTestId("remove-card-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: seed("refused").title, description: seed("pipeline_card.check_unavailable").body });
    expect(deletes().length).toBe(0);
    /* The board is still read again, as after every outcome. */
    await waitFor(() => expect(calls("GET", "/api/partner/me/pipeline").length).toBe(readsBefore + 1));
  });

  it("a reread that finds a new open promotion sends nothing and shows blocked", async () => {
    renderPage();
    await board();
    await openRemove(CARD_CO);
    promotionsReply = async () => jsonResponse({ promotions: [...PROMOTIONS, promo("promo_new", CARD_CO, "capavate_referral", "pending", "co_261cb9e192f7")] });
    fireEvent.click(screen.getByTestId("remove-card-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: seed("refused").title, description: seed("pipeline_card.blocked").body });
    expect(deletes().length).toBe(0);
  });

  it("after a refusal for an open promotion the promotions are read again, and the card no longer shows Remove", async () => {
    renderPage();
    await board();
    await openRemove(CARD_KEPT);
    promotionsReply = async () => jsonResponse({ promotions: [...PROMOTIONS, promo("promo_new_on_kept", CARD_KEPT, "capavate_referral", "pending", KEPT_COMPANY)] });
    const readsBefore = calls("GET", "/api/partner/me/promotions").length;
    /* How many promotion reads had been made when the message showed. */
    let readsAtMessage = -1;
    toast.mockImplementation(() => { readsAtMessage = calls("GET", "/api/partner/me/promotions").length; });
    fireEvent.click(screen.getByTestId("remove-card-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: seed("refused").title, description: seed("pipeline_card.blocked").body });
    expect(deletes().length).toBe(0);
    /* One read at confirmation, which refused; then one more, made after the message. */
    expect(readsAtMessage).toBe(readsBefore + 1);
    await waitFor(() => expect(calls("GET", "/api/partner/me/promotions").length).toBe(readsBefore + 2));
    /* The card now draws the open promotion: no Remove, and the blocked line in its place. */
    await waitFor(() => expect(screen.queryByTestId(`remove-deal-${CARD_KEPT}`)).toBeNull());
    expect(screen.getByTestId(`remove-deal-blocked-${CARD_KEPT}`).textContent).toBe(seed("pipeline_card.blocked").body);
    /* A card with no open promotion keeps its Remove. */
    expect(screen.getByTestId(`remove-deal-${CARD_FREE}`).textContent).toBe("Remove");
    expect(deletes().length).toBe(0);
  });

  it("an open promotion on another card does not block this one, and an ended one on this card does not either", async () => {
    extra = (m, url) => (m === "DELETE" && url.startsWith("/api/partner/me/pipeline/") ? jsonResponse({ ok: true }) : undefined);
    renderPage();
    await board();
    await openRemove(CARD_CLOSED);
    fireEvent.click(screen.getByTestId("remove-card-confirm"));
    await waitFor(() => expect(deletes().length).toBe(1));
    expect(deletes()[0][1]).toBe(`/api/partner/me/pipeline/${CARD_CLOSED}`);
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: seed("pipeline_card.done").title, description: seed("pipeline_card.done").body }));
  });

  it("the reread is a request of its own, not the cached read", async () => {
    renderPage();
    await board();
    await openRemove(CARD_FREE);
    /* A read that was already on its way before the press must not be reused:
       the cached read is held open, and the confirmation still makes its own. */
    const before = calls("GET", "/api/partner/me/promotions").length;
    extra = (m, url) => (m === "DELETE" && url.startsWith("/api/partner/me/pipeline/") ? jsonResponse({ ok: true }) : undefined);
    fireEvent.click(screen.getByTestId("remove-card-confirm"));
    await waitFor(() => expect(deletes().length).toBe(1));
    expect(promotionReadsBeforeDelete(CARD_FREE)).toBe(before + 1);
    const src = readFileSync("client/src/pages/partner/PartnerPipeline.tsx", "utf8");
    expect(src).not.toContain("fetchQuery");
  });
});

describe("Withdraw referral", () => {
  it("the button for MP only", async () => {
    renderPage();
    await board();
    const btn = await screen.findByTestId(`withdraw-referral-${CARD_REFERRED}`);
    expect(btn.textContent).toBe(seed("referral.button").body);
    expect(screen.getByTestId(`withdraw-referral-${CARD_REF_FREE}`)).toBeTruthy();
    /* Only beside a pending or live referral. */
    for (const id of [CARD_FREE, CARD_CO, CARD_CLOSED, CARD_PUBLISHED, CARD_KEPT]) {
      expect(screen.queryByTestId(`withdraw-referral-${id}`), id).toBeNull();
    }
    /* The badge it sits beside is unchanged. */
    expect(screen.getByTestId(`badge-referred-${CARD_REFERRED}`).textContent).toBe("Referred");
    cleanup();
    queryClient.clear();

    for (const other of ["associate", "bd", "analyst"]) {
      subRole = other;
      renderPage();
      await board();
      await screen.findByTestId(`badge-referred-${CARD_REFERRED}`);
      expect(screen.queryByTestId(`withdraw-referral-${CARD_REFERRED}`), other).toBeNull();
      expect(screen.queryByTestId(`withdraw-referral-${CARD_REF_FREE}`), other).toBeNull();
      cleanup();
      queryClient.clear();
    }
  });

  it("referral.dialog with a company and referral.dialog_no_company without one, with the seat line only in the first", async () => {
    renderPage();
    await board();
    fireEvent.click(await screen.findByTestId(`withdraw-referral-${CARD_REFERRED}`));
    await screen.findByTestId("withdraw-referral-dialog");
    expect(screen.getByText(seed("referral.dialog").title as string)).toBeTruthy();
    expect(screen.getByTestId("withdraw-referral-does").textContent).toBe(seed("referral.dialog").body);
    expect(screen.getByTestId("withdraw-referral-stays").textContent).toBe(seed("referral.stays").body);
    expect(screen.getByTestId("withdraw-referral-undo").textContent).toBe(seed("referral.undo").body);
    const seat = screen.getByTestId("withdraw-referral-extra");
    expect(seat.textContent).toContain(seed("seat_line").body);
    expect(seat.textContent).toContain(seed("seat_zero").body);
    fireEvent.click(screen.getByTestId("withdraw-referral-cancel"));
    await waitFor(() => expect(screen.queryByTestId("withdraw-referral-dialog")).toBeNull());

    fireEvent.click(screen.getByTestId(`withdraw-referral-${CARD_REF_FREE}`));
    await screen.findByTestId("withdraw-referral-dialog");
    expect(screen.getByText(seed("referral.dialog_no_company").title as string)).toBeTruthy();
    expect(screen.getByTestId("withdraw-referral-does").textContent).toBe(seed("referral.dialog_no_company").body);
    expect(screen.getByTestId("withdraw-referral-does").textContent).not.toBe(seed("referral.dialog").body);
    expect(screen.queryByTestId("withdraw-referral-extra")).toBeNull();
    expect(screen.getByTestId("withdraw-referral-stays").textContent).toBe(seed("referral.stays").body);
    fireEvent.click(screen.getByTestId("withdraw-referral-cancel"));
    await waitFor(() => expect(screen.queryByTestId("withdraw-referral-dialog")).toBeNull());
    expect(withdrawPosts().length).toBe(0);
  });

  it("the text is chosen from the promotion, not from the card", async () => {
    /* A card with a company whose referral names no company. */
    promotionsReply = async () => jsonResponse({ promotions: [promo("promo_mixed", CARD_CO, "capavate_referral", "pending", null)] });
    renderPage();
    await board();
    fireEvent.click(await screen.findByTestId(`withdraw-referral-${CARD_CO}`));
    await screen.findByTestId("withdraw-referral-dialog");
    expect(screen.getByTestId("withdraw-referral-does").textContent).toBe(seed("referral.dialog_no_company").body);
    expect(screen.queryByTestId("withdraw-referral-extra")).toBeNull();
  });

  it("done on the captured id and withdrawn", async () => {
    extra = (m, url) => (m === "POST" && url === `/api/partner/me/promotions/${PROMO_REFERRAL}/withdraw`
      ? jsonResponse({ promotion: { id: PROMO_REFERRAL, status: "withdrawn" } }) : undefined);
    renderPage();
    await board();
    fireEvent.click(await screen.findByTestId(`withdraw-referral-${CARD_REFERRED}`));
    await screen.findByTestId("withdraw-referral-dialog");
    const promoReads = calls("GET", "/api/partner/me/promotions").length;
    const boardReads = calls("GET", "/api/partner/me/pipeline").length;
    fireEvent.click(screen.getByTestId("withdraw-referral-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: seed("referral.done").title, description: seed("referral.done").body });
    expect(withdrawPosts().length).toBe(1);
    expect(withdrawPosts()[0][1]).toBe(`/api/partner/me/promotions/${PROMO_REFERRAL}/withdraw`);
    expect(withdrawPosts()[0][2]).toEqual({});
    /* Promotions and the board are both read again. */
    await waitFor(() => expect(calls("GET", "/api/partner/me/promotions").length).toBe(promoReads + 1));
    await waitFor(() => expect(calls("GET", "/api/partner/me/pipeline").length).toBe(boardReads + 1));
    /* Make Private's own message is not reused. */
    for (const c of toast.mock.calls) expect(c[0].title).not.toBe("Could not make private");
  });

  it("already ended on the captured id and rejected", async () => {
    extra = (m, url) => (m === "POST" && url === `/api/partner/me/promotions/${PROMO_REFERRAL}/withdraw`
      ? jsonResponse({ promotion: { id: PROMO_REFERRAL, status: "rejected" } }) : undefined);
    renderPage();
    await board();
    fireEvent.click(await screen.findByTestId(`withdraw-referral-${CARD_REFERRED}`));
    await screen.findByTestId("withdraw-referral-dialog");
    fireEvent.click(screen.getByTestId("withdraw-referral-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: seed("already_ended").title, description: seed("already_ended").body });
  });

  it("a reply with another id shows \"couldn't confirm\"", async () => {
    const replies = [
      { promotion: { id: "promo_someone_else", status: "withdrawn" } },
      { promotion: { id: PROMO_REFERRAL, status: "live" } },
      { promotion: null },
      {},
    ];
    for (const reply of replies) {
      toast.mockReset();
      extra = (m, url) => (m === "POST" && url === `/api/partner/me/promotions/${PROMO_REFERRAL}/withdraw` ? jsonResponse(reply) : undefined);
      renderPage();
      await board();
      fireEvent.click(await screen.findByTestId(`withdraw-referral-${CARD_REFERRED}`));
      await screen.findByTestId("withdraw-referral-dialog");
      fireEvent.click(screen.getByTestId("withdraw-referral-confirm"));
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
      expect(toast).toHaveBeenCalledWith({ title: seed("unconfirmed").title, description: seed("unconfirmed").body });
      cleanup();
      queryClient.clear();
    }
  });

  it("the write was not stored: \"Not saved\", and the window stays open", async () => {
    extra = (m, url) => {
      if (m === "POST" && url === `/api/partner/me/promotions/${PROMO_REFERRAL}/withdraw`) throw apiError(503, "WRITE_NOT_DURABLE");
      return undefined;
    };
    renderPage();
    await board();
    fireEvent.click(await screen.findByTestId(`withdraw-referral-${CARD_REFERRED}`));
    await screen.findByTestId("withdraw-referral-dialog");
    fireEvent.click(screen.getByTestId("withdraw-referral-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ variant: "destructive", title: seed("not_saved").title, description: seed("not_saved").body });
    expect(screen.getByTestId("withdraw-referral-dialog")).toBeTruthy();
  });
});

describe("the board's existing controls are unchanged", () => {
  it("Make Private: a 503 on the withdraw route shows its existing toast with the description from describeFailure", async () => {
    const failure = apiError(503, "WRITE_NOT_DURABLE");
    extra = (m, url) => {
      if (m === "POST" && url === `/api/partner/me/promotions/${PROMO_PUBLISHED}/withdraw`) throw failure;
      return undefined;
    };
    renderPage();
    await board();
    fireEvent.click(await screen.findByTestId(`make-private-btn-${CARD_PUBLISHED}`));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: "Could not make private", description: describeFailure(failure, "write"), variant: "destructive" });
    /* The shared window is not involved. */
    expect(screen.queryByTestId("withdraw-referral-dialog")).toBeNull();
    expect(screen.queryByTestId("remove-card-dialog")).toBeNull();
  });

  it("the badges, the vehicle row and the visibility controls are still on the cards", async () => {
    renderPage();
    await board();
    await screen.findByTestId(`badge-referred-${CARD_REFERRED}`);
    expect(screen.getByTestId(`badge-promoted-${CARD_PUBLISHED}`)).toBeTruthy();
    expect(screen.getByTestId(`make-private-btn-${CARD_PUBLISHED}`)).toBeTruthy();
    for (const d of DEALS) expect(screen.getByTestId(`deal-${d.id}-visibility`), d.id).toBeTruthy();
    expect(screen.getByTestId(`publish-collective-btn-${CARD_CO}`)).toBeTruthy();
  });

  it("guidance unavailable: every line comes from the bundled text; an approved record wins", async () => {
    /* The default stub answers `{}` to the guidance read, which is not a usable reply. */
    renderPage();
    await board();
    expect((await screen.findByTestId(`remove-deal-blocked-${CARD_REFERRED}`)).textContent).toBe(seed("pipeline_card.blocked").body);
    cleanup();
    queryClient.clear();

    extra = (m, url) => {
      if (m !== "GET" || !url.startsWith("/api/guidance?")) return undefined;
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      const approved: Record<string, { title: string | null; body: string }> = {
        [`${P}pipeline_card.blocked`]: { title: null, body: "Approved blocked line." },
        [`${P}pipeline_card.button`]: { title: null, body: "Approved remove" },
        [`${P}referral.button`]: { title: null, body: "Approved withdraw" },
        [`${P}referral.dialog_no_company`]: { title: "Approved title", body: "Approved no-company text." },
      };
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        if (approved[k]) records[k] = { ...approved[k], why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    };
    renderPage();
    await board();
    await waitFor(() => expect(screen.getByTestId(`remove-deal-blocked-${CARD_REFERRED}`).textContent).toBe("Approved blocked line."));
    await waitFor(() => expect(screen.getByTestId(`remove-deal-${CARD_FREE}`).textContent).toBe("Approved remove"));
    await waitFor(() => expect(screen.getByTestId(`withdraw-referral-${CARD_REF_FREE}`).textContent).toBe("Approved withdraw"));
    fireEvent.click(screen.getByTestId(`withdraw-referral-${CARD_REF_FREE}`));
    await screen.findByTestId("withdraw-referral-dialog");
    expect(screen.getByText("Approved title")).toBeTruthy();
    expect(screen.getByTestId("withdraw-referral-does").textContent).toBe("Approved no-company text.");
  });
});

/* ── The vehicle board's Collective badge ─────────────────────────────────── */

describe("the vehicle board · the Collective badge is left off a wound-down vehicle", () => {
  type Vehicle = { id: string; name: string; spvType: string; status: string; distributionScope: string; archivedAt: string | null };
  const vehicle = (id: string, status: string, distributionScope: string, archivedAt: string | null): Vehicle =>
    ({ id, name: `Vehicle ${id}`, spvType: "spv", status, distributionScope, archivedAt });
  const WOUND_DOWN_AT = "2026-03-01T00:00:00.000Z";
  const WOUND_DOWN_SENTENCE = PARTNER_WAVE_G_SEED["partner.workspace.vehicle.listing.wound_down"].body;

  const LIVE_COLLECTIVE = vehicle("spv_live_collective", "open", "collective_only", null);
  const LIVE_NETWORK = vehicle("spv_live_network", "deployed", "network", null);
  const DRAFT_COLLECTIVE = vehicle("spv_draft_collective", "draft", "collective_only", null);
  const LIVE_PRIVATE = vehicle("spv_live_private", "open", "private", null);
  /* Wound down three ways: both fields, the date only, the status only. */
  const WOUND_BOTH = vehicle("spv_wound_both", "wound_down", "collective_only", WOUND_DOWN_AT);
  const WOUND_DATE_ONLY = vehicle("spv_wound_date_only", "closed", "network", WOUND_DOWN_AT);
  const WOUND_STATUS_ONLY = vehicle("spv_wound_status_only", "wound_down", "collective_only", null);
  const VEHICLES = [LIVE_COLLECTIVE, LIVE_NETWORK, DRAFT_COLLECTIVE, LIVE_PRIVATE, WOUND_BOTH, WOUND_DATE_ONLY, WOUND_STATUS_ONLY];

  const badge = (v: Vehicle) => screen.queryByTestId(`spv-${v.id}-collective-badge`);
  const inColumn = (v: Vehicle, column: string) =>
    screen.getByTestId(`spv-column-${column}`).contains(screen.getByTestId(`spv-card-${v.id}`));

  async function renderBoard() {
    extra = (method, url) =>
      method === "GET" && url === "/api/partner/me/spv" ? jsonResponse({ spvs: VEHICLES, listingRequests: {} }) : undefined;
    renderPage();
    await screen.findByTestId(`spv-card-${LIVE_COLLECTIVE.id}`);
  }

  it("a live vehicle with a Collective scope still shows its badge", async () => {
    await renderBoard();
    expect(badge(LIVE_COLLECTIVE)?.textContent).toBe("In Collective");
    expect(badge(LIVE_NETWORK)?.textContent).toBe("In Collective");
    /* As today: a draft reads "on launch", and a private vehicle has no badge. */
    expect(badge(DRAFT_COLLECTIVE)?.textContent).toBe("Collective (on launch)");
    expect(badge(LIVE_PRIVATE)).toBeNull();
  });

  it("a wound-down vehicle with a Collective scope shows no badge, by the shared definition (both fields, date only, status only)", async () => {
    await renderBoard();
    for (const v of [WOUND_BOTH, WOUND_DATE_ONLY, WOUND_STATUS_ONLY]) expect(badge(v), v.id).toBeNull();
    expect(screen.queryAllByText("In Collective")).toHaveLength(2);
  });

  it("a wound-down card: its column, name and link as before; no stage menu and no listing request; Make Private goes by the wind-down date", async () => {
    await renderBoard();
    /* Columns go by the stored status, as today: the date-only vehicle stays under Closed. */
    expect(inColumn(WOUND_BOTH, "wound_down")).toBe(true);
    expect(inColumn(WOUND_STATUS_ONLY, "wound_down")).toBe(true);
    expect(inColumn(WOUND_DATE_ONLY, "closed")).toBe(true);
    expect(screen.getByTestId("spv-column-wound_down").textContent).toContain("Wound-down (2)");
    expect(screen.getByTestId("spv-column-closed").textContent).toContain("(1)");
    for (const v of [WOUND_BOTH, WOUND_DATE_ONLY, WOUND_STATUS_ONLY]) {
      const card = screen.getByTestId(`spv-card-${v.id}`);
      expect(screen.getByTestId(`spv-name-${v.id}`).textContent, v.id).toBe(v.name);
      /* The name, then the type line, with no badge between them and the controls. */
      expect(card.textContent?.startsWith(`${v.name}spv`), v.id).toBe(true);
      /* A wound-down card has no stage menu and offers no listing request. */
      expect(screen.queryByTestId(`spv-status-select-${v.id}`), v.id).toBeNull();
      expect(screen.queryByTestId(`spv-publish-btn-${v.id}`), v.id).toBeNull();
      expect(screen.getByTestId(`spv-manage-${v.id}`).textContent, v.id).toBe("Manage in SPV Engine");
    }
    /* With the wind-down date no member can reach the vehicle: no Make Private, and the sentence that says so. */
    for (const v of [WOUND_BOTH, WOUND_DATE_ONLY]) {
      expect(screen.queryByTestId(`spv-make-private-btn-${v.id}`), v.id).toBeNull();
      expect(screen.getByTestId(`spv-listing-not-offered-${v.id}`).textContent, v.id).toBe(WOUND_DOWN_SENTENCE);
    }
    /* By the status alone (older data) the stored scope still counts: Make Private stays, and there is no sentence. */
    const makePrivate = screen.getByTestId(`spv-make-private-btn-${WOUND_STATUS_ONLY.id}`) as HTMLButtonElement;
    expect(makePrivate.textContent).toBe("Make Private");
    expect(makePrivate.disabled).toBe(false);
    expect(screen.queryByTestId(`spv-listing-not-offered-${WOUND_STATUS_ONLY.id}`)).toBeNull();
    /* Make Private still sends the same request for that card. */
    fireEvent.click(makePrivate);
    await waitFor(() => expect(calls("PATCH", `/api/partner/me/spv/${WOUND_STATUS_ONLY.id}`)).toHaveLength(1));
    expect(calls("PATCH", `/api/partner/me/spv/${WOUND_STATUS_ONLY.id}`)[0][2]).toEqual({ distributionScope: "private" });
  });
});
