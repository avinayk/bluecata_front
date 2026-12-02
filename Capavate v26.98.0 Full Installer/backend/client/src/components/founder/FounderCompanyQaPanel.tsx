/**
 * IP2772 · E — founder view of the company-scope holder Q&A (Cap Table page).
 * Shows the unread count (holder questions newer than this founder's seen
 * marker, GET /api/founder/companies/:id/qa/unread-count), renders the thread
 * through the shared FounderQABox in company scope (replies must bind a
 * question), and marks the thread seen when opened (POST .../qa/seen — a strict
 * write; a failure leaves the badge unchanged).
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MessageCircleQuestion } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import FounderQABox from "@/components/investor/FounderQABox";

export function FounderCompanyQaPanel({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const key = [`/api/founder/companies/${companyId}/qa/unread-count`];
  const unread = useQuery<{ ok: boolean; unread: number; seenAt: string | null }>({ queryKey: key, retry: false });
  const [open, setOpen] = useState(false);
  const seen = useMutation({ mutationFn: () => apiRequest("POST", `/api/founder/companies/${companyId}/qa/seen`, {}), onSuccess: () => qc.invalidateQueries({ queryKey: key }) });
  useEffect(() => { if (open && (unread.data?.unread ?? 0) > 0 && !seen.isPending) seen.mutate(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open, unread.data?.unread]);
  if (unread.isError) return null; // not a founder of this company (404) or unavailable: no panel claim
  return (
    <Card className="mt-6" data-testid="card-company-qa">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <MessageCircleQuestion className="h-4 w-4 text-muted-foreground" aria-hidden />
          Holder questions
          {(unread.data?.unread ?? 0) > 0 && <Badge variant="secondary" data-testid="company-qa-unread">{unread.data!.unread} new</Badge>}
          <Button type="button" size="sm" variant="ghost" className="ml-auto" onClick={() => setOpen((v) => !v)} data-testid="company-qa-toggle">{open ? "Hide" : "Open"}</Button>
        </CardTitle>
      </CardHeader>
      {open && (
        <CardContent>
          <FounderQABox companyId={companyId} founderView />
        </CardContent>
      )}
    </Card>
  );
}
