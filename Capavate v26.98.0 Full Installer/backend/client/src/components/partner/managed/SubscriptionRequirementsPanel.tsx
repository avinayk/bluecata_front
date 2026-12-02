import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText } from "@/lib/guidance";
import { RequirementItems } from "@/components/investor/ManagedSubscriptionChecklist";

export function SubscriptionRequirementsPanel({ spvId, subscriptionId }: { spvId: string; subscriptionId: string }) {
  const path = `/api/partner/me/spv/${encodeURIComponent(spvId)}/subscriptions/${encodeURIComponent(subscriptionId)}/requirements`;
  const query = useQuery({ queryKey: [path], queryFn: async () => (await apiRequest("GET", path)).json() });
  if (!query.data?.managed) return null;
  return <section className="mt-3 space-y-2" data-testid="partner-subscription-requirements">
    <h3><GuidanceText k="requirements.partner.title" /></h3>
    {query.data.unavailable ? <p><GuidanceText k={query.data.guidanceKey} /></p> : <>
      {query.data.snapshot && <dl>
        <dt><GuidanceText k="requirements.partner.snapshot" /></dt><dd>{query.data.snapshot.id}</dd>
        <dt><GuidanceText k="requirements.partner.evaluated" /></dt><dd>{query.data.snapshot.evaluated_at}</dd>
      </dl>}
      <RequirementItems items={query.data.evaluation.items} />
    </>}
  </section>;
}
