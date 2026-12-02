/**
 * Release 26.98.0, wave 4 part A, item S17, Team: "Remove" asks first.
 *
 * A press on "Remove" opens a window that names the person, says what the removal does, what stays on record and
 * whether it can be undone. Nothing is sent before the red button. The window says done only for a reply that
 * names this person with the status removed; every other answer is said as what it is.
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
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";
import { PARTNER_WAVE_H_SEED } from "@/lib/partnerCopy.waveH.generated";

const toastSpy = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }), toast: toastSpy }));
vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useSearch: () => "",
    useLocation: () => ["/collective/partner/team", vi.fn()],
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

import PartnerTeam from "../PartnerTeam";

const P = "partner.workspace.";
const WORDS: Record<string, { title: string | null; body: string }> = { ...PARTNER_WAVE_E_SEED, ...PARTNER_WAVE_F_SEED, ...PARTNER_WAVE_H_SEED };
const words = (suffix: string) => WORDS[P + suffix];
const OWN_FIVE = ["dialog", "stays", "undo", "button", "done"].map((s) => `${P}remove.team_member.${s}`);
const SERVER_LAST_MP = "This is the only managing partner left. Invite another managing partner first, or ask Capavate admin to bind one.";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function member(userId: string, subRole: string, over: Record<string, unknown> = {}) {
  return {
    id: `m_${userId}`, userId, subRole, status: "active", joinedAt: "2026-01-01T00:00:00.000Z",
    name: userId === "u_assoc" ? "Dana Whitfield" : `Person ${userId}`, email: userId === "u_assoc" ? "dana@example.com" : `${userId}@example.com`,
    mobile: null, contactEmail: null, positionNote: null, title: null, ...over,
  };
}

let members = [member("u_self", "managing_partner"), member("u_mp2", "managing_partner"), member("u_assoc", "associate")];
let deleteAnswer: (userId: string) => Response | Promise<Response>;
let calls: Array<{ url: string; method: string }> = [];

beforeEach(() => {
  toastSpy.mockReset();
  queryClient.clear();
  calls = [];
  members = [member("u_self", "managing_partner"), member("u_mp2", "managing_partner"), member("u_assoc", "associate")];
  /* The server's answer to a removal: the member, with the status removed; the list then leaves the person out. */
  deleteAnswer = (userId) => {
    const m = members.find((x) => x.userId === userId);
    members = members.filter((x) => x.userId !== userId);
    return json(200, { member: { ...m, status: "removed", removedAt: "2026-11-30T10:00:00.000Z" } });
  };
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET");
    calls.push({ url: u, method });
    if (u.includes("/api/guidance")) return json(200, { ok: true, records: {}, missing: [] });
    if (u === "/api/partner/me") {
      return json(200, { partnerId: "p_r98", tier: "builder", subRole: "managing_partner", status: "active", identity: { userId: "u_self", email: "pat@example.com", name: "Pat" } });
    }
    if (u === "/api/partner/me/team" && method === "GET") {
      return json(200, { members, invitations: [], seatLimit: 10, activeSeats: members.length, pendingCount: 0 });
    }
    if (u.startsWith("/api/partner/me/team/") && method === "DELETE") return deleteAnswer(u.slice("/api/partner/me/team/".length));
    return json(404, { error: "not stubbed" });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  queryClient.clear();
});

function draw() {
  return render(<QueryClientProvider client={queryClient}><PartnerTeam /></QueryClientProvider>);
}
const deletes = () => calls.filter((c) => c.method === "DELETE").map((c) => c.url);
const teamReads = () => calls.filter((c) => c.method === "GET" && c.url === "/api/partner/me/team").length;
const keysAsked = () => calls.filter((c) => c.url.includes("/api/guidance")).flatMap((c) => (new URL(c.url, "http://localhost").searchParams.get("keys") ?? "").split(","));
const windowOpen = () => screen.queryByTestId("team-remove-dialog") !== null;
const text = (id: string) => screen.getByTestId(id).textContent;
/** Every word the page and the messages hold, for "is not on the screen". */
const allWords = () => `${document.body.textContent ?? ""} ${JSON.stringify(toastSpy.mock.calls)}`;

async function openWindow(userId = "u_assoc") {
  fireEvent.click(await screen.findByTestId(`remove-${userId}`));
  await screen.findByTestId("team-remove-dialog");
}
/** Opens the window, presses the red button and waits for the one message. */
async function confirmOnce() {
  await openWindow();
  fireEvent.click(screen.getByTestId("team-remove-confirm"));
  await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
  return toastSpy.mock.calls[0][0] as { variant?: string; title: string; description: unknown };
}

describe("Team: the window that asks before a person is removed", () => {
  it("opening Team sends no request for the window's lines, and no window is drawn", async () => {
    draw();
    await screen.findByTestId("remove-u_assoc");
    await waitFor(() => expect(keysAsked().length).toBeGreaterThan(0));
    expect(keysAsked().filter((k) => k.startsWith(`${P}remove.`))).toEqual([]);
    expect(windowOpen()).toBe(false);
  });

  it("a press on Remove sends no DELETE and opens the window, which names the person and their email as the row does", async () => {
    draw();
    await openWindow();
    expect(deletes()).toEqual([]);
    expect(text("team-remove-which")).toBe("Dana Whitfield (dana@example.com)");
    /* The row shows the same name and the same email. */
    const row = screen.getByTestId("member-u_assoc").querySelector("td") as HTMLElement;
    expect(Array.from(row.children).map((c) => c.textContent)).toEqual(["Dana Whitfield", "dana@example.com"]);
    /* The window's own five lines are asked for on this first press, once. */
    await waitFor(() => expect(OWN_FIVE.every((k) => keysAsked().includes(k))).toBe(true));
    expect(keysAsked().filter((k) => k === OWN_FIVE[0]).length).toBe(1);
  });

  it("a row with no email is named by the name alone, and a row with no name by the row's own words for that", async () => {
    members = [member("u_self", "managing_partner"), member("u_assoc", "associate", { email: null }), member("u_bd", "bd", { name: null, email: "lee@example.com" })];
    draw();
    await openWindow("u_assoc");
    expect(text("team-remove-which")).toBe("Dana Whitfield");
    fireEvent.click(screen.getByTestId("team-remove-cancel"));
    await waitFor(() => expect(windowOpen()).toBe(false));
    await openWindow("u_bd");
    expect(text("team-remove-which")).toBe("Name not on file (lee@example.com)");
    expect((screen.getByTestId("member-u_bd").querySelector("td") as HTMLElement).firstElementChild?.textContent).toBe("Name not on file");
    expect(deletes()).toEqual([]);
  });

  it("the window shows the three stored bodies, and the red button reads \"Remove from team\"", async () => {
    draw();
    await openWindow();
    expect(text("team-remove-does")).toBe(words("remove.team_member.dialog").body);
    expect(text("team-remove-stays")).toBe(words("remove.team_member.stays").body);
    expect(text("team-remove-undo")).toBe(words("remove.team_member.undo").body);
    expect(text("team-remove-undo")).toBe("Not from this screen. To give the person access again, send them a new invitation. Your team's seat limit applies to a new invitation.");
    expect(screen.getByTestId("team-remove-dialog").textContent).toContain(words("remove.team_member.dialog").title ?? "");
    expect(text("team-remove-confirm")).toBe("Remove from team");
    expect(text("team-remove-cancel")).toBe("Keep it");
  });

  it("\"Keep it\" closes the window and no DELETE was sent", async () => {
    draw();
    await openWindow();
    const reads = teamReads();
    fireEvent.click(screen.getByTestId("team-remove-cancel"));
    await waitFor(() => expect(windowOpen()).toBe(false));
    expect(deletes()).toEqual([]);
    expect(toastSpy).not.toHaveBeenCalled();
    expect(teamReads()).toBe(reads);
    expect(screen.getByTestId("member-u_assoc")).toBeTruthy();
  });

  it("the red button sends one DELETE; a reply with this person and the status removed gives \"Member removed\", closes the window and reads the list again", async () => {
    draw();
    await screen.findByTestId("remove-u_assoc");
    const reads = teamReads();
    const message = await confirmOnce();
    expect(deletes()).toEqual(["/api/partner/me/team/u_assoc"]);
    expect(message).toEqual({ title: "Member removed", description: words("remove.team_member.done").body });
    await waitFor(() => expect(windowOpen()).toBe(false));
    await waitFor(() => expect(teamReads()).toBeGreaterThan(reads));
    await waitFor(() => expect(screen.queryByTestId("member-u_assoc")).toBeNull());
    expect(screen.getByTestId("member-u_mp2")).toBeTruthy();
  });

  it("a reply for another person, or without the status removed, gives \"We couldn't confirm the change\"", async () => {
    for (const reply of [
      { member: { ...member("u_mp2", "managing_partner"), status: "removed" } },
      { member: { ...member("u_assoc", "associate"), status: "active" } },
      { member: null },
      {},
    ]) {
      deleteAnswer = () => json(200, reply);
      draw();
      const reads = teamReads();
      const message = await confirmOnce();
      expect(message, JSON.stringify(reply)).toEqual({ title: "We couldn't confirm the change", description: words("remove.unconfirmed").body });
      await waitFor(() => expect(windowOpen()).toBe(false));
      await waitFor(() => expect(teamReads()).toBeGreaterThan(reads + 1));
      expect(allWords()).not.toContain("Member removed");
      cleanup();
      toastSpy.mockReset();
      queryClient.clear();
    }
  });

  it("409 for the only managing partner gives \"Not done\" with the stored line, and the server's sentence is not on the screen", async () => {
    deleteAnswer = () => json(409, { error: "LAST_MANAGING_PARTNER_CANNOT_BE_REMOVED", message: SERVER_LAST_MP });
    draw();
    const message = await confirmOnce();
    expect(message).toEqual({ title: "Not done", description: words("team.last_managing_partner").body });
    await waitFor(() => expect(windowOpen()).toBe(false));
    expect(allWords()).not.toContain(SERVER_LAST_MP);
    expect(allWords()).not.toContain("Capavate admin");
    expect(screen.getByTestId("member-u_assoc")).toBeTruthy();
  });

  it("404 for a person who is no longer on the team gives \"Already ended\"", async () => {
    deleteAnswer = () => json(404, { error: "TEAM_MEMBER_NOT_FOUND" });
    draw();
    const message = await confirmOnce();
    expect(message).toEqual({ title: "Already ended", description: words("remove.already_ended").body });
    await waitFor(() => expect(windowOpen()).toBe(false));
  });

  it("403 for the role gives the role line, in red, and the window stays open", async () => {
    deleteAnswer = () => json(403, { error: "PARTNER_SUB_ROLE_INSUFFICIENT", details: { current: "associate", allowed: ["managing_partner"] } });
    draw();
    const message = await confirmOnce();
    expect(message).toEqual({ variant: "destructive", title: "Not allowed for your role", description: words("remove.role_refused").body });
    expect(windowOpen()).toBe(true);
    expect((screen.getByTestId("team-remove-confirm") as HTMLButtonElement).disabled).toBe(false);
    expect(allWords()).not.toContain("managing_partner");
  });

  it("503 for a removal that could not be saved gives \"Not saved\", and the window stays open", async () => {
    deleteAnswer = () => json(503, { error: "WRITE_NOT_DURABLE", message: "The removal could not be saved. The member is still active; please try again." });
    draw();
    const message = await confirmOnce();
    expect(message).toEqual({ variant: "destructive", title: "Not saved", description: words("remove.not_saved").body });
    expect(windowOpen()).toBe(true);
    expect(screen.getByTestId("member-u_assoc")).toBeTruthy();
  });

  it("403 for an agreement that is not signed gives \"Not done\" with the server's sentence, and the window stays open", async () => {
    const sentence = "Please sign the Consortium Partner Agreement before making changes.";
    deleteAnswer = () => json(403, { error: "AGREEMENT_NOT_SIGNED", message: sentence });
    draw();
    const message = await confirmOnce();
    expect(message).toEqual({ variant: "destructive", title: "Not done", description: sentence });
    expect(windowOpen()).toBe(true);
    cleanup();
    toastSpy.mockReset();
    queryClient.clear();

    /* The same refusal without a sentence: the stored line stands in. */
    deleteAnswer = () => json(403, { error: "AGREEMENT_NOT_SIGNED", redirect: "/collective/partner/agreement" });
    draw();
    const second = await confirmOnce();
    expect(second).toEqual({ variant: "destructive", title: "Not done", description: words("remove.refused").body });
    expect(windowOpen()).toBe(true);
  });

  it("a failure with no readable reply gives \"We couldn't confirm the change\"", async () => {
    const replies: Array<() => Response | Promise<Response>> = [
      () => new Response("<html>Bad gateway</html>", { status: 502, headers: { "Content-Type": "text/html" } }),
      () => json(500, { error: "TEAM_REMOVE_FAILED", message: "SqliteError: database is locked" }),
      () => Promise.reject(new TypeError("Failed to fetch")),
    ];
    for (const reply of replies) {
      deleteAnswer = reply;
      draw();
      const message = await confirmOnce();
      expect(message).toEqual({ title: "We couldn't confirm the change", description: words("remove.unconfirmed").body });
      await waitFor(() => expect(windowOpen()).toBe(false));
      expect(allWords()).not.toContain("SqliteError");
      expect(allWords()).not.toContain("Bad gateway");
      cleanup();
      toastSpy.mockReset();
      queryClient.clear();
    }
  });

  it("the message \"Remove member failed\" is never shown, whatever the server answers", async () => {
    const replies: Array<() => Response> = [
      () => json(500, { error: "TEAM_REMOVE_FAILED" }),
      () => json(409, { error: "LAST_MANAGING_PARTNER_CANNOT_BE_REMOVED", message: SERVER_LAST_MP }),
      () => json(404, { error: "TEAM_MEMBER_NOT_FOUND" }),
      () => json(503, { error: "WRITE_NOT_DURABLE" }),
      () => json(403, { error: "PARTNER_SUB_ROLE_INSUFFICIENT" }),
    ];
    for (const reply of replies) {
      deleteAnswer = reply;
      draw();
      await confirmOnce();
      await new Promise((r) => setTimeout(r, 20));
      expect(toastSpy).toHaveBeenCalledTimes(1);
      expect(allWords()).not.toContain("Remove member failed");
      expect(allWords()).not.toContain("failed");
      cleanup();
      toastSpy.mockReset();
      queryClient.clear();
    }
  });

  it("the button of the only managing partner is still greyed with its reason and opens nothing", async () => {
    members = [member("u_only_mp", "managing_partner"), member("u_assoc", "associate")];
    draw();
    const button = (await screen.findByTestId("remove-u_only_mp")) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe("Remove");
    expect(button.getAttribute("title")).toBe(words("team.last_managing_partner").body);
    expect(button.getAttribute("data-disabled-reason")).not.toBeNull();
    fireEvent.click(button);
    await new Promise((r) => setTimeout(r, 20));
    expect(windowOpen()).toBe(false);
    expect(deletes()).toEqual([]);
    expect(keysAsked().filter((k) => k.startsWith(`${P}remove.`))).toEqual([]);
    /* The other row's button is as before. */
    const other = screen.getByTestId("remove-u_assoc") as HTMLButtonElement;
    expect(other.disabled).toBe(false);
    expect(other.getAttribute("title")).toBeNull();
  });

  it("a second press on the red button while the first request runs sends nothing", async () => {
    let answer: (r: Response) => void = () => undefined;
    deleteAnswer = () => new Promise<Response>((resolve) => { answer = resolve; });
    draw();
    await openWindow();
    const red = screen.getByTestId("team-remove-confirm") as HTMLButtonElement;
    fireEvent.click(red);
    await waitFor(() => expect(deletes().length).toBe(1));
    await waitFor(() => expect(red.disabled).toBe(true));
    expect(red.textContent).toBe(words("remove.working").body);
    expect((screen.getByTestId("team-remove-cancel") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(red);
    fireEvent.click(red);
    await new Promise((r) => setTimeout(r, 20));
    expect(deletes()).toEqual(["/api/partner/me/team/u_assoc"]);
    expect(toastSpy).not.toHaveBeenCalled();
    answer(json(200, { member: { ...member("u_assoc", "associate"), status: "removed" } }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy.mock.calls[0][0].title).toBe("Member removed");
    expect(deletes().length).toBe(1);
  });
});
