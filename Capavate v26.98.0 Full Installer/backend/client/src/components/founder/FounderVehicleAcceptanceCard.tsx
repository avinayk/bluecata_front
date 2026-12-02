/**
 * MSPV Wave 1 · G1 · W1-19 · the founder acceptance card for a managed vehicle
 * investing in a round (LD-W1-15).
 *
 * Mounted by G4 in `client/src/pages/founder/RoundDetail.tsx` (G4's file):
 *   import { FounderVehicleAcceptanceCard } from "@/components/founder/FounderVehicleAcceptanceCard";
 *   <FounderVehicleAcceptanceCard companyId={round.data.companyId} roundId={round.data.id} roundName={round.data.name} />
 *
 * Reads GET /api/founder/companies/:companyId/vehicle-deployments, keeps the
 * deployments of this round, and for each shows the current facts with their
 * guidance labels, the founder notice (W1-06 DisclosureNotice), a typed-name
 * confirmation (POST /api/founder/me/vehicle-deployments/:depId/accept) and,
 * once confirmed, who confirmed, when, the reference code and the PDF summary.
 * Renders nothing when the round has no managed-vehicle deployment.
 */
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AccessLock } from "@/components/founder/AccessLock"; /* API W3 B: the lock block of the read-only mode */
import { apiRequest, queryClient, ApiError } from "@/lib/queryClient";
import { useGuidance, interpolate, GUIDANCE_UNAVAILABLE_TEXT, type GuidanceResult } from "@/lib/guidance";
import { formatMinor } from "@/lib/currency";
import { fmtLocaleDate } from "@/lib/format";
import { DisclosureNotice } from "@/components/DisclosureNotice";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface VehicleDeploymentView {
  deploymentId: string;
  spvId: string;
  status: string;
  facts: {
    vehicleLegalName: string;
    administratorOfRecord: string;
    amountMinor: number;
    currency: string;
    instrument: string | null;
    roundId: string;
    portfolioVotePolicy: string | null;
    disclosureVersionId: string | null;
  } | null;
  acceptanceSha256: string | null;
  acceptance: { id: string; acceptedAt: string; acceptedByUserId: string; typedName: string; delegated: boolean } | null;
}

interface DeploymentsResponse { ok: true; deployments: VehicleDeploymentView[]; disclosureVersionId: string | null }

const P = "founder.vehicle_deployment";
const KEYS = [
  `${P}.what`, `${P}.accept.effect`, `${P}.pending`, `${P}.accepted`, `${P}.typed_name`, `${P}.accept.action`,
  `${P}.download`, `${P}.typed_name_required`, `${P}.notice_first`,
  `${P}.fact.vehicle`, `${P}.fact.administrator`, `${P}.fact.amount`, `${P}.fact.instrument`, `${P}.fact.round`,
  `${P}.fact.vote_policy`, `${P}.fact.accepted_by`, `${P}.fact.accepted_at`, `${P}.fact.hash`,
  `${P}.administrator.sponsor_partner`, `${P}.administrator.named_partner`, `${P}.administrator.capavate_operations`,
  "wizard.portfolio_vote.option.administrator_as_similarly_situated.label",
  "wizard.portfolio_vote.option.proxy_company_non_material.label",
  "wizard.portfolio_vote.option.proxy_lead_investor.label",
];
const FOUNDER_NOTICE_KEY = "managed_vehicle.founder_notice";

function read(g: GuidanceResult, key: string, part: "title" | "body", vars?: Record<string, string | number>): string {
  const r = g.records[key];
  const raw = r ? (part === "title" ? r.title : r.body) : null;
  if (!raw) return GUIDANCE_UNAVAILABLE_TEXT;
  return vars ? interpolate(raw, vars) : raw;
}

function DeploymentAcceptance({ dep, g, companyId, roundName, accessLocked = false }: { dep: VehicleDeploymentView; g: GuidanceResult; companyId: string; roundName: string; accessLocked?: boolean }) {
  const [typedName, setTypedName] = useState("");
  const [noticeVersion, setNoticeVersion] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const accept = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/founder/me/vehicle-deployments/${encodeURIComponent(dep.deploymentId)}/accept`, {
      typedName: typedName.trim(), disclosureVersionId: noticeVersion,
    })).json(),
    onSuccess: () => {
      setRefusal(null);
      queryClient.invalidateQueries({ queryKey: ["/api/founder/companies", companyId, "vehicle-deployments"] });
    },
    onError: (e: unknown) => {
      const key = (e instanceof ApiError ? (e.payload as { guidanceKey?: string } | null)?.guidanceKey : undefined) ?? undefined;
      setRefusal(key && g.records[key] ? read(g, key, "body") : read(g, `${P}.pending`, "body"));
    },
  });
  const f = dep.facts;
  if (!f) return null;
  const vote = f.portfolioVotePolicy ? read(g, `wizard.portfolio_vote.option.${f.portfolioVotePolicy}.label`, "body") : null;
  const rows: Array<[string, string, string]> = [
    ["vehicle", read(g, `${P}.fact.vehicle`, "title"), f.vehicleLegalName],
    ["administrator", read(g, `${P}.fact.administrator`, "title"), read(g, `${P}.administrator.${f.administratorOfRecord}`, "title")],
    ["amount", read(g, `${P}.fact.amount`, "title"), formatMinor(f.amountMinor, f.currency)],
    ["round", read(g, `${P}.fact.round`, "title"), roundName],
  ];
  if (f.instrument) rows.push(["instrument", read(g, `${P}.fact.instrument`, "title"), f.instrument]);
  if (vote) rows.push(["vote_policy", read(g, `${P}.fact.vote_policy`, "title"), vote]);
  const a = dep.acceptance;
  if (a) {
    rows.push(["accepted_by", read(g, `${P}.fact.accepted_by`, "title"), a.typedName]);
    rows.push(["accepted_at", read(g, `${P}.fact.accepted_at`, "title"), fmtLocaleDate(a.acceptedAt)]);
    if (dep.acceptanceSha256) rows.push(["hash", read(g, `${P}.fact.hash`, "title"), dep.acceptanceSha256.slice(0, 16)]);
  }
  const canConfirm = !a && typedName.trim().length > 0 && noticeVersion !== null && !accept.isPending;
  return (
    <div className="space-y-3 border-t pt-3 first:border-t-0 first:pt-0" data-testid={`vehicle-deployment-${dep.deploymentId}`}>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
        {rows.map(([k, label, value]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd data-testid={`vehicle-fact-${k}-${dep.deploymentId}`}>{value}</dd>
          </div>
        ))}
      </dl>
      {a ? (
        <div className="space-y-2" data-testid={`vehicle-accepted-${dep.deploymentId}`}>
          <p className="text-sm">{read(g, `${P}.accepted`, "body", { acceptedAt: fmtLocaleDate(a.acceptedAt) })}</p>
          <a className="text-sm underline" href={`/api/founder/me/vehicle-deployments/${encodeURIComponent(dep.deploymentId)}/acceptance.pdf`} data-testid={`link-acceptance-pdf-${dep.deploymentId}`}>
            {read(g, `${P}.download`, "title")}
          </a>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{read(g, `${P}.accept.effect`, "body")}</p>
          <DisclosureNotice disclosureKey={FOUNDER_NOTICE_KEY} onAccepted={({ versionId }) => setNoticeVersion(versionId)} />
          {noticeVersion === null && <p className="text-xs text-muted-foreground" data-testid={`vehicle-notice-first-${dep.deploymentId}`}>{read(g, `${P}.notice_first`, "body")}</p>}
          <div className="space-y-1">
            <Label htmlFor={`typed-name-${dep.deploymentId}`}>{read(g, `${P}.typed_name`, "title")}</Label>
            <Input id={`typed-name-${dep.deploymentId}`} value={typedName} onChange={(e) => setTypedName(e.target.value)} maxLength={200} data-testid={`input-typed-name-${dep.deploymentId}`} />
            <p className="text-xs text-muted-foreground">{read(g, `${P}.typed_name`, "body")}</p>
          </div>
          {refusal && <p className="text-sm text-rose-700" role="alert" data-testid={`vehicle-refusal-${dep.deploymentId}`}>{refusal}</p>}
          <Button disabled={!canConfirm || accessLocked} onClick={() => accept.mutate()} data-testid={`button-confirm-vehicle-${dep.deploymentId}`}>
            {read(g, `${P}.accept.action`, "title")}
          </Button>
          {accessLocked && <AccessLock companyId={companyId} surface={`round-vehicle-${dep.deploymentId}`} variant="mark" />}
        </div>
      )}
    </div>
  );
}

export function FounderVehicleAcceptanceCard({ companyId, roundId, roundName, accessLocked = false }: { companyId: string; roundId: string; roundName: string; accessLocked?: boolean }) {
  const q = useQuery<DeploymentsResponse>({
    queryKey: ["/api/founder/companies", companyId, "vehicle-deployments"],
    enabled: !!companyId,
    queryFn: async () => (await apiRequest("GET", `/api/founder/companies/${encodeURIComponent(companyId)}/vehicle-deployments`)).json(),
  });
  const g = useGuidance(KEYS, { audience: "founder" });
  const deps = (q.data?.deployments ?? []).filter((d) => d.facts?.roundId === roundId);
  if (deps.length === 0 || g.status === "loading") return null;
  return (
    <Card data-testid="card-vehicle-acceptance">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{read(g, `${P}.what`, "title")}</CardTitle>
        <p className="text-sm text-muted-foreground">{read(g, `${P}.what`, "body")}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {deps.map((d) => <DeploymentAcceptance key={d.deploymentId} dep={d} g={g} companyId={companyId} roundName={roundName} accessLocked={accessLocked} />)}
      </CardContent>
    </Card>
  );
}
