/**
 * Wave 6 ADM-04 COL — the Sync Status page reads the queue from the flat
 * health payload in both places, shows the chain as Unknown (neutral) when the
 * field is absent, and prints the recorded database counts beside it.
 * Production AdminSync is mounted; only the HTTP boundary is faked.
 */
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import AdminSync from "../Sync";

type Reply = { status: number; body: unknown };

function mount(routes: Record<string, Reply>): void {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: async ({ queryKey }) => {
          const r = routes[String(queryKey[0])];
          if (!r || r.status >= 400) throw new Error(`${r?.status ?? 404}`);
          return r.body;
        },
      },
    },
  });
  render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider delayDuration={0}>
          <AdminSync />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

function overview(health: Record<string, unknown>) {
  return {
    status: 200,
    body: {
      health: { mode: "mock", outboundQueueDepth: 4, dlqDepth: 1, lastSuccessAt: null, lastReceivedAt: null, lagMs: 0, latencyP50: 0, latencyP95: 0, inboundCount: 6, samples: 0, ...health },
      outboundCounts: { byEventType: {}, lastByType: {} },
      outboundTotal: 9, outboundDelivered: 3, outboundQueued: 4, dlq: [], inboundTotal: 6,
      inboundHandlers: [], eventTypes: { outbound: [], inbound: [] },
    },
  };
}
const drift: Reply = { status: 200, body: { rows: [] } };

afterEach(() => cleanup());

describe("ADM-04 COL Sync Status", () => {
  it("shows the same process queue figure in both places, and recorded counts that add up to it", async () => {
    mount({
      "/api/admin/sync/overview": overview({ hashChainOk: true }),
      "/api/admin/sync/drift": drift,
      "/api/admin/sync/recorded-outbox": { status: 200, body: { ok: true, counts: { queued: 3, delivering: 1, delivered: 3, deadLetter: 1, archived: 2, other: 0 }, readAt: "2026-11-13T00:00:00.000Z" } },
    });
    await waitFor(() => expect(screen.getByTestId("stat-sync-queued").textContent).toContain("4"));
    expect(screen.getByTestId("admin-intro-stat-value-outbound-queued").textContent).toBe("4");
    expect(screen.getByTestId("admin-intro-stat-value-outbound-delivered").textContent).toBe("3");
    expect(screen.getByTestId("admin-intro-stat-value-inbound-applied").textContent).toBe("6");
    await waitFor(() =>
      expect(screen.getByTestId("text-sync-recorded-queued").textContent).toBe("Saved in the queue: 3 waiting, 1 being delivered"),
    );
    const m = /(\d+) waiting, (\d+) being delivered/.exec(screen.getByTestId("text-sync-recorded-queued").textContent ?? "")!;
    const processQueued = Number(/\d+/.exec(screen.getByTestId("stat-sync-queued").textContent ?? "")![0]);
    expect(Number(m[1]) + Number(m[2])).toBe(processQueued);
    expect(screen.getByTestId("stat-sync-chain").textContent).toContain("OK");
  });

  it("shows Unknown in a neutral colour when the chain field is absent, and BROKEN in red only on false", async () => {
    mount({
      "/api/admin/sync/overview": overview({}),
      "/api/admin/sync/drift": drift,
      "/api/admin/sync/recorded-outbox": { status: 200, body: { ok: true, counts: { queued: 4, delivering: 0, delivered: 0, deadLetter: 0, archived: 0, other: 0 }, readAt: "x" } },
    });
    await waitFor(() => expect(screen.getByTestId("stat-sync-chain").textContent).toContain("Unknown"));
    const value = screen.getByTestId("stat-sync-chain").querySelector("div:nth-child(2)")!;
    expect(value.className).not.toMatch(/rose|emerald/);
    cleanup();
    mount({ "/api/admin/sync/overview": overview({ hashChainOk: false }), "/api/admin/sync/drift": drift, "/api/admin/sync/recorded-outbox": { status: 503, body: {} } });
    await waitFor(() => expect(screen.getByTestId("stat-sync-chain").textContent).toContain("BROKEN"));
    expect(screen.getByTestId("stat-sync-chain").querySelector("div:nth-child(2)")!.className).toMatch(/rose/);
  });

  it("says not available, never zero, when the recorded read fails", async () => {
    mount({ "/api/admin/sync/overview": overview({ hashChainOk: true }), "/api/admin/sync/drift": drift, "/api/admin/sync/recorded-outbox": { status: 503, body: {} } });
    await waitFor(() =>
      expect(screen.getByTestId("text-sync-recorded-queued").textContent).toBe("The saved queue could not be read. Refresh the page to try again."),
    );
    expect(screen.getByTestId("text-sync-recorded-queued").textContent).not.toMatch(/\d/);
    expect(screen.getByTestId("button-sync-drain")).toBeTruthy();
  });
});
