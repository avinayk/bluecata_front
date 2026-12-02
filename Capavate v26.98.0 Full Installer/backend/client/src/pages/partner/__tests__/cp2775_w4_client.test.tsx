/**
 * CP2775 · WAVE 4 — client-side proofs (rendered DOM, real `apiRequest` over a stubbed `fetch`).
 *
 *   BI-04  a BD seat never fires a money query and sees the "managing partners and associates" panel
 *   NT-02  digest / alert switches are disabled with the honest note; the stored preference is shown
 *   ST-02  the Branding tab is gone from the tab strip and the source (recorded)
 *   TM-03  people vs billable seats are both shown when they differ; hidden when equal
 *   B5-2   the Clients table and the Pipeline columns name their stage dimension
 *   B2-7   pipeline: "Request Collective listing" (no instant publish); pending + withdraw state
 *   ON-01  the contact step is recorded from Settings (email + address), linking to Settings
 *   C-08   the fund detail route is a redirect; the engine opens the register in place
 *   B8-3   files are labelled Team and uploaded as `team`
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";

const navigateSpy = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("wouter", async () => {
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    useSearch: () => "",
    useLocation: () => ["/collective/partner/dashboard", navigateSpy],
    useRoute: () => [false, {}],
    useRouter: () => ({}),
    Redirect: () => null,
    Link: ({ href, children, ...rest }: { href?: string; children?: React.ReactNode }) => react.createElement("a", { href: href ?? "#", ...rest }, children),
  };
});
vi.mock("@/lib/sseClient", () => ({ useCollectiveStream: () => undefined }));
vi.mock("@/lib/role", () => ({
  useRole: () => ({ role: null, setRole: vi.fn() }),
  RoleProvider: ({ children }: { children?: React.ReactNode }) => children,
}));
vi.mock("@/components/partner/PartnerShell", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
  return { ...actual, PartnerShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});
vi.mock("@/components/comms/MessagesWidget", () => ({ MessagesWidget: () => <div data-testid="card-messages-stub" /> }));
vi.mock("@/components/comms/PostsFeed", () => ({ PostsFeed: () => <div /> }));
vi.mock("@/components/collective/widgets/VentureMarketsCard", () => ({ VentureMarketsCard: () => <div /> }));
/* sibling panels with their own reads, out of scope for these proofs */
vi.mock("@/components/partner/CompanyReferralPanels", async () => {
  const actual = await vi.importActual<typeof import("@/components/partner/CompanyReferralPanels")>("@/components/partner/CompanyReferralPanels");
  return { ...actual, PartnerCompanyReferralPanel: () => <div data-testid="referral-panel-stub" /> };
});
vi.mock("@/components/partner/AttributionProvenancePanel", () => ({ default: () => <div data-testid="provenance-stub" /> }));

function jsonRes(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, statusText: String(status), text: async () => text, json: async () => JSON.parse(text), clone: () => jsonRes(status, body) } as unknown as Response;
}

type Route = (url: string, init?: RequestInit) => Response | Promise<Response> | null;
let routes: Route[] = [];
function installFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    for (const r of routes) { const out = r(u, init); if (out) return await out; }
    return jsonRes(200, { ok: true });
  }));
}
const IDENTITY_OK = {
  partnerId: "ac_partner_cp2775", tier: "builder", subRole: "managing_partner", status: "active",
  identity: { userId: "u_cp2775_mp", email: "mp@example.com", name: "MP" },
};
function mount(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}
const src = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");

beforeEach(() => { routes = []; installFetch(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.resetModules(); });

const BD_IDENTITY = { ...IDENTITY_OK, subRole: "bd", identity: { userId: "u_cp2775_bd", email: "bd@example.com", name: "BD" } };

describe("BI-04 — Billing for a BD seat", () => {
  it("renders the money-forbidden panel and fires NO money query", async () => {
    const hits: string[] = [];
    routes = [
      (u) => { hits.push(u); return u === "/api/partner/me" ? jsonRes(200, BD_IDENTITY) : null; },
    ];
    const { default: PartnerBilling } = await import("@/pages/partner/PartnerBilling");
    mount(<PartnerBilling />);
    await waitFor(() => screen.getByTestId("partner-billing-money-forbidden"));
    expect(screen.getByTestId("partner-billing-money-forbidden").textContent).toMatch(/managing partners and associates only/);
    const money = hits.filter((u) => /\/api\/partner\/(me\/(billing|subscription|invoices|money-events|commission-summary|spv-fees|tax-forms|spv-deployment-fee-obligations|subscription-history)|fee-schedule)/.test(u));
    expect(money).toEqual([]);
  });
  it("copy: no 'managing partners only' sentence survives in Billing", () => {
    const b = src("client/src/pages/partner/PartnerBilling.tsx");
    expect(b).not.toMatch(/visible to managing partners only/);
    expect(b).toContain("MONEY_QUERY_KEYS");
  });
});

describe("NT-02 / ST-02 — Settings", () => {
  it("digest and alert switches are disabled with the note and show the stored value; no Branding tab", async () => {
    routes = [
      (u) => (u === "/api/partner/me" ? jsonRes(200, IDENTITY_OK) : null),
      (u) => (u === "/api/partner/me/workspace-settings" ? jsonRes(200, { settings: { partnerId: "ac_partner_cp2775", locale: "en-US", currency: "USD", timezone: "UTC", notifications: { weeklyDigest: true, newClientAlert: false } } }) : null),
      (u) => (u.startsWith("/api/partner/me/") ? jsonRes(200, { ok: true, sharingEnabled: false, optOutAt: null, settings: {}, members: [] }) : null),
    ];
    const { default: PartnerSettings } = await import("@/pages/partner/PartnerSettings");
    mount(<PartnerSettings />);
    const tab = await waitFor(() => screen.getByTestId("partner-settings-tab-notifications"));
    fireEvent.click(tab);
    const digest = await waitFor(() => screen.getByTestId("partner-settings-weekly-digest") as HTMLInputElement);
    expect(digest.disabled).toBe(true);
    expect(digest.checked).toBe(true); // stored preference shown, not discarded
    expect(screen.getByTestId("partner-settings-weekly-digest-note").textContent).toMatch(/not being sent; your preference is saved/);
    expect((screen.getByTestId("partner-settings-new-client-alert") as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByTestId("partner-settings-tab-branding")).toBeNull();
    const s = src("client/src/pages/partner/PartnerSettings.tsx");
    expect(s).not.toContain("BRANDING_TAB_HIDDEN");
    expect(s).not.toContain('data-testid="partner-settings-branding"');
    expect(s).toContain("CP2775 ST-02");
  });
});

describe("TM-03 — people vs billable seats", () => {
  const members = [
    { userId: "u_cp2775_mp", email: "mp@example.com", name: "MP", subRole: "managing_partner", status: "active", joinedAt: "2026-01-01T00:00:00Z" },
  ];
  it("shows both figures when seat records exceed rendered people", async () => {
    routes = [
      (u) => (u === "/api/partner/me" ? jsonRes(200, IDENTITY_OK) : null),
      (u) => (u.startsWith("/api/partner/me/team") ? jsonRes(200, { members, invitations: [], seatLimit: 5, activeSeats: 2, pendingCount: 0, meta: { duplicateSeatCount: 1 } }) : null),
    ];
    const { default: PartnerTeam } = await import("@/pages/partner/PartnerTeam");
    mount(<PartnerTeam />);
    const note = await waitFor(() => screen.getByTestId("billable-seats-note"));
    expect(note.textContent).toMatch(/1 person · 2 billable seats/);
  });
  it("is silent when they agree", async () => {
    routes = [
      (u) => (u === "/api/partner/me" ? jsonRes(200, IDENTITY_OK) : null),
      (u) => (u.startsWith("/api/partner/me/team") ? jsonRes(200, { members, invitations: [], seatLimit: 5, activeSeats: 1, pendingCount: 0, meta: { duplicateSeatCount: 0 } }) : null),
    ];
    const { default: PartnerTeam } = await import("@/pages/partner/PartnerTeam");
    mount(<PartnerTeam />);
    await waitFor(() => screen.getByTestId("seat-banner"));
    expect(screen.queryByTestId("billable-seats-note")).toBeNull();
  });
});

describe("B5-2 / B2-7 — Pipeline and Clients", () => {
  it("pipeline: SPV card offers 'Request Collective listing' (no instant publish), pending state with Withdraw, and columns name the deal-stage dimension", async () => {
    const spvs = [
      { id: "spv_a", name: "Alpha", status: "open", distributionScope: "invite_only", spvType: "spv", currency: "USD" },
      { id: "spv_b", name: "Beta", status: "open", distributionScope: "invite_only", spvType: "spv", currency: "USD" },
    ];
    routes = [
      (u) => (u === "/api/partner/me" ? jsonRes(200, IDENTITY_OK) : null),
      (u) => (u === "/api/partner/me/spv" ? jsonRes(200, { spvs, listingRequests: { spv_b: { id: "slr_1", requestedScope: "network", requestedAt: "2026-10-26T00:00:00Z" } }, listingRequestsError: null }) : null),
      (u) => (u.startsWith("/api/partner/me/pipeline") ? jsonRes(200, { pipeline: [{ id: "d1", dealName: "Deal One", stage: "invited", estCheckSizeMinor: null, currency: "USD", ownerUserId: "u_cp2775_mp", sector: null, notes: null, companyId: null, updatedAt: "2026-01-01T00:00:00Z" }] }) : null),
      (u) => (u.startsWith("/api/partner/me/promotions") ? jsonRes(200, { promotions: [] }) : null),
      (u) => (u.startsWith("/api/partner/me/") ? jsonRes(200, { ok: true, following: [], companies: [], items: [], deals: [], promotions: [], codes: [], referrals: [], summary: { accepted: 0, pending: 0 } }) : null),
    ];
    const { default: PartnerPipeline } = await import("@/pages/partner/PartnerPipeline");
    mount(<PartnerPipeline />);
    const btn = await waitFor(() => screen.getByTestId("spv-publish-btn-spv_a"));
    expect(btn.textContent).toMatch(/Request Collective listing/);
    expect(screen.queryByText("Publish to Collective")).toBeNull();
    expect(screen.getByTestId("spv-listing-pending-spv_b").textContent).toMatch(/Submitted for review/);
    expect(screen.getByTestId("spv-listing-withdraw-spv_b")).toBeTruthy();
    expect(screen.getByTestId("column-invited-dimension").getAttribute("title")).toMatch(/^Deal stage/);
  });
  it("clients: the stage column is 'Relationship stage'", async () => {
    routes = [
      (u) => (u === "/api/partner/me" ? jsonRes(200, IDENTITY_OK) : null),
      (u) => (u.startsWith("/api/partner/me/clients") ? jsonRes(200, { clients: [{ companyId: "c1", companyName: "Co", stage: "prospect", source: "manual", attributedAt: "2026-01-01T00:00:00Z" }], total: 1 }) : null),
      (u) => (u.startsWith("/api/partner/me/") ? jsonRes(200, { ok: true, clients: [], items: [], total: 0, codes: [], referrals: [], summary: { accepted: 0, pending: 0 }, stages: {}, members: [] }) : null),
    ];
    const { default: PartnerClients } = await import("@/pages/partner/PartnerClients");
    mount(<PartnerClients />);
    const th = await waitFor(() => screen.getByTestId("clients-stage-dimension"));
    expect(th.textContent).toBe("Relationship stage");
  });
});

describe("ON-01 / C-08 / B8-3 — source proofs", () => {
  it("onboarding contact step is recorded from Settings; fund detail route redirects; files upload as team", () => {
    const o = src("client/src/pages/partner/OnboardingChecklistPage.tsx");
    expect(o).toContain('href: "/collective/partner/settings"');
    expect(o).toContain("/api/partner/me/workspace-settings");
    expect(o).toContain('if (item.key === CONTACT_KEY) return "recorded_by_capavate"');
    const a = src("client/src/App.tsx");
    expect(a).toMatch(/\/collective\/partner\/funds\/:id[\s\S]{0,900}Redirect to=\{`\/collective\/partner\/spv-engine\?spv=/);
    expect(a).not.toContain("<PartnerFundDetail />");
    const e = src("client/src/pages/partner/PartnerSpvEngine.tsx");
    expect(e).not.toContain("href={`/collective/partner/funds/${s.id}`}");
    expect(e).toContain('q.get("spv")');
    const f = src("client/src/pages/partner/PartnerFiles.tsx");
    expect(f).toContain('fd.append("scope", "team")');
    expect(f).not.toContain('fd.append("scope", "private")');
  });

  it("BI-02 (package review Opus M1): the ROUTED admin fee-schedules surface shows a failed read as a failed read with Retry — PartnerFeeSchedules.tsx is not routed", () => {
    const app = src("client/src/App.tsx");
    expect(app).toContain('<AdminFeesConsolidated initialTab="fee-schedules" />');
    expect(app).not.toMatch(/import PartnerFeeSchedules from/);
    const routed = src("client/src/pages/admin/AdminFeesConsolidated.tsx");
    const errIdx = routed.indexOf('data-testid="error-pfs"');
    expect(errIdx).toBeGreaterThan(0);
    const errBlock = routed.slice(errIdx, routed.indexOf("rows.length === 0", errIdx));
    expect(errBlock).toContain("Could not load partner fee schedules.");
    expect(errBlock).toContain("not known to be empty");
    expect(errBlock).toContain('data-testid="button-retry-pfs"');
    expect(errBlock).toContain("q.refetch()");
    expect(errBlock).not.toContain("No active partner fee schedules");
  });
});
