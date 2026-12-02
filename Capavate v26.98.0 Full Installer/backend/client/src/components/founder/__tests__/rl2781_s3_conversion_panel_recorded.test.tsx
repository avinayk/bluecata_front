/**
 * RL2781 · S3 — on a closed round with a manifest the Conversion tab shows the
 * "Recorded conversion" card (stored figures, frozen names, stored basis) and
 * not the "Conversion at the current price" card; an unreadable record says so;
 * a converted row whose ledger record could not be matched carries the notice.
 * Open rounds are unchanged. The state bodies have the shape GET
 * /api/founder/rounds/:id/conversion returns
 * (server/__tests__/rl2781_s3_recorded_conversion_view.test.ts).
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});
import { ConversionPanel } from "../ConversionPanel";
import { formatInstantInViewerZone } from "@shared/viewerTime";

const UNREADABLE = "The recorded conversion could not be read. Reload before relying on this tab.";
const respond = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;
const row = (over: Record<string, unknown>) => ({
  id: "c1", ledgerSeq: 3, holderName: "Holder One", sourceRoundName: "SAFE A", provenanceMissing: false, instrument: "safe_post", eligible: true,
  reason: null, reasonText: null, nextStep: null, blocking: false, conversionPriceDisplay: "0.72222", interestAccrued: null,
  convertedAmount: "100000", shares: "138461", subSeries: null, ...over,
});
const livePreview = {
  asOf: "2026-11-05T10:00:00.000Z", bindingHash: "b".repeat(64), roundClass: "preferred", mode: "price_given", pricePerShare: "2", pricePerShareDisplay: "2.00",
  canClose: true, totals: { conversionShares: "0", newMoneyShares: "10000", fdPost: "1010000" }, convertibles: [], blockers: [], refusals: [],
  estimateNote: null, basisNote: null, poolRecorded: [],
};
const base = {
  ok: true, roundId: "rnd_s3", roundName: "Series Seed", roundClass: "preferred", conversionEnabled: true, priceLocked: true,
  lock: { id: "rpl_1", mode: "price_given", pricePerShareDisplay: "2.00", attestedName: "Founder Person", attestedAt: "2026-11-05T10:00:00.000Z", totals: null },
  lockHistory: [], elections: [], instrument: "preferred", noteTerms: null,
};
const recorded = {
  manifestId: "rcm_1", closeInstant: "2026-11-05T11:00:00.000Z", pricePerShareDisplay: "2.00", fdPre: "1000000",
  totals: { conversionShares: "138461", newMoneyShares: "10000", fdPost: "1148461" },
  capitalization: { S_out: "1000000", O_gr: "0", O_pool: "0", O_inc: "0" }, basisNote: null,
  convertibles: [row({}), row({ id: "c2", ledgerSeq: 5, holderName: "Holder Two", sourceRoundName: null, eligible: false, reason: "below_threshold_hold", reasonText: "The holder chose to hold.", shares: null, conversionPriceDisplay: null })],
};

function mount(state: Record<string, unknown>) {
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (method === "GET" && url.endsWith("/conversion")) return respond({ ...base, ...state });
    if (method === "GET" && url.endsWith("/close-preview")) return respond({ applies: false, drift: null, driftHash: null, requiresAttestation: false, blockers: [] });
    throw new Error(`unexpected ${method} ${url}`);
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><ConversionPanel roundId="rnd_s3" founderName="Founder Person" /></QueryClientProvider>);
}
afterEach(() => { cleanup(); apiRequestMock.mockReset(); });

describe("RL2781 S3 — recorded conversion card", () => {
  it("closed with a manifest: the recorded card replaces the current-price card; the lock card and the recorded sentence stay", async () => {
    mount({ roundState: "closed", manifests: [{ id: "rcm_1" }], preview: null, recorded, recordedUnavailable: false });
    const card = await screen.findByTestId("conversion-recorded");
    expect(card.textContent).toContain("Recorded conversion");
    expect(card.textContent).toContain(`These are the figures recorded when the round closed on ${formatInstantInViewerZone(recorded.closeInstant)}.`);
    expect(card.textContent).toContain("SAFE and note shares: 138,461");
    expect(card.textContent).toContain("Fully diluted after the round: 1,148,461");
    expect(screen.getByTestId("conversion-recorded-basis").textContent).toBe("Fully diluted before the round: 1,000,000 (1,000,000 shares outstanding, 0 options granted).");
    expect(screen.getByText("SAFE A")).toBeTruthy();
    expect(screen.getByText("The holder chose to hold.")).toBeTruthy();
    expect(screen.queryByText("Conversion at the current price")).toBeNull();
    expect(screen.getByTestId("conversion-lock")).toBeTruthy();
    expect(screen.getByText("The conversion was recorded when this round closed. The converted holdings are on the cap table.")).toBeTruthy();
    expect(screen.queryByTestId("conversion-recorded-unavailable")).toBeNull();
  });

  it("a converted row without a matching ledger record shows the notice in place of the source round", async () => {
    mount({ roundState: "closed", manifests: [{ id: "rcm_1" }], preview: null, recorded: { ...recorded, convertibles: [row({ sourceRoundName: null, provenanceMissing: true })] }, recordedUnavailable: false });
    expect((await screen.findByTestId("conversion-provenance-missing-c1")).textContent).toBe(UNREADABLE);
  });

  it("an unreadable record says so and shows no figures", async () => {
    mount({ roundState: "closed", manifests: [{ id: "rcm_1" }], preview: null, recorded: null, recordedUnavailable: true });
    expect((await screen.findByTestId("conversion-recorded-unavailable")).textContent).toBe(UNREADABLE);
    expect(screen.queryByText("Conversion at the current price")).toBeNull();
    expect(screen.queryByTestId("conversion-table")).toBeNull();
  });

  it("the manifest list itself could not be read (the route answers manifests [] + recordedUnavailable): the notice, no figures", async () => {
    mount({ roundState: "closed", manifests: [], preview: null, recorded: null, recordedUnavailable: true });
    expect((await screen.findByTestId("conversion-recorded-unavailable")).textContent).toBe(UNREADABLE);
    expect(screen.queryByText("Conversion at the current price")).toBeNull();
    expect(screen.queryByTestId("conversion-table")).toBeNull();
  });

  it("closed round without a manifest (legacy close): unchanged — the current-price card, no recorded card, no notice", async () => {
    mount({ roundState: "closed", manifests: [], preview: livePreview, recorded: null, recordedUnavailable: false });
    expect(await screen.findByText("Conversion at the current price")).toBeTruthy();
    expect(screen.queryByTestId("conversion-recorded")).toBeNull();
    expect(screen.queryByTestId("conversion-recorded-unavailable")).toBeNull();
  });

  it("open round: the current-price card is unchanged and there is no recorded card", async () => {
    mount({ roundState: "active", manifests: [], preview: livePreview, recorded: null, recordedUnavailable: false });
    expect(await screen.findByText("Conversion at the current price")).toBeTruthy();
    expect(screen.queryByTestId("conversion-recorded")).toBeNull();
  });
});
