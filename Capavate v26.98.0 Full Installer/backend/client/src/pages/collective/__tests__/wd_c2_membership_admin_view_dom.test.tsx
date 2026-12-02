/**
 * Group C, row C2: an administrator who holds no active Collective membership is told so once, at the top of the
 * membership page, in place of the chapter sentence and the "active, no payment on record" sentence. The Subscribe
 * control keeps its state. A member with no chapter still sees the chapter sentence.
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

import { COLLECTIVE_WAVE_D_SEED } from "@/lib/collectiveCopy.waveD.generated";

const SEED = COLLECTIVE_WAVE_D_SEED["collective.membership.admin_view"];
const CHAPTER_SENTENCE = "A chapter has to be chosen before membership details can be shown. An administrator sets the chapter.";
const ADMIN_NO_MEMBERSHIP = { ok: true, isMember: true, adminWithoutMembership: true, accessAllowed: true, denialReason: null, denialMessage: null };
const ADMIN_WITH_MEMBERSHIP = { ok: true, isMember: true, adminWithoutMembership: false, accessAllowed: true, denialReason: null, denialMessage: null };
const MEMBER = { ok: true, isMember: true, accessAllowed: true, denialReason: null, denialMessage: null };

function mount(opts: { gate: Record<string, unknown>; chapters: Array<{ id: string }> }): void {
  h.routes.clear();
  h.setGatePending(false);
  h.routes.set("/api/feature-flags", { COLLECTIVE_ENABLED: true });
  h.routes.set("/api/collective/gate-state", opts.gate);
  h.routes.set("/api/me/chapters", { chapters: opts.chapters });
  h.routes.set("/api/collective/member-tier", {
    slug: "standard", key: "collective.member_subscription.standard", amountMinor: 24900, currency: "USD", billingPeriod: "monthly", fromDb: true,
  });
  h.routes.set("/api/collective/membership/tiers", { ok: true, source: "env_fallback", tiers: [] });
  h.routes.set("/api/collective/membership/me", { membership: null });
  h.routes.set("/api/collective/membership/detail", { membership: null });
  h.routes.set("/api/collective/applicant/me", { ok: true, membershipStatus: "none", applicationFee: null });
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

describe("membership page: administrator wording", () => {
  it("an administrator with no chapter and no membership sees the administrator banner, not the chapter sentence; Subscribe stays closed", async () => {
    mount({ gate: ADMIN_NO_MEMBERSHIP, chapters: [] });
    await settle();
    expect(screen.getByTestId("membership-admin-view-title").textContent).toBe(SEED.title);
    expect(screen.getByTestId("membership-admin-view-body").textContent).toBe(SEED.body);
    expect(screen.queryByTestId("membership-chapter-required")).toBeNull();
    expect(document.body.textContent).not.toContain(CHAPTER_SENTENCE);
    const btn = screen.getByTestId("subscribe-btn-standard") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.getByTestId("subscribe-unavailable-note-standard").textContent).toBe(SEED.body);
  });

  it("an administrator with a chapter and no membership sees the banner and not the active-without-payment sentence; Subscribe is unchanged (open)", async () => {
    mount({ gate: ADMIN_NO_MEMBERSHIP, chapters: [{ id: "chap_one" }] });
    await settle();
    expect(screen.getByTestId("membership-admin-view-body").textContent).toBe(SEED.body);
    expect(screen.queryByTestId("text-active-no-billing")).toBeNull();
    expect((screen.getByTestId("subscribe-btn-standard") as HTMLButtonElement).disabled).toBe(false);
  });

  it("an administrator who holds an active membership sees what a member sees", async () => {
    mount({ gate: ADMIN_WITH_MEMBERSHIP, chapters: [{ id: "chap_one" }] });
    await settle();
    expect(screen.queryByTestId("membership-admin-view")).toBeNull();
    expect(screen.getByTestId("text-active-no-billing")).toBeTruthy();
  });

  it("a member with no chapter still sees the chapter sentence and no administrator banner", async () => {
    mount({ gate: MEMBER, chapters: [] });
    await settle();
    expect(screen.getByTestId("membership-chapter-required").textContent).toBe(CHAPTER_SENTENCE);
    expect(screen.queryByTestId("membership-admin-view")).toBeNull();
  });
});
