/**
 * MSPV Wave 2 · G3 · W2-12 · the incoming appointments page: offers other sponsors have made to this firm.
 * Route line (placed by the lead): /collective/partner/incoming-appointments.
 */
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { PartnerShell } from "@/components/partner/PartnerShell";
import IncomingAppointmentsPanel from "@/components/partner/managed/IncomingAppointmentsPanel";

export default function IncomingAppointments() {
  const role = useRequirePartnerRole();
  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;
  const me = role.identity;
  return (
    <PartnerShell title="Incoming appointments" tier={me.tier} subRole={me.subRole} partnerName={me.identity.name}>
      <IncomingAppointmentsPanel />
    </PartnerShell>
  );
}
