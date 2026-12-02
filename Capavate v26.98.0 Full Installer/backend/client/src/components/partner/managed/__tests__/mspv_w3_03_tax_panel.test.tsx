/**
 * MSPV Wave 3 · W3-03 (G1) · the Tax panel and the administrator Tax packages page: server states only, guidance
 * labels, produce and review controls only with the tax export capability, the regenerate notice on draft inputs,
 * supersession of the reviewed export, the director and on-behalf acknowledgements, and the refusal sentence the
 * server names.
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const api = vi.hoisted(() => ({ calls: [] as Array<{ method: string; url: string; body: any }>, routes: {} as Record<string, unknown> }));
vi.mock("@/lib/queryClient", async (original) => ({ ...await original<any>(), apiRequest: async (method: string, url: string, body?: unknown) => {
  api.calls.push({ method, url, body });
  const result = api.routes[`${method} ${url}`];
  if (result === undefined) throw new Error(`Unrouted fixture ${method} ${url}`);
  if (result instanceof Error) throw result;
  return { json: async () => result };
} }));
vi.mock("@/lib/guidance", () => ({
  GuidanceText: ({ k, vars }: { k: string; vars?: Record<string, unknown> }) => (vars ? `${k}: ${JSON.stringify(vars)}` : k),
  useGuidance: (keys: string[]) => ({ status: "ready", records: Object.fromEntries(keys.map((k) => [k, { body: k, title: k }])), missing: [] }),
  guidanceBody: (_: unknown, key: string) => key, interpolate: (body: string) => body, GUIDANCE_UNAVAILABLE_TEXT: "guidance.unavailable",
}));
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
  PageBody: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
import { ApiError } from "@/lib/queryClient";
import TaxPanel from "../TaxPanel";
import AdminTaxPackages from "@/pages/admin/TaxPackages";

afterEach(() => { cleanup(); api.calls.length = 0; api.routes = {}; });
const base = "/api/partner/me/spv/spv_fixture";
function mount(node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}
const exportRow = (id: string, over: Record<string, unknown> = {}) => ({
  id, kind: "t2_data", fiscalYear: 2026, currency: "CAD", status: "draft", mappingState: "reviewed", manifestState: "reviewed",
  mappingVersionKey: "ontario_corporation:platform:1", fileSha256: "a".repeat(64), cpaReference: null, reviewerName: null, reviewedAt: null,
  supersededById: null, createdAt: "2026-11-01T00:00:00.000Z", preparerIdentity: { mode: "sponsor_partner", firmName: "Sponsor Firm", partnerId: "p", userId: "u" }, ...over,
});
function routes(opts: { exports?: unknown[]; acks?: unknown[]; viewer?: string | null; manifestStatus?: string } = {}) {
  api.routes[`GET ${base}/tax-exports`] = {
    ok: true, legalForm: "ontario_corporation", fiscalYears: [2026, 2025], kinds: ["t2_data", "t183corp_data", "ledger_statement"],
    manifest: { id: "tpm_1", version: 1, status: opts.manifestStatus ?? "reviewed", outputs: [
      { kind: "t2_data", applicable: true, reason: null, inputs: [] }, { kind: "t183corp_data", applicable: true, reason: null, inputs: [] },
      { kind: "ledger_statement", applicable: true, reason: null, inputs: [] }, { kind: "refundable_tax_continuity", applicable: "manual", reason: "By hand", inputs: [] },
    ] },
    mapping: { mappingVersionKey: "ontario_corporation:platform:1", mappingState: "reviewed" },
    exports: opts.exports ?? [], acknowledgements: opts.acks ?? [],
    directors: [{ officerId: "vof_dana", personName: "Dana Director" }], viewerDirectorOfficerId: opts.viewer ?? null,
  };
}

describe("W3-03 Tax panel", () => {
  it("shows the server states and no produce or review control without the tax export capability", async () => {
    routes({ exports: [exportRow("tex_draft")], manifestStatus: "draft" });
    mount(<TaxPanel spvId="spv_fixture" canWrite can={(cap) => cap !== "tax_exports"} />);
    expect(await screen.findByTestId("tax-export-tex_draft")).toBeTruthy();
    expect(screen.getByTestId("tax-manifest-state").textContent).toContain("tax.ui.state.draft");
    expect(screen.getByText("tax.package.manifest_not_approved")).toBeTruthy();
    expect(screen.getByTestId("tax-mapping-state").textContent).toContain("tax.ui.state.reviewed");
    expect(screen.getByTestId("tax-not-reviewed-tex_draft")).toBeTruthy();
    expect(screen.getByTestId("tax-export-tex_draft").textContent).toContain("Sponsor Firm");
    expect(screen.queryByTestId("tax-produce")).toBeNull();
    expect(screen.queryByTestId("tax-review-form-tex_draft")).toBeNull();
    expect((screen.getByTestId("tax-download-tex_draft") as HTMLAnchorElement).getAttribute("href")).toBe(`${base}/tax-exports/tex_draft/download`);
    expect(api.calls.every((c) => c.method === "GET")).toBe(true);
  });

  it("produces only the applicable kinds for the chosen year and shows the refusal sentence the server names", async () => {
    routes();
    api.routes[`POST ${base}/tax-exports`] = new ApiError(409, "Mapping not approved", "GIFI_MAPPING_NOT_APPROVED",
      { ok: false, code: "GIFI_MAPPING_NOT_APPROVED", guidanceKey: "tax.gifi.not_approved" });
    mount(<TaxPanel spvId="spv_fixture" canWrite={false} can={(cap) => cap === "tax_exports"} />);
    expect(await screen.findByTestId("tax-produce-t2_data")).toBeTruthy();
    expect(screen.queryByTestId("tax-produce-refundable_tax_continuity")).toBeNull();
    fireEvent.change(screen.getByTestId("tax-year"), { target: { value: "2025" } });
    fireEvent.click(screen.getByTestId("tax-produce-t2_data"));
    expect((await screen.findByTestId("tax-refusal")).textContent).toBe("tax.gifi.not_approved");
    expect(api.calls.find((c) => c.method === "POST")!.body).toEqual({ kind: "t2_data", fiscalYear: 2025 });
  });

  it("asks for regeneration on draft inputs and supersedes the reviewed export with a reason", async () => {
    routes({ exports: [
      exportRow("tex_frozen", { mappingState: "draft", createdAt: "2026-10-01T00:00:00.000Z" }),
      exportRow("tex_old", { status: "reviewed", cpaReference: "CPA-1", reviewerName: "A. Reviewer", reviewedAt: "2026-10-02", createdAt: "2026-10-02T00:00:00.000Z" }),
      exportRow("tex_new"),
    ] });
    api.routes[`POST ${base}/tax-exports/tex_new/record-review`] = { ok: true };
    mount(<TaxPanel spvId="spv_fixture" canWrite />);
    expect(await screen.findByTestId("tax-regenerate-tex_frozen")).toBeTruthy();
    expect(screen.queryByTestId("tax-review-form-tex_frozen")).toBeNull();
    expect(screen.getByTestId("tax-reviewed-tex_old").textContent).toContain("CPA-1");
    fireEvent.change(screen.getByLabelText("tax.ui.cpa_reference", { selector: "#tax-cpa-tex_new" }), { target: { value: "CPA-2" } });
    fireEvent.change(document.getElementById("tax-reviewer-tex_new")!, { target: { value: "B. Reviewer" } });
    fireEvent.change(document.getElementById("tax-date-tex_new")!, { target: { value: "2026-11-02" } });
    fireEvent.change(document.getElementById("tax-supersede-tex_new")!, { target: { value: "Corrected" } });
    fireEvent.click(screen.getByTestId("tax-review-tex_new"));
    await waitFor(() => expect(api.calls.some((c) => c.url.endsWith("/tex_new/record-review"))).toBe(true));
    expect(api.calls.find((c) => c.url.endsWith("/tex_new/record-review"))!.body).toEqual({
      cpaReference: "CPA-2", reviewerName: "B. Reviewer", reviewedAt: "2026-11-02", reviewNote: "", supersedesId: "tex_old", supersedeReason: "Corrected",
    });
  });

  it("lists acknowledgements, lets the director acknowledge and records one on behalf with evidence", async () => {
    routes({
      exports: [exportRow("tex_t183", { kind: "t183corp_data", status: "reviewed", cpaReference: "CPA-3", reviewerName: "R", reviewedAt: "2026-11-01" })],
      acks: [{ id: "tea_1", taxExportId: "tex_t183", kind: "recorded_on_behalf", officerId: "vof_dana", evidenceRef: "signed.pdf", acknowledgedAt: "2026-11-03T00:00:00.000Z", acknowledgedBy: "u", wordingVersion: "1" }],
      viewer: "vof_dana",
    });
    api.routes[`POST ${base}/tax-exports/tex_t183/acknowledge`] = { ok: true };
    api.routes[`POST ${base}/tax-exports/tex_t183/acknowledge-on-behalf`] = { ok: true };
    mount(<TaxPanel spvId="spv_fixture" canWrite />);
    expect((await screen.findByTestId("tax-ack-tea_1")).textContent).toContain("Dana Director");
    expect(screen.getByTestId("tax-ack-tea_1").textContent).toContain("tax.t183.acknowledged_on_behalf");
    fireEvent.click(screen.getByTestId("tax-acknowledge-tex_t183"));
    await waitFor(() => expect(api.calls.some((c) => c.url.endsWith("/tex_t183/acknowledge"))).toBe(true));
    fireEvent.change(document.getElementById("tax-evidence-tex_t183")!, { target: { value: "minutes.pdf" } });
    fireEvent.click(screen.getByTestId("tax-record-on-behalf-tex_t183"));
    await waitFor(() => expect(api.calls.some((c) => c.url.endsWith("/acknowledge-on-behalf"))).toBe(true));
    expect(api.calls.find((c) => c.url.endsWith("/acknowledge-on-behalf"))!.body).toEqual({ officerId: "vof_dana", evidenceRef: "minutes.pdf" });
  });

  it("hides the director button from a viewer who is not a director", async () => {
    routes({ exports: [exportRow("tex_t183", { kind: "t183corp_data" })] });
    mount(<TaxPanel spvId="spv_fixture" canWrite={false} />);
    expect(await screen.findByTestId("tax-acks-tex_t183")).toBeTruthy();
    expect(screen.getByText("tax.t183.unsigned")).toBeTruthy();
    expect(screen.queryByTestId("tax-acknowledge-tex_t183")).toBeNull();
    expect(screen.queryByTestId("tax-on-behalf-tex_t183")).toBeNull();
  });
});

describe("W3-03 Tax packages page", () => {
  const LIST = "/api/admin/mspv/tax-package-manifests";
  function adminRoutes() {
    api.routes[`GET ${LIST}`] = {
      ok: true,
      manifests: [
        { id: "tpm_d", legalForm: "ontario_corporation", version: 1, status: "draft", outputs: [{ kind: "gifi_schedule_141", applicable: "manual", reason: "Notes checklist by hand" }], cpaReference: null, reviewerName: null, reviewedAt: null },
        { id: "tpm_r", legalForm: "ontario_lp", version: 1, status: "reviewed", outputs: [], cpaReference: "CPA-LP", reviewerName: "R", reviewedAt: "2026-10-01" },
      ],
      platformMappings: [{ id: "gm_1", legalForm: "ontario_corporation", version: 1, sourceKind: "funds_receipt", sourceSelector: "all", gifiCode: "3500", sign: 1, status: "draft", cpaReference: null }],
    };
  }

  it("lists manifests and mapping rows with a review form for drafts only", async () => {
    adminRoutes();
    mount(<AdminTaxPackages />);
    expect(await screen.findByTestId("tax-manifest-tpm_d")).toBeTruthy();
    expect(screen.getByTestId("tax-manifest-tpm_d").textContent).toContain("tax.ui.output_manual");
    expect(screen.getByTestId("review-form-manifest-tpm_d")).toBeTruthy();
    expect(screen.queryByTestId("review-form-manifest-tpm_r")).toBeNull();
    expect(screen.getByTestId("tax-manifest-tpm_r").textContent).toContain("CPA-LP");
    expect(screen.getByTestId("tax-mapping-gm_1").textContent).toContain('"code":"3500"');
    expect(screen.getByTestId("review-form-mapping-gm_1")).toBeTruthy();
  });

  it("records a mapping review and shows the refusal sentence the server names", async () => {
    adminRoutes();
    api.routes["POST /api/admin/mspv/gifi-mapping/gm_1/record-review"] = new ApiError(400, "Reference required", "TAX_REVIEW_REFERENCE_REQUIRED",
      { ok: false, code: "TAX_REVIEW_REFERENCE_REQUIRED", guidanceKey: "tax.refusal.tax_review_reference_required" });
    mount(<AdminTaxPackages />);
    fireEvent.change(await screen.findByLabelText("tax.ui.reviewer_name", { selector: "#mapping-gm_1-reviewer" }), { target: { value: "A. Reviewer" } });
    fireEvent.click(screen.getByTestId("review-mapping-gm_1"));
    expect((await screen.findByTestId("tax-packages-refusal")).textContent).toBe("tax.refusal.tax_review_reference_required");
    expect(api.calls.find((c) => c.method === "POST")!.body).toEqual({ cpaReference: "", reviewerName: "A. Reviewer", reviewedAt: "" });
  });
});
