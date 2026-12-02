/**
 * LD2776 · Wave 2 — client half of Collective co-membership.
 *
 *   Connections        ONE server read; four honest states (loading / unavailable
 *                      with Retry / empty / list); shows names, shared registers
 *                      (names only, vehicles marked) and sectors — never positions.
 *   CollectiveMembers  renders the server's `coMember` flag and `sectorsHeld`
 *                      chips; a masked row stays "Private Investor"; a
 *                      non-co-member detail says "Sectors only — Capavate never shows another member’s positions".
 *   ApplyToCollective  source pin: the checklist states the ONE ground
 *                      (confirmed cap-table position, or operator exemption) and
 *                      marks the other signals informational; the 503 / 409 copy
 *                      is present.
 *
 * The REAL components are mounted; only the network boundary (`apiRequest`) is stubbed.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import fs from "node:fs";
import path from "node:path";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import Connections from "@/pages/collective/Connections";
import CollectiveMembers from "@/pages/collective/CollectiveMembers";

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}
function mount(node: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const { hook } = memoryLocation({ path: "/", static: true });
  return render(<QueryClientProvider client={qc}><Router hook={hook}>{node}</Router></QueryClientProvider>);
}
const SRC = (rel: string) => fs.readFileSync(path.resolve(__dirname, "../../../", rel), "utf8");

beforeEach(() => { apiRequestMock.mockReset(); });
afterEach(() => { cleanup(); });

const CONNECTIONS = {
  connections: [
    { userId: "u_peer", displayName: "Priya Nair", sharedCapTables: [{ companyId: "co_a", name: "Acme Robotics", isVehicle: false }], sectorsHeld: ["Fintech", "Robotics"] },
    { userId: "u_lp", displayName: "Private Investor", sharedCapTables: [{ companyId: "spv_1", name: "Northstar SPV I", isVehicle: true }], sectorsHeld: [] },
  ],
};

describe("Connections — one server read, four honest states", () => {
  it("lists connections with names, shared registers (vehicles marked) and sectors; never a position or amount", async () => {
    apiRequestMock.mockResolvedValueOnce(jsonResponse(CONNECTIONS));
    const { container } = mount(<Connections />);
    await waitFor(() => expect(screen.getByTestId("connections-list")).toBeTruthy());
    expect(apiRequestMock).toHaveBeenCalledWith("GET", "/api/collective/me/connections");
    expect(screen.getByTestId("connection-name-u_peer").textContent).toBe("Priya Nair");
    expect(screen.getByTestId("connection-shared-u_peer").textContent).toBe("Acme Robotics");
    expect(screen.getByTestId("connection-sectors-u_peer").textContent).toBe("FintechRobotics");
    expect(screen.getByTestId("connection-name-u_lp").textContent).toBe("Private Investor");
    expect(screen.getByTestId("connection-shared-u_lp").textContent).toBe("Northstar SPV I (vehicle)");
    expect(screen.getByTestId("connection-sectors-u_lp").textContent).toMatch(/No sector recorded/);
    expect(container.textContent).not.toMatch(/\$|amount|commitment|mutual/i);
    expect(screen.getByTestId("connections-subtitle").textContent).toMatch(/never anyone's position/);
  });
  it("empty state when the member shares no cap table with another Collective member", async () => {
    apiRequestMock.mockResolvedValueOnce(jsonResponse({ connections: [] }));
    mount(<Connections />);
    await waitFor(() => expect(screen.getByTestId("connections-empty")).toBeTruthy());
    expect(screen.getByTestId("connections-empty").textContent).toMatch(/No fellow cap-table members are in the Collective yet/);
  });
  it("503 → unavailable state with Retry that refetches and recovers (never an empty list)", async () => {
    apiRequestMock
      .mockRejectedValueOnce(new Error("503: {\"error\":\"CONNECTIONS_UNAVAILABLE\"}"))
      .mockResolvedValueOnce(jsonResponse(CONNECTIONS));
    mount(<Connections />);
    await waitFor(() => expect(screen.getByTestId("connections-error")).toBeTruthy());
    expect(screen.queryByTestId("connections-empty")).toBeNull();
    expect(screen.getByTestId("connections-error").textContent).toMatch(/could not be loaded right now\. Nothing is shown/);
    fireEvent.click(screen.getByTestId("connections-retry"));
    await waitFor(() => expect(screen.getByTestId("connections-list")).toBeTruthy());
    expect(apiRequestMock).toHaveBeenCalledTimes(2);
  });
  it("W2 R2 (Sol §8): a 200 whose body is not the contract renders the UNAVAILABLE state, never the empty state (connections and directory)", async () => {
    apiRequestMock.mockResolvedValueOnce(jsonResponse({}));
    mount(<Connections />);
    await screen.findByTestId("connections-error");
    expect(screen.queryByTestId("connections-empty")).toBeNull();
    cleanup();
    apiRequestMock.mockResolvedValueOnce(jsonResponse({}));
    mount(<CollectiveMembers />);
    await screen.findByTestId("error-members");
    expect(screen.queryByTestId("empty-members")).toBeNull();
  });
  it("masked-unreadable rows are reported, never dropped silently (W2 closure): a notice names how many are shown masked", async () => {
    apiRequestMock.mockResolvedValueOnce(jsonResponse({
      connections: [...CONNECTIONS.connections, { userId: "anon_1", displayName: "Private Investor", sharedCapTables: [], sectorsHeld: [] }],
      maskedUnreadable: 1,
    }));
    mount(<Connections />);
    await waitFor(() => expect(screen.getByTestId("connections-list")).toBeTruthy());
    expect(screen.getByTestId("connections-masked-unreadable").textContent).toMatch(/One connection could not be read right now and is shown as/);
    expect(screen.getByTestId("connection-name-anon_1").textContent).toBe("Private Investor");
  });
  it("loading state is shown while the read is in flight", () => {
    apiRequestMock.mockReturnValueOnce(new Promise(() => { /* never resolves */ }));
    mount(<Connections />);
    expect(screen.getByTestId("connections-loading")).toBeTruthy();
  });
  it("source pin: nothing is derived client-side (no fabricated mutual counts; no second read)", () => {
    const src = SRC("pages/collective/Connections.tsx");
    expect(src).not.toMatch(/mutualDeals|sharedSoftCircles|\/api\/collective\/me\/positions/);
    expect((src.match(/apiRequest\(/g) ?? []).length).toBe(1);
  });
});

describe("CollectiveMembers — co-member flag and sectors held", () => {
  const MEMBERS = {
    total: 3,
    maskedUnreadable: 0,
    members: [
      { id: "ac_1", kind: "investor", type: "individual", status: "active", region: "US", industries: [], stages: [], tags: [], displayName: "Priya Nair", initials: "PN", coMember: true, sectorsHeld: ["Fintech", "Robotics"], website: "https://priya.example" },
      { id: "ac_2", kind: "investor", type: "individual", status: "active", region: "US", industries: [], stages: [], tags: [], displayName: "Private Investor", initials: "PI", coMember: false, sectorsHeld: ["Fintech"] },
      { id: "ac_3", kind: "investor", type: "individual", status: "active", region: "US", industries: [], stages: [], tags: [], displayName: "Private Investor", initials: "PI", coMember: false, sectorsHeld: [] },
    ],
  };
  it("a co-member is named and flagged with the full sector list; a stranger is 'Private Investor' with k-anonymous sectors; no sectors → no chip row", async () => {
    apiRequestMock.mockResolvedValueOnce(jsonResponse(MEMBERS));
    mount(<CollectiveMembers />);
    await waitFor(() => expect(screen.getByTestId("card-member-ac_1")).toBeTruthy());
    expect(screen.getByTestId("name-ac_1").textContent).toBe("Priya Nair");
    expect(screen.getByTestId("comember-ac_1").textContent).toMatch(/Fellow cap-table member/);
    expect(screen.getAllByTestId("chip-sector-held-ac_1").map((c) => c.textContent)).toEqual(["Fintech", "Robotics"]);
    expect(screen.getByTestId("name-ac_2").textContent).toBe("Private Investor");
    expect(screen.queryByTestId("comember-ac_2")).toBeNull();
    expect(screen.getAllByTestId("chip-sector-held-ac_2").map((c) => c.textContent)).toEqual(["Fintech"]);
    expect(screen.queryByTestId("sectors-held-ac_3")).toBeNull();
  });
  it("opening a non-co-member's detail says sectors only — Capavate never shows another member’s positions", async () => {
    apiRequestMock.mockResolvedValueOnce(jsonResponse(MEMBERS));
    mount(<CollectiveMembers />);
    await waitFor(() => expect(screen.getByTestId("card-member-ac_2")).toBeTruthy());
    fireEvent.click(screen.getByTestId("card-member-ac_2"));
    await waitFor(() => expect(screen.getByTestId("sheet-member-detail")).toBeTruthy());
    expect(screen.getByTestId("text-detail-name").textContent).toBe("Private Investor");
    expect(screen.getByTestId("chip-detail-sector-held-Fintech")).toBeTruthy();
    expect(screen.getByTestId("sheet-member-detail").textContent).toMatch(/Sectors only — Capavate never shows another member’s positions/);
  });
  it("503 → the error banner is shown (the directory is never silently empty)", async () => {
    apiRequestMock.mockRejectedValueOnce(new Error("503: {\"error\":\"DIRECTORY_UNAVAILABLE\"}"));
    mount(<CollectiveMembers />);
    await waitFor(() => expect(screen.getByTestId("error-members")).toBeTruthy());
    expect(screen.getByTestId("error-members").textContent).toMatch(/could not be loaded right now/);
    expect(screen.queryByTestId("card-member-ac_1")).toBeNull();
    expect(screen.queryByTestId("empty-members")).toBeNull(); // unavailable and "No members found" are mutually exclusive (W2 review)
  });
});

describe("ApplyToCollective — the ONE ground (source pin)", () => {
  const src = SRC("pages/investor/ApplyToCollective.tsx");
  it("the checklist has exactly one required ground (cap-table position OR operator exemption) and marks the other signals informational", () => {
    expect(src).toMatch(/Confirmed position on a Capavate cap table \(required\)/);
    expect(src).toMatch(/ok: Boolean\(passes\.investorOnCapTable\) \|\| Boolean\(elig\.data\?\.capTableExempt\)/);
    expect((src.match(/required: true/g) ?? []).length).toBe(1);
    expect(src).toMatch(/Founder of a Capavate company \(informational\)/);
    expect(src).toMatch(/Authorised signatory on a Capavate company \(informational\)/);
    expect(src).toMatch(/Vouched for by a consortium partner \(informational\)/);
    expect(src).toMatch(/elig-one-ground-copy/);
  });
  it("a refused / unavailable submit tells the applicant WHY (server message on 409 / 503), never only 'Please try again' (Grok W2 §7)", () => {
    expect(src).toMatch(/status === 409 \|\| status === 503 \? \(err\.message \|\| ""\)\.trim\(\)/);
    expect(src).toMatch(/status === 409 \? "Not eligible" : status === 503 \? "Temporarily unavailable" : "Could not submit"/);
  });
  it("the server's one-ground, exemption and 503 reasons each have user-facing copy", () => {
    expect(src).toMatch(/Collective membership requires a confirmed position on a Capavate cap table\./);
    expect(src).toMatch(/Cap-table requirement waived by a Capavate Collective operator\./);
    expect(src).toMatch(/Your cap-table position could not be verified right now\. Please try again shortly\./);
    expect(src).toMatch(/capTableExempt\?: boolean/);
  });
  it("no client-side eligibility is computed from founder/signatory/partner signals", () => {
    expect(src).not.toMatch(/eligible\s*=\s*.*founderOfCompany/);
    expect(src).not.toMatch(/founderOfCompany\s*\|\|\s*passes\.investorOnCapTable/);
  });
});
