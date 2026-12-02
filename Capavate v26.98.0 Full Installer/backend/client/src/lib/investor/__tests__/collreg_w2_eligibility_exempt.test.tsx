/**
 * Collective registration W2 — the exemption branch added in commit 91037fac.
 *
 * The server already answers `eligible` for an investor with an operator-recorded
 * cap-table exemption; the spine verdict (read by the hero heading AND the Step 1
 * Continue button) must agree, otherwise the step card says "You're eligible to
 * apply" while Continue stays disabled (seen live, 15 Nov 2026).
 */
import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/lib/entitlement", async () => {
  const actual = await vi.importActual<typeof import("@/lib/entitlement")>("@/lib/entitlement");
  return { ...actual, useEntitlement: () => ({ data: CTX, isLoading: false, isError: false }) };
});

const CTX = {
  userId: "u_exempt",
  identity: { email: "lp@example.test", name: "LP" },
  founder: { companies: [], activeCompanyId: null },
  investor: { invitedRounds: [], capTablePositions: [], state: "none" },
  collective: { status: "none", role: null, expiresAt: null },
  isAdmin: false,
  isAuthed: true,
};

import { useInvestorSpine } from "@/lib/investor/investorSpine";

function wrapper(elig: Record<string, unknown>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity, queryFn: async () => { throw new Error("no network"); } } } });
  qc.setQueryData(["/api/investor/invitations"], []);
  qc.setQueryData(["/api/investor/portfolio2"], []);
  qc.setQueryData(["/api/collective/eligibility"], elig);
  return ({ children }: { children: React.ReactNode }) => React.createElement(QueryClientProvider, { client: qc }, children);
}

describe("Collective registration W2 — spine eligibility honours the operator-recorded exemption", () => {
  it("no funded position, no grant, no exemption → not eligible", () => {
    const { result } = renderHook(() => useInvestorSpine(), { wrapper: wrapper({ eligible: false, passes: {}, reasons: ["NOT_ON_CAP_TABLE"] }) });
    expect(result.current.eligibilitySignals.eligible).toBe(false);
    expect(result.current.eligibilitySignals.adminGranted).toBe(false);
  });

  it("capTableExempt: true (the server's own verdict is eligible) → the spine agrees", () => {
    const { result } = renderHook(() => useInvestorSpine(), { wrapper: wrapper({ eligible: true, passes: {}, reasons: ["CAP_TABLE_EXEMPT"], capTableExempt: true }) });
    expect(result.current.eligibilitySignals.adminGranted).toBe(true);
    expect(result.current.eligibilitySignals.eligible).toBe(true);
  });

  it("capTableExempt: false is not a grant", () => {
    const { result } = renderHook(() => useInvestorSpine(), { wrapper: wrapper({ eligible: false, passes: {}, reasons: [], capTableExempt: false }) });
    expect(result.current.eligibilitySignals.eligible).toBe(false);
  });

  it("an active Collective membership still counts as granted", () => {
    const { result } = renderHook(() => useInvestorSpine(), { wrapper: wrapper({ eligible: true, passes: {}, reasons: [], collectiveStatus: "active" }) });
    expect(result.current.eligibilitySignals.eligible).toBe(true);
  });
});
