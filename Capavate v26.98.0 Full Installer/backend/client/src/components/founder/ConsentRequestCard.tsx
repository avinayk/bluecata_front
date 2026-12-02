/**
 * MSPV Wave 3 · G3 · W3-05 · the founder's consent request card for the round page.
 *
 * Mounted in `client/src/pages/founder/RoundDetail.tsx` (the round page's owner wires it):
 *   import { ConsentRequestCard } from "@/components/founder/ConsentRequestCard";
 *   <ConsentRequestCard companyId={round.data.companyId} roundId={round.data.id} />
 *
 * Reads GET /api/founder/companies/:companyId/consent-requests, raises POST .../consent-requests and withdraws POST
 * .../consent-requests/:id/withdraw. The founder asks a category; the vehicle's own settings decide how each vehicle answers,
 * and the founder cannot set how a vehicle votes. Each vehicle line states what happened to the request for that vehicle,
 * the mode the vehicle answers in (its approved title, pre-flight acceptance), and the result once voting has ended.
 * Every sentence is a guidance record.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AccessLock } from "@/components/founder/AccessLock"; /* API W3 B: the lock block of the read-only mode */
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, guidanceTitle, useGuidance } from "@/lib/guidance";
import { describeFailure } from "@/lib/failureMessage";
import { fmtLocaleDate } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RefusalNote } from "@/components/vote/RefusalNote";

interface VehicleLineView {
  spvId: string;
  mode: string;
  outcome: "vote_created" | "proxied" | "thresholds_missing" | "no_electorate";
  voteId: string | null;
  voteStatus?: string | null;
  result?: "for" | "against" | "not_met" | "proxied" | null;
}
interface RequestView {
  id: string;
  companyId: string;
  roundId: string | null;
  category: "ordinary" | "special";
  question: string;
  closesAt: string;
  status: "open" | "closed" | "withdrawn";
}
export interface ConsentRequestsAnswer { ok: true; requests: Array<{ request: RequestView; lines: VehicleLineView[] }> }
interface DisclosureAnswer { ok: true; vehicles: Array<{ spvId: string; spvName: string }> }

const OUTCOMES = ["vote_created", "proxied", "thresholds_missing", "no_electorate"] as const;
/* The vote modes a vehicle line can carry (voteStore); the issuer sees each vehicle's mode by its approved title (pre-flight W3-05 acceptance). */
const MODES = ["lp_ballot", "mirror_similarly_situated", "company_proxy_pending", "proxied", "sponsor_discretion", "proxied_to_lead"] as const;

export function ConsentRequestCard({ companyId, roundId, accessLocked = false }: { companyId: string; roundId?: string; accessLocked?: boolean }) {
  const qc = useQueryClient();
  const base = `/api/founder/companies/${encodeURIComponent(companyId)}`;
  const [question, setQuestion] = useState("");
  const [category, setCategory] = useState<"ordinary" | "special">("ordinary");
  const [closesOn, setClosesOn] = useState("");
  const requests = useQuery<ConsentRequestsAnswer>({ queryKey: [base, "consent-requests"], queryFn: async () => (await apiRequest("GET", `${base}/consent-requests`)).json() });
  const vehicles = useQuery<DisclosureAnswer>({ queryKey: [base, "vehicle-disclosure"], queryFn: async () => (await apiRequest("GET", `${base}/vehicle-disclosure`)).json() });
  const words = useGuidance([...OUTCOMES.map((o) => `consent_request.ui.outcome.${o}`), ...MODES.map((m) => `vote.mode.${m}`)], { audience: "founder" });
  const refresh = () => qc.invalidateQueries({ queryKey: [base, "consent-requests"] });
  const raise = useMutation({
    mutationFn: async () => (await apiRequest("POST", `${base}/consent-requests`, {
      question, category, roundId: roundId ?? undefined, closesAt: closesOn ? new Date(`${closesOn}T23:59:59`).toISOString() : "",
    })).json(),
    onSuccess: () => { setQuestion(""); setClosesOn(""); void refresh(); },
  });
  const withdraw = useMutation({
    mutationFn: async (id: string) => (await apiRequest("POST", `${base}/consent-requests/${encodeURIComponent(id)}/withdraw`, {})).json(),
    onSuccess: () => void refresh(),
  });
  const nameOf = (spvId: string) => vehicles.data?.vehicles.find((v) => v.spvId === spvId)?.spvName || spvId;
  const none = vehicles.isSuccess && vehicles.data.vehicles.length === 0;
  return (
    <Card data-testid="consent-request-card">
      <CardHeader><CardTitle className="text-base"><GuidanceText k="consent_request.ui.heading" audience="founder" /></CardTitle></CardHeader>
      <CardContent>
        {accessLocked && <AccessLock companyId={companyId} surface="round-consent-request" variant="inline" />}
        <p className="text-xs text-muted-foreground" data-testid="consent-request-what"><GuidanceText k="consent_request.what" audience="founder" /></p>
        <p className="text-xs text-muted-foreground mt-1"><GuidanceText k="consent_request.category" audience="founder" /></p>
        {none ? <p className="text-sm mt-3" data-testid="consent-request-no-vehicles"><GuidanceText k="consent_request.ui.no_vehicles" audience="founder" /></p> : (
          <div className="mt-3" data-testid="consent-request-form">
            <label className="text-xs block"><GuidanceText k="consent_request.ui.question_label" audience="founder" />
              <Input value={question} onChange={(e) => setQuestion(e.target.value)} data-testid="consent-request-question" />
            </label>
            <label className="text-xs block mt-2"><GuidanceText k="consent_request.ui.category_label" audience="founder" />
              <select className="block border rounded px-2 py-1 text-sm" value={category} onChange={(e) => setCategory(e.target.value as "ordinary" | "special")} data-testid="consent-request-category">
                <option value="ordinary"><GuidanceText k="vote.ui.category.ordinary" audience="founder" /></option>
                <option value="special"><GuidanceText k="vote.ui.category.special" audience="founder" /></option>
              </select>
            </label>
            <label className="text-xs block mt-2"><GuidanceText k="consent_request.ui.closes_label" audience="founder" />
              <Input type="date" value={closesOn} onChange={(e) => setClosesOn(e.target.value)} data-testid="consent-request-closes" />
            </label>
            <Button className="mt-2" disabled={raise.isPending || accessLocked} onClick={() => raise.mutate()} data-testid="consent-request-raise"><GuidanceText k="consent_request.ui.raise_action" audience="founder" /></Button>
            <RefusalNote error={raise.error} audience="founder" testid="consent-request-refusal" />
          </div>
        )}
        <div className="mt-4">
          {requests.isError ? <p role="alert" className="text-sm" data-testid="consent-requests-error">{describeFailure(requests.error, "read")}</p>
            : requests.isSuccess && requests.data.requests.length === 0 ? <p className="text-sm" data-testid="consent-requests-empty"><GuidanceText k="consent_request.ui.empty" audience="founder" /></p>
            : (requests.data?.requests ?? []).map(({ request, lines }) => (
              <div key={request.id} className="border rounded p-3 mb-2" data-testid={`consent-request-${request.id}`}>
                <div className="flex gap-3 items-baseline flex-wrap">
                  <span className="text-xs text-muted-foreground" data-testid="consent-request-status"><GuidanceText k={`consent_request.ui.status.${request.status}`} audience="founder" /></span>
                  <span className="text-xs text-muted-foreground"><GuidanceText k={`vote.ui.category.${request.category}`} audience="founder" /></span>
                  <span className="text-xs text-muted-foreground"><GuidanceText k="vote.ui.founder.closes" audience="founder" vars={{ date: fmtLocaleDate(request.closesAt) }} /></span>
                </div>
                <p className="text-sm mt-1">{request.question}</p>
                {lines.length > 0 ? (
                  <ul className="mt-2 text-xs space-y-1" data-testid="consent-request-lines">
                    {lines.map((l) => (
                      <li key={`${request.id}-${l.spvId}`} data-testid={`consent-request-line-${l.spvId}`}>
                        <GuidanceText k="consent_request.ui.line" audience="founder" vars={{ vehicle: nameOf(l.spvId), outcome: guidanceBody(words, `consent_request.ui.outcome.${l.outcome}`) }} />
                        {l.result ? <> <strong data-testid="consent-request-line-result"><GuidanceText k={`vote.ui.result.${l.result}`} audience="founder" /></strong></> : null}
                        {l.mode ? <span className="block text-muted-foreground" data-testid={`consent-request-line-mode-${l.spvId}`}><GuidanceText k="vote.ui.founder.mode" audience="founder" vars={{ mode: guidanceTitle(words, `vote.mode.${l.mode}`) }} /></span> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {request.status === "open" ? (
                  <Button className="mt-2" variant="outline" disabled={withdraw.isPending || accessLocked} onClick={() => withdraw.mutate(request.id)} data-testid="consent-request-withdraw"><GuidanceText k="consent_request.ui.withdraw_action" audience="founder" /></Button>
                ) : null}
              </div>
            ))}
          <RefusalNote error={withdraw.error} audience="founder" testid="consent-request-withdraw-refusal" />
        </div>
      </CardContent>
    </Card>
  );
}

export default ConsentRequestCard;
