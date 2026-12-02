/**
 * Wave L Group C DOM proofs for the owner-scoped ledger and pricing admin surfaces:
 *   1. A-WL-11 AdminPlatformFees founder annual card reads and writes /api/admin/pricing-console/founder-annual-price
 *      and states in plain English which source is being edited.
 *   2. A-WL-16 (first part) Payments.tsx renders projected display labels, unknown-amount guidance,
 *      assumed-currency tags, and the kind query filter.
 *   3. R-1 Pricing.tsx InvoicesTab renders partner checkout rows as receipts without broken /admin/companies/partner: links.
 *   4. LedgerInvoicesTab renders projected ledger labels, R-1 receipt badges, and reference prompts on both mark-paid buttons.
 *   5. SourceMapTab renders the presentation administrative fee agree status against the mirror.
 *   6. R-7 DeploymentFeeReconciliationCard renders the 9th Settlement column and the explanatory sentence.
 */
import { formatMinor } from "@/lib/currency";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import AdminPlatformFees from "@/pages/admin/AdminPlatformFees";
import AdminPayments from "@/pages/admin/Payments";
import { InvoicesTab } from "@/pages/admin/Pricing";
import {
  DeploymentFeeReconciliationCard,
  DisplayedVsChargedTab,
  LedgerInvoicesTab,
  SourceMapTab,
} from "@/pages/admin/AdminFeesConsolidated";

const toastMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }) }));
vi.mock("wouter", async () => ({
  ...(await vi.importActual<Record<string, unknown>>("wouter")),
  useLocation: () => ["/admin/fees", vi.fn()],
  useRoute: () => [false, {}],
}));

// Central seeded fixture so no price literal appears outside this fixture block (M-13).
const SEEDED_FIXTURE = Object.freeze({
  founderAnnualMinor: 84_000,
  founderAnnualInitialMajor: "840.00",
  founderAnnualUpdatedMajor: "960.00",
  founderAnnualUpdatedMinor: 96_000,
  partnerSubMinor: 250_000,
  collectiveDuesMinor: 60_000,
  refundMinor: -15_000,
  founderInvoiceMinor: 84_000,
  partnerReceiptMinor: 250_000,
  presentationFeeMinor: 45_000,
  presentationMirrorDriftedMinor: 30_000,
  spvFeeMinor: 24_000,
  managedFeeUsdMinor: 50_000,
  managedFeeEurMinor: 35_000,
  collectiveFundDuesMinor: 95_000,
  nexusAnnualMinor: 84_000,
});

interface RecordedCall {
  method: string;
  url: string;
  body: unknown;
}

let calls: RecordedCall[] = [];
let guidanceRecords: Record<string, unknown> = {};

function makeResponse(body: unknown, status = 200): Response {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
    json: async () => JSON.parse(text),
    clone: () => makeResponse(body, status),
  } as unknown as Response;
}

function mount(
  node: ReactNode,
  handler: (method: string, url: string, body: unknown) => unknown,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, url, body });
      if (url.startsWith("/api/guidance?")) {
        return makeResponse({ ok: true, records: guidanceRecords, missing: [] });
      }
      if (url.includes("/api/auth/me")) {
        return makeResponse({ id: "u_admin", role: "admin" });
      }
      return makeResponse(handler(method, url, body));
    }),
  );

  const qc = new QueryClient({
    defaultOptions: {
      queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>{node}</TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  calls = [];
  toastMock.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
  const g4 = JSON.parse(
    readFileSync("scripts/guidance/seed_inputs/group_keys/g4.json", "utf8"),
  ) as Array<Record<string, unknown> & { key: string }>;
  const plc = JSON.parse(
    readFileSync("scripts/guidance/seed_inputs/pricing_l/items/PL-C.json", "utf8"),
  ) as Array<Record<string, unknown> & { key: string }>;
  guidanceRecords = Object.fromEntries(
    [...g4, ...plc].map((row) => [row.key, { ...row, version: 1 }]),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("A-WL-11 DOM: AdminPlatformFees founder annual card", () => {
  it("reads GET /api/admin/pricing-console/founder-annual-price, states the plain-English source, and PUTs updates to that endpoint", async () => {
    mount(<AdminPlatformFees />, (method, url) => {
      if (url.includes("/api/admin/pricing-console/founder-annual-price")) {
        return {
          ok: true,
          available: true,
          amountMinor:
            method === "PUT"
              ? SEEDED_FIXTURE.founderAnnualUpdatedMinor
              : SEEDED_FIXTURE.founderAnnualMinor,
          currency: "USD",
          source: "pricing_model",
          modelId: "pm_capavate_live",
          modelSlug: "capavate-annual",
          modelName: "Capavate Annual Plan",
          cadenceOptionId: "cad_annual_1",
          writeTarget: { kind: "model_cadence_option", id: "cad_annual_1" },
          updatedAt: "2026-11-17T12:00:00.000Z",
          updatedBy: "u_admin",
        };
      }
      if (url.includes("/api/admin/platform-fees/collective-application-fee")) {
        return {
          ok: true,
          fee: {
            amountMinor: SEEDED_FIXTURE.presentationFeeMinor,
            currency: "USD",
            updatedAt: "2026-11-17T00:00:00.000Z",
            updatedBy: "u_admin",
          },
        };
      }
      if (url.includes("/api/admin/platform-fees")) {
        return { ok: true, fees: [], tiers: [] };
      }
      return { ok: true };
    });

    const sourceLine = await screen.findByTestId("text-card-founder-capavate-annual-source");
    expect(sourceLine.textContent).toContain("Capavate Annual Plan");
    expect(sourceLine.textContent).toContain("annual option");
    expect(sourceLine.textContent).not.toContain("platform_fees");

    const amountInput = screen.getByTestId(
      "input-card-founder-capavate-annual-amount",
    ) as HTMLInputElement;
    await waitFor(() =>
      expect(amountInput.value).toBe(SEEDED_FIXTURE.founderAnnualInitialMajor),
    );

    fireEvent.change(amountInput, {
      target: { value: SEEDED_FIXTURE.founderAnnualUpdatedMajor },
    });
    fireEvent.click(screen.getByTestId("button-save-card-founder-capavate-annual"));

    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            c.method === "PUT" &&
            c.url.includes("/api/admin/pricing-console/founder-annual-price"),
        ),
      ).toBe(true),
    );
    const putCall = calls.find(
      (c) =>
        c.method === "PUT" &&
        c.url.includes("/api/admin/pricing-console/founder-annual-price"),
    );
    expect(putCall?.body).toEqual({
      amountMinor: SEEDED_FIXTURE.founderAnnualUpdatedMinor,
      currency: "USD",
    });
  });
});

describe("A-WL-11 reachability: the founder annual price card is mounted on a routed console tab", () => {
  it("AdminPlatformFees exports FounderAnnualPriceCard and the console's Annual plan price tab renders it (its home page has no route since D2.5)", () => {
    const app = readFileSync("client/src/App.tsx", "utf8");
    expect(app).not.toMatch(/<Route path="\/admin\/platform-fees"/);
    expect(app).toMatch(/<Route path="\/admin\/fees">/);
    const consolidated = readFileSync("client/src/pages/admin/AdminFeesConsolidated.tsx", "utf8");
    expect(consolidated).toContain('import { FounderAnnualPriceCard } from "@/pages/admin/AdminPlatformFees";');
    const tabStart = consolidated.indexOf('data-testid="tab-capavate-annual"');
    expect(tabStart).toBeGreaterThan(0);
    const tabBody = consolidated.slice(tabStart, consolidated.indexOf("</AppCard>", tabStart));
    expect(tabBody).toContain("<FounderAnnualPriceCard />");
    expect(consolidated).toMatch(/tabKeys: \["capavate-annual"/);
  });
});

describe("A-WL-16 (first part) DOM: AdminPayments projected labels, unknown amount, and kind filter", () => {
  it("renders projected displayLabel without raw prefixes, renders Amount unknown with PL-C guidance, and renders currency assumed", async () => {
    mount(<AdminPayments />, (_method, url) => {
      if (url.includes("/api/admin/payments")) {
        return {
          ok: true,
          total: 4,
          limit: 100,
          offset: 0,
          totals: {
            scope: "this_page_succeeded_net_excluding_dispositions",
            netByCurrencyMinor: { USD: SEEDED_FIXTURE.partnerSubMinor },
            refundsByCurrencyMinor: { USD: SEEDED_FIXTURE.refundMinor },
            excludedFromTotals: { test_charge: 0, void_unbacked: 1 },
            unknownAmountCount: 1,
            currencyAssumedCount: 1,
            currencyMissingCount: 0,
          },
          items: [
            {
              id: "pay_dom_partner",
              intentId: "pi_dom_partner",
              customerId: "partner:org_harbour",
              displayLabel: "Partner subscription: Harbour Partners",
              displayKind: "partner_subscription",
              subjectKind: "partner",
              subjectId: "org_harbour",
              amount: SEEDED_FIXTURE.partnerSubMinor,
              currency: "USD",
              currencyAssumed: false,
              unknownAmount: false,
              state: "succeeded",
              kind: "subscription_charge",
              ts: "2026-11-17T10:00:00.000Z",
            },
            {
              id: "pay_dom_unknown",
              intentId: "pi_dom_unknown",
              customerId: "collective:u_member_1",
              displayLabel: "Collective membership dues: Maya Lin",
              displayKind: "collective_dues",
              subjectKind: "collective_member",
              subjectId: "u_member_1",
              amount: null,
              currency: null,
              currencyAssumed: false,
              unknownAmount: true,
              state: "succeeded",
              kind: "collective_dues",
              ts: "2026-11-17T10:05:00.000Z",
            },
            {
              id: "pay_dom_refund",
              intentId: "refund_pay_1_abcd1234",
              customerId: "system",
              displayLabel: "Refund: system",
              displayKind: "refund",
              subjectKind: "system",
              subjectId: "system",
              amount: SEEDED_FIXTURE.refundMinor,
              currency: "USD",
              currencyAssumed: true,
              unknownAmount: false,
              state: "succeeded",
              kind: "refund",
              ts: "2026-11-17T10:10:00.000Z",
            },
            {
              /* post-build B-7: a presentation fee waiver row (M-6) and the totals the server computes */
              id: "pay_dom_waiver",
              intentId: "waiver:chg_1",
              customerId: "co_waived",
              displayLabel: "Collective presentation administrative fee: Waived Co",
              displayKind: "collective_presentation_admin_fee",
              amount: 0,
              currency: "USD",
              currencyAssumed: false,
              unknownAmount: false,
              waived: true,
              state: "succeeded",
              kind: "collective_presentation_admin_fee",
              ts: "2026-11-17T10:12:00.000Z",
            },
          ],
        };
      }
      return { ok: true };
    });

    const partnerCell = await screen.findByTestId("cell-payment-customer-pay_dom_partner");
    /* The readable label is the first line; post-build C-4 keeps the stored identifier as a muted second line
       so nothing the page showed before is lost. */
    expect(partnerCell.firstChild?.textContent).toBe("Partner subscription: Harbour Partners");
    expect(partnerCell.firstChild?.textContent).not.toContain("partner:");
    expect(screen.getByTestId("text-payment-customer-id-pay_dom_partner").textContent).toBe("partner:org_harbour");

    const unknownBadge = screen.getByTestId("badge-payment-unknown-amount-pay_dom_unknown");
    expect(unknownBadge.textContent).toBe("Amount unknown");
    await waitFor(() =>
      expect(unknownBadge.getAttribute("title")).toBe(
        "This payment is recorded but its amount could not be read from the payment provider's record. It is counted, not summed.",
      ),
    );

    const assumedBadge = screen.getByTestId("badge-payment-currency-assumed-pay_dom_refund");
    expect(assumedBadge.textContent).toBe("(currency assumed)");

    expect(screen.getByTestId("select-payment-kind")).toBeTruthy();

    /* post-build B-7: the waiver is a status, not a zero; the totals strip shows net, refunds and what was left out */
    expect(screen.getByTestId("badge-payment-waived-pay_dom_waiver").textContent).toBe("Waived");
    expect(screen.queryByText("$0.00")).toBeNull();
    const strip = screen.getByTestId("strip-payment-totals");
    expect(strip.textContent).toContain(`Net received on this page: ${formatMinor(SEEDED_FIXTURE.partnerSubMinor, "USD", { locale: "en-US" })}`);
    expect(strip.textContent).toContain(`Refunds on this page: ${formatMinor(SEEDED_FIXTURE.refundMinor, "USD", { locale: "en-US" })}`);
    expect(strip.textContent).toContain("1 void, no backing invoice, excluded from totals");
    expect(strip.textContent).toContain("1 with an unknown amount");
    expect(strip.textContent).toContain("1 with an assumed currency");
    expect(strip.textContent).not.toContain("no recorded currency");
  });
});

describe("R-1 DOM: Pricing.tsx InvoicesTab partner receipt classification", () => {
  it("renders partner: checkout invoices with receipt badge and plain subject label without linking /admin/companies/partner:", async () => {
    mount(<InvoicesTab />, (_method, url) => {
      if (url.includes("/api/admin/invoices")) {
        return {
          ok: true,
          total: 2,
          totalsByCurrencyMinor: { USD: SEEDED_FIXTURE.founderInvoiceMinor },
          totalsExcluded: { void_unbacked: 0, test_charge: 0, void: 0 },
          invoices: [
            {
              id: "inv_founder_1",
              invoiceNumber: "INV-2026-0001",
              companyId: "co_northwind",
              subjectDisplayLabel: "Founder annual plan: Northwind Bio",
              isPartnerReceipt: false,
              partnerReceipt: null,
              subscriptionId: "sub_1",
              planLabel: "Capavate Annual",
              periodStart: "2026-01-01",
              periodEnd: "2026-12-31",
              subtotalMinor: SEEDED_FIXTURE.founderInvoiceMinor,
              taxMinor: 0,
              totalMinor: SEEDED_FIXTURE.founderInvoiceMinor,
              currency: "USD",
              status: "paid",
              issuedAt: "2026-11-17T00:00:00.000Z",
              paidAt: "2026-11-17T00:00:00.000Z",
              refundedMinor: 0,
              refundableMinor: SEEDED_FIXTURE.founderInvoiceMinor,
              disposition: null,
            },
            {
              id: "inv_partner_rcpt_1",
              invoiceNumber: "INV-2026-0002",
              companyId: "partner:org_summit_gp",
              subjectDisplayLabel: "Partner subscription: Summit GP",
              isPartnerReceipt: true,
              partnerReceipt: {
                partnerId: "org_summit_gp",
                intentId: "pi_rcpt_1",
                partnerInvoiceId: "pinv_42",
                partnerInvoiceNumber: "PINV-2026-0042",
                lineId: "pinvl_42",
                label: "Receipt for partner invoice PINV-2026-0042",
              },
              subscriptionId: "sub_p_1",
              planLabel: "Consortium Partner Annual",
              periodStart: "2026-01-01",
              periodEnd: "2026-12-31",
              subtotalMinor: SEEDED_FIXTURE.partnerReceiptMinor,
              taxMinor: 0,
              totalMinor: SEEDED_FIXTURE.partnerReceiptMinor,
              currency: "USD",
              status: "paid",
              issuedAt: "2026-11-17T00:00:00.000Z",
              paidAt: "2026-11-17T00:00:00.000Z",
              refundedMinor: 0,
              refundableMinor: SEEDED_FIXTURE.partnerReceiptMinor,
              disposition: null,
            },
          ],
        };
      }
      return { ok: true };
    });

    const receiptBadge = await screen.findByTestId("badge-partner-receipt-inv_partner_rcpt_1");
    expect(receiptBadge.textContent).toBe("Receipt for partner invoice PINV-2026-0042");

    const partnerRow = screen.getByTestId("row-inv-inv_partner_rcpt_1");
    expect(partnerRow.textContent).toContain("Partner subscription: Summit GP");
    expect(partnerRow.textContent).not.toContain("partner:org_summit_gp");
    expect(within(partnerRow).queryByTestId("link-company-partner:org_summit_gp")).toBeNull();

    const founderRow = screen.getByTestId("row-inv-inv_founder_1");
    const founderLink = within(founderRow).getByTestId("link-company-co_northwind");
    expect(founderLink.getAttribute("href")).toBe("/admin/companies/co_northwind");
  });
});

describe("LedgerInvoicesTab DOM: projected labels, R-1 receipt badge, and mark-paid reference prompts", () => {
  it("enforces required 3..120 char reference on partner mark-paid and allows optional reference on collective mark-paid", async () => {
    mount(<LedgerInvoicesTab />, (_method, url) => {
      if (url.includes("/api/admin/invoices")) {
        return {
          ok: true,
          invoices: [
            {
              id: "inv_led_rcpt_1",
              invoiceNumber: "INV-2026-0099",
              companyId: "partner:org_summit_gp",
              subjectDisplayLabel: "Partner subscription: Summit GP",
              isPartnerReceipt: true,
              partnerReceipt: {
                partnerId: "org_summit_gp",
                partnerInvoiceId: "pinv_99",
                partnerInvoiceNumber: "PINV-2026-0099",
                label: "Receipt for partner invoice PINV-2026-0099",
              },
              totalMinor: SEEDED_FIXTURE.partnerReceiptMinor,
              currency: "USD",
              status: "paid",
            },
          ],
        };
      }
      if (url.includes("/api/admin/payments")) {
        return {
          ok: true,
          total: 2,
          items: [
            {
              id: "pay_led_1",
              displayLabel: "Partner subscription: Harbour Partners",
              amountCents: SEEDED_FIXTURE.partnerSubMinor,
              discountCents: 0,
              netCents: SEEDED_FIXTURE.partnerSubMinor,
              currency: "USD",
              state: "succeeded",
            },
            {
              id: "pay_led_unknown",
              displayLabel: "Collective membership dues: Maya Lin",
              amountCents: null,
              discountCents: 0,
              netCents: null,
              currency: null,
              unknownAmount: true,
              state: "succeeded",
            },
          ],
        };
      }
      if (url.includes("/api/admin/partner-pl")) {
        return {
          ok: true,
          entries: [{ id: "pbe_1", status: "pending" }],
        };
      }
      if (url.includes("/api/admin/collective-payments/pl")) {
        return {
          ok: true,
          entries: [
            { id: "cpe_blank", status: "pending" },
            { id: "cpe_ref", status: "pending" },
          ],
        };
      }
      return { ok: true };
    });

    expect((await screen.findByTestId("text-payment-label-pay_led_1")).textContent).toBe(
      "Partner subscription: Harbour Partners",
    );
    expect(screen.getByTestId("badge-ledger-unknown-amount-pay_led_unknown").textContent).toBe(
      "Amount unknown",
    );
    expect(
      (await screen.findByTestId("badge-invoice-partner-receipt-inv_led_rcpt_1")).textContent,
    ).toBe("Receipt for partner invoice PINV-2026-0099");

    const promptSpy = vi.spyOn(window, "prompt");

    // 1. Partner mark-paid refuses too-short reference ("ab") without POSTing
    promptSpy.mockReturnValueOnce("ab");
    fireEvent.click(screen.getByTestId("button-mark-paid-partner-pbe_1"));
    expect(
      calls.some((c) => c.method === "POST" && c.url.includes("/api/admin/partner-pl/pbe_1/mark-paid")),
    ).toBe(false);
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "destructive" }),
    );

    // 2. Partner mark-paid POSTs { reference } when 3..120 characters are entered
    promptSpy.mockReturnValueOnce("  WT-2026-8841  ");
    fireEvent.click(screen.getByTestId("button-mark-paid-partner-pbe_1"));
    await waitFor(() =>
      expect(
        calls.some(
          (c) => c.method === "POST" && c.url.includes("/api/admin/partner-pl/pbe_1/mark-paid"),
        ),
      ).toBe(true),
    );
    const partnerPost = calls.find(
      (c) => c.method === "POST" && c.url.includes("/api/admin/partner-pl/pbe_1/mark-paid"),
    );
    expect(partnerPost?.body).toEqual({ reference: "WT-2026-8841" });

    // 3. Collective mark-paid allows blank optional reference and POSTs {}
    promptSpy.mockReturnValueOnce("   ");
    fireEvent.click(screen.getByTestId("button-mark-paid-collective-cpe_blank"));
    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            c.method === "POST" &&
            c.url.includes("/api/admin/collective-payments/pl/cpe_blank/mark-paid"),
        ),
      ).toBe(true),
    );
    const collBlankPost = calls.find(
      (c) =>
        c.method === "POST" &&
        c.url.includes("/api/admin/collective-payments/pl/cpe_blank/mark-paid"),
    );
    expect(collBlankPost?.body).toEqual({});

    // 4. Collective mark-paid sends { reference } when provided
    promptSpy.mockReturnValueOnce("COLL-WIRE-77");
    fireEvent.click(screen.getByTestId("button-mark-paid-collective-cpe_ref"));
    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            c.method === "POST" &&
            c.url.includes("/api/admin/collective-payments/pl/cpe_ref/mark-paid"),
        ),
      ).toBe(true),
    );
    const collRefPost = calls.find(
      (c) =>
        c.method === "POST" &&
        c.url.includes("/api/admin/collective-payments/pl/cpe_ref/mark-paid"),
    );
    expect(collRefPost?.body).toEqual({ reference: "COLL-WIRE-77" });
  });
});

describe("SourceMapTab DOM: presentation fee mirror states and relabels", () => {
  // R-P-12: relabelled presentation fee Source Map rows and three states (Not set, Confirm price, Matches mirror) plus Mirror differs.
  it("renders both presentation fee rows and Not set / Confirm price / Matches mirror / Mirror differs states", async () => {
    let appMirrorState: "not set" | "matches mirror" = "not set";
    let adminMirrorState: "confirm price" | "matches mirror" | "diverges" = "confirm price";
    let adminAgree = false;
    const renderSourceMap = () =>
      mount(<SourceMapTab onGoToTab={vi.fn()} />, (_method, url) => {
        if (url.includes("/api/admin/pricing-console/source-map")) {
          return {
            ok: true,
            generatedAt: "2026-11-17T12:00:00.000Z",
            prices: [
              {
                id: "collective.presentation_application_fee",
                label: "Collective presentation application fee",
                area: "collective",
                authoritativeSource: "collective_application_fee_config",
                authoritativeKey: "collective_application_fee_config.id=application",
                amountMinor:
                  appMirrorState === "not set" ? null : SEEDED_FIXTURE.presentationFeeMinor,
                currency: appMirrorState === "not set" ? null : "USD",
                billingPeriod: "one_time",
                editorTab: "collective",
                agree: appMirrorState === "matches mirror",
                mirrorState: appMirrorState,
                mirror: {
                  source: "platform_fees",
                  key: "collective_presentation_application_fee",
                  amountMinor:
                    appMirrorState === "not set" ? 0 : SEEDED_FIXTURE.presentationFeeMinor,
                  currency: "USD",
                },
              },
              {
                id: "collective.application_fee",
                label: "Collective presentation administrative fee",
                area: "collective",
                authoritativeSource: "collective_application_fee_config",
                authoritativeKey: "collective_application_fee_config.id=default",
                amountMinor:
                  adminMirrorState === "confirm price"
                    ? null
                    : SEEDED_FIXTURE.presentationFeeMinor,
                currency: adminMirrorState === "confirm price" ? null : "USD",
                billingPeriod: "one_time",
                editorTab: "collective",
                agree: adminAgree,
                mirrorState: adminMirrorState,
                mirror: {
                  source: "platform_fees",
                  key: "collective_application_fee",
                  amountMinor:
                    adminMirrorState === "diverges"
                      ? SEEDED_FIXTURE.presentationMirrorDriftedMinor
                      : SEEDED_FIXTURE.presentationFeeMinor,
                  currency: "USD",
                },
              },
            ],
            caches: [],
          };
        }
        return { ok: true };
      });

    renderSourceMap();
    const appNotSet = await screen.findByTestId(
      "price-source-agree-collective.presentation_application_fee",
    );
    expect(appNotSet.textContent).toContain("Not set");
    const adminConfirm = await screen.findByTestId("price-source-agree-collective.application_fee");
    expect(adminConfirm.textContent).toContain("Confirm price");
    cleanup();

    appMirrorState = "matches mirror";
    adminMirrorState = "matches mirror";
    adminAgree = true;
    renderSourceMap();
    const appAgreed = await screen.findByTestId(
      "price-source-agree-collective.presentation_application_fee",
    );
    expect(appAgreed.textContent).toContain("Matches mirror");
    const adminAgreed = await screen.findByTestId("price-source-agree-collective.application_fee");
    expect(adminAgreed.textContent).toContain("Matches mirror");
    cleanup();

    adminMirrorState = "diverges";
    adminAgree = false;
    renderSourceMap();
    const driftedNode = await screen.findByTestId("price-source-agree-collective.application_fee");
    expect(driftedNode.textContent).toContain("Mirror differs");
  });
});

describe("R-7 DOM: DeploymentFeeReconciliationCard settlement column and sentence", () => {
  it("renders the 9th Settlement column for each settlement state alongside the existing class and prints the explanatory sentence", async () => {
    mount(<DeploymentFeeReconciliationCard />, (_method, url) => {
      if (url.includes("/api/admin/consortium-spv/deployment-fee/reconciliation")) {
        return {
          readOk: true,
          generatedAt: "2026-11-17T12:00:00.000Z",
          schemaNotes: [],
          totals: { charged: 3, pending: 1, exempt: 1, no_record: 0, unavailable: 0 },
          rows: [
            {
              spvId: "spv_hist",
              name: "Historical SPV",
              class: "charged",
              settlement: "assessed_no_invoice",
              evidence: {
                billingState: "charged",
                billingAmountMinor: SEEDED_FIXTURE.spvFeeMinor,
                billingCurrency: "USD",
                partnerChargeEntries: 1,
                feeStampMinor: SEEDED_FIXTURE.spvFeeMinor,
                exemptionReason: null,
              },
            },
            {
              spvId: "spv_open",
              name: "Open Invoice SPV",
              class: "pending",
              settlement: "invoice_open",
              evidence: {
                billingState: "pending",
                billingAmountMinor: SEEDED_FIXTURE.spvFeeMinor,
                billingCurrency: "USD",
                partnerChargeEntries: 1,
                feeStampMinor: SEEDED_FIXTURE.spvFeeMinor,
                exemptionReason: null,
              },
            },
            {
              spvId: "spv_paid",
              name: "Paid Invoice SPV",
              class: "charged",
              settlement: "invoice_paid",
              evidence: {
                billingState: "charged",
                billingAmountMinor: SEEDED_FIXTURE.spvFeeMinor,
                billingCurrency: "USD",
                partnerChargeEntries: 1,
                feeStampMinor: SEEDED_FIXTURE.spvFeeMinor,
                exemptionReason: null,
              },
            },
            {
              spvId: "spv_waived",
              name: "Waived SPV",
              class: "charged",
              settlement: "waived",
              evidence: {
                billingState: "charged",
                billingAmountMinor: SEEDED_FIXTURE.spvFeeMinor,
                billingCurrency: "USD",
                partnerChargeEntries: 1,
                feeStampMinor: SEEDED_FIXTURE.spvFeeMinor,
                exemptionReason: null,
              },
            },
            {
              spvId: "spv_exempt",
              name: "Exempt SPV",
              class: "exempt",
              settlement: null,
              evidence: {
                billingState: null,
                billingAmountMinor: null,
                billingCurrency: null,
                partnerChargeEntries: 0,
                feeStampMinor: null,
                exemptionReason: "pre_hook_creation",
              },
            },
          ],
        };
      }
      return { ok: true };
    });

    const note = await screen.findByTestId("deployment-fee-reconciliation-settlement-note");
    expect(note.textContent).toBe(
      "Assessed means recorded against the partner; it is collected only when its invoice is paid.",
    );

    // Default filter shows non-charged rows first; uncheck to inspect all five rows
    fireEvent.click(screen.getByLabelText("Show vehicles with assessed fees pending invoice"));

    expect(screen.getByTestId("deployment-fee-reconciliation-settlement-spv_hist").textContent).toBe(
      "Assessed, no invoice",
    );
    expect(screen.getByTestId("deployment-fee-reconciliation-settlement-spv_open").textContent).toBe(
      "Invoice open",
    );
    expect(screen.getByTestId("deployment-fee-reconciliation-settlement-spv_paid").textContent).toBe(
      "Invoice paid",
    );
    expect(screen.getByTestId("deployment-fee-reconciliation-settlement-spv_waived").textContent).toBe(
      "Waived",
    );
    expect(screen.getByTestId("deployment-fee-reconciliation-settlement-spv_exempt").textContent).toBe(
      "-",
    );
  });
});

describe("R-11 DOM: LedgerInvoicesTab Managed fees (owed to partners) card", () => {
  it("renders Managed fees (owed to partners) card with count, per-currency totals, and managed-fee invoice rows", async () => {
    mount(<LedgerInvoicesTab />, (_method, url) => {
      if (url.includes("/api/admin/invoices")) {
        return {
          ok: true,
          total: 3,
          totalsByCurrencyMinor: { USD: SEEDED_FIXTURE.founderInvoiceMinor },
          totalsExcluded: { void_unbacked: 0, test_charge: 0, void: 0 },
          managedFees: {
            count: 2,
            totalsByCurrencyMinor: {
              USD: SEEDED_FIXTURE.managedFeeUsdMinor,
              EUR: SEEDED_FIXTURE.managedFeeEurMinor,
            },
          },
          invoices: [
            {
              id: "inv_cap_1",
              invoiceNumber: "INV-2026-0100",
              companyId: "co_northwind",
              subjectDisplayLabel: "Founder annual plan: Northwind Bio",
              isManagedFee: false,
              isPartnerReceipt: false,
              partnerReceipt: null,
              amountMinor: SEEDED_FIXTURE.founderInvoiceMinor,
              totalMinor: SEEDED_FIXTURE.founderInvoiceMinor,
              currency: "USD",
              status: "paid",
              issuedAt: "2026-11-17T00:00:00.000Z",
            },
            {
              id: "inv_mf_usd_1",
              invoiceNumber: "INV-2026-0101",
              companyId: "spv_horizon_1",
              subscriptionId: "managed_fee_charge:mfc_1",
              subjectDisplayLabel: "Horizon Vehicle I",
              isManagedFee: true,
              isPartnerReceipt: false,
              partnerReceipt: null,
              amountMinor: SEEDED_FIXTURE.managedFeeUsdMinor,
              totalMinor: SEEDED_FIXTURE.managedFeeUsdMinor,
              currency: "USD",
              status: "open",
              issuedAt: "2026-11-17T00:00:00.000Z",
            },
            {
              id: "inv_mf_eur_2",
              invoiceNumber: "INV-2026-0102",
              companyId: "spv_euro_2",
              subscriptionId: "managed_fee_charge:mfc_2",
              subjectDisplayLabel: "Euro Vehicle II",
              isManagedFee: true,
              isPartnerReceipt: false,
              partnerReceipt: null,
              amountMinor: SEEDED_FIXTURE.managedFeeEurMinor,
              totalMinor: SEEDED_FIXTURE.managedFeeEurMinor,
              currency: "EUR",
              status: "paid",
              issuedAt: "2026-11-17T00:00:00.000Z",
            },
          ],
        };
      }
      if (url.includes("/api/admin/payments")) return { ok: true, total: 0, items: [] };
      if (url.includes("/api/admin/partner-pl")) return { ok: true, entries: [] };
      if (url.includes("/api/admin/collective-payments/pl")) return { ok: true, entries: [] };
      return { ok: true };
    });

    const card = await screen.findByTestId("card-managed-fees-owed-to-partners");
    expect(card.textContent).toContain("Managed fees (owed to partners)");
    await waitFor(() => {
      expect(screen.getByTestId("managed-fees-count").textContent).toContain("2");
    });
    expect(screen.getByTestId("managed-fees-total-USD").textContent).toContain("$500.00");
    expect(screen.getByTestId("managed-fees-total-EUR").textContent).toContain("350.00");

    const mfTable = screen.getByTestId("table-managed-fee-invoices");
    expect(within(mfTable).getByTestId("managed-fee-subject-inv_mf_usd_1").textContent).toBe(
      "Horizon Vehicle I",
    );
    expect(within(mfTable).getByTestId("managed-fee-subject-inv_mf_eur_2").textContent).toBe(
      "Euro Vehicle II",
    );

    // Managed-fee rows in the main invoice list do not link to /admin/companies/<spvId>
    expect(screen.queryByTestId("link-company-spv_horizon_1")).toBeNull();
  });
});

describe("R-25 DOM: DisplayedVsChargedTab sibling card alongside untouched repoint card", () => {
  it("renders All platform fees: displayed vs charged card beside the existing repoint card with Agree and Disagree badges", async () => {
    mount(<DisplayedVsChargedTab />, (_method, url) => {
      if (url.includes("/api/admin/fee-admin-display-policy")) {
        return {
          ok: true,
          policy: {
            singleTierMode: false,
            canonicalTierSlug: null,
            offeredTiers: [
              { slug: "nexus", label: "Nexus", labelIsFallback: false, state: "active" },
            ],
            tiers: [
              { slug: "nexus", label: "Nexus", labelIsFallback: false, state: "active" },
            ],
          },
        };
      }
      if (url.includes("/api/admin/pricing-console/displayed-vs-charged")) {
        return {
          ok: true,
          rows: [
            {
              kind: "founder_annual",
              label: "Founder annual subscription",
              displayed: {
                amountMinor: SEEDED_FIXTURE.founderAnnualMinor,
                currency: "USD",
                source: "pricing_models:capavate-annual",
              },
              charged: {
                amountMinor: SEEDED_FIXTURE.founderAnnualMinor,
                currency: "USD",
                source: "pricing_models:capavate-annual",
              },
              agree: true,
            },
            {
              kind: "collective_dues",
              label: "Collective dues (Individual Annual)",
              packageId: "pkg_ind",
              packageSlug: "individual-annual",
              displayed: {
                amountMinor: SEEDED_FIXTURE.collectiveDuesMinor,
                currency: "USD",
                source: "collective_subscription_configs:individual-annual",
              },
              charged: {
                amountMinor: SEEDED_FIXTURE.collectiveDuesMinor,
                currency: "USD",
                source: "collective_subscription_configs:individual-annual",
              },
              agree: true,
            },
            {
              kind: "collective_dues",
              label: "Collective dues (Fund Annual)",
              packageId: "pkg_fund",
              packageSlug: "fund-annual",
              displayed: {
                amountMinor: SEEDED_FIXTURE.collectiveFundDuesMinor,
                currency: "USD",
                source: "collective_subscription_configs:fund-annual",
              },
              charged: {
                amountMinor: SEEDED_FIXTURE.collectiveFundDuesMinor,
                currency: "USD",
                source: "collective_subscription_configs:fund-annual",
              },
              agree: true,
            },
            // R-P-12: sixth Displayed vs Charged family + relabelled presentation fee sources.
            {
              kind: "presentation_application_fee",
              label: "Presentation application fee (price list mirror against the charge)",
              displayed: {
                amountMinor: SEEDED_FIXTURE.presentationFeeMinor,
                currency: "USD",
                source: "platform_fees:collective_presentation_application_fee",
              },
              charged: {
                amountMinor: SEEDED_FIXTURE.presentationFeeMinor,
                currency: "USD",
                source: "collective_application_fee_config:application",
              },
              agree: true,
            },
            {
              kind: "presentation_admin_fee",
              label: "Presentation administrative fee (price list mirror against the charge)",
              displayed: {
                amountMinor: SEEDED_FIXTURE.presentationMirrorDriftedMinor,
                currency: "USD",
                source: "platform_fees:collective_application_fee",
              },
              charged: {
                amountMinor: SEEDED_FIXTURE.presentationFeeMinor,
                currency: "USD",
                source: "collective_application_fee_config:default",
              },
              agree: false,
            },
            {
              kind: "partner_subscription_nexus",
              label: "Partner subscription (Nexus)",
              displayed: {
                amountMinor: SEEDED_FIXTURE.nexusAnnualMinor,
                currency: "USD",
                source: "partner_tier_price:nexus",
              },
              charged: {
                amountMinor: SEEDED_FIXTURE.nexusAnnualMinor,
                currency: "USD",
                source: "partner_tier_price:nexus",
              },
              agree: true,
            },
            {
              kind: "spv_deployment_fee",
              label: "SPV deployment fee",
              displayed: {
                amountMinor: SEEDED_FIXTURE.spvFeeMinor,
                currency: "USD",
                source: "platform_fees:consortium.spv_deployment_fee",
              },
              charged: {
                amountMinor: SEEDED_FIXTURE.spvFeeMinor,
                currency: "USD",
                source: "platform_fees:consortium.spv_deployment_fee",
              },
              agree: true,
            },
          ],
        };
      }
      return { ok: true };
    });

    // Existing repoint card stays intact alongside the new sibling card
    expect(await screen.findByTestId("input-dvc-tier")).toBeTruthy();
    expect(screen.getByTestId("button-dvc-compare")).toBeTruthy();
    expect(screen.getByTestId("dvc-table")).toBeTruthy();

    const card = await screen.findByTestId("card-platform-displayed-vs-charged");
    expect(card.textContent).toContain("All platform fees: displayed vs charged");

    await waitFor(() => {
      expect(screen.getByTestId("badge-platform-dvc-agree-founder_annual").textContent).toBe("Agree");
    });
    expect(
      screen.getByTestId("badge-platform-dvc-agree-collective_dues-individual-annual").textContent,
    ).toBe("Agree");
    expect(
      screen.getByTestId("badge-platform-dvc-agree-collective_dues-fund-annual").textContent,
    ).toBe("Agree");
    expect(
      screen.getByTestId("badge-platform-dvc-agree-presentation_application_fee").textContent,
    ).toBe("Agree");
    expect(
      screen.getByTestId("badge-platform-dvc-agree-presentation_admin_fee").textContent,
    ).toBe("Disagree");
    expect(
      screen.getByTestId("badge-platform-dvc-agree-partner_subscription_nexus").textContent,
    ).toBe("Agree");
    expect(
      screen.getByTestId("badge-platform-dvc-agree-spv_deployment_fee").textContent,
    ).toBe("Agree");

    // Plain-English source names rendered in user-facing text (R-P-12)
    expect(screen.getByTestId("platform-dvc-displayed-source-founder_annual").textContent).toBe(
      "Live founder pricing model",
    );
    expect(
      screen.getByTestId("platform-dvc-charged-source-presentation_application_fee").textContent,
    ).toBe("Collective presentation application fee config");
    expect(
      screen.getByTestId("platform-dvc-charged-source-presentation_admin_fee").textContent,
    ).toBe("Collective presentation administrative fee config");
  });
});
