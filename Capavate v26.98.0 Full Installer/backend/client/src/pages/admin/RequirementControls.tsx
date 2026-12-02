import { useState, type ReactNode } from "react";
import { GuidanceText } from "@/lib/guidance";
import type { RequirementFormOptions } from "./requirementForm";

export const controlClass = "block w-full rounded-md border bg-background p-2 text-sm";
export function T({ name, vars, fallback }: { name: string; vars?: Record<string, string | number>; fallback?: string }) {
  return <GuidanceText k={`requirements.admin.form.${name}`} audience="admin" vars={vars} fallback={fallback} />;
}
export function Field({ name, children }: { name: string; children: ReactNode }) {
  return <label className="block space-y-1 text-sm"><span className="font-medium"><T name={name} /></span>{children}</label>;
}
export function Choice({ value, onChange, values, required = false, namespace }: {
  value: string; onChange: (value: string) => void; values: (string | { code: string; label: string })[];
  required?: boolean; namespace?: string;
}) {
  return <select className={controlClass} required={required} value={value} onChange={event => onChange(event.target.value)}>
    <option value="" disabled={required}><T name={required ? "choose" : "not_set"} /></option>
    {values.map(option => {
      const code = typeof option === "string" ? option : option.code;
      return <option value={code} key={code}>{namespace ? <T name={`${namespace}.${code}`} />
        : <T name="value" vars={{ value: typeof option === "string" ? option : option.label }} />}</option>;
    })}
  </select>;
}
const editable = (value: unknown) => value === null || ["string", "number", "boolean"].includes(typeof value);
export function ParameterFields({ kind, params, onChange, options }: {
  kind: string; params: Record<string, unknown>; onChange: (value: Record<string, unknown>) => void; options: RequirementFormOptions;
}) {
  const [duplicateCondition, setDuplicateCondition] = useState(false);
  const put = (key: string, value: unknown) => {
    const next = { ...params };
    if (value === undefined) delete next[key]; else next[key] = value;
    onChange(next);
  };
  const scalar = (key: string, type = "text") => <Field name={`param.${key}`}><input className={controlClass} type={type}
    min={type === "number" ? 1 : undefined} step={type === "number" ? 1 : undefined}
    value={typeof params[key] === "string" || typeof params[key] === "number" ? String(params[key]) : ""}
    onChange={event => put(key, event.target.value === "" ? undefined : type === "number" ? Number(event.target.value) : event.target.value)} /></Field>;
  const keys = kind === "holder_cap_within_limit" ? ["cap_source", "cap", "count_entities_as"]
    : kind === "accreditation_declared" ? ["min_version"]
    : kind === "relationship_eligibility" ? ["attestation_type_key"]
    : kind === "residency_declared" ? ["vehicle_field"] : [];
  const when = params.when && typeof params.when === "object" && !Array.isArray(params.when)
    ? params.when as Record<string, unknown> : {};
  const conditions = Object.entries(when);
  const unsupportedWhen = params.when !== undefined && (params.when === null || typeof params.when !== "object" || Array.isArray(params.when));
  const changeCondition = (index: number, key: string, value: unknown) => {
    if (conditions.some(([other], otherIndex) => otherIndex !== index && other === key)) {
      setDuplicateCondition(true); return;
    }
    setDuplicateCondition(false);
    const next = [...conditions];
    next[index] = [key, value];
    put("when", Object.fromEntries(next));
  };
  return <div className="space-y-3">
    {kind === "holder_cap_within_limit" && <>
      <p className="text-sm text-muted-foreground"><T name="cap_help" /></p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field name="param.cap_source"><Choice value={typeof params.cap_source === "string" ? params.cap_source : ""} onChange={value => put("cap_source", value || undefined)} values={options.capSources} namespace="cap_source" /></Field>
        {scalar("cap", "number")}
        <Field name="param.count_entities_as"><Choice value={typeof params.count_entities_as === "string" ? params.count_entities_as : ""} onChange={value => put("count_entities_as", value || undefined)} values={options.entityCountModes} namespace="entity_count" /></Field>
      </div>
      <p className="text-sm text-muted-foreground"><T name="count_help" /></p>
    </>}
    {kind === "accreditation_declared" && scalar("min_version", "number")}
    {kind === "relationship_eligibility" && scalar("attestation_type_key")}
    {kind === "residency_declared" && <><p className="text-sm text-muted-foreground"><T name="vehicle_field_help" /></p>{scalar("vehicle_field")}</>}
    {keys.length === 0 && <p className="text-sm text-muted-foreground"><T name="no_parameters" /></p>}
    {Object.keys(params).some(key => !keys.includes(key) && key !== "when") &&
      <p className="text-sm text-muted-foreground"><T name="preserved" /></p>}
    <details className="rounded border p-3">
      <summary className="cursor-pointer text-sm font-medium"><T name="conditions" fallback="Optional vehicle applicability conditions" /></summary>
      <p className="my-2 text-sm text-muted-foreground"><T name="conditions_help" /></p>
      {duplicateCondition && <p role="alert"><T name="condition_duplicate" /></p>}
      {unsupportedWhen && <p><T name="preserved" /></p>}
      {conditions.map(([key, value], index) => editable(value) ? <div key={index} className="my-3 grid items-end gap-2 sm:grid-cols-4">
        <Field name="condition_key"><input required className={controlClass} value={key} onChange={event => changeCondition(index, event.target.value, value)} /></Field>
        <Field name="condition_type"><Choice value={value === null ? "null" : typeof value} namespace="type"
          values={["string", "number", "boolean", "null"]} required onChange={type => changeCondition(index, key,
            type === "null" ? null : type === "boolean" ? false : type === "number" ? 0 : "")} /></Field>
        <Field name="condition_value">{typeof value === "boolean"
          ? <Choice value={String(value)} values={["true", "false"]} namespace="boolean" required onChange={next => changeCondition(index, key, next === "true")} />
          : <input className={controlClass} disabled={value === null} type={typeof value === "number" ? "number" : "text"}
            value={value === null ? "" : String(value)} onChange={event => changeCondition(index, key, typeof value === "number" ? Number(event.target.value) : event.target.value)} />}</Field>
        <button type="button" className="rounded border p-2 text-sm" onClick={() => {
          const next = { ...when }; delete next[key]; put("when", Object.keys(next).length ? next : undefined);
        }}><T name="remove_condition" fallback="Remove this condition" /></button>
      </div> : <p key={key}><T name="preserved" /></p>)}
      <button type="button" className="mt-2 rounded border px-3 py-2 text-sm" disabled={unsupportedWhen || Object.hasOwn(when, "")}
        onClick={() => put("when", { ...when, "": "" })}><T name="add_condition" fallback="Add a condition" /></button>
    </details>
  </div>;
}
