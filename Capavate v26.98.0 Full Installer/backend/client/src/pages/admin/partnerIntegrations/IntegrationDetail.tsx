/**
 * Partner API hub · Wave 1 · Group C — one integration, with its tabs (seven from Wave 1, four from
 * Wave 2: Sponsorships, Receivables, Webhooks, Deliveries). The tab is part of the
 * address (`&tab=`), so each tab can be bookmarked; only the chosen tab is mounted, which is also why
 * the one-time secret panel of the Keys tab cannot outlive a visit to another tab.
 */
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  INTEGRATION_TABS, integrationHref, PAGE_PATH, partnerHref, PATHS, useAdminRead, type IntegrationDetail, type IntegrationTab,
} from "@/components/admin/partnerIntegrations/api";
import { useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import {
  AdminFact, AdminHeading, AdminText, ErrorLine, LoadingLine, StateChip,
} from "@/components/admin/partnerIntegrations/widgets";
import { ActivityTab } from "./ActivityTab";
import { BatchesTab } from "./BatchesTab";
import { CompaniesTab } from "./CompaniesTab";
import { HeldOperationsTab } from "./HeldOperationsTab";
import { KeysTab } from "./KeysTab";
import { OverviewTab } from "./OverviewTab";
import { DeliveriesTab } from "./delivery/DeliveriesTab";
import { WebhooksTab } from "./delivery/WebhooksTab";
import { ReceivablesTab } from "./sponsorship/ReceivablesTab";
import { SponsorshipsTab } from "./sponsorship/SponsorshipsTab";

const TAB_COPY: Record<IntegrationTab, string> = {
  overview: "integration.tab_overview",
  keys: "integration.tab_keys",
  companies: "integration.tab_companies",
  batches: "integration.tab_batches",
  held: "integration.tab_held",
  activity: "integration.tab_activity",
  failed_sends: "integration.tab_failed_sends",
  sponsorships: "sponsorships.tab",
  receivables: "receivables.tab",
  webhooks: "webhooks.tab",
  deliveries: "deliveries.tab",
};

export function IntegrationDetailView({ integrationId, tab }: { integrationId: string; tab: IntegrationTab }) {
  const c = useAdminCopy();
  const [, navigate] = useLocation();
  const q = useAdminRead<IntegrationDetail | null>(PATHS.integration(integrationId));

  const back = (
    <Button asChild size="sm" variant="outline">
      <Link href={PAGE_PATH} data-testid="api-admin-back-partners">{c.t("common.all_partners")}</Link>
    </Button>
  );
  if (q.isPending) return <div className="space-y-3">{back}<LoadingLine testId="integration" /></div>;
  if (q.isError) return <div className="space-y-3">{back}<ErrorLine testId="integration" onRetry={() => void q.refetch()} /></div>;
  const integration = q.data;
  if (!integration || typeof integration.id !== "string") {
    return <div className="space-y-3">{back}<AdminText k="integration.not_found" testId="integration-not-found" /></div>;
  }
  const base = PATHS.integration(integrationId);

  return (
    <div className="space-y-6" data-testid="api-admin-integration">
      <div className="flex flex-wrap gap-2">
        {back}
        <Button asChild size="sm" variant="outline">
          <Link href={partnerHref(integration.intakePartnerId)} data-testid="api-admin-back-partner">{c.t("common.to_partner")}</Link>
        </Button>
      </div>

      <Card data-testid="api-admin-integration-header">
        <CardHeader className="pb-2">
          <CardTitle>
            <AdminHeading k="integration.details" testId="integration-details" vars={{ partner: integration.partnerDisplayName }} />
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <AdminFact k="partners.display_name" testId="integration-partner">{integration.partnerDisplayName}</AdminFact>
          <AdminFact k="integration.mode" testId="integration-mode"><StateChip kind="mode" value={integration.mode} testId="integration-mode" /></AdminFact>
          <AdminFact k="integration.status" testId="integration-status"><StateChip kind="integration" value={integration.status} testId="integration-status" /></AdminFact>
        </CardContent>
      </Card>

      <div>
        <div role="tablist" className="flex flex-wrap gap-1 border-b" data-testid="api-admin-tabs">
          {INTEGRATION_TABS.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`api-admin-tab-${t}`}
              aria-selected={t === tab}
              aria-controls="api-admin-tabpanel"
              tabIndex={t === tab ? 0 : -1}
              className={
                t === tab
                  ? "border-b-2 border-[color:var(--cv-color-primary)] px-3 py-2 text-sm font-semibold"
                  : "border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
              }
              onClick={() => navigate(integrationHref(integrationId, t))}
              onKeyDown={(e) => {
                if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                const at = INTEGRATION_TABS.indexOf(t);
                const next = INTEGRATION_TABS[(at + (e.key === "ArrowRight" ? 1 : INTEGRATION_TABS.length - 1)) % INTEGRATION_TABS.length];
                navigate(integrationHref(integrationId, next));
              }}
              data-testid={`api-admin-tab-${t}`}
            >
              {c.t(TAB_COPY[t])}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id="api-admin-tabpanel"
          aria-labelledby={`api-admin-tab-${tab}`}
          className="space-y-4 pt-4"
          data-testid={`api-admin-tabpanel-${tab}`}
        >
          <p className="text-sm text-muted-foreground" data-testid="api-admin-tab-summary">{c.b(TAB_COPY[tab])}</p>
          {tab === "overview" && <OverviewTab integration={integration} />}
          {tab === "keys" && <KeysTab integration={integration} />}
          {tab === "companies" && <CompaniesTab base={base} failedOnly={false} />}
          {tab === "batches" && <BatchesTab base={base} />}
          {tab === "held" && <HeldOperationsTab base={base} />}
          {tab === "activity" && <ActivityTab base={base} />}
          {tab === "failed_sends" && <CompaniesTab base={base} failedOnly />}
          {tab === "sponsorships" && <SponsorshipsTab base={base} />}
          {tab === "receivables" && <ReceivablesTab base={base} integrationId={integrationId} />}
          {tab === "webhooks" && <WebhooksTab base={base} />}
          {tab === "deliveries" && <DeliveriesTab base={base} />}
        </div>
      </div>
    </div>
  );
}
