/**
 * MSPV Wave 3 · W3-01 (G1) · the Ledger panel: server figures only, guidance labels, the decisions on a statement line,
 * the refusal sentence the server names, and no write controls without the ledger capability.
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const api = vi.hoisted(() => ({ calls: [] as Array<{ method: string; url: string; body: any }>, routes: {} as Record<string, unknown> }));
vi.mock("@/lib/queryClient", async (original) => ({ ...await original<any>(), apiRequest: async (method: string, url: string, body?: unknown) => {
  api.calls.push({ method, url, body });
  const result = api.routes[`${method} ${url}`];
  if (result === undefined) throw new Error(`Unrouted fixture ${method} ${url}`);
  if (result instanceof Error) throw result;
  return { json: async () => result };
} }));
vi.mock("@/lib/guidance", () => ({
  GuidanceText: ({ k, vars }: { k: string; vars?: Record<string, unknown> }) => (vars ? `${k}: ${JSON.stringify(vars)}` : k),
  useGuidance: (keys: string[]) => ({ status: "ready", records: Object.fromEntries(keys.map((k) => [k, { body: k, title: k }])), missing: [] }),
  guidanceBody: (_: unknown, key: string) => key, interpolate: (body: string) => body, GUIDANCE_UNAVAILABLE_TEXT: "guidance.unavailable",
}));
import { ApiError } from "@/lib/queryClient";
import LedgerPanel from "../LedgerPanel";

afterEach(() => { cleanup(); api.calls.length = 0; api.routes = {}; });
const base = "/api/partner/me/spv/spv_fixture";
function mount(node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}
const figure = (lineCount: number, credits: string, debits: string, sourceRefs: string[] = []) => ({ lineCount, creditsMinor: credits, debitsMinor: debits, netMinor: String(Number(credits) - Number(debits)), sourceRefs });
function routes(opts: { legacy?: boolean } = {}) {
  api.routes[`GET ${base}/bank-statements`] = {
    imports: [{ id: "stm_one", bankDetailId: "bkd_one", format: "csv", status: "imported", periodStart: "2026-03-01", periodEnd: "2026-03-31", lineCount: 2, importedAt: "2026-04-01T00:00:00.000Z" }],
    coverage: [{ bankDetailId: "bkd_one", maskedDisplay: "ending 4321", currency: "USD", status: "active", periodEnd: "2026-03-31", imports: [{}] }],
  };
  api.routes[`GET ${base}/bank-statements/stm_one/lines`] = { lines: [
    { id: "bsl_in", postedAt: "2026-03-02", amountMinor: 12500, currency: "USD", description: "Wire from investor", matchStatus: "unmatched", matchedKind: null, matchedId: null,
      counterpartKind: null, duplicateState: "none", hold: { reason: "two_candidates", windowDays: 3, candidates: [] },
      options: [{ kind: "funds_receipt", id: "rcp_one", amountMinor: 12500, currency: "USD", date: "2026-03-01" }] },
    { id: "bsl_dup", postedAt: "2026-03-03", amountMinor: -4000, currency: "USD", description: "Bank charge", matchStatus: "unmatched", matchedKind: null, matchedId: null,
      counterpartKind: null, duplicateState: "possible_duplicate", hold: null, options: [] },
  ] };
  api.routes[`GET ${base}/reconciliation-summary`] = { summary: { currencies: [{ currency: "USD", groups: {
    matched: figure(0, "0", "0"), classified: figure(0, "0", "0"), flagged: figure(1, "0", "4000", ["bank_statement_line:bsl_dup"]), ignored: figure(0, "0", "0"), unmatched: figure(1, "12500", "0", ["bank_statement_line:bsl_in"]),
  }, total: figure(2, "12500", "4000", ["bank_statement_line:bsl_dup", "bank_statement_line:bsl_in"]),
  lines: [
    { ref: "bank_statement_line:bsl_in", id: "bsl_in", importId: "stm_one", postedAt: "2026-03-02", description: "Wire from investor", amountMinor: "12500", group: "unmatched" },
    // bsl_dup deliberately has no facts row: the figure still lists the reference and says its facts could not be read (review C4, unavailable-source case)
  ] }] } };
  api.routes[`GET ${base}/funds-receipts`] = {
    asOf: "2026-04-01",
    receipts: [{ id: "rcp_one", investorId: "inv_one", investorEntityId: null, amountMinor: 12500, currency: "USD", valueDate: "2026-03-01", sourceKind: "manual", sourceRef: "W1", kind: "receipt", reversesId: null }],
    paidIn: [{ subjectKey: "inv_one|", investorId: "inv_one", investorEntityId: null, amountMinor: opts.legacy ? 50000 : 12500, currency: "USD", source: opts.legacy ? "legacy_confirmation" : "receipts", dated: !opts.legacy }],
    subjects: [{ investorId: "inv_one", investorEntityId: null, displayName: "Recorded investor", currency: "USD" }],
  };
}

describe("W3-01 Ledger panel", () => {
  it("shows server coverage, summary and paid-in figures and no write control without the ledger capability", async () => {
    routes();
    mount(<LedgerPanel spvId="spv_fixture" canWrite can={(cap) => cap !== "ledger_reconcile"} />);
    expect(await screen.findByTestId("ledger-coverage-bkd_one")).toBeTruthy();
    expect(screen.getByText(/ledger.ui.covered_to: \{"date":"2026-03-31"\}/)).toBeTruthy();
    expect(await screen.findByTestId("ledger-summary-USD")).toBeTruthy();
    expect(screen.getByText("ledger.summary.unreconciled")).toBeTruthy();
    // review C4: each summary figure lists the statement lines it was added up from, with their facts, and opens one in its statement
    const totalSources = screen.getByTestId("ledger-summary-USD-total-sources").textContent ?? "";
    expect(totalSources).toContain("2026-03-02"); expect(totalSources).toContain("Wire from investor"); expect(totalSources).toContain("125.00");
    expect(screen.getByTestId("ledger-summary-source-total-bank_statement_line:bsl_dup").textContent).toContain("ledger.ui.source_facts_unavailable");
    expect(screen.getByTestId("ledger-summary-USD-matched-sources-none")).toBeTruthy();
    expect(screen.queryByTestId("ledger-line-bsl_in")).toBeNull();
    // the same line is openable from its group row and from the total row
    expect(screen.getByTestId("ledger-summary-open-total-bsl_in")).toBeTruthy();
    fireEvent.click(screen.getByTestId("ledger-summary-open-unmatched-bsl_in"));
    const opened = await screen.findByTestId("ledger-line-bsl_in");
    expect(opened.getAttribute("data-highlighted")).toBe("true");
    expect(screen.getByTestId("ledger-line-bsl_dup").getAttribute("data-highlighted")).toBeNull();
    // the statement stays open for the rest of the journey below
    fireEvent.click(screen.getByTestId("ledger-show-stm_one"));
    expect(screen.queryByTestId("ledger-line-bsl_in")).toBeNull();
    expect(await screen.findByTestId("ledger-paid-in-inv_one|")).toBeTruthy();
    expect(screen.getByTestId("ledger-paid-in-inv_one|").textContent).toContain("Recorded investor");
    expect(screen.queryByTestId("ledger-upload-form")).toBeNull();
    expect(screen.queryByTestId("ledger-receipt-form")).toBeNull();
    fireEvent.click(screen.getByTestId("ledger-show-stm_one"));
    expect(await screen.findByTestId("ledger-line-bsl_in")).toBeTruthy();
    expect(screen.queryByTestId("ledger-reason-bsl_in")).toBeNull();
    expect(screen.getByText("ledger.match.two_candidates")).toBeTruthy();
    expect(screen.getByTestId("ledger-duplicate-bsl_dup")).toBeTruthy();
    expect(api.calls.every((c) => c.method === "GET")).toBe(true);
  });

  it("matches a line to the chosen record with the reason, and classifies another", async () => {
    routes();
    api.routes[`POST ${base}/bank-statements/lines/bsl_in/match`] = { ok: true };
    api.routes[`POST ${base}/bank-statements/lines/bsl_dup/classify`] = { ok: true };
    mount(<LedgerPanel spvId="spv_fixture" canWrite={false} can={(cap) => cap === "ledger_reconcile"} />);
    fireEvent.click(await screen.findByTestId("ledger-show-stm_one"));
    const match = await screen.findByTestId("ledger-match-bsl_in") as HTMLButtonElement;
    expect(match.disabled).toBe(true);
    expect(screen.getByTestId("ledger-option-bsl_in").textContent).toContain("ledger.ui.match_kind.funds_receipt");
    fireEvent.change(screen.getByTestId("ledger-reason-bsl_in"), { target: { value: "Wire matches the receipt" } });
    fireEvent.click(match);
    await waitFor(() => expect(api.calls.some((c) => c.method === "POST" && c.url.endsWith("/bsl_in/match"))).toBe(true));
    expect(api.calls.find((c) => c.url.endsWith("/bsl_in/match"))!.body).toEqual({ matchedKind: "funds_receipt", matchedId: "rcp_one", reason: "Wire matches the receipt" });
    expect(screen.getByTestId("ledger-distinct-bsl_dup")).toBeTruthy();
    expect(screen.queryByTestId("ledger-create-receipt-bsl_dup")).toBeNull();
    fireEvent.change(screen.getByTestId("ledger-kind-bsl_dup"), { target: { value: "fee_paid" } });
    fireEvent.change(screen.getByTestId("ledger-reason-bsl_dup"), { target: { value: "Monthly bank fee" } });
    fireEvent.click(screen.getByTestId("ledger-classify-bsl_dup"));
    await waitFor(() => expect(api.calls.some((c) => c.url.endsWith("/bsl_dup/classify"))).toBe(true));
    expect(api.calls.find((c) => c.url.endsWith("/bsl_dup/classify"))!.body).toEqual({ counterpartKind: "fee_paid", reason: "Monthly bank fee" });
  });

  it("shows the sentence of the guidance key the server returned with a refusal", async () => {
    routes();
    api.routes[`POST ${base}/funds-receipts/rcp_one/reverse`] = new ApiError(409, "Receipt already reversed", "RECEIPT_ALREADY_REVERSED",
      { ok: false, code: "RECEIPT_ALREADY_REVERSED", guidanceKey: "ledger.refusal.receipt_already_reversed" });
    mount(<LedgerPanel spvId="spv_fixture" canWrite />);
    fireEvent.change(await screen.findByTestId("ledger-reverse-reason-rcp_one"), { target: { value: "Entered twice" } });
    fireEvent.click(screen.getByTestId("ledger-reverse-rcp_one"));
    expect((await screen.findByTestId("ledger-refusal")).textContent).toBe("ledger.refusal.receipt_already_reversed");
  });

  it("records a receipt in minor units of the subject currency and refuses an amount it cannot read before calling the server", async () => {
    routes();
    api.routes[`POST ${base}/funds-receipts`] = { ok: true };
    mount(<LedgerPanel spvId="spv_fixture" canWrite />);
    await screen.findByTestId("ledger-receipt-form");
    for (const [id, value] of [["receipt-amount", "12.5x"], ["receipt-date", "2026-03-05"], ["receipt-ref", "W2"], ["receipt-reason", "Wire received"]]) {
      fireEvent.change(screen.getByTestId(id), { target: { value } });
    }
    fireEvent.submit(screen.getByTestId("ledger-receipt-form"));
    expect((await screen.findByTestId("ledger-refusal")).textContent).toBe("ledger.ui.amount_invalid");
    expect(api.calls.some((c) => c.method === "POST")).toBe(false);
    fireEvent.change(screen.getByTestId("receipt-amount"), { target: { value: "12.50" } });
    fireEvent.submit(screen.getByTestId("ledger-receipt-form"));
    await waitFor(() => expect(api.calls.some((c) => c.method === "POST")).toBe(true));
    expect(api.calls.find((c) => c.method === "POST")!.body).toEqual({
      investorId: "inv_one", investorEntityId: null, amountMinor: 1250, currency: "USD", valueDate: "2026-03-05", sourceRef: "W2", reason: "Wire received",
    });
  });

  it("offers the cutover only for a legacy confirmation, and sends no wires when the legacy amount is declared wrong", async () => {
    routes({ legacy: true });
    api.routes[`POST ${base}/funds-receipts/legacy-cutover`] = { ok: true };
    mount(<LedgerPanel spvId="spv_fixture" canWrite />);
    expect(await screen.findByTestId("ledger-legacy-inv_one|")).toBeTruthy();
    fireEvent.change(screen.getByTestId("cutover-kind"), { target: { value: "legacy_wrong" } });
    expect(screen.queryByTestId("cutover-wire-0")).toBeNull();
    fireEvent.change(screen.getByTestId("cutover-reason"), { target: { value: "Confirmation recorded in error" } });
    fireEvent.submit(screen.getByTestId("ledger-cutover-form"));
    await waitFor(() => expect(api.calls.some((c) => c.url.endsWith("/legacy-cutover"))).toBe(true));
    expect(api.calls.find((c) => c.url.endsWith("/legacy-cutover"))!.body).toEqual({
      investorId: "inv_one", investorEntityId: null, currency: "USD", kind: "legacy_wrong", reason: "Confirmation recorded in error", wires: [],
    });
  });

  it("shows the unavailable notice when a read fails instead of an empty ledger", async () => {
    routes();
    api.routes[`GET ${base}/bank-statements`] = new Error("network");
    mount(<LedgerPanel spvId="spv_fixture" canWrite />);
    expect(await screen.findByTestId("ledger-statements-unavailable")).toBeTruthy();
  });
});
