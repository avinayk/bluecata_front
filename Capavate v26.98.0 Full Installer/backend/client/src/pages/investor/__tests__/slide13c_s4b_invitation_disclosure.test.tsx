// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router, Route } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import { TooltipProvider } from "@/components/ui/tooltip";
import { roundMoneyOnRecord } from "../../../../../server/lib/roundRaisedTotals";
import Invitations from "../Invitations";
import InvitationDetail from "../InvitationDetail";
import { amountLabel } from "@/lib/amountLabel";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;
if (!(Element.prototype as unknown as { hasPointerCapture?: unknown }).hasPointerCapture) {
  (Element.prototype as unknown as { hasPointerCapture: () => boolean }).hasPointerCapture = () => false;
}
if (!(Element.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView) {
  (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {};
}

const INV_ID = "inv_s4b_ui";
const ROUND_ID = "rnd_s4b_ui";
vi.mock("@/lib/realtimeSync", () => ({
  useRealtimeSync: () => {}, realtimeSync: { start: () => {}, stop: () => {} },
}));
// The real Wouter Link must receive Button-asChild props and the URL-backed
// tabs must actually navigate; a static useSearch mock loses both contracts.
vi.mock("@/lib/investor/investorSpine", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/lib/investor/investorSpine");
  return {
    ...actual,
    useInvestorSpine: () => ({
      allInvitations: [{ id: INV_ID, stage: "invited",
        raw: { id: INV_ID, expiresAt: null } }],
      pendingInvitations: [{ id: INV_ID, stage: "invited",
        raw: { id: INV_ID, expiresAt: null } }],
      softCircledInvitations: [],
      isLoading: false, isError: false,
    }),
  };
});

type Fact = { status: "recorded" | "not_recorded" | "unreadable"; value: unknown };
const absent: Fact = { status: "not_recorded", value: null };
const baselineDisclosure = () => ({
  status: "recorded", archived: false, instrument: { status: "recorded", value: "preferred" },
  proRata: absent, proRataMinimum: absent,
  liquidationPreference: absent, antiDilution: absent, boardComposition: absent,
  informationRights: absent, optionPoolPostPercent: absent, optionPoolMode: absent,
});
const projection = (currency: string | null, target: number | null) =>
  roundMoneyOnRecord({
    roundId: ROUND_ID, rows: [], roundCurrency: currency,
    targetAmount: target ?? undefined,
  });
type Row = Record<string, any>;
function invitation(overrides: Row = {}): Row {
  return {
    id: INV_ID,
    companyId: "co_s4b_ui",
    company: {
      id: "co_s4b_ui", name: "Recorded Company", sector: "Biotechnology",
      description: "A short founder-entered pitch.", incorporated: "2024-04-12",
      headquarters: "Toronto, Ontario, CA", teamSize: "11–50 employees",
      website: "https://recorded.example/",
    },
    companyDisclosure: { status: "recorded" },
    round: { id: ROUND_ID, name: "Seed round", type: "seed", state: "open",
      useOfProceeds: "Founder-entered use of proceeds." },
    roundDisclosure: baselineDisclosure(),
    state: "sent", receivedAt: "2026-01-01T00:00:00Z",
    expiresAt: null, closeDate: null, roundState: "open",
    targetAmount: 250_000, raisedAmount: null, minTicket: 0,
    preMoney: null, postMoney: null, pricePerShare: null,
    currency: "CAD", instrument: "preferred",
    moneyOnRecord: projection("CAD", 250_000),
    ...overrides,
  };
}
let current: Row = invitation();
let invitationStatus = 200;
const response = (status: number, body: unknown): Response => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: String(status),
  json: async () => body,
  text: async () => JSON.stringify(body),
  clone: () => response(status, body),
}) as unknown as Response;
function installFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const u = String(url);
    if (u === `/api/investor/invitations/${INV_ID}`) return response(invitationStatus, current);
    if (u === "/api/investor/invitations" || u.startsWith("/api/investor/invitations?"))
      return response(invitationStatus, invitationStatus === 200 ? [current] :
        { ok: false, error: "invitation_disclosure_unavailable" });
    if (u.startsWith("/api/investor/ma/intelligence"))
      return response(200, { acquirerFitScore: 10 });
    if (u.includes("/api/auth/me"))
      return response(200, { id: "u_s4b_ui", displayName: "Investor", role: "investor" });
    if (u.includes("/api/investor/compliance/accreditation-declaration"))
      return response(200, { accredited: true });
    if (u.includes("/api/investors/") && u.endsWith("/profile"))
      return response(200, { contact: { firstName: "Investor", lastName: "Test" } });
    if (u.startsWith(`/api/rounds/${ROUND_ID}/invitations/${INV_ID}/decision`))
      return response(200, { record: null });
    if (u === "/api/companies/co_s4b_ui/securities") return response(200, []);
    if (u.startsWith("/api/dataroom?companyId=co_s4b_ui")) return response(200, []);
    if (u === `/api/investor/rounds/${ROUND_ID}/wire-instructions`)
      return response(404, { message: "Not found" });
    return response(404, { message: "Unknown test endpoint" });
  }));
}
function mount(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0,
      queryFn: getQueryFn({ on401: "returnNull" }) } },
  });
  const { hook } = memoryLocation({
    path: ui.type === InvitationDetail
      ? `/investor/invitations/${INV_ID}` : "/investor/invitations",
    record: true,
  });
  return render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider>
    <Router hook={hook}>
      {ui.type === InvitationDetail
        ? <Route path="/investor/invitations/:id">{ui}</Route>
        : <Route path="/investor/invitations">{ui}</Route>}
    </Router>
  </TooltipProvider></RoleProvider></QueryClientProvider>);
}
beforeEach(() => {
  current = invitation();
  invitationStatus = 200;
  localStorage.clear();
  installFetch();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const detail = fs.readFileSync(path.resolve(__dirname, "..", "InvitationDetail.tsx"), "utf8");
const list = fs.readFileSync(path.resolve(__dirname, "..", "Invitations.tsx"), "utf8");

describe("S4b invitation disclosure controls (source bounds; not a mounted/browser proof)", () => {
  it("removes unsupported universal terms without replacing false or unreadable with granted rights", () => {
    expect(detail).not.toContain("Series Seed Preferred Stock");
    expect(detail).not.toContain("Quarterly financials + KPI dashboard");
    expect(detail).not.toContain("10% post-money pool refresh");
    expect(detail).not.toContain("Pro-rata for $250k+ investors");
    expect(detail).not.toContain("Pro-rata available at $250k+");
    expect(detail).toContain('f.value === false) return "Pro-rata right not granted"');
    expect(detail).toContain('f?.status === "unreadable"');
    expect(detail).toContain('i.companyDisclosure?.status === "unavailable"');
    expect(list).toContain('i.roundDisclosure.proRata.value === true');
  });

  it("uses the same round denomination and rights for the card and decision caption", () => {
    expect(detail).toContain("Min ticket {money(i.minTicket) ?? (i.minTicket == null ? NOT_PROVIDED : NO_CURRENCY_CELL)}. {proRataTerm(i.roundDisclosure)}.");
    expect(detail).toContain('<div className="text-xs text-muted-foreground mt-1">{proRataTerm(i.roundDisclosure)}</div>');
    expect(detail).toContain('const roundClosed = closeVerdict.kind === "closed" || archivedRound');
    expect(detail).toContain('disabled={archivedRound} data-testid="button-decline"');
    expect(detail).toContain('disabled={archivedRound} data-testid="button-pass"');
  });

  it("does not change the S4e money form label, handler, payload, or test identity", () => {
    // RL2781 S20 migration: the shared label renders the recorded fixture currency.
    expect(detail).toContain('<Label>{amountLabel("Investment amount", i.currency)}</Label>');
    expect(amountLabel("Investment amount", invitation().currency)).toBe("Investment amount (CAD)");
    expect(amountLabel("Investment amount", null)).toBe("Investment amount (currency not on record)");
    expect(detail).toContain('onChange={e => { setAmount(e.target.value); setAmountTouched(true); }} data-testid="input-amount"');
    expect(detail).toContain("currency: sub.tuple.currency");
    expect(detail).toContain('data-testid="button-submit-softcircle"');
    expect(detail).toContain('const money = (v: unknown) =>');
    expect(detail).toContain('typeof v === "number" && Number.isFinite(v)');
  });
});

describe("S4b mounted actual investor invitation surfaces", () => {
  it.each([
    ["CAD", 250_000, /CA\$250\.0K/, false],
    ["USD", 250_000, /\$250\.0K/, false],
    [null, 250_000, /no currency on record/i, false],
    ["CAD", 0, /CA\$0/, true],
  ] as const)("round denomination %s and target %s stay honest", async (currency, target, expected, zero) => {
    current = invitation({
      currency, targetAmount: target, minTicket: target,
      moneyOnRecord: projection(currency, target),
    });
    installFetch();
    mount(<InvitationDetail />);
    const cell = await waitFor(() => screen.getByTestId("text-round-target"));
    expect(cell.textContent).toMatch(expected);
    if (currency === null) expect(cell.textContent).not.toContain("$");
    if (zero) expect(cell.textContent).not.toMatch(/250\.0K/);
    expect(screen.getByTestId("text-round-min-ticket").textContent).toMatch(expected);
  });

  it.each([
    [{ status: "recorded", value: true }, absent, "Pro-rata right recorded; threshold not on record", true],
    [{ status: "recorded", value: false }, absent, "Pro-rata right not granted", false],
    [{ status: "not_recorded", value: null }, absent, "Pro-rata rights not recorded", false],
    [{ status: "unreadable", value: null }, absent, "Pro-rata terms cannot be read", false],
    [{ status: "recorded", value: "true" }, absent, "Pro-rata terms cannot be read", false],
    [{ status: "recorded", value: null }, absent, "Pro-rata terms cannot be read", false],
    [{ status: "recorded", value: 1 }, absent, "Pro-rata terms cannot be read", false],
    [{ status: "recorded", value: true }, { status: "recorded", value: "250000" },
      "Pro-rata right recorded; minimum: 250000", true],
    [{ status: "recorded", value: true }, { status: "unreadable", value: null },
      "Pro-rata right recorded; threshold cannot be read", true],
    [{ status: "recorded", value: true }, { status: "recorded", value: { amount: 250000 } },
      "Pro-rata right recorded; threshold cannot be read", true],
    [{ status: "recorded", value: true }, { status: "recorded", value: false },
      "Pro-rata right recorded; threshold cannot be read", true],
  ] as const)("shows the same rights truth at list/card/terms/decision", async (right, threshold, copy, chip) => {
    current = invitation({ roundDisclosure: { ...baselineDisclosure(),
      proRata: right, proRataMinimum: threshold } });
    installFetch();
    const list = mount(<Invitations />);
    await waitFor(() => screen.getByTestId(`card-inv-${INV_ID}`));
    expect(!!list.container.querySelector(`[data-testid="chip-prorata-${INV_ID}"]`)).toBe(chip);
    cleanup();
    mount(<InvitationDetail />);
    await waitFor(() => screen.getByTestId("text-round-min-ticket"));
    expect(screen.getByText(copy)).toBeTruthy();
    const termsTab = screen.getByTestId("tab-terms");
    fireEvent.mouseDown(termsTab, { button: 0, ctrlKey: false });
    fireEvent.mouseUp(termsTab, { button: 0, ctrlKey: false });
    fireEvent.click(termsTab);
    await waitFor(() => expect(screen.getByTestId("tab-terms").getAttribute("aria-selected")).toBe("true"));
    expect(screen.getByRole("tabpanel").textContent).toContain(copy);
    const decisionTab = screen.getByTestId("tab-decision");
    fireEvent.mouseDown(decisionTab, { button: 0, ctrlKey: false });
    fireEvent.mouseUp(decisionTab, { button: 0, ctrlKey: false });
    fireEvent.click(decisionTab);
    await waitFor(() => expect(screen.getByTestId("tab-decision").getAttribute("aria-selected")).toBe("true"));
    expect(screen.getByRole("tabpanel").textContent).toContain(copy);
    expect(screen.getByText("Investment amount (CAD)")).toBeTruthy();
    expect(screen.getByTestId("input-amount")).toBeTruthy();
  });

  it.each([
    ["recorded text", { status: "recorded", value: "1x non-participating" },
      { status: "recorded", value: "One observer seat" },
      "1x non-participating", "One observer seat"],
    ["not recorded", { status: "not_recorded", value: null },
      { status: "not_recorded", value: null },
      "Not recorded", "Not provided"],
    ["unreadable", { status: "unreadable", value: null },
      { status: "unreadable", value: null },
      "Unable to interpret recorded term", "Unable to interpret recorded term"],
    ["recorded null", { status: "recorded", value: null },
      { status: "recorded", value: null },
      "Not recorded", "Not provided"],
  ] as const)("COS-1 both mounted term rows: %s", async (
    _state, liquidation, board, liquidationCopy, boardCopy,
  ) => {
    current = invitation({ roundDisclosure: {
      ...baselineDisclosure(),
      liquidationPreference: liquidation,
      boardComposition: board,
    } });
    installFetch();
    mount(<InvitationDetail />);
    await waitFor(() => screen.getByTestId("tab-terms"));
    const termsTab = screen.getByTestId("tab-terms");
    fireEvent.mouseDown(termsTab, { button: 0, ctrlKey: false });
    fireEvent.mouseUp(termsTab, { button: 0, ctrlKey: false });
    fireEvent.click(termsTab);
    await waitFor(() => expect(screen.getByTestId("tab-terms").getAttribute("aria-selected")).toBe("true"));
    const panel = screen.getByRole("tabpanel");
    const liquidationRow = screen.getByText("Liquidation preference").closest("div");
    const boardRow = screen.getByText("Board composition").closest("div");
    expect(liquidationRow).toBeTruthy();
    expect(boardRow).toBeTruthy();
    expect(panel.contains(liquidationRow!)).toBe(true);
    expect(panel.contains(boardRow!)).toBe(true);
    expect(liquidationRow!.textContent).toContain(liquidationCopy);
    expect(boardRow!.textContent).toContain(boardCopy);
    if (_state !== "recorded text") {
      expect(liquidationRow!.textContent).not.toContain("1x non-participating");
      expect(boardRow!.textContent).not.toContain("One observer seat");
    }
  });

  it("renders only approved company fields; absent and malformed remain distinct", async () => {
    current = invitation({ company: { ...invitation().company,
      companyEmail: "PRIVATE_EMAIL_CANARY", phoneNumber: "PRIVATE_PHONE_CANARY",
      street: "PRIVATE_STREET_CANARY", ma: "PRIVATE_MA_CANARY" } });
    installFetch();
    const m = mount(<InvitationDetail />);
    await waitFor(() => screen.getByText("A short founder-entered pitch."));
    expect(m.container.textContent).toContain("Incorporated");
    expect(m.container.textContent).toContain("Toronto, Ontario, CA");
    expect(m.container.textContent).not.toMatch(/PRIVATE_(EMAIL|PHONE|STREET|MA)_CANARY/);
    cleanup();
    current = invitation({ companyDisclosure: { status: "unavailable" },
      company: { id: "co_s4b_ui", name: "Recorded Company", sector: "" } });
    installFetch();
    mount(<InvitationDetail />);
    await waitFor(() => expect(screen.getAllByText("Company details unavailable").length)
      .toBeGreaterThan(0));
    cleanup();
    current = invitation({ companyDisclosure: { status: "absent" },
      company: { id: "co_s4b_ui", name: "Recorded Company", sector: "" } });
    installFetch();
    mount(<InvitationDetail />);
    await waitFor(() => screen.getByText("Incorporated"));
    expect(screen.getByTestId("text-invitation-window").textContent).toContain("Not provided · invited");
    expect(document.body.textContent).not.toContain("Company details unavailable");
  });

  it("renders an archived record read-only without a false close deadline", async () => {
    current = invitation({ roundDisclosure: { ...baselineDisclosure(), archived: true } });
    installFetch();
    const list = mount(<Invitations />);
    await waitFor(() => screen.getByTestId(`chip-archived-${INV_ID}`));
    expect(list.container.querySelector(`[data-testid="button-open-${INV_ID}"]`)).toBeNull();
    expect(list.container.querySelector(`[data-testid="button-view-closed-${INV_ID}"]`)).toBeTruthy();
    expect(list.container.textContent).toContain("historical read only");
    cleanup();
    mount(<InvitationDetail />);
    await waitFor(() => screen.getByTestId("text-invitation-window"));
    const decisionTab = screen.getByTestId("tab-decision");
    fireEvent.mouseDown(decisionTab, { button: 0, ctrlKey: false });
    fireEvent.mouseUp(decisionTab, { button: 0, ctrlKey: false });
    fireEvent.click(decisionTab);
    await waitFor(() => expect(decisionTab.getAttribute("aria-selected")).toBe("true"));
    await waitFor(() => screen.getByTestId("panel-round-closed"));
    expect(screen.getByTestId("text-round-closed-statement").textContent)
      .toBe("Archived round — historical read only");
    expect(screen.queryByTestId("button-submit-softcircle")).toBeNull();
    expect((screen.getByTestId("button-decline") as HTMLButtonElement).disabled).toBe(true);
    expect(document.body.textContent).toContain("Archived round");
    expect(document.body.textContent).not.toContain("accepted after close");
  });

  it("a fixed 503 list is an error, not an empty inbox or cached card", async () => {
    // getQueryFn deliberately returns null for non-OK responses in dev; only
    // production throws the real ApiError that drives LoadFailedRefusal.
    vi.stubEnv("MODE", "production");
    invitationStatus = 503;
    installFetch();
    const m = mount(<Invitations />);
    await waitFor(() => screen.getByTestId("investor-invitations-error"));
    expect(m.container.querySelector(`[data-testid="card-inv-${INV_ID}"]`)).toBeNull();
    expect(m.container.textContent).not.toContain("No invitations yet");
  });
});

describe("RL2779 W3 mounted instrument-specific Terms tab", () => {
  it.each([
    ["safe_post", "SAFE (post-money)", ["Valuation cap", "Cap convention", "Discount", "MFN", "Pro-rata rights"], ["Price per share", "Interest", "Liquidation preference"]],
    ["safe_pre", "SAFE (pre-money)", ["Valuation cap", "Cap convention", "Discount", "MFN", "Pro-rata rights"], ["Price per share", "Interest", "Anti-dilution"]],
    ["convertible_note", "Convertible note", ["Valuation cap", "Discount", "Interest", "Maturity", "MFN"], ["Price per share", "Pro-rata rights", "Anti-dilution"]],
    ["preferred", "Preferred shares", ["Pre-money valuation", "Post-money valuation", "Price per share", "Liquidation preference", "Anti-dilution", "Pro-rata rights"], ["Valuation cap", "Cap convention", "MFN"]],
    ["common", "Common shares", ["Pre-money valuation", "Post-money valuation", "Price per share"], ["Valuation cap", "MFN", "Liquidation preference", "Anti-dilution", "Pro-rata rights"]],
  ] as const)("renders %s rows from recorded terms, without token labels", async (instrument, instrumentLabel, present, absentLabels) => {
    const recorded = (value: unknown) => ({ status: "recorded", value });
    current = invitation({ instrument, roundDisclosure: {
      ...baselineDisclosure(), instrument: recorded(instrument),
      safeType: recorded(instrument === "safe_pre" ? "pre_money_cap" : "post_money_cap"),
      mfn: recorded(false), proRata: recorded(true), discount: recorded(0),
      preMoney: absent, postMoney: absent, pricePerShare: absent, valuationCap: absent,
    } });
    installFetch();
    mount(<InvitationDetail />);
    const tab = await screen.findByTestId("tab-terms");
    if (instrument.startsWith("safe_")) expect((await screen.findByTestId("text-round-premoney")).textContent).toBe("Not applicable for a SAFE");
    fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
    fireEvent.mouseUp(tab, { button: 0, ctrlKey: false });
    fireEvent.click(tab);
    await waitFor(() => expect(tab.getAttribute("aria-selected")).toBe("true"));
    const panel = screen.getByRole("tabpanel");
    for (const label of present) expect(within(panel).getByText(label, { exact: true })).toBeTruthy();
    for (const label of absentLabels) expect(within(panel).queryByText(label, { exact: true })).toBeNull();
    expect(within(panel).getByText(instrumentLabel, { exact: true })).toBeTruthy();
    expect(panel.textContent).not.toContain(instrument);
    expect(panel.textContent).not.toContain("no currency on record");
    if (instrument.startsWith("safe_") || instrument === "convertible_note") {
      expect(within(panel).getByText("MFN").closest("div")?.textContent).toContain("Not granted");
      expect(within(panel).getByText("Discount").closest("div")?.textContent).toContain("0%");
    }
  });
});
