import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RoundNew from "../RoundNew";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getQueryFn } from "@/lib/queryClient";

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => "co_s1",
  useActiveCompany: () => ({
    isLoading: false,
    data: { company: { id: "co_s1", companyName: "S1 Synthetic", defaultCurrency: "CAD", billing: { plan: "founder_pro" } } },
  }),
}));
const calls: Array<{ method: string; url: string }> = [];
let failPreview = false;
function response(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300, status, statusText: String(status),
    json: async () => body, text: async () => JSON.stringify(body),
    clone: () => response(status, body),
  } as Response;
}
beforeEach(() => {
  calls.length = 0;
  failPreview = false;
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url), method = init?.method ?? "GET";
    calls.push({ method, url: u });
    if (u.endsWith("/invitation-preview")) {
      return response(failPreview ? 503 : 200, failPreview
        ? { message: "Synthetic preview unavailable" }
        : { preview: { html: "<h2>Test preview</h2>" + "<p>Long synthetic preview only.</p>".repeat(40) } });
    }
    if (method !== "GET") throw new Error(`Unexpected writer: ${method} ${u}`);
    if (u.includes("/profile")) return response(200, { legal: { region: "CA" } });
    if (u.includes("investor-crm")) return response(200, { contacts: [] });
    if (u.includes("/securities") || u.includes("/rounds")) return response(200, []);
    return response(200, {});
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
async function open() {
  const qc = new QueryClient({ defaultOptions: {
    queries: { retry: false, queryFn: getQueryFn({ on401: "throw" }) },
    mutations: { retry: false },
  } });
  render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><RoundNew /></TooltipProvider></RoleProvider></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button", { name: /4.*Investors/i }));
  fireEvent.click(await screen.findByTestId("button-add-manual-shareholder"));
  return screen.findByRole("dialog", { name: "Add a non-Capavate investor" });
}
describe("S1 real RoundNew manual investor dialog", () => {
  it("retains all controls after a long preview and issues no invitation/round writer", async () => {
    const dialog = await open();
    for (const id of ["first-name", "last-name", "company", "email", "check-size", "note", "stage-focus"]) {
      expect(within(dialog).getByTestId(`input-manual-${id}`)).toBeTruthy();
    }
    expect(within(dialog).getByTestId("select-manual-expiry")).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId("button-preview-manual-invite"));
    await within(dialog).findByTestId("manual-invite-email-preview");
    expect(within(dialog).getByTestId("button-confirm-manual-shareholder")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(dialog.className).toContain("max-h-[85vh]");
    const scroller = within(dialog).getByTestId("input-manual-first-name").closest(".overflow-y-auto");
    expect(scroller?.className).toContain("min-h-0");
    expect(scroller?.contains(within(dialog).getByTestId("button-confirm-manual-shareholder"))).toBe(false);
    expect(calls.filter(c => c.method !== "GET")).toEqual([
      { method: "POST", url: "/api/companies/co_s1/invitation-preview" },
    ]);
    // jsdom proves component/handler preservation, not CSS layout; Chromium is a separate gate.
  });
  it("keeps the editing draft on Cancel and reopen", async () => {
    const dialog = await open();
    fireEvent.change(within(dialog).getByTestId("input-manual-first-name"), { target: { value: "DraftName" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Add a non-Capavate investor" })).toBeNull());
    fireEvent.click(screen.getByTestId("button-add-manual-shareholder"));
    expect((await screen.findByTestId("input-manual-first-name") as HTMLInputElement).value).toBe("DraftName");
    expect(calls.filter(c => c.method !== "GET")).toEqual([]);
  });
  it("retains the footer and fields when preview rendering fails", async () => {
    failPreview = true;
    const dialog = await open();
    fireEvent.click(within(dialog).getByTestId("button-preview-manual-invite"));
    expect(await within(dialog).findByText("Could not build preview.")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(within(dialog).getByTestId("input-manual-email")).toBeTruthy();
  });
});
