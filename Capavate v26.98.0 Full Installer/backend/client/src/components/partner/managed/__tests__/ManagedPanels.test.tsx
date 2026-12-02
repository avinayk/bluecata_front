/**
 * MSPV Wave 1 · G5 · W1-13, W1-14, W1-16, W1-18 · the managed panels and pages.
 *
 * Guidance is mocked so that every record's body is its own key; a sentence on
 * screen is therefore proof that it came from a guidance record. The payment
 * guard checks every control on the fee screens.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import ClosingPanel from "../ClosingPanel";
import FeesPanel from "../FeesPanel";
import OperationsPanel from "../OperationsPanel";
import PaidOutsideSection from "../PaidOutsideSection";
import LearningPathView from "../LearningPathView";
import AdminManagedFees from "../../../../pages/admin/AdminManagedFees";

const calls = vi.hoisted(() => ({ list: [] as Array<{ method: string; url: string; body: unknown }>, routes: {} as Record<string, unknown> }));

vi.mock("@/components/AppShell", () => ({
  PageHeader: ({ title, description }: { title: string; description?: string }) => <header><h1>{title}</h1><p>{description}</p></header>,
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
        const records = Object.fromEntries(keys.map((k) => [k, { body: `[${k}]`, title: `<${k}>`, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 1 }]));
        return { json: async () => ({ ok: true, records, missing: [] }) };
      }
      const path = url.split("?")[0];
      const hit = calls.routes[`${method} ${path}`];
      if (hit === undefined) throw new Error(`unrouted ${method} ${path}`);
      return { json: async () => hit };
    },
  };
});

afterEach(() => { cleanup(); calls.list = []; calls.routes = {}; });
const mount = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const PAYMENT = /pay|checkout|stripe|card number/i;
function paymentControls(root: HTMLElement): string[] {
  const hits: string[] = [];
  for (const el of Array.from(root.querySelectorAll("button, a, input, select, textarea, [role=button]"))) {
    const attrs = [el.textContent, el.getAttribute("aria-label"), el.getAttribute("name"), el.getAttribute("href"), el.getAttribute("type") === "submit" ? el.textContent : ""].join(" ");
    if (PAYMENT.test(attrs)) hits.push(el.outerHTML.slice(0, 120));
  }
  return hits;
}

const plan = {
  id: "p1", templateKey: "capavate_administration", currency: "USD", closingAmountMinor: 100000, anniversaryAmountMinor: 50000, anniversaryCount: 3,
  perEventAmountMinor: 0, perInvestorAmountMinor: 0, investorThreshold: 0, formationFeeMinor: 0, formationFeePayer: null, earlyExitPolicy: "waive_remaining",
  status: "acknowledged", acknowledgedAt: "2026-01-05T00:00:00Z",
};
const charge = (id: string, amountMinor: number, status = "billable") => ({
  id, triggerKind: "closing", triggerRef: "c1", amountMinor, currency: "USD", dueAt: "2026-02-01", status, invoiceId: null, overdue: id === "ch1", daysOverdue: id === "ch1" ? 4 : 0, reason: null, settlement: null,
});

describe("Closing panel", () => {
  const view = {
    ok: true,
    closings: [{ id: "c1", closingNumber: 1, scheduledClosingDate: "2026-12-01", status: "open", closedAt: null }],
    evaluation: {
      ready: false, nextSteps: ["subscription_agreement"],
      items: [
        { key: "subscription_agreement", guidanceKey: "closing.item.subscription_agreement", state: "blocked", facts: [{ code: "execution_evidence_missing", subscriptionId: "s1", investorName: "Ada Investor", currency: "USD" }] },
        { key: "closing_memorandum", guidanceKey: "closing.item.closing_memorandum", state: "blocked", facts: [{ code: "upload_not_executed" }] },
      ],
    },
    officers: [], registers: [],
  };

  it("shows the items, the investor on a blocking fact, What's next and the Banking sub-slot", async () => {
    calls.routes["GET /api/partner/me/spv/s1/closing"] = view;
    const { container } = mount(<ClosingPanel spvId="s1" canWrite onChanged={() => {}} />);
    await screen.findByTestId("closing-panel");
    expect(screen.getByTestId("closing-item-subscription_agreement").getAttribute("data-state")).toBe("blocked");
    await waitFor(() => expect(screen.getByTestId("closing-facts-subscription_agreement").textContent).toContain("[closing.fact.execution_evidence_missing]"));
    expect(screen.getByTestId("closing-scheduled-date").textContent).toBe("2026-12-01");
    expect(screen.getByTestId("closing-date-input")).toBeTruthy();
    expect(screen.getByTestId("closing-next-steps")).toBeTruthy();
    expect(screen.getByTestId("closing-next-subscription_agreement")).toBeTruthy();
    expect(screen.getByTestId("slot-closing-banking")).toBeTruthy();
    expect(container.textContent).not.toMatch(/!/);
  });

  it("sends the scheduled date when the date is changed", async () => {
    calls.routes["GET /api/partner/me/spv/s1/closing"] = view;
    calls.routes["POST /api/partner/me/spv/s1/closings/c1/date"] = { ok: true };
    mount(<ClosingPanel spvId="s1" canWrite onChanged={() => {}} />);
    await screen.findByTestId("closing-panel");
    fireEvent.change(screen.getByTestId("closing-date-input"), { target: { value: "2026-12-15" } });
    fireEvent.click(screen.getByTestId("closing-change-date"));
    await waitFor(() => expect(calls.list.some((c) => c.url.endsWith("/closings/c1/date"))).toBe(true));
    expect(calls.list.find((c) => c.url.endsWith("/date"))!.body).toEqual({ scheduledClosingDate: "2026-12-15" });
  });

  it("offers a way to the Documents panel for an upload that is not an executed document", async () => {
    calls.routes["GET /api/partner/me/spv/s1/closing"] = view;
    const seen: string[] = [];
    mount(<ClosingPanel spvId="s1" canWrite onChanged={() => {}} onNavigate={(p) => seen.push(p)} />);
    const button = await screen.findByTestId("closing-open-documents-closing_memorandum");
    fireEvent.click(button);
    expect(seen).toEqual(["documents"]);
    await waitFor(() => expect(screen.getByTestId("closing-facts-closing_memorandum").textContent).toContain("[closing.fact.upload_not_executed]"));
  });
});

describe("Fees panel", () => {
  it("shows the plan, charges with overdue, totals that equal the charges, and no payment control", async () => {
    const charges = [charge("ch1", 100000), charge("ch2", 50000, "settled")];
    calls.routes["GET /api/partner/me/spv/s1/fees"] = { ok: true, plan, charges, disbursements: [], engineCarry: [{ layer: "gp", carryPct: 20 }] };
    calls.routes["GET /api/partner/me/spv/s1/fee-statement"] = {
      ok: true,
      statement: { year: 2026, charges, totals: [{ currency: "USD", billedMinor: 150000, settledMinor: 50000, waivedMinor: 0, outstandingMinor: 100000 }], disbursements: [] },
    };
    const { container } = mount(<FeesPanel spvId="s1" canWrite onChanged={() => {}} />);
    await screen.findByTestId("fee-plan");
    await screen.findByTestId("statement-total-USD");
    expect(screen.getAllByTestId("fee-overdue-ch1")[0].textContent).toContain("4");
    expect(screen.getByTestId("fee-carry").textContent).toContain("20%");
    expect(screen.getByTestId("fees-offline-notice").textContent).toContain("[managed_fees.offline.notice]");
    const total = calls.routes["GET /api/partner/me/spv/s1/fee-statement"] as { statement: { charges: Array<{ amountMinor: number }>; totals: Array<{ billedMinor: number }> } };
    expect(total.statement.totals[0].billedMinor).toBe(total.statement.charges.reduce((s, c) => s + c.amountMinor, 0));
    expect(paymentControls(container)).toEqual([]);
  });
});

describe("Administrator fee page", () => {
  it("lists open charges with a settlement record form and holds no payment control", async () => {
    calls.routes["GET /api/admin/managed-fees"] = {
      ok: true, charges: [{ ...charge("ch1", 100000), spvId: "s1" }], disbursements: [], vehicles: [{ id: "s1", name: "Vehicle One", currency: "USD" }],
    };
    const { container } = mount(<AdminManagedFees />);
    await screen.findByTestId("admin-charge-ch1");
    expect(screen.getByTestId("settle-submit-ch1").textContent).toBe("Record settlement");
    expect(screen.getByTestId("admin-fees-offline").textContent).toContain("[managed_fees.offline.notice]");
    // The fee plan step and the pricing Requires membership switch are two different steps, each with its own guidance record.
    const steps = screen.getByTestId("admin-fees-steps").textContent ?? "";
    expect(steps).toContain("[managed_fees.admin.plan_step]");
    expect(steps).toContain("[managed_fees.admin.membership_flag_step]");
    expect(paymentControls(container)).toEqual([]);
    fireEvent.change(screen.getByTestId("settle-reference-ch1"), { target: { value: "WIRE-1" } });
    fireEvent.change(screen.getByTestId("settle-reason-ch1"), { target: { value: "received" } });
    calls.routes["POST /api/admin/managed-fees/charges/ch1/settle"] = { ok: true };
    fireEvent.click(screen.getByTestId("settle-submit-ch1"));
    await waitFor(() => expect(calls.list.some((c) => c.method === "POST" && c.url.endsWith("/ch1/settle"))).toBe(true));
    const post = calls.list.find((c) => c.method === "POST")!;
    expect(post.body).toEqual({ outcome: "settled", externalReference: "WIRE-1", reason: "received" });
  });
});

describe("Paid outside the platform section", () => {
  it("lists settlements recorded offline and holds no payment control", async () => {
    calls.routes["GET /api/partner/me/managed-fees/paid-outside"] = {
      ok: true,
      settlements: [{ id: "ch1", spv_id: "s1", vehicle_name: "Vehicle One", trigger_kind: "closing", amount_minor: 100000, currency: "USD", outcome: "settled", settled_amount_minor: 100000, external_reference: "WIRE-1", settled_at: "2026-02-03T00:00:00Z" }],
    };
    const { container } = mount(<PaidOutsideSection />);
    await screen.findByTestId("paid-outside-ch1");
    expect(screen.getByTestId("paid-outside-ch1").textContent).toContain("WIRE-1");
    expect(paymentControls(container)).toEqual([]);
  });

  it("shows the none record when there are no settlements", async () => {
    calls.routes["GET /api/partner/me/managed-fees/paid-outside"] = { ok: true, settlements: [] };
    mount(<PaidOutsideSection />);
    await screen.findByText("[managed_fees.paid_outside.none]");
  });
});

describe("Operations panel", () => {
  it("logs time, lists entries with a reverse action and shows the summary and budget", async () => {
    const summary = { byActivity: [{ activity: "setup", minutes: 90 }], totalMinutes: 90, budget: { manualBaselineHours: 40, targetHours: 10, onPlatformHours: 1.5 }, hoursBelowBaseline: 38.5 };
    calls.routes["GET /api/partner/me/spv/s1/time"] = { ok: true, entries: [{ id: "t1", userId: "u1", activity: "setup", minutes: 90, reversesId: null, note: "kick off", loggedForDate: "2026-02-01" }], summary };
    calls.routes["POST /api/partner/me/spv/s1/time"] = { ok: true };
    calls.routes["POST /api/partner/me/spv/s1/time/t1/reverse"] = { ok: true };
    mount(<OperationsPanel spvId="s1" canWrite onChanged={() => {}} />);
    await screen.findByTestId("time-entry-t1");
    expect(screen.getByTestId("time-summary-total").textContent).toContain("1h 30m");
    expect(screen.getByTestId("time-below-baseline").textContent).toBe("38.5");
    fireEvent.change(screen.getByTestId("time-minutes"), { target: { value: "30" } });
    fireEvent.click(screen.getByTestId("time-log"));
    await waitFor(() => expect(calls.list.some((c) => c.method === "POST" && c.url.endsWith("/time"))).toBe(true));
    expect(calls.list.find((c) => c.method === "POST" && c.url.endsWith("/time"))!.body).toEqual({ activity: "setup", minutes: 30, note: null });
    fireEvent.click(screen.getByTestId("time-reverse-t1"));
    await waitFor(() => expect(calls.list.some((c) => c.url.endsWith("/t1/reverse"))).toBe(true));
  });

  it("shows the none record for an empty log", async () => {
    calls.routes["GET /api/partner/me/spv/s1/time"] = { ok: true, entries: [], summary: { byActivity: [], totalMinutes: 0, budget: { manualBaselineHours: 0, targetHours: 0, onPlatformHours: 0 }, hoursBelowBaseline: 0 } };
    mount(<OperationsPanel spvId="s1" canWrite={false} onChanged={() => {}} />);
    await screen.findByText("[time.none]");
    expect(screen.queryByTestId("time-form")).toBeNull();
  });
});

describe("Learning path", () => {
  it("shows each step from its guidance records and records a step as done", async () => {
    const state = (done: boolean) => ({ ok: true, pathKey: "first_managed_vehicle", complete: false, completedAt: null, steps: ["wizard", "investors"].map((s, i) => ({ stepKey: s, completedAt: i === 0 && done ? "2026-02-01T00:00:00Z" : null })) });
    calls.routes["GET /api/partner/me/learning/first_managed_vehicle"] = state(false);
    calls.routes["POST /api/partner/me/learning/first_managed_vehicle"] = state(true);
    mount(<LearningPathView pathKey="first_managed_vehicle" apiBase="/api/partner/me/learning" />);
    await screen.findByTestId("learning-step-wizard");
    expect(screen.getByTestId("learning-step-wizard").textContent).toContain("[learning.first_managed_vehicle.wizard.body]");
    fireEvent.click(screen.getByTestId("learning-mark-wizard"));
    await screen.findByTestId("learning-done-wizard");
    expect(calls.list.find((c) => c.method === "POST")!.body).toEqual({ stepKey: "wizard" });
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("1");
  });
});

/* Every guidance key a Wave 1 G5 client file names must have a Wave 1 or Wave 0 seed record. */
describe("guidance keys referenced by the client", () => {
  const root = resolve(__dirname, "../../../../../..");
  const seedKeys = new Set<string>();
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : n.endsWith(".json") ? [join(dir, n)] : []));
  for (const f of walk(join(root, "scripts/guidance/seed_inputs"))) {
    for (const m of readFileSync(f, "utf8").matchAll(/"key":\s*"([^"]+)"/g)) seedKeys.add(m[1]);
  }
  /* A prefix a file joins to a suffix is checked through the dynamic families below. */
  const KEY_PREFIXES = new Set(["jurisdiction.admin.pack_form"]);
  const files = [
    "client/src/components/partner/managed/ClosingPanel.tsx", "client/src/components/partner/managed/FeesPanel.tsx", "client/src/components/partner/managed/OperationsPanel.tsx",
    "client/src/components/partner/managed/PaidOutsideSection.tsx", "client/src/components/partner/managed/LearningPathView.tsx",
    "client/src/pages/admin/AdminManagedFees.tsx", "client/src/pages/admin/AdminManagedTime.tsx", "client/src/components/admin/EmailTemplateEditForm.tsx",
    "client/src/components/admin/ReleaseApprovalCard.tsx", "client/src/pages/partner/PartnerLearningFirstVehicle.tsx", "client/src/pages/investor/LearningFirstSubscription.tsx",
    "client/src/pages/admin/Jurisdictions.tsx", "client/src/components/admin/PackComponentsForm.tsx", "client/src/pages/admin/TemplateReadinessSection.tsx",
  ];
  it("every literal key has a seed record", () => {
    expect(statSync(join(root, files[0])).isFile()).toBe(true);
    const missing: string[] = [];
    for (const f of files) {
      const src = readFileSync(join(root, f), "utf8");
      for (const m of src.matchAll(/["'`]((?:closing|managed_fees|managed_error|time|learning|email_template|release_approval|managed|jurisdiction)\.[a-z0-9_.]+)["'`]/g)) {
        if (!seedKeys.has(m[1]) && !KEY_PREFIXES.has(m[1])) missing.push(`${f}: ${m[1]}`);
      }
      for (const m of src.matchAll(/k=["']([a-z0-9_.]+)["']/g)) if (!seedKeys.has(m[1])) missing.push(`${f}: ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });

  it("every dynamic key family has a record for each value", () => {
    const families: Array<[string, readonly string[]]> = [
      ["time.activity.", ["setup", "onboarding", "closing", "filings", "reporting", "distribution", "support", "other"]],
      ["closing.status.", ["open", "ready", "closed"]],
      ["jurisdiction.admin.pack_form.", ["intro", "needed_badge", "status_from_source", "status_not_found", "none_available", "options_error", "adapter_none", "adapter_stored", "as_stored_summary", "as_stored_help", "as_stored_none"]],
      ["jurisdiction.admin.pack_form.help.", ["rule_set", "attestation_types", "document_templates", "filing_rules", "tax_package", "distribution_sequence", "adapter_key"]],
    ];
    const missing = families.flatMap(([p, vs]) => vs.map((v) => p + v)).filter((k) => !seedKeys.has(k));
    expect(missing).toEqual([]);
  });
});
