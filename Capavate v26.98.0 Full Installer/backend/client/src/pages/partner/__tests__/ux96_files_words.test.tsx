/**
 * Release 26.96.0 · the Files screen: its opening lines, "Add file", who is shown the add row, and the done message.
 *
 * Every request is answered by a stubbed `fetch` with a real `Response`. Nothing is asked of a live server.
 *
 *   • the page is drawn once for each of the five access levels: the add row (the file picker, the name box, the
 *     button and its hint) is there for managing partners and associates only, which are the two roles the server
 *     accepts a new file from; the read-only line is there exactly when the add row is not; with no file, the
 *     sentence is the one for the role
 *   • View stays for every role; Delete is there for managing partners and, since release 26.98.0, for associates
 *   • the name box, the button and the hint read from the records; the hint goes once a file is chosen
 *   • "File added" is shown exactly once when the reply holds `file.id`; never when the reply succeeds without it
 *     or holds it as `null`; a failure shows today's failure message and nothing else
 *   • one sentence when the list cannot be loaded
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
    useLocation: () => ["/collective/partner/files", vi.fn()],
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

import PartnerFiles from "../PartnerFiles";

const P = "partner.workspace.";
const seedTitle = (k: string) => PARTNER_WAVE_F_SEED[P + k].title as string;
const seedBody = (k: string) => PARTNER_WAVE_F_SEED[P + k].body;

/** The records this page reads, and what it shows of each (section 6.5, rows 50 and 82 to 89). */
const SHOWN: Record<string, "title and body" | "body"> = {
  "common.read_only": "title and body",
  "files.intro": "title and body",
  "files.add_button": "body",
  "files.name_placeholder": "body",
  "files.choose_hint": "body",
  "files.empty": "title and body",
  "files.empty_read_only": "title and body",
  "files.added_done": "title and body",
  "files.load_failed": "body",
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
let guidanceAnswer: (url: string) => Response | Promise<Response>;
let identityAnswer: Answer;
let filesAnswer: Answer;
let addAnswer: Answer;
let guidanceUrls: string[] = [];
let calls: Array<{ url: string; method: string; body: unknown }> = [];

const identity = (subRole: string) => () =>
  json(200, { partnerId: "p_ux96", tier: "builder", subRole, status: "active", identity: { userId: "u_ux96", email: "pat@example.com", name: "Pat" } });
const ONE_FILE = [{ id: "f_1", fileName: "deck.pdf", mimeType: "application/pdf", sizeBytes: 200, uploadedAt: "2026-10-01T00:00:00Z", hasBytes: true }];
const ROLES = ["managing_partner", "associate", "bd", "analyst", "viewer"] as const;
/** The roles the add route accepts: `assertSubRole("managing_partner", "associate")`, server/partnerTasksFilesRoutes.ts. */
const SERVER_ACCEPTS = ["managing_partner", "associate"];
const ADD_ROW = ["partner-files-file-input", "partner-files-name-input", "partner-files-register", "partner-files-pick-hint"];

beforeEach(() => {
  toastSpy.mockReset();
  guidanceUrls = [];
  calls = [];
  guidanceAnswer = () => json(200, { ok: true, records: {}, missing: [] });
  identityAnswer = identity("managing_partner");
  filesAnswer = () => json(200, { files: [] });
  addAnswer = () => json(201, { file: { id: "f_new" } });
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET");
    calls.push({ url: u, method, body: init?.body });
    if (u.includes("/api/guidance")) { guidanceUrls.push(u); return guidanceAnswer(u); }
    if (u.includes("/api/partner/me/agreement")) return json(200, { signedCurrent: true, canSign: false, state: "current" });
    if (u.startsWith("/api/partner/me/files")) return method === "POST" ? addAnswer() : filesAnswer();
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
  return render(<QueryClientProvider client={qc}><PartnerFiles /></QueryClientProvider>);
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
const doneMessages = () => toastSpy.mock.calls.map((c) => c[0] as { title?: string; description?: string; variant?: string }).filter((m) => m.variant !== "destructive");

async function chooseAFile() {
  const picker = await screen.findByTestId("partner-files-file-input");
  fireEvent.change(picker, { target: { files: [new File(["bytes"], "deck.pdf", { type: "application/pdf" })] } });
  await waitFor(() => expect((screen.getByTestId("partner-files-name-input") as HTMLInputElement).value).toBe("deck.pdf"));
}
async function addAFile() {
  await chooseAFile();
  fireEvent.click(screen.getByTestId("partner-files-register"));
  await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/partner/me/files")).toBe(true));
}

describe("Files · once for each of the five access levels", () => {
  for (const subRole of ROLES) {
    const canAdd = SERVER_ACCEPTS.includes(subRole);

    it(`${subRole}, no file: the add row is ${canAdd ? "drawn" : "not drawn"}; the read-only line and the empty sentence follow it`, async () => {
      identityAnswer = identity(subRole);
      draw();
      const empty = await screen.findByTestId("partner-empty-state");
      const shell = screen.getByTestId("shell");
      const intro = screen.getByTestId("files-intro");
      expect(shell.firstElementChild).toBe(intro);
      expect(intro.textContent).toBe(seedTitle("files.intro") + seedBody("files.intro"));

      for (const id of ADD_ROW) expect(screen.queryByTestId(id) !== null, id).toBe(canAdd);
      /* the read-only line is there exactly when the add row is not */
      expect(screen.queryByTestId("read-only-note") !== null).toBe(!canAdd);
      if (!canAdd) {
        const note = screen.getByTestId("read-only-note");
        expect(intro.nextElementSibling).toBe(note);
        expect(paragraphs("read-only-note")).toEqual([seedTitle("common.read_only"), seedBody("common.read_only")]);
      }
      /* one empty element: `files.empty` exactly when the add row is there, `files.empty_read_only` otherwise */
      expect(screen.getAllByTestId("partner-empty-state").length).toBe(1);
      expect(empty.textContent).toBe(
        canAdd
          ? seedTitle("files.empty") + seedBody("files.empty")
          : seedTitle("files.empty_read_only") + seedBody("files.empty_read_only"),
      );
      expect(seedBody("files.empty")).not.toBe(seedBody("files.empty_read_only"));
    });

    it(`${subRole}, one file: View is there; Delete for a managing partner and an associate`, async () => {
      identityAnswer = identity(subRole);
      filesAnswer = () => json(200, { files: ONE_FILE });
      draw();
      const view = (await screen.findByTestId("file-view-f_1")) as HTMLButtonElement;
      expect(view.disabled).toBe(false);
      expect(screen.queryByTestId("file-delete-f_1") !== null).toBe(subRole === "managing_partner" || subRole === "associate");
      expect(screen.queryByTestId("partner-files-register") !== null).toBe(canAdd);
      expect(screen.queryByTestId("read-only-note") !== null).toBe(!canAdd);
      expect(screen.queryByTestId("partner-empty-state")).toBeNull();
    });
  }
});

describe("Files · \"Add file\"", () => {
  it("draws the name box, the button and the hint from the records; the hint goes once a file is chosen", async () => {
    draw();
    const nameBox = await screen.findByTestId("partner-files-name-input");
    expect(nameBox.getAttribute("placeholder")).toBe(seedBody("files.name_placeholder"));
    const button = screen.getByTestId("partner-files-register") as HTMLButtonElement;
    expect(button.textContent).toBe(seedBody("files.add_button"));
    expect(button.disabled).toBe(true);
    expect(text("partner-files-pick-hint")?.trim()).toBe(seedBody("files.choose_hint"));
    for (const gone of ["Register", "Choose a file — a name on its own is not stored."]) expect(onScreen()).not.toContain(gone);

    await chooseAFile();
    expect(screen.queryByTestId("partner-files-pick-hint")).toBeNull();
    expect(button.disabled).toBe(false);
  });

  it("draws one sentence when the list cannot be loaded", async () => {
    filesAnswer = () => json(500, { error: "boom" });
    draw();
    const line = await screen.findByTestId("files-error");
    expect(line.textContent?.trim()).toBe(seedBody("files.load_failed"));
    expect(screen.queryByTestId("partner-empty-state")).toBeNull();
  });
});

describe("Files · the done message for adding a file", () => {
  it("is shown exactly once when the reply holds file.id", async () => {
    draw();
    await addAFile();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toEqual({ title: seedTitle("files.added_done"), description: seedBody("files.added_done") });
    /* what the handler did before is still done: the name box is emptied and the hint is back */
    await waitFor(() => expect((screen.getByTestId("partner-files-name-input") as HTMLInputElement).value).toBe(""));
    expect(screen.getByTestId("partner-files-pick-hint")).toBeTruthy();
    await settle();
    expect(toastSpy).toHaveBeenCalledTimes(1);
    /* the bytes and the name are what is sent, to the whole firm, as before */
    const sent = calls.find((c) => c.method === "POST")!.body as FormData;
    expect((sent.get("file") as File).name).toBe("deck.pdf");
    expect(sent.get("scope")).toBe("team");
    expect(sent.get("fileName")).toBe("deck.pdf");
  });

  for (const [what, reply] of [
    ["has no file", { ok: true }],
    ["holds file as null", { file: null }],
    ["holds a file with no id", { file: { fileName: "deck.pdf" } }],
    ["holds file.id as null", { file: { id: null } }],
  ] as const) {
    it(`is not shown when the reply succeeds and ${what}; the name box is still emptied`, async () => {
      addAnswer = () => json(201, reply);
      draw();
      await addAFile();
      await waitFor(() => expect((screen.getByTestId("partner-files-name-input") as HTMLInputElement).value).toBe(""));
      await settle();
      expect(toastSpy).not.toHaveBeenCalled();
    });
  }

  it("is not shown when the server refuses, which shows today's failure message only", async () => {
    addAnswer = () => json(403, { error: "PARTNER_SUB_ROLE_INSUFFICIENT" });
    draw();
    await addAFile();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toMatchObject({ variant: "destructive", title: "File upload failed" });
    await settle();
    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(doneMessages()).toEqual([]);
  });

  it("is not shown for a name with no file, which sends nothing and shows today's failure message only", async () => {
    draw();
    const nameBox = await screen.findByTestId("partner-files-name-input");
    fireEvent.change(nameBox, { target: { value: "only a name" } });
    fireEvent.click(screen.getByTestId("partner-files-register"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toMatchObject({ variant: "destructive", title: "File upload failed" });
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    expect(doneMessages()).toEqual([]);
  });
});

describe("Files · the records", () => {
  it("requests exactly the keys it draws, and draws an approved record in place of the bundled wording", async () => {
    guidanceAnswer = editedReply;
    let seen = "";

    /* a role that can add, with no file; then a file added */
    draw();
    await waitFor(() => expect(text("files-intro")).toBe(`[T:${P}files.intro][B:${P}files.intro]`));
    expect(guidanceUrls.length).toBe(1);
    expect(asked(guidanceUrls[0]).audience).toBe("partner");
    expect(asked(guidanceUrls[0]).keys).toEqual(Object.keys(SHOWN).map((k) => P + k).sort());
    /* an approved record wins: its words are on the screen and the bundled ones are not */
    expect(onScreen()).not.toContain(seedBody("files.intro"));
    expect(text("partner-files-register")).toBe(`[B:${P}files.add_button]`);
    await waitFor(() => expect(text("partner-empty-state")).toBe(`[T:${P}files.empty][B:${P}files.empty]`));
    seen += onScreen();
    await addAFile();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toEqual({ title: `[T:${P}files.added_done]`, description: `[B:${P}files.added_done]` });
    seen += onScreen();
    cleanup();

    /* a role that cannot add, with no file */
    identityAnswer = identity("analyst");
    draw();
    await waitFor(() => expect(text("partner-empty-state")).toBe(`[T:${P}files.empty_read_only][B:${P}files.empty_read_only]`));
    expect(paragraphs("read-only-note")).toEqual([`[T:${P}common.read_only]`, `[B:${P}common.read_only]`]);
    seen += onScreen();
    cleanup();

    /* a list that cannot be loaded */
    filesAnswer = () => json(500, { error: "boom" });
    draw();
    await waitFor(() => expect(text("files-error")?.trim()).toBe(`[B:${P}files.load_failed]`));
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
    expect(screen.queryByTestId("files-intro")).toBeNull();
    expect(waveKeysAsked()).toEqual([]);
  });

  it("requests no key after the partner identity is refused", async () => {
    identityAnswer = () => json(403, { error: "not a partner" });
    draw();
    await waitFor(() => expect(calls.some((c) => c.url === "/api/partner/me")).toBe(true));
    await settle();
    expect(screen.queryByTestId("files-intro")).toBeNull();
    expect(waveKeysAsked()).toEqual([]);
  });
});
