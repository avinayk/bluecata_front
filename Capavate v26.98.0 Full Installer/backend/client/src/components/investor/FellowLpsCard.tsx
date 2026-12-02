/**
 * LD2776 — the fellow-LP block on a vehicle page. Four honest states:
 *   restricted  → the sponsor restricted discovery (no roster is requested);
 *   open+rows   → fellow LPs (privacy-filtered by the server) with a message link;
 *   open+empty  → no other LP is discoverable yet;
 *   neutral     → not a register the viewer is entitled to (403/404) — nothing claimed;
 *   unavailable → the setting (5xx) or the roster could not be read: a failure
 *                 message with a Retry control (never "none yet").
 * Positions and amounts are never requested or shown here.
 */
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { apiRequest } from "@/lib/queryClient";
import { useLpDiscovery } from "@/lib/investor/useLpDiscovery";

type CoMember = { userId: string; memberId?: string; displayLabel: string; displayLabelUnavailable?: boolean; allowDM?: boolean };

export function FellowLpsCard({ spvId }: { spvId: string }) {
  const info = useLpDiscovery(spvId);
  const open = info.data?.isVehicle === true && info.data.lpDiscovery === "open";
  const roster = useQuery<CoMember[]>({
    queryKey: ["/api/investor/companies", spvId, "co-members", "fellow-lps"],
    queryFn: async () => (await apiRequest("GET", `/api/investor/companies/${encodeURIComponent(spvId)}/co-members`)).json(),
    enabled: open,
    retry: false,
  });
  return (
    <Card data-testid="fellow-lps-card">
      <CardContent className="p-5 space-y-2">
        <div className="text-sm font-semibold">Fellow limited partners</div>
        {info.isLoading && <div className="text-sm text-muted-foreground" data-testid="fellow-lps-loading">Checking who can be shown…</div>}
        {!info.isLoading && info.data?.isVehicle && info.data.lpDiscovery === "restricted" && (
          <p className="text-sm text-muted-foreground" data-testid="fellow-lps-restricted">
            The sponsor restricted investor discovery for this vehicle, so other limited partners are not shown.
          </p>
        )}
        {!info.isLoading && !info.isError && (info.data === null || info.data === undefined || (info.data && !info.data.isVehicle)) && (
          <p className="text-sm text-muted-foreground" data-testid="fellow-lps-neutral">
            Fellow limited partners are not available for this vehicle right now.
          </p>
        )}
        {open && roster.isLoading && <div className="text-sm text-muted-foreground" data-testid="fellow-lps-roster-loading">Loading fellow limited partners…</div>}
        {open && roster.isError && (
          <div className="flex items-start justify-between gap-3" data-testid="fellow-lps-unavailable">
            <p className="text-sm" role="alert" style={{ color: "#7a1212" }}>
              Fellow limited partners could not be read right now. This is a loading failure, not a statement that there are none.
            </p>
            <button type="button" className="text-xs underline shrink-0" onClick={() => void roster.refetch()} data-testid="fellow-lps-retry">Retry</button>
          </div>
        )}
        {!info.isLoading && info.isError && (
          <div className="flex items-start justify-between gap-3" data-testid="fellow-lps-setting-unavailable">
            <p className="text-sm" role="alert" style={{ color: "#7a1212" }}>
              The discovery setting for this vehicle could not be read right now. Nothing is shown.
            </p>
            <button type="button" className="text-xs underline shrink-0" onClick={() => void info.refetch()} data-testid="fellow-lps-setting-retry">Retry</button>
          </div>
        )}
        {open && roster.isSuccess && roster.data.length === 0 && (
          <p className="text-sm text-muted-foreground" data-testid="fellow-lps-empty">No other limited partner is discoverable on this vehicle yet.</p>
        )}
        {open && roster.isSuccess && roster.data.length > 0 && (
          <ul className="divide-y" data-testid="fellow-lps-list">
            {roster.data.map((m) => (
              <li key={m.userId ?? m.memberId} className="py-2 flex items-center justify-between gap-3" data-testid={`fellow-lp-${m.userId ?? m.memberId}`}>
                <span className="text-sm">{m.displayLabel}</span>
                {m.allowDM !== false && m.userId && (
                  <Link href={`/investor/messages?targetUserId=${encodeURIComponent(m.userId)}`} className="text-xs text-[#cc0001] hover:underline" data-testid={`fellow-lp-dm-${m.userId}`}>
                    Message
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
        {open && (
          <p className="text-[11px] text-muted-foreground" data-testid="fellow-lps-privacy-note">
            Identity and messaging only. Positions, commitments and amounts of other partners are never shown.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
