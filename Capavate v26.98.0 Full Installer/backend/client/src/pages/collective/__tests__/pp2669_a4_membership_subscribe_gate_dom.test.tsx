/**
 * PP2669 · A4 (PP-06) — COLLECTIVE MEMBERSHIP PAGE: SUBSCRIBE IS DISABLED, WITH
 * HONEST COPY, WHEN THE PRICE IS NOT ON RECORD OR THE ACCOUNT HAS NO ACTIVE
 * MEMBERSHIP. PROVED IN THE RENDERED DOM, IN BOTH BRANCHES.
 * ════════════════════════════════════════════════════════════════════════════════
 * THE DEFECT (PRICING_PAYMENTS_ENGINEERING_REPORT PP-06): the canonical
 * (env-fallback) card's Subscribe button was live whenever the visitor was not
 * already current — including when `/api/collective/member-tier` reported
 * `amountMinor: null` ("Not on record"), and for accounts the checkout route would
 * refuse with 403 (`requireCollectiveMember`). The admin-catalog cards disabled on
 * a null price but not on the membership gate.
 *
 * THE RULE UNDER TEST. Subscribe is pressable only when (i) a price is on record
 * and (ii) `GET /api/collective/membership/me` answered 200 — the route that runs
 * the same gates as checkout. Otherwise the button is disabled AND a sibling
 * sentence names the condition that holds.
 *
 * NOT A REPLICA (handbook §8): the production `MembershipPage` is mounted; only
 * the HTTP boundary is faked, with the exact payload shapes the production
 * endpoints return (`collectiveRoutes.ts` for the unconfigured member-tier shape,
 * `requireCollectiveMember.ts` for the 403 body).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/* ---------- HTTP boundary ---------------------------------------------------- */

type Payload = Record<string, unknown> | null;
type Fixture = { body: Payload } | { status: number; body: Record<string, unknown> };
const routes = new Map<string, Fixture>();

const apiRequestMock = vi.fn(async (_method: string, url: string) => {
  for (const [prefix, fx] of Array.from(routes.entries())) {
    if (url === prefix || url.startsWith(`${prefix}?`)) {
      if ("status" in fx) {
        /* `ApiError` is the real class (the mock below spreads the actual module);
           it is referenced only at call time, after every import has resolved. */
        throw new ApiError(fx.status, String(fx.body.message ?? "refused"), String(fx.body.error ?? ""), fx.body);
      }
      return { json: async () => fx.body } as unknown as Response;
    }
  }
  throw new Error(`test: no fixture registered for ${url}`);
});

vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return {
    ...actual,
    apiRequest: (method: string, url: string) => apiRequestMock(method, url),
  };
});
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("wouter", () => ({
  useLocation: () => ["/collective/membership", vi.fn()],
  Link: ({ children }: { children?: unknown }) => children as never,
}));

import MembershipPage from "@/pages/collective/MembershipPage";
import { ApiError } from "@/lib/queryClient";

/* ---------- fixtures --------------------------------------------------------- */

const MEMBER_TIER_PRICED = {
  slug: "standard",
  key: "collective.member_subscription.standard",
  amountMinor: 24900,
  currency: "USD",
  billingPeriod: "monthly",
  fromDb: true,
};

/** The exact shape `GET /api/collective/member-tier` returns when unset (collectiveRoutes.ts). */
const MEMBER_TIER_UNCONFIGURED = {
  slug: "standard",
  key: "collective.member_subscription.standard",
  amountMinor: null,
  currency: null,
  billingPeriod: null,
  fromDb: false,
  source: "unconfigured",
  message: "The Collective membership price is not on record yet. An administrator sets it in Admin → Fees.",
};

/** `/me` for an approved member who has never checked out: 200 with membership null. */
const ME_MEMBER_NO_BILLING = { body: { membership: null } };
/** `/me` for an account the server does not recognise as a Collective member. */
const ME_NOT_MEMBER = {
  status: 403,
  body: { ok: false, error: "not_collective_member", message: "Collective membership required." },
};

const ADMIN_PACKAGE = {
  slug: "standard",
  packageId: "pkg_standard_v1",
  label: "Standard Membership",
  description: "The Collective membership.",
  unitAmount: 120000,
  currency: "USD",
  interval: "year",
  available: true,
};

function mount(opts: {
  tier: Record<string, unknown>;
  me: Fixture;
  catalog?: Record<string, unknown>[];
}): void {
  routes.clear();
  routes.set("/api/feature-flags", { body: { COLLECTIVE_ENABLED: true } });
  routes.set("/api/me/chapters", { body: { chapters: [{ id: "chap_keiretsu_canada" }] } });
  routes.set("/api/collective/member-tier", { body: opts.tier });
  routes.set("/api/collective/membership/tiers", {
    body: opts.catalog
      ? { ok: true, source: "admin", tiers: opts.catalog }
      : { ok: true, source: "env_fallback", tiers: [] },
  });
  routes.set("/api/collective/membership/me", opts.me);
  routes.set("/api/collective/gate-state", { body: "status" in opts.me ? { ok: true, isMember: false, accessAllowed: false, denialReason: "not_collective_member" } : { ok: true, isMember: true, accessAllowed: true, denialReason: null } });
  routes.set("/api/collective/membership/detail", { body: { membership: { paymentDate: null, currentPeriodEnd: null } } });
  routes.set("/api/price-display-policy", {
    body: {
      ok: true,
      policy: {
        monthlyDisplayAllowed: false,
        annualOffered: true,
        monthlyOffered: false,
        monthlyPurchasable: false,
        annualPurchasable: true,
        forbidX12Derivation: true,
        model: "flat_annual",
        updatedAt: "2026-08-14T00:00:00Z",
        unavailableReason: null,
        scopes: [],
      },
    },
  });
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } },
  });
  render(
    <QueryClientProvider client={qc}>
      <MembershipPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  apiRequestMock.mockClear();
  routes.clear();
});
afterEach(() => cleanup());

/* ============================================================================ */

describe("PP2669 A4 — canonical (env-fallback) card", () => {
  it("A4-1 price NOT on record (amountMinor null, source unconfigured): Subscribe is disabled and the copy says why", async () => {
    mount({ tier: MEMBER_TIER_UNCONFIGURED, me: ME_MEMBER_NO_BILLING });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(true));
    expect(btn.textContent).toBe("Price not on record");
    const note = await waitFor(() => screen.getByTestId("subscribe-unavailable-note-standard"));
    expect(note.textContent).toContain("no published price");
    /* R143.4: no zero, no fabricated figure anywhere on the card. */
    expect(note.textContent).not.toMatch(/\$0\.00/);
  });

  it("A4-2 account has NO active membership (/me → 403): Subscribe is disabled and the copy says why", async () => {
    mount({ tier: MEMBER_TIER_PRICED, me: ME_NOT_MEMBER });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.textContent).toBe("Membership required"));
    expect(btn.disabled).toBe(true);
    const note = screen.getByTestId("subscribe-unavailable-note-standard");
    expect(note.textContent).toContain("no active Collective membership");
  });

  it("A4-3 CONTROL: price on record AND membership confirmed → Subscribe is enabled, no unavailable note", async () => {
    mount({ tier: MEMBER_TIER_PRICED, me: ME_MEMBER_NO_BILLING });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.textContent).toBe("Subscribe"));
    expect(btn.disabled).toBe(false);
    expect(screen.queryByTestId("subscribe-unavailable-note-standard")).toBeNull();
  });

  it("A4-4 both conditions fail: the price condition is named (it is the one the operator must fix first)", async () => {
    mount({ tier: MEMBER_TIER_UNCONFIGURED, me: ME_NOT_MEMBER });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.disabled).toBe(true));
    expect(btn.textContent).toBe("Price not on record");
  });
});

describe("PP2669 A4 — admin-catalog card", () => {
  it("A4-5 package with no stated price: disabled (pre-existing) AND now carries the sibling sentence", async () => {
    mount({
      tier: MEMBER_TIER_PRICED,
      me: ME_MEMBER_NO_BILLING,
      catalog: [{ ...ADMIN_PACKAGE, unitAmount: null, currency: null }],
    });
    await waitFor(() => expect(screen.getByTestId("subscribe-btn-standard").textContent).toBe("Price unavailable"));
    const btn = screen.getByTestId("subscribe-btn-standard") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    const note = await waitFor(() => screen.getByTestId("subscribe-unavailable-note-standard"));
    expect(note.textContent).toContain("no published price");
  });

  it("A4-6 priced package but the account has no active membership (/me → 403): disabled with the membership copy", async () => {
    mount({ tier: MEMBER_TIER_PRICED, me: ME_NOT_MEMBER, catalog: [ADMIN_PACKAGE] });
    const btn = (await waitFor(() => screen.getByTestId("subscribe-btn-standard"))) as HTMLButtonElement;
    await waitFor(() => expect(btn.textContent).toBe("Membership required"));
    expect(btn.disabled).toBe(true);
    expect(screen.getByTestId("subscribe-unavailable-note-standard").textContent).toContain(
      "no active Collective membership",
    );
  });

  it("A4-7 CONTROL: priced package, membership confirmed → enabled, labelled Subscribe, no note", async () => {
    mount({ tier: MEMBER_TIER_PRICED, me: ME_MEMBER_NO_BILLING, catalog: [ADMIN_PACKAGE] });
    await waitFor(() => expect(screen.getByTestId("subscribe-btn-standard").textContent).toBe("Subscribe"));
    const btn = screen.getByTestId("subscribe-btn-standard") as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    expect(screen.queryByTestId("subscribe-unavailable-note-standard")).toBeNull();
  });
});
