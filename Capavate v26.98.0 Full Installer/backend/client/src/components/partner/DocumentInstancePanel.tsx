import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DisclosureNotice } from "@/components/DisclosureNotice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GuidanceText } from "@/lib/guidance";
import { deriveDocumentTemplateStatus } from "@shared/spvWizardDocuments";

export interface DocumentInstanceView {
  id: string; title: string; status: string; kind: string; templateVersion: number; contentSha256: string; renderedSha256: string;
  missingValues: string[]; issuedFromCounselRevision: boolean;
  execution: null | { spvDocumentId: string | null; executedSha256: string; declaredBy: string; declaredAt: string; signatories: Array<{ name: string; capacity: string; party: string; signed_on: string; method: string }>; counterparts: number; notes: string | null };
}
interface Options {
  templates: Array<{ id: string; title: string; version: number; status: string; partyScope: string; source: string; reviewedAt: string | null }>;
  instances: DocumentInstanceView[]; subscriptions: Array<{ id: string; label: string | null; investor_id: string }>; deployments: Array<{ id: string; label: string }>;
  partyAttestation: { version: number; body: string } | null;
}
export async function documentRequest(url: string, method = "GET", body?: unknown) {
  const response = await fetch(url, { method, credentials: "include", ...(body === undefined ? {} : body instanceof FormData ? { body } : {
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }) });
  if (!response.ok) { const failure = await response.json().catch(() => null); throw new Error(failure?.guidanceKey ?? "documents.action_failed"); }
  return response;
}
export async function downloadDocument(url: string) {
  const response = await documentRequest(url), objectUrl = URL.createObjectURL(await response.blob()), anchor = document.createElement("a");
  anchor.href = objectUrl; anchor.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "document";
  anchor.click(); URL.revokeObjectURL(objectUrl);
}
function P({ k, vars }: { k: string; vars?: Record<string, string | number> }) { return <GuidanceText k={k} audience="partner" vars={vars} />; }
function SignoffForm({ row, base, attestation, done }: { row: DocumentInstanceView; base: string; attestation: Options["partyAttestation"]; done: () => Promise<unknown> }) {
  const [mode, setMode] = useState("counsel"), [values, setValues] = useState<Record<string, string>>({}), [accepted, setAccepted] = useState<string[]>([]);
  const [revision, setRevision] = useState<File | null>(null), [clean, setClean] = useState(false), [confirm, setConfirm] = useState(false);
  const signoff = useMutation({ mutationFn: async () => {
    const body = new FormData();
    Object.entries({ ...values, kind: mode, acceptedBlanks: JSON.stringify(accepted), attestationTextVersion: String(attestation?.version ?? ""), cleanExecutionConfirmed: String(clean) }).forEach(([key, value]) => body.set(key, value));
    if (mode === "counsel" && revision) body.set("file", revision);
    return documentRequest(`${base}/${row.id}/signoff`, "POST", body);
  }, onSuccess: done });
  return <form className="space-y-3 rounded border p-3" onSubmit={e => { e.preventDefault(); signoff.mutate(); }}>
    <h4 className="font-medium"><P k="documents.signoff.heading" /></h4>
    <label className="block text-sm"><P k="documents.signoff.kind" /><select className="mt-1 w-full rounded border p-2" value={mode} onChange={e => { setMode(e.target.value); setConfirm(false); }}>
      <option value="counsel"><P k="documents.signoff.counsel" /></option><option value="party_attestation" disabled={!attestation}><P k="documents.signoff.party" /></option></select></label>
    {mode === "counsel" ? <>
      {[["counselName", "documents.signoff.counsel_name"], ["counselFirm", "documents.signoff.counsel_firm"], ["counselReference", "documents.signoff.counsel_reference"]].map(([field, key]) => <label key={field} className="block text-sm"><P k={key} /><Input required value={values[field] ?? ""} onChange={e => setValues({ ...values, [field]: e.target.value })} /></label>)}
      <label className="block text-sm"><P k="documents.revision.file" /><Input type="file" accept=".docx,.pdf" onChange={e => { setRevision(e.target.files?.[0] ?? null); setClean(false); }} /></label>
      {revision && <label className="flex gap-2 text-sm"><input type="checkbox" required checked={clean} onChange={e => setClean(e.target.checked)} /><P k="documents.revision.clean_confirmation" /></label>}
    </> : <p className="whitespace-pre-wrap text-sm">{attestation?.body}</p>}
    {!!row.missingValues.length && <p><P k="documents.signoff.blanks" /></p>}
    {row.missingValues.map(key => <label className="flex gap-2 text-sm" key={key}><input type="checkbox" required checked={accepted.includes(key)} onChange={e => setAccepted(e.target.checked ? [...accepted, key] : accepted.filter(v => v !== key))} />{key}</label>)}
    <label className="flex gap-2 text-sm"><input type="checkbox" required checked={confirm} onChange={e => setConfirm(e.target.checked)} /><P k="documents.signoff.confirm" /></label>
    <Button disabled={!confirm || (revision !== null && mode === "counsel" && !clean) || row.missingValues.some(key => !accepted.includes(key)) || signoff.isPending}><P k="documents.signoff.save" /></Button>
    {signoff.error && <p role="alert"><P k={signoff.error.message} /></p>}
  </form>;
}
function ExecutionForm({ row, base, done }: { row: DocumentInstanceView; base: string; done: () => Promise<unknown> }) {
  const blank = () => ({ name: "", capacity: "", party: "", signed_on: "", method: "wet_ink" });
  const [signatories, setSignatories] = useState([blank()]), [file, setFile] = useState<File | null>(null), [notes, setNotes] = useState(""), [counterparts, setCounterparts] = useState(""), [confirmed, setConfirmed] = useState(false);
  const upload = useMutation({ mutationFn: () => {
    const body = new FormData(); body.set("file", file!); body.set("signatories", JSON.stringify(signatories)); body.set("counterparts", counterparts); body.set("notes", notes);
    return documentRequest(`${base}/${row.id}/execution`, "POST", body);
  }, onSuccess: done });
  return <form className="space-y-3 rounded border p-3" onSubmit={e => { e.preventDefault(); upload.mutate(); }}>
    <h4 className="font-medium"><P k="documents.execution.upload" /></h4><p className="text-sm"><P k="documents.execution.declared.why" /></p>
    <label className="block text-sm"><P k="documents.execution.file" /><Input type="file" accept=".pdf,.docx" required onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
    {signatories.map((signatory, index) => <fieldset key={index} className="grid gap-3 rounded border p-3 sm:grid-cols-2"><legend><P k="documents.execution.signatory" vars={{ index: index + 1 }} /></legend>
      {(["name", "capacity", "party", "signed_on"] as const).map(field => <label key={field} className="block text-sm"><P k={`documents.execution.${field}`} />
        <Input type={field === "signed_on" ? "date" : "text"} required maxLength={500} value={signatory[field]} onChange={e => setSignatories(signatories.map((s, i) => i === index ? { ...s, [field]: e.target.value } : s))} /></label>)}
      <label className="block text-sm"><P k="documents.execution.method" /><select className="w-full rounded border p-2" value={signatory.method} onChange={e => setSignatories(signatories.map((s, i) => i === index ? { ...s, method: e.target.value } : s))}>
        {["wet_ink", "counsel_esign", "other"].map(method => <option key={method} value={method}><P k={`documents.execution.method.${method}`} /></option>)}</select></label>
      {signatories.length > 1 && <Button type="button" variant="outline" onClick={() => setSignatories(signatories.filter((_, i) => i !== index))}><P k="documents.execution.remove_signatory" /></Button>}
    </fieldset>)}
    <Button type="button" variant="outline" disabled={signatories.length >= 1000} onClick={() => setSignatories([...signatories, blank()])}><P k="documents.execution.add_signatory" /></Button>
    <label className="block text-sm"><P k="documents.execution.counterparts" /><Input type="number" min={1} step={1} required value={counterparts} onChange={e => setCounterparts(e.target.value)} /></label>
    <label className="block text-sm"><P k="documents.execution.notes" /><textarea className="w-full rounded border p-2" maxLength={10000} value={notes} onChange={e => setNotes(e.target.value)} /></label>
    <label className="flex gap-2 text-sm"><input type="checkbox" required checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /><P k="documents.execution.confirm" /></label>
    <Button disabled={!file || !confirmed || upload.isPending}><P k="documents.execution.record" /></Button>
    {upload.error && <p role="alert"><P k={upload.error.message} /></p>}
  </form>;
}
export function DocumentInstancePanel({ spvId, canWrite }: { spvId: string; canWrite: boolean }) {
  const cache = useQueryClient(), base = `/api/partner/me/spv/${encodeURIComponent(spvId)}`, [templateId, setTemplateId] = useState(""), [binding, setBinding] = useState("");
  const query = useQuery<Options>({ queryKey: [base, "document-options"], queryFn: async () => (await documentRequest(`${base}/document-options`)).json() });
  const template = query.data?.templates.find(t => t.id === templateId), scope = template?.partyScope;
  const refresh = () => cache.invalidateQueries({ queryKey: [base, "document-options"] });
  const action = useMutation({ mutationFn: ({ path, body }: { path: string; body: unknown }) => documentRequest(`${base}${path}`, "POST", body), onSuccess: refresh });
  const download = useMutation({ mutationFn: (path: string) => downloadDocument(`${base}/document-instances/${path}`) });
  return <section className="space-y-4 rounded border p-4" data-testid="document-instance-panel">
    <h3 className="font-medium"><P k="documents.partner.heading" /></h3><p className="text-sm"><P k="documents.issue.scope" /></p>
    <DisclosureNotice disclosureKey="templates.responsibility" />
    {query.isPending && <p role="status"><P k="documents.loading" /></p>}
    {(query.error ?? action.error ?? download.error) && <p role="alert"><P k={(query.error ?? action.error ?? download.error)?.message ?? "documents.action_failed"} /></p>}
    {query.data?.templates.length === 0 && <p><P k="documents.templates_empty" /></p>}
    {canWrite && !!query.data?.templates.length && <form className="space-y-3" onSubmit={e => { e.preventDefault(); action.mutate({ path: "/documents/generate", body: {
      templateId, ...(binding ? scope === "subscription" ? { subscriptionId: binding } : { deploymentId: binding } : {}),
    } }); }}>
      <label className="block text-sm"><P k="documents.choose_template" /><select className="mt-1 w-full rounded border p-2" required value={templateId} onChange={e => { setTemplateId(e.target.value); setBinding(""); }}>
        <option value=""><P k="documents.choose" /></option>{query.data.templates.map(t => <option key={t.id} value={t.id}>{t.title} · <P k="documents.row_version" vars={{ version: t.version }} /></option>)}</select></label>
      {template && <p className="text-xs"><P k="documents.row_source" vars={{ source: template.source, date: template.reviewedAt ?? "" }} /></p>}
      {["subscription", "company_party", "deployment"].includes(scope ?? "") && <label className="block text-sm"><P k="documents.choose_party" /><select className="mt-1 w-full rounded border p-2" value={binding} onChange={e => setBinding(e.target.value)}>
        <option value=""><P k="documents.unbound_copy" /></option>{(scope === "subscription" ? query.data.subscriptions : query.data.deployments).map(item => <option key={item.id} value={item.id}>{item.label || ("investor_id" in item ? item.investor_id : item.id)}</option>)}</select></label>}
      <Button disabled={!templateId || action.isPending}><P k="documents.generate_copy" /></Button>
    </form>}
    {query.data?.instances.map(row => <details key={row.id} className="space-y-3 rounded border p-3">
      <summary className="cursor-pointer font-medium">{row.title} · <P k={`documents.state.${deriveDocumentTemplateStatus(row)}`} /></summary>
      <p className="text-xs"><P k="documents.row_version" vars={{ version: row.templateVersion }} /></p>
      <p className="break-all font-mono text-xs"><P k="documents.content_hash" /> {row.contentSha256}</p>
      <p className="break-all font-mono text-xs"><P k="documents.issued_hash" /> {row.renderedSha256}</p>
      {row.issuedFromCounselRevision && <p className="text-sm"><P k="documents.revision.issued_from" /></p>}
      {!!row.missingValues.length && <p className="text-sm"><P k="documents.row_missing" /> {row.missingValues.join(", ")}</p>}
      <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate(`${row.id}/download`)}><P k={row.kind === "template_copy" ? "documents.download_copy" : "documents.download_issue"} /></Button>
      {canWrite && row.status === "template_copy" && <SignoffForm row={row} base={`${base}/document-instances`} attestation={query.data?.partyAttestation ?? null} done={refresh} />}
      {canWrite && row.status === "signed_off" && <Button className="ml-2" disabled={action.isPending} onClick={() => action.mutate({ path: `/document-instances/${row.id}/issue`, body: {} })}><P k="documents.issue" /></Button>}
      {canWrite && row.status === "issued" && row.kind === "issue" && <ExecutionForm row={row} base={`${base}/document-instances`} done={refresh} />}
      {row.execution && <section className="space-y-2 border-t pt-3"><p><P k="documents.execution.declared.why" /></p>
        <p className="text-sm"><P k={row.execution.spvDocumentId ? "documents.execution.mirrored" : "documents.execution.register_only"} /></p>
        <p className="break-all font-mono text-xs"><P k="documents.executed_hash" /> {row.execution.executedSha256}</p>
        <p className="text-xs">{row.execution.declaredAt} · {row.execution.declaredBy}</p>
        <ul className="text-sm">{row.execution.signatories.map((s, i) => <li key={i}>{s.name} · {s.capacity} · {s.party} · {s.signed_on} · <P k={`documents.execution.method.${s.method}`} /></li>)}</ul>
        <p className="text-sm"><P k="documents.execution.counterparts_count" vars={{ count: row.execution.counterparts }} /></p><p className="whitespace-pre-wrap text-sm">{row.execution.notes}</p>
        <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate(`${row.id}/execution/download`)}><P k="documents.download_executed" /></Button>
      </section>}
    </details>)}
  </section>;
}
