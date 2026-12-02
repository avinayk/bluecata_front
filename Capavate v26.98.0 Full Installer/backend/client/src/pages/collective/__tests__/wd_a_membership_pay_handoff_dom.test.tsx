/**
 * Release 26.94.0 (A4, A5) — the membership page's two Pay buttons hand off as the server answers: the embedded
 * checkout block, else an absolute provider page; with neither (or a checkout that cannot start) the page says the
 * payment page could not be opened and navigates nowhere. Neither request carries a placeholder address any more.
 * The personal fee's purpose-marked return verifies a provider-appended id or the caller's own bound intent, and
 * verifies nothing when it has neither. Same HTTP boundary as collreg_w4_membership_pending_states.test.tsx.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Fixture = { body: Record<string, unknown> | null } | { status: number; body: Record<string, unknown> };
const routes = new Map<string, Fixture>();
/* A refusal fixture carries a numeric status; typed as a guard so the narrowing holds under `in` semantics. */
function isRefusal(f: Fixture): { status: number; body: Record<string, unknown> } | null {
  return "status" in f && typeof f.status === "number" ? (f as { status: number; body: Record<string, unknown> }) : null;
}
const posts: Array<{ url: string; body: unknown }> = [];
const gets: string[] = [];
const toastSpy = vi.fn();
async function defaultApiRequest(method: string, url: string, body?: unknown) {
  if (method === "POST") posts.push({ url, body });
  if (method === "GET") gets.push(url);
  /* W4 fold (Review A / C) — an exact match (including its query string) wins over a prefix
     match, so a fixture can answer `member-tier?category=x` differently from `member-tier`. */
  const exact = routes.get(url);
  if (exact) {
    if ("status" in exact) throw new ApiError(exact.status, String(exact.body.message ?? "refused"), String(exact.body.error ?? ""), exact.body);
    return { ok: true, json: async () => exact.body } as unknown as Response;
  }
  for (const [prefix, fx] of Array.from(routes.entries())) {
    if (url === prefix || url.startsWith(`${prefix}?`)) {
      if ("status" in fx) throw new ApiError(fx.status, String(fx.body.message ?? "refused"), String(fx.body.error ?? ""), fx.body);
      return { ok: true, json: async () => fx.body } as unknown as Response;
    }
  }
  throw new Error(`test: no fixture registered for ${url}`);
}
const apiRequestMock = vi.fn(defaultApiRequest);
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (m: string, u: string, b?: unknown) => apiRequestMock(m, u, b) };
});
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));
const redirectSpy = vi.fn(async (_data: unknown) => {});
vi.mock("@/lib/companyReferralCheckout", () => ({ redirectCompanyReferralCheckout: (d: unknown) => redirectSpy(d) }));
vi.mock("wouter", () => ({ useLocation: () => ["/collective/membership", vi.fn()], Link: ({ children, ...rest }: { children?: unknown; href?: string; "data-testid"?: string }) => <a href={rest.href} data-testid={rest["data-testid"]}>{children as never}</a> }));

import MembershipPage from "@/pages/collective/MembershipPage";
import { ApiError } from "@/lib/queryClient";

const TIER_ADMIN = { slug: "individual-annual-2026", key: "collective.member_subscription.standard", amountMinor: 30000, currency: "USD", billingPeriod: "yearly", fromDb: true, source: "admin", packageId: "csc_pkg_individual" };
const PACKAGE = { packageId: "csc_pkg_individual", slug: "individual-annual-2026", label: "Individual investor — annual", unitAmount: 30000, currency: "USD", interval: "annual", available: true };
const PENDING_DUE = { kind: "membership_payment_due", chapterId: "chap_from_approval", memberCategory: "individual", applicationId: "app_1", membershipPrice: { amountMinor: 30000, currency: "USD", interval: "annual" }, payEndpoint: "/api/collective/membership/checkout" };

function mount(opts: {
  denialReason: string;
  pending: Record<string, unknown> | null;
  membershipStatus?: string;
  catalog?: "admin" | "env_fallback";
  me?: Fixture;
  fee?: Record<string, unknown> | null;
  isMember?: boolean;
  extra?: Record<string, Fixture>;
}) {
  routes.clear(); posts.length = 0; gets.length = 0;
  routes.set("/api/feature-flags", { body: { COLLECTIVE_ENABLED: true } });
  routes.set("/api/me/chapters", { body: { chapters: [{ id: "chap_from_me_chapters" }] } });
  routes.set("/api/collective/member-tier", { body: TIER_ADMIN });
  routes.set("/api/collective/membership/tiers", { body: opts.catalog === "admin" ? { ok: true, source: "admin", tiers: [PACKAGE] } : { ok: true, source: "env_fallback", tiers: [] } });
  routes.set("/api/collective/membership/me", opts.me ?? { body: { ok: true, chapterId: "chap_from_approval", membership: null } });
  routes.set("/api/collective/gate-state", { body: { ok: true, isMember: opts.isMember ?? false, accessAllowed: opts.isMember ?? false, denialReason: opts.isMember ? null : opts.denialReason, denialMessage: opts.isMember ? null : `server message for ${opts.denialReason}` } });
  routes.set("/api/collective/membership/detail", { body: { membership: null } });
  routes.set("/api/collective/applicant/me", { body: { ok: true, membershipStatus: opts.membershipStatus ?? (opts.pending ? "pending_payment" : "none"), memberCategory: "individual", chapterId: "chap_from_approval", applicationFee: opts.fee ?? null, pending: opts.pending } });
  routes.set("/api/collective/membership/checkout", { body: { ok: true, hostedPaymentPageUrl: "https://checkout.example.invalid/hp/xyz" } });
  routes.set("/api/collective/membership/activation/retry", { body: { ok: true, activation: "active" } });
  routes.set("/api/collective/me/payment-quote", { status: 403, body: { ok: false, error: "not_collective_member" } });
  routes.set("/api/collective/me/payment-entries", { status: 403, body: { ok: false, error: "not_collective_member" } });
  routes.set("/api/collective/me/invoices", { status: 403, body: { ok: false, error: "not_collective_member" } });
  routes.set("/api/price-display-policy", { body: { ok: true, policy: { monthlyDisplayAllowed: false, annualOffered: true, monthlyOffered: false, forbidX12Derivation: true, showMonthlyEquivalent: false, model: "flat_annual", updatedAt: null, unavailableReason: null, scopes: [] } } });
  routes.set("/api/collective/public-settings", { body: { ok: true, settings: { supportEmail: "scale@capavate.com" } } });
  for (const [k, v] of Object.entries(opts.extra ?? {})) routes.set(k, v);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });
  render(<QueryClientProvider client={qc}><MembershipPage /></QueryClientProvider>);
  return qc;
}
beforeEach(() => { redirectSpy.mockReset(); redirectSpy.mockImplementation(async () => {}); window.history.replaceState({}, "", "/collective/membership"); apiRequestMock.mockReset(); apiRequestMock.mockImplementation(defaultApiRequest); toastSpy.mockReset(); routes.clear(); });
afterEach(() => cleanup());

function withFakeLocation<T>(fn: () => Promise<T>): Promise<T> {
  const original = window.location;
  const fake = { ...original, origin: "http://localhost", _href: "http://localhost/collective/membership", search: "" } as Record<string, unknown>;
  Object.defineProperty(fake, "href", { configurable: true, get() { return fake._href as string; }, set(v: string) { fake._href = v; } });
  Object.defineProperty(window, "location", { configurable: true, value: fake });
  return fn().finally(() => Object.defineProperty(window, "location", { configurable: true, value: original }));
}

const FEE_PENDING = { chargeId: "cafc_1", amountMinor: 84000, currency: "USD", status: "pending", attempt: 1, hostedUrl: null, intentId: "int_fee_bound_1", failureReason: null };
const FEE_MOUNT = { denialReason: "application_fee_outstanding", pending: { kind: "application_fee_outstanding", payEndpoint: "/api/collective/applicant/fee/pay" }, fee: FEE_PENDING };
const HANDOFF = { intent_id: "int_new_1", client_secret: "cs_test_only", env: "demo", currency: "USD", successUrl: "http://localhost/collective/membership?status=success&intent_id=int_new_1" };
const unavailable = () => toastSpy.mock.calls.some((c) => (c[0] as { title?: string })?.title === "Payment page unavailable");

describe("A4 — personal application fee Pay", () => {
  async function clickPay() {
    const btn = await waitFor(() => screen.getByTestId("button-application-fee-pay"));
    fireEvent.click(btn);
    await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/applicant/fee/pay")).toBe(true));
  }
  it("sends no return address and hands the embedded checkout block to the provider checkout", async () => {
    mount({ ...FEE_MOUNT, extra: { "/api/collective/applicant/fee/pay": { body: { ok: true, hostedPaymentPageUrl: null, airwallex: HANDOFF } } } });
    await withFakeLocation(async () => {
      await clickPay();
      await waitFor(() => expect(redirectSpy).toHaveBeenCalledTimes(1));
    });
    const body = posts.find((p) => p.url === "/api/collective/applicant/fee/pay")!.body as Record<string, unknown>;
    expect(body.return_url).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain("{PAYMENT_INTENT_ID}");
    expect(redirectSpy.mock.calls[0][0]).toEqual({ airwallex: HANDOFF });
    expect(unavailable()).toBe(false);
  });
  it("goes to an absolute provider page when that is the answer", async () => {
    mount({ ...FEE_MOUNT, extra: { "/api/collective/applicant/fee/pay": { body: { ok: true, hostedPaymentPageUrl: "https://checkout.example.invalid/hp/abc", airwallex: null } } } });
    let href = "";
    await withFakeLocation(async () => {
      await clickPay();
      await waitFor(() => expect(window.location.href).toBe("https://checkout.example.invalid/hp/abc"));
      href = window.location.href;
    });
    expect(href).toBe("https://checkout.example.invalid/hp/abc");
    expect(redirectSpy).not.toHaveBeenCalled();
  });
  it("with neither a page nor a block, or a relative page, says the page could not be opened and navigates nowhere", async () => {
    mount({ ...FEE_MOUNT, extra: { "/api/collective/applicant/fee/pay": { body: { ok: true, hostedPaymentPageUrl: "/collective/membership/pay?intent_id=x", airwallex: null } } } });
    await withFakeLocation(async () => {
      await clickPay();
      await waitFor(() => expect(unavailable()).toBe(true));
      expect(window.location.href).toBe("http://localhost/collective/membership");
    });
  });
  it("a checkout that cannot start is the same sentence, not the helper's referral wording", async () => {
    redirectSpy.mockImplementation(async () => { throw new Error("The referral checkout was not ready. No payment has been confirmed."); });
    mount({ ...FEE_MOUNT, extra: { "/api/collective/applicant/fee/pay": { body: { ok: true, hostedPaymentPageUrl: null, airwallex: HANDOFF } } } });
    await withFakeLocation(async () => {
      await clickPay();
      await waitFor(() => expect(unavailable()).toBe(true));
    });
    expect(JSON.stringify(toastSpy.mock.calls)).not.toContain("referral");
  });
});

describe("A4 — the personal fee's purpose-marked return", () => {
  it("verifies the caller's own bound intent when the address carries no id", async () => {
    window.history.replaceState({}, "", "/collective/membership?status=success&purpose=application_fee");
    mount({ ...FEE_MOUNT, extra: { "/api/collective/membership/verify": { body: { ok: true, kind: "application_fee", membershipStatus: "pending_payment" } } } });
    await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/verify")).toBe(true));
    expect((posts.find((p) => p.url === "/api/collective/membership/verify")!.body as { intent_id: string }).intent_id).toBe("int_fee_bound_1");
    expect(window.location.search).toBe("");
  });
  it("prefers a real id the provider appended, and ignores a placeholder", async () => {
    window.history.replaceState({}, "", "/collective/membership?status=success&purpose=application_fee&payment_intent_id=int_appended_9");
    mount({ ...FEE_MOUNT, extra: { "/api/collective/membership/verify": { body: { ok: true, kind: "application_fee", membershipStatus: "pending_payment" } } } });
    await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/verify")).toBe(true));
    expect((posts.find((p) => p.url === "/api/collective/membership/verify")!.body as { intent_id: string }).intent_id).toBe("int_appended_9");
  });
  it("verifies nothing when there is neither an appended id nor a bound intent", async () => {
    window.history.replaceState({}, "", "/collective/membership?status=success&purpose=application_fee&id={PAYMENT_INTENT_ID}");
    mount({ ...FEE_MOUNT, fee: { ...FEE_PENDING, intentId: null }, extra: { "/api/collective/membership/verify": { body: { ok: true } } } });
    await waitFor(() => expect(screen.getByTestId("button-application-fee-pay")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 50));
    expect(posts.some((p) => p.url === "/api/collective/membership/verify")).toBe(false);
  });
});

describe("A5 — membership dues Pay", () => {
  async function clickDues() {
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-individual-annual-2026"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(false));
    fireEvent.click(btn);
    await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/checkout")).toBe(true));
  }
  const DUE = { denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin" as const };
  it("sends no success address and hands the block to the provider checkout", async () => {
    mount({ ...DUE, extra: { "/api/collective/membership/checkout": { body: { ok: true, checkout_url: null, airwallex: HANDOFF } } } });
    await withFakeLocation(async () => {
      await clickDues();
      await waitFor(() => expect(redirectSpy).toHaveBeenCalledTimes(1));
    });
    const body = posts.find((p) => p.url === "/api/collective/membership/checkout")!.body as Record<string, unknown>;
    expect(body.success_url).toBeUndefined();
    expect(String(body.cancel_url)).toContain("/collective/membership?status=cancelled");
    expect(redirectSpy.mock.calls[0][0]).toEqual({ airwallex: HANDOFF });
  });
  it("goes to the provider page in checkout_url", async () => {
    mount({ ...DUE, extra: { "/api/collective/membership/checkout": { body: { ok: true, checkout_url: "https://checkout.example.invalid/hp/xyz", airwallex: null } } } });
    await withFakeLocation(async () => {
      await clickDues();
      await waitFor(() => expect(window.location.href).toBe("https://checkout.example.invalid/hp/xyz"));
    });
  });
  it("with no hand-off it says so and never navigates to a relative or success address", async () => {
    mount({ ...DUE, extra: { "/api/collective/membership/checkout": { body: { ok: true, checkout_url: null, successUrl: "/collective/membership?status=success&intent_id=int_x", airwallex: null } } } });
    await withFakeLocation(async () => {
      await clickDues();
      await waitFor(() => expect(unavailable()).toBe(true));
      expect(window.location.href).toBe("http://localhost/collective/membership");
    });
  });
  it("a checkout that cannot start says the payment page could not be opened", async () => {
    redirectSpy.mockImplementation(async () => { throw new Error("The referral checkout was not ready. No payment has been confirmed."); });
    mount({ ...DUE, extra: { "/api/collective/membership/checkout": { body: { ok: true, checkout_url: null, airwallex: HANDOFF } } } });
    await withFakeLocation(async () => {
      await clickDues();
      await waitFor(() => expect(unavailable()).toBe(true));
    });
  });
  it("PAYMENT_ALREADY_RECEIVED without an id refreshes the membership read too", async () => {
    const qc = mount({ ...DUE, extra: { "/api/collective/membership/checkout": { status: 409, body: { ok: false, error: "PAYMENT_ALREADY_RECEIVED", message: "Your earlier payment was received." } } } });
    const spy = vi.spyOn(qc, "invalidateQueries");
    await withFakeLocation(async () => { await clickDues(); });
    await waitFor(() => expect(spy.mock.calls.some((c) => JSON.stringify(c[0]).includes("/api/collective/membership/me"))).toBe(true));
  });
});

/* Release 26.94.0 fold (item 8): the personal fee's outcome is its own authoritative state; each return candidate is
   checked on its own; the fallback is the bound personal fee only; a read failure keeps a "Check again" path; a
   transport error is never an invitation to pay again; Pay finding the fee settled shows the confirmed outcome. */
describe("item 8 — personal fee return and the membership toasts", () => {
  const VERIFY = "/api/collective/membership/verify";
  const titles = () => toastSpy.mock.calls.map((c) => String((c[0] as { title?: string })?.title ?? ""));
  const returnTo = (q: string) => window.history.replaceState({}, "", `/collective/membership?status=success&purpose=application_fee${q}`);
  const verified = () => posts.filter((p) => p.url === VERIFY).map((p) => (p.body as { intent_id: string }).intent_id);

  for (const [label, fee, membershipStatus, expected] of [
    ["unpaid", { status: "pending" }, "pending_payment", "Payment not confirmed yet"],
    ["terminal", { status: "failed" }, "pending_payment", "Application-fee payment not completed"],
    ["paid but held", { status: "succeeded" }, "pending_payment", "Payment received, not activated yet" /* pin moved: post-build P3 replaced the long dash with a comma */],
    ["active", { status: "succeeded" }, "active", "Membership activated"],
  ] as const) {
    it(`${label}: the toast follows the fee's own state`, async () => {
      returnTo("");
      /* Second fold (F6) pin move: "not completed" now needs the provider's own latest answer (providerOutcome). */
      mount({ ...FEE_MOUNT, extra: { [VERIFY]: { body: { ok: true, kind: "application_fee", applicationFee: fee, membershipStatus, ...(label === "terminal" ? { providerOutcome: "not_completed" } : {}) } } } });
      await waitFor(() => expect(titles()).toContain(expected));
      expect(titles()).not.toContain("Payment received — confirming");
      if (label === "unpaid" || label === "terminal") expect(titles().join(" ")).not.toMatch(/received/i);
    });
  }

  it("a bad payment_intent_id does not mask a usable id", async () => {
    returnTo("&payment_intent_id=%7Bbad%7D&id=%20int_ok_2%20");
    mount({ ...FEE_MOUNT, extra: { [VERIFY]: { body: { ok: true, kind: "application_fee", applicationFee: { status: "pending" }, membershipStatus: "pending_payment" } } } });
    await waitFor(() => expect(verified()).toEqual(["int_ok_2"]));
  });

  it("only the bound personal fee is the fallback (a presentation fee's intent is not used)", async () => {
    returnTo("");
    mount({ ...FEE_MOUNT, fee: { ...FEE_PENDING, purpose: "application" }, extra: { [VERIFY]: { body: { ok: true } } } });
    await waitFor(() => expect(gets.some((g) => g.startsWith("/api/collective/applicant/me"))).toBe(true));
    await new Promise((r) => setTimeout(r, 50));
    expect(verified()).toEqual([]);
  });

  it("the applicant read fails: the return marker is kept and Check again repeats the read, then verifies", async () => {
    returnTo("");
    mount({ ...FEE_MOUNT, extra: { "/api/collective/applicant/me": { status: 500, body: { error: "unavailable" } }, [VERIFY]: { body: { ok: true, kind: "application_fee", applicationFee: { status: "succeeded" }, membershipStatus: "active" } } } });
    await waitFor(() => expect(screen.getByTestId("card-fee-return-unread")).toBeTruthy());
    expect(window.location.search).toContain("purpose=application_fee");
    expect(verified()).toEqual([]);
    routes.set("/api/collective/applicant/me", { body: { ok: true, membershipStatus: "pending_payment", memberCategory: "individual", chapterId: "chap_from_approval", applicationFee: FEE_PENDING, pending: FEE_MOUNT.pending } });
    fireEvent.click(screen.getByTestId("button-fee-return-check-again"));
    await waitFor(() => expect(verified()).toEqual(["int_fee_bound_1"]));
    await waitFor(() => expect(titles()).toContain("Membership activated"));
    expect(screen.queryByTestId("card-fee-return-unread")).toBeNull();
  });

  it("a transport error on the check offers Check again, never a new payment", async () => {
    returnTo("&id=int_ok_3");
    mount({ ...FEE_MOUNT, extra: { [VERIFY]: { status: 502, body: { error: "gateway_retrieve_failed" } } } });
    await waitFor(() => expect(screen.getByTestId("card-fee-return-unread")).toBeTruthy());
    expect(titles()).not.toContain("Activation pending");
    expect(screen.getByTestId("text-fee-return-unread").textContent).toContain("Do not pay again");
    routes.set(VERIFY, { body: { ok: true, kind: "application_fee", applicationFee: { status: "pending" }, membershipStatus: "pending_payment" } });
    fireEvent.click(screen.getByTestId("button-fee-return-check-again"));
    await waitFor(() => expect(verified()).toEqual(["int_ok_3", "int_ok_3"]));
    await waitFor(() => expect(titles()).toContain("Payment not confirmed yet"));
  });

  it("Pay finds the fee already settled: the views are refreshed and the confirmed outcome is shown", async () => {
    mount({ ...FEE_MOUNT, extra: { "/api/collective/applicant/fee/pay": { status: 409, body: { error: "APPLICATION_FEE_ALREADY_SETTLED", message: "The application fee is already settled." } } } });
    const btn = await waitFor(() => screen.getByTestId("button-application-fee-pay"));
    const before = gets.filter((g) => g.startsWith("/api/collective/gate-state")).length;
    fireEvent.click(btn);
    await waitFor(() => expect(titles()).toContain("Application fee already paid"));
    const call = toastSpy.mock.calls.find((c) => (c[0] as { title?: string }).title === "Application fee already paid")![0] as { variant?: string };
    expect(call.variant).toBeUndefined();
    await waitFor(() => expect(gets.filter((g) => g.startsWith("/api/collective/gate-state")).length).toBeGreaterThan(before));
  });

  /* Release 26.94.0 second fold (F6). */
  it("F6: a failed row whose latest provider answer is open is not 'did not complete'; Check again stays", async () => {
    returnTo("&id=int_f6_open");
    mount({ ...FEE_MOUNT, extra: { [VERIFY]: { body: { ok: true, kind: "application_fee", applicationFee: { status: "failed" }, membershipStatus: "pending_payment", settledAs: null, providerOutcome: "open" } } } });
    await waitFor(() => expect(titles()).toContain("Payment not confirmed yet"));
    expect(titles()).not.toContain("Application-fee payment not completed");
    expect(screen.getByTestId("text-fee-return-unread").textContent).toContain("Select Check again");
    fireEvent.click(screen.getByTestId("button-fee-return-check-again"));
    await waitFor(() => expect(verified()).toEqual(["int_f6_open", "int_f6_open"]));
  });

  it("F6: a waiver on return says waived, never 'Payment received'", async () => {
    returnTo("&id=int_f6_w");
    mount({ ...FEE_MOUNT, extra: { [VERIFY]: { body: { ok: true, kind: "application_fee", applicationFee: { status: "waived" }, membershipStatus: "pending_payment", settledAs: "waived", providerOutcome: null } } } });
    await waitFor(() => expect(titles()).toContain("Application fee waived"));
    expect(titles().join(" ")).not.toMatch(/received/i);
  });

  it("F6: Pay finds the fee waived: 'Application fee waived', not 'already paid'", async () => {
    mount({ ...FEE_MOUNT, extra: { "/api/collective/applicant/fee/pay": { status: 409, body: { error: "APPLICATION_FEE_ALREADY_SETTLED", message: "The application fee is already settled.", details: { settledAs: "waived" } } } } });
    fireEvent.click(await waitFor(() => screen.getByTestId("button-application-fee-pay")));
    await waitFor(() => expect(titles()).toContain("Application fee waived"));
    expect(titles()).not.toContain("Application fee already paid");
  });

  it("F6: the script return (intent_id) keeps its marker and the same-id Check again on a transient error", async () => {
    window.history.replaceState({}, "", "/collective/membership?status=success&intent_id=int_f6_s");
    mount({ ...FEE_MOUNT, extra: { [VERIFY]: { status: 502, body: { error: "gateway_retrieve_failed" } } } });
    await waitFor(() => expect(screen.getByTestId("card-fee-return-unread")).toBeTruthy());
    expect(window.location.search).toContain("intent_id=int_f6_s");
    expect(titles()).not.toContain("Activation pending");
    routes.set(VERIFY, { body: { ok: true, kind: "application_fee", applicationFee: { status: "succeeded" }, membershipStatus: "active", settledAs: "paid", providerOutcome: "paid" } });
    fireEvent.click(screen.getByTestId("button-fee-return-check-again"));
    await waitFor(() => expect(verified()).toEqual(["int_f6_s", "int_f6_s"]));
    await waitFor(() => expect(titles()).toContain("Membership activated"));
    expect(window.location.search).not.toContain("intent_id");
  });

  it("F6: the script return's non-transient refusal ends as before (toast, marker removed)", async () => {
    window.history.replaceState({}, "", "/collective/membership?status=success&intent_id=int_f6_r");
    mount({ ...FEE_MOUNT, extra: { [VERIFY]: { status: 404, body: { error: "intent_not_found" } } } });
    await waitFor(() => expect(titles()).toContain("Activation pending"));
    expect(screen.queryByTestId("card-fee-return-unread")).toBeNull();
    expect(window.location.search).not.toContain("intent_id");
  });
});

/* Release 26.94.0 third fold (G5a): a successful check clears the same-id card before its answer is read. */
describe("third fold G5a: a successful check clears the Check again card", () => {
  const VERIFY = "/api/collective/membership/verify";
  const titles = () => toastSpy.mock.calls.map((c) => String((c[0] as { title?: string })?.title ?? ""));
  const verified = () => posts.filter((p) => p.url === VERIFY).map((p) => (p.body as { intent_id: string }).intent_id);

  it("dues: a transient failure shows the card; the next check succeeds and the card is gone", async () => {
    window.history.replaceState({}, "", "/collective/membership?status=success&intent_id=int_g5_dues");
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, extra: { [VERIFY]: { status: 502, body: { error: "gateway_retrieve_failed" } } } });
    await waitFor(() => expect(screen.getByTestId("card-fee-return-unread")).toBeTruthy());
    routes.set(VERIFY, { body: { ok: true, activation: "active", publication: "complete" } });
    fireEvent.click(screen.getByTestId("button-fee-return-check-again"));
    await waitFor(() => expect(verified()).toEqual(["int_g5_dues", "int_g5_dues"]));
    await waitFor(() => expect(titles()).toContain("Membership activated"));
    expect(screen.queryByTestId("card-fee-return-unread")).toBeNull();
  });

  it("dues: an activation held after a failure also clears the card", async () => {
    window.history.replaceState({}, "", "/collective/membership?status=success&intent_id=int_g5_held");
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, extra: { [VERIFY]: { status: 502, body: { error: "gateway_retrieve_failed" } } } });
    await waitFor(() => expect(screen.getByTestId("card-fee-return-unread")).toBeTruthy());
    routes.set(VERIFY, { body: { ok: true, activation: "held", message: "held for a reason" } });
    fireEvent.click(screen.getByTestId("button-fee-return-check-again"));
    await waitFor(() => expect(titles()).toContain("Payment received — activation on hold"));
    expect(screen.queryByTestId("card-fee-return-unread")).toBeNull();
  });

  it("personal fee: a failure then a paid answer clears the card; an unconfirmed answer opens it again", async () => {
    window.history.replaceState({}, "", "/collective/membership?status=success&purpose=application_fee&id=int_g5_fee");
    mount({ ...FEE_MOUNT, extra: { [VERIFY]: { status: 502, body: { error: "gateway_retrieve_failed" } } } });
    await waitFor(() => expect(screen.getByTestId("card-fee-return-unread")).toBeTruthy());
    routes.set(VERIFY, { body: { ok: true, kind: "application_fee", applicationFee: { status: "pending" }, membershipStatus: "pending_payment", settledAs: null, providerOutcome: "open" } });
    fireEvent.click(screen.getByTestId("button-fee-return-check-again"));
    await waitFor(() => expect(titles()).toContain("Payment not confirmed yet"));
    expect(screen.getByTestId("card-fee-return-unread")).toBeTruthy();
    routes.set(VERIFY, { body: { ok: true, kind: "application_fee", applicationFee: { status: "succeeded" }, membershipStatus: "active", settledAs: "paid", providerOutcome: "paid" } });
    fireEvent.click(screen.getByTestId("button-fee-return-check-again"));
    await waitFor(() => expect(titles()).toContain("Membership activated"));
    expect(screen.queryByTestId("card-fee-return-unread")).toBeNull();
  });
});
