/**
 * MSPV Wave 1 · W1-05 · admin page for verification providers, the evidence storage move and manual checks
 * recorded by Capavate staff. Providers are switched on or off here; keys and passwords are never entered or
 * shown. Every label and sentence comes from a guidance record. A screening can be recorded by hand from a named
 * report, and a manual record carries the name of the person or firm that made the check.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { guidanceBody, interpolate, useGuidance } from "@/lib/guidance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const MANUAL_KINDS = ["manual_identity", "manual_accreditation", "manual_screening"] as const;
const MANUAL_RESULTS: Record<(typeof MANUAL_KINDS)[number], readonly string[]> = {
  manual_identity: ["verified", "failed", "inconclusive"],
  manual_accreditation: ["verified", "failed", "inconclusive"],
  manual_screening: ["clear", "match", "inconclusive"],
};
const SCREENING_CATEGORY_KEYS = ["sanctions", "pep"] as const;
const ADMIN_LABEL_KEYS = ["admin_heading", "providers_heading", "enabled", "sandbox", "webhook_secret", "yes", "no", "storage_heading", "storage_status", "storage_result", "move_batch", "manual_check_heading", "investor", "entity_optional", "evidence_ref", "agreement_ref"] as const;
const SHARED_LABEL_KEYS = ["check", "result", "reason", "verifier_name", "basis", "screening_category", "record_check"] as const;

export const ADMIN_VERIFICATION_GUIDANCE_KEYS = [
  "verification.admin.providers.what",
  "verification.admin.manual.what",
  "verification.admin.storage.what",
  "verification.sandbox.label",
  "verification.evidence.required",
  "verification.attribution.required",
  "verification.error.input_invalid",
  "verification.error.attempt_not_found",
  "verification.error.provider_unknown",
  "verification.error.provider_config_has_secret",
  "verification.error.unavailable",
  "verification.error.provider_config_invalid",
  "verification.error.verifier_required",
  "verification.error.basis_required",
  ...ADMIN_LABEL_KEYS.map((k) => `verification.admin.label.${k}`),
  ...SHARED_LABEL_KEYS.map((k) => `verification.label.${k}`),
  ...MANUAL_KINDS.map((k) => `verification.kind.${k}`),
  ...SCREENING_CATEGORY_KEYS.map((c) => `verification.screening_category.${c}`),
  ...["verified", "failed", "clear", "match", "inconclusive"].map((r) => `verification.result.${r}`),
] as const;

interface ProviderRow {
  key: string;
  displayName: string;
  enabled: boolean;
  sandbox: boolean;
  updatedAt: string;
  updatedBy: string;
  webhookSecretPresent: boolean;
}

function refusalKey(e: unknown): string {
  if (e instanceof ApiError && e.payload && typeof e.payload === "object") {
    const key = (e.payload as { guidanceKey?: unknown }).guidanceKey;
    if (typeof key === "string") return key;
  }
  return "verification.error.unavailable";
}

export default function VerificationProviders() {
  const qc = useQueryClient();
  const guidance = useGuidance(ADMIN_VERIFICATION_GUIDANCE_KEYS, { audience: "admin" });
  const providers = useQuery<{ providers: ProviderRow[] }>({
    queryKey: ["/api/admin/verification/providers"],
    queryFn: async () => (await apiRequest("GET", "/api/admin/verification/providers")).json(),
  });
  const storage = useQuery<{ status: { inline: number; stored: number } }>({
    queryKey: ["/api/admin/verification/storage-move"],
    queryFn: async () => (await apiRequest("GET", "/api/admin/verification/storage-move")).json(),
  });
  const update = useMutation({
    mutationFn: async (v: { key: string; enabled?: boolean; sandbox?: boolean }) => {
      const { key, ...patch } = v;
      return (await apiRequest("PUT", `/api/admin/verification/providers/${encodeURIComponent(key)}`, patch)).json();
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["/api/admin/verification/providers"] }),
  });
  const move = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/admin/verification/storage-move", { limit: 50 })).json() as Promise<{ result: { examined: number; moved: number; failed: number; remaining: number } }>,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["/api/admin/verification/storage-move"] }),
  });

  const [investorId, setInvestorId] = useState("");
  const [entityId, setEntityId] = useState("");
  const [kind, setKind] = useState<(typeof MANUAL_KINDS)[number]>("manual_identity");
  const [result, setResult] = useState<string>("verified");
  const [verifierName, setVerifierName] = useState("");
  const [basis, setBasis] = useState("");
  const [screeningCategory, setScreeningCategory] = useState<(typeof SCREENING_CATEGORY_KEYS)[number]>("sanctions");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [agreementRef, setAgreementRef] = useState("");
  const [reason, setReason] = useState("");
  const manual = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/admin/investors/${encodeURIComponent(investorId.trim())}/verification/manual`, {
      kind, result, entityId: entityId.trim() || null, evidenceRef: evidenceRef.trim() || null, servicesAgreementRef: agreementRef.trim() || null, reason: reason.trim() || null,
      verifierName: verifierName.trim() || null, basis: screening ? null : basis.trim() || null, screeningCategory: screening ? screeningCategory : null,
    })).json(),
    onSuccess: () => { setReason(""); setEvidenceRef(""); setVerifierName(""); setBasis(""); },
  });

  const screening = kind === "manual_screening";
  const admin = (k: (typeof ADMIN_LABEL_KEYS)[number], fallback?: string) => guidanceBody(guidance, `verification.admin.label.${k}`, fallback);
  const shared = (k: (typeof SHARED_LABEL_KEYS)[number], fallback?: string) => guidanceBody(guidance, `verification.label.${k}`, fallback);
  const error = update.error ?? move.error ?? manual.error ?? (providers.isError ? providers.error : null);

  return (
    <main className="mx-auto max-w-4xl space-y-8 p-6" data-testid="admin-verification">
      <h1 className="text-xl font-semibold">{admin("admin_heading", "Verification")}</h1>
      {error ? <p role="alert" className="text-sm text-red-700" data-testid="admin-verification-refusal">{guidanceBody(guidance, refusalKey(error))}</p> : null}

      <section className="space-y-3" data-testid="admin-providers">
        <h2 className="font-medium">{admin("providers_heading", "Providers")}</h2>
        <p className="text-sm text-muted-foreground">{guidanceBody(guidance, "verification.admin.providers.what")}</p>
        <ul className="space-y-2">
          {(providers.data?.providers ?? []).map((p) => (
            <li key={p.key} className="border rounded p-3 text-sm space-y-2" data-testid="admin-provider">
              <div className="font-medium">{p.displayName} ({p.key})</div>
              {p.sandbox ? <p data-testid="admin-provider-sandbox">{guidanceBody(guidance, "verification.sandbox.label")}</p> : null}
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={p.enabled} disabled={update.isPending} onChange={(e) => update.mutate({ key: p.key, enabled: e.target.checked })} data-testid="admin-provider-enabled" />
                {admin("enabled")}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={p.sandbox} disabled={update.isPending} onChange={(e) => update.mutate({ key: p.key, sandbox: e.target.checked })} data-testid="admin-provider-sandbox-toggle" />
                {admin("sandbox")}
              </label>
              <p data-testid="admin-provider-webhook">{interpolate(admin("webhook_secret"), { answer: p.webhookSecretPresent ? admin("yes") : admin("no") })}</p>
              <p className="text-xs text-muted-foreground">{p.updatedBy}, {p.updatedAt.slice(0, 10)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3" data-testid="admin-storage">
        <h2 className="font-medium">{admin("storage_heading", "Document storage")}</h2>
        <p className="text-sm text-muted-foreground">{guidanceBody(guidance, "verification.admin.storage.what")}</p>
        {storage.data ? <p className="text-sm" data-testid="admin-storage-status">{interpolate(admin("storage_status"), { inline: storage.data.status.inline, stored: storage.data.status.stored })}</p> : null}
        {move.data ? <p className="text-sm" data-testid="admin-storage-result">{interpolate(admin("storage_result"), { examined: move.data.result.examined, moved: move.data.result.moved, failed: move.data.result.failed, remaining: move.data.result.remaining })}</p> : null}
        <Button size="sm" onClick={() => move.mutate()} disabled={move.isPending} data-testid="admin-storage-move">{admin("move_batch", "Move a batch")}</Button>
      </section>

      <section className="space-y-3" data-testid="admin-manual">
        <h2 className="font-medium">{admin("manual_check_heading", "Manual check")}</h2>
        <p className="text-sm text-muted-foreground">{guidanceBody(guidance, "verification.admin.manual.what")}</p>
        <div><Label htmlFor="adm-inv" className="text-xs">{admin("investor")}</Label><Input id="adm-inv" value={investorId} onChange={(e) => setInvestorId(e.target.value)} data-testid="admin-manual-investor" /></div>
        <div><Label htmlFor="adm-ent" className="text-xs">{admin("entity_optional")}</Label><Input id="adm-ent" value={entityId} onChange={(e) => setEntityId(e.target.value)} data-testid="admin-manual-entity" /></div>
        <div>
          <Label htmlFor="adm-kind" className="text-xs">{shared("check")}</Label>
          <select id="adm-kind" className="w-full text-sm border rounded px-2 py-1" value={kind} onChange={(e) => { const k = e.target.value as typeof kind; setKind(k); setResult(MANUAL_RESULTS[k][0]!); }} data-testid="admin-manual-kind">
            {MANUAL_KINDS.map((k) => <option key={k} value={k}>{guidance.records[`verification.kind.${k}`]?.title ?? k}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="adm-res" className="text-xs">{shared("result")}</Label>
          <select id="adm-res" className="w-full text-sm border rounded px-2 py-1" value={result} onChange={(e) => setResult(e.target.value)} data-testid="admin-manual-result">
            {MANUAL_RESULTS[kind].map((r) => <option key={r} value={r}>{guidance.records[`verification.result.${r}`]?.title ?? r}</option>)}
          </select>
        </div>
        <div><Label htmlFor="adm-ev" className="text-xs">{admin("evidence_ref")}</Label><Input id="adm-ev" value={evidenceRef} onChange={(e) => setEvidenceRef(e.target.value)} data-testid="admin-manual-evidence" /></div>
        <div><Label htmlFor="adm-ag" className="text-xs">{admin("agreement_ref")}</Label><Input id="adm-ag" value={agreementRef} onChange={(e) => setAgreementRef(e.target.value)} data-testid="admin-manual-agreement" /></div>
        {screening ? (
          <div>
            <Label htmlFor="adm-cat" className="text-xs">{shared("screening_category")}</Label>
            <select id="adm-cat" className="w-full text-sm border rounded px-2 py-1" value={screeningCategory} onChange={(e) => setScreeningCategory(e.target.value as typeof screeningCategory)} data-testid="admin-manual-category">
              {SCREENING_CATEGORY_KEYS.map((c) => <option key={c} value={c}>{guidance.records[`verification.screening_category.${c}`]?.title ?? c}</option>)}
            </select>
          </div>
        ) : null}
        <div><Label htmlFor="adm-vn" className="text-xs">{shared("verifier_name")}</Label><Input id="adm-vn" value={verifierName} maxLength={120} autoComplete="off" onChange={(e) => setVerifierName(e.target.value)} data-testid="admin-manual-verifier" /></div>
        {screening ? null : <div><Label htmlFor="adm-bs" className="text-xs">{shared("basis")}</Label><Input id="adm-bs" value={basis} maxLength={200} autoComplete="off" onChange={(e) => setBasis(e.target.value)} data-testid="admin-manual-basis" /></div>}
        <div><Label htmlFor="adm-rs" className="text-xs">{shared("reason")}</Label><Textarea id="adm-rs" value={reason} onChange={(e) => setReason(e.target.value)} data-testid="admin-manual-reason" /></div>
        <Button size="sm" onClick={() => manual.mutate()} disabled={manual.isPending || investorId.trim() === ""} data-testid="admin-manual-submit">{shared("record_check", "Record check")}</Button>
        {manual.isSuccess ? <p className="text-sm" data-testid="admin-manual-done">{guidance.records[`verification.result.${result}`]?.title ?? result}</p> : null}
      </section>
    </main>
  );
}
