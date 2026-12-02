/**
 * Release 26.98.0 · the spreadsheet buttons of the Tax, Ledger and Filings screens of a managed vehicle.
 *
 * Tax draws one button beside the download of a ledger statement and of a K-1 allocation and none beside any other
 * output; its slip section draws one beside each batch of the chosen year. Ledger draws one under the period form
 * of the reconciliation summary, and the file is asked for with the period the screen shows. Filings draws one
 * once its list has loaded. Each button asks for the file at the address of the screen's own records with `.csv`
 * added, and nothing that was on the screen before has moved. After a read of the summary or of the tax outputs
 * that fails, what an earlier read brought stays on the screen beside the failure line, without the buttons.
 *
 * The real components are rendered. Only the transport is replaced; no approved record is served, so the words
 * are the ones the release stores.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import TaxPanel from "../TaxPanel";
import { TaxSlipSection } from "../TaxSlipSection";
import LedgerPanel from "../LedgerPanel";
import FilingsPanel from "../FilingsPanel";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

/* What the transport answers. `routes` holds the answer to "<method> <address without its query>": a body, or an
   error to throw. An address in `hold` stays open until `release` is called. A request for a file is answered
   with a small file. */
const net = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string }>,
  routes: {} as Record<string, unknown>,
  hold: new Set<string>(),
  release: [] as Array<() => void>,
}));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  const json = (body: unknown) => ({ ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body });
  return {
    ...actual,
    apiRequest: async (method: string, url: string) => {
      net.calls.push({ method, url });
      const address = url.split("?")[0];
      if (address === "/api/guidance") {
        const keys = (new URL(url, "http://fixture").searchParams.get("keys") ?? "").split(",").filter(Boolean);
        return json({ ok: true, records: {}, missing: keys });
      }
      if (address.endsWith(".csv")) return { ok: true, status: 200, statusText: "200", blob: async () => new Blob(["a,b\r\n"], { type: "text/csv" }) };
      const key = `${method} ${address}`;
      if (net.hold.has(key)) await new Promise<void>((done) => { net.release.push(done); });
      const answer = net.routes[key];
      if (answer === undefined) throw new Error(`The test set no answer for ${key}`);
      if (answer instanceof Error) throw answer;
      return json(answer);
    },
  };
});

const SPV = "spv_98000000000000c3";
const base = `/api/partner/me/spv/${SPV}`;
const LINE = (suffix: string) => PARTNER_WAVE_H_SEED[`partner.workspace.vehicle.reports.${suffix}` as keyof typeof PARTNER_WAVE_H_SEED].body;
const ROW_CLASSES = "flex flex-wrap items-center gap-2";
/** The note beside a button: a whole row on a narrow screen, the width the button leaves on a wider one. */
const NOTE_CLASSES = "min-w-0 basis-full text-xs text-[var(--cv-color-text-muted)] sm:basis-64 sm:grow";
/** The requests for a file, in order. */
const fileCalls = () => net.calls.filter((c) => c.url.split("?")[0].endsWith(".csv"));
/** The names the fetched files were saved under, in order. */
const saved: string[] = [];

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
function mount(node: React.ReactNode, client: QueryClient = newClient()) {
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}
async function press(testid: string) {
  const before = fileCalls().length;
  fireEvent.click(screen.getByTestId(testid));
  await waitFor(() => expect(fileCalls().length).toBe(before + 1));
  await waitFor(() => expect((screen.getByTestId(testid) as HTMLButtonElement).disabled).toBe(false));
  expect(screen.queryByTestId(`${testid}-error`)).toBeNull();
  return fileCalls()[before];
}
/** The row a button stands in: the wrap classes, and the button as its first child. */
function rowOf(testid: string): HTMLElement {
  const row = screen.getByTestId(`${testid}-row`);
  expect(row.className).toBe(ROW_CLASSES);
  expect(row.firstElementChild).toBe(screen.getByTestId(`${testid}-wrap`));
  expect(screen.getByTestId(`${testid}-wrap`).contains(screen.getByTestId(testid))).toBe(true);
  expect(screen.getByTestId(testid).textContent).toBe("Download spreadsheet (CSV)");
  return row;
}

beforeEach(() => {
  net.calls.length = 0; net.routes = {}; net.hold.clear(); net.release.length = 0; saved.length = 0;
  /* The page saves a fetched file through an object address and a link it presses itself; the test page has
     neither of its own, and the name the link carries is what is recorded. */
  (URL as unknown as { createObjectURL: unknown }).createObjectURL = vi.fn(() => "blob:fixture");
  (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

/* ── Tax ───────────────────────────────────────────────────────────────────── */

const exportRow = (id: string, kind: string, over: Record<string, unknown> = {}) => ({
  id, kind, fiscalYear: 2026, currency: "USD", status: "draft", mappingState: "reviewed", manifestState: "reviewed",
  mappingVersionKey: null, fileSha256: "a".repeat(64), cpaReference: null, reviewerName: null, reviewedAt: null,
  supersededById: null, createdAt: "2026-11-01T00:00:00.000Z", preparerIdentity: { mode: "sponsor_partner", firmName: "Made-up Firm", partnerId: "p", userId: "u" }, ...over,
});
function taxRoutes(exports: unknown[]) {
  net.routes[`GET ${base}/tax-exports`] = {
    ok: true, legalForm: "delaware_lp", fiscalYears: [2026, 2025], kinds: ["k1_allocation", "ledger_statement", "t2_data"],
    manifest: { id: "tpm_1", version: 2, status: "reviewed", outputs: [
      { kind: "k1_allocation", applicable: true, reason: null, inputs: [] }, { kind: "ledger_statement", applicable: true, reason: null, inputs: [] },
      { kind: "t2_data", applicable: true, reason: null, inputs: [] },
    ] },
    mapping: null,
    exports, acknowledgements: [], directors: [], viewerDirectorOfficerId: null,
  };
  net.routes[`GET ${base}/tax-slips`] = { currency: "USD", manifest: null, batches: [] };
  net.routes[`GET ${base}/tax-residency`] = { assertions: [], subjects: [], forms: [] };
  net.routes[`GET ${base}/tax-exports/tex_k1/download`] = { refusalLines: [] };
}

/* ── The slip section ──────────────────────────────────────────────────────── */

const batch = (id: string, kind: string, fiscalYear: number) => ({
  id, kind, complete: true, slipCount: 1, totals: { slipsNetMinor: 91 }, holders: [],
  export: { fiscalYear, currency: "CAD", status: "reviewed", manifestState: "reviewed", cpaReference: "Made-up reference" },
});
function slipRoutes(batches: unknown[]) {
  net.routes[`GET ${base}/tax-slips`] = { currency: "CAD", manifest: { status: "reviewed", outputs: [{ kind: "t5_data", applicable: true, reason: null }] }, batches };
  net.routes[`GET ${base}/tax-residency`] = { assertions: [], subjects: [], forms: [] };
}

/* ── Ledger ────────────────────────────────────────────────────────────────── */

const figure = (lineCount: number, credits: string, debits: string) => ({ lineCount, creditsMinor: credits, debitsMinor: debits, netMinor: String(Number(credits) - Number(debits)), sourceRefs: [] });
function ledgerRoutes() {
  net.routes[`GET ${base}/bank-statements`] = { imports: [], coverage: [] };
  net.routes[`GET ${base}/reconciliation-summary`] = { summary: { currencies: [{ currency: "USD", groups: {
    matched: figure(1, "12500", "0"), classified: figure(0, "0", "0"), flagged: figure(0, "0", "0"), ignored: figure(0, "0", "0"), unmatched: figure(0, "0", "0"),
  }, total: figure(1, "12500", "0"), lines: [] }] } };
  net.routes[`GET ${base}/funds-receipts`] = { asOf: "2026-04-01", receipts: [], paidIn: [], subjects: [] };
}

describe("the spreadsheet buttons of the Tax, Ledger and Filings screens", () => {
  it("1. Tax draws a button beside the download of a ledger statement and of a K-1 allocation, and none beside T2 data", async () => {
    taxRoutes([exportRow("tex_ledger", "ledger_statement"), exportRow("tex_k1", "k1_allocation"), exportRow("tex_t2", "t2_data")]);
    mount(<TaxPanel spvId={SPV} canWrite={false} />);
    await screen.findByTestId("tax-export-tex_ledger");

    for (const id of ["tex_ledger", "tex_k1"]) {
      const row = rowOf(`tax-sheet-${id}`);
      /* The row stands right after the download that was there before, inside the same item of the list, and
         carries no note of its own. */
      const link = screen.getByTestId(`tax-download-${id}`);
      expect(link.parentElement).toBe(screen.getByTestId(`tax-export-${id}`));
      expect(row.parentElement).toBe(screen.getByTestId(`tax-export-${id}`));
      expect(row.previousElementSibling).toBe(link);
      expect(link.getAttribute("href")).toBe(`${base}/tax-exports/${id}/download`);
      expect(screen.queryByTestId(`tax-sheet-${id}-note`)).toBeNull();
    }
    /* The lines of the K-1 allocation follow the button as they followed the download. */
    expect(screen.getByTestId("tax-sheet-tex_k1-row").nextElementSibling).toBe(screen.getByTestId("tax-k1-tex_k1"));
    /* T2 data has its download and no spreadsheet. */
    expect(screen.getByTestId("tax-download-tex_t2").parentElement).toBe(screen.getByTestId("tax-export-tex_t2"));
    expect(screen.queryByTestId("tax-sheet-tex_t2")).toBeNull();
    expect(screen.queryByTestId("tax-sheet-tex_t2-row")).toBeNull();

    /* One note for the list, above it, in the section of the outputs. */
    const note = screen.getByTestId("tax-sheet-note");
    expect(note.textContent).toBe(LINE("note_stored"));
    expect(note.parentElement).toBe(screen.getByTestId("tax-exports"));
    expect(note.nextElementSibling!.tagName).toBe("UL");
    expect(note.nextElementSibling!.contains(screen.getByTestId("tax-export-tex_ledger"))).toBe(true);
    expect(screen.getAllByTestId("tax-sheet-note")).toHaveLength(1);

    /* Nothing is fetched until a button is pressed; then the stored output's own address with `.csv`. */
    expect(fileCalls()).toEqual([]);
    expect(await press("tax-sheet-tex_ledger")).toEqual({ method: "GET", url: `${base}/tax-exports/tex_ledger/download.csv` });
    expect(await press("tax-sheet-tex_k1")).toEqual({ method: "GET", url: `${base}/tax-exports/tex_k1/download.csv` });
    expect(saved).toEqual(["ledger_statement_2026_tex_ledger.csv", "k1_allocation_2026_tex_k1.csv"]);
  });

  it("2. Tax with outputs that have no spreadsheet draws no button and no note", async () => {
    taxRoutes([exportRow("tex_t2", "t2_data"), exportRow("tex_t183", "t183corp_data")]);
    mount(<TaxPanel spvId={SPV} canWrite={false} />);
    await screen.findByTestId("tax-export-tex_t2");
    expect(screen.getByTestId("tax-download-tex_t183")).toBeTruthy();
    expect(screen.queryByTestId("tax-sheet-note")).toBeNull();
    expect(document.querySelectorAll('[data-testid^="tax-sheet-"]')).toHaveLength(0);
    /* A ledger statement of another year than the one chosen is not listed, so it brings no note either. */
    cleanup();
    taxRoutes([exportRow("tex_t2", "t2_data"), exportRow("tex_earlier", "ledger_statement", { fiscalYear: 2025 })]);
    mount(<TaxPanel spvId={SPV} canWrite={false} />);
    await screen.findByTestId("tax-export-tex_t2");
    expect(screen.queryByTestId("tax-export-tex_earlier")).toBeNull();
    expect(screen.queryByTestId("tax-sheet-note")).toBeNull();
    expect(document.querySelectorAll('[data-testid^="tax-sheet-"]')).toHaveLength(0);
  });

  it("3. the slip section draws one button for each batch of the chosen year, after its download, and one note above the batches", async () => {
    slipRoutes([batch("tsb_one", "t5", 2026), batch("tsb_two", "nr4", 2026), batch("tsb_earlier", "t5", 2025)]);
    mount(<TaxSlipSection spvId={SPV} canWrite={false} fiscalYear={2026} />);
    await screen.findByTestId("slip-batch-tsb_one");

    for (const id of ["tsb_one", "tsb_two"]) {
      const row = rowOf(`slip-sheet-${id}`);
      const article = screen.getByTestId(`slip-batch-${id}`);
      expect(row.parentElement).toBe(article);
      const link = row.previousElementSibling as HTMLAnchorElement;
      expect(link.tagName).toBe("A");
      expect(link.textContent).toBe("Download prepared data");
      expect(link.getAttribute("href")).toBe(`${base}/tax-slips/${id}/download`);
      expect(link.parentElement).toBe(article);
      expect(screen.getByTestId(`slip-batch-${id}-state`).parentElement).toBe(article);
      expect(screen.queryByTestId(`slip-sheet-${id}-note`)).toBeNull();
    }
    expect(screen.queryByTestId("slip-batch-tsb_earlier")).toBeNull();
    expect(screen.queryByTestId("slip-sheet-tsb_earlier")).toBeNull();
    expect(document.querySelectorAll('button[data-testid^="slip-sheet-"]')).toHaveLength(2);

    const note = screen.getByTestId("slip-sheet-note");
    expect(note.textContent).toBe(LINE("note_stored"));
    expect(note.parentElement).toBe(screen.getByTestId("tax-slip-section"));
    expect(note.nextElementSibling).toBe(screen.getByTestId("slip-batch-tsb_one"));
    expect(screen.getAllByTestId("slip-sheet-note")).toHaveLength(1);

    expect(await press("slip-sheet-tsb_one")).toEqual({ method: "GET", url: `${base}/tax-slips/tsb_one/download.csv` });
    expect(await press("slip-sheet-tsb_two")).toEqual({ method: "GET", url: `${base}/tax-slips/tsb_two/download.csv` });
    expect(saved).toEqual(["t5-2026.csv", "nr4-2026.csv"]);
  });

  it("4. the slip section with no batch of the chosen year draws no button and no note", async () => {
    slipRoutes([batch("tsb_earlier", "t5", 2025)]);
    mount(<TaxSlipSection spvId={SPV} canWrite={false} fiscalYear={2026} />);
    await screen.findByTestId("tax-slip-section");
    expect(screen.queryByTestId("slip-batch-tsb_earlier")).toBeNull();
    expect(screen.queryByTestId("slip-sheet-note")).toBeNull();
    expect(document.querySelectorAll('[data-testid^="slip-sheet-"]')).toHaveLength(0);
  });

  it("5. Ledger draws its button under the period form once the summary is read, and the file is asked for with the period the screen shows", async () => {
    ledgerRoutes();
    mount(<LedgerPanel spvId={SPV} canWrite={false} />);
    await screen.findByTestId("ledger-summary-USD");

    const section = screen.getByTestId("ledger-summary");
    const row = rowOf("ledger-summary-sheet");
    expect(row.parentElement).toBe(section);
    /* Heading, period form, the button's row, then the table, in that order, all children of the section. */
    const form = row.previousElementSibling as HTMLElement;
    expect(form.tagName).toBe("FORM");
    expect(form.parentElement).toBe(section);
    expect(form.previousElementSibling!.tagName).toBe("H3");
    expect(row.nextElementSibling).toBe(screen.getByTestId("ledger-summary-USD"));
    expect(screen.getByTestId("ledger-summary-sheet-note").textContent).toBe(LINE("note_rows"));
    expect(screen.getByTestId("ledger-summary-sheet-note").className).toBe(NOTE_CLASSES);
    expect(Array.from(row.children)).toEqual([screen.getByTestId("ledger-summary-sheet-wrap"), screen.getByTestId("ledger-summary-sheet-note")]);
    expect(screen.getAllByTestId("ledger-summary-sheet")).toHaveLength(1);

    /* No period on the screen: no period in the request for the file. */
    expect(await press("ledger-summary-sheet")).toEqual({ method: "GET", url: `${base}/reconciliation-summary.csv` });

    /* The dates typed are not sent until the screen shows them. */
    fireEvent.change(document.getElementById("ledger-start")!, { target: { value: "2026-03-01" } });
    fireEvent.change(document.getElementById("ledger-end")!, { target: { value: "2026-03-31" } });
    expect(await press("ledger-summary-sheet")).toEqual({ method: "GET", url: `${base}/reconciliation-summary.csv` });

    fireEvent.submit(form);
    await waitFor(() => expect(net.calls.some((c) => c.url === `${base}/reconciliation-summary?periodStart=2026-03-01&periodEnd=2026-03-31`)).toBe(true));
    await screen.findByTestId("ledger-summary-USD");
    expect(await press("ledger-summary-sheet")).toEqual({ method: "GET", url: `${base}/reconciliation-summary.csv?periodStart=2026-03-01&periodEnd=2026-03-31` });

    /* One date alone is sent alone, as the screen's own request sends it. */
    fireEvent.change(document.getElementById("ledger-end")!, { target: { value: "" } });
    fireEvent.submit(form);
    await waitFor(() => expect(net.calls.some((c) => c.url === `${base}/reconciliation-summary?periodStart=2026-03-01`)).toBe(true));
    await screen.findByTestId("ledger-summary-USD");
    expect(await press("ledger-summary-sheet")).toEqual({ method: "GET", url: `${base}/reconciliation-summary.csv?periodStart=2026-03-01` });
    expect(saved).toEqual(Array(4).fill(`reconciliation-${SPV}.csv`));
  });

  it("6. Ledger draws no button while the summary cannot be read", async () => {
    ledgerRoutes();
    net.routes[`GET ${base}/reconciliation-summary`] = new Error("503: LEDGER_UNAVAILABLE");
    mount(<LedgerPanel spvId={SPV} canWrite={false} />);
    await screen.findByTestId("ledger-summary-unavailable");
    expect(screen.queryByTestId("ledger-summary-sheet")).toBeNull();
    expect(screen.queryByTestId("ledger-summary-sheet-row")).toBeNull();
  });

  it("7. Filings draws its button once the list has loaded, not before, and not when the list cannot be read", async () => {
    net.routes[`GET ${base}/filings`] = { obligations: [], pendingRules: [], earlierPeriods: [], skipped: null, jobsOff: false };
    net.hold.add(`GET ${base}/filings`);
    mount(<FilingsPanel spvId={SPV} canWrite={false} />);
    await waitFor(() => expect(net.release.length).toBe(1));
    const panel = screen.getByTestId("filings-panel");
    expect(screen.queryByTestId("filings-sheet")).toBeNull();
    expect(screen.queryByTestId("filings-sheet-row")).toBeNull();

    await act(async () => { net.release.shift()!(); });
    await screen.findByTestId("filings-sheet");
    const row = rowOf("filings-sheet");
    /* Heading, the sentence that says what the screen is, then the button's row: all children of the panel. */
    expect(row.parentElement).toBe(panel);
    const sentence = row.previousElementSibling as HTMLElement;
    expect(sentence.tagName).toBe("P");
    expect(sentence.parentElement).toBe(panel);
    expect(sentence.previousElementSibling!.tagName).toBe("H2");
    expect(panel.firstElementChild).toBe(sentence.previousElementSibling);
    expect(screen.getByTestId("filings-sheet-note").textContent).toBe(LINE("note_rows"));
    expect(screen.getByTestId("filings-sheet-note").className).toBe(NOTE_CLASSES);
    expect(Array.from(row.children)).toEqual([screen.getByTestId("filings-sheet-wrap"), screen.getByTestId("filings-sheet-note")]);
    expect(await press("filings-sheet")).toEqual({ method: "GET", url: `${base}/filings.csv` });
    expect(saved).toEqual([`filings-${SPV}.csv`]);
    cleanup();

    net.hold.clear();
    net.routes[`GET ${base}/filings`] = new Error("503: FILINGS_UNAVAILABLE");
    mount(<FilingsPanel spvId={SPV} canWrite={false} />);
    await screen.findByRole("alert");
    expect(screen.queryByTestId("filings-sheet")).toBeNull();
    expect(screen.queryByTestId("filings-sheet-row")).toBeNull();
  });

  it("8. Ledger: after the summary was read, a later read of the same period that fails takes the button away and leaves the form and the table as they were beside the failure line; a read that succeeds again brings it back", async () => {
    const client = newClient();
    const reads = () => net.calls.filter((c) => c.url === `${base}/reconciliation-summary`).length;
    const reread = async () => { await act(async () => { await client.refetchQueries({ queryKey: [base, "reconciliation-summary", "", ""], exact: true }); }); };
    ledgerRoutes();
    const answer = net.routes[`GET ${base}/reconciliation-summary`];
    mount(<LedgerPanel spvId={SPV} canWrite={false} />, client);
    await screen.findByTestId("ledger-summary-USD");
    const section = screen.getByTestId("ledger-summary");
    const form = rowOf("ledger-summary-sheet").previousElementSibling as HTMLElement;
    expect(form.tagName).toBe("FORM");
    expect(reads()).toBe(1);
    const tableBefore = screen.getByTestId("ledger-summary-USD").textContent;
    const childrenBefore = section.children.length;
    expect(screen.queryByTestId("ledger-summary-unavailable")).toBeNull();

    /* The same request, on the same client, now fails. */
    net.routes[`GET ${base}/reconciliation-summary`] = new Error("503: LEDGER_UNAVAILABLE");
    await reread();
    expect(reads()).toBe(2);
    expect(client.getQueryState([base, "reconciliation-summary", "", ""])!.status).toBe("error");
    const failure = await screen.findByTestId("ledger-summary-unavailable");
    expect(screen.queryByTestId("ledger-summary-sheet")).toBeNull();
    expect(screen.queryByTestId("ledger-summary-sheet-row")).toBeNull();
    expect(screen.queryByTestId("ledger-summary-sheet-note")).toBeNull();
    /* The heading, the period form, the failure line and the table of the earlier read, in that order: the
       failure line has taken no place but its own, and only the button's row is gone. */
    expect(form.parentElement).toBe(section);
    expect(form.previousElementSibling!.tagName).toBe("H3");
    expect(form.nextElementSibling).toBe(failure);
    expect(failure.nextElementSibling).toBe(screen.getByTestId("ledger-summary-USD"));
    expect(screen.getByTestId("ledger-summary-USD").textContent).toBe(tableBefore);
    expect(section.children.length).toBe(childrenBefore);
    expect(fileCalls()).toEqual([]);

    /* The request succeeds again: the failure line goes and the button is back under the form. */
    net.routes[`GET ${base}/reconciliation-summary`] = answer;
    await reread();
    expect(reads()).toBe(3);
    await waitFor(() => expect(screen.queryByTestId("ledger-summary-unavailable")).toBeNull());
    expect(rowOf("ledger-summary-sheet").previousElementSibling).toBe(form);
    expect(screen.getByTestId("ledger-summary-sheet-row").nextElementSibling).toBe(screen.getByTestId("ledger-summary-USD"));
    expect(section.children.length).toBe(childrenBefore);
    expect(await press("ledger-summary-sheet")).toEqual({ method: "GET", url: `${base}/reconciliation-summary.csv` });
  });

  it("9. Tax: after the outputs were read, a later read of the same list that fails takes the buttons and their note away and leaves every output with its download beside the failure line; a read that succeeds again brings them back", async () => {
    const client = newClient();
    const reads = () => net.calls.filter((c) => c.url === `${base}/tax-exports`).length;
    const reread = async () => { await act(async () => { await client.refetchQueries({ queryKey: [base, "tax-exports"], exact: true }); }); };
    const itemsShown = () => Array.from(screen.getByTestId("tax-exports").querySelectorAll('li[data-testid^="tax-export-"]')).map((li) => li.getAttribute("data-testid"));
    taxRoutes([exportRow("tex_ledger", "ledger_statement"), exportRow("tex_k1", "k1_allocation"), exportRow("tex_t2", "t2_data")]);
    const answer = net.routes[`GET ${base}/tax-exports`];
    mount(<TaxPanel spvId={SPV} canWrite={false} />, client);
    await screen.findByTestId("tax-export-tex_ledger");
    rowOf("tax-sheet-tex_ledger"); rowOf("tax-sheet-tex_k1");
    expect(screen.getByTestId("tax-sheet-note").textContent).toBe(LINE("note_stored"));
    expect(reads()).toBe(1);
    const itemsBefore = itemsShown();
    expect(itemsBefore).toEqual(["tax-export-tex_ledger", "tax-export-tex_k1", "tax-export-tex_t2"]);
    /* The words of the screen arrive after its rows; what each output shows is recorded once they are drawn. */
    await waitFor(() => {
      for (const id of ["tex_ledger", "tex_k1", "tex_t2"]) {
        expect(screen.getByTestId(`tax-download-${id}`).textContent).not.toBe("");
        expect(screen.getByTestId(`tax-not-reviewed-${id}`).textContent).not.toBe("");
      }
      expect(screen.getByTestId("tax-k1-not-reviewed-tex_k1").textContent).not.toBe("");
    });
    const textBefore = (id: string) => Array.from(screen.getByTestId(`tax-export-${id}`).children).filter((c) => !(c.getAttribute("data-testid") ?? "").startsWith("tax-sheet-")).map((c) => c.textContent);
    const before = Object.fromEntries(["tex_ledger", "tex_k1", "tex_t2"].map((id) => [id, textBefore(id)]));
    const yearBefore = (screen.getByTestId("tax-year") as HTMLSelectElement).value;
    expect(screen.queryByTestId("tax-unavailable")).toBeNull();

    /* The same request, on the same client, now fails. */
    net.routes[`GET ${base}/tax-exports`] = new Error("503: TAX_UNAVAILABLE");
    await reread();
    expect(reads()).toBe(2);
    expect(client.getQueryState([base, "tax-exports"])!.status).toBe("error");
    await screen.findByTestId("tax-unavailable");
    expect(screen.queryByTestId("tax-sheet-note")).toBeNull();
    expect(document.querySelectorAll('[data-testid^="tax-sheet-"]')).toHaveLength(0);
    /* Every output of the earlier read is still listed, in the same order, with its download and its other lines;
       the lines of the K-1 allocation now follow its download directly, as they did before this release. */
    expect(itemsShown()).toEqual(itemsBefore);
    for (const id of ["tex_ledger", "tex_k1", "tex_t2"]) {
      const link = screen.getByTestId(`tax-download-${id}`);
      expect(link.parentElement).toBe(screen.getByTestId(`tax-export-${id}`));
      expect(link.getAttribute("href")).toBe(`${base}/tax-exports/${id}/download`);
      expect(Array.from(screen.getByTestId(`tax-export-${id}`).children).map((c) => c.textContent)).toEqual(before[id]);
    }
    expect(screen.getByTestId("tax-download-tex_k1").nextElementSibling).toBe(screen.getByTestId("tax-k1-tex_k1"));
    expect(screen.getByTestId("tax-exports").querySelector("ul")!.previousElementSibling!.tagName).toBe("H3");
    expect((screen.getByTestId("tax-year") as HTMLSelectElement).value).toBe(yearBefore);
    expect(screen.getByTestId("tax-slip-section")).toBeTruthy();
    expect(fileCalls()).toEqual([]);

    /* The request succeeds again: the failure line goes, and the note and the two buttons are back in their places. */
    net.routes[`GET ${base}/tax-exports`] = answer;
    await reread();
    expect(reads()).toBe(3);
    await waitFor(() => expect(screen.queryByTestId("tax-unavailable")).toBeNull());
    await screen.findByTestId("tax-sheet-tex_ledger");
    expect(screen.getByTestId("tax-sheet-note").nextElementSibling!.tagName).toBe("UL");
    for (const id of ["tex_ledger", "tex_k1"]) expect(rowOf(`tax-sheet-${id}`).previousElementSibling).toBe(screen.getByTestId(`tax-download-${id}`));
    expect(screen.queryByTestId("tax-sheet-tex_t2")).toBeNull();
    expect(itemsShown()).toEqual(itemsBefore);
    expect(await press("tax-sheet-tex_ledger")).toEqual({ method: "GET", url: `${base}/tax-exports/tex_ledger/download.csv` });
    expect(saved).toEqual(["ledger_statement_2026_tex_ledger.csv"]);
  });
});
