import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WIZARD_DEFAULTS, fieldsFor, makeCtx } from "@shared/spvWizardCatalogue";
const state = vi.hoisted(() => ({ version: "v2", fail: false, calls: [] as Array<{ method: string; url: string; body?: any }> }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("wouter", async original => ({ ...await original<typeof import("wouter")>(), useRoute: () => [true, { id: "vehicle" }] }));
vi.mock("@/lib/partner/useRequirePartnerRole", () => ({ useRequirePartnerRole: () => ({
  ready: true, identity: { tier: "professional", subRole: "managing_partner", identity: { name: "Fixture partner" } },
}) }));
vi.mock("@/components/partner/PartnerShell", () => ({ PartnerShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/partner/PartnerSpvSwitcher", () => ({ PartnerSpvSwitcher: () => null }));
vi.mock("@/components/partner/Wave211AttestationPanel", () => ({
  Wave211AttestationPanel: () => <p>Existing money confirmation</p>,
  useWave211Attestation: () => ({ state: {}, patch: vi.fn(), reset: vi.fn(), complete: true,
    bodyFields: () => ({ existingConfirmation: true }) }),
}));
vi.mock("@/lib/queryClient", async original => ({
  ...await original<typeof import("@/lib/queryClient")>(),
  apiRequest: async (method: string, url: string, body?: any) => {
    state.calls.push({ method, url, body });
    if (url.startsWith("/api/guidance")) {
      const keys = new URL(url, "http://fixture").searchParams.get("keys")!.split(",");
      return { json: async () => ({ ok: true, records: Object.fromEntries(keys.map(key => [key, { title: `Label ${key}`, body: `Advice ${key}` }])), missing: [] }) };
    }
    if (url.endsWith("/waterfall")) return { json: async () => ({ waterfallVersion: state.version, legalForm: "ontario_corporation", currency: "USD" }) };
    if (url.endsWith("/lp-roster")) return { json: async () => ({ subscribers: [], invites: [] }) };
    if (method === "GET" && url === "/api/partner/me/spvs/vehicle") return { json: async () => ({ spv: detail.spv }) };
    if (method === "POST" && state.fail) {
      const { ApiError } = await import("@/lib/queryClient");
      throw new ApiError(409, "Refused", "DISTRIBUTION_NOT_READY", { readiness: { ready: false, items: [{ key: "resolution", state: "blocking", sourceRefs: ["document"] }] } });
    }
    return { json: async () => url.endsWith("/preview") ? state.version === "v2"
      ? { preview: { tiers: { returnOfCapitalMinor: 101, preferredReturnMinor: 202, gpCatchUpMinor: 303, residualMinor: 404,
        realizedProfitMinor: 505, gpCarryMinor: 606, platformCarryMinor: 707, lpTotalMinor: 808 } } }
      : { split: { tiers: [{ tier: "Legacy stored split", amountMinor: 91 }], lpTotalMinor: 91, gpTotalMinor: 0, tiered: false } }
      : { ok: true } };
  },
}));
import { SpvDetailTabs } from "../../SpvDetailTabs";
import PartnerSpvDetail from "@/pages/partner/PartnerSpvDetail";
import { FieldRenderer } from "@/pages/partner/spvWizard/FieldRenderer";
const detail: any = { spv: { id: "vehicle", name: "Recorded vehicle", jurisdiction: "canadian_lp", status: "open", currency: "USD",
  lpVisibility: "own_only", terms: {}, carryBasis: "whole_spv", distributions: [], capitalCalls: [], lps: [], deployments: [], targetRaiseMinor: 0 },
  mandate: { mode: "single_deal" }, fees: [], subscriptions: [], register: [], deployments: [], distributions: [], documents: [], transfers: [], capitalAccounts: [] };
function mount(node: React.ReactNode) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);
}
const label = (key: string) => `Label ${key}`;
async function facts(scope: ReturnType<typeof within>) {
  fireEvent.change(await scope.findByLabelText(label("distribution.readiness.record_date")), { target: { value: "2026-07-01" } });
  fireEvent.change(scope.getByLabelText(label("distribution.ui.designation")), { target: { value: "eligible" } });
  fireEvent.change(scope.getByLabelText(label("distribution.readiness.resolution")), { target: { value: "document" } });
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); state.calls = []; state.fail = false; state.version = "v2"; });
it("renders all stored v2 preview tiers, sends exact governance facts and removes stale results", async () => {
  mount(<SpvDetailTabs spvId="vehicle" detail={detail} currency="USD" canWrite onChanged={() => {}} initialTab="distributions" />);
  const form = within(await screen.findByTestId("spv-distribution-preview"));
  await facts(form);
  fireEvent.change(form.getByTestId("spv-preview-gross"), { target: { value: "9.00" } });
  fireEvent.click(form.getByTestId("spv-preview-run"));
  const table = await screen.findByTestId("distribution-v2-preview");
  expect(within(table).getAllByRole("row")).toHaveLength(8);
  const sent = state.calls.find(call => call.method === "POST" && call.url.endsWith("/preview"))!.body;
  expect(sent).toMatchObject({ grossProceedsMinor: 900, recordDate: "2026-07-01", dividendDesignation: "eligible", resolutionInstanceId: "document" });
  expect(sent).not.toHaveProperty("prefReturnPct");
  expect((form.getByTestId("spv-preview-hurdle") as HTMLInputElement).disabled).toBe(true);
  fireEvent.change(form.getByTestId("spv-preview-gross"), { target: { value: "8.00" } });
  await waitFor(() => expect(screen.queryByTestId("distribution-v2-preview")).toBeNull());
  state.fail = true;
  fireEvent.click(form.getByTestId("spv-preview-run"));
  expect(await screen.findByTestId("distribution-readiness")).toBeTruthy();
  expect(screen.queryByTestId("distribution-v2-preview")).toBeNull();
});
it("retains the original v1 split and editable preview-only hurdle", async () => {
  state.version = "v1";
  mount(<SpvDetailTabs spvId="vehicle" detail={detail} currency="USD" canWrite onChanged={() => {}} initialTab="distributions" />);
  const form = within(await screen.findByTestId("spv-distribution-preview"));
  await waitFor(() => expect(state.calls.some(call => call.url.endsWith("/waterfall"))).toBe(true));
  fireEvent.change(form.getByTestId("spv-preview-gross"), { target: { value: "9.00" } });
  fireEvent.click(form.getByTestId("spv-preview-run"));
  expect(await screen.findByTestId("spv-preview-result")).toBeTruthy();
  expect((form.getByTestId("spv-preview-hurdle") as HTMLInputElement).disabled).toBe(false);
  expect(state.calls.find(call => call.method === "POST" && call.url.endsWith("/preview"))!.body).not.toHaveProperty("recordDate");
});
it("passes the record card's governance facts alongside its existing confirmation and shows refused readiness", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  mount(<PartnerSpvDetail />);
  const form = within(await screen.findByTestId("partner-spv-distribution-form"));
  await facts(form);
  fireEvent.change(form.getByTestId("partner-spv-distribution-amount"), { target: { value: "9.00" } });
  fireEvent.change(form.getByTestId("partner-spv-distribution-cost-basis"), { target: { value: "1.00" } });
  state.fail = true;
  fireEvent.click(form.getByTestId("partner-spv-distribution-submit"));
  await waitFor(() => expect(state.calls.some(call => call.method === "POST" && call.url.endsWith("/distributions"))).toBe(true));
  expect(state.calls.find(call => call.method === "POST" && call.url.endsWith("/distributions"))!.body).toMatchObject({
    grossProceedsMinor: 900, costBasisMinor: 100, existingConfirmation: true,
    recordDate: "2026-07-01", dividendDesignation: "eligible", resolutionInstanceId: "document",
  });
  expect(await form.findByTestId("distribution-readiness")).toBeTruthy();
});
it("adds managed terms guidance only to the managed pref and catch-up controls", async () => {
  for (const administration of ["", "sponsor_partner"]) {
    const values = { ...WIZARD_DEFAULTS, administration, jur: "canadian_lp", deal: "pooled" };
    const ctx = makeCtx(values), fields = Array.from({ length: 10 }, (_, i) => fieldsFor(i + 1, values, ctx)).flat()
      .filter(field => field.k === "pref" || field.k === "catchup");
    expect(fields).toHaveLength(2);
    for (const field of fields) {
      const view = mount(<FieldRenderer field={field} values={values} ctx={ctx} currency="USD" onChange={() => {}} />);
      if (administration) {
        expect(field.policy).toBe("engine");
        expect(await screen.findByText("Advice distribution.waterfall_v2.terms_applied")).toBeTruthy();
      } else {
        expect(field.managedTermsGuidanceKey).toBeUndefined();
        expect(screen.queryByText("Advice distribution.waterfall_v2.terms_applied")).toBeNull();
      }
      view.unmount();
    }
  }
});
