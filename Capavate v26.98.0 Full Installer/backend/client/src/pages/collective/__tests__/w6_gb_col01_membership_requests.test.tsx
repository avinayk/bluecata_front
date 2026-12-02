/**
 * Wave 6 COL-01 — the membership page starts member-only reads only after the
 * shared gate-state answer confirms membership and access.
 *
 * The production MembershipPage (with its MemberBillingPanel) is mounted; only
 * the HTTP boundary and the event stream hook are faked. For each of the six
 * states the test counts the protected requests the page started.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => {
  const routes = new Map<string, unknown>();
  const calls: string[] = [];
  const streamCalls: Array<{ enabled: boolean; chapterId: string }> = [];
  let gatePending = false;
  return {
    routes,
    calls,
    streamCalls,
    setGatePending: (v: boolean) => {
      gatePending = v;
    },
    isGatePending: () => gatePending,
  };
});

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: async (_method: string, url: string) => {
      h.calls.push(url);
      if (url === "/api/collective/gate-state" && h.isGatePending()) {
        return new Promise(() => {});
      }
      for (const [prefix, body] of Array.from(h.routes.entries())) {
        if (url === prefix || url.startsWith(`${prefix}?`)) {
          if (body && typeof body === "object" && "__status" in (body as Record<string, unknown>)) {
            const b = body as { __status: number; payload: Record<string, unknown> };
            throw new actual.ApiError(b.__status, "refused", String(b.payload.error ?? ""), b.payload);
          }
          return { json: async () => body } as unknown as Response;
        }
      }
      throw new Error(`test: no fixture for ${url}`);
    },
  };
});
vi.mock("@/lib/sseClient", () => ({
  useCollectiveStream: (args: { enabled: boolean; chapterId: string }) => {
    h.streamCalls.push({ enabled: args.enabled, chapterId: args.chapterId });
  },
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("wouter", () => ({
  useLocation: () => ["/collective/membership", vi.fn()],
  Link: ({ children, href, ...rest }: { children?: unknown; href: string }) => (
    <a href={href} {...rest}>
      {children as never}
    </a>
  ),
}));

import MembershipPage from "@/pages/collective/MembershipPage";

const PROTECTED = [
  "/api/me/chapters",
  "/api/collective/membership/tiers",
  "/api/collective/membership/me",
  "/api/collective/membership/detail",
  "/api/collective/me/payment-quote",
  "/api/collective/me/payment-entries",
  "/api/collective/me/invoices",
];

const NOT_MEMBER = { ok: true, isMember: false, accessAllowed: false, denialReason: "not_collective_member", denialMessage: "Your account isn't an active Collective member yet." };
const MEMBER = { ok: true, isMember: true, accessAllowed: true, denialReason: null, denialMessage: null };
const DENIED = {
  ok: true,
  isMember: true,
  accessAllowed: false,
  denialReason: "billing_deactivation_pending",
  denialMessage: "Your Collective membership is being updated after a billing change. Access will resume once billing is current.",
};

function protectedCalls(): string[] {
  return h.calls.filter((u) => PROTECTED.some((p) => u === p || u.startsWith(`${p}?`)));
}

function mount(opts: {
  gate: Record<string, unknown> | "pending";
  chapters?: Array<{ id: string }>;
  applicantStatus?: string;
}): void {
  h.routes.clear();
  h.setGatePending(opts.gate === "pending");
  h.routes.set("/api/feature-flags", { COLLECTIVE_ENABLED: true });
  if (opts.gate !== "pending") h.routes.set("/api/collective/gate-state", opts.gate);
  h.routes.set("/api/me/chapters", { chapters: opts.chapters ?? [{ id: "chap_one" }] });
  h.routes.set("/api/collective/member-tier", {
    slug: "standard",
    key: "collective.member_subscription.standard",
    amountMinor: 24900,
    currency: "USD",
    billingPeriod: "monthly",
    fromDb: true,
  });
  h.routes.set("/api/collective/membership/tiers", { ok: true, source: "env_fallback", tiers: [] });
  h.routes.set("/api/collective/membership/me", { membership: null });
  h.routes.set("/api/collective/membership/detail", { membership: null });
  h.routes.set("/api/collective/applicant/me", {
    ok: true,
    membershipStatus: opts.applicantStatus ?? "none",
    applicationFee:
      opts.applicantStatus === "pending_payment"
        ? { chargeId: "c1", amountMinor: 84000, currency: "USD", status: "pending", attempt: 1, hostedUrl: null, failureReason: null }
        : null,
  });
  h.routes.set("/api/collective/me/payment-quote", { ok: true, quoteOnly: true, tier: "standard", lines: [], byCurrency: {} });
  h.routes.set("/api/collective/me/payment-entries", { ok: true, entries: [], byCurrency: {}, total: 0 });
  h.routes.set("/api/collective/me/invoices", { ok: true, invoices: [], total: 0 });
  h.routes.set("/api/price-display-policy", {
    ok: true,
    policy: { monthlyDisplayAllowed: false, annualOffered: true, monthlyOffered: false, forbidX12Derivation: true, model: "flat_annual", updatedAt: null, unavailableReason: null, scopes: [] },
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });
  render(
    <QueryClientProvider client={qc}>
      <MembershipPage />
    </QueryClientProvider>,
  );
}

async function settle(): Promise<void> {
  await waitFor(() => expect(screen.getByTestId("subscribe-btn-standard")).toBeTruthy());
  await new Promise((r) => setTimeout(r, 50));
}

beforeEach(() => {
  h.calls.length = 0;
  h.streamCalls.length = 0;
});
afterEach(() => cleanup());

describe("Wave 6 COL-01 — protected reads wait for the gate-state answer", () => {
  it("pending identity: zero protected requests, stream disabled, Subscribe shows Checking", async () => {
    mount({ gate: "pending" });
    await settle();
    expect(protectedCalls()).toEqual([]);
    expect(h.streamCalls.every((c) => c.enabled === false)).toBe(true);
    expect(screen.getByTestId("subscribe-btn-standard").textContent).toBe("Checking membership…");
    expect(screen.queryByTestId("collective-not-member-notice")).toBeNull();
    /* Billing panel stays mounted and claims nothing about charges. */
    expect(screen.getByTestId("member-billing-panel")).toBeTruthy();
    expect(screen.queryByTestId("member-billing-entries-empty")).toBeNull();
  });

  it("confirmed non-member: zero protected requests, the first notice with the Apply link, no wrong price claim", async () => {
    mount({ gate: NOT_MEMBER });
    await waitFor(() => expect(screen.getByTestId("collective-not-member-notice")).toBeTruthy());
    await settle();
    expect(protectedCalls()).toEqual([]);
    expect(h.streamCalls.every((c) => c.enabled === false)).toBe(true);
    const notice = screen.getByTestId("collective-not-member-notice");
    expect(notice.textContent).toContain("You are not a Collective member yet.");
    expect(screen.getByTestId("link-collective-apply").getAttribute("href")).toBe("/investor/apply-to-collective");
    const btn = screen.getByTestId("subscribe-btn-standard") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toBe("Membership required");
    expect(screen.getByTestId("subscribe-unavailable-note-standard").textContent).toContain("no active Collective membership");
    /* The public price is still shown from the database reader. */
    expect(screen.getByTestId("membership-tier-price").textContent).toContain("249");
    expect(screen.queryByTestId("membership-catalog-unavailable-note")).toBeNull();
    expect(screen.queryByTestId("member-billing-entries-empty")).toBeNull();
    expect(screen.queryByTestId("member-billing-invoices-empty")).toBeNull();
    expect(screen.getByTestId("member-billing-entries-membership-required").textContent).toBe("Shown to Collective members only.");
  });

  it("pending-payment applicant: zero protected requests, the fee banner and Pay stay usable", async () => {
    mount({ gate: NOT_MEMBER, applicantStatus: "pending_payment" });
    await waitFor(() => expect(screen.getByTestId("application-fee-banner")).toBeTruthy());
    await settle();
    expect(protectedCalls()).toEqual([]);
    expect(h.calls).toContain("/api/collective/applicant/me");
    expect(screen.getByTestId("button-application-fee-pay")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId("subscribe-btn-standard").textContent).toBe("Application fee outstanding"),
    );
  });

  it("allowed member: every member read starts, the stream is enabled on the recorded chapter", async () => {
    mount({ gate: MEMBER });
    await waitFor(() => expect(protectedCalls().length).toBe(PROTECTED.length));
    await settle();
    expect(new Set(protectedCalls().map((u) => u.split("?")[0]))).toEqual(new Set(PROTECTED));
    expect(h.calls).toContain("/api/collective/membership/me?chapter_id=chap_one");
    expect(h.streamCalls.some((c) => c.enabled && c.chapterId === "chap_one")).toBe(true);
    expect(screen.queryByTestId("collective-not-member-notice")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("subscribe-btn-standard").textContent).toBe("Subscribe"));
  });

  it("denied member: zero protected requests and the server's own reason, not 'not a member'", async () => {
    mount({ gate: DENIED });
    await settle();
    expect(protectedCalls()).toEqual([]);
    expect(screen.queryByTestId("collective-not-member-notice")).toBeNull();
    await waitFor(() =>
      expect(screen.getByTestId("subscribe-unavailable-note-standard").textContent).toBe(DENIED.denialMessage),
    );
  });

  it("admin without a recorded chapter: no chapter is guessed and the chapter sentence is shown", async () => {
    mount({ gate: MEMBER, chapters: [] });
    await waitFor(() => expect(screen.getByTestId("membership-chapter-required")).toBeTruthy());
    await settle();
    expect(screen.getByTestId("membership-chapter-required").textContent).toBe(
      "A chapter has to be chosen before membership details can be shown. An administrator sets the chapter.",
    );
    expect(h.calls.some((u) => u.includes("chap_keiretsu_canada"))).toBe(false);
    expect(h.calls.some((u) => u.startsWith("/api/collective/membership/me"))).toBe(false);
    expect(h.calls.some((u) => u.startsWith("/api/collective/membership/detail"))).toBe(false);
    expect(h.streamCalls.every((c) => c.enabled === false)).toBe(true);
    /* Catalog and billing reads are member reads that need no chapter. */
    expect(h.calls).toContain("/api/collective/membership/tiers");
    expect(h.calls).toContain("/api/collective/me/invoices");
  });
});
