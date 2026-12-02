/**
 * MSPV Wave 1 · W1-17 · the investor review page for requirements that are
 * due for renewal. Each item links to the place where the statement is
 * signed again; "I have renewed it" asks the server to check the new record
 * and close the item. Screening detail is never shown here. The subject is
 * the personal one unless the URL carries ?entityId=, which is kept on every
 * read, write and link. Every word shown comes from a guidance record.
 */
import { Link, useSearch } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ApiError, apiRequest, queryClient } from "@/lib/queryClient";
import { guidanceBody, interpolate, useGuidance, type GuidanceResult } from "@/lib/guidance";
import { useToast } from "@/hooks/use-toast";
import {
  REVIEW_STATE_URL,
  reaffirmUrl,
  renewalKey,
  reviewStateUrl,
  useEntityIdFromPage,
  type ReviewStateItem,
  type ReviewStateResponse,
} from "@/components/reviewQueue/ReviewStateNotice";

const STATIC_KEYS = [
  "review.investor.page_title",
  "review.investor.page_intro",
  "review.investor.nothing_due",
  "review.in_progress.neutral",
  "review.investor.load_failed",
  "review.investor.due",
  "review.investor.renewed",
  "review.investor.label.accreditation_card",
  "review.investor.label.statement_card",
  "review.investor.label.renew",
  "review.investor.label.renewed_button",
] as const;

function withEntity(base: string, entityId: string | null): string {
  if (!entityId) return base;
  return `${base}${base.includes("?") ? "&" : "?"}entityId=${encodeURIComponent(entityId)}`;
}

function renewHref(item: ReviewStateItem, entityId: string | null): string {
  if (item.requirementKind === "accreditation_declared") return withEntity("/investor/accreditation", entityId);
  return withEntity(item.spvId ? `/investor/attestations?spvId=${encodeURIComponent(item.spvId)}` : "/investor/attestations", entityId);
}

export default function InvestorRequirementReview() {
  const spvId = new URLSearchParams(useSearch()).get("spvId");
  const entityId = useEntityIdFromPage();
  const q = useQuery<ReviewStateResponse>({ queryKey: [REVIEW_STATE_URL, spvId, entityId], queryFn: async () => (await apiRequest("GET", reviewStateUrl(spvId, entityId))).json() });
  const renewals = (q.data?.items ?? []).filter((i) => i.state === "renewal_due");
  const guide = useGuidance([...STATIC_KEYS, ...renewals.map((i) => renewalKey(i.requirementKind))]);
  return (
    <>
      <PageHeader title={guidanceBody(guide, "review.investor.page_title", "Requirements to renew")} description={guidanceBody(guide, "review.investor.page_intro")} />
      <PageBody className="space-y-4">
        {q.isError ? (
          <p className="text-sm" data-testid="text-requirement-review-error">
            {guidanceBody(guide, "review.investor.load_failed")}
          </p>
        ) : null}
        {q.data?.checkInProgress ? (
          <p className="rounded-md border p-3 text-sm" data-testid="text-requirement-review-check">
            {guidanceBody(guide, "review.in_progress.neutral")}
          </p>
        ) : null}
        {q.isSuccess && renewals.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="text-requirement-review-none">
            {guidanceBody(guide, "review.investor.nothing_due")}
          </p>
        ) : null}
        {renewals.map((item) => (
          <RenewalCard key={item.id} item={item} spvId={spvId} entityId={entityId} guide={guide} />
        ))}
      </PageBody>
    </>
  );
}

function RenewalCard({ item, spvId, entityId, guide }: { item: ReviewStateItem; spvId: string | null; entityId: string | null; guide: GuidanceResult }) {
  const { toast } = useToast();
  const reaffirm = useMutation({
    mutationFn: async () => (await apiRequest("POST", reaffirmUrl(entityId), { itemId: item.id })).json(),
    onSuccess: () => {
      toast({ title: guidanceBody(guide, "review.investor.renewed") });
      queryClient.invalidateQueries({ queryKey: [REVIEW_STATE_URL, spvId, entityId] });
    },
    onError: (err: Error) => {
      const payload = err instanceof ApiError ? (err.payload as { guidance?: unknown } | null) : null;
      toast({ title: err.message, description: typeof payload?.guidance === "string" ? payload.guidance : "", variant: "destructive" });
    },
  });
  const t = `card-requirement-review-${item.id}`;
  return (
    <Card data-testid={t}>
      <CardHeader>
        <CardTitle className="text-base">
          {guidanceBody(guide, item.requirementKind === "accreditation_declared" ? "review.investor.label.accreditation_card" : "review.investor.label.statement_card")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p data-testid={`${t}-why`}>{guidanceBody(guide, renewalKey(item.requirementKind))}</p>
        {item.dueAt ? <p data-testid={`${t}-due`}>{interpolate(guidanceBody(guide, "review.investor.due"), { date: new Date(item.dueAt).toLocaleDateString() })}</p> : null}
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={renewHref(item, entityId)} data-testid={`${t}-renew-link`}>
              {guidanceBody(guide, "review.investor.label.renew")}
            </Link>
          </Button>
          <Button size="sm" data-testid={`${t}-reaffirm`} disabled={reaffirm.isPending} onClick={() => reaffirm.mutate()}>
            {guidanceBody(guide, "review.investor.label.renewed_button")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
