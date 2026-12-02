/**
 * IP2771 · B1' — the investor updates ONE company sent to this viewer, inside
 * the company page's Reports tab. Same endpoint and audience rule as
 * /investor/reports, filtered by companyId on the server.
 */
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { FileText } from "lucide-react";
import { templateLabel, formatSentAt, type InvestorReportSummary } from "@/pages/investor/Reports";

export default function CompanyReportsPanel({ companyId }: { companyId: string }) {
  const q = useQuery<{ ok: boolean; reports: InvestorReportSummary[] }>({
    queryKey: ["/api/investor/reports", { companyId }],
    queryFn: async () => {
      const r = await fetch(`/api/investor/reports?companyId=${encodeURIComponent(companyId)}`, { credentials: "include" });
      if (!r.ok) throw new Error(`http_${r.status}`);
      return r.json();
    },
  });
  if (q.isLoading) return <Skeleton className="h-20 w-full" data-testid="company-reports-loading" />;
  if (q.isError) {
    return (
      <Card className="border-destructive/40" data-testid="company-reports-error">
        <CardContent className="p-5 text-sm">Reports are unavailable right now. Please try again shortly.</CardContent>
      </Card>
    );
  }
  const reports = q.data?.reports ?? [];
  if (reports.length === 0) {
    return (
      <Card data-testid="company-reports-empty">
        <CardContent className="p-8 text-center">
          <FileText className="h-8 w-8 mx-auto text-muted-foreground mb-3" aria-hidden />
          <p className="font-medium">No investor updates from this company yet</p>
          <p className="text-sm text-muted-foreground mt-1">When the founders send one to you, it appears here.</p>
        </CardContent>
      </Card>
    );
  }
  return (
    <div className="space-y-3">
      {reports.map((r) => (
        <Link key={r.id} href={`/investor/reports/${r.id}`}>
          <a className="block" data-testid={`company-report-${r.id}`}>
            <Card className="hover:bg-muted/40 transition-colors">
              <CardContent className="p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-medium truncate">{r.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{r.period}{r.sentAt ? ` · sent ${formatSentAt(r.sentAt)}` : ""}</p>
                </div>
                <Badge variant="secondary">{templateLabel(r.template)}</Badge>
              </CardContent>
            </Card>
          </a>
        </Link>
      ))}
    </div>
  );
}
