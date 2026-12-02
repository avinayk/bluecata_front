/**
 * MSPV Wave 1 · G5 · W1-14 · the "paid outside the platform" section of the
 * partner billing page: the managed fee charges that an administrator recorded
 * as settled or waived, with the reference entered. It is a record only and
 * holds no payment control.
 */
import { useQuery } from "@tanstack/react-query";
import { GuidanceText } from "@/lib/guidance";
import { GuidanceBlock, GuidanceTitle, ManagedErrorText, managedJson, money } from "./managedApi";

interface PaidOutside {
  ok: boolean;
  settlements: Array<{
    id: string; spv_id: string; vehicle_name: string; trigger_kind: string; amount_minor: number; currency: string;
    outcome: string; settled_amount_minor: number; external_reference: string; settled_at: string;
  }>;
}

export default function PaidOutsideSection() {
  const view = useQuery<PaidOutside>({ queryKey: ["/api/partner/me/managed-fees/paid-outside"], queryFn: () => managedJson<PaidOutside>("GET", "/api/partner/me/managed-fees/paid-outside") });
  if (view.isPending) return null;
  if (view.isError || !view.data) return <ManagedErrorText error={view.error ?? new Error("paid outside unavailable")} />;
  const rows = view.data.settlements;
  return (
    <section className="space-y-2" data-testid="paid-outside-section">
      <GuidanceBlock k="managed_fees.paid_outside.what" />
      {rows.length === 0 ? <p className="text-sm"><GuidanceText k="managed_fees.paid_outside.none" /></p> : (
        <table className="w-full text-sm" data-testid="paid-outside-table">
          <thead><tr className="text-left text-xs"><th className="pr-2">Vehicle</th><th className="pr-2">Event</th><th className="pr-2">Amount</th><th className="pr-2">Outcome</th><th className="pr-2">Reference</th><th>Recorded</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t" data-testid={`paid-outside-${r.id}`}>
                <td className="pr-2">{r.vehicle_name}</td>
                <td className="pr-2"><GuidanceTitle k={`managed_fees.event.${r.trigger_kind}`} /></td>
                <td className="pr-2">{money(r.settled_amount_minor, r.currency)}</td>
                <td className="pr-2"><GuidanceTitle k={`managed_fees.status.${r.outcome === "waived" ? "waived" : "settled_offline"}`} /></td>
                <td className="pr-2">{r.external_reference}</td>
                <td>{r.settled_at.slice(0, 10)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
