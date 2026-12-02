/**
 * LD2776 · Wave 1 — client half of per-vehicle LP discovery (D-4).
 *
 *   LpDiscoveryField   the ONE creation-time control: two options, defaults to
 *                      "open", reports a change, states "set once".
 *   Doors              every vehicle-creating door mounts the shared field and
 *                      sends `lpDiscovery` in its POST body (source-level pin —
 *                      no second copy of the control anywhere).
 *   FellowLpsCard      four honest states: restricted · open+rows (Message link
 *                      honours allowDM) · open+empty · neutral/unavailable; the
 *                      roster is NOT requested when discovery is restricted.
 *   emptyHoldersCopy   restricted → sponsor copy; null → neutral; else fallback.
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

import { LpDiscoveryField, lpDiscoveryLabel, LP_DISCOVERY_OPTIONS } from "@/components/partner/LpDiscoveryField";
import { FellowLpsCard } from "@/components/investor/FellowLpsCard";
import { emptyHoldersCopy } from "@/lib/investor/useLpDiscovery";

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

describe("LpDiscoveryField — the one creation-time control", () => {
  it("renders exactly the two modes, marks the current value, reports a change and says it is set once", () => {
    const onChange = vi.fn();
    mount(<LpDiscoveryField idPrefix="t" value="open" onChange={onChange} />);
    expect(LP_DISCOVERY_OPTIONS.map((o) => o.value)).toEqual(["open", "restricted"]);
    expect((screen.getByTestId("t-radio-open") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByTestId("t-radio-restricted") as HTMLInputElement).checked).toBe(false);
    expect(screen.getByTestId("t-help").textContent).toMatch(/Set once, at creation/);
    // D-13: the restricted copy is NARROW — it promises invisibility within THIS vehicle only
    expect(screen.getByTestId("t-field").textContent).toMatch(/in this vehicle/);
    expect(screen.getByTestId("t-field").textContent).toMatch(/other cap tables/);
    fireEvent.click(screen.getByTestId("t-radio-restricted"));
    expect(onChange).toHaveBeenCalledWith("restricted");
    expect(lpDiscoveryLabel("restricted")).toMatch(/Restricted/);
    expect(lpDiscoveryLabel("open")).toMatch(/Open/);
    expect(lpDiscoveryLabel(undefined)).toMatch(/Open/); // absent = engine default
  });
});

describe("Doors — every vehicle-creating door mounts the shared field and posts lpDiscovery", () => {
  const doors = [
    "pages/partner/PartnerSpvEngine.tsx",
    "pages/partner/PartnerSpvs.tsx",
    "pages/partner/PartnerFunds.tsx",
    "pages/partner/PartnerClientDetail.tsx",
    "pages/partner/PartnerManagedFounders.tsx",
    "pages/admin/PartnerDetail.tsx",
  ];
  for (const d of doors) {
    it(`${d} imports LpDiscoveryField (no local copy) and sends lpDiscovery`, () => {
      const s = SRC(d);
      expect(s).toMatch(/import \{[^}]*LpDiscoveryField[^}]*\} from "@\/components\/partner\/LpDiscoveryField"/);
      expect(s).toMatch(/<LpDiscoveryField\b/);
      expect(s).toMatch(/lpDiscovery:\s*(w|form|f|draft|state|onBehalf|ob|sf|ff|spvForm|fundForm|create|c|p|body)\w*\.lpDiscovery|lpDiscovery,/);
      // no second radio control for the same concept
      expect((s.match(/name=["'`][^"'`]*lp-?discovery/gi) ?? []).length).toBe(0);
    });
  }
  it("SpvDetailTabs shows the setting read-only (creation-only — no PATCH control)", () => {
    const s = SRC("components/partner/SpvDetailTabs.tsx");
    expect(s).toMatch(/lpDiscoveryLabel\(/);
    expect(s).not.toMatch(/<LpDiscoveryField\b/);
  });
});

describe("FellowLpsCard — four honest states", () => {
  it("restricted: explains the sponsor's choice and never requests the roster", async () => {
    apiRequestMock.mockImplementation(async (_m: string, url: string) => {
      if (url.endsWith("/lp-discovery")) return jsonResponse({ companyId: "spv_r", isVehicle: true, lpDiscovery: "restricted" });
      throw new Error(`unexpected ${url}`);
    });
    mount(<FellowLpsCard spvId="spv_r" />);
    await screen.findByTestId("fellow-lps-restricted");
    expect(screen.queryByTestId("fellow-lps-empty")).toBeNull();
    expect(apiRequestMock.mock.calls.some(([, u]) => String(u).includes("/co-members"))).toBe(false);
  });

  it("open + rows: lists privacy-filtered fellow LPs; Message link honours allowDM; privacy note shown", async () => {
    apiRequestMock.mockImplementation(async (_m: string, url: string) => {
      if (url.endsWith("/lp-discovery")) return jsonResponse({ companyId: "spv_o", isVehicle: true, lpDiscovery: "open" });
      if (url.endsWith("/co-members")) return jsonResponse([
        { userId: "u_a", displayLabel: "Private Investor", allowDM: true },
        { userId: "u_b", displayLabel: "Private Investor", allowDM: false },
      ]);
      throw new Error(`unexpected ${url}`);
    });
    mount(<FellowLpsCard spvId="spv_o" />);
    await screen.findByTestId("fellow-lps-list");
    expect(screen.getByTestId("fellow-lp-u_a")).toBeTruthy();
    expect(screen.getByTestId("fellow-lp-dm-u_a").getAttribute("href")).toContain("targetUserId=u_a");
    expect(screen.queryByTestId("fellow-lp-dm-u_b")).toBeNull();
    expect(screen.getByTestId("fellow-lps-privacy-note").textContent).toMatch(/never shown/);
    expect(screen.getByTestId("fellow-lps-card").textContent).not.toMatch(/\$|USD|\d{3,}/); // no amounts anywhere
  });

  it("open + empty: says no other LP is discoverable yet (not an error)", async () => {
    apiRequestMock.mockImplementation(async (_m: string, url: string) => {
      if (url.endsWith("/lp-discovery")) return jsonResponse({ companyId: "spv_o", isVehicle: true, lpDiscovery: "open" });
      if (url.endsWith("/co-members")) return jsonResponse([]);
      throw new Error(`unexpected ${url}`);
    });
    mount(<FellowLpsCard spvId="spv_o" />);
    await screen.findByTestId("fellow-lps-empty");
    expect(screen.queryByTestId("fellow-lps-unavailable")).toBeNull();
  });

  it("open + roster 503: a loading-failure message with a Retry control that re-requests the roster, never 'none yet'", async () => {
    let fail = true;
    apiRequestMock.mockImplementation(async (_m: string, url: string) => {
      if (url.endsWith("/lp-discovery")) return jsonResponse({ companyId: "spv_o", isVehicle: true, lpDiscovery: "open" });
      if (url.endsWith("/co-members")) {
        if (fail) throw new Error("503: {\"error\":\"CO_MEMBERS_UNAVAILABLE\"}");
        return jsonResponse([{ userId: "u_a", displayLabel: "Private Investor", allowDM: true }]);
      }
      throw new Error(`unexpected ${url}`);
    });
    mount(<FellowLpsCard spvId="spv_o" />);
    await screen.findByTestId("fellow-lps-unavailable");
    expect(screen.queryByTestId("fellow-lps-empty")).toBeNull();
    fail = false;
    fireEvent.click(screen.getByTestId("fellow-lps-retry"));
    await screen.findByTestId("fellow-lps-list");
  });

  it("setting unreadable (5xx on lp-discovery): a failure state with Retry; the roster is NOT requested; never neutral, never 'none yet'", async () => {
    const err = Object.assign(new Error("LP_DISCOVERY_UNAVAILABLE"), { status: 503 });
    apiRequestMock.mockImplementation(async (_m: string, url: string) => {
      if (url.endsWith("/lp-discovery")) throw err;
      throw new Error(`unexpected ${url}`);
    });
    mount(<FellowLpsCard spvId="spv_x" />);
    await screen.findByTestId("fellow-lps-setting-unavailable");
    expect(screen.getByTestId("fellow-lps-setting-retry")).toBeTruthy();
    await waitFor(() => expect(apiRequestMock.mock.calls.some(([, u]) => String(u).includes("/co-members"))).toBe(false));
    expect(screen.queryByTestId("fellow-lps-empty")).toBeNull();
    expect(screen.queryByTestId("fellow-lps-neutral")).toBeNull();
  });

  it("R2 (Sol N-3): a NETWORK failure on lp-discovery (TypeError, no status) is the retryable failure state — never neutral, never 'none yet'", async () => {
    apiRequestMock.mockImplementation(async (_m: string, url: string) => {
      if (url.endsWith("/lp-discovery")) throw new TypeError("Failed to fetch");
      throw new Error(`unexpected ${url}`);
    });
    mount(<FellowLpsCard spvId="spv_x" />);
    await screen.findByTestId("fellow-lps-setting-unavailable");
    expect(screen.getByTestId("fellow-lps-setting-retry")).toBeTruthy();
    expect(screen.queryByTestId("fellow-lps-neutral")).toBeNull();
    expect(screen.queryByTestId("fellow-lps-empty")).toBeNull();
    await waitFor(() => expect(apiRequestMock.mock.calls.some(([, u]) => String(u).includes("/co-members"))).toBe(false));
  });

  it("W2 review (Sol N-3 decode): a 200 whose body is not the contract (malformed JSON / isVehicle missing) is the retryable failure state — never neutral", async () => {
    for (const body of ["{not json", JSON.stringify({ companyId: "spv_x" })]) {
      apiRequestMock.mockImplementation(async (_m: string, url: string) => {
        if (url.endsWith("/lp-discovery")) return new Response(body, { status: 200, headers: { "content-type": "application/json" } });
        throw new Error(`unexpected ${url}`);
      });
      mount(<FellowLpsCard spvId="spv_x" />);
      await screen.findByTestId("fellow-lps-setting-unavailable");
      expect(screen.queryByTestId("fellow-lps-neutral")).toBeNull();
      expect(screen.queryByTestId("fellow-lps-empty")).toBeNull();
      cleanup();
    }
  });

  it("not entitled / not a register (404 on lp-discovery): neutral state, roster not requested", async () => {
    const err = Object.assign(new Error("not found"), { status: 404 });
    apiRequestMock.mockImplementation(async (_m: string, url: string) => {
      if (url.endsWith("/lp-discovery")) throw err;
      throw new Error(`unexpected ${url}`);
    });
    mount(<FellowLpsCard spvId="spv_x" />);
    await screen.findByTestId("fellow-lps-neutral");
    await waitFor(() => expect(apiRequestMock.mock.calls.some(([, u]) => String(u).includes("/co-members"))).toBe(false));
  });
});

describe("emptyHoldersCopy — shared empty-list explanation (MVI and Discuss dialog)", () => {
  it("restricted → sponsor copy; null → neutral; loading → checking; open/company → caller fallback", () => {
    expect(emptyHoldersCopy({ companyId: "x", isVehicle: true, lpDiscovery: "restricted" }, false, "FB")).toMatch(/sponsor restricted/);
    expect(emptyHoldersCopy(null, false, "FB")).toMatch(/not available/);
    expect(emptyHoldersCopy(undefined, true, "FB")).toMatch(/Checking/);
    expect(emptyHoldersCopy({ companyId: "x", isVehicle: true, lpDiscovery: "open" }, false, "FB")).toBe("FB");
    expect(emptyHoldersCopy({ companyId: "x", isVehicle: false, lpDiscovery: null }, false, "FB")).toBe("FB");
  });
  it("both consumers use the shared helper (no third copy of the copy)", () => {
    for (const f of ["components/investor/MemberValueIntelligenceInvestor.tsx", "components/investor/DiscussWithCapTableDialog.tsx"]) {
      expect(SRC(f)).toMatch(/emptyHoldersCopy\(/);
    }
  });
});
