/**
 * MSPV Wave 1 · W1-08 · the investor's entities at /investor/entities: the entities the person
 * controls or signs for, each entity's beneficial owners (as percentages, held as basis points)
 * and its signatories. Every sentence shown here comes from a guidance record; a refusal from
 * the server carries the key of the record that explains it.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const ENTITY_GUIDANCE_KEYS = [
  "entity.what",
  "entity.beneficial_owner.why",
  "entity.signatory.why",
  "entity.percent.rule",
  "entity.signatory.not_authorised",
  "entity.signatory.user_not_found",
  "entity.input.invalid",
  "entity.not_found",
  "entity.label.beneficial_owners",
  "entity.label.owner_name",
  "entity.label.ownership_percent",
  "entity.label.control_kind",
  "entity.label.add_owner",
  "entity.label.remove",
  "entity.label.signatories",
  "entity.label.signatory_email",
  "entity.label.add_signatory",
  "entity.label.revoke",
  "entity.label.add_entity_heading",
  "entity.label.legal_name",
  "entity.label.entity_kind",
  "entity.label.jurisdiction",
  "entity.label.registration_number",
  "entity.label.add_entity",
  "entity.label.closed",
] as const;

const ENTITY_KINDS = ["corporation", "partnership", "trust", "llc", "fund", "other"] as const;
const CONTROL_KINDS = ["equity", "voting", "director", "trustee", "other", "none"] as const;

interface EntityView {
  id: string;
  legalName: string;
  entityKind: string;
  jurisdictionOfFormation: string | null;
  registrationNumber: string | null;
  status: string;
  role: "controller" | "signatory";
}
interface OwnerView {
  id: string;
  personName: string;
  ownershipPercentBp: number;
  controlKind: string;
  removedAt: string | null;
}
interface SignatoryView {
  id: string;
  userId: string;
  email: string | null;
  title: string | null;
  status: string;
}

/** Basis points as a percentage string with two decimals, for display. */
export function bpToPercentText(bp: number): string {
  return (bp / 100).toFixed(2);
}

/** A percentage typed by the person as whole basis points, or null when it is not a number from 0 to 100. */
export function percentTextToBp(text: string): number | null {
  const value = Number(text);
  if (!text.trim() || !Number.isFinite(value) || value < 0 || value > 100) return null;
  return Math.round(value * 100);
}

function refusalKey(e: unknown): string | null {
  if (e instanceof ApiError && e.payload && typeof e.payload === "object") {
    const key = (e.payload as { guidanceKey?: unknown }).guidanceKey;
    return typeof key === "string" ? key : null;
  }
  return null;
}

function Refusal({ error }: { error: unknown }) {
  const key = refusalKey(error);
  if (!error) return null;
  return (
    <p role="alert" data-testid="entity-refusal">
      <GuidanceText k={key ?? "entity.input.invalid"} />
    </p>
  );
}

function OwnersAndSignatories({ entity }: { entity: EntityView }) {
  const qc = useQueryClient();
  const guidance = useGuidance(ENTITY_GUIDANCE_KEYS, { audience: "investor" });
  const label = (k: string) => guidanceBody(guidance, `entity.label.${k}`);
  const owners = useQuery<{ owners: OwnerView[] }>({
    queryKey: ["/api/investor/me/entities", entity.id, "owners"],
    queryFn: async () => (await apiRequest("GET", `/api/investor/me/entities/${entity.id}/owners`)).json(),
  });
  const signatories = useQuery<{ signatories: SignatoryView[] }>({
    queryKey: ["/api/investor/me/entities", entity.id, "signatories"],
    queryFn: async () => (await apiRequest("GET", `/api/investor/me/entities/${entity.id}/signatories`)).json(),
  });
  const [ownerName, setOwnerName] = useState("");
  const [ownerPercent, setOwnerPercent] = useState("");
  const [controlKind, setControlKind] = useState<string>("equity");
  const [email, setEmail] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["/api/investor/me/entities", entity.id] });
  const addOwner = useMutation({
    mutationFn: async () => {
      const bp = percentTextToBp(ownerPercent);
      if (bp === null) throw new ApiError(400, "invalid", "ENTITY_INPUT_INVALID", { guidanceKey: "entity.percent.rule" });
      return apiRequest("POST", `/api/investor/me/entities/${entity.id}/owners`, { personName: ownerName, ownershipPercentBp: bp, controlKind });
    },
    onSuccess: () => {
      setOwnerName("");
      setOwnerPercent("");
      void refresh();
    },
  });
  const removeOwner = useMutation({
    mutationFn: async (ownerId: string) => apiRequest("PUT", `/api/investor/me/entities/${entity.id}/owners/${ownerId}`, { removed: true }),
    onSuccess: () => void refresh(),
  });
  const addSignatory = useMutation({
    mutationFn: async () => apiRequest("POST", `/api/investor/me/entities/${entity.id}/signatories`, { email }),
    onSuccess: () => {
      setEmail("");
      void refresh();
    },
  });
  const revoke = useMutation({
    mutationFn: async (sigId: string) => apiRequest("PUT", `/api/investor/me/entities/${entity.id}/signatories/${sigId}`, { status: "revoked" }),
    onSuccess: () => void refresh(),
  });

  if (entity.role !== "controller") return null;
  return (
    <div className="space-y-4">
      <section aria-label={label("beneficial_owners")}>
        <h3 className="font-medium">{label("beneficial_owners")}</h3>
        <p><GuidanceText k="entity.beneficial_owner.why" /></p>
        <ul>
          {(owners.data?.owners ?? []).filter((o) => !o.removedAt).map((o) => (
            <li key={o.id} data-testid="owner-row">
              {o.personName}, {bpToPercentText(o.ownershipPercentBp)}%, {o.controlKind}{" "}
              <Button variant="outline" size="sm" onClick={() => removeOwner.mutate(o.id)}>{label("remove")}</Button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2 items-end flex-wrap">
          <Input aria-label={label("owner_name")} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
          <Input aria-label={label("ownership_percent")} inputMode="decimal" value={ownerPercent} onChange={(e) => setOwnerPercent(e.target.value)} />
          <select aria-label={label("control_kind")} value={controlKind} onChange={(e) => setControlKind(e.target.value)}>
            {CONTROL_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <Button onClick={() => addOwner.mutate()} disabled={!ownerName.trim()}>{label("add_owner")}</Button>
        </div>
        <p><GuidanceText k="entity.percent.rule" /></p>
        <Refusal error={addOwner.error} />
      </section>
      <section aria-label={label("signatories")}>
        <h3 className="font-medium">{label("signatories")}</h3>
        <p><GuidanceText k="entity.signatory.why" /></p>
        <ul>
          {(signatories.data?.signatories ?? []).map((s) => (
            <li key={s.id} data-testid="signatory-row">
              {s.email ?? s.userId}, {s.status}{" "}
              {s.status === "active" ? <Button variant="outline" size="sm" onClick={() => revoke.mutate(s.id)}>{label("revoke")}</Button> : null}
            </li>
          ))}
        </ul>
        <div className="flex gap-2 items-end flex-wrap">
          <Input aria-label={label("signatory_email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button onClick={() => addSignatory.mutate()} disabled={!email.trim()}>{label("add_signatory")}</Button>
        </div>
        <Refusal error={addSignatory.error} />
        <Refusal error={revoke.error} />
      </section>
    </div>
  );
}

export default function InvestorEntitiesPage() {
  const qc = useQueryClient();
  const guidance = useGuidance(ENTITY_GUIDANCE_KEYS, { audience: "investor" });
  const list = useQuery<{ entities: EntityView[] }>({
    queryKey: ["/api/investor/me/entities"],
    queryFn: async () => (await apiRequest("GET", "/api/investor/me/entities")).json(),
  });
  const [legalName, setLegalName] = useState("");
  const [entityKind, setEntityKind] = useState<string>("corporation");
  const [jurisdiction, setJurisdiction] = useState("");
  const [registration, setRegistration] = useState("");
  const create = useMutation({
    mutationFn: async () =>
      apiRequest("POST", "/api/investor/me/entities", {
        legalName,
        entityKind,
        jurisdictionOfFormation: jurisdiction || undefined,
        registrationNumber: registration || undefined,
      }),
    onSuccess: () => {
      setLegalName("");
      setJurisdiction("");
      setRegistration("");
      void qc.invalidateQueries({ queryKey: ["/api/investor/me/entities"] });
    },
  });
  return (
    <>
      <PageHeader title="Entities" description={guidanceBody(guidance, "entity.what")} />
      <PageBody>
        <div className="space-y-6">
          {list.isError ? <p role="alert"><GuidanceText k="entity.not_found" /></p> : null}
          {(list.data?.entities ?? []).map((e) => (
            <Card key={e.id} data-testid="entity-card">
              <CardContent className="space-y-3 pt-4">
                <h2 className="font-semibold">{e.legalName}</h2>
                <p>{e.entityKind}, {e.role}{e.status === "closed" ? `, ${guidanceBody(guidance, "entity.label.closed")}` : ""}</p>
                <OwnersAndSignatories entity={e} />
              </CardContent>
            </Card>
          ))}
          <Card>
            <CardContent className="space-y-3 pt-4">
              <h2 className="font-semibold">{guidanceBody(guidance, "entity.label.add_entity_heading")}</h2>
              <div className="flex gap-2 items-end flex-wrap">
                <Label htmlFor="entity-add-legal-name" data-testid="entity-add-legal-name-label">{guidanceBody(guidance, "entity.label.legal_name")}</Label>
                <Input id="entity-add-legal-name" aria-label={guidanceBody(guidance, "entity.label.legal_name")} value={legalName} onChange={(e) => setLegalName(e.target.value)} />
                <Label htmlFor="entity-add-entity-kind" data-testid="entity-add-entity-kind-label">{guidanceBody(guidance, "entity.label.entity_kind")}</Label>
                <select id="entity-add-entity-kind" aria-label={guidanceBody(guidance, "entity.label.entity_kind")} value={entityKind} onChange={(e) => setEntityKind(e.target.value)}>
                  {ENTITY_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
                <Label htmlFor="entity-add-jurisdiction" data-testid="entity-add-jurisdiction-label">{guidanceBody(guidance, "entity.label.jurisdiction")}</Label>
                <Input id="entity-add-jurisdiction" aria-label={guidanceBody(guidance, "entity.label.jurisdiction")} value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} />
                <Label htmlFor="entity-add-registration-number" data-testid="entity-add-registration-number-label">{guidanceBody(guidance, "entity.label.registration_number")}</Label>
                <Input id="entity-add-registration-number" aria-label={guidanceBody(guidance, "entity.label.registration_number")} value={registration} onChange={(e) => setRegistration(e.target.value)} />
                <Button onClick={() => create.mutate()} disabled={!legalName.trim()}>{guidanceBody(guidance, "entity.label.add_entity")}</Button>
              </div>
              <Refusal error={create.error} />
            </CardContent>
          </Card>
        </div>
      </PageBody>
    </>
  );
}
