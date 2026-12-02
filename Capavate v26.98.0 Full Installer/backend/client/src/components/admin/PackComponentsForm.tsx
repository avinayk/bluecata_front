/**
 * Guided controls for the components of a jurisdiction pack (Wave 1 fix round,
 * I-W1-22). Replaces the JSON text box. Each component is a labelled row:
 *
 *   rule set, attestation types, document templates: the key is chosen from
 *   the records that exist in the database (the pack-options route); the
 *   status beside a choice is read from that record and cannot be edited.
 *
 *   tax package, distribution sequence: no catalogue exists yet
 *   (they are counsel-reference records for later waves), so the key is typed
 *   and the status is chosen. The help text says so.
 *   W2 G4 filing rule set reference: filing rules now use stored set ids and source status.
 *
 * Rows the legal form needs are highlighted. A collapsed read-only disclosure
 * shows the components as stored, for audit. Every sentence comes from a
 * guidance record; the labels and field names are literal.
 */
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
// W2 G4 filing rule set reference
import { Button } from "@/components/ui/button";
import { GuidanceText } from "@/lib/guidance";
import {
  COMPONENT_ORDER,
  attestationFrom,
  findAttestation,
  findRuleSet,
  findTemplate,
  ruleSetFrom,
  templateFrom,
  type FreeKeyComponent,
  type PackComponentsValue,
  type PackOptionsPayload,
  type SourceStatus,
  type StoredStatus,
} from "@/lib/packComponents";

const PART_LABEL: Record<(typeof COMPONENT_ORDER)[number], string> = {
  rule_set: "Rule set",
  attestation_types: "Investor attestation types",
  document_templates: "Document templates",
  filing_rules: "Filing rules",
  tax_package: "Tax package",
  distribution_sequence: "Distribution sequence",
  adapter_key: "Adapter",
};

const STATUS_LABEL: Record<SourceStatus, string> = { draft: "Draft", approved: "Approved", retired: "Retired" };

const SELECT_CLASS = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const KEY = "jurisdiction.admin.pack_form";

interface Props {
  value: PackComponentsValue;
  onChange: (next: PackComponentsValue) => void;
  options: PackOptionsPayload | null;
  optionsError: boolean;
  /** The part names the legal form needs approved. Null until a legal form is chosen. */
  required: readonly string[] | null;
  /** The components exactly as the server holds them; null for a draft not yet saved. */
  stored: Record<string, unknown> | null;
}

function Row({ name, needed, children }: { name: (typeof COMPONENT_ORDER)[number]; needed: boolean; children: ReactNode }) {
  return (
    <div
      className={`space-y-2 rounded-md border p-3 ${needed ? "border-primary bg-primary/5" : ""}`}
      data-testid={`pack-part-${name}`}
      data-needed={needed ? "true" : "false"}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{PART_LABEL[name]}</span>
        {needed ? (
          <Badge data-testid={`pack-part-needed-${name}`}>
            <GuidanceText k={`${KEY}.needed_badge`} />
          </Badge>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground" data-testid={`pack-part-help-${name}`}>
        <GuidanceText k={`${KEY}.help.${name}`} />
      </p>
      {children}
    </div>
  );
}

function FromSource({ id, status }: { id: string; status: SourceStatus | StoredStatus }) {
  return (
    <span className="text-xs text-muted-foreground" data-testid={id}>
      <GuidanceText k={`${KEY}.status_from_source`} vars={{ status: STATUS_LABEL[status] }} />
    </span>
  );
}

function NotFound({ id, status }: { id: string; status: StoredStatus }) {
  return (
    <span className="text-xs text-destructive" data-testid={id}>
      <GuidanceText k={`${KEY}.status_not_found`} vars={{ status: STATUS_LABEL[status] }} />
    </span>
  );
}

function NothingAvailable({ part }: { part: string }) {
  return (
    <p className="text-sm text-muted-foreground" data-testid={`pack-none-${part}`}>
      <GuidanceText k={`${KEY}.none_available`} vars={{ part }} />
    </p>
  );
}

export function PackComponentsForm({ value, onChange, options, optionsError, required, stored }: Props) {
  const needs = (name: string) => (required ? required.includes(name) : false);
  const set = (patch: Partial<PackComponentsValue>) => onChange({ ...value, ...patch });

  // W2 G4 filing rule set reference: filing rules no longer use the free-key controls.
  const setFree = (name: Exclude<FreeKeyComponent, "filing_rules">, patch: { key?: string; status?: StoredStatus }) => {
    const current = value[name];
    const next = {
      key: patch.key ?? current?.key ?? "",
      status: patch.status ?? current?.status ?? "draft",
    };
    if (next.key.trim() === "") return set({ [name]: null } as Partial<PackComponentsValue>);
    set({ [name]: next } as Partial<PackComponentsValue>);
  };

  const freeRow = (name: Exclude<FreeKeyComponent, "filing_rules">) => {
    const current = value[name];
    return (
      <Row name={name} needed={needs(name)}>
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <Label htmlFor={`pack-${name}-key`}>Key</Label>
            <Input id={`pack-${name}-key`} data-testid={`input-pack-${name}-key`} maxLength={120} value={current?.key ?? ""} onChange={(e) => setFree(name, { key: e.target.value })} />
          </div>
          <div>
            <Label htmlFor={`pack-${name}-status`}>Status</Label>
            <select
              id={`pack-${name}-status`}
              className={SELECT_CLASS}
              data-testid={`select-pack-${name}-status`}
              value={current?.status ?? "draft"}
              disabled={!current}
              onChange={(e) => setFree(name, { status: e.target.value as StoredStatus })}
            >
              <option value="draft">Draft</option>
              <option value="approved">Approved</option>
            </select>
          </div>
        </div>
      </Row>
    );
  };

  const ruleSetId = value.rule_set ? `${value.rule_set.key}@${value.rule_set.version}` : "";
  const ruleSetSource = options && value.rule_set ? findRuleSet(options, value.rule_set) : null;

  return (
    <div className="space-y-3" data-testid="pack-components-form">
      <p className="text-sm text-muted-foreground" data-testid="pack-components-intro">
        <GuidanceText k={`${KEY}.intro`} />
      </p>
      {optionsError ? (
        <p className="text-sm text-destructive" data-testid="pack-options-error">
          <GuidanceText k={`${KEY}.options_error`} />
        </p>
      ) : null}

      <Row name="rule_set" needed={needs("rule_set")}>
        {options && options.ruleSets.length === 0 && !value.rule_set ? <NothingAvailable part="rule sets" /> : null}
        <Label htmlFor="pack-rule-set">Rule set</Label>
        <select
          id="pack-rule-set"
          className={SELECT_CLASS}
          data-testid="select-pack-rule-set"
          value={ruleSetId}
          disabled={!options}
          onChange={(e) => {
            const o = options?.ruleSets.find((x) => `${x.key}@${x.version}` === e.target.value);
            set({ rule_set: o ? ruleSetFrom(o) : e.target.value === "" ? null : value.rule_set });
          }}
        >
          <option value="">None chosen</option>
          {value.rule_set && !ruleSetSource ? <option value={ruleSetId}>{`${value.rule_set.key} (version ${value.rule_set.version})`}</option> : null}
          {(options?.ruleSets ?? []).map((o) => (
            <option key={`${o.key}@${o.version}`} value={`${o.key}@${o.version}`} disabled={o.status === "retired"}>
              {`${o.key} (version ${o.version}, ${o.ruleCount} rules)`}
            </option>
          ))}
        </select>
        {value.rule_set ? (
          ruleSetSource ? (
            <FromSource id="status-pack-rule-set" status={ruleSetSource.status} />
          ) : options ? (
            <NotFound id="status-pack-rule-set" status={value.rule_set.status} />
          ) : null
        ) : null}
      </Row>

      <Row name="attestation_types" needed={needs("attestation_types")}>
        {options && options.attestationTypes.length === 0 && value.attestation_types.length === 0 ? <NothingAvailable part="attestation types" /> : null}
        <ul className="space-y-1">
          {(options?.attestationTypes ?? []).map((o) => {
            const on = value.attestation_types.some((c) => c.key === o.key);
            return (
              <li key={o.key} className="flex flex-wrap items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  id={`pack-attestation-${o.key}`}
                  data-testid={`check-pack-attestation-${o.key}`}
                  checked={on}
                  disabled={o.status === "retired" && !on}
                  onChange={(e) =>
                    set({
                      attestation_types: e.target.checked ? [...value.attestation_types, attestationFrom(o)] : value.attestation_types.filter((c) => c.key !== o.key),
                    })
                  }
                />
                <Label htmlFor={`pack-attestation-${o.key}`}>{`${o.title} (${o.key})`}</Label>
                <FromSource id={`status-pack-attestation-${o.key}`} status={o.status} />
              </li>
            );
          })}
          {value.attestation_types
            .filter((c) => options && !findAttestation(options, c.key))
            .map((c) => (
              <li key={c.key} className="flex flex-wrap items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  id={`pack-attestation-${c.key}`}
                  data-testid={`check-pack-attestation-${c.key}`}
                  checked
                  onChange={() => set({ attestation_types: value.attestation_types.filter((x) => x.key !== c.key) })}
                />
                <Label htmlFor={`pack-attestation-${c.key}`}>{c.key}</Label>
                <NotFound id={`status-pack-attestation-${c.key}`} status={c.status} />
              </li>
            ))}
        </ul>
      </Row>

      <Row name="document_templates" needed={needs("document_templates")}>
        {options && options.documentTemplates.length === 0 && value.document_templates.length === 0 ? <NothingAvailable part="document templates" /> : null}
        {[...new Set((options?.documentTemplates ?? []).map((t) => t.documentKind))].map((kind) => (
          <fieldset key={kind} className="space-y-1" data-testid={`group-pack-template-${kind}`}>
            <legend className="text-sm font-medium">{kind}</legend>
            {(options?.documentTemplates ?? [])
              .filter((t) => t.documentKind === kind)
              .map((t) => {
                const on = value.document_templates.some((c) => c.key === t.key && c.version === t.version);
                return (
                  <div key={`${t.key}@${t.version}`} className="flex flex-wrap items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      id={`pack-template-${t.key}-${t.version}`}
                      data-testid={`check-pack-template-${t.key}-${t.version}`}
                      checked={on}
                      disabled={t.status === "retired" && !on}
                      onChange={(e) =>
                        set({
                          document_templates: e.target.checked
                            ? [...value.document_templates, templateFrom(t)]
                            : value.document_templates.filter((c) => !(c.key === t.key && c.version === t.version)),
                        })
                      }
                    />
                    <Label htmlFor={`pack-template-${t.key}-${t.version}`}>{`${t.title} (${t.key}, version ${t.version})`}</Label>
                    <FromSource id={`status-pack-template-${t.key}-${t.version}`} status={t.status} />
                  </div>
                );
              })}
          </fieldset>
        ))}
        {value.document_templates
          .filter((c) => options && !findTemplate(options, c))
          .map((c) => (
            <div key={`${c.key}@${c.version}`} className="flex flex-wrap items-center gap-2 text-sm">
              <input
                type="checkbox"
                id={`pack-template-${c.key}-${c.version}`}
                data-testid={`check-pack-template-${c.key}-${c.version}`}
                checked
                onChange={() => set({ document_templates: value.document_templates.filter((x) => !(x.key === c.key && x.version === c.version)) })}
              />
              <Label htmlFor={`pack-template-${c.key}-${c.version}`}>{`${c.key} (version ${c.version})`}</Label>
              <NotFound id={`status-pack-template-${c.key}-${c.version}`} status={c.status} />
            </div>
          ))}
      </Row>

      {/* W2 G4 filing rule set reference */}
      <Row name="filing_rules" needed={needs("filing_rules")}>
        {value.filing_rules && !value.filing_rules.key.startsWith("frs_")
          && JSON.stringify(stored?.filing_rules) === JSON.stringify(value.filing_rules) ? <div className="space-y-2" data-testid="pack-legacy-filing-rules">
            <p className="text-sm"><GuidanceText k="filing.rules.pack.legacy" /></p>
            <p className="break-words font-mono text-xs">{JSON.stringify(value.filing_rules)}</p>
            <Button type="button" variant="outline" onClick={() => set({ filing_rules: null })}><GuidanceText k="filing.rules.pack.replace" /></Button>
          </div> : <>
            <Label htmlFor="pack-filing-rule-set"><GuidanceText k="filing.rules.pack.choose" /></Label>
            <select id="pack-filing-rule-set" className={SELECT_CLASS} data-testid="select-pack-filing-rule-set"
              value={value.filing_rules?.key ?? ""} disabled={!options} onChange={event => {
                const row = options?.filingRuleSets?.find(item => item.key === event.target.value);
                set({ filing_rules: row ? { key: row.key, version: row.version, status: row.status === "approved" ? "approved" : "draft" } : null });
              }}>
              <option value=""><GuidanceText k="filing.rules.pack.none" /></option>
              {value.filing_rules && !options?.filingRuleSets?.some(row => row.key === value.filing_rules?.key)
                ? <option value={value.filing_rules.key} disabled>{value.filing_rules.key}</option> : null}
              {options?.filingRuleSets?.map(row => <option key={row.key} value={row.key} disabled={row.status === "retired"}>
                {row.title} ({row.legalForm}, {row.version})
              </option>)}
            </select>
            {value.filing_rules ? <p data-testid="status-pack-filing-rule-set" className="text-sm">
              <GuidanceText k={`filing.rules.status.${options?.filingRuleSets?.find(row => row.key === value.filing_rules?.key)?.status ?? "unavailable"}`} />
            </p> : null}
          </>}
      </Row>
      {freeRow("tax_package")}
      {freeRow("distribution_sequence")}

      <Row name="adapter_key" needed={needs("adapter_key")}>
        <p className="text-sm" data-testid="text-pack-adapter">
          {value.adapter_key ? <GuidanceText k={`${KEY}.adapter_stored`} vars={{ adapter: value.adapter_key }} /> : <GuidanceText k={`${KEY}.adapter_none`} />}
        </p>
      </Row>

      <details className="rounded-md border p-3" data-testid="details-pack-components-json">
        <summary className="cursor-pointer text-sm font-medium">
          <GuidanceText k={`${KEY}.as_stored_summary`} />
        </summary>
        <p className="mt-2 text-xs text-muted-foreground">
          <GuidanceText k={`${KEY}.as_stored_help`} />
        </p>
        {stored ? (
          <pre className="mt-2 overflow-x-auto rounded-md bg-muted p-2 text-xs" data-testid="text-pack-components-json">
            {JSON.stringify(stored, null, 2)}
          </pre>
        ) : (
          <p className="mt-2 text-sm" data-testid="text-pack-components-json-none">
            <GuidanceText k={`${KEY}.as_stored_none`} />
          </p>
        )}
      </details>
    </div>
  );
}
