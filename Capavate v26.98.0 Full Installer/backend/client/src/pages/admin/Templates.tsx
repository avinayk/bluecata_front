import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { G, Field, TemplateFrame, TemplateError, TEMPLATE_QUERY, templateJson, type TemplateRow, type KindRow } from "./TemplatesShared";

export function coverageState(rows: TemplateRow[]): "approved" | "draft" | "retired" | "missing" {
  const present = rows.filter(row => row.storage_key);
  return present.some(row => row.status === "approved") ? "approved" : present.some(row => row.status === "draft") ? "draft" : present.length ? "retired" : "missing";
}
/** Seeded wording of each coverage cell (0278:46, :47, :51, :50), shown while no approved record can be read. */
const COVERAGE_FALLBACK: Record<ReturnType<typeof coverageState>, string> = { approved: "Approved", draft: "Draft, not approved", retired: "Retired", missing: "No template yet" };
export default function Templates() {
  const [jurisdiction, setJurisdiction] = useState(""), [state, setState] = useState(""), [scope, setScope] = useState("");
  const query = useQuery<{ templates: TemplateRow[]; kinds: KindRow[] }>({ queryKey: [...TEMPLATE_QUERY, "coverage"], queryFn: () => templateJson() });
  const imports = useQuery<{ imports: Array<{ id: string; status: string; expires_at: string }> }>({ queryKey: [...TEMPLATE_QUERY, "imports"], queryFn: () => templateJson("/imports") });
  const kinds = query.data?.kinds ?? [], templates = query.data?.templates ?? [];
  const forms = [...new Set(["ontario_lp", "ontario_corporation", "delaware_lp", "delaware_llc", ...templates.map(t => t.legal_form)])];
  const jurisdictionFor = (form: string) => templates.find(t => t.legal_form === form)?.jurisdiction_code ?? (form.startsWith("ontario_") ? "canadian_lp" : "delaware");
  const columns = forms.filter(form => !jurisdiction || jurisdictionFor(form) === jurisdiction);
  const scopes = [...new Set(kinds.map(k => k.party_scope))].filter(value => !scope || value === scope);
  const labels: Record<string, string> = { ontario_lp: "admin.templates.form.ontario_lp", ontario_corporation: "admin.templates.form.ontario_corporation", delaware_lp: "admin.templates.form.delaware_lp", delaware_llc: "admin.templates.form.delaware_llc" };
  const formLabel = (form: string) => labels[form] ? <G k={labels[form]} /> : form.replace(/_/g, " ");
  return <TemplateFrame titleKey="admin.templates.heading" titleFallback="Templates">
    <p className="text-sm text-muted-foreground"><G k="admin.templates.what" /></p>
    <div className="flex flex-wrap gap-3"><Link className="rounded bg-primary px-4 py-2 text-primary-foreground" href="/admin/templates/import"><G k="admin.templates.import.start" fallback="Import template package" /></Link>
      <Link className="rounded border px-4 py-2" href="/admin/templates/import?single=1"><G k="admin.templates.single.start" fallback="Add single template" /></Link></div>
    <div className="grid gap-3 sm:grid-cols-3">
      <Field labelKey="admin.templates.filter.jurisdiction"><select className="w-full rounded border p-2" value={jurisdiction} onChange={e => setJurisdiction(e.target.value)}><option value=""><G k="admin.templates.all" /></option>{["canadian_lp", "delaware"].map(v => <option key={v} value={v}><G k={`admin.templates.jurisdiction.${v}`} /></option>)}</select></Field>
      <Field labelKey="admin.templates.filter.state"><select className="w-full rounded border p-2" value={state} onChange={e => setState(e.target.value)}><option value=""><G k="admin.templates.all" /></option>{["approved", "draft", "retired", "missing"].map(v => <option key={v} value={v}><G k={`admin.templates.coverage.${v}`} /></option>)}</select></Field>
      <Field labelKey="admin.templates.filter.scope"><select className="w-full rounded border p-2" value={scope} onChange={e => setScope(e.target.value)}><option value=""><G k="admin.templates.all" /></option>{[...new Set(kinds.map(k => k.party_scope))].map(v => <option key={v} value={v}><G k={`admin.templates.scope.${v}`} /></option>)}</select></Field>
    </div>
    {query.isPending && <p role="status"><G k="documents.loading" /></p>}<TemplateError error={query.error ?? imports.error} />
    {query.data && columns.map(form => {
      const counts = { approved: 0, draft: 0, retired: 0, missing: 0 };
      for (const kind of kinds) counts[coverageState(templates.filter(t => t.legal_form === form && t.document_kind === kind.code))]++;
      return <div key={form} className="text-sm"><span className="font-medium">{formLabel(form)}: </span><G k="admin.templates.coverage.summary" vars={{ ...counts, total: kinds.length }} />
        {!templates.some(t => t.legal_form === form && t.storage_key) && <p className="mt-1 text-muted-foreground"><G k="admin.templates.coverage.empty_help" /></p>}</div>;
    })}
    <div className="overflow-x-auto"><table className="w-full border-collapse text-left text-sm"><thead><tr><th className="p-3"><G k="admin.templates.kind" /></th>{columns.map(form => <th key={form} className="p-3">{formLabel(form)}</th>)}</tr></thead>
      {scopes.map(group => <tbody key={group}><tr><th colSpan={columns.length + 1} className="bg-muted p-3"><G k={`admin.templates.scope.${group}`} /></th></tr>
        {kinds.filter(kind => kind.party_scope === group && (!state || columns.some(form => coverageState(templates.filter(t => t.document_kind === kind.code && t.legal_form === form)) === state))).map(kind => <tr key={kind.code} className="border-b">
          <th className="p-3 font-medium" title={kind.code}>{kind.label}</th>{columns.map(form => {
            const rows = templates.filter(t => t.document_kind === kind.code && t.legal_form === form), cell = coverageState(rows);
            const row = rows.filter(t => t.status === cell && t.storage_key).sort((a, b) => b.version - a.version)[0] ?? rows[0];
            const review = row ? JSON.parse(row.review_record_json ?? "{}") : null;
            return <td key={form} className="p-3"><Link className={`inline-block rounded border px-3 py-2 ${cell === "approved" ? "border-green-300 bg-green-50 text-green-900" : cell === "draft" ? "border-amber-300 bg-amber-50 text-amber-950" : "text-muted-foreground"}`}
              data-testid={`coverage-${cell}`} title={review?.approval?.firm ?? undefined} href={row ? `/admin/templates/${encodeURIComponent(row.template_key)}` : "/admin/templates/import?single=1"}>
              <G k={`admin.templates.coverage.${cell}`} fallback={COVERAGE_FALLBACK[cell]} />{row?.storage_key && <span className="block text-xs"><G k="documents.row_version" vars={{ version: row.version }} /></span>}
            </Link></td>;
          })}</tr>)}</tbody>)}</table></div>
    {!!imports.data?.imports.length && <section className="space-y-2"><h2 className="font-medium"><G k="admin.templates.import.resume" fallback="Resume an import" /></h2>{imports.data.imports.map(receipt => <p key={receipt.id}>
      <Link className="underline" href={`/admin/templates/import?id=${encodeURIComponent(receipt.id)}`}><G k={receipt.status === "applied" ? "admin.templates.import.resume_review" : "admin.templates.import.resume_until"} vars={{ date: receipt.expires_at }} fallback={receipt.status === "applied" ? "Review imported versions" : "Resume import; pending upload expires {date}."} /></Link>
    </p>)}</section>}
  </TemplateFrame>;
}
