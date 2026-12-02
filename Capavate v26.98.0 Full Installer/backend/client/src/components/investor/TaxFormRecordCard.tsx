/**
 * MSPV Wave 1 · W1-09 (I-W1-19) · records an executed tax form with its file as private evidence, and lists the
 * forms on record for one subject. The same card serves the investor (the signed-in person, or an entity when the
 * URL carries ?entityId=) and the partner (one subscription); only the URL and the guidance audience differ.
 * The list of form kinds is served by the route. Every label and sentence comes from a guidance record, and a
 * refusal is shown from the record its guidanceKey names.
 */
import { useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { guidanceBody, interpolate, useGuidance } from "@/lib/guidance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { stripDataUrlPrefix } from "@/components/investor/InvestorKycDocumentsPanel";

export interface TaxFormView {
  id: string;
  formKind: string;
  signedAt: string;
  expiresAt: string | null;
  fatcaCrsClassification: string | null;
  state: "current" | "expired" | "superseded";
}

interface TaxFormList {
  taxForms: TaxFormView[];
  formKinds: string[];
}

export interface TaxFormRecordCardProps {
  /** The collection URL: /api/investor/me/tax-forms (with ?entityId=) or the partner subscription tax-forms URL. */
  url: string;
  audience: "investor" | "partner";
  /** False for a partner role that may read but not write; the form is then not shown. */
  canWrite?: boolean;
}

const STATES = ["current", "expired", "superseded"] as const;
const KIND_KEYS = ["w9", "w8ben", "w8ben_e", "crs_self_cert", "ca_residency_declaration"] as const;
const GUIDANCE_KEYS = [
  "tax_form.card.title",
  "tax_form.card.what",
  "tax_form.field.form_kind",
  "tax_form.field.signed_at",
  "tax_form.field.file",
  "tax_form.field.classification",
  "tax_form.action.save",
  "tax_form.saved",
  "tax_form.list.empty",
  "tax_form.list.row",
  "tax_form.list.expires",
  "tax_form.list.no_expiry",
  "tax_form.error.invalid",
  "tax_form.error.storage_unavailable",
  "tax_form.error.not_found",
  "tax_form.error.agreement_required",
  ...STATES.map((s) => `tax_form.state.${s}`),
  ...KIND_KEYS.map((k) => `tax_form.kind.${k}`),
] as const;

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read_failed"));
    reader.onabort = () => reject(new Error("read_failed"));
    reader.onload = () => resolve(stripDataUrlPrefix(String(reader.result ?? "")));
    reader.readAsDataURL(file);
  });
}

function refusalKey(e: unknown): string {
  if (e instanceof ApiError && e.payload && typeof e.payload === "object") {
    const key = (e.payload as { guidanceKey?: unknown }).guidanceKey;
    if (typeof key === "string") return key;
  }
  return "tax_form.error.storage_unavailable";
}

export function TaxFormRecordCard({ url, audience, canWrite = true }: TaxFormRecordCardProps) {
  const id = useId();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const guidance = useGuidance(GUIDANCE_KEYS, { audience });
  const [formKind, setFormKind] = useState("");
  const [signedAt, setSignedAt] = useState("");
  const [classification, setClassification] = useState("");
  const list = useQuery<TaxFormList>({ queryKey: [url], queryFn: async () => (await apiRequest("GET", url)).json() });
  const kinds = list.data?.formKinds ?? [];
  const chosen = formKind || kinds[0] || "";
  const save = useMutation({
    mutationFn: async () => {
      const file = fileRef.current?.files?.[0];
      if (!file) throw new ApiError(400, "no file", "TAX_FORM_INVALID", { error: "TAX_FORM_INVALID", guidanceKey: "tax_form.error.invalid" });
      const blobBase64 = await readFileAsBase64(file);
      return (
        await apiRequest("POST", url, {
          formKind: chosen,
          signedAt,
          fatcaCrsClassification: classification.trim() || undefined,
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          blobBase64,
        })
      ).json();
    },
    onSuccess: () => {
      setSignedAt("");
      setClassification("");
      if (fileRef.current) fileRef.current.value = "";
      void qc.invalidateQueries({ queryKey: [url] });
    },
  });
  const kindLabel = (k: string) => (KIND_KEYS as readonly string[]).includes(k) ? guidanceBody(guidance, `tax_form.kind.${k}`) : k;
  const row = (t: TaxFormView) =>
    interpolate(guidanceBody(guidance, "tax_form.list.row"), {
      form: kindLabel(t.formKind),
      signed: t.signedAt.slice(0, 10),
      expiry: t.expiresAt ? interpolate(guidanceBody(guidance, "tax_form.list.expires"), { date: t.expiresAt.slice(0, 10) }) : guidanceBody(guidance, "tax_form.list.no_expiry"),
    });
  // A payload without a list (an unexpected response shape) renders as no records rather than breaking the host tab.
  const forms = Array.isArray(list.data?.taxForms) ? list.data.taxForms : [];
  return (
    <div className="space-y-2" data-testid="tax-form-card">
      <h3 className="text-sm font-medium">{guidanceBody(guidance, "tax_form.card.title")}</h3>
      <p className="text-sm">{guidanceBody(guidance, "tax_form.card.what")}</p>
      {list.isError ? <p role="alert" className="text-sm text-red-700" data-testid="tax-form-load-refusal">{guidanceBody(guidance, "tax_form.error.storage_unavailable")}</p> : null}
      {list.data && forms.length === 0 ? <p className="text-sm" data-testid="tax-form-empty">{guidanceBody(guidance, "tax_form.list.empty")}</p> : null}
      <ul className="text-sm space-y-1">
        {forms.map((t) => (
          <li key={t.id} data-testid="tax-form-row">
            {row(t)} <span data-testid="tax-form-state">{guidanceBody(guidance, `tax_form.state.${t.state}`)}</span>
          </li>
        ))}
      </ul>
      {canWrite ? (
        <div className="space-y-2" data-testid="tax-form-form">
          {save.isError ? <p role="alert" className="text-sm text-red-700" data-testid="tax-form-refusal">{guidanceBody(guidance, refusalKey(save.error))}</p> : null}
          {save.isSuccess ? <p className="text-sm" data-testid="tax-form-saved">{guidanceBody(guidance, "tax_form.saved")}</p> : null}
          <div>
            <Label htmlFor={`${id}-kind`} className="text-xs">{guidanceBody(guidance, "tax_form.field.form_kind")}</Label>
            <select id={`${id}-kind`} value={chosen} onChange={(e) => setFormKind(e.target.value)} data-testid="tax-form-kind">
              {kinds.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
            </select>
          </div>
          <div>
            <Label htmlFor={`${id}-signed`} className="text-xs">{guidanceBody(guidance, "tax_form.field.signed_at")}</Label>
            <Input id={`${id}-signed`} type="date" value={signedAt} onChange={(e) => setSignedAt(e.target.value)} data-testid="tax-form-signed" />
          </div>
          <div>
            <Label htmlFor={`${id}-class`} className="text-xs">{guidanceBody(guidance, "tax_form.field.classification")}</Label>
            <Input id={`${id}-class`} value={classification} maxLength={80} autoComplete="off" onChange={(e) => setClassification(e.target.value)} data-testid="tax-form-classification" />
          </div>
          <div>
            <Label htmlFor={`${id}-file`} className="text-xs">{guidanceBody(guidance, "tax_form.field.file")}</Label>
            <input id={`${id}-file`} ref={fileRef} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" data-testid="tax-form-file" />
          </div>
          <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending || !chosen || !signedAt} data-testid="tax-form-save">{guidanceBody(guidance, "tax_form.action.save")}</Button>
        </div>
      ) : null}
    </div>
  );
}

export default TaxFormRecordCard;
