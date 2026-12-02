import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: [] as string[], records: {} as Record<string, unknown>,
  failProfile: false, failKyc: null as { status: number; code: string } | null, toast: vi.fn(),
  writes: [] as unknown[],
  compliance: { kycStatus: "verified", accreditationStatus: "self_certified", jurisdiction: "CA" },
  impactOverride: undefined as unknown,
  impact: {
    ok: true, enabled: false, evaluatedAt: "2026-11-06T00:00:00.000Z",
    losingAccess: [{ companyId: "co_losing", companyName: "Losing Fixture Ltd", lastPeriodEnd: "2000-01-01T00:00:00.000Z", hasInFlightDeployment: true }],
    gainingAccess: [{ companyId: "co_gaining", companyName: "Gaining Fixture Ltd", hasInFlightDeployment: false }],
    counts: { losingAccess: 1, gainingAccess: 1, losingAccessWithInFlightDeployment: 1 },
  },
}));
vi.mock("../queryClient", async importOriginal => ({
  ...await importOriginal<typeof import("../queryClient")>(),
  apiRequest: async (method: string, url: string, data?: unknown) => {
    if (method === "POST" && url.endsWith("/kyc")) {
      if (state.failKyc) throw new ApiError(state.failKyc.status, "Upload fixture refusal.", state.failKyc.code, { error: state.failKyc.code });
      return { json: async () => ({ ok: true, added: [{ name: "identity.pdf", sizeBytes: 1024 }] }) };
    }
    if (method === "PATCH" && state.failProfile) throw Object.assign(new Error("Server profile refusal."), { status: 503, code: "PROFILE_WRITE_FAILED" });
    if (method === "PATCH") return { json: async () => ({}) };
    if (url.includes("/api/partner/me/compliance/")) {
      if (method === "PUT") {
        state.writes.push(data);
        state.compliance = { ...state.compliance, ...(data as typeof state.compliance) };
      }
      return { json: async () => ({ profile: state.compliance, gates: {} }) };
    }
    expect(method).toBe("GET");
    state.calls.push(url);
    return { json: async () => url.startsWith("/api/guidance?")
      ? { ok: true, records: state.records, missing: [] } : state.impactOverride === undefined ? state.impact : state.impactOverride };
  },
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: state.toast }), toast: (...args: unknown[]) => state.toast(...args) }));
vi.mock("@/lib/entitlement", () => ({ useEntitlement: () => ({ data: { userId: "u-fixture-investor" }, isLoading: false }) }));

import { VehicleHolderBadge } from "@/pages/founder/CapTable";
import { VehicleMembershipImpactPanel } from "@/pages/admin/Pricing";
import { SpvDeploymentLifecyclePanel, opsErrorMessage } from "@/components/partner/SpvOperationsPanels";
import { SpvDetailTabs, spvErrorMessage } from "@/components/partner/SpvDetailTabs";
import { ApiError } from "../queryClient";
import { GUIDANCE_UNAVAILABLE_TEXT } from "../guidance";
import Profile from "@/pages/investor/Profile";
import { SEED_INVESTOR_PROFILE } from "../profile/seed";
import { RoleProvider } from "../role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { fmtLocaleDate } from "../format";

const record = (body: string, title: string | null = null, why: string | null = null, example: string | null = null) =>
  /* MSPV W1-18: the five-part projection adds ruleReference and glossaryKeys to every record view */
  ({ body, title, why, example, ruleReference: null, glossaryKeys: null, version: 1 });
function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, queryFn: async () => SEED_INVESTOR_PROFILE } } });
  return render(<QueryClientProvider client={client}><RoleProvider><TooltipProvider>{node}</TooltipProvider></RoleProvider></QueryClientProvider>);
}
beforeEach(() => {
  state.calls = []; state.records = {}; state.failProfile = false; state.failKyc = null; state.impactOverride = undefined; state.toast.mockClear(); state.writes = [];
  state.compliance = { kycStatus: "verified", accreditationStatus: "self_certified", jurisdiction: "CA" };
});
afterEach(cleanup);

describe("G2 stored guidance at the client boundary", () => {
  it("asks for the vehicle key and renders the stored sponsor explanation as text", async () => {
    state.records = { "captable.holder.vehicle": record("Stored sponsor: {sponsorName}.", "Stored vehicle marker", "Stored missing sponsor.") };
    wrap(<VehicleHolderBadge sponsorName="Sponsor <b>" />);
    const badge = await screen.findByTestId("vehicle-holder-badge");
    expect(badge.textContent).toBe("Stored vehicle marker");
    expect(badge.title).toBe("Stored sponsor: Sponsor <b>.");
    expect(badge.querySelector("b")).toBeNull();
    expect(state.calls).toEqual(["/api/guidance?keys=captable.holder.vehicle&audience=founder"]);
  });

  it("uses the stored missing-sponsor explanation instead of inventing a sponsor", async () => {
    state.records = { "captable.holder.vehicle": record("Stored sponsor: {sponsorName}.", "Vehicle", "Stored missing sponsor.") };
    wrap(<VehicleHolderBadge />);
    expect((await screen.findByTestId("vehicle-holder-badge")).title).toBe("Stored missing sponsor.");
  });

  it("shows the unavailable literal when the vehicle key is absent", async () => {
    wrap(<VehicleHolderBadge />);
    expect((await screen.findByTestId("vehicle-holder-badge")).textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
  });

  it("requests the retry key for the lifecycle panel and maps all three commit refusals through it", async () => {
    const stored = record("Stored retry explanation.");
    state.records = { "deployment.commit.retry": stored };
    wrap(<SpvDeploymentLifecyclePanel spvId="spv_fixture" deployments={[]} currency="USD" canWrite={false} onChanged={() => {}} />);
    await waitFor(() => expect(state.calls).toContain("/api/guidance?keys=deployment.commit.retry&audience=partner"));
    for (const code of ["LEDGER_COMMIT_FAILED", "DEPLOYMENT_LEDGER_MISMATCH", "DEPLOYMENT_MARK_FAILED"]) {
      expect(opsErrorMessage({ code }, { "deployment.commit.retry": stored })).toBe("Stored retry explanation.");
      expect(opsErrorMessage({ code })).toBe(GUIDANCE_UNAVAILABLE_TEXT);
    }
    expect(opsErrorMessage({ code: "INVALID_SHARES" })).toBe("Enter a whole number of shares.");
  });

  it("prefers only the typed membership refusal's server message and preserves an unrelated refusal", () => {
    const payload = { error: "SPV_COMPANY_MEMBERSHIP_REQUIRED", message: "Stored dated membership explanation." };
    const error = new ApiError(402, payload.message, payload.error, payload);
    expect(spvErrorMessage(error)).toBe(payload.message);
    expect(spvErrorMessage(new ApiError(402, "Generic fallback.", payload.error, { error: payload.error }))).toBe(GUIDANCE_UNAVAILABLE_TEXT);
    expect(spvErrorMessage({ code: "INVESTOR_ID_REQUIRED", message: "A different server sentence." })).toBe("Investor ID required.");
  });

  it("shows affected company counts, dates and pending-deployment flags without offering a write", async () => {
    state.records = {
      "membership.switch.what": record("Stored switch explanation.", "Stored switch title", "This is not a section heading.", "This is not a section heading either."),
      "membership.impact.losing": record("Stored losing explanation.", "Stored losing heading"),
      "membership.impact.gaining": record("Stored gaining explanation.", "Stored gaining heading"),
    };
    wrap(<VehicleMembershipImpactPanel />);
    await screen.findByText("co_losing");
    expect(screen.getByTestId("vehicle-membership-impact-losing").textContent).toContain("Stored losing heading (1)");
    expect(screen.getByTestId("vehicle-membership-impact-gaining").textContent).toContain("Stored gaining heading (1)");
    expect(screen.getByText("Losing Fixture Ltd")).toBeTruthy();
    expect(screen.getByText("Gaining Fixture Ltd")).toBeTruthy();
    expect(screen.getByText("co_losing").tagName).toBe("CODE");
    expect(screen.getByText(fmtLocaleDate("2000-01-01T00:00:00.000Z")).getAttribute("datetime")).toBe("2000-01-01T00:00:00.000Z");
    expect(screen.getByText(fmtLocaleDate(state.impact.evaluatedAt))).toBeTruthy();
    expect(screen.queryByText("2000-01-01T00:00:00.000Z")).toBeNull();
    expect(screen.queryByText("This is not a section heading.")).toBeNull();
    expect(screen.getByTestId("vehicle-membership-impact").id).toBe("vehicle-membership-impact");
    expect((screen.getByTestId("vehicle-membership-switch-state") as HTMLInputElement).disabled).toBe(true);
    const flags = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect(flags.map(flag => flag.checked)).toEqual([false, true, false]);
    expect(flags.every(flag => flag.disabled)).toBe(true);
    expect(state.calls).toContain("/api/guidance?keys=membership.impact.gaining%2Cmembership.impact.losing%2Cmembership.switch.what&audience=admin");
    expect(state.calls).toContain("/api/admin/company-standings/vehicle-impact");
    expect(state.calls).toHaveLength(2);
  });

  it.each([
    { name: "null", body: null },
    { name: "empty body", body: {} },
    { name: "missing counts", body: { ...state.impact, counts: undefined } },
    { name: "invalid count", body: { ...state.impact, counts: { ...state.impact.counts, losingAccess: "1" } } },
    { name: "invalid row", body: { ...state.impact, losingAccess: [{}] } },
    { name: "failed body", body: { ...state.impact, ok: false } },
  ])("refuses a malformed impact response without crashing the Pricing panel: $name", async ({ body }) => {
    state.impactOverride = body;
    wrap(<VehicleMembershipImpactPanel />);
    expect((await screen.findByTestId("vehicle-membership-impact-error")).getAttribute("role")).toBe("alert");
    expect(screen.queryByTestId("vehicle-membership-impact-losing")).toBeNull();
    expect(screen.getByTestId("vehicle-membership-impact")).toBeTruthy();
  });

  it("honours the impact link anchor after the Pricing panel mounts", async () => {
    const previousUrl = window.location.href;
    const previousScroll = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView");
    const scroll = vi.fn();
    Object.defineProperty(Element.prototype, "scrollIntoView", { value: scroll, configurable: true });
    window.history.replaceState({}, "", "/admin/fees?tab=capavate-pricing#vehicle-membership-impact");
    try {
      wrap(<VehicleMembershipImpactPanel />);
      await screen.findByText("Losing Fixture Ltd");
      expect(scroll).toHaveBeenCalledWith({ block: "start" });
    } finally {
      cleanup();
      window.history.replaceState({}, "", previousUrl);
      if (previousScroll) Object.defineProperty(Element.prototype, "scrollIntoView", previousScroll);
      else delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("shows the stored profile failure explanation on a real failed save callback", async () => {
    state.records = { "profile.save_failed": record("Stored profile write refusal.") };
    state.failProfile = true;
    wrap(<Profile />);
    await screen.findByTestId("button-save-draft");
    await waitFor(() => expect(state.calls).toContain("/api/guidance?keys=profile.save_failed&audience=investor"));
    fireEvent.click(screen.getByTestId("button-save-draft"));
    await waitFor(() => expect(state.toast).toHaveBeenCalledWith(expect.objectContaining({
      description: "Stored profile write refusal.", variant: "destructive",
    })));
    expect(state.toast).toHaveBeenCalledTimes(1);
  });

  it("shows only the existing success toast after the draft request succeeds", async () => {
    state.records = { "profile.save_failed": record("Stored profile write refusal.") };
    wrap(<Profile />);
    fireEvent.click(await screen.findByTestId("button-save-draft"));
    await waitFor(() => expect(state.toast).toHaveBeenCalledWith({ title: "Saved", description: "Investor profile draft saved." }));
    expect(state.toast).toHaveBeenCalledTimes(1);
  });

  it.each([
    { status: 503, code: "PROFILE_WRITE_FAILED", stored: true },
    { status: 500, code: "PROFILE_WRITE_FAILED", stored: false },
    { status: 503, code: "OTHER_FAILURE", stored: false },
  ])("uses stored KYC failure copy only for $status / $code", async ({ status, code, stored }) => {
    state.records = { "profile.save_failed": record("Stored profile upload refusal.") };
    state.failKyc = { status, code };
    wrap(<Profile />);
    fireEvent.click(await screen.findByTestId("step-button-2"));
    const input = await screen.findByTestId("input-kyc-files");
    fireEvent.change(input, { target: { files: [new File(["fixture"], "identity.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(state.toast).toHaveBeenCalledTimes(1));
    expect(state.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Upload failed", variant: "destructive" }));
    expect(state.toast.mock.calls[0][0].description === "Stored profile upload refusal.").toBe(stored);
  });

  it("retains successful KYC upload and document rendering", async () => {
    wrap(<Profile />);
    fireEvent.click(await screen.findByTestId("step-button-2"));
    fireEvent.change(await screen.findByTestId("input-kyc-files"), { target: { files: [new File(["fixture"], "identity.pdf")] } });
    await waitFor(() => expect(state.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "KYC documents uploaded" })));
    expect(screen.getByTestId("list-kyc-docs").textContent).toContain("identity.pdf");
    expect(state.toast).toHaveBeenCalledTimes(1);
  });

  it("round-trips optional jurisdiction without changing the managing partner's compliance decisions", async () => {
    state.records = { "compliance.jurisdiction.why": record("Stored jurisdiction explanation.", "Stored jurisdiction title") };
    wrap(<SpvDetailTabs spvId="spv_fixture" detail={{ spv: { status: "open" }, register: [
      { investorId: "u_fixture", commitmentMinor: 1000, ownershipPct: 50 },
      { investorId: "u_fixture_2", commitmentMinor: 1000, ownershipPct: 50 },
    ] }}
      currency="USD" canWrite={true} onChanged={() => {}} initialTab="compliance" />);
    fireEvent.change(screen.getByTestId("spv-investor-compliance-select"), { target: { value: "u_fixture" } });
    const input = await screen.findByTestId("spv-investor-compliance-jurisdiction") as HTMLInputElement;
    await waitFor(() => expect(input.value).toBe("CA"));
    fireEvent.change(input, { target: { value: "US" } });
    fireEvent.click(screen.getByTestId("spv-investor-compliance-save"));
    await waitFor(() => expect(state.writes).toEqual([{ kycStatus: "verified", accreditationStatus: "self_certified", jurisdiction: "US" }]));
    fireEvent.change(input, { target: { value: "DE" } });
    fireEvent.change(screen.getByTestId("spv-investor-compliance-select"), { target: { value: "u_fixture_2" } });
    await waitFor(() => expect((screen.getByTestId("spv-investor-compliance-jurisdiction") as HTMLInputElement).value).toBe("US"));
    fireEvent.change(screen.getByTestId("spv-investor-compliance-jurisdiction"), { target: { value: "" } });
    fireEvent.click(screen.getByTestId("spv-investor-compliance-save"));
    await waitFor(() => expect(state.writes).toEqual([
      { kycStatus: "verified", accreditationStatus: "self_certified", jurisdiction: "US" },
      { kycStatus: "verified", accreditationStatus: "self_certified", jurisdiction: null },
    ]));
    expect(state.calls).toContain("/api/guidance?keys=compliance.jurisdiction.why&audience=partner");
    expect(screen.getByTestId("help-compliance-jurisdiction").textContent).toBe("Stored jurisdiction explanation.");
  });
});
