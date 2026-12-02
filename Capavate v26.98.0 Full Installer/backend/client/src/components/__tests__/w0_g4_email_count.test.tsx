import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminEmail from "@/pages/admin/Email";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/AppShell", () => ({
  PageBody: ({ children }: any) => <main>{children}</main>,
  PageHeader: ({ title, description }: any) => <header><h1>{title}</h1><p>{description}</p></header>,
}));
vi.mock("@/lib/queryClient", () => ({
  apiRequest: async () => ({ json: async () => ({ campaigns: [], total: 0 }) }),
}));
vi.mock("wouter", () => ({ Link: ({ children }: any) => <span>{children}</span> }));
afterEach(cleanup);

describe("W0-05 email template count", () => {
  it("uses the same API count for the header instead of a fixed template count", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    qc.setQueryData(["/api/admin/email/templates"], { count: 37, templates: [] });
    render(<QueryClientProvider client={qc}><AdminEmail /></QueryClientProvider>);
    expect(screen.getByText(/Production email campaigns/).textContent).toContain("37 system templates");
    expect(screen.queryByText(/15 system templates/)).toBeNull();
  });

  it("does not invent a count while loading or after an unavailable response", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, queryFn: async () => { throw new Error("Unavailable"); } } } });
    render(<QueryClientProvider client={qc}><AdminEmail /></QueryClientProvider>);
    expect(screen.getByText(/Production email campaigns/).textContent).not.toMatch(/\d+ system templates/);
    await waitFor(() => expect(qc.getQueryState(["/api/admin/email/templates"])?.status).toBe("error"));
    expect(screen.getByText(/Production email campaigns/).textContent).not.toMatch(/\d+ system templates/);
  });
});
