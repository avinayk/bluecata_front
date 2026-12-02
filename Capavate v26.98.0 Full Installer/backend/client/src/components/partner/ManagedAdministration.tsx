/**
 * MSPV Wave 1 · G1 · W1-01a and W1-06 · the partner-side managed-tier pieces
 * outside the wizard.
 *
 *  - ClassicAdministrationFields: the classic create form's Administration
 *    choice (the same options as the wizard card), the services agreement
 *    reference for Capavate operations, and the partner responsibilities
 *    notice whose accepted version rides on the create request.
 *  - classicAdministrationBody: the create body keys the create handler reads
 *    (`administration`, `disclosureVersionId`); nothing for an unmanaged choice.
 *  - ManagedVehicleHeader: the "Managed" badge and Administration card on the
 *    vehicle page, reading `managed` from the managed-tier preview response
 *    (the managed columns are kept off the hashed vehicle record, LD-W1-33).
 *    The card shows the partner responsibilities notice with the acceptance
 *    state of its active version (W1-06). Renders nothing for an unmanaged vehicle.
 */
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useGuidance, GUIDANCE_UNAVAILABLE_TEXT, type GuidanceResult } from "@/lib/guidance";
import { fmtLocaleDate } from "@/lib/format";
import { DisclosureNotice } from "@/components/DisclosureNotice";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MANAGED_ADMINISTRATION_OPTIONS } from "@shared/spvWizardCatalogue";

export interface ClassicAdministration {
  administration: string;
  servicesAgreementRef: string;
  disclosureVersionId: string | null;
}
export const CLASSIC_ADMINISTRATION_EMPTY: ClassicAdministration = { administration: "unmanaged", servicesAgreementRef: "", disclosureVersionId: null };

export function classicAdministrationBody(a: ClassicAdministration): Record<string, unknown> {
  if (!a.administration || a.administration === "unmanaged") return {};
  return {
    administration: {
      administratorOfRecord: a.administration,
      servicesAgreementRef: a.servicesAgreementRef.trim() || null,
    },
    disclosureVersionId: a.disclosureVersionId,
  };
}

const PARTNER_NOTICE = "managed_vehicle.partner_responsibilities";

function text(g: GuidanceResult, key: string, part: "title" | "body"): string {
  const r = g.records[key];
  const v = r ? (part === "title" ? r.title : r.body) : null;
  return v || GUIDANCE_UNAVAILABLE_TEXT;
}

export function ClassicAdministrationFields({ value, onChange, disabled }: { value: ClassicAdministration; onChange: (next: ClassicAdministration) => void; disabled?: boolean }) {
  const keys = [
    "managed.card.title", "managed.card.services_agreement", "wizard.administration.help.what", "managed.administrator.vs_parties", "managed.administrator.available_soon",
    "wizard.services_agreement_ref.help.what",
    ...MANAGED_ADMINISTRATION_OPTIONS.map(([v]) => `wizard.administration.option.${v}.label`),
  ];
  const g = useGuidance(keys, { audience: "partner" });
  if (g.status === "loading") return null;
  const managed = value.administration !== "unmanaged";
  return (
    <div className="mt-2 rounded-md border p-3 space-y-2" data-testid="spv-classic-administration">
      <div className="font-medium">{text(g, "managed.card.title", "title")}</div>
      <p className="text-xs text-[var(--cv-color-text-muted)]">{text(g, "wizard.administration.help.what", "body")}</p>
      <div className="space-y-1" role="radiogroup">
        {MANAGED_ADMINISTRATION_OPTIONS.map(([v, , , soon]) => (
          <label key={v} className={`flex items-center gap-2 text-sm ${soon ? "opacity-60" : ""}`}>
            <input
              type="radio" name="spv-classic-administration" value={v} checked={value.administration === v}
              disabled={disabled || !!soon}
              onChange={() => onChange({ ...value, administration: v, disclosureVersionId: v === "unmanaged" ? null : value.disclosureVersionId })}
              data-testid={`radio-classic-administration-${v}`}
            />
            <span>{text(g, `wizard.administration.option.${v}.label`, "body")}</span>
            {soon ? <span className="text-xs text-[var(--cv-color-text-muted)]">{text(g, "managed.administrator.available_soon", "title")}</span> : null}
          </label>
        ))}
      </div>
      <p className="text-xs text-[var(--cv-color-text-muted)]">{text(g, "managed.administrator.vs_parties", "body")}</p>
      {value.administration === "capavate_operations" ? (
        <div>
          <Label htmlFor="spv-classic-services-agreement">{text(g, "managed.card.services_agreement", "title")}</Label>
          <p className="text-xs text-[var(--cv-color-text-muted)]">{text(g, "wizard.services_agreement_ref.help.what", "body")}</p>
          <Input id="spv-classic-services-agreement" value={value.servicesAgreementRef} disabled={disabled} onChange={(e) => onChange({ ...value, servicesAgreementRef: e.target.value })} data-testid="input-classic-services-agreement" />
        </div>
      ) : null}
      {managed ? (
        <DisclosureNotice disclosureKey={PARTNER_NOTICE} onAccepted={({ versionId }) => { if (value.disclosureVersionId !== versionId) onChange({ ...value, disclosureVersionId: versionId }); }} />
      ) : null}
    </div>
  );
}

interface ManagedFactsView {
  administratorOfRecord: string;
  servicesAgreementRef: string | null;
  managedTierEnabledAt: string;
  founderAcceptanceRequired: boolean;
}

/** The vehicle's managed facts from the managed-tier preview, null while unknown or for an unmanaged vehicle.
 *  MSPV W2: shared with SpvDetailTabs, which mounts the managed-only panels on it (one cached read). */
export function useManagedFacts(spvId: string) {
  return useQuery<{ managed: ManagedFactsView | null }>({
    queryKey: ["/api/partner/me/spv", spvId, "managed-tier/preview"],
    queryFn: async () => (await apiRequest("GET", `/api/partner/me/spv/${encodeURIComponent(spvId)}/managed-tier/preview`)).json(),
    staleTime: 60_000,
  });
}

export function ManagedVehicleHeader({ spvId }: { spvId: string }) {
  const q = useManagedFacts(spvId);
  const m = q.data?.managed ?? null;
  const g = useGuidance(m ? [
    "managed.badge", "managed.card.title", "managed.card.administrator", "managed.card.services_agreement", "managed.card.since",
    `wizard.administration.option.${m.administratorOfRecord}.label`,
  ] : [], { audience: "partner" });
  if (!m || g.status === "loading") return null;
  const rows: Array<[string, string, string]> = [
    ["administrator", text(g, "managed.card.administrator", "title"), text(g, `wizard.administration.option.${m.administratorOfRecord}.label`, "body")],
    ["since", text(g, "managed.card.since", "title"), fmtLocaleDate(m.managedTierEnabledAt)],
  ];
  if (m.servicesAgreementRef) rows.push(["services_agreement", text(g, "managed.card.services_agreement", "title"), m.servicesAgreementRef]);
  return (
    <div className="mb-3 rounded-md border p-3 text-sm" data-testid={`spv-managed-card-${spvId}`}>
      <div className="flex items-center gap-2">
        <Badge variant="secondary" title={text(g, "managed.badge", "body")} data-testid={`spv-managed-badge-${spvId}`}>{text(g, "managed.badge", "title")}</Badge>
        <span className="font-medium">{text(g, "managed.card.title", "title")}</span>
      </div>
      <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
        {rows.map(([k, label, v]) => (
          <div key={k} className="contents">
            <dt className="text-[var(--cv-color-text-muted)]">{label}</dt>
            <dd data-testid={`spv-managed-${k}-${spvId}`}>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3">
        <DisclosureNotice disclosureKey={PARTNER_NOTICE} />
      </div>
    </div>
  );
}
