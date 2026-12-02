import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const state = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body?: unknown }>,
  failed: true, empty: false, jobsDisabled: true, refuse: false,
}));
vi.mock("@/lib/queryClient", async original => {
  const actual = await original<typeof import("@/lib/queryClient")>();
  return { ...actual, apiRequest: async (method: string, url: string, body?: unknown) => {
    state.calls.push({ method, url, body });
    if (url.startsWith("/api/guidance")) {
      const keys = new URL(url, "http://fixture").searchParams.get("keys")!.split(",");
      return { json: async () => ({ ok: true, missing: [], records: Object.fromEntries(keys.map(key => [key, {
        body: key === "vehicle_events.ui.cycle" ? "COUNTS {commits}/{updates}/{delivered}/{failed}"
          : key === "vehicle_events.ui.skipped" ? "SKIPPED {count}" : `DISTINCT:${key}`, title: null, version: 1,
      }])) }) };
    }
    if (state.refuse) throw new actual.ApiError(409, "raw failure not for display", "VEHICLE_EVENT_DELIVERY_NOT_FAILED", {
      guidanceKey: "vehicle_events.admin.delivery_not_failed",
    });
    if (method === "GET") return { json: async () => ({ jobsDisabled: state.jobsDisabled, skippedCollectiveOnly: 7,
      events: state.empty ? [] : [{ id: "outbox_1", event_type: "round_priced", issuer_company_id: "issuer_1", created_at: "2026-11-01",
        delivery_id: "delivery_1", consumer_key: "issuer_activity_v1", vehicle_id: "vehicle_1",
        delivery_status: state.failed ? "failed" : "pending", attempts: 5, last_error: "RECORDED_FAILURE",
        payload_json: JSON.stringify({ title: "PRIVATE ISSUER UPDATE BODY" }),
      }] }) };
    if (url.endsWith("/run")) return { json: async () => ({
      harvest: { captableCommits: 3, roundUpdates: 2, skipped: 1 }, fanOut: { events: 5, deliveries: 6 },
      drain: { delivered: 4, retried: 1, failed: 0 }, notices: { attempted: 1, sent: 1, stillHeld: 0 },
    }) };
    state.failed = false;
    return { json: async () => ({ ok: true }) };
  } };
});
vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title: string; description?: string }) => <header><h1>{title}</h1><p>{description}</p></header>,
  PageBody: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
import VehicleEvents, { VEHICLE_EVENTS_PAGE_GUIDANCE_KEYS } from "../VehicleEvents";
const label = (key: string) => `DISTINCT:vehicle_events.ui.${key}`;
function mount() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><VehicleEvents /></QueryClientProvider>);
}
afterEach(() => { cleanup(); state.calls = []; state.failed = true; state.empty = false; state.jobsDisabled = true; state.refuse = false; });

it("uses substituted guidance, displays the actual jobs-off flag and never renders arbitrary event payloads", async () => {
  mount();
  await screen.findByTestId("vehicle-event-delivery_1");
  expect(screen.getByTestId("vehicle-events-jobs-off").textContent).toBe("DISTINCT:vehicle_events.admin.jobs_off");
  expect(screen.getByText("SKIPPED 7")).toBeTruthy();
  expect(screen.queryByText("PRIVATE ISSUER UPDATE BODY")).toBeNull();
  expect(state.calls.some(call => call.url.startsWith("/api/guidance") && VEHICLE_EVENTS_PAGE_GUIDANCE_KEYS.every(
    key => new URL(call.url, "http://fixture").searchParams.get("keys")!.split(",").includes(key)))).toBe(true);
});
it("filters deliveries by the existing status and eventType query", async () => {
  mount(); await screen.findByTestId("vehicle-event-delivery_1");
  fireEvent.change(screen.getByLabelText(label("status")), { target: { value: "failed" } });
  fireEvent.change(screen.getByLabelText(label("type")), { target: { value: "round_priced" } });
  await waitFor(() => expect(state.calls.some(call => call.url === "/api/admin/vehicle-events?status=failed&eventType=round_priced")).toBe(true));
});
it("runs only on a deliberate click and renders the returned cycle counts", async () => {
  mount(); await screen.findByTestId("vehicle-event-delivery_1");
  expect(state.calls.some(call => call.method === "POST")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: label("run") }));
  await waitFor(() => expect(screen.getByTestId("vehicle-cycle-result").textContent).toBe("COUNTS 3/2/4/0"));
  expect(state.calls.find(call => call.url.endsWith("/run"))?.body).toEqual({});
});
it("requires a nonblank reason to retry a failed delivery and does not run a cycle implicitly", async () => {
  mount(); await screen.findByTestId("vehicle-event-delivery_1");
  expect((screen.getByRole("button", { name: label("retry") }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText(label("reason")), { target: { value: "The underlying cause has been corrected." } });
  fireEvent.click(screen.getByRole("button", { name: label("retry") }));
  await waitFor(() => expect(state.calls.find(call => call.url.endsWith("/delivery_1/retry"))?.body)
    .toEqual({ reason: "The underlying cause has been corrected." }));
  expect(state.calls.some(call => call.url.endsWith("/run"))).toBe(false);
  await waitFor(() => expect(screen.queryByRole("button", { name: label("retry") })).toBeNull());
});
it("distinguishes an empty result and does not claim jobs are off when they are on", async () => {
  state.empty = true; state.jobsDisabled = false; mount();
  expect(await screen.findByText(label("empty"))).toBeTruthy();
  expect(screen.queryByTestId("vehicle-events-jobs-off")).toBeNull();
});
it("shows a named refusal from the server as guidance rather than a raw error", async () => {
  state.refuse = true; mount();
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("DISTINCT:vehicle_events.admin.delivery_not_failed"));
  expect(screen.queryByText("raw failure not for display")).toBeNull();
});
