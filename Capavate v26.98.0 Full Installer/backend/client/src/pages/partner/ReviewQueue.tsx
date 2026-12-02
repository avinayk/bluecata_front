/**
 * MSPV Wave 1 · W1-17 · the partner Review Queue page. A partner sees every
 * item on the vehicles it sponsors and closes the partner-owned ones; items
 * on platform-administered vehicles are shown for information.
 */
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { PartnerShell } from "@/components/partner/PartnerShell";
import { ReviewQueueList } from "@/components/reviewQueue/ReviewQueueList";
import { guidanceBody, useGuidance } from "@/lib/guidance";

export default function PartnerReviewQueue() {
  const role = useRequirePartnerRole();
  const guide = useGuidance(["review.queue.page_title"]);
  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;
  const me = role.identity;
  return (
    <PartnerShell title={guidanceBody(guide, "review.queue.page_title", "Review queue")} tier={me.tier} subRole={me.subRole} partnerName={me.identity.name}>
      <ReviewQueueList
        listUrl="/api/partner/me/review-queue"
        resolveBase="/api/partner/me/review-queue"
        canResolve={(item) => item.ownerParty === "partner"}
        testIdPrefix="partner-review-queue"
      />
    </PartnerShell>
  );
}
