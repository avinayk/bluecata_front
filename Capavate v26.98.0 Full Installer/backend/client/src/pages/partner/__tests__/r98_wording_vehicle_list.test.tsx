/**
 * Release 26.98.0 · the wording of the vehicle list.
 *
 * The real `PartnerSpvEngine` is drawn. Only the transport, the toast and the partner identity are stood in for;
 * the frame of the page is replaced by one that draws the title it is given, so the title can be read. Nothing is
 * asked of a live server. Every vehicle, firm and person below is made up.
 *
 * The text read is answered in one of two ways: with approved records whose words differ from the copy that is
 * built into the program, or not at all, so that the page shows that copy.
 *
 *   1. the introduction is a stored line, and the title of the page is still "SPV Engine"
 *   2. the badge of a vehicle from the older list is a stored line, drawn only on such a vehicle, inline with the name
 *   3. the note on the registration in the review step is a stored line that holds the place's label
 *   4. the message after a launch that stopped ends with a stored line
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerSpvEngine from "../PartnerSpvEngine";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";
import { SPV_JURISDICTION_LABELS } from "@shared/spvEngine";
import { partnerActionRefusalText } from "@/lib/serverRefusalMessage";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    identity: {
      partnerId: "r98_wording_partner",
      tier: "builder",
      subRole: "managing_partner",
      identity: { userId: "r98_wording_user", email: "person@example.com", name: "Northside Partners" },
    },
  }),
}));

vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>(
    "@/components/partner/PartnerShell",
  );
  return {
    ...actual,
    PartnerShell: ({ title, children }: { title?: string; children?: ReactNode }) => (
      <div>
        <h1 data-testid="page-title">{title}</h1>
        {children}
      </div>
    ),
  };
});

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: true, status, statusText: "ok", json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

/* ── The words ─────────────────────────────────────────────────────────────── */

const P = "partner.workspace.vehicle_list.";
const KEYS = ["intro", "launch_stopped_note", "registration_note", "earlier_record"] as const;
type Line = (typeof KEYS)[number];
/** The words of a line in the copy that is built into the program. */
const copyBody = (line: Line) => PARTNER_WAVE_H_SEED[`${P}${line}`].body;
/** The words of an approved record in this file: never those of the copy. The note keeps the place's name. */
const recordBody = (line: Line) => (line === "registration_note" ? "Record of the registration note; {place}." : `Record of ${line}.`);
const RECORDS = Object.fromEntries(KEYS.map((k) => [`${P}${k}`, { title: null, body: recordBody(k) }]));
type Source = "record" | "copy";
const SOURCES: Source[] = ["record", "copy"];
const wordsOf = (source: Source, line: Line) => (source === "record" ? recordBody(line) : copyBody(line));

/* ── The rows ──────────────────────────────────────────────────────────────── */

function row(id: string, name: string, migratedFrom: string | null) {
  return {
    id,
    sponsorPartnerId: "r98_wording_partner",
    gpUserId: null,
    name,
    spvType: "spv",
    jurisdiction: "delaware",
    status: "open",
    distributionScope: "private",
    targetRaiseMinor: 100_000_00,
    minCheckMinor: null,
    capMinor: null,
    currency: "USD",
    carryBasis: "whole_spv",
    lpVisibility: "own_only",
    targetCompanyId: null,
    closeDate: null,
    terms: null,
    migratedFrom,
    createdAt: "2026-01-05T10:00:00.000Z",
    createdBy: null,
    updatedAt: "2026-01-05T10:00:00.000Z",
    updatedBy: null,
    archivedAt: null,
    revisionHash: "",
  };
}
const OLDER = row("spv_r98_older", "Harbour Street Growth Vehicle", "partner_spvs");
const NEWER = row("spv_r98_newer", "Mill Lane Syndicate", null);

/* ── The transport ─────────────────────────────────────────────────────────── */

let rows: Array<ReturnType<typeof row>> = [];
let source: Source = "copy";
/** Set to make the launch be refused. */
let refusal: Error | null = null;

function install() {
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (method !== "GET") {
      if (refusal) throw refusal;
      return jsonResponse({ spv: { id: "spv_r98_launched", spvType: "spv" } }, 201);
    }
    if (url === "/api/partner/me/spv") return jsonResponse({ spvs: rows, listingRequests: {}, listingRequestsError: null });
    if (url.startsWith("/api/guidance?")) {
      if (source === "copy") return jsonResponse({});
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = RECORDS[k];
        if (g) records[k] = { body: g.body, title: g.title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    }
    return jsonResponse({});
  });
}

const keysAsked = () =>
  apiRequestMock.mock.calls
    .filter((c) => c[0] === "GET" && String(c[1]).startsWith("/api/guidance?"))
    .flatMap((c) => (new URLSearchParams(String(c[1]).slice(String(c[1]).indexOf("?") + 1)).get("keys") ?? "").split(","));

/** Each request the page has made for stored lines: the keys it names and the audience it asks as. */
const requests = () =>
  apiRequestMock.mock.calls
    .filter((c) => c[0] === "GET" && String(c[1]).startsWith("/api/guidance?"))
    .map((c) => new URLSearchParams(String(c[1]).slice(String(c[1]).indexOf("?") + 1)))
    .map((q) => ({ keys: (q.get("keys") ?? "").split(",").filter(Boolean), audience: q.get("audience") }));

function draw() {
  install();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><PartnerSpvEngine /></QueryClientProvider>);
}
/** Waits until the page has asked for its lines and, for records, until one of them is on the screen. */
async function linesRead() {
  await waitFor(() => expect(keysAsked()).toContain(`${P}intro`));
  await waitFor(() => expect(screen.getByTestId("spv-engine-intro").textContent).toContain(wordsOf(source, "intro")));
}

const click = (testid: string) => fireEvent.click(screen.getByTestId(testid));
const set = (testid: string, value: string) =>
  fireEvent.change(screen.getByTestId(testid) as HTMLInputElement, { target: { value } });
const goToStep = (i: number) => click(`spv-wizard-step-tab-${i}`);

/** Fills the form that launches a vehicle and stops on its last step, the review. */
function fillToReview() {
  click("spv-engine-new");
  set("spv-w-name", "Canal Row Vehicle");
  set("spv-w-jurisdiction", "delaware");
  set("spv-w-jurisdiction-country", "United States");
  set("spv-w-vintage", "2026");
  set("spv-w-type", "spv");
  goToStep(1);
  set("spv-w-mode", "sector_restricted");
  set("spv-w-mandate-desc", "Payments companies in North America.");
  set("spv-w-subsector", "payments");
  set("spv-w-geography", "North America");
  set("spv-w-stage", "Series A");
  set("spv-w-checkmin", "5000");
  set("spv-w-checkmax", "50000");
  goToStep(2);
  click("spv-w-carrybasis-whole_spv");
  set("spv-w-feetype", "fixed");
  set("spv-w-fixed", "7500");
  goToStep(3);
  set("spv-w-target", "500000");
  set("spv-w-mincheck", "25000");
  set("spv-w-cap", "2500000");
  set("spv-w-terms-doc", "https://example.invalid/r98");
  goToStep(4);
}

beforeEach(() => {
  apiRequestMock.mockReset();
  toast.mockReset();
  rows = [];
  source = "copy";
  refusal = null;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("release 26.98.0 · the wording of the vehicle list", () => {
  it("the copy of each line differs from the record this file serves, so the two sources can be told apart", () => {
    for (const k of KEYS) {
      expect(copyBody(k).length, k).toBeGreaterThan(0);
      expect(copyBody(k), k).not.toBe(recordBody(k));
    }
    expect(copyBody("registration_note")).toContain("{place}");
    expect(copyBody("earlier_record")).toBe("Earlier record");
  });

  for (const from of SOURCES) {
    it(`1 · the introduction shows the stored line and the title of the page is still "SPV Engine" (from the ${from})`, async () => {
      source = from;
      draw();
      await linesRead();
      const intro = screen.getByTestId("spv-engine-intro");
      /* The heading above the sentence stays as it was, and the sentence under it is the line, whole. */
      expect(within(intro).getByText("Launch and run your own investment vehicles")).toBeTruthy();
      const paragraph = intro.querySelector("p");
      expect(paragraph?.textContent).toBe(wordsOf(from, "intro"));
      expect(screen.getByTestId("page-title").textContent).toBe("SPV Engine");
      /* The older sentence is gone from the page. */
      const page = document.body.textContent ?? "";
      expect(page).not.toContain("have been migrated");
      expect(page).not.toContain("ledger");
      expect(page).not.toContain("spin up");
    });

    it(`2 · the badge reads the stored line only on a vehicle from the older list, inline with its name (from the ${from})`, async () => {
      source = from;
      rows = [OLDER, NEWER];
      draw();
      await screen.findByTestId("spv-engine-list");
      await linesRead();
      const words = wordsOf(from, "earlier_record");
      const older = screen.getByTestId(`spv-row-${OLDER.id}`);
      const newer = screen.getByTestId(`spv-row-${NEWER.id}`);
      await waitFor(() => expect(within(older).getByText(words)).toBeTruthy());
      const badge = within(older).getByText(words);
      /* An inline element, inside the block that holds the vehicle's name: it flows with the words of the name. */
      expect(badge.tagName).toBe("SPAN");
      expect(badge.className).not.toMatch(/\b(block|flex|grid|absolute|fixed|inline-block)\b/);
      const nameBlock = badge.parentElement as HTMLElement;
      expect(nameBlock.tagName).toBe("DIV");
      expect(nameBlock.textContent).toBe(`${OLDER.name} ${words}`);
      expect(nameBlock.firstChild?.textContent).toBe(OLDER.name);
      /* The vehicle made on this page carries its name and no badge. */
      expect(within(newer).getByText(NEWER.name)).toBeTruthy();
      expect(within(newer).queryByText(words)).toBeNull();
      expect(screen.getAllByText(words)).toHaveLength(1);
      expect(screen.queryByText("migrated")).toBeNull();
    });

    it(`3 · the review note shows the place's label inside the stored line (from the ${from})`, async () => {
      source = from;
      draw();
      await linesRead();
      fillToReview();
      const label = SPV_JURISDICTION_LABELS.delaware;
      expect(label).toBe("United States (Delaware)");
      const note = screen.getByTestId("spv-review-derived-note");
      expect(note.textContent).toBe(wordsOf(from, "registration_note").replace("{place}", label));
      expect(note.textContent).toContain(label);
      expect(note.textContent).not.toContain("{place}");
      /* The stored value of the place is not what a person reads. */
      expect(note.textContent).not.toMatch(/\bdelaware\b/);
      if (from === "copy") {
        expect(note.textContent).toBe(`The registration (${label}) follows from the country above. You do not enter it separately.`);
      }
    });

    it(`4 · the message after a launch that stopped ends with the stored line (from the ${from})`, async () => {
      source = from;
      refusal = new Error("COMBINED_CARRY_EXCEEDS_CAP");
      draw();
      await linesRead();
      fillToReview();
      fireEvent.click(screen.getByTestId("spv-w-currency-confirm"));
      set("spv-signoff-legalname", "Morgan Reyes");
      fireEvent.click(screen.getByTestId("spv-signoff-accept"));
      const launch = screen.getByTestId("spv-wizard-launch") as HTMLButtonElement;
      expect(launch.disabled).toBe(false);
      fireEvent.click(launch);
      await waitFor(() => expect(toast).toHaveBeenCalled());
      const raised = toast.mock.calls[toast.mock.calls.length - 1][0] as { variant?: string; title?: string; description?: string };
      expect(raised.variant).toBe("destructive");
      expect(raised.title).toBe("Launch failed");
      const description = String(raised.description);
      const end = ` ${wordsOf(from, "launch_stopped_note")}`;
      expect(description.endsWith(end)).toBe(true);
      /* The refusal's own words still lead, and one space parts them from the line. */
      const lead = description.slice(0, description.length - end.length);
      expect(lead.trim().length).toBeGreaterThan(0);
      expect(lead).toBe(lead.trimEnd());
      /* The lead is the refusal text itself, as the program words the refusal that was thrown. */
      expect(lead).toBe(partnerActionRefusalText(refusal));
      expect(description).not.toContain("before the refusal");
    });
  }

  it("the four lines are asked for in a request of their own, and the request for the two listing sentences is as it was", async () => {
    source = "record";
    draw();
    await linesRead();
    const LISTING = ["partner.workspace.vehicle.listing.closed", "partner.workspace.vehicle.listing.wound_down"];
    const FOUR = KEYS.map((k) => `${P}${k}`).sort();
    await waitFor(() => expect(requests().some((r) => r.keys.includes(LISTING[0]))).toBe(true));
    /* One request holds the four lines of this release and nothing else. */
    const four = requests().filter((r) => r.keys.some((k) => FOUR.includes(k)));
    expect(four).toHaveLength(1);
    expect([...four[0].keys].sort()).toEqual(FOUR);
    expect(four[0].audience).toBe("partner");
    /* The request for the two sentences of the listing controls still holds those two keys and nothing else. */
    const listing = requests().filter((r) => r.keys.some((k) => LISTING.includes(k)));
    expect(listing).toHaveLength(1);
    expect([...listing[0].keys].sort()).toEqual(LISTING);
    expect(listing[0].audience).toBe("partner");
  });
});
