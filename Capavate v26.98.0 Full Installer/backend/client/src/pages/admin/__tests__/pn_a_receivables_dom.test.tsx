/**
 * Pricing schedules, intake partner billing · Group A · the instalments on the Receivables tab of one integration
 * (WN_INTERFACES version 1.2, N-3 to N-5; section 7, Group A), mounted at
 * /admin/partner-integrations?integration=&tab=receivables.
 *
 * Every row, amount and state comes from the faked JSON of section 4 (`GET /receivables?include=instalments`).
 * The new records of this release are not in the generated seed until the lead runs the generator, so their
 * sentences read empty here: this file checks structure, data, roles and the requests sent, not sentence text.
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

import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { formatMinorOrUnavailable } from "@/lib/moneyDisplay";
import { click, handle, harness, INT, json, mount, resetHarness, T1, tabUrl, text, type, writes } from "./api_w1_c_harness";
import { body, obligation, T2 } from "./api_w2_c_harness";

const NOT_AVAILABLE = body("common.not_available");
const money = (minor: number, currency: string) => formatMinorOrUnavailable(minor, currency, { placeholder: NOT_AVAILABLE });

const RECEIVABLES = `GET ${INT}/receivables`;
const WITH_INSTALMENTS = `GET ${INT}/receivables?include=instalments`;

/* The seeded rows: one CAD obligation of three monthly instalments, one EUR obligation of one instalment, one
   CAD obligation recorded before instalments existed (none). */
const SEED = { monthly: 30001, annual: 95000, legacy: 120000 } as const;
const each = Math.floor(SEED.monthly / 3);
const instalment = (over: Record<string, unknown> = {}) => ({
  id: "psi_1", obligationId: "ob_m", sequence: 1, of: 3, amountMinor: each, currency: "CAD", serviceFrom: T1, serviceTo: T2, dueAt: T2,
  scheduleBasis: "monthly_arrears", state: "pending", invoiceReference: null, invoicedAt: null, paidReference: null, paidAt: null,
  writtenOffReason: null, writtenOffAt: null, ...over,
});
const monthlyInstalments = () => [
  instalment({ id: "psi_1", state: "paid", invoiceReference: "INV-1", invoicedAt: T1, paidReference: "WIRE-1", paidAt: T2 }),
  instalment({ id: "psi_2", sequence: 2, state: "invoiced", invoiceReference: "INV-2", invoicedAt: T1 }),
  instalment({ id: "psi_3", sequence: 3, amountMinor: SEED.monthly - 2 * each }),
];
const items = () => ({
  monthly: obligation({ id: "ob_m", companyId: "co_m", amountMinor: SEED.monthly, currency: "CAD", state: "invoiced", invoiceReference: "INV-1", invoicedAt: T1 }),
  legacy: obligation({ id: "ob_l", companyId: "co_l", amountMinor: SEED.legacy, currency: "CAD", state: "pending" }),
  annual: obligation({ id: "ob_a", companyId: "co_a", amountMinor: SEED.annual, currency: "EUR", state: "pending" }),
});
const groups = (withInstalments: boolean, over: { monthly?: unknown[]; annual?: unknown[]; derivedLabel?: unknown } = {}) => {
  const it = items();
  const add = (item: Record<string, unknown>, list: unknown[], derivedLabel: unknown = null) => (withInstalments ? { ...item, instalments: list, derivedLabel } : item);
  return {
    currencies: [
      {
        currency: "CAD",
        counts: { pending: 2, invoiced: 1, paid: 1, writtenOff: 0 },
        totals: { pendingMinor: SEED.legacy + SEED.monthly - 2 * each, invoicedMinor: each, paidMinor: each, writtenOffMinor: 0 },
        items: [add(it.monthly, over.monthly ?? monthlyInstalments(), over.derivedLabel ?? null), add(it.legacy, [])],
      },
      {
        currency: "EUR",
        counts: { pending: 1, invoiced: 0, paid: 0, writtenOff: 0 },
        totals: { pendingMinor: SEED.annual, invoicedMinor: 0, paidMinor: 0, writtenOffMinor: 0 },
        items: [add(it.annual, over.annual ?? [instalment({ id: "psi_a", obligationId: "ob_a", of: 1, amountMinor: SEED.annual, currency: "EUR", scheduleBasis: "annual_advance", dueAt: T1 })])],
      },
    ],
  };
};

beforeEach(() => {
  resetHarness();
  api.mockReset();
  api.mockImplementation(handle);
  harness.routes[RECEIVABLES] = () => json(groups(false));
  harness.routes[WITH_INSTALMENTS] = () => json(groups(true));
});
afterEach(() => cleanup());

const offered = (prefix: "receivable" | "instalment", id: string) =>
  ["invoiced", "paid", "write-off"].filter((k) => screen.queryByTestId(`api-admin-${prefix}-${k}-${id}`) !== null);

describe("the instalments on the Receivables tab", () => {
  it("lists the instalments under each obligation with sequence, amount in its own currency, due date, period and state", async () => {
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-instalments-ob_m");
    expect(harness.calls.filter((c) => c.method === "GET" && c.url.startsWith(`${INT}/receivables`)).map((c) => c.url).sort()).toEqual([`${INT}/receivables`, `${INT}/receivables?include=instalments`]);
    const rows = within(screen.getByTestId("api-admin-instalments-table-ob_m")).getAllByRole("row").slice(1);
    expect(rows.map((r) => r.getAttribute("data-testid"))).toEqual(["api-admin-instalment-row-psi_1", "api-admin-instalment-row-psi_2", "api-admin-instalment-row-psi_3"]);
    expect(rows.map((r) => r.getAttribute("data-sequence"))).toEqual(["1", "2", "3"]);
    expect(text("api-admin-instalment-amount-psi_1")).toBe(money(each, "CAD"));
    expect(text("api-admin-instalment-amount-psi_3")).toBe(money(SEED.monthly - 2 * each, "CAD"));
    expect(text("api-admin-instalment-amount-psi_a")).toBe(money(SEED.annual, "EUR"));
    expect(text("api-admin-instalment-due-psi_1")).not.toBe("");
    expect(text("api-admin-instalment-service-psi_1")).not.toBe("");
    expect(screen.getByTestId("api-admin-chip-instalment-state-psi_1").getAttribute("data-state-value")).toBe("paid");
    expect(screen.getByTestId("api-admin-chip-instalment-state-psi_2").getAttribute("data-state-value")).toBe("invoiced");
    expect(screen.getByTestId("api-admin-chip-instalment-state-psi_3").getAttribute("data-state-value")).toBe("pending");
    expect(text("api-admin-instalment-invoice-psi_2")).toContain("INV-2");
    expect(text("api-admin-instalment-payment-psi_1")).toContain("WIRE-1");
    /* An obligation recorded before instalments existed shows no instalment block, and its own row is unchanged. */
    expect(screen.queryByTestId("api-admin-instalments-ob_l")).toBeNull();
    expect(text("api-admin-receivable-amount-ob_l")).toBe(money(SEED.legacy, "CAD"));
    /* Each amount sits in the block of its own currency. */
    expect(within(screen.getByTestId("api-admin-receivables-currency-CAD")).queryByTestId("api-admin-instalment-row-psi_a")).toBeNull();
    expect(within(screen.getByTestId("api-admin-receivables-currency-EUR")).getByTestId("api-admin-instalment-row-psi_a")).toBeTruthy();
  });

  it("offers on each instalment only the moves its state allows, and on the obligation the bulk moves its open instalments allow", async () => {
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-instalments-ob_m");
    expect(offered("instalment", "psi_1")).toEqual([]);
    expect(offered("instalment", "psi_2")).toEqual(["paid", "write-off"]);
    expect(offered("instalment", "psi_3")).toEqual(["invoiced", "write-off"]);
    /* The obligation is invoiced, but one instalment is still pending: the bulk invoice is offered (N-4). */
    expect(offered("receivable", "ob_m")).toEqual(["invoiced", "paid", "write-off"]);
    /* Without instalments, the moves of the obligation's own state. */
    expect(offered("receivable", "ob_l")).toEqual(["invoiced", "write-off"]);
  });

  it("an instalment move asks for a reference and a reason and posts to the instalment's route", async () => {
    harness.routes[`POST ${INT}/instalments/psi_3/invoiced`] = () => json({ ...items().monthly, instalments: monthlyInstalments(), derivedLabel: null });
    harness.routes[`POST ${INT}/instalments/psi_2/write-off`] = () => json({ ...items().monthly, instalments: monthlyInstalments(), derivedLabel: null });
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-instalments-ob_m");
    click("api-admin-instalment-invoiced-psi_3");
    expect(screen.getByTestId("api-admin-dialog-receivable-action")).toBeTruthy();
    expect(text("api-admin-receivable-action-amount")).toContain(money(SEED.monthly - 2 * each, "CAD"));
    type("api-admin-dialog-receivable-action-reason", "Third month invoiced");
    click("api-admin-dialog-receivable-action-submit");
    expect(writes()).toEqual([]);
    type("api-admin-input-receivable-reference", " INV-3 ");
    click("api-admin-dialog-receivable-action-submit");
    await waitFor(() => expect(writes()).toEqual([{ method: "POST", url: `${INT}/instalments/psi_3/invoiced`, body: { reference: "INV-3", reason: "Third month invoiced" } }]));
    await waitFor(() => expect(screen.queryByTestId("api-admin-dialog-receivable-action")).toBeNull());

    click("api-admin-instalment-write-off-psi_2");
    expect(screen.queryByTestId("api-admin-input-receivable-reference")).toBeNull();
    type("api-admin-dialog-receivable-action-reason", "Disputed month");
    click("api-admin-dialog-receivable-action-submit");
    await waitFor(() => expect(writes()[1]).toEqual({ method: "POST", url: `${INT}/instalments/psi_2/write-off`, body: { reason: "Disputed month" } }));
  });

  it("a bulk move still posts to the obligation's route", async () => {
    harness.routes[`POST ${INT}/receivables/ob_m/paid`] = () => json(items().monthly);
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-instalments-ob_m");
    click("api-admin-receivable-paid-ob_m");
    type("api-admin-input-receivable-reference", "WIRE-ALL");
    type("api-admin-dialog-receivable-action-reason", "One wire for the open months");
    click("api-admin-dialog-receivable-action-submit");
    await waitFor(() => expect(writes()).toEqual([{ method: "POST", url: `${INT}/receivables/ob_m/paid`, body: { reference: "WIRE-ALL", reason: "One wire for the open months" } }]));
  });

  it("shows the refusal when the server refuses an instalment move", async () => {
    harness.routes[`POST ${INT}/instalments/psi_3/write-off`] = () => json({ ok: false, error: "INSTALMENT_STATE", message: "served" }, 409);
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-instalments-ob_m");
    click("api-admin-instalment-write-off-psi_3");
    type("api-admin-dialog-receivable-action-reason", "Will not be collected");
    click("api-admin-dialog-receivable-action-submit");
    await screen.findByTestId("api-admin-dialog-receivable-action-problem");
    expect(screen.getByTestId("api-admin-dialog-receivable-action")).toBeTruthy();
  });

  it("the closing figures of a partly paid, partly written-off obligation are shown in its own currency", async () => {
    const closed = [
      instalment({ id: "psi_1", state: "paid", invoiceReference: "INV-1", invoicedAt: T1, paidReference: "WIRE-1", paidAt: T2 }),
      instalment({ id: "psi_2", sequence: 2, state: "written_off", writtenOffReason: "Left", writtenOffAt: T2 }),
      instalment({ id: "psi_3", sequence: 3, amountMinor: SEED.monthly - 2 * each, state: "written_off", writtenOffReason: "Left", writtenOffAt: T2 }),
    ];
    const label = { currency: "CAD", paidMinor: each, writtenOffMinor: SEED.monthly - each };
    harness.routes[WITH_INSTALMENTS] = () => json(groups(true, { monthly: closed, derivedLabel: label }));
    mount(tabUrl("receivables"));
    /* The sentence is the record's (empty until the lead generates the seed); the line is there for this obligation only. */
    await screen.findByTestId("api-admin-text-instalments-ob_m-derived-closed");
    expect(offered("receivable", "ob_m")).toEqual([]);
    expect(screen.queryByTestId("api-admin-text-instalments-ob_a-derived-closed")).toBeNull();
  });

  it("says why an instalment covers the whole term when the plan had no policy or the amount was below the month count", async () => {
    harness.routes[WITH_INSTALMENTS] = () => json(groups(true, {
      annual: [instalment({ id: "psi_a", obligationId: "ob_a", of: 1, amountMinor: SEED.annual, currency: "EUR", scheduleBasis: "policy_missing", dueAt: T1 })],
    }));
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-instalments-ob_a");
    expect(screen.getByTestId("api-admin-text-instalments-ob_a-policy_missing")).toBeTruthy();
    expect(screen.queryByTestId("api-admin-text-instalments-ob_m-policy_missing")).toBeNull();
  });

  /* Post-build fold A-4: the confirmation of a receivable action says what the action records. */
  const figureOf = async (kind: "invoiced" | "paid" | "write-off", obligationId: string) => {
    click(`api-admin-receivable-${kind}-${obligationId}`);
    await screen.findByTestId("api-admin-dialog-receivable-action");
    const figure = {
      count: screen.queryByTestId("api-admin-receivable-action-count")?.getAttribute("data-count") ?? null,
      amount: screen.queryByTestId("api-admin-receivable-action-amount")?.textContent ?? null,
      wholeTerm: screen.queryByTestId("api-admin-text-receivable-action-whole-term") !== null,
      unavailable: screen.queryByTestId("api-admin-text-receivable-action-amount-unavailable") !== null,
    };
    click("api-admin-dialog-receivable-action-cancel");
    await waitFor(() => expect(screen.queryByTestId("api-admin-dialog-receivable-action")).toBeNull());
    return figure;
  };

  it("a bulk action on a receivable of mixed instalments confirms the count and the total of the instalments it records, in its currency", async () => {
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-instalments-ob_m");
    const last = SEED.monthly - 2 * each;
    /* psi_1 paid, psi_2 invoiced, psi_3 pending: invoice records psi_3, paid records psi_2, write-off records both. */
    for (const [kind, count, minor] of [["invoiced", "1", last], ["paid", "1", each], ["write-off", "2", each + last]] as const) {
      const f = await figureOf(kind, "ob_m");
      expect(f).toEqual({ count, amount: expect.stringMatching(/: /), wholeTerm: false, unavailable: false });
      expect(f.amount!.endsWith(`: ${money(minor, "CAD")}`)).toBe(true);
      expect(f.amount).not.toContain(money(SEED.monthly, "CAD"));
    }
    /* The annual receivable's one pending instalment, in its own currency. */
    const annual = await figureOf("invoiced", "ob_a");
    expect(annual).toMatchObject({ count: "1", wholeTerm: false, unavailable: false });
    expect(annual.amount!.endsWith(`: ${money(SEED.annual, "EUR")}`)).toBe(true);
  });

  it("a receivable the instalment read shows to have none confirms the whole-term amount, said to be so", async () => {
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-instalments-ob_m");
    const f = await figureOf("invoiced", "ob_l");
    expect(f).toMatchObject({ count: null, wholeTerm: true, unavailable: false });
    expect(f.amount!.endsWith(`: ${money(SEED.legacy, "CAD")}`)).toBe(true);
  });

  it("when the instalments cannot be read, the confirmation says the amount cannot be shown and shows no whole-term figure", async () => {
    harness.routes[WITH_INSTALMENTS] = () => json({ ok: false, error: "PARTNER_API_UNAVAILABLE", message: "x" }, 503);
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-error-receivables-instalments");
    for (const [kind, id] of [["paid", "ob_m"], ["write-off", "ob_m"], ["invoiced", "ob_l"]] as const) {
      expect(await figureOf(kind, id)).toEqual({ count: null, amount: null, wholeTerm: false, unavailable: true });
    }
  });

  it("when the instalments cannot be read, says so with a retry, and the obligations stay as before", async () => {
    harness.routes[WITH_INSTALMENTS] = () => json({ ok: false, error: "PARTNER_API_UNAVAILABLE", message: "x" }, 503);
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-error-receivables-instalments");
    expect(screen.getByTestId("api-admin-receivable-row-ob_m")).toBeTruthy();
    expect(screen.queryByTestId("api-admin-instalments-ob_m")).toBeNull();
    expect(offered("receivable", "ob_m")).toEqual(["paid", "write-off"]);
    harness.routes[WITH_INSTALMENTS] = () => json(groups(true));
    click("api-admin-retry-receivables-instalments");
    await screen.findByTestId("api-admin-instalments-ob_m");
    expect(screen.queryByTestId("api-admin-error-receivables-instalments")).toBeNull();
  });

  it("an answer that is not the currency groups shows the error line, never empty instalments", async () => {
    harness.routes[WITH_INSTALMENTS] = () => json({ items: [] });
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-error-receivables-instalments");
    expect(screen.queryByTestId("api-admin-instalments-ob_m")).toBeNull();
  });

  it("the instalments file is fetched from the server and handed to the browser as it arrived", async () => {
    const created: Blob[] = [];
    const clicked: Array<{ href: string; download: string }> = [];
    Object.assign(URL, { createObjectURL: vi.fn((b: Blob) => { created.push(b); return "blob:instalments"; }), revokeObjectURL: vi.fn() });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.getAttribute("href") ?? "", download: this.download });
    });
    const file = new Blob(["instalment_id,obligation_id\npsi_1,ob_m\n"], { type: "text/csv" });
    api.mockImplementation((method: string, url: string, sent?: unknown) =>
      url === `${INT}/instalments.csv` ? (harness.calls.push({ method, url, body: sent }), Promise.resolve({ ok: true, status: 200, blob: async () => file } as Response)) : handle(method, url, sent));
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-instalments-csv");
    click("api-admin-instalments-csv");
    await waitFor(() => expect(clicked).toEqual([{ href: "blob:instalments", download: "instalments.csv" }]));
    expect(created).toEqual([file]);
    expect(harness.calls.filter((c) => c.url.endsWith("/instalments.csv")).map((c) => c.method)).toEqual(["GET"]);
    expect(screen.queryByTestId("api-admin-instalments-csv-failed")).toBeNull();
    expect(writes()).toEqual([]);
    anchorClick.mockRestore();
  });

  it("says so when the instalments file cannot be downloaded", async () => {
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-instalments-csv");
    click("api-admin-instalments-csv"); /* no route answers, so the read fails */
    expect((await screen.findByTestId("api-admin-instalments-csv-failed")).getAttribute("role")).toBe("alert");
    expect(screen.getByTestId("api-admin-instalments-csv").getAttribute("aria-describedby")).toBe(screen.getByTestId("api-admin-instalments-csv-failed").id);
  });

  it("every instalment column whose record is already seeded has its help, and each help sits outside the buttons", async () => {
    mount(tabUrl("receivables"));
    await screen.findByTestId("api-admin-instalments-ob_m");
    /* The records new in this release (sequence, due, actions, instalments file, instalment states) show their help
       once the lead generates the seed; a help with no text is not drawn (HelpToggle). */
    for (const [id, key] of [["amount", "amount"], ["service", "service"], ["state", "state"], ["invoice", "invoice"], ["payment", "payment"], ["written-off", "written_off"]]) {
      click(`api-admin-help-instalments-ob_m-${id}-toggle`);
      expect(text(`api-admin-help-instalments-ob_m-${id}-text`)).toBe(body(`receivables.${key}`));
    }
    for (const b of within(screen.getByTestId("api-admin-instalments-table-ob_m")).getAllByRole("button")) {
      expect(b.closest("[data-testid^='api-admin-help-']") === null || b.getAttribute("data-testid")?.endsWith("-toggle")).toBe(true);
    }
  });
});
