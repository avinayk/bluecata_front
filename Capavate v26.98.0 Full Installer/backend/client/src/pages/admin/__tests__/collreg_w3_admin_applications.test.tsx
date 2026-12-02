/**
 * Collective registration W3 (16 Nov 2026) — the admin review page shows BOTH kinds of
 * application from the server's facts, and says what approval does / what is owed.
 *
 * Pre-flight items covered: 3.1 (investor sections: profile, documents as links with the
 * vault's own name, accreditation with currency), 3.2 (fee cell and approve toasts per
 * fee policy; refusals titled by code with the server's sentence), 3.3 (approval help
 * reads the published price from the same endpoint the applicant sees), Tier row removed.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const toastSpy = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));

type Handler = (method: string, url: string, body?: unknown) => { status: number; body: unknown };
let handler: Handler;

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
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

const INVESTOR_ROW = {
  id: "app_inv_1",
  path: "investor_membership",
  userId: "u_inv1",
  status: "submitted",
  submittedAt: "2026-11-10T12:00:00Z",
  applicantDisplayName: "Priya Investor",
  applicantEmail: "priya@example.test",
  memberCategory: "individual",
  memberCategoryLabel: "Individual investor",
  minCheckUsd: 25000,
  maxCheckUsd: 100000,
  sectors: ["Fintech", "Climate"],
  stages: ["Seed"],
  geoFocus: ["Canada"],
  referralCode: "KEIRETSU-7",
  thesis: "Early-stage B2B software with real revenue.",
  jurisdiction: "CA",
  documents: [
    { slot: "passport", label: "Passport", url: "/api/vault/docs/doc_pass/download", name: "priya-passport.pdf", stored: true, ownerMatches: true, mime: "application/pdf", sizeBytes: 2_400_000, note: null },
    { slot: "proof_of_address", label: "Proof of address", url: null, name: "hydro-bill.pdf", stored: false, ownerMatches: null, mime: null, sizeBytes: null, note: "Name only — file was not stored" },
  ],
  accreditation: { kind: "declaration", clauseVersion: "ACCRED-v0.4", signedAt: "2026-06-01T00:00:00Z", jurisdiction: "CA", declarationId: "decl_1", current: true, validUntil: "2027-06-01T00:00:00Z", note: null },
  applicationFee: null,
  approval: null,
  membershipPayment: null,
};

const COMPANY_ROW = {
  id: "app_co_1",
  companyName: "Northwind Robotics",
  companyDisplayName: "Northwind Robotics",
  founderName: "Sam Founder",
  status: "submitted",
  submittedAt: "2026-11-09T12:00:00Z",
  tractionMrr: 12000,
  asks: "Intros to hardware investors",
  applicationFee: null,
};

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><RoleProvider><TooltipProvider><CollectiveApplications /></TooltipProvider></RoleProvider></QueryClientProvider>);
}
/* W3 fold — the help opens by itself when approval needs attention; open it only when closed. */
async function openHelp(scope: ReturnType<typeof within> | typeof screen = screen) {
  const btn = await scope.findByTestId("button-approval-help");
  /* The auto-open effect may land between a read and a click; toggle until the text is present. */
  return waitFor(() => {
    if (!screen.queryByTestId("text-approval-help")) fireEvent.click(btn);
    return screen.getByTestId("text-approval-help");
  });
}

function defaultHandler(overrides: Partial<Record<string, (method: string, body?: unknown) => { status: number; body: unknown }>> = {}): Handler {
  return (method, url, body) => {
    const path = url.split("?")[0];
    if (overrides[path]) return overrides[path]!(method, body);
    if (path === "/api/admin/collective/applications") return { status: 200, body: { items: [INVESTOR_ROW, COMPANY_ROW], count: 2 } };
    if (path === "/api/collective/member-tier") return { status: 200, body: { amountMinor: 30000, currency: "USD", billingPeriod: "yearly", source: "db" } };
    /* W3 fold — the dialog reads the ADMIN fee endpoint, which names its source. */
    if (path === "/api/admin/collective/application-fee") return { status: 200, body: { ok: true, amountMinor: 30000, currency: "USD", source: "db" } };
    return { status: 200, body: {} };
  };
}

beforeEach(() => { toastSpy.mockReset(); handler = defaultHandler(); });
afterEach(() => cleanup());

describe("Collective registration W3 — admin list", () => {
  it("names the kind of application on every row and never shows an MRR for an investor", async () => {
    mount();
    const inv = await screen.findByTestId("row-app_inv_1");
    expect(inv.textContent).toContain("Priya Investor");
    expect(inv.textContent).toContain("priya@example.test");
    expect(within(inv).getByTestId("badge-kind-app_inv_1").textContent).toBe("Membership");
    expect(within(inv).getByTestId("text-mrr-app_inv_1").textContent).toContain("not a company application");
    expect(within(inv).getByTestId("text-fee-app_inv_1").textContent).toBe("None — membership is paid after approval");

    const co = screen.getByTestId("row-app_co_1");
    expect(co.textContent).toContain("Northwind Robotics");
    expect(co.textContent).toContain("Sam Founder");
    expect(within(co).getByTestId("badge-kind-app_co_1").textContent).toBe("Company presentation");
    expect(co.textContent).toContain("12,000");
    expect(within(co).getByTestId("text-fee-app_co_1").textContent).toBe("Not raised");
  });

  it("fee cell follows the admission record for an approved no-fee member", async () => {
    handler = defaultHandler({
      "/api/admin/collective/applications": () => ({ status: 200, body: { items: [
        { ...INVESTOR_ROW, id: "a_due", status: "accepted", approval: { feePolicy: "membership_only", approvedAt: "2026-11-11T00:00:00Z" }, membershipPayment: { status: "due", billingStatus: "pending_payment", currentPeriodEnd: null } },
        { ...INVESTOR_ROW, id: "a_paid", status: "accepted", approval: { feePolicy: "membership_only" }, membershipPayment: { status: "paid", billingStatus: "active", currentPeriodEnd: 1800000000 } },
        { ...INVESTOR_ROW, id: "a_none", status: "accepted", approval: { feePolicy: "membership_only" }, membershipPayment: { status: "none_on_record", billingStatus: "active", currentPeriodEnd: null } },
        { ...INVESTOR_ROW, id: "a_unread", status: "accepted", approval: { feePolicy: "membership_only" }, membershipPayment: { status: "unreadable", billingStatus: null, currentPeriodEnd: null } },
        { ...INVESTOR_ROW, id: "a_legacy", status: "accepted", approval: null, membershipPayment: null },
        { ...COMPANY_ROW, id: "c_pending_nolink", applicationFee: { chargeId: "ch1", amountMinor: 30000, currency: "USD", status: "pending", intentId: null, failureReason: "gateway timeout", waivedReason: null, attempt: 1, settledAt: null } },
        { ...COMPANY_ROW, id: "c_pending", applicationFee: { chargeId: "ch2", amountMinor: 30000, currency: "USD", status: "pending", intentId: "int_1", failureReason: null, waivedReason: null, attempt: 1, settledAt: null } },
      ], count: 7 } }),
    });
    mount();
    expect((await screen.findByTestId("text-fee-a_due")).textContent).toBe("No application fee — membership payment due");
    expect(screen.getByTestId("text-fee-a_paid").textContent).toBe("Membership paid");
    expect(screen.getByTestId("text-fee-a_none").textContent).toBe("Active (no membership payment on record)");
    expect(screen.getByTestId("text-fee-a_unread").textContent).toBe("Membership payment state could not be read");
    expect(screen.getByTestId("text-fee-a_legacy").textContent).toContain("Accepted before admission records");
    expect(screen.getByTestId("text-fee-c_pending_nolink").textContent).toContain("Payment setup unconfirmed — gateway timeout");
    expect(screen.getByTestId("text-fee-c_pending").textContent).toBe("$300.00 · Awaiting payment");
  });
});

describe("Collective registration W3 — investor detail dialog", () => {
  it("shows profile, documents as vault links with notes, accreditation currency, and no Tier row", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("row-app_inv_1"));
    const panel = await screen.findByTestId("detail-panel");
    expect(within(panel).getByTestId("badge-detail-kind").textContent).toBe("Investor membership application");
    expect(within(panel).getByTestId("text-detail-member-category").textContent).toBe("Individual investor");
    expect(within(panel).getByTestId("text-detail-check-size").textContent).toBe("USD 25,000 – USD 100,000");
    expect(within(panel).getByTestId("text-detail-referral").textContent).toBe("KEIRETSU-7");
    expect(panel.textContent).toContain("Fintech, Climate");
    expect(panel.textContent).toContain("Early-stage B2B software with real revenue.");
    expect(panel.textContent).not.toMatch(/\bTier\b/);

    const link = within(panel).getByTestId("link-doc-passport-0") as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/api/vault/docs/doc_pass/download");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.textContent).toContain("priya-passport.pdf");
    expect(within(panel).getByTestId("doc-passport-0").textContent).toContain("2.3 MB");
    expect(within(panel).queryByTestId("link-doc-proof_of_address-1")).toBeNull();
    expect(within(panel).getByTestId("note-doc-proof_of_address-1").textContent).toContain("Name only — file was not stored");

    const acc = within(panel).getByTestId("text-accreditation-declaration");
    expect(acc.textContent).toContain("ACCRED-v0.4");
    expect(acc.textContent).toContain("Canada");
    expect(within(acc).getByTestId("text-accreditation-currency").textContent).toBe("current");
    expect(acc.textContent).toContain("valid until");
  });

  it("the approval help reads the published price for the applicant's category", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("row-app_inv_1"));
    fireEvent.click(await screen.findByTestId("button-approval-help"));
    await waitFor(() => expect(screen.getByTestId("text-approval-help").textContent).toContain("USD 300.00 per year"));
    expect(screen.getByTestId("text-approval-help").textContent).toContain("there is no application fee");
    expect(screen.getByTestId("text-approval-help").textContent).toContain("Nothing is charged by this screen");
    // Phase 5a fold (review A SF-4): the dialog's price line is the seeded sentence collective.admin.dialog_price
    expect(screen.getByTestId("text-dialog-price").textContent).toBe("The membership price for this category is USD 300.00 per year.");
  });

  it("the approval help says plainly when no package is published for the category", async () => {
    handler = defaultHandler({ "/api/collective/member-tier": () => ({ status: 200, body: { amountMinor: null, currency: null, billingPeriod: null, source: "unconfigured", memberCategory: "individual", categoryLabel: "Individual investor", code: "NO_LIVE_PACKAGE_FOR_CATEGORY" } }) });
    mount();
    fireEvent.click(await screen.findByTestId("row-app_inv_1"));
    await openHelp();
    await waitFor(() => expect(screen.getByTestId("text-approval-help").textContent).toContain("there is none yet"));
    expect(screen.getByTestId("text-approval-help").textContent).toContain("Pricing & Payments");
    expect(screen.queryByTestId("text-dialog-price")).toBeNull();
  });

  it("an expired declaration and a missing-file note are shown in their own words", async () => {
    handler = defaultHandler({
      "/api/admin/collective/applications": () => ({ status: 200, body: { items: [{ ...INVESTOR_ROW,
        accreditation: { kind: "declaration", clauseVersion: "ACCRED-v0.3", signedAt: "2024-01-01T00:00:00Z", jurisdiction: "US", declarationId: "decl_old", current: false, validUntil: "2025-01-01T00:00:00Z", note: null },
        documents: [{ slot: "passport", label: "Passport", url: null, name: "passport.pdf", stored: true, ownerMatches: false, mime: "application/pdf", sizeBytes: 1000, note: "Uploaded by a different account" }],
      }], count: 1 } }),
    });
    mount();
    fireEvent.click(await screen.findByTestId("row-app_inv_1"));
    const panel = await screen.findByTestId("detail-panel");
    expect(within(panel).getByTestId("text-accreditation-currency").textContent).toBe("no longer current");
    expect(within(panel).getByTestId("note-doc-passport-0").textContent).toContain("Uploaded by a different account");
    expect(within(panel).queryByTestId("link-doc-passport-0")).toBeNull();
  });

  it("a company row keeps its founder sections and its own fee sentence", async () => {
    mount();
    fireEvent.click(await screen.findByTestId("row-app_co_1"));
    const panel = await screen.findByTestId("detail-panel");
    expect(within(panel).getByTestId("badge-detail-kind").textContent).toBe("Company application to present");
    expect(panel.textContent).toContain("Founder: Sam Founder");
    expect(panel.textContent).toContain("Intros to hardware investors");
    expect(within(panel).queryByTestId("section-investor-profile")).toBeNull();
    await openHelp(within(panel));
    /* Wave P (R-P-5, R-P-7; A-WP-2) — the approved sentence of what approval does for a company replaces the single-fee sentence. */
    await waitFor(() => expect(screen.getByTestId("text-approval-help").textContent).toBe("Approval raises the administrative fee. The company is presented once both fees are paid or waived. Approval does not grant anyone a Collective membership."));
  });
});

describe("Collective registration W3 — approve outcomes", () => {
  it("a no-fee approval says the member pays the membership from their page", async () => {
    handler = defaultHandler({ "/api/admin/collective/applications/app_inv_1/approve": () => ({ status: 200, body: { ok: true, membershipStatus: "pending_payment", approval: { feePolicy: "membership_only", priceSentence: "USD 300.00 per year" } } }) });
    mount();
    fireEvent.click(await screen.findByTestId("row-app_inv_1"));
    fireEvent.click(await screen.findByTestId("button-approve"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const t = toastSpy.mock.calls[0][0];
    expect(t.title).toBe("Application approved");
    expect(t.description).toBe("The member pays the membership (USD 300.00 per year) from their membership page. No application fee is charged.");
  });

  it("an idempotent re-approval confirms the record and an active member stays active", async () => {
    handler = defaultHandler({ "/api/admin/collective/applications/app_inv_1/approve": () => ({ status: 200, body: { ok: true, idempotent: true, membershipStatus: "active", approval: { feePolicy: "membership_only", priceSentence: "USD 300.00 per year" } } }) });
    mount();
    fireEvent.click(await screen.findByTestId("row-app_inv_1"));
    fireEvent.click(await screen.findByTestId("button-approve"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const t = toastSpy.mock.calls[0][0];
    expect(t.title).toBe("Already approved — record confirmed");
    expect(t.description).toContain("remains active");
  });

  it("a refusal is titled by its code and carries the server's own sentence", async () => {
    handler = defaultHandler({ "/api/admin/collective/applications/app_inv_1/approve": () => ({ status: 409, body: { ok: false, error: "MEMBERSHIP_PRICE_NOT_CONFIGURED", message: 'No membership package is published for the "Individual investor" category. Publish one under Pricing & Payments, then approve again.' } }) });
    mount();
    fireEvent.click(await screen.findByTestId("row-app_inv_1"));
    fireEvent.click(await screen.findByTestId("button-approve"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const t = toastSpy.mock.calls[0][0];
    expect(t.variant).toBe("destructive");
    expect(t.title).toBe("No published membership package for this category");
    expect(t.description).toContain("Publish one under Pricing & Payments");
  });

  it("the company path keeps its application-fee wording", async () => {
    handler = defaultHandler({ "/api/admin/collective/applications/app_co_1/approve": () => ({ status: 200, body: { ok: true, membershipStatus: "pending_payment", applicationFee: { amountMinor: 30000, currency: "USD" } } }) });
    mount();
    fireEvent.click(await screen.findByTestId("row-app_co_1"));
    fireEvent.click(await screen.findByTestId("button-approve"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0].description).toContain("Application fee of $300.00 raised");
  });

  it("an accepted row with a pending membership offers a re-check, says what was recorded and that nothing is charged", async () => {
    handler = defaultHandler({ "/api/admin/collective/applications": () => ({ status: 200, body: { items: [{ ...INVESTOR_ROW, status: "accepted", reviewedAt: "2026-11-12T00:00:00Z", approval: { feePolicy: "membership_only", approvedAt: "2026-11-12T00:00:00Z", membershipPrice: { amountMinor: 30000, currency: "USD", interval: "annual" } }, membershipPayment: { status: "due", billingStatus: "pending_payment", membershipStatus: "pending_payment", currentPeriodEnd: null } }], count: 1 } }) });
    mount();
    fireEvent.click(await screen.findByTestId("row-app_inv_1"));
    expect((await screen.findByTestId("button-approve")).textContent).toContain("Approve again (re-check pending membership)");
    expect(screen.getByTestId("text-detail-decided").textContent).not.toBe("");
    /* Accepted rows open the help by themselves. */
    await waitFor(() => expect(screen.getByTestId("button-approval-help").getAttribute("aria-expanded")).toBe("true"));
    expect(screen.getByTestId("text-approval-help").textContent).toContain("USD 300.00 per year");
    expect(screen.getByTestId("text-approval-help").textContent).toContain("Nothing is charged");
  });
});

/* ------------------------------------------------------------------ W3 fold (Reviews A, B, C) */
const ACCEPTED_ADMISSION = { feePolicy: "membership_only", approvedAt: "2026-11-12T00:00:00Z", membershipPrice: { amountMinor: 30000, currency: "USD", interval: "annual" } };
function rowWith(over: Record<string, unknown>) {
  return defaultHandler({ "/api/admin/collective/applications": () => ({ status: 200, body: { items: [{ ...INVESTOR_ROW, ...over }], count: 1 } }) });
}
async function openRow(id = "app_inv_1") {
  mount();
  fireEvent.click(await screen.findByTestId(`row-${id}`));
  return screen.findByTestId("detail-panel");
}

describe("W3 fold — documents and accreditation are stated from the record, never from the applicant's words", () => {
  it("a stored document owned by another account (real server shape: no url, id label) gets no link and a red note", async () => {
    handler = rowWith({ documents: [{ slot: "passport", label: "Passport or national ID", url: null, name: "Document kyc_abc", stored: true, ownerMatches: false, mime: null, sizeBytes: null, note: "Uploaded by a different account — not shown" }] });
    const panel = await openRow();
    expect(within(panel).queryByTestId("link-doc-passport-0")).toBeNull();
    expect(within(panel).getByTestId("doc-passport-0").textContent).toContain("Document kyc_abc");
    expect(within(panel).getByTestId("doc-passport-0").textContent).not.toContain("passport.pdf");
    expect(within(panel).getByTestId("note-doc-passport-0").textContent).toContain("not shown");
  });

  it("even if a url were present for a foreign blob, the client does not link it", async () => {
    handler = rowWith({ documents: [{ slot: "passport", label: "Passport or national ID", url: "/api/collective/kyc-document/kyc_abc", name: "Document kyc_abc", stored: true, ownerMatches: false, mime: null, sizeBytes: null, note: "Uploaded by a different account — not shown" }] });
    const panel = await openRow();
    expect(within(panel).queryByTestId("link-doc-passport-0")).toBeNull();
  });

  it("a declaration whose row is missing is shown as the applicant's claim, 'could not be checked', never red 'no longer current'", async () => {
    handler = rowWith({ accreditation: { kind: "declaration_unverified", declarationId: "decl_gone", claimed: { clauseVersion: "ACCRED-v0.4", signedAt: "2026-06-01T00:00:00Z", jurisdiction: "CA" }, note: "Referenced declaration not found; the values are the applicant's statement, unverified" } });
    const panel = await openRow();
    const block = within(panel).getByTestId("text-accreditation-declaration");
    expect(block.textContent).toContain("Stated by the applicant");
    expect(within(panel).getByTestId("text-accreditation-currency").textContent).toBe("could not be checked");
    expect(block.textContent).toContain("Referenced declaration not found");
    expect(block.textContent).not.toContain("no longer current");
  });

  it("a declaration read from its row discloses a statement mismatch and a newer declaration", async () => {
    handler = rowWith({ accreditation: { ...INVESTOR_ROW.accreditation, statementMismatch: true, newerDeclarationId: "decl_newer" } });
    const panel = await openRow();
    expect(within(panel).getByTestId("text-accreditation-mismatch").textContent).toContain("differs from the signed record");
    expect(within(panel).getByTestId("text-accreditation-newer").textContent).toContain("decl_newer");
    expect(within(panel).getByTestId("text-accreditation-declaration").textContent).toContain("values from the signed record");
  });

  it("a profile reference is 'Stated by the applicant' beside the CURRENT compliance read, never 'verified' as a fact", async () => {
    handler = rowWith({ accreditation: { kind: "profile", claimedStatus: "verified", currentStatus: "none", currentSource: "none", note: null } });
    const panel = await openRow();
    const block = within(panel).getByTestId("text-accreditation-profile");
    expect(block.textContent).toContain("Stated by the applicant: accreditation status verified");
    expect(within(panel).getByTestId("text-accreditation-profile-current").textContent).toContain("Current compliance read: none");
    expect(block.textContent).not.toContain("was on the applicant's Capavate profile when they applied");
  });

  it("a profile reference whose current read failed says so", async () => {
    handler = rowWith({ accreditation: { kind: "profile", claimedStatus: "self_certified", currentStatus: null, currentSource: null, note: "Current compliance profile could not be read" } });
    const panel = await openRow();
    expect(within(panel).getByTestId("text-accreditation-profile-current").textContent).toContain("could not be read");
  });
});

describe("W3 fold — the approval sentence, fee cell and button per real database state", () => {
  it("an investor row with an existing application-fee charge keeps the fee flow (A4) and never says 'no application fee'", async () => {
    handler = rowWith({ status: "accepted", applicationFee: { chargeId: "ch_1", amountMinor: 50000, currency: "USD", status: "pending", intentId: "int_1", failureReason: null, waivedReason: null, attempt: 1, settledAt: null } });
    const panel = await openRow();
    expect(within(panel).getByTestId("text-detail-fee").textContent).toBe("$500.00 · Awaiting payment");
    expect((await screen.findByTestId("button-approve")).textContent).toContain("keep recorded fee");
    const help = await openHelp(within(panel));
    expect(help.textContent).toContain("already carries an application-fee charge of $500.00");
    expect(help.textContent).not.toContain("no application fee");
    expect(help.textContent).not.toContain("before admission records existed");
  });

  it("a grandfathered active member (no admission, no charge) confirms access only — no fee, no new terms", async () => {
    handler = rowWith({ status: "accepted", approval: null, membershipPayment: { status: "none_on_record", billingStatus: null, membershipStatus: "active", currentPeriodEnd: null } });
    const panel = await openRow();
    expect(within(panel).getByTestId("text-detail-fee").textContent).toBe("Active (no membership payment on record)");
    expect((await screen.findByTestId("button-approve")).textContent).toContain("confirm access");
    const help = await openHelp(within(panel));
    expect(help.textContent).toContain("confirms access and chapter placement only");
    expect(help.textContent).toContain("no fee, no new terms");
    expect(help.textContent).not.toContain("records the membership terms");
  });

  it("a paid membership whose activation is held is named, and re-approval does not promise activation", async () => {
    handler = rowWith({ status: "accepted", approval: ACCEPTED_ADMISSION, membershipPayment: { status: "activation_pending", billingStatus: "active", membershipStatus: "pending_payment", currentPeriodEnd: null } });
    const panel = await openRow();
    expect(within(panel).getByTestId("text-detail-fee").textContent).toBe("Membership paid — activation pending");
    const help = await openHelp(within(panel));
    expect(help.textContent).toContain("payment is on record but the membership has not been activated yet");
    expect(help.textContent).toContain("Collective Members");
  });

  it("a suspended membership is named and the button warns the approval will be refused", async () => {
    handler = rowWith({ status: "accepted", approval: ACCEPTED_ADMISSION, membershipPayment: { status: "suspended", billingStatus: "active", membershipStatus: "suspended", currentPeriodEnd: null } });
    const panel = await openRow();
    expect(within(panel).getByTestId("text-detail-fee").textContent).toBe("Membership suspended");
    expect((await screen.findByTestId("button-approve")).textContent).toContain("will be refused — suspended");
    expect((await openHelp(within(panel))).textContent).toContain("reactivate the membership from Collective Members");
  });

  it("a pre-category row is priced from the default category approval will use, and says so", async () => {
    handler = rowWith({ memberCategory: null, memberCategoryLabel: null, approvalCategory: "individual", approvalCategoryLabel: "Individual investor", approvalCategoryIsDefault: true });
    const panel = await openRow();
    expect(within(panel).getByTestId("text-detail-member-category").textContent).toContain("Individual investor (default");
    const help = await openHelp(within(panel));
    await waitFor(() => expect(help.textContent).toContain("USD 300.00 per year"));
    expect(help.textContent).not.toContain('"—"');
  });

  it("a price read FAILURE is distinguished from 'none published'", async () => {
    handler = defaultHandler({
      "/api/admin/collective/applications": () => ({ status: 200, body: { items: [INVESTOR_ROW], count: 1 } }),
      "/api/collective/member-tier": () => ({ status: 503, body: { error: "PRICE_READ_FAILED", message: "price store unavailable" } }),
    });
    const panel = await openRow();
    const help = await openHelp(within(panel));
    await waitFor(() => expect(help.textContent).toContain("could not be read right now"));
    expect(help.textContent).not.toContain("there is none yet");
  });

  /* Wave P (R-P-7, R-P-11, R-P-43; A-WP-2, P-5) — moved: the company help no longer reads the single configured fee;
     the server refuses an approval it cannot charge for (APPLICATION_FEE_NEEDS_CONFIRMATION,
     APPLICATION_FEE_NOT_CONFIGURED) and the refusal is titled by its code. A recorded charge on an older row still
     names the replay. */
  it("a company row: the help says what approval does without reading the fee; an existing charge is reused", async () => {
    const reads: string[] = [];
    const base = defaultHandler();
    handler = (method, url, body) => { reads.push(url.split("?")[0]); return base(method, url, body); };
    let panel = await openRow("app_co_1");
    let help = await openHelp(within(panel));
    expect(help.textContent).toContain("Approval raises the administrative fee.");
    expect(reads).not.toContain("/api/admin/collective/application-fee");
    cleanup();
    handler = defaultHandler({ "/api/admin/collective/applications": () => ({ status: 200, body: { items: [{ ...COMPANY_ROW, status: "accepted", applicationFee: { chargeId: "ch_c", amountMinor: 30000, currency: "USD", status: "succeeded", intentId: "int_c", failureReason: null, waivedReason: null, attempt: 1, settledAt: "2026-11-01T00:00:00Z" } }], count: 1 } }) });
    panel = await openRow("app_co_1");
    help = await openHelp(within(panel));
    expect(help.textContent).toContain("Approval does not grant anyone a Collective membership.");
    expect((await screen.findByTestId("button-approve")).textContent).toContain("Approve again (confirm record)");
  });

  it("a company approval refused for an unconfirmed administrative fee is titled by its code", async () => {
    handler = defaultHandler({ "/api/admin/collective/applications/app_co_1/approve": () => ({ status: 409, body: { error: "APPLICATION_FEE_NEEDS_CONFIRMATION", message: "The administrative fee was last set before the two-fee release. Confirm or change it on the Application Fee tab; approvals cannot raise it until then." } }) });
    await openRow("app_co_1");
    fireEvent.click(await screen.findByTestId("button-approve"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0]).toMatchObject({ variant: "destructive", title: "Administrative fee awaits confirmation" });
    expect(toastSpy.mock.calls[0][0].description).toContain("Confirm or change it on the Application Fee tab");
  });

  it("the help toggle is labelled for assistive technology and the dialog has a description", async () => {
    const panel = await openRow();
    const btn = within(panel).getByTestId("button-approval-help");
    expect(btn.getAttribute("aria-controls")).toBe("approval-help-text");
    expect(["true", "false"]).toContain(btn.getAttribute("aria-expanded"));
    expect(within(panel).getByTestId("text-detail-description").textContent).toContain("approve or reject");
  });
});

describe("W3 fold — approve toasts follow the server's nextAction; Reject on an accepted row is armed first", () => {
  it("a held activation is never told to pay again", async () => {
    handler = defaultHandler({
      "/api/admin/collective/applications": () => ({ status: 200, body: { items: [{ ...INVESTOR_ROW, status: "accepted", approval: ACCEPTED_ADMISSION, membershipPayment: { status: "activation_pending", billingStatus: "active", membershipStatus: "pending_payment", currentPeriodEnd: null } }], count: 1 } }),
      "/api/admin/collective/applications/app_inv_1/approve": () => ({ status: 200, body: { ok: true, membershipStatus: "pending_payment", idempotent: true, nextAction: "payment_received_activation_pending", approval: { feePolicy: "membership_only", priceSentence: "USD 300.00 per year" } } }),
    });
    await openRow();
    fireEvent.click(await screen.findByTestId("button-approve"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const t = toastSpy.mock.calls[0][0];
    expect(t.title).toBe("Already approved — record confirmed");
    expect(t.description).toContain("payment is already on record");
    expect(t.description).not.toContain("pays the membership");
  });

  it("a grandfathered replay says access was confirmed; a company replay with an active member names the recorded presentation fee", async () => {
    handler = defaultHandler({
      "/api/admin/collective/applications": () => ({ status: 200, body: { items: [{ ...INVESTOR_ROW, status: "accepted" }, { ...COMPANY_ROW, status: "accepted" }], count: 2 } }),
      "/api/admin/collective/applications/app_inv_1/approve": () => ({ status: 200, body: { ok: true, idempotent: true, grandfathered: true, membershipStatus: "active", applicationFee: null } }),
      "/api/admin/collective/applications/app_co_1/approve": () => ({ status: 200, body: { ok: true, idempotent: true, membershipStatus: "active", applicationFee: { amountMinor: 30000, currency: "USD" } } }),
    });
    await openRow();
    fireEvent.click(await screen.findByTestId("button-approve"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0].title).toBe("Already approved — access confirmed");
    expect(toastSpy.mock.calls[0][0].description).toContain("remains active");
    toastSpy.mockReset();
    fireEvent.click(await screen.findByTestId("row-app_co_1"));
    fireEvent.click(await screen.findByTestId("button-approve"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0].description).toContain("company presentation application fee of $300.00 is recorded");
  });

  it("a suspended-membership refusal is titled plainly with the server's sentence", async () => {
    handler = defaultHandler({
      "/api/admin/collective/applications": () => ({ status: 200, body: { items: [{ ...INVESTOR_ROW, status: "accepted" }], count: 1 } }),
      "/api/admin/collective/applications/app_inv_1/approve": () => ({ status: 409, body: { ok: false, error: "MEMBERSHIP_SUSPENDED", message: "This person's Collective membership is suspended. Nothing was changed." } }),
    });
    await openRow();
    fireEvent.click(await screen.findByTestId("button-approve"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0].title).toBe("Membership is suspended — reactivate it from Collective Members");
    expect(toastSpy.mock.calls[0][0].description).toContain("Nothing was changed");
  });

  it("Reject on an ACCEPTED row needs a second click and states the consequence; a submitted row rejects at once", async () => {
    let rejectCalls = 0;
    handler = defaultHandler({
      "/api/admin/collective/applications": () => ({ status: 200, body: { items: [{ ...INVESTOR_ROW, status: "accepted", approval: ACCEPTED_ADMISSION }, { ...COMPANY_ROW, id: "app_co_2" }], count: 2 } }),
      "/api/admin/collective/applications/app_inv_1/reject": () => { rejectCalls += 1; return { status: 200, body: { ok: true } }; },
      "/api/admin/collective/applications/app_co_2/reject": () => { rejectCalls += 1; return { status: 200, body: { ok: true } }; },
    });
    await openRow();
    const reject = await screen.findByTestId("button-reject");
    expect(reject.textContent).toContain("Reject");
    fireEvent.click(reject);
    expect(rejectCalls).toBe(0);
    expect(screen.getByTestId("text-reject-accepted-warning").textContent).toContain("revokes the person's Collective membership");
    expect(screen.getByTestId("button-reject").textContent).toContain("Confirm rejection");
    fireEvent.click(screen.getByTestId("button-reject"));
    await waitFor(() => expect(rejectCalls).toBe(1));
    fireEvent.click(await screen.findByTestId("row-app_co_2"));
    expect(screen.queryByTestId("text-reject-accepted-warning")).toBeNull();
    fireEvent.click(await screen.findByTestId("button-reject"));
    await waitFor(() => expect(rejectCalls).toBe(2));
  });
});

describe("Release review B — inconsistent approval records and member requests are named before the decision", () => {
  it("must-fix 2: an inconsistent approval record is named in the fee cell and the help says re-approval rebuilds it", async () => {
    handler = rowWith({ status: "accepted", approval: { ...ACCEPTED_ADMISSION, inconsistency: "membership category fund differs from the admission category individual" }, membershipPayment: { status: "due", billingStatus: null, membershipStatus: "pending_payment", currentPeriodEnd: null } });
    const panel = await openRow();
    expect(within(panel).getByTestId("text-detail-fee").textContent).toBe("Approval record needs re-approval");
    const help = await openHelp(within(panel));
    expect(help.textContent).toContain("membership category fund differs from the admission category individual");
    expect(help.textContent).toContain("rebuilds the record");
    expect(help.textContent).toContain("Nothing is charged");
  });

  it("must-fix 2: when the consistency could not be read, the cell and the help say so (never 'payment due')", async () => {
    handler = rowWith({ status: "accepted", approval: { ...ACCEPTED_ADMISSION, inconsistency: "unreadable" }, membershipPayment: { status: "due", billingStatus: null, membershipStatus: "pending_payment", currentPeriodEnd: null } });
    const panel = await openRow();
    expect(within(panel).getByTestId("text-detail-fee").textContent).toBe("Approval record could not be checked");
    expect((await openHelp(within(panel))).textContent).toContain("could not be read right now");
  });

  it("must-fix 3: a member's syndicate request says both buttons leave the membership unchanged, and the approve button is labelled as a request decision", async () => {
    handler = rowWith({ id: "app_syn_1", applicationKind: "syndicate", status: "submitted", approval: null, membershipPayment: { status: "paid", billingStatus: "active", membershipStatus: "active", currentPeriodEnd: null } });
    const panel = await openRow("app_syn_1");
    expect(screen.getByTestId("badge-detail-kind").textContent).toContain("not a membership application");
    expect((await screen.findByTestId("button-approve")).textContent).toContain("Accept request");
    const help = await openHelp(within(panel));
    expect(help.textContent).toContain("not a membership application");
    expect(help.textContent).toContain("Collective membership is unchanged");
    expect(help.textContent).toContain("nothing is charged");
  });
});
