import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearch } from "wouter";
import { DisclosureNotice } from "@/components/DisclosureNotice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { GuidanceText } from "@/lib/guidance";

export interface SubscriptionDocumentChecklistProps { spvId: string; documentInstanceId?: string | null }
interface Execution {
  id: string; spvDocumentId: string | null; executedSha256: string; declaredAt: string; declaredBy: string;
  signatories: Array<{ name: string; capacity: string; party: string; signed_on: string; method: string }>;
}
interface Pack { id: string; title: string; status: string; renderedSha256: string; execution: Execution | null; acknowledgement?: { id: string } | null }
interface Packs { instances: Pack[]; attestationType: { version: number; body: string; bodySha256: string } | null }

/** W1-12 slot in the existing investor vehicle checklist. No page or identity scope is invented here. */
export function SubscriptionDocumentChecklist({ spvId, documentInstanceId }: SubscriptionDocumentChecklistProps) {
  const client = useQueryClient(), selected = useRef<HTMLDetailsElement>(null);
  const [signedName, setSignedName] = useState(""), [confirmed, setConfirmed] = useState<string | null>(null);
  const base = `/api/me/spv/${encodeURIComponent(spvId)}/document-instances`;
  const entityId = new URLSearchParams(useSearch()).get("entityId"), subjectQuery = entityId ? `?entityId=${encodeURIComponent(entityId)}` : "";
  const query = useQuery<Packs>({ queryKey: [base, entityId], queryFn: async () => (await apiRequest("GET", `${base}${subjectQuery}`)).json() });
  useEffect(() => { if (documentInstanceId && selected.current) { selected.current.open = true; selected.current.focus(); } }, [documentInstanceId, query.data]);
  const download = useMutation({ mutationFn: async ({ id, executed }: { id: string; executed: boolean }) => {
    const response = await apiRequest("GET", `${base}/${encodeURIComponent(id)}/${executed ? "execution/" : ""}download${subjectQuery}`);
    const url = URL.createObjectURL(await response.blob()), anchor = document.createElement("a");
    anchor.href = url; anchor.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? id;
    anchor.click(); URL.revokeObjectURL(url);
  } });
  const acknowledge = useMutation({
    mutationFn: async (pack: Pack) => (await apiRequest("POST", `${base}/${encodeURIComponent(pack.id)}/acknowledge${subjectQuery}`, {
      signedName, executedSha256: pack.execution?.executedSha256,
      version: query.data?.attestationType?.version, bodySha256: query.data?.attestationType?.bodySha256,
    })).json(),
    onSuccess: async () => { setSignedName(""); setConfirmed(null); await client.invalidateQueries({ queryKey: [base, entityId] }); },
  });
  const error = query.error ?? download.error ?? acknowledge.error;
  const errorKey = error instanceof ApiError ? (error.payload as { guidanceKey?: string } | null)?.guidanceKey : null;
  return <section className="space-y-4" data-testid="subscription-document-checklist">
    <h3 className="font-medium"><GuidanceText k="documents.investor.heading" audience="investor" /></h3>
    <DisclosureNotice disclosureKey="templates.responsibility" />
    {query.isPending && <p role="status"><GuidanceText k="documents.loading" audience="investor" /></p>}
    {error && <p role="alert"><GuidanceText k={errorKey ?? "documents.action_failed"} audience="investor" /></p>}
    {query.data?.instances.length === 0 && <p><GuidanceText k="documents.investor.empty" audience="investor" /></p>}
    {query.data?.instances.map(pack => <details key={pack.id} ref={pack.id === documentInstanceId ? selected : undefined}
      tabIndex={-1} open={pack.id === documentInstanceId || undefined} className="rounded border p-4 space-y-3" data-instance-id={pack.id}>
      <summary className="cursor-pointer font-medium">{pack.title}</summary>
      <p><GuidanceText k={`documents.state.${pack.status}`} audience="investor" /></p>
      <p className="break-all font-mono text-xs"><GuidanceText k="documents.issued_hash" audience="investor" /> {pack.renderedSha256}</p>
      <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate({ id: pack.id, executed: false })}>
        <GuidanceText k="documents.download_issue" audience="investor" />
      </Button>
      {pack.execution && <div className="space-y-3 border-t pt-3">
        <p className="text-sm"><GuidanceText k="documents.execution.declared.why" audience="investor" /></p>
        <p className="text-sm"><GuidanceText k={pack.execution.spvDocumentId ? "documents.execution.mirrored" : "documents.execution.register_only"} audience="investor" /></p>
        <p className="break-all font-mono text-xs"><GuidanceText k="documents.executed_hash" audience="investor" /> {pack.execution.executedSha256}</p>
        <p className="text-xs text-muted-foreground">{pack.execution.declaredAt} · {pack.execution.declaredBy}</p>
        <ul className="text-sm">{pack.execution.signatories.map((signatory, index) => <li key={index}>
          {signatory.name} · {signatory.capacity} · {signatory.party} · {signatory.signed_on} · <GuidanceText k={`documents.execution.method.${signatory.method}`} audience="investor" />
        </li>)}</ul>
        <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate({ id: pack.id, executed: true })}>
          <GuidanceText k="documents.download_executed" audience="investor" />
        </Button>
        {pack.acknowledgement ? <p role="status"><GuidanceText k="documents.investor.acknowledged" audience="investor" /></p> :
          query.data.attestationType ? <form className="space-y-3" onSubmit={event => { event.preventDefault(); if (confirmed === pack.id && signedName.trim()) acknowledge.mutate(pack); }}>
            <p className="whitespace-pre-wrap text-sm">{query.data.attestationType.body}</p>
            <label className="block text-sm"><GuidanceText k="documents.investor.signed_name" audience="investor" />
              <Input value={signedName} onChange={event => setSignedName(event.target.value)} required maxLength={200} autoComplete="name" />
            </label>
            <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed === pack.id} onChange={event => setConfirmed(event.target.checked ? pack.id : null)} required />
              <GuidanceText k="documents.investor.confirm_hash" audience="investor" />
            </label>
            <Button disabled={confirmed !== pack.id || !signedName.trim() || acknowledge.isPending}><GuidanceText k="documents.investor.acknowledge" audience="investor" /></Button>
          </form> : <p><GuidanceText k="documents.investor.attestation_unavailable" audience="investor" /></p>}
      </div>}
    </details>)}
  </section>;
}
