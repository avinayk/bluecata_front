import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GuidanceText } from "@/lib/guidance";
import { Choice, controlClass, Field, ParameterFields, T } from "./RequirementControls";
import { createRulePayload, emptyRuleDraft, updateParametersPayload, type RequirementFormOptions } from "./requirementForm";

interface Rule {
  id: string; rule_set_key: string; version: number; status: string; requirement_key: string;
  requirement_kind: string; guidance_key: string; params_json: string | null; action: string;
}
type Mutate = (path: string, method: string, body: unknown) => Promise<boolean>;
async function read<T>(path = ""): Promise<T> {
  const response = await fetch(`/api/admin/requirements${path}`, { credentials: "include" });
  if (!response.ok) throw new Error("requirements.admin.refused");
  return response.json();
}
function NewRule({ options, mutate, pending }: { options: RequirementFormOptions; mutate: Mutate; pending: boolean }) {
  const [draft, setDraft] = useState(emptyRuleDraft);
  const [setChoice, setSetChoice] = useState("");
  const [params, setParams] = useState<Record<string, unknown>>({});
  const [reason, setReason] = useState("");
  const set = (key: keyof typeof draft, value: string) => setDraft(previous => ({ ...previous, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await mutate("", "POST", createRulePayload(draft, params, reason))) {
      setDraft(emptyRuleDraft()); setSetChoice(""); setParams({}); setReason("");
    }
  };
  return <form aria-labelledby="new-rule-heading" onSubmit={submit} className="space-y-4 rounded-lg border bg-card p-5">
    <h2 id="new-rule-heading" className="text-lg font-semibold"><T name="new_rule" fallback="Add a draft requirement" /></h2>
    <p className="text-sm text-muted-foreground"><T name="new_help" /></p>
    <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Field name="rule_set"><select className={controlClass} required value={setChoice} onChange={event => {
        const value = event.target.value; setSetChoice(value);
        const stored = options.ruleSets.find(item => JSON.stringify([item.key, item.version]) === value);
        setDraft(previous => ({ ...previous, ruleSetKey: stored?.key ?? "", version: stored ? String(stored.version) : "" }));
      }}>
        <option value="" disabled><T name="choose" /></option>
        {options.ruleSets.map(item => <option key={JSON.stringify(item)} value={JSON.stringify([item.key, item.version])}><T name="set" vars={{ key: item.key, version: item.version }} /></option>)}
        <option value="__new"><T name="new_set" /></option>
      </select></Field>
      {setChoice === "__new" && <>
        <Field name="set_key"><input required className={controlClass} value={draft.ruleSetKey} onChange={event => set("ruleSetKey", event.target.value)} /></Field>
      </>}
      <Field name="version"><input required type="number" min="1" step="1" className={controlClass} value={draft.version} onChange={event => set("version", event.target.value)} /></Field>
      <Field name="jurisdiction"><Choice required value={draft.jurisdiction} onChange={value => set("jurisdiction", value)} values={options.jurisdictions} /></Field>
      <Field name="legal_form"><select required className={controlClass} value={draft.legalForm} onChange={event => set("legalForm", event.target.value)}>
        <option value="" disabled><T name="choose" /></option><option value="__all"><T name="any" /></option>
        {options.legalForms.map(item => <option key={item.code} value={item.code}><T name="coded_value" vars={{ label: item.label, code: item.code }} /></option>)}
      </select></Field>
      <Field name="investor_kind"><Choice required value={draft.investorKind} onChange={value => set("investorKind", value)} values={options.investorKinds} namespace="investor_kind" /></Field>
      <Field name="residency"><select required className={controlClass} value={draft.residency} onChange={event => set("residency", event.target.value)}>
        <option value="" disabled><T name="choose" /></option><option value="any"><T name="any" /></option>
        {options.residencies.map(item => <option value={item.code} key={item.code}><T name="coded_value" vars={{ label: item.label, code: item.code }} /></option>)}
      </select></Field>
      <Field name="offering_basis"><Choice required value={draft.offeringBasis} onChange={value => set("offeringBasis", value)} values={options.offeringBases} namespace="basis" /></Field>
      <Field name="action"><Choice required value={draft.action} onChange={value => set("action", value)} values={options.actions} namespace="action" /></Field>
      <Field name="kind"><Choice required value={draft.kind} onChange={value => set("kind", value)} values={options.requirementKinds} namespace="kind" /></Field>
      <Field name="requirement_key"><input required className={controlClass} value={draft.key} onChange={event => set("key", event.target.value)} /></Field>
      <Field name="max_age"><input type="number" min="1" step="1" className={controlClass} value={draft.maxAgeDays} onChange={event => set("maxAgeDays", event.target.value)} /></Field>
      <Field name="owner"><Choice required value={draft.evidenceOwner} onChange={value => set("evidenceOwner", value)} values={options.evidenceOwners} namespace="owner" /></Field>
      <Field name="guidance_key"><input required className={controlClass} value={draft.guidanceKey} onChange={event => set("guidanceKey", event.target.value)} /></Field>
    </fieldset>
    <fieldset disabled={pending} className="space-y-4">
      {draft.kind && <ParameterFields kind={draft.kind} params={params} onChange={setParams} options={options} />}
      <Field name="reason"><input className={controlClass} value={reason} onChange={event => setReason(event.target.value)} /></Field>
      <button disabled={pending} className="rounded border px-4 py-2"><T name="create" fallback="Save new draft requirement" /></button>
    </fieldset>
  </form>;
}
function RuleEditor({ rule, options, mutate, pending }: { rule: Rule; options: RequirementFormOptions; mutate: Mutate; pending: boolean }) {
  const parsed: unknown = rule.params_json === null ? {} : JSON.parse(rule.params_json);
  const [params, setParams] = useState<Record<string, unknown> | null>(() =>
    parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null);
  const [dirty, setDirty] = useState(false);
  const [reason, setReason] = useState("");
  return <article className="space-y-3 rounded-md border p-4">
    <h3 className="font-medium"><T name="rule" vars={{ key: rule.requirement_key, action: rule.action, state: rule.status }} fallback="{key}: {action}, {state}" /></h3>
    <GuidanceText k={rule.guidance_key} audience="admin" />
    <form onSubmit={event => {
      event.preventDefault();
      void mutate(`/${rule.id}`, "PATCH", dirty && params ? updateParametersPayload(params, reason) : { params_json: rule.params_json, reason });
    }}>
      <fieldset disabled={pending || rule.status !== "draft"} className="space-y-3">
        {params ? <ParameterFields kind={rule.requirement_kind} params={params} options={options}
          onChange={value => { setParams(value); setDirty(true); }} /> : <>
          <p><T name="unsupported_shape" /></p><button type="button" className="rounded border p-2"
            onClick={() => { setParams({}); setDirty(true); }}><T name="replace_parameters" fallback="Replace this parameter value with empty parameters" /></button>
        </>}
        {rule.status === "draft" && <>
          <Field name="reason"><input className={controlClass} value={reason} onChange={event => setReason(event.target.value)} /></Field>
          <button className="rounded border px-4 py-2"><T name="save" fallback="Save draft parameters" /></button>
        </>}
      </fieldset>
    </form>
    <details className="rounded border p-3"><summary className="cursor-pointer text-sm"><T name="stored" fallback="As stored: read-only audit details" /></summary>
      <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(rule, null, 2)}</pre>
    </details>
  </article>;
}
function RuleSet({ rules, options, mutate, pending }: { rules: Rule[]; options: RequirementFormOptions; mutate: Mutate; pending: boolean }) {
  const [counselReference, setCounselReference] = useState("");
  const [reason, setReason] = useState("");
  const first = rules[0], drafts = rules.filter(rule => rule.status === "draft");
  return <section className="space-y-4 rounded-lg border bg-card p-5" aria-labelledby={`set-${first.id}`}>
    <h2 id={`set-${first.id}`} className="text-lg font-semibold"><T name="set" vars={{ key: first.rule_set_key, version: first.version }} fallback="{key}, version {version}" /></h2>
    {rules.map(rule => <RuleEditor key={`${rule.id}:${rule.params_json}`} {...{ rule, options, mutate, pending }} />)}
    {drafts.length > 0 && <form className="space-y-3 rounded-md border p-4" onSubmit={event => {
      event.preventDefault(); void mutate("/approve", "POST", { key: first.rule_set_key, version: first.version, counselReference, reason });
    }}>
      <p className="font-medium"><T name="approval_list" vars={{ count: drafts.length }} /></p>
      <ul className="list-inside list-disc text-sm">{drafts.map(rule => <li key={rule.id}><T name="approval_rule" vars={{ key: rule.requirement_key, kind: rule.requirement_kind, action: rule.action }} /></li>)}</ul>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="counsel_reference"><input required disabled={pending} className={controlClass} value={counselReference} onChange={event => setCounselReference(event.target.value)} /></Field>
        <Field name="reason"><input required disabled={pending} className={controlClass} value={reason} onChange={event => setReason(event.target.value)} /></Field>
      </div>
      <button disabled={pending || !reason.trim() || !counselReference.trim()} className="rounded border px-4 py-2"><T name="approve_set" fallback="Approve all drafts in this set" /></button>
    </form>}
  </section>;
}
export default function Requirements() {
  const cache = useQueryClient();
  const [resultKey, setResultKey] = useState("");
  const [pending, setPending] = useState(false);
  const query = useQuery<{ rules: Rule[] }>({ queryKey: ["admin-requirements"], queryFn: () => read<{ rules: Rule[] }>() });
  const options = useQuery<RequirementFormOptions>({ queryKey: ["admin-requirements", "options"], queryFn: () => read<RequirementFormOptions>("/options") });
  const mutate: Mutate = async (path, method, body) => {
    setPending(true);
    try {
      const response = await fetch(`/api/admin/requirements${path}`, {
        method, credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.guidanceKey ?? "requirements.admin.refused");
      setResultKey("requirements.admin.saved");
      await cache.invalidateQueries({ queryKey: ["admin-requirements"] });
      return true;
    } catch (error) { setResultKey(error instanceof Error ? error.message : "requirements.admin.refused"); return false; }
    finally { setPending(false); }
  };
  const groups = new Map<string, Rule[]>();
  for (const rule of query.data?.rules ?? []) {
    const key = JSON.stringify([rule.rule_set_key, rule.version]);
    groups.set(key, [...(groups.get(key) ?? []), rule]);
  }
  return <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
    <h1 className="text-2xl font-semibold"><GuidanceText k="requirements.admin.title" audience="admin" fallback="Requirement rules" /></h1>
    {resultKey && <p role="status"><GuidanceText k={resultKey} audience="admin" /></p>}
    {(query.isPending || options.isPending) && <p><GuidanceText k="requirements.admin.loading" audience="admin" /></p>}
    {(query.isError || options.isError) && <p role="alert"><GuidanceText k="requirements.admin.refused" audience="admin" /></p>}
    {options.data && query.data && <>
      <NewRule options={options.data} mutate={mutate} pending={pending} />
      {query.data.rules.length === 0 && <p><GuidanceText k="requirements.admin.empty" audience="admin" /></p>}
      {Array.from(groups).map(([key, rules]) => <RuleSet key={key} {...{ rules, options: options.data, mutate, pending }} />)}
    </>}
  </main>;
}
