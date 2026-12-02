/**
 * MSPV Wave 1 · G5 · W1-14 · the Fees panel of the Administration tab.
 *
 * Shows the fee plan and its acknowledgement, the charges with their status
 * and overdue days, the statement for a year, disbursements and the carry the
 * engine holds. Settlement is recorded offline by an administrator, so there
 * is no payment control anywhere on this panel: the only actions are to
 * acknowledge the plan, create an invoice document and open it.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { GuidanceText } from "@/lib/guidance";
import { GuidanceBlock, GuidanceTitle, ManagedErrorText, managedJson, money } from "./managedApi";
import { GuidanceHelp } from "@/components/GuidanceHelp";
import type { AdminPanelProps } from "./adminPanelSlots";
import { ApiError } from "@/lib/queryClient";
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { SpvSpreadsheetDownload } from "../SpvSpreadsheetDownload";

export interface FeePlanView {
  id: string; templateKey: string; currency: string; closingAmountMinor: number; anniversaryAmountMinor: number; anniversaryCount: number;
  perEventAmountMinor: number; perInvestorAmountMinor: number; investorThreshold: number; formationFeeMinor: number; formationFeePayer: string | null;
  earlyExitPolicy: string; status: "draft" | "acknowledged" | "superseded"; acknowledgedAt: string | null;
}
export interface FeeChargeRow {
  id: string; triggerKind: string; triggerRef: string; amountMinor: number; currency: string; dueAt: string; status: string; invoiceId: string | null;
  overdue: boolean; daysOverdue: number; reason: string | null;
  settlement: { outcome: string; settledAmountMinor: number; externalReference: string; settledAt: string } | null;
}
interface FeesView {
  ok: boolean; plan: FeePlanView; charges: FeeChargeRow[];
  disbursements: Array<{ id: string; description: string; amountMinor: number; currency: string; incurredAt: string; evidenceRef: string | null }>;
  engineCarry: Array<{ layer: string; carryPct: number }>;
}
interface StatementView {
  ok: boolean;
  statement: { year: number; charges: FeeChargeRow[]; totals: Array<{ currency: string; billedMinor: number; settledMinor: number; waivedMinor: number; outstandingMinor: number }>;
    disbursements: FeesView["disbursements"];
    /* Release 26.98.0: present only on a statement asked for by the fiscal year of the vehicle. */
    basis?: "fiscal"; period?: { start: string; end: string } };
}

/** The charges table, shared by the panel and the administrator page. */
export function ChargesTable({ charges, spvId, onInvoice }: { charges: FeeChargeRow[]; spvId?: string; onInvoice?: (chargeId: string) => void }) {
  return (
    <table className="w-full text-sm" data-testid="fee-charges">
      <thead>
        <tr className="text-left text-xs">
          <th className="py-1 pr-2">Event</th><th className="py-1 pr-2">Amount</th><th className="py-1 pr-2">Due</th><th className="py-1 pr-2">Status</th><th className="py-1 pr-2">Reference</th><th className="py-1" />
        </tr>
      </thead>
      <tbody>
        {charges.map((c) => (
          <tr key={c.id} className="border-t align-top" data-testid={`fee-charge-${c.id}`}>
            <td className="py-1 pr-2"><GuidanceTitle k={`managed_fees.event.${c.triggerKind}`} />{c.reason ? <span className="block text-xs">{c.reason}</span> : null}</td>
            <td className="py-1 pr-2">{money(c.amountMinor, c.currency)}</td>
            <td className="py-1 pr-2">{c.dueAt.slice(0, 10)}</td>
            <td className="py-1 pr-2">
              <GuidanceTitle k={`managed_fees.status.${c.status}`} />
              {c.overdue ? <span className="block text-xs font-semibold" data-testid={`fee-overdue-${c.id}`}>Overdue {c.daysOverdue} days</span> : null}
            </td>
            <td className="py-1 pr-2">{c.settlement ? `${c.settlement.externalReference}, ${c.settlement.settledAt.slice(0, 10)}` : ""}</td>
            <td className="py-1">
              {spvId && c.invoiceId ? (
                <a className="underline" href={`/api/partner/me/spv/${spvId}/fee-charges/${c.id}/invoice.pdf`} data-testid={`fee-invoice-link-${c.id}`}>Invoice</a>
              ) : onInvoice && c.status === "billable" ? (
                <Button size="sm" variant="outline" onClick={() => onInvoice(c.id)} data-testid={`fee-invoice-create-${c.id}`}>Create invoice</Button>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function FeesPanel({ spvId, canWrite, onChanged }: AdminPanelProps) {
  const qc = useQueryClient();
  const key = ["/api/partner/me/spv", spvId, "fees"];
  const view = useQuery<FeesView>({ queryKey: key, queryFn: () => managedJson<FeesView>("GET", `/api/partner/me/spv/${spvId}/fees`) });
  const [year, setYear] = useState(new Date().getUTCFullYear());
  /* Release 26.98.0: the statement by calendar year, as before, or by the fiscal year of the vehicle. The calendar
     request and its key are the ones the panel always used; the fiscal one has a key of its own. The spreadsheet
     button takes the same ending as the request, so the file is for the year and the kind of year shown. */
  const [basis, setBasis] = useState<"calendar" | "fiscal">("calendar");
  const t = usePartnerText(["vehicle.reports.fees_year_type", "vehicle.reports.fees_year_calendar", "vehicle.reports.fees_year_fiscal", "vehicle.reports.fees_fiscal_period", "vehicle.reports.fees_fiscal_unavailable"], true);
  const statementEnding = basis === "fiscal" ? `?year=${year}&basis=fiscal` : `?year=${year}`;
  const statement = useQuery<StatementView>({
    queryKey: basis === "fiscal" ? [...key, "statement", year, "fiscal"] : [...key, "statement", year],
    queryFn: () => managedJson<StatementView>("GET", `/api/partner/me/spv/${spvId}/fee-statement${statementEnding}`),
  });
  /* The period line and the spreadsheet button are drawn only when the last read of the statement succeeded: after
     a read that fails, the tables of an earlier read stay on the screen beside the failure line, and neither the
     period of that earlier answer nor a file is offered with them. */
  const statementRead = statement.data !== undefined && !statement.isError;
  const fiscalPeriod = basis === "fiscal" && statementRead ? statement.data?.statement.period : undefined;
  const fiscalYearUnavailable = statement.error instanceof ApiError && statement.error.code === "FEE_STATEMENT_FISCAL_YEAR_UNAVAILABLE";
  const refresh = () => { void qc.invalidateQueries({ queryKey: key }); onChanged?.(); };
  const acknowledge = useMutation({ mutationFn: () => managedJson("POST", `/api/partner/me/spv/${spvId}/fee-plan/acknowledge`), onSuccess: refresh });
  const invoice = useMutation({ mutationFn: (id: string) => managedJson("POST", `/api/partner/me/spv/${spvId}/fee-charges/${id}/invoice`), onSuccess: refresh });

  if (view.isPending) return null;
  if (view.isError || !view.data) return <ManagedErrorText error={view.error ?? new Error("fees unavailable")} />;
  const { plan, charges, disbursements, engineCarry } = view.data;
  const cur = plan.currency;

  return (
    <div className="space-y-4" data-testid="fees-panel">
      <GuidanceBlock k="managed_fees.plan.what" />
      <Card className="p-3" data-testid="fee-plan">
        <p className="text-sm font-semibold"><GuidanceTitle k={`managed_fees.plan.template.${plan.templateKey}`} /></p>
        <p className="text-sm"><GuidanceText k={`managed_fees.plan.template.${plan.templateKey}`} /></p>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm md:grid-cols-3">
          <div><dt className="text-xs">Closing fee</dt><dd data-testid="plan-closing">{money(plan.closingAmountMinor, cur)}</dd></div>
          <div><dt className="text-xs">Anniversary fee</dt><dd data-testid="plan-anniversary">{money(plan.anniversaryAmountMinor, cur)}</dd></div>
          <div><dt className="text-xs">Anniversaries</dt><dd>{plan.anniversaryCount}</dd></div>
          <div><dt className="text-xs">Per investor above threshold</dt><dd>{money(plan.perInvestorAmountMinor, cur)}</dd></div>
          <div><dt className="text-xs">Investor threshold</dt><dd>{plan.investorThreshold}</dd></div>
          {plan.formationFeeMinor > 0 ? <div><dt className="text-xs"><GuidanceTitle k="managed_fees.plan.formation" /></dt><dd data-testid="plan-formation">{money(plan.formationFeeMinor, cur)}</dd></div> : null}
        </dl>
        <div className="mt-2" data-testid="fee-carry">
          <GuidanceBlock k="managed_fees.carry.engine" />
          {engineCarry.length === 0 ? null : (
            <ul className="list-disc pl-5 text-sm">{engineCarry.map((c) => <li key={c.layer}>{c.layer.replace(/_/g, " ")}: {c.carryPct}%</li>)}</ul>
          )}
        </div>
        {plan.status === "acknowledged" ? (
          <p className="mt-2 text-sm" data-testid="plan-acknowledged"><GuidanceText k="managed_fees.plan.acknowledged" /> {plan.acknowledgedAt?.slice(0, 10)}</p>
        ) : (
          <div className="mt-2 space-y-1" data-testid="plan-acknowledge">
            <GuidanceBlock k="managed_fees.plan.acknowledge_first" />
            {canWrite ? <Button size="sm" onClick={() => acknowledge.mutate()} disabled={acknowledge.isPending} data-testid="plan-acknowledge-button">Acknowledge the plan</Button> : null}
            {acknowledge.isError ? <ManagedErrorText error={acknowledge.error} /> : null}
          </div>
        )}
      </Card>

      <section className="rounded-md border p-3" data-testid="fees-offline-notice"><GuidanceBlock k="managed_fees.offline.notice" /><div className="mt-2" data-testid="fees-agreed-off-platform"><GuidanceHelp k="managed_fees.agreed_off_platform" label="About fees agreed off the platform" audience="partner" /></div></section>

      <section>
        <GuidanceBlock k="managed_fees.overdue.what" />
        {charges.length === 0 ? <p className="text-sm"><GuidanceText k="managed_fees.none" /></p> : (
          <ChargesTable charges={charges} spvId={spvId} onInvoice={canWrite ? (id) => invoice.mutate(id) : undefined} />
        )}
        {invoice.isError ? <ManagedErrorText error={invoice.error} /> : null}
        <div className="mt-2"><GuidanceBlock k="managed_fees.invoice.what" /></div>
      </section>

      <section data-testid="fee-statement">
        <GuidanceBlock k="managed_fees.statement.what" />
        <label className="mt-1 block text-xs">
          <span className="block">Year</span>
          <select className="h-9 rounded-md border px-2 text-sm" value={year} onChange={(e) => setYear(Number(e.target.value))} data-testid="statement-year">
            {Array.from({ length: 6 }, (_, i) => new Date().getUTCFullYear() - 3 + i).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <label className="mt-1 block text-xs">
          <span className="block">{t.body("vehicle.reports.fees_year_type")}</span>
          <select className="h-9 max-w-full rounded-md border px-2 text-sm" value={basis} onChange={(e) => setBasis(e.target.value === "fiscal" ? "fiscal" : "calendar")} data-testid="statement-basis">
            <option value="calendar">{t.body("vehicle.reports.fees_year_calendar")}</option>
            <option value="fiscal">{t.body("vehicle.reports.fees_year_fiscal")}</option>
          </select>
        </label>
        {fiscalPeriod ? (
          <p className="text-xs" data-testid="statement-period">{t.body("vehicle.reports.fees_fiscal_period", { start: fiscalPeriod.start, end: fiscalPeriod.end, year })}</p>
        ) : null}
        {statementRead ? (
          <SpvSpreadsheetDownload
            url={`/api/partner/me/spv/${spvId}/fee-statement.csv${statementEnding}`}
            filename={basis === "fiscal" ? `fee-statement-${spvId}-FY${year}.csv` : `fee-statement-${spvId}-${year}.csv`}
            testid="fee-statement-sheet"
            note="rows"
            noteBelow
          />
        ) : null}
        {statement.data ? (
          <>
            <ChargesTable charges={statement.data.statement.charges} spvId={spvId} />
            <table className="mt-2 text-sm" data-testid="statement-totals">
              <thead><tr className="text-left text-xs"><th className="pr-3">Currency</th><th className="pr-3">Billed</th><th className="pr-3">Settled</th><th className="pr-3">Waived</th><th>Outstanding</th></tr></thead>
              <tbody>
                {statement.data.statement.totals.map((t) => (
                  <tr key={t.currency} data-testid={`statement-total-${t.currency}`}>
                    <td className="pr-3">{t.currency}</td><td className="pr-3">{money(t.billedMinor, t.currency)}</td><td className="pr-3">{money(t.settledMinor, t.currency)}</td>
                    <td className="pr-3">{money(t.waivedMinor, t.currency)}</td><td>{money(t.outstandingMinor, t.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}
        {statement.isError
          ? (fiscalYearUnavailable
            ? <p role="alert" className="text-sm" data-testid="statement-fiscal-unavailable">{t.body("vehicle.reports.fees_fiscal_unavailable")}</p>
            : <ManagedErrorText error={statement.error} />)
          : null}
      </section>

      <section data-testid="fee-disbursements">
        <GuidanceBlock k="managed_fees.statement.disbursements" />
        <ul className="list-disc pl-5">
          {disbursements.map((d) => <li key={d.id} className="text-sm">{d.description}, {money(d.amountMinor, d.currency)}, {d.incurredAt.slice(0, 10)}{d.evidenceRef ? `, ${d.evidenceRef}` : ""}</li>)}
        </ul>
      </section>
    </div>
  );
}
