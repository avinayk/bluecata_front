/**
 * Intake partner billing · the weekly statements of one integration, shown on the Receivables tab.
 *
 * A statement is one integration, one week and one currency. The list is newest week first, as the server
 * sends it (`GET .../statements`). Each row shows the statement's mode, week, currency and four totals, each
 * total in the statement's own currency exactly as the server computed it; this component adds nothing
 * together. Each statement can be downloaded as a file and marked reviewed once, with a reason.
 *
 * Capavate sends no invoice and no email from here: the administrator reviews a statement and forwards the
 * file to the partner's billing contact. A statement and its file name the partner and its billing contact
 * and carry no address, so the address to forward to is shown here, beside the statements, read from the
 * partner's own record as it is now. It is shown only while the latest read of the integration and of the
 * partner succeeded: when either read fails, an address kept from an earlier read is not shown as the place to
 * send to; the section says the record could not be loaded and offers to try again. A statement of a test
 * integration is a rehearsal and says so.
 *
 * Every sentence is a guidance record under `partner_intake.admin.` read through `useAdminCopy`.
 */
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtLocaleDateTime } from "@/lib/format";
import { PATHS, useAdminRead, useRefreshAdminReads, type IntakePartner, type Integration } from "@/components/admin/partnerIntegrations/api";
import { useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import { moneyText } from "@/components/admin/partnerIntegrations/sponsorshipDelivery/api";
import {
  asStatementList, downloadStatementCsv, isEmptyWeek, markStatementReviewed, statementPaths, statementWeekDays, type StatementListItem,
} from "@/components/admin/partnerIntegrations/statementApi";
import { AdminFact, AdminHelp, CountText, EmptyLine, ErrorLine, LoadingLine, StateChip, WhenText } from "@/components/admin/partnerIntegrations/widgets";

export default function StatementsSection({ integrationId }: { integrationId: string }) {
  const c = useAdminCopy();
  const refresh = useRefreshAdminReads();
  const q = useAdminRead<unknown>(statementPaths.list(integrationId));
  /* The integration's own record, already read by the page this section sits on: the partner's display name, and which partner it is. */
  const integration = useAdminRead<Integration | null>(PATHS.integration(integrationId));
  /* Which partner it is counts only from a read that succeeded; a failed read names no partner, whatever an earlier one said. */
  const intakePartnerId = integration.isSuccess && integration.data && typeof integration.data.intakePartnerId === "string" ? integration.data.intakePartnerId.trim() : "";
  /* The partner's own record, as the partner page reads it. Only its billing email is used: the address a statement is forwarded to. */
  const partner = useAdminRead<IntakePartner | null>(intakePartnerId !== "" ? PATHS.partner(intakePartnerId) : null);
  const list = q.isSuccess ? asStatementList(q.data) : null;
  const [reviewing, setReviewing] = useState<StatementListItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const failedTextId = useId();

  const displayName = integration.data && typeof integration.data.partnerDisplayName === "string" ? integration.data.partnerDisplayName.trim() : "";
  const partnerName = displayName !== "" ? displayName : c.b("statements.partner_fallback");
  /* A read that failed keeps what an earlier read answered. That older answer is never the address to send to now. */
  const forwardToFailed = integration.isError || partner.isError;
  const forwardToLoading = !forwardToFailed && (integration.isPending || (intakePartnerId !== "" && partner.isPending));
  const billingEmail = partner.isSuccess && partner.data && typeof partner.data.billingEmail === "string" ? partner.data.billingEmail.trim() : "";
  const anyRehearsal = list?.items.some((s) => s.mode === "test") ?? false;
  const reviewingWeek = reviewing ? statementWeekDays(reviewing) : null;

  async function download(item: StatementListItem) {
    setBusyId(item.id);
    setFailedId(null);
    try {
      await downloadStatementCsv(integrationId, item);
    } catch {
      setFailedId(item.id);
    } finally {
      setBusyId(null);
    }
  }

  async function review(reason: string) {
    if (!reviewing) return;
    try {
      await markStatementReviewed(integrationId, reviewing.id, reason);
    } finally {
      /* Whether the mark was taken or refused (another administrator may have marked it first), the list is read again. */
      await refresh();
    }
  }

  const th = (k: string, testId: string) => (
    <TableHead scope="col">
      <span className="inline-flex items-start gap-1.5">{c.t(k)}<AdminHelp k={k} testId={`statements-${testId}`} /></span>
    </TableHead>
  );

  return (
    <Card data-testid="api-admin-statements">
      <CardHeader className="pb-2">
        <CardTitle>
          <span className="text-base font-semibold" data-testid="api-admin-heading-statements">{c.t("statements.what_it_is")}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground" data-testid="api-admin-text-statements-what-it-is">{c.b("statements.what_it_is", { partnerName })}</p>
        <div data-testid="api-admin-statements-forward-to">
          <AdminFact k="statements.forward_to" testId="statements-forward-to">
            {forwardToFailed ? (
              <ErrorLine testId="statements-forward-to" onRetry={() => void (integration.isError ? integration.refetch() : partner.refetch())} />
            ) : billingEmail !== "" ? (
              <span className="break-all font-mono" data-testid="api-admin-statements-forward-to-address">{billingEmail}</span>
            ) : (
              <span className="text-muted-foreground" data-testid="api-admin-statements-forward-to-unknown">
                {forwardToLoading ? c.b("common.loading") : c.b("common.not_available")}
              </span>
            )}
          </AdminFact>
        </div>
        {anyRehearsal && (
          <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900" role="note" data-testid="api-admin-statements-rehearsal">
            {c.b("statements.rehearsal")}
          </p>
        )}
        {q.isPending ? (
          <LoadingLine testId="statements" />
        ) : !list ? (
          <ErrorLine testId="statements" onRetry={() => void q.refetch()} />
        ) : list.items.length === 0 ? (
          <EmptyLine k="statements.empty" testId="statements" />
        ) : (
          <Table data-testid="api-admin-statements-table">
            <TableHeader>
              <TableRow>
                {th("statements.week", "week")}
                {th("statements.mode", "mode")}
                {th("statements.currency", "currency")}
                {th("statements.due_this_week", "due")}
                {th("statements.carried_over_pending", "carried-pending")}
                {th("statements.carried_over_invoiced", "carried-invoiced")}
                {th("statements.received", "received")}
                {th("statements.direct_purchases_note", "direct-purchases")}
                {th("statements.generated", "generated")}
                {th("statements.review", "review")}
                {th("statements.csv", "csv")}
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((s) => {
                const week = statementWeekDays(s);
                const reviewed = typeof s.reviewedAt === "string" && s.reviewedAt !== "";
                return (
                  <TableRow key={s.id} data-statement-mode={s.mode} data-testid={`api-admin-statement-row-${s.id}`}>
                    <TableCell className="text-xs" data-testid={`api-admin-statement-week-${s.id}`}>
                      <span className="block tabular-nums">{week ? c.b("statements.week_range", week) : c.b("common.not_available")}</span>
                      {isEmptyWeek(s) && (
                        <span className="block text-muted-foreground" data-testid={`api-admin-statement-empty-week-${s.id}`}>{c.b("statements.empty_week")}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      <StateChip kind="mode" value={s.mode} testId={`statement-mode-${s.id}`} />
                      {s.mode === "test" && (
                        <span className="mt-1 block font-medium text-amber-900" data-testid={`api-admin-statement-rehearsal-${s.id}`}>{c.t("statements.rehearsal")}</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs" data-testid={`api-admin-statement-currency-${s.id}`}>{s.currency}</TableCell>
                    <TableCell className="tabular-nums" data-testid={`api-admin-statement-due-${s.id}`}>{moneyText(c, s.totals?.dueThisWeekMinor, s.currency)}</TableCell>
                    <TableCell className="tabular-nums" data-testid={`api-admin-statement-carried-pending-${s.id}`}>{moneyText(c, s.totals?.carriedOverPendingMinor, s.currency)}</TableCell>
                    <TableCell className="tabular-nums" data-testid={`api-admin-statement-carried-invoiced-${s.id}`}>{moneyText(c, s.totals?.carriedOverInvoicedMinor, s.currency)}</TableCell>
                    <TableCell className="tabular-nums" data-testid={`api-admin-statement-received-${s.id}`}>{moneyText(c, s.totals?.receivedMinor, s.currency)}</TableCell>
                    <TableCell className="tabular-nums" data-testid={`api-admin-statement-direct-purchases-${s.id}`}><CountText value={s.counts?.directPurchases} /></TableCell>
                    <TableCell className="text-xs" data-testid={`api-admin-statement-generated-${s.id}`}><WhenText value={s.generatedAt} /></TableCell>
                    <TableCell className="text-xs" data-testid={`api-admin-statement-review-${s.id}`}>
                      {reviewed ? (
                        <span data-testid={`api-admin-statement-reviewed-${s.id}`}>
                          {c.b("statements.reviewed", { date: fmtLocaleDateTime(s.reviewedAt, undefined, undefined, c.b("common.not_available")) })}
                          {s.reviewedReason ? (
                            <span className="mt-1 block text-muted-foreground" data-testid={`api-admin-statement-reviewed-reason-${s.id}`}>{s.reviewedReason}</span>
                          ) : null}
                        </span>
                      ) : (
                        <span className="flex flex-wrap items-center gap-2">
                          <span data-testid={`api-admin-statement-not-reviewed-${s.id}`}>{c.b("statements.not_reviewed")}</span>
                          <Button type="button" size="sm" onClick={() => setReviewing(s)} data-testid={`api-admin-statement-mark-reviewed-${s.id}`}>
                            {c.t("statements.mark_reviewed_help")}
                          </Button>
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === s.id}
                        onClick={() => void download(s)}
                        aria-describedby={failedId === s.id ? failedTextId : undefined}
                        data-testid={`api-admin-statement-csv-${s.id}`}
                      >
                        {c.t("statements.csv")}
                      </Button>
                      {failedId === s.id && (
                        <span id={failedTextId} className="mt-1 block text-xs text-rose-700" role="alert" data-testid={`api-admin-statement-csv-failed-${s.id}`}>
                          {c.b("receivables.csv_failed")}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <ReasonDialog
        id="statement-reviewed"
        open={reviewing !== null}
        onClose={() => setReviewing(null)}
        titleKey="statements.mark_reviewed_help"
        submitKey="statements.mark_reviewed_help"
        onSubmit={review}
      >
        {reviewing && (
          <div className="text-sm" data-testid="api-admin-statement-reviewing">
            <span className="block tabular-nums" data-testid="api-admin-statement-reviewing-week">
              {reviewingWeek ? c.b("statements.week_range", reviewingWeek) : c.b("common.not_available")}
            </span>
            <span className="block font-mono" data-testid="api-admin-statement-reviewing-currency">{reviewing.currency}</span>
          </div>
        )}
      </ReasonDialog>
    </Card>
  );
}
