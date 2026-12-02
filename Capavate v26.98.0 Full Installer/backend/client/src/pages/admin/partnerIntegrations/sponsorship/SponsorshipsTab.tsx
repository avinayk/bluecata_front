/**
 * Partner API hub · Wave 2 · Group C — the Sponsorships tab: every membership this partner includes
 * for a company, by state, with the reason a held one is waiting, and the one action an admin has
 * here (revoke, with a reason, while it is waiting or held). Rows and the count come from
 * `GET .../sponsorships` (W2_INTERFACES section 4); every sentence is a guidance record.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { asList, send, useAdminRead, useRefreshAdminReads } from "@/components/admin/partnerIntegrations/api";
import { storedName, storedPart, useAdminCopy, type AdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import {
  moneyText, SPONSORSHIP_STATES, storedOption, type SponsorshipRow,
} from "@/components/admin/partnerIntegrations/sponsorshipDelivery/api";
import {
  AdminHeading, AdminHelp, AdminSelect, AdminText, CountText, EmptyLine, ErrorLine, LoadingLine, StateChip, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";

/** The states an admin may revoke from (the server refuses any other with SPONSORSHIP_NOT_REVOCABLE). */
const REVOCABLE = new Set(["pending_acceptance", "held"]);

/**
 * Why a sponsorship was revoked. An administrator's or a partner's own words are shown as written. A
 * reason Capavate wrote itself is one stored word (lower case letters and underscores only); it is
 * shown by its record's name, or as stored when it has no record.
 */
function revokeReasonText(c: AdminCopy, reason: string): string {
  return /^[a-z]+(?:_[a-z]+)+$/.test(reason) ? storedName(c, `state.sponsorship_revoke_${reason}`, reason) : reason;
}

export function SponsorshipsTab({ base }: { base: string }) {
  const c = useAdminCopy();
  const refresh = useRefreshAdminReads();
  const [state, setState] = useState("");
  const q = useAdminRead<unknown>(state ? `${base}/sponsorships?state=${encodeURIComponent(state)}` : `${base}/sponsorships`);
  const list = q.isSuccess ? asList<SponsorshipRow>(q.data) : null;
  const [revoking, setRevoking] = useState<SponsorshipRow | null>(null);
  const th = (k: string, testId: string) => (
    <TableHead><span className="inline-flex items-start gap-1.5">{c.t(k)}<AdminHelp k={k} testId={`sponsorships-${testId}`} /></span></TableHead>
  );

  async function revoke(reason: string) {
    if (!revoking) return;
    await send("POST", `${base}/sponsorships/${encodeURIComponent(revoking.id)}/revoke`, { reason });
    await refresh();
  }

  return (
    <Card data-testid="api-admin-sponsorships">
      <CardHeader className="pb-2">
        <CardTitle><AdminHeading k="sponsorships.list" testId="sponsorships-list" /></CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="max-w-xs">
          <AdminSelect
            k="sponsorships.state_filter"
            testId="sponsorships-state-filter"
            value={state}
            onChange={setState}
            options={[
              { value: "", label: c.b("sponsorships.state_all") },
              ...SPONSORSHIP_STATES.map((s) => ({ value: s, label: storedOption(c, "state.sponsorship_", s) })),
            ]}
          />
        </div>
        {q.isPending ? (
          <LoadingLine testId="sponsorships" />
        ) : !list ? (
          <ErrorLine testId="sponsorships" onRetry={() => void q.refetch()} />
        ) : list.items.length === 0 && list.total === 0 ? (
          <EmptyLine k={state ? "sponsorships.empty_state" : "sponsorships.empty"} testId="sponsorships" />
        ) : (
          <>
            {/* The server lists the newest 500 and states the full count; when they differ the page says the list is incomplete. */}
            {list.items.length < list.total && (
              <AdminText k="sponsorships.partial" testId="sponsorships-partial" vars={{ shown: list.items.length, total: list.total }} className="text-xs text-amber-800" />
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  {th("sponsorships.company", "company")}
                  {th("sponsorships.plan", "plan")}
                  {th("sponsorships.state", "state")}
                  {th("sponsorships.why", "why")}
                  {th("sponsorships.starts", "starts")}
                  {th("sponsorships.ends", "ends")}
                  {th("sponsorships.amount", "amount")}
                  {th("sponsorships.revoked", "revoked")}
                  {th("sponsorships.revoke", "revoke")}
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((s) => (
                  <TableRow key={s.id} data-testid={`api-admin-sponsorship-row-${s.id}`}>
                    <TableCell className="text-xs">
                      {/* The name and the partner's own id are shown only when the server sent them; the id is always shown. */}
                      {typeof s.companyName === "string" && s.companyName !== "" && (
                        <span className="block" data-testid={`api-admin-sponsorship-company-name-${s.id}`}>{s.companyName}</span>
                      )}
                      {typeof s.externalRef === "string" && s.externalRef !== "" && (
                        <span className="block" data-testid={`api-admin-sponsorship-company-ref-${s.id}`}>{c.t("companies.external_ref")}{": "}{s.externalRef}</span>
                      )}
                      <span className="block font-mono" data-testid={`api-admin-sponsorship-company-id-${s.id}`}>{s.companyId}</span>
                    </TableCell>
                    <TableCell className="text-xs" data-testid={`api-admin-sponsorship-plan-${s.id}`}>
                      <span className="block font-mono">{s.planCode}</span>
                      <span className="block">{c.t("plans.version")}{": "}<CountText value={s.planVersion} /></span>
                    </TableCell>
                    <TableCell><StateChip kind="sponsorship" value={s.state} testId={`sponsorship-state-${s.id}`} /></TableCell>
                    <TableCell className="text-xs" data-testid={`api-admin-sponsorship-why-${s.id}`}>
                      {s.holdReason ? storedName(c, `state.sponsorship_hold_${storedPart(s.holdReason)}`, s.holdReason) : c.b("common.none")}
                    </TableCell>
                    <TableCell className="text-xs" data-testid={`api-admin-sponsorship-starts-${s.id}`}><WhenText value={s.startsAt} emptyKey="sponsorships.not_started" /></TableCell>
                    <TableCell className="text-xs" data-testid={`api-admin-sponsorship-ends-${s.id}`}><WhenText value={s.endsAt} emptyKey="sponsorships.not_started" /></TableCell>
                    <TableCell className="tabular-nums" data-testid={`api-admin-sponsorship-amount-${s.id}`}>
                      {s.wholesaleMinor === 0 ? c.b("sponsorships.amount_zero") : moneyText(c, s.wholesaleMinor, s.currency)}
                    </TableCell>
                    <TableCell className="text-xs">
                      {s.revokedAt ? (
                        <>
                          <span className="block" data-testid={`api-admin-sponsorship-revoked-${s.id}`}><WhenText value={s.revokedAt} /></span>
                          {s.revokeReason && <span className="block" data-testid={`api-admin-sponsorship-revoke-reason-${s.id}`}>{revokeReasonText(c, s.revokeReason)}</span>}
                        </>
                      ) : (
                        <span data-testid={`api-admin-sponsorship-revoked-${s.id}`}>{c.b("common.none")}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {REVOCABLE.has(s.state) && (
                        <Button type="button" size="sm" variant="outline" onClick={() => setRevoking(s)} data-testid={`api-admin-sponsorship-revoke-${s.id}`}>
                          {c.t("sponsorships.revoke")}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </CardContent>
      <ReasonDialog
        id="sponsorship-revoke"
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        titleKey="sponsorships.revoke"
        onSubmit={revoke}
      />
    </Card>
  );
}
