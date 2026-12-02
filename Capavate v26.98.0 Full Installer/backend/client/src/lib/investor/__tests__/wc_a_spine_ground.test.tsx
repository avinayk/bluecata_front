/**
 * Group A (R-C-13 with R-C-22, A-WC-2) — `investorSpine.ts` reads the ground the eligibility answer publishes, so the
 * hero and the Step 1 gate agree with the server for a partner seat or an exemption. Harness as
 * collreg_w2_eligibility_exempt.test.tsx.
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

function wrapper(elig: Record<string, unknown> | undefined, positions: unknown[] = []) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity, queryFn: async () => { throw new Error("no network"); } } } });
  qc.setQueryData(["/api/investor/invitations"], []);
  qc.setQueryData(["/api/investor/portfolio2"], positions);
  if (elig !== undefined) qc.setQueryData(["/api/collective/eligibility"], elig);
  return ({ children }: { children: React.ReactNode }) => React.createElement(QueryClientProvider, { client: qc }, children);
}

describe("Wave C A-WC-2 — the spine agrees with the ground the server published", () => {
  it("a held partner seat (no cap-table position of their own) is eligible", () => {
    const { result } = renderHook(() => useInvestorSpine(), { wrapper: wrapper({ eligible: true, passes: {}, reasons: [], ground: { kind: "partner_seat" } }) });
    expect(result.current.eligibilitySignals.eligible).toBe(true);
  });
  it("an exemption ground is eligible", () => {
    const { result } = renderHook(() => useInvestorSpine(), { wrapper: wrapper({ eligible: true, passes: {}, reasons: [], ground: { kind: "exempt" } }) });
    expect(result.current.eligibilitySignals.eligible).toBe(true);
  });
  it("a ground on a not-eligible answer grants nothing", () => {
    const { result } = renderHook(() => useInvestorSpine(), { wrapper: wrapper({ passes: {}, reasons: [], eligible: false, ground: { kind: "partner_seat" } }) });
    expect(result.current.eligibilitySignals.eligible).toBe(false);
  });
  /* Wave C fold (review 7): the readable server answer is authoritative in both directions. */
  it("a readable server denial wins over a funded position", () => {
    const funded = [{ companyId: "co_1", companyName: "Acme", status: "funded", shares: 100, amountMinor: 100000, funded: true, state: "funded" }];
    const { result } = renderHook(() => useInvestorSpine(), {
      wrapper: wrapper({ eligible: false, passes: { investorOnCapTable: false }, reasons: ["NOT_ON_CAP_TABLE"], ground: { kind: "none" } }, funded),
    });
    expect(result.current.eligibilitySignals.eligible).toBe(false);
  });
  it("an exemption-only answer (no position, no seat) is eligible; a cap-table ground the server confirmed is eligible", () => {
    for (const elig of [{ eligible: true, capTableExempt: true, ground: { kind: "exempt" } }, { eligible: true, ground: { kind: "cap_table" } }]) {
      const { result } = renderHook(() => useInvestorSpine(), { wrapper: wrapper({ passes: {}, reasons: [], ...elig }) });
      expect(result.current.eligibilitySignals.eligible).toBe(true);
    }
  });
  it("no readable answer keeps the local fallback (funded position)", () => {
    const funded = [{ companyId: "co_1", companyName: "Acme", status: "funded", shares: 100, amountMinor: 100000, funded: true, state: "funded" }];
    const { result } = renderHook(() => useInvestorSpine(), { wrapper: wrapper(undefined, funded) });
    expect(result.current.eligibilitySignals.hasFundedPosition).toBe(true);
    expect(result.current.eligibilitySignals.eligible).toBe(true);
  });
});
