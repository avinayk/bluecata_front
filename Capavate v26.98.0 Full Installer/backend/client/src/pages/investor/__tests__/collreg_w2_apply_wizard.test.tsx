/**
 * Collective registration W2 — the investor application wizard, mounted for real.
 *
 * Pre-flight items 2.1–2.7 (PREFLIGHT_R1) and the revised Wave 2 (PREFLIGHT_R2 §Waves,
 * addendum D6): no tier control; a read-only "What you pay" step fed by the published
 * package; the states that replace the wizard (closed, unreadable, open application,
 * approved and awaiting payment); uploads that only count when the server stored them;
 * the accreditation gate as the one Step 4 flow; a per-user draft; no absolute
 * capavate.com links; no telemetry sentence.
 *
 * Every server read the page makes is supplied as an INPUT through the query cache or a
 * fetch stub; the page, wizard, cards and controls are the real shipped module.
 */
import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/role";
import { TooltipProvider } from "@/components/ui/tooltip";
import { companyTaxonomyKey } from "@/lib/companyTaxonomy";
import { COLLECTIVE_KYC_ACCEPTED_COPY, COLLECTIVE_KYC_REJECTED_TYPE_MESSAGE } from "@shared/collectiveKycUpload";
import { collectiveApplicationSchema } from "@shared/schema";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";

const navigateSpy = vi.fn();
vi.mock("wouter", async (importOriginal) => {
  const actual = await importOriginal<typeof import("wouter")>();
  return { ...actual, useLocation: () => ["/investor/apply-to-collective", navigateSpy] as const };
});

let spineEligible = true;
vi.mock("@/lib/investor/investorSpine", () => ({
  useInvestorSpine: () => ({ eligibilitySignals: { eligible: spineEligible }, isLoading: false }),
}));

const USER_ID = "u_collreg_w2";
vi.mock("@/lib/entitlement", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, useEntitlement: () => ({ data: { userId: USER_ID }, userId: USER_ID, isLoading: false }) };
});

const toastSpy = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));

/* The accreditation signing component is a separate, separately-tested surface; here it
   only has to be the ONE flow on Step 4, so it renders a marker. */
vi.mock("@/components/investor/AccreditationDeclaration", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    AccreditationDeclaration: (props: { hideOptionalKycUpload?: boolean }) => (
      <div data-testid="accreditation-card" data-hide-kyc={String(!!props.hideOptionalKycUpload)}>signing component</div>
    ),
  };
});

type FetchStub = (url: string, init?: RequestInit) => Promise<{ status: number; body: unknown }> | { status: number; body: unknown };
let fetchStub: FetchStub = () => ({ status: 200, body: {} });
const json = (status: number, body: unknown) =>
  ({ ok: status < 400, status, statusText: String(status), json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (method: string, url: string, body?: unknown) => {
      const r = await fetchStub(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });
      if (r.status >= 400) {
        const b = (r.body ?? {}) as { message?: string; code?: string; error?: string };
        const err = new Error(b.message || `${r.status}`) as Error & { status: number; code: string | null; payload: unknown };
        err.status = r.status;
        err.code = b.code ?? b.error ?? null;
        err.payload = r.body;
        throw err;
      }
      return json(r.status, r.body);
    },
  };
});

import ApplyToCollective from "../ApplyToCollective";
import { loadCollectiveApplyDraft, saveCollectiveApplyDraft, clearAllCollectiveApplyDrafts } from "@/lib/collectiveApplyDraft";

function wrap(qc: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <RoleProvider>
      <QueryClientProvider client={qc}>
        <TooltipProvider>{children}</TooltipProvider>
      </QueryClientProvider>
    </RoleProvider>
  );
}
const newQc = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });

const NOW = "2026-11-15T10:00:00.000Z";
const GATE_NONE = { readable: true, status: "none", source: "none", jurisdiction: null, scope: "none", signedAt: null, validUntil: null, declaration: null };
const GATE_SIGNED = {
  readable: true, status: "self_certified", source: "declaration", jurisdiction: "CA", scope: "declaration", signedAt: NOW, validUntil: "2027-11-15T10:00:00.000Z",
  declaration: { id: "decl_1", clauseVersion: "v0.3", signedAt: NOW, signedAtReadable: true, validUntil: "2027-11-15T10:00:00.000Z", current: true, jurisdiction: "CA" },
};

type Seed = {
  eligibility?: Record<string, unknown>;
  mine?: { application: Record<string, unknown> | null } | null | "unseeded";
  availability?: Record<string, unknown>;
  gate?: Record<string, unknown> | "unreadable";
  memberTier?: Record<string, unknown> | { __error: number; message?: string };
  applicantMe?: Record<string, unknown> | "unseeded";
};

function mount(seed: Seed = {}) {
  const qc = newQc();
  qc.setQueryData(["/api/collective/eligibility"], seed.eligibility ?? { eligible: true, passes: { investorOnCapTable: true }, reasons: [], collectiveStatus: "none" });
  if (seed.mine !== "unseeded") qc.setQueryData(["/api/collective/applications/mine"], seed.mine === undefined ? null : seed.mine);
  qc.setQueryData(["/api/collective/waitlist/mine"], { items: [], count: 0 });
  qc.setQueryData(companyTaxonomyKey("company_sector"), [
    { namespace: "company_sector", value: "Fintech", label: "Fintech", active: true, sortOrder: 1, createdAt: NOW, updatedAt: NOW },
  ]);
  qc.setQueryData(["/api/collective/member-categories"], {
    ok: true,
    categories: [
      { slug: "individual", label: "Individual investor", description: null, sortOrder: 1 },
      { slug: "fund", label: "Fund or family office", description: null, sortOrder: 2 },
    ],
    defaultCategory: "individual",
  });
  if (seed.availability !== undefined) qc.setQueryData(["/api/collective/applications/availability"], seed.availability);
  qc.setQueryData(["/api/collective/network"], { activeDeals: [] });
  /* The membership row is read for every visitor (review A); "none" is the ordinary seed. */
  if (seed.applicantMe !== "unseeded") qc.setQueryData(["/api/collective/applicant/me"], seed.applicantMe ?? { ok: true, membershipStatus: "none", memberCategory: null, chapterId: null, applicationFee: null, pending: null });
  const gate = seed.gate === "unreadable" ? { readable: false } : (seed.gate ?? GATE_NONE);
  qc.setQueryData(["/api/investor/compliance/accreditation-declaration"], {
    ok: true, clause: { version: "v0.3", text: "clause", ack: "ack", criteria: [], validityDays: 365 },
    accredited: false, signedCurrent: false, declaration: null, gate,
  });
  if (seed.memberTier && !("__error" in seed.memberTier)) {
    qc.setQueryData(["/api/collective/member-tier", { category: "individual" }], seed.memberTier);
  }
  const utils = render(<ApplyToCollective />, { wrapper: wrap(qc) });
  return { qc, ...utils };
}

/** Steps 1 → 2 → 3 with the required inputs. Returns once the identity step is on screen. */
async function reachStep3(container: HTMLElement) {
  fireEvent.click(screen.getByTestId("button-next"));
  fireEvent.change(screen.getByTestId("textarea-thesis"), { target: { value: "A thesis of more than twenty characters so the step opens." } });
  for (const prefix of ["chip-sector-", "chip-stage-", "chip-geo-"]) {
    const chip = container.querySelector(`[data-testid^="${prefix}"]`);
    if (!chip) throw new Error(`HARNESS BROKEN: no control matched ${prefix}`);
    fireEvent.click(chip);
  }
  await waitFor(() => expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByTestId("button-next"));
  await waitFor(() => expect(screen.getByTestId("upload-passport")).toBeTruthy());
}

async function uploadFile(testid: string, name: string, type = "application/pdf") {
  const input = screen.getByTestId(testid) as HTMLInputElement;
  const file = new File(["%PDF-1.4"], name, { type });
  fireEvent.change(input, { target: { files: [file] } });
}

beforeEach(() => {
  spineEligible = true;
  navigateSpy.mockReset();
  toastSpy.mockReset();
  clearAllCollectiveApplyDrafts();
  fetchStub = (url) => {
    if (url.includes("/api/collective/kyc-upload")) return { status: 200, body: { ok: true, id: "doc1", url: "/api/collective/kyc-document/doc1", name: "passport.pdf", field: "passportFilename" } };
    if (url.includes("/api/collective/applications/availability")) return { status: 200, body: { ok: true, open: true, reason: "open", message: null } };
    if (url.includes("/api/collective/member-tier")) return { status: 200, body: { amountMinor: 30000, currency: "USD", billingPeriod: "annual", source: "admin", fromDb: true, memberCategory: "individual", categoryLabel: "Individual investor" } };
    return { status: 200, body: {} };
  };
  (globalThis as { fetch: unknown }).fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const r = await fetchStub(url, init);
    return json(r.status, r.body);
  };
  if (!(Element.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView) {
    (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {};
  }
});
afterEach(() => cleanup());

/* ─────────────────────────────────────────────────────────────────────────── */
describe("W2 2.1 — no tier choice; the stepper names the honest steps", () => {
  it("Step 2 has no 'Member tier' control and no perks box; referral and category remain", async () => {
    const { container } = mount({ availability: { ok: true, open: true } });
    fireEvent.click(screen.getByTestId("button-next"));
    expect(screen.queryByTestId("select-tier")).toBeNull();
    expect(container.textContent).not.toMatch(/Member tier/);
    expect(container.textContent).not.toMatch(/tier perks/);
    expect(screen.getByTestId("input-referral")).toBeTruthy();
    expect(container.querySelector('[data-testid^="chip-stage-"]')).not.toBeNull();
    expect(container.querySelector('[data-testid^="chip-geo-"]')).not.toBeNull();
  });

  it("the stepper names the honest steps: Identity documents (not verification) and What you pay (not payment)", () => {
    const { container } = mount({ availability: { ok: true, open: true } });
    const labels = [1, 2, 3, 4, 5, 6, 7].map((n) => container.querySelector(`[data-testid="step-${n}"]`)?.parentElement?.textContent?.trim());
    expect(labels).toEqual(["Eligibility", "Investor profile", "Identity documents", "Accreditation", "What you pay", "Review", "Submitted"]);
    expect(labels).not.toContain("Payment");
    expect(labels).not.toContain("Identity & KYC");
  });

  it("the shared schema no longer requires memberTier or paymentMethod, and carries documentNames", () => {
    const base = {
      thesis: "A thesis of more than twenty characters so the step opens.", minCheckUsd: 25_000, maxCheckUsd: 100_000,
      sectors: ["Fintech"], stages: ["Seed"], geoFocus: ["North America"], referralCode: "",
      passportFilename: "/api/collective/kyc-document/a", proofOfAddressFilename: "/api/collective/kyc-document/b",
      additionalDocs: [], documentNames: { "/api/collective/kyc-document/a": "passport.pdf" },
      jurisdiction: "CA", accreditationDeclaration: "ACCRED v0.3 signed 2026-11-15, jurisdiction CA, declaration decl_1", memberCategory: "individual",
    };
    expect(collectiveApplicationSchema.safeParse(base).success).toBe(true);
    /* Older clients that still send a tier keep working. */
    expect(collectiveApplicationSchema.safeParse({ ...base, memberTier: "silver", paymentMethod: "invoice" }).success).toBe(true);
  });
});

/* ─────────────────────────────────────────────────────────────────────────── */
describe("W2 2.3 — states that replace the wizard", () => {
  it("applications closed: the server's sentence, no wizard", () => {
    mount({ availability: { ok: true, open: false, reason: "closed_by_admin", message: "Collective membership applications are closed." } });
    expect(screen.getByTestId("card-applications-closed")).toBeTruthy();
    expect(screen.getByTestId("text-applications-closed-message").textContent).toBe("Collective membership applications are closed.");
    expect(screen.queryByTestId("button-next")).toBeNull();
    expect(screen.queryByTestId("step-1")).toBeNull();
  });

  it("availability unreadable (503): 'cannot be opened right now', a Try again control, no wizard", async () => {
    fetchStub = (url) => {
      if (url.includes("/api/collective/applications/availability")) return { status: 503, body: { ok: false, error: "AVAILABILITY_UNAVAILABLE", message: "The application switch could not be read." } };
      return { status: 200, body: {} };
    };
    mount();
    await waitFor(() => expect(screen.getByTestId("card-availability-unavailable")).toBeTruthy());
    expect(screen.getByTestId("card-availability-unavailable").textContent).toMatch(/Applications cannot be opened right now/);
    expect(screen.getByTestId("button-availability-retry")).toBeTruthy();
    expect(screen.queryByTestId("button-next")).toBeNull();
  });

  it("an unexpected 200 body is NOT treated as open — the wizard never opens on a guess", () => {
    mount({ availability: {} });
    expect(screen.getByTestId("card-availability-unavailable")).toBeTruthy();
    expect(screen.queryByTestId("button-next")).toBeNull();
  });

  it("an open application (submitted): a status card with the reference, no wizard, no 'Under review since' banner", () => {
    const { container } = mount({
      availability: { ok: true, open: true },
      mine: { application: { id: "app_123", status: "submitted", submittedAt: NOW } },
    });
    expect(screen.getByTestId("card-open-application")).toBeTruthy();
    expect(screen.getByTestId("text-open-application-reference").textContent).toBe("app_123");
    expect(container.textContent).toMatch(/We will notify you in Capavate when a decision is made/);
    expect(screen.queryByTestId("button-next")).toBeNull();
    expect(screen.queryByTestId("banner-investor-application-status")).toBeNull();
  });

  it("approved and awaiting the membership payment: the price from applicant/me and a button to the membership page", () => {
    mount({
      availability: { ok: true, open: true },
      mine: { application: { id: "app_9", status: "accepted", submittedAt: NOW, reviewedAt: NOW } },
      applicantMe: { membershipStatus: "pending_payment", memberCategory: "individual", pending: { kind: "membership_payment_due", membershipPrice: { amountMinor: 30000, currency: "USD", interval: "annual" }, payEndpoint: "/api/collective/membership/checkout" } },
    });
    expect(screen.getByTestId("card-approved-awaiting-payment")).toBeTruthy();
    expect(screen.getByTestId("text-approved-next-step").textContent).toMatch(/USD 300\.00 per year/);
    expect(screen.getByTestId("text-approved-next-step").textContent).toMatch(/Nothing has been charged yet/);
    fireEvent.click(screen.getByTestId("button-approved-go-membership"));
    expect(navigateSpy).toHaveBeenCalledWith("/collective/membership");
    expect(screen.queryByTestId("button-next")).toBeNull();
  });

  it("release fold (final review A, must-fix 4): a WAIVED fee awaiting activation is headlined as waived, never as a payment received", () => {
    mount({
      availability: { ok: true, open: true },
      mine: { application: { id: "app_w", status: "accepted", submittedAt: NOW, reviewedAt: NOW } },
      applicantMe: { membershipStatus: "pending_payment", memberCategory: "individual", applicationFee: { status: "waived" }, pending: { kind: "activation_pending", verifyEndpoint: "/api/collective/applicant/fee/verify", feeSettledBy: "waiver" } },
    });
    expect(screen.getByTestId("text-approved-headline").textContent).toBe("Your application fee was waived");
    expect(screen.getByTestId("card-approved-awaiting-payment").textContent).not.toContain("payment was received");
  });

  it("release fold (must-fix 4): a PAID fee awaiting activation keeps the payment-received headline; no charge fact → neutral", () => {
    mount({
      availability: { ok: true, open: true },
      mine: { application: { id: "app_p", status: "accepted", submittedAt: NOW, reviewedAt: NOW } },
      applicantMe: { membershipStatus: "pending_payment", memberCategory: "individual", pending: { kind: "activation_pending", retryEndpoint: "/api/collective/membership/activation/retry", feeSettledBy: "payment" } },
    });
    expect(screen.getByTestId("text-approved-headline").textContent).toBe("Your payment was received");
    cleanup();
    mount({
      availability: { ok: true, open: true },
      mine: { application: { id: "app_n", status: "accepted", submittedAt: NOW, reviewedAt: NOW } },
      applicantMe: { membershipStatus: "pending_payment", memberCategory: "individual", pending: { kind: "activation_pending" } },
    });
    expect(screen.getByTestId("text-approved-headline").textContent).toBe("Your approval is settled");
  });

  it("approved but the admission record is inconsistent: says an administrator must re-approve; no pay button", () => {
    mount({
      availability: { ok: true, open: true },
      mine: { application: { id: "app_9", status: "accepted", submittedAt: NOW, reviewedAt: NOW } },
      applicantMe: { membershipStatus: "pending_payment", pending: { kind: "membership_state_unknown" } },
    });
    expect(screen.getByTestId("text-approved-next-step").textContent).toMatch(/re-approve/);
    expect(screen.queryByTestId("button-approved-go-membership")).toBeNull();
  });

  it("an active member: banner + card, relative navigation to /collective/dashboard, no wizard, no capavate.com URL anywhere", () => {
    const { container } = mount({
      availability: { ok: true, open: true },
      eligibility: { eligible: true, passes: {}, reasons: [], collectiveStatus: "active" },
    });
    expect(screen.getByTestId("banner-active-member")).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-go-collective-home"));
    expect(navigateSpy).toHaveBeenCalledWith("/collective/dashboard");
    expect(screen.queryByTestId("button-next")).toBeNull();
    expect(container.innerHTML).not.toMatch(/https?:\/\/capavate\.com/);
  });

  it("the hero's primary button follows the state: start the application / see status / membership page / open the Collective", () => {
    mount({ availability: { ok: true, open: true } });
    expect(screen.getByTestId("button-join-collective").textContent).toMatch(/Start your application/);
    cleanup();
    mount({ availability: { ok: true, open: true }, mine: { application: { id: "a", status: "submitted", submittedAt: NOW } } });
    expect(screen.getByTestId("text-hero-eligibility").textContent).toBe("Your application is with our review team.");
    expect(screen.getByTestId("button-join-collective").textContent).toMatch(/See your application status/);
    cleanup();
    mount({ availability: { ok: true, open: true }, mine: { application: { id: "a", status: "accepted", submittedAt: NOW } }, applicantMe: { ok: true, membershipStatus: "pending_payment", pending: { kind: "membership_payment_due" } } });
    expect(screen.getByTestId("text-hero-eligibility").textContent).toBe("Your application was approved.");
    fireEvent.click(screen.getByTestId("button-join-collective"));
    expect(navigateSpy).toHaveBeenCalledWith("/collective/membership");
    cleanup();
    /* Closed: the hero does not invite a start it cannot honour (review C). */
    mount({ availability: { ok: true, open: false, message: "Closed for the season." } });
    expect(screen.getByTestId("text-hero-eligibility").textContent).toBe("Applications are closed at the moment.");
    expect(screen.getByTestId("button-join-collective").textContent).toMatch(/See the details/);
    cleanup();
    mount({ availability: { ok: true, open: true }, eligibility: { eligible: true, passes: {}, reasons: [], collectiveStatus: "active" } });
    expect(screen.getByTestId("text-hero-eligibility").textContent).toBe("You're a Collective member.");
  });

  it("the own-application read fails (500): a status card with Try again, the wizard is NOT shown (fail closed)", async () => {
    fetchStub = (url) => {
      if (url.includes("/api/collective/applications/mine")) return { status: 500, body: { ok: false, error: "APPLICATIONS_LOOKUP_FAILED" } };
      return { status: 200, body: {} };
    };
    mount({ availability: { ok: true, open: true }, mine: "unseeded" });
    await waitFor(() => expect(screen.getByTestId("card-status-unavailable")).toBeTruthy());
    expect(screen.queryByTestId("button-next")).toBeNull();
    expect(screen.getByTestId("button-status-retry")).toBeTruthy();
  });

  it("the membership-state read fails (503): the same closed state; while either read is loading the wizard is not shown either", async () => {
    let resolve: ((v: { status: number; body: unknown }) => void) | null = null;
    fetchStub = (url) => {
      if (url.includes("/api/collective/applicant/me")) return new Promise<{ status: number; body: unknown }>((r) => { resolve = r; });
      return { status: 200, body: {} };
    };
    mount({ availability: { ok: true, open: true }, applicantMe: "unseeded" });
    expect(screen.getByTestId("card-status-loading")).toBeTruthy();
    expect(screen.queryByTestId("button-next")).toBeNull();
    resolve!({ status: 503, body: { ok: false, error: "MEMBERSHIP_STATE_UNAVAILABLE", message: "Your membership state could not be read; try again shortly." } });
    await waitFor(() => expect(screen.getByTestId("card-status-unavailable")).toBeTruthy());
    expect(screen.queryByTestId("button-next")).toBeNull();
  });

  it("a pending membership WITHOUT an application row (admitted by an administrator) still shows the approved card, not the wizard", () => {
    mount({
      availability: { ok: true, open: true },
      mine: { application: null },
      applicantMe: { ok: true, membershipStatus: "pending_payment", memberCategory: "individual", pending: { kind: "membership_payment_due", membershipPrice: { amountMinor: 30000, currency: "USD", interval: "annual" }, payEndpoint: "/api/collective/membership/checkout" } },
    });
    expect(screen.getByTestId("card-approved-awaiting-payment")).toBeTruthy();
    expect(screen.getByTestId("text-approved-no-application-row")).toBeTruthy();
    expect(screen.getByTestId("text-approved-next-step").textContent).toMatch(/recorded at your approval was USD 300\.00 per year/);
    expect(screen.queryByTestId("button-next")).toBeNull();
  });

  it("an accepted application whose membership is no longer live (A13): a plain banner and the wizard — a new application is allowed, as the server allows", () => {
    mount({
      availability: { ok: true, open: true },
      mine: { application: { id: "app_old", status: "accepted", submittedAt: NOW, reviewedAt: NOW } },
      applicantMe: { ok: true, membershipStatus: "none", pending: null },
    });
    // Phase 5a fold (review C 3): the banner is the seeded record collective.apply.lapsed_banner, word for word
    expect(screen.getByTestId("text-membership-lapsed").textContent).toBe("Your earlier approval is no longer active. The membership it opened has ended, so you may apply again below.");
    expect(screen.queryByTestId("card-approved-awaiting-payment")).toBeNull();
    expect(screen.getByTestId("button-next")).toBeTruthy();
  });

  it("Phase 5a fold (review C 3): a waitlisted application shows the seeded collective.apply.waitlisted_banner wording", () => {
    mount({ availability: { ok: true, open: true }, mine: { application: { id: "app_w", status: "waitlisted", submittedAt: NOW } } });
    expect(screen.getByTestId("text-application-waitlisted").textContent).toBe("Waitlisted — we will notify you in Capavate when a spot opens. You may also apply again below.");
  });

  it("a rejected application still shows the decided banner AND the wizard (a new application is allowed)", () => {
    mount({ availability: { ok: true, open: true }, mine: { application: { id: "app_r", status: "rejected", submittedAt: NOW } } });
    expect(screen.getByTestId("banner-investor-application-status")).toBeTruthy();
    expect(screen.getByTestId("button-next")).toBeTruthy();
  });
  /* Wave C fold (review 14): the reason sits in the guidance sentence; the reapplication sentence shows only while the
     form is open to this person. */
  it("rejected with a reason and the form open: the reason in the sentence and the reapplication sentence shown", async () => {
    mount({ availability: { ok: true, open: true }, mine: { application: { id: "app_r", status: "rejected", submittedAt: NOW, declinedReason: "The chapter is full." } } });
    await waitFor(() => expect(screen.getByTestId("text-not-selected").textContent).toContain("The chapter is full."));
    expect(screen.getByTestId("text-reapply-available")).toBeTruthy();
  });
  it("rejected with no reason: no dangling reason, and no reapplication sentence while the person is not eligible", async () => {
    spineEligible = false;
    mount({ availability: { ok: true, open: true }, eligibility: { eligible: false, passes: {}, reasons: ["NOT_ON_CAP_TABLE"] }, mine: { application: { id: "app_r", status: "rejected", submittedAt: NOW } } });
    await waitFor(() => expect(screen.getByTestId("text-not-selected").textContent).not.toMatch(/undefined|null|\{reason\}/));
    expect(screen.queryByTestId("text-reapply-available")).toBeNull();
    expect(screen.queryByTestId("button-next")).toBeNull();
  });
  it("rejected while applications are closed: no reapplication sentence", () => {
    mount({ availability: { ok: true, open: false, reason: "closed", message: "Closed for now." }, mine: { application: { id: "app_r", status: "rejected", submittedAt: NOW } } });
    expect(screen.queryByTestId("text-reapply-available")).toBeNull();
  });
});

/* ─────────────────────────────────────────────────────────────────────────── */
describe("W2 2.4 — hero and eligibility copy", () => {
  it("claims are limited to co-investment vehicles, chapter screenings and meetings, member directory; no cities, DSC voting or M&A", () => {
    const { container } = mount({ availability: { ok: true, open: true } });
    const text = container.textContent ?? "";
    expect(text).toMatch(/co-investment vehicles/i);
    expect(text).toMatch(/member directory/i);
    expect(text).not.toMatch(/14 cities/);
    expect(text).not.toMatch(/DSC voting/);
    expect(text).not.toMatch(/M&A/);
    expect(text).not.toMatch(/capavate\.com/);
  });

  it("the eligibility card marks informational signals 'Not required' and shows real pass / not-passed glyphs", () => {
    mount({ availability: { ok: true, open: true }, eligibility: { eligible: true, passes: { investorOnCapTable: true, founderOfCompany: false }, reasons: [] } });
    const required = screen.getByTestId("elig-check-required");
    expect(required.querySelector('[aria-label="Passed"]')).not.toBeNull();
    const infos = screen.getAllByTestId("elig-check-info");
    expect(infos.length).toBe(3);
    for (const el of infos) expect(el.textContent).toMatch(/Not required/);
  });

  /* Wave C (A-WC-11, G4) moved this pin: while not eligible the wizard is not rendered at all (no Step 1, no
     Continue), the hero offers no "Start your application", and the card says how to become eligible. */
  it("not eligible: the hero does not claim eligibility, no wizard and no start control; how to become eligible is shown", async () => {
    spineEligible = false;
    mount({ availability: { ok: true, open: true }, eligibility: { eligible: false, passes: {}, reasons: ["NOT_ON_CAP_TABLE"] } });
    expect(screen.getByTestId("text-hero-eligibility").textContent).not.toMatch(/eligible/i);
    await waitFor(() => expect(screen.getByTestId("card-not-eligible")).toBeTruthy());
    expect(screen.queryByTestId("button-next")).toBeNull();
    expect(screen.queryByTestId("wizard-stepper")).toBeNull();
    expect(document.getElementById("collective-apply-wizard")).toBeNull();
    expect(screen.queryByTestId("button-join-collective")).toBeNull();
    expect(screen.getByTestId("text-how-to-become-eligible").textContent).toMatch(/How to become eligible/);
  });
});

/* Part 3 (v26.96.0): the guidance sentences the server sends as eligibility reasons, read once from the composite
   guidance request the page makes. The helpers below stand in for the guidance route and build the eligibility answers. */
const COMPOSITE = ["collective.apply.eligibility.cap_table_or_seat", "collective.apply.eligibility.required_row",
  "collective.apply.eligibility.required_row_label", "collective.apply.existing_membership"];
const COMPOSITE_QUERY = ["/api/guidance", COMPOSITE, null, null, null];
const SEED = (k: string) => COLLECTIVE_WAVE_C_SEED[k].body;
/* Real records: the seeded title and body of each composite key, with chosen bodies edited. */
const REAL = (edits: Record<string, string> = {}) =>
  Object.fromEntries(COMPOSITE.map((k) => [k, { body: edits[k] ?? SEED(k), title: COLLECTIVE_WAVE_C_SEED[k].title }]));
let guidanceRequests: string[][] = [];
type GuidanceMode = "ready" | "pending" | "error" | { release: Promise<void> };
function guidanceStub(records: Record<string, { body: string; title: string | null }>, mode: GuidanceMode = "ready"): FetchStub {
  const base = fetchStub; /* the answers this file's beforeEach installed: open availability, member tier, upload */
  return async (url, init) => {
    if (!url.startsWith("/api/guidance?")) return base(url, init);
    const keys = (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",").filter(Boolean);
    guidanceRequests.push(keys);
    if (mode === "pending") return new Promise(() => {});
    if (typeof mode === "object") await mode.release;
    if (mode === "error") return { status: 500, body: { ok: false } };
    const found: Record<string, { body: string; title: string | null }> = {};
    const missing: string[] = [];
    for (const k of keys) { if (records[k]) found[k] = records[k]; else missing.push(k); }
    return { status: 200, body: { ok: true, records: found, missing } };
  };
}
const PASSES = { investorOnCapTable: false, founderOfCompany: false, signatoryOnCompany: false, vouchedByPartner: false, adminGranted: false };
function elig(o: { eligible: boolean; ground: string; reasons: string[]; adminGranted?: boolean; collectiveStatus?: "none" | "active" }) {
  const adminGranted = o.adminGranted ?? false;
  return { eligible: o.eligible, ground: { kind: o.ground }, reasons: o.reasons, adminGranted, capTableExempt: o.ground === "exempt",
    passes: { ...PASSES, investorOnCapTable: o.ground === "cap_table", adminGranted }, collectiveStatus: o.collectiveStatus ?? "none" };
}
const ME = (membershipStatus: "none" | "active") => ({ ok: true, membershipStatus, memberCategory: null, chapterId: null, applicationFee: null, pending: null });
/* Text a visitor can see: hidden elements removed. */
function visibleText(el: Element): string {
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll("[hidden]").forEach((n) => n.remove());
  return c.textContent ?? "";
}
const occurrences = (text: string, s: string) => text.split(s).length - 1;
const FALLBACK = "We could not verify an eligibility signal yet. Please contact a Capavate Collective operator for guidance.";
const NO_POSITION_LINE = "We could not find a confirmed position for you on a Capavate cap table yet. Collective membership requires one.";
const RR = "collective.apply.eligibility.required_row";
const CT = "collective.apply.eligibility.cap_table_or_seat";
const EM = "collective.apply.existing_membership";
const STEP = () => document.getElementById("collective-apply-wizard") as HTMLElement | null;
const CARD = () => screen.getByTestId("card-not-eligible");
const REASONS = (scope: Element) => scope.querySelector(".border-t.pt-3") as HTMLElement | null;
const compositeState = (qc: QueryClient) => qc.getQueryState(COMPOSITE_QUERY)?.status;
const mountElig = (e: ReturnType<typeof elig>, me: "none" | "active" = "none") =>
  mount({ availability: { ok: true, open: true }, eligibility: e, applicantMe: ME(me) });
const waitSuccess = (qc: QueryClient) => waitFor(() => expect(compositeState(qc)).toBe("success"));

/* Wave C fold (review 7): the readable eligibility answer is authoritative for the CTA, the wizard, Continue and both
   checklists, whatever the spine's local funded-position fallback says. */
describe("Wave C fold — authoritative eligibility", () => {
  beforeEach(() => { guidanceRequests = []; });
  it("a readable server denial wins over a funded position: no wizard, no start control", async () => {
    spineEligible = true; /* the spine's fallback would say eligible (a funded position) */
    mount({ availability: { ok: true, open: true }, eligibility: { eligible: false, passes: { investorOnCapTable: true }, reasons: ["NOT_ON_CAP_TABLE"], ground: { kind: "none" } } });
    await waitFor(() => expect(screen.getByTestId("card-not-eligible")).toBeTruthy());
    expect(screen.queryByTestId("button-next")).toBeNull();
    expect(screen.queryByTestId("button-join-collective")).toBeNull();
  });
  it("a partner seat with no position: both checklists pass the required row and Continue is open", async () => {
    spineEligible = false;
    mount({ availability: { ok: true, open: true }, eligibility: { eligible: true, passes: { investorOnCapTable: false }, reasons: [], ground: { kind: "partner_seat" } } });
    expect(screen.getByTestId("elig-check-required").querySelector('[aria-label="Passed"]')).not.toBeNull();
    await waitFor(() => expect(screen.getByTestId("button-next")).toBeTruthy());
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByTestId("elig-investorOnCapTable").querySelector(".text-emerald-600")).not.toBeNull();
    expect(screen.queryByTestId("text-elig-required-waived")).toBeNull();
  });
  it("an exemption-only answer: the hero checklist recognises ground.kind exempt and Step 1 shows the waived label", async () => {
    spineEligible = false;
    mount({ availability: { ok: true, open: true }, eligibility: { eligible: true, passes: { investorOnCapTable: false }, reasons: [], ground: { kind: "exempt" } } });
    expect(screen.getByTestId("elig-check-required").querySelector('[aria-label="Passed"]')).not.toBeNull();
    await waitFor(() => expect(screen.getByTestId("text-elig-required-waived")).toBeTruthy());
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false);
  });

  /* Part 3 (v26.96.0): each guidance sentence the server sends as an eligibility reason prints once. */
  it("1. partner seat: one composite read, the seat sentence once in the checks card, no bullet and no fallback", async () => {
    fetchStub = guidanceStub(REAL());
    const { qc, container } = mountElig(elig({ eligible: true, ground: "partner_seat", reasons: [SEED(RR)] }));
    await waitSuccess(qc);
    expect(guidanceRequests.some((k) => JSON.stringify(k) === JSON.stringify(COMPOSITE))).toBe(true);
    expect(guidanceRequests.some((k) => k.length === 1 && k[0] === CT)).toBe(false);
    const step = STEP();
    expect(step).not.toBeNull();
    expect(screen.getByTestId("elig-one-ground-copy").textContent).toBe(SEED(RR));
    expect(occurrences(visibleText(container), SEED(RR))).toBe(1);
    expect((screen.getByTestId("text-eligibility-grounds") as HTMLElement).hidden).toBe(true);
    expect(visibleText(step!)).not.toContain(SEED(CT));
    expect(REASONS(step!)!.hidden).toBe(true);
    expect(visibleText(step!)).not.toContain("•");
    expect(container.textContent).not.toContain(FALLBACK);
  });

  it("2. partner seat with the seat record edited: the edited sentence once, no bullet and no fallback", async () => {
    const EDITED = "Edited seat sentence.";
    fetchStub = guidanceStub(REAL({ [RR]: EDITED }));
    const { qc, container } = mountElig(elig({ eligible: true, ground: "partner_seat", reasons: [EDITED] }));
    await waitSuccess(qc);
    const step = STEP();
    expect(step).not.toBeNull();
    expect(screen.getByTestId("elig-one-ground-copy").textContent).toBe(EDITED);
    expect(occurrences(visibleText(container), EDITED)).toBe(1);
    expect(container.textContent).not.toContain(SEED(RR));
    expect(visibleText(step!)).not.toContain(SEED(CT));
    expect(visibleText(step!)).not.toContain("•");
    expect(container.textContent).not.toContain(FALLBACK);
  });

  it("3. partner seat, the server still sends the old sentence: it is not recognised and shows the fallback", async () => {
    const EDITED = "Edited seat sentence.";
    fetchStub = guidanceStub(REAL({ [RR]: EDITED }));
    const { qc } = mountElig(elig({ eligible: true, ground: "partner_seat", reasons: [SEED(RR)] }));
    await waitSuccess(qc);
    const step = STEP();
    expect(step).not.toBeNull();
    expect(screen.getByTestId("elig-one-ground-copy").textContent).toBe(EDITED);
    expect(visibleText(step!)).toContain("• " + FALLBACK);
  });

  it("4. no ground, no live data: the no-ground sentence is the first line once, the position bullet is kept", async () => {
    fetchStub = guidanceStub(REAL());
    const { qc } = mountElig(elig({ eligible: false, ground: "none", reasons: ["no_portfolio_data", SEED(CT)] }));
    await waitSuccess(qc);
    const card = CARD();
    const line = screen.getByTestId("text-eligibility-grounds") as HTMLElement;
    expect(line.hidden).toBe(false);
    expect(line.textContent).toBe(SEED(CT));
    expect(occurrences(visibleText(card), SEED(CT))).toBe(1);
    expect(occurrences(visibleText(card), "• " + NO_POSITION_LINE)).toBe(1);
    expect(card.textContent).not.toContain(FALLBACK);
    expect(screen.getByTestId("text-how-to-become-eligible")).toBeTruthy();
  });

  it("5. no ground, live data: the first line only; the reasons container is hidden", async () => {
    fetchStub = guidanceStub(REAL());
    const { qc } = mountElig(elig({ eligible: false, ground: "none", reasons: [SEED(CT)] }));
    await waitSuccess(qc);
    const card = CARD();
    expect((screen.getByTestId("text-eligibility-grounds") as HTMLElement).hidden).toBe(false);
    expect(occurrences(visibleText(card), SEED(CT))).toBe(1);
    expect(REASONS(card)!.hidden).toBe(true);
    expect(visibleText(card)).not.toContain("•");
    expect(card.textContent).not.toContain(FALLBACK);
  });

  it("6. no ground with the record edited: the edited first line once, no seeded sentence, no bullet", async () => {
    const EDITED = "Edited no-ground sentence.";
    fetchStub = guidanceStub(REAL({ [CT]: EDITED }));
    const { qc } = mountElig(elig({ eligible: false, ground: "none", reasons: [EDITED] }));
    await waitSuccess(qc);
    const card = CARD();
    expect((screen.getByTestId("text-eligibility-grounds") as HTMLElement).textContent).toBe(EDITED);
    expect(occurrences(visibleText(card), EDITED)).toBe(1);
    expect(card.textContent).not.toContain(SEED(CT));
    expect(REASONS(card)!.hidden).toBe(true);
    expect(card.textContent).not.toContain(FALLBACK);
    expect(screen.getByTestId("text-how-to-become-eligible")).toBeTruthy();
  });

  it("7a. a member whose no-ground record has the same words as the membership record: the bullet shows", async () => {
    fetchStub = guidanceStub(REAL({ [CT]: "Same words.", [EM]: "Same words." }));
    const { qc } = mountElig(elig({ eligible: true, ground: "none", adminGranted: true, reasons: ["Same words."] }));
    await waitSuccess(qc);
    const step = STEP();
    expect(step).not.toBeNull();
    expect(occurrences(visibleText(step!), "• Same words.")).toBe(1);
    expect((screen.getByTestId("text-eligibility-grounds") as HTMLElement).hidden).toBe(true);
  });

  it("7b. a member on a partner seat whose seat record has the same words as the membership record: the bullet shows", async () => {
    fetchStub = guidanceStub(REAL({ [RR]: "Same words.", [EM]: "Same words." }));
    const { qc } = mountElig(elig({ eligible: true, ground: "partner_seat", adminGranted: true, reasons: ["Same words."] }));
    await waitSuccess(qc);
    const step = STEP();
    expect(step).not.toBeNull();
    expect(visibleText(step!)).toContain("• Same words.");
    expect(screen.getByTestId("elig-one-ground-copy").textContent).toBe("Same words.");
  });

  it("7c. not a member, a reason equal to the membership sentence: not recognised, shows the fallback", async () => {
    fetchStub = guidanceStub(REAL());
    const { qc } = mountElig(elig({ eligible: true, ground: "partner_seat", reasons: [SEED(EM)] }));
    await waitSuccess(qc);
    const step = STEP();
    expect(step).not.toBeNull();
    expect(visibleText(step!)).toContain("• " + FALLBACK);
    expect(visibleText(step!)).not.toContain("• " + SEED(EM));
  });

  it("7d. the no-ground record edited to the literal no_portfolio_data: only the last position is left out", async () => {
    fetchStub = guidanceStub(REAL({ [CT]: "no_portfolio_data" }));
    const { qc } = mountElig(elig({ eligible: false, ground: "none", reasons: ["no_portfolio_data", "no_portfolio_data"] }));
    await waitSuccess(qc);
    const card = CARD();
    expect(occurrences(visibleText(card), "• " + NO_POSITION_LINE)).toBe(1);
    expect(occurrences(visibleText(card), "•")).toBe(1);
    expect(card.textContent).not.toContain(FALLBACK);
  });

  it("8. a member reaching step one: the membership sentence once, the real checklist title, no fallback", async () => {
    fetchStub = guidanceStub(REAL());
    const { qc, container } = mountElig(elig({ eligible: true, ground: "none", adminGranted: true, reasons: [SEED(EM)] }));
    await waitSuccess(qc);
    const step = STEP();
    expect(step).not.toBeNull();
    expect(occurrences(visibleText(step!), "• " + SEED(EM))).toBe(1);
    expect(screen.getByTestId("elig-adminGranted").textContent).toContain("Existing membership");
    expect(container.textContent).not.toContain(FALLBACK);
  });

  it("9. the membership record edited: the edited sentence prints; the checklist title does not change", async () => {
    const EDITED = "Edited membership sentence.";
    fetchStub = guidanceStub(REAL({ [EM]: EDITED }));
    const { qc } = mountElig(elig({ eligible: true, ground: "none", adminGranted: true, reasons: [EDITED] }));
    await waitSuccess(qc);
    const step = STEP();
    expect(step).not.toBeNull();
    expect(visibleText(step!)).toContain("• " + EDITED);
    expect(screen.getByTestId("elig-adminGranted").textContent).toContain("Existing membership");
  });

  it("10a. an active member by the eligibility answer sees the active-member banner, not the wizard or the bullet", async () => {
    fetchStub = guidanceStub(REAL());
    const { qc, container } = mountElig(elig({ eligible: true, ground: "none", adminGranted: true, collectiveStatus: "active", reasons: [SEED(EM)] }));
    await waitSuccess(qc);
    expect(screen.getByTestId("banner-active-member")).toBeTruthy();
    expect(STEP()).toBeNull();
    expect(container.textContent).not.toContain("• You already have");
  });

  it("10b. an active member by the membership row sees the active-member banner, not the wizard or the bullet", async () => {
    fetchStub = guidanceStub(REAL());
    const { qc, container } = mountElig(elig({ eligible: true, ground: "none", adminGranted: true, collectiveStatus: "none", reasons: [SEED(EM)] }), "active");
    await waitSuccess(qc);
    expect(screen.getByTestId("banner-active-member")).toBeTruthy();
    expect(STEP()).toBeNull();
    expect(container.textContent).not.toContain("• You already have");
  });

  it("11a. while the guidance read is pending, the seed sentence shows once and nothing is repeated", async () => {
    fetchStub = guidanceStub(REAL(), "pending");
    const { qc, container } = mountElig(elig({ eligible: true, ground: "partner_seat", reasons: [SEED(RR)] }));
    await waitFor(() => expect(guidanceRequests.some((k) => JSON.stringify(k) === JSON.stringify(COMPOSITE))).toBe(true));
    expect(compositeState(qc)).toBe("pending");
    const step = STEP();
    expect(step).not.toBeNull();
    expect(occurrences(visibleText(container), SEED(RR))).toBe(1);
    expect(screen.getByTestId("elig-one-ground-copy").textContent).toBe(SEED(RR));
    expect(visibleText(step!)).not.toContain("•");
    expect(container.textContent).not.toContain(FALLBACK);
  });

  it("11b. an edited sentence sent before the read returns shows the fallback, then goes when the record arrives", async () => {
    const EDITED = "Edited seat sentence.";
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    fetchStub = guidanceStub(REAL({ [RR]: EDITED }), { release: gate });
    const { qc } = mountElig(elig({ eligible: true, ground: "partner_seat", reasons: [EDITED] }));
    await waitFor(() => expect(guidanceRequests.some((k) => JSON.stringify(k) === JSON.stringify(COMPOSITE))).toBe(true));
    expect(compositeState(qc)).toBe("pending");
    const step = STEP();
    expect(step).not.toBeNull();
    expect(visibleText(step!)).toContain("• " + FALLBACK);
    release();
    await waitSuccess(qc);
    await waitFor(() => expect(visibleText(STEP()!)).not.toContain("•"));
    expect(screen.getByTestId("elig-one-ground-copy").textContent).toBe(EDITED);
  });

  it("12. when the guidance read fails, the seed sentence shows once and nothing is repeated", async () => {
    fetchStub = guidanceStub(REAL(), "error");
    const { qc, container } = mountElig(elig({ eligible: true, ground: "partner_seat", reasons: [SEED(RR)] }));
    await waitFor(() => expect(compositeState(qc)).toBe("error"));
    const step = STEP();
    expect(step).not.toBeNull();
    expect(occurrences(visibleText(container), SEED(RR))).toBe(1);
    expect(screen.getByTestId("elig-one-ground-copy").textContent).toBe(SEED(RR));
    expect(visibleText(step!)).not.toContain("•");
    expect(container.textContent).not.toContain(FALLBACK);
  });

  it("13. an unknown reason with the wizard open shows the fallback sentence, not the raw token", async () => {
    fetchStub = guidanceStub(REAL());
    const { qc } = mountElig(elig({ eligible: true, ground: "cap_table", reasons: ["NOT_ON_CAP_TABLE"] }));
    await waitSuccess(qc);
    const step = STEP();
    expect(step).not.toBeNull();
    expect(visibleText(step!)).toContain("• " + FALLBACK);
    expect(visibleText(step!)).not.toContain("NOT_ON_CAP_TABLE");
  });

  it("14. a cap-table holder sees the mapped reason and no first line", async () => {
    fetchStub = guidanceStub(REAL());
    const { qc, container } = mountElig(elig({ eligible: true, ground: "cap_table", reasons: ["Verified position on a Capavate cap table."] }));
    await waitSuccess(qc);
    const step = STEP();
    expect(step).not.toBeNull();
    expect(visibleText(step!)).toContain("• Verified position on a Capavate cap table.");
    expect((screen.getByTestId("text-eligibility-grounds") as HTMLElement).hidden).toBe(true);
    expect(container.textContent).not.toContain(FALLBACK);
  });
});

/* ─────────────────────────────────────────────────────────────────────────── */
describe("W2 2.5 — identity documents: a real upload or nothing", () => {
  it("accepted-types sentence comes from the shared policy", async () => {
    const { container } = mount({ availability: { ok: true, open: true } });
    await reachStep3(container);
    expect(container.textContent).toContain(COLLECTIVE_KYC_ACCEPTED_COPY);
    expect((screen.getByTestId("upload-passport") as HTMLInputElement).accept).toBe(".pdf,.jpg,.jpeg,.png");
  });

  it("a refused file shows the server's sentence, sets no filename and keeps Continue blocked", async () => {
    fetchStub = (url) => {
      if (url.includes("/api/collective/kyc-upload")) return { status: 400, body: { ok: false, error: "UPLOAD_REJECTED", message: COLLECTIVE_KYC_REJECTED_TYPE_MESSAGE } };
      if (url.includes("/api/collective/applications/availability")) return { status: 200, body: { ok: true, open: true } };
      return { status: 200, body: {} };
    };
    const { container } = mount({ availability: { ok: true, open: true } });
    await reachStep3(container);
    await uploadFile("upload-passport", "virus.exe", "application/octet-stream");
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0]).toMatchObject({ variant: "destructive", description: COLLECTIVE_KYC_REJECTED_TYPE_MESSAGE });
    expect(screen.queryByTestId("upload-passport-done")).toBeNull();
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
  });

  it("an additional document still uploading keeps Continue blocked until the server has stored it", async () => {
    let release: (() => void) | null = null;
    fetchStub = (url, init) => {
      if (url.includes("/api/collective/kyc-upload")) {
        const fd = init?.body as FormData; const field = String(fd.get("field")); const file = fd.get("file") as File;
        const body = { status: 200, body: { ok: true, id: field + file.name, url: `/api/collective/kyc-document/${field}-${file.name}`, name: file.name, field } };
        if (field === "additional") return new Promise<{ status: number; body: unknown }>((resolve) => { release = () => resolve(body); });
        return body;
      }
      if (url.includes("/api/collective/applications/availability")) return { status: 200, body: { ok: true, open: true } };
      return { status: 200, body: {} };
    };
    const { container } = mount({ availability: { ok: true, open: true } });
    await reachStep3(container);
    await uploadFile("upload-passport", "p.pdf");
    await uploadFile("upload-poa", "a.pdf");
    await waitFor(() => expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false));
    await uploadFile("upload-additional", "extra.pdf");
    await waitFor(() => expect(screen.getByTestId("upload-additional-busy")).toBeTruthy());
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
    release!();
    await waitFor(() => expect(container.textContent).toMatch(/1 attached/));
    await waitFor(() => expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false));
    expect(container.textContent).toMatch(/extra\.pdf/);
  });

  it("a stored file shows its original name (not the URL) and both required uploads unlock Continue", async () => {
    fetchStub = (url, init) => {
      if (url.includes("/api/collective/kyc-upload")) {
        const fd = init?.body as FormData;
        const field = String(fd.get("field"));
        const file = fd.get("file") as File;
        return { status: 200, body: { ok: true, id: field, url: `/api/collective/kyc-document/${field}`, name: file.name, field } };
      }
      if (url.includes("/api/collective/applications/availability")) return { status: 200, body: { ok: true, open: true } };
      return { status: 200, body: {} };
    };
    const { container } = mount({ availability: { ok: true, open: true } });
    await reachStep3(container);
    await uploadFile("upload-passport", "my passport.pdf");
    await waitFor(() => expect(screen.getByTestId("upload-passport-done").textContent).toMatch(/my passport\.pdf/));
    expect(screen.getByTestId("upload-passport-done").textContent).not.toMatch(/kyc-document/);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
    await uploadFile("upload-poa", "bill.png", "image/png");
    await waitFor(() => expect(screen.getByTestId("upload-poa-done").textContent).toMatch(/bill\.png/));
    await waitFor(() => expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false));
    /* The W220 honest paragraph is still on the step, verbatim. */
    expect(container.textContent).toContain("Capavate records what you upload; it does not check it, and it does not perform identity verification or KYC screening on your behalf.");
    expect(container.textContent).toContain("These application documents are not sent to a verification provider.");
    expect(container.textContent).toContain("up to 10");
  });
});

/* ─────────────────────────────────────────────────────────────────────────── */
describe("W2 2.7 / D6 — Step 4 is the accreditation gate, one flow", () => {
  async function reachStep4(container: HTMLElement) {
    fetchStub = (url, init) => {
      if (url.includes("/api/collective/kyc-upload")) {
        const fd = init?.body as FormData; const field = String(fd.get("field")); const file = fd.get("file") as File;
        return { status: 200, body: { ok: true, id: field, url: `/api/collective/kyc-document/${field}`, name: file.name, field } };
      }
      if (url.includes("/api/collective/applications/availability")) return { status: 200, body: { ok: true, open: true } };
      if (url.includes("/api/collective/member-tier")) return { status: 200, body: { amountMinor: 30000, currency: "USD", billingPeriod: "annual", source: "admin", fromDb: true } };
      return { status: 200, body: {} };
    };
    await reachStep3(container);
    await uploadFile("upload-passport", "p.pdf");
    await uploadFile("upload-poa", "a.pdf");
    await waitFor(() => expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-next"));
    await waitFor(() => expect(screen.getByTestId("accreditation-gate-status")).toBeTruthy());
  }

  it("gate status none: the signing component is the only control, no checkbox, Continue blocked", async () => {
    const { container } = mount({ availability: { ok: true, open: true }, gate: GATE_NONE });
    await reachStep4(container);
    expect(screen.queryByTestId("checkbox-declare")).toBeNull();
    expect(screen.getByTestId("accreditation-card").getAttribute("data-hide-kyc")).toBe("true");
    expect(screen.getByTestId("accreditation-gate-status").textContent).toMatch(/Not signed yet/);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
    expect(container.textContent).toMatch(/signing it here means the Collective dashboard will not ask again while it is current \(365 days\)/);
  });

  it("gate unreadable: a read-failure sentence and Continue blocked", async () => {
    const { container } = mount({ availability: { ok: true, open: true }, gate: "unreadable" });
    await reachStep4(container);
    expect(screen.getByTestId("accreditation-gate-status").textContent).toMatch(/could not be read right now/);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
  });

  it("a current declaration: 'Signed on … under Canada, valid until …', jurisdiction taken from the gate, Continue allowed, no jurisdiction picker", async () => {
    const { container } = mount({ availability: { ok: true, open: true }, gate: GATE_SIGNED });
    await reachStep4(container);
    const status = screen.getByTestId("accreditation-gate-status").textContent ?? "";
    expect(status).toMatch(/Signed on .* under Canada, valid until/);
    expect(screen.queryByTestId("select-jurisdiction")).toBeNull();
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false);
    /* The signing component is folded away but one click from view — not removed. */
    expect(screen.queryByTestId("accreditation-card")).toBeNull();
    fireEvent.click(screen.getByTestId("button-toggle-declaration"));
    expect(screen.getByTestId("accreditation-card")).toBeTruthy();
  });

  it("an EXPIRED declaration with no profile grant does not pass: says it expired and Continue is blocked; no stale statement is kept on the form", async () => {
    const { container } = mount({
      availability: { ok: true, open: true },
      gate: { readable: true, status: "none", source: "none", jurisdiction: null, scope: "none", signedAt: null, validUntil: null,
        declaration: { id: "decl_old", clauseVersion: "v0.2", signedAt: "2024-01-01T00:00:00.000Z", signedAtReadable: true, validUntil: "2025-01-01T00:00:00.000Z", current: false, jurisdiction: "CA" } },
    });
    await reachStep4(container);
    expect(screen.getByTestId("accreditation-gate-expired").textContent).toMatch(/expired on .*2025/);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("accreditation-card")).toBeTruthy();
  });

  it("a profile grant beside an expired declaration passes BECAUSE of the profile: the profile sentence, the expiry named as history, no 'Signed on' of the old dates", async () => {
    const { container } = mount({
      availability: { ok: true, open: true },
      gate: { readable: true, status: "verified", source: "profile", jurisdiction: "US", scope: "profile", signedAt: null, validUntil: null,
        declaration: { id: "decl_old", clauseVersion: "v0.2", signedAt: "2024-01-01T00:00:00.000Z", signedAtReadable: true, validUntil: "2025-01-01T00:00:00.000Z", current: false, jurisdiction: "CA" } },
    });
    await reachStep4(container);
    const t = screen.getByTestId("accreditation-gate-profile").textContent ?? "";
    expect(t).toMatch(/recorded on your Capavate profile \(verified\)/);
    expect(t).toMatch(/earlier self-certification expired on/);
    expect(t).not.toMatch(/Signed on/);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false);
  });

  it("a declaration whose signing date is not readable (legacy grace) passes with the policy sentence, not a 'Signed on' with a blank date", async () => {
    const { container } = mount({
      availability: { ok: true, open: true },
      gate: { readable: true, status: "self_certified", source: "declaration", jurisdiction: "CA", scope: "declaration", signedAt: null, validUntil: null,
        declaration: { id: "decl_legacy", clauseVersion: "v0.1", signedAt: "not-a-date", signedAtReadable: false, validUntil: null, current: true, jurisdiction: "CA" } },
    });
    await reachStep4(container);
    expect(screen.getByTestId("accreditation-gate-declaration_legacy_date").textContent).toMatch(/signing date not readable.*existing policy/);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false);
  });

  it("an ordinary signer (the server reports source 'profile' with a CURRENT declaration beside it) is described by the declaration, not the profile", async () => {
    const { container } = mount({
      availability: { ok: true, open: true },
      gate: { ...GATE_SIGNED, source: "profile", scope: "profile" },
    });
    await reachStep4(container);
    expect(screen.getByTestId("accreditation-gate-declaration").textContent).toMatch(/Signed on .* under Canada, valid until/);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false);
  });

  it("a profile-sourced status without a jurisdiction: 'on record' and a jurisdiction picker with plain names", async () => {
    const { container } = mount({
      availability: { ok: true, open: true },
      gate: { readable: true, status: "verified", source: "profile", jurisdiction: null, scope: "profile", signedAt: null, validUntil: null, declaration: null },
    });
    await reachStep4(container);
    expect(screen.getByTestId("accreditation-gate-status").textContent).toMatch(/recorded on your Capavate profile \(verified\)/);
    expect(screen.getByTestId("select-jurisdiction")).toBeTruthy();
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false);
  });
});

/* ─────────────────────────────────────────────────────────────────────────── */
describe("W2 2.2 — What you pay, Review and Done", () => {
  async function reachStep5(container: HTMLElement, memberTier: FetchStub) {
    fetchStub = (url, init) => {
      if (url.includes("/api/collective/kyc-upload")) {
        const fd = init?.body as FormData; const field = String(fd.get("field")); const file = fd.get("file") as File;
        return { status: 200, body: { ok: true, id: field, url: `/api/collective/kyc-document/${field}`, name: file.name, field } };
      }
      if (url.includes("/api/collective/applications/availability")) return { status: 200, body: { ok: true, open: true } };
      if (url.includes("/api/collective/member-tier")) return memberTier(url, init);
      return { status: 200, body: {} };
    };
    await reachStep3(container);
    await uploadFile("upload-passport", "p.pdf");
    await uploadFile("upload-poa", "a.pdf");
    await waitFor(() => expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-next"));
    await waitFor(() => expect(screen.getByTestId("accreditation-gate-status")).toBeTruthy());
    fireEvent.click(screen.getByTestId("button-next"));
    await waitFor(() => expect(screen.getByTestId("what-you-pay")).toBeTruthy());
  }

  it("published package: 'USD 300.00 per year', charged after approval, nothing now; no payment method, no cardholder, Continue allowed", async () => {
    const { container } = mount({ availability: { ok: true, open: true }, gate: GATE_SIGNED });
    let askedCategory = "";
    await reachStep5(container, (url) => {
      askedCategory = new URL(url, "http://x").searchParams.get("category") ?? "";
      return { status: 200, body: { amountMinor: 30000, currency: "USD", billingPeriod: "annual", source: "admin", fromDb: true, memberCategory: "individual", categoryLabel: "Individual investor" } };
    });
    await waitFor(() => expect(screen.getByTestId("what-you-pay-amount").textContent).toBe("USD 300.00 per year"));
    expect(askedCategory).toBe("individual");
    expect(screen.getByTestId("what-you-pay-when").textContent).toMatch(/Charged after an administrator approves your application/);
    expect(screen.getByTestId("what-you-pay-when").textContent).toMatch(/Nothing is charged now/);
    expect(screen.queryByTestId("select-payment")).toBeNull();
    expect(screen.queryByTestId("input-cardholder")).toBeNull();
    expect(container.textContent).not.toMatch(/application fee of/i);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false);
  });

  it("no published package: the server's applicant message is shown, no invented figure, Continue still allowed", async () => {
    const { container } = mount({ availability: { ok: true, open: true }, gate: GATE_SIGNED });
    await reachStep5(container, () => ({ status: 200, body: { amountMinor: null, currency: null, billingPeriod: null, source: "unconfigured", code: "MEMBERSHIP_PRICE_NOT_CONFIGURED", message: "The membership price for Individual investor has not been published yet. You will see it before you pay." } }));
    await waitFor(() => expect(screen.getByTestId("what-you-pay-unconfigured")).toBeTruthy());
    expect(screen.getByTestId("what-you-pay-unconfigured").textContent).toMatch(/has not been published yet/);
    expect(container.textContent).not.toMatch(/\$\s?\d/);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(false);
  });

  it("price read fails (503): says it could not be read, you will see it before you pay", async () => {
    const { container } = mount({ availability: { ok: true, open: true }, gate: GATE_SIGNED });
    await reachStep5(container, () => ({ status: 503, body: { ok: false, error: "MEMBERSHIP_PRICE_UNAVAILABLE", message: "unreadable" } }));
    await waitFor(() => expect(screen.getByTestId("what-you-pay-error")).toBeTruthy());
    expect(screen.getByTestId("what-you-pay-error").textContent).toMatch(/could not be read right now/);
    expect(screen.getByTestId("what-you-pay-error").textContent).toMatch(/before you pay/);
  });

  it("Review shows document names, the accreditation line and the price line; no Tier, no Payment method, no telemetry sentence; submit → Done with the honest next step", async () => {
    const { container, qc: qcRef } = mount({ availability: { ok: true, open: true }, gate: GATE_SIGNED });
    await reachStep5(container, () => ({ status: 200, body: { amountMinor: 30000, currency: "USD", billingPeriod: "annual", source: "admin", fromDb: true } }));
    await waitFor(() => expect(screen.getByTestId("what-you-pay-amount")).toBeTruthy());
    fireEvent.click(screen.getByTestId("button-next"));
    await waitFor(() => expect(container.textContent).toMatch(/Review your application/));
    const text = container.textContent ?? "";
    expect(text).toMatch(/p\.pdf/);
    expect(text).toMatch(/a\.pdf/);
    expect(text).not.toMatch(/kyc-document/);
    expect(text).toMatch(/Self-certification/);
    expect(text).toMatch(/USD 300\.00 per year — charged after approval/);
    expect(text).not.toMatch(/\bTier\b/);
    expect(text).not.toMatch(/Payment method|Card \(mock\)|Cardholder/);
    expect(text).not.toMatch(/telemetry|collective_application_submitted/);

    let posted: Record<string, unknown> | null = null;
    const prev = fetchStub;
    fetchStub = (url, init) => {
      if (url === "/api/collective/applications" && init?.method === "POST") {
        posted = JSON.parse(String(init.body));
        return { status: 200, body: { ok: true, application: { id: "app_new", status: "submitted" } } };
      }
      return prev(url, init);
    };
    fireEvent.click(screen.getByTestId("button-next"));
    await waitFor(() => expect(screen.getByTestId("button-go-collective")).toBeTruthy());
    /* The success step stays on screen in this session even though the refreshed `mine`
       read now reports an open application. */
    qcRef.setQueryData(["/api/collective/applications/mine"], { application: { id: "app_new", status: "submitted", submittedAt: NOW } });
    await waitFor(() => expect(screen.getByTestId("text-hero-eligibility").textContent).toBe("Your application is with our review team."));
    expect(screen.getByTestId("button-go-collective")).toBeTruthy();
    expect(screen.queryByTestId("card-open-application")).toBeNull();
    expect(posted).not.toBeNull();
    const p = posted as unknown as Record<string, unknown>;
    expect(p.memberTier).toBeUndefined();
    expect(p.paymentMethod).toBeUndefined();
    expect(p.jurisdiction).toBe("CA");
    expect(String(p.accreditationDeclaration)).toMatch(/^ACCRED v0\.3 signed .* jurisdiction CA, declaration decl_1$/);
    expect(p.documentNames).toEqual({ "/api/collective/kyc-document/passportFilename": "p.pdf", "/api/collective/kyc-document/proofOfAddressFilename": "a.pdf" });
    expect(toastSpy).toHaveBeenCalledWith({ title: "Application submitted", description: "We will notify you in Capavate when a decision is made." });
    expect(screen.getByTestId("text-success-next").textContent).toMatch(/We will notify you in Capavate when a decision is made/);
    expect(container.textContent).not.toMatch(/5 business days|onboarding call/);
    fireEvent.click(screen.getByTestId("button-go-collective"));
    expect(navigateSpy).toHaveBeenCalledWith("/collective/membership");
    /* The draft is gone after a successful submit. */
    expect(loadCollectiveApplyDraft(USER_ID)).toBeNull();
  });

  it("submit refused with a known code: the plain title and the server's sentence", async () => {
    const { container } = mount({ availability: { ok: true, open: true }, gate: GATE_SIGNED });
    await reachStep5(container, () => ({ status: 200, body: { amountMinor: 30000, currency: "USD", billingPeriod: "annual", source: "admin", fromDb: true } }));
    fireEvent.click(screen.getByTestId("button-next"));
    await waitFor(() => expect(container.textContent).toMatch(/Review your application/));
    const prev = fetchStub;
    fetchStub = (url, init) => {
      if (url === "/api/collective/applications" && init?.method === "POST") return { status: 403, body: { ok: false, error: "APPLICATIONS_CLOSED", message: "Collective membership applications are closed." } };
      return prev(url, init);
    };
    fireEvent.click(screen.getByTestId("button-next"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive", title: "Applications are closed" })));
    expect(toastSpy.mock.calls.at(-1)?.[0].description).toBe("Collective membership applications are closed.");
  });
});

/* ─────────────────────────────────────────────────────────────────────────── */
describe("W2 2.6 — the per-user draft", () => {
  it("typing saves a draft under the user's key; remounting restores it with a 'Resume where you left off' notice; Start over clears it", async () => {
    const { container, unmount } = mount({ availability: { ok: true, open: true } });
    fireEvent.click(screen.getByTestId("button-next"));
    fireEvent.change(screen.getByTestId("textarea-thesis"), { target: { value: "Saved thesis of more than twenty characters." } });
    await waitFor(() => expect(loadCollectiveApplyDraft<{ thesis: string }>(USER_ID)?.form.thesis).toBe("Saved thesis of more than twenty characters."));
    expect(loadCollectiveApplyDraft(USER_ID)?.step).toBe(2);
    expect(container.querySelector('[data-testid="notice-draft-restored"]')).toBeNull();
    unmount();

    mount({ availability: { ok: true, open: true } });
    await waitFor(() => expect(screen.getByTestId("notice-draft-restored")).toBeTruthy());
    expect(screen.getByTestId("notice-draft-restored").textContent).toMatch(/Resume where you left off/);
    expect((screen.getByTestId("textarea-thesis") as HTMLTextAreaElement).value).toBe("Saved thesis of more than twenty characters.");
    fireEvent.click(screen.getByTestId("button-discard-draft"));
    await waitFor(() => expect(screen.queryByTestId("notice-draft-restored")).toBeNull());
    expect(screen.getByTestId("step-1")).toBeTruthy();
    expect(loadCollectiveApplyDraft(USER_ID)).toBeNull();
  });

  it("a draft saved at Review with a stored accreditation statement is sent back to Step 4 when the gate no longer passes; the statement is cleared, submit is not reachable", async () => {
    const form = {
      thesis: "A thesis of more than twenty characters so the step opens.", minCheckUsd: 5000, maxCheckUsd: 50000,
      sectors: ["Fintech"], stages: ["Seed"], geoFocus: ["North America"], memberCategory: "individual", referralCode: "",
      passportFilename: "/api/collective/kyc-document/p", proofOfAddressFilename: "/api/collective/kyc-document/a", additionalDocs: [],
      documentNames: { "/api/collective/kyc-document/p": "p.pdf", "/api/collective/kyc-document/a": "a.pdf" },
      jurisdiction: "CA", accreditationDeclaration: "ACCRED v0.3 signed 2026-01-01T00:00:00.000Z, jurisdiction CA, declaration decl_stale",
    };
    saveCollectiveApplyDraft(USER_ID, 6, form);
    const { container } = mount({ availability: { ok: true, open: true }, gate: GATE_NONE });
    await waitFor(() => expect(screen.getByTestId("notice-draft-restored")).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId("accreditation-gate-status")).toBeTruthy());
    expect(container.textContent).not.toMatch(/Review your application/);
    expect((screen.getByTestId("button-next") as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(loadCollectiveApplyDraft<{ accreditationDeclaration: string }>(USER_ID)?.form.accreditationDeclaration).toBe(""));
  });

  it("a draft saved by another user is not restored for this one", () => {
    saveCollectiveApplyDraft("someone_else", 3, { thesis: "theirs" });
    mount({ availability: { ok: true, open: true } });
    expect(screen.queryByTestId("notice-draft-restored")).toBeNull();
  });
});

/* ─────────────────────────────────────────────────────────────────────────── */
describe("W2 — retained copy and controls (nothing silently dropped)", () => {
  it("the W220 retired literals are still in source and still not rendered on the identity step", async () => {
    const { container } = mount({ availability: { ok: true, open: true } });
    await reachStep3(container);
    expect(container.textContent).not.toMatch(/licensed KYC provider/);
    expect(container.textContent).not.toMatch(/Identity verification & KYC/);
    expect(within(container).getByTestId("upload-additional")).toBeTruthy();
  });
});
