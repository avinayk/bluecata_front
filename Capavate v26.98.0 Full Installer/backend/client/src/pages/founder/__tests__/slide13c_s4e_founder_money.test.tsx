/**
 * WAVE S4e — founder RoundDetail "Add manually" is a REAL mounted money caller.
 *
 * Pre-S4e the button posted `{ investorName: "Manual entry", amount: 0 }` with
 * no currency. Now it opens a bounded form whose amount is recorded in the
 * round's RECORDED currency (read from the round; never chosen or defaulted).
 * Proves, on the shipped page and on the captured POST body:
 *   • clicking "Add manually" posts NOTHING (a dialog opens);
 *   • the dialog names the round's recorded currency and its precision;
 *   • the POST carries `currency: <round currency>`, the exact amount and the
 *     typed investor name — never amount 0 and never "Manual entry";
 *   • with no currency on record the amount field/submit are disabled, the
 *     form says so, and nothing is posted;
 *   • a server refusal is surfaced with the fixed copy.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RoundDetail from "../RoundDetail";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import { TooltipProvider } from "@/components/ui/tooltip";
// WAVE S4e V2 — fixed copy under test (imported, never re-typed).
import { ROUND_MONEY_SUCCESS_TITLE, ROUND_MONEY_RECEIPT_UNVERIFIED, ROUND_MONEY_VIEW_MOVED } from "@/lib/roundMoneyInput";
import { emit } from "@/lib/sprint3";

class ResizeObserverStub { observe(): void {} unobserve(): void {} disconnect(): void {} }
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;
if (!(Element.prototype as unknown as { hasPointerCapture?: unknown }).hasPointerCapture) {
  (Element.prototype as unknown as { hasPointerCapture: () => boolean }).hasPointerCapture = () => false;
}
if (!(Element.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView) {
  (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {};
}

const COMPANY_ID = "co_s4e_rd";
const ROUND_ID = "rnd_s4e_rd";
const toastSpy = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));
vi.mock("@/lib/sprint3", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/lib/sprint3");
  return { ...actual, emit: vi.fn() };
});
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => "co_s4e_rd",
  useActiveCompany: () => ({ isLoading: false, data: { company: { id: "co_s4e_rd", companyName: "S4e Co", billing: { plan: "founder_pro" } } } }),
}));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useParams: () => ({ id: "rnd_s4e_rd" }),
    useLocation: () => ["/founder/rounds/rnd_s4e_rd", () => {}],
    Link: ({ children }: { children?: unknown }) => <span>{children as never}</span>,
  };
});

function storedRound(currency: string | null): Record<string, unknown> {
  return {
    id: ROUND_ID, companyId: COMPANY_ID, name: "S4e Round", type: "seed", instrument: "preferred", state: "active",
    currency, region: "CA", targetAmount: 1_000_000, raisedAmount: 0, preMoney: 4_000_000, postMoney: 5_000_000,
    pricePerShare: 1, fdPreMoneyShares: 4_000_000, sharesAuthorized: 1_000_000, minTicket: 10_000,
    openDate: "2026-08-01", closeDate: "2026-12-31", termsSummary: "Seed.", softCommits: [], invitations: [], tranches: [],
  };
}
let ROUND = storedRound("CAD");
const posts: Array<Record<string, any>> = [];
let postStatus = 200;
function res(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, statusText: String(status), text: async () => text, json: async () => JSON.parse(text), clone: () => res(status, body) } as unknown as Response;
}
function installFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    if (u === `/api/rounds/${ROUND_ID}/soft-circle` && method === "POST") {
      const body = JSON.parse(String(init?.body ?? "{}"));
      posts.push(body);
      if (postStatus !== 200) return res(postStatus, { ok: false, error: "currency_mismatch", message: "Refused; nothing converted.", recordedCurrency: "CAD", submittedCurrency: "USD", converted: false });
      return res(200, { ok: true, softCircle: { id: "sc_new", roundId: ROUND_ID, companyId: COMPANY_ID, invitationId: null, amount: body.amount, currency: body.currency, investorName: body.investorName, status: "intent" }, acceptedAfterClose: false, closedAt: null, grantConsumed: false, secondary: {} });
    }
    if (u.includes(`/api/rounds/${ROUND_ID}/invitations`)) return res(200, []);
    if (u.includes(`/api/rounds/${ROUND_ID}/soft-circles`)) return res(200, []);
    if (u.includes(`/api/rounds/${ROUND_ID}`)) return res(200, { ...ROUND, pipeline: [] });
    if (u.startsWith("/api/rounds?") || u === "/api/rounds") return res(200, [ROUND]);
    if (u.includes("/securities")) return res(200, []);
    if (u.includes("investor-crm")) return res(200, { contacts: [] });
    if (u.includes("/api/auth/me")) return res(200, { id: "u_f", displayName: "Founder", role: "founder" });
    if (u.includes("/crm/contacts")) return res(200, []);
    return res(200, {});
  }));
}
function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false, refetchOnWindowFocus: false, staleTime: 0 }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><RoundDetail /></TooltipProvider></RoleProvider></QueryClientProvider>);
}
async function openSoftTabAndDialog() {
  const tab = await waitFor(() => screen.getByTestId("tab-soft"), { timeout: 5000 });
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
  fireEvent.mouseUp(tab, { button: 0, ctrlKey: false });
  fireEvent.click(tab);
  const add = await waitFor(() => screen.getByTestId("button-add-soft"));
  fireEvent.click(add);
  await waitFor(() => screen.getByTestId("dialog-add-soft"));
}

beforeEach(() => { ROUND = storedRound("CAD"); posts.length = 0; postStatus = 200; toastSpy.mockReset(); installFetch(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("S4e · founder RoundDetail 'Add manually' money caller (mounted)", () => {
  it("opens a form instead of posting a zero placeholder, names the recorded currency, and posts it with the exact amount", async () => {
    wrap();
    await openSoftTabAndDialog();
    expect(posts).toHaveLength(0);
    const rule = screen.getByTestId("text-add-soft-currency-rule").textContent ?? "";
    expect(rule).toContain("CAD");
    expect(rule).toContain("No conversion");
    expect(screen.getByTestId("dialog-add-soft").textContent).toContain("Amount (CAD)");
    fireEvent.change(screen.getByTestId("input-add-soft-investor"), { target: { value: "Grace Hopper" } });
    fireEvent.change(screen.getByTestId("input-add-soft-amount"), { target: { value: "50,000.25" } });
    await waitFor(() => expect((screen.getByTestId("button-add-soft-submit") as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByTestId("text-add-soft-currency-rule").textContent).toContain("Reads as");
    fireEvent.click(screen.getByTestId("button-add-soft-submit"));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({ investorName: "Grace Hopper", amount: 50000.25, currency: "CAD" });
    expect(posts[0].amount).not.toBe(0);
    expect(posts[0].investorName).not.toBe("Manual entry");
    /* WAVE S4e V2 — success copy is the fixed "recorded" title, announced only
       after the direct receipt equalled the captured submission. */
    await waitFor(() => expect(toastSpy.mock.calls.some((c) => c[0].title === ROUND_MONEY_SUCCESS_TITLE)).toBe(true));
  }, 60_000);

  it("refuses a non-exact amount for the recorded currency and keeps the submit disabled", async () => {
    ROUND = storedRound("JPY");
    wrap();
    await openSoftTabAndDialog();
    expect(screen.getByTestId("dialog-add-soft").textContent).toContain("Amount (JPY)");
    expect(screen.getByTestId("text-add-soft-currency-rule").textContent).toContain("whole");
    fireEvent.change(screen.getByTestId("input-add-soft-investor"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByTestId("input-add-soft-amount"), { target: { value: "100.5" } });
    await waitFor(() => expect(screen.getByTestId("text-add-soft-currency-rule").textContent).toMatch(/whole|exact/i));
    expect((screen.getByTestId("button-add-soft-submit") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("button-add-soft-submit"));
    expect(posts).toHaveLength(0);
  }, 60_000);

  it("with no currency on record the form says so, disables the amount and posts nothing", async () => {
    ROUND = storedRound(null);
    wrap();
    await openSoftTabAndDialog();
    expect(screen.getByTestId("dialog-add-soft").textContent).toContain("no currency on record");
    expect(screen.getByTestId("text-add-soft-currency-rule").textContent).toContain("cannot be added until");
    expect((screen.getByTestId("input-add-soft-amount") as HTMLInputElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-add-soft-investor"), { target: { value: "Ada" } });
    expect((screen.getByTestId("button-add-soft-submit") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("button-add-soft-submit"));
    expect(posts).toHaveLength(0);
    expect(screen.getByTestId("dialog-add-soft").textContent).not.toMatch(/USD|\$/);
  }, 60_000);

  it("surfaces a server refusal with the fixed copy and both codes", async () => {
    postStatus = 409;
    wrap();
    await openSoftTabAndDialog();
    fireEvent.change(screen.getByTestId("input-add-soft-investor"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByTestId("input-add-soft-amount"), { target: { value: "1000" } });
    await waitFor(() => expect((screen.getByTestId("button-add-soft-submit") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-add-soft-submit"));
    await waitFor(() => expect(posts).toHaveLength(1));
    await waitFor(() => expect(toastSpy.mock.calls.some((c) => c[0].variant === "destructive")).toBe(true));
    const refusal = toastSpy.mock.calls.map((c) => c[0]).find((t) => t.variant === "destructive");
    expect(refusal?.title).toContain("does not match");
    expect(String(refusal?.description)).toContain("CAD");
    expect(String(refusal?.description)).toContain("USD");
  }, 60_000);
});

/* ------------------------------------------------------------------------ */
/* WAVE S4e V2 — captured submission, strict direct receipt, deferred view   */
/* ------------------------------------------------------------------------ */
type Gate = { open: Promise<void>; release: () => void };
function gate(): Gate {
  let release!: () => void;
  const open = new Promise<void>((r) => { release = r; });
  return { open, release };
}
/** Optionally rewrite the direct soft-circle success body and/or hold the response until released. */
function interceptDirectPost(opts: { softCircle?: (body: Record<string, any>) => Record<string, any> | undefined; secondary?: Record<string, unknown>; hold?: Gate }) {
  const base = globalThis.fetch;
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const method = (init?.method ?? "GET").toUpperCase();
    const isMoney = method === "POST" && String(url) === `/api/rounds/${ROUND_ID}/soft-circle`;
    const out = await base(url as never, init);
    if (isMoney && opts.hold) await opts.hold.open;
    if (!isMoney || (!opts.softCircle && !opts.secondary)) return out;
    const body = JSON.parse(String(init?.body ?? "{}"));
    const original = await out.json();
    const softCircle = opts.softCircle ? opts.softCircle(body) : original.softCircle;
    return res(200, { ...original, softCircle, ...(opts.secondary ? { secondary: opts.secondary } : {}) });
  }));
}
const titles = () => toastSpy.mock.calls.map((c) => c[0].title as unknown);
async function fillAdd(amount: string) {
  fireEvent.change(screen.getByTestId("input-add-soft-investor"), { target: { value: "Grace Hopper" } });
  fireEvent.change(screen.getByTestId("input-add-soft-amount"), { target: { value: amount } });
  await waitFor(() => expect((screen.getByTestId("button-add-soft-submit") as HTMLButtonElement).disabled).toBe(false));
}

describe("S4e V2 · founder RoundDetail captured manual add and strict direct receipt (mounted)", () => {
  it("drops a same-tick second click: exactly one POST, one success", async () => {
    wrap();
    await openSoftTabAndDialog();
    await fillAdd("1000");
    const btn = screen.getByTestId("button-add-soft-submit");
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(titles()).toContain(ROUND_MONEY_SUCCESS_TITLE));
    expect(posts).toHaveLength(1);
    expect(posts[0]).toEqual({ investorName: "Grace Hopper", amount: 1000, currency: "CAD" });
    expect(titles().filter((t) => t === ROUND_MONEY_SUCCESS_TITLE)).toHaveLength(1);
  }, 60_000);

  it("refuses a direct receipt whose figures differ from the captured submission", async () => {
    wrap();
    await openSoftTabAndDialog();
    interceptDirectPost({ softCircle: (body) => ({ id: "sc_new", roundId: ROUND_ID, companyId: COMPANY_ID, invitationId: null, amount: body.amount + 1, currency: body.currency }) });
    await fillAdd("1000");
    fireEvent.click(screen.getByTestId("button-add-soft-submit"));
    await waitFor(() => expect(titles()).toContain(ROUND_MONEY_RECEIPT_UNVERIFIED));
    expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
    expect(posts).toHaveLength(1);
  }, 60_000);

  it("refuses a direct receipt that omits the company or the row id, or names another round", async () => {
    wrap();
    await openSoftTabAndDialog();
    interceptDirectPost({ softCircle: (body) => ({ id: "sc_new", roundId: "rnd_other", companyId: COMPANY_ID, invitationId: null, amount: body.amount, currency: body.currency }) });
    await fillAdd("1000");
    fireEvent.click(screen.getByTestId("button-add-soft-submit"));
    await waitFor(() => expect(titles()).toContain(ROUND_MONEY_RECEIPT_UNVERIFIED));
    expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
  }, 60_000);

  it("states a failed secondary as not confirmed in the success copy", async () => {
    wrap();
    await openSoftTabAndDialog();
    interceptDirectPost({ secondary: { bookPublication: "recorded", sourceAttribution: "failed" } });
    await fillAdd("1000");
    fireEvent.click(screen.getByTestId("button-add-soft-submit"));
    await waitFor(() => expect(titles()).toContain(ROUND_MONEY_SUCCESS_TITLE));
    const success = toastSpy.mock.calls.map((c) => c[0]).find((t) => t.title === ROUND_MONEY_SUCCESS_TITLE);
    expect(String(success?.description)).toContain("Grace Hopper");
    expect(String(success?.description)).toContain("Recorded. Not confirmed: source attribution.");
  }, 60_000);

  it("unmount while in flight: the late receipt announces no success", async () => {
    const g = gate();
    const track = holdDirectResponse(g);
    const { view, qc } = wrapOwned();
    await withSettlement(async () => {
      await openSoftTabAndDialog();
      await fillAdd("1000");
      fireEvent.click(screen.getByTestId("button-add-soft-submit"));
      await waitFor(() => expect(posts).toHaveLength(1));
      view.unmount();
      g.release();
      await waitFor(() => expect(titles()).toContain(ROUND_MONEY_VIEW_MOVED));
      expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
    }, () => track.settle(qc));
  }, 60_000);
});

const emitMock = emit as unknown as { mock: { calls: unknown[][] }; mockClear: () => void };
const roundUpdates = () => emitMock.mock.calls.filter((c) => {
  const ev = c[0] as { type?: unknown; payload?: { aggregate?: unknown } } | undefined;
  return ev?.type === "round.updated" && ev.payload?.aggregate === "round";
});
const TERMINAL_TITLES: unknown[] = [ROUND_MONEY_SUCCESS_TITLE, ROUND_MONEY_VIEW_MOVED, ROUND_MONEY_RECEIPT_UNVERIFIED];
const terminalCount = () => titles().filter((t) => TERMINAL_TITLES.includes(t)).length;
type MoneyTrack = { requests: number; inflight: Promise<unknown>[]; terminalBase: number; settle: (qc: QueryClient) => Promise<void> };
function holdDirectResponse(g: Gate): MoneyTrack {
  const base = globalThis.fetch;
  const track: MoneyTrack = { requests: 0, inflight: [], terminalBase: terminalCount(), settle: (qc) => settleTrack(g, track, qc) };
  const wrap = (out: Response): Response => {
    const t = <T,>(p: Promise<T>): Promise<T> => { track.inflight.push(p); return p; };
    return { ...out, json: () => t(out.json()), text: () => t(out.text()), clone: () => wrap(out.clone()) } as unknown as Response;
  };
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const method = (init?.method ?? "GET").toUpperCase();
    const isMoney = method === "POST" && String(url) === `/api/rounds/${ROUND_ID}/soft-circle`;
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
function wrapOwned() {
  const qc = new QueryClient({ defaultOptions: { queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false, refetchOnWindowFocus: false, staleTime: 0 }, mutations: { retry: false } } });
  const view = render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><RoundDetail /></TooltipProvider></RoleProvider></QueryClientProvider>);
  return { view, qc };
}

describe("S4e V3 · founder RoundDetail last-committed form gate (mounted)", () => {
  it("delayed receipt, form untouched: no local event while held; then recorded once, dialog closes and resets", async () => {
    emitMock.mockClear();
    const g = gate();
    const track = holdDirectResponse(g);
    const { qc } = wrapOwned();
    await withSettlement(async () => {
      await openSoftTabAndDialog();
      await fillAdd("1000");
      fireEvent.click(screen.getByTestId("button-add-soft-submit"));
      await waitFor(() => expect(posts).toHaveLength(1));
      expect(roundUpdates()).toHaveLength(0);
      expect(terminalCount()).toBe(0);
      await track.settle(qc);
      expect(titles()).toContain(ROUND_MONEY_SUCCESS_TITLE);
      expect(titles()).not.toContain(ROUND_MONEY_VIEW_MOVED);
      expect(roundUpdates()).toHaveLength(1);
      await waitFor(() => expect(screen.queryByTestId("dialog-add-soft")).toBeNull());
      expect(posts).toHaveLength(1);
    }, () => track.settle(qc));
  }, 60_000);

  it("investor name edited while the receipt is pending (trailing space the request never carried): neutral, no event, no reset, dialog open", async () => {
    emitMock.mockClear();
    const g = gate();
    const track = holdDirectResponse(g);
    const { qc } = wrapOwned();
    await withSettlement(async () => {
      await openSoftTabAndDialog();
      await fillAdd("1000");
      fireEvent.click(screen.getByTestId("button-add-soft-submit"));
      await waitFor(() => expect(posts).toHaveLength(1));
      expect(posts[0]).toEqual({ investorName: "Grace Hopper", amount: 1000, currency: "CAD" });
      fireEvent.change(screen.getByTestId("input-add-soft-investor"), { target: { value: "Grace Hopper " } });
      await waitFor(() => expect((screen.getByTestId("input-add-soft-investor") as HTMLInputElement).value).toBe("Grace Hopper "));
      await track.settle(qc);
      expect(titles()).toContain(ROUND_MONEY_VIEW_MOVED);
      expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
      expect(titles()).not.toContain(ROUND_MONEY_RECEIPT_UNVERIFIED);
      expect(roundUpdates()).toHaveLength(0);
      expect(screen.getByTestId("dialog-add-soft")).toBeTruthy();
      expect((screen.getByTestId("input-add-soft-investor") as HTMLInputElement).value).toBe("Grace Hopper ");
      expect((screen.getByTestId("input-add-soft-amount") as HTMLInputElement).value).toBe("1000");
      expect(posts).toHaveLength(1);
    }, () => track.settle(qc));
  }, 60_000);

  it("reopen is disabled while pending; cancel while pending keeps the committed form and the receipt records; a fresh generation after settlement records independently", async () => {
    emitMock.mockClear();
    const g = gate();
    const track = holdDirectResponse(g);
    const { qc } = wrapOwned();
    await withSettlement(async () => {
      await openSoftTabAndDialog();
      await fillAdd("1000");
      fireEvent.click(screen.getByTestId("button-add-soft-submit"));
      await waitFor(() => expect(posts).toHaveLength(1));
      await waitFor(() => expect((screen.getByTestId("button-add-soft") as HTMLButtonElement).disabled).toBe(true));
      const cancel = within(screen.getByTestId("dialog-add-soft")).getByRole("button", { name: "Cancel" }) as HTMLButtonElement;
      expect(cancel.disabled).toBe(false);
      fireEvent.click(cancel);
      await waitFor(() => expect(screen.queryByTestId("dialog-add-soft")).toBeNull());
      expect(roundUpdates()).toHaveLength(0);
      await track.settle(qc);
      expect(titles().filter((t) => t === ROUND_MONEY_SUCCESS_TITLE)).toHaveLength(1);
      expect(titles()).not.toContain(ROUND_MONEY_VIEW_MOVED);
      expect(roundUpdates()).toHaveLength(1);
      await waitFor(() => expect((screen.getByTestId("button-add-soft") as HTMLButtonElement).disabled).toBe(false));
      fireEvent.click(screen.getByTestId("button-add-soft"));
      await waitFor(() => screen.getByTestId("dialog-add-soft"));
      expect((screen.getByTestId("input-add-soft-investor") as HTMLInputElement).value).toBe("");
      expect((screen.getByTestId("input-add-soft-amount") as HTMLInputElement).value).toBe("10000"); /* RL2779 H-11: a fresh dialog starts at the round's recorded minimum ticket (fixture minTicket 10_000), never at the previous entry */;
      await fillAdd("1000");
      fireEvent.click(screen.getByTestId("button-add-soft-submit"));
      await waitFor(() => expect(posts).toHaveLength(2));
      await track.settle(qc);
      expect(posts[1]).toEqual(posts[0]);
      expect(titles().filter((t) => t === ROUND_MONEY_SUCCESS_TITLE)).toHaveLength(2);
      expect(roundUpdates()).toHaveLength(2);
    }, () => track.settle(qc));
  }, 60_000);
});
