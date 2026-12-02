/**
 * IP2772 · F — "Your activity" in the company data room: the caller's OWN
 * events (opens, downloads, denials), newest first, from
 * GET /api/investor/dataroom/history?companyId=. File names appear only for
 * files the session may still open; nobody else's activity is ever shown.
 */
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { History } from "lucide-react";

interface Item { ts: string; action: string; outcome: string; fileName?: string }
const ACTION_COPY: Record<string, string> = {
  view: "Opened", download: "Downloaded", view_attempt: "Open attempted", download_attempt: "Download attempted",
  download_unavailable: "Download unavailable", view_denied: "Open refused", download_denied: "Download refused", sample_preview: "Preview",
};

export default function DataroomActivityCard({ companyId }: { companyId: string }) {
  const q = useQuery<{ ok: boolean; companyId: string; items: Item[] }>({ queryKey: [`/api/investor/dataroom/history?companyId=${encodeURIComponent(companyId)}`], retry: false });
  return (
    <Card data-testid="card-dataroom-activity">
      <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><History className="h-4 w-4" /> Your activity</CardTitle></CardHeader>
      <CardContent className="text-sm">
        {q.isLoading && <p className="text-muted-foreground">Loading…</p>}
        {q.isError && <p className="text-muted-foreground" data-testid="dataroom-activity-unavailable">Your activity is unavailable right now.</p>}
        {q.isSuccess && q.data.items.length === 0 && <p className="text-muted-foreground" data-testid="dataroom-activity-empty">No activity yet in this data room.</p>}
        {q.isSuccess && q.data.items.length > 0 && (
          <ul className="divide-y" data-testid="dataroom-activity-list">
            {q.data.items.slice(0, 50).map((it, i) => (
              <li key={`${it.ts}-${i}`} className="py-1.5 flex items-center justify-between gap-3">
                <span>{ACTION_COPY[it.action] ?? it.action}{it.fileName ? ` · ${it.fileName}` : ""}</span>
                <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(it.ts).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
