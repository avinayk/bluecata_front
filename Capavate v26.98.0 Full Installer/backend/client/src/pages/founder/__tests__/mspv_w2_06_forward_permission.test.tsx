import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const state = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body?: unknown }>, draftWording: false,
}));
vi.mock("@/lib/useActiveCompany", () => ({ useActiveCompanyId: () => "issuer" }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title }: { title: string }) => <header><h1>{title}</h1></header>,
  PageBody: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/lib/queryClient", async original => {
  const actual = await original<typeof import("@/lib/queryClient")>();
  return { ...actual, apiRequest: async (method: string, url: string, body?: unknown) => {
    state.calls.push({ method, url, body });
    if (url.startsWith("/api/guidance")) {
      const keys = new URL(url, "http://fixture").searchParams.get("keys")!.split(",");
      return { json: async () => ({ ok: true, missing: [], records: Object.fromEntries(keys
        .filter(key => !state.draftWording || key !== "report.forward.issuer_permission")
        .map(key => [key, { body: key === "report.forward.issuer_permission" ? "DISTINCT ISSUER FORWARDING PERMISSION" : `DISTINCT:${key}`, title: null, version: 1 }])) }) };
    }
    if (url.endsWith("/recipients")) return { json: async () => [{ userId: "vehicle", name: "Vehicle recipient", email: null, ownershipPct: null }] };
    if (method === "POST") return { json: async () => ({ recipientCount: 1, sentCount: 1, failedCount: 0 }) };
    return { json: async () => [{ id: "report", companyId: "issuer", template: "quarterly_update", title: "Recorded report",
      period: "2026-H2", status: "draft", sentAt: null, recipients: [], recipientsCount: 0, sections: [],
      readReceipts: [], schedule: null, metricsSnapshot: null }] };
  } };
});
import Reports from "../Reports";
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false,
    queryFn: async () => ({ id: "founder", displayName: "Founder" }) } } });
  return render(<QueryClientProvider client={client}><Reports /></QueryClientProvider>);
}
async function open() {
  mount(); fireEvent.click(await screen.findByTestId("button-send-report"));
  const control = await screen.findByTestId("vehicle-forward-permission");
  await waitFor(() => expect((screen.getByTestId("button-confirm-send") as HTMLButtonElement).disabled).toBe(false));
  return within(control).getByRole("checkbox");
}
afterEach(() => { cleanup(); state.calls = []; state.draftWording = false; });

it("starts issuer forwarding unticked and sending to a vehicle does not imply permission", async () => {
  const checkbox = await open();
  expect(checkbox.getAttribute("aria-checked")).toBe("false");
  fireEvent.click(screen.getByTestId("button-confirm-send"));
  await waitFor(() => expect(state.calls.find(call => call.method === "POST")?.body)
    .toEqual({ recipients: ["vehicle"], vehicleForwardPermitted: false }));
});
it("sends an explicit true flag only after the founder chooses the guidance-backed permission", async () => {
  const checkbox = await open();
  expect(screen.getByText("DISTINCT ISSUER FORWARDING PERMISSION")).toBeTruthy();
  fireEvent.click(checkbox);
  fireEvent.click(screen.getByTestId("button-confirm-send"));
  await waitFor(() => expect(state.calls.find(call => call.method === "POST")?.body)
    .toEqual({ recipients: ["vehicle"], vehicleForwardPermitted: true }));
});
it("leaves ordinary sending available but cannot grant forwarding while its wording is draft", async () => {
  state.draftWording = true;
  const checkbox = await open();
  expect((checkbox as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByTestId("button-confirm-send"));
  await waitFor(() => expect(state.calls.find(call => call.method === "POST")?.body)
    .toEqual({ recipients: ["vehicle"], vehicleForwardPermitted: false }));
});
