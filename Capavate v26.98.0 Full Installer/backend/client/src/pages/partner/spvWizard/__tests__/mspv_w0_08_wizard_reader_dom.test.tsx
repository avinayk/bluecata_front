/**
 * MSPV W0-08 phase 2 · the wizard renders its copy from the guidance records.
 *
 * With the read answered from the version-1 seed, each field's help, option
 * labels, option descriptions and static value appear on screen exactly as the
 * catalogue states them; the side-panel glossary shows every term and
 * definition. When the read fails, the help shows the unavailable line and
 * none of the source text.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WIZARD_DEFAULTS, fieldsFor, makeCtx, type WizardField, type WizardValues } from "@shared/spvWizardCatalogue";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@shared/guidanceKeys";
import { isGuidanceRead, seedGuidanceResponse } from "@/lib/__tests__/_guidanceSeedFixture";
import { FieldRenderer } from "../FieldRenderer";
import { SidePanel } from "../SidePanel";
import { SPV_WIZARD_GLOSSARY } from "../spvWizardCopy";

const read = vi.hoisted(() => ({ fail: false }));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (_m: string, url: string) => {
      if (isGuidanceRead(url) && !read.fail) return seedGuidanceResponse(url);
      throw new Error("503: unavailable");
    },
  };
});

afterEach(() => { cleanup(); read.fail = false; });

const mount = (ui: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const LEAD = { what: "What it is:", why: "Why it matters:", typical: "What most people choose:", next: "What happens next:" } as const;

/** The help lines, option texts and plain static value the catalogue states for a field. */
function expectedLines(f: WizardField): string[] {
  const out: string[] = [];
  /* a static field shows its value without the help box, as it always has */
  if (f.type !== "static") for (const p of ["what", "why", "typical", "next"] as const) if (f.help?.[p]) out.push(`${LEAD[p]} ${f.help[p]}`);
  if (f.type === "radio" || f.type === "select") for (const [, label, desc] of f.options ?? []) { out.push(label); if (desc && f.type === "radio") out.push(desc); }
  if (f.type === "static" && typeof f.value === "string" && f.value && !f.value.includes("<")) out.push(f.value);
  return out;
}

const SCENARIOS: WizardValues[] = [
  { ...WIZARD_DEFAULTS, jur: "delaware", us_exempt: "506b", deal: "one" },
  { ...WIZARD_DEFAULTS, jur: "canadian_lp", deal: "pooled" },
  { ...WIZARD_DEFAULTS, jur: "", deal: "series" },
];

describe("W0-08 · the wizard fields render from the records", () => {
  it("every field's help, options and static value appear as the catalogue states them", async () => {
    let fields = 0;
    for (const v of SCENARIOS) {
      const ctx = makeCtx(v);
      for (let step = 1; step <= 10; step++) for (const f of fieldsFor(step, v, ctx)) {
        const want = expectedLines(f);
        if (want.length === 0) continue;
        fields++;
        const { container, unmount } = mount(<FieldRenderer field={f} values={v} ctx={ctx} currency="USD" onChange={() => {}} step={step} />);
        await waitFor(() => expect(container.textContent).toContain(want[0]));
        const text = container.textContent ?? "";
        for (const line of want) expect(text, `${f.k} step ${step}`).toContain(line);
        expect(text).not.toContain(GUIDANCE_UNAVAILABLE_TEXT);
        unmount();
      }
    }
    expect(fields).toBeGreaterThan(150);
  }, 120_000);

  it("when the read fails the help shows the unavailable line and none of the source text", async () => {
    read.fail = true;
    const v = { ...WIZARD_DEFAULTS, jur: "delaware" };
    const ctx = makeCtx(v);
    const f = fieldsFor(1, v, ctx).find((x) => x.k === "deal")!;
    const { container } = mount(<FieldRenderer field={f} values={v} ctx={ctx} currency="USD" onChange={() => {}} step={1} />);
    await waitFor(() => expect(container.textContent).toContain(GUIDANCE_UNAVAILABLE_TEXT));
    const text = container.textContent ?? "";
    expect(text).not.toContain(f.help!.what!);
    for (const [, label] of f.options ?? []) expect(text).not.toContain(label);
  });

  it("the side-panel glossary shows every term and definition", async () => {
    const v = { ...WIZARD_DEFAULTS, jur: "delaware" };
    const { container } = mount(<SidePanel evaluation={null} values={v} ctx={makeCtx(v)} currency="USD" stepIndex={1} fieldLabels={{}} />);
    const list = () => container.querySelector('[data-testid="wizard-glossary"] dl');
    const [firstTerm, firstDef] = Object.entries(SPV_WIZARD_GLOSSARY)[0];
    await waitFor(() => expect(list()?.textContent).toContain(firstDef));
    const rows = Array.from(list()!.querySelectorAll("div"));
    expect(rows.length).toBe(Object.keys(SPV_WIZARD_GLOSSARY).length);
    Object.entries(SPV_WIZARD_GLOSSARY).forEach(([term, def], i) => {
      expect(rows[i].querySelector("dt")?.textContent).toBe(term);
      expect(rows[i].querySelector("dd")?.textContent).toBe(def);
    });
    expect(firstTerm).toBeTruthy();
  });
});
