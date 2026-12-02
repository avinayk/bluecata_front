/**
 * Staged-only mounted RoundDetail fixture. To adopt, copy this file and the two
 * adjacent tests into client/src/pages/founder/__tests__/ unchanged as a set.
 * Based on slide13c_s6_lifecycle_client.test.tsx; no production modules mocked
 * except toast, telemetry, active-company context and routing.
 * Do not run against production or the frozen candidate during preflight.
 */
import { cleanup, render } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { vi } from "vitest";
import RoundDetail from "../RoundDetail";
import { RoleProvider } from "@/lib/role";
import { queryClient } from "@/lib/queryClient";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useTermSheetStore } from "@/lib/termsheet/store";
import { previewReply } from "@/components/founder/__tests__/reviewDialogDriver";

class ResizeObserverStub { observe(): void {} unobserve(): void {} disconnect(): void {} }
(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= ResizeObserverStub;
if (!(Element.prototype as unknown as { hasPointerCapture?: unknown }).hasPointerCapture)
  (Element.prototype as unknown as { hasPointerCapture: () => boolean }).hasPointerCapture = () => false;
if (!(Element.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView)
  (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = () => {};

export const COMPANY = "co_confirm_fixture";
export const ROUND = "rnd_confirm_fixture";
export const SC = "sc_confirm_fixture";
export const INV = "inv_confirm_fixture";
const spies = vi.hoisted(() => ({ toast: vi.fn(), emit: vi.fn() }));
export { spies };

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: (value: unknown) => spies.toast(value) }),
  toast: (value: unknown) => spies.toast(value),
}));
vi.mock("@/lib/sprint3", async () => ({
  ...(await vi.importActual<Record<string, unknown>>("@/lib/sprint3")),
  emit: spies.emit,
}));
vi.mock("@/lib/useActiveCompany", () => ({
  useActiveCompanyId: () => "co_confirm_fixture",
  useActiveCompany: () => ({
    isLoading: false,
    data: { activeCompanyId: "co_confirm_fixture", company: { id: "co_confirm_fixture", companyId: "co_confirm_fixture", companyName: "Fixture Co", billing: { plan: "founder_pro" } } },
  }),
}));
vi.mock("wouter", async () => {
  const original = await vi.importActual<Record<string, unknown>>("wouter");
  const react = await vi.importActual<typeof import("react")>("react");
  return {
    ...original,
    useParams: () => ({ id: "rnd_confirm_fixture" }),
    useLocation: () => ["/founder/rounds/rnd_confirm_fixture", () => {}],
    Link: ({ href, children, ...rest }: { href?: string; children?: ReactNode }) =>
      react.createElement("a", { href: href ?? "#", ...rest }, children),
  };
});

export type CapturedCall = { method: string; url: string; body?: unknown };
type Reply = { status: number; body: unknown };
export type Fixture = {
  round: Record<string, unknown>;
  softs: Array<Record<string, unknown>>;
  lifecycle: Array<Record<string, unknown>>;
  queue: { entries: Array<Record<string, unknown>>; count: number };
  ledger: { entries: Array<Record<string, unknown>>; complianceHold: boolean; verified: { ok: boolean } };
  queueStatus: number;
  ledgerStatus: number;
  validate: Reply | (() => Promise<Response>);
  wire: Reply | (() => Promise<Response>);
  reject: Reply;
  commit: Reply | (() => Promise<Response>);
};
export let fixture: Fixture;
export let calls: CapturedCall[] = [];
export const postCalls = (suffix: string) => calls.filter(c => c.method === "POST" && c.url.endsWith(suffix));
export const toastTitles = () => spies.toast.mock.calls.map(c => String((c[0] as { title?: string })?.title ?? ""));
export const circle = (status: string, id = SC) => ({
  id, invitationId: INV, roundId: ROUND, companyId: COMPANY,
  investorName: "Ada Investor", amount: 25_008, amountMinor: 2_500_800,
  currency: "CAD", status, createdAt: "2026-09-27T00:00:00Z",
});
export const fundedEntry = (shares = "0") => ({
  invitationId: INV, roundId: ROUND, companyId: COMPANY,
  investorId: "inv_user_fixture", amount: "25008", currency: "CAD", shares,
});
export const life = (durableState: string, softCircleId = SC) => ({
  softCircleId, invitationId: INV, durableState,
  facts: [{ factKind: "intent_recorded", amount: { state: "recorded", amountMinor: "2500800", currency: "CAD" } }],
  crm: { state: "linked", stage: "soft_circle", pending: false },
});
export const response = (status: number, body: unknown): Response => {
  const raw = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300, status, statusText: String(status),
    headers: new Headers({ "content-type": "application/json" }),
    text: async () => raw, json: async () => JSON.parse(raw),
    clone: () => response(status, body),
  } as unknown as Response;
};

export function resetFixture() {
  calls = [];
  spies.toast.mockReset();
  spies.emit.mockReset();
  useTermSheetStore.setState({ softCircleSigs: {} });
  fixture = {
    round: {
      id: ROUND, companyId: COMPANY, name: "CAD SAFE Fixture", type: "seed",
      instrument: "safe_post", state: "active", currency: "CAD", region: "CA",
      targetAmount: 500_000, pricePerShare: null, minTicket: 100,
      openDate: "2026-09-01", closeDate: "2027-06-30", tranches: [],
      invitations: [], softCommits: [], archivedAt: null,
    },
    softs: [circle("intent")], lifecycle: [life("soft_circled")],
    queue: { entries: [], count: 0 },
    ledger: { entries: [], complianceHold: false, verified: { ok: true } },
    queueStatus: 200, ledgerStatus: 200,
    validate: { status: 200, body: { ok: true, scId: SC, validated: true, changed: true, replayed: false, softCircle: circle("confirmed") } },
    wire: { status: 200, body: { ok: true, entry: fundedEntry() } },
    reject: { status: 409, body: { ok: false, error: "FUNDED_ENTRY_PRESENT", message: "Funds are recorded for this entry." } },
    commit: { status: 200, body: { ok: true, committedCount: 0, entries: [] } },
  };
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const method = String(init?.method ?? "GET").toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url: u, body });
    if (method === "POST" && u.endsWith("/validate"))
      return typeof fixture.validate === "function" ? fixture.validate() : response(fixture.validate.status, fixture.validate.body);
    /* RL2780 · W-B — the review dialogs: the figures read, and the atomic funds
       review, which answers with the same receipt shape as the legacy wire-funded. */
    if (method === "POST" && u === "/api/founder/captable/commit-preview")
      return response(200, previewReply(body as { scope?: string }, fixture.queue.entries.map((e) => ({
        invitationId: String((e as { invitationId?: unknown }).invitationId ?? ""), amount: "25008", currency: "CAD", shares: "0" }))));
    if (method === "POST" && u.endsWith("/funds-received"))
      return typeof fixture.wire === "function" ? fixture.wire() : response(fixture.wire.status, fixture.wire.body);
    if (method === "POST" && u.endsWith("/wire-funded"))
      return typeof fixture.wire === "function" ? fixture.wire() : response(fixture.wire.status, fixture.wire.body);
    if (method === "POST" && u.endsWith("/reject")) return response(fixture.reject.status, fixture.reject.body);
    if (method === "POST" && u === "/api/founder/captable/commit-funded-batch")
      return typeof fixture.commit === "function" ? fixture.commit() : response(fixture.commit.status, fixture.commit.body);
    if (method === "POST" && u.endsWith("/investor-lifecycle/reconcile"))
      return response(200, { ok: true, results: [ { softCircleId: SC, needsReview: null } ] });
    if (u === `/api/founder/rounds/${ROUND}/investor-lifecycle`)
      return response(200, { ok: true, roundId: ROUND, rows: fixture.lifecycle });
    if (u === `/api/founder/captable/funded-queue?companyId=${COMPANY}&roundId=${ROUND}`)
      return response(fixture.queueStatus, fixture.queueStatus === 200 ? fixture.queue : { ok: false, error: "queue_unavailable" });
    if (u === `/api/founder/captable/ledger?companyId=${COMPANY}&roundId=${ROUND}`)
      return response(fixture.ledgerStatus, fixture.ledgerStatus === 200 ? fixture.ledger : { ok: false, error: "ledger_unavailable" });
    if (u.startsWith("/api/founder/captable/funded-queue") || u.startsWith("/api/founder/captable/ledger"))
      return response(404, { ok: false, error: "WRONG_URL", url: u });
    if (u === `/api/rounds/${ROUND}/soft-circles`) return response(200, fixture.softs);
    if (u === `/api/rounds/${ROUND}/invitations`) return response(200, []);
    if (u === `/api/rounds/${ROUND}`) return response(200, { ...fixture.round, pipeline: [] });
    if (u === "/api/auth/me") return response(200, { id: "u_founder", role: "founder", displayName: "Founder", identity: { email: "founder@test.example" } });
    if (u.startsWith("/api/rounds?") || u === "/api/rounds") return response(200, [fixture.round]);
    if (u.includes("/securities") || u.includes("/crm/contacts")) return response(200, []);
    return response(200, {});
  }));
}
export function mountRound() {
  window.history.replaceState(null, "", `/founder/rounds/${ROUND}?tab=soft`);
  return render(<QueryClientProvider client={queryClient}><RoleProvider><TooltipProvider><RoundDetail /></TooltipProvider></RoleProvider></QueryClientProvider>);
}
export function teardownFixture() {
  cleanup(); queryClient.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
}
