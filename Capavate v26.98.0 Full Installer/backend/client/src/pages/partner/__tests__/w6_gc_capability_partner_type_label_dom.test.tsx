/**
 * Wave 6 · CP-09 (LD-W6-29) · the capability summary names the partner type in words.
 * A known type renders its label from the shared map, an unknown stored value is humanised, and an absent type
 * reads "Not classified" (never the raw key, never "unclassified").
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerManagedFounders from "../PartnerManagedFounders";

let partnerType: string | null = "angel_network";

vi.mock("@/components/partner/PartnerShell", () => ({
  PartnerShell: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  PartnerEmptyState: ({ title }: { title?: string }) => <div data-testid="empty-state">{title}</div>,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("wouter", () => ({
  useRoute: () => [false, null],
  Link: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
}));
vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    identity: { partnerId: "p_w6_gc", tier: "builder", subRole: "managing_partner", identity: { userId: "u_w6_gc", email: "w6@example.com", name: "W6 Partner" } },
  }),
}));
const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

const jsonResponse = (status: number, body: unknown) =>
  ({ ok: status < 400, status, statusText: String(status), text: async () => JSON.stringify(body), json: async () => body }) as unknown as Response;

beforeEach(() => {
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async (_method: string, url: string) => {
    if (url === "/api/partner/me/mfcrm/capability") {
      return jsonResponse(200, {
        capability: { partnerId: "p_w6_gc", partnerType, classified: partnerType !== null, delegatedAgency: false, advisoryCoseat: false, sourcesCapital: false, updatedAt: "2026-10-01T00:00:00.000Z" },
      });
    }
    if (url === "/api/partner/me/mfcrm/dashboard") {
      return jsonResponse(200, { classified: partnerType !== null, partnerType, engagements: { total: 0, active: 0, modeA: 0, modeB: 0, lapsed: 0 }, openCrossoverFlags: 0, queuedPushes: 0 });
    }
    if (url === "/api/partner/me/mfcrm/engagements") return jsonResponse(200, { engagements: [] });
    if (url === "/api/partner/me/portfolio") return jsonResponse(200, { portfolio: [] });
    if (url.startsWith("/api/partner/me/mfcrm/handovers?")) return jsonResponse(200, { handovers: [] });
    return jsonResponse(200, {});
  });
});
afterEach(() => cleanup());

async function summary(): Promise<string> {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={qc}><PartnerManagedFounders /></QueryClientProvider>);
  return (await screen.findByTestId("mf-capability-summary")).textContent?.replace(/\s+/g, " ").trim() ?? "";
}

describe("CP-09 · capability profile label", () => {
  it("a known type renders its label", async () => {
    partnerType = "angel_network";
    expect(await summary()).toBe("Firm type: Angel network");
  });
  it("an unknown stored value is humanised, not shown raw", async () => {
    partnerType = "corporate_venture_arm";
    const s = await summary();
    expect(s).not.toContain("corporate_venture_arm");
    expect(s).toMatch(/^Firm type: Corporate venture arm$/i);
  });
  it("an absent type reads Not classified", async () => {
    partnerType = null;
    const s = await summary();
    expect(s).toBe("Firm type: Not recorded");
    expect(s).not.toContain("unclassified");
  });
});
