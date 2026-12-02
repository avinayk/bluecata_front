import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const state = vi.hoisted(() => ({ calls: [] as Array<{ method: string; url: string; body?: any }>,
  version: "v2", failed: false, rules: [] as any[] }));
vi.mock("@/lib/queryClient", async original => {
  const actual = await original<typeof import("@/lib/queryClient")>();
  return { ...actual, apiRequest: async (method: string, url: string, body?: unknown) => {
    state.calls.push({ method, url, body });
    if (url.startsWith("/api/guidance")) {
      const keys = new URL(url, "http://fixture").searchParams.get("keys")!.split(",");
      return { json: async () => ({ ok: true, missing: [], records: Object.fromEntries(keys.map(key =>
        [key, { title: `Distinct ${key}`, body: `Wording ${key}`, version: 1 }])) }) };
    }
    if (method === "GET" && url.endsWith("/waterfall")) return { json: async () => ({
      waterfallVersion: state.version, basis: "whole_spv", vehicleName: "Recorded vehicle", currency: "CAD",
      legalForm: "ontario_corporation", terms: {}, sequence: { steps: [] }, readiness: null,
      elections: [{ id: "election", amount_minor: 91, currency: "CAD", dividend_date: "2026-07-01", status: "prepared" }],
      distributions: [{ id: "distribution", record_date: "2026-07-01" }],
    }) };
    if (method === "GET" && url.includes("distribution-sequence-rules")) return { json: async () => ({ rules: state.rules }) };
    if (state.failed) throw new actual.ApiError(409, "Refused", "DISTRIBUTION_NOT_READY", {
      guidanceKey: "distribution.refusal.distribution_not_ready",
      readiness: { ready: false, items: [{ key: "resolution", state: "blocking", sourceRefs: ["document-slot"] }] },
    });
    return { json: async () => url.endsWith("/preview") ? {
      preview: { tiers: { lpTotalMinor: 91 }, readiness: { ready: true, items: [] } },
    } : { ok: true } };
  } };
});
vi.mock("../../Wave211AttestationPanel", () => ({
  Wave211AttestationPanel: () => <p>Existing money confirmation</p>,
  useWave211Attestation: () => ({ state: {}, patch: vi.fn(), reset: vi.fn(), complete: false,
    bodyFields: () => ({ confirmationFromExistingGate: true }) }),
}));
import DistributionPanel from "../DistributionPanel";
import DistributionSequences from "@/pages/admin/DistributionSequences";
function mount(node: React.ReactNode) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);
}
afterEach(() => { cleanup(); state.calls = []; state.version = "v2"; state.failed = false; state.rules = []; });
const label = (key: string) => `Distinct ${key}`;
function set(key: string, value: string) { fireEvent.change(screen.getByLabelText(label(key)), { target: { value } }); }

it("uses substituted guidance, empty values, exact record facts and the existing money confirmation", async () => {
  mount(<DistributionPanel spvId="vehicle" canWrite />);
  const form = await screen.findByTestId("distribution-record-form");
  await screen.findByLabelText(label("distribution.ui.amount"));
  expect((screen.getByLabelText(label("distribution.ui.amount")) as HTMLInputElement).value).toBe("");
  set("distribution.ui.amount", "91"); set("distribution.readiness.record_date", "2026-07-01");
  set("distribution.ui.designation", "eligible"); set("distribution.readiness.resolution", "resolution");
  fireEvent.change(screen.getByLabelText("Event"), { target: { value: "dividend" } });
  fireEvent.submit(form);
  await waitFor(() => expect(state.calls.find(call => call.url.endsWith("/distributions"))?.body).toEqual({
    event: "dividend", grossProceedsMinor: 91, currency: "CAD", recordDate: "2026-07-01",
    dividendDesignation: "eligible", resolutionInstanceId: "resolution", confirmationFromExistingGate: true,
  }));
  expect(screen.getByText("Wording distribution.waterfall_v2.what")).toBeTruthy();
  expect(screen.getByText(/: Payment file$/).closest("a")?.getAttribute("href")).toContain("/vehicle/distributions/distribution/payment-file");
});
it("retains a refused readiness list rather than a stale preview", async () => {
  state.failed = true; mount(<DistributionPanel spvId="vehicle" canWrite />);
  await screen.findByTestId("distribution-record-form");
  await screen.findByLabelText(label("distribution.ui.amount"));
  set("distribution.ui.amount", "91"); set("distribution.readiness.record_date", "2026-07-01");
  fireEvent.click(screen.getByRole("button", { name: "Preview" }));
  expect(await screen.findByTestId("distribution-readiness")).toBeTruthy();
  expect(screen.getByText(/blocking/)).toBeTruthy();
  expect(screen.queryByTestId("distribution-preview-result")).toBeNull();
});
it("does not claim that a preview was saved and clears the result after an input change", async () => {
  mount(<DistributionPanel spvId="vehicle" canWrite />);
  await screen.findByLabelText(label("distribution.ui.amount"));
  set("distribution.ui.amount", "91"); set("distribution.readiness.record_date", "2026-07-01");
  fireEvent.click(screen.getByRole("button", { name: "Preview" }));
  expect(await screen.findByTestId("distribution-preview-result")).toBeTruthy();
  expect(screen.queryByText("Wording distribution.ui.saved")).toBeNull();
  set("distribution.readiness.record_date", "2026-07-02");
  await waitFor(() => expect(screen.queryByTestId("distribution-preview-result")).toBeNull());
});
it("hides all distribution and election writes from a read-only administrator", async () => {
  mount(<DistributionPanel spvId="vehicle" canWrite can={capability => capability === "distributions_read"} />);
  await screen.findByTestId("distribution-panel");
  expect(screen.queryByRole("button", { name: "Record distribution" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Prepare election" })).toBeNull();
});
it("keeps sequence JSON read-only and approves only the displayed stored rule with counsel evidence", async () => {
  state.rules = [{ id: "rule", legal_form: "ontario_lp", version: 1, status: "draft",
    sequence_json: JSON.stringify({ steps: [{ key: "return_of_capital", label_guidance_key: "distribution.step.return_of_capital", requires: null }],
      requires_resolution: true }), counsel_reference: null }];
  mount(<DistributionSequences />);
  const row = await screen.findByTestId("sequence-rule");
  expect(within(row).queryByRole("textbox", { name: "As stored" })).toBeNull();
  expect(within(row).getByText("As stored").closest("details")?.open).toBe(false);
  fireEvent.change(within(row).getByLabelText("Counsel reference"), { target: { value: "Counsel file 91" } });
  fireEvent.click(within(row).getByRole("button", { name: "Approve this sequence" }));
  await waitFor(() => expect(state.calls.find(call => call.url.endsWith("/rule/approve"))?.body).toEqual({ counselReference: "Counsel file 91" }));
  fireEvent.change(within(row).getByLabelText("Step key"), { target: { value: "changed" } });
  expect((within(row).getByRole("button", { name: "Approve this sequence" }) as HTMLButtonElement).disabled).toBe(true);
});
