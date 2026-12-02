/**
 * MSPV Wave 1 · W1-15 · the list of bank detail records: masked display, currency, status and, for a record
 * waiting for a second person, the number of days it stays open, and a notice when that number is the default
 * because the platform setting is missing (LD-W3-14). An optional confirm action is offered to
 * the people who may confirm; the server decides whether the confirmation is allowed.
 */
import { guidanceBody, interpolate, type GuidanceResult } from "@/lib/guidance";
import { Button } from "@/components/ui/button";
import { bankStatusLabel, type BankDetailRow } from "./bankGuidance";

export interface BankDetailListProps {
  rows: BankDetailRow[];
  guidance: GuidanceResult;
  pendingExpiryDays: number | undefined;
  /** "default" when the server applied the default because the platform setting is missing. */
  pendingExpirySource?: "platform_config" | "default";
  onConfirm?: (row: BankDetailRow) => void;
  confirming?: boolean;
}

export function BankDetailList({ rows, guidance, pendingExpiryDays, pendingExpirySource, onConfirm, confirming }: BankDetailListProps) {
  if (rows.length === 0) return <p className="text-sm" data-testid="bank-empty">{guidanceBody(guidance, "bank_detail.empty")}</p>;
  const expiry = guidance.records["bank_detail.expiry"];
  return (
    <ul className="space-y-2" data-testid="bank-list">
      {rows.map((r) => (
        <li key={r.id} className="border rounded p-3 text-sm space-y-1" data-testid="bank-row">
          <div className="font-medium" data-testid="bank-masked">{r.maskedDisplay}</div>
          <div>{r.currency}, {r.country}</div>
          <div data-testid="bank-status">{bankStatusLabel(guidance, r.status)}</div>
          <p className="text-muted-foreground">{guidanceBody(guidance, `bank_detail.status.${r.status}`)}</p>
          {r.status === "pending_confirmation" && pendingExpiryDays !== undefined && expiry ? (
            <p data-testid="bank-expiry">{interpolate(expiry.body, { days: pendingExpiryDays })}</p>
          ) : null}
          {r.status === "pending_confirmation" && pendingExpirySource === "default" && guidance.records["bank_detail.pending_expiry"] ? (
            <p className="text-muted-foreground" data-testid="bank-expiry-default">{guidanceBody(guidance, "bank_detail.pending_expiry")}</p>
          ) : null}
          {r.status === "pending_confirmation" && onConfirm ? (
            <Button size="sm" variant="outline" onClick={() => onConfirm(r)} disabled={confirming} data-testid="bank-confirm">Confirm</Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
