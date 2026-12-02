/**
 * CP2775 · WAVE 2 — client-side proofs (rendered DOM, real `apiRequest` over a stubbed `fetch`).
 *
 *   PL-1   login pages classify a real `ApiError` 401 as "incorrect", a 5xx as "unavailable"
 *   ID-01  partner bootstrap failure (5xx) renders the retryable card, never a blank page or "not a partner"
 *   B2-2   the pipeline status control offers only the moves the public table allows, and routes "Closed" to /close
 *   TX-01  tax-form read failure → error branch, never "No tax forms on file"
 *   B9-1   contacts read failure → error branch, never "No eligible contacts"
 *   AD-05  classification read failure → "could not be read", never "Unclassified"
 *   B1-6 / PS-1  approved removals are absent and recorded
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

describe("PL-1 — login error classification over the REAL ApiError", () => {
  it("partner login: a 401 says the credentials are wrong; a 503 says the platform is unavailable", async () => {
    routes = [(u) => (u === "/api/auth/login" ? jsonRes(401, { error: "INVALID_CREDENTIALS", message: "Email or password is incorrect." }) : null)];
    const { default: PartnerLogin } = await import("@/pages/partner/PartnerLogin");
    mount(<PartnerLogin />);
    fireEvent.change(await waitFor(() => screen.getByTestId("input-partner-email")), { target: { value: "x@example.com" } });
    fireEvent.change(screen.getByTestId("input-partner-password"), { target: { value: "pw" } });
    fireEvent.click(screen.getByTestId("button-submit-partner-login"));
    const alert = await waitFor(() => screen.getByTestId("text-partner-login-error"));
    expect(alert.textContent).toContain("incorrect");
    expect(alert.textContent).not.toContain("Try again in a moment");
    cleanup();
    routes = [(u) => (u === "/api/auth/login" ? jsonRes(503, { error: "AUTH_STATE_UNAVAILABLE" }) : null)];
    mount(<PartnerLogin />);
    fireEvent.change(await waitFor(() => screen.getByTestId("input-partner-email")), { target: { value: "x@example.com" } });
    fireEvent.change(screen.getByTestId("input-partner-password"), { target: { value: "pw" } });
    fireEvent.click(screen.getByTestId("button-submit-partner-login"));
    const alert2 = await waitFor(() => screen.getByTestId("text-partner-login-error"));
    expect(alert2.textContent).not.toContain("incorrect");
  });
  it("partner login: login OK but the partner probe answers 503 → 'could not be reached', never 'not registered'", async () => {
    routes = [
      (u) => (u === "/api/auth/login" ? jsonRes(200, { id: "u1", email: "x@example.com", role: "partner" }) : null),
      (u) => (u.startsWith("/api/partner/me") ? jsonRes(503, { error: "PARTNER_STATE_UNAVAILABLE" }) : null),
    ];
    const { default: PartnerLogin } = await import("@/pages/partner/PartnerLogin");
    mount(<PartnerLogin />);
    fireEvent.change(await waitFor(() => screen.getByTestId("input-partner-email")), { target: { value: "x@example.com" } });
    fireEvent.change(screen.getByTestId("input-partner-password"), { target: { value: "pw" } });
    fireEvent.click(screen.getByTestId("button-submit-partner-login"));
    const alert = await waitFor(() => screen.getByTestId("text-partner-login-error"));
    expect(alert.textContent).toContain("could not be reached");
    expect(alert.textContent).not.toContain("not registered");
  });
  it("the three login pages read the structured status (no regex-only parsing)", () => {
    for (const p of ["client/src/pages/partner/PartnerLogin.tsx", "client/src/pages/auth/Login.tsx", "client/src/pages/admin/Login.tsx"]) {
      const s = src(p);
      expect(s, p).toContain("err instanceof ApiError ? err.status");
    }
  });
});

describe("ID-01 — partner bootstrap failure is a retryable card", () => {
  it("a 503 from /api/partner/me renders the unavailable card with a retry; a 403 renders nothing (redirect path)", async () => {
    routes = [(u) => (u === "/api/partner/me" ? jsonRes(503, { error: "PARTNER_STATE_UNAVAILABLE" }) : null)];
    const { default: PartnerTasks } = await import("@/pages/partner/PartnerTasks");
    mount(<PartnerTasks />);
    const card = await waitFor(() => screen.getByTestId("partner-bootstrap-unavailable"));
    expect(card.textContent).toContain("Partner workspace unavailable");
    expect(card.textContent).not.toContain("not a partner");
    expect(screen.getByTestId("partner-bootstrap-retry")).toBeTruthy();
    cleanup();
    routes = [(u) => (u === "/api/partner/me" ? jsonRes(403, { error: "PARTNER_NOT_FOUND" }) : null)];
    mount(<PartnerTasks />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId("partner-bootstrap-unavailable")).toBeNull();
  });
  it("every partner page routes its not-ready branch through PartnerBootstrapState", () => {
    const fs = require("node:fs") as typeof import("node:fs");
    const dir = resolve(process.cwd(), "client/src/pages/partner");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".tsx"));
    let count = 0;
    for (const f of files) {
      const s = fs.readFileSync(resolve(dir, f), "utf8");
      if (s.includes("useRequirePartnerRole()")) {
        expect(s, f).not.toContain("if (!role.ready || !role.identity) return null;");
        if (s.includes("PartnerBootstrapState role={role}")) count += 1;
      }
    }
    expect(count).toBeGreaterThanOrEqual(25);
  });
});

describe("B2-2 — pipeline status control offers only allowed moves", () => {
  it("open → [open, deployed, closed]; closed → [closed, deployed]; deployed → [deployed, distributing]; distributing → [distributing]", async () => {
    const mod = await import("@shared/spvEngine");
    expect(mod.allowedPublicSpvStatusTargets("open")).toEqual(["open", "deployed"]);
    expect(mod.allowedPublicSpvStatusTargets("closed")).toEqual(["closed", "deployed"]);
    expect(mod.allowedPublicSpvStatusTargets("deployed")).toEqual(["deployed", "distributing"]);
    expect(mod.allowedPublicSpvStatusTargets("distributing")).toEqual(["distributing"]);
    const s = src("client/src/pages/partner/PartnerPipeline.tsx");
    expect(s).toContain('if (vars.status === "closed")');
    expect(s).toContain("/close`");
    expect(s).toContain("spvStatusOptionsFor(s.status)");
  });
});

describe("TX-01 / B9-1 / AD-05 — failed reads are not empty states", () => {
  it("tax forms: a 500 renders the error branch and NOT 'No tax forms on file'", async () => {
    routes = [
      (u) => (u === "/api/partner/me" ? jsonRes(200, IDENTITY_OK) : null),
      (u) => (u.startsWith("/api/partner/me/tax-forms") ? jsonRes(500, { error: "TAX_FORMS_QUERY_FAILED", message: "boom" }) : null),
    ];
    const { default: PartnerTaxForm } = await import("@/pages/partner/PartnerTaxForm");
    mount(<PartnerTaxForm />);
    await waitFor(() => screen.getByTestId("partner-taxform-error"));
    expect(screen.queryByText("No tax forms on file")).toBeNull();
  });
  it("source guards: messages contacts and admin classification have explicit error branches", () => {
    const m = src("client/src/pages/partner/PartnerMessages.tsx");
    expect(m).toContain('data-testid="partner-new-dm-contacts-error"');
    expect(m).toContain("!usersQ.isLoading && !usersQ.isError && filteredUsers.length === 0");
    const a = src("client/src/pages/admin/Partners.tsx");
    expect(a).toContain('data-testid="classification-unavailable"');
    expect(a).toContain("classificationsQ.isError ?");
  });
});

describe("B1-6 / PS-1 — owner-approved removals are absent and recorded", () => {
  it("dashboard: cross-portfolio card gone; signup: co-branded bullet gone; both recorded in source", () => {
    const d = src("client/src/pages/partner/PartnerDashboard.tsx");
    expect(d).not.toContain('data-testid="card-cross-portfolio"');
    expect(d).toContain("CP2775 B1-6");
    const s = src("client/src/pages/partner/PartnerSignup.tsx");
    // The bullet's JSX is gone; the string survives only inside the removal comment.
    const sNoComments = s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(sNoComments).not.toContain("Co-branded onboarding");
    expect(s).toContain("CP2775 PS-1");
  });
  it("dashboard seat KPI never renders a blank denominator", () => {
    const d = src("client/src/pages/partner/PartnerDashboard.tsx");
    expect(d).toContain("data.team.seatLimitDisplay");
    expect(d).not.toContain('{data.team.activeSeats} / {data.team.seatLimit === 9999 ? "∞" : data.team.seatLimit}');
  });
});


describe("B8-1 — task controls (DOM): blur-commit due date, per-row pending, assignee unavailable", () => {
  it("typing a partial date saves nothing; blur with a full date saves once; a failed team read shows 'Assignees unavailable'", async () => {
    const patches: Array<{ url: string; body: unknown }> = [];
    routes = [
      (u) => (u === "/api/partner/me" ? jsonRes(200, IDENTITY_OK) : null),
      (u) => (u === "/api/partner/me/tasks" ? jsonRes(200, { tasks: [{ id: "t1", title: "Alpha", status: "open", dueDate: null, assignedToUserId: "u_ghost" }] }) : null),
      (u) => (u.startsWith("/api/partner/me/team") ? jsonRes(500, { error: "TEAM_READ_FAILED" }) : null),
      (u, init) => {
        if (u.startsWith("/api/partner/me/tasks/t1") && init?.method === "PATCH") {
          patches.push({ url: u, body: JSON.parse(String(init.body)) });
          return jsonRes(200, { task: { id: "t1", title: "Alpha", status: "open", dueDate: "2026-12-24", assignedToUserId: "u_ghost" } });
        }
        return null;
      },
    ];
    const { default: PartnerTasks } = await import("@/pages/partner/PartnerTasks");
    mount(<PartnerTasks />);
    const due = (await waitFor(() => screen.getByTestId("partner-task-due-t1"))) as HTMLInputElement;
    fireEvent.change(due, { target: { value: "0002-07-04" } });
    expect(patches.length).toBe(0); // per-keystroke/partial values are never saved
    fireEvent.change(due, { target: { value: "2026-12-24" } });
    expect(patches.length).toBe(0);
    fireEvent.blur(due);
    await waitFor(() => expect(patches.length).toBe(1));
    expect(patches[0].body).toEqual({ dueDate: "2026-12-24" });
    const unavailable = await waitFor(() => screen.getByTestId("partner-task-assignee-unavailable-t1"));
    expect(unavailable.textContent).toContain("Assignees unavailable");
    expect(unavailable.textContent).toContain("u_ghost"); // the current assignee is not hidden
    expect(screen.queryByTestId("partner-task-assignee-t1")).toBeNull();
  });
});

describe("B1-2 — an EMPTY partner still has Team, Messages, Plan and Recent activity", () => {
  it("empty:true hides Portfolio and Pipeline only", async () => {
    routes = [
      (u) => (u === "/api/partner/me" ? jsonRes(200, { ...IDENTITY_OK, status: "active" }) : null),
      (u) => (u === "/api/partner/me/dashboard" ? jsonRes(200, {
        empty: true,
        portfolio: { attributedCompanies: 0, totalSpvCommittedMinor: null, totalFundCommittedMinor: null, capitalByCurrency: { rows: [], vehiclesWithoutCurrency: 0, unavailable: false } },
        pipeline: { byStage: {}, topDeals: [] },
        team: { activeSeats: 1, pendingInvitations: 0, seatLimit: null, seatLimitDisplay: "Unlimited" },
        recentActivity: [],
      }) : null),
      (u) => (u.startsWith("/api/partner/me/agreement") ? jsonRes(200, { state: "current", signedCurrent: true, canSign: true }) : null),
      (u) => (u === "/api/partner/me/company-referrals" ? jsonRes(200, { codes: [], summary: { accepted: 0, pending: 0 }, referrals: [] }) : null),
      (u) => (u.startsWith("/api/partner/me/plan") || u === "/api/partner/me?plan=1" ? jsonRes(200, { effectivePlan: null, effectivePlanError: { message: "No plan on file", tier: "builder" } }) : null),
      (u) => (u.startsWith("/api/") ? jsonRes(404, { error: "NOT_STUBBED" }) : null),
    ];
    const { default: PartnerDashboard } = await import("@/pages/partner/PartnerDashboard");
    mount(<PartnerDashboard />);
    await waitFor(() => screen.getByTestId("card-team"));
    expect(screen.queryByTestId("card-portfolio")).toBeNull();
    expect(screen.queryByTestId("card-pipeline")).toBeNull();
    expect(screen.getByTestId("card-network")).toBeTruthy();
    expect(screen.getByTestId("card-recent")).toBeTruthy();
    expect(screen.getByTestId("kpi-seats").textContent).toContain("Unlimited");
  });
});

describe("AG-01 — the agreement notice fires on 503 only", () => {
  it("renders for a 503, not for a 403", async () => {
    const { PartnerShell } = await vi.importActual<typeof import("@/components/partner/PartnerShell")>("@/components/partner/PartnerShell");
    const qc1 = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc1.setQueryData(["/api/partner/me/agreement"], undefined);
    const { ApiError } = await import("@/lib/queryClient");
    // Seed the cache with an errored agreement query the way the hook would leave it.
    const seed = async (qc: QueryClient, status: number) => {
      await qc.prefetchQuery({ queryKey: ["/api/partner/me/agreement"], queryFn: async () => { throw new ApiError(status, status === 503 ? "unavailable" : "forbidden", null, null); }, retry: false }).catch(() => undefined);
    };
    await seed(qc1, 503);
    render(<QueryClientProvider client={qc1}><PartnerShell title="t" tier="builder" subRole="managing_partner" partnerName="P"><div /></PartnerShell></QueryClientProvider>);
    expect(await waitFor(() => screen.getByTestId("partner-agreement-unavailable"))).toBeTruthy();
    cleanup();
    const qc2 = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await seed(qc2, 403);
    render(<QueryClientProvider client={qc2}><PartnerShell title="t" tier="builder" subRole="managing_partner" partnerName="P"><div /></PartnerShell></QueryClientProvider>);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("partner-agreement-unavailable")).toBeNull();
  });
});

describe("B2-3 — the pipeline board uses the canonical status order", () => {
  it("SPV_LIFECYCLE_STAGES is SPV_STATUSES", () => {
    const s = src("client/src/pages/partner/PartnerPipeline.tsx");
    expect(s).toContain("const SPV_LIFECYCLE_STAGES = SPV_STATUSES;");
    expect(s).not.toContain('["draft", "open", "deployed", "distributing", "closed", "wound_down"]');
  });
});


describe("(W2 R2 Sol-R2-02 / Opus F5) a raw 401/403 left on the shared /api/partner/me cache key redirects — never a blank page", () => {
  it("a raw ApiError(403) seeded by another consumer → navigate('/partner/login?error=no_access'), unavailable:false", async () => {
    navigateSpy.mockClear();
    const { ApiError } = await import("@/lib/queryClient");
    const { useRequirePartnerRole } = await import("@/lib/partner/useRequirePartnerRole");
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await qc.prefetchQuery({ queryKey: ["/api/partner/me"], queryFn: async () => { throw new ApiError(403, "forbidden", "PARTNER_NOT_FOUND", null); }, retry: false }).catch(() => undefined);
    let state: ReturnType<typeof useRequirePartnerRole> | null = null;
    function Probe() { state = useRequirePartnerRole(); return <div data-testid="probe">{state.unavailable ? "unavailable" : "definitive"}</div>; }
    routes = [(u) => (u === "/api/partner/me" ? jsonRes(403, { error: "PARTNER_NOT_FOUND" }) : null)];
    render(<QueryClientProvider client={qc}><Probe /></QueryClientProvider>);
    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith("/partner/login?error=no_access"));
    expect(state!.unavailable).toBe(false);
    // and a raw 401 goes to /login
    navigateSpy.mockClear();
    cleanup();
    const qc2 = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await qc2.prefetchQuery({ queryKey: ["/api/partner/me"], queryFn: async () => { throw new ApiError(401, "auth", "AUTH_REQUIRED", null); }, retry: false }).catch(() => undefined);
    routes = [(u) => (u === "/api/partner/me" ? jsonRes(401, { error: "AUTH_REQUIRED" }) : null)];
    render(<QueryClientProvider client={qc2}><Probe /></QueryClientProvider>);
    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith("/login"));
  });
});

describe("(W2 R2 Sol-09 / Opus F8) the assignee control is unresolved while the roster is loading", () => {
  it("before the team response the select is disabled and the label says 'roster loading', not 'not on the active roster'", async () => {
    let releaseTeam: (() => void) | null = null;
    const teamGate = new Promise<void>((r) => { releaseTeam = r; });
    routes = [
      (u) => (u === "/api/partner/me" ? jsonRes(200, IDENTITY_OK) : null),
      (u) => (u === "/api/partner/me/tasks" ? jsonRes(200, { tasks: [{ id: "t9", title: "Zeta", status: "open", dueDate: null, assignedToUserId: "u_pending" }] }) : null),
      (u) => (u.startsWith("/api/partner/me/team") ? teamGate.then(() => jsonRes(200, { members: [{ userId: "u_pending", name: "Pending Person", subRole: "associate", status: "active" }] })) : null),
    ];
    const { default: PartnerTasks } = await import("@/pages/partner/PartnerTasks");
    mount(<PartnerTasks />);
    const sel = (await waitFor(() => screen.getByTestId("partner-task-assignee-t9"))) as HTMLSelectElement;
    expect(sel.disabled).toBe(true);
    expect(sel.textContent).toContain("roster loading");
    expect(sel.textContent).not.toContain("not on the active roster");
    releaseTeam!();
    await waitFor(() => expect(sel.disabled).toBe(false));
    expect(sel.textContent).toContain("Pending Person");
    expect(sel.textContent).not.toContain("not on the active roster");
  });
  it("(Opus F3) a year-less native value like 0002-07-04 is never saved on blur", async () => {
    const patches: unknown[] = [];
    routes = [
      (u) => (u === "/api/partner/me" ? jsonRes(200, IDENTITY_OK) : null),
      (u) => (u === "/api/partner/me/tasks" ? jsonRes(200, { tasks: [{ id: "t2", title: "Beta", status: "open", dueDate: null, assignedToUserId: null }] }) : null),
      (u) => (u.startsWith("/api/partner/me/team") ? jsonRes(200, { members: [] }) : null),
      (u, init) => { if (u.startsWith("/api/partner/me/tasks/t2") && init?.method === "PATCH") { patches.push(JSON.parse(String(init.body))); return jsonRes(200, { task: { id: "t2" } }); } return null; },
    ];
    const { default: PartnerTasks } = await import("@/pages/partner/PartnerTasks");
    mount(<PartnerTasks />);
    const due = (await waitFor(() => screen.getByTestId("partner-task-due-t2"))) as HTMLInputElement;
    fireEvent.change(due, { target: { value: "0002-07-04" } });
    fireEvent.blur(due);
    await new Promise((r) => setTimeout(r, 30));
    expect(patches.length).toBe(0);
  });
});
