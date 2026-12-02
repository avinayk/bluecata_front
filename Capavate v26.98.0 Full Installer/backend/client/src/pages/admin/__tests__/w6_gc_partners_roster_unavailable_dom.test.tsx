/**
 * Wave 6 · ADM-02 CP · a failed partner roster read is stated, never shown as zero partners.
 * A 500 from GET /api/admin/partners renders both counts as "unavailable", Retry reads the roster again, and the
 * classification card states that the roster could not be read instead of "No partners in view."
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useSearch: () => "",
    useLocation: () => ["/admin/partners", vi.fn()],
    useRoute: () => [false, {}],
    Link: ({ href, children, ...rest }: { href?: string; children?: React.ReactNode }) => react.createElement("a", { href: href ?? "#", ...rest }, children),
  };
});
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title }: { title?: React.ReactNode }) => <h1>{title}</h1>,
  PageBody: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/admin/PartnerFunnelMetricsPanel", () => ({ PartnerFunnelMetricsPanel: () => <div /> }));

let rosterCalls = 0;
const jsonRes = (status: number, body: unknown) =>
  ({ ok: status < 400, status, statusText: String(status), headers: new Headers({ "content-type": "application/json" }), json: async () => body, text: async () => JSON.stringify(body), clone() { return this; } }) as unknown as Response;
vi.stubGlobal("fetch", vi.fn(async (input: unknown) => {
  const u = String(input);
  if (u.startsWith("/api/admin/partners")) { rosterCalls += 1; return jsonRes(500, { error: "PARTNERS_READ_FAILED" }); }
  if (u.startsWith("/api/admin/partner-classifications")) return jsonRes(200, { ok: true, classifications: [] });
  return jsonRes(200, { ok: true });
}));

import Partners from "../Partners";

afterEach(() => cleanup());

describe("ADM-02 CP · roster read failure", () => {
  it("both counts read unavailable, Retry reads again, and the classification card names the roster failure", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><Partners /></QueryClientProvider>);
    await screen.findByTestId("text-partners-error");
    expect(screen.getByText(/^Partners \(/).textContent).toContain("Partners (unavailable)");
    expect(screen.getByTestId("card-partner-classifications").textContent).toContain("Classification (unavailable)");
    expect(screen.getByTestId("card-partner-classifications").textContent).not.toMatch(/Classification \(0\)/);
    expect(screen.getByTestId("classification-roster-unavailable").textContent).toBe("The partner roster could not be read, so no classification is shown.");
    expect(screen.queryByText("No partners in view.")).toBeNull();
    const before = rosterCalls;
    fireEvent.click(screen.getByTestId("button-partners-retry"));
    await waitFor(() => expect(rosterCalls).toBe(before + 1));
  });
});
