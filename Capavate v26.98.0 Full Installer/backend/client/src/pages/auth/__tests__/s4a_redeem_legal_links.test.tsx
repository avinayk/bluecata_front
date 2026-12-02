import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Redeem from "../Redeem";

vi.mock("wouter", () => ({
  useLocation: () => ["/auth/redeem", vi.fn()],
  Link: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/lib/role", () => ({ useRole: () => ({ setRole: vi.fn() }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
let preview: any;
let client: QueryClient;
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  window.history.replaceState({}, "", "/auth/redeem?token=synthetic-legal-links");
  preview = { ok: true, existingAccount: false, invitation: {
    companyId: "co_s4a", companyName: "Canonical Company", roundId: "rnd_s4a",
    roundLabel: "Seed · 250,000 CAD target", inviteeEmail: "synthetic@example.invalid",
    inviteeName: "Synthetic Invitee", expiresAt: "2050-01-01T00:00:00.000Z",
  } };
  fetchMock = vi.fn(async (_url: RequestInfo | URL, _options?: RequestInit) => new Response(JSON.stringify(preview),
    { headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
});
afterEach(() => { cleanup(); client.clear(); vi.unstubAllGlobals(); });
function mount() { render(<QueryClientProvider client={client}><Redeem /></QueryClientProvider>); }

describe("S4a read-only legal links, existing consent rail preserved", () => {
  it.each(["investor-new", "team-new", "team-matching"])("opens policies outside the %s consent label without submitting", async mode => {
    if (mode.startsWith("team")) preview.invitation.kind = "team";
    if (mode === "team-matching") { preview.existingAccount = true; preview.sessionState = "matching"; }
    mount();
    const checkbox = await screen.findByTestId("checkbox-tos");
    const password = screen.queryByTestId("input-password") as HTMLInputElement | null;
    if (password) fireEvent.change(password, { target: { value: "synthetic-password" } });
    for (const [name, href] of [["Terms of Service", "/terms-of-service"], ["Privacy Policy", "/privacy-policy"]]) {
      const link = screen.getByRole("link", { name: `${name} (opens in a new tab)` });
      expect(link.getAttribute("href")).toBe(href);
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
      expect(link.closest("label")).toBeNull();
      link.addEventListener("click", event => event.preventDefault(), { once: true }); // jsdom has no external tab
      fireEvent.click(link);
      expect(checkbox.getAttribute("aria-checked")).toBe("false");
    }
    expect(fetchMock.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(0);
    expect(window.location.search).toBe("?token=synthetic-legal-links");
    if (password) expect(password.value).toBe("synthetic-password");
  });
  it.each([false, true])("never invents an inviter for existingAccount=%s", async existingAccount => {
    preview.existingAccount = existingAccount;
    mount();
    expect((await screen.findByTestId("row-founder")).textContent).toContain("Not on record");
    expect(screen.getByTestId("row-round").textContent).toContain("250,000 CAD");
  });
});
