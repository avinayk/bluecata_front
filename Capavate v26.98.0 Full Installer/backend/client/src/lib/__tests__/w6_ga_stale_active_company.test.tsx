/**
 * Fix release v26.87.0 · CAP-01 (b) — the client moves off a stale active
 * company once, to a company the session lists, and says so. A plain 404
 * COMPANY_NOT_FOUND from another route no longer activates anything.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const toastSpy = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ toast: (...args: unknown[]) => toastSpy(...args), useToast: () => ({ toast: toastSpy, toasts: [] }) }));

import { apiRequest, getQueryFn, tryRecoverFromStaleActiveCompany } from "@/lib/queryClient";
import { useActiveCompany } from "@/lib/useActiveCompany";

type Call = { url: string; method: string };
let calls: Call[] = [];

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function serve(routes: (url: string, method: string) => Response) {
  calls = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();
    calls.push({ url, method });
    return routes(url, method);
  });
}

const activations = () => calls.filter((c) => c.method === "POST" && /\/activate$/.test(c.url));

function Probe() {
  useActiveCompany();
  return null;
}

function mountTwice() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, queryFn: getQueryFn({ on401: "throw" }) } } });
  return render(
    <QueryClientProvider client={qc}>
      <Probe />
      <Probe />
    </QueryClientProvider>,
  );
}

beforeEach(() => { toastSpy.mockReset(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("CAP-01 (b) — stale active company recovery", () => {
  it("activates once, with a company in founder.companies that is not the stale id, and toasts once (two hook instances)", async () => {
    const me = {
      isAuthed: true,
      founder: {
        activeCompanyId: "co_b",
        companies: [{ companyId: "co_b", companyName: "Bravo Labs" }, { companyId: "co_c", companyName: "Charlie Co" }],
      },
    };
    serve((url, method) => {
      if (url.endsWith("/api/founder/active-company")) {
        return json(200, { activeCompanyId: "co_stale_1", company: null, stale: { companyId: "co_stale_1", companyName: "Alpha Inc" } });
      }
      if (url.endsWith("/api/auth/me")) return json(200, me);
      if (method === "POST" && url.endsWith("/activate")) return json(200, { ok: true });
      return json(200, {});
    });
    mountTwice();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(activations()).toHaveLength(1);
    const activated = activations()[0]!.url.match(/companies\/([^/]+)\/activate$/)![1];
    expect(me.founder.companies.map((c) => c.companyId)).toContain(activated);
    expect(activated).not.toBe("co_stale_1");
    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(toastSpy.mock.calls[0]![0]).toEqual({
      title: "Company changed",
      description: "You were on Alpha Inc, which is no longer available. You are now viewing Bravo Labs.",
    });
  });

  it("uses the unknown-company sentence when the stale company has no name on record", async () => {
    serve((url, method) => (method === "POST" ? json(200, { ok: true }) : json(200, {})));
    const out = await tryRecoverFromStaleActiveCompany(
      { companyId: "co_stale_2", companyName: null },
      { founder: { activeCompanyId: "co_stale_2", companies: [{ companyId: "co_d", companyName: "Delta" }] } },
    );
    expect(out).toBe("co_d");
    expect(toastSpy.mock.calls[0]![0]).toEqual({
      title: "Company changed",
      description: "The company you were on is no longer available. You are now viewing Delta.",
    });
  });

  it("a failed activate toasts the server message and is not retried", async () => {
    serve((url, method) => (method === "POST"
      ? json(404, { ok: false, error: "COMPANY_NOT_FOUND", message: "Company co_e not found." })
      : json(200, {})));
    const stale = { companyId: "co_stale_3", companyName: "Gone Co" };
    const me = { founder: { activeCompanyId: null, companies: [{ companyId: "co_e", companyName: "Echo" }] } };
    expect(await tryRecoverFromStaleActiveCompany(stale, me)).toBeNull();
    expect(await tryRecoverFromStaleActiveCompany(stale, me)).toBeNull();
    expect(activations()).toHaveLength(1);
    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(toastSpy.mock.calls[0]![0]).toMatchObject({ title: "Company could not be changed", description: "We could not move you to another company. Refresh the page to try again." });
  });

  it("does nothing when the session still lists the stale id", async () => {
    serve(() => json(200, {}));
    const out = await tryRecoverFromStaleActiveCompany(
      { companyId: "co_f", companyName: "Foxtrot" },
      { founder: { activeCompanyId: "co_f", companies: [{ companyId: "co_f", companyName: "Foxtrot" }] } },
    );
    expect(out).toBeNull();
    expect(activations()).toHaveLength(0);
    expect(toastSpy).not.toHaveBeenCalled();
  });

  it("a plain 404 COMPANY_NOT_FOUND from another route no longer activates anything", async () => {
    serve((url) => {
      if (url.endsWith("/api/auth/me")) return json(200, { isAuthed: true, founder: { companies: [{ companyId: "co_g", companyName: "Golf" }] } });
      return json(404, { ok: false, error: "COMPANY_NOT_FOUND", message: "Company co_x not found." });
    });
    await expect(apiRequest("GET", "/api/companies/co_x/profile")).rejects.toMatchObject({ status: 404 });
    await Promise.resolve(getQueryFn({ on401: "throw" })({ queryKey: ["/api/companies/co_x/profile"] } as never)).catch(() => null);
    expect(activations()).toHaveLength(0);
    expect(calls.some((c) => c.url.endsWith("/api/auth/me"))).toBe(false);
  });
});
