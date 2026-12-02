/**
 * Release 26.96.0 · the Notes screen: its opening lines, the form's heading and labels, and plain words.
 *
 * Every request goes through the real `apiRequest`, with `fetch` answering a real `Response`. Nothing is asked of a
 * live server.
 *
 *   • the opening lines are the first thing in the screen, and the read-only line sits directly under them for the
 *     roles that cannot write (analyst, viewer) and for no other role
 *   • the form has a heading, a label above the title box and one above the first list; the two choices, the
 *     placeholders and the buttons read from the records; the stored values `general` and `client` are unchanged
 *   • the save hint is drawn for a missing title, text or company, and not while a save is running
 *   • "No notes yet." stays; the line under it is drawn only for roles that are shown the form
 *   • the tag of a note whose company has no row: the new words only when the client list is neither loading nor
 *     failed; the loading tag and the failed-read tag are as before
 *   • a successful save and a successful addition show no message; a failed one shows today's failure message
 *   • the keys the page requests are the keys it draws; none is requested before the partner identity is known
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";

const toastSpy = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }), toast: toastSpy }));
vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useSearch: () => "",
    useLocation: () => ["/collective/partner/notes", vi.fn()],
    useRoute: () => [false, {}],
    useRouter: () => ({}),
    Redirect: () => null,
    Link: ({ href, children, ...rest }: { href?: string; children?: React.ReactNode }) => react.createElement("a", { href: href ?? "#", ...rest }, children),
  };
});
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));
vi.mock("@/lib/role", () => ({ useRole: () => ({ role: null, setRole: vi.fn() }), RoleProvider: ({ children }: { children?: React.ReactNode }) => children }));
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children: React.ReactNode }) => <div data-testid="shell">{children}</div> };
});

import PartnerNotes from "../PartnerNotes";

const P = "partner.workspace.";
const seedTitle = (k: string) => PARTNER_WAVE_F_SEED[P + k].title as string;
const seedBody = (k: string) => PARTNER_WAVE_F_SEED[P + k].body;

/** The records this page reads, and what it shows of each (section 6.5, rows 50 to 65 and 68). */
const SHOWN: Record<string, "title and body" | "body"> = {
  "common.read_only": "title and body",
  "notes.intro": "title and body",
  "notes.form_heading": "body",
  "notes.title_label": "body",
  "notes.about_label": "body",
  "notes.about_general": "body",
  "notes.about_client": "body",
  "notes.body_placeholder": "body",
  "notes.save_button": "body",
  "notes.save_hint": "body",
  "notes.filter_all": "body",
  "notes.empty_next": "body",
  "notes.added_later": "body",
  "notes.add_to_placeholder": "body",
  "notes.add_to_button": "body",
  "notes.client_gone": "body",
  "notes.load_failed": "body",
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function record(title: string | null, body: string) {
  return { title, body, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
}
const never = () => new Promise<Response>(() => undefined);
function asked(url: string): { keys: string[]; audience: string | null } {
  const q = new URL(url, "http://localhost").searchParams;
  return { keys: (q.get("keys") ?? "").split(",").filter(Boolean), audience: q.get("audience") };
}
/** A reply in which every requested record holds words that are not the bundled ones. */
const editedReply = (url: string) =>
  json(200, { ok: true, records: Object.fromEntries(asked(url).keys.map((k) => [k, record(`[T:${k}]`, `[B:${k}]`)])), missing: [] });

type Answer = () => Response | Promise<Response>;
type Note = { id: string; title: string; body: string; scope: string; scopeId: string | null; updatedAt: string; authorUserId: string; entries?: Array<{ seq: number; body: string; authorUserId: string; createdAt: string }> };
let guidanceAnswer: (url: string) => Response | Promise<Response>;
let identityAnswer: Answer;
let notesAnswer: Answer;
let clientsAnswer: Answer;
let saveAnswer: Answer;
let addAnswer: Answer;
let guidanceUrls: string[] = [];
let calls: Array<{ url: string; method: string }> = [];

const identity = (subRole: string) => () =>
  json(200, { partnerId: "p_ux96", tier: "builder", subRole, status: "active", identity: { userId: "u_ux96", email: "pat@example.com", name: "Pat" } });
const notes = (list: Note[]) => () => json(200, { notes: list });
const GENERAL: Note = { id: "n_general", title: "Firm note", body: "First text", scope: "general", scopeId: null, updatedAt: "2026-10-01T00:00:00Z", authorUserId: "u_ux96" };
const WITH_HISTORY: Note = {
  ...GENERAL, id: "n_history",
  entries: [
    { seq: 1, body: "First text", authorUserId: "u_ux96", createdAt: "2026-10-01T00:00:00Z" },
    { seq: 2, body: "Second text", authorUserId: "u_ux96", createdAt: "2026-10-02T00:00:00Z" },
  ],
};
const CLIENT_NOTE: Note = { ...GENERAL, id: "n_client", title: "Company note", scope: "client", scopeId: "co_other" };
const ROLES = ["managing_partner", "associate", "bd", "analyst", "viewer"] as const;
const WRITERS = ["managing_partner", "associate", "bd"];

beforeEach(() => {
  toastSpy.mockReset();
  guidanceUrls = [];
  calls = [];
  guidanceAnswer = () => json(200, { ok: true, records: {}, missing: [] });
  identityAnswer = identity("managing_partner");
  notesAnswer = notes([]);
  clientsAnswer = () => json(200, { clients: [{ companyId: "co_1", companyName: "Acme" }] });
  saveAnswer = () => json(200, { note: { id: "n_new" } });
  addAnswer = () => json(200, { note: { id: "n_general" } });
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET");
    calls.push({ url: u, method });
    if (u.includes("/api/guidance")) { guidanceUrls.push(u); return guidanceAnswer(u); }
    if (u.includes("/api/partner/me/agreement")) return json(200, { signedCurrent: true, canSign: false, state: "current" });
    if (u.startsWith("/api/partner/me/notes")) return method === "POST" ? saveAnswer() : method === "PATCH" ? addAnswer() : notesAnswer();
    if (u === "/api/partner/me/clients") return clientsAnswer();
    if (u === "/api/partner/me") return identityAnswer();
    return json(404, { error: "not stubbed" });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function draw() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><PartnerNotes /></QueryClientProvider>);
}
const text = (testid: string) => screen.getByTestId(testid).textContent;
/** The paragraphs of a block, in order: the line block draws its title in one and each line of its body in another. */
const paragraphs = (testid: string) => Array.from(screen.getByTestId(testid).querySelectorAll("p")).map((p) => p.textContent);
const waveKeysAsked = () => guidanceUrls.flatMap((u) => asked(u).keys).filter((k) => k.startsWith(P));
/** Everything a person can read on the screen now: the text, the placeholders and the messages shown. */
function onScreen(): string {
  const parts = [document.body.textContent ?? ""];
  document.body.querySelectorAll("[placeholder]").forEach((el) => parts.push(el.getAttribute("placeholder") ?? ""));
  for (const c of toastSpy.mock.calls) parts.push(JSON.stringify(c[0]));
  return parts.join("\n");
}
const settle = () => new Promise((r) => setTimeout(r, 40));

describe("Notes · the opening lines and the read-only line, once per role", () => {
  for (const subRole of ROLES) {
    it(`${subRole}: opening lines first; the read-only line exactly when the form is not drawn`, async () => {
      identityAnswer = identity(subRole);
      draw();
      await screen.findByText("No notes yet.");
      const shell = screen.getByTestId("shell");
      const intro = screen.getByTestId("notes-intro");
      expect(shell.firstElementChild).toBe(intro);
      expect(intro.textContent).toBe(seedTitle("notes.intro") + seedBody("notes.intro"));

      const canWrite = WRITERS.includes(subRole);
      expect(screen.queryByTestId("note-editor") !== null).toBe(canWrite);
      expect(screen.queryByTestId("read-only-note") !== null).toBe(!canWrite);
      if (!canWrite) {
        const note = screen.getByTestId("read-only-note");
        expect(intro.nextElementSibling).toBe(note);
        expect(paragraphs("read-only-note")).toEqual([seedTitle("common.read_only"), seedBody("common.read_only")]);
      }
      /* "No notes yet." stays for every role; the line under it only for roles that are shown the form. */
      expect(screen.queryByTestId("notes-empty-next") !== null).toBe(canWrite);
      if (canWrite) {
        const next = screen.getByTestId("notes-empty-next");
        expect(next.textContent).toBe(seedBody("notes.empty_next"));
        expect(next.previousElementSibling?.textContent).toBe("No notes yet.");
      }
      /* The list's heading is still found by its text, which fails when two elements hold it. */
      expect(screen.getByText("All notes")).toBeTruthy();
    });
  }
});

describe("Notes · the form's heading, labels and words", () => {
  it("draws the heading first, a label directly above the title box and above the first list, and the new words", async () => {
    draw();
    const editor = await screen.findByTestId("note-editor");
    const heading = screen.getByTestId("note-form-heading");
    expect(editor.firstElementChild).toBe(heading);
    expect(heading.textContent).toBe(seedBody("notes.form_heading"));

    const titleBox = screen.getByTestId("note-title") as HTMLInputElement;
    expect(titleBox.previousElementSibling).toBe(screen.getByTestId("note-title-label"));
    expect(text("note-title-label")).toBe(seedBody("notes.title_label"));
    expect(titleBox.getAttribute("placeholder")).toBe("Note title");

    const scope = screen.getByTestId("note-scope") as HTMLSelectElement;
    expect(scope.parentElement?.previousElementSibling).toBe(screen.getByTestId("note-about-label"));
    expect(text("note-about-label")).toBe(seedBody("notes.about_label"));
    expect(Array.from(scope.options).map((o) => [o.value, o.textContent])).toEqual([
      ["general", seedBody("notes.about_general")],
      ["client", seedBody("notes.about_client")],
    ]);
    const filter = screen.getByTestId("notes-scope-filter") as HTMLSelectElement;
    expect(Array.from(filter.options).map((o) => [o.value, o.textContent])).toEqual([
      ["", seedBody("notes.filter_all")],
      ["general", seedBody("notes.about_general")],
      ["client", seedBody("notes.about_client")],
    ]);

    expect(screen.getByTestId("note-body").getAttribute("placeholder")).toBe(seedBody("notes.body_placeholder"));
    expect(text("note-save")).toBe(seedBody("notes.save_button"));
    for (const gone of ["Markdown content…", "All scopes"]) expect(onScreen()).not.toContain(gone);
  });

  it("sends the stored value of the chosen subject, unchanged", async () => {
    draw();
    await screen.findByTestId("note-editor");
    fireEvent.change(screen.getByTestId("notes-scope-filter"), { target: { value: "client" } });
    await waitFor(() => expect(calls.some((c) => c.url === "/api/partner/me/notes?scope=client")).toBe(true));
  });

  it("draws the save hint for a missing title, text or company, and not while a save is running", async () => {
    saveAnswer = never;
    draw();
    await screen.findByTestId("note-editor");
    const save = screen.getByTestId("note-save") as HTMLButtonElement;
    const hint = () => screen.queryByTestId("note-save-hint");

    /* nothing typed */
    expect(save.disabled).toBe(true);
    expect(hint()?.textContent).toBe(seedBody("notes.save_hint"));
    expect(save.nextElementSibling).toBe(hint());
    /* a title and no text */
    fireEvent.change(screen.getByTestId("note-title"), { target: { value: "A title" } });
    expect(hint()).not.toBeNull();
    /* a title and the text: nothing is missing */
    fireEvent.change(screen.getByTestId("note-body"), { target: { value: "Some text" } });
    expect(hint()).toBeNull();
    expect(save.disabled).toBe(false);
    /* about one client company, and no company chosen yet */
    fireEvent.change(screen.getByTestId("note-scope"), { target: { value: "client" } });
    expect(hint()).not.toBeNull();
    expect(save.disabled).toBe(true);
    await waitFor(() => expect((screen.getByTestId("note-scope-id") as HTMLSelectElement).options.length).toBe(2));
    fireEvent.change(screen.getByTestId("note-scope-id"), { target: { value: "co_1" } });
    expect(hint()).toBeNull();
    expect(save.disabled).toBe(false);
    /* a save that is running greys the button for another reason: no hint */
    fireEvent.click(save);
    await waitFor(() => expect(save.textContent).toBe("Saving…"));
    expect(save.disabled).toBe(true);
    expect(hint()).toBeNull();
  });

  it("draws the new words on a note that has later additions", async () => {
    notesAnswer = notes([WITH_HISTORY]);
    draw();
    const history = await screen.findByTestId("note-history-n_history");
    expect(history.firstElementChild?.textContent).toBe(seedBody("notes.added_later"));
    expect(history.firstElementChild?.className).toContain("uppercase");
    expect(screen.getByTestId("note-add-entry-input-n_history").getAttribute("placeholder")).toBe(seedBody("notes.add_to_placeholder"));
    expect(text("note-add-entry-submit-n_history")).toBe(seedBody("notes.add_to_button"));
    for (const gone of ["Added since", "Add an entry (appended, the original stays)", "Add entry"]) expect(onScreen()).not.toContain(gone);
    /* the tag of a note about the firm in general is as before */
    expect(text("note-scope-n_history")).toMatch(/^General · /);
  });

  it("draws one sentence when the list cannot be loaded", async () => {
    notesAnswer = () => json(500, { error: "boom" });
    draw();
    const line = await screen.findByTestId("notes-error");
    expect(line.textContent?.trim()).toBe(seedBody("notes.load_failed"));
    expect(screen.queryByText("No notes yet.")).toBeNull();
    expect(screen.queryByTestId("notes-empty-next")).toBeNull();
  });
});

describe("Notes · the tag of a note about a client company", () => {
  it("says no matching entry is available when the list was read and holds no row for the company", async () => {
    notesAnswer = notes([CLIENT_NOTE]);
    draw();
    await screen.findByTestId("note-n_client");
    await waitFor(() => expect(text("note-scope-n_client")).toMatch(new RegExp(`^${seedBody("notes.client_gone")} · `)));
    expect(seedBody("notes.client_gone")).toBe("Client · no matching entry available");
    expect(onScreen()).not.toContain("not on your roster");
  });

  it("keeps the loading tag while the client list is loading", async () => {
    notesAnswer = notes([CLIENT_NOTE]);
    clientsAnswer = never;
    draw();
    await screen.findByTestId("note-n_client");
    await waitFor(() => expect(calls.some((c) => c.url === "/api/partner/me/clients")).toBe(true));
    await settle();
    expect(text("note-scope-n_client")).toMatch(/^Client · … · /);
    expect(onScreen()).not.toContain(seedBody("notes.client_gone"));
  });

  it("keeps the failed-read tag when the client list cannot be read", async () => {
    notesAnswer = notes([CLIENT_NOTE]);
    clientsAnswer = () => json(500, { error: "boom" });
    draw();
    await screen.findByTestId("note-n_client");
    await waitFor(() => expect(text("note-scope-n_client")).toMatch(/^Client · name unavailable · /));
    expect(onScreen()).not.toContain(seedBody("notes.client_gone"));
  });

  it("keeps the company's name when the list holds its row", async () => {
    notesAnswer = notes([{ ...CLIENT_NOTE, scopeId: "co_1" }]);
    draw();
    await screen.findByTestId("note-n_client");
    await waitFor(() => expect(text("note-scope-n_client")).toMatch(/^Client · Acme · /));
  });
});

describe("Notes · no done message", () => {
  async function typeANote() {
    await screen.findByTestId("note-editor");
    fireEvent.change(screen.getByTestId("note-title"), { target: { value: "A title" } });
    fireEvent.change(screen.getByTestId("note-body"), { target: { value: "Some text" } });
    fireEvent.click(screen.getByTestId("note-save"));
  }
  async function addToTheNote() {
    const box = await screen.findByTestId("note-add-entry-input-n_general");
    fireEvent.change(box, { target: { value: "More text" } });
    fireEvent.click(screen.getByTestId("note-add-entry-submit-n_general"));
  }

  it("a successful save empties the form and shows no message", async () => {
    draw();
    await typeANote();
    await waitFor(() => expect((screen.getByTestId("note-title") as HTMLInputElement).value).toBe(""));
    expect((screen.getByTestId("note-body") as HTMLTextAreaElement).value).toBe("");
    await settle();
    expect(toastSpy).not.toHaveBeenCalled();
  });

  it("a failed save shows today's failure message and no other", async () => {
    saveAnswer = () => json(500, { error: "boom" });
    draw();
    await typeANote();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toMatchObject({ variant: "destructive", title: "Note save failed" });
    await settle();
    expect(toastSpy).toHaveBeenCalledTimes(1);
  });

  it("a successful addition empties the box and shows no message", async () => {
    notesAnswer = notes([GENERAL]);
    draw();
    await addToTheNote();
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH" && c.url === "/api/partner/me/notes/n_general")).toBe(true));
    await waitFor(() => expect((screen.getByTestId("note-add-entry-input-n_general") as HTMLInputElement).value).toBe(""));
    await settle();
    expect(toastSpy).not.toHaveBeenCalled();
  });

  it("a failed addition shows today's failure message and no other", async () => {
    notesAnswer = notes([GENERAL]);
    addAnswer = () => json(500, { error: "boom" });
    draw();
    await addToTheNote();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toMatchObject({ variant: "destructive", title: "Could not add entry" });
    await settle();
    expect(toastSpy).toHaveBeenCalledTimes(1);
  });
});

describe("Notes · the records", () => {
  it("requests exactly the keys it draws, and draws an approved record in place of the bundled wording", async () => {
    guidanceAnswer = editedReply;
    let seen = "";

    /* a role that can write, an empty list */
    draw();
    await screen.findByText("No notes yet.");
    await waitFor(() => expect(text("note-form-heading")).toBe(`[B:${P}notes.form_heading]`));
    seen += onScreen();
    expect(guidanceUrls.length).toBe(1);
    expect(asked(guidanceUrls[0]).audience).toBe("partner");
    expect(asked(guidanceUrls[0]).keys).toEqual(Object.keys(SHOWN).map((k) => P + k).sort());
    /* an approved record wins: its words are on the screen and the bundled ones are not */
    expect(text("notes-intro")).toBe(`[T:${P}notes.intro][B:${P}notes.intro]`);
    expect(onScreen()).not.toContain(seedBody("notes.intro"));
    expect(onScreen()).not.toContain(seedBody("notes.form_heading"));
    cleanup();

    /* a note with later additions, and a note whose company has no row in the list that was read */
    notesAnswer = notes([WITH_HISTORY, CLIENT_NOTE]);
    draw();
    await waitFor(() => expect(text("note-scope-n_client")).toContain(`[B:${P}notes.client_gone]`));
    seen += onScreen();
    cleanup();

    /* a role that cannot write */
    identityAnswer = identity("viewer");
    draw();
    await waitFor(() => expect(paragraphs("read-only-note")).toEqual([`[T:${P}common.read_only]`, `[B:${P}common.read_only]`]));
    seen += onScreen();
    cleanup();

    /* a list that cannot be loaded */
    notesAnswer = () => json(500, { error: "boom" });
    draw();
    await waitFor(() => expect(text("notes-error")?.trim()).toBe(`[B:${P}notes.load_failed]`));
    seen += onScreen();

    for (const [suffix, shown] of Object.entries(SHOWN)) {
      expect(seen, `${suffix}: body`).toContain(`[B:${P}${suffix}]`);
      if (shown === "title and body") expect(seen, `${suffix}: title`).toContain(`[T:${P}${suffix}]`);
    }
    /* no request held a key that is not one of the page's own */
    expect([...new Set(waveKeysAsked())].sort()).toEqual(Object.keys(SHOWN).map((k) => P + k).sort());
  });

  it("requests no key while the partner identity is pending", async () => {
    identityAnswer = never;
    draw();
    await settle();
    expect(screen.queryByTestId("notes-intro")).toBeNull();
    expect(waveKeysAsked()).toEqual([]);
  });

  it("requests no key after the partner identity is refused", async () => {
    identityAnswer = () => json(403, { error: "not a partner" });
    draw();
    await waitFor(() => expect(calls.some((c) => c.url === "/api/partner/me")).toBe(true));
    await settle();
    expect(screen.queryByTestId("notes-intro")).toBeNull();
    expect(waveKeysAsked()).toEqual([]);
  });
});
