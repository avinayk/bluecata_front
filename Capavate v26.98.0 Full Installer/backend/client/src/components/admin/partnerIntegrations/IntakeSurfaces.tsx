/**
 * Partner API hub · Wave 1 · Group C — the parts three existing admin surfaces gain (addendum 6.2):
 * the dashboard's two intake figures, and the company list's Intake badge, filter and notice.
 * Each is inserted into its page as one new element; nothing on those pages is moved or removed.
 *
 * Every word is a guidance record under `partner_intake.admin.` with the seeded wording as the
 * fallback, read in one small read (not this page tree's whole set). Every figure and every badge
 * comes from the server's answer; a figure that was not answered reads "Not available".
 *
 * Wave 3 · Group C adds, the same way: the "Network" figure beside the two intake figures, the
 * "Network" badge of a company on the network plan, and the choice "On the network plan" in the
 * Intake filter. Each appears only when the server's answer carries it.
 */
import { Badge } from "@/components/ui/badge";
import { ADMIN_COPY_PREFIX, useAdminCopyOf } from "./copy";
import { LINK_STATES } from "./api";
import { HelpToggle } from "./widgets";

const SURFACE_KEYS: readonly string[] = [
  "common.help",
  "common.not_available",
  "dashboard.awaiting",
  "dashboard.expired",
  "company_list.badge",
  "company_list.filter",
  "company_list.filter_all",
  "company_list.filter_none",
  "company_list.unavailable",
  /* Wave 3 · Group C: the Network figure, badge and filter choice. */
  "count.network",
  "company_list.badge_network",
  "company_list.filter_network",
  "company_list.network_unavailable",
  ...LINK_STATES.map((s) => `state.link_${s}`),
].map((k) => ADMIN_COPY_PREFIX + k);

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/* ---------------------------------------------------------------- dashboard */

/** The part of the dashboard answer's `summary` these figures read. Both are a number, or null when the intake tables could not be read. */
export interface IntakeCountsSummary {
  companiesAwaitingFirstSignIn?: number | null;
  companiesExpired?: number | null;
  /** Wave 3 · Group C: companies on the network plan whose founder has signed in; null when that could not be established. */
  companiesNetwork?: number | null;
}

/**
 * "Awaiting first sign-in" and "Expired", stated under the dashboard's companies figure, which no
 * longer counts them. Shown only when the answer carries the two fields (the Collective view of
 * the dashboard has no companies figure and does not). A null is "Not available", never a zero.
 */
export function AdminIntakeCounts({ summary }: { summary: IntakeCountsSummary | null | undefined }) {
  const c = useAdminCopyOf(SURFACE_KEYS);
  if (!summary || !("companiesAwaitingFirstSignIn" in summary || "companiesExpired" in summary)) return null;
  const figures = [
    { id: "awaiting", k: "dashboard.awaiting", value: summary.companiesAwaitingFirstSignIn },
    { id: "expired", k: "dashboard.expired", value: summary.companiesExpired },
    /* Wave 3 · Group C: "Network", stated only when the answer carries the field. */
    ...("companiesNetwork" in summary ? [{ id: "network", k: "count.network", value: summary.companiesNetwork }] : []),
  ];
  return (
    <dl className="mt-2 space-y-0.5 text-[11px] text-muted-foreground" data-testid="api-admin-dashboard-intake">
      {figures.map((f) => (
        <div key={f.id} className="flex flex-wrap items-start gap-1.5" data-testid={`api-admin-dashboard-${f.id}`}>
          <dt data-testid={`api-admin-dashboard-${f.id}-label`}>{c.t(f.k)}</dt>
          <dd className="font-medium tabular-nums text-foreground" data-testid={`api-admin-dashboard-${f.id}-value`}>
            {isCount(f.value) ? f.value : c.b("common.not_available")}
          </dd>
          <HelpToggle label={c.b("common.help", { name: c.t(f.k) })} body={c.b(f.k)} testId={`dashboard-${f.id}`} />
        </div>
      ))}
    </dl>
  );
}

/* ---------------------------------------------------------------- company list */

/** What the company list answer says about one row: the partner that sent the company and how far its founder is, or null. */
export interface CompanyIntake {
  partnerDisplayName: string;
  state: string;
}

/** The filter's values: every company, companies no partner sent, or one onboarding state. */
export const INTAKE_FILTER_ALL = "all";
export const INTAKE_FILTER_NONE = "none";
/** Wave 3 · Group C: companies on the network plan. Decided by `networkFilterMatches`, from the row's `network` field. */
export const INTAKE_FILTER_NETWORK = "network";

/**
 * Whether a row passes the Intake filter. While intake details are not available the filter is
 * not applied at all: every row's `intake` is null then, and filtering on it would present every
 * company as "not sent by a partner".
 */
export function intakeFilterMatches(filter: string, intake: CompanyIntake | null | undefined, available: boolean): boolean {
  if (!available || filter === INTAKE_FILTER_ALL) return true;
  if (filter === INTAKE_FILTER_NETWORK) return true; /* Wave 3 · Group C: this choice is about the plan, not the onboarding state */
  if (filter === INTAKE_FILTER_NONE) return !intake;
  return intake?.state === filter;
}

/**
 * Wave 3 · Group C: whether a row passes the choice "On the network plan". Every other choice
 * passes every row here. While network plan details are not available the choice is not applied
 * at all (it is also disabled then), so no company is presented as "not on the network plan"
 * on the strength of an answer that was not given.
 */
export function networkFilterMatches(filter: string, network: boolean | null | undefined, available: boolean): boolean {
  if (filter !== INTAKE_FILTER_NETWORK || !available) return true;
  return network === true;
}

/** Wave 3 · Group C: the Network badge of one company row. Nothing unless the server said the company is on the network plan. */
export function AdminNetworkBadge({ companyId, network }: { companyId: string; network: boolean | null | undefined }) {
  const c = useAdminCopyOf(SURFACE_KEYS);
  if (network !== true) return null;
  /* The record's body, read here and handed on: a record key is not written inside an attribute that is shown. */
  const networkHelp = c.b("company_list.badge_network");
  return (
    <span className="inline-flex flex-wrap items-center gap-1" data-testid={`api-admin-network-badge-${companyId}`}>
      <Badge variant="outline" className="border-sky-300 bg-sky-50 text-[10px] text-sky-900">
        <span data-testid={`api-admin-network-badge-${companyId}-label`}>{c.t("company_list.badge_network")}</span>
      </Badge>
      <HelpToggle
        label={c.b("common.help", { name: c.t("company_list.badge_network") })}
        body={networkHelp}
        testId={`network-badge-${companyId}`}
      />
    </span>
  );
}

/** The Intake badge of one company row: the word, the partner's display name and the onboarding state. Nothing when no partner sent the company. */
export function AdminIntakeBadge({ companyId, intake }: { companyId: string; intake: CompanyIntake | null | undefined }) {
  const c = useAdminCopyOf(SURFACE_KEYS);
  if (!intake) return null;
  const stateKey = `state.link_${intake.state}`;
  const badgeHelp = c.b("company_list.badge", { partner: intake.partnerDisplayName });
  return (
    <span className="inline-flex flex-wrap items-center gap-1" data-testid={`api-admin-intake-badge-${companyId}`} data-intake-state={intake.state}>
      <Badge variant="outline" className="gap-1 text-[10px]">
        <span data-testid={`api-admin-intake-badge-${companyId}-label`}>{c.t("company_list.badge")}</span>
        <span className="font-normal" data-testid={`api-admin-intake-badge-${companyId}-partner`}>{intake.partnerDisplayName}</span>
      </Badge>
      <Badge variant="secondary" className="text-[10px]" data-testid={`api-admin-intake-badge-${companyId}-state`}>
        {c.has(stateKey) ? c.b(stateKey) : intake.state}
      </Badge>
      <HelpToggle
        label={c.b("common.help", { name: c.t("company_list.badge") })}
        body={badgeHelp}
        testId={`intake-badge-${companyId}`}
      />
    </span>
  );
}

/**
 * The Intake filter of the company list. Disabled while intake details are not available, with
 * the sentence that says so beside it once the list has answered.
 */
export function AdminIntakeFilter({ value, onChange, available, answered, networkAvailable }: {
  value: string;
  onChange: (next: string) => void;
  /** The list answered and said intake details were read. */
  available: boolean;
  /** The list has answered at all (so "not available" is a fact, not a list still loading). */
  answered: boolean;
  /**
   * Wave 3 · Group C: whether the list said network plan details were read. When the caller
   * passes it, the choice "On the network plan" is offered (disabled while it is false, with the
   * sentence that says so); a caller that does not pass it gets the filter as it was.
   */
  networkAvailable?: boolean;
}) {
  const c = useAdminCopyOf(SURFACE_KEYS);
  const filterName = c.t("company_list.filter");
  const filterHelp = c.b("company_list.filter");
  return (
    <div className="flex flex-col gap-1" data-testid="api-admin-intake-filter">
      <div className="flex items-center gap-1.5">
        <select
          className="h-9 w-48 rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60"
          aria-label={filterName}
          value={available ? value : INTAKE_FILTER_ALL}
          disabled={!available}
          onChange={(e) => onChange(e.target.value)}
          data-testid="api-admin-intake-filter-select"
        >
          <option value={INTAKE_FILTER_ALL}>{c.b("company_list.filter_all")}</option>
          <option value={INTAKE_FILTER_NONE}>{c.b("company_list.filter_none")}</option>
          {LINK_STATES.map((s) => (
            <option key={s} value={s}>{c.b(`state.link_${s}`)}</option>
          ))}
          {networkAvailable !== undefined ? (
            <option value={INTAKE_FILTER_NETWORK} disabled={!networkAvailable} data-testid="api-admin-intake-filter-network">
              {c.b("company_list.filter_network")}
            </option>
          ) : null}
        </select>
        <HelpToggle label={c.b("common.help", { name: filterName })} body={filterHelp} testId="intake-filter" />
      </div>
      {answered && !available ? (
        <p role="status" className="max-w-xs text-[11px] text-amber-700" data-testid="api-admin-intake-unavailable">
          {c.b("company_list.unavailable")}
        </p>
      ) : null}
      {answered && networkAvailable === false ? (
        <p role="status" className="max-w-xs text-[11px] text-amber-700" data-testid="api-admin-network-unavailable">
          {c.b("company_list.network_unavailable")}
        </p>
      ) : null}
    </div>
  );
}
