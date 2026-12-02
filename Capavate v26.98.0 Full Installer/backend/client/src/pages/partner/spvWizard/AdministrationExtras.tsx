/**
 * MSPV Wave 1 · G1 · W1-01a · what the wizard adds around the Administration
 * card (LD-W1-27): the sentence separating it from the party questions, the
 * one-line summary of the choice, and the operator pre-fill for "my firm".
 */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useGuidance, interpolate, GuidanceText, GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";
import type { WizardValues } from "@shared/spvWizardCatalogue";

/** "Managed by my firm" pre-fills the operator answer with "My firm" when it is still empty. */
export function withAdministrationPrefill(patch: WizardValues, current: WizardValues): WizardValues {
  if (patch.administration !== "sponsor_partner") return patch;
  const operator = current.operator;
  if (typeof operator === "string" && operator !== "") return patch;
  return { ...patch, operator: "partner" };
}

const VS = "managed.administrator.vs_parties";
const SUMMARY = "wizard.administration.summary";

export function AdministrationExtras({ values, summaryOnly = false }: { values: WizardValues; summaryOnly?: boolean }) {
  const choice = typeof values.administration === "string" ? values.administration : "";
  const optionKey = choice ? `wizard.administration.option.${choice}.label` : "";
  const g = useGuidance(optionKey ? [VS, SUMMARY, optionKey] : [VS], { audience: "partner" });
  if (g.status === "loading") return null;
  const body = (k: string) => g.records[k]?.body ?? GUIDANCE_UNAVAILABLE_TEXT;
  return (
    <div className="mt-3 space-y-1 text-sm" data-testid="wizard-administration-extras">
      {summaryOnly ? null : <p className="text-slate-600" data-testid="wizard-administration-vs-parties">{body(VS)}</p>}
      {optionKey ? (
        <p className="font-medium text-slate-800" data-testid="wizard-administration-summary">
          {g.records[SUMMARY] ? interpolate(g.records[SUMMARY].body, { choice: body(optionKey) }) : GUIDANCE_UNAVAILABLE_TEXT}
        </p>
      ) : null}
    </div>
  );
}

interface MembershipSummary { companyId: string; state: string; allowed: boolean; guidanceKey: string }

/** The create screen's administration line and, for a managed single-deal vehicle, the
 *  company's membership sentence from the strict canonical read (LD-W1-25). */
export function ManagedCreateSummary({ values }: { values: WizardValues }) {
  const managed = typeof values.administration === "string" && values.administration !== "" && values.administration !== "unmanaged";
  const companyId = values.deal === "one" && typeof values.company === "string" ? values.company : "";
  const q = useQuery<MembershipSummary>({
    queryKey: ["/api/partner/me/companies", companyId, "membership-summary"],
    enabled: managed && companyId !== "",
    queryFn: async () => (await apiRequest("GET", `/api/partner/me/companies/${encodeURIComponent(companyId)}/membership-summary`)).json(),
  });
  const membershipKey = q.isError ? "managed.membership.unavailable" : q.data?.guidanceKey ?? "";
  return (
    <div className="mb-4 rounded border border-slate-200 bg-slate-50 p-3" data-testid="wizard-create-administration">
      <AdministrationExtras values={values} summaryOnly />
      {managed && membershipKey ? (
        <p className="mt-1 text-sm text-slate-700" data-testid="wizard-create-membership" data-state={q.isError ? "unavailable" : q.data?.state}>
          <GuidanceText k={membershipKey} audience="partner" />
        </p>
      ) : null}
    </div>
  );
}
