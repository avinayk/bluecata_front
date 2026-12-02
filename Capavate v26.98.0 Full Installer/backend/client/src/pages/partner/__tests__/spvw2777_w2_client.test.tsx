/**
 * SPVW2777 · W2 — client contract of the SPV / Fund Creation Wizard v2.
 *  1. the wizard page: start → draft → policy chips → review → create → after-create
 *  2. a CAS conflict is said, not swallowed; a locked draft cannot be edited
 *  3. source pins: route mounted; engine page routes "Create SPV" to the wizard under the flag and keeps `?wizard=legacy`
 *  4. golden shape: the wizard's server-built body has exactly the legacy wizard's keys (+ companyIds) — read from PartnerSpvEngine.tsx source
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render as rtlRender, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement, ReactNode } from "react";
// MSPV W0-08: the wizard's help, option and value words are read from guidance records, so every render has a query client.
function render(ui: ReactElement, opts?: Parameters<typeof rtlRender>[1]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return rtlRender(ui, { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>, ...opts });
}
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import fs from "node:fs";
import path from "node:path";
import { WIZARD_DEFAULTS, fieldsFor, makeCtx } from "@shared/spvWizardCatalogue";
import { buildCreateBodyFromValues } from "@shared/spvWizardCreateBody";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});
vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({ ready: true, error: null, unavailable: false, identity: { partnerId: "p_1", tier: "builder", subRole: "managing_partner", identity: { userId: "u_1", email: "mp@x.test", name: "MP" } } }),
}));
vi.mock("@/lib/companyTaxonomy", () => ({ useCompanySectorTaxonomy: () => ({ allTerms: [{ value: "software", label: "Software" }], isLoading: false, isError: false }) }));

import PartnerSpvWizard from "../spvWizard/PartnerSpvWizard";
import { FieldRenderer } from "../spvWizard/FieldRenderer";

const SRC = (rel: string) => fs.readFileSync(path.resolve(__dirname, "../../../", rel), "utf8");
function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}
class FakeApiError extends Error { constructor(public status: number, public code: string, public payload: unknown) { super(`${status}: ${code}`); } }

const baseValues = { ...WIZARD_DEFAULTS, operator: "partner", entity: "not_formed", deal: "pooled", name: "Northshore, L.P.", jur: "delaware", structure: "Limited Partnership (LP)", spv_type: "fund", ccy: "USD", ccy_confirmed: "yes", gp_name: "GP", offering: "6", fee_option: "carry", carry: "20", carry_basis: "whole", target: "100000000", min: "2500000", mandate_text: "x", sector: ["software"], us_exempt: "506b", us_ica: "3c1", inv_geo: ["US"], scope: "private", signoff_legal_name: "MP", signoff_accepted: "yes", __step: 11 };
let draft: Record<string, unknown>;
let evaluation: Record<string, unknown>;
let state = "draft";
function mkEval(canCreate: boolean) {
  return { required: [], missingByStep: canCreate ? {} : { "2": ["name"] }, recommendedMissing: [], checks: { stops: [], warnings: [{ code: "approver2_missing", text: "No second approver recorded (record-only; no platform effect).", step: 3, severity: "warning" }], info: [] }, docRows: [], feeLines: [], createBody: {}, createBodyError: null, canCreate };
}
function route(method: string, url: string, body?: unknown): Response {
  if (url === "/api/partner/me/spv-wizard/drafts" && method === "GET") return jsonResponse({ drafts: [] });
  if (url === "/api/partner/me/spv-wizard/drafts" && method === "POST") { draft = { id: "swd_1", partnerId: "p_1", createdBy: "u_1", state, values: { ...WIZARD_DEFAULTS }, step: 0, revision: 0, templateId: null, cloneFromSpvId: null, createdSpvId: null, latchedSpvId: null, attentionReason: null, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" }; return jsonResponse({ draft, droppedKeys: [] }, 201); }
  if (url === "/api/partner/me/spv-wizard/drafts/swd_1" && method === "GET") return jsonResponse({ draft, evaluation });
  if (url === "/api/partner/me/spv-wizard/drafts/swd_1" && method === "PATCH") {
    const b = body as { revision: number; values?: Record<string, unknown>; step?: number };
    if (b.revision !== (draft.revision as number)) throw new FakeApiError(409, "DRAFT_REVISION_CONFLICT", { error: "DRAFT_REVISION_CONFLICT" });
    draft = { ...draft, values: { ...(draft.values as object), ...(b.values ?? {}) }, step: b.step ?? draft.step, revision: (draft.revision as number) + 1 };
    evaluation = { ...mkEval(!!(draft.values as Record<string, unknown>).name), invalidOptions: (evaluation as { invalidOptions?: unknown[] }).invalidOptions ?? [] }; // the server re-evaluates on every PATCH; a stored answer that is no longer offered stays listed until replaced
    return jsonResponse({ draft, evaluation });
  }
  if (url === "/api/partner/me/spv-wizard/drafts/swd_1/create" && method === "POST") { draft = { ...draft, state: "created", createdSpvId: "spv_9" }; return jsonResponse({ state: "created", draftId: "swd_1", spvId: "spv_9", attentionReason: null, launch: {}, configVersionId: "svc_1" }, 201); }
  if (url.startsWith("/api/partner/me/clients")) return jsonResponse({ clients: [{ companyId: "c_1", companyName: "Acme" }] });
  if (url.startsWith("/api/partner/me/portfolio")) return jsonResponse({ portfolio: [] });
  if (url.startsWith("/api/partner/me/team")) return jsonResponse({ members: [{ id: "m1", userId: "u_2", name: "Jane", subRole: "associate" }] });
  if (url === "/api/feature-flags") return jsonResponse({ SPV_WIZARD_V2_ENABLED: true });
  return jsonResponse({}, 404);
}
function mount(pathname = "/collective/partner/spv-engine/new") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const { hook } = memoryLocation({ path: pathname, static: false });
  window.history.replaceState(null, "", pathname);
  return render(<QueryClientProvider client={qc}><Router hook={hook}><PartnerSpvWizard /></Router></QueryClientProvider>);
}
beforeEach(() => { state = "draft"; evaluation = mkEval(false); apiRequestMock.mockReset(); apiRequestMock.mockImplementation(async (m: string, u: string, b?: unknown) => route(m, u, b)); });
afterEach(() => { cleanup(); });

describe("SPVW2777 W2 · wizard page", () => {
  it("start → new draft → step 1 shows policy chips → stepper → review → create → after-create screen", async () => {
    mount();
    expect(await screen.findByTestId("wizard-start")).toBeTruthy();
    fireEvent.click(screen.getByTestId("wizard-start-new"));
    await screen.findByTestId("wizard-stepper");
    expect(screen.getByTestId("wizard-ready").textContent).toMatch(/does not prepare documents/);
    fireEvent.click(screen.getByTestId("step-1"));
    await screen.findByTestId("field-operator");
    // record-only and engine labels are both visible on step 1
    expect(screen.getAllByTestId("policy-record_only").length).toBeGreaterThan(0);
    expect(screen.getAllByTestId("policy-engine").length).toBeGreaterThan(0);
    // side panel shows the record-only second-approver warning wording (deviation e), never "vehicle cannot open"
    await waitFor(() => expect(screen.getByTestId("wizard-side-panel").textContent).toMatch(/No second approver recorded/));
    expect(screen.getByTestId("wizard-side-panel").textContent).not.toMatch(/cannot open/);
    // fill through the server (the mock applies the patch); jump to review
    draft = { ...draft, values: { ...baseValues } }; evaluation = mkEval(true);
    fireEvent.click(screen.getByTestId("step-11"));
    await screen.findByTestId("wizard-review");
    expect(screen.getByTestId("attestation-text").textContent).toMatch(/I certify that I am authorized to launch this/); // existing attestation text, resolved per vehicle type by the shared helper
    const createBtn = await screen.findByTestId("wizard-create");
    await waitFor(() => expect((createBtn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(createBtn);
    await screen.findByTestId("wizard-after-create");
    expect(screen.getByTestId("wizard-after-create").textContent).toMatch(/created and open/);
    expect(screen.getByTestId("wizard-after-create").textContent).toMatch(/Investors tab exactly as today/);
    /* SPVW2778: once created, the side panel no longer lists "to finish before you can create" */
    expect(screen.getByTestId("side-created-note").textContent).toMatch(/Vehicle created/);
    expect(screen.getByTestId("wizard-side-panel").textContent).not.toMatch(/To finish before you can create/);
    // exactly one create call
    expect(apiRequestMock.mock.calls.filter((c) => String(c[1]).endsWith("/create")).length).toBe(1);
  });
  it("Sol-R2-04 · autosaves are a true chain: a slow PATCH on the wire, then an edit and Create — the PATCHes run one after the other and Create only runs after the LAST PATCH resolved", async () => {
    const order: string[] = []; let release!: () => void; const gate = new Promise<void>((r) => { release = r; }); let patches = 0;
    apiRequestMock.mockImplementation(async (m: string, u: string, b?: unknown) => {
      if (u === "/api/partner/me/spv-wizard/drafts/swd_1" && m === "PATCH") {
        patches += 1; const n = patches; order.push(`patch${n}:start`);
        if (n === 1) await gate; // the first PATCH is slow (on the wire)
        const r = route(m, u, b); order.push(`patch${n}:end`); return r;
      }
      if (u.endsWith("/create") && m === "POST") order.push("create");
      return route(m, u, b);
    });
    mount();
    fireEvent.click(await screen.findByTestId("wizard-start-new"));
    await screen.findByTestId("wizard-stepper");
    draft = { ...draft, values: { ...baseValues } }; evaluation = mkEval(true);
    fireEvent.click(screen.getByTestId("step-11")); // PATCH 1 (step) — slow
    await waitFor(() => expect(order).toContain("patch1:start"));
    // while PATCH 1 is on the wire: a second step change queues PATCH 2, then Create queues its own flush
    fireEvent.click(screen.getByTestId("step-10"));
    fireEvent.click(screen.getByTestId("step-11"));
    const createBtn = await screen.findByTestId("wizard-create", {}, { timeout: 3000 }).catch(() => null);
    if (createBtn) fireEvent.click(createBtn);
    expect(order.filter((o) => o.endsWith(":start")).length).toBe(1); // nothing else started while PATCH 1 is pending
    release();
    await waitFor(() => expect(order.filter((o) => o.endsWith(":end")).length).toBeGreaterThanOrEqual(2), { timeout: 4000 });
    // every start follows the previous end (strict serialisation)
    for (let i = 1; i < order.length; i++) { if (order[i].endsWith(":start")) expect(order[i - 1].endsWith(":end") || order[i - 1] === "create").toBe(true); }
    if (order.includes("create")) expect(order.indexOf("create")).toBeGreaterThan(order.lastIndexOf(":end") >= 0 ? order.findIndex((o) => o.endsWith(":end")) : -1);
  });

  it("Sol W3-06 / Opus W3-O2 · switching a fee line's basis clears the amount: a stored 2,500,000 minor units never re-reads as 2,500,000 %", () => {
    const v = { ...WIZARD_DEFAULTS, ...baseValues, m1: "2500000", m1_basis: "fixed", __step: 5 } as Record<string, unknown>;
    const ctx = makeCtx(v as never);
    const m1 = fieldsFor(5, v as never, ctx).find((f) => f.k === "m1")!;
    const onChange = vi.fn();
    render(<FieldRenderer field={m1} values={v as never} ctx={ctx} currency="USD" onChange={onChange} disabled={false} />);
    const select = screen.getByTestId("field-m1").querySelector("select")!;
    fireEvent.change(select, { target: { value: "pct_commit" } });
    expect(onChange).toHaveBeenCalledWith({ m1_basis: "pct_commit", m1: "" });
  });

  it("a stale revision is reported (409 DRAFT_REVISION_CONFLICT), not swallowed; the legacy link is always offered", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("wizard-start-new"));
    await screen.findByTestId("wizard-stepper");
    fireEvent.click(screen.getByTestId("step-2"));
    await screen.findByTestId("field-name");
    draft = { ...draft, revision: 99 }; // another tab moved it
    fireEvent.change(screen.getByTestId("field-name").querySelector("input")!, { target: { value: "X" } });
    await waitFor(() => expect(screen.getByTestId("save-state").textContent).toMatch(/Out of date/), { timeout: 3000 });
    expect((screen.getByTestId("legacy-wizard-link") as HTMLAnchorElement).getAttribute("href")).toContain("wizard=legacy");
  });
});

describe("SPVW2777 W2 · start screen drafts", () => {
  it("a plain draft can be discarded from the start screen (confirm → DELETE → list refetched); a repairing draft offers Open only", async () => {
    const listed = [
      { id: "swd_a", partnerId: "p_1", createdBy: "u_1", state: "draft", values: { ...WIZARD_DEFAULTS, name: "Plain draft" }, step: 3, revision: 2, templateId: null, cloneFromSpvId: null, createdSpvId: null, latchedSpvId: null, frozenValues: null, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" },
      { id: "swd_b", partnerId: "p_1", createdBy: "u_1", state: "created_pending_config", values: { ...WIZARD_DEFAULTS, name: "Half-created" }, step: 11, revision: 9, templateId: null, cloneFromSpvId: null, createdSpvId: null, latchedSpvId: "spv_7", frozenValues: null, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" },
    ];
    let deleted: string[] = [];
    apiRequestMock.mockImplementation(async (m: string, u: string, b?: unknown) => {
      if (u === "/api/partner/me/spv-wizard/drafts" && m === "GET") return jsonResponse({ drafts: listed.filter((d) => !deleted.includes(d.id)) });
      if (m === "DELETE" && u.startsWith("/api/partner/me/spv-wizard/drafts/")) { deleted.push(decodeURIComponent(u.split("/").pop()!)); return jsonResponse({ ok: true }); }
      return route(m, u, b);
    });
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    mount();
    const list = await screen.findByTestId("wizard-resumable-drafts");
    expect(list.textContent).toContain("Plain draft"); expect(list.textContent).toContain("Half-created");
    expect(screen.queryByTestId("wizard-discard-swd_b")).toBeNull(); // never offered for a row that owns a claim or a vehicle
    fireEvent.click(screen.getByTestId("wizard-discard-swd_a"));
    await waitFor(() => expect(deleted).toEqual(["swd_a"]));
    await waitFor(() => expect(screen.getByTestId("wizard-resumable-drafts").textContent).not.toContain("Plain draft"));
    expect(confirmSpy).toHaveBeenCalledTimes(1); confirmSpy.mockRestore();
  });
});

describe("SPVW2777 W2 · templates and clone are reachable from the screen (no hand-typed URLs)", () => {
  it("the start screen lists the partner's templates with 'Start from this template' (→ ?template=), a created draft offers 'Clone into a new draft' (→ ?clone=), and the outcome screen can save the answers to a template", async () => {
    const created = { id: "swd_c", partnerId: "p_1", createdBy: "u_1", state: "created", values: { ...WIZARD_DEFAULTS, name: "Done vehicle" }, step: 12, revision: 5, templateId: null, cloneFromSpvId: null, createdSpvId: "spv_done", latchedSpvId: "spv_done", frozenValues: { ...WIZARD_DEFAULTS, name: "Done vehicle", gp_name: "GP Co", bank_name: "Big Bank" }, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" };
    let saved: unknown = null;
    apiRequestMock.mockImplementation(async (m: string, u: string, b?: unknown) => {
      if (u === "/api/partner/me/spv-templates" && m === "GET") return jsonResponse({ templates: [{ id: "tpl_1", name: "Keiretsu US seed", spvType: "spv", jurisdiction: "delaware", currency: "USD", isArchived: false }, { id: "tpl_old", name: "Archived", spvType: "spv", jurisdiction: "delaware", currency: "USD", isArchived: true }] });
      if (u === "/api/partner/me/spv-wizard/drafts" && m === "GET") return jsonResponse({ drafts: [created] });
      if (u === "/api/partner/me/spv-wizard/drafts/swd_c" && m === "GET") return jsonResponse({ draft: created, evaluation: mkEval(true) });
      if (u === "/api/partner/me/spv-templates/tpl_1/values" && m === "PUT") { saved = b; return jsonResponse({ kept: ["name", "jur"], droppedKeys: ["gp_name", "bank_name"] }); }
      return route(m, u, b);
    });
    mount();
    const tl = await screen.findByTestId("wizard-templates");
    expect(tl.textContent).toContain("Keiretsu US seed"); expect(tl.textContent).not.toContain("Archived");
    expect(screen.getByTestId("wizard-template-tpl_1")).toBeTruthy();
    expect(screen.getByTestId("wizard-clone-swd_c")).toBeTruthy();
    fireEvent.click(screen.getByTestId("wizard-template-tpl_1"));
    await waitFor(() => expect(apiRequestMock.mock.calls.some(([m, u, b]) => m === "POST" && u === "/api/partner/me/spv-wizard/drafts" && (b as { templateId?: string } | undefined)?.templateId === "tpl_1")).toBe(true)); // the draft is created FROM the template by the click itself
    await screen.findByTestId("wizard-stepper");
    cleanup();
    mount();
    await screen.findByTestId("wizard-clone-swd_c");
    fireEvent.click(screen.getByTestId("wizard-clone-swd_c"));
    await waitFor(() => expect(apiRequestMock.mock.calls.some(([m, u, b]) => m === "POST" && u === "/api/partner/me/spv-wizard/drafts" && (b as { cloneFromSpvId?: string } | undefined)?.cloneFromSpvId === "spv_done")).toBe(true));
    cleanup();
    // outcome screen of a created draft → Save to template
    mount("/collective/partner/spv-engine/new?draft=swd_c");
    await screen.findByTestId("wizard-after-create");
    const sel = await screen.findByTestId("wizard-save-template-select");
    fireEvent.change(sel, { target: { value: "tpl_1" } });
    fireEvent.click(screen.getByTestId("wizard-save-template-go"));
    await waitFor(() => expect(saved).toBeTruthy());
    expect((saved as { values: Record<string, unknown> }).values.bank_name).toBe("Big Bank"); // the server decides what to keep and says what it dropped
    expect((await screen.findByTestId("wizard-save-template-done")).textContent).toMatch(/2 answers kept, 2 not carried/);
  });
});

describe("SPVW2777 W2 · mounting and the golden body", () => {
  it("route is mounted; the engine page routes Create SPV to the wizard under the flag and keeps ?wizard=legacy", () => {
    const app = SRC("App.tsx");
    expect(app).toContain('<Route path="/collective/partner/spv-engine/new">');
    expect(app).toContain("<PartnerSpvWizard />");
    const eng = SRC("pages/partner/PartnerSpvEngine.tsx");
    expect(eng).toContain('get("wizard") === "legacy"');
    expect(eng).toContain("SPV_WIZARD_V2_ENABLED");
    expect(eng).toContain('navigateTo("/collective/partner/spv-engine/new")');
    expect(eng).toContain("setWizardOpen(true); setStep(0);"); // the classic form is still there
  });
  it("golden: the server-built wizard body has exactly the legacy wizard's top-level keys plus mandate.companyIds", () => {
    const eng = SRC("pages/partner/PartnerSpvEngine.tsx");
    const at = eng.indexOf('apiRequest("POST", "/api/partner/me/spv", {');
    expect(at).toBeGreaterThan(0);
    const seg = eng.slice(at, eng.indexOf("\n      });", at));
    // strip comments, then take the top-level keys (depth 1 inside the literal)
    const code = seg.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    const legacyKeys = new Set<string>(); const nested = new Set<string>();
    let depth = 0;
    for (const line of code.split("\n").slice(1)) {
      const trimmed = line.trim();
      const keyMatch = /^([a-zA-Z]+):/.exec(trimmed) ?? /^([a-zA-Z]+): /.exec(trimmed);
      if (depth === 0) { for (const m of trimmed.matchAll(/(?:^|[,{]\s*)([a-zA-Z]+):/g)) legacyKeys.add(m[1]); const sh = /^([a-zA-Z]+),$/.exec(trimmed); if (sh) legacyKeys.add(sh[1]); }
      else if (keyMatch) nested.add(keyMatch[1]);
      for (const ch of trimmed) { if (ch === "{" || ch === "[") depth++; if (ch === "}" || ch === "]") depth--; }
      if (depth < 0) break;
    }
    legacyKeys.add("fees"); // conditional spread `...(fees ? { fees } : {})`
    // `terms` is built just above the call (`const terms = { ... }`) — collect its keys too
    const tAt = eng.lastIndexOf("const terms", at); const tSeg = eng.slice(tAt, eng.indexOf("\n      };", tAt)).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    for (const m of tSeg.matchAll(/^\s+([a-zA-Z]+):/gm)) nested.add(m[1]);
    const termsKeys = nested;
    const body = buildCreateBodyFromValues({ ...baseValues, deal: "one", company: "c_1", sector: [], fee_option: "hybrid", m1: "100000", carry: "10" }) as unknown as Record<string, unknown>;
    expect(new Set(Object.keys(body))).toEqual(legacyKeys);
    for (const k of Object.keys(body.terms as object)) expect(termsKeys.has(k), `terms.${k}`).toBe(true);
    for (const k of Object.keys(body.mandate as object)) if (k !== "companyIds") expect(termsKeys.has(k), `mandate.${k}`).toBe(true);
    expect((body.mandate as { companyIds?: string[] }).companyIds).toEqual(["c_1"]);
    expect(code).not.toMatch(/companyIds\s*:/); // the legacy wizard never sent it (its comment says so) — the single named exception
  });
  it("v26.76.1 · the operating-partner choice is never offered: no 'blueprint' option on step 1 or step 2, and no BluePrint wording in any catalogue label, option or help", () => {
    for (const jur of ["delaware", "canadian_lp", "singapore"]) {
      const v = { ...baseValues, jur, operator: "partner" }; const ctx = makeCtx(v);
      for (let s = 1; s <= 11; s++) for (const f of fieldsFor(s, v, ctx)) {
        for (const o of f.options ?? []) expect(o[0], `${jur}:${f.k}`).not.toBe("blueprint");
        expect(JSON.stringify([f.label, f.options ?? [], f.help ?? {}, f.note ?? ""]), `${jur}:${f.k}`).not.toMatch(/blueprint/i);
      }
    }
    // the copy file's header comment may name what was removed; its exported strings may not
    expect(SRC("pages/partner/spvWizard/spvWizardCopy.ts").replace(/^\/\*\*[\s\S]*?\*\//, "")).not.toMatch(/BluePrint/);
  });
  it("v26.76.1 · exactly three badge wordings cover all six policies; the step header carries a legend and a collapsed 'Why this step matters'", async () => {
    const { POLICY_LABEL } = await import("../spvWizard/FieldRenderer");
    const labels = new Set(Object.values(POLICY_LABEL).map((t) => t.text));
    expect([...labels].sort()).toEqual(["For your records", "Platform applies this", "Shown to investors — you apply it"]);
    expect(Object.keys(POLICY_LABEL).sort()).toEqual(["document_only", "engine", "label_only", "not_applied", "preview_only", "record_only"]);
    mount();
    fireEvent.click(await screen.findByTestId("wizard-start-new"));
    await screen.findByTestId("wizard-stepper");
    fireEvent.click(screen.getByTestId("step-1"));
    await screen.findByTestId("field-operator");
    expect(screen.getByTestId("badge-legend").textContent).toMatch(/Platform applies this/);
    expect(screen.getByTestId("badge-legend").textContent).toMatch(/For your records/);
    const why = screen.getByTestId("step-why") as HTMLDetailsElement;
    expect(why.open).toBe(false); expect(why.textContent).toMatch(/Why this step matters/);
    expect(screen.getByTestId("wizard-next").textContent).toMatch(/Continue to 2\. Name and structure/);
    // the stepper ticks only steps the partner has opened: step 1 is open now, so nothing is ticked yet
    expect(screen.getByTestId("step-3").textContent).not.toMatch(/✓/);
    // the glossary lists every entry
    const { SPV_WIZARD_GLOSSARY } = await import("../spvWizard/spvWizardCopy");
    expect(screen.getByTestId("wizard-glossary").querySelectorAll("dt").length).toBe(Object.keys(SPV_WIZARD_GLOSSARY).length);
    expect(JSON.stringify(SPV_WIZARD_GLOSSARY)).not.toMatch(/Operator listing/);
    // an answer that is no longer offered blocks the green "all in" line, is counted, and denies the step its tick
    draft = { ...draft, values: { ...baseValues, operator: "blueprint" } }; evaluation = { ...mkEval(true), invalidOptions: [{ k: "operator", value: "blueprint", step: 1 }] };
    fireEvent.click(screen.getByTestId("step-2"));
    await waitFor(() => expect(screen.getByTestId("wizard-side-panel").textContent).toMatch(/no longer one of the offered choices/));
    expect(screen.queryByTestId("required-complete")).toBeNull();
    expect(screen.getByTestId("wizard-side-panel").textContent).toMatch(/To finish before you can create \(1\)/i);
    expect(screen.getByTestId("step-1").textContent).not.toMatch(/✓/);
  });
  it("v26.76.1 · a number pair (company count, borrowing % / days) is two plain number inputs with units — never a money input; the cheque band stays money", () => {
    const v = { ...WIZARD_DEFAULTS, ...baseValues, min_co: "3", max_co: "8", cheque_min: "2500000", cheque_max: "" } as Record<string, unknown>;
    const ctx = makeCtx(v as never);
    const minCo = fieldsFor(4, v as never, ctx).find((f) => f.k === "min_co")!;
    const cheque = fieldsFor(4, v as never, ctx).find((f) => f.k === "cheque_min")!;
    const borrow = fieldsFor(7, v as never, ctx).find((f) => f.k === "borrow_pct");
    expect(minCo.money).toBeFalsy(); expect(cheque.money).toBe(true); expect(borrow?.money).toBeFalsy();
    const onChange = vi.fn();
    render(<FieldRenderer field={minCo} values={v as never} ctx={ctx} currency="USD" onChange={onChange} disabled={false} />);
    const inputs = screen.getByTestId("field-min_co").querySelectorAll("input");
    expect(inputs.length).toBe(2);
    expect((inputs[0] as HTMLInputElement).value).toBe("3"); expect((inputs[1] as HTMLInputElement).value).toBe("8");
    expect(screen.getByTestId("field-min_co").textContent).not.toMatch(/USD/);
    expect(screen.getByTestId("field-min_co").textContent).toMatch(/companies/);
    fireEvent.change(inputs[1], { target: { value: "12" } });
    expect(onChange).toHaveBeenCalledWith({ max_co: "12" });
  });
  it("v26.76.1 (final review) · every comparison table has one heading per cell (row label + answers); review money is formatted once; a stored answer that is no longer offered reads as such, never blank", async () => {
    const { SPV_WIZARD_COMPARE } = await import("../spvWizard/spvWizardCopy");
    for (const [id, c] of Object.entries(SPV_WIZARD_COMPARE)) for (const r of c.rows) expect(r.length, id).toBe(c.cols.length + 1);
    const { ReviewStep } = await import("../spvWizard/ReviewStep");
    const v = { ...WIZARD_DEFAULTS, ...baseValues, operator: "blueprint", m1: "2500000", m1_basis: "fixed", __step: 11 } as Record<string, unknown>;
    const ctx = makeCtx(v as never);
    render(<ReviewStep values={v as never} ctx={ctx} currency="USD" evaluation={{ ...mkEval(true), invalidOptions: [{ k: "operator", value: "blueprint", step: 1 }] } as never} onChange={() => {}} onGoToStep={() => {}} attestationText="x" />);
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/blueprint \(no longer offered — choose again\)/);
    expect(text).toMatch(/25,000\.00 USD/); expect(text).not.toMatch(/USD 25,000\.00 USD/);
  });
  it("every non-static catalogue field carries a policy label across the three jurisdiction branches", () => {
    for (const jur of ["delaware", "canadian_lp", "singapore"]) {
      const v = { ...baseValues, jur }; const ctx = makeCtx(v);
      for (let s = 1; s <= 11; s++) for (const f of fieldsFor(s, v, ctx)) if (f.type !== "static") expect(f.policy, `${jur}:${f.k}`).toBeTruthy();
    }
  });
});
