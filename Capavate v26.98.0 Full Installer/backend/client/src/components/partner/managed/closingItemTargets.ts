/**
 * MSPV Wave 5 · GC (LD-W5-13) — where each closing item is resolved, for the
 * "Fix in <destination>" button on a blocked item. Typed against the shared
 * eleven keys (`shared/closingItemKeys.ts`), so a key added to the evaluator
 * without a destination fails to compile. Every destination is mounted: a
 * vehicle tab of `SpvDetailTabs`, an Administration panel with a shipped slot,
 * or this Closing panel's own officers form. The Administration `documents`
 * slot is a placeholder, so document items go to the vehicle's Documents tab.
 */
import type { ClosingItemKey } from "@shared/closingItemKeys";

export type ClosingItemTarget =
  | { kind: "vehicle_tab"; tab: "documents" | "lps" | "config"; destination: string }
  | { kind: "admin_panel"; panel: "fees"; destination: string }
  | { kind: "officers_form"; destination: string };

const DOCUMENTS: ClosingItemTarget = { kind: "vehicle_tab", tab: "documents", destination: "Documents" };
const LPS: ClosingItemTarget = { kind: "vehicle_tab", tab: "lps", destination: "LPs" };
const CONFIG: ClosingItemTarget = { kind: "vehicle_tab", tab: "config", destination: "Configuration" };

export const CLOSING_ITEM_TARGETS: Readonly<Record<ClosingItemKey, ClosingItemTarget>> = {
  subscriptions_resolved: LPS,
  subscription_agreement: DOCUMENTS,
  funds_confirmed: LPS,
  /* the subscription requirements panel is mounted on the LPs tab */
  fund_requirements: LPS,
  /* the evaluator reads config_json.min_close, edited only on the Configuration tab */
  minimum_raise: CONFIG,
  closing_memorandum: DOCUMENTS,
  services_agreement: DOCUMENTS,
  fee_plan_acknowledged: { kind: "admin_panel", panel: "fees", destination: "Fees" },
  resolutions: DOCUMENTS,
  secretary: { kind: "officers_form", destination: "Officers" },
  ca_classification: CONFIG,
};

export function closingItemTarget(key: string): ClosingItemTarget | null {
  return Object.prototype.hasOwnProperty.call(CLOSING_ITEM_TARGETS, key) ? CLOSING_ITEM_TARGETS[key as ClosingItemKey] : null;
}
