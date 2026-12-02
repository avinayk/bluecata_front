/**
 * Release 26.97.0 · the vehicle list: what a vehicle card offers for its
 * Collective listing.
 *
 * The rule is the server's own, read from the shared rule file: a request is
 * offered only where the server accepts one. A Closed card and a wound-down card
 * say in one sentence why no request is offered; "Make private" is hidden only
 * by the wind-down date; and the state of a request (waiting, with "Withdraw",
 * or the read that failed) is shown on its own, whatever else the card shows.
 * A press on the sentence neither opens nor closes the card.
 *
 * The real `PartnerSpvEngine` is rendered. Only the transport is stubbed, so
 * nothing here contacts the network. Every vehicle, firm and person below is
 * made up. Wound-down cards are reached through "Show wound-down vehicles".
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerSpvEngine from "../PartnerSpvEngine";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";

const dial = vi.hoisted(() => ({ role: "managing_partner" as string }));
const toast = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    identity: {
      partnerId: "r97_list_partner",
      tier: "builder",
      subRole: dial.role,
      identity: { userId: "r97_list_user", email: "list@r97.example", name: "List Test Partner" },
    },
  }),
}));

vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>(
    "@/components/partner/PartnerShell",
  );
  return { ...actual, PartnerShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});

vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));

/* The open vehicle's tabs are not what this file is about; the container the
   page puts them in (`spv-detail-<id>`) is the page's own and is real. */
vi.mock("@/components/partner/SpvDetailTabs", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/SpvDetailTabs")>(
    "@/components/partner/SpvDetailTabs",
  );
  return { ...actual, SpvDetailTabs: ({ spvId }: { spvId: string }) => <div data-testid={`stub-tabs-${spvId}`} /> };
});

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

/* ── The words ─────────────────────────────────────────────────────────────── */

const KEY_WOUND_DOWN = "partner.workspace.vehicle.listing.wound_down";
const KEY_CLOSED = "partner.workspace.vehicle.listing.closed";
const WOUND_DOWN_SENTENCE = PARTNER_WAVE_G_SEED[KEY_WOUND_DOWN].body;
const CLOSED_SENTENCE = PARTNER_WAVE_G_SEED[KEY_CLOSED].body;
const READ_FAILED_LINE = "Listing review state could not be read.";
const DRAFT_TOOLTIP = "Move the vehicle out of Draft first.";
const REVIEW_TOOLTIP = "The chapter admin reviews Collective listings.";
const MAKE_PRIVATE = "Make private";
const REQUEST = "Request Collective listing";
const WAITING_WITH_WITHDRAW = "Submitted for reviewWithdraw";

/* ── The rows ──────────────────────────────────────────────────────────────── */

const WOUND_DOWN_AT = "2026-03-01T09:00:00.000Z";

function row(id: string, name: string, status: string | null, distributionScope: string, archivedAt: string | null = null) {
  return {
    id,
    sponsorPartnerId: "r97_list_partner",
    gpUserId: null,
    name,
    spvType: "spv",
    jurisdiction: "US-DE",
    status,
    distributionScope,
    targetRaiseMinor: 100_000_00,
    minCheckMinor: null,
    capMinor: null,
    currency: "USD",
    carryBasis: "whole_spv",
    lpVisibility: "own_only",
    targetCompanyId: null,
    closeDate: null,
    terms: null,
    migratedFrom: null,
    createdAt: "2026-01-05T10:00:00.000Z",
    createdBy: null,
    updatedAt: "2026-01-05T10:00:00.000Z",
    updatedBy: null,
    archivedAt,
    revisionHash: "",
  };
}
type Row = ReturnType<typeof row>;
type Waiting = Record<string, { id: string; requestedScope: string; requestedAt: string }>;
const waitingFor = (...rows: Row[]): Waiting =>
  Object.fromEntries(rows.map((r) => [r.id, { id: `r97_request_${r.id}`, requestedScope: "network", requestedAt: "2026-10-26T00:00:00.000Z" }]));

type Served = { waiting?: Waiting; readError?: string; guidance?: Record<string, { title: string | null; body: string }> };

/** Serves the vehicle list; everything else, guidance included unless given, answers `{}`. */
function serve(rows: Row[], opts: Served = {}) {
  apiRequestMock.mockImplementation(async (_m: string, url: string) => {
    if (url === "/api/partner/me/spv") {
      return jsonResponse({ spvs: rows, listingRequests: opts.waiting ?? {}, listingRequestsError: opts.readError ?? null });
    }
    if (url.startsWith("/api/partner/me/spv/")) {
      const id = url.slice("/api/partner/me/spv/".length).split(/[/?]/)[0];
      const spv = rows.find((r) => r.id === id);
      return jsonResponse({ spv, subscriptions: [], register: [], documents: [] });
    }
    if (opts.guidance && url.startsWith("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = opts.guidance[k];
        if (g) records[k] = { body: g.body, title: g.title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    }
    return jsonResponse({});
  });
}

const isWoundDown = (r: Row) => r.status === "wound_down" || !!r.archivedAt;

/** Renders the list and, when a row is wound down, chooses "Show wound-down vehicles". */
async function renderList(rows: Row[], opts: Served = {}) {
  serve(rows, opts);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(<QueryClientProvider client={client}><PartnerSpvEngine /></QueryClientProvider>);
  await screen.findByTestId("spv-engine-list");
  if (rows.some(isWoundDown)) fireEvent.click(await screen.findByTestId("spv-engine-wound-down-toggle"));
  for (const r of rows) expect(screen.getByTestId(`spv-row-${r.id}`), r.id).toBeTruthy();
  return view;
}

const calls = (method: string, url: string) => apiRequestMock.mock.calls.filter((c) => c[0] === method && c[1] === url);
const guidanceUrls = () => apiRequestMock.mock.calls.filter((c) => c[0] === "GET" && String(c[1]).startsWith("/api/guidance?")).map((c) => String(c[1]));
const keysAsked = (url: string) => (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");

const q = (name: string, r: Row) => screen.queryByTestId(`${name}-${r.id}`);
const sentence = (r: Row) => q("spv-listing-not-offered", r);
/** The one button with the id both buttons share: "Make private" or the request. */
const button = (r: Row) => q("spv-publish-toggle", r) as HTMLButtonElement | null;
const waitingLine = (r: Row) => q("spv-listing-pending", r);
const withdraw = (r: Row) => q("spv-listing-withdraw", r) as HTMLButtonElement | null;
const readFailedLine = (r: Row) => q("spv-listing-unavailable", r);
const detail = (r: Row) => q("spv-detail", r);
/** The vehicle's name at the top of its card. */
const nameOf = (r: Row) => within(screen.getByTestId(`spv-row-${r.id}`)).getAllByText(r.name)[0];
/** Which of the listing elements a card shows, by the start of their ids, in page order. */
function shown(r: Row): string[] {
  const names = ["spv-publish-toggle", "spv-listing-not-offered", "spv-listing-pending", "spv-listing-unavailable"];
  const out: string[] = [];
  screen.getByTestId(`spv-row-${r.id}`).querySelectorAll("[data-testid]").forEach((el) => {
    const id = el.getAttribute("data-testid") ?? "";
    const name = names.find((n) => id === `${n}-${r.id}`);
    if (name) out.push(name);
  });
  return out;
}

const patchUrl = (r: Row) => `/api/partner/me/spv/${r.id}`;
const requestUrl = (r: Row) => `/api/partner/me/spv/${r.id}/collective-listing-request`;
const withdrawUrl = (r: Row) => `/api/partner/me/spv/${r.id}/collective-listing-request/withdraw`;

async function pressWithdraw(r: Row) {
  fireEvent.click(withdraw(r)!);
  await waitFor(() => expect(calls("POST", withdrawUrl(r))).toHaveLength(1));
  expect(calls("POST", withdrawUrl(r))[0][2]).toEqual({});
  /* The press did not open the card. */
  expect(detail(r)).toBeNull();
}
async function pressMakePrivate(r: Row) {
  expect(button(r)?.textContent).toBe(MAKE_PRIVATE);
  fireEvent.click(button(r)!);
  await waitFor(() => expect(calls("PATCH", patchUrl(r))).toHaveLength(1));
  expect(calls("PATCH", patchUrl(r))[0][2]).toEqual({ distributionScope: "private" });
  expect(detail(r)).toBeNull();
}
/** No request that changes anything was sent. */
function nothingSent() {
  expect(apiRequestMock.mock.calls.filter((c) => c[0] !== "GET")).toEqual([]);
}

beforeEach(() => {
  dial.role = "managing_partner";
  toast.mockReset();
  apiRequestMock.mockReset();
  window.history.replaceState(null, "", "/collective/partner/spv-engine");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("the vehicle list · a Closed card", () => {
  it("Closed, not listed, managing partner: the closed sentence and no request button", async () => {
    const CLOSED = row("r97_closed_private", "Closed Private Vehicle", "closed", "private");
    await renderList([CLOSED]);
    expect(sentence(CLOSED)?.textContent).toBe(CLOSED_SENTENCE);
    expect(sentence(CLOSED)?.textContent).toBe("This vehicle is closed to new investors, so a Collective listing cannot be requested.");
    expect(button(CLOSED)).toBeNull();
    expect(screen.queryByText(REQUEST)).toBeNull();
    expect(shown(CLOSED)).toEqual(["spv-listing-not-offered"]);
    /* The sentence is plain text in the row of the target figure, not a control. */
    expect(sentence(CLOSED)!.tagName).toBe("SPAN");
    expect(sentence(CLOSED)!.getAttribute("role")).toBeNull();
    expect(sentence(CLOSED)!.getAttribute("tabindex")).toBeNull();
    expect(sentence(CLOSED)!.querySelector("button, a")).toBeNull();
    expect(sentence(CLOSED)!.parentElement).toBe(screen.getByTestId(`spv-target-raise-caption-${CLOSED.id}`).parentElement!.parentElement);
    nothingSent();
  });

  it("Closed, listed: Make private is there and a press sends the scope change; no sentence", async () => {
    const CLOSED_LISTED = row("r97_closed_network", "Closed Listed Vehicle", "closed", "network");
    await renderList([CLOSED_LISTED]);
    expect(button(CLOSED_LISTED)?.textContent).toBe(MAKE_PRIVATE);
    expect(button(CLOSED_LISTED)?.disabled).toBe(false);
    expect(sentence(CLOSED_LISTED)).toBeNull();
    expect(shown(CLOSED_LISTED)).toEqual(["spv-publish-toggle"]);
    await pressMakePrivate(CLOSED_LISTED);
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: "Distribution scope updated" }));
  });

  it("Closed, not listed, with a waiting request: the sentence, the waiting line and Withdraw; a press on Withdraw sends the withdraw request", async () => {
    const CLOSED = row("r97_closed_waiting", "Closed Waiting Vehicle", "closed", "invite_only");
    await renderList([CLOSED], { waiting: waitingFor(CLOSED) });
    expect(sentence(CLOSED)?.textContent).toBe(CLOSED_SENTENCE);
    expect(waitingLine(CLOSED)?.textContent).toBe(WAITING_WITH_WITHDRAW);
    expect(withdraw(CLOSED)?.textContent).toBe("Withdraw");
    expect(shown(CLOSED)).toEqual(["spv-listing-not-offered", "spv-listing-pending"]);
    await pressWithdraw(CLOSED);
  });
});

describe("the vehicle list · a wound-down card", () => {
  it("wound down with the date, not listed: the wound-down sentence; no request button and no Make private", async () => {
    const BOTH = row("r97_wound_both", "Wound Both Vehicle", "wound_down", "private", WOUND_DOWN_AT);
    /* The date only: the stored status still reads Open. */
    const DATE_ONLY = row("r97_wound_date_only", "Wound Date Vehicle", "open", "invite_only", WOUND_DOWN_AT);
    /* The status only, not listed: the sentence is shown here as well. */
    const STATUS_ONLY = row("r97_wound_status_only", "Wound Status Vehicle", "wound_down", "private");
    await renderList([BOTH, DATE_ONLY, STATUS_ONLY]);
    for (const r of [BOTH, DATE_ONLY, STATUS_ONLY]) {
      expect(sentence(r)?.textContent, r.id).toBe(WOUND_DOWN_SENTENCE);
      expect(button(r), r.id).toBeNull();
      expect(shown(r), r.id).toEqual(["spv-listing-not-offered"]);
    }
    expect(sentence(BOTH)?.textContent).toBe("This vehicle is wound down. It is not listed on the Collective and a listing cannot be requested.");
    expect(screen.queryByText(REQUEST)).toBeNull();
    expect(screen.queryByText(MAKE_PRIVATE)).toBeNull();
    nothingSent();
  });

  it("wound down with the date and a waiting request: the sentence, the waiting line and Withdraw", async () => {
    const WOUND = row("r97_wound_waiting", "Wound Waiting Vehicle", "wound_down", "private", WOUND_DOWN_AT);
    await renderList([WOUND], { waiting: waitingFor(WOUND) });
    expect(sentence(WOUND)?.textContent).toBe(WOUND_DOWN_SENTENCE);
    expect(waitingLine(WOUND)?.textContent).toBe(WAITING_WITH_WITHDRAW);
    expect(withdraw(WOUND)?.disabled).toBe(false);
    expect(shown(WOUND)).toEqual(["spv-listing-not-offered", "spv-listing-pending"]);
    await pressWithdraw(WOUND);
  });

  it("wound down, not listed, the listing-request read failed: the sentence and the line that says the state could not be read", async () => {
    const WOUND = row("r97_wound_read_failed", "Wound Unread Vehicle", "wound_down", "private", WOUND_DOWN_AT);
    /* The answer carries a request as well: the failed read is what is shown. */
    await renderList([WOUND], { waiting: waitingFor(WOUND), readError: "LISTING_REQUESTS_UNAVAILABLE" });
    expect(sentence(WOUND)?.textContent).toBe(WOUND_DOWN_SENTENCE);
    expect(readFailedLine(WOUND)?.textContent).toBe(READ_FAILED_LINE);
    expect(waitingLine(WOUND)).toBeNull();
    expect(withdraw(WOUND)).toBeNull();
    expect(shown(WOUND)).toEqual(["spv-listing-not-offered", "spv-listing-unavailable"]);
  });
});

describe("the vehicle list · by seat", () => {
  const CLOSED = row("r97_seat_closed", "Seat Closed Vehicle", "closed", "private");
  const WOUND = row("r97_seat_wound", "Seat Wound Vehicle", "wound_down", "private", WOUND_DOWN_AT);
  const OPEN = row("r97_seat_open", "Seat Open Vehicle", "open", "private");

  it("business development: Closed not listed and Wound down show the sentence, and an Open card shows nothing in that place", async () => {
    dial.role = "bd";
    await renderList([CLOSED, WOUND, OPEN]);
    expect(sentence(CLOSED)?.textContent).toBe(CLOSED_SENTENCE);
    expect(sentence(WOUND)?.textContent).toBe(WOUND_DOWN_SENTENCE);
    expect(shown(CLOSED)).toEqual(["spv-listing-not-offered"]);
    expect(shown(WOUND)).toEqual(["spv-listing-not-offered"]);
    expect(shown(OPEN)).toEqual([]);
    expect(screen.queryByText(REQUEST)).toBeNull();
    expect(screen.queryByText("Listing requests: managing partners and associates")).toBeNull();
  });

  it("a seat without write rights: the sentence is shown on Closed not listed and on Wound down, and no control is shown", async () => {
    const LISTED = row("r97_seat_listed", "Seat Listed Vehicle", "open", "network");
    for (const seat of ["analyst", "viewer"]) {
      dial.role = seat;
      /* A waiting request and a listed vehicle are in the answer: this seat still gets no control. */
      await renderList([CLOSED, WOUND, OPEN, LISTED], { waiting: waitingFor(CLOSED, WOUND) });
      expect(sentence(CLOSED)?.textContent, seat).toBe(CLOSED_SENTENCE);
      expect(sentence(WOUND)?.textContent, seat).toBe(WOUND_DOWN_SENTENCE);
      expect(shown(CLOSED), seat).toEqual(["spv-listing-not-offered"]);
      expect(shown(WOUND), seat).toEqual(["spv-listing-not-offered"]);
      expect(shown(OPEN), seat).toEqual([]);
      expect(shown(LISTED), seat).toEqual([]);
      for (const r of [CLOSED, WOUND, OPEN, LISTED]) expect(withdraw(r), `${seat} ${r.id}`).toBeNull();
      expect(screen.queryByText(MAKE_PRIVATE), seat).toBeNull();
      expect(screen.queryByText(REQUEST), seat).toBeNull();
      cleanup();
    }
  });
});

describe("the vehicle list · Make private goes by the wind-down date", () => {
  it("wound down by the status only, listed: Make private is there and a press sends the scope change; no sentence", async () => {
    const STATUS_ONLY_LISTED = row("r97_date_status_only_network", "Status Only Listed Vehicle", "wound_down", "network");
    await renderList([STATUS_ONLY_LISTED]);
    expect(button(STATUS_ONLY_LISTED)?.textContent).toBe(MAKE_PRIVATE);
    expect(button(STATUS_ONLY_LISTED)?.disabled).toBe(false);
    expect(sentence(STATUS_ONLY_LISTED)).toBeNull();
    expect(shown(STATUS_ONLY_LISTED)).toEqual(["spv-publish-toggle"]);
    await pressMakePrivate(STATUS_ONLY_LISTED);
  });

  it("wound down with the date, a listed scope stored: the sentence and no Make private", async () => {
    const BOTH_LISTED = row("r97_date_both_collective", "Dated Collective Vehicle", "wound_down", "collective_only", WOUND_DOWN_AT);
    const DATE_ONLY_LISTED = row("r97_date_only_network", "Dated Network Vehicle", "closed", "network", WOUND_DOWN_AT);
    await renderList([BOTH_LISTED, DATE_ONLY_LISTED]);
    for (const r of [BOTH_LISTED, DATE_ONLY_LISTED]) {
      expect(sentence(r)?.textContent, r.id).toBe(WOUND_DOWN_SENTENCE);
      expect(button(r), r.id).toBeNull();
      expect(shown(r), r.id).toEqual(["spv-listing-not-offered"]);
    }
    expect(screen.queryByText(MAKE_PRIVATE)).toBeNull();
    nothingSent();
  });
});

describe("the vehicle list · the cards that are as they were", () => {
  it("Draft and Open as before; a vehicle with no stored status shows the request button disabled with the Draft tooltip", async () => {
    const DRAFT = row("r97_asis_draft", "As-is Draft Vehicle", "draft", "private");
    const OPEN = row("r97_asis_open", "As-is Open Vehicle", "open", "private");
    const DEPLOYED = row("r97_asis_deployed", "As-is Deployed Vehicle", "deployed", "invite_only");
    const DISTRIBUTING = row("r97_asis_distributing", "As-is Distributing Vehicle", "distributing", "private");
    const NO_STATUS = row("r97_asis_no_status", "As-is Unset Vehicle", null, "private");
    const OPEN_LISTED = row("r97_asis_open_network", "As-is Listed Vehicle", "open", "network");
    await renderList([DRAFT, OPEN, DEPLOYED, DISTRIBUTING, NO_STATUS, OPEN_LISTED]);

    for (const r of [DRAFT, NO_STATUS]) {
      expect(button(r)?.textContent, r.id).toBe(REQUEST);
      expect(button(r)?.disabled, r.id).toBe(true);
      expect(button(r)?.getAttribute("title"), r.id).toBe(DRAFT_TOOLTIP);
      expect(shown(r), r.id).toEqual(["spv-publish-toggle"]);
    }
    for (const r of [OPEN, DEPLOYED, DISTRIBUTING]) {
      expect(button(r)?.textContent, r.id).toBe(REQUEST);
      expect(button(r)?.disabled, r.id).toBe(false);
      expect(button(r)?.getAttribute("title"), r.id).toBe(REVIEW_TOOLTIP);
      expect(shown(r), r.id).toEqual(["spv-publish-toggle"]);
    }
    expect(button(OPEN_LISTED)?.textContent).toBe(MAKE_PRIVATE);
    expect(shown(OPEN_LISTED)).toEqual(["spv-publish-toggle"]);
    expect(screen.queryByText(CLOSED_SENTENCE)).toBeNull();
    expect(screen.queryByText(WOUND_DOWN_SENTENCE)).toBeNull();
    /* An enabled button still sends the request it sent before, and does not open the card. */
    fireEvent.click(button(OPEN)!);
    await waitFor(() => expect(calls("POST", requestUrl(OPEN))).toHaveLength(1));
    expect(calls("POST", requestUrl(OPEN))[0][2]).toEqual({ requestedScope: "network" });
    expect(apiRequestMock.mock.calls.filter((c) => c[0] !== "GET")).toHaveLength(1);
    expect(detail(OPEN)).toBeNull();
  });
});

describe("the vehicle list · where the two sentences come from", () => {
  const CLOSED = row("r97_text_closed", "Text Closed Vehicle", "closed", "private");
  const WOUND = row("r97_text_wound", "Text Wound Vehicle", "wound_down", "private", WOUND_DOWN_AT);

  it("the seeded wording is shown when the guidance read answers nothing usable; an approved record replaces both sentences", async () => {
    /* `serve` answers `{}` to the guidance read, which is not a usable reply. */
    await renderList([CLOSED, WOUND]);
    await waitFor(() => expect(guidanceUrls().some((u) => keysAsked(u).includes(KEY_CLOSED))).toBe(true));
    expect(sentence(CLOSED)?.textContent).toBe(CLOSED_SENTENCE);
    expect(sentence(WOUND)?.textContent).toBe(WOUND_DOWN_SENTENCE);
    /* The two keys are asked for together, in a request of their own, as a partner. */
    const asking = guidanceUrls().filter((u) => keysAsked(u).some((k) => k === KEY_CLOSED || k === KEY_WOUND_DOWN));
    expect(asking).toHaveLength(1);
    expect(keysAsked(asking[0]).sort()).toEqual([KEY_CLOSED, KEY_WOUND_DOWN].sort());
    expect(new URLSearchParams(asking[0].slice(asking[0].indexOf("?") + 1)).get("audience")).toBe("partner");
    cleanup();
    apiRequestMock.mockReset();

    await renderList([CLOSED, WOUND], {
      guidance: {
        [KEY_CLOSED]: { title: null, body: "Approved closed sentence." },
        [KEY_WOUND_DOWN]: { title: null, body: "Approved wound-down sentence." },
      },
    });
    await waitFor(() => expect(sentence(CLOSED)?.textContent).toBe("Approved closed sentence."));
    await waitFor(() => expect(sentence(WOUND)?.textContent).toBe("Approved wound-down sentence."));
    expect(screen.queryByText(CLOSED_SENTENCE)).toBeNull();
    expect(screen.queryByText(WOUND_DOWN_SENTENCE)).toBeNull();
  });
});

describe("the vehicle list · a press on the sentence", () => {
  it("does not open the card, does not close an open card and sends no request; a press on the name still opens the card", async () => {
    const CLOSED = row("r97_press_closed", "Press Closed Vehicle", "closed", "private");
    const WOUND = row("r97_press_wound", "Press Wound Vehicle", "wound_down", "private", WOUND_DOWN_AT);
    await renderList([CLOSED, WOUND]);
    const detailReads = (r: Row) => calls("GET", `/api/partner/me/spv/${r.id}`).length;
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    await waitFor(() => expect(guidanceUrls().some((u) => keysAsked(u).includes(KEY_CLOSED))).toBe(true));
    await settle();

    /* A press on the sentence of each card: nothing opens and nothing is sent. */
    const sentBefore = apiRequestMock.mock.calls.length;
    for (const r of [CLOSED, WOUND]) {
      fireEvent.click(sentence(r)!);
      await settle();
      expect(detail(r), r.id).toBeNull();
      expect(detailReads(r), r.id).toBe(0);
      expect(screen.getByTestId(`spv-row-toggle-${r.id}`).getAttribute("aria-expanded"), r.id).toBe("false");
    }
    expect(apiRequestMock.mock.calls.length).toBe(sentBefore);
    /* Both cards are still listed: no vehicle was opened. */
    expect(screen.getByTestId(`spv-row-${WOUND.id}`)).toBeTruthy();

    /* A press on the name in the same card opens it, so the harness would have seen a toggle. */
    expect(nameOf(CLOSED).className).toBe("font-medium");
    fireEvent.click(nameOf(CLOSED));
    await screen.findByTestId(`spv-detail-${CLOSED.id}`);
    expect(detailReads(CLOSED)).toBe(1);
    expect(screen.getByTestId(`spv-row-toggle-${CLOSED.id}`).getAttribute("aria-expanded")).toBe("true");
    await settle();

    /* A press on the sentence of the open card does not close it and sends nothing. */
    const sentOpen = apiRequestMock.mock.calls.length;
    fireEvent.click(sentence(CLOSED)!);
    await settle();
    expect(detail(CLOSED)).not.toBeNull();
    expect(screen.getByTestId(`spv-row-toggle-${CLOSED.id}`).getAttribute("aria-expanded")).toBe("true");
    expect(apiRequestMock.mock.calls.length).toBe(sentOpen);
    expect(detailReads(CLOSED)).toBe(1);

    /* A press on the name closes it again. */
    fireEvent.click(nameOf(CLOSED));
    await waitFor(() => expect(detail(CLOSED)).toBeNull());
    nothingSent();
  });
});

describe("the vehicle list · the state of a request is shown on its own", () => {
  it("listed and waiting together: an Open vehicle stored collective_only shows Make private, the waiting line and Withdraw, and both presses send their request", async () => {
    const OPEN_LISTED = row("r97_state_open_collective", "State Open Collective Vehicle", "open", "collective_only");
    await renderList([OPEN_LISTED], { waiting: waitingFor(OPEN_LISTED) });
    expect(button(OPEN_LISTED)?.textContent).toBe(MAKE_PRIVATE);
    expect(button(OPEN_LISTED)?.disabled).toBe(false);
    expect(waitingLine(OPEN_LISTED)?.textContent).toBe(WAITING_WITH_WITHDRAW);
    expect(withdraw(OPEN_LISTED)?.textContent).toBe("Withdraw");
    expect(sentence(OPEN_LISTED)).toBeNull();
    /* Make private first, the state of the request after it, both in the row of the target figure. */
    expect(shown(OPEN_LISTED)).toEqual(["spv-publish-toggle", "spv-listing-pending"]);
    expect(button(OPEN_LISTED)!.parentElement).toBe(waitingLine(OPEN_LISTED)!.parentElement);
    expect(button(OPEN_LISTED)!.parentElement!.className).toContain("flex-wrap");
    await pressWithdraw(OPEN_LISTED);
    await pressMakePrivate(OPEN_LISTED);
  });

  it("the same with the wind-down date: the wound-down sentence, no Make private, the waiting line and Withdraw; a press on Withdraw sends the withdraw request", async () => {
    const WOUND_LISTED = row("r97_state_wound_collective", "State Wound Collective Vehicle", "wound_down", "collective_only", WOUND_DOWN_AT);
    await renderList([WOUND_LISTED], { waiting: waitingFor(WOUND_LISTED) });
    expect(sentence(WOUND_LISTED)?.textContent).toBe(WOUND_DOWN_SENTENCE);
    expect(button(WOUND_LISTED)).toBeNull();
    expect(screen.queryByText(MAKE_PRIVATE)).toBeNull();
    expect(waitingLine(WOUND_LISTED)?.textContent).toBe(WAITING_WITH_WITHDRAW);
    expect(shown(WOUND_LISTED)).toEqual(["spv-listing-not-offered", "spv-listing-pending"]);
    expect(sentence(WOUND_LISTED)!.parentElement).toBe(waitingLine(WOUND_LISTED)!.parentElement);
    await pressWithdraw(WOUND_LISTED);
    expect(calls("PATCH", patchUrl(WOUND_LISTED))).toHaveLength(0);
  });

  it("the read failed on a listed vehicle: an Open vehicle stored network shows Make private and the line that says the state could not be read; no waiting line", async () => {
    const OPEN_NETWORK = row("r97_state_open_network", "State Open Network Vehicle", "open", "network");
    await renderList([OPEN_NETWORK], { waiting: waitingFor(OPEN_NETWORK), readError: "LISTING_REQUESTS_UNAVAILABLE" });
    expect(button(OPEN_NETWORK)?.textContent).toBe(MAKE_PRIVATE);
    expect(readFailedLine(OPEN_NETWORK)?.textContent).toBe(READ_FAILED_LINE);
    expect(waitingLine(OPEN_NETWORK)).toBeNull();
    expect(withdraw(OPEN_NETWORK)).toBeNull();
    expect(sentence(OPEN_NETWORK)).toBeNull();
    expect(shown(OPEN_NETWORK)).toEqual(["spv-publish-toggle", "spv-listing-unavailable"]);
    await pressMakePrivate(OPEN_NETWORK);
  });

  it("wound down by the status only, listed, with a waiting request: Make private, the waiting line and Withdraw; no sentence", async () => {
    const STATUS_ONLY_LISTED = row("r97_state_status_only_network", "State Status Only Vehicle", "wound_down", "network");
    await renderList([STATUS_ONLY_LISTED], { waiting: waitingFor(STATUS_ONLY_LISTED) });
    expect(button(STATUS_ONLY_LISTED)?.textContent).toBe(MAKE_PRIVATE);
    expect(button(STATUS_ONLY_LISTED)?.disabled).toBe(false);
    expect(waitingLine(STATUS_ONLY_LISTED)?.textContent).toBe(WAITING_WITH_WITHDRAW);
    expect(withdraw(STATUS_ONLY_LISTED)?.textContent).toBe("Withdraw");
    expect(sentence(STATUS_ONLY_LISTED)).toBeNull();
    expect(shown(STATUS_ONLY_LISTED)).toEqual(["spv-publish-toggle", "spv-listing-pending"]);
    await pressMakePrivate(STATUS_ONLY_LISTED);
    await pressWithdraw(STATUS_ONLY_LISTED);
  });

  it("a status outside the six: no request button and no sentence; a waiting request and Make private are shown as on any card; business development sees nothing in that place", async () => {
    const ODD = row("r97_state_odd_private", "State Odd Vehicle", "paused", "private");
    const ODD_WAITING = row("r97_state_odd_waiting", "State Odd Waiting Vehicle", "paused", "invite_only");
    const ODD_LISTED = row("r97_state_odd_network", "State Odd Listed Vehicle", "paused", "network");
    await renderList([ODD, ODD_WAITING, ODD_LISTED], { waiting: waitingFor(ODD_WAITING) });
    /* Not listed, managing partner: nothing at all. */
    expect(shown(ODD)).toEqual([]);
    expect(screen.queryByText(REQUEST)).toBeNull();
    /* The same with a waiting request. */
    expect(waitingLine(ODD_WAITING)?.textContent).toBe(WAITING_WITH_WITHDRAW);
    expect(shown(ODD_WAITING)).toEqual(["spv-listing-pending"]);
    /* The same status, listed. */
    expect(button(ODD_LISTED)?.textContent).toBe(MAKE_PRIVATE);
    expect(shown(ODD_LISTED)).toEqual(["spv-publish-toggle"]);
    await pressWithdraw(ODD_WAITING);
    await pressMakePrivate(ODD_LISTED);
    cleanup();
    apiRequestMock.mockReset();

    /* Business development, not listed: nothing in that place. */
    dial.role = "bd";
    await renderList([ODD]);
    expect(shown(ODD)).toEqual([]);
    expect(screen.queryByText(REQUEST)).toBeNull();
    expect(screen.queryByText("Listing requests: managing partners and associates")).toBeNull();
  });
});
