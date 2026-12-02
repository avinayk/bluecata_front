/**
 * Partner API hub · Wave 1 · Group C — the Batches tab: each batch the partner sent, with its counts.
 */
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { asList, useAdminRead, type BatchRow } from "@/components/admin/partnerIntegrations/api";
import { useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import {
  AdminHeading, AdminHelp, AdminText, CountText, EmptyLine, ErrorLine, LoadingLine, StateChip, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";

const COUNTS = ["accepted", "invited", "refused", "held", "pending"] as const;

export function BatchesTab({ base }: { base: string }) {
  const c = useAdminCopy();
  const q = useAdminRead<unknown>(`${base}/batches`);
  const list = q.isSuccess ? asList<BatchRow>(q.data) : null;
  const th = (k: string, testId: string) => (
    <TableHead><span className="inline-flex items-start gap-1.5">{c.t(k)}<AdminHelp k={k} testId={`batches-${testId}`} /></span></TableHead>
  );
  return (
    <Card data-testid="api-admin-batches">
      <CardHeader className="pb-2">
        <CardTitle><AdminHeading k="batches.list" testId="batches-list" /></CardTitle>
      </CardHeader>
      <CardContent>
        {q.isPending ? (
          <LoadingLine testId="batches" />
        ) : !list ? (
          <ErrorLine testId="batches" onRetry={() => void q.refetch()} />
        ) : list.items.length === 0 && list.total === 0 ? (
          <EmptyLine k="batches.empty" testId="batches" />
        ) : (
          <>
            {/* The server lists the newest 500 and states the full count; when they differ the page says the list is incomplete. */}
            {list.items.length < list.total && (
              <AdminText k="batches.partial" testId="batches-partial" vars={{ shown: list.items.length, total: list.total }} className="mb-2 text-xs text-amber-800" />
            )}
          <Table>
            <TableHeader>
              <TableRow>
                {th("batches.batch", "batch")}
                {th("batches.state", "state")}
                {COUNTS.map((n) => <TableHead key={n}><span className="inline-flex items-start gap-1.5">{c.t(`batches.${n}`)}<AdminHelp k={`batches.${n}`} testId={`batches-${n}`} /></span></TableHead>)}
                {th("batches.received", "received")}
                {th("batches.completed", "completed")}
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((b) => (
                <TableRow key={b.id} data-testid={`api-admin-batch-row-${b.id}`}>
                  <TableCell className="font-mono text-xs">{b.id}</TableCell>
                  <TableCell><StateChip kind="batch" value={b.state} testId={`batch-state-${b.id}`} /></TableCell>
                  {COUNTS.map((n) => (
                    <TableCell key={n} className="tabular-nums" data-testid={`api-admin-batch-${n}-${b.id}`}>
                      <CountText value={b.counts ? b.counts[n] : null} />
                    </TableCell>
                  ))}
                  <TableCell className="text-xs"><WhenText value={b.createdAt} /></TableCell>
                  <TableCell className="text-xs"><WhenText value={b.completedAt} emptyKey="batches.not_completed" /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </>
        )}
      </CardContent>
    </Card>
  );
}
