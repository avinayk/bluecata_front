import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const state = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body?: unknown }>,
  marks: [] as Array<Record<string, unknown>>,
  updates: [] as Array<Record<string, unknown>>,
  fail: false,
  partial: false,
  missingGuidance: [] as string[],
}));
vi.mock("@/lib/queryClient", async original => {
  const actual = await original<typeof import("@/lib/queryClient")>();
  return { ...actual, apiRequest: async (method: string, url: string, body?: unknown) => {
    state.calls.push({ method, url, body });
    if (url.startsWith("/api/guidance")) {
      const keys = new URL(url, "http://fixture").searchParams.get("keys")!.split(",");
      const special: Record<string, string> = {
        "reporting.ui.holding_option": "DISTINCT {issuer}: {reference}",
        "reporting.ui.nav": "SERVER-NAV {value} {currency}",
        "reporting.ui.proposal": "PROPOSED {holding}: {value} {currency}",
        "reporting.ui.recipient": "SUBJECT {investor}/{entity}",
      };
      return { json: async () => ({ ok: true, missing: state.missingGuidance, records: Object.fromEntries(keys
        .filter(key => !state.missingGuidance.includes(key)).map(key => [key, {
          body: special[key] ?? `DISTINCT:${key}`, title: null, version: 1,
        }])) }) };
    }
    if (method === "GET" && url.endsWith("/marks")) return { json: async () => ({
      policy: "gp_approves", marks: state.marks, holdings: [{ holdingId: "holding_row", lineageId: "holding_lineage",
        companyName: "Recorded issuer", currency: "CAD", instrument: { kind: "equity", securityClass: "Preferred" } }],
    }) };
    if (method === "GET" && url.endsWith("/reports/available")) return { json: async () => ({ reports: [{ id: "report_1", title: "Approved issuer report", period: "2026-H2" }] }) };
    if (method === "GET" && url.endsWith("/updates")) return { json: async () => ({ updates: state.updates }) };
    if (state.fail) throw new actual.ApiError(409, "refused", "MARK_APPROVAL_SECOND_PARTNER_REQUIRED", {
      guidanceKey: "mark.approval_policy.second_partner",
    });
    return { json: async () => state.partial ? { recipients: [
      { investorId: "person", entityId: null, sent: true }, { investorId: "owner", entityId: "entity", sent: false },
    ], delivery: [{ failed: true }] } : {} };
  } };
});
import ReportsPanel, { REPORTING_PANEL_GUIDANCE_KEYS } from "../ReportsPanel";

function mount(props: Partial<React.ComponentProps<typeof ReportsPanel>> = {}) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ReportsPanel spvId="vehicle" canWrite {...props} />
  </QueryClientProvider>);
}
const label = (key: string) => `DISTINCT:reporting.ui.${key}`;
const input = (key: string, value: string) => fireEvent.change(screen.getByLabelText(label(key)), { target: { value } });
const pending = (extra: Record<string, unknown> = {}) => ({
  id: "mark_1", holdingId: "holding_lineage", fairValueMinor: 77123, currency: "CAD", reason: "Recorded evidence basis.",
  overriddenBy: "proposer", overriddenAt: "2026-11-01T10:00:00Z", approvalState: "pending", approvalNote: null,
  approvalPolicySnapshot: JSON.stringify({ policy: "second_partner_approves", platformMode: "required" }), ...extra,
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); state.calls = []; state.marks = []; state.updates = [];
  state.fail = false; state.partial = false; state.missingGuidance = []; });

it("requests distinctive guidance, starts values empty and submits an exact holding-total proposal", async () => {
  mount();
  await screen.findByTestId("mark-proposal-form");
  expect(state.calls.some(call => call.url.startsWith("/api/guidance") &&
    REPORTING_PANEL_GUIDANCE_KEYS.every(key => new URL(call.url, "http://fixture").searchParams.get("keys")!.split(",").includes(key)))).toBe(true);
  expect((screen.getByLabelText(label("minor_value")) as HTMLInputElement).value).toBe("");
  input("holding", "holding_lineage"); input("minor_value", "77123"); input("reason", "Evidence supports this recorded total.");
  fireEvent.click(screen.getByRole("button", { name: label("propose") }));
  await waitFor(() => expect(state.calls.find(call => call.method === "POST" && call.url.endsWith("/marks"))?.body)
    .toEqual({ holdingId: "holding_lineage", fairValueMinor: 77123, currency: "CAD", reason: "Evidence supports this recorded total." }));
  expect(screen.getByText(label("saved"))).toBeTruthy();
});

it("sends a prospective policy change with the entered reason, not an edited frozen snapshot", async () => {
  mount(); await screen.findByTestId("mark-proposal-form");
  input("policy", "second_partner_approves"); input("policy_reason", "Future proposals need a second partner.");
  fireEvent.click(screen.getByRole("button", { name: label("change_policy") }));
  await waitFor(() => expect(state.calls.find(call => call.method === "PUT")?.body)
    .toEqual({ policy: "second_partner_approves", reason: "Future proposals need a second partner." }));
});

it("shows the frozen rule and uses distinct reasoned reject and proposer-withdraw routes", async () => {
  state.marks = [pending()]; mount();
  const row = await screen.findByTestId("mark-mark_1");
  expect(within(row).getByText("PROPOSED Recorded issuer: 77123 CAD")).toBeTruthy();
  fireEvent.change(within(row).getByLabelText(label("decision_reason")), { target: { value: "The original proposal needs withdrawing." } });
  fireEvent.click(within(row).getByRole("button", { name: label("withdraw") }));
  await waitFor(() => expect(state.calls.find(call => call.url.endsWith("/withdraw"))?.body)
    .toEqual({ reason: "The original proposal needs withdrawing." }));
  expect(state.calls.some(call => call.url.endsWith("/decision"))).toBe(false);
});

it("labels withdrawal from its recorded action and never offers managed decisions on legacy rows", async () => {
  state.marks = [
    pending({ approvalState: "rejected", approvalNote: JSON.stringify({ action: "withdraw", reason: "Original proposer withdrew." }) }),
    pending({ id: "legacy", approvalPolicySnapshot: null }),
  ];
  mount();
  expect(await screen.findByText("DISTINCT:mark.withdrawn")).toBeTruthy();
  const legacy = screen.getByTestId("mark-legacy");
  expect(within(legacy).getByText(label("legacy"))).toBeTruthy();
  expect(within(legacy).queryByRole("button")).toBeNull();
});

it("uses the finer capability function for an administrator, hiding sponsor-only writes", async () => {
  state.marks = [pending()]; mount({ canWrite: true, can: cap => ["marks_approve", "reports_forward", "updates_draft"].includes(cap) });
  await screen.findByTestId("mark-mark_1");
  expect(screen.queryByTestId("mark-proposal-form")).toBeNull();
  expect(screen.queryByLabelText(label("policy"))).toBeNull();
  expect(screen.queryByRole("button", { name: label("withdraw") })).toBeNull();
  expect(screen.getByRole("button", { name: label("approve") })).toBeTruthy();
});

it("is read-only when mounted without write permission and without a capability function", async () => {
  state.marks = [pending()]; mount({ canWrite: false });
  await screen.findByTestId("mark-mark_1");
  expect(screen.queryByTestId("mark-proposal-form")).toBeNull();
  expect(screen.queryByRole("button", { name: label("approve") })).toBeNull();
  expect(screen.queryByRole("button", { name: label("save_draft") })).toBeNull();
});

it("keeps partial forwarding outcomes separate from a failed notification", async () => {
  state.partial = true; mount();
  fireEvent.click(await screen.findByRole("button", { name: label("forward") }));
  const result = await screen.findByTestId("forward-result");
  expect(result.textContent).toContain("SUBJECT person/:");
  expect(result.textContent).toContain(label("sent"));
  expect(result.textContent).toContain(label("not_sent"));
  expect(result.textContent).toContain(label("delivery_unavailable"));
  expect(state.calls.find(call => call.url.endsWith("/report-forwards"))?.body).toEqual({ reportId: "report_1" });
});

it("composes only editable narrative inputs, reads NAV from the server and requires a deliberate issue confirmation", async () => {
  state.updates = [{ id: "update_1", period: "2026-H2", as_of: "2026-11-01", status: "draft",
    body: { narrative: "Draft narrative.", nav: { value: 883321, currency: "CAD", status: "complete", transcriptId: null } } }];
  mount(); await screen.findByTestId("update-update_1");
  expect(screen.getByTestId("update-nav-update_1").textContent).toBe("SERVER-NAV 883321 CAD");
  expect((screen.getByRole("button", { name: label("issue") }) as HTMLButtonElement).disabled).toBe(true);
  input("period", "2026-H2"); input("as_of", "2026-11-02"); input("narrative", "Only this narrative is supplied.");
  fireEvent.click(screen.getByRole("button", { name: label("save_draft") }));
  await waitFor(() => expect(state.calls.find(call => call.method === "POST" && call.url.endsWith("/updates"))?.body)
    .toEqual({ period: "2026-H2", asOf: "2026-11-02", narrative: "Only this narrative is supplied." }));
  fireEvent.click(screen.getByLabelText(label("confirm_issue")));
  fireEvent.click(screen.getByRole("button", { name: label("issue") }));
  await waitFor(() => expect(state.calls.find(call => call.url.endsWith("/issue"))?.body).toEqual({}));
});

it("renders the named refusal guidance rather than the raw API error", async () => {
  state.fail = true; state.marks = [pending()]; mount();
  fireEvent.click(await screen.findByRole("button", { name: label("approve") }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("DISTINCT:mark.approval_policy.second_partner"));
});

it("does not offer decisions when a stored policy snapshot is malformed", async () => {
  state.marks = [pending({ approvalPolicySnapshot: "{}" })]; mount();
  const row = await screen.findByTestId("mark-mark_1");
  expect(within(row).getByText(label("policy_unavailable"))).toBeTruthy();
  expect(within(row).queryByRole("button")).toBeNull();
});
