import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { W345DeploymentFeeObligations } from "@/pages/partner/PartnerBilling";
import { DeploymentFeeReconciliationCard } from "@/pages/admin/AdminFeesConsolidated";
import { GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";

const fixture = vi.hoisted(() => ({ unavailable: false, chargedOnly: false, guidanceWait: null as Promise<void> | null, records: {} as Record<string, any>, urls: [] as string[] }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/queryClient", async () => ({
  ...await vi.importActual<object>("@/lib/queryClient"),
  apiRequest: async (_method: string, url: string) => {
    fixture.urls.push(url);
    let payload: any;
    if (url.startsWith("/api/guidance?")) {
      if (fixture.guidanceWait) await fixture.guidanceWait;
      if (fixture.unavailable) throw new Error("GUIDANCE_UNAVAILABLE");
      payload = { ok: true, records: fixture.records, missing: [] };
    } else if (url.includes("/spv-deployment-fee-obligations")) {
      payload = {
        readOk: true, rowsRead: 2, unpricedRows: 0, unknownCurrencyRows: 0,
        totalsByCurrency: { USD: { pendingMinor: 12300, chargedMinor: 12300 } },
        rows: ["pending", "charged"].map((state) => ({
          spvId: state, spvName: `Vehicle ${state}`, state, amountMinor: 12300, currency: "USD", attempts: 2,
        })),
      };
    } else {
      payload = {
        readOk: true, generatedAt: "2026-01-01T00:00:00Z", schemaNotes: [],
        totals: { charged: 1, pending: fixture.chargedOnly ? 0 : 1, exempt: 0, no_record: 0, unavailable: 0 },
        rows: (fixture.chargedOnly ? ["charged"] : ["charged", "pending"]).map((value) => ({
          spvId: value, name: `Vehicle ${value}`, class: value,
          evidence: { billingState: value, billingAmountMinor: 12300, billingCurrency: "USD", partnerChargeEntries: 1, feeStampMinor: 12300, exemptionReason: null },
        })),
      };
    }
    return { ok: true, status: 200, json: async () => payload };
  },
}));
beforeEach(() => {
  fixture.unavailable = false; fixture.chargedOnly = false; fixture.guidanceWait = null; fixture.urls = [];
  fixture.records = Object.fromEntries(JSON.parse(readFileSync("scripts/guidance/seed_inputs/group_keys/g4.json", "utf8"))
    .map((row: any) => [row.key, { ...row, version: 1 }]));
});
afterEach(cleanup);

function mount(child: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{child}</QueryClientProvider>);
}

describe("W0-05 approved deployment status guidance", () => {
  it("renders the partner sentences from the specified keys and preserves monetary evidence", async () => {
    mount(<W345DeploymentFeeObligations ready />);
    expect(await screen.findByText(/Status: assessed, pending collection, 2 collection attempts so far/)).toBeTruthy();
    expect(await screen.findByText(/Status: assessed, pending invoice/)).toBeTruthy();
    expect(screen.getByTestId("partner-deployment-fee-amount-pending").textContent).toContain("123");
    expect(fixture.urls.some((url) => decodeURIComponent(url).includes("fee.deployment.status.pending"))).toBe(true);
  });

  it("renders admin totals, classifications and charged filter with approved labels", async () => {
    mount(<DeploymentFeeReconciliationCard />);
    await waitFor(() => expect(screen.getByTestId("deployment-fee-reconciliation-total-charged").textContent).toContain("Assessed, pending invoice"));
    expect(screen.getByTestId("deployment-fee-reconciliation-total-pending").textContent).toContain("Assessed, pending collection");
    expect(screen.getByTestId("deployment-fee-reconciliation-class-pending").textContent).toBe("Assessed, pending collection");
    fireEvent.click(screen.getByLabelText("Show vehicles with assessed fees pending invoice"));
    expect(screen.getByTestId("deployment-fee-reconciliation-class-charged").textContent).toBe("Assessed, pending invoice");
    expect(screen.getByTestId("deployment-fee-reconciliation-row-charged").textContent).toContain("12300 USD");
  });

  it("uses an approved whole sentence in the charged-only empty state", async () => {
    fixture.chargedOnly = true;
    mount(<DeploymentFeeReconciliationCard />);
    await waitFor(() => expect(screen.getByTestId("deployment-fee-reconciliation-empty").textContent).toBe("Every live vehicle has an assessed fee pending invoice."));
  });

  it.each([false, true])("uses the loading state without unavailable labels or sentence fragments (charged-only: %s)", async (chargedOnly) => {
    fixture.chargedOnly = chargedOnly;
    let release: () => void = () => undefined;
    fixture.guidanceWait = new Promise<void>((resolve) => { release = resolve; });
    mount(<DeploymentFeeReconciliationCard />);
    await waitFor(() => expect(fixture.urls.some((url) => url.includes("/reconciliation"))).toBe(true));
    expect(screen.getByTestId("deployment-fee-reconciliation-loading")).toBeTruthy();
    expect(screen.queryByText(GUIDANCE_UNAVAILABLE_TEXT)).toBeNull();
    expect(screen.queryByTestId("deployment-fee-reconciliation-totals")).toBeNull();
    expect(screen.queryByTestId("deployment-fee-reconciliation-show-all")).toBeNull();
    expect(screen.queryByTestId("deployment-fee-reconciliation-empty")).toBeNull();
    await act(async () => { release(); });
    expect(await screen.findByLabelText("Show vehicles with assessed fees pending invoice")).toBeTruthy();
    expect(screen.queryByText(/Show Assessed/)).toBeNull();
    expect(screen.queryByText(/Every live vehicle is Assessed/)).toBeNull();
  });

  it("shows the unavailable sentence only after the admin guidance read fails", async () => {
    fixture.unavailable = true;
    mount(<DeploymentFeeReconciliationCard />);
    expect(await screen.findAllByText(GUIDANCE_UNAVAILABLE_TEXT)).not.toHaveLength(0);
    expect(screen.queryByTestId("deployment-fee-reconciliation-loading")).toBeNull();
    expect(screen.getByTestId("deployment-fee-reconciliation-row-pending").textContent).toContain("12300 USD");
  });

  it("keeps the fee amount visible but does not invent a business sentence when guidance fails", async () => {
    fixture.unavailable = true;
    mount(<W345DeploymentFeeObligations ready />);
    await screen.findAllByText(GUIDANCE_UNAVAILABLE_TEXT);
    expect(screen.getByTestId("partner-deployment-fee-amount-pending").textContent).toContain("123");
    expect(screen.queryByText(/Status: assessed/)).toBeNull();
  });
});
