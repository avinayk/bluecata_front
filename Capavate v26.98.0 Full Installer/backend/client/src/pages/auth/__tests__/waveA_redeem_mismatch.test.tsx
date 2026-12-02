/**
 * WAVE A §5.10 — Redeem.tsx recipient-bound recovery (INVITED_ACCOUNT_MISMATCH).
 * Real Redeem + real UI controls + real apiRequest/ApiError parsing; only the
 * transport (fetch), navigation and role/toast side effects are mocked.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Redeem from "../Redeem";

const { navigate, setRole, toast } = vi.hoisted(() => ({ navigate: vi.fn(), setRole: vi.fn(), toast: vi.fn() }));
vi.mock("wouter", () => ({
  useLocation: () => ["/auth/redeem", navigate],
  Link: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/lib/role", () => ({ useRole: () => ({ setRole }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }), toast }));

const token = "wavea-mismatch-fixture";
let redeemStatus = 403;
let redeemBody: unknown = { ok: false, error: "INVITED_ACCOUNT_MISMATCH", message: "This invitation was sent to a different account." };
let logoutStatus = 200;
let fetchMock: ReturnType<typeof vi.fn>;
let qc: QueryClient;

const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const posts = (suffix: string) =>
  fetchMock.mock.calls.filter(([url, o]) => o?.method === "POST" && String(url).endsWith(suffix));

function mount(search: string) {
  window.history.replaceState({}, "", `/auth/redeem${search}`);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}><Redeem /></QueryClientProvider>);
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  redeemStatus = 403;
  redeemBody = { ok: false, error: "INVITED_ACCOUNT_MISMATCH", message: "This invitation was sent to a different account." };
  logoutStatus = 200;
  fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    const u = String(url);
    if (u.includes("/api/auth/redeem/preview")) {
      return response({
        ok: true, existingAccount: true,
        invitation: {
          kind: "investor", roundId: "rnd_fixture", companyId: "co_fixture", companyName: "Fixture Company",
          inviteeEmail: "invited@test.example", inviteeName: "Invited Investor",
          expiresAt: new Date(Date.now() + 86_400_000).toISOString(), roundLabel: "Seed",
        },
      });
    }
    if (u.endsWith("/api/auth/redeem") && options?.method === "POST") return response(redeemBody, redeemStatus);
    if (u.endsWith("/api/auth/logout") && options?.method === "POST") {
      return response(logoutStatus === 200 ? { ok: true } : { ok: false, error: "LOGOUT_STATE_UNAVAILABLE" }, logoutStatus);
    }
    if (u.includes("/api/auth/me")) return response({ isAuthed: false });
    throw new Error(`Unexpected local fixture request: ${u}`);
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  qc?.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("WAVE A · Redeem.tsx INVITED_ACCOUNT_MISMATCH recovery", () => {
  it("continue=1 return trip: mismatch copy + button render; NO automatic logout", async () => {
    mount(`?token=${token}&continue=1`);
    const text = await screen.findByTestId("text-redeem-recipient-mismatch");
    expect(text.textContent).toContain("different account");
    expect(text.textContent).toContain("Sign out, then sign in as the invited account");
    const button = screen.getByTestId("button-redeem-signout-signin-invited");
    expect(button.textContent).toBe("Sign out and sign in as the invited account");
    expect(screen.getByTestId("redeem-recipient-mismatch")).toBeTruthy();
    expect(posts("/api/auth/redeem")).toHaveLength(1);
    expect(posts("/api/auth/logout")).toHaveLength(0);
    expect(navigate).not.toHaveBeenCalled();
    // The other account's identity is never displayed.
    expect(document.body.textContent).not.toMatch(/signed in as [^ ]+@/i);
  });

  it("first visit: explicit click → mismatch; then click → logout POST, then local returnTo navigation", async () => {
    mount(`?token=${token}`);
    fireEvent.click(await screen.findByTestId("button-redeem-existing-signin"));
    const button = await screen.findByTestId("button-redeem-signout-signin-invited");
    expect(posts("/api/auth/logout")).toHaveLength(0);
    fireEvent.click(button);
    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    expect(posts("/api/auth/logout")).toHaveLength(1);
    const logoutOrder = fetchMock.mock.invocationCallOrder[fetchMock.mock.calls.findIndex(([u, o]) => String(u).endsWith("/api/auth/logout") && o?.method === "POST")];
    expect(logoutOrder).toBeLessThan(navigate.mock.invocationCallOrder[0]!);
    const target = navigate.mock.calls[0]![0] as string;
    const url = new URL(target, "https://capavate.test");
    expect(url.origin).toBe("https://capavate.test");
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("portal")).toBe("investor");
    const rt = url.searchParams.get("returnTo")!;
    expect(rt).toBe(`/auth/redeem?token=${encodeURIComponent(token)}&continue=1`);
    expect(rt.startsWith("/") && !rt.startsWith("//")).toBe(true);
  });

  it("logout failure: error copy, no navigation (the token is never treated as accepted)", async () => {
    logoutStatus = 503;
    mount(`?token=${token}&continue=1`);
    fireEvent.click(await screen.findByTestId("button-redeem-signout-signin-invited"));
    const err = await screen.findByTestId("text-redeem-submit-error");
    expect(err.textContent).toBe("We couldn't sign you out. Please try again.");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("other failure codes keep their existing mapping (no mismatch UI)", async () => {
    redeemStatus = 409;
    redeemBody = { ok: false, error: "INVITED_IDENTITY_STATE_CHANGED" };
    mount(`?token=${token}&continue=1`);
    await screen.findByTestId("text-redeem-submit-error");
    expect(screen.queryByTestId("redeem-recipient-mismatch")).toBeNull();
    expect(posts("/api/auth/logout")).toHaveLength(0);
  });
});
