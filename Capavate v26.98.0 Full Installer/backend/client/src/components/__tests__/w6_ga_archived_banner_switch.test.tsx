/**
 * Fix release v26.87.0 · W6-NEW-01 — the archived-workspace banner offers
 * "Switch company" beside Reactivate only when the founder owns more than one
 * company. The banner copy and the Reactivate control are unchanged.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getQueryFn } from "@/lib/queryClient";

vi.mock("@/lib/useActiveCompany", () => ({ useActiveCompanyId: () => "co_archived" }));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return { ...actual, Link: ({ children, ...rest }: { children?: unknown }) => <a {...(rest as object)}>{children as never}</a> };
});

import { ArchivedWorkspaceBanner } from "../ArchivedWorkspaceBanner";

function serve(companies: Array<{ companyId: string }>) {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    const body = url.includes("/api/founder/workspace/archive-status")
      ? { ok: true, archiveStatus: "archived", archivedAt: "2026-11-01T12:00:00.000Z", archiveRetentionUntil: "2034-11-01T12:00:00.000Z" }
      : companies;
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  });
}

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, queryFn: getQueryFn({ on401: "throw" }) } } });
  return render(<QueryClientProvider client={qc}><ArchivedWorkspaceBanner /></QueryClientProvider>);
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("W6-NEW-01 — archived banner Switch company link", () => {
  it("shows Switch company to /select-company beside Reactivate when the founder owns two companies", async () => {
    serve([{ companyId: "co_archived" }, { companyId: "co_other" }]);
    mount();
    await waitFor(() => expect(screen.getByTestId("link-archived-switch-company")).toBeTruthy());
    const link = screen.getByTestId("link-archived-switch-company");
    expect(link.textContent).toBe("Switch company");
    expect(link.getAttribute("href")).toBe("/select-company");
    expect(screen.getByTestId("button-reactivate-workspace").textContent).toContain("Reactivate Workspace");
    expect(screen.getByTestId("text-archived-banner-copy").textContent).toMatch(/^Workspace archived on .+\. Reactivate to resume/);
  });

  it("shows no Switch company link for a founder with one company", async () => {
    serve([{ companyId: "co_archived" }]);
    mount();
    await waitFor(() => expect(screen.getByTestId("banner-archived-workspace")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("link-archived-switch-company")).toBeNull();
    expect(screen.getByTestId("button-reactivate-workspace")).toBeTruthy();
  });
});
