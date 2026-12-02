import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { memoryLocation } from "wouter/memory-location";
import { Route, Router } from "wouter";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError } from "@/lib/queryClient";

vi.mock("@/lib/entitlement", async () => {
  const actual = await vi.importActual<typeof import("@/lib/entitlement")>("@/lib/entitlement");
  return {
    ...actual,
    RequireEntitlement: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useEntitlement: () => ({ data: { tier: "pro", features: {} }, isLoading: false, isError: false }),
  };
});
vi.mock("@/lib/realtimeSync", () => ({ useRealtimeSync: () => {} }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/AppShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/AppShell")>("@/components/AppShell");
  return {
    ...actual,
    PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    PageHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  };
});

const api = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});

import InvitationDetail from "../InvitationDetail";
import CompanyDetail from "../CompanyDetail";

const CO = "co_s2b1";
const ROW = { id: "file_s2b1", name: "Current plan.pdf", uploadedAt: "2026-01-01T00:00:00Z", sizeBytes: 1200 };
const EMPTY = "No documents shared yet.";
type Surface = "invitation" | "company";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
function response(value: unknown) {
  return { ok: true, status: 200, json: async () => value, text: async () => JSON.stringify(value) } as Response;
}
function mount(surface: Surface, read: () => Promise<unknown>) {
  api.mockReset();
  api.mockImplementation(async (...args: unknown[]) => {
    const url = args.find(a => typeof a === "string" && a.startsWith("/api/")) as string | undefined;
    if (url?.startsWith("/api/dataroom?")) return response(await read());
    return response({});
  });
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Infinity,
        staleTime: Infinity,
        refetchOnMount: false,
        queryFn: async ({ queryKey }) => queryKey[0] === "/api/companies"
          ? { id: CO, name: "Company S2B1", sector: "software", stage: "seed" } : [],
      },
      mutations: { retry: false },
    },
  });
  let rendered;
  if (surface === "invitation") {
    qc.setQueryData(["/api/investor/invitations", "inv_s2b1"], {
      id: "inv_s2b1", status: "accepted", state: "accepted",
      company: { id: CO, name: "Company S2B1" },
      round: { id: "round_s2b1", name: "Seed", type: "priced_round", status: "open" },
    });
    const { hook } = memoryLocation({ path: "/investor/invitations/inv_s2b1?tab=dataroom" });
    rendered = render(
      <QueryClientProvider client={qc}><RoleProvider><Router hook={hook}>
        <Route path="/investor/invitations/:id" component={InvitationDetail} />
      </Router></RoleProvider></QueryClientProvider>,
    );
  } else {
    window.history.pushState({}, "", `/investor/companies/${CO}?tab=documents`);
    rendered = render(
      <QueryClientProvider client={qc}><RoleProvider><TooltipProvider>
        <CompanyDetail companyIdOverride={CO} />
      </TooltipProvider></RoleProvider></QueryClientProvider>,
    );
  }
  const prefix = surface === "invitation" ? "dr" : "doc";
  const unavailable = surface === "invitation" ? "note-dataroom-unavailable" : "note-company-dataroom-unavailable";
  const retry = surface === "invitation" ? "button-retry-dataroom" : "button-retry-company-dataroom";
  return { ...rendered, qc, prefix, unavailable, retry };
}
afterEach(() => cleanup());

for (const surface of ["invitation", "company"] as const) {
  describe(`S2B-1 ${surface} data-room truth`, () => {
    it("distinguishes pending, genuine 200 empty and a successful row", async () => {
      const pending = deferred<unknown>();
      const m = mount(surface, () => pending.promise);
      await waitFor(() => expect(m.container.querySelector(`[data-testid="row-${m.prefix}-loading"]`)).toBeTruthy());
      expect(m.container.textContent).not.toContain(EMPTY);
      pending.resolve([]);
      await waitFor(() => expect(m.container.querySelector(`[data-testid="row-${m.prefix}-empty"]`)).toBeTruthy());
      expect(m.container.textContent).toContain(EMPTY);
      const rowRead = vi.fn(async () => [ROW]);
      api.mockImplementation(async (...args: unknown[]) => {
        const url = args.find(a => typeof a === "string" && a.startsWith("/api/")) as string | undefined;
        return response(url?.startsWith("/api/dataroom?") ? await rowRead() : {});
      });
      await m.qc.invalidateQueries({ queryKey: ["/api/dataroom", CO] });
      await waitFor(() => expect(m.container.querySelector(`[data-testid="row-${m.prefix}-${ROW.id}"]`)).toBeTruthy());
      expect(m.container.textContent).not.toContain(EMPTY);
    });

    for (const status of [403, 404, 503]) {
      it(`does not turn HTTP ${status} into empty, and retry restores only fresh rows`, async () => {
        let fail = true;
        const m = mount(surface, async () => {
          if (fail) throw new ApiError(status, "sensitive SQL details", null, { ok: false });
          return [ROW];
        });
        await waitFor(() => expect(m.container.querySelector(`[data-testid="${m.unavailable}"]`)).toBeTruthy());
        expect(m.container.textContent).not.toContain(EMPTY);
        expect(m.container.textContent).not.toContain("sensitive SQL details");
        expect(m.container.textContent).toContain(status === 503 ? "temporarily unavailable" : "not available for this");
        fail = false;
        fireEvent.click(m.container.querySelector(`[data-testid="${m.retry}"]`)!);
        await waitFor(() => expect(m.container.querySelector(`[data-testid="row-${m.prefix}-${ROW.id}"]`)).toBeTruthy());
        expect(m.container.querySelector(`[data-testid="${m.unavailable}"]`)).toBeNull();
      });
    }

    it("keeps a rejected network read unavailable rather than presenting an empty data room", async () => {
      let recovered = false;
      const m = mount(surface, async () => {
        if (!recovered) throw new Error("PRIVATE_NETWORK_EXCEPTION");
        return [ROW];
      });
      await waitFor(() => expect(m.container.querySelector(`[data-testid="${m.unavailable}"]`)).toBeTruthy());
      expect(m.container.textContent).toContain("temporarily unavailable");
      expect(m.container.textContent).not.toContain(EMPTY);
      expect(m.container.textContent).not.toContain("PRIVATE_NETWORK_EXCEPTION");
      expect(m.container.querySelector(`[data-testid="row-${m.prefix}-${ROW.id}"]`)).toBeNull();
      recovered = true;
      fireEvent.click(m.container.querySelector(`[data-testid="${m.retry}"]`)!);
      await waitFor(() => expect(m.container.querySelector(`[data-testid="row-${m.prefix}-${ROW.id}"]`)).toBeTruthy());
    });

    it("rejects a malformed 200 without dropping individual malformed rows", async () => {
      const m = mount(surface, async () => [ROW, { id: "bad", name: "Missing bytes", uploadedAt: ROW.uploadedAt }]);
      await waitFor(() => expect(m.container.querySelector(`[data-testid="${m.unavailable}"]`)).toBeTruthy());
      expect(m.container.querySelector(`[data-testid="row-${m.prefix}-${ROW.id}"]`)).toBeNull();
      expect(m.container.querySelector(`[data-testid="row-${m.prefix}-empty"]`)).toBeNull();
    });

    it("masks cached rows on failed refetch, and retry replaces them from the server", async () => {
      let state: "ok" | "failed" | "new" = "ok";
      const m = mount(surface, async () => {
        if (state === "failed") throw new ApiError(503, "private details", null, { ok: false });
        return state === "new" ? [{ ...ROW, id: "fresh", name: "Fresh.pdf" }] : [ROW];
      });
      await waitFor(() => expect(m.container.querySelector(`[data-testid="row-${m.prefix}-${ROW.id}"]`)).toBeTruthy());
      state = "failed";
      await m.qc.invalidateQueries({ queryKey: ["/api/dataroom", CO] });
      await waitFor(() => expect(m.container.querySelector(`[data-testid="${m.unavailable}"]`)).toBeTruthy());
      expect(m.container.querySelector(`[data-testid="row-${m.prefix}-${ROW.id}"]`)).toBeNull();
      expect(m.container.querySelector(`[data-testid="row-${m.prefix}-empty"]`)).toBeNull();
      state = "new";
      fireEvent.click(m.container.querySelector(`[data-testid="${m.retry}"]`)!);
      await waitFor(() => expect(m.container.querySelector(`[data-testid="row-${m.prefix}-fresh"]`)).toBeTruthy());
      expect(m.container.querySelector(`[data-testid="row-${m.prefix}-${ROW.id}"]`)).toBeNull();
    });
  });
}
