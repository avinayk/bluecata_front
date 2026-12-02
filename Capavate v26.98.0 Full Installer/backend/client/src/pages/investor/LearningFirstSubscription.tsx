/**
 * MSPV Wave 1 · G5 · W1-18 · the investor learning path "Your first vehicle
 * subscription". The wording comes from guidance records.
 */
import { PageBody, PageHeader } from "@/components/AppShell";
import { guidanceBody, useGuidance } from "@/lib/guidance";
import LearningPathView from "@/components/partner/managed/LearningPathView";

export default function LearningFirstSubscription() {
  const guide = useGuidance(["learning.first_vehicle_subscription.title"]);
  return (
    <>
      <PageHeader title={guidanceBody(guide, "learning.first_vehicle_subscription.title", "Your first vehicle subscription")} />
      <PageBody data-testid="page-learning-first-vehicle-subscription">
        <LearningPathView pathKey="first_vehicle_subscription" apiBase="/api/investor/me/learning" />
      </PageBody>
    </>
  );
}
