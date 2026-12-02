/**
 * MSPV Wave 1 · W1-13 · named sub-slots inside the Closing panel.
 *
 * The Banking card (W1-15) mounts below the closing items. Its group adds one
 * import and one property in the block below. The object lives in this file,
 * not in adminPanelSlots.ts, so the Closing panel can read it without an
 * import cycle with the panel table, which re-exports it.
 */
import type { ComponentType } from "react";
import { BankingCard } from "@/components/partner/managed/BankingCard"; /* MSPV W1-15 */

export interface ClosingSubSlotProps {
  spvId: string;
  canWrite: boolean;
  onChanged?: () => void;
}

export type ClosingSubSlots = Partial<Record<"banking", ComponentType<ClosingSubSlotProps>>>;

export const CLOSING_SUBSLOTS: ClosingSubSlots = {
  /* sub-slot: banking (the Banking card, W1-15, G3; mounted by the lead at integration) */
  banking: BankingCard,
};
