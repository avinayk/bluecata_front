/**
 * MSPV Wave 3 · G3 · W3-05 · the sponsor's votes for one vehicle, at /collective/partner/spvs/:id/votes.
 *
 * Reads GET /api/partner/me/spv/:spvId/votes (the vehicle's voting settings and every vote on a company matter) and carries the
 * sponsor's four actions: open an investor ballot (and confirm or raise the category), record whether a matter is material for
 * a vehicle that follows the company by proxy, cast the vehicle's vote, and turn investor pass-through on or off before any
 * investor has committed. Each action is a managing-partner action: the server refuses anyone else with a guidance record and
 * this page states that refusal. The tally is the server's own; this page does no arithmetic on it. Every sentence is a guidance
 * record; money is shown through the shared money formatter.
 */
import { useState } from "react";
import { useParams } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import { describeFailure } from "@/lib/failureMessage";
import { formatMinorOrUnavailable } from "@/lib/moneyDisplay";
import { fmtLocaleDate } from "@/lib/format";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { RefusalNote } from "@/components/vote/RefusalNote";
import { useVehicleCapabilities } from "@/components/partner/managed/useVehicleCapabilities"; /* W2-12: what the acting firm may do here */
import { isManagingPartner, useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";

type Choice = "for" | "against" | "abstain";
type Category = "ordinary" | "special";
export interface VehicleVote {
  id: string;
  spvId: string;
  category: Category;
  mode: "lp_ballot" | "mirror_similarly_situated" | "company_proxy_pending" | "proxied" | "sponsor_discretion" | "proxied_to_lead";
  status: "pending_open" | "open" | "closed" | "cast" | "withdrawn";
  question: string;
  electorate: { count: number; totalWeightMinor: number; currency: string } | null;
  ballotsCast: number;
  tally: { forMinor: number; againstMinor: number; abstainMinor: number; totalMinor: number; thresholdPct: number; quorumPct: number; sourceRefs: string[] } | null;
  result: "for" | "against" | "not_met" | "proxied" | null;
  vehicleCast: Choice | null;
  closesAt: string;
  sourceRefs: string[];
}
export interface VotesAnswer {
  ok: true;
  policy: { managed: boolean; portfolioVotePolicy: string; lpPassThrough: boolean };
  votes: VehicleVote[];
}

const CHOICES: readonly Choice[] = ["for", "against", "abstain"];
const PORTFOLIO_POLICIES = ["administrator_as_similarly_situated", "proxy_company_non_material", "proxy_lead_investor"] as const;

/* Fix round 1 (review C6): the forms the server would refuse are not offered. Opening, materiality and casting need the
   sponsor-only capability `vehicle_vote` and a managing partner; a scoped administrator or an associate seat reads only. */
function VoteCard({ vote, base, currency, canWrite }: { vote: VehicleVote; base: string; currency: string; canWrite: boolean }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: [base] });
  const [category, setCategory] = useState<Category>(vote.category);
  const [reason, setReason] = useState("");
  const [choice, setChoice] = useState<Choice>("for");
  const [evidence, setEvidence] = useState("");
  const [authority, setAuthority] = useState("");
  const post = (action: string, body: Record<string, unknown>) => async () => (await apiRequest("POST", `${base}/votes/${encodeURIComponent(vote.id)}/${action}`, body)).json();
  const open = useMutation({ mutationFn: post("open", { category, reason: reason || undefined }), onSuccess: refresh });
  const materiality = useMutation({
    mutationFn: async (m: "material" | "non_material") => post("materiality", { materiality: m, reason: reason || undefined })(),
    onSuccess: refresh,
  });
  const cast = useMutation({
    mutationFn: post("cast", {
      ...(vote.mode === "lp_ballot" ? {} : vote.mode === "proxied_to_lead" ? { leadInstruction: choice } : { choice }),
      evidenceRef: evidence || undefined, reason: reason || undefined, authorityRef: authority || undefined,
    }),
    onSuccess: refresh,
  });
  const canCast = canWrite && !vote.vehicleCast && ((vote.mode === "lp_ballot" && vote.status === "closed")
    || ((vote.mode === "mirror_similarly_situated" || vote.mode === "sponsor_discretion" || vote.mode === "proxied_to_lead") && vote.status === "open"));
  const money = (minor: number) => formatMinorOrUnavailable(minor, currency);
  return (
    <Card className="mb-3" data-testid={`vehicle-vote-${vote.id}`}>
      <CardContent className="p-4">
        <div className="flex items-baseline gap-3 flex-wrap">
          <span className="text-xs text-muted-foreground"><GuidanceText k={`vote.ui.category.${vote.category}`} audience="partner" /></span>
          <span className="text-xs text-muted-foreground" data-testid="vehicle-vote-status"><GuidanceText k={`vote.ui.status.${vote.status}`} audience="partner" /></span>
          {vote.result ? <span className="text-xs font-medium" data-testid="vehicle-vote-result"><GuidanceText k={`vote.ui.result.${vote.result}`} audience="partner" /></span> : null}
        </div>
        <p className="text-sm mt-2" data-testid="vehicle-vote-question">{vote.question}</p>
        <p className="text-xs text-muted-foreground mt-1" data-testid="vehicle-vote-mode"><GuidanceText k={`vote.mode.${vote.mode}`} audience="partner" /></p>
        <p className="text-xs text-muted-foreground mt-1"><GuidanceText k="vote.ui.partner.closes" audience="partner" vars={{ date: fmtLocaleDate(vote.closesAt) }} /></p>
        {vote.electorate && vote.mode === "lp_ballot" ? (
          <p className="text-xs mt-1" data-testid="vehicle-vote-ballots">
            <GuidanceText k="vote.ui.partner.ballots" audience="partner" vars={{ count: vote.ballotsCast, electorate: vote.electorate.count }} />
          </p>
        ) : null}
        {vote.tally ? (
          <p className="text-xs mt-1" data-testid="vehicle-vote-tally">
            <GuidanceText
              k="vote.ui.partner.tally"
              audience="partner"
              vars={{
                for: money(vote.tally.forMinor), against: money(vote.tally.againstMinor), abstain: money(vote.tally.abstainMinor),
                total: money(vote.tally.totalMinor), threshold: vote.tally.thresholdPct, quorum: vote.tally.quorumPct,
              }}
            />
          </p>
        ) : null}
        {vote.vehicleCast ? (
          <p className="text-xs mt-1" data-testid="vehicle-vote-cast"><GuidanceText k={`vote.ui.choice.${vote.vehicleCast}`} audience="partner" /></p>
        ) : null}

        {canWrite && vote.mode === "lp_ballot" && vote.status === "pending_open" ? (
          <div className="mt-3" data-testid="vehicle-vote-open-form">
            <label className="text-xs block"><GuidanceText k="vote.ui.partner.category_label" audience="partner" />
              <select className="block border rounded px-2 py-1 text-sm" value={category} onChange={(e) => setCategory(e.target.value as Category)} data-testid="vehicle-vote-category">
                <option value="ordinary"><GuidanceText k="vote.ui.category.ordinary" audience="partner" /></option>
                <option value="special"><GuidanceText k="vote.ui.category.special" audience="partner" /></option>
              </select>
            </label>
            <label className="text-xs block mt-2"><GuidanceText k="vote.ui.partner.reason_label" audience="partner" />
              <Input value={reason} onChange={(e) => setReason(e.target.value)} data-testid="vehicle-vote-reason" />
            </label>
            <Button className="mt-2" disabled={open.isPending} onClick={() => open.mutate()} data-testid="vehicle-vote-open"><GuidanceText k="vote.ui.partner.open_action" audience="partner" /></Button>
            <RefusalNote error={open.error} audience="partner" testid="vehicle-vote-refusal" />
          </div>
        ) : null}

        {canWrite && vote.mode === "company_proxy_pending" && vote.status === "open" ? (
          <div className="mt-3" data-testid="vehicle-vote-materiality-form">
            <label className="text-xs block"><GuidanceText k="vote.ui.partner.reason_label" audience="partner" />
              <Input value={reason} onChange={(e) => setReason(e.target.value)} data-testid="vehicle-vote-reason" />
            </label>
            <div className="flex gap-2 mt-2">
              <Button disabled={materiality.isPending} onClick={() => materiality.mutate("non_material")} data-testid="vehicle-vote-non-material"><GuidanceText k="vote.ui.partner.non_material" audience="partner" /></Button>
              <Button variant="outline" disabled={materiality.isPending} onClick={() => materiality.mutate("material")} data-testid="vehicle-vote-material"><GuidanceText k="vote.ui.partner.material" audience="partner" /></Button>
            </div>
            <RefusalNote error={materiality.error} audience="partner" testid="vehicle-vote-refusal" />
          </div>
        ) : null}

        {canCast ? (
          <div className="mt-3" data-testid="vehicle-vote-cast-form">
            {vote.mode !== "lp_ballot" ? (
              <label className="text-xs block"><GuidanceText k={vote.mode === "proxied_to_lead" ? "vote.ui.partner.lead_label" : "vote.ui.partner.choice_label"} audience="partner" />
                <select className="block border rounded px-2 py-1 text-sm" value={choice} onChange={(e) => setChoice(e.target.value as Choice)} data-testid="vehicle-vote-choice">
                  {(vote.mode === "proxied_to_lead" ? CHOICES : CHOICES.filter((c) => c !== "abstain")).map((c) => <option key={c} value={c}><GuidanceText k={`vote.ui.choice.${c}`} audience="partner" /></option>)}
                </select>
              </label>
            ) : null}
            {vote.mode !== "lp_ballot" ? (
              <label className="text-xs block mt-2"><GuidanceText k="vote.ui.partner.evidence_label" audience="partner" />
                <Input value={evidence} onChange={(e) => setEvidence(e.target.value)} data-testid="vehicle-vote-evidence" />
              </label>
            ) : null}
            {vote.mode === "sponsor_discretion" ? (
              <label className="text-xs block mt-2"><GuidanceText k="vote.ui.partner.authority_label" audience="partner" />
                <Input value={authority} onChange={(e) => setAuthority(e.target.value)} data-testid="vehicle-vote-authority" />
              </label>
            ) : null}
            <label className="text-xs block mt-2"><GuidanceText k="vote.ui.partner.reason_label" audience="partner" />
              <Input value={reason} onChange={(e) => setReason(e.target.value)} data-testid="vehicle-vote-reason" />
            </label>
            <Button className="mt-2" disabled={cast.isPending} onClick={() => cast.mutate()} data-testid="vehicle-vote-cast-action"><GuidanceText k="vote.ui.partner.cast_action" audience="partner" /></Button>
            <RefusalNote error={cast.error} audience="partner" testid="vehicle-vote-refusal" />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default function VehicleVotes({ spvId: given }: { spvId?: string }) {
  const params = useParams<{ id?: string }>();
  const spvId = given ?? params?.id ?? "";
  const base = `/api/partner/me/spv/${encodeURIComponent(spvId)}`;
  const qc = useQueryClient();
  const answer = useQuery<VotesAnswer>({ queryKey: [base, "votes"], queryFn: async () => (await apiRequest("GET", `${base}/votes`)).json() });
  const togglePass = useMutation({
    mutationFn: async (enabled: boolean) => (await apiRequest("POST", `${base}/vote-policy`, { lpPassThrough: enabled })).json(),
    onSuccess: () => qc.invalidateQueries({ queryKey: [base] }),
  });
  const policy = answer.data?.policy;
  const capabilities = useVehicleCapabilities(spvId);
  const role = useRequirePartnerRole();
  const managing = !!role.identity && isManagingPartner(role.identity.subRole);
  const canVote = managing && capabilities.can("vehicle_vote");
  const canSetPolicy = managing && capabilities.can("vehicle_vote_policy");
  const policyWords = useGuidance(
    ["vote.ui.partner.yes", "vote.ui.partner.no", ...PORTFOLIO_POLICIES.map((k) => `wizard.portfolio_vote.option.${k}.label`)],
    { audience: "partner" },
  );
  return (
    <>
      <PageHeader title="Votes on company matters" />
      <PageBody>
        <p className="text-sm text-muted-foreground mb-1" data-testid="vehicle-votes-what"><GuidanceText k="vote.what" audience="partner" /></p>
        <p className="text-xs text-muted-foreground mb-1"><GuidanceText k="vote.pass_through.what" audience="partner" /></p>
        <p className="text-xs text-muted-foreground mb-4" data-testid="vehicle-votes-formula"><GuidanceText k="vote.formula.written_all_units" audience="partner" /></p>
        {answer.isLoading ? null : answer.isError ? (
          <p role="alert" className="text-sm" data-testid="vehicle-votes-error">{describeFailure(answer.error, "read")}</p>
        ) : (
          <>
            {policy ? (
              <Card className="mb-4" data-testid="vehicle-votes-policy">
                <CardContent className="p-4">
                  <h2 className="text-sm font-semibold"><GuidanceText k="vote.ui.partner.policy_heading" audience="partner" /></h2>
                  <p className="text-xs mt-1" data-testid="vehicle-votes-policy-summary">
                    <GuidanceText
                      k="vote.ui.partner.policy_summary"
                      audience="partner"
                      vars={{ policy: guidanceBody(policyWords, `wizard.portfolio_vote.option.${policy.portfolioVotePolicy}.label`) }}
                    />{" "}
                    <GuidanceText
                      k="vote.ui.partner.pass_through_state"
                      audience="partner"
                      vars={{ answer: guidanceBody(policyWords, policy.lpPassThrough ? "vote.ui.partner.yes" : "vote.ui.partner.no") }}
                    />
                  </p>
                  {policy.managed && canSetPolicy ? (
                    <Button className="mt-2" variant="outline" disabled={togglePass.isPending} onClick={() => togglePass.mutate(!policy.lpPassThrough)} data-testid="vehicle-votes-pass-through-toggle">
                      <GuidanceText k={policy.lpPassThrough ? "vote.ui.partner.pass_through_disable" : "vote.ui.partner.pass_through_enable"} audience="partner" />
                    </Button>
                  ) : null}
                  <RefusalNote error={togglePass.error} audience="partner" testid="vehicle-votes-policy-refusal" />
                </CardContent>
              </Card>
            ) : null}
            {(answer.data?.votes ?? []).length === 0 ? (
              <p className="text-sm" data-testid="vehicle-votes-empty"><GuidanceText k="vote.ui.partner.empty" audience="partner" /></p>
            ) : (
              (answer.data?.votes ?? []).map((v) => <VoteCard key={v.id} vote={v} base={base} currency={v.electorate?.currency ?? ""} canWrite={canVote} />)
            )}
          </>
        )}
      </PageBody>
    </>
  );
}
