/**
 * Partner API hub · Wave 2 · Group C — the Sponsorships and Receivables tabs of one integration,
 * mounted at /admin/partner-integrations?integration=&tab=. Every row, count and total comes from the
 * faked JSON of W2_INTERFACES section 4; the guidance store answers empty, so every sentence is the
 * seeded wording of its record (migration 0308).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const api = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});
vi.mock("@/lib/entitlement", () => ({ useEntitlement: () => ({ data: { identity: { name: "Admin" }, isAdmin: true } }) }));
vi.mock("@/lib/useActiveCompany", () => ({ useActiveCompany: () => ({ data: null }), useActiveCompanyId: () => null }));
vi.mock("@/lib/partner/usePartnerMembership", () => ({ usePartnerMembership: () => ({ ready: true, isPartner: false, identity: null }) }));
vi.mock("@/lib/legalDrawer", () => ({ useLegalDrawer: () => ({ openDrawer: vi.fn() }) }));
vi.mock("@/components/ChapterSelector", () => ({ ChapterSelector: () => null }));
vi.mock("@/components/feeds/MarketTicker", () => ({ MarketTicker: () => null }));
vi.mock("@/components/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("@/components/CompanySwitcher", () => ({ CompanySwitcher: () => null }));
vi.mock("@/components/CapCollectiveToggle", () => ({ CapCollectiveToggle: () => null }));
vi.mock("@/components/LegalFooterLinks", () => ({ LegalFooterLinks: () => null }));
vi.mock("@/components/ArchivedWorkspaceBanner", () => ({ ArchivedWorkspaceBanner: () => null }));
vi.mock("@/components/AuditChainP0Banner", () => ({ AuditChainP0Banner: () => null }));
vi.mock("@/components/CollectiveMemberGate", () => ({ CollectiveMemberGate: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/wishlist/WishList", () => ({
  WishListProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  WishListLauncher: () => null,
}));

import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { formatMinorOrUnavailable } from "@/lib/moneyDisplay";
import { fmtLocaleDateTime } from "@/lib/format";
import { click, fail, handle, harness, INT, json, mount, never, resetHarness, T1, tabUrl, text, type, writes } from "./api_w1_c_harness";
import { body, obligation, sponsorship, T2, title } from "./api_w2_c_harness";

const NOT_AVAILABLE = body("common.not_available");
const NONE = body("common.none");
const when = (iso: string) => fmtLocaleDateTime(iso, undefined, undefined, NOT_AVAILABLE);
const usd = (minor: number) => formatMinorOrUnavailable(minor, "USD", { placeholder: NOT_AVAILABLE });
const cad = (minor: number) => formatMinorOrUnavailable(minor, "CAD", { placeholder: NOT_AVAILABLE });
const jpy = (minor: number) => formatMinorOrUnavailable(minor, "JPY", { placeholder: NOT_AVAILABLE });

const SPONSORSHIPS = `GET ${INT}/sponsorships`;
const RECEIVABLES = `GET ${INT}/receivables`;

const sponsorshipRows = () => [
  sponsorship(),
  sponsorship({ id: "sp_2", companyId: "co_2", companyName: null, externalRef: null, state: "active", startsAt: T1, endsAt: T2, acceptedAt: T1 }),
  sponsorship({ id: "sp_3", companyId: "co_3", companyName: "Borealis Labs", externalRef: "NW-0003", state: "held", holdReason: "plan_inactive", wholesaleMinor: 0, currency: null }),
  sponsorship({ id: "sp_4", companyId: "co_4", state: "revoked", revokedAt: T1, revokeReason: "Sent to the wrong company", wholesaleMinor: null, currency: null }),
  sponsorship({ id: "sp_5", companyId: "co_5", state: "ended", startsAt: T1, endsAt: T2, wholesaleMinor: 5000, currency: "JPY" }),
];

const receivables = () => ({
  currencies: [
    {
      currency: "CAD",
      counts: { pending: 1, invoiced: 0, paid: 0, writtenOff: 0 },
      totals: { pendingMinor: 95000, invoicedMinor: 0, paidMinor: 0, writtenOffMinor: 0 },
      items: [obligation({ id: "ob_c1", currency: "CAD", amountMinor: 95000, companyId: "co_7", companyName: null, externalRef: null })],
    },
    {
      currency: "USD",
      counts: { pending: 1, invoiced: 1, paid: 1, writtenOff: 1 },
      totals: { pendingMinor: 120000, invoicedMinor: 240000, paidMinor: 60000, writtenOffMinor: 30000 },
      items: [
        obligation(),
        obligation({ id: "ob_2", companyId: "co_2", amountMinor: 240000, state: "invoiced", invoiceReference: "INV-2041", invoicedAt: T1 }),
        obligation({ id: "ob_3", companyId: "co_3", amountMinor: 60000, state: "paid", invoiceReference: "INV-2040", invoicedAt: T1, paidReference: "WIRE-77", paidAt: T2 }),
        obligation({ id: "ob_4", companyId: "co_4", amountMinor: 30000, state: "written_off", writtenOffReason: "Partner closed", writtenOffAt: T2 }),
      ],
    },
  ],
});

beforeEach(() => {
  resetHarness();
  api.mockReset();
  api.mockImplementation(handle);
  harness.routes[SPONSORSHIPS] = () => json({ items: sponsorshipRows(), total: 5 });
  harness.routes[RECEIVABLES] = () => json(receivables());
  /* PIN MOVE (Group A, post-build fold A-4, R-N-32): the instalment read answers the same receivables, each verified
     to have no instalments (recorded before instalments existed), so the action dialog may show the whole-term amount. */
  harness.routes[`${RECEIVABLES}?include=instalments`] = () =>
    json({ currencies: receivables().currencies.map((g) => ({ ...g, items: g.items.map((o) => ({ ...o, instalments: [], derivedLabel: null })) })) });
});
afterEach(() => cleanup());

describe("the Sponsorships tab", () => {
  it("is a tab of the integration page, named by its record, and is mounted only when chosen", async () => {
    mount(tabUrl("overview"));
    await screen.findByTestId("api-admin-integration");
    expect(text("api-admin-tab-sponsorships")).toBe(title("sponsorships.tab"));
    expect(screen.queryByTestId("api-admin-sponsorships")).toBeNull();
    expect(harness.calls.some((c) => c.url.includes("/sponsorships"))).toBe(false);
    click("api-admin-tab-sponsorships");
    await screen.findByTestId("api-admin-sponsorships");
    expect(window.location.search).toContain("tab=sponsorships");
    expect(screen.getByTestId("api-admin-tab-sponsorships").getAttribute("aria-selected")).toBe("true");
  });

  it("has loading, error (with retry) and empty states", async () => {
    harness.routes[SPONSORSHIPS] = never;
    mount(tabUrl("sponsorships"));
    expect((await screen.findByTestId("api-admin-loading-sponsorships")).textContent).toBe(body("common.loading"));
    cleanup();
    harness.routes[SPONSORSHIPS] = fail;
    mount(tabUrl("sponsorships"));
    await screen.findByTestId("api-admin-error-sponsorships");
    harness.routes[SPONSORSHIPS] = () => json({ items: [], total: 0 });
    click("api-admin-retry-sponsorships");
    expect((await screen.findByTestId("api-admin-empty-sponsorships")).textContent).toBe(body("sponsorships.empty"));
  });

  it("lists each sponsorship with its company, plan, state, dates and the partner price in its own currency", async () => {
    mount(tabUrl("sponsorships"));
    await screen.findByTestId("api-admin-sponsorship-row-sp_1");
    expect(text("api-admin-heading-sponsorships-list")).toBe(title("sponsorships.list"));
    expect(text("api-admin-sponsorship-company-name-sp_1")).toBe("Acme Robotics");
    expect(text("api-admin-sponsorship-company-ref-sp_1")).toBe(`${title("companies.external_ref")}: NW-0001`);
    expect(text("api-admin-sponsorship-company-id-sp_1")).toBe("co_1");
    expect(text("api-admin-sponsorship-plan-sp_1")).toBe(`NW-ANNUAL${title("plans.version")}: 2`);
    expect(text("api-admin-chip-sponsorship-state-sp_1")).toBe(body("state.sponsorship_pending_acceptance"));
    expect(text("api-admin-sponsorship-starts-sp_1")).toBe(body("sponsorships.not_started"));
    expect(text("api-admin-sponsorship-ends-sp_1")).toBe(body("sponsorships.not_started"));
    expect(text("api-admin-sponsorship-amount-sp_1")).toBe(usd(120000));
    expect(text("api-admin-sponsorship-amount-sp_1")).toContain("1,200.00");
    expect(text("api-admin-sponsorship-why-sp_1")).toBe(NONE);
    expect(text("api-admin-sponsorship-revoked-sp_1")).toBe(NONE);

    /* a company with no name and no partner id shows its Capavate id only */
    expect(screen.queryByTestId("api-admin-sponsorship-company-name-sp_2")).toBeNull();
    expect(screen.queryByTestId("api-admin-sponsorship-company-ref-sp_2")).toBeNull();
    expect(text("api-admin-sponsorship-company-id-sp_2")).toBe("co_2");
    expect(text("api-admin-chip-sponsorship-state-sp_2")).toBe(body("state.sponsorship_active"));
    expect(text("api-admin-sponsorship-starts-sp_2")).toBe(when(T1));
    expect(text("api-admin-sponsorship-ends-sp_2")).toBe(when(T2));

    /* zero is said as no charge; an amount that was not sent is not shown as zero; yen has no decimals */
    expect(text("api-admin-sponsorship-amount-sp_3")).toBe(body("sponsorships.amount_zero"));
    expect(text("api-admin-sponsorship-amount-sp_4")).toBe(NOT_AVAILABLE);
    expect(text("api-admin-sponsorship-amount-sp_5")).toBe(jpy(5000));
    expect(text("api-admin-sponsorship-amount-sp_5")).toContain("5,000");
    expect(text("api-admin-sponsorship-amount-sp_5")).not.toContain("50.00");

    expect(text("api-admin-sponsorship-revoked-sp_4")).toBe(when(T1));
    expect(text("api-admin-sponsorship-revoke-reason-sp_4")).toBe("Sent to the wrong company");
    expect(text("api-admin-chip-sponsorship-state-sp_5")).toBe(body("state.sponsorship_ended"));
  });

  it("a held sponsorship says why in plain words for each reason the server writes, and as stored when a reason has no record", async () => {
    const reasons = ["existing_paid_standing", "existing_grant", "another_sponsorship", "plan_inactive", "configuration_unreadable"];
    harness.routes[SPONSORSHIPS] = () => json({
      items: [...reasons.map((r) => sponsorship({ id: `sp_${r}`, state: "held", holdReason: r })), sponsorship({ id: "sp_9", state: "held", holdReason: "SOMETHING_NEW" })],
      total: 6,
    });
    mount(tabUrl("sponsorships"));
    await screen.findByTestId("api-admin-sponsorship-row-sp_9");
    for (const r of reasons) {
      expect(text(`api-admin-sponsorship-why-sp_${r}`)).toBe(body(`state.sponsorship_hold_${r}`));
      expect(body(`state.sponsorship_hold_${r}`)).not.toBe("");
      expect(text(`api-admin-chip-sponsorship-state-sp_${r}`)).toBe(body("state.sponsorship_held"));
    }
    expect(text("api-admin-sponsorship-why-sp_plan_inactive")).toBe("The plan was retired before the founder accepted");
    expect(text("api-admin-sponsorship-why-sp_9")).toBe("SOMETHING_NEW");
  });

  it("a reason Capavate wrote itself for a revoke is shown by its name; a person's own words are shown as written", async () => {
    const own = ["superseded_by_partner", "unclaimed_expired", "founder_declined"];
    harness.routes[SPONSORSHIPS] = () => json({
      items: [
        ...own.map((r) => sponsorship({ id: `sp_${r}`, state: "revoked", revokedAt: T1, revokeReason: r })),
        sponsorship({ id: "sp_new", state: "revoked", revokedAt: T1, revokeReason: "some_new_word" }),
        sponsorship({ id: "sp_words", state: "revoked", revokedAt: T1, revokeReason: "Founder declined" }),
        sponsorship({ id: "sp_one", state: "revoked", revokedAt: T1, revokeReason: "duplicate" }),
      ],
      total: 6,
    });
    mount(tabUrl("sponsorships"));
    await screen.findByTestId("api-admin-sponsorship-row-sp_new");
    for (const r of own) {
      expect(text(`api-admin-sponsorship-revoke-reason-sp_${r}`)).toBe(body(`state.sponsorship_revoke_${r}`));
      expect(body(`state.sponsorship_revoke_${r}`)).not.toBe("");
    }
    expect(text("api-admin-sponsorship-revoke-reason-sp_unclaimed_expired")).toBe("The founder did not accept in time");
    expect(text("api-admin-sponsorship-revoke-reason-sp_new")).toBe("some_new_word");
    expect(text("api-admin-sponsorship-revoke-reason-sp_words")).toBe("Founder declined");
    expect(text("api-admin-sponsorship-revoke-reason-sp_one")).toBe("duplicate");
  });

  it("filters by state through the route, and says so when a state has none", async () => {
    harness.routes[`${SPONSORSHIPS}?state=held`] = () => json({ items: [sponsorshipRows()[2]], total: 1 });
    harness.routes[`${SPONSORSHIPS}?state=ended`] = () => json({ items: [], total: 0 });
    mount(tabUrl("sponsorships"));
    await screen.findByTestId("api-admin-sponsorship-row-sp_1");
    const options = within(screen.getByTestId("api-admin-select-sponsorships-state-filter")).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual([
      body("sponsorships.state_all"), body("state.sponsorship_pending_acceptance"), body("state.sponsorship_active"),
      body("state.sponsorship_held"), body("state.sponsorship_ended"), body("state.sponsorship_revoked"),
    ]);
    type("api-admin-select-sponsorships-state-filter", "held");
    await screen.findByTestId("api-admin-sponsorship-row-sp_3");
    await waitFor(() => expect(screen.queryByTestId("api-admin-sponsorship-row-sp_1")).toBeNull());
    type("api-admin-select-sponsorships-state-filter", "ended");
    expect((await screen.findByTestId("api-admin-empty-sponsorships")).textContent).toBe(body("sponsorships.empty_state"));
  });

  it("says the list is incomplete when the server holds more than it sent", async () => {
    harness.routes[SPONSORSHIPS] = () => json({ items: sponsorshipRows(), total: 812 });
    mount(tabUrl("sponsorships"));
    expect((await screen.findByTestId("api-admin-text-sponsorships-partial")).textContent).toBe(body("sponsorships.partial", { shown: 5, total: 812 }));
  });

  it("offers Revoke only while a sponsorship is waiting or held, and sends the reason", async () => {
    let revoked = false;
    harness.routes[SPONSORSHIPS] = () => json({ items: revoked ? [sponsorship({ state: "revoked", revokedAt: T1, revokeReason: "Partner asked" })] : sponsorshipRows(), total: revoked ? 1 : 5 });
    harness.routes[`POST ${INT}/sponsorships/sp_1/revoke`] = () => { revoked = true; return json(sponsorship({ state: "revoked" })); };
    mount(tabUrl("sponsorships"));
    await screen.findByTestId("api-admin-sponsorship-row-sp_1");
    expect(screen.getByTestId("api-admin-sponsorship-revoke-sp_1").textContent).toBe(title("sponsorships.revoke"));
    expect(screen.getByTestId("api-admin-sponsorship-revoke-sp_3")).toBeTruthy();
    for (const id of ["sp_2", "sp_4", "sp_5"]) expect(screen.queryByTestId(`api-admin-sponsorship-revoke-${id}`)).toBeNull();

    click("api-admin-sponsorship-revoke-sp_1");
    expect(text("api-admin-dialog-sponsorship-revoke-title")).toBe(title("sponsorships.revoke"));
    expect(text("api-admin-dialog-sponsorship-revoke-description")).toBe(body("sponsorships.revoke"));
    click("api-admin-dialog-sponsorship-revoke-submit");
    expect(text("api-admin-dialog-sponsorship-revoke-problem")).toBe(body("common.reason_required"));
    expect(writes()).toEqual([]);
    type("api-admin-dialog-sponsorship-revoke-reason", "Partner asked");
    click("api-admin-dialog-sponsorship-revoke-submit");
    await waitFor(() => expect(writes()).toEqual([{ method: "POST", url: `${INT}/sponsorships/sp_1/revoke`, body: { reason: "Partner asked" } }]));
    await waitFor(() => expect(text("api-admin-chip-sponsorship-state-sp_1")).toBe(body("state.sponsorship_revoked")));
    expect(screen.queryByTestId("api-admin-sponsorship-revoke-sp_1")).toBeNull();
  });

  it("shows the refusal in plain words when the server refuses the revoke", async () => {
    harness.routes[`POST ${INT}/sponsorships/sp_3/revoke`] = () => json({ ok: false, error: "SPONSORSHIP_NOT_REVOCABLE", message: "served" }, 409);
    mount(tabUrl("sponsorships"));
    await screen.findByTestId("api-admin-sponsorship-row-sp_3");
    click("api-admin-sponsorship-revoke-sp_3");
    type("api-admin-dialog-sponsorship-revoke-reason", "No longer wanted");
    click("api-admin-dialog-sponsorship-revoke-submit");
    await waitFor(() => expect(text("api-admin-dialog-sponsorship-revoke-problem")).toBe(`${title("refusal.sponsorship_not_revocable")}${body("refusal.sponsorship_not_revocable")}`));
  });

  it("every column and control has its help", async () => {
    mount(tabUrl("sponsorships"));
    await screen.findByTestId("api-admin-sponsorship-row-sp_1");
    for (const [id, key] of [["state-filter", "state_filter"], ["company", "company"], ["plan", "plan"], ["state", "state"], ["why", "why"], ["starts", "starts"], ["ends", "ends"], ["amount", "amount"], ["revoked", "revoked"], ["revoke", "revoke"]]) {
      click(`api-admin-help-sponsorships-${id}-toggle`);
      expect(text(`api-admin-help-sponsorships-${id}-text`)).toBe(body(`sponsorships.${key}`));
    }
  });
});

describe("the Receivables tab", () => {
  it("is a tab of the integration page and has loading, error (with retry) and empty states", async () => {
    harness.routes[RECEIVABLES] = never;
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-receivables");
    expect(text("api-admin-tab-receivables")).toBe(title("receivables.tab"));
    expect(text("api-admin-loading-receivables")).toBe(body("common.loading"));
    cleanup();
    harness.routes[RECEIVABLES] = fail;
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-error-receivables");
    harness.routes[RECEIVABLES] = () => json({ currencies: [] });
    click("api-admin-retry-receivables");
    expect((await screen.findByTestId("api-admin-empty-receivables")).textContent).toBe(body("receivables.empty"));
    expect(text("api-admin-heading-receivables-list")).toBe(title("receivables.list"));
  });

  it("an answer that is not the currency groups is an error, never an empty list", async () => {
    harness.routes[RECEIVABLES] = () => json({ items: [], total: 0 });
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-error-receivables");
    expect(screen.queryByTestId("api-admin-empty-receivables")).toBeNull();
  });

  it("groups the amounts by currency, each group with the server's own counts and totals", async () => {
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-receivables-currency-USD");
    expect(text("api-admin-text-receivables-no-combined")).toBe(body("receivables.no_combined"));
    expect(text("api-admin-heading-receivables-currency-USD")).toBe(title("receivables.currency_group", { currency: "USD" }));
    expect(text("api-admin-heading-receivables-currency-CAD")).toBe(title("receivables.currency_group", { currency: "CAD" }));

    expect(text("api-admin-receivables-count-USD-pending")).toBe("1");
    expect(text("api-admin-receivables-total-USD-pending")).toBe(usd(120000));
    expect(text("api-admin-receivables-count-USD-invoiced")).toBe("1");
    expect(text("api-admin-receivables-total-USD-invoiced")).toBe(usd(240000));
    expect(text("api-admin-receivables-total-USD-paid")).toBe(usd(60000));
    expect(text("api-admin-receivables-count-USD-written_off")).toBe("1");
    expect(text("api-admin-receivables-total-USD-written_off")).toBe(usd(30000));
    expect(text("api-admin-receivables-count-CAD-pending")).toBe("1");
    expect(text("api-admin-receivables-total-CAD-pending")).toBe(cad(95000));
    expect(text("api-admin-receivables-count-CAD-paid")).toBe("0");
    expect(text("api-admin-receivables-total-CAD-paid")).toBe(cad(0));
    /* the two currencies are told apart in the figure itself */
    expect(cad(95000)).not.toBe(usd(95000));

    const summary = within(screen.getByTestId("api-admin-receivables-summary-USD")).getAllByRole("row").map((r) => r.textContent);
    expect(summary.slice(1).map((t) => t?.startsWith(body("state.obligation_pending")) || t?.startsWith(body("state.obligation_invoiced")) || t?.startsWith(body("state.obligation_paid")) || t?.startsWith(body("state.obligation_written_off")))).toEqual([true, true, true, true]);
  });

  it("no figure on the page adds two currencies together", async () => {
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-receivables-currency-USD");
    const page = screen.getByTestId("api-admin-receivables").textContent ?? "";
    /* the CAD total added to any USD total, and everything added together: none of these figures is printed */
    const usdTotals = [120000, 240000, 60000, 30000];
    for (const combined of [...usdTotals.map((t) => t + 95000), usdTotals.reduce((a, b) => a + b, 0) + 95000]) {
      const digits = usd(combined).replace(/[^0-9.,]/g, "");
      expect(page.includes(digits), digits).toBe(false);
    }
    /* each money figure sits inside the block of one currency */
    for (const cur of ["USD", "CAD"]) {
      const block = screen.getByTestId(`api-admin-receivables-currency-${cur}`);
      const other = cur === "USD" ? cad(95000) : usd(120000);
      expect(block.textContent?.includes(other)).toBe(false);
    }
  });

  it("a group whose counts or totals were not sent reads Not available, never zero", async () => {
    harness.routes[RECEIVABLES] = () => json({ currencies: [{ currency: "USD", counts: null, totals: null, items: [] }] });
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-receivables-currency-USD");
    expect(text("api-admin-receivables-count-USD-pending")).toBe(NOT_AVAILABLE);
    expect(text("api-admin-receivables-total-USD-pending")).toBe(NOT_AVAILABLE);
    expect(text("api-admin-empty-receivables-USD")).toBe(body("receivables.empty_currency"));
  });

  it("lists each amount with its company, plan, state, period and the references recorded for it", async () => {
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-receivable-row-ob_1");
    expect(text("api-admin-receivable-company-name-ob_1")).toBe("Acme Robotics");
    expect(text("api-admin-receivable-company-ref-ob_1")).toBe(`${title("companies.external_ref")}: NW-0001`);
    expect(text("api-admin-receivable-amount-ob_1")).toBe(usd(120000));
    expect(text("api-admin-chip-receivable-state-ob_1")).toBe(body("state.obligation_pending"));
    expect(text("api-admin-receivable-service-ob_1")).toBe(`${when(T1)}${when(T2)}`);
    expect(text("api-admin-receivable-invoice-ob_1")).toBe(NONE);
    expect(text("api-admin-receivable-payment-ob_1")).toBe(NONE);
    expect(text("api-admin-receivable-written-off-ob_1")).toBe(NONE);
    expect(text("api-admin-receivable-invoice-ob_2")).toBe(`INV-2041${when(T1)}`);
    expect(text("api-admin-chip-receivable-state-ob_2")).toBe(body("state.obligation_invoiced"));
    expect(text("api-admin-receivable-payment-ob_3")).toBe(`WIRE-77${when(T2)}`);
    expect(text("api-admin-chip-receivable-state-ob_3")).toBe(body("state.obligation_paid"));
    expect(text("api-admin-receivable-written-off-ob_4")).toBe(`Partner closed${when(T2)}`);
    expect(text("api-admin-chip-receivable-state-ob_4")).toBe(body("state.obligation_written_off"));
    expect(screen.queryByTestId("api-admin-receivable-company-name-ob_c1")).toBeNull();
    expect(text("api-admin-receivable-company-id-ob_c1")).toBe("co_7");
    expect(text("api-admin-receivable-amount-ob_c1")).toBe(cad(95000));
  });

  it("offers only the moves each state allows", async () => {
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-receivable-row-ob_1");
    const offered = (id: string) => ["invoiced", "paid", "write-off"].filter((k) => screen.queryByTestId(`api-admin-receivable-${k}-${id}`) !== null);
    expect(offered("ob_1")).toEqual(["invoiced", "write-off"]);
    expect(offered("ob_2")).toEqual(["paid", "write-off"]);
    expect(offered("ob_3")).toEqual([]);
    expect(offered("ob_4")).toEqual([]);
    expect(text("api-admin-receivable-invoiced-ob_1")).toBe(title("receivables.mark_invoiced"));
    expect(text("api-admin-receivable-paid-ob_2")).toBe(title("receivables.mark_paid"));
    expect(text("api-admin-receivable-write-off-ob_1")).toBe(title("receivables.write_off"));
  });

  it("Mark invoiced needs a reference and a reason, and sends both", async () => {
    harness.routes[`POST ${INT}/receivables/ob_1/invoiced`] = () => json(obligation({ state: "invoiced" }));
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-receivable-row-ob_1");
    click("api-admin-receivable-invoiced-ob_1");
    expect(text("api-admin-dialog-receivable-action-title")).toBe(title("receivables.mark_invoiced"));
    expect(text("api-admin-dialog-receivable-action-description")).toBe(body("receivables.mark_invoiced"));
    expect(text("api-admin-receivable-action-amount")).toBe(`${title("receivables.amount")}: ${usd(120000)}`);
    expect(text("api-admin-label-receivable-reference")).toContain(title("receivables.invoice_reference"));
    type("api-admin-dialog-receivable-action-reason", "Invoice sent on the first of the month");
    click("api-admin-dialog-receivable-action-submit");
    expect(text("api-admin-dialog-receivable-action-problem")).toBe(body("receivables.reference_required"));
    expect(writes()).toEqual([]);
    type("api-admin-input-receivable-reference", "  INV-2050 ");
    click("api-admin-dialog-receivable-action-submit");
    await waitFor(() => expect(writes()).toEqual([
      { method: "POST", url: `${INT}/receivables/ob_1/invoiced`, body: { reference: "INV-2050", reason: "Invoice sent on the first of the month" } },
    ]));
  });

  it("Mark paid sends the payment reference; Write off sends a reason and no reference", async () => {
    harness.routes[`POST ${INT}/receivables/ob_2/paid`] = () => json(obligation({ id: "ob_2", state: "paid" }));
    harness.routes[`POST ${INT}/receivables/ob_1/write-off`] = () => json(obligation({ state: "written_off" }));
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-receivable-row-ob_2");
    click("api-admin-receivable-paid-ob_2");
    expect(text("api-admin-label-receivable-reference")).toContain(title("receivables.paid_reference"));
    expect(text("api-admin-receivable-action-amount")).toBe(`${title("receivables.amount")}: ${usd(240000)}`);
    type("api-admin-input-receivable-reference", "WIRE-91");
    type("api-admin-dialog-receivable-action-reason", "Wire received");
    click("api-admin-dialog-receivable-action-submit");
    await waitFor(() => expect(writes().length).toBe(1));
    expect(writes()[0]).toEqual({ method: "POST", url: `${INT}/receivables/ob_2/paid`, body: { reference: "WIRE-91", reason: "Wire received" } });
    await waitFor(() => expect(screen.queryByTestId("api-admin-dialog-receivable-action")).toBeNull());

    click("api-admin-receivable-write-off-ob_1");
    expect(text("api-admin-dialog-receivable-action-title")).toBe(title("receivables.write_off"));
    expect(screen.queryByTestId("api-admin-input-receivable-reference")).toBeNull();
    type("api-admin-dialog-receivable-action-reason", "Partner closed its programme");
    click("api-admin-dialog-receivable-action-submit");
    await waitFor(() => expect(writes().length).toBe(2));
    expect(writes()[1]).toEqual({ method: "POST", url: `${INT}/receivables/ob_1/write-off`, body: { reason: "Partner closed its programme" } });
  });

  it("shows the refusal in plain words when the server refuses a move", async () => {
    harness.routes[`POST ${INT}/receivables/ob_1/write-off`] = () => json({ ok: false, error: "OBLIGATION_STATE", message: "served" }, 409);
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-receivable-row-ob_1");
    click("api-admin-receivable-write-off-ob_1");
    type("api-admin-dialog-receivable-action-reason", "Will not be collected");
    click("api-admin-dialog-receivable-action-submit");
    await waitFor(() => expect(text("api-admin-dialog-receivable-action-problem")).toBe(`${title("refusal.obligation_state")}${body("refusal.obligation_state")}`));
  });

  it("Download CSV fetches the server's file and hands it to the browser as it arrived", async () => {
    const created: Blob[] = [];
    const clicked: Array<{ href: string; download: string }> = [];
    const createObjectURL = vi.fn((b: Blob) => { created.push(b); return "blob:receivables"; });
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.getAttribute("href") ?? "", download: this.download });
    });
    const file = new Blob(["obligation_id,company_id\nob_1,co_1\n"], { type: "text/csv" });
    api.mockImplementation((method: string, url: string, sent?: unknown) =>
      url === `${INT}/receivables.csv` ? (harness.calls.push({ method, url, body: sent }), Promise.resolve({ ok: true, status: 200, blob: async () => file } as Response)) : handle(method, url, sent));
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-receivables-currency-USD");
    expect(text("api-admin-receivables-csv")).toBe(title("receivables.csv"));
    click("api-admin-receivables-csv");
    await waitFor(() => expect(clicked).toEqual([{ href: "blob:receivables", download: "receivables.csv" }]));
    expect(created).toEqual([file]);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:receivables");
    expect(harness.calls.filter((c) => c.url.endsWith("/receivables.csv")).map((c) => c.method)).toEqual(["GET"]);
    expect(screen.queryByTestId("api-admin-receivables-csv-failed")).toBeNull();
    expect(writes()).toEqual([]);
    anchorClick.mockRestore();
  });

  it("says so when the file cannot be downloaded", async () => {
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-receivables-currency-USD");
    click("api-admin-receivables-csv"); /* no route answers, so the read fails */
    expect((await screen.findByTestId("api-admin-receivables-csv-failed")).textContent).toBe(body("receivables.csv_failed"));
    expect((screen.getByTestId("api-admin-receivables-csv") as HTMLButtonElement).disabled).toBe(false);
  });

  it("every column and control has its help", async () => {
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-receivable-row-ob_1");
    const helps: Array<[string, string]> = [
      ["csv", "csv"], ["USD-summary-state", "summary_state"], ["USD-summary-count", "summary_count"], ["USD-summary-total", "summary_total"],
      ["USD-company", "company"], ["USD-plan", "plan"], ["USD-amount", "amount"], ["USD-state", "state"], ["USD-service", "service"],
      ["USD-recorded", "recorded"], ["USD-invoice", "invoice"], ["USD-payment", "payment"], ["USD-written-off", "written_off"],
      ["USD-invoiced", "mark_invoiced"], ["USD-paid", "mark_paid"], ["USD-write-off", "write_off"],
    ];
    for (const [id, key] of helps) {
      fireEvent.click(screen.getByTestId(`api-admin-help-receivables-${id}-toggle`));
      expect(text(`api-admin-help-receivables-${id}-text`)).toBe(body(`receivables.${key}`));
    }
  });
});
