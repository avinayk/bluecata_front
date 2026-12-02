/**
 * Partner API hub · Wave 2 · Group C — the Receivables tab: what this partner owes for the
 * memberships it includes, one block for each currency. A block shows its own counts and totals as
 * the server computed them (`GET .../receivables`, W2_INTERFACES section 4). No figure on this tab
 * is the sum of two currencies, and this component adds nothing together. The three actions record
 * what happened outside Capavate (an invoice sent, a payment received, an amount written off); no
 * money moves here.
 *
 * Intake partner billing (WN_INTERFACES version 1.2, N-1 to N-5): each receivable is shown with its
 * instalments under it (`GET .../receivables?include=instalments`), each with its own actions, and the
 * instalments file can be downloaded. The receivable's own actions then act on every instalment that is
 * in the state they need; a receivable without instalments moves as a whole, as before. When the
 * instalments cannot be read, the receivables are shown as before with a line that says so.
 */
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest } from "@/lib/queryClient";
import { send, useAdminRead, useRefreshAdminReads } from "@/components/admin/partnerIntegrations/api";
import { useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { FieldInput, ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import {
  asCurrencyGroups, asInstalmentDetails, INSTALMENT_PATHS, moneyText, storedOption, type CurrencyGroup, type InstalmentDetail,
  type InstalmentRow, type ObligationRow,
} from "@/components/admin/partnerIntegrations/sponsorshipDelivery/api";
import { minorToMajorString } from "@/lib/moneyDisplay";
import StatementsSection from "./StatementsSection";
import {
  AdminHeading, AdminHelp, AdminText, CountText, EmptyLine, ErrorLine, LoadingLine, StateChip, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";

type ActionKind = "invoiced" | "paid" | "write-off";
const ACTION_COPY: Record<ActionKind, string> = {
  invoiced: "receivables.mark_invoiced",
  paid: "receivables.mark_paid",
  "write-off": "receivables.write_off",
};
/** Which action each state allows (migration 0307: pending to invoiced or written off; invoiced to paid or written off). */
const ALLOWED: Record<string, readonly ActionKind[]> = {
  pending: ["invoiced", "write-off"],
  invoiced: ["paid", "write-off"],
};
/** The moves each instalment state allows (migration 0314, the same as 0307). */
const INSTALMENT_ALLOWED = ALLOWED;
/** The instalment states each receivable action needs (N-4): an action is offered when one instalment is in them. */
const NEEDS: Record<ActionKind, readonly string[]> = {
  invoiced: ["pending"],
  paid: ["invoiced"],
  "write-off": ["pending", "invoiced"],
};
/** The sentence that says why an instalment has the period it has, where the policy alone does not. */
const BASIS_COPY: Record<string, string> = {
  policy_missing: "receivables.policy_missing",
  amount_below_months: "receivables.schedule_amount_below_months",
  whole_term_at_install: "receivables.schedule_whole_term_at_install",
};

/** What an action is about: the receivable as a whole, or one of its instalments. */
type ActionTarget =
  | { kind: ActionKind; scope: "receivable"; id: string; row: ObligationRow }
  | { kind: ActionKind; scope: "instalment"; id: string; amountMinor: number | null; currency: string };

/**
 * What the confirmation of a receivable action may say it records (post-build fold A-4): the count and the total, in
 * the receivable's currency, of the instalments in the state the action needs; the whole-term amount, said to be so,
 * only for a receivable the instalment read shows to have none; nothing when that read is not there or not usable.
 */
type ReceivableFigure =
  | { mode: "instalments"; count: number; amountMinor: number; currency: string }
  | { mode: "whole_term"; amountMinor: number | null; currency: string }
  | { mode: "unavailable" };

function receivableFigure(kind: ActionKind, row: ObligationRow, details: Map<string, InstalmentDetail> | null): ReceivableFigure {
  const detail = details?.get(row.id);
  if (!detail) return { mode: "unavailable" };
  if (detail.instalments.length === 0) return { mode: "whole_term", amountMinor: row.amountMinor, currency: row.currency };
  const moving = detail.instalments.filter((i) => NEEDS[kind].includes(i.state));
  /* One currency only: an instalment in another currency (or an amount that is not a whole number) is not added. */
  if (moving.some((i) => i.currency !== row.currency || !Number.isSafeInteger(i.amountMinor))) return { mode: "unavailable" };
  const amountMinor = moving.reduce((sum, i) => sum + (i.amountMinor as number), 0);
  if (!Number.isSafeInteger(amountMinor)) return { mode: "unavailable" };
  return { mode: "instalments", count: moving.length, amountMinor, currency: row.currency };
}

/** The receivable actions offered: by its instalments when it has them, else by its own state. */
function offeredFor(row: ObligationRow, detail: InstalmentDetail | undefined): readonly ActionKind[] {
  if (!detail || detail.instalments.length === 0) return ALLOWED[row.state] ?? [];
  return (["invoiced", "paid", "write-off"] as const).filter((k) => detail.instalments.some((i) => NEEDS[k].includes(i.state)));
}

const SUMMARY_ROWS = [
  { state: "pending", count: "pending", total: "pendingMinor" },
  { state: "invoiced", count: "invoiced", total: "invoicedMinor" },
  { state: "paid", count: "paid", total: "paidMinor" },
  { state: "written_off", count: "writtenOff", total: "writtenOffMinor" },
] as const;

export function ReceivablesTab({ base, integrationId }: { base: string; integrationId?: string }) {
  const c = useAdminCopy();
  const refresh = useRefreshAdminReads();
  const q = useAdminRead<unknown>(`${base}/receivables`);
  const groups = q.isSuccess ? asCurrencyGroups(q.data) : null;
  const qi = useAdminRead<unknown>(INSTALMENT_PATHS.receivablesWithInstalments(base));
  const details = qi.isSuccess ? asInstalmentDetails(qi.data) : null;
  const [action, setAction] = useState<ActionTarget | null>(null);
  const [reference, setReference] = useState("");
  const [csv, setCsv] = useState<"idle" | "busy" | "failed">("idle");
  const [instalmentsCsv, setInstalmentsCsv] = useState<"idle" | "busy" | "failed">("idle");
  const csvProblemId = useId();
  const instalmentsCsvProblemId = useId();

  function open(kind: ActionKind, row: ObligationRow) {
    setReference("");
    setAction({ kind, scope: "receivable", id: row.id, row });
  }

  function openInstalment(kind: ActionKind, row: InstalmentRow) {
    setReference("");
    setAction({ kind, scope: "instalment", id: row.id, amountMinor: row.amountMinor, currency: row.currency });
  }

  async function act(reason: string) {
    if (!action) return;
    const body: Record<string, unknown> = action.kind === "write-off" ? { reason } : { reference: reference.trim(), reason };
    const url = action.scope === "instalment"
      ? INSTALMENT_PATHS.instalmentAction(base, action.id, action.kind)
      : `${base}/receivables/${encodeURIComponent(action.id)}/${action.kind}`;
    await send("POST", url, body);
    await refresh();
  }

  /* The file is fetched with the session, as every admin read is, and handed to the browser as it arrived; no row is built here. */
  async function fetchFile(url: string, name: string, setState: (s: "idle" | "busy" | "failed") => void) {
    setState("busy");
    try {
      const res = await apiRequest("GET", url);
      const href = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = href;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(href);
      setState("idle");
    } catch {
      setState("failed");
    }
  }
  const download = () => fetchFile(`${base}/receivables.csv`, "receivables.csv", setCsv);
  const downloadInstalments = () => fetchFile(INSTALMENT_PATHS.instalmentsCsv(base), "instalments.csv", setInstalmentsCsv);

  return (
    <div className="space-y-4" data-testid="api-admin-receivables">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle><AdminHeading k="receivables.list" testId="receivables-list" /></CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <AdminText k="receivables.no_combined" testId="receivables-no-combined" />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={csv === "busy"} onClick={() => void download()} aria-describedby={csv === "failed" ? csvProblemId : undefined} data-testid="api-admin-receivables-csv">
              {c.t("receivables.csv")}
            </Button>
            <AdminHelp k="receivables.csv" testId="receivables-csv" />
            {csv === "failed" && (
              <span id={csvProblemId} className="text-xs text-rose-700" role="alert" data-testid="api-admin-receivables-csv-failed">{c.b("receivables.csv_failed")}</span>
            )}
            <Button type="button" size="sm" variant="outline" disabled={instalmentsCsv === "busy"} onClick={() => void downloadInstalments()} aria-describedby={instalmentsCsv === "failed" ? instalmentsCsvProblemId : undefined} data-testid="api-admin-instalments-csv">
              {c.t("receivables.instalments_csv")}
            </Button>
            <AdminHelp k="receivables.instalments_csv" testId="receivables-instalments-csv" />
            {instalmentsCsv === "failed" && (
              <span id={instalmentsCsvProblemId} className="text-xs text-rose-700" role="alert" data-testid="api-admin-instalments-csv-failed">{c.b("receivables.csv_failed")}</span>
            )}
          </div>
          {groups && groups.some((g) => g.items.length > 0) && (qi.isError || (qi.isSuccess && details === null)) && (
            <ErrorLine testId="receivables-instalments" onRetry={() => void qi.refetch()} />
          )}
          {q.isPending ? (
            <LoadingLine testId="receivables" />
          ) : !groups ? (
            <ErrorLine testId="receivables" onRetry={() => void q.refetch()} />
          ) : groups.length === 0 ? (
            <EmptyLine k="receivables.empty" testId="receivables" />
          ) : null}
        </CardContent>
      </Card>

      {groups?.map((g) => <CurrencyBlock key={g.currency} group={g} details={details} onAction={open} onInstalmentAction={openInstalment} />)}

      <ReasonDialog
        id="receivable-action"
        open={action !== null}
        onClose={() => setAction(null)}
        titleKey={action ? ACTION_COPY[action.kind] : ACTION_COPY.invoiced}
        validate={() => (action && action.kind !== "write-off" && reference.trim() === "" ? "receivables.reference_required" : null)}
        onSubmit={act}
      >
        {action && action.scope === "instalment" && (
          <p className="text-sm" data-testid="api-admin-receivable-action-amount">
            {c.t("receivables.amount")}{": "}{moneyText(c, action.amountMinor, action.currency)}
          </p>
        )}
        {action && action.scope === "receivable" && <ReceivableActionFigure figure={receivableFigure(action.kind, action.row, details)} />}
        {action && action.kind !== "write-off" && (
          <FieldInput
            k={action.kind === "invoiced" ? "receivables.invoice_reference" : "receivables.paid_reference"}
            testId="receivable-reference"
            value={reference}
            onChange={setReference}
          />
        )}
      </ReasonDialog>

      {/* The weekly statement series of this integration (intake partner billing, Group B). */}
      {integrationId ? <StatementsSection integrationId={integrationId} /> : null}
    </div>
  );
}

/** The lines of the confirmation of a receivable action: what it records, as far as the instalment read shows it. */
function ReceivableActionFigure({ figure }: { figure: ReceivableFigure }) {
  const c = useAdminCopy();
  if (figure.mode === "unavailable") {
    return <AdminText k="receivables.action_amount_unavailable" testId="receivable-action-amount-unavailable" />;
  }
  return (
    <>
      {figure.mode === "instalments" && (
        <p className="text-sm" data-testid="api-admin-receivable-action-count" data-count={figure.count}>
          {c.t("receivables.action_instalments")}{": "}{figure.count}
        </p>
      )}
      <p className="text-sm" data-testid="api-admin-receivable-action-amount">
        {c.t("receivables.amount")}{": "}{moneyText(c, figure.amountMinor, figure.currency)}
      </p>
      {figure.mode === "whole_term" && <AdminText k="receivables.action_whole_term" testId="receivable-action-whole-term" />}
    </>
  );
}

/** One currency: its own counts and totals, then its rows. Nothing here reaches into another currency. */
function CurrencyBlock({ group, details, onAction, onInstalmentAction }: {
  group: CurrencyGroup;
  details: Map<string, InstalmentDetail> | null;
  onAction: (kind: ActionKind, row: ObligationRow) => void;
  onInstalmentAction: (kind: ActionKind, row: InstalmentRow) => void;
}) {
  const c = useAdminCopy();
  const cur = group.currency;
  /* The instalments sit in a row of their own just under their obligation; none when it has none (or they cannot be read). */
  const instalmentsRow = (obligationId: string) => {
    const detail = details?.get(obligationId);
    if (!detail || detail.instalments.length === 0) return [];
    return [
      <TableRow key={`${obligationId}-instalments`} data-testid={`api-admin-receivable-instalments-${obligationId}`}>
        <TableCell colSpan={10} className="bg-muted/30">
          <InstalmentRows obligationId={obligationId} currency={cur} detail={detail} onAction={onInstalmentAction} />
        </TableCell>
      </TableRow>,
    ];
  };
  const th = (k: string, testId: string) => (
    <TableHead><span className="inline-flex items-start gap-1.5">{c.t(k)}<AdminHelp k={k} testId={`receivables-${cur}-${testId}`} /></span></TableHead>
  );
  return (
    <Card data-testid={`api-admin-receivables-currency-${cur}`}>
      <CardHeader className="pb-2">
        <CardTitle><AdminHeading k="receivables.currency_group" testId={`receivables-currency-${cur}`} vars={{ currency: cur }} /></CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Table data-testid={`api-admin-receivables-summary-${cur}`}>
          <TableHeader>
            <TableRow>
              {th("receivables.summary_state", "summary-state")}
              {th("receivables.summary_count", "summary-count")}
              {th("receivables.summary_total", "summary-total")}
            </TableRow>
          </TableHeader>
          <TableBody>
            {SUMMARY_ROWS.map((r) => (
              <TableRow key={r.state}>
                <TableCell>{storedOption(c, "state.obligation_", r.state)}</TableCell>
                <TableCell className="tabular-nums" data-testid={`api-admin-receivables-count-${cur}-${r.state}`}><CountText value={group.counts?.[r.count]} /></TableCell>
                <TableCell className="tabular-nums" data-testid={`api-admin-receivables-total-${cur}-${r.state}`}>{moneyText(c, group.totals?.[r.total], cur)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {group.items.length === 0 ? (
          <EmptyLine k="receivables.empty_currency" testId={`receivables-${cur}`} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {th("receivables.company", "company")}
                {th("receivables.plan", "plan")}
                {th("receivables.amount", "amount")}
                {th("receivables.state", "state")}
                {th("receivables.service", "service")}
                {th("receivables.recorded", "recorded")}
                {th("receivables.invoice", "invoice")}
                {th("receivables.payment", "payment")}
                {th("receivables.written_off", "written-off")}
                <TableHead>
                  {(["invoiced", "paid", "write-off"] as const).map((kind) => (
                    <span key={kind} className="mr-3 inline-flex items-start gap-1.5">{c.t(ACTION_COPY[kind])}<AdminHelp k={ACTION_COPY[kind]} testId={`receivables-${cur}-${kind}`} /></span>
                  ))}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {group.items.flatMap((o) => [
                <TableRow key={o.id} data-testid={`api-admin-receivable-row-${o.id}`}>
                  <TableCell className="text-xs">
                    {typeof o.companyName === "string" && o.companyName !== "" && (
                      <span className="block" data-testid={`api-admin-receivable-company-name-${o.id}`}>{o.companyName}</span>
                    )}
                    {typeof o.externalRef === "string" && o.externalRef !== "" && (
                      <span className="block" data-testid={`api-admin-receivable-company-ref-${o.id}`}>{c.t("companies.external_ref")}{": "}{o.externalRef}</span>
                    )}
                    <span className="block font-mono" data-testid={`api-admin-receivable-company-id-${o.id}`}>{o.companyId}</span>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{o.planCode}</TableCell>
                  <TableCell className="tabular-nums" data-testid={`api-admin-receivable-amount-${o.id}`}>{moneyText(c, o.amountMinor, o.currency)}</TableCell>
                  <TableCell><StateChip kind="obligation" value={o.state} testId={`receivable-state-${o.id}`} /></TableCell>
                  <TableCell className="text-xs" data-testid={`api-admin-receivable-service-${o.id}`}>
                    <span className="block"><WhenText value={o.serviceStartAt} /></span>
                    <span className="block"><WhenText value={o.serviceEndAt} /></span>
                  </TableCell>
                  <TableCell className="text-xs"><WhenText value={o.recordedAt} /></TableCell>
                  <TableCell className="text-xs" data-testid={`api-admin-receivable-invoice-${o.id}`}>
                    {o.invoiceReference ? (
                      <><span className="block">{o.invoiceReference}</span><span className="block"><WhenText value={o.invoicedAt} /></span></>
                    ) : c.b("common.none")}
                  </TableCell>
                  <TableCell className="text-xs" data-testid={`api-admin-receivable-payment-${o.id}`}>
                    {o.paidReference ? (
                      <><span className="block">{o.paidReference}</span><span className="block"><WhenText value={o.paidAt} /></span></>
                    ) : c.b("common.none")}
                  </TableCell>
                  <TableCell className="text-xs" data-testid={`api-admin-receivable-written-off-${o.id}`}>
                    {o.writtenOffAt ? (
                      <><span className="block">{o.writtenOffReason}</span><span className="block"><WhenText value={o.writtenOffAt} /></span></>
                    ) : c.b("common.none")}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      {offeredFor(o, details?.get(o.id)).map((kind) => (
                        <Button key={kind} type="button" size="sm" variant={kind === "write-off" ? "outline" : "default"} onClick={() => onAction(kind, o)} data-testid={`api-admin-receivable-${kind}-${o.id}`}>
                          {c.t(ACTION_COPY[kind])}
                        </Button>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>,
                ...instalmentsRow(o.id),
              ])}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * The instalments of one receivable, by sequence, each with its period, due instant, state, references and the
 * moves its state allows. Every amount is the server's, in the receivable's currency; nothing is added here.
 */
function InstalmentRows({ obligationId, currency, detail, onAction }: {
  obligationId: string;
  currency: string;
  detail: InstalmentDetail;
  onAction: (kind: ActionKind, row: InstalmentRow) => void;
}) {
  const c = useAdminCopy();
  const th = (k: string, testId: string, vars?: Readonly<Record<string, string | number>>) => (
    <TableHead><span className="inline-flex items-start gap-1.5">{c.t(k, vars)}<AdminHelp k={k} testId={`instalments-${obligationId}-${testId}`} /></span></TableHead>
  );
  const notes = [...new Set(detail.instalments.map((i) => BASIS_COPY[i.scheduleBasis]).filter((k): k is string => typeof k === "string"))];
  const label = detail.derivedLabel;
  return (
    <div className="space-y-2" data-testid={`api-admin-instalments-${obligationId}`}>
      {notes.map((k) => (
        <AdminText key={k} k={k} testId={`instalments-${obligationId}-${k.slice("receivables.".length)}`} />
      ))}
      {label && (
        <AdminText
          k="receivables.derived_closed"
          testId={`instalments-${obligationId}-derived-closed`}
          vars={{ currency: label.currency, paid: minorToMajorString(label.paidMinor, label.currency), writtenOff: minorToMajorString(label.writtenOffMinor, label.currency) }}
        />
      )}
      <Table data-testid={`api-admin-instalments-table-${obligationId}`}>
        <TableHeader>
          <TableRow>
            {th("receivables.instalments", "sequence")}
            {th("receivables.amount", "amount")}
            {th("receivables.due", "due")}
            {th("receivables.service", "service")}
            {th("receivables.state", "state")}
            {th("receivables.invoice", "invoice")}
            {th("receivables.payment", "payment")}
            {th("receivables.written_off", "written-off")}
            {th("receivables.instalment_actions_help", "actions")}
          </TableRow>
        </TableHeader>
        <TableBody>
          {detail.instalments.map((i) => (
            <TableRow key={i.id} data-testid={`api-admin-instalment-row-${i.id}`} data-sequence={i.sequence}>
              <TableCell className="text-xs" data-testid={`api-admin-instalment-sequence-${i.id}`}>{c.t("receivables.instalment_sequence", { sequence: i.sequence, of: i.of })}</TableCell>
              <TableCell className="tabular-nums" data-testid={`api-admin-instalment-amount-${i.id}`}>{moneyText(c, i.amountMinor, currency)}</TableCell>
              <TableCell className="text-xs" data-testid={`api-admin-instalment-due-${i.id}`}><WhenText value={i.dueAt} /></TableCell>
              <TableCell className="text-xs" data-testid={`api-admin-instalment-service-${i.id}`}>
                <span className="block"><WhenText value={i.serviceFrom} /></span>
                <span className="block"><WhenText value={i.serviceTo} /></span>
              </TableCell>
              <TableCell>
                <span className="inline-flex items-start gap-1.5">
                  <StateChip kind="obligation" value={i.state} testId={`instalment-state-${i.id}`} />
                  <AdminHelp k={`receivables.instalment_state_${i.state}`} testId={`instalment-state-${i.id}`} />
                </span>
              </TableCell>
              <TableCell className="text-xs" data-testid={`api-admin-instalment-invoice-${i.id}`}>
                {i.invoiceReference ? (
                  <><span className="block">{i.invoiceReference}</span><span className="block"><WhenText value={i.invoicedAt} /></span></>
                ) : c.b("common.none")}
              </TableCell>
              <TableCell className="text-xs" data-testid={`api-admin-instalment-payment-${i.id}`}>
                {i.paidReference ? (
                  <><span className="block">{i.paidReference}</span><span className="block"><WhenText value={i.paidAt} /></span></>
                ) : c.b("common.none")}
              </TableCell>
              <TableCell className="text-xs" data-testid={`api-admin-instalment-written-off-${i.id}`}>
                {i.writtenOffAt ? (
                  <><span className="block">{i.writtenOffReason}</span><span className="block"><WhenText value={i.writtenOffAt} /></span></>
                ) : c.b("common.none")}
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-2">
                  {(INSTALMENT_ALLOWED[i.state] ?? []).map((kind) => (
                    <Button key={kind} type="button" size="sm" variant={kind === "write-off" ? "outline" : "default"} onClick={() => onAction(kind, i)} data-testid={`api-admin-instalment-${kind}-${i.id}`}>
                      {c.t(ACTION_COPY[kind])}
                    </Button>
                  ))}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
