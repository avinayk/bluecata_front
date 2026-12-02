/**
 * Group A (R-C-12, A-WC-10, G2) — the membership page's Subscribe controls read the renewal facts `/membership/me`
 * now returns: disabled for a current row outside the renewal window (`collective.membership.already_active`),
 * whatever its cancel-at-period-end flag; a past-due or period-expired row gets the pay control with
 * `collective.membership.past_due`. Harness as wc_a_membership_term_dom.test.tsx.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { COLLECTIVE_WAVE_C_SEED } from "@/lib/collectiveCopy.waveC.generated";
import { fmtLocaleDate } from "@/lib/format";

type Payload = Record<string, unknown>;
const routes = new Map<string, Payload>();
const failures = new Map<string, () => Error>();
const toastFn = vi.hoisted(() => vi.fn());
const apiRequestMock = vi.fn(async (_method: string, url: string) => {
  const fail = failures.get(url.split("?")[0]);
  if (fail) throw fail();
  for (const [prefix, body] of Array.from(routes.entries())) {
    if (url === prefix || url.startsWith(`${prefix}?`)) return { json: async () => body } as unknown as Response;
  }
  throw new Error(`test: no fixture registered for ${url}`);
});
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (method: string, url: string) => apiRequestMock(method, url) };
});
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastFn }) }));
vi.mock("wouter", () => ({
  useLocation: () => ["/collective/membership", vi.fn()],
  Link: ({ children }: { children?: unknown }) => children as never,
}));

import MembershipPage from "@/pages/collective/MembershipPage";
import { ApiError } from "@/lib/queryClient";

const KEY = "collective.member_subscription.standard";
/* Wave C fold (review 9): the labels are guidance keys the lead seeds (WC_GROUP_A_DECISIONS.md, missing keys);
   the guidance read answers them with the proposed wording here. */
const PROPOSED: Record<string, { title: string; body: string }> = {
  "collective.membership.action.pay": { title: "Pay membership", body: "Pay your Collective membership dues." },
  "collective.membership.action.renew": { title: "Renew membership", body: "Renew your Collective membership for the next period." },
  "collective.membership.action.subscribed": { title: "Subscribed", body: "Your Collective membership is current." },
  "collective.membership.action.subscribe": { title: "Subscribe", body: "Start your Collective membership." },
  "collective.membership.renewal_open": { title: "Renewal open", body: "Your renewal window is open. You can pay for your next membership period now." },
};
const guidanceRecords = () => {
  const records: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(PROPOSED)) records[k] = { key: k, ...v };
  for (const [k, v] of Object.entries(COLLECTIVE_WAVE_C_SEED)) records[k] = { key: k, title: v.title, body: v.body };
  return { ok: true, records, missing: [] };
};

function mount(
  membership: Payload,
  renewal: Payload | null,
  catalog: Payload = { ok: true, source: "env_fallback", tiers: [] },
  over: { gate?: Payload; lapsedPayer?: Payload | null; guidance?: Record<string, { title: string; body: string }>; detail?: Payload; tier?: Payload } = {},
): void {
  routes.clear();
  routes.set("/api/feature-flags", { COLLECTIVE_ENABLED: true });
  routes.set("/api/me/chapters", { chapters: [{ id: "chap_keiretsu_canada" }] });
  routes.set("/api/collective/gate-state", over.gate ?? { ok: true, isMember: true, accessAllowed: true, denialReason: null });
  routes.set("/api/collective/member-tier", over.tier ?? { slug: "standard", key: KEY, amountMinor: 24900, currency: "USD", fromDb: true, billingPeriod: "annual", source: "canonical" });
  routes.set("/api/collective/membership/tiers", catalog);
  routes.set("/api/collective/membership/me", { ok: true, chapterId: "chap_keiretsu_canada", membership, renewal, lapsedPayer: over.lapsedPayer ?? null });
  routes.set("/api/collective/membership/detail", { membership: over.detail ?? { paymentDate: null, currentPeriodEnd: null } });
  const g = guidanceRecords() as { ok: boolean; records: Record<string, unknown>; missing: string[] };
  for (const [k, v] of Object.entries(over.guidance ?? {})) g.records[k] = { key: k, ...v };
  routes.set("/api/guidance", g);
  routes.set("/api/price-display-policy", {
    ok: true,
    policy: {
      monthlyDisplayAllowed: false, annualOffered: true, monthlyOffered: false, monthlyPurchasable: false, annualPurchasable: true,
      forbidX12Derivation: true, model: "flat_annual", updatedAt: "2026-08-14T00:00:00Z", unavailableReason: null, scopes: [],
    },
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });
  render(<QueryClientProvider client={qc}><MembershipPage /></QueryClientProvider>);
}

const row = (status: string, cancelAtPeriodEnd: boolean) => ({
  id: "m_1", tier: "standard", status, stripeCustomerId: null, stripeSubscriptionId: null, currentPeriodEnd: null, cancelAtPeriodEnd,
});
const btn = () => screen.getByTestId("subscribe-btn-standard") as HTMLButtonElement;

beforeEach(() => { apiRequestMock.mockClear(); routes.clear(); failures.clear(); toastFn.mockClear(); });
afterEach(() => cleanup());

describe("Wave C A-WC-10 — Subscribe follows the server's renewal window; a lapsed member gets the pay control", () => {
  it("a current member outside the renewal window: Subscribe disabled even with cancel-at-period-end, and the guidance sentence says why", async () => {
    mount(row("active", true), { open: false, periodLapsed: false });
    const note = await waitFor(() => screen.getByTestId("text-membership-already-active-standard"));
    expect(note.textContent).toBe(COLLECTIVE_WAVE_C_SEED["collective.membership.already_active"].body);
    expect(btn().disabled).toBe(true);
    expect(screen.queryByTestId("subscribe-unavailable-note-standard")).toBeNull();
  });

  /* Wave C fold (review 5) — worker off (the expected live configuration): inside the window the member renews by
     hand, with either cancel-flag value; the control is labelled Renew membership, never Subscribed. */
  it.each([true, false])("inside the renewal window (worker off, cancel flag %s) a guidance-labelled Renew control is live", async (flag) => {
    mount(row("active", flag), { open: true, periodLapsed: false });
    await waitFor(() => expect(btn().disabled).toBe(false));
    expect(btn().textContent).toBe(PROPOSED["collective.membership.action.renew"].title);
    await waitFor(() => expect(screen.getByTestId("text-membership-renewal-open-standard").textContent).toBe(PROPOSED["collective.membership.renewal_open"].body));
    expect(screen.queryByTestId("text-membership-already-active-standard")).toBeNull();
  });

  it.each([true, false])("outside the window (cancel flag %s) the control is disabled and Subscribed never labels a live control", async (flag) => {
    mount(row("active", flag), { open: false, periodLapsed: false });
    await waitFor(() => screen.getByTestId("text-membership-already-active-standard"));
    expect(btn().disabled).toBe(true);
    expect(btn().textContent).toBe(PROPOSED["collective.membership.action.subscribed"].title);
  });

  it("renewal facts not returned: no control is live for a current member", async () => {
    mount(row("active", true), null);
    await waitFor(() => expect(btn().textContent).toBe(PROPOSED["collective.membership.action.subscribed"].title));
    expect(btn().disabled).toBe(true);
  });

  it("a published package card and the canonical card share the decision: Renew inside the window", async () => {
    const catalog = { ok: true, source: "admin", tiers: [{ packageId: "pkg_a", slug: "annual", label: "Annual", unitAmount: 24900, currency: "USD", interval: "year", available: true }] };
    mount(row("active", true), { open: true, periodLapsed: false }, catalog);
    const b = await waitFor(() => {
      const el = screen.getByTestId("subscribe-btn-annual") as HTMLButtonElement;
      expect(el.disabled).toBe(false);
      return el;
    });
    expect(b.textContent).toBe(PROPOSED["collective.membership.action.renew"].title);
  });

  it("a past-due row: the pay control is live, labelled Pay membership, with the overdue sentence (never the application-fee label)", async () => {
    mount(row("past_due", false), { open: true, periodLapsed: true });
    await waitFor(() => expect(btn().disabled).toBe(false));
    expect(btn().textContent).toBe(PROPOSED["collective.membership.action.pay"].title);
    expect(btn().textContent).not.toMatch(/Application fee outstanding/);
    expect(screen.getByTestId("text-membership-past-due-standard").textContent).toBe(COLLECTIVE_WAVE_C_SEED["collective.membership.past_due"].body);
  });

  it("an active row whose period has ended (before the sweep) is treated as lapsed too", async () => {
    mount(row("active", false), { open: true, periodLapsed: true });
    await waitFor(() => expect(btn().disabled).toBe(false));
    expect(btn().textContent).toBe(PROPOSED["collective.membership.action.pay"].title);
    expect(screen.getByTestId("text-membership-past-due-standard")).toBeTruthy();
  });

  it("a published package card follows the same boundary", async () => {
    const catalog = { ok: true, source: "admin", tiers: [{ packageId: "pkg_a", slug: "annual", label: "Annual", unitAmount: 24900, currency: "USD", interval: "year", available: true }] };
    mount(row("active", false), { open: false, periodLapsed: false }, catalog);
    const note = await waitFor(() => screen.getByTestId("text-membership-already-active-annual"));
    expect(note.textContent).toBe(COLLECTIVE_WAVE_C_SEED["collective.membership.already_active"].body);
    expect((screen.getByTestId("subscribe-btn-annual") as HTMLButtonElement).disabled).toBe(true);
  });
});

/* Wave C fold (review 9): a checkout refusal that names its guidance key is worded from that record. */
describe("checkout refusals are worded from their guidance key", () => {
  it("CHECKOUT_IN_PROGRESS with its key: the toast carries the record's title and sentence, no server detail", async () => {
    const rec = { title: "Payment already in progress", body: "A payment for this membership is already open. Finish it, or try again in a few minutes." };
    mount(row("active", false), { open: true, periodLapsed: false }, undefined, { guidance: { "collective.membership.checkout_in_progress": rec } });
    failures.set("/api/collective/membership/checkout", () =>
      new ApiError(409, "internal detail must not show", "CHECKOUT_IN_PROGRESS", { ok: false, code: "CHECKOUT_IN_PROGRESS", guidanceKey: "collective.membership.checkout_in_progress" }));
    await waitFor(() => expect(btn().disabled).toBe(false));
    fireEvent.click(btn());
    await waitFor(() => expect(toastFn).toHaveBeenCalled());
    const arg = toastFn.mock.calls.at(-1)![0] as { title: string; description: string };
    expect(arg.title).toBe(rec.title);
    expect(arg.description).toBe(rec.body);
    expect(JSON.stringify(arg)).not.toMatch(/internal detail/);
  });
});

/* Wave C fold (review 4, IR-B3): a lapsed payer whose access the gate denies must still reach the pay control. Today
   the gate answers this member `accessAllowed: false` with `billing_deactivation_pending`, so `useCollectiveGateState`
   reports `denied_member`, the member reads (`/membership/me`) never start, and the page shows the denial. IR-B3 asks
   Group B for the gate-state field `lapsedPayer: { reason }` (from `req.lapsedPayer`) and for
   useCollectiveGateState.ts:69-82 to expose it and open the `/membership/me` read for it, as `approvedPayer` does.
   Runs in the integrated build only. */
describe("IR-B3 (integrated run) — a denied lapsed payer reaches the pay control", () => {
  it("the real denied-member gate response with lapsedPayer opens the pay control on the canonical card", async () => {
    const gate = {
      ok: true, isMember: true, isPartnerOnly: false, capTableExempt: false, accreditationStatus: "verified",
      requiresAccreditationDeclaration: false, declarationEndpoint: "/api/investor/compliance/accreditation-declaration",
      accessAllowed: false, denialReason: "billing_deactivation_pending",
      denialMessage: "Your Collective membership is being updated after a billing change. Access will resume once billing is current.",
      partnerWorkspaceRedirectTo: null, copy: { gateIndemnity: "", declarationIndemnity: "" },
      lapsedPayer: { reason: "past_due" },
    };
    mount(row("past_due", false), { open: false, periodLapsed: true }, undefined, { gate, lapsedPayer: { reason: "past_due" } });
    await waitFor(() => expect(btn().disabled).toBe(false));
    expect(btn().textContent).toBe(PROPOSED["collective.membership.action.pay"].title);
  });
});


/* Phase 5c — the membership card after dues and after a lapse: keyed status labels (never the stored value), the
   exact amount with cents, the real dates after the period ended, and the plan card at full content width. */
describe("Phase 5c — membership card wording, amount, dates and plan card width", () => {
  const seedTitle = (k: string) => COLLECTIVE_WAVE_C_SEED[k].title as string;
  const lapsedGate = {
    ok: true, isMember: true, accessAllowed: false, denialReason: "billing_deactivation_pending",
    denialMessage: "Your Collective membership is being updated after a billing change. Access will resume once billing is current.",
    lapsedPayer: { reason: "past_due" },
  };
  const annualPkg = (slug: string, label: string) => ({ packageId: `pkg_${slug}`, slug, label, unitAmount: 36150, currency: "USD", interval: "year", available: true });

  it.each([
    ["active", "collective.membership.status.active", "Active"],
    ["pending", "collective.membership.status.pending_payment", "Awaiting payment"],
    ["past_due", "collective.membership.status.past_due", "Payment overdue"],
    ["cancelled", "collective.membership.status.cancelled", "Cancelled"],
  ])("status %s: the badge and the Status field read the guidance label, never the stored value", async (status, key, label) => {
    mount(row(status, false), { open: status !== "active", periodLapsed: status === "past_due" });
    const field = await waitFor(() => screen.getByTestId("membership-status"));
    expect(seedTitle(key)).toBe(label);
    expect(field.textContent).toBe(label);
    expect(screen.getByTestId("membership-status-badge").textContent).toBe(label);
    expect(screen.getByTestId("current-membership-card").textContent).not.toMatch(/past_due|pending_payment|_/);
  });

  it("the label follows the approved record in the database, not the compiled seed", async () => {
    mount(row("past_due", false), { open: true, periodLapsed: true }, undefined, { guidance: { "collective.membership.status.past_due": { title: "Renewal overdue", body: "x" } } });
    await waitFor(() => expect(screen.getByTestId("membership-status").textContent).toBe("Renewal overdue"));
    expect(screen.getByTestId("membership-status-badge").textContent).toBe("Renewal overdue");
  });

  it("a status with no label record is humanised: no underscores, sentence case", async () => {
    mount(row("grace_PERIOD-hold", false), { open: false, periodLapsed: false });
    await waitFor(() => expect(screen.getByTestId("membership-status").textContent).toBe("Grace period hold"));
    expect(screen.getByTestId("membership-status-badge").textContent).toBe("Grace period hold");
  });

  it("the Amount reads the figure on record with cents, the same as the plan card ($361.50 / year)", async () => {
    const catalog = { ok: true, source: "admin", tiers: [annualPkg("individual", "Individual member, annual")] };
    mount(row("active", false), { open: false, periodLapsed: false }, catalog, {
      tier: { slug: "individual", key: KEY, amountMinor: 36150, currency: "USD", fromDb: true, billingPeriod: "annual", source: "admin", packageId: "pkg_individual" },
    });
    await waitFor(() => expect(screen.getByTestId("membership-amount").textContent).toBe("$361.50 / year"));
    expect(screen.getByTestId("package-price-individual").textContent).toContain("$361.50");
    expect(screen.getByTestId("membership-amount").textContent).not.toContain("$362");
  });

  it("after a lapse: the real payment date and the end of the paid period, labelled Paid period ended", async () => {
    const paid = "2025-11-20T15:00:00.000Z";
    const ended = "2026-11-19T15:00:00.000Z";
    mount({ ...row("past_due", false), currentPeriodEnd: Math.floor(Date.parse(ended) / 1000) }, { open: false, periodLapsed: true }, undefined, {
      gate: lapsedGate, lapsedPayer: { reason: "past_due" }, detail: { paymentDate: paid, currentPeriodEnd: ended },
    });
    await waitFor(() => expect(screen.getByTestId("membership-payment-date").textContent).toBe(fmtLocaleDate(paid, undefined, undefined, paid)));
    expect(screen.getByTestId("membership-expiry-label").textContent).toBe(seedTitle("collective.membership.period_ended_label"));
    expect(seedTitle("collective.membership.period_ended_label")).toBe("Paid period ended");
    expect(screen.getByTestId("membership-expiry").textContent).toBe(fmtLocaleDate(ended, undefined, undefined, ended));
    expect(screen.getByTestId("membership-billing-detail").textContent).not.toContain("—");
    expect(apiRequestMock.mock.calls.some(([, u]) => String(u).startsWith("/api/collective/membership/detail"))).toBe(true);
  });

  it("after a lapse with the detail read unanswered, the period end comes from /membership/me", async () => {
    const ended = "2026-11-19T15:00:00.000Z";
    failures.set("/api/collective/membership/detail", () => new Error("detail down"));
    mount({ ...row("past_due", false), currentPeriodEnd: Math.floor(Date.parse(ended) / 1000) }, { open: false, periodLapsed: true }, undefined, { gate: lapsedGate, lapsedPayer: { reason: "past_due" } });
    await waitFor(() => expect(screen.getByTestId("membership-expiry").textContent).toBe(fmtLocaleDate(ended, undefined, undefined, ended)));
    expect(screen.getByTestId("membership-expiry-label").textContent).toBe("Paid period ended");
  });

  it("the server's clock decides the ended label: a past-due row ended on the server reads Paid period ended even when the browser's clock is earlier", async () => {
    const ended = "2030-01-15T15:00:00.000Z"; // after the browser's clock, as on a host whose clock is ahead
    mount({ ...row("past_due", false), currentPeriodEnd: Math.floor(Date.parse(ended) / 1000) }, { open: false, periodLapsed: false, periodEnded: true }, undefined, {
      gate: lapsedGate, lapsedPayer: { reason: "past_due" }, detail: { paymentDate: "2029-01-15T15:00:00.000Z", currentPeriodEnd: ended },
    });
    await waitFor(() => expect(screen.getByTestId("membership-expiry").textContent).toBe(fmtLocaleDate(ended, undefined, undefined, ended)));
    expect(screen.getByTestId("membership-expiry-label").textContent).toBe("Paid period ended");
  });

  it("the server's clock decides the ended label: a row the server says has not ended keeps Renews / valid until even when the browser's clock is later", async () => {
    const ended = "2020-01-15T15:00:00.000Z";
    mount({ ...row("past_due", false), currentPeriodEnd: Math.floor(Date.parse(ended) / 1000) }, { open: true, periodLapsed: false, periodEnded: false }, undefined, {
      gate: lapsedGate, lapsedPayer: { reason: "past_due" }, detail: { paymentDate: "2019-01-15T15:00:00.000Z", currentPeriodEnd: ended },
    });
    await waitFor(() => expect(screen.getByTestId("membership-expiry").textContent).toBe(fmtLocaleDate(ended, undefined, undefined, ended)));
    expect(screen.getByTestId("membership-expiry-label").textContent).toBe("Renews / valid until");
  });

  it("no date in the database: the keyed Not available wording, never a dash", async () => {
    mount(row("past_due", false), { open: false, periodLapsed: true }, undefined, { gate: lapsedGate, lapsedPayer: { reason: "past_due" } });
    const na = seedTitle("collective.membership.not_available");
    expect(na).toBe("Not available");
    await waitFor(() => expect(screen.getByTestId("membership-payment-date").textContent).toBe(na));
    expect(screen.getByTestId("membership-expiry").textContent).toBe(na);
  });

  it("one published package takes the full content width; two share the row; three keep three columns", async () => {
    const one = { ok: true, source: "admin", tiers: [annualPkg("individual", "Individual member, annual")] };
    mount(row("active", false), { open: false, periodLapsed: false }, one);
    const grid = await waitFor(() => screen.getByTestId("dynamic-catalog"));
    expect(grid.className).toBe("grid gap-4");
    expect(screen.getByTestId("subscribe-btn-individual")).toBeTruthy();
    cleanup();
    mount(row("active", false), { open: false, periodLapsed: false }, { ok: true, source: "admin", tiers: [annualPkg("a", "A"), annualPkg("b", "B")] });
    expect((await waitFor(() => screen.getByTestId("dynamic-catalog"))).className).toBe("grid gap-4 md:grid-cols-2");
    cleanup();
    mount(row("active", false), { open: false, periodLapsed: false }, { ok: true, source: "admin", tiers: [annualPkg("a", "A"), annualPkg("b", "B"), annualPkg("c", "C")] });
    expect((await waitFor(() => screen.getByTestId("dynamic-catalog"))).className).toBe("grid gap-4 md:grid-cols-3");
  });
});
