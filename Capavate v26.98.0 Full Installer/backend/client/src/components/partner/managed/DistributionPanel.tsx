import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { GuidanceText } from "@/lib/guidance";
import { GuidanceBlock, GuidanceTitle, ManagedErrorText } from "./managedApi";
import ReadUnavailable from "./ReadUnavailable";
import { panelCan, type AdminPanelProps } from "./adminPanelSlots";
import { Wave211AttestationPanel, useWave211Attestation } from "../Wave211AttestationPanel";
import { W211_EVENT_NOUN_DISTRIBUTION } from "@shared/wave211MoneyEventAttestation";
import { WoundDownMoneyNote } from "../WoundDownMoneyNote";

export const DISTRIBUTION_PANEL_KEY = "distributions" as const;
export interface DistributionReadiness { ready: boolean; items: Array<{ key: string; state: string; sourceRefs: string[]; detail?: unknown }> }
interface Waterfall {
  waterfallVersion: "v1" | "v2"; basis: string; vehicleName: string; currency: string; legalForm: string | null;
  terms: unknown; termsRefusal: unknown; sequence: { steps: Array<{ key: string; labelGuidanceKey: string }> } | null;
  readiness: DistributionReadiness | null;
  elections: Array<{ id: string; status: string; amount_minor: number; currency: string; dividend_date: string }>;
  distributions: Array<{ id: string; record_date: string | null }>;
}
export function DistributionReadinessList({ readiness }: { readiness: DistributionReadiness | null }) {
  if (!readiness) return null;
  return <ul className="divide-y text-sm" data-testid="distribution-readiness">{readiness.items.map(item =>
    <li key={item.key} className="py-2"><GuidanceTitle k={`distribution.readiness.${item.key}`} />: {item.state}
      <details><summary>Evidence</summary><pre className="whitespace-pre-wrap break-words">{JSON.stringify({ detail: item.detail, sourceRefs: item.sourceRefs }, null, 2)}</pre></details>
    </li>)}</ul>;
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-1 text-sm"><span><GuidanceTitle k={label} /></span>{children}</label>;
}
const inputClass = "rounded-md border bg-background p-2 w-full";
const designationChoices = [["capital", "Capital dividend"], ["eligible", "Eligible dividend"], ["non_eligible", "Other-than-eligible dividend"]] as const;
export interface DistributionRecordFacts { recordDate: string; dividendDesignation?: string; resolutionInstanceId?: string }
/** The existing record and preview surfaces collect facts, never replacement waterfall terms. */
export function DistributionRecordFields({ spvId, onChange, disabled = false }: { spvId: string; onChange: (facts: DistributionRecordFacts | null) => void; disabled?: boolean }) {
  const url = `/api/partner/me/spv/${spvId}/waterfall`;
  const info = useQuery<Waterfall>({ queryKey: [url], queryFn: async () => (await apiRequest("GET", url)).json(), retry: false });
  const [date, setDate] = useState(""), [designation, setDesignation] = useState(""), [resolution, setResolution] = useState("");
  useEffect(() => { setDate(""); setDesignation(""); setResolution(""); }, [spvId]);
  const isV2 = info.data?.waterfallVersion === "v2";
  useEffect(() => { onChange(isV2 ? { recordDate: date, ...(designation ? { dividendDesignation: designation } : {}),
    ...(resolution ? { resolutionInstanceId: resolution } : {}) } : null); }, [isV2, date, designation, resolution, onChange]);
  if (!isV2) return null;
  return <fieldset disabled={disabled} className="grid gap-2" data-testid="distribution-v2-facts">
    <GuidanceBlock k="distribution.waterfall_v2.terms_applied" />
    <Field label="distribution.readiness.record_date"><input type="date" required value={date} onChange={e => setDate(e.target.value)} className={inputClass} /></Field>
    {info.data?.legalForm === "ontario_corporation" && <Field label="distribution.ui.designation"><select value={designation} onChange={e => setDesignation(e.target.value)} className={inputClass}>
      <option value="">Choose</option>{designationChoices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></Field>}
    <Field label="distribution.readiness.resolution"><input value={resolution} onChange={e => setResolution(e.target.value)} className={inputClass} /></Field>
  </fieldset>;
}
export default function DistributionPanel(props: AdminPanelProps) {
  const base = `/api/partner/me/spv/${props.spvId}`, url = `${base}/waterfall`;
  const query = useQuery<Waterfall>({ queryKey: [url], queryFn: async () => (await apiRequest("GET", url)).json(), retry: false });
  const [amount, setAmount] = useState(""), [date, setDate] = useState(""), [designation, setDesignation] = useState("");
  const [resolution, setResolution] = useState(""), [reason, setReason] = useState(""), [event, setEvent] = useState("");
  const [filingReference, setFilingReference] = useState(""), [filingAt, setFilingAt] = useState("");
  const [result, setResult] = useState<any>(null), [saved, setSaved] = useState(false);
  const confirmation = useWave211Attestation("money_event");
  const mutation = useMutation({
    mutationFn: async ({ path, body }: { path: string; body: unknown }) => (await apiRequest("POST", `${base}${path}`, body)).json(),
    onSuccess: (value: any, { path }) => {
      setResult(value.preview ?? null); setSaved(path !== "/distributions/preview");
      if (path === "/distributions") confirmation.reset();
      if (path !== "/distributions/preview") { void query.refetch(); props.onChanged?.(); }
    },
    onError: () => { setResult(null); setSaved(false); },
  });
  useEffect(() => { setResult(null); setSaved(false); mutation.reset(); }, [props.spvId, amount, date, designation, resolution, event]);
  if (query.isLoading) return <p role="status">Loading</p>;
  if (query.isError || !query.data) return <ReadUnavailable error={query.error} onRetry={() => void query.refetch()} />;
  const data = query.data, write = panelCan(props, "distributions_record");
  const refusal = mutation.error instanceof ApiError ? mutation.error.payload as any : null;
  const ready = refusal?.readiness ?? result?.readiness ?? data.readiness;
  const body = { event, grossProceedsMinor: Number(amount), currency: data.currency, recordDate: date,
    ...(designation ? { dividendDesignation: designation } : {}), ...(resolution ? { resolutionInstanceId: resolution } : {}) };
  function send(path: string, payload: unknown) { setSaved(false); mutation.mutate({ path, body: payload }); }
  function submit(e: FormEvent) { e.preventDefault(); send("/distributions", { ...body, ...confirmation.bodyFields() }); }
  return <section className="space-y-5" data-testid="distribution-panel">
    <GuidanceBlock k="distribution.waterfall_v2.what" />
    <p><GuidanceText k="distribution.waterfall.version_label" vars={{ version: data.waterfallVersion, basis: data.basis }} /></p>
    <GuidanceBlock k="distribution.waterfall.single_period_pref" />
    <details><summary>Stored terms</summary><pre className="whitespace-pre-wrap">{JSON.stringify(data.terms ?? data.termsRefusal, null, 2)}</pre></details>
    {data.legalForm && <GuidanceBlock k={`distribution.sequence.${data.legalForm}`} />}
    {data.sequence ? <ol>{data.sequence.steps.map(step => <li key={step.key}><GuidanceTitle k={step.labelGuidanceKey} /></li>)}</ol> :
      <GuidanceBlock k="distribution.sequence.not_approved" />}
    <DistributionReadinessList readiness={ready} />
    {mutation.isError && <><ManagedErrorText error={mutation.error} />{refusal?.guidanceKey && <GuidanceBlock k={refusal.guidanceKey} />}</>}
    {refusal?.code === "WATERFALL_V1_HISTORY" && <GuidanceBlock k="distribution.waterfall.v1_history" />}
    {refusal?.code === "WATERFALL_BASIS_UNSUPPORTED" && <GuidanceBlock k="distribution.waterfall.basis_unsupported" />}
    {saved && <p role="status"><GuidanceText k="distribution.ui.saved" /></p>}
    {data.waterfallVersion === "v1" && panelCan(props, "waterfall_ratify") && <form onSubmit={e => { e.preventDefault(); send("/waterfall/ratify", { reason }); }} className="space-y-2">
      <GuidanceBlock k="distribution.waterfall.v2_ratify" />
      <Field label="distribution.ui.reason"><input required className={inputClass} value={reason} onChange={e => setReason(e.target.value)} /></Field>
      <button disabled={mutation.isPending} className={inputClass}>Ratify</button>
    </form>}
    {data.waterfallVersion === "v2" && write && <form onSubmit={submit} className="space-y-3" data-testid="distribution-record-form">
      <WoundDownMoneyNote show={props.vehicleWoundDown === true} look="panel" testId="distribution-wound-down-money-note" />
      <fieldset disabled={mutation.isPending} className="grid gap-3 md:grid-cols-2">
        <Field label="distribution.ui.amount"><input required type="number" min="1" step="1" className={inputClass} value={amount} onChange={e => { setAmount(e.target.value); setResult(null); }} /></Field>
        <Field label="distribution.readiness.record_date"><input required type="date" className={inputClass} value={date} onChange={e => { setDate(e.target.value); setResult(null); }} /></Field>
        <label className="grid text-sm gap-1">Event<select required className={inputClass} value={event} onChange={e => setEvent(e.target.value)}>
          <option value="">Choose</option>{["exit", "dividend", "return_of_capital"].map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
        </select></label>
        <Field label="distribution.ui.designation"><select className={inputClass} value={designation} onChange={e => setDesignation(e.target.value)}>
          <option value="">Choose</option>{designationChoices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></Field>
        <Field label="distribution.readiness.resolution"><input className={inputClass} value={resolution} onChange={e => setResolution(e.target.value)} /></Field>
      </fieldset>
      <button type="button" disabled={mutation.isPending || !amount || !date}
        onClick={() => send("/distributions/preview", body)} className={inputClass}>Preview</button>
      {result && <pre className="whitespace-pre-wrap break-words" data-testid="distribution-preview-result">{JSON.stringify(result.tiers, null, 2)}</pre>}
      {write && <><Wave211AttestationPanel kind="money_event" testIdSuffix="waterfall-v2" state={confirmation.state}
        patch={confirmation.patch} complete={confirmation.complete} facts={{ kind: "money_event", eventNoun: W211_EVENT_NOUN_DISTRIBUTION,
          vehicleName: data.vehicleName, eventType: event, amountRaw: amount, amountUnit: "minor", currency: data.currency, eventDate: date || null }} />
        <button disabled={mutation.isPending} className={inputClass}>Record distribution</button></>}
    </form>}
    {write && data.legalForm === "ontario_corporation" && <section className="space-y-3" data-testid="capital-election-card">
      <GuidanceBlock k="distribution.cda.what" />
      <GuidanceBlock k="distribution.cda.election_first" />
      <GuidanceBlock k="distribution.dividend_designation_missing" />
      <button type="button" disabled={mutation.isPending || !amount || !date} className={inputClass} onClick={() => send("/capital-dividend-elections",
        { amountMinor: Number(amount), currency: data.currency, dividendDate: date, preparedJson: { evidenceReference: reason } })}>Prepare election</button>
      <Field label="distribution.ui.reason"><input className={inputClass} value={reason} onChange={e => setReason(e.target.value)} /></Field>
      <Field label="distribution.ui.filed_reference"><input className={inputClass} value={filingReference} onChange={e => setFilingReference(e.target.value)} /></Field>
      <Field label="distribution.ui.filed_at"><input className={inputClass} value={filingAt} onChange={e => setFilingAt(e.target.value)} /></Field>
      {data.elections.map(election => <div key={election.id}>{election.amount_minor} {election.currency}: {election.status}
        {election.status === "prepared" && <button disabled={mutation.isPending || !filingReference || !filingAt}
          onClick={() => send(`/capital-dividend-elections/${election.id}/filed-offline`, { filedReference: filingReference, filedAt: filingAt })}>Record offline filing</button>}</div>)}
    </section>}
    <GuidanceBlock k="distribution.readiness.payment_file" />
    {data.distributions.map(row => <a key={row.id} className="block underline" href={`${base}/distributions/${row.id}/payment-file`} download>{row.record_date ?? row.id}: Payment file</a>)}
  </section>;
}
