/**
 * Group C, row C1: the Application Fee tab no longer clips long values.
 * A DOM check that the classes are present. The real check is the screenshot at
 * 1280 and 1430 pixels wide in the release walkthrough.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import AdminFeesConsolidated from "@/pages/admin/AdminFeesConsolidated";

const toastMock = vi.hoisted(() => vi.fn());
const apiRequestMock = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }) }));
vi.mock("wouter", async () => ({
  ...(await vi.importActual<Record<string, unknown>>("wouter")),
  useLocation: () => ["/admin/fees", vi.fn()],
  useRoute: () => [false, {}],
}));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    statusText: "200",
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function responder(url: string): unknown {
  if (url.endsWith("/api/admin/platform-fees")) {
    return {
      ok: true,
      fees: [
        {
          key: "collective_presentation_application_fee",
          amountMinor: 34000,
          currency: "USD",
          updatedAt: "2026-11-22T00:00:00.000Z",
          updatedByUserId: "u_admin_fce60faadc691901",
          billingPeriod: null,
        },
      ],
    };
  }
  if (url.endsWith("/api/admin/collective/application-fee")) {
    return {
      ok: true,
      amountMinor: 44000,
      currency: "USD",
      updatedAt: "2026-11-22T00:00:00.000Z",
      updatedBy: "admin@capavate.com",
      source: "db",
      needsConfirmation: false,
      application: { amountMinor: 34000, currency: "USD", updatedAt: "2026-11-22T00:00:00.000Z", updatedBy: "admin", source: "db", needsConfirmation: false },
      administrative: { amountMinor: 44000, currency: "USD", updatedAt: "2026-11-22T00:00:00.000Z", updatedBy: "admin", source: "db", needsConfirmation: false },
      paymentExpiryDays: 14,
    };
  }
  if (url.endsWith("/api/admin/collective/presentation-fees/settings")) {
    return { ok: true, applicationPaymentExpiryDays: 14, minDays: 1, maxDays: 90, version: 1 };
  }
  if (url.includes("/api/guidance")) return { items: [] };
  return { ok: true };
}

beforeEach(() => {
  cleanup();
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async (_m: unknown, url: unknown) => jsonResponse(responder(String(url))));
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) =>
    jsonResponse(responder(typeof input === "string" ? input : input.toString())),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Application Fee tab: long values wrap instead of clipping", () => {
  it("the Resolved from badge may wrap and the registry Key and Last edited cells break long text", async () => {
    const qc = new QueryClient({
      defaultOptions: {
        queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false },
        mutations: { retry: false },
      },
    });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <RoleProvider>
          <TooltipProvider>
            <AdminFeesConsolidated initialTab="application-fee" />
          </TooltipProvider>
        </RoleProvider>
      </QueryClientProvider>,
    );

    const row = await screen.findByTestId("row-platform-fee-collective_presentation_application_fee");
    const cells = row.querySelectorAll("td");
    expect(cells[0].className).toContain("[overflow-wrap:anywhere]");
    expect(cells[cells.length - 1].className).toContain("[overflow-wrap:anywhere]");

    const badges = container.querySelectorAll('[data-testid$="-provenance-badge"]');
    expect(badges.length).toBeGreaterThan(0);
    for (const b of Array.from(badges)) {
      expect(b.className).toContain("whitespace-normal");
      expect(b.className).not.toContain("whitespace-nowrap");
      expect(b.className).toContain("[overflow-wrap:anywhere]");
      expect(b.className).toContain("max-w-full");
    }
  });
});
