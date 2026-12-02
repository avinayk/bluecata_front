/**
 * Release 26.97.0 · the two tables of the partner Team page scroll sideways on a phone.
 *
 * The real `PartnerTeam` is drawn. Only the transport, the shell frame, the toast and the identity hook are stubbed;
 * nothing is asked of a live server. Only the class lists and the column headers are read. A class list is compared
 * as a set of tokens, so the order in which the classes are written does not matter.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerTeam from "../PartnerTeam";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/partner/useRequirePartnerRole", async () => {
  const actual = await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>(
    "@/lib/partner/useRequirePartnerRole",
  );
  return {
    ...actual,
    useRequirePartnerRole: () => ({
      ready: true,
      error: null,
      unavailable: false,
      retry: () => undefined,
      identity: {
        partnerId: "ac_consortium_partner_r97",
        tier: "gold",
        subRole: "managing_partner",
        identity: { userId: "u_r97_self", email: "self@example.com", name: "R97 Partner" },
      },
    }),
  };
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

function member(userId: string, subRole: string) {
  return {
    id: `m_${userId}`,
    userId,
    subRole,
    status: "active",
    joinedAt: "2026-01-01T00:00:00.000Z",
    name: `Person ${userId}`,
    email: `${userId}@example.com`,
    mobile: null,
    contactEmail: null,
    positionNote: null,
    title: null,
  };
}
const TEAM = {
  members: [member("u_r97_self", "managing_partner"), member("u_r97_assoc", "associate")],
  invitations: [
    { id: "inv_r97_one", invitedEmail: "invited@example.com", subRole: "viewer", title: null, expiresAt: "2027-01-01T00:00:00.000Z", redeemedAt: null },
  ],
  seatLimit: 10,
  activeSeats: 2,
  pendingCount: 1,
};

const tokens = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
function expectClasses(el: Element | null | undefined, has: string[], lacks: string[]) {
  expect(el, "the element is on the page").toBeTruthy();
  const list = tokens(el);
  for (const c of has) expect(list, `class ${c} in "${list.join(" ")}"`).toContain(c);
  for (const c of lacks) expect(list, `class ${c} in "${list.join(" ")}"`).not.toContain(c);
}
const headersOf = (table: HTMLElement) => Array.from(table.querySelectorAll("thead th")).map((th) => th.textContent ?? "");

beforeEach(() => {
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (url === "/api/partner/me/team" && method === "GET") return jsonResponse(TEAM);
    if (url.startsWith("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      return jsonResponse({ ok: true, records: {}, missing: keys });
    }
    return jsonResponse({});
  });
});
afterEach(() => {
  cleanup();
});

describe("r97 · Team: the members table and the pending invitations table scroll sideways on a phone", () => {
  it("the box around each table has overflow-x-auto and not overflow-hidden, keeps rounded-lg and border, and every column header is still there", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <PartnerTeam />
      </QueryClientProvider>,
    );
    await screen.findByTestId("member-u_r97_self");

    const members = screen.getByTestId("members-table");
    expectClasses(members.parentElement, ["overflow-x-auto", "rounded-lg", "border", "bg-white", "mb-6"], ["overflow-hidden"]);
    expect(headersOf(members)).toEqual(["Member", "Contact", "Title", "Access", "Status", ""]);
    /* The header strip above the table is still inside the same box. */
    expect(members.parentElement?.firstElementChild?.textContent).toBe("Members");

    const pending = screen.getByTestId("invitations-table");
    expectClasses(pending.parentElement, ["overflow-x-auto", "rounded-lg", "border", "bg-white"], ["overflow-hidden"]);
    expect(headersOf(pending)).toEqual(["Email", "Title", "Access", "Expires"]);
    expect(pending.parentElement?.firstElementChild?.textContent).toBe("Pending invitations");
    expect(pending.querySelector("tbody")?.textContent).toContain("invited@example.com");

    /* No box of the page still cuts its content off. */
    expect(screen.getByTestId("shell-body").querySelectorAll(".overflow-hidden").length).toBe(0);
  });
});
