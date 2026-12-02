/**
 * Release 26.96.0, second part · the thirteen class changes that make the partner screens usable on a phone
 * (build document 4.10 change B11, 5.4 change C4, 5.10 change C11), read from the rendered pages.
 *
 *   B11  the box around each of four tables scrolls sideways (`overflow-x-auto`, no longer `overflow-hidden`) and the
 *        table inside keeps a width of 640 pixels (`min-w-[640px]`): Portfolio, Clients, Relationship Map and Managed
 *        Founders (8 elements); the company board on Pipeline has one column on a phone, two from 640 pixels and six
 *        from 768 (1 element); the vehicle board on the same page keeps its two columns, which is stated as unchanged
 *   C4   Tasks: the header row and the add row wrap, and the title box takes its own line on a phone (3 elements)
 *   C11  Tasks: the Board has one column on a phone and three from 768 pixels (1 element)
 *
 * The real pages are drawn with `fetch` answering; nothing is asked of a live server. Only the class lists are read:
 * wording, order and test ids are proved by the other `ux96_` files. A class list is compared as a set of tokens, so
 * the order in which classes are written does not matter, and each case also names the class that must be gone.
 */
import type { ReactElement, ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PartnerPortfolio from "../PartnerPortfolio";
import PartnerClients from "../PartnerClients";
import PartnerRelationships from "../PartnerRelationships";
import PartnerManagedFounders from "../PartnerManagedFounders";
import PartnerPipeline from "../PartnerPipeline";
import PartnerTasks from "../PartnerTasks";
import { queryClient as appQueryClient } from "@/lib/queryClient";

vi.mock("@/lib/partner/useRequirePartnerRole", () => ({
  useRequirePartnerRole: () => ({
    ready: true,
    error: null,
    unavailable: false,
    retry: () => undefined,
    identity: {
      partnerId: "p_ux96",
      tier: "builder",
      subRole: "managing_partner",
      identity: { userId: "u_ux96", email: "ux96@example.com", name: "UX96 Partner" },
    },
  }),
}));
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children?: ReactNode }) => <div data-testid="shell">{children}</div> };
});
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));
vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useRoute: () => [false, null],
    useLocation: () => ["/collective/partner", vi.fn()],
    useSearch: () => "",
    useRouter: () => ({}),
    Redirect: () => null,
    Link: ({ href, children, ...rest }: { href?: string; children?: ReactNode }) => react.createElement("a", { href: href ?? "#", ...rest }, children),
  };
});

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const COMPANY = "co_ux96_alpha";
const ENGAGEMENT = "mfe_ux96";
const ENGAGEMENT_ROW = {
  id: ENGAGEMENT, companyId: COMPANY, companyName: "Alpha Robotics", mode: "B", status: "ACTIVE",
  authorityArtifactRef: null, authorityExpiresAt: null, trialExpiresAt: null, chapterId: null, matterId: null,
  createdAt: "2026-08-01T00:00:00.000Z",
};
const REPLIES: Record<string, () => Response> = {
  "/api/partner/me/portfolio": () => json(200, { portfolio: [{ companyId: COMPANY, companyName: "Alpha Robotics", logoUrl: null, profile: null, updatedAt: null, onboarding: { state: "registered" } }] }),
  "/api/partner/me/clients": () => json(200, { clients: [{ id: "attr_ux96", companyId: COMPANY, companyName: "Alpha Robotics", attributionSource: "referral", attributedAt: "2026-09-01T00:00:00.000Z", onboarding: { state: "pending" } }] }),
  "/api/partner/me/client-crm-index": () => json(200, { stages: { [COMPANY]: "engaged" }, leads: {}, stagesAvailable: true }),
  "/api/partner/me/attributions/provenance": () => json(200, { attributions: [], ok: true }),
  "/api/partner/me/company-referrals": () => json(200, { codes: [], summary: { accepted: 0, pending: 0 }, referrals: [] }),
  "/api/partner/me/referral-help-requests": () => json(200, { requests: [] }),
  "/api/partner/me/relationships": () =>
    json(200, {
      relationships: [{ id: "pcr_1", partnerId: "p_ux96", companyId: COMPANY, companyName: "Alpha Robotics", createdAt: "2026-08-01T00:00:00.000Z", updatedAt: "2026-08-02T00:00:00.000Z", activeSurfaces: ["clients"], pastSurfaces: [], presence: [] }],
      breakdown: { mfc: 0, pipeline: 1, clients: 1, portfolio: 1 },
      surfaceLabels: { mfc: "Managed Founder CRM", pipeline: "Deal pipeline", clients: "Client (attributed)", portfolio: "Portfolio" },
    }),
  "/api/partner/me/team": () => json(200, { members: [] }),
  "/api/partner/me/mfcrm/capability": () => json(200, { capability: { partnerId: "p_ux96", partnerType: "angel_network", classified: true, delegatedAgency: true, advisoryCoseat: true, sourcesCapital: true, updatedAt: "2026-08-01T00:00:00.000Z" } }),
  "/api/partner/me/mfcrm/dashboard": () => json(200, { classified: true, partnerType: "angel_network", engagements: { total: 1, active: 1, modeA: 0, modeB: 1, lapsed: 0 }, openCrossoverFlags: 0, queuedPushes: 0 }),
  "/api/partner/me/mfcrm/engagements": () => json(200, { engagements: [ENGAGEMENT_ROW] }),
  "/api/partner/me/pipeline": () =>
    json(200, { pipeline: [{ id: "ppl_free", dealName: "Free Card", stage: "invited", estCheckSizeMinor: null, currency: null, ownerUserId: "u_ux96", sector: "Fintech", companyId: null }], stages: [] }),
  "/api/partner/me/promotions": () => json(200, { promotions: [] }),
  "/api/partner/me/spv": () => json(200, { spvs: [{ id: "spv_ux96", name: "UX96 Vehicle", status: "open", type: "SPV", distributionScope: "private" }] }),
  "/api/partner/me/following": () => json(200, { following: [] }),
  "/api/partner/me/tasks": () => json(200, { tasks: [{ id: "t_1", title: "Call the founder", status: "open", dueDate: null, assignedToUserId: null }] }),
};

beforeEach(() => {
  appQueryClient.clear();
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    const u = String(url);
    if (u.includes("/api/guidance")) return json(503, { ok: false });
    const path = u.split("?")[0];
    const own = REPLIES[path];
    if (own) return own();
    if (path.startsWith("/api/partner/me/mfcrm/layers/")) return json(200, { layers: [] });
    if (path.startsWith("/api/partner/me/mfcrm/spv-on-behalf")) return json(200, { vehicles: [] });
    if (path.startsWith("/api/partner/me/mfcrm/handovers")) return json(200, { handovers: [] });
    return json(200, {});
  }));
});
afterEach(() => {
  cleanup();
  appQueryClient.clear();
  vi.unstubAllGlobals();
});

function draw(page: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{page}</QueryClientProvider>);
}
const tokens = (el: Element | null): string[] => (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
/** The class list holds each wanted class, and none of the unwanted ones, as whole tokens. */
function expectClasses(el: Element | null, has: string[], lacks: string[]): void {
  expect(el, "the element is on the page").not.toBeNull();
  const list = tokens(el);
  for (const c of has) expect(list, `class ${c} in "${list.join(" ")}"`).toContain(c);
  for (const c of lacks) expect(list, `class ${c} in "${list.join(" ")}"`).not.toContain(c);
}

describe("B11 · the four tables scroll sideways on a phone and keep a width of 640 pixels", () => {
  const TABLES: Array<[string, string, () => ReactElement]> = [
    ["Portfolio", "portfolio-table", () => <PartnerPortfolio />],
    ["Clients", "clients-table", () => <PartnerClients />],
    ["Relationship Map", "relationships-table", () => <PartnerRelationships />],
    ["Managed Founders", "mf-table", () => <PartnerManagedFounders />],
  ];
  for (const [name, testid, page] of TABLES) {
    it(`${name}: the box around ${testid} has overflow-x-auto and not overflow-hidden; the table has min-w-[640px]`, async () => {
      draw(page());
      const table = await screen.findByTestId(testid);
      expectClasses(table, ["w-full", "text-sm", "min-w-[640px]"], []);
      expectClasses(table.parentElement, ["overflow-x-auto", "rounded-lg", "border"], ["overflow-hidden"]);
    });
  }
});

describe("B11 · Pipeline: the company board has one column on a phone, the vehicle board keeps two", () => {
  it("pipeline-kanban reads grid-cols-1 sm:grid-cols-2 md:grid-cols-6 and no bare grid-cols-2", async () => {
    render(<QueryClientProvider client={appQueryClient}><PartnerPipeline /></QueryClientProvider>);
    const board = await screen.findByTestId("pipeline-kanban");
    expectClasses(board, ["grid", "grid-cols-1", "sm:grid-cols-2", "md:grid-cols-6", "gap-3"], ["grid-cols-2"]);
  });

  it("spv-kanban keeps grid-cols-2 md:grid-cols-6 and gains no single-column class", async () => {
    render(<QueryClientProvider client={appQueryClient}><PartnerPipeline /></QueryClientProvider>);
    const vehicles = await screen.findByTestId("spv-kanban");
    expectClasses(vehicles, ["grid", "grid-cols-2", "md:grid-cols-6", "gap-3"], ["grid-cols-1", "sm:grid-cols-2"]);
    expect(tokens(vehicles).sort()).toEqual(["gap-3", "grid", "grid-cols-2", "md:grid-cols-6"]);
  });
});

describe("C4 and C11 · Tasks: the rows wrap, the title box takes its own line, the Board has one column", () => {
  it("the header row wraps and has a gap, and keeps its three other classes", async () => {
    draw(<PartnerTasks />);
    const viewButtons = (await screen.findByTestId("partner-tasks-view-list")).parentElement;
    const header = viewButtons?.parentElement ?? null;
    expectClasses(header, ["flex", "justify-between", "items-center", "mb-4", "flex-wrap", "gap-2"], []);
  });

  it("the add row wraps and keeps flex gap-2", async () => {
    draw(<PartnerTasks />);
    const box = await screen.findByTestId("partner-tasks-new-input");
    expectClasses(box.parentElement, ["flex", "gap-2", "flex-wrap"], []);
  });

  it("the title box can shrink, grows, and takes a whole line below 640 pixels", async () => {
    draw(<PartnerTasks />);
    const box = await screen.findByTestId("partner-tasks-new-input");
    expectClasses(box, ["w-64", "min-w-0", "flex-1", "basis-full", "sm:basis-auto"], []);
  });

  it("partner-tasks-board reads grid-cols-1 md:grid-cols-3 and no bare grid-cols-3", async () => {
    draw(<PartnerTasks />);
    fireEvent.click(await screen.findByTestId("partner-tasks-view-board"));
    const board = await screen.findByTestId("partner-tasks-board");
    expectClasses(board, ["grid", "grid-cols-1", "md:grid-cols-3", "gap-4"], ["grid-cols-3"]);
  });
});
