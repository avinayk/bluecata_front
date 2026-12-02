/**
 * MSPV Wave 2 · G3 · the named sections of the Operations panel.
 *
 * The time log stays first. The sections below it render in the order of OPERATIONS_SECTION_ORDER, each from its
 * own block: a group adds one import and one property in its own block and nothing else in this file. The object
 * lives here, not in OperationsPanel.tsx, so the panel reads it without an import cycle.
 *
 *   term                  the vehicle term header and extension controls (W2-09, G5)
 *   administration_cycle  the administration cycle and its declared end (W2-09, G5)
 *   handover              the handover export (W2-09, G5)
 *   formation_facts       the formation facts of the vehicle (W2-07, G4)
 *   administrator         offer, status and revoke of the named administrator (W2-12, G3)
 *   operations_figures    task time and hours budget (W3-08, G5)
 *   operations_settings   the sponsor's hours budget, hourly cost and currency (W3-08, G5)
 */
import type { ComponentType } from "react";
import AdministratorSection from "./AdministratorSection";
// W2 G4 formation facts section
import { FormationFactsSection } from "./FilingsPanel";
import TermSection from "./TermSection";
import AdministrationCycleSection from "./AdministrationCycleSection";
import HandoverSection from "./HandoverSection";
// W3 G5 operations figures and settings
import { OperationsFiguresSection, OperationsSettingsSection } from "./OperationsFiguresSection";

export interface OperationsSectionProps {
  spvId: string;
  /** True only when the presentation flag allows it and the acting firm holds the time capability. */
  canWrite: boolean;
  onChanged?: () => void;
  /** Whether the acting firm holds one capability on this vehicle; absent outside the shell. */
  can?: (capability: string) => boolean;
}

export type OperationsSectionKey = "term" | "administration_cycle" | "handover" | "formation_facts" | "administrator" | "operations_figures" | "operations_settings";

export const OPERATIONS_SECTION_ORDER: readonly OperationsSectionKey[] = ["term", "administration_cycle", "handover", "formation_facts", "administrator", "operations_figures", "operations_settings"];

export type OperationsSections = Partial<Record<OperationsSectionKey, ComponentType<OperationsSectionProps>>>;

export const OPERATIONS_SECTIONS: OperationsSections = {
  /* section: term (W2-09, G5) */
  term: TermSection,

  /* section: administration_cycle (W2-09, G5) */
  administration_cycle: AdministrationCycleSection,

  /* section: handover (W2-09, G5) */
  handover: HandoverSection,

  /* section: formation_facts (W2-07, G4) */
  formation_facts: FormationFactsSection,

  /* section: administrator (W2-12, G3) */
  administrator: AdministratorSection,

  /* section: operations_figures (W3-08, G5) */
  operations_figures: OperationsFiguresSection,

  /* section: operations_settings (W3-08, G5) */
  operations_settings: OperationsSettingsSection,
};
