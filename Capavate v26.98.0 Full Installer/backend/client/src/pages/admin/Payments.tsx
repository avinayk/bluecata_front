/**
 * /admin/payments — v25.32 P1h
 *
 * Unified admin payment-ledger view. Reads ONLY from the durable
 * `payment_ledger` SQLite table via GET /api/admin/payments (DB-only — no
 * in-memory state). Simple paginated table with state + since filters.
 */
import { useState } from "react";
import { formatMinor } from "@/lib/currency"; /* v25.38 currency sweep */
import { useQuery } from "@tanstack/react-query";
import { LoadFailedRefusal } from "@/components/LoadFailedRefusal"; /* WAVE 22 · ITEM 4 */
import { PageBody, PageHeader } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Receipt, RefreshCw } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { fmtLocaleDateTime } from "@/lib/format"; /* WAVE 87 · ITEM 1 */
import { useGuidance } from "@/lib/guidance";

interface AdminPaymentRow {
  id: string;
  intentId: string;
  customerId: string;
  displayLabel?: string;
  displayKind?: string;
  subjectKind?: string;
  subjectId?: string;
  amount: number | null;
  currency: string | null;
  currencyAssumed?: boolean;
  unknownAmount?: boolean;
  state: string;
  kind: string;
  ts: string;
  /* v25.32 A4 — subscription context sourced DB-direct from
   * payment_ledger.entry_json + capavate_subscriptions (null when unknown). */
  plan?: string | null;
  periodEnd?: string | null;
  paymentDate?: string | null;
  /* Pricing schedules Wave L (post-build B-7, C-4, C-6): the ledger facts the row already carried and the page did not show. */
  waived?: boolean;
  receivedAfter?: string | null;
  receivedAfterWaiver?: boolean;
  invoiceDisposition?: { kind: string; invoiceId: string } | null;
}

/** M-8: this page's succeeded net per currency, refunds as their own line, and every excluded row counted. */
interface AdminPaymentsTotals {
  scope: string;
  netByCurrencyMinor: Record<string, number>;
  refundsByCurrencyMinor: Record<string, number>;
  excludedFromTotals: Record<string, number>;
  unknownAmountCount: number;
  currencyAssumedCount: number;
  currencyMissingCount?: number;
}

interface AdminPaymentsResponse {
  ok: boolean;
  items: AdminPaymentRow[];
  total: number;
  limit: number;
  offset: number;
  totals?: AdminPaymentsTotals;
}

const DISPOSITION_LABELS: Record<string, string> = {
  test_charge: "test charge, excluded from totals",
  void_unbacked: "void, no backing invoice, excluded from totals",
};

/** The totals strip text: one line per currency for net and for refunds, then the counts of rows left out and why. */
export function totalsLines(t: AdminPaymentsTotals | undefined): string[] {
  if (!t) return [];
  const lines: string[] = [];
  const net = Object.entries(t.netByCurrencyMinor ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const refunds = Object.entries(t.refundsByCurrencyMinor ?? {}).sort(([a], [b]) => a.localeCompare(b));
  lines.push(net.length ? `Net received on this page: ${net.map(([c, m]) => fmtMoney(m, c)).join(", ")}` : "Net received on this page: none");
  lines.push(refunds.length ? `Refunds on this page: ${refunds.map(([c, m]) => fmtMoney(m, c)).join(", ")}` : "Refunds on this page: none");
  const excluded: string[] = [];
  for (const [k, n] of Object.entries(t.excludedFromTotals ?? {})) if (n > 0) excluded.push(`${n} ${DISPOSITION_LABELS[k] ?? k.replace(/_/g, " ")}`);
  if (t.unknownAmountCount > 0) excluded.push(`${t.unknownAmountCount} with an unknown amount`);
  if (t.currencyAssumedCount > 0) excluded.push(`${t.currencyAssumedCount} with an assumed currency`);
  if ((t.currencyMissingCount ?? 0) > 0) excluded.push(`${t.currencyMissingCount} with no recorded currency`);
  lines.push(excluded.length ? `Left out of the sums: ${excluded.join("; ")}` : "Left out of the sums: none");
  return lines;
}

const STATE_TONE: Record<string, { bg: string; text: string }> = {
  succeeded:     { bg: "bg-emerald-100", text: "text-emerald-900" },
  pending:       { bg: "bg-amber-100",   text: "text-amber-900" },
  requires_3ds:  { bg: "bg-sky-100",     text: "text-sky-900" },
  failed:        { bg: "bg-rose-100",    text: "text-rose-800" },
  refunded:      { bg: "bg-slate-100",   text: "text-slate-700" },
};

function fmtMoney(minor: number, currency = "USD"): string {
  // v25.38 — delegate to shared ISO-4217-aware formatter (USD/EUR/GBP output
  // is byte-identical to the prior Intl.NumberFormat(.../100) call).
  return formatMinor(minor, currency, { locale: "en-US" });
}
/* WAVE 87 · ITEM 1 — THIS LOCAL HELPER SHADOWED THE SAFE ONE.
   Twelve files define their own `fmtDate`/`formatIsoDate` whose body is the
   exact defect reviewer 1 reported: `new Date("2026-06-15")` parses as UTC
   midnight, so any local-time reader prints ONE DAY EARLY west of UTC (the
   owner is in New York). Only the BODY changes — every call site is untouched,
   so a timestamp renders byte-identically and nothing is restyled, while a
   date-only value now renders the day that was entered. */
function fmtDate(iso: string): string {
  if (!iso) return "—";
  try { return fmtLocaleDateTime(iso, undefined, undefined, iso); } catch { return iso; }
}

const PAGE_SIZE = 100;

const FALLBACK_RECEIVED_AFTER_BODY =
  "Paid after {reason}. The listing did not change. A refund is a manual action at the payment provider, recorded here with its reference.";

export function formatReceivedAfterReason(rawReason: string): string {
  const normalized = rawReason.trim();
  if (normalized === "waiver" || normalized === "payment_after_waiver") return "a waiver";
  if (normalized === "withdrawn") return "withdrawal";
  if (normalized === "expired") return "expiry";
  if (normalized === "application_rejected" || normalized === "rejected") return "rejection";
  if (normalized === "replacing" || normalized === "replaced" || normalized.startsWith("replaced:")) {
    return "fee replacement";
  }
  if (normalized === "hold" || normalized === "pre_fees_hold") return "the historical fee hold";
  /* Post-build fold B9 (R-P-13 clause): every stored reason has a label; a raw token is never shown. */
  if (normalized === "superseded") return "another payment for the same fee";
  if (normalized === "application_closed") return "the application closed";
  return "the fee was closed";
}

export function receivedAfterBadgeText(template: string, rawReason: string): string {
  const reasonLabel = formatReceivedAfterReason(rawReason);
  const base = template && template.trim() ? template : FALLBACK_RECEIVED_AFTER_BODY;
  return base.replace(/\{reason\}/g, reasonLabel);
}

export default function AdminPayments() {
  const [stateFilter, setStateFilter] = useState<string>("__all__");
  const [kindFilter, setKindFilter] = useState<string>("__all__");
  const [since, setSince] = useState<string>("");
  const [offset, setOffset] = useState(0);
  const guidance = useGuidance(["money.ledger.amount_unknown", "money.collective.fee_received_after"], { audience: "admin" });
  const unknownAmountBody =
    guidance.status === "ready" && guidance.records["money.ledger.amount_unknown"]?.body
      ? guidance.records["money.ledger.amount_unknown"].body
      : "This payment is recorded but its amount could not be read from the payment provider's record. It is counted, not summed.";
  const receivedAfterBody =
    guidance.status === "ready" && guidance.records["money.collective.fee_received_after"]?.body
      ? guidance.records["money.collective.fee_received_after"].body
      : FALLBACK_RECEIVED_AFTER_BODY;

  const qs = new URLSearchParams();
  qs.set("limit", String(PAGE_SIZE));
  qs.set("offset", String(offset));
  if (stateFilter !== "__all__") qs.set("state", stateFilter);
  if (kindFilter !== "__all__") qs.set("kind", kindFilter);
  if (since) qs.set("since", new Date(since).toISOString());

  /* WAVE 22 · ITEM 4 (REVIEW B F-4) — `isError`/`isSuccess` are now consumed.
     `apiRequest` throws on a non-OK response, so the query DID know the load
     failed; the table body simply never asked, gating its empty state on
     `items.length === 0` where `items = data?.items ?? []`. A 403 or a 500 on
     /api/admin/payments therefore rendered "No payments recorded yet" over a
     live payment ledger — the worst possible false statement on a money
     surface. No money is rendered by the refusal, and no count. */
  const { data, isLoading, isError, isSuccess, refetch, isFetching } = useQuery<AdminPaymentsResponse>({
    queryKey: ["/api/admin/payments", stateFilter, kindFilter, since, offset],
    queryFn: async () => (await apiRequest("GET", `/api/admin/payments?${qs.toString()}`)).json(),
    retry: false,
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageStart = total === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + PAGE_SIZE, total);

  return (
    <>
      <PageHeader
        title="Payments"
        /* WAVE 117 · FINDING 4 — was "...sourced from the durable payment_ledger
           table": a storage table named to a human. What the reader needs to know
           is that these entries are recorded and not recomputed, which is what it
           now says. */
        description="Unified payment ledger across all gateways. Read-only — every entry is a durable record of a payment, never a recalculated figure."
        breadcrumbs={[{ label: "Admin" }, { label: "Payments" }]}
      />
      <PageBody>
        <Card data-testid="card-admin-payments">
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2 justify-between">
              <span className="flex items-center gap-2"><Receipt className="h-4 w-4" />Payment ledger</span>
              <Button size="sm" variant="outline" onClick={() => refetch()} className="h-7" data-testid="button-refresh-payments">
                <RefreshCw className="h-3 w-3 mr-1" />Refresh
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Filters */}
            <div className="flex flex-wrap items-end gap-3 mb-4">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">State</label>
                <Select value={stateFilter} onValueChange={(v) => { setStateFilter(v); setOffset(0); }}>
                  <SelectTrigger className="h-8 w-40" data-testid="select-payment-state">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All states</SelectItem>
                    <SelectItem value="succeeded">Succeeded</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="requires_3ds">Requires 3DS</SelectItem>
                    <SelectItem value="failed">Failed</SelectItem>
                    <SelectItem value="refunded">Refunded</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Since</label>
                <Input
                  type="date"
                  value={since}
                  onChange={(e) => { setSince(e.target.value); setOffset(0); }}
                  className="h-8 w-40"
                  data-testid="input-payment-since"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Kind</label>
                <Select value={kindFilter} onValueChange={(v) => { setKindFilter(v); setOffset(0); }}>
                  <SelectTrigger className="h-8 w-48" data-testid="select-payment-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All kinds</SelectItem>
                    <SelectItem value="founder_subscription">Founder annual plan</SelectItem>
                    <SelectItem value="partner_subscription">Partner subscription</SelectItem>
                    <SelectItem value="collective_dues">Collective dues</SelectItem>
                    <SelectItem value="collective_presentation_application_fee">Presentation application fee</SelectItem>
                    <SelectItem value="collective_presentation_admin_fee">Presentation admin fee</SelectItem>
                    <SelectItem value="admin_recorded_receipt">Receipt recorded by an administrator</SelectItem>
                    <SelectItem value="refund">Refund</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Pricing schedules Wave L (M-8, post-build B-7): the sums the server already computed, shown rather than
                dropped. Refunds are their own line and never netted silently; every excluded row is counted with its reason. */}
            {isSuccess && data?.totals ? (
              <div className="mb-3 rounded-md border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground space-y-0.5" data-testid="strip-payment-totals">
                {totalsLines(data.totals).map((line, i) => (
                  <div key={i} data-testid={`text-payment-totals-${i}`}>{line}</div>
                ))}
              </div>
            ) : null}

            <Table data-testid="table-admin-payments">
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Intent</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Kind</TableHead>
                  {/* v25.32 A4 — plan + period end + payment date */}
                  <TableHead>Plan</TableHead>
                  <TableHead>Period end</TableHead>
                  <TableHead>Payment date</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-6"><div className="h-4 w-32 bg-muted animate-pulse rounded mx-auto" /></TableCell></TableRow>
                ) : isSuccess && items.length === 0 ? (
                  /* v25.32 burndown — item 62: richer, filter-aware empty state.
                     The prior copy was a flat "No payments found." which gave an
                     admin no signal about WHY the ledger looked empty (genuinely
                     no payments yet vs. an active state/since filter excluding
                     everything). Distinguish the two cases and offer a one-click
                     "Clear filters" path. Presentational only — no new data
                     source or in-memory state. Source: Payments.tsx:160. */
                  <TableRow>
                    <TableCell colSpan={10} className="text-center text-muted-foreground py-10" data-testid="empty-admin-payments">
                      {(stateFilter !== "__all__" || kindFilter !== "__all__" || since) ? (
                        <div className="flex flex-col items-center gap-2">
                          <Receipt className="h-6 w-6 opacity-40" />
                          <div className="text-sm font-medium">No payments match the current filters</div>
                          <div className="text-xs">
                            {stateFilter !== "__all__" ? <>State <span className="font-mono">{stateFilter}</span></> : null}
                            {stateFilter !== "__all__" && (kindFilter !== "__all__" || since) ? " · " : null}
                            {kindFilter !== "__all__" ? <>Kind <span className="font-mono">{kindFilter}</span></> : null}
                            {kindFilter !== "__all__" && since ? " · " : null}
                            {since ? <>Since <span className="font-mono">{since}</span></> : null}
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 mt-1"
                            data-testid="button-clear-payment-filters"
                            onClick={() => { setStateFilter("__all__"); setKindFilter("__all__"); setSince(""); setOffset(0); }}
                          >
                            Clear filters
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-2">
                          <Receipt className="h-6 w-6 opacity-40" />
                          <div className="text-sm font-medium">No payments recorded yet</div>
                          <div className="text-xs max-w-md">
                            {/* WAVE 117 · FINDING 4 — the `payment_ledger` table name is
                                gone from the empty state; the diagnosis it was there to
                                support (a gateway that is not reaching us) is kept. */}
                            Payments appear here once a gateway confirmation lands and is recorded on
                            <span className="font-medium"> this durable ledger</span>. If you expected
                            entries, verify the gateway is configured and that its confirmations are
                            reaching Capavate.
                          </div>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((p) => {
                    const tone = STATE_TONE[p.state] ?? { bg: "bg-slate-100", text: "text-slate-700" };
                    return (
                      <TableRow key={p.id} data-testid={`row-payment-${p.id}`}>
                        <TableCell className="font-mono text-[11px]">{p.id}</TableCell>
                        <TableCell className="font-mono text-[11px]">{p.intentId}</TableCell>
                        <TableCell className="text-[11px]" data-testid={`cell-payment-customer-${p.id}`}>
                          {p.displayLabel ?? p.customerId}
                          {/* post-build C-4: the stored identifier stays visible under the readable label */}
                          {p.displayLabel && p.displayLabel !== p.customerId ? (
                            <div className="font-mono text-[10px] text-muted-foreground" data-testid={`text-payment-customer-id-${p.id}`}>{p.customerId}</div>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-right font-mono text-[12px]" data-testid={`cell-payment-amount-${p.id}`}>
                          {p.waived ? (
                            /* M-6 (post-build B-7): a waiver is an explicit status, never a bare zero. */
                            <span className="text-slate-600 text-[11px] font-sans" data-testid={`badge-payment-waived-${p.id}`}>
                              Waived{typeof p.amount === "number" && p.amount > 0 && p.currency ? ` (${fmtMoney(p.amount, p.currency)})` : ""}
                            </span>
                          ) : p.unknownAmount || p.amount === null || p.amount === undefined || !p.currency ? (
                            <span
                              className="text-amber-700 text-[11px] font-sans"
                              title={unknownAmountBody}
                              data-testid={`badge-payment-unknown-amount-${p.id}`}
                            >
                              Amount unknown
                            </span>
                          ) : (
                            <>
                              {fmtMoney(p.amount, p.currency)}
                              {p.currencyAssumed ? (
                                <span
                                  className="ml-1 text-[10px] text-amber-700 font-sans"
                                  data-testid={`badge-payment-currency-assumed-${p.id}`}
                                >
                                  (currency assumed)
                                </span>
                              ) : null}
                            </>
                          )}
                          {p.invoiceDisposition ? (
                            <div className="text-[10px] text-amber-700 font-sans" data-testid={`badge-payment-disposition-${p.id}`}>
                              {DISPOSITION_LABELS[p.invoiceDisposition.kind] ?? p.invoiceDisposition.kind.replace(/_/g, " ")}
                            </div>
                          ) : null}
                          {(() => {
                            const rawAfter =
                              typeof p.receivedAfter === "string" && p.receivedAfter.trim()
                                ? p.receivedAfter.trim()
                                : p.receivedAfterWaiver
                                  ? "waiver"
                                  : null;
                            if (!rawAfter) return null;
                            return (
                              <div
                                className="text-[10px] text-amber-700 font-sans"
                                data-testid={`badge-payment-received-after-${p.id}`}
                              >
                                {receivedAfterBadgeText(receivedAfterBody, rawAfter)}
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell><Badge className={`text-[10px] border-0 ${tone.bg} ${tone.text}`}>{p.state}</Badge></TableCell>
                        <TableCell className="text-[11px]" data-testid={`cell-payment-kind-${p.id}`}>
                          {p.displayKind ?? p.kind}
                          {p.displayKind && p.kind && p.displayKind !== p.kind ? (
                            <div className="font-mono text-[10px] text-muted-foreground" data-testid={`text-payment-kind-raw-${p.id}`}>{p.kind}</div>
                          ) : null}
                        </TableCell>
                        {/* v25.32 A4 — plan/period end/payment date; em-dash when DB has no value (never synthesized). */}
                        <TableCell className="text-[11px]" data-testid={`cell-payment-plan-${p.id}`}>{p.plan ?? "—"}</TableCell>
                        <TableCell className="text-[11px]" data-testid={`cell-payment-period-end-${p.id}`}>{p.periodEnd ? fmtDate(p.periodEnd) : "—"}</TableCell>
                        <TableCell className="text-[11px]" data-testid={`cell-payment-payment-date-${p.id}`}>{p.paymentDate ? fmtDate(p.paymentDate) : "—"}</TableCell>
                        <TableCell className="text-[11px]">{fmtDate(p.ts)}</TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>

            {/* WAVE 22 · ITEM 4 — the refusal is a SIBLING of the table, placed
                AFTER it, and deliberately NOT a <TableRow>. Two reasons:
                (1) the silent-drop guard identifies panel bodies by positional
                    path (e.g. TableBody>TableRow#7). Inserting rows ahead of
                    existing ones renumbers every later row and the guard
                    correctly reports the originals as DROPPED. The first
                    attempt at this fix did exactly that and produced 22 drops.
                (2) a refusal is not a row of the ledger; rendering it as one
                    invites it to be read as data.
                When the query errors, `isSuccess` is false so the body above
                renders no rows at all — the table is genuinely empty of claims,
                and the assertion about WHY lives here. */}
            {isError && (
              <div className="mt-4">
                <LoadFailedRefusal
                  what="the payment ledger"
                  testId="admin-payments-error"
                  onRetry={() => void refetch()}
                  isRetrying={isFetching}
                />
              </div>
            )}
            {!isLoading && !isError && !isSuccess && (
              <div className="mt-4 text-center text-muted-foreground text-sm" data-testid="admin-payments-not-loaded">
                The payment ledger has not loaded. Check your connection.
              </div>
            )}

            {/* Pagination */}
            <div className="flex items-center justify-between mt-4 text-xs text-muted-foreground">
              <span data-testid="text-payments-range">
                {total === 0 ? "0 results" : `${pageStart}–${pageEnd} of ${total}`}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7"
                  disabled={offset === 0 || isFetching}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                  data-testid="button-payments-prev"
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7"
                  disabled={pageEnd >= total || isFetching}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                  data-testid="button-payments-next"
                >
                  Next
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </PageBody>
    </>
  );
}
