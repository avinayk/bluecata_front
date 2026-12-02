/**
 * Partner API hub · Wave 1 · Group C — the Companies tab and, with `failedOnly`, the Failed sends tab:
 * the same list of the companies this partner sent, the second one preset to the companies with an
 * email marked failed: the founder's invitation, or a co-founder's after the founder has signed in.
 *
 * Wave 3 · Group C: on the Companies tab each row gains "Access profile", which opens the access
 * profile of that company under the list (AccessProfilePanel). The Failed sends tab does not show it.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  asList, failedCofounderSends, hasFailedSend, LINK_STATES, send, useAdminRead, useRefreshAdminReads, type IntakeCompanyRow,
} from "@/components/admin/partnerIntegrations/api";
import { useAdminCopy } from "@/components/admin/partnerIntegrations/copy";
import { ReasonDialog } from "@/components/admin/partnerIntegrations/ReasonDialog";
import { AccessProfilePanel } from "./AccessProfilePanel"; /* Wave 3 · Group C */
import {
  AdminHeading, AdminHelp, AdminSelect, AdminText, CountText, EmptyLine, ErrorLine, LoadingLine, StateChip, WhenText,
} from "@/components/admin/partnerIntegrations/widgets";

export function CompaniesTab({ base, failedOnly }: { base: string; failedOnly: boolean }) {
  const c = useAdminCopy();
  const refresh = useRefreshAdminReads();
  const [state, setState] = useState("");
  const [retrying, setRetrying] = useState<IntakeCompanyRow | null>(null);
  /* Wave 3 · Group C: the link whose access profile is open under the list, or null. */
  const [profileLinkId, setProfileLinkId] = useState<string | null>(null);
  const url = !failedOnly && state ? `${base}/companies?state=${encodeURIComponent(state)}` : `${base}/companies`;
  const q = useAdminRead<unknown>(url);
  const list = q.isSuccess ? asList<IntakeCompanyRow>(q.data) : null;
  const rows = list ? (failedOnly ? list.items.filter(hasFailedSend) : list.items) : [];
  const id = failedOnly ? "failed-sends" : "companies";
  /* Wave 3 · Group C: the row whose access profile is open, as the list answers it now (closed when the row is no longer listed). */
  const profileRow = failedOnly || profileLinkId === null ? null : (rows.find((r) => r.linkId === profileLinkId) ?? null);
  const th = (k: string, testId: string) => (
    <TableHead><span className="inline-flex items-start gap-1.5">{c.t(k)}<AdminHelp k={k} testId={`${id}-${testId}`} /></span></TableHead>
  );

  async function retry(reason: string) {
    if (!retrying) return;
    await send("POST", `${base}/companies/${encodeURIComponent(retrying.linkId)}/retry-send`, { reason });
    await refresh();
  }

  return (
    <Card data-testid={`api-admin-${id}`}>
      <CardHeader className="flex flex-row flex-wrap items-end justify-between gap-3 pb-2">
        <CardTitle><AdminHeading k={failedOnly ? "failed_sends.list" : "companies.list"} testId={`${id}-list`} /></CardTitle>
        {!failedOnly && (
          <div className="w-56">
            <AdminSelect
              k="companies.filter"
              testId="companies-state"
              value={state}
              onChange={setState}
              options={[{ value: "", label: c.b("companies.filter_all") }, ...LINK_STATES.map((s) => ({ value: s, label: c.b(`state.link_${s}`) }))]}
            />
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {q.isPending ? (
          <LoadingLine testId={id} />
        ) : !list ? (
          <ErrorLine testId={id} onRetry={() => void q.refetch()} />
        ) : (
          <>
            {list.items.length !== list.total && (
              <AdminText k="companies.partial" testId={`${id}-partial`} vars={{ shown: list.items.length, total: list.total }} className="text-sm text-amber-800" />
            )}
            {rows.length === 0 ? (
              <EmptyLine k={failedOnly ? "failed_sends.empty" : "companies.empty"} testId={id} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    {th("companies.external_ref", "external-ref")}
                    {th("companies.company", "company")}
                    {th("companies.state", "state")}
                    {th("companies.transfer", "transfer")}
                    {th("companies.deadline", "deadline")}
                    {th("companies.send", "send")}
                    {th("companies.cofounders", "cofounders")}
                    {th("companies.resends", "resends")}
                    <TableHead><span className="sr-only">{c.t("companies.retry_send")}</span></TableHead>
                    {/* Wave 3 · Group C — inserted: the column of the Access profile button. */}
                    {!failedOnly && <TableHead><span className="sr-only">{c.t("access_profile.open")}</span></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => {
                    const cofounderFailures = failedCofounderSends(r);
                    return (
                    <TableRow key={r.linkId} data-testid={`api-admin-company-row-${r.linkId}`}>
                      <TableCell className="font-mono text-xs" data-testid={`api-admin-company-ref-${r.linkId}`}>{r.externalRef}</TableCell>
                      <TableCell data-testid={`api-admin-company-name-${r.linkId}`}>
                        {r.companyName ?? <span className="text-muted-foreground">{c.b("companies.name_not_kept")}</span>}
                      </TableCell>
                      <TableCell><StateChip kind="link" value={r.state} testId={`company-state-${r.linkId}`} /></TableCell>
                      <TableCell className="text-xs"><WhenText value={r.transferAt} /></TableCell>
                      <TableCell className="text-xs" data-testid={`api-admin-company-deadline-${r.linkId}`}><WhenText value={r.claimDeadlineAt} /></TableCell>
                      <TableCell>
                        <StateChip kind="send" value={r.invitationSendState} testId={`company-send-${r.linkId}`} />
                        {/* Co-founder emails that failed: the count the server answered, Not available when it did not say, and nothing when it is none. */}
                        {cofounderFailures !== 0 && (
                          <span className="mt-1 block text-xs text-rose-700" data-testid={`api-admin-company-cofounder-failed-${r.linkId}`}>
                            {c.b("companies.cofounder_failed")}{": "}{cofounderFailures === null ? c.b("common.not_available") : cofounderFailures}
                          </span>
                        )}
                      </TableCell>
                      <TableCell data-testid={`api-admin-company-cofounders-${r.linkId}`}><CountText value={r.coFounderCount} /></TableCell>
                      <TableCell data-testid={`api-admin-company-resends-${r.linkId}`}><CountText value={r.resendCount} /></TableCell>
                      <TableCell>
                        {hasFailedSend(r) && (
                          <span className="inline-flex items-start gap-1.5">
                            <Button type="button" size="sm" variant="outline" onClick={() => setRetrying(r)} data-testid={`api-admin-company-retry-${r.linkId}`}>
                              {c.t("companies.retry_send")}
                            </Button>
                            <AdminHelp k="companies.retry_send" testId={`company-retry-${r.linkId}`} />
                          </span>
                        )}
                      </TableCell>
                      {/* Wave 3 · Group C — inserted: opens this company's access profile under the list. */}
                      {!failedOnly && (
                        <TableCell>
                          <span className="inline-flex items-start gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant={profileLinkId === r.linkId ? "default" : "outline"}
                              aria-expanded={profileLinkId === r.linkId}
                              onClick={() => setProfileLinkId(r.linkId)}
                              data-testid={`api-admin-company-access-profile-${r.linkId}`}
                            >
                              {c.t("access_profile.open")}
                            </Button>
                            <AdminHelp k="access_profile.open" testId={`company-access-profile-${r.linkId}`} />
                          </span>
                        </TableCell>
                      )}
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </>
        )}
      </CardContent>
      {/* Wave 3 · Group C — inserted: the access profile of the chosen company. */}
      {profileRow && <AccessProfilePanel key={profileRow.linkId} base={base} row={profileRow} onClose={() => setProfileLinkId(null)} />}
      <ReasonDialog
        id="company-retry"
        open={retrying !== null}
        onClose={() => setRetrying(null)}
        titleKey="companies.retry_send"
        onSubmit={retry}
      />
    </Card>
  );
}
