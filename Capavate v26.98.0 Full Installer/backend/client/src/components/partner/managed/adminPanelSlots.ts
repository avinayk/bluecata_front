/**
 * MSPV Wave 1 · W1-18 · the Administration tab's panel slots.
 *
 * The tab shell (AdministrationTabShell) lists twelve panels (ten since Wave 1, two added in Wave 3) in a fixed rail
 * order. Each group mounts its panel here by adding one import and one
 * property in its own slot block below; a slot with no panel shows the
 * "available in a later release" record. Blocks are separated by a comment
 * line on purpose, so two groups editing neighbouring slots never touch
 * adjacent lines.
 *
 * W2-12: the shell derives each panel's `canWrite` from the capabilities route
 * (PANEL_WRITE_CAPABILITY below) and passes `can` for finer controls.
 */
import type { ComponentType } from "react";
import ClosingPanel from "./ClosingPanel";
import FeesPanel from "./FeesPanel";
import OperationsPanel from "./OperationsPanel";
// W2 G4 filing and minute-book slots
import FilingsPanel from "./FilingsPanel";
import MinuteBookPanel from "./MinuteBookPanel";
import ReportsPanel from "./ReportsPanel";
// W3 (lead wiring at integration, LD-W3-B37): ledger (G1), tax (G1), distributions (G2), wind_down (G4)
import LedgerPanel from "./LedgerPanel";
import TaxPanel from "./TaxPanel";
import DistributionPanel from "./DistributionPanel";
import WindDownPanel from "./WindDownPanel";

export { CLOSING_SUBSLOTS } from "./closingSubSlots";
export type { ClosingSubSlotProps, ClosingSubSlots } from "./closingSubSlots";

export type AdminPanelKey =
  | "checklist"
  | "documents"
  | "closing"
  | "fees"
  | "reports"
  | "filings"
  | "minute_book"
  | "ledger"
  | "tax"
  | "distributions"
  | "wind_down"
  | "operations";

/** What every panel receives from the shell. */
export interface AdminPanelProps {
  spvId: string;
  /** True only when the presentation flag allows it and the acting firm holds this panel's write capability. */
  canWrite: boolean;
  onChanged?: () => void;
  /** Selects another panel of the same shell. */
  onNavigate?: (panel: AdminPanelKey) => void;
  /** MSPV Wave 5 (LD-W5-13): selects a tab of the vehicle page; absent when the shell is not mounted inside it. */
  onNavigateVehicleTab?: (tab: string) => void;
  /** Whether the acting firm holds one capability on this vehicle; absent when a panel is mounted outside the shell. */
  can?: (capability: string) => boolean;
  /** Whether the vehicle is wound down; absent when a panel is mounted outside the vehicle page. */
  vehicleWoundDown?: boolean;
}

/** The capability a panel's `canWrite` stands for. The server enforces; the shell only hides controls. */
export const PANEL_WRITE_CAPABILITY: Readonly<Record<AdminPanelKey, string>> = {
  checklist: "verification_manual_record",
  documents: "documents_generate",
  closing: "closing",
  fees: "economic_terms",
  reports: "updates_draft",
  filings: "filings",
  minute_book: "minute_book",
  /* W3: the ledger and tax panels shipped in Wave 3 with their own capabilities (LD-W3-13); the Wave 1 placeholders
     named manual_holdings and bank_details_confirm for slots that had no panel. */
  ledger: "ledger_reconcile",
  tax: "tax_exports",
  distributions: "distributions_record",
  wind_down: "wind_down",
  operations: "time",
};

/** One capability check for a control: `can` when the shell passed it, else the panel's `canWrite`. */
export function panelCan(props: { canWrite: boolean; can?: (capability: string) => boolean }, capability: string): boolean {
  return props.can ? props.can(capability) : props.canWrite;
}

export type AdminPanelSlots = Partial<Record<AdminPanelKey, ComponentType<AdminPanelProps>>>;

export const ADMIN_PANEL_SLOTS: AdminPanelSlots = {
  /* slot: checklist (requirements checklist, W1-02 and W1-05) */

  /* slot: documents (document instances and counsel uploads, W1-08 to W1-11) */

  /* slot: closing (W1-13) */
  closing: ClosingPanel,

  /* slot: fees (W1-14) */
  fees: FeesPanel,

  /* slot: reports (marks, report forwards and updates, W2-06, G2) */
  reports: ReportsPanel,

  /* slot: filings (a later release) */
  filings: FilingsPanel,

  /* slot: minute_book (a later release) */
  minute_book: MinuteBookPanel,

  /* slot: ledger (statement imports, receipts and reconciliation, W3-01, G1) */
  ledger: LedgerPanel,

  /* slot: tax (tax package exports and slip data, W3-03 and W3-04, G1 with G2's slip section) */
  tax: TaxPanel,

  /* slot: distributions (waterfall v2 controls, sequence, elections, payment file, W3-02, G2) */
  distributions: DistributionPanel,

  /* slot: wind_down (two-phase wind-down, W3-07, G4) */
  wind_down: WindDownPanel,

  /* slot: operations (W1-16) */
  operations: OperationsPanel,
};
