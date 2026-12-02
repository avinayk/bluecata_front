/**
 * WAVE 5 · W5-A — admin section overview (LD-W5-02, LD-W5-03; U1, U4, U5).
 *
 * One page per product-area section, routed at /admin/sections/<section>. The cards are DERIVED from
 * the exported `adminNav` of AppShell.tsx: every entry of the section (except the overview itself) is a
 * card, so the sidebar and the overview cannot disagree. `adminSections.ts` adds the purpose sentence,
 * the plain name, secondary buttons and — only where an EXISTING endpoint supplies the fact — a status
 * line naming that endpoint in `data-source`. A failed or malformed read shows "status unavailable";
 * no figure is invented, cached in memory or hardcoded. No new server route.
 */
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { PageBody, PageHeader, adminNav } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/queryClient";
import {
  ADMIN_PAGE_META,
  ADMIN_SECTIONS,
  ADMIN_STATUS_SOURCES,
  type AdminOverviewSectionKey,
  type AdminStatusKey,
} from "@/lib/adminSections";

type NavEntry = (typeof adminNav)[number]["items"][number];

const slug = (href: string) => href.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");

function StatusLine({ statusKey, href }: { statusKey: AdminStatusKey; href: string }) {
  const source = ADMIN_STATUS_SOURCES[statusKey];
  const q = useQuery<unknown[]>({
    queryKey: ["admin-section-status", statusKey],
    retry: false,
    queryFn: async () => Promise.all(source.endpoints.map(async (u) => (await apiRequest("GET", u)).json() as Promise<unknown>)),
  });
  const dataSource = source.endpoints.map((u) => `GET ${u}`).join(" ; ");
  if (q.isPending) {
    return (
      <p className="text-xs text-muted-foreground" data-source={dataSource} data-testid={`admin-section-status-loading-${slug(href)}`}>
        Reading status…
      </p>
    );
  }
  let line: string | null = null;
  if (!q.isError && q.data) {
    try {
      line = source.summarise(q.data);
    } catch {
      line = null;
    }
  }
  if (line === null) {
    return (
      <p className="text-xs text-muted-foreground" data-source={dataSource} data-testid={`admin-section-status-unavailable-${slug(href)}`}>
        status unavailable
      </p>
    );
  }
  return (
    <p className="text-xs text-foreground" data-source={dataSource} data-testid={`admin-section-status-${slug(href)}`}>
      {line}
    </p>
  );
}

function OverviewCard({ item, homeSection }: { item: NavEntry; homeSection?: string }) {
  const meta = Object.prototype.hasOwnProperty.call(ADMIN_PAGE_META, item.href) ? ADMIN_PAGE_META[item.href] : undefined;
  const Icon = item.icon;
  return (
    <Card className="flex flex-col" data-testid={`admin-section-card-${slug(item.href)}`}>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{item.label}</span>
        </CardTitle>
        {meta?.plainName && (
          <p className="text-xs text-muted-foreground" data-testid={`admin-section-plain-${slug(item.href)}`}>
            Also called {meta.plainName}
          </p>
        )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        {meta && <p className="text-sm text-muted-foreground">{meta.purpose}</p>}
        {meta?.status && <StatusLine statusKey={meta.status} href={item.href} />}
        <div className="mt-auto flex flex-wrap items-center gap-2">
          <Button asChild size="sm">
            <Link href={item.href} aria-label={`Open ${item.label}`} data-testid={`admin-section-open-${slug(item.href)}`}>
              Open
            </Link>
          </Button>
          {(meta?.secondary ?? []).map((a) => (
            <Button key={a.href} asChild size="sm" variant="outline">
              <Link href={a.href} data-testid={`admin-section-secondary-${slug(item.href)}-${slug(a.href)}`}>
                {a.label}
              </Link>
            </Button>
          ))}
          <code className="ml-auto text-[11px] text-muted-foreground">{item.href}</code>
        </div>
        {homeSection && <p className="text-[11px] text-muted-foreground">In {homeSection}</p>}
      </CardContent>
    </Card>
  );
}

export default function AdminSectionOverview({ section }: { section: AdminOverviewSectionKey }) {
  const group = adminNav.find((g) => g.key === section);
  const info = ADMIN_SECTIONS[section];
  if (!group) {
    return (
      <>
        <PageHeader title="Section overview" breadcrumbs={[{ href: "/admin/dashboard", label: "Admin" }, { label: "Section overview" }]} />
        <PageBody>
          <p className="text-sm text-muted-foreground" data-testid="admin-section-missing">
            This section is not in the admin sidebar. Use Find a page in the sidebar to reach any admin page.
          </p>
        </PageBody>
      </>
    );
  }
  const cards = group.items.filter((i) => i.href !== info.overviewHref);
  const overviewLabel = group.items.find((i) => i.href === `/admin/sections/${section}`)?.label ?? group.title;
  const related: Array<{ item: NavEntry; sectionTitle: string }> = [];
  for (const href of info.related) {
    for (const g of adminNav) {
      const item = g.items.find((i) => i.href === href);
      if (item) {
        related.push({ item, sectionTitle: g.title });
        break;
      }
    }
  }
  return (
    <>
      <PageHeader
        title={overviewLabel}
        description={info.description}
        breadcrumbs={[{ href: "/admin/dashboard", label: "Admin" }, { label: group.title }]}
      />
      <PageBody className="space-y-8">
        <section aria-labelledby={`admin-section-pages-${section}`} data-testid={`admin-section-overview-${section}`}>
          <h2 id={`admin-section-pages-${section}`} className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {cards.length === 1 ? "1 page in this section" : `${cards.length} pages in this section`}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {cards.map((item) => (
              <OverviewCard key={item.href} item={item} />
            ))}
          </div>
        </section>
        {related.length > 0 && (
          <section aria-labelledby={`admin-section-related-${section}`} data-testid={`admin-section-related-${section}`}>
            <h2 id={`admin-section-related-${section}`} className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {info.relatedTitle ?? "Related pages"}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {related.map(({ item, sectionTitle }) => (
                <OverviewCard key={item.href} item={item} homeSection={sectionTitle} />
              ))}
            </div>
          </section>
        )}
      </PageBody>
    </>
  );
}
