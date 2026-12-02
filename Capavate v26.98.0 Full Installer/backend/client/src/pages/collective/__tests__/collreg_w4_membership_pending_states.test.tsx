/**
 * Collective registration W4 (16 Nov 2026) — MembershipPage for an approved applicant.
 *
 * Pre-flight R2 4.1 / addendum D1–D3: the page reads the server's classification of a
 * `pending_payment` row (`applicant/me.pending.kind`, gate-state `denialReason`) and renders ONE
 * state per kind: membership payment due (price from member-tier for the applicant's category,
 * Pay membership posts `{ package_id, chapter_id }` with the approval's chapter), payment received
 * but activation pending (Retry posts the server-named endpoint), incomplete approval record
 * (nothing payable), application fee outstanding (unchanged banner). The "not a member — apply"
 * notice and the "no fee charge on record — contact support" sentence are withheld in those
 * states; an application under review is told so without an apply link. Checkout refusals are
 * titled by code with the server's sentence; a held activation is never announced as "You're in".
 * Same HTTP boundary as pp2669_b1b_membership_pending_payment_dom.test.tsx.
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
beforeEach(() => { apiRequestMock.mockReset(); apiRequestMock.mockImplementation(defaultApiRequest); toastSpy.mockReset(); routes.clear(); });
afterEach(() => cleanup());

function withFakeLocation<T>(fn: () => Promise<T>): Promise<T> {
  const original = window.location;
  const fake = { ...original, origin: "http://localhost", _href: "http://localhost/collective/membership", search: "" } as Record<string, unknown>;
  Object.defineProperty(fake, "href", { configurable: true, get() { return fake._href as string; }, set(v: string) { fake._href = v; } });
  Object.defineProperty(window, "location", { configurable: true, value: fake });
  return fn().finally(() => Object.defineProperty(window, "location", { configurable: true, value: original }));
}

describe("W4 4.1 — membership payment due", () => {
  it("shows the approval card with the published price for the applicant's category, withholds the apply notice and the fee-missing alert, and reads the catalogue", async () => {
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin" });
    await waitFor(() => expect(screen.getByTestId("membership-due-card")).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId("text-membership-due").textContent).toContain("$300"));
    expect(screen.getByTestId("text-membership-due").textContent).toContain("There is no application fee");
    expect(screen.queryByTestId("collective-not-member-notice")).toBeNull();
    expect(screen.queryByTestId("application-fee-banner")).toBeNull();
    expect(screen.queryByTestId("application-fee-missing")).toBeNull();
    expect(gets.some((u) => u.startsWith("/api/collective/membership/tiers"))).toBe(true);
    expect(gets.some((u) => u === "/api/collective/member-tier?category=individual")).toBe(true);
    /* Member-only reads stay closed for an approved payer (D3). */
    expect(gets.some((u) => u.startsWith("/api/collective/membership/detail"))).toBe(false);
  });

  it("Pay membership on a package card posts package_id and the chapter the approval recorded (not /me/chapters[0])", async () => {
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin" });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-individual-annual-2026"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(false));
    expect(btn.textContent).toBe("Pay membership");
    await withFakeLocation(async () => {
      fireEvent.click(btn);
      await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/checkout")).toBe(true));
    });
    const body = posts.find((p) => p.url === "/api/collective/membership/checkout")!.body as Record<string, unknown>;
    expect(body.package_id).toBe("csc_pkg_individual");
    expect(body.chapter_id).toBe("chap_from_approval");
    expect(body.tier).toBeUndefined();
  });

  it("on the canonical card the approved payer pays the published package behind member-tier, never the legacy tier body", async () => {
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "env_fallback" });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(false));
    expect(btn.textContent).toBe("Pay membership");
    expect(screen.getByTestId("subscribe-unavailable-note-standard").textContent).toContain("no application fee is charged");
    await withFakeLocation(async () => {
      fireEvent.click(btn);
      await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/checkout")).toBe(true));
    });
    const body = posts.find((p) => p.url === "/api/collective/membership/checkout")!.body as Record<string, unknown>;
    expect(body.package_id).toBe("csc_pkg_individual");
    expect(body.tier).toBeUndefined();
  });

  it("a package the provider cannot sell (available: false) is closed and says why, instead of inviting payment", async () => {
    mount({
      denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin",
      extra: { "/api/collective/membership/tiers": { body: { ok: true, source: "admin", tiers: [{ ...PACKAGE, available: false }] } } },
    });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-individual-annual-2026"))) as HTMLButtonElement;
    /* PIN MOVE (lead, phase 4): 0321 seeds collective.membership.action.payment_unavailable as "Payment unavailable" (Group A's table). */
    await waitFor(() => expect(btn.textContent).toBe("Payment unavailable"));
    expect(btn.disabled).toBe(true);
    const note = screen.getByTestId("subscribe-unavailable-note-individual-annual-2026").textContent ?? "";
    expect(note).toContain("cannot be paid right now");
    expect(note).toContain("Nothing is charged");
    expect(note).not.toContain("Paying the membership activates it");
  });

  it("a checkout refusal is titled by its code and carries the server's sentence; nothing is paid", async () => {
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin" });
    routes.set("/api/collective/membership/checkout", { status: 409, body: { ok: false, error: "PAYMENT_ALREADY_RECEIVED", message: "Your earlier payment was received, so no new payment was started. If your membership is not active yet, use the activation retry." } });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-individual-annual-2026"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(false));
    fireEvent.click(btn);
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const t = toastSpy.mock.calls[0][0];
    expect(t.variant).toBe("destructive");
    expect(t.title).toBe("Your earlier payment was received — nothing new was charged");
    expect(t.description).toContain("use the activation retry");
  });

  it("PAYMENT_ALREADY_RECEIVED with the server-named intent puts that intent through the verifier (no new payment, no dead end)", async () => {
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin",
      extra: { "/api/collective/membership/verify": { body: { ok: true, membership: { status: "active" }, activation: "active", publication: "complete" } } } });
    routes.set("/api/collective/membership/checkout", { status: 409, body: { ok: false, error: "PAYMENT_ALREADY_RECEIVED", message: "Your earlier payment was received, so no new payment was started.", paymentIntentId: "int_prior_77", retryEndpoint: "/api/collective/membership/activation/retry" } });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-individual-annual-2026"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(false));
    fireEvent.click(btn);
    await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/verify")).toBe(true));
    const verifyBody = posts.find((p) => p.url === "/api/collective/membership/verify")!.body as Record<string, unknown>;
    expect(verifyBody.intent_id).toBe("int_prior_77");
    await waitFor(() => expect(toastSpy.mock.calls.some((c) => c[0].title === "Membership activated")).toBe(true));
    /* Exactly one checkout attempt; the refusal did not loop into a second one. */
    expect(posts.filter((p) => p.url === "/api/collective/membership/checkout").length).toBe(1);
  });

  it("a package-resolver refusal without a server sentence is titled and explained, and the package reads are refreshed", async () => {
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin" });
    routes.set("/api/collective/membership/checkout", { status: 400, body: { ok: false, error: "package_not_live" } });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-individual-annual-2026"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(false));
    const tiersReadsBefore = gets.filter((u) => u.startsWith("/api/collective/membership/tiers")).length;
    fireEvent.click(btn);
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const t = toastSpy.mock.calls[0][0];
    expect(t.title).toBe("That membership package is no longer published");
    expect(t.description).toContain("Nothing was charged");
    expect(t.description).not.toMatch(/Some of the information was invalid/);
    await waitFor(() => expect(gets.filter((u) => u.startsWith("/api/collective/membership/tiers")).length).toBeGreaterThan(tiersReadsBefore));
  });

  it("package_category_mismatch keeps the server's own sentence", async () => {
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin" });
    routes.set("/api/collective/membership/checkout", { status: 400, body: { ok: false, error: "package_category_mismatch", message: "This package is sold to the 'fund' category; your membership category is 'individual'." } });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-individual-annual-2026"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(false));
    fireEvent.click(btn);
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0].title).toBe("Package is for a different member category");
    expect(toastSpy.mock.calls[0][0].description).toContain("sold to the 'fund' category");
  });

  it("a changed published price is disclosed beside the price recorded at approval, with the currency code and both billing periods", async () => {
    mount({ denialReason: "membership_payment_due", pending: { ...PENDING_DUE, membershipPrice: { amountMinor: 25000, currency: "USD", interval: "annual" } }, catalog: "admin" });
    await waitFor(() => expect(screen.getByTestId("text-membership-price-changed")).toBeTruthy());
    const text = screen.getByTestId("text-membership-price-changed").textContent ?? "";
    expect(text).toContain("$250.00 USD per year");
    expect(text).toContain("$300.00 USD per year");
    expect(text).toContain("You pay the published price and billing period shown here");
  });

  it("a changed billing period at the same amount is disclosed too", async () => {
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin",
      extra: { "/api/collective/member-tier?category=individual": { body: { ...TIER_ADMIN, billingPeriod: "monthly" } } } });
    await waitFor(() => expect(screen.getByTestId("text-membership-price-changed")).toBeTruthy());
    const text = screen.getByTestId("text-membership-price-changed").textContent ?? "";
    expect(text).toContain("per year");
    expect(text).toContain("per month");
  });

  it("the due card shows the exact published amount with its currency code (no rounding)", async () => {
    mount({ denialReason: "membership_payment_due", pending: { ...PENDING_DUE, membershipPrice: { amountMinor: 30050, currency: "USD", interval: "annual" } }, catalog: "admin",
      extra: { "/api/collective/member-tier?category=individual": { body: { ...TIER_ADMIN, amountMinor: 30050 } } } });
    await waitFor(() => expect(screen.getByTestId("text-membership-due").textContent).toContain("$300.50 USD"));
    expect(screen.getByTestId("text-membership-due").textContent).not.toContain("$301");
    expect(screen.getByTestId("text-membership-due").textContent).toContain("Nothing is charged until you choose to pay");
  });

  it("the due card does not invite payment when no package is payable (provider not configured)", async () => {
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin",
      extra: { "/api/collective/membership/tiers": { body: { ok: true, source: "admin", airwallexConfigured: false, tiers: [{ ...PACKAGE, available: false }] } } } });
    await waitFor(() => expect(screen.getByTestId("text-membership-due").textContent).toContain("Payment is not available right now"));
    expect(screen.getByTestId("text-membership-due").textContent).toContain("payment provider is not configured");
    expect(screen.getByTestId("text-membership-due").textContent).not.toContain("Choose the package below to pay");
  });

  it("the pay controls stay closed and no checkout body is posted while the approval record (chapter) is still loading", async () => {
    let release: (() => void) | null = null;
    const gate = new Promise<void>((r) => { release = r; });
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin" });
    /* Replace the applicant read with one that does not answer until released. */
    apiRequestMock.mockImplementation(async (method: string, url: string, body?: unknown) => {
      if (method === "POST") posts.push({ url, body });
      if (method === "GET") gets.push(url);
      if (url === "/api/collective/applicant/me") { await gate; }
      const fx: Fixture | undefined = routes.get(url) ?? Array.from(routes.entries()).find(([prefix]) => url.startsWith(`${prefix}?`))?.[1];
      if (!fx) throw new Error(`test: no fixture registered for ${url}`);
      const refusal = isRefusal(fx);
      if (refusal) throw new ApiError(refusal.status, String(refusal.body.message ?? "refused"), String(refusal.body.error ?? ""), refusal.body);
      return { ok: true, json: async () => fx.body } as unknown as Response;
    });
    cleanup();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });
    render(<QueryClientProvider client={qc}><MembershipPage /></QueryClientProvider>);
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-individual-annual-2026"))) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toBe("Checking membership…");
    expect(posts.some((p) => p.url === "/api/collective/membership/checkout")).toBe(false);
    release!();
    await waitFor(() => expect(btn.disabled).toBe(false));
    expect(btn.textContent).toBe("Pay membership");
  });

  it("a failed approval-record read closes the pay controls with the read failure, never a guessed chapter", async () => {
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin",
      extra: { "/api/collective/applicant/me": { status: 503, body: { ok: false, error: "MEMBERSHIP_STATE_UNAVAILABLE", message: "Your membership state could not be read; try again shortly." } } } });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-individual-annual-2026"))) as HTMLButtonElement;
    await waitFor(() => expect(screen.getByTestId("subscribe-unavailable-note-individual-annual-2026").textContent).toContain("Your approval record could not be read"));
    expect(btn.disabled).toBe(true);
    expect(gets.some((u) => u.startsWith("/api/collective/membership/me?chapter_id=chap_from_me_chapters"))).toBe(false);
  });

  it("an unpublished price says so in post-approval words (never the wizard's 'you can still submit' sentence) and offers no figure", async () => {
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "env_fallback" });
    /* The server's real category-preview body for a category with no live package. */
    routes.set("/api/collective/member-tier", { body: { slug: "standard", key: "collective.member_subscription.standard", amountMinor: null, currency: null, billingPeriod: null, fromDb: false, source: "unconfigured", memberCategory: "individual", categoryLabel: "Individual investor", code: "NO_LIVE_PACKAGE_FOR_CATEGORY", message: "Membership pricing for Individual investor is not published yet. You can still submit your application; an administrator confirms the price before approval, and nothing is charged until you choose to pay." } });
    await waitFor(() => expect(screen.getByTestId("text-membership-due").textContent).toContain("No membership package is published for Individual investor yet"));
    const text = screen.getByTestId("text-membership-due").textContent ?? "";
    expect(text).not.toContain("You can still submit your application");
    expect(text).not.toMatch(/\$\d/);
    expect((text.match(/Nothing is charged/g) ?? []).length).toBe(1);
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it("a price read failure (503) is reported as a read failure, not as an unpublished price", async () => {
    mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "env_fallback",
      extra: { "/api/collective/member-tier": { status: 503, body: { ok: false, error: "MEMBERSHIP_PRICE_UNAVAILABLE", message: "The membership packages could not be read; try again shortly." } } } });
    await waitFor(() => expect(screen.getByTestId("text-membership-due").textContent).toContain("could not be read right now"));
    expect(screen.getByTestId("text-membership-due").textContent).not.toContain("until a price is published and you choose to pay. Nothing");
  });
});

describe("W4 D1 — payment received, activation pending", () => {
  it("renders the hold card with Retry posting the server-named endpoint; Subscribe stays closed", async () => {
    mount({ denialReason: "activation_pending", pending: { kind: "activation_pending", chapterId: "chap_from_approval", memberCategory: "individual", retryEndpoint: "/api/collective/membership/activation/retry" }, catalog: "admin" });
    await waitFor(() => expect(screen.getByTestId("activation-pending-card")).toBeTruthy());
    expect(screen.getByTestId("text-activation-pending").textContent).toContain("Nothing more is owed");
    expect(screen.queryByTestId("membership-due-card")).toBeNull();
    expect(screen.queryByTestId("collective-not-member-notice")).toBeNull();
    fireEvent.click(screen.getByTestId("button-activation-retry"));
    await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/activation/retry")).toBe(true));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0].title).toBe("Membership activated");
    /* Only membership_payment_due opens the package catalogue (D3); this state sees the canonical card, closed. */
    expect(gets.some((u) => u.startsWith("/api/collective/membership/tiers"))).toBe(false);
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it("a retry that activates with an incomplete publication keeps a Retry card on screen with the server's sentence (never a bare 'You're in')", async () => {
    mount({ denialReason: "activation_pending", pending: { kind: "activation_pending", chapterId: "chap_from_approval", memberCategory: "individual", retryEndpoint: "/api/collective/membership/activation/retry" }, catalog: "admin",
      extra: { "/api/collective/membership/activation/retry": { body: { ok: true, activation: "active", publication: "incomplete", reason: "MEMBERSHIP_OVERLAY_FAILED", message: "Your membership is active. One access record is still being written; if a page refuses you, use Retry on your membership page.", retryEndpoint: "/api/collective/membership/activation/retry" } } } });
    await waitFor(() => expect(screen.getByTestId("button-activation-retry")).toBeTruthy());
    fireEvent.click(screen.getByTestId("button-activation-retry"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0].title).toBe("Membership active — one record still pending");
    expect(toastSpy.mock.calls[0][0].description).toContain("One access record is still being written");
    await waitFor(() => expect(screen.getByTestId("publication-incomplete-card")).toBeTruthy());
    expect(screen.getByTestId("text-publication-incomplete").textContent).toContain("One access record is still being written");
    expect(screen.getByTestId("text-publication-incomplete").textContent).toContain("scale@capavate.com");
    expect(screen.getByTestId("button-publication-retry")).toBeTruthy();
  });

  it("a retry the server cannot confirm (activation unknown) is reported as unconfirmed with the server's sentence", async () => {
    mount({ denialReason: "activation_pending", pending: { kind: "activation_pending", chapterId: "chap_from_approval", memberCategory: "individual", retryEndpoint: "/api/collective/membership/activation/retry" }, catalog: "admin",
      extra: { "/api/collective/membership/activation/retry": { body: { ok: false, activation: "unknown", reason: "MEMBERSHIP_READ_UNAVAILABLE", message: "Your membership record could not be read; nothing changed. Try again shortly." } } } });
    await waitFor(() => expect(screen.getByTestId("button-activation-retry")).toBeTruthy());
    fireEvent.click(screen.getByTestId("button-activation-retry"));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0].title).toBe("Membership not confirmed");
    expect(toastSpy.mock.calls[0][0].description).toContain("could not be read; nothing changed");
    expect(JSON.stringify(toastSpy.mock.calls)).not.toContain("You're in");
  });

  it("a waived application fee held on activation does not claim a payment was received", async () => {
    mount({ denialReason: "activation_pending", pending: { kind: "activation_pending", verifyEndpoint: "/api/collective/applicant/fee/verify" }, fee: { chargeId: "c1", amountMinor: 30000, currency: "USD", status: "waived", attempt: 1, hostedUrl: null, intentId: null, failureReason: null, waivedReason: "Founding member" } });
    await waitFor(() => expect(screen.getByTestId("activation-pending-card")).toBeTruthy());
    expect(screen.getByTestId("activation-pending-card").textContent).toContain("Your application fee was waived");
    expect(screen.getByTestId("activation-pending-card").textContent).not.toContain("Your payment was received");
    expect(screen.getByTestId("text-activation-pending").textContent).toContain("nothing was paid");
  });

  it("a settled application fee offers Check again on the fee verifier, not Retry", async () => {
    mount({ denialReason: "activation_pending", pending: { kind: "activation_pending", verifyEndpoint: "/api/collective/applicant/fee/verify" }, fee: { chargeId: "c1", amountMinor: 30000, currency: "USD", status: "succeeded", attempt: 1, hostedUrl: null, intentId: "int_fee_1", failureReason: null },
      extra: { "/api/collective/applicant/fee/verify": { body: { ok: true, membershipStatus: "pending_payment", message: "Still pending." } } } });
    await waitFor(() => expect(screen.getByTestId("button-activation-recheck")).toBeTruthy());
    expect(screen.queryByTestId("button-activation-retry")).toBeNull();
    fireEvent.click(screen.getByTestId("button-activation-recheck"));
    await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/applicant/fee/verify" && (p.body as { intentId?: string }).intentId === "int_fee_1")).toBe(true));
    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    expect(toastSpy.mock.calls[0][0].title).toBe("Payment received, not activated yet" /* pin moved: post-build P3 replaced the long dash with a comma */);
  });
});

describe("W4 D2 — incomplete approval record", () => {
  it("renders the record card, nothing payable, no apply notice", async () => {
    mount({ denialReason: "membership_state_unknown", pending: { kind: "membership_state_unknown", detail: "no admission" }, catalog: "admin" });
    await waitFor(() => expect(screen.getByTestId("membership-state-unknown-card")).toBeTruthy());
    const text = screen.getByTestId("text-membership-state-unknown").textContent ?? "";
    /* The record can be inconsistent for a person who already paid; the card says what is true. */
    expect(text).toContain("No new charge is created here");
    expect(text).toContain("if you have already paid, that payment stays on record");
    expect(text).not.toContain("Nothing has been charged");
    expect(text).toContain("scale@capavate.com");
    expect(screen.queryByTestId("collective-not-member-notice")).toBeNull();
    expect(screen.queryByTestId("application-fee-missing")).toBeNull();
    expect(gets.some((u) => u.startsWith("/api/collective/membership/tiers"))).toBe(false);
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toBe("Not payable yet");
    expect(screen.getByTestId("subscribe-unavailable-note-standard").textContent).toBe("server message for membership_state_unknown");
  });
});

describe("W4 — the application-fee path and the review path are unchanged in meaning", () => {
  it("application_fee_outstanding keeps the fee banner and the fee label; the due card is absent", async () => {
    mount({ denialReason: "application_fee_outstanding", pending: { kind: "application_fee_outstanding", payEndpoint: "/api/collective/applicant/fee/pay" }, fee: { chargeId: "c1", amountMinor: 30000, currency: "USD", status: "pending", attempt: 1, hostedUrl: "https://x.invalid" } });
    await waitFor(() => expect(screen.getByTestId("application-fee-banner")).toBeTruthy());
    expect(screen.queryByTestId("membership-due-card")).toBeNull();
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(true));
    expect(btn.textContent).toBe("Application fee outstanding");
  });

  it("an application under review is told so (nothing charged), with no apply link anywhere on the page", async () => {
    mount({ denialReason: "application_pending", pending: null, membershipStatus: "none" });
    await waitFor(() => expect(screen.getByTestId("text-application-under-review")).toBeTruthy());
    expect(screen.getByTestId("text-application-under-review").textContent).toContain("Nothing has been charged");
    expect(screen.queryByTestId("link-collective-apply")).toBeNull();
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.textContent).toBe("Application under review"));
    expect(btn.disabled).toBe(true);
    const note = screen.getByTestId("subscribe-unavailable-note-standard").textContent ?? "";
    expect(note).toContain("Membership payment opens here once it is approved");
    expect(note).not.toContain("Apply to join the Collective first");
    /* Everyone who is not an approved payer keeps the pre-existing no-query price read. */
    expect(gets.some((u) => u.startsWith("/api/collective/member-tier?"))).toBe(false);
    expect(gets.some((u) => u === "/api/collective/member-tier")).toBe(true);
  });

  it("a plain non-member still sees the apply notice", async () => {
    mount({ denialReason: "not_collective_member", pending: null, membershipStatus: "none" });
    await waitFor(() => expect(screen.getByTestId("link-collective-apply")).toBeTruthy());
  });
});

describe("W4 4.4 / 4.1 — active member states", () => {
  it("an active member with no billing row is told Subscribe starts the payment for the existing membership", async () => {
    mount({ denialReason: "", pending: null, membershipStatus: "active", isMember: true, catalog: "admin", me: { body: { ok: true, chapterId: "chap_from_me_chapters", membership: null } } });
    await waitFor(() => expect(screen.getByTestId("text-active-no-billing")).toBeTruthy());
    expect(screen.getByTestId("text-active-no-billing").textContent).toContain("does not create a second membership");
    expect(screen.getByTestId("text-active-no-billing").textContent).toContain("annual payment");
  });

  it("an active member with no billing row and no payable price is not promised a payment that cannot start", async () => {
    mount({ denialReason: "", pending: null, membershipStatus: "active", isMember: true, catalog: "env_fallback", me: { body: { ok: true, chapterId: "chap_from_me_chapters", membership: null } },
      extra: { "/api/collective/member-tier": { body: { slug: "standard", key: "collective.member_subscription.standard", amountMinor: null, currency: null, billingPeriod: null, fromDb: false, source: "unconfigured", memberCategory: "individual", code: "NO_LIVE_PACKAGE_FOR_MEMBER_CATEGORY", message: "No live membership package is configured." } } } });
    await waitFor(() => expect(screen.getByTestId("text-active-no-billing")).toBeTruthy());
    const text = screen.getByTestId("text-active-no-billing").textContent ?? "";
    expect(text).toContain("No membership payment can be started from this page right now");
    expect(text).toContain("your membership stays active and nothing is charged");
    expect(text).not.toContain("Subscribing below starts");
    await waitFor(() => expect(screen.getByTestId("membership-price-unconfigured-reason")).toBeTruthy());
    expect(screen.getByTestId("membership-price-unconfigured-reason").textContent).toContain("Your membership is not affected");
  });

  it("an active member keeps the pre-existing canonical price read (no ?category=) so a platform-fee price still prices Subscribe", async () => {
    mount({ denialReason: "", pending: null, membershipStatus: "active", isMember: true, catalog: "env_fallback", me: { body: { ok: true, chapterId: "chap_from_me_chapters", membership: null } },
      extra: {
        "/api/collective/member-tier": { body: { slug: "standard", key: "collective.member_subscription.standard", amountMinor: 30000, currency: "USD", billingPeriod: "yearly", fromDb: true } },
        "/api/collective/member-tier?category=individual": { body: { slug: "standard", key: "collective.member_subscription.standard", amountMinor: null, currency: null, billingPeriod: null, fromDb: false, source: "unconfigured", code: "NO_LIVE_PACKAGE_FOR_CATEGORY" } },
      } });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(false));
    expect(screen.getByTestId("membership-tier-price").textContent).toContain("$300");
    expect(gets.some((u) => u.startsWith("/api/collective/member-tier?"))).toBe(false);
  });

  it("release review B must-fix 1: an active member's canonical Subscribe is closed when the provider cannot charge the standard tier, and says so with the support address", async () => {
    mount({ denialReason: "", pending: null, membershipStatus: "active", isMember: true, catalog: "env_fallback", me: { body: { ok: true, chapterId: "chap_from_me_chapters", membership: null } },
      extra: {
        "/api/collective/member-tier": { body: { slug: "standard", key: "collective.member_subscription.standard", amountMinor: 24900, currency: "USD", billingPeriod: "monthly", fromDb: true, source: "platform_fees" } },
        "/api/collective/membership/tiers": { body: { ok: true, source: "env_fallback", airwallexConfigured: false, tiers: [{ tier: "standard", slug: "standard", label: "Standard", unitAmount: null, currency: null, interval: null, available: false }] } },
      } });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    /* PIN MOVE (lead, phase 4): 0321 seeds collective.membership.action.payment_unavailable as "Payment unavailable" (Group A's table). */
    await waitFor(() => expect(btn.textContent).toContain("Payment unavailable"));
    expect(btn.disabled).toBe(true);
    const note = screen.getByTestId("subscribe-unavailable-note-standard").textContent ?? "";
    expect(note).toContain("the payment provider is not configured for this membership on this server");
    expect(note).toContain("your membership is not affected");
    expect(note).toContain("scale@capavate.com");
    expect(posts.some((p) => p.url === "/api/collective/membership/checkout")).toBe(false);
  });

  it("release review B must-fix 1: when the catalogue says the standard tier IS chargeable, Subscribe stays open (previous behaviour kept)", async () => {
    mount({ denialReason: "", pending: null, membershipStatus: "active", isMember: true, catalog: "env_fallback", me: { body: { ok: true, chapterId: "chap_from_me_chapters", membership: null } },
      extra: {
        "/api/collective/member-tier": { body: { slug: "standard", key: "collective.member_subscription.standard", amountMinor: 30000, currency: "USD", billingPeriod: "yearly", fromDb: true, source: "platform_fees" } },
        "/api/collective/membership/tiers": { body: { ok: true, source: "env_fallback", airwallexConfigured: true, tiers: [{ tier: "standard", slug: "standard", label: "Standard", unitAmount: 30000, currency: "USD", interval: "year", available: true }] } },
      } });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(false));
  });

  it("a member's charges list shows the application-fee charge from its own record, and says 'no charges' only when both reads are empty", async () => {
    mount({ denialReason: "", pending: null, membershipStatus: "active", isMember: true, catalog: "admin", me: { body: { ok: true, chapterId: "chap_from_me_chapters", membership: { id: "b1", tier: "standard", status: "active", stripeCustomerId: null, stripeSubscriptionId: null, currentPeriodEnd: null, cancelAtPeriodEnd: false } } },
      fee: { chargeId: "c_fee_9", amountMinor: 50000, currency: "USD", status: "succeeded", attempt: 1, hostedUrl: null, intentId: "int_fee_9", failureReason: null, settledAt: "2026-11-01T10:00:00.000Z" },
      extra: {
        "/api/collective/me/payment-quote": { body: { ok: true, lines: [], byCurrency: {} } },
        "/api/collective/me/payment-entries": { body: { ok: true, entries: [], byCurrency: {} } },
        "/api/collective/me/invoices": { body: { ok: true, invoices: [] } },
      } });
    await waitFor(() => expect(screen.getByTestId("member-billing-application-fee-c_fee_9")).toBeTruthy());
    expect(screen.getByTestId("member-billing-application-fee-c_fee_9").textContent).toContain("Application fee");
    expect(screen.getByTestId("member-billing-application-fee-c_fee_9").textContent).toContain("paid");
    expect(screen.queryByTestId("member-billing-entries-empty")).toBeNull();
  });

  it("a held activation after the payment redirect is announced as a hold, never as 'You're in'", async () => {
    /* The server's real shape: `membership` is the BILLING row (still `pending` when held); the reason is one the dues helper emits. */
    const HELD: Fixture = { body: { ok: true, membership: { status: "pending" }, activation: "held", reason: "SEAT_NOT_CONFIRMED", message: "Collective membership requires a confirmed position on a Capavate cap table. Your position is no longer confirmed, so your membership was not activated; your payment is recorded and Capavate will review it." } };
    const original = window.location;
    const fake = { ...original, origin: "http://localhost", search: "?status=success&intent_id=int_42", _href: "http://localhost/collective/membership?status=success&intent_id=int_42" } as Record<string, unknown>;
    Object.defineProperty(fake, "href", { configurable: true, get() { return fake._href as string; }, set(v: string) { fake._href = v; } });
    Object.defineProperty(window, "location", { configurable: true, value: fake });
    const replaceState = vi.spyOn(window.history, "replaceState").mockImplementation(() => undefined);
    try {
      mount({ denialReason: "activation_pending", pending: { kind: "activation_pending", retryEndpoint: "/api/collective/membership/activation/retry" }, catalog: "admin", extra: { "/api/collective/membership/verify": HELD } });
      await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/verify")).toBe(true));
      await waitFor(() => expect(toastSpy).toHaveBeenCalled());
      const t = toastSpy.mock.calls[0][0];
      expect(t.title).toBe("Payment received — activation on hold");
      expect(t.description).toContain("position is no longer confirmed");
      expect(JSON.stringify(toastSpy.mock.calls)).not.toContain("You're in");
    } finally {
      replaceState.mockRestore();
      Object.defineProperty(window, "location", { configurable: true, value: original });
    }
  });

  function withSuccessRedirect<T>(fn: () => Promise<T>): Promise<T> {
    const original = window.location;
    const fake = { ...original, origin: "http://localhost", search: "?status=success&intent_id=int_42", _href: "http://localhost/collective/membership?status=success&intent_id=int_42" } as Record<string, unknown>;
    Object.defineProperty(fake, "href", { configurable: true, get() { return fake._href as string; }, set(v: string) { fake._href = v; } });
    Object.defineProperty(window, "location", { configurable: true, value: fake });
    const replaceState = vi.spyOn(window.history, "replaceState").mockImplementation(() => undefined);
    return fn().finally(() => { replaceState.mockRestore(); Object.defineProperty(window, "location", { configurable: true, value: original }); });
  }

  it("after the redirect, active billing with an UNKNOWN activation is never announced as 'You're in'", async () => {
    await withSuccessRedirect(async () => {
      mount({ denialReason: "activation_pending", pending: { kind: "activation_pending", retryEndpoint: "/api/collective/membership/activation/retry" }, catalog: "admin",
        extra: { "/api/collective/membership/verify": { body: { ok: true, membership: { status: "active" }, activation: "unknown", reason: "MEMBERSHIP_STATE_UNEXPECTED", message: "This payment does not match an approved membership awaiting activation; nothing changed. Contact Capavate." } } } });
      await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/verify")).toBe(true));
      await waitFor(() => expect(toastSpy).toHaveBeenCalled());
      const t = toastSpy.mock.calls[0][0];
      expect(t.title).toBe("Payment received — membership not confirmed");
      expect(t.description).toContain("nothing changed");
      expect(JSON.stringify(toastSpy.mock.calls)).not.toContain("You're in");
    });
  });

  it("after the redirect, an active membership with an incomplete publication shows the gap and its Retry", async () => {
    await withSuccessRedirect(async () => {
      mount({ denialReason: "", pending: null, membershipStatus: "active", isMember: true, catalog: "admin", me: { body: { ok: true, chapterId: "chap_from_me_chapters", membership: { id: "b1", tier: "standard", status: "active", stripeCustomerId: null, stripeSubscriptionId: null, currentPeriodEnd: null, cancelAtPeriodEnd: false } } },
        extra: {
          "/api/collective/membership/verify": { body: { ok: true, membership: { status: "active" }, activation: "active", publication: "incomplete", reason: "DEACTIVATION_MARKER_OPEN", message: "Your membership is active. A billing hold from an earlier period is still being cleared; if a page refuses you, use Retry on your membership page.", retryEndpoint: "/api/collective/membership/activation/retry" } },
          "/api/collective/membership/activation/retry": { body: { ok: true, activation: "active", publication: "complete" } },
          "/api/collective/me/payment-quote": { body: { ok: true, lines: [], byCurrency: {} } },
          "/api/collective/me/payment-entries": { body: { ok: true, entries: [], byCurrency: {} } },
          "/api/collective/me/invoices": { body: { ok: true, invoices: [] } },
        } });
      await waitFor(() => expect(toastSpy).toHaveBeenCalled());
      expect(toastSpy.mock.calls[0][0].title).toBe("Membership activated — one record still pending");
      await waitFor(() => expect(screen.getByTestId("publication-incomplete-card")).toBeTruthy());
      expect(screen.getByTestId("text-publication-incomplete").textContent).toContain("billing hold from an earlier period");
      fireEvent.click(screen.getByTestId("button-publication-retry"));
      await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/activation/retry")).toBe(true));
      await waitFor(() => expect(screen.queryByTestId("publication-incomplete-card")).toBeNull());
      expect(toastSpy.mock.calls.some((c) => c[0].title === "Membership activated")).toBe(true);
    });
  });

  it("after the redirect, a complete activation is 'You're in'", async () => {
    await withSuccessRedirect(async () => {
      mount({ denialReason: "activation_pending", pending: { kind: "activation_pending", retryEndpoint: "/api/collective/membership/activation/retry" }, catalog: "admin",
        extra: { "/api/collective/membership/verify": { body: { ok: true, membership: { status: "active" }, activation: "active", publication: "complete" } } } });
      await waitFor(() => expect(toastSpy).toHaveBeenCalled());
      expect(toastSpy.mock.calls[0][0].title).toBe("Membership activated");
    });
  });
});

describe("Release fold (final review A) — a failed REFRESH is not current authority", () => {
  it("must-fix 3: after a successful applicant read, a failed refetch closes the pay controls and no checkout body is posted", async () => {
    const qc = mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "admin" });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-individual-annual-2026"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(false));
    /* The approval record can no longer be read; React Query keeps the earlier data. */
    routes.set("/api/collective/applicant/me", { status: 503, body: { ok: false, error: "MEMBERSHIP_STATE_UNAVAILABLE", message: "Your membership state could not be read; try again shortly." } });
    await qc.invalidateQueries({ queryKey: ["/api/collective/applicant/me"] });
    await waitFor(() => expect(screen.getByTestId("subscribe-unavailable-note-individual-annual-2026").textContent).toContain("Your approval record could not be read"));
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    await new Promise((r) => setTimeout(r, 30));
    expect(posts.some((p) => p.url === "/api/collective/membership/checkout")).toBe(false);
    /* The due card no longer renders from the retained classification either. */
    expect(screen.queryByTestId("membership-due-card")).toBeNull();
  });

  it("must-fix 3: after a successful price read, a failed price refetch stops presenting the old amount as the current price", async () => {
    const qc = mount({ denialReason: "membership_payment_due", pending: PENDING_DUE, catalog: "env_fallback" });
    await waitFor(() => expect(screen.getByTestId("text-membership-due").textContent).toContain("$300"));
    routes.set("/api/collective/member-tier?category=individual", { status: 503, body: { ok: false, error: "MEMBERSHIP_PRICE_UNAVAILABLE", message: "The membership packages could not be read; try again shortly." } });
    await qc.invalidateQueries({ queryKey: ["/api/collective/member-tier"] });
    await waitFor(() => expect(screen.getByTestId("text-membership-due").textContent).toContain("could not be read right now"));
    expect(screen.getByTestId("text-membership-due").textContent).not.toContain("$300");
    await waitFor(() => expect(screen.getByTestId("membership-pricing-load-failed")).toBeTruthy());
  });

  it("must-fix 2: an ACTIVE row whose publication the server reports incomplete shows the Retry card on an ordinary load, and Retry posts the server's endpoint", async () => {
    mount({ denialReason: "activation_pending", pending: null, membershipStatus: "active", catalog: "admin", isMember: true,
      extra: {
        "/api/collective/applicant/me": { body: { ok: true, membershipStatus: "active", memberCategory: "individual", chapterId: "chap_from_approval", applicationFee: null, pending: null,
          publication: { reason: "DEACTIVATION_MARKER_OPEN", message: "Your membership is active. A billing hold from an earlier period is still being cleared; if a page refuses you, use Retry.", retryEndpoint: "/api/collective/membership/activation/retry" } } },
        "/api/collective/membership/me": { body: { ok: true, chapterId: "chap_from_approval", membership: { status: "active", tier: "standard", currentPeriodEnd: null } } },
        "/api/collective/membership/activation/retry": { body: { ok: true, activation: "active", publication: "complete" } },
      } });
    await waitFor(() => expect(screen.getByTestId("publication-incomplete-card")).toBeTruthy());
    expect(screen.getByTestId("text-publication-incomplete").textContent).toContain("billing hold from an earlier period");
    /* Not a payment invitation: no due card, no fee banner. */
    expect(screen.queryByTestId("membership-due-card")).toBeNull();
    expect(screen.queryByTestId("application-fee-banner")).toBeNull();
    fireEvent.click(screen.getByTestId("button-publication-retry"));
    /* The retry completes the record, so the re-read the page makes afterwards answers no gap. */
    routes.set("/api/collective/applicant/me", { body: { ok: true, membershipStatus: "active", memberCategory: "individual", chapterId: "chap_from_approval", applicationFee: null, pending: null, publication: null } });
    await waitFor(() => expect(posts.some((p) => p.url === "/api/collective/membership/activation/retry")).toBe(true));
    await waitFor(() => expect(screen.queryByTestId("publication-incomplete-card")).toBeNull());
  });

  it("must-fix 2: an incomplete publication with no retry endpoint (inconsistent record) shows the sentence without a Retry button", async () => {
    mount({ denialReason: "activation_pending", pending: null, membershipStatus: "active", catalog: "admin", isMember: true,
      extra: {
        "/api/collective/applicant/me": { body: { ok: true, membershipStatus: "active", memberCategory: "individual", chapterId: "chap_from_approval", applicationFee: null, pending: null,
          publication: { reason: "ADMISSION_RECORD_INCONSISTENT", message: "Your membership is active, but its approval record does not match it. An administrator needs to review the record; no new charge is created.", retryEndpoint: null } } },
        "/api/collective/membership/me": { body: { ok: true, chapterId: "chap_from_approval", membership: { status: "active", tier: "standard", currentPeriodEnd: null } } },
      } });
    await waitFor(() => expect(screen.getByTestId("publication-incomplete-card")).toBeTruthy());
    expect(screen.getByTestId("text-publication-incomplete").textContent).toContain("does not match it");
    expect(screen.queryByTestId("button-publication-retry")).toBeNull();
  });
});
