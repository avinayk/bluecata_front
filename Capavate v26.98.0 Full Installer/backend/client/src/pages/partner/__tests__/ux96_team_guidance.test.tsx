/**
 * Release 26.96.0 · the partner Team page: what the chosen access level allows, what the page is and how inviting
 * works, an empty line under Pending invitations, and the reworded link box, "Copied" and greyed Remove (build
 * document 3.5, 3.6, 3.7).
 *
 * The real `PartnerTeam` is rendered. Only the transport, the shell frame, the toast and the identity hook are
 * stubbed. Expected words are read from the bundled seed of the records, not typed here; the five access-level
 * hints are quoted. Until release 26.98.0 they were the page's own words. Since then each is a stored sentence of
 * that release, which this file serves no record for, so the page prints its bundled words.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerTeam from "../PartnerTeam";
import { PARTNER_WAVE_F_SEED } from "@/lib/partnerCopy.waveF.generated";

const H = vi.hoisted(() => ({ role: {} as Record<string, unknown> }));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/partner/useRequirePartnerRole", async () => {
  const actual = await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>(
    "@/lib/partner/useRequirePartnerRole",
  );
  return { ...actual, useRequirePartnerRole: () => H.role };
});
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>(
    "@/components/partner/PartnerShell",
  );
  return {
    ...actual,
    PartnerShell: ({ children }: { children: ReactNode }) => <div data-testid="shell-body">{children}</div>,
  };
});

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

/* ── The records this page reads in this release ───────────────────────────── */

const P = "partner.workspace.";
const SUFFIXES = [
  "team.intro",
  "team.invite_steps",
  "team.title_vs_access",
  "team.pending_empty",
  "team.link_box",
  "team.link_copied",
  "team.last_managing_partner",
] as const;
const KEYS = SUFFIXES.map((s) => `${P}${s}`);
const seed = (suffix: (typeof SUFFIXES)[number]) => PARTNER_WAVE_F_SEED[`${P}${suffix}`];
const isThisWave = (key: string) => Object.prototype.hasOwnProperty.call(PARTNER_WAVE_F_SEED, key);

/** A record for every key, in words that differ from the bundled ones. The link box keeps the place of its value. */
const RECORDS: Record<string, { title: string; body: string }> = Object.fromEntries(
  KEYS.map((k) => [k, { title: `Record title of ${k}`, body: `Record body of ${k}` }]),
);
RECORDS[`${P}team.link_box`].title = "Record title of the link box for {email}";

/** The sentence of release 26.98.0 for a level that reads and does not write: Analyst and Viewer hold the same. */
const READS_ONLY =
  "Reads deals, companies, contacts, notes, tasks, files and vehicles, and can send messages and posts. Cannot add, edit or remove any of them, and cannot read Billing.";
/** The page's five access levels (`PartnerTeam.tsx`, `POSITIONS`) and the sentence of each, as release 26.98.0 stores it. */
const HINTS: Array<[string, string]> = [
  ["managing_partner", "Can do everything. Among other things, only a managing partner can invite or remove people, sign the Partner Agreement, pay for or change the subscription, submit tax forms, end a Managed Founder engagement, and remove a deal or a portfolio company."],
  ["associate", "Works on deals and vehicles. Can add and edit deals, companies, contacts, notes and tasks, upload and remove files, set up a vehicle, run a managed vehicle, and read Billing. Cannot invite people to your team, pay, sign the agreement, or remove a deal or a portfolio company."],
  ["bd", "Adds new business. Can add deals, companies, contacts and notes, record activity, and set up a vehicle. Cannot edit a deal after adding it, add tasks or files, run a managed vehicle, or read Billing."],
  ["analyst", READS_ONLY],
  ["viewer", READS_ONLY],
];

const OLD_HOVER = "Workspace requires at least one managing partner — promote another member first.";

/* ── Fixtures ──────────────────────────────────────────────────────────────── */

function roleOf(subRole: string) {
  return {
    ready: true,
    error: null,
    unavailable: false,
    retry: () => undefined,
    identity: {
      partnerId: "ac_consortium_partner_ux96",
      tier: "gold",
      subRole,
      identity: { userId: "u_self", email: "self@example.com", name: "UX96 Partner" },
    },
  };
}
const ROLES: Record<string, ReturnType<typeof roleOf>> = Object.fromEntries(HINTS.map(([r]) => [r, roleOf(r)]));
const PENDING = { ready: false, error: null, unavailable: false, retry: () => undefined, identity: null };
const REFUSED = { ready: true, error: "PARTNER_NOT_FOUND", unavailable: false, retry: () => undefined, identity: null };

function member(userId: string, subRole: string, status = "active") {
  return {
    id: `m_${userId}`,
    userId,
    subRole,
    status,
    joinedAt: "2026-01-01T00:00:00.000Z",
    name: `Person ${userId}`,
    email: `${userId}@example.com`,
    mobile: null,
    contactEmail: null,
    positionNote: null,
    title: null,
  };
}
function invitation(id: string, redeemedAt: string | null = null) {
  return { id, invitedEmail: `${id}@example.com`, subRole: "viewer", title: null, expiresAt: "2027-01-01T00:00:00.000Z", redeemedAt };
}
const MEMBERS = [member("u_self", "managing_partner"), member("u_assoc", "associate")];
/** A team reply whose table is empty and whose count says nothing is open: the four conditions hold. */
const TEAM_EMPTY = { members: MEMBERS, invitations: [], seatLimit: 10, activeSeats: 2, pendingCount: 0 };

type TeamReply = "loading" | "failed" | Record<string, unknown>;
let guidanceKeysRequested: string[] = [];
let urlsRequested: string[] = [];
let inviteBodies: unknown[] = [];

function serve(opts: { team: TeamReply; records?: Record<string, { title: string; body: string }>; inviteReply?: unknown }) {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    urlsRequested.push(url);
    if (url === "/api/partner/me/team" && method === "GET") {
      if (opts.team === "loading") return new Promise<Response>(() => undefined);
      if (opts.team === "failed") throw new Error("HTTP_500");
      return jsonResponse(opts.team);
    }
    if (url === "/api/partner/me/team/invitations" && method === "POST") {
      inviteBodies.push(body);
      return jsonResponse(opts.inviteReply ?? { invitation: { invitedEmail: "new@example.com" }, plainToken: "tok_ux96" });
    }
    if (url.startsWith("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      guidanceKeysRequested.push(...keys);
      const records: Record<string, unknown> = {};
      const missing: string[] = [];
      for (const k of keys) {
        const g = opts.records?.[k];
        if (g) records[k] = { body: g.body, title: g.title, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 };
        else missing.push(k);
      }
      return jsonResponse({ ok: true, records, missing });
    }
    return jsonResponse({});
  });
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <PartnerTeam />
    </QueryClientProvider>,
  );
}

const textOf = (testid: string) => screen.getByTestId(testid).textContent ?? "";
/** The lines a block prints, one per paragraph. */
const linesOf = (testid: string) => Array.from(screen.getByTestId(testid).querySelectorAll("p")).map((p) => p.textContent ?? "");
const isBefore = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
const pendingBody = () => screen.getByTestId("invitations-table").querySelector("tbody") as HTMLElement;

async function teamRead() {
  await screen.findByTestId("member-u_self");
}

/** Fills the form, ticks the confirmation and chooses Invite; resolves when the link box is drawn. */
async function createInvitation() {
  fireEvent.change(screen.getByTestId("invite-email"), { target: { value: "new@example.com" } });
  fireEvent.click(screen.getByTestId("invite-authority-tick"));
  await waitFor(() => expect((screen.getByTestId("invite-btn") as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByTestId("invite-btn"));
  await screen.findByTestId("invite-token-banner");
}

beforeEach(() => {
  apiRequestMock.mockReset();
  guidanceKeysRequested = [];
  urlsRequested = [];
  inviteBodies = [];
  H.role = ROLES.managing_partner;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("3.5 what the chosen access level allows, and title versus access", () => {
  it("choosing each of the five levels prints that level's stored sentence, under the two lists", async () => {
    serve({ team: TEAM_EMPTY });
    renderPage();
    await teamRead();
    const select = screen.getByTestId("invite-role") as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual(HINTS.map(([v]) => v));
    /* The level chosen when the form opens is Viewer, as before. */
    expect(select.value).toBe("viewer");
    expect(textOf("invite-role-hint")).toBe(READS_ONLY);
    for (const [value, hint] of HINTS) {
      fireEvent.change(select, { target: { value } });
      await waitFor(() => expect(textOf("invite-role-hint")).toBe(hint));
      /* The hover is still there and still says the same. */
      expect(select.getAttribute("title")).toBe(hint);
    }
    const form = screen.getByTestId("invite-form");
    const hintLine = screen.getByTestId("invite-role-hint");
    expect(form.contains(hintLine)).toBe(true);
    expect(isBefore(screen.getByTestId("invite-title"), hintLine)).toBe(true);
    expect(isBefore(select, hintLine)).toBe(true);
  });

  it("the line on title and access level is under the hint, and the form's fields keep their order", async () => {
    serve({ team: TEAM_EMPTY });
    renderPage();
    await teamRead();
    expect(textOf("invite-title-vs-access")).toBe(seed("team.title_vs_access").body);
    expect(isBefore(screen.getByTestId("invite-role-hint"), screen.getByTestId("invite-title-vs-access"))).toBe(true);
    const order = ["invite-email", "invite-title", "invite-role", "invite-title-vs-access", "invite-authority-block", "invite-btn"].map((id) =>
      screen.getByTestId(id),
    );
    for (let i = 1; i < order.length; i++) expect(isBefore(order[i - 1], order[i])).toBe(true);
    for (const id of ["invite-authority-tick", "invite-authority-statement", "invite-authority-consequence"]) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
  });
});

describe("3.6 what the page is, how inviting works, an empty line", () => {
  for (const [subRole] of HINTS) {
    it(`${subRole}: the intro is the first child of the page body, above the seat line; the steps show only with the form`, async () => {
      H.role = ROLES[subRole];
      serve({ team: TEAM_EMPTY });
      renderPage();
      await teamRead();
      const intro = screen.getByTestId("team-intro");
      expect(screen.getByTestId("shell-body").firstElementChild).toBe(intro);
      expect(isBefore(intro, screen.getByTestId("seat-banner"))).toBe(true);
      expect(intro.firstElementChild?.textContent).toBe(seed("team.intro").title);
      expect(linesOf("team-intro")).toEqual([seed("team.intro").body]);
      const form = screen.queryByTestId("invite-form");
      const steps = screen.queryByTestId("team-invite-steps");
      expect(form !== null).toBe(subRole === "managing_partner");
      expect(steps !== null).toBe(form !== null);
      if (subRole !== "managing_partner") {
        expect(screen.queryByTestId("invite-role-hint")).toBeNull();
        expect(screen.queryByTestId("invite-title-vs-access")).toBeNull();
      }
    });
  }

  it("the steps are four numbered lines, directly above the form", async () => {
    serve({ team: TEAM_EMPTY });
    renderPage();
    await teamRead();
    const steps = screen.getByTestId("team-invite-steps");
    expect(steps.firstElementChild?.textContent).toBe(seed("team.invite_steps").title);
    const lines = linesOf("team-invite-steps");
    expect(lines).toEqual(seed("team.invite_steps").body.split("\n"));
    expect(lines.length).toBe(4);
    lines.forEach((line, i) => expect(line.startsWith(`${i + 1}. `)).toBe(true));
    expect(steps.nextElementSibling).toBe(screen.getByTestId("invite-form"));
  });

  it("the empty line shows when the read succeeded, the list is empty and the count is zero, as the last row", async () => {
    serve({ team: TEAM_EMPTY });
    renderPage();
    await teamRead();
    const row = screen.getByTestId("pending-empty");
    expect(row.tagName).toBe("TR");
    expect(pendingBody().lastElementChild).toBe(row);
    expect(pendingBody().children.length).toBe(1);
    expect(row.children.length).toBe(1);
    expect(row.children[0].tagName).toBe("TD");
    expect(row.children[0].getAttribute("colspan")).toBe("4");
    expect(row.textContent).toBe(seed("team.pending_empty").body);
    expect(row.textContent).toBe("No invitations are listed here.");
  });

  it("it shows when the count is absent, and when every listed invitation has been redeemed", async () => {
    serve({ team: { members: MEMBERS, invitations: [] } });
    renderPage();
    await teamRead();
    expect(screen.getByTestId("pending-empty")).toBeTruthy();
    cleanup();
    serve({ team: { members: MEMBERS, invitations: [invitation("i_done", "2026-02-02T00:00:00.000Z")], pendingCount: 0 } });
    renderPage();
    await teamRead();
    expect(screen.queryByTestId("invite-i_done")).toBeNull();
    expect(pendingBody().lastElementChild).toBe(screen.getByTestId("pending-empty"));
  });

  it("it is absent while the read is loading", async () => {
    serve({ team: "loading" });
    renderPage();
    await screen.findByTestId("team-loading");
    expect(screen.getByTestId("invitations-table")).toBeTruthy();
    expect(screen.queryByTestId("pending-empty")).toBeNull();
  });

  it("it is absent when the read has failed", async () => {
    serve({ team: "failed" });
    renderPage();
    await screen.findByTestId("team-error");
    expect(screen.getByTestId("invitations-table")).toBeTruthy();
    expect(screen.queryByTestId("pending-empty")).toBeNull();
  });

  it("it is absent when the reply holds no list", async () => {
    serve({ team: { members: MEMBERS, pendingCount: 0 } });
    renderPage();
    await teamRead();
    expect(pendingBody().children.length).toBe(0);
    expect(screen.queryByTestId("pending-empty")).toBeNull();
  });

  it("it is absent when the list is empty but the count is above zero", async () => {
    serve({ team: { members: MEMBERS, invitations: [], pendingCount: 2 } });
    renderPage();
    await teamRead();
    expect(textOf("seat-banner")).toContain("2 pending");
    expect(pendingBody().children.length).toBe(0);
    expect(screen.queryByTestId("pending-empty")).toBeNull();
  });

  it("it is absent when an open invitation is listed, and the listed rows come first", async () => {
    serve({ team: { members: MEMBERS, invitations: [invitation("i_open")], pendingCount: 1 } });
    renderPage();
    await teamRead();
    expect(screen.getByTestId("invite-i_open")).toBeTruthy();
    expect(pendingBody().children.length).toBe(1);
    expect(screen.queryByTestId("pending-empty")).toBeNull();
  });
});

describe("3.7 the link box, \"Copied\", and the greyed Remove", () => {
  it("the link box appears after a created invitation, with the new title and sentences and no bold", async () => {
    serve({ team: TEAM_EMPTY });
    renderPage();
    await teamRead();
    expect(screen.queryByTestId("invite-token-banner")).toBeNull();
    await createInvitation();
    expect(inviteBodies.length).toBe(1);
    const box = screen.getByTestId("invite-token-banner");
    expect(box.children[0].textContent).toBe((seed("team.link_box").title as string).replace("{email}", "new@example.com"));
    expect(box.children[1].textContent).toBe(seed("team.link_box").body);
    expect(box.querySelector("strong")).toBeNull();
    expect(box.textContent).not.toContain("only once");
    expect(box.textContent).not.toMatch(/\d+ seconds/);
    expect((screen.getByTestId("invite-token-link") as HTMLInputElement).value).toContain("/auth/redeem-partner-invite/tok_ux96");
    expect(textOf("invite-token-copy")).toBe("Copy link");
  });

  it("where the reply names no email, the title says \"new member\", as before", async () => {
    serve({ team: TEAM_EMPTY, inviteReply: { invitation: {}, plainToken: "tok_ux96" } });
    renderPage();
    await teamRead();
    await createInvitation();
    expect(screen.getByTestId("invite-token-banner").children[0].textContent).toBe(
      (seed("team.link_box").title as string).replace("{email}", "new member"),
    );
  });

  it("\"Copied\" is shown only after the copy has succeeded", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    serve({ team: TEAM_EMPTY });
    renderPage();
    await teamRead();
    await createInvitation();
    fireEvent.click(screen.getByTestId("invite-token-copy"));
    await waitFor(() => expect(textOf("invite-token-copy")).toBe(seed("team.link_copied").body));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(String(writeText.mock.calls[0][0])).toContain("/auth/redeem-partner-invite/tok_ux96");
    expect(textOf("invite-token-copy")).not.toContain("✓");
  });

  it("when the copy fails the button keeps its words", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    serve({ team: TEAM_EMPTY });
    renderPage();
    await teamRead();
    await createInvitation();
    fireEvent.click(screen.getByTestId("invite-token-copy"));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    await act(async () => {
      await Promise.resolve();
    });
    expect(textOf("invite-token-copy")).toBe("Copy link");
  });

  it("the link box goes when Dismiss is chosen", async () => {
    serve({ team: TEAM_EMPTY });
    renderPage();
    await teamRead();
    await createInvitation();
    fireEvent.click(screen.getByTestId("invite-token-dismiss"));
    await waitFor(() => expect(screen.queryByTestId("invite-token-banner")).toBeNull());
  });

  it("the link box goes when the existing timer runs out", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serve({ team: TEAM_EMPTY });
    renderPage();
    await teamRead();
    await createInvitation();
    /* The clock is advanced; the wording holds no number of seconds and none is read from it. */
    act(() => {
      vi.advanceTimersByTime(55_000);
    });
    expect(screen.queryByTestId("invite-token-banner")).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.queryByTestId("invite-token-banner")).toBeNull();
  });

  it("Remove on the only active managing partner is greyed, and the hover gives the new sentence", async () => {
    serve({ team: { ...TEAM_EMPTY, members: [member("u_only_mp", "managing_partner"), member("u_assoc", "associate")] } });
    renderPage();
    await screen.findByTestId("member-u_only_mp");
    const greyed = screen.getByTestId("remove-u_only_mp") as HTMLButtonElement;
    expect(greyed.disabled).toBe(true);
    expect(greyed.getAttribute("data-disabled-reason")).toBe("last_managing_partner");
    expect(greyed.getAttribute("title")).toBe(seed("team.last_managing_partner").body);
    expect(greyed.getAttribute("title")).not.toBe(OLD_HOVER);
    const other = screen.getByTestId("remove-u_assoc") as HTMLButtonElement;
    expect(other.disabled).toBe(false);
    expect(other.hasAttribute("title")).toBe(false);
    expect(other.hasAttribute("data-disabled-reason")).toBe(false);
  });
});

describe("the records: what the page requests is what it draws", () => {
  it("the page requests exactly its seven keys, and each is drawn from its record", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    serve({ team: { ...TEAM_EMPTY, members: [member("u_only_mp", "managing_partner")] }, records: RECORDS });
    renderPage();
    await screen.findByTestId("member-u_only_mp");
    const rec = (s: (typeof SUFFIXES)[number]) => RECORDS[`${P}${s}`];
    await waitFor(() => expect(linesOf("team-intro")).toEqual([rec("team.intro").body]));
    await createInvitation();
    fireEvent.click(screen.getByTestId("invite-token-copy"));
    await waitFor(() => expect(textOf("invite-token-copy")).toBe(rec("team.link_copied").body));
    /* Of the keys of 26.96.0. The keys a later release added to the page are held by that release's own test. */
    expect(Array.from(new Set(guidanceKeysRequested)).filter(isThisWave).sort()).toEqual([...KEYS].sort());

    const drawn: string[] = [];
    if (textOf("team-intro") === `${rec("team.intro").title}${rec("team.intro").body}`) drawn.push("team.intro");
    if (textOf("team-invite-steps") === `${rec("team.invite_steps").title}${rec("team.invite_steps").body}`) drawn.push("team.invite_steps");
    if (textOf("invite-title-vs-access") === rec("team.title_vs_access").body) drawn.push("team.title_vs_access");
    if (textOf("pending-empty") === rec("team.pending_empty").body) drawn.push("team.pending_empty");
    const box = screen.getByTestId("invite-token-banner");
    if (
      box.children[0].textContent === "Record title of the link box for new@example.com" &&
      box.children[1].textContent === rec("team.link_box").body
    ) {
      drawn.push("team.link_box");
    }
    if (textOf("invite-token-copy") === rec("team.link_copied").body) drawn.push("team.link_copied");
    if (screen.getByTestId("remove-u_only_mp").getAttribute("title") === rec("team.last_managing_partner").body) {
      drawn.push("team.last_managing_partner");
    }
    expect(drawn.sort()).toEqual([...SUFFIXES].sort());
    /* A record's words win over the bundled ones; the hint, which has no record here, is the bundled sentence. */
    expect(document.body.textContent).not.toContain(seed("team.intro").body);
    expect(textOf("invite-role-hint")).toBe(READS_ONLY);
  });

  it("while the identity is pending, no key of this release is requested and the page draws nothing", async () => {
    H.role = PENDING;
    serve({ team: TEAM_EMPTY, records: RECORDS });
    renderPage();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(guidanceKeysRequested.filter(isThisWave)).toEqual([]);
    expect(urlsRequested.some((u) => u.startsWith("/api/guidance"))).toBe(false);
    expect(screen.queryByTestId("team-intro")).toBeNull();
  });

  it("after the identity is refused, no key of this release is requested and the page draws nothing", async () => {
    H.role = REFUSED;
    serve({ team: TEAM_EMPTY, records: RECORDS });
    renderPage();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(guidanceKeysRequested.filter(isThisWave)).toEqual([]);
    expect(urlsRequested.some((u) => u.startsWith("/api/guidance"))).toBe(false);
    expect(screen.queryByTestId("team-intro")).toBeNull();
  });
});
