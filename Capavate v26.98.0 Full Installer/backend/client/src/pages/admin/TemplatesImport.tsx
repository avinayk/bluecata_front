import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useSearch } from "wouter";
import { TemplateReadinessSection } from "./TemplateReadinessSection";
import type { CatalogueVariable } from "./templatesReadiness";
import { G, Field, TemplateFrame, TemplateError, TemplatePreview, TemplateApprovalCard, DisclosureNotice, Button, Input, TEMPLATE_QUERY, templateJson, templateRequest, type KindRow, type TemplateRow } from "./TemplatesShared";

interface Report {
  blockers: Array<{ templateKey: string; code: string; details: unknown }>;
  warnings: Array<{ templateKey: string; guidanceKey: string; variableKey?: string }>;
  templates: Array<{ templateKey: string; title: string; fixtures: number; fixtureNames: string[]; newKind: boolean }>;
  ignoredEntries: Array<{ path: string; declaredSize: number }>; templateIds?: string[]; reviewedTemplates?: string[];
}
interface Receipt { id: string; manifest_json: string; status: string; report_json: string | null; expires_at: string }
export default function TemplatesImport() {
  const search = new URLSearchParams(useSearch()), id = search.get("id"), single = search.get("single") === "1";
  const [, navigate] = useLocation(), cache = useQueryClient();
  const [step, setStep] = useState(1), [file, setFile] = useState<File | null>(null), [descriptor, setDescriptor] = useState<File | null>(null);
  const [fixtures, setFixtures] = useState<File[]>([]), [source, setSource] = useState("");
  const [preview, setPreview] = useState<Response | null>(null), [missing, setMissing] = useState<string[]>([]), [open, setOpen] = useState("");
  const [chosenFixture, setChosenFixture] = useState<{ templateKey: string; fixtureName: string } | null>(null), [fixtureInputs, setFixtureInputs] = useState("");
  const receipt = useQuery<Receipt>({ queryKey: [...TEMPLATE_QUERY, "import", id], enabled: !!id, queryFn: () => templateJson(`/imports/${encodeURIComponent(id!)}`) });
  const report: Report | null = receipt.data?.report_json ? JSON.parse(receipt.data.report_json) : null;
  const manifest = receipt.data ? JSON.parse(receipt.data.manifest_json) : null;
  const coverage = useQuery<{ templates: TemplateRow[]; kinds: KindRow[] }>({ queryKey: [...TEMPLATE_QUERY, "coverage"], enabled: step === 4, queryFn: () => templateJson() });
  const variables = useQuery<{ variables: CatalogueVariable[] }>({ queryKey: [...TEMPLATE_QUERY, "variables"], enabled: step === 4, queryFn: () => templateJson("/variables") });
  const refresh = () => cache.invalidateQueries({ queryKey: TEMPLATE_QUERY });
  const upload = useMutation({ mutationFn: async () => {
    if (!file) throw new Error("admin.templates.import.step1");
    if (!single) return templateJson("/imports", "POST", file);
    if (!descriptor || !fixtures.length) throw new Error("admin.templates.import.step1");
    const m = JSON.parse(await descriptor.text()), [jurisdiction, legalForm] = String(m.template_key ?? "").split(".");
    const fixtureValues = await Promise.all(fixtures.map(async f => {
      const v = JSON.parse(await f.text());
      return { ...v, name: f.name.replace(/\.json$/i, "").split(".").at(-1), inputs: v.inputs ?? v, expected_missing: v.expected_missing ?? [] };
    }));
    const body = new FormData(); body.set("file", file);
    body.set("metadata", JSON.stringify({ jurisdiction, legalForm, manifest: m, format: file.name.endsWith(".html") ? "html_pdf" : "docx", sourceLabel: source, reviewRecord: m.review_record ?? null, fixtures: fixtureValues }));
    return templateJson("/single-file-imports", "POST", body);
  }, onSuccess: (result: Receipt) => { navigate(`/admin/templates/import?id=${encodeURIComponent(result.id)}`); setStep(1); void refresh(); } });
  const validate = useMutation({ mutationFn: () => templateJson(`/imports/${id}/validate`, "POST", {}), onSuccess: async () => { await refresh(); setStep(2); } });
  const apply = useMutation({ mutationFn: () => templateJson(`/imports/${id}/apply`, "POST", {}), onSuccess: async () => { await refresh(); setStep(3); } });
  const chooseFixture = useMutation({ mutationFn: async (chosen: { templateKey: string; fixtureName: string }) => {
    const fixture = await templateJson(`/imports/${id}/fixture?templateKey=${encodeURIComponent(chosen.templateKey)}&fixtureName=${encodeURIComponent(chosen.fixtureName)}`);
    setChosenFixture(chosen); setFixtureInputs(JSON.stringify(fixture.inputs, null, 2));
  } });
  const render = useMutation({ mutationFn: async () => {
    let inputs: unknown; try { inputs = JSON.parse(fixtureInputs); } catch { throw new Error("admin.templates.fixture.inputs_help"); }
    const response = await templateRequest(`/imports/${id}/render`, "POST", { ...chosenFixture, inputs });
    setMissing(JSON.parse(response.headers.get("X-Document-Missing") ?? "[]")); setPreview(response);
  }, onSuccess: refresh });
  const review = useMutation({ mutationFn: (body: { templateKey: string; looksRight: boolean }) => templateJson(`/imports/${id}/review`, "POST", body), onSuccess: refresh });
  const expired = receipt.data?.status === "expired" || receipt.data?.status === "abandoned";
  const records = coverage.data?.templates.filter(t => report?.templateIds?.includes(t.id)) ?? [];
  const catalogue = variables.data?.variables;
  return <TemplateFrame titleKey={single ? "admin.templates.single.start" : "admin.templates.import.start"} titleFallback={single ? "Add single template" : "Import template package"}>
    <div className="flex flex-wrap gap-2" role="group">{[1, 2, 3, 4].map(n => <Button key={n} variant={step === n ? "default" : "outline"} disabled={n !== 1 && (!id || !!expired || (n > 2 && !report?.templateIds?.length))}
      onClick={() => setStep(n)}><G k={`admin.templates.import.step${n}.heading`} /></Button>)}</div>
    <progress className="h-2 w-full" max={4} value={step} />
    <p><G k={`admin.templates.import.step${step}`} /></p>
    <TemplateError error={receipt.error ?? upload.error ?? validate.error ?? apply.error ?? render.error ?? review.error ?? chooseFixture.error} />
    {expired ? <p role="alert"><G k="admin.templates.import.expired" /></p> : <>
      {step === 1 && <section className="space-y-4">
        {!id && <form className="max-w-xl space-y-4" onSubmit={event => { event.preventDefault(); upload.mutate(); }}>
          <Field labelKey={single ? "admin.templates.single.file" : "admin.templates.package_file"}><Input type="file" accept={single ? ".docx,.html" : ".zip"} required onChange={e => setFile(e.target.files?.[0] ?? null)} /></Field>
          {single && <>
            <Field labelKey="admin.templates.single.manifest"><Input type="file" accept=".json" required onChange={e => setDescriptor(e.target.files?.[0] ?? null)} /></Field>
            <Field labelKey="admin.templates.single.fixtures"><Input type="file" accept=".json" multiple required onChange={e => setFixtures(Array.from(e.target.files ?? []))} /></Field>
            <Field labelKey="admin.templates.source"><Input value={source} onChange={e => setSource(e.target.value)} required /></Field>
          </>}
          <Button disabled={!file || upload.isPending}><G k="admin.templates.upload" /></Button>
        </form>}
        {manifest && <section className="space-y-3 rounded border p-4">
          <h2 className="font-medium"><G k="admin.templates.manifest_summary" /></h2>
          <p>{manifest.package_name ?? manifest.legal_form?.replace(/_/g, " ")} · {manifest.jurisdiction_code?.replace(/_/g, " ")} · {manifest.prepared_by}</p>
          <p><G k="admin.templates.package_version" vars={{ version: manifest.package_version }} /></p>
          <p><G k="admin.templates.import.counts" vars={{ templates: report?.templates.length ?? 0, fixtures: report?.templates.reduce((sum, t) => sum + t.fixtures, 0) ?? 0 }} /></p>
          <p><G k={manifest.review_record ? "admin.templates.review.present" : "admin.templates.review.absent"} /></p>
          <p><G k={receipt.data!.status === "applied" ? "admin.templates.import.resume_review" : "admin.templates.import.resume_until"} vars={{ date: receipt.data!.expires_at }} /></p>
          <Button disabled={validate.isPending} onClick={() => validate.mutate()}><G k="admin.templates.validate" /></Button>
        </section>}
      </section>}
      {step === 2 && report && <section className="space-y-4">
        {report.templates.map(template => {
          const blockers = report.blockers.filter(b => b.templateKey === template.templateKey);
          return <article className="space-y-2 rounded border p-4" key={template.templateKey}>
            <h2 className="font-medium" title={template.templateKey}>{template.title}</h2>
            <ul className="text-sm">{["placeholders", "kind", "fixtures"].map(check => <li key={check}><G k={`admin.templates.check.${check}`} />: <G k={blockers.some(b => check === "placeholders" ? b.code === "TEMPLATE_PLACEHOLDER_UNKNOWN" : check === "kind" ? b.code === "TEMPLATE_KIND_METADATA_REQUIRED" : !["TEMPLATE_PLACEHOLDER_UNKNOWN", "TEMPLATE_KIND_METADATA_REQUIRED"].includes(b.code)) ? "admin.templates.check.blocked" : "admin.templates.check.passed"} /></li>)}</ul>
            {template.newKind && <p><G k="admin.templates.kind.new" /></p>}
            {blockers.map((b, i) => <div role="alert" key={i}><p><G k={b.code === "TEMPLATE_PLACEHOLDER_UNKNOWN" ? "admin.templates.unknown_placeholder" : b.code === "TEMPLATE_KIND_METADATA_REQUIRED" ? "admin.templates.kinds.what" : "admin.templates.import.step1"} /></p>
              <pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(b.details, null, 2)}</pre></div>)}
            {report.warnings.filter(w => w.templateKey === template.templateKey).map((w, i) => <p className="text-sm" key={i}><G k={w.guidanceKey} /> {w.variableKey}</p>)}
          </article>;
        })}
        {!!report.ignoredEntries.length && <details className="rounded border p-4"><summary><G k="admin.templates.import.not_imported.heading" vars={{ count: report.ignoredEntries.length }} /></summary>
          <p><G k="admin.templates.import.not_imported" /></p><ul className="break-all text-xs">{report.ignoredEntries.map(entry => <li key={entry.path}>{entry.path} · <G k="admin.templates.bytes" vars={{ count: entry.declaredSize }} /></li>)}</ul>
        </details>}
        {!!report.blockers.length && <p role="alert"><G k="admin.templates.import.blocked" vars={{ count: report.blockers.length }} /></p>}
        <Button disabled={!!report.blockers.length || apply.isPending} onClick={() => apply.mutate()}><G k="admin.templates.create_drafts" /></Button>
      </section>}
      {step === 3 && report && <section className="space-y-4">
        <DisclosureNotice disclosureKey="templates.responsibility" />
        {report.templates.map(template => <article key={template.templateKey} className="space-y-3 rounded border p-4">
          <h2 className="font-medium">{template.title}</h2><div className="flex flex-wrap gap-2">{template.fixtureNames.map(name => <Button key={name} variant="outline" disabled={chooseFixture.isPending} onClick={() => chooseFixture.mutate({ templateKey: template.templateKey, fixtureName: name })}><G k="admin.templates.fixture.render" vars={{ name }} /></Button>)}</div>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={report.reviewedTemplates?.includes(template.templateKey) ?? false} disabled={review.isPending}
            onChange={e => review.mutate({ templateKey: template.templateKey, looksRight: e.target.checked })} /><G k="admin.templates.looks_right" /></label>
        </article>)}
        {chosenFixture && <form className="space-y-3" onSubmit={e => { e.preventDefault(); render.mutate(); }}>
          <Field labelKey="admin.templates.fixture.inputs"><textarea className="min-h-48 w-full rounded border p-3 font-mono text-xs" value={fixtureInputs} onChange={e => setFixtureInputs(e.target.value)} /></Field>
          <p className="text-sm"><G k="admin.templates.fixture.inputs_help" /></p><Button disabled={render.isPending}><G k="admin.templates.preview" /></Button>
        </form>}
        <TemplatePreview response={preview} />{preview && <p><G k="admin.templates.missing.count" vars={{ count: missing.length }} /> {missing.join(", ")}</p>}
        <Button onClick={() => setStep(4)}><G k="admin.templates.review.next" /></Button>
      </section>}
      {step === 4 && report && <section className="space-y-4">
        <p><G k="admin.templates.import.result" vars={{ approved: records.filter(r => r.status === "approved").length, draft: records.filter(r => r.status === "draft").length, kinds: report.templates.filter(t => t.newKind).length }} /></p>
        {records.map(row => <details key={row.id} className="rounded border p-3" onToggle={event => { if (event.currentTarget.open) setOpen(row.id); }}>
          <summary className="cursor-pointer">{row.title} · <G k={`documents.state.${row.status}`} /></summary>{open === row.id && <TemplateApprovalCard id={row.id} />}
        </details>)}
        <TemplateReadinessSection rows={records} kinds={coverage.data?.kinds ?? []} catalogue={Array.isArray(catalogue) ? catalogue : null} loading={coverage.isLoading || variables.isLoading} />
        <Link className="inline-block rounded border px-4 py-2" href="/admin/templates"><G k="admin.templates.open_coverage" /></Link>
      </section>}
    </>}
  </TemplateFrame>;
}
