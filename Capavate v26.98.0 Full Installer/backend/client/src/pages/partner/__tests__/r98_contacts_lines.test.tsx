/**
 * Release 26.98.0, wave 4 part A, item S12: Contacts reads its opening block, its read-only note, its load-failed
 * sentence and its three success messages from the guidance records, and its table can be moved sideways on a
 * phone.
 *
 * What a person sees is the same words as before for the three messages. Adding a contact shows no message, as
 * before. Nothing is hidden from a person who may only read.
 *
 * Every request is answered by a stand-in `fetch` with a real `Response`. Nothing is asked of a live server.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

const toastSpy = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }), toast: toastSpy }));
vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useSearch: () => "",
    useLocation: () => ["/collective/partner/contacts", vi.fn()],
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

import PartnerContacts from "../PartnerContacts";

const P = "partner.workspace.";
/** The six records of the page, in the order the request carries them. */
const SIX = ["common.read_only", "crm.changed_done", "crm.intro", "crm.link_added_done", "crm.load_failed", "crm.task_added_done"].map((s) => P + s);
/** The words bundled with the build, which the page shows while no record has been read. */
const BUNDLED: Record<string, { title: string | null; body: string }> = { ...PARTNER_WAVE_F_SEED, ...PARTNER_WAVE_H_SEED };
const OLD_LOAD_FAILED = "Could not load your contacts. Please refresh and try again.";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function record(title: string | null, body: string) {
  return { title, body, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
}
function asked(url: string): { keys: string[]; audience: string | null } {
  const q = new URL(url, "http://localhost").searchParams;
  return { keys: (q.get("keys") ?? "").split(",").filter(Boolean), audience: q.get("audience") };
}
/** A reply in which every requested record is approved and holds words that are not the bundled ones. */
const editedReply = (url: string) =>
  json(200, { ok: true, records: Object.fromEntries(asked(url).keys.map((k) => [k, record(`[T:${k}]`, `[B:${k}]`)])), missing: [] });
/** A reply with no approved record: the page then shows the bundled words. */
const emptyReply = () => json(200, { ok: true, records: {}, missing: [] });

function contact(id: string, first: string, last: string) {
  return {
    id, email: `${first.toLowerCase()}@example.com`, name: `${first} ${last}`, firstName: first, lastName: last, role: "", org: "Example Fund",
    stage: null, companyId: null, notes: "", tags: [], noteLog: [], tasks: [], starred: false, sourceKind: null, sourceRef: null,
    lastContactAt: null, createdAt: "2026-10-01T00:00:00Z", updatedAt: "2026-10-01T00:00:00Z",
  };
}
const NO_CONNECTIONS = { resolvedUserId: null, spvLpMemberships: [], capTableHoldings: [], portfolio: [], collectiveMembership: null, client: null };

let subRole = "managing_partner";
let listed = [contact("c_1", "Ada", "Reed"), contact("c_2", "Ben", "Stone")];
let guidanceAnswer: (url: string) => Response | Promise<Response>;
let identityAnswer: () => Response | Promise<Response>;
let listAnswer: () => Response | Promise<Response>;
let calls: Array<{ url: string; method: string }> = [];

beforeEach(() => {
  toastSpy.mockReset();
  calls = [];
  subRole = "managing_partner";
  listed = [contact("c_1", "Ada", "Reed"), contact("c_2", "Ben", "Stone")];
  guidanceAnswer = emptyReply;
  identityAnswer = () => json(200, { partnerId: "p_r98", tier: "builder", subRole, status: "active", identity: { userId: "u_r98", email: "pat@example.com", name: "Pat" } });
  listAnswer = () => json(200, { contacts: listed, count: listed.length });
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET");
    calls.push({ url: u, method });
    if (u.includes("/api/guidance")) return guidanceAnswer(u);
    if (u === "/api/partner/me") return identityAnswer();
    if (u === "/api/partner/me/crm/contacts" && method === "GET") return listAnswer();
    if (u === "/api/partner/me/crm/contacts" && method === "POST") {
      const made = contact("c_3", "Cy", "Vale");
      listed = [...listed, made];
      return json(201, { ok: true, contact: made });
    }
    if (u === "/api/partner/me/crm/link-targets") return json(200, { spvs: [{ id: "s_1", name: "Harbour Vehicle" }], companies: [] });
    if (u === "/api/partner/me/crm/contacts/c_1/links" && method === "POST") {
      return json(201, { ok: true, links: [{ id: "l_1", targetKind: "spv", targetId: "s_1", targetName: "Harbour Vehicle", relationship: "prospective_lp", note: "", createdAt: "2026-10-03T00:00:00Z" }] });
    }
    if (u === "/api/partner/me/crm/contacts/c_1" && method === "PATCH") return json(200, { ok: true, contact: listed[0] });
    if (u === "/api/partner/me/crm/contacts/c_1" && method === "GET") return json(200, { contact: listed[0], connections: NO_CONNECTIONS, links: [] });
    if (u === "/api/partner/me/tasks" && method === "POST") return json(201, { task: { id: "t_1", title: "Call Ada", status: "open", dueDate: null, scope: "contact", scopeId: "c_1" } });
    if (u === "/api/partner/me/tasks") return json(200, { tasks: [] });
    return json(404, { error: "not stubbed" });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function draw() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><PartnerContacts /></QueryClientProvider>);
}
const guidanceCalls = () => calls.filter((c) => c.url.includes("/api/guidance"));
const sent = (method: string) => calls.filter((c) => c.method === method).map((c) => c.url);
const paragraphs = (el: Element) => Array.from(el.querySelectorAll("p")).map((p) => p.textContent);

/** Opens the first contact and waits for its details. */
async function openFirst() {
  fireEvent.click(await screen.findByTestId("contacts-row-c_1"));
  await screen.findByTestId("contacts-detail");
}
async function saveDetails() {
  await openFirst();
  fireEvent.change(screen.getByTestId("contacts-edit-org"), { target: { value: "Example Fund Two" } });
  fireEvent.click(screen.getByTestId("contacts-edit-save"));
  await waitFor(() => expect(sent("PATCH")).toEqual(["/api/partner/me/crm/contacts/c_1"]));
  await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
}
async function addLink() {
  await openFirst();
  await waitFor(() => expect(screen.getByTestId("link-target").querySelectorAll("option").length).toBe(2));
  fireEvent.change(screen.getByTestId("link-target"), { target: { value: "s_1" } });
  fireEvent.click(screen.getByTestId("link-add"));
  await waitFor(() => expect(sent("POST")).toEqual(["/api/partner/me/crm/contacts/c_1/links"]));
  await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
}
async function addTask() {
  await openFirst();
  fireEvent.change(await screen.findByTestId("contact-add-task-input"), { target: { value: "Call Ada" } });
  fireEvent.click(screen.getByTestId("contact-add-task-submit"));
  await waitFor(() => expect(sent("POST")).toEqual(["/api/partner/me/tasks"]));
  await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
}

describe("Contacts: the opening block and the read-only note", () => {
  it("the opening block shows the title and the body of its record, as the first thing inside the shell", async () => {
    draw();
    const intro = await screen.findByTestId("contacts-intro");
    expect(screen.getByTestId("shell").firstElementChild).toBe(intro);
    const words = BUNDLED[P + "crm.intro"];
    expect(words.title).toBe("What Contacts is for");
    expect(intro.firstElementChild?.textContent).toBe(words.title);
    expect(paragraphs(intro)).toEqual([words.body]);
    /* What was first before is still there, below the block. */
    expect(intro.nextElementSibling).toBe(screen.getByTestId("contacts-export"));
  });

  for (const role of ["viewer", "analyst"]) {
    it(`${role === "viewer" ? "a viewer" : "an analyst"} sees the read-only note with the stored line, directly below the opening block`, async () => {
      subRole = role;
      draw();
      const note = await screen.findByTestId("read-only-note");
      const words = BUNDLED[P + "common.read_only"];
      expect(paragraphs(note)).toEqual([words.title, words.body]);
      expect(screen.getByTestId("contacts-intro").nextElementSibling).toBe(note);
      expect(screen.getAllByTestId("read-only-note").length).toBe(1);
    });
  }

  it("a managing partner, an associate and a business developer do not see the note", async () => {
    for (const role of ["managing_partner", "associate", "bd"]) {
      subRole = role;
      draw();
      await screen.findByTestId("contacts-row-c_1");
      expect(screen.getByTestId("contacts-intro")).toBeTruthy();
      expect(screen.queryByTestId("read-only-note")).toBeNull();
      expect(document.body.textContent ?? "").not.toContain(BUNDLED[P + "common.read_only"].title ?? "");
      cleanup();
    }
  });

  it("a viewer still sees the add form and the row controls: nothing is hidden", async () => {
    subRole = "viewer";
    draw();
    await screen.findByTestId("contacts-row-c_1");
    for (const id of ["contacts-export-button", "contacts-create", "contacts-first-name", "contacts-last-name", "contacts-email", "contacts-org", "contacts-create-submit", "contacts-search", "contacts-starred-filter", "contacts-table", "contacts-row-c_2", "contacts-star-c_1", "contacts-star-c_2", "contacts-detail-empty"]) {
      expect(screen.getByTestId(id), id).toBeTruthy();
    }
    await openFirst();
    for (const id of ["contacts-edit", "contacts-edit-save", "contacts-connections", "contacts-notes-tasks", "contacts-links", "link-add"]) {
      expect(screen.getByTestId(id), id).toBeTruthy();
    }
  });
});

describe("Contacts: the messages after a change", () => {
  it("adding a contact, answered 201 with the stored contact, shows no message, as before", async () => {
    draw();
    await screen.findByTestId("contacts-row-c_1");
    fireEvent.change(screen.getByTestId("contacts-first-name"), { target: { value: "Cy" } });
    fireEvent.change(screen.getByTestId("contacts-last-name"), { target: { value: "Vale" } });
    fireEvent.click(screen.getByTestId("contacts-create-submit"));
    await waitFor(() => expect(sent("POST")).toEqual(["/api/partner/me/crm/contacts"]));
    await screen.findByTestId("contacts-row-c_3");
    expect((screen.getByTestId("contacts-first-name") as HTMLInputElement).value).toBe("");
    expect(toastSpy).not.toHaveBeenCalled();
    expect(screen.queryByTestId("contacts-create-error")).toBeNull();
  });

  it("saving a contact's details shows a message whose title is \"Contact updated\" and which has no second sentence", async () => {
    draw();
    await saveDetails();
    expect(toastSpy.mock.calls[0]).toEqual([{ title: "Contact updated" }]);
  });

  it("adding a link to a contact shows a message whose title is \"Link added\" and which has no second sentence", async () => {
    draw();
    await addLink();
    expect(toastSpy.mock.calls[0]).toEqual([{ title: "Link added" }]);
  });

  it("adding a task from a contact shows \"Task created\" with \"It is listed on your Tasks page as well.\"", async () => {
    draw();
    await addTask();
    expect(toastSpy.mock.calls[0]).toEqual([{ title: "Task created", description: "It is listed on your Tasks page as well." }]);
  });

  it("with an approved record whose words differ from the bundled ones, each of the three messages shows the record's words", async () => {
    guidanceAnswer = editedReply;
    draw();
    await waitFor(() => expect(screen.getByTestId("contacts-intro").firstElementChild?.textContent).toBe(`[T:${P}crm.intro]`));
    await saveDetails();
    expect(toastSpy.mock.calls[0]).toEqual([{ title: `[T:${P}crm.changed_done]` }]);
    cleanup();

    toastSpy.mockReset();
    calls = [];
    draw();
    await waitFor(() => expect(screen.getByTestId("contacts-intro").firstElementChild?.textContent).toBe(`[T:${P}crm.intro]`));
    await addLink();
    expect(toastSpy.mock.calls[0]).toEqual([{ title: `[T:${P}crm.link_added_done]` }]);
    cleanup();

    toastSpy.mockReset();
    calls = [];
    draw();
    await waitFor(() => expect(screen.getByTestId("contacts-intro").firstElementChild?.textContent).toBe(`[T:${P}crm.intro]`));
    await addTask();
    expect(toastSpy.mock.calls[0]).toEqual([{ title: `[T:${P}crm.task_added_done]`, description: `[B:${P}crm.task_added_done]` }]);
  });
});

describe("Contacts: the list cannot be read", () => {
  it("a failed list read shows the stored sentence in the same box, and the old sentence is not on the screen", async () => {
    listAnswer = () => json(500, { error: "PARTNER_CRM_QUERY_FAILED" });
    draw();
    const box = await screen.findByTestId("contacts-error");
    expect(box.textContent).toBe(BUNDLED[P + "crm.load_failed"].body);
    expect(box.textContent).toBe("We could not load your contacts. Refresh the page to try again.");
    expect(document.body.textContent ?? "").not.toContain(OLD_LOAD_FAILED);
    expect(document.body.textContent ?? "").not.toContain(BUNDLED[P + "crm.load_failed"].title ?? "");
    expect(screen.queryByTestId("contacts-table")).toBeNull();
    /* The opening block stays; it does not depend on the list. */
    expect(screen.getByTestId("contacts-intro")).toBeTruthy();
  });
});

describe("Contacts: the request for the records", () => {
  it("asks for exactly the six records in one request, for none before the partner is known, and for none more when a contact is opened", async () => {
    let letIn: (r: Response) => void = () => undefined;
    const known = identityAnswer;
    identityAnswer = () => new Promise<Response>((resolve) => { letIn = resolve; });
    draw();
    await waitFor(() => expect(calls.some((c) => c.url === "/api/partner/me")).toBe(true));
    await new Promise((r) => setTimeout(r, 30));
    expect(guidanceCalls()).toEqual([]);
    expect(screen.queryByTestId("contacts-intro")).toBeNull();

    letIn(await known());
    await screen.findByTestId("contacts-row-c_1");
    await waitFor(() => expect(guidanceCalls().length).toBe(1));
    expect(asked(guidanceCalls()[0].url)).toEqual({ keys: SIX, audience: "partner" });
    expect(guidanceCalls()[0].method).toBe("GET");

    await openFirst();
    await screen.findByTestId("contacts-links");
    await screen.findByTestId("contacts-notes-tasks");
    await waitFor(() => expect(calls.some((c) => c.url === "/api/partner/me/tasks")).toBe(true));
    await new Promise((r) => setTimeout(r, 30));
    expect(guidanceCalls().length).toBe(1);
  });

  it("an approved record wins over the bundled words, in the opening block, the note and the load-failed box", async () => {
    guidanceAnswer = editedReply;
    subRole = "viewer";
    listAnswer = () => json(500, { error: "PARTNER_CRM_QUERY_FAILED" });
    draw();
    await waitFor(() => expect(screen.getByTestId("contacts-intro").firstElementChild?.textContent).toBe(`[T:${P}crm.intro]`));
    expect(paragraphs(screen.getByTestId("contacts-intro"))).toEqual([`[B:${P}crm.intro]`]);
    expect(paragraphs(screen.getByTestId("read-only-note"))).toEqual([`[T:${P}common.read_only]`, `[B:${P}common.read_only]`]);
    expect((await screen.findByTestId("contacts-error")).textContent).toBe(`[B:${P}crm.load_failed]`);
    const text = document.body.textContent ?? "";
    for (const k of ["crm.intro", "common.read_only", "crm.load_failed"]) {
      expect(text, k).not.toContain(BUNDLED[P + k].body);
    }
  });
});

describe("Contacts: the table on a phone", () => {
  it("the table's box carries overflow-x-auto and sm:overflow-hidden and not a bare overflow-hidden", async () => {
    draw();
    const box = (await screen.findByTestId("contacts-table")).parentElement as HTMLElement;
    const classes = Array.from(box.classList);
    expect(classes).toContain("overflow-x-auto");
    expect(classes).toContain("sm:overflow-hidden");
    expect(classes).not.toContain("overflow-hidden");
    /* What the box carried before, apart from that one class, is still there. */
    for (const c of ["rounded-lg", "border", "bg-white"]) expect(classes, c).toContain(c);
    expect(classes.length).toBe(6);
  });

  it("the table carries min-w-[640px] and sm:min-w-0, beside the two classes it had", async () => {
    draw();
    const classes = Array.from((await screen.findByTestId("contacts-table")).classList);
    expect(classes.slice().sort()).toEqual(["min-w-[640px]", "sm:min-w-0", "text-sm", "w-full"]);
  });
});
