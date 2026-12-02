/**
 * MSPV Wave 3 · W3-03 (G1) · /admin/tax-packages
 *
 * The tax package manifests of each legal form and the platform GIFI mapping rows, each with the action to record
 * the CPA review of a draft. Drives the admin routes of server/lib/taxExports/routes.ts. Every sentence and label is
 * a guidance record; a refusal shows the sentence of the guidance key the server returned with it.
 */
import { useState, type ReactElement } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";

function A({ k, vars, fallback }: { k: string; vars?: Record<string, string | number>; fallback?: string }) { return <GuidanceText k={k} audience="admin" vars={vars} fallback={fallback} />; }

const LIST_URL = "/api/admin/mspv/tax-package-manifests";

interface Output { kind: string; applicable: boolean | "manual"; reason: string | null }
interface Manifest { id: string; legalForm: string; version: number; status: string; outputs: Output[]; cpaReference: string | null; reviewerName: string | null; reviewedAt: string | null }
interface MappingRow { id: string; legalForm: string; version: number; sourceKind: string; sourceSelector: string; gifiCode: string; sign: number; status: string; cpaReference: string | null }

function Refusal({ error }: { error: unknown }): ReactElement | null {
  if (!error) return null;
  const payload = error instanceof ApiError ? (error.payload as { guidanceKey?: string } | null) : null;
  return <p role="alert" className="text-sm text-destructive" data-testid="tax-packages-refusal"><A k={payload?.guidanceKey ?? "tax.ui.unavailable"} /></p>;
}

export default function AdminTaxPackages() {
  const g = useGuidance(["tax.ui.admin_heading", "tax.ui.admin_description"], { audience: "admin" });
  const list = useQuery({
    queryKey: [LIST_URL],
    queryFn: async () => (await (await apiRequest("GET", LIST_URL)).json()) as { manifests: Manifest[]; platformMappings: MappingRow[] },
  });
  return <>
    <PageHeader title={guidanceBody(g, "tax.ui.admin_heading", "Tax packages")} description={guidanceBody(g, "tax.ui.admin_description")} />
    <PageBody className="space-y-8">
      {list.isPending ? <p role="status"><A k="tax.ui.loading" /></p> : null}
      {list.isError ? <Refusal error={list.error} /> : null}
      {list.data ? <>
        <section className="space-y-3" data-testid="tax-manifests">
          <h2 className="text-lg font-semibold"><A k="tax.ui.manifests_heading" fallback="Tax package manifests" /></h2>
          {list.data.manifests.length === 0 ? <p className="text-sm"><A k="tax.ui.none" /></p> : null}
          <ul className="space-y-3">{list.data.manifests.map((m) => <li key={m.id} className="space-y-2 rounded border p-3 text-sm" data-testid={`tax-manifest-${m.id}`}>
            <p className="font-medium">{m.legalForm} <A k="tax.ui.version" vars={{ version: m.version }} /> <A k={`tax.ui.state.${m.status}`} /></p>
            <ul className="list-disc pl-5">{m.outputs.map((o) => <li key={o.kind}><span className="font-mono">{o.kind}</span>{" "}
              <A k={o.applicable === "manual" ? "tax.ui.output_manual" : o.applicable ? "tax.ui.output_applicable" : "tax.ui.output_not_applicable"} />
              {o.reason ? <span className="block break-words">{o.reason}</span> : null}</li>)}</ul>
            {m.status === "reviewed" ? <p><A k="tax.ui.reviewed_by" vars={{ reference: m.cpaReference ?? "", name: m.reviewerName ?? "", date: m.reviewedAt ?? "" }} /></p> : null}
            {m.status === "draft" ? <ReviewForm url={`${LIST_URL}/${encodeURIComponent(m.id)}/record-review`} idPrefix={`manifest-${m.id}`} /> : null}
          </li>)}</ul>
        </section>
        <section className="space-y-3" data-testid="tax-platform-mappings">
          <h2 className="text-lg font-semibold"><A k="tax.ui.platform_mapping_heading" fallback="Platform GIFI mapping" /></h2>
          <p className="text-sm"><A k="tax.gifi.what" /></p>
          {list.data.platformMappings.length === 0 ? <p className="text-sm"><A k="tax.ui.none" /></p> : null}
          <ul className="space-y-2">{list.data.platformMappings.map((r) => <li key={r.id} className="space-y-1 rounded border p-2 text-sm" data-testid={`tax-mapping-${r.id}`}>
            <p>{r.legalForm} <A k="tax.ui.version" vars={{ version: r.version }} /> <span className="font-mono">{r.sourceKind} {r.sourceSelector}</span>{" "}
              <A k="tax.ui.gifi_code" vars={{ code: r.gifiCode, sign: r.sign }} /> <A k={`tax.ui.state.${r.status}`} /></p>
            {r.status === "draft" ? <ReviewForm url={`/api/admin/mspv/gifi-mapping/${encodeURIComponent(r.id)}/record-review`} idPrefix={`mapping-${r.id}`} /> : null}
          </li>)}</ul>
        </section>
      </> : null}
    </PageBody>
  </>;
}

function ReviewForm({ url, idPrefix }: { url: string; idPrefix: string }) {
  const qc = useQueryClient();
  const [cpaReference, setCpa] = useState("");
  const [reviewerName, setReviewer] = useState("");
  const [reviewedAt, setDate] = useState("");
  const review = useMutation({
    mutationFn: async () => (await apiRequest("POST", url, { cpaReference, reviewerName, reviewedAt })).json(),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: [LIST_URL] }); },
  });
  const id = (f: string) => `${idPrefix}-${f}`;
  return <form className="grid gap-2 sm:grid-cols-4" data-testid={`review-form-${idPrefix}`} onSubmit={(e) => { e.preventDefault(); review.mutate(); }}>
    <div><Label htmlFor={id("cpa")}><A k="tax.ui.cpa_reference" /></Label><Input id={id("cpa")} value={cpaReference} onChange={(e) => setCpa(e.target.value)} /></div>
    <div><Label htmlFor={id("reviewer")}><A k="tax.ui.reviewer_name" /></Label><Input id={id("reviewer")} value={reviewerName} onChange={(e) => setReviewer(e.target.value)} /></div>
    <div><Label htmlFor={id("date")}><A k="tax.ui.reviewed_at" /></Label><Input id={id("date")} type="date" value={reviewedAt} onChange={(e) => setDate(e.target.value)} /></div>
    <div className="flex items-end"><Button type="submit" size="sm" data-testid={`review-${idPrefix}`} disabled={review.isPending}><A k="tax.ui.record_review" fallback="Record review" /></Button></div>
    <div className="sm:col-span-4"><Refusal error={review.error} /></div>
  </form>;
}
