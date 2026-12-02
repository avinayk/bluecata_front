/**
 * Partner API hub · Wave 3 · Group C — the network plan on two existing admin pages (addendum 6.2,
 * rows marked W3 C), rendered inside the real pages from the server's answer:
 *
 *  - the dashboard states "Network" beside "Awaiting first sign-in" and "Expired" under the
 *    companies figure: the number the server sent, "Not available" for a null (never a zero),
 *    and no Network line at all when the answer does not carry the field;
 *  - the company list shows the Network badge on a company the server says is on the network
 *    plan and on no other, offers the choice "On the network plan" in the Intake filter, and
 *    when the server says those details could not be read it says so, shows no Network badge
 *    and does not offer the choice;
 *  - nothing the two pages showed before is gone, and every word comes from a guidance record
 *    with the seeded wording as the fallback.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PARTNER_INTAKE_ADMIN_SEED_W3 } from "@/components/admin/partnerIntegrations/adminCopy.apiW3.generated";
import { INTAKE_FILTER_NETWORK, intakeFilterMatches, networkFilterMatches } from "@/components/admin/partnerIntegrations/IntakeSurfaces";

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

const seed = (key: string) => PARTNER_INTAKE_ADMIN_SEED_W3[`partner_intake.admin.${key}`];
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

const row = (id: string, name: string, intake: unknown, network: boolean | null) => ({
  id, name, legalName: `${name} Inc.`, region: "US", sector: "fintech", stage: "seed", hq: "Toronto", maScore: 0,
  totalRaisedMinor: null, currency: null, raisedCurrencies: [], totalRaisedUnavailableReason: "no_data", totalRaisedByCurrency: [],
  activeRoundsCount: 0, totalRoundsCount: 0, softCircles30d: 0, softCircle30dAmountMinor: null, dataroomFiles: 0, reportsPublished: 0, events30d: 0,
  lastActivityAt: null, subscription: null, standing: { state: "unsubscribed", label: "Unsubscribed", source: "none" }, intake, network,
});
const ROWS = [
  row("co_direct", "Direct Co", null, false),
  row("co_invited", "Invited Co", { partnerDisplayName: "Narro", state: "invited" }, false),
  row("co_network", "Network Co", { partnerDisplayName: "Narro", state: "accepted" }, true),
  row("co_full", "Full Co", { partnerDisplayName: "Narro", state: "accepted" }, false),
];
const ALL = ROWS.map((r) => r.id);

beforeEach(() => {
  kpisSummary = { ...SUMMARY, companiesAwaitingFirstSignIn: 3, companiesExpired: 1, companiesNetwork: 5 };
  companies = { rows: ROWS, intakeAvailable: true, networkAvailable: true };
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

describe("the admin dashboard states the Network figure beside the two intake figures", () => {
  it("shows the number the server sent, labelled by its record, inside the companies card and after the two Wave 1 figures", async () => {
    show(<AdminDashboard />);
    await screen.findByTestId("api-admin-dashboard-network");
    const card = screen.getByTestId("stat-kpi-1");
    expect(within(card).getByTestId("api-admin-dashboard-network-label").textContent).toBe("Network");
    expect(within(card).getByTestId("api-admin-dashboard-network-value").textContent).toBe("5");
    /* the companies figure and the two Wave 1 figures are still there, in their order, before it */
    expect(card.textContent).toContain("12");
    expect(within(card).getByTestId("api-admin-dashboard-awaiting-value").textContent).toBe("3");
    expect(within(card).getByTestId("api-admin-dashboard-expired-value").textContent).toBe("1");
    const order = Array.from(screen.getByTestId("api-admin-dashboard-intake").children).map((el) => el.getAttribute("data-testid"));
    expect(order).toEqual(["api-admin-dashboard-awaiting", "api-admin-dashboard-expired", "api-admin-dashboard-network"]);
    /* the help is the record's body, behind a button a keyboard reaches */
    const toggle = screen.getByTestId("api-admin-help-dashboard-network-toggle");
    expect(toggle.textContent).toBe("Help for Network");
    expect(screen.getByTestId("api-admin-help-dashboard-network-text").hidden).toBe(true);
    fireEvent.click(toggle);
    expect(screen.getByTestId("api-admin-help-dashboard-network-text").hidden).toBe(false);
    expect(text("api-admin-help-dashboard-network-text")).toBe(seed("count.network").body);
    expect(seed("count.network").body).toContain("not counted in the companies figure");
  });

  it("a counted zero is shown as 0", async () => {
    kpisSummary = { ...kpisSummary, companiesNetwork: 0 };
    show(<AdminDashboard />);
    await screen.findByTestId("api-admin-dashboard-network");
    expect(text("api-admin-dashboard-network-value")).toBe("0");
  });

  it("a null reads Not available, never 0, and does not hide the other figures; a value that is not a number is not shown as one", async () => {
    kpisSummary = { ...kpisSummary, companiesNetwork: null };
    show(<AdminDashboard />);
    await screen.findByTestId("api-admin-dashboard-network");
    expect(text("api-admin-dashboard-network-value")).toBe("Not available");
    expect(text("api-admin-dashboard-awaiting-value")).toBe("3");
    expect(text("api-admin-dashboard-expired-value")).toBe("1");
    for (const value of ["5", Number.NaN, {}, true]) {
      cleanup();
      kpisSummary = { ...kpisSummary, companiesNetwork: value };
      show(<AdminDashboard />);
      await screen.findByTestId("api-admin-dashboard-network");
      expect(text("api-admin-dashboard-network-value"), String(value)).toBe("Not available");
    }
  });

  it("shows no Network line when the answer does not carry the field, and nothing at all on the Collective view", async () => {
    kpisSummary = { ...SUMMARY, companiesAwaitingFirstSignIn: 3, companiesExpired: 1 };
    show(<AdminDashboard />);
    await screen.findByTestId("api-admin-dashboard-intake");
    expect(screen.queryByTestId("api-admin-dashboard-network")).toBeNull();
    expect(text("api-admin-dashboard-awaiting-value")).toBe("3");
    cleanup();
    kpisSummary = { ...SUMMARY, companiesAwaitingFirstSignIn: 3, companiesExpired: 1, companiesNetwork: 5 };
    show(<AdminDashboard />);
    await screen.findByTestId("api-admin-dashboard-network");
    fireEvent.click(screen.getByText("Collective"));
    await waitFor(() => expect(screen.queryByTestId("api-admin-dashboard-intake")).toBeNull());
    expect(screen.queryByTestId("api-admin-dashboard-network")).toBeNull();
  });

  it("an approved record replaces the seeded wording, and the page still asks for these few records in one read", async () => {
    approved["partner_intake.admin.count.network"] = { title: "Network plan companies", body: "Approved help." };
    show(<AdminDashboard />);
    await waitFor(() => expect(text("api-admin-dashboard-network-label")).toBe("Network plan companies"));
    expect(text("api-admin-help-dashboard-network-text")).toBe("Approved help.");
    const mine = guidanceReads.filter((keys) => keys.some((k) => k.startsWith("partner_intake.admin.")));
    expect(mine).toHaveLength(1);
    expect(mine[0].length).toBeLessThan(20);
    expect(mine[0]).toContain("partner_intake.admin.count.network");
    expect(mine[0]).toContain("partner_intake.admin.dashboard.expired");
  });
});

describe("the admin company list shows which companies are on the network plan and filters on it", () => {
  const shownRows = () => ALL.filter((id) => screen.queryByTestId(`row-company-${id}`) !== null);
  const choose = (value: string) => fireEvent.change(screen.getByTestId("api-admin-intake-filter-select"), { target: { value } });

  it("badges the company the server says is on the network plan, and no other", async () => {
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_network");
    expect(text("api-admin-network-badge-co_network-label")).toBe("Network");
    for (const id of ["co_direct", "co_invited", "co_full"]) expect(screen.queryByTestId(`api-admin-network-badge-${id}`), id).toBeNull();
    expect(text("api-admin-help-network-badge-co_network-toggle")).toBe("Help for Network");
    expect(text("api-admin-help-network-badge-co_network-text")).toBe(seed("company_list.badge_network").body);
    /* the badge is in the company cell, beside the name link and after the Intake badge, not inside the link */
    const badge = screen.getByTestId("api-admin-network-badge-co_network");
    expect(within(screen.getByTestId("row-company-co_network")).getByTestId("api-admin-network-badge-co_network")).toBe(badge);
    expect(badge.closest("a")).toBeNull();
    expect(badge.closest("td")?.textContent).toContain("Network Co");
    const intake = screen.getByTestId("api-admin-intake-badge-co_network");
    expect(intake.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    /* the Intake badge of the same company still says who sent it and how far its founder is */
    expect(text("api-admin-intake-badge-co_network-partner")).toBe("Narro");
    expect(text("api-admin-intake-badge-co_network-state")).toBe("Accepted");
  });

  it("a row that says null, a row without the field and a row that says something else show no Network badge", async () => {
    companies = {
      rows: [row("co_a", "A Co", null, null), { ...row("co_b", "B Co", null, false), network: undefined }, { ...row("co_c", "C Co", null, false), network: "true" }],
      intakeAvailable: true, networkAvailable: true,
    };
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_a");
    for (const id of ["co_a", "co_b", "co_c"]) expect(screen.queryByTestId(`api-admin-network-badge-${id}`), id).toBeNull();
  });

  it("offers On the network plan after the choices the filter already had; it shows exactly the network companies", async () => {
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_network");
    const select = screen.getByTestId("api-admin-intake-filter-select") as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => [o.value, o.textContent])).toEqual([
      ["all", "All companies"], ["none", "Not sent by a partner"], ["invited", "Invited"], ["held", "Held"],
      ["accepted", "Accepted"], ["declined", "Declined"], ["expired", "Expired"], ["revoked", "Revoked"],
      ["network", "On the network plan"],
    ]);
    expect((screen.getByTestId("api-admin-intake-filter-network") as HTMLOptionElement).disabled).toBe(false);
    expect(shownRows()).toEqual(ALL);
    choose(INTAKE_FILTER_NETWORK);
    expect(shownRows()).toEqual(["co_network"]);
    choose("accepted");
    expect(shownRows()).toEqual(["co_network", "co_full"]);
    choose("none");
    expect(shownRows()).toEqual(["co_direct"]);
    choose("all");
    expect(shownRows()).toEqual(ALL);
    expect(screen.queryByTestId("api-admin-network-unavailable")).toBeNull();
    expect(screen.queryByTestId("api-admin-intake-unavailable")).toBeNull();
  });

  it("compounds with the filters the page already had", async () => {
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_network");
    choose(INTAKE_FILTER_NETWORK);
    fireEvent.change(screen.getByTestId("input-search-companies"), { target: { value: "full" } });
    expect(shownRows()).toEqual([]);
    fireEvent.change(screen.getByTestId("input-search-companies"), { target: { value: "network" } });
    expect(shownRows()).toEqual(["co_network"]);
    expect(screen.getByTestId("select-region")).toBeTruthy();
    expect(screen.getByTestId("select-stage")).toBeTruthy();
    expect(screen.getByTestId("select-sub-status")).toBeTruthy();
  });

  it("when the server says network plan details could not be read: no Network badge, the choice is off, the page says so, and no row is hidden", async () => {
    companies = { rows: ROWS.map((r) => ({ ...r, network: null })), intakeAvailable: true, networkAvailable: false };
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_network");
    expect(text("api-admin-network-unavailable")).toBe(seed("company_list.network_unavailable").body);
    expect(screen.getByTestId("api-admin-network-unavailable").getAttribute("role")).toBe("status");
    expect((screen.getByTestId("api-admin-intake-filter-network") as HTMLOptionElement).disabled).toBe(true);
    for (const id of ALL) expect(screen.queryByTestId(`api-admin-network-badge-${id}`)).toBeNull();
    expect(shownRows()).toEqual(ALL);
    /* the Intake badge and the rest of the filter still work */
    expect(text("api-admin-intake-badge-co_invited-state")).toBe("Invited");
    expect(screen.queryByTestId("api-admin-intake-unavailable")).toBeNull();
    choose("invited");
    expect(shownRows()).toEqual(["co_invited"]);
  });

  it("a choice made earlier is not applied to an answer that says the details could not be read", async () => {
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_network");
    choose(INTAKE_FILTER_NETWORK);
    expect(shownRows()).toEqual(["co_network"]);
    companies = { rows: ROWS.map((r) => ({ ...r, network: null })), intakeAvailable: true, networkAvailable: false };
    fireEvent.click(screen.getByTestId("button-refresh-companies"));
    await screen.findByTestId("api-admin-network-unavailable");
    expect(shownRows()).toEqual(ALL);
  });

  it("an answer that does not carry the field at all gets the filter as it was: no choice, no notice", async () => {
    companies = { rows: ROWS.map(({ network: _network, ...r }) => r), intakeAvailable: true };
    show(<AdminCompanies />);
    await screen.findByTestId("row-company-co_network");
    const select = screen.getByTestId("api-admin-intake-filter-select") as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual(["all", "none", "invited", "held", "accepted", "declined", "expired", "revoked"]);
    expect(screen.queryByTestId("api-admin-network-unavailable")).toBeNull();
    for (const id of ALL) expect(screen.queryByTestId(`api-admin-network-badge-${id}`)).toBeNull();
  });

  it("an approved record replaces the seeded badge wording", async () => {
    approved["partner_intake.admin.company_list.badge_network"] = { title: "Network plan", body: "Approved badge help." };
    show(<AdminCompanies />);
    await waitFor(() => expect(text("api-admin-network-badge-co_network-label")).toBe("Network plan"));
    expect(text("api-admin-help-network-badge-co_network-text")).toBe("Approved badge help.");
  });

  it("the filter rules, stated on their own", () => {
    /* the network choice passes only a row that says true, and only while the details are available */
    expect(networkFilterMatches("network", true, true)).toBe(true);
    expect(networkFilterMatches("network", false, true)).toBe(false);
    expect(networkFilterMatches("network", null, true)).toBe(false);
    expect(networkFilterMatches("network", undefined, true)).toBe(false);
    expect(networkFilterMatches("network", null, false)).toBe(true);
    expect(networkFilterMatches("network", false, false)).toBe(true);
    /* every other choice passes every row here */
    for (const filter of ["all", "none", "invited", "accepted"]) {
      expect(networkFilterMatches(filter, false, true), filter).toBe(true);
      expect(networkFilterMatches(filter, null, true), filter).toBe(true);
    }
    /* and the network choice is not an onboarding state: the Wave 1 rule passes every row for it */
    expect(intakeFilterMatches("network", null, true)).toBe(true);
    expect(intakeFilterMatches("network", { partnerDisplayName: "Narro", state: "accepted" }, true)).toBe(true);
    /* the Wave 1 rule is otherwise what it was */
    expect(intakeFilterMatches("none", null, true)).toBe(true);
    expect(intakeFilterMatches("none", { partnerDisplayName: "Narro", state: "accepted" }, true)).toBe(false);
    expect(intakeFilterMatches("accepted", { partnerDisplayName: "Narro", state: "accepted" }, true)).toBe(true);
    expect(intakeFilterMatches("invited", { partnerDisplayName: "Narro", state: "accepted" }, true)).toBe(false);
  });
});
