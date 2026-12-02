/**
 * Release 26.96.0 · Relationship Map: the opening lines, the line on the figures and the table, the line on a
 * figure that could not be read, the column heading, and the line printed after Reconcile (build document 4.9).
 *
 * The real page is drawn. Every request goes through the real `apiRequest`, with `fetch` answering; nothing is
 * asked of a live server.
 *
 *   • the opening lines and the line on the table hold for a company with only a past link, a figure of zero
 *     and a figure that could not be read, all on one screen
 *   • the line after Reconcile prints the two numbers of the reply, a zero included, and is not drawn at all
 *     when the reply does not hold both numbers
 *   • the keys the page requests are the keys it draws, and none is requested before the identity is known
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, within, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerRelationships from "../PartnerRelationships";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";

const dial = vi.hoisted(() => ({ role: "managing_partner" as string }));

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => {
    if (dial.role === "pending") return { ready: false, identity: null, error: null, unavailable: false, retry: () => undefined };
    if (dial.role === "refused") return { ready: false, identity: null, error: "PARTNER_NOT_FOUND", unavailable: false, retry: () => undefined };
    return {
      ready: true,
      error: null,
      unavailable: false,
      retry: () => undefined,
      identity: {
        partnerId: "p_ux96",
        tier: "builder",
        subRole: dial.role,
        identity: { userId: "u_ux96", email: "ux96@example.com", name: "UX96 Partner" },
      },
    };
  },
}));

vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children?: ReactNode }) => <div data-testid="shell">{children}</div> };
});

/* ── The transport ─────────────────────────────────────────────────────────── */

const F = "partner.workspace.";
const seedBody = (k: string) => PARTNER_WAVE_F_SEED[F + k].body;
const recordTitle = (k: string) => `Record title of ${k};`;
const recordBody = (k: string) => (k === "relationships.reconcile_done" ? "Record: checked {scanned}, added {added};" : `Record body of ${k};`);

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const PAST_ONLY = "co_ux96_past";
const CURRENT = "co_ux96_current";
const LABELS = { mfc: "Managed Founder CRM", pipeline: "Deal pipeline", clients: "Client (attributed)", portfolio: "Portfolio" };
/* One company whose only link is a past one, and one that is on a list now. */
const ROWS = [
  {
    id: "pcr_past", partnerId: "p_ux96", companyId: PAST_ONLY, companyName: "Past Only Ltd",
    createdAt: "2026-08-01T00:00:00.000Z", updatedAt: "2026-09-02T00:00:00.000Z",
    activeSurfaces: [], pastSurfaces: ["pipeline"],
    presence: [{ id: "pres_1", surface: "pipeline", addedAt: "2026-08-01T00:00:00.000Z", removedAt: "2026-09-02T00:00:00.000Z" }],
  },
  {
    id: "pcr_current", partnerId: "p_ux96", companyId: CURRENT, companyName: "Current Ltd",
    createdAt: "2026-08-01T00:00:00.000Z", updatedAt: "2026-08-02T00:00:00.000Z",
    activeSurfaces: ["clients"], pastSurfaces: [],
    presence: [{ id: "pres_2", surface: "clients", addedAt: "2026-08-01T00:00:00.000Z", removedAt: null }],
  },
];
/* A figure of zero (pipeline), a figure that could not be read (mfc), and figures larger than the table. */
const BREAKDOWN = { mfc: null, pipeline: 0, clients: 3, portfolio: 4 };

let rows: unknown[] = ROWS;
let breakdown: Record<string, number | null> = BREAKDOWN;
let relationshipsStatus = 200;
let reconcileReply: () => Response = () => json(200, { scanned: 7, relationshipsCreated: 2 });
let guidanceMode: "approved" | "unavailable" = "unavailable";
let guidanceUrls: string[] = [];
let posts: string[] = [];

beforeEach(() => {
  dial.role = "managing_partner";
  rows = ROWS;
  breakdown = BREAKDOWN;
  relationshipsStatus = 200;
  reconcileReply = () => json(200, { scanned: 7, relationshipsCreated: 2 });
  guidanceMode = "unavailable";
  guidanceUrls = [];
  posts = [];
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    if (u.includes("/api/guidance")) {
      guidanceUrls.push(u);
      if (guidanceMode === "unavailable") return json(503, { ok: false });
      const records: Record<string, unknown> = {};
      for (const k of askedIn(u)) {
        if (!(k in PARTNER_WAVE_F_SEED)) continue;
        const s = k.slice(F.length);
        records[k] = { title: recordTitle(s), body: recordBody(s), why: null, example: null, ruleReference: null, glossaryKeys: null, version: 2 };
      }
      return json(200, { ok: true, records, missing: [] });
    }
    const path = u.split("?")[0];
    if (method === "POST") {
      posts.push(path);
      if (path === "/api/partner/me/relationships/reconcile") return reconcileReply();
      return json(404, { error: "NOT_FOUND" });
    }
    if (path === "/api/partner/me/relationships") {
      if (relationshipsStatus !== 200) return json(relationshipsStatus, { error: "READ_FAILED" });
      return json(200, { relationships: rows, breakdown, surfaceLabels: LABELS });
    }
    if (path === "/api/partner/me/portfolio") {
      return json(200, { portfolio: [{ companyId: CURRENT, onboarding: { state: "registered" } }] });
    }
    return json(200, {});
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function askedIn(url: string): string[] {
  return (new URL(url, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
}
function waveKeysAsked(): string[] {
  const all = new Set<string>();
  for (const u of guidanceUrls) for (const k of askedIn(u)) if (k in PARTNER_WAVE_F_SEED) all.add(k.slice(F.length));
  return Array.from(all).sort();
}

function draw() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><PartnerRelationships /></QueryClientProvider>);
}
const text = (testid: string) => screen.getByTestId(testid).textContent;
const lines = (testid: string) => Array.from(screen.getByTestId(testid).querySelectorAll("p")).map((p) => p.textContent);
const figure = (s: string) => screen.getByTestId(`relationships-count-${s}`).children[1].textContent;
async function settled() {
  await new Promise((r) => setTimeout(r, 40));
}

const INTRO_TITLE = "Your companies at a glance";
const INTRO_BODY =
  "The figures count companies on each of your four lists when a count is available. The table shows the lists recorded for each company, including past links, and can differ from the figures.";
const HISTORY_NOTE =
  "The table is a saved record. It can show fewer companies than the figures above. Reconcile adds what it can. It may not close the gap.";
/* Release 26.98.0 stores a second version of that line. HISTORY_NOTE is still the bundled record of 26.96.0; the page
   draws the newer version. */
const HISTORY_NOTE_V2 =
  "The table is a saved record of the lists each company is on. Pressing Reconcile adds the companies and lists that are missing from it. A company that leaves Deal pipeline or Portfolio stays shown on that list in the table. Example: you add a deal for Acme Ltd on Pipeline. The Deal pipeline figure counts Acme Ltd the next time you open this page. The table shows Acme Ltd under Deal pipeline after Reconcile is pressed.";
const TILE_UNREAD = "This list could not be read just now, so no number is shown. Try again shortly.";
const UNCHANGED_PARAGRAPH =
  "The figures above are counted from your Managed Founder CRM, pipeline, clients and portfolio each time this page loads. The table below adds one more thing: the dated record of when each company joined or left each of them. If a company you work with is missing from that table, reconcile adds the entries that were never recorded. Reconcile only ever adds — it cannot remove or change a company, deal, client or portfolio record, and it cannot make any figure smaller.";

const flat = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

describe("Relationship Map · the opening lines and the line on the table", () => {
  it("the bundled records are the sentences of the build document", () => {
    expect(PARTNER_WAVE_F_SEED[`${F}relationships.intro`].title).toBe(INTRO_TITLE);
    expect(seedBody("relationships.intro")).toBe(INTRO_BODY);
    expect(seedBody("relationships.history_note")).toBe(HISTORY_NOTE);
    expect(seedBody("relationships.tile_unread")).toBe(TILE_UNREAD);
    expect(seedBody("relationships.col_lists")).toBe("On these lists");
    expect(seedBody("relationships.reconcile_done")).toBe("Records checked: {scanned}. Companies added to the saved record: {added}.");
  });

  for (const role of ["managing_partner", "viewer"]) {
    it(`${role}: a company with only a past link, a figure of zero and a figure that could not be read, on one screen`, async () => {
      dial.role = role;
      draw();
      const table = await screen.findByTestId("relationships-table");

      /* The opening lines are the first thing on the page. */
      expect(screen.getByTestId("shell").firstElementChild?.getAttribute("data-testid")).toBe("relationships-intro");
      expect(screen.getByTestId("relationships-intro").children[0].textContent).toBe(INTRO_TITLE);
      expect(lines("relationships-intro")).toEqual([INTRO_BODY]);

      /* The line on the table is the first thing in the Reconcile box, directly above the paragraph that stays. */
      const panel = screen.getByTestId("relationships-reconcile-panel");
      const note = screen.getByTestId("relationships-history-note");
      expect(panel.firstElementChild).toBe(note);
      expect(lines("relationships-history-note")).toEqual([HISTORY_NOTE_V2]);
      expect(flat(note.nextElementSibling?.textContent)).toBe(UNCHANGED_PARAGRAPH);
      expect(panel.children.length).toBe(3);

      /* A figure of zero is a 0 with no extra line. */
      expect(figure("pipeline")).toBe("0");
      expect(screen.queryByTestId("relationships-count-pipeline-unreadable")).toBeNull();
      /* A figure that could not be read is "Not counted" with the new line under it. */
      expect(figure("mfc")).toBe("Not counted");
      expect(text("relationships-count-mfc-unreadable")).toBe(TILE_UNREAD);
      expect(text("relationships-count-mfc")).not.toContain("support");
      /* The figures are larger than the table: two rows, figures of 3 and 4. */
      expect(figure("clients")).toBe("3");
      expect(figure("portfolio")).toBe("4");
      expect(within(table).getAllByTestId(/^relationship-row-/).length).toBe(2);

      /* The company with only a past link: nothing under the first heading, its past link under Previously. */
      const pastRow = screen.getByTestId(`relationship-row-${PAST_ONLY}`);
      expect(pastRow.children[1].textContent).toBe("None currently");
      expect(text(`relationship-${PAST_ONLY}-past-pipeline`)).toBe("Deal pipeline");
      expect(text(`relationship-${CURRENT}-active-clients`)).toBe("Client (attributed)");

      /* The headings: the second one is the new one and the rest are as they were. */
      expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
        "Company", "On these lists", "Previously", "Last change", "History", "Registration",
      ]);
      expect(document.body.textContent).not.toContain("On these surfaces");

      /* The paragraph under the figures is as it was. */
      expect(flat(text("relationships-breakdown-basis"))).toBe(
        "Each figure counts companies, not deals or records, and is read from your Managed Founder CRM, pipeline, clients and portfolio every time this page loads — so it always matches those screens. A company you have several deals with counts once, and a deal with no Capavate company behind it is not a company relationship and is not counted.",
      );
    });
  }

  it("with no figures in the reply, each of the four boxes carries the new line", async () => {
    breakdown = undefined as unknown as Record<string, number | null>;
    draw();
    await screen.findByTestId("relationships-table");
    for (const s of ["mfc", "pipeline", "clients", "portfolio"]) {
      expect(figure(s)).toBe("Not counted");
      expect(text(`relationships-count-${s}-unreadable`)).toBe(TILE_UNREAD);
    }
  });

  it("the opening lines while loading, with no company, and after a failed read", async () => {
    rows = [];
    draw();
    await screen.findByTestId("partner-empty-state");
    expect(lines("relationships-intro")).toEqual([INTRO_BODY]);
    /* The Reconcile box is drawn with no company, as before, and the new line is its first line. */
    expect(lines("relationships-history-note")).toEqual([HISTORY_NOTE_V2]);
    expect(screen.queryByTestId("relationships-table")).toBeNull();

    cleanup();
    relationshipsStatus = 500;
    draw();
    await screen.findByTestId("relationships-error");
    expect(lines("relationships-intro")).toEqual([INTRO_BODY]);
    expect(screen.queryByTestId("relationships-reconcile-panel")).toBeNull();
    expect(screen.queryByTestId("relationships-history-note")).toBeNull();
    expect(screen.queryByTestId("registration-help")).toBeNull();
  });

  it("the table scrolls sideways inside its box", async () => {
    draw();
    const table = await screen.findByTestId("relationships-table");
    expect(table.className.split(/\s+/)).toEqual(["w-full", "text-sm", "min-w-[640px]"]);
    expect(table.parentElement?.className.split(/\s+/)).toContain("overflow-x-auto");
    expect(table.parentElement?.className.split(/\s+/)).not.toContain("overflow-hidden");
  });
});

describe("Relationship Map · the line after Reconcile", () => {
  async function pressReconcile() {
    draw();
    await screen.findByTestId("relationships-table");
    fireEvent.click(screen.getByTestId("relationships-reconcile-button"));
  }

  it("prints the two numbers of the reply", async () => {
    await pressReconcile();
    const line = await screen.findByTestId("relationships-reconcile-result");
    expect(line.textContent).toBe("Records checked: 7. Companies added to the saved record: 2.");
    expect(line.tagName).toBe("SPAN");
    expect(line.className).toBe("text-xs text-emerald-700");
    expect(posts).toEqual(["/api/partner/me/relationships/reconcile"]);
  });

  it("prints two zeros as numbers", async () => {
    reconcileReply = () => json(200, { scanned: 0, relationshipsCreated: 0 });
    await pressReconcile();
    const line = await screen.findByTestId("relationships-reconcile-result");
    expect(line.textContent).toBe("Records checked: 0. Companies added to the saved record: 0.");
    expect(line.textContent).not.toMatch(/[{}]/);
  });

  const withoutBoth: Array<[string, unknown]> = [
    ["no count of records checked", { relationshipsCreated: 2 }],
    ["no count of companies added", { scanned: 7 }],
    ["neither number", { ok: true }],
    ["a number sent as text", { scanned: "7", relationshipsCreated: 2 }],
    ["a null", { scanned: 7, relationshipsCreated: null }],
  ];
  for (const [name, body] of withoutBoth) {
    it(`a reply with ${name}: no line is drawn, and nothing else on the page changes`, async () => {
      reconcileReply = () => json(200, body);
      draw();
      await screen.findByTestId("relationships-table");
      const before = screen.getByTestId("shell").innerHTML;
      fireEvent.click(screen.getByTestId("relationships-reconcile-button"));
      /* The press is answered and the list is read again. */
      await waitFor(() => expect(posts).toEqual(["/api/partner/me/relationships/reconcile"]));
      await waitFor(() => expect((screen.getByTestId("relationships-reconcile-button") as HTMLButtonElement).disabled).toBe(false));
      await settled();
      expect(screen.queryByTestId("relationships-reconcile-result")).toBeNull();
      expect(screen.queryByTestId("relationships-reconcile-error")).toBeNull();
      expect(document.body.textContent).not.toMatch(/Records checked|undefined|NaN|\{scanned\}|\{added\}/);
      expect(text("relationships-reconcile-button")).toBe("Reconcile relationship map");
      expect(screen.getByTestId("shell").innerHTML).toBe(before);
    });
  }

  it("a failed Reconcile keeps its own line, and no result line is drawn", async () => {
    reconcileReply = () => json(500, { error: "INTERNAL" });
    await pressReconcile();
    expect((await screen.findByTestId("relationships-reconcile-error")).textContent).toBe("Reconcile failed. Please try again.");
    expect(screen.queryByTestId("relationships-reconcile-result")).toBeNull();
  });

  it("a role that cannot reconcile: the button is off and the refusal line is as it was", async () => {
    dial.role = "viewer";
    draw();
    await screen.findByTestId("relationships-table");
    expect((screen.getByTestId("relationships-reconcile-button") as HTMLButtonElement).disabled).toBe(true);
    expect(text("relationships-reconcile-denied")).toBe("Your role cannot reconcile the map.");
  });
});

describe("Relationship Map · the records it reads", () => {
  it("requests exactly the keys it draws, and shows an approved record in place of the bundled words", async () => {
    guidanceMode = "approved";
    draw();
    const table = await screen.findByTestId("relationships-table");
    await waitFor(() => expect(lines("relationships-intro")).toEqual([recordBody("relationships.intro")]));
    expect(screen.getByTestId("relationships-intro").children[0].textContent).toBe(recordTitle("relationships.intro"));
    expect(lines("relationships-history-note")).toEqual([recordBody("relationships.history_note")]);
    expect(text("relationships-count-mfc-unreadable")).toBe(recordBody("relationships.tile_unread"));
    expect(within(table).getAllByRole("columnheader")[1].textContent).toBe(recordBody("relationships.col_lists"));
    expect(lines("registration-help")).toEqual([recordTitle("registration.help"), recordBody("registration.help")]);
    fireEvent.click(screen.getByTestId("relationships-reconcile-button"));
    expect((await screen.findByTestId("relationships-reconcile-result")).textContent).toBe("Record: checked 7, added 2;");

    const expected = [
      "registration.help",
      "relationships.col_lists",
      "relationships.history_note",
      "relationships.intro",
      "relationships.reconcile_done",
      "relationships.tile_unread",
    ];
    expect(waveKeysAsked()).toEqual(expected);
    const onScreen = document.body.textContent ?? "";
    const drawn = expected.filter((k) =>
      k === "relationships.reconcile_done" ? onScreen.includes("Record: checked 7, added 2;") : onScreen.includes(recordBody(k)),
    );
    expect(drawn).toEqual(expected);
    /* Only the opening lines and the registration words draw a title. */
    for (const k of ["relationships.history_note", "relationships.tile_unread", "relationships.col_lists", "relationships.reconcile_done"]) {
      expect(onScreen).not.toContain(recordTitle(k));
    }
    for (const u of guidanceUrls) expect(new URL(u, "http://localhost").searchParams.get("audience")).toBe("partner");
  });

  it("requests no key of this wave while the identity is pending, or after it is refused", async () => {
    for (const mode of ["pending", "refused"]) {
      cleanup();
      dial.role = mode;
      draw();
      await settled();
      expect(screen.queryByTestId("relationships-intro")).toBeNull();
      expect(waveKeysAsked()).toEqual([]);
    }
  });
});
