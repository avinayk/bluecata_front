import { useEffect, useRef, useState, type FC } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearch } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ReviewStateNotice from "@/components/reviewQueue/ReviewStateNotice";
import { SubscriptionDocumentChecklist } from "@/components/investor/SubscriptionDocumentChecklist"; /* MSPV W1-12 */
import { DisclosureNotice } from "@/components/DisclosureNotice"; /* MSPV W1-06 */
import { TaxFormRecordCard } from "@/components/investor/TaxFormRecordCard"; /* MSPV W1-09 fix round, I-W1-19: executed tax form recorded from the checklist item */

type Item = { key: string; kind: string; state: "satisfied" | "missing" | "expired" | "unavailable"; guidanceKey: string; detail?: string; record: { table: string; id: string; at: string } | null; performedBy: string | null };
type View = {
  managed: boolean; reuseAllowed: boolean; evaluation: { items: Item[]; guidanceKey?: string };
  consent: { text: string; textSha256: string; disclosureVersionId: string; disclosureBody: string } | null;
};
const actionKeys = ["soft_circle", "subscribe", "commit", "fund"] as const;
/* MSPV W1-12 (G4): the issued pack and executed record for this subscription, opened on the instance
   the deep link names (lead integration, replacing the Phase 2 placeholder). */
const DocumentChecklistItemSlot: FC<{ spvId: string; documentInstanceId: string | null; focus: boolean }> = ({ spvId, documentInstanceId }) => <SubscriptionDocumentChecklist spvId={spvId} documentInstanceId={documentInstanceId} />;

function HolderCapEvidence({ detail }: { detail?: string }) {
  let figures: { postWriteCount: number; cap: number } | null = null;
  try {
    const value = JSON.parse(detail ?? "null");
    if (value && Number.isSafeInteger(value.postWriteCount) && value.postWriteCount >= 0
      && Number.isSafeInteger(value.cap) && value.cap > 0) figures = value;
  } catch { /* An unreadable evaluation is not a holder count. */ }
  if (!figures) return <p><GuidanceText k="requirements.holder_cap.unavailable" /></p>;
  return <dl className="grid grid-cols-2 gap-2" data-testid="requirement-holder-cap">
    <dt><GuidanceText k="requirements.holder_cap.count" /></dt><dd>{figures.postWriteCount}</dd>
    <dt><GuidanceText k="requirements.holder_cap.limit" /></dt><dd>{figures.cap}</dd>
  </dl>;
}

function requirementLink(item: Item, spvId: string, entityId: string | null): string {
  const entity = entityId ? `entityId=${encodeURIComponent(entityId)}` : "";
  const vehicle = `/investor/companies/${encodeURIComponent(spvId)}`;
  if (item.kind === "document_signed") return `${vehicle}${entity ? `?${entity}` : ""}#managed-document-checklist`;
  if (item.key === "portfolio_vote_policy_recorded" || ["holder_cap_within_limit", "custom", "rule_set"].includes(item.kind)) return `${vehicle}${entity ? `?${entity}` : ""}#managed-requirements`;
  if (entityId && item.kind === "residency_declared") return "/investor/entities";
  if (item.kind === "accreditation_declared" || item.kind === "accreditation_verified") return `/investor/accreditation${entity ? `?${entity}` : ""}`;
  if (["beneficial_owners", "entity_registry_evidence", "ownership_confirmed", "signatory_authority"].includes(item.kind)) return `/investor/entities${entity ? `?${entity}` : ""}`;
  if (item.kind === "relationship_eligibility" || item.kind === "disclosure_accepted") return `/investor/attestations?spvId=${encodeURIComponent(spvId)}${entity ? `&${entity}` : ""}`;
  return `/investor/profile${entity ? `?${entity}` : ""}`;
}

export function RequirementItems({ items, subjectPage }: { items: Item[]; subjectPage?: { spvId: string; entityId: string | null } }) {
  return <ul className="space-y-3">{items.map((item) => <li key={`${item.kind}:${item.key}`} data-state={item.state} className="rounded border p-3">
    <p><GuidanceText k={item.guidanceKey} /></p>
    {item.kind === "holder_cap_within_limit" && <HolderCapEvidence detail={item.detail} />}
    <p><GuidanceText k={`requirements.state.${item.state}`} /></p>
    {item.kind === "tax_form_current" && subjectPage && <TaxFormRecordCard
      url={subjectPage.entityId ? `/api/investor/me/tax-forms?entityId=${encodeURIComponent(subjectPage.entityId)}` : "/api/investor/me/tax-forms"}
      audience="investor" />}
    {item.record && <dl className="text-xs">
      <dt><GuidanceText k="requirements.evidence.record" /></dt><dd>{item.record.table}:{item.record.id}</dd>
      <dt><GuidanceText k="requirements.evidence.date" /></dt><dd>{Number.isFinite(Date.parse(item.record.at))
        ? <time dateTime={item.record.at}>{new Date(item.record.at).toLocaleString()}</time>
        : <GuidanceText k="requirements.evidence.unknown" />}</dd>
      <dt><GuidanceText k="requirements.evidence.performer" /></dt><dd>{item.performedBy ?? <GuidanceText k="requirements.evidence.unknown" />}</dd>
    </dl>}
    {item.state !== "satisfied" && <p><GuidanceText k={`requirements.what_now.${item.state}`} /></p>}
    {subjectPage && <a href={requirementLink(item, subjectPage.spvId, subjectPage.entityId)}><GuidanceText k="requirements.link.record" /></a>}
  </li>)}</ul>;
}

function AdmissionQuestionnaire({ spvId, entityId }: { spvId: string; entityId: string | null }) {
  const client = useQueryClient();
  const [relationshipBasis, setRelationshipBasis] = useState("");
  const [relationshipDescription, setRelationshipDescription] = useState("");
  const endpoint = `/api/investor/me/spv/${encodeURIComponent(spvId)}/admission-questionnaire`;
  const path = `${endpoint}${entityId ? `?entityId=${encodeURIComponent(entityId)}` : ""}`;
  const query = useQuery({ queryKey: [endpoint, entityId ?? "self"], queryFn: async () => (await apiRequest("GET", path)).json() });
  useEffect(() => {
    if (query.data?.questionnaire) {
      setRelationshipBasis(query.data.questionnaire.relationship_basis ?? "");
      try { setRelationshipDescription(JSON.parse(query.data.questionnaire.answers_json).relationshipDescription ?? ""); } catch { setRelationshipDescription(""); }
    }
  }, [query.data]);
  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", path, { relationshipBasis: relationshipBasis || null, answers: { relationshipDescription } })).json(),
    onSuccess: () => client.invalidateQueries({ queryKey: [endpoint, entityId ?? "self"] }),
  });
  const labels = useGuidance(["requirements.questionnaire.relationship", "requirements.questionnaire.description"]);
  if (!query.data) return <p role="status"><GuidanceText k="requirements.questionnaire.unavailable" /></p>;
  const frozen = !!query.data.questionnaire?.frozen_at || query.data.frozen === true;
  if (frozen && !query.data.questionnaire) return <p><GuidanceText k="requirements.questionnaire.not_recorded" /></p>;
  return <section className="space-y-3" aria-labelledby="admission-questionnaire-title">
    <h3 id="admission-questionnaire-title"><GuidanceText k="requirements.questionnaire.title" /></h3>
    <p><GuidanceText k="requirements.questionnaire.what" /></p>
    <label className="block">{guidanceBody(labels, "requirements.questionnaire.relationship")}
      <Input value={relationshipBasis} disabled={frozen} onChange={(event) => setRelationshipBasis(event.target.value)} />
    </label>
    <label className="block">{guidanceBody(labels, "requirements.questionnaire.description")}
      <Input value={relationshipDescription} disabled={frozen} onChange={(event) => setRelationshipDescription(event.target.value)} />
    </label>
    <dl>
      <dt><GuidanceText k={query.data.source.residencyBasis === "formation_jurisdiction"
        ? "requirements.questionnaire.formation_jurisdiction" : "requirements.questionnaire.residency"} /></dt><dd>{query.data.source.residency ?? <GuidanceText k="requirements.evidence.unknown" />}</dd>
      <dt><GuidanceText k="requirements.questionnaire.amount" /></dt><dd>{query.data.source.amountMinor ?? <GuidanceText k="requirements.evidence.unknown" />} {query.data.source.currency}</dd>
      <dt><GuidanceText k="requirements.questionnaire.unit_price" /></dt><dd>{query.data.source.unitPriceMinor ?? <GuidanceText k="requirements.questionnaire.unit_price_unavailable" />}</dd>
    </dl>
    {frozen ? <p><GuidanceText k="requirements.questionnaire.frozen" /></p> : <Button disabled={save.isPending} onClick={() => save.mutate()}><GuidanceText k="requirements.questionnaire.save" /></Button>}
    {save.isError && <p role="alert"><GuidanceText k="requirements.questionnaire.save_refused" /></p>}
    {save.isSuccess && <p role="status"><GuidanceText k="requirements.questionnaire.saved" /></p>}
  </section>;
}

export function ManagedSubscriptionChecklist({ spvId, entityId: suppliedEntityId }: { spvId: string; entityId?: string | null }) {
  const [action, setAction] = useState<typeof actionKeys[number]>("commit");
  const [acceptedKey, setAcceptedKey] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const search = new URLSearchParams(useSearch());
  const documentInstanceId = search.get("documentInstance");
  const entityId = suppliedEntityId ?? search.get("entityId");
  const documentSlot = useRef<HTMLDivElement>(null);
  const path = `/api/investor/me/spv/${encodeURIComponent(spvId)}/requirements`;
  const query = useQuery<View>({
    queryKey: [path, entityId ?? "self", action],
    queryFn: async () => (await apiRequest("GET", `${path}?action=${action}${entityId ? `&entityId=${encodeURIComponent(entityId)}` : ""}`)).json(),
  });
  const acceptanceKey = JSON.stringify([spvId, entityId, query.data?.consent?.textSha256, query.data?.consent?.disclosureVersionId]);
  const accepted = acceptedKey === acceptanceKey;
  const consent = useMutation({
    mutationFn: async () => {
      if (!accepted || !query.data?.consent) throw new Error("REUSE_CONSENT_REQUIRED");
      return (await apiRequest("POST", `/api/investor/me/spv/${encodeURIComponent(spvId)}/reuse-consent${entityId ? `?entityId=${encodeURIComponent(entityId)}` : ""}`, {
        accepted: true, disclosureVersionId: query.data.consent.disclosureVersionId,
        consentTextSha256: query.data.consent.textSha256,
      })).json();
    },
    onSuccess: () => { setAcceptedKey(null); queryClient.invalidateQueries({ queryKey: [path] }); },
  });
  useEffect(() => {
    if (documentInstanceId && query.data?.managed) documentSlot.current?.focus();
  }, [documentInstanceId, query.data?.managed]);
  if (!query.data?.managed) return null;
  return <section id="managed-requirements" data-testid="managed-subscription-checklist" className="space-y-5 rounded border p-4">
    <h2><GuidanceText k="requirements.checklist.title" /></h2>
    <p><GuidanceText k="requirements.checklist.what" /></p>
    {query.data.evaluation?.items?.some((item) => item.key === "portfolio_vote_policy_recorded" || item.key === "portfolio_vote_disclosure_acknowledged") &&
      <p><GuidanceText k="requirements.portfolio_vote_policy.what" /></p>}
    <ReviewStateNotice spvId={spvId} />
    <nav className="flex flex-wrap gap-2">{actionKeys.map((key) => <Button key={key} variant={key === action ? "default" : "outline"} onClick={() => setAction(key)} aria-pressed={key === action}>
      <GuidanceText k={`requirements.action.${key}`} />
    </Button>)}</nav>
    {/* MSPV W1-06 (G1, lead integration): the investor notice for managed vehicles, accepted through
        POST /api/legal/consent; the W1-03 disclosure_accepted reader checks it against the active version. */}
    {query.data.managed ? <DisclosureNotice disclosureKey="managed_vehicle.investor_notice" /> : null}
    {!query.data.reuseAllowed && <section className="space-y-2">
      <h3><GuidanceText k="requirements.reuse_consent.title" /></h3>
      <p><GuidanceText k="requirements.reuse_consent.what" /></p>
      {query.data.consent ? <>
        <div className="whitespace-pre-wrap">{query.data.consent.disclosureBody}</div>
        <label className="flex gap-2"><input type="checkbox" checked={accepted} onChange={(event) => setAcceptedKey(event.target.checked ? acceptanceKey : null)} />{query.data.consent.text}</label>
        <Button disabled={!accepted || consent.isPending} onClick={() => consent.mutate()}><GuidanceText k="requirements.reuse_consent.grant" /></Button>
      </> : <p><GuidanceText k="requirements.not_yet_available" /></p>}
      {consent.isError && <p role="alert"><GuidanceText k="requirements.reuse_consent.refused" /></p>}
    </section>}
    {query.data.evaluation.guidanceKey && <p><GuidanceText k={query.data.evaluation.guidanceKey} /></p>}
    <RequirementItems items={query.data.evaluation.items} subjectPage={{ spvId, entityId }} />
    <div className="flex gap-3">
      <a href="/investor/profile"><GuidanceText k="requirements.link.profile" /></a>
      <a href={`/investor/attestations?spvId=${encodeURIComponent(spvId)}${entityId ? `&entityId=${encodeURIComponent(entityId)}` : ""}`}><GuidanceText k="requirements.link.attestations" /></a>
      <a href={`/investor/consents${entityId ? `?entityId=${encodeURIComponent(entityId)}` : ""}`}><GuidanceText k="requirements.link.consents" /></a>
    </div>
    <AdmissionQuestionnaire key={`${spvId}:${entityId ?? "self"}`} spvId={spvId} entityId={entityId} />
    <div ref={documentSlot} tabIndex={-1} id={documentInstanceId ? `document-item-${documentInstanceId}` : "managed-document-checklist"} data-document-instance={documentInstanceId ?? undefined}>
      <DocumentChecklistItemSlot spvId={spvId} documentInstanceId={documentInstanceId} focus={!!documentInstanceId} />
    </div>
  </section>;
}
