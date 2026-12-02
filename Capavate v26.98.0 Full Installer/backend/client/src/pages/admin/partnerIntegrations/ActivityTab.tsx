/**
 * Partner API hub · Wave 1 · Group C — the Activity tab: the record of calls and admin changes,
 * newest first, read a page at a time (`?limit=&before=`). The detail shown is the redacted detail the
 * server stores; the page adds nothing to it.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { asList, readJson, useAdminRead, type ActivityRow } from "@/components/admin/partnerIntegrations/api";
import { storedName, storedPart, useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import {
  AdminHeading, AdminHelp, AdminText, EmptyLine, ErrorLine, LoadingLine, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";

export const ACTIVITY_PAGE_SIZE = 50;

/** The cursor of the next older page: the id of the oldest row shown. */
export function activityCursor(rows: readonly ActivityRow[]): string | null {
  return rows.length > 0 ? rows[rows.length - 1].id : null;
}

function detailText(detail: unknown): string {
  if (detail === null || detail === undefined || detail === "") return "";
  if (typeof detail === "string") return detail;
  try {
    return JSON.stringify(detail);
  } catch {
    return "";
  }
}

export function ActivityTab({ base }: { base: string }) {
  const c = useAdminCopy();
  const firstUrl = `${base}/activity?limit=${ACTIVITY_PAGE_SIZE}`;
  const q = useAdminRead<unknown>(firstUrl);
  const first = q.isSuccess ? asList<ActivityRow>(q.data) : null;
  const [older, setOlder] = useState<ActivityRow[]>([]);
  const [olderState, setOlderState] = useState<"idle" | "loading" | "error" | "end">("idle");
  const rows = first ? [...first.items, ...older] : [];
  const atEnd = olderState === "end" || (first !== null && older.length === 0 && first.items.length < ACTIVITY_PAGE_SIZE);
  const th = (k: string, testId: string) => (
    <TableHead><span className="inline-flex items-start gap-1.5">{c.t(k)}<AdminHelp k={k} testId={`activity-${testId}`} /></span></TableHead>
  );
  /** The plain name of a recorded value (who acted, what was asked for, the outcome); a value with no record is shown as recorded. */
  const named = (k: string, recorded: string) => storedName(c, k, recorded);

  async function loadOlder() {
    const cursor = activityCursor(rows);
    if (!cursor) return;
    setOlderState("loading");
    try {
      const page = asList<ActivityRow>(await readJson<unknown>(`${firstUrl}&before=${encodeURIComponent(cursor)}`));
      if (!page) {
        setOlderState("error");
        return;
      }
      setOlder((prev) => [...prev, ...page.items]);
      setOlderState(page.items.length < ACTIVITY_PAGE_SIZE ? "end" : "idle");
    } catch {
      setOlderState("error");
    }
  }

  return (
    <Card data-testid="api-admin-activity">
      <CardHeader className="pb-2">
        <CardTitle><AdminHeading k="activity.list" testId="activity-list" /></CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {q.isPending ? (
          <LoadingLine testId="activity" />
        ) : !first ? (
          <ErrorLine testId="activity" onRetry={() => void q.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyLine k="activity.empty" testId="activity" />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  {th("activity.when", "when")}
                  {th("activity.actor", "actor")}
                  {th("activity.action", "action")}
                  {th("activity.outcome", "outcome")}
                  {th("activity.answer", "answer")}
                  {th("activity.detail", "detail")}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} data-testid={`api-admin-activity-row-${r.id}`}>
                    <TableCell className="text-xs"><WhenText value={r.createdAt} /></TableCell>
                    <TableCell className="text-xs">
                      <span className="block" data-testid={`api-admin-activity-actor-${r.id}`}>{named(`state.actor_${r.actorKind}`, r.actorKind)}</span>
                      <span className="block font-mono text-muted-foreground">{r.actorKind === "integration_key" ? (r.keyId ?? r.actorId ?? "") : (r.actorId ?? "")}</span>
                    </TableCell>
                    <TableCell className="text-xs" data-testid={`api-admin-activity-action-${r.id}`}>{named(`state.action_${storedPart(r.action)}`, r.action)}</TableCell>
                    <TableCell className="text-xs" data-testid={`api-admin-activity-outcome-${r.id}`}>{named(`state.outcome_${r.outcome}`, r.outcome)}</TableCell>
                    <TableCell className="text-xs">{[r.httpStatus, r.reasonCode].filter((v) => v !== null && v !== undefined && v !== "").join(" ")}</TableCell>
                    <TableCell className="max-w-md break-all font-mono text-xs" data-testid={`api-admin-activity-detail-${r.id}`}>{detailText(r.safeDetail)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {olderState === "error" && <ErrorLine testId="activity-older" onRetry={() => void loadOlder()} />}
            {atEnd ? (
              <AdminText k="activity.end" testId="activity-end" />
            ) : (
              <span className="inline-flex items-start gap-1.5">
                <Button type="button" size="sm" variant="outline" disabled={olderState === "loading"} onClick={() => void loadOlder()} data-testid="api-admin-activity-older">
                  {c.t("activity.older")}
                </Button>
                <AdminHelp k="activity.older" testId="activity-older" />
              </span>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
