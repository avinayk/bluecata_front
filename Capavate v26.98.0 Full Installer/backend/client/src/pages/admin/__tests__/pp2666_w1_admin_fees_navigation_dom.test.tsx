/**
 * PP2666 · WAVE 1 — the Pricing & Payments console shell, proven on the REAL mounted page.
 *
 * WHAT THIS FILE MOUNTS. The real default export of `AdminFeesConsolidated` — its real
 * `TabsList`, `TabsTrigger`s, `TabsContent`s and every real child page that a selected tab
 * mounts. Only the network is faked: `apiRequest` (read by every `useAdminQuery`) and
 * `fetch` (hand-rolled wrappers in some child pages) answer with sensible EMPTY successful
 * bodies and RECORD every call. No Tabs primitive, shell or tab body is mocked.
 *
 * EVIDENCE CLASS. Mocked-network jsdom DOM. It is NOT a browser, NOT layout/overflow proof
 * (jsdom has no layout; desktop/mobile visual QA is a separate gate), NOT a real API/DB test
 * and NOT live verification.
 *
 * WHAT IS ASSERTED
 *   1  structure   : 19 triggers, 6 groups, each present exactly once, with the literal keys,
 *                    labels, headings, grouping and order that shipped in v26.65.0; the tablist is
 *                    labelled, vertical, and has no other children; group headings are
 *                    presentational and not interactive.
 *   2  reachability: every one of the 19 tabs can be activated by pointer, and exactly ONE panel
 *                    is visible, correctly linked to its trigger, with its real body mounted.
 *   3  signpost    : `admin-fees-active-context` exists once, is not a heading/tab/tabpanel, names the
 *                    active group and tab, and follows the selection.
 *   4  keyboard    : Up/Down move through the index in DOM order across the group headings (and wrap),
 *                    Home/End jump to the ends, selection follows focus, and the URL follows.
 *   5  URL/history : `?tab=` > `initialTab` > first tab; invalid values fall through; navigation pushes
 *                    (Back returns), keeps the legacy pathname, and survives re-render.
 *   6  no writes   : across all of the above not one non-GET request is made.
 *
 * Selectors are `data-testid`s. The signpost deliberately repeats a group heading and a tab label,
 * so `getByText(label)` would be ambiguous and is never used.
 *
 * Nothing here edits or weakens any existing test (w73, wave188, wave131 are untouched).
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
  /* PIN MOVE (Wave 5 W5-B, LD-W5-04): fixtures for the reads the four new tabs make when activated.
     Vehicle (SPV) fees reads the scheduler page (no run recorded here, so no run line is shown);
     Discount codes & referrals reads the referral queue and the retained-share setting. */
  "/api/admin/mspv/schedulers": { ok: true, schedulers: { jobs: [] } },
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
  /* PIN MOVE (API hub Wave 2): the Sponsorship plans tab reads the integrations list and the consent record. */
  "/api/admin/partner-integrations": { items: [], total: 0 },
  "/api/admin/guidance": { ok: true, approvers: [], records: [] },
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
  /* PIN MOVE (Pricing Wave P, R-P-10 / A-WP-4): the Application Fee tab reads the payment-window setting. */
  "/api/admin/collective/presentation-fees/settings": { ok: true, applicationPaymentExpiryDays: 14, minDays: 1, maxDays: 90, version: 1 },
  "/api/admin/platform-fees": { ok: true, fees: [] },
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
  /* Pricing Wave L (A-WL-16, R-25) — the "All platform fees: displayed vs charged" card on the Displayed vs charged tab. */
  "/api/admin/pricing-console/displayed-vs-charged": { ok: true, rows: [] },
  /* PIN MOVE (pricing schedules A-WL-11 / R-29): the Annual plan price tab mounts the resolver-backed founder annual price card,
     whose one read is this endpoint; no live model in this fixture, so the card renders its empty state. */
  "/api/admin/pricing-console/founder-annual-price": { ok: true, available: false, amountMinor: null, currency: null, source: "unconfigured" },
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
const SOURCE_MAP_ROWS = [
  { id: "pp-a", label: "Fixture price A", area: "consortium", authoritativeSource: "fixture_a", authoritativeKey: null, amountMinor: null, currency: null, billingPeriod: null, error: "fixture: no amount", editorTab: "tier-prices" },
  { id: "pp-b", label: "Fixture price B", area: "capavate", authoritativeSource: "fixture_b", authoritativeKey: null, amountMinor: null, currency: null, billingPeriod: null, error: "fixture: no amount", editorTab: "payments" },
  { id: "pp-c", label: "Fixture price C", area: "admin", authoritativeSource: "fixture_c", authoritativeKey: null, amountMinor: null, currency: null, billingPeriod: null, error: "fixture: no amount", editorTab: "config" },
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

/* ── Literal expectations, copied from the v26.65.0 shell. NOT derived from the component's
 *    own exports, so a silent change to a key, label, heading or grouping fails here. ───── */
/* PIN MOVE (Wave 5 W5-B, LD-W5-04): 19 tabs in 6 groups → 23 tabs in 8 groups. Shipped headings,
 * slugs and labels byte-identical; four new tabs (overview, vehicle-fees, tier-display-cadence,
 * discounts-referrals); fee-schedules moves to "Everything on one page"; application-fee and
 * discount-codes move to "Platform-wide". */
const EXPECTED_GROUPS: ReadonlyArray<{ key: string; heading: string; tabs: ReadonlyArray<[string, string]> }> = [
  { key: "start-here", heading: "Start here", tabs: [
    ["overview", "Overview"],
    ["source-map", "Price Source Map"],
    ["config", "Config"],
  ] },
  { key: "consortium-partners", heading: "Consortium partners", tabs: [
    ["tier-prices", "Partner Tier Prices & Billing Ops"],
    ["vehicle-fees", "Vehicle (SPV) fees"],
    ["tier-display-cadence", "Tier display & cadence"],
    ["consortium-promotions", "Consortium Partner Promotions"],
    ["commission-rates", "Commission Rates"],
    ["partner-pl", "Partner P&L"],
  ] },
  { key: "capavate-founders", heading: "Capavate (founders)", tabs: [
    ["capavate-annual", "Capavate Annual Plan"],
    ["capavate-pricing", "Capavate Pricing & Gateway"],
    ["pricing-models", "Pricing Models"],
    ["sponsorship-plans", "Sponsorship plans"], /* PIN MOVE (API hub Wave 2, W2_INTERFACES section 8; moved to the Capavate founders group at the Wave 2 fold, AM-API-63) */
  ] },
  { key: "collective-members", heading: "Collective (members)", tabs: [
    ["collective-tiers", "Collective Tiers"],
    ["collective-subscriptions", "Collective Subscriptions"],
    ["collective-payment-schedules", "Collective Payment Schedules"],
    ["collective-pl", "Collective Payment P&L"],
  ] },
  { key: "platform-wide", heading: "Platform-wide", tabs: [
    ["application-fee", "Application Fee"],
    ["discount-codes", "Discount Codes"],
    ["discounts-referrals", "Discount codes & referrals"],
  ] },
  { key: "money-in-money-out", heading: "Money in, money out", tabs: [
    ["payments", "Payments"],
    ["ledger-invoices", "Ledger & Invoices"],
  ] },
  { key: "check-and-diagnose", heading: "Check and diagnose", tabs: [
    ["displayed-vs-charged", "Displayed vs Charged"],
  ] },
  { key: "everything-on-one-page", heading: "Everything on one page", tabs: [
    ["fee-schedules", "Fee Schedules"],
  ] },
];

const ORDER: string[] = EXPECTED_GROUPS.flatMap((g) => g.tabs.map(([k]) => k));
const LABEL = new Map<string, string>(EXPECTED_GROUPS.flatMap((g) => g.tabs));
const GROUP_OF = new Map<string, string>(EXPECTED_GROUPS.flatMap((g) => g.tabs.map(([k]) => [k, g.heading] as [string, string])));
/* PIN MOVE (W5-B): each trigger now sits in its nav item wrapper `tab-item-<key>` (with the plain-language line
   above it), so the list children are the headings and the item wrappers. */
const NAV_SEQUENCE: string[] = EXPECTED_GROUPS.flatMap((g) => [`tab-group-${g.key}`, ...g.tabs.map(([k]) => `tab-item-${k}`)]);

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
const selectedKeys = () =>
  ORDER.filter((k) => trigger(k).getAttribute("aria-selected") === "true" && trigger(k).getAttribute("data-state") === "active");
/** The 19 OUTER panels only: direct children of the Tabs root that hold the tablist. Child pages mount
 *  their own nested tabs (e.g. Capavate Pricing & Gateway), whose tabpanels must not be counted. */
const outerPanels = () =>
  Array.from(tablist().parentElement!.children).filter((el) => el.getAttribute("role") === "tabpanel") as HTMLElement[];
const visiblePanels = () =>
  outerPanels().filter((p) => !p.hasAttribute("hidden") && p.getAttribute("data-state") === "active");
const settle = (qc: QueryClient) => waitFor(() => expect(qc.isFetching()).toBe(0));
const expectCleanNetwork = () => {
  expect(queryErrors).toEqual([]);
  expect(unmatched).toEqual([]);
};
const currentSearch = () => window.location.search;
/** Radix triggers activate on mousedown (primary button, no ctrl), not on click. */
const activate = (key: string) => fireEvent.mouseDown(trigger(key), { button: 0, ctrlKey: false });
const waitSelected = (key: string) =>
  waitFor(() => {
    expect(selectedKeys()).toEqual([key]);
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

/* ═════════════════════════════════════ 1 · STRUCTURE ═══════════════════════════════ */
describe("PP2666-W1 · 1 structure of the shell", () => {
  it("S1 all 23 triggers exist exactly once, with the shipped keys and labels, in the shipped order", () => {
    mountPage();
    const triggers = within(tablist()).getAllByRole("tab");
    expect(triggers).toHaveLength(24); /* PIN MOVE (W5-B): 19 → 23; (API hub Wave 2): 23 → 24 */
    expect(triggers.map((t) => t.getAttribute("data-testid"))).toEqual(ORDER.map((k) => `tab-trigger-${k}`));
    for (const key of ORDER) {
      expect(screen.getAllByTestId(`tab-trigger-${key}`)).toHaveLength(1);
      expect(trigger(key).textContent).toBe(LABEL.get(key));
    }
    // Radix identity: a trigger is a tab with its own controls linkage.
    for (const t of triggers) expect(t.getAttribute("aria-controls")).toBeTruthy();
  });

  it("S2 all 8 groups exist exactly once, with the shipped headings, each directly before its own tabs", () => {
    mountPage();
    for (const g of EXPECTED_GROUPS) {
      const all = screen.getAllByTestId(`tab-group-${g.key}`);
      expect(all).toHaveLength(1);
      expect(all[0].textContent).toBe(g.heading);
    }
    expect(document.querySelectorAll('[data-testid^="tab-group-"]')).toHaveLength(8); /* PIN MOVE (W5-B): 6 → 8 */
    const kids = Array.from(tablist().children).map((el) => el.getAttribute("data-testid"));
    // Headings and triggers are siblings in ONE sequence and nothing else lives in the list.
    expect(kids).toEqual(NAV_SEQUENCE);
    expect(kids).toHaveLength(32); /* PIN MOVE (W5-B): 25 → 31 (23 items + 8 headings); (API hub Wave 2): 32 (24 items + 8 headings) */
  });

  it("S3 the tablist is labelled and vertical", () => {
    mountPage();
    const list = tablist();
    expect(list.getAttribute("role")).toBe("tablist");
    expect(screen.getByRole("tablist", { name: "Pricing and payments sections" })).toBe(list);
    const labelId = list.getAttribute("aria-labelledby");
    expect(labelId).toBe("admin-fees-sections-label");
    expect(document.querySelectorAll('[id="admin-fees-sections-label"]')).toHaveLength(1);
    const label = document.getElementById(labelId!);
    expect(label?.textContent).toBe("Pricing and payments sections");
    expect(list.contains(label)).toBe(false);
    expect(label?.nextElementSibling).toBe(list.parentElement);
    expect(list.getAttribute("aria-orientation")).toBe("vertical");
  });

  it("S4 group headings are presentational and NOT interactive; none is a heading element", () => {
    mountPage();
    for (const g of EXPECTED_GROUPS) {
      const el = screen.getByTestId(`tab-group-${g.key}`);
      expect(el.getAttribute("role")).toBe("presentation");
      expect(el.hasAttribute("tabindex")).toBe(false);
      expect(el.hasAttribute("onclick")).toBe(false);
      expect(el.matches("a,button,input,select,textarea,[role=tab],[role=button],[role=link]")).toBe(false);
      expect(el.querySelector("a,button,input,select,textarea,[tabindex]")).toBeNull();
      expect(/^H[1-6]$/.test(el.tagName)).toBe(false);
    }
    // Clicking a heading changes nothing.
    const before = selectedKeys();
    fireEvent.mouseDown(screen.getByTestId("tab-group-money-in-money-out"), { button: 0 });
    fireEvent.click(screen.getByTestId("tab-group-money-in-money-out"));
    expect(selectedKeys()).toEqual(before);
    expect(currentSearch()).toBe("");
  });

  it("S5 the root is still the same page: its container and header render", () => {
    mountPage();
    expect(screen.getByTestId("admin-fees-consolidated")).toBeTruthy();
    expect(screen.getByTestId("admin-fees-consolidated").contains(tablist())).toBe(true);
  });
});

/* ═════════════════════════════ 2 · EVERY TAB IS REACHABLE ══════════════════════════ */
describe("PP2666-W1 · 2 all 23 panels are reachable", () => {
  it.each(ORDER)("R %s — activates by pointer, one visible linked panel, real body mounted, URL follows", async (key) => {
    const { qc } = mountPage();
    if (key !== ORDER[0]) {
      activate(key);
    }
    await waitSelected(key);
    expect(outerPanels()).toHaveLength(24); /* PIN MOVE (W5-B): 19 → 23; (API hub Wave 2): 23 → 24 */
    const panels = visiblePanels();
    expect(panels).toHaveLength(1);
    const panel = panels[0];
    // controlled linkage, both directions
    expect(trigger(key).getAttribute("aria-controls")).toBe(panel.id);
    expect(panel.getAttribute("aria-labelledby")).toBe(trigger(key).id);
    // the real body mounted (a hidden shell would be empty), and every other panel is hidden and empty
    await waitFor(() => expect(panel.childElementCount).toBeGreaterThan(0));
    const hidden = outerPanels().filter((p) => p !== panel);
    expect(hidden).toHaveLength(23); /* PIN MOVE (W5-B): 18 → 22; (API hub Wave 2): 22 → 23 */
    for (const p of hidden) {
      expect(p.hasAttribute("hidden")).toBe(true);
      expect(p.childElementCount).toBe(0);
    }
    if (key !== ORDER[0]) expect(currentSearch()).toBe(`?tab=${key}`);
    await settle(qc);
    expectCleanNetwork(); // every query the real page issued found a fixture and none errored
  });

  it("R-all one pass through all 23 in a single mounted page, no stale selection, no duplicate selection", async () => {
    const { qc } = mountPage();
    for (const key of ORDER) {
      activate(key);
      await waitSelected(key);
      expect(visiblePanels()).toHaveLength(1);
    }
    expect(currentSearch()).toBe(`?tab=${ORDER[ORDER.length - 1]}`);
    await settle(qc);
    expectCleanNetwork();
  });
});

/* ═════════════════════════════════════ 3 · SIGNPOST ════════════════════════════════ */
describe("PP2666-W1 · 3 the derived active-context signpost", () => {
  const signpost = () => screen.getByTestId("admin-fees-active-context");

  it("G1 exactly one signpost; it is not a heading, tab, tablist or tabpanel, and is outside the tablist", () => {
    mountPage();
    expect(screen.getAllByTestId("admin-fees-active-context")).toHaveLength(1);
    const el = signpost();
    expect(/^H[1-6]$/.test(el.tagName)).toBe(false);
    expect(el.closest("h1,h2,h3,h4,h5,h6")).toBeNull();
    expect(el.matches('[role="tab"],[role="tablist"],[role="tabpanel"],[role="heading"]')).toBe(false);
    expect(el.closest('[role="tablist"]')).toBeNull();
    expect(el.closest('[role="tabpanel"]')).toBeNull();
    expect(el.matches("a,button,input,select,textarea")).toBe(false);
  });

  it("G2 it names the active group and the active tab (heading first), and follows every selection", async () => {
    mountPage();
    /* PIN MOVE (W5-B): the default tab is "overview" (was "source-map"). */
    for (const key of ["overview", "source-map", "partner-pl", "pricing-models", "collective-pl", "discount-codes", "displayed-vs-charged"]) {
      if (key !== "overview") activate(key);
      await waitSelected(key);
      await waitFor(() => {
        const text = signpost().textContent ?? "";
        expect(text).toContain(GROUP_OF.get(key)!);
        expect(text).toContain(LABEL.get(key)!);
        expect(text.indexOf(GROUP_OF.get(key)!)).toBeLessThan(text.indexOf(LABEL.get(key)!));
      });
    }
  });

  it("G3 it invents no amounts: no currency symbol or percent beyond the labels themselves", async () => {
    mountPage();
    for (const key of ORDER) {
      activate(key);
      await waitSelected(key);
      const own = `${GROUP_OF.get(key)} ${LABEL.get(key)}`;
      const residue = (signpost().textContent ?? "").replace(GROUP_OF.get(key)!, "").replace(LABEL.get(key)!, "");
      expect(residue).not.toMatch(/[$€£%]/);
      expect(own.length).toBeGreaterThan(0);
    }
  });

  it("G4 the signpost duplicates a label, so triggers and groups are still found uniquely by testid", async () => {
    mountPage();
    activate("payments");
    await waitSelected("payments");
    expect(signpost().textContent).toContain("Payments");
    expect(screen.getAllByTestId("tab-trigger-payments")).toHaveLength(1);
    expect(screen.getAllByTestId("tab-group-money-in-money-out")).toHaveLength(1);
  });
});

/* ═════════════════════════════════════ 4 · KEYBOARD ════════════════════════════════ */
describe("PP2666-W1 · 4 keyboard traversal (vertical index)", () => {
  const press = (key: string) => fireEvent.keyDown(document.activeElement as HTMLElement, { key });

  it("K1 Down/Up follow DOM order across group headings, selection follows focus, URL follows", async () => {
    mountPage();
    trigger(ORDER[0]).focus();
    expect(document.activeElement).toBe(trigger(ORDER[0]));
    for (let i = 1; i < ORDER.length; i += 1) {
      press("ArrowDown");
      await waitSelected(ORDER[i]);
      expect(document.activeElement).toBe(trigger(ORDER[i]));
      expect(currentSearch()).toBe(`?tab=${ORDER[i]}`);
    }
    for (let i = ORDER.length - 2; i >= 0; i -= 1) {
      press("ArrowUp");
      await waitSelected(ORDER[i]);
      expect(document.activeElement).toBe(trigger(ORDER[i]));
    }
  });

  it("K2 Down from the last wraps to the first; Up from the first wraps to the last", async () => {
    mountPage();
    trigger(ORDER[0]).focus();
    press("ArrowUp");
    await waitSelected(ORDER[ORDER.length - 1]);
    press("ArrowDown");
    await waitSelected(ORDER[0]);
  });

  it("K3 End jumps to the last tab and Home to the first, from the middle", async () => {
    mountPage();
    activate("payments");
    await waitSelected("payments");
    trigger("payments").focus();
    press("End");
    await waitSelected(ORDER[ORDER.length - 1]);
    press("Home");
    await waitSelected(ORDER[0]);
  });

  it("K4 only one tab stop: the selected trigger is tabbable, every other trigger and heading is not", async () => {
    mountPage();
    activate("config");
    await waitSelected("config");
    const stops = within(tablist())
      .getAllByRole("tab")
      .filter((t) => t.getAttribute("tabindex") === "0");
    expect(stops.map((t) => t.getAttribute("data-testid"))).toEqual(["tab-trigger-config"]);
    for (const g of EXPECTED_GROUPS) expect(screen.getByTestId(`tab-group-${g.key}`).hasAttribute("tabindex")).toBe(false);
  });
});

/* ═══════════════════════════════ 5 · URL, HISTORY, LEGACY ══════════════════════════ */
describe("PP2666-W1 · 5 deep links, legacy initialTab, precedence and history", () => {
  it("U1 no ?tab and no initialTab → the first tab", async () => {
    mountPage();
    await waitSelected("overview"); /* PIN MOVE (W5-B, A-W5-11): was "source-map" */
  });

  it("U2 a valid ?tab deep link selects that tab, for every one of the 23 keys", async () => {
    for (const key of ORDER) {
      window.history.replaceState({}, "", `/admin/fees?tab=${key}`);
      const { unmount } = mountPage();
      await waitSelected(key);
      unmount();
    }
  });

  it("U3 legacy initialTab alone selects its tab and the legacy pathname is kept on navigation", async () => {
    window.history.replaceState({}, "", "/admin/partner-fees");
    mountPage({ initialTab: "fee-schedules" });
    await waitSelected("fee-schedules");
    activate("tier-prices");
    await waitSelected("tier-prices");
    expect(window.location.pathname).toBe("/admin/partner-fees");
    expect(currentSearch()).toBe("?tab=tier-prices");
  });

  it("U4 the other legacy entry (collective schedules) deep-links the same way", async () => {
    window.history.replaceState({}, "", "/admin/collective-payment-schedules");
    mountPage({ initialTab: "collective-payment-schedules" });
    await waitSelected("collective-payment-schedules");
  });

  it("U5 precedence: a valid ?tab beats initialTab", async () => {
    window.history.replaceState({}, "", "/admin/partner-fees?tab=payments");
    mountPage({ initialTab: "fee-schedules" });
    await waitSelected("payments");
  });

  it("U6 an invalid ?tab falls through to initialTab, and then to the first tab", async () => {
    window.history.replaceState({}, "", "/admin/partner-fees?tab=not-a-tab");
    const a = mountPage({ initialTab: "fee-schedules" });
    await waitSelected("fee-schedules");
    a.unmount();
    window.history.replaceState({}, "", "/admin/fees?tab=not-a-tab");
    const b = mountPage();
    await waitSelected("overview"); /* PIN MOVE (W5-B): was "source-map" */
    b.unmount();
    window.history.replaceState({}, "", "/admin/fees?tab=");
    mountPage();
    await waitSelected("overview"); /* PIN MOVE (W5-B): was "source-map" */
  });

  it("U7 an unknown initialTab is ignored → the first tab", async () => {
    mountPage({ initialTab: "nonsense" });
    await waitSelected("overview"); /* PIN MOVE (W5-B): was "source-map" */
  });

  it("U8 selecting a tab PUSHES a history entry; Back returns to the previous tab; Forward returns again", async () => {
    mountPage();
    const start = window.history.length;
    activate("payments");
    await waitSelected("payments");
    activate("config");
    await waitSelected("config");
    expect(window.history.length).toBe(start + 2);
    window.history.back();
    await waitSelected("payments");
    expect(currentSearch()).toBe("?tab=payments");
    window.history.back();
    await waitSelected("overview"); /* PIN MOVE (W5-B): was "source-map" */
    expect(currentSearch()).toBe("");
    window.history.forward();
    await waitSelected("payments");
  });

  it("U9 other query parameters are not required to survive, but the selected tab survives a re-render", async () => {
    const view = mountPage();
    activate("discount-codes");
    await waitSelected("discount-codes");
    view.rerenderWith({});
    await waitSelected("discount-codes");
  });

  it("U10 the real Price Source Map's \"Open editor\" buttons navigate to exactly the tab they name", async () => {
    /* PIN MOVE (W5-B): the Source Map is no longer the default tab, so the test opens it by ?tab=source-map. */
    window.history.replaceState({}, "", "/admin/fees?tab=source-map");
    mountPage();
    await waitSelected("source-map");
    for (const row of SOURCE_MAP_ROWS) {
      const go = await screen.findByTestId(`price-source-goto-${row.id}`);
      fireEvent.click(go);
      await waitSelected(row.editorTab);
      expect(currentSearch()).toBe(`?tab=${row.editorTab}`);
      window.history.back();
      await waitSelected("source-map");
    }
  });
});

/* ═════════════════════════════════════ 6 · NO WRITES ═══════════════════════════════ */
describe("PP2666-W1 · 6 navigation performs no write", () => {
  it("W1 pointer, keyboard, URL and history navigation across all 23 tabs issue ONLY GET requests", async () => {
    window.history.replaceState({}, "", "/admin/fees");
    mountPage();
    for (const key of ORDER) {
      activate(key);
      await waitSelected(key);
    }
    trigger(ORDER[ORDER.length - 1]).focus();
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Home" });
    await waitSelected(ORDER[0]);
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "End" });
    await waitSelected(ORDER[ORDER.length - 1]);
    window.history.back();
    await waitFor(() => expect(selectedKeys()).not.toEqual([ORDER[ORDER.length - 1]]));
    expect(calls.length).toBeGreaterThan(0); // the harness really recorded traffic
    expect(calls.filter((c) => c.method !== "GET")).toEqual([]);
    expect(queryErrors).toEqual([]);
  });

  it("W2 requests are same-origin relative API reads only (no external host)", async () => {
    mountPage();
    for (const key of ["capavate-pricing", "payments", "config", "tier-prices"]) {
      activate(key);
      await waitSelected(key);
    }
    for (const c of calls) expect(c.url.startsWith("/") || c.url.startsWith(window.location.origin)).toBe(true);
  });
});
