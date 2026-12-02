/**
 * MSPV Wave 3 · G5 · W3-08 · the administrator compliance console and the scheduled jobs page.
 *
 * Guidance is mocked so that every record's body is its own key; a sentence on screen is therefore proof that it
 * came from a guidance record. The console cell sentences (fix round 1, review C7) are the exception: their bodies
 * are read from the Wave 3 seed input so the figures are asserted exactly as an administrator would read them.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Console from "../../../../pages/admin/Console";
import Schedulers from "../../../../pages/admin/Schedulers";

const calls = vi.hoisted(() => ({
  list: [] as Array<{ method: string; url: string; body: unknown }>,
  routes: {} as Record<string, unknown>,
  refuse: null as null | { path: string; status: number; code: string; payload: Record<string, unknown> },
}));
const seededCellBodies = vi.hoisted(() => {
  const { readFileSync: read } = require("node:fs") as typeof import("node:fs");
  const { resolve: res } = require("node:path") as typeof import("node:path");
  const rows = JSON.parse(read(res(process.cwd(), "scripts/guidance/seed_inputs/wave3/items/W3-08.json"), "utf8")) as Array<{ key: string; audience: string; body: string }>;
  return Object.fromEntries(rows.filter((r) => r.key.startsWith("console.cell.") && r.audience === "admin").map((r) => [r.key, r.body]));
});

vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title: string; description?: string }) => <header><h1>{title}</h1><p data-testid="page-description">{description}</p></header>,
  PageBody: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      calls.list.push({ method, url, body });
      if (url.startsWith("/api/guidance")) {
        const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
        const records = Object.fromEntries(keys.map((k) => [k, { body: seededCellBodies[k] ?? `[${k}]`, title: null, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 }]));
        return { json: async () => ({ ok: true, records, missing: [] }) };
      }
      if ((method === "POST" || method === "PUT") && calls.refuse && url.endsWith(calls.refuse.path)) throw new actual.ApiError(calls.refuse.status, "refused", calls.refuse.code, calls.refuse.payload);
      const hit = calls.routes[`${method} ${url}`] ?? (method === "GET" && url === "/api/admin/mspv/config" ? { ok: true, keys: [] } : undefined);
      if (hit === undefined) throw new Error(`unrouted ${method} ${url}`);
      return { json: async () => (typeof hit === "function" ? (hit as () => unknown)() : hit) };
    },
  };
});

afterEach(() => { cleanup(); calls.list = []; calls.routes = {}; calls.refuse = null; });
const mount = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const text = (id: string) => screen.getByTestId(id).textContent ?? "";

const avail = <T,>(value: T, sourceRefs: string[] = []) => ({ state: "available", value, sourceRefs });
const unavail = { state: "unavailable", reason: "source_read_failed", sourceRefs: [] };
const row = (over: Record<string, unknown> = {}) => ({
  spvId: "v1", name: "Vehicle One", currency: "CAD", status: "draft",
  requirement: avail({ subjects: 7, satisfied: 4, blocked: 2, evaluationUnavailable: 1 }, ["requirement_snapshot:spv_id=v1", "requirement_evaluation:spv_id=v1"]),
  verification: avail({ subjectKinds: 3, byResult: { verified: 2, failed: 1 } }),
  filing: avail({ obligations: 5, byState: { pending: 3, filed: 2 }, pendingRules: 1, skipped: false, jobsOff: true }),
  fee: avail({ charges: 4, byCurrency: [{ currency: "CAD", charges: 4, byStatus: { due: 3, settled: 1 }, overdue: 2, totalMinor: 123456 }] }),
  review: avail({ items: 9, open: 5, openOverdue: 2, openUnassigned: 1, resolved: 3, dismissed: 1 }),
  term: avail({ state: "running", termEnd: "2031-01-10", windDownStarted: false, currentCycle: 1, openItems: 2 }),
  windDown: avail({ preparation: "prepared", evaluation: { evaluatedAt: "2026-11-01T00:00:00Z", ready: false, clear: 6, blocking: 2, unavailable: 1 } }),
  ...over,
});
const consolePayload = (rows: unknown[] = [row()], over: Record<string, unknown> = {}, total = rows.length, offset = 0) => ({
  ok: true,
  console: {
    generatedAt: "2026-11-07T00:00:00Z",
    vehicles: { total, limit: 25, offset, rows },
    unmappedIssuerIdentities: avail({ count: 12 }),
    retention: { state: "not_configured", sourceRefs: [] },
    notices: avail([]),
    schedulers: { off: false, jobs: [] },
    ...over,
  },
});
const URL0 = "GET /api/admin/mspv/console?limit=25&offset=0";

describe("compliance console", () => {
  it("shows each count exactly as the payload gives it", async () => {
    calls.routes[URL0] = consolePayload();
    mount(<Console />);
    await screen.findByTestId("console-row-v1");
    await waitFor(() => expect(text("console-v1-requirement-figure")).toContain("7 subjects, 4 satisfied, 2 blocked, 1 with the evaluation unavailable."));
    // review C4: the source rows a figure was counted from are shown under it
    expect(within(screen.getByTestId("console-v1-requirement-sources")).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["requirement_snapshot:spv_id=v1", "requirement_evaluation:spv_id=v1"]);
    expect(screen.queryByTestId("console-v1-review-sources")).toBeNull();
    expect(text("console-v1-verification-figure")).toBe("3 subject kinds; verified: 2, failed: 1.");
    expect(text("console-v1-filing-figure")).toBe("5 obligations; pending: 3, filed: 2; 1 pending rules; scheduled runs are off.");
    expect(text("console-v1-fee-figure")).toContain("4 charges.");
    expect(text("console-v1-fee-CAD")).toBe("CAD: 4 charges, 2 overdue, CAD 1,234.56; due: 3, settled: 1.");
    expect(text("console-v1-review-figure")).toBe("9 items, 5 open, 2 overdue, 1 unassigned, 3 resolved, 1 dismissed.");
    expect(text("console-v1-term-figure")).toBe("running; term end 2031-01-10; wind-down not started; cycle 1; 2 open items.");
    expect(text("console-v1-wind-down-figure")).toContain("Wind-down prepared.");
    expect(text("console-v1-wind-down-evaluation")).toBe("2026-11-01T00:00:00Z: not ready; 6 clear, 2 blocking, 1 unavailable.");
    expect(text("console-unmapped-count")).toBe("12");
    await waitFor(() => expect(text("console-unmapped")).toContain("[console.unmapped_identities]"));
    await waitFor(() => expect(text("page-description")).toBe("[console.what]"));
    expect(screen.queryByTestId("console-unavailable-note")).toBeNull();
  });

  it("shows the word unavailable for a section it could not read, never a zero, with one explanatory sentence", async () => {
    calls.routes[URL0] = consolePayload([row({ requirement: unavail, windDown: unavail, fee: unavail })], { unmappedIssuerIdentities: unavail });
    mount(<Console />);
    await screen.findByTestId("console-row-v1");
    for (const name of ["requirement", "fee", "wind-down"]) {
      await waitFor(() => expect(text(`console-v1-${name}-figure`)).toBe("unavailable"));
      expect(text(`console-v1-${name}-unavailable`)).toBe("unavailable");
    }
    expect(text("console-unmapped-unavailable")).toBe("unavailable");
    expect(screen.queryByTestId("console-unmapped-count")).toBeNull();
    await waitFor(() => expect(screen.getAllByText("[console.unavailable]")).toHaveLength(1));
    // the sections that were readable keep their figures
    expect(text("console-v1-review-figure")).toContain("9 items");
  });

  it("leads from a figure to the rows it was counted from, with each row's stored facts, and says when the rows cannot be read (fix round 3, review C4)", async () => {
    calls.routes[URL0] = consolePayload();
    calls.routes["GET /api/admin/mspv/console/v1/rows/fee"] = {
      ok: true, spvId: "v1", section: "fee",
      rows: avail({ rows: [
        { id: "mfc_1", facts: { triggerKind: "closing", currency: "CAD", amountMinor: 100000, dueAt: "2026-10-01T00:00:00.000Z", status: "due", overdue: true } },
        { id: "mfc_2", facts: { triggerKind: "manual", currency: "CAD", amountMinor: 23456, dueAt: "2027-10-01T00:00:00.000Z", status: "settled", overdue: false } },
      ] }, ["managed_fee_charge:spv_id=v1"]),
    };
    calls.routes["GET /api/admin/mspv/console/v1/rows/review"] = { ok: true, spvId: "v1", section: "review", rows: avail({ rows: [] }, ["review_queue_item:spv_id=v1"]) };
    calls.routes["GET /api/admin/mspv/console/v1/rows/term"] = { ok: true, spvId: "v1", section: "term", rows: unavail };
    mount(<Console />);
    await screen.findByTestId("console-row-v1");
    await waitFor(() => expect(text("console-v1-fee-figure")).toContain("4 charges."));
    expect(screen.queryByTestId("console-v1-fee-rows")).toBeNull();
    expect(calls.list.some((c) => c.url.includes("/rows/"))).toBe(false);
    // from the fee figure to its rows
    fireEvent.click(screen.getByTestId("console-v1-fee-rows-toggle"));
    await screen.findByTestId("console-v1-fee-rows");
    expect(calls.list.filter((c) => c.url === "/api/admin/mspv/console/v1/rows/fee")).toHaveLength(1);
    const rows = within(screen.getByTestId("console-v1-fee-rows")).getAllByRole("row");
    expect(rows[0].textContent).toBe("idtrigger kindcurrencyamount minordue atstatusoverdue");
    expect(text("console-row-source-mfc_1")).toBe("mfc_1closingCAD1000002026-10-01T00:00:00.000Zduetrue");
    expect(text("console-row-source-mfc_2")).toBe("mfc_2manualCAD234562027-10-01T00:00:00.000Zsettledfalse");
    await waitFor(() => expect(screen.getAllByText("[console.rows.what]")).toHaveLength(1));
    // the figure itself is untouched by opening the rows
    expect(text("console-v1-fee-figure")).toContain("4 charges.");
    fireEvent.click(screen.getByTestId("console-v1-fee-rows-toggle"));
    await waitFor(() => expect(screen.queryByTestId("console-v1-fee-rows")).toBeNull());
    // a figure with no contributing rows says so, never an empty table
    fireEvent.click(screen.getByTestId("console-v1-review-rows-toggle"));
    await screen.findByTestId("console-v1-review-rows-none");
    await waitFor(() => expect(text("console-v1-review-rows-none")).toBe("[console.rows.none]"));
    // rows that cannot be read are said to be unavailable while the figure stays
    fireEvent.click(screen.getByTestId("console-v1-term-rows-toggle"));
    await screen.findByTestId("console-v1-term-rows-unavailable");
    await waitFor(() => expect(text("console-v1-term-rows-unavailable")).toBe("[console.rows.unavailable]"));
    expect(text("console-v1-term-figure")).toBe("running; term end 2031-01-10; wind-down not started; cycle 1; 2 open items.");
  });

  it("records the owner's configuration keys from the console: not set, saved with its version, and a refusal stated from its record (fix round 4, LD-W3-B56)", async () => {
    calls.routes[URL0] = consolePayload();
    const keys: Array<{ key: string; kind: string; currency: string | null; value: string | number | null; version: number | null; updatedAt: string | null; sourceRef: string }> = [
      { key: "mspv.w3.retention_policy_ref", kind: "retention_policy_ref", currency: null, value: null, version: null, updatedAt: null, sourceRef: "platform_config:mspv.w3.retention_policy_ref" },
      { key: "mspv.w3.wind_down_cash_threshold_minor.CAD", kind: "wind_down_cash_threshold_minor", currency: "CAD", value: 250000, version: 2, updatedAt: "2026-11-01T00:00:00.000Z", sourceRef: "platform_config:mspv.w3.wind_down_cash_threshold_minor.CAD" },
    ];
    calls.routes["GET /api/admin/mspv/config"] = () => ({ ok: true, keys });
    calls.routes["PUT /api/admin/mspv/config/mspv.w3.retention_policy_ref"] = { ok: true, key: "mspv.w3.retention_policy_ref", value: "Counsel memo 2026-10", version: 1, updatedAt: "2026-11-07T00:00:00.000Z" };
    mount(<Console />);
    await screen.findByTestId("console-config-retention_policy_ref");
    await waitFor(() => expect(text("console-config-retention_policy_ref-current")).toBe("[console.config.not_set]"));
    expect(text("console-config-wind_down_cash_threshold_minor-CAD-current")).toBe("[console.config.current]");
    expect((screen.getByTestId("console-config-save-retention_policy_ref") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId("console-config-input-retention_policy_ref"), { target: { value: "Counsel memo 2026-10" } });
    fireEvent.click(screen.getByTestId("console-config-save-retention_policy_ref"));
    await screen.findByTestId("console-config-retention_policy_ref-saved");
    const put = calls.list.find((c) => c.method === "PUT");
    expect(put).toEqual({ method: "PUT", url: "/api/admin/mspv/config/mspv.w3.retention_policy_ref", body: { value: "Counsel memo 2026-10", expectedVersion: null } });
    // a threshold is sent as a number with the version it was read at; a stale refusal is stated from its record
    calls.refuse = { path: "/api/admin/mspv/config/mspv.w3.wind_down_cash_threshold_minor.CAD", status: 409, code: "OPERATIONS_CONFIG_STALE", payload: { guidanceKey: "console.config.stale" } };
    const getsBefore = calls.list.filter((c) => c.method === "GET" && c.url === "/api/admin/mspv/config").length;
    keys[1] = { ...keys[1], value: 275000, version: 3, updatedAt: "2026-11-06T00:00:00.000Z" }; // the server moved on since the page read version 2
    fireEvent.change(screen.getByTestId("console-config-input-wind_down_cash_threshold_minor-CAD"), { target: { value: "300000" } });
    fireEvent.click(screen.getByTestId("console-config-save-wind_down_cash_threshold_minor-CAD"));
    await screen.findByTestId("console-config-wind_down_cash_threshold_minor-CAD-refusal");
    await waitFor(() => expect(text("console-config-wind_down_cash_threshold_minor-CAD-refusal")).toBe("[console.config.stale]"));
    expect(calls.list.filter((c) => c.method === "PUT").at(-1)!.body).toEqual({ value: 300000, expectedVersion: 2 });
    // the stale refusal re-reads the keys (the server's current value and version are shown) and keeps the typed value (fix round 5, review R4-C2)
    await waitFor(() => expect(calls.list.filter((c) => c.method === "GET" && c.url === "/api/admin/mspv/config").length).toBeGreaterThan(getsBefore));
    await waitFor(() => expect(text("console-config-wind_down_cash_threshold_minor-CAD-current")).toBe("[console.config.current]"));
    expect((screen.getByTestId("console-config-input-wind_down_cash_threshold_minor-CAD") as HTMLInputElement).value).toBe("300000");
    calls.refuse = null;
    calls.routes["PUT /api/admin/mspv/config/mspv.w3.wind_down_cash_threshold_minor.CAD"] = { ok: true, key: keys[1].key, value: 300000, version: 4, updatedAt: "2026-11-07T00:00:00.000Z" };
    fireEvent.click(screen.getByTestId("console-config-save-wind_down_cash_threshold_minor-CAD"));
    await screen.findByTestId("console-config-wind_down_cash_threshold_minor-CAD-saved");
    expect(calls.list.filter((c) => c.method === "PUT").at(-1)!.body).toEqual({ value: 300000, expectedVersion: 3 });
  });

  it("shows a vehicle with no preparation as none and with no evaluation line, not as a zero count", async () => {
    calls.routes[URL0] = consolePayload([row({ windDown: avail({ preparation: "none", evaluation: null }) })]);
    mount(<Console />);
    await screen.findByTestId("console-row-v1");
    await waitFor(() => expect(text("console-v1-wind-down-figure")).toBe("No wind-down preparation recorded."));
    expect(screen.queryByTestId("console-v1-wind-down-evaluation")).toBeNull();
  });

  it("states the retention reference as not configured, as recorded with the stored reference, or as unavailable", async () => {
    calls.routes[URL0] = consolePayload();
    mount(<Console />);
    await screen.findByTestId("console-retention");
    await waitFor(() => expect(text("console-retention")).toContain("[console.retention_not_configured]"));
    expect(screen.queryByTestId("console-retention-ref")).toBeNull();
    cleanup();
    calls.routes[URL0] = consolePayload([row()], { retention: { state: "recorded", policyRef: "Counsel memo 2026-10", version: 3, sourceRefs: [] } });
    mount(<Console />);
    await waitFor(() => expect(screen.getByTestId("console-retention").textContent).toContain("[console.retention_recorded]"));
    expect(text("console-retention-ref")).toBe("Counsel memo 2026-10 (version 3)");
    cleanup();
    calls.routes[URL0] = consolePayload([row()], { retention: { state: "unavailable", reason: "source_read_failed", sourceRefs: [] } });
    mount(<Console />);
    await screen.findByTestId("console-retention-unavailable");
    expect(text("console-retention-unavailable")).toBe("unavailable");
    await waitFor(() => expect(screen.getAllByText("[console.unavailable]")).toHaveLength(1));
  });

  it("lists the kept required-components notices under their sentence and says when there are none", async () => {
    calls.routes[URL0] = consolePayload([row()], { notices: avail([{ auditId: "a1", recordedAt: "2026-10-30T10:00:00Z", difference: {} }]) });
    mount(<Console />);
    await screen.findByTestId("console-notice-a1");
    await waitFor(() => expect(text("console-notices")).toContain("[console.required_components_kept]"));
    expect(text("console-notice-a1")).toBe("2026-10-30T10:00:00Z");
    cleanup();
    calls.routes[URL0] = consolePayload();
    mount(<Console />);
    await screen.findByTestId("console-notices-none");
    await waitFor(() => expect(text("page-description")).toBe("[console.what]"));
    expect(text("console-notices")).not.toContain("[console.required_components_kept]");
  });

  it("gives the no-vehicles sentence for an empty page and the schedulers-off sentence when they are off", async () => {
    calls.routes[URL0] = consolePayload([], { schedulers: { off: true, jobs: [] } });
    mount(<Console />);
    await screen.findByTestId("console-vehicles-none");
    await waitFor(() => expect(text("console-vehicles-none")).toBe("[console.vehicles_none]"));
    await waitFor(() => expect(text("console-schedulers-off")).toBe("[scheduler.off]"));
    expect(text("console-range")).toBe("0 to 0 of 0");
  });

  it("pages through the vehicles with the stored total", async () => {
    calls.routes[URL0] = consolePayload([row()], {}, 30, 0);
    calls.routes["GET /api/admin/mspv/console?limit=25&offset=25"] = consolePayload([row({ spvId: "v26", name: "Vehicle 26" })], {}, 30, 25);
    mount(<Console />);
    await screen.findByTestId("console-row-v1");
    expect(text("console-range")).toBe("1 to 1 of 30");
    expect((screen.getByTestId("console-previous") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("console-next"));
    await screen.findByTestId("console-row-v26");
    expect(text("console-range")).toBe("26 to 26 of 30");
    expect((screen.getByTestId("console-previous") as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows the shared unavailable state when the payload has the wrong shape, and recovers on retry", async () => {
    calls.routes[URL0] = { ok: true, console: { vehicles: { rows: [] } } };
    mount(<Console />);
    await screen.findByTestId("console-read-unavailable");
    calls.routes[URL0] = consolePayload();
    fireEvent.click(screen.getByTestId("read-retry"));
    await screen.findByTestId("console-row-v1");
  });

  it("has no payment control and changes nothing", async () => {
    calls.routes[URL0] = consolePayload();
    mount(<Console />);
    await screen.findByTestId("console-row-v1");
    // the only controls are the page buttons and, per section, the read-only control that opens the rows behind the figure
    await waitFor(() => expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([...Array(7).fill("[console.rows.open]"), "Previous", "Next"]));
    for (const b of screen.getAllByRole("button")) fireEvent.click(b);
    await waitFor(() => expect(calls.list.filter((c) => c.url.includes("/rows/"))).toHaveLength(7));
    expect(calls.list.filter((c) => c.method !== "GET")).toHaveLength(0);
  });
});

const run = (over: Record<string, unknown> = {}) => ({ id: "r1", job: "j1", startedAt: "2026-11-07T01:00:00Z", endedAt: "2026-11-07T01:00:02Z", outcome: "ok", summary: "checked 3", error: null, counts: { vehicles: 3 }, instrumented: true, triggeredBy: "scheduler", ...over });
const page = (over: Record<string, unknown> = {}) => ({
  off: false,
  jobs: [
    { job: "j1", intervalMinutes: 60, instrumented: true, lastInProcess: { at: null, summary: null, error: null }, lastRun: avail(run()) },
    { job: "j2", intervalMinutes: 1440, instrumented: false, lastInProcess: { at: null, summary: null, error: null }, lastRun: avail(null) },
  ],
  recentRuns: avail([run()]),
  ...over,
});
const LIST = "GET /api/admin/mspv/schedulers";

describe("scheduled jobs page", () => {
  it("lists each job with its interval, timings state and last run, and the recent runs", async () => {
    calls.routes[LIST] = { ok: true, schedulers: page() };
    mount(<Schedulers />);
    await screen.findByTestId("scheduler-job-j1");
    await waitFor(() => expect(text("page-description")).toBe("[scheduler.what]"));
    expect(text("scheduler-job-j1")).toContain("60");
    expect(text("scheduler-timings-j1")).toBe("Reported");
    await waitFor(() => expect(text("scheduler-timings-j2")).toBe("[scheduler.not_instrumented]"));
    expect(text("scheduler-last-j1")).toBe("2026-11-07T01:00:00Z · scheduler · ok · checked 3");
    expect(text("scheduler-last-j2")).toBe("No run recorded");
    expect(text("scheduler-run-row-r1")).toContain("j1");
    expect(screen.queryByTestId("schedulers-off")).toBeNull();
  });

  it("shows the off sentence, the no-runs sentence, and the word unavailable for run records it could not read", async () => {
    calls.routes[LIST] = { ok: true, schedulers: page({ off: true, recentRuns: avail([]) }) };
    mount(<Schedulers />);
    await screen.findByTestId("schedulers-off");
    await waitFor(() => expect(text("schedulers-off")).toBe("[scheduler.off]"));
    await waitFor(() => expect(text("schedulers-recent-none")).toBe("[scheduler.runs_none]"));
    cleanup();
    calls.routes[LIST] = { ok: true, schedulers: page({ recentRuns: unavail, jobs: [{ job: "j1", intervalMinutes: 60, instrumented: true, lastInProcess: { at: null, summary: null, error: null }, lastRun: unavail }] }) };
    mount(<Schedulers />);
    await screen.findByTestId("schedulers-recent-unavailable");
    expect(text("schedulers-recent-unavailable")).toBe("unavailable");
    expect(text("scheduler-last-j1")).toBe("unavailable");
  });

  it("runs a job on demand and shows the done sentence, then refreshes the list from the response", async () => {
    calls.routes[LIST] = { ok: true, schedulers: page({ recentRuns: avail([]) }) };
    calls.routes["POST /api/admin/mspv/jobs/j1/run"] = { ok: true, job: "j1", instrumented: true, result: { ran: true, summary: "checked 3", error: null }, schedulers: page() };
    mount(<Schedulers />);
    await screen.findByTestId("scheduler-run-j1");
    expect(screen.getByTestId("schedulers-recent-none")).toBeTruthy();
    fireEvent.click(screen.getByTestId("scheduler-run-j1"));
    await screen.findByTestId("schedulers-run-result");
    await waitFor(() => expect(text("schedulers-run-result")).toBe("j1: [scheduler.run.done]"));
    await screen.findByTestId("scheduler-run-row-r1");
    expect(calls.list.find((c) => c.method === "POST")?.url).toBe("/api/admin/mspv/jobs/j1/run");
  });

  it("shows the overlap sentence when the job was already running and the failed sentence when the run failed", async () => {
    calls.routes[LIST] = { ok: true, schedulers: page() };
    calls.routes["POST /api/admin/mspv/jobs/j1/run"] = { ok: true, job: "j1", instrumented: true, result: { ran: false, summary: null, error: "overlap_skipped" }, schedulers: page() };
    calls.routes["POST /api/admin/mspv/jobs/j2/run"] = { ok: true, job: "j2", instrumented: false, result: { ran: true, summary: null, error: "boom" }, schedulers: page() };
    mount(<Schedulers />);
    fireEvent.click(await screen.findByTestId("scheduler-run-j1"));
    await waitFor(() => expect(screen.getByTestId("schedulers-run-result").textContent).toBe("j1: [scheduler.run.overlap]"));
    fireEvent.click(screen.getByTestId("scheduler-run-j2"));
    await waitFor(() => expect(screen.getByTestId("schedulers-run-result").textContent).toBe("j2: [scheduler.run.failed]"));
  });

  it("shows a refusal as the record the server names", async () => {
    calls.routes[LIST] = { ok: true, schedulers: page() };
    mount(<Schedulers />);
    fireEvent.click(await screen.findByTestId("scheduler-run-j1"));
    calls.refuse = { path: "/run", status: 404, code: "OPERATIONS_JOB_UNKNOWN", payload: { ok: false, error: "OPERATIONS_JOB_UNKNOWN", guidanceKey: "scheduler.job_unknown" } };
    fireEvent.click(screen.getByTestId("scheduler-run-j1"));
    await screen.findByTestId("schedulers-refusal");
    await waitFor(() => expect(text("schedulers-refusal")).toBe("[scheduler.job_unknown]"));
  });

  it("has only Run now controls and no payment control", async () => {
    calls.routes[LIST] = { ok: true, schedulers: page() };
    mount(<Schedulers />);
    await screen.findByTestId("scheduler-job-j1");
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Run now", "Run now"]);
    expect(within(screen.getByRole("main")).queryByText(/pay/i)).toBeNull();
  });

  it("shows the shared unavailable state when the payload has the wrong shape", async () => {
    calls.routes[LIST] = { ok: true, schedulers: { off: "no", jobs: [] } };
    mount(<Schedulers />);
    await screen.findByTestId("schedulers-read-unavailable");
  });
});
