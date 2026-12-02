import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText } from "@/lib/guidance";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { panelCan, type AdminPanelProps } from "./adminPanelSlots";
import { RecordsError } from "./FilingsPanel";
import type { MinuteBookEntryView } from "./LegacyExecutionsProjection";

function P({ k }: { k: string }) { return <GuidanceText k={k} audience="partner" />; }
interface TransparencyInputs { subjectKind: string; subjectId: string; facts: string; effectiveAt: string; evidenceRef: string; reason: string; }
export default function MinuteBookPanel(props: AdminPanelProps) { return <MinuteBookBody key={props.spvId} {...props} />; }
function MinuteBookBody(props: AdminPanelProps) {
  const base = `/api/partner/me/spv/${encodeURIComponent(props.spvId)}`, qc = useQueryClient();
  const list = useQuery<{ entries: MinuteBookEntryView[] }>({
    queryKey: [base, "minute-book"], queryFn: async () => (await apiRequest("GET", `${base}/minute-book`)).json(),
  });
  const exports = useQuery<{ exports: Array<{ id: string; kind: string; snapshotAt: string; manifest: { unavailable: Array<{ name: string; reason: string }> } }> }>({
    queryKey: [base, "exports"], enabled: panelCan(props, "exports"),
    queryFn: async () => (await apiRequest("GET", `${base}/exports`)).json(),
  });
  const download = useMutation({
    mutationFn: async (id?: string) => {
      const response = await apiRequest(id ? "GET" : "POST", id ? `${base}/exports/${encodeURIComponent(id)}/download` : `${base}/minute-book/export`, id ? undefined : {});
      const url = URL.createObjectURL(await response.blob());
      try {
        const anchor = document.createElement("a");
        anchor.href = url; anchor.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? `${props.spvId}.zip`;
        anchor.click();
      } finally { URL.revokeObjectURL(url); }
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: [base, "exports"] }); props.onChanged?.(); },
  });
  const form = useForm<TransparencyInputs>({ defaultValues: { subjectKind: "person", subjectId: "", facts: "", effectiveAt: "", evidenceRef: "", reason: "" } });
  const save = useMutation({
    mutationFn: async (values: TransparencyInputs) => (await apiRequest("POST", `${base}/registers/transparency`, {
      subjectKind: values.subjectKind, subjectId: values.subjectId, entry: { facts: values.facts },
      effectiveAt: new Date(values.effectiveAt).toISOString(), evidenceRef: values.evidenceRef, reason: values.reason,
    })).json(),
    onSuccess: async () => {
      form.reset(); await qc.invalidateQueries({ queryKey: [base, "minute-book"] }); props.onChanged?.();
    },
  });
  return <section className="min-w-0 space-y-4" data-testid="minute-book-panel">
    <h2 className="text-lg font-semibold"><P k="minute_book.heading" /></h2>
    <p className="text-sm"><P k="minute_book.what" /></p>
    <p className="text-sm"><P k="minute_book.export.container" /></p>
    <RecordsError error={list.error || exports.error || download.error || save.error} />
    {list.isPending ? <p role="status"><P k="minute_book.loading" /></p> : null}
    {list.isSuccess && !list.data.entries.length ? <p><P k="minute_book.empty" /></p> : null}
    <ol className="divide-y">{list.data?.entries.map(row => <li key={row.id} className="min-w-0 space-y-1 py-3 text-sm" data-testid={`minute-book-entry-${row.id}`}>
      <p className="font-medium">{row.sequence}. {row.title}</p>
      <p><P k={`minute_book.kind.${row.kind}`} /></p>
      <time dateTime={row.effective_at}>{row.effective_at}</time>
      <p className="break-words font-mono text-xs">{row.source_ref}</p>
    </li>)}</ol>
    {panelCan(props, "exports") ? <Button disabled={download.isPending || !list.data?.entries.length} onClick={() => download.mutate(undefined)} data-testid="minute-book-export">
      <P k="minute_book.export.action" />
    </Button> : null}
    {exports.data?.exports.length ? <section className="space-y-2">
      <h3 className="text-base font-semibold"><P k="minute_book.exports.heading" /></h3>
      <ul className="space-y-3">{exports.data.exports.map(row => <li key={row.id} className="space-y-1" data-testid={`vehicle-export-${row.id}`}>
        <p className="text-sm"><P k={row.kind === "handover" ? "handover.export.what" : "minute_book.export.container"} /></p>
        <time dateTime={row.snapshotAt} className="text-xs">{row.snapshotAt}</time>
        <ul className="text-sm">{row.manifest.unavailable.map(item => <li key={item.name}>{item.name}: {item.reason}</li>)}</ul>
        <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate(row.id)}><P k="minute_book.export.download" /></Button>
      </li>)}</ul>
    </section> : null}
    {panelCan(props, "minute_book") ? <section className="space-y-3 border-t pt-4">
      <h3 className="text-base font-semibold"><P k="minute_book.transparency.heading" /></h3>
      <p className="text-sm"><P k="minute_book.transparency.what" /></p>
      <Form {...form}><form className="space-y-3" onSubmit={form.handleSubmit(values => save.mutate(values))} data-testid="transparency-form">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="transparency-subjectKind"><P k="minute_book.field.subject_kind" /></Label>
            <select id="transparency-subjectKind" className="min-h-11 w-full rounded border bg-background px-3 text-sm" {...form.register("subjectKind")}>
              {["person", "investor", "entity", "vehicle"].map(kind => <option key={kind} value={kind}><P k={`minute_book.subject.${kind}`} /></option>)}
            </select>
          </div>
          {(["subjectId", "effectiveAt", "evidenceRef", "reason"] as const).map((field, index) => <div key={field}>
            <Label htmlFor={`transparency-${field}`}><P k={["minute_book.field.subject_id", "minute_book.field.effective_at", "filing.field.evidence", "filing.field.reason"][index]} /></Label>
            <Input id={`transparency-${field}`} data-testid={`transparency-${field}`} type={field === "effectiveAt" ? "datetime-local" : "text"} required {...form.register(field)} />
          </div>)}
        </div>
        <Label htmlFor="transparency-facts"><P k="minute_book.field.facts" /></Label>
        <Textarea id="transparency-facts" data-testid="transparency-facts" required {...form.register("facts")} />
        <Button type="submit" disabled={save.isPending}><P k="minute_book.transparency.save" /></Button>
        {save.isSuccess ? <p role="status"><P k="filing.saved" /></p> : null}
      </form></Form>
    </section> : null}
  </section>;
}
