/**
 * Release 26.98.0 · the spreadsheet buttons on the tabs of the vehicle page: Capital accounts on the LPs tab,
 * Holdings on the NAV tab, and the Side letters tab.
 *
 * Each button stands on a line of its own between a heading or a sentence and the rows it is a file of. It is
 * drawn only when there are rows to put into a file that were read from the server just now: Capital accounts
 * only when its rows were read live, NAV and Side letters only when there is at least one row. Nothing that was
 * on the tab before has moved: the Capital accounts grid keeps its five headers and its rows, and the button is
 * a sibling of the grid, never inside a row. After a read of the capital accounts that fails, the rows of an earlier
 * read stay on the tab and the button is not offered with them.
 *
 * The real vehicle page is rendered and each tab is really opened. Only the transport is replaced; no approved
 * record is served, so the words are the ones the release stores.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SpvDetailTabs, type SpvDetail } from "../SpvDetailTabs";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

/* What the transport answers. `routes` holds the answer to "GET <address>": a body, or an error to throw. An
   address in `hold` stays open for the whole case. Every other read is answered with an empty record, as a
   vehicle with nothing recorded would be. */
const net = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string }>,
  routes: {} as Record<string, unknown>,
  hold: new Set<string>(),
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
      if (net.hold.has(key)) await new Promise<void>(() => undefined);
      const answer = net.routes[key];
      if (answer instanceof Error) throw answer;
      if (answer !== undefined) return json(answer);
      if (address.includes("/capabilities")) return json({ role: "sponsor", appointmentId: null, capabilities: [], sponsorOnly: [] });
      return json({});
    },
  };
});

const SPV = "spv_98000000000000c3";
const base = `/api/partner/me/spv/${SPV}`;
const LINE = (suffix: string) => PARTNER_WAVE_H_SEED[`partner.workspace.vehicle.reports.${suffix}` as keyof typeof PARTNER_WAVE_H_SEED].body;
const fileCalls = () => net.calls.filter((c) => c.url.split("?")[0].endsWith(".csv"));
const saved: string[] = [];

/** A vehicle whose page answer carries one capital account row, used when the rows are not read live. */
function vehicle(): SpvDetail {
  return {
    spv: {
      status: "open", archivedAt: null, jurisdiction: "delaware", lpVisibility: "own_only", closeDate: null,
      targetRaiseMinor: 100_000_00, terms: { vintage: 2026 }, revisionHash: null, updatedAt: null,
    },
    mandate: { mode: "deal_specific", sector: ["Fintech"], geography: ["United States"], stage: ["seed"] },
    fees: [], subscriptions: [], register: [],
    deployments: [], distributions: [], documents: [], transfers: [],
    capitalAccounts: [{ investorId: "u_page_holder", contributedMinor: 1_000_00, confirmedMinor: 1_000_00, distributedMinor: 0, dpiRatio: null }],
    closeSummary: { confirmedCount: 0, confirmedMinor: 0, targetMinor: 100_000_00, underTarget: true, shortfallMinor: 100_000_00, suggestedTargetMinor: 0, note: "" },
  } as unknown as SpvDetail;
}
const accountRow = (investorId: string, contributedMinor: number, distributedMinor: number, dpiRatio: number | null) => ({ investorId, contributedMinor, confirmedMinor: contributedMinor, distributedMinor, dpiRatio });

const holding = (deploymentId: string) => ({
  deploymentId, companyId: "co_made_up", shares: "100", costMinor: 100000, currency: "USD",
  fairValueMinor: 250000, pricePerShare: 25, pricePerShareExact: "25.000000", priceBasis: "exact",
  markSource: "derived_priced_round", overrideOrigin: null, valuationDate: "2026-06-30",
  markBadge: "fresh", markMethod: "priced_round", ageDays: 10, refusal: null,
});
const navAnswer = (holdings: unknown[]) => ({
  nav: {
    spvId: SPV, asOfDate: "2026-11-06", currency: "USD", status: "complete", totalNavMinor: holdings.length ? 250000 : 0,
    totalCostMinor: holdings.length ? 100000 : 0, worstMarkBadge: "fresh", markedHoldings: holdings.length, unmarkedHoldings: 0,
    holdings, pendingFunding: [], thresholds: { staleWarnDays: 180, staleExpiredDays: 365 }, refusalCopy: null,
  },
  lpShares: [], frozen: null,
});
const letter = (id: string) => ({
  id, investorId: "u_letter_holder", carryFractionScaled: 100_000_000, mgmtFeeFractionScaled: null, hurdleFractionScaled: null, minCheckMinor: null,
  currency: "USD", coInvestorVisibility: "inherit", mfnClause: false, notes: null, documentRef: null, effectiveDate: "2026-03-01",
  status: "active", createdBy: "u_made_up", createdAt: "2026-03-01T00:00:00.000Z",
});

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
function mountTab(tab: "lps" | "nav" | "sideletters", client: QueryClient = newClient()) {
  const utils = render(<QueryClientProvider client={client}>
    <SpvDetailTabs spvId={SPV} detail={vehicle()} currency="USD" canWrite={false} onChanged={vi.fn()} />
  </QueryClientProvider>);
  /* An inactive tab's panel is not mounted, so the tab is really opened. */
  const trigger = utils.container.querySelector<HTMLElement>(`[data-testid="spv-tab-${tab}"]`)!;
  fireEvent.mouseDown(trigger);
  fireEvent.click(trigger);
  return utils;
}
async function press(testid: string) {
  const before = fileCalls().length;
  fireEvent.click(screen.getByTestId(testid));
  await waitFor(() => expect(fileCalls().length).toBe(before + 1));
  await waitFor(() => expect((screen.getByTestId(testid) as HTMLButtonElement).disabled).toBe(false));
  expect(screen.queryByTestId(`${testid}-error`)).toBeNull();
  return fileCalls()[before];
}
/** The row a button stands in: the wrap classes, the button first and its note second; the note asks for a whole
    row on a narrow screen and for the width the button leaves on a wider one. */
function rowOf(testid: string): HTMLElement {
  const row = screen.getByTestId(`${testid}-row`);
  expect(row.className).toBe("flex flex-wrap items-center gap-2");
  expect(Array.from(row.children)).toEqual([screen.getByTestId(`${testid}-wrap`), screen.getByTestId(`${testid}-note`)]);
  expect(screen.getByTestId(`${testid}-note`).className).toBe("min-w-0 basis-full text-xs text-[var(--cv-color-text-muted)] sm:basis-64 sm:grow");
  expect(screen.getByTestId(testid).textContent).toBe("Download spreadsheet (CSV)");
  expect(screen.getByTestId(`${testid}-note`).textContent).toBe(LINE("note_rows"));
  return row;
}
const noButton = (testid: string) => {
  expect(screen.queryByTestId(testid)).toBeNull();
  expect(screen.queryByTestId(`${testid}-row`)).toBeNull();
  expect(screen.queryByTestId(`${testid}-note`)).toBeNull();
};

beforeEach(() => {
  net.calls.length = 0; net.routes = {}; net.hold.clear(); saved.length = 0;
  (URL as unknown as { createObjectURL: unknown }).createObjectURL = vi.fn(() => "blob:fixture");
  (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("the spreadsheet buttons on the tabs of the vehicle page", () => {
  it("1. Capital accounts read live: the grid keeps its five headers and its rows, and the button is a sibling of the grid between the 'read live' line and the grid", async () => {
    net.routes[`GET ${base}/capital-accounts`] = { rows: [accountRow("u_live_one", 500_000, 104_000, 0.21), accountRow("u_live_two", 250_000, 0, null)] };
    mountTab("lps");
    await screen.findByTestId("spv-cap-acct-u_live_one");

    const block = screen.getByTestId("spv-detail-capital-accounts");
    const source = screen.getByTestId("spv-capital-accounts-source");
    expect(source.textContent).toBe("Read live from this vehicle's capital accounts.");
    const row = rowOf("spv-capital-accounts-sheet");
    const grid = row.nextElementSibling as HTMLElement;

    /* The button's row is a child of the block, right after the line that says where the figures came from and
       right before the grid. */
    expect(row.parentElement).toBe(block);
    expect(row.previousElementSibling).toBe(source);
    expect(source.parentElement).toBe(block);
    expect(grid.parentElement).toBe(block);
    expect(block.lastElementChild).toBe(grid);
    expect(block.firstElementChild!.textContent).toBe("Capital accounts");

    /* The grid: one header row with the five headers, then one row for each account, each with five cells. */
    const header = grid.firstElementChild as HTMLElement;
    expect(Array.from(header.children).map((c) => c.textContent)).toEqual(["Investor", "Contributed", "Confirmed", "Distributed", "DPI"]);
    expect(header.className).toContain("grid-cols-5");
    const rows = Array.from(grid.children).slice(1) as HTMLElement[];
    expect(rows.map((r) => r.getAttribute("data-testid"))).toEqual(["spv-cap-acct-u_live_one", "spv-cap-acct-u_live_two"]);
    for (const r of rows) {
      expect(r.children).toHaveLength(5);
      expect(r.className).toContain("grid-cols-5");
      expect(r.querySelector("button")).toBeNull();
    }
    expect(rows[0].children[1].textContent).toContain("5,000");
    expect(rows[0].children[3].textContent).toContain("1,040");
    expect(screen.getByTestId("spv-cap-acct-dpi-u_live_one").textContent).toBe("0.21x");
    expect(screen.getByTestId("spv-cap-acct-dpi-u_live_two").textContent).toBe("not reported");
    /* The button is nowhere inside the grid, and there is one of it. */
    expect(grid.contains(screen.getByTestId("spv-capital-accounts-sheet"))).toBe(false);
    expect(screen.getAllByTestId("spv-capital-accounts-sheet")).toHaveLength(1);

    expect(fileCalls()).toEqual([]);
    expect(await press("spv-capital-accounts-sheet")).toEqual({ method: "GET", url: `${base}/capital-accounts.csv` });
    expect(saved).toEqual([`capital-accounts-${SPV}.csv`]);
  });

  it("2. Capital accounts not read live draw no button: the rows that came with the page are shown, with the sentence that says so", async () => {
    net.routes[`GET ${base}/capital-accounts`] = new Error("503: CAPITAL_ACCOUNTS_UNAVAILABLE");
    mountTab("lps");
    await screen.findByTestId("spv-cap-acct-u_page_holder");
    await waitFor(() => expect(net.calls.some((c) => c.url === `${base}/capital-accounts`)).toBe(true));
    const source = screen.getByTestId("spv-capital-accounts-source");
    expect(source.textContent).toBe("Showing the figures as they stood when this page was opened, not re-read just now.");
    noButton("spv-capital-accounts-sheet");
    /* The grid follows the sentence directly, as before. */
    expect(source.nextElementSibling!.contains(screen.getByTestId("spv-cap-acct-u_page_holder"))).toBe(true);
    expect(Array.from(source.nextElementSibling!.firstElementChild!.children).map((c) => c.textContent)).toEqual(["Investor", "Contributed", "Confirmed", "Distributed", "DPI"]);
  });

  it("3. NAV with a holding draws the button on a line between the 'Holdings' heading and the table", async () => {
    net.routes[`GET ${base}/nav`] = navAnswer([holding("dep_one")]);
    net.routes[`GET ${base}/nav/history`] = { snapshots: [] };
    mountTab("nav");
    const table = await screen.findByTestId("spv-nav-holdings");
    const row = rowOf("spv-nav-holdings-sheet");
    expect(row.previousElementSibling!.textContent).toBe("Holdings");
    expect(row.nextElementSibling).toBe(table);
    expect(row.parentElement).toBe(table.parentElement);
    expect(row.parentElement!.children).toHaveLength(3);
    expect(screen.queryByTestId("spv-nav-holdings-empty")).toBeNull();
    expect(table.contains(screen.getByTestId("spv-nav-holdings-sheet"))).toBe(false);
    expect(await press("spv-nav-holdings-sheet")).toEqual({ method: "GET", url: `${base}/nav/holdings.csv` });
    expect(saved).toEqual([`holdings-${SPV}.csv`]);
  });

  it("4. NAV with no holding shows its 'nothing to value' sentence and no button", async () => {
    net.routes[`GET ${base}/nav`] = navAnswer([]);
    net.routes[`GET ${base}/nav/history`] = { snapshots: [] };
    mountTab("nav");
    const empty = await screen.findByTestId("spv-nav-holdings-empty");
    expect(empty.textContent).toBe("This vehicle has not deployed capital into a holding yet, so there is nothing to value.");
    expect(empty.previousElementSibling!.textContent).toBe("Holdings");
    noButton("spv-nav-holdings-sheet");
    expect(fileCalls()).toEqual([]);
  });

  it("5. Side letters with a letter draw the button on a line between the heading and the letters", async () => {
    net.routes[`GET ${base}/side-letters`] = { sideLetters: [letter("sl_one")] };
    mountTab("sideletters");
    await screen.findByTestId("spv-side-letter-row");
    const row = rowOf("spv-side-letters-sheet");
    expect(row.previousElementSibling!.textContent).toBe("Side letters on this vehicle");
    expect(row.nextElementSibling!.contains(screen.getByTestId("spv-side-letter-row"))).toBe(true);
    expect(row.nextElementSibling!.parentElement).toBe(row.parentElement);
    expect(row.nextElementSibling!.contains(screen.getByTestId("spv-side-letters-sheet"))).toBe(false);
    expect(screen.queryByTestId("spv-side-letter-empty")).toBeNull();
    expect(await press("spv-side-letters-sheet")).toEqual({ method: "GET", url: `${base}/side-letters.csv` });
    expect(saved).toEqual([`side-letters-${SPV}.csv`]);
  });

  it("6. Side letters with no letter show their 'none recorded' sentence and no button; nor is there one while the list loads or cannot be read", async () => {
    net.routes[`GET ${base}/side-letters`] = { sideLetters: [] };
    mountTab("sideletters");
    const empty = await screen.findByTestId("spv-side-letter-empty");
    expect(empty.textContent).toBe("No side letters have been recorded. Every partner on this vehicle is on the fund's default terms.");
    expect(empty.previousElementSibling!.textContent).toBe("Side letters on this vehicle");
    noButton("spv-side-letters-sheet");
    cleanup();

    net.hold.add(`GET ${base}/side-letters`);
    mountTab("sideletters");
    const loading = await screen.findByTestId("spv-side-letter-loading");
    expect(loading.previousElementSibling!.textContent).toBe("Side letters on this vehicle");
    noButton("spv-side-letters-sheet");
    cleanup();

    net.hold.clear();
    net.routes[`GET ${base}/side-letters`] = new Error("503: SIDE_LETTERS_UNAVAILABLE");
    mountTab("sideletters");
    const failed = await screen.findByTestId("spv-side-letter-error");
    expect(failed.previousElementSibling!.textContent).toBe("Side letters on this vehicle");
    noButton("spv-side-letters-sheet");
    expect(fileCalls()).toEqual([]);
  });

  it("7. Capital accounts: after a read that succeeded, a later read of the same rows that fails takes the button away and leaves the line and the grid as they were; a read that succeeds again brings it back", async () => {
    const client = newClient();
    const reads = () => net.calls.filter((c) => c.url === `${base}/capital-accounts`).length;
    const reread = async () => { await act(async () => { await client.refetchQueries({ queryKey: ["/api/partner/me/spv", SPV, "capital-accounts"], exact: true }); }); };
    const gridShown = () => {
      const grid = screen.getByTestId("spv-capital-accounts-source").parentElement!.lastElementChild as HTMLElement;
      return Array.from(grid.children).map((r) => [r.getAttribute("data-testid"), Array.from(r.children).map((c) => c.textContent)]);
    };
    net.routes[`GET ${base}/capital-accounts`] = { rows: [accountRow("u_live_one", 500_000, 104_000, 0.21), accountRow("u_live_two", 250_000, 0, null)] };
    mountTab("lps", client);
    await screen.findByTestId("spv-cap-acct-u_live_one");
    const block = screen.getByTestId("spv-detail-capital-accounts");
    const source = screen.getByTestId("spv-capital-accounts-source");
    expect(rowOf("spv-capital-accounts-sheet").previousElementSibling).toBe(source);
    expect(reads()).toBe(1);
    const sourceBefore = source.textContent;
    const gridBefore = gridShown();
    expect(gridBefore.map((r) => r[0])).toEqual([null, "spv-cap-acct-u_live_one", "spv-cap-acct-u_live_two"]);
    const childrenBefore = block.children.length;

    /* The same request, on the same client, now fails. */
    net.routes[`GET ${base}/capital-accounts`] = new Error("503: CAPITAL_ACCOUNTS_UNAVAILABLE");
    await reread();
    expect(reads()).toBe(2);
    expect(client.getQueryState(["/api/partner/me/spv", SPV, "capital-accounts"])!.status).toBe("error");
    await waitFor(() => noButton("spv-capital-accounts-sheet"));
    /* What the block showed before the failed read is all still there, in the same order: the heading, the line
       that says where the figures came from, and the grid with the rows of the earlier read. Only the button's row
       is gone, so the grid now follows the line directly. */
    expect(screen.getByTestId("spv-capital-accounts-source")).toBe(source);
    expect(source.textContent).toBe(sourceBefore);
    expect(gridShown()).toEqual(gridBefore);
    expect(block.children.length).toBe(childrenBefore - 1);
    expect(block.firstElementChild!.textContent).toBe("Capital accounts");
    expect(source.nextElementSibling).toBe(block.lastElementChild);
    expect(source.nextElementSibling!.contains(screen.getByTestId("spv-cap-acct-u_live_one"))).toBe(true);
    expect(fileCalls()).toEqual([]);

    /* The request succeeds again: the button is back in its place, and it asks for the file as before. */
    net.routes[`GET ${base}/capital-accounts`] = { rows: [accountRow("u_live_one", 500_000, 104_000, 0.21), accountRow("u_live_two", 250_000, 0, null)] };
    await reread();
    expect(reads()).toBe(3);
    await screen.findByTestId("spv-capital-accounts-sheet");
    expect(rowOf("spv-capital-accounts-sheet").previousElementSibling).toBe(source);
    expect(gridShown()).toEqual(gridBefore);
    expect(block.children.length).toBe(childrenBefore);
    expect(await press("spv-capital-accounts-sheet")).toEqual({ method: "GET", url: `${base}/capital-accounts.csv` });
  });
});
