/**
 * Fix release v26.87.0 — cap table row cells, rendered.
 *
 *   The checked price per share drops trailing fractional zeros down to two
 *   places and never rounds; a recorded issue date reads as a calendar date;
 *   a refusal in the issue date cell is printed unchanged.
 *
 * Harness trimmed from `slide13c_c1c_page_exports.test.tsx`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { emptyTerms, MONEY_FIELDS, recordedMinor, type DisplayMoneyV1 } from "@shared/capTableDisplayTruth";
import type { ProvenSecurity } from "@/lib/captable/displayTruth";

const seam = vi.hoisted(() => ({ company: "co_w6ga_ct", api: vi.fn(), qc: null as QueryClient | null }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => seam.company,
  useActiveCompany: () => ({ data: { company: { companyName: "Cap Table Co", defaultCurrency: "USD" } } }),
}));
vi.mock("@/components/AppShell", () => ({
  PageBody: ({ children }: { children?: unknown }) => <div>{children as never}</div>,
  PageHeader: ({ actions, children }: { actions?: unknown; children?: unknown }) => <header>{actions as never}{children as never}</header>,
}));
vi.mock("@/components/founder/CapTableSnapshots", () => ({ default: () => null }));
vi.mock("@/components/founder/CapTableInterim", () => ({ CapTableInterim: () => null }));
vi.mock("@/components/founder/ShareholderRegisterPanel", () => ({ ShareholderRegisterPanel: () => null }));
vi.mock("@/components/founder/MilestoneBroadcastPanel", () => ({ MilestoneBroadcastPanel: () => null }));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...a: unknown[]) => seam.api(...a),
    queryClient: { invalidateQueries: (...a: unknown[]) => (seam.qc!.invalidateQueries as (...x: unknown[]) => unknown)(...a) } };
});
import CapTable from "../CapTable";

function security(issueDateState: "recorded" | "unrecorded"): ProvenSecurity {
  const proof = {
    version: 1, companyId: seam.company, source: { kind: "priced_ledger", securityId: "s1" }, scope: "company",
    ...Object.fromEntries(MONEY_FIELDS.map(k => [k, { state: "unrecorded" }])),
    amount: recordedMinor("10000", "USD", 2), pricePerShare: recordedMinor("100", "USD", 2),
    unitPrice: { state: "recorded", exact: "1.000000", currencyCode: "USD" },
    sourceTerms: { ...emptyTerms(), privacyLabel: "recorded", issueDate: issueDateState },
  } as DisplayMoneyV1;
  return {
    id: "s1", companyId: seam.company, holderName: "Ada Holder", holderType: "investor",
    instrument: "common", series: null, shares: 100, pricePerShare: 1, investmentAmount: 100,
    cap: null, discount: null, issuedAt: "2026-11-05", investorId: "u_ada",
    holderVisibility: { screenName: "Ada", screenNameSet: true, visibleToCoMembers: true, visibleToCollectiveNetwork: false },
    displayMoney: proof,
  };
}
function response(body: unknown): Response {
  return { ok: true, status: 200,
    headers: new Headers({ "X-CapTable-Display-Truth": "1", "Cache-Control": "no-store" }),
    json: async () => structuredClone(body) } as Response;
}
let rows: ProvenSecurity[];
beforeEach(() => {
  seam.api.mockReset();
  seam.qc = new QueryClient({ defaultOptions: { queries: {
    retry: false, gcTime: Infinity, queryFn: async ({ queryKey }) =>
      queryKey[0] === "/api/auth/me" ? { id: "viewer", displayName: "Viewer" } : queryKey[0] === "/api/rounds" ? [] : {},
  }, mutations: { retry: false } } });
  seam.api.mockImplementation(async (_method: string, url: string) => {
    if (url.endsWith("/securities?displayTruth=1")) return response(rows);
    if (url.endsWith("/attribution")) return response({ attributedPartner: null });
    return response({});
  });
});
afterEach(() => { cleanup(); seam.qc?.clear(); vi.restoreAllMocks(); });

async function mountBasic() {
  render(<QueryClientProvider client={seam.qc!}><TooltipProvider><CapTable /></TooltipProvider></QueryClientProvider>);
  await waitFor(() => expect(screen.queryByTestId("captable-display-unavailable")).toBeNull());
  const tab = screen.getByTestId("tab-basic");
  fireEvent.pointerDown(tab, { button: 0, ctrlKey: false });
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false }); fireEvent.click(tab);
  await waitFor(() => expect(screen.getByTestId("captable-denominator-view").getAttribute("data-view")).toBe("basic"));
  return screen.findByTestId("table-captable");
}

describe("Cap table price and issue date cells", () => {
  it("prints the checked price without trailing zeros past two places, and the issue date as a calendar date", async () => {
    rows = [security("recorded")];
    const table = await mountBasic();
    const price = await screen.findByTestId("price-0");
    expect(price.querySelector("[data-price-checked]")?.textContent).toBe("USD 1.00");
    expect(table.textContent).toContain("Nov 5, 2026");
    expect(table.textContent).not.toContain("2026-11-05");
  });

  it("prints the issue date refusal unchanged when the date is not on record", async () => {
    rows = [security("unrecorded")];
    const table = await mountBasic();
    expect(table.textContent).toContain("Not on record");
    expect(table.textContent).not.toContain("Nov 5, 2026");
  });
});
