/**
 * Partner API hub · Wave 1 · Group C — /admin/partner-integrations.
 *
 * One admin page with three views chosen by the query string, so every view has an address an
 * operator can bookmark: the list of partners, one partner (`?partner=<id>`) and one integration
 * (`?integration=<id>&tab=<tab>`). The overview card heads all three. Every row and figure is read
 * from the admin routes of W1_INTERFACES section 3; every sentence is a guidance record.
 * No secret is ever part of an address.
 */
import { useSearch } from "wouter";
import { PageBody, PageHeader } from "@/components/AppShell";
import { INTEGRATION_TABS, PAGE_PATH, type IntegrationTab } from "@/components/admin/partnerIntegrations/api";
import { useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { IntegrationDetailView } from "./partnerIntegrations/IntegrationDetail";
import { OverviewCard } from "./partnerIntegrations/OverviewCard";
import { PartnerDetailView } from "./partnerIntegrations/PartnerDetail";
import { PartnersList } from "./partnerIntegrations/PartnersList";

function tabOf(value: string | null): IntegrationTab {
  return (INTEGRATION_TABS as readonly string[]).includes(value ?? "") ? (value as IntegrationTab) : "overview";
}

export default function AdminPartnerIntegrations() {
  const c = useAdminCopy();
  const params = new URLSearchParams(useSearch());
  const partnerId = params.get("partner");
  const integrationId = params.get("integration");
  return (
    <>
      <PageHeader
        title={c.t("common.page")}
        description={c.b("common.page")}
        breadcrumbs={[{ href: "/admin/dashboard", label: c.b("common.admin") }, { href: PAGE_PATH, label: c.t("common.page") }]}
      />
      <PageBody>
        <div className="space-y-6" data-testid="api-admin-page">
          <OverviewCard />
          {integrationId ? (
            <IntegrationDetailView key={integrationId} integrationId={integrationId} tab={tabOf(params.get("tab"))} />
          ) : partnerId ? (
            <PartnerDetailView key={partnerId} partnerId={partnerId} />
          ) : (
            <PartnersList />
          )}
        </div>
      </PageBody>
    </>
  );
}
