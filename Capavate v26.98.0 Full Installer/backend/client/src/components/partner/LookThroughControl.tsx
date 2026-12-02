/**
 * MSPV Wave 3 · G3 · W3-06 · the sponsor's look-through control for one vehicle.
 *
 * A sponsor-side panel for the vehicle's NAV tab (its owner wires it):
 *   import { LookThroughControl } from "@/components/partner/LookThroughControl";
 *   <LookThroughControl spvId={spvId} canWrite={canWrite && capabilities.can("look_through_policy")} />
 *
 * Reads GET /api/partner/me/spv/:spvId/look-through (the vehicle's rule and, per holding, the permission that governs it and
 * whether investors see it), sets the rule with POST .../look-through-policy, and records a company's agreement for a holding
 * of a company that is not on the platform with POST .../manual-holdings/:lineageId/counterparty-permission, which needs a
 * reference to the evidence. For a company on the platform the company itself decides, so no control is offered here.
 * Every sentence is a guidance record.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import { describeFailure } from "@/lib/failureMessage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RefusalNote } from "@/components/vote/RefusalNote";

type Policy = "none" | "names_only" | "names_and_marks";
type Scope = "names_only" | "names_and_marks";
export interface LookThroughHoldingView {
  holdingIndex: number;
  holdingId: string;
  lineageId: string;
  companyName: string;
  governedBy: "founder" | "counterparty_evidence";
  permission: { status: "active" | "revoked"; scope: Scope } | null;
  state: "shown" | "withheld";
}
export interface LookThroughAnswer { ok: true; policy: Policy; holdings: LookThroughHoldingView[] }

const POLICIES: readonly Policy[] = ["none", "names_only", "names_and_marks"];
const WORDS = [
  ...POLICIES.map((p) => `wizard.look_through.option.${p}.label`),
  "holding.look_through.ui.status.active", "holding.look_through.ui.status.revoked",
  "holding.look_through.ui.scope.names_only", "holding.look_through.ui.scope.names_and_marks",
  "holding.look_through.ui.state.shown", "holding.look_through.ui.state.withheld",
];

function CounterpartyRow({ base, h, canWrite }: { base: string; h: LookThroughHoldingView; canWrite: boolean }) {
  const qc = useQueryClient();
  const [evidence, setEvidence] = useState("");
  const words = useGuidance(WORDS, { audience: "partner" });
  const send = useMutation({
    mutationFn: async (body: { status: "active" | "revoked"; scope: Scope }) =>
      (await apiRequest("POST", `${base}/manual-holdings/${encodeURIComponent(h.lineageId)}/counterparty-permission`, { ...body, evidenceRef: evidence })).json(),
    onSuccess: () => { setEvidence(""); void qc.invalidateQueries({ queryKey: [base, "look-through"] }); },
  });
  const p = h.permission;
  return (
    <div className="mt-2" data-testid={`look-through-counterparty-${h.lineageId}`}>
      <p className="text-xs"><GuidanceText k="holding.look_through.ui.governed.counterparty_evidence" audience="partner" /></p>
      {p ? (
        <p className="text-xs mt-1" data-testid="look-through-permission">
          <GuidanceText
            k="holding.look_through.ui.permission_line"
            audience="partner"
            vars={{ status: guidanceBody(words, `holding.look_through.ui.status.${p.status}`), scope: `, ${guidanceBody(words, `holding.look_through.ui.scope.${p.scope}`)}` }}
          />
        </p>
      ) : null}
      {canWrite ? (<>
      <label className="text-xs block mt-1"><GuidanceText k="holding.look_through.ui.evidence_label" audience="partner" />
        <Input value={evidence} onChange={(e) => setEvidence(e.target.value)} data-testid="look-through-evidence" />
      </label>
      <div className="flex gap-2 flex-wrap mt-2">
        <Button variant="outline" disabled={send.isPending} onClick={() => send.mutate({ status: "active", scope: "names_only" })} data-testid="look-through-grant-names"><GuidanceText k="holding.look_through.ui.grant_names_only" audience="partner" /></Button>
        <Button variant="outline" disabled={send.isPending} onClick={() => send.mutate({ status: "active", scope: "names_and_marks" })} data-testid="look-through-grant-marks"><GuidanceText k="holding.look_through.ui.grant_names_and_marks" audience="partner" /></Button>
        {p?.status === "active" ? <Button variant="outline" disabled={send.isPending} onClick={() => send.mutate({ status: "revoked", scope: p.scope })} data-testid="look-through-counterparty-revoke"><GuidanceText k="holding.look_through.ui.counterparty_revoke" audience="partner" /></Button> : null}
      </div>
      <RefusalNote error={send.error} audience="partner" testid="look-through-counterparty-refusal" />
      </>) : null}
    </div>
  );
}

/* `canWrite` (fix round 1, review C6; made required in fix round 3): the vehicle page's write flag for the acting seat
   (managing partner, associate or BD on the sponsor's page) combined with the sponsor-only capability `look_through_policy`,
   which the server also requires of the writer. Without it the control reads only (policy, states, permissions) and offers
   no form. There is no default: every mount must say which it is. */
export function LookThroughControl({ spvId, canWrite }: { spvId: string; canWrite: boolean }) {
  const qc = useQueryClient();
  const base = `/api/partner/me/spv/${encodeURIComponent(spvId)}`;
  const view = useQuery<LookThroughAnswer>({ queryKey: [base, "look-through"], queryFn: async () => (await apiRequest("GET", `${base}/look-through`)).json() });
  const words = useGuidance(WORDS, { audience: "partner" });
  const setPolicy = useMutation({
    mutationFn: async (policy: Policy) => (await apiRequest("POST", `${base}/look-through-policy`, { policy })).json(),
    onSuccess: () => qc.invalidateQueries({ queryKey: [base, "look-through"] }),
  });
  const [draft, setDraft] = useState<Policy | null>(null);
  const current = view.data?.policy;
  const chosen = draft ?? current ?? "none";
  return (
    <Card data-testid="look-through-control">
      <CardHeader><CardTitle className="text-base"><GuidanceText k="holding.look_through.ui.sponsor_heading" audience="partner" /></CardTitle></CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground" data-testid="look-through-what"><GuidanceText k="holding.look_through.what" audience="partner" /></p>
        {view.isError ? <p role="alert" className="text-sm mt-2" data-testid="look-through-error">{describeFailure(view.error, "read")}</p> : null}
        {current ? (
          <>
            <p className="text-xs mt-2" data-testid="look-through-current">
              <GuidanceText k="holding.look_through.ui.policy_current" audience="partner" vars={{ policy: guidanceBody(words, `wizard.look_through.option.${current}.label`) }} />
            </p>
            {canWrite ? (<>
            <div role="radiogroup" className="mt-2 space-y-1">
              {POLICIES.map((p) => (
                <label key={p} className="text-sm flex items-center gap-2">
                  <input type="radio" name={`look-through-policy-${spvId}`} value={p} checked={chosen === p} onChange={() => setDraft(p)} data-testid={`look-through-policy-${p}`} />
                  <GuidanceText k={`wizard.look_through.option.${p}.label`} audience="partner" />
                </label>
              ))}
            </div>
            <Button className="mt-2" disabled={setPolicy.isPending || chosen === current} onClick={() => setPolicy.mutate(chosen, { onSuccess: () => setDraft(null) })} data-testid="look-through-policy-save"><GuidanceText k="holding.look_through.ui.policy_save" audience="partner" /></Button>
            <RefusalNote error={setPolicy.error} audience="partner" testid="look-through-policy-refusal" />
            </>) : null}
            {view.data!.holdings.length === 0 ? <p className="text-sm mt-3" data-testid="look-through-none-held"><GuidanceText k="holding.look_through.ui.none_held" audience="partner" /></p> : (
              <ul className="mt-3 space-y-3">
                {view.data!.holdings.map((h) => (
                  <li key={h.holdingId} className="border rounded p-3" data-testid={`look-through-holding-${h.holdingIndex}`}>
                    <div className="text-sm" data-testid="look-through-holding-line">
                      <GuidanceText k="holding.look_through.ui.holding_line" audience="partner" vars={{ company: h.companyName, state: guidanceBody(words, `holding.look_through.ui.state.${h.state}`) }} />
                    </div>
                    {h.governedBy === "founder" ? (
                      <p className="text-xs text-muted-foreground mt-1"><GuidanceText k="holding.look_through.ui.governed.founder" audience="partner" /></p>
                    ) : <CounterpartyRow base={base} h={h} canWrite={canWrite} />}
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default LookThroughControl;
