/**
 * MSPV Wave 2 · G3 · W2-12 · the vehicles this firm administers for another sponsor, shown on the partner vehicles
 * page. It renders nothing when the firm administers no vehicle. The list comes from the accepted appointments the
 * server resolves, and each row links to the vehicle, where the shell shows only what the scope allows.
 */
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Card } from "@/components/ui/card";
import { GuidanceBlock, managedJson } from "./managedApi";

interface AdministeredVehicle {
  spvId: string;
  vehicleName: string | null;
  sponsorPartnerId: string;
  sponsorPartnerName: string | null;
  capabilities: string[];
}

export default function AdministeredVehiclesSection() {
  const q = useQuery<{ vehicles: AdministeredVehicle[] }>({
    queryKey: ["/api/partner/me/administered-vehicles"],
    queryFn: () => managedJson("GET", "/api/partner/me/administered-vehicles"),
    retry: false,
  });
  const vehicles = q.data?.vehicles ?? [];
  if (vehicles.length === 0) return null;
  return (
    <section className="mt-6 space-y-2" data-testid="administered-vehicles">
      <h2 className="text-base font-semibold">Administered vehicles</h2>
      <GuidanceBlock k="managed.administrator.administered.what" />
      {vehicles.map((v) => (
        <Card key={v.spvId} className="p-3" data-testid={`administered-vehicle-${v.spvId}`}>
          <Link href={`/collective/partner/spvs/${v.spvId}`} className="block">
            <div className="font-medium">{v.vehicleName ?? v.spvId}</div>
            <div className="text-xs">{v.sponsorPartnerName ?? v.sponsorPartnerId}</div>
            <div className="text-xs">{v.capabilities.map((c) => c.replace(/_/g, " ")).join(", ")}</div>
          </Link>
        </Card>
      ))}
    </section>
  );
}
