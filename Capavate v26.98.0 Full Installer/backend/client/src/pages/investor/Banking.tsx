/**
 * MSPV Wave 1 · W1-15 · the investor's bank details at /investor/banking: enter an account for distributions,
 * see each record as a masked display with its status, and learn what happens next. An optional
 * ?entityId=<id> selects one of the investor's entities; without it the details are the investor's own.
 * Every sentence comes from a guidance record.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { guidanceBody, useGuidance } from "@/lib/guidance";
import CollapseUnavailableRuns from "@/components/guidance/CollapseUnavailableRuns";
import { PageBody, PageHeader } from "@/components/AppShell";
import { BankDetailForm } from "@/components/bank/BankDetailForm";
import { BankDetailList } from "@/components/bank/BankDetailList";
import { BANK_GUIDANCE_KEYS, type BankDetailRow } from "@/components/bank/bankGuidance";

interface BankList {
  bankDetails: BankDetailRow[];
  keyState: string;
  pendingExpiryDays?: number;
  pendingExpirySource?: "platform_config" | "default";
}

export default function Banking({ entityId }: { entityId?: string }) {
  const qc = useQueryClient();
  const guidance = useGuidance(BANK_GUIDANCE_KEYS, { audience: "investor" });
  const url = `/api/investor/me/bank-details${entityId ? `?entityId=${encodeURIComponent(entityId)}` : ""}`;
  const key = ["/api/investor/me/bank-details", entityId ?? "self"];
  const list = useQuery<BankList>({
    queryKey: key,
    queryFn: async () => (await apiRequest("GET", url)).json(),
  });
  return (
    <>
      <PageHeader title="Bank details" description={guidanceBody(guidance, "bank_detail.what")} />
      <PageBody>
        <div className="space-y-4 max-w-xl">
          <CollapseUnavailableRuns />
          <p className="text-sm">{guidanceBody(guidance, "bank_detail.why")}</p>
          <p className="text-sm">{guidanceBody(guidance, "bank_detail.how_stored")}</p>
          <p className="text-sm">{guidanceBody(guidance, "bank_detail.masked")}</p>
          {list.isError ? <p role="alert" className="text-sm text-red-700" data-testid="bank-load-refusal">{guidanceBody(guidance, "bank_detail.error.unavailable")}</p> : null}
          {list.data?.keyState && list.data.keyState !== "present" ? <p className="text-sm" data-testid="bank-key-missing">{guidanceBody(guidance, "bank_detail.key_missing")}</p> : null}
          {list.data ? <BankDetailList rows={list.data.bankDetails} guidance={guidance} pendingExpiryDays={list.data.pendingExpiryDays} pendingExpirySource={list.data.pendingExpirySource} /> : null}
          <BankDetailForm url={url} guidance={guidance} onSaved={() => void qc.invalidateQueries({ queryKey: key })} />
        </div>
      </PageBody>
    </>
  );
}
