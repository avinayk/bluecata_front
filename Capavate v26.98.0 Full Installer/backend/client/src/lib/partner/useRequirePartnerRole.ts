/**
 * Foundation Build — partner role guard hook.
 *
 * Separate file from `client/src/lib/role.tsx` per spec non-negotiable #3.
 * Calls `GET /api/partner/me` to determine whether the current session has
 * an active partner membership; on 401/403, redirects to login or the
 * "no access" page. Returns the partner identity once resolved.
 *
 * Routes mount this at the top of every page component:
 *   const { ready, partnerId, subRole, tier } = useRequirePartnerRole();
 *   if (!ready) return <LoadingShell />;
 */
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useLocation } from "wouter";
import { apiRequest, ApiError } from "@/lib/queryClient";

export type PartnerTier = "catalyst" | "builder" | "amplifier" | "nexus" | "founding_member";
export type PartnerSubRole = "managing_partner" | "associate" | "bd" | "analyst" | "viewer";

/* GROUP F3 — admin↔partner reconciliation status. Mirrors the server
 * ContactStatus. A partner whose status !== "active" (suspended/archived) is
 * still allowed to REACH the shell so PartnerShell can render a non-blocking
 * status banner — this is the CLIENT mirror of the server `requirePartnerSelf`
 * relaxation, and it applies to the /me bootstrap ONLY. All data pages remain
 * gated by the server's hard requirePartnerAuth (a suspended partner gets 403
 * on every other /api/partner/me/* route), so no client route guard is
 * loosened here. */
export type PartnerStatus = "active" | "inactive" | "suspended" | "archived";

export interface PartnerIdentity {
  partnerId: string;
  tier: PartnerTier;
  subRole: PartnerSubRole;
  identity: { userId: string; email: string; name: string };
  /* GROUP F3 — additive, DISPLAY-only reconciliation fields from GET /me.
   * Optional so older/mis-config payloads (or effectivePlan null) degrade
   * gracefully. commissionPct is DISPLAY-only (server-derived percent); it
   * NEVER drives any calculation. */
  status?: PartnerStatus | null;
  commissionPct?: number | null;
  partnerType?: string | null;
  region?: string | null;
}

export interface PartnerRoleState {
  ready: boolean;
  identity: PartnerIdentity | null;
  error: string | null;
  /** CP2775 ID-01 — true when the bootstrap failed for a reason OTHER than a
   *  definitive 401/403 (those redirect). A 5xx, 429 or network failure must
   *  be rendered as "unavailable, retry", never as a blank page or as
   *  "not a partner". */
  unavailable: boolean;
  retry: () => void;
}

/* W2-I — the sign page itself mounts this hook; never bounce a partner who is
 * already on the agreement route or we create a redirect loop. */
const AGREEMENT_SIGN_PATH = "/collective/partner/agreement";

/* CP2775 AG-02 — `state` is the SERVER-authored access state; the hook routes on
   it instead of comparing versions client-side. */
type AgreementState = { signedCurrent: boolean; canSign: boolean; state?: "current" | "grace" | "expired" | "unsigned" | "unconfigured" | "unavailable"; deadline?: string | null };

export function useRequirePartnerRole(): PartnerRoleState {
  const [location, navigate] = useLocation();
  const q = useQuery<PartnerIdentity>({
    queryKey: ["/api/partner/me"],
    queryFn: async () => {
      // v25.32 P0' — apiRequest() THROWS an ApiError on any non-2xx response,
      // so the previous `if (r.status === 401)` checks after the await were
      // dead code that never ran. The thrown ApiError carries `.status` —
      // catch it and re-throw a normalized sentinel the useEffect below
      // routes on. This is the root cause of partner role detection failing
      // silently after redeem (the 403 "not a partner yet" / 401 cases never
      // produced the AUTH_REQUIRED / PARTNER_NOT_FOUND sentinels).
      try {
        const r = await apiRequest("GET", "/api/partner/me");
        return (await r.json()) as PartnerIdentity;
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.status === 401) throw new Error("AUTH_REQUIRED");
          if (err.status === 403) throw new Error("PARTNER_NOT_FOUND");
          throw new Error(`HTTP_${err.status}`);
        }
        throw err;
      }
    },
    retry: false,
  });

  useEffect(() => {
    /* (W2 R2 Sol-R2-02) — ONE normalised decision for redirects and for the
       returned availability: the hook's own sentinels AND a raw ApiError left
       on the shared cache key by another consumer (PartnerDashboard's plan
       query uses the same key with a raw apiRequest) both redirect. */
    const rawStatus = q.error instanceof ApiError ? q.error.status : null;
    if (q.error && (q.error.message === "AUTH_REQUIRED" || rawStatus === 401)) {
      navigate("/login");
    } else if (q.error && (q.error.message === "PARTNER_NOT_FOUND" || rawStatus === 403 || rawStatus === 404)) {
      // v25.13 NC3 — /partner/no-access was never registered. Send to
      // /partner/login with an error param so the login page can render
      // a meaningful banner instead of a generic 404.
      navigate("/partner/login?error=no_access");
    }
  }, [q.error, navigate]);

  /* W2-I — login-time agreement redirect (Ozan decision). Once a partner
   * identity resolves, read the DURABLE signed state; if the managing partner
   * has not signed the CURRENT version, route them to the sign page BEFORE they
   * land on any workspace surface. Only a partner who can sign is bounced (a
   * viewer would be stranded on a page they cannot act on) — the server
   * requireSignedAgreement write-gate remains the fail-closed backstop for
   * everyone. Reads stay open; signing once at login lets them proceed. */
  const ag = useQuery<AgreementState>({
    queryKey: ["/api/partner/me/agreement"],
    enabled: q.isSuccess,
    retry: false,
    queryFn: async () => {
      const r = await apiRequest("GET", "/api/partner/me/agreement");
      return (await r.json()) as AgreementState;
    },
  });

  useEffect(() => {
    if (!ag.isSuccess || !ag.data) return;
    if (location === AGREEMENT_SIGN_PATH) return;
    /* CP2775 AG-02 — redirect ONLY on `unsigned` and `expired` (the states in
       which the server refuses writes). `grace` and `unconfigured` show the
       PartnerShell banner and never redirect. An older server without `state`
       falls back to the previous signedCurrent rule. */
    const state = ag.data.state;
    const mustSign = state ? state === "unsigned" || state === "expired" : !ag.data.signedCurrent;
    if (ag.data.canSign && mustSign) {
      navigate(AGREEMENT_SIGN_PATH);
    }
  }, [ag.isSuccess, ag.data, location, navigate]);

  const errMsg = q.error?.message ?? null;
  /* (W2 review Opus F5) — decided from the STRUCTURED status, not the message
     text: a definitive 401/403/404 is a redirect/"not a partner" case; any
     other failure (5xx, 429, network) is "unavailable". */
  const errStatus = q.error instanceof ApiError ? q.error.status : null;
  const definitive =
    errStatus === 401 || errStatus === 403 || errStatus === 404 ||
    // the sentinels this hook's own queryFn raises for 401/403 (another consumer
    // of the same cache key may have left a raw ApiError instead — both handled)
    errMsg === "AUTH_REQUIRED" || errMsg === "PARTNER_NOT_FOUND";
  return {
    ready: q.isSuccess,
    identity: q.data ?? null,
    error: errMsg,
    unavailable: !!q.error && !definitive,
    retry: () => { void q.refetch(); },
  };
}

/**
 * Tier ordering helper used by client-side UI gating.
 * Note: the UI gate is NEVER the security boundary; the server enforces tier
 * gates at the route layer (Section 9.2 of the master spec).
 */
const TIER_RANK: Record<PartnerTier, number> = {
  catalyst: 1, builder: 2, amplifier: 3, nexus: 4, founding_member: 5,
};

export function tierAtLeast(current: PartnerTier, min: PartnerTier): boolean {
  return TIER_RANK[current] >= TIER_RANK[min];
}

export function isManagingPartner(subRole: PartnerSubRole): boolean {
  return subRole === "managing_partner";
}
