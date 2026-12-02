/**
 * LD2776 · Wave 2 (LD-6) — /collective/connections
 *
 * A "connection" (owner HARD CONSTRAINT #3, 27 Oct 2026) = a fellow CAP-TABLE
 * member who is also an active Collective member. The list comes from ONE
 * server read, `GET /api/collective/me/connections`, which applies the sacred
 * co-membership predicate (alias-aware; a vehicle whose sponsor restricted LP
 * discovery never counts) and the subject's privacy preferences. Nothing is
 * derived or approximated client-side any more — the previous page fabricated
 * a "mutual" count from the viewer's own holding count.
 *
 * Shown per connection: display name (privacy-resolved), the registers you
 * both hold a position on (names only — never positions or amounts) and the
 * sectors they hold positions in. States: loading / unavailable (503, with
 * Retry) / empty / list.
 */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Users } from "lucide-react";

interface SharedCapTable {
  companyId: string;
  name: string;
  isVehicle: boolean;
}
export interface ConnectionRow {
  userId: string;
  displayName: string;
  sharedCapTables: SharedCapTable[];
  sectorsHeld: string[];
}
interface ConnectionsResponse {
  connections: ConnectionRow[];
  /** LD2776 W2 closure: rows whose stored data could not be read — shown masked, never dropped silently. */
  maskedUnreadable?: number;
}

export default function Connections() {
  const q = useQuery<ConnectionsResponse>({
    queryKey: ["/api/collective/me/connections"],
    queryFn: async () => {
      /* LD2776 W2 R2 (Sol §8): a 200 that is not the contract is a READ FAILURE, never the empty state. */
      const j = await (await apiRequest("GET", "/api/collective/me/connections")).json().catch(() => { throw new Error("malformed connections response"); });
      if (!j || !Array.isArray(j.connections)) throw new Error("malformed connections response: connections missing");
      return j as ConnectionsResponse;
    },
    staleTime: 30_000,
    retry: false,
  });

  const connections = q.data?.connections ?? [];
  const maskedUnreadable = q.data?.maskedUnreadable ?? 0;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-semibold" style={{ color: "#1A1A2E" }} data-testid="heading-connections">
          Connections
        </h1>
        <p className="text-sm text-slate-500 mt-1" data-testid="connections-subtitle">
          Fellow cap-table members who are also Collective members. Only the registers you share are shown — never anyone's position.
        </p>
      </div>

      {q.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="connections-loading">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : q.error ? (
        <div className="rounded-md bg-red-50 border border-red-200 p-4 text-sm text-red-700 flex items-center justify-between gap-3" data-testid="connections-error">
          <span>Your connections could not be loaded right now. Nothing is shown.</span>
          <Button size="sm" variant="outline" onClick={() => q.refetch()} data-testid="connections-retry">Retry</Button>
        </div>
      ) : connections.length === 0 ? (
        <div className="text-center py-12 text-slate-500" data-testid="connections-empty">
          <Users className="h-8 w-8 mx-auto mb-2 text-slate-300" />
          <p className="text-sm">No fellow cap-table members are in the Collective yet.</p>
          <p className="text-xs mt-1">Connections appear when someone on one of your cap tables is also a Collective member.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="connections-list">
          {maskedUnreadable > 0 && (
            <div className="md:col-span-2 rounded-md bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800" data-testid="connections-masked-unreadable">
              {maskedUnreadable === 1 ? "One connection" : `${maskedUnreadable} connections`} could not be read right now and {maskedUnreadable === 1 ? "is" : "are"} shown as “Private Investor”.
            </div>
          )}
          {connections.map((c) => (
            <Card key={c.userId} data-testid={`connection-card-${c.userId}`}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2" style={{ color: "#1A1A2E" }}>
                  <span className="w-7 h-7 rounded-full bg-[#cc0001]/15 text-[#cc0001] flex items-center justify-center text-xs font-bold">
                    {c.displayName.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase()}
                  </span>
                  <span data-testid={`connection-name-${c.userId}`}>{c.displayName}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">Shared cap tables</p>
                  <div className="flex flex-wrap gap-1 mt-1" data-testid={`connection-shared-${c.userId}`}>
                    {c.sharedCapTables.map((t) => (
                      <Badge key={t.companyId} className="text-[10px] bg-[#cc0001]/15 text-[#cc0001]">
                        {t.name}{t.isVehicle ? " (vehicle)" : ""}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">Holds positions in</p>
                  <div className="flex flex-wrap gap-1 mt-1" data-testid={`connection-sectors-${c.userId}`}>
                    {c.sectorsHeld.length === 0 ? (
                      <span className="text-[10px] text-slate-400">No sector recorded</span>
                    ) : (
                      c.sectorsHeld.map((s) => (
                        <Badge key={s} className="text-[10px] bg-slate-100 text-slate-600">
                          {s}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
