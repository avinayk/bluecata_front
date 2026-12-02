import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, ApiError } from "@/lib/queryClient";
import { GuidanceText, useGuidance } from "@/lib/guidance";
import { DisclosureNotice } from "@/components/DisclosureNotice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { panelCan, type AdminPanelProps } from "./adminPanelSlots";
import { FeeLine, type FeeView } from "./FilingsPanel";
import type { WindDownEvaluation, WindDownItem } from "../../../../../server/lib/windDown/types";

interface WindDownView {
  preparation: null | { state: "prepared" | "completed" | "abandoned"; accountsCompleteDeclaredBy: string | null;
    accountsCompleteDeclaredAt: string | null; chargesCreated: Array<{ kind: string; chargeId: string | null; skipped?: string }> };
  evaluation: WindDownEvaluation | null;
  documents: Array<{ kind: string; instanceId: string | null; state: string; title: string | null; status: string | null;
    renderedSha256: string | null; missingValues: string[]; downloadUrl: string | null }>;
  accounts: Array<{ id: string; currency: string; maskedDisplay: string; status: string }>;
  jobsOff: boolean; vehicleStatus: string;
}
const ACTION_GUIDANCE = ["wind_down.what", "wind_down.prepare", "wind_down.complete.confirm", "wind_down.accounts_complete.confirm", "wind_down.disposition.help"] as const;
const CASH_REASON_GUIDANCE: Record<string, string> = {
  account_not_covered: "wind_down.item.account_not_covered", threshold_not_set: "wind_down.item.threshold_not_set",
  cash_above_threshold: "wind_down.item.cash_above_threshold", opening_balance_unknown: "wind_down.cash.opening_balance_unknown",
  coverage_config_missing: "wind_down.cash.coverage_config_missing", disposed: "wind_down.cash.disposed",
};
function P({ k, vars }: { k: string; vars?: Record<string, string> }) { return <GuidanceText k={k} vars={vars} audience="partner" />; }
function ErrorNotice({ error }: { error: unknown }) {
  if (!error) return null;
  const payload = error instanceof ApiError ? error.payload as { guidanceKey?: string; detail?: unknown } : null;
  return <div role="alert" className="rounded border border-destructive/30 p-3 text-sm">
    <P k={payload?.guidanceKey ?? "wind_down.unavailable"} />
    {payload?.detail ? <details className="mt-2"><summary><P k="wind_down.source_detail" /></summary>
      <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(payload.detail, null, 2)}</pre></details> : null}
  </div>;
}
/**
 * W4 G4 (LD-W4-10, LD-W4-B17): each open obligation with the approved fee beside it, else "fee not recorded", read
 * through the Filing panel's reader. Without the filings capability the lines show no fee rather than a wrong blank.
 */
/**
 * W4 G4 (LD-W4-B36): the fee line of an open obligation for a viewer who holds the filings capability. While the
 * filings read is in flight the line says so; when it fails, or does not return the obligation, the line says the fee
 * could not be read, never "fee not recorded", which is a statement about the fee schedule. A viewer without the
 * capability sees no fee line at all (A-W4-01-18), which is a different case from a failed read.
 */
function FilingFeeRead({ state, testId }: { state: "loading" | "unavailable" | FeeView; testId: string }) {
  if (state === "loading") return <p role="status" data-testid={testId}><P k="filing.fee.wind_down.loading" /></p>;
  if (state === "unavailable") return <p data-testid={testId}><P k="filing.fee.wind_down.unavailable" /></p>;
  return <FeeLine fee={state} testId={testId} />;
}
/**
 * LD-W4-B36: a failed read is checked first, so a cached fee followed by a rejected refetch shows the unavailable line,
 * never the earlier fee or "fee not recorded"; a read still pending shows the loading line.
 */
function feeState(filings: { isError: boolean; isPending: boolean }, fee: FeeView | undefined): "loading" | "unavailable" | FeeView {
  if (filings.isError) return "unavailable";
  if (filings.isPending) return "loading";
  return fee ?? "unavailable";
}
function OpenFilingLines({ spvId, obligations, canReadFilings }: { spvId: string; obligations: any[]; canReadFilings: boolean }) {
  const base = `/api/partner/me/spv/${encodeURIComponent(spvId)}`;
  const filings = useQuery<{ obligations: Array<{ id: string; title: string; period_key: string; fee?: FeeView }> }>({
    queryKey: [base, "filings"], enabled: canReadFilings, queryFn: async () => (await apiRequest("GET", `${base}/filings`)).json(),
  });
  return <ul className="space-y-2" data-testid="wind-down-open-filings">{obligations.map((row: any) => {
    const read = filings.data?.obligations.find(o => o.id === row.id);
    return <li key={row.id} className="rounded bg-muted/50 p-3 text-sm" data-testid={`wind-down-filing-${row.id}`}>
      <p className="font-medium">{read?.title ?? row.filing_key}</p>
      {read ? <p><P k="filing.period_due" vars={{ period: read.period_key, due: row.due_at }} /></p> : <p className="font-mono text-xs">{row.due_at}</p>}
      {canReadFilings ? <FilingFeeRead state={feeState(filings, read?.fee)} testId={`wind-down-fee-${row.id}`} /> : null}
    </li>;
  })}</ul>;
}
function EvaluationItem({ item, spvId, canReadFilings }: { item: WindDownItem; spvId: string; canReadFilings: boolean }) {
  return <li className="space-y-2 py-3" data-testid={`wind-down-item-${item.key}`}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <p className="max-w-3xl text-sm"><P k={item.guidanceKey} /></p>
      <span className={`rounded px-2 py-1 text-xs ${item.state === "clear" ? "bg-muted" : "bg-destructive/10"}`}><P k={`wind_down.state.${item.state}`} /></span>
    </div>
    {item.key === "cash" && Array.isArray(item.detail.accounts) ? <ul className="space-y-2">
      {item.detail.accounts.map((account: any) => <li key={account.bankDetailId} className="rounded bg-muted/50 p-3 text-sm">
        <p className="font-medium">{account.maskedDisplay} ({account.currency})</p>
        <p><P k={account.reason ? CASH_REASON_GUIDANCE[account.reason] ?? "wind_down.item.cash_unavailable" : "wind_down.state.clear"} /></p>
        {typeof account.closingBalanceMinor === "string" ? <p><P k="wind_down.cash.recorded_balance"
          vars={{ amount: account.closingBalanceMinor, currency: account.currency }} /></p> : null}
        {account.thresholdMinor !== null && account.thresholdMinor !== undefined ? <p><P k="wind_down.cash.recorded_threshold"
          vars={{ amount: String(account.thresholdMinor), currency: account.currency }} /></p> : null}
      </li>)}
    </ul> : null}
    {item.key === "open_filings" && Array.isArray(item.detail.obligations) && item.detail.obligations.length
      ? <OpenFilingLines spvId={spvId} obligations={item.detail.obligations} canReadFilings={canReadFilings} /> : null}
    <details className="text-sm"><summary className="cursor-pointer"><P k="wind_down.source_detail" /></summary>
      <pre className="mt-2 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded bg-muted p-3 text-xs">{JSON.stringify(item.detail, null, 2)}</pre>
      <p className="mt-2 font-medium"><P k="wind_down.sources" /></p>
      <ul>{item.sourceRefs.map((ref, i) => <li key={i} className="break-all font-mono text-xs">
        {ref.table}:{ref.id ?? ref.key ?? ref.spvId}
      </li>)}</ul>
    </details>
  </li>;
}
export default function WindDownPanel(props: AdminPanelProps) { return <WindDownBody key={props.spvId} {...props} />; }
function WindDownBody(props: AdminPanelProps) {
  const url = `/api/partner/me/spv/${encodeURIComponent(props.spvId)}/wind-down`, cache = useQueryClient();
  const queryKey = [url], guidance = useGuidance(ACTION_GUIDANCE, { audience: "partner" });
  const [reason, setReason] = useState(""), [declared, setDeclared] = useState(false), [confirmed, setConfirmed] = useState(false);
  const [account, setAccount] = useState(""), [kind, setKind] = useState<"closed_zero" | "transferred_out">("closed_zero"), [evidence, setEvidence] = useState("");
  const canWrite = props.canWrite && panelCan(props, "wind_down");
  const wordsReady = guidance.status === "ready" && ACTION_GUIDANCE.every(key => !!guidance.records[key]?.body.trim());
  const query = useQuery<WindDownView>({ queryKey, queryFn: async () => (await apiRequest("GET", url)).json() });
  const action = useMutation({
    mutationFn: async ({ path, fields = {} }: { path: string; fields?: Record<string, string> }) =>
      (await apiRequest("POST", `${url}/${path}`, { reason: reason.trim(), ...fields })).json() as Promise<WindDownView>,
    onSuccess: data => { cache.setQueryData(queryKey, data); setConfirmed(false); setDeclared(false); props.onChanged?.(); },
    onError: error => {
      const payload = error instanceof ApiError ? error.payload as { detail?: { evaluation?: WindDownEvaluation } } : null;
      if (payload?.detail?.evaluation) cache.setQueryData<WindDownView>(queryKey, previous =>
        previous ? { ...previous, evaluation: payload.detail!.evaluation! } : previous);
      setConfirmed(false);
    },
    onSettled: () => { void cache.invalidateQueries({ queryKey }); },
  });
  const download = useMutation({ mutationFn: async (path: string) => {
    const response = await apiRequest("GET", path), objectUrl = URL.createObjectURL(await response.blob());
    try {
      const anchor = document.createElement("a"); anchor.href = objectUrl;
      anchor.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "document";
      anchor.click();
    } finally { URL.revokeObjectURL(objectUrl); }
  } });
  const data = query.data, prepared = data?.preparation?.state === "prepared", completed = data?.preparation?.state === "completed";
  const disabled = !canWrite || !wordsReady || !reason.trim() || action.isPending || query.isError || query.isPending;
  return <section className="min-w-0 space-y-5" data-testid="wind-down-panel">
    <header className="space-y-2">
      <h2 className="text-lg font-semibold"><P k="wind_down.heading" /></h2>
      <p className="text-sm"><P k="wind_down.what" /></p>
      {data?.jobsOff ? <p className="rounded bg-muted p-3 text-sm"><P k="wind_down.jobs_off" /></p> : null}
    </header>
    <ErrorNotice error={query.error || action.error || download.error} />
    {query.isPending ? <p role="status"><P k="wind_down.loading" /></p> : null}
    <Button variant="outline" disabled={query.isFetching || action.isPending} onClick={() => { action.reset(); void query.refetch(); }}>
      <P k="wind_down.refresh" />
    </Button>
    {data && <>
      <p role="status" className="text-sm"><P k={completed ? "wind_down.completed" : prepared ? "wind_down.prepared" : "wind_down.not_prepared"} /></p>
      {data.evaluation && <section className="space-y-2">
        <h3 className="text-base font-semibold"><P k="wind_down.checks" /></h3>
        <p className="text-sm"><P k={data.evaluation.ready ? "wind_down.ready" : "wind_down.not_ready"} /></p>
        <time className="text-xs text-muted-foreground" dateTime={data.evaluation.evaluatedAt}>{data.evaluation.evaluatedAt}</time>
        <ul className="divide-y">{data.evaluation.items.map(item => <EvaluationItem key={item.key} item={item} spvId={props.spvId}
          canReadFilings={props.can ? props.can("filings") : true} />)}</ul>
      </section>}
      {data.preparation && <section className="space-y-2">
        <h3 className="text-base font-semibold"><P k="wind_down.charges" /></h3>
        <ul className="space-y-1 text-sm">{data.preparation.chargesCreated.map((charge, i) => <li key={i}>
          <P k={`wind_down.charge.${charge.kind}`} />: {charge.chargeId
            ? <code className="break-all">{charge.chargeId}</code> : <P k="wind_down.charge.no_plan_amount" />}
        </li>)}</ul>
      </section>}
      {!!data.documents.length && <section className="space-y-3">
        <h3 className="text-base font-semibold"><P k="wind_down.documents" /></h3>
        <p className="text-sm"><P k="wind_down.documents.help" /></p>
        <ul className="space-y-3">{data.documents.map(doc => <li key={doc.kind} className="space-y-1 text-sm">
          <p className="font-medium">{doc.title ?? <P k={`wind_down.document.${doc.kind}`} />}</p>
          <p><P k={`wind_down.document.${doc.status ?? doc.state}`} /></p>
          {doc.missingValues.length ? <p><P k="wind_down.missing_values" />: {doc.missingValues.join(", ")}</p> : null}
          {doc.renderedSha256 ? <p className="break-all font-mono text-xs"><P k="wind_down.hash" />: {doc.renderedSha256}</p> : null}
          {doc.downloadUrl && panelCan(props, "documents_generate") ? <Button variant="outline" disabled={download.isPending}
            onClick={() => download.mutate(doc.downloadUrl!)}><P k="wind_down.download" /></Button> : null}
        </li>)}</ul>
      </section>}
      {canWrite && !completed && <section className="space-y-4">
        <DisclosureNotice disclosureKey="templates.responsibility" />
        {!wordsReady ? <p role="status"><P k="wind_down.guidance_required" /></p> : null}
        <label className="block space-y-1 text-sm"><P k="wind_down.reason" /><Input value={reason} onChange={event => setReason(event.target.value)} data-testid="wind-down-reason" /></label>
        {!prepared ? <Button data-testid="wind-down-prepare" disabled={disabled} onClick={() => action.mutate({ path: "prepare" })}><P k="wind_down.prepare" /></Button> : <>
          <fieldset className="space-y-3 rounded border p-4" disabled={disabled}>
            <legend className="px-1 text-sm font-medium"><P k="wind_down.accounts" /></legend>
            <p className="text-sm"><P k="wind_down.accounts.help" /></p>
            {data.preparation?.accountsCompleteDeclaredAt ? <p className="text-sm"><P k="wind_down.accounts_complete.recorded" /> {data.preparation.accountsCompleteDeclaredAt}</p> : null}
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={declared} onChange={event => setDeclared(event.target.checked)} />
              <P k="wind_down.accounts_complete.confirm" /></label>
            <Button disabled={disabled || !declared} onClick={() => action.mutate({ path: "accounts-complete" })}><P k="wind_down.accounts_complete.action" /></Button>
          </fieldset>
          <form className="space-y-3 rounded border p-4" onSubmit={event => { event.preventDefault(); if (!disabled && account && evidence.trim()) action.mutate({
            path: "account-dispositions", fields: { bankDetailId: account, kind, evidenceRef: evidence.trim() },
          }); }}>
            <h3 className="text-base font-semibold"><P k="wind_down.disposition.heading" /></h3>
            <p className="text-sm"><P k="wind_down.disposition.help" /></p>
            <label className="block space-y-1 text-sm"><P k="wind_down.disposition.account" /><select required value={account}
              className="block w-full rounded border bg-background p-2" onChange={event => setAccount(event.target.value)}>
              <option value=""><P k="wind_down.disposition.choose" /></option>
              {data.accounts.filter(a => a.status === "active" || a.status === "superseded").map(a => <option key={a.id} value={a.id}>{a.maskedDisplay} ({a.currency})</option>)}
            </select></label>
            <label className="block space-y-1 text-sm"><P k="wind_down.disposition.kind" /><select value={kind} className="block w-full rounded border bg-background p-2"
              onChange={event => setKind(event.target.value as typeof kind)}>
              <option value="closed_zero"><P k="wind_down.disposition.closed_zero" /></option>
              <option value="transferred_out"><P k="wind_down.disposition.transferred_out" /></option>
            </select></label>
            <label className="block space-y-1 text-sm"><P k="wind_down.disposition.evidence" /><Input required value={evidence} onChange={event => setEvidence(event.target.value)} /></label>
            <Button disabled={disabled || !account || !evidence.trim()}><P k="wind_down.disposition.action" /></Button>
          </form>
          <section className="space-y-3 rounded border p-4">
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={confirmed}
              disabled={disabled} onChange={event => setConfirmed(event.target.checked)} /><P k="wind_down.complete.confirm" /></label>
            <Button variant="destructive" disabled={disabled || !confirmed} onClick={() => action.mutate({ path: "complete" })}>
              <P k="wind_down.complete.action" />
            </Button>
          </section>
        </>}
      </section>}
    </>}
  </section>;
}
