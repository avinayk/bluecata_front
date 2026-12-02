/**
 * MSPV Wave 1 fix round (I-W1-22) · the guided pack components form on the
 * admin Jurisdictions page. There is no JSON text box; each component is a
 * labelled row; keys are chosen from the records the option route returns, and
 * the status beside a choice is read from the source record; the rows the legal
 * form needs are highlighted; the stored JSON is shown in a collapsed read-only
 * disclosure. Every sentence is distinctive substituted guidance text.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ writes: [] as { method: string; url: string; body: any }[] }));

const PROFILE = {
  code: "canadian_lp", displayName: "Canada", countryIso2: "CA", region: null, enabled: true, counselReference: "ON-2026-07",
  counselSignedAt: null, adapterKey: null,
  latestChange: { id: "jph_1", seq: 1, changedAt: "2026-11-06T10:00:00.000Z", changedBy: "usr_admin", changeReason: "walkthrough", image: { enabled: 1 } },
};
const STORED = {
  rule_set: { key: "zq_rules_old", version: 1, status: "draft" },
  attestation_types: [{ key: "zq_gone", status: "approved" }],
  document_templates: [],
  filing_rules: null,
  tax_package: null,
  distribution_sequence: null,
  adapter_key: null,
};
const DRAFT = {
  id: "jpk_0123456789abcdef01234567", legalForm: "Ontario LP", version: 1, status: "draft", counselReference: null, counselSignedAt: null,
  components: STORED,
  completeness: { required: ["rule_set", "tax_package"], missing: ["rule_set", "tax_package"], complete: false },
  approvedBy: null, approvedAt: null, retiredAt: null, retireReason: null, updatedAt: "2026-11-06T10:00:00.000Z", updatedBy: "usr_admin",
};
const OPTIONS = {
  ok: true,
  jurisdiction: "canadian_lp",
  filingRuleSets: [{ key: "frs_zq_filings", version: 1, status: "approved", title: "Zq filings", legalForm: "Ontario LP", ruleSetKey: "zq_filings" }],
  ruleSets: [
    { key: "zq_rules_old", version: 1, status: "retired", ruleCount: 2, legalForm: null },
    { key: "zq_rules_new", version: 3, status: "approved", ruleCount: 4, legalForm: null },
  ],
  attestationTypes: [
    { key: "zq_att_a", version: 1, status: "approved", title: "Zq attestation A" },
    { key: "zq_att_b", version: 1, status: "draft", title: "Zq attestation B" },
  ],
  documentTemplates: [
    { key: "zq_tpl_lpa", version: 2, status: "approved", title: "Zq LPA", documentKind: "zq_kind_lpa", legalForm: "Ontario LP" },
    { key: "zq_tpl_sub", version: 1, status: "draft", title: "Zq subscription", documentKind: "zq_kind_sub", legalForm: "Ontario LP" },
  ],
};
const GUIDANCE: Record<string, string> = {
  "jurisdiction.admin.page_description": "ZQ page description",
  "jurisdiction.admin.pack_required_line": "ZQ needs {parts} before approval.",
  "jurisdiction.admin.pack_form.intro": "ZQ intro text",
  "jurisdiction.admin.pack_form.needed_badge": "ZQ needed badge",
  "jurisdiction.admin.pack_form.status_from_source": "ZQ source status {status}",
  "jurisdiction.admin.pack_form.status_not_found": "ZQ not found, kept {status}",
  "jurisdiction.admin.pack_form.help.filing_rules": "ZQ filing rules reference a stored counsel-approved rule set",
  "jurisdiction.admin.pack_form.help.rule_set": "ZQ rule set help",
  "jurisdiction.admin.pack_form.as_stored_summary": "ZQ as stored summary",
  "jurisdiction.admin.pack_form.as_stored_help": "ZQ as stored help",
  "jurisdiction.admin.pack_form.adapter_none": "ZQ no adapter",
};

function read(url: string): unknown {
  if (url.startsWith("/api/guidance?")) {
    const keys = decodeURIComponent(new URL(url, "http://x").searchParams.get("keys") ?? "").split(",");
    const records: Record<string, unknown> = {};
    for (const k of keys) records[k] = { body: GUIDANCE[k] ?? `[${k}]`, title: null, why: null, example: null, version: 1 };
    return { ok: true, records, missing: [] };
  }
  if (url === "/api/admin/jurisdictions") return { ok: true, profiles: [PROFILE] };
  if (url.startsWith("/api/admin/jurisdictions/pack-options")) return OPTIONS;
  if (url.endsWith("/packs"))
    return { ok: true, packs: [DRAFT], legalForms: ["Limited Partnership", "Ontario LP"], requiredByForm: { "Ontario LP": ["rule_set", "tax_package"] }, defaultRequired: ["rule_set"] };
  if (url.endsWith("/history")) return { ok: true, history: [PROFILE.latestChange] };
  throw new Error(`unexpected read ${url}`);
}

vi.mock("@/lib/queryClient", async () => {
  const { QueryClient: QC } = await import("@tanstack/react-query");
  class ApiError extends Error {
    constructor(public status: number, message: string, public code: string | null, public payload: unknown) {
      super(message);
    }
  }
  const queryClient = new QC({ defaultOptions: { queries: { retry: false, queryFn: async ({ queryKey }) => read(String(queryKey[0])) } } });
  return {
    ApiError,
    queryClient,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      if (method === "GET") return { json: async () => read(url) };
      state.writes.push({ method, url, body: body as any });
      return { json: async () => ({ ok: true }) };
    },
  };
});
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title: string; description?: string }) => (
    <h1 data-testid="page-header">
      {title}
      <span data-testid="page-description">{description}</span>
    </h1>
  ),
  PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => undefined }) }));

import { queryClient } from "@/lib/queryClient";
import AdminJurisdictions from "../Jurisdictions";

async function openEditor() {
  render(
    <QueryClientProvider client={queryClient as unknown as QueryClient}>
      <AdminJurisdictions />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByTestId("button-jurisdiction-open-canadian_lp")).toBeTruthy());
  fireEvent.click(screen.getByTestId("button-jurisdiction-open-canadian_lp"));
  fireEvent.click(await screen.findByTestId(`button-jurisdiction-pack-edit-${DRAFT.id}`));
  return screen.findByTestId("pack-components-form");
}

afterEach(() => {
  cleanup();
  (queryClient as unknown as QueryClient).clear();
  state.writes = [];
});

it("has no JSON text box for the components and takes its sentences from guidance", async () => {
  const form = await openEditor();
  expect(screen.queryByTestId("input-jurisdiction-pack-components")).toBeNull();
  expect(form.querySelector("textarea")).toBeNull();
  await waitFor(() => expect(screen.getByTestId("pack-components-intro").textContent).toBe("ZQ intro text"));
  expect(screen.getByTestId("page-description").textContent).toBe("ZQ page description");
  await waitFor(() => expect(screen.getByTestId("text-jurisdiction-pack-required").textContent).toBe("ZQ needs rule set, tax package before approval."));
});

it("highlights the rows the legal form needs and no others", async () => {
  const form = await openEditor();
  for (const name of ["rule_set", "tax_package"]) {
    expect(within(form).getByTestId(`pack-part-${name}`).getAttribute("data-needed")).toBe("true");
    await waitFor(() => expect(within(form).getByTestId(`pack-part-needed-${name}`).textContent).toBe("ZQ needed badge"));
  }
  for (const name of ["attestation_types", "document_templates", "filing_rules", "distribution_sequence", "adapter_key"]) {
    expect(within(form).getByTestId(`pack-part-${name}`).getAttribute("data-needed")).toBe("false");
    expect(within(form).queryByTestId(`pack-part-needed-${name}`)).toBeNull();
  }
});

it("chooses keys from the database records and reads each status from the source record", async () => {
  const form = await openEditor();
  const select = (await within(form).findByTestId("select-pack-rule-set")) as HTMLSelectElement;
  await waitFor(() => expect(select.options.length).toBeGreaterThan(2));
  expect([...select.options].map((o) => o.value)).toEqual(["", "zq_rules_old@1", "zq_rules_new@3"]);
  expect([...select.options].find((o) => o.value === "zq_rules_old@1")!.disabled).toBe(true);
  // The stored rule set is retired in the database: shown by its source status, not the stored one.
  await waitFor(() => expect(within(form).getByTestId("status-pack-rule-set").textContent).toBe("ZQ source status Retired"));
  fireEvent.change(select, { target: { value: "zq_rules_new@3" } });
  await waitFor(() => expect(within(form).getByTestId("status-pack-rule-set").textContent).toBe("ZQ source status Approved"));
  expect(within(form).getByTestId("status-pack-attestation-zq_att_b").textContent).toBe("ZQ source status Draft");
  // Document templates are grouped by kind.
  const lpa = within(form).getByTestId("group-pack-template-zq_kind_lpa");
  expect(within(lpa).getByTestId("check-pack-template-zq_tpl_lpa-2")).toBeTruthy();
  expect(within(form).getByTestId("group-pack-template-zq_kind_sub").textContent).toContain("Zq subscription");
  // A stored choice the database no longer holds is kept and said so.
  expect(within(form).getByTestId("status-pack-attestation-zq_gone").textContent).toBe("ZQ not found, kept Approved");
});

it("has free key fields only for the components with no catalogue, with the counsel reference help", async () => {
  const form = await openEditor();
  for (const name of ["tax_package", "distribution_sequence"]) expect(within(form).getByTestId(`input-pack-${name}-key`)).toBeTruthy();
  expect(within(form).getByTestId("select-pack-filing-rule-set")).toBeTruthy();
  for (const name of ["rule_set", "attestation_types", "document_templates"]) expect(within(form).queryByTestId(`input-pack-${name}-key`)).toBeNull();
  await waitFor(() => expect(within(form).getByTestId("pack-part-help-filing_rules").textContent).toBe("ZQ filing rules reference a stored counsel-approved rule set"));
  expect(within(form).getByTestId("text-pack-adapter").textContent).toBe("ZQ no adapter");
});

it("saves the chosen components in the shape the API takes", async () => {
  const form = await openEditor();
  const select = (await within(form).findByTestId("select-pack-rule-set")) as HTMLSelectElement;
  await waitFor(() => expect(select.options.length).toBeGreaterThan(2));
  fireEvent.change(select, { target: { value: "zq_rules_new@3" } });
  fireEvent.click(within(form).getByTestId("check-pack-attestation-zq_att_a"));
  fireEvent.click(within(form).getByTestId("check-pack-attestation-zq_gone"));
  fireEvent.click(within(form).getByTestId("check-pack-template-zq_tpl_sub-1"));
  fireEvent.change(within(form).getByTestId("select-pack-filing-rule-set"), { target: { value: "frs_zq_filings" } });
  fireEvent.change(within(form).getByTestId("input-pack-tax_package-key"), { target: { value: "zq_tax" } });
  fireEvent.change(screen.getByTestId("input-jurisdiction-pack-draft-reason"), { target: { value: "zq reason" } });
  fireEvent.click(screen.getByTestId("button-jurisdiction-pack-save"));
  await waitFor(() => expect(state.writes).toHaveLength(1));
  expect(state.writes[0].method).toBe("PUT");
  expect(state.writes[0].url).toBe(`/api/admin/jurisdiction-packs/${DRAFT.id}`);
  expect(state.writes[0].body.components).toEqual({
    rule_set: { key: "zq_rules_new", version: 3, status: "approved" },
    attestation_types: [{ key: "zq_att_a", status: "approved" }],
    document_templates: [{ key: "zq_tpl_sub", version: 1, status: "draft" }],
    filing_rules: { key: "frs_zq_filings", version: 1, status: "approved" },
    tax_package: { key: "zq_tax", status: "draft" },
    distribution_sequence: null,
    adapter_key: null,
  });
});

it("shows the stored components in a collapsed disclosure that cannot be edited", async () => {
  const form = await openEditor();
  const details = within(form).getByTestId("details-pack-components-json") as HTMLDetailsElement;
  expect(details.open).toBe(false);
  await waitFor(() => expect(details.querySelector("summary")!.textContent).toBe("ZQ as stored summary"));
  const json = within(details).getByTestId("text-pack-components-json");
  expect(JSON.parse(json.textContent!)).toEqual(STORED);
  expect(json.tagName).toBe("PRE");
  expect(details.querySelector("textarea, input, select, [contenteditable]")).toBeNull();
  // Choosing something in the form does not change what is stored.
  fireEvent.change(within(form).getByTestId("input-pack-tax_package-key"), { target: { value: "zq_tax" } });
  expect(JSON.parse(within(details).getByTestId("text-pack-components-json").textContent!)).toEqual(STORED);
});

it("keeps none of the page's business sentences in the source", async () => {
  const { readFileSync } = await import("node:fs");
  const { resolve } = await import("node:path");
  const src = readFileSync(resolve(__dirname, "../Jurisdictions.tsx"), "utf8");
  for (const sentence of ["To be approved, this legal form needs", "could not be read. Reload the page", "No jurisdiction adapter is available yet", "Which jurisdictions and legal forms are open", "What a partner is told"]) {
    expect(src.includes(sentence), sentence).toBe(false);
  }
});
