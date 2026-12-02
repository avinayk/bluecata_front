/* MSPV W2-02 (Phase 2): prefill from the company's round.
   PrefillPanel sits beside the company question. It lists the chosen company's active rounds from
   GET /prefill-sources and fills the draft from one of them through POST /drafts/:id/prefill. PrefillProvenance
   shows, on the company step and on the review step, which answers came from the round, on which date, and
   which of them the partner has since changed. The values shown are the stored prefill block on the draft. */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText } from "@/lib/guidance";
import { formatMinor } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { apiErrorBody, WZ } from "./api";

export interface PrefillFieldDTO { key: string; value: unknown; edited: boolean; currency?: string }
export interface PrefillBlockDTO { roundId: string; fields: PrefillFieldDTO[]; readAt: string; source: string }
interface PrefillSourceDTO { roundId: string; name: string; currency: string; updatedAt: string | null; fields: PrefillFieldDTO[] }

/* The two reference fields have no wizard question of their own, so they carry their own label here. */
const REFERENCE_LABELS: Record<string, string> = {
  reference_price_exact: "Round price per share, for reference",
  reference_minimum_minor: "Round minimum investment, for reference",
};

/** The stored prefill block on a draft's answers, when there is one. */
export function prefillBlockOf(values: Record<string, unknown>): PrefillBlockDTO | null {
  const p = values.prefill as PrefillBlockDTO | undefined;
  return p && typeof p === "object" && typeof p.roundId === "string" && Array.isArray(p.fields) ? p : null;
}

function shownValue(f: PrefillFieldDTO): string {
  if (f.key === "reference_minimum_minor" && f.currency) return formatMinor(Number(f.value), f.currency);
  return String(f.value ?? "");
}

export function PrefillProvenance({ prefill, fieldLabels }: { prefill: PrefillBlockDTO; fieldLabels: Record<string, string> }) {
  return (
    <div className="mt-3 rounded-md border p-3 text-xs space-y-1" data-testid="wizard-prefill-provenance">
      <p data-testid="wizard-prefill-source-line">
        <GuidanceText k="wizard.prefill.source_date" audience="partner" vars={{ date: prefill.readAt.slice(0, 10) }} />{" "}
        <GuidanceText k="wizard.prefill.source_line" audience="partner" />
      </p>
      <ul className="space-y-1">
        {prefill.fields.map((f) => (
          <li key={f.key} data-testid={`wizard-prefill-field-${f.key}`}>
            {`${REFERENCE_LABELS[f.key] ?? fieldLabels[f.key] ?? f.key}: ${shownValue(f)}`}
            {f.edited ? (
              <span className="ml-2 font-medium" data-testid={`wizard-prefill-edited-${f.key}`}>
                <GuidanceText k="wizard.prefill.edited_label" audience="partner" />{" "}<GuidanceText k="wizard.prefill.edited" audience="partner" />
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {prefill.fields.some((f) => f.key in REFERENCE_LABELS) ? (
        <p><GuidanceText k="wizard.prefill.reference_fields" audience="partner" /></p>
      ) : null}
    </div>
  );
}

export function PrefillPanel({ companyId, disabled, onApply, applyError, applying, prefill, fieldLabels }: {
  companyId: string; disabled: boolean; onApply: (roundId: string) => void; applyError: unknown; applying: boolean;
  prefill: PrefillBlockDTO | null; fieldLabels: Record<string, string>;
}) {
  const sources = useQuery<{ sources: PrefillSourceDTO[] }>({
    queryKey: [`${WZ}/prefill-sources`, companyId],
    queryFn: async () => (await apiRequest("GET", `${WZ}/prefill-sources?companyId=${encodeURIComponent(companyId)}`)).json(),
    retry: false,
  });
  const refusal = sources.isError ? apiErrorBody(sources.error).error : applyError ? apiErrorBody(applyError).error : undefined;
  const list = sources.data?.sources ?? [];
  return (
    <section className="mt-4 rounded-md border p-3 space-y-2 text-sm" data-testid="wizard-prefill">
      <h3 className="font-semibold">Prefill from the company's round</h3>
      <p className="text-xs"><GuidanceText k="wizard.prefill.what" audience="partner" /></p>
      {refusal === "SPV_TARGET_COMPANY_NOT_YOURS" ? (
        <p role="alert" className="text-xs" data-testid="wizard-prefill-refused"><GuidanceText k="wizard.prefill.relationship" audience="partner" /></p>
      ) : refusal ? (
        <p role="alert" className="text-xs" data-testid="wizard-prefill-failed"><GuidanceText k="wizard.prefill.failed" audience="partner" /></p>
      ) : null}
      {sources.isSuccess && list.length === 0 ? (
        <p className="text-xs" data-testid="wizard-prefill-none"><GuidanceText k="wizard.prefill.none" audience="partner" /></p>
      ) : null}
      {list.map((s) => (
        <div key={s.roundId} className="flex flex-wrap items-center justify-between gap-2 text-xs" data-testid={`wizard-prefill-source-${s.roundId}`}>
          <span>{s.name}{s.updatedAt ? `, last updated ${s.updatedAt.slice(0, 10)}` : ""}</span>
          <Button size="sm" variant="outline" disabled={disabled || applying} onClick={() => onApply(s.roundId)} data-testid={`wizard-prefill-apply-${s.roundId}`}>
            {prefill?.roundId === s.roundId ? "Fill in again from this round" : "Fill in from this round"}
          </Button>
        </div>
      ))}
      {prefill ? <PrefillProvenance prefill={prefill} fieldLabels={fieldLabels} /> : null}
      {prefill ? <p className="text-xs" data-testid="wizard-prefill-change-hint"><GuidanceText k="wizard.prefill.change_hint" audience="partner" /></p> : null}
    </section>
  );
}
