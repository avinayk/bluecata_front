/**
 * Collective registration W2 fold (review B must-fix 1; pre-flight addendum A14).
 *
 * Owner ruling, 15 Nov 2026: "Both an investor and a founder can apply to Collective (if
 * they meet the requirements). They are both charged the same membership fee." A company
 * applying to PRESENT is a separate thing with a one-time fee.
 *
 * Before this fold the founder surfaces said the opposite ("founders cannot apply for
 * membership") and the Collective gate sent every founder to the company presentation form.
 * These tests pin the truthful copy and the two routes on each founder surface.
 */
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import fs from "node:fs";
import path from "node:path";
import { RoleProvider, useRole } from "@/lib/role";
import { useEffect } from "react";

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: async () => new Response("{}", { status: 200 }) };
});

import { CollectiveMemberGate } from "@/components/CollectiveMemberGate";

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");

function AsRole({ role, children }: { role: "founder" | "investor"; children: React.ReactNode }) {
  const { setRole } = useRole();
  useEffect(() => { setRole(role); }, [role, setRole]);
  return <>{children}</>;
}

function mountGate(role: "founder" | "investor") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });
  qc.setQueryData(["/api/collective/gate-state"], {
    isMember: false, denialReason: "not_a_member", denialMessage: "You are not a Collective member yet.", partnerWorkspaceRedirectTo: null,
    requiresAccreditationDeclaration: false,
  });
  /* W4 fold (Review C) — the gate keys the company route on the account's server fact (it
     founds at least one company), not on the topbar role chip, which defaults to "founder" for
     every returning session. The role chip is still set so the rest of the shell behaves as before. */
  qc.setQueryData(["/api/auth/me", ""], {
    userId: "u_test", isAuthed: true, isAdmin: false, identity: { email: "t@example.com", name: "T" },
    founder: { companies: role === "founder" ? [{ id: "co_1", name: "Co 1" }] : [], activeCompanyId: null },
    investor: { invitedRounds: [], capTablePositions: [], state: "NONE" }, collective: { status: "none", role: null, expiresAt: null },
  });
  return render(
    <RoleProvider>
      <QueryClientProvider client={qc}>
        <AsRole role={role}><CollectiveMemberGate><div>member content</div></CollectiveMemberGate></AsRole>
      </QueryClientProvider>
    </RoleProvider>,
  );
}

describe("W2 fold — founders have a personal membership path (owner ruling 15 Nov 2026 / A14)", () => {
  afterEach(() => cleanup());
  it("the founder Collective page no longer says founders cannot apply; it states the rule for people vs companies and links to the personal application", () => {
    const src = read("client/src/pages/founder/Collective.tsx");
    expect(src).not.toMatch(/founders cannot apply for membership/);
    expect(src).not.toMatch(/open <strong>only<\/strong> to\s*accredited investors/);
    expect(src).toMatch(/Collective membership is for <strong>people<\/strong>, not companies/);
    expect(src).toMatch(/can apply for personal membership if they meet the/);
    expect(src).toMatch(/same membership fee after approval, and there is no fee to apply/);
    /* Wave P (R-P-14) — moved: a company application to present carries two fees. */
    expect(src).toMatch(/separate application with two presentation fees, made from this page/);
    expect(src).toMatch(/data-testid="button-apply-personal-membership"/);
    expect(src).toMatch(/href="\/investor\/apply-to-collective"/);
    /* The company presentation route is kept beside it. */
    expect(src).toMatch(/data-testid="button-apply-to-present"/);
    expect(src).toMatch(/data-testid="button-go-apply"/);
  });

  it("the company presentation form tells a founder where personal membership is applied for (same link, same test id)", () => {
    const src = read("client/src/pages/founder/ApplyToCollective.tsx");
    expect(src).toMatch(/personal Collective membership \(investors and qualifying founders\)/);
    expect(src).toMatch(/data-testid="link-investor-membership"/);
    expect(src).toMatch(/This page is for a company applying to present/);
  });

  it("release review B must-fix 4: the top banner of the company presentation form states the rule for people (investors AND qualifying founders) and links the membership form; the investors-only sentence is gone", () => {
    const src = read("client/src/pages/founder/ApplyToCollective.tsx");
    /* Wave D integration: the window grew from 2200 to 2600 characters because the banner now also holds the retired
       superseded paragraph (C4, hidden, flag false); the assertions below are unchanged. */
    const banner = src.slice(src.indexOf('data-testid="banner-presentation-eligibility"'), src.indexOf('data-testid="banner-presentation-eligibility"') + 2600);
    expect(banner).toMatch(/accredited investors and qualifying founders/);
    expect(banner).toMatch(/founders with a confirmed position on a Capavate cap table, apply on the same terms/);
    /* Wave P (R-P-14) — moved: the direct route names both fees. */
    expect(banner).toMatch(/a non-refundable application fee when you apply and an administrative fee if your application is approved/);
    expect(banner).toMatch(/<Link href="\/investor\/apply-to-collective">[\s\S]*data-testid="link-personal-membership-top"/);
    expect(banner).not.toMatch(/Looking for membership\? Investors apply at/);
    expect(src).not.toMatch(/invitation-only network of accredited investors\. Companies/);
  });

  it("the Collective gate sends a founder to the personal membership form AND offers the company presentation route; an investor sees only the membership form", () => {
    mountGate("founder");
    const apply = screen.getByTestId("button-collective-apply");
    expect(apply.getAttribute("href")).toBe("/investor/apply-to-collective");
    expect(screen.getByTestId("button-collective-apply-present").getAttribute("href")).toBe("/founder/apply-to-collective");
    expect(screen.getByTestId("button-collective-apply-present").textContent).toMatch(/Apply for your company to present/);
  });

  it("an investor at the gate sees the membership form only", () => {
    mountGate("investor");
    expect(screen.getByTestId("button-collective-apply").getAttribute("href")).toBe("/investor/apply-to-collective");
    expect(screen.queryByTestId("button-collective-apply-present")).toBeNull();
  });
});
