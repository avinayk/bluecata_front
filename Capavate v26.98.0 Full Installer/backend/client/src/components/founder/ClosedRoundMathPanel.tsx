/**
 * RL2780 · W-D — the projection tab of a CLOSED round.
 *
 * A closed round has already issued its shares, so projecting it again from the
 * live holdings would price it a second time on top of itself. This panel reads
 * the server's figures instead (GET /api/founder/rounds/:id/round-math):
 *   · the saved conversion record the round closed on (`source: "conversion_manifest"`), or
 *   · when no record was saved, the disclosed reconstruction of spec §7.7
 *     (`source: "reconstruction"`): terms as currently stored; positions as of the
 *     recorded close date.
 * If the figures cannot be loaded it says so and does NOT fall back to a live
 * projection. Every figure is the server's string, shown as recorded; the only
 * formatting is digit grouping.
 */
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest } from "@/lib/queryClient";
import { formatInstantInViewerZone } from "@shared/viewerTime";

const CLOSED_STATES = new Set(["closed", "closed_funded", "closed_aborted", "archived"]);

/** True for the states in which the server serves a closed round's recorded figures. */
export function isClosedRoundState(state: unknown): boolean {
  return CLOSED_STATES.has(String(state ?? ""));
}

/** Digit grouping for an integer or decimal string. No arithmetic. */
function grouped(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  const s = String(v);
  const m = /^(-?)(\d+)(\.\d+)?$/.exec(s);
  if (!m) return s;
  return `${m[1]}${m[2].replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${m[3] ?? ""}`;
}

const KIND_LABEL: Record<string, string> = {
  existing: "Existing holding",
  conversion: "Converted at close",
  new_money: "New money",
};

interface OwnershipRow { holderId?: string; holderName?: string | null; kind?: string; shares?: string; percent?: string }
interface PositionRow { holderId?: string; holderName?: string | null; kind?: string; shares?: string; ownershipPercent?: number | string }
interface ClosedRoundMathBody {
  ok?: boolean;
  source?: "conversion_manifest" | "reconstruction";
  frozen?: boolean;
  reconstruction?: boolean;
  closeInstant?: string | null;
  closeDate?: string | null;
  currency?: string | null;
  pricePerShare?: string | null;
  pricePerShareDisplay?: string | null;
  message?: string;
  pre?: { fullyDilutedShares?: string | null };
  post?: { totals?: { conversionShares?: string; newMoneyShares?: string; fdPost?: string | null; fullyDilutedShares?: string | null }; ownership?: OwnershipRow[] };
  subSeries?: Array<{ label?: string; conversionPrice?: string; shares?: string; convertedAmount?: string }>;
  terms?: { pricePerShare?: unknown; preMoney?: unknown; targetAmount?: unknown; instrument?: unknown };
  positions?: { totalShares?: string; rows?: PositionRow[] } | null;
  positionsError?: string;
  disclosure?: { title?: string; body?: string };
}

export function ClosedRoundMathPanel({ round }: { round: { id: string; companyId?: string | null } }) {
  const companyId = round.companyId ?? "";
  const math = useQuery<ClosedRoundMathBody>({
    queryKey: ["/api/founder/rounds", round.id, "round-math"],
    queryFn: async () => (await apiRequest("GET", `/api/founder/rounds/${encodeURIComponent(round.id)}/round-math`)).json(),
    retry: false,
  });
  /* Names for the saved record's holder ids; the founder's own securities feed. */
  /* Ledger rows on /securities carry the holder's id as `investorId`; `holderId` is
     read as a fallback for rows that name it that way. RL2781 S5 — register rows
     (a co-founder without an account) also match on `shareholderRegisterId`. */
  const securities = useQuery<Array<{ investorId?: string | null; holderId?: string; holderName?: string; shareholderRegisterId?: string | null }>>({
    queryKey: ["/api/companies", companyId, "securities"],
    queryFn: async () => (await apiRequest("GET", `/api/companies/${encodeURIComponent(companyId)}/securities`)).json(),
    enabled: !!companyId,
  });
  const nameOf = (id: string | undefined, fallback: string | null | undefined): string => {
    if (fallback) return fallback;
    if (!id) return "Holder";
    const hit = (Array.isArray(securities.data) ? securities.data : []).find((s) => ((s.investorId ?? s.holderId) === id || s.shareholderRegisterId === id) && s.holderName);
    return hit?.holderName ?? "Holder";
  };

  if (math.isLoading) {
    return <div className="py-10 text-center text-muted-foreground" data-testid="closed-round-math-loading">Loading the figures this round closed on…</div>;
  }
  if (math.isError || !math.data || math.data.ok === false) {
    return (
      <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" data-testid="closed-round-math-error">
        The recorded figures for this closed round could not be loaded. Refresh the page to try again. A closed round is not
        recalculated from today's holdings, so no projection is shown in the meantime.
      </div>
    );
  }
  const b = math.data;

  if (b.source === "reconstruction" || b.reconstruction) {
    const rows = b.positions?.rows ?? [];
    return (
      <Card data-testid="closed-round-math" data-source="reconstruction">
        <CardHeader>
          <CardTitle className="text-base">{b.disclosure?.title ?? "Reconstructed figures"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900" data-testid="closed-round-math-disclosure">
            {b.disclosure?.body ?? "This round closed without a saved conversion record, so these figures are a reconstruction: terms as currently stored; positions as of the recorded close date."}
          </p>
          <dl className="grid grid-cols-2 gap-2">
            <dt className="text-muted-foreground">Close date</dt><dd data-testid="closed-round-math-close-date">{b.closeDate ?? "—"}</dd>
            <dt className="text-muted-foreground">Price per share (as stored)</dt><dd>{grouped(b.terms?.pricePerShare)}</dd>
            <dt className="text-muted-foreground">Total shares at close</dt><dd data-testid="closed-round-math-total">{grouped(b.positions?.totalShares)}</dd>
          </dl>
          {b.positionsError ? <p className="text-amber-900">{b.positionsError}</p> : null}
          {rows.length > 0 ? (
            <table className="w-full text-left" data-testid="closed-round-math-positions">
              <thead><tr className="text-muted-foreground"><th>Holder</th><th className="text-right">Shares</th><th className="text-right">Ownership</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.holderId ?? "h"}-${i}`}>
                    <td>{nameOf(r.holderId, r.holderName)}</td>
                    <td className="text-right">{grouped(r.shares)}</td>
                    <td className="text-right">{r.ownershipPercent === undefined || r.ownershipPercent === null ? "—" : `${r.ownershipPercent}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </CardContent>
      </Card>
    );
  }

  const totals = b.post?.totals ?? {};
  const own = b.post?.ownership ?? [];
  return (
    <Card data-testid="closed-round-math" data-source="conversion_manifest">
      <CardHeader>
        <CardTitle className="text-base">Figures this round closed on</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-muted-foreground" data-testid="closed-round-math-message">
          {b.message ?? "This round is closed. These are the figures it closed on, from its saved conversion record."}
        </p>
        <dl className="grid grid-cols-2 gap-2">
          <dt className="text-muted-foreground">Closed</dt><dd data-testid="closed-projection-closed-at">{formatInstantInViewerZone(b.closeInstant)}</dd>
          <dt className="text-muted-foreground">Price per share</dt><dd>{b.pricePerShareDisplay ?? b.pricePerShare ?? "—"}</dd>
          <dt className="text-muted-foreground">Fully diluted shares before</dt><dd>{grouped(b.pre?.fullyDilutedShares)}</dd>
          <dt className="text-muted-foreground">Shares issued on conversion</dt><dd>{grouped(totals.conversionShares)}</dd>
          <dt className="text-muted-foreground">Shares issued for new money</dt><dd>{grouped(totals.newMoneyShares)}</dd>
          <dt className="text-muted-foreground">Fully diluted shares after</dt><dd data-testid="closed-round-math-total">{grouped(totals.fullyDilutedShares ?? totals.fdPost)}</dd>
        </dl>
        {(b.subSeries ?? []).length > 0 ? (
          <table className="w-full text-left" data-testid="closed-round-math-subseries">
            <thead><tr className="text-muted-foreground"><th>Series</th><th className="text-right">Issue price</th><th className="text-right">Shares</th></tr></thead>
            <tbody>
              {(b.subSeries ?? []).map((s, i) => (
                <tr key={`${s.label ?? "s"}-${i}`}><td>{s.label ?? "—"}</td><td className="text-right">{s.conversionPrice ?? "—"}</td><td className="text-right">{grouped(s.shares)}</td></tr>
              ))}
            </tbody>
          </table>
        ) : null}
        {own.length > 0 ? (
          <table className="w-full text-left" data-testid="closed-round-math-ownership">
            <thead><tr className="text-muted-foreground"><th>Holder</th><th>Holding</th><th className="text-right">Shares</th><th className="text-right">Ownership</th></tr></thead>
            <tbody>
              {own.map((r, i) => (
                <tr key={`${r.holderId ?? "h"}-${r.kind ?? ""}-${i}`}>
                  <td>{nameOf(r.holderId, r.holderName)}</td>
                  <td>{KIND_LABEL[r.kind ?? ""] ?? "Holding"}</td>
                  <td className="text-right">{grouped(r.shares)}</td>
                  <td className="text-right">{r.percent ? `${r.percent}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </CardContent>
    </Card>
  );
}
