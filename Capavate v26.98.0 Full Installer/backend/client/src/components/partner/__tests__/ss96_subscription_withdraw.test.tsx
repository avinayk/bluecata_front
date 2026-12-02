/**
 * Release 26.96.0 · Withdraw a subscription from the LPs tab, and the wind-down
 * panel's messages.
 *
 * The real `SpvDetailTabs` and the real `RemoveRecordDialog` are rendered. Only
 * the transport is stubbed. Three controls that sit under each LP row and are
 * not changed by this release (requirements, tax form, GP confirmation) are
 * replaced by markers that print what the row handed them, so the test can show
 * they still receive the subscription they receive today.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SpvDetailTabs, spvErrorMessage, type SpvDetail } from "../SpvDetailTabs";
import { ApiError } from "@/lib/queryClient";
import { partyReferenceLabel } from "@/lib/partnerDisplay";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

vi.mock("@/components/partner/managed/SubscriptionRequirementsPanel", () => ({
  SubscriptionRequirementsPanel: ({ subscriptionId }: { subscriptionId: string }) => (
    <div data-testid="marker-requirements" data-subscription-id={subscriptionId} />
  ),
}));
vi.mock("@/components/investor/TaxFormRecordCard", () => ({
  TaxFormRecordCard: ({ url }: { url: string }) => <div data-testid="marker-tax-form" data-url={url} />,
}));
vi.mock("@/components/partner/GpOfflineConfirmationPanel", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/GpOfflineConfirmationPanel")>(
    "@/components/partner/GpOfflineConfirmationPanel",
  );
  return {
    ...actual,
    GpOfflineConfirmationPanel: ({ subscriptionId }: { subscriptionId: string }) => (
      <div data-testid="marker-gp-confirm" data-subscription-id={subscriptionId} />
    ),
  };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}
function apiError(status: number, code: string): ApiError {
  return new ApiError(status, code, code, { error: code });
}

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

const SPV = "spv_55960000000000a1";
const INV = "u_ss96_investor";
const INV_2 = "u_ss96_second";
const ENT_A = "ent_ss96_alpha";
const ENT_B = "ent_ss96_beta";

const seed = (key: string) => PARTNER_WAVE_E_SEED[`partner.workspace.${key}`];

type SubRow = { id?: string; investorId: string; investorEntityId?: string | null; commitmentMinor: number; currency?: string | null; status: string };
type RegRow = { investorId: string; investorEntityId?: string | null; commitmentMinor: number; ownershipPct: number; status?: string | null };

function sub(id: string | undefined, entity: string | null, status: string, minor: number, currency: string | null = "USD", investorId = INV): SubRow {
  const row: SubRow = { investorId, investorEntityId: entity, commitmentMinor: minor, currency, status };
  if (id !== undefined) row.id = id;
  return row;
}
function reg(entity: string | null, status: string, minor: number, pct = 0.25, investorId = INV): RegRow {
  return { investorId, investorEntityId: entity, commitmentMinor: minor, ownershipPct: pct, status };
}

function detailOf(subscriptions: SubRow[], register: RegRow[], spvStatus = "open"): SpvDetail {
  return {
    spv: {
      status: spvStatus, jurisdiction: "delaware", lpVisibility: "own_only", closeDate: null,
      targetRaiseMinor: 100_000_00, terms: { vintage: 2026 }, revisionHash: null, updatedAt: null,
    },
    mandate: { mode: "deal_specific", sector: ["Fintech"], geography: ["United States"], stage: ["seed"] },
    fees: [],
    subscriptions,
    register,
    deployments: [], distributions: [], documents: [], transfers: [], capitalAccounts: [],
    closeSummary: { confirmedCount: 0, confirmedMinor: 0, targetMinor: 100_000_00, underTarget: true, shortfallMinor: 100_000_00, suggestedTargetMinor: 0, note: "" },
  } as unknown as SpvDetail;
}

type Handler = (method: string, url: string, body?: unknown) => Promise<Response> | Response | undefined;
let handler: Handler = () => undefined;
let guidance: Record<string, { title: string | null; body: string }> | null = null;

function install() {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    const own = await handler(method, url, body);
    if (own !== undefined) return own;
    if (guidance && url.startsWith("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = guidance[k];
        if (g) records[k] = { body: g.body, title: g.title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    }
    return jsonResponse({});
  });
}

const patches = () => apiRequestMock.mock.calls.filter((c) => c[0] === "PATCH");
const patchUrl = (id: string) => `/api/partner/me/spv/${SPV}/subscriptions/${id}`;
/** Answers each withdrawal the way the route does: the row, now withdrawn. */
const withdrawOk: Handler = (m, url) =>
  m === "PATCH" && url.startsWith(`/api/partner/me/spv/${SPV}/subscriptions/`)
    ? jsonResponse({ subscription: { id: url.split("/").pop(), status: "withdrawn" } })
    : undefined;

function mount(detail: SpvDetail, opts: { canWrite?: boolean; tab?: "lps" | "winddown"; currency?: string } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onChanged = vi.fn();
  const ui = (d: SpvDetail) => (
    <QueryClientProvider client={qc}>
      <SpvDetailTabs spvId={SPV} detail={d} currency={opts.currency ?? "USD"} canWrite={opts.canWrite ?? true} onChanged={onChanged} />
    </QueryClientProvider>
  );
  const utils = render(ui(detail));
  /* An inactive tab's panel is not mounted, so the tab is really opened. */
  const trigger = utils.container.querySelector<HTMLElement>(`[data-testid="spv-tab-${opts.tab ?? "lps"}"]`)!;
  fireEvent.mouseDown(trigger);
  fireEvent.click(trigger);
  return { ...utils, onChanged, refresh: (d: SpvDetail) => utils.rerender(ui(d)) };
}

const withdrawButtons = () => Array.from(document.querySelectorAll<HTMLElement>('[data-testid^="spv-lp-withdraw-"]'));
const rowsOf = (investorId: string) => Array.from(document.querySelectorAll<HTMLElement>(`[data-testid="spv-lp-row-${investorId}"]`));
const text = (el: Element | null) => (el?.textContent ?? "").replace(/\u00a0/g, " ");

async function openWindow(subId: string) {
  fireEvent.click(screen.getByTestId(`spv-lp-withdraw-${subId}`));
  await screen.findByTestId("withdraw-subscription-dialog");
}
async function confirmWindow() {
  fireEvent.click(screen.getByTestId("withdraw-subscription-confirm"));
  await waitFor(() => expect(toast).toHaveBeenCalled());
}

const DONE = { title: seed("remove.subscription.done").title, description: seed("remove.subscription.done").body };
const ALREADY_ENDED = { title: seed("remove.already_ended").title, description: seed("remove.already_ended").body };
const CHANGED = { title: seed("remove.changed").title, description: seed("remove.changed").body };
const UNCONFIRMED = { title: seed("remove.unconfirmed").title, description: seed("remove.unconfirmed").body };

beforeEach(() => {
  handler = () => undefined;
  guidance = null;
  toast.mockReset();
  apiRequestMock.mockReset();
  install();
});
afterEach(() => cleanup());

describe("Withdraw a subscription · which row gets the button", () => {
  it("one investor with a personal holding and two entity holdings: three rows, three buttons, each PATCH carrying its own id, the other holdings unchanged after one withdrawal", async () => {
    handler = withdrawOk;
    const subs = [
      sub("sub_personal", null, "committed", 250_000_00),
      sub("sub_alpha", ENT_A, "review", 40_000_00),
      sub("sub_beta", ENT_B, "soft_circled", 10_000_00),
    ];
    const register = [reg(null, "committed", 250_000_00, 0.8), reg(ENT_A, "review", 40_000_00, 0.15), reg(ENT_B, "soft_circled", 10_000_00, 0.05)];
    const view = mount(detailOf(subs, register));

    expect(rowsOf(INV).length).toBe(3);
    expect(withdrawButtons().map((b) => b.getAttribute("data-testid"))).toEqual([
      "spv-lp-withdraw-sub_personal", "spv-lp-withdraw-sub_alpha", "spv-lp-withdraw-sub_beta",
    ]);
    for (const b of withdrawButtons()) expect(b.textContent).toBe(seed("remove.subscription.button").body);
    /* Each of the three rows says which holding it is. */
    expect(text(screen.getByTestId(`spv-lp-row-holding-${INV}-personal`))).toBe(` · ${seed("remove.subscription.holding_personal").body}`);
    expect(text(screen.getByTestId(`spv-lp-row-holding-${INV}-${ENT_A}`))).toBe(` · ${seed("remove.subscription.holding_entity").body} ${partyReferenceLabel(ENT_A)}`);
    expect(text(screen.getByTestId(`spv-lp-row-holding-${INV}-${ENT_B}`))).toBe(` · ${seed("remove.subscription.holding_entity").body} ${partyReferenceLabel(ENT_B)}`);

    const [personalBefore, , betaBefore] = rowsOf(INV).map(text);

    /* The first entity holding. */
    await openWindow("sub_alpha");
    expect(text(screen.getByTestId("withdraw-subscription-which"))).toBe(
      `This subscription: Held through an entity ${partyReferenceLabel(ENT_A)} · under review — not a commitment · USD 40,000.00`,
    );
    await confirmWindow();
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(DONE);
    expect(view.onChanged).toHaveBeenCalledTimes(1);
    expect(patches().map((c) => [c[1], c[2]])).toEqual([[patchUrl("sub_alpha"), { to: "withdrawn" }]]);

    /* The list as the server now has it: the other two holdings are as they were. */
    subs[1] = sub("sub_alpha", ENT_A, "withdrawn", 40_000_00);
    view.refresh(detailOf([...subs], [register[0], register[2]]));
    await waitFor(() => expect(rowsOf(INV).length).toBe(2));
    expect(rowsOf(INV).map(text)).toEqual([personalBefore, betaBefore]);
    expect(withdrawButtons().map((b) => b.getAttribute("data-testid"))).toEqual(["spv-lp-withdraw-sub_personal", "spv-lp-withdraw-sub_beta"]);
    expect(toast).toHaveBeenCalledTimes(1);

    /* The second entity holding. */
    await openWindow("sub_beta");
    expect(text(screen.getByTestId("withdraw-subscription-which"))).toBe(
      `This subscription: Held through an entity ${partyReferenceLabel(ENT_B)} · soft-circled — not a commitment · USD 10,000.00`,
    );
    await confirmWindow();
    subs[2] = sub("sub_beta", ENT_B, "withdrawn", 10_000_00);
    view.refresh(detailOf([...subs], [register[0]]));
    await waitFor(() => expect(rowsOf(INV).length).toBe(1));

    /* The personal holding is now the investor's only row, so it reads as a one-holding row does. */
    expect(screen.queryByTestId(`spv-lp-row-holding-${INV}-personal`)).toBeNull();
    await openWindow("sub_personal");
    expect(text(screen.getByTestId("withdraw-subscription-which"))).toBe("This subscription: Personal holding · committed · USD 250,000.00");
    await confirmWindow();

    expect(patches().map((c) => [c[1], c[2]])).toEqual([
      [patchUrl("sub_alpha"), { to: "withdrawn" }],
      [patchUrl("sub_beta"), { to: "withdrawn" }],
      [patchUrl("sub_personal"), { to: "withdrawn" }],
    ]);
    expect(toast.mock.calls.map((c) => c[0])).toEqual([DONE, DONE, DONE]);
  });

  it("a historic withdrawn subscription plus a new one for the same investor: one button, on the new id", async () => {
    handler = withdrawOk;
    mount(detailOf(
      [sub("sub_old", null, "withdrawn", 5_000_00), sub("sub_new", null, "committed", 7_500_00)],
      [reg(null, "committed", 7_500_00, 1)],
    ));
    expect(rowsOf(INV).length).toBe(1);
    expect(withdrawButtons().map((b) => b.getAttribute("data-testid"))).toEqual(["spv-lp-withdraw-sub_new"]);
    /* One row for this investor, so the row itself is as it is today. */
    expect(screen.queryByTestId(`spv-lp-row-holding-${INV}-personal`)).toBeNull();
    await openWindow("sub_new");
    expect(text(screen.getByTestId("withdraw-subscription-which"))).toBe("This subscription: Personal holding · committed · USD 7,500.00");
    await confirmWindow();
    expect(patches().map((c) => c[1])).toEqual([patchUrl("sub_new")]);
  });

  it("two non-withdrawn subscriptions for the same investor and holding (bad data), and a subscription with no id: no button", () => {
    mount(detailOf(
      [
        sub("sub_dup_1", ENT_A, "committed", 1_000_00),
        sub("sub_dup_2", ENT_A, "review", 2_000_00),
        sub(undefined, null, "committed", 3_000_00, "USD", INV_2),
      ],
      [reg(ENT_A, "committed", 3_000_00, 0.5), reg(null, "committed", 3_000_00, 0.5, INV_2)],
    ));
    expect(rowsOf(INV).length).toBe(1);
    expect(rowsOf(INV_2).length).toBe(1);
    expect(withdrawButtons()).toEqual([]);
    /* The rows and their existing button are still there. */
    expect(screen.getByTestId(`spv-confirm-funds-open-${INV}`).textContent).toBe("Confirm funds");
    expect(screen.getByTestId(`spv-confirm-funds-open-${INV_2}`).textContent).toBe("Confirm funds");
  });

  it("an empty id: no button", () => {
    mount(detailOf([sub("", null, "committed", 3_000_00)], [reg(null, "committed", 3_000_00, 1)]));
    expect(rowsOf(INV).length).toBe(1);
    expect(withdrawButtons()).toEqual([]);
  });

  it("a blank currency: no Withdraw button", () => {
    for (const currency of ["", "   ", null, undefined]) {
      /* The last case is a row that carries no currency field at all. */
      const row: SubRow = { id: "sub_blank", investorId: INV, investorEntityId: null, commitmentMinor: 3_000_00, status: "committed" };
      if (currency !== undefined) row.currency = currency;
      mount(detailOf([row], [reg(null, "committed", 3_000_00, 1)]));
      expect(rowsOf(INV).length, String(currency)).toBe(1);
      expect(withdrawButtons(), String(currency)).toEqual([]);
      expect(screen.getByTestId(`spv-confirm-funds-open-${INV}`)).toBeTruthy();
      cleanup();
    }
  });

  it("shown only to a role that can write, beside Confirm funds", () => {
    const detail = detailOf([sub("sub_one", null, "committed", 3_000_00)], [reg(null, "committed", 3_000_00, 1)]);
    mount(detail, { canWrite: false });
    expect(rowsOf(INV).length).toBe(1);
    expect(withdrawButtons()).toEqual([]);
    expect(screen.queryByTestId(`spv-confirm-funds-open-${INV}`)).toBeNull();
    cleanup();

    mount(detail);
    const confirmFunds = screen.getByTestId(`spv-confirm-funds-open-${INV}`);
    const withdraw = screen.getByTestId("spv-lp-withdraw-sub_one");
    expect(confirmFunds.nextElementSibling).toBe(withdraw);
    /* The row's own line is unchanged for an investor with one holding. */
    expect(text(rowsOf(INV)[0])).toContain(`${partyReferenceLabel(INV)}: USD 3,000.00 (100.0%`);
    expect(text(screen.getByTestId(`spv-lp-row-stage-${INV}`))).toBe("[committed]");
  });

  it("a vehicle that is wound down still offers the button", () => {
    mount(detailOf([sub("sub_one", null, "committed", 3_000_00)], [reg(null, "committed", 3_000_00, 1)], "wound_down"));
    expect(withdrawButtons().map((b) => b.getAttribute("data-testid"))).toEqual(["spv-lp-withdraw-sub_one"]);
  });
});

describe("Withdraw a subscription · the window never moves to another subscription", () => {
  const S1 = sub("sub_s1", null, "committed", 12_000_00);
  const ROW = reg(null, "committed", 12_000_00, 1);

  it("replacement while open: the list refreshes with S1 withdrawn and S2 for the same holding; the window closes with \"already ended\", and no request carries S2", async () => {
    const view = mount(detailOf([S1], [ROW]));
    await openWindow("sub_s1");
    view.refresh(detailOf([{ ...S1, status: "withdrawn" }, sub("sub_s2", null, "committed", 12_000_00)], [ROW]));
    await waitFor(() => expect(screen.queryByTestId("withdraw-subscription-dialog")).toBeNull());
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(ALREADY_ENDED);
    expect(patches()).toEqual([]);
    /* The row's button is now the replacement's own; nothing was sent for it. */
    expect(withdrawButtons().map((b) => b.getAttribute("data-testid"))).toEqual(["spv-lp-withdraw-sub_s2"]);
    expect(view.onChanged).not.toHaveBeenCalled();
  });

  it("change while open: S1's amount changes in a refresh; the window closes with \"changed while open\", and no request is sent", async () => {
    const view = mount(detailOf([S1], [ROW]));
    await openWindow("sub_s1");
    view.refresh(detailOf([{ ...S1, commitmentMinor: 13_000_00 }], [{ ...ROW, commitmentMinor: 13_000_00 }]));
    await waitFor(() => expect(screen.queryByTestId("withdraw-subscription-dialog")).toBeNull());
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(CHANGED);
    expect(patches()).toEqual([]);
  });

  it("a refresh in which only the currency changes: the window closes with \"changed\", and no request is sent", async () => {
    const view = mount(detailOf([S1], [ROW]));
    await openWindow("sub_s1");
    view.refresh(detailOf([{ ...S1, currency: "CAD" }], [ROW]));
    await waitFor(() => expect(screen.queryByTestId("withdraw-subscription-dialog")).toBeNull());
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(CHANGED);
    expect(patches()).toEqual([]);
  });

  it.each([
    ["its stage changes", [{ ...S1, status: "wire_funded" }]],
    ["its holding changes", [{ ...S1, investorEntityId: ENT_A }]],
    ["it is no longer in the list", [sub("sub_s2", null, "committed", 12_000_00)]],
    ["the list is empty", []],
  ] as [string, SubRow[]][])("a refresh in which %s: the window closes with \"changed\", and no request is sent", async (_name, next) => {
    const view = mount(detailOf([S1], [ROW]));
    await openWindow("sub_s1");
    view.refresh(detailOf(next, [ROW]));
    await waitFor(() => expect(screen.queryByTestId("withdraw-subscription-dialog")).toBeNull());
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(CHANGED);
    expect(patches()).toEqual([]);
  });

  it("a refresh that changes nothing about S1 leaves the window as it is", async () => {
    const view = mount(detailOf([S1], [ROW]));
    await openWindow("sub_s1");
    const before = text(screen.getByTestId("withdraw-subscription-which"));
    /* A new list, another investor's row added, S1 itself the same. */
    view.refresh(detailOf([{ ...S1 }, sub("sub_other", null, "review", 1_000_00, "USD", INV_2)], [ROW, reg(null, "review", 1_000_00, 0.1, INV_2)]));
    await waitFor(() => expect(rowsOf(INV_2).length).toBe(1));
    expect(screen.getByTestId("withdraw-subscription-dialog")).toBeTruthy();
    expect(text(screen.getByTestId("withdraw-subscription-which"))).toBe(before);
    expect(toast).not.toHaveBeenCalled();
    expect(patches()).toEqual([]);
  });

  it("a refresh while the request is running: the window waits for the reply, and the reply is compared with S1", async () => {
    let answer: (r: Response) => void = () => {};
    handler = (m, url) => (m === "PATCH" && url === patchUrl("sub_s1") ? new Promise<Response>((resolve) => { answer = resolve; }) : undefined);
    const view = mount(detailOf([S1], [ROW]));
    await openWindow("sub_s1");
    fireEvent.click(screen.getByTestId("withdraw-subscription-confirm"));
    await waitFor(() => expect(patches().length).toBe(1));
    /* The list now shows S1 withdrawn and a replacement, while the request is still out. */
    view.refresh(detailOf([{ ...S1, status: "withdrawn" }, sub("sub_s2", null, "committed", 12_000_00)], [ROW]));
    await waitFor(() => expect(screen.getByTestId("spv-lp-withdraw-sub_s2")).toBeTruthy());
    expect(toast).not.toHaveBeenCalled();
    expect(screen.getByTestId("withdraw-subscription-dialog")).toBeTruthy();
    await act(async () => { answer(jsonResponse({ subscription: { id: "sub_s1", status: "withdrawn" } })); });
    await waitFor(() => expect(toast).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId("withdraw-subscription-dialog")).toBeNull());
    /* One message, the reply's own; nothing was sent for the replacement. */
    expect(toast.mock.calls.map((c) => c[0])).toEqual([DONE]);
    expect(patches().map((c) => c[1])).toEqual([patchUrl("sub_s1")]);
  });
});

describe("Withdraw a subscription · the window and its outcomes", () => {
  it("a subscription stored in CAD in a USD vehicle: the window shows CAD and its own amount", async () => {
    handler = withdrawOk;
    /* The register line carries the vehicle's figure; the subscription's own record is CAD 1,500.00. */
    mount(detailOf([sub("sub_cad", null, "committed", 1_500_00, "CAD")], [reg(null, "committed", 1_100_00, 1)]), { currency: "USD" });
    expect(text(rowsOf(INV)[0])).toContain("USD 1,100.00");
    await openWindow("sub_cad");
    const which = text(screen.getByTestId("withdraw-subscription-which"));
    expect(which).toBe("This subscription: Personal holding · committed · CAD 1,500.00");
    expect(which).not.toContain("USD");
    expect(which).not.toContain("1,100.00");
    await confirmWindow();
    expect(patches().map((c) => [c[1], c[2]])).toEqual([[patchUrl("sub_cad"), { to: "withdrawn" }]]);
    expect(toast).toHaveBeenCalledWith(DONE);
  });

  it("the window's text is the subscription's own, with no seat line", async () => {
    mount(detailOf([sub("sub_one", null, "committed", 3_000_00)], [reg(null, "committed", 3_000_00, 1)]));
    await openWindow("sub_one");
    expect(screen.getByText(seed("remove.subscription.dialog").title as string)).toBeTruthy();
    expect(screen.getByTestId("withdraw-subscription-does").textContent).toBe(seed("remove.subscription.dialog").body);
    expect(screen.getByTestId("withdraw-subscription-stays").textContent).toBe(seed("remove.subscription.stays").body);
    expect(screen.getByTestId("withdraw-subscription-undo").textContent).toBe(seed("remove.subscription.undo").body);
    expect(screen.queryByTestId("withdraw-subscription-extra")).toBeNull();
    /* Cancelling sends nothing. */
    fireEvent.click(screen.getByTestId("withdraw-subscription-cancel"));
    await waitFor(() => expect(screen.queryByTestId("withdraw-subscription-dialog")).toBeNull());
    expect(patches()).toEqual([]);
    expect(toast).not.toHaveBeenCalled();
  });

  it("a 200 reply with the row already withdrawn: shown as done", async () => {
    /* Another tab withdrew it first; the route answers 200 with the row as it now stands. */
    handler = (m, url) =>
      m === "PATCH" && url === patchUrl("sub_one")
        ? jsonResponse({ subscription: { id: "sub_one", spvId: SPV, investorId: INV, investorEntityId: null, commitmentMinor: 3_000_00, currency: "USD", status: "withdrawn" } })
        : undefined;
    const view = mount(detailOf([sub("sub_one", null, "committed", 3_000_00)], [reg(null, "committed", 3_000_00, 1)]));
    await openWindow("sub_one");
    await confirmWindow();
    expect(toast.mock.calls.map((c) => c[0])).toEqual([DONE]);
    await waitFor(() => expect(screen.queryByTestId("withdraw-subscription-dialog")).toBeNull());
    expect(view.onChanged).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["another subscription's id", { subscription: { id: "sub_other", status: "withdrawn" } }],
    ["a status that is not withdrawn", { subscription: { id: "sub_one", status: "committed" } }],
    ["no subscription", {}],
    ["an empty reply", null],
  ] as [string, unknown][])("a 200 reply with %s: \"couldn't confirm\", and the list is read again", async (_name, reply) => {
    handler = (m, url) => (m === "PATCH" && url === patchUrl("sub_one") ? jsonResponse(reply) : undefined);
    const view = mount(detailOf([sub("sub_one", null, "committed", 3_000_00)], [reg(null, "committed", 3_000_00, 1)]));
    await openWindow("sub_one");
    await confirmWindow();
    expect(toast.mock.calls.map((c) => c[0])).toEqual([UNCONFIRMED]);
    expect(view.onChanged).toHaveBeenCalledTimes(1);
  });

  it("a reply that never arrived: \"couldn't confirm\", and the list is read again", async () => {
    handler = (m, url) => {
      if (m === "PATCH" && url === patchUrl("sub_one")) throw new TypeError("Failed to fetch");
      return undefined;
    };
    const view = mount(detailOf([sub("sub_one", null, "committed", 3_000_00)], [reg(null, "committed", 3_000_00, 1)]));
    await openWindow("sub_one");
    await confirmWindow();
    expect(toast.mock.calls.map((c) => c[0])).toEqual([UNCONFIRMED]);
    expect(view.onChanged).toHaveBeenCalledTimes(1);
  });

  it("the write was not stored: \"Not saved\", the window stays open, and a second press sends the same id", async () => {
    let fail = true;
    handler = (m, url) => {
      if (m === "PATCH" && url === patchUrl("sub_one")) {
        if (fail) throw apiError(503, "WRITE_NOT_DURABLE");
        return jsonResponse({ subscription: { id: "sub_one", status: "withdrawn" } });
      }
      return undefined;
    };
    mount(detailOf([sub("sub_one", null, "committed", 3_000_00)], [reg(null, "committed", 3_000_00, 1)]));
    await openWindow("sub_one");
    await confirmWindow();
    expect(toast.mock.calls.map((c) => c[0])).toEqual([
      { variant: "destructive", title: seed("remove.not_saved").title, description: seed("remove.not_saved").body },
    ]);
    expect(screen.getByTestId("withdraw-subscription-dialog")).toBeTruthy();
    fail = false;
    await waitFor(() => expect((screen.getByTestId("withdraw-subscription-confirm") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("withdraw-subscription-confirm"));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(2));
    expect(toast.mock.calls[1][0]).toEqual(DONE);
    expect(patches().map((c) => c[1])).toEqual([patchUrl("sub_one"), patchUrl("sub_one")]);
  });

  it("the subscription is not there for this partner: \"Not available\"", async () => {
    handler = (m, url) => {
      if (m === "PATCH" && url === patchUrl("sub_one")) throw apiError(404, "SUBSCRIPTION_NOT_FOUND");
      return undefined;
    };
    mount(detailOf([sub("sub_one", null, "committed", 3_000_00)], [reg(null, "committed", 3_000_00, 1)]));
    await openWindow("sub_one");
    await confirmWindow();
    expect(toast.mock.calls.map((c) => c[0])).toEqual([
      { title: seed("remove.unavailable").title, description: seed("remove.unavailable").body },
    ]);
  });

  it("an approved guidance record wins over the bundled text", async () => {
    guidance = {
      "partner.workspace.remove.subscription.which": { title: "Subscription", body: "Approved which line:" },
      "partner.workspace.remove.subscription.holding_personal": { title: "Personal holding", body: "Approved personal" },
    };
    mount(detailOf([sub("sub_one", null, "committed", 3_000_00)], [reg(null, "committed", 3_000_00, 1)]));
    await openWindow("sub_one");
    await waitFor(() => expect(text(screen.getByTestId("withdraw-subscription-which"))).toBe("Approved which line: Approved personal · committed · USD 3,000.00"));
  });
});

describe("Withdraw a subscription · the row's other controls", () => {
  const ids = (testid: string) => Array.from(document.querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`)).map((el) => el.getAttribute("data-subscription-id"));
  const taxUrls = () => Array.from(document.querySelectorAll<HTMLElement>('[data-testid="marker-tax-form"]')).map((el) => el.getAttribute("data-url"));
  const taxUrl = (id: string) => `/api/partner/me/spv/${SPV}/subscriptions/${id}/tax-forms`;

  it("the requirements, tax-form and GP-confirm controls still receive the same `subscription.id` as today", () => {
    /* One holding: the row's subscription. */
    mount(detailOf([sub("sub_one", null, "soft_circled", 3_000_00)], [reg(null, "soft_circled", 3_000_00, 1)]));
    expect(ids("marker-requirements")).toEqual(["sub_one"]);
    expect(taxUrls()).toEqual([taxUrl("sub_one")]);
    expect(ids("marker-gp-confirm")).toEqual(["sub_one"]);
    expect(screen.getByTestId("spv-gp-confirm-sub_one")).toBeTruthy();
    expect(withdrawButtons().map((b) => b.getAttribute("data-testid"))).toEqual(["spv-lp-withdraw-sub_one"]);
    cleanup();

    /* A founder-confirmed row also carries the GP confirmation, as today. */
    mount(detailOf([sub("sub_fc", null, "founder_confirmed", 3_000_00)], [reg(null, "founder_confirmed", 3_000_00, 1)]));
    expect(ids("marker-gp-confirm")).toEqual(["sub_fc"]);
    cleanup();

    /* A committed row carries no GP confirmation, as today. */
    mount(detailOf([sub("sub_c", null, "committed", 3_000_00)], [reg(null, "committed", 3_000_00, 1)]));
    expect(ids("marker-requirements")).toEqual(["sub_c"]);
    expect(ids("marker-gp-confirm")).toEqual([]);
    cleanup();

    /* Several subscriptions for one investor: these three controls are still
       handed the investor's first subscription in the list, exactly as before
       this release. Only the Withdraw button uses the per-holding match. */
    mount(detailOf(
      [sub("sub_first", null, "soft_circled", 1_000_00), sub("sub_second", ENT_A, "committed", 2_000_00)],
      [reg(null, "soft_circled", 1_000_00, 0.3), reg(ENT_A, "committed", 2_000_00, 0.7)],
    ));
    expect(ids("marker-requirements")).toEqual(["sub_first", "sub_first"]);
    expect(taxUrls()).toEqual([taxUrl("sub_first"), taxUrl("sub_first")]);
    expect(ids("marker-gp-confirm")).toEqual(["sub_first", "sub_first"]);
    expect(withdrawButtons().map((b) => b.getAttribute("data-testid"))).toEqual(["spv-lp-withdraw-sub_first", "spv-lp-withdraw-sub_second"]);
    cleanup();

    /* A row with no usable Withdraw match still hands the three controls their subscription. */
    mount(detailOf([sub("sub_blank", null, "soft_circled", 3_000_00, "")], [reg(null, "soft_circled", 3_000_00, 1)]));
    expect(ids("marker-requirements")).toEqual(["sub_blank"]);
    expect(taxUrls()).toEqual([taxUrl("sub_blank")]);
    expect(ids("marker-gp-confirm")).toEqual(["sub_blank"]);
    expect(withdrawButtons()).toEqual([]);
  });

  it("Confirm funds still opens its own panel on the row", () => {
    mount(detailOf([sub("sub_one", null, "committed", 3_000_00)], [reg(null, "committed", 3_000_00, 1)]));
    fireEvent.click(screen.getByTestId(`spv-confirm-funds-open-${INV}`));
    expect(screen.getByTestId(`spv-confirm-funds-panel-${INV}`)).toBeTruthy();
    expect(screen.getByTestId(`spv-confirm-submit-${INV}`).textContent).toBe("Record confirmation");
    expect(screen.queryByTestId("withdraw-subscription-dialog")).toBeNull();
  });
});

describe("The wind-down panel · its explainer and its messages", () => {
  const OPEN = () => detailOf([], [], "open");
  const windDownUrl = `/api/partner/me/spv/${SPV}/wind-down`;
  const posts = () => apiRequestMock.mock.calls.filter((c) => c[0] === "POST" && c[1] === windDownUrl);

  function openPanel() {
    fireEvent.click(screen.getByTestId("spv-winddown-open"));
    return screen.getByTestId("spv-winddown-panel");
  }
  function typePhraseAndSubmit() {
    const submit = screen.getByTestId("spv-winddown-submit") as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("spv-winddown-confirm"), { target: { value: "WIND DOWN" } });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
  }

  it("the explainer comes from guidance, with the bundled text when guidance is unavailable", async () => {
    /* Guidance answers nothing usable: the bundled text. */
    mount(OPEN(), { tab: "winddown" });
    const panel = openPanel();
    expect(text(panel)).toContain(seed("wind_down.explainer").body);
    expect(text(panel)).not.toContain("This archives the SPV.");
    /* The typed phrase is still what enables the button. */
    expect(text(panel)).toContain("Type WIND DOWN to confirm");
    expect((screen.getByTestId("spv-winddown-submit") as HTMLButtonElement).disabled).toBe(true);
    cleanup();

    /* An approved record: its body. */
    guidance = { "partner.workspace.wind_down.explainer": { title: "Before you wind down", body: "Approved wind-down explainer." } };
    mount(OPEN(), { tab: "winddown" });
    const approved = openPanel();
    await waitFor(() => expect(text(approved)).toContain("Approved wind-down explainer."));
    expect(text(approved)).not.toContain(seed("wind_down.explainer").body);
    cleanup();

    /* The panel is still absent on a vehicle already wound down, and for a role that cannot write. */
    mount(detailOf([], [], "wound_down"), { tab: "winddown" });
    expect(screen.queryByTestId("spv-winddown-action")).toBeNull();
    cleanup();
    mount(OPEN(), { tab: "winddown", canWrite: false });
    expect(screen.queryByTestId("spv-winddown-action")).toBeNull();
  });

  it("done: the stored wind-down is reported with the guidance record", async () => {
    handler = (m, url) => (m === "POST" && url === windDownUrl ? jsonResponse({ spv: { id: SPV, status: "wound_down" } }) : undefined);
    const view = mount(OPEN(), { tab: "winddown" });
    openPanel();
    typePhraseAndSubmit();
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ title: seed("wind_down.done").title, description: seed("wind_down.done").body });
    expect(posts().length).toBe(1);
    expect(posts()[0][2]).toEqual({});
    expect(view.onChanged).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId("spv-winddown-panel")).toBeNull());
  });

  it("503 WRITE_NOT_DURABLE says \"Not saved\"; every other error keeps \"Could not wind down\"", async () => {
    handler = (m, url) => {
      if (m === "POST" && url === windDownUrl) throw apiError(503, "WRITE_NOT_DURABLE");
      return undefined;
    };
    const view = mount(OPEN(), { tab: "winddown" });
    openPanel();
    typePhraseAndSubmit();
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({ variant: "destructive", title: seed("remove.not_saved").title, description: seed("remove.not_saved").body });
    /* Nothing is said to be wound down, and the panel is still open to try again. */
    expect(view.onChanged).not.toHaveBeenCalled();
    expect(screen.getByTestId("spv-winddown-panel")).toBeTruthy();
    cleanup();

    for (const err of [
      apiError(409, "WIND_DOWN_USE_COMPLETE"),
      apiError(503, "SERVICE_UNAVAILABLE"),
      apiError(500, "WRITE_NOT_DURABLE"),
      new Error("Failed to fetch"),
    ]) {
      toast.mockReset();
      handler = (m, url) => {
        if (m === "POST" && url === windDownUrl) throw err;
        return undefined;
      };
      const other = mount(OPEN(), { tab: "winddown" });
      openPanel();
      typePhraseAndSubmit();
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
      expect(toast).toHaveBeenCalledWith({ variant: "destructive", title: "Could not wind down", description: spvErrorMessage(err) });
      expect(other.onChanged).not.toHaveBeenCalled();
      cleanup();
    }
  });
});
