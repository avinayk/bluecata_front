/**
 * MSPV Wave 2 · G5 · W2-11 · /admin/tax-identity/residue
 *
 * Stored tax identifiers saved before the vault, each shown masked with its
 * last four characters. An administrator resolves each item with an outcome, a
 * reason and an evidence reference. Nothing is converted or removed
 * automatically. Reads GET /api/admin/tax-identity/residue and posts to
 * POST /api/admin/tax-identity/residue/:id/resolve.
 */
import ReadUnavailable from "@/components/partner/managed/ReadUnavailable";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import { ManagedErrorText } from "@/components/partner/managed/managedApi";
import { ReadShapeError, expectArray, expectRecord, fieldOneOf, fieldString, fieldStringOrNull } from "@/components/partner/managed/readShape";

type Outcome = "retained_reviewed" | "reentry_requested" | "removed_after_vault_entry";
const OUTCOMES: ReadonlyArray<{ key: Outcome; label: string }> = [
  { key: "retained_reviewed", label: "Retained after review" },
  { key: "reentry_requested", label: "Re-entry requested" },
  { key: "removed_after_vault_entry", label: "Removed after vault entry" },
];

interface ResidueRowJson { id: string; residueClass: string; deletedAt: string | null; last4: string | null }
interface ResolvedJson extends ResidueRowJson { outcome: Outcome; reason: string; evidenceReference: string; resolvedBy: string; resolvedAt: string }
interface ResidueResponse { ok: boolean; open: ResidueRowJson[]; resolved: ResolvedJson[] }

const OUTCOME_KEYS: ReadonlyArray<Outcome> = OUTCOMES.map((o) => o.key);

/** Checks every member the page prints, row by row; an empty list is valid, a missing list or a row with a wrong member is not. */
function readResidue(raw: unknown): ResidueResponse {
  const W = "tax identity residue";
  const r = expectRecord(raw, W);
  if (r.ok !== true) throw new ReadShapeError(W);
  for (const row of expectArray(r.open, W)) {
    const x = expectRecord(row, W);
    fieldString(x, "id", W);
    fieldString(x, "residueClass", W);
    fieldStringOrNull(x, "last4", W);
  }
  for (const row of expectArray(r.resolved, W)) {
    const x = expectRecord(row, W);
    for (const key of ["id", "residueClass", "reason", "evidenceReference", "resolvedBy", "resolvedAt"]) fieldString(x, key, W);
    fieldOneOf(x, "outcome", OUTCOME_KEYS, W);
  }
  return raw as ResidueResponse;
}

const KEY = ["/api/admin/tax-identity/residue"];

function ResolveForm({ row }: { row: ResidueRowJson }) {
  const qc = useQueryClient();
  const [outcome, setOutcome] = useState<Outcome>("retained_reviewed");
  const [reason, setReason] = useState("");
  const [evidence, setEvidence] = useState("");
  const resolve = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/admin/tax-identity/residue/${row.id}/resolve`, { outcome, reason: reason.trim(), evidenceReference: evidence.trim() })).json(),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: KEY }); },
  });
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); resolve.mutate(); }} data-testid={`residue-form-${row.id}`}>
      <label className="text-xs"><span className="block">Outcome</span>
        <select className="h-9 rounded-md border px-2 text-sm" value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)} data-testid={`residue-outcome-${row.id}`}>
          {OUTCOMES.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
      </label>
      <label className="text-xs"><span className="block">Reason</span><Input className="h-9" value={reason} onChange={(e) => setReason(e.target.value)} data-testid={`residue-reason-${row.id}`} /></label>
      <label className="text-xs"><span className="block">Evidence reference</span><Input className="h-9" value={evidence} onChange={(e) => setEvidence(e.target.value)} data-testid={`residue-evidence-${row.id}`} /></label>
      <Button type="submit" size="sm" disabled={resolve.isPending} data-testid={`residue-resolve-${row.id}`}>Resolve</Button>
      {resolve.isError ? <ManagedErrorText error={resolve.error} /> : null}
    </form>
  );
}

export default function TaxIdentityResidue() {
  const page = useGuidance(["tax_identity.residue.what", "tax_identity.residue.resolve"], { audience: "admin" });
  const q = useQuery<ResidueResponse>({
    queryKey: KEY,
    retry: false,
    queryFn: async () => readResidue(await (await apiRequest("GET", "/api/admin/tax-identity/residue")).json()),
  });
  return (
    <>
      <PageHeader title="Tax identity residue" description={guidanceBody(page, "tax_identity.residue.what")} />
      <PageBody className="space-y-6">
        <p className="text-sm" data-testid="residue-resolve-note"><GuidanceText k="tax_identity.residue.resolve" audience="admin" /></p>
        {q.isError ? <ReadUnavailable error={q.error} onRetry={() => { void q.refetch(); }} testId="residue-unavailable" /> : null}
        {q.data && !q.isError ? (
          <>
            <table className="w-full text-sm" data-testid="residue-open">
              <thead><tr className="text-left text-xs"><th className="pr-2">Investor</th><th className="pr-2">Class</th><th className="pr-2">Last four</th><th>Resolve</th></tr></thead>
              <tbody>
                {q.data.open.map((r) => (
                  <tr key={`${r.id}:${r.residueClass}`} className="border-t align-top" data-testid={`residue-row-${r.id}`}>
                    <td className="pr-2">{r.id}</td><td className="pr-2">{r.residueClass.replace(/_/g, " ")}</td><td className="pr-2">{r.last4 ?? "Not shown"}</td>
                    <td><ResolveForm row={r} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {q.data.resolved.length > 0 ? (
              <table className="w-full text-sm" data-testid="residue-resolved">
                <thead><tr className="text-left text-xs"><th className="pr-2">Investor</th><th className="pr-2">Class</th><th className="pr-2">Outcome</th><th className="pr-2">Reason</th><th className="pr-2">Evidence</th><th>Resolved</th></tr></thead>
                <tbody>
                  {q.data.resolved.map((r) => (
                    <tr key={`${r.id}:${r.residueClass}`} className="border-t" data-testid={`residue-resolved-${r.id}`}>
                      <td className="pr-2">{r.id}</td><td className="pr-2">{r.residueClass.replace(/_/g, " ")}</td><td className="pr-2">{r.outcome.replace(/_/g, " ")}</td>
                      <td className="pr-2">{r.reason}</td><td className="pr-2">{r.evidenceReference}</td><td>{r.resolvedAt.slice(0, 10)} by {r.resolvedBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </>
        ) : null}
      </PageBody>
    </>
  );
}
