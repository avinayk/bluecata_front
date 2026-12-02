/**
 * MSPV Wave 2 · G5 · W2-09 · the term line in the vehicle header.
 *
 * Props: spvId (required), className (optional). The component reads the term
 * view itself (GET /api/partner/me/spv/:spvId/term) and shows nothing when the
 * vehicle is not managed or the viewer may not read the term. The sentence is
 * the guidance record the server names; the dates are the stored milestones
 * and the dates derived from them. While only a backfilled administrative
 * default governs the administration term, its guidance sentence is shown too.
 */
import { GuidanceText } from "@/lib/guidance";
import { useTermResponse } from "./termApi";

export interface TermHeaderLineProps {
  spvId: string;
  className?: string;
}

export default function TermHeaderLine({ spvId, className }: TermHeaderLineProps) {
  const q = useTermResponse(spvId);
  if (q.isPending || q.isError || !q.data?.term) return null;
  const { term } = q.data;
  const administrationCycles = Array.isArray(q.data.administrationCycles) ? q.data.administrationCycles : [];
  const defaultPending = administrationCycles.some((c) => c.defaultPendingDeclaration && !c.ended);
  return (
    <div className={className} data-testid="term-header-line">
      <p className="text-sm" data-testid="term-header-state">
        <GuidanceText k={term.guidanceKey} audience="partner" />
        {term.termEnd ? <span className="ml-2 font-medium" data-testid="term-header-end">{term.termEnd}</span> : null}
      </p>
      {defaultPending ? (
        <p className="text-sm" data-testid="term-header-default-pending"><GuidanceText k="term.admin_term.backfill_default" audience="partner" /></p>
      ) : null}
    </div>
  );
}
