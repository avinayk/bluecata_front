/**
 * The shape of a jurisdiction pack's components and the pure steps the admin
 * pack form uses to build it from choices (Wave 1 fix round, I-W1-22). The
 * form never types JSON: it picks records that exist in the database, and
 * these functions turn the picks into the same object the API takes. The
 * server checks the shape exactly as before.
 */
export type SourceStatus = "draft" | "approved" | "retired";
export type StoredStatus = "draft" | "approved";

export interface Versioned {
  key: string;
  version: number;
  status: StoredStatus;
}
export interface Unversioned {
  key: string;
  status: StoredStatus;
}

export interface PackComponentsValue {
  rule_set: Versioned | null;
  attestation_types: Unversioned[];
  document_templates: Versioned[];
  filing_rules: Versioned | null;
  tax_package: Unversioned | null;
  distribution_sequence: Unversioned | null;
  adapter_key: string | null;
}

export interface RuleSetOption {
  key: string;
  version: number;
  status: SourceStatus;
  ruleCount: number;
  legalForm: string | null;
}
export interface AttestationTypeOption {
  key: string;
  version: number;
  status: SourceStatus;
  title: string;
}
export interface DocumentTemplateOption {
  key: string;
  version: number;
  status: SourceStatus;
  title: string;
  documentKind: string;
  legalForm: string;
}
export interface PackOptionsPayload {
  // W2 G4 filing rule set reference
  filingRuleSets?: Array<{ key: string; version: number; status: SourceStatus; title: string; legalForm: string; ruleSetKey: string }>;
  ruleSets: RuleSetOption[];
  attestationTypes: AttestationTypeOption[];
  documentTemplates: DocumentTemplateOption[];
}

/** The components that have no catalogue yet: counsel-reference records for later waves. */
export const FREE_KEY_COMPONENTS = ["filing_rules", "tax_package", "distribution_sequence"] as const;
export type FreeKeyComponent = (typeof FREE_KEY_COMPONENTS)[number];

/** The order the form shows the rows in. */
export const COMPONENT_ORDER = [
  "rule_set",
  "attestation_types",
  "document_templates",
  "filing_rules",
  "tax_package",
  "distribution_sequence",
  "adapter_key",
] as const;

export function emptyComponents(): PackComponentsValue {
  return {
    rule_set: null,
    attestation_types: [],
    document_templates: [],
    filing_rules: null,
    tax_package: null,
    distribution_sequence: null,
    adapter_key: null,
  };
}

/** A pack stores draft or approved only; a retired source is stored as draft and cannot be chosen. */
export const storedStatus = (s: SourceStatus): StoredStatus => (s === "approved" ? "approved" : "draft");

/** Fill any member the API returned as absent, so the form always holds the full shape. */
export function componentsFromStored(stored: Record<string, unknown> | null | undefined): PackComponentsValue {
  const base = emptyComponents();
  const s = (stored ?? {}) as Partial<PackComponentsValue>;
  return {
    rule_set: s.rule_set ?? base.rule_set,
    attestation_types: s.attestation_types ?? base.attestation_types,
    document_templates: s.document_templates ?? base.document_templates,
    filing_rules: s.filing_rules ?? base.filing_rules,
    tax_package: s.tax_package ?? base.tax_package,
    distribution_sequence: s.distribution_sequence ?? base.distribution_sequence,
    adapter_key: s.adapter_key ?? base.adapter_key,
  };
}

export const ruleSetFrom = (o: RuleSetOption): Versioned => ({ key: o.key, version: o.version, status: storedStatus(o.status) });
export const attestationFrom = (o: AttestationTypeOption): Unversioned => ({ key: o.key, status: storedStatus(o.status) });
export const templateFrom = (o: DocumentTemplateOption): Versioned => ({ key: o.key, version: o.version, status: storedStatus(o.status) });

export const findRuleSet = (o: PackOptionsPayload, c: { key: string; version: number }) =>
  o.ruleSets.find((x) => x.key === c.key && x.version === c.version) ?? null;
export const findAttestation = (o: PackOptionsPayload, key: string) => o.attestationTypes.find((x) => x.key === key) ?? null;
export const findTemplate = (o: PackOptionsPayload, c: { key: string; version: number }) =>
  o.documentTemplates.find((x) => x.key === c.key && x.version === c.version) ?? null;

/**
 * Take the status of every chosen record from its source record. A choice the
 * database no longer holds keeps the status it was stored with, so nothing
 * changes silently. The free-key components keep what the administrator set.
 */
export function syncFromSources(value: PackComponentsValue, options: PackOptionsPayload): PackComponentsValue {
  const rs = value.rule_set ? findRuleSet(options, value.rule_set) : null;
  return {
    ...value,
    rule_set: value.rule_set && rs ? ruleSetFrom(rs) : value.rule_set,
    attestation_types: value.attestation_types.map((c) => {
      const o = findAttestation(options, c.key);
      return o ? attestationFrom(o) : c;
    }),
    document_templates: value.document_templates.map((c) => {
      const o = findTemplate(options, c);
      return o ? templateFrom(o) : c;
    }),
  };
}

/** The body the form sends: the same object a caller of the API would send. */
export function componentsBody(value: PackComponentsValue, options: PackOptionsPayload | null): PackComponentsValue {
  return options ? syncFromSources(value, options) : value;
}
