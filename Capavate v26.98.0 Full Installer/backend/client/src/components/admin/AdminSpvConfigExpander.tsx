/**
 * SPVW2777 · W3 — admin READ-ONLY view of a vehicle's wizard configuration (v26.76.0).
 *
 * Reads `GET /api/admin/consortium-spv/:spvId/config`. Three honest states:
 *   · 404 CONFIG_NOT_ON_RECORD → "Not on record" (created before the wizard or through the classic form);
 *   · 404 SPV_WIZARD_DISABLED  → "the wizard is switched off";
 *   · 200 → version, fee lines, checklist summary, readiness, and the creating draft's state.
 * Nothing here writes. Money carries its currency code (shared formatMinor).
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { CONTROL_LABEL } from "@/components/partner/SpvConfigPanel";
import { formatMinor } from "@/lib/currency";
import { Button } from "@/components/ui/button";

interface AdminConfig {
  version: { versionNo: number; source: string; createdAt: string; createdBy: string | null; changedAfterSignoff: boolean; config: Record<string, unknown> };
  versions: Array<{ id: string; versionNo: number; source: string; createdAt: string; changedAfterSignoff: boolean }>;
  feeLines: Array<{ code: string; label: string; basis: string; amountState: string; fixedAmountMinor: number | null; rateBps: number | null; currency: string | null; engineFeeId: string | null; engineCurrent?: boolean; snapshotDiffers?: boolean }>;
  checklist: { rows: Array<{ code: string; label: string; status: string; mustHave: boolean }>; summary: { total: number; registered: number; notNeeded: number; missing: number; mustHaveMissing: string[] } };
  readiness: { items: Array<{ key: string; label: string; kind: string; control: string; done: boolean; detail: string }>; mustHaveOpen: number; advisoryOpen: number; ready: boolean };
  draft: { id: string; state: string; attentionReason: string | null; createdBy: string; updatedAt: string } | null;
}

function amount(l: AdminConfig["feeLines"][number]): string {
  if (l.amountState === "unknown") return "Not entered";
  if (l.amountState === "explicit_zero") return "None";
  if (l.rateBps != null) return `${(l.rateBps / 100).toFixed(2)} %`;
  if (l.fixedAmountMinor != null && l.currency) return formatMinor(l.fixedAmountMinor, l.currency, { currencyDisplay: "code" });
  return "Not entered";
}

export function AdminSpvConfigExpander({ spvId }: { spvId: string }) {
  const [open, setOpen] = useState(false);
  const q = useQuery<AdminConfig>({
    queryKey: ["/api/admin/consortium-spv", spvId, "config"],
    queryFn: async () => (await apiRequest("GET", `/api/admin/consortium-spv/${encodeURIComponent(spvId)}/config`)).json(),
    enabled: open,
    retry: false,
  });
  const err = q.error as unknown;
  const code = err instanceof ApiError ? ((err.payload as { error?: string } | null)?.error ?? err.code) : null;
  return (
    <div className="mt-1" data-testid={`admin-spv-config-${spvId}`}>
      <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => setOpen((o) => !o)} data-testid={`admin-spv-config-toggle-${spvId}`}>
        {open ? "Hide wizard configuration" : "Wizard configuration"}
      </Button>
      {!open ? null : q.isLoading ? (
        <div className="text-xs text-muted-foreground">Loading…</div>
      ) : q.error ? (
        <div className="text-xs text-muted-foreground" data-testid={`admin-spv-config-state-${spvId}`}>
          {code === "CONFIG_NOT_ON_RECORD" ? "Not on record — this vehicle was created before the wizard or through the classic form. Its engine terms are shown above." : code === "SPV_WIZARD_DISABLED" ? "The SPV/Fund Creation Wizard is switched off on this platform." : code === "SPV_NOT_FOUND" ? "Vehicle not found." : "The configuration could not be read just now."}
        </div>
      ) : q.data ? (
        <div className="rounded-md border p-2 text-xs space-y-2" data-testid={`admin-spv-config-body-${spvId}`}>
          <div>
            <span className="font-medium">Version {q.data.version.versionNo}</span> · {new Date(q.data.version.createdAt).toLocaleString()} · {q.data.version.source.replace(/_/g, " ")}
            {q.data.version.changedAfterSignoff ? <span className="ml-2 rounded bg-amber-100 px-1 text-[10px] text-amber-900">changed after sign-off</span> : null}
            {q.data.versions.length > 1 ? <span className="text-muted-foreground"> · {q.data.versions.length} versions kept</span> : null}
          </div>
          {q.data.draft ? (
            <div className="text-muted-foreground">Creating draft: {q.data.draft.state.replace(/_/g, " ")}{q.data.draft.attentionReason ? ` · attention: ${q.data.draft.attentionReason}` : ""} · last update {new Date(q.data.draft.updatedAt).toLocaleString()}</div>
          ) : null}
          <div>
            <span className="font-medium">Readiness:</span> {q.data.readiness.ready ? "all must-haves done" : `${q.data.readiness.mustHaveOpen} must-have open`} · {q.data.readiness.advisoryOpen} advisory
            <ul className="mt-1 space-y-0.5">
              {q.data.readiness.items.map((i) => <li key={i.key}>{i.done ? "✓" : "○"} {i.label} <span className="text-muted-foreground">· {i.kind.replace("_", "-")} · controlled by {CONTROL_LABEL[i.control] ?? i.control}{i.detail ? ` · ${i.detail}` : ""}</span></li>)}
            </ul>
          </div>
          <div>
            <span className="font-medium">Checklist:</span> {q.data.checklist.summary.registered} registered · {q.data.checklist.summary.notNeeded} not needed · {q.data.checklist.summary.missing} open{q.data.checklist.summary.mustHaveMissing.length ? ` · must-have open: ${q.data.checklist.summary.mustHaveMissing.join(", ")}` : ""}
          </div>
          <div>
            <span className="font-medium">Fee lines:</span>
            <table className="mt-1 w-full">
              <tbody>
                {q.data.feeLines.map((l) => (
                  <tr key={l.code} className="border-t">
                    <td className="py-0.5 pr-2">{l.code} {l.label}</td>
                    <td className="py-0.5 pr-2">{amount(l)}</td>
                    <td className="py-0.5 text-muted-foreground">{l.engineFeeId ? `engine fee schedule${l.snapshotDiffers ? " (snapshot superseded)" : ""}` : "recorded for documents"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details>
            <summary className="cursor-pointer text-muted-foreground">Configuration answers (version {q.data.version.versionNo})</summary>
            <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5">
              {Object.entries(q.data.version.config).filter(([, v]) => v !== "" && v != null && !(Array.isArray(v) && v.length === 0)).map(([k, v]) => (
                <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd>{Array.isArray(v) ? v.join(", ") : String(v)}</dd></div>
              ))}
            </dl>
          </details>
          <div className="text-[10px] text-muted-foreground">Read-only. Admin does not edit a partner's configuration; the engine terms above remain the platform's record of what is enforced.</div>
        </div>
      ) : null}
    </div>
  );
}
