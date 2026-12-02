import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { G, Field, TemplateFrame, TemplateError, Button, Input, TEMPLATE_QUERY, templateJson, type KindRow } from "./TemplatesShared";

function KindEditor({ kind }: { kind: KindRow }) {
  const cache = useQueryClient(), [value, setValue] = useState({ ...kind, founder_downloadable: !!kind.founder_downloadable }), [reason, setReason] = useState("");
  const save = useMutation({ mutationFn: () => templateJson(`/kinds/${encodeURIComponent(kind.code)}`, "PUT", { metadata: value, reason }),
    onSuccess: () => cache.invalidateQueries({ queryKey: TEMPLATE_QUERY }) });
  return <form className="space-y-3 rounded border p-4" onSubmit={e => { e.preventDefault(); save.mutate(); }}>
    <h2 className="font-medium" title={kind.code}>{kind.label}</h2>
    <p className="text-xs text-muted-foreground"><G k="admin.templates.kind.added" vars={{ date: kind.added_at, actor: kind.added_by }} /></p>
    <div className="grid gap-3 sm:grid-cols-2">
      <Field labelKey="admin.templates.kind.label"><Input value={value.label} onChange={e => setValue({ ...value, label: e.target.value })} required /></Field>
      <Field labelKey="admin.templates.filter.scope"><select className="w-full rounded border p-2" value={value.party_scope} onChange={e => setValue({ ...value, party_scope: e.target.value, founder_downloadable: e.target.value === "company_party" && value.founder_downloadable })}>
        {["vehicle", "subscription", "deployment", "company_party", "administration"].map(s => <option key={s} value={s}><G k={`admin.templates.scope.${s}`} /></option>)}</select></Field>
      <Field labelKey="admin.templates.kind.checklist"><Input value={value.checklist_row ?? ""} onChange={e => setValue({ ...value, checklist_row: e.target.value || null })} /></Field>
      <Field labelKey="admin.templates.kind.closing"><Input value={value.closing_item ?? ""} onChange={e => setValue({ ...value, closing_item: e.target.value || null })} /></Field>
    </div>
    <label className="flex gap-2 text-sm"><input type="checkbox" disabled={value.party_scope !== "company_party"} checked={value.founder_downloadable} onChange={e => setValue({ ...value, founder_downloadable: e.target.checked })} /><G k="admin.templates.kind.founder" /></label>
    <Field labelKey="admin.templates.reason"><Input value={reason} onChange={e => setReason(e.target.value)} required /></Field>
    <Button disabled={!reason.trim() || save.isPending}><G k="admin.templates.save" fallback="Save audited change" /></Button><TemplateError error={save.error} />
  </form>;
}
export default function TemplatesKinds() {
  const query = useQuery<{ kinds: KindRow[] }>({ queryKey: [...TEMPLATE_QUERY, "kinds"], queryFn: () => templateJson("/kinds") });
  return <TemplateFrame titleKey="admin.templates.kinds.heading" titleFallback="Document kinds"><p><G k="admin.templates.kinds.what" /></p>
    {query.isPending && <p role="status"><G k="documents.loading" /></p>}<TemplateError error={query.error} />
    <div className="grid gap-4 lg:grid-cols-2">{query.data?.kinds.map(kind => <KindEditor key={`${kind.code}:${kind.label}:${kind.party_scope}:${kind.founder_downloadable}`} kind={kind} />)}</div>
  </TemplateFrame>;
}
