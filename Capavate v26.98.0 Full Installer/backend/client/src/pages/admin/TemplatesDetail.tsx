import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRoute } from "wouter";
import { G, Field, TemplateFrame, TemplateError, TemplatePreview, TemplateApprovalCard, DisclosureNotice, Button, TEMPLATE_QUERY, templateJson, templateRequest, type TemplateRow, type KindRow, type TemplateDetail } from "./TemplatesShared";

export default function TemplatesDetail() {
  const [, params] = useRoute("/admin/templates/:key"), key = params?.key ?? "";
  const [selected, setSelected] = useState(""), [tab, setTab] = useState("versions"), [compareId, setCompareId] = useState(""), [preview, setPreview] = useState<Response | null>(null);
  const [fixtureId, setFixtureId] = useState(""), [fixtureInputs, setFixtureInputs] = useState("");
  const versions = useQuery<{ versions: TemplateRow[] }>({ queryKey: [...TEMPLATE_QUERY, "versions", key], enabled: !!key, queryFn: () => templateJson(`/${encodeURIComponent(key)}/versions`) });
  const id = selected || versions.data?.versions[0]?.id;
  const detail = useQuery<TemplateDetail>({ queryKey: [...TEMPLATE_QUERY, "detail", id], enabled: !!id, queryFn: () => templateJson(`/versions/${id}`) });
  const kinds = useQuery<{ kinds: KindRow[] }>({ queryKey: [...TEMPLATE_QUERY, "kinds"], queryFn: () => templateJson("/kinds") });
  const text = useQuery<{ text: string }>({ queryKey: [...TEMPLATE_QUERY, "text", id], enabled: !!id && tab === "preview", queryFn: () => templateJson(`/versions/${id}/text`) });
  const history = useQuery<{ history: Array<{ id: string; actor_id: string; action: string; created_at: string; payload_json: string }> }>({ queryKey: [...TEMPLATE_QUERY, "history", id], enabled: !!id && tab === "history", queryFn: () => templateJson(`/versions/${id}/history`) });
  const comparison = useQuery<{ added: string[]; removed: string[]; requiredChanged: string[]; changedParagraphs: number; paragraphs: Array<{ left: string; right: string; changed: boolean }> }>({
    queryKey: [...TEMPLATE_QUERY, "compare", id, compareId], enabled: !!id && !!compareId && tab === "compare", queryFn: () => templateJson(`/compare?left=${id}&right=${compareId}`),
  });
  const render = useMutation({ mutationFn: async () => {
    let inputs: unknown; try { inputs = JSON.parse(fixtureInputs); } catch { throw new Error("admin.templates.fixture.inputs_help"); }
    setPreview(await templateRequest(`/versions/${id}/fixtures/${encodeURIComponent(fixtureId)}/render`, "POST", { inputs }));
  } });
  const row = detail.data?.template, kind = kinds.data?.kinds.find(k => k.code === row?.document_kind);
  const placeholders = detail.data?.placeholders ?? [];
  const manifest = JSON.parse(row?.manifest_json ?? "{}"), approved = versions.data?.versions.find(v => v.status === "approved");
  return <TemplateFrame titleKey="admin.templates.detail.heading" titleFallback="Template detail">
    <TemplateError error={versions.error ?? detail.error ?? kinds.error ?? history.error ?? comparison.error ?? render.error ?? text.error} />
    {row && <>
      <header className="space-y-2"><h2 className="text-lg font-semibold" title={row.template_key}>{row.title}</h2>
        <p className="text-sm">{kind?.label} · {kind && <G k={`admin.templates.scope.${kind.party_scope}`} />} · {row.jurisdiction_code.replace(/_/g, " ")} · {row.legal_form.replace(/_/g, " ")}</p>
        <p><G k={kind?.founder_downloadable ? "admin.templates.downloaders.founder" : "admin.templates.downloaders.partner"} /></p>
        {approved && <p><G k="admin.templates.current_approved" vars={{ version: approved.version, date: approved.effective_from ?? approved.approved_at ?? "" }} /></p>}
      </header>
      <Field labelKey="admin.templates.version"><select className="w-full rounded border p-2" value={id} onChange={e => { setSelected(e.target.value); setPreview(null); }}>{versions.data?.versions.map(v => <option key={v.id} value={v.id}>{v.version} · <G k={`documents.state.${v.status}`} /></option>)}</select></Field>
      <div className="flex flex-wrap gap-2" role="tablist">{["versions", "placeholders", "fixtures", "review", "usage", "history", "preview", "compare"].map(name => <Button key={name} role="tab" aria-selected={tab === name} variant={tab === name ? "default" : "outline"} onClick={() => setTab(name)}><G k={`admin.templates.tab.${name}`} /></Button>)}</div>
      {tab === "versions" && <section className="space-y-3">{versions.data?.versions.map(v => <article key={v.id} className="rounded border p-3">
        <p><G k="documents.row_version" vars={{ version: v.version }} /> · <G k={`documents.state.${v.status}`} /></p><p className="text-xs">{v.created_at} · {v.created_by} · {v.approved_at} · {v.approved_by}</p>
        <p className="whitespace-pre-wrap text-sm">{v.changelog}</p><Button variant="outline" onClick={() => { setSelected(v.id); setTab("review"); }}><G k="admin.templates.review.open" /></Button>
      </article>)}</section>}
      {tab === "placeholders" && <section className="space-y-4"><p><G k="admin.templates.counsel_blanks" vars={{ count: manifest.counsel_blanks?.length ?? 0 }} /></p>
        {[...new Set(placeholders.map(p => p.source))].map(source => <section key={source}><h3 className="font-medium"><G k={`admin.templates.source.${source}`} /></h3>
          <ul>{placeholders.filter(p => p.source === source).map(p => <li className="py-1 text-sm" key={p.key} title={p.key}>{p.label ?? p.key.replace(/[._]/g, " ")} · <G k={p.required ? "admin.templates.required" : "admin.templates.optional"} /></li>)}</ul>
        </section>)}</section>}
      {tab === "fixtures" && <section className="space-y-4"><DisclosureNotice disclosureKey="templates.responsibility" />{detail.data?.fixtures.map(f => <article key={f.id} className="rounded border p-3">
        <Button variant="outline" disabled={render.isPending} onClick={() => { setFixtureId(f.id); setFixtureInputs(JSON.stringify(JSON.parse(f.inputs_json), null, 2)); }}><G k="admin.templates.fixture.render" vars={{ name: f.name }} /></Button>
        <p className="mt-2 text-xs"><G k="admin.templates.missing.expected" /> {JSON.parse(f.expected_missing_json).join(", ")}</p>
      </article>)}{fixtureId && <form className="space-y-3" onSubmit={e => { e.preventDefault(); render.mutate(); }}>
        <Field labelKey="admin.templates.fixture.inputs"><textarea className="min-h-48 w-full rounded border p-3 font-mono text-xs" value={fixtureInputs} onChange={e => setFixtureInputs(e.target.value)} /></Field>
        <p className="text-sm"><G k="admin.templates.fixture.inputs_help" /></p><Button disabled={render.isPending}><G k="admin.templates.preview" /></Button>
      </form>}<TemplatePreview response={preview} /></section>}
      {tab === "review" && <TemplateApprovalCard id={row.id} />}
      {tab === "usage" && <p><G k="admin.templates.usage.count" vars={{ count: detail.data?.usage ?? 0 }} /></p>}
      {tab === "history" && <ul className="space-y-3">{history.data?.history.map(h => <li key={h.id} className="rounded border p-3"><p className="text-sm">{h.created_at} · {h.actor_id} · <G k={`admin.templates.audit.${h.action}`} /></p>
        <p className="text-sm">{JSON.parse(h.payload_json).reason}</p><details><summary><G k="admin.templates.audit.details" /></summary><pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(JSON.parse(h.payload_json).result, null, 2)}</pre></details>
      </li>)}</ul>}
      {tab === "preview" && <pre className="whitespace-pre-wrap break-words rounded border p-4 text-sm">{text.data?.text}</pre>}
      {tab === "compare" && <section className="space-y-4">
        <Field labelKey="admin.templates.compare.with"><select className="w-full rounded border p-2" value={compareId} onChange={e => setCompareId(e.target.value)}><option value=""><G k="admin.templates.choose" /></option>{versions.data?.versions.filter(v => v.id !== id).map(v => <option value={v.id} key={v.id}><G k="documents.row_version" vars={{ version: v.version }} /></option>)}</select></Field>
        {comparison.data && <><p><G k="admin.templates.compare.summary" vars={{ added: comparison.data.added.length, removed: comparison.data.removed.length, required: comparison.data.requiredChanged.length, paragraphs: comparison.data.changedParagraphs }} /></p>
          <div className="grid gap-4 sm:grid-cols-3">{(["added", "removed", "requiredChanged"] as const).map(field => <section key={field}><h3><G k={`admin.templates.compare.${field === "requiredChanged" ? "required_changed" : field}`} /></h3><ul className="break-all text-xs">{comparison.data![field].map(value => <li key={value}>{value}</li>)}</ul></section>)}</div>
          {comparison.data.paragraphs.map((p, i) => <div key={i} className={`grid gap-3 rounded border p-3 sm:grid-cols-2 ${p.changed ? "bg-amber-50 text-amber-950" : ""}`}><p className="whitespace-pre-wrap text-sm">{p.left}</p><p className="whitespace-pre-wrap text-sm">{p.right}</p></div>)}</>}
      </section>}
    </>}
  </TemplateFrame>;
}
