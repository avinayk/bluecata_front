/**
 * MSPV Wave 1 · W1-17 · the admin Review Queue page. Lists items on every
 * vehicle and lets a platform administrator close any open item, so that
 * platform-administered vehicles have a resolver in Wave 1.
 */
import { PageBody, PageHeader } from "@/components/AppShell";
import { ReviewQueueList } from "@/components/reviewQueue/ReviewQueueList";
import { guidanceBody, useGuidance } from "@/lib/guidance";

export default function AdminReviewQueue() {
  const guide = useGuidance(["review.queue.page_title", "review.queue.admin_intro"], { audience: "admin" });
  return (
    <>
      <PageHeader title={guidanceBody(guide, "review.queue.page_title", "Review queue")} description={guidanceBody(guide, "review.queue.admin_intro")} />
      <PageBody>
        <ReviewQueueList listUrl="/api/admin/review-queue" resolveBase="/api/admin/review-queue" canResolve={() => true} testIdPrefix="admin-review-queue" />
      </PageBody>
    </>
  );
}
