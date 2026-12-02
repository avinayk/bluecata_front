import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText } from "@/lib/guidance";
import { Button } from "@/components/ui/button";

export interface MinuteBookEntryView {
  id: string; sequence: number; kind: string; title: string; effective_at: string; source_ref: string;
  document_instance_id: string | null; document_execution_id: string | null;
  register_entry_id: string | null; filing_obligation_id: string | null;
}

/** A read-only addition to the legacy list, not a replacement for its controls. */
export function LegacyExecutionsProjection({ spvId }: { spvId: string }) {
  const base = `/api/partner/me/spv/${encodeURIComponent(spvId)}`;
  const list = useQuery<{ entries: MinuteBookEntryView[] }>({
    queryKey: [base, "minute-book"],
    queryFn: async () => (await apiRequest("GET", `${base}/minute-book`)).json(),
  });
  const download = useMutation({
    mutationFn: async (instanceId: string) => {
      const response = await apiRequest("GET", `${base}/document-instances/${encodeURIComponent(instanceId)}/execution/download`);
      const url = URL.createObjectURL(await response.blob());
      try {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? instanceId;
        anchor.click();
      } finally { URL.revokeObjectURL(url); }
    },
  });
  const entries = list.data?.entries.filter(row => row.kind === "executed_document") ?? [];
  return <section className="min-w-0 space-y-3" data-testid="legacy-executions-projection">
    <h3 className="text-sm font-semibold"><GuidanceText k="minute_book.legacy.title" audience="partner" /></h3>
    <p className="text-sm"><GuidanceText k="minute_book.legacy.what" audience="partner" /></p>
    {list.isPending ? <p role="status"><GuidanceText k="minute_book.loading" audience="partner" /></p> : null}
    {list.isError || download.isError ? <p role="alert"><GuidanceText k="documents.action_failed" audience="partner" /></p> : null}
    {list.isSuccess && entries.length === 0 ? <p className="text-sm"><GuidanceText k="minute_book.legacy.none" audience="partner" /></p> : null}
    <ul className="divide-y">
      {entries.map(row => <li key={row.id} className="flex min-w-0 flex-wrap items-start justify-between gap-3 py-3" data-testid={`legacy-execution-${row.id}`}>
        <div className="min-w-0 flex-1 break-words">
          <p className="text-sm font-medium">{row.title}</p>
          <time className="text-xs text-muted-foreground" dateTime={row.effective_at}>{row.effective_at}</time>
        </div>
        {row.document_instance_id ? <Button variant="outline" className="min-h-11" disabled={download.isPending}
          data-testid={`download-legacy-execution-${row.id}`} onClick={() => download.mutate(row.document_instance_id!)}>
          <GuidanceText k="documents.download_executed" audience="partner" />
        </Button> : null}
      </li>)}
    </ul>
  </section>;
}
