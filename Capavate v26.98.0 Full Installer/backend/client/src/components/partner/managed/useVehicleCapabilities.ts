/**
 * MSPV Wave 2 · G3 · W2-12 · what the acting firm may do on one vehicle.
 *
 * Reads GET /api/partner/me/spv/:spvId/capabilities once and answers `can(capability)`. The answer is false while
 * the read loads and when it fails, so a control is never shown on a guess. The server stays the authority: this
 * only hides controls the server would refuse.
 */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

export interface VehicleCapabilityView {
  role: "sponsor" | "administrator";
  appointmentId: string | null;
  capabilities: string[];
  sponsorOnly: string[];
}

export function useVehicleCapabilities(spvId: string) {
  const q = useQuery<VehicleCapabilityView>({
    queryKey: ["/api/partner/me/spv", spvId, "capabilities"],
    queryFn: async () => (await apiRequest("GET", `/api/partner/me/spv/${encodeURIComponent(spvId)}/capabilities`)).json(),
    enabled: spvId.length > 0,
    staleTime: 30_000,
  });
  const held = Array.isArray(q.data?.capabilities) ? q.data.capabilities : null;
  return {
    view: held ? (q.data as VehicleCapabilityView) : null,
    loading: q.isPending,
    can: (capability: string): boolean => held !== null && held.includes(capability),
  };
}
