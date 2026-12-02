/**
 * IP2771 · B1' — one investor update at /investor/reports/:id (the link every
 * report notification has carried since v23). Server-side projection: no
 * recipient list, no other investor's receipts; comment authors are rendered
 * per viewer by the privacy resolver. Opening the page records this viewer's
 * read receipt (the server does it on GET; a receipt failure is declared, not
 * hidden).
 */
import { useState } from "react";
import { Link, useParams } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, MessageSquare } from "lucide-react";
import { PageBody, PageHeader } from "@/components/AppShell";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { templateLabel, formatSentAt } from "./Reports";

/* IP2772 · E — `category` / `followUp` appear only on the author's own categorised asks responses (other investors never see them). */
type AskCategory = "intro" | "hire" | "customer" | "other";
interface ReportComment { id: string; ts: string; authorLabel: string; isOwn: boolean; isFounder?: boolean; text: string; category?: AskCategory; followUp?: { status: "acknowledged" | "done"; at: string } | { status: "unavailable"; at: null } | null }
const ASK_CATEGORY_LABEL: Record<AskCategory, string> = { intro: "I can make an intro", hire: "I can help with a hire", customer: "I can bring a customer", other: "Other help" };
interface ReportSectionView { id: string; kind: string; title: string; body: string; comments: ReportComment[] }
interface ReportDetailView {
  id: string;
  companyId: string;
  companyName: string | null;
  template: string;
  title: string;
  period: string;
  sentAt?: string;
  metricsSnapshot?: Record<string, unknown>;
  sections: ReportSectionView[];
}

const ACRONYMS = new Set(["arr", "mrr", "nrr", "cac", "ltv", "kpi", "ebitda", "gmv", "arpu", "nps", "yoy", "qoq", "mom"]);
function metricLabel(k: string): string {
  return k
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((w, i) => {
      const lw = w.toLowerCase();
      if (ACRONYMS.has(lw)) return lw.toUpperCase();
      if (lw === "pct" || lw === "percent") return "%";
      return i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : lw;
    })
    .join(" ");
}
function metricValue(v: unknown): string {
  if (typeof v === "number") return Number.isInteger(v) ? v.toLocaleString() : v.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (typeof v === "string") return v;
  if (v === null || v === undefined) return "—";
  return JSON.stringify(v);
}

export default function InvestorReportDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const qc = useQueryClient();
  const { toast } = useToast();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [categories, setCategories] = useState<Record<string, AskCategory | null>>({});

  const detailQ = useQuery<{ ok: boolean; report: ReportDetailView; receiptRecorded: boolean }>({
    queryKey: ["/api/investor/reports", id],
    queryFn: async () => {
      const r = await fetch(`/api/investor/reports/${encodeURIComponent(id)}`, { credentials: "include" });
      if (r.status === 404) throw new Error("not_found");
      if (!r.ok) throw new Error(`http_${r.status}`);
      return r.json();
    },
    retry: false,
  });

  const commentMut = useMutation({
    mutationFn: async (vars: { sectionId: string; text: string; category?: AskCategory }) => {
      const r = await apiRequest("POST", `/api/investor/reports/${encodeURIComponent(id)}/comments`, vars);
      return r.json();
    },
    onSuccess: (_d, vars) => {
      setDrafts((d) => ({ ...d, [vars.sectionId]: "" }));
      setCategories((c) => ({ ...c, [vars.sectionId]: null }));
      qc.invalidateQueries({ queryKey: ["/api/investor/reports", id] });
      qc.invalidateQueries({ queryKey: ["/api/investor/reports"] });
      toast({ title: "Comment added" });
    },
    onError: (err: unknown) => {
      const status = (err as { status?: number })?.status;
      toast({
        title: status === 423 ? "Add your name before commenting" : "Could not add comment",
        variant: "destructive",
      });
    },
  });

  const notFound = detailQ.isError && (detailQ.error as Error)?.message === "not_found";
  const r = detailQ.data?.report;

  return (
    <>
      <PageHeader
        title={r?.title ?? "Investor update"}
        description={r ? `${r.companyName ?? "Company"} · ${r.period}${r.sentAt ? ` · sent ${formatSentAt(r.sentAt)}` : ""}` : undefined}
        actions={
          <Link href="/investor/reports">
            <a>
              <Button variant="outline" size="sm" data-testid="button-back-reports">
                <ArrowLeft className="h-4 w-4 mr-1" aria-hidden /> All reports
              </Button>
            </a>
          </Link>
        }
      />
      <PageBody>
        {detailQ.isLoading && (
          <div className="space-y-3" data-testid="report-loading">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        )}
        {notFound && (
          <Card data-testid="report-not-found">
            <CardContent className="p-8 text-center">
              <p className="font-medium">This update is not available to you</p>
              <p className="text-sm text-muted-foreground mt-1">
                It may have been sent to a different account, or your position on this register has changed.
              </p>
            </CardContent>
          </Card>
        )}
        {detailQ.isError && !notFound && (
          <Card className="border-destructive/40" data-testid="report-error">
            <CardContent className="p-5 text-sm">This update could not be loaded right now. Please try again shortly.</CardContent>
          </Card>
        )}
        {r && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="secondary">{templateLabel(r.template)}</Badge>
              {detailQ.data && !detailQ.data.receiptRecorded && (
                <Badge variant="outline" data-testid="receipt-not-recorded">Read receipt not recorded</Badge>
              )}
            </div>

            {r.metricsSnapshot && Object.keys(r.metricsSnapshot).length > 0 && (
              <Card data-testid="report-metrics">
                <CardHeader className="pb-2"><CardTitle className="text-sm">Metrics at time of sending</CardTitle></CardHeader>
                <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {Object.entries(r.metricsSnapshot).map(([k, v]) => (
                    <div key={k}>
                      <p className="text-xs text-muted-foreground">{metricLabel(k)}</p>
                      <p className="text-sm font-medium tabular-nums">{metricValue(v)}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {r.sections.map((s) => (
              <Card key={s.id} data-testid={`report-section-${s.id}`}>
                <CardHeader className="pb-2"><CardTitle className="text-base">{s.title}</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm whitespace-pre-wrap">{s.body}</p>
                  <div className="border-t pt-3 space-y-3">
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden /> {s.comments.length} comment{s.comments.length === 1 ? "" : "s"}
                    </p>
                    {s.comments.map((c) => (
                      <div key={c.id} className="text-sm" data-testid={`comment-${c.id}`}>
                        <span className="font-medium">{c.authorLabel}</span>
                        {c.isFounder && <Badge variant="outline" className="ml-2 text-[10px]">Founder</Badge>}
                        <span className="text-xs text-muted-foreground ml-2">{formatSentAt(c.ts)}</span>
                        {c.category && <Badge variant="secondary" className="ml-2 text-[10px]" data-testid={`comment-category-${c.id}`}>{ASK_CATEGORY_LABEL[c.category]} · private to the company</Badge>}
                        <p className="mt-0.5 whitespace-pre-wrap">{c.text}</p>
                        {c.category && (
                          <p className="text-xs text-muted-foreground" data-testid={`comment-followup-${c.id}`}>
                            {c.followUp ? (c.followUp.status === "unavailable" ? "Follow-up status unavailable right now" : c.followUp.status === "done" ? `Marked done by the company on ${formatSentAt(c.followUp.at)}` : `Acknowledged by the company on ${formatSentAt(c.followUp.at)}`) : "Waiting for the company"}
                          </p>
                        )}
                      </div>
                    ))}
                    {/* IP2772 · E — on an Asks section a response can carry a category; it is then shown to the company and you only */}
                    {s.kind === "asks" && (
                      <div className="flex flex-wrap gap-2" data-testid={`ask-categories-${s.id}`}>
                        {(Object.keys(ASK_CATEGORY_LABEL) as AskCategory[]).map((k) => (
                          <Button key={k} type="button" size="sm" variant={categories[s.id] === k ? "default" : "outline"}
                            onClick={() => setCategories((c) => ({ ...c, [s.id]: c[s.id] === k ? null : k }))} data-testid={`ask-category-${s.id}-${k}`}>
                            {ASK_CATEGORY_LABEL[k]}
                          </Button>
                        ))}
                        {categories[s.id] && <span className="text-xs text-muted-foreground self-center">This response will be visible to the company and you only.</span>}
                      </div>
                    )}
                    <div className="space-y-2">
                      <Textarea
                        value={drafts[s.id] ?? ""}
                        onChange={(e) => setDrafts((d) => ({ ...d, [s.id]: e.target.value }))}
                        placeholder="Ask a question or leave a comment for the founder"
                        rows={2}
                        maxLength={1000}
                        aria-label={`Comment on ${s.title}`}
                        data-testid={`comment-input-${s.id}`}
                      />
                      <Button
                        size="sm"
                        disabled={commentMut.isPending || !(drafts[s.id] ?? "").trim() || (drafts[s.id] ?? "").length > 1000}
                        onClick={() => commentMut.mutate({ sectionId: s.id, text: (drafts[s.id] ?? "").trim(), ...(s.kind === "asks" && categories[s.id] ? { category: categories[s.id]! } : {}) })}
                        data-testid={`comment-submit-${s.id}`}
                      >
                        Post comment
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </PageBody>
    </>
  );
}
