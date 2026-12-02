/** W2-04. Read-only delivery facts plus explicit cycle and reasoned retry actions. */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { guidanceBody, interpolate, useGuidance } from "@/lib/guidance";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const P = "vehicle_events.ui.";
/** Seeded wording of each event type heading (vehicle_events.ui.type.<type>, 0290:475-480), shown while no approved
 *  record can be read. A type outside this map has no fallback and keeps the unavailable sentence. */
const EVENT_TYPE_FALLBACK: Readonly<Partial<Record<string, string>>> = {
  cap_table_changed: "Cap table changed",
  company_update_published: "Issuer update published",
  conversion_applied: "Conversion applied",
  report_published: "Issuer report published",
  round_closed: "Round closed",
  round_priced: "Round priced",
};
const TYPES = ["round_priced", "round_closed", "conversion_applied", "cap_table_changed", "report_published", "company_update_published"] as const;
const STATES = ["pending", "delivered", "failed"] as const;
export const VEHICLE_EVENTS_PAGE_GUIDANCE_KEYS = [
  ...["title", "loading", "unavailable", "all", "status", "type", "refresh", "run", "retry", "reason", "empty",
    "date", "issuer", "vehicle", "attempts", "last_error", "skipped", "cycle", "retry_saved", ...STATES,
    ...TYPES.map(type => `type.${type}`)].map(key => P + key),
  "vehicle_events.admin.what", "vehicle_events.admin.retry", "vehicle_events.admin.failed", "vehicle_events.admin.jobs_off",
] as const;

interface Delivery {
  id: string; event_type: string; issuer_company_id: string; created_at: string;
  delivery_id: string | null; consumer_key: string | null; vehicle_id: string | null;
  delivery_status: string | null; attempts: number | null; last_error: string | null; retry_reason: string | null;
}
interface Cycle {
  harvest: { captableCommits: number; roundUpdates: number; skipped: number };
  fanOut: { events: number; deliveries: number }; drain: { delivered: number; retried: number; failed: number };
  notices: { attempted: number; sent: number; stillHeld: number };
}
function Refusal({ error }: { error: unknown }) {
  const key = error instanceof ApiError && error.payload && typeof error.payload === "object"
    ? (error.payload as { guidanceKey?: string }).guidanceKey : undefined;
  const g = useGuidance([key ?? P + "unavailable"], { audience: "admin" });
  return error ? <p role="alert" className="text-sm text-destructive">{guidanceBody(g, key ?? P + "unavailable")}</p> : null;
}

export default function VehicleEvents() {
  const qc = useQueryClient();
  const g = useGuidance(VEHICLE_EVENTS_PAGE_GUIDANCE_KEYS, { audience: "admin" });
  const t = (key: string, vars?: Record<string, string | number>, fallback?: string) => interpolate(guidanceBody(g, P + key, fallback), vars);
  const [status, setStatus] = useState("");
  const [eventType, setEventType] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (eventType) params.set("eventType", eventType);
  const url = `/api/admin/vehicle-events${params.size ? `?${params.toString()}` : ""}`;
  const list = useQuery<{ events: Delivery[]; skippedCollectiveOnly: number; jobsDisabled: boolean }>({
    queryKey: ["/api/admin/vehicle-events", status, eventType],
    queryFn: async () => (await apiRequest("GET", url)).json(),
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ["/api/admin/vehicle-events"] });
  const run = useMutation({
    mutationFn: async () => (await (await apiRequest("POST", "/api/admin/vehicle-events/run", {})).json()) as Cycle,
    onSuccess: refresh,
  });
  const retry = useMutation({
    mutationFn: async (id: string) => (await apiRequest("POST", `/api/admin/vehicle-events/deliveries/${encodeURIComponent(id)}/retry`, { reason: reasons[id] })).json(),
    onSuccess: refresh,
  });
  const busy = run.isPending || retry.isPending;

  return <>
    <PageHeader title={t("title", undefined, "Vehicle events")} description={guidanceBody(g, "vehicle_events.admin.what")} />
    <PageBody><div className="space-y-5" data-testid="vehicle-events-page">
      {list.data?.jobsDisabled ? <p className="rounded-md border p-3 text-sm" data-testid="vehicle-events-jobs-off">{guidanceBody(g, "vehicle_events.admin.jobs_off")}</p> : null}
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm"><span className="block">{t("status")}</span>
          <select className="rounded-md border bg-background p-2" value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">{t("all")}</option>{STATES.map(state => <option key={state} value={state}>{t(state)}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm"><span className="block">{t("type")}</span>
          <select className="max-w-full rounded-md border bg-background p-2" value={eventType} onChange={event => setEventType(event.target.value)}>
            <option value="">{t("all")}</option>{TYPES.map(type => <option key={type} value={type}>{t(`type.${type}`)}</option>)}
          </select>
        </label>
        <Button size="sm" variant="outline" disabled={list.isFetching || busy} onClick={() => void list.refetch()}>{t("refresh", undefined, "Reload the event list")}</Button>
        <Button size="sm" disabled={busy} onClick={() => run.mutate()}>{t("run", undefined, "Run one complete cycle now")}</Button>
      </div>
      {list.isPending || busy ? <p role="status">{t("loading")}</p> : null}
      <Refusal error={list.error ?? run.error ?? retry.error} />
      {run.data ? <p role="status" className="text-sm" data-testid="vehicle-cycle-result">{t("cycle", {
        commits: run.data.harvest.captableCommits, updates: run.data.harvest.roundUpdates,
        skipped: run.data.harvest.skipped, events: run.data.fanOut.events, deliveries: run.data.fanOut.deliveries,
        delivered: run.data.drain.delivered, retried: run.data.drain.retried, failed: run.data.drain.failed,
        notices: run.data.notices.sent, held: run.data.notices.stillHeld,
      })}</p> : null}
      {retry.isSuccess ? <p role="status">{t("retry_saved")}</p> : null}
      {list.data ? <p className="text-sm">{t("skipped", { count: list.data.skippedCollectiveOnly })}</p> : null}
      {list.isSuccess && list.data.events.length === 0 ? <p>{t("empty")}</p> : null}
      <ul className="space-y-3">{list.data?.events.map(row => <li key={`${row.id}:${row.delivery_id ?? "unfanned"}`}
        className="space-y-3 rounded-md border p-4" data-testid={`vehicle-event-${row.delivery_id ?? row.id}`}>
        <h2 className="font-medium">{t(`type.${row.event_type}`, undefined, EVENT_TYPE_FALLBACK[row.event_type])}</h2>
        <dl className="grid gap-2 break-words text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div><dt className="text-muted-foreground">{t("date")}</dt><dd>{row.created_at}</dd></div>
          <div><dt className="text-muted-foreground">{t("issuer")}</dt><dd>{row.issuer_company_id}</dd></div>
          <div><dt className="text-muted-foreground">{t("vehicle")}</dt><dd>{row.vehicle_id ?? t("pending")}</dd></div>
          <div><dt className="text-muted-foreground">{t("status")}</dt><dd>{t(row.delivery_status ?? "pending")}</dd></div>
          <div><dt className="text-muted-foreground">{t("attempts")}</dt><dd>{row.attempts ?? 0}</dd></div>
        </dl>
        {row.last_error ? <div className="text-sm"><p className="font-medium">{t("last_error")}</p><p className="break-words whitespace-pre-wrap">{row.last_error}</p></div> : null}
        {row.delivery_status === "failed" && row.delivery_id ? <form className="space-y-2 border-t pt-3" onSubmit={event => {
          event.preventDefault(); if (row.delivery_id && reasons[row.delivery_id]?.trim()) retry.mutate(row.delivery_id);
        }}>
          <p className="text-sm">{guidanceBody(g, "vehicle_events.admin.failed")}</p>
          <label className="block space-y-1 text-sm"><span>{t("reason")}</span>
            <Input required value={reasons[row.delivery_id] ?? ""} onChange={event => setReasons(old => ({ ...old, [row.delivery_id!]: event.target.value }))} />
          </label>
          <p className="text-xs text-muted-foreground">{guidanceBody(g, "vehicle_events.admin.retry")}</p>
          <Button type="submit" size="sm" variant="outline" disabled={busy || !reasons[row.delivery_id]?.trim()}>{t("retry", undefined, "Record reason and retry this delivery")}</Button>
        </form> : null}
      </li>)}</ul>
    </div></PageBody>
  </>;
}
