/**
 * What happened to each investor e-mail about this round (RL2780 W-E).
 * Founder-only. "Sent" means the mail service accepted the message — delivery to an inbox is never promised.
 * No amounts appear here or in the e-mails themselves.
 */
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Outcome = {
  invitationId: string;
  event: string;
  eventLabel: string;
  state: "queued" | "sent" | "failed" | "opted_out" | "not_queued";
  detail: string;
  investorEmail: string | null;
};

const STATE_LABEL: Record<Outcome["state"], string> = {
  queued: "Queued",
  sent: "Sent",
  failed: "Not sent",
  opted_out: "Opted out",
  not_queued: "Not queued",
};

export function LifecycleEmailOutcomes({ roundId }: { roundId: string }) {
  const q = useQuery<{ ok: boolean; outcomes: Outcome[]; note?: string; notes?: string[] }>({
    queryKey: [`/api/founder/rounds/${roundId}/lifecycle-emails`],
    enabled: !!roundId,
  });
  const rows = q.data?.outcomes ?? [];
  if (q.isLoading) return null;
  if (q.isError) {
    return (
      <Card className="mt-4" data-testid="card-lifecycle-emails-error">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Investor e-mails about this round</CardTitle>
          <p className="text-sm text-destructive" role="alert" data-testid="text-lifecycle-emails-error">
            We could not load the e-mail status right now. Nothing has been changed. Please try again shortly.
          </p>
        </CardHeader>
      </Card>
    );
  }
  if (rows.length === 0 && !(q.data?.notes?.length)) return null;
  return (
    <Card className="mt-4" data-testid="card-lifecycle-emails">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Investor e-mails about this round</CardTitle>
        <p className="text-xs text-muted-foreground">{q.data?.note ?? "Sent means the mail service accepted the message."}</p>
        {(q.data?.notes ?? []).map((n) => (
          <p key={n} className="text-xs text-muted-foreground" data-testid="text-lifecycle-emails-note">{n}</p>
        ))}
      </CardHeader>
      <CardContent className="px-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="table-lifecycle-emails">
            <thead>
              <tr className="text-xs uppercase text-muted-foreground border-b border-border">
                <th className="text-left font-medium px-6 py-2">Investor</th>
                <th className="text-left font-medium px-3 py-2">E-mail</th>
                <th className="text-left font-medium px-3 py-2">Status</th>
                <th className="text-left font-medium px-6 py-2">Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.invitationId}:${r.event}`} className="border-b border-border/60" data-testid={`row-lifecycle-${r.event}-${r.invitationId}`}>
                  <td className="px-6 py-2">{r.investorEmail ?? "—"}</td>
                  <td className="px-3 py-2">{r.eventLabel}</td>
                  <td className="px-3 py-2"><Badge variant="outline" data-testid={`state-lifecycle-${r.state}`}>{STATE_LABEL[r.state]}</Badge></td>
                  <td className="px-6 py-2 text-muted-foreground">{r.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
