/**
 * MSPV Wave 2 · G5 · W2-09 · the Handover section of the Operations panel.
 *
 * The handover export is built by the records routes (G4):
 *   POST /api/partner/me/spv/:spvId/handover/export   capability exports
 *   GET  /api/partner/me/spv/:spvId/exports           the stored exports with their manifests
 *   GET  /api/partner/me/spv/:spvId/exports/:exportId/download   the verified zip
 * This section lists the stored handover exports with their hash, the date of
 * the snapshot and the items the export could not include, by name. The build
 * button appears only while a handover decision is recorded for a cycle and the
 * firm holds the exports capability. Sentences come from guidance records; the
 * open item that a handover export is missing comes from the term view.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { GuidanceText } from "@/lib/guidance";
import { managedJson } from "./managedApi";
import { ApiError } from "@/lib/queryClient";
import TermErrorText from "./TermErrorText";
import { termQueryKey, useTermResponse } from "./termApi";
import type { OperationsSectionProps } from "./operationsSections";

export interface HandoverExportRow {
  id: string;
  kind: string;
  bytesSha256: string;
  snapshotAt: string;
  actor: string;
  manifest: { entries: Array<{ fileName: string; sha256: string }>; unavailable: Array<{ name: string; reason: string }> };
}

/** Record keys named by the records route when an export is refused for want of approved guidance. */
export function missingGuidanceKeys(error: unknown): string[] {
  if (!(error instanceof ApiError) || error.code !== "MINUTE_BOOK_GUIDANCE_REQUIRED") return [];
  const details = (error.payload as { details?: { missingGuidanceKeys?: unknown; requiredGuidanceKeys?: unknown } } | null)?.details;
  const keys = Array.isArray(details?.missingGuidanceKeys) ? details!.missingGuidanceKeys : details?.requiredGuidanceKeys;
  return Array.isArray(keys) ? keys.filter((k): k is string => typeof k === "string") : [];
}

export const handoverListKey = (spvId: string) => ["/api/partner/me/spv", spvId, "exports"];

export default function HandoverSection({ spvId, canWrite, onChanged, can }: OperationsSectionProps) {
  const qc = useQueryClient();
  const term = useTermResponse(spvId);
  const list = useQuery<{ exports: HandoverExportRow[] }>({
    queryKey: handoverListKey(spvId),
    queryFn: () => managedJson<{ exports: HandoverExportRow[] }>("GET", `/api/partner/me/spv/${spvId}/exports`),
    retry: false,
  });
  const build = useMutation({
    mutationFn: () => managedJson("POST", `/api/partner/me/spv/${spvId}/handover/export`, {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: handoverListKey(spvId) });
      void qc.invalidateQueries({ queryKey: termQueryKey(spvId) });
      onChanged?.();
    },
  });
  if (term.isPending || term.isError || !term.data) return null;
  const decided = term.data.administrationCycles.some((c) => c.decision === "handover");
  const exportsHeld = list.data?.exports.filter((e) => e.kind === "handover") ?? [];
  if (!decided && exportsHeld.length === 0) return null;
  const mayDownload = can ? can("exports") : canWrite;
  const mayBuild = mayDownload && decided;
  const missing = term.data.openItems.find((i) => i.kind === "handover_export_missing");

  return (
    <section className="space-y-3" data-testid="handover-section">
      <h3 className="text-base font-semibold">Handover</h3>
      {missing ? <p className="text-sm" data-testid="handover-missing"><GuidanceText k={missing.guidanceKey} audience="partner" /></p> : null}
      {mayBuild ? <Button size="sm" disabled={build.isPending} onClick={() => build.mutate()} data-testid="handover-build">Build handover export</Button> : null}
      {missingGuidanceKeys(build.error).length > 0 ? (
        <div role="alert" className="text-sm" data-testid="handover-guidance-required">
          <p><GuidanceText k="term.refusal.minute_book_guidance_required" audience="partner" /></p>
          <ul className="list-disc pl-5">{missingGuidanceKeys(build.error).map((k) => <li key={k} data-testid={`handover-missing-key-${k}`}>{k}</li>)}</ul>
        </div>
      ) : <TermErrorText error={build.error} />}
      {exportsHeld.length > 0 ? (
        <ul className="space-y-2 text-sm" data-testid="handover-exports">
          {exportsHeld.map((e) => (
            <li key={e.id} className="border-t pt-1" data-testid={`handover-export-${e.id}`}>
              <p>
                {e.snapshotAt.slice(0, 10)}, {e.manifest.entries.length} files, hash {e.bytesSha256}{" "}
                {mayDownload ? <a className="underline" href={`/api/partner/me/spv/${spvId}/exports/${e.id}/download`} data-testid={`handover-download-${e.id}`}>Download</a> : null}
              </p>
              {e.manifest.unavailable.length > 0 ? (
                <ul className="list-disc pl-5" data-testid={`handover-unavailable-${e.id}`}>
                  {e.manifest.unavailable.map((u) => <li key={u.name}>{u.name}: {u.reason}</li>)}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
