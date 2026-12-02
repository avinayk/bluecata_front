/**
 * v25.44 Surface 3 — /collective/me/portfolio full page.
 * Reads GET /api/collective/me/portfolio. Full list of positions.
 */
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Briefcase } from "lucide-react";
/* WAVE 8 / ORP-051 — the investor-context LP roster caller. */
import { InvestorSpvLpRosterPanel } from "@/components/partner/SpvOperationsPanels";
import { formatMinor } from "@/lib/currency";
import { spvDocTypeLabel } from "@shared/spvEngine";
import { TARGET_RAISE_IS_A_GOAL_SHORT } from "@shared/raiseTargetWording";

interface Position {
  companyId: string;
  companyName: string;
  sector: string | null;
  region: string | null;
  role: string;
  round: string;
  positionValueUsd: number | null;
  presentingNext: boolean;
}
interface PortfolioResponse {
  positions: Position[];
  totalValueUsd: number | null;
  count: number;
}

export default function MyPortfolioPage() {
  const q = useQuery<PortfolioResponse>({
    queryKey: ["/api/collective/me/portfolio", "page"],
    queryFn: async () => (await apiRequest("GET", "/api/collective/me/portfolio")).json(),
    staleTime: 30_000,
  });
  const data = q.data;

  return (
    <div className="p-6 max-w-5xl mx-auto" data-testid="page-my-portfolio">
      <div className="flex items-center gap-2 mb-6">
        <Briefcase className="h-6 w-6 text-[#cc0001]" />
        <h1 className="text-2xl font-semibold" style={{ color: "#041e41" }}>My Capavate Portfolio</h1>
      </div>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-slate-500">
            {data ? `${data.count} position${data.count === 1 ? "" : "s"}` : ""}
            {data?.totalValueUsd != null ? ` · $${data.totalValueUsd.toLocaleString()} total` : ""}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {q.isLoading ? (
            <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : q.error ? (
            <div className="text-sm text-red-700">Couldn't load your portfolio.</div>
          ) : (data?.count ?? 0) === 0 ? (
            <div className="text-center py-10 text-slate-500" data-testid="page-portfolio-empty">
              <p className="text-sm">You're not on any cap tables yet.</p>
            </div>
          ) : (
            <div className="space-y-2" data-testid="page-portfolio-list">
              {data!.positions.map((p) => (
                <div key={p.companyId} className="flex items-center justify-between py-3 px-3 rounded-md bg-slate-50">
                  <div>
                    <p className="text-sm font-medium text-slate-700">{p.companyName}</p>
                    <p className="text-xs text-slate-400">{p.sector ?? "—"} · {p.region ?? "—"} · {p.round}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {p.presentingNext && <Badge className="bg-[#cc0001] text-white text-[10px]">Presenting next</Badge>}
                    <span className="text-sm text-slate-600 tabular-nums">
                      {p.positionValueUsd != null ? `$${p.positionValueUsd.toLocaleString()}` : "—"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── WAVE 8 / ORP-051 — investor-context SPV positions + co-investor roster ──
          GET /api/spv/:spvId/lp-roster (server/spvEngineRoutes.ts:648) existed,
          was session-gated on subscriber membership, and had NO client caller —
          so an LP had no way at all to see who else was in their own vehicle.
          It is NOT a duplicate of the GP roster route: that one is
          requirePartnerAuth and returns every LP, while this one is fail-closed
          on the viewer's own subscription and omits co-investors server-side
          unless the GP set lp_visibility='co_investors'. WIRED, not retired.
          The SPV list comes from /api/capavate/spvs (the investor visibility
          context, which already excludes collective_only vehicles); the roster
          itself remains the server's decision, never this page's filter. */}
      <SpvPositionsSection />
      <DiscoverableVehiclesSection />
    </div>
  );
}

function SpvPositionsSection() {
  const [openSpvId, setOpenSpvId] = useState<string | null>(null);
  /* CP2775 C-06 (W3 review Sol-06) — the list is the viewer's OWN committed
     positions (`/api/me/spv-positions`, private vehicles included), not the
     network feed: an LP in a private vehicle reaches their documents and calls. */
  const q = useQuery<{ positions: Array<{ id: string; name: string; currency: string; status?: string; commitmentMinor: number }> }>({
    queryKey: ["/api/me/spv-positions"],
    queryFn: async () => (await apiRequest("GET", "/api/me/spv-positions")).json(),
    staleTime: 30_000,
  });
  const spvs = q.data?.positions ?? [];

  return (
    <Card className="mt-6" data-testid="portfolio-spv-positions">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm text-slate-500">SPVs &amp; syndicates</CardTitle>
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <Skeleton className="h-12 w-full" />
        ) : q.error ? (
          <div className="text-sm text-red-700" data-testid="portfolio-spv-error">Your vehicle positions could not be loaded. Nothing is shown. <button type="button" className="underline" onClick={() => q.refetch()}>Retry</button></div>
        ) : spvs.length === 0 ? (
          <div className="text-sm text-slate-500" data-testid="portfolio-spv-empty">You hold no committed position in an SPV or syndicate yet.</div>
        ) : (
          <div className="space-y-2" data-testid="portfolio-spv-list">
            {spvs.map((s) => (
              <div key={s.id} className="rounded-md bg-slate-50 px-3 py-2" data-testid={`portfolio-spv-${s.id}`}>
                <button
                  type="button"
                  className="w-full flex items-center justify-between text-left"
                  onClick={() => setOpenSpvId((cur) => (cur === s.id ? null : s.id))}
                  data-testid={`portfolio-spv-toggle-${s.id}`}
                >
                  <span className="text-sm font-medium text-slate-700">{s.name}</span>
                  <span className="text-xs text-slate-400">{openSpvId === s.id ? "Hide own position" : "Show own position"}</span>
                </button>
                {openSpvId === s.id ? (
                  <>
                    <InvestorSpvLpRosterPanel spvId={s.id} currency={s.currency ?? "USD"} />
                    {/* CP2775 C-06 — released documents and vehicle-level capital calls for this LP. */}
                    <LpDocumentsAndCallsPanel spvId={s.id} currency={s.currency ?? "USD"} />
                  </>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}


/* CP2775 C-04 — the SANITIZED discovery feed gets its first renderer. The
   feed (`/api/capavate/discovery/spvs`, `spvDiscoveryStore.toDto`) carries
   no `terms`, no LP names and no `gpUserId`; it keys rows on `spvId` (not
   `id`), so it has its own query and its own row key. Read-only: no toggle,
   no roster call. Status is shown verbatim; whether a vehicle currently
   accepts new money is not inferred here (lifecycle policy not yet stated). */
interface DiscoverableSpvDto {
  spvId: string;
  name: string;
  sponsorPartnerId: string;
  spvType: string;
  jurisdiction: string;
  status: string;
  currency: string;
  scope: string;
  targetRaiseMinor: number | null;
  minCheckMinor: number | null;
  closeDate: string | null;
  viaInvitation: boolean;
  /** Server-rendered sentence for the scope (`spvDiscoveryStore.scopeCopy`). */
  scopeCopy?: string;
}

/* (W3 review Opus M7) — ISO-4217-aware: the exponent comes from the currency
   (JPY 0, KWD 3), never a hard-coded `/ 100`. */
function fmtMinor(minor: number | null, currency: string): string {
  if (minor === null || minor === undefined) return "—";
  return formatMinor(minor, currency);
}
const fmtDay = (iso: string | null | undefined): string => (iso ? new Date(iso).toLocaleDateString() : "—");

function DiscoverableVehiclesSection() {
  const q = useQuery<{ spvs: DiscoverableSpvDto[]; emptyCopy?: string }>({
    queryKey: ["/api/capavate/discovery/spvs", "portfolio-discovery"],
    queryFn: async () => (await apiRequest("GET", "/api/capavate/discovery/spvs")).json(),
    staleTime: 30_000,
  });
  const rows = q.data?.spvs ?? [];
  return (
    <Card className="mt-6" data-testid="portfolio-discoverable-vehicles">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm text-slate-500">Vehicles open to you</CardTitle>
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <Skeleton className="h-12 w-full" />
        ) : q.error ? (
          <div className="text-sm text-red-700" data-testid="portfolio-discovery-error">Couldn't load discoverable vehicles.</div>
        ) : rows.length === 0 ? (
          <div className="text-sm text-slate-500" data-testid="portfolio-discovery-empty">{q.data?.emptyCopy ?? "No vehicles are discoverable to you right now."}</div>
        ) : (
          <div className="space-y-2" data-testid="portfolio-discovery-list">
            {rows.map((v) => (
              <div key={v.spvId} className="rounded-md bg-slate-50 px-3 py-2 flex flex-col gap-1" data-testid={`portfolio-discovery-${v.spvId}`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-700">{v.name}</span>
                  <span className="flex items-center gap-2">
                    {v.viaInvitation ? <Badge variant="outline">Invited</Badge> : null}
                    <Badge variant="secondary" data-testid={`portfolio-discovery-status-${v.spvId}`}>{v.status}</Badge>
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  {v.spvType} · {v.jurisdiction} · target {fmtMinor(v.targetRaiseMinor, v.currency)} · minimum {fmtMinor(v.minCheckMinor, v.currency)}
                  {v.closeDate ? ` · closes ${v.closeDate.slice(0, 10)}` : ""}
                  {/* W165 fence — a rendered target explains itself (sibling node, never a replaced literal) */}
                  <span className="ml-1 text-slate-400">({TARGET_RAISE_IS_A_GOAL_SHORT})</span>
                </div>
                {v.scopeCopy ? <div className="text-xs text-slate-500" data-testid={`portfolio-discovery-scope-${v.spvId}`}>{v.scopeCopy}</div> : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}


/* CP2775 C-06 — what a committed LP may read about a vehicle beyond the
   roster: documents the GP has RELEASED (default is GP-only) and the vehicle's
   capital calls (vehicle totals; the LP's own share is in the sponsor's call
   notice). 404 means "not entitled" and renders nothing; 503 renders an honest
   unavailable line, never an empty list. */
type LpDoc = { id: string; docType: string; title: string | null; contentType: string | null; sizeBytes: number | null; createdAt: string; downloadable?: boolean };
type LpCall = { id: string; sequenceNo: number; amountMinor: number; calledAt: string; dueAt: string | null };
function LpDocumentsAndCallsPanel({ spvId, currency }: { spvId: string; currency: string }) {
  const docsQ = useQuery<{ documents: LpDoc[]; note?: string }>({
    queryKey: ["/api/me/spv", spvId, "documents"],
    queryFn: async () => (await apiRequest("GET", `/api/me/spv/${spvId}/documents`)).json(),
    retry: false,
  });
  const callsQ = useQuery<{ capitalCalls: LpCall[]; basis: string; note?: string }>({
    queryKey: ["/api/me/spv", spvId, "capital-calls"],
    queryFn: async () => (await apiRequest("GET", `/api/me/spv/${spvId}/capital-calls`)).json(),
    retry: false,
  });
  const status = (e: unknown): number | null => (e && typeof e === "object" && "status" in e ? Number((e as { status: number }).status) : null);
  const block = (label: string, q: { isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown }, body: ReactNode, testid: string) => (
    <div className="mt-3" data-testid={testid}>
      <div className="text-xs font-medium text-slate-600">{label}</div>
      {q.isLoading ? <Skeleton className="h-6 w-full mt-1" /> :
        q.isError ? (status(q.error) === 404 ? null : (
          <div className="text-xs text-red-700 mt-1" data-testid={`${testid}-unavailable`}>
            Could not load just now. Nothing is shown. <button type="button" className="underline" onClick={() => q.refetch()}>Retry</button>
          </div>
        )) : body}
    </div>
  );
  const docs = docsQ.data?.documents ?? [];
  const calls = callsQ.data?.capitalCalls ?? [];
  return (
    <div className="mt-2 border-t border-slate-200 pt-2" data-testid={`portfolio-lp-extras-${spvId}`}>
      {block("Documents released to you", docsQ, docs.length === 0 ? (
        <div className="text-xs text-slate-500 mt-1" data-testid="portfolio-lp-docs-empty">No documents have been released to limited partners yet.</div>
      ) : (
        <ul className="mt-1 space-y-1" data-testid="portfolio-lp-docs-list">
          {docs.map((d) => (
            <li key={d.id} className="text-xs text-slate-700" data-testid={`portfolio-lp-doc-${d.id}`}>
              {d.title ?? spvDocTypeLabel(d.docType)} <span className="text-slate-400">· {spvDocTypeLabel(d.docType)} · {fmtDay(d.createdAt)}</span>
              {d.downloadable ? (
                <a className="ml-2 underline" href={`/api/me/spv/${spvId}/documents/${d.id}/download`} target="_blank" rel="noreferrer" data-testid={`portfolio-lp-doc-download-${d.id}`}>Download</a>
              ) : (
                <span className="ml-2 text-slate-400" data-testid={`portfolio-lp-doc-nofile-${d.id}`}>· file held by your sponsor — ask them for a copy</span>
              )}
            </li>
          ))}
        </ul>
      ), "portfolio-lp-docs")}
      {block("Capital calls (vehicle totals)", callsQ, calls.length === 0 ? (
        <div className="text-xs text-slate-500 mt-1" data-testid="portfolio-lp-calls-empty">No capital calls have been recorded for this vehicle.</div>
      ) : (
        <ul className="mt-1 space-y-1" data-testid="portfolio-lp-calls-list">
          {calls.map((c) => (
            <li key={c.id} className="text-xs text-slate-700" data-testid={`portfolio-lp-call-${c.id}`}>
              Call #{c.sequenceNo} · {fmtMinor(c.amountMinor, currency)} · called {fmtDay(c.calledAt)}{c.dueAt ? ` · due ${fmtDay(c.dueAt)}` : ""}
            </li>
          ))}
          <li className="text-[11px] text-slate-400">{callsQ.data?.note}</li>
        </ul>
      ), "portfolio-lp-calls")}
    </div>
  );
}
