/**
 * MSPV Wave 1 · W1-15 · admin view of bank detail records for every subject, masked, with confirmation by
 * Capavate staff. The server refuses a confirmation by the person who entered the record. Every sentence
 * comes from a guidance record.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { guidanceBody, useGuidance } from "@/lib/guidance";
import { BankDetailList } from "@/components/bank/BankDetailList";
import { BANK_GUIDANCE_KEYS, BANK_STATUS_KEYS, bankRefusalKey, bankStatusLabel, type BankDetailRow } from "@/components/bank/bankGuidance";

export default function BankDetails() {
  const qc = useQueryClient();
  const guidance = useGuidance(BANK_GUIDANCE_KEYS, { audience: "admin" });
  const [status, setStatus] = useState<string>("pending_confirmation");
  const key = ["/api/admin/bank-details", status];
  const list = useQuery<{ bankDetails: BankDetailRow[]; pendingExpiryDays?: number; pendingExpirySource?: "platform_config" | "default" }>({
    queryKey: key,
    queryFn: async () => (await apiRequest("GET", `/api/admin/bank-details?status=${encodeURIComponent(status)}`)).json(),
  });
  const confirm = useMutation({
    mutationFn: async (row: BankDetailRow) => (await apiRequest("POST", `/api/admin/bank-details/${encodeURIComponent(row.id)}/confirm`, {})).json(),
    onSuccess: () => void qc.invalidateQueries({ queryKey: key }),
  });
  return (
    <main className="mx-auto max-w-4xl space-y-4 p-6" data-testid="admin-bank-details">
      <h1 className="text-xl font-semibold">Bank details</h1>
      <p className="text-sm text-muted-foreground">{guidanceBody(guidance, "bank_detail.admin.what")}</p>
      <select className="text-sm border rounded px-2 py-1" value={status} onChange={(e) => setStatus(e.target.value)} data-testid="admin-bank-status">
        {BANK_STATUS_KEYS.map((s) => <option key={s} value={s}>{bankStatusLabel(guidance, s)}</option>)}
      </select>
      {confirm.isError ? <p role="alert" className="text-sm text-red-700" data-testid="admin-bank-refusal">{guidanceBody(guidance, bankRefusalKey(confirm.error))}</p> : null}
      {list.data ? <BankDetailList rows={list.data.bankDetails} guidance={guidance} pendingExpiryDays={list.data.pendingExpiryDays} pendingExpirySource={list.data.pendingExpirySource} onConfirm={(r) => confirm.mutate(r)} confirming={confirm.isPending} /> : null}
    </main>
  );
}
