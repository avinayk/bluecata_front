/**
 * Partner API hub · Wave 1 · Group C — the limits, claim window and test domains of an integration,
 * shared by "New integration" and "Edit limits". The inputs start from what the server answered
 * (or empty for a new integration): the page holds no default figure of its own.
 */
import { useId } from "react";
import { Textarea } from "@/components/ui/textarea";
import type { Integration } from "@/components/admin/partnerIntegrations/api";
import { FieldInput } from "@/components/admin/partnerIntegrations/ReasonDialog";
import { AdminLabel } from "@/components/admin/partnerIntegrations/widgets";

export interface LimitFormValues {
  readLimit: string;
  writeLimit: string;
  rateWindowSeconds: string;
  invitationsPerDay: string;
  openBatchesMax: string;
  claimWindowDays: string;
  testRecipientDomains: string;
}

export const EMPTY_LIMITS: LimitFormValues = {
  readLimit: "", writeLimit: "", rateWindowSeconds: "", invitationsPerDay: "", openBatchesMax: "", claimWindowDays: "", testRecipientDomains: "",
};

export function limitsFromIntegration(i: Integration): LimitFormValues {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? String(v) : "");
  return {
    readLimit: n(i.readLimit),
    writeLimit: n(i.writeLimit),
    rateWindowSeconds: n(i.rateWindowSeconds),
    invitationsPerDay: n(i.invitationsPerDay),
    openBatchesMax: n(i.openBatchesMax),
    claimWindowDays: n(i.claimWindowDays),
    testRecipientDomains: Array.isArray(i.testRecipientDomains) ? i.testRecipientDomains.join("\n") : "",
  };
}

const WHOLE = /^[1-9][0-9]{0,8}$/;
const COUNT_FIELDS = ["readLimit", "writeLimit", "rateWindowSeconds", "invitationsPerDay", "openBatchesMax"] as const;

/** The record of the sentence to show when the limits cannot be sent, or null when they can. */
export function limitsProblem(f: LimitFormValues): string | null {
  if (COUNT_FIELDS.some((field) => !WHOLE.test(f[field].trim()))) return "integration.limits_invalid";
  const days = f.claimWindowDays.trim();
  if (!WHOLE.test(days) || Number(days) < 7 || Number(days) > 90) return "integration.claim_window_invalid";
  return null;
}

export function domainsOf(text: string): string[] {
  return Array.from(new Set(text.split(/[\s,]+/).map((d) => d.trim().toLowerCase()).filter(Boolean)));
}

/** The request fields for the limits. Test domains are sent only for a test integration. */
export function limitsBody(f: LimitFormValues, mode: string): Record<string, unknown> {
  return {
    readLimit: Number(f.readLimit.trim()),
    writeLimit: Number(f.writeLimit.trim()),
    rateWindowSeconds: Number(f.rateWindowSeconds.trim()),
    invitationsPerDay: Number(f.invitationsPerDay.trim()),
    openBatchesMax: Number(f.openBatchesMax.trim()),
    claimWindowDays: Number(f.claimWindowDays.trim()),
    ...(mode === "test" ? { testRecipientDomains: domainsOf(f.testRecipientDomains) } : {}),
  };
}

export function LimitFields({ form, onChange, mode, idPrefix }: { form: LimitFormValues; onChange: (next: LimitFormValues) => void; mode: string; idPrefix: string }) {
  const domainsId = useId();
  const set = (field: keyof LimitFormValues) => (value: string) => onChange({ ...form, [field]: value });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FieldInput k="integration.read_limit" testId={`${idPrefix}-read-limit`} type="number" inputMode="numeric" min={1} value={form.readLimit} onChange={set("readLimit")} />
      <FieldInput k="integration.write_limit" testId={`${idPrefix}-write-limit`} type="number" inputMode="numeric" min={1} value={form.writeLimit} onChange={set("writeLimit")} />
      <FieldInput k="integration.rate_window" testId={`${idPrefix}-rate-window`} type="number" inputMode="numeric" min={1} value={form.rateWindowSeconds} onChange={set("rateWindowSeconds")} />
      <FieldInput k="integration.invitations_per_day" testId={`${idPrefix}-invitations-per-day`} type="number" inputMode="numeric" min={1} value={form.invitationsPerDay} onChange={set("invitationsPerDay")} />
      <FieldInput k="integration.open_batches" testId={`${idPrefix}-open-batches`} type="number" inputMode="numeric" min={1} value={form.openBatchesMax} onChange={set("openBatchesMax")} />
      <FieldInput k="integration.claim_window" testId={`${idPrefix}-claim-window`} type="number" inputMode="numeric" min={7} max={90} value={form.claimWindowDays} onChange={set("claimWindowDays")} />
      {mode === "test" && (
        <div className="space-y-1.5 sm:col-span-2">
          <AdminLabel k="integration.test_domains" testId={`${idPrefix}-test-domains`} htmlFor={domainsId} />
          <Textarea
            id={domainsId}
            rows={3}
            value={form.testRecipientDomains}
            onChange={(e) => set("testRecipientDomains")(e.target.value)}
            data-testid={`api-admin-input-${idPrefix}-test-domains`}
          />
        </div>
      )}
    </div>
  );
}
