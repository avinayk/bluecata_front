/**
 * MSPV Wave 1 · G5 · W1-18 · the partner learning path "Your first managed
 * vehicle". The wording comes from guidance records.
 */
import { PartnerShell } from "@/components/partner/PartnerShell";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { guidanceBody, useGuidance } from "@/lib/guidance";
import LearningPathView from "@/components/partner/managed/LearningPathView";

export default function PartnerLearningFirstVehicle() {
  const role = useRequirePartnerRole();
  const guide = useGuidance(["learning.first_managed_vehicle.title"]);
  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;
  const me = role.identity;
  return (
    <PartnerShell title={guidanceBody(guide, "learning.first_managed_vehicle.title", "Your first managed vehicle")} tier={me.tier} subRole={me.subRole} partnerName={me.identity.name} status={me.status ?? null}>
      <LearningPathView pathKey="first_managed_vehicle" apiBase="/api/partner/me/learning" />
    </PartnerShell>
  );
}
