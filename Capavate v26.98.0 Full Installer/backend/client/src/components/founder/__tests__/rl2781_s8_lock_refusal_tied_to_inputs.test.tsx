/**
 * RL2781 · S8 (A-D6) — when the preview carries a lockRefusal the figures are
 * shown, the refusal sentence is shown and "Lock price" stays disabled even
 * with the attestation complete. The preview result and its refusal belong to
 * the inputs that produced them: typing a new value or switching the mode
 * hides the figures and the Lock controls and withdraws the attestation, until
 * a preview is run for the current inputs.
 * The preview body has the shape the real route returns for 0.1234567
 * (server/__tests__/rl2781_s8_lock_price_precision.test.ts proves the server side).
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});
import { ConversionPanel } from "../ConversionPanel";

const COPY = "Capavate can lock a price with up to 6 decimal places. Round the price, or enter the pre-money valuation instead.";
const respond = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;
const STATE = {
  ok: true, roundId: "rnd_s8", roundName: "Series A", roundState: "active", roundClass: "preferred", conversionEnabled: true,
  priceLocked: false, lock: null, lockHistory: [], elections: [], manifests: [], preview: null, instrument: "preferred", noteTerms: null,
};
const preview = (price: string, refused: boolean) => ({
  asOf: "2026-11-05T10:00:00.000Z", bindingHash: "b".repeat(64), roundClass: "preferred", mode: "price_given",
  pricePerShare: price, pricePerShareDisplay: price, canClose: true,
  totals: { conversionShares: "0", newMoneyShares: "0", fdPost: "1000000" },
  convertibles: [], blockers: [], refusals: [], estimateNote: null, basisNote: null, poolRecorded: [],
  ...(refused ? { lockRefusal: { code: "PRICE_PRECISION_UNSUPPORTED_AT_LOCK", message: COPY } } : {}),
});

function mount() {
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: { pricePerShare?: string }) => {
    if (method === "GET" && url.endsWith("/conversion")) return respond(STATE);
    if (method === "POST" && url.endsWith("/price-lock/preview")) {
      const p = body?.pricePerShare ?? "";
      return respond(preview(p, (p.split(".")[1] ?? "").replace(/0+$/, "").length > 6));
    }
    throw new Error(`unexpected ${method} ${url}`);
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><ConversionPanel roundId="rnd_s8" founderName="Founder Person" /></QueryClientProvider>);
}
async function previewAt(value: string) {
  fireEvent.change(await screen.findByTestId("input-conversion-value"), { target: { value } });
  fireEvent.click(screen.getByTestId("button-conversion-preview"));
  await screen.findByTestId("button-lock-price");
}
function attest() {
  fireEvent.change(screen.getByTestId("input-lock-signed-name"), { target: { value: "Founder Person" } });
  fireEvent.click(screen.getByTestId("checkbox-lock-accept"));
}
afterEach(() => { cleanup(); apiRequestMock.mockReset(); });

describe("RL2781 S8 — lock refusal tied to the inputs (A-D6)", () => {
  it("a refused preview shows the figures and the sentence; Lock stays disabled with the attestation complete", async () => {
    mount();
    await previewAt("0.1234567");
    expect(await screen.findByTestId("conversion-lock-refusal")).toHaveProperty("textContent", COPY);
    expect(screen.getByText("0.1234567")).toBeTruthy();
    attest();
    expect((screen.getByTestId("button-lock-price") as HTMLButtonElement).disabled).toBe(true);
  });

  it("typing a new value clears the refusal; an accepted re-preview enables Lock", async () => {
    mount();
    await previewAt("0.1234567");
    await screen.findByTestId("conversion-lock-refusal");
    fireEvent.change(screen.getByTestId("input-conversion-value"), { target: { value: "0.1234560" } });
    expect(screen.queryByTestId("conversion-lock-refusal")).toBeNull();
    fireEvent.click(screen.getByTestId("button-conversion-preview"));
    expect(await screen.findByText("0.1234560")).toBeTruthy();
    expect(screen.queryByTestId("conversion-lock-refusal")).toBeNull();
    attest();
    expect((screen.getByTestId("button-lock-price") as HTMLButtonElement).disabled).toBe(false);
  });

  it("switching the mode clears the refusal", async () => {
    mount();
    await previewAt("0.1234567");
    await screen.findByTestId("conversion-lock-refusal");
    fireEvent.click(screen.getByTestId("radio-mode-premoney"));
    expect(screen.getByText("Pre-money valuation")).toBeTruthy();
    expect(screen.queryByTestId("conversion-lock-refusal")).toBeNull();
  });

  it("an accepted, attested preview goes stale when the value is edited: figures and Lock are gone until a new preview", async () => {
    mount();
    await previewAt("1.25");
    attest();
    expect((screen.getByTestId("button-lock-price") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.change(screen.getByTestId("input-conversion-value"), { target: { value: "1.30" } });
    expect(screen.queryByTestId("button-lock-price")).toBeNull();
    expect(screen.queryByText("1.25")).toBeNull();
    /* back to the previewed value: the figures are those inputs' own, but the attestation was withdrawn */
    fireEvent.change(screen.getByTestId("input-conversion-value"), { target: { value: "1.25" } });
    expect((screen.getByTestId("button-lock-price") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-conversion-value"), { target: { value: "1.30" } });
    fireEvent.click(screen.getByTestId("button-conversion-preview"));
    expect(await screen.findByText("1.30")).toBeTruthy();
    attest();
    expect((screen.getByTestId("button-lock-price") as HTMLButtonElement).disabled).toBe(false);
  });

  it("an accepted, attested preview goes stale when the mode is switched: figures and Lock are gone", async () => {
    mount();
    await previewAt("1.25");
    attest();
    expect((screen.getByTestId("button-lock-price") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId("radio-mode-premoney"));
    expect(screen.queryByTestId("button-lock-price")).toBeNull();
    expect(screen.queryByText("1.25")).toBeNull();
  });
});
