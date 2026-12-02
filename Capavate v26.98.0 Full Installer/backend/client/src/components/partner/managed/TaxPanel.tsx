/**
 * MSPV Wave 3 · W3-03 (G1) · the Tax panel of the Administration tab: the fiscal year, the states of the tax package
 * manifest and the GIFI mapping the exports freeze, producing the T2 data, T183CORP data and ledger statement
 * exports, their CPA review, downloads and the T183CORP acknowledgements.
 *
 * Every figure and state comes from the server. Every sentence and label is a guidance record. A refusal shows the
 * sentence of the guidance key the server returned with it.
 */
import { useState, type ReactElement } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { GuidanceText } from "@/lib/guidance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { panelCan, type AdminPanelProps } from "./adminPanelSlots";
import { GuidanceBlock } from "./managedApi";
import ReadUnavailable from "./ReadUnavailable";
import { expectArray, expectRecord, fieldNumber, fieldString, fieldStringOrNull } from "./readShape";
import { TaxSlipSection } from "./TaxSlipSection";
import { SpvSpreadsheetDownload, SpvSpreadsheetNote } from "../SpvSpreadsheetDownload";

function P({ k, vars }: { k: string; vars?: Record<string, string | number> }) { return <GuidanceText k={k} audience="partner" vars={vars} />; }

function TaxRefusal({ error }: { error: unknown }): ReactElement | null {
  if (!error) return null;
  const payload = error instanceof ApiError ? (error.payload as { guidanceKey?: string } | null) : null;
  return <p role="alert" className="text-sm text-destructive" data-testid="tax-refusal"><P k={payload?.guidanceKey ?? "tax.ui.unavailable"} /></p>;
}

interface ExportRow {
  id: string; kind: string; fiscalYear: number; currency: string; status: string; mappingState: string; manifestState: string;
  mappingVersionKey: string | null; fileSha256: string; cpaReference: string | null; reviewerName: string | null; reviewedAt: string | null;
  supersededById: string | null; createdAt: string; preparerFirm: string | null; preparerMode: string;
}
interface Ack { id: string; taxExportId: string; kind: string; officerId: string; evidenceRef: string | null; acknowledgedAt: string }
interface Director { officerId: string; personName: string }
interface TaxView {
  legalForm: string | null; fiscalYears: number[]; kinds: string[];
  manifest: { id: string; version: number; status: string; applicable: string[] } | null;
  mapping: { mappingVersionKey: string; mappingState: string } | null;
  exports: ExportRow[]; acknowledgements: Ack[]; directors: Director[]; viewerDirectorOfficerId: string | null;
}

function readView(body: unknown): TaxView {
  const rec = expectRecord(body, "tax exports");
  const manifest = rec.manifest == null ? null : expectRecord(rec.manifest, "tax manifest");
  const mapping = rec.mapping == null ? null : expectRecord(rec.mapping, "GIFI mapping");
  return {
    legalForm: fieldStringOrNull(rec, "legalForm", "legal form"),
    fiscalYears: expectArray(rec.fiscalYears, "fiscal years").map((y) => Number(y)),
    kinds: expectArray(rec.kinds, "export kinds").map(String),
    manifest: manifest ? {
      id: fieldString(manifest, "id", "manifest id"), version: fieldNumber(manifest, "version", "manifest version"), status: fieldString(manifest, "status", "manifest status"),
      applicable: expectArray(manifest.outputs, "manifest outputs").map((o) => expectRecord(o, "manifest output")).filter((o) => o.applicable === true).map((o) => fieldString(o, "kind", "output kind")),
    } : null,
    mapping: mapping ? { mappingVersionKey: fieldString(mapping, "mappingVersionKey", "mapping key"), mappingState: fieldString(mapping, "mappingState", "mapping state") } : null,
    exports: expectArray(rec.exports, "exports").map((raw) => {
      const r = expectRecord(raw, "export");
      const preparer = expectRecord(r.preparerIdentity, "preparer");
      return {
        id: fieldString(r, "id", "export id"), kind: fieldString(r, "kind", "export kind"), fiscalYear: fieldNumber(r, "fiscalYear", "export year"),
        currency: fieldString(r, "currency", "export currency"), status: fieldString(r, "status", "export status"), mappingState: fieldString(r, "mappingState", "mapping state"),
        manifestState: fieldString(r, "manifestState", "manifest state"), mappingVersionKey: fieldStringOrNull(r, "mappingVersionKey", "mapping key"),
        fileSha256: fieldString(r, "fileSha256", "file hash"), cpaReference: fieldStringOrNull(r, "cpaReference", "CPA reference"),
        reviewerName: fieldStringOrNull(r, "reviewerName", "reviewer"), reviewedAt: fieldStringOrNull(r, "reviewedAt", "review date"),
        supersededById: fieldStringOrNull(r, "supersededById", "successor"), createdAt: fieldString(r, "createdAt", "produced at"),
        preparerFirm: fieldStringOrNull(preparer, "firmName", "preparer firm"), preparerMode: fieldString(preparer, "mode", "preparer mode"),
      };
    }),
    acknowledgements: expectArray(rec.acknowledgements, "acknowledgements").map((raw) => {
      const r = expectRecord(raw, "acknowledgement");
      return { id: fieldString(r, "id", "acknowledgement id"), taxExportId: fieldString(r, "taxExportId", "acknowledged export"), kind: fieldString(r, "kind", "acknowledgement kind"),
        officerId: fieldString(r, "officerId", "officer"), evidenceRef: fieldStringOrNull(r, "evidenceRef", "evidence"), acknowledgedAt: fieldString(r, "acknowledgedAt", "acknowledged at") };
    }),
    directors: expectArray(rec.directors, "directors").map((raw) => {
      const r = expectRecord(raw, "director");
      return { officerId: fieldString(r, "officerId", "officer"), personName: fieldString(r, "personName", "director name") };
    }),
    viewerDirectorOfficerId: fieldStringOrNull(rec, "viewerDirectorOfficerId", "viewer director"),
  };
}

export default function TaxPanel(props: AdminPanelProps) { return <TaxBody key={props.spvId} {...props} />; }

function TaxBody(props: AdminPanelProps) {
  const base = `/api/partner/me/spv/${encodeURIComponent(props.spvId)}`;
  const canWrite = panelCan(props, "tax_exports");
  const qc = useQueryClient();
  const view = useQuery({ queryKey: [base, "tax-exports"], queryFn: async () => readView(await (await apiRequest("GET", `${base}/tax-exports`)).json()) });
  const [year, setYear] = useState<number | null>(null);
  const refresh = async () => { await qc.invalidateQueries({ queryKey: [base, "tax-exports"] }); props.onChanged?.(); };
  const data = view.data;
  const fiscalYear = year ?? data?.fiscalYears[0] ?? null;
  return <section className="min-w-0 space-y-6" data-testid="tax-panel">
    <h2 className="text-lg font-semibold"><P k="tax.ui.heading" /></h2>
    <GuidanceBlock k="tax.gifi.what" />
    <GuidanceBlock k="tax.source.exclusivity" />
    {view.isPending ? <p role="status"><P k="tax.ui.loading" /></p> : null}
    {view.isError ? <ReadUnavailable error={view.error} onRetry={() => void view.refetch()} testId="tax-unavailable" /> : null}
    {data ? <>
      <States data={data} />
      {data.manifest?.applicable.includes("k1_allocation") ? <GuidanceBlock k="tax.k1_allocation.what" testId="tax-k1-what" /> : null}
      {data.fiscalYears.length === 0 ? <p className="text-sm" data-testid="tax-no-year"><P k="tax.export.fiscal_year_missing" /></p> : <div>
        <Label htmlFor="tax-year"><P k="tax.ui.fiscal_year" /></Label>
        <select id="tax-year" data-testid="tax-year" className="rounded border p-2 text-sm" value={fiscalYear ?? ""} onChange={(e) => setYear(Number(e.target.value))}>
          {data.fiscalYears.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>}
      {canWrite && fiscalYear !== null ? <Produce base={base} data={data} fiscalYear={fiscalYear} refresh={refresh} /> : null}
      {fiscalYear !== null ? <ExportList base={base} data={data} fiscalYear={fiscalYear} canWrite={canWrite} refresh={refresh} /> : null}
      {/* W3-04 (G2): slip data section, mounted by the lead at integration (G1's TaxPanel, G2's section) */}
      <TaxSlipSection spvId={props.spvId} canWrite={canWrite} can={props.can} fiscalYear={fiscalYear} />
    </> : null}
  </section>;
}

function States({ data }: { data: TaxView }) {
  return <div className="space-y-1 text-sm" data-testid="tax-states">
    {data.manifest
      ? <p data-testid="tax-manifest-state"><P k="tax.ui.manifest_state" vars={{ version: data.manifest.version }} /> <P k={`tax.ui.state.${data.manifest.status}`} /></p>
      : <p data-testid="tax-manifest-state"><P k="tax.package.manifest_missing" /></p>}
    {data.manifest?.status === "draft" ? <p><P k="tax.package.manifest_not_approved" /></p> : null}
    {data.mapping
      ? <p data-testid="tax-mapping-state"><P k="tax.ui.mapping_state" vars={{ key: data.mapping.mappingVersionKey }} /> <P k={`tax.ui.state.${data.mapping.mappingState}`} /></p>
      : <p data-testid="tax-mapping-state"><P k="tax.ui.mapping_none" /></p>}
    {data.mapping?.mappingState === "draft" ? <p><P k="tax.gifi.not_approved" /></p> : null}
  </div>;
}

function Produce({ base, data, fiscalYear, refresh }: { base: string; data: TaxView; fiscalYear: number; refresh: () => Promise<void> }) {
  const kinds = data.kinds.filter((k) => data.manifest?.applicable.includes(k));
  const produce = useMutation({
    mutationFn: async (kind: string) => (await apiRequest("POST", `${base}/tax-exports`, { kind, fiscalYear })).json(),
    onSuccess: refresh,
  });
  return <div className="space-y-2" data-testid="tax-produce">
    <h3 className="text-base font-semibold"><P k="tax.ui.produce_heading" /></h3>
    <div className="flex flex-wrap gap-2">{kinds.map((k) => <Button key={k} type="button" size="sm" data-testid={`tax-produce-${k}`} disabled={produce.isPending} onClick={() => produce.mutate(k)}>
      <P k={`tax.ui.produce.${k}`} /></Button>)}</div>
    <TaxRefusal error={produce.error} />
  </div>;
}

/* Release 26.98.0: whether the last read of the tax outputs succeeded. After a read that fails, the list of an
   earlier read stays on the screen beside the failure line; the spreadsheet buttons and their note are then not
   offered. This reads the state of the request TaxBody makes (the same key) and never issues a request of its own. */
function useTaxOutputsRead(base: string): boolean {
  const view = useQuery({ queryKey: [base, "tax-exports"], enabled: false, queryFn: async () => readView(await (await apiRequest("GET", `${base}/tax-exports`)).json()) });
  return !view.isError;
}

function ExportList({ base, data, fiscalYear, canWrite, refresh }: { base: string; data: TaxView; fiscalYear: number; canWrite: boolean; refresh: () => Promise<void> }) {
  const rows = data.exports.filter((e) => e.fiscalYear === fiscalYear).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const sheetsOffered = useTaxOutputsRead(base);
  return <section className="space-y-3" data-testid="tax-exports">
    <h3 className="text-base font-semibold"><P k="tax.ui.exports_heading" /></h3>
    {rows.length === 0 ? <p className="text-sm"><P k="tax.ui.none" /></p> : null}
    {sheetsOffered && rows.some((row) => row.kind === "ledger_statement" || row.kind === "k1_allocation") ? <SpvSpreadsheetNote kind="stored" testid="tax-sheet-note" /> : null}
    <ul className="space-y-3">{rows.map((row) => <ExportItem key={row.id} base={base} row={row} data={data} canWrite={canWrite} refresh={refresh} />)}</ul>
  </section>;
}

function ExportItem({ base, row, data, canWrite, refresh }: { base: string; row: ExportRow; data: TaxView; canWrite: boolean; refresh: () => Promise<void> }) {
  const frozenDraft = row.mappingState === "draft" || row.manifestState === "draft";
  const reviewedPeer = data.exports.find((e) => e.id !== row.id && e.status === "reviewed" && e.kind === row.kind && e.fiscalYear === row.fiscalYear && e.currency === row.currency) ?? null;
  const acks = data.acknowledgements.filter((a) => a.taxExportId === row.id);
  const nameOf = (officerId: string) => data.directors.find((d) => d.officerId === officerId)?.personName ?? officerId;
  const sheetsOffered = useTaxOutputsRead(base);
  return <li className="min-w-0 space-y-2 rounded border p-3 text-sm" data-testid={`tax-export-${row.id}`}>
    <p className="font-medium"><P k={`tax.ui.kind.${row.kind}`} /> <span className="font-mono">{row.createdAt.slice(0, 10)}</span> <P k={`tax.ui.status.${row.status}`} /></p>
    <p><P k="tax.export.preparer" /> <P k={`tax.ui.preparer_mode.${row.preparerMode}`} />{row.preparerFirm ? <> <span className="font-medium">{row.preparerFirm}</span></> : null}</p>
    <p className="break-all font-mono text-xs">{row.fileSha256}</p>
    {row.status === "draft" ? <p data-testid={`tax-not-reviewed-${row.id}`}><P k="tax.export.not_reviewed" /></p> : null}
    {row.status === "reviewed" ? <p data-testid={`tax-reviewed-${row.id}`}><P k="tax.ui.reviewed_by" vars={{ reference: row.cpaReference ?? "", name: row.reviewerName ?? "", date: row.reviewedAt ?? "" }} /></p> : null}
    {row.status === "superseded" ? <p data-testid={`tax-superseded-${row.id}`}><P k="tax.export.superseded" /></p> : null}
    {row.status === "draft" && frozenDraft ? <p data-testid={`tax-regenerate-${row.id}`}><P k="tax.export.regenerate_to_review" /></p> : null}
    <a className="underline" data-testid={`tax-download-${row.id}`} href={`${base}/tax-exports/${encodeURIComponent(row.id)}/download`} download><P k="tax.ui.download" /></a>
    {sheetsOffered && (row.kind === "ledger_statement" || row.kind === "k1_allocation")
      ? <SpvSpreadsheetDownload url={`${base}/tax-exports/${encodeURIComponent(row.id)}/download.csv`} filename={`${row.kind}_${row.fiscalYear}_${row.id}.csv`} testid={`tax-sheet-${row.id}`} />
      : null}
    {row.kind === "k1_allocation" ? <K1AllocationLines base={base} row={row} /> : null}
    {canWrite && row.status === "draft" && !frozenDraft ? <ReviewForm base={base} row={row} reviewedPeer={reviewedPeer} refresh={refresh} /> : null}
    {row.kind === "t183corp_data" ? <div className="space-y-1" data-testid={`tax-acks-${row.id}`}>
      {acks.length === 0 ? <p><P k="tax.t183.unsigned" /></p> : null}
      <ul>{acks.map((a) => <li key={a.id} data-testid={`tax-ack-${a.id}`}>
        <P k={a.kind === "director" ? "tax.ui.acknowledged" : "tax.t183.acknowledged_on_behalf"} vars={{ name: nameOf(a.officerId), date: a.acknowledgedAt.slice(0, 10), evidence: a.evidenceRef ?? "" }} />
      </li>)}</ul>
      {row.status !== "superseded" ? <Acknowledge base={base} row={row} data={data} canWrite={canWrite} refresh={refresh} /> : null}
    </div> : null}
  </li>;
}

interface K1RefusalLine { investorId: string | null; investorEntityId: string | null; distributionId: string | null; code: string; guidanceKey: string }

/**
 * W4 G4 (LD-W4-04): the K-1 allocation export's named refusal lines, read from the stored file, and the draft notice
 * until a CPA reference is recorded. A line names the holder or distribution it concerns; its sentence is the guidance
 * record the export names.
 */
function K1AllocationLines({ base, row }: { base: string; row: ExportRow }) {
  const file = useQuery({
    queryKey: [base, "tax-export-file", row.id],
    queryFn: async () => {
      const rec = expectRecord(await (await apiRequest("GET", `${base}/tax-exports/${encodeURIComponent(row.id)}/download`)).json(), "K-1 allocation");
      return expectArray(rec.refusalLines, "K-1 refusal lines").map((raw) => {
        const r = expectRecord(raw, "K-1 refusal line");
        return { investorId: fieldStringOrNull(r, "investorId", "holder"), investorEntityId: fieldStringOrNull(r, "investorEntityId", "entity"),
          distributionId: fieldStringOrNull(r, "distributionId", "distribution"), code: fieldString(r, "code", "refusal code"),
          guidanceKey: fieldString(r, "guidanceKey", "refusal guidance") } as K1RefusalLine;
      });
    },
  });
  return <div className="space-y-1" data-testid={`tax-k1-${row.id}`}>
    {row.status === "draft" ? <p data-testid={`tax-k1-not-reviewed-${row.id}`}><P k="tax.k1_allocation.not_reviewed" /></p> : null}
    {file.isError ? <TaxRefusal error={file.error} /> : null}
    {file.data?.length ? <ul className="space-y-1" data-testid={`tax-k1-refusals-${row.id}`}>{file.data.map((line, i) => <li key={i} data-testid={`tax-k1-refusal-${line.code}`}>
      <P k={line.guidanceKey} /> <span className="break-all font-mono text-xs">{[line.investorId, line.investorEntityId, line.distributionId].filter(Boolean).join(" ")}</span>
    </li>)}</ul> : null}
  </div>;
}

function ReviewForm({ base, row, reviewedPeer, refresh }: { base: string; row: ExportRow; reviewedPeer: ExportRow | null; refresh: () => Promise<void> }) {
  const [cpaReference, setCpa] = useState("");
  const [reviewerName, setReviewer] = useState("");
  const [reviewedAt, setDate] = useState("");
  const [reviewNote, setNote] = useState("");
  const [supersedeReason, setReason] = useState("");
  const review = useMutation({
    mutationFn: async () => (await apiRequest("POST", `${base}/tax-exports/${encodeURIComponent(row.id)}/record-review`, {
      cpaReference, reviewerName, reviewedAt, reviewNote, ...(reviewedPeer ? { supersedesId: reviewedPeer.id, supersedeReason } : {}),
    })).json(),
    onSuccess: refresh,
  });
  const id = (f: string) => `tax-${f}-${row.id}`;
  return <form className="grid gap-2 sm:grid-cols-2" data-testid={`tax-review-form-${row.id}`} onSubmit={(e) => { e.preventDefault(); review.mutate(); }}>
    <div><Label htmlFor={id("cpa")}><P k="tax.ui.cpa_reference" /></Label><Input id={id("cpa")} value={cpaReference} onChange={(e) => setCpa(e.target.value)} /></div>
    <div><Label htmlFor={id("reviewer")}><P k="tax.ui.reviewer_name" /></Label><Input id={id("reviewer")} value={reviewerName} onChange={(e) => setReviewer(e.target.value)} /></div>
    <div><Label htmlFor={id("date")}><P k="tax.ui.reviewed_at" /></Label><Input id={id("date")} type="date" value={reviewedAt} onChange={(e) => setDate(e.target.value)} /></div>
    <div><Label htmlFor={id("note")}><P k="tax.ui.review_note" /></Label><Input id={id("note")} value={reviewNote} onChange={(e) => setNote(e.target.value)} /></div>
    {reviewedPeer ? <div className="sm:col-span-2"><p><P k="tax.ui.supersedes" vars={{ id: reviewedPeer.id }} /></p>
      <Label htmlFor={id("supersede")}><P k="tax.ui.supersede_reason" /></Label><Input id={id("supersede")} value={supersedeReason} onChange={(e) => setReason(e.target.value)} /></div> : null}
    <div className="sm:col-span-2"><Button type="submit" size="sm" data-testid={`tax-review-${row.id}`} disabled={review.isPending}><P k="tax.ui.record_review" /></Button></div>
    <div className="sm:col-span-2"><TaxRefusal error={review.error} /></div>
  </form>;
}

function Acknowledge({ base, row, data, canWrite, refresh }: { base: string; row: ExportRow; data: TaxView; canWrite: boolean; refresh: () => Promise<void> }) {
  const [officerId, setOfficer] = useState(data.directors[0]?.officerId ?? "");
  const [evidenceRef, setEvidence] = useState("");
  const own = useMutation({
    mutationFn: async () => (await apiRequest("POST", `${base}/tax-exports/${encodeURIComponent(row.id)}/acknowledge`, {})).json(),
    onSuccess: refresh,
  });
  const onBehalf = useMutation({
    mutationFn: async () => (await apiRequest("POST", `${base}/tax-exports/${encodeURIComponent(row.id)}/acknowledge-on-behalf`, { officerId, evidenceRef })).json(),
    onSuccess: async () => { setEvidence(""); await refresh(); },
  });
  return <div className="space-y-2">
    {data.viewerDirectorOfficerId ? <div><p><P k="tax.t183.acknowledgement" /></p>
      <Button type="button" size="sm" data-testid={`tax-acknowledge-${row.id}`} disabled={own.isPending} onClick={() => own.mutate()}><P k="tax.ui.acknowledge" /></Button>
      <TaxRefusal error={own.error} /></div> : null}
    {canWrite && data.directors.length ? <form className="flex flex-wrap items-end gap-2" data-testid={`tax-on-behalf-${row.id}`} onSubmit={(e) => { e.preventDefault(); onBehalf.mutate(); }}>
      <div><Label htmlFor={`tax-officer-${row.id}`}><P k="tax.ui.director" /></Label>
        <select id={`tax-officer-${row.id}`} className="rounded border p-1" value={officerId} onChange={(e) => setOfficer(e.target.value)}>
          {data.directors.map((d) => <option key={d.officerId} value={d.officerId}>{d.personName}</option>)}
        </select></div>
      <div><Label htmlFor={`tax-evidence-${row.id}`}><P k="tax.ui.evidence_ref" /></Label>
        <Input id={`tax-evidence-${row.id}`} value={evidenceRef} onChange={(e) => setEvidence(e.target.value)} /></div>
      <Button type="submit" size="sm" variant="outline" data-testid={`tax-record-on-behalf-${row.id}`} disabled={onBehalf.isPending}><P k="tax.ui.record_on_behalf" /></Button>
      <TaxRefusal error={onBehalf.error} />
    </form> : null}
  </div>;
}

