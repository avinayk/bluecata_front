/**
 * Wave 6 COL-02 — the membership summary classifies its refusals.
 *
 * Production CollectiveMembership is mounted; only the HTTP boundary is faked.
 *   · confirmed non-member → "You are not a Collective member yet." with Apply,
 *     no summary read, Contact Admin kept;
 *   · member whose summary read answers 400 → the "not available on this page"
 *     sentence with a link to Collective Membership, no refresh banner;
 *   · 5xx and transport failure → the red refresh banner stays.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  calls: [] as string[],
  gate: null as Record<string, unknown> | null,
  mine: null as null | { status: number } | "transport" | Record<string, unknown>,
}));

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (_m: string, url: string) => {
      h.calls.push(url);
      if (url === "/api/collective/gate-state") return { json: async () => h.gate } as unknown as Response;
      if (url === "/api/subscriptions/mine") {
        if (h.mine === "transport") throw new TypeError("Failed to fetch");
        if (h.mine && typeof h.mine === "object" && "status" in h.mine && typeof h.mine.status === "number") {
          throw new actual.ApiError(h.mine.status, "refused", "", {});
        }
        return { json: async () => h.mine } as unknown as Response;
      }
      throw new Error(`no fixture for ${url}`);
    },
  };
});
vi.mock("wouter", () => ({
  Link: ({ children, href, ...rest }: { children?: unknown; href: string }) => (
    <a href={href} {...rest}>
      {children as never}
    </a>
  ),
}));

import CollectiveMembership from "@/pages/collective/CollectiveMembership";

const MEMBER = { ok: true, isMember: true, accessAllowed: true, denialReason: null };
const NON_MEMBER = { ok: true, isMember: false, accessAllowed: false, denialReason: "not_collective_member" };

function mount(): void {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={qc}>
      <CollectiveMembership />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  h.calls.length = 0;
});
afterEach(() => cleanup());

describe("Wave 6 COL-02 — membership summary refusal classification", () => {
  it("confirmed non-member: the not-a-member notice with Apply, no summary read, Contact Admin kept, no refresh banner", async () => {
    h.gate = NON_MEMBER;
    h.mine = null;
    mount();
    await waitFor(() => expect(screen.getByTestId("collective-not-member-notice")).toBeTruthy());
    expect(screen.getByTestId("collective-not-member-notice").textContent).toContain("You are not a Collective member yet.");
    expect(screen.getByTestId("link-collective-apply").getAttribute("href")).toBe("/investor/apply-to-collective");
    expect(screen.getByTestId("button-contact-admin")).toBeTruthy();
    expect(screen.queryByTestId("error-membership")).toBeNull();
    expect(h.calls).not.toContain("/api/subscriptions/mine");
  });

  it("member whose summary read answers 400: the not-available sentence and the link, no refresh banner", async () => {
    h.gate = MEMBER;
    h.mine = { status: 400 };
    mount();
    await waitFor(() => expect(screen.getByTestId("membership-summary-unavailable")).toBeTruthy());
    expect(screen.getByTestId("membership-summary-unavailable").textContent).toContain(
      "Your membership billing summary is not available on this page. Open Collective Membership for your membership details.",
    );
    expect(screen.getByTestId("link-open-collective-membership").getAttribute("href")).toBe("/collective/membership");
    expect(screen.queryByTestId("error-membership")).toBeNull();
    expect(screen.queryByTestId("collective-not-member-notice")).toBeNull();
    /* AM-W6-17: a confirmed member is not also told "No membership found". */
    expect(screen.queryByTestId("empty-membership")).toBeNull();
    expect(screen.queryByText("No membership found")).toBeNull();
  });

  it("member whose summary read answers 500: the red refresh banner stays", async () => {
    h.gate = MEMBER;
    h.mine = { status: 500 };
    mount();
    await waitFor(() => expect(screen.getByTestId("error-membership")).toBeTruthy());
    expect(screen.getByTestId("error-membership").textContent).toContain("Failed to load membership data. Please refresh.");
    expect(screen.queryByTestId("membership-summary-unavailable")).toBeNull();
    expect(screen.queryByTestId("empty-membership")).toBeNull();
  });

  it("transport failure: the red refresh banner stays", async () => {
    h.gate = MEMBER;
    h.mine = "transport";
    mount();
    await waitFor(() => expect(screen.getByTestId("error-membership")).toBeTruthy());
    expect(screen.queryByTestId("membership-summary-unavailable")).toBeNull();
  });

  it("allowed member with a summary: the renewal date still renders", async () => {
    h.gate = MEMBER;
    h.mine = {
      companyId: "co_1",
      status: "active",
      plan: "standard",
      annualAmountMinor: 120000,
      currency: "USD",
      renewsOn: "2026-06-15",
      cardLast4: null,
      invoicesCount: 0,
      version: 1,
    };
    mount();
    await waitFor(() => expect(screen.getByTestId("text-renewal-date")).toBeTruthy());
    expect(screen.queryByTestId("error-membership")).toBeNull();
  });
});
