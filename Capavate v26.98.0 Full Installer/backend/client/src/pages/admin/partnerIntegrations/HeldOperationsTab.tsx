/**
 * Partner API hub · Wave 1 · Group C — the Held operations tab: requests the platform could not
 * finish safely, each waiting for an admin to reconcile or refuse it, with a reason.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { asList, send, useAdminRead, useRefreshAdminReads, type HeldOperation } from "@/components/admin/partnerIntegrations/api";
import { storedName, storedPart, useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import {
  AdminHeading, AdminHelp, AdminText, CountText, EmptyLine, ErrorLine, LoadingLine, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";

export function HeldOperationsTab({ base }: { base: string }) {
  const c = useAdminCopy();
  const refresh = useRefreshAdminReads();
  const q = useAdminRead<unknown>(`${base}/operations?state=held`);
  const list = q.isSuccess ? asList<HeldOperation>(q.data) : null;
  const [action, setAction] = useState<{ kind: "reconcile" | "refuse"; op: HeldOperation } | null>(null);
  const th = (k: string, testId: string) => (
    <TableHead><span className="inline-flex items-start gap-1.5">{c.t(k)}<AdminHelp k={k} testId={`held-${testId}`} /></span></TableHead>
  );

  async function act(reason: string) {
    if (!action) return;
    await send("POST", `${base}/operations/${encodeURIComponent(action.op.id)}/${action.kind}`, { reason });
    await refresh();
  }

  return (
    <Card data-testid="api-admin-held">
      <CardHeader className="pb-2">
        <CardTitle><AdminHeading k="held.list" testId="held-list" /></CardTitle>
      </CardHeader>
      <CardContent>
        {q.isPending ? (
          <LoadingLine testId="held" />
        ) : !list ? (
          <ErrorLine testId="held" onRetry={() => void q.refetch()} />
        ) : list.items.length === 0 && list.total === 0 ? (
          <EmptyLine k="held.empty" testId="held" />
        ) : (
          <>
            {/* The server lists the newest 500 and states the full count; when they differ the page says the list is incomplete. */}
            {list.items.length < list.total && (
              <AdminText k="held.partial" testId="held-partial" vars={{ shown: list.items.length, total: list.total }} className="mb-2 text-xs text-amber-800" />
            )}
          <Table>
            <TableHeader>
              <TableRow>
                {th("held.operation", "operation")}
                {th("held.why", "why")}
                {th("held.company", "company")}
                {th("held.attempts", "attempts")}
                {th("held.received", "received")}
                <TableHead>
                  <span className="inline-flex items-start gap-1.5">{c.t("held.reconcile")}<AdminHelp k="held.reconcile" testId="held-reconcile" /></span>
                  <span className="ml-3 inline-flex items-start gap-1.5">{c.t("held.refuse")}<AdminHelp k="held.refuse" testId="held-refuse" /></span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((op) => (
                <TableRow key={op.id} data-testid={`api-admin-held-row-${op.id}`}>
                  <TableCell data-testid={`api-admin-held-operation-${op.id}`}>{storedName(c, `state.operation_${storedPart(op.operation)}`, op.operation)}</TableCell>
                  <TableCell data-testid={`api-admin-held-why-${op.id}`}>
                    {op.holdReason ? storedName(c, `state.hold_${storedPart(op.holdReason)}`, op.holdReason) : c.b("common.not_available")}
                  </TableCell>
                  <TableCell className="text-xs">
                    {/* The name and the partner's own id are shown only when the server sent them; the id is always shown. */}
                    {typeof op.companyName === "string" && op.companyName !== "" && (
                      <span className="block" data-testid={`api-admin-held-company-name-${op.id}`}>{op.companyName}</span>
                    )}
                    {typeof op.externalRef === "string" && op.externalRef !== "" && (
                      <span className="block" data-testid={`api-admin-held-company-ref-${op.id}`}>{c.t("companies.external_ref")}{": "}{op.externalRef}</span>
                    )}
                    <span className="block font-mono" data-testid={`api-admin-held-company-id-${op.id}`}>{op.companyId ?? c.b("common.none")}</span>
                  </TableCell>
                  <TableCell className="tabular-nums"><CountText value={op.attempts} /></TableCell>
                  <TableCell className="text-xs"><WhenText value={op.createdAt} /></TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" onClick={() => setAction({ kind: "reconcile", op })} data-testid={`api-admin-held-reconcile-${op.id}`}>
                        {c.t("held.reconcile")}
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setAction({ kind: "refuse", op })} data-testid={`api-admin-held-refuse-${op.id}`}>
                        {c.t("held.refuse")}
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
        id="held-action"
        open={action !== null}
        onClose={() => setAction(null)}
        titleKey={action?.kind === "refuse" ? "held.refuse" : "held.reconcile"}
        onSubmit={act}
      />
    </Card>
  );
}
