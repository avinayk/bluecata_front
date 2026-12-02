/**
 * IP2773 · F2 — the page an LP sees at `/investor/companies/<vehicle id>`.
 *
 * A vehicle (SPV) is not a company: `/api/companies/:id` answers 404 for it, so
 * the company page used to sit on "Loading…" with a Questions tab and a question
 * box that could never work (observed live, 26 Oct 2026). This view is rendered
 * INSTEAD of the company page when the portfolio row says `vehicleKind: "spv"`.
 *
 *   · header: vehicle name + "Vehicle interest (LP)" badge (Wave 32 words)
 *   · the SAME LP card the Portfolio renders (`LpPositionCard`) when the sponsor's
 *     roster confirms the subscription (`GET /api/investor/me/lp-positions/:id` → 200)
 *   · when the roster has no committed row (404) the LEDGER facts are shown and the
 *     page says so — nothing roster-only is fabricated
 *   · 409 → the position record is ambiguous; 5xx/network → unavailable
 *   · no company tabs, no Questions, no Documents, no Messages, no Collective
 *     deep link. LD2776 (owner 27 Oct 2026, WAIVER-4 reversed per vehicle): a
 *     "Fellow limited partners" block — identity and messaging only — shown when
 *     the sponsor left discovery OPEN at creation; restricted vehicles say so.
 */
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowLeft, FileText } from "lucide-react";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { ManagedSubscriptionChecklist } from "@/components/investor/ManagedSubscriptionChecklist";
import { LpPositionCard, type LpPosition } from "@/components/investor/LpPositions";
import { investedDisplay, type DerivedPosition } from "@/lib/investor/portfolioPositions";
import { FellowLpsCard } from "@/components/investor/FellowLpsCard"; /* LD2776 */
import { useLpDiscovery } from "@/lib/investor/useLpDiscovery"; /* LD2776 */
import { VehicleTermsSummaryCard } from "@/components/investor/VehicleTermsSummaryCard"; /* SPVW2777 */
import VehicleReports from "@/components/investor/VehicleReports";
import VehicleActivityFeed from "@/components/VehicleActivityFeed";
import { GuidanceText } from "@/lib/guidance";

type Lookup =
  | { kind: "position"; position: LpPosition }
  | { kind: "none" }
  | { kind: "ambiguous" }
  | { kind: "unavailable"; status: number | null };

async function fetchLookup(spvId: string, entityId: string | null): Promise<Lookup> {
  let r: Response;
  try {
    r = await apiRequest("GET", `/api/investor/me/lp-positions/${encodeURIComponent(spvId)}${entityId ? `?entityId=${encodeURIComponent(entityId)}` : ""}`);
  } catch (e) {
    // apiRequest throws ApiError on a non-2xx answer; the status is the whole message here
    const status = e instanceof ApiError ? e.status : null;
    if (status === 404) return { kind: "none" };
    if (status === 409) return { kind: "ambiguous" };
    return { kind: "unavailable", status };
  }
  const j = (await r.json().catch(() => null)) as { position?: LpPosition } | null;
  return j?.position && typeof j.position === "object" ? { kind: "position", position: j.position } : { kind: "unavailable", status: r.status };
}

/** The position part of the vehicle page — shared with the Portfolio's company overview
 *  (F3) so the two surfaces cannot say different things about the same interest. */
export function VehiclePositionBody({ spvId, row }: { spvId: string; row: DerivedPosition }) {
  const entityId = new URLSearchParams(window.location.search).get("entityId");
  const lookup = useQuery<Lookup>({
    queryKey: ["/api/investor/me/lp-positions", spvId, "vehicle-view", entityId ?? "self"],
    queryFn: () => fetchLookup(spvId, entityId),
    retry: false,
  });
  return (
    <div className="space-y-4" data-testid="vehicle-position-body">
      {lookup.isLoading && <div className="text-sm text-muted-foreground" data-testid="vehicle-view-loading">Loading your position…</div>}
      {lookup.data?.kind === "position" && <LpPositionCard p={lookup.data.position} />}
      {lookup.data?.kind === "none" && !entityId && (
        <Card data-testid="vehicle-view-ledger-only">
          <CardContent className="p-5 space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <div>
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Committed (ledger)</div>
                <div className="text-sm font-semibold" data-testid="vehicle-view-ledger-invested">{investedDisplay(row)}</div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Latest round on record</div>
                <div className="text-sm font-semibold">{row.lastRoundDate ? row.lastRoundDate.slice(0, 10) : "Not on record"}</div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Units on record</div>
                <div className="text-sm font-semibold">{row.shares ?? "Not on record"}</div>
              </div>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "#8a5a06" }} data-testid="vehicle-view-roster-unconfirmed">
              LP subscription not confirmed on the sponsor's roster — commitment, ownership and NAV are not shown. The ledger line above is what Capavate holds on record for you; the sponsor's roster is the authority for the rest.
            </p>
          </CardContent>
        </Card>
      )}
      {lookup.data?.kind === "none" && entityId ? (
        <Card data-testid="vehicle-view-entity-no-position"><CardContent className="p-5 text-sm">
          <GuidanceText k="vehicle_reports.entity.no_position" audience="investor" />
        </CardContent></Card>
      ) : null}
      {lookup.data?.kind === "ambiguous" && (
        <Card data-testid="vehicle-view-ambiguous"><CardContent className="p-5 text-sm" style={{ color: "#8a5a06" }}>
          Your position record in this vehicle is ambiguous (more than one committed subscription is recorded for your identities). Nothing is shown rather than a guess — contact the sponsor.
        </CardContent></Card>
      )}
      {(lookup.isError || lookup.data?.kind === "unavailable") && (
        <Card data-testid="vehicle-view-unavailable"><CardContent className="p-5 text-sm" role="alert" style={{ color: "#7a1212" }}>
          Your position could not be loaded right now. This is a loading failure, not a statement about what you hold.
        </CardContent></Card>
      )}
    </div>
  );
}

export default function VehicleInterestView({ spvId, row }: { spvId: string; row: DerivedPosition }) {
  const entityId = new URLSearchParams(window.location.search).get("entityId");
  const name = row.company && row.company.trim() ? row.company : "Vehicle";
  const discovery = useLpDiscovery(spvId);
  const discoveryOpen = discovery.data?.isVehicle === true && discovery.data.lpDiscovery === "open";
  return (
    <>
      <PageHeader
        title={name}
        description="Vehicle interest (LP)"
        breadcrumbs={[{ href: "/investor/dashboard", label: "Workspace" }, { href: "/investor/portfolio", label: "Portfolio" }, { label: name }]}
        actions={
          <div className="flex gap-2">
            <Button variant="ghost" data-testid="button-back" asChild><Link href="/investor/portfolio"><ArrowLeft className="h-4 w-4 mr-2" /> Portfolio</Link></Button>
            {!entityId ? <Button variant="outline" data-testid="button-vehicle-statement" asChild><a href="/api/investor/statement.pdf"><FileText className="h-4 w-4 mr-2" /> Download statement</a></Button> : null}
          </div>
        }
      />
      <PageBody>
        <Card className="mb-6" data-testid="vehicle-view-header">
          <CardContent className="p-5 flex flex-col md:flex-row md:items-center gap-4">
            <div className="h-14 w-14 rounded-md bg-[hsl(219_45%_20%)] text-white flex items-center justify-center text-lg font-semibold shrink-0">
              {name.split(" ").map((s) => s[0]).slice(0, 2).join("")}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold" data-testid="vehicle-view-name">{name}</h2>
                <span className="inline-block rounded px-1.5 py-0.5 text-[11px] font-medium" style={{ background: "rgba(4,30,65,0.10)", color: "#041e41" }} data-testid="vehicle-view-badge">
                  Vehicle interest (LP)
                </span>
              </div>
              <div className="text-sm text-muted-foreground mt-1">
                You hold an interest in the vehicle; the vehicle holds the shares. Figures shown are your own — other partners' positions and amounts are never shown to you, and yours are not shown to them{discoveryOpen ? "; the sponsor left investor discovery open, so fellow limited partners can be seen and messaged below" : ""}.
              </div>
            </div>
          </CardContent>
        </Card>

        <VehiclePositionBody spvId={spvId} row={row} />
        <ManagedSubscriptionChecklist spvId={spvId} />
        <VehicleTermsSummaryCard spvId={spvId} /> {/* SPVW2777 (v26.76.0) — committed LP's plain-English set-up summary */}
        <VehicleReports spvId={spvId} entityId={entityId} />
        <VehicleActivityFeed audience="investor" spvId={spvId} entityId={entityId} />
        <div className="mt-6">
          <FellowLpsCard spvId={spvId} />
        </div>
      </PageBody>
    </>
  );
}
