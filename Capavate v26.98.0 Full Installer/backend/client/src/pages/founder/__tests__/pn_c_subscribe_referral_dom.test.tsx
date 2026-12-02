/**
 * Wave N · Group C · Founder checkout partner referral discount DOM tests (N-10, A-WN-9)
 *
 * Mounts the real FounderSubscribe, PaymentSurface and Settings components with `fetch`
 * stubbed at the HTTP boundary (`api_w2_c_founder_harness`):
 *   - Subscribe quotes `POST /api/billing/plan/quote` with no `discountCode` on load and on
 *     plan change, renders the applied sentence (built-in fallback when draft/missing, approved
 *     guidance record when present, fallback if an unknown slot remains), renders the discounted
 *     net amount, and never leaks or posts a discount code on automatic checkout.
 *   - Ineligible or unbound companies see no applied sentence and full list price.
 *   - Typing a partner-bound code surfaces the server's 400 DISCOUNT_CODE_NOT_ELIGIBLE refusal.
 *   - PaymentSurface and Settings render the applied sentence from `POST /api/billing/plan`
 *     when `partnerReferralDiscount.applied === true` and render nothing when `applied === false`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getQueryFn } from "@/lib/queryClient";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;
if (typeof Element !== "undefined") {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.setPointerCapture ??= () => {};
  proto.releasePointerCapture ??= () => {};
  proto.scrollIntoView ??= () => {};
}

vi.mock("@/lib/entitlement", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/lib/entitlement");
  return {
    ...actual,
    useEntitlement: () => ({
      data: {
        userId: "u_pnc_founder",
        founder: {
          activeCompanyId: "co_w2c_founder",
          companies: [{ companyId: "co_w2c_founder", companyName: "Northstar Robotics" }],
        },
      },
      isLoading: false,
    }),
  };
});

vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => "co_w2c_founder",
  useActiveCompany: () => ({
    isSuccess: true,
    isLoading: false,
    data: {
      activeCompanyId: "co_w2c_founder",
      company: {
        id: "co_w2c_founder",
        companyId: "co_w2c_founder",
        name: "Northstar Robotics",
        companyName: "Northstar Robotics",
        billing: { plan: "Founder Free" },
      },
    },
  }),
}));

vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  return {
    ...actual,
    useLocation: () => [window.location.pathname, vi.fn()],
    Link: ({ children, ...rest }: { children?: unknown }) => <a {...(rest as object)}>{children as never}</a>,
    Redirect: () => null,
  };
});

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => {} }), toast: () => {} }));

import FounderSubscribe from "../Subscribe";
import Settings from "../Settings";
import { PaymentSurface } from "@/components/PaymentSurface";
import { RoleProvider } from "@/lib/role";
import { formatMinor } from "@/lib/currency";
import {
  COMPANY,
  NOT_FOUND,
  installFetch,
  json,
  mount,
  resetServer,
  server,
  settle,
  type Answer,
} from "./api_w2_c_founder_harness";

const PARTNER_ALPHA = "Horizon Accelerator";
const PARTNER_BETA = "Summit Venture Hub";

const TIER_GROWTH = {
  id: "tier_growth_cad",
  slug: "founder_growth_cad",
  name: "Founder Growth",
  annualPriceCents: 96000,
  offeredCadences: ["annual"],
  currency: "CAD",
  status: "live",
  billingCycle: "annual",
  features: [],
  description: "Annual founder workspace",
};

const TIER_SCALE = {
  id: "tier_scale_cad",
  slug: "founder_scale_cad",
  name: "Founder Scale",
  annualPriceCents: 144000,
  offeredCadences: ["annual"],
  currency: "CAD",
  status: "live",
  billingCycle: "annual",
  features: [],
  description: "Expanded annual founder workspace",
};

interface RecordedJsonRequest {
  url: string;
  method: string;
  body: Record<string, unknown> | null;
}

function parseBody(init?: RequestInit): Record<string, unknown> | null {
  if (!init?.body || typeof init.body !== "string") return null;
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return null;
  }
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, "", "/founder/subscribe");
  resetServer();
  installFetch();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState({}, "", "/");
});

describe("Group C · FounderSubscribe partner referral discount (N-10, A-WN-9)", () => {
  it("quotes with no code on load and plan change, renders built-in fallback with discounted net amount, and omits discountCode on checkout", async () => {
    const quoteRequests: RecordedJsonRequest[] = [];
    const planRequests: RecordedJsonRequest[] = [];
    const growthDiscountMinor = 19200;
    const scaleDiscountMinor = 28800;

    server.sponsorship = NOT_FOUND;
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH, TIER_SCALE] })],
      [
        "/api/billing/plan/quote",
        (url, init) => {
          const body = parseBody(init);
          quoteRequests.push({ url, method: init?.method ?? "POST", body });
          const tierId = String(body?.tierId ?? TIER_GROWTH.id);
          const grossMinor =
            tierId === TIER_SCALE.id ? TIER_SCALE.annualPriceCents : TIER_GROWTH.annualPriceCents;
          const discountMinor = tierId === TIER_SCALE.id ? scaleDiscountMinor : growthDiscountMinor;
          return json(200, {
            ok: true,
            tierId,
            billingCycle: "annual",
            currency: TIER_GROWTH.currency,
            grossMinor,
            discountMinor,
            netMinor: grossMinor - discountMinor,
            code: null,
            kind: "percent",
            trialDays: null,
            partnerReferralDiscount: {
              applied: true,
              partnerName: PARTNER_ALPHA,
              discountMinor,
            },
          });
        },
      ],
      [
        "/api/billing/plan",
        (url, init) => {
          const body = parseBody(init);
          planRequests.push({ url, method: init?.method ?? "POST", body });
          return json(200, {
            ok: true,
            currency: TIER_GROWTH.currency,
            partnerReferralDiscount: {
              applied: true,
              partnerName: PARTNER_ALPHA,
              discountMinor: scaleDiscountMinor,
            },
          });
        },
      ],
    ];

    mount(<FounderSubscribe />);

    // Initial load quotes the first tier with NO discountCode
    const notice = await screen.findByTestId("partner-referral-applied-notice");
    const expectedGrowthAmount = formatMinor(growthDiscountMinor, TIER_GROWTH.currency, { locale: "en-US" });
    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.textContent).toBe(
      `Your ${PARTNER_ALPHA} referral discount of ${expectedGrowthAmount} has been applied to your first year. Renewal is at the full price.`,
    );

    const expectedGrowthNet = formatMinor(
      TIER_GROWTH.annualPriceCents - growthDiscountMinor,
      TIER_GROWTH.currency,
      { locale: "en-US" },
    );
    expect(screen.getByTestId("summary-charged-today").textContent).toBe(expectedGrowthNet);
    expect(quoteRequests).toHaveLength(1);
    expect(quoteRequests[0]?.body).toEqual({
      tierId: TIER_GROWTH.id,
      companyId: COMPANY,
      billingCycle: "annual",
    });
    expect(Object.prototype.hasOwnProperty.call(quoteRequests[0]?.body ?? {}, "discountCode")).toBe(false);
    expect(screen.queryByTestId("text-discount-applied")).toBeNull();

    // Switching to the second tier re-quotes with NO discountCode and updates the discounted amount
    fireEvent.click(screen.getByTestId(`plan-card-${TIER_SCALE.slug}`));
    const expectedScaleAmount = formatMinor(scaleDiscountMinor, TIER_SCALE.currency, { locale: "en-US" });
    await waitFor(() => {
      expect(screen.getByTestId("partner-referral-applied-notice").textContent).toBe(
        `Your ${PARTNER_ALPHA} referral discount of ${expectedScaleAmount} has been applied to your first year. Renewal is at the full price.`,
      );
    });
    const expectedScaleNet = formatMinor(
      TIER_SCALE.annualPriceCents - scaleDiscountMinor,
      TIER_SCALE.currency,
      { locale: "en-US" },
    );
    expect(screen.getByTestId("summary-charged-today").textContent).toBe(expectedScaleNet);
    expect(quoteRequests).toHaveLength(2);
    expect(quoteRequests[1]?.body).toEqual({
      tierId: TIER_SCALE.id,
      companyId: COMPANY,
      billingCycle: "annual",
    });

    // Submitting checkout sends NO discountCode
    fireEvent.click(screen.getByTestId("checkbox-legal-consent"));
    const subscribeBtn = screen.getByTestId("button-subscribe");
    await waitFor(() => expect((subscribeBtn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(subscribeBtn);

    await waitFor(() => expect(planRequests).toHaveLength(1));
    expect(planRequests[0]?.body).toMatchObject({
      tierId: TIER_SCALE.id,
      companyId: COMPANY,
      billingCycle: "annual",
    });
    expect(Object.prototype.hasOwnProperty.call(planRequests[0]?.body ?? {}, "discountCode")).toBe(false);
  });

  it("renders approved guidance wording when published, and falls back if an unknown slot remains", async () => {
    const discountMinor = 15000;
    const formattedAmount = formatMinor(discountMinor, TIER_GROWTH.currency, { locale: "en-US" });

    const setupQuoteRoute = (): Answer =>
      json(200, {
        ok: true,
        tierId: TIER_GROWTH.id,
        billingCycle: "annual",
        currency: TIER_GROWTH.currency,
        grossMinor: TIER_GROWTH.annualPriceCents,
        discountMinor,
        netMinor: TIER_GROWTH.annualPriceCents - discountMinor,
        code: null,
        kind: "flat_minor",
        trialDays: null,
        partnerReferralDiscount: {
          applied: true,
          partnerName: PARTNER_BETA,
          discountMinor,
        },
      });

    // Case A: approved guidance record with valid {partnerName} and {amount} slots
    server.records["partner_intake.checkout.partner_referral_applied"] = {
      title: null,
      body: "{partnerName} reduced your first-year membership by {amount}. Standard renewal applies.",
    };
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH] })],
      ["/api/billing/plan/quote", () => setupQuoteRoute()],
    ];

    mount(<FounderSubscribe />);
    const noticeApproved = await screen.findByTestId("partner-referral-applied-notice");
    await waitFor(() => {
      expect(noticeApproved.textContent).toBe(
        `${PARTNER_BETA} reduced your first-year membership by ${formattedAmount}. Standard renewal applies.`,
      );
    });
    cleanup();

    // Case B: approved guidance record with an unknown placeholder -> falls back to built-in wording
    resetServer();
    installFetch();
    server.records["partner_intake.checkout.partner_referral_applied"] = {
      title: null,
      body: "{partnerName} applied {amount} via {unknownPlaceholder}.",
    };
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH] })],
      ["/api/billing/plan/quote", () => setupQuoteRoute()],
    ];

    mount(<FounderSubscribe />);
    const noticeFallback = await screen.findByTestId("partner-referral-applied-notice");
    await settle();
    expect(noticeFallback.textContent).toBe(
      `Your ${PARTNER_BETA} referral discount of ${formattedAmount} has been applied to your first year. Renewal is at the full price.`,
    );
  });

  it("shows no applied sentence and full list price for ineligible or unbound companies, and surfaces 400 DISCOUNT_CODE_NOT_ELIGIBLE when a bound code is typed", async () => {
    const refusalMessage = "This discount code is not available for this company.";
    server.sponsorship = NOT_FOUND;
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH] })],
      [
        "/api/company-referrals/quote",
        () =>
          json(200, {
            enrolled: false,
            grossMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: 0,
            netMinor: TIER_GROWTH.annualPriceCents,
            currency: TIER_GROWTH.currency,
          }),
      ],
      [
        "/api/billing/plan/quote",
        (_url, init) => {
          const body = parseBody(init);
          if (typeof body?.discountCode === "string" && body.discountCode.length > 0) {
            return json(400, {
              ok: false,
              error: "DISCOUNT_CODE_NOT_ELIGIBLE",
              message: refusalMessage,
            });
          }
          return json(200, {
            ok: true,
            tierId: TIER_GROWTH.id,
            billingCycle: "annual",
            currency: TIER_GROWTH.currency,
            grossMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: 0,
            netMinor: TIER_GROWTH.annualPriceCents,
            code: null,
            kind: null,
            trialDays: null,
            partnerReferralDiscount: {
              applied: false,
              reason: "PRIOR_DIRECT_YEAR",
            },
          });
        },
      ],
    ];

    mount(<FounderSubscribe />);
    await screen.findByTestId("button-subscribe");
    await settle();

    expect(screen.queryByTestId("partner-referral-applied-notice")).toBeNull();
    expect(screen.getByTestId("summary-charged-today").textContent).toBe(
      formatMinor(TIER_GROWTH.annualPriceCents, TIER_GROWTH.currency, { locale: "en-US" }),
    );

    // Typing a partner-bound code surfaces the server's refusal
    fireEvent.change(screen.getByTestId("input-discount-code"), {
      target: { value: "PARTNERBOUND" },
    });
    fireEvent.click(screen.getByTestId("button-apply-discount"));

    const errorLine = await screen.findByTestId("text-discount-error");
    expect(errorLine.textContent).toContain(refusalMessage);
    expect(screen.queryByTestId("partner-referral-applied-notice")).toBeNull();
  });

  it("keeps one confirmed selection across draft input, failed Apply, succeeded Apply, and cleared input (A-10)", async () => {
    const autoDiscountMinor = 19200;
    const typedDiscountMinor = 48000;
    const invalidRefusal = "That discount code was not recognised.";
    const planRequests: RecordedJsonRequest[] = [];

    server.sponsorship = NOT_FOUND;
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH] })],
      [
        "/api/company-referrals/quote",
        () =>
          json(200, {
            enrolled: false,
            grossMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: 0,
            netMinor: TIER_GROWTH.annualPriceCents,
            currency: TIER_GROWTH.currency,
          }),
      ],
      [
        "/api/billing/plan/quote",
        (_url, init) => {
          const body = parseBody(init);
          const typedCode = typeof body?.discountCode === "string" ? body.discountCode : "";
          if (typedCode === "BADCODE") {
            return json(400, {
              ok: false,
              error: "DISCOUNT_CODE_INVALID",
              message: invalidRefusal,
            });
          }
          if (typedCode === "PUBLIC50") {
            return json(200, {
              ok: true,
              tierId: TIER_GROWTH.id,
              billingCycle: "annual",
              currency: TIER_GROWTH.currency,
              grossMinor: TIER_GROWTH.annualPriceCents,
              discountMinor: typedDiscountMinor,
              netMinor: TIER_GROWTH.annualPriceCents - typedDiscountMinor,
              code: "PUBLIC50",
              kind: "percent",
              trialDays: null,
              partnerReferralDiscount: { applied: false, reason: "TYPED_CODE_SELECTED" },
            });
          }
          return json(200, {
            ok: true,
            tierId: TIER_GROWTH.id,
            billingCycle: "annual",
            currency: TIER_GROWTH.currency,
            grossMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: autoDiscountMinor,
            netMinor: TIER_GROWTH.annualPriceCents - autoDiscountMinor,
            code: null,
            kind: "percent",
            trialDays: null,
            partnerReferralDiscount: {
              applied: true,
              partnerName: PARTNER_ALPHA,
              discountMinor: autoDiscountMinor,
            },
          });
        },
      ],
      [
        "/api/billing/plan",
        (url, init) => {
          const body = parseBody(init);
          planRequests.push({ url, method: init?.method ?? "POST", body });
          const sentCode = typeof body?.discountCode === "string" ? body.discountCode : null;
          return json(200, {
            ok: true,
            currency: TIER_GROWTH.currency,
            paymentPendingReconciliation: true,
            message: "Awaiting confirmation",
            partnerReferralDiscount: sentCode
              ? { applied: false, reason: "TYPED_CODE_SELECTED" }
              : {
                  applied: true,
                  partnerName: PARTNER_ALPHA,
                  discountMinor: autoDiscountMinor,
                },
          });
        },
      ],
    ];

    mount(<FounderSubscribe />);

    const expectedAutoNet = formatMinor(
      TIER_GROWTH.annualPriceCents - autoDiscountMinor,
      TIER_GROWTH.currency,
      { locale: "en-US" },
    );
    const expectedTypedNet = formatMinor(
      TIER_GROWTH.annualPriceCents - typedDiscountMinor,
      TIER_GROWTH.currency,
      { locale: "en-US" },
    );

    await screen.findByTestId("partner-referral-applied-notice");
    expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
    expect(screen.getByTestId("summary-charged-today").textContent).toBe(expectedAutoNet);

    // 1. Draft input without clicking Apply keeps the confirmed automatic quote, sentence, and request
    fireEvent.change(screen.getByTestId("input-discount-code"), {
      target: { value: "DRAFTCODE" },
    });
    expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
    expect(screen.getByTestId("summary-charged-today").textContent).toBe(expectedAutoNet);
    expect(screen.getByTestId("partner-referral-applied-notice").textContent).toContain(PARTNER_ALPHA);
    expect(screen.getByTestId("summary-discount-line").textContent).toContain(
      `${PARTNER_ALPHA} referral discount`,
    );

    fireEvent.click(screen.getByTestId("checkbox-legal-consent"));
    const subscribeBtn = screen.getByTestId("button-subscribe") as HTMLButtonElement;
    await waitFor(() => expect(subscribeBtn.disabled).toBe(false));
    fireEvent.click(subscribeBtn);
    await waitFor(() => expect(planRequests).toHaveLength(1));
    expect(Object.prototype.hasOwnProperty.call(planRequests[0]?.body ?? {}, "discountCode")).toBe(false);

    // 2. Failed Apply surfaces the refusal while keeping the confirmed automatic quote, sentence, and request
    fireEvent.change(screen.getByTestId("input-discount-code"), {
      target: { value: "BADCODE" },
    });
    fireEvent.click(screen.getByTestId("button-apply-discount"));
    const errAlert = await screen.findByTestId("text-discount-error");
    expect(errAlert.textContent).toContain(invalidRefusal);
    expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
    expect(screen.getByTestId("summary-charged-today").textContent).toBe(expectedAutoNet);
    expect(screen.getByTestId("partner-referral-applied-notice").textContent).toContain(PARTNER_ALPHA);

    fireEvent.click(subscribeBtn);
    await waitFor(() => expect(planRequests).toHaveLength(2));
    expect(Object.prototype.hasOwnProperty.call(planRequests[1]?.body ?? {}, "discountCode")).toBe(false);

    // 3. Succeeded Apply switches amount, discount line, notice, and checkout request to the typed code
    fireEvent.change(screen.getByTestId("input-discount-code"), {
      target: { value: "PUBLIC50" },
    });
    fireEvent.click(screen.getByTestId("button-apply-discount"));
    await screen.findByTestId("text-discount-applied");
    expect(screen.getByTestId("summary-charged-today").textContent).toBe(expectedTypedNet);
    expect(screen.getByTestId("summary-discount-line").textContent).toContain("Discount (PUBLIC50)");
    expect(screen.queryByTestId("partner-referral-applied-notice")).toBeNull();

    fireEvent.click(subscribeBtn);
    await waitFor(() => expect(planRequests).toHaveLength(3));
    expect(planRequests[2]?.body?.discountCode).toBe("PUBLIC50");

    // 4. Clearing the input drops the typed code and restores the confirmed automatic quote
    fireEvent.change(screen.getByTestId("input-discount-code"), {
      target: { value: "" },
    });
    expect(screen.queryByTestId("text-discount-applied")).toBeNull();
    expect(screen.getByTestId("summary-charged-today").textContent).toBe(expectedAutoNet);
    expect(screen.getByTestId("partner-referral-applied-notice").textContent).toContain(PARTNER_ALPHA);
  });

  it("does not label an unverified figure as Charged today while the automatic quote is delayed or failed (A-10)", async () => {
    const autoDiscountMinor = 19200;
    let resolveAutoQuote!: (res: Response) => void;

    // Part A: delayed automatic no-code quote while company-referrals quote resolves immediately
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        const respondJson = (status: number, body: unknown) =>
          new Response(JSON.stringify(body), {
            status,
            headers: { "Content-Type": "application/json" },
          });
        if (url.includes("/sponsorship-notice")) {
          return respondJson(404, { ok: false, error: "NOT_FOUND" });
        }
        if (url.includes("/api/guidance")) {
          return respondJson(200, { ok: true, records: {}, missing: [] });
        }
        if (url.includes("/api/founder/subscription")) {
          return respondJson(404, { ok: false, error: "NOT_FOUND" });
        }
        if (url.includes("/api/billing/tiers")) {
          return respondJson(200, { ok: true, tiers: [TIER_GROWTH] });
        }
        if (url.includes("/api/company-referrals/quote")) {
          return respondJson(200, {
            enrolled: false,
            grossMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: 0,
            netMinor: TIER_GROWTH.annualPriceCents,
            currency: TIER_GROWTH.currency,
          });
        }
        if (url.includes("/api/billing/plan/quote")) {
          return new Promise<Response>((resolve) => {
            resolveAutoQuote = resolve;
          });
        }
        return respondJson(200, {});
      }),
    );

    mount(<FounderSubscribe />);
    const subscribeBtn = (await screen.findByTestId("button-subscribe")) as HTMLButtonElement;
    fireEvent.click(screen.getByTestId("checkbox-legal-consent"));
    await settle();

    // While POST /api/billing/plan/quote is still pending, do NOT label list price as "Charged today"
    expect(screen.getByTestId("summary-total-label").textContent).not.toBe("Charged today");
    expect(screen.getByTestId("summary-charged-today").textContent).toBe("Checking price…");
    expect(subscribeBtn.disabled).toBe(true);

    // Resolve the delayed automatic quote
    resolveAutoQuote(
      new Response(
        JSON.stringify({
          ok: true,
          tierId: TIER_GROWTH.id,
          billingCycle: "annual",
          currency: TIER_GROWTH.currency,
          grossMinor: TIER_GROWTH.annualPriceCents,
          discountMinor: autoDiscountMinor,
          netMinor: TIER_GROWTH.annualPriceCents - autoDiscountMinor,
          code: null,
          kind: "percent",
          trialDays: null,
          partnerReferralDiscount: {
            applied: true,
            partnerName: PARTNER_ALPHA,
            discountMinor: autoDiscountMinor,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const expectedAutoNet = formatMinor(
      TIER_GROWTH.annualPriceCents - autoDiscountMinor,
      TIER_GROWTH.currency,
      { locale: "en-US" },
    );
    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(expectedAutoNet);
      expect(subscribeBtn.disabled).toBe(false);
    });
    expect(screen.getByTestId("partner-referral-applied-notice").textContent).toContain(PARTNER_ALPHA);
    cleanup();

    // Part B: failed automatic no-code quote does not label list price as "Charged today"
    resetServer();
    installFetch();
    server.sponsorship = NOT_FOUND;
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH] })],
      [
        "/api/company-referrals/quote",
        () =>
          json(200, {
            enrolled: false,
            grossMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: 0,
            netMinor: TIER_GROWTH.annualPriceCents,
            currency: TIER_GROWTH.currency,
          }),
      ],
      ["/api/billing/plan/quote", () => json(503, { ok: false, error: "QUOTE_UNAVAILABLE" })],
    ];

    mount(<FounderSubscribe />);
    await screen.findByTestId("button-subscribe");
    await settle();

    expect(screen.getByTestId("summary-total-label").textContent).toBe("Price");
    expect(screen.getByTestId("summary-total-label").textContent).not.toBe("Charged today");
    expect(screen.getByTestId("summary-charged-today").textContent).toBe(
      "Cannot confirm the amount now",
    );
  });

  it("renders a single payable amount figure whether a typed discount code beats company referral or company referral wins (D-4, A-10)", async () => {
    const referralDiscountMinor = 10_000;
    const referralNetMinor = TIER_GROWTH.annualPriceCents - referralDiscountMinor;
    const cheaperTypedDiscountMinor = 30_000;
    const cheaperTypedNetMinor = TIER_GROWTH.annualPriceCents - cheaperTypedDiscountMinor;

    // --- Sub-case A: typed discount code is cheaper than company referral -> exactly one payable figure ---
    server.sponsorship = NOT_FOUND;
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH] })],
      [
        "/api/company-referrals/quote",
        () =>
          json(200, {
            enrolled: true,
            eligible: true,
            canResume: false,
            checkoutBlocked: false,
            grossMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: referralDiscountMinor,
            netMinor: referralNetMinor,
            currency: TIER_GROWTH.currency,
          }),
      ],
      [
        "/api/billing/plan/quote",
        (_url, init) => {
          const parsed = JSON.parse(String(init?.body ?? "{}"));
          if (parsed.discountCode === "SAVE300") {
            return json(200, {
              ok: true,
              tierId: TIER_GROWTH.id,
              billingCycle: "annual",
              code: "SAVE300",
              kind: "flat_minor",
              listMinor: TIER_GROWTH.annualPriceCents,
              discountMinor: cheaperTypedDiscountMinor,
              netMinor: cheaperTypedNetMinor,
              currency: TIER_GROWTH.currency,
              trialDays: null,
              selectedOffer: "discount",
              offerExplanation:
                "Your discount code is the best single offer. Your partner referral credit remains available for another eligible purchase.",
              partnerReferralDiscount: { applied: false, reason: "TYPED_CODE_SUPPLIED" },
            });
          }
          if (parsed.discountCode === "SAVE50") {
            return json(200, {
              ok: true,
              tierId: TIER_GROWTH.id,
              billingCycle: "annual",
              code: null,
              kind: null,
              listMinor: TIER_GROWTH.annualPriceCents,
              discountMinor: referralDiscountMinor,
              netMinor: referralNetMinor,
              currency: TIER_GROWTH.currency,
              trialDays: null,
              selectedOffer: "referral",
              offerExplanation: "Your partner referral is the best single offer. The discount code is not used.",
              partnerReferralDiscount: { applied: false, reason: "TYPED_CODE_SUPPLIED" },
            });
          }
          return json(200, {
            ok: true,
            tierId: TIER_GROWTH.id,
            billingCycle: "annual",
            code: null,
            kind: null,
            listMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: referralDiscountMinor,
            netMinor: referralNetMinor,
            currency: TIER_GROWTH.currency,
            trialDays: null,
            selectedOffer: "referral",
            offerExplanation: "Your partner referral discount is applied to this purchase.",
            partnerReferralDiscount: { applied: false, reason: "NOT_ATTRIBUTED" },
          });
        },
      ],
    ];

    mount(<FounderSubscribe />);
    await screen.findByTestId("button-subscribe");
    await settle();

    // Before typing a code, company referral wins -> exactly one payable amount figure (summary-charged-today), no second "Amount due:" in the referral notice.
    const formattedRefNet = formatMinor(referralNetMinor, TIER_GROWTH.currency, { locale: "en-US" });
    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedRefNet);
    });
    expect(screen.getByTestId("company-referral-quote").textContent).toContain("Company referral discount:");
    expect(screen.getByTestId("company-referral-quote").textContent).not.toContain("Amount due:");
    expect(document.body.textContent).not.toContain("Amount due:");
    expect(screen.getByTestId("summary-discount-line").textContent).toContain("Company referral discount");

    // Founder enters cheaper typed code SAVE300 -> referral notice disappears completely, only summary-charged-today shows the winning figure.
    fireEvent.change(screen.getByTestId("input-discount-code"), { target: { value: "SAVE300" } });
    fireEvent.click(screen.getByTestId("button-apply-discount"));

    const formattedCheaperNet = formatMinor(cheaperTypedNetMinor, TIER_GROWTH.currency, { locale: "en-US" });
    await waitFor(() => {
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedCheaperNet);
    });
    expect(screen.queryByTestId("company-referral-quote")).toBeNull();
    expect(document.body.textContent).not.toContain("Amount due:");
    expect(document.body.textContent).not.toContain(formattedRefNet);
    expect(screen.getByTestId("summary-discount-line").textContent).toContain("Discount (SAVE300)");

    // --- Sub-case B: founder enters smaller typed code SAVE50 -> company referral wins, one payable figure, discount row says Company referral discount ---
    fireEvent.change(screen.getByTestId("input-discount-code"), { target: { value: "SAVE50" } });
    fireEvent.click(screen.getByTestId("button-apply-discount"));

    await waitFor(() => {
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedRefNet);
      expect(screen.getByTestId("text-discount-applied").textContent).toContain(
        "Your partner referral is the best single offer. The discount code is not used.",
      );
    });
    expect(screen.getByTestId("summary-discount-line").textContent).toContain("Company referral discount");
    expect(screen.getByTestId("summary-discount-line").textContent).not.toContain("SAVE50");
    expect(screen.getByTestId("company-referral-quote").textContent).not.toContain("Amount due:");
    expect(document.body.textContent).not.toContain("Amount due:");
  });

  it("shows cannot confirm the amount now after a failed refetch and never relabels a cached discounted figure (D-5)", async () => {
    const autoDiscountMinor = 20_000;
    const autoNetMinor = TIER_GROWTH.annualPriceCents - autoDiscountMinor;
    let failQuoteRefetch = false;

    server.sponsorship = NOT_FOUND;
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH] })],
      [
        "/api/company-referrals/quote",
        () =>
          json(200, {
            enrolled: false,
            grossMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: 0,
            netMinor: TIER_GROWTH.annualPriceCents,
            currency: TIER_GROWTH.currency,
          }),
      ],
      [
        "/api/billing/plan/quote",
        () =>
          failQuoteRefetch
            ? json(503, { ok: false, error: "QUOTE_UNAVAILABLE" })
            : json(200, {
                ok: true,
                tierId: TIER_GROWTH.id,
                billingCycle: "annual",
                currency: TIER_GROWTH.currency,
                listMinor: TIER_GROWTH.annualPriceCents,
                discountMinor: autoDiscountMinor,
                netMinor: autoNetMinor,
                code: null,
                kind: "flat_minor",
                trialDays: null,
                selectedOffer: "discount",
                partnerReferralDiscount: {
                  applied: true,
                  partnerName: PARTNER_ALPHA,
                  discountMinor: autoDiscountMinor,
                },
              }),
      ],
    ];

    const qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 60_000, queryFn: getQueryFn({ on401: "returnNull" }) },
        mutations: { retry: false },
      },
    });
    render(
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <FounderSubscribe />
        </TooltipProvider>
      </QueryClientProvider>,
    );

    const formattedCachedNet = formatMinor(autoNetMinor, TIER_GROWTH.currency, { locale: "en-US" });
    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedCachedNet);
    });
    expect(screen.getByTestId("partner-referral-applied-notice").textContent).toContain(PARTNER_ALPHA);

    // Flip the quote endpoint to 503 and trigger a refetch while the previous discounted quote stays in React Query's cache.
    failQuoteRefetch = true;
    await qc.refetchQueries({ queryKey: ["/api/billing/plan/quote", "partner-referral-auto"] });
    await settle();

    // Verify React Query still holds the cached discounted quote data, while the UI refuses to relabel it.
    const cachedAfterFailure = qc.getQueryData<{ netMinor?: number }>([
      "/api/billing/plan/quote",
      "partner-referral-auto",
      COMPANY,
      TIER_GROWTH.id,
      "annual",
    ]);
    expect(cachedAfterFailure?.netMinor).toBe(autoNetMinor);

    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Price");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(
        "Cannot confirm the amount now",
      );
    });
    expect(screen.getByTestId("summary-total-label").textContent).not.toContain("List price");
    expect(screen.getByTestId("summary-total-label").textContent).not.toBe("Charged today");
    expect(screen.getByTestId("summary-charged-today").textContent).not.toBe(formattedCachedNet);
    expect(screen.queryByTestId("summary-discount-line")).toBeNull();
    expect(screen.queryByTestId("partner-referral-applied-notice")).toBeNull();
  });

  it("keeps submission disabled when legal consent is ticked during a failed quote and re-enables on a successful refetch (D-4, R-N-37)", async () => {
    const autoDiscountMinor = 18_000;
    const autoNetMinor = TIER_GROWTH.annualPriceCents - autoDiscountMinor;
    const formattedNet = formatMinor(autoNetMinor, TIER_GROWTH.currency, { locale: "en-US" });
    let failAutoQuote = true;
    let failCompanyRefQuote = false;

    server.sponsorship = NOT_FOUND;
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH] })],
      [
        "/api/company-referrals/quote",
        () =>
          failCompanyRefQuote
            ? json(503, { ok: false, error: "REFERRAL_UNAVAILABLE" })
            : json(200, {
                enrolled: false,
                eligible: false,
                grossMinor: TIER_GROWTH.annualPriceCents,
                discountMinor: 0,
                netMinor: TIER_GROWTH.annualPriceCents,
                currency: TIER_GROWTH.currency,
              }),
      ],
      [
        "/api/billing/plan/quote",
        () =>
          failAutoQuote
            ? json(503, { ok: false, error: "QUOTE_UNAVAILABLE" })
            : json(200, {
                ok: true,
                tierId: TIER_GROWTH.id,
                billingCycle: "annual",
                currency: TIER_GROWTH.currency,
                listMinor: TIER_GROWTH.annualPriceCents,
                discountMinor: autoDiscountMinor,
                netMinor: autoNetMinor,
                code: null,
                kind: "flat_minor",
                trialDays: null,
                selectedOffer: "discount",
                partnerReferralDiscount: {
                  applied: true,
                  partnerName: PARTNER_ALPHA,
                  discountMinor: autoDiscountMinor,
                },
              }),
      ],
    ];

    const qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 60_000, queryFn: getQueryFn({ on401: "returnNull" }) },
        mutations: { retry: false },
      },
    });
    render(
      <QueryClientProvider client={qc}>
        <TooltipProvider>
          <FounderSubscribe />
        </TooltipProvider>
      </QueryClientProvider>,
    );

    const subscribeBtn = (await screen.findByTestId("button-subscribe")) as HTMLButtonElement;
    await settle();

    // 1. Initial automatic quote failure + legal consent ticked -> "Cannot confirm the amount now" and button stays disabled.
    fireEvent.click(screen.getByTestId("checkbox-legal-consent"));
    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Price");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(
        "Cannot confirm the amount now",
      );
      expect(subscribeBtn.disabled).toBe(true);
    });

    // 2. Successful refetch of the automatic quote -> confirmed figure shown and button re-enables.
    failAutoQuote = false;
    await qc.refetchQueries({ queryKey: ["/api/billing/plan/quote", "partner-referral-auto"] });
    await settle();

    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedNet);
      expect(subscribeBtn.disabled).toBe(false);
    });

    // 3. Company-referral quote fails on refetch while consent remains ticked -> button disables again until refetch recovers.
    failCompanyRefQuote = true;
    await qc.refetchQueries({ queryKey: ["/api/company-referrals/quote"] });
    await settle();

    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Price");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(
        "Cannot confirm the amount now",
      );
      expect(subscribeBtn.disabled).toBe(true);
    });

    failCompanyRefQuote = false;
    await qc.refetchQueries({ queryKey: ["/api/company-referrals/quote"] });
    await settle();

    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedNet);
      expect(subscribeBtn.disabled).toBe(false);
    });
  });

  it("preserves the typed code alongside selectedOffer referral in POST /api/billing/plan when company referral beats a typed code (D-4, R-N-37)", async () => {
    const referralDiscountMinor = 20_000;
    const referralNetMinor = TIER_GROWTH.annualPriceCents - referralDiscountMinor;
    const formattedRefNet = formatMinor(referralNetMinor, TIER_GROWTH.currency, { locale: "en-US" });
    const termsDigest = "a".repeat(64);
    const planRequests: RecordedJsonRequest[] = [];

    server.sponsorship = NOT_FOUND;
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH] })],
      [
        "/api/company-referrals/quote",
        () =>
          json(200, {
            enrolled: true,
            eligible: true,
            canResume: false,
            checkoutBlocked: false,
            listMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: referralDiscountMinor,
            netMinor: referralNetMinor,
            currency: TIER_GROWTH.currency,
            termsDigest,
          }),
      ],
      [
        "/api/billing/plan/quote",
        (_url, init) => {
          const parsed = JSON.parse(String(init?.body ?? "{}"));
          if (parsed.discountCode === "Save50") {
            return json(200, {
              ok: true,
              tierId: TIER_GROWTH.id,
              billingCycle: "annual",
              code: null,
              kind: null,
              listMinor: TIER_GROWTH.annualPriceCents,
              discountMinor: referralDiscountMinor,
              netMinor: referralNetMinor,
              currency: TIER_GROWTH.currency,
              trialDays: null,
              selectedOffer: "referral",
              offerExplanation:
                "Your partner referral is the best single offer. The discount code is not used.",
              partnerReferralDiscount: { applied: false, reason: "COMPANY_REFERRAL_SELECTED" },
            });
          }
          return json(200, {
            ok: true,
            tierId: TIER_GROWTH.id,
            billingCycle: "annual",
            code: null,
            kind: null,
            listMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: referralDiscountMinor,
            netMinor: referralNetMinor,
            currency: TIER_GROWTH.currency,
            trialDays: null,
            selectedOffer: "referral",
            offerExplanation: "Your partner referral discount is applied to this purchase.",
            partnerReferralDiscount: { applied: false, reason: "COMPANY_REFERRAL_SELECTED" },
          });
        },
      ],
      [
        "/api/billing/plan",
        (url, init) => {
          const body = parseBody(init);
          planRequests.push({ url, method: init?.method ?? "POST", body });
          return json(200, {
            ok: true,
            referralProgram: true,
            paymentPendingReconciliation: true,
            message: "Awaiting confirmation",
            amountMinor: referralNetMinor,
            currency: TIER_GROWTH.currency,
            partnerReferralDiscount: { applied: false, reason: "COMPANY_REFERRAL_SELECTED" },
          });
        },
      ],
    ];

    mount(<FounderSubscribe />);
    const subscribeBtn = (await screen.findByTestId("button-subscribe")) as HTMLButtonElement;
    await settle();

    fireEvent.change(screen.getByTestId("input-discount-code"), { target: { value: "Save50" } });
    fireEvent.click(screen.getByTestId("button-apply-discount"));

    await waitFor(() => {
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedRefNet);
      expect(screen.getByTestId("text-discount-applied").textContent).toContain(
        "Your partner referral is the best single offer. The discount code is not used.",
      );
    });
    expect(screen.getByTestId("summary-discount-line").textContent).toContain(
      "Company referral discount",
    );
    expect(screen.getByTestId("summary-discount-line").textContent).not.toContain("Save50");

    fireEvent.click(screen.getByTestId("checkbox-legal-consent"));
    await waitFor(() => expect(subscribeBtn.disabled).toBe(false));
    fireEvent.click(subscribeBtn);

    await waitFor(() => expect(planRequests).toHaveLength(1));
    expect(planRequests[0]?.body).toMatchObject({
      tierId: TIER_GROWTH.id,
      companyId: COMPANY,
      billingCycle: "annual",
      discountCode: "Save50",
      selectedOffer: "referral",
      quotedNetMinor: referralNetMinor,
      quotedCurrency: TIER_GROWTH.currency,
      referralQuoteDigest: termsDigest,
      referralQuoteAcknowledged: true,
    });
    expect(typeof planRequests[0]?.body?.referralOperationKey).toBe("string");
  });

  it("renders a retry control on Cannot confirm the amount now for automatic-only or typed quote outages, refetches the failed quote, and sends quotedCurrency with quotedNetMinor (D-4, R-N-37)", async () => {
    const autoDiscountMinor = 18_000;
    const autoNetMinor = TIER_GROWTH.annualPriceCents - autoDiscountMinor;
    const formattedAutoNet = formatMinor(autoNetMinor, TIER_GROWTH.currency, { locale: "en-US" });
    const typedDiscountMinor = 25_000;
    const typedNetMinor = TIER_GROWTH.annualPriceCents - typedDiscountMinor;
    const formattedTypedNet = formatMinor(typedNetMinor, TIER_GROWTH.currency, { locale: "en-US" });

    let failAutoQuote = true;
    let failTypedQuote = true;
    let refQuoteCalls = 0;
    let autoQuoteCalls = 0;
    let typedQuoteCalls = 0;
    const planRequests: RecordedJsonRequest[] = [];

    server.sponsorship = NOT_FOUND;
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH] })],
      [
        "/api/company-referrals/quote",
        () => {
          refQuoteCalls += 1;
          return json(200, {
            enrolled: false,
            eligible: false,
            grossMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: 0,
            netMinor: TIER_GROWTH.annualPriceCents,
            currency: TIER_GROWTH.currency,
          });
        },
      ],
      [
        "/api/billing/plan/quote",
        (_url, init) => {
          const parsed = parseBody(init);
          if (typeof parsed?.discountCode === "string" && parsed.discountCode.length > 0) {
            typedQuoteCalls += 1;
            if (failTypedQuote) {
              return json(503, { ok: false, error: "QUOTE_UNAVAILABLE", message: "Quote service temporarily unavailable." });
            }
            return json(200, {
              ok: true,
              tierId: TIER_GROWTH.id,
              billingCycle: "annual",
              currency: TIER_GROWTH.currency,
              listMinor: TIER_GROWTH.annualPriceCents,
              discountMinor: typedDiscountMinor,
              netMinor: typedNetMinor,
              code: "SAVE250",
              kind: "flat_minor",
              trialDays: null,
              selectedOffer: "discount",
              partnerReferralDiscount: { applied: false, reason: "TYPED_CODE_USED" },
            });
          }
          autoQuoteCalls += 1;
          if (failAutoQuote) {
            return json(503, { ok: false, error: "QUOTE_UNAVAILABLE" });
          }
          return json(200, {
            ok: true,
            tierId: TIER_GROWTH.id,
            billingCycle: "annual",
            currency: TIER_GROWTH.currency,
            listMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: autoDiscountMinor,
            netMinor: autoNetMinor,
            code: null,
            kind: "flat_minor",
            trialDays: null,
            selectedOffer: "discount",
            partnerReferralDiscount: {
              applied: true,
              partnerName: PARTNER_ALPHA,
              discountMinor: autoDiscountMinor,
            },
          });
        },
      ],
      [
        "/api/billing/plan",
        (url, init) => {
          const body = parseBody(init);
          planRequests.push({ url, method: init?.method ?? "POST", body });
          return json(200, {
            ok: true,
            currency: TIER_GROWTH.currency,
            paymentPendingReconciliation: true,
            message: "Awaiting confirmation",
            partnerReferralDiscount: {
              applied: !body?.discountCode,
              partnerName: PARTNER_ALPHA,
              discountMinor: autoDiscountMinor,
            },
          });
        },
      ],
    ];

    mount(<FounderSubscribe />);
    const subscribeBtn = (await screen.findByTestId("button-subscribe")) as HTMLButtonElement;
    await settle();

    // 1. Automatic-only failure: referral GET succeeded once, automatic POST failed once -> visible Retry quote button.
    fireEvent.click(screen.getByTestId("checkbox-legal-consent"));
    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Price");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(
        "Cannot confirm the amount now",
      );
      expect(subscribeBtn.disabled).toBe(true);
    });
    expect(refQuoteCalls).toBe(1);
    expect(autoQuoteCalls).toBe(1);
    const retryAutoBtn = screen.getByTestId("button-retry-quote") as HTMLButtonElement;
    expect(retryAutoBtn.textContent).toBe("Retry quote");

    // Clicking Retry quote refetches only the failed automatic quote, restores the confirmed figure, and enables checkout.
    failAutoQuote = false;
    fireEvent.click(retryAutoBtn);
    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedAutoNet);
      expect(subscribeBtn.disabled).toBe(false);
    });
    expect(autoQuoteCalls).toBe(2);
    expect(refQuoteCalls).toBe(1);
    expect(screen.queryByTestId("button-retry-quote")).toBeNull();

    fireEvent.click(subscribeBtn);
    await waitFor(() => expect(planRequests).toHaveLength(1));
    expect(planRequests[0]?.body).toMatchObject({
      tierId: TIER_GROWTH.id,
      companyId: COMPANY,
      billingCycle: "annual",
      selectedOffer: "discount",
      quotedNetMinor: autoNetMinor,
      quotedCurrency: TIER_GROWTH.currency,
    });

    // 2. Typed quote 503 outage: Cannot confirm the amount now + Retry quote retries the typed quote.
    fireEvent.change(screen.getByTestId("input-discount-code"), { target: { value: "SAVE250" } });
    fireEvent.click(screen.getByTestId("button-apply-discount"));
    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Price");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(
        "Cannot confirm the amount now",
      );
      expect(subscribeBtn.disabled).toBe(true);
    });
    expect(typedQuoteCalls).toBe(1);
    const retryTypedBtn = screen.getByTestId("button-retry-quote") as HTMLButtonElement;

    failTypedQuote = false;
    fireEvent.click(retryTypedBtn);
    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedTypedNet);
      expect(subscribeBtn.disabled).toBe(false);
    });
    expect(typedQuoteCalls).toBe(2);
    expect(screen.queryByTestId("button-retry-quote")).toBeNull();

    fireEvent.click(subscribeBtn);
    await waitFor(() => expect(planRequests).toHaveLength(2));
    expect(planRequests[1]?.body).toMatchObject({
      tierId: TIER_GROWTH.id,
      companyId: COMPANY,
      billingCycle: "annual",
      discountCode: "SAVE250",
      selectedOffer: "discount",
      quotedNetMinor: typedNetMinor,
      quotedCurrency: TIER_GROWTH.currency,
    });
  });

  it("keeps Checking price pending while a delayed stale-409 typed re-quote outlasts background refetches, and ignores a late typed response if the founder edits or clears the code field during retry (D-4, R-N-37)", async () => {
    const autoDiscountMinor = 10_000;
    const autoNetMinor = TIER_GROWTH.annualPriceCents - autoDiscountMinor;
    const formattedAutoNet = formatMinor(autoNetMinor, TIER_GROWTH.currency, { locale: "en-US" });

    const publicInitialDiscountMinor = 30_000;
    const publicInitialNetMinor = TIER_GROWTH.annualPriceCents - publicInitialDiscountMinor;
    const formattedPublicInitial = formatMinor(publicInitialNetMinor, TIER_GROWTH.currency, {
      locale: "en-US",
    });

    const publicUpdatedDiscountMinor = 24_000;
    const publicUpdatedNetMinor = TIER_GROWTH.annualPriceCents - publicUpdatedDiscountMinor;

    const save20DiscountMinor = 20_000;
    const save20NetMinor = TIER_GROWTH.annualPriceCents - save20DiscountMinor;
    const formattedSave20Net = formatMinor(save20NetMinor, TIER_GROWTH.currency, {
      locale: "en-US",
    });

    let refQuoteCalls = 0;
    let autoQuoteCalls = 0;
    let holdTypedRequote = false;
    let planShouldStale409 = true;
    const delayedTypedQueue: Array<{
      submittedCode: string;
      resolve: (res: Response) => void;
    }> = [];
    const planRequests: RecordedJsonRequest[] = [];

    server.sponsorship = NOT_FOUND;
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH] })],
      [
        "/api/company-referrals/quote",
        () => {
          refQuoteCalls += 1;
          return json(200, {
            enrolled: false,
            eligible: false,
            grossMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: 0,
            netMinor: TIER_GROWTH.annualPriceCents,
            currency: TIER_GROWTH.currency,
          });
        },
      ],
      [
        "/api/billing/plan/quote",
        (_url, init) => {
          const parsed = parseBody(init);
          const rawCode =
            typeof parsed?.discountCode === "string" ? parsed.discountCode.trim().toUpperCase() : "";
          if (rawCode === "PUBLIC30") {
            return json(200, {
              ok: true,
              tierId: TIER_GROWTH.id,
              billingCycle: "annual",
              currency: TIER_GROWTH.currency,
              listMinor: TIER_GROWTH.annualPriceCents,
              discountMinor: publicInitialDiscountMinor,
              netMinor: publicInitialNetMinor,
              code: "PUBLIC30",
              kind: "flat_minor",
              trialDays: null,
              selectedOffer: "discount",
              partnerReferralDiscount: { applied: false, reason: "TYPED_CODE_USED" },
            });
          }
          if (rawCode === "SAVE20") {
            return json(200, {
              ok: true,
              tierId: TIER_GROWTH.id,
              billingCycle: "annual",
              currency: TIER_GROWTH.currency,
              listMinor: TIER_GROWTH.annualPriceCents,
              discountMinor: save20DiscountMinor,
              netMinor: save20NetMinor,
              code: "SAVE20",
              kind: "flat_minor",
              trialDays: null,
              selectedOffer: "discount",
              partnerReferralDiscount: { applied: false, reason: "TYPED_CODE_USED" },
            });
          }
          autoQuoteCalls += 1;
          return json(200, {
            ok: true,
            tierId: TIER_GROWTH.id,
            billingCycle: "annual",
            currency: TIER_GROWTH.currency,
            listMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: autoDiscountMinor,
            netMinor: autoNetMinor,
            code: null,
            kind: "flat_minor",
            trialDays: null,
            selectedOffer: "discount",
            partnerReferralDiscount: {
              applied: true,
              partnerName: PARTNER_ALPHA,
              discountMinor: autoDiscountMinor,
            },
          });
        },
      ],
      [
        "/api/billing/plan",
        (url, init) => {
          const body = parseBody(init);
          planRequests.push({ url, method: init?.method ?? "POST", body });
          if (planShouldStale409) {
            return json(409, {
              ok: false,
              error: "REFERRAL_QUOTE_STALE",
              message: "The checkout quote changed. Review the current price before continuing.",
            });
          }
          return json(200, {
            ok: true,
            currency: TIER_GROWTH.currency,
            paymentPendingReconciliation: true,
            message: "Awaiting confirmation",
            partnerReferralDiscount: {
              applied: true,
              partnerName: PARTNER_ALPHA,
              discountMinor: autoDiscountMinor,
            },
          });
        },
      ],
    ];

    const baseFetch = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        if (holdTypedRequote && url.includes("/api/billing/plan/quote")) {
          const parsed = parseBody(init);
          const rawCode =
            typeof parsed?.discountCode === "string" ? parsed.discountCode.trim() : "";
          if (rawCode.length > 0) {
            server.calls.push(`${init?.method ?? "POST"} ${url}`);
            return new Promise<Response>((resolve) => {
              delayedTypedQueue.push({ submittedCode: rawCode.toUpperCase(), resolve });
            });
          }
        }
        return baseFetch(input, init);
      }),
    );

    mount(<FounderSubscribe />);
    const subscribeBtn = (await screen.findByTestId("button-subscribe")) as HTMLButtonElement;
    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedAutoNet);
    });
    expect(refQuoteCalls).toBe(1);
    expect(autoQuoteCalls).toBe(1);

    // Apply PUBLIC30, tick legal consent, and submit checkout into a 409 REFERRAL_QUOTE_STALE whose typed re-quote is delayed.
    const discountInputEl = screen.getByTestId("input-discount-code") as HTMLInputElement;
    fireEvent.change(discountInputEl, { target: { value: "PUBLIC30" } });
    fireEvent.click(screen.getByTestId("button-apply-discount"));
    await waitFor(() => {
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedPublicInitial);
      expect(screen.getByTestId("text-discount-applied").textContent).toContain("PUBLIC30");
    });

    fireEvent.click(screen.getByTestId("checkbox-legal-consent"));
    await waitFor(() => expect(subscribeBtn.disabled).toBe(false));

    holdTypedRequote = true;
    fireEvent.click(subscribeBtn);

    // Both background refetches complete immediately while the PUBLIC30 re-quote stays pending.
    await waitFor(() => {
      expect(planRequests).toHaveLength(1);
      expect(refQuoteCalls).toBe(2);
      expect(autoQuoteCalls).toBe(2);
      expect(delayedTypedQueue).toHaveLength(1);
    });
    await settle();

    // Even with both background queries settled, summary stays on Price / Checking price... (no fallback Charged today) and submit stays disabled.
    expect(screen.getByTestId("summary-total-label").textContent).toBe("Price");
    expect(screen.getByTestId("summary-charged-today").textContent).toBe("Checking price…");
    expect(screen.queryByTestId("summary-discount-line")).toBeNull();
    expect(screen.queryByTestId("partner-referral-applied-notice")).toBeNull();
    expect(subscribeBtn.disabled).toBe(true);

    // Sub-case A: Founder edits the field to SAVE20 while the PUBLIC30 retry is still pending, then PUBLIC30 resolves late -> ignored.
    fireEvent.change(discountInputEl, { target: { value: "SAVE20" } });
    expect(discountInputEl.value).toBe("SAVE20");

    const delayedPublic = delayedTypedQueue.shift();
    expect(delayedPublic?.submittedCode).toBe("PUBLIC30");
    delayedPublic?.resolve(
      new Response(
        JSON.stringify({
          ok: true,
          tierId: TIER_GROWTH.id,
          billingCycle: "annual",
          currency: TIER_GROWTH.currency,
          listMinor: TIER_GROWTH.annualPriceCents,
          discountMinor: publicUpdatedDiscountMinor,
          netMinor: publicUpdatedNetMinor,
          code: "PUBLIC30",
          kind: "flat_minor",
          trialDays: null,
          selectedOffer: "discount",
          partnerReferralDiscount: { applied: false, reason: "TYPED_CODE_USED" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    await settle();

    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedAutoNet);
      expect(subscribeBtn.disabled).toBe(false);
    });
    expect(screen.queryByTestId("text-discount-applied")).toBeNull();
    expect(discountInputEl.value).toBe("SAVE20");

    // Sub-case B: Apply SAVE20, trigger a second delayed 409, verify Checking price... while background queries settle, then clear the field before SAVE20 resolves -> ignored.
    holdTypedRequote = false;
    fireEvent.click(screen.getByTestId("button-apply-discount"));
    await waitFor(() => {
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedSave20Net);
      expect(screen.getByTestId("text-discount-applied").textContent).toContain("SAVE20");
    });

    holdTypedRequote = true;
    fireEvent.click(subscribeBtn);
    await waitFor(() => {
      expect(planRequests).toHaveLength(2);
      expect(refQuoteCalls).toBe(3);
      expect(autoQuoteCalls).toBe(3);
      expect(delayedTypedQueue).toHaveLength(1);
    });
    await settle();

    expect(screen.getByTestId("summary-total-label").textContent).toBe("Price");
    expect(screen.getByTestId("summary-charged-today").textContent).toBe("Checking price…");
    expect(subscribeBtn.disabled).toBe(true);

    fireEvent.change(discountInputEl, { target: { value: "" } });
    expect(discountInputEl.value).toBe("");

    const delayedSave20 = delayedTypedQueue.shift();
    expect(delayedSave20?.submittedCode).toBe("SAVE20");
    delayedSave20?.resolve(
      new Response(
        JSON.stringify({
          ok: true,
          tierId: TIER_GROWTH.id,
          billingCycle: "annual",
          currency: TIER_GROWTH.currency,
          listMinor: TIER_GROWTH.annualPriceCents,
          discountMinor: save20DiscountMinor,
          netMinor: save20NetMinor,
          code: "SAVE20",
          kind: "flat_minor",
          trialDays: null,
          selectedOffer: "discount",
          partnerReferralDiscount: { applied: false, reason: "TYPED_CODE_USED" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    await settle();

    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedAutoNet);
      expect(subscribeBtn.disabled).toBe(false);
    });
    expect(screen.queryByTestId("text-discount-applied")).toBeNull();

    planShouldStale409 = false;
    fireEvent.click(subscribeBtn);
    await waitFor(() => expect(planRequests).toHaveLength(3));
    expect(planRequests[2]?.body).toMatchObject({
      tierId: TIER_GROWTH.id,
      companyId: COMPANY,
      billingCycle: "annual",
      selectedOffer: "discount",
      quotedNetMinor: autoNetMinor,
      quotedCurrency: TIER_GROWTH.currency,
    });
    expect(planRequests[2]?.body).not.toHaveProperty("discountCode");
  });

  it("renders Cannot confirm the amount now with Retry quote on a referral-only quote outage, refetches only GET /api/company-referrals/quote, and submits the confirmed referral quote (D-4, R-N-37)", async () => {
    const refDiscountMinor = 32_000;
    const refNetMinor = TIER_GROWTH.annualPriceCents - refDiscountMinor;
    const formattedRefNet = formatMinor(refNetMinor, TIER_GROWTH.currency, { locale: "en-US" });
    const termsDigest = "c".repeat(64);

    let failRefQuote = true;
    let refQuoteCalls = 0;
    let autoQuoteCalls = 0;
    const planRequests: RecordedJsonRequest[] = [];

    server.sponsorship = NOT_FOUND;
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/billing/tiers", () => json(200, { ok: true, tiers: [TIER_GROWTH] })],
      [
        "/api/company-referrals/quote",
        () => {
          refQuoteCalls += 1;
          if (failRefQuote) {
            return json(503, {
              ok: false,
              error: "REFERRAL_UNAVAILABLE",
              message: "Referral quote temporarily unavailable.",
            });
          }
          return json(200, {
            enrolled: true,
            eligible: true,
            listMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: refDiscountMinor,
            netMinor: refNetMinor,
            currency: TIER_GROWTH.currency,
            termsDigest,
          });
        },
      ],
      [
        "/api/billing/plan/quote",
        () => {
          autoQuoteCalls += 1;
          return json(200, {
            ok: true,
            tierId: TIER_GROWTH.id,
            billingCycle: "annual",
            currency: TIER_GROWTH.currency,
            listMinor: TIER_GROWTH.annualPriceCents,
            discountMinor: refDiscountMinor,
            netMinor: refNetMinor,
            code: null,
            kind: null,
            trialDays: null,
            selectedOffer: "referral",
            offerExplanation: "Your partner referral discount applies to this purchase.",
            partnerReferralDiscount: { applied: false, reason: "COMPANY_REFERRAL_SELECTED" },
          });
        },
      ],
      [
        "/api/billing/plan",
        (url, init) => {
          const body = parseBody(init);
          planRequests.push({ url, method: init?.method ?? "POST", body });
          return json(200, {
            ok: true,
            referralProgram: true,
            paymentPendingReconciliation: true,
            message: "Awaiting confirmation",
            amountMinor: refNetMinor,
            currency: TIER_GROWTH.currency,
            partnerReferralDiscount: { applied: false, reason: "COMPANY_REFERRAL_SELECTED" },
          });
        },
      ],
    ];

    mount(<FounderSubscribe />);
    const subscribeBtn = (await screen.findByTestId("button-subscribe")) as HTMLButtonElement;
    await settle();

    fireEvent.click(screen.getByTestId("checkbox-legal-consent"));
    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Price");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(
        "Cannot confirm the amount now",
      );
      expect(subscribeBtn.disabled).toBe(true);
    });
    expect(refQuoteCalls).toBe(1);
    expect(autoQuoteCalls).toBe(1);
    expect(screen.getAllByRole("button", { name: "Retry quote" })).toHaveLength(1);
    const retryBtn = screen.getByTestId("button-retry-quote") as HTMLButtonElement;
    expect(retryBtn.textContent).toBe("Retry quote");

    // Clicking Retry quote refetches only the failed GET /api/company-referrals/quote, confirms the referral price, and enables checkout.
    failRefQuote = false;
    fireEvent.click(retryBtn);
    await waitFor(() => {
      expect(screen.getByTestId("summary-total-label").textContent).toBe("Charged today");
      expect(screen.getByTestId("summary-charged-today").textContent).toBe(formattedRefNet);
      expect(subscribeBtn.disabled).toBe(false);
    });
    expect(refQuoteCalls).toBe(2);
    expect(autoQuoteCalls).toBe(1);
    expect(screen.queryByTestId("button-retry-quote")).toBeNull();
    expect(screen.getByTestId("company-referral-quote")).toBeTruthy();

    fireEvent.click(subscribeBtn);
    await waitFor(() => expect(planRequests).toHaveLength(1));
    expect(planRequests[0]?.body).toMatchObject({
      tierId: TIER_GROWTH.id,
      companyId: COMPANY,
      billingCycle: "annual",
      selectedOffer: "referral",
      quotedNetMinor: refNetMinor,
      quotedCurrency: TIER_GROWTH.currency,
      referralQuoteDigest: termsDigest,
      referralQuoteAcknowledged: true,
    });
    expect(typeof planRequests[0]?.body?.referralOperationKey).toBe("string");
  });
});

describe("Group C · PaymentSurface and Settings checkout applied line (N-10, A-WN-9)", () => {
  it("PaymentSurface renders the applied referral sentence from POST /api/billing/plan when applied is true, and renders nothing when false", async () => {
    const discountMinor = 12000;
    const currency = "USD";
    let shouldApply = true;

    server.other = [
      [
        "/api/billing/plan",
        () =>
          json(200, {
            ok: true,
            currency,
            partnerReferralDiscount: shouldApply
              ? {
                  applied: true,
                  partnerName: PARTNER_ALPHA,
                  discountMinor,
                }
              : {
                  applied: false,
                  reason: "NOT_ATTRIBUTED",
                },
          }),
      ],
    ];

    mount(<PaymentSurface customerId={COMPANY} companyId={COMPANY} tierId="tier_pro_usd" />);
    const btn = await screen.findByTestId("button-continue-to-airwallex");
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(btn);

    const notice = await screen.findByTestId("partner-referral-applied-notice");
    expect(notice.textContent).toBe(
      `Your ${PARTNER_ALPHA} referral discount of ${formatMinor(discountMinor, currency, { locale: "en-US" })} has been applied to your first year. Renewal is at the full price.`,
    );

    // Second submission with applied: false clears the applied line
    shouldApply = false;
    fireEvent.click(btn);
    await waitFor(() => {
      expect(screen.queryByTestId("partner-referral-applied-notice")).toBeNull();
    });
  });

  it("Settings Plan tab renders the applied referral sentence when plan switch checkout returns partnerReferralDiscount.applied === true", async () => {
    const discountMinor = 24000;
    window.history.replaceState({}, "", "/founder/settings?tab=plan");
    server.sponsorship = NOT_FOUND;
    server.other = [
      ["/api/founder/subscription", () => json(404, { ok: false, error: "NOT_FOUND" })],
      ["/api/founder/profile", () => json(200, { profile: { stage: "seed" } })],
      [
        "/api/founder/pricing-tiers",
        () =>
          json(200, [
            {
              id: TIER_GROWTH.id,
              slug: TIER_GROWTH.slug,
              name: TIER_GROWTH.name,
              annualPriceCents: TIER_GROWTH.annualPriceCents,
              offeredCadences: ["annual"],
              currency: TIER_GROWTH.currency,
              status: "live",
              features: [],
            },
          ]),
      ],
      [
        "/api/billing/plan",
        () =>
          json(200, {
            ok: true,
            currency: TIER_GROWTH.currency,
            paymentPendingReconciliation: true,
            message: "Awaiting confirmation",
            partnerReferralDiscount: {
              applied: true,
              partnerName: PARTNER_BETA,
              discountMinor,
            },
          }),
      ],
    ];

    mount(
      <RoleProvider>
        <Settings />
      </RoleProvider>,
    );

    const switchBtn = await screen.findByTestId(`button-switch-${TIER_GROWTH.id}`);
    await waitFor(() => expect((switchBtn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(switchBtn);

    const notices = await screen.findAllByTestId("partner-referral-applied-notice");
    expect(notices.length).toBeGreaterThanOrEqual(1);
    expect(notices[0]?.textContent).toBe(
      `Your ${PARTNER_BETA} referral discount of ${formatMinor(discountMinor, TIER_GROWTH.currency, { locale: "en-US" })} has been applied to your first year. Renewal is at the full price.`,
    );
  });
});
