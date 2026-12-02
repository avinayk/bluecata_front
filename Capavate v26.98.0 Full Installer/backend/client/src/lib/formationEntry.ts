/**
 * RL2779 W-9 (owner decision D-7) — where a founder lands once their company exists.
 *
 * "Free to build the Formation round; the paywall hits when the founder wants to
 *  SAVE/REGISTER the Formation round." A company that does not yet hold access goes
 * straight into the Formation round wizard (free to build); a company that already
 * holds access goes to the dashboard as before. The access answer is the canonical
 * standing the server reports on GET /api/founder/companies/:id/billing
 * (`standing.hasAccess`) — the same answer the registration gate uses.
 */
import { apiRequest } from "@/lib/queryClient";

export const FORMATION_WIZARD_PATH = "/founder/rounds/new?type=foundation";
export const FORMATION_FREE_BANNER = "Build your Formation round for free; you pay when you register it.";

/** true only when the server says the company holds access; any failure → false
 *  (the founder lands in the free wizard; the server still decides at registration). */
export async function companyHasAccess(companyId: string): Promise<boolean> {
  if (!companyId) return false;
  try {
    const r = await apiRequest("GET", `/api/founder/companies/${encodeURIComponent(companyId)}/billing`);
    const b = await r.json();
    return b?.standing ? b.standing.hasAccess === true : b?.subscriptionStatus === "active";
  } catch {
    return false;
  }
}

export function destinationForCompany(hasAccess: boolean): string {
  return hasAccess ? "/founder/dashboard" : FORMATION_WIZARD_PATH;
}
