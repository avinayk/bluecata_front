/**
 * Release 26.98.0 · the year type of the fee statement on the Fees screen of a managed vehicle.
 *
 * The statement was by calendar year only. The screen now has a second choice, "Year type": the calendar year, as
 * before, or the fiscal year of the vehicle. It starts on the calendar year, and then the request, its address
 * and what is drawn are the ones of before. Choosing the fiscal year asks for the same statement with
 * `basis=fiscal` and shows the period the server answered with. Where the server says the fiscal year cannot be
 * worked out, the screen says what to record; any other failure is shown as every failure of the screen is.
 * The spreadsheet button asks for the file of the year and the year type the screen shows. After a read of the
 * statement that fails, the tables of an earlier read stay on the screen; the button and the period line do not.
 *
 * The real component is rendered. Only the transport is replaced; no approved record is served, so the words are
 * the ones the release stores.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import FeesPanel from "../FeesPanel";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

/* What the transport answers. `fiscal` decides the answer to a statement asked for with `basis=fiscal`: the
   statement with its period, the refusal that says the fiscal year cannot be worked out, or another refusal. */
const net = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string }>,
  fiscal: "ok" as "ok" | "unavailable" | "year_invalid" | "no_period",
}));
const SPV = "spv_98000000000000c3";
const base = `/api/partner/me/spv/${SPV}`;
const NOW_YEAR = new Date().getUTCFullYear();

const plan = {
  id: "p1", templateKey: "capavate_administration", currency: "USD", closingAmountMinor: 100000, anniversaryAmountMinor: 50000, anniversaryCount: 3,
  perEventAmountMinor: 0, perInvestorAmountMinor: 0, investorThreshold: 0, formationFeeMinor: 0, formationFeePayer: null, earlyExitPolicy: "waive_remaining",
  status: "acknowledged", acknowledgedAt: "2026-01-05T00:00:00Z",
};
const charge = (id: string, amountMinor: number, dueAt: string) => ({
  id, triggerKind: "closing", triggerRef: "c1", amountMinor, currency: "USD", dueAt, status: "billable", invoiceId: null, overdue: false, daysOverdue: 0, reason: null, settlement: null,
});
const totals = (billedMinor: number) => [{ currency: "USD", billedMinor, settledMinor: 0, waivedMinor: 0, outstandingMinor: billedMinor }];

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  const json = (body: unknown) => ({ ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body });
  return {
    ...actual,
    apiRequest: async (method: string, url: string) => {
      net.calls.push({ method, url });
      const at = new URL(url, "http://fixture");
      if (at.pathname === "/api/guidance") {
        const keys = (at.searchParams.get("keys") ?? "").split(",").filter(Boolean);
        return json({ ok: true, records: {}, missing: keys });
      }
      if (at.pathname.endsWith(".csv")) return { ok: true, status: 200, statusText: "200", blob: async () => new Blob(["a,b\r\n"], { type: "text/csv" }) };
      if (at.pathname.endsWith("/fees")) return json({ ok: true, plan, charges: [charge("ch_a", 100000, "2026-02-01")], disbursements: [], engineCarry: [] });
      if (at.pathname.endsWith("/fee-statement")) {
        const year = Number(at.searchParams.get("year"));
        if (at.searchParams.get("basis") !== "fiscal") {
          return json({ ok: true, statement: { year, charges: [charge("ch_calendar", 100000, `${year}-02-01`)], totals: totals(100000), disbursements: [] } });
        }
        /* The refusals of the fee routes: status 400 with the code in `error`. */
        if (net.fiscal === "unavailable") throw new actual.ApiError(400, "The request was refused.", "FEE_STATEMENT_FISCAL_YEAR_UNAVAILABLE", { ok: false, error: "FEE_STATEMENT_FISCAL_YEAR_UNAVAILABLE", reason: "formation_facts_missing" });
        if (net.fiscal === "year_invalid") throw new actual.ApiError(400, "The request was refused.", "FEE_STATEMENT_YEAR_INVALID", { ok: false, error: "FEE_STATEMENT_YEAR_INVALID" });
        const statement = { year, charges: [charge("ch_fiscal", 70000, `${year - 1}-09-01`)], totals: totals(70000), disbursements: [] };
        return json({ ok: true, statement: net.fiscal === "no_period" ? statement : { ...statement, basis: "fiscal", period: { start: `${year - 1}-07-01`, end: `${year}-06-30` } } });
      }
      throw new Error(`The test set no answer for ${method} ${url}`);
    },
  };
});

const LINE = (suffix: string) => PARTNER_WAVE_H_SEED[`partner.workspace.vehicle.reports.${suffix}` as keyof typeof PARTNER_WAVE_H_SEED].body;
const statementCalls = () => net.calls.filter((c) => new URL(c.url, "http://fixture").pathname.endsWith("/fee-statement")).map((c) => c.url);
const fileCalls = () => net.calls.filter((c) => new URL(c.url, "http://fixture").pathname.endsWith(".csv")).map((c) => c.url);
const saved: string[] = [];
const basisSelect = () => screen.getByTestId("statement-basis") as HTMLSelectElement;
const chargesShown = () => Array.from(screen.getByTestId("fee-statement").querySelectorAll('[data-testid^="fee-charge-"]')).map((n) => n.getAttribute("data-testid"));

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
function mount(client: QueryClient = newClient()) {
  return render(<QueryClientProvider client={client}>
    <FeesPanel spvId={SPV} canWrite={false} onChanged={() => {}} />
  </QueryClientProvider>);
}
async function press() {
  const before = fileCalls().length;
  fireEvent.click(screen.getByTestId("fee-statement-sheet"));
  await waitFor(() => expect(fileCalls().length).toBe(before + 1));
  await waitFor(() => expect((screen.getByTestId("fee-statement-sheet") as HTMLButtonElement).disabled).toBe(false));
  return fileCalls()[before];
}

beforeEach(() => {
  net.calls.length = 0; net.fiscal = "ok"; saved.length = 0;
  (URL as unknown as { createObjectURL: unknown }).createObjectURL = vi.fn(() => "blob:fixture");
  (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("the year type of the fee statement", () => {
  it("1. the choice starts on the calendar year, the request is the one of before, and the screen draws what it drew, with the new choice and the button between the year and the table", async () => {
    mount();
    await screen.findByTestId("statement-total-USD");

    expect(basisSelect().value).toBe("calendar");
    expect(Array.from(basisSelect().options).map((o) => [o.value, o.textContent])).toEqual([
      ["calendar", "Calendar year (1 January to 31 December)"], ["fiscal", "Fiscal year of this vehicle"]]);
    expect(basisSelect().parentElement!.tagName).toBe("LABEL");
    expect(basisSelect().parentElement!.firstElementChild!.textContent).toBe("Year type");
    /* The new choice has the look of the year choice, which is as it was, and one class more: it may not be wider
       than the screen. */
    expect((screen.getByTestId("statement-year") as HTMLSelectElement).className).toBe("h-9 rounded-md border px-2 text-sm");
    expect(basisSelect().className).toBe("h-9 max-w-full rounded-md border px-2 text-sm");
    expect(basisSelect().className.split(" ").filter((c) => c !== "max-w-full").join(" ")).toBe((screen.getByTestId("statement-year") as HTMLSelectElement).className);

    /* The request of before, and only it. */
    expect(statementCalls()).toEqual([`${base}/fee-statement?year=${NOW_YEAR}`]);
    expect(chargesShown()).toEqual(["fee-charge-ch_calendar"]);
    expect(screen.queryByTestId("statement-period")).toBeNull();
    expect(screen.queryByTestId("statement-fiscal-unavailable")).toBeNull();
    expect(screen.queryByTestId("managed-error")).toBeNull();

    /* Order inside the section: the year, the year type, the button's row, the charges, the totals. Each is a
       child of the section, as the year and the tables were. */
    const section = screen.getByTestId("fee-statement");
    const yearLabel = screen.getByTestId("statement-year").parentElement!;
    const typeLabel = basisSelect().parentElement!;
    const row = screen.getByTestId("fee-statement-sheet-row");
    expect(yearLabel.parentElement).toBe(section);
    expect(typeLabel.parentElement).toBe(section);
    expect(row.parentElement).toBe(section);
    expect(yearLabel.nextElementSibling).toBe(typeLabel);
    expect(typeLabel.nextElementSibling).toBe(row);
    expect(row.className).toBe("flex flex-wrap items-center gap-2");
    /* On this screen the note stands under the button at every width: it asks for a whole row, with no rule for a
       wider screen. */
    expect(Array.from(row.children)).toEqual([screen.getByTestId("fee-statement-sheet-wrap"), screen.getByTestId("fee-statement-sheet-note")]);
    expect(screen.getByTestId("fee-statement-sheet-note").className).toBe("min-w-0 basis-full text-xs text-[var(--cv-color-text-muted)]");
    expect(row.nextElementSibling!.contains(screen.getByTestId("fee-charge-ch_calendar"))).toBe(true);
    expect(row.nextElementSibling!.parentElement).toBe(section);
    expect(screen.getByTestId("statement-total-USD").closest("table")!.parentElement).toBe(section);
    expect(screen.getByTestId("fee-statement-sheet").textContent).toBe("Download spreadsheet (CSV)");
    expect(screen.getByTestId("fee-statement-sheet-note").textContent).toBe(LINE("note_rows"));

    /* The file of the calendar year. */
    expect(await press()).toBe(`${base}/fee-statement.csv?year=${NOW_YEAR}`);
    expect(saved).toEqual([`fee-statement-${SPV}-${NOW_YEAR}.csv`]);
  });

  it("2. choosing the fiscal year sends `basis=fiscal`, shows the period the server answered with, and the button asks for the fiscal file", async () => {
    mount();
    await screen.findByTestId("statement-total-USD");
    fireEvent.change(basisSelect(), { target: { value: "fiscal" } });
    const line = await screen.findByTestId("statement-period");

    expect(basisSelect().value).toBe("fiscal");
    expect(statementCalls()).toEqual([`${base}/fee-statement?year=${NOW_YEAR}`, `${base}/fee-statement?year=${NOW_YEAR}&basis=fiscal`]);
    expect(LINE("fees_fiscal_period")).toBe("Showing charges due from {start} to {end}, the vehicle's fiscal year {year}. Example: with a fiscal year end of 30 June, fiscal year 2026 runs from 2025-07-01 to 2026-06-30.");
    expect(line.textContent).toBe(`Showing charges due from ${NOW_YEAR - 1}-07-01 to ${NOW_YEAR}-06-30, the vehicle's fiscal year ${NOW_YEAR}. Example: with a fiscal year end of 30 June, fiscal year 2026 runs from 2025-07-01 to 2026-06-30.`);
    /* The line stands between the choice and the button's row. */
    expect(line.previousElementSibling).toBe(basisSelect().parentElement);
    expect(line.nextElementSibling).toBe(screen.getByTestId("fee-statement-sheet-row"));
    expect(line.parentElement).toBe(screen.getByTestId("fee-statement"));
    /* The charges are the ones of the fiscal answer. */
    await waitFor(() => expect(chargesShown()).toEqual(["fee-charge-ch_fiscal"]));

    expect(await press()).toBe(`${base}/fee-statement.csv?year=${NOW_YEAR}&basis=fiscal`);
    expect(saved).toEqual([`fee-statement-${SPV}-FY${NOW_YEAR}.csv`]);

    /* Another year keeps the year type; the request and the file follow. */
    fireEvent.change(screen.getByTestId("statement-year"), { target: { value: String(NOW_YEAR - 1) } });
    await waitFor(() => expect(screen.getByTestId("statement-period").textContent).toContain(`from ${NOW_YEAR - 2}-07-01 to ${NOW_YEAR - 1}-06-30, the vehicle's fiscal year ${NOW_YEAR - 1}.`));
    expect(statementCalls().slice(-1)).toEqual([`${base}/fee-statement?year=${NOW_YEAR - 1}&basis=fiscal`]);
    expect(await press()).toBe(`${base}/fee-statement.csv?year=${NOW_YEAR - 1}&basis=fiscal`);
    expect(saved.slice(-1)).toEqual([`fee-statement-${SPV}-FY${NOW_YEAR - 1}.csv`]);

    /* Back to the calendar year: the period line goes, and the request is the one of before again. */
    fireEvent.change(basisSelect(), { target: { value: "calendar" } });
    await waitFor(() => expect(screen.queryByTestId("statement-period")).toBeNull());
    await waitFor(() => expect(chargesShown()).toEqual(["fee-charge-ch_calendar"]));
    expect(statementCalls().slice(-1)).toEqual([`${base}/fee-statement?year=${NOW_YEAR - 1}`]);
    expect(await press()).toBe(`${base}/fee-statement.csv?year=${NOW_YEAR - 1}`);
    expect(saved.slice(-1)).toEqual([`fee-statement-${SPV}-${NOW_YEAR - 1}.csv`]);
  });

  it("3. where the server says the fiscal year cannot be worked out, the screen shows the stored line that says what to record, and no table, button or period", async () => {
    net.fiscal = "unavailable";
    mount();
    await screen.findByTestId("statement-total-USD");
    fireEvent.change(basisSelect(), { target: { value: "fiscal" } });
    const alert = await screen.findByTestId("statement-fiscal-unavailable");

    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toBe(LINE("fees_fiscal_unavailable"));
    expect(alert.textContent!.startsWith("The fiscal year cannot be worked out for this vehicle and year. Record the vehicle's formation date and fiscal year end under Formation facts")).toBe(true);
    expect(alert.parentElement).toBe(screen.getByTestId("fee-statement"));
    expect(screen.queryByTestId("managed-error")).toBeNull();
    expect(screen.queryByTestId("statement-period")).toBeNull();
    expect(screen.queryByTestId("fee-statement-sheet")).toBeNull();
    expect(screen.queryByTestId("statement-total-USD")).toBeNull();
    expect(chargesShown()).toEqual([]);
    /* The choice stays where it is, so the person can go back. */
    expect(basisSelect().value).toBe("fiscal");
    fireEvent.change(basisSelect(), { target: { value: "calendar" } });
    await screen.findByTestId("statement-total-USD");
    expect(screen.queryByTestId("statement-fiscal-unavailable")).toBeNull();
    expect(screen.getByTestId("fee-statement-sheet")).toBeTruthy();
  });

  it("4. any other failure of the fiscal statement is shown as every failure of the screen is, not with the line about the fiscal year", async () => {
    net.fiscal = "year_invalid";
    mount();
    await screen.findByTestId("statement-total-USD");
    fireEvent.change(basisSelect(), { target: { value: "fiscal" } });
    const alert = await screen.findByTestId("managed-error");

    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.closest('[data-testid="fee-statement"]')).toBe(screen.getByTestId("fee-statement"));
    expect(screen.queryByTestId("statement-fiscal-unavailable")).toBeNull();
    expect(screen.getByTestId("fee-statement").textContent).not.toContain("The fiscal year cannot be worked out");
    expect(screen.queryByTestId("statement-period")).toBeNull();
    expect(screen.queryByTestId("fee-statement-sheet")).toBeNull();
  });

  it("5. a fiscal answer that carries no period shows no period line, and the statement and its button are drawn", async () => {
    net.fiscal = "no_period";
    mount();
    await screen.findByTestId("statement-total-USD");
    fireEvent.change(basisSelect(), { target: { value: "fiscal" } });
    await waitFor(() => expect(chargesShown()).toEqual(["fee-charge-ch_fiscal"]));
    expect(screen.queryByTestId("statement-period")).toBeNull();
    expect(screen.getByTestId("fee-statement-sheet")).toBeTruthy();
    expect(basisSelect().parentElement!.nextElementSibling).toBe(screen.getByTestId("fee-statement-sheet-row"));
  });

  it("6. after a fiscal statement was read, a later read of the same statement that is refused takes the button and the period line away and leaves the tables as they were beside the refusal; a read that succeeds again brings both back", async () => {
    const client = newClient();
    const fiscalAddress = `${base}/fee-statement?year=${NOW_YEAR}&basis=fiscal`;
    const reads = () => statementCalls().filter((u) => u === fiscalAddress).length;
    const reread = async () => { await act(async () => { await client.refetchQueries({ queryKey: ["/api/partner/me/spv", SPV, "fees", "statement", NOW_YEAR, "fiscal"], exact: true }); }); };
    mount(client);
    await screen.findByTestId("statement-total-USD");
    fireEvent.change(basisSelect(), { target: { value: "fiscal" } });
    const periodBefore = (await screen.findByTestId("statement-period")).textContent;
    await waitFor(() => expect(chargesShown()).toEqual(["fee-charge-ch_fiscal"]));
    expect(screen.getByTestId("fee-statement-sheet")).toBeTruthy();
    expect(reads()).toBe(1);
    const section = screen.getByTestId("fee-statement");
    const totalsBefore = screen.getByTestId("statement-total-USD").textContent;
    const yearLabel = screen.getByTestId("statement-year").parentElement!;
    const typeLabel = basisSelect().parentElement!;

    /* The same request, on the same client, is now refused. */
    net.fiscal = "unavailable";
    await reread();
    expect(reads()).toBe(2);
    expect(client.getQueryState(["/api/partner/me/spv", SPV, "fees", "statement", NOW_YEAR, "fiscal"])!.status).toBe("error");
    const alert = await screen.findByTestId("statement-fiscal-unavailable");
    expect(alert.textContent).toBe(LINE("fees_fiscal_unavailable"));
    expect(alert.parentElement).toBe(section);
    /* Neither the period of the earlier answer nor a file is offered beside the refusal. */
    expect(screen.queryByTestId("statement-period")).toBeNull();
    expect(screen.queryByTestId("fee-statement-sheet")).toBeNull();
    expect(screen.queryByTestId("fee-statement-sheet-row")).toBeNull();
    expect(screen.queryByTestId("fee-statement-sheet-note")).toBeNull();
    expect(section.textContent).not.toContain("Showing charges due from");
    /* What the screen showed before stays as it was: the two choices, with the year type still on fiscal, and the
       two tables of the earlier read, directly after the choices. */
    expect(yearLabel.parentElement).toBe(section);
    expect(yearLabel.nextElementSibling).toBe(typeLabel);
    expect(basisSelect().value).toBe("fiscal");
    expect(chargesShown()).toEqual(["fee-charge-ch_fiscal"]);
    expect(typeLabel.nextElementSibling!.contains(screen.getByTestId("fee-charge-ch_fiscal"))).toBe(true);
    expect(screen.getByTestId("statement-total-USD").textContent).toBe(totalsBefore);
    expect(screen.getByTestId("statement-total-USD").closest("table")!.parentElement).toBe(section);
    expect(fileCalls()).toEqual([]);

    /* The request succeeds again: the refusal goes, and the period line and the button are back in their places. */
    net.fiscal = "ok";
    await reread();
    expect(reads()).toBe(3);
    await waitFor(() => expect(screen.queryByTestId("statement-fiscal-unavailable")).toBeNull());
    const line = await screen.findByTestId("statement-period");
    expect(line.textContent).toBe(periodBefore);
    expect(line.previousElementSibling).toBe(typeLabel);
    expect(line.nextElementSibling).toBe(screen.getByTestId("fee-statement-sheet-row"));
    expect(await press()).toBe(`${base}/fee-statement.csv?year=${NOW_YEAR}&basis=fiscal`);
    expect(saved).toEqual([`fee-statement-${SPV}-FY${NOW_YEAR}.csv`]);
  });
});
