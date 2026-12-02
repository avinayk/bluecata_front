/**
 * Partner API hub · Wave 1 · Group C — what the Partner integrations DOM tests share: the faked fetch
 * boundary, the JSON of W1_INTERFACES section 3, and the mount.
 *
 * Only `apiRequest` is faked (each test file replaces it and hands its calls to `handle` below); the
 * production page and its components are rendered as they are. The guidance reader is answered from
 * `harness.approvedGuidance`, which starts EMPTY, so every sentence a test reads is the seeded wording
 * of its `partner_intake.admin.*` record unless the test approves a record itself.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import AdminPartnerIntegrations from "../PartnerIntegrations";
import { ApiError } from "@/lib/queryClient";
import { RoleProvider } from "@/lib/role";
import { PARTNER_INTAKE_ADMIN_SEED } from "@/components/admin/partnerIntegrations/adminCopy.generated";

export interface Call { method: string; url: string; body: unknown }
export type Answer = { status: number; body: unknown };
export type Handler = (body: unknown) => Answer | Promise<Answer>;

export const seedBody = (key: string): string => PARTNER_INTAKE_ADMIN_SEED[`partner_intake.admin.${key}`].body;
export const seedTitle = (key: string): string => PARTNER_INTAKE_ADMIN_SEED[`partner_intake.admin.${key}`].title as string;

export const json = (body: unknown, status = 200): Answer => ({ status, body });
export const fail = (): Answer => json({ error: "INTERNAL", message: "boom" }, 500);
export const never = () => new Promise<Answer>(() => {});

export const T0 = "2026-11-01T10:00:00.000Z";
export const T1 = "2026-11-02T11:30:00.000Z";
export const NOTICES_URL = "/api/admin/guidance?key=partner_intake.email.claim_invitation&status=approved&audience=founder";
export const INT = "/api/admin/partner-integrations/int_1";
export const PARTNER_URL = "/admin/partner-integrations?partner=ip_1";
export const tabUrl = (tab: string) => `/admin/partner-integrations?integration=int_1&tab=${tab}`;

/* ---------- the JSON shapes of W1_INTERFACES section 3 ---------- */
export const partner = (over: Record<string, unknown> = {}) => ({
  id: "ip_1", legalName: "Northwind Ventures Inc.", displayName: "Northwind", websiteUrl: "https://northwind.example",
  billingEmail: "billing@northwind.example", billingContactName: "Dana Reyes", status: "draft", agreementVersion: null,
  agreementSignedAt: null, agreementRecordedAt: null, integrationCount: 1, createdAt: T0, updatedAt: T1, ...over,
});
export const integration = (over: Record<string, unknown> = {}) => ({
  id: "int_1", intakePartnerId: "ip_1", partnerDisplayName: "Northwind", mode: "test", status: "disabled", readLimit: 600,
  writeLimit: 120, rateWindowSeconds: 60, invitationsPerDay: 200, openBatchesMax: 2, claimWindowDays: 60,
  testRecipientDomains: ["northwind.example"], activeKeyCount: 1,
  companyCounts: { invited: 3, held: 1, accepted: 5, declined: 0, expired: 2, revoked: 0 }, createdAt: T0, ...over,
});
export const partnerKey = (over: Record<string, unknown> = {}) => ({
  id: "pk_1", label: "Production importer", scopes: ["companies:read", "companies:write"], status: "pending", notBefore: T0,
  expiresAt: null, lastUsedAt: null, revokedAt: null, revokeReason: null, createdAt: T0, ...over,
});
export const company = (over: Record<string, unknown> = {}) => ({
  linkId: "lnk_1", companyId: "co_1", externalRef: "NW-0001", state: "invited", transferAt: T0, claimDeadlineAt: "2026-12-31T10:00:00.000Z",
  claimedAt: null, expiredAt: null, declinedAt: null, resendCount: 1, invitationSendState: "handed_off", invitationSendAttempts: 1,
  invitationSentAt: T0, coFounderCount: 2, companyName: "Acme Robotics", failedCofounderSends: 0, ...over,
});
export const failedCompany = (over: Record<string, unknown> = {}) => company({
  linkId: "lnk_2", companyId: "co_2", externalRef: "NW-0002", state: "expired", invitationSendState: "failed", invitationSendAttempts: 10,
  companyName: null, coFounderCount: 0, resendCount: 0, ...over,
});
export const environment = (over: Record<string, unknown> = {}) => ({
  processEnvironment: "test", lock: { environment: "test", setAt: T0, setBy: "admin_1" }, kekUsable: true, kekVersion: 1, mailMode: "dry_run", ...over,
});

export function baseRoutes(): Record<string, Handler> {
  return {
    "GET /api/admin/intake-partners": () => json({
      items: [partner(), partner({ id: "ip_2", displayName: "Helix", legalName: "Helix Capital LLC", status: "active", agreementVersion: "2026-10", integrationCount: 0 })],
      total: 2,
    }),
    "GET /api/admin/partner-integrations": () => json({ items: [integration()], total: 1 }),
    "GET /api/admin/intake-partners/ip_1": () => json({
      ...partner(),
      history: [{ id: "h_1", changeKind: "created", beforeJson: null, afterJson: {}, actorId: "admin_1", reason: "First partner of the programme", createdAt: T0 }],
      integrations: [integration()],
    }),
    "GET /api/admin/partner-api/environment": () => json(environment()),
    [`GET ${INT}`]: () => json({ ...integration(), keys: [partnerKey(), partnerKey({ id: "pk_2", label: "Old importer", status: "revoked", revokedAt: T1, revokeReason: "Rotated" })] }),
    [`GET ${INT}/companies`]: () => json({ items: [company(), failedCompany()], total: 2 }),
    [`GET ${INT}/companies?state=expired`]: () => json({ items: [failedCompany()], total: 1 }),
    [`GET ${INT}/batches`]: () => json({
      items: [{ id: "b_1", state: "running", counts: { accepted: 40, invited: 30, refused: 4, held: 1, pending: 5 }, createdAt: T0, completedAt: null }],
      total: 1,
    }),
    [`GET ${INT}/operations?state=held`]: () => json({
      items: [{ id: "op_1", operation: "POST /companies", idempotencyKey: "idem-1", state: "held", companyId: "co_9", companyName: "Northwind Robotics", externalRef: "NW-0009", holdReason: "ANSWER_NOT_STORED", parentOperationId: null, batchOrdinal: null, attempts: 2, createdAt: T0, updatedAt: T1 }],
      total: 1,
    }),
    [`GET ${INT}/activity?limit=50`]: () => json({
      items: [{ id: "a_2", keyId: "pk_1", operationId: "op_1", requestId: "r_1", actorKind: "integration_key", actorId: null, action: "company.create", targetKind: "company", targetId: "co_1", outcome: "allowed", httpStatus: 201, reasonCode: null, safeDetail: { externalRef: "NW-0001" }, createdAt: T1 }],
      total: 1,
    }),
    [`GET ${NOTICES_URL}`]: () => json({
      ok: true, approvers: [],
      records: [{ id: "g_notice_1", key: "partner_intake.email.claim_invitation", title: "A partner has set up your company", version: 2, status: "approved" }],
    }),
  };
}

/* ---------- the faked fetch boundary ---------- */
export const harness: {
  calls: Call[];
  routes: Record<string, Handler>;
  approvedGuidance: Record<string, { title: string | null; body: string }>;
  guidanceUnreadable: boolean;
  client: QueryClient;
} = { calls: [], routes: {}, approvedGuidance: {}, guidanceUnreadable: false, client: new QueryClient() };

export function resetHarness(): void {
  harness.calls = [];
  harness.routes = baseRoutes();
  harness.approvedGuidance = {};
  harness.guidanceUnreadable = false;
  window.localStorage.clear();
  window.sessionStorage.clear();
}

export const guidanceKeysOf = (url: string): string[] =>
  (new URLSearchParams(url.slice(url.indexOf("?") + 1)).get("keys") ?? "").split(",").filter(Boolean);

/** What the faked `apiRequest` does with one call. */
export async function handle(method: string, url: string, body?: unknown): Promise<Response> {
  harness.calls.push({ method, url, body });
  if (url.startsWith("/api/guidance?")) {
    if (harness.guidanceUnreadable) throw new ApiError(503, "guidance unreadable", "GUIDANCE_UNAVAILABLE", {});
    const records: Record<string, unknown> = {};
    const missing: string[] = [];
    for (const k of guidanceKeysOf(url)) {
      const approved = harness.approvedGuidance[k];
      if (approved) records[k] = { ...approved, why: null, example: null, ruleReference: null, glossaryKeys: null, version: 2 };
      else missing.push(k);
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, records, missing }) } as Response;
  }
  const handler = harness.routes[`${method} ${url}`];
  if (!handler) throw new ApiError(404, "not found", "NOT_FOUND", { error: "NOT_FOUND" });
  const answer = await handler(body);
  if (answer.status >= 400) {
    const payload = answer.body as { error?: string };
    throw new ApiError(answer.status, "refused", payload?.error ?? null, payload);
  }
  return { ok: true, status: answer.status, json: async () => answer.body } as Response;
}

export const writes = (): Call[] => harness.calls.filter((c) => c.method !== "GET");

export function mount(url = "/admin/partner-integrations") {
  window.history.pushState({}, "", url);
  harness.client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={harness.client}><Router><RoleProvider><AdminPartnerIntegrations /></RoleProvider></Router></QueryClientProvider>,
  );
}

export const text = (testId: string) => screen.getByTestId(testId).textContent;
export const click = (testId: string) => fireEvent.click(screen.getByTestId(testId));
export const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });
export const disabled = (testId: string) => (screen.getByTestId(testId) as HTMLButtonElement).disabled;
