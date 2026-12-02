/**
 * MSPV Wave 5 (release 26.86.0) · W5-B · the Pricing & Payments hub, on the REAL mounted page.
 *
 * Harness copied from pp2666_w1_admin_fees_navigation_dom.test.tsx (same fake network, same
 * recorder, same "an unmatched GET is a visible failure" rule), with the reads the four new tabs
 * add. Asserted: the Overview is the default and shows amounts only from the Price Source Map
 * (and no amount when a row is absent or has no amount); the four new tabs mount; Fee Schedules
 * keeps its five sections with the jump list first; the plain labels sit outside the triggers;
 * the signpost names "Pricing & Payments / <group> / <tab>"; the guide stays mounted.
 *
 * EVIDENCE CLASS. Mocked-network jsdom DOM. Not a browser, not layout proof.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryCache, QueryClientProvider } from "@tanstack/react-query";

/* ── The fake network. One recorder for both transports. ─────────────────────────── */
type Call = { transport: "apiRequest" | "fetch"; method: string; url: string };
const calls: Call[] = [];

/** Per-endpoint fixtures, shaped from the response types each mounted page actually declares
 *  (not one permissive object). A GET to any path NOT in this table is recorded in `unmatched`
 *  and answered `{ ok: true }`; the reachability tests assert `unmatched` stays empty, so a missing
 *  contract is a visible failure and never a silent empty page. */
const tierPrices = { ok: true, rows: [], total: 0, priced: 0, unpriced: 0, tiers: [], unpricedPairs: [], cadences: ["annual", "monthly"] };
const ROUTES: Record<string, unknown> = {
  /* MSPV W5-B — the reads the four new tabs add. */
  "/api/admin/mspv/schedulers": {
    ok: true,
    schedulers: {
      jobs: [
        {
          job: "partner_annual_vehicle_fee",
          lastRun: {
            state: "available",
            value: {
              id: "run-1", job: "partner_annual_vehicle_fee", startedAt: "2026-11-08T06:00:00.000Z", endedAt: "2026-11-08T06:00:02.000Z",
              outcome: "ok", error: null,
              summary: "4 vehicles checked, 2 annual fee entries created, 1 skipped at zero, 0 before bill_from, 1 missed (older than the grace window), 0 unparseable, 0 refused",
            },
          },
        },
      ],
    },
  },
  "/api/admin/partner-referrals": { ok: true, referrals: [] },
  "/api/admin/company-referral-retained-share": { ok: true, bps: null },
  // W0-17 adds these read-only contracts without changing navigation or writes.
  "/api/admin/company-standings/vehicle-impact": {
    ok: true, enabled: false, evaluatedAt: "2026-11-06T00:00:00.000Z", losingAccess: [], gainingAccess: [],
    counts: { losingAccess: 0, gainingAccess: 0, losingAccessWithInFlightDeployment: 0 },
  },
  "/api/guidance": { ok: true, records: {}, missing: [] },
  // Price Source Map (rows below) and the consolidated page's own tabs
  "/api/admin/pricing-models": { ok: true, models: [] },
  "/api/admin/subscriptions": { ok: true, subscriptions: [] },
  "/api/admin/invoices": { ok: true, invoices: [], total: 0 },
  "/api/admin/payments": { ok: true, items: [], total: 0, limit: 50, offset: 0 },
  "/api/admin/payment-gateway/config": { ok: true, gateway: { name: "fixture", mode: "test", supportedMethods: [], webhookUrl: "", version: "0" } },
  "/api/admin/payment-gateway/webhook-events": { ok: true, events: [] },
  "/api/admin/partner-pl": { ok: true, entries: [], totals: { pending: 0, paid: 0, all: 0 }, totalsCurrency: "USD" },
  "/api/admin/collective-payments/pl": { ok: true, entries: [], byCurrency: {}, total: 0 },
  "/api/admin/collective-payments/schedules": { ok: true, schedules: [], total: 0 },
  "/api/admin/collective-subscriptions": { ok: true, packages: [], configs: [] },
  "/api/admin/collective-subscriptions/airwallex-price-refs": { ok: true, refs: [] },
  "/api/admin/collective/member-subscription-tiers": { ok: true, tiers: [] },
  "/api/admin/collective-configs/env-fallback": { ok: true, rows: [] },
  "/api/admin/collective/renewal-worker-config": {
    ok: true, envValue: null, running: false,
    config: { enabled: false, pollIntervalMs: 60000, leadWindowSec: 0, maxConsecutiveFailures: 5, quietAfterWriteMin: 10, envOverrideAllowed: false, source: "db_row", updatedAt: null, updatedBy: null },
  },
  "/api/admin/collective/application-fee": { ok: true, amountMinor: null, currency: null, updatedAt: null, updatedBy: null, source: "missing" },
  "/api/admin/platform-fees": {
    ok: true,
    fees: [
      { key: "consortium.spv_deployment_fee", amountMinor: 24000, currency: "USD", updatedAt: "2026-11-01T09:30:00.000Z", updatedByUserId: "admin_demo", source: "db" },
      { key: "consortium.spv_annual_vehicle_fee", amountMinor: 0, currency: "USD", updatedAt: null, updatedByUserId: null, source: "db" },
    ],
  },
  "/api/admin/partner/commission-rates": { ok: true, rates: [] },
  "/api/admin/partner-fees": { ok: true, schedules: [], total: 0 },
  "/api/admin/consortium/subscription-tiers": { ok: true, tiers: [] },
  "/api/admin/consortium/spv-deployment-fee": { ok: true, spvDeploymentFee: null, unconfigured: true, divergences: [] },
  /* CP2775 C-12 (E-3) — the read-only deployment-fee reconciliation card on the promotions panel. */
  "/api/admin/consortium-spv/deployment-fee/reconciliation": { ok: true, generatedAt: "2026-10-26T00:00:00.000Z", readOk: true, totals: { charged: 0, pending: 0, exempt: 0, no_record: 0, unavailable: 0 }, rows: [], note: "", schemaNotes: [] },
  "/api/admin/partner-tiers": { ok: true, tiers: [] },
  // PricingClarityPanel: GET returns `{ ok, report: ClarityReport }` (server/lib/pricePeriodOfferAdminRoutes.ts).
  "/api/admin/price-clarity": { ok: true, report: { rows: [], liveCount: 0, retiredCount: 0, refusal: null } },
  // CompanyReferralEarningsPanel (admin): `{ ok, entries, totalsByCurrency, candidates, refundReceipts, attempts }`
  // (server/companyReferralEarningsRoutes.ts). `totalsByCurrency` is dereferenced unconditionally once data arrives.
  "/api/admin/company-referral-earnings": { ok: true, entries: [], totalsByCurrency: [], candidates: [], refundReceipts: [], attempts: [] },
  "/api/admin/partner-billing/tier-prices": tierPrices,
  "/api/admin/partner-billing/promotions": { ok: true, promotions: [], total: 0, pendingCount: 0 },
  "/api/admin/partner-billing/roster-reconcile": { ok: true, liveCount: 0, live: [], findings: [], reconciled: true, coverage: { total: 0, priced: 0, unpriced: 0 } },
  "/api/admin/partner-billing/decisions": { ok: true, decisions: [], openPercentPolicy: [], openCount: 0, awaitingOwner: [] },
  "/api/admin/spv-fee-obligations": { ok: true, obligations: [], total: 0, blockingCount: 0, states: [], waiveRoute: "" },
  /* PP2669 · B1-a — the Collective Subscriptions tab reads the member-category registry. */
  "/api/admin/collective/member-categories": { ok: true, categories: [] },
  /* PP2669 · B11 — the readiness panel on the Source Map tab. */
  "/api/admin/pricing-readiness": { ok: true, readiness: { checks: [], allOk: null, computedAt: "2026-10-22T00:00:00.000Z" } },
  "/api/admin/fee-admin-display-policy": {
    ok: true,
    policy: { singleTierMode: false, canonicalTierSlug: null, canonicalTierLabel: null, refusal: null, updatedAt: null, updatedBy: null, notes: null, tiers: [], offeredTiers: [] },
  },
  "/api/admin/billing-period-offer": {
    ok: true,
    offer: { annualOffered: true, monthlyOffered: false, model: "fixture", forbidX12Derivation: true, updatedAt: null, updatedBy: null, notes: null },
  },
};
const unmatched: string[] = [];
const queryErrors: string[] = [];
const pathOf = (url: string) => new URL(url, "http://fixture.invalid").pathname;

/** Deterministic Price Source Map rows: each "Open editor" names an existing tab key. */
const SOURCE_MAP_ROWS: Array<Record<string, unknown>> = [
  { id: "founder.capavate_annual", label: "Capavate annual plan", area: "capavate", authoritativeSource: "pricing_models", authoritativeKey: null, amountMinor: 120000, currency: "USD", billingPeriod: "annual", error: null, editorTab: "capavate-annual" },
  { id: "collective.member_tier_preview", label: "Collective membership — canonical preview", area: "collective", authoritativeSource: "admin_packages", authoritativeKey: "k", amountMinor: null, currency: null, billingPeriod: null, error: "COLLECTIVE_MEMBER_TIER_UNCONFIGURED: none", editorTab: "collective-tiers", note: "The price a member actually pays is resolved by member category; see Collective pricing" },
  { id: "consortium.spv_deployment_fee", label: "SPV deployment fee", area: "consortium", authoritativeSource: "platform_fees", authoritativeKey: "consortium.spv_deployment_fee", amountMinor: 24000, currency: "USD", billingPeriod: "one_off", error: null, editorTab: "tier-prices" },
  { id: "consortium.spv_annual_vehicle_fee", label: "Annual vehicle fee (platform default)", area: "consortium", authoritativeSource: "platform_fees", authoritativeKey: "consortium.spv_annual_vehicle_fee", amountMinor: 0, currency: "USD", billingPeriod: "annual", error: null, editorTab: "vehicle-fees" },
];
const bodyFor = (url: string): unknown => {
  if (url.includes("/api/admin/pricing-console/source-map")) return { ok: true, prices: SOURCE_MAP_ROWS, caches: [] };
  const p = pathOf(url);
  if (Object.prototype.hasOwnProperty.call(ROUTES, p)) return JSON.parse(JSON.stringify(ROUTES[p]));
  unmatched.push(url);
  return { ok: true };
};

const jsonResponse = (body: unknown) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => body,
    text: async () => JSON.stringify(body),
    clone() {
      return this;
    },
  }) as unknown as Response;

const apiRequestMock = vi.fn(async (method: string, url: string) => {
  calls.push({ transport: "apiRequest", method: String(method).toUpperCase(), url: String(url) });
  return jsonResponse(bodyFor(String(url)));
});

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...a: [string, string]) => apiRequestMock(...a) };
});

const fetchMock = vi.fn(async (input: unknown, init?: { method?: string }) => {
  const url = typeof input === "string" ? input : String((input as { url?: string })?.url ?? input);
  calls.push({ transport: "fetch", method: String(init?.method ?? "GET").toUpperCase(), url });
  return jsonResponse(bodyFor(url));
});

import AdminFeesConsolidated from "../AdminFeesConsolidated";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";


/* ── Harness ──────────────────────────────────────────────────────────────────────── */
function mountPage(props: { initialTab?: string } = {}) {
  const qc = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        queryErrors.push(`${JSON.stringify(query.queryKey)}: ${(error as Error)?.message ?? String(error)}`);
      },
    }),
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: Infinity,
        /* The app's real default queryFn issues GET `${queryKey.join("/")}`; a few panels (the Price Source
           Map) rely on it. This one answers through the same recorded transport. */
        queryFn: async ({ queryKey }) => {
          const res = await apiRequestMock("GET", String(queryKey.join("/")));
          if (!res.ok) throw new Error(`${queryKey.join("/")} → ${res.status}`);
          return res.json();
        },
      },
      mutations: { retry: false },
    },
  });
  const tree = (p: { initialTab?: string }) => (
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>
          <AdminFeesConsolidated {...p} />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>
  );
  const utils = render(tree(props));
  return { ...utils, qc, rerenderWith: (p: { initialTab?: string }) => utils.rerender(tree(p)) };
}

const trigger = (key: string) => screen.getByTestId(`tab-trigger-${key}`);
const tablist = () => screen.getByTestId("admin-fees-tablist");
const outerPanels = () =>
  Array.from(tablist().parentElement!.children).filter((el) => el.getAttribute("role") === "tabpanel") as HTMLElement[];
const visiblePanels = () => outerPanels().filter((p) => !p.hasAttribute("hidden") && p.getAttribute("data-state") === "active");
const settle = (qc: QueryClient) => waitFor(() => expect(qc.isFetching()).toBe(0));
const activate = (key: string) => fireEvent.mouseDown(trigger(key), { button: 0, ctrlKey: false });
const waitSelected = (key: string) =>
  waitFor(() => {
    expect(trigger(key).getAttribute("aria-selected")).toBe("true");
  });

beforeEach(() => {
  calls.length = 0;
  unmatched.length = 0;
  queryErrors.length = 0;
  apiRequestMock.mockClear();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  window.history.replaceState({}, "", "/admin/fees");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const NEW_TABS: ReadonlyArray<[string, string, string, string]> = [
  ["overview", "Overview", "Who pays what", "tab-overview"],
  ["vehicle-fees", "Vehicle (SPV) fees", "What partners pay per vehicle", "tab-vehicle-fees"],
  ["tier-display-cadence", "Tier display & cadence", "Tier display & billing cadence", "tab-tier-display-cadence"],
  ["discounts-referrals", "Discount codes & referrals", "Ways to pay less or earn", "tab-discounts-referrals"],
];

describe("W5-B · Overview is the default and reads only the Price Source Map", () => {
  it("opens on Overview with no ?tab=", async () => {
    const { qc } = mountPage();
    await waitSelected("overview");
    await settle(qc);
    expect(visiblePanels()).toHaveLength(1);
    expect(within(visiblePanels()[0]).getByTestId("tab-overview")).toBeTruthy();
    expect(unmatched).toEqual([]);
    expect(queryErrors).toEqual([]);
  });

  it("shows each amount from its source map row, and no amount when the row has none or is absent", async () => {
    const { qc } = mountPage();
    await settle(qc);
    await screen.findByTestId("overview-price-founder.capavate_annual");
    expect(screen.getByTestId("overview-price-amount-founder.capavate_annual").textContent).toMatch(/^\$1,200\.00 /);
    expect(screen.getByTestId("overview-price-amount-collective.member_tier_preview").textContent).toBe("No amount on record");
    expect(screen.getByTestId("overview-price-collective.member_tier_preview").textContent).toContain(
      "The price a member actually pays is resolved by member category; see Collective pricing",
    );
    expect(screen.getByTestId("overview-price-amount-consortium.spv_deployment_fee").textContent).toMatch(/^\$240\.00/);
    expect(screen.getByTestId("overview-price-amount-consortium.spv_annual_vehicle_fee").textContent).toMatch(/^\$0\.00 /);
    // Platform-wide has no row on the price list: it says so and shows no amount.
    const platform = screen.getByTestId("overview-card-platform");
    expect(within(platform).getByTestId("overview-card-empty-platform")).toBeTruthy();
    expect(platform.textContent).not.toMatch(/\$\d/);
    // Nothing on the Overview is a figure that the source map did not send.
    const figures = (screen.getByTestId("tab-overview").textContent ?? "").match(/\$[\d,]+\.\d\d/g) ?? [];
    expect(figures.sort()).toEqual(["$0.00", "$1,200.00", "$240.00"]);
  });

  it("removing a row from the source map removes its amount from the Overview", async () => {
    const saved = SOURCE_MAP_ROWS.splice(0, 1);
    try {
      const { qc } = mountPage();
      await settle(qc);
      await screen.findByTestId("overview-card-capavate");
      expect(screen.queryByTestId("overview-price-founder.capavate_annual")).toBeNull();
      expect(screen.getByTestId("overview-card-empty-capavate")).toBeTruthy();
      expect(screen.getByTestId("overview-card-capavate").textContent).not.toMatch(/\$\d/);
    } finally {
      SOURCE_MAP_ROWS.splice(0, 0, ...saved);
    }
  });

  it("the guide stays mounted and Overview opens it", async () => {
    const { qc } = mountPage();
    await settle(qc);
    const guide = screen.getByTestId("admin-fees-pricing-guide") as HTMLDetailsElement;
    expect(guide.tagName).toBe("DETAILS");
    guide.open = false;
    fireEvent.click(screen.getByTestId("overview-open-source-guide"));
    expect(guide.open).toBe(true);
    expect(screen.getByTestId("overview-open-source-guide").textContent).toBe("Open the detailed source guide");
  });
});

describe("W5-B · the four new tabs", () => {
  it.each(NEW_TABS)("%s: trigger label, plain label outside the trigger, and its panel mounts", async (key, label, plain, testid) => {
    const { qc } = mountPage({ initialTab: key === "overview" ? "source-map" : "overview" });
    await settle(qc);
    expect(trigger(key).textContent).toBe(label);
    const item = screen.getByTestId(`tab-item-${key}`);
    expect(item.contains(trigger(key))).toBe(true);
    const plainEl = screen.getByTestId(`tab-plain-label-${key}`);
    expect(plainEl.textContent).toBe(plain);
    expect(trigger(key).contains(plainEl)).toBe(false);
    activate(key);
    await waitSelected(key);
    await settle(qc);
    expect(visiblePanels()).toHaveLength(1);
    expect(within(visiblePanels()[0]).getByTestId(testid)).toBeTruthy();
    expect(unmatched).toEqual([]);
    expect(queryErrors).toEqual([]);
  });

  it("the signpost reads Pricing & Payments / <group> / <tab>", async () => {
    const { qc } = mountPage({ initialTab: "vehicle-fees" });
    await settle(qc);
    const sign = screen.getByTestId("admin-fees-active-context");
    const [path, label] = Array.from(sign.querySelectorAll("p")).map((el) => el.textContent);
    expect(path).toMatch(/^Pricing & Payments \/ .+ \/$/);
    expect(label).toBe("Vehicle (SPV) fees");
  });

  it("nothing sits between the sections label and the Tabs root", () => {
    mountPage();
    const label = document.getElementById("admin-fees-sections-label");
    expect(label?.nextElementSibling).toBe(tablist().parentElement);
  });

  it("Vehicle (SPV) fees: three moments, the release sentence, precedence, both platform defaults, the last run and the schedules", async () => {
    const { qc } = mountPage({ initialTab: "vehicle-fees" });
    await settle(qc);
    const panel = screen.getByTestId("tab-vehicle-fees");
    expect(within(panel).getByTestId("vehicle-fees-moments").querySelectorAll("li")).toHaveLength(3);
    expect(panel.textContent).toContain(
      "Management fee per LP per quarter and closing bonus are priced here but are not charged by the platform in this release",
    );
    const precedence = within(panel).getByTestId("vehicle-fees-precedence").textContent ?? "";
    expect(precedence.indexOf("Partner override")).toBeLessThan(precedence.indexOf("Tier default"));
    expect(precedence.indexOf("Tier default")).toBeLessThan(precedence.indexOf("Platform default"));
    await screen.findByTestId("vehicle-fee-default-consortium.spv_deployment_fee");
    expect(screen.getByTestId("vehicle-fee-default-amount-consortium.spv_deployment_fee").textContent).toMatch(/^\$240\.00/);
    expect(screen.getByTestId("vehicle-fee-default-amount-consortium.spv_annual_vehicle_fee").textContent).toMatch(/^\$0\.00/);
    /* Review A (post-build): each platform default names when and by whom it was last edited, from GET /api/admin/platform-fees. */
    expect(screen.getByTestId("vehicle-fee-default-edited-consortium.spv_deployment_fee").textContent).toBe("Last edited 2026-11-01 09:30 UTC by admin_demo");
    expect(screen.getByTestId("vehicle-fee-default-edited-consortium.spv_annual_vehicle_fee").textContent).toBe("Last edited: never (seeded value)");
    const line = await screen.findByTestId("vehicle-fees-last-run-line");
    expect(line.textContent).toBe(
      "Last annual fee run: ended 2026-11-08 06:00 UTC; 2 entries created, 1 skipped at zero, 1 missed, 0 refused.",
    );
    expect(screen.getByTestId("vehicle-fees-schedulers-link").getAttribute("href")).toBe("/admin/mspv/schedulers");
    // The partner fee schedules are mounted a second time, inside this tab.
    const tabPanel = visiblePanels()[0];
    expect(tabPanel.contains(panel)).toBe(true);
    expect(tabPanel.textContent).toContain("Consortium");
  });

  it("Vehicle (SPV) fees: a zero needs a declared reason, and a declared zero is sent through PUT /api/admin/platform-fees/:key", async () => {
    const { qc } = mountPage({ initialTab: "vehicle-fees" });
    await settle(qc);
    const id = "consortium.spv_annual_vehicle_fee";
    fireEvent.click(await screen.findByTestId(`vehicle-fee-default-edit-${id}`));
    fireEvent.change(screen.getByTestId(`vehicle-fee-default-input-${id}`), { target: { value: "0" } });
    fireEvent.click(screen.getByTestId(`vehicle-fee-default-save-${id}`));
    expect(screen.getByTestId(`vehicle-fee-default-error-${id}`).textContent).toContain("has to be declared");
    expect(calls.filter((c) => c.method !== "GET")).toEqual([]);
    fireEvent.click(screen.getByTestId(`vehicle-fee-default-free-${id}`));
    fireEvent.change(screen.getByTestId(`vehicle-fee-default-reason-${id}`), { target: { value: "Not charged yet" } });
    fireEvent.click(screen.getByTestId(`vehicle-fee-default-save-${id}`));
    await waitFor(() => expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1));
    expect(calls.find((c) => c.method === "PUT")!.url).toBe(`/api/admin/platform-fees/${encodeURIComponent(id)}`);
  });

  it("Vehicle (SPV) fees: nothing is shown for the last run when the job has never run", async () => {
    const saved = ROUTES["/api/admin/mspv/schedulers"];
    ROUTES["/api/admin/mspv/schedulers"] = { ok: true, schedulers: { jobs: [{ job: "partner_annual_vehicle_fee", lastRun: { state: "available", value: null } }] } };
    try {
      const { qc } = mountPage({ initialTab: "vehicle-fees" });
      await settle(qc);
      await screen.findByTestId("vehicle-fee-default-consortium.spv_annual_vehicle_fee");
      expect(screen.queryByTestId("vehicle-fees-last-run")).toBeNull();
    } finally {
      ROUTES["/api/admin/mspv/schedulers"] = saved;
    }
  });

  it("Discount codes & referrals: codes, the referral queue, the admin earnings and the applications line", async () => {
    const { qc } = mountPage({ initialTab: "discounts-referrals" });
    await settle(qc);
    const panel = screen.getByTestId("tab-discounts-referrals");
    expect(within(panel).getByTestId("referral-queue-card")).toBeTruthy();
    expect(within(panel).getByTestId("discounts-referrals-applications-line").textContent).toContain(
      "Partner firm applications are reviewed in Consortium Applications",
    );
    expect(calls.some((c) => c.url.startsWith("/api/admin/partner-referrals"))).toBe(true);
    expect(calls.some((c) => c.url.startsWith("/api/admin/company-referral-earnings"))).toBe(true);
  });

  it("Tier display & cadence: the three tier sections mount", async () => {
    const { qc } = mountPage({ initialTab: "tier-display-cadence" });
    await settle(qc);
    const panel = screen.getByTestId("tab-tier-display-cadence");
    expect(panel.children.length).toBeGreaterThanOrEqual(3);
  });
});

describe("W5-B · Fee Schedules keeps its five sections, with the jump list first", () => {
  it("jump list is the first child and the five sections follow it unchanged", async () => {
    const { qc } = mountPage({ initialTab: "fee-schedules" });
    await settle(qc);
    const tab = screen.getByTestId("tab-fee-schedules");
    expect(tab.firstElementChild).toBe(screen.getByTestId("fee-schedules-jump-list"));
    expect(tab.children).toHaveLength(6);
    for (let i = 0; i < 5; i += 1) expect(screen.getByTestId(`fee-schedules-jump-${i}`)).toBeTruthy();
    const target = tab.children.item(3) as HTMLElement;
    const spy = vi.fn();
    (target as unknown as { scrollIntoView: () => void }).scrollIntoView = spy;
    fireEvent.click(screen.getByTestId("fee-schedules-jump-2"));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("fee-schedules-link-vehicle-fees").getAttribute("href")).toBe("/admin/fees?tab=vehicle-fees");
  });
});
