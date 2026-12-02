/**
 * A refused save says why. When the server refuses a company save, a team invitation, a team removal
 * (Settings) or a fix put on record from a holder's request (Record requests panel), the error toast
 * keeps its title and carries the server's plain message as its description. Without a message from the
 * server, the toast still appears with its title.
 *
 * The production page and panel are mounted; `fetch` is the only fake, and the toast is observed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;
if (typeof Element !== "undefined") {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.setPointerCapture ??= () => {};
  proto.releasePointerCapture ??= () => {};
  proto.scrollIntoView ??= () => {};
}

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }), toast }));
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => "co_w2c_founder",
  useActiveCompany: () => ({
    isSuccess: true,
    isLoading: false,
    data: { activeCompanyId: "co_w2c_founder", company: { id: "co_w2c_founder", companyId: "co_w2c_founder", name: "Acme Robotics", companyName: "Acme Robotics", billing: { plan: "founder_pro" } } },
  }),
}));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useLocation: () => [window.location.pathname, () => {}],
    Link: ({ children, ...rest }: { children?: unknown }) => <a {...(rest as object)}>{children as never}</a>,
    Redirect: () => null,
  };
});

import Settings from "../Settings";
import { RecordRequestsPanel } from "@/components/founder/RecordRequestsPanel";
import { RoleProvider } from "@/lib/role";
import { COMPANY, installFetch, json, mount, resetServer, server, type Answer } from "./api_w2_c_founder_harness";

/* The server's words (server/lib/companyRoleGate.ts). */
const VIEWER_READ_ONLY = "Your role in this workspace is view-only, so you cannot save changes. Ask the founder, a co-founder or a teammate who can edit to do this step.";
const TEAM_MANAGE = "Only the founder, a co-founder or an administrator of this workspace can invite or remove teammates. Ask one of them to do this step.";
const TEAM_ROLE_CEILING = "Only the founder or a co-founder can invite or remove a co-founder. Ask them to do this step.";

function settings(tab: "company" | "team", other: Array<[string, (url: string, init?: RequestInit) => Answer]>) {
  window.history.replaceState({}, "", `/founder/settings?tab=${tab}`);
  server.other = [
    ...other,
    ["/api/founder/team/members", () => json(200, { members: [{ id: "ftm_cofounder", name: "Sam Lee", email: "sam@example.org", role: "Co-founder", joined: "2026-01-02" }] })],
    ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
  ];
  return mount(<RoleProvider><Settings /></RoleProvider>);
}

function destructiveToast(title: string) {
  return toast.mock.calls.map(([p]) => p as { title?: string; description?: string; variant?: string })
    .find((p) => p.title === title && p.variant === "destructive");
}

beforeEach(() => { toast.mockClear(); localStorage.clear(); resetServer(); installFetch(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

describe("Settings: a refused save shows the server's reason", () => {
  it("company save refused for a view-only member: Save failed, with the server's message", async () => {
    settings("company", [[`/api/companies/${COMPANY}`, (_u, init) => (init?.method === "PATCH"
      ? json(403, { ok: false, error: "viewer_read_only", message: VIEWER_READ_ONLY })
      : json(200, {}))]]);
    fireEvent.click(await screen.findByTestId("button-save-company"));
    await waitFor(() => expect(destructiveToast("Save failed")).toBeTruthy());
    expect(destructiveToast("Save failed")!.description).toBe(VIEWER_READ_ONLY);
    expect(toast.mock.calls.some(([p]) => (p as { title?: string }).title === "Company saved")).toBe(false);
  });

  it("company save failing without a message from the server still shows Save failed", async () => {
    settings("company", [[`/api/companies/${COMPANY}`, (_u, init) => (init?.method === "PATCH" ? json(500, {}) : json(200, {}))]]);
    fireEvent.click(await screen.findByTestId("button-save-company"));
    await waitFor(() => expect(destructiveToast("Save failed")).toBeTruthy());
    expect(typeof destructiveToast("Save failed")!.description).toBe("string");
    expect(destructiveToast("Save failed")!.description).not.toMatch(/viewer_read_only|\{/);
  });

  it("an invitation refused for a teammate who cannot manage the team: Invite failed, with the server's message", async () => {
    settings("team", [["/api/founder/team/invitations", () => json(403, { ok: false, error: "team_manage_forbidden", message: TEAM_MANAGE })]]);
    fireEvent.change(await screen.findByTestId("input-invite-email"), { target: { value: "new@example.org" } });
    fireEvent.click(screen.getByTestId("settings-invite-authority-tick"));
    fireEvent.click(screen.getByTestId("button-invite-member"));
    await waitFor(() => expect(destructiveToast("Invite failed")).toBeTruthy());
    expect(destructiveToast("Invite failed")!.description).toBe(TEAM_MANAGE);
    expect(toast.mock.calls.some(([p]) => (p as { title?: string }).title === "Invitation sent")).toBe(false);
  });

  it("a removal refused above the caller's role: Remove failed, with the server's message, and the row stays", async () => {
    settings("team", [["/api/founder/team/members/ftm_cofounder", () => json(403, { ok: false, error: "team_role_ceiling", message: TEAM_ROLE_CEILING })]]);
    fireEvent.click(await screen.findByTestId("button-remove-ftm_cofounder"));
    await waitFor(() => expect(destructiveToast("Remove failed")).toBeTruthy());
    expect(destructiveToast("Remove failed")!.description).toBe(TEAM_ROLE_CEILING);
    expect(screen.getByTestId("row-member-ftm_cofounder")).toBeTruthy();
    expect(toast.mock.calls.some(([p]) => (p as { title?: string }).title === "Member removed")).toBe(false);
  });
});

describe("Record requests: a refused fix shows the server's reason", () => {
  it("putting a sector on record refused for a view-only member: the toast carries the server's message", async () => {
    server.other = [
      [`/api/founder/companies/${COMPANY}/record-requests`, () => json(200, { ok: true, openCount: 1, items: [{
        id: "rr_1", investorName: "Pat Holder", roundId: null, flags: ["SECTOR_NOT_ON_RECORD"], note: null, createdAt: "2026-01-02T10:00:00.000Z",
        founderSeenAt: "2026-01-02T11:00:00.000Z", answeredAt: null, resolvedAt: null, status: "seen",
        flagsRemaining: ["SECTOR_NOT_ON_RECORD"], positionUnavailable: false, sourceUnavailable: false, fixLinks: {}, replies: [],
      }] })],
      [`/api/founder/companies/${COMPANY}`, () => json(403, { ok: false, error: "viewer_read_only", message: VIEWER_READ_ONLY })],
    ];
    mount(<RecordRequestsPanel companyId={COMPANY} />);
    fireEvent.change(await screen.findByTestId("record-fix-sector"), { target: { value: "Robotics" } });
    fireEvent.click(screen.getByTestId("record-fix-company-save"));
    await waitFor(() => expect(destructiveToast("Could not update the company record")).toBeTruthy());
    expect(destructiveToast("Could not update the company record")!.description).toBe(VIEWER_READ_ONLY);
    expect(server.calls).toContain(`PATCH /api/founder/companies/${COMPANY}`);
  });
});
