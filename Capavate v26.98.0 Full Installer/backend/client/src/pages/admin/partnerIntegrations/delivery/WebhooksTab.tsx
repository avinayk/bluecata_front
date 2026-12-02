/**
 * Partner API hub · Wave 2 · Group C — the Webhooks tab: the addresses this partner asked Capavate to
 * send events to, each waiting for approval, active or disabled, with the events it subscribes to,
 * its signing versions and its delivery counts (`GET .../webhooks`, W2_INTERFACES section 4). An
 * admin approves (activate) or stops (disable) a destination, with a reason. The signing secret is
 * supplied by the partner through the API and is shown by no route, so it is never on this page.
 * When activation is refused because of where the address points, the page names the kind of
 * address in plain words and never the address the host name resolved to.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtLocaleDateTime } from "@/lib/format";
import { ApiError } from "@/lib/queryClient";
import { asList, send, useAdminRead, useRefreshAdminReads } from "@/components/admin/partnerIntegrations/api";
import { storedName, storedPart, useAdminCopy, type AdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import { refusalField, storedOption, type WebhookRow } from "@/components/admin/partnerIntegrations/sponsorshipDelivery/api";
import {
  AdminHeading, AdminHelp, AdminText, CountText, EmptyLine, ErrorLine, LoadingLine, StateChip, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";

type ActionKind = "activate" | "disable" | "test";
/** Which action each status allows: a waiting or disabled destination can be activated; a waiting or active one can be disabled. */
const ALLOWED: Record<string, readonly ("activate" | "disable")[]> = {
  pending: ["activate", "disable"],
  active: ["disable"],
  disabled: ["activate"],
};
const ACTION_COPY: Record<ActionKind, string> = {
  activate: "webhooks.activate",
  disable: "webhooks.disable",
  test: "webhooks.send_test",
};
const DELIVERY_COUNTS = [
  { k: "webhooks.count_queued", field: "queued" },
  { k: "webhooks.count_delivering", field: "delivering" },
  { k: "webhooks.count_delivered", field: "delivered" },
  { k: "webhooks.count_dead_letter", field: "deadLetter" },
] as const;

function lastTestText(c: AdminCopy, w: WebhookRow): string {
  const t = w.lastTest;
  if (!t) return c.b("webhooks.not_tested");
  if (t.outcome === "in_progress") return c.b("webhooks.testing");
  if (t.outcome === "delivered") {
    const date = fmtLocaleDateTime(t.finishedAt ?? t.requestedAt, undefined, undefined, c.b("common.not_available"));
    return c.b("webhooks.delivered", { date: date, n: t.signingVersion });
  }
  /* Phase 5a fold (review C 4): a stored error code with no record is shown in plain words (lower case, separators as
     spaces), as storedName shows any other stored value; "Not available" only when the probe stored no code. */
  const plain = t.errorCode ? storedPart(t.errorCode).replace(/_/g, " ") : "";
  const reason = plain
    ? storedName(c, `state.delivery_error_${storedPart(t.errorCode!)}`, plain)
    : c.b("common.not_available");
  return c.b("webhooks.failed", { reason: reason });
}

export function WebhooksTab({ base }: { base: string }) {
  const c = useAdminCopy();
  const refresh = useRefreshAdminReads();
  const q = useAdminRead<unknown>(`${base}/webhooks`);
  const list = q.isSuccess ? asList<WebhookRow>(q.data) : null;
  const [action, setAction] = useState<{ kind: ActionKind; row: WebhookRow } | null>(null);
  /**
   * The sentence the server answered a refused address with. It names the kind of address (private network,
   * local machine and so on) and never the address; it is one of the fixed sentences of the server's reason map.
   */
  const [refusedAddress, setRefusedAddress] = useState<string | null>(null);
  const th = (k: string, testId: string) => (
    <TableHead><span className="inline-flex items-start gap-1.5">{c.t(k)}<AdminHelp k={k} testId={`webhooks-${testId}`} /></span></TableHead>
  );

  function open(kind: ActionKind, row: WebhookRow) {
    setRefusedAddress(null);
    setAction({ kind, row });
  }

  async function act(reason: string) {
    if (!action) return;
    setRefusedAddress(null);
    try {
      await send("POST", `${base}/webhooks/${encodeURIComponent(action.row.id)}/${action.kind}`, { reason });
    } catch (err) {
      if (err instanceof ApiError && err.code === "WEBHOOK_ADDRESS_REFUSED") setRefusedAddress(refusalField(err, "message"));
      if (action.kind === "activate") void refresh();
      throw err;
    }
    await refresh();
  }

  return (
    <Card data-testid="api-admin-webhooks">
      <CardHeader className="pb-2">
        <CardTitle><AdminHeading k="webhooks.list" testId="webhooks-list" /></CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <AdminText k="webhooks.register_note" testId="webhooks-register-note" />
        <AdminText k="webhooks.address_rules" testId="webhooks-address-rules" />
        {q.isPending ? (
          <LoadingLine testId="webhooks" />
        ) : !list ? (
          <ErrorLine testId="webhooks" onRetry={() => void q.refetch()} />
        ) : list.items.length === 0 && list.total === 0 ? (
          <EmptyLine k="webhooks.empty" testId="webhooks" />
        ) : (
          <>
            {list.items.length < list.total && (
              <AdminText k="webhooks.partial" testId="webhooks-partial" vars={{ shown: list.items.length, total: list.total }} className="text-xs text-amber-800" />
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  {th("webhooks.address", "address")}
                  {th("webhooks.status", "status")}
                  {th("webhooks.events", "events")}
                  {th("webhooks.signing", "signing")}
                  {th("webhooks.approved", "approved")}
                  {th("webhooks.deliveries", "deliveries")}
                  <TableHead>
                    <span className="inline-flex items-start gap-1.5">{c.t("webhooks.activate")}<AdminHelp k="webhooks.activate" testId="webhooks-activate" /></span>
                    <span className="ml-3 inline-flex items-start gap-1.5">{c.t("webhooks.disable")}<AdminHelp k="webhooks.disable" testId="webhooks-disable" /></span>
                    <span className="ml-3 inline-flex items-start gap-1.5">{c.t("webhooks.send_test")}<AdminHelp k="webhooks.send_test" testId="webhooks-send-test" /></span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((w) => (
                  <TableRow key={w.id} data-testid={`api-admin-webhook-row-${w.id}`}>
                    <TableCell className="text-xs">
                      <span className="block break-all font-mono" data-testid={`api-admin-webhook-url-${w.id}`}>{w.url}</span>
                      <span className="block font-mono text-muted-foreground" data-testid={`api-admin-webhook-id-${w.id}`}>{w.id}</span>
                    </TableCell>
                    <TableCell><StateChip kind="webhook" value={w.status} testId={`webhook-status-${w.id}`} /></TableCell>
                    <TableCell className="text-xs" data-testid={`api-admin-webhook-events-${w.id}`}>
                      {Array.isArray(w.subscribedEvents) && w.subscribedEvents.length > 0
                        ? w.subscribedEvents.map((e) => <span key={e} className="block" data-event={e}>{storedOption(c, "state.event_", e)}</span>)
                        : c.b("common.none")}
                    </TableCell>
                    <TableCell className="text-xs">
                      <span className="block" data-testid={`api-admin-webhook-active-version-${w.id}`}>{c.t("webhooks.active_version")}{": "}{w.activeSigningVersion === null ? c.b("common.none") : <CountText value={w.activeSigningVersion} />}</span>
                      <span className="block" data-testid={`api-admin-webhook-pending-version-${w.id}`}>{c.t("webhooks.pending_version")}{": "}{w.pendingSigningVersion === null ? c.b("common.none") : <CountText value={w.pendingSigningVersion} />}</span>
                      <span className="block text-muted-foreground" data-testid={`api-admin-webhook-last-test-${w.id}`}>{lastTestText(c, w)}</span>
                    </TableCell>
                    <TableCell className="text-xs" data-testid={`api-admin-webhook-approved-${w.id}`}><WhenText value={w.verifiedAt} emptyKey="webhooks.not_approved" /></TableCell>
                    <TableCell className="text-xs">
                      {DELIVERY_COUNTS.map((d) => (
                        <span key={d.field} className="block" data-testid={`api-admin-webhook-${d.field}-${w.id}`}>{c.t(d.k)}{": "}<CountText value={w.deliveries?.[d.field]} /></span>
                      ))}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        {(ALLOWED[w.status] ?? []).map((kind) => (
                          <Button key={kind} type="button" size="sm" variant={kind === "disable" ? "outline" : "default"} onClick={() => open(kind, w)} data-testid={`api-admin-webhook-${kind}-${w.id}`}>
                            {c.t(ACTION_COPY[kind])}
                          </Button>
                        ))}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={w.status === "disabled"}
                          onClick={() => open("test", w)}
                          data-testid={`api-admin-webhook-test-${w.id}`}
                        >
                          {c.t("webhooks.send_test")}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </CardContent>
      <ReasonDialog
        id="webhook-action"
        open={action !== null}
        onClose={() => setAction(null)}
        titleKey={action ? ACTION_COPY[action.kind] : ACTION_COPY.activate}
        onSubmit={act}
      >
        {action && <p className="break-all font-mono text-xs" data-testid="api-admin-webhook-action-url">{action.row.url}</p>}
        {/* The kind of address the server refused, in the server's own sentence, under the refusal the dialog shows. */}
        {refusedAddress && (
          <p className="text-sm text-rose-800" role="status" data-testid="api-admin-webhook-address-class">{refusedAddress}</p>
        )}
      </ReasonDialog>
    </Card>
  );
}
