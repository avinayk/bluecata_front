import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useRoute, Link } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/** Admin round view: bounded non-financial correction, not a founder close override. */
export default function RoundHistoricalTerms() {
  const [, params] = useRoute("/admin/rounds/:id");
  const id = params?.id ?? "";
  const [patch, setPatch] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const round = useQuery<{ id: string; name: string; state: string; companyId: string; antiDilutionType?: string; safeType?: string; mfn?: boolean; proRata?: boolean }>({
    queryKey: ["/api/rounds", id], enabled: !!id,
  });
  const save = useMutation({
    mutationFn: async () => {
      const terms = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== "").map(([key, value]) => [key, key === "mfn" || key === "proRata" ? value === "true" : value]));
      return (await apiRequest("PATCH", `/api/admin/rounds/${encodeURIComponent(id)}/historical-terms`, { ...terms, reason })).json();
    },
    onSuccess: () => { setPatch({}); setReason(""); queryClient.invalidateQueries({ queryKey: ["/api/rounds"] }); },
  });
  if (round.isLoading) return <p role="status">Loading historical round…</p>;
  if (round.isError || !round.data) return <p role="alert">Round unavailable. Retry from the company record.</p>;
  const terminal = ["closed", "funded", "closed_funded", "closed_aborted"].includes(round.data.state);
  return <main className="max-w-2xl mx-auto p-6 space-y-4">
    <Link href={`/admin/companies/${encodeURIComponent(round.data.companyId)}`}>Back to the company record</Link>
    <Card><CardHeader><CardTitle>{round.data.name}: historical terms</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p>Admin-only correction of recorded legal terms. Ledger entries, balances, securities and frozen hashes are not changed. A reason and an atomic audit record are required.</p>
        <p role="note" data-testid="text-historical-terms-engine-note">MFN and the SAFE cap convention are inputs to the round-math projections: correcting them changes how this round's outstanding SAFEs are projected to convert in later rounds. Anti-dilution and pro-rata are recorded terms only. Each field is accepted only for the instruments it applies to.</p>
        {!terminal && <p role="alert">Only terminal rounds can be corrected here. Use the ordinary terms editor for an open round.</p>}
        {([
          ["antiDilutionType", "Anti-dilution", ["none", "broad_based", "narrow_based", "full_ratchet"]],
          ["safeType", "SAFE type", ["post_money_cap", "pre_money_cap"]],
          ["mfn", "MFN", ["true", "false"]],
          ["proRata", "Pro-rata", ["true", "false"]],
        ] as const).map(([key, label, choices]) => <label key={key} className="block space-y-1">
          <span>{label} <span className="text-xs text-muted-foreground">(recorded: {String(round.data?.[key] ?? "not on record")})</span></span>
          <select aria-label={label} className="block w-full rounded border p-2 bg-background" value={patch[key] ?? ""} disabled={!terminal || save.isPending} onChange={event => setPatch(old => ({ ...old, [key]: event.target.value }))}>
            <option value="">Leave unchanged</option>{choices.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
          </select>
        </label>)}
        <label className="block">Correction reason<Textarea aria-label="Correction reason" value={reason} maxLength={2000} disabled={!terminal || save.isPending} onChange={event => setReason(event.target.value)} /></label>
        <Button disabled={!terminal || !reason.trim() || !Object.values(patch).some(Boolean) || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save audited correction"}</Button>
        {save.isError && <p role="alert">Correction not saved. Verify the terms and reason, then retry. If the audit store is unavailable, no terms are changed.</p>}
        {save.isSuccess && <p role="status">Historical terms corrected and audited.</p>}
      </CardContent></Card>
  </main>;
}
