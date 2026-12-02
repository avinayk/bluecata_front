/** W2-06. Exact-subject issuer forwards and the vehicle's own issued updates. */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { guidanceBody, interpolate, useGuidance, type GuidanceResult } from "@/lib/guidance";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const UI = "vehicle_reports.ui.";
const METRIC_GUIDANCE = {
  raisedToDateUsd: "raised_to_date_usd", capTableHolders: "cap_table_holders",
  softCirclePipelineUsd: "soft_circle_pipeline_usd", activeRounds: "active_rounds",
} as const;
export const VEHICLE_REPORT_GUIDANCE_KEYS = [
  ...["title", "loading", "unavailable", "retry", "issuer_reports", "updates", "no_reports", "no_updates",
    "preview", "download", "close", "grant", "confirm_receive", "consents", "report", "nav",
    "unknown_nav", "issued", "template", "summary_fallback", "metric_unknown", "metric.raised_to_date_usd",
    "metric.cap_table_holders", "metric.soft_circle_pipeline_usd", "metric.active_rounds"].map(key => UI + key),
  "consent.report_forwarding.receive.what", "update.fallback_render", "vehicle_update.issued",
] as const;

interface ForwardRow { id: string; title: string; period: string; forwardedAt: string }
interface ForwardPreview {
  id: string; title: string;
  body: { sections: Array<{ id: string | null; title: string | null; body: string | null }>;
    metricsSnapshot?: Partial<Record<"raisedToDateUsd" | "capTableHolders" | "softCirclePipelineUsd" | "activeRounds", number | null>> | null };
}
interface IssuedUpdate {
  id: string; period: string; as_of: string; status: "issued"; issued_at: string | null;
  render_mode: "template" | "summary_fallback" | null;
  body: { narrative: string; nav: { value: number | null; currency: string; status: string; transcriptId: string | null } };
}
interface Consent { id: string; granteeKind: string; granteeId: string; purpose: string; scope?: { direction?: string } | null }

function text(g: GuidanceResult, key: string, vars?: Record<string, string | number>): string {
  return interpolate(guidanceBody(g, UI + key), vars);
}
function Refusal({ error }: { error: unknown }) {
  const key = error instanceof ApiError && error.payload && typeof error.payload === "object"
    ? (error.payload as { guidanceKey?: string }).guidanceKey : undefined;
  const g = useGuidance([key ?? UI + "unavailable"], { audience: "investor" });
  return error ? <p role="alert" className="text-sm text-destructive">{guidanceBody(g, key ?? UI + "unavailable")}</p> : null;
}

/** Every new URL is keyed by the exact canonical subject, including downloads. */
export function vehicleReportUrl(spvId: string, suffix: string, entityId: string | null = null): string {
  return `/api/investor/me/spv/${encodeURIComponent(spvId)}/${suffix}${entityId ? `?entityId=${encodeURIComponent(entityId)}` : ""}`;
}

export default function VehicleReports({ spvId, entityId = null }: { spvId: string; entityId?: string | null }) {
  // A subject change unmounts the old form and preview, rather than retaining their local state.
  return <SubjectReports key={`${spvId}:${entityId ?? "self"}`} spvId={spvId} entityId={entityId} />;
}

function SubjectReports({ spvId, entityId }: { spvId: string; entityId: string | null }) {
  const qc = useQueryClient();
  const g = useGuidance(VEHICLE_REPORT_GUIDANCE_KEYS, { audience: "investor" });
  const query = entityId ? `?entityId=${encodeURIComponent(entityId)}` : "";
  const consentUrl = `/api/investor/me/consents${query}`;
  const forwardsUrl = vehicleReportUrl(spvId, "forwards", entityId);
  const updatesUrl = vehicleReportUrl(spvId, "updates", entityId);
  const [receive, setReceive] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const consents = useQuery<{ consents: Consent[] }>({
    queryKey: ["/api/investor/me/consents", entityId ?? "self"],
    queryFn: async () => (await apiRequest("GET", consentUrl)).json(),
  });
  const forwards = useQuery<{ forwards: ForwardRow[] }>({
    queryKey: [forwardsUrl], queryFn: async () => (await apiRequest("GET", forwardsUrl)).json(),
  });
  const updates = useQuery<{ updates: IssuedUpdate[] }>({
    queryKey: [updatesUrl], queryFn: async () => (await apiRequest("GET", updatesUrl)).json(),
  });
  const previewUrl = previewId ? vehicleReportUrl(spvId, `forwards/${encodeURIComponent(previewId)}`, entityId) : "";
  const preview = useQuery<{ forward: ForwardPreview }>({
    queryKey: [previewUrl], enabled: !!previewId,
    queryFn: async () => (await apiRequest("GET", previewUrl)).json(),
  });
  const granted = consents.data?.consents.some(c => c.granteeKind === "vehicle" && c.granteeId === spvId
    && c.purpose === "report_forwarding" && c.scope?.direction === "receive_issuer_reports");
  const grant = useMutation({
    mutationFn: async () => (await apiRequest("POST", consentUrl, {
      granteeKind: "vehicle", granteeId: spvId, purpose: "report_forwarding",
      scope: { direction: "receive_issuer_reports" },
    })).json(),
    onSuccess: () => {
      setReceive(false);
      void qc.invalidateQueries({ queryKey: ["/api/investor/me/consents"] });
      void qc.invalidateQueries({ queryKey: [forwardsUrl] });
    },
  });
  const download = useMutation({
    mutationFn: async ({ id, kind }: { id: string; kind: "forwards" | "updates" }) => {
      const response = await apiRequest("GET", vehicleReportUrl(spvId, `${kind}/${encodeURIComponent(id)}/download`, entityId));
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      const extension = response.headers?.get("content-type")?.includes("wordprocessingml") ? "docx" : "pdf";
      anchor.download = `${kind}-${id}.${extension}`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    },
  });

  return <Card className="mt-6" data-testid="vehicle-reports">
    <CardContent className="space-y-5 p-5">
      <h2 className="text-lg font-semibold">{text(g, "title")}</h2>
      <section className="space-y-3" aria-labelledby="vehicle-issuer-reports">
        <h3 id="vehicle-issuer-reports" className="font-medium">{text(g, "issuer_reports")}</h3>
        <p className="text-sm text-muted-foreground">{guidanceBody(g, "consent.report_forwarding.receive.what")}</p>
        {consents.isSuccess && !granted ? <div className="space-y-2">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={receive} onChange={e => setReceive(e.target.checked)}
              disabled={grant.isPending || !g.records["consent.report_forwarding.receive.what"]} data-testid="receive-report-permission" />
            {text(g, "confirm_receive")}
          </label>
          <Button size="sm" disabled={!receive || grant.isPending || !g.records["consent.report_forwarding.receive.what"]}
            onClick={() => grant.mutate()}>{text(g, "grant")}</Button>
        </div> : null}
        <a className="text-sm underline" href={`/investor/consents${query}`}>{text(g, "consents")}</a>
        <Refusal error={consents.error ?? grant.error} />
        {forwards.isPending ? <p role="status">{text(g, "loading")}</p> : null}
        {forwards.isError ? <div><Refusal error={forwards.error} /><Button variant="outline" size="sm" onClick={() => void forwards.refetch()}>{text(g, "retry")}</Button></div> : null}
        {forwards.isSuccess && forwards.data.forwards.length === 0 ? <p className="text-sm">{text(g, "no_reports")}</p> : null}
        <ul className="space-y-3">{forwards.data?.forwards.map(row => <li key={row.id} className="border-t pt-3">
          <p className="font-medium">{row.title}</p><p className="text-sm text-muted-foreground">{row.period}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setPreviewId(row.id)}>{text(g, "preview")}</Button>
            <Button size="sm" variant="outline" disabled={download.isPending} onClick={() => download.mutate({ id: row.id, kind: "forwards" })}>{text(g, "download")}</Button>
          </div>
        </li>)}</ul>
        {previewId ? <section className="space-y-2 rounded-md border p-4" data-testid="vehicle-forward-preview">
          {preview.isPending ? <p role="status">{text(g, "loading")}</p> : null}
          <Refusal error={preview.error} />
          {preview.isSuccess ? <><h4 className="font-medium">{preview.data.forward.title}</h4>
            {preview.data.forward.body.sections.map((section, index) => <div key={section.id ?? index}><h5 className="font-medium">{section.title}</h5><p className="whitespace-pre-wrap text-sm">{section.body}</p></div>)}
            {preview.data.forward.body.metricsSnapshot ? <dl className="grid gap-2 text-sm sm:grid-cols-2">
              {(["raisedToDateUsd", "capTableHolders", "softCirclePipelineUsd", "activeRounds"] as const).map(key => <div key={key}>
                <dt className="text-muted-foreground">{text(g, `metric.${METRIC_GUIDANCE[key]}`)}</dt>
                <dd>{preview.data.forward.body.metricsSnapshot?.[key] ?? text(g, "metric_unknown")}</dd>
              </div>)}
            </dl> : null}
          </> : null}
          <Button size="sm" variant="ghost" onClick={() => setPreviewId(null)}>{text(g, "close")}</Button>
        </section> : null}
      </section>
      <section className="space-y-3 border-t pt-4" aria-labelledby="vehicle-issued-updates">
        <h3 id="vehicle-issued-updates" className="font-medium">{text(g, "updates")}</h3>
        <p className="text-sm text-muted-foreground">{guidanceBody(g, "vehicle_update.issued")}</p>
        {updates.isPending ? <p role="status">{text(g, "loading")}</p> : null}
        {updates.isError ? <div><Refusal error={updates.error} /><Button variant="outline" size="sm" onClick={() => void updates.refetch()}>{text(g, "retry")}</Button></div> : null}
        {updates.isSuccess && updates.data.updates.length === 0 ? <p className="text-sm">{text(g, "no_updates")}</p> : null}
        <ul className="space-y-3">{updates.data?.updates.map(row => <li key={row.id} className="space-y-2 border-t pt-3">
          <p className="font-medium">{text(g, "issued", { period: row.period, date: row.as_of })}</p>
          <p className="text-sm">{row.body.nav.value === null ? text(g, "unknown_nav", { status: row.body.nav.status })
            : text(g, "nav", { value: row.body.nav.value, currency: row.body.nav.currency })}</p>
          <p className="whitespace-pre-wrap text-sm">{row.body.narrative}</p>
          <p className="text-xs text-muted-foreground">{text(g, row.render_mode === "summary_fallback" ? "summary_fallback" : "template")}</p>
          {row.render_mode === "summary_fallback" ? <p className="text-sm">{guidanceBody(g, "update.fallback_render")}</p> : null}
          <Button size="sm" variant="outline" disabled={download.isPending} onClick={() => download.mutate({ id: row.id, kind: "updates" })}>{text(g, "download")}</Button>
        </li>)}</ul>
      </section>
      <Refusal error={download.error} />
    </CardContent>
  </Card>;
}
