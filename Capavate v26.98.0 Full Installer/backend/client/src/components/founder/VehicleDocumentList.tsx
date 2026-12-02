import { useMutation, useQuery } from "@tanstack/react-query";
import { DisclosureNotice } from "@/components/DisclosureNotice";
import { Button } from "@/components/ui/button";
import { GuidanceText } from "@/lib/guidance";
import { documentRequest, downloadDocument, type DocumentInstanceView } from "@/components/partner/DocumentInstancePanel";

export function VehicleDocumentList({ companyId, roundId }: { companyId: string; roundId: string }) {
  const base = `/api/founder/companies/${encodeURIComponent(companyId)}/vehicle-documents`;
  const query = useQuery<{ instances: DocumentInstanceView[] }>({ queryKey: [base, roundId], queryFn: async () => (await documentRequest(`${base}?roundId=${encodeURIComponent(roundId)}`)).json() });
  const download = useMutation({ mutationFn: (path: string) => downloadDocument(`${base}/${path}`) });
  return <section className="space-y-4 rounded border p-4" data-testid="founder-vehicle-documents">
    <h3 className="font-medium"><GuidanceText k="documents.founder.heading" audience="founder" /></h3>
    <p className="text-sm"><GuidanceText k="documents.founder.scope" audience="founder" /></p>
    <DisclosureNotice disclosureKey="templates.responsibility" />
    {query.isPending && <p role="status"><GuidanceText k="documents.loading" audience="founder" /></p>}
    {(query.error ?? download.error) && <p role="alert"><GuidanceText k={(query.error ?? download.error)?.message ?? "documents.action_failed"} audience="founder" /></p>}
    {query.data?.instances.length === 0 && <p><GuidanceText k="documents.founder.empty" audience="founder" /></p>}
    {query.data?.instances.map(row => <article key={row.id} className="space-y-2 rounded border p-3">
      <h4 className="font-medium">{row.title}</h4><p className="text-sm"><GuidanceText k={`documents.state.${row.status}`} audience="founder" /></p>
      <p className="break-all font-mono text-xs"><GuidanceText k="documents.issued_hash" audience="founder" /> {row.renderedSha256}</p>
      {row.issuedFromCounselRevision && <p className="text-sm"><GuidanceText k="documents.revision.issued_from" audience="founder" /></p>}
      <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate(`${row.id}/download`)}><GuidanceText k={row.kind === "template_copy" ? "documents.download_copy" : "documents.download_issue"} audience="founder" /></Button>
      {row.execution && <><p className="break-all font-mono text-xs"><GuidanceText k="documents.executed_hash" audience="founder" /> {row.execution.executedSha256}</p>
        <p className="text-sm"><GuidanceText k="documents.execution.declared.why" audience="founder" /></p>
        <p className="text-sm"><GuidanceText k={row.execution.spvDocumentId ? "documents.execution.mirrored" : "documents.execution.register_only"} audience="founder" /></p>
        <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate(`${row.id}/execution/download`)}><GuidanceText k="documents.download_executed" audience="founder" /></Button></>}
    </article>)}
  </section>;
}
