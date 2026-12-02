import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DisclosureNotice } from "@/components/DisclosureNotice";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";

export const TEMPLATE_QUERY = ["admin-templates"] as const;
export interface TemplateRow {
  id: string; template_key: string; title: string; document_kind: string; jurisdiction_code: string; legal_form: string;
  version: number; status: "draft" | "approved" | "retired"; storage_key: string | null; file_sha256: string | null;
  manifest_json: string | null; placeholders_json: string; review_record_json: string | null;
  effective_from: string | null; supersedes_version: number | null; changelog: string | null;
  created_at: string; created_by: string; approved_at: string | null; approved_by: string | null;
}
export interface KindRow { code: string; label: string; party_scope: string; founder_downloadable: boolean | number; checklist_row: string | null; closing_item: string | null; added_at: string; added_by: string }
export interface TemplateDetail {
  template: TemplateRow; fixtures: Array<{ id: string; name: string; inputs_json: string; expected_missing_json: string }>; usage: number;
  placeholders: Array<{ key: string; source: string; required: boolean; label?: string | null; state: string }>;
}
export function G({ k, vars, fallback }: { k: string; vars?: Record<string, string | number>; fallback?: string }) { return <GuidanceText k={k} vars={vars} audience="admin" fallback={fallback} />; }
export async function templateRequest(path = "", method = "GET", body?: unknown): Promise<Response> {
  const binary = body instanceof Blob || body instanceof FormData;
  const response = await fetch(`/api/admin/templates${path}`, {
    method, credentials: "include", ...(body === undefined ? {} : {
      headers: binary ? (body instanceof Blob ? { "Content-Type": "application/zip" } : {}) : { "Content-Type": "application/json" },
      body: binary ? body as BodyInit : JSON.stringify(body),
    }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.guidanceKey ?? "documents.action_failed");
  }
  return response;
}
export async function templateJson(path = "", method = "GET", body?: unknown) { return (await templateRequest(path, method, body)).json(); }
export function TemplateError({ error }: { error: unknown }) {
  return error ? <p role="alert" className="text-sm text-destructive"><G k={error instanceof Error && /^(?:documents|admin\.templates)\.[a-z0-9_.]+$/.test(error.message) ? error.message : "documents.action_failed"} /></p> : null;
}
export function Field({ labelKey, children }: { labelKey: string; children: ReactNode }) {
  return <label className="block space-y-1 text-sm"><span><G k={labelKey} /></span>{children}</label>;
}
export function TemplateFrame({ titleKey, titleFallback, children }: { titleKey: string; titleFallback: string; children: ReactNode }) {
  return <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
    <nav className="flex flex-wrap gap-4 text-sm"><Link href="/admin/templates"><G k="admin.templates.heading" fallback="Templates" /></Link><Link href="/admin/templates/kinds"><G k="admin.templates.kinds.heading" fallback="Document kinds" /></Link></nav>
    <h1 className="text-xl font-semibold"><G k={titleKey} fallback={titleFallback} /></h1>{children}
  </main>;
}
export function TemplatePreview({ response }: { response: Response | null }) {
  const [preview, setPreview] = useState<{ url: string; mime: string } | null>(null);
  const guidance = useGuidance(["admin.templates.preview"], { audience: "admin" });
  useEffect(() => {
    let cancelled = false, url = "";
    if (!response) { setPreview(null); return; }
    void response.blob().then(blob => {
      if (cancelled) return;
      url = URL.createObjectURL(blob); setPreview({ url, mime: blob.type });
    });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [response]);
  return preview && <section className="space-y-3 rounded border p-4">
    <p><G k="documents.template_copy.legend" /></p>
    {preview.mime === "application/pdf" ? <iframe className="h-[32rem] w-full" src={preview.url} title={guidanceBody(guidance, "admin.templates.preview")} /> :
      <p><G k="admin.templates.preview.docx" /></p>}
    <a className="underline" href={preview.url} download={`template-copy.${preview.mime === "application/pdf" ? "pdf" : "docx"}`}><G k="documents.download_copy" fallback="Download template copy" /></a>
  </section>;
}
export function TemplateApprovalCard({ id }: { id: string }) {
  const cache = useQueryClient(), [values, setValues] = useState<Record<string, string>>({});
  const detail = useQuery<TemplateDetail>({ queryKey: [...TEMPLATE_QUERY, "detail", id], queryFn: () => templateJson(`/versions/${encodeURIComponent(id)}`) });
  const mutate = useMutation({ mutationFn: () => templateJson(`/versions/${encodeURIComponent(id)}/${detail.data?.template.status === "draft" ? "approve" : "retire"}`, "POST", {
    ...values, effectiveFrom: values.effectiveFrom || null, retireOn: values.retireOn || undefined,
  }), onSuccess: async () => { setValues({}); await cache.invalidateQueries({ queryKey: TEMPLATE_QUERY }); } });
  const row = detail.data?.template;
  const effective = useMutation({ mutationFn: () => templateJson(`/versions/${encodeURIComponent(id)}/effective`, "POST", {
    confirmation: values.confirmation, reason: values.reason, effectiveFrom: values.effectiveFrom || null,
  }), onSuccess: () => cache.invalidateQueries({ queryKey: TEMPLATE_QUERY }) });
  if (!row) return <TemplateError error={detail.error} />;
  const approval = row.status === "draft", manifest = JSON.parse(row.manifest_json ?? "{}");
  return <section className="space-y-3 rounded border p-4" data-testid="template-approval">
    <h3 className="font-medium">{row.title} · <G k="documents.row_version" vars={{ version: row.version }} fallback="Version {version}" /></h3>
    <p><G k={approval ? "admin.templates.approve.effect" : "admin.templates.retire.effect"} /></p>
    <p><G k="admin.templates.usage.count" vars={{ count: detail.data?.usage ?? 0 }} /></p>
    {(manifest.source_package_version ?? manifest.source_version) && <p><G k="admin.templates.package_version" vars={{ version: String(manifest.source_package_version ?? manifest.source_version) }} /></p>}
    <details><summary><G k="admin.templates.review_record" fallback="Recorded package and counsel review" /></summary><pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(JSON.parse(row.review_record_json ?? "null"), null, 2)}</pre></details>
    {row.status !== "retired" && <form className="space-y-3" onSubmit={event => { event.preventDefault(); mutate.mutate(); }}>
      {approval && <div className="grid gap-3 sm:grid-cols-2">{[
        ["reviewer", "admin.templates.reviewer"], ["firm", "admin.templates.firm"], ["reviewedAt", "admin.templates.reviewed_at"],
        ["counselReference", "admin.templates.counsel_reference"],
      ].map(([name, key]) => <Field key={name} labelKey={key}><Input required={name !== "effectiveFrom"} type={["reviewedAt", "effectiveFrom"].includes(name) ? "date" : "text"}
        value={values[name] ?? ""} onChange={event => setValues({ ...values, [name]: event.target.value })} /></Field>)}</div>}
      {approval && row.supersedes_version !== null && <Field labelKey="admin.templates.prior_policy"><select className="w-full rounded border p-2" required value={values.priorVersionPolicy ?? ""} onChange={event => setValues({ ...values, priorVersionPolicy: event.target.value })}>
        <option value=""><G k="admin.templates.choose" /></option>
        {["keep", "retire_now", "retire_on"].map(value => <option key={value} value={value}><G k={`admin.templates.prior.${value}`} /></option>)}
      </select></Field>}
      {(!approval || values.priorVersionPolicy === "retire_on") && <Field labelKey="admin.templates.retire_on"><Input type="date" required={approval} value={values.retireOn ?? ""} onChange={event => setValues({ ...values, retireOn: event.target.value })} /></Field>}
      <Field labelKey="admin.templates.reason"><Input required value={values.reason ?? ""} onChange={event => setValues({ ...values, reason: event.target.value })} /></Field>
      <Field labelKey="admin.templates.confirm_key"><code className="block break-all text-xs">{row.template_key}</code><Input required value={values.confirmation ?? ""} onChange={event => setValues({ ...values, confirmation: event.target.value })} /></Field>
      <Field labelKey="admin.templates.effective_from"><Input type="date" value={values.effectiveFrom ?? ""} onChange={event => setValues({ ...values, effectiveFrom: event.target.value })} /></Field>
      <Button disabled={mutate.isPending || values.confirmation !== row.template_key || !values.reason?.trim()}><G k={approval ? "admin.templates.approve" : "admin.templates.retire"} fallback={approval ? "Approve this version" : "Record retirement"} /></Button>
      {!approval && <Button className="ml-2" type="button" variant="outline" disabled={effective.isPending || values.confirmation !== row.template_key || !values.reason?.trim()} onClick={() => effective.mutate()}><G k="admin.templates.effective.save" fallback="Save effective date" /></Button>}
      {approval && <Link className="ml-4 text-sm underline" href={`/admin/templates/${encodeURIComponent(row.template_key)}`}><G k="admin.templates.keep_draft" fallback="Keep as draft and open detail" /></Link>}
    </form>}
    <TemplateError error={mutate.error ?? effective.error} />
  </section>;
}
export { DisclosureNotice, Button, Input };
