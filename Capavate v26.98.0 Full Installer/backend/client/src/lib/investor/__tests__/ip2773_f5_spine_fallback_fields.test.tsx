/**
 * IP2773 · F5 — the spine's `/api/auth/me` fallback rows carry the durable window
 * fields (`receivedAt`, `expiresAt`, `closeDate`, `roundState`, `windowStatus`)
 * exactly as the server sent them — null stays null, nothing is synthesized —
 * and an enriched `/api/investor/invitations` row still wins on conflict.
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
  userId: "u_f5",
  identity: { email: "lp@example.test", name: "LP" },
  founder: { companies: [], activeCompanyId: null },
  investor: {
    invitedRounds: [
      { invitationId: "ri_open", roundId: "r_open", companyId: "co_1", companyName: "Co One", roundName: "Seed", state: "sent",
        receivedAt: "2026-10-01T00:00:00.000Z", expiresAt: "2099-01-01T00:00:00.000Z", closeDate: "2099-01-01", roundState: "open", windowStatus: "open", invitationFieldsBasis: "durable" },
      { invitationId: "ri_unreadable", roundId: "r_x", companyId: "co_2", companyName: "Co Two", roundName: "Seed B", state: "sent",
        receivedAt: null, expiresAt: null, closeDate: null, roundState: null, windowStatus: null, invitationFieldsBasis: "unavailable" },
      { invitationId: "ri_rich", roundId: "r_rich", companyId: "co_3", companyName: "Co Three", roundName: "Series A", state: "sent",
        receivedAt: "2026-09-01T00:00:00.000Z", expiresAt: "2026-09-30T00:00:00.000Z", closeDate: "2026-09-30", roundState: "closed", windowStatus: "round_closed", invitationFieldsBasis: "durable" },
    ],
    capTablePositions: [],
    state: "invited",
  },
  collective: { status: "none", role: null, expiresAt: null },
  isAdmin: false,
  isAuthed: true,
};

import { useInvestorSpine } from "@/lib/investor/investorSpine";

function wrapper(seed: Array<[unknown[], unknown]>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity, queryFn: async () => { throw new Error("no network"); } } } });
  for (const [k, v] of seed) qc.setQueryData(k as any, v);
  return ({ children }: { children: React.ReactNode }) => React.createElement(QueryClientProvider, { client: qc }, children);
}

describe("IP2773 · F5 — spine fallback carries the durable window fields", () => {
  it("fallback rows copy receivedAt/expiresAt/closeDate/roundState/windowStatus; null stays null", () => {
    const { result } = renderHook(() => useInvestorSpine(), { wrapper: wrapper([[["/api/investor/invitations"], []], [["/api/investor/portfolio2"], []], [["/api/collective/eligibility"], { eligible: false }]]) });
    const byId = new Map(result.current.allInvitations.map((i) => [i.raw.id, i.raw]));
    expect(byId.get("ri_open")).toMatchObject({ receivedAt: "2026-10-01T00:00:00.000Z", expiresAt: "2099-01-01T00:00:00.000Z", closeDate: "2099-01-01", roundState: "open", windowStatus: "open", invitationFieldsBasis: "durable" });
    expect(byId.get("ri_unreadable")).toMatchObject({ receivedAt: null, expiresAt: null, closeDate: null, roundState: null, windowStatus: null, invitationFieldsBasis: "unavailable" });
    expect(byId.get("ri_rich")).toMatchObject({ windowStatus: "round_closed", roundState: "closed" });
  });
  it("an enriched /api/investor/invitations row still wins over the fallback for the same id", () => {
    const rich = { id: "ri_rich", state: "accepted", company: { id: "co_3", name: "Co Three" }, round: { id: "r_rich", name: "Series A" }, expiresAt: "2026-09-30T00:00:00.000Z", closeDate: "2026-09-30", roundState: "closed", fromEndpoint: true };
    const { result } = renderHook(() => useInvestorSpine(), { wrapper: wrapper([[["/api/investor/invitations"], [rich]], [["/api/investor/portfolio2"], []], [["/api/collective/eligibility"], { eligible: false }]]) });
    const row = result.current.allInvitations.find((i) => i.raw.id === "ri_rich")!.raw;
    expect(row.fromEndpoint).toBe(true);
    expect(row.state).toBe("accepted");
    expect(result.current.allInvitations.filter((i) => i.raw.id === "ri_rich")).toHaveLength(1);
  });
});
