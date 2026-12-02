/**
 * Wave P (WP_INTERFACES 1.7; A-WP-2, A-WP-5, P-9, P-11, P-12, R-P-21) — the admin review page for company rows
 * with the two presentation fees, rendered.
 *
 *   - list: one chip per fee with its state; the hidden-rows sentence on the review queue; the "awaiting fee" filter
 *   - dialog facts: pre-fees, historical hold, publication, source promotion, payment deadline
 *   - waive: the purpose the matrix allows, and whether the waiver presents the company
 *   - replace: an unpaid administrative fee on an accepted row
 *   - resolve-historical: the options the held fee still allows
 *   - approve: "Retry listing" when publication is pending; company toasts never speak of a membership
 *   - reject: the accepted-row warning names the listing and the pending administrative fee
 *   - refusal titles by code
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PRESENTATION_ADMIN_SENTENCES } from "@/lib/presentationFees";

const toastSpy = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));

type Reply = { status: number; body: unknown };
type Handler = (method: string, url: string, body?: unknown) => Reply;
let handler: Handler;
const calls: Array<{ method: string; url: string; body?: unknown }> = [];

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      calls.push({ method, url, body });
      const r = handler(method, url, body);
      if (r.status >= 400) {
        const payload = r.body as { error?: string; message?: string };
        throw new actual.ApiError(r.status, payload?.message ?? "request failed", payload?.error ?? null, payload);
      }
      return { ok: true, status: r.status, json: async () => r.body, text: async () => JSON.stringify(r.body) } as unknown as Response;
    },
  };
});

import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import CollectiveApplications from "../CollectiveApplications";

function fee(state: string, extra: Record<string, unknown> = {}) {
  return { chargeId: `ch_${state}`, amountMinor: 1234, currency: "USD", status: state === "paid" ? "succeeded" : "pending", intentId: null, receivedAfter: null, state, ...extra };
}
function companyRow(extra: Record<string, unknown> = {}) {
  return {
    id: "app_co", companyName: "Northwind Robotics", companyDisplayName: "Northwind Robotics", founderName: "Sam Founder",
    status: "submitted", submittedAt: "2026-11-09T12:00:00Z", tractionMrr: 12000, asks: "Intros", applicationFee: null,
    feeRegime: "two_fees", fees: { application: fee("paid"), administrative: null }, paymentExpiresAt: null,
    sourcePromotion: null, publication: null, ...extra,
  };
}

let rows: Array<Record<string, unknown>> = [];
let hiddenCount = 0;
let post: (url: string, body?: unknown) => Reply = () => ({ status: 200, body: { ok: true } });

beforeEach(() => {
  toastSpy.mockReset();
  calls.length = 0;
  rows = [companyRow()];
  hiddenCount = 0;
  post = () => ({ status: 200, body: { ok: true } });
  handler = (method, url, body) => {
    const path = url.split("?")[0];
    if (path === "/api/guidance") return { status: 200, body: { ok: true, records: {}, missing: [] } };
    if (method === "GET" && path === "/api/admin/collective/applications") return { status: 200, body: { items: rows, count: rows.length, hiddenCount } };
    if (method === "POST") return post(path, body);
    return { status: 200, body: {} };
  };
});
afterEach(() => cleanup());

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><CollectiveApplications /></TooltipProvider></RoleProvider></QueryClientProvider>);
}
async function openRow(id = "app_co") {
  fireEvent.click(await screen.findByTestId(`row-${id}`));
  return screen.findByTestId("detail-panel");
}
const A = PRESENTATION_ADMIN_SENTENCES;

describe("Wave P admin list", () => {
  it("a company row shows one chip per fee with its state", async () => {
    rows = [companyRow({ status: "accepted", fees: { application: fee("paid"), administrative: fee("due") } })];
    mount();
    const row = await screen.findByTestId("row-app_co");
    expect(within(row).getByTestId("chip-fee-application-app_co").getAttribute("data-fee-state")).toBe("paid");
    expect(within(row).getByTestId("chip-fee-administrative-app_co").getAttribute("data-fee-state")).toBe("due");
    expect(within(row).getByTestId("chip-fee-administrative-app_co").textContent).toContain("Administrative fee:");
    expect(within(row).getByTestId("chip-fee-administrative-app_co").textContent).toContain("Awaiting payment");
  });

  it("a pre-fees row says the application fee is not owed", async () => {
    rows = [companyRow({ status: "accepted", feeRegime: "pre_fees", fees: { application: null, administrative: fee("paid") } })];
    mount();
    const row = await screen.findByTestId("row-app_co");
    expect(within(row).getByTestId("chip-fee-application-app_co").getAttribute("data-fee-state")).toBe("none");
    expect(within(row).getByTestId("chip-fee-application-app_co").textContent).toBe("Application fee: not owed");
  });

  it("the review queue names the hidden rows with the approved sentence; the filter is labelled awaiting fee", async () => {
    hiddenCount = 3;
    mount();
    const hidden = await screen.findByTestId("text-hidden-rows");
    expect(hidden.textContent).toBe(A["collective.presentation.admin.hidden_rows"].replace("{n}", "3"));
    expect(screen.getByTestId("chip-status-payment_pending").textContent).toBe("awaiting fee");
  });

  it("no hidden-rows sentence when nothing is hidden, nor under a status filter", async () => {
    hiddenCount = 0;
    mount();
    await screen.findByTestId("row-app_co");
    expect(screen.queryByTestId("text-hidden-rows")).toBeNull();
    cleanup();
    hiddenCount = 2;
    mount();
    await screen.findByTestId("text-hidden-rows");
    fireEvent.click(screen.getByTestId("chip-status-payment_pending"));
    await waitFor(() => expect(calls.some((c) => c.url === "/api/admin/collective/applications?status=payment_pending")).toBe(true));
    expect(screen.queryByTestId("text-hidden-rows")).toBeNull();
  });
});

describe("Wave P admin dialog facts", () => {
  it("pre-fees, payment deadline, publication and source promotion come from the row", async () => {
    rows = [companyRow({
      status: "payment_pending", feeRegime: "pre_fees", paymentExpiresAt: "2026-12-01T00:00:00Z", publication: "blocked",
      sourcePromotion: { id: "pr_1", partnerName: "Keiretsu North", approvedAt: "2026-10-20T00:00:00Z" },
      fees: { application: fee("due"), administrative: null },
    })];
    mount();
    await openRow();
    expect(screen.getByTestId("text-pre-fees").textContent).toBe(A["collective.presentation.admin.pre_fees"]);
    expect(screen.getByTestId("text-payment-expires").textContent).toMatch(/^The application fee is due by .+; the application expires if it is not paid by then\.$/);
    const pub = screen.getByTestId("text-publication");
    expect(pub.getAttribute("data-publication")).toBe("blocked");
    expect(pub.textContent).toBe(A["collective.presentation.admin.publication_blocked"]);
    expect(screen.getByTestId("text-source-promotion").textContent).toMatch(/^Promoted by Keiretsu North \(approved .+\)$/);
  });

  it("a historical hold shows its sentence; the company help is the approve_help sentence", async () => {
    rows = [companyRow({ status: "accepted", feeRegime: "pre_fees_hold", fees: { application: null, administrative: fee("due") } })];
    mount();
    await openRow();
    expect(screen.getByTestId("text-historical-hold").textContent).toBe(A["collective.presentation.admin.historical_hold"]);
    if (!screen.queryByTestId("text-approval-help")) fireEvent.click(screen.getByTestId("button-approval-help"));
    expect(screen.getByTestId("text-approval-help").textContent).toBe(A["collective.presentation.admin.approve_help"]);
  });

  it("already listed by another record uses the listed_by_other sentence", async () => {
    rows = [companyRow({ status: "accepted", publication: "already_listed_by_other", fees: { application: fee("paid"), administrative: fee("paid") } })];
    mount();
    await openRow();
    expect(screen.getByTestId("text-publication").textContent).toBe(A["collective.presentation.admin.listed_by_other"]);
  });
});

describe("Wave P admin waive, replace and resolve", () => {
  it("payment_pending with a due application fee: waive the application fee, which sends it for review", async () => {
    rows = [companyRow({ status: "payment_pending", fees: { application: fee("due"), administrative: null } })];
    mount();
    await openRow();
    const panel = screen.getByTestId("panel-waive-fee");
    expect(panel.getAttribute("data-purpose")).toBe("application");
    const btn = screen.getByTestId("button-waive-application-fee") as HTMLButtonElement;
    expect(btn.textContent).toBe("Waive application fee and send for review");
    expect(btn.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("textarea-waive-reason"), { target: { value: "Partner programme" } });
    fireEvent.click(btn);
    await waitFor(() => expect(calls).toContainEqual({ method: "POST", url: "/api/admin/collective/applications/app_co/fee/waive", body: { purpose: "application", reason: "Partner programme" } }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith({ title: "Application fee waived", description: "The application is sent for review." }));
  });

  it("accepted with a paid application fee: the administrative waiver presents the company", async () => {
    rows = [companyRow({ status: "accepted", fees: { application: fee("paid"), administrative: fee("due") } })];
    post = () => ({ status: 200, body: { ok: true, publication: "listed" } });
    mount();
    await openRow();
    expect(screen.getByTestId("panel-waive-fee").getAttribute("data-purpose")).toBe("administrative");
    expect(screen.getByTestId("button-waive-administrative-fee").textContent).toBe("Waive administrative fee and present the company");
    expect(screen.queryByTestId("text-waive-publication-pending")).toBeNull();
    fireEvent.change(screen.getByTestId("textarea-waive-reason"), { target: { value: "Board decision" } });
    fireEvent.click(screen.getByTestId("button-waive-administrative-fee"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith({ title: "Administrative fee waived", description: "The company is presented to the Collective." }));
    expect(toastSpy.mock.calls.some((c) => JSON.stringify(c[0]).includes("Membership activated"))).toBe(false);
  });

  it("accepted with the application fee not settled: the administrative waiver says the company waits for it", async () => {
    rows = [companyRow({ status: "accepted", fees: { application: fee("due"), administrative: fee("due") } })];
    mount();
    await openRow();
    expect(screen.getByTestId("button-waive-administrative-fee").textContent).toBe("Waive administrative fee");
    expect(screen.getByTestId("text-waive-publication-pending").textContent).toBe("The company is presented once the application fee is also paid or waived.");
  });

  it("nothing to waive on a submitted row with a paid application fee", async () => {
    mount();
    await openRow();
    expect(screen.queryByTestId("panel-waive-fee")).toBeNull();
    expect(screen.queryByTestId("panel-replace-fee")).toBeNull();
  });

  it("replace: an unpaid administrative fee on an accepted row, reason required", async () => {
    rows = [companyRow({ status: "accepted", fees: { application: fee("paid"), administrative: fee("due") } })];
    post = (url) => url.endsWith("/fee/replace")
      ? { status: 200, body: { ok: true, fees: { application: fee("paid"), administrative: fee("due", { amountMinor: 4321 }) } } }
      : { status: 200, body: { ok: true } };
    mount();
    await openRow();
    expect(screen.getByTestId("panel-replace-fee")).toBeTruthy();
    const btn = screen.getByTestId("button-replace-fee") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("textarea-replace-reason"), { target: { value: "Price review" } });
    fireEvent.click(btn);
    await waitFor(() => expect(calls).toContainEqual({ method: "POST", url: "/api/admin/collective/applications/app_co/fee/replace", body: { reason: "Price review" } }));
    await waitFor(() => expect(toastSpy.mock.calls.some((c) => c[0]?.title === "Administrative fee replaced" && String(c[0]?.description).endsWith("; the earlier payment page is closed."))).toBe(true));
  });

  it("resolve-historical offers all four options on an unpaid held fee and posts the chosen one", async () => {
    rows = [companyRow({ status: "accepted", feeRegime: "pre_fees_hold", fees: { application: null, administrative: fee("due") } })];
    post = () => ({ status: 200, body: { ok: true, publication: "pending" } });
    mount();
    await openRow();
    for (const o of ["keep", "replace", "waive", "two_fees"]) expect(screen.getByTestId(`button-resolve-option-${o}`)).toBeTruthy();
    expect(screen.queryByTestId("panel-waive-fee")).toBeNull();
    expect(screen.queryByTestId("panel-replace-fee")).toBeNull();
    fireEvent.click(screen.getByTestId("button-resolve-option-two_fees"));
    fireEvent.change(screen.getByTestId("textarea-resolve-reason"), { target: { value: "Move to new rule" } });
    fireEvent.click(screen.getByTestId("button-resolve-historical"));
    await waitFor(() => expect(calls).toContainEqual({ method: "POST", url: "/api/admin/collective/applications/app_co/fee/resolve-historical", body: { option: "two_fees", reason: "Move to new rule" } }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith({
      title: "Historical fee resolved",
      description: "Move the company to the two-fee rule. Both fees are settled but the listing is not complete yet. Approve again to retry it.",
    }));
  });

  it("post-build fold B4: a held fee with cash taken offers keep and waive with refund review only, and says why", async () => {
    for (const held of [fee("due", { receivedAfter: "the hold" }), fee("paid"), fee("waived")]) {
      rows = [companyRow({ status: "accepted", feeRegime: "pre_fees_hold", fees: { application: null, administrative: held } })];
      mount();
      await openRow();
      expect(screen.getByTestId("button-resolve-option-keep").textContent).toBe("Keep the fee as raised");
      expect(screen.getByTestId("button-resolve-option-waive").textContent).toBe("Waive it with refund review");
      expect(screen.queryByTestId("button-resolve-option-replace")).toBeNull();
      expect(screen.queryByTestId("button-resolve-option-two_fees")).toBeNull();
      expect(screen.getByTestId("text-refund-review").textContent).toBe(A["collective.presentation.admin.refund_review"]);
      cleanup();
    }
  });

  it("post-build fold B4: an unpaid held fee names a plain waiver and no refund review", async () => {
    rows = [companyRow({ status: "accepted", feeRegime: "pre_fees_hold", fees: { application: null, administrative: fee("due") } })];
    mount();
    await openRow();
    expect(screen.getByTestId("button-resolve-option-waive").textContent).toBe("Waive it");
    expect(screen.queryByTestId("text-refund-review")).toBeNull();
  });

  it("post-build fold B4: waiving with refund review posts waive and the toast names it", async () => {
    rows = [companyRow({ status: "accepted", feeRegime: "pre_fees_hold", fees: { application: null, administrative: fee("paid") } })];
    post = () => ({ status: 200, body: { ok: true, publication: null } });
    mount();
    await openRow();
    fireEvent.click(screen.getByTestId("button-resolve-option-waive"));
    fireEvent.change(screen.getByTestId("textarea-resolve-reason"), { target: { value: "Refund agreed" } });
    fireEvent.click(screen.getByTestId("button-resolve-historical"));
    await waitFor(() => expect(calls).toContainEqual({ method: "POST", url: "/api/admin/collective/applications/app_co/fee/resolve-historical", body: { option: "waive", reason: "Refund agreed" } }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith({
      title: "Historical fee resolved",
      description: `Waive it with refund review. ${A["collective.presentation.admin.toast.application_updated"]}`,
    }));
  });

  it("second fold D1: a refused resolution re-reads the row, so the dialog shows what the server recorded", async () => {
    rows = [companyRow({ status: "accepted", feeRegime: "pre_fees_hold", fees: { application: null, administrative: fee("due") } })];
    post = (url) => {
      if (!url.endsWith("/fee/resolve-historical")) return { status: 200, body: { ok: true } };
      rows = [companyRow({ status: "accepted", feeRegime: "pre_fees_hold", fees: { application: null, administrative: fee("due", { receivedAfter: "the hold" }) } })];
      return { status: 409, body: { ok: false, error: "RESOLUTION_NOT_OFFERED", message: "The held fee was paid before it could be cancelled. The payment is recorded; keep the fee or waive it with refund review." } };
    };
    mount();
    await openRow();
    expect(screen.getByTestId("button-resolve-option-waive").textContent).toBe("Waive it");
    fireEvent.click(screen.getByTestId("button-resolve-option-waive"));
    fireEvent.change(screen.getByTestId("textarea-resolve-reason"), { target: { value: "Agreed with founder" } });
    fireEvent.click(screen.getByTestId("button-resolve-historical"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith({
      variant: "destructive", title: "That option is not available for this fee",
      description: "The held fee was paid before it could be cancelled. The payment is recorded; keep the fee or waive it with refund review.",
    }));
    await waitFor(() => expect(screen.getByTestId("button-resolve-option-waive").textContent).toBe("Waive it with refund review"));
    expect(screen.getByTestId("text-refund-review").textContent).toBe(A["collective.presentation.admin.refund_review"]);
    expect(screen.queryByTestId("button-resolve-option-two_fees")).toBeNull();
    expect(screen.getByTestId("detail-panel")).toBeTruthy();
  });
});

describe("Post-build fold B3: a fee being replaced", () => {
  it("shows why, offers Replace (retry) and Waive", async () => {
    rows = [companyRow({ status: "accepted", fees: { application: fee("paid"), administrative: fee("replacing") } })];
    mount();
    await openRow();
    const panel = screen.getByTestId("panel-replace-fee");
    expect(panel.getAttribute("data-state")).toBe("replacing");
    expect(screen.getByTestId("text-fee-replacing").textContent).toBe(A["collective.presentation.admin.replacing"]);
    expect(screen.getByTestId("button-replace-fee").textContent).toBe("Replace (retry)");
    expect(screen.getByTestId("panel-waive-fee").getAttribute("data-purpose")).toBe("administrative");
    expect(screen.getByTestId("button-waive-administrative-fee")).toBeTruthy();
  });

  it("a due fee keeps the plain Replace label and no replacing sentence", async () => {
    rows = [companyRow({ status: "accepted", fees: { application: fee("paid"), administrative: fee("due") } })];
    mount();
    await openRow();
    expect(screen.getByTestId("panel-replace-fee").getAttribute("data-state")).toBe("due");
    expect(screen.getByTestId("button-replace-fee").textContent).toBe("Replace administrative fee");
    expect(screen.queryByTestId("text-fee-replacing")).toBeNull();
  });

  it("an unconfirmed cancellation re-reads the row, so the dialog shows the replacing state", async () => {
    rows = [companyRow({ status: "accepted", fees: { application: fee("paid"), administrative: fee("due") } })];
    post = (url) => {
      if (!url.endsWith("/fee/replace")) return { status: 200, body: { ok: true } };
      rows = [companyRow({ status: "accepted", fees: { application: fee("paid"), administrative: fee("replacing") } })];
      return { status: 409, body: { ok: false, error: "FEE_REPLACE_UNCONFIRMED", message: "The provider did not confirm the earlier payment page was closed." } };
    };
    mount();
    await openRow();
    fireEvent.change(screen.getByTestId("textarea-replace-reason"), { target: { value: "Price review" } });
    fireEvent.click(screen.getByTestId("button-replace-fee"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith({
      variant: "destructive", title: "Replacement not confirmed", description: "The provider did not confirm the earlier payment page was closed.",
    }));
    await waitFor(() => expect(screen.getByTestId("text-fee-replacing").textContent).toBe(A["collective.presentation.admin.replacing"]));
    expect(screen.getByTestId("button-replace-fee").textContent).toBe("Replace (retry)");
    expect(screen.getByTestId("detail-panel")).toBeTruthy();
  });
});

describe("Post-build fold B7: the administrative fee preview on a company row", () => {
  function feeSetting(body: Reply) {
    const base = handler;
    handler = (method, url, b) => (method === "GET" && url === "/api/admin/collective/application-fee?purpose=administrative" ? body : base(method, url, b));
  }
  async function preview() {
    mount();
    await openRow();
    return waitFor(() => {
      const el = screen.getByTestId("text-admin-fee-preview");
      expect(el.getAttribute("data-state")).not.toBe("loading");
      return el;
    });
  }

  it("a usable amount is shown with its currency", async () => {
    feeSetting({ status: 200, body: { validationStatus: "usable", usableAmountMinor: 44000, usableCurrency: "USD" } });
    const el = await preview();
    expect(el.getAttribute("data-state")).toBe("amount");
    expect(el.textContent).toBe("Administrative fee: USD 440.00");
  });

  it("not set", async () => {
    feeSetting({ status: 200, body: { validationStatus: "not_set", usableAmountMinor: null, usableCurrency: null } });
    const el = await preview();
    expect(el.getAttribute("data-state")).toBe("not_set");
    expect(el.textContent).toBe(A["collective.presentation.admin.fee_preview.not_set"]);
  });

  it("unconfirmed: a configured amount that needs confirming is not shown as a price", async () => {
    feeSetting({ status: 200, body: { validationStatus: "needs_confirmation", usableAmountMinor: null, usableCurrency: null, amountMinor: 44000 } });
    const el = await preview();
    expect(el.getAttribute("data-state")).toBe("unconfirmed");
    expect(el.textContent).toBe("Administrative fee: unconfirmed, confirm it on the Application Fee tab.");
    expect(el.textContent).not.toContain("440");
  });

  it("unreadable when the setting is malformed or the read fails", async () => {
    feeSetting({ status: 200, body: { validationStatus: "malformed_flag", usableAmountMinor: null, usableCurrency: null } });
    let el = await preview();
    expect(el.getAttribute("data-state")).toBe("unreadable");
    expect(el.textContent).toBe(A["collective.presentation.admin.fee_preview.unreadable"]);
    cleanup();
    feeSetting({ status: 500, body: { ok: false, error: "INTERNAL", message: "down" } });
    el = await preview();
    expect(el.getAttribute("data-state")).toBe("unreadable");
  });

  it("not shown once the row is accepted", async () => {
    rows = [companyRow({ status: "accepted", fees: { application: fee("paid"), administrative: fee("due") } })];
    mount();
    await openRow();
    expect(screen.queryByTestId("text-admin-fee-preview")).toBeNull();
  });
});

describe("Wave P admin approve and reject", () => {
  it("approve on a submitted company row: the administrative fee is raised, never a membership", async () => {
    post = () => ({ status: 200, body: { ok: true, idempotent: false, applicationStatus: "accepted", fees: { application: fee("paid"), administrative: fee("due") }, publication: null, mintRefusal: null } });
    mount();
    await openRow();
    expect(screen.getByTestId("button-approve").textContent).toContain("Approve");
    fireEvent.click(screen.getByTestId("button-approve"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const t = toastSpy.mock.calls[0][0] as { title: string; description: string };
    expect(t.title).toBe("Application approved");
    expect(t.description).toMatch(/^The administrative fee of .+ is raised; the company is presented once it is paid or waived\.$/);
    expect(JSON.stringify(t)).not.toContain("embership");
  });

  it("an accepted row with publication pending is approved again as Retry listing", async () => {
    rows = [companyRow({ status: "accepted", publication: "pending", fees: { application: fee("paid"), administrative: fee("paid") } })];
    mount();
    await openRow();
    expect(screen.getByTestId("button-approve").textContent).toContain("Retry listing");
    expect(screen.getByTestId("text-publication").textContent).toBe("Both fees are settled but the listing is not complete yet. Approve again to retry it.");
  });

  it("approve refusals are titled by their code with the server's sentence", async () => {
    post = () => ({ status: 409, body: { ok: false, error: "APPLICATION_FEE_UNPAID", message: "This application cannot be approved until its application fee is paid or waived." } });
    mount();
    await openRow();
    fireEvent.click(screen.getByTestId("button-approve"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith({
      variant: "destructive", title: "Application fee not paid", description: "This application cannot be approved until its application fee is paid or waived.",
    }));
  });

  it("rejecting an accepted listed row warns about the listing and the pending administrative fee", async () => {
    rows = [companyRow({ status: "accepted", publication: "listed", fees: { application: fee("paid"), administrative: fee("due") } })];
    mount();
    await openRow();
    fireEvent.click(screen.getByTestId("button-reject"));
    const w = screen.getByTestId("text-reject-accepted-warning").textContent ?? "";
    expect(w).toContain("This removes the company's listing.");
    expect(w).toContain("Rejecting it closes the pending administrative fee on this page;");
    expect(w).not.toContain("membership");
  });

  it("rejecting an accepted row without a listing or due fee states only the confirmation", async () => {
    rows = [companyRow({ status: "accepted", publication: null, fees: { application: fee("paid"), administrative: fee("waived") } })];
    mount();
    await openRow();
    fireEvent.click(screen.getByTestId("button-reject"));
    expect(screen.getByTestId("text-reject-accepted-warning").textContent).toBe("This application is accepted. Press Confirm rejection to proceed.");
  });
});
