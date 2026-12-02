/**
 * MSPV Wave 2 · G5 · W2-09 · the Term section of the Operations panel: the
 * state of the vehicle term with its stored dates, the milestones in the order
 * they were recorded, the open items, and the two sponsor actions: declare the
 * term end (for the other option) and record an extension with its executed
 * resolution document. Dates and counts come from the server; every sentence is
 * a guidance record the server names.
 */
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GuidanceText } from "@/lib/guidance";
import { managedJson } from "./managedApi";
import ReadUnavailable from "./ReadUnavailable";
import TermErrorText from "./TermErrorText";
import { termQueryKey, useTermResponse } from "./termApi";
import type { OperationsSectionProps } from "./operationsSections";

export default function TermSection({ spvId, canWrite, onChanged, can }: OperationsSectionProps) {
  const qc = useQueryClient();
  const q = useTermResponse(spvId);
  const allowed = (capability: string) => (can ? can(capability) : canWrite);
  const refresh = () => { void qc.invalidateQueries({ queryKey: termQueryKey(spvId) }); onChanged?.(); };
  const [endDate, setEndDate] = useState("");
  const [endEvidence, setEndEvidence] = useState("");
  const [endReason, setEndReason] = useState("");
  const [resolution, setResolution] = useState("");
  const [extReason, setExtReason] = useState("");
  const declare = useMutation({
    mutationFn: () => managedJson("POST", `/api/partner/me/spv/${spvId}/term/declare-end`, { termEndDate: endDate, evidenceDocumentInstanceId: endEvidence.trim(), reason: endReason.trim() }),
    onSuccess: () => { setEndDate(""); setEndEvidence(""); setEndReason(""); refresh(); },
  });
  const extend = useMutation({
    mutationFn: () => managedJson("POST", `/api/partner/me/spv/${spvId}/term/extend`, { resolutionDocumentInstanceId: resolution.trim(), reason: extReason.trim() }),
    onSuccess: () => { setResolution(""); setExtReason(""); refresh(); },
  });
  if (q.isPending) return null;
  if (q.isError || !q.data) return <section data-testid="term-section"><ReadUnavailable error={q.error} onRetry={() => { void q.refetch(); }} testId="term-unavailable" /></section>;
  const { term, openItems, milestones, extension } = q.data;
  const canDeclare = allowed("term_declare_end") && term.state !== "not_started" && term.notEntered && term.optionKey === "other";
  // The server decides: an eligible running term may be extended before the option window opens.
  const canExtend = allowed("term_extension") && extension.canExtend;

  return (
    <section className="space-y-3" data-testid="term-section">
      <h3 className="text-base font-semibold">Term</h3>
      <p className="text-sm" data-testid="term-state"><GuidanceText k={term.guidanceKey} audience="partner" /></p>
      <dl className="grid grid-cols-2 gap-x-4 text-sm md:grid-cols-4" data-testid="term-dates">
        <div><dt className="text-xs">Term start</dt><dd data-testid="term-start">{term.termStart ?? "Not recorded"}</dd></div>
        <div><dt className="text-xs">Term end</dt><dd data-testid="term-end">{term.termEnd ?? "No end date"}</dd></div>
        <div><dt className="text-xs">Extension window opens</dt><dd data-testid="term-window-opens">{term.extensionWindowOpensOn ?? "None"}</dd></div>
        <div><dt className="text-xs">Extensions used</dt><dd data-testid="term-extensions">{term.extensionsExercised} of {term.extensionsAllowed}</dd></div>
      </dl>

      {openItems.length > 0 ? (
        <div data-testid="term-open-items">
          <p className="text-sm font-semibold">Open items</p>
          <ul className="list-disc pl-5 text-sm">
            {openItems.map((i) => <li key={`${i.kind}:${i.dueAt ?? ""}`} data-testid={`term-open-${i.kind}`}><GuidanceText k={i.guidanceKey} audience="partner" />{i.dueAt ? ` ${i.dueAt}` : ""}</li>)}
          </ul>
        </div>
      ) : null}

      {canDeclare ? (
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); declare.mutate(); }} className="flex flex-wrap items-end gap-2" data-testid="term-declare-form">
          <label className="text-xs"><span className="block">Term end date</span><Input type="date" className="h-9" value={endDate} onChange={(e) => setEndDate(e.target.value)} data-testid="term-declare-date" /></label>
          <label className="text-xs"><span className="block">Evidence document instance</span><Input className="h-9" value={endEvidence} onChange={(e) => setEndEvidence(e.target.value)} data-testid="term-declare-evidence" /></label>
          <label className="text-xs"><span className="block">Reason</span><Input className="h-9" value={endReason} onChange={(e) => setEndReason(e.target.value)} data-testid="term-declare-reason" /></label>
          <Button type="submit" size="sm" disabled={declare.isPending} data-testid="term-declare-submit">Declare term end</Button>
        </form>
      ) : null}
      <TermErrorText error={declare.error} />

      {canExtend ? (
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); extend.mutate(); }} className="flex flex-wrap items-end gap-2" data-testid="term-extend-form">
          <label className="text-xs"><span className="block">Executed resolution document instance</span><Input className="h-9" value={resolution} onChange={(e) => setResolution(e.target.value)} data-testid="term-extend-resolution" /></label>
          <label className="text-xs"><span className="block">Reason</span><Input className="h-9" value={extReason} onChange={(e) => setExtReason(e.target.value)} data-testid="term-extend-reason" /></label>
          <Button type="submit" size="sm" disabled={extend.isPending} data-testid="term-extend-submit">Record extension</Button>
        </form>
      ) : null}
      {allowed("term_extension") && !extension.canExtend && term.extensionsAllowed > 0 && extension.reasonGuidanceKey ? (
        <p className="text-sm" data-testid="term-extend-unavailable"><GuidanceText k={extension.reasonGuidanceKey} audience="partner" /></p>
      ) : null}
      <TermErrorText error={extend.error} />

      {milestones.length > 0 ? (
        <table className="w-full text-sm" data-testid="term-milestones">
          <thead><tr className="text-left text-xs"><th className="pr-2">Date</th><th className="pr-2">Milestone</th><th className="pr-2">Cycle</th><th>Reason</th></tr></thead>
          <tbody>
            {milestones.map((m) => (
              <tr key={m.id} className="border-t" data-testid={`term-milestone-${m.id}`}>
                <td className="pr-2">{m.effectiveAt.slice(0, 10)}</td><td className="pr-2">{m.kind.replace(/_/g, " ")}</td><td className="pr-2">{m.cycle}</td><td>{m.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}
