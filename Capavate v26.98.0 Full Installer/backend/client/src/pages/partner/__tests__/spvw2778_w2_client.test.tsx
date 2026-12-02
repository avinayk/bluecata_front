/**
 * SPVW2778 · W2 — client contract of the v26.77.0 wizard enhancements.
 *  A. field types: countries picker (ISO codes, legacy text shown not rewritten), risk chips (retired kept only while
 *     selected, frozen wording note), address country list + one-click firm address, invite-a-company path + refresh
 *  B. Review step: "What's left" (required / re-pick / hard stops / body error) with jump links; the clear state;
 *     the after-create guide in the engine's own terms; the disabled Create button explains itself
 *  C. wizard page: DB lists reach the context (currencies from the catalogue endpoint, risks from the taxonomy hook);
 *     derived defaults are shown; the per-step guidance sentence appears once
 *  D. F-5 Team banner never prints "null"; F-6 pinned in the component suite
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render as rtlRender, screen, cleanup, fireEvent, waitFor, within, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement, ReactNode } from "react";
// MSPV W0-08: the wizard's help, option and value words are read from guidance records, so every render has a query client.
function render(ui: ReactElement, opts?: Parameters<typeof rtlRender>[1]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return rtlRender(ui, { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>, ...opts });
}
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { WIZARD_DEFAULTS, fieldsFor, makeCtx, effectiveValues, type WizardValues, type WizardField } from "@shared/spvWizardCatalogue";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});
vi.mock("@/lib/partner/useRequirePartnerRole", async () => {
  const actual = await vi.importActual<typeof import("@/lib/partner/useRequirePartnerRole")>("@/lib/partner/useRequirePartnerRole");
  return { ...actual, useRequirePartnerRole: () => ({ ready: true, error: null, unavailable: false, identity: { partnerId: "p_1", tier: "builder", subRole: "managing_partner", identity: { userId: "u_1", email: "mp@x.test", name: "MP" } } }) };
});
const RISK_TERMS = [
  { value: "total_loss", label: "You may lose your entire investment.", active: true, sortOrder: 10 },
  { value: "tax", label: "Tax treatment depends on your situation and may change.", active: true, sortOrder: 100 },
  { value: "old_one", label: "An old statement.", active: false, sortOrder: 5 },
];
vi.mock("@/lib/companyTaxonomy", () => ({
  useCompanySectorTaxonomy: (ns?: string) => ns === "spv_risk"
    ? { allTerms: RISK_TERMS, data: RISK_TERMS.filter((t) => t.active), isLoading: false, isError: false }
    : { allTerms: [{ value: "software", label: "Software", active: true, sortOrder: 0 }], data: [{ value: "software", label: "Software" }], isLoading: false, isError: false },
}));

import PartnerSpvWizard, { openItemCount } from "../spvWizard/PartnerSpvWizard";
import { FieldRenderer, ADD_COMPANY_PATH } from "../spvWizard/FieldRenderer";
import { WhatsLeft, AfterCreateGuide } from "../spvWizard/ReviewStep";
import type { EvaluationDTO } from "../spvWizard/api";

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}
const ctxBase = makeCtx({ ...WIZARD_DEFAULTS, jur: "delaware", deal: "pooled" }, {
  companies: [{ id: "c_1", label: "Acme" }], sectors: [["software", "Software"]], teamAccounts: [],
  currencies: [["USD", "US Dollar (USD)", ""], ["CAD", "Canadian Dollar (CAD)", ""]],
  risks: RISK_TERMS.map((t) => [t.value, t.label, t.active ? "" : "retired"] as [string, string, string]),
});
const field = (step: number, v: WizardValues, k: string): WizardField => { const f = fieldsFor(step, v, ctxBase).find((x) => x.k === k); if (!f) throw new Error(`no field ${k} on step ${step}`); return f; };
afterEach(() => { cleanup(); apiRequestMock.mockReset(); });

describe("A · field types", () => {
  it("countries: search → pick → ISO code stored; chip removes; a legacy typed answer is shown, never rewritten", () => {
    const onChange = vi.fn();
    const v: WizardValues = { ...WIZARD_DEFAULTS, jur: "delaware", deal: "pooled", geo: ["US", "other"], geo_other: "Singapore, Australia" };
    const { rerender } = render(<FieldRenderer field={field(4, v, "geo_other")} values={v} ctx={ctxBase} currency="USD" onChange={onChange} />);
    expect(screen.getByTestId("legacy-geo_other").textContent).toMatch(/Singapore, Australia/);
    fireEvent.change(screen.getByTestId("search-geo_other"), { target: { value: "singa" } });
    fireEvent.click(screen.getByTestId("option-geo_other-SG"));
    expect(onChange).toHaveBeenCalledWith({ geo_other: ["SG"] });
    const v2 = { ...v, geo_other: ["SG", "AU"] };
    rerender(<FieldRenderer field={field(4, v2, "geo_other")} values={v2} ctx={ctxBase} currency="USD" onChange={onChange} />);
    expect(screen.queryByTestId("legacy-geo_other")).toBeNull();
    expect(screen.getByTestId("chip-geo_other-SG").textContent).toMatch(/Singapore/);
    fireEvent.click(screen.getByTestId("chip-geo_other-AU"));
    expect(onChange).toHaveBeenLastCalledWith({ geo_other: ["SG"] });
    fireEvent.change(screen.getByTestId("search-geo_other"), { target: { value: "zzzz" } });
    expect(screen.getByText(/No country matches/)).toBeTruthy();
  });
  it("risks: active statements offered as chips in admin order; a retired one appears only while selected; frozen wording noted on a created vehicle", () => {
    const onChange = vi.fn();
    const v: WizardValues = { ...WIZARD_DEFAULTS, jur: "delaware", deal: "pooled", deal_risk_keys: ["tax"] };
    const { rerender } = render(<FieldRenderer field={field(4, v, "deal_risk_keys")} values={v} ctx={ctxBase} currency="USD" onChange={onChange} />);
    const chips = screen.getAllByTestId(/^chip-deal_risk_keys-/).map((el) => el.getAttribute("data-testid"));
    expect(chips).toEqual(["chip-deal_risk_keys-total_loss", "chip-deal_risk_keys-tax"]); /* retired old_one hidden */
    fireEvent.click(screen.getByTestId("chip-deal_risk_keys-total_loss"));
    expect(onChange).toHaveBeenCalledWith({ deal_risk_keys: ["tax", "total_loss"] });
    const v2 = { ...v, deal_risk_keys: ["old_one", "tax"], deal_risk_texts: ["An old statement.", "Tax treatment depends on where you live."] };
    rerender(<FieldRenderer field={field(4, v2, "deal_risk_keys")} values={v2} ctx={ctxBase} currency="USD" onChange={onChange} />);
    expect(screen.getByTestId("chip-deal_risk_keys-old_one").textContent).toMatch(/no longer offered/);
    expect(screen.getByTestId("risk-frozen-wording").textContent).toMatch(/Tax treatment depends on where you live/);
  });
  it("address: country is a list (ISO code stored), a typed legacy country is shown with a hint, and the firm address fills in with one click only while the address is empty", () => {
    const onChange = vi.fn();
    const v: WizardValues = { ...WIZARD_DEFAULTS, jur: "delaware", deal: "pooled" };
    const firm = { street: "100 King Street West", city: "Toronto", country: "CA" };
    const { rerender } = render(<FieldRenderer field={field(2, v, "office")} values={v} ctx={ctxBase} currency="USD" onChange={onChange} firmAddress={firm} />);
    fireEvent.click(screen.getByTestId("office-fill-from-profile"));
    expect(onChange).toHaveBeenCalledWith({ office_street: "100 King Street West", office_city: "Toronto", office_country: "CA" });
    const select = screen.getByTestId("office-country") as HTMLSelectElement;
    expect(select.querySelectorAll("option").length).toBeGreaterThan(200);
    fireEvent.change(select, { target: { value: "SG" } });
    expect(onChange).toHaveBeenLastCalledWith({ office_country: "SG" });
    const v2 = { ...v, office_street: "1 Rue", office_city: "Luxembourg", office_country: "Luxembourg" };
    rerender(<FieldRenderer field={field(2, v2, "office")} values={v2} ctx={ctxBase} currency="USD" onChange={onChange} firmAddress={firm} />);
    expect(screen.queryByTestId("office-fill-from-profile")).toBeNull(); /* not empty any more */
    expect(screen.getByTestId("legacy-office_country").textContent).toMatch(/Luxembourg/);
    expect((screen.getByTestId("office-country") as HTMLSelectElement).value).toBe("");
  });
  it("companies: the add-a-company path is the existing Add Portfolio Company page in a new tab, and 'refresh this list' re-reads the lists", () => {
    const refresh = vi.fn();
    const v: WizardValues = { ...WIZARD_DEFAULTS, jur: "delaware", deal: "pooled" };
    render(<FieldRenderer field={field(4, v, "picked")} values={v} ctx={ctxBase} currency="USD" onChange={vi.fn()} onRefreshCompanies={refresh} />);
    const a = within(screen.getByTestId("invite-picked")).getByRole("link") as HTMLAnchorElement;
    expect(a.getAttribute("href")).toBe(ADD_COMPANY_PATH); expect(ADD_COMPANY_PATH).toBe("/collective/partner/add-portfolio-company");
    expect(a.getAttribute("target")).toBe("_blank"); expect(a.getAttribute("rel")).toMatch(/noopener/);
    fireEvent.click(screen.getByTestId("refresh-picked"));
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

const evalBase: EvaluationDTO = { required: [], missingByStep: {}, recommendedMissing: [], invalidOptions: [], checks: { stops: [], warnings: [], info: [], all: [] }, docs: [], docRows: [], feeLines: [], readiness: null, createBody: null, createBodyError: null, canCreate: true } as unknown as EvaluationDTO;

describe("B · Review step", () => {
  it("What's left: every blocking item in plain words, grouped, with a jump to the field; counts agree with openItemCount; clear state when nothing is open", () => {
    const ev: EvaluationDTO = { ...evalBase, canCreate: false, missingByStep: { "2": ["name"], "9": ["inv_geo_countries"] }, invalidOptions: [{ k: "stage", value: "seed", step: 4 }], checks: { ...evalBase.checks, stops: [{ code: "ca_resident_vs_geo", text: "Canadian-resident rule contradicts worldwide investors.", step: 9, severity: "stop" }] }, createBodyError: { code: "MONEY_REQUIRED", message: "Target is required." } };
    const goField = vi.fn(); const goStep = vi.fn();
    render(<WhatsLeft evaluation={ev} fieldLabels={{ name: "Vehicle name", inv_geo_countries: "Which other countries will investors live in?", stage: "Which stages?" }} onGoToStep={goStep} onGoToField={goField} />);
    const box = screen.getByTestId("whats-left");
    /* the body error repeats an open answer while answers/stops are open, so it is not counted or listed (same rule as the side panel) */
    expect(box.textContent).toMatch(/^4 things to finish/); expect(openItemCount(ev)).toBe(4);
    expect(box.textContent).toMatch(/Required answers still open/); expect(box.textContent).toMatch(/Vehicle name/); expect(box.textContent).toMatch(/Which other countries will investors live in\?/);
    expect(box.textContent).toMatch(/need to be chosen again/); expect(box.textContent).toMatch(/“seed” is no longer one of the offered choices/);
    expect(box.textContent).toMatch(/Hard stops/); expect(box.textContent).not.toMatch(/cannot accept yet/); expect(box.textContent).not.toMatch(/Target is required/);
    cleanup();
    const only: EvaluationDTO = { ...evalBase, canCreate: false, createBodyError: { code: "MONEY_REQUIRED", message: "Target is required." } };
    render(<WhatsLeft evaluation={only} fieldLabels={{}} onGoToStep={goStep} onGoToField={goField} />);
    expect(screen.getByTestId("whats-left").textContent).toMatch(/^1 thing to finish/); expect(openItemCount(only)).toBe(1);
    expect(screen.getByTestId("review-body-error").textContent).toMatch(/Target is required/);
    cleanup();
    render(<WhatsLeft evaluation={ev} fieldLabels={{ name: "Vehicle name", inv_geo_countries: "Which other countries will investors live in?", stage: "Which stages?" }} onGoToStep={goStep} onGoToField={goField} />);
    fireEvent.click(screen.getByTestId("goto-name")); expect(goField).toHaveBeenCalledWith(2, "name");
    fireEvent.click(screen.getByTestId("goto-stage")); expect(goField).toHaveBeenCalledWith(4, "stage");
    cleanup();
    render(<WhatsLeft evaluation={evalBase} fieldLabels={{}} onGoToStep={goStep} />);
    expect(screen.getByTestId("whats-left-clear").textContent).toMatch(/Everything needed is in place/);
    cleanup();
    render(<WhatsLeft evaluation={null} fieldLabels={{}} onGoToStep={goStep} />);
    expect(screen.getByTestId("whats-left-loading")).toBeTruthy();
  });
  it("after-create guide speaks in the engine's terms: status Open, Configuration tab version 1, checklist, nothing sent; never 'Draft'", () => {
    render(<AfterCreateGuide />);
    const t = screen.getByTestId("after-create-guide").textContent ?? "";
    expect(t).toMatch(/status Open/); expect(t).toMatch(/Configuration/); expect(t).toMatch(/version 1/); expect(t).toMatch(/Nothing is sent/); expect(t).toMatch(/checklist/i);
    expect(t).not.toMatch(/status Draft/);
  });
});

describe("C · wizard page wiring", () => {
  let draft: Record<string, unknown>; let evaluation: Record<string, unknown>;
  const values = { ...WIZARD_DEFAULTS, operator: "partner", entity: "not_formed", deal: "pooled", jur: "delaware", gp_foreign: "yes" };
  function route(method: string, url: string, body?: unknown): Response {
    if (url === "/api/partner/me/spv-wizard/drafts" && method === "GET") return jsonResponse({ drafts: [] });
    if (url === "/api/partner/me/spv-wizard/drafts" && method === "POST") { draft = { id: "swd_1", partnerId: "p_1", createdBy: "u_1", state: "draft", values, step: 0, revision: 0, templateId: null, cloneFromSpvId: null, createdAt: "2026-11-03T00:00:00Z", updatedAt: "2026-11-03T00:00:00Z" }; evaluation = { ...evalBase, canCreate: false, missingByStep: { "2": ["name"] } }; return jsonResponse({ draft, evaluation, droppedKeys: [] }, 201); }
    if (url === "/api/partner/me/spv-wizard/drafts/swd_1" && method === "GET") return jsonResponse({ draft, evaluation });
    if (url === "/api/partner/me/spv-wizard/drafts/swd_1" && method === "PATCH") { const b = body as { values?: Record<string, unknown>; step?: number }; draft = { ...draft, values: { ...(draft.values as object), ...(b.values ?? {}) }, step: b.step ?? draft.step, revision: (draft.revision as number) + 1 }; return jsonResponse({ draft, evaluation }); }
    if (url === "/api/partner/me/spv-wizard/catalogue") return jsonResponse({ flag: true, lists: { currencies: [["USD", "US Dollar (USD)", ""], ["CHF", "Swiss Franc (CHF)", ""]], risks: [] } });
    if (url === "/api/partner/me/workspace-settings") return jsonResponse({ settings: { addressLine1: "100 King Street West", city: "Toronto", country: "CA" } });
    if (url.startsWith("/api/partner/me/clients")) return jsonResponse({ clients: [] });
    if (url.startsWith("/api/partner/me/portfolio")) return jsonResponse({ portfolio: [] });
    if (url.startsWith("/api/partner/me/team")) return jsonResponse({ members: [] });
    if (url === "/api/feature-flags") return jsonResponse({ SPV_WIZARD_V2_ENABLED: true });
    if (url.includes("/defaults")) return jsonResponse({ attestation: { spv: "ATTEST" }, options: {} });
    return jsonResponse({}, 404);
  }
  function mount(path = "/collective/partner/spv-wizard") {
    apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => route(method, url, body));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const { hook } = memoryLocation({ path, static: false });
    render(<QueryClientProvider client={qc}><Router hook={hook}><PartnerSpvWizard /></Router></QueryClientProvider>);
  }
  it("currency list comes from the catalogue endpoint (DB), the derived foreign-investment default is shown as selected, and the per-step guidance sentence appears once", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("wizard-start-new"));
    await screen.findByTestId("wizard-stepper");
    fireEvent.click(screen.getByTestId("step-2"));
    await screen.findByTestId("field-ccy");
    await waitFor(() => { const sel = screen.getByTestId("field-ccy").querySelector("select") as HTMLSelectElement; expect(Array.from(sel.options).map((o) => o.value)).toEqual(["", "USD", "CHF"]); });
    expect(screen.getAllByTestId("step-guidance-note").length).toBe(1);
    expect(screen.getByTestId("step-guidance-note").textContent).toMatch(/not legal advice/);
    expect(screen.getByTestId("office-fill-from-profile").textContent).toMatch(/100 King Street West, Toronto, Canada/);
    /* derived default (gp_foreign=yes → fic_screen on) is what the screen shows, via effectiveValues */
    const eff = effectiveValues({ ...values, __step: 4 } as WizardValues, ctxBase);
    expect(eff.fic_screen).toBe("on");
  });
  it("save race (Sol W2 05 R2): a PATCH that lands after a newer edit was typed leaves the state at Saving…, not Saved; the second flush saves it", async () => {
    let gate: ((r: Response) => void) | null = null; let patches = 0;
    apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
      if (url === "/api/partner/me/spv-wizard/drafts/swd_1" && method === "PATCH") {
        const res = route(method, url, body);
        const vals = (body as { values?: Record<string, unknown> } | undefined)?.values ?? {};
        if (!("name" in vals)) return res; /* step-change saves are not part of the race */
        patches += 1;
        if (patches === 1) return new Promise<Response>((r) => { gate = r; }).then(() => res);
        return res;
      }
      return route(method, url, body);
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const { hook } = memoryLocation({ path: "/collective/partner/spv-wizard", static: false });
    render(<QueryClientProvider client={qc}><Router hook={hook}><PartnerSpvWizard /></Router></QueryClientProvider>);
    fireEvent.click(await screen.findByTestId("wizard-start-new"));
    await screen.findByTestId("wizard-stepper");
    fireEvent.click(screen.getByTestId("step-2"));
    const name = () => screen.getByTestId("field-name").querySelector("input") as HTMLInputElement;
    await screen.findByTestId("field-name");
    fireEvent.change(name(), { target: { value: "A" } });
    await waitFor(() => expect(patches).toBe(1)); /* first PATCH in flight, gated */
    fireEvent.change(name(), { target: { value: "AB" } }); /* newer edit while in flight */
    gate!(jsonResponse({ draft, evaluation }));
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); }); /* the first response has been processed; the second debounce has not fired */
    expect(screen.getByTestId("save-state").textContent).toMatch(/Saving…/);
    expect(screen.getByTestId("save-state").textContent).not.toMatch(/^Saved/);
    await waitFor(() => expect(patches).toBe(2), { timeout: 3000 });
    await waitFor(() => expect(screen.getByTestId("save-state").textContent).toMatch(/^Saved/));
  });
  it("Create stays disabled with an on-screen reason while answers are open; the reason count equals the What's left total", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("wizard-start-new"));
    await screen.findByTestId("wizard-stepper");
    fireEvent.click(screen.getByTestId("step-11"));
    await screen.findByTestId("wizard-review");
    const btn = screen.getByTestId("wizard-create") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.getByTestId("create-blocked-why").textContent).toMatch(/1 item still open/);
    expect(screen.getByTestId("whats-left").textContent).toMatch(/^1 thing to finish/);
    expect(screen.getByTestId("after-create-guide")).toBeTruthy();
  });
});

describe("D · walkthrough fixes", () => {
  it("F-5: the Team seat banner never prints null — an unlimited plan says Unlimited", async () => {
    const { default: PartnerTeam } = await import("../PartnerTeam");
    apiRequestMock.mockImplementation(async (_m: string, url: string) => {
      if (url.startsWith("/api/partner/me/team")) return jsonResponse({ members: [{ id: "m1", userId: "u_1", name: "MP", subRole: "managing_partner", status: "active" }], invitations: [], seatLimit: null, seatLimitResolution: "unlimited", seatLimitDisplay: "Unlimited", activeSeats: 1, pendingCount: 0 });
      if (url === "/api/partner/me") return jsonResponse({ partnerId: "p_1", tier: "builder", subRole: "managing_partner", identity: { userId: "u_1", email: "mp@x.test", name: "MP" }, status: "active" });
      return jsonResponse({}, 404);
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, queryFn: async ({ queryKey }) => (await apiRequestMock("GET", String(queryKey[0]))).json() } } });
    const { hook } = memoryLocation({ path: "/collective/partner/team", static: false });
    render(<QueryClientProvider client={qc}><Router hook={hook}><PartnerTeam /></Router></QueryClientProvider>);
    const banner = await screen.findByTestId("seat-banner");
    await waitFor(() => expect(banner.textContent).toMatch(/Unlimited/));
    expect(banner.textContent).not.toMatch(/null/);
    expect(banner.textContent).toMatch(/1 active seat · seat limit: Unlimited · 0 pending/);
  });
});

describe("E · W2/W3 review corrections (Sol / Opus / Grok)", () => {
  it("risks: toggling keeps the frozen wording aligned by position (removal takes its sentence; addition brings the current label)", () => {
    const onChange = vi.fn();
    const v: WizardValues = { ...WIZARD_DEFAULTS, jur: "delaware", deal: "pooled", deal_risk_keys: ["total_loss", "tax"], deal_risk_texts: ["You may lose everything.", "Tax treatment depends on where you live."] };
    render(<FieldRenderer field={field(4, v, "deal_risk_keys")} values={v} ctx={ctxBase} currency="USD" onChange={onChange} />);
    expect(screen.getByTestId("risk-frozen-wording").textContent).toMatch(/You may lose everything/);
    fireEvent.click(screen.getByTestId("chip-deal_risk_keys-total_loss"));
    expect(onChange).toHaveBeenLastCalledWith({ deal_risk_keys: ["tax"], deal_risk_texts: ["Tax treatment depends on where you live."] });
  });
  it("countries: an older non-ISO entry is shown as a flagged chip and kept until removed by hand; adding a country keeps it", () => {
    const onChange = vi.fn();
    const v: WizardValues = { ...WIZARD_DEFAULTS, jur: "delaware", deal: "pooled", geo: ["other"], geo_other: ["Benelux", "SG"] };
    render(<FieldRenderer field={field(4, v, "geo_other")} values={v} ctx={ctxBase} currency="USD" onChange={onChange} />);
    expect(screen.getByTestId("legacy-geo_other-Benelux").textContent).toMatch(/Benelux \(not in the list\)/);
    fireEvent.change(screen.getByTestId("search-geo_other"), { target: { value: "austral" } });
    fireEvent.click(screen.getByTestId("option-geo_other-AU"));
    expect(onChange).toHaveBeenLastCalledWith({ geo_other: ["Benelux", "SG", "AU"] });
    fireEvent.click(screen.getByTestId("legacy-geo_other-Benelux"));
    expect(onChange).toHaveBeenLastCalledWith({ geo_other: ["SG"] });
  });
  it("address: a firm country that is not an ISO code is copied as typed (and then flagged), not dropped", () => {
    const onChange = vi.fn();
    const v: WizardValues = { ...WIZARD_DEFAULTS, jur: "delaware", deal: "pooled" };
    render(<FieldRenderer field={field(2, v, "office")} values={v} ctx={ctxBase} currency="USD" onChange={onChange} firmAddress={{ street: "1 Rue", city: "Luxembourg", country: "Luxembourg" }} />);
    expect(screen.getByTestId("office-fill-from-profile").textContent).toMatch(/Luxembourg\)/);
    fireEvent.click(screen.getByTestId("office-fill-from-profile"));
    expect(onChange).toHaveBeenCalledWith({ office_street: "1 Rue", office_city: "Luxembourg", office_country: "Luxembourg" });
  });
  it("select: a held answer that is no longer offered stays readable and flagged (second approver who left the team); the single-company select offers the add-a-company path", () => {
    const onChange = vi.fn();
    const v: WizardValues = { ...WIZARD_DEFAULTS, jur: "delaware", deal: "pooled", approver2: "u_gone" };
    render(<FieldRenderer field={field(3, v, "approver2")} values={v} ctx={ctxBase} currency="USD" onChange={onChange} />);
    expect(screen.getByTestId("legacy-approver2").textContent).toMatch(/u_gone.*not one of the offered choices/);
    expect((screen.getByTestId("field-approver2").querySelector("select") as HTMLSelectElement).value).toBe("u_gone");
    cleanup();
    const v1: WizardValues = { ...WIZARD_DEFAULTS, jur: "delaware", deal: "one" };
    const ctx1 = makeCtx(v1, { companies: [{ id: "c_1", label: "Acme" }], sectors: [], teamAccounts: [], currencies: null, risks: [] });
    const f = fieldsFor(4, v1, ctx1).find((x) => x.k === "company")!;
    render(<FieldRenderer field={f} values={v1} ctx={ctx1} currency="USD" onChange={onChange} />);
    expect(screen.getByTestId("invite-company").querySelector("a")?.getAttribute("href")).toBe(ADD_COMPANY_PATH);
  });
  it("What's left says 'not saved' after a failed save and 'checking' while typing, instead of a stale list", () => {
    render(<WhatsLeft evaluation={evalBase} fieldLabels={{}} onGoToStep={vi.fn()} saving="error" />);
    expect(screen.getByTestId("whats-left-unsaved").textContent).toMatch(/not saved/);
    cleanup();
    render(<WhatsLeft evaluation={evalBase} fieldLabels={{}} onGoToStep={vi.fn()} saving="dirty" />);
    expect(screen.getByTestId("whats-left-loading")).toBeTruthy();
  });
  it("create refusal wording (Sol W2 06 R2): only the server's pre-claim validation codes say 'not created'; a 403 on a retry says 'could not confirm'", async () => {
    const mod = await import("../spvWizard/PartnerSpvWizard");
    const refused = (mod as unknown as { createRefused: (e: { status?: number; error?: string }) => boolean }).createRefused;
    expect(refused({ status: 422, error: "REQUIRED_ANSWERS_MISSING" })).toBe(true);
    expect(refused({ status: 422, error: "MONEY_REQUIRED" })).toBe(true);
    expect(refused({ status: 403, error: "FORBIDDEN" })).toBe(false);
    expect(refused({ status: 409, error: "DRAFT_CREATE_IN_PROGRESS" })).toBe(false);
    expect(refused({ status: 500, error: "RECOVERY_FAILED" })).toBe(false);
    expect(refused({})).toBe(false);
  });
  it("after-create guide: launch fee recorded on Billing, invite-only until the chapter admin approves a listing, documents seen only when released", () => {
    render(<AfterCreateGuide />);
    const t = screen.getByTestId("after-create-guide").textContent ?? "";
    expect(t).toMatch(/launch fee/i); expect(t).toMatch(/Billing/); expect(t).toMatch(/if no band is set, nothing is charged/);
    expect(t).toMatch(/chapter admin/); expect(t).toMatch(/only once you release them/); expect(t).toMatch(/must-have documents cannot/);
    expect(t).not.toMatch(/straight away/); expect(t).not.toMatch(/never have to guess/); expect(t).not.toMatch(/review by Capavate/);
  });
});
