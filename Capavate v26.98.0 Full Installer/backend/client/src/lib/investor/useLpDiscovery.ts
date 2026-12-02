/**
 * LD2776 — ONE client read of a register's creation-time LP discovery setting
 * (`GET /api/investor/companies/:id/lp-discovery`, ledger-entitled through the
 * same gate as `co-members`). Used by every surface that lists fellow holders so
 * an empty list can be explained truthfully:
 *   · isVehicle && lpDiscovery === "restricted" → the sponsor restricted discovery;
 *   · otherwise an empty list means "no other holders are discoverable".
 * A 403/404 (not entitled / not a register) yields `null` — the caller renders a
 * NEUTRAL state. A 5xx (the setting could not be read) THROWS so the caller can
 * show a failure with a Retry control. Neither ever reads as "none yet".
 */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

export type LpDiscoveryInfo = { companyId: string; isVehicle: boolean; lpDiscovery: "open" | "restricted" | null };

export class LpDiscoveryUnavailable extends Error {}

export async function fetchLpDiscovery(companyId: string): Promise<LpDiscoveryInfo | null> {
  let r: Response;
  try {
    r = await apiRequest("GET", `/api/investor/companies/${encodeURIComponent(companyId)}/lp-discovery`);
  } catch (err) {
    /* W1 R2 closure (Sol N-3): only a KNOWN "not entitled / not a register"
       answer (401 / 403 / 404) is neutral. Anything else — a 5xx, a network
       failure (`TypeError: Failed to fetch`), an aborted request, an unknown
       shape — is a read failure → the retryable error state, never neutral. */
    const status = typeof (err as { status?: unknown })?.status === "number"
      ? (err as { status: number }).status
      : Number((String((err as Error)?.message ?? "").match(/^(\d{3})\b/) ?? [])[1] ?? 0);
    if (status === 401 || status === 403 || status === 404) return null;
    throw new LpDiscoveryUnavailable(String((err as Error)?.message ?? "") || `status ${status}`);
  }
  /* W2 review (Sol N-3 decode note): a 200 whose body cannot be decoded or does
     not carry the contract is a READ FAILURE (retry state), not "not a register". */
  let j: Partial<LpDiscoveryInfo> | null = null;
  try { j = (await r.json()) as Partial<LpDiscoveryInfo>; } catch (err) { throw new LpDiscoveryUnavailable(`malformed response: ${(err as Error).message}`); }
  if (!j || typeof j.isVehicle !== "boolean") throw new LpDiscoveryUnavailable("malformed response: isVehicle missing");
  if (j.isVehicle && j.lpDiscovery !== "open" && j.lpDiscovery !== "restricted") throw new LpDiscoveryUnavailable("malformed response: lpDiscovery missing for a vehicle");
  return { companyId, isVehicle: j.isVehicle, lpDiscovery: j.isVehicle ? (j.lpDiscovery as "open" | "restricted") : null };
}

export function useLpDiscovery(companyId: string | null | undefined) {
  return useQuery<LpDiscoveryInfo | null>({
    queryKey: ["/api/investor/companies", companyId ?? "", "lp-discovery"],
    queryFn: () => (companyId ? fetchLpDiscovery(companyId) : Promise.resolve(null)),
    enabled: !!companyId,
    retry: false,
  });
}

/** Copy for an EMPTY fellow-holder list, given what is known about the register. */
export function emptyHoldersCopy(info: LpDiscoveryInfo | null | undefined, loading: boolean, fallback: string): string {
  if (loading) return "Checking who can be shown…";
  if (info?.isVehicle && info.lpDiscovery === "restricted") {
    return "The sponsor restricted investor discovery for this vehicle, so other limited partners are not shown.";
  }
  if (info === null) return "Fellow holders are not available for this register right now.";
  return fallback;
}
