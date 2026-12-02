/**
 * Fix release v26.87.0 — sidebar density and scroll cue.
 *
 * The founder and investor sidebars carry the scroll cue and the tighter
 * spacing; the admin sidebar keeps its classes exactly. Harness modelled on
 * `ux_w5_a_admin_nav_dom.test.tsx`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { useEffect, type ReactNode } from "react";

const ROLE = vi.hoisted(() => ({ current: "founder" as "founder" | "investor" | "admin" }));
const api = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});
vi.mock("@/lib/entitlement", () => ({
  useEntitlement: () => ({ data: { identity: { name: "Admin Person" }, isAdmin: ROLE.current === "admin", founder: { companies: [] }, investor: { state: "NONE" } } }),
}));
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompany: () => ({ data: { activeCompanyId: null, company: null } }),
  useActiveCompanyId: () => null,
}));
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

import { AppShell } from "../AppShell";
import { RoleProvider, useRole } from "@/lib/role";

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;

function AsRole({ children }: { children: ReactNode }) {
  const { role, setRole } = useRole();
  useEffect(() => { if (role !== ROLE.current) setRole(ROLE.current); }, [role, setRole]);
  return role === ROLE.current ? <>{children}</> : null;
}

function mount(route: string) {
  window.history.pushState({}, "", route);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false,
    queryFn: async ({ queryKey }) => (await api("GET", String(queryKey[0]))).json() } } });
  return render(<QueryClientProvider client={qc}><Router><RoleProvider><AsRole>
    <AppShell><div>Content</div></AppShell>
  </AsRole></RoleProvider></Router></QueryClientProvider>);
}

function list(): HTMLElement {
  const nav = screen.getByTestId("sidebar-nav");
  const el = Array.from(nav.children).find(c => c.className.includes("overflow-y-auto"));
  expect(el, "the scrolling list container").toBeTruthy();
  return el as HTMLElement;
}

afterEach(() => { cleanup(); localStorage.clear(); });

describe("Sidebar scroll cue and density", () => {
  it.each([
    ["founder", "/founder/dashboard"],
    ["investor", "/investor/dashboard"],
  ] as const)("%s sidebar: cue class and tighter spacing", async (role, route) => {
    ROLE.current = role;
    api.mockImplementation(async () => ok({}));
    mount(route);
    await screen.findByTestId("sidebar-nav");
    const container = list();
    expect(container.classList.contains("sidebar-scroll-cue")).toBe(true);
    expect(container.classList.contains("space-y-4")).toBe(true);
    expect(container.classList.contains("space-y-6")).toBe(false);
    const title = container.firstElementChild?.firstElementChild as HTMLElement;
    expect(title.classList.contains("mb-1")).toBe(true);
    const link = container.querySelector("ul a") as HTMLElement;
    expect(link.classList.contains("py-1.5")).toBe(true);
    expect(link.classList.contains("py-2")).toBe(false);
  });

  it("admin sidebar: classes unchanged, no cue", async () => {
    ROLE.current = "admin";
    api.mockImplementation(async () => ok({}));
    mount("/admin");
    await screen.findByTestId("sidebar-nav");
    const container = list();
    expect(container.classList.contains("sidebar-scroll-cue")).toBe(false);
    expect(container.classList.contains("space-y-3")).toBe(true);
    const title = container.firstElementChild?.firstElementChild as HTMLElement;
    expect(title.classList.contains("mb-2")).toBe(true);
    const link = container.querySelector("ul a") as HTMLElement;
    expect(link.classList.contains("py-2")).toBe(true);
    expect(link.classList.contains("py-1.5")).toBe(false);
  });
});
