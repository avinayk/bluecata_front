// @vitest-environment jsdom
/**
 * Pricing Schedules · Wave N · Group C — SponsorshipPlansTab display figures DOM tests (N-8).
 *
 * Mounts the production `SponsorshipPlansTab` with `computePlanDisplay` answers attached to
 * `GET /api/admin/partner-integrations/:id/plans` and verifies:
 *  - Paid rows render monthly list price, partner monthly share, and monthly difference
 *    with `about` (exact=false), `equivalent` (annual_advance -> equivalent=true),
 *    and `no_difference` when exact rates match or wholesale >= list.
 *  - Cross-multiplied floor-collision rows (`10000/12` vs `2499/3`, both flooring to 833)
 *    do NOT render `no_difference`.
 *  - Unavailable founder price and currency mismatch render `not_comparable`
 *    (and never subtract across currencies).
 *  - Network, zero-funded, and incomplete draft rows render no display figures.
 *  - Requests all `partner_intake.admin.plans.display_*` guidance keys via `/api/guidance`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});

import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import planDisplaySeedItems from "../../../../../scripts/guidance/seed_inputs/partner_billing/items/PN-C-plan_display.json";
import { PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING } from "@/components/admin/partnerIntegrations/adminCopy.partnerBilling.generated";
import {
  computePlanDisplay,
  type PlanDisplay,
  type PlanDisplayInput,
} from "../../../../../server/lib/partnerIntake/sponsorship/planDisplay";
import type { ResolvedFounderAnnualPrice } from "../../../../../server/lib/founderAnnualPrice";
import { formatMinorOrUnavailable } from "@/lib/moneyDisplay";
import { SponsorshipPlansTab } from "../partnerIntegrations/sponsorship/SponsorshipPlansTab";
import {
  guidanceKeysOf,
  handle,
  harness,
  INT,
  json,
  resetHarness,
  text,
  type,
} from "./api_w1_c_harness";
import { body, plan } from "./api_w2_c_harness";

type SeedRecord = { key: string; title: string | null; body: string };

const NOT_AVAILABLE = body("common.not_available");
const money = (minor: number | null | undefined, currency: string | null | undefined) =>
  formatMinorOrUnavailable(minor ?? null, currency ?? null, { placeholder: NOT_AVAILABLE });

const PLAN_DISPLAY_RECORDS = Object.fromEntries(
  (planDisplaySeedItems as SeedRecord[]).map((item) => [item.key, { title: item.title, body: item.body }]),
);

const seedTitleOf = (shortKey: string): string => {
  const rec = PLAN_DISPLAY_RECORDS[`partner_intake.admin.${shortKey}`];
  if (!rec || !rec.title) throw new Error(`missing seed title ${shortKey}`);
  return rec.title;
};

const seedBodyOf = (shortKey: string): string => {
  const rec = PLAN_DISPLAY_RECORDS[`partner_intake.admin.${shortKey}`];
  if (!rec) throw new Error(`missing seed body ${shortKey}`);
  return rec.body;
};

const CONSENT = "GET /api/admin/guidance?key=partner_intake.consent.sponsorship&status=approved&audience=founder";

function toDisplayInput(row: Record<string, unknown>): PlanDisplayInput {
  return {
    id: row.id as string,
    accessProfile: row.accessProfile as string,
    sponsoredTermMonths: row.sponsoredTermMonths as number,
    wholesaleMinor: (row.wholesaleMinor as number | null) ?? null,
    currency: (row.currency as string | null) ?? null,
    invoicePolicy: (row.invoicePolicy as string | null) ?? null,
  };
}

function availableFounderPrice(amountMinor: number, currency: string): ResolvedFounderAnnualPrice {
  return {
    available: true,
    amountMinor,
    currency,
    source: "pricing_model",
    modelId: "pm_founder_fixture",
    cadenceOptionId: "cad_annual",
    writeTarget: { kind: "model_cadence_option", id: "cad_annual" },
    modelSlug: "capavate-annual",
    modelName: "Founder Plan",
    platformFeeKey: "founder.capavate_annual",
    mirrorAmountMinor: amountMinor,
    mirrorCurrency: currency,
    mirrorAgreed: true,
  };
}

function unavailableFounderPrice(reason: string): ResolvedFounderAnnualPrice {
  return {
    available: false,
    reason,
    amountMinor: null,
    currency: null,
    source: "platform_fees",
    modelId: null,
    cadenceOptionId: null,
    writeTarget: { kind: "platform_fees_key", id: "founder.capavate_annual" },
    modelSlug: null,
    modelName: null,
    platformFeeKey: "founder.capavate_annual",
    mirrorAmountMinor: null,
    mirrorCurrency: null,
    mirrorAgreed: false,
  };
}

function mountTab() {
  window.history.pushState({}, "", "/admin/fees?tab=sponsorship-plans");
  harness.client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={harness.client}>
      <Router>
        <SponsorshipPlansTab />
      </Router>
    </QueryClientProvider>,
  );
}

async function chooseIntegration() {
  await screen.findByTestId("api-admin-select-plans-integration");
  type("api-admin-select-plans-integration", "int_1");
}

beforeEach(() => {
  resetHarness();
  api.mockImplementation((method: string, url: string, reqBody?: unknown) => handle(method, url, reqBody));
  for (const [k, v] of Object.entries(PLAN_DISPLAY_RECORDS)) {
    harness.approvedGuidance[k] = v;
  }
  harness.routes[CONSENT] = () =>
    json({
      ok: true,
      approvers: [],
      records: [{ id: "g_consent_1", key: "partner_intake.consent.sponsorship", title: "Membership included by {partner}", version: 3, status: "approved" }],
    });
});
afterEach(() => cleanup());

describe("Group C · SponsorshipPlansTab monthly display figures (N-8)", () => {
  it("requests all plans.display_* guidance keys and renders exact, equivalent, about, and no_difference paid rows", async () => {
    const founderAnnual = availableFounderPrice(24000, "CAD");

    const rowAnnualAdvance = plan({
      id: "pl_equiv",
      planCode: "PARTNER-ANNUAL",
      currency: "CAD",
      sponsoredTermMonths: 12,
      wholesaleMinor: 18000,
      invoicePolicy: "annual_advance",
    });
    const rowInexact = plan({
      id: "pl_about",
      planCode: "PARTNER-SEVEN",
      currency: "CAD",
      sponsoredTermMonths: 7,
      wholesaleMinor: 10000,
      invoicePolicy: "monthly_arrears",
    });
    const rowMatched = plan({
      id: "pl_same",
      planCode: "PARTNER-SAME",
      currency: "CAD",
      sponsoredTermMonths: 6,
      wholesaleMinor: 12000,
      invoicePolicy: "monthly_arrears",
    });

    const display: Record<string, PlanDisplay> = {};
    for (const row of [rowAnnualAdvance, rowInexact, rowMatched]) {
      const d = computePlanDisplay(toDisplayInput(row), founderAnnual);
      if (d) display[row.id as string] = d;
    }

    harness.routes[`GET ${INT}/plans`] = () =>
      json({ items: [rowAnnualAdvance, rowInexact, rowMatched], total: 3, display });

    mountTab();
    await chooseIntegration();
    await screen.findByTestId("api-admin-plan-row-pl_equiv");

    const requestedKeys = new Set(
      harness.calls
        .filter((c) => c.url.startsWith("/api/guidance?"))
        .flatMap((c) => guidanceKeysOf(c.url)),
    );
    for (const key of Object.keys(PLAN_DISPLAY_RECORDS)) {
      expect(requestedKeys.has(key), `expected /api/guidance request to include ${key}`).toBe(true);
    }

    expect(text("api-admin-plans-head-display-list")).toBe(seedBodyOf("plans.display_list"));
    expect(text("api-admin-plans-head-display-share")).toBe(seedBodyOf("plans.display_share"));
    expect(text("api-admin-plans-head-display-difference")).toBe(seedBodyOf("plans.display_difference"));

    // 1. Annual advance paid row: exact list, exact + equivalent wholesale, exact difference
    const dEquiv = display.pl_equiv;
    expect(text("api-admin-plan-display-list-amount-pl_equiv")).toBe(
      money(dEquiv.listPerMonth?.amountMinor, dEquiv.listPerMonth?.currency),
    );
    expect(screen.queryByTestId("api-admin-plan-display-list-about-pl_equiv")).toBeNull();
    expect(screen.getByTestId("api-admin-plan-display-share-pl_equiv").getAttribute("data-equivalent")).toBe("true");
    expect(text("api-admin-plan-display-share-amount-pl_equiv")).toBe(
      money(dEquiv.wholesalePerMonth.amountMinor, dEquiv.wholesalePerMonth.currency),
    );
    expect(text("api-admin-plan-display-share-equivalent-pl_equiv")).toBe(seedBodyOf("plans.display_equivalent"));
    expect(text("api-admin-plan-display-difference-amount-pl_equiv")).toBe(
      money(dEquiv.differencePerMonth.amountMinor, dEquiv.differencePerMonth.currency),
    );
    expect(screen.queryByTestId("api-admin-plan-display-difference-about-pl_equiv")).toBeNull();

    // 2. Seven-month monthly arrears row: inexact wholesale + inexact difference carry `about` and equivalent=false
    const dAbout = display.pl_about;
    expect(screen.getByTestId("api-admin-plan-display-share-pl_about").getAttribute("data-exact")).toBe("false");
    expect(screen.getByTestId("api-admin-plan-display-share-pl_about").getAttribute("data-equivalent")).toBe("false");
    expect(text("api-admin-plan-display-share-about-pl_about")).toBe(seedBodyOf("plans.display_about"));
    expect(text("api-admin-plan-display-share-amount-pl_about")).toBe(
      money(dAbout.wholesalePerMonth.amountMinor, dAbout.wholesalePerMonth.currency),
    );
    expect(screen.queryByTestId("api-admin-plan-display-share-equivalent-pl_about")).toBeNull();

    expect(screen.getByTestId("api-admin-plan-display-difference-pl_about").getAttribute("data-exact")).toBe("false");
    expect(text("api-admin-plan-display-difference-about-pl_about")).toBe(seedBodyOf("plans.display_about"));
    expect(text("api-admin-plan-display-difference-amount-pl_about")).toBe(
      money(dAbout.differencePerMonth.amountMinor, dAbout.differencePerMonth.currency),
    );

    // 3. Exact rate match: renders `no_difference`
    expect(screen.getByTestId("api-admin-plan-display-difference-pl_same").getAttribute("data-difference-label")).toBe("no_difference");
    expect(text("api-admin-plan-display-difference-none-pl_same")).toBe(seedBodyOf("plans.display_no_difference"));
  });

  it("does not collapse floor-equal cross-multiplied unequal rates to no_difference", async () => {
    // 10000 / 12 = 833.33... (floor 833) vs 2499 / 3 = 833 (exact 833).
    // Wholesale is strictly below list (2499 * 12 = 29988 < 10000 * 3 = 30000),
    // even though floor(10000 / 12) === floor(2499 / 3) === 833.
    const founderAnnual = availableFounderPrice(10000, "USD");
    const rowFloorCollision = plan({
      id: "pl_floor",
      planCode: "PARTNER-QTR",
      currency: "USD",
      sponsoredTermMonths: 3,
      wholesaleMinor: 2499,
      invoicePolicy: "monthly_arrears",
    });
    const d = computePlanDisplay(toDisplayInput(rowFloorCollision), founderAnnual)!;

    harness.routes[`GET ${INT}/plans`] = () =>
      json({ items: [rowFloorCollision], total: 1, display: { pl_floor: d } });

    mountTab();
    await chooseIntegration();
    await screen.findByTestId("api-admin-plan-row-pl_floor");

    const diffEl = screen.getByTestId("api-admin-plan-display-difference-pl_floor");
    expect(diffEl.getAttribute("data-difference-label")).toBeNull();
    expect(diffEl.getAttribute("data-exact")).toBe("false");
    expect(screen.queryByTestId("api-admin-plan-display-difference-none-pl_floor")).toBeNull();
    expect(text("api-admin-plan-display-difference-about-pl_floor")).toBe(seedBodyOf("plans.display_about"));
    expect(text("api-admin-plan-display-difference-amount-pl_floor")).toBe(
      money(d.differencePerMonth.amountMinor, d.differencePerMonth.currency),
    );
  });

  it("renders not_comparable when founder annual price is unavailable or currency mismatches without cross-currency subtraction", async () => {
    const unavailableFounder = unavailableFounderPrice("NO_ACTIVE_FOUNDER_TIER");
    const usdFounder = availableFounderPrice(36000, "USD");

    const rowNoFounder = plan({
      id: "pl_unavail",
      planCode: "PARTNER-UNAVAIL",
      currency: "EUR",
      sponsoredTermMonths: 12,
      wholesaleMinor: 14400,
      invoicePolicy: "monthly_arrears",
    });
    const rowJpyMismatch = plan({
      id: "pl_jpy",
      planCode: "PARTNER-JPY",
      currency: "JPY",
      sponsoredTermMonths: 12,
      wholesaleMinor: 180000,
      invoicePolicy: "annual_advance",
    });

    const dUnavail = computePlanDisplay(toDisplayInput(rowNoFounder), unavailableFounder)!;
    const dJpy = computePlanDisplay(toDisplayInput(rowJpyMismatch), usdFounder)!;

    harness.routes[`GET ${INT}/plans`] = () =>
      json({
        items: [rowNoFounder, rowJpyMismatch],
        total: 2,
        display: { pl_unavail: dUnavail, pl_jpy: dJpy },
      });

    mountTab();
    await chooseIntegration();
    await screen.findByTestId("api-admin-plan-row-pl_unavail");

    expect(text("api-admin-plan-display-list-unavailable-pl_unavail")).toBe(NOT_AVAILABLE);
    expect(text("api-admin-plan-display-share-amount-pl_unavail")).toBe(
      money(dUnavail.wholesalePerMonth.amountMinor, dUnavail.wholesalePerMonth.currency),
    );
    expect(screen.getByTestId("api-admin-plan-display-difference-pl_unavail").getAttribute("data-difference-label")).toBe("not_comparable");
    expect(text("api-admin-plan-display-difference-not-comparable-pl_unavail")).toBe(seedBodyOf("plans.display_not_comparable"));

    expect(text("api-admin-plan-display-list-amount-pl_jpy")).toBe(
      money(dJpy.listPerMonth?.amountMinor, dJpy.listPerMonth?.currency),
    );
    expect(text("api-admin-plan-display-share-amount-pl_jpy")).toBe(
      money(dJpy.wholesalePerMonth.amountMinor, dJpy.wholesalePerMonth.currency),
    );
    expect(screen.getByTestId("api-admin-plan-display-difference-pl_jpy").getAttribute("data-difference-label")).toBe("not_comparable");
    expect(text("api-admin-plan-display-difference-not-comparable-pl_jpy")).toBe(seedBodyOf("plans.display_not_comparable"));
  });

  it("renders no display figures on network rows, zero-funded rows, or incomplete drafts", async () => {
    const founderAnnual = availableFounderPrice(24000, "USD");

    const rowNetwork = plan({
      id: "pl_net",
      planCode: "PARTNER-NET",
      accessProfile: "network",
      sponsoredTermMonths: 0,
      wholesaleMinor: null,
      currency: null,
      invoicePolicy: null,
    });
    const rowZero = plan({
      id: "pl_zero",
      planCode: "PARTNER-ZERO",
      accessProfile: "full",
      sponsoredTermMonths: 12,
      wholesaleMinor: 0,
      currency: null,
      intentionalZeroReason: "Pilot grant",
      invoicePolicy: null,
    });
    const rowIncomplete = plan({
      id: "pl_draft",
      planCode: "PARTNER-DRAFT",
      status: "draft",
      accessProfile: "full",
      sponsoredTermMonths: 6,
      wholesaleMinor: 6000,
      currency: null,
      invoicePolicy: null,
    });

    const display: Record<string, PlanDisplay> = {};
    for (const row of [rowNetwork, rowZero, rowIncomplete]) {
      const d = computePlanDisplay(toDisplayInput(row), founderAnnual);
      if (d) display[row.id as string] = d;
    }

    harness.routes[`GET ${INT}/plans`] = () =>
      json({ items: [rowNetwork, rowZero, rowIncomplete], total: 3, display });

    mountTab();
    await chooseIntegration();
    await screen.findByTestId("api-admin-plan-row-pl_net");

    for (const id of ["pl_net", "pl_zero", "pl_draft"]) {
      expect(screen.queryByTestId(`api-admin-plan-display-list-${id}`)).toBeNull();
      expect(screen.queryByTestId(`api-admin-plan-display-share-${id}`)).toBeNull();
      expect(screen.queryByTestId(`api-admin-plan-display-difference-${id}`)).toBeNull();
      expect(screen.queryByTestId(`api-admin-plan-policy-missing-${id}`)).toBeNull();
    }
  });

  it("shows receivables.policy_missing on a paid plan row whose invoicePolicy is null before any acceptance", async () => {
    const founderAnnual = availableFounderPrice(24000, "USD");
    const policyMissingRecord =
      PARTNER_INTAKE_ADMIN_SEED_PARTNER_BILLING["partner_intake.admin.receivables.policy_missing"];
    harness.approvedGuidance["partner_intake.admin.receivables.policy_missing"] = {
      title: policyMissingRecord.title,
      body: policyMissingRecord.body,
    };

    const rowPaidNullPolicy = plan({
      id: "pl_null_policy",
      planCode: "PARTNER-NULL-POLICY",
      status: "draft",
      accessProfile: "full",
      sponsoredTermMonths: 12,
      wholesaleMinor: 12000,
      currency: "USD",
      invoicePolicy: null,
      sponsorships: { pending: 0, active: 0, held: 0, ended: 0, revoked: 0 },
    });
    const rowPaidWithPolicy = plan({
      id: "pl_with_policy",
      planCode: "PARTNER-WITH-POLICY",
      status: "active",
      accessProfile: "full",
      sponsoredTermMonths: 12,
      wholesaleMinor: 12000,
      currency: "USD",
      invoicePolicy: "monthly_arrears",
      sponsorships: { pending: 0, active: 0, held: 0, ended: 0, revoked: 0 },
    });

    const display: Record<string, PlanDisplay> = {};
    for (const row of [rowPaidNullPolicy, rowPaidWithPolicy]) {
      const d = computePlanDisplay(toDisplayInput(row), founderAnnual);
      if (d) display[row.id as string] = d;
    }

    harness.routes[`GET ${INT}/plans`] = () =>
      json({ items: [rowPaidNullPolicy, rowPaidWithPolicy], total: 2, display });

    mountTab();
    await chooseIntegration();
    await screen.findByTestId("api-admin-plan-row-pl_null_policy");

    expect(text("api-admin-plan-policy-missing-pl_null_policy")).toBe(policyMissingRecord.body);
    expect(screen.queryByTestId("api-admin-plan-invoice-pl_null_policy")).toBeNull();
    expect(screen.queryByTestId("api-admin-plan-policy-missing-pl_with_policy")).toBeNull();
    expect(screen.getByTestId("api-admin-plan-invoice-pl_with_policy")).toBeTruthy();
  });
});
