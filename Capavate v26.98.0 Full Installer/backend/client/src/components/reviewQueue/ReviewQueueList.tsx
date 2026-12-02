/**
 * MSPV Wave 1 · W1-17 · the review queue list, shared by the partner page and
 * the admin page. Each page passes its own data source (list and resolve
 * URLs) and says which items it may close; a partner closes partner-owned
 * items only. Closing needs a reason, which the server stores with the person
 * and the time and writes to the audit log. Every word shown, labels
 * included, comes from a guidance record.
 */
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiRequest, queryClient } from "@/lib/queryClient";
import { guidanceBody, interpolate, useGuidance, type GuidanceResult } from "@/lib/guidance";
import { useToast } from "@/hooks/use-toast";

export type ReviewQueueKind = "screening_match" | "verification_inconclusive" | "requirement_expiring" | "requirement_expired";

/** Seeded wording of each item title (review.<kind>.what, 0278:861-865), shown while no approved record can be read. */
const KIND_FALLBACK: Record<ReviewQueueKind, string> = {
  requirement_expired: "A requirement the investor met earlier has passed the end of its accepted period.",
  requirement_expiring: "A requirement the investor met earlier will reach the end of its accepted period soon.",
  screening_match: "A screening result needs a person to compare it with the investor's details.",
  verification_inconclusive: "A verification check did not give a clear answer and needs a person to review it.",
};

export interface ReviewQueueItemView {
  id: string;
  ownerParty: "partner" | "platform";
  dueAt: string | null;
  spvId: string | null;
  spvName: string | null;
  investorId: string;
  investorEntityId: string | null;
  kind: ReviewQueueKind;
  status: "open" | "resolved" | "dismissed";
  resolutionReason: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  requirement: { kind: string; key: string; action: string } | null;
  reminders: Array<{ offsetDays: number; channel: string; sentAt: string }>;
}

export const REVIEW_QUEUE_KEYS = [
  "review.queue.intro",
  "review.queue.empty",
  "review.queue.load_failed",
  "review.queue.reason_instruction",
  "review.queue.closed",
  "review.queue.platform_owned",
  "review.queue.reminder_queued",
  "review.queue.due",
  "review.screening_match.what",
  "review.verification_inconclusive.what",
  "review.requirement_expiring.what",
  "review.requirement_expired.what",
  "review.label.filter_open",
  "review.label.filter_all",
  "review.label.vehicle",
  "review.label.investor",
  "review.label.requirement",
  "review.label.accountable_party",
  "review.label.owner.partner",
  "review.label.owner.platform",
  "review.label.status",
  "review.label.status.open",
  "review.label.status.resolved",
  "review.label.status.dismissed",
  "review.label.reason",
  "review.label.resolve",
  "review.label.dismiss",
] as const;

export interface ReviewQueueListProps {
  /** GET URL returning { items }. */
  listUrl: string;
  /** POST URL for an item: `${resolveBase}/${id}/resolve`. */
  resolveBase: string;
  /** Whether this viewer may close the item. */
  canResolve: (item: ReviewQueueItemView) => boolean;
  testIdPrefix: string;
}

export function ReviewQueueList({ listUrl, resolveBase, canResolve, testIdPrefix }: ReviewQueueListProps) {
  const [status, setStatus] = useState<"open" | "all">("open");
  const url = status === "open" ? `${listUrl}?status=open` : listUrl;
  const q = useQuery<{ ok: boolean; items: ReviewQueueItemView[] }>({ queryKey: [url] });
  const guide = useGuidance(REVIEW_QUEUE_KEYS);
  const items = q.data?.items ?? [];
  return (
    <div className="space-y-4" data-testid={`${testIdPrefix}-list`}>
      <p className="text-sm text-muted-foreground">{guidanceBody(guide, "review.queue.intro")}</p>
      <div className="flex gap-2">
        <Button variant={status === "open" ? "default" : "outline"} size="sm" data-testid={`${testIdPrefix}-filter-open`} onClick={() => setStatus("open")}>
          {guidanceBody(guide, "review.label.filter_open", "Open")}
        </Button>
        <Button variant={status === "all" ? "default" : "outline"} size="sm" data-testid={`${testIdPrefix}-filter-all`} onClick={() => setStatus("all")}>
          {guidanceBody(guide, "review.label.filter_all", "All")}
        </Button>
      </div>
      {q.isError ? (
        <p className="text-sm" data-testid={`${testIdPrefix}-error`}>
          {guidanceBody(guide, "review.queue.load_failed")}
        </p>
      ) : null}
      {q.isSuccess && items.length === 0 ? (
        <p className="text-sm text-muted-foreground" data-testid={`${testIdPrefix}-empty`}>
          {guidanceBody(guide, "review.queue.empty")}
        </p>
      ) : null}
      {items.map((item) => (
        <ReviewQueueCard key={item.id} item={item} guide={guide} mayResolve={canResolve(item)} resolveBase={resolveBase} listUrls={[url, listUrl, `${listUrl}?status=open`]} testIdPrefix={testIdPrefix} />
      ))}
    </div>
  );
}

function ReviewQueueCard({
  item,
  guide,
  mayResolve,
  resolveBase,
  listUrls,
  testIdPrefix,
}: {
  item: ReviewQueueItemView;
  guide: GuidanceResult;
  mayResolve: boolean;
  resolveBase: string;
  listUrls: string[];
  testIdPrefix: string;
}) {
  const { toast } = useToast();
  const [reason, setReason] = useState("");
  const close = useMutation({
    mutationFn: async (to: "resolved" | "dismissed") => (await apiRequest("POST", `${resolveBase}/${item.id}/resolve`, { status: to, reason })).json(),
    onSuccess: () => {
      toast({ title: guidanceBody(guide, "review.queue.closed") });
      setReason("");
      for (const u of listUrls) queryClient.invalidateQueries({ queryKey: [u] });
    },
    onError: (err: Error) => {
      const payload = err instanceof ApiError ? (err.payload as { guidance?: unknown } | null) : null;
      toast({ title: err.message, description: typeof payload?.guidance === "string" ? payload.guidance : "", variant: "destructive" });
    },
  });
  const t = `${testIdPrefix}-item-${item.id}`;
  const lastReminder = item.reminders.filter((r) => r.channel === "notice").at(-1);
  return (
    <Card data-testid={t}>
      <CardHeader>
        <CardTitle className="text-base">{guidanceBody(guide, `review.${item.kind}.what`, KIND_FALLBACK[item.kind])}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <dl className="grid grid-cols-[10rem_1fr] gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">{guidanceBody(guide, "review.label.vehicle")}</dt>
          <dd data-testid={`${t}-vehicle`}>{item.spvName ?? item.spvId ?? "-"}</dd>
          <dt className="text-muted-foreground">{guidanceBody(guide, "review.label.investor")}</dt>
          <dd data-testid={`${t}-investor`}>{item.investorEntityId ? `${item.investorId} / ${item.investorEntityId}` : item.investorId}</dd>
          {item.requirement ? (
            <>
              <dt className="text-muted-foreground">{guidanceBody(guide, "review.label.requirement")}</dt>
              <dd data-testid={`${t}-requirement`}>{`${item.requirement.kind} (${item.requirement.action})`}</dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">{guidanceBody(guide, "review.label.accountable_party")}</dt>
          <dd data-testid={`${t}-owner`}>{guidanceBody(guide, item.ownerParty === "partner" ? "review.label.owner.partner" : "review.label.owner.platform")}</dd>
          <dt className="text-muted-foreground">{guidanceBody(guide, "review.label.status")}</dt>
          <dd data-testid={`${t}-status`}>{guidanceBody(guide, `review.label.status.${item.status}`)}</dd>
        </dl>
        {item.dueAt ? <p data-testid={`${t}-due`}>{interpolate(guidanceBody(guide, "review.queue.due"), { date: new Date(item.dueAt).toLocaleDateString() })}</p> : null}
        {lastReminder ? (
          <p className="text-muted-foreground" data-testid={`${t}-reminder`}>
            {interpolate(guidanceBody(guide, "review.queue.reminder_queued"), { days: lastReminder.offsetDays, date: new Date(lastReminder.sentAt).toLocaleDateString() })}
          </p>
        ) : null}
        {item.status !== "open" ? (
          <p data-testid={`${t}-resolution`}>{item.resolutionReason}</p>
        ) : mayResolve ? (
          <div className="space-y-2">
            <Label htmlFor={`reason-${item.id}`}>{guidanceBody(guide, "review.label.reason")}</Label>
            <p className="text-muted-foreground">{guidanceBody(guide, "review.queue.reason_instruction")}</p>
            <Textarea id={`reason-${item.id}`} data-testid={`${t}-reason`} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex gap-2">
              <Button size="sm" data-testid={`${t}-resolve`} disabled={!reason.trim() || close.isPending} onClick={() => close.mutate("resolved")}>
                {guidanceBody(guide, "review.label.resolve", "Resolve")}
              </Button>
              <Button size="sm" variant="outline" data-testid={`${t}-dismiss`} disabled={!reason.trim() || close.isPending} onClick={() => close.mutate("dismissed")}>
                {guidanceBody(guide, "review.label.dismiss", "Dismiss")}
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-muted-foreground" data-testid={`${t}-platform-owned`}>
            {guidanceBody(guide, "review.queue.platform_owned")}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
