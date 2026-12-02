/**
 * MSPV Wave 1 · G5 · W1-18 · LD-W1-18 · "Approve all drafts from release
 * <tag>" on the admin Guidance page. The card lists every release that still
 * has drafts waiting (oldest first, read from the server), shows how many drafts
 * the selected release brought, asks for the typed confirmation the server names
 * and a reason, and approves each draft on its own with an audit entry per
 * record. It says so when nobody is listed as an approver, or when the signed-in
 * administrator is not on the approver list.
 */
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { GuidanceBlock } from "@/components/partner/managed/managedApi";

const LIST_URL = "/api/admin/guidance/release-drafts";

interface PendingRelease { tag: string; count: number; confirmation: string }
interface ReleaseList { ok: boolean; releases: PendingRelease[]; approverCount: number; actorIsApprover: boolean }
interface Drafts { ok: boolean; tag: string; confirmation: string; count: number; keys: string[] }
interface Approved { ok: boolean; approved: number; keys: string[] }

export default function ReleaseApprovalCard() {
  const qc = useQueryClient();
  const list = useQuery<ReleaseList>({ queryKey: [LIST_URL], queryFn: async () => (await apiRequest("GET", LIST_URL)).json() });
  const releases = list.data?.releases ?? [];
  const approverCount = list.data?.approverCount ?? null;
  const actorIsApprover = list.data?.actorIsApprover === true;
  const [picked, setPicked] = useState<string | null>(null);
  const tag = picked ?? releases[0]?.tag ?? null;
  const url = tag === null ? null : `${LIST_URL}?tag=${encodeURIComponent(tag)}`;
  const drafts = useQuery<Drafts>({ queryKey: [url], queryFn: async () => (await apiRequest("GET", url!)).json(), enabled: url !== null });
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");
  const approve = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/admin/guidance/approve-release", { tag, confirmation: typed, reason })).json() as Promise<Approved>,
    onSuccess: () => {
      setTyped(""); setReason("");
      void qc.invalidateQueries({ queryKey: [url] });
      void qc.invalidateQueries({ queryKey: [LIST_URL] });
      setPicked(null);
      void qc.invalidateQueries({ queryKey: ["/api/admin/guidance"] });
    },
  });
  const submit = (e: FormEvent) => { e.preventDefault(); approve.mutate(); };
  const count = drafts.data?.count ?? 0;
  const confirmation = drafts.data?.confirmation ?? "";

  return (
    <Card data-testid="card-release-approval">
      <CardHeader><CardTitle>Release {tag}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <GuidanceBlock k="release_approval.what" />
        <ul data-testid="release-list">
          {releases.map((r) => (
            <li key={r.tag}>
              <button type="button" data-testid={`release-option-${r.tag}`} aria-pressed={r.tag === tag} onClick={() => setPicked(r.tag)}>
                {r.tag} ({r.count})
              </button>
            </li>
          ))}
        </ul>
        {list.isSuccess && releases.length === 0 ? <p data-testid="release-none">No release has drafts waiting for approval.</p> : null}
        {approverCount === 0 ? (
          <p role="alert" data-testid="release-approvers-empty">No approvers are listed, so no release can be approved. Add an approver in the <a href="#guidance-approvers">Approvers</a> section of this page.</p>
        ) : null}
        {approverCount !== null && approverCount > 0 && !actorIsApprover ? (
          <p role="alert" data-testid="release-not-approver">You are not on the approver list, so you cannot approve a release. A listed approver can, or an administrator can add you in the <a href="#guidance-approvers">Approvers</a> section.</p>
        ) : null}
        <p className="text-sm" data-testid="release-draft-count">{count}</p>
        <form onSubmit={submit} className="space-y-2">
          <div>
            <Label htmlFor="release-confirmation">Type {confirmation} to confirm</Label>
            <Input id="release-confirmation" value={typed} onChange={(e) => setTyped(e.target.value)} data-testid="input-release-confirmation" />
          </div>
          <div>
            <Label htmlFor="release-reason">Reason</Label>
            <Input id="release-reason" value={reason} onChange={(e) => setReason(e.target.value)} data-testid="input-release-reason" />
          </div>
          <Button type="submit" disabled={approve.isPending || count === 0 || typed !== confirmation || reason.trim() === "" || !actorIsApprover} data-testid="button-approve-release">
            Approve all drafts from release {tag}
          </Button>
        </form>
        {approve.isError ? <p role="alert" className="text-sm" data-testid="release-error">{approve.error instanceof ApiError ? approve.error.message : "Nothing was approved."}</p> : null}
        {approve.isSuccess ? <p className="text-sm" data-testid="release-approved">{approve.data.approved}</p> : null}
      </CardContent>
    </Card>
  );
}
