/**
 * Partner API hub · Wave 1 · Group C — the redeem page while the invitation is being read, and the name it
 * shows for a team role (AM-API-36).
 *
 * The page does not know what kind of invitation a link opens until the server answers, so the line under
 * "Loading your invitation…" names no kind: a founder or co-founder opening a claim link is not told it is an
 * investor invitation. The real page is rendered; only the transport, navigation, role and toast are faked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Redeem from "../Redeem";
import { teamRoleLabel } from "@/components/partnerIntake/IntakeRedeemBlocks";

vi.mock("wouter", () => ({
  useLocation: () => ["/auth/redeem", vi.fn()],
  Link: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/lib/role", () => ({ useRole: () => ({ setRole: vi.fn() }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));

let qc: QueryClient;
let answer: (value: Response) => void;
const response = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
const invitation = (over: Record<string, unknown>) => ({
  ok: true, existingAccount: false,
  invitation: { companyId: "co_fixture", companyName: "Fixture Company", inviteeEmail: "invited@test.example", inviteeName: "Invited Person", expiresAt: new Date(Date.now() + 86400000).toISOString(), ...over },
});

function mount() {
  window.history.replaceState({}, "", "/auth/redeem?token=claim-fixture");
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}><Redeem /></QueryClientProvider>);
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn((url: string) => {
    if (String(url).includes("/api/auth/redeem/preview")) return new Promise<Response>((resolve) => { answer = resolve; });
    throw new Error(`Unexpected local fixture request: ${String(url)}`);
  }));
});
afterEach(() => {
  cleanup();
  qc?.clear();
  vi.unstubAllGlobals();
});

describe("the redeem page while the invitation is being read", () => {
  it.each([
    ["a founder's claim link", invitation({ kind: "team", role: "owner" }), "row-team-role"],
    ["a co-founder's link", invitation({ kind: "team", role: "co_founder" }), "row-team-role"],
    ["an investor's link", invitation({ kind: "investor", roundLabel: "Seed", founderName: "Fixture Founder" }), "row-round"],
  ])("says Checking your invitation, and names no kind, for %s", async (_name, preview, rowOnceRead) => {
    mount();
    expect(await screen.findByRole("heading", { name: "Loading your invitation…" })).toBeTruthy();
    expect(document.body.textContent).toContain("Checking your invitation");
    expect(document.body.textContent).not.toContain("Investor invitation");
    expect(document.body.textContent).not.toMatch(/investor/i);
    expect(screen.queryByTestId(rowOnceRead)).toBeNull();
    /* once the server answers, the page of that kind replaces the loading view */
    answer(response(preview));
    expect(await screen.findByTestId(rowOnceRead)).toBeTruthy();
    expect(document.body.textContent).not.toContain("Checking your invitation");
  });
});

describe("the Team role row shows a name, never the stored role word", () => {
  const ROLES: Array<[unknown, string]> = [
    ["owner", "Founder"], ["co_founder", "Co-founder"], ["admin", "Administrator"], ["member", "Team member"], ["viewer", "Viewer"],
    [undefined, "Team member"], [null, "Team member"], ["", "Team member"], ["something_else", "Team member"], ["Owner", "Team member"],
    ["constructor", "Team member"], [7, "Team member"],
  ];

  it.each(ROLES)("role %s reads %s", (role, label) => {
    expect(teamRoleLabel(role)).toBe(label);
  });

  it.each(ROLES.filter(([role]) => role === undefined || typeof role === "string") as Array<[string | undefined, string]>)(
    "a new member's page shows role %s as %s",
    async (role, label) => {
      mount();
      await screen.findByRole("heading", { name: "Loading your invitation…" });
      answer(response(invitation({ kind: "team", ...(role === undefined ? {} : { role }) })));
      const row = await screen.findByTestId("row-team-role");
      expect(row.textContent).toBe(`Team role${label}`);
      for (const word of ["owner", "co_founder", "admin", "member", "viewer"]) {
        if (!label.toLowerCase().includes(word)) expect(row.textContent).not.toContain(word);
      }
      expect(row.textContent).not.toContain("_");
    },
  );

  it.each([["owner", "Founder"], ["co_founder", "Co-founder"], [undefined, "Team member"]] as Array<[string | undefined, string]>)(
    "the page of a person who already has an account shows role %s as %s",
    async (role, label) => {
      mount();
      await screen.findByRole("heading", { name: "Loading your invitation…" });
      answer(response({ ...invitation({ kind: "team", ...(role === undefined ? {} : { role }) }), existingAccount: true, sessionState: "sign_in_required" }));
      await screen.findByTestId("link-team-invitation-signin");
      expect(screen.getByTestId("row-team-role").textContent).toBe(`Team role${label}`);
    },
  );
});
