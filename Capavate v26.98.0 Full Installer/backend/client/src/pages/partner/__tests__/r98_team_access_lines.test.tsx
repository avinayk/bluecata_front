/**
 * Release 26.98.0 · Team: what each access level can do, as a stored sentence, and an example under it.
 *
 * The real page is drawn. Every request goes through the real `apiRequest`, with `fetch` answering a real
 * `Response`; nothing is asked of a live server.
 *
 *   • choosing a level draws the stored sentence of that level, as the printed line and as the list's hover text
 *   • Analyst and Viewer draw the same sentence
 *   • the example stands under the sentence and above the line on title and access level, at 1280 px and at 360 px
 *   • with the stored lines unreadable, the six bundled sentences are drawn
 *   • the page asks for exactly the six new keys beside its seven and the list note of wave 5: fourteen keys
 *   • none of the five older hints is on the page
 *
 * That each sentence is still true of the server is held by `server/__tests__/r98_access_level_rules_pin.test.ts`.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerTeam from "../PartnerTeam";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

const dial = vi.hoisted(() => ({ role: "managing_partner" as string }));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/partner/useRequirePartnerRole", async () => {
  const actual = await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>("@/lib/partner/useRequirePartnerRole");
  return {
    ...actual,
    useRequirePartnerRole: () => ({
      ready: true,
      error: null,
      unavailable: false,
      retry: () => undefined,
      identity: {
        partnerId: "p_r98",
        tier: "builder",
        subRole: dial.role,
        identity: { userId: "u_self", email: "self@example.com", name: "R98 Partner" },
      },
    }),
  };
});
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children?: ReactNode }) => <div data-testid="shell">{children}</div> };
});

/* ── The words ─────────────────────────────────────────────────────────────── */

const P = "partner.workspace.";
/** The five access levels in the order of the list, with the name each has there and its sentence of this release. */
const LEVELS: Array<{ value: string; label: string; sentence: string }> = [
  {
    value: "managing_partner",
    label: "Managing Partner",
    sentence:
      "Can do everything. Among other things, only a managing partner can invite or remove people, sign the Partner Agreement, pay for or change the subscription, submit tax forms, end a Managed Founder engagement, and remove a deal or a portfolio company.",
  },
  {
    value: "associate",
    label: "Associate",
    sentence:
      "Works on deals and vehicles. Can add and edit deals, companies, contacts, notes and tasks, upload and remove files, set up a vehicle, run a managed vehicle, and read Billing. Cannot invite people to your team, pay, sign the agreement, or remove a deal or a portfolio company.",
  },
  {
    value: "bd",
    label: "Business Development",
    sentence:
      "Adds new business. Can add deals, companies, contacts and notes, record activity, and set up a vehicle. Cannot edit a deal after adding it, add tasks or files, run a managed vehicle, or read Billing.",
  },
  {
    value: "analyst",
    label: "Analyst",
    sentence:
      "Reads deals, companies, contacts, notes, tasks, files and vehicles, and can send messages and posts. Cannot add, edit or remove any of them, and cannot read Billing.",
  },
  {
    value: "viewer",
    label: "Viewer",
    sentence:
      "Reads deals, companies, contacts, notes, tasks, files and vehicles, and can send messages and posts. Cannot add, edit or remove any of them, and cannot read Billing.",
  },
];
const EXAMPLE =
  "Example: you invite a colleague who will source companies but must not see your invoices. Choose Business Development. They can add a deal to the Pipeline, and the Billing page stays closed to them.";
const EXAMPLE_KEY = "team.access.example";
const keyOf = (value: string) => `team.access.${value}`;
/** The six keys this release adds to the page, and the seven the page asked for before it. */
const NEW_KEYS = [...LEVELS.map((l) => P + keyOf(l.value)), P + EXAMPLE_KEY];
const EARLIER_KEYS = [
  "team.intro", "team.invite_steps", "team.title_vs_access", "team.pending_empty", "team.link_box",
  "team.link_copied", "team.last_managing_partner",
].map((k) => P + k);
/** The five hints the page held itself before this release. */
const OLD_HINTS = [
  "Full control — invite/remove, billing, deals",
  "Deal execution — pipeline, notes, SPVs",
  "Sourcing & outreach — pipeline, notes",
  "Read + supporting analysis",
  "Read-only access",
];
/* Release 26.98.0, wave 5: the one key the Team page asks for since then, the note above the list. */
const WAVE_5_KEY = P + "team.roster_note";
const TITLE_VS_ACCESS = PARTNER_WAVE_F_SEED[P + "team.title_vs_access"].body;

/* ── The transport ─────────────────────────────────────────────────────────── */

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function member(userId: string, subRole: string) {
  return {
    id: `m_${userId}`, userId, subRole, status: "active", joinedAt: "2026-01-01T00:00:00.000Z", name: `Person ${userId}`,
    email: `${userId}@example.com`, mobile: null, contactEmail: null, positionNote: null, title: null,
  };
}
const TEAM = { members: [member("u_self", "managing_partner"), member("u_assoc", "associate")], invitations: [], seatLimit: 10, activeSeats: 2, pendingCount: 0 };

/** What the text store answers: nothing, the lines as this release stores them, or lines changed by an editor. */
type Store = "unavailable" | "stored" | "edited";
let store: Store = "stored";
let guidanceUrls: string[] = [];
let sent: string[] = [];

const editedBody = (key: string) => `Edited body of ${key};`;
function askedIn(url: string): string[] {
  return (new URL(url, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
}

beforeEach(() => {
  dial.role = "managing_partner";
  store = "stored";
  guidanceUrls = [];
  sent = [];
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    if (u.includes("/api/guidance")) {
      guidanceUrls.push(u);
      if (store === "unavailable") return json(503, { ok: false });
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of askedIn(u)) {
        const line = PARTNER_WAVE_H_SEED[k as keyof typeof PARTNER_WAVE_H_SEED];
        if (!line) { missing.push(k); continue; }
        records[k] = {
          title: line.title,
          body: store === "edited" ? editedBody(k) : line.body,
          why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1,
        };
      }
      return json(200, { ok: true, records, missing });
    }
    if (method !== "GET") { sent.push(`${method} ${u}`); return json(404, { error: "not stubbed" }); }
    if (u === "/api/partner/me/team") return json(200, TEAM);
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
async function draw() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={qc}><PartnerTeam /></QueryClientProvider>);
  await screen.findByTestId("member-u_self");
}
/** The page drawn, and waited for until the text store has answered, whatever the answer. */
async function drawAndRead() {
  await draw();
  await waitFor(() => expect(guidanceUrls.length).toBeGreaterThan(0));
  if (store === "edited") await waitFor(() => expect(lines("invite-access-example")).toEqual([editedBody(P + EXAMPLE_KEY)]));
  else await new Promise((r) => setTimeout(r, 40));
}
const list = () => screen.getByTestId("invite-role") as HTMLSelectElement;
const choose = (value: string) => fireEvent.change(list(), { target: { value } });
const text = (testid: string) => screen.getByTestId(testid).textContent ?? "";
const lines = (testid: string) => Array.from(screen.getByTestId(testid).querySelectorAll("p")).map((p) => p.textContent ?? "");
const shown = () => document.body.textContent ?? "";
const isBefore = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe("Team · the sentence of the access level chosen", () => {
  it("the bundled lines are the six sentences of this release", () => {
    for (const { value, label, sentence } of LEVELS) {
      expect(PARTNER_WAVE_H_SEED[(P + keyOf(value)) as keyof typeof PARTNER_WAVE_H_SEED], value).toEqual({ title: label, body: sentence });
    }
    expect(PARTNER_WAVE_H_SEED[(P + EXAMPLE_KEY) as keyof typeof PARTNER_WAVE_H_SEED]).toEqual({ title: "Example", body: EXAMPLE });
  });

  for (const { value, label, sentence } of LEVELS) {
    it(`${label}: choosing it draws its stored sentence as the printed line and as the hover text of the list`, async () => {
      await drawAndRead();
      choose(value);

      expect(list().value).toBe(value);
      expect(list().selectedOptions[0].textContent).toBe(label);
      expect(lines("invite-role-hint")).toEqual([sentence]);
      expect(list().getAttribute("title")).toBe(sentence);
      /* The sentence is the line of this level and of no other key: the store was asked for it by name. */
      expect(guidanceUrls.some((u) => askedIn(u).includes(P + keyOf(value)))).toBe(true);
      /* The titles of the lines are stored and are not drawn beside the sentence. */
      expect(text("invite-role-hint")).toBe(sentence);
      /* A choice in the list sends nothing. */
      expect(sent).toEqual([]);
    });
  }

  it("the page opens on Viewer, with the sentence of Viewer", async () => {
    await drawAndRead();
    expect(list().value).toBe("viewer");
    expect(lines("invite-role-hint")).toEqual([LEVELS[4].sentence]);
    expect(list().getAttribute("title")).toBe(LEVELS[4].sentence);
  });

  it("the list holds the five levels, in the order and with the names it had", async () => {
    await drawAndRead();
    const options = Array.from(list().querySelectorAll("option"));
    expect(options.map((o) => o.value)).toEqual(LEVELS.map((l) => l.value));
    expect(options.map((o) => o.textContent)).toEqual(LEVELS.map((l) => l.label));
    /* An option carries its name only; the sentence is drawn under the lists and not inside one. */
    for (const o of options) expect(o.getAttribute("title")).toBeNull();
  });

  it("Analyst and Viewer draw the same sentence, and the other three each draw their own", async () => {
    await drawAndRead();
    const drawn: Record<string, string> = {};
    for (const { value } of LEVELS) {
      choose(value);
      drawn[value] = text("invite-role-hint");
    }
    expect(drawn.analyst).toBe(drawn.viewer);
    expect(drawn.analyst).not.toBe("");
    expect(new Set(Object.values(drawn)).size).toBe(4);
  });

  it("each sentence is drawn from the text store, not from the page: a line changed there is the line drawn", async () => {
    store = "edited";
    await drawAndRead();
    for (const { value, sentence } of LEVELS) {
      choose(value);
      expect(lines("invite-role-hint")).toEqual([editedBody(P + keyOf(value))]);
      expect(list().getAttribute("title")).toBe(editedBody(P + keyOf(value)));
      expect(shown()).not.toContain(sentence);
    }
    expect(lines("invite-access-example")).toEqual([editedBody(P + EXAMPLE_KEY)]);
    expect(shown()).not.toContain(EXAMPLE);
  });
});

describe("Team · the example under the sentence", () => {
  for (const pixels of [1280, 360]) {
    it(`the example stands under the sentence and above the line on title and access level at ${pixels} px`, async () => {
      atWidth(pixels);
      await drawAndRead();

      const sentence = screen.getByTestId("invite-role-hint");
      const example = screen.getByTestId("invite-access-example");
      const titleLine = screen.getByTestId("invite-title-vs-access");
      expect(lines("invite-access-example")).toEqual([EXAMPLE]);
      expect(lines("invite-title-vs-access")).toEqual([TITLE_VS_ACCESS]);
      /* The three lines are the three children of one block, in this order, with nothing between them. */
      const block = sentence.parentElement!;
      expect(Array.from(block.children)).toEqual([sentence, example, titleLine]);
      expect(block.className).toBe("basis-full");
      /* The example is drawn as the page's other lines are, and does not change with the level chosen. */
      expect(example.className).toBe(titleLine.className);
      expect(example.className).toBe(sentence.className);
      for (const { value } of LEVELS) {
        choose(value);
        expect(lines("invite-access-example")).toEqual([EXAMPLE]);
        expect(Array.from(block.children)).toEqual([sentence, example, titleLine]);
      }
    });

    it(`the fields of the form keep their order at ${pixels} px, and the three lines stand after the two lists`, async () => {
      atWidth(pixels);
      await drawAndRead();
      const form = screen.getByTestId("invite-form");
      const order = ["invite-email", "invite-title", "invite-role", "invite-role-hint", "invite-access-example", "invite-title-vs-access", "invite-authority-tick", "invite-btn"]
        .map((id) => screen.getByTestId(id));
      for (const el of order) expect(form.contains(el)).toBe(true);
      for (let i = 1; i < order.length; i += 1) expect(isBefore(order[i - 1], order[i]), `${order[i - 1].getAttribute("data-testid")} before ${order[i].getAttribute("data-testid")}`).toBe(true);
      expect(form.querySelector("table")).toBeNull();
    });
  }
});

describe("Team · the stored lines and the bundled copy", () => {
  it("with the stored lines unreadable, the six bundled sentences are drawn", async () => {
    store = "unavailable";
    await drawAndRead();
    for (const { value, sentence } of LEVELS) {
      choose(value);
      expect(lines("invite-role-hint")).toEqual([sentence]);
      expect(list().getAttribute("title")).toBe(sentence);
    }
    expect(lines("invite-access-example")).toEqual([EXAMPLE]);
    expect(shown()).not.toMatch(/[{}]/);
  });

  it("the page asks for exactly the six new keys beside its seven and the list note of wave 5, with audience partner", async () => {
    await drawAndRead();
    const asked = Array.from(new Set(guidanceUrls.flatMap(askedIn)));
    expect(asked.filter((k) => k.startsWith(P + "team.")).sort()).toEqual([...EARLIER_KEYS, ...NEW_KEYS, WAVE_5_KEY].sort());
    expect(asked.filter((k) => k.startsWith(P + "team.access.")).sort()).toEqual([...NEW_KEYS].sort());
    /* Each of the fourteen is asked for by the Team page's own request, and that request asks for nothing else. */
    const own = guidanceUrls.map(askedIn).filter((keys) => keys.some((k) => k.startsWith(P + "team.")));
    expect(own.length).toBeGreaterThan(0);
    for (const keys of own) expect([...keys].sort()).toEqual([...EARLIER_KEYS, ...NEW_KEYS, WAVE_5_KEY].sort());
    for (const u of guidanceUrls) expect(new URL(u, "http://localhost").searchParams.get("audience")).toBe("partner");
  });

  for (const mode of ["stored", "unavailable"] as const) {
    it(`none of the five older hints is on the page, with the stored lines ${mode === "stored" ? "read" : "unreadable"}`, async () => {
      store = mode;
      await drawAndRead();
      for (const { value } of LEVELS) {
        choose(value);
        for (const hint of OLD_HINTS) {
          expect(shown(), `${value}: ${hint}`).not.toContain(hint);
          expect(document.body.innerHTML, `${value}: ${hint}`).not.toContain(hint.replace(/&/g, "&amp;"));
          expect(list().getAttribute("title")).not.toBe(hint);
        }
      }
    });
  }
});
