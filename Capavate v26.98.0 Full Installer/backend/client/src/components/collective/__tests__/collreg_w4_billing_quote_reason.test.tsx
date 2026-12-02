/**
 * Collective registration W4 (pre-flight R2 4.3/4.5) — the billing panel's 409 `tier_unavailable`
 * says which fact is missing when the server names it: `no_active_subscription` (no paid
 * subscription on record; retrying will not change it) vs `read_failed` (the original retry
 * sentence). A 409 with no reason keeps the original sentence.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let quote: { status: number; body: Record<string, unknown> };
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (_m: string, url: string) => {
      if (url.startsWith("/api/collective/gate-state")) return { ok: true, json: async () => ({ ok: true, isMember: true, accessAllowed: true }) } as unknown as Response;
      if (url.startsWith("/api/collective/me/payment-quote")) throw new actual.ApiError(quote.status, String(quote.body.message ?? ""), String(quote.body.error ?? ""), quote.body);
      return { ok: true, json: async () => ({ ok: true, entries: [], byCurrency: {}, invoices: [] }) } as unknown as Response;
    },
  };
});
import { MemberBillingPanel } from "@/components/collective/MemberBillingPanel";

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(<QueryClientProvider client={qc}><MemberBillingPanel /></QueryClientProvider>);
}
afterEach(() => cleanup());

describe("W4 — payment-quote reason", () => {
  it("no_active_subscription: names the missing subscription and does not ask for a retry", async () => {
    quote = { status: 409, body: { ok: false, error: "tier_unavailable", reason: "no_active_subscription", message: "No paid membership subscription is on record for this account yet." } };
    mount();
    const el = await screen.findByTestId("member-billing-quote-error");
    expect(el.textContent).toContain("No paid membership subscription is on record");
    expect(el.textContent).toContain("Retrying will not change this");
  });
  it("read_failed and a reason-less 409 keep the original retry sentence", async () => {
    quote = { status: 409, body: { ok: false, error: "tier_unavailable", reason: "read_failed", message: "x" } };
    mount();
    expect((await screen.findByTestId("member-billing-quote-error")).textContent).toBe("Your membership tier could not be determined right now. Please retry shortly.");
    cleanup();
    quote = { status: 409, body: { ok: false, error: "tier_unavailable", message: "x" } };
    mount();
    await waitFor(() => expect(screen.getByTestId("member-billing-quote-error").textContent).toBe("Your membership tier could not be determined right now. Please retry shortly."));
  });
});
