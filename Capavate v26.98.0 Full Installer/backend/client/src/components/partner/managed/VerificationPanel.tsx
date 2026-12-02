/**
 * MSPV Wave 1 · W1-05 · the verification panel for one investor or one of their entities, shown to a partner.
 * It lists every attempt (who recorded it, when, how, and the result), labels a sandbox result, runs a
 * provider check, refreshes a pending one, and records a manual verification with the evidence uploaded
 * a reason, the name of the person or firm that made the check and, for identity and accreditation, the basis
 * relied on. A screening can be recorded by hand from a named report. Every label and sentence comes from a
 * guidance record; a refusal carries the key of the record that explains it.
 */
import { useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { guidanceBody, interpolate, useGuidance, type GuidanceResult } from "@/lib/guidance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const ATTEMPT_KIND_KEYS = ["identity", "accreditation", "screening_sanctions", "screening_pep", "manual_identity", "manual_accreditation", "manual_screening", "legacy_status"] as const;
export const ATTEMPT_RESULT_KEYS = ["clear", "match", "verified", "failed", "inconclusive", "pending"] as const;
const PROVIDER_KINDS = ["identity", "screening_sanctions", "screening_pep"] as const;
const MANUAL_KINDS = ["manual_identity", "manual_accreditation", "manual_screening"] as const;
const MANUAL_RESULTS: Record<(typeof MANUAL_KINDS)[number], readonly string[]> = {
  manual_identity: ["verified", "failed", "inconclusive"],
  manual_accreditation: ["verified", "failed", "inconclusive"],
  manual_screening: ["clear", "match", "inconclusive"],
};
export const SCREENING_CATEGORY_KEYS = ["sanctions", "pep"] as const;
export const VERIFICATION_LABEL_KEYS = ["check", "result", "name_to_check", "run_check", "refresh", "evidence_document", "reason", "verifier_name", "basis", "screening_category", "record_check", "panel_heading", "history_heading", "provider_heading", "manual_heading"] as const;

export const VERIFICATION_GUIDANCE_KEYS = [
  "verification.panel.what",
  "verification.attribution.notice",
  "verification.manual.what",
  "verification.provider.what",
  "verification.evidence.upload",
  "verification.history.empty",
  "verification.history.title",
  "verification.performed_by",
  "verification.sandbox.label",
  "verification.legacy.what",
  "verification.provider.disabled",
  "verification.evidence.required",
  "verification.attribution.required",
  "verification.error.not_pending",
  "verification.error.attempt_not_found",
  "verification.error.input_invalid",
  "verification.error.storage_unavailable",
  "verification.error.unavailable",
  "verification.error.investor_not_related_to_partner",
  "verification.error.verifier_required",
  "verification.error.basis_required",
  "verification.performed_by_manual",
  "verification.basis.line",
  ...VERIFICATION_LABEL_KEYS.map((k) => `verification.label.${k}`),
  ...SCREENING_CATEGORY_KEYS.map((c) => `verification.screening_category.${c}`),
  ...ATTEMPT_KIND_KEYS.map((k) => `verification.kind.${k}`),
  ...ATTEMPT_RESULT_KEYS.map((r) => `verification.result.${r}`),
] as const;

export interface AttemptView {
  id: string;
  kind: string;
  result: string;
  method: string;
  performedByParty: string;
  performedByUser: string;
  performedAt: string;
  evidenceRef: string | null;
  reason: string | null;
  sandbox: boolean;
  verifierName: string | null;
  basis: string | null;
  screeningCategory: string | null;
}

export interface VerificationPanelProps {
  investorId: string;
  entityId?: string | null;
  /** When given, the vehicle routes are used; otherwise the vehicle-independent investor routes. */
  spvId?: string | null;
  canWrite: boolean;
}

function refusalKey(e: unknown): string {
  if (e instanceof ApiError && e.payload && typeof e.payload === "object") {
    const key = (e.payload as { guidanceKey?: unknown }).guidanceKey;
    if (typeof key === "string") return key;
  }
  return "verification.error.unavailable";
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function title(g: GuidanceResult, key: string, fallback: string): string {
  return g.records[key]?.title ?? fallback;
}

/** The sentence that names who recorded an attempt: a manual record names the person or firm whose report it relies on. */
export function performedBySentence(g: GuidanceResult, a: AttemptView): string {
  const manual = a.verifierName !== null;
  const record = g.records[manual ? "verification.performed_by_manual" : "verification.performed_by"];
  if (!record) return guidanceBody(g, manual ? "verification.performed_by_manual" : "verification.performed_by");
  return interpolate(record.body, { party: a.performedByParty, user: a.performedByUser, verifier: a.verifierName ?? "", date: a.performedAt.slice(0, 10) });
}

export function VerificationPanel({ investorId, entityId = null, spvId = null, canWrite }: VerificationPanelProps) {
  const qc = useQueryClient();
  const id = useId();
  const guidance = useGuidance(VERIFICATION_GUIDANCE_KEYS, { audience: "partner" });
  const base = spvId ? `/api/partner/me/spv/${encodeURIComponent(spvId)}/verification` : `/api/partner/me/investors/${encodeURIComponent(investorId)}/verification`;
  const query = `?investorId=${encodeURIComponent(investorId)}${entityId ? `&entityId=${encodeURIComponent(entityId)}` : ""}`;
  const listKey = [base, investorId, entityId ?? "self"];
  const list = useQuery<{ attempts: AttemptView[] }>({
    queryKey: listKey,
    queryFn: async () => (await apiRequest("GET", `${base}${query}`)).json(),
  });
  const refreshList = () => void qc.invalidateQueries({ queryKey: listKey });

  const [providerKind, setProviderKind] = useState<(typeof PROVIDER_KINDS)[number]>("identity");
  const [subjectName, setSubjectName] = useState("");
  const [manualKind, setManualKind] = useState<(typeof MANUAL_KINDS)[number]>("manual_identity");
  const [manualResult, setManualResult] = useState<string>("verified");
  const [verifierName, setVerifierName] = useState("");
  const [basis, setBasis] = useState("");
  const [screeningCategory, setScreeningCategory] = useState<(typeof SCREENING_CATEGORY_KEYS)[number]>("sanctions");
  const [reason, setReason] = useState("");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [fileName, setFileName] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  const start = useMutation({
    mutationFn: async () => (await apiRequest("POST", `${base}/start`, { investorId, entityId, kind: providerKind, subjectName: subjectName.trim() || null })).json(),
    onSuccess: refreshList,
  });
  const refresh = useMutation({
    mutationFn: async (attemptId: string) => (await apiRequest("POST", `${base}/attempts/${encodeURIComponent(attemptId)}/refresh`, {})).json(),
    onSuccess: refreshList,
  });
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const blobBase64 = await readAsBase64(file);
      const out = (await (await apiRequest("POST", `${base}/evidence`, { investorId, fileName: file.name, mimeType: file.type || "application/octet-stream", blobBase64 })).json()) as { evidenceRef: string };
      setEvidenceRef(out.evidenceRef);
      setFileName(file.name);
    },
  });
  const manual = useMutation({
    mutationFn: async () => (await apiRequest("POST", `${base}/manual`, { investorId, entityId, kind: manualKind, result: manualResult, evidenceRef: evidenceRef || null, reason: reason.trim() || null, verifierName: verifierName.trim() || null, basis: manualKind === "manual_screening" ? null : basis.trim() || null, screeningCategory: manualKind === "manual_screening" ? screeningCategory : null })).json(),
    onSuccess: () => {
      setReason("");
      setVerifierName("");
      setBasis("");
      setEvidenceRef("");
      setFileName("");
      if (fileInput.current) fileInput.current.value = "";
      refreshList();
    },
  });

  const error = start.error ?? refresh.error ?? upload.error ?? manual.error ?? (list.isError ? list.error : null);
  const attempts = list.data?.attempts ?? [];
  const label = (k: (typeof VERIFICATION_LABEL_KEYS)[number]) => guidanceBody(guidance, `verification.label.${k}`);
  const screening = manualKind === "manual_screening";

  return (
    <div className="mt-2 border-t pt-2 space-y-3" data-testid="verification-panel">
      <div>
        <div className="text-xs font-medium">{label("panel_heading")}</div>
        <p className="text-xs text-muted-foreground">{guidanceBody(guidance, "verification.panel.what")}</p>
      </div>
      <p className="text-[10px] leading-relaxed text-muted-foreground" data-testid="verification-attribution">
        {guidanceBody(guidance, "verification.attribution.notice")}
      </p>

      {error ? (
        <p role="alert" className="text-xs text-red-700" data-testid="verification-refusal">
          {guidanceBody(guidance, refusalKey(error))}
        </p>
      ) : null}

      <div data-testid="verification-history">
        <div className="text-xs font-medium">{label("history_heading")}</div>
        <p className="text-xs text-muted-foreground">{guidanceBody(guidance, "verification.history.title")}</p>
        {list.isSuccess && attempts.length === 0 ? (
          <p className="text-xs" data-testid="verification-empty">{guidanceBody(guidance, "verification.history.empty")}</p>
        ) : null}
        <ul className="space-y-2">
          {attempts.map((a) => (
            <li key={a.id} className="border rounded p-2 text-xs space-y-1" data-testid="verification-attempt">
              <div className="font-medium">
                {title(guidance, `verification.kind.${a.kind}`, a.kind)}: <span data-testid="verification-result">{title(guidance, `verification.result.${a.result}`, a.result)}</span>
              </div>
              <p className="text-muted-foreground">{guidanceBody(guidance, `verification.result.${a.result}`)}</p>
              {a.sandbox ? <p className="font-medium" data-testid="verification-sandbox">{guidanceBody(guidance, "verification.sandbox.label")}</p> : null}
              {a.kind === "legacy_status" ? <p className="text-muted-foreground">{guidanceBody(guidance, "verification.legacy.what")}</p> : null}
              <p data-testid="verification-performed-by">
                {performedBySentence(guidance, a)}
              </p>
              {a.screeningCategory ? <p data-testid="verification-category">{title(guidance, `verification.screening_category.${a.screeningCategory}`, a.screeningCategory)}</p> : null}
              {a.basis ? <p data-testid="verification-basis">{interpolate(guidanceBody(guidance, "verification.basis.line"), { basis: a.basis })}</p> : null}
              {a.evidenceRef ? <p>{a.evidenceRef}</p> : null}
              {a.reason ? <p>{a.reason}</p> : null}
              {canWrite && a.result === "pending" ? (
                <Button size="sm" variant="outline" onClick={() => refresh.mutate(a.id)} disabled={refresh.isPending} data-testid="verification-refresh">
                  {label("refresh")}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </div>

      {canWrite ? (
        <>
          <div className="space-y-2" data-testid="verification-provider-form">
            <div className="text-xs font-medium">{label("provider_heading")}</div>
            <p className="text-xs text-muted-foreground">{guidanceBody(guidance, "verification.provider.what")}</p>
            <div>
              <Label htmlFor={`${id}-pk`} className="text-[10px]">{label("check")}</Label>
              <select id={`${id}-pk`} className="w-full text-xs border rounded px-2 py-1" value={providerKind} onChange={(e) => setProviderKind(e.target.value as (typeof PROVIDER_KINDS)[number])} data-testid="verification-provider-kind">
                {PROVIDER_KINDS.map((k) => <option key={k} value={k}>{title(guidance, `verification.kind.${k}`, k)}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor={`${id}-name`} className="text-[10px]">{label("name_to_check")}</Label>
              <Input id={`${id}-name`} value={subjectName} onChange={(e) => setSubjectName(e.target.value)} data-testid="verification-subject-name" />
            </div>
            <Button size="sm" onClick={() => start.mutate()} disabled={start.isPending} data-testid="verification-start">{label("run_check")}</Button>
          </div>

          <div className="space-y-2" data-testid="verification-manual-form">
            <div className="text-xs font-medium">{label("manual_heading")}</div>
            <p className="text-xs text-muted-foreground">{guidanceBody(guidance, "verification.manual.what")}</p>
            <div>
              <Label htmlFor={`${id}-mk`} className="text-[10px]">{label("check")}</Label>
              <select id={`${id}-mk`} className="w-full text-xs border rounded px-2 py-1" value={manualKind} onChange={(e) => { const k = e.target.value as (typeof MANUAL_KINDS)[number]; setManualKind(k); setManualResult(MANUAL_RESULTS[k][0]!); }} data-testid="verification-manual-kind">
                {MANUAL_KINDS.map((k) => <option key={k} value={k}>{title(guidance, `verification.kind.${k}`, k)}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor={`${id}-mr`} className="text-[10px]">{label("result")}</Label>
              <select id={`${id}-mr`} className="w-full text-xs border rounded px-2 py-1" value={manualResult} onChange={(e) => setManualResult(e.target.value)} data-testid="verification-manual-result">
                {MANUAL_RESULTS[manualKind].map((r) => <option key={r} value={r}>{title(guidance, `verification.result.${r}`, r)}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor={`${id}-file`} className="text-[10px]">{label("evidence_document")}</Label>
              <input id={`${id}-file`} ref={fileInput} type="file" className="w-full text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); }} data-testid="verification-evidence-file" />
              <p className="text-xs text-muted-foreground">{guidanceBody(guidance, "verification.evidence.upload")}</p>
              {fileName ? <p className="text-xs" data-testid="verification-evidence-name">{fileName}</p> : null}
            </div>
            {screening ? (
              <div>
                <Label htmlFor={`${id}-cat`} className="text-[10px]">{label("screening_category")}</Label>
                <select id={`${id}-cat`} className="w-full text-xs border rounded px-2 py-1" value={screeningCategory} onChange={(e) => setScreeningCategory(e.target.value as (typeof SCREENING_CATEGORY_KEYS)[number])} data-testid="verification-manual-category">
                  {SCREENING_CATEGORY_KEYS.map((c) => <option key={c} value={c}>{title(guidance, `verification.screening_category.${c}`, c)}</option>)}
                </select>
              </div>
            ) : null}
            <div>
              <Label htmlFor={`${id}-vn`} className="text-[10px]">{label("verifier_name")}</Label>
              <Input id={`${id}-vn`} value={verifierName} onChange={(e) => setVerifierName(e.target.value)} maxLength={120} autoComplete="off" data-testid="verification-manual-verifier" />
            </div>
            {screening ? null : (
              <div>
                <Label htmlFor={`${id}-basis`} className="text-[10px]">{label("basis")}</Label>
                <Input id={`${id}-basis`} value={basis} onChange={(e) => setBasis(e.target.value)} maxLength={200} autoComplete="off" data-testid="verification-manual-basis" />
              </div>
            )}
            <div>
              <Label htmlFor={`${id}-reason`} className="text-[10px]">{label("reason")}</Label>
              <Textarea id={`${id}-reason`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} data-testid="verification-manual-reason" />
            </div>
            <Button size="sm" onClick={() => manual.mutate()} disabled={manual.isPending || upload.isPending} data-testid="verification-manual-submit">{label("record_check")}</Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
