/**
 * PP2669 · B1-a (R3) — the member-category registry is editable in the console
 * (Collective Subscriptions → Member categories card): label/description edit, retire /
 * reinstate, server refusal shown verbatim, and the per-category "no live package" line.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import CollectiveSubscriptions from "../CollectiveSubscriptions";

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, statusText: String(status), text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}
const categories = [
  { slug: "individual", label: "Individual investor", description: "An individual.", status: "live", sortOrder: 10 },
  { slug: "fund", label: "Fund / investment bank", description: "", status: "live", sortOrder: 20 },
];
const livePkg = { id: "p1", slug: "ind-annual", label: "Individual annual", description: "", entitlements: [], amountMinor: 84000, currency: "USD", interval: "annual", airwallexTier: "standard", airwallexPriceId: "price_x", membershipRole: "member", status: "live", sortOrder: 1, version: 1, revisionHash: "h", updatedAt: "2026-10-22T00:00:00Z", memberCategory: "individual" };
const puts: Array<{ url: string; body: unknown }> = [];
let putStatus = 200; let putBody: unknown = { ok: true, category: categories[0], changed: true };

beforeEach(() => {
  puts.length = 0; putStatus = 200; putBody = { ok: true, category: categories[0], changed: true };
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    if (url.includes("airwallex-price-refs")) return jsonResponse({ ok: true, refs: [] });
    if (url.startsWith("/api/admin/collective-subscriptions")) return jsonResponse({ ok: true, packages: [livePkg] });
    if (url.startsWith("/api/admin/collective/member-categories/") && method === "PUT") { puts.push({ url, body }); return jsonResponse(putBody, putStatus); }
    if (url.startsWith("/api/admin/collective/member-categories")) return jsonResponse({ ok: true, categories });
    return jsonResponse({ ok: true });
  });
});
afterEach(() => cleanup());

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><RoleProvider><CollectiveSubscriptions /></RoleProvider></QueryClientProvider>);
}

describe("PP2669 B1-a — member categories card", () => {
  it("lists the registry rows with the live-package line per category", async () => {
    mount();
    expect((await screen.findByTestId("text-member-category-label-individual")).textContent).toContain("Individual investor");
    expect(screen.getByTestId("text-member-category-packages-individual").textContent).toContain("1 live package for this category.");
    expect(screen.getByTestId("text-member-category-packages-fund").textContent).toContain("No live package for Fund / investment bank — members in this category cannot subscribe until one is published.");
  });

  it("edits label/description through PUT /api/admin/collective/member-categories/:slug", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("button-member-category-edit-fund"));
    fireEvent.change(screen.getByTestId("input-member-category-label-fund"), { target: { value: "Funds & investment banks" } });
    fireEvent.click(screen.getByTestId("button-member-category-save-fund"));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].url).toBe("/api/admin/collective/member-categories/fund");
    expect(puts[0].body).toEqual({ label: "Funds & investment banks", description: "" });
  });

  it("retire is a PUT {status:'retired'}; a 409 refusal is shown verbatim", async () => {
    putStatus = 409; putBody = { ok: false, error: "CATEGORY_HAS_LIVE_PACKAGES", message: "Retire or re-assign the 1 live package(s) first." };
    mount();
    fireEvent.click(await screen.findByTestId("button-member-category-retire-individual"));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].body).toEqual({ status: "retired" });
    expect((await screen.findByTestId("text-member-category-save-error")).textContent).toContain("Retire or re-assign the 1 live package(s) first.");
  });
});
