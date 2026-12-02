/**
 * IP2772 · B — founder "Record requests" panel (Cap Table page).
 *
 * Holders can ask the company to put three facts on record (sector, stage,
 * instrument of a round). This panel lists those requests for the active
 * company (GET /api/founder/companies/:id/record-requests), marks them seen,
 * lets the founder reply (a note to the holder — it changes nothing on the
 * register), and offers the INLINE fix for each flag that is still open:
 *   - sector / stage → PATCH /api/founder/companies/:id (the existing writer);
 *   - instrument     → PATCH /api/founder/rounds/:roundId { instrument }, only
 *                      while the round's instrument is unset (server answers
 *                      409 INSTRUMENT_ALREADY_SET otherwise).
 * Resolution is derived by the server from the record itself (a request is
 * resolved when the facts are on record), never from a founder click.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AccessLock } from "@/components/founder/AccessLock"; /* API W3 B: the lock mark of the read-only mode */
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClipboardList } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

type Flag = "SECTOR_NOT_ON_RECORD" | "STAGE_NOT_ON_RECORD" | "INSTRUMENT_NOT_ON_RECORD" | string;
interface Item {
  id: string; investorName: string; roundId: string | null; flags: Flag[]; note: string | null; createdAt: string;
  founderSeenAt: string | null; answeredAt: string | null; resolvedAt: string | null; status: "open" | "seen" | "answered" | "resolved";
  flagsRemaining: Flag[]; positionUnavailable: boolean; sourceUnavailable: boolean; fixLinks: Record<string, string>;
  replies: Array<{ id: string; body: string; createdAt: string }>;
}
const FLAG_LABEL: Record<string, string> = { SECTOR_NOT_ON_RECORD: "Sector", STAGE_NOT_ON_RECORD: "Stage", INSTRUMENT_NOT_ON_RECORD: "Instrument of the round" };
const INSTRUMENTS: Array<{ key: string; label: string }> = [
  { key: "common", label: "Common / ordinary shares" }, { key: "preferred", label: "Preferred shares" }, { key: "safe", label: "SAFE" }, { key: "note", label: "Convertible note" },
];

export function RecordRequestsPanel({ companyId, accessLocked = false }: { companyId: string; accessLocked?: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const key = [`/api/founder/companies/${companyId}/record-requests`];
  const q = useQuery<{ ok: boolean; items: Item[]; openCount: number }>({ queryKey: key, retry: false });
  const invalidate = () => { qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: [`/api/founder/companies/${companyId}/record-requests/count`] }); };
  const seen = useMutation({ mutationFn: (id: string) => apiRequest("POST", `/api/founder/companies/${companyId}/record-requests/${id}/seen`, {}), onSuccess: invalidate });
  const reply = useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => apiRequest("POST", `/api/founder/companies/${companyId}/record-requests/${id}/reply`, { body }),
    onSuccess: () => { invalidate(); toast({ title: "Reply sent to the holder" }); },
    onError: () => toast({ title: "Could not send the reply", variant: "destructive" }),
  });
  const fixCompany = useMutation({
    mutationFn: (patch: { sector?: string; stage?: string }) => apiRequest("PATCH", `/api/founder/companies/${companyId}`, patch),
    onSuccess: () => { invalidate(); qc.invalidateQueries({ queryKey: ["/api/companies", companyId, "profile"] }); toast({ title: "Company record updated" }); },
    onError: (err: unknown) => toast({ title: "Could not update the company record", description: err instanceof Error ? err.message : undefined, variant: "destructive" }),
  });
  const fixInstrument = useMutation({
    mutationFn: ({ roundId, instrument }: { roundId: string; instrument: string }) => apiRequest("PATCH", `/api/founder/rounds/${roundId}`, { instrument }),
    onSuccess: () => { invalidate(); toast({ title: "Round instrument recorded" }); },
    onError: (err: unknown) => {
      const code = err instanceof ApiError ? err.code ?? (err.payload as { error?: string } | undefined)?.error : "";
      toast({ title: code === "INSTRUMENT_ALREADY_SET" ? "The round's instrument is already on record" : "Could not record the instrument", variant: "destructive" });
      invalidate();
    },
  });
  if (q.isError) {
    const status = q.error instanceof ApiError ? q.error.status : 0;
    if (status === 403 || status === 404) return null;
    return (
      <Card className="mt-6" data-testid="card-record-requests">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Record requests</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground" data-testid="record-requests-unavailable">Record requests are unavailable right now.</CardContent>
      </Card>
    );
  }
  const items = q.data?.items ?? [];
  return (
    <Card className="mt-6" data-testid="card-record-requests">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-muted-foreground" aria-hidden />
          Record requests
          {(q.data?.openCount ?? 0) > 0 && <Badge variant="secondary" data-testid="record-requests-open-count">{q.data!.openCount} open</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm space-y-3">
        <p className="text-xs text-muted-foreground">Holders can ask you to put a fact on record. Fixing it here updates the record; the request resolves itself once the facts are on record.</p>
        {q.isLoading && <p className="text-muted-foreground">Loading…</p>}
        {!q.isLoading && items.length === 0 && <p className="text-xs text-muted-foreground" data-testid="record-requests-empty">No record requests.</p>}
        {items.map((it) => <RequestRow key={it.id} it={it} onSeen={() => seen.mutate(it.id)} onReply={(body) => reply.mutate({ id: it.id, body })}
          onFixCompany={(p) => fixCompany.mutate(p)} onFixInstrument={(roundId, instrument) => fixInstrument.mutate({ roundId, instrument })} busy={reply.isPending || fixCompany.isPending || fixInstrument.isPending} accessLocked={accessLocked} companyId={companyId} />)}
      </CardContent>
    </Card>
  );
}

function RequestRow({ it, onSeen, onReply, onFixCompany, onFixInstrument, busy, accessLocked, companyId }: {
  it: Item; onSeen: () => void; onReply: (body: string) => void; onFixCompany: (p: { sector?: string; stage?: string }) => void; onFixInstrument: (roundId: string, instrument: string) => void; busy: boolean; accessLocked: boolean; companyId: string;
}) {
  const [replyText, setReplyText] = useState("");
  const [sector, setSector] = useState("");
  const [stage, setStage] = useState("");
  const [instrument, setInstrument] = useState("");
  const needs = (f: string) => it.flagsRemaining.includes(f);
  return (
    <div className="rounded-md border p-3 space-y-2" data-testid={`record-request-${it.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{it.investorName} · {new Date(it.createdAt).toLocaleDateString()}</span>
        <Badge variant={it.status === "resolved" ? "default" : "secondary"} data-testid={`record-request-status-${it.id}`}>{it.status}</Badge>
      </div>
      <ul className="text-xs text-muted-foreground">
        {it.flags.map((f) => <li key={f}>{FLAG_LABEL[f] ?? f}{needs(f) ? " — not on record" : " — on record"}</li>)}
      </ul>
      {it.note && <p className="text-xs">Holder's note: “{it.note}”</p>}
      {it.replies.map((r) => <p key={r.id} className="text-xs border-l-2 pl-2">You: {r.body}</p>)}
      {!it.founderSeenAt && it.status !== "resolved" && <Button type="button" size="sm" variant="ghost" onClick={onSeen} data-testid={`record-request-seen-${it.id}`}>Mark as seen</Button>}
      {(needs("SECTOR_NOT_ON_RECORD") || needs("STAGE_NOT_ON_RECORD")) && (
        <div className="flex flex-wrap items-end gap-2" data-testid={`record-fix-company-${it.id}`}>
          {needs("SECTOR_NOT_ON_RECORD") && <Input className="h-8 w-44" placeholder="Sector" value={sector} onChange={(e) => setSector(e.target.value)} data-testid="record-fix-sector" />}
          {needs("STAGE_NOT_ON_RECORD") && <Input className="h-8 w-44" placeholder="Stage" value={stage} onChange={(e) => setStage(e.target.value)} data-testid="record-fix-stage" />}
          <Button type="button" size="sm" disabled={busy || (!sector.trim() && !stage.trim())}
            onClick={() => onFixCompany({ ...(sector.trim() ? { sector: sector.trim() } : {}), ...(stage.trim() ? { stage: stage.trim() } : {}) })} data-testid="record-fix-company-save">Put on record</Button>
        </div>
      )}
      {needs("INSTRUMENT_NOT_ON_RECORD") && it.roundId && (
        <div className="flex flex-wrap items-end gap-2" data-testid={`record-fix-instrument-${it.id}`}>
          <Select value={instrument} onValueChange={setInstrument}>
            <SelectTrigger className="h-8 w-56" data-testid="record-fix-instrument"><SelectValue placeholder="Instrument of the round" /></SelectTrigger>
            <SelectContent>{INSTRUMENTS.map((i) => <SelectItem key={i.key} value={i.key}>{i.label}</SelectItem>)}</SelectContent>
          </Select>
          <Button type="button" size="sm" disabled={busy || !instrument || accessLocked} onClick={() => onFixInstrument(it.roundId!, instrument)} data-testid="record-fix-instrument-save">Record instrument</Button>
          {accessLocked && <AccessLock companyId={companyId} surface={`record-fix-instrument-${it.id}`} variant="mark" />}
        </div>
      )}
      {it.status !== "resolved" && (
        <div className="flex flex-wrap items-end gap-2">
          <Textarea className="min-h-[2.25rem]" rows={1} maxLength={1000} placeholder="Reply to the holder (optional)" value={replyText} onChange={(e) => setReplyText(e.target.value)} data-testid={`record-reply-${it.id}`} />
          <Button type="button" size="sm" variant="outline" disabled={busy || !replyText.trim()} onClick={() => { onReply(replyText.trim()); setReplyText(""); }} data-testid={`record-reply-send-${it.id}`}>Reply</Button>
        </div>
      )}
      {(it.positionUnavailable || it.sourceUnavailable) && <p className="text-xs text-muted-foreground">The record could not be read just now; the status shown is the last known.</p>}
    </div>
  );
}
