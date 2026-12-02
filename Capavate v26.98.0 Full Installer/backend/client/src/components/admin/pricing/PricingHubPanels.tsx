/**
 * MSPV Wave 5 (release 26.86.0) · W5-B — the new panels of Pricing & Payments.
 *
 * Mounted by client/src/pages/admin/AdminFeesConsolidated.tsx, which must not carry
 * a storage name or a request path on any line it adds (w83), so every read and
 * write the new tabs make lives here:
 *
 *   - PricingOverviewPanel: who pays what. Every amount is a row of the Price Source
 *     Map (GET /api/admin/pricing-console/source-map, the same read and cache key the
 *     Price Source Map tab uses). A row the map does not return shows no amount.
 *   - VehicleFeesPanel: the three charging moments of a Consortium Partner vehicle,
 *     which amount wins, the two platform defaults (read from the source map and
 *     saved through the existing PUT /api/admin/platform-fees/:key, where a zero has
 *     to be declared), and the last run of the annual fee job
 *     (GET /api/admin/mspv/schedulers, read only).
 *   - DiscountsReferralsIntro: the three ways to pay less or earn, as text.
 *   - FeeSchedulesJumpList: a jump list for the long Fee Schedules tab.
 */
import { useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AppCard } from "@/components/ui/app-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useGuidance, guidanceBody } from "@/lib/guidance";
import { formatMinorOrUnavailable } from "@/lib/moneyDisplay";
import { billingPeriodPhrase } from "@/lib/partnerDisplay";
import { decimalStringToMinor, moneyInputRefusalMessage } from "@/lib/currency";
import { serverRefusalMessage } from "@/lib/serverRefusalMessage";
import { pricingSourcePlainLabel } from "@/lib/pricingSourceLabels";

const SOURCE_MAP_KEY = "/api/admin/pricing-console/source-map";
const SCHEDULERS_KEY = "/api/admin/mspv/schedulers";
const PLATFORM_FEES_KEY = "/api/admin/platform-fees";
const SCHEDULED_JOBS_PAGE = "/admin/mspv/schedulers";

/** The annual fee job's scheduler key (server/lib/uxWave5/constants.ts PARTNER_ANNUAL_VEHICLE_FEE_JOB). */
export const PARTNER_ANNUAL_VEHICLE_FEE_JOB = "partner_annual_vehicle_fee";

const DEPLOYMENT_FEE_ROW = "consortium.spv_deployment_fee";
const ANNUAL_FEE_ROW = "consortium.spv_annual_vehicle_fee";

export interface PriceSourceRow {
  id: string;
  label: string;
  area: string;
  authoritativeSource: string;
  authoritativeKey: string | null;
  amountMinor: number | null;
  currency: string | null;
  billingPeriod: string | null;
  error: string | null;
  editorTab: string;
  note?: string;
}

interface PriceSourceResponse {
  ok?: boolean;
  prices?: PriceSourceRow[];
}

function useSourceMap() {
  return useQuery<PriceSourceResponse>({ queryKey: [SOURCE_MAP_KEY], staleTime: 0 });
}

function amountLine(row: PriceSourceRow): string | null {
  if (row.error || row.amountMinor === null || !row.currency) return null;
  const period = billingPeriodPhrase(row.billingPeriod);
  const amount = formatMinorOrUnavailable(row.amountMinor, row.currency);
  return period ? `${amount} ${period}` : amount;
}

function SourceRowLine({ row, testPrefix }: { row: PriceSourceRow; testPrefix: string }) {
  const amount = amountLine(row);
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-2 py-1" data-testid={`${testPrefix}-${row.id}`}>
      <span className="text-sm text-foreground">{row.label}</span>
      <span className="text-sm font-semibold" data-testid={`${testPrefix}-amount-${row.id}`}>
        {amount ?? "No amount on record"}
      </span>
      <span className="basis-full text-xs text-muted-foreground">
        From the {pricingSourcePlainLabel(row.authoritativeSource)}.{row.note ? ` ${row.note}.` : ""}
      </span>
    </li>
  );
}

type AudienceCard = {
  key: string;
  eyebrow: string;
  title: string;
  description: string;
  area: string | null;
  tabs: Array<{ key: string; label: string }>;
};

const AUDIENCE_CARDS: AudienceCard[] = [
  {
    key: "capavate",
    eyebrow: "Who pays: founders",
    title: "Capavate (founders)",
    description: "What a founder company pays to use Capavate for its rounds and cap table.",
    area: "capavate",
    tabs: [
      { key: "capavate-annual", label: "Annual plan price" },
      { key: "capavate-pricing", label: "Pricing & gateway" },
      { key: "pricing-models", label: "Pricing models" },
    ],
  },
  {
    key: "collective",
    eyebrow: "Who pays: Collective members",
    title: "Collective (members)",
    description: "Membership tiers, subscriptions and the schedules that bill them.",
    area: "collective",
    tabs: [
      { key: "collective-tiers", label: "Tiers" },
      { key: "collective-subscriptions", label: "Subscriptions" },
      { key: "collective-payment-schedules", label: "Payment schedules" },
      { key: "collective-pl", label: "Collective P&L" },
    ],
  },
  {
    key: "consortium",
    eyebrow: "Who pays: Consortium Partners",
    title: "Consortium Partners",
    description: "Partner subscriptions, plus every fee a partner pays for the vehicles (SPVs) it runs.",
    area: "consortium",
    tabs: [
      { key: "vehicle-fees", label: "Vehicle (SPV) fees" },
      { key: "tier-prices", label: "Subscription tiers" },
      { key: "tier-display-cadence", label: "Tier display & cadence" },
      { key: "commission-rates", label: "Commission rates" },
      { key: "consortium-promotions", label: "Promotions" },
      { key: "partner-pl", label: "Partner P&L" },
    ],
  },
  {
    key: "platform",
    eyebrow: "Everyone",
    title: "Platform-wide",
    description: "Prices and switches that apply across audiences.",
    area: "admin",
    tabs: [
      { key: "application-fee", label: "Application fee" },
      { key: "discount-codes", label: "Discount codes" },
      { key: "discounts-referrals", label: "Discount codes & referrals" },
      { key: "config", label: "Settings & switches" },
    ],
  },
  {
    key: "money",
    eyebrow: "What was actually paid",
    title: "Money in, money out",
    description: "Payments received and the ledger of invoices raised.",
    area: null,
    tabs: [
      { key: "payments", label: "Payments" },
      { key: "ledger-invoices", label: "Ledger & Invoices" },
    ],
  },
  {
    key: "check",
    eyebrow: "Check and diagnose",
    title: "Check and diagnose",
    description: "Where each price comes from, and whether what is shown matches what is charged.",
    area: null,
    tabs: [
      { key: "source-map", label: "Price source map" },
      { key: "displayed-vs-charged", label: "Displayed vs Charged" },
      { key: "fee-schedules", label: "Everything on one page" },
    ],
  },
];

/** Opens the "Where each kind of price is set" guide above the tabs and scrolls to it. */
function openSourceGuide(): void {
  const guide = document.querySelector<HTMLDetailsElement>('[data-testid="admin-fees-pricing-guide"]');
  if (!guide) return;
  guide.open = true;
  guide.scrollIntoView?.({ behavior: "smooth", block: "start" });
}

export function PricingOverviewPanel({ onGoToTab }: { onGoToTab: (tab: string) => void }) {
  const q = useSourceMap();
  const prices = q.data?.prices ?? [];
  return (
    <div className="space-y-6" data-testid="tab-overview">
      <AppCard>
        <p className="text-sm text-muted-foreground">
          Every price on the platform, organised by who pays it. Open a card to set a price; the Money and Check
          sections show what was actually charged.
        </p>
        <ol className="mt-4 grid gap-3 sm:grid-cols-3" data-testid="overview-steps">
          <li className="rounded-md border border-border p-3">
            <p className="text-sm font-semibold">1. Set the price</p>
            <p className="text-xs text-muted-foreground">Pick the audience below and open the editor for that fee.</p>
          </li>
          <li className="rounded-md border border-border p-3">
            <p className="text-sm font-semibold">2. See how it is charged</p>
            <p className="text-xs text-muted-foreground">
              Each editor names the moment the fee is taken: checkout, approval, deployment or an anniversary.
            </p>
          </li>
          <li className="rounded-md border border-border p-3">
            <p className="text-sm font-semibold">3. Check the money</p>
            <p className="text-xs text-muted-foreground">
              Payments, Ledger &amp; Invoices and Displayed vs Charged show what customers actually paid.
            </p>
          </li>
        </ol>
        <p className="mt-3 text-sm">
          <button type="button" className="underline" onClick={openSourceGuide} data-testid="overview-open-source-guide">
            Open the detailed source guide
          </button>
        </p>
      </AppCard>

      {q.isError ? (
        <p className="text-sm text-amber-700" data-testid="overview-prices-unavailable">
          The price list could not be read, so no amount is shown on these cards.
          <Button size="sm" variant="outline" className="ml-2" onClick={() => q.refetch()}>
            Retry
          </Button>
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {AUDIENCE_CARDS.map((card) => {
          const rows = card.area ? prices.filter((p) => p.area === card.area) : [];
          return (
            <AppCard key={card.key} data-testid={`overview-card-${card.key}`}>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{card.eyebrow}</p>
              <h3 className="text-base font-semibold">{card.title}</h3>
              <p className="text-sm text-muted-foreground">{card.description}</p>
              {card.area && !q.isLoading && !q.isError ? (
                rows.length > 0 ? (
                  <ul className="mt-3 divide-y divide-border">
                    {rows.map((row) => (
                      <SourceRowLine key={row.id} row={row} testPrefix="overview-price" />
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs text-muted-foreground" data-testid={`overview-card-empty-${card.key}`}>
                    No price for this audience is on the price list.
                  </p>
                )
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {card.tabs.map((t) => (
                  <Button
                    key={t.key}
                    size="sm"
                    variant="outline"
                    onClick={() => onGoToTab(t.key)}
                    data-testid={`overview-goto-${card.key}-${t.key}`}
                  >
                    {t.label}
                  </Button>
                ))}
              </div>
            </AppCard>
          );
        })}
      </div>
    </div>
  );
}

/* ── Vehicle (SPV) fees ──────────────────────────────────────────────────── */

const VEHICLE_FEE_GUIDANCE_KEYS = [
  "fees.admin.charging_moments.what",
  "fees.admin.annual_vehicle.what",
  "fees.admin.annual_vehicle.run_summary",
] as const;

interface PlatformFeesWire {
  ok?: boolean;
  fees?: Array<{ key: string; updatedAt: string | null; updatedByUserId: string | null }>;
}

/** "Last edited" for one platform_fees row, read from the same list the hub invalidates after a
 *  save (post-build review A: the editor saved correctly but showed no provenance afterwards). */
function platformFeeEditedLine(wire: PlatformFeesWire | undefined, key: string): string {
  const fee = wire?.fees?.find((f) => f.key === key);
  if (!fee) return "Last edited: unavailable";
  if (!fee.updatedAt) return "Last edited: never (seeded value)";
  const when = String(fee.updatedAt).slice(0, 16).replace("T", " ") + " UTC";
  return fee.updatedByUserId ? `Last edited ${when} by ${fee.updatedByUserId}` : `Last edited ${when}`;
}

function PlatformDefaultEditor({ row, rowId, label }: { row: PriceSourceRow | undefined; rowId: string; label: string }) {
  const [editing, setEditing] = useState(false);
  const platformFees = useQuery<PlatformFeesWire>({ queryKey: [PLATFORM_FEES_KEY], staleTime: 0 });
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("");
  const [free, setFree] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async (body: { amountMinor: number; currency: string; intentionalZero: boolean; intentionalZeroReason: string }) => {
      if (!row?.authoritativeKey) throw new Error("This price has no key on record, so it cannot be saved here.");
      const res = await apiRequest("PUT", `${PLATFORM_FEES_KEY}/${encodeURIComponent(row.authoritativeKey)}`, body);
      return res.json();
    },
    onSuccess: () => {
      setSaved("Saved. The amount shown here is read back from the price list.");
      setEditing(false);
      queryClient.invalidateQueries({ queryKey: [SOURCE_MAP_KEY] });
      queryClient.invalidateQueries({ queryKey: [PLATFORM_FEES_KEY] });
    },
    onError: (e: Error) => setError(serverRefusalMessage(e) ?? e.message),
  });

  const start = () => {
    setError(null);
    setSaved(null);
    setAmount("");
    setCurrency(row?.currency ?? "");
    setFree(false);
    setReason("");
    setEditing(true);
  };

  const submit = () => {
    setError(null);
    const ccy = currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(ccy)) {
      setError("Enter a three-letter currency code, for example USD. Nothing was saved.");
      return;
    }
    let minor: number;
    try {
      minor = decimalStringToMinor(amount.trim(), ccy);
    } catch (err) {
      setError(`${moneyInputRefusalMessage(err, ccy)} Nothing was saved.`);
      return;
    }
    if (minor < 0) {
      setError("An amount cannot be negative. Nothing was saved.");
      return;
    }
    if (minor === 0 && !(free && reason.trim())) {
      setError("A fee of zero has to be declared: tick \"This really is free\" and write the reason. Nothing was saved.");
      return;
    }
    save.mutate({ amountMinor: minor, currency: ccy, intentionalZero: minor === 0 && free, intentionalZeroReason: minor === 0 ? reason.trim() : "" });
  };

  const shown = row ? amountLine(row) : null;
  return (
    <div className="rounded-md border border-border p-3" data-testid={`vehicle-fee-default-${rowId}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-sm font-semibold" data-testid={`vehicle-fee-default-amount-${rowId}`}>
          {shown ?? "No amount on record"}
        </span>
      </div>
      {row?.error ? <p className="mt-1 text-xs text-amber-700">{row.error}</p> : null}
      <p className="mt-1 text-xs text-muted-foreground" data-testid={`vehicle-fee-default-edited-${rowId}`}>
        {platformFees.isError ? "Last edited: could not be read" : platformFeeEditedLine(platformFees.data, rowId)}
      </p>
      {saved ? <p className="mt-1 text-xs text-emerald-700" data-testid={`vehicle-fee-default-saved-${rowId}`}>{saved}</p> : null}
      {!editing ? (
        <Button size="sm" variant="outline" className="mt-2" disabled={!row} onClick={start} data-testid={`vehicle-fee-default-edit-${rowId}`}>
          Edit
        </Button>
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div>
            <Label htmlFor={`vf-amount-${rowId}`}>Amount</Label>
            <Input id={`vf-amount-${rowId}`} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 150.00" data-testid={`vehicle-fee-default-input-${rowId}`} />
          </div>
          <div>
            <Label htmlFor={`vf-currency-${rowId}`}>Currency</Label>
            <Input id={`vf-currency-${rowId}`} value={currency} onChange={(e) => setCurrency(e.target.value)} placeholder="USD" data-testid={`vehicle-fee-default-currency-${rowId}`} />
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} data-testid={`vehicle-fee-default-free-${rowId}`} />
            This really is free
          </label>
          {free ? (
            <div className="sm:col-span-2">
              <Label htmlFor={`vf-reason-${rowId}`}>Why it is free (kept in the audit record)</Label>
              <Input id={`vf-reason-${rowId}`} value={reason} onChange={(e) => setReason(e.target.value)} data-testid={`vehicle-fee-default-reason-${rowId}`} />
            </div>
          ) : null}
          {error ? (
            <p className="text-sm text-rose-700 sm:col-span-2" role="alert" data-testid={`vehicle-fee-default-error-${rowId}`}>
              {error}
            </p>
          ) : null}
          <div className="flex gap-2 sm:col-span-2">
            <Button size="sm" onClick={submit} disabled={save.isPending} data-testid={`vehicle-fee-default-save-${rowId}`}>
              Save
            </Button>
            <Button size="sm" variant="outline" onClick={() => setEditing(false)} disabled={save.isPending}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

interface SchedulerRunWire {
  endedAt: string | null;
  outcome: string | null;
  summary: string | null;
  error: string | null;
}
interface SchedulersWire {
  ok?: boolean;
  schedulers?: {
    jobs?: Array<{ job: string; lastRun?: { state: "available"; value: SchedulerRunWire | null } | { state: "unavailable"; reason: string } }>;
  };
}

/** Reads one count out of the job's summary line ("<n> annual fee entries created, …"). */
function summaryCount(summary: string, phrase: string): string | null {
  const m = new RegExp(`(\\d+) ${phrase}`).exec(summary);
  return m ? m[1] : null;
}

function LastAnnualFeeRun({ runSummaryHelp }: { runSummaryHelp: string }) {
  const q = useQuery<SchedulersWire>({ queryKey: [SCHEDULERS_KEY], staleTime: 0 });
  const job = q.data?.schedulers?.jobs?.find((j) => j.job === PARTNER_ANNUAL_VEHICLE_FEE_JOB);
  const lastRun = job?.lastRun;
  let line: string | null = null;
  if (q.isError || lastRun?.state === "unavailable") {
    line = "The last run of the annual fee job could not be read.";
  } else if (lastRun?.state === "available" && lastRun.value && lastRun.value.endedAt) {
    const run = lastRun.value;
    const ended = run.endedAt!.slice(0, 16).replace("T", " ");
    if (run.outcome === "ok" && run.summary) {
      const created = summaryCount(run.summary, "annual fee entries created");
      const zero = summaryCount(run.summary, "skipped at zero");
      const missed = summaryCount(run.summary, "missed");
      const refused = summaryCount(run.summary, "refused");
      line =
        created !== null && zero !== null && missed !== null && refused !== null
          ? `Last annual fee run: ended ${ended} UTC; ${created} entries created, ${zero} skipped at zero, ${missed} missed, ${refused} refused.`
          : `Last annual fee run: ended ${ended} UTC. ${run.summary}`;
    } else {
      line = `Last annual fee run: ended ${ended} UTC and did not finish: ${run.error ?? "no reason recorded"}.`;
    }
  }
  if (!line) return null;
  return (
    <div className="space-y-1" data-testid="vehicle-fees-last-run">
      <p className="text-sm" data-testid="vehicle-fees-last-run-line">{line}</p>
      <p className="text-xs text-muted-foreground">{runSummaryHelp}</p>
      <p className="text-xs">
        <Link href={SCHEDULED_JOBS_PAGE} className="underline" data-testid="vehicle-fees-schedulers-link">
          Open Scheduled jobs
        </Link>
      </p>
    </div>
  );
}

export function VehicleFeesPanel() {
  const q = useSourceMap();
  const prices = q.data?.prices ?? [];
  const guidance = useGuidance(VEHICLE_FEE_GUIDANCE_KEYS, { audience: "admin" });
  return (
    <div className="space-y-6" data-testid="tab-vehicle-fees">
      <AppCard>
        <h3 className="text-base font-semibold">What every Consortium Partner pays per vehicle</h3>
        <p className="text-sm text-muted-foreground" data-testid="vehicle-fees-guidance-moments">
          {guidanceBody(guidance, "fees.admin.charging_moments.what")}
        </p>
        <ol className="mt-4 grid gap-3 sm:grid-cols-3" data-testid="vehicle-fees-moments">
          <li className="rounded-md border border-border p-3">
            <p className="text-sm font-semibold">1. When the vehicle deploys</p>
            <p className="text-xs text-muted-foreground">A one-time deployment fee.</p>
          </li>
          <li className="rounded-md border border-border p-3">
            <p className="text-sm font-semibold">2. On each anniversary</p>
            <p className="text-xs text-muted-foreground">
              An annual vehicle fee on each anniversary of the date the deployment fee became due. Nothing is recorded
              while the amount is zero.
            </p>
          </li>
          <li className="rounded-md border border-border p-3">
            <p className="text-sm font-semibold">3. While it runs and when it closes</p>
            <p className="text-xs text-muted-foreground">
              Management fee per LP per quarter and closing bonus are priced here but are not charged by the platform in
              this release.
            </p>
          </li>
        </ol>
      </AppCard>

      <AppCard data-testid="vehicle-fees-precedence">
        <h3 className="text-base font-semibold">Which amount wins</h3>
        <ol className="mt-2 space-y-1 text-sm">
          <li>1. Partner override: an amount set for one named partner.</li>
          <li>2. Tier default: an amount set for every partner on a tier.</li>
          <li>3. Platform default: the amount used when neither of the above exists.</li>
        </ol>
        <p className="mt-2 text-xs text-muted-foreground">
          Partner overrides and tier defaults are set in the fee schedules below.
        </p>
      </AppCard>

      <AppCard data-testid="vehicle-fees-platform-defaults">
        <h3 className="text-base font-semibold">Platform defaults</h3>
        <p className="text-sm text-muted-foreground" data-testid="vehicle-fees-guidance-annual">
          {guidanceBody(guidance, "fees.admin.annual_vehicle.what")}
        </p>
        <div className="mt-3 space-y-3">
          <PlatformDefaultEditor row={prices.find((p) => p.id === DEPLOYMENT_FEE_ROW)} rowId={DEPLOYMENT_FEE_ROW} label="SPV deployment fee" />
          <PlatformDefaultEditor row={prices.find((p) => p.id === ANNUAL_FEE_ROW)} rowId={ANNUAL_FEE_ROW} label="Annual vehicle fee" />
        </div>
        <div className="mt-4">
          <LastAnnualFeeRun runSummaryHelp={guidanceBody(guidance, "fees.admin.annual_vehicle.run_summary")} />
        </div>
      </AppCard>
    </div>
  );
}

/* ── Discount codes & referrals ──────────────────────────────────────────── */

export function DiscountsReferralsIntro() {
  return (
    <AppCard data-testid="tab-discounts-referrals-intro">
      <p className="text-sm text-muted-foreground">
        Ways a customer pays less or a partner earns from bringing a company. Nothing here changes a list price; list
        prices are set by audience.
      </p>
      <ol className="mt-3 grid gap-3 sm:grid-cols-3">
        <li className="rounded-md border border-border p-3">
          <p className="text-sm font-semibold">1. Discount codes</p>
          <p className="text-xs text-muted-foreground">A code a buyer types at checkout to pay less.</p>
        </li>
        <li className="rounded-md border border-border p-3">
          <p className="text-sm font-semibold">2. Partner referrals of companies</p>
          <p className="text-xs text-muted-foreground">
            A partner refers a company to Capavate; you approve it; the partner earns a share of what that company pays.
          </p>
        </li>
        <li className="rounded-md border border-border p-3">
          <p className="text-sm font-semibold">3. Referral earnings</p>
          <p className="text-xs text-muted-foreground">What partners have earned from the companies they referred.</p>
        </li>
      </ol>
    </AppCard>
  );
}

/* ── Fee Schedules jump list ─────────────────────────────────────────────── */

const FEE_SCHEDULE_SECTIONS = [
  "Tier display mode",
  "Billing cadence offered",
  "Partner tiers",
  "Collective payment schedules",
  "Consortium partner fee schedules",
] as const;

/**
 * The first child of the Fee Schedules tab. Each button scrolls to the matching
 * section, which is the next sibling at the same position (the sections themselves
 * are unchanged and keep their order).
 */
export function FeeSchedulesJumpList() {
  const ref = useRef<HTMLElement | null>(null);
  const [location] = useLocation();
  const pathname = location.split("?")[0];
  const jump = (i: number) => {
    const parent = ref.current?.parentElement;
    const target = parent?.children.item(i + 1) as HTMLElement | null | undefined;
    target?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };
  return (
    <nav ref={ref} aria-label="On this tab" className="rounded-md border border-border bg-muted/30 p-3" data-testid="fee-schedules-jump-list">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">On this tab</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {FEE_SCHEDULE_SECTIONS.map((label, i) => (
          <li key={label}>
            <Button size="sm" variant="outline" onClick={() => jump(i)} data-testid={`fee-schedules-jump-${i}`}>
              {label}
            </Button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">
        The same sections are also on their own tabs:{" "}
        <Link href={`${pathname}?tab=vehicle-fees`} className="underline" data-testid="fee-schedules-link-vehicle-fees">
          Vehicle (SPV) fees
        </Link>{" "}
        and{" "}
        <Link href={`${pathname}?tab=tier-display-cadence`} className="underline" data-testid="fee-schedules-link-tier-display-cadence">
          Tier display &amp; cadence
        </Link>
        .
      </p>
    </nav>
  );
}
