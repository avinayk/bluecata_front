/**
 * MSPV Wave 1 · W1-17 · the open-item count for the partner navigation.
 * Renders nothing when the count is zero or cannot be read.
 */
import { useQuery } from "@tanstack/react-query";

export const REVIEW_QUEUE_SUMMARY_URL = "/api/partner/me/review-queue/summary";

export default function ReviewQueueBadge() {
  const q = useQuery<{ ok: boolean; openCount: number }>({ queryKey: [REVIEW_QUEUE_SUMMARY_URL] });
  const open = q.data?.openCount ?? 0;
  if (!q.isSuccess || open <= 0) return null;
  return (
    <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground" data-testid="badge-review-queue">
      {open}
    </span>
  );
}
