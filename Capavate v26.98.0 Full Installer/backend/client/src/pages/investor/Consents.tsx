/**
 * MSPV Wave 1 · W1-10 · the investor's consents at /investor/consents: each consent in force, who it was
 * given to and for what purpose, a revoke action for each, and the marketing choice, which is read through
 * the same service and changed where it was always changed. Every sentence comes from a guidance record; a
 * refusal from the server carries the key of the record that explains it.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { guidanceBody, interpolate, useGuidance } from "@/lib/guidance";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const CONSENT_PURPOSES = ["verification_reuse", "report_forwarding", "look_through", "syndication"] as const;

export const CONSENT_GUIDANCE_KEYS = [
  "consent.page.what",
  "consent.none",
  ...CONSENT_PURPOSES.map((p) => `consent.${p}.what`),
  "consent.marketing.what",
  "consent.marketing.elsewhere",
  "consent.revoke.effect",
  "consent.input.invalid",
  "consent.not_found",
  "consent.report_forwarding.receive.what",
  ...["title", "subject", "personal", "entity_reference", "revoke", "on", "off", "grantee", "loading"].map(key => `consent.ui.${key}`),
] as const;

interface ConsentView {
  id: string;
  granteeKind: string;
  granteeId: string;
  purpose: string;
  grantedAt: string;
  scope?: { direction?: string } | null;
}

interface ConsentList {
  consents: ConsentView[];
  marketing: { granteeKind: string; granteeId: string; allowed: boolean | "unavailable" } | null;
}

function refusalKey(e: unknown): string {
  if (e instanceof ApiError && e.payload && typeof e.payload === "object") {
    const key = (e.payload as { guidanceKey?: unknown }).guidanceKey;
    if (typeof key === "string") return key;
  }
  return "consent.not_found";
}

function ConsentRefusal({ error }: { error: unknown }) {
  const key = refusalKey(error);
  const guidance = useGuidance([key], { audience: "investor" });
  return error ? <p role="alert" data-testid="consent-refusal">{guidanceBody(guidance, key)}</p> : null;
}

export default function Consents() {
  const [entityId, setEntityId] = useState<string | null>(() => new URLSearchParams(window.location.search).get("entityId"));
  const guidance = useGuidance(CONSENT_GUIDANCE_KEYS, { audience: "investor" });
  const entities = useQuery<{ entities: Array<{ id: string; legalName: string; status: string }> }>({
    queryKey: ["/api/investor/me/entities"],
    queryFn: async () => (await apiRequest("GET", "/api/investor/me/entities")).json(),
  });
  const options = entities.data?.entities?.filter(entity => entity.status !== "closed") ?? [];
  function selectSubject(value: string) {
    const params = new URLSearchParams(window.location.search);
    if (value) params.set("entityId", value); else params.delete("entityId");
    const suffix = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${suffix ? `?${suffix}` : ""}`);
    setEntityId(value || null);
  }
  return <>
    <PageHeader title={guidanceBody(guidance, "consent.ui.title", "Consents")} description={guidanceBody(guidance, "consent.page.what")} />
    <PageBody>
      <div className="mb-5 space-y-2">
        <label className="block max-w-md space-y-1 text-sm">
          <span>{guidanceBody(guidance, "consent.ui.subject")}</span>
          <select className="w-full rounded-md border bg-background p-2" value={entityId ?? ""}
            onChange={event => selectSubject(event.target.value)} data-testid="consent-subject">
            <option value="">{guidanceBody(guidance, "consent.ui.personal")}</option>
            {entityId && !options.some(entity => entity.id === entityId) ? <option value={entityId}>{interpolate(guidanceBody(guidance, "consent.ui.entity_reference"), { reference: entityId })}</option> : null}
            {options.map(entity => <option key={entity.id} value={entity.id}>{entity.legalName}</option>)}
          </select>
        </label>
        {entities.isPending ? <p role="status">{guidanceBody(guidance, "consent.ui.loading")}</p> : null}
        {entities.isError ? <p role="alert">{guidanceBody(guidance, "consent.not_found")}</p> : null}
      </div>
      <SubjectConsents key={entityId ?? "self"} entityId={entityId} />
    </PageBody>
  </>;
}

function SubjectConsents({ entityId }: { entityId: string | null }) {
  const qc = useQueryClient();
  const guidance = useGuidance(CONSENT_GUIDANCE_KEYS, { audience: "investor" });
  const query = entityId ? `?entityId=${encodeURIComponent(entityId)}` : "";
  const list = useQuery<ConsentList>({
    queryKey: ["/api/investor/me/consents", entityId ?? "self"],
    queryFn: async () => (await apiRequest("GET", `/api/investor/me/consents${query}`)).json(),
  });
  const revoke = useMutation({
    mutationFn: async (id: string) => apiRequest("DELETE", `/api/investor/me/consents/${encodeURIComponent(id)}${query}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["/api/investor/me/consents"] });
      // An already-mounted report list must recheck read-time consent after a local revoke.
      void qc.invalidateQueries({ predicate: query => String(query.queryKey[0]).startsWith("/api/investor/me/spv/") });
    },
  });
  const consents = list.data?.consents ?? [];
  return (
        <div className="space-y-6">
          {list.isPending ? <p role="status">{guidanceBody(guidance, "consent.ui.loading")}</p> : null}
          <ConsentRefusal error={list.error} />
          {list.isSuccess && consents.length === 0 ? <p data-testid="consent-none">{guidanceBody(guidance, "consent.none")}</p> : null}
          {consents.map((c) => {
            const key = c.purpose === "report_forwarding" && c.scope?.direction === "receive_issuer_reports"
              ? "consent.report_forwarding.receive.what" : `consent.${c.purpose}.what`;
            return (
            <Card key={c.id} data-testid="consent-card">
              <CardContent className="space-y-2 pt-4">
                <h2 className="font-semibold">{guidance.records[key]?.title ?? guidanceBody(guidance, key)}</h2>
                <p>{guidanceBody(guidance, key)}</p>
                <p>{interpolate(guidanceBody(guidance, "consent.ui.grantee"), { kind: c.granteeKind, reference: c.granteeId, date: c.grantedAt.slice(0, 10) })}</p>
                <Button variant="outline" size="sm" disabled={revoke.isPending} onClick={() => revoke.mutate(c.id)}>{guidanceBody(guidance, "consent.ui.revoke")}</Button>
              </CardContent>
            </Card>
          ); })}
          {consents.length > 0 ? <p data-testid="consent-revoke-effect">{guidanceBody(guidance, "consent.revoke.effect")}</p> : null}
          <ConsentRefusal error={revoke.error} />
          {list.data?.marketing ? (
            <Card data-testid="consent-marketing">
              <CardContent className="space-y-2 pt-4">
                <h2 className="font-semibold">{guidance.records["consent.marketing.what"]?.title ?? guidanceBody(guidance, "consent.marketing.what")}</h2>
                <p>{guidanceBody(guidance, "consent.marketing.what")}</p>
                <p data-testid="consent-marketing-state">{guidanceBody(guidance, list.data.marketing.allowed === true ? "consent.ui.on" : "consent.ui.off")}</p>
                <p>{guidanceBody(guidance, "consent.marketing.elsewhere")}</p>
              </CardContent>
            </Card>
          ) : null}
        </div>
  );
}
