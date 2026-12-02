/**
 * Release 26.98.0, wave 4 part A, item S17, Notes: "Delete note" asks first.
 *
 * A press on "Delete note" opens a window that names the note by its title, says that the note and everything
 * added to it leave the firm's list, what stays on record and whether it can be undone. Nothing is sent before
 * the red button. The window says done only for a reply that names this note with a deleted date.
 *
 * Every request is answered by a stand-in `fetch` with a real `Response`. Nothing is asked of a live server.
 * What the window's sentences say of the server is held by `server/__tests__/r98_confirm_window_server_facts.test.ts`.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { queryClient } from "@/lib/queryClient";
import { PARTNER_WAVE_E_SEED } from "@/lib/partnerCopy.waveE.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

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
const WORDS: Record<string, { title: string | null; body: string }> = { ...PARTNER_WAVE_E_SEED, ...PARTNER_WAVE_H_SEED };
const words = (suffix: string) => WORDS[P + suffix];
/** The records Notes asks for when it is opened, as before this release. */
const PAGE_KEYS = [
  "common.read_only", "notes.intro", "notes.form_heading", "notes.title_label", "notes.about_label", "notes.about_general",
  "notes.about_client", "notes.body_placeholder", "notes.save_button", "notes.save_hint", "notes.filter_all", "notes.empty_next",
  "notes.added_later", "notes.add_to_placeholder", "notes.add_to_button", "notes.client_gone", "notes.load_failed",
].map((s) => P + s).sort();
const AUDIT_LINE = "Deleting a note is recorded in the audit log.";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function note(id: string, title: string) {
  return {
    id, title, body: `Text of ${title}`, scope: "general", scopeId: null, updatedAt: id === "n_1" ? "2026-10-02T10:00:00.000Z" : "2026-10-01T10:00:00.000Z",
    authorUserId: "u_writer", entries: [{ seq: 1, body: `Text of ${title}`, authorUserId: "u_writer", createdAt: "2026-10-01T10:00:00.000Z" }],
  };
}

let subRole = "managing_partner";
let notes = [note("n_1", "Diligence call"), note("n_2", "Fee terms")];
let deleteAnswer: (id: string) => Response | Promise<Response>;
let calls: Array<{ url: string; method: string }> = [];

beforeEach(() => {
  toastSpy.mockReset();
  queryClient.clear();
  calls = [];
  subRole = "managing_partner";
  notes = [note("n_1", "Diligence call"), note("n_2", "Fee terms")];
  /* The server's answer to a delete: the note with its deleted date; the list then leaves the note out. */
  deleteAnswer = (id) => {
    const n = notes.find((x) => x.id === id);
    notes = notes.filter((x) => x.id !== id);
    return json(200, { ok: true, note: { ...n, deletedAt: "2026-11-30T10:00:00.000Z", deletedBy: "u_r98" } });
  };
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET");
    calls.push({ url: u, method });
    if (u.includes("/api/guidance")) return json(200, { ok: true, records: {}, missing: [] });
    if (u === "/api/partner/me") {
      return json(200, { partnerId: "p_r98", tier: "builder", subRole, status: "active", identity: { userId: "u_r98", email: "pat@example.com", name: "Pat" } });
    }
    if (u.startsWith("/api/partner/me/notes/") && method === "DELETE") return deleteAnswer(u.slice("/api/partner/me/notes/".length));
    if (u.startsWith("/api/partner/me/notes") && method === "GET") return json(200, { notes });
    if (u === "/api/partner/me/clients") return json(200, { clients: [] });
    return json(404, { error: "not stubbed" });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  queryClient.clear();
});

function draw() {
  return render(<QueryClientProvider client={queryClient}><PartnerNotes /></QueryClientProvider>);
}
const deletes = () => calls.filter((c) => c.method === "DELETE").map((c) => c.url);
const guidanceCalls = () => calls.filter((c) => c.url.includes("/api/guidance"));
const keysOf = (url: string) => (new URL(url, "http://localhost").searchParams.get("keys") ?? "").split(",").filter(Boolean);
const listReads = () => calls.filter((c) => c.method === "GET" && c.url.startsWith("/api/partner/me/notes")).length;
const windowOpen = () => screen.queryByTestId("notes-delete-dialog") !== null;
const text = (id: string) => screen.getByTestId(id).textContent;
const allWords = () => `${document.body.textContent ?? ""} ${JSON.stringify(toastSpy.mock.calls)}`;

async function openWindow(id = "n_1") {
  fireEvent.click(await screen.findByTestId(`note-delete-${id}`));
  await screen.findByTestId("notes-delete-dialog");
}
async function confirmOnce() {
  await openWindow();
  fireEvent.click(screen.getByTestId("notes-delete-confirm"));
  await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
  return toastSpy.mock.calls[0][0] as { variant?: string; title: string; description: unknown };
}
function again() {
  cleanup();
  toastSpy.mockReset();
  queryClient.clear();
}

describe("Notes: the window that asks before a note is deleted", () => {
  it("opening Notes sends one request for stored lines, with the keys it asked for before, and no window is drawn", async () => {
    draw();
    await screen.findByTestId("note-delete-n_1");
    await waitFor(() => expect(guidanceCalls().length).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(guidanceCalls().length).toBe(1);
    expect(keysOf(guidanceCalls()[0].url)).toEqual(PAGE_KEYS);
    expect(windowOpen()).toBe(false);
  });

  it("a press on \"Delete note\" sends no DELETE and opens the window, which names the note by its title", async () => {
    draw();
    await openWindow("n_2");
    expect(deletes()).toEqual([]);
    expect(text("notes-delete-which")).toBe("Fee terms");
    expect(text("notes-delete-does")).toBe(words("remove.note.dialog").body);
    expect(text("notes-delete-stays")).toBe(words("remove.note.stays").body);
    expect(text("notes-delete-undo")).toBe(words("remove.note.undo").body);
    expect(screen.getByTestId("notes-delete-dialog").textContent).toContain("Delete this note?");
    expect(text("notes-delete-confirm")).toBe("Delete note");
    expect(text("notes-delete-cancel")).toBe("Keep it");
    /* The window's lines are asked for on this first press: its own five, and the line that says who may delete. */
    const asked = () => guidanceCalls().slice(1).flatMap((c) => keysOf(c.url));
    await waitFor(() => expect(asked()).toContain(`${P}remove.note.not_author`));
    for (const s of ["dialog", "stays", "undo", "button", "done"]) expect(asked(), s).toContain(`${P}remove.note.${s}`);
  });

  it("no test id of the window begins with note-, so the list of notes is still found by that beginning", async () => {
    draw();
    await openWindow();
    const ids = Array.from(document.querySelectorAll("[data-testid]")).map((el) => el.getAttribute("data-testid") ?? "");
    const ofWindow = ids.filter((id) => id.startsWith("notes-delete"));
    expect(ofWindow.sort()).toEqual(["notes-delete-cancel", "notes-delete-confirm", "notes-delete-dialog", "notes-delete-does", "notes-delete-stays", "notes-delete-undo", "notes-delete-which"]);
    const inWindow = Array.from(screen.getByTestId("notes-delete-dialog").querySelectorAll("[data-testid]")).map((el) => el.getAttribute("data-testid") ?? "");
    expect(inWindow.filter((id) => id.startsWith("note-"))).toEqual([]);
    expect(screen.getByTestId("notes-delete-dialog").getAttribute("data-testid")?.startsWith("note-")).toBe(false);
  });

  it("\"Keep it\" closes the window and no DELETE was sent", async () => {
    draw();
    await openWindow();
    const reads = listReads();
    fireEvent.click(screen.getByTestId("notes-delete-cancel"));
    await waitFor(() => expect(windowOpen()).toBe(false));
    expect(deletes()).toEqual([]);
    expect(toastSpy).not.toHaveBeenCalled();
    expect(listReads()).toBe(reads);
    expect(screen.getByTestId("note-n_1")).toBeTruthy();
  });

  it("the red button sends one DELETE; a reply with this note and a deleted date gives \"Note deleted\" and the note leaves the list", async () => {
    draw();
    const message = await confirmOnce();
    expect(deletes()).toEqual(["/api/partner/me/notes/n_1"]);
    expect(message).toEqual({ title: "Note deleted", description: words("remove.note.done").body });
    await waitFor(() => expect(windowOpen()).toBe(false));
    await waitFor(() => expect(screen.queryByTestId("note-n_1")).toBeNull());
    expect(screen.getByTestId("note-n_2")).toBeTruthy();
    expect(screen.queryByText("Diligence call")).toBeNull();
  });

  it("a reply of { ok: true } alone, for another note or without a deleted date, gives \"We couldn't confirm the change\"", async () => {
    for (const reply of [
      { ok: true },
      { ok: true, note: { id: "n_2", deletedAt: "2026-11-30T10:00:00.000Z" } },
      { ok: true, note: { id: "n_1", deletedAt: null } },
      { ok: true, note: { id: "n_1", deletedAt: "" } },
      { note: { id: "n_1", deletedAt: "2026-11-30T10:00:00.000Z" } },
    ]) {
      deleteAnswer = () => json(200, reply);
      draw();
      const message = await confirmOnce();
      expect(message, JSON.stringify(reply)).toEqual({ title: "We couldn't confirm the change", description: words("remove.unconfirmed").body });
      await waitFor(() => expect(windowOpen()).toBe(false));
      expect(allWords()).not.toContain("Note deleted");
      again();
    }
  });

  it("404 for a person who did not write the note gives \"Not done\" with the line that says who may delete", async () => {
    subRole = "associate";
    deleteAnswer = () => json(404, { error: "NOTE_NOT_AUTHOR" });
    draw();
    const message = await confirmOnce();
    expect(message).toEqual({ title: "Not done", description: "Only the person who wrote a note, or a managing partner, can delete it. Nothing was changed." });
    expect(message.description).toBe(words("remove.note.not_author").body);
    await waitFor(() => expect(windowOpen()).toBe(false));
    expect(screen.getByTestId("note-n_1")).toBeTruthy();
  });

  it("404 for a note that is gone, and 404 for a note already deleted, each give \"Already ended\"", async () => {
    for (const code of ["NOTE_NOT_FOUND", "NOTE_TOMBSTONED"]) {
      deleteAnswer = () => json(404, { error: code });
      draw();
      const message = await confirmOnce();
      expect(message, code).toEqual({ title: "Already ended", description: words("remove.already_ended").body });
      await waitFor(() => expect(windowOpen()).toBe(false));
      again();
    }
  });

  it("503 for a delete that could not be saved gives \"Not saved\", and the window stays open", async () => {
    deleteAnswer = () => json(503, { error: "WRITE_NOT_DURABLE" });
    draw();
    const message = await confirmOnce();
    expect(message).toEqual({ variant: "destructive", title: "Not saved", description: words("remove.not_saved").body });
    expect(windowOpen()).toBe(true);
    expect(screen.getByTestId("note-n_1")).toBeTruthy();
  });

  it("403 for the role gives the role line, in red, and the window stays open", async () => {
    deleteAnswer = () => json(403, { error: "PARTNER_SUB_ROLE_INSUFFICIENT", details: { current: "bd", allowed: ["managing_partner", "associate"] } });
    draw();
    const message = await confirmOnce();
    expect(message).toEqual({ variant: "destructive", title: "Not allowed for your role", description: words("remove.role_refused").body });
    expect(windowOpen()).toBe(true);
    expect((screen.getByTestId("notes-delete-confirm") as HTMLButtonElement).disabled).toBe(false);
  });

  it("the message \"Note delete failed\" is never shown, whatever the server answers", async () => {
    const replies: Array<() => Response | Promise<Response>> = [
      () => json(500, { error: "NOTE_DELETE_FAILED", message: "SqliteError: database is locked" }),
      () => json(404, { error: "NOTE_NOT_AUTHOR" }),
      () => json(404, { error: "NOTE_TOMBSTONED" }),
      () => json(503, { error: "WRITE_NOT_DURABLE" }),
      () => Promise.reject(new TypeError("Failed to fetch")),
    ];
    for (const reply of replies) {
      deleteAnswer = reply;
      draw();
      await confirmOnce();
      await new Promise((r) => setTimeout(r, 20));
      expect(toastSpy).toHaveBeenCalledTimes(1);
      expect(allWords()).not.toContain("Note delete failed");
      expect(allWords()).not.toContain("SqliteError");
      again();
    }
  });

  it("the line that says a delete is recorded is still under the button, for a managing partner and an associate; a business developer, an analyst and a viewer see neither", async () => {
    for (const role of ["managing_partner", "associate"]) {
      subRole = role;
      draw();
      const button = await screen.findByTestId("note-delete-n_1");
      expect(button.textContent).toBe("Delete note");
      expect(button.nextElementSibling?.textContent).toBe(AUDIT_LINE);
      again();
    }
    for (const role of ["bd", "analyst", "viewer"]) {
      subRole = role;
      draw();
      await screen.findByTestId("note-n_1");
      expect(screen.queryByTestId("note-delete-n_1")).toBeNull();
      expect(document.body.textContent ?? "").not.toContain(AUDIT_LINE);
      again();
    }
  });

  it("a second press on the red button while the first request runs sends nothing", async () => {
    let answer: (r: Response) => void = () => undefined;
    deleteAnswer = () => new Promise<Response>((resolve) => { answer = resolve; });
    draw();
    await openWindow();
    const red = screen.getByTestId("notes-delete-confirm") as HTMLButtonElement;
    fireEvent.click(red);
    await waitFor(() => expect(deletes().length).toBe(1));
    await waitFor(() => expect(red.disabled).toBe(true));
    fireEvent.click(red);
    await new Promise((r) => setTimeout(r, 20));
    expect(deletes()).toEqual(["/api/partner/me/notes/n_1"]);
    answer(json(200, { ok: true, note: { id: "n_1", deletedAt: "2026-11-30T10:00:00.000Z" } }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0].title).toBe("Note deleted");
  });
});
