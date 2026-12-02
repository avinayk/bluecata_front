/**
 * MSPV Wave 1 · W1-15 · the form that enters bank details, shared by the investor page and the partner card.
 * The account number is sent once and never shown again; every list shows the masked display only. Field and
 * button labels are literals; every sentence comes from a guidance record held by the parent.
 */
import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { guidanceBody, type GuidanceResult } from "@/lib/guidance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bankRefusalKey } from "./bankGuidance";

export interface BankDetailFormProps {
  /** The PUT route that stores the details. */
  url: string;
  guidance: GuidanceResult;
  onSaved: () => void;
}

const EMPTY = { country: "", currency: "", holderName: "", institutionName: "", accountNumber: "", routingNumber: "", swiftBic: "" };

export function BankDetailForm({ url, guidance, onSaved }: BankDetailFormProps) {
  const id = useId();
  const [f, setF] = useState(EMPTY);
  const save = useMutation({
    mutationFn: async () =>
      (
        await apiRequest("PUT", url, {
          country: f.country.trim().toUpperCase(),
          currency: f.currency.trim().toUpperCase(),
          holderName: f.holderName.trim(),
          institutionName: f.institutionName.trim(),
          accountNumber: f.accountNumber.trim(),
          routingNumber: f.routingNumber.trim() || undefined,
          swiftBic: f.swiftBic.trim() || undefined,
        })
      ).json(),
    onSuccess: () => {
      setF(EMPTY);
      onSaved();
    },
  });
  const field = (name: keyof typeof EMPTY, label: string, extra: { maxLength?: number; autoComplete?: string } = {}) => (
    <div>
      <Label htmlFor={`${id}-${name}`} className="text-xs">{label}</Label>
      <Input id={`${id}-${name}`} value={f[name]} maxLength={extra.maxLength} autoComplete={extra.autoComplete ?? "off"} onChange={(e) => setF({ ...f, [name]: e.target.value })} data-testid={`bank-${name}`} />
    </div>
  );
  return (
    <div className="space-y-2" data-testid="bank-form">
      {save.isError ? <p role="alert" className="text-sm text-red-700" data-testid="bank-refusal">{guidanceBody(guidance, bankRefusalKey(save.error))}</p> : null}
      {save.isSuccess ? <p className="text-sm" data-testid="bank-saved">{guidanceBody(guidance, "bank_detail.second_confirmation")}</p> : null}
      {field("holderName", "Account holder name")}
      {field("institutionName", "Bank name")}
      {field("country", "Country (two letters)", { maxLength: 2 })}
      {field("currency", "Currency (three letters)", { maxLength: 3 })}
      {field("accountNumber", "Account number")}
      {field("routingNumber", "Routing or sort code")}
      {field("swiftBic", "SWIFT or BIC")}
      <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending} data-testid="bank-save">Save bank details</Button>
    </div>
  );
}
