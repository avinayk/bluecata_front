/**
 * WAVE A §5.10 — redirect + continuation guards on RedeemPartnerInvite and
 * SetPasswordPage. Real pages + real apiRequest/ApiError; only fetch,
 * navigation and role/toast side effects are mocked.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RedeemPartnerInvite from "../RedeemPartnerInvite";
import SetPasswordPage from "../../SetPasswordPage";

const { navigate, setRole, toast, routeToken } = vi.hoisted(() => ({
  navigate: vi.fn(), setRole: vi.fn(), toast: vi.fn(), routeToken: { value: "wavea-partner-fixture" },
}));
vi.mock("wouter", () => ({
  useLocation: () => ["/", navigate],
  useRoute: () => [true, { token: routeToken.value }],
  Link: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/lib/role", () => ({ useRole: () => ({ setRole }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }), toast }));

let fetchMock: ReturnType<typeof vi.fn>;
let qc: QueryClient;
let partnerReplies: Array<{ status: number; body: unknown }> = [];
let secureRedeemReply: { status: number; body: unknown } = { status: 200, body: {} };
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const postsTo = (frag: string) => fetchMock.mock.calls.filter(([u, o]) => o?.method === "POST" && String(u).includes(frag));

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  partnerReplies = [];
  fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    const u = String(url);
    if (u.includes("/api/auth/redeem-partner-invite/") && options?.method === "POST") {
      const next = partnerReplies.shift() ?? { status: 200, body: { ok: true } };
      return response(next.body, next.status);
    }
    if (u.endsWith("/api/auth/secure/redeem") && options?.method === "POST") return response(secureRedeemReply.body, secureRedeemReply.status);
    if (u.endsWith("/api/auth/logout") && options?.method === "POST") return response({ ok: true });
    if (u.includes("/api/auth/me")) return response({ isAuthed: true, identity: { email: "current@test.example" } });
    throw new Error(`Unexpected local fixture request: ${u}`);
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  qc?.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.useRealTimers();
});

function mountPartner() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}><RedeemPartnerInvite /></QueryClientProvider>);
}
const signInRequired = (redirectTo: string) => ({
  status: 409,
  body: { error: "PARTNER_INVITATION_SIGN_IN_REQUIRED", message: "Sign in to continue.", redirectTo },
});

const UNSAFE = ["//evil.example/x", "/\\evil.example", "javascript:alert(1)", "/ok\u0000bad", "/ok\nbad", "https://evil.example", "/javascript:alert(1)"];

describe("WAVE A · RedeemPartnerInvite continuation", () => {
  it.each(UNSAFE)("unsafe redirectTo is never followed: %j", async (unsafe) => {
    partnerReplies = [signInRequired(unsafe)];
    mountPartner();
    await screen.findByTestId("partner-redeem-sign-in-required");
    expect(screen.queryByTestId("partner-redeem-sign-in")).toBeNull(); // no button for an unsafe target
    expect(navigate).not.toHaveBeenCalled();
  });

  it("a safe relative redirectTo is followed only on click", async () => {
    const safe = `/partner/login?returnTo=${encodeURIComponent("/auth/redeem-partner-invite/wavea-partner-fixture")}`;
    partnerReplies = [signInRequired(safe)];
    mountPartner();
    const btn = await screen.findByTestId("partner-redeem-sign-in");
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.click(btn);
    expect(navigate).toHaveBeenCalledWith(safe);
  });

  it("admin sign-in link opens a new tab with rel=noopener noreferrer", async () => {
    partnerReplies = [signInRequired("/partner/login")];
    mountPartner();
    const a = await screen.findByTestId("partner-redeem-admin-sign-in");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    expect(a.getAttribute("href")).toBe("/admin/login");
  });

  it("Continue invitation re-POSTs the same still-unconsumed token", async () => {
    partnerReplies = [signInRequired("/partner/login"), { status: 200, body: { ok: true } }];
    mountPartner();
    fireEvent.click(await screen.findByTestId("partner-redeem-continue"));
    await screen.findByTestId("partner-redeem-success");
    const calls = postsTo("/api/auth/redeem-partner-invite/");
    expect(calls).toHaveLength(2);
    expect(String(calls[0]![0])).toBe(String(calls[1]![0]));
    expect(String(calls[1]![0]).endsWith("/api/auth/redeem-partner-invite/wavea-partner-fixture")).toBe(true);
  });

  it("email-mismatch recovery is preserved: names both addresses; logout then retry", async () => {
    partnerReplies = [
      { status: 403, body: { error: "PARTNER_INVITATION_EMAIL_MISMATCH", message: "Different email.", invitedEmail: "invited@test.example" } },
      { status: 200, body: { ok: true } },
    ];
    mountPartner();
    expect((await screen.findByTestId("partner-redeem-invited-email")).textContent).toBe("invited@test.example");
    expect((await screen.findByTestId("partner-redeem-logged-in-email")).textContent).toBe("current@test.example");
    expect(postsTo("/api/auth/logout")).toHaveLength(0); // never automatic
    fireEvent.click(screen.getByTestId("partner-redeem-logout-retry"));
    await screen.findByTestId("partner-redeem-success");
    expect(postsTo("/api/auth/logout")).toHaveLength(1);
    expect(postsTo("/api/auth/redeem-partner-invite/")).toHaveLength(2);
  });
});

describe("WAVE A · SetPasswordPage INVITE_SIGN_IN_REQUIRED continuation", () => {
  const TOKEN = "a".repeat(48);
  function mountSetPassword() {
    window.history.replaceState({}, "", `/auth/set-password?token=${TOKEN}`);
    qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    return render(<QueryClientProvider client={qc}><SetPasswordPage /></QueryClientProvider>);
  }
  async function submit() {
    fireEvent.change(screen.getByTestId("input-password"), { target: { value: "WaveAStrong9x" } });
    fireEvent.change(screen.getByTestId("input-confirm"), { target: { value: "WaveAStrong9x" } });
    fireEvent.click(screen.getByTestId("button-submit"));
    return screen.findByTestId("error-message");
  }

  it.each(UNSAFE)("unsafe redirectTo falls back to /auth/login: %j", async (unsafe) => {
    secureRedeemReply = { status: 401, body: { error: "INVITE_SIGN_IN_REQUIRED", code: "INVITE_SIGN_IN_REQUIRED", redirectTo: unsafe } };
    mountSetPassword();
    const err = await submit();
    expect(err.textContent).toContain("this link has not been used");
    fireEvent.click(screen.getByTestId("button-invite-sign-in"));
    expect(navigate).toHaveBeenCalledWith("/auth/login");
  });

  it("a safe relative redirectTo is used only on click", async () => {
    secureRedeemReply = { status: 401, body: { error: "INVITE_SIGN_IN_REQUIRED", redirectTo: "/auth/login" } };
    mountSetPassword();
    await submit();
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("button-invite-sign-in"));
    expect(navigate).toHaveBeenCalledWith("/auth/login");
    expect(postsTo("/api/auth/secure/redeem")).toHaveLength(1);
  });

  it("other errors keep their mapping and show no sign-in action", async () => {
    secureRedeemReply = { status: 409, body: { error: "token_consumed" } };
    mountSetPassword();
    const err = await submit();
    expect(err.textContent).toContain("already been used");
    expect(screen.queryByTestId("button-invite-sign-in")).toBeNull();
    await waitFor(() => expect(navigate).not.toHaveBeenCalled());
  });
});
