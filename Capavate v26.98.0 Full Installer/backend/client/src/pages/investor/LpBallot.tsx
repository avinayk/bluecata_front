/**
 * MSPV Wave 3 · G3 · W3-05 · the investor's ballots at /investor/votes.
 *
 * Reads GET /api/investor/me/votes (the votes of the vehicles the signed-in person has a committed amount in, one row per
 * subject the person may vote as) and casts POST /api/investor/me/votes/:voteId/ballot. The server resolves who is voting from
 * the session; the row's own subject key is sent only to say which of the person's subjects this ballot is for. The person sees
 * their own vote and can change it until the ballot closes; no running tally is shown, and the result appears once voting ends.
 * Every sentence is a guidance record.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import CollapseUnavailableRuns from "@/components/guidance/CollapseUnavailableRuns";
import { describeFailure } from "@/lib/failureMessage";
import { formatMinorOrUnavailable } from "@/lib/moneyDisplay";
import { fmtLocaleDate } from "@/lib/format";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { RefusalNote } from "@/components/vote/RefusalNote";

export type BallotChoice = "for" | "against" | "abstain";
export interface InvestorVote {
  voteId: string;
  spvId: string;
  spvName: string;
  subjectKey: string;
  category: "ordinary" | "special";
  question: string;
  status: "pending_open" | "open" | "closed" | "cast" | "withdrawn";
  opensAt: string | null;
  closesAt: string;
  weightMinor: number;
  currency: string;
  ownChoice: BallotChoice | null;
  ownCastAt: string | null;
  result: "for" | "against" | "not_met" | "proxied" | null;
  sourceRefs: string[];
}

const CHOICES: readonly BallotChoice[] = ["for", "against", "abstain"];

function VoteRow({ vote }: { vote: InvestorVote }) {
  const qc = useQueryClient();
  const [choice, setChoice] = useState<BallotChoice | "">(vote.ownChoice ?? "");
  const cast = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/investor/me/votes/${encodeURIComponent(vote.voteId)}/ballot`, { choice, subjectKey: vote.subjectKey })).json(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/investor/me/votes"] }),
  });
  const choiceWords = useGuidance(CHOICES.map((c) => `vote.ui.choice.${c}`), { audience: "investor" });
  const id = `${vote.voteId}-${vote.subjectKey}`;
  const open = vote.status === "open";
  return (
    <Card className="mb-3" data-testid={`investor-vote-${vote.voteId}`}>
      <CardContent className="p-4">
        <div className="flex items-baseline gap-3 flex-wrap">
          <span className="font-medium text-sm" data-testid="investor-vote-vehicle">{vote.spvName}</span>
          <span className="text-xs text-muted-foreground"><GuidanceText k={`vote.ui.category.${vote.category}`} audience="investor" /></span>
          <span className="text-xs text-muted-foreground" data-testid="investor-vote-status"><GuidanceText k={`vote.ui.status.${vote.status}`} audience="investor" /></span>
        </div>
        <p className="text-sm mt-2" data-testid="investor-vote-question">{vote.question}</p>
        <p className="text-xs text-muted-foreground mt-1">
          <GuidanceText k="vote.ui.ballot.closes" audience="investor" vars={{ date: fmtLocaleDate(vote.closesAt) }} />{" "}
          <GuidanceText k="vote.ui.ballot.weight" audience="investor" vars={{ amount: formatMinorOrUnavailable(vote.weightMinor, vote.currency) }} />
        </p>
        <p className="text-xs mt-2" data-testid="investor-vote-own">
          {vote.ownChoice ? (
            <GuidanceText
              k="vote.ui.ballot.own_choice"
              audience="investor"
              vars={{ choice: guidanceBody(choiceWords, `vote.ui.choice.${vote.ownChoice}`), date: vote.ownCastAt ? fmtLocaleDate(vote.ownCastAt) : "" }}
            />
          ) : (
            <GuidanceText k="vote.ui.ballot.no_choice" audience="investor" />
          )}
        </p>
        {open ? (
          <div className="mt-3">
            <div role="radiogroup" className="flex gap-4 flex-wrap">
              {CHOICES.map((c) => (
                <label key={c} className="text-sm flex items-center gap-1">
                  <input type="radio" name={`ballot-${id}`} value={c} checked={choice === c} onChange={() => setChoice(c)} data-testid={`investor-vote-choice-${c}`} />
                  <GuidanceText k={`vote.ui.choice.${c}`} audience="investor" />
                </label>
              ))}
            </div>
            <Button className="mt-2" disabled={!choice || cast.isPending} onClick={() => cast.mutate()} data-testid="investor-vote-submit">
              <GuidanceText k={vote.ownChoice ? "vote.ui.ballot.recast" : "vote.ui.ballot.submit"} audience="investor" />
            </Button>
            {vote.ownChoice ? <p className="text-xs text-muted-foreground mt-2" data-testid="investor-vote-recast"><GuidanceText k="vote.recast" audience="investor" /></p> : null}
            <p className="text-xs text-muted-foreground mt-1" data-testid="investor-vote-result-hidden"><GuidanceText k="vote.ui.ballot.result_hidden" audience="investor" /></p>
            <RefusalNote error={cast.error} audience="investor" testid="investor-vote-refusal" />
          </div>
        ) : vote.result ? (
          <p className="text-sm mt-2" data-testid="investor-vote-result"><GuidanceText k={`vote.ui.result.${vote.result}`} audience="investor" /></p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default function LpBallot() {
  const votes = useQuery<{ ok: true; votes: InvestorVote[] }>({
    queryKey: ["/api/investor/me/votes"],
    queryFn: async () => (await apiRequest("GET", "/api/investor/me/votes")).json(),
  });
  return (
    <>
      <PageHeader title="Votes" />
      <PageBody>
        <CollapseUnavailableRuns />
        <p className="text-sm text-muted-foreground mb-1" data-testid="investor-votes-what"><GuidanceText k="vote.what" audience="investor" /></p>
        <p className="text-xs text-muted-foreground mb-4"><GuidanceText k="vote.electorate" audience="investor" /></p>
        {votes.isLoading ? null : votes.isError ? (
          <p role="alert" className="text-sm" data-testid="investor-votes-error">{describeFailure(votes.error, "read")}</p>
        ) : (votes.data?.votes ?? []).length === 0 ? (
          <p className="text-sm" data-testid="investor-votes-empty"><GuidanceText k="vote.ui.ballot.empty" audience="investor" /></p>
        ) : (
          <>
            <h2 className="text-sm font-semibold mb-2"><GuidanceText k="vote.ui.ballot.heading" audience="investor" /></h2>
            {(votes.data?.votes ?? []).map((v) => <VoteRow key={`${v.voteId}-${v.subjectKey}`} vote={v} />)}
          </>
        )}
      </PageBody>
    </>
  );
}
