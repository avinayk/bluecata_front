import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { SPV_LEGAL_FORMS, SPV_LEGAL_FORM_LABELS } from "@shared/spvLegalForm";
import { GuidanceBlock, GuidanceTitle } from "@/components/partner/managed/managedApi";
import ReadUnavailable from "@/components/partner/managed/ReadUnavailable";

const BASE = "/api/admin/mspv/distribution-sequence-rules";
type Step = { key: string; labelGuidanceKey: string; requires: string };
type Rule = { id: string; legal_form: string; version: number; status: string; sequence_json: string; counsel_reference: string | null };
function Editor({ rule, onSaved }: { rule?: Rule; onSaved: () => void }) {
  const stored = rule ? JSON.parse(rule.sequence_json) : null;
  const [legalForm, setLegalForm] = useState(rule?.legal_form ?? "");
  const [resolution, setResolution] = useState(stored ? String(stored.requires_resolution) : "");
  const [steps, setSteps] = useState<Step[]>(stored?.steps.map((step: any) => ({
    key: step.key, labelGuidanceKey: step.label_guidance_key, requires: step.requires ?? "none",
  })) ?? []);
  const [counsel, setCounsel] = useState(""), [reason, setReason] = useState("");
  const mutation = useMutation({
    mutationFn: async ({ method, path, body }: { method: string; path: string; body: unknown }) => (await apiRequest(method, path, body)).json(),
    onSuccess: onSaved,
  });
  const frozen = !!rule && rule.status !== "draft";
  const draftContent = { steps: steps.map(step => ({ key: step.key, label_guidance_key: step.labelGuidanceKey,
    requires: step.requires === "none" ? null : step.requires })), requires_resolution: resolution === "true" };
  const dirty = !!rule && (JSON.stringify(stored.steps) !== JSON.stringify(draftContent.steps) ||
    stored.requires_resolution !== draftContent.requires_resolution);
  const edit = (index: number, key: keyof Step, value: string) => setSteps(rows => rows.map((row, i) => i === index ? { ...row, [key]: value } : row));
  function save(e: FormEvent) {
    e.preventDefault();
    mutation.mutate({ method: rule ? "PATCH" : "POST", path: rule ? `${BASE}/${rule.id}` : BASE,
      body: { legalForm, requiresResolution: resolution === "true", steps: steps.map(step => ({
        ...step, requires: step.requires === "none" ? null : step.requires,
      })) } });
  }
  const error = mutation.error instanceof ApiError ? mutation.error.payload as any : null;
  return <section className="rounded-md border p-4 space-y-3" data-testid={rule ? `sequence-${rule.id}` : "sequence-new"}>
    {rule && <h2 className="font-semibold">{SPV_LEGAL_FORM_LABELS[rule.legal_form as keyof typeof SPV_LEGAL_FORM_LABELS]}: {rule.version}, {rule.status}</h2>}
    <form onSubmit={save} className="space-y-3">
      <fieldset disabled={frozen || mutation.isPending} className="space-y-3">
        <label className="grid gap-1 text-sm">Legal form<select required value={legalForm} onChange={e => setLegalForm(e.target.value)} disabled={!!rule} className="border rounded p-2">
          <option value="">Choose</option>{SPV_LEGAL_FORMS.map(form => <option key={form} value={form}>{SPV_LEGAL_FORM_LABELS[form]}</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Resolution required<select required value={resolution} onChange={e => setResolution(e.target.value)} className="border rounded p-2">
          <option value="">Choose</option><option value="true">Yes</option><option value="false">No</option>
        </select></label>
        <ol className="space-y-3">{steps.map((step, i) => <li key={i} className="grid gap-2 border p-3 rounded">
          <label className="grid gap-1 text-sm">Step key<input required className="border p-2" value={step.key} onChange={e => edit(i, "key", e.target.value)} /></label>
          <label className="grid gap-1 text-sm">Guidance label key<input required className="border p-2" value={step.labelGuidanceKey} onChange={e => edit(i, "labelGuidanceKey", e.target.value)} /></label>
          <label className="grid gap-1 text-sm">Filing condition<select required className="border p-2" value={step.requires} onChange={e => edit(i, "requires", e.target.value)}>
            <option value="">Choose</option><option value="none">No filing condition</option><option value="cda_election">Capital dividend election</option>
          </select></label>
          <div className="flex gap-3">
            <button type="button" disabled={i === 0} onClick={() => setSteps(rows => { const copy = [...rows]; [copy[i - 1], copy[i]] = [copy[i], copy[i - 1]]; return copy; })}>Move up</button>
            <button type="button" onClick={() => setSteps(rows => rows.filter((_, index) => index !== i))}>Remove step</button>
          </div>
        </li>)}</ol>
        <button type="button" onClick={() => setSteps(rows => [...rows, { key: "", labelGuidanceKey: "", requires: "" }])}>Add step</button>
        {!frozen && <button type="submit" className="ml-4 rounded border px-3 py-2">Save draft</button>}
      </fieldset>
    </form>
    {rule && <details><summary>As stored</summary><pre className="whitespace-pre-wrap break-words">{rule.sequence_json}</pre></details>}
    {rule?.status === "draft" && <form onSubmit={e => {
      e.preventDefault(); mutation.mutate({ method: "POST", path: `${BASE}/${rule.id}/approve`, body: { counselReference: counsel } });
    }} className="space-y-2">
      <GuidanceBlock k="distribution.ui.sequence_admin" />
      <ul>{(JSON.parse(rule.sequence_json).steps as any[]).map(step => <li key={step.key}><GuidanceTitle k={step.label_guidance_key} /></li>)}</ul>
      <label className="grid gap-1 text-sm">Counsel reference<input required className="border rounded p-2" value={counsel} onChange={e => setCounsel(e.target.value)} /></label>
      <button disabled={mutation.isPending || dirty} className="rounded border px-3 py-2">Approve this sequence</button>
    </form>}
    {rule?.status === "approved" && <form onSubmit={e => {
      e.preventDefault(); mutation.mutate({ method: "POST", path: `${BASE}/${rule.id}/retire`, body: { reason } });
    }} className="space-y-2">
      <label className="grid gap-1 text-sm">Retirement reason<input required className="border rounded p-2" value={reason} onChange={e => setReason(e.target.value)} /></label>
      <button disabled={mutation.isPending}>Retire this sequence</button>
    </form>}
    {error?.guidanceKey && <div role="alert"><GuidanceBlock k={error.guidanceKey} /></div>}
  </section>;
}
export default function DistributionSequences() {
  const query = useQuery<{ rules: Rule[] }>({ queryKey: [BASE], queryFn: async () => (await apiRequest("GET", BASE)).json(), retry: false });
  if (query.isLoading) return <p role="status">Loading</p>;
  if (!query.data || query.isError) return <ReadUnavailable error={query.error} onRetry={() => void query.refetch()} />;
  return <main className="max-w-5xl p-6 space-y-6" data-testid="distribution-sequences-page">
    <GuidanceBlock k="distribution.ui.sequence_admin" />
    <Editor onSaved={() => void query.refetch()} />
    {query.data.rules.map(rule => <Editor key={`${rule.id}:${rule.status}:${rule.sequence_json}`} rule={rule} onSaved={() => void query.refetch()} />)}
  </main>;
}
