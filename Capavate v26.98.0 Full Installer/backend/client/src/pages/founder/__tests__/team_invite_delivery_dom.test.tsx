/**
 * Release 26.95.0 — an invitation says whether its email went out, the pending invitations list on
 * Company Management shows what the server returns, and the M&A sharing switches say why a save was
 * refused and go back to the stored position.
 *
 * The production pages and component are mounted; `fetch` is the only fake, and the toast is observed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState, type ComponentType } from "react";
import { focusManager } from "@tanstack/react-query";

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
/* The active company; one test changes it. */
const active = vi.hoisted(() => ({ id: "co_w2c_founder" }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }), toast }));
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => active.id,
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
import CompanyManagement from "../CompanyManagement";
import { MaPrivacyConsent } from "@/components/founder/MaPrivacyConsent";
import { RoleProvider } from "@/lib/role";
import { COMPANY, installFetch, json, mount, resetServer, server, type Answer } from "./api_w2_c_founder_harness";

/* The server's words (server/lib/founderTeamStore.ts, server/lib/companyRoleGate.ts). */
const NOT_SENT = "The invitation is saved, but the email could not be sent. To retry, invite the same address again.";
const VIEWER_READ_ONLY = "Your role in this workspace is view-only, so you cannot save changes. Ask the founder, a co-founder or a teammate who can edit to do this step.";

const titled = (title: string) =>
  toast.mock.calls.map(([p]) => p as { title?: string; description?: string; variant?: string }).find((p) => p.title === title);

const invited = (emailSent: boolean): Answer =>
  json(201, { ok: true, invitation: { id: "fti_1", invitedEmail: "new@example.org", sentAt: emailSent ? "2026-11-23T10:00:00.000Z" : null }, emailSent, ...(emailSent ? {} : { message: NOT_SENT }) });

/* Changes the active company and re-renders the page under it (the page is rendered here, so it renders again). */
function WithCompanyChange({ page: Page }: { page: ComponentType }) {
  const [, rerender] = useState(0);
  return (
    <>
      <button data-testid="change-company-page" onClick={() => { active.id = "co_other_page"; rerender((n) => n + 1); }} />
      <Page />
    </>
  );
}
const invitePosts = () =>
  (vi.mocked(fetch).mock.calls as Array<[RequestInfo | URL, RequestInit | undefined]>)
    .filter(([u, i]) => String(u).includes("/api/founder/team/invitations") && i?.method === "POST")
    .map(([, i]) => JSON.parse(String(i!.body)) as { email: string; companyId: string; authorityConfirmed: unknown });

/* Holds the invitation POST until release() is called, so the page can be changed while it is outstanding. */
function holdInvitePost() {
  const inner = globalThis.fetch;
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  vi.stubGlobal("fetch", vi.fn(async (u: RequestInfo | URL, i?: RequestInit) => {
    if (String(u).includes("/api/founder/team/invitations") && i?.method === "POST") await gate;
    return inner(u, i);
  }));
  return { release: () => act(async () => { release(); }) };
}

beforeEach(() => { toast.mockClear(); localStorage.clear(); resetServer(); installFetch(); active.id = "co_w2c_founder"; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

describe("Settings: the invitation toast follows the email", () => {
  function settingsTeam(answer: Answer, withCompanyChange = false) {
    window.history.replaceState({}, "", "/founder/settings?tab=team");
    server.other = [
      ["/api/founder/team/invitations", (_u, init) => (init?.method === "POST" ? answer : json(200, { ok: true, invitations: [] }))],
      ["/api/founder/team/members", () => json(200, { members: [] })],
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
    ];
    mount(<RoleProvider>{withCompanyChange ? <WithCompanyChange page={Settings} /> : <Settings />}</RoleProvider>);
  }
  async function invite() {
    fireEvent.change(await screen.findByTestId("input-invite-email"), { target: { value: "new@example.org" } });
    fireEvent.click(screen.getByTestId("settings-invite-authority-tick"));
    fireEvent.click(screen.getByTestId("button-invite-member"));
  }
  const value = (id: string) => (screen.getByTestId(id) as HTMLInputElement).value;
  const ticked = (id: string) => screen.getByTestId(id).getAttribute("aria-checked") ?? String((screen.getByTestId(id) as HTMLInputElement).checked);

  it("email not sent: the typed address and the confirmation stay, so inviting again is one press", async () => {
    settingsTeam(invited(false));
    await invite();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    expect(value("input-invite-email")).toBe("new@example.org");
    expect(ticked("settings-invite-authority-tick")).toBe("true");
    fireEvent.click(screen.getByTestId("button-invite-member"));
    await waitFor(() => expect(server.calls.filter((c) => c.startsWith("POST") && c.includes("/api/founder/team/invitations")).length).toBe(2));
  });

  it("Settings kept tick (a): not sent, the same address, one press retries with the confirmation", async () => {
    settingsTeam(invited(false));
    await invite();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    fireEvent.click(screen.getByTestId("button-invite-member"));
    await waitFor(() => expect(invitePosts().length).toBe(2));
    expect(invitePosts()[1].email.trim().toLowerCase()).toBe("new@example.org");
    expect(invitePosts()[1].authorityConfirmed).toBe(true);
  });

  it("Settings kept tick (b): not sent, then the address is changed: the tick clears and the invite cannot be sent until it is ticked again", async () => {
    settingsTeam(invited(false));
    await invite();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    expect(ticked("settings-invite-authority-tick")).toBe("true");
    fireEvent.change(screen.getByTestId("input-invite-email"), { target: { value: "other.person@example.org" } });
    expect(ticked("settings-invite-authority-tick")).toBe("false");
    expect(screen.getByTestId("button-invite-member").hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByTestId("button-invite-member"));
    expect(invitePosts().length).toBe(1);
    fireEvent.click(screen.getByTestId("settings-invite-authority-tick"));
    expect(screen.getByTestId("button-invite-member").hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByTestId("button-invite-member"));
    await waitFor(() => expect(invitePosts().length).toBe(2));
    expect(invitePosts()[1].email).toBe("other.person@example.org");
  });

  it("Settings kept tick: a change of case or spaces in the same address keeps it", async () => {
    settingsTeam(invited(false));
    await invite();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    fireEvent.change(screen.getByTestId("input-invite-email"), { target: { value: " New@Example.org " } });
    expect(ticked("settings-invite-authority-tick")).toBe("true");
  });

  it("Settings kept tick (c): not sent, then the company changes: the tick clears", async () => {
    settingsTeam(invited(false), true);
    await invite();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    expect(ticked("settings-invite-authority-tick")).toBe("true");
    fireEvent.click(screen.getByTestId("change-company-page"));
    await waitFor(() => expect(ticked("settings-invite-authority-tick")).toBe("false"));
    expect(screen.getByTestId("button-invite-member").hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByTestId("button-invite-member"));
    expect(invitePosts().length).toBe(1);
  });

  it("Settings (d), as before: tick first, then type an address, and the tick stays", async () => {
    settingsTeam(invited(true));
    const tickBox = await screen.findByTestId("settings-invite-authority-tick");
    fireEvent.click(tickBox);
    fireEvent.change(screen.getByTestId("input-invite-email"), { target: { value: "first@example.org" } });
    fireEvent.change(screen.getByTestId("input-invite-email"), { target: { value: "first.person@example.org" } });
    expect(ticked("settings-invite-authority-tick")).toBe("true");
    expect(screen.getByTestId("button-invite-member").hasAttribute("disabled")).toBe(false);
  });

  it("email sent: the form clears as before", async () => {
    settingsTeam(invited(true));
    await invite();
    await waitFor(() => expect(titled("Invitation sent")).toBeTruthy());
    await waitFor(() => expect(value("input-invite-email")).toBe(""));
    expect(ticked("settings-invite-authority-tick")).toBe("false");
  });

  it("email sent: Invitation sent", async () => {
    settingsTeam(invited(true));
    await invite();
    await waitFor(() => expect(titled("Invitation sent")).toBeTruthy());
    expect(titled("Invitation saved, email not sent")).toBeUndefined();
  });

  it("email not sent: Invitation saved, email not sent, with the server's sentence", async () => {
    settingsTeam(invited(false));
    await invite();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    expect(titled("Invitation saved, email not sent")!.description).toBe(NOT_SENT);
    expect(titled("Invitation saved, email not sent")!.variant).toBe("destructive");
    expect(titled("Invitation sent")).toBeUndefined();
  });
  it("Settings reply after the address changed: not sent, the tick clears, the new address needs a new tick, and the request carried the first address", async () => {
    settingsTeam(invited(false), false);
    const held = holdInvitePost();
    await invite();
    await waitFor(() => expect(invitePosts().length).toBe(1));
    fireEvent.change(screen.getByTestId("input-invite-email"), { target: { value: "other.person@example.org" } });
    await held.release();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    await waitFor(() => expect(ticked("settings-invite-authority-tick")).toBe("false"));
    expect(value("input-invite-email")).toBe("other.person@example.org");
    expect(screen.getByTestId("button-invite-member").hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByTestId("button-invite-member"));
    expect(invitePosts().length).toBe(1);
    expect(invitePosts()[0].email).toBe("new@example.org");
    expect(invitePosts()[0].authorityConfirmed).toBe(true);
  });

  it("Settings reply after the address changed: sent, the tick clears and the box keeps what was typed since", async () => {
    settingsTeam(invited(true), false);
    const held = holdInvitePost();
    await invite();
    await waitFor(() => expect(invitePosts().length).toBe(1));
    fireEvent.change(screen.getByTestId("input-invite-email"), { target: { value: "other.person@example.org" } });
    await held.release();
    await waitFor(() => expect(titled("Invitation sent")).toBeTruthy());
    await waitFor(() => expect(ticked("settings-invite-authority-tick")).toBe("false"));
    expect(value("input-invite-email")).toBe("other.person@example.org");
    expect(screen.getByTestId("button-invite-member").hasAttribute("disabled")).toBe(true);
    expect(invitePosts()[0].email).toBe("new@example.org");
  });

  it("Settings reply after the company changed: not sent, the tick clears and a press sends nothing", async () => {
    settingsTeam(invited(false), true);
    const held = holdInvitePost();
    await invite();
    await waitFor(() => expect(invitePosts().length).toBe(1));
    fireEvent.click(screen.getByTestId("change-company-page"));
    await held.release();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    await waitFor(() => expect(ticked("settings-invite-authority-tick")).toBe("false"));
    expect(screen.getByTestId("button-invite-member").hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByTestId("button-invite-member"));
    expect(invitePosts().length).toBe(1);
    expect(invitePosts()[0].companyId).toBe(COMPANY);
  });

  it("Settings held reply, box untouched: not sent, one press retries with the confirmation", async () => {
    settingsTeam(invited(false), false);
    const held = holdInvitePost();
    await invite();
    await waitFor(() => expect(invitePosts().length).toBe(1));
    await held.release();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    expect(ticked("settings-invite-authority-tick")).toBe("true");
    fireEvent.click(screen.getByTestId("button-invite-member"));
    await waitFor(() => expect(invitePosts().length).toBe(2));
    expect(invitePosts()[1].email).toBe("new@example.org");
    expect(invitePosts()[1].authorityConfirmed).toBe(true);
  });
});

describe("Company Management: the invitation toast and the pending list", () => {
  function companyManagement(answer: Answer, invitations: unknown[] = [], withCompanyChange = false) {
    server.other = [
      ["/api/founder/team/invitations", (_u, init) => (init?.method === "POST" ? answer : json(200, { ok: true, invitations }))],
      ["/api/founder/team/members", () => json(200, { members: [] })],
    ];
    mount(<RoleProvider>{withCompanyChange ? <WithCompanyChange page={CompanyManagement} /> : <CompanyManagement />}</RoleProvider>);
  }
  async function invite() {
    fireEvent.change(await screen.findByTestId("input-invite-email"), { target: { value: "new@example.org" } });
    fireEvent.click(screen.getByTestId("founder-invite-authority-tick"));
    fireEvent.click(screen.getByTestId("button-send-invite"));
  }
  const value = (id: string) => (screen.getByTestId(id) as HTMLInputElement).value;
  const ticked = (id: string) => screen.getByTestId(id).getAttribute("aria-checked") ?? String((screen.getByTestId(id) as HTMLInputElement).checked);

  it("email not sent: the typed address, name and confirmation stay, so inviting again is one press", async () => {
    companyManagement(invited(false));
    fireEvent.change(await screen.findByTestId("input-invite-name"), { target: { value: "New Person" } });
    await invite();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    expect(value("input-invite-email")).toBe("new@example.org");
    expect(value("input-invite-name")).toBe("New Person");
    expect(ticked("founder-invite-authority-tick")).toBe("true");
    expect(screen.getByTestId("button-send-invite").hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByTestId("button-send-invite"));
    await waitFor(() => expect(server.calls.filter((c) => c.startsWith("POST") && c.includes("/api/founder/team/invitations")).length).toBe(2));
  });

  it("Company Management kept tick (a): not sent, the same address, one press retries with the confirmation", async () => {
    companyManagement(invited(false));
    await invite();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    fireEvent.click(screen.getByTestId("button-send-invite"));
    await waitFor(() => expect(invitePosts().length).toBe(2));
    expect(invitePosts()[1].email.trim().toLowerCase()).toBe("new@example.org");
    expect(invitePosts()[1].authorityConfirmed).toBe(true);
  });

  it("Company Management kept tick (b): not sent, then the address is changed: the tick clears and the invite cannot be sent until it is ticked again", async () => {
    companyManagement(invited(false));
    await invite();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    expect(ticked("founder-invite-authority-tick")).toBe("true");
    fireEvent.change(screen.getByTestId("input-invite-email"), { target: { value: "other.person@example.org" } });
    expect(ticked("founder-invite-authority-tick")).toBe("false");
    expect(screen.getByTestId("button-send-invite").hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByTestId("button-send-invite"));
    expect(invitePosts().length).toBe(1);
    fireEvent.click(screen.getByTestId("founder-invite-authority-tick"));
    expect(screen.getByTestId("button-send-invite").hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByTestId("button-send-invite"));
    await waitFor(() => expect(invitePosts().length).toBe(2));
    expect(invitePosts()[1].email).toBe("other.person@example.org");
  });

  it("Company Management kept tick: a change of case or spaces in the same address keeps it", async () => {
    companyManagement(invited(false));
    await invite();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    fireEvent.change(screen.getByTestId("input-invite-email"), { target: { value: " New@Example.org " } });
    expect(ticked("founder-invite-authority-tick")).toBe("true");
  });

  it("Company Management kept tick (c): not sent, then the company changes: the tick clears", async () => {
    companyManagement(invited(false), [], true);
    await invite();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    expect(ticked("founder-invite-authority-tick")).toBe("true");
    fireEvent.click(screen.getByTestId("change-company-page"));
    await waitFor(() => expect(ticked("founder-invite-authority-tick")).toBe("false"));
    expect(screen.getByTestId("button-send-invite").hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByTestId("button-send-invite"));
    expect(invitePosts().length).toBe(1);
  });

  it("Company Management (d), as before: tick first, then type an address, and the tick stays", async () => {
    companyManagement(invited(true));
    const tickBox = await screen.findByTestId("founder-invite-authority-tick");
    fireEvent.click(tickBox);
    fireEvent.change(screen.getByTestId("input-invite-email"), { target: { value: "first@example.org" } });
    fireEvent.change(screen.getByTestId("input-invite-email"), { target: { value: "first.person@example.org" } });
    expect(ticked("founder-invite-authority-tick")).toBe("true");
    expect(screen.getByTestId("button-send-invite").hasAttribute("disabled")).toBe(false);
  });

  it("email sent: the form clears as before", async () => {
    companyManagement(invited(true));
    fireEvent.change(await screen.findByTestId("input-invite-name"), { target: { value: "New Person" } });
    await invite();
    await waitFor(() => expect(titled("Invitation sent")).toBeTruthy());
    await waitFor(() => expect(value("input-invite-email")).toBe(""));
    expect(value("input-invite-name")).toBe("");
    expect(ticked("founder-invite-authority-tick")).toBe("false");
  });

  it("email sent: Invitation sent", async () => {
    companyManagement(invited(true));
    await invite();
    await waitFor(() => expect(titled("Invitation sent")).toBeTruthy());
    expect(titled("Invitation sent")!.description).toBe("Invited new@example.org.");
    expect(titled("Invitation saved, email not sent")).toBeUndefined();
  });

  it("email not sent: Invitation saved, email not sent, with the server's sentence", async () => {
    companyManagement(invited(false));
    await invite();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    expect(titled("Invitation saved, email not sent")!.description).toBe(NOT_SENT);
    expect(titled("Invitation saved, email not sent")!.variant).toBe("destructive");
    expect(titled("Invitation sent")).toBeUndefined();
  });

  it("the pending list shows a sent invitation and one not yet sent, from the keys the server returns", async () => {
    companyManagement(invited(true), [
      { id: "fti_sent", company_id: COMPANY, invited_email: "sent@example.org", role: "member", status: "pending", sent_at: "2026-11-23T10:00:00.000Z" },
      { id: "fti_unsent", company_id: COMPANY, invited_email: "unsent@example.org", role: "viewer", status: "pending", sent_at: null },
    ]);
    const sent = await screen.findByTestId("invite-fti_sent");
    expect(within(sent).getByText("sent@example.org")).toBeTruthy();
    expect(within(sent).getByText("email sent")).toBeTruthy();
    const unsent = screen.getByTestId("invite-fti_unsent");
    expect(within(unsent).getByText("unsent@example.org")).toBeTruthy();
    expect(within(unsent).getByText("email not sent")).toBeTruthy();
    expect(within(unsent).queryByText("pending")).toBeNull();
    expect(screen.queryByTestId("pending-invitations-empty")).toBeNull();
  });

  it("the pending list leaves out accepted and revoked rows; the server reply is unchanged", async () => {
    companyManagement(invited(true), [
      { id: "fti_acc", company_id: COMPANY, invited_email: "accepted@example.org", role: "member", status: "accepted", sent_at: "2026-11-20T10:00:00.000Z" },
      { id: "fti_rev", company_id: COMPANY, invited_email: "revoked@example.org", role: "member", status: "revoked", sent_at: null },
      { id: "fti_sent", company_id: COMPANY, invited_email: "sent@example.org", role: "member", status: "pending", sent_at: "2026-11-23T10:00:00.000Z" },
      { id: "fti_unsent", company_id: COMPANY, invited_email: "unsent@example.org", role: "viewer", status: "pending", sent_at: null },
    ]);
    await screen.findByTestId("invite-fti_sent");
    expect(screen.getByTestId("invite-fti_unsent")).toBeTruthy();
    expect(screen.queryByTestId("invite-fti_acc")).toBeNull();
    expect(screen.queryByTestId("invite-fti_rev")).toBeNull();
    expect(screen.queryByText("accepted@example.org")).toBeNull();
    expect(screen.queryByText("revoked@example.org")).toBeNull();
  });

  it("after the only invitation is accepted, the list shows its empty state", async () => {
    companyManagement(invited(true), [
      { id: "fti_acc", company_id: COMPANY, invited_email: "accepted@example.org", role: "member", status: "accepted", sent_at: "2026-11-20T10:00:00.000Z" },
    ]);
    await waitFor(() => expect(server.calls.some((c) => c.startsWith("GET") && c.includes("/api/founder/team/invitations"))).toBe(true));
    await waitFor(() => expect(screen.getByTestId("pending-invitations-empty").textContent).toBe("No pending invitations."));
    expect(screen.queryByTestId("invite-fti_acc")).toBeNull();
  });
  it("Company Management reply after the address changed: not sent, the tick clears, the new address needs a new tick, and the request carried the first address", async () => {
    companyManagement(invited(false), [], false);
    const held = holdInvitePost();
    await invite();
    await waitFor(() => expect(invitePosts().length).toBe(1));
    fireEvent.change(screen.getByTestId("input-invite-email"), { target: { value: "other.person@example.org" } });
    await held.release();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    await waitFor(() => expect(ticked("founder-invite-authority-tick")).toBe("false"));
    expect(value("input-invite-email")).toBe("other.person@example.org");
    expect(screen.getByTestId("button-send-invite").hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByTestId("button-send-invite"));
    expect(invitePosts().length).toBe(1);
    expect(invitePosts()[0].email).toBe("new@example.org");
    expect(invitePosts()[0].authorityConfirmed).toBe(true);
  });

  it("Company Management reply after the address changed: sent, the tick clears and the box keeps what was typed since", async () => {
    companyManagement(invited(true), [], false);
    const held = holdInvitePost();
    await invite();
    await waitFor(() => expect(invitePosts().length).toBe(1));
    fireEvent.change(screen.getByTestId("input-invite-email"), { target: { value: "other.person@example.org" } });
    await held.release();
    await waitFor(() => expect(titled("Invitation sent")).toBeTruthy());
    expect(titled("Invitation sent")!.description).toBe("Invited new@example.org.");
    await waitFor(() => expect(ticked("founder-invite-authority-tick")).toBe("false"));
    expect(value("input-invite-email")).toBe("other.person@example.org");
    expect(screen.getByTestId("button-send-invite").hasAttribute("disabled")).toBe(true);
    expect(invitePosts()[0].email).toBe("new@example.org");
  });

  it("Company Management reply after the company changed: not sent, the tick clears and a press sends nothing", async () => {
    companyManagement(invited(false), [], true);
    const held = holdInvitePost();
    await invite();
    await waitFor(() => expect(invitePosts().length).toBe(1));
    fireEvent.click(screen.getByTestId("change-company-page"));
    await held.release();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    await waitFor(() => expect(ticked("founder-invite-authority-tick")).toBe("false"));
    expect(screen.getByTestId("button-send-invite").hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByTestId("button-send-invite"));
    expect(invitePosts().length).toBe(1);
    expect(invitePosts()[0].companyId).toBe(COMPANY);
  });

  it("Company Management held reply, box untouched: not sent, one press retries with the confirmation", async () => {
    companyManagement(invited(false), [], false);
    const held = holdInvitePost();
    await invite();
    await waitFor(() => expect(invitePosts().length).toBe(1));
    await held.release();
    await waitFor(() => expect(titled("Invitation saved, email not sent")).toBeTruthy());
    expect(ticked("founder-invite-authority-tick")).toBe("true");
    fireEvent.click(screen.getByTestId("button-send-invite"));
    await waitFor(() => expect(invitePosts().length).toBe(2));
    expect(invitePosts()[1].email).toBe("new@example.org");
    expect(invitePosts()[1].authorityConfirmed).toBe(true);
  });
});

describe("M&A sharing switches: a refused save says why and the switch goes back", () => {
  const STORED = { shareWithCollective: false, shareWithChapter: true, shareWithAdvisors: true, redactNarrativeFromAggregates: true };
  function privacy(put: Answer) {
    server.other = [[`/api/collective/companies/${COMPANY}/ma-privacy`, (_u, init) => (init?.method === "PUT" ? put : json(200, { companyId: COMPANY, maPrivacy: STORED }))]];
    mount(<MaPrivacyConsent />);
  }
  const checked = (id: string) => screen.getByTestId(id).getAttribute("aria-checked");
  /* The switches can be changed only once the read has answered. */
  const readAnswered = () => waitFor(() => expect(screen.getByTestId("switch-share-collective").hasAttribute("disabled")).toBe(false));

  it("refused for a view-only member: Couldn't save., the server's sentence, and the switch back at the stored value", async () => {
    privacy(json(403, { ok: false, error: "viewer_read_only", message: VIEWER_READ_ONLY }));
    await readAnswered();
    expect(checked("switch-share-collective")).toBe("false");
    fireEvent.click(screen.getByTestId("switch-share-collective"));
    await waitFor(() => expect(screen.getByTestId("ma-privacy-error")).toBeTruthy());
    expect(screen.getByTestId("ma-privacy-error").textContent).toBe("Couldn't save.");
    expect(screen.getByTestId("ma-privacy-error-detail").textContent).toBe(VIEWER_READ_ONLY);
    expect(checked("switch-share-collective")).toBe("false");
    expect(server.calls).toContain(`PUT /api/collective/companies/${COMPANY}/ma-privacy`);
  });

  it("a failed request with no answer: Couldn't save. and the switch back at the stored value", async () => {
    privacy("network");
    await readAnswered();
    fireEvent.click(screen.getByTestId("switch-share-chapter"));
    await waitFor(() => expect(screen.getByTestId("ma-privacy-error")).toBeTruthy());
    expect(checked("switch-share-chapter")).toBe("true");
  });

  it("a successful save is unchanged: Saved., and the switch stays where it was put", async () => {
    privacy(json(200, { ok: true }));
    await readAnswered();
    fireEvent.click(screen.getByTestId("switch-share-collective"));
    await waitFor(() => expect(screen.getByTestId("ma-privacy-saved")).toBeTruthy());
    expect(screen.getByTestId("ma-privacy-saved").textContent).toBe("Saved.");
    expect(checked("switch-share-collective")).toBe("true");
    expect(screen.queryByTestId("ma-privacy-error")).toBeNull();
    expect(screen.queryByTestId("ma-privacy-error-detail")).toBeNull();
  });
});

describe("M&A sharing switches: only a value the server confirmed is ever shown after a save answers", () => {
  /* Differs from the component's defaults on every switch, so a default can never pass for it. */
  const STORED = { shareWithCollective: true, shareWithChapter: false, shareWithAdvisors: false, redactNarrativeFromAggregates: false };
  const OTHER = { shareWithCollective: false, shareWithChapter: true, shareWithAdvisors: false, redactNarrativeFromAggregates: true };
  type Pending = { method: string; url: string; body: unknown; answer: (a: { status: number; body: unknown } | "network") => void };
  let pending: Pending[] = [];
  beforeEach(() => {
    pending = [];
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      server.calls.push(`${init?.method ?? "GET"} ${url}`);
      if (!url.includes("/ma-privacy")) return Promise.resolve(new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } }));
      return new Promise<Response>((resolve, reject) => {
        pending.push({
          method: init?.method ?? "GET",
          url,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
          answer: (a) => (a === "network" ? reject(new TypeError("Failed to fetch")) : resolve(new Response(JSON.stringify(a.body), { status: a.status, headers: { "Content-Type": "application/json" } }))),
        });
      });
    }));
  });
  const checked = (id: string) => screen.getByTestId(id).getAttribute("aria-checked");
  const waitingFor = async (method: string, company = COMPANY) => {
    await waitFor(() => expect(pending.some((p) => p.method === method && p.url.includes(company))).toBe(true));
    const i = pending.findIndex((p) => p.method === method && p.url.includes(company));
    return pending.splice(i, 1)[0];
  };
  const answer = async (p: Pending, a: { status: number; body: unknown } | "network") => { await act(async () => { p.answer(a); }); };
  const puts = () => server.calls.filter((c) => c.startsWith("PUT"));
  const SWITCHES = ["switch-share-collective", "switch-share-chapter", "switch-share-advisors", "switch-redact-narrative"];

  it("read slow, then a click: the switches cannot be changed and nothing is saved from the defaults", async () => {
    mount(<MaPrivacyConsent />);
    const read = await waitingFor("GET");
    expect(screen.getByTestId("switch-share-collective").hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByTestId("switch-share-collective"));
    fireEvent.click(screen.getByTestId("switch-share-chapter"));
    expect(puts()).toEqual([]);
    await answer(read, { status: 200, body: { companyId: COMPANY, maPrivacy: STORED } });
    await waitFor(() => expect(screen.getByTestId("switch-share-collective").hasAttribute("disabled")).toBe(false));
    expect(checked("switch-share-collective")).toBe("true");
    expect(checked("switch-share-chapter")).toBe("false");
    expect(puts()).toEqual([]);
  });

  it("save refused: the switch returns to the value the server confirmed, with the server's sentence", async () => {
    mount(<MaPrivacyConsent />);
    await answer(await waitingFor("GET"), { status: 200, body: { companyId: COMPANY, maPrivacy: STORED } });
    await waitFor(() => expect(checked("switch-share-chapter")).toBe("false"));
    fireEvent.click(screen.getByTestId("switch-share-chapter"));
    const save = await waitingFor("PUT");
    expect(save.body).toEqual({ ...STORED, shareWithChapter: true });
    expect(checked("switch-share-chapter")).toBe("true");
    await answer(save, { status: 403, body: { ok: false, error: "viewer_read_only", message: VIEWER_READ_ONLY } });
    await waitFor(() => expect(screen.getByTestId("ma-privacy-error-detail").textContent).toBe(VIEWER_READ_ONLY));
    expect(screen.getByTestId("ma-privacy-error").textContent).toBe("Couldn't save.");
    expect(checked("switch-share-chapter")).toBe("false");
    expect(checked("switch-share-collective")).toBe("true");
  });

  /* Second fold, closing check: one save at a time. These replace the three
     "two quick changes" tests: a second change can no longer be made while
     the first save is in flight, so overlapping saves cannot happen. */
  it("one save at a time: while a save is outstanding the four switches are disabled and a second click sends no request", async () => {
    mount(<MaPrivacyConsent />);
    await answer(await waitingFor("GET"), { status: 200, body: { companyId: COMPANY, maPrivacy: STORED } });
    await waitFor(() => expect(checked("switch-share-advisors")).toBe("false"));
    fireEvent.click(screen.getByTestId("switch-share-advisors"));
    const first = await waitingFor("PUT");
    for (const id of SWITCHES) expect(screen.getByTestId(id).hasAttribute("disabled"), id).toBe(true);
    fireEvent.click(screen.getByTestId("switch-redact-narrative"));
    fireEvent.click(screen.getByTestId("switch-share-collective"));
    expect(puts().length).toBe(1);
    expect(checked("switch-share-advisors")).toBe("true");
    expect(checked("switch-redact-narrative")).toBe("false");
    await answer(first, { status: 200, body: { ok: true, companyId: COMPANY, maPrivacy: { ...STORED, shareWithAdvisors: true } } });
    await waitFor(() => expect(screen.getByTestId("ma-privacy-saved").textContent).toBe("Saved."));
    expect(puts().length).toBe(1);
  });

  it("after a save answers the switches are enabled again, and the next change sends one request carrying the confirmed first change", async () => {
    mount(<MaPrivacyConsent />);
    await answer(await waitingFor("GET"), { status: 200, body: { companyId: COMPANY, maPrivacy: STORED } });
    await waitFor(() => expect(checked("switch-share-advisors")).toBe("false"));
    fireEvent.click(screen.getByTestId("switch-share-advisors"));
    await answer(await waitingFor("PUT"), { status: 200, body: { ok: true, companyId: COMPANY, maPrivacy: { ...STORED, shareWithAdvisors: true } } });
    await waitFor(() => expect(screen.getByTestId("switch-redact-narrative").hasAttribute("disabled")).toBe(false));
    for (const id of SWITCHES) expect(screen.getByTestId(id).hasAttribute("disabled"), id).toBe(false);
    fireEvent.click(screen.getByTestId("switch-redact-narrative"));
    const second = await waitingFor("PUT");
    expect(puts().length).toBe(2);
    expect(second.body).toEqual({ ...STORED, shareWithAdvisors: true, redactNarrativeFromAggregates: true });
    await answer(second, { status: 200, body: { ok: true, companyId: COMPANY, maPrivacy: second.body } });
    await waitFor(() => expect(screen.getByTestId("switch-redact-narrative").hasAttribute("disabled")).toBe(false));
    expect(checked("switch-share-advisors")).toBe("true");
    expect(checked("switch-redact-narrative")).toBe("true");
  });

  it("after a refused save the switches are enabled again at the confirmed value, and the next change does not carry the refused one", async () => {
    mount(<MaPrivacyConsent />);
    await answer(await waitingFor("GET"), { status: 200, body: { companyId: COMPANY, maPrivacy: STORED } });
    await waitFor(() => expect(checked("switch-share-advisors")).toBe("false"));
    fireEvent.click(screen.getByTestId("switch-share-advisors"));
    await answer(await waitingFor("PUT"), { status: 403, body: { ok: false, error: "viewer_read_only", message: VIEWER_READ_ONLY } });
    await waitFor(() => expect(screen.getByTestId("ma-privacy-error-detail").textContent).toBe(VIEWER_READ_ONLY));
    for (const id of SWITCHES) expect(screen.getByTestId(id).hasAttribute("disabled"), id).toBe(false);
    expect(checked("switch-share-advisors")).toBe("false");
    fireEvent.click(screen.getByTestId("switch-redact-narrative"));
    const second = await waitingFor("PUT");
    expect(second.body).toEqual({ ...STORED, redactNarrativeFromAggregates: true });
    await answer(second, "network");
    await waitFor(() => expect(screen.getByTestId("ma-privacy-error").textContent).toBe("Couldn't save."));
    expect(checked("switch-redact-narrative")).toBe("false");
    expect(checked("switch-share-collective")).toBe("true");
  });

  it("a change of company while Couldn't save. is showing: the other company shows its own confirmed switches and no error line", async () => {
    function WithCompanySwitch() {
      const [, rerender] = useState(0);
      return (
        <>
          <button data-testid="change-company" onClick={() => { active.id = "co_other"; rerender((n) => n + 1); }} />
          <MaPrivacyConsent />
        </>
      );
    }
    mount(<WithCompanySwitch />);
    await answer(await waitingFor("GET"), { status: 200, body: { companyId: COMPANY, maPrivacy: STORED } });
    await waitFor(() => expect(checked("switch-share-chapter")).toBe("false"));
    fireEvent.click(screen.getByTestId("switch-share-chapter"));
    await answer(await waitingFor("PUT"), { status: 403, body: { ok: false, error: "viewer_read_only", message: VIEWER_READ_ONLY } });
    await waitFor(() => expect(screen.getByTestId("ma-privacy-error").textContent).toBe("Couldn't save."));
    expect(screen.getByTestId("ma-privacy-error-detail").textContent).toBe(VIEWER_READ_ONLY);
    fireEvent.click(screen.getByTestId("change-company"));
    expect(screen.queryByTestId("ma-privacy-error")).toBeNull();
    expect(screen.queryByTestId("ma-privacy-error-detail")).toBeNull();
    await answer(await waitingFor("GET", "co_other"), { status: 200, body: { companyId: "co_other", maPrivacy: OTHER } });
    await waitFor(() => expect(screen.getByTestId("switch-share-collective").hasAttribute("disabled")).toBe(false));
    expect(checked("switch-share-collective")).toBe("false");
    expect(checked("switch-share-chapter")).toBe("true");
    expect(checked("switch-share-advisors")).toBe("false");
    expect(checked("switch-redact-narrative")).toBe("true");
    expect(screen.queryByTestId("ma-privacy-error")).toBeNull();
    expect(screen.queryByTestId("ma-privacy-saved")).toBeNull();
  });

  it("the read fails: the card says the switches are locked and why; a later successful read removes the sentence and unlocks them", async () => {
    mount(<MaPrivacyConsent />);
    await answer(await waitingFor("GET"), { status: 500, body: { ok: false, error: "read_failed" } });
    await waitFor(() => expect(screen.getByTestId("ma-privacy-read-error").textContent).toBe(
      "Your sharing settings could not be loaded, so the switches are locked. Reload the page to try again.",
    ));
    for (const id of SWITCHES) expect(screen.getByTestId(id).hasAttribute("disabled"), id).toBe(true);
    expect(puts()).toEqual([]);
    // The query library's own refetch (the window regaining focus); the component adds no fetch.
    act(() => { focusManager.setFocused(false); });
    act(() => { focusManager.setFocused(true); });
    await answer(await waitingFor("GET"), { status: 200, body: { companyId: COMPANY, maPrivacy: STORED } });
    await waitFor(() => expect(screen.queryByTestId("ma-privacy-read-error")).toBeNull());
    for (const id of SWITCHES) expect(screen.getByTestId(id).hasAttribute("disabled"), id).toBe(false);
    expect(checked("switch-share-collective")).toBe("true");
    act(() => { focusManager.setFocused(undefined); });
  });

  it("the read is refused (403, not a Collective member): the card says the switches are locked and gives the server's sentence, with no promise to reload", async () => {
    const MEMBER = "Your account isn't an active Collective member yet. If you applied recently, an admin still needs to approve your membership.";
    mount(<MaPrivacyConsent />);
    await answer(await waitingFor("GET"), { status: 403, body: { ok: false, error: "not_collective_member", message: MEMBER } });
    await waitFor(() => expect(screen.getByTestId("ma-privacy-read-error").textContent).toBe(
      "Your sharing settings could not be loaded, so the switches are locked.",
    ));
    expect(screen.getByTestId("ma-privacy-read-error").textContent).not.toContain("Reload");
    expect(screen.getByTestId("ma-privacy-read-error-detail").textContent).toBe(MEMBER);
    for (const id of SWITCHES) expect(screen.getByTestId(id).hasAttribute("disabled"), id).toBe(true);
    expect(puts()).toEqual([]);
  });

  it("the read fails with a server error: the single sentence that says to reload, and no detail line", async () => {
    mount(<MaPrivacyConsent />);
    await answer(await waitingFor("GET"), { status: 500, body: { ok: false, error: "read_failed", message: "The database is unavailable." } });
    await waitFor(() => expect(screen.getByTestId("ma-privacy-read-error").textContent).toBe(
      "Your sharing settings could not be loaded, so the switches are locked. Reload the page to try again.",
    ));
    expect(screen.queryByTestId("ma-privacy-read-error-detail")).toBeNull();
    for (const id of SWITCHES) expect(screen.getByTestId(id).hasAttribute("disabled"), id).toBe(true);
  });

  it("the read fails with no answer (network): the single sentence that says to reload, and no detail line", async () => {
    mount(<MaPrivacyConsent />);
    await answer(await waitingFor("GET"), "network");
    await waitFor(() => expect(screen.getByTestId("ma-privacy-read-error").textContent).toBe(
      "Your sharing settings could not be loaded, so the switches are locked. Reload the page to try again.",
    ));
    expect(screen.queryByTestId("ma-privacy-read-error-detail")).toBeNull();
    for (const id of SWITCHES) expect(screen.getByTestId(id).hasAttribute("disabled"), id).toBe(true);
  });

  it("a change of company: the other company shows its own confirmed values, and a late refusal for the first changes nothing there", async () => {
    function WithCompanySwitch() {
      const [, rerender] = useState(0);
      return (
        <>
          <button data-testid="change-company" onClick={() => { active.id = "co_other"; rerender((n) => n + 1); }} />
          <MaPrivacyConsent />
        </>
      );
    }
    mount(<WithCompanySwitch />);
    await answer(await waitingFor("GET"), { status: 200, body: { companyId: COMPANY, maPrivacy: STORED } });
    await waitFor(() => expect(checked("switch-share-chapter")).toBe("false"));
    fireEvent.click(screen.getByTestId("switch-share-chapter"));
    const save = await waitingFor("PUT");
    fireEvent.click(screen.getByTestId("change-company"));
    const otherRead = await waitingFor("GET", "co_other");
    expect(screen.getByTestId("switch-share-collective").hasAttribute("disabled")).toBe(true);
    await answer(otherRead, { status: 200, body: { companyId: "co_other", maPrivacy: OTHER } });
    await waitFor(() => expect(checked("switch-share-collective")).toBe("false"));
    expect(checked("switch-share-chapter")).toBe("true");
    expect(checked("switch-redact-narrative")).toBe("true");
    // The first company's save is still outstanding: one save at a time.
    expect(screen.getByTestId("switch-share-collective").hasAttribute("disabled")).toBe(true);
    await answer(save, { status: 403, body: { ok: false, error: "viewer_read_only", message: VIEWER_READ_ONLY } });
    await waitFor(() => expect(screen.getByTestId("switch-share-collective").hasAttribute("disabled")).toBe(false));
    expect(checked("switch-share-collective")).toBe("false");
    expect(screen.queryByTestId("ma-privacy-error")).toBeNull();
    expect(checked("switch-share-chapter")).toBe("true");
    expect(puts()).toEqual([`PUT /api/collective/companies/${COMPANY}/ma-privacy`]);
  });
});
