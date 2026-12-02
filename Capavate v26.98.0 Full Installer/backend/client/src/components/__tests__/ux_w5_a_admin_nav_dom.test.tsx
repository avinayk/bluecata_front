/**
 * WAVE 5 · W5-A — the regrouped admin sidebar, mounted for real inside AppShell.
 *  - Find a page sits above the groups and answers the locked synonyms.
 *  - Section headings collapse; the open set lives in localStorage `admin.nav.open`; garbage is
 *    tolerated; the section holding the current page is always open.
 *  - Fee group: exactly one item lit, following the open /admin/fees tab.
 *  - Every new control is a focusable native element.
 *  - Nothing removed: every adminNav link stays mounted (collapsed lists are hidden, not unmounted).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { useEffect, type ReactNode } from "react";

const api = vi.fn();
vi.mock("@/lib/queryClient", async () => {
  const actual = await vi.importActual<typeof import("@/lib/queryClient")>("@/lib/queryClient");
  return { ...actual, apiRequest: (...args: unknown[]) => api(...args) };
});
vi.mock("@/lib/entitlement", () => ({
  useEntitlement: () => ({ data: { identity: { name: "Admin Person" }, isAdmin: true, founder: { companies: [] }, investor: { state: "NONE" } } }),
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

import { AppShell, adminNav } from "../AppShell";
import { RoleProvider, useRole } from "@/lib/role";

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;

function AsAdmin({ children }: { children: ReactNode }) {
  const { role, setRole } = useRole();
  useEffect(() => { if (role !== "admin") setRole("admin"); }, [role, setRole]);
  return role === "admin" ? <>{children}</> : null;
}

function mount(route: string) {
  window.history.pushState({}, "", route);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false,
    queryFn: async ({ queryKey }) => (await api("GET", String(queryKey[0]))).json() } } });
  return render(<QueryClientProvider client={qc}><Router><RoleProvider><AsAdmin>
    <AppShell><div>Content</div></AppShell>
  </AsAdmin></RoleProvider></Router></QueryClientProvider>);
}

const nav = () => screen.getByTestId("sidebar-nav");
const section = (key: string) => nav().querySelector(`[data-admin-section="${key}"]`) as HTMLElement;
const isOpen = (key: string) => !section(key).querySelector("ul")!.classList.contains("hidden");
const toggle = (key: string) => screen.getByTestId(`admin-nav-section-toggle-${key}`);
const KEYS = ["home", "capavate", "collective", "partners", "spvs", "legal", "pricing", "platform"];
const litLinks = () => Array.from(nav().querySelectorAll("a")).filter((a) => a.className.includes("bg-sidebar-primary"));

beforeEach(() => {
  localStorage.clear();
  api.mockReset();
  api.mockImplementation(async (_m: string, url: string) => ok(url === "/api/investor/invitations" ? [] : {}));
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe("structure and preservation", () => {
  it("Find a page is the first thing in the nav, above the groups", async () => {
    mount("/admin/dashboard");
    const input = await screen.findByTestId("admin-nav-find-input");
    const firstGroup = section("home");
    expect(input.compareDocumentPosition(firstGroup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByLabelText("Find a page")).toBe(input);
  });
  it("every adminNav link stays mounted, collapsed or not", async () => {
    mount("/admin/dashboard");
    await screen.findByTestId("admin-nav-find-input");
    const rendered = new Set(Array.from(nav().querySelectorAll("a")).map((a) => a.getAttribute("href")));
    for (const g of adminNav) for (const i of g.items) expect(rendered.has(i.href)).toBe(true);
    expect(adminNav.flatMap((g) => g.items)).toHaveLength(68);
  });
  it("each collapsible heading shows its page count", async () => {
    mount("/admin/dashboard");
    await screen.findByTestId("admin-nav-find-input");
    for (const g of adminNav.filter((x) => x.key && KEYS.includes(x.key))) {
      expect(toggle(g.key!).textContent).toBe(String(g.items.length));
      expect(toggle(g.key!).getAttribute("aria-label")).toContain(`${g.title}, ${g.items.length} pages`);
    }
  });
});

describe("collapse, current section, admin.nav.open", () => {
  it("with no saved preference only the section holding the current page is open", async () => {
    mount("/admin/spv-launch-gate");
    await screen.findByTestId("admin-nav-find-input");
    expect(isOpen("spvs")).toBe(true);
    for (const k of KEYS.filter((k) => k !== "spvs")) expect(isOpen(k)).toBe(false);
    expect(toggle("spvs").getAttribute("aria-label")).toContain("holds the current page and stays open");
  });
  it("toggling opens/closes a section and records it in admin.nav.open", async () => {
    mount("/admin/dashboard");
    await screen.findByTestId("admin-nav-find-input");
    fireEvent.click(toggle("legal"));
    expect(isOpen("legal")).toBe(true);
    expect(toggle("legal").getAttribute("aria-expanded")).toBe("true");
    expect(JSON.parse(localStorage.getItem("admin.nav.open")!)).toEqual(["legal"]);
    fireEvent.click(toggle("legal"));
    expect(isOpen("legal")).toBe(false);
    expect(JSON.parse(localStorage.getItem("admin.nav.open")!)).toEqual([]);
  });
  it("a saved preference is restored on the next mount", async () => {
    localStorage.setItem("admin.nav.open", JSON.stringify(["pricing", "platform"]));
    mount("/admin/dashboard");
    await screen.findByTestId("admin-nav-find-input");
    expect(isOpen("pricing")).toBe(true);
    expect(isOpen("platform")).toBe(true);
    expect(isOpen("legal")).toBe(false);
  });
  it.each(["{not json", "{\"legal\":true}", "12", "[null, 3, \"nope\"]"])("garbage %j is tolerated", async (raw) => {
    localStorage.setItem("admin.nav.open", raw);
    mount("/admin/partners");
    await screen.findByTestId("admin-nav-find-input");
    expect(isOpen("partners")).toBe(true);
    for (const k of KEYS.filter((k) => k !== "partners")) expect(isOpen(k)).toBe(false);
  });
  it("the section holding the current page cannot be collapsed", async () => {
    mount("/admin/partners");
    await screen.findByTestId("admin-nav-find-input");
    fireEvent.click(toggle("partners"));
    expect(isOpen("partners")).toBe(true);
    expect(toggle("partners").getAttribute("aria-expanded")).toBe("true");
  });
});

describe("fee-group active rule", () => {
  it.each([
    ["/admin/fees", "/admin/fees"],
    ["/admin/fees?tab=source-map", "/admin/fees"],
    ["/admin/fees?tab=vehicle-fees", "/admin/fees/vehicle-fees"],
    ["/admin/fees?tab=discounts-referrals", "/admin/fees/discounts-referrals"],
    ["/admin/fees?tab=payments", "/admin/fees/money"],
  ])("at %s exactly one sidebar item is lit: %s", async (route, href) => {
    mount(route);
    await screen.findByTestId("admin-nav-find-input");
    expect(litLinks().map((a) => a.getAttribute("href"))).toEqual([href]);
    expect(isOpen("pricing")).toBe(true);
  });
  it("Filing fees stays lit on its own page and the console is not", async () => {
    mount("/admin/mspv/fee-schedules");
    await screen.findByTestId("admin-nav-find-input");
    expect(litLinks().map((a) => a.getAttribute("href"))).toEqual(["/admin/mspv/fee-schedules"]);
  });
  it("an overview page lights only its overview entry", async () => {
    mount("/admin/sections/partners");
    await screen.findByTestId("admin-nav-find-input");
    expect(litLinks().map((a) => a.getAttribute("href"))).toEqual(["/admin/sections/partners"]);
  });
});

describe("Find a page", () => {
  const results = () => within(nav()).queryAllByRole("link").filter((a) => a.getAttribute("data-testid")?.startsWith("admin-nav-find-result-"));
  const type = async (q: string) => {
    const input = await screen.findByTestId("admin-nav-find-input");
    fireEvent.change(input, { target: { value: q } });
    return results().map((a) => a.getAttribute("href"));
  };
  it('"refer" lists Consortium Applications and Discount codes & referrals', async () => {
    mount("/admin/dashboard");
    expect(await type("refer")).toEqual(expect.arrayContaining(["/admin/consortium-applications", "/admin/fees/discounts-referrals"]));
  });
  it('"discount" and "coupon" list Discount codes & referrals', async () => {
    mount("/admin/dashboard");
    expect(await type("discount")).toContain("/admin/fees/discounts-referrals");
    expect(await type("coupon")).toEqual(["/admin/fees/discounts-referrals"]);
  });
  it('"launch" lists SPV launch check and "contacts" lists Investors', async () => {
    mount("/admin/dashboard");
    expect(await type("launch")).toEqual(["/admin/spv-launch-gate"]);
    expect(await type("contacts")).toContain("/admin/investors");
  });
  it("a match is shown even when its section is collapsed, and the groups stay mounted", async () => {
    mount("/admin/dashboard");
    expect(isOpen("pricing")).toBe(false);
    await type("coupon");
    expect(results()[0].textContent).toContain("Pricing & Fees");
    expect(section("pricing")).not.toBeNull();
  });
  it("no match says so; Escape clears the query", async () => {
    mount("/admin/dashboard");
    await type("zzzz-nothing");
    expect(nav().textContent).toContain("No page matches");
    const input = screen.getByTestId("admin-nav-find-input") as HTMLInputElement;
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input.value).toBe("");
    expect(results()).toHaveLength(0);
  });
});

describe("controls are focusable", () => {
  it("the find box, every toggle and every result are native focusable elements", async () => {
    mount("/admin/dashboard");
    const input = await screen.findByTestId("admin-nav-find-input");
    input.focus();
    expect(document.activeElement).toBe(input);
    for (const k of KEYS) {
      const b = toggle(k);
      expect(b.tagName).toBe("BUTTON");
      expect(b.getAttribute("tabindex")).not.toBe("-1");
      b.focus();
      expect(document.activeElement).toBe(b);
    }
    fireEvent.change(input, { target: { value: "launch" } });
    const r = screen.getByTestId("admin-nav-find-result-admin-spv-launch-gate");
    r.focus();
    expect(document.activeElement).toBe(r);
  });
});

describe("other roles are unchanged", () => {
  it("the founder sidebar has no find box and no toggles", async () => {
    window.history.pushState({}, "", "/founder/dashboard");
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, queryFn: async ({ queryKey }) => (String(queryKey[0]) === "/api/investor/invitations" ? [] : {}) } } });
    render(<QueryClientProvider client={qc}><Router><RoleProvider><AppShell><div>Content</div></AppShell></RoleProvider></Router></QueryClientProvider>);
    await waitFor(() => expect(screen.getByTestId("sidebar-nav")).toBeTruthy());
    expect(screen.queryByTestId("admin-nav-find-input")).toBeNull();
    expect(screen.getByTestId("sidebar-nav").querySelector("[data-admin-section]")).toBeNull();
  });
});
