/**
 * MSPV Wave 1 fix round (O6) · render readiness by document kind after a
 * package import. A kind whose required values have no source is listed as not
 * issuable until those values exist; a kind whose required values all have a
 * source is listed as ready; an unreadable catalogue is said, never read as
 * ready. The sentences are distinctive substituted guidance text.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";

const TEXT: Record<string, string> = {
  "admin.templates.readiness.heading": "ZQ readiness heading",
  "admin.templates.readiness.what": "ZQ importable is not issuable",
  "admin.templates.readiness.ready": "ZQ ready",
  "admin.templates.readiness.not_issuable": "ZQ not issuable until {values} exist",
  "admin.templates.readiness.unavailable": "ZQ readiness unreadable",
};
vi.mock("@/lib/guidance", () => ({
  GuidanceText: ({ k, vars }: { k: string; vars?: Record<string, string> }) => (
    <>{(TEXT[k] ?? k).replace(/\{(\w+)\}/g, (_m, name) => String(vars?.[name] ?? ""))}</>
  ),
  useGuidance: () => ({ status: "ready", records: {} }),
  guidanceBody: () => "",
}));
vi.mock("@/lib/queryClient", () => ({ apiRequest: vi.fn(), ApiError: class extends Error {} }));
vi.mock("@/components/DisclosureNotice", () => ({ DisclosureNotice: () => null }));

import { TemplateReadinessSection } from "../TemplateReadinessSection";
import { readinessByKind } from "../templatesReadiness";
import type { KindRow, TemplateRow } from "../TemplatesShared";

function row(id: string, kind: string, placeholders: Array<{ key: string; required: boolean }>, counselBlanks: Array<{ key: string; label: string }> = []): TemplateRow {
  return {
    id, template_key: `zq.${id}`, title: `Zq ${id}`, document_kind: kind, jurisdiction_code: "canadian_lp", legal_form: "Ontario LP", version: 1,
    status: "draft", storage_key: "k", file_sha256: "a".repeat(64), manifest_json: JSON.stringify({ counsel_blanks: counselBlanks }),
    placeholders_json: JSON.stringify(placeholders), review_record_json: null, effective_from: null, supersedes_version: null, changelog: null,
    created_at: "2026-11-06", created_by: "admin", approved_at: null, approved_by: null,
  };
}
const kind = (code: string, label: string): KindRow => ({ code, label, party_scope: "vehicle", founder_downloadable: false, checklist_row: null, closing_item: null, added_at: "2026-11-06", added_by: "admin" });
const KINDS = [kind("zq_lpa", "Zq limited partnership agreement"), kind("zq_sub", "Zq subscription agreement")];
const CATALOGUE = [
  { key: "vehicle.name", state: "sourced" },
  { key: "vehicle.registered_office", state: "declared_unsourced" },
  { key: "vehicle.gp_name", state: "declared_unsourced" },
];

afterEach(cleanup);

describe("readinessByKind", () => {
  it("lists a required unsourced value, ignores optional ones, and reads counsel blanks as unsourced", () => {
    const rows = [
      row("a", "zq_lpa", [{ key: "vehicle.name", required: true }, { key: "vehicle.registered_office", required: true }, { key: "vehicle.gp_name", required: false }]),
      row("b", "zq_lpa", [{ key: "counsel.zq_clause", required: true }], [{ key: "counsel.zq_clause", label: "Zq clause" }]),
      row("c", "zq_sub", [{ key: "vehicle.name", required: true }]),
    ];
    const result = readinessByKind(rows, KINDS, CATALOGUE);
    expect(result.map((k) => [k.kind, k.label, k.ready, k.unsourced])).toEqual([
      ["zq_lpa", "Zq limited partnership agreement", false, ["vehicle.registered_office", "counsel.zq_clause"]],
      ["zq_sub", "Zq subscription agreement", true, []],
    ]);
  });
});

describe("TemplateReadinessSection", () => {
  it("says not issuable with the values for a kind with unsourced required values, and ready for the other", () => {
    const rows = [row("a", "zq_lpa", [{ key: "vehicle.registered_office", required: true }]), row("c", "zq_sub", [{ key: "vehicle.name", required: true }])];
    render(<TemplateReadinessSection rows={rows} kinds={KINDS} catalogue={CATALOGUE} loading={false} />);
    expect(screen.getByText("ZQ readiness heading")).toBeTruthy();
    expect(screen.getByText("ZQ importable is not issuable")).toBeTruthy();
    const lpa = screen.getByTestId("readiness-zq_lpa");
    expect(lpa.getAttribute("data-ready")).toBe("false");
    expect(lpa.textContent).toBe("Zq limited partnership agreement: ZQ not issuable until vehicle.registered_office exist");
    const sub = screen.getByTestId("readiness-zq_sub");
    expect(sub.getAttribute("data-ready")).toBe("true");
    expect(within(sub).getByText(/ZQ ready/)).toBeTruthy();
  });

  it("says the catalogue could not be read instead of showing any kind as ready", () => {
    render(<TemplateReadinessSection rows={[row("c", "zq_sub", [])]} kinds={KINDS} catalogue={null} loading={false} />);
    expect(screen.getByTestId("readiness-unavailable").textContent).toBe("ZQ readiness unreadable");
    expect(screen.queryByTestId("readiness-zq_sub")).toBeNull();
  });
});
