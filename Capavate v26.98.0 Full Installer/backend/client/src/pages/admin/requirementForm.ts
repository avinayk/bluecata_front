/** Pure wire builders shared by the guided form and its server contract tests. */
export interface RequirementFormOptions {
  ruleSets: { key: string; version: number }[];
  jurisdictions: { code: string; label: string }[];
  legalForms: { code: string; label: string }[];
  requirementKinds: string[];
  actions: string[];
  evidenceOwners: string[];
  investorKinds: string[];
  residencies: { code: string; label: string }[];
  offeringBases: string[];
  capSources: string[];
  entityCountModes: string[];
}
export interface RuleFormDraft {
  ruleSetKey: string; version: string; jurisdiction: string; legalForm: string;
  investorKind: string; residency: string; offeringBasis: string; action: string;
  kind: string; key: string; maxAgeDays: string; evidenceOwner: string; guidanceKey: string;
}
export const emptyRuleDraft = (): RuleFormDraft => ({
  ruleSetKey: "", version: "", jurisdiction: "", legalForm: "", investorKind: "",
  residency: "", offeringBasis: "", action: "", kind: "", key: "",
  maxAgeDays: "", evidenceOwner: "", guidanceKey: "",
});
export function createRulePayload(draft: RuleFormDraft, params: Record<string, unknown>, reason: string) {
  return {
    rule_set_key: draft.ruleSetKey, version: Number(draft.version),
    jurisdiction_code: draft.jurisdiction, legal_form: draft.legalForm === "__all" ? null : draft.legalForm,
    investor_kind: draft.investorKind, investor_residency: draft.residency, offering_basis: draft.offeringBasis,
    action: draft.action, requirement_kind: draft.kind, requirement_key: draft.key,
    max_age_days: draft.maxAgeDays === "" ? null : Number(draft.maxAgeDays),
    evidence_owner: draft.evidenceOwner, guidance_key: draft.guidanceKey,
    params_json: JSON.stringify(params), reason,
  };
}
export function updateParametersPayload(params: Record<string, unknown>, reason: string) {
  return { params_json: JSON.stringify(params), reason };
}
