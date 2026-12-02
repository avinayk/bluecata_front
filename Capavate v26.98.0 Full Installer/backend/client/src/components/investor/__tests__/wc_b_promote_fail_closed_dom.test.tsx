// @vitest-environment jsdom
/**
 * Group B (R-C-9) — the Promote control and the promote dialog fail closed on the promotion-eligibility read.
 * Only an explicit `ownPartnerConflict: false` lets a nomination through; loading, failed, null and conflict
 * answers keep it disabled, and a conflict is explained by the guidance sentence, not a raw code.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/lib/queryClient", async (load) => ({ ...(await load<typeof import("@/lib/queryClient")>()), apiRequest: vi.fn() }));

import { apiRequest, ApiError } from "@/lib/queryClient";
import { PromoteToCollectiveDialog } from "../PromoteToCollectiveDialog";
import { PortfolioCompanyOverview } from "../PortfolioCompanyOverview";

const OWN = COLLECTIVE_WAVE_C_SEED["collective.promote.own_partner"].body;
const UNAVAILABLE = COLLECTIVE_WAVE_C_SEED["collective.conflict.unavailable"].body;
const CO = "co_wc_b_promote";
const SPV = "spv_wc_b_promote";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

type Eligibility = "clear" | "conflict" | "null" | "fail" | "pending";
let eligibility: Eligibility = "clear";
let promoteFailure: ApiError | null = null;
const calls: Array<[string, string]> = [];

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  eligibility = "clear";
  promoteFailure = null;
  vi.mocked(apiRequest).mockImplementation((async (method: string, url: string) => {
    calls.push([method, url]);
    if (url.startsWith("/api/guidance?")) return json({ ok: true, records: {} });
    if (url.endsWith("/promotion-eligibility")) {
      if (eligibility === "pending") return new Promise<Response>(() => {});
      if (eligibility === "fail") throw new ApiError(503, "CONFLICT_CHECK_UNAVAILABLE", "CONFLICT_CHECK_UNAVAILABLE", null);
      return json(eligibility === "null" ? null : { ownPartnerConflict: eligibility === "conflict" });
    }
    if (url.endsWith("/promotion-status")) throw new ApiError(404, "not_found", "not_found", null);
    if (method === "POST") {
      if (promoteFailure) throw promoteFailure;
      return json({ ok: true }, 201);
    }
    throw new ApiError(404, "not_found", "not_found", null);
  }) as never);
});
afterEach(cleanup);

function client() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
}
function mountDialog() {
  render(<QueryClientProvider client={client()}><PromoteToCollectiveDialog companyId={CO} companyName="Example Co" open onOpenChange={() => {}} /></QueryClientProvider>);
}
function fillForm() {
  fireEvent.change(screen.getByTestId("input-promote-rationale"), { target: { value: "A strong business with audited financials." } });
  fireEvent.click(screen.getByTestId("checkbox-promote-confirm"));
}
const posted = () => calls.some(([m]) => m === "POST");

describe("promote dialog fails closed", () => {
  it("allows the nomination only on an explicit no-conflict answer", async () => {
    mountDialog();
    fillForm();
    const submit = screen.getByTestId("button-promote-submit") as HTMLButtonElement;
    await waitFor(() => expect(submit.disabled).toBe(false));
    fireEvent.click(submit);
    await waitFor(() => expect(posted()).toBe(true));
    expect(screen.queryByTestId("text-promote-own-partner-dialog")).toBeNull();
  });

  it("keeps submit disabled while the eligibility read is still loading", async () => {
    eligibility = "pending";
    mountDialog();
    fillForm();
    const submit = screen.getByTestId("button-promote-submit") as HTMLButtonElement;
    await waitFor(() => expect(calls.some(([, u]) => u.endsWith("/promotion-eligibility"))).toBe(true));
    expect(submit.disabled).toBe(true);
    fireEvent.click(submit);
    expect(posted()).toBe(false);
  });

  it("keeps submit disabled and says the check is unavailable when the read fails", async () => {
    eligibility = "fail";
    mountDialog();
    fillForm();
    expect((await screen.findByTestId("text-promote-conflict-unavailable-dialog")).textContent).toBe(UNAVAILABLE);
    expect((screen.getByTestId("button-promote-submit") as HTMLButtonElement).disabled).toBe(true);
    expect(posted()).toBe(false);
  });

  it("treats a null answer as not readable, not as no conflict", async () => {
    eligibility = "null";
    mountDialog();
    fillForm();
    expect((await screen.findByTestId("text-promote-conflict-unavailable-dialog")).textContent).toBe(UNAVAILABLE);
    expect((screen.getByTestId("button-promote-submit") as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows the own-partner sentence and blocks the nomination on a conflict", async () => {
    eligibility = "conflict";
    mountDialog();
    fillForm();
    expect((await screen.findByTestId("text-promote-own-partner-dialog")).textContent).toBe(OWN);
    expect((screen.getByTestId("button-promote-submit") as HTMLButtonElement).disabled).toBe(true);
    expect(document.body.textContent).not.toMatch(/OWN_PARTNER_COMPANY|ownPartnerConflict/);
  });

  it("explains a 403 own-partner refusal from the server with the guidance sentence", async () => {
    promoteFailure = new ApiError(403, "raw server text", "OWN_PARTNER_COMPANY", null);
    mountDialog();
    fillForm();
    const submit = screen.getByTestId("button-promote-submit") as HTMLButtonElement;
    await waitFor(() => expect(submit.disabled).toBe(false));
    fireEvent.click(submit);
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({
      title: COLLECTIVE_WAVE_C_SEED["collective.promote.own_partner"].title,
      description: OWN,
      variant: "destructive",
    }));
  });

  it("explains a conflict check outage from the server with the guidance sentence", async () => {
    promoteFailure = new ApiError(503, "raw server text", "CONFLICT_CHECK_UNAVAILABLE", null);
    mountDialog();
    fillForm();
    const submit = screen.getByTestId("button-promote-submit") as HTMLButtonElement;
    await waitFor(() => expect(submit.disabled).toBe(false));
    fireEvent.click(submit);
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: UNAVAILABLE })));
  });

  it("reads the investor guidance record before the generated fallback", async () => {
    eligibility = "conflict";
    const approved = "Choose a company your own partner organisation did not source.";
    vi.mocked(apiRequest).mockImplementation((async (method: string, url: string) => {
      if (url.startsWith("/api/guidance?")) {
        const audience = new URL(url, "https://test.invalid").searchParams.get("audience");
        return json(audience === "investor" ? { ok: true, records: { "collective.promote.own_partner": { title: "Promotion unavailable", body: approved } } } : { ok: true, records: {} });
      }
      if (url.endsWith("/promotion-eligibility")) return json({ ownPartnerConflict: true });
      throw new ApiError(404, "not_found", "not_found", null);
    }) as never);
    mountDialog();
    expect((await screen.findByText(approved))).toBeTruthy();
  });
});

const rows = [
  { id: "p1", companyId: CO, company: "Example Co", sector: "fintech", stage: "seed", instrument: null, lastRoundLabel: null, lastRoundDate: null, investedMinor: "250000", vehicleKind: "company", currency: "USD", investedExceedsSafeRange: false, currentValueMinor: null, shares: null, ownershipPct: null, vintageYear: 2026, unknown: [], matchedVia: "canonical" },
  { id: "p2", companyId: SPV, company: "Example Vehicle", sector: null, stage: null, instrument: null, lastRoundLabel: null, lastRoundDate: null, investedMinor: "1000000", vehicleKind: "spv", currency: "USD", investedExceedsSafeRange: false, currentValueMinor: null, shares: "10", ownershipPct: null, vintageYear: 2026, unknown: [], matchedVia: "canonical" },
];
function mountOverview(companyId: string) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: (async ({ queryKey }: { queryKey: readonly unknown[] }) => {
          const key = queryKey.map(String).join("/");
          if (key.includes("/api/investor/portfolio2")) return rows;
          return [];
        }) as never,
      },
    },
  });
  return render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><PortfolioCompanyOverview companyId={companyId} /></TooltipProvider></RoleProvider></QueryClientProvider>);
}

describe("Promote button fails closed", () => {
  it("is enabled on an explicit no-conflict answer and opens the dialog", async () => {
    mountOverview(CO);
    const button = (await screen.findByTestId("button-promote-open")) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    expect(await screen.findByTestId("button-promote-submit")).toBeTruthy();
  });

  it("is disabled while the eligibility read loads", async () => {
    eligibility = "pending";
    mountOverview(CO);
    const button = (await screen.findByTestId("button-promote-open")) as HTMLButtonElement;
    await waitFor(() => expect(calls.some(([, u]) => u.endsWith("/promotion-eligibility"))).toBe(true));
    expect(button.disabled).toBe(true);
  });

  it("is disabled when the read fails", async () => {
    eligibility = "fail";
    mountOverview(CO);
    const button = (await screen.findByTestId("button-promote-open")) as HTMLButtonElement;
    await waitFor(() => expect(calls.some(([, u]) => u.endsWith("/promotion-eligibility"))).toBe(true));
    await new Promise((r) => setTimeout(r, 50));
    expect((screen.getByTestId("button-promote-open") as HTMLButtonElement).disabled).toBe(true);
    expect(button.isConnected).toBe(true);
  });

  it("is replaced by the own-partner sentence on a conflict", async () => {
    eligibility = "conflict";
    mountOverview(CO);
    expect((await screen.findByTestId("text-promote-own-partner")).textContent).toBe(OWN);
    expect(screen.queryByTestId("button-promote-open")).toBeNull();
  });

  it("does not read eligibility for a vehicle row, which has no Promote", async () => {
    mountOverview(SPV);
    await screen.findByTestId("portfolio-vehicle-overview");
    expect(screen.queryByTestId("button-promote-open")).toBeNull();
    expect(calls.some(([, u]) => u.endsWith("/promotion-eligibility"))).toBe(false);
  });
});
