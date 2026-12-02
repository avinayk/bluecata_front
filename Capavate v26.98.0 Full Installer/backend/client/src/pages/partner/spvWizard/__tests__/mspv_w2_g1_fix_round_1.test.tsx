/**
 * MSPV Wave 2 fix round 1, G1.
 *
 * C-02: the round minimum reference is stored in minor units of the round's currency. The wizard question takes and
 * shows the amount in that currency (from the prefill provenance entry), and the review shows it formatted, also
 * when the vehicle's own currency differs.
 *
 * C-03: the prefill panel and the holdings card read their sentences from guidance records. With the read answered
 * from the seed item files each sentence is the record's body; when the read fails, the standing unavailable
 * sentence is shown and none of the former literal sentences appear.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WIZARD_DEFAULTS, WIZARD_STEPS, fieldsFor, makeCtx, type WizardValues } from "@shared/spvWizardCatalogue";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@shared/guidanceKeys";
import { isGuidanceRead, seedGuidanceRecord, seedGuidanceResponse } from "@/lib/__tests__/_guidanceSeedFixture";

const api = vi.hoisted(() => ({ guidanceFails: false, answers: {} as Record<string, unknown> }));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (_m: string, url: string) => {
      if (isGuidanceRead(url)) {
        if (api.guidanceFails) throw new Error("503: unavailable");
        return seedGuidanceResponse(url);
      }
      const body = Object.entries(api.answers).find(([prefix]) => url.startsWith(prefix))?.[1];
      if (body === undefined) throw new Error(`404: ${url}`);
      return { ok: true, status: 200, json: async () => body } as unknown as Response;
    },
  };
});
import { FieldRenderer } from "../FieldRenderer";
import { ReviewStep } from "../ReviewStep";
import { PrefillPanel, PrefillProvenance } from "../PrefillPanel";
import { ManualHoldingsCard } from "@/components/partner/managed/ManualHoldingsCard";

afterEach(() => { cleanup(); api.guidanceFails = false; api.answers = {}; });

const mount = (ui: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const body = (k: string) => {
  const r = seedGuidanceRecord(k);
  if (!r) throw new Error(`no seed record ${k}`);
  return r.body;
};

/* A USD vehicle whose round prefill came from a CAD round with a minimum of CAD 100 (10000 cents). */
const cadValues = (minor: string): WizardValues => ({
  ...WIZARD_DEFAULTS, ccy: "USD", ccy_confirmed: "yes", deal: "one", company: "co_cad",
  reference_minimum_minor: minor,
  prefill: { roundId: "rnd_cad", readAt: "2026-11-05T12:00:00Z", source: "founder_round", fields: [{ key: "reference_minimum_minor", value: "10000", edited: minor !== "10000", currency: "CAD" }] },
});
function referenceField(v: WizardValues) {
  const ctx = makeCtx(v);
  for (const s of WIZARD_STEPS) {
    const f = fieldsFor(s.index, v, ctx).find((x) => x.k === "reference_minimum_minor");
    if (f) return { f, ctx, step: s.index };
  }
  throw new Error("reference_minimum_minor is not offered");
}

describe("C-02: the round minimum is entered and shown in the round's currency", () => {
  it("a CAD 100 minimum shows as 100 CAD in the question, not 10000 and not in the vehicle's USD; an edit to 250 stores 25000", async () => {
    const v = cadValues("10000");
    const { f, ctx, step } = referenceField(v);
    expect(f.type).toBe("money");
    const onChange = vi.fn();
    mount(<FieldRenderer field={f} values={v} ctx={ctx} currency="USD" onChange={onChange} step={step} />);
    const input = screen.getByTestId("money-reference_minimum_minor") as HTMLInputElement;
    expect(input.value).toMatch(/^100(\.00)?$/);
    expect(input.value).not.toBe("10000");
    expect(screen.getByTestId("field-reference_minimum_minor").textContent).toContain("CAD");
    expect(screen.getByTestId("field-reference_minimum_minor").textContent).not.toContain("USD");
    fireEvent.change(input, { target: { value: "250" } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith({ reference_minimum_minor: "25000" });
  });

  it("an amount finer than the currency allows is refused in the question and nothing is stored", () => {
    const v = cadValues("10000");
    const { f, ctx, step } = referenceField(v);
    const onChange = vi.fn();
    mount(<FieldRenderer field={f} values={v} ctx={ctx} currency="USD" onChange={onChange} step={step} />);
    const input = screen.getByTestId("money-reference_minimum_minor");
    fireEvent.change(input, { target: { value: "250.005" } });
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("the review shows the stored 25000 as 250.00 CAD on a USD vehicle", () => {
    const v = cadValues("25000");
    const { ctx } = referenceField(v);
    mount(<ReviewStep values={v} ctx={ctx} currency="USD" evaluation={null} onChange={() => undefined} onGoToStep={() => undefined} disabled attestationText={null} />);
    const row = Array.from(document.querySelectorAll("dl > div")).find((d) => d.textContent?.includes("Round minimum investment (reference)"));
    expect(row?.querySelector("dd")?.textContent).toBe("250.00 CAD");
  });
});

describe("C-03: the prefill panel and the holdings card read their sentences from guidance", () => {
  const block = { roundId: "rnd_1", readAt: "2026-11-05T12:00:00Z", source: "founder_round", fields: [{ key: "round", value: "Series A", edited: true }] };

  it("the provenance date line, the changed mark, the no-round line and the change hint are the seeded records", async () => {
    api.answers = { "/api/partner/me/spv-wizard/prefill-sources": { sources: [] } };
    mount(<PrefillPanel companyId="co_1" disabled={false} onApply={() => undefined} applyError={null} applying={false} prefill={block} fieldLabels={{ round: "Which round is this?" }} />);
    await waitFor(() => expect(screen.getByTestId("wizard-prefill-none").textContent).toBe(body("wizard.prefill.none")));
    await waitFor(() => expect(screen.getByTestId("wizard-prefill-source-line").textContent).toBe(
      `${body("wizard.prefill.source_date").replace("{date}", "2026-11-05")} ${body("wizard.prefill.source_line")}`,
    ));
    expect(screen.getByTestId("wizard-prefill-edited-round").textContent).toBe(`${body("wizard.prefill.edited_label")} ${body("wizard.prefill.edited")}`);
    expect(screen.getByTestId("wizard-prefill-change-hint").textContent).toBe(body("wizard.prefill.change_hint"));
  });

  it("a failed prefill shows the wizard.prefill.failed record", async () => {
    api.answers = { "/api/partner/me/spv-wizard/prefill-sources": { sources: [] } };
    mount(<PrefillPanel companyId="co_1" disabled={false} onApply={() => undefined} applyError={new Error("500: boom")} applying={false} prefill={null} fieldLabels={{}} />);
    await waitFor(() => expect(screen.getByTestId("wizard-prefill-failed").textContent).toBe(body("wizard.prefill.failed")));
  });

  it("the holdings card's two empty lines and its amount sentence are the seeded records", async () => {
    api.answers = { "/api/partner/me/spv/spv_f/manual-holdings": { holdings: [], changes: [], notes: [], vehicleHoldings: [], issuerPositions: [] } };
    mount(<ManualHoldingsCard spvId="spv_f" currency="USD" canWrite />);
    await waitFor(() => expect(screen.getByTestId("manual-holdings-none").textContent).toBe(body("holding.manual.none")));
    await waitFor(() => expect(screen.getByTestId("issuer-positions-none").textContent).toBe(body("holding.manual.issuer_none")));
    fireEvent.click(screen.getByTestId("manual-holding-add"));
    fireEvent.change(screen.getByTestId("manual-holding-amount"), { target: { value: "10.005" } });
    fireEvent.click(screen.getByTestId("manual-holding-submit-record"));
    await waitFor(() => expect(screen.getByTestId("manual-holding-refusal").textContent).toContain(body("holding.manual.amount_format")));
  });

  it("when guidance cannot be read, the standing unavailable sentence shows and none of the former literal sentences", async () => {
    api.guidanceFails = true;
    api.answers = { "/api/partner/me/spv/spv_f/manual-holdings": { holdings: [], changes: [], notes: [], vehicleHoldings: [], issuerPositions: [] } };
    mount(<ManualHoldingsCard spvId="spv_f" currency="USD" canWrite />);
    await waitFor(() => expect(screen.getByTestId("manual-holdings-none").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
    expect(screen.getByTestId("issuer-positions-none").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT);
    cleanup();
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PrefillProvenance prefill={block} fieldLabels={{}} /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByTestId("wizard-prefill-edited-round").textContent).toBe(`${GUIDANCE_UNAVAILABLE_TEXT} ${GUIDANCE_UNAVAILABLE_TEXT}`));
    expect(document.body.textContent).not.toContain("From the company's round on");
    expect(document.body.textContent).not.toContain("Changed by you.");
    cleanup();
    api.answers = { "/api/partner/me/spv-wizard/prefill-sources": { sources: [] } };
    mount(<PrefillPanel companyId="co_1" disabled={false} onApply={() => undefined} applyError={new Error("500: boom")} applying={false} prefill={block} fieldLabels={{}} />);
    await waitFor(() => expect(screen.getByTestId("wizard-prefill-failed").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
    await waitFor(() => expect(screen.getByTestId("wizard-prefill-none").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
    await waitFor(() => expect(screen.getByTestId("wizard-prefill-change-hint").textContent).toBe(GUIDANCE_UNAVAILABLE_TEXT));
  });
});
