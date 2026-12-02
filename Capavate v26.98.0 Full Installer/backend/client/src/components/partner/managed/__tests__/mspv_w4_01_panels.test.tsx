/**
 * MSPV Wave 4 · W4-01 (G4) · the Phase 2 screens: fee lines and provisional notes on the Filings panel, the first-sale
 * section, the anchor fields and holiday calendars on the Filing rules page, the Fee schedules page, the K-1 refusal
 * lines on the Tax panel and the fee beside each open obligation on the Wind-down panel. Every key the new screens
 * name is pinned to a seed record.
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const api = vi.hoisted(() => ({ calls: [] as Array<{ method: string; url: string; body: any }>, routes: {} as Record<string, unknown> }));
vi.mock("@/lib/queryClient", async original => ({ ...await original<any>(), apiRequest: async (method: string, url: string, body?: unknown) => {
  api.calls.push({ method, url, body });
  const result = api.routes[`${method} ${url}`];
  if (result === undefined) throw new Error(`Unrouted fixture ${method} ${url}`);
  return { json: async () => result };
} }));
vi.mock("@/lib/guidance", () => ({
  GuidanceText: ({ k, vars }: { k: string; vars?: Record<string, unknown> }) => vars ? `${k}: ${JSON.stringify(vars)}` : k,
  useGuidance: (keys: readonly string[]) => ({ status: "ready", records: Object.fromEntries(keys.map(k => [k, { body: k, title: k }])), missing: [] }),
  guidanceBody: (_: unknown, key: string) => key, interpolate: (body: string) => body, GUIDANCE_UNAVAILABLE_TEXT: "guidance.unavailable",
}));
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>, PageBody: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/components/DisclosureNotice", () => ({ DisclosureNotice: () => null }));
import FilingsPanel from "../FilingsPanel";
import TaxPanel from "../TaxPanel";
import WindDownPanel from "../WindDownPanel";
import FilingRules from "@/pages/admin/FilingRules";
import FeeSchedules from "@/pages/admin/FeeSchedules";

afterEach(() => { cleanup(); api.calls.length = 0; api.routes = {}; });
const base = "/api/partner/me/spv/spv_fixture";
function mount(node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}
const recorded = { state: "recorded", amountMinor: 30000, currency: "USD", scheduleId: "ffs_one" };
const blank = (reason: string) => ({ state: "not_recorded", reason, guidanceKey: "filing.fee.not_recorded" });
const obligation = (id: string, over: Record<string, unknown> = {}) => ({ id, title: `Recorded ${id}`, filing_key: id, guidance_key: "filing.delaware.form_d",
  period_key: "ONCE", due_at: "2026-02-25", state: "upcoming", status: "upcoming", filed_reference: null, prepared: null, fee: blank("none"), provisional: null, ...over });
const filings = (over: Record<string, unknown> = {}) => ({ obligations: [], pendingRules: [], earlierPeriods: [], skipped: null, jobsOff: false,
  ruleSet: { rules: [{ trigger: "fixed_date" }] }, vehicleFilingFee: blank("no_incorporation_rule"), ...over });

describe("W4-01 Filings panel", () => {
  it("shows each obligation's fee or the named blank with its reason, the provisional note and the plan fee line", async () => {
    api.routes[`GET ${base}/filings`] = filings({ obligations: [
      obligation("annual_tax", { fee: recorded, prepared: { provisional_resolved: { calendar_key: "us_federal" } } }),
      obligation("form_d", { fee: blank("more_than_one"), provisional: { reason: "holiday_calendar_missing", calendarKey: "us_federal", dueYear: 2026, guidanceKey: "filing.holiday_calendar_missing" } }),
    ] });
    mount(<FilingsPanel spvId="spv_fixture" canWrite={false} />);
    expect((await screen.findByTestId("filing-fee-annual_tax")).textContent).toBe('filing.fee.ui.recorded: {"amount":"30000","currency":"USD"}');
    expect(screen.getByTestId("filing-fee-form_d").textContent).toBe("filing.fee.not_recorded filing.fee.reason.more_than_one");
    expect(screen.getByTestId("filing-provisional-form_d").textContent).toBe("filing.holiday_calendar_missing");
    expect(screen.queryByTestId("filing-provisional-annual_tax")).toBeNull();
    expect(screen.getByTestId("filing-plan-fee-line").textContent).toBe("filing.fee.not_recorded filing.fee.reason.no_incorporation_rule");
    expect(screen.queryByText("filing.view_preparation")).toBeNull();
    expect(screen.queryByTestId("filing-anchors-section")).toBeNull();
    expect(api.calls.map(call => call.url)).toEqual([`${base}/filings`]);
  });

  it("records a first-sale date only with the formation facts capability and refreshes the filings", async () => {
    api.routes[`GET ${base}/filings`] = filings({ ruleSet: { rules: [{ trigger: "first_sale" }] } });
    api.routes[`GET ${base}/filing-anchors`] = { ok: true, guidanceKey: "filing.anchor.what", facts: [
      { id: "faf_old", anchorKind: "first_sale", offeringRef: "series_a", stateCode: null, civilDate: "2026-02-01", evidenceRef: "ledger:old", supersededFactId: null, changedAt: "x", current: false },
      { id: "faf_new", anchorKind: "first_sale", offeringRef: "series_a", stateCode: "NY", civilDate: "2026-02-10", evidenceRef: "ledger:new", supersededFactId: null, changedAt: "x", current: true },
    ] };
    api.routes[`POST ${base}/filing-anchors`] = { ok: true, fact: { id: "faf_third" } };
    const reader = mount(<FilingsPanel spvId="spv_fixture" canWrite can={cap => cap === "filings"} />);
    expect((await screen.findByTestId("filing-anchor-faf_old")).textContent).toContain("filing.anchor.ui.federal");
    expect(screen.getByTestId("filing-anchor-faf_old").textContent).toContain("filing.anchor.ui.replaced");
    expect(screen.getByTestId("filing-anchor-faf_new").textContent).toContain("filing.anchor.ui.current");
    expect(screen.queryByTestId("filing-anchor-form")).toBeNull();
    reader.unmount();
    mount(<FilingsPanel spvId="spv_fixture" canWrite can={() => true} />);
    const form = await screen.findByTestId("filing-anchor-form");
    for (const [field, value] of Object.entries({ offeringRef: "series_b", stateCode: "ca", civilDate: "2026-03-01", evidenceRef: "ledger:b", reason: "First sale from the ledger" })) {
      fireEvent.change(within(form).getByTestId(`anchor-${field}`), { target: { value } });
    }
    fireEvent.submit(form);
    await waitFor(() => expect(api.calls.some(call => call.method === "POST")).toBe(true));
    expect(api.calls.find(call => call.method === "POST")!.body).toEqual({ anchorKind: "first_sale", offeringRef: "series_b", stateCode: "ca",
      civilDate: "2026-03-01", evidenceRef: "ledger:b", reason: "First sale from the ledger" });
    await waitFor(() => expect(api.calls.filter(call => call.url === `${base}/filings`).length).toBeGreaterThan(1));
  });
});

describe("W4-01 Filing rules page", () => {
  const ruleSet = { id: "frs_de", jurisdictionCode: "delaware", legalForm: "Delaware LLC", ruleSetKey: "de", title: "Delaware set", version: 1,
    status: "approved", counselReference: "counsel:de", counselNotes: null, rules: [
      { filingKey: "annual_tax", title: "Annual alternative-entity tax", trigger: "fixed_date", offsetDays: null, offsetMonths: null, authority: "Delaware",
        guidanceKey: "filing.delaware.annual_tax", conditional: false, fixedMonth: 6, fixedDay: 1, businessDayPolicy: "none", holidayCalendarKey: null, periodKind: "calendar_year" },
      { filingKey: "form_d", title: "Form D notice", trigger: "first_sale", offsetDays: 15, offsetMonths: null, authority: "SEC",
        guidanceKey: "filing.delaware.form_d", conditional: false, fixedMonth: null, fixedDay: null, businessDayPolicy: "next_business_day", holidayCalendarKey: "us_federal", periodKind: "once" },
    ] };
  const calendar = (status: string) => ({ calendarKey: "us_federal", jurisdictionCode: "US", status, counselReference: null, approvedAt: null,
    holidays: [{ date: "2026-07-03", label: "Independence Day (observed)" }] });

  it("shows the anchor fields and carries every one of them into a new draft", async () => {
    api.routes["GET /api/admin/filing-rule-sets"] = { ruleSets: [ruleSet] };
    api.routes["POST /api/admin/filing-rule-sets"] = ruleSet;
    api.routes["GET /api/admin/mspv/filing-holiday-calendars"] = { calendars: [calendar("approved")] };
    mount(<FilingRules />);
    await screen.findByText(/Delaware set/);
    fireEvent.change(screen.getByTestId("admin-filing-rule-set"), { target: { value: "frs_de" } });
    const detail = screen.getByTestId("filing-rule-set-detail");
    expect(detail.textContent).toContain("filing.rules.trigger.fixed_date");
    expect(detail.textContent).toContain("filing.rules.period_kind.calendar_year");
    expect(detail.textContent).toContain("filing.rules.business_day_policy.next_business_day");
    expect(detail.textContent).toContain("us_federal");
    expect(screen.queryByTestId("holiday-calendar-approval-us_federal")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "filing.rules.admin.copy" }));
    expect((screen.getByTestId("rule-0-fixedMonth") as HTMLInputElement).value).toBe("6");
    expect((screen.getByTestId("rule-1-businessDayPolicy") as HTMLSelectElement).value).toBe("next_business_day");
    expect((screen.getByTestId("rule-1-holidayCalendarKey") as HTMLInputElement).value).toBe("us_federal");
    fireEvent.submit(screen.getByTestId("filing-rule-set-editor"));
    await waitFor(() => expect(api.calls.some(call => call.method === "POST")).toBe(true));
    const rules = api.calls.find(call => call.method === "POST")!.body.rules;
    expect(rules[0]).toMatchObject({ trigger: "fixed_date", fixedMonth: 6, fixedDay: 1, businessDayPolicy: "none", holidayCalendarKey: null, periodKind: "calendar_year", offsetDays: null });
    expect(rules[1]).toMatchObject({ trigger: "first_sale", offsetDays: 15, fixedMonth: null, fixedDay: null, businessDayPolicy: "next_business_day", holidayCalendarKey: "us_federal", periodKind: "once" });
  });

  it("approves a draft holiday calendar with counsel's reference", async () => {
    api.routes["GET /api/admin/filing-rule-sets"] = { ruleSets: [] };
    api.routes["GET /api/admin/mspv/filing-holiday-calendars"] = { calendars: [calendar("draft")] };
    api.routes["POST /api/admin/mspv/filing-holiday-calendars/us_federal/approve"] = { ok: true, calendar: calendar("approved") };
    mount(<FilingRules />);
    const card = await screen.findByTestId("holiday-calendar-us_federal");
    expect(card.textContent).toContain("2026-07-03 Independence Day (observed)");
    expect(card.textContent).toContain("filing.rules.status.draft");
    const form = within(card).getByTestId("holiday-calendar-approval-us_federal");
    fireEvent.change(within(form).getByLabelText("filing.field.reason"), { target: { value: "Counsel review" } });
    fireEvent.change(within(form).getByLabelText("filing.rules.field.counsel_reference"), { target: { value: "counsel:holidays" } });
    fireEvent.submit(form);
    await waitFor(() => expect(api.calls.some(call => call.method === "POST")).toBe(true));
    expect(api.calls.find(call => call.method === "POST")!.body).toEqual({ reason: "Counsel review", counselReference: "counsel:holidays" });
  });

  it("says a rule stays pending only when its trigger leaves the timing unfixed (LD-W4-B36)", async () => {
    const pendingRule = { filingKey: "state_notice", title: "State notice", trigger: "counsel_to_confirm", offsetDays: null, offsetMonths: null, authority: "Counsel",
      guidanceKey: "filing.delaware.state_notice", conditional: true, fixedMonth: null, fixedDay: null, businessDayPolicy: "none", holidayCalendarKey: null, periodKind: "once" };
    api.routes["GET /api/admin/filing-rule-sets"] = { ruleSets: [{ ...ruleSet, rules: [...ruleSet.rules, pendingRule] }] };
    api.routes["GET /api/admin/mspv/filing-holiday-calendars"] = { calendars: [] };
    mount(<FilingRules />);
    await screen.findByText(/Delaware set/);
    fireEvent.change(screen.getByTestId("admin-filing-rule-set"), { target: { value: "frs_de" } });
    // an approved fixed_date rule with month 6 and day 1 is dated, and an offset rule is dated by its offset
    expect(screen.getByTestId("filing-rule-annual_tax").textContent).toContain("Annual alternative-entity tax");
    expect(screen.queryByTestId("filing-rule-pending-annual_tax")).toBeNull();
    expect(screen.queryByTestId("filing-rule-pending-form_d")).toBeNull();
    expect(screen.getByTestId("filing-rule-pending-state_notice").textContent).toBe("filing.pending.counsel_to_confirm");
  });

  it("records a new draft holiday calendar and a draft copy of an approved one, never editing the approved rows (LD-W4-B29)", async () => {
    api.routes["GET /api/admin/filing-rule-sets"] = { ruleSets: [] };
    api.routes["GET /api/admin/mspv/filing-holiday-calendars"] = { calendars: [calendar("approved")] };
    api.routes["POST /api/admin/mspv/filing-holiday-calendars"] = { ok: true, calendar: calendar("draft") };
    mount(<FilingRules />);
    const card = await screen.findByTestId("holiday-calendar-us_federal");
    expect(within(card).queryByTestId("holiday-calendar-approval-us_federal")).toBeNull();
    expect(screen.queryByTestId("holiday-calendar-draft")).toBeNull();

    fireEvent.click(screen.getByTestId("holiday-calendar-new"));
    let form = screen.getByTestId("holiday-calendar-draft");
    expect(within(form).queryByTestId("holiday-calendar-draft-source")).toBeNull();
    for (const [field, value] of Object.entries({ calendarKey: "us_federal_2027", jurisdictionCode: "US", fromYear: "2027", toYear: "2027",
      holidays: "2027-01-01 New Year's Day\n\n2027-07-05 Independence Day (observed)", reason: "Counsel supplied 2027" })) {
      fireEvent.change(within(form).getByTestId(`holiday-draft-${field}`), { target: { value } });
    }
    fireEvent.submit(form);
    await waitFor(() => expect(api.calls.filter(call => call.method === "POST")).toHaveLength(1));
    expect(api.calls.find(call => call.method === "POST")).toEqual({ method: "POST", url: "/api/admin/mspv/filing-holiday-calendars", body: {
      calendarKey: "us_federal_2027", jurisdictionCode: "US", fromYear: 2027, toYear: 2027, copyOf: null, reason: "Counsel supplied 2027",
      holidays: [{ date: "2027-01-01", label: "New Year's Day" }, { date: "2027-07-05", label: "Independence Day (observed)" }] } });
    await waitFor(() => expect(screen.queryByTestId("holiday-calendar-draft")).toBeNull());

    fireEvent.click(screen.getByTestId("holiday-calendar-copy-us_federal"));
    form = screen.getByTestId("holiday-calendar-draft");
    expect(within(form).getByTestId("holiday-calendar-draft-source").textContent).toBe("filing.holiday_calendar.ui.copy_of: us_federal");
    const jurisdiction = within(form).getByTestId("holiday-draft-jurisdictionCode") as HTMLInputElement;
    expect([jurisdiction.value, jurisdiction.readOnly]).toEqual(["US", true]);
    expect((within(form).getByTestId("holiday-draft-fromYear") as HTMLInputElement).value).toBe("2026");
    expect((within(form).getByTestId("holiday-draft-toYear") as HTMLInputElement).value).toBe("2026");
    expect((within(form).getByTestId("holiday-draft-holidays") as HTMLTextAreaElement).value).toBe("2026-07-03 Independence Day (observed)");
    fireEvent.change(within(form).getByTestId("holiday-draft-calendarKey"), { target: { value: "us_federal_v2" } });
    fireEvent.change(within(form).getByTestId("holiday-draft-holidays"), { target: { value: "2026-07-03 Independence Day (observed)\n2026-12-25 Christmas Day" } });
    fireEvent.change(within(form).getByTestId("holiday-draft-reason"), { target: { value: "Add Christmas Day" } });
    fireEvent.submit(form);
    await waitFor(() => expect(api.calls.filter(call => call.method === "POST")).toHaveLength(2));
    expect(api.calls.filter(call => call.method === "POST")[1].body).toEqual({ calendarKey: "us_federal_v2", jurisdictionCode: "US", fromYear: 2026, toYear: 2026,
      copyOf: "us_federal", reason: "Add Christmas Day",
      holidays: [{ date: "2026-07-03", label: "Independence Day (observed)" }, { date: "2026-12-25", label: "Christmas Day" }] });
    expect(api.calls.some(call => call.method !== "GET" && call.url !== "/api/admin/mspv/filing-holiday-calendars")).toBe(false);
  });
});

describe("W4-01 Fee schedules page", () => {
  it("records a draft row with a blank amount and approves it with counsel's reference and the amount", async () => {
    api.routes["GET /api/admin/filing-rule-sets"] = { ruleSets: [{ id: "frs_de", jurisdictionCode: "delaware", legalForm: "Delaware LLC", title: "Delaware set", version: 1,
      status: "approved", rules: [{ id: "flr_tax", filingKey: "annual_tax", title: "Annual alternative-entity tax" }, { id: "flr_d", filingKey: "form_d", title: "Form D notice" }] }] };
    api.routes["GET /api/admin/mspv/filing-fee-schedules?ruleSetId=frs_de"] = { feeSchedules: [
      { id: "ffs_draft", ruleSetId: "frs_de", filingRuleId: "flr_tax", filingKey: "annual_tax", amountMinor: null, currency: "USD", effectiveFrom: "2026-01-01", effectiveTo: null, status: "draft", counselReference: null },
      { id: "ffs_done", ruleSetId: "frs_de", filingRuleId: "flr_d", filingKey: "form_d", amountMinor: 0, currency: "USD", effectiveFrom: "2026-01-01", effectiveTo: "2026-12-31", status: "approved", counselReference: "counsel:d" },
    ] };
    api.routes["POST /api/admin/mspv/filing-fee-schedules"] = { ok: true };
    api.routes["POST /api/admin/mspv/filing-fee-schedules/ffs_draft/approve"] = { ok: true };
    mount(<FeeSchedules />);
    await screen.findByText(/Delaware set/);
    fireEvent.change(screen.getByTestId("fee-rule-set"), { target: { value: "frs_de" } });
    const draftRow = await screen.findByTestId("fee-schedule-ffs_draft");
    expect(draftRow.textContent).toContain("filing.fee.not_recorded");
    expect(screen.getByTestId("fee-schedule-ffs_done").textContent).toContain('filing.fee.ui.recorded: {"amount":"0","currency":"USD"}');
    expect(screen.queryByTestId("fee-approve-ffs_done")).toBeNull();
    // LD-W4-B36: the holiday calendars that move fee due dates are kept on the Filing rules page
    const link = screen.getByTestId("fee-holiday-link");
    expect([link.textContent, link.getAttribute("href")]).toEqual(["filing.fee.admin.holiday_link", "/admin/filing-rules"]);

    const draft = screen.getByTestId("fee-schedule-draft");
    fireEvent.change(within(draft).getByTestId("fee-filingRuleId"), { target: { value: "flr_d" } });
    fireEvent.change(within(draft).getByTestId("fee-effectiveFrom"), { target: { value: "2027-01-01" } });
    fireEvent.change(within(draft).getByTestId("fee-reason"), { target: { value: "Draft for counsel" } });
    fireEvent.submit(draft);
    await waitFor(() => expect(api.calls.some(call => call.url === "/api/admin/mspv/filing-fee-schedules" && call.method === "POST")).toBe(true));
    expect(api.calls.find(call => call.url === "/api/admin/mspv/filing-fee-schedules" && call.method === "POST")!.body).toEqual({
      ruleSetId: "frs_de", filingRuleId: "flr_d", amountMinor: null, currency: "USD", effectiveFrom: "2027-01-01", effectiveTo: null, reason: "Draft for counsel" });

    const approve = within(draftRow).getByTestId("fee-approve-ffs_draft");
    fireEvent.change(within(approve).getByLabelText("filing.rules.field.counsel_reference"), { target: { value: "counsel:tax" } });
    fireEvent.change(within(approve).getByLabelText("filing.fee.field.amount_minor"), { target: { value: "30000" } });
    fireEvent.change(within(approve).getByLabelText("filing.field.reason"), { target: { value: "Counsel review" } });
    fireEvent.submit(approve);
    await waitFor(() => expect(api.calls.some(call => call.url.endsWith("/ffs_draft/approve"))).toBe(true));
    expect(api.calls.find(call => call.url.endsWith("/ffs_draft/approve"))!.body).toEqual({ counselReference: "counsel:tax", amountMinor: 30000, reason: "Counsel review" });
  });
});

describe("W4-01 Tax panel K-1 allocation", () => {
  it("shows the draft notice and the named refusal lines read from the stored export", async () => {
    api.routes[`GET ${base}/tax-exports`] = {
      ok: true, legalForm: "delaware_llc", fiscalYears: [2026], kinds: ["k1_allocation"],
      manifest: { id: "tpm_de", version: 1, status: "draft", outputs: [{ kind: "k1_allocation", applicable: true, reason: null, inputs: [] }] },
      mapping: null, exports: [{ id: "tex_k1", kind: "k1_allocation", fiscalYear: 2026, currency: "USD", status: "draft", mappingState: "reviewed", manifestState: "draft",
        mappingVersionKey: null, fileSha256: "b".repeat(64), cpaReference: null, reviewerName: null, reviewedAt: null, supersededById: null,
        createdAt: "2026-11-07T00:00:00.000Z", preparerIdentity: { mode: "sponsor_partner", firmName: "Sponsor Firm", partnerId: "p", userId: "u" } }],
      acknowledgements: [], directors: [], viewerDirectorOfficerId: null,
    };
    api.routes[`GET ${base}/tax-exports/tex_k1/download`] = { output: "k1_allocation", refusalLines: [
      { investorId: "inv_one", investorEntityId: "ent_one", distributionId: null, code: "CONTRIBUTION_DATE_UNKNOWN", guidanceKey: "tax.k1_allocation.contribution_date_unknown" },
      { investorId: null, investorEntityId: null, distributionId: "dist_one", code: "REALIZED_PROFIT_NEGATIVE", guidanceKey: "tax.k1_allocation.realized_profit_negative" },
    ] };
    mount(<TaxPanel spvId="spv_fixture" canWrite={false} />);
    expect(await screen.findByTestId("tax-k1-what")).toBeTruthy();
    expect((await screen.findByTestId("tax-k1-refusal-CONTRIBUTION_DATE_UNKNOWN")).textContent).toBe("tax.k1_allocation.contribution_date_unknown inv_one ent_one");
    expect(screen.getByTestId("tax-k1-refusal-REALIZED_PROFIT_NEGATIVE").textContent).toBe("tax.k1_allocation.realized_profit_negative dist_one");
    expect(screen.getByTestId("tax-k1-not-reviewed-tex_k1").textContent).toBe("tax.k1_allocation.not_reviewed");
    expect(api.calls.every(call => call.method === "GET")).toBe(true);
  });
});

describe("W4-01 Wind-down open filings", () => {
  const windDown = { preparation: null, accounts: [], documents: [], jobsOff: false, vehicleStatus: "closed",
    evaluation: { evaluatedAt: "2026-11-07T12:00:00.000Z", ready: false, items: [{ key: "open_filings", state: "blocking", guidanceKey: "wind_down.item.open_filings",
      sourceRefs: [], detail: { obligations: [{ id: "flo_tax", filing_key: "annual_tax", due_at: "2027-06-01", status: "upcoming" },
        { id: "flo_d", filing_key: "form_d", due_at: "2026-02-25", status: "upcoming" }] } }] } };
  it("shows the fee beside each open obligation, else fee not recorded, from the filings reader", async () => {
    api.routes[`GET ${base}/wind-down`] = windDown;
    api.routes[`GET ${base}/filings`] = filings({ obligations: [obligation("flo_tax", { title: "Annual alternative-entity tax", period_key: "CY2027", fee: recorded }), obligation("flo_d")] });
    mount(<WindDownPanel spvId="spv_fixture" canWrite={false} can={cap => cap === "wind_down_read" || cap === "filings"} />);
    // the loading line comes first, then the fee read from the filings reader
    await waitFor(() => expect(screen.getByTestId("wind-down-fee-flo_tax").textContent).toBe('filing.fee.ui.recorded: {"amount":"30000","currency":"USD"}'));
    expect(screen.getByTestId("wind-down-fee-flo_d").textContent).toBe("filing.fee.not_recorded filing.fee.reason.none");
    expect(screen.getByTestId("wind-down-filing-flo_tax").textContent).toContain("Annual alternative-entity tax");
  });
  it("shows a loading line, then an unavailable line, never fee not recorded, when the filings read is pending or fails (LD-W4-B36)", async () => {
    api.routes[`GET ${base}/wind-down`] = windDown;
    api.routes[`GET ${base}/filings`] = new Promise(() => undefined);
    const pending = mount(<WindDownPanel spvId="spv_fixture" canWrite={false} can={cap => cap === "wind_down_read" || cap === "filings"} />);
    const loading = await screen.findByTestId("wind-down-fee-flo_tax");
    expect([loading.textContent, loading.getAttribute("role")]).toEqual(["filing.fee.wind_down.loading", "status"]);
    pending.unmount();

    delete api.routes[`GET ${base}/filings`]; // the fixture refuses an unrouted read, as a failed request
    mount(<WindDownPanel spvId="spv_fixture" canWrite={false} can={cap => cap === "wind_down_read" || cap === "filings"} />);
    await waitFor(() => expect(screen.getByTestId("wind-down-fee-flo_tax").textContent).toBe("filing.fee.wind_down.unavailable"));
    expect(screen.getByTestId("wind-down-fee-flo_d").textContent).toBe("filing.fee.wind_down.unavailable");
    expect(screen.queryByText(/filing\.fee\.not_recorded/)).toBeNull();
    expect(api.calls.some(call => call.url === `${base}/filings`)).toBe(true);
  });
  it("shows the unavailable line, not the cached fee, when a refetch of the filings read is rejected (LD-W4-B36, fix round 2)", async () => {
    api.routes[`GET ${base}/wind-down`] = windDown;
    api.routes[`GET ${base}/filings`] = filings({ obligations: [obligation("flo_tax", { title: "Annual alternative-entity tax", period_key: "CY2027", fee: recorded }), obligation("flo_d")] });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={qc}><WindDownPanel spvId="spv_fixture" canWrite={false} can={cap => cap === "wind_down_read" || cap === "filings"} /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByTestId("wind-down-fee-flo_tax").textContent).toBe('filing.fee.ui.recorded: {"amount":"30000","currency":"USD"}'));
    expect(screen.getByTestId("wind-down-fee-flo_d").textContent).toBe("filing.fee.not_recorded filing.fee.reason.none");

    delete api.routes[`GET ${base}/filings`]; // the next read is refused, while the earlier answer stays in the cache
    await act(async () => { await qc.refetchQueries({ queryKey: [base, "filings"] }); });
    await waitFor(() => expect(screen.getByTestId("wind-down-fee-flo_tax").textContent).toBe("filing.fee.wind_down.unavailable"));
    expect(screen.getByTestId("wind-down-fee-flo_d").textContent).toBe("filing.fee.wind_down.unavailable");
    expect(qc.getQueryData([base, "filings"])).toBeTruthy();
    expect(screen.queryByText(/filing\.fee\.ui\.recorded|filing\.fee\.not_recorded/)).toBeNull();
    expect(api.calls.filter(call => call.url === `${base}/filings`)).toHaveLength(2);
  });
  it("lists the obligations without a fee and without reading filings when the viewer lacks the filings capability", async () => {
    api.routes[`GET ${base}/wind-down`] = windDown;
    mount(<WindDownPanel spvId="spv_fixture" canWrite={false} can={cap => cap === "wind_down_read"} />);
    expect((await screen.findByTestId("wind-down-filing-flo_tax")).textContent).toBe("annual_tax2027-06-01");
    expect(screen.queryByTestId("wind-down-fee-flo_tax")).toBeNull();
    expect(api.calls.some(call => call.url === `${base}/filings`)).toBe(false);
  });
});

describe("W4-01 guidance keys", () => {
  it("pins every key the new screens name, and each dynamic family, to a seed record", () => {
    const root = resolve(__dirname, "../../../../../..");
    const files = ["wave2/items/W2-07", "wave2/items/W2-08", "wave3/items/W3-03", "wave4/items/W4-01"];
    const keys = new Set(files.flatMap(item => JSON.parse(readFileSync(resolve(root, `scripts/guidance/seed_inputs/${item}.json`), "utf8")).map((row: any) => row.key)));
    const families: Array<[string, string[]]> = [
      ["filing.fee.reason.", ["none", "more_than_one", "no_incorporation_rule", "no_formation_fact", "no_approved_rule_set", "currency_mismatch"]],
      ["filing.rules.trigger.", ["first_sale", "fixed_date"]],
      ["filing.rules.field.", ["fixed_month", "fixed_day", "business_day_policy", "holiday_calendar_key", "period_kind"]],
      ["filing.rules.status.", ["draft", "approved", "retired"]],
      ["tax.ui.", ["produce.k1_allocation", "kind.k1_allocation"]],
      ["filing.delaware.", ["annual_tax", "form_d", "state_notice", "registered_agent_renewal"]],
    ];
    expect(families.flatMap(([prefix, names]) => names.map(name => prefix + name)).filter(key => !keys.has(key))).toEqual([]);
    const screens = ["client/src/pages/admin/FeeSchedules.tsx", "client/src/pages/admin/FilingRules.tsx", "client/src/components/partner/managed/FilingsPanel.tsx",
      "client/src/components/partner/managed/WindDownPanel.tsx", "server/lib/taxExports/k1AllocationExport.ts", "server/lib/filings/holidays.ts"];
    const named = screens.flatMap(file => [...readFileSync(resolve(root, file), "utf8").matchAll(/["']((?:filing|tax)\.[A-Za-z0-9_.]+)["']/g)].map(match => match[1]));
    expect(named.filter(key => !keys.has(key))).toEqual([]);
    for (const key of ["tax.k1_allocation.what", "tax.k1_allocation.not_reviewed", "filing.holiday_calendar_missing", "filing.anchor.required", "filing.anchor.date_invalid",
      "filing.approval.counsel_reference_required", "filing.approval.draft_only", "filing.fee.not_recorded",
      // Fix round 1 records
      "tax.k1_allocation.allocations_unreadable", "tax.k1_allocation.allocation_incomplete", "tax.k1_allocation.distribution_currency_missing",
      "tax.k1_allocation.gross_unreadable", "tax.k1_allocation.allocations_empty", "tax.k1_allocation.distribution_date_unreadable", "filing.holiday_calendar.key_taken", "filing.holiday_calendar.outside_range", "filing.holiday_calendar.year_empty",
      "filing.holiday_calendar.copy_source_not_approved", "filing.holiday_calendar.ui.create", "filing.holiday_calendar.ui.create_help",
      "filing.holiday_calendar.ui.copy_action", "filing.holiday_calendar.ui.copy_of", "filing.holiday_calendar.ui.create_action",
      "filing.holiday_calendar.field.calendar_key", "filing.holiday_calendar.field.jurisdiction_code", "filing.holiday_calendar.field.from_year",
      "filing.holiday_calendar.field.to_year", "filing.holiday_calendar.field.holidays", "filing.fee.admin.holiday_link",
      "filing.fee.wind_down.loading", "filing.fee.wind_down.unavailable"]) expect(keys.has(key), key).toBe(true);
    // fix round 2: the explanations of the holiday calendar HTTP refusals are refusal records, which install approved
    const w401 = JSON.parse(readFileSync(resolve(root, "scripts/guidance/seed_inputs/wave4/items/W4-01.json"), "utf8")) as Array<{ key: string; kind: string; title: string | null; why: string | null }>;
    for (const key of ["filing.holiday_calendar.key_taken", "filing.holiday_calendar.outside_range", "filing.holiday_calendar.year_empty", "filing.holiday_calendar.copy_source_not_approved"]) {
      const record = w401.find(row => row.key === key)!;
      expect([record.kind, typeof record.title, typeof record.why], key).toEqual(["refusal", "string", "string"]);
    }
  });
});
