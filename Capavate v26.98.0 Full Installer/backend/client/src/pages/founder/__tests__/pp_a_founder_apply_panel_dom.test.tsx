/**
 * Wave P (WP_INTERFACES 1.7, sections 4 and 5; A-WP-4, A-WP-5, P-8, P-12) — the founder apply page's presentation
 * panel, rendered. The panel describes one application of the page's company: its state sentence (section 5, read
 * through the guidance records with the seeded wording as the fallback), both fees, and what the founder can do now.
 *
 *   - state: data-state carries the section 5 key; the sentence is word-for-word
 *   - fees: one line per fee the application carries, with its state
 *   - actions: Pay (the payable purpose only; it reads "Try again" while the payment is unconfirmed), Check payment
 *     (the verify on the bound intent, R-P-40), Retry (publication pending with an
 *     administrative intent), Withdraw (payment_pending only, with an inline confirmation)
 *   - selection: ?applicationId= picks that row of the company's applications; otherwise the newest is shown
 *   - toasts: pay mint failure, pay unconfirmed, verify open, withdraw
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PRESENTATION_FOUNDER_SENTENCES } from "@/lib/presentationFees";

const toastMock = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastMock }) }));
vi.mock("@/lib/useActiveCompany", async () => {
  const actual = await vi.importActual<typeof import("@/lib/useActiveCompany")>("@/lib/useActiveCompany");
  return {
    ...actual,
    useActiveCompanyId: () => "co_ppa",
    useActiveCompany: () => ({ data: { company: { companyName: "PPA Co" }, activeCompanyId: "co_ppa" }, isLoading: false, isSuccess: true }),
  };
});
const redirectMock = vi.fn();
vi.mock("@/lib/companyReferralCheckout", async () => {
  const actual = await vi.importActual<typeof import("@/lib/companyReferralCheckout")>("@/lib/companyReferralCheckout");
  return { ...actual, redirectToPresentationCheckout: (...a: unknown[]) => redirectMock(...a) };
});

const apiRequestMock = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => apiRequestMock(...args) };
});

import ApplyToCollective from "../ApplyToCollective";
import { ApiError } from "@/lib/queryClient";

type Row = Record<string, unknown>;
const S = PRESENTATION_FOUNDER_SENTENCES as Record<string, string>;

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: "200", json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

function fee(state: string, extra: Row = {}): Row {
  return { chargeId: `ch_${state}`, amountMinor: 1234, currency: "USD", status: state === "paid" ? "succeeded" : "pending", intentId: null, receivedAfter: null, state, ...extra };
}

function app(extra: Row = {}): Row {
  return {
    id: "fca_1", companyId: "co_ppa", pitchDeckFilename: "deck.pdf", status: "payment_pending",
    submittedAt: "2026-11-01T10:00:00.000Z", paymentExpiresAt: null, feeRegime: "two_fees",
    fees: { application: fee("due"), administrative: null }, publication: null, reopenedAfterClose: false, ...extra,
  };
}

let rows: Row[] = [];
let ownRows: Row[] = [];
let companies: Row[] = [];
let mutationAnswer: (method: string, url: string, body: unknown) => unknown = () => ({ ok: true });

beforeEach(() => {
  toastMock.mockReset();
  redirectMock.mockReset();
  ownRows = [];
  companies = [];
  mutationAnswer = () => ({ ok: true });
  apiRequestMock.mockReset();
  apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
    if (url.startsWith("/api/guidance")) return jsonResponse({ ok: true, records: {}, missing: [] });
    if (url.startsWith("/api/founder/collective/applications?companyId=")) return jsonResponse(rows);
    if (method === "GET" && url === "/api/founder/collective/applications") return jsonResponse(ownRows);
    if (method === "GET" && url === "/api/founder/companies") return jsonResponse(companies);
    if (method === "POST") return jsonResponse(mutationAnswer(method, url, body));
    if (url.startsWith("/api/rounds")) return jsonResponse([{ id: "r_1", state: "open" }]);
    return jsonResponse([]);
  });
  window.history.pushState({}, "", "/founder/apply-to-collective");
});
afterEach(() => cleanup());

function mount() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        queryFn: async ({ queryKey }) => {
          const head = String(queryKey[0] ?? "");
          if (head.includes("/api/auth/me")) return { id: "u_founder" };
          if (head.includes("/collective/application-fee")) return { ok: true, amountMinor: 1234, currency: "USD", source: "db", purpose: "application" };
          return [];
        },
      },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <RoleProvider>
        <TooltipProvider>
          <ApplyToCollective />
        </TooltipProvider>
      </RoleProvider>
    </QueryClientProvider>,
  );
}

async function panel() {
  return waitFor(() => screen.getByTestId("banner-application-status"));
}

describe("Wave P founder apply panel — state sentence and fees", () => {
  it("payment_pending: the application_pending sentence, the due application fee and its Pay button", async () => {
    rows = [app()];
    mount();
    const p = await panel();
    expect(p.getAttribute("data-state")).toBe("collective.presentation.fee.application_pending");
    expect(screen.getByTestId("text-application-state").textContent).toBe(S["collective.presentation.fee.application_pending"]);
    expect(screen.getByTestId("fee-line-application").getAttribute("data-fee-state")).toBe("due");
    expect(screen.queryByTestId("fee-line-administrative")).toBeNull();
    expect(screen.getByTestId("button-pay-application-fee").textContent).toBe("Pay the application fee");
    expect(screen.queryByTestId("button-pay-administrative-fee")).toBeNull();
    expect(screen.getByTestId("button-withdraw-application")).toBeTruthy();
  });

  it("the deadline sentence renders only when the application has a payment deadline", async () => {
    rows = [app({ paymentExpiresAt: "2026-12-01T00:00:00.000Z" })];
    mount();
    await panel();
    const line = screen.getByTestId("text-application-expires").textContent ?? "";
    expect(line.startsWith("If the application fee is not paid by ")).toBe(true);
    expect(line.endsWith(", this application expires. You can apply again afterwards.")).toBe(true);
    expect(line).not.toContain("{date}");
    cleanup();
    rows = [app()];
    mount();
    await panel();
    expect(screen.queryByTestId("text-application-expires")).toBeNull();
  });

  it("submitted with a paid application fee: in review, no Pay and no Withdraw", async () => {
    rows = [app({ status: "submitted", fees: { application: fee("paid"), administrative: null } })];
    mount();
    const p = await panel();
    expect(p.getAttribute("data-state")).toBe("collective.presentation.fee.in_review");
    expect(screen.getByTestId("text-application-state").textContent).toBe("Your application fee is paid and your application is with the chapter for review.");
    expect(screen.queryByTestId("button-pay-application-fee")).toBeNull();
    expect(screen.queryByTestId("button-withdraw-application")).toBeNull();
  });

  it("accepted with the administrative fee due: the administrative Pay button only", async () => {
    rows = [app({ status: "accepted", fees: { application: fee("paid"), administrative: fee("due") } })];
    mount();
    const p = await panel();
    expect(p.getAttribute("data-state")).toBe("collective.presentation.fee.administrative_due");
    expect(screen.getByTestId("fee-line-administrative").getAttribute("data-fee-state")).toBe("due");
    expect(screen.getByTestId("button-pay-administrative-fee").textContent).toBe("Pay the administrative fee");
    expect(screen.queryByTestId("button-pay-application-fee")).toBeNull();
  });

  it("listed: the listed sentence and the link to the Collective, no action buttons", async () => {
    rows = [app({ status: "accepted", publication: "listed", fees: { application: fee("paid"), administrative: fee("waived") } })];
    mount();
    const p = await panel();
    expect(p.getAttribute("data-state")).toBe("collective.presentation.fee.listed");
    expect(screen.getByTestId("text-application-state").textContent).toBe("Your company is presented to the Collective.");
    expect(screen.getByTestId("fee-line-administrative").getAttribute("data-fee-state")).toBe("waived");
    expect(screen.getByTestId("link-go-collective")).toBeTruthy();
    expect(screen.queryByTestId("button-pay-administrative-fee")).toBeNull();
    expect(screen.queryByTestId("button-retry-listing")).toBeNull();
  });

  it("publication pending with an administrative intent: Retry runs the verify on the administrative charge", async () => {
    rows = [app({ status: "accepted", publication: "pending", fees: { application: fee("paid"), administrative: fee("paid", { intentId: "int_adm" }) } })];
    mutationAnswer = () => ({ ok: true, payment: "succeeded", application: app({ status: "accepted", publication: "listed" }) });
    mount();
    const p = await panel();
    expect(p.getAttribute("data-state")).toBe("collective.presentation.fee.listing_pending");
    fireEvent.click(screen.getByTestId("button-retry-listing"));
    await waitFor(() => expect(apiRequestMock).toHaveBeenCalledWith("POST", "/api/founder/collective/applications/fca_1/fee/verify", { purpose: "administrative", intentId: "int_adm" }));
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith({ title: "Payment checked", description: "Your company is presented to the Collective." }));
  });

  it("publication pending on a waived administrative fee: no Retry (the admin's approve replay completes it)", async () => {
    rows = [app({ status: "accepted", publication: "pending", fees: { application: fee("paid"), administrative: fee("waived") } })];
    mount();
    await panel();
    expect(screen.queryByTestId("button-retry-listing")).toBeNull();
  });

  it("rejected, expired and withdrawn carry their own sentences", async () => {
    for (const [status, key] of [
      ["rejected", "collective.presentation.fee.rejected"],
      ["expired", "collective.presentation.fee.expired"],
      ["withdrawn", "collective.presentation.fee.withdrawn"],
    ] as const) {
      cleanup();
      rows = [app({ status, fees: { application: fee(status === "rejected" ? "paid" : "closed"), administrative: null } })];
      mount();
      const p = await panel();
      expect(p.getAttribute("data-state")).toBe(key);
      expect(screen.queryByTestId("button-pay-application-fee")).toBeNull();
    }
  });

  it("a held historical fee is never payable here", async () => {
    rows = [app({ status: "accepted", feeRegime: "pre_fees_hold", fees: { application: null, administrative: fee("due") } })];
    mount();
    const p = await panel();
    expect(p.getAttribute("data-state")).toBe("collective.presentation.fee.on_hold");
    expect(screen.getByTestId("text-application-state").textContent).toBe(S["collective.presentation.fee.on_hold"]);
    expect(screen.queryByTestId("button-pay-administrative-fee")).toBeNull();
  });
});

describe("Wave P founder apply panel — selection", () => {
  const older = app({ id: "fca_old", status: "rejected", submittedAt: "2026-10-01T10:00:00.000Z", fees: { application: fee("paid"), administrative: null } });
  const newer = app({ id: "fca_new", submittedAt: "2026-11-02T10:00:00.000Z" });

  it("without ?applicationId= the newest application is shown", async () => {
    rows = [older, newer];
    mount();
    const p = await panel();
    expect(p.getAttribute("data-state")).toBe("collective.presentation.fee.application_pending");
  });

  it("?applicationId= selects that application of the company", async () => {
    rows = [older, newer];
    window.history.pushState({}, "", "/founder/apply-to-collective?applicationId=fca_old");
    mount();
    const p = await panel();
    expect(p.getAttribute("data-state")).toBe("collective.presentation.fee.rejected");
  });

  it("post-build fold B6: an ?applicationId= of another company never shows this company's newest row", async () => {
    rows = [older, newer];
    ownRows = [older, newer, app({ id: "fca_elsewhere", companyId: "co_other" })];
    companies = [{ companyId: "co_ppa", companyName: "PPA Co" }, { companyId: "co_other", companyName: "Other Labs" }];
    window.history.pushState({}, "", "/founder/apply-to-collective?applicationId=fca_elsewhere");
    mount();
    await waitFor(() => expect(screen.getByTestId("text-application-other-company").textContent).toBe(
      S["collective.presentation.fee.other_company"].replace("{company}", "Other Labs"),
    ));
    expect(screen.queryByTestId("banner-application-status")).toBeNull();
    const btn = await waitFor(() => {
      const b = screen.getByTestId("button-switch-company");
      expect(b.textContent).toBe("Switch to Other Labs");
      return b;
    });
    fireEvent.click(btn);
    await waitFor(() => expect(apiRequestMock).toHaveBeenCalledWith("POST", "/api/founder/companies/co_other/activate"));
  });

  it("post-build fold B6: an ?applicationId= the founder does not own shows neither panel nor switch", async () => {
    rows = [older, newer];
    ownRows = [older, newer];
    window.history.pushState({}, "", "/founder/apply-to-collective?applicationId=fca_unknown");
    mount();
    await waitFor(() => expect(apiRequestMock.mock.calls.some((c) => c[0] === "GET" && c[1] === "/api/founder/collective/applications")).toBe(true));
    expect(screen.queryByTestId("banner-application-status")).toBeNull();
    expect(screen.queryByTestId("banner-application-other-company")).toBeNull();
  });

  it("the banner is read from the company's applications; /mine is not issued", async () => {
    rows = [newer];
    mount();
    await panel();
    const urls = apiRequestMock.mock.calls.map((c) => String(c[1]));
    expect(urls).toContain("/api/founder/collective/applications?companyId=co_ppa");
    expect(urls.some((u) => u.includes("/applications/mine"))).toBe(false);
  });

  it("a company with no application shows no panel", async () => {
    rows = [];
    mount();
    await waitFor(() => expect(apiRequestMock.mock.calls.some((c) => String(c[1]).startsWith("/api/founder/collective/applications?companyId="))).toBe(true));
    expect(screen.queryByTestId("banner-application-status")).toBeNull();
  });
});

describe("Wave P founder apply panel — actions", () => {
  it("Pay posts the payable purpose and opens the returned checkout", async () => {
    rows = [app()];
    const checkout = { provider: "airwallex", intentId: "int_1", clientSecret: "cs", currency: "USD", amountMinor: 1234 };
    mutationAnswer = () => ({ ok: true, checkout });
    mount();
    await panel();
    fireEvent.click(screen.getByTestId("button-pay-application-fee"));
    await waitFor(() => expect(apiRequestMock).toHaveBeenCalledWith("POST", "/api/founder/collective/applications/fca_1/fee/pay", { purpose: "application" }));
    await waitFor(() => expect(redirectMock).toHaveBeenCalledWith(checkout));
  });

  it("a checkout that cannot be opened says the payment was not started", async () => {
    rows = [app()];
    mutationAnswer = () => ({ ok: true, checkout: { provider: "airwallex", intentId: "int_1" } });
    redirectMock.mockRejectedValueOnce(new Error("no sdk"));
    mount();
    await panel();
    fireEvent.click(screen.getByTestId("button-pay-application-fee"));
    await waitFor(() =>
      expect(toastMock).toHaveBeenCalledWith({ variant: "destructive", title: "Payment not started", description: S["collective.presentation.fee.payment_not_started"] }),
    );
  });

  it("Check payment runs the verify on the bound intent; an open payment says to wait and Pay becomes Try again", async () => {
    rows = [app({ fees: { application: fee("due", { intentId: "int_app" }), administrative: null } })];
    mutationAnswer = () => ({ ok: true, payment: "open" });
    mount();
    await panel();
    expect(screen.getByTestId("button-check-payment").textContent).toBe("Check payment");
    fireEvent.click(screen.getByTestId("button-check-payment"));
    await waitFor(() => expect(apiRequestMock).toHaveBeenCalledWith("POST", "/api/founder/collective/applications/fca_1/fee/verify", { purpose: "application", intentId: "int_app" }));
    await waitFor(() =>
      expect(toastMock).toHaveBeenCalledWith({
        title: "Payment not confirmed yet",
        description: "Your payment could not be confirmed yet. Do not start another payment; use Try again and the same payment will be picked up.",
      }),
    );
    await waitFor(() => expect(screen.getByTestId("button-pay-application-fee").textContent).toBe("Try again"));
  });

  it("an unconfirmed Pay says so and turns Pay into Try again, which posts the same purpose", async () => {
    rows = [app()];
    const sentence = "Your payment could not be confirmed yet. Do not start another payment; use Try again and the same payment will be picked up.";
    mutationAnswer = () => {
      throw new ApiError(502, sentence, "PRESENTATION_FEE_PAYMENT_UNCONFIRMED", { ok: false, error: "PRESENTATION_FEE_PAYMENT_UNCONFIRMED", message: sentence });
    };
    mount();
    await panel();
    fireEvent.click(screen.getByTestId("button-pay-application-fee"));
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith({ title: "Payment not confirmed yet", description: sentence }));
    await waitFor(() => expect(screen.getByTestId("button-pay-application-fee").textContent).toBe("Try again"));
    const checkout = { provider: "airwallex", intentId: "int_1", clientSecret: "cs", currency: "USD", amountMinor: 1234 };
    mutationAnswer = () => ({ ok: true, checkout });
    fireEvent.click(screen.getByTestId("button-pay-application-fee"));
    await waitFor(() => expect(redirectMock).toHaveBeenCalledWith(checkout));
    const pays = apiRequestMock.mock.calls.filter((c) => c[0] === "POST" && String(c[1]).endsWith("/fee/pay"));
    expect(pays.map((c) => c[2])).toEqual([{ purpose: "application" }, { purpose: "application" }]);
    await waitFor(() => expect(screen.getByTestId("button-pay-application-fee").textContent).toBe("Pay the application fee"));
  });

  it("no Check payment without a bound intent", async () => {
    rows = [app()];
    mount();
    await panel();
    expect(screen.queryByTestId("button-check-payment")).toBeNull();
  });

  it("Withdraw asks for confirmation inline; Keep application cancels without a request", async () => {
    rows = [app()];
    mount();
    await panel();
    fireEvent.click(screen.getByTestId("button-withdraw-application"));
    expect(screen.getByTestId("button-confirm-withdraw")).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-cancel-withdraw"));
    expect(screen.getByTestId("button-withdraw-application")).toBeTruthy();
    expect(apiRequestMock.mock.calls.some((c) => String(c[1]).endsWith("/withdraw"))).toBe(false);
  });

  it("Confirm withdrawal posts the withdraw and says so", async () => {
    rows = [app()];
    mutationAnswer = () => ({ ok: true });
    mount();
    await panel();
    fireEvent.click(screen.getByTestId("button-withdraw-application"));
    fireEvent.click(screen.getByTestId("button-confirm-withdraw"));
    await waitFor(() => expect(apiRequestMock).toHaveBeenCalledWith("POST", "/api/founder/collective/applications/fca_1/withdraw"));
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith({ title: "Application withdrawn", description: "You withdrew this application before paying." }));
  });
});

describe("Post-build fold — founder copy on the apply page", () => {
  it("B8: a payment the provider confirmed but the server could not record says it is recorded and the listing is pending", async () => {
    rows = [app({ status: "accepted", fees: { application: fee("paid"), administrative: fee("due", { intentId: "int_adm" }) } })];
    mutationAnswer = () => { throw new ApiError(500, "The payment was confirmed but could not be recorded.", "PRESENTATION_FEE_SETTLEMENT_FAILED", {}); };
    mount();
    await panel();
    fireEvent.click(screen.getByTestId("button-check-payment"));
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith({ title: "Payment recorded", description: S["collective.presentation.fee.listing_pending"] }));
    expect(toastMock.mock.calls.some((c) => c[0]?.title === "Nothing was changed")).toBe(false);
  });

  it("B5: a verify that finds the fee waived says Fee waived, never Payment received", async () => {
    rows = [app({ fees: { application: fee("due", { intentId: "int_app" }), administrative: null } })];
    mutationAnswer = () => ({ ok: true, payment: "waived", settlement: "received_after" });
    mount();
    await panel();
    fireEvent.click(screen.getByTestId("button-check-payment"));
    await waitFor(() => expect(toastMock).toHaveBeenCalledWith({ title: "Fee waived", description: S["collective.presentation.fee.payment_after_waiver"] }));
  });

  it("B10: the submitted and accepted dates are shown; a waitlisted application has its own sentence", async () => {
    rows = [app({ status: "accepted", reviewedAt: "2026-11-05T10:00:00.000Z", fees: { application: fee("paid"), administrative: fee("due") } })];
    mount();
    await panel();
    expect(screen.getByTestId("text-application-submitted").textContent).toMatch(/^Submitted on .+/);
    expect(screen.getByTestId("text-application-accepted").textContent).toMatch(/^Accepted on .+/);
    cleanup();
    rows = [app({ status: "waitlisted", fees: { application: fee("paid"), administrative: null } })];
    mount();
    const p = await panel();
    expect(p.getAttribute("data-state")).toBe("collective.presentation.fee.waitlisted");
    expect(screen.getByTestId("text-application-state").textContent).toBe(S["collective.presentation.fee.waitlisted"]);
    /* Second fold D3: the base waitlist sentence; a waitlisted row blocks a new application, so nothing invites one. */
    expect(S["collective.presentation.fee.waitlisted"]).toBe("Your company is on the waitlist for the next cycle. The Collective team will tell you when a decision is made.");
    expect(p.textContent).not.toMatch(/apply again|not selected/i);
    expect(screen.getByTestId("text-application-submitted")).toBeTruthy();
    expect(screen.queryByTestId("text-application-accepted")).toBeNull();
  });

  it("B10: an application still waiting for its fee shows no review date", async () => {
    rows = [app()];
    mount();
    await panel();
    expect(screen.queryByTestId("text-application-submitted")).toBeNull();
  });

  it("B8/R-P-49: Path A promises no review time", async () => {
    mount();
    const a = await waitFor(() => screen.getByTestId("text-path-a-review"));
    expect(a.textContent).toBe(`3. ${S["collective.presentation.fee.path_a_review"]}`);
    expect(document.body.textContent).not.toMatch(/business days/);
  });

  it("B9/B8: Path B lists applications by label, never by state token, and promises no review time", async () => {
    rows = [
      app({ id: "fca_a", status: "payment_pending" }),
      app({ id: "fca_b", status: "accepted", fees: { application: fee("paid"), administrative: fee("due") } }),
      app({ id: "fca_c", status: "accepted", publication: "listed", fees: { application: fee("paid"), administrative: fee("paid") } }),
    ];
    mount();
    const tab = await waitFor(() => screen.getByTestId("tab-direct"));
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
    const b = await waitFor(() => screen.getByTestId("text-path-b-review"));
    expect(b.textContent?.startsWith(S["collective.presentation.fee.path_b_review"])).toBe(true);
    expect(document.body.textContent).not.toMatch(/business days/);
    expect(screen.getByTestId("badge-application-status-fca_a").textContent).toBe("Awaiting application fee");
    expect(screen.getByTestId("badge-application-status-fca_b").textContent).toBe("Approved, awaiting administrative fee");
    expect(screen.getByTestId("badge-application-status-fca_c").textContent).toBe("Presented");
  });
});
