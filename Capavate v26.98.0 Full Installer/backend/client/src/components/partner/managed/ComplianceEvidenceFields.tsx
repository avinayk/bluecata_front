/**
 * MSPV Wave 1 · W1-05 · the optional evidence and reason fields on the partner's compliance status form.
 * When a partner changes a status by hand, these two values travel with the change and are kept on the
 * attempt record it creates. Both are optional here; a manual verification (VerificationPanel) requires them.
 * The hint is a guidance record.
 */
import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guidanceBody, useGuidance } from "@/lib/guidance";

export interface ComplianceEvidenceValue {
  evidenceRef: string;
  reason: string;
}

export interface ComplianceEvidenceFieldsProps {
  value: ComplianceEvidenceValue;
  onChange: (next: ComplianceEvidenceValue) => void;
  disabled?: boolean;
}

export const EVIDENCE_FIELDS_GUIDANCE_KEYS = ["verification.evidence_fields.what"] as const;

export function ComplianceEvidenceFields({ value, onChange, disabled }: ComplianceEvidenceFieldsProps) {
  const id = useId();
  const guidance = useGuidance(EVIDENCE_FIELDS_GUIDANCE_KEYS, { audience: "partner" });
  return (
    <div className="space-y-2" data-testid="compliance-evidence-fields">
      <p className="text-xs text-muted-foreground" data-testid="compliance-evidence-hint">
        {guidanceBody(guidance, "verification.evidence_fields.what")}
      </p>
      <div>
        <Label htmlFor={`${id}-evidence`} className="text-[10px]">Evidence reference</Label>
        <Input
          id={`${id}-evidence`}
          value={value.evidenceRef}
          disabled={disabled}
          maxLength={128}
          onChange={(e) => onChange({ ...value, evidenceRef: e.target.value })}
          data-testid="compliance-evidence-ref"
        />
      </div>
      <div>
        <Label htmlFor={`${id}-reason`} className="text-[10px]">Reason</Label>
        <Input
          id={`${id}-reason`}
          value={value.reason}
          disabled={disabled}
          maxLength={500}
          onChange={(e) => onChange({ ...value, reason: e.target.value })}
          data-testid="compliance-evidence-reason"
        />
      </div>
    </div>
  );
}
