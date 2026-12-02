/**
 * IP2773 · Wave 1 review closures (Sol / Grok / Opus):
 *   · SOL-W1-02 / OPUS-M1 — a refused Q&A thread (404) shows a refusal and NO composer
 *   · SOL-W1-03 / GROK-W1-5 — ambiguous LP vehicles are named in the Portfolio list, not dropped
 *   · SOL-W1-05 / OPUS-m5 — an unreadable vehicle kind gets no company tools and no Promote
 *   · OPUS-m3 — spine: an expired fallback invitation is not pending
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RoleProvider } from "@/lib/role";

const observed = vi.hoisted(() => ({ identity: { userId: "u_current", isAuthed: true } as any, toast: vi.fn(), navigate: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: observed.toast }) }));
vi.mock("@/lib/entitlement", async () => {
  const actual = await vi.importActual<typeof import("@/lib/entitlement")>("@/lib/entitlement");
  return { ...actual, useEntitlement: () => ({ data: observed.identity, isLoading: false, isError: false }) };
});

import FounderQABox from "@/components/investor/FounderQABox";
import { LpPositions } from "@/components/investor/LpPositions";
import { PortfolioCompanyOverview } from "@/components/investor/PortfolioCompanyOverview";
import { useInvestorSpine } from "@/lib/investor/investorSpine";

function response(status: number, body: unknown): Response {
  return { status, ok: status >= 200 && status < 300, statusText: String(status), json: async () => body, text: async () => JSON.stringify(body), clone: () => response(status, body) } as Response;
}
function qc(seed: Array<[unknown[], unknown]> = [], queryFn?: (key: readonly unknown[]) => Promise<unknown>) {
  const c = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity, queryFn: queryFn ? (({ queryKey }: { queryKey: readonly unknown[] }) => queryFn(queryKey)) as never : undefined }, mutations: { retry: false } } });
  for (const [k, v] of seed) c.setQueryData(k as any, v);
  return c;
}
const wrap = (c: QueryClient, ui: React.ReactNode) => render(<QueryClientProvider client={c}><RoleProvider><TooltipProvider><Router>{ui}</Router></TooltipProvider></RoleProvider></QueryClientProvider>);
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("SOL-W1-02 / OPUS-M1 — refused Q&A thread", () => {
  it("404 → 'Questions are not available' refusal, no composer, no Reload; 503 keeps the retryable error + composer", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response(404, { error: "company_not_found" })));
    wrap(qc(), <FounderQABox companyId="spv_e08dcbdd2921a89c" />);
    await screen.findByTestId("qa-not-available");
    expect(screen.queryByTestId("qa-input")).toBeNull();
    expect(screen.queryByTestId("button-send-question")).toBeNull();
    expect(screen.queryByText("Reload Q&A")).toBeNull();
    expect(screen.queryByTestId("qa-read-error")).toBeNull();
    cleanup();
    vi.stubGlobal("fetch", vi.fn(async () => response(503, { error: "qa_storage_unavailable" })));
    wrap(qc(), <FounderQABox companyId="co_x" />);
    await screen.findByTestId("qa-read-error");
    expect(screen.getByTestId("qa-input")).toBeTruthy();
    expect(screen.queryByTestId("qa-not-available")).toBeNull();
  });
});

describe("SOL-W1-03 / GROK-W1-5 — ambiguous LP vehicles are named", () => {
  it("renders a named ambiguous block beside the positions; a list with ONLY ambiguous vehicles still renders (never 'holding nothing')", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response(200, { positions: [], ambiguous: ["spv_amb"], ambiguousVehicles: [{ spvId: "spv_amb", spvName: "Vehicle Ambiguous" }], collectiveScope: "vehicle_only" })));
    wrap(qc(), <LpPositions />);
    const block = await screen.findByTestId("investor-lp-ambiguous-spv_amb");
    expect(block.textContent).toContain("Vehicle Ambiguous");
    expect(block.textContent).toContain("ambiguous");
    expect(screen.getByTestId("investor-lp-positions")).toBeTruthy();
    expect(screen.queryByTestId("investor-lp-commitment")).toBeNull();
  });
  it("an empty list with no ambiguous vehicles still renders nothing (direct cap-table investors unchanged)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response(200, { positions: [], ambiguous: [], ambiguousVehicles: [], collectiveScope: "vehicle_only" })));
    const { container } = wrap(qc(), <LpPositions />);
    await new Promise((r) => setTimeout(r, 30));
    expect(container.querySelector('[data-testid="investor-lp-positions"]')).toBeNull();
  });
});

describe("SOL-W1-05 / OPUS-m5 — unreadable vehicle kind on the Portfolio overview", () => {
  const row = (vehicleKind: unknown) => ({ id: "p", companyId: "co_u", company: "Unreadable Co", sector: null, stage: null, instrument: null, lastRoundLabel: null, lastRoundDate: null, investedMinor: "100", vehicleKind, currency: "USD", investedExceedsSafeRange: false, currentValueMinor: null, shares: null, ownershipPct: null, vintageYear: null, unknown: ["VEHICLE_KIND_UNREADABLE"], matchedVia: "canonical" });
  it("vehicleKind null → explicit unreadable card, no Promote, no company tools; undefined (older payload) treated the same", async () => {
    for (const kind of [null, undefined]) {
      const c = qc([[["/api/investor/portfolio2"], [row(kind)]]], async () => null);
      wrap(c, <PortfolioCompanyOverview companyId="co_u" />);
      await screen.findByTestId("portfolio-kind-unreadable");
      expect(screen.queryByTestId("button-promote-open")).toBeNull();
      expect(screen.queryByTestId("portfolio-company-overview")).toBeNull();
      expect(screen.queryByTestId("portfolio-vehicle-overview")).toBeNull();
      cleanup();
    }
  });
});

describe("OPUS-m3 — spine: expired fallback invitation is not pending", () => {
  it("a fallback row whose expiresAt has passed leaves pendingInvitations; an open one stays", () => {
    observed.identity = {
      userId: "u_s", isAuthed: true, isAdmin: false, identity: { email: "s@example.test", name: "S" }, founder: { companies: [], activeCompanyId: null },
      collective: { status: "none", role: null, expiresAt: null },
      investor: { capTablePositions: [], state: "invited", invitedRounds: [
        { invitationId: "ri_open", roundId: "r1", companyId: "c1", companyName: "C1", roundName: "Seed", state: "sent", receivedAt: "2026-10-01T00:00:00.000Z", expiresAt: "2099-01-01T00:00:00.000Z", closeDate: "2099-01-01", roundState: "open", windowStatus: "open", invitationFieldsBasis: "durable" },
        { invitationId: "ri_lapsed", roundId: "r2", companyId: "c2", companyName: "C2", roundName: "Seed", state: "sent", receivedAt: "2026-07-01T00:00:00.000Z", expiresAt: "2026-07-15T00:00:00.000Z", closeDate: "2099-01-01", roundState: "open", windowStatus: "expired", invitationFieldsBasis: "durable" },
      ] },
    };
    const c = qc([[["/api/investor/invitations"], []], [["/api/investor/portfolio2"], []], [["/api/collective/eligibility"], { eligible: false }]], async () => { throw new Error("no network"); });
    const { result } = renderHook(() => useInvestorSpine(), { wrapper: ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={c}>{children}</QueryClientProvider> });
    const pending = result.current.pendingInvitations.map((i) => i.raw.id);
    expect(pending).toContain("ri_open");
    expect(pending).not.toContain("ri_lapsed");
    expect(result.current.allInvitations.map((i) => i.raw.id).sort()).toEqual(["ri_lapsed", "ri_open"]);
  });
});
