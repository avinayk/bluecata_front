/**
 * WAVE S4e — investor InvitationDetail is a REAL mounted money caller.
 *
 * Mounted from the shipped page module on the decision tab with a stubbed
 * `fetch`. Proves, on rendered text and on the captured request body:
 *   • the label and the draft display use the round's RECORDED currency (CAD),
 *     not "USD";
 *   • the PATCH carries `currency: <round currency>` and the exact amount;
 *   • with no currency on record nothing is posted and the fixed copy renders;
 *   • a server `currency_mismatch` refusal is surfaced with both codes and no
 *     signature is created;
 *   • the local signature/toast describe the amount the SERVER accepted.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router, Route } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useTermSheetStore } from "@/lib/termsheet/store";
// WAVE S4e V2 — fixed copy under test (imported, never re-typed).
import {
  ROUND_MONEY_SUCCESS_TITLE, ROUND_MONEY_RECEIPT_UNVERIFIED, ROUND_MONEY_VIEW_MOVED,
} from "@/lib/roundMoneyInput";

class ResizeObserverStub { observe(): void {} unobserve(): void {} disconnect(): void {} }
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;
if (!(Element.prototype as unknown as { hasPointerCapture?: unknown }).hasPointerCapture) {
  (Element.prototype as unknown as { hasPointerCapture: () => boolean }).hasPointerCapture = () => false;
}
if (!(Element.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView) {
  (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {};
}

const toastSpy = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));
vi.mock("@/lib/realtimeSync", () => ({ useRealtimeSync: () => {}, realtimeSync: { start: () => {}, stop: () => {} } }));

const INV_ID = "inv_s4e_ui";
const ROUND_ID = "rnd_s4e_ui";
const COMPANY_ID = "co_s4e_ui";
vi.mock("@/lib/investor/investorSpine", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/lib/investor/investorSpine");
  const row = { id: "inv_s4e_ui", stage: "invited", raw: { id: "inv_s4e_ui", expiresAt: null } };
  return {
    ...actual,
    useInvestorSpine: () => ({ allInvitations: [row], pendingInvitations: [row], softCircledInvitations: [], isLoading: false, isError: false }),
  };
});

import InvitationDetail from "../InvitationDetail";

type Fact = { status: "recorded" | "not_recorded" | "unreadable"; value: unknown };
const absent: Fact = { status: "not_recorded", value: null };
const disclosure = () => ({
  status: "recorded", archived: false, instrument: { status: "recorded", value: "preferred" },
  proRata: absent, proRataMinimum: absent, liquidationPreference: absent, antiDilution: absent,
  boardComposition: absent, informationRights: absent, optionPoolPostPercent: absent, optionPoolMode: absent,
});
type Row = Record<string, any>;
function invitation(overrides: Row = {}): Row {
  return {
    id: INV_ID, companyId: COMPANY_ID,
    company: { id: COMPANY_ID, name: "Recorded Company", sector: "Biotechnology" },
    companyDisclosure: { status: "recorded" },
    round: { id: ROUND_ID, name: "Seed round", type: "seed", state: "open" },
    roundDisclosure: disclosure(),
    state: "sent", receivedAt: "2026-01-01T00:00:00Z", expiresAt: null, closeDate: null, roundState: "open",
    targetAmount: 250_000, raisedAmount: null, minTicket: 0, preMoney: null, postMoney: null, pricePerShare: null,
    currency: "CAD", instrument: "preferred",
    ...overrides,
  };
}
let current: Row = invitation();
let decisionRecord: Row = { invitationId: INV_ID, roundId: ROUND_ID, companyId: COMPANY_ID, state: "viewed", history: [], mim: [] };
let patchResponder: (body: Row) => { status: number; body: Row } = (body) => ({
  status: 200,
  body: { ok: true, record: { ...decisionRecord, state: "soft_circled", amount: body.amount, currency: body.currency, softCircleType: body.softCircleType }, bookMirror: "recorded", secondary: {} },
});
const patches: Row[] = [];
const response = (status: number, body: unknown): Response => ({
  ok: status >= 200 && status < 300, status, statusText: String(status),
  json: async () => body, text: async () => JSON.stringify(body), clone: () => response(status, body),
}) as unknown as Response;
function installFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "GET" && u === "/api/investor/invitations/inv_s4e_other") throw new TypeError("S4e test fixture: B invitation detail unavailable");
    if (u === `/api/investor/invitations/${INV_ID}`) return response(200, current);
    if (u === "/api/investor/invitations" || u.startsWith("/api/investor/invitations?")) return response(200, [current]);
    if (u.startsWith("/api/investor/ma/intelligence")) return response(200, { acquirerFitScore: 10 });
    if (u.includes("/api/auth/me")) return response(200, { id: "u_s4e_ui", displayName: "Investor", role: "investor", identity: { email: "inv@example.test" } });
    if (u.includes("/api/investor/compliance/accreditation-declaration")) return response(200, { accredited: true });
    if (u.includes("/api/investors/") && u.endsWith("/profile")) return response(200, { contact: { firstName: "Investor", lastName: "Test" } });
    if (u.startsWith(`/api/rounds/${ROUND_ID}/invitations/${INV_ID}/decision`)) {
      if (method === "PATCH") {
        const body = JSON.parse(String(init?.body ?? "{}"));
        patches.push(body);
        if (body.action === "view") return response(200, { ok: true, record: decisionRecord });
        const r = patchResponder(body);
        return response(r.status, r.body);
      }
      return response(200, { record: decisionRecord });
    }
    if (u === `/api/companies/${COMPANY_ID}/securities`) return response(200, []);
    if (u.startsWith(`/api/dataroom?companyId=${COMPANY_ID}`)) return response(200, []);
    if (u === `/api/investor/rounds/${ROUND_ID}/wire-instructions`) return response(404, { message: "Not found" });
    return response(404, { message: "Unknown test endpoint" });
  }));
}
function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, queryFn: getQueryFn({ on401: "returnNull" }) }, mutations: { retry: false } } });
  const { hook } = memoryLocation({ path: `/investor/invitations/${INV_ID}`, record: true });
  return render(
    <QueryClientProvider client={qc}><RoleProvider><TooltipProvider>
      <Router hook={hook}><Route path="/investor/invitations/:id"><InvitationDetail /></Route></Router>
    </TooltipProvider></RoleProvider></QueryClientProvider>,
  );
}
async function openDecisionTab() {
  await waitFor(() => screen.getByTestId("tab-decision"));
  const tab = screen.getByTestId("tab-decision");
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
  fireEvent.mouseUp(tab, { button: 0, ctrlKey: false });
  fireEvent.click(tab);
  await waitFor(() => expect(screen.getByTestId("tab-decision").getAttribute("aria-selected")).toBe("true"));
  await waitFor(() => screen.getByTestId("input-amount"));
}
function fillAndSubmit(amount: string) {
  fireEvent.change(screen.getByTestId("input-amount"), { target: { value: amount } });
  fireEvent.change(screen.getByTestId("input-investor-signer-name"), { target: { value: "Ada Investor" } });
  const ack = screen.getByTestId("checkbox-investor-ack");
  if (ack.getAttribute("data-state") !== "checked") fireEvent.click(ack);
  fireEvent.click(screen.getByTestId("button-submit-softcircle"));
}
const moneyPatches = () => patches.filter((p) => p.action === "soft_circle");

beforeEach(() => {
  current = invitation();
  decisionRecord = { invitationId: INV_ID, roundId: ROUND_ID, companyId: COMPANY_ID, state: "viewed", history: [], mim: [] };
  patches.length = 0;
  toastSpy.mockReset();
  localStorage.clear();
  useTermSheetStore.setState({ softCircleSigs: {} });
  installFetch();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("S4e · InvitationDetail money caller (mounted)", () => {
  it("labels and displays the draft in the round's recorded currency, not USD, and posts that currency with the exact amount", async () => {
    mount();
    await openDecisionTab();
    const panel = screen.getByRole("tabpanel");
    expect(panel.textContent).toContain("Investment amount (CAD)");
    expect(panel.textContent).not.toContain("Investment amount (USD)");
    expect(screen.getByTestId("text-softcircle-currency-rule").textContent).toContain("CAD");
    fillAndSubmit("1234.56");
    await waitFor(() => expect(moneyPatches()).toHaveLength(1));
    expect(moneyPatches()[0]).toMatchObject({ action: "soft_circle", amount: 1234.56, currency: "CAD", softCircleType: "indication" });
    expect(moneyPatches()[0]).not.toHaveProperty("amount", "1234.56");
    // The signature and the toast describe the ACCEPTED figure and currency.
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const success = toastSpy.mock.calls.map((c) => c[0]).find((t) => String(t.title).includes("recorded"));
    expect(success).toBeTruthy();
    expect(String(success.description)).toContain("1,234.56");
    const expectedCadToastAmount = new Intl.NumberFormat(undefined, { style: "currency", currency: "CAD" }).format(1234.56);
    const expectedUsdToastAmount = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }).format(1234.56);
    expect(String(success.description).startsWith(`${expectedCadToastAmount} · `)).toBe(true);
    expect(String(success.description).startsWith(`${expectedUsdToastAmount} · `)).toBe(false);
    const sig = useTermSheetStore.getState().softCircleSigs[`sc-${INV_ID}`];
    expect(sig).toBeTruthy();
    expect(sig.amount).toBe(1234.56);
    expect(sig.signature.intentText).toContain("CAD");
    expect(sig.signature.intentText).not.toContain("USD");
  });

  it("refuses locally with fixed copy and posts NOTHING when the round has no currency on record", async () => {
    current = invitation({ currency: null });
    mount();
    await openDecisionTab();
    const panel = screen.getByRole("tabpanel");
    expect(panel.textContent).not.toContain("Investment amount (USD)");
    expect(screen.getByTestId("text-softcircle-currency-rule").textContent).toMatch(/no currency|not recorded/i);
    fillAndSubmit("5000");
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(moneyPatches()).toHaveLength(0);
    const refusal = toastSpy.mock.calls.map((c) => c[0]).find((t) => t.variant === "destructive");
    expect(refusal?.title).toContain("no currency on record");
    expect(useTermSheetStore.getState().softCircleSigs[`sc-${INV_ID}`]).toBeUndefined();
  });

  it("refuses an amount that cannot be recorded exactly in a zero-decimal round currency without posting", async () => {
    current = invitation({ currency: "JPY" });
    mount();
    await openDecisionTab();
    expect(screen.getByRole("tabpanel").textContent).toContain("Investment amount (JPY)");
    fillAndSubmit("100.5");
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(moneyPatches()).toHaveLength(0);
    const refusal = toastSpy.mock.calls.map((c) => c[0]).find((t) => t.variant === "destructive");
    expect(refusal?.title).toContain("exactly");
  });

  it("surfaces a server currency_mismatch with both codes and signs nothing", async () => {
    patchResponder = () => ({
      status: 409,
      body: { error: "currency_mismatch", message: "The submitted currency does not match the round's recorded currency; nothing was converted.", recordedCurrency: "CAD", submittedCurrency: "USD", converted: false },
    });
    try {
      mount();
      await openDecisionTab();
      fillAndSubmit("1000");
      await waitFor(() => expect(moneyPatches()).toHaveLength(1));
      await waitFor(() => expect(toastSpy.mock.calls.some((c) => c[0].variant === "destructive")).toBe(true));
      const refusal = toastSpy.mock.calls.map((c) => c[0]).find((t) => t.variant === "destructive");
      expect(refusal?.title).toContain("does not match");
      expect(String(refusal?.description)).toContain("CAD");
      expect(String(refusal?.description)).toContain("USD");
      expect(useTermSheetStore.getState().softCircleSigs[`sc-${INV_ID}`]).toBeUndefined();
    } finally {
      patchResponder = (body) => ({
        status: 200,
        body: { ok: true, record: { ...decisionRecord, state: "soft_circled", amount: body.amount, currency: body.currency, softCircleType: body.softCircleType }, bookMirror: "recorded", secondary: {} },
      });
    }
  });

  it("does not sign a figure the server did not return", async () => {
    patchResponder = () => ({ status: 200, body: { ok: true, record: { ...decisionRecord, state: "soft_circled" } } });
    try {
      mount();
      await openDecisionTab();
      fillAndSubmit("1000");
      await waitFor(() => expect(moneyPatches()).toHaveLength(1));
      await waitFor(() => expect(toastSpy).toHaveBeenCalled());
      expect(useTermSheetStore.getState().softCircleSigs[`sc-${INV_ID}`]).toBeUndefined();
      /* WAVE S4e V2 — the strict receipt failure is announced with the FIXED
         unverified copy (destructive), never as a success carrying a figure. */
      const unverified = toastSpy.mock.calls.map((c) => c[0]).find((x) => x.title === ROUND_MONEY_RECEIPT_UNVERIFIED);
      expect(unverified?.variant).toBe("destructive");
      expect(toastSpy.mock.calls.some((c) => c[0].title === ROUND_MONEY_SUCCESS_TITLE)).toBe(false);
    } finally {
      patchResponder = (body) => ({
        status: 200,
        body: { ok: true, record: { ...decisionRecord, state: "soft_circled", amount: body.amount, currency: body.currency, softCircleType: body.softCircleType }, bookMirror: "recorded", secondary: {} },
      });
    }
  });
});

/* ------------------------------------------------------------------------ */
/* WAVE S4e V2 — captured submission, strict receipt, deferred identity      */
/* ------------------------------------------------------------------------ */
type Gate = { open: Promise<void>; release: () => void };
function gate(): Gate {
  let release!: () => void;
  const open = new Promise<void>((r) => { release = r; });
  return { open, release };
}
/** Hold every money PATCH until `g.release()`; every other request passes through unchanged. */
function deferMoneyPatches(g: Gate) {
  const base = globalThis.fetch;
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const method = (init?.method ?? "GET").toUpperCase();
    const out = await base(url as never, init);
    if (method === "PATCH" && String(init?.body ?? "").includes("\"soft_circle\"")) await g.open;
    return out;
  }));
}
function mountWithNav() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, queryFn: getQueryFn({ on401: "returnNull" }) }, mutations: { retry: false } } });
  const loc = memoryLocation({ path: `/investor/invitations/${INV_ID}`, record: true });
  const view = render(
    <QueryClientProvider client={qc}><RoleProvider><TooltipProvider>
      <Router hook={loc.hook}><Route path="/investor/invitations/:id"><InvitationDetail /></Route></Router>
    </TooltipProvider></RoleProvider></QueryClientProvider>,
  );
  return { ...view, navigate: loc.navigate };
}
const titles = () => toastSpy.mock.calls.map((c) => c[0].title as unknown);
const sigFor = (id: string) => useTermSheetStore.getState().softCircleSigs[`sc-${id}`];

describe("S4e V2 · InvitationDetail captured submission and strict receipt (mounted)", () => {
  it("drops a same-tick second click before any request: exactly one money PATCH, no __target in the body", async () => {
    mount();
    await openDecisionTab();
    fireEvent.change(screen.getByTestId("input-amount"), { target: { value: "1000" } });
    fireEvent.change(screen.getByTestId("input-investor-signer-name"), { target: { value: "Ada Investor" } });
    const ack = screen.getByTestId("checkbox-investor-ack");
    if (ack.getAttribute("data-state") !== "checked") fireEvent.click(ack);
    const btn = screen.getByTestId("button-submit-softcircle");
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(titles()).toContain(ROUND_MONEY_SUCCESS_TITLE));
    expect(moneyPatches()).toHaveLength(1);
    expect("__target" in moneyPatches()[0]).toBe(false);
    expect(moneyPatches()[0]).toMatchObject({ action: "soft_circle", amount: 1000, currency: "CAD", softCircleType: "indication" });
    expect(sigFor(INV_ID)?.amount).toBe(1000);
  });

  it("refuses a receipt whose identity is not the captured invitation: fixed unverified copy, nothing signed", async () => {
    patchResponder = (body) => ({
      status: 200,
      body: { ok: true, record: { ...decisionRecord, invitationId: "inv_someone_else", state: "soft_circled", amount: body.amount, currency: body.currency } },
    });
    try {
      mount();
      await openDecisionTab();
      fillAndSubmit("1000");
      await waitFor(() => expect(moneyPatches()).toHaveLength(1));
      await waitFor(() => expect(titles()).toContain(ROUND_MONEY_RECEIPT_UNVERIFIED));
      expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
      expect(sigFor(INV_ID)).toBeUndefined();
    } finally {
      patchResponder = (body) => ({
        status: 200,
        body: { ok: true, record: { ...decisionRecord, state: "soft_circled", amount: body.amount, currency: body.currency, softCircleType: body.softCircleType }, bookMirror: "recorded", secondary: {} },
      });
    }
  });

  it("refuses a receipt whose figures differ from the captured amount/currency, even when the identity matches", async () => {
    patchResponder = () => ({
      status: 200,
      body: { ok: true, record: { ...decisionRecord, state: "soft_circled", amount: 999, currency: "CAD" } },
    });
    try {
      mount();
      await openDecisionTab();
      fillAndSubmit("1000");
      await waitFor(() => expect(titles()).toContain(ROUND_MONEY_RECEIPT_UNVERIFIED));
      expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
      expect(sigFor(INV_ID)).toBeUndefined();
    } finally {
      patchResponder = (body) => ({
        status: 200,
        body: { ok: true, record: { ...decisionRecord, state: "soft_circled", amount: body.amount, currency: body.currency, softCircleType: body.softCircleType }, bookMirror: "recorded", secondary: {} },
      });
    }
  });

  it("states a failed secondary as not confirmed inside the success copy; the primary record is still signed", async () => {
    patchResponder = (body) => ({
      status: 200,
      body: {
        ok: true,
        record: { ...decisionRecord, state: "soft_circled", amount: body.amount, currency: body.currency, softCircleType: body.softCircleType },
        bookMirror: "recorded",
        secondary: { kvMirror: "failed", bookPublication: "recorded", sourceAttribution: "failed" },
      },
    });
    try {
      mount();
      await openDecisionTab();
      fillAndSubmit("1000");
      await waitFor(() => expect(titles()).toContain(ROUND_MONEY_SUCCESS_TITLE));
      const success = toastSpy.mock.calls.map((c) => c[0]).find((t) => t.title === ROUND_MONEY_SUCCESS_TITLE);
      expect(String(success?.description)).toContain("Recorded. Not confirmed: source attribution, secondary mirror.");
      expect(String(success?.description)).not.toContain("book publication");
      expect(sigFor(INV_ID)?.amount).toBe(1000);
    } finally {
      patchResponder = (body) => ({
        status: 200,
        body: { ok: true, record: { ...decisionRecord, state: "soft_circled", amount: body.amount, currency: body.currency, softCircleType: body.softCircleType }, bookMirror: "recorded", secondary: {} },
      });
    }
  });

  it("A→B→A: a response that arrives after the invitation identity moved and came back is acknowledged neutrally, never signed against the view", async () => {
    const g = gate();
    const track = holdMoneyResponse(g);
    const { qc, navigate } = mountWithNavOwned();
    await withSettlement(async () => {
      await openDecisionTab();
      fillAndSubmit("1000");
      await waitFor(() => expect(moneyPatches()).toHaveLength(1));
      navigate("/investor/invitations/inv_s4e_other");
      await waitFor(() => expect(screen.getByTestId("text-invitation-unavailable-id").textContent).toContain("inv_s4e_other"));
      navigate(`/investor/invitations/${INV_ID}`);
      await waitFor(() => {
        expect(screen.queryByTestId("panel-invitation-unavailable")).toBeNull();
        expect(screen.getByTestId("tab-decision")).toBeTruthy();
      });
      g.release();
      await waitFor(() => expect(titles()).toContain(ROUND_MONEY_VIEW_MOVED));
      expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
      expect(sigFor(INV_ID)).toBeUndefined();
      expect(moneyPatches()).toHaveLength(1);
    }, () => track.settle(qc));
  });

  it("unmount while the request is in flight: the late response signs nothing and announces no success", async () => {
    const g = gate();
    const track = holdMoneyResponse(g);
    const { view, qc } = mountWithNavOwned();
    await withSettlement(async () => {
      await openDecisionTab();
      fillAndSubmit("1000");
      await waitFor(() => expect(moneyPatches()).toHaveLength(1));
      view.unmount();
      g.release();
      await waitFor(() => expect(titles()).toContain(ROUND_MONEY_VIEW_MOVED));
      expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
      expect(sigFor(INV_ID)).toBeUndefined();
    }, () => track.settle(qc));
  });

});

const TERMINAL_TITLES: unknown[] = [ROUND_MONEY_SUCCESS_TITLE, ROUND_MONEY_VIEW_MOVED, ROUND_MONEY_RECEIPT_UNVERIFIED];
const terminalCount = () => titles().filter((t) => TERMINAL_TITLES.includes(t)).length;
type MoneyTrack = { requests: number; inflight: Promise<unknown>[]; terminalBase: number; settle: (qc: QueryClient) => Promise<void> };
function holdMoneyResponse(g: Gate): MoneyTrack {
  const base = globalThis.fetch;
  const track: MoneyTrack = { requests: 0, inflight: [], terminalBase: terminalCount(), settle: (qc) => settleTrack(g, track, qc) };
  const wrap = (out: Response): Response => {
    const t = <T,>(p: Promise<T>): Promise<T> => { track.inflight.push(p); return p; };
    return { ...out, json: () => t(out.json()), text: () => t(out.text()), clone: () => wrap(out.clone()) } as unknown as Response;
  };
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const method = (init?.method ?? "GET").toUpperCase();
    const isMoney = method === "PATCH" && String(init?.body ?? "").includes("\"soft_circle\"");
    const out = await base(url as never, init);
    if (!isMoney) return out;
    track.requests += 1;
    const held = (async () => { await g.open; return wrap(out); })();
    track.inflight.push(held);
    return held;
  }));
  return track;
}
async function settleTrack(g: Gate, track: MoneyTrack, qc: QueryClient) {
  g.release();
  let seen = -1;
  for (let pass = 0; seen !== track.inflight.length; pass += 1) {
    if (pass >= 32) throw new Error(`money settlement drain exceeded 32 passes (${track.inflight.length} tracked promises)`);
    seen = track.inflight.length;
    await Promise.allSettled(track.inflight.slice(0, seen));
  }
  await waitFor(() => {
    expect(qc.isMutating()).toBe(0);
    expect(terminalCount()).toBe(track.terminalBase + track.requests);
  });
}
async function withSettlement(run: () => Promise<void>, settle: () => Promise<void>): Promise<void> {
  let primaryPresent = false;
  let primary: unknown;
  try { await run(); } catch (e) { primaryPresent = true; primary = e; }
  try { await settle(); } catch (secondary) {
    if (primaryPresent) {
      throw Object.assign(new Error("primary assertion failed; money settlement also failed (errors ordered primary, secondary)"),
        { errors: [primary, secondary] });
    }
    throw secondary;
  }
  if (primaryPresent) throw primary;
}
function mountWithNavOwned() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, queryFn: getQueryFn({ on401: "returnNull" }) }, mutations: { retry: false } } });
  const loc = memoryLocation({ path: `/investor/invitations/${INV_ID}`, record: true });
  const view = render(
    <QueryClientProvider client={qc}><RoleProvider><TooltipProvider>
      <Router hook={loc.hook}><Route path="/investor/invitations/:id"><InvitationDetail /></Route></Router>
    </TooltipProvider></RoleProvider></QueryClientProvider>,
  );
  return { view, qc, navigate: loc.navigate };
}
const ackState = () => screen.getByTestId("checkbox-investor-ack").getAttribute("data-state");

describe("S4e V3 · InvitationDetail last-committed form gate (mounted)", () => {
  it("delayed receipt, form untouched: signed once on release and the acknowledgement resets", async () => {
    const g = gate();
    const track = holdMoneyResponse(g);
    const { qc } = mountWithNavOwned();
    await withSettlement(async () => {
      await openDecisionTab();
      fillAndSubmit("1000");
      await waitFor(() => expect(moneyPatches()).toHaveLength(1));
      expect(sigFor(INV_ID)).toBeUndefined();
      expect(ackState()).toBe("checked");
      await track.settle(qc);
      expect(titles()).toContain(ROUND_MONEY_SUCCESS_TITLE);
      expect(titles()).not.toContain(ROUND_MONEY_VIEW_MOVED);
      expect(sigFor(INV_ID)?.amount).toBe(1000);
      await waitFor(() => expect(ackState()).toBe("unchecked"));
      expect(moneyPatches()).toHaveLength(1);
    }, () => track.settle(qc));
  });

  it("note edited while the receipt is pending: neutral acknowledgment, nothing signed, no reset", async () => {
    const g = gate();
    const track = holdMoneyResponse(g);
    const { qc } = mountWithNavOwned();
    await withSettlement(async () => {
      await openDecisionTab();
      fillAndSubmit("1000");
      await waitFor(() => expect(moneyPatches()).toHaveLength(1));
      fireEvent.change(screen.getByTestId("input-note"), { target: { value: "late note" } });
      await waitFor(() => expect((screen.getByTestId("input-note") as HTMLTextAreaElement).value).toBe("late note"));
      await track.settle(qc);
      expect(titles()).toContain(ROUND_MONEY_VIEW_MOVED);
      expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
      expect(titles()).not.toContain(ROUND_MONEY_RECEIPT_UNVERIFIED);
      expect(sigFor(INV_ID)).toBeUndefined();
      expect(ackState()).toBe("checked");
      expect((screen.getByTestId("input-note") as HTMLTextAreaElement).value).toBe("late note");
      expect(moneyPatches()).toHaveLength(1);
    }, () => track.settle(qc));
  });

  it("A→B→A with real DOM markers: B then A render before release; the late receipt is neutral and signs nothing", async () => {
    const g = gate();
    const track = holdMoneyResponse(g);
    const { qc, navigate } = mountWithNavOwned();
    await withSettlement(async () => {
      await openDecisionTab();
      fillAndSubmit("1000");
      await waitFor(() => expect(moneyPatches()).toHaveLength(1));
      navigate("/investor/invitations/inv_s4e_other");
      await waitFor(() => expect(screen.getByTestId("text-invitation-unavailable-id").textContent).toContain("inv_s4e_other"));
      navigate(`/investor/invitations/${INV_ID}`);
      await waitFor(() => {
        expect(screen.queryByTestId("panel-invitation-unavailable")).toBeNull();
        expect(screen.getByTestId("tab-decision")).toBeTruthy();
      });
      expect(terminalCount()).toBe(0);
      await track.settle(qc);
      expect(titles()).toContain(ROUND_MONEY_VIEW_MOVED);
      expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
      expect(sigFor(INV_ID)).toBeUndefined();
      expect(moneyPatches()).toHaveLength(1);
    }, () => track.settle(qc));
  });
});
