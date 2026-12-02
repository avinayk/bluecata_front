import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const api = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("@/lib/queryClient", async (orig) => ({ ...(await orig<typeof import("@/lib/queryClient")>()), apiRequest: api.call }));
vi.mock("@/lib/guidance", () => ({ GuidanceText: ({ k, vars }: { k: string; vars?: Record<string, string> }) => <span data-guidance-key={k} data-guidance-vars={vars ? JSON.stringify(vars) : undefined}>{k}</span> }));
import { ApiError } from "@/lib/queryClient";
import { PrefillPanel, PrefillProvenance, prefillBlockOf } from "../PrefillPanel";

const block = {
  roundId: "rnd_1", readAt: "2026-11-05T12:00:00Z", source: "founder_round",
  fields: [
    { key: "round", value: "Series A", edited: false },
    { key: "security", value: "preferred", edited: true },
    { key: "reference_minimum_minor", value: "2500000", edited: false, currency: "USD" },
  ],
};
const labels = { round: "Which round is this?", security: "What will the vehicle buy?" };

function mount(props: Partial<Parameters<typeof PrefillPanel>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onApply = vi.fn();
  render(<QueryClientProvider client={client}><PrefillPanel companyId="co_1" disabled={false} onApply={onApply} applyError={null} applying={false} prefill={null} fieldLabels={labels} {...props} /></QueryClientProvider>);
  return onApply;
}
afterEach(() => { cleanup(); api.call.mockReset(); });

describe("W2-02 prefill from the company's round", () => {
  it("lists the company's active rounds and fills in from the one chosen", async () => {
    api.call.mockResolvedValue({ json: async () => ({ sources: [{ roundId: "rnd_1", name: "Series A", currency: "USD", updatedAt: "2026-11-01T00:00:00Z", fields: [] }] }) });
    const onApply = mount();
    fireEvent.click(await screen.findByTestId("wizard-prefill-apply-rnd_1"));
    expect(onApply).toHaveBeenCalledWith("rnd_1");
    expect(api.call).toHaveBeenCalledWith("GET", "/api/partner/me/spv-wizard/prefill-sources?companyId=co_1");
    expect(screen.getByText("Prefill from the company's round")).toBeTruthy();
  });

  it("says so when there is no active round, and shows the relationship refusal from its guidance record", async () => {
    api.call.mockResolvedValue({ json: async () => ({ sources: [] }) });
    mount();
    expect((await screen.findByTestId("wizard-prefill-none")).querySelector("[data-guidance-key]")?.getAttribute("data-guidance-key")).toBe("wizard.prefill.none");
    cleanup();
    api.call.mockRejectedValue(new ApiError(404, "Not found", "SPV_TARGET_COMPANY_NOT_YOURS", { error: "SPV_TARGET_COMPANY_NOT_YOURS" }));
    mount();
    const refused = await screen.findByTestId("wizard-prefill-refused");
    expect(refused.querySelector("[data-guidance-key]")?.getAttribute("data-guidance-key")).toBe("wizard.prefill.relationship");
  });

  it("the provenance names the date, each answer, and flags the answers the partner changed", () => {
    expect(prefillBlockOf({ prefill: block })).toBe(block);
    expect(prefillBlockOf({ prefill: "x" })).toBeNull();
    render(<PrefillProvenance prefill={block} fieldLabels={labels} />);
    const dated = screen.getByTestId("wizard-prefill-source-line").querySelector('[data-guidance-key="wizard.prefill.source_date"]');
    expect(dated?.getAttribute("data-guidance-vars")).toBe(JSON.stringify({ date: "2026-11-05" }));
    expect(screen.getByTestId("wizard-prefill-field-round").textContent).toBe("Which round is this?: Series A");
    expect(screen.queryByTestId("wizard-prefill-edited-round")).toBeNull();
    expect(screen.getByTestId("wizard-prefill-edited-security")).toBeTruthy();
    expect(screen.getByTestId("wizard-prefill-field-reference_minimum_minor").textContent).toBe("Round minimum investment, for reference: $25,000.00");
  });
});
