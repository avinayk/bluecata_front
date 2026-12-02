/**
 * Wave D integration (release 26.94.0): MembershipPage.tsx after group A's payment hand-off and group C's
 * administrator view were merged into one component. An ordinary member or applicant still has a working Pay
 * button (the application fee and the membership dues), and an administrator without a membership of their own
 * sees the administrator wording in place of the member sentences. Same HTTP boundary as the two group tests
 * (wd_a_membership_pay_handoff_dom.test.tsx, wd_c2_membership_admin_view_dom.test.tsx).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Fixture = { status?: undefined; body: Record<string, unknown> | null } | { status: number; body: Record<string, unknown> };
const routes = new Map<string, Fixture>();
const posts: Array<{ url: string; body: unknown }> = [];
async function apiRequest(method: string, url: string, body?: unknown) {
  if (method === "POST") posts.push({ url, body });
  const exact = routes.get(url);
  const hit = exact ?? Array.from(routes.entries()).find(([p]) => url === p || url.startsWith(`${p}?`))?.[1];
  if (!hit) throw new Error(`test: no fixture registered for ${url}`);
  if (hit.status !== undefined) throw new ApiError(hit.status, String(hit.body.message ?? "refused"), String(hit.body.error ?? ""), hit.body);
  return { ok: true, json: async () => hit.body } as unknown as Response;
}
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (m: string, u: string, b?: unknown) => apiRequest(m, u, b) };
});
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => {} }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
const redirectSpy = vi.fn(async (_data: unknown) => {});
vi.mock("@/lib/companyReferralCheckout", () => ({ redirectCompanyReferralCheckout: (d: unknown) => redirectSpy(d) }));
vi.mock("wouter", () => ({
  useLocation: () => ["/collective/membership", vi.fn()],
  Link: ({ children, ...rest }: { children?: unknown; href?: string; "data-testid"?: string }) => <a href={rest.href} data-testid={rest["data-testid"]}>{children as never}</a>,
}));

import MembershipPage from "@/pages/collective/MembershipPage";
import { ApiError } from "@/lib/queryClient";
import { COLLECTIVE_WAVE_D_SEED } from "@/lib/collectiveCopy.waveD.generated";

const ADMIN_VIEW = COLLECTIVE_WAVE_D_SEED["collective.membership.admin_view"];
const CHAPTER_SENTENCE = "A chapter has to be chosen before membership details can be shown. An administrator sets the chapter.";
const TIER = { slug: "individual-annual-2026", key: "collective.member_subscription.standard", amountMinor: 30000, currency: "USD", billingPeriod: "yearly", fromDb: true, source: "admin", packageId: "csc_pkg_individual" };
const PACKAGE = { packageId: "csc_pkg_individual", slug: "individual-annual-2026", label: "Individual investor, annual", unitAmount: 30000, currency: "USD", interval: "annual", available: true };
const PENDING_DUE = { kind: "membership_payment_due", chapterId: "chap_one", memberCategory: "individual", applicationId: "app_1", membershipPrice: { amountMinor: 30000, currency: "USD", interval: "annual" }, payEndpoint: "/api/collective/membership/checkout" };
const FEE_PENDING = { chargeId: "cafc_1", amountMinor: 84000, currency: "USD", status: "pending", attempt: 1, hostedUrl: null, intentId: "int_fee_1", failureReason: null };
const HANDOFF = { intent_id: "int_new_1", client_secret: "cs_test_only", env: "demo", currency: "USD", successUrl: "http://localhost/collective/membership?status=success&intent_id=int_new_1" };

function mount(opts: { gate: Record<string, unknown>; chapters: Array<{ id: string }>; pending?: Record<string, unknown> | null; fee?: Record<string, unknown> | null; membershipStatus?: string }) {
  routes.clear(); posts.length = 0;
  const member = opts.gate.isMember === true;
  routes.set("/api/feature-flags", { body: { COLLECTIVE_ENABLED: true } });
  routes.set("/api/collective/gate-state", { body: opts.gate });
  routes.set("/api/me/chapters", { body: { chapters: opts.chapters } });
  routes.set("/api/collective/member-tier", { body: TIER });
  routes.set("/api/collective/membership/tiers", { body: { ok: true, source: "admin", tiers: [PACKAGE] } });
  routes.set("/api/collective/membership/me", { body: { ok: true, chapterId: opts.chapters[0]?.id ?? null, membership: null } });
  routes.set("/api/collective/membership/detail", { body: { membership: null } });
  routes.set("/api/collective/applicant/me", { body: { ok: true, membershipStatus: opts.membershipStatus ?? (opts.pending ? "pending_payment" : "none"), memberCategory: "individual", chapterId: "chap_one", applicationFee: opts.fee ?? null, pending: opts.pending ?? null } });
  routes.set("/api/collective/membership/checkout", { body: { ok: true, checkout_url: null, airwallex: HANDOFF } });
  routes.set("/api/collective/applicant/fee/pay", { body: { ok: true, hostedPaymentPageUrl: null, airwallex: HANDOFF } });
  const memberOnly = { status: 403, body: { ok: false, error: "not_collective_member" } };
  routes.set("/api/collective/me/payment-quote", member ? { body: { ok: true, quoteOnly: true, tier: "standard", lines: [], byCurrency: {} } } : memberOnly);
  routes.set("/api/collective/me/payment-entries", member ? { body: { ok: true, entries: [], byCurrency: {}, total: 0 } } : memberOnly);
  routes.set("/api/collective/me/invoices", member ? { body: { ok: true, invoices: [], total: 0 } } : memberOnly);
  routes.set("/api/price-display-policy", { body: { ok: true, policy: { monthlyDisplayAllowed: false, annualOffered: true, monthlyOffered: false, forbidX12Derivation: true, showMonthlyEquivalent: false, model: "flat_annual", updatedAt: null, unavailableReason: null, scopes: [] } } });
  routes.set("/api/collective/public-settings", { body: { ok: true, settings: { supportEmail: "scale@capavate.com" } } });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });
  render(<QueryClientProvider client={qc}><MembershipPage /></QueryClientProvider>);
}
async function subscribeButton(): Promise<HTMLButtonElement> {
  const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-individual-annual-2026"))) as HTMLButtonElement;
  await new Promise((r) => setTimeout(r, 50));
  return btn;
}

beforeEach(() => { redirectSpy.mockReset(); redirectSpy.mockImplementation(async () => {}); window.history.replaceState({}, "", "/collective/membership"); });
afterEach(() => cleanup());

const MEMBER = { ok: true, isMember: true, accessAllowed: true, denialReason: null, denialMessage: null };
const ADMIN_NO_MEMBERSHIP = { ...MEMBER, adminWithoutMembership: true };

describe("membership page after the Wave D merge", () => {
  it("an ordinary member with a chapter has an open Subscribe button and no administrator wording", async () => {
    mount({ gate: MEMBER, chapters: [{ id: "chap_one" }] });
    const btn = await subscribeButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    expect(screen.queryByTestId("membership-admin-view")).toBeNull();
    expect(document.body.textContent).not.toContain(ADMIN_VIEW.body);
  });

  it("an ordinary applicant whose membership dues are due can select Pay, and it starts the checkout", async () => {
    mount({ gate: { ok: true, isMember: false, accessAllowed: false, denialReason: "membership_payment_due", denialMessage: "server message" }, chapters: [{ id: "chap_one" }], pending: PENDING_DUE });
    const btn = await subscribeButton();
    await waitFor(() => expect(btn.disabled).toBe(false));
    fireEvent.click(btn);
    await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/checkout")).toBe(true));
    await waitFor(() => expect(redirectSpy).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("membership-admin-view")).toBeNull();
  });

  it("an ordinary applicant with the application fee outstanding has the Pay button, and it starts the fee checkout", async () => {
    mount({ gate: { ok: true, isMember: false, accessAllowed: false, denialReason: "application_fee_outstanding", denialMessage: "server message" }, chapters: [{ id: "chap_one" }], pending: { kind: "application_fee_outstanding", payEndpoint: "/api/collective/applicant/fee/pay" }, fee: FEE_PENDING });
    const pay = (await waitFor(() => screen.getByTestId("button-application-fee-pay"))) as HTMLButtonElement;
    expect(pay.disabled).toBe(false);
    fireEvent.click(pay);
    await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/applicant/fee/pay")).toBe(true));
    expect(screen.queryByTestId("membership-admin-view")).toBeNull();
  });

  it("an administrator without a membership sees the administrator wording in place of the member sentences", async () => {
    mount({ gate: ADMIN_NO_MEMBERSHIP, chapters: [{ id: "chap_one" }] });
    await subscribeButton();
    await waitFor(() => expect(screen.getByTestId("membership-admin-view-title").textContent).toBe(ADMIN_VIEW.title));
    expect(screen.getByTestId("membership-admin-view-body").textContent).toBe(ADMIN_VIEW.body);
    expect(screen.queryByTestId("text-active-no-billing")).toBeNull();
  });

  it("an administrator without a membership or chapter sees the administrator wording, not the chapter sentence", async () => {
    mount({ gate: ADMIN_NO_MEMBERSHIP, chapters: [] });
    await subscribeButton();
    await waitFor(() => expect(screen.getByTestId("membership-admin-view-body").textContent).toBe(ADMIN_VIEW.body));
    expect(screen.queryByTestId("membership-chapter-required")).toBeNull();
    expect(document.body.textContent).not.toContain(CHAPTER_SENTENCE);
  });
});
