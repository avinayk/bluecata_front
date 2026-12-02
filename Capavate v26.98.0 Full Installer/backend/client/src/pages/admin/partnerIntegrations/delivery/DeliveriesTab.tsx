/**
 * Partner API hub · Wave 2 · Group C — the Deliveries tab: each attempt to tell this partner about
 * an event, by state and by destination, with how many times it was tried, when it is tried next,
 * what the partner's server answered and, when it stopped, why in plain words
 * (`GET .../deliveries`, W2_INTERFACES section 4). An admin can send a delivered or stopped one
 * again, with a reason; the partner receives the same event id and must treat it as a repeat.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { asList, send, useAdminRead, useRefreshAdminReads } from "@/components/admin/partnerIntegrations/api";
import { storedName, storedPart, useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import {
  DELIVERY_STATES, storedOption, type DeliveryRow, type WebhookRow,
} from "@/components/admin/partnerIntegrations/sponsorshipDelivery/api";
import {
  AdminHeading, AdminHelp, AdminSelect, AdminText, CountText, EmptyLine, ErrorLine, LoadingLine, StateChip, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";

/** The states an admin may send again from (the server refuses any other with DELIVERY_NOT_REPLAYABLE). */
const REPLAYABLE = new Set(["delivered", "dead_letter"]);

export function DeliveriesTab({ base }: { base: string }) {
  const c = useAdminCopy();
  const refresh = useRefreshAdminReads();
  const [state, setState] = useState("");
  const [endpointId, setEndpointId] = useState("");
  const query = new URLSearchParams();
  if (state) query.set("state", state);
  if (endpointId) query.set("endpointId", endpointId);
  const suffix = query.toString();
  const q = useAdminRead<unknown>(suffix ? `${base}/deliveries?${suffix}` : `${base}/deliveries`);
  const list = q.isSuccess ? asList<DeliveryRow>(q.data) : null;
  /* The destinations, for the filter and to show an address beside a destination id. A failed read leaves the ids. */
  const endpointsRead = useAdminRead<unknown>(`${base}/webhooks`);
  const endpoints = endpointsRead.isSuccess ? asList<WebhookRow>(endpointsRead.data)?.items ?? [] : [];
  const urlOf = (id: string) => endpoints.find((e) => e.id === id)?.url ?? null;
  const [replaying, setReplaying] = useState<DeliveryRow | null>(null);
  const th = (k: string, testId: string) => (
    <TableHead><span className="inline-flex items-start gap-1.5">{c.t(k)}<AdminHelp k={k} testId={`deliveries-${testId}`} /></span></TableHead>
  );

  async function replay(reason: string) {
    if (!replaying) return;
    await send("POST", `${base}/deliveries/${encodeURIComponent(replaying.id)}/replay`, { reason });
    await refresh();
  }

  return (
    <Card data-testid="api-admin-deliveries">
      <CardHeader className="pb-2">
        <CardTitle><AdminHeading k="deliveries.list" testId="deliveries-list" /></CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
          <AdminSelect
            k="deliveries.state_filter"
            testId="deliveries-state-filter"
            value={state}
            onChange={setState}
            options={[
              { value: "", label: c.b("deliveries.state_all") },
              ...DELIVERY_STATES.map((s) => ({ value: s, label: storedOption(c, "state.delivery_", s) })),
            ]}
          />
          <AdminSelect
            k="deliveries.endpoint_filter"
            testId="deliveries-endpoint-filter"
            value={endpointId}
            onChange={setEndpointId}
            options={[{ value: "", label: c.b("deliveries.endpoint_all") }, ...endpoints.map((e) => ({ value: e.id, label: e.url }))]}
          />
        </div>
        {q.isPending ? (
          <LoadingLine testId="deliveries" />
        ) : !list ? (
          <ErrorLine testId="deliveries" onRetry={() => void q.refetch()} />
        ) : list.items.length === 0 && list.total === 0 ? (
          <EmptyLine k={suffix ? "deliveries.empty_filter" : "deliveries.empty"} testId="deliveries" />
        ) : (
          <>
            {/* The server lists the newest 500 and states the full count; when they differ the page says the list is incomplete. */}
            {list.items.length < list.total && (
              <AdminText k="deliveries.partial" testId="deliveries-partial" vars={{ shown: list.items.length, total: list.total }} className="text-xs text-amber-800" />
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  {th("deliveries.event", "event")}
                  {th("deliveries.endpoint", "endpoint")}
                  {th("deliveries.state", "state")}
                  {th("deliveries.attempts", "attempts")}
                  {th("deliveries.next_retry", "next-retry")}
                  {th("deliveries.answer", "answer")}
                  {th("deliveries.error", "error")}
                  {th("deliveries.delivered", "delivered")}
                  {th("deliveries.replay", "replay")}
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((d) => {
                  const url = urlOf(d.endpointId);
                  return (
                    <TableRow key={d.id} data-testid={`api-admin-delivery-row-${d.id}`}>
                      <TableCell className="text-xs">
                        <span className="block" data-testid={`api-admin-delivery-event-${d.id}`}>{storedOption(c, "state.event_", d.eventType)}</span>
                        <span className="block font-mono text-muted-foreground" data-testid={`api-admin-delivery-event-id-${d.id}`}>{d.eventId}</span>
                        {d.replayedFromId && (
                          <span className="block" data-testid={`api-admin-delivery-replay-of-${d.id}`}>{c.b("deliveries.replay_of")}{": "}<span className="font-mono">{d.replayedFromId}</span></span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        {url && <span className="block break-all font-mono" data-testid={`api-admin-delivery-endpoint-url-${d.id}`}>{url}</span>}
                        <span className="block font-mono text-muted-foreground" data-testid={`api-admin-delivery-endpoint-id-${d.id}`}>{d.endpointId}</span>
                      </TableCell>
                      <TableCell><StateChip kind="delivery" value={d.status} testId={`delivery-state-${d.id}`} /></TableCell>
                      <TableCell className="tabular-nums" data-testid={`api-admin-delivery-attempts-${d.id}`}><CountText value={d.attempts} /></TableCell>
                      <TableCell className="text-xs" data-testid={`api-admin-delivery-next-retry-${d.id}`}>
                        {/* A next try is only owed while the delivery is waiting; a finished one has none. */}
                        {d.status === "queued" ? <WhenText value={d.nextRetryAt} /> : c.b("common.none")}
                      </TableCell>
                      <TableCell className="tabular-nums" data-testid={`api-admin-delivery-answer-${d.id}`}>
                        {d.lastHttpStatus === null || d.lastHttpStatus === undefined ? c.b("common.none") : <CountText value={d.lastHttpStatus} />}
                      </TableCell>
                      <TableCell className="text-xs" data-testid={`api-admin-delivery-error-${d.id}`}>
                        {d.lastErrorCode ? storedName(c, `state.delivery_error_${storedPart(d.lastErrorCode)}`, d.lastErrorCode) : c.b("common.none")}
                      </TableCell>
                      <TableCell className="text-xs" data-testid={`api-admin-delivery-delivered-${d.id}`}><WhenText value={d.deliveredAt} emptyKey="deliveries.not_delivered" /></TableCell>
                      <TableCell>
                        {REPLAYABLE.has(d.status) && (
                          <Button type="button" size="sm" variant="outline" onClick={() => setReplaying(d)} data-testid={`api-admin-delivery-replay-${d.id}`}>
                            {c.t("deliveries.replay")}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </>
        )}
      </CardContent>
      <ReasonDialog
        id="delivery-replay"
        open={replaying !== null}
        onClose={() => setReplaying(null)}
        titleKey="deliveries.replay"
        onSubmit={replay}
      />
    </Card>
  );
}
