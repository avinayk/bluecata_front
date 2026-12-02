import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const state = vi.hoisted(() => ({ fetch: vi.fn(), api: vi.fn(), query: "", key: "canadian_lp.ontario_lp.fixture", navigate: vi.fn() }));
vi.mock("wouter", () => ({
  Link: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
  useSearch: () => state.query, useRoute: () => [true, { key: state.key }],
  useLocation: () => ["/admin/templates", state.navigate],
}));
vi.mock("@/lib/guidance", () => ({
  GuidanceText: ({ k, vars }: any) => <>{k}{vars ? ` ${JSON.stringify(vars)}` : ""}</>,
  useGuidance: (keys: string[]) => ({ status: "ready", records: Object.fromEntries(keys.map(key => [key, { body: key }])) }),
  guidanceBody: (guide: any, key: string) => guide.records[key]?.body ?? "",
}));
vi.mock("@/lib/queryClient", () => ({
  apiRequest: state.api,
  ApiError: class extends Error { payload: unknown; constructor(payload: unknown) { super("API"); this.payload = payload; } },
}));
vi.mock("@/components/DisclosureNotice", () => ({ DisclosureNotice: ({ disclosureKey }: any) => <div data-testid="document-disclosure">{disclosureKey}</div> }));
import Templates, { coverageState } from "@/pages/admin/Templates";
import TemplatesImport from "@/pages/admin/TemplatesImport";
import TemplatesKinds from "@/pages/admin/TemplatesKinds";
import TemplatesDetail from "@/pages/admin/TemplatesDetail";
import { TemplateApprovalCard, type TemplateRow } from "@/pages/admin/TemplatesShared";
import { DocumentInstancePanel } from "../DocumentInstancePanel";
import { VehicleDocumentList } from "@/components/founder/VehicleDocumentList";
import { SubscriptionDocumentChecklist } from "@/components/investor/SubscriptionDocumentChecklist";

const clients: QueryClient[] = [];
const response = (body: unknown) => ({ ok: true, json: async () => body, headers: new Headers(), blob: async () => new Blob(["fixture"], { type: "application/pdf" }) });
function mount(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  clients.push(client); return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}
beforeEach(() => {
  state.fetch.mockReset(); state.api.mockReset(); state.navigate.mockReset(); state.query = "";
  vi.stubGlobal("fetch", state.fetch);
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:fixture"), revokeObjectURL: vi.fn() }));
});
afterEach(() => { cleanup(); clients.splice(0).forEach(c => c.clear()); vi.unstubAllGlobals(); });
function template(id: string, status: TemplateRow["status"], code = id): TemplateRow {
  return { id, template_key: state.key, title: `Fixture ${id}`, document_kind: code, jurisdiction_code: "canadian_lp", legal_form: "ontario_lp",
    version: 1, status, storage_key: "fixture", file_sha256: "a".repeat(64), manifest_json: JSON.stringify({ source_version: "1.0.0", counsel_blanks: [] }),
    placeholders_json: "[]", review_record_json: "{}", effective_from: null, supersedes_version: null, changelog: "Stored fixture change",
    created_at: "2026-11-06", created_by: "fixture_admin", approved_at: null, approved_by: null };
}
const kind = (code: string) => ({ code, label: `Kind ${code}`, party_scope: "vehicle", founder_downloadable: false, checklist_row: null, closing_item: null, added_at: "2026-11-06", added_by: "fixture_admin" });
describe("W1-11a admin coverage and import", () => {
  it("renders all four coverage states and derives the summary from stored rows", async () => {
    const templates = [template("approved", "approved"), template("draft", "draft"), template("retired", "retired")];
    state.fetch.mockImplementation(async (url: string) => response(url.endsWith("/imports") ? { imports: [] } : { templates, kinds: ["approved", "draft", "retired", "missing"].map(kind) }));
    mount(<Templates />);
    expect(await screen.findByTestId("coverage-approved")).toBeTruthy();
    expect(screen.getByTestId("coverage-draft")).toBeTruthy(); expect(screen.getByTestId("coverage-retired")).toBeTruthy();
    expect(screen.getAllByTestId("coverage-missing")).toHaveLength(13);
    expect(screen.getByText(/admin.templates.coverage.summary.*"approved":1.*"draft":1.*"retired":1.*"missing":1.*"total":4/)).toBeTruthy();
    expect(coverageState([{ ...template("stub", "draft"), storage_key: null }])).toBe("missing");
    fireEvent.change(screen.getByLabelText("admin.templates.filter.state"), { target: { value: "retired" } });
    expect(screen.queryByText("Kind approved")).toBeNull(); expect(screen.getByText("Kind retired")).toBeTruthy();
  });
  it("uploads a ZIP in step one and keeps the pending receipt addressable", async () => {
    state.fetch.mockResolvedValue(response({ id: "tim_fixture" }));
    mount(<TemplatesImport />);
    fireEvent.change(screen.getByLabelText("admin.templates.package_file"), { target: { files: [new File(["zip"], "fixture.zip", { type: "application/zip" })] } });
    fireEvent.submit(screen.getByRole("button", { name: "admin.templates.upload" }).closest("form")!);
    await waitFor(() => expect(state.navigate).toHaveBeenCalledWith("/admin/templates/import?id=tim_fixture"));
    expect(state.fetch.mock.calls[0][1].headers).toEqual({ "Content-Type": "application/zip" });
  });
  it("shows each import step, ignored evidence, editable fixtures and typed approval", async () => {
    state.query = "id=tim_fixture";
    const row = template("tpl_fixture", "draft");
    const report = { blockers: [], warnings: [], ignoredEntries: [{ path: "renders/owner.pdf", declaredSize: 100 * 1024 * 1024 }],
      templates: [{ templateKey: state.key, title: row.title, fixtures: 2, fixtureNames: ["complete", "incomplete"], newKind: true }],
      templateIds: [row.id], reviewedTemplates: [] as string[] };
    const receipt = () => ({ id: "tim_fixture", status: "applied", expires_at: "2026-11-13", manifest_json: JSON.stringify({ legal_form: "ontario_lp", jurisdiction_code: "canadian_lp" }), report_json: JSON.stringify(report) });
    state.fetch.mockImplementation(async (url: string, init: any) => {
      if (url.includes("/fixture?")) return response({ inputs: { vehicle: { name: "Fixture vehicle" } } });
      if (url.endsWith("/render")) return response({});
      if (url.endsWith("/review")) { report.reviewedTemplates = [state.key]; return response(report); }
      if (url.includes("/versions/")) return response({ template: row, fixtures: [], usage: 0, placeholders: [] });
      if (url.endsWith("/validate") || url.endsWith("/apply")) return response(report);
      if (url.endsWith("/imports/tim_fixture")) return response(receipt());
      if (!init || init.method === "GET") return response({ templates: [row], kinds: [kind("fixture")] });
      return response({});
    });
    mount(<TemplatesImport />);
    expect(await screen.findByText("admin.templates.manifest_summary")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "admin.templates.validate" }));
    expect(await screen.findByText(/admin.templates.import.not_imported.heading/)).toBeTruthy();
    expect(screen.getByText(/renders\/owner.pdf/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "admin.templates.create_drafts" }));
    expect(await screen.findByRole("button", { name: 'admin.templates.fixture.render {"name":"complete"}' })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: 'admin.templates.fixture.render {"name":"complete"}' }));
    const inputs = await screen.findByLabelText("admin.templates.fixture.inputs");
    fireEvent.change(inputs, { target: { value: '{"vehicle":{"name":"Edited fixture"}}' } });
    fireEvent.click(screen.getByRole("button", { name: "admin.templates.preview" }));
    await waitFor(() => expect(state.fetch.mock.calls.some(([url, init]) => String(url).endsWith("/render") && JSON.parse(init.body).inputs.vehicle.name === "Edited fixture")).toBe(true));
    fireEvent.click(screen.getByRole("checkbox", { name: "admin.templates.looks_right" }));
    await waitFor(() => expect(report.reviewedTemplates).toEqual([state.key]));
    fireEvent.click(screen.getByRole("button", { name: "admin.templates.review.next" }));
    expect(await screen.findByText(/admin.templates.import.result.*"approved":0.*"draft":1.*"kinds":1/)).toBeTruthy();
    const details = (await screen.findByText(new RegExp(row.title), { selector: "summary" })).closest("details")!;
    details.open = true; fireEvent(details, new Event("toggle"));
    expect(await screen.findByTestId("template-approval")).toBeTruthy();
    expect(screen.getByRole("button", { name: "admin.templates.approve" }).hasAttribute("disabled")).toBe(true);
  });
  it("keeps validation blockers visible and prevents draft creation", async () => {
    state.query = "id=tim_blocked";
    const report = { blockers: [{ templateKey: state.key, code: "TEMPLATE_PLACEHOLDER_UNKNOWN", details: { unknown: ["outside.key"] } }],
      warnings: [], ignoredEntries: [], templates: [{ templateKey: state.key, title: "Blocked fixture", fixtures: 2, fixtureNames: ["complete"], newKind: false }] };
    state.fetch.mockResolvedValue(response({ id: "tim_blocked", status: "validated", report_json: JSON.stringify(report), manifest_json: "{}", expires_at: "2026-11-13" }));
    mount(<TemplatesImport />);
    fireEvent.click(await screen.findByRole("button", { name: "admin.templates.import.step2.heading" }));
    expect(await screen.findByText("admin.templates.unknown_placeholder")).toBeTruthy();
    expect(screen.getByRole("button", { name: "admin.templates.create_drafts" }).hasAttribute("disabled")).toBe(true);
  });
});
describe("W1-11a kind and detail controls", () => {
  it("shows retirement usage and requires the typed key and a reason", async () => {
    const row = template("approved", "approved");
    state.fetch.mockResolvedValue(response({ template: row, usage: 14, fixtures: [], placeholders: [] }));
    mount(<TemplateApprovalCard id={row.id} />);
    expect(await screen.findByText('admin.templates.usage.count {"count":14}')).toBeTruthy();
    expect(screen.getByText("admin.templates.retire.effect")).toBeTruthy();
    expect(screen.getByRole("button", { name: "admin.templates.retire" }).hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText(/admin\.templates\.confirm_key/), { target: { value: row.template_key } });
    fireEvent.change(screen.getByLabelText("admin.templates.reason"), { target: { value: "Synthetic retirement review" } });
    fireEvent.change(screen.getByLabelText("admin.templates.retire_on"), { target: { value: "2030-02-03" } });
    fireEvent.submit(screen.getByRole("button", { name: "admin.templates.retire" }).closest("form")!);
    await waitFor(() => expect(state.fetch.mock.calls.some(([url, init]) => String(url).endsWith("/retire") &&
      JSON.parse(init.body).confirmation === row.template_key && JSON.parse(init.body).retireOn === "2030-02-03")).toBe(true));
  });
  it("edits kind metadata only with a recorded reason", async () => {
    state.fetch.mockImplementation(async () => response({ kinds: [kind("fixture")] }));
    mount(<TemplatesKinds />);
    const label = await screen.findByLabelText("admin.templates.kind.label");
    fireEvent.change(label, { target: { value: "Edited fixture label" } });
    expect(screen.getByRole("button", { name: "admin.templates.save" }).hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText("admin.templates.reason"), { target: { value: "Fixture review correction" } });
    fireEvent.click(screen.getByRole("button", { name: "admin.templates.save" }));
    await waitFor(() => expect(state.fetch.mock.calls.some(([, init]) => init.method === "PUT" && JSON.parse(init.body).metadata.label === "Edited fixture label" && JSON.parse(init.body).reason === "Fixture review correction")).toBe(true));
  });
  it("shows stored usage, grouped placeholders and a side-by-side comparison", async () => {
    const left = template("tpl_left", "approved"), right = { ...template("tpl_right", "draft"), version: 2 };
    state.fetch.mockImplementation(async (url: string) => response(url.endsWith("/versions") ? { versions: [right, left] } :
      url.endsWith("/kinds") ? { kinds: [kind(right.document_kind)] } : url.includes("/compare?") ? {
        added: ["vehicle.currency"], removed: [], requiredChanged: [], changedParagraphs: 1, paragraphs: [{ left: "Earlier fixture paragraph", right: "Revised fixture paragraph", changed: true }],
      } : { template: right, fixtures: [], usage: 7, placeholders: [{ key: "vehicle.name", source: "manager", required: true, state: "sourced" }] }));
    mount(<TemplatesDetail />);
    await screen.findByRole("tab", { name: "admin.templates.tab.usage" });
    fireEvent.click(screen.getByRole("tab", { name: "admin.templates.tab.usage" }));
    expect(await screen.findByText('admin.templates.usage.count {"count":7}')).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "admin.templates.tab.placeholders" }));
    expect(screen.getByText("admin.templates.source.manager")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "admin.templates.tab.compare" }));
    fireEvent.change(screen.getByLabelText("admin.templates.compare.with"), { target: { value: left.id } });
    expect(await screen.findByText("Earlier fixture paragraph")).toBeTruthy(); expect(screen.getByText("Revised fixture paragraph")).toBeTruthy();
  });
});
describe("W1-12 role-specific document panels", () => {
  const execution = { id: "dce_fixture", spvDocumentId: null, executedSha256: "f".repeat(64), declaredAt: "2026-11-06", declaredBy: "fixture_admin", signatories: [], counterparts: 1, notes: null };
  const pack = { id: "dci_fixture", title: "Fixture subscription", status: "executed", kind: "issue", templateVersion: 1, contentSha256: "a".repeat(64),
    renderedSha256: "b".repeat(64), missingValues: [], execution, issuedFromCounselRevision: false };
  it("opens the email-selected investor item and posts the exact displayed hash with entity scope", async () => {
    state.query = "entityId=ient_fixture&documentInstance=dci_fixture";
    state.api.mockResolvedValue({ json: async () => ({ instances: [pack], attestationType: { version: 2, body: "Recorded fixture attestation", bodySha256: "c".repeat(64) } }) });
    mount(<SubscriptionDocumentChecklist spvId="spv_fixture" documentInstanceId={pack.id} />);
    expect(await screen.findByText(pack.title)).toBeTruthy();
    const item = screen.getByText(pack.title).closest("details")!;
    await waitFor(() => expect(document.activeElement).toBe(item)); expect(item.open).toBe(true);
    expect(state.api).toHaveBeenCalledWith("GET", "/api/me/spv/spv_fixture/document-instances?entityId=ient_fixture");
    fireEvent.change(screen.getByLabelText("documents.investor.signed_name"), { target: { value: "Fixture signatory" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "documents.investor.confirm_hash" }));
    fireEvent.click(screen.getByRole("button", { name: "documents.investor.acknowledge" }));
    await waitFor(() => expect(state.api).toHaveBeenCalledWith("POST", "/api/me/spv/spv_fixture/document-instances/dci_fixture/acknowledge?entityId=ient_fixture",
      { signedName: "Fixture signatory", executedSha256: execution.executedSha256, version: 2, bodySha256: "c".repeat(64) }));
  });
  it("records a multipart execution declaration from the partner form", async () => {
    state.fetch.mockImplementation(async () => response({ templates: [], instances: [{ ...pack, status: "issued", execution: null }], subscriptions: [], deployments: [], partyAttestation: null }));
    mount(<DocumentInstancePanel spvId="spv_fixture" canWrite />);
    const summary = await screen.findByText(new RegExp(pack.title), { selector: "summary" });
    const details = summary.closest("details")!; details.open = true;
    fireEvent.change(screen.getByLabelText("documents.execution.file"), { target: { files: [new File(["%PDF-1.7"], "executed.pdf", { type: "application/pdf" })] } });
    for (const field of ["name", "capacity", "party", "signed_on"]) fireEvent.change(screen.getByLabelText(`documents.execution.${field}`), { target: { value: field === "signed_on" ? "2026-11-06" : "Fixture value" } });
    fireEvent.change(screen.getByLabelText("documents.execution.counterparts"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "documents.execution.confirm" }));
    fireEvent.submit(screen.getByRole("button", { name: "documents.execution.record" }).closest("form")!);
    await waitFor(() => expect(state.fetch.mock.calls.some(([url, init]) => String(url).endsWith("/execution") && init.body instanceof FormData)).toBe(true));
    const form = state.fetch.mock.calls.find(([url]) => String(url).endsWith("/execution"))![1].body as FormData;
    expect(JSON.parse(String(form.get("signatories")))[0]).toMatchObject({ name: "Fixture value", signed_on: "2026-11-06", method: "wet_ink" });
  });
  it("shows the founder's stored hashes without execution upload controls", async () => {
    state.fetch.mockResolvedValue(response({ instances: [pack] }));
    mount(<VehicleDocumentList companyId="company_fixture" roundId="round_fixture" />);
    expect(await screen.findByText(pack.title)).toBeTruthy();
    expect(screen.getByText(new RegExp(execution.executedSha256))).toBeTruthy();
    expect(screen.queryByText("documents.execution.record")).toBeNull();
    expect(state.fetch.mock.calls[0][0]).toBe("/api/founder/companies/company_fixture/vehicle-documents?roundId=round_fixture");
  });
});
