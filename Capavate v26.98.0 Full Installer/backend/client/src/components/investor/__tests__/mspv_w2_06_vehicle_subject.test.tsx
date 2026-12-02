import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const state = vi.hoisted(() => ({ calls: [] as string[], absent: false }));
vi.mock("@/lib/queryClient", async original => {
  const actual = await original<typeof import("@/lib/queryClient")>();
  return { ...actual, apiRequest: async (_method: string, url: string) => {
    state.calls.push(url);
    if (url.startsWith("/api/guidance")) return { json: async () => ({ ok: true, records: {
      "vehicle_reports.entity.no_position": { body: "DISTINCT NO COMMITTED ENTITY POSITION", title: null, version: 1 },
    }, missing: [] }) };
    if (state.absent) throw new actual.ApiError(404, "no committed row", "LP_POSITION_NOT_FOUND", {});
    return { json: async () => ({ position: { spvId: "vehicle", investorEntityId: new URL(url, "http://fixture").searchParams.get("entityId") } }) };
  } };
});
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, actions }: { title: string; actions?: React.ReactNode }) => <header><h1>{title}</h1>{actions}</header>,
  PageBody: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/components/investor/LpPositions", () => ({
  LpPositionCard: ({ p }: { p: { investorEntityId: string | null } }) => <div data-testid="exact-position">{p.investorEntityId ?? "personal"}</div>,
}));
vi.mock("@/components/investor/ManagedSubscriptionChecklist", () => ({ ManagedSubscriptionChecklist: () => <div data-testid="existing-checklist" /> }));
vi.mock("@/components/investor/FellowLpsCard", () => ({ FellowLpsCard: () => <div data-testid="existing-fellow-lps" /> }));
vi.mock("@/components/investor/VehicleTermsSummaryCard", () => ({ VehicleTermsSummaryCard: () => <div data-testid="existing-terms" /> }));
vi.mock("@/lib/investor/useLpDiscovery", () => ({ useLpDiscovery: () => ({ data: { isVehicle: true, lpDiscovery: "restricted" } }) }));
vi.mock("@/components/investor/VehicleReports", () => ({
  default: ({ spvId, entityId }: { spvId: string; entityId: string | null }) => <div data-testid="reports-subject" data-spv={spvId}>{entityId ?? "personal"}</div>,
}));
vi.mock("@/components/VehicleActivityFeed", () => ({
  default: ({ audience, entityId }: { audience: string; entityId: string | null }) => <div data-testid="feed-subject" data-audience={audience}>{entityId ?? "personal"}</div>,
}));
import VehicleInterestView from "../VehicleInterestView";
import type { DerivedPosition } from "@/lib/investor/portfolioPositions";
const row: DerivedPosition = { id: "portfolio", companyId: "vehicle", company: "Recorded vehicle", sector: null, stage: null,
  instrument: null, lastRoundLabel: null, lastRoundDate: null, investedMinor: "123456", vehicleKind: "spv",
  currency: "USD", investedExceedsSafeRange: false, currentValueMinor: null, shares: null, ownershipPct: null,
  vintageYear: null, unknown: [], matchedVia: "canonical" };
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { client, ...render(<QueryClientProvider client={client}><VehicleInterestView spvId="vehicle" row={row} /></QueryClientProvider>) };
}
afterEach(() => { cleanup(); state.calls = []; state.absent = false; window.history.replaceState({}, "", "/"); });

it("preserves the personal request and formal-statement link while adding reports and investor activity", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("exact-position").textContent).toBe("personal"));
  expect(state.calls).toContain("/api/investor/me/lp-positions/vehicle");
  expect(screen.getByTestId("button-vehicle-statement")).toBeTruthy();
  expect(screen.getByTestId("reports-subject").textContent).toBe("personal");
  expect(screen.getByTestId("feed-subject").getAttribute("data-audience")).toBe("investor");
  for (const id of ["existing-checklist", "existing-terms", "existing-fellow-lps"]) expect(screen.getByTestId(id)).toBeTruthy();
});
it("carries entityId on the position request and key, report/feed props, and hides the personal statement", async () => {
  window.history.replaceState({}, "", "/investor/companies/vehicle?entityId=entity%20one");
  const view = mount();
  await waitFor(() => expect(screen.getByTestId("exact-position").textContent).toBe("entity one"));
  expect(state.calls).toContain("/api/investor/me/lp-positions/vehicle?entityId=entity%20one");
  expect(view.client.getQueryCache().getAll().some(query =>
    JSON.stringify(query.queryKey) === JSON.stringify(["/api/investor/me/lp-positions", "vehicle", "vehicle-view", "entity one"]))).toBe(true);
  expect(screen.getByTestId("reports-subject").textContent).toBe("entity one");
  expect(screen.getByTestId("feed-subject").textContent).toBe("entity one");
  expect(screen.queryByTestId("button-vehicle-statement")).toBeNull();
});
it("does not attribute subject-agnostic portfolio ledger totals to an entity without a committed position", async () => {
  state.absent = true;
  window.history.replaceState({}, "", "/investor/companies/vehicle?entityId=entity%20one");
  mount();
  expect(await screen.findByText("DISTINCT NO COMMITTED ENTITY POSITION")).toBeTruthy();
  expect(screen.queryByTestId("vehicle-view-ledger-only")).toBeNull();
  expect(screen.queryByTestId("vehicle-view-ledger-invested")).toBeNull();
});
it("retains the original ledger-only fallback for a personal 404", async () => {
  state.absent = true; mount();
  expect(await screen.findByTestId("vehicle-view-ledger-only")).toBeTruthy();
  expect(screen.getByTestId("vehicle-view-ledger-invested")).toBeTruthy();
  expect(screen.queryByTestId("vehicle-view-entity-no-position")).toBeNull();
});
