/**
 * MSPV Wave 3 · W3-01 (G1) · the Ledger panel of the Administration tab: statement coverage and import, the lines of
 * each import with the decisions an administrator records on them, the reconciliation summary for a period, and the
 * funds receipts register with paid-in capital, the legacy cutover and reversals.
 *
 * Every figure comes from the server. Every sentence and label is a guidance record. A refusal shows the sentence of
 * the guidance key the server returned with it; nothing is recorded on the screen before the server accepts it.
 */
import { useState, type ReactElement } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import { decimalStringToMinor } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { panelCan, type AdminPanelProps } from "./adminPanelSlots";
import { GuidanceBlock, money } from "./managedApi";
import ReadUnavailable from "./ReadUnavailable";
import { SpvSpreadsheetDownload } from "../SpvSpreadsheetDownload";
import { expectArray, expectRecord, fieldBoolean, fieldNumber, fieldOneOf, fieldString, fieldStringArray, fieldStringOrNull, ReadShapeError } from "./readShape";

function P({ k, vars }: { k: string; vars?: Record<string, string | number> }) { return <GuidanceText k={k} audience="partner" vars={vars} />; }
/** Option labels, which must be plain text: the body of each guidance record. */
function useLabels(keys: readonly string[]): (k: string) => string {
  const g = useGuidance(keys, { audience: "partner" });
  return (k) => guidanceBody(g, k);
}

/** The sentence of the guidance key the server sent with a refusal. */
function LedgerRefusal({ error }: { error: unknown }): ReactElement | null {
  if (!error) return null;
  const payload = error instanceof ApiError ? (error.payload as { guidanceKey?: string } | null) : null;
  const key = payload?.guidanceKey ?? (error instanceof AmountInputError ? "ledger.ui.amount_invalid" : "ledger.ui.unavailable");
  return <p role="alert" className="text-sm text-destructive" data-testid="ledger-refusal"><P k={key} /></p>;
}
class AmountInputError extends Error {}
function minorOf(text: string, currency: string): number {
  try { return decimalStringToMinor(text, currency); } catch { throw new AmountInputError("amount"); }
}

interface CoverageAccount {
  bankDetailId: string; maskedDisplay: string; currency: string; status: string; periodEnd: string | null; importCount: number;
}
interface ImportRow { id: string; bankDetailId: string; format: string; status: string; periodStart: string | null; periodEnd: string | null; lineCount: number; importedAt: string }
interface MatchOption { kind: string; id: string; amountMinor: number; currency: string; date: string }
interface LineRow {
  id: string; postedAt: string; amountMinor: number; currency: string; description: string; matchStatus: string; matchedKind: string | null;
  matchedId: string | null; counterpartKind: string | null; duplicateState: string; holdReason: string | null; options: MatchOption[];
}
interface Receipt { id: string; investorId: string; investorEntityId: string | null; amountMinor: number; currency: string; valueDate: string; sourceKind: string; sourceRef: string; kind: string; reversesId: string | null }
interface PaidIn { subjectKey: string; investorId: string; investorEntityId: string | null; amountMinor: number; currency: string | null; source: string; dated: boolean }
interface Subject { investorId: string; investorEntityId: string | null; displayName: string | null; currency: string | null }
interface ReceiptsView { asOf: string; receipts: Receipt[]; paidIn: PaidIn[]; subjects: Subject[] }
interface SummaryFigure { lineCount: number; creditsMinor: string; debitsMinor: string; netMinor: string; sourceRefs: string[] }
interface SummaryLine { ref: string; id: string; importId: string; postedAt: string; description: string; amountMinor: string; group: string }
interface CurrencySummary { currency: string; groups: Record<string, SummaryFigure>; total: SummaryFigure; lines: SummaryLine[] }

const COUNTERPART_KINDS = ["expense", "investment_purchase", "fee_paid", "tax", "other"] as const;
const SUMMARY_GROUPS = ["matched", "classified", "flagged", "ignored", "unmatched"] as const;
const FORMATS = ["csv", "ofx", "pdf_evidence"] as const;
const MATCH_KINDS = ["funds_receipt", "fee_settlement", "distribution", "disbursement", "cashflow"] as const;
const CUTOVER_KINDS = ["dated_receipts", "legacy_wrong"] as const;

function readImports(body: unknown): { imports: ImportRow[]; coverage: CoverageAccount[] } {
  const rec = expectRecord(body, "bank statements");
  const imports = expectArray(rec.imports, "bank statement imports").map((raw) => {
    const r = expectRecord(raw, "bank statement import");
    return { id: fieldString(r, "id", "import id"), bankDetailId: fieldString(r, "bankDetailId", "import account"), format: fieldString(r, "format", "import format"),
      status: fieldString(r, "status", "import status"), periodStart: fieldStringOrNull(r, "periodStart", "import period"), periodEnd: fieldStringOrNull(r, "periodEnd", "import period"),
      lineCount: fieldNumber(r, "lineCount", "import line count"), importedAt: fieldString(r, "importedAt", "import time") };
  });
  const coverage = expectArray(rec.coverage, "statement coverage").map((raw) => {
    const r = expectRecord(raw, "statement coverage account");
    return { bankDetailId: fieldString(r, "bankDetailId", "coverage account"), maskedDisplay: fieldString(r, "maskedDisplay", "coverage account"),
      currency: fieldString(r, "currency", "coverage currency"), status: fieldString(r, "status", "coverage status"),
      periodEnd: fieldStringOrNull(r, "periodEnd", "coverage period"), importCount: expectArray(r.imports, "coverage imports").length };
  });
  return { imports, coverage };
}

function readLines(body: unknown): LineRow[] {
  return expectArray(expectRecord(body, "statement lines").lines, "statement lines").map((raw) => {
    const r = expectRecord(raw, "statement line");
    const hold = r.hold == null ? null : expectRecord(r.hold, "statement line hold");
    return { id: fieldString(r, "id", "line id"), postedAt: fieldString(r, "postedAt", "line date"), amountMinor: fieldNumber(r, "amountMinor", "line amount"),
      currency: fieldString(r, "currency", "line currency"), description: fieldString(r, "description", "line description"), matchStatus: fieldString(r, "matchStatus", "line status"),
      matchedKind: fieldStringOrNull(r, "matchedKind", "line match"), matchedId: fieldStringOrNull(r, "matchedId", "line match"),
      counterpartKind: fieldStringOrNull(r, "counterpartKind", "line class"), duplicateState: fieldString(r, "duplicateState", "line duplicate state"),
      holdReason: hold ? fieldString(hold, "reason", "line hold reason") : null,
      options: expectArray(r.options, "line match options").map((o) => {
        const c = expectRecord(o, "line match option");
        return { kind: fieldString(c, "kind", "option kind"), id: fieldString(c, "id", "option id"), amountMinor: fieldNumber(c, "amountMinor", "option amount"),
          currency: fieldString(c, "currency", "option currency"), date: fieldString(c, "date", "option date") };
      }) };
  });
}

function readReceipts(body: unknown): ReceiptsView {
  const rec = expectRecord(body, "funds receipts");
  return {
    asOf: fieldString(rec, "asOf", "receipts date"),
    receipts: expectArray(rec.receipts, "receipts").map((raw) => {
      const r = expectRecord(raw, "receipt");
      return { id: fieldString(r, "id", "receipt id"), investorId: fieldString(r, "investorId", "receipt investor"), investorEntityId: fieldStringOrNull(r, "investorEntityId", "receipt entity"),
        amountMinor: fieldNumber(r, "amountMinor", "receipt amount"), currency: fieldString(r, "currency", "receipt currency"), valueDate: fieldString(r, "valueDate", "receipt date"),
        sourceKind: fieldString(r, "sourceKind", "receipt source"), sourceRef: fieldString(r, "sourceRef", "receipt reference"), kind: fieldString(r, "kind", "receipt kind"),
        reversesId: fieldStringOrNull(r, "reversesId", "receipt reversal") };
    }),
    paidIn: expectArray(rec.paidIn, "paid-in capital").map((raw) => {
      const r = expectRecord(raw, "paid-in line");
      return { subjectKey: fieldString(r, "subjectKey", "paid-in subject"), investorId: fieldString(r, "investorId", "paid-in investor"),
        investorEntityId: fieldStringOrNull(r, "investorEntityId", "paid-in entity"), amountMinor: fieldNumber(r, "amountMinor", "paid-in amount"),
        currency: fieldStringOrNull(r, "currency", "paid-in currency"), source: fieldString(r, "source", "paid-in source"), dated: r.dated === true };
    }),
    subjects: expectArray(rec.subjects, "committed subjects").map((raw) => {
      const r = expectRecord(raw, "committed subject");
      return { investorId: fieldString(r, "investorId", "subject investor"), investorEntityId: fieldStringOrNull(r, "investorEntityId", "subject entity"),
        displayName: fieldStringOrNull(r, "displayName", "subject name"), currency: fieldStringOrNull(r, "currency", "subject currency") };
    }),
  };
}

const subjectValue = (s: { investorId: string; investorEntityId: string | null }) => `${s.investorId}|${s.investorEntityId ?? ""}`;
const subjectOf = (value: string) => { const [investorId, entity] = value.split("|"); return { investorId: investorId ?? "", investorEntityId: entity || null }; };
const subjectLabel = (subjects: Subject[], investorId: string, entityId: string | null) =>
  subjects.find((s) => s.investorId === investorId && s.investorEntityId === entityId)?.displayName ?? investorId;

export default function LedgerPanel(props: AdminPanelProps) { return <LedgerBody key={props.spvId} {...props} />; }

function LedgerBody(props: AdminPanelProps) {
  const base = `/api/partner/me/spv/${encodeURIComponent(props.spvId)}`;
  const canWrite = panelCan(props, "ledger_reconcile");
  const qc = useQueryClient();
  const statements = useQuery({ queryKey: [base, "bank-statements"], queryFn: async () => readImports(await (await apiRequest("GET", `${base}/bank-statements`)).json()) });
  const receipts = useQuery({ queryKey: [base, "funds-receipts"], queryFn: async () => readReceipts(await (await apiRequest("GET", `${base}/funds-receipts`)).json()) });
  const refresh = async () => {
    await Promise.all(["bank-statements", "funds-receipts", "statement-lines", "reconciliation-summary", "bank-feed"].map((key) => qc.invalidateQueries({ queryKey: [base, key] })));
    props.onChanged?.();
  };
  /* The statement whose lines are shown and the line a summary figure pointed at (fix round 3, review C4): a figure's
     "open" action opens that statement and marks the line, so the reader lands on the row behind the figure. */
  const [opened, setOpened] = useState<{ importId: string | null; lineId: string | null }>({ importId: null, lineId: null });
  return <section className="min-w-0 space-y-6" data-testid="ledger-panel">
    <h2 className="text-lg font-semibold"><P k="ledger.ui.heading" /></h2>
    <GuidanceBlock k="ledger.import.what" />
    {statements.isPending ? <p role="status"><P k="ledger.ui.loading" /></p> : null}
    {statements.isError ? <ReadUnavailable error={statements.error} onRetry={() => void statements.refetch()} testId="ledger-statements-unavailable" /> : null}
    {statements.data ? <StatementsSection base={base} canWrite={canWrite} data={statements.data} subjects={receipts.data?.subjects ?? []} refresh={refresh} opened={opened} setOpened={setOpened} /> : null}
    <FeedSection base={base} canWrite={canWrite} refresh={refresh} />
    <SummarySection base={base} spvId={props.spvId} onOpenLine={(importId, lineId) => setOpened({ importId, lineId })} />
    {receipts.isPending ? <p role="status"><P k="ledger.ui.loading" /></p> : null}
    {receipts.isError ? <ReadUnavailable error={receipts.error} onRetry={() => void receipts.refetch()} testId="ledger-receipts-unavailable" /> : null}
    {receipts.data ? <ReceiptsSection base={base} canWrite={canWrite} data={receipts.data} refresh={refresh} /> : null}
  </section>;
}

/* W4 G1 feed region. Figures are read from stored lines and the last committed cursor. */
interface FeedFigure { value: number; sourceRefs: string[] }
interface FeedConnection {
  id: string; adapterKey: string; accountMasked: string; currency: string; status: "active" | "revoked" | "expired";
  consentExpiresAt: string; consentExpired: boolean; sourceRefs: string[]; lastSyncAt: string | null; lastSyncSourceRefs: string[];
  linesImported: FeedFigure; skippedKnownIds: FeedFigure | null; flaggedDuplicates: FeedFigure; changedKnownIds: string[];
}
function readFeed(raw: unknown): { adapterKeys: string[]; connections: FeedConnection[] } {
  const body = expectRecord(raw, "bank feed");
  const figure = (value: unknown): FeedFigure => {
    const row = expectRecord(value, "bank feed figure");
    const count = fieldNumber(row, "value", "bank feed figure");
    const sourceRefs = fieldStringArray(row, "sourceRefs", "bank feed figure sources");
    if (!Number.isSafeInteger(count) || count < 0 || sourceRefs.length === 0) throw new ReadShapeError("bank feed figure");
    return { value: count, sourceRefs };
  };
  return {
    adapterKeys: expectArray(body.adapters, "bank feed adapters").map((value) => fieldString(expectRecord(value, "bank feed adapter"), "key", "bank feed adapter")),
    connections: expectArray(body.connections, "bank feed connections").map((value) => {
      const row = expectRecord(value, "bank feed connection");
      const sourceRefs = fieldStringArray(row, "sourceRefs", "bank feed connection sources");
      const lastSyncAt = fieldStringOrNull(row, "lastSyncAt", "bank feed last sync");
      const lastSyncSourceRefs = fieldStringArray(row, "lastSyncSourceRefs", "bank feed last sync sources");
      const changedKnownIds = fieldStringArray(row, "changedKnownIds", "bank feed changed identifiers");
      const skippedKnownIds = row.skippedKnownIds === null ? null : figure(row.skippedKnownIds);
      if (sourceRefs.length === 0 || (lastSyncAt !== null && (lastSyncSourceRefs.length === 0 || skippedKnownIds === null))
        || (lastSyncAt === null && (skippedKnownIds !== null || changedKnownIds.length > 0))) throw new ReadShapeError("bank feed sources");
      return {
        id: fieldString(row, "id", "bank feed connection"), adapterKey: fieldString(row, "adapterKey", "bank feed adapter"),
        accountMasked: fieldString(row, "accountMasked", "bank feed account"), currency: fieldString(row, "currency", "bank feed currency"),
        status: fieldOneOf(row, "status", ["active", "revoked", "expired"] as const, "bank feed status"),
        consentExpiresAt: fieldString(row, "consentExpiresAt", "bank feed consent expiry"), consentExpired: fieldBoolean(row, "consentExpired", "bank feed consent state"),
        sourceRefs, lastSyncAt, lastSyncSourceRefs, linesImported: figure(row.linesImported), flaggedDuplicates: figure(row.flaggedDuplicates),
        skippedKnownIds, changedKnownIds,
      };
    }),
  };
}

function FeedSources({ refs }: { refs: string[] }) {
  return <details className="text-xs">
    <summary className="cursor-pointer"><P k="bank_feed.ui.sources" /></summary>
    <ul className="space-y-1">{refs.map((ref) => <li key={ref} className="break-all"><code>{ref}</code></li>)}</ul>
  </details>;
}

function FeedSection({ base, canWrite, refresh }: { base: string; canWrite: boolean; refresh: () => Promise<void> }) {
  const feed = useQuery({ queryKey: [base, "bank-feed"], queryFn: async () => readFeed(await (await apiRequest("GET", `${base}/bank-feed`)).json()) });
  return <section className="min-w-0 space-y-3" data-testid="ledger-feed">
    <h3 className="text-base font-semibold"><P k="bank_feed.ui.heading" /></h3>
    <GuidanceBlock k="bank_feed.what" />
    {feed.isPending ? <p role="status"><P k="ledger.ui.loading" /></p> : null}
    {feed.isError ? <ReadUnavailable error={feed.error} onRetry={() => void feed.refetch()} testId="ledger-feed-unavailable" /> : null}
    {feed.data && !feed.isError ? <>
      {feed.data.adapterKeys.length === 0 ? <GuidanceBlock k="bank_feed.no_vendor" /> : null}
      {feed.data.connections.length === 0 ? <p className="text-sm"><P k="bank_feed.ui.no_connections" /></p> : null}
      <ul className="space-y-3">{feed.data.connections.map((connection) => <FeedConnectionItem key={connection.id}
        base={base} connection={connection} adapterAvailable={feed.data.adapterKeys.includes(connection.adapterKey)} canWrite={canWrite} refresh={refresh} />)}</ul>
    </> : null}
  </section>;
}

function FeedConnectionItem({ base, connection, adapterAvailable, canWrite, refresh }: {
  base: string; connection: FeedConnection; adapterAvailable: boolean; canWrite: boolean; refresh: () => Promise<void>;
}) {
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const action = useMutation({
    mutationFn: async (name: "sync" | "revoke") => (await apiRequest("POST", `${base}/bank-feed/connections/${encodeURIComponent(connection.id)}/${name}`, {})).json(),
    onSuccess: async () => { setConfirmRevoke(false); await refresh(); },
  });
  const active = connection.status === "active" && !connection.consentExpired;
  const state = connection.status === "revoked" ? "revoked" : connection.consentExpired ? "expired" : connection.status;
  const figures = [
    ["lines_imported", connection.linesImported], ["skipped_known_ids", connection.skippedKnownIds], ["flagged_duplicates", connection.flaggedDuplicates],
  ] as const;
  return <li className="min-w-0 space-y-3 rounded border p-3 text-sm" data-testid={`ledger-feed-${connection.id}`}>
    <h4 className="break-words font-medium">{connection.accountMasked} {connection.currency}</h4>
    <div data-source-refs={connection.sourceRefs.join(" ")}>
      <p><P k={`bank_feed.ui.status.${state}`} /></p>
      <p><P k="bank_feed.ui.consent_expiry" />{" "}<time dateTime={connection.consentExpiresAt}>{connection.consentExpiresAt}</time></p>
      <FeedSources refs={connection.sourceRefs} />
    </div>
    {state === "expired" ? <p><P k="bank_feed.consent_expired" /></p> : null}
    <dl className="grid gap-3 sm:grid-cols-2">
      <div data-testid={`feed-last-sync-${connection.id}`} data-source-refs={(connection.lastSyncAt ? connection.lastSyncSourceRefs : connection.sourceRefs).join(" ")}>
        <dt className="font-medium"><P k="bank_feed.ui.last_sync" /></dt>
        <dd>{connection.lastSyncAt ? <time dateTime={connection.lastSyncAt}>{connection.lastSyncAt}</time> : <P k="bank_feed.ui.not_synced" />}
          <FeedSources refs={connection.lastSyncAt ? connection.lastSyncSourceRefs : connection.sourceRefs} /></dd>
      </div>
      {figures.map(([key, figure]) => <div key={key} data-testid={`feed-${key}-${connection.id}`} data-source-refs={(figure?.sourceRefs ?? connection.sourceRefs).join(" ")}>
        <dt className="font-medium"><P k={`bank_feed.ui.${key}`} /></dt>
        <dd><span className="tabular-nums">{figure ? figure.value : <P k="bank_feed.ui.not_synced" />}</span>
          <FeedSources refs={figure?.sourceRefs ?? connection.sourceRefs} /></dd>
      </div>)}
    </dl>
    <GuidanceBlock k="bank_feed.skipped_known_ids" />
    {connection.changedKnownIds.length ? <div data-testid={`feed-changed-${connection.id}`} data-source-refs={connection.lastSyncSourceRefs.join(" ")}>
      <p className="font-medium"><P k="bank_feed.ui.changed_known_ids" /></p>
      <ul>{connection.changedKnownIds.map((id) => <li key={id} className="break-all"><code>{id}</code></li>)}</ul>
      <FeedSources refs={connection.lastSyncSourceRefs} />
    </div> : null}
    {canWrite && active ? <div className="flex flex-wrap items-center gap-2">
      {adapterAvailable ? <Button type="button" size="sm" disabled={action.isPending} data-testid={`feed-sync-${connection.id}`}
        onClick={() => action.mutate("sync")}><P k="bank_feed.ui.sync" /></Button> : null}
      <Button type="button" size="sm" variant="outline" disabled={action.isPending} data-testid={`feed-revoke-${connection.id}`}
        onClick={() => setConfirmRevoke(true)}><P k="bank_feed.ui.revoke" /></Button>
      {confirmRevoke ? <div className="w-full space-y-2" data-testid={`feed-revoke-confirmation-${connection.id}`}>
        <p><P k="bank_feed.ui.revoke_confirmation" /></p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={action.isPending} data-testid={`feed-confirm-revoke-${connection.id}`} onClick={() => action.mutate("revoke")}><P k="bank_feed.ui.confirm_revoke" /></Button>
          <Button type="button" size="sm" variant="outline" disabled={action.isPending} onClick={() => setConfirmRevoke(false)}><P k="bank_feed.ui.cancel" /></Button>
        </div>
      </div> : null}
    </div> : null}
    <LedgerRefusal error={action.error} />
  </li>;
}
/* End W4 G1 feed region. */

function StatementsSection({ base, canWrite, data, subjects, refresh, opened, setOpened }: {
  base: string; canWrite: boolean; data: { imports: ImportRow[]; coverage: CoverageAccount[] }; subjects: Subject[]; refresh: () => Promise<void>;
  opened: { importId: string | null; lineId: string | null }; setOpened: (next: { importId: string | null; lineId: string | null }) => void;
}) {
  const active = data.coverage.filter((a) => a.status === "active");
  const [account, setAccount] = useState(active[0]?.bankDetailId ?? "");
  const [format, setFormat] = useState<string>("csv");
  const [file, setFile] = useState<File | null>(null);
  const open = opened.importId, setOpen = (id: string | null) => setOpened({ importId: id, lineId: null });
  const label = useLabels(FORMATS.map((f) => `ledger.ui.format.${f}`));
  const upload = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      if (file) form.append("file", file);
      form.append("bankDetailId", account);
      form.append("format", format);
      return (await apiRequest("POST", `${base}/bank-statements`, form)).json();
    },
    onSuccess: async () => { setFile(null); await refresh(); },
  });
  return <section className="space-y-3" data-testid="ledger-statements">
    <h3 className="text-base font-semibold"><P k="ledger.ui.coverage_heading" /></h3>
    {data.coverage.length === 0 ? <p className="text-sm"><P k="ledger.import.account_required" /></p> : null}
    <ul className="space-y-1 text-sm">{data.coverage.map((a) => <li key={a.bankDetailId} data-testid={`ledger-coverage-${a.bankDetailId}`}>
      <span className="font-medium">{a.maskedDisplay}</span> {a.currency} <P k={`ledger.ui.account_status.${a.status}`} />{" "}
      {a.periodEnd ? <P k="ledger.ui.covered_to" vars={{ date: a.periodEnd }} /> : <P k="ledger.ui.no_import" />}
    </li>)}</ul>
    {canWrite && active.length ? <form className="grid gap-3 sm:grid-cols-4" data-testid="ledger-upload-form" onSubmit={(e) => { e.preventDefault(); upload.mutate(); }}>
      <div><Label htmlFor="ledger-account"><P k="ledger.ui.account" /></Label>
        <select id="ledger-account" data-testid="ledger-account" className="w-full rounded border p-2 text-sm" value={account} onChange={(e) => setAccount(e.target.value)}>
          {active.map((a) => <option key={a.bankDetailId} value={a.bankDetailId}>{a.maskedDisplay} {a.currency}</option>)}
        </select></div>
      <div><Label htmlFor="ledger-format"><P k="ledger.ui.format" /></Label>
        <select id="ledger-format" data-testid="ledger-format" className="w-full rounded border p-2 text-sm" value={format} onChange={(e) => setFormat(e.target.value)}>
          {FORMATS.map((f) => <option key={f} value={f}>{label(`ledger.ui.format.${f}`)}</option>)}
        </select></div>
      <div><Label htmlFor="ledger-file"><P k="ledger.ui.file" /></Label>
        <Input id="ledger-file" data-testid="ledger-file" type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
      <div className="flex items-end"><Button type="submit" disabled={!file || upload.isPending}><P k="ledger.ui.upload" /></Button></div>
      {format === "pdf_evidence" ? <p className="text-sm sm:col-span-4"><P k="ledger.import.pdf_evidence_only" /></p> : null}
    </form> : null}
    <LedgerRefusal error={upload.error} />
    <h3 className="text-base font-semibold"><P k="ledger.ui.imports_heading" /></h3>
    {data.imports.length === 0 ? <p className="text-sm"><P k="ledger.ui.none" /></p> : null}
    <ul className="space-y-3">{data.imports.map((i) => <li key={i.id} className="space-y-2 border-b pb-3" data-testid={`ledger-import-${i.id}`}>
      <p className="text-sm"><P k={`ledger.ui.format.${i.format}`} /> <P k={`ledger.ui.import_status.${i.status}`} />{" "}
        {i.periodStart && i.periodEnd ? <P k="ledger.ui.period" vars={{ start: i.periodStart, end: i.periodEnd }} /> : null}{" "}
        <P k="ledger.ui.line_count" vars={{ count: i.lineCount }} /></p>
      {i.lineCount > 0 ? <Button type="button" variant="outline" size="sm" data-testid={`ledger-show-${i.id}`} onClick={() => setOpen(open === i.id ? null : i.id)}>
        <P k={open === i.id ? "ledger.ui.hide_lines" : "ledger.ui.show_lines"} /></Button> : null}
      {open === i.id ? <ImportLines base={base} importId={i.id} canWrite={canWrite} subjects={subjects} refresh={refresh} highlightLineId={opened.lineId} /> : null}
    </li>)}</ul>
  </section>;
}

function ImportLines({ base, importId, canWrite, subjects, refresh, highlightLineId }: { base: string; importId: string; canWrite: boolean; subjects: Subject[]; refresh: () => Promise<void>; highlightLineId: string | null }) {
  const lines = useQuery({
    queryKey: [base, "statement-lines", importId],
    queryFn: async () => readLines(await (await apiRequest("GET", `${base}/bank-statements/${encodeURIComponent(importId)}/lines`)).json()),
  });
  if (lines.isPending) return <p role="status"><P k="ledger.ui.loading" /></p>;
  if (lines.isError) return <ReadUnavailable error={lines.error} onRetry={() => void lines.refetch()} testId="ledger-lines-unavailable" />;
  return <ul className="space-y-2" data-testid={`ledger-lines-${importId}`}>{lines.data.map((l) => <LineItem key={l.id} base={base} line={l} canWrite={canWrite} subjects={subjects} refresh={refresh} highlighted={l.id === highlightLineId} />)}</ul>;
}

function LineItem({ base, line, canWrite, subjects, refresh, highlighted = false }: { base: string; line: LineRow; canWrite: boolean; subjects: Subject[]; refresh: () => Promise<void>; highlighted?: boolean }) {
  const [reason, setReason] = useState("");
  const [option, setOption] = useState("");
  const [subject, setSubject] = useState(subjects[0] ? subjectValue(subjects[0]) : "");
  const [kind, setKind] = useState<string>(COUNTERPART_KINDS[0]);
  const label = useLabels([...COUNTERPART_KINDS.map((k) => `ledger.ui.counterpart.${k}`), ...MATCH_KINDS.map((k) => `ledger.ui.match_kind.${k}`)]);
  const act = useMutation({
    mutationFn: async ({ action, body }: { action: string; body: Record<string, unknown> }) =>
      (await apiRequest("POST", `${base}/bank-statements/lines/${encodeURIComponent(line.id)}/${action}`, { ...body, reason })).json(),
    onSuccess: async () => { setReason(""); await refresh(); },
  });
  const matched = line.matchStatus === "auto" || line.matchStatus === "manual";
  const open = !matched && line.matchStatus !== "ignored" && line.matchStatus !== "classified_no_counterpart";
  const chosen = line.options.find((o) => `${o.kind}|${o.id}` === option) ?? line.options[0];
  return <li className={`min-w-0 space-y-2 rounded border p-2 text-sm${highlighted ? " ring-2 ring-primary" : ""}`} data-testid={`ledger-line-${line.id}`} data-highlighted={highlighted ? "true" : undefined}
    ref={(el) => { if (highlighted && el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest" }); }}>
    <p><span className="font-mono">{line.postedAt}</span> {money(line.amountMinor, line.currency)} <span className="break-words">{line.description}</span></p>
    <p><P k={`ledger.ui.line_status.${line.matchStatus}`} />{line.counterpartKind ? <> <P k={`ledger.ui.counterpart.${line.counterpartKind}`} /></> : null}
      {matched && line.matchedKind ? <> <P k="ledger.ui.matched_to" vars={{ kind: label(`ledger.ui.match_kind.${line.matchedKind}`), id: line.matchedId ?? "" }} /></> : null}</p>
    {line.duplicateState === "possible_duplicate" ? <p data-testid={`ledger-duplicate-${line.id}`}><P k="ledger.line.possible_duplicate" /></p> : null}
    {line.holdReason === "two_candidates" ? <p><P k="ledger.match.two_candidates" /></p> : null}
    {line.holdReason === "match_window_not_configured" ? <p><P k="ledger.match.window_not_configured" /></p> : null}
    {canWrite ? <div className="space-y-2">
      <div><Label htmlFor={`reason-${line.id}`}><P k="ledger.ui.reason" /></Label>
        <Input id={`reason-${line.id}`} data-testid={`ledger-reason-${line.id}`} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
      <div className="flex flex-wrap gap-2">
        {open && line.options.length ? <>
          <Label htmlFor={`option-${line.id}`}><P k="ledger.ui.match_option" /></Label>
          <select id={`option-${line.id}`} data-testid={`ledger-option-${line.id}`} className="rounded border p-1" value={option} onChange={(e) => setOption(e.target.value)}>
            {line.options.map((o) => <option key={`${o.kind}|${o.id}`} value={`${o.kind}|${o.id}`}>{label(`ledger.ui.match_kind.${o.kind}`)} {o.date} {money(o.amountMinor, o.currency)}</option>)}
          </select>
          <Button type="button" size="sm" disabled={!reason.trim() || act.isPending} data-testid={`ledger-match-${line.id}`}
            onClick={() => chosen && act.mutate({ action: "match", body: { matchedKind: chosen.kind, matchedId: chosen.id } })}><P k="ledger.ui.match" /></Button>
        </> : null}
        {open && line.amountMinor > 0 && subjects.length ? <>
          <Label htmlFor={`subject-${line.id}`}><P k="ledger.ui.investor" /></Label>
          <select id={`subject-${line.id}`} data-testid={`ledger-subject-${line.id}`} className="rounded border p-1" value={subject} onChange={(e) => setSubject(e.target.value)}>
            {subjects.map((s) => <option key={subjectValue(s)} value={subjectValue(s)}>{s.displayName ?? s.investorId}</option>)}
          </select>
          <Button type="button" size="sm" variant="outline" disabled={!reason.trim() || act.isPending} data-testid={`ledger-create-receipt-${line.id}`}
            onClick={() => act.mutate({ action: "match", body: { createReceipt: subjectOf(subject) } })}><P k="ledger.ui.create_receipt" /></Button>
        </> : null}
        {open ? <>
          <Label htmlFor={`kind-${line.id}`}><P k="ledger.ui.class" /></Label>
          <select id={`kind-${line.id}`} data-testid={`ledger-kind-${line.id}`} className="rounded border p-1" value={kind} onChange={(e) => setKind(e.target.value)}>
            {COUNTERPART_KINDS.map((k) => <option key={k} value={k}>{label(`ledger.ui.counterpart.${k}`)}</option>)}
          </select>
          <Button type="button" size="sm" variant="outline" disabled={!reason.trim() || act.isPending} data-testid={`ledger-classify-${line.id}`}
            onClick={() => act.mutate({ action: "classify", body: { counterpartKind: kind } })}><P k="ledger.ui.classify" /></Button>
          <Button type="button" size="sm" variant="outline" disabled={!reason.trim() || act.isPending} data-testid={`ledger-ignore-${line.id}`}
            onClick={() => act.mutate({ action: "ignore", body: {} })}><P k="ledger.ui.ignore" /></Button>
        </> : null}
        {line.duplicateState === "possible_duplicate" ? <Button type="button" size="sm" variant="outline" disabled={!reason.trim() || act.isPending} data-testid={`ledger-distinct-${line.id}`}
          onClick={() => act.mutate({ action: "confirm-distinct", body: {} })}><P k="ledger.ui.confirm_distinct" /></Button> : null}
        {matched ? <Button type="button" size="sm" variant="outline" disabled={!reason.trim() || act.isPending} data-testid={`ledger-unmatch-${line.id}`}
          onClick={() => act.mutate({ action: "unmatch", body: {} })}><P k="ledger.ui.unmatch" /></Button> : null}
      </div>
      <LedgerRefusal error={act.error} />
    </div> : null}
  </li>;
}

function SummarySection({ base, spvId, onOpenLine }: { base: string; spvId: string; onOpenLine: (importId: string, lineId: string) => void }) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [period, setPeriod] = useState<{ start: string; end: string }>({ start: "", end: "" });
  const summary = useQuery({
    queryKey: [base, "reconciliation-summary", period.start, period.end],
    queryFn: async () => {
      const q = new URLSearchParams();
      if (period.start) q.set("periodStart", period.start);
      if (period.end) q.set("periodEnd", period.end);
      const body = expectRecord(await (await apiRequest("GET", `${base}/reconciliation-summary${q.toString() ? `?${q}` : ""}`)).json(), "reconciliation summary");
      return expectArray(expectRecord(body.summary, "reconciliation summary").currencies, "summary currencies").map((raw) => {
        const c = expectRecord(raw, "summary currency");
        const fig = (v: unknown): SummaryFigure => {
          const f = expectRecord(v, "summary figure");
          return { lineCount: fieldNumber(f, "lineCount", "summary lines"), creditsMinor: fieldString(f, "creditsMinor", "summary credits"), debitsMinor: fieldString(f, "debitsMinor", "summary debits"),
            netMinor: fieldString(f, "netMinor", "summary net"), sourceRefs: expectArray(f.sourceRefs, "summary sources").map((x) => fieldString({ x }, "x", "summary source")) };
        };
        const groups = expectRecord(c.groups, "summary groups");
        const lines = expectArray(c.lines, "summary lines").map((raw): SummaryLine => {
          const l = expectRecord(raw, "summary line");
          return { ref: fieldString(l, "ref", "summary line ref"), id: fieldString(l, "id", "summary line id"), importId: fieldString(l, "importId", "summary line import"),
            postedAt: fieldString(l, "postedAt", "summary line date"), description: fieldString(l, "description", "summary line description"),
            amountMinor: fieldString(l, "amountMinor", "summary line amount"), group: fieldString(l, "group", "summary line group") };
        });
        return { currency: fieldString(c, "currency", "summary currency"), groups: Object.fromEntries(Object.entries(groups).map(([g, v]) => [g, fig(v)])), total: fig(c.total), lines } satisfies CurrencySummary;
      });
    },
  });
  /* Release 26.98.0: the spreadsheet of the summary is asked for the period the screen shows, built as the request above.
     Its button is offered only when the last read of the summary succeeded: after a read that fails, the figures of an
     earlier read stay on the screen beside the failure line, and no file is offered with them. */
  const sheetPeriod = new URLSearchParams();
  if (period.start) sheetPeriod.set("periodStart", period.start);
  if (period.end) sheetPeriod.set("periodEnd", period.end);
  return <section className="space-y-3" data-testid="ledger-summary">
    <h3 className="text-base font-semibold"><P k="ledger.ui.summary_heading" /></h3>
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setPeriod({ start, end }); }}>
      <div><Label htmlFor="ledger-start"><P k="ledger.ui.period_start" /></Label><Input id="ledger-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></div>
      <div><Label htmlFor="ledger-end"><P k="ledger.ui.period_end" /></Label><Input id="ledger-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
      <Button type="submit" variant="outline" size="sm"><P k="ledger.ui.show_summary" /></Button>
    </form>
    {summary.data !== undefined && !summary.isError
      ? <SpvSpreadsheetDownload url={`${base}/reconciliation-summary.csv${sheetPeriod.toString() ? `?${sheetPeriod}` : ""}`} filename={`reconciliation-${spvId}.csv`} testid="ledger-summary-sheet" note="rows" />
      : null}
    {summary.isError ? <ReadUnavailable error={summary.error} onRetry={() => void summary.refetch()} testId="ledger-summary-unavailable" /> : null}
    {summary.data?.length === 0 ? <p className="text-sm"><P k="ledger.ui.none" /></p> : null}
    {summary.data?.map((c) => <table key={c.currency} className="w-full text-sm" data-testid={`ledger-summary-${c.currency}`}>
      <thead><tr><th className="text-left">{c.currency}</th><th><P k="ledger.ui.lines" /></th><th><P k="ledger.ui.credits" /></th><th><P k="ledger.ui.debits" /></th><th><P k="ledger.ui.net" /></th><th><P k="ledger.ui.sources_heading" /></th></tr></thead>
      <tbody>{[...SUMMARY_GROUPS.map((g) => [g, c.groups[g]] as const), ["total", c.total] as const].map(([g, f]) => f ? <tr key={g}>
        <td><P k={`ledger.ui.group.${g}`} /></td><td>{f.lineCount}</td><td>{money(Number(f.creditsMinor), c.currency)}</td>
        <td>{money(Number(f.debitsMinor), c.currency)}</td><td>{money(Number(f.netMinor), c.currency)}</td>
        <td>{/* review C4: the statement lines each figure was added up from, with their facts, each openable in its statement */}
          {f.sourceRefs.length === 0 ? <span data-testid={`ledger-summary-${c.currency}-${g}-sources-none`}><P k="ledger.ui.sources_none" /></span> : <details data-testid={`ledger-summary-${c.currency}-${g}-sources`}>
            <summary className="cursor-pointer"><P k="ledger.ui.sources" vars={{ count: f.sourceRefs.length }} /></summary>
            <ul className="space-y-1 text-xs">{f.sourceRefs.map((ref) => {
              const line = c.lines.find((l) => l.ref === ref);
              return <li key={ref} data-testid={`ledger-summary-source-${g}-${line?.id ?? ref}`}>
                {line ? <>
                  <span className="font-mono">{line.postedAt}</span> {money(Number(line.amountMinor), c.currency)} <span className="break-words">{line.description}</span>{" "}
                  <Button type="button" variant="ghost" size="sm" className="h-auto p-0" data-testid={`ledger-summary-open-${g}-${line.id}`} onClick={() => onOpenLine(line.importId, line.id)}><P k="ledger.ui.open_line" /></Button>
                </> : <><code>{ref}</code> <P k="ledger.ui.source_facts_unavailable" /></>}
              </li>;
            })}</ul>
          </details>}
        </td>
      </tr> : null)}</tbody>
    </table>)}
    {summary.data?.some((c) => (c.groups.unmatched?.lineCount ?? 0) + (c.groups.flagged?.lineCount ?? 0) > 0) ? <p className="text-sm"><P k="ledger.summary.unreconciled" /></p> : null}
  </section>;
}

function ReceiptsSection({ base, canWrite, data, refresh }: { base: string; canWrite: boolean; data: ReceiptsView; refresh: () => Promise<void> }) {
  const reversed = new Set(data.receipts.filter((r) => r.kind === "reversal").map((r) => r.reversesId));
  return <section className="space-y-3" data-testid="ledger-receipts">
    <h3 className="text-base font-semibold"><P k="ledger.ui.receipts_heading" /></h3>
    <GuidanceBlock k="ledger.receipt.what" />
    <h4 className="font-medium"><P k="ledger.ui.paid_in_heading" vars={{ date: data.asOf }} /></h4>
    {data.paidIn.length === 0 ? <p className="text-sm"><P k="ledger.ui.none" /></p> : null}
    <ul className="space-y-1 text-sm">{data.paidIn.map((p) => <li key={p.subjectKey} data-testid={`ledger-paid-in-${p.subjectKey}`}>
      {subjectLabel(data.subjects, p.investorId, p.investorEntityId)}: {p.currency ? money(p.amountMinor, p.currency) : <P k="ledger.ui.currency_unknown" />}{" "}
      {p.source === "legacy_confirmation" ? <span data-testid={`ledger-legacy-${p.subjectKey}`}><P k="ledger.receipt.legacy_shown" /></span> : null}
    </li>)}</ul>
    {data.receipts.length === 0 ? <p className="text-sm"><P k="ledger.ui.none" /></p> : null}
    <ul className="space-y-2">{data.receipts.map((r) => <ReceiptItem key={r.id} base={base} receipt={r} reversed={reversed.has(r.id)} canWrite={canWrite}
      label={subjectLabel(data.subjects, r.investorId, r.investorEntityId)} refresh={refresh} />)}</ul>
    {canWrite && data.subjects.length ? <RecordReceiptForm base={base} subjects={data.subjects} refresh={refresh} /> : null}
    {canWrite && data.paidIn.some((p) => p.source === "legacy_confirmation") ? <CutoverForm base={base} data={data} refresh={refresh} /> : null}
  </section>;
}

function ReceiptItem({ base, receipt, reversed, canWrite, label, refresh }: { base: string; receipt: Receipt; reversed: boolean; canWrite: boolean; label: string; refresh: () => Promise<void> }) {
  const [reason, setReason] = useState("");
  const reverse = useMutation({
    mutationFn: async () => (await apiRequest("POST", `${base}/funds-receipts/${encodeURIComponent(receipt.id)}/reverse`, { reason })).json(),
    onSuccess: async () => { setReason(""); await refresh(); },
  });
  return <li className="space-y-1 text-sm" data-testid={`ledger-receipt-${receipt.id}`}>
    <p><span className="font-mono">{receipt.valueDate}</span> {label} {money(receipt.amountMinor, receipt.currency)} <P k={`ledger.ui.source.${receipt.sourceKind}`} />
      {reversed ? <> <P k="ledger.ui.reversed" /></> : null}</p>
    {canWrite && receipt.kind === "receipt" && !reversed ? <div className="flex flex-wrap items-end gap-2">
      <div><Label htmlFor={`reverse-${receipt.id}`}><P k="ledger.ui.reason" /></Label>
        <Input id={`reverse-${receipt.id}`} data-testid={`ledger-reverse-reason-${receipt.id}`} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
      <Button type="button" size="sm" variant="outline" disabled={!reason.trim() || reverse.isPending} data-testid={`ledger-reverse-${receipt.id}`} onClick={() => reverse.mutate()}>
        <P k="ledger.ui.reverse" /></Button>
      <LedgerRefusal error={reverse.error} />
    </div> : null}
  </li>;
}

function RecordReceiptForm({ base, subjects, refresh }: { base: string; subjects: Subject[]; refresh: () => Promise<void> }) {
  const [subject, setSubject] = useState(subjectValue(subjects[0]));
  const [amount, setAmount] = useState("");
  const [valueDate, setValueDate] = useState("");
  const [sourceRef, setSourceRef] = useState("");
  const [reason, setReason] = useState("");
  const currency = subjects.find((s) => subjectValue(s) === subject)?.currency ?? "";
  const record = useMutation({
    mutationFn: async () => (await apiRequest("POST", `${base}/funds-receipts`, {
      ...subjectOf(subject), amountMinor: minorOf(amount, currency), currency, valueDate, sourceRef, reason,
    })).json(),
    onSuccess: async () => { setAmount(""); setValueDate(""); setSourceRef(""); setReason(""); await refresh(); },
  });
  return <form className="grid gap-3 rounded border p-3 sm:grid-cols-3" data-testid="ledger-receipt-form" onSubmit={(e) => { e.preventDefault(); record.mutate(); }}>
    <h4 className="font-medium sm:col-span-3"><P k="ledger.ui.record_receipt" /></h4>
    <div><Label htmlFor="receipt-subject"><P k="ledger.ui.investor" /></Label>
      <select id="receipt-subject" data-testid="receipt-subject" className="w-full rounded border p-2" value={subject} onChange={(e) => setSubject(e.target.value)}>
        {subjects.map((s) => <option key={subjectValue(s)} value={subjectValue(s)}>{s.displayName ?? s.investorId}</option>)}
      </select></div>
    <div><Label htmlFor="receipt-amount"><P k="ledger.ui.amount" vars={{ currency }} /></Label>
      <Input id="receipt-amount" data-testid="receipt-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
    <div><Label htmlFor="receipt-date"><P k="ledger.ui.value_date" /></Label>
      <Input id="receipt-date" data-testid="receipt-date" type="date" value={valueDate} onChange={(e) => setValueDate(e.target.value)} /></div>
    <div><Label htmlFor="receipt-ref"><P k="ledger.ui.wire_reference" /></Label>
      <Input id="receipt-ref" data-testid="receipt-ref" value={sourceRef} onChange={(e) => setSourceRef(e.target.value)} /></div>
    <div className="sm:col-span-2"><Label htmlFor="receipt-reason"><P k="ledger.ui.reason" /></Label>
      <Input id="receipt-reason" data-testid="receipt-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
    <div className="sm:col-span-3"><Button type="submit" disabled={record.isPending || !amount || !valueDate || !sourceRef.trim() || !reason.trim()}><P k="ledger.ui.record_receipt" /></Button></div>
    <div className="sm:col-span-3"><LedgerRefusal error={record.error} /></div>
  </form>;
}

interface WireInput { amount: string; valueDate: string; evidenceRef: string }

function CutoverForm({ base, data, refresh }: { base: string; data: ReceiptsView; refresh: () => Promise<void> }) {
  const legacy = data.paidIn.filter((p) => p.source === "legacy_confirmation");
  const [subjectKey, setSubjectKey] = useState(legacy[0].subjectKey);
  const [kind, setKind] = useState<"dated_receipts" | "legacy_wrong">("dated_receipts");
  const [wires, setWires] = useState<WireInput[]>([{ amount: "", valueDate: "", evidenceRef: "" }]);
  const [reason, setReason] = useState("");
  const label = useLabels(CUTOVER_KINDS.map((k) => `ledger.ui.cutover_kind.${k}`));
  const chosen = legacy.find((p) => p.subjectKey === subjectKey) ?? legacy[0];
  const currency = chosen.currency ?? "";
  const declare = useMutation({
    mutationFn: async () => (await apiRequest("POST", `${base}/funds-receipts/legacy-cutover`, {
      investorId: chosen.investorId, investorEntityId: chosen.investorEntityId, currency, kind, reason,
      wires: kind === "dated_receipts" ? wires.map((w) => ({ amountMinor: minorOf(w.amount, currency), valueDate: w.valueDate, evidenceRef: w.evidenceRef })) : [],
    })).json(),
    onSuccess: async () => { setWires([{ amount: "", valueDate: "", evidenceRef: "" }]); setReason(""); await refresh(); },
  });
  const setWire = (i: number, patch: Partial<WireInput>) => setWires(wires.map((w, j) => (j === i ? { ...w, ...patch } : w)));
  return <form className="space-y-3 rounded border p-3" data-testid="ledger-cutover-form" onSubmit={(e) => { e.preventDefault(); declare.mutate(); }}>
    <h4 className="font-medium"><P k="ledger.ui.cutover_heading" /></h4>
    <GuidanceBlock k="ledger.receipt.legacy_cutover" />
    <div className="grid gap-3 sm:grid-cols-2">
      <div><Label htmlFor="cutover-subject"><P k="ledger.ui.investor" /></Label>
        <select id="cutover-subject" data-testid="cutover-subject" className="w-full rounded border p-2" value={subjectKey} onChange={(e) => setSubjectKey(e.target.value)}>
          {legacy.map((p) => <option key={p.subjectKey} value={p.subjectKey}>{subjectLabel(data.subjects, p.investorId, p.investorEntityId)}</option>)}
        </select></div>
      <div><Label htmlFor="cutover-kind"><P k="ledger.ui.cutover_kind" /></Label>
        <select id="cutover-kind" data-testid="cutover-kind" className="w-full rounded border p-2" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          {CUTOVER_KINDS.map((k) => <option key={k} value={k}>{label(`ledger.ui.cutover_kind.${k}`)}</option>)}
        </select>
        <p className="text-xs"><P k={`ledger.ui.cutover_help.${kind}`} /></p></div>
    </div>
    {kind === "dated_receipts" ? <div className="space-y-2">{wires.map((w, i) => <div key={i} className="grid gap-2 sm:grid-cols-3" data-testid={`cutover-wire-${i}`}>
      <div><Label htmlFor={`cutover-amount-${i}`}><P k="ledger.ui.amount" vars={{ currency }} /></Label>
        <Input id={`cutover-amount-${i}`} data-testid={`cutover-amount-${i}`} inputMode="decimal" value={w.amount} onChange={(e) => setWire(i, { amount: e.target.value })} /></div>
      <div><Label htmlFor={`cutover-date-${i}`}><P k="ledger.ui.value_date" /></Label>
        <Input id={`cutover-date-${i}`} data-testid={`cutover-date-${i}`} type="date" value={w.valueDate} onChange={(e) => setWire(i, { valueDate: e.target.value })} /></div>
      <div><Label htmlFor={`cutover-evidence-${i}`}><P k="ledger.ui.evidence" /></Label>
        <Input id={`cutover-evidence-${i}`} data-testid={`cutover-evidence-${i}`} value={w.evidenceRef} onChange={(e) => setWire(i, { evidenceRef: e.target.value })} /></div>
    </div>)}
      <Button type="button" size="sm" variant="outline" onClick={() => setWires([...wires, { amount: "", valueDate: "", evidenceRef: "" }])}><P k="ledger.ui.add_wire" /></Button>
    </div> : null}
    <div><Label htmlFor="cutover-reason"><P k="ledger.ui.reason" /></Label>
      <Input id="cutover-reason" data-testid="cutover-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
    <Button type="submit" disabled={declare.isPending || !reason.trim()}><P k="ledger.ui.declare_cutover" /></Button>
    <LedgerRefusal error={declare.error} />
  </form>;
}
