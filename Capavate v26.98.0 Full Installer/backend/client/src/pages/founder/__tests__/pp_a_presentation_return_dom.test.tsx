/**
 * Wave P (P-8, section 4) — the payment return page for a presentation fee, rendered.
 *
 * The address carries applicationId, purpose and intent_id (or the provider's id on a hosted redirect); the page runs the application-keyed verify and says
 * where the payment stands. Each outcome is pinned by its card tone, title and body:
 *   succeeded → "Payment received" with the application's state sentence
 *   open      → "Payment not confirmed yet" with the payment_unconfirmed sentence and Try again
 *   failed    → "Payment not completed"
 *   409 PRESENTATION_FEE_INTENT_MISMATCH → "Payment not matched" with the intent_mismatch sentence
 *   503 PRESENTATION_FEE_PROVIDER_UNAVAILABLE → "Payment not checked" with the provider_unavailable sentence
 *   an incomplete link → no request; "This payment link is incomplete"
 *   waived    → "Fee waived" with the waived sentence, or the payment_after_waiver sentence when cash arrived after
 *               the waiver; never "Payment received" (post-build fold B5, R-P-42)
 * Post-build fold B6 (R-P-42): the application's company is activated BEFORE the verify when another company is
 * active; when it cannot be activated no verify is sent, the page says so and Try again retries the activation.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/lib/queryClient";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";

let activeCompanyId = "co_ppa";
vi.mock("@/lib/useActiveCompany", async () => {
  const actual = await vi.importActual<typeof import("@/lib/useActiveCompany")>("@/lib/useActiveCompany");
  return {
    ...actual,
    useActiveCompanyId: () => activeCompanyId,
    useActiveCompany: () => ({ data: { activeCompanyId }, isSuccess: true, isError: false, isPending: false }),
  };
});
const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import ApplyToCollectiveReturn from "../ApplyToCollectiveReturn";

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

const SUBMITTED = {
  id: "fca_1", companyId: "co_ppa", pitchDeckFilename: "deck.pdf", status: "submitted", submittedAt: "2026-11-01T10:00:00.000Z",
  feeRegime: "two_fees", fees: { application: null, administrative: null }, publication: null, reopenedAfterClose: false,
};

const SUCCEEDED = async () => jsonResponse({ ok: true, payment: "succeeded", application: SUBMITTED });
let verify: () => Promise<Response> = SUCCEEDED;
let activate: () => Promise<Response> = async () => jsonResponse({ ok: true });
let ownApplications: unknown[] = [SUBMITTED];

beforeEach(() => {
  activeCompanyId = "co_ppa";
  verify = SUCCEEDED;
  activate = async () => jsonResponse({ ok: true });
  ownApplications = [SUBMITTED];
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async (method: string, url: string) => {
    if (url.startsWith("/api/guidance")) return jsonResponse({ ok: true, records: {}, missing: [] });
    if (url.endsWith("/fee/verify")) return verify();
    if (url.endsWith("/activate")) return activate();
    if (method === "GET" && url === "/api/founder/collective/applications") return jsonResponse(ownApplications);
    return jsonResponse({ ok: true });
  });
  window.history.pushState({}, "", "/founder/apply-to-collective/return?applicationId=fca_1&purpose=application&intent_id=int_1");
});
afterEach(() => cleanup());

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>
          <ApplyToCollectiveReturn />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

async function settledTitle(expected: string) {
  await waitFor(() => expect(screen.getByTestId("text-return-title").textContent).toBe(expected));
}

describe("Wave P presentation return page", () => {
  it("succeeded: Payment received with the application's state sentence; the verify is application-keyed", async () => {
    mount();
    await settledTitle("Payment received");
    expect(screen.getByTestId("card-presentation-return").getAttribute("data-tone")).toBe("success");
    expect(screen.getByTestId("text-return-body").textContent).toBe("Your application fee is paid and your application is with the chapter for review.");
    expect(apiRequestMock).toHaveBeenCalledWith("POST", "/api/founder/collective/applications/fca_1/fee/verify", { purpose: "application", intentId: "int_1" });
    expect(screen.queryByTestId("button-check-again")).toBeNull();
  });

  it("open: Payment not confirmed yet, the payment_unconfirmed sentence and Try again, which re-runs the verify", async () => {
    verify = async () => jsonResponse({ ok: true, payment: "open", application: { ...SUBMITTED, status: "payment_pending" } });
    mount();
    await settledTitle("Payment not confirmed yet");
    expect(screen.getByTestId("card-presentation-return").getAttribute("data-tone")).toBe("pending");
    expect(screen.getByTestId("text-return-body").textContent).toBe(
      "Your payment could not be confirmed yet. Do not start another payment; use Try again and the same payment will be picked up.",
    );
    const again = screen.getByTestId("button-check-again");
    expect(again.textContent?.trim()).toBe("Try again");
    const before = apiRequestMock.mock.calls.filter((c) => String(c[1]).endsWith("/fee/verify")).length;
    fireEvent.click(again);
    await waitFor(() => expect(apiRequestMock.mock.calls.filter((c) => String(c[1]).endsWith("/fee/verify")).length).toBe(before + 1));
  });

  it("failed: Payment not completed with the application's state sentence", async () => {
    verify = async () => jsonResponse({ ok: true, payment: "failed", application: { ...SUBMITTED, status: "payment_pending" } });
    mount();
    await settledTitle("Payment not completed");
    expect(screen.getByTestId("card-presentation-return").getAttribute("data-tone")).toBe("problem");
    expect(screen.getByTestId("text-return-body").textContent).toBe("Your application is saved. Pay the application fee to send it for review.");
  });

  it("409 PRESENTATION_FEE_INTENT_MISMATCH: Payment not matched, the intent_mismatch sentence, no Try again", async () => {
    verify = async () => {
      throw new ApiError(409, "mismatch", "PRESENTATION_FEE_INTENT_MISMATCH", { ok: false, error: "PRESENTATION_FEE_INTENT_MISMATCH" });
    };
    mount();
    await settledTitle("Payment not matched");
    expect(screen.getByTestId("text-return-body").textContent).toBe(
      "This payment does not belong to this application. If you paid, the payment will be matched when the bank confirms it.",
    );
    expect(screen.queryByTestId("button-check-again")).toBeNull();
  });

  it("503 PRESENTATION_FEE_PROVIDER_UNAVAILABLE: Payment not checked, the provider_unavailable sentence and Try again", async () => {
    verify = async () => {
      throw new ApiError(503, "unavailable", "PRESENTATION_FEE_PROVIDER_UNAVAILABLE", { ok: false });
    };
    mount();
    await settledTitle("Payment not checked");
    expect(screen.getByTestId("text-return-body").textContent).toBe(
      "The payment provider could not be reached to check this payment. Nothing was changed; try again shortly.",
    );
    expect(screen.getByTestId("button-check-again")).toBeTruthy();
  });

  /* Retitled in release 26.94.0 (A2): the provider's address no longer carries a placeholder; a leftover one is discarded. */
  it("an id named by the address: the provider's id is read when intent_id is absent, and a leftover placeholder is discarded (P-8)", async () => {
    window.history.pushState({}, "", "/founder/apply-to-collective/return?applicationId=fca_1&purpose=administrative&id=int_hosted");
    mount();
    await settledTitle("Payment received");
    expect(apiRequestMock).toHaveBeenCalledWith("POST", "/api/founder/collective/applications/fca_1/fee/verify", { purpose: "administrative", intentId: "int_hosted" });
    cleanup();
    apiRequestMock.mockClear();
    window.history.pushState({}, "", "/founder/apply-to-collective/return?applicationId=fca_1&purpose=application&intent_id={PAYMENT_INTENT_ID}&id=int_hosted_2");
    mount();
    await settledTitle("Payment received");
    expect(apiRequestMock).toHaveBeenCalledWith("POST", "/api/founder/collective/applications/fca_1/fee/verify", { purpose: "application", intentId: "int_hosted_2" });
  });

  it("an incomplete link issues no verify and says so", async () => {
    window.history.pushState({}, "", "/founder/apply-to-collective/return?applicationId=fca_1&purpose=membership");
    mount();
    await settledTitle("This payment link is incomplete");
    expect(screen.getByTestId("card-presentation-return").getAttribute("data-tone")).toBe("problem");
    expect(apiRequestMock.mock.calls.some((c) => String(c[1]).endsWith("/fee/verify"))).toBe(false);
  });

  it("Go to your application opens the apply page on that application", async () => {
    mount();
    await settledTitle("Payment received");
    fireEvent.click(screen.getByTestId("button-go-to-application"));
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe("/founder/apply-to-collective?applicationId=fca_1"));
    expect(apiRequestMock.mock.calls.some((c) => String(c[1]).includes("/activate"))).toBe(false);
  });

  it("B6: an application of another of the founder's companies activates that company before the verify", async () => {
    activeCompanyId = "co_other";
    mount();
    await settledTitle("Payment received");
    const urls = apiRequestMock.mock.calls.map((c) => String(c[1]));
    const activateAt = urls.indexOf("/api/founder/companies/co_ppa/activate");
    const verifyAt = urls.indexOf("/api/founder/collective/applications/fca_1/fee/verify");
    expect(activateAt).toBeGreaterThanOrEqual(0);
    expect(verifyAt).toBeGreaterThan(activateAt);
    expect(urls.indexOf("/api/founder/collective/applications")).toBeLessThan(activateAt);
    fireEvent.click(screen.getByTestId("button-go-to-application"));
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe("/founder/apply-to-collective?applicationId=fca_1"));
  });

  it("B6: when the company cannot be activated no verify is sent; the page says so and Try again retries the activation", async () => {
    activeCompanyId = "co_other";
    let attempts = 0;
    activate = async () => {
      attempts += 1;
      if (attempts === 1) throw new ApiError(404, "Company not found.", "COMPANY_NOT_FOUND", { ok: false });
      return jsonResponse({ ok: true });
    };
    mount();
    await settledTitle("Payment not checked");
    expect(screen.getByTestId("text-return-body").textContent).toBe(
      "This payment belongs to another of your companies, and that company could not be opened. Use Try again, or switch company from the company menu.",
    );
    expect(apiRequestMock.mock.calls.some((c) => String(c[1]).endsWith("/fee/verify"))).toBe(false);
    fireEvent.click(screen.getByTestId("button-check-again"));
    await settledTitle("Payment received");
    expect(attempts).toBe(2);
  });

  it("B6: an application the founder does not own opens no company; the verify answers for it", async () => {
    ownApplications = [];
    verify = async () => {
      throw new ApiError(404, "Application not found.", "APPLICATION_NOT_FOUND", { ok: false });
    };
    mount();
    await settledTitle("Payment not checked");
    expect(screen.getByTestId("text-return-body").textContent).toBe("Application not found.");
    expect(apiRequestMock.mock.calls.some((c) => String(c[1]).includes("/activate"))).toBe(false);
  });

  it("B5: a waived fee reads Fee waived, never Payment received", async () => {
    verify = async () => jsonResponse({ ok: true, payment: "waived", settlement: null, application: SUBMITTED });
    mount();
    await settledTitle("Fee waived");
    expect(screen.getByTestId("text-return-body").textContent).toBe("This fee was waived by the Collective team, so nothing is owed for it.");
    expect(screen.queryByText("Payment received")).toBeNull();
  });

  it("B5: cash that arrived after the waiver is named as such", async () => {
    verify = async () => jsonResponse({ ok: true, payment: "waived", settlement: "received_after", application: SUBMITTED });
    mount();
    await settledTitle("Fee waived");
    expect(screen.getByTestId("text-return-body").textContent).toBe(
      "A payment for this fee arrived after it was waived. The payment is recorded, and a refund is a manual action by the Collective team.",
    );
  });
});
