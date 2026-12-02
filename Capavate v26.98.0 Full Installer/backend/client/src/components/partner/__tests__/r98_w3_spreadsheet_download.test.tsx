/**
 * Release 26.98.0 · the spreadsheet download of a vehicle screen.
 *
 * `SpvSpreadsheetDownload` draws the one download button with its words read from the stored lines of the partner
 * workspace, and beside it the note a screen asks for. `SpvSpreadsheetNote` draws the note alone. The button it
 * wraps, `PartnerCsvDownloadButton`, takes the words shown while the file is fetched and when the fetch fails as
 * two new properties; without them it reads its own constants as before.
 *
 * The real components are rendered. Only the transport is replaced.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SpvSpreadsheetDownload, SpvSpreadsheetNote } from "../SpvSpreadsheetDownload";
import PartnerCsvDownloadButton from "../PartnerCsvDownloadButton";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

/* What the transport answers. `approved` is the approved records the guidance read serves; `file` decides the
   answer to a request for a file: a file, a failure, or a request that stays open until `release` is called. */
const net = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string }>,
  approved: {} as Record<string, { title: string | null; body: string }>,
  file: "ok" as "ok" | "fail" | "refuse" | "hold",
  release: null as null | (() => void),
}));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  const json = (body: unknown) => ({ ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body });
  const sheet = () => ({ ok: true, status: 200, statusText: "200", blob: async () => new Blob(["a,b\r\n"], { type: "text/csv" }) });
  return {
    ...actual,
    apiRequest: async (method: string, url: string) => {
      net.calls.push({ method, url });
      if (url.startsWith("/api/guidance")) {
        const keys = (new URL(url, "http://fixture").searchParams.get("keys") ?? "").split(",").filter(Boolean);
        const records = Object.fromEntries(keys.filter((k) => net.approved[k]).map((k) => [k, { ...net.approved[k], why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 }]));
        return json({ ok: true, records, missing: keys.filter((k) => !net.approved[k]) });
      }
      if (net.file === "fail") throw new actual.ApiError(503, "Something went wrong. Please try again.", "LEDGER_UNAVAILABLE", { ok: false });
      if (net.file === "refuse") throw new actual.ApiError(404, "Not found", "SPV_NOT_FOUND", { error: "SPV_NOT_FOUND" });
      if (net.file === "hold") await new Promise<void>((done) => { net.release = done; });
      return sheet();
    },
  };
});

const K = (suffix: string) => `partner.workspace.vehicle.reports.${suffix}` as keyof typeof PARTNER_WAVE_H_SEED;
const LINE = (suffix: string) => PARTNER_WAVE_H_SEED[K(suffix)].body;
const URL_OF_FILE = "/api/partner/me/spv/spv_98000000000000c3/filings.csv";
const fileCalls = () => net.calls.filter((c) => !c.url.startsWith("/api/guidance"));

function withClient(node: React.ReactNode) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);
}
const settle = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

beforeEach(() => {
  net.calls.length = 0; net.approved = {}; net.file = "ok"; net.release = null;
  /* The page saves a fetched file through an object address; the test page has none of its own. */
  (URL as unknown as { createObjectURL: unknown }).createObjectURL = vi.fn(() => "blob:fixture");
  (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = vi.fn();
});
afterEach(() => cleanup());

describe("the spreadsheet download of a vehicle screen", () => {
  it("1. the button reads the stored line 'Download spreadsheet (CSV)', and an approved record wins over the stored wording", async () => {
    expect(LINE("download")).toBe("Download spreadsheet (CSV)");
    withClient(<SpvSpreadsheetDownload url={URL_OF_FILE} filename="filings-spv_98000000000000c3.csv" testid="sheet-under-test" />);
    const button = screen.getByTestId("sheet-under-test");
    expect(button.tagName).toBe("BUTTON");
    expect(button.textContent).toBe("Download spreadsheet (CSV)");
    expect((button as HTMLButtonElement).disabled).toBe(false);
    /* The five lines are asked for in one request, with the audience of the partner workspace. */
    await settle();
    const asked = net.calls.filter((c) => c.url.startsWith("/api/guidance"));
    expect(asked).toHaveLength(1);
    const query = new URL(asked[0].url, "http://fixture").searchParams;
    expect(query.get("audience")).toBe("partner");
    expect((query.get("keys") ?? "").split(",").sort()).toEqual(["download", "download_busy", "download_failed", "note_rows", "note_stored"].map((s) => K(s)).sort());
    /* Nothing is fetched until the button is pressed. */
    expect(fileCalls()).toEqual([]);
    cleanup();

    net.approved = { [K("download")]: { title: null, body: "Approved words for the button" } };
    withClient(<SpvSpreadsheetDownload url={URL_OF_FILE} filename="f.csv" testid="sheet-under-test" />);
    await waitFor(() => expect(screen.getByTestId("sheet-under-test").textContent).toBe("Approved words for the button"));
  });

  it("2. while the file is fetched the button is disabled and reads 'Preparing the spreadsheet…'; afterwards it reads the first line again and the file was asked for once at the address given", async () => {
    expect(LINE("download_busy")).toBe("Preparing the spreadsheet…");
    net.file = "hold";
    withClient(<SpvSpreadsheetDownload url={URL_OF_FILE} filename="filings-spv_98000000000000c3.csv" testid="sheet-under-test" />);
    await settle();
    fireEvent.click(screen.getByTestId("sheet-under-test"));
    await waitFor(() => expect(net.release).not.toBeNull());
    const busy = screen.getByTestId("sheet-under-test") as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    expect(busy.textContent).toBe("Preparing the spreadsheet…");
    expect(screen.queryByTestId("sheet-under-test-error")).toBeNull();
    await act(async () => { net.release!(); });
    await waitFor(() => expect((screen.getByTestId("sheet-under-test") as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByTestId("sheet-under-test").textContent).toBe("Download spreadsheet (CSV)");
    expect(screen.queryByTestId("sheet-under-test-error")).toBeNull();
    expect(fileCalls()).toEqual([{ method: "GET", url: URL_OF_FILE }]);
  });

  it("3. a fetch that fails shows the stored failure line in the alert under the button, whatever the answer was", async () => {
    expect(LINE("download_failed")).toBe("The spreadsheet could not be downloaded, and no file was saved. Refresh the page and try again. If it still fails, ask Capavate support.");
    for (const answer of ["fail", "refuse"] as const) {
      net.file = answer;
      withClient(<SpvSpreadsheetDownload url={URL_OF_FILE} filename="f.csv" testid="sheet-under-test" note="rows" />);
      await settle();
      expect(screen.queryByTestId("sheet-under-test-error")).toBeNull();
      fireEvent.click(screen.getByTestId("sheet-under-test"));
      const alert = await screen.findByTestId("sheet-under-test-error");
      expect(alert.getAttribute("role")).toBe("alert");
      expect(alert.textContent).toBe(LINE("download_failed"));
      /* The alert stands under the button, inside the button's own block, and the button can be pressed again. */
      expect(screen.getByTestId("sheet-under-test-wrap").contains(alert)).toBe(true);
      expect((screen.getByTestId("sheet-under-test") as HTMLButtonElement).disabled).toBe(false);
      expect(screen.getByTestId("sheet-under-test").textContent).toBe("Download spreadsheet (CSV)");
      expect(URL.createObjectURL).not.toHaveBeenCalled();
      cleanup();
    }
  });

  it("4. the note is drawn beside the button for `rows` and for `stored`, each with its own stored line, and is absent without `note`", async () => {
    expect(LINE("note_rows")).toBe("The same rows as on this screen, as a spreadsheet file. Amounts are in ordinary currency units, with the currency in its own column. Example: an amount of 12,500 US dollars appears as 12500.00 in the Amount column and USD in the Currency column.");
    expect(LINE("note_stored")).toBe("The same figures as the download beside each button, as a spreadsheet file. The first column of every row says whether the output is a draft, reviewed or replaced. Amounts are in ordinary currency units, with the currency in its own column. Example: an amount of 12,500 US dollars appears as 12500.00 and USD.");
    for (const [note, line] of [["rows", LINE("note_rows")], ["stored", LINE("note_stored")]] as const) {
      withClient(<SpvSpreadsheetDownload url={URL_OF_FILE} filename="f.csv" testid="sheet-under-test" note={note} />);
      const row = screen.getByTestId("sheet-under-test-row");
      const drawn = screen.getByTestId("sheet-under-test-note");
      expect(drawn.textContent).toBe(line);
      /* Button first, note second, both children of the one row, and the row wraps. The note asks for a whole row
         on a narrow screen, so it stands under the button there; on a wider screen it asks for a width it can
         grow from and shrink below, so it stands beside the button in what the button leaves and its words wrap. */
      expect(Array.from(row.children)).toEqual([screen.getByTestId("sheet-under-test-wrap"), drawn]);
      expect(row.className).toBe("flex flex-wrap items-center gap-2");
      expect(drawn.className).toBe("min-w-0 basis-full text-xs text-[var(--cv-color-text-muted)] sm:basis-64 sm:grow");
      cleanup();

      /* With `noteBelow` the note asks for a whole row at every width; the row, the order and the words are the same. */
      withClient(<SpvSpreadsheetDownload url={URL_OF_FILE} filename="f.csv" testid="sheet-under-test" note={note} noteBelow />);
      const below = screen.getByTestId("sheet-under-test-note");
      expect(below.textContent).toBe(line);
      expect(below.className).toBe("min-w-0 basis-full text-xs text-[var(--cv-color-text-muted)]");
      expect(below.className.split(" ").filter((c) => c.includes(":"))).toEqual([]);
      expect(screen.getByTestId("sheet-under-test-row").className).toBe("flex flex-wrap items-center gap-2");
      expect(Array.from(screen.getByTestId("sheet-under-test-row").children)).toEqual([screen.getByTestId("sheet-under-test-wrap"), below]);
      cleanup();
    }
    withClient(<SpvSpreadsheetDownload url={URL_OF_FILE} filename="f.csv" testid="sheet-under-test" />);
    expect(screen.queryByTestId("sheet-under-test-note")).toBeNull();
    expect(Array.from(screen.getByTestId("sheet-under-test-row").children)).toEqual([screen.getByTestId("sheet-under-test-wrap")]);
  });

  it("5. the note alone is one paragraph with the stored line of its kind and no button", async () => {
    for (const [kind, line] of [["rows", LINE("note_rows")], ["stored", LINE("note_stored")]] as const) {
      const { container } = withClient(<SpvSpreadsheetNote kind={kind} testid="note-under-test" />);
      const note = screen.getByTestId("note-under-test");
      expect(note.tagName).toBe("P");
      expect(note.textContent).toBe(line);
      expect(container.querySelector("button, a")).toBeNull();
      cleanup();
    }
  });

  it("6. the older button without the two new properties reads its own constants as before", async () => {
    net.file = "hold";
    render(<PartnerCsvDownloadButton url="/api/partner/me/spv/spv_x/lp-roster.csv" filename="roster.csv" testid="older-button" />);
    expect(screen.getByTestId("older-button").textContent).toBe("Download CSV");
    fireEvent.click(screen.getByTestId("older-button"));
    await waitFor(() => expect(net.release).not.toBeNull());
    expect((screen.getByTestId("older-button") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("older-button").textContent).toBe("Preparing CSV…");
    await act(async () => { net.release!(); });
    await waitFor(() => expect(screen.getByTestId("older-button").textContent).toBe("Download CSV"));
    expect(screen.queryByTestId("older-button-error")).toBeNull();
    cleanup();

    net.file = "fail";
    render(<PartnerCsvDownloadButton url="/api/partner/me/spv/spv_x/lp-roster.csv" filename="roster.csv" testid="older-button" />);
    fireEvent.click(screen.getByTestId("older-button"));
    expect((await screen.findByTestId("older-button-error")).textContent).toBe("Could not download the CSV. Nothing was saved — please try again.");
    /* No stored line was asked for: the older button reads none. */
    expect(net.calls.filter((c) => c.url.startsWith("/api/guidance"))).toEqual([]);
  });
});
