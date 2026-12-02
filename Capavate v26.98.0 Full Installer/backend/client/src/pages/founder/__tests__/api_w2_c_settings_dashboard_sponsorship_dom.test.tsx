/**
 * Partner Integration API hub · Wave 2 · Group C · item 2 · the two pages that carry a sponsorship notice,
 * mounted as the real pages: Settings shows the end date block on its Billing and Subscription tab while a
 * partner's sponsorship is running, and the dashboard shows the held notice above its first section while
 * the sponsorship is held. Without a sponsorship both pages are as they were.
 *
 * The production pages are mounted; `fetch` is the only fake.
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
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => {} }), toast: () => {} }));

import Settings from "../Settings";
import Dashboard from "../Dashboard";
import { RoleProvider } from "@/lib/role";
import {
  COMPANY, END_DATE_BODY, END_DATE_TITLE, HELD_BODY, HELD_TITLE, NOT_FOUND, UNAVAILABLE,
  installFetch, json, mount, notice, resetServer, server, settle, sponsorshipReads, type Answer,
} from "./api_w2_c_founder_harness";

function settings(sponsorship: Answer, tab: string | null = "billing-subscription") {
  window.history.replaceState({}, "", tab ? `/founder/settings?tab=${tab}` : "/founder/settings");
  server.sponsorship = sponsorship;
  server.other = [
    ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
    ["/api/founder/profile", () => json(200, { profile: { stage: "seed" } })],
  ];
  return mount(<RoleProvider><Settings /></RoleProvider>);
}

function dashboard(sponsorship: Answer) {
  window.history.replaceState({}, "", "/founder/dashboard");
  server.sponsorship = sponsorship;
  server.other = [
    ["/api/auth/me", () => json(200, { id: "u_f", displayName: "Founder", role: "founder" })],
    ["/api/founder/profile/completion", () => json(200, { percent: 50, missing: [] })],
    ["/api/founder/dataroom/engagement", () => json(200, { topDocs: [], investors: [] })],
    ["attribution", () => json(200, { attributedPartner: null })],
    ["/api/", () => json(200, [])],
  ];
  return mount(<RoleProvider><Dashboard /></RoleProvider>);
}

beforeEach(() => { localStorage.clear(); resetServer(); installFetch(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

describe("Settings, Billing and Subscription tab", () => {
  it("a running sponsorship: the end date block sits between the tab's introduction and the Refresh button", async () => {
    settings(notice("active"));
    expect((await screen.findByTestId("sponsorship-end-date-settings-title")).textContent).toBe(END_DATE_TITLE);
    expect(screen.getByTestId("sponsorship-end-date-settings-body").textContent).toBe(END_DATE_BODY);
    const block = screen.getByTestId("sponsorship-end-date-settings");
    const refresh = screen.getByTestId("button-refresh-billing");
    const plan = screen.getByTestId("card-billing-current-plan");
    expect(block.compareDocumentPosition(refresh) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(block.compareDocumentPosition(plan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(block.parentElement).toBe(refresh.parentElement?.parentElement);
    expect(sponsorshipReads()).toEqual([`GET /api/companies/${COMPANY}/sponsorship-notice`]);
  });

  it("the tab keeps everything it had: the three cards and the Manage link", async () => {
    settings(notice("active"));
    await screen.findByTestId("sponsorship-end-date-settings");
    for (const id of ["card-billing-current-plan", "card-billing-payment-method", "card-billing-pending-request", "button-refresh-billing", "button-connect-billing"]) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
  });

  it("no sponsorship, a failed read, or a sponsorship that is not running: the tab as it was, with no block", async () => {
    for (const answer of [NOT_FOUND, UNAVAILABLE, json(500, {}), "network" as const, "pending" as const, notice("held"), notice("ended"), notice("revoked")]) {
      settings(answer);
      await screen.findByTestId("card-billing-current-plan");
      await settle();
      expect(screen.queryByTestId("sponsorship-end-date-settings")).toBeNull();
      expect(screen.getByTestId("button-refresh-billing")).toBeTruthy();
      cleanup();
    }
  });

  it("the block belongs to the billing tab: another tab does not show it, and opening the billing tab does", async () => {
    settings(notice("active"), null);
    await screen.findByTestId("tab-billing");
    await settle();
    expect(screen.queryByTestId("sponsorship-end-date-settings")).toBeNull();
    const tab = screen.getByTestId("tab-billing");
    fireEvent.mouseDown(tab, { button: 0 });
    fireEvent.click(tab);
    expect((await screen.findByTestId("sponsorship-end-date-settings-body")).textContent).toBe(END_DATE_BODY);
  });
});

describe("the founder dashboard", () => {
  it("a held sponsorship: the notice is the first thing in the page body, above the first section", async () => {
    dashboard(notice("held"));
    expect((await screen.findByTestId("sponsorship-held-notice-title")).textContent).toBe(HELD_TITLE);
    expect(screen.getByTestId("sponsorship-held-notice-body").textContent).toBe(HELD_BODY);
    const held = screen.getByTestId("sponsorship-held-notice");
    const grid = screen.getByTestId("bento-grid-founder-dashboard");
    expect(held.nextElementSibling).toBe(grid);
    expect(held.previousElementSibling).toBeNull();
    expect(sponsorshipReads()).toEqual([`GET /api/companies/${COMPANY}/sponsorship-notice`]);
  });

  it("hiding the notice leaves the dashboard as it was", async () => {
    dashboard(notice("held"));
    fireEvent.click(await screen.findByTestId("button-sponsorship-held-notice-dismiss"));
    expect(screen.queryByTestId("sponsorship-held-notice")).toBeNull();
    expect(screen.getByTestId("bento-grid-founder-dashboard").previousElementSibling).toBeNull();
    expect(screen.getByTestId("button-new-round")).toBeTruthy();
  });

  it("no sponsorship, a failed read, or a sponsorship that is not held: the dashboard as it was, with no notice", async () => {
    for (const answer of [NOT_FOUND, UNAVAILABLE, json(500, {}), "network" as const, "pending" as const, notice("active"), notice("ended"), notice("revoked")]) {
      dashboard(answer);
      const grid = await screen.findByTestId("bento-grid-founder-dashboard");
      await waitFor(() => expect(sponsorshipReads().length).toBe(1));
      await settle();
      expect(screen.queryByTestId("sponsorship-held-notice")).toBeNull();
      expect(grid.previousElementSibling).toBeNull();
      cleanup();
      server.calls = [];
    }
  });
});
