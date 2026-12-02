/**
 * MSPV Wave 1 · W1-09 · the masked tax identifier control. The platform stores the identifier encrypted
 * and returns only its type, country and last four, so this control shows those and never an
 * identifier. A new value is typed into a field that is cleared as soon as it is sent. Every sentence
 * comes from a guidance record; a refusal carries the key of the record that explains it.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { guidanceBody, useGuidance } from "@/lib/guidance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const TAX_ID_TYPES = ["sin", "bn", "ssn", "ein", "itin", "foreign_tin"] as const;

export const TAX_IDENTITY_GUIDANCE_KEYS = [
  "tax_identity.why",
  "tax_identity.how_stored",
  ...TAX_ID_TYPES.map((t) => `tax_identity.${t}.what`),
  "tax_identity.key_missing",
  "tax_identity.key_mismatch",
  "tax_identity.invalid",
  "tax_identity.field.type",
  "tax_identity.field.identifier",
  "tax_identity.action.save",
] as const;

interface MaskedView {
  id: string;
  country: string;
  idType: string;
  last4: string;
}

function refusalKey(e: unknown): string {
  if (e instanceof ApiError && e.payload && typeof e.payload === "object") {
    const key = (e.payload as { guidanceKey?: unknown }).guidanceKey;
    if (typeof key === "string") return key;
  }
  return "tax_identity.invalid";
}

/** The country the identifier is filed under: the profile's tax residency when it is two letters, else ZZ. */
export function taxCountryFromProfile(code: string): string {
  return /^[A-Za-z]{2}$/.test(code.trim()) ? code.trim().toUpperCase() : "ZZ";
}

export function TaxIdentityField({ countryCode, entityId }: { countryCode: string; entityId?: string }) {
  const qc = useQueryClient();
  const guidance = useGuidance(TAX_IDENTITY_GUIDANCE_KEYS, { audience: "investor" });
  const query = entityId ? `?entityId=${encodeURIComponent(entityId)}` : "";
  const path = `/api/investor/me/tax-identity${query}`;
  const stored = useQuery<{ taxIdentities: MaskedView[] }>({
    queryKey: ["/api/investor/me/tax-identity", entityId ?? "self"],
    queryFn: async () => (await apiRequest("GET", path)).json(),
  });
  const [idType, setIdType] = useState<string>("sin");
  const [typed, setTyped] = useState("");
  const save = useMutation({
    mutationFn: async () => apiRequest("PUT", path, { country: taxCountryFromProfile(countryCode), idType, value: typed }),
    onSuccess: () => {
      setTyped("");
      void qc.invalidateQueries({ queryKey: ["/api/investor/me/tax-identity"] });
    },
    onError: () => setTyped(""),
  });
  return (
    <div className="space-y-2" data-testid="tax-identity-field">
      <ul>
        {(stored.data?.taxIdentities ?? []).map((t) => (
          <li key={t.id} data-testid="tax-identity-row">
            {t.idType.toUpperCase()} {t.country} {"\u2022\u2022\u2022\u2022"} {t.last4}
          </li>
        ))}
      </ul>
      <div className="flex gap-2 items-end flex-wrap">
        <div>
          <Label htmlFor="tax-id-type">{guidanceBody(guidance, "tax_identity.field.type")}</Label>
          <select id="tax-id-type" value={idType} onChange={(e) => setIdType(e.target.value)}>
            {TAX_ID_TYPES.map((t) => <option key={t} value={t}>{t.toUpperCase()}</option>)}
          </select>
        </div>
        <Input aria-label={guidanceBody(guidance, "tax_identity.field.identifier")} type="password" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
        <Button onClick={() => save.mutate()} disabled={!typed.trim()}>{guidanceBody(guidance, "tax_identity.action.save")}</Button>
      </div>
      <p>{guidanceBody(guidance, `tax_identity.${idType}.what`)}</p>
      <p>{guidanceBody(guidance, "tax_identity.how_stored")}</p>
      <p>{guidanceBody(guidance, "tax_identity.why")}</p>
      {save.error ? <p role="alert" data-testid="tax-identity-refusal">{guidanceBody(guidance, refusalKey(save.error))}</p> : null}
    </div>
  );
}
