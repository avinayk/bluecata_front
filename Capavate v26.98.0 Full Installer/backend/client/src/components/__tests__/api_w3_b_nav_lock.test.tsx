/**
 * Partner Integration API hub · Wave 3 · Group B · item 4: the lock mark in the founder navigation
 * (W3_INTERFACES section 6).
 *
 * The production AppShell is mounted with the real session, company and access profile reads; the only fake is
 * `fetch`, through the harness of the founder access tests. The header widgets that are not the subject are
 * replaced by nothing, the way `w6_ga_sidebar_scroll_cue.test.tsx` does.
 *
 *   - a company on the network offer: a lock mark beside Cap Table, Exit Waterfall and Rounds, and nowhere else;
 *   - every label, address, test id, order and badge of the navigation is the same with and without the mark;
 *   - a full, a legacy, an unreadable and a not-this-person's company: no mark, the same navigation;
 *   - an investor and an admin never ask for the access profile.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { useEffect, type ReactNode } from "react";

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
import { getQueryFn } from "@/lib/queryClient";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PARTNER_INTAKE_ACCESS_LOCKED_LABEL } from "@shared/partnerIntakeAccessCopy";
import {
  COMPANY, COMPANY_NAME, FULL, FULL_BY_DIRECT_MEMBERSHIP, LEGACY, NETWORK, NETWORK_NO_PARTNER, NOT_A_MEMBER, UNAVAILABLE,
  accessReads, installFetch, json, resetServer, server, sessionOf, settle, writes, type Answer,
} from "@/pages/founder/__tests__/api_w3_b_harness";

type Role = "founder" | "investor" | "admin";

function AsRole({ role: wanted, children }: { role: Role; children: ReactNode }) {
  const { role, setRole } = useRole();
  useEffect(() => { if (role !== wanted) setRole(wanted); }, [role, setRole, wanted]);
  return role === wanted ? <>{children}</> : null;
}

const MARKS = ["nav-access-lock-captable", "nav-access-lock-captable-waterfall", "nav-access-lock-rounds"];

interface Nav { marks: string[]; items: Array<{ href: string | null; testId: string | null; text: string }>; html: string }

async function nav(access: Answer, role: Role = "founder", route = "/founder/dashboard"): Promise<Nav> {
  resetServer(); installFetch();
  server.access = access;
  server.session = sessionOf(role === "founder" ? COMPANY : null);
  server.other = [
    /* the navigation's own company read, with two open rounds for the Rounds badge */
    ["/api/founder/active-company", () => json(200, { ok: true, activeCompanyId: COMPANY, company: { id: COMPANY, companyName: COMPANY_NAME, defaultCurrency: "USD", kpi: { activeRoundsCount: 2 } } })],
    ["/api/investor/invitations", () => json(200, [])],
  ];
  window.history.pushState({}, "", route);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, queryFn: getQueryFn({ on401: "returnNull" }) } } });
  render(<QueryClientProvider client={qc}><Router><RoleProvider><TooltipProvider><AsRole role={role}>
    <AppShell><div>Content</div></AppShell>
  </AsRole></TooltipProvider></RoleProvider></Router></QueryClientProvider>);
  await screen.findByTestId("sidebar-nav");
  await settle(30);
  const el = screen.getByTestId("sidebar-nav");
  const copy = el.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("[data-testid^='nav-access-lock-']").forEach((m) => m.remove());
  const out: Nav = {
    marks: Array.from(el.querySelectorAll("[data-testid^='nav-access-lock-']")).map((m) => m.getAttribute("data-testid") ?? ""),
    items: Array.from(copy.querySelectorAll("a")).map((a) => ({ href: a.getAttribute("href"), testId: a.getAttribute("data-testid"), text: (a.textContent ?? "").trim() })),
    html: copy.innerHTML,
  };
  return out;
}

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

describe("the founder navigation of a company on the network offer", () => {
  it("marks Cap Table, Exit Waterfall and Rounds, and nothing else", async () => {
    const n = await nav(NETWORK);
    expect(n.marks.sort()).toEqual([...MARKS].sort());
    for (const id of MARKS) {
      const mark = screen.getByTestId(id);
      expect(mark.getAttribute("role")).toBe("img");
      expect(mark.getAttribute("aria-label")).toBe(PARTNER_INTAKE_ACCESS_LOCKED_LABEL.title);
      /* the mark sits inside the link it belongs to, so a screen reader reads it with the label */
      expect(mark.closest("a")?.getAttribute("href")).toBe({
        "nav-access-lock-captable": "/founder/captable",
        "nav-access-lock-captable-waterfall": "/founder/captable/waterfall",
        "nav-access-lock-rounds": "/founder/rounds",
      }[id]);
    }
    expect(writes()).toEqual([]);
  });

  it("uses the approved guidance record for the mark's name when there is one", async () => {
    resetServer();
    const n = nav(NETWORK);
    server.records[PARTNER_INTAKE_ACCESS_LOCKED_LABEL.key] = { title: "Opens with a membership", body: "Approved body." };
    await n;
    await settle(20);
    expect(screen.getByTestId("nav-access-lock-rounds").getAttribute("aria-label")).toBe("Opens with a membership");
  });

  it("a network company with no partner name is marked the same way", async () => {
    expect((await nav(NETWORK_NO_PARTNER)).marks.sort()).toEqual([...MARKS].sort());
  });

  it("keeps every label, address, test id, order and badge of the navigation", async () => {
    const full = await nav(FULL);
    cleanup();
    const network = await nav(NETWORK);
    expect(network.items).toEqual(full.items);
    expect(network.html).toBe(full.html);
    expect(full.items.length).toBeGreaterThan(10);
    /* the Rounds badge is still the count of open rounds */
    expect(network.items.find((i) => i.href === "/founder/rounds")?.text).toBe("Rounds2");
    /* the links still lead where they led: the locked pages are read-only pages, not removed pages */
    for (const href of ["/founder/captable", "/founder/captable/waterfall", "/founder/rounds"]) {
      expect(network.items.some((i) => i.href === href), href).toBe(true);
    }
  });
});

describe("every other company", () => {
  it.each([
    ["a company on the full profile", FULL],
    ["a network company with a direct membership", FULL_BY_DIRECT_MEMBERSHIP],
    ["a company with no partner (legacy)", LEGACY],
    ["a company whose profile could not be read", UNAVAILABLE],
    ["a company that is not this person's", NOT_A_MEMBER],
    ["a read that never answers", "pending" as Answer],
  ])("%s: no mark, and the navigation of today", async (_name, answer) => {
    const legacy = await nav(LEGACY);
    cleanup();
    const n = await nav(answer);
    expect(n.marks).toEqual([]);
    expect(n.html).toBe(legacy.html);
  });
});

describe("the other roles", () => {
  it.each([
    ["investor", "/investor/dashboard"],
    ["admin", "/admin"],
  ] as const)("the %s navigation has no mark and never asks for an access profile", async (role, route) => {
    const n = await nav(NETWORK, role, route);
    expect(n.marks).toEqual([]);
    expect(accessReads()).toEqual([]);
    expect(n.items.length).toBeGreaterThan(3);
  });
});
