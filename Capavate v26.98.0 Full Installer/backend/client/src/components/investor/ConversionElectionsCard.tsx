/**
 * RL2780 · W-D — investor: my SAFEs and notes at an open priced round.
 *
 * Shows each of the investor's own SAFEs / notes that will convert (or need a
 * decision) when a company's preferred round closes, and lets the holder
 * record their decision. Better terms from a later instrument are shown
 * WITHOUT naming the holder they belong to. Renders nothing when there is
 * nothing to show. All figures are server strings.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, ApiError } from "@/lib/queryClient";

type Item = {
  roundId: string; roundName: string; sourceLedgerSeq: number; sourceRoundName: string | null; instrument: string;
  principal: string; currency: string; ownTerms: { cap: string | null; discountPct: string | null };
  hasMfnClause: boolean; isNote: boolean;
  betterTerms: { terms: { cap: string | null; discountPct: string | null }; conversionPriceDisplay: string | null } | null;
  status: string | null; statusText: string; needsDecision: "mfn" | "below_threshold" | null;
  recorded: Array<{ kind: string; decision: string; createdAt: string }>;
};

const terms = (t: { cap: string | null; discountPct: string | null }) =>
  [t.cap ? `valuation cap ${t.cap}` : null, t.discountPct ? `${t.discountPct}% discount` : null].filter(Boolean).join(", ") || "no cap or discount";

/** Stored decisions: MFN "adopt_terms" | "convert" (kept own terms); below-minimum "convert" | "hold". */
function decisionLabel(kind: string, decision: string): string {
  if (kind === "mfn") return decision === "adopt_terms" ? "you adopted the better terms" : "you kept your own terms";
  return decision === "hold" ? "you kept the note outstanding" : "you chose to convert the note";
}

export function ConversionElectionsCard() {
  const { toast } = useToast();
  const q = useQuery<{ ok: boolean; items: Item[] }>({
    queryKey: ["/api/investor/conversion-elections"],
    queryFn: async () => (await apiRequest("GET", "/api/investor/conversion-elections")).json(),
  });
  const [busy, setBusy] = useState(false);
  const items = q.data?.items ?? [];
  if (items.length === 0) return null;

  async function decide(it: Item, kind: string, decision: string) {
    setBusy(true);
    try {
      await apiRequest("POST", `/api/investor/rounds/${encodeURIComponent(it.roundId)}/conversion/elections`, { sourceLedgerSeq: it.sourceLedgerSeq, kind, decision });
      toast({ title: "Decision recorded", description: "The company sees your decision before the round closes." });
      void queryClient.invalidateQueries({ queryKey: ["/api/investor/conversion-elections"] });
    } catch (e) {
      const msg = e instanceof ApiError ? ((e.payload as { message?: string } | null)?.message ?? "Your decision was not recorded. Please try again.") : "Your decision was not recorded. Please try again.";
      toast({ title: "Not recorded", description: msg, variant: "destructive" });
    } finally { setBusy(false); }
  }

  return (
    <Card data-testid="card-conversion-elections">
      <CardHeader><CardTitle>Your SAFEs and notes in an upcoming conversion</CardTitle></CardHeader>
      <CardContent className="space-y-4 text-sm">
        {items.map((it) => (
          <div key={`${it.roundId}-${it.sourceLedgerSeq}`} className="rounded-md border p-3 space-y-2">
            <p><strong>{it.sourceRoundName ?? "Your SAFE or note"}</strong> ({it.principal} {it.currency}, {terms(it.ownTerms)}) — converting in <strong>{it.roundName}</strong>.</p>
            <p className="text-muted-foreground">{it.statusText}</p>
            {it.needsDecision === "mfn" && it.betterTerms && (
              <div className="space-y-2">
                <p>A later SAFE or note has better terms: {terms(it.betterTerms.terms)}{it.betterTerms.conversionPriceDisplay ? ` (price per share ${it.betterTerms.conversionPriceDisplay})` : ""}. Your most-favoured-nation right lets you adopt them.</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => decide(it, "mfn", "adopt_terms")} disabled={busy} data-testid={`button-mfn-adopt-${it.sourceLedgerSeq}`}>Adopt the better terms</Button>
                  <Button size="sm" variant="outline" onClick={() => decide(it, "mfn", "decline")} disabled={busy} data-testid={`button-mfn-keep-${it.sourceLedgerSeq}`}>Keep my terms</Button>
                </div>
              </div>
            )}
            {it.needsDecision === "below_threshold" && (
              <div className="space-y-2">
                <p>This round raises less than your note's qualifying minimum, so the note converts only if you choose to.</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => decide(it, "below_threshold", "convert")} disabled={busy} data-testid={`button-bt-convert-${it.sourceLedgerSeq}`}>Convert into shares</Button>
                  <Button size="sm" variant="outline" onClick={() => decide(it, "below_threshold", "hold")} disabled={busy} data-testid={`button-bt-hold-${it.sourceLedgerSeq}`}>Keep the note outstanding</Button>
                </div>
              </div>
            )}
            {it.recorded.length > 0 && <p className="text-muted-foreground">Recorded: {it.recorded.map((r) => decisionLabel(r.kind, r.decision)).join("; ")}.</p>}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export default ConversionElectionsCard;
