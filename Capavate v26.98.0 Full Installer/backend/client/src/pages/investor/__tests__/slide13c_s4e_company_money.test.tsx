/**
 * WAVE S4e — investor CompanyDetail "Your Decision" soft-circle form is a REAL
 * mounted money caller.
 *
 * Queries are answered through the QueryClient; the PATCH goes through the
 * shipped `apiRequest` → stubbed `fetch`, so the captured body is what the
 * page really sends. Proves:
 *   • the panel plainly identifies the RECORDED round currency and the picker
 *     opens on it (seven options retained);
 *   • the PATCH carries the round currency and the exact amount;
 *   • a picker value that differs from the round currency is refused LOCALLY
 *     with both codes, nothing posted, nothing signed;
 *   • with no currency on record nothing is posted;
 *   • the success toast states the amount the SERVER accepted.
 */
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
// WAVE S4e V2 — fixed copy under test (imported, never re-typed).
import {
  ROUND_MONEY_SUCCESS_TITLE, ROUND_MONEY_RECEIPT_UNVERIFIED, ROUND_MONEY_VIEW_MOVED, ROUND_MONEY_CURRENCY_RULE,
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
vi.mock("@/lib/esign/ses", async () => {
  const actual = await vi.importActual<typeof import("@/lib/esign/ses")>("@/lib/esign/ses");
  return { ...actual, captureSessionMetadata: vi.fn(actual.captureSessionMetadata), signSES: vi.fn(actual.signSES) };
});
vi.mock("@/lib/entitlement", async () => {
  const actual = await vi.importActual<typeof import("@/lib/entitlement")>("@/lib/entitlement");
  return {
    ...actual,
    RequireEntitlement: ({ children }: { children: ReactNode }) => <>{children}</>,
    useEntitlement: () => ({ data: { identity: { email: "inv@example.test" } }, isLoading: false, isError: false }),
  };
});
vi.mock("@/components/AppShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/AppShell")>("@/components/AppShell");
  return {
    ...actual,
    PageBody: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    PageHeader: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  };
});

import InvestorCompanyDetail from "../CompanyDetail";
import { captureSessionMetadata, signSES } from "@/lib/esign/ses";

const COMPANY_ID = "co_s4e_cd";
const ROUND_ID = "rnd_s4e_cd";
const INV_ID = "inv_s4e_cd";
const COMPANY = { id: COMPANY_ID, name: "Hydra Labs", sector: "fintech", stage: "seed" };

function invitation(currency: string | null) {
  return {
    id: INV_ID,
    company: { id: COMPANY_ID, name: "Hydra Labs", sector: "fintech" },
    round: { id: ROUND_ID, name: "Seed", type: "priced", state: "open" },
    state: "pending", receivedAt: "2026-01-01T00:00:00Z", expiresAt: null,
    minTicket: 25000, targetAmount: 2000000, raisedAmount: 0, preMoney: 8000000, postMoney: 10000000, pricePerShare: 1.25,
    currency,
  };
}
const patches: Array<Record<string, any>> = [];
let patchStatus = 200;
const response = (status: number, body: unknown): Response => ({
  ok: status >= 200 && status < 300, status, statusText: String(status),
  json: async () => body, text: async () => JSON.stringify(body), clone: () => response(status, body),
}) as unknown as Response;
function installFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    if (u.startsWith(`/api/rounds/${ROUND_ID}/invitations/${INV_ID}/decision`) && method === "PATCH") {
      const body = JSON.parse(String(init?.body ?? "{}"));
      patches.push(body);
      if (body.action === "view") return response(200, { ok: true, record: { state: "viewed" } });
      if (patchStatus !== 200) return response(patchStatus, { error: "currency_mismatch", message: "Refused; nothing converted.", recordedCurrency: "CAD", submittedCurrency: "USD", converted: false });
      return response(200, { ok: true, record: { invitationId: INV_ID, roundId: ROUND_ID, companyId: COMPANY_ID, state: "soft_circled", amount: body.amount, currency: body.currency }, bookMirror: "recorded", secondary: {} });
    }
    return response(404, { message: "Unknown test endpoint" });
  }));
}
function renderDecisionTab(currency: string | null) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: (async ({ queryKey }: { queryKey: readonly unknown[] }) => {
          const key = queryKey.map(String).join("/");
          if (key.includes("/api/investor/invitations")) return [invitation(currency)];
          if (key.includes("/api/companies")) return COMPANY;
          if (key.includes("/decision")) return { invitationId: INV_ID, roundId: ROUND_ID, companyId: COMPANY_ID, state: "viewed", history: [], mim: [] };
          return [];
        }) as never,
      },
      mutations: { retry: false },
    },
  });
  window.history.pushState({}, "", `/investor/companies/${COMPANY_ID}?tab=your-decision`);
  return render(
    <QueryClientProvider client={qc}><RoleProvider><TooltipProvider>
      <InvestorCompanyDetail companyIdOverride={COMPANY_ID} />
    </TooltipProvider></RoleProvider></QueryClientProvider>,
  );
}
const moneyPatches = () => patches.filter((p) => p.action === "soft_circle");
async function fillAndSubmit(amount: string) {
  await screen.findByTestId("input-sc-amount");
  fireEvent.change(screen.getByTestId("input-sc-amount"), { target: { value: amount } });
  fireEvent.change(screen.getByTestId("input-sc-signer"), { target: { value: "Ada Investor" } });
  await waitFor(() => expect((screen.getByTestId("button-submit-softcircle") as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByTestId("button-submit-softcircle"));
}

beforeEach(() => { onlineManager.setOnline(true); patches.length = 0; patchStatus = 200; toastSpy.mockReset(); installFetch(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); onlineManager.setOnline(true); });

describe("S4e · CompanyDetail money caller (mounted)", () => {
  it("identifies the recorded round currency, opens the picker on it and posts it with the exact amount", async () => {
    renderDecisionTab("CAD");
    expect(await screen.findByText("Term sheet preview")).toBeTruthy();
    expect(screen.getByTestId("text-sc-currency-recorded").textContent).toContain("Recorded round currency: CAD");
    expect(screen.getByTestId("select-sc-currency").textContent).toContain("CAD"); // picker retained, opened on the round's denomination
    await fillAndSubmit("1234.56");
    await waitFor(() => expect(moneyPatches()).toHaveLength(1));
    expect(moneyPatches()[0]).toMatchObject({ action: "soft_circle", amount: 1234.56, currency: "CAD", softCircleType: "indication" });
    await waitFor(() => expect(toastSpy.mock.calls.some((c) => String(c[0].title).includes("recorded"))).toBe(true));
    const success = toastSpy.mock.calls.map((c) => c[0]).find((t) => String(t.title).includes("recorded"));
    expect(String(success.description)).toContain("1,234.56");
    const expectedCadToastAmount = new Intl.NumberFormat(undefined, { style: "currency", currency: "CAD" }).format(1234.56);
    const expectedUsdToastAmount = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }).format(1234.56);
    expect(String(success.description).startsWith(`${expectedCadToastAmount} · `)).toBe(true);
    expect(String(success.description).startsWith(`${expectedUsdToastAmount} · `)).toBe(false);
  });

  it("refuses locally when the picker differs from the recorded round currency: both codes, nothing posted", async () => {
    // XAF is a real code the round can be recorded in but is not among the
    // seven picker options, so the picker falls back to "USD" ≠ round currency.
    renderDecisionTab("XAF");
    expect(await screen.findByText("Term sheet preview")).toBeTruthy();
    expect(screen.getByTestId("text-sc-currency-recorded").textContent).toContain("XAF");
    expect(screen.getByTestId("text-sc-currency-recorded").textContent).toContain("USD is selected");
    await fillAndSubmit("1000");
    await waitFor(() => expect(toastSpy.mock.calls.some((c) => c[0].variant === "destructive")).toBe(true));
    expect(moneyPatches()).toHaveLength(0);
    const refusal = toastSpy.mock.calls.map((c) => c[0]).find((t) => t.variant === "destructive");
    expect(refusal?.title).toContain("does not match");
    expect(String(refusal?.description)).toContain("XAF");
    expect(String(refusal?.description)).toContain("USD");
    expect(String(refusal?.description)).toContain("No conversion");
  });

  it("posts nothing when the round has no currency on record", async () => {
    renderDecisionTab(null);
    expect(await screen.findByText("Term sheet preview")).toBeTruthy();
    expect(screen.getByTestId("text-sc-currency-recorded").textContent).toContain("none on record");
    await fillAndSubmit("1000");
    await waitFor(() => expect(toastSpy.mock.calls.some((c) => c[0].variant === "destructive")).toBe(true));
    expect(moneyPatches()).toHaveLength(0);
    const refusal = toastSpy.mock.calls.map((c) => c[0]).find((t) => t.variant === "destructive");
    expect(refusal?.title).toContain("no currency on record");
  });

  it("surfaces a server mismatch refusal with the fixed copy", async () => {
    patchStatus = 409;
    renderDecisionTab("CAD");
    expect(await screen.findByText("Term sheet preview")).toBeTruthy();
    await fillAndSubmit("1000");
    await waitFor(() => expect(moneyPatches()).toHaveLength(1));
    await waitFor(() => expect(toastSpy.mock.calls.some((c) => c[0].variant === "destructive")).toBe(true));
    const refusal = toastSpy.mock.calls.map((c) => c[0]).find((t) => t.variant === "destructive");
    expect(refusal?.title).toContain("does not match");
    expect(String(refusal?.description)).toContain("CAD");
    expect(String(refusal?.description)).toContain("USD");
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
/** Optionally rewrite the money PATCH success record and/or hold the response until released. */
function interceptMoneyPatch(opts: { record?: (body: Record<string, any>) => Record<string, any>; secondary?: Record<string, unknown>; hold?: Gate }) {
  const base = globalThis.fetch;
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const method = (init?.method ?? "GET").toUpperCase();
    const isMoney = method === "PATCH" && String(init?.body ?? "").includes("\"soft_circle\"");
    const res = await base(url as never, init);
    if (isMoney && opts.hold) await opts.hold.open;
    if (!isMoney || (!opts.record && !opts.secondary)) return res;
    const body = JSON.parse(String(init?.body ?? "{}"));
    const original = await res.json();
    const record = opts.record ? opts.record(body) : original.record;
    return response(200, { ...original, record, ...(opts.secondary ? { secondary: opts.secondary } : {}) });
  }));
}
const titles = () => toastSpy.mock.calls.map((c) => c[0].title as unknown);

describe("S4e V2 · CompanyDetail captured submission and strict receipt (mounted)", () => {
  it("prints the fixed currency rule under the picker — no conversion, recorded currency only", async () => {
    renderDecisionTab("CAD");
    expect(await screen.findByText("Term sheet preview")).toBeTruthy();
    const rule = screen.getByTestId("text-sc-currency-delivery-rule").textContent ?? "";
    expect(rule).toContain("denominated in CAD");
    expect(rule).toContain(ROUND_MONEY_CURRENCY_RULE);
  });

  it("drops a same-tick second click: exactly one money PATCH, one success", async () => {
    renderDecisionTab("CAD");
    expect(await screen.findByText("Term sheet preview")).toBeTruthy();
    await screen.findByTestId("input-sc-amount");
    fireEvent.change(screen.getByTestId("input-sc-amount"), { target: { value: "1000" } });
    fireEvent.change(screen.getByTestId("input-sc-signer"), { target: { value: "Ada Investor" } });
    await waitFor(() => expect((screen.getByTestId("button-submit-softcircle") as HTMLButtonElement).disabled).toBe(false));
    const btn = screen.getByTestId("button-submit-softcircle");
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(titles()).toContain(ROUND_MONEY_SUCCESS_TITLE));
    expect(moneyPatches()).toHaveLength(1);
    expect(titles().filter((t) => t === ROUND_MONEY_SUCCESS_TITLE)).toHaveLength(1);
  });

  it("refuses a receipt for a different invitation with the fixed unverified copy and no success", async () => {
    renderDecisionTab("CAD");
    expect(await screen.findByText("Term sheet preview")).toBeTruthy();
    interceptMoneyPatch({ record: (body) => ({ invitationId: "inv_other", roundId: ROUND_ID, companyId: COMPANY_ID, state: "soft_circled", amount: body.amount, currency: body.currency }) });
    await fillAndSubmit("1000");
    await waitFor(() => expect(titles()).toContain(ROUND_MONEY_RECEIPT_UNVERIFIED));
    expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
  });

  it("refuses a receipt that omits the company identity", async () => {
    renderDecisionTab("CAD");
    expect(await screen.findByText("Term sheet preview")).toBeTruthy();
    interceptMoneyPatch({ record: (body) => ({ invitationId: INV_ID, roundId: ROUND_ID, state: "soft_circled", amount: body.amount, currency: body.currency }) });
    await fillAndSubmit("1000");
    await waitFor(() => expect(titles()).toContain(ROUND_MONEY_RECEIPT_UNVERIFIED));
    expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
  });

  it("refuses a receipt whose figures differ from the captured submission", async () => {
    renderDecisionTab("CAD");
    expect(await screen.findByText("Term sheet preview")).toBeTruthy();
    interceptMoneyPatch({ record: () => ({ invitationId: INV_ID, roundId: ROUND_ID, companyId: COMPANY_ID, state: "soft_circled", amount: 1000, currency: "USD" }) });
    await fillAndSubmit("1000");
    await waitFor(() => expect(titles()).toContain(ROUND_MONEY_RECEIPT_UNVERIFIED));
    expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
  });

  it("states a failed secondary as not confirmed in the success copy", async () => {
    renderDecisionTab("CAD");
    expect(await screen.findByText("Term sheet preview")).toBeTruthy();
    interceptMoneyPatch({ secondary: { kvMirror: "recorded", bookPublication: "failed", sourceAttribution: "recorded" } });
    await fillAndSubmit("1000");
    await waitFor(() => expect(titles()).toContain(ROUND_MONEY_SUCCESS_TITLE));
    const success = toastSpy.mock.calls.map((c) => c[0]).find((t) => t.title === ROUND_MONEY_SUCCESS_TITLE);
    expect(String(success?.description)).toContain("Recorded. Not confirmed: book publication.");
  });

  it("unmount while in flight: the late response announces no success", async () => {
    const g = gate();
    const track = holdMoneyResponse(g);
    const { view, qc } = renderDecisionTabOwned("CAD");
    await withSettlement(async () => {
      expect(await screen.findByText("Term sheet preview")).toBeTruthy();
      await fillAndSubmit("1000");
      await waitFor(() => expect(moneyPatches()).toHaveLength(1));
      view.unmount();
      g.release();
      await waitFor(() => expect(titles()).toContain(ROUND_MONEY_VIEW_MOVED));
      expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
    }, () => track.settle(qc));
  });
});

type SpyLike = { mock: { calls: unknown[][]; results: Array<{ value: unknown }> }; mockClear: () => void };
const metaSpy = captureSessionMetadata as unknown as SpyLike;
const signSpy = signSES as unknown as SpyLike;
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
function renderDecisionTabOwned(currency: string | null) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: (async ({ queryKey }: { queryKey: readonly unknown[] }) => {
          const key = queryKey.map(String).join("/");
          if (key.includes("/api/investor/invitations")) return [invitation(currency)];
          if (key.includes("/api/companies")) return COMPANY;
          if (key.includes("/decision")) return { invitationId: INV_ID, roundId: ROUND_ID, companyId: COMPANY_ID, state: "viewed", history: [], mim: [] };
          return [];
        }) as never,
      },
      mutations: { retry: false },
    },
  });
  window.history.pushState({}, "", `/investor/companies/${COMPANY_ID}?tab=your-decision`);
  const view = render(
    <QueryClientProvider client={qc}><RoleProvider><TooltipProvider>
      <InvestorCompanyDetail companyIdOverride={COMPANY_ID} />
    </TooltipProvider></RoleProvider></QueryClientProvider>,
  );
  return { view, qc };
}

describe("S4e V3 · CompanyDetail last-committed form gate and click-time session metadata (mounted)", () => {
  it("delayed receipt, form untouched: metadata captured once at the click, nothing signed while held, then signed with that capture", async () => {
    metaSpy.mockClear(); signSpy.mockClear();
    const g = gate();
    const track = holdMoneyResponse(g);
    const { qc } = renderDecisionTabOwned("CAD");
    await withSettlement(async () => {
      expect(await screen.findByText("Term sheet preview")).toBeTruthy();
      await fillAndSubmit("1000");
      await waitFor(() => expect(moneyPatches()).toHaveLength(1));
      expect(metaSpy.mock.calls).toHaveLength(1);
      expect(signSpy.mock.calls).toHaveLength(0);
      const clickMeta = metaSpy.mock.results[0].value as { timestamp: string; sessionId: string };
      await track.settle(qc);
      expect(titles()).toContain(ROUND_MONEY_SUCCESS_TITLE);
      expect(titles()).not.toContain(ROUND_MONEY_VIEW_MOVED);
      expect(metaSpy.mock.calls).toHaveLength(1);
      expect(signSpy.mock.calls).toHaveLength(1);
      const signed = signSpy.mock.calls[0][0] as { timestamp: string; sessionId: string; signerName: string };
      expect(signed.timestamp).toBe(clickMeta.timestamp);
      expect(signed.sessionId).toBe(clickMeta.sessionId);
      expect(signed.signerName).toBe("Ada Investor");
    }, () => track.settle(qc));
  });

  it("note edited while the receipt is pending: neutral acknowledgment, nothing signed, edited bytes kept", async () => {
    metaSpy.mockClear(); signSpy.mockClear();
    const g = gate();
    const track = holdMoneyResponse(g);
    const { qc } = renderDecisionTabOwned("CAD");
    await withSettlement(async () => {
      expect(await screen.findByText("Term sheet preview")).toBeTruthy();
      await fillAndSubmit("1000");
      await waitFor(() => expect(moneyPatches()).toHaveLength(1));
      fireEvent.change(screen.getByTestId("input-sc-note"), { target: { value: "late note" } });
      await waitFor(() => expect((screen.getByTestId("input-sc-note") as HTMLTextAreaElement).value).toBe("late note"));
      await track.settle(qc);
      expect(titles()).toContain(ROUND_MONEY_VIEW_MOVED);
      expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
      expect(titles()).not.toContain(ROUND_MONEY_RECEIPT_UNVERIFIED);
      expect(signSpy.mock.calls).toHaveLength(0);
      expect(metaSpy.mock.calls).toHaveLength(1);
      expect((screen.getByTestId("input-sc-note") as HTMLTextAreaElement).value).toBe("late note");
      expect((screen.getByTestId("input-sc-amount") as HTMLInputElement).value).toBe("1000");
      expect(moneyPatches()).toHaveLength(1);
    }, () => track.settle(qc));
  });

  it("signer email edited while pending (byte change only): neutral, nothing signed", async () => {
    metaSpy.mockClear(); signSpy.mockClear();
    const g = gate();
    const track = holdMoneyResponse(g);
    const { qc } = renderDecisionTabOwned("CAD");
    await withSettlement(async () => {
      expect(await screen.findByText("Term sheet preview")).toBeTruthy();
      await fillAndSubmit("1000");
      await waitFor(() => expect(moneyPatches()).toHaveLength(1));
      const email = screen.getByTestId("input-sc-email") as HTMLInputElement;
      fireEvent.change(email, { target: { value: email.value + " " } });
      await track.settle(qc);
      expect(titles()).toContain(ROUND_MONEY_VIEW_MOVED);
      expect(titles()).not.toContain(ROUND_MONEY_SUCCESS_TITLE);
      expect(signSpy.mock.calls).toHaveLength(0);
      expect(moneyPatches()).toHaveLength(1);
    }, () => track.settle(qc));
  });
});
