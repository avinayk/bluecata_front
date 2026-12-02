import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "@/lib/queryClient";
import { GuidanceText } from "@/lib/guidance";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { panelCan, type AdminPanelProps } from "./adminPanelSlots";
import { SpvSpreadsheetDownload } from "../SpvSpreadsheetDownload";

export function RecordsError({ error }: { error: unknown }) {
  const payload = error instanceof ApiError ? error.payload as { guidanceKey?: string } | null : null;
  return error ? <p role="alert" className="text-sm text-destructive"><GuidanceText k={payload?.guidanceKey ?? "filing.unavailable"} /></p> : null;
}
function P({ k, vars }: { k: string; vars?: Record<string, string | number> }) { return <GuidanceText k={k} audience="partner" vars={vars} />; }
interface FormationFact { id: string; formation_date: string; fiscal_year_end: string; evidence_ref: string; }
interface FormationInputs { formationDate: string; fiscalYearEnd: string; evidenceRef: string; reason: string; }
interface Inventory {
  fields: Record<string, unknown>; fieldSources: Record<string, string>; missing: string[]; checklistGuidanceKeys: string[];
}
/** W4 G4 (LD-W4-10, LD-W4-B16): an approved fee in its own currency, or the named blank with its reason. */
export type FeeView =
  | { state: "recorded"; amountMinor: number; currency: string; scheduleId: string }
  | { state: "not_recorded"; reason: string; guidanceKey: string };
interface Obligation {
  id: string; title: string; filing_key: string; guidance_key: string; period_key: string; due_at: string;
  state: string; status: string; filed_reference: string | null; prepared: Inventory | null;
  /* W4 G4: absent on a server without the Wave 4 filing read. */
  fee?: FeeView; provisional?: { reason: string; calendarKey: string; dueYear: number; guidanceKey: string } | null;
}
interface FilingsView {
  obligations: Obligation[]; pendingRules: Array<{ ruleId: string; title: string; reason: string; missingSourceGuidanceKey: string }>;
  skipped: string | null; earlierPeriods: Array<{ periodKey: string; endsAt: string }>; jobsOff: boolean;
  ruleSet?: { rules: Array<{ trigger: string }> } | null; vehicleFilingFee?: FeeView;
}
interface AnchorFact {
  id: string; anchorKind: string; offeringRef: string; stateCode: string | null; civilDate: string; evidenceRef: string;
  supersededFactId: string | null; changedAt: string; current: boolean;
}
interface AnchorInputs { offeringRef: string; stateCode: string; civilDate: string; evidenceRef: string; reason: string; }
/** A stored preparation is shown only when it is an inventory; a provisional marker alone is not a preparation. */
const isInventory = (value: unknown): value is Inventory =>
  !!value && typeof value === "object" && typeof (value as Inventory).fields === "object" && (value as Inventory).fields !== null;
const STATE_GUIDANCE: Record<string, string> = {
  upcoming: "filing.state.upcoming", prepared: "filing.prepared", overdue: "filing.overdue",
  filed_offline: "filing.filed_offline", waived: "filing.waived", superseded: "filing.superseded",
};

/** The fee beside an obligation, or "fee not recorded" with the reason; the Wind-down panel shows the same line. */
export function FeeLine({ fee, testId }: { fee: FeeView; testId: string }) {
  return fee.state === "recorded"
    ? <p className="text-sm" data-testid={testId}><P k="filing.fee.ui.recorded" vars={{ amount: String(fee.amountMinor), currency: fee.currency }} /></p>
    : <p className="text-sm" data-testid={testId}><P k="filing.fee.not_recorded" /> <P k={`filing.fee.reason.${fee.reason}`} /></p>;
}

export function FormationFactsSection(props: AdminPanelProps) { return <FormationFactsBody key={props.spvId} {...props} />; }
function FormationFactsBody(props: AdminPanelProps) {
  const qc = useQueryClient(), base = `/api/partner/me/spv/${encodeURIComponent(props.spvId)}`;
  const query = useQuery<{ fact: FormationFact | null; unverifiedPrefill: string | null }>({
    queryKey: [base, "formation-facts"], queryFn: async () => (await apiRequest("GET", `${base}/formation-facts`)).json(),
  });
  const form = useForm<FormationInputs>({ defaultValues: { formationDate: "", fiscalYearEnd: "", evidenceRef: "", reason: "" } });
  const save = useMutation({
    mutationFn: async (values: FormationInputs) => (await apiRequest("PUT", `${base}/formation-facts`, values)).json(),
    onSuccess: async () => {
      form.reset();
      await Promise.all(["formation-facts", "filings"].map(key => qc.invalidateQueries({ queryKey: [base, key] })));
      props.onChanged?.();
    },
  });
  return <section className="min-w-0 space-y-3" data-testid="formation-facts-section">
    <h3 className="text-base font-semibold"><P k="filing.formation_fact.heading" /></h3>
    <p className="text-sm"><P k="filing.formation_fact.help" /></p>
    {query.isPending ? <p role="status"><P k="filing.loading" /></p> : null}
    <RecordsError error={query.error || save.error} />
    {query.data?.fact ? <dl className="grid gap-2 text-sm sm:grid-cols-2" data-testid="formation-facts-recorded">
      <dt><P k="filing.field.formation_date" /></dt><dd>{query.data.fact.formation_date}</dd>
      <dt><P k="filing.field.fiscal_year_end" /></dt><dd>{query.data.fact.fiscal_year_end}</dd>
      <dt><P k="filing.field.evidence" /></dt><dd className="break-words">{query.data.fact.evidence_ref}</dd>
    </dl> : query.isSuccess ? <p><P k="filing.formation_fact_required" /></p> : null}
    {query.data?.unverifiedPrefill ? <p className="text-sm" data-testid="formation-unverified"><P k="filing.formation_fact.unverified_prefill" /> {query.data.unverifiedPrefill}</p> : null}
    {panelCan(props, "formation_facts") ? <Form {...form}><form onSubmit={form.handleSubmit(values => save.mutate(values))} className="space-y-3" data-testid="formation-facts-form">
      <div className="grid gap-3 sm:grid-cols-2">
        {(["formationDate", "fiscalYearEnd", "evidenceRef", "reason"] as const).map((field, index) => <div key={field}>
          <Label htmlFor={`formation-${field}`}><P k={["filing.field.formation_date", "filing.field.fiscal_year_end", "filing.field.evidence", "filing.field.reason"][index]} /></Label>
          <Input id={`formation-${field}`} data-testid={`formation-${field}`} type={field === "formationDate" ? "date" : "text"} required {...form.register(field)}
            pattern={field === "fiscalYearEnd" ? "\\d{2}-\\d{2}" : undefined} />
        </div>)}
      </div>
      <Button type="submit" disabled={save.isPending}><P k="filing.formation_fact.save" /></Button>
      {save.isSuccess ? <p role="status"><P k="filing.saved" /></p> : null}
    </form></Form> : null}
  </section>;
}

function PreparedInventory({ inventory, businessNumber, dismiss }: { inventory: Inventory; businessNumber?: string | null; dismiss: () => void }) {
  return <section className="space-y-3 rounded border p-3" data-testid="filing-prepared-inventory">
    <h4 className="font-medium"><P k="filing.prepared" /></h4>
    {inventory.checklistGuidanceKeys.map(key => <p className="text-sm" key={key}><P k={key} /></p>)}
    <dl className="grid min-w-0 gap-2 text-sm sm:grid-cols-2">
      {Object.entries(inventory.fields).map(([key, value]) => <div key={key} className="min-w-0">
        <dt className="font-medium"><P k={`filing.inventory.${key}`} /></dt>
        <dd className="whitespace-pre-wrap break-words">{value === null ? <P k="filing.named_blank" vars={{ field: key }} /> : typeof value === "string" ? value : JSON.stringify(value, null, 2)}</dd>
        <dd className="break-words font-mono text-xs">{inventory.fieldSources[key]}</dd>
      </div>)}
    </dl>
    {inventory.missing.length ? <p className="text-sm"><P k="filing.missing" /> {inventory.missing.join(", ")}</p> : null}
    {businessNumber ? <div data-testid="filing-ephemeral-bn"><p><P k="filing.bn_read_logged" /></p><output className="font-mono">{businessNumber}</output></div> : null}
    <Button type="button" variant="outline" onClick={dismiss}><P k="filing.dismiss_preparation" /></Button>
  </section>;
}

function ObligationRow({ row, base, canWrite, refresh }: { row: Obligation; base: string; canWrite: boolean; refresh: () => Promise<void> }) {
  const form = useForm({ defaultValues: { filedReference: "", registryCompanyKey: "", reason: "" } });
  const [storedVisible, setStoredVisible] = useState(false);
  const prepare = useMutation<{ prepared: Inventory; ephemeralFields: { business_number: string | null } }>({
    gcTime: 0, mutationFn: async () => (await apiRequest("POST", `${base}/filings/${encodeURIComponent(row.id)}/prepare`, {})).json(), onSuccess: refresh,
  });
  const resetPreparation = prepare.reset;
  useEffect(() => () => resetPreparation(), [resetPreparation]);
  const record = useMutation({
    mutationFn: async (action: "file-offline" | "waive") => {
      const values = form.getValues();
      const body = action === "waive" ? { reason: values.reason } : { ...values, registryCompanyKey: values.registryCompanyKey || null };
      return (await apiRequest("POST", `${base}/filings/${encodeURIComponent(row.id)}/${action}`, body)).json();
    },
    onSuccess: async () => { prepare.reset(); form.reset(); await refresh(); },
  });
  const writable = canWrite && !["filed_offline", "waived", "superseded"].includes(row.status);
  const stored = isInventory(row.prepared) ? row.prepared : null;
  const prepared = prepare.data?.prepared ?? (storedVisible ? stored : null);
  return <li className="min-w-0 space-y-3 border-b py-4" data-testid={`filing-${row.id}`}>
    <div className="flex flex-wrap justify-between gap-2">
      <h3 className="text-sm font-semibold">{row.title}</h3>
      <span className="text-sm"><P k={STATE_GUIDANCE[row.state] ?? "filing.unavailable"} /></span>
    </div>
    <p className="text-sm"><P k="filing.period_due" vars={{ period: row.period_key, due: row.due_at }} /></p>
    {row.provisional ? <p className="text-sm" data-testid={`filing-provisional-${row.id}`}><P k={row.provisional.guidanceKey} /></p> : null}
    {row.fee ? <FeeLine fee={row.fee} testId={`filing-fee-${row.id}`} /> : null}
    <p className="text-sm"><P k={row.guidance_key} /></p>
    {row.filed_reference ? <p className="break-words text-sm">{row.filed_reference}</p> : null}
    <RecordsError error={prepare.error || record.error} />
    {writable ? <Button variant="outline" onClick={() => prepare.mutate()} disabled={prepare.isPending || record.isPending} data-testid={`prepare-${row.id}`}><P k="filing.prepare" /></Button> : null}
    {stored && !prepared ? <Button variant="outline" onClick={() => setStoredVisible(true)}><P k="filing.view_preparation" /></Button> : null}
    {prepared ? <PreparedInventory inventory={prepared} businessNumber={prepare.data?.ephemeralFields.business_number}
      dismiss={() => { prepare.reset(); setStoredVisible(false); }} /> : null}
    {writable ? <Form {...form}><form className="space-y-3" onSubmit={form.handleSubmit(() => record.mutate("file-offline"))}>
      <div className="grid gap-3 sm:grid-cols-3">
        {(["filedReference", "registryCompanyKey", "reason"] as const).map((field, index) => <div key={field}>
          <Label htmlFor={`${row.id}-${field}`}><P k={["filing.field.reference", "filing.field.registry_key", "filing.field.reason"][index]} /></Label>
          <Input id={`${row.id}-${field}`} data-testid={`${row.id}-${field}`} {...form.register(field, field === "reason" ? { required: true } : {})} />
        </div>)}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={record.isPending || prepare.isPending || !form.watch("filedReference").trim()}><P k="filing.record_offline" /></Button>
        <Button type="button" variant="outline" disabled={record.isPending || prepare.isPending} onClick={form.handleSubmit(() => record.mutate("waive"))}><P k="filing.waive" /></Button>
      </div>
    </form></Form> : null}
  </li>;
}

/** W4 G4 (LD-W4-02): first-sale facts per offering and state; a fact for the same offering and state replaces the earlier one. */
function FilingAnchorsSection({ props, base, refresh }: { props: AdminPanelProps; base: string; refresh: () => Promise<void> }) {
  const qc = useQueryClient();
  const query = useQuery<{ facts: AnchorFact[] }>({
    queryKey: [base, "filing-anchors"], queryFn: async () => (await apiRequest("GET", `${base}/filing-anchors`)).json(),
  });
  const form = useForm<AnchorInputs>({ defaultValues: { offeringRef: "", stateCode: "", civilDate: "", evidenceRef: "", reason: "" } });
  const save = useMutation({
    mutationFn: async (values: AnchorInputs) => (await apiRequest("POST", `${base}/filing-anchors`, {
      anchorKind: "first_sale", offeringRef: values.offeringRef, stateCode: values.stateCode.trim() || null,
      civilDate: values.civilDate, evidenceRef: values.evidenceRef, reason: values.reason,
    })).json(),
    onSuccess: async () => { form.reset(); await qc.invalidateQueries({ queryKey: [base, "filing-anchors"] }); await refresh(); },
  });
  const fields = [
    ["offeringRef", "filing.anchor.ui.offering", "text", true], ["stateCode", "filing.anchor.ui.state", "text", false],
    ["civilDate", "filing.anchor.ui.date", "date", true], ["evidenceRef", "filing.field.evidence", "text", true], ["reason", "filing.field.reason", "text", true],
  ] as const;
  return <section className="min-w-0 space-y-3" data-testid="filing-anchors-section">
    <h3 className="text-base font-semibold"><P k="filing.anchor.ui.heading" /></h3>
    <p className="text-sm"><P k="filing.anchor.what" /></p>
    <RecordsError error={query.error || save.error} />
    {query.isSuccess && !query.data.facts.length ? <p className="text-sm"><P k="filing.anchor.ui.none" /></p> : null}
    {query.data?.facts.length ? <ul className="divide-y text-sm">{query.data.facts.map(fact => <li key={fact.id} className="min-w-0 py-2" data-testid={`filing-anchor-${fact.id}`}>
      <p className="break-words font-medium">{fact.offeringRef} {fact.stateCode ?? <P k="filing.anchor.ui.federal" />}</p>
      <p>{fact.civilDate} <P k={fact.current ? "filing.anchor.ui.current" : "filing.anchor.ui.replaced"} /></p>
      <p className="break-words font-mono text-xs">{fact.evidenceRef}</p>
    </li>)}</ul> : null}
    {panelCan(props, "formation_facts") ? <Form {...form}><form onSubmit={form.handleSubmit(values => save.mutate(values))} className="space-y-3" data-testid="filing-anchor-form">
      <div className="grid gap-3 sm:grid-cols-2">{fields.map(([field, label, type, required]) => <div key={field}>
        <Label htmlFor={`anchor-${field}`}><P k={label} /></Label>
        <Input id={`anchor-${field}`} data-testid={`anchor-${field}`} type={type} required={required} {...form.register(field)}
          pattern={field === "stateCode" ? "[A-Za-z]{2}" : undefined} maxLength={field === "stateCode" ? 2 : undefined} />
      </div>)}</div>
      <Button type="submit" disabled={save.isPending}><P k="filing.anchor.ui.save" /></Button>
      {save.isSuccess ? <p role="status"><P k="filing.saved" /></p> : null}
    </form></Form> : null}
  </section>;
}

export default function FilingsPanel(props: AdminPanelProps) { return <FilingsBody key={props.spvId} {...props} />; }
function FilingsBody(props: AdminPanelProps) {
  const qc = useQueryClient(), base = `/api/partner/me/spv/${encodeURIComponent(props.spvId)}`;
  const list = useQuery<FilingsView>({ queryKey: [base, "filings"], queryFn: async () => (await apiRequest("GET", `${base}/filings`)).json() });
  const refresh = async () => {
    await Promise.all(["filings", "minute-book"].map(key => qc.invalidateQueries({ queryKey: [base, key] })));
    props.onChanged?.();
  };
  return <section className="min-w-0 space-y-4" data-testid="filings-panel">
    <h2 className="text-lg font-semibold"><P k="filing.heading" /></h2>
    <p className="text-sm"><P k="filing.what" /></p>
    {list.isSuccess ? <SpvSpreadsheetDownload url={`${base}/filings.csv`} filename={`filings-${props.spvId}.csv`} testid="filings-sheet" note="rows" /> : null}
    {list.isPending ? <p role="status"><P k="filing.loading" /></p> : null}
    <RecordsError error={list.error} />
    {list.data?.jobsOff ? <p role="status" className="text-sm"><P k="filing.jobs_off" /></p> : null}
    {list.data?.skipped ? <p className="text-sm"><P k={list.data.skipped === "no_formation_fact" ? "filing.formation_fact_required" : "filing.rules.not_approved"} /></p> : null}
    {list.isSuccess && !list.data.obligations.length ? <p className="text-sm"><P k="filing.none" /></p> : null}
    {list.data?.vehicleFilingFee ? <div className="space-y-1" data-testid="filing-plan-fee">
      <p className="text-sm font-medium"><P k="filing.fee.ui.plan_fee" /></p>
      <FeeLine fee={list.data.vehicleFilingFee} testId="filing-plan-fee-line" />
    </div> : null}
    <ul>{list.data?.obligations.map(row => <ObligationRow key={row.id} row={row} base={base} canWrite={panelCan(props, "filings")} refresh={refresh} />)}</ul>
    {list.data?.pendingRules.length ? <section className="space-y-2">
      <h3 className="text-base font-medium"><P k="filing.pending.heading" /></h3>
      <ul className="space-y-2">{list.data.pendingRules.map(row => <li key={row.ruleId} data-testid={`filing-pending-${row.ruleId}`} className="text-sm">
        <p className="font-medium">{row.title}</p><p><P k={row.missingSourceGuidanceKey} /></p>
      </li>)}</ul>
    </section> : null}
    {list.data?.ruleSet?.rules.some(rule => rule.trigger === "first_sale") ? <FilingAnchorsSection props={props} base={base} refresh={refresh} /> : null}
    {list.data?.earlierPeriods.length ? <section className="text-sm">
      <p><P k="filing.before_platform_records" /></p>
      <ul>{list.data.earlierPeriods.map(row => <li key={row.periodKey}>{row.periodKey}: {row.endsAt}</li>)}</ul>
    </section> : null}
  </section>;
}
