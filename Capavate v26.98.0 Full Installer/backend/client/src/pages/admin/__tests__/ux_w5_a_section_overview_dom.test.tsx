/**
 * WAVE 5 · W5-A — the six section overview pages, mounted.
 *  - Cards are the section's adminNav entries (minus the overview itself), same order, each with
 *    an Open button to that entry's href.
 *  - Secondary buttons: Investors "Bulk import", Partners "Referral queue".
 *  - Every Collective route, Waitlist included, has a card.
 *  - Status lines read existing endpoints only (named in data-source); a failed or malformed read
 *    shows "status unavailable" and no figure.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import type { ReactNode } from "react";

const api = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});
vi.mock("@/lib/entitlement", () => ({ useEntitlement: () => ({ data: { identity: { name: "Admin" }, isAdmin: true } }) }));
vi.mock("@/lib/useActiveCompany", () => ({ useActiveCompany: () => ({ data: null }), useActiveCompanyId: () => null }));
vi.mock("@/lib/partner/usePartnerMembership", () => ({ usePartnerMembership: () => ({ ready: true, isPartner: false, identity: null }) }));
vi.mock("@/lib/legalDrawer", () => ({ useLegalDrawer: () => ({ openDrawer: vi.fn() }) }));
vi.mock("@/components/ChapterSelector", () => ({ ChapterSelector: () => null }));
vi.mock("@/components/feeds/MarketTicker", () => ({ MarketTicker: () => null }));
vi.mock("@/components/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("@/components/CompanySwitcher", () => ({ CompanySwitcher: () => null }));
vi.mock("@/components/CapCollectiveToggle", () => ({ CapCollectiveToggle: () => null }));
vi.mock("@/components/LegalFooterLinks", () => ({ LegalFooterLinks: () => null }));
vi.mock("@/components/ArchivedWorkspaceBanner", () => ({ ArchivedWorkspaceBanner: () => null }));
vi.mock("@/components/AuditChainP0Banner", () => ({ AuditChainP0Banner: () => null }));
vi.mock("@/components/CollectiveMemberGate", () => ({ CollectiveMemberGate: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/wishlist/WishList", () => ({
  WishListProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  WishListLauncher: () => null,
}));

import AdminSectionOverview from "../AdminSectionOverview";
import { adminNav } from "@/components/AppShell";
import { RoleProvider } from "@/lib/role";
import { ADMIN_OVERVIEW_SECTIONS, ADMIN_SECTIONS, ADMIN_STATUS_SOURCES, type AdminOverviewSectionKey } from "@/lib/adminSections";

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;
const slug = (href: string) => href.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");

const GOOD: Record<string, unknown> = {
  "/api/admin/partners": { ok: true, partners: [], total: 7 },
  "/api/admin/collective/applications": { items: [{ status: "submitted" }, { status: "accepted" }], count: 2 },
  "/api/admin/consortium/applications?status=submitted&limit=1": { rows: [], total: 2 },
  "/api/admin/consortium/applications?status=under_review&limit=1": { rows: [], total: 3 },
  "/api/admin/review-queue?status=open": { ok: true, items: [{}, {}, {}] },
  "/api/admin/mspv/schedulers": { ok: true, schedulers: { off: false, jobs: [{}] } },
  "/api/admin/mspv/console?limit=1&offset=0": { ok: true, console: { vehicles: { total: 4, rows: [] } } }, /* real wire shape (operations/routes.ts), review A */
  "/api/admin/pricing-models": { models: [{ discountCodes: [{}, {}, {}] }] },
};
type Mode = "good" | "reject" | "malformed";
let mode: Mode = "good";

beforeEach(() => {
  mode = "good";
  api.mockReset();
  api.mockImplementation(async (_m: string, url: string) => {
    if (mode === "reject") throw new Error("500: boom");
    if (mode === "malformed") return ok({ unexpected: true });
    return ok(GOOD[url] ?? {});
  });
});
afterEach(() => cleanup());

function mount(section: AdminOverviewSectionKey) {
  window.history.pushState({}, "", `/admin/sections/${section}`);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><Router><RoleProvider><AdminSectionOverview section={section} /></RoleProvider></Router></QueryClientProvider>);
}

describe.each(ADMIN_OVERVIEW_SECTIONS.map((s) => [s]))("overview %s", (section) => {
  it("shows one card per section entry (minus the overview) with an Open button to its href", () => {
    mount(section);
    const group = adminNav.find((g) => g.key === section)!;
    const expected = group.items.filter((i) => i.href !== ADMIN_SECTIONS[section].overviewHref);
    const region = screen.getByTestId(`admin-section-overview-${section}`);
    const cards = Array.from(region.querySelectorAll("[data-testid^='admin-section-card-']"));
    expect(cards.map((c) => c.getAttribute("data-testid"))).toEqual(expected.map((i) => `admin-section-card-${slug(i.href)}`));
    for (const i of expected) {
      const open = screen.getAllByTestId(`admin-section-open-${slug(i.href)}`)[0];
      expect(open.getAttribute("href")).toBe(i.href);
      expect(open.getAttribute("aria-label")).toBe(`Open ${i.label}`);
    }
    expect(region.textContent).toContain(`${expected.length} pages in this section`);
    expect(screen.getAllByText(group.title).length).toBeGreaterThan(0);
  });
});

describe("secondary actions and coverage", () => {
  it('Investors has "Bulk import" to /admin/investors/import', () => {
    mount("capavate");
    const b = screen.getByTestId("admin-section-secondary-admin-investors-admin-investors-import");
    expect(b.textContent).toBe("Bulk import");
    expect(b.getAttribute("href")).toBe("/admin/investors/import");
  });
  it('Partners has "Referral queue" to /admin/consortium-applications', () => {
    mount("partners");
    const b = screen.getByTestId("admin-section-secondary-admin-partners-admin-consortium-applications");
    expect(b.textContent).toBe("Referral queue");
    expect(b.getAttribute("href")).toBe("/admin/consortium-applications");
  });
  it("every Collective route, Waitlist included, has a card", () => {
    mount("collective");
    for (const h of ["/admin/collective/applications", "/admin/collective/waitlist", "/admin/collective/members", "/admin/posts", "/admin/integrations", "/admin/collective/settings"]) {
      expect(screen.getByTestId(`admin-section-card-${slug(h)}`)).toBeTruthy();
    }
  });
  it("related pages carry the section they live in", () => {
    mount("partners");
    const rel = screen.getByTestId("admin-section-related-partners");
    expect(rel.textContent).toContain("Discount codes & referrals");
    expect(rel.textContent).toContain("In Pricing & Fees");
  });
});

describe("status lines (LD-W5-03)", () => {
  it("read existing endpoints, name them in data-source, and show the server's figure", async () => {
    mount("partners");
    const line = await screen.findByTestId("admin-section-status-admin-partners");
    expect(line.textContent).toBe("7 partners on record");
    expect(line.getAttribute("data-source")).toBe("GET /api/admin/partners");
    const apps = await screen.findByTestId("admin-section-status-admin-consortium-applications");
    expect(apps.textContent).toBe("5 applications waiting for review");
    const disc = await screen.findByTestId("admin-section-status-admin-fees-discounts-referrals");
    expect(disc.textContent).toBe("3 discount codes");
    const called = api.mock.calls.map((c) => c[1]);
    for (const u of called) expect(Object.values(ADMIN_STATUS_SOURCES).some((s) => s.endpoints.includes(u))).toBe(true);
  });
  it("SPVs overview reads the console, review queue and schedulers", async () => {
    mount("spvs");
    expect((await screen.findByTestId("admin-section-status-admin-mspv-console")).textContent).toBe("4 managed vehicles");
    expect((await screen.findByTestId("admin-section-status-admin-review-queue")).textContent).toBe("3 open items");
    expect((await screen.findByTestId("admin-section-status-admin-mspv-schedulers")).textContent).toBe("1 job · scheduled runs switched on");
  });
  it.each(["reject", "malformed"] as const)("a %s read shows status unavailable and no figure", async (m) => {
    mode = m;
    mount("partners");
    const un = await screen.findByTestId("admin-section-status-unavailable-admin-partners");
    expect(un.textContent).toBe("status unavailable");
    expect(screen.queryByTestId("admin-section-status-admin-partners")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("admin-section-status-unavailable-admin-consortium-applications")).toBeTruthy());
    expect(screen.getByTestId("admin-section-overview-partners").textContent).not.toMatch(/\d+ (partners|applications)/);
  });
  it("cards without a status source make no request", () => {
    mount("legal");
    expect(api).not.toHaveBeenCalled();
  });
});
