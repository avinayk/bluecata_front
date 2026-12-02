/**
 * Soft partner-membership probe (the single implementation; the copy under
 * `client/src/lib/partner/usePartnerMembership.ts` re-exports this file).
 *
 * Unlike `useRequirePartnerRole`, this hook does NOT redirect on 401/403.
 * It returns `{ isPartner, identity }` and is intended for UI gates that
 * conditionally show partner-only affordances inside the CollectiveShell
 * (e.g. the PARTNER WORKSPACE sidebar section).
 *
 * Non-negotiable #3: we do not modify `client/src/lib/role.tsx`. Partner
 * identity is resolved exclusively through `/api/partner/me`.
 *
 * Wave C (R-C-3, R-C-4): the probe asks for the soft read
 * (`GET /api/partner/me?soft=1`), which answers 200
 * `{ ok: true, isPartner: false, identity: null }` for an authenticated person
 * who is not a partner, so an ordinary member no longer produces a 403 on
 * every page. A 401, a 403 (an older server) and any other failure still
 * resolve to "not a partner" without throwing past react-query: this probe
 * gates navigation only, and every partner data route stays guarded on the
 * server.
 *
 * v25.32 P0' — apiRequest() THROWS on non-2xx, so the expected "not a
 * partner" answers are caught and resolved here.
 */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import type { PartnerIdentity } from "@/lib/partner/useRequirePartnerRole";

export interface PartnerMembershipState {
  ready: boolean;
  isPartner: boolean;
  identity: PartnerIdentity | null;
}

/** The soft read. One constant so the hook and its tests name the same URL. */
export const PARTNER_ME_SOFT_URL = "/api/partner/me?soft=1";

type SoftProbe = { ok: true; identity: PartnerIdentity } | { ok: false };

export function usePartnerMembership(): PartnerMembershipState {
  const q = useQuery<SoftProbe>({
    queryKey: ["/api/partner/me", "soft"],
    queryFn: async (): Promise<SoftProbe> => {
      try {
        const r = await apiRequest("GET", PARTNER_ME_SOFT_URL);
        const body = (await r.json()) as (Partial<PartnerIdentity> & { isPartner?: boolean }) | null;
        /* The soft answer for a non-partner is explicit; a partner answer is
           the ordinary identity payload (it carries a partnerId). Anything
           else is treated as "not a partner" rather than guessed at. */
        if (!body || body.isPartner === false || typeof body.partnerId !== "string") {
          return { ok: false };
        }
        return { ok: true, identity: body as PartnerIdentity };
      } catch {
        return { ok: false };
      }
    },
    retry: false,
    staleTime: 30_000,
  });

  if (!q.isSuccess || !q.data) {
    return { ready: q.isFetched, isPartner: false, identity: null };
  }
  if (q.data.ok) {
    return { ready: true, isPartner: true, identity: q.data.identity };
  }
  return { ready: true, isPartner: false, identity: null };
}
