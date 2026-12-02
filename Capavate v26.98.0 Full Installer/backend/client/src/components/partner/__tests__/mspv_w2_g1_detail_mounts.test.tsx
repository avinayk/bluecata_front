import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const managed = vi.hoisted(() => ({ value: null as null | Record<string, unknown> }));
const caps = vi.hoisted(() => ({ value: { role: "sponsor", appointmentId: null, capabilities: ["manual_holdings", "term_read"], sponsorOnly: ["manual_holdings"] } as Record<string, unknown> }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  const { isGuidanceRead, seedGuidanceResponse } = await import("@/lib/__tests__/_guidanceSeedFixture");
  return {
    ...actual,
    apiRequest: async (_method: string, url: string) =>
      isGuidanceRead(url) ? seedGuidanceResponse(url)
        : ({ ok: true, status: 200, json: async () => (url.endsWith("/managed-tier/preview") ? { managed: managed.value } : url.endsWith("/capabilities") ? caps.value : {}), text: async () => "{}" }) as unknown as Response,
  };
});
vi.mock("@/components/partner/managed/LegacyExecutionsProjection", () => ({ LegacyExecutionsProjection: ({ spvId }: { spvId: string }) => <div data-testid={`stub-legacy-${spvId}`} /> }));
vi.mock("@/components/partner/managed/TermHeaderLine", () => ({ default: ({ spvId }: { spvId: string }) => <div data-testid={`stub-term-${spvId}`} /> }));
vi.mock("@/components/VehicleActivityFeed", () => ({ default: ({ spvId, audience }: { spvId: string; audience: string }) => <div data-testid={`stub-feed-${audience}-${spvId}`} /> }));
vi.mock("@/components/partner/managed/ManualHoldingsCard", () => ({ ManualHoldingsCard: ({ spvId, currency, canWrite }: { spvId: string; currency: string; canWrite: boolean }) => <div data-testid={`stub-holdings-${spvId}-${currency}-${String(canWrite)}`} /> }));
import { SpvDetailTabs } from "../SpvDetailTabs";

/* eslint-disable @typescript-eslint/no-explicit-any */
const detail: any = {
  spv: { status: "open", jurisdiction: "canada", lpVisibility: "own_only", closeDate: null, targetRaiseMinor: 100, terms: {}, revisionHash: null, updatedAt: null, name: "Fixture vehicle" },
  mandate: { mode: "single_deal" }, fees: [], subscriptions: [], register: [], deployments: [], distributions: [], documents: [], transfers: [], capitalAccounts: [],
  closeSummary: { confirmedCount: 0, confirmedMinor: 0, targetMinor: 100, underTarget: true, shortfallMinor: 100, suggestedTargetMinor: 0, note: "" },
};
/* eslint-enable @typescript-eslint/no-explicit-any */

/* MSPV D-W3-FR3-1 (Wave 4): the managed mounts take the managed write flag (managing partner or associate), which the
   page passes beside the wider `canWrite`; the default mount here is a managing seat. */
function mount(tab: string, canManagedWrite = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><SpvDetailTabs spvId="spv_m" detail={detail} currency="USD" canWrite canManagedWrite={canManagedWrite} onChanged={() => {}} initialTab={tab} /></QueryClientProvider>);
}
afterEach(() => { cleanup(); managed.value = null; caps.value = { role: "sponsor", appointmentId: null, capabilities: ["manual_holdings", "term_read"], sponsorOnly: ["manual_holdings"] }; });

describe("W2 Phase 2 mounts on the vehicle detail", () => {
  it("mounts the term line and the activity feed on the overview, and the holdings card on the NAV tab", async () => {
    mount("overview");
    expect(await screen.findByTestId("stub-term-spv_m")).toBeTruthy();
    expect(screen.getByTestId("stub-feed-partner-spv_m")).toBeTruthy();
    cleanup();
    mount("nav");
    expect(await screen.findByTestId("stub-holdings-spv_m-USD-true")).toBeTruthy();
  });

  it("an administrator, who does not hold manual_holdings, gets the holdings card without its write controls", async () => {
    caps.value = { role: "administrator", appointmentId: "apt_1", capabilities: ["term_read"], sponsorOnly: ["manual_holdings"] };
    mount("nav");
    expect(await screen.findByTestId("stub-holdings-spv_m-USD-false")).toBeTruthy();
  });

  it("a BD seat, which the page lets write elsewhere but the managed write chain refuses, gets the holdings card without its write controls (D-W3-FR3-1)", async () => {
    mount("nav", false);
    expect(await screen.findByTestId("stub-holdings-spv_m-USD-false")).toBeTruthy();
  });

  it("the vehicle page passes the managed write flag as the server's managed write set, beside the wider page flag (D-W3-FR3-1)", () => {
    const { readFileSync } = require("node:fs") as typeof import("node:fs");
    const { resolve } = require("node:path") as typeof import("node:path");
    const page = readFileSync(resolve(process.cwd(), "client/src/pages/partner/PartnerSpvEngine.tsx"), "utf8");
    expect(page).toContain('canManagedWrite={me.subRole === "managing_partner" || me.subRole === "associate"}');
    const tabs = readFileSync(resolve(process.cwd(), "client/src/components/partner/SpvDetailTabs.tsx"), "utf8");
    expect(tabs).toContain("canManagedWrite = false,");
    expect(tabs.match(/canWrite=\{canManagedWrite/g)).toHaveLength(3);
    expect(tabs).toContain('<ManualHoldingsCard spvId={spvId} currency={currency} canWrite={canManagedWrite && capabilities.can("manual_holdings")} />');
    expect(tabs).toContain("<AdministrationTabShell spvId={spvId} canWrite={canManagedWrite} onChanged={onChanged} vehicleWoundDown={isSpvWoundDown(spv)} />");
    expect(tabs).toContain('<LookThroughControl spvId={spvId} canWrite={canManagedWrite && capabilities.can("look_through_policy")} />');
    /* the server's set the flag mirrors */
    const actor = readFileSync(resolve(process.cwd(), "server/lib/managedTier/managedActor.ts"), "utf8");
    expect(actor).toContain('export const MANAGED_WRITE_SUB_ROLES = ["managing_partner", "associate"] as const');
  });

  it("mounts the legacy execution projection only when the vehicle is managed", async () => {
    mount("documents");
    await waitFor(() => expect(screen.getByTestId("spv-detail-documents")).toBeTruthy());
    expect(screen.queryByTestId("stub-legacy-spv_m")).toBeNull();
    cleanup();
    managed.value = { administratorOfRecord: "sponsor_partner", managedTierEnabledAt: "2026-11-01T00:00:00Z", servicesAgreementRef: null };
    mount("documents");
    expect(await screen.findByTestId("stub-legacy-spv_m")).toBeTruthy();
  });
});
