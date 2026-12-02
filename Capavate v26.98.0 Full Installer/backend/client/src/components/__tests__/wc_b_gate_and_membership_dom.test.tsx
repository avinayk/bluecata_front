// @vitest-environment jsdom
/**
 * Group B (R-C-4, R-C-5) — the Collective gate no longer sends a seat holder to the partner workspace in
 * place of the application, says so in its own sentence when the ground cannot be read, and the
 * partner-membership probe uses the one soft URL and tolerates every non-partner answer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";

vi.mock("@/lib/queryClient", async (load) => ({ ...(await load<typeof import("@/lib/queryClient")>()), apiRequest: vi.fn() }));

import { apiRequest, ApiError } from "@/lib/queryClient";
import { CollectiveMemberGate } from "@/components/CollectiveMemberGate";
import { usePartnerMembership, PARTNER_ME_SOFT_URL } from "@/lib/usePartnerMembership";
import { usePartnerMembership as partnerFolderHook, PARTNER_ME_SOFT_URL as partnerFolderUrl } from "@/lib/partner/usePartnerMembership";

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const GATE = "/api/collective/gate-state";
const gateBody = (extra: Record<string, unknown>) => ({
  ok: true, isMember: false, isPartnerOnly: false, capTableExempt: false, accreditationStatus: "none",
  accessAllowed: false, requiresAccreditationDeclaration: false, denialReason: "partner_only",
  denialMessage: "A partner team member.", partnerWorkspaceRedirectTo: "/collective/partner/dashboard", ...extra,
});
function mountGate() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<RoleProvider><QueryClientProvider client={qc}><CollectiveMemberGate><div>member content</div></CollectiveMemberGate></QueryClientProvider></RoleProvider>);
}
beforeEach(() => { vi.mocked(apiRequest).mockReset(); });
afterEach(cleanup);

describe("gate and the ground", () => {
  it("keeps the partner workspace route for a partner team member with no ground (older response, no ground field)", async () => {
    vi.mocked(apiRequest).mockImplementation((async (_m: string, url: string) => url === GATE ? json(gateBody({})) : json({})) as never);
    mountGate();
    expect(await screen.findByTestId("button-collective-partner-workspace")).toBeTruthy();
    expect(screen.queryByTestId("button-collective-apply")).toBeNull();
  });
  it("keeps the partner workspace route when the ground is none", async () => {
    vi.mocked(apiRequest).mockImplementation((async (_m: string, url: string) => url === GATE ? json(gateBody({ ground: { kind: "none" } })) : json({})) as never);
    mountGate();
    expect(await screen.findByTestId("button-collective-partner-workspace")).toBeTruthy();
  });
  it.each(["partner_seat", "cap_table", "exempt"])("does not send a holder of the %s ground to the partner workspace", async (kind) => {
    vi.mocked(apiRequest).mockImplementation((async (_m: string, url: string) => url === GATE ? json(gateBody({ ground: { kind } })) : json({})) as never);
    mountGate();
    expect(await screen.findByTestId("button-collective-apply")).toBeTruthy();
    expect(screen.queryByTestId("button-collective-partner-workspace")).toBeNull();
    expect(screen.queryByText("member content")).toBeNull();
  });
  it("says the ground could not be read, in the guidance sentence, on GROUND_UNAVAILABLE", async () => {
    vi.mocked(apiRequest).mockImplementation((async (_m: string, url: string) => {
      if (url === GATE) throw new ApiError(503, "raw server text", "GROUND_UNAVAILABLE", null);
      return json({});
    }) as never);
    mountGate();
    expect((await screen.findByTestId("collective-gate-ground-unavailable")).textContent).toBe(COLLECTIVE_WAVE_C_SEED["collective.ground.unavailable"].body);
    expect(screen.getByTestId("collective-member-gate-error")).toBeTruthy();
    expect(document.body.textContent).not.toContain("GROUND_UNAVAILABLE");
  });
  it("keeps the earlier retry sentence for any other failure", async () => {
    vi.mocked(apiRequest).mockImplementation((async () => { throw new ApiError(500, "boom", "SOMETHING_ELSE", null); }) as never);
    mountGate();
    expect((await screen.findByTestId("collective-member-gate-error")).textContent).toContain("We could not verify your Collective access");
    expect(screen.queryByTestId("collective-gate-ground-unavailable")).toBeNull();
  });
});

function Probe({ useIt }: { useIt: typeof usePartnerMembership }) {
  const s = useIt();
  return <div data-testid="probe" data-ready={String(s.ready)} data-partner={String(s.isPartner)}>{s.identity?.partnerId ?? ""}</div>;
}
function mountProbe(useIt: typeof usePartnerMembership = usePartnerMembership) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><Probe useIt={useIt} /></QueryClientProvider>);
}
describe("usePartnerMembership", () => {
  it("is one implementation behind both import paths, asking for the soft read", () => {
    expect(partnerFolderHook).toBe(usePartnerMembership);
    expect(partnerFolderUrl).toBe(PARTNER_ME_SOFT_URL);
    expect(PARTNER_ME_SOFT_URL).toBe("/api/partner/me?soft=1");
  });
  it("resolves a partner from the identity payload", async () => {
    vi.mocked(apiRequest).mockImplementation((async () => json({ partnerId: "p_wc_b", subRole: "managing_partner" })) as never);
    mountProbe();
    await waitFor(() => expect(screen.getByTestId("probe").dataset.partner).toBe("true"));
    expect(vi.mocked(apiRequest)).toHaveBeenCalledWith("GET", "/api/partner/me?soft=1");
  });
  it("resolves the explicit soft non-partner answer to not a partner", async () => {
    vi.mocked(apiRequest).mockImplementation((async () => json({ ok: true, isPartner: false, identity: null })) as never);
    mountProbe();
    await waitFor(() => expect(screen.getByTestId("probe").dataset.ready).toBe("true"));
    expect(screen.getByTestId("probe").dataset.partner).toBe("false");
  });
  it.each([401, 403, 500])("resolves a %s to not a partner without throwing", async (status) => {
    vi.mocked(apiRequest).mockImplementation((async () => { throw new ApiError(status, "no", null, null); }) as never);
    mountProbe();
    await waitFor(() => expect(screen.getByTestId("probe").dataset.ready).toBe("true"));
    expect(screen.getByTestId("probe").dataset.partner).toBe("false");
  });
  it("treats a payload with no partner id as not a partner", async () => {
    vi.mocked(apiRequest).mockImplementation((async () => json({ ok: true })) as never);
    mountProbe();
    await waitFor(() => expect(screen.getByTestId("probe").dataset.ready).toBe("true"));
    expect(screen.getByTestId("probe").dataset.partner).toBe("false");
  });
});
