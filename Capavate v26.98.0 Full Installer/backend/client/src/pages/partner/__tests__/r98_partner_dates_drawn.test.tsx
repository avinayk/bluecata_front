/**
 * Release 26.98.0 · the partner workspace draws a date as day, month, year ("25 Nov 2026").
 *
 * The real pages are drawn inside the real page frame, so the notice above every partner page is drawn too. Every
 * request goes through the real `apiRequest`, with `fetch` answering a real `Response`. Nothing is asked of a live
 * server.
 *
 * A worker of the test runner cannot change its own time zone. The cases that name New York therefore replace the
 * clock of the page with one that reads every instant as New York reads it in winter (five hours behind UTC). One
 * case proves that replacement on the older way of writing a stored day, which it shows a day early. A case that
 * types the day of an instant replaces the clock with one that reads as Greenwich does, so that the typed day is
 * the right one wherever the runner stands; one case proves that replacement too (`r98_reader_clock.ts`).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const toastSpy = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }), toast: toastSpy }));
vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useSearch: () => "",
    useLocation: () => ["/collective/partner/tasks", vi.fn()],
    useRoute: () => [false, {}],
    useRouter: () => ({}),
    Redirect: () => null,
    Link: ({ href, children, ...rest }: { href?: string; children?: React.ReactNode }) => react.createElement("a", { href: href ?? "#", ...rest }, children),
  };
});
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));
vi.mock("@/lib/role", () => ({ useRole: () => ({ role: null, setRole: vi.fn() }), RoleProvider: ({ children }: { children?: React.ReactNode }) => children }));

import PartnerTeam from "../PartnerTeam";
import PartnerTasks from "../PartnerTasks";
import PartnerContacts from "../PartnerContacts";
import PartnerNotes from "../PartnerNotes";
import { readAs, GREENWICH, NEW_YORK_IN_WINTER } from "./r98_reader_clock";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/* ── The clocks: New York in winter, and Greenwich ─────────────────────────── */

const RealDate = Date;
function inNewYork() {
  readAs(NEW_YORK_IN_WINTER);
}
function atGreenwich() {
  readAs(GREENWICH);
}

/* ── What the server answers ───────────────────────────────────────────────── */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** The day of an instant where the runner stands, written by this file and not by the page's function. */
function localDay(instant: string): string {
  const d = new RealDate(instant);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function member(userId: string, subRole: string) {
  return { id: `m_${userId}`, userId, subRole, status: "active", joinedAt: "2026-01-01T00:00:00.000Z", name: `Person ${userId}`, email: `${userId}@example.com`, mobile: null, contactEmail: null, positionNote: null, title: null };
}
function contact(id: string, first: string, last: string, more: Record<string, unknown> = {}) {
  return {
    id, email: `${first.toLowerCase()}@example.com`, name: `${first} ${last}`, firstName: first, lastName: last, role: "", org: "Example Fund",
    stage: null, companyId: null, notes: "", tags: [], noteLog: [], tasks: [], starred: false, sourceKind: null, sourceRef: null,
    lastContactAt: null, createdAt: "2026-10-01T00:00:00Z", updatedAt: "2026-10-01T00:00:00Z", ...more,
  };
}
const NO_CONNECTIONS = { resolvedUserId: null, spvLpMemberships: [], capTableHoldings: [], portfolio: [], collectiveMembership: null, client: null };

let agreement: Record<string, unknown>;
let team: Record<string, unknown>;
let tasks: unknown[];
let contacts: Array<ReturnType<typeof contact>>;
let notes: unknown[];

beforeEach(() => {
  toastSpy.mockReset();
  agreement = { signedCurrent: true, canSign: false, state: "current" };
  team = { members: [member("u_r98", "managing_partner")], invitations: [], seatLimit: 10, activeSeats: 1, pendingCount: 0 };
  tasks = [];
  contacts = [contact("c_1", "Ada", "Reed")];
  notes = [];
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET");
    if (method !== "GET") return json(404, { error: "not stubbed" });
    if (u.includes("/api/guidance")) return json(200, { ok: true, records: {}, missing: [] });
    if (u === "/api/partner/me") return json(200, { partnerId: "p_r98", tier: "builder", subRole: "managing_partner", status: "active", identity: { userId: "u_r98", email: "pat@example.com", name: "Pat" } });
    if (u === "/api/partner/me/agreement") return json(200, agreement);
    if (u === "/api/partner/me/team") return json(200, team);
    if (u === "/api/partner/me/tasks") return json(200, { tasks });
    if (u === "/api/partner/me/crm/contacts") return json(200, { contacts, count: contacts.length });
    if (u === "/api/partner/me/crm/contacts/c_1") return json(200, { contact: contacts[0], connections: NO_CONNECTIONS, links: [] });
    if (u === "/api/partner/me/crm/link-targets") return json(200, { spvs: [], companies: [] });
    if (u.startsWith("/api/partner/me/notes")) return json(200, { notes });
    if (u === "/api/partner/me/clients") return json(200, { clients: [] });
    return json(404, { error: "not stubbed" });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  atWidth(1024);
});

function atWidth(pixels: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: pixels });
  window.dispatchEvent(new Event("resize"));
}
function draw(page: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{page}</QueryClientProvider>);
}
const text = (testid: string) => screen.getByTestId(testid).textContent ?? "";

describe("the clock of New York used by this file", () => {
  it("shows the older way of writing a stored day a day early, and the reader's own day for an instant", () => {
    inNewYork();
    expect(new Date("2026-11-25").toLocaleDateString("en-US")).toBe("11/24/2026");
    expect(new Date("2026-11-25T03:30:00.000Z").getDate()).toBe(24);
    const made = new Date(2026, 10, 25);
    expect([made.getFullYear(), made.getMonth(), made.getDate(), made.getHours()]).toEqual([2026, 10, 25, 0]);
    expect(made.toISOString()).toBe("2026-11-25T05:00:00.000Z");
  });
});

describe("the clock of Greenwich used by this file", () => {
  it("reads the day and the hour of an instant as its UTC form writes them, wherever the runner stands", () => {
    atGreenwich();
    /* Half past eleven at night in Greenwich: already the next day east of it. Half past midnight: still the day before west of it. */
    const late = new Date("2026-11-25T23:30:00.000Z");
    expect([late.getFullYear(), late.getMonth(), late.getDate(), late.getHours()]).toEqual([2026, 10, 25, 23]);
    const early = new Date("2026-11-25T00:30:00.000Z");
    expect([early.getFullYear(), early.getMonth(), early.getDate(), early.getHours()]).toEqual([2026, 10, 25, 0]);
    expect(early.toLocaleDateString("en-US")).toBe("11/25/2026");
    expect(late.toLocaleDateString("en-US")).toBe("11/25/2026");
    const made = new Date(2026, 10, 25);
    expect(made.toISOString()).toBe("2026-11-25T00:00:00.000Z");
    expect(new Date().getTimezoneOffset()).toBe(0);
  });
});

describe("Team", () => {
  for (const width of [1280, 360]) {
    it(`an invitation draws the day it expires as day, month, year at ${width} px`, async () => {
      atGreenwich();
      atWidth(width);
      team = { ...team, invitations: [{ id: "i_1", invitedEmail: "new@example.com", subRole: "viewer", title: null, expiresAt: "2026-11-25T12:00:00.000Z", redeemedAt: null }], pendingCount: 1 };
      draw(<PartnerTeam />);
      const row = await screen.findByTestId("invite-i_1");
      const cells = Array.from(row.querySelectorAll("td")).map((td) => td.textContent);
      expect(cells[cells.length - 1]).toBe("25 Nov 2026");
      expect(cells).toHaveLength(4);
    });
  }

  it("an invitation with no day or an unreadable day draws a dash", async () => {
    team = {
      ...team,
      invitations: [
        { id: "i_none", invitedEmail: "a@example.com", subRole: "viewer", title: null, expiresAt: null, redeemedAt: null },
        { id: "i_bad", invitedEmail: "b@example.com", subRole: "viewer", title: null, expiresAt: "not a date", redeemedAt: null },
      ],
      pendingCount: 2,
    };
    draw(<PartnerTeam />);
    for (const id of ["invite-i_none", "invite-i_bad"]) {
      const row = await screen.findByTestId(id);
      expect(row.querySelector("td:last-child")?.textContent, id).toBe("—");
    }
    expect(document.body.textContent).not.toContain("Invalid Date");
  });
});

describe("Tasks", () => {
  it("a task due on a stored day draws that day as day, month, year, in the list and in the calendar", async () => {
    tasks = [{ id: "t_1", title: "Call the founder", status: "open", dueDate: "2026-11-25", assignedToUserId: null }];
    draw(<PartnerTasks />);
    const card = await screen.findByTestId("partner-task-t_1");
    expect(card.querySelector("div.text-xs")?.textContent).toBe("Open · due 25 Nov 2026");
    expect(text("partner-tasks-list")).not.toContain("2026-11-25");

    fireEvent.click(screen.getByTestId("partner-tasks-view-calendar"));
    const calendar = await screen.findByTestId("partner-tasks-calendar");
    const day = calendar.querySelector("span.font-mono");
    expect(day?.textContent).toBe("25 Nov 2026");
    expect(Array.from(day?.classList ?? [])).toEqual(["font-mono", "text-xs", "mr-2"]);
    expect(calendar.textContent).not.toContain("2026-11-25");
  });

  it("a due value that is not a date is drawn as it is stored", async () => {
    tasks = [{ id: "t_2", title: "Send the deck", status: "open", dueDate: "next week", assignedToUserId: null }];
    draw(<PartnerTasks />);
    const card = await screen.findByTestId("partner-task-t_2");
    expect(card.querySelector("div.text-xs")?.textContent).toBe("Open · due next week");
    fireEvent.click(screen.getByTestId("partner-tasks-view-calendar"));
    expect((await screen.findByTestId("partner-tasks-calendar")).querySelector("span.font-mono")?.textContent).toBe("next week");
  });
});

describe("the notice above every partner page", () => {
  const DEADLINE = "2026-12-15T00:00:00.000Z";
  const sentence = (day: string) =>
    `The Consortium Partner Agreement has been updated. Your firm keeps full access until ${day}; a managing partner must accept the new version by then.`;

  it("draws the deadline as the reader's local day in the new form, inside the sentence it has always had", async () => {
    agreement = { signedCurrent: false, canSign: false, state: "grace", deadline: DEADLINE };
    draw(<PartnerTasks />);
    const notice = await screen.findByTestId("partner-agreement-grace");
    expect(notice.textContent).toBe(sentence(localDay(DEADLINE)));
    expect(notice.textContent).toMatch(/until 1[45] Dec 2026;/);
  });

  it("draws the evening before for a reader in New York", async () => {
    inNewYork();
    agreement = { signedCurrent: false, canSign: false, state: "grace", deadline: DEADLINE };
    draw(<PartnerTasks />);
    expect((await screen.findByTestId("partner-agreement-grace")).textContent).toBe(sentence("14 Dec 2026"));
  });

  it("is drawn above another page as well", async () => {
    agreement = { signedCurrent: false, canSign: false, state: "grace", deadline: DEADLINE };
    draw(<PartnerNotes />);
    expect((await screen.findByTestId("partner-agreement-grace")).textContent).toBe(sentence(localDay(DEADLINE)));
  });
});

describe("Contacts", () => {
  it("a task due on a stored day draws that day for a reader in New York, and not the day before", async () => {
    inNewYork();
    contacts = [contact("c_1", "Ada", "Reed", {
      noteLog: [{ id: "n_1", body: "Met at the forum", createdAt: "2026-11-25T03:30:00.000Z", authorId: null }],
      tasks: [{ id: "it_1", title: "Earlier task", priority: "low", status: "open", due: "2026-11-25" }],
    })];
    tasks = [{ id: "t_c", title: "Send the deck", status: "open", dueDate: "2026-11-25", scope: "contact", scopeId: "c_1" }];
    draw(<PartnerContacts />);
    fireEvent.click(await screen.findByTestId("contacts-row-c_1"));
    const panel = await screen.findByTestId("contacts-notes-tasks");
    const task = await within(panel).findByTestId("contact-task-t_c");
    expect(task.querySelector("span")?.textContent).toBe("Send the deck · Open · due 25 Nov 2026");
    expect(within(panel).getByTestId("contact-inline-task-it_1").querySelector("span")?.textContent).toBe("Earlier task · Open · due 25 Nov 2026");
    /* A note is written at an instant: the reader in New York sees the evening before. */
    expect(within(panel).getByTestId("contact-note-n_1").textContent).toBe("24 Nov 2026 · Met at the forum");
    expect(panel.textContent).not.toContain("24 Nov 2026 · due");
    expect(panel.textContent).not.toContain("11/2");
  });
});

describe("Notes", () => {
  it("an unreadable value draws a dash and not the browser's words for a date it cannot read", async () => {
    atGreenwich();
    notes = [
      { id: "n_bad", title: "A note", body: "First words", scope: "general", scopeId: null, updatedAt: "not a date", authorUserId: "u_r98",
        entries: [
          { seq: 1, body: "First words", authorUserId: "u_r98", createdAt: "2026-11-20T12:00:00.000Z" },
          { seq: 2, body: "Later words", authorUserId: "u_r98", createdAt: "not a date" },
        ] },
      { id: "n_good", title: "Another note", body: "Words", scope: "general", scopeId: null, updatedAt: "2026-11-25T12:00:00.000Z", authorUserId: "u_r98",
        entries: [
          { seq: 1, body: "Words", authorUserId: "u_r98", createdAt: "2026-11-20T12:00:00.000Z" },
          { seq: 2, body: "More words", authorUserId: "u_r98", createdAt: "2026-11-26T12:00:00.000Z" },
        ] },
    ];
    draw(<PartnerNotes />);
    const bad = await screen.findByTestId("note-scope-n_bad");
    expect(bad.textContent).toMatch(/ · —$/);
    expect(text("note-scope-n_good")).toMatch(/ · 25 Nov 2026$/);
    expect(screen.getByTestId("note-entry-n_bad-2").firstElementChild?.textContent).toBe("u_r98 · —");
    expect(screen.getByTestId("note-entry-n_good-2").firstElementChild?.textContent).toBe("u_r98 · 26 Nov 2026");
    expect(document.body.textContent).not.toContain("Invalid Date");
  });
});
