import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText } from "@/lib/guidance";
import { COUNTRIES } from "@/lib/profile/data/countries";
import { GuidanceBlock, GuidanceTitle, ManagedErrorText } from "./managedApi";
import ReadUnavailable from "./ReadUnavailable";
import { SpvSpreadsheetDownload, SpvSpreadsheetNote } from "../SpvSpreadsheetDownload";

interface Props { spvId: string; canWrite: boolean; can?: (capability: string) => boolean; fiscalYear: number | null }
interface Holder { holderRef: string; disposition: string; reasonCategory: string | null; countryCode: string | null; sourceRefs: string[] }
interface Batch {
  id: string; kind: string; complete: boolean; slipCount: number; holders: Holder[]; totals: unknown;
  export: { fiscalYear: number; currency: string; status: string; manifestState: string; cpaReference: string | null };
}
const css = "rounded border bg-background p-2";
function Field({ k, children }: { k: string; children: ReactNode }) {
  return <label className="grid gap-1 text-sm"><span><GuidanceTitle k={k} /></span>{children}</label>;
}
function Review({ batch, base, changed }: { batch: Batch; base: string; changed: () => void }) {
  const [reference, setReference] = useState(""), [name, setName] = useState(""), [date, setDate] = useState("");
  const [decisions, setDecisions] = useState<Record<string, Record<string, string>>>({});
  const mutation = useMutation({
    mutationFn: async () => (await apiRequest("POST", `${base}/tax-slips/${batch.id}/record-review`, {
      cpaReference: reference, reviewerName: name, reviewedAt: new Date(date).toISOString(),
      dispositions: Object.entries(decisions).filter(([, row]) => !!row.disposition).map(([holderRef, row]) => ({ holderRef, ...row })),
    })).json(),
    onSuccess: changed,
  });
  const patch = (holder: string, key: string, value: string) => setDecisions(rows => ({ ...rows, [holder]: { ...rows[holder], [key]: value } }));
  return <form className="space-y-3 rounded border p-3" onSubmit={e => { e.preventDefault(); mutation.mutate(); }} data-testid={`slip-review-${batch.id}`}>
    <GuidanceBlock k="tax.slip.review.what" />
    {batch.holders.map(holder => <fieldset key={holder.holderRef} className="space-y-2 rounded border p-2">
      <legend>{holder.holderRef}</legend>
      <p>{holder.disposition}{holder.reasonCategory ? `: ${holder.reasonCategory}` : ""}</p>
      <details><summary>Evidence</summary><pre className="whitespace-pre-wrap">{JSON.stringify(holder.sourceRefs, null, 2)}</pre></details>
      <Field k="tax.slip.ui.disposition"><select className={css} value={decisions[holder.holderRef]?.disposition ?? ""}
        onChange={e => patch(holder.holderRef, "disposition", e.target.value)}>
        <option value="">Keep recorded classification</option>
        <option value="required_missing">Needs information</option><option value="not_applicable">Not applicable</option>
        <option value="manual_handled">Handled offline</option>
      </select></Field>
      {decisions[holder.holderRef]?.disposition === "not_applicable" && <>
        <GuidanceBlock k="tax.slip.disposition.not_applicable" />
        <Field k="tax.slip.ui.reason_category"><select className={css} required value={decisions[holder.holderRef]?.reasonCategory ?? ""}
          onChange={e => patch(holder.holderRef, "reasonCategory", e.target.value)}>
          <option value="">Choose</option>{["exempt_recipient", "registered_plan", "below_reporting_threshold", "non_reportable_amount_type", "other_documented"]
            .map(category => <option key={category} value={category}>{category.replaceAll("_", " ")}</option>)}
        </select></Field>
      </>}
      {decisions[holder.holderRef]?.disposition === "manual_handled" && <GuidanceBlock k="tax.slip.disposition.manual_handled" />}
      {!!decisions[holder.holderRef]?.disposition && <Field k="tax.slip.ui.reason"><input className={css} value={decisions[holder.holderRef]?.reason ?? ""}
        onChange={e => patch(holder.holderRef, "reason", e.target.value)} /></Field>}
      {holder.reasonCategory === "residency_changed_in_year" && !!decisions[holder.holderRef]?.disposition &&
        <Field k="tax.residency.ui.country"><select required className={css} value={decisions[holder.holderRef]?.countryCode ?? ""}
          onChange={e => patch(holder.holderRef, "countryCode", e.target.value)}>
          <option value="">Choose</option>{COUNTRIES.map(country => <option key={country.code} value={country.code}>{country.name}</option>)}
        </select></Field>}
    </fieldset>)}
    <Field k="tax.slip.ui.cpa_reference"><input required className={css} value={reference} onChange={e => setReference(e.target.value)} /></Field>
    <Field k="tax.slip.ui.reviewer_name"><input required className={css} value={name} onChange={e => setName(e.target.value)} /></Field>
    <Field k="tax.slip.ui.reviewed_at"><input required type="datetime-local" className={css} value={date} onChange={e => setDate(e.target.value)} /></Field>
    <ManagedErrorText error={mutation.error} />
    <button className={css} disabled={mutation.isPending || !reference || !name || !date}>Record review</button>
  </form>;
}
export function TaxSlipSection({ spvId, canWrite, can, fiscalYear }: Props) {
  const base = `/api/partner/me/spv/${spvId}`, write = can ? can("tax_slips_prepare") : canWrite;
  const query = useQuery<{ batches: Batch[]; currency: string | null; manifest: { status: string; outputs: Array<{ kind: string; applicable: boolean | "manual"; reason: string | null }> } | null }>({
    queryKey: [`${base}/tax-slips`], queryFn: async () => (await apiRequest("GET", `${base}/tax-slips`)).json(), retry: false,
  });
  const residency = useQuery<{ assertions: any[]; subjects: Array<{ investorId: string; investorEntityId: string | null; subjectKey: string; name: string | null }>;
    forms: Array<{ id: string; subject_kind: string; subject_id: string; form_kind: string; signed_at: string }> }>({
    queryKey: [`${base}/tax-residency`], queryFn: async () => (await apiRequest("GET", `${base}/tax-residency`)).json(), retry: false,
  });
  const [kind, setKind] = useState(""), [subject, setSubject] = useState(""), [country, setCountry] = useState("");
  const [from, setFrom] = useState(""), [to, setTo] = useState(""), [source, setSource] = useState(""), [reason, setReason] = useState(""), [prior, setPrior] = useState("");
  const selected = residency.data?.subjects.find(row => row.subjectKey === subject);
  const changed = () => { void query.refetch(); void residency.refetch(); };
  const mutation = useMutation({
    mutationFn: async ({ path, body }: { path: string; body: unknown }) => (await apiRequest("POST", `${base}${path}`, body)).json(),
    onSuccess: changed,
  });
  if (query.isLoading) return <p role="status">Loading</p>;
  if (query.isError || !query.data) return <ReadUnavailable error={query.error} onRetry={() => { void query.refetch(); }} />;
  const data = query.data;
  function saveResidency(e: FormEvent) {
    e.preventDefault(); if (!selected) return;
    mutation.mutate({ path: "/tax-residency", body: { investorId: selected.investorId, investorEntityId: selected.investorEntityId,
      countryCode: country, effectiveFrom: from, effectiveTo: to || null, sourceFormRecordId: source, reason, supersedesId: prior || null } });
  }
  return <section className="space-y-4 border-t pt-4" data-testid="tax-slip-section">
    <GuidanceBlock k="tax.slip.what" /><GuidanceBlock k="tax.slip.not_reviewed" />
    {data.manifest?.outputs.some(output => output.kind === "schedule_89" && output.applicable === true) && <GuidanceBlock k="tax.schedule89.unconfirmed" />}
    {kind === "nr4" && <GuidanceBlock k="tax.slip.withholding_rate_missing" />}
    <ManagedErrorText error={mutation.error} />
    {write && <form className="grid gap-3 rounded border p-3" onSubmit={e => { e.preventDefault(); mutation.mutate({
      path: "/tax-slips", body: { kind, fiscalYear, currency: data.currency },
    }); }} data-testid="slip-prepare-form">
      <Field k="tax.slip.ui.kind"><select required className={css} value={kind} onChange={e => setKind(e.target.value)}>
        <option value="">Choose</option>{(["t5", "t5013", "nr4", "t2054"] as const).filter(slip => data.manifest?.outputs.some(output => output.kind === `${slip}_data` && output.applicable === true))
          .map(slip => <option key={slip} value={slip}>{slip === "t5" ? "T5 slip data" : `${slip.toUpperCase()} data`}</option>)}
      </select></Field>
      <p><GuidanceText k="tax.slip.ui.fiscal_year" vars={{ year: fiscalYear ?? "" }} /></p>
      {fiscalYear === null && <GuidanceBlock k="tax.slip.year_required" />}
      {!data.manifest && <GuidanceBlock k="tax.slip.manifest_missing" />}
      <button className={css} disabled={mutation.isPending || !kind || !fiscalYear || !data.currency}>Prepare data</button>
    </form>}
    {residency.isError ? <ReadUnavailable error={residency.error} onRetry={() => { void residency.refetch(); }} /> : <>
      <GuidanceBlock k="tax.residency.what" /><GuidanceBlock k="tax.residency.from_declaration" />
      {write && <form onSubmit={saveResidency} className="grid gap-2 rounded border p-3" data-testid="residency-form">
        <Field k="tax.residency.ui.holder"><select required className={css} value={subject} onChange={e => { setSubject(e.target.value); setPrior(""); setSource(""); }}>
          <option value="">Choose</option>{residency.data?.subjects.map(row => <option key={row.subjectKey} value={row.subjectKey}>
            {row.name ?? row.investorId}{row.investorEntityId ? ` / ${row.investorEntityId}` : ""}
          </option>)}
        </select></Field>
        <Field k="tax.residency.ui.country"><select required className={css} value={country} onChange={e => setCountry(e.target.value)}>
          <option value="">Choose</option>{COUNTRIES.map(row => <option key={row.code} value={row.code}>{row.name}</option>)}
        </select></Field>
        <Field k="tax.residency.ui.from"><input required type="date" className={css} value={from} onChange={e => setFrom(e.target.value)} /></Field>
        <Field k="tax.residency.ui.to"><input type="date" className={css} value={to} onChange={e => setTo(e.target.value)} /></Field>
        <Field k="tax.residency.ui.source"><select required className={css} value={source} onChange={e => setSource(e.target.value)}>
          <option value="">Choose</option>{residency.data?.forms.filter(form => form.subject_kind === (selected?.investorEntityId ? "entity" : "investor") &&
            form.subject_id === (selected?.investorEntityId ?? selected?.investorId)).map(form => <option key={form.id} value={form.id}>{form.form_kind}: {form.signed_at}</option>)}
        </select></Field>
        <Field k="tax.residency.ui.supersedes"><select className={css} value={prior} onChange={e => setPrior(e.target.value)}>
          <option value="">New assertion</option>{residency.data?.assertions.filter(row => row.subject_key === subject).map(row =>
            <option key={row.id} value={row.id}>{row.country_code}: {row.effective_from}</option>)}
        </select></Field>
        <Field k="tax.slip.ui.reason"><input required className={css} value={reason} onChange={e => setReason(e.target.value)} /></Field>
        <button className={css} disabled={mutation.isPending || !selected || !source || !country || !from || !reason}>Record declaration</button>
      </form>}
      <details><summary>Recorded declarations</summary><pre className="whitespace-pre-wrap">{JSON.stringify(residency.data?.assertions ?? [], null, 2)}</pre></details>
    </>}
    {data.batches.some(batch => fiscalYear === null || batch.export.fiscalYear === fiscalYear) ? <SpvSpreadsheetNote kind="stored" testid="slip-sheet-note" /> : null}
    {data.batches.filter(batch => fiscalYear === null || batch.export.fiscalYear === fiscalYear).map(batch =>
      <article key={batch.id} className="space-y-2 rounded border p-3" data-testid={`slip-batch-${batch.id}`}>
        <h4><GuidanceText k="tax.slip.ui.batch_heading" vars={{ kind: batch.kind.toUpperCase(), year: batch.export.fiscalYear }} /></h4>
        <p data-testid={`slip-batch-${batch.id}-state`}><GuidanceText k={batch.complete ? "tax.slip.ui.batch_complete" : "tax.slip.ui.batch_needs_disposition"} vars={{ status: batch.export.status, rows: batch.slipCount }} /></p>
        <details><summary>Reconciliation</summary><pre className="whitespace-pre-wrap">{JSON.stringify(batch.totals, null, 2)}</pre></details>
        <a className="underline" href={`${base}/tax-slips/${batch.id}/download`}>Download prepared data</a>
        <SpvSpreadsheetDownload url={`${base}/tax-slips/${batch.id}/download.csv`} filename={`${batch.kind}-${batch.export.fiscalYear}.csv`} testid={`slip-sheet-${batch.id}`} />
        {write && batch.export.status === "draft" && <Review batch={batch} base={base} changed={changed} />}
      </article>)}
  </section>;
}
