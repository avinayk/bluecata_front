/**
 * Release 26.96.0 · the Tasks screen: its opening lines, plain words, the read-only line and the two done messages.
 *
 * Every request goes through the real `apiRequest`, with `fetch` answering a real `Response`. Nothing is asked of a
 * live server.
 *
 *   • the opening lines are the first thing in the screen, and the read-only line sits directly under them for the
 *     roles that cannot write (business development, analyst, viewer) and for no other role
 *   • the title box's placeholder, a visible label directly before the date box and the button read from the
 *     records; the date box keeps its name for screen readers
 *   • with no task: today's empty sentence for the roles that can add, the read-only one for the others, never both
 *   • "Task added" and "Task updated" are shown exactly once when the reply holds `task.id`; never when the reply
 *     succeeds without it or holds it as `null`; a failure shows today's failure message and nothing else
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
    useLocation: () => ["/collective/partner/tasks", vi.fn()],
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

import PartnerTasks from "../PartnerTasks";

const P = "partner.workspace.";
const seedTitle = (k: string) => PARTNER_WAVE_F_SEED[P + k].title as string;
const seedBody = (k: string) => PARTNER_WAVE_F_SEED[P + k].body;

/** The records this page reads, and what it shows of each (section 6.5, rows 50 and 69 to 76). */
const SHOWN: Record<string, "title and body" | "body"> = {
  "common.read_only": "title and body",
  "tasks.intro": "title and body",
  "tasks.title_placeholder": "body",
  "tasks.due_label": "body",
  "tasks.add_button": "body",
  "tasks.empty_read_only": "title and body",
  "tasks.added_done": "title and body",
  "tasks.changed_done": "title and body",
  "tasks.load_failed": "body",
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
let tasksAnswer: Answer;
let addAnswer: Answer;
let changeAnswer: Answer;
let guidanceUrls: string[] = [];
let calls: Array<{ url: string; method: string; body: unknown }> = [];

const identity = (subRole: string) => () =>
  json(200, { partnerId: "p_ux96", tier: "builder", subRole, status: "active", identity: { userId: "u_ux96", email: "pat@example.com", name: "Pat" } });
const ONE_TASK = [{ id: "t_1", title: "Call the founder", status: "open", dueDate: null, assignedToUserId: null }];
const ROLES = ["managing_partner", "associate", "bd", "analyst", "viewer"] as const;
const WRITERS = ["managing_partner", "associate"];
const DONE_TITLES = [seedTitle("tasks.added_done"), seedTitle("tasks.changed_done")];

beforeEach(() => {
  toastSpy.mockReset();
  guidanceUrls = [];
  calls = [];
  guidanceAnswer = () => json(200, { ok: true, records: {}, missing: [] });
  identityAnswer = identity("managing_partner");
  tasksAnswer = () => json(200, { tasks: [] });
  addAnswer = () => json(201, { task: { id: "t_new" } });
  changeAnswer = () => json(200, { task: { id: "t_1" } });
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET");
    calls.push({ url: u, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (u.includes("/api/guidance")) { guidanceUrls.push(u); return guidanceAnswer(u); }
    if (u.includes("/api/partner/me/agreement")) return json(200, { signedCurrent: true, canSign: false, state: "current" });
    if (u.startsWith("/api/partner/me/tasks")) return method === "POST" ? addAnswer() : method === "PATCH" ? changeAnswer() : tasksAnswer();
    if (u === "/api/partner/me/team") return json(200, { members: [] });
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
  return render(<QueryClientProvider client={qc}><PartnerTasks /></QueryClientProvider>);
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

async function addATask() {
  const box = await screen.findByTestId("partner-tasks-new-input");
  fireEvent.change(box, { target: { value: "Send the deck" } });
  fireEvent.click(screen.getByTestId("partner-tasks-new-button"));
  await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/partner/me/tasks")).toBe(true));
}
async function changeTheStatus() {
  const status = await screen.findByTestId("partner-task-status-t_1");
  fireEvent.change(status, { target: { value: "done" } });
  await waitFor(() => expect(calls.some((c) => c.method === "PATCH" && c.url === "/api/partner/me/tasks/t_1")).toBe(true));
}

describe("Tasks · the opening lines, the read-only line and the empty sentence, once per role", () => {
  for (const subRole of ROLES) {
    it(`${subRole}: opening lines first; the read-only line exactly when the add row is not drawn`, async () => {
      identityAnswer = identity(subRole);
      draw();
      const empty = await screen.findByTestId("partner-empty-state");
      const shell = screen.getByTestId("shell");
      const intro = screen.getByTestId("tasks-intro");
      expect(shell.firstElementChild).toBe(intro);
      expect(intro.textContent).toBe(seedTitle("tasks.intro") + seedBody("tasks.intro"));

      const canWrite = WRITERS.includes(subRole);
      expect(screen.queryByTestId("partner-tasks-new-input") !== null).toBe(canWrite);
      expect(screen.queryByTestId("partner-tasks-new-button") !== null).toBe(canWrite);
      expect(screen.queryByTestId("read-only-note") !== null).toBe(!canWrite);
      if (!canWrite) {
        const note = screen.getByTestId("read-only-note");
        expect(intro.nextElementSibling).toBe(note);
        expect(paragraphs("read-only-note")).toEqual([seedTitle("common.read_only"), seedBody("common.read_only")]);
      }
      /* one empty element, with the words for this role */
      expect(screen.getAllByTestId("partner-empty-state").length).toBe(1);
      expect(empty.textContent).toBe(
        canWrite
          ? "No tasks yet" + "Add a task to begin tracking your work."
          : seedTitle("tasks.empty_read_only") + seedBody("tasks.empty_read_only"),
      );
      /* the three view buttons are there for every role */
      for (const v of ["list", "board", "calendar"]) expect(screen.getByTestId(`partner-tasks-view-${v}`)).toBeTruthy();
    });
  }
});

describe("Tasks · labels and plain words", () => {
  it("draws the placeholder, a visible label directly before the date box, and the button from the records", async () => {
    draw();
    const box = await screen.findByTestId("partner-tasks-new-input");
    expect(box.getAttribute("placeholder")).toBe(seedBody("tasks.title_placeholder"));
    const due = screen.getByTestId("partner-tasks-new-due");
    const label = screen.getByTestId("partner-tasks-new-due-label");
    expect(due.previousElementSibling).toBe(label);
    expect(label.previousElementSibling).toBe(box);
    expect(label.textContent).toBe(seedBody("tasks.due_label"));
    expect(due.getAttribute("aria-label")).toBe("Due date");
    expect(due.getAttribute("type")).toBe("date");
    const button = screen.getByTestId("partner-tasks-new-button");
    expect(due.nextElementSibling).toBe(button);
    expect(button.textContent).toBe(seedBody("tasks.add_button"));
    for (const gone of ["New task title…", "Add Task"]) expect(onScreen()).not.toContain(gone);
  });

  it("keeps a task's stored status in plain words, and the Board's headings as they were", async () => {
    tasksAnswer = () => json(200, { tasks: [{ ...ONE_TASK[0], status: "in_progress" }] });
    draw();
    const row = await screen.findByTestId("partner-task-t_1");
    expect(row.textContent).toContain("In progress");
    fireEvent.click(screen.getByTestId("partner-tasks-view-board"));
    const board = await screen.findByTestId("partner-tasks-board");
    expect(Array.from(board.children).map((c) => c.firstElementChild?.textContent)).toEqual(["open", "in progress", "done"]);
  });

  it("draws one sentence when the list cannot be loaded", async () => {
    tasksAnswer = () => json(500, { error: "boom" });
    draw();
    const line = await screen.findByTestId("tasks-error");
    expect(line.textContent?.trim()).toBe(seedBody("tasks.load_failed"));
    expect(screen.queryByTestId("partner-empty-state")).toBeNull();
  });
});

describe("Tasks · the done message for adding a task", () => {
  it("is shown exactly once when the reply holds task.id", async () => {
    draw();
    await addATask();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toEqual({ title: seedTitle("tasks.added_done"), description: seedBody("tasks.added_done") });
    /* what the handler did before is still done: the box is emptied */
    await waitFor(() => expect((screen.getByTestId("partner-tasks-new-input") as HTMLInputElement).value).toBe(""));
    await settle();
    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({ title: "Send the deck", dueDate: null });
  });

  for (const [what, reply] of [
    ["has no task", { ok: true }],
    ["holds task as null", { task: null }],
    ["holds a task with no id", { task: { title: "Send the deck" } }],
    ["holds task.id as null", { task: { id: null } }],
  ] as const) {
    it(`is not shown when the reply succeeds and ${what}; the box is still emptied`, async () => {
      addAnswer = () => json(201, reply);
      draw();
      await addATask();
      await waitFor(() => expect((screen.getByTestId("partner-tasks-new-input") as HTMLInputElement).value).toBe(""));
      await settle();
      expect(toastSpy).not.toHaveBeenCalled();
    });
  }

  it("is not shown on a failure, which shows today's failure message only", async () => {
    addAnswer = () => json(500, { error: "boom" });
    draw();
    await addATask();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toMatchObject({ variant: "destructive", title: "Could not create task" });
    await settle();
    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(doneMessages()).toEqual([]);
    /* a failure leaves what was typed */
    expect((screen.getByTestId("partner-tasks-new-input") as HTMLInputElement).value).toBe("Send the deck");
  });
});

describe("Tasks · the done message for changing a task", () => {
  beforeEach(() => { tasksAnswer = () => json(200, { tasks: ONE_TASK }); });

  it("is shown exactly once when the reply holds task.id", async () => {
    draw();
    await changeTheStatus();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toEqual({ title: seedTitle("tasks.changed_done"), description: seedBody("tasks.changed_done") });
    await settle();
    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(calls.find((c) => c.method === "PATCH")!.body).toEqual({ status: "done" });
  });

  for (const [what, reply] of [
    ["has no task", { ok: true }],
    ["holds task as null", { task: null }],
    ["holds task.id as null", { task: { id: null } }],
  ] as const) {
    it(`is not shown when the reply succeeds and ${what}; the list is still read again`, async () => {
      changeAnswer = () => json(200, reply);
      draw();
      await changeTheStatus();
      await waitFor(() => expect(calls.filter((c) => c.method === "GET" && c.url === "/api/partner/me/tasks").length).toBe(2));
      await settle();
      expect(toastSpy).not.toHaveBeenCalled();
    });
  }

  it("is not shown on a failure, which shows today's failure message only", async () => {
    changeAnswer = () => json(500, { error: "boom" });
    draw();
    await changeTheStatus();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toMatchObject({ variant: "destructive", title: "Could not update task" });
    await settle();
    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(doneMessages()).toEqual([]);
  });

  it("deleting a task shows no done message", async () => {
    vi.stubGlobal("confirm", () => true);
    draw();
    fireEvent.click(await screen.findByTestId("partner-task-delete-t_1"));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE")).toBe(true));
    await settle();
    expect(toastSpy.mock.calls.map((c) => (c[0] as { title?: string }).title).filter((t) => DONE_TITLES.includes(String(t)))).toEqual([]);
  });
});

describe("Tasks · the records", () => {
  it("requests exactly the keys it draws, and draws an approved record in place of the bundled wording", async () => {
    guidanceAnswer = editedReply;
    let seen = "";

    /* a role that can add: the add row, then a task added */
    draw();
    await waitFor(() => expect(text("tasks-intro")).toBe(`[T:${P}tasks.intro][B:${P}tasks.intro]`));
    expect(guidanceUrls.length).toBe(1);
    expect(asked(guidanceUrls[0]).audience).toBe("partner");
    expect(asked(guidanceUrls[0]).keys).toEqual(Object.keys(SHOWN).map((k) => P + k).sort());
    /* an approved record wins: its words are on the screen and the bundled ones are not */
    expect(onScreen()).not.toContain(seedBody("tasks.intro"));
    expect(text("partner-tasks-new-button")).toBe(`[B:${P}tasks.add_button]`);
    await addATask();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0]).toEqual({ title: `[T:${P}tasks.added_done]`, description: `[B:${P}tasks.added_done]` });
    seen += onScreen();
    cleanup();

    /* a task changed */
    tasksAnswer = () => json(200, { tasks: ONE_TASK });
    draw();
    await changeTheStatus();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(2));
    seen += onScreen();
    cleanup();

    /* a role that cannot add, with no task */
    tasksAnswer = () => json(200, { tasks: [] });
    identityAnswer = identity("viewer");
    draw();
    await waitFor(() => expect(text("partner-empty-state")).toBe(`[T:${P}tasks.empty_read_only][B:${P}tasks.empty_read_only]`));
    expect(paragraphs("read-only-note")).toEqual([`[T:${P}common.read_only]`, `[B:${P}common.read_only]`]);
    seen += onScreen();
    cleanup();

    /* a list that cannot be loaded */
    tasksAnswer = () => json(500, { error: "boom" });
    draw();
    await waitFor(() => expect(text("tasks-error")?.trim()).toBe(`[B:${P}tasks.load_failed]`));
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
    expect(screen.queryByTestId("tasks-intro")).toBeNull();
    expect(waveKeysAsked()).toEqual([]);
  });

  it("requests no key after the partner identity is refused", async () => {
    identityAnswer = () => json(403, { error: "not a partner" });
    draw();
    await waitFor(() => expect(calls.some((c) => c.url === "/api/partner/me")).toBe(true));
    await settle();
    expect(screen.queryByTestId("tasks-intro")).toBeNull();
    expect(waveKeysAsked()).toEqual([]);
  });
});
