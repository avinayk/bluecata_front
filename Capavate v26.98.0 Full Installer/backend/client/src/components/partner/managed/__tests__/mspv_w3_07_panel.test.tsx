// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import WindDownPanel from "../WindDownPanel";
import { ApiError } from "@/lib/queryClient";
const api = vi.hoisted(() => ({
  records: {} as Record<string, any>, view: {} as any, next: null as any, failure: null as any,
  calls: [] as Array<{ method: string; url: string; body: any }>, missingGuidance: false,
}));
vi.mock("@/lib/queryClient", async original => ({ ...await original<any>(), apiRequest: async (method: string, url: string, body?: unknown) => {
  api.calls.push({ method, url, body });
  if (url.startsWith("/api/guidance?")) {
    const keys = new URL(url, "http://fixture.test").searchParams.get("keys")!.split(",");
    return { json: async () => ({ ok: true, records: api.missingGuidance ? {} : Object.fromEntries(keys.filter(k => api.records[k]).map(k => [k, api.records[k]])),
      missing: api.missingGuidance ? keys : keys.filter(k => !api.records[k]) }) };
  }
  if (method === "POST") {
    if (api.next) api.view = api.next;
    if (api.failure) throw api.failure;
  }
  return { json: async () => api.view };
} }));
vi.mock("@/components/DisclosureNotice", () => ({ DisclosureNotice: () => <div data-testid="templates-disclosure" /> }));
vi.mock("../adminPanelSlots", () => ({ panelCan: (props: any, cap: string) => props.can ? props.can(cap) : props.canWrite }));
const seed = JSON.parse(readFileSync("scripts/guidance/seed_inputs/wave3/items/W3-07.json", "utf8")) as Array<{ key: string; body: string }>;
const words = Object.fromEntries(seed.map(row => [row.key, row.body]));
const item = (key: string, state = "clear") => ({ key, state, guidanceKey: `wind_down.item.${key === "cash" ? "cash_unavailable" : key}`,
  sourceRefs: [{ table: "recorded_fixture", id: key }], detail: { reason: "recorded_fixture", amount_minor: "101", currency: "CAD" } });
const view = (ready = false) => ({
  preparation: { state: "prepared", accountsCompleteDeclaredAt: null, accountsCompleteDeclaredBy: null,
    chargesCreated: [{ kind: "exit_event", chargeId: null, skipped: "no_plan_amount" }] },
  evaluation: { evaluatedAt: "2026-11-07T12:00:00.000Z", ready, items: [
    item("unsettled_fees"), item("filing_rules_not_approved"), item("open_filings"), item("cash", ready ? "clear" : "unavailable"),
    item("unreconciled_lines"), item("activity_after_coverage"), item("review_queue"), item("manifest_not_reviewed"),
    item("tax_exports_unreviewed"), item("slips_unreviewed"), item("dissolution_documents"),
  ] },
  documents: [{ kind: "resolution_dissolution", instanceId: null, state: "awaiting_counsel_file", title: null, status: null, renderedSha256: null, missingValues: [], downloadUrl: null }],
  accounts: [{ id: "account_active", status: "active", currency: "CAD", maskedDisplay: "ending 4321" },
    { id: "account_superseded", status: "superseded", currency: "USD", maskedDisplay: "ending 5678" },
    { id: "account_pending", status: "pending_confirmation", currency: "CAD", maskedDisplay: "ending 9999" }],
  jobsOff: true, vehicleStatus: "draft",
});
function mount(props: Partial<Parameters<typeof WindDownPanel>[0]> = {}) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const result = render(<QueryClientProvider client={cache}><WindDownPanel spvId="fixture" canWrite {...props} /></QueryClientProvider>);
  return { ...result, cache };
}
beforeEach(() => {
  api.records = Object.fromEntries(seed.map(row => [row.key, { body: row.body, title: null, version: 1 }]));
  api.view = view(); api.next = null; api.failure = null; api.calls = []; api.missingGuidance = false;
});
afterEach(cleanup);
describe("W3-07 wind-down panel", () => {
  it("shows all eleven source-backed checks, unavailable and jobs-off states without write controls for a reader", async () => {
    mount({ canWrite: false, can: cap => cap === "wind_down_read" });
    expect(await screen.findByText(words["wind_down.jobs_off"])).toBeTruthy();
    expect(await screen.findByText(words["wind_down.state.unavailable"])).toBeTruthy();
    expect(screen.getAllByTestId(/^wind-down-item-/)).toHaveLength(11);
    const cash = screen.getByTestId("wind-down-item-cash");
    fireEvent.click(within(cash).getByText(words["wind_down.source_detail"]));
    expect(within(cash).getByText("recorded_fixture:cash")).toBeTruthy();
    expect(screen.queryByTestId("wind-down-reason")).toBeNull();
    expect(screen.queryByText(words["wind_down.complete.action"])).toBeNull();
    expect(api.calls.every(call => call.method === "GET")).toBe(true);
  });
  it("prepares separately without calling completion, and missing action guidance disables writes", async () => {
    api.view = { ...view(), preparation: null, evaluation: null, documents: [] };
    api.next = view();
    mount();
    fireEvent.change(await screen.findByTestId("wind-down-reason"), { target: { value: "Recorded sponsor request" } });
    const prepare = await screen.findByRole("button", { name: words["wind_down.prepare"] });
    await waitFor(() => expect((prepare as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(prepare);
    await screen.findByText(words["wind_down.prepared"]);
    expect(api.calls.filter(c => c.method === "POST")).toEqual([{ method: "POST", url: "/api/partner/me/spv/fixture/wind-down/prepare", body: { reason: "Recorded sponsor request" } }]);
    cleanup();
    api.missingGuidance = true; api.view = { ...view(), preparation: null, evaluation: null, documents: [] };
    mount();
    fireEvent.change(await screen.findByTestId("wind-down-reason"), { target: { value: "Recorded request" } });
    await waitFor(() => expect((screen.getByTestId("wind-down-prepare") as HTMLButtonElement).disabled).toBe(true));
    expect(api.calls.filter(c => c.method === "POST")).toHaveLength(1);
  });
  it("requires a declaration checkbox and evidence, includes superseded accounts and excludes pending accounts", async () => {
    mount();
    fireEvent.change(await screen.findByTestId("wind-down-reason"), { target: { value: "Reviewed the complete records" } });
    const declaration = await screen.findByRole("button", { name: words["wind_down.accounts_complete.action"] });
    expect((declaration as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(await screen.findByLabelText(words["wind_down.accounts_complete.confirm"]));
    await waitFor(() => expect((declaration as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(declaration);
    await waitFor(() => expect(api.calls.some(c => c.url.endsWith("/accounts-complete"))).toBe(true));
    const select = await screen.findByLabelText(words["wind_down.disposition.account"]);
    expect(within(select).getByText("ending 5678 (USD)")).toBeTruthy();
    expect(within(select).queryByText("ending 9999 (CAD)")).toBeNull();
    fireEvent.change(select, { target: { value: "account_superseded" } });
    fireEvent.change(screen.getByLabelText(words["wind_down.disposition.evidence"]), { target: { value: "recorded:closure" } });
    const submit = screen.getByRole("button", { name: words["wind_down.disposition.action"] });
    await waitFor(() => expect((submit as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(submit);
    await waitFor(() => expect(api.calls.some(c => c.url.endsWith("/account-dispositions"))).toBe(true));
    expect(api.calls.find(c => c.url.endsWith("/account-dispositions"))?.body).toEqual({
      reason: "Reviewed the complete records", bankDetailId: "account_superseded", kind: "closed_zero", evidenceRef: "recorded:closure",
    });
  });
  it("requires explicit completion confirmation and replaces stale ready checks with the server's refusal evidence", async () => {
    api.view = view(true); api.next = view(false);
    api.failure = new ApiError(409, "Recorded checks changed", "WIND_DOWN_NOT_READY", {
      guidanceKey: "wind_down.not_ready", detail: { evaluation: api.next.evaluation },
    });
    const changed = vi.fn(); mount({ onChanged: changed });
    fireEvent.change(await screen.findByTestId("wind-down-reason"), { target: { value: "Complete only after fresh checks" } });
    const complete = await screen.findByRole("button", { name: words["wind_down.complete.action"] });
    expect((complete as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(words["wind_down.complete.confirm"]));
    await waitFor(() => expect((complete as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(complete);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(await screen.findByText(words["wind_down.state.unavailable"])).toBeTruthy();
    expect(changed).not.toHaveBeenCalled();
    expect((screen.getByLabelText(words["wind_down.complete.confirm"]) as HTMLInputElement).checked).toBe(false);
    expect(api.calls.filter(c => c.method === "POST")).toHaveLength(1);
  });
  it("lets an explicit confirmed recheck refresh documents despite an old blocking snapshot", async () => {
    api.view = view(false); api.next = { ...view(true), preparation: { ...view().preparation, state: "completed" }, vehicleStatus: "wound_down" };
    mount();
    fireEvent.change(await screen.findByTestId("wind-down-reason"), { target: { value: "Fresh counsel copies are now available" } });
    fireEvent.click(await screen.findByLabelText(words["wind_down.complete.confirm"]));
    const complete = await screen.findByRole("button", { name: words["wind_down.complete.action"] });
    await waitFor(() => expect((complete as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(complete);
    expect(await screen.findByText(words["wind_down.completed"])).toBeTruthy();
    expect(screen.queryByTestId("wind-down-reason")).toBeNull();
    expect(api.calls.filter(c => c.method === "POST").map(c => c.url)).toEqual(["/api/partner/me/spv/fixture/wind-down/complete"]);
  });
  it("clears action input and confirmation when the vehicle changes and honors the outer write flag", async () => {
    api.view = view(true);
    const mounted = mount();
    fireEvent.change(await screen.findByTestId("wind-down-reason"), { target: { value: "Only this vehicle" } });
    fireEvent.click(await screen.findByLabelText(words["wind_down.complete.confirm"]));
    mounted.rerender(<QueryClientProvider client={mounted.cache}><WindDownPanel spvId="other" canWrite /></QueryClientProvider>);
    await waitFor(() => expect((screen.getByTestId("wind-down-reason") as HTMLInputElement).value).toBe(""));
    expect((screen.getByLabelText(words["wind_down.complete.confirm"]) as HTMLInputElement).checked).toBe(false);
    mounted.rerender(<QueryClientProvider client={mounted.cache}><WindDownPanel spvId="other" canWrite={false} can={() => true} /></QueryClientProvider>);
    expect(screen.queryByTestId("wind-down-reason")).toBeNull();
  });
  it("pins every new seed once at version one and keeps mandatory item wording guidance-driven", () => {
    expect(new Set(seed.map(row => row.key)).size).toBe(seed.length);
    expect(seed.every((row: any) => row.version === undefined || row.version === 1)).toBe(true);
    for (const row of view().evaluation.items) expect(words[row.guidanceKey]).toBeTruthy();
  });
  it("shows unknown opening balances explicitly and preserves exact currency-labelled minor-unit strings", async () => {
    const cash = api.view.evaluation.items.find((i: any) => i.key === "cash");
    cash.detail.accounts = [
      { bankDetailId: "unknown", maskedDisplay: "ending 1111", currency: "CAD", reason: "opening_balance_unknown", closingBalanceMinor: null, thresholdMinor: 0 },
      { bankDetailId: "known", maskedDisplay: "ending 2222", currency: "USD", reason: "cash_above_threshold", closingBalanceMinor: "9007199254740993", thresholdMinor: 0 },
    ];
    mount({ canWrite: false });
    expect(await screen.findByText(words["wind_down.cash.opening_balance_unknown"])).toBeTruthy();
    expect(await screen.findByText("Recorded closing balance in minor units: 9007199254740993 USD.")).toBeTruthy();
    expect(screen.queryByText("Recorded closing balance in minor units: 9007199254740993 CAD.")).toBeNull();
  });
});
