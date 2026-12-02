/**
 * MSPV Wave 3 · G3 · W3-06 · the founder's control over which vehicles may show the company to their investors.
 *
 * Mounted beside the consent request card on the round page (the round page's owner wires it):
 *   import { VehicleDisclosureControl } from "@/components/founder/VehicleDisclosureControl";
 *   <VehicleDisclosureControl companyId={round.data.companyId} />
 *
 * Reads GET /api/founder/companies/:companyId/vehicle-disclosure and gives or withdraws permission with POST on the same path.
 * The wording the founder agrees to is the guidance record `holding.look_through.founder_wording`; the server records which
 * version of that wording was current, never a version the browser names. Every sentence is a guidance record.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AccessLock } from "@/components/founder/AccessLock"; /* API W3 B: the lock block of the read-only mode */
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import { describeFailure } from "@/lib/failureMessage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RefusalNote } from "@/components/vote/RefusalNote";

type Scope = "names_only" | "names_and_marks";
interface PermissionView { status: "active" | "revoked"; scope: Scope }
export interface DisclosureVehicles { ok: true; vehicles: Array<{ spvId: string; spvName: string; permission: PermissionView | null }> }

const WORDS = [
  "holding.look_through.ui.status.active", "holding.look_through.ui.status.revoked", "holding.look_through.ui.status.none",
  "holding.look_through.ui.scope.names_only", "holding.look_through.ui.scope.names_and_marks",
];

export function VehicleDisclosureControl({ companyId, accessLocked = false }: { companyId: string; accessLocked?: boolean }) {
  const qc = useQueryClient();
  const base = `/api/founder/companies/${encodeURIComponent(companyId)}`;
  const list = useQuery<DisclosureVehicles>({ queryKey: [base, "vehicle-disclosure"], queryFn: async () => (await apiRequest("GET", `${base}/vehicle-disclosure`)).json() });
  const words = useGuidance(WORDS, { audience: "founder" });
  const send = useMutation({
    mutationFn: async (body: { spvId: string; status: "active" | "revoked"; scope: Scope }) => (await apiRequest("POST", `${base}/vehicle-disclosure`, body)).json(),
    onSuccess: () => qc.invalidateQueries({ queryKey: [base, "vehicle-disclosure"] }),
  });
  return (
    <Card data-testid="vehicle-disclosure-control">
      <CardHeader><CardTitle className="text-base"><GuidanceText k="holding.look_through.ui.founder_heading" audience="founder" /></CardTitle></CardHeader>
      <CardContent>
        {accessLocked && <AccessLock companyId={companyId} surface="round-vehicle-disclosure" variant="inline" />}
        <p className="text-xs text-muted-foreground" data-testid="vehicle-disclosure-wording"><GuidanceText k="holding.look_through.founder_wording" audience="founder" /></p>
        {list.isError ? <p role="alert" className="text-sm mt-2" data-testid="vehicle-disclosure-error">{describeFailure(list.error, "read")}</p>
          : list.isSuccess && list.data.vehicles.length === 0 ? <p className="text-sm mt-2" data-testid="vehicle-disclosure-empty"><GuidanceText k="holding.look_through.ui.founder_empty" audience="founder" /></p>
          : (list.data?.vehicles ?? []).map((v) => {
            const p = v.permission;
            const active = p?.status === "active";
            return (
              <div key={v.spvId} className="border rounded p-3 mt-2" data-testid={`vehicle-disclosure-${v.spvId}`}>
                <div className="text-sm font-medium">{v.spvName}</div>
                <p className="text-xs mt-1" data-testid="vehicle-disclosure-status">
                  <GuidanceText
                    k="holding.look_through.ui.founder_status"
                    audience="founder"
                    vars={{
                      status: guidanceBody(words, `holding.look_through.ui.status.${p ? p.status : "none"}`),
                      scope: p ? `, ${guidanceBody(words, `holding.look_through.ui.scope.${p.scope}`)}` : "",
                    }}
                  />
                </p>
                <div className="flex gap-2 flex-wrap mt-2">
                  <Button variant="outline" disabled={send.isPending || accessLocked} onClick={() => send.mutate({ spvId: v.spvId, status: "active", scope: "names_only" })} data-testid="vehicle-disclosure-grant-names"><GuidanceText k="holding.look_through.ui.grant_names_only" audience="founder" /></Button>
                  <Button variant="outline" disabled={send.isPending || accessLocked} onClick={() => send.mutate({ spvId: v.spvId, status: "active", scope: "names_and_marks" })} data-testid="vehicle-disclosure-grant-marks"><GuidanceText k="holding.look_through.ui.grant_names_and_marks" audience="founder" /></Button>
                  {active ? <Button variant="outline" disabled={send.isPending || accessLocked} onClick={() => send.mutate({ spvId: v.spvId, status: "revoked", scope: p!.scope })} data-testid="vehicle-disclosure-revoke"><GuidanceText k="holding.look_through.ui.revoke" audience="founder" /></Button> : null}
                </div>
              </div>
            );
          })}
        <RefusalNote error={send.error} audience="founder" testid="vehicle-disclosure-refusal" />
      </CardContent>
    </Card>
  );
}

export default VehicleDisclosureControl;
