/**
 * MSPV Wave 1 · G1 · the documents checklist rows whose plain explanation is a
 * guidance record (G4's optional `plainGuidanceKey` on ChecklistRowDef). Rows
 * without a key are not listed here; their checklist line is unchanged.
 */
import type { ChecklistRowDef } from "@shared/spvWizardDocuments";
import { GuidanceText } from "@/lib/guidance";

type RowWithGuidance = ChecklistRowDef & { plainGuidanceKey?: string };

export function WizardDocumentRowGuidance({ rows }: { rows: readonly ChecklistRowDef[] }) {
  const keyed = (rows as readonly RowWithGuidance[]).filter((r) => r.source !== "na" && typeof r.plainGuidanceKey === "string" && r.plainGuidanceKey !== "");
  if (keyed.length === 0) return null;
  return (
    <ul className="space-y-2 text-sm" data-testid="wizard-document-row-guidance">
      {keyed.map((r) => (
        <li key={r.code} data-testid={`doc-row-guidance-${r.code}`}>
          <span className="font-medium text-slate-800">{r.label}</span>{" "}
          <span className="text-slate-600"><GuidanceText k={r.plainGuidanceKey as string} audience="partner" /></span>
        </li>
      ))}
    </ul>
  );
}
