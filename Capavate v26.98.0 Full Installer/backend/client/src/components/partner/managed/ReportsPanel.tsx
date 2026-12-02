/** W2-06. Separate deliberate actions for marks, issuer forwards and vehicle updates. */
import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { guidanceBody, interpolate, useGuidance, type GuidanceResult } from "@/lib/guidance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { panelCan, type AdminPanelProps } from "./adminPanelSlots";

const P = "reporting.ui.";
const POLICIES = ["gp_approves", "second_partner_approves", "platform_default"] as const;
const LABELS = ["title", "loading", "retry", "unavailable", "saved", "marks", "no_marks", "holding", "choose",
  "holding_option", "minor_value", "minor_help", "currency", "reason", "propose", "approve", "reject", "withdraw",
  "decision_reason", "proposal", "frozen", "legacy", "policy_unavailable", "platform_review", "policy", "policy_reason",
  "change_policy", "reports", "no_reports", "forward", "recipient", "sent", "not_sent", "delivery_unavailable", "updates", "no_updates",
  "period", "period_help", "as_of", "narrative", "save_draft", "edit_draft", "issue", "confirm_issue",
  "nav", "unknown_nav", "update_heading", "draft", "issued", "download", "no_access", "awaiting", "approved", "rejected",
  "mode.required", "mode.able_to", ...POLICIES.map(policy => `policy.${policy}`)] as const;
export const REPORTING_PANEL_GUIDANCE_KEYS = [
  ...LABELS.map(key => P + key), "mark.approval_policy.what", "mark.approval_policy.change", "mark.withdrawn",
  "report.forward.what", "report.forward.not_sent", "vehicle_update.computed", "update.what", "update.issued", "mark.per_company.notice",
] as const;

interface Holding { holdingId: string; lineageId: string; companyName: string; currency: string; instrument: { kind: string; securityClass?: string } }
interface Mark {
  id: string; holdingId: string | null; fairValueMinor: number; currency: string; reason: string;
  overriddenBy: string; overriddenAt: string; approvalState: "pending" | "approved" | "rejected";
  approvalNote: string | null; approvalPolicySnapshot?: string | null;
}
interface Snapshot { policy: string; platformMode: string }
interface Update {
  id: string; period: string; as_of: string; status: "draft" | "issued"; render_mode: string | null;
  body: { narrative: string; nav: { value: number | null; currency: string; status: string; transcriptId: string | null } };
}
interface Recipient { investorId: string; entityId: string | null; sent: boolean; reason: string | null }
interface WriteResult { recipients?: Recipient[]; delivery?: Array<{ failed?: boolean; sent?: boolean }> }

function sentence(g: GuidanceResult, key: string, vars?: Record<string, string | number>): string {
  return interpolate(guidanceBody(g, P + key), vars);
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block min-w-0 space-y-1 text-sm"><span className="font-medium">{label}</span>{children}</label>;
}
function Refusal({ error }: { error: unknown }) {
  const key = error instanceof ApiError && error.payload && typeof error.payload === "object"
    ? (error.payload as { guidanceKey?: string }).guidanceKey : undefined;
  const g = useGuidance([key ?? P + "unavailable"], { audience: "partner" });
  return error ? <p role="alert" className="text-sm text-destructive">{guidanceBody(g, key ?? P + "unavailable")}</p> : null;
}
function snapshot(mark: Mark): Snapshot | null {
  if (!mark.approvalPolicySnapshot) return null;
  try {
    const value = JSON.parse(mark.approvalPolicySnapshot) as Snapshot | null;
    return value && POLICIES.includes(value.policy as typeof POLICIES[number])
      && ["required", "able_to"].includes(value.platformMode) ? value : null;
  } catch { return null; }
}
export function markWasWithdrawn(mark: Pick<Mark, "approvalNote" | "approvalState">): boolean {
  if (mark.approvalState !== "rejected" || !mark.approvalNote) return false;
  try { return JSON.parse(mark.approvalNote)?.action === "withdraw"; } catch { return false; }
}

export default function ReportsPanel(props: AdminPanelProps) {
  return <SubjectPanel key={props.spvId} {...props} />;
}

function SubjectPanel(props: AdminPanelProps) {
  const { spvId, onChanged } = props;
  const qc = useQueryClient();
  const g = useGuidance(REPORTING_PANEL_GUIDANCE_KEYS, { audience: "partner" });
  const t = (key: string, vars?: Record<string, string | number>) => sentence(g, key, vars);
  const base = `/api/partner/me/spv/${encodeURIComponent(spvId)}`;
  const can = (capability: string) => panelCan(props, capability);
  const marks = useQuery<{ marks: Mark[]; policy: string; holdings: Holding[] }>({
    queryKey: [base, "marks"], queryFn: async () => (await apiRequest("GET", `${base}/marks`)).json(),
  });
  const reports = useQuery<{ reports: Array<{ id: string; title: string; period: string | null }> }>({
    queryKey: [base, "available-reports"], enabled: can("reports_forward"),
    queryFn: async () => (await apiRequest("GET", `${base}/reports/available`)).json(),
  });
  const updates = useQuery<{ updates: Update[] }>({
    queryKey: [base, "updates"], enabled: can("updates_draft"),
    queryFn: async () => (await apiRequest("GET", `${base}/updates`)).json(),
  });
  const [holdingId, setHoldingId] = useState("");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [policy, setPolicy] = useState("");
  const [policyReason, setPolicyReason] = useState("");
  const [decisionReasons, setDecisionReasons] = useState<Record<string, string>>({});
  const [period, setPeriod] = useState("");
  const [asOf, setAsOf] = useState("");
  const [narrative, setNarrative] = useState("");
  const [issueConfirmations, setIssueConfirmations] = useState<Record<string, boolean>>({});
  const [forwardResult, setForwardResult] = useState<WriteResult | null>(null);
  const holding = marks.data?.holdings.find(row => row.lineageId === holdingId);
  const write = useMutation({
    mutationFn: async ({ path, body, method = "POST" }: { path: string; body: unknown; method?: "POST" | "PUT" }) =>
      (await (await apiRequest(method, `${base}/${path}`, body)).json()) as WriteResult,
    onSuccess: (result, variables) => {
      if (variables.path === "report-forwards") setForwardResult(result);
      if (variables.path === "marks") { setValue(""); setReason(""); }
      if (variables.path === "mark-policy") setPolicyReason("");
      setIssueConfirmations({});
      void qc.invalidateQueries({ queryKey: [base] });
      onChanged?.();
    },
  });
  const download = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest("GET", `${base}/updates/${encodeURIComponent(id)}/download`);
      const url = URL.createObjectURL(await response.blob());
      const extension = response.headers?.get("content-type")?.includes("wordprocessingml") ? "docx" : "pdf";
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = `vehicle-update-${id}.${extension}`; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    },
  });
  const busy = write.isPending;
  const wholeValue = value.trim() !== "" && /^\d+$/.test(value) && Number.isSafeInteger(Number(value));
  const selectorClass = "w-full rounded-md border bg-background p-2 text-sm";
  const navSentence = (update: Update) => update.body.nav.value === null
    ? t("unknown_nav", { status: update.body.nav.status })
    : t("nav", { value: update.body.nav.value, currency: update.body.nav.currency });

  return <div className="space-y-7" data-testid="reports-panel">
    <h2 className="text-lg font-semibold">{t("title")}</h2>
    {busy ? <p role="status">{t("loading")}</p> : null}
    {write.isSuccess ? <p role="status">{t("saved")}</p> : null}
    <Refusal error={write.error ?? download.error} />
    <section className="space-y-4" aria-labelledby="vehicle-marks-heading">
      {/* W3 G2: distinguish issuer marks from holding-specific vehicle values. */}
      <p className="text-sm">{guidanceBody(g, "mark.per_company.notice")}</p>
      <h3 id="vehicle-marks-heading" className="font-semibold">{t("marks")}</h3>
      <p className="text-sm text-muted-foreground">{guidanceBody(g, "mark.approval_policy.what")}</p>
      {marks.isPending ? <p role="status">{t("loading")}</p> : null}
      {marks.isError ? <div><Refusal error={marks.error} /><Button size="sm" variant="outline" onClick={() => void marks.refetch()}>{t("retry")}</Button></div> : null}
      {marks.isSuccess && can("economic_terms") ? <form className="space-y-3 rounded-md border p-4" onSubmit={event => {
        event.preventDefault(); write.mutate({ path: "mark-policy", method: "PUT", body: { policy: policy || marks.data.policy, reason: policyReason } });
      }}>
        <p className="text-sm">{guidanceBody(g, "mark.approval_policy.change")}</p>
        <Field label={t("policy")}><select className={selectorClass} value={policy || marks.data.policy} onChange={event => setPolicy(event.target.value)}>
          {POLICIES.map(item => <option key={item} value={item}>{t(`policy.${item}`)}</option>)}
        </select></Field>
        <Field label={t("policy_reason")}><Input value={policyReason} onChange={event => setPolicyReason(event.target.value)} required /></Field>
        <Button size="sm" type="submit" disabled={busy || !policyReason.trim()}>{t("change_policy")}</Button>
      </form> : null}
      {marks.isSuccess && can("marks_propose") ? <form className="space-y-3 rounded-md border p-4" data-testid="mark-proposal-form" onSubmit={event => {
        event.preventDefault();
        if (holding && wholeValue && reason.trim().length >= 10) write.mutate({ path: "marks", body: {
          holdingId, fairValueMinor: Number(value), currency: holding.currency, reason,
        } });
      }}>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={t("holding")}><select className={selectorClass} required value={holdingId} onChange={event => {
            setHoldingId(event.target.value); setValue(""); setReason("");
          }}>
            <option value="" disabled>{t("choose")}</option>
            {marks.data.holdings.map(row => <option key={row.lineageId} value={row.lineageId}>{t("holding_option", {
              issuer: row.companyName, instrument: row.instrument.securityClass ?? row.instrument.kind, currency: row.currency, reference: row.lineageId,
            })}</option>)}
          </select></Field>
          <Field label={t("minor_value")}><Input inputMode="numeric" pattern="[0-9]+" required value={value} onChange={event => setValue(event.target.value)} /></Field>
        </div>
        <p className="text-xs text-muted-foreground">{t("minor_help")}</p>
        {holding ? <p className="text-sm">{t("currency", { currency: holding.currency })}</p> : null}
        <Field label={t("reason")}><Textarea required minLength={10} value={reason} onChange={event => setReason(event.target.value)} /></Field>
        <Button size="sm" type="submit" disabled={busy || !holding || !wholeValue || reason.trim().length < 10}>{t("propose")}</Button>
      </form> : null}
      {marks.isSuccess && marks.data.marks.length === 0 ? <p className="text-sm">{t("no_marks")}</p> : null}
      <ul className="space-y-3">{marks.data?.marks.map(mark => {
        const frozen = snapshot(mark);
        const name = marks.data.holdings.find(row => row.lineageId === mark.holdingId)?.companyName ?? mark.holdingId ?? spvId;
        const statusKey = markWasWithdrawn(mark) ? "mark.withdrawn" : P + (mark.approvalState === "pending" ? "awaiting" : mark.approvalState);
        const canDecide = frozen && frozen.policy !== "platform_default" && can("marks_approve")
          && (frozen.policy !== "gp_approves" || can("marks_propose"));
        return <li key={mark.id} className="space-y-2 rounded-md border p-4" data-testid={`mark-${mark.id}`}>
          <p className="font-medium">{t("proposal", { holding: name, value: mark.fairValueMinor, currency: mark.currency })}</p>
          <p className="text-sm">{guidanceBody(g, statusKey)}</p><p className="whitespace-pre-wrap text-sm">{mark.reason}</p>
          {frozen ? <p className="text-xs text-muted-foreground">{t("frozen", {
            policy: t(`policy.${frozen.policy}`), mode: t(`mode.${frozen.platformMode}`),
          })}</p> : <p className="text-sm">{t(mark.approvalPolicySnapshot ? "policy_unavailable" : "legacy")}</p>}
          {mark.approvalState === "pending" && frozen?.policy === "platform_default" ? <p className="text-sm">{t("platform_review")}</p> : null}
          {mark.approvalState === "pending" && frozen && (canDecide || can("marks_propose")) ? <div className="space-y-2">
            <Field label={t("decision_reason")}><Textarea value={decisionReasons[mark.id] ?? ""} onChange={event => setDecisionReasons(old => ({ ...old, [mark.id]: event.target.value }))} /></Field>
            <div className="flex flex-wrap gap-2">
              {canDecide ? <>
                <Button size="sm" disabled={busy} onClick={() => write.mutate({ path: `marks/${encodeURIComponent(mark.id)}/decision`, body: { decision: "approved", reason: decisionReasons[mark.id] ?? "" } })}>{t("approve")}</Button>
                <Button size="sm" variant="outline" disabled={busy || (decisionReasons[mark.id]?.trim().length ?? 0) < 10}
                  onClick={() => write.mutate({ path: `marks/${encodeURIComponent(mark.id)}/decision`, body: { decision: "rejected", reason: decisionReasons[mark.id] } })}>{t("reject")}</Button>
              </> : null}
              {can("marks_propose") ? <Button size="sm" variant="outline" disabled={busy || (decisionReasons[mark.id]?.trim().length ?? 0) < 10}
                onClick={() => write.mutate({ path: `marks/${encodeURIComponent(mark.id)}/withdraw`, body: { reason: decisionReasons[mark.id] } })}>{t("withdraw")}</Button> : null}
            </div>
          </div> : null}
        </li>;
      })}</ul>
    </section>
    <section className="space-y-3 border-t pt-5" aria-labelledby="vehicle-forwards-heading">
      <h3 id="vehicle-forwards-heading" className="font-semibold">{t("reports")}</h3>
      <p className="text-sm text-muted-foreground">{guidanceBody(g, "report.forward.what")}</p>
      {!can("reports_forward") ? <p className="text-sm">{t("no_access")}</p> : <>
        {reports.isPending ? <p role="status">{t("loading")}</p> : null}<Refusal error={reports.error} />
        {reports.isSuccess && reports.data.reports.length === 0 ? <p className="text-sm">{t("no_reports")}</p> : null}
        <ul className="space-y-3">{reports.data?.reports.map(report => <li key={report.id} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <span className="text-sm">{report.title} {report.period}</span>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => { setForwardResult(null); write.mutate({ path: "report-forwards", body: { reportId: report.id } }); }}>{t("forward")}</Button>
        </li>)}</ul>
        {forwardResult ? <div data-testid="forward-result" className="space-y-2 rounded-md border p-3">
          <p className="text-sm">{guidanceBody(g, "report.forward.not_sent")}</p>
          <ul className="space-y-1">{forwardResult.recipients?.map(row => <li key={`${row.investorId}:${row.entityId}`} className="text-sm">
            {t("recipient", { investor: row.investorId, entity: row.entityId ?? "" })}: {t(row.sent ? "sent" : "not_sent")}
          </li>)}</ul>
          {forwardResult.delivery?.some(row => row.failed || row.sent === false) ? <p role="status" className="text-sm">{t("delivery_unavailable")}</p> : null}
        </div> : null}
      </>}
    </section>
    <section className="space-y-4 border-t pt-5" aria-labelledby="vehicle-updates-heading">
      <h3 id="vehicle-updates-heading" className="font-semibold">{t("updates")}</h3>
      <p className="text-sm text-muted-foreground">{guidanceBody(g, "update.what")}</p>
      {!can("updates_draft") ? <p className="text-sm">{t("no_access")}</p> : <>
        <form className="space-y-3 rounded-md border p-4" onSubmit={event => {
          event.preventDefault(); write.mutate({ path: "updates", body: { period, asOf, narrative } });
        }}>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={t("period")}><Input required pattern="[0-9]{4}-(H[12]|Q[1-4])" value={period} onChange={event => setPeriod(event.target.value)} /></Field>
            <Field label={t("as_of")}><Input type="date" required value={asOf} onChange={event => setAsOf(event.target.value)} /></Field>
          </div>
          <p className="text-xs text-muted-foreground">{t("period_help")}</p>
          <Field label={t("narrative")}><Textarea value={narrative} onChange={event => setNarrative(event.target.value)} /></Field>
          <Button type="submit" size="sm" disabled={busy || !period || !asOf}>{t("save_draft")}</Button>
        </form>
        {updates.isPending ? <p role="status">{t("loading")}</p> : null}<Refusal error={updates.error} />
        {updates.isSuccess && updates.data.updates.length === 0 ? <p className="text-sm">{t("no_updates")}</p> : null}
        <ul className="space-y-3">{updates.data?.updates.map(update => <li key={update.id} className="space-y-2 rounded-md border p-4" data-testid={`update-${update.id}`}>
          <h4 className="font-medium">{t("update_heading", { period: update.period, date: update.as_of })}</h4>
          <p className="text-sm">{t(update.status)}</p><p className="text-sm" data-testid={`update-nav-${update.id}`}>{navSentence(update)}</p>
          <p className="whitespace-pre-wrap text-sm">{update.body.narrative}</p>
          {update.status === "draft" ? <>
            <p className="text-xs text-muted-foreground">{guidanceBody(g, "vehicle_update.computed")}</p>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { setPeriod(update.period); setAsOf(update.as_of); setNarrative(update.body.narrative); }}>{t("edit_draft")}</Button>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={!!issueConfirmations[update.id]}
              onChange={event => setIssueConfirmations(old => ({ ...old, [update.id]: event.target.checked }))} />{t("confirm_issue")}</label>
            <Button size="sm" disabled={busy || !issueConfirmations[update.id]} onClick={() => write.mutate({ path: `updates/${encodeURIComponent(update.id)}/issue`, body: {} })}>{t("issue")}</Button>
          </> : <p className="text-sm">{guidanceBody(g, "update.issued")}</p>}
          {update.status === "issued" ? <Button size="sm" variant="outline" disabled={download.isPending}
            onClick={() => download.mutate(update.id)}>{t("download")}</Button> : null}
        </li>)}</ul>
      </>}
    </section>
  </div>;
}
