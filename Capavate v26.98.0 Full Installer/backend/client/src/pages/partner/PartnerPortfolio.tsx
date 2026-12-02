/**
 * W2-D — Consortium Partner Private Portfolio list.
 *
 * The server API GET /api/partner/me/portfolio (partnerRoutes.ts) has existed
 * since v25.50.0 Phase 3 but had no client route/nav, so partners could not
 * reach their private per-company portfolio profiles. This page consumes that
 * endpoint and lists each attributed company with its saved profile summary.
 *
 * w-partner F-new1 — the list is no longer read-only-with-no-way-in. Each row
 * now opens PartnerPortfolioProfileDialog, the same editor the Pipeline mounts,
 * so a partner can reach the profile from the surface that lists it. The
 * Pipeline mount is unchanged; this ADDS a second entry point. Write access is
 * the shared PORTFOLIO_PROFILE_WRITE_ROLES constant the server guard uses, so
 * the two cannot drift.
 */
import { useMemo, useState } from "react";
/* WAVE 115 · FINDING 1 sweep — a row must not be identified by a raw storage key. */
import { partyReferenceLabel } from "@/lib/partnerDisplay";
import { fmtDayMonthYear } from "@/lib/format";
import { displayName } from "@shared/investorDisplayLabels"; /* ITEM 9 */
import { useQuery } from "@tanstack/react-query";
import { PartnerShell, PartnerEmptyState } from "@/components/partner/PartnerShell";
import { PartnerSurfaceGuide } from "@/components/partner/PartnerSurfaceGuide"; /* WAVE C · ITEM 10a */
import { PartnerPortfolioProfileDialog } from "@/components/partner/PartnerPortfolioProfileDialog";
import { useRequirePartnerRole } from "@/lib/partner/useRequirePartnerRole";
import { PartnerBootstrapState } from "@/components/partner/PartnerBootstrapState";
import { apiRequest } from "@/lib/queryClient";
import { canWritePortfolioProfile } from "@shared/partnerRoles";
/* Release 26.96.0 · the page's own wording is read from the guidance records. */
import { usePartnerText } from "@/lib/partnerWorkspaceText";
import { PartnerPageIntro, PartnerPageLine } from "@/components/partner/PartnerPageNote";

interface PortfolioRow {
  companyId: string;
  companyName: string | null;
  logoUrl: string | null;
  profile: Record<string, unknown> | null;
  updatedAt: string | null;
  onboarding?: { state: "registered" | "pending" | "indeterminate" | "error" };
}

export default function PartnerPortfolio() {
  const role = useRequirePartnerRole();
  const [search, setSearch] = useState("");
  /* w-partner F-new1 — the row whose profile editor is open (null = closed). */
  const [editing, setEditing] = useState<PortfolioRow | null>(null);

  const q = useQuery<{
    portfolio: PortfolioRow[];
    hiddenAsTestData?: Array<{ companyId: string; companyName: string | null; updatedAt: string | null }>;
  }>({
    queryKey: ["/api/partner/me/portfolio"],
    enabled: role.ready,
    queryFn: async () => (await apiRequest("GET", "/api/partner/me/portfolio")).json(),
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  const filtered = useMemo(() => {
    const rows = q.data?.portfolio ?? [];
    const needle = search.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(
      (r) =>
        (r.companyName ?? "").toLowerCase().includes(needle) ||
        r.companyId.toLowerCase().includes(needle),
    );
  }, [q.data, search]);

  /* No record is requested before the partner identity is known. */
  const t = usePartnerText(
    ["portfolio.intro", "portfolio.empty", "portfolio.guide", "registration.help", "portfolio.hidden_test_data", "portfolio.col_reference"],
    role.ready && !!role.identity,
  );

  if (!role.ready || !role.identity) return <PartnerBootstrapState role={role} />;
  const data = q.data;
  const hasRows = !!data && data.portfolio.length > 0;
  const canEditProfile = canWritePortfolioProfile(role.identity.subRole);

  return (
    <PartnerShell
      title="Portfolio"
      tier={role.identity.tier}
      subRole={role.identity.subRole}
      partnerName={role.identity.identity.name}
    >
      <PartnerPageIntro title={t.title("portfolio.intro")} body={t.body("portfolio.intro")} testid="portfolio-intro" />
      {q.isLoading && (
        <div className="text-[var(--cv-color-text-muted)]" data-testid="portfolio-loading">Loading…</div>
      )}
      {q.isError && (
        <div
          className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
          data-testid="portfolio-error"
        >
          Could not load your portfolio. Please refresh and try again.
        </div>
      )}
      {!q.isLoading && !q.isError && data && data.portfolio.length === 0 && (
        <PartnerEmptyState
          title={t.title("portfolio.empty")}
          description={t.body("portfolio.empty")}
        />
      )}

      {!q.isError && hasRows && (
        <div className="flex flex-wrap gap-2 mb-4">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company…"
            className="max-w-xs flex-1 rounded-md border border-[var(--cv-color-border)] px-3 py-2 text-sm"
            data-testid="portfolio-search"
          />
        </div>
      )}

      {!q.isError && hasRows && (
        <div className="bg-white rounded-lg border border-[var(--cv-color-border)] overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]" data-testid="portfolio-table">
            <thead className="bg-[var(--cv-color-surface-2)]">
              <tr>
                {/* ITEM 9 — the column header said "Company ID", which reads as
                    a fact about the company rather than as an internal
                    reference. The VALUE was already routed through
                    `partyReferenceLabel`, so only the header was left. Renamed
                    to "Internal ID": this is a PARTNER OPERATIONS screen and an
                    operator may legitimately need to quote the reference, so
                    the column is KEPT rather than removed.

                    STOP AND REPORT: whether the column should exist at all is a
                    product decision for the owner, not an engineering one. It
                    is recorded in the owner report and has NOT been decided
                    here. */}
                <th className="text-left p-3">Company</th>
                <th className="text-left p-3">{t.body("portfolio.col_reference")}</th>
                <th className="text-left p-3">Last updated</th>
                <th className="text-right p-3">Profile</th>
                <th className="text-left p-3">Registration</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr data-testid="portfolio-no-match">
                  <td className="p-3 text-[var(--cv-color-text-muted)]" colSpan={5}>No companies match your search.</td>
                </tr>
              )}
              {filtered.map((r) => (
                <tr key={r.companyId} className="border-t" data-testid={`portfolio-row-${r.companyId}`}>
                  {/* ITEM 9 — `?? r.companyId` printed `co_d294747574f5` IN THE
                      NAME SLOT. An id is not a name: it tells the reader
                      nothing and leaks the schema. `displayName` describes what
                      the row IS when there is no name, and returns no part of
                      the id. NOTHING BECOMES UNREACHABLE: the id is still on
                      this row, in its own labelled column beside this one, and
                      is also on the `title` here for anyone who was using the
                      name cell to read it. */}
                  <td className="p-3 font-medium" title={partyReferenceLabel(r.companyId)}>
                    {displayName(r.companyName, "company", r.companyId)}
                  </td>
                  <td className="p-3 text-[var(--cv-color-text-muted)]">{partyReferenceLabel(r.companyId)}</td>
                  <td className="p-3 text-[var(--cv-color-text-muted)]">
                    {fmtDayMonthYear(r.updatedAt)}
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => setEditing(r)}
                      className="text-xs rounded border px-2 py-1 hover:bg-[var(--cv-color-surface-2)]"
                      data-testid={`portfolio-edit-${r.companyId}`}
                    >
                      {canEditProfile ? "Edit profile" : "View profile"}
                    </button>
                  </td>
                  <td className="p-3">
                    <span className="rounded border px-2 py-0.5 text-xs" data-testid={`portfolio-registration-${r.companyId}`}>
                      {r.onboarding?.state === "registered" ? "Registered" : r.onboarding?.state === "pending" ? "Registration pending" : "Registration needs review"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* The three registration words, explained once, directly under the table and only with it. */}
      {!q.isError && hasRows && (
        <PartnerPageLine title={t.title("registration.help")} body={t.body("registration.help")} testid="registration-help" />
      )}

      {/* w-partner F-new1 — same editor the Pipeline mounts. Its save handler
          invalidates ["/api/partner/me/portfolio"], which is this page's query
          key, so the list refreshes without extra wiring. */}
      {editing && (
        <PartnerPortfolioProfileDialog
          companyId={editing.companyId}
          companyName={editing.companyName ?? editing.companyId}
          canEdit={canEditProfile}
          canRemove={role.identity.subRole === "managing_partner"}
          open={!!editing}
          onOpenChange={(o) => { if (!o) setEditing(null); }}
        />
      )}

      {/* WAVE C · ITEM 10a — the owner asked, ON THIS PAGE: "What is the
          difference between this section and 'Clients' and 'Add Portfolio
          Company'?" Nothing on the screen answered him. APPENDED as the LAST
          sibling inside the shell, never inserted mid-list. */}
      <PartnerSurfaceGuide
        testId="portfolio-surface-guide"
        title="How Portfolio differs from Clients and Add Portfolio Company"
        relations={[
          {
            label: "Clients",
            href: "/collective/partner/clients",
            why: "the separate list of companies whose introduction is formally attributed to you",
            testId: "portfolio-guide-to-clients",
          },
          {
            label: "Add Portfolio Company",
            href: "/collective/partner/add-portfolio-company",
            why: "the one action that creates a company's portfolio profile, and its attribution to you, together",
            testId: "portfolio-guide-to-add",
          },
        ]}
      >
        {t.body("portfolio.guide")}
      </PartnerSurfaceGuide>

      {/* Release 26.97.0 · companies an administrator marked as test data that still have this partner's private
          profile. The list above leaves them out, so this group is the way to open such a profile. APPENDED after
          the guide, as the new LAST sibling inside the shell, so no sibling above moves. */}
      {!q.isError && (data?.hiddenAsTestData?.length ?? 0) > 0 && (
        <div className="mt-8" data-testid="portfolio-hidden-test-data">
          <div className="text-sm font-medium">{t.title("portfolio.hidden_test_data")}</div>
          <div className="mt-1 text-sm text-[var(--cv-color-text-muted)]">{t.body("portfolio.hidden_test_data")}</div>
          {(data?.hiddenAsTestData ?? []).map((h) => (
            <div
              key={h.companyId}
              className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"
              data-testid={"portfolio-hidden-row-" + h.companyId}
            >
              <span className="font-medium" title={partyReferenceLabel(h.companyId)}>
                {displayName(h.companyName, "company", h.companyId)}
              </span>
              <span className="text-[var(--cv-color-text-muted)]">{partyReferenceLabel(h.companyId)}</span>
              <span className="text-[var(--cv-color-text-muted)]">
                {fmtDayMonthYear(h.updatedAt)}
              </span>
              <button
                type="button"
                onClick={() =>
                  setEditing({
                    companyId: h.companyId,
                    companyName: h.companyName ?? displayName(null, "company", h.companyId),
                    logoUrl: null,
                    profile: null,
                    updatedAt: h.updatedAt,
                  })
                }
                className="text-xs rounded border px-2 py-1 hover:bg-[var(--cv-color-surface-2)]"
                data-testid={"portfolio-hidden-edit-" + h.companyId}
              >
                {canEditProfile ? "Edit profile" : "View profile"}
              </button>
            </div>
          ))}
        </div>
      )}
    </PartnerShell>
  );
}
