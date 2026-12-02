/* v25.33 Consortium Partner Payment Model — DB-driven, no in-memory.
 * /admin/partner-pl — partner profit & loss view. Aggregates partner_billing_entries
 * DB-direct via GET /api/admin/partner-pl (referral commissions + SPV deployment
 * fees + any other entry kinds). Totals by status and per-entry rows are computed
 * server-side from the database; the page renders them verbatim. "Mark paid"
 * reconciles a single entry via POST /api/admin/partner-pl/:entryId/mark-paid.
 */
import { useState } from "react";
import { CompanyReferralEarningsPanel } from "@/components/partner/CompanyReferralEarnings";
import { formatMinor, formatCount } from "@/lib/currency"; /* v25.38 currency sweep */
import { formatMinorOrUnavailable } from "@/lib/moneyDisplay"; /* WAVE 55 · R6 */
import { useQuery, useMutation } from "@tanstack/react-query";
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
import { BarChart3, CheckCircle2 } from "lucide-react";
import { apiRequest, queryClient, ApiError } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
/* WAVE 3A (P-3) — shared fraction→percent display helper. */
import { formatFractionAsPercent } from "@/lib/percentDisplay";
import { fmtLocaleDate } from "@/lib/format"; /* WAVE 87 · ITEM 1 */
/* PRICING SCHEDULES WAVE L · A-WL-8, M-6, M-7, M-9 — every sentence on the new
 * prompts and the direction panel is a guidance record read through the reader. */
import { useGuidance, guidanceBody, GUIDANCE_UNAVAILABLE_TEXT } from "@/lib/guidance";

/** The guidance keys this page reads (seeded in scripts/guidance/seed_inputs/pricing_l/items/PL-B.json). */
export const PARTNER_PL_GUIDANCE_KEYS = [
  "money.mark_paid.reference_required",
  "money.waive.reason_required",
  "money.pl.direction_split",
  "money.pl.unclassified",
  "money.pl.waive_prompt",
  /* Post-build review B-6 and A-6: every refusal the mark-paid and waive routes can return has its sentence loaded. */
  "money.entry.not_found",
  "money.entry.not_open",
  "money.entry.amount_not_positive",
  "money.waive.not_capavate_owed",
  "money.waive.admin_actor_required",
] as const;

/** Readers of the rows a Partner P&L action changes (B-6); invalidated by prefix after mark-paid and waive. */
export const LEDGER_READER_QUERY_KEYS = [
  "/api/admin/payments",
  "/api/admin/invoices",
  "/api/admin/consortium-spv/deployment-fee/reconciliation",
] as const;

type MoneyDirection = "owed_to_capavate" | "owed_to_partner";
type DirectionCell = { pendingMinor: number; paidMinor: number; waivedMinor: number; entries: number };

interface PLEntry {
  id: string;
  partnerId: string;
  partnerName: string | null;
  dealRef: string | null;
  entryKind: string | null;
  amountFundedMinor: number | null;
  commissionPct: number | null;
  commissionMinor: number | null;
  status: string;
  paidAt: string | null;
  createdAt: string | null;
  spvFundId: string | null;
  /** MSPV W5-B (LD-W5-08) — the vehicle's name (legacy or engine), null when none is recorded. */
  spvName?: string | null;
  computedVia: string | null;
  /** Wave 6 (ADM-03 CP) — the fee's recorded currency (entry, legacy vehicle or engine vehicle stamp), null when none is recorded. */
  currency: string | null;
  /** Wave 6 (ADM-03 CP) — the funded amount's currency: the engine vehicle's own currency on a deployment fee row, else null. */
  fundedCurrency?: string | null;
  /** Pricing schedules Wave L (M-9) — who owes whom; null when the kind has no direction. */
  direction?: MoneyDirection | null;
}
interface PLResponse {
  ok: boolean;
  entries: PLEntry[];
  /* WAVE 180 · ITEM A SITE 1 — each total is null when the entries in scope span
   * more than one currency. The producer no longer adds minor units across ISO
   * codes and no longer lets this page label the result USD by default. */
  totals: { pending: number | null; paid: number | null; all: number | null };
  totalsCurrency?: string | null;
  /* WAVE 180 · ITEM A SITE 1 — the label that belongs to EACH card's own figure.
   * `totalsCurrency` describes the "all" bucket only. The three buckets are
   * resolved independently by the producer, so on a mixed ledger "Paid" can be
   * entirely CAD while "Total billable" spans three currencies. Reading
   * `totalsCurrency || "USD"` for the Paid card is what would print CA$1,200.00
   * as $1,200.00. */
  totalsCurrencyByBucket?: { pending: string | null; paid: string | null; all: string | null };
  totalsAvailable?: boolean;
  totalsUnavailableReason?: "needs_fx_conversion" | "no_data" | null;
  totalsCurrencies?: string[];
  totalsByCurrency?: {
    all: Array<{ currency: string; minor: number }>;
    paid: Array<{ currency: string; minor: number }>;
    pending: Array<{ currency: string; minor: number }>;
  };
  entriesWithoutRecordedCurrency?: number;
  waivedEntries?: number;
  /** Wave 6 (ADM-03 CP) — minor units of entries with no recorded currency; never converted, never in a total. */
  unrecordedCurrencyMinor?: { pending: number; paid: number; all: number };
  /** Pricing schedules Wave L (M-9, R-4) — the cards above are the combined legacy figure. */
  totalsLabel?: string;
  byDirection?: Record<MoneyDirection, Record<string, DirectionCell>>;
  unclassified?: { count: number; kinds: string[] };
  directionWithoutRecordedCurrency?: number;
  total: number;
}

/** A refusal body from the ledger routes: code, guidance key and a plain message. */
interface LedgerRefusalBody { ok?: boolean; error?: string; code?: string; guidanceKey?: string | null; message?: string }

/* Pricing schedules Wave L — the refusal sentence: the guidance record when one is loaded, else the unavailable literal. */
export function refusalSentence(records: Record<string, { body: string }>, body: LedgerRefusalBody | null | undefined): string {
  const key = body?.guidanceKey ?? null;
  if (key && records[key]) return records[key].body;
  return GUIDANCE_UNAVAILABLE_TEXT;
}

class LedgerActionError extends Error {
  readonly body: LedgerRefusalBody;
  constructor(body: LedgerRefusalBody) {
    super(body.code || body.error || "ledger_action_failed");
    this.body = body;
  }
}

async function postLedgerAction(path: string, payload: Record<string, unknown>): Promise<unknown> {
  try {
    const r = await apiRequest("POST", path, payload);
    const j = (await r.json()) as LedgerRefusalBody;
    if (j && j.ok === false) throw new LedgerActionError(j);
    return j;
  } catch (e) {
    if (e instanceof LedgerActionError) throw e;
    if (e instanceof ApiError && e.payload && typeof e.payload === "object") throw new LedgerActionError(e.payload as LedgerRefusalBody);
    throw new LedgerActionError({});
  }
}

const STATUS_FILTERS = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "paid", label: "Paid" },
  { value: "waived", label: "Waived" },
];

const ENTRY_KIND_LABELS: Record<string, string> = {
  referral_commission: "Referral commission",
  spv_deployment_fee: "SPV deployment fee",
  spv_management_fee: "SPV mgmt fee",
  spv_closing_bonus: "SPV closing bonus",
  subscription_charge: "Subscription",
  spv_annual_vehicle_fee: "Annual vehicle fee", /* MSPV W5-B (LD-W5-08) */
};

function fmtMoney(minor: number | null, currency: string): string {
  // v25.38 — delegate to shared ISO-4217-aware formatter (2-decimal parity).
  /* WAVE 55 · R6 — `minor ?? 0` printed "$0.00" for an amount nobody has
   * recorded. This is a dense P&L table, so the owner's ruling 55-Q1 gives
   * the compact dash. A GENUINE 0 still formats as "$0.00": the helper
   * refuses only for null/undefined/"" (isUnknownNumber), never for 0. */
  return formatMinorOrUnavailable(minor, currency, { locale: "en-US" });
}
/* Wave 6 (ADM-03 CP, LD-W6-34) — a row's money cell. Formatted in its recorded currency; a dash when no amount is
   recorded; "Currency not recorded" when an amount exists but its currency does not (never USD, never a bare integer; AM-W6-19). */
function rowMoney(minor: number | null, currency: string | null): string {
  if (currency) return fmtMoney(minor, currency);
  return minor === null ? "—" : "Currency not recorded";
}
/* WAVE 87 · ITEM 1 — THIS LOCAL HELPER SHADOWED THE SAFE ONE.
   Twelve files define their own `fmtDate`/`formatIsoDate` whose body is the
   exact defect reviewer 1 reported: `new Date("2026-06-15")` parses as UTC
   midnight, so any local-time reader prints ONE DAY EARLY west of UTC (the
   owner is in New York). Only the BODY changes — every call site is untouched,
   so a timestamp renders byte-identically and nothing is restyled, while a
   date-only value now renders the day that was entered. */
/* WAVE 180 · ITEM A SITE 1 — THE SCOPE SENTENCE FOR THE THREE TOTALS CARDS.
   Exported and pure so the rule is EXECUTED by a test rather than inferred from
   JSX. The owner's rule: wherever a total is shown, state what is included, what
   is excluded and in which currency; an unexplained total IS the defect. Where
   no single figure can be derived, name why — never a fabricated zero, never a
   bare blank. NO EXCHANGE RATE IS APPLIED; this platform holds none. */
export function plTotalsScope(
  entryCount: number,
  totalsCurrency: string | null | undefined,
  currencies: string[] | undefined,
  defaultedCount: number | undefined,
): string {
  const defaulted = defaultedCount ?? 0;
  const defaultedNote = defaulted > 0
    ? ` ${defaulted} of them ${defaulted === 1 ? "is" : "are"} recorded without a currency and ${defaulted === 1 ? "is" : "are"} not added to any total.`
    : "";
  if (entryCount === 0) return "No billing entries in this filter, so there is nothing to total.";
  if (defaulted >= entryCount) return `None of the ${entryCount} entries below has a recorded currency, so no total is shown.`;
  if (totalsCurrency) {
    return `The totals are stated in ${totalsCurrency} and cover ${entryCount - defaulted} of the ${entryCount} entries below.${defaultedNote}`;
  }
  const list = (currencies ?? []).filter(Boolean);
  const named = list.length > 0 ? ` (${list.join(", ")})` : "";
  return `No combined total is shown. These ${entryCount} entries are recorded in more than one currency${named}, and this platform holds no exchange rate, as-of date or audit trail to convert them with. The per-currency figures below are the whole truth.${defaultedNote}`;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  try { return fmtLocaleDate(iso); } catch { return "—"; }
}
function kindLabel(k: string | null): string {
  if (!k) return "—";
  return ENTRY_KIND_LABELS[k] || k;
}

export default function PartnerPL() {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState("all");
  const [partnerId, setPartnerId] = useState("");

  const qs = new URLSearchParams();
  if (statusFilter !== "all") qs.set("status", statusFilter);
  if (partnerId.trim()) qs.set("partnerId", partnerId.trim());

  const { data, isLoading, error } = useQuery<PLResponse>({
    queryKey: ["/api/admin/partner-pl", statusFilter, partnerId.trim()],
    queryFn: async () => (await apiRequest("GET", `/api/admin/partner-pl?${qs.toString()}`)).json(),
    retry: false,
  });

  const guidance = useGuidance(PARTNER_PL_GUIDANCE_KEYS);
  /* Pricing schedules Wave L (M-7, M-6) — one open prompt at a time: a payment
     reference for "Mark paid", a reason for "Waive". */
  const [prompt, setPrompt] = useState<{ entryId: string; action: "mark_paid" | "waive" } | null>(null);
  const [promptValue, setPromptValue] = useState("");
  const [promptError, setPromptError] = useState<string | null>(null);
  const openPrompt = (entryId: string, action: "mark_paid" | "waive") => {
    setPrompt({ entryId, action });
    setPromptValue("");
    setPromptError(null);
  };

  /* Post-build review B-6: a mark-paid or waive here writes a cash row, an invoice line and a vehicle fee state that
     three other admin readers show; they are refreshed rather than left stale until a reload. */
  const invalidateLedgerReaders = () => {
    for (const key of LEDGER_READER_QUERY_KEYS) queryClient.invalidateQueries({ queryKey: [key] });
  };

  const markPaidMut = useMutation({
    mutationFn: async (v: { entryId: string; reference: string }) =>
      postLedgerAction(`/api/admin/partner-pl/${v.entryId}/mark-paid`, { reference: v.reference }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/partner-pl", statusFilter, partnerId.trim()] });
      invalidateLedgerReaders();
      setPrompt(null);
      toast({ title: "Entry marked paid" });
    },
    onError: (e: any) => setPromptError(refusalSentence(guidance.records, e instanceof LedgerActionError ? e.body : null)),
  });
  const waiveMut = useMutation({
    mutationFn: async (v: { entryId: string; reason: string }) =>
      postLedgerAction(`/api/admin/partner-pl/${v.entryId}/waive`, { reason: v.reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/partner-pl", statusFilter, partnerId.trim()] });
      invalidateLedgerReaders();
      setPrompt(null);
      toast({ title: "Entry waived" });
    },
    onError: (e: any) => setPromptError(refusalSentence(guidance.records, e instanceof LedgerActionError ? e.body : null)),
  });
  const submitPrompt = () => {
    if (!prompt) return;
    const value = promptValue.trim();
    if (prompt.action === "mark_paid") markPaidMut.mutate({ entryId: prompt.entryId, reference: value });
    else waiveMut.mutate({ entryId: prompt.entryId, reason: value });
  };

  const entries = data?.entries ?? [];
  /* WAVE 180 · ITEM A SITE 1 — the absent-data default is null, not 0. A zero
     here was a fabricated figure standing in for "the request has not landed". */
  const totals = data?.totals ?? { pending: null, paid: null, all: null };
  const byCurrency = data?.totalsByCurrency;
  const totalsMixed = data?.totalsAvailable === false && data?.totalsUnavailableReason === "needs_fx_conversion";
  /* WAVE 180 · ITEM A SITE 1 — one card, one figure, one label, decided together.
     A card prints a number ONLY when its OWN bucket resolved to a single currency,
     and it prints that number in THAT currency. When its own bucket is mixed it
     says so instead. There is no `|| "USD"` fallback anywhere in this decision:
     an unlabelled figure would be the very defect this site was opened for. */
  const bucketCcy = data?.totalsCurrencyByBucket;
  const cardMoney = (minor: number | null, currency: string | null | undefined): string =>
    minor === null || !currency ? "Not one figure" : fmtMoney(minor, currency);
  const scopeText = plTotalsScope(
    data?.total ?? 0,
    data?.totalsCurrency ?? null,
    data?.totalsCurrencies,
    data?.entriesWithoutRecordedCurrency,
  );

  return (
    <>
      <PageHeader
        title="Partner P&L"
        /* WAVE 117 · FINDING 4 — was "Every amount is the database commission_minor
           for that entry": a storage column named to a human. The CLAIM that
           sentence makes is the one worth keeping — nothing on this page is
           recomputed, each figure is the recorded amount — so it is stated without
           the column name. */
        description="Profit & loss across all consortium-partner billing entries — referral commissions and SPV deployment fees alike. Every amount shown is the commission recorded for that entry, never a recalculated one. Use “Mark paid” to reconcile a pending entry."
      />
      <PageBody>
        <CompanyReferralEarningsPanel admin partnerId={partnerId.trim() || undefined} />
        {/* Totals cards (DB-computed) */}
        {/* WAVE 180 · ITEM A SITE 1 — the three cards keep their identities, their
            titles and their positions; only the currency handed to the formatter
            changed, from an implicit USD default to the currency the producer
            actually derived. The scope sentence and the per-currency panel are NEW
            SIBLINGS: no existing text node or attribute on this page was reworded,
            replaced or removed. */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          <Card data-testid="card-total-all">
            {/* PP2669 · B6 / owner ruling R14 — the label now says what the figure
                sums, derived from GET /api/admin/partner-pl (partnerFeeAdminRoutes.ts):
                the recorded commission of every LEGACY partner billing entry in the
                current filter, pending + paid, company referral fees excluded (those
                are totalled in the Company referral earnings panel above). The ledger
                has only pending/paid statuses — nothing is netted for refunds. The
                original "Total billable" text node is kept; the qualifier is a sibling. */}
            <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Total billable <span data-testid="text-total-all-qualifier">(legacy entries only)</span></CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold text-[#041e41]">{cardMoney(totals.all, bucketCcy ? bucketCcy.all : data?.totalsCurrency)}</p>
              <p className="mt-1 text-[11px] text-muted-foreground" data-testid="text-total-all-explainer">
                Recorded commission on every legacy partner billing entry in this view (referral commissions, SPV fees, revenue-share credits), pending and paid together. Waived entries are left out{typeof data?.waivedEntries === "number" && data.waivedEntries > 0 ? ` (${data.waivedEntries} in this view)` : ""}. Company referral fees are not included — they are totalled in the Company referral earnings panel above. Refunds are not deducted.
              </p>
            </CardContent>
          </Card>
          <Card data-testid="card-total-pending">
            <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Pending</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold text-amber-600">{cardMoney(totals.pending, bucketCcy ? bucketCcy.pending : data?.totalsCurrency)}</p></CardContent>
          </Card>
          <Card data-testid="card-total-paid">
            <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Paid</CardTitle></CardHeader>
            <CardContent><p className="text-2xl font-semibold text-emerald-600">{cardMoney(totals.paid, bucketCcy ? bucketCcy.paid : data?.totalsCurrency)}</p></CardContent>
          </Card>
        </div>
        {!isLoading && !error && (
          <p className="text-xs text-muted-foreground mb-4" data-testid="text-pl-totals-scope">{scopeText}</p>
        )}
        {!isLoading && !error && (data?.entriesWithoutRecordedCurrency ?? 0) > 0 && (
          <p className="text-xs text-muted-foreground mb-4" data-testid="text-pl-unrecorded">
            Recorded without a currency: {formatCount(data?.unrecordedCurrencyMinor?.all ?? 0)} minor units ({formatCount(data?.unrecordedCurrencyMinor?.pending ?? 0)} pending, {formatCount(data?.unrecordedCurrencyMinor?.paid ?? 0)} paid). These are counts in the smallest unit of a currency that was not saved, not dollars; they are not converted and not added to any total.
          </p>
        )}
        {totalsMixed && byCurrency && (
          <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3" data-testid="panel-pl-totals-by-currency">
            <p className="text-xs font-medium text-amber-900">Billable, pending and paid — per currency</p>
            <ul className="mt-1 space-y-0.5">
              {byCurrency.all.map((r) => {
                const pend = byCurrency.pending.find((x) => x.currency === r.currency);
                const paid = byCurrency.paid.find((x) => x.currency === r.currency);
                return (
                  <li key={r.currency} className="text-xs font-mono text-amber-900" data-testid={`text-pl-ccy-${r.currency}`}>
                    {r.currency}: {fmtMoney(r.minor, r.currency)} billable · {fmtMoney(pend?.minor ?? 0, r.currency)} pending · {fmtMoney(paid?.minor ?? 0, r.currency)} paid
                  </li>
                );
              })}
            </ul>
            <p className="mt-1 text-[11px] text-amber-800">These are not added together. Converting them would need an exchange rate, an as-of date and an audit trail, none of which this platform holds.</p>
          </div>
        )}

        {/* Pricing schedules Wave L (M-9) — owed to Capavate and owed to the partner are
            two separate figures per currency, never added together; the three cards
            above are the combined legacy figure (register R-4). */}
        {!isLoading && !error && data?.byDirection && (
          <div className="mb-4 rounded-md border p-3" data-testid="panel-pl-by-direction">
            {data.totalsLabel ? (
              <p className="text-[11px] text-muted-foreground" data-testid="text-pl-totals-label">Cards above: {data.totalsLabel}</p>
            ) : null}
            <p className="text-xs text-muted-foreground" data-testid="text-pl-direction-help">{guidanceBody(guidance, "money.pl.direction_split")}</p>
            {(["owed_to_capavate", "owed_to_partner"] as const).map((dir) => {
              const cells = Object.entries(data.byDirection?.[dir] ?? {});
              return (
                <div key={dir} className="mt-2" data-testid={`pl-direction-${dir}`}>
                  <p className="text-xs font-medium">{dir === "owed_to_capavate" ? "Owed to Capavate" : "Owed to the partner"}</p>
                  {cells.length === 0 ? (
                    <p className="text-xs text-muted-foreground" data-testid={`text-pl-direction-${dir}-none`}>—</p>
                  ) : (
                    <ul className="space-y-0.5">
                      {cells.map(([ccy, c]) => (
                        <li key={ccy} className="text-xs font-mono" data-testid={`text-pl-direction-${dir}-${ccy}`}>
                          {ccy}: {fmtMoney(c.pendingMinor, ccy)} pending · {fmtMoney(c.paidMinor, ccy)} paid · {fmtMoney(c.waivedMinor, ccy)} waived
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
            {(data.unclassified?.count ?? 0) > 0 && (
              <p className="mt-2 text-xs text-amber-800" data-testid="text-pl-unclassified">
                {formatCount(data.unclassified!.count)} unclassified ({data.unclassified!.kinds.join(", ")}). {guidanceBody(guidance, "money.pl.unclassified")}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 mb-4">
          <Input
            value={partnerId}
            onChange={(e) => setPartnerId(e.target.value)}
            placeholder="Filter by partner id (optional)…"
            className="w-72"
            data-testid="input-pl-partner-id"
          />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-48" data-testid="select-pl-status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUS_FILTERS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#041e41]" /> Billing entries ({data?.total ?? 0})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-sm text-muted-foreground" data-testid="text-pl-loading">Loading partner P&L…</p>
            ) : error ? (
              <p className="text-sm text-rose-600" data-testid="text-pl-error">Could not load partner P&L. Please retry.</p>
            ) : entries.length === 0 ? (
              <div className="text-center py-10" data-testid="empty-pl">
                <BarChart3 className="h-8 w-8 mx-auto text-muted-foreground/50 mb-2" />
                <p className="text-sm text-muted-foreground">
                  No billing entries for this filter. Referral commissions and SPV deployment fees appear here as deals close.
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Partner</TableHead>
                    <TableHead>Kind</TableHead>
                    <TableHead>Deal / SPV</TableHead>
                    <TableHead className="text-right">Funded</TableHead>
                    <TableHead className="text-right">Rate</TableHead>
                    <TableHead className="text-right">Billable</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((e) => (
                    <TableRow key={e.id} data-testid={`row-pl-${e.id}`}>
                      <TableCell className="font-medium">{e.partnerName || e.partnerId}</TableCell>
                      <TableCell><Badge variant="outline">{kindLabel(e.entryKind)}</Badge></TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {e.dealRef || e.spvFundId || "—"}
                        {e.spvName ? <div className="text-foreground" data-testid={`pl-spv-name-${e.id}`}>{e.spvName}</div> : null}
                      </TableCell>
                      <TableCell className="text-right text-xs">{e.amountFundedMinor ? rowMoney(e.amountFundedMinor, e.fundedCurrency ?? null) : "—"}</TableCell>
                      <TableCell className="text-right text-xs">
                        {/* WAVE 3A (P-3) — `partner_billing_entries.commission_pct`
                            is a REAL holding a FRACTION. Every writer proves it:
                            partnerConsortiumRoutes.ts:285-295 inserts the same
                            `pct` it multiplies by (`amount_minor * pct`),
                            resolved from COMMISSION_RATE (0.02–0.06) at :57-60;
                            spvDeploymentFee.ts:115 and partnerRevShare.ts:179
                            insert literal 0 for flat fees. Rendering the bare
                            value showed a 2% commission as "0.02%". Display-only
                            fix — the column is untouched. 0 keeps falling through
                            to "—" (flat-fee rows have no percentage). */}
                        {e.commissionPct ? formatFractionAsPercent(e.commissionPct, { digits: 2 }) : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-right font-medium">{rowMoney(e.commissionMinor, e.currency)}</TableCell>
                      <TableCell>
                        <Badge variant={e.status === "paid" ? "positive" : "secondary"}>{e.status}</Badge>
                      </TableCell>
                      <TableCell className="text-xs">{fmtDate(e.createdAt)}</TableCell>
                      <TableCell>
                        {e.status === "pending" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openPrompt(e.id, "mark_paid")}
                            disabled={markPaidMut.isPending}
                            data-testid={`button-mark-paid-${e.id}`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-600" /> Mark paid
                          </Button>
                        )}
                        {e.status === "pending" && e.direction === "owed_to_capavate" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openPrompt(e.id, "waive")}
                            disabled={waiveMut.isPending}
                            data-testid={`button-waive-${e.id}`}
                          >
                            Waive
                          </Button>
                        )}
                        {prompt?.entryId === e.id && (
                          <div className="mt-2 w-64 space-y-1" data-testid={`prompt-${prompt.action === "mark_paid" ? "mark-paid" : "waive"}-${e.id}`}>
                            <p className="text-[11px] text-muted-foreground" data-testid={`text-prompt-help-${e.id}`}>
                              {prompt.action === "mark_paid"
                                ? guidanceBody(guidance, "money.mark_paid.reference_required")
                                : guidanceBody(guidance, "money.pl.waive_prompt")}
                            </p>
                            <Input
                              value={promptValue}
                              onChange={(ev) => setPromptValue(ev.target.value)}
                              placeholder={prompt.action === "mark_paid" ? "Payment reference" : "Reason"}
                              data-testid={prompt.action === "mark_paid" ? `input-mark-paid-reference-${e.id}` : `input-waive-reason-${e.id}`}
                            />
                            {promptError ? (
                              <p className="text-[11px] text-rose-700" role="alert" data-testid={`text-prompt-error-${e.id}`}>{promptError}</p>
                            ) : null}
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                onClick={submitPrompt}
                                disabled={markPaidMut.isPending || waiveMut.isPending}
                                data-testid={prompt.action === "mark_paid" ? `button-confirm-mark-paid-${e.id}` : `button-confirm-waive-${e.id}`}
                              >
                                {prompt.action === "mark_paid" ? "Record payment" : "Waive entry"}
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setPrompt(null)} data-testid={`button-cancel-prompt-${e.id}`}>
                                Cancel
                              </Button>
                            </div>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </PageBody>
    </>
  );
}
