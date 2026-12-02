/**
 * Release 26.97.0 · the pipeline board: what a vehicle card offers for its
 * Collective listing.
 *
 * The rule is the server's own, read from the shared rule file: a request is
 * offered only where the server accepts one. A Closed card and a wound-down card
 * say in one sentence why no request is offered; a wound-down card has no stage
 * menu; "Make Private" is hidden only by the wind-down date; and the state of a
 * request (waiting, with "Withdraw", or the read that failed) is shown on its
 * own, whatever else the card shows.
 *
 * The real `PartnerPipeline` is rendered. Only the transport is stubbed, so
 * nothing here contacts the network. The page refreshes through the
 * application's own query client, so that client is the one the page is rendered
 * in. Every vehicle, firm and person below is made up.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import PartnerPipeline from "../PartnerPipeline";
import { queryClient } from "@/lib/queryClient";
import { PARTNER_WAVE_G_SEED } from "@/lib/partnerCopy.waveG.generated";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";

const dial = vi.hoisted(() => ({ role: "managing_partner" as string }));
const toast = vi.hoisted(() => vi.fn());

vi.mock("@/components/partner/PartnerShell", () => ({
  PartnerShell: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  PartnerEmptyState: ({ title }: { title?: string }) => <div data-testid="empty-state">{title}</div>,
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => {
    if (dial.role === "pending") return { ready: false, error: null, identity: null };
    return {
      ready: true,
      error: null,
      identity: {
        partnerId: "r97_board_partner",
        tier: "builder",
        subRole: dial.role,
        identity: { userId: "r97_board_user", email: "board@r97.example", name: "Board Test Partner" },
      },
    };
  },
}));

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}

/* ── The words ─────────────────────────────────────────────────────────────── */

const KEY_WOUND_DOWN = "partner.workspace.vehicle.listing.wound_down";
const KEY_CLOSED = "partner.workspace.vehicle.listing.closed";
const WOUND_DOWN_SENTENCE = PARTNER_WAVE_G_SEED[KEY_WOUND_DOWN].body;
const CLOSED_SENTENCE = PARTNER_WAVE_G_SEED[KEY_CLOSED].body;
const BD_LINE = "Listing requests: managing partners and associates";
const READ_FAILED_LINE = "Listing review state could not be read.";
const DRAFT_TOOLTIP = "Move the SPV out of Draft before requesting a Collective listing.";
const REVIEW_TOOLTIP = "The chapter admin reviews Collective listings.";

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

type Vehicle = { id: string; name: string; spvType: string; status?: string | null; distributionScope: string; archivedAt: string | null };
const WOUND_DOWN_AT = "2026-03-01T00:00:00.000Z";
function vehicle(id: string, status: string | null | undefined, distributionScope: string, archivedAt: string | null = null): Vehicle {
  return { id, name: `Vehicle ${id}`, spvType: "spv", status, distributionScope, archivedAt };
}
type Waiting = Record<string, { id: string; requestedScope: string; requestedAt: string }>;
const waitingFor = (...vehicles: Vehicle[]): Waiting =>
  Object.fromEntries(vehicles.map((v) => [v.id, { id: `r97_request_${v.id}`, requestedScope: "network", requestedAt: "2026-10-26T00:00:00.000Z" }]));

const DEAL = { id: "r97_board_deal", dealName: "Made-up Deal", stage: "invited", estCheckSizeMinor: null, currency: null, ownerUserId: "r97_board_user", sector: "Fintech", companyId: null };

/** An approved guidance record for each key given; every other key is reported missing. */
let approved: Record<string, { title: string | null; body: string }> | null = null;
let vehicles: Vehicle[] = [];
let listingRequests: Waiting = {};
let listingRequestsError: string | null = null;
/** The company cards on the board, and what the promotions read answers. */
let deals: Array<typeof DEAL> = [DEAL];
let promotionsBody: unknown = { promotions: [] };

function install() {
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (method === "GET" && url === "/api/partner/me/pipeline") return jsonResponse({ pipeline: deals, stages: [] });
    if (method === "GET" && url === "/api/partner/me/promotions") return jsonResponse(promotionsBody);
    if (method === "GET" && url === "/api/partner/me/spv") return jsonResponse({ spvs: vehicles, listingRequests, listingRequestsError });
    if (method === "GET" && url === "/api/partner/me/following") return jsonResponse({ following: [] });
    if (method === "GET" && url.startsWith("/api/guidance?") && approved) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        if (approved[k]) records[k] = { ...approved[k], why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    }
    /* Everything else, the guidance read included, answers `{}`. */
    return jsonResponse({});
  });
}

async function renderBoard(list: Vehicle[], opts: { waiting?: Waiting; readError?: string } = {}) {
  vehicles = list;
  listingRequests = opts.waiting ?? {};
  listingRequestsError = opts.readError ?? null;
  const view = render(<QueryClientProvider client={queryClient}><PartnerPipeline /></QueryClientProvider>);
  await screen.findByTestId(`spv-card-${list[0].id}`);
  return view;
}

const calls = (method: string, url: string) => apiRequestMock.mock.calls.filter((c) => c[0] === method && c[1] === url);
const guidanceUrls = () => apiRequestMock.mock.calls.filter((c) => c[0] === "GET" && String(c[1]).startsWith("/api/guidance?")).map((c) => String(c[1]));
const keysAsked = (url: string) => (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");

const q = (name: string, v: Vehicle) => screen.queryByTestId(`${name}-${v.id}`);
const sentence = (v: Vehicle) => q("spv-listing-not-offered", v);
const stageMenu = (v: Vehicle) => q("spv-status-select", v) as HTMLSelectElement | null;
const stageOptions = (v: Vehicle) => Array.from(stageMenu(v)?.options ?? []).map((o) => o.textContent);
const makePrivate = (v: Vehicle) => q("spv-make-private-btn", v) as HTMLButtonElement | null;
const requestButton = (v: Vehicle) => q("spv-publish-btn", v) as HTMLButtonElement | null;
const waitingLine = (v: Vehicle) => q("spv-listing-pending", v);
const withdraw = (v: Vehicle) => q("spv-listing-withdraw", v);
const readFailedLine = (v: Vehicle) => q("spv-listing-unavailable", v);
const bdLine = (v: Vehicle) => q("spv-listing-mp-only", v);
const inColumn = (v: Vehicle, column: string) =>
  screen.getByTestId(`spv-column-${column}`).contains(screen.getByTestId(`spv-card-${v.id}`));
/** True when `first` stands before `second` in the page. */
const before = (first: Element, second: Element) =>
  (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

const patchUrl = (v: Vehicle) => `/api/partner/me/spv/${v.id}`;
const requestUrl = (v: Vehicle) => `/api/partner/me/spv/${v.id}/collective-listing-request`;
const withdrawUrl = (v: Vehicle) => `/api/partner/me/spv/${v.id}/collective-listing-request/withdraw`;

async function pressWithdraw(v: Vehicle) {
  fireEvent.click(withdraw(v)!);
  await waitFor(() => expect(calls("POST", withdrawUrl(v))).toHaveLength(1));
  expect(calls("POST", withdrawUrl(v))[0][2]).toEqual({});
}
async function pressMakePrivate(v: Vehicle) {
  fireEvent.click(makePrivate(v)!);
  await waitFor(() => expect(calls("PATCH", patchUrl(v))).toHaveLength(1));
  expect(calls("PATCH", patchUrl(v))[0][2]).toEqual({ distributionScope: "private" });
}
/** No request that changes anything was sent. */
function nothingSent() {
  expect(apiRequestMock.mock.calls.filter((c) => c[0] !== "GET")).toEqual([]);
}

beforeEach(() => {
  dial.role = "managing_partner";
  approved = null;
  vehicles = [];
  listingRequests = {};
  listingRequestsError = null;
  deals = [DEAL];
  promotionsBody = { promotions: [] };
  toast.mockReset();
  apiRequestMock.mockReset();
  queryClient.clear();
  install();
});
afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe("the vehicle board · a Closed card", () => {
  it("Closed, not listed, managing partner: the closed sentence, no request button, and the stage menu still offers Closed and Deployed", async () => {
    const CLOSED = vehicle("r97_closed_private", "closed", "private");
    await renderBoard([CLOSED]);
    expect(inColumn(CLOSED, "closed")).toBe(true);
    expect(sentence(CLOSED)?.textContent).toBe(CLOSED_SENTENCE);
    expect(sentence(CLOSED)?.textContent).toBe("This vehicle is closed to new investors, so a Collective listing cannot be requested.");
    expect(requestButton(CLOSED)).toBeNull();
    expect(screen.queryByText("Request Collective listing")).toBeNull();
    expect(stageMenu(CLOSED)?.value).toBe("closed");
    expect(stageOptions(CLOSED)).toEqual(["Closed", "Deployed"]);
    /* Nothing else stands in the place of the button. */
    expect(makePrivate(CLOSED)).toBeNull();
    expect(bdLine(CLOSED)).toBeNull();
    expect(waitingLine(CLOSED)).toBeNull();
    expect(readFailedLine(CLOSED)).toBeNull();
    /* The sentence stands after the stage menu and is plain text, not a control. */
    expect(before(stageMenu(CLOSED)!, sentence(CLOSED)!)).toBe(true);
    expect(sentence(CLOSED)!.tagName).toBe("DIV");
    expect(sentence(CLOSED)!.querySelector("button, a, select")).toBeNull();
    /* The stage menu still sends the move it sent before. */
    fireEvent.change(stageMenu(CLOSED)!, { target: { value: "deployed" } });
    await waitFor(() => expect(calls("PATCH", patchUrl(CLOSED))).toHaveLength(1));
    expect(calls("PATCH", patchUrl(CLOSED))[0][2]).toEqual({ status: "deployed" });
  });

  it("Closed, listed: Make Private is there and a press sends the scope change; no sentence", async () => {
    const CLOSED_LISTED = vehicle("r97_closed_network", "closed", "network");
    await renderBoard([CLOSED_LISTED]);
    expect(makePrivate(CLOSED_LISTED)?.textContent).toBe("Make Private");
    expect(makePrivate(CLOSED_LISTED)?.disabled).toBe(false);
    expect(sentence(CLOSED_LISTED)).toBeNull();
    expect(requestButton(CLOSED_LISTED)).toBeNull();
    expect(stageOptions(CLOSED_LISTED)).toEqual(["Closed", "Deployed"]);
    await pressMakePrivate(CLOSED_LISTED);
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: "Made private", description: "This SPV is now private-only." }));
  });

  it("Closed, not listed, with a waiting request: the sentence, the waiting line and Withdraw; a press on Withdraw sends the withdraw request", async () => {
    const CLOSED = vehicle("r97_closed_waiting", "closed", "invite_only");
    await renderBoard([CLOSED], { waiting: waitingFor(CLOSED) });
    expect(sentence(CLOSED)?.textContent).toBe(CLOSED_SENTENCE);
    expect(waitingLine(CLOSED)?.textContent).toMatch(/^Submitted for review \(.+\)Withdraw$/);
    expect(withdraw(CLOSED)?.textContent).toBe("Withdraw");
    expect(requestButton(CLOSED)).toBeNull();
    expect(makePrivate(CLOSED)).toBeNull();
    expect(readFailedLine(CLOSED)).toBeNull();
    expect(before(sentence(CLOSED)!, waitingLine(CLOSED)!)).toBe(true);
    await pressWithdraw(CLOSED);
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: "Request withdrawn", description: "The vehicle stays as it is." }));
  });
});

describe("the vehicle board · a wound-down card", () => {
  it("wound down with the date, not listed: the wound-down sentence; no stage menu, no request button, no Make Private", async () => {
    const BOTH = vehicle("r97_wound_both", "wound_down", "private", WOUND_DOWN_AT);
    /* The date only: the stored status still reads Open, so the card stays in that column. */
    const DATE_ONLY = vehicle("r97_wound_date_only", "open", "invite_only", WOUND_DOWN_AT);
    /* The status only, not listed: the sentence is shown here as well. */
    const STATUS_ONLY = vehicle("r97_wound_status_only", "wound_down", "private");
    await renderBoard([BOTH, DATE_ONLY, STATUS_ONLY]);
    expect(inColumn(BOTH, "wound_down")).toBe(true);
    expect(inColumn(DATE_ONLY, "open")).toBe(true);
    expect(inColumn(STATUS_ONLY, "wound_down")).toBe(true);
    for (const v of [BOTH, DATE_ONLY, STATUS_ONLY]) {
      expect(sentence(v)?.textContent, v.id).toBe(WOUND_DOWN_SENTENCE);
      expect(stageMenu(v), v.id).toBeNull();
      expect(requestButton(v), v.id).toBeNull();
      expect(makePrivate(v), v.id).toBeNull();
      expect(bdLine(v), v.id).toBeNull();
      expect(waitingLine(v), v.id).toBeNull();
      expect(readFailedLine(v), v.id).toBeNull();
      /* The card keeps its link to the vehicle. */
      expect(q("spv-manage", v)?.textContent, v.id).toBe("Manage in SPV Engine");
    }
    expect(sentence(BOTH)?.textContent).toBe("This vehicle is wound down. It is not listed on the Collective and a listing cannot be requested.");
    expect(screen.queryByText("Request Collective listing")).toBeNull();
    expect(screen.queryByText("Make Private")).toBeNull();
    nothingSent();
  });

  it("wound down with the date and a waiting request: the sentence, the waiting line and Withdraw", async () => {
    const WOUND = vehicle("r97_wound_waiting", "wound_down", "private", WOUND_DOWN_AT);
    await renderBoard([WOUND], { waiting: waitingFor(WOUND) });
    expect(sentence(WOUND)?.textContent).toBe(WOUND_DOWN_SENTENCE);
    expect(waitingLine(WOUND)?.textContent).toMatch(/^Submitted for review \(.+\)Withdraw$/);
    expect(withdraw(WOUND)?.textContent).toBe("Withdraw");
    expect((withdraw(WOUND) as HTMLButtonElement).disabled).toBe(false);
    expect(stageMenu(WOUND)).toBeNull();
    expect(requestButton(WOUND)).toBeNull();
    expect(makePrivate(WOUND)).toBeNull();
    await pressWithdraw(WOUND);
  });

  it("wound down, not listed, the listing-request read failed: the sentence and the line that says the state could not be read", async () => {
    const WOUND = vehicle("r97_wound_read_failed", "wound_down", "private", WOUND_DOWN_AT);
    /* The answer carries a request as well: the failed read is what is shown. */
    await renderBoard([WOUND], { waiting: waitingFor(WOUND), readError: "LISTING_REQUESTS_UNAVAILABLE" });
    expect(sentence(WOUND)?.textContent).toBe(WOUND_DOWN_SENTENCE);
    expect(readFailedLine(WOUND)?.textContent).toBe(READ_FAILED_LINE);
    expect(waitingLine(WOUND)).toBeNull();
    expect(withdraw(WOUND)).toBeNull();
    expect(requestButton(WOUND)).toBeNull();
    expect(makePrivate(WOUND)).toBeNull();
    /* The two lines are two elements: the sentence does not reuse the failed-read line. */
    expect(sentence(WOUND)).not.toBe(readFailedLine(WOUND));
  });
});

describe("the vehicle board · by seat", () => {
  const CLOSED = vehicle("r97_seat_closed", "closed", "private");
  const WOUND = vehicle("r97_seat_wound", "wound_down", "private", WOUND_DOWN_AT);
  const OPEN = vehicle("r97_seat_open", "open", "private");

  it("business development: Closed not listed and Wound down show the sentence and not the managing-partner line; an Open card still shows that line", async () => {
    dial.role = "bd";
    await renderBoard([CLOSED, WOUND, OPEN]);
    expect(sentence(CLOSED)?.textContent).toBe(CLOSED_SENTENCE);
    expect(sentence(WOUND)?.textContent).toBe(WOUND_DOWN_SENTENCE);
    expect(bdLine(CLOSED)).toBeNull();
    expect(bdLine(WOUND)).toBeNull();
    expect(bdLine(OPEN)?.textContent).toBe(BD_LINE);
    expect(screen.queryAllByText(BD_LINE)).toHaveLength(1);
    expect(sentence(OPEN)).toBeNull();
    /* This seat keeps the stage menu where a card has one, and is offered no request. */
    expect(stageMenu(CLOSED)).not.toBeNull();
    expect(stageMenu(WOUND)).toBeNull();
    expect(stageMenu(OPEN)).not.toBeNull();
    for (const v of [CLOSED, WOUND, OPEN]) expect(requestButton(v), v.id).toBeNull();
  });

  it("a seat without write rights: the sentence is shown on Closed not listed and on Wound down, and no control is shown", async () => {
    const LISTED = vehicle("r97_seat_listed", "open", "network");
    for (const seat of ["analyst", "viewer"]) {
      dial.role = seat;
      /* A waiting request and a listed vehicle are in the answer: this seat still gets no control. */
      await renderBoard([CLOSED, WOUND, OPEN, LISTED], { waiting: waitingFor(CLOSED, WOUND) });
      expect(sentence(CLOSED)?.textContent, seat).toBe(CLOSED_SENTENCE);
      expect(sentence(WOUND)?.textContent, seat).toBe(WOUND_DOWN_SENTENCE);
      expect(sentence(OPEN), seat).toBeNull();
      expect(sentence(LISTED), seat).toBeNull();
      for (const v of [CLOSED, WOUND, OPEN, LISTED]) {
        expect(stageMenu(v), `${seat} ${v.id}`).toBeNull();
        expect(makePrivate(v), `${seat} ${v.id}`).toBeNull();
        expect(requestButton(v), `${seat} ${v.id}`).toBeNull();
        expect(bdLine(v), `${seat} ${v.id}`).toBeNull();
        expect(waitingLine(v), `${seat} ${v.id}`).toBeNull();
        expect(withdraw(v), `${seat} ${v.id}`).toBeNull();
        expect(readFailedLine(v), `${seat} ${v.id}`).toBeNull();
        expect(screen.getByTestId(`spv-card-${v.id}`).querySelector("button, select"), `${seat} ${v.id}`).toBeNull();
      }
      cleanup();
      queryClient.clear();
    }
  });
});

describe("the vehicle board · the cards that are as they were", () => {
  it("Draft: the request button disabled with its tooltip. Open, Deployed, Distributing: the request button enabled, the stage menu as before", async () => {
    const DRAFT = vehicle("r97_asis_draft", "draft", "private");
    const NO_STATUS = vehicle("r97_asis_no_status", undefined, "private");
    const OPEN = vehicle("r97_asis_open", "open", "private");
    const DEPLOYED = vehicle("r97_asis_deployed", "deployed", "invite_only");
    const DISTRIBUTING = vehicle("r97_asis_distributing", "distributing", "private");
    await renderBoard([DRAFT, NO_STATUS, OPEN, DEPLOYED, DISTRIBUTING]);

    for (const v of [DRAFT, NO_STATUS]) {
      expect(requestButton(v)?.textContent, v.id).toBe("Request Collective listing");
      expect(requestButton(v)?.disabled, v.id).toBe(true);
      expect(requestButton(v)?.getAttribute("title"), v.id).toBe(DRAFT_TOOLTIP);
      expect(stageMenu(v)?.value, v.id).toBe("draft");
      expect(stageOptions(v), v.id).toEqual(["Draft", "Open"]);
      expect(inColumn(v, "draft"), v.id).toBe(true);
    }
    for (const v of [OPEN, DEPLOYED, DISTRIBUTING]) {
      expect(requestButton(v)?.textContent, v.id).toBe("Request Collective listing");
      expect(requestButton(v)?.disabled, v.id).toBe(false);
      expect(requestButton(v)?.getAttribute("title"), v.id).toBe(REVIEW_TOOLTIP);
      expect(stageMenu(v)?.value, v.id).toBe(v.status);
    }
    expect(stageOptions(OPEN)).toEqual(["Open", "Deployed", "Closed"]);
    expect(stageOptions(DEPLOYED)).toEqual(["Deployed", "Distributing"]);
    expect(stageOptions(DISTRIBUTING)).toEqual(["Distributing"]);
    for (const v of [DRAFT, NO_STATUS, OPEN, DEPLOYED, DISTRIBUTING]) {
      expect(sentence(v), v.id).toBeNull();
      expect(makePrivate(v), v.id).toBeNull();
      expect(waitingLine(v), v.id).toBeNull();
      expect(readFailedLine(v), v.id).toBeNull();
      expect(bdLine(v), v.id).toBeNull();
    }
    /* An enabled button still sends the request it sent before. */
    fireEvent.click(requestButton(OPEN)!);
    await waitFor(() => expect(calls("POST", requestUrl(OPEN))).toHaveLength(1));
    expect(calls("POST", requestUrl(OPEN))[0][2]).toEqual({ requestedScope: "network" });
  });
});

describe("the vehicle board · where the two sentences come from", () => {
  const CLOSED = vehicle("r97_text_closed", "closed", "private");
  const WOUND = vehicle("r97_text_wound", "wound_down", "private", WOUND_DOWN_AT);

  it("the seeded wording is shown when the guidance read answers nothing usable; an approved record replaces both sentences", async () => {
    /* The default stub answers `{}` to the guidance read, which is not a usable reply. */
    await renderBoard([CLOSED, WOUND]);
    await waitFor(() => expect(guidanceUrls().some((u) => keysAsked(u).includes(KEY_CLOSED))).toBe(true));
    expect(sentence(CLOSED)?.textContent).toBe(CLOSED_SENTENCE);
    expect(sentence(WOUND)?.textContent).toBe(WOUND_DOWN_SENTENCE);
    cleanup();
    queryClient.clear();

    /* The same when the read is refused outright. */
    const usual = apiRequestMock.getMockImplementation()!;
    apiRequestMock.mockImplementation(async (method: string, url: string, ...rest: unknown[]) => {
      if (url.startsWith("/api/guidance?")) throw new Error("503: guidance unavailable");
      return usual(method, url, ...rest);
    });
    await renderBoard([CLOSED, WOUND]);
    expect(sentence(CLOSED)?.textContent).toBe(CLOSED_SENTENCE);
    expect(sentence(WOUND)?.textContent).toBe(WOUND_DOWN_SENTENCE);
    cleanup();
    queryClient.clear();
    install();

    approved = {
      [KEY_CLOSED]: { title: null, body: "Approved closed sentence." },
      [KEY_WOUND_DOWN]: { title: null, body: "Approved wound-down sentence." },
    };
    await renderBoard([CLOSED, WOUND]);
    await waitFor(() => expect(sentence(CLOSED)?.textContent).toBe("Approved closed sentence."));
    await waitFor(() => expect(sentence(WOUND)?.textContent).toBe("Approved wound-down sentence."));
    expect(screen.queryByText(CLOSED_SENTENCE)).toBeNull();
    expect(screen.queryByText(WOUND_DOWN_SENTENCE)).toBeNull();
  });

  it("no guidance request is sent before the partner identity is known", async () => {
    dial.role = "pending";
    vehicles = [CLOSED, WOUND];
    const view = render(<QueryClientProvider client={queryClient}><PartnerPipeline /></QueryClientProvider>);
    /* Give every request that would be sent the time to be sent. */
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(guidanceUrls().filter((u) => keysAsked(u).some((k) => k === KEY_CLOSED || k === KEY_WOUND_DOWN))).toEqual([]);
    expect(screen.queryByTestId(`spv-card-${CLOSED.id}`)).toBeNull();

    /* Once the identity is known, the two keys are asked for, together, in one request. */
    dial.role = "managing_partner";
    view.rerender(<QueryClientProvider client={queryClient}><PartnerPipeline /></QueryClientProvider>);
    await screen.findByTestId(`spv-card-${CLOSED.id}`);
    await waitFor(() => expect(guidanceUrls().some((u) => keysAsked(u).includes(KEY_CLOSED))).toBe(true));
    const asking = guidanceUrls().filter((u) => keysAsked(u).some((k) => k === KEY_CLOSED || k === KEY_WOUND_DOWN));
    expect(asking).toHaveLength(1);
    expect(keysAsked(asking[0])).toEqual(expect.arrayContaining([KEY_CLOSED, KEY_WOUND_DOWN]));
    expect(new URLSearchParams(asking[0].slice(asking[0].indexOf("?") + 1)).get("audience")).toBe("partner");
  });
});

describe("the vehicle board · the state of a request is shown on its own", () => {
  it("listed and waiting together: an Open vehicle stored collective_only shows Make Private, the waiting line and Withdraw, and both presses send their request", async () => {
    const OPEN_LISTED = vehicle("r97_state_open_collective", "open", "collective_only");
    await renderBoard([OPEN_LISTED], { waiting: waitingFor(OPEN_LISTED) });
    expect(makePrivate(OPEN_LISTED)?.textContent).toBe("Make Private");
    expect(makePrivate(OPEN_LISTED)?.disabled).toBe(false);
    expect(waitingLine(OPEN_LISTED)?.textContent).toMatch(/^Submitted for review \(.+\)Withdraw$/);
    expect(withdraw(OPEN_LISTED)?.textContent).toBe("Withdraw");
    expect(sentence(OPEN_LISTED)).toBeNull();
    expect(requestButton(OPEN_LISTED)).toBeNull();
    expect(readFailedLine(OPEN_LISTED)).toBeNull();
    /* The control stands first, the state of the request under it, in one block. */
    expect(before(makePrivate(OPEN_LISTED)!, waitingLine(OPEN_LISTED)!)).toBe(true);
    expect(makePrivate(OPEN_LISTED)!.parentElement).toBe(waitingLine(OPEN_LISTED)!.parentElement);
    expect(stageOptions(OPEN_LISTED)).toEqual(["Open", "Deployed", "Closed"]);
    await pressWithdraw(OPEN_LISTED);
    await pressMakePrivate(OPEN_LISTED);
  });

  it("the same with the wind-down date: the wound-down sentence, no Make Private, the waiting line and Withdraw; a press on Withdraw sends the withdraw request", async () => {
    const WOUND_LISTED = vehicle("r97_state_wound_collective", "wound_down", "collective_only", WOUND_DOWN_AT);
    await renderBoard([WOUND_LISTED], { waiting: waitingFor(WOUND_LISTED) });
    expect(sentence(WOUND_LISTED)?.textContent).toBe(WOUND_DOWN_SENTENCE);
    expect(makePrivate(WOUND_LISTED)).toBeNull();
    expect(screen.queryByText("Make Private")).toBeNull();
    expect(waitingLine(WOUND_LISTED)?.textContent).toMatch(/^Submitted for review \(.+\)Withdraw$/);
    expect(withdraw(WOUND_LISTED)?.textContent).toBe("Withdraw");
    expect(stageMenu(WOUND_LISTED)).toBeNull();
    expect(requestButton(WOUND_LISTED)).toBeNull();
    await pressWithdraw(WOUND_LISTED);
    expect(calls("PATCH", patchUrl(WOUND_LISTED))).toHaveLength(0);
  });

  it("the read failed on a listed vehicle: an Open vehicle stored network shows Make Private and the line that says the state could not be read; no waiting line", async () => {
    const OPEN_NETWORK = vehicle("r97_state_open_network", "open", "network");
    await renderBoard([OPEN_NETWORK], { waiting: waitingFor(OPEN_NETWORK), readError: "LISTING_REQUESTS_UNAVAILABLE" });
    expect(makePrivate(OPEN_NETWORK)?.textContent).toBe("Make Private");
    expect(readFailedLine(OPEN_NETWORK)?.textContent).toBe(READ_FAILED_LINE);
    expect(waitingLine(OPEN_NETWORK)).toBeNull();
    expect(withdraw(OPEN_NETWORK)).toBeNull();
    expect(sentence(OPEN_NETWORK)).toBeNull();
    expect(requestButton(OPEN_NETWORK)).toBeNull();
    expect(before(makePrivate(OPEN_NETWORK)!, readFailedLine(OPEN_NETWORK)!)).toBe(true);
    await pressMakePrivate(OPEN_NETWORK);
  });

  it("wound down by the status only, listed, with a waiting request: Make Private, the waiting line and Withdraw; no sentence and no stage menu", async () => {
    const STATUS_ONLY_LISTED = vehicle("r97_state_status_only_network", "wound_down", "network");
    await renderBoard([STATUS_ONLY_LISTED], { waiting: waitingFor(STATUS_ONLY_LISTED) });
    expect(makePrivate(STATUS_ONLY_LISTED)?.textContent).toBe("Make Private");
    expect(makePrivate(STATUS_ONLY_LISTED)?.disabled).toBe(false);
    expect(waitingLine(STATUS_ONLY_LISTED)?.textContent).toMatch(/^Submitted for review \(.+\)Withdraw$/);
    expect(withdraw(STATUS_ONLY_LISTED)?.textContent).toBe("Withdraw");
    expect(sentence(STATUS_ONLY_LISTED)).toBeNull();
    expect(stageMenu(STATUS_ONLY_LISTED)).toBeNull();
    expect(requestButton(STATUS_ONLY_LISTED)).toBeNull();
    await pressMakePrivate(STATUS_ONLY_LISTED);
    await pressWithdraw(STATUS_ONLY_LISTED);
  });

  it("a status outside the six: no request button, no sentence and no managing-partner line; a waiting request and Make Private are shown as on any card", async () => {
    const ODD = vehicle("r97_state_odd_private", "paused", "private");
    const ODD_WAITING = vehicle("r97_state_odd_waiting", "paused", "invite_only");
    const ODD_LISTED = vehicle("r97_state_odd_network", "paused", "network");
    await renderBoard([ODD, ODD_WAITING, ODD_LISTED], { waiting: waitingFor(ODD_WAITING) });
    /* Not listed, managing partner. */
    expect(requestButton(ODD)).toBeNull();
    expect(sentence(ODD)).toBeNull();
    expect(bdLine(ODD)).toBeNull();
    expect(makePrivate(ODD)).toBeNull();
    expect(waitingLine(ODD)).toBeNull();
    expect(readFailedLine(ODD)).toBeNull();
    expect(inColumn(ODD, "draft")).toBe(true);
    /* Its stage menu is as it was: it has no option. */
    expect(stageMenu(ODD)).not.toBeNull();
    expect(stageOptions(ODD)).toEqual([]);
    /* The same with a waiting request. */
    expect(waitingLine(ODD_WAITING)?.textContent).toMatch(/^Submitted for review \(.+\)Withdraw$/);
    expect(withdraw(ODD_WAITING)?.textContent).toBe("Withdraw");
    expect(requestButton(ODD_WAITING)).toBeNull();
    expect(sentence(ODD_WAITING)).toBeNull();
    /* The same status, listed. */
    expect(makePrivate(ODD_LISTED)?.textContent).toBe("Make Private");
    expect(sentence(ODD_LISTED)).toBeNull();
    expect(screen.queryByText("Request Collective listing")).toBeNull();
    await pressWithdraw(ODD_WAITING);
    await pressMakePrivate(ODD_LISTED);
    cleanup();
    queryClient.clear();

    /* Business development, not listed: no managing-partner line either. */
    dial.role = "bd";
    await renderBoard([ODD]);
    expect(bdLine(ODD)).toBeNull();
    expect(screen.queryByText(BD_LINE)).toBeNull();
    expect(requestButton(ODD)).toBeNull();
    expect(sentence(ODD)).toBeNull();
  });
});

describe("the company board · a promotions answer that is not well formed", () => {
  const OTHER_DEAL = { ...DEAL, id: "r97_board_deal_two", dealName: "Made-up Deal Two" };
  /* A well-formed open referral on the second card. */
  const REFERRAL = { id: "r97_board_referral", pipelineDealId: OTHER_DEAL.id, promotionType: "capavate_referral", status: "pending", companyId: null, presentationState: "not_applicable" };
  const REFUSED = { title: PARTNER_WAVE_E_SEED["partner.workspace.remove.refused"].title, description: PARTNER_WAVE_E_SEED["partner.workspace.remove.pipeline_card.check_unavailable"].body };
  const promotionReads = () => calls("GET", "/api/partner/me/promotions").length;
  const removals = () => apiRequestMock.mock.calls.filter((c) => c[0] === "DELETE");
  const card = (id: string) => screen.queryByTestId(`deal-${id}`);
  const referredBadge = (id: string) => screen.queryByTestId(`badge-referred-${id}`);
  const removeButton = (id: string) => screen.queryByTestId(`remove-deal-${id}`);

  async function renderCompanyBoard() {
    deals = [DEAL, OTHER_DEAL];
    render(<QueryClientProvider client={queryClient}><PartnerPipeline /></QueryClientProvider>);
    await screen.findByTestId(`deal-${DEAL.id}`);
  }
  async function pressRemoveAndConfirm() {
    fireEvent.click(await screen.findByTestId(`remove-deal-${DEAL.id}`));
    await screen.findByTestId("remove-card-dialog");
    fireEvent.click(screen.getByTestId("remove-card-confirm"));
  }

  const NOT_WELL_FORMED: Array<[string, unknown]> = [
    ["a promotions field that is not a list", { promotions: { 0: REFERRAL } }],
    ["a list with a null entry", { promotions: [null] }],
  ];

  it("arriving on the read made after a removal settles: the board stays drawn, no promotion is drawn for it, and Remove still refuses at confirmation", async () => {
    for (const [, body] of NOT_WELL_FORMED) {
      promotionsBody = { promotions: [REFERRAL] };
      await renderCompanyBoard();
      /* The well-formed answer is drawn: the second card shows its referral and no Remove. */
      await waitFor(() => expect(referredBadge(OTHER_DEAL.id)).not.toBeNull());
      expect(removeButton(OTHER_DEAL.id)).toBeNull();

      /* From here every promotions read answers the body that is not well formed. */
      promotionsBody = body;
      const readsBefore = promotionReads();
      await pressRemoveAndConfirm();
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
      expect(toast).toHaveBeenLastCalledWith(REFUSED);
      expect(removals().length).toBe(0);
      /* One read at confirmation, one after the window settled. */
      await waitFor(() => expect(promotionReads()).toBe(readsBefore + 2));

      /* The answer has reached the page: the referral it no longer holds is no longer drawn. */
      await waitFor(() => expect(referredBadge(OTHER_DEAL.id)).toBeNull());
      /* The board is still drawn, with both cards and no promotion on either. */
      expect(screen.getByTestId("pipeline-kanban")).not.toBeNull();
      expect(card(DEAL.id)?.textContent).toContain(DEAL.dealName);
      expect(card(OTHER_DEAL.id)?.textContent).toContain(OTHER_DEAL.dealName);
      for (const d of [DEAL, OTHER_DEAL]) {
        expect(screen.queryByTestId(`deal-${d.id}-badges`)).toBeNull();
        expect(screen.queryByTestId(`remove-deal-blocked-${d.id}`)).toBeNull();
        expect(screen.queryByTestId(`remove-deal-check-unavailable-${d.id}`)).toBeNull();
      }

      /* Remove is offered, and a second press is refused at confirmation as the first was. */
      await waitFor(() => expect(screen.queryByTestId("remove-card-dialog")).toBeNull());
      await pressRemoveAndConfirm();
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(2));
      expect(toast).toHaveBeenLastCalledWith(REFUSED);
      expect(removals().length).toBe(0);
      expect(card(DEAL.id)).not.toBeNull();

      cleanup();
      queryClient.clear();
      toast.mockReset();
    }
  });

  it("arriving on the first read of the page: the board is drawn; a well-formed entry beside a null entry is still drawn", async () => {
    for (const [, body] of NOT_WELL_FORMED) {
      promotionsBody = body;
      await renderCompanyBoard();
      await waitFor(() => expect(removeButton(DEAL.id)).not.toBeNull());
      expect(card(OTHER_DEAL.id)?.textContent).toContain(OTHER_DEAL.dealName);
      expect(referredBadge(OTHER_DEAL.id)).toBeNull();
      expect(removeButton(OTHER_DEAL.id)).not.toBeNull();
      cleanup();
      queryClient.clear();
    }

    /* Only the entry that is not well formed is left out. */
    promotionsBody = { promotions: [null, REFERRAL] };
    await renderCompanyBoard();
    await waitFor(() => expect(referredBadge(OTHER_DEAL.id)).not.toBeNull());
    expect(removeButton(OTHER_DEAL.id)).toBeNull();
    expect(screen.getByTestId(`remove-deal-blocked-${OTHER_DEAL.id}`).textContent).toBe(PARTNER_WAVE_E_SEED["partner.workspace.remove.pipeline_card.blocked"].body);
    expect(removeButton(DEAL.id)).not.toBeNull();
  });
});
