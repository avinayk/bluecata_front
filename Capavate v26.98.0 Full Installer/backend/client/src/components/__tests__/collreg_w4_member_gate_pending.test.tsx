/**
 * Collective registration W4 (4.4) — the Collective gate for an approved applicant whose
 * membership is not active yet sends them to the membership page (the one step due is named),
 * never back to "Apply to the Collective"; the server's sentence is shown. A founder keeps the
 * company presentation route beside it. Every other denial renders as before.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider, useRole } from "@/lib/role";
import { useEffect } from "react";

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: async () => new Response("{}", { status: 200 }) };
});

import { CollectiveMemberGate, PENDING_GATE_ACTION } from "@/components/CollectiveMemberGate";
import { COLLECTIVE_DENIAL_CODES, collectiveWidgetErrorText } from "@/lib/collectiveGateError";
import { ApiError } from "@/lib/queryClient";

function AsRole({ role, children }: { role: "founder" | "investor"; children: React.ReactNode }) {
  const { setRole } = useRole();
  useEffect(() => { setRole(role); }, [role, setRole]);
  return <>{children}</>;
}
function mountGate(role: "founder" | "investor", denialReason: string, denialMessage = `server: ${denialReason}`, founderCompanies = 0) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });
  qc.setQueryData(["/api/collective/gate-state"], { ok: true, isMember: false, accessAllowed: false, denialReason, denialMessage, partnerWorkspaceRedirectTo: null, requiresAccreditationDeclaration: false });
  /* The account context the gate reads its founder fact from (`/api/auth/me`, persona key "" outside the demo seed). */
  qc.setQueryData(["/api/auth/me", ""], { userId: "u_test", isAuthed: true, isAdmin: false, identity: { email: "t@example.com", name: "T" }, founder: { companies: Array.from({ length: founderCompanies }, (_, i) => ({ id: `co_${i}`, name: `Co ${i}` })), activeCompanyId: null }, investor: { invitedRounds: [], capTablePositions: [], state: "NONE" }, collective: { status: "none", role: null, expiresAt: null } });
  return render(<RoleProvider><QueryClientProvider client={qc}><AsRole role={role}><CollectiveMemberGate><div>member content</div></CollectiveMemberGate></AsRole></QueryClientProvider></RoleProvider>);
}
afterEach(() => cleanup());

describe("W4 — gate for pending_payment reasons", () => {
  it.each([
    ["membership_payment_due", "Pay your membership"],
    ["application_fee_outstanding", "Pay the application fee"],
    ["activation_pending", "Open your membership page"],
    ["membership_state_unknown", "Open your membership page"],
  ])("%s → a membership-page button labelled '%s', no apply button, the server's sentence", (reason, label) => {
    mountGate("investor", reason);
    const btn = screen.getByTestId("button-collective-membership-page");
    expect(btn.textContent).toContain(label);
    expect(btn.closest("a")?.getAttribute("href") ?? btn.getAttribute("href")).toBe("/collective/membership");
    expect(screen.queryByTestId("button-collective-apply")).toBeNull();
    expect(screen.getByTestId("text-collective-gate-reason").textContent).toBe(`server: ${reason}`);
    expect(screen.queryByText("member content")).toBeNull();
    /* The intro no longer tells a person with an application on file to apply. */
    expect(screen.queryByText(/apply to unlock the member experience/)).toBeNull();
    expect(screen.getByText(/your application is on file; the next step is below/)).toBeTruthy();
  });

  it("a founder with a pending membership keeps the company presentation route", () => {
    /* W4 fold (Review C) — "founder" is the account's server fact (it founds a company), not the topbar chip. */
    mountGate("founder", "membership_payment_due", undefined, 1);
    expect(screen.getByTestId("button-collective-membership-page")).toBeTruthy();
    expect(screen.getByTestId("button-collective-apply-present")).toBeTruthy();
  });

  it("an investor account (no founder company) with a pending membership is not shown the company route", () => {
    mountGate("founder", "membership_payment_due", undefined, 0);
    expect(screen.getByTestId("button-collective-membership-page")).toBeTruthy();
    expect(screen.queryByTestId("button-collective-apply-present")).toBeNull();
  });

  it("an application under review is sent to its status, not to apply again", () => {
    mountGate("investor", "application_pending");
    const btn = screen.getByTestId("button-collective-membership-page");
    expect(btn.textContent).toContain("See your application status");
    expect(screen.queryByTestId("button-collective-apply")).toBeNull();
    expect(screen.queryByText(/apply to unlock the member experience/)).toBeNull();
  });

  it("a plain non-member still sees Apply to the Collective", () => {
    mountGate("investor", "not_collective_member");
    expect(screen.getByTestId("button-collective-apply")).toBeTruthy();
    expect(screen.queryByTestId("button-collective-membership-page")).toBeNull();
    expect(screen.getByText(/apply to unlock the member experience/)).toBeTruthy();
  });

  it("every pending reason has widget copy that is not a platform fault", () => {
    for (const code of Object.keys(PENDING_GATE_ACTION)) {
      expect(COLLECTIVE_DENIAL_CODES).toContain(code);
      /* W4 fold (Review B) — the server's real body: the pending kind is the `reason` under
         `error: "not_collective_member"` (application_pending is a direct code). */
      const body = code === "application_pending" ? { ok: false, error: code } : { ok: false, error: "not_collective_member", reason: code, membershipStatus: "pending_payment" };
      const text = collectiveWidgetErrorText(new ApiError(403, "refused", String(body.error), body), "Couldn't load");
      expect(text).not.toBe("Couldn't load");
      expect(text.toLowerCase()).not.toContain("couldn't load");
    }
  });
});
