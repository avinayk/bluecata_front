/**
 * IP2771 · B1' — Investor Reports (reader side) at /investor/reports.
 *
 * Founders have sent investor updates since v23 (founder/Reports.tsx →
 * /api/founder/reports2); every send notified the investor with a link to
 * /investor/reports/:id — a page that did not exist. This page and
 * ReportDetail.tsx make the link resolve. Data comes from
 * GET /api/investor/reports (audience predicate: recipient under any identity
 * alias ∧ current holder), projected safely by the server (no recipient list,
 * no other investor's receipts).
 */
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { FileText, Search, MessageSquare } from "lucide-react";
import { PageBody, PageHeader } from "@/components/AppShell";

export interface InvestorReportSummary {
  id: string;
  companyId: string;
  companyName: string | null;
  template: string;
  title: string;
  period: string;
  sentAt?: string;
  sectionCount: number;
  commentCount: number;
}

const TEMPLATE_LABEL: Record<string, string> = {
  monthly_kpi: "Monthly KPIs",
  quarterly_update: "Quarterly update",
  annual: "Annual",
  round_close: "Round close",
  adhoc: "Update",
};

export function templateLabel(t: string): string {
  return TEMPLATE_LABEL[t] ?? "Update";
}

export function formatSentAt(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export default function InvestorReportsPage() {
  const [q, setQ] = useState("");
  const reportsQ = useQuery<{ ok: boolean; reports: InvestorReportSummary[] }>({
    queryKey: ["/api/investor/reports"],
  });
  const reports = reportsQ.data?.reports ?? [];
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return reports;
    return reports.filter(
      (r) =>
        r.title.toLowerCase().includes(needle) ||
        (r.companyName ?? "").toLowerCase().includes(needle) ||
        r.period.toLowerCase().includes(needle),
    );
  }, [q, reports]);

  return (
    <>
      <PageHeader
        title="Reports"
        description="Investor updates sent to you by the companies on your registers."
      />
      <PageBody>
        <div className="relative max-w-md" data-testid="reports-search">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by company, title or period"
            className="pl-9"
            aria-label="Search reports"
          />
        </div>

        {reportsQ.isLoading && (
          <div className="space-y-3 mt-4" data-testid="reports-loading">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        )}

        {reportsQ.isError && (
          <Card className="mt-4 border-destructive/40" data-testid="reports-error">
            <CardContent className="p-5 text-sm">
              Reports are unavailable right now. Nothing has been hidden; please try again shortly.
            </CardContent>
          </Card>
        )}

        {!reportsQ.isLoading && !reportsQ.isError && filtered.length === 0 && (
          <Card className="mt-4" data-testid="reports-empty">
            <CardContent className="p-8 text-center">
              <FileText className="h-8 w-8 mx-auto text-muted-foreground mb-3" aria-hidden />
              <p className="font-medium">No investor updates yet</p>
              <p className="text-sm text-muted-foreground mt-1">
                {reports.length === 0
                  ? "When a company you hold a position in sends an update, it appears here and you are notified."
                  : "No update matches your search."}
              </p>
            </CardContent>
          </Card>
        )}

        <div className="space-y-3 mt-4">
          {filtered.map((r) => (
            <Link key={r.id} href={`/investor/reports/${r.id}`}>
              <a className="block" data-testid={`report-row-${r.id}`}>
                <Card className="hover:bg-muted/40 transition-colors">
                  <CardContent className="p-5 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium truncate">{r.companyName ?? "Company"}</span>
                        <Badge variant="secondary">{templateLabel(r.template)}</Badge>
                      </div>
                      <p className="text-sm mt-1 truncate">{r.title}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {r.period}
                        {r.sentAt ? ` · sent ${formatSentAt(r.sentAt)}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground shrink-0" aria-label={`${r.commentCount} comments`}>
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden />
                      {r.commentCount}
                    </div>
                  </CardContent>
                </Card>
              </a>
            </Link>
          ))}
        </div>
      </PageBody>
    </>
  );
}
