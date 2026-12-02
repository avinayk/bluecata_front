import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
  useGuidance: (keys: string[]) => ({ status: "ready", records: Object.fromEntries(keys.map(k => [k, { body: k, title: k }])), missing: [] }),
  guidanceBody: (_: unknown, key: string) => key, interpolate: (body: string) => body, GUIDANCE_UNAVAILABLE_TEXT: "guidance.unavailable",
}));
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>, PageBody: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
import FilingsPanel, { FormationFactsSection } from "../FilingsPanel";
import MinuteBookPanel from "../MinuteBookPanel";
import FilingRules from "@/pages/admin/FilingRules";
import { PackComponentsForm } from "@/components/admin/PackComponentsForm";
import { emptyComponents, type PackComponentsValue } from "@/lib/packComponents";
afterEach(() => { cleanup(); api.calls.length = 0; api.routes = {}; });
const base = "/api/partner/me/spv/spv_fixture";
const blankList = { obligations: [], pendingRules: [], earlierPeriods: [], skipped: null, jobsOff: false };
function mount(node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}
const ruleSet = { id: "frs_fixture", jurisdictionCode: "canadian_lp", legalForm: "Ontario LP", ruleSetKey: "fixture", title: "Recorded set",
  version: 1, status: "draft", counselReference: null, counselNotes: null, rules: [
    { filingKey: "initial_return", title: "Recorded initial return", trigger: "incorporation", offsetDays: null, offsetMonths: null, authority: "Recorded authority", guidanceKey: "filing.initial_return.what", conditional: false },
  ] };
describe("W2-07 and W2-08 managed records controls", () => {
  it("shows server dates, pending facts and jobs-off state without a client deadline calculation", async () => {
    api.routes[`GET ${base}/filings`] = { ...blankList, jobsOff: true, obligations: [
      { id: "flo_one", title: "Recorded filing", guidance_key: "filing.initial_return.what", period_key: "FY2026", due_at: "2027-06-30", state: "overdue", status: "upcoming" },
    ], pendingRules: [{ ruleId: "pending_one", title: "Recorded conditional rule", reason: "awaiting_trigger_fact", missingSourceGuidanceKey: "filing.pending.no_paid_distribution" }] };
    mount(<FilingsPanel spvId="spv_fixture" canWrite={false} />);
    expect(await screen.findByText("Recorded filing")).toBeTruthy();
    expect(screen.getByText("filing.overdue")).toBeTruthy();
    expect(screen.getByText(/2027-06-30/)).toBeTruthy();
    expect(screen.getByText("filing.jobs_off")).toBeTruthy();
    expect(screen.getByText("filing.pending.no_paid_distribution")).toBeTruthy();
    expect(screen.queryByTestId("prepare-flo_one")).toBeNull();
    expect(api.calls.every(call => call.method === "GET")).toBe(true);
  });
  it("keeps unverified wizard FYE out of the editable verified fact and uses formation_facts capability", async () => {
    api.routes[`GET ${base}/formation-facts`] = { fact: null, unverifiedPrefill: "09-30" };
    api.routes[`PUT ${base}/formation-facts`] = { id: "fact_one" };
    mount(<FormationFactsSection spvId="spv_fixture" canWrite={false} can={cap => cap === "formation_facts"} />);
    await screen.findByTestId("formation-unverified");
    expect((screen.getByTestId("formation-fiscalYearEnd") as HTMLInputElement).value).toBe("");
    for (const [key, value] of Object.entries({ formationDate: "2026-01-01", fiscalYearEnd: "12-31", evidenceRef: "registry:fixture", reason: "Recorded evidence" })) {
      fireEvent.change(screen.getByTestId(`formation-${key}`), { target: { value } });
    }
    fireEvent.submit(screen.getByTestId("formation-facts-form"));
    await waitFor(() => expect(api.calls.some(call => call.method === "PUT")).toBe(true));
    expect(api.calls.find(call => call.method === "PUT")!.body).toEqual({ formationDate: "2026-01-01", fiscalYearEnd: "12-31", evidenceRef: "registry:fixture", reason: "Recorded evidence" });
  });
  it("shows ephemeral BN only after preparation and clears it on dismiss before recording an offline filing", async () => {
    api.routes[`GET ${base}/filings`] = { ...blankList, obligations: [
      { id: "flo_one", title: "Recorded filing", guidance_key: "filing.t2_return.what", period_key: "FY2026", due_at: "2027-06-30", state: "upcoming", status: "upcoming", prepared: null },
    ] };
    api.routes[`POST ${base}/filings/flo_one/prepare`] = {
      prepared: { fields: { vehicle_name: "Recorded vehicle", closing: null }, fieldSources: { vehicle_name: "spv.name" }, missing: ["closing"], checklistGuidanceKeys: ["filing.prepare.counsel_confirm"] },
      ephemeralFields: { business_number: "123456789" },
    };
    api.routes[`POST ${base}/filings/flo_one/file-offline`] = {};
    mount(<FilingsPanel spvId="spv_fixture" canWrite />);
    fireEvent.click(await screen.findByTestId("prepare-flo_one"));
    expect(await screen.findByText("123456789")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "filing.dismiss_preparation" }));
    await waitFor(() => expect(screen.queryByText("123456789")).toBeNull());
    fireEvent.change(screen.getByTestId("flo_one-filedReference"), { target: { value: "filed:reference" } });
    fireEvent.change(screen.getByTestId("flo_one-reason"), { target: { value: "Filed offline" } });
    fireEvent.click(screen.getByRole("button", { name: "filing.record_offline" }));
    await waitFor(() => expect(api.calls.some(call => call.url.endsWith("/file-offline"))).toBe(true));
    expect(api.calls.find(call => call.url.endsWith("/file-offline"))!.body).toEqual({ filedReference: "filed:reference", registryCompanyKey: null, reason: "Filed offline" });
    expect(JSON.stringify(api.calls)).not.toContain("123456789");
  });
  it("keeps export and transparency actions behind their distinct capabilities", async () => {
    api.routes[`GET ${base}/minute-book`] = { entries: [{ id: "mbe_one", sequence: 1, title: "Recorded register", kind: "register_entry", source_ref: "register:one", effective_at: "2026-11-07" }] };
    api.routes[`GET ${base}/exports`] = { exports: [] };
    mount(<MinuteBookPanel spvId="spv_fixture" canWrite={false} can={cap => cap === "exports"} />);
    await screen.findByTestId("minute-book-entry-mbe_one");
    expect((screen.getByTestId("minute-book-export") as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByTestId("transparency-form")).toBeNull();
  });
  it("records significant-control facts with evidence and refreshes the minute book", async () => {
    api.routes[`GET ${base}/minute-book`] = { entries: [] };
    api.routes[`POST ${base}/registers/transparency`] = { id: "register_one" };
    mount(<MinuteBookPanel spvId="spv_fixture" canWrite={false} can={cap => cap === "minute_book"} />);
    await screen.findByTestId("transparency-form");
    for (const [key, value] of Object.entries({ subjectId: "recorded_person", effectiveAt: "2026-11-07T12:00", evidenceRef: "evidence:record", reason: "Recorded fact", facts: "Recorded ownership statement" })) {
      fireEvent.change(screen.getByTestId(`transparency-${key}`), { target: { value } });
    }
    fireEvent.submit(screen.getByTestId("transparency-form"));
    await waitFor(() => expect(api.calls.some(call => call.method === "POST")).toBe(true));
    expect(api.calls.find(call => call.method === "POST")!.body).toEqual({ subjectKind: "person", subjectId: "recorded_person",
      effectiveAt: new Date("2026-11-07T12:00").toISOString(), evidenceRef: "evidence:record", reason: "Recorded fact", entry: { facts: "Recorded ownership statement" } });
  });
  it("creates a new draft with null offsets intact and approves only the selected stored version", async () => {
    api.routes["GET /api/admin/filing-rule-sets"] = { ruleSets: [ruleSet] };
    api.routes["POST /api/admin/filing-rule-sets"] = ruleSet;
    api.routes["POST /api/admin/filing-rule-sets/frs_fixture/approve"] = {};
    mount(<FilingRules />);
    await screen.findByText(/Recorded set/);
    fireEvent.change(screen.getByTestId("admin-filing-rule-set"), { target: { value: "frs_fixture" } });
    fireEvent.click(screen.getByRole("button", { name: "filing.rules.admin.copy" }));
    fireEvent.submit(screen.getByTestId("filing-rule-set-editor"));
    await waitFor(() => expect(api.calls.some(call => call.method === "POST")).toBe(true));
    expect(api.calls.find(call => call.method === "POST")!.body.rules[0]).toMatchObject({ offsetDays: null, offsetMonths: null, trigger: "incorporation" });
    const approval = screen.getByTestId("filing-rule-set-approval");
    fireEvent.change(within(approval).getByLabelText("filing.field.reason"), { target: { value: "Counsel review" } });
    fireEvent.change(within(approval).getByLabelText("filing.rules.field.counsel_reference"), { target: { value: "counsel:review" } });
    fireEvent.submit(approval);
    await waitFor(() => expect(api.calls.some(call => call.url.endsWith("/approve"))).toBe(true));
    expect(api.calls.find(call => call.url.endsWith("/approve"))!.body).toEqual({ reason: "Counsel review", counselReference: "counsel:review" });
  });
});

function PackFixture() {
  const legacy = { key: "legacy_free_key", version: 1, status: "approved" as const };
  const [value, setValue] = useState<PackComponentsValue>({ ...emptyComponents(), filing_rules: legacy });
  return <PackComponentsForm value={value} onChange={setValue} stored={{ filing_rules: legacy }} required={["filing_rules"]} optionsError={false}
    options={{ ruleSets: [], attestationTypes: [], documentTemplates: [], filingRuleSets: [
      { key: "frs_fixture", version: 2, status: "draft", title: "Recorded set", legalForm: "Ontario LP", ruleSetKey: "fixture" },
    ] }} />;
}
describe("W2-07 stored filing-set selector", () => {
  it("keeps legacy free keys read-only until explicit replacement, then takes status from the source", async () => {
    mount(<PackFixture />);
    expect(screen.getByTestId("pack-legacy-filing-rules").textContent).toContain("legacy_free_key");
    expect(screen.queryByTestId("select-pack-filing-rule-set")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "filing.rules.pack.replace" }));
    fireEvent.change(screen.getByTestId("select-pack-filing-rule-set"), { target: { value: "frs_fixture" } });
    expect(screen.getByTestId("status-pack-filing-rule-set").textContent).toBe("filing.rules.status.draft");
    expect(screen.queryByTestId("input-pack-filing_rules-key")).toBeNull();
    expect(screen.getByTestId("input-pack-tax_package-key")).toBeTruthy();
  });
  it("pins each dynamic guidance family used by these screens to seed records", () => {
    const root = resolve(__dirname, "../../../../../..");
    const rows = ["wave2/items/W2-07", "wave2/items/W2-08", "wave4/items/W4-01"].flatMap(item => JSON.parse(readFileSync(resolve(root, `scripts/guidance/seed_inputs/${item}.json`), "utf8")));
    const keys = new Set(rows.map(row => row.key));
    const families: Array<[string, string[]]> = [
      ["minute_book.kind.", ["executed_document", "resolution", "register_entry", "filing", "officer", "appointment"]],
      ["minute_book.subject.", ["person", "investor", "entity", "vehicle"]],
      ["filing.inventory.", ["vehicle_name", "legal_form", "formation_date", "fiscal_year_end", "officers", "registers", "closing", "registry_company_key"]],
      ["filing.rules.status.", ["draft", "approved", "retired", "unavailable"]],
      ["filing.rules.field.", ["rule_set_key", "title", "counsel_reference", "counsel_notes", "filing_key", "authority", "guidance_key", "offset_days", "offset_months", "trigger", "conditional"]],
      ["filing.rules.trigger.", ["incorporation", "fiscal_year_end", "change_event", "distribution", "closing", "counsel_to_confirm"]],
    ];
    expect(families.flatMap(([prefix, names]) => names.map(name => prefix + name)).filter(key => !keys.has(key))).toEqual([]);
    const files = ["client/src/components/partner/managed/FilingsPanel.tsx", "client/src/components/partner/managed/MinuteBookPanel.tsx",
      "client/src/components/partner/managed/LegacyExecutionsProjection.tsx", "client/src/pages/admin/FilingRules.tsx"];
    const missing = files.flatMap(file => [...readFileSync(resolve(root, file), "utf8").matchAll(/["']((?:filing|minute_book|handover)\.[A-Za-z0-9_.]+)["']/g)]
      .map(match => match[1]).filter(key => !keys.has(key)));
    expect(missing).toEqual([]);
  });
});
