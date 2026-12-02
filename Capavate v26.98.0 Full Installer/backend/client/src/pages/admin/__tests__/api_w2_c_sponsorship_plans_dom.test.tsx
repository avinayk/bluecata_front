/**
 * Partner API hub · Wave 2 · Group C — the Sponsorship plans tab of the pricing console, mounted on
 * its own (the fees page mounts it as one tab; that wiring is read from the page source at the end).
 * Every row and count comes from the faked JSON of W2_INTERFACES section 4; the guidance store
 * answers empty, so every sentence is the seeded wording of its record (migration 0308).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

const api = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});

import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { formatMinorOrUnavailable } from "@/lib/moneyDisplay";
import { fmtLocaleDateTime } from "@/lib/format";
import { SponsorshipPlansTab } from "../partnerIntegrations/sponsorship/SponsorshipPlansTab";
import { click, fail, handle, harness, INT, integration, json, never, resetHarness, T0, T1, text, type, writes } from "./api_w1_c_harness";
import { body, plan, title } from "./api_w2_c_harness";

const NOT_AVAILABLE = body("common.not_available");
const NONE = body("common.none");
const when = (iso: string) => fmtLocaleDateTime(iso, undefined, undefined, NOT_AVAILABLE);
const money = (minor: number, currency: string) => formatMinorOrUnavailable(minor, currency, { placeholder: NOT_AVAILABLE });

const INTEGRATIONS = "GET /api/admin/partner-integrations";
const CONSENT = "GET /api/admin/guidance?key=partner_intake.consent.sponsorship&status=approved&audience=founder";
const PLANS = `GET ${INT}/plans`;
const consentAnswer = (records: unknown[]) => json({ ok: true, approvers: [], records });
const approvedConsent = { id: "g_consent_1", key: "partner_intake.consent.sponsorship", title: "Membership included by {partner}", version: 3, status: "approved" };

const planRows = () => [
  plan({ id: "pl_2", version: 3, status: "draft", supersedesId: "pl_1", wholesaleMinor: 150000, claimWindowDays: null, consentGuidanceId: null, consentVersion: null, effectiveFrom: null, activatedAt: null, sponsorships: { pending: 0, active: 0, held: 0, ended: 0, revoked: 0 } }),
  plan(),
  plan({ id: "pl_0", version: 1, status: "retired", supersedesId: null, wholesaleMinor: 100000, effectiveFrom: T0, effectiveTo: T1, retiredAt: T1, retireReason: "superseded by version 2", sponsorships: null }),
  plan({ id: "pl_z", planCode: "NW-PILOT", displayName: "Northwind pilot", version: 1, status: "active", supersedesId: null, sponsoredTermMonths: 6, wholesaleMinor: 0, currency: null, intentionalZeroReason: "Pilot cohort agreed at no charge", invoicePolicy: null }),
  plan({ id: "pl_n", planCode: "NW-NETWORK", displayName: "Northwind network", version: 1, status: "draft", supersedesId: null, accessProfile: "network", sponsoredTermMonths: 0, wholesaleMinor: null, currency: null, invoicePolicy: null, consentVersion: null, effectiveFrom: null }),
  plan({ id: "pl_bad", planCode: "NW-BROKEN", displayName: "Half written", version: 1, status: "draft", supersedesId: null, wholesaleMinor: 5000, currency: null, invoicePolicy: null, consentVersion: null, effectiveFrom: null }),
  plan({ id: "pl_y", planCode: "NW-JPY", displayName: "Northwind Japan", version: 1, status: "active", supersedesId: null, wholesaleMinor: 150000, currency: "JPY", invoicePolicy: "monthly_arrears" }),
];

function mountTab() {
  window.history.pushState({}, "", "/admin/fees?tab=sponsorship-plans");
  harness.client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={harness.client}><Router><SponsorshipPlansTab /></Router></QueryClientProvider>);
}
async function choose() {
  await screen.findByTestId("api-admin-select-plans-integration");
  type("api-admin-select-plans-integration", "int_1");
}

beforeEach(() => {
  resetHarness();
  api.mockReset();
  api.mockImplementation(handle);
  harness.routes[CONSENT] = () => consentAnswer([approvedConsent]);
  harness.routes[PLANS] = () => json({ items: planRows(), total: 7 });
});
afterEach(() => cleanup());

/** The first line of the tab (AM-API-63): what these plans are, and that they are not Consortium Partner membership. */
const GROUP_NOTE = "Memberships an intake partner includes for its companies. These plans are separate from Consortium Partner membership.";

describe("the Sponsorship plans tab: choosing an integration", () => {
  it("has loading, error (with retry) and no-integration states, with the way to the Partner integrations page", async () => {
    harness.routes[INTEGRATIONS] = never;
    mountTab();
    expect((await screen.findByTestId("api-admin-loading-plans-integrations")).textContent).toBe(body("common.loading"));
    expect(text("api-admin-heading-plans-tab")).toBe(title("plans.tab"));
    expect(text("api-admin-text-plans-group-note")).toBe(GROUP_NOTE);
    cleanup();
    harness.routes[INTEGRATIONS] = fail;
    mountTab();
    await screen.findByTestId("api-admin-error-plans-integrations");
    harness.routes[INTEGRATIONS] = () => json({ items: [], total: 0 });
    click("api-admin-retry-plans-integrations");
    expect((await screen.findByTestId("api-admin-empty-plans-integrations")).textContent).toBe(body("plans.no_integrations"));
    expect(text("api-admin-text-plans-group-note")).toBe(GROUP_NOTE);
    const link = screen.getByTestId("api-admin-plans-open-integrations");
    expect(link.textContent).toBe(title("plans.open_integrations"));
    expect(link.getAttribute("href")).toBe("/admin/partner-integrations");
    expect(screen.queryByTestId("api-admin-plans")).toBeNull();
  });

  it("names each integration by its partner and mode, and reads no plan until one is chosen", async () => {
    harness.routes[INTEGRATIONS] = () => json({ items: [integration(), integration({ id: "int_2", partnerDisplayName: "Helix", mode: "live" })], total: 2 });
    mountTab();
    const select = await screen.findByTestId("api-admin-select-plans-integration");
    /* The group note is the first line under the heading, before the picker. */
    expect(text("api-admin-text-plans-group-note")).toBe(GROUP_NOTE);
    expect(body("plans.group_note")).toBe(GROUP_NOTE);
    expect(screen.getByTestId("api-admin-text-plans-group-note").parentElement?.firstElementChild).toBe(screen.getByTestId("api-admin-text-plans-group-note"));
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual([
      body("plans.integration_choose"),
      body("plans.integration_option", { partner: "Northwind", mode: body("state.mode_test") }),
      body("plans.integration_option", { partner: "Helix", mode: body("state.mode_live") }),
    ]);
    expect(screen.queryByTestId("api-admin-plans")).toBeNull();
    expect(harness.calls.some((c) => c.url.endsWith("/plans"))).toBe(false);
    type("api-admin-select-plans-integration", "int_1");
    await screen.findByTestId("api-admin-plan-row-pl_1");
    expect(harness.calls.filter((c) => c.url.endsWith("/plans")).map((c) => c.url)).toEqual([`${INT}/plans`]);
  });
});

describe("the Sponsorship plans tab: the price rule and the consent wording, said before anything is activated", () => {
  it("explains the three shapes a plan may have, before an integration is even chosen", async () => {
    mountTab();
    await screen.findByTestId("api-admin-select-plans-integration");
    expect(text("api-admin-heading-plans-price-rule")).toBe(title("plans.price_rule"));
    expect(text("api-admin-text-plans-price-rule-intro")).toBe(body("plans.price_rule"));
    for (const shape of ["paid", "zero", "network"]) {
      expect(text(`api-admin-plans-rule-${shape}`)).toBe(`${title(`plans.rule_${shape}`)}: ${body(`plans.rule_${shape}`)}`);
    }
    expect(body("plans.rule_paid")).toContain("an amount above zero and its currency");
    expect(body("plans.rule_zero")).toContain("a written reason");
    expect(body("plans.rule_network")).toContain("No term, no amount and no currency");
  });

  it("says the consent wording is approved, with its version", async () => {
    mountTab();
    expect((await screen.findByTestId("api-admin-plans-consent-ready")).textContent).toBe(body("plans.consent_ready_version", { version: 3 }));
    expect(text("api-admin-heading-plans-consent")).toBe(title("plans.consent"));
    expect(screen.queryByTestId("api-admin-plans-consent-missing")).toBeNull();
    cleanup();
    harness.routes[CONSENT] = () => consentAnswer([{ id: "g_consent_1" }]);
    mountTab();
    expect((await screen.findByTestId("api-admin-plans-consent-ready")).textContent).toBe(body("plans.consent_ready"));
  });

  it("says so, with a link to Guidance, when no approved consent wording exists", async () => {
    harness.routes[CONSENT] = () => consentAnswer([]);
    mountTab();
    const missing = await screen.findByTestId("api-admin-plans-consent-missing");
    expect(missing.textContent).toBe(`${title("plans.consent_missing")}${body("plans.consent_missing")}${title("plans.consent_open_guidance")}`);
    const link = screen.getByTestId("api-admin-plans-consent-link");
    expect(link.getAttribute("href")).toBe("/admin/guidance");
    expect(screen.queryByTestId("api-admin-plans-consent-ready")).toBeNull();
  });

  it("does not claim either way when the consent wording cannot be read", async () => {
    harness.routes[CONSENT] = never;
    mountTab();
    expect((await screen.findByTestId("api-admin-loading-plans-consent")).textContent).toBe(body("common.loading"));
    cleanup();
    harness.routes[CONSENT] = fail;
    mountTab();
    expect((await screen.findByTestId("api-admin-plans-consent-unknown")).textContent).toBe(body("plans.consent_unknown"));
    expect(screen.queryByTestId("api-admin-plans-consent-ready")).toBeNull();
    expect(screen.queryByTestId("api-admin-plans-consent-missing")).toBeNull();
    cleanup();
    harness.routes[CONSENT] = () => json({ ok: true });
    mountTab();
    await screen.findByTestId("api-admin-plans-consent-unknown");
  });
});

describe("the Sponsorship plans tab: the plans and their versions", () => {
  it("has loading, error (with retry) and empty states", async () => {
    harness.routes[PLANS] = never;
    mountTab();
    await choose();
    expect((await screen.findByTestId("api-admin-loading-plans")).textContent).toBe(body("common.loading"));
    cleanup();
    harness.routes[PLANS] = fail;
    mountTab();
    await choose();
    await screen.findByTestId("api-admin-error-plans");
    harness.routes[PLANS] = () => json({ items: [], total: 0 });
    click("api-admin-retry-plans");
    expect((await screen.findByTestId("api-admin-empty-plans")).textContent).toBe(body("plans.empty"));
    expect(text("api-admin-heading-plans-list")).toBe(title("plans.list"));
  });

  it("lists every version with its status, shape, term, price in its own currency and the sponsorship counts of the route", async () => {
    mountTab();
    await choose();
    await screen.findByTestId("api-admin-plan-row-pl_1");
    expect(text("api-admin-plan-name-pl_1")).toBe("Northwind annual membership");
    expect(text("api-admin-plan-code-pl_1")).toBe("NW-ANNUAL");
    expect(text("api-admin-plan-version-pl_1")).toBe("2");
    expect(text("api-admin-plan-replaces-pl_1")).toBe(body("plans.replaces", { version: 1 }));
    expect(text("api-admin-chip-plan-status-pl_1")).toBe(body("state.plan_active"));
    expect(text("api-admin-plan-shape-pl_1")).toBe(title("plans.rule_paid"));
    expect(text("api-admin-plan-term-pl_1")).toBe("12");
    expect(text("api-admin-plan-price-pl_1")).toBe(`${money(120000, "USD")}${body("state.invoice_annual_advance")}`);
    expect(text("api-admin-plan-claim-window-pl_1")).toBe("30");
    expect(text("api-admin-plan-consent-version-pl_1")).toBe("3");
    expect(text("api-admin-plan-effective-pl_1")).toBe(when(T1));
    expect(text("api-admin-plan-pending-pl_1")).toBe(`${title("plans.count_pending")}: 4`);
    expect(text("api-admin-plan-active-pl_1")).toBe(`${title("plans.count_active")}: 9`);
    expect(text("api-admin-plan-held-pl_1")).toBe(`${title("plans.count_held")}: 1`);
    expect(text("api-admin-plan-ended-pl_1")).toBe(`${title("plans.count_ended")}: 2`);
    expect(text("api-admin-plan-revoked-pl_1")).toBe(`${title("plans.count_revoked")}: 3`);

    /* a draft: not in force, no consent version yet, the integration's own days to accept */
    expect(text("api-admin-chip-plan-status-pl_2")).toBe(body("state.plan_draft"));
    expect(text("api-admin-plan-replaces-pl_2")).toBe(body("plans.replaces", { version: 2 }));
    expect(text("api-admin-plan-effective-pl_2")).toBe(body("plans.not_effective"));
    expect(text("api-admin-plan-consent-version-pl_2")).toBe(NONE);
    expect(text("api-admin-plan-claim-window-pl_2")).toBe(body("plans.claim_window_default"));
    expect(text("api-admin-plan-pending-pl_2")).toBe(`${title("plans.count_pending")}: 0`);

    /* a retired version: when and why, both ends of its time in force, and counts that were not sent are not zero */
    expect(text("api-admin-chip-plan-status-pl_0")).toBe(body("state.plan_retired"));
    expect(text("api-admin-plan-retired-pl_0")).toBe(when(T1));
    expect(text("api-admin-plan-retire-reason-pl_0")).toBe("superseded by version 2");
    expect(text("api-admin-plan-effective-pl_0")).toBe(`${when(T0)}${when(T1)}`);
    expect(text("api-admin-plan-active-pl_0")).toBe(`${title("plans.count_active")}: ${NOT_AVAILABLE}`);
    expect(screen.queryByTestId("api-admin-plan-replaces-pl_0")).toBeNull();

    /* the three shapes, and a draft that fits none */
    expect(text("api-admin-plan-shape-pl_z")).toBe(title("plans.rule_zero"));
    expect(text("api-admin-plan-price-pl_z")).toBe(`${body("plans.price_zero")}Pilot cohort agreed at no charge`);
    expect(text("api-admin-plan-term-pl_z")).toBe("6");
    expect(text("api-admin-plan-shape-pl_n")).toBe(title("plans.rule_network"));
    expect(text("api-admin-plan-price-pl_n")).toBe(body("plans.price_network"));
    expect(text("api-admin-plan-term-pl_n")).toBe(body("plans.term_none"));
    expect(text("api-admin-plan-shape-pl_bad")).toBe(body("plans.shape_incomplete"));
    expect(text("api-admin-plan-price-pl_bad")).toBe(NOT_AVAILABLE);

    /* yen has no decimal places: 150000 minor units is 150,000 yen, not 1,500.00 */
    expect(text("api-admin-plan-price-pl_y")).toBe(`${money(150000, "JPY")}${body("state.invoice_monthly_arrears")}`);
    expect(text("api-admin-plan-price-pl_y")).toContain("150,000");
    expect(text("api-admin-plan-price-pl_2")).toContain("1,500.00");
  });

  it("shows the version history of one plan when its code is chosen", async () => {
    mountTab();
    await choose();
    await screen.findByTestId("api-admin-plan-row-pl_1");
    expect(within(screen.getByTestId("api-admin-select-plans-code")).getAllByRole("option").map((o) => o.textContent)).toEqual([
      body("plans.code_all"), "NW-ANNUAL", "NW-BROKEN", "NW-JPY", "NW-NETWORK", "NW-PILOT",
    ]);
    type("api-admin-select-plans-code", "NW-ANNUAL");
    const rows = screen.getAllByTestId(/^api-admin-plan-row-/).map((r) => r.getAttribute("data-testid"));
    expect(rows).toEqual(["api-admin-plan-row-pl_2", "api-admin-plan-row-pl_1", "api-admin-plan-row-pl_0"]);
    type("api-admin-select-plans-code", "");
    expect(screen.getAllByTestId(/^api-admin-plan-row-/).length).toBe(7);
  });

  it("says the list is incomplete when the server holds more than it sent", async () => {
    harness.routes[PLANS] = () => json({ items: planRows(), total: 40 });
    mountTab();
    await choose();
    expect((await screen.findByTestId("api-admin-text-plans-partial")).textContent).toBe(body("plans.partial", { shown: 7, total: 40 }));
  });

  it("offers Activate on a draft, Retire on an active version and New version on every version", async () => {
    mountTab();
    await choose();
    await screen.findByTestId("api-admin-plan-row-pl_1");
    const offered = (id: string) => ["activate", "retire", "new-version"].filter((k) => screen.queryByTestId(`api-admin-plan-${k}-${id}`) !== null);
    expect(offered("pl_2")).toEqual(["activate", "new-version"]);
    expect(offered("pl_1")).toEqual(["retire", "new-version"]);
    expect(offered("pl_0")).toEqual(["new-version"]);
    expect(text("api-admin-plan-activate-pl_2")).toBe(title("plans.activate"));
    expect(text("api-admin-plan-retire-pl_1")).toBe(title("plans.retire"));
    expect(text("api-admin-plan-new-version-pl_0")).toBe(title("plans.new_version"));
  });

  it("every column and control has its help", async () => {
    mountTab();
    await choose();
    await screen.findByTestId("api-admin-plan-row-pl_1");
    const helps: Array<[string, string]> = [
      ["integration", "integration"], ["code", "code_filter"], ["new", "new"], ["plan", "plan"], ["version", "version"], ["status", "status"],
      ["shape", "shape"], ["term", "term"], ["price", "price"], ["claim-window", "claim_window"], ["consent-version", "consent_version"],
      ["effective", "effective"], ["sponsorships", "sponsorships"], ["activate", "activate"], ["retire", "retire"], ["new-version", "new_version"],
    ];
    for (const [id, key] of helps) {
      click(`api-admin-help-plans-${id}-toggle`);
      expect(text(`api-admin-help-plans-${id}-text`)).toBe(body(`plans.${key}`));
    }
  });
});

describe("the Sponsorship plans tab: activating and retiring", () => {
  it("Activate names the plan, repeats the rule its shape is checked against and its price, then sends the reason", async () => {
    let activated = false;
    harness.routes[PLANS] = () => json({ items: activated ? [plan({ id: "pl_2", version: 3, wholesaleMinor: 150000 }), plan({ status: "retired", retiredAt: T1, retireReason: "superseded by version 3" })] : planRows(), total: activated ? 2 : 7 });
    harness.routes[`POST ${INT}/plans/pl_2/activate`] = () => { activated = true; return json(plan({ id: "pl_2", version: 3 })); };
    mountTab();
    await choose();
    await screen.findByTestId("api-admin-plan-row-pl_2");
    click("api-admin-plan-activate-pl_2");
    expect(text("api-admin-dialog-plan-action-title")).toBe(title("plans.activate"));
    expect(text("api-admin-dialog-plan-action-description")).toBe(body("plans.activate"));
    expect(text("api-admin-plan-action-plan")).toBe(`Northwind annual membership NW-ANNUAL ${title("plans.version")}: 3`);
    expect(text("api-admin-plan-action-rule")).toBe(`${title("plans.rule_paid")}: ${body("plans.rule_paid")}`);
    expect(text("api-admin-plan-action-price")).toBe(`${title("plans.price")}: ${money(150000, "USD")}`);
    expect(text("api-admin-plan-action-consent-ready")).toBe(body("plans.consent_ready_version", { version: 3 }));
    click("api-admin-dialog-plan-action-submit");
    expect(text("api-admin-dialog-plan-action-problem")).toBe(body("common.reason_required"));
    expect(writes()).toEqual([]);
    type("api-admin-dialog-plan-action-reason", "New price agreed for next year");
    click("api-admin-dialog-plan-action-submit");
    await waitFor(() => expect(writes()).toEqual([{ method: "POST", url: `${INT}/plans/pl_2/activate`, body: { reason: "New price agreed for next year" } }]));
    await waitFor(() => expect(text("api-admin-chip-plan-status-pl_2")).toBe(body("state.plan_active")));
    expect(text("api-admin-chip-plan-status-pl_1")).toBe(body("state.plan_retired"));
  });

  it("Activate says beforehand when the draft fits no shape or the consent wording is missing, and shows the server's refusal", async () => {
    harness.routes[CONSENT] = () => consentAnswer([]);
    harness.routes[`POST ${INT}/plans/pl_bad/activate`] = () => json({ ok: false, error: "PLAN_PRICE_RULE", message: "served" }, 400);
    harness.routes[`POST ${INT}/plans/pl_n/activate`] = () => json({ ok: false, error: "PLAN_CONSENT_REQUIRED", message: "served" }, 400);
    mountTab();
    await choose();
    await screen.findByTestId("api-admin-plan-row-pl_bad");
    click("api-admin-plan-activate-pl_bad");
    expect(text("api-admin-plan-action-rule")).toBe(body("plans.shape_incomplete"));
    expect(screen.queryByTestId("api-admin-plan-action-price")).toBeNull();
    expect(screen.getByTestId("api-admin-plan-action-consent-missing").textContent).toContain(body("plans.consent_missing"));
    expect(screen.getByTestId("api-admin-plan-action-consent-link").getAttribute("href")).toBe("/admin/guidance");
    type("api-admin-dialog-plan-action-reason", "Trying it");
    click("api-admin-dialog-plan-action-submit");
    await waitFor(() => expect(text("api-admin-dialog-plan-action-problem")).toBe(`${title("refusal.plan_price_rule")}${body("refusal.plan_price_rule")}`));
    click("api-admin-dialog-plan-action-cancel");

    click("api-admin-plan-activate-pl_n");
    expect(text("api-admin-plan-action-rule")).toBe(`${title("plans.rule_network")}: ${body("plans.rule_network")}`);
    type("api-admin-dialog-plan-action-reason", "Network plan for the cohort");
    click("api-admin-dialog-plan-action-submit");
    await waitFor(() => expect(text("api-admin-dialog-plan-action-problem")).toBe(`${title("refusal.plan_consent_required")}${body("refusal.plan_consent_required")}`));
  });

  it("Retire sends the reason, and shows the refusal when the plan is no longer active", async () => {
    harness.routes[`POST ${INT}/plans/pl_1/retire`] = () => json({ ok: false, error: "PLAN_NOT_ACTIVE", message: "served" }, 409);
    harness.routes[`POST ${INT}/plans/pl_z/retire`] = () => json(plan({ id: "pl_z", status: "retired" }));
    mountTab();
    await choose();
    await screen.findByTestId("api-admin-plan-row-pl_1");
    click("api-admin-plan-retire-pl_1");
    expect(text("api-admin-dialog-plan-action-title")).toBe(title("plans.retire"));
    expect(text("api-admin-dialog-plan-action-description")).toBe(body("plans.retire"));
    expect(screen.queryByTestId("api-admin-plan-action-rule")).toBeNull();
    type("api-admin-dialog-plan-action-reason", "Programme ended");
    click("api-admin-dialog-plan-action-submit");
    await waitFor(() => expect(text("api-admin-dialog-plan-action-problem")).toBe(`${title("refusal.plan_not_active")}${body("refusal.plan_not_active")}`));
    click("api-admin-dialog-plan-action-cancel");
    click("api-admin-plan-retire-pl_z");
    type("api-admin-dialog-plan-action-reason", "Pilot is over");
    click("api-admin-dialog-plan-action-submit");
    await waitFor(() => expect(writes().at(-1)).toEqual({ method: "POST", url: `${INT}/plans/pl_z/retire`, body: { reason: "Pilot is over" } }));
  });
});

describe("the Sponsorship plans tab: writing a draft", () => {
  async function openNew() {
    mountTab();
    await choose();
    await screen.findByTestId("api-admin-plan-row-pl_1");
    click("api-admin-plans-new");
  }
  const submit = () => click("api-admin-dialog-plan-draft-submit");
  const problem = () => text("api-admin-dialog-plan-draft-problem");
  const hidden = (testId: string) => (screen.getByTestId(testId) as HTMLElement).hidden;

  it("New plan: the fields follow the chosen shape, and the rule of that shape is said in the form", async () => {
    await openNew();
    expect(text("api-admin-dialog-plan-draft-title")).toBe(title("plans.new"));
    expect(text("api-admin-dialog-plan-draft-description")).toBe(body("plans.new"));
    expect(within(screen.getByTestId("api-admin-select-plan-form-shape")).getAllByRole("option").map((o) => o.textContent)).toEqual([
      title("plans.rule_paid"), title("plans.rule_zero"), title("plans.rule_network"),
    ]);
    expect(text("api-admin-plan-form-rule")).toBe(body("plans.rule_paid"));
    expect([hidden("api-admin-plan-form-term-fields"), hidden("api-admin-plan-form-paid-fields"), hidden("api-admin-plan-form-zero-fields")]).toEqual([false, false, true]);
    type("api-admin-select-plan-form-shape", "zero");
    expect(text("api-admin-plan-form-rule")).toBe(body("plans.rule_zero"));
    expect([hidden("api-admin-plan-form-term-fields"), hidden("api-admin-plan-form-paid-fields"), hidden("api-admin-plan-form-zero-fields")]).toEqual([false, true, false]);
    type("api-admin-select-plan-form-shape", "network");
    expect(text("api-admin-plan-form-rule")).toBe(body("plans.rule_network"));
    expect([hidden("api-admin-plan-form-term-fields"), hidden("api-admin-plan-form-paid-fields"), hidden("api-admin-plan-form-zero-fields")]).toEqual([true, true, true]);
    expect(text("api-admin-plan-form-consent-ready")).toBe(body("plans.consent_ready_version", { version: 3 }));
  });

  it("a paid plan: each missing field is named, then the amount is sent in the currency's own minor units", async () => {
    harness.routes[`POST ${INT}/plans`] = () => json(plan({ id: "pl_new", status: "draft" }), 201);
    await openNew();
    type("api-admin-dialog-plan-draft-reason", "First plan for this partner");
    submit();
    expect(problem()).toBe(body("plans.code_required"));
    type("api-admin-input-plan-form-code", " NW-2027 ");
    submit();
    expect(problem()).toBe(body("plans.name_required"));
    type("api-admin-input-plan-form-name", "Northwind 2027");
    submit();
    expect(problem()).toBe(body("plans.months_invalid"));
    type("api-admin-input-plan-form-months", "37");
    submit();
    expect(problem()).toBe(body("plans.months_invalid"));
    type("api-admin-input-plan-form-months", "12");
    submit();
    expect(problem()).toBe(body("plans.currency_invalid"));
    type("api-admin-input-plan-form-currency", "usd");
    submit();
    expect(problem()).toBe(body("plans.amount_invalid"));
    type("api-admin-input-plan-form-amount", "0");
    submit();
    expect(problem()).toBe(body("plans.amount_invalid"));
    type("api-admin-input-plan-form-amount", "1200.505");
    submit();
    expect(problem()).toBe(body("plans.amount_invalid"));
    type("api-admin-input-plan-form-amount", "1200.50");
    type("api-admin-input-plan-form-claim-window", "5");
    submit();
    expect(problem()).toBe(body("plans.claim_window_invalid"));
    type("api-admin-input-plan-form-claim-window", "45");
    type("api-admin-select-plan-form-invoice-policy", "monthly_arrears");
    expect(writes()).toEqual([]);
    submit();
    await waitFor(() => expect(writes()).toEqual([{
      method: "POST", url: `${INT}/plans`,
      body: {
        planCode: "NW-2027", displayName: "Northwind 2027", accessProfile: "full", sponsoredTermMonths: 12, wholesaleMinor: 120050, currency: "USD",
        intentionalZeroReason: null, invoicePolicy: "monthly_arrears", claimWindowDays: 45, supersedesId: null, reason: "First plan for this partner",
      },
    }]));
  });

  it("a currency with no decimal places is converted with its own exponent, and a decimal amount in it is refused", async () => {
    harness.routes[`POST ${INT}/plans`] = () => json(plan({ id: "pl_new", status: "draft" }), 201);
    await openNew();
    type("api-admin-input-plan-form-code", "NW-JP");
    type("api-admin-input-plan-form-name", "Northwind Japan 2027");
    type("api-admin-input-plan-form-months", "6");
    type("api-admin-input-plan-form-currency", "JPY");
    type("api-admin-input-plan-form-amount", "150000.5");
    type("api-admin-dialog-plan-draft-reason", "Japan cohort");
    submit();
    expect(problem()).toBe(body("plans.amount_invalid"));
    type("api-admin-input-plan-form-amount", "150000");
    submit();
    await waitFor(() => expect(writes().length).toBe(1));
    expect(writes()[0].body).toMatchObject({ wholesaleMinor: 150000, currency: "JPY", sponsoredTermMonths: 6, invoicePolicy: null, claimWindowDays: null });
  });

  it("a plan at no charge needs its reason and sends zero with no currency; a network plan sends no term, amount or currency", async () => {
    harness.routes[`POST ${INT}/plans`] = () => json(plan({ id: "pl_new", status: "draft" }), 201);
    await openNew();
    type("api-admin-input-plan-form-code", "NW-FREE");
    type("api-admin-input-plan-form-name", "Northwind pilot 2027");
    /* values typed for the paid shape are not sent once another shape is chosen */
    type("api-admin-input-plan-form-amount", "900");
    type("api-admin-input-plan-form-currency", "USD");
    type("api-admin-select-plan-form-shape", "zero");
    type("api-admin-input-plan-form-months", "3");
    type("api-admin-dialog-plan-draft-reason", "Pilot agreed with the partner");
    submit();
    expect(problem()).toBe(body("plans.zero_reason_required"));
    type("api-admin-input-plan-form-zero-reason", "Pilot cohort, agreed in writing");
    submit();
    await waitFor(() => expect(writes().length).toBe(1));
    expect(writes()[0].body).toEqual({
      planCode: "NW-FREE", displayName: "Northwind pilot 2027", accessProfile: "full", sponsoredTermMonths: 3, wholesaleMinor: 0, currency: null,
      intentionalZeroReason: "Pilot cohort, agreed in writing", invoicePolicy: null, claimWindowDays: null, supersedesId: null, reason: "Pilot agreed with the partner",
    });
    await waitFor(() => expect(screen.queryByTestId("api-admin-dialog-plan-draft")).toBeNull());

    click("api-admin-plans-new");
    type("api-admin-input-plan-form-code", "NW-NET");
    type("api-admin-input-plan-form-name", "Northwind network 2027");
    type("api-admin-select-plan-form-shape", "network");
    type("api-admin-dialog-plan-draft-reason", "Network only");
    submit();
    await waitFor(() => expect(writes().length).toBe(2));
    expect(writes()[1].body).toEqual({
      planCode: "NW-NET", displayName: "Northwind network 2027", accessProfile: "network", sponsoredTermMonths: 0, wholesaleMinor: null, currency: null,
      intentionalZeroReason: null, invoicePolicy: null, claimWindowDays: null, supersedesId: null, reason: "Network only",
    });
  });

  it("New version starts from the existing version, keeps its code and names the version it replaces", async () => {
    harness.routes[`POST ${INT}/plans`] = () => json(plan({ id: "pl_3", version: 4, status: "draft" }), 201);
    mountTab();
    await choose();
    await screen.findByTestId("api-admin-plan-row-pl_1");
    click("api-admin-plan-new-version-pl_1");
    expect(text("api-admin-dialog-plan-draft-title")).toBe(title("plans.new_version"));
    expect(text("api-admin-dialog-plan-draft-description")).toBe(body("plans.new_version"));
    expect(screen.queryByTestId("api-admin-input-plan-form-code")).toBeNull();
    expect(text("api-admin-fact-plan-form-code-fixed")).toBe(`NW-ANNUAL${body("plans.replaces", { version: 2 })}`);
    const value = (id: string) => (screen.getByTestId(id) as HTMLInputElement).value;
    expect(value("api-admin-input-plan-form-name")).toBe("Northwind annual membership");
    expect(value("api-admin-select-plan-form-shape")).toBe("paid");
    expect(value("api-admin-input-plan-form-months")).toBe("12");
    expect(value("api-admin-input-plan-form-amount")).toBe("1200.00");
    expect(value("api-admin-input-plan-form-currency")).toBe("USD");
    expect(value("api-admin-select-plan-form-invoice-policy")).toBe("annual_advance");
    expect(value("api-admin-input-plan-form-claim-window")).toBe("30");
    type("api-admin-input-plan-form-amount", "1350");
    type("api-admin-dialog-plan-draft-reason", "Price for 2028");
    click("api-admin-dialog-plan-draft-submit");
    await waitFor(() => expect(writes().length).toBe(1));
    expect(writes()[0]).toEqual({
      method: "POST", url: `${INT}/plans`,
      body: {
        planCode: "NW-ANNUAL", displayName: "Northwind annual membership", accessProfile: "full", sponsoredTermMonths: 12, wholesaleMinor: 135000, currency: "USD",
        intentionalZeroReason: null, invoicePolicy: "annual_advance", claimWindowDays: 30, supersedesId: "pl_1", reason: "Price for 2028",
      },
    });
  });

  it("a draft can be saved while the consent wording is missing; the form says activation will be refused", async () => {
    harness.routes[CONSENT] = () => consentAnswer([]);
    harness.routes[`POST ${INT}/plans`] = () => json(plan({ id: "pl_new", status: "draft" }), 201);
    await openNew();
    expect(screen.getByTestId("api-admin-plan-form-consent-missing").textContent).toContain(body("plans.consent_missing"));
    expect(body("plans.consent_missing")).toContain("You can save a draft plan now, but activation will be refused until the wording is approved.");
    type("api-admin-input-plan-form-code", "NW-NET");
    type("api-admin-input-plan-form-name", "Network");
    type("api-admin-select-plan-form-shape", "network");
    type("api-admin-dialog-plan-draft-reason", "Draft ahead of the wording");
    submit();
    await waitFor(() => expect(writes().length).toBe(1));
  });

  it("every field of the form has its help", async () => {
    await openNew();
    for (const [id, key] of [["plan-form-code", "code"], ["plan-form-name", "name"], ["plan-form-shape", "shape"], ["plan-form-months", "months"], ["plan-form-amount", "amount"], ["plan-form-currency", "currency"], ["plan-form-invoice-policy", "invoice_policy"], ["plan-form-zero-reason", "zero_reason"], ["plan-form-claim-window", "claim_window"]]) {
      click(`api-admin-help-${id}-toggle`);
      expect(text(`api-admin-help-${id}-text`)).toBe(body(`plans.${key}`));
    }
  });
});

describe("the pricing console mounts the tab", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../AdminFeesConsolidated.tsx"), "utf8");

  it("as the tab sponsorship-plans of the group that holds Capavate membership pricing, not of the Consortium partners group", () => {
    expect(source).toContain('{ key: "sponsorship-plans", label: "Sponsorship plans", plainLabel: "Plans a partner includes" }');
    expect(source).toMatch(/<TabsContent value="sponsorship-plans" className="mt-4">\s*<SponsorshipPlansTab \/>\s*<\/TabsContent>/);
    expect(source).toContain('import { SponsorshipPlansTab } from "@/pages/admin/partnerIntegrations/sponsorship/SponsorshipPlansTab";');
    const groupOf = (key: string) => { const from = source.slice(source.indexOf(`key: "${key}"`)); return from.slice(0, from.indexOf("}")); };
    expect(groupOf("capavate-founders")).toContain('tabKeys: ["capavate-annual", "capavate-pricing", "pricing-models", "sponsorship-plans"]');
    expect(groupOf("consortium-partners")).not.toContain('"sponsorship-plans"');
    expect(source.match(/"sponsorship-plans"/g)?.length).toBe(3);
  });
});
