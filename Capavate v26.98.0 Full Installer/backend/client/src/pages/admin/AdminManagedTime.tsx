/**
 * MSPV Wave 1 · G5 · W1-16 · /admin/managed-time
 *
 * The time recorded across managed vehicles, one summary per vehicle with the
 * same arithmetic as the partner panel. Every sentence comes from a guidance
 * record.
 */
import { useQuery } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { guidanceBody, useGuidance } from "@/lib/guidance";
import { ManagedErrorText, managedJson } from "@/components/partner/managed/managedApi";
import { TimeSummaryBlock, type TimeSummaryView } from "@/components/partner/managed/OperationsPanel";

interface TimeReport { ok: boolean; vehicles: Array<{ spvId: string; vehicleName: string | null; summary: TimeSummaryView }> }

export default function AdminManagedTime() {
  const view = useQuery<TimeReport>({ queryKey: ["/api/admin/managed-time"], queryFn: () => managedJson<TimeReport>("GET", "/api/admin/managed-time") });
  const guide = useGuidance(["time.admin.what"]);
  return (
    <>
      <PageHeader title="Managed time" description={guidanceBody(guide, "time.admin.what")} />
      <PageBody>
        <div className="space-y-4" data-testid="admin-managed-time">
          {view.isError ? <ManagedErrorText error={view.error} /> : null}
          {(view.data?.vehicles ?? []).map((v) => (
            <Card key={v.spvId} className="p-3" data-testid={`admin-time-${v.spvId}`}>
              <p className="mb-1 text-sm font-semibold">{v.vehicleName ?? v.spvId}</p>
              <TimeSummaryBlock summary={v.summary} />
            </Card>
          ))}
        </div>
      </PageBody>
    </>
  );
}
