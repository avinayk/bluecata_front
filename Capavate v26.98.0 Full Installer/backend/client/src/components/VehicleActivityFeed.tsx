/**
 * MSPV Wave 2 · G5 · W2-11 · the vehicle activity feed.
 *
 * Props:
 *   audience  "partner" | "investor" | "founder"
 *   spvId     required for partner and investor
 *   companyId required for founder
 *   entityId  investor audience only: the selected investor entity, or null or
 *             absent for the personal selection; sent as ?entityId=
 *   limit     optional row limit
 *
 * Each line is the text of the approved guidance record the server names for
 * the notice, with its stored date. A row whose record is not approved shows
 * the unavailable text, never a sentence written here. Notices are written by
 * the server; nothing on this component creates one.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/queryClient";
import ReadUnavailable from "@/components/partner/managed/ReadUnavailable";
import { ReadShapeError, expectArray, expectRecord } from "@/components/partner/managed/readShape";
import { GUIDANCE_UNAVAILABLE_TEXT, GuidanceText, interpolate } from "@/lib/guidance";

export type VehicleActivityAudience = "partner" | "investor" | "founder";

export interface VehicleActivityFeedProps {
  audience: VehicleActivityAudience;
  spvId?: string;
  companyId?: string;
  entityId?: string | null;
  limit?: number;
}

export interface FeedRow {
  id: string;
  kind: string;
  guidanceKey: string;
  payload: Record<string, unknown>;
  text: string | null;
  read: boolean;
  createdAt: string;
}

/** The feed body must carry a notifications array whose rows have what each line shows; an empty array is valid. */
export function readFeedResponse(raw: unknown): { ok: boolean; notifications: FeedRow[] } {
  const r = expectRecord(raw, "activity feed");
  if (r.ok !== true) throw new ReadShapeError("activity feed");
  const notifications = expectArray(r.notifications, "activity feed").map((row) => {
    const n = expectRecord(row, "activity feed");
    if (typeof n.id !== "string" || typeof n.createdAt !== "string" || typeof n.read !== "boolean") throw new ReadShapeError("activity feed");
    if (n.text !== null && typeof n.text !== "string") throw new ReadShapeError("activity feed");
    expectRecord(n.payload, "activity feed");
    return n as unknown as FeedRow;
  });
  return { ok: true, notifications };
}

export function feedUrl({ audience, spvId, companyId, entityId, limit }: VehicleActivityFeedProps): string | null {
  const params = new URLSearchParams();
  if (limit) params.set("limit", String(limit));
  if (audience === "investor" && entityId) params.set("entityId", entityId);
  const suffix = params.toString() ? `?${params.toString()}` : "";
  if (audience === "partner" && spvId) return `/api/partner/me/spv/${spvId}/notifications${suffix}`;
  if (audience === "investor" && spvId) return `/api/investor/me/spv/${spvId}/notifications${suffix}`;
  if (audience === "founder" && companyId) return `/api/founder/me/companies/${companyId}/notifications${suffix}`;
  return null;
}

function scalarVars(payload: Record<string, unknown>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(payload)) if (typeof v === "string" || typeof v === "number") out[k] = v;
  return out;
}

export default function VehicleActivityFeed(props: VehicleActivityFeedProps) {
  const qc = useQueryClient();
  const url = feedUrl(props);
  const key = ["vehicle-activity", url];
  const q = useQuery<{ ok: boolean; notifications: FeedRow[] }>({
    queryKey: key,
    enabled: url !== null,
    retry: false,
    queryFn: async () => readFeedResponse(await (await apiRequest("GET", url!)).json()),
  });
  const read = useMutation({
    mutationFn: async (id: string) => { await apiRequest("POST", `/api/me/vehicle-notifications/${id}/read`); },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: key }); },
  });
  if (url === null || q.isPending) return null;
  if (q.isError || !q.data) return <section data-testid="vehicle-activity-feed"><ReadUnavailable error={q.error} onRetry={() => { void q.refetch(); }} testId="vehicle-activity-unavailable" /></section>;
  const rows = q.data.notifications;
  return (
    <section data-testid="vehicle-activity-feed" className="space-y-2">
      <p className="text-sm"><GuidanceText k="vehicle.activity.what" audience={props.audience} /></p>
      <ul className="space-y-1" data-testid="vehicle-activity-list">
        {rows.map((r) => (
          <li key={r.id} className="flex items-start justify-between gap-3 border-t pt-1 text-sm" data-testid={`vehicle-activity-${r.id}`} data-read={r.read ? "true" : "false"}>
            <span>
              <span className="mr-2 text-xs opacity-70">{r.createdAt.slice(0, 10)}</span>
              {r.text ? interpolate(r.text, scalarVars(r.payload)) : GUIDANCE_UNAVAILABLE_TEXT}
            </span>
            {r.read ? null : (
              <Button size="sm" variant="outline" disabled={read.isPending} onClick={() => read.mutate(r.id)} data-testid={`vehicle-activity-read-${r.id}`}>Mark as read</Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
