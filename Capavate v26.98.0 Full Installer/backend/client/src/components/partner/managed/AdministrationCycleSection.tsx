/**
 * MSPV Wave 2 · G5 · W2-09 · the Administration cycle section of the Operations
 * panel: each cycle with its dates, frozen months and notice offsets, the
 * notices already sent, the sponsor decision, and the two sponsor actions:
 * record the decision (renew, in house or handover) and declare the real term
 * of a cycle with its evidence document. A cycle that still rests on a
 * backfilled administrative default is marked as pending declaration and sends
 * no notices. Figures are stored milestones; sentences are guidance records.
 */
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GuidanceText } from "@/lib/guidance";
import { managedJson } from "./managedApi";
import ReadUnavailable from "./ReadUnavailable";
import TermErrorText from "./TermErrorText";
import { termQueryKey, useTermResponse, type AdminDecisionKey } from "./termApi";
import type { OperationsSectionProps } from "./operationsSections";

const DECISIONS: ReadonlyArray<{ key: AdminDecisionKey; label: string }> = [
  { key: "renew", label: "Renew" },
  { key: "in_house", label: "In house" },
  { key: "handover", label: "Handover" },
];

export function parseOffsets(text: string): number[] {
  return text.split(",").map((s) => s.trim()).filter((s) => s.length > 0).map((s) => Number(s));
}

export default function AdministrationCycleSection({ spvId, canWrite, onChanged, can }: OperationsSectionProps) {
  const qc = useQueryClient();
  const q = useTermResponse(spvId);
  const allowed = can ? can("admin_term_decision") : canWrite;
  const refresh = () => { void qc.invalidateQueries({ queryKey: termQueryKey(spvId) }); onChanged?.(); };
  const [decision, setDecision] = useState<AdminDecisionKey>("renew");
  const [decisionReason, setDecisionReason] = useState("");
  const [evidence, setEvidence] = useState("");
  const [months, setMonths] = useState("");
  const [offsets, setOffsets] = useState("");
  const [declareReason, setDeclareReason] = useState("");
  const decide = useMutation({
    mutationFn: () => managedJson("POST", `/api/partner/me/spv/${spvId}/term/administration-decision`, { decision, reason: decisionReason.trim() }),
    onSuccess: () => { setDecisionReason(""); refresh(); },
  });
  const declare = useMutation({
    mutationFn: () => managedJson("POST", `/api/partner/me/spv/${spvId}/term/administration-declare`, { evidenceDocumentInstanceId: evidence.trim(), months: Number(months), offsets: parseOffsets(offsets), reason: declareReason.trim() }),
    onSuccess: () => { setEvidence(""); setMonths(""); setOffsets(""); setDeclareReason(""); refresh(); },
  });
  if (q.isPending) return null;
  if (q.isError || !q.data) return <section data-testid="administration-cycle-section"><ReadUnavailable error={q.error} onRetry={() => { void q.refetch(); }} testId="administration-cycle-unavailable" /></section>;
  const cycles = q.data.administrationCycles;
  if (cycles.length === 0) return null;
  // The decision and declaration act on the cycle the server acts on, never on a renewal that has not begun.
  const current = cycles.find((c) => c.cycle === q.data.currentCycle) ?? null;

  return (
    <section className="space-y-3" data-testid="administration-cycle-section">
      <h3 className="text-base font-semibold">Administration cycle</h3>
      <table className="w-full text-sm" data-testid="admin-cycles">
        <thead><tr className="text-left text-xs"><th className="pr-2">Cycle</th><th className="pr-2">Starts</th><th className="pr-2">Ends</th><th className="pr-2">Months</th><th className="pr-2">Notice offsets in days</th><th className="pr-2">Notices</th><th>Decision</th></tr></thead>
        <tbody>
          {cycles.map((c) => (
            <tr key={c.cycle} className="border-t align-top" data-testid={`admin-cycle-${c.cycle}`}>
              <td className="pr-2">{c.cycle}{c.cycle === q.data.nextCycle && c.cycle !== q.data.currentCycle ? <span className="block text-xs" data-testid={`admin-cycle-next-${c.cycle}`}><GuidanceText k="term.admin_term.next_cycle" audience="partner" /></span> : null}</td><td className="pr-2">{c.startsOn}</td><td className="pr-2">{c.endsOn}</td><td className="pr-2">{c.months}</td>
              <td className="pr-2">{c.offsets.join(", ")}</td>
              <td className="pr-2" data-testid={`admin-cycle-notices-${c.cycle}`}>
                {c.noticeSchedule.length === 0 ? "None" : (
                  <ul>
                    {c.noticeSchedule.map((n) => (
                      <li key={n.offsetDays} data-testid={`admin-notice-${c.cycle}-${n.offsetDays}`}>
                        {n.dueOn}: <GuidanceText k={`term.admin_notice.state.${n.state}`} audience="partner" />{n.sentAt ? ` ${n.sentAt.slice(0, 10)}` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </td>
              <td>{c.decision ? `${c.decision.replace(/_/g, " ")} on ${c.decisionRecordedOn ?? ""}` : "Not decided"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {cycles.some((c) => c.defaultPendingDeclaration && !c.ended) ? (
        <p className="text-sm" data-testid="admin-default-pending"><GuidanceText k="term.admin_term.backfill_default" audience="partner" /></p>
      ) : null}
      {q.data.openItems.some((i) => i.kind === "administration_decision_pending") ? (
        <p className="text-sm" data-testid="admin-decision-prompt"><GuidanceText k="term.admin_term.decision" audience="partner" /></p>
      ) : null}

      {allowed && current && !current.ended && !current.decision ? (
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); decide.mutate(); }} className="flex flex-wrap items-end gap-2" data-testid="admin-decision-form">
          <label className="text-xs"><span className="block">Decision for cycle {current.cycle}</span>
            <select className="h-9 rounded-md border px-2 text-sm" value={decision} onChange={(e) => setDecision(e.target.value as AdminDecisionKey)} data-testid="admin-decision-select">
              {DECISIONS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
            </select>
          </label>
          <label className="text-xs"><span className="block">Reason</span><Input className="h-9" value={decisionReason} onChange={(e) => setDecisionReason(e.target.value)} data-testid="admin-decision-reason" /></label>
          <Button type="submit" size="sm" disabled={decide.isPending} data-testid="admin-decision-submit">Record decision</Button>
        </form>
      ) : null}
      <TermErrorText error={decide.error} />

      {allowed && current && !current.ended ? (
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); declare.mutate(); }} className="flex flex-wrap items-end gap-2" data-testid="admin-declare-form">
          <label className="text-xs"><span className="block">Evidence document instance</span><Input className="h-9" value={evidence} onChange={(e) => setEvidence(e.target.value)} data-testid="admin-declare-evidence" /></label>
          <label className="text-xs"><span className="block">Months</span><Input className="h-9 w-24" inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} data-testid="admin-declare-months" /></label>
          <label className="text-xs"><span className="block">Notice offsets in days, comma separated</span><Input className="h-9" value={offsets} onChange={(e) => setOffsets(e.target.value)} data-testid="admin-declare-offsets" /></label>
          <label className="text-xs"><span className="block">Reason</span><Input className="h-9" value={declareReason} onChange={(e) => setDeclareReason(e.target.value)} data-testid="admin-declare-reason" /></label>
          <Button type="submit" size="sm" disabled={declare.isPending} data-testid="admin-declare-submit">Declare administration term</Button>
        </form>
      ) : null}
      <TermErrorText error={declare.error} />
      {declare.isSuccess ? <p className="text-sm" data-testid="admin-declared"><GuidanceText k="term.admin_term.declared" audience="partner" /></p> : null}
    </section>
  );
}
