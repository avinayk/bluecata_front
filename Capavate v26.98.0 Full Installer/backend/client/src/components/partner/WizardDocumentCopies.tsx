import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText } from "@/lib/guidance";

export interface WizardDocumentCopiesProps { draftId?: string | null; spvId?: string | null }
interface DocumentOption { id: string; title: string; documentKind: string; version: number; status: string; source: string; reviewedAt: string | null }
interface InstanceOption { id: string; templateId: string; kind: string; status: string; missingValues: string[] }
interface Options { templates: DocumentOption[]; instances: InstanceOption[] }

/** Named Documents-step slot. The wizard owns its surrounding checklist. */
export function WizardDocumentCopies({ draftId, spvId }: WizardDocumentCopiesProps) {
  const client = useQueryClient();
  const base = spvId ? `/api/partner/me/spv/${encodeURIComponent(spvId)}` :
    draftId ? `/api/partner/me/spv-wizard/drafts/${encodeURIComponent(draftId)}` : null;
  const query = useQuery<Options>({
    queryKey: [base, "document-options"], enabled: !!base,
    queryFn: async () => (await apiRequest("GET", `${base}/document-options`)).json(),
  });
  const generate = useMutation({
    mutationFn: async (templateId: string) => (await apiRequest("POST", `${base}/documents/generate`, { templateId })).json(),
    onSuccess: () => client.invalidateQueries({ queryKey: [base, "document-options"] }),
  });
  const download = useMutation({
    mutationFn: async (instanceId: string) => {
      const response = await apiRequest("GET", `${base}/document-instances/${encodeURIComponent(instanceId)}/download`);
      const blob = await response.blob(), url = URL.createObjectURL(blob), anchor = document.createElement("a");
      anchor.href = url; anchor.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? instanceId;
      anchor.click(); URL.revokeObjectURL(url);
    },
  });
  if (!base) return null;
  return <section className="space-y-3" data-testid="wizard-document-copies">
    <p className="text-sm text-muted-foreground"><GuidanceText k="documents.template_copy.what" audience="partner" /></p>
    {query.isPending && <p role="status"><GuidanceText k="documents.loading" audience="partner" /></p>}
    {(query.isError || generate.isError || download.isError) && <p role="alert"><GuidanceText k="documents.action_failed" audience="partner" /></p>}
    {query.data?.templates.length === 0 && <p><GuidanceText k="admin.templates.coverage.empty" audience="partner" /></p>}
    {query.data?.templates.map(template => {
      const instance = query.data.instances.find(i => i.templateId === template.id && i.kind === "template_copy" && i.status !== "superseded");
      return <div key={template.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-3">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium">{template.title}</p>
          <p className="text-xs text-muted-foreground">{template.source}</p>
          <p className="text-xs text-muted-foreground">{template.reviewedAt ?? <GuidanceText k="documents.review_pending" audience="partner" />}</p>
          <p className="text-xs text-muted-foreground"><GuidanceText k="documents.row_summary" audience="partner"
            vars={{ version: template.version, missing: instance?.missingValues.length ?? 0 }} /></p>
          <p className="text-xs"><GuidanceText k={`documents.state.${instance?.status ?? template.status}`} audience="partner" /></p>
        </div>
        <Button type="button" variant="outline" disabled={generate.isPending || download.isPending}
          onClick={() => instance ? download.mutate(instance.id) : generate.mutate(template.id)}>
          <GuidanceText k={instance ? "documents.download_copy" : "documents.generate_copy"} audience="partner" />
        </Button>
      </div>;
    })}
  </section>;
}
