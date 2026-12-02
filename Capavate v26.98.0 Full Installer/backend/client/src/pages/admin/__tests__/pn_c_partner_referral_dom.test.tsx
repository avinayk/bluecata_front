// @vitest-environment jsdom
/**
 * Pricing Schedules · Wave N · Group C — PartnerDetailView referral discount card DOM tests (N-9, A-WN-7).
 *
 * Mounts the production `AdminPartnerIntegrations` page at `/admin/partner-integrations?partner=ip_1`
 * and verifies:
 *  - Requests all `partner_intake.admin.referral.*` guidance keys via `/api/guidance`.
 *  - Empty active binding renders `referral.none` and `Bind code` action without replace/close or unusable alert.
 *  - Bind dialog reads `GET /api/admin/pricing-models?productLine=founder`, filters out inactive/expired/exhausted/
 *    trial_extension_days codes, validates model/code + reason, posts `POST /api/admin/intake-partners/ip_1/referral-discount`,
 *    surfaces server refusals (`REFERRAL_CODE_NOT_USABLE`), and refreshes the active binding.
 *  - Active binding displays model name, code, derived benefit in the row's currency, bound timestamp, actor, and reason.
 *  - Unusable bound code (`usable: false`) renders an explicit `role="alert"` (`api-admin-partner-referral-unusable`).
 *  - Replace and Close flows work via `ReferralReasonDialog` and render closed history rows.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});

import { cleanup, screen, waitFor, within } from "@testing-library/react";
import referralSeedItems from "../../../../../scripts/guidance/seed_inputs/partner_billing/items/PN-C-referral.json";
import { formatReferralBenefit } from "@/components/admin/partnerIntegrations/partnerReferralDiscountApi";
import {
  click,
  guidanceKeysOf,
  handle,
  harness,
  json,
  mount,
  PARTNER_URL,
  resetHarness,
  T0,
  T1,
  text,
  type,
  writes,
} from "./api_w1_c_harness";

type SeedRecord = { key: string; title: string | null; body: string };

const REFERRAL_RECORDS = Object.fromEntries(
  (referralSeedItems as SeedRecord[]).map((item) => [item.key, { title: item.title, body: item.body }]),
);

const seedTitleOf = (shortKey: string): string => {
  const rec = REFERRAL_RECORDS[`partner_intake.admin.${shortKey}`];
  if (!rec || !rec.title) throw new Error(`missing seed title ${shortKey}`);
  return rec.title;
};

const seedBodyOf = (shortKey: string): string => {
  const rec = REFERRAL_RECORDS[`partner_intake.admin.${shortKey}`];
  if (!rec) throw new Error(`missing seed body ${shortKey}`);
  return rec.body;
};

const REFERRAL_PATH = "/api/admin/intake-partners/ip_1/referral-discount";
const REFERRAL_CLOSE_PATH = "/api/admin/intake-partners/ip_1/referral-discount/close";
const FOUNDER_MODELS_PATH = "/api/admin/pricing-models?productLine=founder";

beforeEach(() => {
  resetHarness();
  api.mockImplementation((method: string, url: string, reqBody?: unknown) => handle(method, url, reqBody));
  for (const [k, v] of Object.entries(REFERRAL_RECORDS)) {
    harness.approvedGuidance[k] = v;
  }
});
afterEach(() => cleanup());

describe("Group C · PartnerDetailView referral discount card (N-9, A-WN-7)", () => {
  it("requests all referral.* guidance keys, shows empty state, validates bind form, and binds a founder code", async () => {
    const discountAmountMinor = 24000;
    const modelCurrency = "CAD";

    let currentView: Record<string, unknown> = {
      binding: null,
      history: [],
    };

    harness.routes[`GET ${REFERRAL_PATH}`] = () => json(currentView);
    harness.routes[`GET ${FOUNDER_MODELS_PATH}`] = () =>
      json({
        models: [
          {
            id: "pm_founder_live",
            name: "Founder Annual Membership",
            slug: "founder-annual",
            productLine: "founder",
            status: "live",
            currency: modelCurrency,
            discountCodes: [
              { code: "PARTNERFIRST", kind: "flat_minor", amount: discountAmountMinor, expiresOn: null, maxRedemptions: null, active: true },
              { code: "PARTNERPCT", kind: "percent", amount: 0.2, expiresOn: null, maxRedemptions: null, active: true },
              { code: "INACTIVE1", kind: "percent", amount: 0.15, expiresOn: null, maxRedemptions: null, active: false },
              { code: "TRIALEXT", kind: "trial_extension_days", amount: 30, expiresOn: null, maxRedemptions: null, active: true },
              { code: "EXPIRED1", kind: "percent", amount: 0.1, expiresOn: "2020-01-01", maxRedemptions: null, active: true },
              { code: "EXHAUSTED1", kind: "percent", amount: 0.1, expiresOn: null, maxRedemptions: 2, usesCount: 1, reservedCount: 1, remaining: 0, active: true },
            ],
          },
          {
            id: "pm_founder_draft",
            name: "Draft Founder Plan",
            slug: "founder-draft",
            productLine: "founder",
            status: "draft",
            currency: modelCurrency,
            discountCodes: [{ code: "DRAFTCODE", kind: "percent", amount: 0.1, expiresOn: null, maxRedemptions: null, active: true }],
          },
        ],
      });

    harness.routes[`POST ${REFERRAL_PATH}`] = (reqBody: unknown) => {
      const payload = reqBody as { pricingModelId: string; code: string; reason: string };
      currentView = {
        binding: {
          id: "iprd_1",
          pricingModelId: payload.pricingModelId,
          modelName: "Founder Annual Membership",
          currency: modelCurrency,
          code: payload.code,
          kind: "flat_minor",
          amount: discountAmountMinor,
          usable: true,
          usableReason: null,
          createdAt: T0,
          createdBy: "admin_1",
          reason: payload.reason,
        },
        history: [],
      };
      return json(currentView, 201);
    };

    mount(PARTNER_URL);
    await screen.findByTestId("api-admin-partner-referral-description");

    const requestedKeys = new Set(
      harness.calls
        .filter((c) => c.url.startsWith("/api/guidance?"))
        .flatMap((c) => guidanceKeysOf(c.url)),
    );
    for (const key of Object.keys(REFERRAL_RECORDS).filter((k) => k.includes(".referral."))) {
      expect(requestedKeys.has(key), `expected /api/guidance request to include ${key}`).toBe(true);
    }

    // Empty state: description + none text + Bind button, no Replace/Close/Unusable alert
    expect(text("api-admin-partner-referral-description")).toBe(seedBodyOf("referral.what_it_is"));
    expect(text("api-admin-partner-referral-none")).toBe(seedBodyOf("referral.none"));
    expect(screen.queryByTestId("api-admin-partner-referral-replace")).toBeNull();
    expect(screen.queryByTestId("api-admin-partner-referral-close")).toBeNull();
    expect(screen.queryByTestId("api-admin-partner-referral-unusable")).toBeNull();

    // Open Bind dialog
    click("api-admin-partner-referral-bind");
    await screen.findByTestId("api-admin-dialog-partner-referral-bind");
    expect(text("api-admin-dialog-partner-referral-bind-title")).toBe(seedTitleOf("referral.bind"));

    // Only live founder model is offered (draft excluded)
    const modelSelect = await screen.findByTestId("api-admin-select-partner-referral-model");
    const modelOptions = within(modelSelect).getAllByRole("option").map((o) => o.textContent);
    expect(modelOptions).toEqual([seedBodyOf("referral.model_choose"), "Founder Annual Membership"]);

    // Validate incomplete form before model/code chosen
    click("api-admin-dialog-partner-referral-bind-submit");
    expect((await screen.findByTestId("api-admin-dialog-partner-referral-bind-problem")).textContent).toContain(
      seedBodyOf("referral.form_incomplete"),
    );
    expect(writes()).toEqual([]);

    // Pick live founder model; only active, unexpired, unexhausted flat_minor/percent codes appear
    type("api-admin-select-partner-referral-model", "pm_founder_live");
    const codeSelect = screen.getByTestId("api-admin-select-partner-referral-code");
    const codeOptions = within(codeSelect).getAllByRole("option") as HTMLOptionElement[];
    const codeValues = codeOptions.map((o) => o.value);
    expect(codeValues).toEqual(["", "PARTNERFIRST", "PARTNERPCT"]);
    expect(codeOptions.find((o) => o.value === "PARTNERPCT")?.textContent).toBe("PARTNERPCT: 20%");

    type("api-admin-select-partner-referral-code", "PARTNERFIRST");
    type("api-admin-dialog-partner-referral-bind-reason", "Approved partner referral schedule");
    click("api-admin-dialog-partner-referral-bind-submit");

    await waitFor(() => {
      expect(screen.queryByTestId("api-admin-dialog-partner-referral-bind")).toBeNull();
    });

    expect(writes()).toEqual([
      {
        method: "POST",
        url: REFERRAL_PATH,
        body: {
          pricingModelId: "pm_founder_live",
          code: "PARTNERFIRST",
          reason: "Approved partner referral schedule",
        },
      },
    ]);

    // Active binding is now displayed with derived currency benefit
    await screen.findByTestId("api-admin-partner-referral-active");
    expect(text("api-admin-fact-partner-referral-model")).toBe("Founder Annual Membership");
    expect(text("api-admin-fact-partner-referral-code")).toBe("PARTNERFIRST");
    expect(text("api-admin-fact-partner-referral-benefit")).toBe(
      formatReferralBenefit("flat_minor", discountAmountMinor, modelCurrency),
    );
    expect(text("api-admin-fact-partner-referral-bound-by")).toBe("admin_1");
    expect(text("api-admin-fact-partner-referral-reason")).toBe("Approved partner referral schedule");
    expect(screen.queryByTestId("api-admin-partner-referral-unusable")).toBeNull();
  });

  it("renders unusable bound code alert, surfaces server refusal on replace, and closes binding into history", async () => {
    const prevAmountMinor = 18000;
    let currentView: Record<string, unknown> = {
      binding: {
        id: "iprd_unusable",
        pricingModelId: "pm_founder_live",
        modelName: "Founder Annual Membership",
        currency: "USD",
        code: "RETIRED20",
        kind: "percent",
        amount: 0.2,
        usable: false,
        usableReason: "CODE_INACTIVE",
        createdAt: T0,
        createdBy: "admin_1",
        reason: "Initial referral setup",
      },
      history: [
        {
          id: "iprd_hist_1",
          pricingModelId: "pm_founder_live",
          modelName: "Founder Annual Membership",
          currency: "USD",
          code: "EARLIERFLAT",
          kind: "flat_minor",
          amount: prevAmountMinor,
          createdAt: T0,
          createdBy: "admin_0",
          reason: "Launch binding",
          closedAt: T1,
          closedBy: "admin_1",
          closedReason: "Replaced by percentage tier",
        },
      ],
    };

    harness.routes[`GET ${REFERRAL_PATH}`] = () => json(currentView);
    harness.routes[`GET ${FOUNDER_MODELS_PATH}`] = () =>
      json({
        models: [
          {
            id: "pm_founder_live",
            name: "Founder Annual Membership",
            slug: "founder-annual",
            productLine: "founder",
            status: "live",
            currency: "USD",
            discountCodes: [{ code: "STALE_ON_SERVER", kind: "percent", amount: 0.15, expiresOn: null, maxRedemptions: null, active: true }],
          },
        ],
      });

    harness.routes[`POST ${REFERRAL_PATH}`] = () =>
      json(
        {
          ok: false,
          error: "REFERRAL_CODE_NOT_USABLE",
          message: seedBodyOf("refusal.referral_code_not_usable"),
        },
        409,
      );

    harness.routes[`POST ${REFERRAL_CLOSE_PATH}`] = (reqBody: unknown) => {
      const { reason } = reqBody as { reason: string };
      currentView = {
        binding: null,
        history: [
          {
            id: "iprd_unusable",
            pricingModelId: "pm_founder_live",
            modelName: "Founder Annual Membership",
            currency: "USD",
            code: "RETIRED20",
            kind: "percent",
            amount: 0.2,
            createdAt: T0,
            createdBy: "admin_1",
            reason: "Initial referral setup",
            closedAt: T1,
            closedBy: "admin_2",
            closedReason: reason,
          },
          ...(currentView.history as unknown[]),
        ],
      };
      return json(currentView, 200);
    };

    mount(PARTNER_URL);
    const alertEl = await screen.findByTestId("api-admin-partner-referral-unusable");
    expect(alertEl.getAttribute("role")).toBe("alert");
    expect(text("api-admin-partner-referral-unusable-body")).toBe(seedBodyOf("referral.bound_code_unusable"));
    expect(text("api-admin-fact-partner-referral-benefit")).toBe("20%");

    // Existing closed history row is rendered with derived currency benefit
    expect(text("api-admin-partner-referral-history-code-iprd_hist_1")).toBe("EARLIERFLAT");
    expect(text("api-admin-partner-referral-history-benefit-iprd_hist_1")).toBe(
      formatReferralBenefit("flat_minor", prevAmountMinor, "USD"),
    );
    expect(text("api-admin-partner-referral-history-state-iprd_hist_1")).toBe(seedBodyOf("referral.state_closed"));

    // Attempt Replace -> server refuses with 409 REFERRAL_CODE_NOT_USABLE -> refusal sentence shown in dialog
    click("api-admin-partner-referral-replace");
    await screen.findByTestId("api-admin-dialog-partner-referral-bind");
    expect(text("api-admin-dialog-partner-referral-bind-title")).toBe(seedTitleOf("referral.replace"));
    await screen.findByTestId("api-admin-select-partner-referral-model");
    type("api-admin-select-partner-referral-model", "pm_founder_live");
    type("api-admin-select-partner-referral-code", "STALE_ON_SERVER");
    type("api-admin-dialog-partner-referral-bind-reason", "Try replacing with code deactivated concurrently");
    click("api-admin-dialog-partner-referral-bind-submit");

    const problemEl = await screen.findByTestId("api-admin-dialog-partner-referral-bind-problem");
    expect(problemEl.textContent).toContain(seedBodyOf("refusal.referral_code_not_usable"));
    click("api-admin-dialog-partner-referral-bind-cancel");

    // Close active binding -> posts reason to /close and moves binding to history
    click("api-admin-partner-referral-close");
    await screen.findByTestId("api-admin-dialog-partner-referral-close");
    expect(text("api-admin-dialog-partner-referral-close-title")).toBe(seedTitleOf("referral.close"));
    type("api-admin-dialog-partner-referral-close-reason", "Deactivated retired code until replacement is created");
    click("api-admin-dialog-partner-referral-close-submit");

    await waitFor(() => {
      expect(screen.queryByTestId("api-admin-dialog-partner-referral-close")).toBeNull();
    });

    await screen.findByTestId("api-admin-partner-referral-none");
    expect(text("api-admin-partner-referral-history-benefit-iprd_unusable")).toBe("20%");
    expect(screen.getByTestId("api-admin-partner-referral-history-row-iprd_unusable").textContent).toContain(
      "Deactivated retired code until replacement is created",
    );
  });
});
