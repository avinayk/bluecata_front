/**
 * Partner API hub · Wave 1 · Group C — the parts two existing admin pages gain (addendum 6.2),
 * rendered inside the real pages from the server's answer:
 *
 *  - the dashboard states "Awaiting first sign-in" and "Expired" under the companies figure: the
 *    number the server sent, "Not available" for a null (never a zero), nothing at all when the
 *    answer does not carry the fields (the Collective view);
 *  - the company list shows the Intake badge with the partner's display name and the onboarding
 *    state, filters by state and by "not sent by a partner", and when the server says intake
 *    details could not be read it says so and does not filter;
 *  - nothing the two pages showed before is gone, and every word comes from a guidance record
 *    with the seeded wording as the fallback.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PARTNER_INTAKE_ADMIN_SEED } from "@/components/admin/partnerIntegrations/adminCopy.generated";
import { intakeFilterMatches } from "@/components/admin/partnerIntegrations/IntakeSurfaces";

const api = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});
vi.mock("wouter", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, useLocation: () => ["/admin", vi.fn()] };
});

import AdminDashboard from "../Dashboard";
import AdminCompanies from "../Companies";

const seed = (key: string) => PARTNER_INTAKE_ADMIN_SEED[`partner_intake.admin.${key}`];
const json = (body: unknown): Response => ({ ok: true, status: 200, statusText: "200", text: async () => JSON.stringify(body), json: async () => body }) as unknown as Response;

/** What the fake server answers; each test sets what it needs. */
let kpisSummary: Record<string, unknown>;
let companies: unknown;
let approved: Record<string, { title: string | null; body: string }>;
let guidanceReads: string[][];

const KPI_REST = {
  queues: {},
  health: { capTableReconcile: { runs: 0, success: 0, successRatePct: null }, closeGateFailures: null, dataroomUploadErrors: null, messageDelivery: { sent: null, delivered: null, deliveryRatePct: null }, emailSlaSec: null },
  funnels: { onboarding: [], investor: [] }, topCompanies: [], topInvestors: [], regions: [],
};
const SUMMARY = { totalCompanies: 12, totalInvestors: 4, totalCommittedSoftCircle: null, totalFunded: null, momGrowthPct: null, churnPct: null, nrr: null };

const row = (id: string, name: string, intake: unknown) => ({
  id, name, legalName: `${name} Inc.`, region: "US", sector: "fintech", stage: "seed", hq: "Toronto", maScore: 0,
  totalRaisedMinor: null, currency: null, raisedCurrencies: [], totalRaisedUnavailableReason: "no_data", totalRaisedByCurrency: [],
  activeRoundsCount: 0, totalRoundsCount: 0, softCircles30d: 0, softCircle30dAmountMinor: null, dataroomFiles: 0, reportsPublished: 0, events30d: 0,
  lastActivityAt: null, subscription: null, standing: { state: "unsubscribed", label: "Unsubscribed", source: "none" }, intake,
});
const ROWS = [
  row("co_direct", "Direct Co", null),
  row("co_invited", "Invited Co", { partnerDisplayName: "Narro", state: "invited" }),
  row("co_held", "Held Co", { partnerDisplayName: "Narro", state: "held" }),
  row("co_accepted", "Accepted Co", { partnerDisplayName: "Brightline Partners", state: "accepted" }),
];

beforeEach(() => {
  kpisSummary = { ...SUMMARY, companiesAwaitingFirstSignIn: 3, companiesExpired: 1 };
  companies = { rows: ROWS, intakeAvailable: true };
  approved = {};
  guidanceReads = [];
  api.mockReset();
  api.mockImplementation(async (_method: string, url: string) => {
    if (url.startsWith("/api/guidance?")) {
      const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",");
      guidanceReads.push(keys);
      const records: Record<string, unknown> = {};
      for (const k of keys) if (approved[k]) records[k] = { key: k, ...approved[k] };
      return json({ ok: true, records, missing: keys.filter((k) => !approved[k]) });
    }
    if (url.includes("/api/admin/dashboard/kpis")) {
      return json({ summary: url.includes("surface=collective") ? SUMMARY : kpisSummary, ...KPI_REST });
    }
    if (url.includes("/api/admin/dashboard/activity")) return json({ items: [] });
    if (url === "/api/admin/companies/full") return json(companies);
    return json({});
  });
});
afterEach(() => cleanup());

function show(page: JSX.Element) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchInterval: false } } });
  return render(
    <QueryClientProvider client={client}>
      <RoleProvider>
        <TooltipProvider>{page}</TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}
const text = (id: string) => screen.getByTestId(id).textContent;

describe("the admin dashboard states the two intake figures under the companies figure", () => {
  it("shows the numbers the server sent, labelled by their records, inside the companies card and below its figure", async () => {
    show(<AdminDashboard />);
    await screen.findByTestId("api-admin-dashboard-intake");
    const card = screen.getByTestId("stat-kpi-1");
    expect(within(card).getByTestId("api-admin-dashboard-awaiting-label").textContent).toBe("Awaiting first sign-in");
    expect(within(card).getByTestId("api-admin-dashboard-awaiting-value").textContent).toBe("3");
    expect(within(card).getByTestId("api-admin-dashboard-expired-label").textContent).toBe("Expired");
    expect(within(card).getByTestId("api-admin-dashboard-expired-value").textContent).toBe("1");
    /* the companies figure is still there, unchanged, and comes first */
    expect(card.textContent).toContain("12");
    expect(card.textContent?.indexOf("12")).toBeLessThan(card.textContent?.indexOf("Awaiting first sign-in") as number);
    /* the help is the record's body, behind a button a keyboard reaches */
    const toggle = screen.getByTestId("api-admin-help-dashboard-awaiting-toggle");
    expect(toggle.textContent).toBe("Help for Awaiting first sign-in");
    expect(screen.getByTestId("api-admin-help-dashboard-awaiting-text").hidden).toBe(true);
    fireEvent.click(toggle);
    expect(screen.getByTestId("api-admin-help-dashboard-awaiting-text").hidden).toBe(false);
    expect(text("api-admin-help-dashboard-awaiting-text")).toBe(seed("dashboard.awaiting").body);
    expect(text("api-admin-help-dashboard-expired-text")).toBe(seed("dashboard.expired").body);
  });

  it("a counted zero is shown as 0", async () => {
    kpisSummary = { ...SUMMARY, companiesAwaitingFirstSignIn: 0, companiesExpired: 0 };
    show(<AdminDashboard />);
    await screen.findByTestId("api-admin-dashboard-intake");
    expect(text("api-admin-dashboard-awaiting-value")).toBe("0");
    expect(text("api-admin-dashboard-expired-value")).toBe("0");
  });

  it("a null reads Not available, never 0, and one unreadable figure does not hide the other", async () => {
    kpisSummary = { ...SUMMARY, companiesAwaitingFirstSignIn: null, companiesExpired: 2 };
    show(<AdminDashboard />);
    await screen.findByTestId("api-admin-dashboard-intake");
    expect(text("api-admin-dashboard-awaiting-value")).toBe("Not available");
    expect(text("api-admin-dashboard-expired-value")).toBe("2");
    cleanup();
    kpisSummary = { ...SUMMARY, companiesAwaitingFirstSignIn: null, companiesExpired: null };
    show(<AdminDashboard />);
    await screen.findByTestId("api-admin-dashboard-intake");
    expect(text("api-admin-dashboard-awaiting-value")).toBe("Not available");
    expect(text("api-admin-dashboard-expired-value")).toBe("Not available");
    cleanup();
    /* a value that is not a number is not shown as one */
    kpisSummary = { ...SUMMARY, companiesAwaitingFirstSignIn: "7", companiesExpired: Number.NaN };
    show(<AdminDashboard />);
    await screen.findByTestId("api-admin-dashboard-intake");
    expect(text("api-admin-dashboard-awaiting-value")).toBe("Not available");
    expect(text("api-admin-dashboard-expired-value")).toBe("Not available");
  });

  it("shows nothing when the answer does not carry the figures, as on the Collective view", async () => {
    kpisSummary = { ...SUMMARY };
    show(<AdminDashboard />);
    await waitFor(() => expect(screen.getByTestId("stat-kpi-1").textContent).toContain("12"));
    expect(screen.queryByTestId("api-admin-dashboard-intake")).toBeNull();
    cleanup();
    kpisSummary = { ...SUMMARY, companiesAwaitingFirstSignIn: 3, companiesExpired: 1 };
    show(<AdminDashboard />);
    await screen.findByTestId("api-admin-dashboard-intake");
    fireEvent.click(screen.getByText("Collective"));
    await waitFor(() => expect(screen.queryByTestId("api-admin-dashboard-intake")).toBeNull());
  });

  it("an approved record replaces the seeded wording, and the page asks for these few records in one read", async () => {
    approved["partner_intake.admin.dashboard.awaiting"] = { title: "Founders yet to sign in", body: "Approved help." };
    show(<AdminDashboard />);
    await waitFor(() => expect(text("api-admin-dashboard-awaiting-label")).toBe("Founders yet to sign in"));
    expect(text("api-admin-help-dashboard-awaiting-text")).toBe("Approved help.");
    expect(text("api-admin-dashboard-expired-label")).toBe("Expired");
    const mine = guidanceReads.filter((keys) => keys.some((k) => k.startsWith("partner_intake.admin.")));
    expect(mine).toHaveLength(1);
    expect(mine[0].length).toBeLessThan(20);
    expect(mine[0]).toContain("partner_intake.admin.dashboard.expired");
  });
});

describe("the admin company list shows who sent a company and filters on it", () => {
  const shownRows = () => ROWS.map((r) => r.id).filter((id) => screen.queryByTestId(`row-company-${id}`) !== null);
  const choose = (value: string) => fireEvent.change(screen.getByTestId("api-admin-intake-filter-select"), { target: { value } });

  it("badges each company a partner sent with the partner's display name and the onboarding state, and no other", async () => {
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_invited");
    expect(screen.queryByTestId("api-admin-intake-badge-co_direct")).toBeNull();
    expect(text("api-admin-intake-badge-co_invited-label")).toBe("Intake");
    expect(text("api-admin-intake-badge-co_invited-partner")).toBe("Narro");
    expect(text("api-admin-intake-badge-co_invited-state")).toBe("Invited");
    expect(text("api-admin-intake-badge-co_held-state")).toBe("Held");
    expect(text("api-admin-intake-badge-co_accepted-partner")).toBe("Brightline Partners");
    expect(text("api-admin-intake-badge-co_accepted-state")).toBe("Accepted");
    expect(text("api-admin-help-intake-badge-co_invited-text")).toBe("Sent by Narro through the partner connection.");
    /* the badge is in the company cell, beside the name link, not inside it */
    const badge = screen.getByTestId("api-admin-intake-badge-co_invited");
    expect(within(screen.getByTestId("row-company-co_invited")).getByTestId("api-admin-intake-badge-co_invited")).toBe(badge);
    expect(badge.closest("a")).toBeNull();
    expect(badge.closest("td")?.textContent).toContain("Invited Co");
  });

  it("a state the page has no record for is shown as the server sent it", async () => {
    companies = { rows: [row("co_x", "Later Co", { partnerDisplayName: "Narro", state: "quarantined" })], intakeAvailable: true };
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_x");
    expect(text("api-admin-intake-badge-co_x-state")).toBe("quarantined");
  });

  it("offers every company, companies no partner sent, and the six onboarding states; each choice shows exactly its rows", async () => {
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_invited");
    const select = screen.getByTestId("api-admin-intake-filter-select") as HTMLSelectElement;
    expect(select.disabled).toBe(false);
    expect(select.getAttribute("aria-label")).toBe("Intake");
    expect(Array.from(select.options).map((o) => [o.value, o.textContent])).toEqual([
      ["all", "All companies"], ["none", "Not sent by a partner"], ["invited", "Invited"], ["held", "Held"],
      ["accepted", "Accepted"], ["declined", "Declined"], ["expired", "Expired"], ["revoked", "Revoked"],
    ]);
    expect(shownRows()).toEqual(["co_direct", "co_invited", "co_held", "co_accepted"]);
    choose("invited");
    expect(shownRows()).toEqual(["co_invited"]);
    choose("held");
    expect(shownRows()).toEqual(["co_held"]);
    choose("none");
    expect(shownRows()).toEqual(["co_direct"]);
    choose("expired");
    expect(shownRows()).toEqual([]);
    expect(screen.getByText("No companies match these filters.")).toBeTruthy();
    choose("all");
    expect(shownRows()).toEqual(["co_direct", "co_invited", "co_held", "co_accepted"]);
    expect(screen.queryByTestId("api-admin-intake-unavailable")).toBeNull();
    expect(text("api-admin-help-intake-filter-text")).toBe(seed("company_list.filter").body);
  });

  it("compounds with the filters the page already had, which still work", async () => {
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_invited");
    fireEvent.change(screen.getByTestId("input-search-companies"), { target: { value: "held" } });
    expect(shownRows()).toEqual(["co_held"]);
    choose("invited");
    expect(shownRows()).toEqual([]);
    fireEvent.change(screen.getByTestId("input-search-companies"), { target: { value: "" } });
    expect(shownRows()).toEqual(["co_invited"]);
    expect(screen.getByTestId("select-region")).toBeTruthy();
    expect(screen.getByTestId("select-stage")).toBeTruthy();
    expect(screen.getByTestId("select-sub-status")).toBeTruthy();
    expect(screen.getByTestId("button-refresh-companies")).toBeTruthy();
  });

  it("when the server says intake details could not be read: no badge, the filter is off, the page says so, and no row is hidden", async () => {
    companies = { rows: ROWS.map((r) => ({ ...r, intake: null })), intakeAvailable: false };
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_invited");
    expect(text("api-admin-intake-unavailable")).toBe(seed("company_list.unavailable").body);
    expect(screen.getByTestId("api-admin-intake-unavailable").getAttribute("role")).toBe("status");
    const select = screen.getByTestId("api-admin-intake-filter-select") as HTMLSelectElement;
    expect(select.disabled).toBe(true);
    expect(select.value).toBe("all");
    expect(shownRows()).toEqual(["co_direct", "co_invited", "co_held", "co_accepted"]);
    for (const r of ROWS) expect(screen.queryByTestId(`api-admin-intake-badge-${r.id}`)).toBeNull();
  });

  it("an answer without the availability field is not read as available, and a filter chosen earlier is not applied to it", async () => {
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_invited");
    choose("none");
    expect(shownRows()).toEqual(["co_direct"]);
    companies = { rows: ROWS.map((r) => ({ ...r, intake: null })) };
    fireEvent.click(screen.getByTestId("button-refresh-companies"));
    await screen.findByTestId("api-admin-intake-unavailable");
    expect(shownRows()).toEqual(["co_direct", "co_invited", "co_held", "co_accepted"]);
    expect((screen.getByTestId("api-admin-intake-filter-select") as HTMLSelectElement).value).toBe("all");
  });

  it("while the list has not answered, the filter is off and nothing is said about availability", () => {
    api.mockImplementation(async (_m: string, url: string) => (url === "/api/admin/companies/full" ? new Promise<Response>(() => {}) : json({ ok: true, records: {}, missing: [] })));
    show(<AdminCompanies />);
    expect((screen.getByTestId("api-admin-intake-filter-select") as HTMLSelectElement).disabled).toBe(true);
    expect(screen.queryByTestId("api-admin-intake-unavailable")).toBeNull();
  });

  it("the filter rule on its own", () => {
    const narro = { partnerDisplayName: "Narro", state: "invited" };
    expect(intakeFilterMatches("all", null, true)).toBe(true);
    expect(intakeFilterMatches("all", narro, true)).toBe(true);
    expect(intakeFilterMatches("none", null, true)).toBe(true);
    expect(intakeFilterMatches("none", undefined, true)).toBe(true);
    expect(intakeFilterMatches("none", narro, true)).toBe(false);
    expect(intakeFilterMatches("invited", narro, true)).toBe(true);
    expect(intakeFilterMatches("held", narro, true)).toBe(false);
    expect(intakeFilterMatches("invited", null, true)).toBe(false);
    for (const f of ["all", "none", "invited", "held"]) for (const i of [null, narro]) expect(intakeFilterMatches(f, i, false)).toBe(true);
  });
});
