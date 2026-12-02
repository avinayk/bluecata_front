/**
 * MSPV Wave 1 · G5 · W1-14 · /admin/managed-fees
 *
 * The administrator's record of managed vehicle fees. Payment happens outside
 * the platform, so this page holds no payment control: an administrator records
 * the settlement of a charge with the reference of the payment and a reason,
 * records an early exit or a manual charge, and records a disbursement. Each
 * action needs a reason and is kept in the audit record. Every sentence comes
 * from a guidance record.
 */
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageBody, PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { guidanceBody, useGuidance } from "@/lib/guidance";
import { GuidanceBlock, GuidanceTitle, ManagedErrorText, managedJson, money } from "@/components/partner/managed/managedApi";
import { ChargesTable, type FeeChargeRow } from "@/components/partner/managed/FeesPanel";

interface AdminFeesView {
  ok: boolean;
  charges: Array<FeeChargeRow & { spvId: string }>;
  disbursements: Array<{ id: string; spv_id: string; description: string; amount_minor: number; currency: string; incurred_at: string; evidence_ref: string | null }>;
  vehicles: Array<{ id: string; name: string; currency: string }>;
}

function SettleForm({ chargeId, onDone }: { chargeId: string; onDone: () => void }) {
  const [outcome, setOutcome] = useState("settled");
  const [externalReference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const save = useMutation({
    mutationFn: () => managedJson("POST", `/api/admin/managed-fees/charges/${chargeId}/settle`, { outcome, externalReference, reason }),
    onSuccess: onDone,
  });
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  return (
    <form onSubmit={submit} className="mt-1 flex flex-wrap items-end gap-2" data-testid={`settle-form-${chargeId}`}>
      <label className="text-xs"><span className="block">Outcome</span>
        <select className="h-8 rounded-md border px-2 text-sm" value={outcome} onChange={(e) => setOutcome(e.target.value)} data-testid={`settle-outcome-${chargeId}`}>
          <option value="settled">Settled</option><option value="waived">Waived</option>
        </select>
      </label>
      <label className="text-xs"><span className="block">Reference</span><Input className="h-8" value={externalReference} onChange={(e) => setReference(e.target.value)} data-testid={`settle-reference-${chargeId}`} /></label>
      <label className="text-xs"><span className="block">Reason</span><Input className="h-8" value={reason} onChange={(e) => setReason(e.target.value)} data-testid={`settle-reason-${chargeId}`} /></label>
      <Button type="submit" size="sm" disabled={save.isPending} data-testid={`settle-submit-${chargeId}`}>Record settlement</Button>
      {save.isError ? <ManagedErrorText error={save.error} /> : null}
    </form>
  );
}

function ChargeForm({ vehicles, onDone }: { vehicles: AdminFeesView["vehicles"]; onDone: () => void }) {
  const [spvId, setSpvId] = useState("");
  const [kind, setKind] = useState("early_exit");
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const save = useMutation({
    mutationFn: () => managedJson("POST", "/api/admin/managed-fees/charges", {
      spvId, kind, reason, ...(kind === "manual" ? { amountMinor: Number(amount), reference } : {}),
    }),
    onSuccess: onDone,
  });
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  return (
    <form onSubmit={submit} className="space-y-2" data-testid="charge-form">
      <GuidanceBlock k="managed_fees.admin.early_exit" />
      <GuidanceBlock k="managed_fees.admin.manual" />
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs"><span className="block">Vehicle</span>
          <select className="h-9 rounded-md border px-2 text-sm" value={spvId} onChange={(e) => setSpvId(e.target.value)} data-testid="charge-vehicle">
            <option value="" />
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </label>
        <label className="text-xs"><span className="block">Kind</span>
          <select className="h-9 rounded-md border px-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value)} data-testid="charge-kind">
            <option value="early_exit">Early exit</option><option value="manual">Manual charge</option>
          </select>
        </label>
        {kind === "manual" ? (
          <>
            <label className="text-xs"><span className="block">Amount in minor units</span><Input className="h-9" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="charge-amount" /></label>
            <label className="text-xs"><span className="block">Reference</span><Input className="h-9" value={reference} onChange={(e) => setReference(e.target.value)} data-testid="charge-reference" /></label>
          </>
        ) : null}
        <label className="text-xs"><span className="block">Reason</span><Input className="h-9" value={reason} onChange={(e) => setReason(e.target.value)} data-testid="charge-reason" /></label>
        <Button type="submit" size="sm" disabled={save.isPending} data-testid="charge-submit">Record charge</Button>
      </div>
      {save.isError ? <ManagedErrorText error={save.error} /> : null}
    </form>
  );
}

function DisbursementForm({ vehicles, onDone }: { vehicles: AdminFeesView["vehicles"]; onDone: () => void }) {
  const [f, setF] = useState({ spvId: "", payerKind: "partner", payerId: "", description: "", amountMinor: "", currency: "USD", incurredAt: "", evidenceRef: "", reason: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const save = useMutation({
    mutationFn: () => managedJson("POST", "/api/admin/managed-fees/disbursements", { ...f, amountMinor: Number(f.amountMinor), evidenceRef: f.evidenceRef || null }),
    onSuccess: onDone,
  });
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  const field = (label: string, k: keyof typeof f, id: string) => (
    <label className="text-xs"><span className="block">{label}</span><Input className="h-9" value={f[k]} onChange={set(k)} data-testid={id} /></label>
  );
  return (
    <form onSubmit={submit} className="space-y-2" data-testid="disbursement-form">
      <GuidanceBlock k="managed_fees.statement.disbursements" />
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs"><span className="block">Vehicle</span>
          <select className="h-9 rounded-md border px-2 text-sm" value={f.spvId} onChange={set("spvId")} data-testid="disbursement-vehicle">
            <option value="" />{vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </label>
        <label className="text-xs"><span className="block">Paid by</span>
          <select className="h-9 rounded-md border px-2 text-sm" value={f.payerKind} onChange={set("payerKind")} data-testid="disbursement-payer-kind">
            <option value="partner">Partner</option><option value="founder_company">Founder company</option><option value="vehicle">Vehicle</option>
          </select>
        </label>
        {field("Payer id", "payerId", "disbursement-payer-id")}
        {field("Description", "description", "disbursement-description")}
        {field("Amount in minor units", "amountMinor", "disbursement-amount")}
        {field("Currency", "currency", "disbursement-currency")}
        {field("Date incurred", "incurredAt", "disbursement-date")}
        {field("Evidence reference", "evidenceRef", "disbursement-evidence")}
        {field("Reason", "reason", "disbursement-reason")}
        <Button type="submit" size="sm" disabled={save.isPending} data-testid="disbursement-submit">Record disbursement</Button>
      </div>
      {save.isError ? <ManagedErrorText error={save.error} /> : null}
    </form>
  );
}

export default function AdminManagedFees() {
  const qc = useQueryClient();
  const view = useQuery<AdminFeesView>({ queryKey: ["/api/admin/managed-fees"], queryFn: () => managedJson<AdminFeesView>("GET", "/api/admin/managed-fees") });
  const guide = useGuidance(["managed_fees.admin.what"]);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["/api/admin/managed-fees"] }); };
  const names = new Map((view.data?.vehicles ?? []).map((v) => [v.id, v.name]));
  const open = (view.data?.charges ?? []).filter((c) => c.status === "billable" || c.status === "invoiced");

  return (
    <>
      <PageHeader title="Managed fees" description={guidanceBody(guide, "managed_fees.admin.what")} />
      <PageBody>
        <div className="space-y-6" data-testid="admin-managed-fees">
          <Card className="p-3" data-testid="admin-fees-offline"><GuidanceBlock k="managed_fees.offline.notice" /><div className="mt-2" data-testid="admin-fees-agreed-off-platform"><GuidanceBlock k="managed_fees.agreed_off_platform" /></div></Card>
          <Card className="space-y-2 p-3" data-testid="admin-fees-steps">
            <GuidanceBlock k="managed_fees.admin.plan_step" />
            <GuidanceBlock k="managed_fees.admin.membership_flag_step" />
          </Card>
          {view.isError ? <ManagedErrorText error={view.error} /> : null}
          <section data-testid="admin-fees-open">
            <GuidanceBlock k="managed_fees.settlement.who" />
            {open.map((c) => (
              <Card key={c.id} className="mt-2 p-3" data-testid={`admin-charge-${c.id}`}>
                <p className="text-sm font-semibold">{names.get(c.spvId) ?? c.spvId}</p>
                <ChargesTable charges={[c]} />
                <SettleForm chargeId={c.id} onDone={refresh} />
              </Card>
            ))}
          </section>
          <section data-testid="admin-fees-all">
            <p className="text-sm font-semibold"><GuidanceTitle k="managed_fees.statement.what" /></p>
            <ChargesTable charges={view.data?.charges ?? []} />
            <div className="mt-2"><GuidanceBlock k="managed_fees.overdue.what" /></div>
          </section>
          <Card className="p-3"><ChargeForm vehicles={view.data?.vehicles ?? []} onDone={refresh} /></Card>
          <Card className="p-3"><DisbursementForm vehicles={view.data?.vehicles ?? []} onDone={refresh} /></Card>
          <ul className="list-disc pl-5" data-testid="admin-disbursements">
            {(view.data?.disbursements ?? []).map((d) => <li key={d.id} className="text-sm">{names.get(d.spv_id) ?? d.spv_id}: {d.description}, {money(d.amount_minor, d.currency)}, {d.incurred_at.slice(0, 10)}</li>)}
          </ul>
        </div>
      </PageBody>
    </>
  );
}
