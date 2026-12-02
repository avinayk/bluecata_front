/**
 * MSPV Wave 1 · W1-17 · the neutral review state an investor sees. It never
 * says that a check failed and never shows screening detail: a screening or
 * verification item reads as "check in progress", a requirement item reads
 * as "renewal due" with a link to the review page. Renders nothing when the
 * investor has no open items. The subject is the personal one unless the page
 * URL carries ?entityId=, which is passed through to the server (which checks
 * the signatory grant) and kept on the review link.
 */
import { Link, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { guidanceBody, useGuidance } from "@/lib/guidance";

export const REVIEW_STATE_URL = "/api/investor/me/requirements/review-state";

export interface ReviewStateItem {
  id: string;
  state: "renewal_due" | "check_in_progress";
  spvId: string | null;
  dueAt: string | null;
  requirementKind: string | null;
}

export interface ReviewStateResponse {
  ok: boolean;
  checkInProgress: boolean;
  items: ReviewStateItem[];
}

/** Requirement kinds with their own renewal sentence; others use the general one. */
export const RENEWAL_KINDS = ["accreditation_declared", "relationship_eligibility"] as const;

export function renewalKey(kind: string | null): string {
  return kind && (RENEWAL_KINDS as readonly string[]).includes(kind) ? `review.investor.renew.${kind}` : "review.investor.renew.other";
}

function withQuery(base: string, spvId: string | null, entityId: string | null): string {
  const params = new URLSearchParams();
  if (spvId) params.set("spvId", spvId);
  if (entityId) params.set("entityId", entityId);
  const q = params.toString();
  return q ? `${base}?${q}` : base;
}

export function reviewStateUrl(spvId: string | null, entityId: string | null = null): string {
  return withQuery(REVIEW_STATE_URL, spvId, entityId);
}

/** The investor review page for one vehicle and subject. */
export function reviewPageUrl(spvId: string | null, entityId: string | null = null): string {
  return withQuery("/investor/requirements/review", spvId, entityId);
}

/** The reaffirm route for one subject. */
export function reaffirmUrl(entityId: string | null = null): string {
  return withQuery("/api/investor/me/requirements/reaffirm", null, entityId);
}

/** The entity the current page is for, from ?entityId=; null for the personal subject. */
export function useEntityIdFromPage(): string | null {
  const raw = new URLSearchParams(useSearch()).get("entityId");
  return raw ? raw : null;
}

export default function ReviewStateNotice({ spvId, compact }: { spvId: string | null; compact?: boolean }) {
  const entityId = useEntityIdFromPage();
  const q = useQuery<ReviewStateResponse>({ queryKey: [REVIEW_STATE_URL, spvId, entityId], queryFn: async () => (await apiRequest("GET", reviewStateUrl(spvId, entityId))).json() });
  const renewals = (q.data?.items ?? []).filter((i) => i.state === "renewal_due");
  const kinds = Array.from(new Set(renewals.map((i) => renewalKey(i.requirementKind))));
  const guide = useGuidance(["review.in_progress.neutral", "review.investor.review_link", ...kinds]);
  if (!q.data?.ok || q.data.items.length === 0) return null;
  const href = reviewPageUrl(spvId, entityId);
  return (
    <div className={compact ? "space-y-1 text-sm" : "space-y-2 rounded-md border p-3 text-sm"} data-testid="review-state-notice">
      {q.data.checkInProgress ? <p data-testid="review-state-check-in-progress">{guidanceBody(guide, "review.in_progress.neutral")}</p> : null}
      {kinds.map((k) => (
        <p key={k} data-testid={`review-state-renewal-${k.split(".").pop()}`}>
          {guidanceBody(guide, k)}
        </p>
      ))}
      {renewals.length > 0 ? (
        <Link href={href} data-testid="link-review-state-review">
          {guidanceBody(guide, "review.investor.review_link")}
        </Link>
      ) : null}
    </div>
  );
}
