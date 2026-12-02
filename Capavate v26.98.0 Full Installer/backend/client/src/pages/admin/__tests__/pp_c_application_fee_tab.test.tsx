/**
 * Wave P · Group C · `pp_c_application_fee_tab.test.tsx`
 *
 * DOM proofs for:
 *  1. A-WP-12 Application Fee tab: two editors in major units with stored minor units shown,
 *     "Not set" (never "$0.00") when stored amount is 0, live minor-unit preview, and saves to
 *     each paired `platform_fees` key;
 *  2. P-5 confirmation banner and confirm button naming the stored dollar figure (`USD 840.00`)
 *     and posting `{ amountMinor, currency }` to `POST /api/admin/collective/application-fee/confirm`;
 *  3. A-WP-4 payment-window setting (`1..90` days, default `14`) rejecting `0` and `91` and
 *     saving valid days to `PUT /api/admin/collective/presentation-fees/settings`;
 *  4. P-7 & P-12 Payments page DOM: `"Presentation application fee"` filter option and generalised
 *     `"Paid after ..."` badge on `receivedAfter` rows.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RoleProvider } from "@/lib/role";
import { getQueryFn } from "@/lib/queryClient";
import AdminFeesConsolidated from "@/pages/admin/AdminFeesConsolidated";
import AdminPayments from "@/pages/admin/Payments";
import { PricingClarityPanel } from "@/components/admin/PricingClarityPanel";

const toastMock = vi.hoisted(() => vi.fn());
const apiRequestMock = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }) }));
vi.mock("wouter", async () => ({
  ...(await vi.importActual<Record<string, unknown>>("wouter")),
  useLocation: () => ["/admin/fees", vi.fn()],
  useRoute: () => [false, {}],
}));
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: (...args: unknown[]) => apiRequestMock(...args),
  };
});

const SEEDED_FIXTURE = Object.freeze({
  applicationFeeMinor: 34_000,
  applicationFeeMajor: "340.00",
  administrativeFeeMinor: 44_000,
  administrativeFeeMajor: "440.00",
  preCutoverAdministrativeMinor: 84_000,
  preCutoverAdministrativeMajor: "840.00",
  preCutoverDollarLabel: "USD 840.00",
});

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function mountWithFetch(
  ui: ReactNode,
  responder: (method: string, url: string, body?: unknown) => unknown,
) {
  const calls: Array<{ method: string; url: string; body?: unknown }> = [];

  const handleCall = async (method: string, url: string, body?: unknown) => {
    calls.push({ method, url, body });
    return jsonResponse(responder(method, url, body));
  };

  apiRequestMock.mockImplementation((method: unknown, url: unknown, body?: unknown) =>
    handleCall(String(method || "GET").toUpperCase(), String(url), body),
  );

  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method || "GET").toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    return handleCall(method, url, body);
  });

  const qc = new QueryClient({
    defaultOptions: {
      queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false },
      mutations: { retry: false },
    },
  });

  render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>{ui}</TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );

  return { calls };
}

beforeEach(() => {
  cleanup();
  toastMock.mockReset();
  apiRequestMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("A-WP-12, P-5, A-WP-4 DOM: Application Fee tab two editors, confirm button, and expiry setting", () => {
  it("renders Not set on a zero application fee, major/minor figures + confirm banner on unconfirmed administrative fee, and 14-day expiry window", async () => {
    const { calls } = mountWithFetch(
      <AdminFeesConsolidated initialTab="application-fee" />,
      (_method, url) => {
        if (url.endsWith("/api/admin/platform-fees")) {
          return {
            ok: true,
            fees: [
              {
                key: "collective_presentation_application_fee",
                amountMinor: 0,
                currency: "USD",
                updatedAt: "2026-11-19T00:00:00.000Z",
                updatedByUserId: "installer:v26.92.0",
                billingPeriod: null,
              },
              {
                key: "collective_application_fee",
                amountMinor: SEEDED_FIXTURE.preCutoverAdministrativeMinor,
                currency: "USD",
                updatedAt: "2026-11-01T00:00:00.000Z",
                updatedByUserId: "admin@capavate.com",
                billingPeriod: null,
              },
            ],
          };
        }
        if (url.endsWith("/api/admin/collective/application-fee")) {
          return {
            ok: true,
            amountMinor: SEEDED_FIXTURE.preCutoverAdministrativeMinor,
            currency: "USD",
            updatedAt: "2026-11-01T00:00:00.000Z",
            updatedBy: "admin@capavate.com",
            source: "db",
            needsConfirmation: true,
            application: {
              amountMinor: 0,
              currency: "USD",
              updatedAt: "2026-11-19T00:00:00.000Z",
              updatedBy: "installer:v26.92.0",
              source: "db",
              needsConfirmation: false,
            },
            administrative: {
              amountMinor: SEEDED_FIXTURE.preCutoverAdministrativeMinor,
              currency: "USD",
              updatedAt: "2026-11-01T00:00:00.000Z",
              updatedBy: "admin@capavate.com",
              source: "db",
              needsConfirmation: true,
            },
            paymentExpiryDays: 14,
          };
        }
        if (url.endsWith("/api/admin/collective/presentation-fees/settings")) {
          return {
            ok: true,
            applicationPaymentExpiryDays: 14,
            minDays: 1,
            maxDays: 90,
            version: 1,
          };
        }
        if (url.includes("/api/guidance")) {
          return { items: [] };
        }
        return { ok: true };
      },
    );

    const appCard = await screen.findByTestId("card-presentation-application-fee");
    expect(appCard.textContent).toContain(
      "Presentation application fee (charged when the founder applies, non-refundable)",
    );
    await waitFor(() => {
      expect(screen.getByTestId("text-current-presentation-application-fee").textContent).toContain(
        "Not set",
      );
    });
    expect(appCard.textContent).not.toContain("$0.00");
    expect(screen.getByTestId("presentation-application-fee-stored").textContent).toContain(
      "The presentation application fee is not set. Founders cannot submit applications until it is.",
    );

    const adminCard = await screen.findByTestId("card-presentation-administrative-fee");
    expect(adminCard.textContent).toContain(
      "Presentation administrative fee (charged on approval; the company is presented once it is paid or waived)",
    );
    // C8: purpose-specific copy — administrative card never claims the public application screen reads it
    expect(adminCard.textContent).not.toContain("Founders read it from");
    expect(adminCard.textContent).not.toContain("Read by the public application screen");
    expect(adminCard.textContent).not.toContain("application screen");

    // C8: distinct accessible names for the two Amount inputs and two Save buttons
    const accessibleAppInput = screen.getByLabelText(
      "Presentation application fee — Amount (USD)",
    ) as HTMLInputElement;
    const accessibleAdminInput = screen.getByLabelText(
      "Presentation administrative fee — Amount (USD)",
    ) as HTMLInputElement;
    expect(accessibleAppInput).not.toBe(accessibleAdminInput);
    expect(screen.getByRole("button", { name: "Save application fee" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save administrative fee" })).toBeTruthy();

    const adminInput = screen.getByTestId("input-application-fee") as HTMLInputElement;
    expect(adminInput.value).toBe(SEEDED_FIXTURE.preCutoverAdministrativeMajor);
    expect(screen.getByTestId("application-fee-stored").textContent).toContain(
      String(SEEDED_FIXTURE.preCutoverAdministrativeMinor),
    );

    const confirmBanner = screen.getByTestId("banner-confirm-administrative-fee");
    expect(confirmBanner.textContent).toContain(
      "The administrative fee was last set before the two-fee release.",
    );
    const confirmBtn = screen.getByTestId("button-confirm-administrative-fee");
    expect(confirmBtn.textContent).toBe(
      `Confirm ${SEEDED_FIXTURE.preCutoverDollarLabel} as the administrative fee charged on every approval`,
    );

    fireEvent.click(confirmBtn);
    await waitFor(() => {
      const confirmPost = calls.find(
        (c) =>
          c.method === "POST" &&
          c.url.endsWith("/api/admin/collective/application-fee/confirm"),
      );
      expect(confirmPost?.body).toEqual({
        amountMinor: SEEDED_FIXTURE.preCutoverAdministrativeMinor,
        currency: "USD",
      });
    });

    const expiryInput = screen.getByTestId("input-presentation-expiry-days") as HTMLInputElement;
    await waitFor(() => expect(expiryInput.value).toBe("14"));
  });

  it("saves major units as integer minor units for both fee editors and validates the 1..90 expiry window", async () => {
    const { calls } = mountWithFetch(
      <AdminFeesConsolidated initialTab="application-fee" />,
      (_method, url) => {
        if (url.endsWith("/api/admin/platform-fees")) {
          return {
            ok: true,
            fees: [
              {
                key: "collective_presentation_application_fee",
                amountMinor: 0,
                currency: "USD",
                updatedAt: "2026-11-19T00:00:00.000Z",
                updatedByUserId: "installer:v26.92.0",
                billingPeriod: null,
              },
              {
                key: "collective_application_fee",
                amountMinor: SEEDED_FIXTURE.preCutoverAdministrativeMinor,
                currency: "USD",
                updatedAt: "2026-11-01T00:00:00.000Z",
                updatedByUserId: "admin@capavate.com",
                billingPeriod: null,
              },
            ],
          };
        }
        if (url.endsWith("/api/admin/collective/application-fee")) {
          return {
            ok: true,
            amountMinor: SEEDED_FIXTURE.preCutoverAdministrativeMinor,
            currency: "USD",
            updatedAt: "2026-11-01T00:00:00.000Z",
            updatedBy: "admin@capavate.com",
            source: "db",
            needsConfirmation: false,
            application: {
              amountMinor: 0,
              currency: "USD",
              updatedAt: "2026-11-19T00:00:00.000Z",
              updatedBy: "installer:v26.92.0",
              source: "db",
            },
            administrative: {
              amountMinor: SEEDED_FIXTURE.preCutoverAdministrativeMinor,
              currency: "USD",
              updatedAt: "2026-11-01T00:00:00.000Z",
              updatedBy: "admin@capavate.com",
              source: "db",
              needsConfirmation: false,
            },
            paymentExpiryDays: 14,
          };
        }
        if (url.endsWith("/api/admin/collective/presentation-fees/settings")) {
          return {
            ok: true,
            applicationPaymentExpiryDays: 14,
            minDays: 1,
            maxDays: 90,
            version: 2,
          };
        }
        if (url.includes("/api/guidance")) {
          return { items: [] };
        }
        return { ok: true };
      },
    );

    const appInput = await screen.findByTestId("input-presentation-application-fee");
    // Reject zero without issuing PUT
    fireEvent.change(appInput, { target: { value: "0" } });
    fireEvent.click(screen.getByTestId("button-save-presentation-application-fee"));
    expect(
      calls.find(
        (c) =>
          c.method === "PUT" &&
          c.url.endsWith("/api/admin/platform-fees/collective_presentation_application_fee"),
      ),
    ).toBeUndefined();

    // Save major units for application fee -> minor units in PUT body
    fireEvent.change(appInput, { target: { value: SEEDED_FIXTURE.applicationFeeMajor } });
    expect(screen.getByTestId("preview-presentation-application-fee").textContent).toContain(
      `stored ${SEEDED_FIXTURE.applicationFeeMinor} minor units`,
    );
    fireEvent.click(screen.getByTestId("button-save-presentation-application-fee"));
    await waitFor(() => {
      const appPut = calls.find(
        (c) =>
          c.method === "PUT" &&
          c.url.endsWith("/api/admin/platform-fees/collective_presentation_application_fee"),
      );
      expect(appPut?.body).toMatchObject({
        amountMinor: SEEDED_FIXTURE.applicationFeeMinor,
      });
    });

    // Save major units for administrative fee -> minor units in PUT body
    const adminInput = screen.getByTestId("input-application-fee");
    fireEvent.change(adminInput, { target: { value: SEEDED_FIXTURE.administrativeFeeMajor } });
    expect(screen.getByTestId("preview-administrative-fee").textContent).toContain(
      `stored ${SEEDED_FIXTURE.administrativeFeeMinor} minor units`,
    );
    fireEvent.click(screen.getByTestId("button-save-application-fee"));
    await waitFor(() => {
      const adminPut = calls.find(
        (c) =>
          c.method === "PUT" &&
          c.url.endsWith("/api/admin/platform-fees/collective_application_fee"),
      );
      expect(adminPut?.body).toMatchObject({
        amountMinor: SEEDED_FIXTURE.administrativeFeeMinor,
      });
    });

    // Expiry window validation: 0 and 91 rejected client-side, 21 saved with expectedVersion
    const expiryInput = screen.getByTestId("input-presentation-expiry-days");
    for (const invalid of ["0", "91"]) {
      fireEvent.change(expiryInput, { target: { value: invalid } });
      fireEvent.click(screen.getByTestId("button-save-presentation-expiry-days"));
    }
    expect(
      calls.find(
        (c) =>
          c.method === "PUT" &&
          c.url.endsWith("/api/admin/collective/presentation-fees/settings"),
      ),
    ).toBeUndefined();

    fireEvent.change(expiryInput, { target: { value: "21" } });
    fireEvent.click(screen.getByTestId("button-save-presentation-expiry-days"));
    await waitFor(() => {
      const expiryPut = calls.find(
        (c) =>
          c.method === "PUT" &&
          c.url.endsWith("/api/admin/collective/presentation-fees/settings"),
      );
      expect(expiryPut?.body).toEqual({
        applicationPaymentExpiryDays: 21,
        expectedVersion: 2,
      });
    });
  });

  it("C8: renders currency-aware mirrorStatus disagreement when USD and CAD rows carry the same minor integer", async () => {
    mountWithFetch(<AdminFeesConsolidated initialTab="application-fee" />, (_method, url) => {
      if (url.endsWith("/api/admin/platform-fees")) {
        return {
          ok: true,
          fees: [
            {
              key: "collective_presentation_application_fee",
              amountMinor: SEEDED_FIXTURE.applicationFeeMinor,
              currency: "USD",
              updatedAt: "2026-11-19T00:00:00.000Z",
              updatedByUserId: "admin@capavate.com",
              billingPeriod: null,
            },
            {
              key: "collective_application_fee",
              amountMinor: SEEDED_FIXTURE.administrativeFeeMinor,
              currency: "USD",
              updatedAt: "2026-11-19T00:00:00.000Z",
              updatedByUserId: "admin@capavate.com",
              billingPeriod: null,
            },
          ],
        };
      }
      if (url.endsWith("/api/admin/collective/application-fee")) {
        return {
          ok: true,
          amountMinor: SEEDED_FIXTURE.administrativeFeeMinor,
          currency: "CAD",
          updatedAt: "2026-11-19T00:00:00.000Z",
          updatedBy: "admin@capavate.com",
          source: "db",
          needsConfirmation: false,
          application: {
            amountMinor: SEEDED_FIXTURE.applicationFeeMinor,
            currency: "CAD",
            updatedAt: "2026-11-19T00:00:00.000Z",
            updatedBy: "admin@capavate.com",
            source: "db",
            needsConfirmation: false,
            mirrorStatus: {
              agree: false,
              rawEqual: true,
              state: "divergent",
              platformFeeMinor: SEEDED_FIXTURE.applicationFeeMinor,
              platformFeeCurrency: "USD",
              configMinor: SEEDED_FIXTURE.applicationFeeMinor,
              configCurrency: "CAD",
            },
          },
          administrative: {
            amountMinor: SEEDED_FIXTURE.administrativeFeeMinor,
            currency: "CAD",
            updatedAt: "2026-11-19T00:00:00.000Z",
            updatedBy: "admin@capavate.com",
            source: "db",
            needsConfirmation: false,
            mirrorStatus: {
              agree: false,
              rawEqual: true,
              state: "divergent",
              platformFeeMinor: SEEDED_FIXTURE.administrativeFeeMinor,
              platformFeeCurrency: "USD",
              configMinor: SEEDED_FIXTURE.administrativeFeeMinor,
              configCurrency: "CAD",
            },
          },
          paymentExpiryDays: 14,
        };
      }
      if (url.endsWith("/api/admin/collective/presentation-fees/settings")) {
        return { ok: true, applicationPaymentExpiryDays: 14, minDays: 1, maxDays: 90, version: 1 };
      }
      if (url.includes("/api/guidance")) {
        return { items: [] };
      }
      return { ok: true };
    });

    const appAgree = await screen.findByTestId(
      "presentation-application-fee-resolver-store-agreement",
    );
    await waitFor(() => {
      expect(appAgree.textContent).toContain("THE TWO STORES DISAGREE");
    });
    expect(appAgree.textContent).not.toContain("Both stores hold the same figure");

    const adminAgree = await screen.findByTestId("application-fee-store-agreement");
    await waitFor(() => {
      expect(adminAgree.textContent).toContain("THE TWO STORES DISAGREE");
    });
    expect(adminAgree.textContent).not.toContain("Both stores hold the same figure");
  });

  it("C8: renders loading and 500 error states on BOTH presentation fee editors without hiding the application resolver panel", async () => {
    // 1. Loading state on both editors and both resolver panels
    apiRequestMock.mockImplementation(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));

    const loadingQc = new QueryClient({
      defaultOptions: {
        queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false },
        mutations: { retry: false },
      },
    });
    render(
      <QueryClientProvider client={loadingQc}>
        <RoleProvider>
          <TooltipProvider>
            <AdminFeesConsolidated initialTab="application-fee" />
          </TooltipProvider>
        </RoleProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByTestId("loading-presentation-application-fee")).toBeTruthy();
    expect(await screen.findByTestId("loading-presentation-administrative-fee")).toBeTruthy();
    expect(
      (await screen.findByTestId("presentation-application-fee-resolver-source")).textContent,
    ).toContain("Reading the founder-facing resolver");
    expect((await screen.findByTestId("application-fee-resolver-source")).textContent).toContain(
      "Reading the founder-facing resolver",
    );

    cleanup();
    vi.unstubAllGlobals();
    apiRequestMock.mockReset();

    // 2. HTTP 500 error state on both editors and both resolver panels
    const fail500 = async (_method: unknown, url: unknown) => {
      if (String(url).includes("/api/guidance")) {
        return jsonResponse({ items: [] }, 200);
      }
      return jsonResponse({ error: "SERVER_ERROR" }, 500);
    };
    apiRequestMock.mockImplementation(fail500);
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) =>
      fail500(init?.method ?? "GET", typeof input === "string" ? input : input.toString()),
    );

    const errQc = new QueryClient({
      defaultOptions: {
        queries: { queryFn: getQueryFn({ on401: "throw" }), retry: false },
        mutations: { retry: false },
      },
    });
    render(
      <QueryClientProvider client={errQc}>
        <RoleProvider>
          <TooltipProvider>
            <AdminFeesConsolidated initialTab="application-fee" />
          </TooltipProvider>
        </RoleProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("error-presentation-application-fee").textContent).toContain(
        "could not be loaded",
      );
      expect(screen.getByTestId("error-presentation-administrative-fee").textContent).toContain(
        "could not be loaded",
      );
      expect(
        screen.getByTestId("presentation-application-fee-resolver-source").textContent,
      ).toContain("could not be read");
      expect(screen.getByTestId("application-fee-resolver-source").textContent).toContain(
        "could not be read",
      );
    });
  });

  it("C8: explains the confirmation flag and asks for a positive amount instead of offering Confirm when default holds 0", async () => {
    mountWithFetch(<AdminFeesConsolidated initialTab="application-fee" />, (_method, url) => {
      if (url.endsWith("/api/admin/platform-fees")) {
        return {
          ok: true,
          fees: [
            {
              key: "collective_presentation_application_fee",
              amountMinor: SEEDED_FIXTURE.applicationFeeMinor,
              currency: "USD",
              updatedAt: "2026-11-19T00:00:00.000Z",
              updatedByUserId: "admin@capavate.com",
              billingPeriod: null,
            },
            {
              key: "collective_application_fee",
              amountMinor: 0,
              currency: "USD",
              updatedAt: "2026-11-19T00:00:00.000Z",
              updatedByUserId: "installer:v26.92.0",
              billingPeriod: null,
            },
          ],
        };
      }
      if (url.endsWith("/api/admin/collective/application-fee")) {
        return {
          ok: true,
          amountMinor: 0,
          currency: "USD",
          updatedAt: "2026-11-19T00:00:00.000Z",
          updatedBy: "installer:v26.92.0",
          source: "db",
          needsConfirmation: true,
          application: {
            amountMinor: SEEDED_FIXTURE.applicationFeeMinor,
            currency: "USD",
            updatedAt: "2026-11-19T00:00:00.000Z",
            updatedBy: "admin@capavate.com",
            source: "db",
            needsConfirmation: false,
          },
          administrative: {
            amountMinor: 0,
            currency: "USD",
            updatedAt: "2026-11-19T00:00:00.000Z",
            updatedBy: "installer:v26.92.0",
            source: "db",
            needsConfirmation: true,
          },
          paymentExpiryDays: 14,
        };
      }
      if (url.endsWith("/api/admin/collective/presentation-fees/settings")) {
        return { ok: true, applicationPaymentExpiryDays: 14, minDays: 1, maxDays: 90, version: 1 };
      }
      if (url.includes("/api/guidance")) {
        return { items: [] };
      }
      return { ok: true };
    });

    const banner = await screen.findByTestId("banner-confirm-administrative-fee");
    const msg = await screen.findByTestId("text-confirm-administrative-fee-requires-amount");
    expect(banner.textContent).toContain("Zero cannot be confirmed as a price");
    expect(msg.textContent).toContain("Enter a positive amount below");
    expect(screen.queryByTestId("button-confirm-administrative-fee")).toBeNull();
  });
});

describe("P-7 & P-12 DOM: AdminPayments presentation application fee row and receivedAfter badge", () => {
  it("renders a collective_presentation_application_fee row and the generalised Paid after badge", async () => {
    mountWithFetch(<AdminPayments />, (_method, url) => {
      if (url.includes("/api/admin/payments")) {
        return {
          items: [
            {
              id: "pled_late_1",
              intentId: "pi_late_1",
              customerId: "collective:u_founder_1",
              amountCents: SEEDED_FIXTURE.applicationFeeMinor,
              amountMinor: SEEDED_FIXTURE.applicationFeeMinor,
              amountKnown: true,
              currency: "USD",
              currencyAssumed: false,
              state: "succeeded",
              kind: "collective_presentation_application_fee",
              displayKind: "collective_presentation_application_fee",
              displayLabel: "Collective presentation application fee: Meridian Bio",
              waived: false,
              receivedAfter: "withdrawn",
              ts: "2026-11-19T12:00:00.000Z",
            },
          ],
          totals: {
            succeededMinor: SEEDED_FIXTURE.applicationFeeMinor,
            refundedMinor: 0,
            netMinor: SEEDED_FIXTURE.applicationFeeMinor,
            byCurrencyMinor: { USD: SEEDED_FIXTURE.applicationFeeMinor },
            refundedByCurrencyMinor: {},
            netByCurrencyMinor: { USD: SEEDED_FIXTURE.applicationFeeMinor },
            unknownAmountCount: 0,
            assumedCurrencyCount: 0,
            totalRows: 1,
          },
          limit: 50,
          offset: 0,
        };
      }
      if (url.includes("/api/guidance")) {
        return { items: [] };
      }
      return { ok: true };
    });

    const row = await screen.findByTestId("row-payment-pled_late_1");
    expect(row.textContent).toContain("Collective presentation application fee: Meridian Bio");

    const badge = await screen.findByTestId("badge-payment-received-after-pled_late_1");
    expect(badge.textContent).toContain("Paid after withdrawal.");
    expect(badge.textContent).toContain("The listing did not change.");
  });
});

describe("C6 DOM: PricingClarityPanel presentation fee states vs non-presentation zero", () => {
  it("renders Not set and Confirm price badges without Live or $0.00 on presentation rows while keeping Live on a legitimate zero product", async () => {
    const defaultPeriodOffer = (scopeKey: string) => ({
      scopeKey,
      annualOffered: true,
      monthlyOffered: false,
      source: "platform_default" as const,
      annualAmountMinor: null,
      annualCurrency: null,
      annualDerivation: "unset" as const,
      forbidX12Derivation: true,
      updatedAt: null,
      updatedBy: null,
      notes: null,
      unavailableReason: null,
    });

    mountWithFetch(<PricingClarityPanel />, (_method, url) => {
      if (url.endsWith("/api/admin/price-clarity")) {
        return {
          ok: true,
          report: {
            liveCount: 1,
            retiredCount: 0,
            refusal: null,
            rows: [
              {
                scopeKey: "platform_fee:collective_presentation_application_fee",
                rawKey: "collective_presentation_application_fee",
                product: "Presentation application fee (charged when the founder applies)",
                whatItIs: "Non-refundable fee paid when a founder submits an application.",
                audience: "Founders submitting a company presentation application",
                amountMinor: null,
                currency: "USD",
                intentionalZero: false,
                recordedPeriod: "one_time",
                periodPlain: "One-time, when the founder submits an application",
                stateLabel: "Not set",
                isLive: false,
                stateExplanation: "Not set — zero is not a price.",
                appearsOn: ["Founder Apply to Collective page"],
                editedOn: "Fees & Billing -> Application Fee tab",
                periodOffer: defaultPeriodOffer(
                  "platform_fee:collective_presentation_application_fee",
                ),
                annualGap: null,
              },
              {
                scopeKey: "platform_fee:collective_application_fee",
                rawKey: "collective_application_fee",
                product: "Presentation administrative fee (charged on approval)",
                whatItIs: "One-time administrative fee paid after chapter approval.",
                audience: "Companies approved to present to the Collective",
                amountMinor: SEEDED_FIXTURE.preCutoverAdministrativeMinor,
                currency: "USD",
                intentionalZero: false,
                recordedPeriod: "one_time",
                periodPlain: "One-time, on chapter approval",
                stateLabel: "Confirm price",
                isLive: false,
                stateExplanation: "Confirm price before approvals can charge it.",
                appearsOn: ["Founder Apply to Collective page"],
                editedOn: "Fees & Billing -> Application Fee tab",
                periodOffer: defaultPeriodOffer("platform_fee:collective_application_fee"),
                annualGap: null,
              },
              {
                scopeKey: "platform_fee:consortium.spv_deployment_fee",
                rawKey: "consortium.spv_deployment_fee",
                product: "Consortium SPV deployment fee",
                whatItIs: "Fee charged when deploying an SPV.",
                audience: "Consortium partners",
                amountMinor: 0,
                currency: "USD",
                intentionalZero: true,
                recordedPeriod: "one_time",
                periodPlain: "One-time",
                stateLabel: "Live",
                isLive: true,
                stateExplanation: "Shown and charged on the surfaces listed here.",
                appearsOn: ["Partner SPV deployment flow"],
                editedOn: "Fees & Billing -> Vehicle (SPV) fees",
                periodOffer: defaultPeriodOffer("platform_fee:consortium.spv_deployment_fee"),
                annualGap: null,
              },
            ],
          },
        };
      }
      return { ok: true };
    });

    const appCard = await screen.findByTestId(
      "card-price-clarity-collective_presentation_application_fee",
    );
    expect(appCard.textContent).toContain(
      "Presentation application fee (charged when the founder applies)",
    );
    expect(
      screen.getByTestId("badge-price-state-collective_presentation_application_fee").textContent,
    ).toBe("Not set");
    expect(appCard.textContent).not.toContain("$0.00");

    const adminCard = await screen.findByTestId("card-price-clarity-collective_application_fee");
    expect(adminCard.textContent).toContain(
      "Presentation administrative fee (charged on approval)",
    );
    expect(screen.getByTestId("badge-price-state-collective_application_fee").textContent).toBe(
      "Confirm price",
    );
    expect(adminCard.textContent).toContain("$840.00");
    expect(adminCard.textContent).toContain("awaiting confirmation");

    const spvCard = await screen.findByTestId("card-price-clarity-consortium.spv_deployment_fee");
    expect(screen.getByTestId("badge-price-state-consortium.spv_deployment_fee").textContent).toBe(
      "Live",
    );
    expect(spvCard.textContent).toContain("$0.00");
  });
});
