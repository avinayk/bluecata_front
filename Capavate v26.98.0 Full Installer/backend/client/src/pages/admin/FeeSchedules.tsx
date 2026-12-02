/**
 * MSPV Wave 4 · W4-01 (G4) · the administrator page for filing fee schedules (LD-W4-10). A fee row belongs to one
 * filing rule of a stored rule set. A draft row may leave the amount blank; approval records counsel's reference and
 * the amount, so a fee shown anywhere else is always an approved row. Nothing on this page computes a fee.
 * The navigation entry and the route are the lead's. LD-W4-B36: the page links to the holiday calendar section of the
 * Filing rules page, where the calendars that move a fee's due date are recorded and approved.
 */
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GuidanceText, guidanceBody, useGuidance } from "@/lib/guidance";
import { apiRequest } from "@/lib/queryClient";
import { RecordsError } from "@/components/partner/managed/FilingsPanel";

interface RuleSet {
  id: string; jurisdictionCode: string; legalForm: string; title: string; version: number; status: string;
  rules: Array<{ id: string; filingKey: string; title: string }>;
}
interface FeeSchedule {
  id: string; ruleSetId: string; filingRuleId: string; filingKey: string | null; amountMinor: number | null; currency: string;
  effectiveFrom: string; effectiveTo: string | null; status: string; counselReference: string | null;
}
interface DraftInputs { filingRuleId: string; amountMinor: string; currency: string; effectiveFrom: string; effectiveTo: string; reason: string }
interface ApproveInputs { counselReference: string; amountMinor: string; reason: string }

const RULE_SETS = "/api/admin/filing-rule-sets";
const FEES = "/api/admin/mspv/filing-fee-schedules";
const blankOrNumber = (value: string) => value.trim() === "" ? null : Number(value);
function P({ k, vars, fallback }: { k: string; vars?: Record<string, string>; fallback?: string }) { return <GuidanceText k={k} vars={vars} audience="admin" fallback={fallback} />; }
function Field({ id, k, children }: { id: string; k: string; children: ReactNode }) {
  return <div><Label htmlFor={id}><P k={k} /></Label>{children}</div>;
}

function DraftForm({ ruleSet, saved }: { ruleSet: RuleSet; saved: () => Promise<void> }) {
  const form = useForm<DraftInputs>({ defaultValues: { filingRuleId: ruleSet.rules[0]?.id ?? "", amountMinor: "", currency: "USD", effectiveFrom: "", effectiveTo: "", reason: "" } });
  const create = useMutation({
    mutationFn: async (values: DraftInputs) => (await apiRequest("POST", FEES, {
      ruleSetId: ruleSet.id, filingRuleId: values.filingRuleId, amountMinor: blankOrNumber(values.amountMinor),
      currency: values.currency.trim(), effectiveFrom: values.effectiveFrom, effectiveTo: values.effectiveTo.trim() === "" ? null : values.effectiveTo,
      reason: values.reason,
    })).json(),
    onSuccess: async () => { form.reset({ ...form.getValues(), amountMinor: "", reason: "" }); await saved(); },
  });
  return <form className="space-y-3 border-t pt-4" data-testid="fee-schedule-draft" onSubmit={form.handleSubmit(values => create.mutate(values))}>
    <h2 className="text-lg font-semibold"><P k="filing.fee.admin.create" fallback="Record a draft fee row" /></h2>
    <RecordsError error={create.error} />
    <div className="grid gap-3 sm:grid-cols-2">
      <Field id="fee-filingRuleId" k="filing.fee.field.filing_rule_id">
        <select id="fee-filingRuleId" data-testid="fee-filingRuleId" className="min-h-11 w-full rounded border bg-background px-3 text-sm" {...form.register("filingRuleId")}>
          {ruleSet.rules.map(rule => <option key={rule.id} value={rule.id}>{rule.title} ({rule.filingKey})</option>)}
        </select>
      </Field>
      <Field id="fee-amountMinor" k="filing.fee.field.amount_minor">
        <Input id="fee-amountMinor" data-testid="fee-amountMinor" type="number" min={0} step={1} {...form.register("amountMinor")} />
      </Field>
      <Field id="fee-currency" k="filing.fee.field.currency">
        <Input id="fee-currency" data-testid="fee-currency" required maxLength={3} {...form.register("currency")} />
      </Field>
      <Field id="fee-effectiveFrom" k="filing.fee.field.effective_from">
        <Input id="fee-effectiveFrom" data-testid="fee-effectiveFrom" type="date" required {...form.register("effectiveFrom")} />
      </Field>
      <Field id="fee-effectiveTo" k="filing.fee.field.effective_to">
        <Input id="fee-effectiveTo" data-testid="fee-effectiveTo" type="date" {...form.register("effectiveTo")} />
      </Field>
      <Field id="fee-reason" k="filing.field.reason">
        <Input id="fee-reason" data-testid="fee-reason" required {...form.register("reason")} />
      </Field>
    </div>
    <Button type="submit" disabled={create.isPending || !ruleSet.rules.length}><P k="filing.fee.admin.create_action" fallback="Save draft fee row" /></Button>
    {create.isSuccess ? <p role="status"><P k="filing.saved" /></p> : null}
  </form>;
}

function ApproveForm({ row, saved }: { row: FeeSchedule; saved: () => Promise<void> }) {
  const form = useForm<ApproveInputs>({ defaultValues: { counselReference: "", amountMinor: row.amountMinor == null ? "" : String(row.amountMinor), reason: "" } });
  const approve = useMutation({
    mutationFn: async (values: ApproveInputs) => (await apiRequest("POST", `${FEES}/${encodeURIComponent(row.id)}/approve`, {
      counselReference: values.counselReference, amountMinor: blankOrNumber(values.amountMinor), reason: values.reason,
    })).json(),
    onSuccess: saved,
  });
  return <form className="space-y-2" data-testid={`fee-approve-${row.id}`} onSubmit={form.handleSubmit(values => approve.mutate(values))}>
    <RecordsError error={approve.error} />
    <div className="grid gap-3 sm:grid-cols-3">
      <Field id={`fee-${row.id}-counselReference`} k="filing.rules.field.counsel_reference">
        <Input id={`fee-${row.id}-counselReference`} required {...form.register("counselReference")} />
      </Field>
      <Field id={`fee-${row.id}-amountMinor`} k="filing.fee.field.amount_minor">
        <Input id={`fee-${row.id}-amountMinor`} type="number" min={0} step={1} {...form.register("amountMinor")} />
      </Field>
      <Field id={`fee-${row.id}-reason`} k="filing.field.reason">
        <Input id={`fee-${row.id}-reason`} required {...form.register("reason")} />
      </Field>
    </div>
    <Button type="submit" disabled={approve.isPending}><P k="filing.fee.admin.approve_action" fallback="Approve this fee row" /></Button>
  </form>;
}

export default function FeeSchedules() {
  const qc = useQueryClient(), [selected, setSelected] = useState("");
  const guidance = useGuidance(["filing.fee.admin.heading"], { audience: "admin" });
  const ruleSets = useQuery<{ ruleSets: RuleSet[] }>({ queryKey: [RULE_SETS], queryFn: async () => (await apiRequest("GET", RULE_SETS)).json() });
  const fees = useQuery<{ feeSchedules: FeeSchedule[] }>({
    queryKey: [FEES, selected], enabled: Boolean(selected),
    queryFn: async () => (await apiRequest("GET", `${FEES}?ruleSetId=${encodeURIComponent(selected)}`)).json(),
  });
  const saved = async () => { await qc.invalidateQueries({ queryKey: [FEES] }); };
  const ruleSet = ruleSets.data?.ruleSets.find(row => row.id === selected);
  const ruleTitle = (id: string) => ruleSet?.rules.find(rule => rule.id === id)?.title ?? id;
  return <><PageHeader title={guidanceBody(guidance, "filing.fee.admin.heading", "Filing fee schedules")} /><PageBody>
    <div className="min-w-0 space-y-4" data-testid="fee-schedules-page">
      <p className="text-sm"><P k="filing.fee.what" /></p>
      <p className="text-sm"><Link href="/admin/filing-rules" className="underline" data-testid="fee-holiday-link"><P k="filing.fee.admin.holiday_link" fallback="Holiday calendars, which move a due date off weekends and holidays, are recorded and approved in the Holiday calendars section of Filing rules." /></Link></p>
      <RecordsError error={ruleSets.error || fees.error} />
      {ruleSets.isPending ? <p role="status"><P k="filing.loading" /></p> : null}
      <Label htmlFor="fee-rule-set"><P k="filing.rules.pack.choose" /></Label>
      <select id="fee-rule-set" data-testid="fee-rule-set" className="min-h-11 w-full rounded border bg-background px-3 text-sm"
        value={selected} onChange={event => setSelected(event.target.value)}>
        <option value=""><P k="filing.rules.pack.none" /></option>
        {ruleSets.data?.ruleSets.map(row => <option key={row.id} value={row.id}>{row.title} ({row.jurisdictionCode}, {row.legalForm}, {row.version})</option>)}
      </select>
      {ruleSet ? <section className="space-y-3" data-testid="fee-schedule-list">
        {fees.data && !fees.data.feeSchedules.length ? <p><P k="filing.fee.admin.none" /></p> : null}
        <ul className="divide-y">{fees.data?.feeSchedules.map(row => <li key={row.id} className="space-y-2 py-3 text-sm" data-testid={`fee-schedule-${row.id}`}>
          <p className="font-medium">{ruleTitle(row.filingRuleId)}</p>
          <p><P k={`filing.rules.status.${row.status}`} /></p>
          <p>{row.amountMinor == null ? <P k="filing.fee.not_recorded" /> : <P k="filing.fee.ui.recorded" vars={{ amount: String(row.amountMinor), currency: row.currency }} />}</p>
          <p><P k="filing.fee.field.effective_from" />: <span className="font-mono">{row.effectiveFrom}</span>
            {row.effectiveTo ? <>, <P k="filing.fee.field.effective_to" />: <span className="font-mono">{row.effectiveTo}</span></> : null}</p>
          {row.counselReference ? <p><P k="filing.rules.field.counsel_reference" />: {row.counselReference}</p> : null}
          {row.status === "draft" ? <ApproveForm row={row} saved={saved} /> : null}
        </li>)}</ul>
        <DraftForm key={`draft:${ruleSet.id}`} ruleSet={ruleSet} saved={saved} />
      </section> : null}
    </div>
  </PageBody></>;
}
