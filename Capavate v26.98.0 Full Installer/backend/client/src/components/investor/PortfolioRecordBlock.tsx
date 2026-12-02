/**
 * IP2772 · B + D — "Record" block on the Portfolio page.
 *
 *   B · Record requests: for the selected company, the holder's open/answered
 *       request for the facts that are not on record (sector, stage, instrument
 *       of the latest contributing round). Flags offered are the server's
 *       `requestableFlags` ∩ the position's CURRENT unknowns (the server
 *       re-derives both; the client never invents a flag). Explained flags are
 *       listed as read-only reasons. Reads/writes
 *       GET/POST /api/investor/record-requests/:companyId.
 *   D · Statement: "Download statement" with a year picker fed by
 *       GET /api/investor/statement/years (years with committed positions) and
 *       an all-time option; the PDF is GET /api/investor/statement.pdf?year=.
 *
 * Rendered as the LAST sibling of the Portfolio PageBody (the silent-drop guard
 * reads positional paths; appending is the safe shape). Nothing here changes a
 * position: a request is a note to the company, the statement is a read.
 */
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileText, ClipboardList } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { PORTFOLIO_UNKNOWN_COPY, type PortfolioUnknown } from "@/lib/investor/portfolioPositions";

type Flag = PortfolioUnknown;
interface RecordRequest {
  id: string; companyId: string; roundId: string | null; flags: Flag[]; note: string | null; createdAt: string;
  status: "open" | "seen" | "answered" | "resolved"; flagsRemaining: Flag[]; resolvedAt: string | null; resolvedBasis: string | null; answeredAt: string | null;
  positionUnavailable: boolean; sourceUnavailable: boolean;
  replies: Array<{ id: string; body: string; createdAt: string; founderName: string }>;
}
interface RecordResponse { ok: boolean; request: RecordRequest | null; requestableFlags: Flag[]; explainedFlags: Flag[] }
interface PositionLike { companyId: string; unknown?: Flag[] }

const FLAG_LABEL: Partial<Record<Flag, string>> = {
  SECTOR_NOT_ON_RECORD: "Sector",
  STAGE_NOT_ON_RECORD: "Stage",
  INSTRUMENT_NOT_ON_RECORD: "Instrument of the latest round",
};
const STATUS_COPY: Record<RecordRequest["status"], string> = {
  open: "Sent to the company",
  seen: "Seen by the company",
  answered: "The company replied",
  resolved: "Resolved — the record now carries these facts",
};

export default function PortfolioRecordBlock({ companyId }: { companyId: string | null }) {
  return (
    <div className="mt-6 grid gap-4 md:grid-cols-2" data-testid="portfolio-record-block">
      {companyId ? <RecordRequestCard companyId={companyId} /> : <div />}
      <StatementCard />
    </div>
  );
}

function RecordRequestCard({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const key = [`/api/investor/record-requests/${companyId}`];
  const q = useQuery<RecordResponse>({ queryKey: key, retry: false });
  /* The position's current unknowns come from the same strict projection the Portfolio uses. */
  const positions = useQuery<PositionLike[]>({ queryKey: ["/api/investor/portfolio2"], staleTime: 30_000 });
  const unknowns = useMemo(() => positions.data?.find((p) => p.companyId === companyId)?.unknown ?? [], [positions.data, companyId]);
  const [picked, setPicked] = useState<Flag[]>([]);
  const [note, setNote] = useState("");
  const offered = useMemo(() => (q.data?.requestableFlags ?? []).filter((f) => unknowns.includes(f)), [q.data, unknowns]);
  const explained = useMemo(() => (q.data?.explainedFlags ?? []).filter((f) => unknowns.includes(f)), [q.data, unknowns]);
  const send = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", `/api/investor/record-requests/${companyId}`, { flags: picked, note: note.trim() || undefined });
      return r.json() as Promise<{ ok: boolean; request: RecordRequest }>;
    },
    onSuccess: () => { setPicked([]); setNote(""); qc.invalidateQueries({ queryKey: key }); toast({ title: "Record request sent to the company" }); },
    onError: (err: unknown) => {
      const code = err instanceof ApiError ? String(err.code ?? (err.payload as { error?: string } | undefined)?.error ?? "") : "";
      toast({ title: code === "REQUEST_ALREADY_OPEN" ? "A request is already open" : code === "NOTE_LINKS_NOT_ALLOWED" ? "Links are not allowed in the note" : "Could not send the request", variant: "destructive" });
    },
  });
  if (q.isError) {
    const status = q.error instanceof ApiError ? q.error.status : 0;
    if (status === 404) return null; // not a holder of this company (or a vehicle): no record surface
    return (
      <Card data-testid="card-record-request">
        <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><ClipboardList className="h-4 w-4 text-muted-foreground" aria-hidden />Record</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground" data-testid="record-request-unavailable">Record requests are unavailable right now. Nothing has been sent.</CardContent>
      </Card>
    );
  }
  const req = q.data?.request ?? null;
  const canAsk = !req || req.status === "resolved";
  return (
    <Card data-testid="card-record-request">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2"><ClipboardList className="h-4 w-4 text-muted-foreground" aria-hidden />Record</CardTitle>
      </CardHeader>
      <CardContent className="text-sm space-y-3">
        {q.isLoading && <p className="text-muted-foreground">Loading…</p>}
        {req && (
          <div className="rounded-md border p-3 space-y-2" data-testid="record-request-current">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">Request of {new Date(req.createdAt).toLocaleDateString()}</span>
              <Badge variant={req.status === "resolved" ? "default" : "secondary"} data-testid="record-request-status">{STATUS_COPY[req.status]}</Badge>
            </div>
            <ul className="text-xs text-muted-foreground space-y-0.5">
              {req.flags.map((f) => (
                <li key={f} data-testid={`record-request-flag-${f}`}>
                  {FLAG_LABEL[f] ?? f}{req.flagsRemaining.includes(f) ? " — still not on record" : " — now on record"}
                </li>
              ))}
            </ul>
            {req.note && <p className="text-xs">Your note: “{req.note}”</p>}
            {req.replies.map((r) => (
              <p key={r.id} className="text-xs border-l-2 pl-2" data-testid={`record-request-reply-${r.id}`}><span className="font-medium">{r.founderName}</span>: {r.body}</p>
            ))}
            {(req.positionUnavailable || req.sourceUnavailable) && <p className="text-xs text-muted-foreground">The current record could not be read just now; the status above is the last known.</p>}
          </div>
        )}
        {canAsk && offered.length > 0 && (
          <div className="space-y-2" data-testid="record-request-compose">
            <p className="text-xs text-muted-foreground">Ask the company to put these facts on record. This is a note to the company; it changes nothing on your position.</p>
            <div className="flex flex-wrap gap-2">
              {offered.map((f) => {
                const on = picked.includes(f);
                return (
                  <Button key={f} type="button" size="sm" variant={on ? "default" : "outline"} data-testid={`record-flag-${f}`}
                    onClick={() => setPicked(on ? picked.filter((x) => x !== f) : [...picked, f])}>
                    {FLAG_LABEL[f] ?? f}
                  </Button>
                );
              })}
            </div>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Optional note to the company (no links)" rows={2} data-testid="record-request-note" />
            <Button type="button" size="sm" disabled={picked.length === 0 || send.isPending} onClick={() => send.mutate()} data-testid="record-request-send">Send to the company</Button>
          </div>
        )}
        {canAsk && offered.length === 0 && !q.isLoading && (
          <p className="text-xs text-muted-foreground" data-testid="record-request-nothing">Every fact the company can put on record for this position is on record.</p>
        )}
        {explained.length > 0 && (
          <ul className="text-xs text-muted-foreground space-y-0.5" data-testid="record-explained">
            {explained.map((f) => <li key={f}>{PORTFOLIO_UNKNOWN_COPY[f]}</li>)}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function StatementCard() {
  const years = useQuery<{ ok: boolean; years: number[] }>({ queryKey: ["/api/investor/statement/years"], retry: false });
  const [year, setYear] = useState<string>("all");
  const href = year === "all" ? "/api/investor/statement.pdf" : `/api/investor/statement.pdf?year=${encodeURIComponent(year)}`;
  return (
    <Card data-testid="card-statement">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2"><FileText className="h-4 w-4 text-muted-foreground" aria-hidden />Statement</CardTitle>
      </CardHeader>
      <CardContent className="text-sm space-y-3">
        <p className="text-xs text-muted-foreground">A PDF of your committed positions from the ledger, with the as-of marks on record. Generated from the same strict read as this page; nothing is estimated.</p>
        {years.isError && <p className="text-xs text-muted-foreground" data-testid="statement-years-unavailable">Statement years are unavailable right now.</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Select value={year} onValueChange={setYear}>
            <SelectTrigger className="w-40 h-8" data-testid="select-statement-year"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All time</SelectItem>
              {(years.data?.years ?? []).map((y) => <SelectItem key={y} value={String(y)} data-testid={`statement-year-${y}`}>{y}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button asChild size="sm" variant="outline" data-testid="button-download-statement">
            <a href={href} target="_blank" rel="noreferrer">Download statement</a>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
