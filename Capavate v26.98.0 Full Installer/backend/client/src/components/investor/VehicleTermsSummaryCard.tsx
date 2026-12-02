/**
 * SPVW2777 · W3 — the committed LP's plain-English summary of the vehicle's set-up (v26.76.0).
 *
 * Reads `GET /api/me/spv/:spvId/config-summary` (committed LPs only — the same entitlement door as the LP
 * document routes). Everything shown is the server's allow-listed summary: the engine's own terms (currency,
 * target, minimum, carry, preferred return) and the configuration's policy answers (reporting, transfers,
 * side letters, in-kind, deal risks, allocation confirmation). No money is computed on the client.
 *
 * Absent states are stated, never hidden: 404 CONFIG_NOT_ON_RECORD → "set up before the wizard" (the card
 * says so and nothing else); 404 SPV_WIZARD_DISABLED → one quiet sentence (switched off; position, documents and
 * messages are unaffected) — said, never silent (Grok W3 review).
 */
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { formatMinor } from "@/lib/currency";

interface Summary {
  dealLabel: string; modeLabel: string | null; structureLabel: string | null; jurisdictionLabel: string;
  currency: string; targetMinor: number | null; minCheckMinor: number | null; capMinor: number | null;
  feeLines: Array<{ code: string; label: string; basis: string; amountText: string }>;
  carryText: string; prefText: string | null; allocationText: string | null;
  policies: { transfers: string | null; sideLetters: string | null; reporting: string | null; inKind: string | null };
  dealRisks: string[]; recordedAt: string;
}

const MODE: Record<string, string> = { deal_specific: "Invests in one named company", open: "Open mandate — the manager chooses the investments", thesis_lp_approval: "Investments need investor approval against the stated thesis", sector_restricted: "Restricted to the stated sectors" };
const REPORTING: Record<string, string> = { quarterly: "Quarterly updates, annual statements and tax slips", semi: "Twice-yearly updates, annual statements and tax slips", annual: "Annual statements and tax slips" };
/* Labels mirror the catalogue's option keys (shared/spvWizardCatalogue.ts); an unknown key falls back to the raw key, never to silence. */
const TRANSFERS: Record<string, string> = { consent_rofr: "Only with the manager's consent; other investors get first refusal", consent: "Only with the manager's consent" };
const SIDE: Record<string, string> = { none: "No side letters — everyone on the same terms", mfn: "Side letters possible — all disclosed and offered to other investors (most-favoured nation)" };
const INKIND: Record<string, string> = { permitted: "Distributions may be made in listed shares (or by investor vote) as well as cash", no: "Cash distributions only" };

export function VehicleTermsSummaryCard({ spvId }: { spvId: string }) {
  const q = useQuery<{ summary: Summary }>({
    queryKey: ["/api/me/spv", spvId, "config-summary"],
    queryFn: async () => (await apiRequest("GET", `/api/me/spv/${encodeURIComponent(spvId)}/config-summary`)).json(),
    retry: false,
  });
  if (q.isLoading) return null;
  if (q.error) {
    const e = q.error as unknown;
    const code = e instanceof ApiError ? ((e.payload as { error?: string } | null)?.error ?? e.code) : null;
    /* Not a committed LP (pending subscriber, holder of another kind, stranger): the server answers 404 SPV_NOT_FOUND
       by design — the summary exists for committed LPs only. Nothing is rendered; the rest of the page is unaffected. */
    if (code === "SPV_NOT_FOUND" || code === "AUTH_REQUIRED") return null;
    return (
      <Card className="mt-6" data-testid="vehicle-terms-summary">
        <CardContent className="p-5 text-sm text-muted-foreground" data-testid={code === "SPV_WIZARD_DISABLED" ? "vehicle-terms-summary-disabled" : "vehicle-terms-summary-absent"}>
          {code === "SPV_WIZARD_DISABLED" ? "The plain-English set-up summary is switched off on this platform at the moment. Your position, documents and messages above are unaffected; the signed documents state the terms." /* Grok W3 P2: said, not silent */
            : code === "CONFIG_NOT_ON_RECORD" ? "This vehicle was set up before the plain-English summary existed. Its terms are in the documents the sponsor has released to you." : "The vehicle summary could not be read just now. Your position above is unaffected."}
        </CardContent>
      </Card>
    );
  }
  const s = q.data?.summary;
  if (!s) return null;
  const money = (minor: number | null) => (minor == null ? "Not set" : formatMinor(minor, s.currency, { currencyDisplay: "code" }));
  return (
    <Card className="mt-6" data-testid="vehicle-terms-summary">
      <CardContent className="p-5 space-y-3 text-sm">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">How this vehicle is set up</h3>
          <span className="text-xs text-muted-foreground">Recorded {new Date(s.recordedAt).toLocaleDateString()}</span>
        </div>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-1 md:grid-cols-2">
          <dt className="text-muted-foreground">Type</dt><dd data-testid="vts-deal">{s.dealLabel}{s.structureLabel ? ` · ${s.structureLabel}` : ""} · {s.jurisdictionLabel}</dd>
          {s.modeLabel ? <><dt className="text-muted-foreground">Mandate</dt><dd data-testid="vts-mode">{MODE[s.modeLabel] ?? s.modeLabel}</dd></> : null}
          <dt className="text-muted-foreground">Target raise</dt><dd data-testid="vts-target">{money(s.targetMinor)}{s.capMinor != null ? ` (hard maximum ${money(s.capMinor)})` : ""}</dd>
          <dt className="text-muted-foreground">Minimum cheque</dt><dd>{money(s.minCheckMinor)}</dd>
          <dt className="text-muted-foreground">Manager's profit share</dt><dd data-testid="vts-carry">{s.carryText}</dd>
          {s.prefText ? <><dt className="text-muted-foreground">Preferred return</dt><dd>{s.prefText}</dd></> : null}
          {s.allocationText ? <><dt className="text-muted-foreground">Allocation</dt><dd data-testid="vts-allocation">{s.allocationText}</dd></> : null}
          {s.policies.reporting ? <><dt className="text-muted-foreground">Reporting</dt><dd>{REPORTING[s.policies.reporting] ?? s.policies.reporting}</dd></> : null}
          {s.policies.transfers ? <><dt className="text-muted-foreground">Transfers</dt><dd>{TRANSFERS[s.policies.transfers] ?? s.policies.transfers}</dd></> : null}
          {s.policies.sideLetters ? <><dt className="text-muted-foreground">Side letters</dt><dd>{SIDE[s.policies.sideLetters] ?? s.policies.sideLetters}</dd></> : null}
          {s.policies.inKind ? <><dt className="text-muted-foreground">Distributions</dt><dd>{INKIND[s.policies.inKind] ?? s.policies.inKind}</dd></> : null}
        </dl>
        {s.feeLines.length ? (
          <div>
            <div className="font-medium">Fees</div>
            <ul className="mt-1 space-y-0.5" data-testid="vts-fees">
              {s.feeLines.map((l) => <li key={l.code}><span className="text-muted-foreground">{l.label}:</span> {l.amountText}</li>)}
            </ul>
          </div>
        ) : null}
        {s.dealRisks.length ? (
          <div>
            <div className="font-medium">Risks the sponsor asks you to acknowledge</div>
            <ul className="mt-1 list-disc pl-5 space-y-0.5" data-testid="vts-risks">{s.dealRisks.map((r, i) => <li key={i}>{r}</li>)}</ul>
          </div>
        ) : null}
        <p className="text-xs text-muted-foreground">A plain-English summary of the sponsor's set-up answers and the vehicle's recorded terms. The signed documents govern; where they differ, the documents prevail.</p>
      </CardContent>
    </Card>
  );
}
