/*
 * The shared Collective gate-state reader.
 *
 * Reads `GET /api/collective/gate-state` on the same query key that
 * `CollectiveMemberGate` uses, so every Collective page shares one request and
 * one cached answer rather than probing membership with its own protected
 * reads. The server decides membership and access (admins included); this hook
 * only reports that decision. A failed or pending read is never treated as
 * "member" and never treated as "not a member": it stays its own state.
 *
 * Client enablement built on this hook is request hygiene only. Every protected
 * route still runs its own server-side membership check.
 */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

export const COLLECTIVE_GATE_STATE_KEY = ["/api/collective/gate-state"] as const;

/** The fields of the gate-state payload this hook's callers read. */
export interface CollectiveGateStateDTO {
  ok: boolean;
  isMember: boolean;
  /** True only for an administrator who holds no active Collective membership of their own. Additive. */
  adminWithoutMembership?: boolean;
  accessAllowed?: boolean;
  denialReason?: string | null;
  denialMessage?: string | null;
  /** IR-B3: set only for a member whose denial is a billing lapse; the same fact the payment gate carries. */
  lapsedPayer?: { reason: string } | null;
}

export type CollectiveGateStatus =
  /** The gate-state read has not answered yet. */
  | "checking"
  /** The gate-state read failed; membership is unknown. */
  | "unknown"
  /** The server confirmed this account is not a Collective member. */
  | "non_member"
  /** A member whose access the server currently denies (for example billing). */
  | "denied_member"
  /** A member (or an admin) the server allows into member pages. */
  | "member";

/** Collective registration W1 (D2/D4) — the four reasons a `pending_payment` row can be denied with. */
export type CollectivePendingKind =
  | "membership_payment_due"
  | "application_fee_outstanding"
  | "activation_pending"
  | "membership_state_unknown";
const PENDING_KINDS: readonly string[] = ["membership_payment_due", "application_fee_outstanding", "activation_pending", "membership_state_unknown"];

export function useCollectiveGateState(enabled: boolean): {
  status: CollectiveGateStatus;
  /** True only when the server confirmed membership and allowed access. */
  memberReadable: boolean;
  /** Collective registration W4 (D3) — the server denied with `membership_payment_due`: an approved
   *  applicant whose membership payment is due. The server lets this person read the package
   *  catalogue, `member-tier?category=`, `/membership/me` and `/me/chapters`, and start checkout.
   *  Nothing else is opened by this flag. */
  approvedPayer: boolean;
  /** The pending kind the server denied with, when the row is `pending_payment`; otherwise null. */
  pendingKind: CollectivePendingKind | null;
  /** IR-B3: a member denied for a billing lapse, who may still read `/membership/me` and pay; otherwise null. */
  lapsedPayer: { reason: string } | null;
  /** True only when the server says the caller is an administrator with no active membership of their own. */
  adminWithoutMembership: boolean;
  gate: CollectiveGateStateDTO | null;
  error: unknown;
} {
  const q = useQuery<CollectiveGateStateDTO>({
    queryKey: COLLECTIVE_GATE_STATE_KEY,
    queryFn: async () => (await apiRequest("GET", "/api/collective/gate-state")).json(),
    retry: false,
    staleTime: 30_000,
    enabled,
  });
  const gate = q.isSuccess ? q.data ?? null : null;
  const memberReadable =
    enabled && q.isSuccess && gate?.isMember === true && gate?.accessAllowed === true;
  let status: CollectiveGateStatus;
  if (q.isError) status = "unknown";
  else if (!q.isSuccess || !gate) status = "checking";
  else if (gate.isMember !== true) status = "non_member";
  else if (gate.accessAllowed !== true) status = "denied_member";
  else status = "member";
  const pendingKind = enabled && q.isSuccess && gate && gate.isMember !== true && typeof gate.denialReason === "string" && PENDING_KINDS.includes(gate.denialReason)
    ? (gate.denialReason as CollectivePendingKind)
    : null;
  const approvedPayer = pendingKind === "membership_payment_due";
  const lapsedPayer = enabled && q.isSuccess && gate?.isMember === true && gate.accessAllowed !== true && gate.lapsedPayer
    ? gate.lapsedPayer : null;
  const adminWithoutMembership = enabled && q.isSuccess && gate?.adminWithoutMembership === true;
  return { status, memberReadable, approvedPayer, pendingKind, lapsedPayer, adminWithoutMembership, gate, error: q.isError ? q.error : null };
}
