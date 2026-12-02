/**
 * Wave 6 ADM-09 COL (LD-W6-16) — the commission-rate page no longer claims a
 * compiled-in fallback table; it says no built-in rate exists.
 */
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import AdminCommissionRates from "../AdminCommissionRates";

afterEach(() => cleanup());

describe("ADM-09 COL commission-rate description", () => {
  it("says there is no default rate and drops the fallback claim", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, queryFn: async () => ({ ok: true, rates: [] }) } } });
    render(
      <QueryClientProvider client={qc}><RoleProvider><TooltipProvider><AdminCommissionRates /></TooltipProvider></RoleProvider></QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("text-page-title").textContent).toBe("Partner Commission Rates"));
    const description = (screen.getByTestId("text-page-title").nextElementSibling as HTMLElement).textContent ?? "";
    expect(description).toContain("There is no default rate. A tier with no rate shows as not set.");
    expect(description).not.toContain("DB-driven");
    expect(description).not.toContain("0.025");
    expect(document.body.textContent).not.toContain("Avi");
    expect(document.body.textContent).not.toContain("ultimate fallback");
  });
});
