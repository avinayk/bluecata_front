/**
 * SLIDE 13c · S6 — founder lifecycle client (plan V2 §2.5/§2.6, acceptance C1–C6).
 *
 * Proves, on the shipped modules (pure exports) and REAL mounted pages:
 *   • initialRoundTab: only `?tab=soft` selects the soft-circle book; anything
 *     else lands on invitations (C1/C2), and the mounted Tabs honour it.
 *   • reconcileRoundCrm is a SEPARATE second step: it posts exactly the
 *     de-duplicated soft-circle ids to the round's own reconcile URL, and every
 *     refusal (non-2xx, network error, ok:false, id mismatch, duplicate or
 *     missing result rows, needsReview) returns false with the fixed pending
 *     copy — it never reports the completed money action as failed (C4).
 *   • A→B: a reconcile for round A never posts to, or invalidates, round B.
 *   • Mounted second step after validate, wire-funded and batch commit; the batch
 *     maps committed queue keys back through the loaded book (invitationId ?? id).
 *   • Archived rounds offer no usable reconcile/retry control (C3); retry 200
 *     clears pending (C5); retry refusal keeps it pending.
 *   • crmSoftCircleSummary counts legacy entries and soft-circle intents only —
 *     confirmation / funding / ledger facts are NOT soft circles; `last` is the
 *     max valid ts, never history[0].
 *   • Rounds card link `/founder/rounds/<id>?tab=soft`, absent when archived (C6).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import RoundDetail, { initialRoundTab, reconcileRoundCrm } from "../RoundDetail";
/* RL2780 · W-B — Commit and Record funds received now open a review dialog first. */
import { confirmCommitReview, confirmFundsReview, previewReply } from "@/components/founder/__tests__/reviewDialogDriver";
import Rounds from "../Rounds";
import { crmSoftCircleSummary } from "../CRM";
import { RoleProvider } from "@/lib/role";
import { queryClient } from "@/lib/queryClient";
import { TooltipProvider } from "@/components/ui/tooltip";

class ResizeObserverStub { observe(): void {} unobserve(): void {} disconnect(): void {} }
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;
if (!(Element.prototype as unknown as { hasPointerCapture?: unknown }).hasPointerCapture) {
  (Element.prototype as unknown as { hasPointerCapture: () => boolean }).hasPointerCapture = () => false;
}
if (!(Element.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView) {
  (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {};
}

const PENDING = "Round action recorded; CRM update pending";
const COMPANY_ID = "co_s6_rd";

const h = vi.hoisted(() => ({ routeId: "rnd_s6_a", toastSpy: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: (t: unknown) => h.toastSpy(t) }), toast: (t: unknown) => h.toastSpy(t) }));
vi.mock("@/lib/sprint3", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/lib/sprint3");
  return { ...actual, emit: vi.fn() };
});
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => "co_s6_rd",
  useActiveCompany: () => ({ isLoading: false, data: { activeCompanyId: "co_s6_rd", company: { id: "co_s6_rd", companyId: "co_s6_rd", companyName: "S6 Co", billing: { plan: "founder_pro" } } } }),
}));
vi.mock("wouter", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("wouter");
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    useParams: () => ({ id: h.routeId }),
    useLocation: () => [`/founder/rounds/${h.routeId}`, () => {}],
    Link: ({ href, children, ...rest }: { href?: string; children?: ReactNode }) =>
      react.createElement("a", { href: href ?? "#", ...rest }, children),
  };
});

/* ── server fixture (mutable per test) ─────────────────────────────────────── */
type Call = { method: string; url: string; body: any };
let calls: Call[] = [];
let ROUND: Record<string, unknown>;
let ROUNDS_LIST: Array<Record<string, unknown>>;
let SOFTS: Array<Record<string, unknown>>;
let LIFECYCLE: Array<Record<string, any>>;
let FUNDED_QUEUE: { entries: any[]; count: number };
let BATCH_BODY: Record<string, unknown>;
let reconcileResponder: (ids: string[]) => { status: number; body: unknown } | "network";

function storedRound(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id, companyId: COMPANY_ID, company: "S6 Co", name: `S6 Round ${id}`, type: "seed", instrument: "preferred", state: "active",
    currency: "CAD", region: "CA", targetAmount: 1_000_000, raisedAmount: 0, preMoney: 4_000_000, postMoney: 5_000_000,
    pricePerShare: 1, fdPreMoneyShares: 4_000_000, sharesAuthorized: 1_000_000, minTicket: 10_000,
    openDate: "2026-08-01", closeDate: "2026-12-31", termsSummary: "Seed.", softCommits: [], invitations: [], tranches: [],
    createdAt: "2026-08-01T00:00:00.000Z", archivedAt: null, ...extra,
  };
}
function sc(id: string, status: string, invitationId: string | null = null): Record<string, unknown> {
  return { id, invitationId, investorName: `Investor ${id}`, amount: 25_000, status, createdAt: "2026-09-01T00:00:00.000Z" };
}
function lifeRow(softCircleId: string, durableState: string, pending: boolean, amountState = "verified"): Record<string, any> {
  return { softCircleId, invitationId: null, durableState, facts: [{ factKind: "intent_recorded", sourceKind: "soft_circle", sourceId: softCircleId, amount: { state: amountState } }],
    crm: { state: "linked", contactId: `crm_${softCircleId}`, stage: "soft_circle", pending } };
}
function okResults(ids: string[]) {
  return { status: 200, body: { ok: true, results: ids.map(id => ({ softCircleId: id, changed: true, stageChanged: true, factRecorded: true, fromStage: "prospect", toStage: "soft_circle", auditId: `aud_${id}`, needsReview: null })) } };
}
function res(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, statusText: String(status), headers: new Headers({ "content-type": "application/json" }),
    text: async () => text, json: async () => JSON.parse(text), clone: () => res(status, body) } as unknown as Response;
}
function installFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = (init?.method ?? "GET").toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url: u, body });
    const rid = String(ROUND.id);
    const recon = u.match(/^\/api\/founder\/rounds\/([^/]+)\/investor-lifecycle\/reconcile$/);
    if (recon && method === "POST") {
      const r = reconcileResponder(Array.isArray(body?.softCircleIds) ? body.softCircleIds : []);
      if (r === "network") throw new TypeError("Failed to fetch");
      /* Simulated DB write: only a requested id that the response itself reports
         as reconciled (exactly one matching row, needsReview null) is cleared. */
      const requested: string[] = Array.isArray(body?.softCircleIds) ? body.softCircleIds : [];
      const results: any[] = r.status === 200 && (r.body as any)?.ok === true && Array.isArray((r.body as any).results) ? (r.body as any).results : [];
      for (const row of LIFECYCLE) {
        const matches = results.filter(x => x?.softCircleId === row.softCircleId);
        if (requested.includes(row.softCircleId) && matches.length === 1 && matches[0].needsReview == null) {
          row.crm = { ...row.crm, pending: false };
        }
      }
      return res(r.status, r.body);
    }
    if (u === `/api/founder/rounds/${rid}/investor-lifecycle`) return res(200, { ok: true, roundId: rid, rows: LIFECYCLE });
    if (u === "/api/founder/captable/commit-preview" && method === "POST")
      return res(200, previewReply(body, (FUNDED_QUEUE.entries as Array<{ invitationId: string }>).map(e => ({ invitationId: e.invitationId, amount: "1000", currency: "CAD", shares: "0" }))));
    if (/\/soft-circle\/[^/]+\/(wire-funded|funds-received)$/.test(u) && method === "POST") {
      const scId = u.split("/").at(-2)!;
      const item = SOFTS.find(c => c.id === scId);
      if (!item) return res(404, { ok: false, error: "SOFT_CIRCLE_NOT_FOUND" });
      const entry = {
        invitationId: item.invitationId ?? item.id, roundId: rid, companyId: COMPANY_ID,
        investorId: "u_s6_investor", amount: String(item.amount), currency: "CAD", shares: "0",
      };
      return res(200, { ok: true, entry });
    }
    if (/^\/api\/rounds\/[^/]+\/soft-circle\/[^/]+\/validate$/.test(u) && method === "POST") {
      const scId = u.split("/").at(-2)!;
      const current = SOFTS.find(c => c.id === scId);
      if (!current) return res(404, { ok: false, error: "soft_circle_not_found" });
      const changed = current.status === "intent";
      const confirmed = { ...current, roundId: rid, companyId: COMPANY_ID, status: "confirmed" };
      SOFTS = SOFTS.map(c => c.id === scId ? confirmed : c);
      return res(200, { ok: true, validated: true, scId, softCircle: confirmed, changed, replayed: !changed });
    }
    if (u === "/api/founder/captable/commit-funded-batch" && method === "POST") return res(200, BATCH_BODY);
    if (u === `/api/founder/captable/funded-queue?companyId=${COMPANY_ID}&roundId=${rid}`) return res(200, FUNDED_QUEUE);
    if (u === `/api/founder/captable/ledger?companyId=${COMPANY_ID}&roundId=${rid}`) return res(200, { entries: [], complianceHold: false, verified: { ok: true } });
    if (u.startsWith("/api/founder/captable/funded-queue") || u.startsWith("/api/founder/captable/ledger"))
      return res(404, { ok: false, error: "WRONG_URL", url: u });
    if (u.includes(`/api/rounds/${rid}/invitations`)) return res(200, []);
    if (u.includes(`/api/rounds/${rid}/soft-circles`)) return res(200, SOFTS);
    if (u.startsWith("/api/rounds?") || u === "/api/rounds") return res(200, ROUNDS_LIST);
    if (u === `/api/rounds/${rid}`) return res(200, { ...ROUND, pipeline: [] });
    if (u.includes("/securities")) return res(200, []);
    if (u.includes("investor-crm")) return res(200, { contacts: [] });
    if (u.includes("/api/auth/me")) return res(200, { id: "u_s6_founder", displayName: "Founder", role: "founder", identity: { email: "founder@s6.test" } });
    if (u.includes("/crm/contacts")) return res(200, []);
    return res(200, {});
  }));
}
const reconcilePosts = () => calls.filter(c => c.method === "POST" && c.url.endsWith("/investor-lifecycle/reconcile"));
const toastTitles = () => h.toastSpy.mock.calls.map(c => (c[0] as { title?: string })?.title);

function mount(page: "detail" | "list", search = "") {
  window.history.replaceState(null, "", `/founder/rounds/${h.routeId}${search}`);
  const Page = page === "detail" ? RoundDetail : Rounds;
  return render(<QueryClientProvider client={queryClient}><RoleProvider><TooltipProvider><Page /></TooltipProvider></RoleProvider></QueryClientProvider>);
}

beforeEach(() => {
  h.routeId = "rnd_s6_a";
  calls = [];
  ROUND = storedRound("rnd_s6_a");
  ROUNDS_LIST = [ROUND];
  SOFTS = [sc("sc_1", "intent")];
  LIFECYCLE = [lifeRow("sc_1", "soft_circled", false)];
  FUNDED_QUEUE = { entries: [], count: 0 };
  BATCH_BODY = { ok: true, committedCount: 0, entries: [] };
  reconcileResponder = okResults;
  h.toastSpy.mockReset();
  installFetch();
});
afterEach(() => { cleanup(); queryClient.clear(); vi.unstubAllGlobals(); window.history.replaceState(null, "", "/"); });

/* ── pure exports ──────────────────────────────────────────────────────────── */
describe("S6 · initialRoundTab (deep link parse)", () => {
  it("selects soft only for tab=soft; every other value or absence lands on invitations", () => {
    expect(initialRoundTab("?tab=soft")).toBe("soft");
    expect(initialRoundTab("tab=soft")).toBe("soft");
    expect(initialRoundTab("?x=1&tab=soft")).toBe("soft");
    for (const s of ["", "?", "?tab=", "?tab=terms", "?tab=SOFT", "?tab=soft%20", "?tabs=soft", "?tab=close"]) {
      expect(initialRoundTab(s)).toBe("invitations");
    }
  });
});

describe("S6 · crmSoftCircleSummary (CRM consumer correction §2.6)", () => {
  const legacyOld = { ts: "2026-01-01T00:00:00.000Z", amountUsd: 10_000, type: "soft_circle" };
  const legacyNew = { ts: "2026-03-01T00:00:00.000Z", amountUsd: 5_000, type: "soft_circle" };
  const fact = (sourceKind: string, factKind: string, ts: string) =>
    ({ ts, type: factKind, schemaVersion: 1 as const, sourceKind, factKind, amount: { state: "verified" } });

  it("returns zero and null for empty / missing history", () => {
    expect(crmSoftCircleSummary(undefined)).toEqual({ count: 0, last: null });
    expect(crmSoftCircleSummary(null)).toEqual({ count: 0, last: null });
    expect(crmSoftCircleSummary([])).toEqual({ count: 0, last: null });
  });

  it("counts legacy entries and soft-circle intents only; confirmation / funding / ledger facts are not soft circles", () => {
    const history = [
      legacyOld,
      fact("soft_circle", "intent_recorded", "2026-02-01T00:00:00.000Z"),
      fact("soft_circle", "confirmation_recorded", "2026-09-01T00:00:00.000Z"),
      fact("funded_queue", "funding_marked", "2026-09-02T00:00:00.000Z"),
      fact("captable_commit", "ledger_committed", "2026-09-03T00:00:00.000Z"),
    ];
    const s = crmSoftCircleSummary(history);
    expect(s.count).toBe(2);
    // last is the latest COUNTED entry — never a later funding/ledger fact.
    expect(s.last).toBe("2026-02-01T00:00:00.000Z");
  });

  it("requires BOTH sourceKind soft_circle and factKind intent_recorded for a source fact", () => {
    const history = [
      fact("funded_queue", "intent_recorded", "2026-05-01T00:00:00.000Z"),
      fact("soft_circle", "funding_marked", "2026-05-02T00:00:00.000Z"),
      fact("soft_circle", "ledger_committed", "2026-05-03T00:00:00.000Z"),
    ];
    expect(crmSoftCircleSummary(history)).toEqual({ count: 0, last: null });
  });

  it("last is the max valid ts among counted entries, not history[0]; invalid ts is counted but never chosen", () => {
    const bad = { ts: "not-a-date", amountUsd: 1, type: "soft_circle" };
    const history = [legacyOld, bad, legacyNew, fact("soft_circle", "intent_recorded", "2026-02-15T00:00:00.000Z")];
    const snapshot = JSON.stringify(history);
    const s = crmSoftCircleSummary(history);
    expect(s).toEqual({ count: 4, last: "2026-03-01T00:00:00.000Z" });
    expect(JSON.stringify(history)).toBe(snapshot); // no mutation, no synthesized amountUsd
    expect(crmSoftCircleSummary([bad])).toEqual({ count: 1, last: null });
  });
});

describe("S6 · reconcileRoundCrm (separate second step)", () => {
  it("posts de-duplicated, non-empty ids to the round's encoded reconcile URL and returns true without a toast", async () => {
    const t = vi.fn();
    const out = await reconcileRoundCrm("rnd s6/a", ["sc_1", "sc_1", "", "sc_2"], t);
    expect(out).toBe(true);
    const posts = reconcilePosts();
    expect(posts).toHaveLength(1);
    expect(posts[0].url).toBe("/api/founder/rounds/rnd%20s6%2Fa/investor-lifecycle/reconcile");
    expect(posts[0].body).toEqual({ softCircleIds: ["sc_1", "sc_2"] });
    expect(Object.keys(posts[0].body)).toEqual(["softCircleIds"]); // no stage/amount/currency/actor sent
    expect(t).not.toHaveBeenCalled();
  });

  it("no identified ids → pending copy, false, and NOTHING posted", async () => {
    const t = vi.fn();
    expect(await reconcileRoundCrm("rnd_s6_a", [], t)).toBe(false);
    expect(await reconcileRoundCrm("rnd_s6_a", ["", ""], t)).toBe(false);
    expect(reconcilePosts()).toHaveLength(0);
    expect(t).toHaveBeenCalledTimes(2);
    for (const c of t.mock.calls) expect(c[0]).toEqual({ title: PENDING, variant: "destructive" });
  });

  const refusals: Array<[string, (ids: string[]) => { status: number; body: unknown } | "network"]> = [
    ["503 crm_reconcile_unavailable", () => ({ status: 503, body: { ok: false, error: "crm_reconcile_unavailable" } })],
    ["404 wrong scope", () => ({ status: 404, body: { ok: false, error: "SOFT_CIRCLE_NOT_FOUND" } })],
    ["network error", () => "network"],
    ["200 ok:false", ids => ({ status: 200, body: { ok: false, results: okResults(ids).body.results } })],
    ["200 results not an array", () => ({ status: 200, body: { ok: true, results: {} } })],
    ["200 id mismatch", () => ({ status: 200, body: { ok: true, results: [{ softCircleId: "sc_other", needsReview: null }] } })],
    ["200 missing row for one id", ids => ({ status: 200, body: { ok: true, results: okResults(ids.slice(0, 1)).body.results } })],
    ["200 duplicate row for one id", ids => ({ status: 200, body: { ok: true, results: [okResults([ids[0]]).body.results[0], okResults([ids[0]]).body.results[0]] } })],
    ["200 needsReview unlinked", ids => ({ status: 200, body: { ok: true, results: ids.map(id => ({ softCircleId: id, changed: false, needsReview: "unlinked" })) } })],
    ["200 needsReview amount_conflict on one", ids => ({ status: 200, body: { ok: true, results: ids.map((id, i) => ({ softCircleId: id, changed: i === 0, needsReview: i === 1 ? "amount_conflict" : null })) } })],
  ];
  for (const [label, responder] of refusals) {
    it(`refusal (${label}) → false with exactly one fixed pending toast`, async () => {
      reconcileResponder = responder;
      const t = vi.fn();
      expect(await reconcileRoundCrm("rnd_s6_a", ["sc_1", "sc_2"], t)).toBe(false);
      expect(reconcilePosts()).toHaveLength(1);
      expect(t).toHaveBeenCalledTimes(1);
      expect(t.mock.calls[0][0]).toEqual({ title: PENDING, variant: "destructive" });
    });
  }

  it("A→B: reconcile for round A posts only to A and invalidates only A's lifecycle key", async () => {
    const spy = vi.spyOn(queryClient, "invalidateQueries");
    const t = vi.fn();
    expect(await reconcileRoundCrm("rnd_s6_a", ["sc_1"], t)).toBe(true);
    reconcileResponder = () => ({ status: 503, body: { ok: false } });
    expect(await reconcileRoundCrm("rnd_s6_b", ["sc_9"], t)).toBe(false);
    const posts = reconcilePosts();
    expect(posts.map(p => p.url)).toEqual([
      "/api/founder/rounds/rnd_s6_a/investor-lifecycle/reconcile",
      "/api/founder/rounds/rnd_s6_b/investor-lifecycle/reconcile",
    ]);
    expect(posts.map(p => p.body.softCircleIds)).toEqual([["sc_1"], ["sc_9"]]);
    const keys = spy.mock.calls.map(c => JSON.stringify((c[0] as { queryKey?: unknown })?.queryKey));
    const aKey = JSON.stringify(["/api/founder/rounds/rnd_s6_a/investor-lifecycle"]);
    const bKey = JSON.stringify(["/api/founder/rounds/rnd_s6_b/investor-lifecycle"]);
    expect(keys.filter(k => k === aKey)).toHaveLength(1);
    expect(keys.filter(k => k === bKey)).toHaveLength(1);
    // CRM caches are refreshed only on the successful (A) reconcile.
    expect(keys.filter(k => k === JSON.stringify(["/api/founder/crm/contacts"]))).toHaveLength(1);
    expect(t).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

/* ── mounted RoundDetail ───────────────────────────────────────────────────── */
const ALL_TRIGGERS = ["tab-invitations", "tab-soft", "tab-terms", "tab-plan", "tab-checklist", "tab-scenarios", "tab-docs", "tab-projection", "tab-close"];

describe("S6 · mounted RoundDetail tab deep link (C1/C2)", () => {
  it("C1 ?tab=soft activates the soft-circle book and keeps every other trigger", async () => {
    mount("detail", "?tab=soft");
    const soft = await screen.findByTestId("tab-soft", {}, { timeout: 5000 });
    await waitFor(() => expect(soft.getAttribute("data-state")).toBe("active"));
    expect(screen.getByTestId("tab-invitations").getAttribute("data-state")).toBe("inactive");
    for (const t of ALL_TRIGGERS) expect(screen.getByTestId(t)).toBeTruthy();
    expect(await screen.findByTestId("row-sc-sc_1")).toBeTruthy();
  }, 60_000);

  for (const search of ["", "?tab=terms", "?tab=SOFT"]) {
    it(`C2 '${search || "(none)"}' lands on invitations`, async () => {
      mount("detail", search);
      const inv = await screen.findByTestId("tab-invitations", {}, { timeout: 5000 });
      await waitFor(() => expect(inv.getAttribute("data-state")).toBe("active"));
      expect(screen.getByTestId("tab-soft").getAttribute("data-state")).toBe("inactive");
      for (const t of ALL_TRIGGERS) expect(screen.getByTestId(t)).toBeTruthy();
      expect(reconcilePosts()).toHaveLength(0); // mounting never writes CRM
    }, 60_000);
  }
});

/* RL2780 · W-D (D-R10) — blockers' "?tab=conversion" deep links open the Conversion tab,
   both on first mount and when the page is already showing another tab. */
describe("RL2780 · Conversion tab deep link", () => {
  it("parses ?tab=conversion (exact token only)", () => {
    expect(initialRoundTab("?tab=conversion")).toBe("conversion");
    expect(initialRoundTab("?x=1&tab=conversion")).toBe("conversion");
    expect(initialRoundTab("?tab=Conversion")).toBe("invitations");
  });
  it("?tab=conversion on mount activates the Conversion tab", async () => {
    mount("detail", "?tab=conversion");
    const conv = await screen.findByTestId("tab-conversion", {}, { timeout: 5000 });
    await waitFor(() => expect(conv.getAttribute("data-state")).toBe("active"));
    expect(screen.getByTestId("tab-invitations").getAttribute("data-state")).toBe("inactive");
  }, 60_000);
  it("an in-app navigation to ?tab=conversion switches an already-mounted page", async () => {
    mount("detail", "");
    const inv = await screen.findByTestId("tab-invitations", {}, { timeout: 5000 });
    await waitFor(() => expect(inv.getAttribute("data-state")).toBe("active"));
    window.history.pushState(null, "", `/founder/rounds/${h.routeId}?tab=conversion`);
    window.dispatchEvent(new Event("pushState"));
    await waitFor(() => expect(screen.getByTestId("tab-conversion").getAttribute("data-state")).toBe("active"));
  }, 60_000);
});

describe("S6 · mounted soft-circle book lifecycle rows", () => {
  it("renders the durable label, never promotes funding to cap table, and marks unverified amounts", async () => {
    SOFTS = [sc("sc_1", "confirmed"), sc("sc_2", "confirmed")];
    LIFECYCLE = [lifeRow("sc_1", "funded_queued", false), lifeRow("sc_2", "soft_circled", false, "unavailable")];
    mount("detail", "?tab=soft");
    await waitFor(() => expect(screen.getByTestId("badge-lifecycle-sc_1").textContent).toBe("Funding recorded"), { timeout: 5000 });
    expect(screen.getByTestId("badge-lifecycle-sc_1").textContent).not.toContain("cap table");
    expect(screen.getByTestId("badge-crm-synced-sc_1").textContent).toBe("CRM up to date");
    expect(screen.queryByTestId("button-crm-retry-sc_1")).toBeNull();
    expect(screen.getByTestId("row-sc-sc_2").textContent).toContain("Amount not verified");
    expect(screen.getByTestId("row-sc-sc_1").textContent).not.toContain("Amount not verified");
    expect(reconcilePosts()).toHaveLength(0);
  }, 60_000);
});

describe("S6 · mounted second step after a completed money action (C4)", () => {
  it("wire-funded 200 then reconcile 503: money toast stands, pending copy shown, never 'failed'", async () => {
    SOFTS = [sc("sc_1", "confirmed")];
    reconcileResponder = () => ({ status: 503, body: { ok: false, error: "crm_reconcile_unavailable" } });
    mount("detail", "?tab=soft");
    fireEvent.click(await screen.findByTestId("button-wire-funded-sc_1", {}, { timeout: 5000 }));
    await confirmFundsReview();
    await waitFor(() => expect(toastTitles()).toContain(PENDING));
    expect(toastTitles()).toContain("Wire funded");
    expect(toastTitles()).not.toContain("Failed to mark funded");
    const wire = calls.filter(c => c.method === "POST" && c.url === "/api/founder/rounds/rnd_s6_a/soft-circle/sc_1/funds-received");
    expect(wire).toHaveLength(1);
    const posts = reconcilePosts();
    expect(posts).toHaveLength(1);
    expect(posts[0].url).toBe("/api/founder/rounds/rnd_s6_a/investor-lifecycle/reconcile");
    expect(posts[0].body).toEqual({ softCircleIds: ["sc_1"] });
    expect(calls.indexOf(wire[0])).toBeLessThan(calls.indexOf(posts[0]));
    expect(toastTitles().indexOf("Wire funded")).toBeLessThan(toastTitles().indexOf(PENDING));
  }, 60_000);

  it("validate 200 then reconcile 503: 'Soft-circle confirmed' and the pending copy both appear", async () => {
    SOFTS = [sc("sc_1", "intent")];
    reconcileResponder = () => ({ status: 503, body: { ok: false, error: "crm_reconcile_unavailable" } });
    mount("detail", "?tab=soft");
    fireEvent.click(await screen.findByTestId("button-confirm-sc_1", {}, { timeout: 5000 }));
    fireEvent.change(await screen.findByTestId("input-founder-confirm-name"), { target: { value: "Ada Founder" } });
    fireEvent.click(screen.getByTestId("checkbox-founder-confirm-ack"));
    fireEvent.click(screen.getByTestId("button-founder-confirm-submit"));
    await waitFor(() => expect(toastTitles()).toContain(PENDING), { timeout: 5000 });
    expect(toastTitles()).toContain("Soft-circle confirmed");
    expect(toastTitles()).not.toContain("Could not confirm on server");
    const validate = calls.filter(c => c.method === "POST" && c.url === "/api/rounds/rnd_s6_a/soft-circle/sc_1/validate");
    expect(validate).toHaveLength(1);
    const posts = reconcilePosts();
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toEqual({ softCircleIds: ["sc_1"] });
    expect(calls.indexOf(validate[0])).toBeLessThan(calls.indexOf(posts[0]));
  }, 60_000);

  it("validate refused → no reconcile is attempted", async () => {
    SOFTS = [sc("sc_1", "intent")];
    const base = (globalThis.fetch as unknown as (u: unknown, i?: RequestInit) => Promise<Response>);
    vi.stubGlobal("fetch", vi.fn(async (u: unknown, i?: RequestInit) => {
      if (String(u).endsWith("/soft-circle/sc_1/validate")) { calls.push({ method: "POST", url: String(u), body: {} }); return res(409, { ok: false, error: "state_conflict" }); }
      return base(u, i);
    }));
    mount("detail", "?tab=soft");
    fireEvent.click(await screen.findByTestId("button-confirm-sc_1", {}, { timeout: 5000 }));
    fireEvent.change(await screen.findByTestId("input-founder-confirm-name"), { target: { value: "Ada Founder" } });
    fireEvent.click(screen.getByTestId("checkbox-founder-confirm-ack"));
    fireEvent.click(screen.getByTestId("button-founder-confirm-submit"));
    await waitFor(() => expect(toastTitles()).toContain("Could not confirm on server"), { timeout: 5000 });
    expect(toastTitles()).not.toContain("Soft-circle confirmed");
    expect(toastTitles()).not.toContain(PENDING);
    expect(reconcilePosts()).toHaveLength(0);
  }, 60_000);

  it("batch commit maps valid committed queue keys through the loaded book (invitationId ?? id); nonmatching soft circles ignored", async () => {
    SOFTS = [sc("sc_1", "confirmed", "inv_1"), sc("sc_2", "confirmed", "inv_2"), sc("sc_3", "confirmed", null)];
    LIFECYCLE = [lifeRow("sc_1", "confirmed", false), lifeRow("sc_2", "funded_queued", false), lifeRow("sc_3", "funded_queued", false)];
    FUNDED_QUEUE = { entries: [{ invitationId: "inv_2" }, { invitationId: "sc_3" }], count: 2 };
    BATCH_BODY = { ok: true, committedCount: 2, entries: [
      { invitationId: "inv_2", roundId: h.routeId, companyId: COMPANY_ID, state: "committed" },
      { invitationId: "sc_3", roundId: h.routeId, companyId: COMPANY_ID, state: "committed" },
    ] };
    mount("detail", "?tab=soft");
    const btn = await screen.findByTestId("button-commit-funded", {}, { timeout: 5000 });
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(btn);
    await confirmCommitReview();
    await waitFor(() => expect(reconcilePosts()).toHaveLength(1), { timeout: 5000 });
    expect(reconcilePosts()[0].body).toEqual({ softCircleIds: ["sc_2", "sc_3"] });
    expect(toastTitles()).toContain("Funded entries committed");
    expect(toastTitles()).not.toContain(PENDING);
  }, 60_000);

  it("batch commit with committedCount 0 → no reconcile", async () => {
    SOFTS = [sc("sc_1", "confirmed", "inv_1")];
    FUNDED_QUEUE = { entries: [{ invitationId: "inv_1" }], count: 1 };
    BATCH_BODY = { ok: true, committedCount: 0, entries: [], message: "Nothing waiting to commit." };
    mount("detail", "?tab=soft");
    const btn = await screen.findByTestId("button-commit-funded", {}, { timeout: 5000 });
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(btn);
    await confirmCommitReview();
    await waitFor(() => expect(toastTitles()).toContain("No funded entries"));
    expect(reconcilePosts()).toHaveLength(0);
  }, 60_000);
});

describe("S6 · mounted CRM retry (C3/C5)", () => {
  it("C5 pending row → retry posts only that id; 200 clears pending and shows CRM up to date", async () => {
    SOFTS = [sc("sc_1", "confirmed"), sc("sc_2", "confirmed")];
    LIFECYCLE = [lifeRow("sc_1", "confirmed", true), lifeRow("sc_2", "confirmed", false)];
    mount("detail", "?tab=soft");
    const retry = await screen.findByTestId("button-crm-retry-sc_1", {}, { timeout: 5000 });
    expect(retry.textContent).toBe("CRM pending — retry");
    expect((retry as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByTestId("button-crm-retry-sc_2")).toBeNull();
    fireEvent.click(retry);
    await waitFor(() => expect(screen.queryByTestId("button-crm-retry-sc_1")).toBeNull(), { timeout: 5000 });
    expect(screen.getByTestId("badge-crm-synced-sc_1").textContent).toBe("CRM up to date");
    const posts = reconcilePosts();
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toEqual({ softCircleIds: ["sc_1"] });
    expect(toastTitles()).not.toContain(PENDING);
  }, 60_000);

  for (const [label, responder] of [
    ["503", () => ({ status: 503, body: { ok: false, error: "crm_reconcile_unavailable" } })],
    ["id mismatch", () => ({ status: 200, body: { ok: true, results: [{ softCircleId: "sc_2", needsReview: null }] } })],
  ] as Array<[string, typeof reconcileResponder]>) {
    it(`C5 retry refused (${label}) keeps the row pending and re-enables retry`, async () => {
      SOFTS = [sc("sc_1", "confirmed")];
      LIFECYCLE = [lifeRow("sc_1", "confirmed", true)];
      reconcileResponder = responder;
      mount("detail", "?tab=soft");
      fireEvent.click(await screen.findByTestId("button-crm-retry-sc_1", {}, { timeout: 5000 }));
      await waitFor(() => expect(toastTitles()).toContain(PENDING));
      await waitFor(() => expect((screen.getByTestId("button-crm-retry-sc_1") as HTMLButtonElement).disabled).toBe(false));
      expect(screen.getByTestId("button-crm-retry-sc_1").textContent).toBe("CRM pending — retry");
      expect(screen.queryByTestId("badge-crm-synced-sc_1")).toBeNull();
      expect(reconcilePosts()).toHaveLength(1);
      expect(LIFECYCLE[0].crm.pending).toBe(true);
    }, 60_000);
  }

  it("C3 archived round: no usable reconcile/retry control and clicking posts nothing", async () => {
    ROUND = storedRound("rnd_s6_a", { archivedAt: "2026-09-20T00:00:00.000Z" });
    SOFTS = [sc("sc_1", "confirmed")];
    LIFECYCLE = [lifeRow("sc_1", "confirmed", true)];
    mount("detail", "?tab=soft");
    await screen.findByTestId("badge-lifecycle-sc_1", {}, { timeout: 5000 });
    await waitFor(() => expect(screen.getByTestId("badge-lifecycle-sc_1").textContent).toBe("Confirmed"));
    const retry = screen.queryByTestId("button-crm-retry-sc_1") as HTMLButtonElement | null;
    if (retry) {
      expect(retry.disabled).toBe(true);
      fireEvent.click(retry);
    }
    await new Promise(r => setTimeout(r, 50));
    expect(reconcilePosts()).toHaveLength(0);
    expect(toastTitles()).not.toContain(PENDING);
  }, 60_000);
});

/* ── mounted Rounds card (C6) ──────────────────────────────────────────────── */
describe("S6 · mounted Rounds card deep link (C6)", () => {
  it("links non-archived rounds to ?tab=soft and renders no link for archived rounds", async () => {
    const live = storedRound("rnd_s6_live", { createdAt: "2026-09-02T00:00:00.000Z" });
    const archived = storedRound("rnd_s6_arch", { createdAt: "2026-09-01T00:00:00.000Z", archivedAt: "2026-09-10T00:00:00.000Z" });
    ROUNDS_LIST = [live, archived];
    mount("list");
    const link = await screen.findByTestId("link-review-investors-rnd_s6_live", {}, { timeout: 5000 });
    expect(link.getAttribute("href")).toBe("/founder/rounds/rnd_s6_live?tab=soft");
    expect(link.textContent).toContain("Review investors and confirm funding");
    expect(await screen.findByTestId("card-round-rnd_s6_arch")).toBeTruthy();
    expect(screen.queryByTestId("link-review-investors-rnd_s6_arch")).toBeNull();
    expect(screen.getByTestId("button-unarchive-rnd_s6_arch")).toBeTruthy();
    expect(reconcilePosts()).toHaveLength(0);
  }, 60_000);
});
