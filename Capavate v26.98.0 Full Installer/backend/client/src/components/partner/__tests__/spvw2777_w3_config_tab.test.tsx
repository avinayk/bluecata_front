/**
 * SPVW2777 · W3 — the three read surfaces of a vehicle's configuration record (v26.76.0).
 *  A. Configuration tab (sponsor): envelope rendered; not-on-record; kill switch (SPV_WIZARD_DISABLED) said;
 *     attach uses the attach route; "Upload a file" (SPVW2778, replaces "Register new") runs Files upload → register
 *     through the SAME /documents route with the row's own docType → attach, resuming from the failed step on retry;
 *     "Mark not needed" patches with a reason; a server refusal is said, not swallowed.
 *  B. Admin expander: body on record; CONFIG_NOT_ON_RECORD; SPV_WIZARD_DISABLED; 500 is said.
 *  C. Investor card: summary rendered; CONFIG_NOT_ON_RECORD states it; SPV_WIZARD_DISABLED is said in one sentence.
 *  D. Source pins: the Configuration tab is the last SPV_TAB_KEYS entry, carries the vehicle group, and the LP card is
 *     mounted on VehicleInterestView.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import fs from "node:fs";
import path from "node:path";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});
vi.mock("@/lib/companyTaxonomy", () => ({ useCompanySectorTaxonomy: () => ({ allTerms: [{ value: "software", label: "Software" }], isLoading: false, isError: false }) }));

import { ApiError } from "@/lib/queryClient";
import SpvConfigPanel from "../SpvConfigPanel";
import { AdminSpvConfigExpander } from "@/components/admin/AdminSpvConfigExpander";
import { VehicleTermsSummaryCard } from "@/components/investor/VehicleTermsSummaryCard";

const SRC = (rel: string) => fs.readFileSync(path.resolve(__dirname, "../../../", rel), "utf8");
function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}
const refuse = (status: number, error: string, extra: Record<string, unknown> = {}) => { throw new ApiError(status, `${status}: ${error}`, error, { error, ...extra }); };
function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const version = { id: "svc_1", versionNo: 2, source: "wizard_create", createdAt: "2026-11-01T10:00:00Z", createdBy: "u_1", changedAfterSignoff: false, config: { gp_name: "Northshore GP LLC", reporting: "quarterly", fee_option: "hybrid" } };
const envelope = {
  onRecord: true, version, versions: [version, { ...version, id: "svc_0", versionNo: 1 }],
  feeLines: [
    { code: "mgmt_fee", label: "Management fee", basis: "pct_of_commitments", timing: "annual", amountState: "set", fixedAmountMinor: null, rateBps: 200, currency: "USD", engineFeeId: "fee_1", engineCurrent: true, snapshotDiffers: false },
    { code: "formation_cost", label: "Formation costs", basis: "fixed", timing: "at_closing", amountState: "set", fixedAmountMinor: 2_500_000, rateBps: null, currency: "USD", engineFeeId: null },
  ],
  checklist: {
    rows: [
      { id: "cl_1", code: "sub_docs", label: "Subscription documents", source: "upload", status: "missing", mustHave: true, documentId: null, naReason: null, docType: "subscription", provider: "your lawyer", when: "before first close", plain: "What each investor signs.", document: null, sourcesAllowed: ["upload", "external"] },
      { id: "cl_2", code: "fee_book", label: "Fee book", source: "upload", status: "missing", mustHave: false, documentId: null, naReason: null, docType: "fee_book", provider: "you", when: "before first close", plain: "Every fee in one place.", document: null, sourcesAllowed: ["upload", "na"] },
      { id: "cl_3", code: "deck", label: "Investor deck", source: "upload", status: "registered", mustHave: false, documentId: "doc_7", naReason: null, docType: "investor_deck", provider: "you", when: "before marketing", plain: "", document: { id: "doc_7", title: "Deck v3", docType: "investor_deck" }, sourcesAllowed: ["upload", "na"] },
    ],
    summary: { total: 3, registered: 1, notNeeded: 0, missing: 2, mustHaveMissing: ["sub_docs"] },
  },
  readiness: { onRecord: true, items: [{ key: "signoff", label: "Sponsor sign-off", kind: "must_have", control: "you", done: true, detail: "Recorded" }, { key: "sub_docs", label: "Subscription documents registered", kind: "must_have", control: "lawyer", done: false, detail: "Open" }], mustHaveOpen: 1, advisoryOpen: 0, ready: false },
  engine: { spv: { id: "spv_1", name: "Northshore, L.P.", currency: "USD" }, mandate: null, fees: [], legalForm: null },
  draft: null,
  editableKeys: ["gp_name", "reporting"],
  values: { gp_name: "Northshore GP LLC", reporting: "quarterly", fee_option: "hybrid", jur: "delaware", ccy: "USD" },
};
/* The register the Documents tab shows (detail.documents) — passed in as a prop; the sponsor has no separate GET for documents. */
const documents = [{ id: "doc_3", title: "Sub agreement", docType: "subscription" }, { id: "doc_7", title: "Deck v3", docType: "investor_deck" }];

let calls: Array<{ method: string; url: string; body?: unknown }>;
beforeEach(() => { calls = []; apiRequestMock.mockReset(); });
afterEach(() => cleanup());

function sponsorRoute(overrides: (m: string, u: string, b?: unknown) => Response | undefined) {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    calls.push({ method, url, body });
    const o = overrides(method, url, body); if (o) return o;
    if (url === "/api/partner/me/spv/spv_1/config" && method === "GET") return jsonResponse(envelope);
    if (url === "/api/partner/me/spv/spv_1/documents" && method === "POST") return jsonResponse({ document: { id: "doc_new", docType: (body as { docType: string }).docType } }, 201);
    if (/\/documents\/checklist\/[a-z_]+\/attach$/.test(url) && method === "POST") return jsonResponse({ ok: true });
    if (/\/documents\/checklist\/[a-z_]+$/.test(url) && method === "PATCH") return jsonResponse({ ok: true });
    return jsonResponse({ error: "NOT_FOUND" }, 404);
  });
}

describe("A · Configuration tab (sponsor)", () => {
  it("renders the on-record header, readiness, fee lines (with the engine-current M1) and the checklist from the envelope", async () => {
    sponsorRoute(() => undefined);
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} documents={documents} />);
    await screen.findByTestId("spv-config-panel");
    expect(screen.getByTestId("spv-config-on-record").textContent).toMatch(/Version 2/);
    expect(screen.getByTestId("spv-config-readiness-summary").textContent).toMatch(/1/);
    const fees = screen.getByTestId("spv-config-fee-lines");
    expect(fees.textContent).toMatch(/Management fee/); expect(fees.textContent).toMatch(/2\.00 %/); expect(fees.textContent).toMatch(/25,000\.00/);
    expect(screen.getByTestId("spv-config-checklist-summary").textContent).toMatch(/1 added · 0 not needed · 2 still to do \(1 must-have\)/);
    expect(within(screen.getByTestId("spv-checklist-deck")).getByText(/Deck v3/)).toBeTruthy();
    expect(screen.queryByTestId("spv-checklist-attach-deck")).toBeNull(); // a registered row offers no attach
    expect(screen.queryByTestId("spv-checklist-na-sub_docs")).toBeNull(); // a must-have without "na" in sourcesAllowed offers no N/A
    expect(screen.getByTestId("spv-config-editor")).toBeTruthy();
  });

  it("not on record → says so and offers to start the record; nothing is invented", async () => {
    sponsorRoute((m, u) => (u === "/api/partner/me/spv/spv_1/config" && m === "GET") ? jsonResponse({ ...envelope, onRecord: false, version: null, versions: [], feeLines: [], checklist: { rows: [], summary: { total: 0, registered: 0, notNeeded: 0, missing: 0, mustHaveMissing: [] } }, readiness: { onRecord: false, items: [], mustHaveOpen: 0, advisoryOpen: 0, ready: false }, values: {} }) : undefined);
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} documents={documents} />);
    await screen.findByTestId("spv-config-panel");
    expect(screen.getByTestId("spv-config-not-on-record").textContent).toMatch(/classic form/);
    expect(screen.getByTestId("spv-config-save").textContent).toMatch(/Start the configuration record/);
    expect(screen.getByTestId("spv-config-on-record").textContent).not.toMatch(/Version \d/);
  });

  it("kill switch: 404 SPV_WIZARD_DISABLED is said as 'switched off', not as 'vehicle not found'", async () => {
    sponsorRoute((m, u) => { if (u === "/api/partner/me/spv/spv_1/config" && m === "GET") refuse(404, "SPV_WIZARD_DISABLED"); return undefined; });
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} documents={documents} />);
    const d = await screen.findByTestId("spv-config-disabled");
    expect(d.textContent).toMatch(/switched off/);
    expect(screen.queryByTestId("spv-config-error")).toBeNull();
  });

  it("a read-only seat sees everything but no write controls", async () => {
    sponsorRoute(() => undefined);
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={false} documents={documents} />);
    await screen.findByTestId("spv-config-panel");
    expect(screen.queryByTestId("spv-config-save")).toBeNull();
    expect(screen.queryByTestId("spv-checklist-attach-sub_docs")).toBeNull();
    expect(screen.queryByTestId("spv-checklist-upload-fee_book")).toBeNull();
  });

  it("attach: lists only documents of the row's type and posts to the attach route", async () => {
    sponsorRoute(() => undefined);
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} documents={documents} />);
    await screen.findByTestId("spv-config-panel");
    fireEvent.click(screen.getByTestId("spv-checklist-attach-sub_docs"));
    const form = await screen.findByTestId("spv-checklist-attach-form-sub_docs");
    const select = form.querySelector("select")!;
    const options = Array.from(select.querySelectorAll("option")).map((o) => o.textContent);
    expect(options.some((t) => /Sub agreement/.test(t ?? ""))).toBe(true);
    expect(options.some((t) => /Deck v3/.test(t ?? ""))).toBe(false); // wrong type never offered
    fireEvent.change(select, { target: { value: "doc_3" } });
    fireEvent.click(within(form).getByRole("button", { name: /^Use this file$/ }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/partner/me/spv/spv_1/documents/checklist/sub_docs/attach" && (c.body as { documentId: string }).documentId === "doc_3")).toBe(true));
  });

  it("upload a file (SPVW2778 item 10): ONE click runs Files upload (multipart) → register through the SAME /documents route with the row's own docType → attach; the detail refreshes; status words are plain", async () => {
    sponsorRoute((m, u) => { if (m === "POST" && u === "/api/partner/me/files") return jsonResponse({ file: { id: "pfile_1", storageKey: "partner-files/p_1/pfile_1/fee-book.pdf", storageBackend: "fs", mimeType: "application/pdf", sizeBytes: 1234 } }, 201); return undefined; });
    const onChanged = vi.fn();
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} canUploadFiles={true} documents={documents} onChanged={onChanged} />);
    await screen.findByTestId("spv-config-panel");
    expect(screen.getByTestId("spv-checklist-status-fee_book").textContent).toMatch(/Not added yet/);
    expect(screen.queryByText(/storage key/i)).toBeNull(); expect(screen.queryByText(/Register new/)).toBeNull();
    const input = screen.getByTestId("spv-checklist-file-fee_book") as HTMLInputElement;
    const file = new File([new Uint8Array(1234)], "fee-book.pdf", { type: "application/pdf" });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      const up = calls.find((c) => c.method === "POST" && c.url === "/api/partner/me/files");
      expect(up).toBeTruthy(); expect(up!.body).toBeInstanceOf(FormData); expect((up!.body as FormData).get("file")).toBeInstanceOf(File);
      const reg = calls.find((c) => c.method === "POST" && c.url === "/api/partner/me/spv/spv_1/documents");
      expect(reg).toBeTruthy();
      expect((reg!.body as { docType: string; storageKey: string; title: string; storageBackend: string }).docType).toBe("fee_book");
      expect((reg!.body as { storageKey: string }).storageKey).toBe("partner-files/p_1/pfile_1/fee-book.pdf");
      expect((reg!.body as { title: string }).title).toBe("fee-book.pdf");
      expect(calls.some((c) => c.url === "/api/partner/me/spv/spv_1/documents/checklist/fee_book/attach" && (c.body as { documentId: string }).documentId === "doc_new")).toBe(true);
      expect(onChanged).toHaveBeenCalled();
    });
    expect((await screen.findByTestId("spv-checklist-upload-state-fee_book")).textContent).toMatch(/Done — added/);
    expect(calls.filter((c) => c.method === "POST" && c.url === "/api/partner/me/files").length).toBe(1);
  });

  it("upload a file, attach fails: the message says the document IS registered, 'Try again' resumes at the attach step — no second upload, no second register", async () => {
    let attachCalls = 0;
    sponsorRoute((m, u) => {
      if (m === "POST" && u === "/api/partner/me/files") return jsonResponse({ file: { id: "pfile_1", storageKey: "partner-files/p_1/pfile_1/fee-book.pdf", storageBackend: "fs", mimeType: "application/pdf", sizeBytes: 9 } }, 201);
      if (m === "POST" && u.endsWith("/checklist/fee_book/attach")) { attachCalls += 1; if (attachCalls === 1) refuse(409, "ATTACH_RACE"); }
      return undefined;
    });
    const onChanged = vi.fn();
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} canUploadFiles={true} documents={documents} onChanged={onChanged} />);
    await screen.findByTestId("spv-config-panel");
    fireEvent.change(screen.getByTestId("spv-checklist-file-fee_book"), { target: { files: [new File([new Uint8Array(9)], "fee-book.pdf", { type: "application/pdf" })] } });
    const state = await screen.findByTestId("spv-checklist-upload-state-fee_book");
    await waitFor(() => expect(state.textContent).toMatch(/registered/));
    expect(state.textContent).toMatch(/could not be attached/);
    expect(onChanged).toHaveBeenCalled(); // the shared detail is refreshed: the Documents tab shows the registered document
    fireEvent.click(screen.getByTestId("spv-checklist-upload-retry-fee_book"));
    await waitFor(() => expect(attachCalls).toBe(2));
    await waitFor(() => expect(screen.getByTestId("spv-checklist-upload-state-fee_book").textContent).toMatch(/Done — added/));
    expect(calls.filter((c) => c.method === "POST" && c.url === "/api/partner/me/files").length).toBe(1);
    expect(calls.filter((c) => c.method === "POST" && c.url === "/api/partner/me/spv/spv_1/documents").length).toBe(1);
  });

  it("upload a file, the connection drops (Sol W2 04): the outcome is called unknown — check Files first — not a promised duplicate-free retry; a signed-agreement refusal names Account → Agreement", async () => {
    sponsorRoute((m, u) => { if (m === "POST" && u === "/api/partner/me/files") throw new TypeError("Failed to fetch"); return undefined; });
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} canUploadFiles={true} documents={documents} />);
    await screen.findByTestId("spv-config-panel");
    fireEvent.change(screen.getByTestId("spv-checklist-file-fee_book"), { target: { files: [new File([new Uint8Array(9)], "fee-book.pdf", { type: "application/pdf" })] } });
    const state = await screen.findByTestId("spv-checklist-upload-state-fee_book");
    await waitFor(() => expect(state.textContent).toMatch(/cannot tell whether the file reached your Files/));
    expect(state.textContent).toMatch(/Account → Files/);
    expect(screen.getByTestId("spv-checklist-upload-retry-fee_book")).toBeTruthy();
    expect(state.textContent).not.toMatch(/registering it from Files/);
    cleanup();
    /* Sol W2 04 R2: an unconfirmed 5xx (gateway 502) is also an unknown outcome, never "nothing was saved" */
    sponsorRoute((m, u) => { if (m === "POST" && u === "/api/partner/me/files") refuse(502, "BAD_GATEWAY"); return undefined; });
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} canUploadFiles={true} documents={documents} />);
    await screen.findByTestId("spv-config-panel");
    fireEvent.change(screen.getByTestId("spv-checklist-file-fee_book"), { target: { files: [new File([new Uint8Array(9)], "fee-book.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(screen.getByTestId("spv-checklist-upload-state-fee_book").textContent).toMatch(/cannot tell whether the file reached your Files/));
    cleanup();
    sponsorRoute((m, u) => { if (m === "POST" && u === "/api/partner/me/files") refuse(403, "AGREEMENT_RESIGN_REQUIRED"); return undefined; });
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} canUploadFiles={true} documents={documents} />);
    await screen.findByTestId("spv-config-panel");
    fireEvent.change(screen.getByTestId("spv-checklist-file-fee_book"), { target: { files: [new File([new Uint8Array(9)], "fee-book.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(screen.getByTestId("spv-checklist-upload-state-fee_book").textContent).toMatch(/Account → Agreement/));
  });

  it("second approver (Sol W2 02): the editor offers the roster the envelope carries (lists.teamAccounts), not an empty list", async () => {
    const env2 = { ...envelope, editableKeys: ["gp_name", "reporting", "approver2"], values: { ...envelope.values, approver2: "" }, lists: { teamAccounts: [["u_2", "Priya Associate", ""]] } };
    sponsorRoute((m, u) => (m === "GET" && u === "/api/partner/me/spv/spv_1/config" ? jsonResponse(env2) : undefined));
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} documents={documents} />);
    await screen.findByTestId("spv-config-editor");
    const sel = (await screen.findByTestId("field-approver2")).querySelector("select") as HTMLSelectElement;
    expect([...sel.options].map((o) => o.value)).toContain("u_2");
  });

  it("upload a file, the file is too large / the seat may not upload: plain words; a BD seat sees no upload button but can still link and mark not needed", async () => {
    sponsorRoute((m, u) => { if (m === "POST" && u === "/api/partner/me/files") refuse(413, "FILE_TOO_LARGE"); return undefined; });
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} canUploadFiles={true} documents={documents} />);
    await screen.findByTestId("spv-config-panel");
    fireEvent.change(screen.getByTestId("spv-checklist-file-fee_book"), { target: { files: [new File([new Uint8Array(9)], "huge.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(screen.getByTestId("spv-checklist-upload-state-fee_book").textContent).toMatch(/larger than 16 MB/));
    expect(calls.some((c) => c.url === "/api/partner/me/spv/spv_1/documents")).toBe(false);
    cleanup();
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} canUploadFiles={false} documents={documents} />);
    await screen.findByTestId("spv-config-panel");
    expect(screen.queryByTestId("spv-checklist-upload-fee_book")).toBeNull();
    expect(screen.getByTestId("spv-checklist-attach-fee_book")).toBeTruthy(); expect(screen.getByTestId("spv-checklist-na-fee_book")).toBeTruthy();
    expect(screen.getByTestId("spv-config-checklist-help").textContent).toMatch(/managing partner or associate seat/);
  });

  it("edits while a save is pending (Sol W3-10): the form is disabled on the wire, and after the version lands only the answers that version recorded are cleared", async () => {
    let release!: (v: Response) => void; const gate = new Promise<Response>((r) => { release = r; });
    let cfgCalls = 0;
    sponsorRoute((m, u) => {
      if (u === "/api/partner/me/spv/spv_1/config" && m === "POST") return gate as unknown as Response;
      if (u === "/api/partner/me/spv/spv_1/config" && m === "GET") { cfgCalls += 1; return cfgCalls >= 2 ? jsonResponse({ ...envelope, version: { ...version, id: "svc_2", versionNo: 3, config: { ...version.config, reporting: "annual" } }, values: { ...envelope.values, reporting: "annual" } }) : undefined; }
      return undefined;
    });
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} documents={documents} />);
    await screen.findByTestId("spv-config-editor");
    const gpName = () => screen.getByTestId("field-gp_name").querySelector("input") as HTMLInputElement;
    const annual = screen.getByTestId("field-reporting").querySelector('input[type="radio"][value="annual"]') as HTMLInputElement;
    fireEvent.click(annual);
    fireEvent.click(screen.getByTestId("spv-config-save"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/partner/me/spv/spv_1/config")).toBe(true));
    expect(gpName().disabled).toBe(true); // nothing can be edited while the save is on the wire
    release(jsonResponse({ created: true, version: { ...version, id: "svc_2", versionNo: 3, config: { ...version.config, reporting: "annual" } } }, 201));
    await screen.findByTestId("spv-config-saved");
    await waitFor(() => expect(gpName().disabled).toBe(false));
    const sent = calls.find((c) => c.method === "POST" && c.url === "/api/partner/me/spv/spv_1/config")!.body as { values: Record<string, unknown> };
    expect(sent.values).toEqual({ reporting: "annual" });
  });

  it("Sol W3-10 residual · an EXTERNAL new version (another seat saved) never erases unsent local edits; Opus W3-O4 · a classic Canadian vehicle is warned about the classification gate", async () => {
    let versionId = "svc_1";
    sponsorRoute((m, u) => (u === "/api/partner/me/spv/spv_1/config" && m === "GET") ? jsonResponse({ ...envelope, version: { ...version, id: versionId }, versions: envelope.versions }) : undefined);
    const { rerender } = wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} documents={documents} />);
    await screen.findByTestId("spv-config-editor");
    const gp = () => screen.getByTestId("field-gp_name").querySelector("input") as HTMLInputElement;
    fireEvent.change(gp(), { target: { value: "Typed locally, not saved" } });
    expect(gp().value).toBe("Typed locally, not saved");
    versionId = "svc_external"; // another seat saved; the panel refetches
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    rerender(<QueryClientProvider client={qc}><SpvConfigPanel spvId="spv_1" canWrite={true} documents={documents} /></QueryClientProvider>);
    await waitFor(() => expect(gp().value).toBe("Typed locally, not saved"));
    cleanup();
    sponsorRoute((m, u) => (u === "/api/partner/me/spv/spv_1/config" && m === "GET") ? jsonResponse({ ...envelope, onRecord: false, version: null, versions: [], feeLines: [], checklist: { rows: [], summary: { total: 0, registered: 0, notNeeted: 0, notNeeded: 0, missing: 0, mustHaveMissing: [] } }, readiness: { onRecord: false, items: [], mustHaveOpen: 0, advisoryOpen: 0, ready: false }, values: {}, engine: { ...envelope.engine, spv: { ...envelope.engine.spv, jurisdiction: "canadian_lp", currency: "CAD" } } }) : undefined);
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} documents={documents} />);
    expect((await screen.findByTestId("spv-config-ca-warning")).textContent).toMatch(/cannot be released/);
  });

  it("not applicable: needs a reason and PATCHes source=na; a must-have refusal from the server is shown", async () => {
    sponsorRoute((m, u) => { if (m === "PATCH" && u.endsWith("/checklist/fee_book")) refuse(422, "NA_NOT_ALLOWED_MUST_HAVE"); return undefined; });
    wrap(<SpvConfigPanel spvId="spv_1" canWrite={true} documents={documents} />);
    await screen.findByTestId("spv-config-panel");
    fireEvent.click(screen.getByTestId("spv-checklist-na-fee_book"));
    const form = await screen.findByTestId("spv-checklist-na-form-fee_book");
    const btn = within(form).getByRole("button", { name: /Mark not needed/ }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.change(form.querySelector("input")!, { target: { value: "Fees are in the LPA" } });
    fireEvent.click(btn);
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH" && c.url === "/api/partner/me/spv/spv_1/documents/checklist/fee_book" && (c.body as { source: string; naReason: string }).source === "na")).toBe(true));
    expect((await screen.findByTestId("spv-config-checklist-error")).textContent).toMatch(/must-have/);
  });
});

describe("B · Admin expander (read-only)", () => {
  function adminRoute(body: () => Response) {
    apiRequestMock.mockImplementation(async (method: string, url: string) => { calls.push({ method, url }); if (url === "/api/admin/consortium-spv/spv_1/config") return body(); return jsonResponse({}, 404); });
  }
  it("on record: version, fee lines, checklist summary and readiness, no write control", async () => {
    adminRoute(() => jsonResponse({ version, versions: envelope.versions, feeLines: envelope.feeLines, checklist: envelope.checklist, readiness: envelope.readiness, draft: null }));
    wrap(<AdminSpvConfigExpander spvId="spv_1" />);
    fireEvent.click(screen.getByTestId("admin-spv-config-toggle-spv_1"));
    const body = await screen.findByTestId("admin-spv-config-body-spv_1");
    expect(body.textContent).toMatch(/Version 2/); expect(body.textContent).toMatch(/Management fee/); expect(body.textContent).toMatch(/2 versions kept/);
    expect(body.querySelectorAll("input, select, textarea").length).toBe(0);
  });
  it("CONFIG_NOT_ON_RECORD, SPV_WIZARD_DISABLED and a 500 are each said in plain words", async () => {
    for (const [status, code, re] of [[404, "CONFIG_NOT_ON_RECORD", /Not on record/], [404, "SPV_WIZARD_DISABLED", /switched off/], [500, "INTERNAL", /could not be read/]] as const) {
      cleanup();
      adminRoute(() => refuse(status, code));
      wrap(<AdminSpvConfigExpander spvId="spv_1" />);
      fireEvent.click(screen.getByTestId("admin-spv-config-toggle-spv_1"));
      expect((await screen.findByTestId("admin-spv-config-state-spv_1")).textContent).toMatch(re);
    }
  });
});

describe("C · Investor card (committed LP)", () => {
  const summary = { dealLabel: "Pooled vehicle", modeLabel: "open", structureLabel: "Delaware LP", jurisdictionLabel: "Delaware", currency: "USD", targetMinor: 100_000_000, minCheckMinor: 2_500_000, capMinor: null, feeLines: [{ code: "mgmt_fee", label: "Management fee", basis: "pct_of_commitments", amountText: "2.00 % of commitments each year" }], carryText: "10% profit share (counted across the whole vehicle)", prefText: "8% preferred return", allocationText: null, policies: { transfers: "consent_rofr", sideLetters: "none", reporting: "quarterly", inKind: "no" }, dealRisks: ["You could lose your whole investment."], recordedAt: "2026-11-01T10:00:00Z" };
  function lpRoute(body: () => Response) {
    apiRequestMock.mockImplementation(async (method: string, url: string) => { calls.push({ method, url }); if (url === "/api/me/spv/spv_1/config-summary") return body(); return jsonResponse({}, 404); });
  }
  it("renders the summary with catalogue-keyed policy labels and the governing-documents note", async () => {
    lpRoute(() => jsonResponse({ summary }));
    wrap(<VehicleTermsSummaryCard spvId="spv_1" />);
    const card = await screen.findByTestId("vehicle-terms-summary");
    expect(screen.getByTestId("vts-deal").textContent).toBe("Pooled vehicle · Delaware LP · Delaware");
    expect(screen.getByTestId("vts-target").textContent).toMatch(/1,000,000\.00/);
    expect(screen.getByTestId("vts-carry").textContent).toMatch(/10% profit share/);
    expect(screen.getByTestId("vts-mode").textContent).toMatch(/Open mandate/); // engine key → plain words, never the raw key
    expect(card.textContent).toMatch(/other investors get first refusal/); expect(card.textContent).toMatch(/Quarterly updates/); expect(card.textContent).toMatch(/Cash distributions only/);
    expect(screen.getByTestId("vts-fees").textContent).toMatch(/Management fee/);
    expect(screen.getByTestId("vts-risks").textContent).toMatch(/lose your whole investment/);
    expect(card.textContent).toMatch(/signed documents govern/);
  });
  it("CONFIG_NOT_ON_RECORD is stated; SPV_WIZARD_DISABLED is said quietly; another failure is said without inventing terms", async () => {
    lpRoute(() => refuse(404, "CONFIG_NOT_ON_RECORD"));
    wrap(<VehicleTermsSummaryCard spvId="spv_1" />);
    expect((await screen.findByTestId("vehicle-terms-summary-absent")).textContent).toMatch(/set up before/);
    cleanup();
    lpRoute(() => refuse(404, "SPV_WIZARD_DISABLED"));
    wrap(<VehicleTermsSummaryCard spvId="spv_1" />);
    expect((await screen.findByTestId("vehicle-terms-summary-disabled")).textContent).toMatch(/switched off/); // said, not silent (Grok W3 P2)
    expect(screen.queryByTestId("vts-deal")).toBeNull();
    cleanup();
    lpRoute(() => refuse(503, "ENTITLEMENT_UNAVAILABLE"));
    wrap(<VehicleTermsSummaryCard spvId="spv_1" />);
    expect((await screen.findByTestId("vehicle-terms-summary-absent")).textContent).toMatch(/could not be read/);
    cleanup();
    lpRoute(() => refuse(404, "SPV_NOT_FOUND")); // not a committed LP: the summary is for LPs only — nothing rendered, nothing "could not be read"
    const { container } = wrap(<VehicleTermsSummaryCard spvId="spv_1" />);
    await new Promise((r) => setTimeout(r, 300));
    expect(container.querySelector("[data-testid^='vehicle-terms-summary']")).toBeNull();
  });
});

describe("D · source pins", () => {
  it("Configuration is the last SPV tab key, in the vehicle group, appended after the legend; the LP card is mounted on VehicleInterestView", () => {
    const tabs = SRC("components/partner/SpvDetailTabs.tsx");
    const block = tabs.slice(tabs.indexOf("export const SPV_TAB_KEYS"), tabs.indexOf("];", tabs.indexOf("export const SPV_TAB_KEYS")));
    const keys = Array.from(block.matchAll(/^\s*"([a-z0-9]+)",/gm)).map((m) => m[1]);
    expect(keys.length).toBe(18);
    expect(keys[keys.length - 2]).toBe("managed");
    expect(keys[keys.length - 1]).toBe("config");
    expect(tabs).toMatch(/data-testid="spv-tab-config"[^>]*data-spv-tab-group="vehicle"/);
    expect(tabs.indexOf('data-testid="spv-tab-config"')).toBeGreaterThan(tabs.indexOf('data-testid="spv-tab-group-legend"'));
    expect(tabs).toMatch(/<SpvConfigPanel spvId=\{spvId\} canWrite=\{canWrite\} canUploadFiles=\{canReleaseToLps === true\} onChanged=\{onChanged\} documents=\{documents/);
    const view = SRC("components/investor/VehicleInterestView.tsx");
    expect(view).toContain("<VehicleTermsSummaryCard spvId={spvId} />");
    expect(view.indexOf("<VehicleTermsSummaryCard")).toBeLessThan(view.indexOf("<FellowLpsCard"));
    const detail = SRC("pages/admin/PartnerDetail.tsx");
    expect(detail).toContain("<AdminSpvConfigExpander spvId=");
    const css = SRC("styles/wave-e-partner-colour.css");
    expect(css).toMatch(/SPVW2777[\s\S]*\[data-spv-tab-group="lifecycle"\] \{\s*order: 1;/);
  });
});
