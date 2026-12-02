/**
 * MSPV Wave 3 · G5 · W3-08 · the task time, budget and settings sections of the Operations panel.
 *
 * Guidance is mocked so that every record's body is its own key; a sentence on screen is therefore proof that it
 * came from a guidance record.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OperationsFiguresSection, OperationsSettingsSection } from "../OperationsFiguresSection";
import { OPERATIONS_SECTIONS, OPERATIONS_SECTION_ORDER } from "../operationsSections";

const calls = vi.hoisted(() => ({
  list: [] as Array<{ method: string; url: string; body: unknown }>,
  routes: {} as Record<string, unknown>,
  fail: new Set<string>(),
  refuse: null as null | { path: string; status: number; code: string; payload: Record<string, unknown> },
}));

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      calls.list.push({ method, url, body });
      if (url.startsWith("/api/guidance")) {
        const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
        // records with figures keep their placeholders visible so the test can see the figure was passed in (fix round 1, review C7)
        const bodyOf = (k: string) => (k === "operations.time.total" ? "[operations.time.total {ms}]" : k === "operations.time.not_instrumented_jobs" ? "[operations.time.not_instrumented_jobs {jobs}]" : `[${k}]`);
        const records = Object.fromEntries(keys.map((k) => [k, { body: bodyOf(k), title: null, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 }]));
        return { json: async () => ({ ok: true, records, missing: [] }) };
      }
      const path = url.split("?")[0];
      if (method === "POST" && calls.refuse && path.endsWith(calls.refuse.path)) throw new actual.ApiError(calls.refuse.status, "refused", calls.refuse.code, calls.refuse.payload);
      if (calls.fail.has(`${method} ${path}`)) throw new actual.ApiError(503, "unavailable", "OPERATIONS_UNAVAILABLE", { error: "OPERATIONS_UNAVAILABLE" });
      const hit = calls.routes[`${method} ${path}`];
      if (hit === undefined) throw new Error(`unrouted ${method} ${path}`);
      return { json: async () => hit };
    },
  };
});

afterEach(() => { cleanup(); calls.list = []; calls.routes = {}; calls.fail.clear(); calls.refuse = null; });
const mount = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const GET = "GET /api/partner/me/spv/s1/operations";
const POST = "POST /api/partner/me/spv/s1/operations/settings";
const taskTime = (over: Record<string, unknown> = {}) => ({ state: "measured", measuredMs: 1500, byTask: [{ task: "wind_down_readiness_daily", count: 3, failed: 1, totalMs: 1500 }], instrumentedJobs: ["wind_down_readiness_daily"], notInstrumentedJobs: ["filing_reminders"], sourceRefs: [], ...over });
const budget = (over: Record<string, unknown> = {}) => ({ state: "within", hoursBudget: 40, manualMinutes: 120, measuredMinutes: 0.025, usedHours: 2.00041666, cost: { amountMinor: 20004, currency: "CAD" }, sourceRefs: [], ...over });
const view = (over: Record<string, unknown> = {}) => ({ spvId: "s1", settings: { hourlyCostMinor: 10000, currency: "CAD", hoursBudget: 40, updatedAt: "2026-11-01T00:00:00Z", updatedBy: "u1" }, taskTime: taskTime(), budget: budget(), ...over });
const operations = (v: unknown = view()) => ({ ok: true, operations: { state: "available", value: v, sourceRefs: [] } });
const text = (id: string) => screen.getByTestId(id).textContent ?? "";
const noop = { spvId: "s1", canWrite: true };

describe("operations figures section", () => {
  it("shows the measured task time and the budget figures exactly as the server returns them, with guidance sentences", async () => {
    calls.routes[GET] = operations();
    mount(<OperationsFiguresSection {...noop} />);
    await screen.findByTestId("operations-time-state");
    await waitFor(() => expect(text("operations-time-state")).toBe("[operations.time.what]"));
    await waitFor(() => expect(text("operations-time-total")).toBe("[operations.time.total 1500]"));
    expect(text("operations-time-wind_down_readiness_daily")).toBe("wind_down_readiness_daily311500");
    expect(text("operations-time-not-instrumented-jobs")).toBe("[operations.time.not_instrumented_jobs filing_reminders]");
    await waitFor(() => expect(text("operations-budget-state")).toBe("[operations.budget.within]"));
    expect(text("operations-budget-hours")).toBe("40");
    expect(text("operations-budget-manual")).toBe("120");
    expect(text("operations-budget-measured")).toBe("0.025");
    expect(text("operations-budget-used")).toBe("2.00041666");
    expect(text("operations-budget-cost")).toContain("200.04");
  });

  it("states that nothing is recorded or that no job reports timings, with the record for that state and no zero", async () => {
    calls.routes[GET] = operations(view({ taskTime: taskTime({ state: "none_recorded", measuredMs: 0, byTask: [] }) }));
    mount(<OperationsFiguresSection {...noop} />);
    await screen.findByTestId("operations-time-state");
    await waitFor(() => expect(text("operations-time-state")).toBe("[operations.time.none_recorded]"));
    expect(screen.queryByTestId("operations-time-total")).toBeNull();
    expect(screen.queryByTestId("operations-time-table")).toBeNull();
    cleanup();
    calls.routes[GET] = operations(view({ taskTime: taskTime({ state: "not_instrumented", measuredMs: 0, byTask: [], instrumentedJobs: [] }) }));
    mount(<OperationsFiguresSection {...noop} />);
    await waitFor(() => expect(screen.getByTestId("operations-time-state").textContent).toBe("[operations.time.not_instrumented]"));
    expect(screen.queryByTestId("operations-time-total")).toBeNull();
  });

  it("names the budget states with their records and gives the optional cost sentence when no cost is set", async () => {
    calls.routes[GET] = operations(view({ budget: budget({ state: "exceeded", cost: null }) }));
    mount(<OperationsFiguresSection {...noop} />);
    await screen.findByTestId("operations-budget-state");
    await waitFor(() => expect(text("operations-budget-state")).toBe("[operations.budget.alert]"));
    await waitFor(() => expect(text("operations-budget-cost-optional")).toBe("[operations.cost.optional]"));
    cleanup();
    calls.routes[GET] = operations(view({ budget: budget({ state: "not_set", hoursBudget: null, cost: null }) }));
    mount(<OperationsFiguresSection {...noop} />);
    await waitFor(() => expect(screen.getByTestId("operations-budget-state").textContent).toBe("[operations.budget.not_set]"));
    expect(text("operations-budget-hours")).toBe("Not set");
  });

  it("shows the word unavailable, never a zero, when the server could not read the section", async () => {
    calls.routes[GET] = { ok: true, operations: { state: "unavailable", reason: "source_read_failed", sourceRefs: [] } };
    mount(<OperationsFiguresSection {...noop} />);
    await screen.findByTestId("operations-figures-unavailable");
    expect(text("operations-figures-unavailable-word")).toBe("unavailable");
    await waitFor(() => expect(text("operations-figures-unavailable")).toContain("[operations.unavailable]"));
    expect(screen.queryByTestId("operations-time-total")).toBeNull();
    expect(screen.queryByTestId("operations-budget-used")).toBeNull();
  });

  it("shows the shared unavailable state with a retry when the read fails or the payload has the wrong shape", async () => {
    calls.fail.add(GET);
    mount(<OperationsFiguresSection {...noop} />);
    await screen.findByTestId("operations-figures-unavailable");
    cleanup();
    calls.fail.clear();
    calls.routes[GET] = { ok: true, operations: { state: "available", value: { spvId: "s1", settings: null, taskTime: { state: "bogus" }, budget: budget() } } };
    mount(<OperationsFiguresSection {...noop} />);
    await screen.findByTestId("operations-figures-unavailable");
    calls.routes[GET] = operations();
    fireEvent.click(screen.getByTestId("read-retry"));
    await screen.findByTestId("operations-time-state");
  });

  it("has no payment control", async () => {
    calls.routes[GET] = operations();
    mount(<OperationsFiguresSection {...noop} />);
    await screen.findByTestId("operations-time-state");
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(document.body.textContent ?? "").not.toMatch(/\b(pay now|pay|checkout|card number|invoice)\b/i);
  });
});

describe("operations settings section", () => {
  it("is absent without the operations_settings capability, even when the presentation flag allows writing", async () => {
    calls.routes[GET] = operations();
    mount(<OperationsSettingsSection spvId="s1" canWrite={true} can={(c) => c === "operations_read"} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("operations-settings")).toBeNull();
    expect(screen.queryByTestId("operations-settings-form")).toBeNull();
    cleanup();
    mount(<OperationsSettingsSection spvId="s1" canWrite={true} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("operations-settings-form")).toBeNull();
  });

  it("starts from the stored settings, posts the three fields and confirms with the saved sentence", async () => {
    calls.routes[GET] = operations();
    calls.routes[POST] = { ok: true };
    mount(<OperationsSettingsSection spvId="s1" canWrite={false} can={(c) => c === "operations_settings"} />);
    await screen.findByTestId("operations-settings-form");
    await waitFor(() => expect(text("operations-settings-what")).toBe("[operations.settings.what]"));
    expect((screen.getByTestId("operations-settings-hours") as HTMLInputElement).value).toBe("40");
    expect((screen.getByTestId("operations-settings-cost") as HTMLInputElement).value).toBe("10000");
    expect((screen.getByTestId("operations-settings-currency") as HTMLInputElement).value).toBe("CAD");
    fireEvent.change(screen.getByTestId("operations-settings-hours"), { target: { value: "50" } });
    fireEvent.change(screen.getByTestId("operations-settings-currency"), { target: { value: "cad" } });
    fireEvent.click(screen.getByTestId("operations-settings-submit"));
    await screen.findByTestId("operations-settings-saved");
    await waitFor(() => expect(text("operations-settings-saved")).toBe("[operations.settings.saved]"));
    const post = calls.list.find((c) => c.method === "POST");
    expect(post?.url).toBe("/api/partner/me/spv/s1/operations/settings");
    expect(post?.body).toEqual({ hoursBudget: 50, hourlyCostMinor: 10000, currency: "CAD" });
  });

  it("sends empty fields as null and shows a refusal as the record the server names", async () => {
    calls.routes[GET] = operations(view({ settings: null }));
    mount(<OperationsSettingsSection spvId="s1" canWrite={true} can={() => true} />);
    await screen.findByTestId("operations-settings-form");
    calls.refuse = { path: "/operations/settings", status: 400, code: "OPERATIONS_SETTINGS_INVALID", payload: { ok: false, error: "OPERATIONS_SETTINGS_INVALID", guidanceKey: "operations.settings.invalid" } };
    fireEvent.click(screen.getByTestId("operations-settings-submit"));
    await screen.findByTestId("operations-settings-refusal");
    await waitFor(() => expect(text("operations-settings-refusal")).toBe("[operations.settings.invalid]"));
    expect(calls.list.find((c) => c.method === "POST")?.body).toEqual({ hoursBudget: null, hourlyCostMinor: null, currency: null });
    expect(screen.queryByTestId("operations-settings-saved")).toBeNull();
  });

  it("falls back to the shared managed error sentence when the refusal names no record", async () => {
    calls.routes[GET] = operations();
    mount(<OperationsSettingsSection spvId="s1" canWrite={true} can={() => true} />);
    await screen.findByTestId("operations-settings-form");
    calls.refuse = { path: "/operations/settings", status: 403, code: "VEHICLE_CAPABILITY_SPONSOR_ONLY", payload: { error: "VEHICLE_CAPABILITY_SPONSOR_ONLY" } };
    fireEvent.click(screen.getByTestId("operations-settings-submit"));
    await screen.findByTestId("managed-error");
    await waitFor(() => expect(text("managed-error")).toBe("[managed_error.vehicle_capability_sponsor_only]"));
  });

  it("has no payment control", async () => {
    calls.routes[GET] = operations();
    mount(<OperationsSettingsSection spvId="s1" canWrite={true} can={() => true} />);
    await screen.findByTestId("operations-settings-form");
    const labels = screen.getAllByRole("button").map((b) => b.textContent);
    expect(labels).toEqual(["Save settings"]);
  });
});

describe("operations panel registration", () => {
  it("lists the two sections after the administrator section, each with a component", () => {
    const order = [...OPERATIONS_SECTION_ORDER];
    expect(order.slice(-3)).toEqual(["administrator", "operations_figures", "operations_settings"]);
    expect(OPERATIONS_SECTIONS.operations_figures).toBe(OperationsFiguresSection);
    expect(OPERATIONS_SECTIONS.operations_settings).toBe(OperationsSettingsSection);
    for (const key of order) expect(OPERATIONS_SECTIONS[key], key).toBeDefined();
  });
});
