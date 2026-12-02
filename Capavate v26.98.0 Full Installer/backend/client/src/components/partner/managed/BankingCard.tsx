/**
 * MSPV Wave 1 · W1-15 · the partner's banking card for one vehicle, mounted in the Closing panel's banking
 * sub-slot. It enters the vehicle's own bank details, lists them masked, and lists the investors' details
 * waiting for confirmation on this vehicle. Confirmation by a second person is enforced on the server; its
 * refusal is shown from a guidance record.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { guidanceBody, useGuidance } from "@/lib/guidance";
import { BankDetailForm } from "@/components/bank/BankDetailForm";
import { BankDetailList } from "@/components/bank/BankDetailList";
import { BANK_GUIDANCE_KEYS, bankRefusalKey, type BankDetailRow } from "@/components/bank/bankGuidance";

interface PartnerBankList {
  bankDetails: BankDetailRow[];
  pendingForInvestors: BankDetailRow[];
  keyState: string;
  pendingExpiryDays?: number;
  pendingExpirySource?: "platform_config" | "default";
}

export interface BankingCardProps {
  spvId: string;
  canWrite: boolean;
}

export function BankingCard({ spvId, canWrite }: BankingCardProps) {
  const qc = useQueryClient();
  const guidance = useGuidance(BANK_GUIDANCE_KEYS, { audience: "partner" });
  const base = `/api/partner/me/spv/${encodeURIComponent(spvId)}/bank-details`;
  const key = [base];
  const list = useQuery<PartnerBankList>({
    queryKey: key,
    queryFn: async () => (await apiRequest("GET", base)).json(),
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: key });
  const confirm = useMutation({
    mutationFn: async (row: BankDetailRow) => (await apiRequest("POST", `${base}/${encodeURIComponent(row.id)}/confirm`, {})).json(),
    onSuccess: refresh,
  });
  return (
    <div className="space-y-3" data-testid="banking-card">
      <p className="text-sm">{guidanceBody(guidance, "bank_detail.partner.what")}</p>
      {list.isError ? <p role="alert" className="text-sm text-red-700" data-testid="banking-load-refusal">{guidanceBody(guidance, "bank_detail.error.unavailable")}</p> : null}
      {confirm.isError ? <p role="alert" className="text-sm text-red-700" data-testid="banking-refusal">{guidanceBody(guidance, bankRefusalKey(confirm.error))}</p> : null}
      {list.data?.keyState && list.data.keyState !== "present" ? <p className="text-sm" data-testid="banking-key-missing">{guidanceBody(guidance, "bank_detail.key_missing")}</p> : null}
      {list.data ? (
        <>
          <BankDetailList rows={list.data.bankDetails} guidance={guidance} pendingExpiryDays={list.data.pendingExpiryDays} pendingExpirySource={list.data.pendingExpirySource} onConfirm={canWrite ? (r) => confirm.mutate(r) : undefined} confirming={confirm.isPending} />
          {list.data.pendingForInvestors.length > 0 ? (
            <div data-testid="banking-pending-investors">
              <p className="text-sm">{guidanceBody(guidance, "bank_detail.partner.pending_investors")}</p>
              <BankDetailList rows={list.data.pendingForInvestors} guidance={guidance} pendingExpiryDays={list.data.pendingExpiryDays} pendingExpirySource={list.data.pendingExpirySource} onConfirm={canWrite ? (r) => confirm.mutate(r) : undefined} confirming={confirm.isPending} />
            </div>
          ) : null}
        </>
      ) : null}
      {canWrite ? <BankDetailForm url={base} guidance={guidance} onSaved={refresh} /> : null}
    </div>
  );
}
