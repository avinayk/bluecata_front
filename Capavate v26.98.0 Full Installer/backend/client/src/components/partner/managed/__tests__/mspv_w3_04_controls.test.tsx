import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const state = vi.hoisted(() => ({ calls: [] as Array<{ method: string; url: string; body?: any }> }));
vi.mock("@/lib/queryClient", async original => {
  const actual = await original<typeof import("@/lib/queryClient")>();
  return { ...actual, apiRequest: async (method: string, url: string, body?: unknown) => {
    state.calls.push({ method, url, body });
    if (url.startsWith("/api/guidance")) {
      const keys = new URL(url, "http://fixture").searchParams.get("keys")!.split(",");
      return { json: async () => ({ ok: true, records: Object.fromEntries(keys.map(key => [key, { title: `Label ${key}`, body: `Advice ${key}` }])), missing: [] }) };
    }
    if (method === "GET" && url.startsWith("/api/investor/me/tax-slips")) {
      const entity = new URL(url, "http://fixture").searchParams.get("entityId");
      return { json: async () => ({ slips: [{ id: entity ? "entity-slip" : "personal-slip", fiscalYear: 2026, currency: "USD", cpaReference: "CPA fixture",
        data: { kind: "t5", identifiers: [{ masked: "***6789" }], fields: {
          paid: { label: entity ? "Entity paid amount" : "Personal paid amount", valueMinor: entity ? 202 : 101 },
        } } }] }) };
    }
    if (method === "GET" && url.endsWith("/tax-slips")) return { json: async () => ({
      currency: "USD", manifest: { status: "reviewed", outputs: [{ kind: "t5_data", applicable: true }] },
      batches: [{ id: "batch", kind: "t5", complete: false, slipCount: 1, totals: { slipsNetMinor: 91 },
        export: { fiscalYear: 2026, currency: "USD", status: "draft", manifestState: "reviewed", cpaReference: null },
        holders: [{ holderRef: "holder", disposition: "required_missing", reasonCategory: "identifier_missing", countryCode: "CA", sourceRefs: ["distribution"] }] }],
    }) };
    if (method === "GET" && url.endsWith("/tax-residency")) return { json: async () => ({
      assertions: [], subjects: [
        { investorId: "owner", investorEntityId: null, subjectKey: "personal", name: "Recorded personal holder" },
        { investorId: "owner", investorEntityId: "entity", subjectKey: "entity-subject", name: "Recorded entity holder" },
      ], forms: [
        { id: "personal-form", subject_kind: "investor", subject_id: "owner", form_kind: "ca_residency_declaration", signed_at: "2026-01-01" },
        { id: "entity-form", subject_kind: "entity", subject_id: "entity", form_kind: "crs_self_cert", signed_at: "2026-01-01" },
      ],
    }) };
    return { json: async () => ({ ok: true }) };
  } };
});
import { TaxSlipSection } from "../TaxSlipSection";
import { LpTaxDocumentNote, ReviewedTaxSlips } from "@/components/investor/LpTaxDocumentNote";
const label = (key: string) => `Label ${key}`;
function mount(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { ...render(<QueryClientProvider client={client}>{node}</QueryClientProvider>), client };
}
afterEach(() => { cleanup(); state.calls = []; });
it("offers only manifest outputs, starts blank and sends exact selected preparation facts", async () => {
  mount(<TaxSlipSection spvId="vehicle" canWrite fiscalYear={2026} />);
  const kind = await screen.findByLabelText(label("tax.slip.ui.kind"));
  expect((kind as HTMLSelectElement).value).toBe("");
  expect(within(kind).queryByRole("option", { name: "NR4 data" })).toBeNull();
  fireEvent.change(kind, { target: { value: "t5" } });
  fireEvent.submit(screen.getByTestId("slip-prepare-form"));
  await waitFor(() => expect(state.calls.some(call => call.method === "POST" && call.url.endsWith("/tax-slips") &&
    JSON.stringify(call.body) === JSON.stringify({ kind: "t5", fiscalYear: 2026, currency: "USD" }))).toBe(true));
  expect(screen.getByText("Advice tax.slip.not_reviewed")).toBeTruthy();
});
it("does not invent a year or expose write controls without the capability", async () => {
  const view = mount(<TaxSlipSection spvId="vehicle" canWrite fiscalYear={null} />);
  await screen.findByTestId("slip-prepare-form");
  expect((screen.getByRole("button", { name: "Prepare data" }) as HTMLButtonElement).disabled).toBe(true);
  view.rerender(<QueryClientProvider client={view.client}><TaxSlipSection spvId="vehicle" canWrite can={() => false} fiscalYear={2026} /></QueryClientProvider>);
  await screen.findByTestId("slip-batch-batch");
  // review C7: the batch state sentence is a guidance record, not text composed on the screen
  await waitFor(() => expect(screen.getByTestId("slip-batch-batch-state").textContent).toBe("Advice tax.slip.ui.batch_needs_disposition"));
  expect(screen.queryByTestId("slip-prepare-form")).toBeNull(); expect(screen.queryByTestId("residency-form")).toBeNull();
  expect(screen.getByText("Download prepared data").getAttribute("href")).toBe("/api/partner/me/spv/vehicle/tax-slips/batch/download");
});
it("records an exact entity declaration and never offers the personal form for it", async () => {
  mount(<TaxSlipSection spvId="vehicle" canWrite fiscalYear={2026} />);
  const holder = await screen.findByLabelText(label("tax.residency.ui.holder"));
  fireEvent.change(holder, { target: { value: "entity-subject" } });
  const form = within(screen.getByTestId("residency-form"));
  const source = await form.findByLabelText(label("tax.residency.ui.source"));
  expect(within(source).queryByText(/ca_residency_declaration/)).toBeNull();
  for (const [key, value] of [["tax.residency.ui.country", "US"], ["tax.residency.ui.from", "2026-01-01"],
    ["tax.residency.ui.source", "entity-form"], ["tax.slip.ui.reason", "Signed entity declaration"]] as const) {
    fireEvent.change(form.getByLabelText(label(key)), { target: { value } });
  }
  fireEvent.submit(screen.getByTestId("residency-form"));
  await waitFor(() => expect(state.calls.find(call => call.method === "POST" && call.url.endsWith("/tax-residency"))?.body).toEqual({
    investorId: "owner", investorEntityId: "entity", countryCode: "US", effectiveFrom: "2026-01-01", effectiveTo: null,
    sourceFormRecordId: "entity-form", reason: "Signed entity declaration", supersedesId: null,
  }));
});
it("requires an explicit CPA category and records the chosen review without editing the frozen totals", async () => {
  mount(<TaxSlipSection spvId="vehicle" canWrite fiscalYear={2026} />);
  const reviewNode = await screen.findByTestId("slip-review-batch"), form = within(reviewNode);
  fireEvent.change(await form.findByLabelText(label("tax.slip.ui.disposition")), { target: { value: "not_applicable" } });
  const category = await form.findByLabelText(label("tax.slip.ui.reason_category"));
  expect((category as HTMLSelectElement).value).toBe("");
  fireEvent.change(category, { target: { value: "exempt_recipient" } });
  for (const [key, value] of [["tax.slip.ui.cpa_reference", "CPA reference"], ["tax.slip.ui.reviewer_name", "Named reviewer"],
    ["tax.slip.ui.reviewed_at", "2026-08-01T10:00"]] as const) fireEvent.change(form.getByLabelText(label(key)), { target: { value } });
  fireEvent.submit(reviewNode);
  await waitFor(() => expect(state.calls.find(call => call.url.endsWith("/record-review"))?.body).toEqual({
    cpaReference: "CPA reference", reviewerName: "Named reviewer", reviewedAt: new Date("2026-08-01T10:00").toISOString(),
    dispositions: [{ holderRef: "holder", disposition: "not_applicable", reasonCategory: "exempt_recipient" }],
  }));
});
it("keys the reviewed LP list by vehicle and exact entity without retaining personal figures", async () => {
  const view = mount(<ReviewedTaxSlips spvId="vehicle" />);
  expect(await screen.findByText("Personal paid amount")).toBeTruthy();
  view.rerender(<QueryClientProvider client={view.client}><ReviewedTaxSlips spvId="vehicle" entityId="entity" /></QueryClientProvider>);
  expect(await screen.findByText("Entity paid amount")).toBeTruthy(); expect(screen.queryByText("Personal paid amount")).toBeNull();
  expect(state.calls.some(call => call.url.includes("/api/investor/me/tax-slips?spvId=vehicle&entityId=entity"))).toBe(true);
});
it("keeps the pre-existing note byte-identical and makes no slip read when spvId is absent", () => {
  const view = render(<LpTaxDocumentNote jurisdiction="canadian_lp" />);
  const before = view.container.innerHTML;
  view.rerender(<LpTaxDocumentNote jurisdiction="canadian_lp" spvId={undefined} entityId={null} />);
  expect(view.container.innerHTML).toBe(before);
  expect(state.calls.filter(call => call.url.includes("/tax-slips"))).toEqual([]);
});
