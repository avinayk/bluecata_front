import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const state = vi.hoisted(() => ({ managed: true }));
vi.mock("@/lib/queryClient", async original => {
  const actual = await original<typeof import("@/lib/queryClient")>();
  return { ...actual, apiRequest: async (method: string, url: string) => {
    if (url.startsWith("/api/guidance?")) return { json: async () => ({ ok: true,
      records: { "mark.refusal.legacy_route": { title: null, body: "DISTINCT COUNSEL: use this vehicle's Reports panel." } },
      missing: [] }) };
    if (method === "POST") throw new actual.ApiError(state.managed ? 409 : 400, "refused",
      state.managed ? "MARK_OVERRIDE_MANAGED_ROUTE_REQUIRED" : "MARK_OVERRIDE_REASON_REQUIRED", {});
    if (url === "/api/reporting/mark-overrides") return { json: async () => ({ overrides: [], approvalMode: "required" }) };
    return new Promise<never>(() => {});
  } };
});
import SpvPerformance from "../SpvPerformance";
afterEach(() => { cleanup(); state.managed = true; });
async function submit() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
    <SpvPerformance vehicleId="spv_fixture" />
  </QueryClientProvider>);
  fireEvent.click(screen.getByTestId("tab-marks"));
  fireEvent.change(screen.getByTestId("spv-marks-event-input"), { target: { value: "event_fixture" } });
  fireEvent.change(screen.getByTestId("spv-marks-value-input"), { target: { value: "123" } });
  fireEvent.change(screen.getByTestId("spv-marks-reason-input"), { target: { value: "Recorded valuation evidence." } });
  fireEvent.click(screen.getByTestId("spv-marks-submit-button"));
}
it("A-01 shows substituted approved guidance for the managed legacy-route refusal", async () => {
  await submit();
  expect(await screen.findByText("DISTINCT COUNSEL: use this vehicle's Reports panel.")).toBeTruthy();
  expect(screen.queryByText(/The override was rejected/)).toBeNull();
});
it("A-01 leaves the existing generic refusal unchanged for other legacy errors", async () => {
  state.managed = false;
  await submit();
  expect(await screen.findByText(/The override was rejected/)).toBeTruthy();
  expect(screen.queryByText("DISTINCT COUNSEL: use this vehicle's Reports panel.")).toBeNull();
});
