/**
 * Partner API hub · Wave 1 · Group C — the admin JSON shapes of W1_INTERFACES section 3 and the calls
 * the Partner integrations pages make. Reads go through `apiRequest` (the session helper every admin
 * page uses); nothing here keeps a response.
 */
import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import type { AdminCopy } from "./copy";

export const PARTNER_SCOPES = [
  "companies:read",
  "companies:write",
  "invitations:resend",
  "sponsorships:write",
  "webhooks:manage",
] as const;
export type PartnerScope = (typeof PARTNER_SCOPES)[number];

/** The guidance key part of each scope's label and help. */
export const SCOPE_COPY_KEY: Record<PartnerScope, string> = {
  "companies:read": "keys.scope_companies_read",
  "companies:write": "keys.scope_companies_write",
  "invitations:resend": "keys.scope_invitations_resend",
  "sponsorships:write": "keys.scope_sponsorships_write",
  "webhooks:manage": "keys.scope_webhooks_manage",
};

export const LINK_STATES = ["invited", "held", "accepted", "declined", "expired", "revoked"] as const;
export type LinkState = (typeof LINK_STATES)[number];

export interface ListOf<T> { items: T[]; total: number }

export interface IntakePartner {
  id: string;
  legalName: string;
  displayName: string;
  websiteUrl: string | null;
  billingEmail: string;
  billingContactName: string;
  status: string;
  agreementVersion: string | null;
  agreementSignedAt: string | null;
  agreementRecordedAt: string | null;
  integrationCount: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface PartnerHistoryRow {
  id: string;
  changeKind: string;
  beforeJson: unknown;
  afterJson: unknown;
  actorId: string | null;
  reason: string | null;
  createdAt: string;
}

export interface CompanyCounts { invited: number; held: number; accepted: number; declined: number; expired: number; revoked: number }

export interface Integration {
  id: string;
  intakePartnerId: string;
  partnerDisplayName: string;
  mode: string;
  status: string;
  readLimit: number;
  writeLimit: number;
  rateWindowSeconds: number;
  invitationsPerDay: number;
  openBatchesMax: number;
  claimWindowDays: number;
  testRecipientDomains: string[];
  activeKeyCount: number | null;
  companyCounts: CompanyCounts | null;
  createdAt: string;
}

export interface IntakePartnerDetail extends IntakePartner {
  history: PartnerHistoryRow[];
  integrations: Integration[];
}

export interface PartnerKey {
  id: string;
  label: string;
  scopes: string[];
  status: string;
  notBefore: string | null;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  createdAt: string;
}

export interface IntegrationDetail extends Integration { keys: PartnerKey[] }

/** The one response that carries the two secrets (W1_INTERFACES section 3, `POST .../keys`). */
export interface IssuedKey { key: PartnerKey; keyId: string; apiSecret: string; signingSecret: string }

export interface EnvironmentState {
  processEnvironment: "live" | "test" | null;
  lock: { environment: string; setAt: string; setBy: string } | null;
  kekUsable: boolean;
  kekVersion: number | null;
  mailMode: string;
  /** Whether the host partners sign their requests for is set on this server; absent on a server that does not answer it. */
  authorityConfigured?: boolean;
  authority?: string | null;
}

/** One integration's held operations, as the Held operations tab reads them. */
export const heldOperationsPath = (integrationId: string) => `${PATHS.integration(integrationId)}/operations?state=held`;

/** The count a list answer states, or null when the answer is not a list (never read as zero). */
export function listTotal(data: unknown): number | null {
  return asList<unknown>(data)?.total ?? null;
}

export interface ActivityRow {
  id: string;
  keyId: string | null;
  operationId: string | null;
  requestId: string | null;
  actorKind: string;
  actorId: string | null;
  action: string;
  targetKind: string | null;
  targetId: string | null;
  outcome: string;
  httpStatus: number | null;
  reasonCode: string | null;
  safeDetail: unknown;
  createdAt: string;
}

export interface HeldOperation {
  id: string;
  operation: string;
  idempotencyKey: string | null;
  state: string;
  companyId: string | null;
  /** The company's name and the partner's own id for it, when a link row exists and the company is kept; absent on an older server. */
  companyName?: string | null;
  externalRef?: string | null;
  holdReason: string | null;
  parentOperationId: string | null;
  batchOrdinal: number | null;
  attempts: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface BatchRow {
  id: string;
  state: string;
  counts: { accepted: number; invited: number; refused: number; held: number; pending: number } | null;
  createdAt: string;
  completedAt: string | null;
}

export interface IntakeCompanyRow {
  linkId: string;
  companyId: string;
  externalRef: string;
  state: string;
  transferAt: string | null;
  claimDeadlineAt: string | null;
  claimedAt: string | null;
  expiredAt: string | null;
  declinedAt: string | null;
  resendCount: number | null;
  invitationSendState: string | null;
  invitationSendAttempts: number | null;
  invitationSentAt: string | null;
  coFounderCount: number | null;
  companyName: string | null;
  /** How many co-founder invitation emails of this company are marked failed; absent on an older server. */
  failedCofounderSends?: number | null;
}

/** How many co-founder invitation emails of this company failed, or null when the server did not say. Null is never read as none. */
export function failedCofounderSends(row: IntakeCompanyRow): number | null {
  const n = row.failedCofounderSends;
  return typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : null;
}

/** True when the server says an email of this company is marked failed: the founder's invitation, or at least one co-founder's. */
export function hasFailedSend(row: IntakeCompanyRow): boolean {
  const cofounders = failedCofounderSends(row);
  return row.invitationSendState === "failed" || (cofounders !== null && cofounders > 0);
}

/** An approved guidance record as the guidance admin list answers it (only the parts the form shows). */
export interface ApprovedNotice { id: string; key: string; title: string | null; version: number }

export const PATHS = {
  partners: "/api/admin/intake-partners",
  partner: (id: string) => `/api/admin/intake-partners/${encodeURIComponent(id)}`,
  environment: "/api/admin/partner-api/environment",
  environmentLock: "/api/admin/partner-api/environment-lock",
  integrations: "/api/admin/partner-integrations",
  integration: (id: string) => `/api/admin/partner-integrations/${encodeURIComponent(id)}`,
  notices: "/api/admin/guidance?key=partner_intake.email.claim_invitation&status=approved&audience=founder",
} as const;

/** One GET, parsed. A failed read throws; the caller shows the error state, never an empty list. */
export async function readJson<T>(url: string): Promise<T> {
  const res = await apiRequest("GET", url);
  return (await res.json()) as T;
}

/** One state-changing call. The answer is returned to the caller and kept nowhere else. */
export async function send<T = unknown>(method: "POST" | "PATCH", url: string, body: Record<string, unknown>): Promise<T> {
  const res = await apiRequest(method, url, body);
  return (await res.json().catch(() => null)) as T;
}

/** A list answer, or null when the answer does not have the list shape (shown as an error, never as empty). */
export function asList<T>(data: unknown): ListOf<T> | null {
  if (!data || typeof data !== "object") return null;
  const d = data as { items?: unknown; total?: unknown };
  if (!Array.isArray(d.items)) return null;
  if (typeof d.total !== "number" || !Number.isFinite(d.total)) return null;
  return { items: d.items as T[], total: d.total };
}

/** One admin read, cached by its address. No retry: a failed read shows the error state with its own retry. */
export function useAdminRead<T>(url: string | null) {
  return useQuery<T>({
    queryKey: [url],
    queryFn: () => readJson<T>(url as string),
    enabled: url !== null,
    retry: false,
  });
}

const OWN_PREFIXES = ["/api/admin/intake-partners", "/api/admin/partner-integrations", "/api/admin/partner-api/"];

/** After a change: every read of these pages is asked again, so no figure on screen is older than the change. */
export function useRefreshAdminReads(): () => Promise<void> {
  const qc = useQueryClient();
  return useCallback(
    () =>
      qc.invalidateQueries({
        predicate: (q) => {
          const first = q.queryKey[0];
          return typeof first === "string" && OWN_PREFIXES.some((p) => first.startsWith(p));
        },
      }),
    [qc],
  );
}

export const PAGE_PATH = "/admin/partner-integrations";
export const INTEGRATION_TABS = [
  "overview", "keys", "companies", "batches", "held", "activity", "failed_sends",
  /* Wave 2: sponsorship and delivery (W2_INTERFACES section 4). */
  "sponsorships", "receivables", "webhooks", "deliveries",
] as const;
export type IntegrationTab = (typeof INTEGRATION_TABS)[number];
export const partnerHref = (id: string) => `${PAGE_PATH}?partner=${encodeURIComponent(id)}`;
export const integrationHref = (id: string, tab: IntegrationTab = "overview") =>
  `${PAGE_PATH}?integration=${encodeURIComponent(id)}&tab=${tab}`;

export const REASON_MIN = 3;
export const REASON_MAX = 500;
export function reasonIsValid(reason: string): boolean {
  const n = reason.trim().length;
  return n >= REASON_MIN && n <= REASON_MAX;
}

/** What to say when the server refuses a change: the seeded sentence for its reason code, else the general one. */
export function refusalText(c: AdminCopy, err: unknown): { title: string; body: string; detail: string | null } {
  const code = err instanceof ApiError && err.code ? err.code.toLowerCase() : null;
  const payload = err instanceof ApiError ? err.payload : null;
  const serverMessage =
    payload && typeof payload === "object" && typeof (payload as { message?: unknown }).message === "string"
      ? ((payload as { message: string }).message)
      : null;
  if (code && /^[a-z0-9_]+$/.test(code) && c.has(`refusal.${code}`)) {
    return { title: c.t(`refusal.${code}`), body: c.b(`refusal.${code}`), detail: null };
  }
  return { title: c.t("common.save_failed"), body: c.b("common.save_failed"), detail: serverMessage };
}
