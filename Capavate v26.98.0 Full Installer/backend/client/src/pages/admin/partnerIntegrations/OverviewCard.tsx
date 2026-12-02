/**
 * Partner API hub · Wave 1 · Group C — the section overview card: three facts read from the admin
 * routes. A fact the server did not answer as a number reads "Not available"; it is never shown as zero.
 *
 * Wave 3 · Group C adds a fourth fact, "Network": companies on the network plan whose founder has
 * signed in. It is the figure the admin dashboard states (`summary.companiesNetwork` of the
 * dashboard's own read), so the two pages cannot disagree and no route is added for it.
 */
import { useQueries } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { asList, heldOperationsPath, listTotal, PATHS, readJson, useAdminRead, type Integration, type IntakePartner } from "@/components/admin/partnerIntegrations/api";
import { useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { AdminHeading, AdminLabel } from "@/components/admin/partnerIntegrations/widgets";

/** Companies awaiting first sign-in: invited plus held, over every integration; null unless every count was answered. */
export function awaitingFirstSignIn(data: unknown): number | null {
  const list = asList<Integration>(data);
  if (!list || list.items.length !== list.total) return null;
  let sum = 0;
  for (const i of list.items) {
    const counts = i.companyCounts;
    if (!counts || typeof counts.invited !== "number" || typeof counts.held !== "number") return null;
    if (!Number.isFinite(counts.invited) || !Number.isFinite(counts.held)) return null;
    sum += counts.invited + counts.held;
  }
  return sum;
}

/**
 * The ids of every integration, or null unless the list answered is the whole list. The held count is the
 * sum of one read per integration (the read the Held operations tab makes), so a partial list gives no count.
 */
export function everyIntegrationId(data: unknown): string[] | null {
  const list = asList<Integration>(data);
  if (!list || list.items.length !== list.total) return null;
  const ids = list.items.map((i) => i?.id);
  return ids.every((id): id is string => typeof id === "string" && id !== "") ? ids : null;
}

/** Wave 3 · Group C: the dashboard read that carries the Network figure. */
export const NETWORK_COUNT_PATH = "/api/admin/dashboard/kpis?surface=capavate";

/** Wave 3 · Group C: the Network figure of the dashboard answer; null unless it was answered as a whole number of zero or more. */
export function networkCompanies(data: unknown): number | null {
  if (!data || typeof data !== "object") return null;
  const summary = (data as { summary?: unknown }).summary;
  if (!summary || typeof summary !== "object") return null;
  const n = (summary as { companiesNetwork?: unknown }).companiesNetwork;
  return typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : null;
}

/** Held operations over every integration: null unless every integration's count was answered. */
export function heldOperationsTotal(answers: ReadonlyArray<{ isSuccess: boolean; data: unknown }>): number | null {
  let sum = 0;
  for (const a of answers) {
    const n = a.isSuccess ? listTotal(a.data) : null;
    if (n === null) return null;
    sum += n;
  }
  return sum;
}

function Fact({ k, testId, loading, value }: { k: string; testId: string; loading: boolean; value: number | null }) {
  const c = useAdminCopy();
  return (
    <div className="space-y-1">
      <AdminLabel k={k} testId={`overview-${testId}`} />
      <p className="text-2xl font-semibold tabular-nums" data-testid={`api-admin-overview-${testId}`}>
        {loading ? c.b("common.loading") : value === null ? c.b("common.not_available") : String(value)}
      </p>
    </div>
  );
}

export function OverviewCard() {
  const partners = useAdminRead<unknown>(PATHS.partners);
  const integrations = useAdminRead<unknown>(PATHS.integrations);
  const partnerTotal = partners.isSuccess ? (asList<IntakePartner>(partners.data)?.total ?? null) : null;
  const integrationTotal = integrations.isSuccess ? (asList<Integration>(integrations.data)?.total ?? null) : null;
  const awaiting = integrations.isSuccess ? awaitingFirstSignIn(integrations.data) : null;
  const c = useAdminCopy();
  const integrationIds = integrations.isSuccess ? everyIntegrationId(integrations.data) : null;
  const heldReads = useQueries({
    queries: (integrationIds ?? []).map((id) => ({ queryKey: [heldOperationsPath(id)], queryFn: () => readJson<unknown>(heldOperationsPath(id)), retry: false })),
  });
  const held = integrationIds ? heldOperationsTotal(heldReads) : null;
  const heldLoading = integrations.isPending || heldReads.some((r) => r.isPending);
  /* Wave 3 · Group C: the Network figure, read from the dashboard's own answer. */
  const dashboard = useAdminRead<unknown>(NETWORK_COUNT_PATH);
  const network = dashboard.isSuccess ? networkCompanies(dashboard.data) : null;
  return (
    <Card data-testid="api-admin-overview-card">
      <CardHeader className="pb-2">
        <CardTitle><AdminHeading k="overview.card" testId="overview-card" /></CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6 sm:grid-cols-3">
        <Fact k="overview.partners" testId="partners" loading={partners.isPending} value={partnerTotal} />
        <Fact k="overview.integrations" testId="integrations" loading={integrations.isPending} value={integrationTotal} />
        <Fact k="overview.awaiting" testId="awaiting" loading={integrations.isPending} value={awaiting} />
        {/* Wave 3 · Group C (addendum 6.2) — inserted: "Network". */}
        <Fact k="count.network" testId="network" loading={dashboard.isPending} value={network} />
        <div className="space-y-1 sm:col-span-3" data-testid="api-admin-overview-held-row">
          <p className="text-sm">
            <span className="font-medium" data-testid="api-admin-overview-held-label">{c.t("overview.held")}</span>
            {": "}
            <span className="font-semibold tabular-nums" data-testid="api-admin-overview-held">
              {heldLoading ? c.b("common.loading") : held === null ? c.b("common.not_available") : String(held)}
            </span>
          </p>
          <p className="text-xs text-muted-foreground" data-testid="api-admin-overview-held-note">{c.b("overview.held")}</p>
        </div>
      </CardContent>
    </Card>
  );
}
