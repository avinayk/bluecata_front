/**
 * Release 26.98.0 · Relationship Map: the two lines drawn after Reconcile, one for the companies the table did not
 * take and one for a list the press could not read, and the second version of the line above the typed paragraph.
 *
 * The real page is drawn. Every request goes through the real `apiRequest`, with `fetch` answering; nothing is
 * asked of a live server.
 *
 *   • the line names each list by the words on its tile, in the order of the tiles, and is drawn only after a
 *     press that succeeded and whose reply names a list
 *   • a second press draws what the second reply says, and the line never tells the person to press once more
 *   • the line on companies not added is drawn only for a number above zero, and stands above the line on lists
 *   • the note above the paragraph is version 2, from the stored line and from the bundled copy
 *   • the paragraph, the button, the refusal line and the result line are as they were
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerRelationships from "../PartnerRelationships";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

const dial = vi.hoisted(() => ({ role: "managing_partner" as string }));

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    unavailable: false,
    retry: () => undefined,
    identity: {
      partnerId: "p_r98",
      tier: "builder",
      subRole: dial.role,
      identity: { userId: "u_r98", email: "r98@example.com", name: "R98 Partner" },
    },
  }),
}));

vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children?: ReactNode }) => <div data-testid="shell">{children}</div> };
});

/* ── The transport ─────────────────────────────────────────────────────────── */

const P = "partner.workspace.";
const NOTE_KEY = "relationships.history_note";
const LISTS_KEY = "relationships.reconcile_list_not_read";
const ADDED_KEY = "relationships.reconcile_not_added";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const LABELS = { mfc: "Managed Founder CRM", pipeline: "Deal pipeline", clients: "Client (attributed)", portfolio: "Portfolio" };
const ROWS = [
  {
    id: "pcr_r98", partnerId: "p_r98", companyId: "co_r98_current", companyName: "Current Ltd",
    createdAt: "2026-08-01T00:00:00.000Z", updatedAt: "2026-08-02T00:00:00.000Z",
    activeSurfaces: ["clients"], pastSurfaces: [],
    presence: [{ id: "pres_r98", surface: "clients", addedAt: "2026-08-01T00:00:00.000Z", removedAt: null }],
  },
];
const NUMBERS = { scanned: 7, relationshipsCreated: 2 };

/** What the text store answers: nothing, the lines as this release stores them, or lines changed by an editor. */
type Store = "unavailable" | "stored" | "edited";
let store: Store = "unavailable";
let sendLabels = true;
/** The names of the four lists as the server sends them. One case sends a name the page does not hold itself. */
let labelsSent: Record<string, string> = LABELS;
let replies: Array<() => Response> = [];
let guidanceUrls: string[] = [];
let posts: string[] = [];

const editedBody = (k: string) =>
  k === LISTS_KEY ? "Edited: {lists};" : k === ADDED_KEY ? "Edited: {count};" : `Edited body of ${k};`;

beforeEach(() => {
  dial.role = "managing_partner";
  store = "unavailable";
  sendLabels = true;
  labelsSent = LABELS;
  replies = [];
  guidanceUrls = [];
  posts = [];
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    if (u.includes("/api/guidance")) {
      guidanceUrls.push(u);
      if (store === "unavailable") return json(503, { ok: false });
      const records: Record<string, unknown> = {};
      for (const k of askedIn(u)) {
        if (!(k in PARTNER_WAVE_H_SEED)) continue;
        const short = k.slice(P.length);
        const line = PARTNER_WAVE_H_SEED[k];
        records[k] = {
          title: line.title,
          body: store === "edited" ? editedBody(short) : line.body,
          why: null, example: null, ruleReference: null, glossaryKeys: null,
          version: short === NOTE_KEY ? 2 : 1,
        };
      }
      return json(200, { ok: true, records, missing: [] });
    }
    const path = u.split("?")[0];
    if (method === "POST") {
      posts.push(path);
      if (path === "/api/partner/me/relationships/reconcile") return (replies.shift() ?? (() => json(200, NUMBERS)))();
      return json(404, { error: "NOT_FOUND" });
    }
    if (path === "/api/partner/me/relationships") {
      return json(200, { relationships: ROWS, breakdown: { mfc: 1, pipeline: 1, clients: 1, portfolio: 1 }, ...(sendLabels ? { surfaceLabels: labelsSent } : {}) });
    }
    if (path === "/api/partner/me/portfolio") return json(200, { portfolio: [] });
    return json(200, {});
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  atWidth(1024);
});

function askedIn(url: string): string[] {
  return (new URL(url, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
}

const WIDTHS = [1280, 360];
function atWidth(pixels: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: pixels });
  window.dispatchEvent(new Event("resize"));
}

async function draw() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={qc}><PartnerRelationships /></QueryClientProvider>);
  await screen.findByTestId("relationships-table");
}
/** One press, waited for until the reply is on the page: the button is live again and the press was sent. */
async function press() {
  const sent = posts.length;
  fireEvent.click(screen.getByTestId("relationships-reconcile-button"));
  await waitFor(() => expect(posts.length).toBe(sent + 1));
  await waitFor(() => expect(text("relationships-reconcile-button")).toBe("Reconcile relationship map"));
  await waitFor(() => expect((screen.getByTestId("relationships-reconcile-button") as HTMLButtonElement).disabled).toBe(false));
}
async function drawAndPress(reply: unknown, status = 200) {
  replies = [() => json(status, reply)];
  await draw();
  await press();
}
const text = (testid: string) => screen.getByTestId(testid).textContent;
const lines = (testid: string) => Array.from(screen.getByTestId(testid).querySelectorAll("p")).map((p) => p.textContent);
const flat = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const shown = () => document.body.textContent ?? "";
const listsLine = () => screen.queryByTestId("relationships-reconcile-lists-not-read");
const notAddedLine = () => screen.queryByTestId("relationships-reconcile-not-added");

/* ── The words ─────────────────────────────────────────────────────────────── */

const NOT_READ = (lists: string) =>
  `Not read just now: ${lists}. Nothing was added from a list that could not be read. If a list is still not read when you press Reconcile again, ask Capavate support.`;
const NOT_ADDED = (count: string) =>
  `Companies not added: ${count}. Capavate could not match these companies to records it can use on the Relationship Map.`;
const HISTORY_NOTE_V2 =
  "The table is a saved record of the lists each company is on. Pressing Reconcile adds the companies and lists that are missing from it. A company that leaves Deal pipeline or Portfolio stays shown on that list in the table. Example: you add a deal for Acme Ltd on Pipeline. The Deal pipeline figure counts Acme Ltd the next time you open this page. The table shows Acme Ltd under Deal pipeline after Reconcile is pressed.";
const TYPED_PARAGRAPH =
  "The figures above are counted from your Managed Founder CRM, pipeline, clients and portfolio each time this page loads. The table below adds one more thing: the dated record of when each company joined or left each of them. If a company you work with is missing from that table, reconcile adds the entries that were never recorded. Reconcile only ever adds — it cannot remove or change a company, deal, client or portfolio record, and it cannot make any figure smaller.";
const RESULT = "Records checked: 7. Companies added to the saved record: 2.";
const LINE_CLASS = "mt-2 text-xs text-[var(--cv-color-text-muted)]";

describe("Relationship Map · the lists a press could not read", () => {
  it("the bundled line is the sentence of this release", () => {
    expect(PARTNER_WAVE_H_SEED[P + LISTS_KEY].body).toBe(NOT_READ("{lists}"));
  });

  for (const pixels of WIDTHS) {
    it(`a reply that names Deal pipeline and Portfolio draws the line under the button row, at ${pixels} pixels`, async () => {
      atWidth(pixels);
      await drawAndPress({ ...NUMBERS, listsNotRead: ["pipeline", "portfolio"] });

      const line = await screen.findByTestId("relationships-reconcile-lists-not-read");
      expect(line.textContent).toBe(NOT_READ("Deal pipeline, Portfolio"));
      expect(line.textContent).not.toMatch(/[{}]/);
      expect(line.tagName).toBe("P");
      expect(line.className).toBe(LINE_CLASS);
      /* The sentence stands between the tags, not in an attribute. */
      expect(line.getAttribute("title")).toBeNull();
      expect(line.getAttribute("aria-label")).toBeNull();

      /* Its place: the last thing in the box, directly under the row of the button, which keeps its layout. */
      const panel = screen.getByTestId("relationships-reconcile-panel");
      const row = screen.getByTestId("relationships-reconcile-button").parentElement!;
      expect(panel.lastElementChild).toBe(line);
      expect(line.previousElementSibling).toBe(row);
      expect(row.className).toBe("mt-2 flex items-center gap-3");
      expect(panel.children.length).toBe(4);
      /* The result line stays in the row, as before. */
      expect(text("relationships-reconcile-result")).toBe(RESULT);
      expect(screen.getByTestId("relationships-reconcile-result").parentElement).toBe(row);
      expect(screen.queryByTestId("relationships-reconcile-error")).toBeNull();
    });
  }

  it("names the lists by the words on their tiles, in the order of the tiles, whatever the order of the reply", async () => {
    await drawAndPress({ ...NUMBERS, listsNotRead: ["portfolio", "clients", "pipeline", "mfc"] });
    expect(text("relationships-reconcile-lists-not-read")).toBe(NOT_READ("Managed Founder CRM, Deal pipeline, Client (attributed), Portfolio"));
    for (const s of ["mfc", "pipeline", "clients", "portfolio"] as const) {
      expect(screen.getByTestId(`relationships-count-${s}`).children[0].textContent).toBe(LABELS[s]);
    }
  });

  it("names a list once when the reply names it twice, and leaves out a name that is not one of the four lists", async () => {
    await drawAndPress({ ...NUMBERS, listsNotRead: ["clients", "clients", "somewhere", 7, null] });
    expect(text("relationships-reconcile-lists-not-read")).toBe(NOT_READ("Client (attributed)"));
  });

  it("a name sent by the server that differs from the page's own is the name in the line, as on the tile", async () => {
    labelsSent = { ...LABELS, pipeline: "Deals in progress" };
    await drawAndPress({ ...NUMBERS, listsNotRead: ["portfolio", "pipeline"] });
    expect(text("relationships-reconcile-lists-not-read")).toBe(NOT_READ("Deals in progress, Portfolio"));
    expect(text("relationships-reconcile-lists-not-read")).not.toContain("Deal pipeline");
    expect(screen.getByTestId("relationships-count-pipeline").children[0].textContent).toBe("Deals in progress");
  });

  it("with no names sent by the server, the line uses the page's own names of the tiles", async () => {
    sendLabels = false;
    await drawAndPress({ ...NUMBERS, listsNotRead: ["mfc"] });
    expect(text("relationships-reconcile-lists-not-read")).toBe(NOT_READ("Managed Founder CRM"));
  });

  it("a second press draws what its own reply says: the list again, then no line; never \"try once more\"", async () => {
    replies = [
      () => json(200, { ...NUMBERS, listsNotRead: ["pipeline", "portfolio"] }),
      () => json(200, { ...NUMBERS, listsNotRead: ["pipeline"] }),
      () => json(200, { ...NUMBERS, listsNotRead: [] }),
    ];
    await draw();

    await press();
    await waitFor(() => expect(listsLine()?.textContent).toBe(NOT_READ("Deal pipeline, Portfolio")));
    expect(shown()).not.toMatch(/try once more/i);

    await press();
    await waitFor(() => expect(listsLine()?.textContent).toBe(NOT_READ("Deal pipeline")));
    expect(shown()).not.toMatch(/try once more/i);

    await press();
    await waitFor(() => expect(listsLine()).toBeNull());
    expect(text("relationships-reconcile-result")).toBe(RESULT);
    expect(shown()).not.toMatch(/try once more|Not read just now/i);
    expect(posts.length).toBe(3);
  });

  const noLine: Array<[string, unknown]> = [
    ["an empty list", { ...NUMBERS, listsNotRead: [] }],
    ["no such field", { ...NUMBERS }],
    ["a name that is not in a list", { ...NUMBERS, listsNotRead: "pipeline" }],
    ["an object", { ...NUMBERS, listsNotRead: { pipeline: true } }],
    ["a number", { ...NUMBERS, listsNotRead: 2 }],
    ["a null", { ...NUMBERS, listsNotRead: null }],
    ["a list that names none of the four lists", { ...NUMBERS, listsNotRead: ["somewhere"] }],
  ];
  for (const [name, reply] of noLine) {
    it(`a reply with ${name}: no such line, and the result line as before`, async () => {
      await drawAndPress(reply);
      expect((await screen.findByTestId("relationships-reconcile-result")).textContent).toBe(RESULT);
      expect(listsLine()).toBeNull();
      expect(shown()).not.toMatch(/Not read just now|undefined|\{lists\}/);
      expect(screen.getByTestId("relationships-reconcile-panel").children.length).toBe(3);
    });
  }

  it("the line does not wait for the two numbers: a reply that names a list and holds no number draws the line alone", async () => {
    await drawAndPress({ listsNotRead: ["portfolio"] });
    await waitFor(() => expect(listsLine()?.textContent).toBe(NOT_READ("Portfolio")));
    expect(screen.queryByTestId("relationships-reconcile-result")).toBeNull();
  });

  it("a failed press draws the failure line and neither new line, even when the failed reply names a list and holds a number", async () => {
    await drawAndPress({ error: "INTERNAL_ERROR", listsNotRead: ["pipeline"], notAdded: 2 }, 500);
    expect((await screen.findByTestId("relationships-reconcile-error")).textContent).toBe("Reconcile failed. Please try again.");
    expect(listsLine()).toBeNull();
    expect(notAddedLine()).toBeNull();
    expect(screen.queryByTestId("relationships-reconcile-result")).toBeNull();
    expect(shown()).not.toMatch(/Not read just now|Companies not added/);
    expect(screen.getByTestId("relationships-reconcile-panel").children.length).toBe(3);
  });

  it("a failed press after a press that named a list takes the line away", async () => {
    replies = [() => json(200, { ...NUMBERS, listsNotRead: ["pipeline"] }), () => json(500, { error: "INTERNAL_ERROR" })];
    await draw();
    await press();
    await waitFor(() => expect(listsLine()?.textContent).toBe(NOT_READ("Deal pipeline")));
    await press();
    await screen.findByTestId("relationships-reconcile-error");
    expect(listsLine()).toBeNull();
  });

  it("before any press neither line is drawn", async () => {
    await draw();
    expect(listsLine()).toBeNull();
    expect(notAddedLine()).toBeNull();
    expect(screen.getByTestId("relationships-reconcile-panel").children.length).toBe(3);
    expect(posts).toEqual([]);
  });
});

describe("Relationship Map · the companies a press did not add", () => {
  it("the bundled line is the sentence of this release", () => {
    expect(PARTNER_WAVE_H_SEED[P + ADDED_KEY].body).toBe(NOT_ADDED("{count}"));
  });

  for (const pixels of WIDTHS) {
    it(`a reply that holds notAdded 2 draws the line under the button row, at ${pixels} pixels`, async () => {
      atWidth(pixels);
      await drawAndPress({ ...NUMBERS, notAdded: 2 });

      const line = await screen.findByTestId("relationships-reconcile-not-added");
      expect(line.textContent).toBe(NOT_ADDED("2"));
      expect(line.textContent).not.toMatch(/[{}]/);
      expect(line.tagName).toBe("P");
      expect(line.className).toBe(LINE_CLASS);
      expect(line.getAttribute("title")).toBeNull();
      expect(line.getAttribute("aria-label")).toBeNull();

      const panel = screen.getByTestId("relationships-reconcile-panel");
      const row = screen.getByTestId("relationships-reconcile-button").parentElement!;
      expect(panel.lastElementChild).toBe(line);
      expect(line.previousElementSibling).toBe(row);
      expect(row.className).toBe("mt-2 flex items-center gap-3");
      expect(panel.children.length).toBe(4);
      expect(text("relationships-reconcile-result")).toBe(RESULT);
      expect(screen.getByTestId("relationships-reconcile-result").parentElement).toBe(row);
      expect(listsLine()).toBeNull();
      expect(screen.queryByTestId("relationships-reconcile-error")).toBeNull();
    });
  }

  const noLine: Array<[string, unknown]> = [
    ["notAdded 0", { ...NUMBERS, notAdded: 0 }],
    ["no notAdded", { ...NUMBERS }],
    ["a number written as text", { ...NUMBERS, notAdded: "2" }],
    ["a null", { ...NUMBERS, notAdded: null }],
    ["a list", { ...NUMBERS, notAdded: [2] }],
    ["a number below zero", { ...NUMBERS, notAdded: -1 }],
  ];
  for (const [name, reply] of noLine) {
    it(`a reply with ${name}: no such line, and the result line as before`, async () => {
      await drawAndPress(reply);
      expect((await screen.findByTestId("relationships-reconcile-result")).textContent).toBe(RESULT);
      expect(notAddedLine()).toBeNull();
      expect(shown()).not.toMatch(/Companies not added|undefined|\{count\}/);
      expect(screen.getByTestId("relationships-reconcile-panel").children.length).toBe(3);
    });
  }

  for (const pixels of WIDTHS) {
    it(`a reply that holds notAdded 1 and names one list draws both lines, the companies first, at ${pixels} pixels`, async () => {
      atWidth(pixels);
      await drawAndPress({ ...NUMBERS, notAdded: 1, listsNotRead: ["clients"] });

      const companies = await screen.findByTestId("relationships-reconcile-not-added");
      const lists = await screen.findByTestId("relationships-reconcile-lists-not-read");
      expect(companies.textContent).toBe(NOT_ADDED("1"));
      expect(lists.textContent).toBe(NOT_READ("Client (attributed)"));

      const panel = screen.getByTestId("relationships-reconcile-panel");
      const row = screen.getByTestId("relationships-reconcile-button").parentElement!;
      expect(panel.children.length).toBe(5);
      expect(companies.previousElementSibling).toBe(row);
      expect(lists.previousElementSibling).toBe(companies);
      expect(panel.lastElementChild).toBe(lists);
      expect(text("relationships-reconcile-result")).toBe(RESULT);
    });
  }

  it("the two are separate facts: a list not read is not counted among the companies, and a company not added names no list", async () => {
    replies = [() => json(200, { ...NUMBERS, notAdded: 0, listsNotRead: ["pipeline"] }), () => json(200, { ...NUMBERS, notAdded: 3, listsNotRead: [] })];
    await draw();
    await press();
    await waitFor(() => expect(listsLine()?.textContent).toBe(NOT_READ("Deal pipeline")));
    expect(notAddedLine()).toBeNull();
    await press();
    await waitFor(() => expect(notAddedLine()?.textContent).toBe(NOT_ADDED("3")));
    expect(listsLine()).toBeNull();
  });

  it("a second press draws what its own reply says: the number again, then no line; a failed press takes the line away", async () => {
    replies = [
      () => json(200, { ...NUMBERS, notAdded: 2 }),
      () => json(200, { ...NUMBERS, notAdded: 1 }),
      () => json(200, { ...NUMBERS, notAdded: 0 }),
      () => json(200, { ...NUMBERS, notAdded: 4 }),
      () => json(500, { error: "INTERNAL_ERROR" }),
    ];
    await draw();
    await press();
    await waitFor(() => expect(notAddedLine()?.textContent).toBe(NOT_ADDED("2")));
    await press();
    await waitFor(() => expect(notAddedLine()?.textContent).toBe(NOT_ADDED("1")));
    await press();
    await waitFor(() => expect(notAddedLine()).toBeNull());
    expect(text("relationships-reconcile-result")).toBe(RESULT);
    await press();
    await waitFor(() => expect(notAddedLine()?.textContent).toBe(NOT_ADDED("4")));
    await press();
    await screen.findByTestId("relationships-reconcile-error");
    expect(notAddedLine()).toBeNull();
    expect(posts.length).toBe(5);
  });

  it("the line does not wait for the two numbers: a reply that holds notAdded and no other number draws the line alone", async () => {
    await drawAndPress({ notAdded: 2 });
    await waitFor(() => expect(notAddedLine()?.textContent).toBe(NOT_ADDED("2")));
    expect(screen.queryByTestId("relationships-reconcile-result")).toBeNull();
  });

  it("the line is drawn from the text store, not from the page: a line changed there is the line drawn", async () => {
    store = "edited";
    replies = [() => json(200, { ...NUMBERS, notAdded: 3 })];
    await draw();
    await waitFor(() => expect(lines("relationships-history-note")).toEqual([editedBody(NOTE_KEY)]));
    await press();
    await waitFor(() => expect(notAddedLine()?.textContent).toBe("Edited: 3;"));
  });
});

describe("Relationship Map · the note above the paragraph, and what stays as it was", () => {
  it("the note is version 2 from the stored line", async () => {
    store = "stored";
    await draw();
    await waitFor(() => expect(guidanceUrls.some((u) => askedIn(u).includes(P + NOTE_KEY))).toBe(true));
    await waitFor(() => expect(lines("relationships-history-note")).toEqual([HISTORY_NOTE_V2]));
  });

  it("the note and the new line are drawn from the text store, not from the page: a line changed there is the line drawn", async () => {
    store = "edited";
    replies = [() => json(200, { ...NUMBERS, listsNotRead: ["pipeline"] })];
    await draw();
    await waitFor(() => expect(lines("relationships-history-note")).toEqual([editedBody(NOTE_KEY)]));
    /* The same holds for the line on lists not read. */
    await press();
    await waitFor(() => expect(listsLine()?.textContent).toBe("Edited: Deal pipeline;"));
  });

  it("the note is the bundled version 2 when the stored lines cannot be read", async () => {
    store = "unavailable";
    await draw();
    expect(guidanceUrls.length).toBeGreaterThan(0);
    expect(lines("relationships-history-note")).toEqual([HISTORY_NOTE_V2]);
    expect(PARTNER_WAVE_H_SEED[P + NOTE_KEY].body).toBe(HISTORY_NOTE_V2);
  });

  it("the note holds the sentence on Deal pipeline and Portfolio, and does not say that the table catches up", async () => {
    for (const mode of ["stored", "unavailable"] as const) {
      cleanup();
      store = mode;
      await draw();
      await waitFor(() => expect(lines("relationships-history-note")).toEqual([HISTORY_NOTE_V2]));
      const note = text("relationships-history-note") ?? "";
      expect(note).toContain("A company that leaves Deal pipeline or Portfolio stays shown on that list in the table.");
      expect(note).not.toMatch(/catches up/i);
      expect(shown()).not.toMatch(/catches up/i);
    }
  });

  it("the typed paragraph, the button and the result line are as before, with and without the new lines", async () => {
    for (const reply of [{ ...NUMBERS }, { ...NUMBERS, listsNotRead: ["pipeline"] }, { ...NUMBERS, notAdded: 1 }, { ...NUMBERS, notAdded: 1, listsNotRead: ["pipeline"] }]) {
      cleanup();
      await drawAndPress(reply);
      const panel = screen.getByTestId("relationships-reconcile-panel");
      const note = screen.getByTestId("relationships-history-note");
      expect(panel.firstElementChild).toBe(note);
      expect(flat(note.nextElementSibling?.textContent)).toBe(TYPED_PARAGRAPH);
      const button = screen.getByTestId("relationships-reconcile-button") as HTMLButtonElement;
      expect(button.textContent).toBe("Reconcile relationship map");
      expect(button.disabled).toBe(false);
      expect(note.nextElementSibling?.nextElementSibling).toBe(button.parentElement);
      const result = await screen.findByTestId("relationships-reconcile-result");
      expect(result.textContent).toBe(RESULT);
      expect(result.tagName).toBe("SPAN");
      expect(result.className).toBe("text-xs text-emerald-700");
      expect(screen.queryByTestId("relationships-reconcile-denied")).toBeNull();
    }
  });

  for (const role of ["analyst", "viewer"]) {
    it(`${role}: the button is off, the refusal line is as it was, and no press is sent`, async () => {
      dial.role = role;
      await draw();
      const button = screen.getByTestId("relationships-reconcile-button") as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      expect(text("relationships-reconcile-denied")).toBe("Your role cannot reconcile the map.");
      fireEvent.click(button);
      await new Promise((r) => setTimeout(r, 40));
      expect(posts).toEqual([]);
      expect(listsLine()).toBeNull();
      expect(notAddedLine()).toBeNull();
      expect(lines("relationships-history-note")).toEqual([HISTORY_NOTE_V2]);
    });
  }

  it("the page asks for the line on companies not added and the line on lists not read, with audience partner", async () => {
    store = "stored";
    await draw();
    await waitFor(() => expect(guidanceUrls.some((u) => askedIn(u).includes(P + LISTS_KEY))).toBe(true));
    expect(guidanceUrls.some((u) => askedIn(u).includes(P + ADDED_KEY))).toBe(true);
    for (const u of guidanceUrls) expect(new URL(u, "http://localhost").searchParams.get("audience")).toBe("partner");
  });
});
